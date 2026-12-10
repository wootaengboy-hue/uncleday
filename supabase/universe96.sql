-- universe96 · CRM에 반영 버튼 · 손님 숨김(휴지통) · 영구 삭제 · 테스트 표시
--  · 이 파일에는 연락처 · 손님 정보가 적혀 있지 않아요 (표 모양과 기능만)
--  · 지우는 데이터 없음 · 두 번 실행해도 괜찮아요

-- 0) 실행 전 백업 (관리자 화면 · API 에서도 못 읽는 잠긴 표 · SQL 편집기에서만 보여요)
create table if not exists public.backup_u96_crm (
  id int primary key default 1, at timestamptz not null default now(),
  customers jsonb, customer_logs jsonb, coupons jsonb, bookings_crm_def text
);
alter table public.backup_u96_crm enable row level security;
revoke all on public.backup_u96_crm from anon, authenticated;
insert into public.backup_u96_crm (id, customers, customer_logs, coupons, bookings_crm_def)
select 1,
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customers x),
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customer_logs x),
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.coupons x),
  pg_get_functiondef('public.bookings_crm()'::regprocedure)
on conflict (id) do nothing;

-- 1) 칸 추가
alter table public.customers add column if not exists hidden_at timestamptz;              -- 값이 있으면 휴지통
alter table public.customers add column if not exists is_test boolean not null default false;
alter table public.customer_logs add column if not exists status text;
alter table public.customer_logs add column if not exists reason text;
alter table public.customer_logs add column if not exists thread_id uuid;                 -- 연결된 채팅
alter table public.customer_logs add column if not exists booking_id uuid;                -- 연결된 예약
alter table public.customer_logs drop constraint if exists customer_logs_kind_check;
alter table public.customer_logs add constraint customer_logs_kind_check
  check (kind in ('note','message','coupon','consent','edit','crm'));
alter table public.customer_logs drop constraint if exists customer_logs_status_check;
alter table public.customer_logs add constraint customer_logs_status_check
  check (status is null or status in ('inquiry','booked','cancelled','visited'));
create index if not exists customer_logs_thread_idx on public.customer_logs(thread_id) where thread_id is not null;
create index if not exists customer_logs_booking_idx on public.customer_logs(booking_id) where booking_id is not null;

-- 2) 숨긴 손님이 새로 예약하면 휴지통에서 자동으로 꺼내요 (그 밖의 동작은 그대로)
create or replace function public.bookings_crm() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; cid uuid;
begin
  k := contact_key(new.contact);
  if k is null then return new; end if;   -- 연락처가 없으면 같은 사람인지 알 수 없어서 묶지 않아요
  -- 연락처 없이 'CRM에 반영'해 둔 예약에 연락처가 생기면 그 손님을 이어 써요
  update customers set key = k, contact = new.contact where key = 'bk:' || new.code and not exists (select 1 from customers where key = k);
  insert into customers (key, name, contact, lang, first_at, last_at)
  values (k, nullif(btrim(new.customer_name), ''), new.contact, new.lang, coalesce(new.created_at, now()), coalesce(new.created_at, now()))
  on conflict (key) do update set
    name = coalesce(customers.name, excluded.name), contact = excluded.contact, lang = coalesce(excluded.lang, customers.lang),
    first_at = least(customers.first_at, excluded.first_at), last_at = greatest(customers.last_at, excluded.last_at),
    hidden_at = case when tg_op = 'INSERT' then null else customers.hidden_at end, updated_at = now()
  returning id into cid;
  new.customer_id := cid;
  if new.marketing_ok and (tg_op = 'INSERT' or not coalesce(old.marketing_ok, false)) then
    update customers set marketing_ok = true, marketing_at = now(), marketing_src = '예약 ' || coalesce(new.code, '') where id = cid and not marketing_ok;
    if found then insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '쿠폰·이벤트 안내 받기에 동의 (예약 ' || coalesce(new.code, '') || ')', '손님'); end if;
  end if;
  return new;
end $$;

-- 3) 'CRM에 반영' — 같은 손님을 찾아 기록을 붙이고, 없으면 만들어요
--    같은 손님: ① 예약이 이미 묶인 손님 ② 같은 연락처 ③ 같은 채팅 · 같은 예약으로 반영한 적 있는 손님
--    예약 상태(bookings.status)는 바꾸지 않아요
create or replace function public.crm_reflect(p_status text, p_thread uuid default null, p_booking uuid default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  th chat_threads; b bookings; n_name text; n_contact text;
  v_name text; v_contact text; v_lang text; k text; cid uuid; ref_id uuid; ref_key text;
  created boolean := false; added boolean := false; restored boolean := false; log_id bigint;
  label text; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  label := case p_status when 'inquiry' then '문의' when 'booked' then '예약' when 'cancelled' then '예약 취소' when 'visited' then '방문 완료' end;
  if label is null then raise exception '상태를 골라 주세요'; end if;
  if p_status <> 'cancelled' then v_reason := null; end if;

  if p_thread is not null then
    select * into th from chat_threads where id = p_thread;
    if not found then raise exception '대화를 찾을 수 없어요'; end if;
    if to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = p_thread; end if;
  end if;
  if coalesce(p_booking, th.booking_id) is not null then
    select * into b from bookings where id = coalesce(p_booking, th.booking_id);
  end if;
  if p_booking is not null and b.id is null then raise exception '예약을 찾을 수 없어요'; end if;
  if p_thread is null and b.id is null then raise exception '대화나 예약이 필요해요'; end if;
  if p_thread is null then
    select * into th from chat_threads where booking_id = b.id;
    if th.id is not null and to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = th.id; end if;
  end if;

  v_name := coalesce(nullif(btrim(b.customer_name), ''), nullif(btrim(n_name), ''), nullif(btrim(th.name), ''));
  v_contact := coalesce(nullif(btrim(b.contact), ''), nullif(btrim(n_contact), ''), nullif(btrim(th.contact), ''));
  v_lang := coalesce(b.lang, th.lang);
  k := contact_key(v_contact);

  -- 두 사람이 동시에 눌러도 손님이 두 명 생기지 않게
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));

  cid := b.customer_id;
  if cid is null and k is not null then select id into cid from customers where key = k; end if;

  select c.id, c.key into ref_id, ref_key from customer_logs l join customers c on c.id = l.customer_id
   where (th.id is not null and l.thread_id = th.id) or (b.id is not null and l.booking_id = b.id)
   order by l.id desc limit 1;

  if cid is null then
    cid := ref_id;
    -- 연락처가 나중에 생긴 경우: 임시 열쇠를 연락처 열쇠로 바꿔요
    if cid is not null and k is not null and ref_key ~ '^(chat|bk):' then
      update customers set key = k, contact = v_contact where id = cid;
    end if;
  elsif ref_id is not null and ref_id <> cid and ref_key ~ '^(chat|bk):' then
    -- 연락처 없이 만들어 둔 임시 손님을 진짜 손님에게 합쳐요
    update customer_logs set customer_id = cid where customer_id = ref_id;
    update coupons set customer_id = cid where customer_id = ref_id;
    update bookings set customer_id = cid where customer_id = ref_id;
    -- 임시 손님 카드에 적어 둔 태그 · 메모 · 안내 동의도 옮겨요 (테스트 표시는 옮기지 않아요)
    update customers c set tags = array(select distinct unnest(c.tags || t.tags)),
      memo = nullif(concat_ws(E'\n', c.memo, t.memo), ''),
      marketing_ok = c.marketing_ok or t.marketing_ok,
      marketing_at = case when c.marketing_ok then c.marketing_at else t.marketing_at end,
      marketing_src = case when c.marketing_ok then c.marketing_src else t.marketing_src end
    from customers t where c.id = cid and t.id = ref_id;
    delete from customers where id = ref_id;
  end if;

  if cid is null then
    insert into customers (key, name, contact, lang)
    values (coalesce(k, 'bk:' || b.code, 'chat:' || th.id::text), v_name, v_contact, v_lang)
    returning id into cid;
    created := true;
  else
    select hidden_at is not null into restored from customers where id = cid;
    update customers set name = coalesce(name, v_name), contact = coalesce(contact, v_contact), lang = coalesce(lang, v_lang),
      last_at = greatest(last_at, now()), hidden_at = null, updated_at = now() where id = cid;
  end if;

  select id into log_id from customer_logs
   where customer_id = cid and kind = 'crm' and status = p_status
     and (case when b.id is not null then booking_id = b.id or (booking_id is null and thread_id = th.id)
               else thread_id = th.id and booking_id is null end)
   order by id desc limit 1;

  if log_id is null then
    insert into customer_logs (customer_id, kind, status, reason, thread_id, booking_id, body)
    values (cid, 'crm', p_status, v_reason, th.id, b.id,
      'CRM 반영 · ' || label || case when b.id is not null then ' · 예약 ' || b.code else '' end
      || case when th.id is not null then ' · 채팅 대화' else '' end
      || case when v_reason is not null then E'\n취소 사유: ' || v_reason else '' end);
    added := true;
  elsif v_reason is not null then
    update customer_logs set reason = v_reason, body = split_part(body, E'\n', 1) || E'\n취소 사유: ' || v_reason where id = log_id and reason is distinct from v_reason;
    if found then added := true; end if;
  end if;

  return jsonb_build_object('customer_id', cid, 'created', created, 'added', added, 'restored', coalesce(restored, false),
    'name', (select name from customers where id = cid));
end $$;
revoke all on function public.crm_reflect(text, uuid, uuid, text) from public, anon;
grant execute on function public.crm_reflect(text, uuid, uuid, text) to authenticated;

-- 4) 영구 삭제 — 휴지통(숨김)에 있는 손님만 · 남은 쿠폰은 '취소'로 바꿔요 (주인 없는 쿠폰은 누구나 쓸 수 있게 되니까)
--    예약 기록은 지우지 않아요 (손님 연결만 풀려요)
create or replace function public.crm_purge(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select coalesce(array_agg(id), '{}') into ids from customers where id = any(p_ids) and hidden_at is not null;
  update coupons set status = 'void' where customer_id = any(ids) and status = 'issued';
  delete from customers where id = any(ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.crm_purge(uuid[]) from public, anon;
grant execute on function public.crm_purge(uuid[]) to authenticated;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 앞의 '--' 를 지우고 실행)
--  · 'CRM에 반영' 기록과 숨김 · 테스트 표시가 사라져요 · 영구 삭제한 손님은 아래 백업에서만 찾을 수 있어요
-- ---------------------------------------------------------------
-- drop function if exists public.crm_reflect(text, uuid, uuid, text);
-- drop function if exists public.crm_purge(uuid[]);
-- do $$ begin execute (select bookings_crm_def from public.backup_u96_crm where id = 1); end $$;
-- delete from public.customers where key ~ '^(chat|bk):';   -- 'CRM에 반영'이 만든 연락처 없는 손님
-- delete from public.customer_logs where kind = 'crm';
-- alter table public.customer_logs drop constraint if exists customer_logs_kind_check;
-- alter table public.customer_logs add constraint customer_logs_kind_check check (kind in ('note','message','coupon','consent','edit'));
-- alter table public.customer_logs drop column if exists status, drop column if exists reason, drop column if exists thread_id, drop column if exists booking_id;
-- alter table public.customers drop column if exists hidden_at, drop column if exists is_test;
-- 영구 삭제한 손님 되살리기:
-- insert into public.customers select * from jsonb_populate_recordset(null::public.customers, (select customers from public.backup_u96_crm where id = 1)) on conflict do nothing;
-- 백업이 더 필요 없으면: drop table public.backup_u96_crm;

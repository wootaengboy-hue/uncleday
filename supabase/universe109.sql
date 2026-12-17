-- =========================================================
--  universe109 · 문의기록에 희망 날짜 · 인원 · 메뉴 (12/17)
--  · chat_notes(채팅 상담 기록) · inquiries(카톡 · 전화) · customer_logs(반영 기록)에
--    wish_date · wish_people · wish_menu 칸을 더해요. 모두 비워 둘 수 있고 기존 데이터는 그대로예요
--  · crm_reflect: '예약관련고객으로 반영'할 때 값을 함께 옮겨요
--  · 반영한 뒤에 문의기록에서 고쳐도 반영 기록이 따라 바뀌어요 (트리거)
--  · 알림은 보내지 않아요 (리마인드는 다음 단계)
--  · 먼저 universe97 이 실행돼 있어야 해요 · 두 번 실행해도 괜찮아요
--  · 백업: settings.backup_u109 (바꾸기 전 crm_reflect 정의) · 되돌리기는 맨 아래
-- =========================================================

insert into public.settings (key, value)
select 'backup_u109', jsonb_build_object('crm_reflect', pg_get_functiondef('public.crm_reflect(text,uuid,uuid,text,uuid)'::regprocedure))
on conflict (key) do nothing;

alter table public.chat_notes    add column if not exists wish_date date;
alter table public.chat_notes    add column if not exists wish_people int check (wish_people between 1 and 30);
alter table public.chat_notes    add column if not exists wish_menu text;
alter table public.inquiries     add column if not exists wish_date date;
alter table public.inquiries     add column if not exists wish_people int check (wish_people between 1 and 30);
alter table public.inquiries     add column if not exists wish_menu text;
alter table public.customer_logs add column if not exists wish_date date;
alter table public.customer_logs add column if not exists wish_people int check (wish_people between 1 and 30);
alter table public.customer_logs add column if not exists wish_menu text;

-- 문의기록에서 고치면 반영 기록도 따라가요
--  카톡 · 전화 문의에서 반영한 줄 = inquiry_id · 채팅에서 반영한 줄 = thread_id (inquiry_id 없음)
create or replace function public.wish_sync() returns trigger language plpgsql security definer set search_path = public as $$
declare d date; p int; m text;
begin
  if tg_op = 'DELETE' then
    if old.wish_date is null and old.wish_people is null and old.wish_menu is null then return old; end if;
  else
    if tg_op = 'UPDATE' then
      if (new.wish_date, new.wish_people, new.wish_menu) is not distinct from (old.wish_date, old.wish_people, old.wish_menu) then return new; end if;
    elsif new.wish_date is null and new.wish_people is null and new.wish_menu is null then
      return new;
    end if;
    d := new.wish_date; p := new.wish_people; m := new.wish_menu;
  end if;
  if tg_table_name = 'chat_notes' then
    update customer_logs set wish_date = d, wish_people = p, wish_menu = m
     where kind = 'crm' and inquiry_id is null and thread_id = case when tg_op = 'DELETE' then old.thread_id else new.thread_id end;
  else
    update customer_logs set wish_date = d, wish_people = p, wish_menu = m
     where kind = 'crm' and inquiry_id = case when tg_op = 'DELETE' then old.id else new.id end;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.wish_sync() from public, anon, authenticated;
drop trigger if exists wish_sync on public.chat_notes;
create trigger wish_sync after insert or update or delete on public.chat_notes for each row execute function public.wish_sync();
drop trigger if exists wish_sync on public.inquiries;
create trigger wish_sync after insert or update on public.inquiries for each row execute function public.wish_sync();

create or replace function public.crm_reflect(p_status text, p_thread uuid default null, p_booking uuid default null, p_reason text default null, p_inquiry uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  th chat_threads; b bookings; q inquiries; n_name text; n_contact text;
  v_name text; v_contact text; v_lang text; k text; cid uuid; ref_id uuid; ref_key text;
  created boolean := false; added boolean := false; restored boolean := false; log_id bigint;
  label text; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
  w_date date; w_people int; w_menu text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  label := case p_status when 'inquiry' then '문의 중' when 'booked' then '예약' when 'cancelled' then '예약 취소' when 'visited' then '방문 완료' end;
  if label is null then raise exception '상태를 골라 주세요'; end if;
  if p_status <> 'cancelled' then v_reason := null; end if;

  if p_thread is not null then
    select * into th from chat_threads where id = p_thread;
    if not found then raise exception '대화를 찾을 수 없어요'; end if;
    if to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = p_thread; end if;
  end if;
  if p_inquiry is not null then
    select * into q from inquiries where id = p_inquiry;
    if not found then raise exception '문의를 찾을 수 없어요'; end if;
    n_name := q.name; n_contact := q.contact;
    if p_booking is null and coalesce(btrim(q.booking_code), '') <> '' then
      select * into b from bookings where upper(code) = upper(btrim(q.booking_code));
    end if;
  end if;
  if coalesce(p_booking, th.booking_id) is not null then
    select * into b from bookings where id = coalesce(p_booking, th.booking_id);
  end if;
  -- 채팅에 붙어 있던 지난 예약(취소 · 방문 끝)은 새 문의 · 새 예약 기록에 붙이지 않아요
  if p_booking is null and p_status in ('inquiry', 'booked') and b.status in ('cancelled', 'rejected', 'noshow', 'visited', 'settled') then b := null; end if;
  if p_booking is not null and b.id is null then raise exception '예약을 찾을 수 없어요'; end if;
  if p_thread is null and p_inquiry is null and b.id is null then raise exception '대화 · 문의 · 예약 중 하나가 필요해요'; end if;
  if p_thread is null and b.id is not null then
    select * into th from chat_threads where booking_id = b.id;
    if th.id is not null and to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = th.id; end if;
  end if;

  -- 희망 날짜 · 인원 · 메뉴: 카톡 · 전화 문의면 그 문의에서, 아니면 채팅 상담 기록에서
  if p_inquiry is not null then
    w_date := q.wish_date; w_people := q.wish_people; w_menu := q.wish_menu;
  elsif th.id is not null then
    select wish_date, wish_people, wish_menu into w_date, w_people, w_menu from chat_notes where thread_id = th.id;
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
   where (th.id is not null and l.thread_id = th.id) or (b.id is not null and l.booking_id = b.id) or (p_inquiry is not null and l.inquiry_id = p_inquiry)
   order by l.id desc limit 1;

  if cid is null then
    cid := ref_id;
    -- 연락처가 나중에 생긴 경우: 임시 열쇠를 연락처 열쇠로 바꿔요
    if cid is not null and k is not null and ref_key ~ '^(chat|bk|inq):' then
      update customers set key = k, contact = v_contact where id = cid;
    end if;
  elsif ref_id is not null and ref_id <> cid and ref_key ~ '^(chat|bk|inq):' then
    perform crm_merge(ref_id, cid);   -- 연락처 없이 만들어 둔 임시 손님을 진짜 손님에게 합쳐요
  end if;

  if cid is null then
    insert into customers (key, name, contact, lang)
    values (coalesce(k, 'bk:' || b.code, 'chat:' || th.id::text, 'inq:' || p_inquiry::text), v_name, v_contact, v_lang)
    returning id into cid;
    created := true;
  else
    select hidden_at is not null into restored from customers where id = cid;
    update customers set name = coalesce(name, v_name), contact = coalesce(contact, v_contact), lang = coalesce(lang, v_lang),
      last_at = greatest(last_at, now()), hidden_at = null, updated_at = now() where id = cid;
  end if;

  -- 같은 예약(또는 같은 대화 · 문의)의 마지막 기록이 같은 상태면 또 만들지 않아요
  select case when status = p_status then id end into log_id from customer_logs
   where customer_id = cid and kind = 'crm'
     and (case when b.id is not null then booking_id = b.id or (booking_id is null and (thread_id = th.id or inquiry_id = p_inquiry))
               else booking_id is null and (thread_id = th.id or inquiry_id = p_inquiry) end)
   order by id desc limit 1;

  if log_id is null then
    insert into customer_logs (customer_id, kind, status, reason, thread_id, booking_id, inquiry_id, wish_date, wish_people, wish_menu, body)
    values (cid, 'crm', p_status, v_reason, th.id, b.id, p_inquiry, w_date, w_people, w_menu,
      'CRM 반영 · ' || label || case when b.id is not null then ' · 예약 ' || b.code else '' end
      || case when th.id is not null then ' · 문의 #' || crm_inq_no(th.id) when p_inquiry is not null then ' · 문의 #' || crm_inq_no(p_inquiry) else '' end
      || case when v_reason is not null then E'\n취소 사유: ' || v_reason else '' end);
    added := true;
  else
    -- 이미 있는 줄이어도 그 사이에 적은 희망 날짜는 옮겨요 (같은 문의에서 온 줄만)
    update customer_logs set wish_date = w_date, wish_people = w_people, wish_menu = w_menu
     where id = log_id and (w_date is not null or w_people is not null or w_menu is not null)
       and case when p_inquiry is not null then inquiry_id = p_inquiry else inquiry_id is null and thread_id = th.id end;
    if v_reason is not null then
      update customer_logs set reason = v_reason, body = split_part(body, E'\n', 1) || E'\n취소 사유: ' || v_reason where id = log_id and reason is distinct from v_reason;
      if found then added := true; end if;
    end if;
  end if;

  return jsonb_build_object('customer_id', cid, 'created', created, 'added', added, 'restored', coalesce(restored, false),
    'name', (select name from customers where id = cid));
end $$;
revoke all on function public.crm_reflect(text, uuid, uuid, text, uuid) from public, anon;
grant execute on function public.crm_reflect(text, uuid, uuid, text, uuid) to authenticated;

notify pgrst, 'reload schema';

-- =========================================================
--  되돌리기 (필요할 때만 · 아래 줄의 주석을 풀고 실행)
-- ---------------------------------------------------------
--   drop trigger if exists wish_sync on public.chat_notes;
--   drop trigger if exists wish_sync on public.inquiries;
--   drop function if exists public.wish_sync();
--   do $$ begin execute (select value ->> 'crm_reflect' from public.settings where key = 'backup_u109'); end $$;
--   -- 칸까지 지우면 적어 둔 희망 날짜가 사라져요
--   alter table public.chat_notes    drop column if exists wish_date, drop column if exists wish_people, drop column if exists wish_menu;
--   alter table public.inquiries     drop column if exists wish_date, drop column if exists wish_people, drop column if exists wish_menu;
--   alter table public.customer_logs drop column if exists wish_date, drop column if exists wish_people, drop column if exists wish_menu;
--   delete from public.settings where key = 'backup_u109';
-- =========================================================

-- universe97 · 예약 고객 확정 · 손님 취소 요청 · 업체 알림 기록 · 예약 조회 허점 수정
--  · 이 파일에는 연락처 · 손님 정보가 적혀 있지 않아요 (표 모양과 기능만)
--  · universe96 다음에 실행 · 지우는 데이터 없음 · 두 번 실행해도 괜찮아요
--  · 바뀌는 동작: ① 손님의 '예약 취소'는 바로 취소가 아니라 '취소 요청' ② 예약 조회는 5번 틀리면 10분 잠금

-- 0) 실행 전 백업 (바꾸기 전 함수 · 잠긴 표)
create table if not exists public.backup_u97 (name text primary key, def text not null, at timestamptz not null default now());
alter table public.backup_u97 enable row level security;
revoke all on public.backup_u97 from anon, authenticated;
insert into public.backup_u97 (name, def)
select f, pg_get_functiondef(f::regprocedure) from unnest(array['public.customer_action(text,text,int)', 'public.find_booking(text,text)',
  'public.bookings_chat()', 'public.slack_booking_ev()', 'public.crm_reflect(text,uuid,uuid,text)']) f
where to_regprocedure(f) is not null
on conflict (name) do nothing;

-- 1) 칸 추가
alter table public.bookings add column if not exists cancel_req_at timestamptz;      -- 손님이 취소를 요청한 시각 (상태는 그대로)
alter table public.bookings add column if not exists cancel_denied_at timestamptz;   -- 관리자가 거절한 시각
alter table public.bookings add column if not exists cancel_reason text;             -- 취소 확정 때 적는 사유 (선택)
alter table public.customer_logs add column if not exists inquiry_id uuid;           -- 카톡 · 전화 직접 입력 문의
create table if not exists public.find_attempts (k text not null, at timestamptz not null default now());
alter table public.find_attempts enable row level security;
revoke all on public.find_attempts from anon, authenticated;

-- 2) 문의 번호 · 임시 손님 합치기 (안에서만 쓰는 함수)
create or replace function public.crm_inq_no(i uuid) returns text language sql immutable as $$ select upper(left(replace(i::text, '-', ''), 8)) $$;

create or replace function public.crm_merge(ref_id uuid, cid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if ref_id is null or cid is null or ref_id = cid then return; end if;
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
end $$;
revoke all on function public.crm_merge(uuid, uuid) from public, anon, authenticated;

-- 3) 'CRM에 반영' (카톡 · 전화 문의까지)
drop function if exists public.crm_reflect(text, uuid, uuid, text);
create or replace function public.crm_reflect(p_status text, p_thread uuid default null, p_booking uuid default null, p_reason text default null, p_inquiry uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  th chat_threads; b bookings; q inquiries; n_name text; n_contact text;
  v_name text; v_contact text; v_lang text; k text; cid uuid; ref_id uuid; ref_key text;
  created boolean := false; added boolean := false; restored boolean := false; log_id bigint;
  label text; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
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
    insert into customer_logs (customer_id, kind, status, reason, thread_id, booking_id, inquiry_id, body)
    values (cid, 'crm', p_status, v_reason, th.id, b.id, p_inquiry,
      'CRM 반영 · ' || label || case when b.id is not null then ' · 예약 ' || b.code else '' end
      || case when th.id is not null then ' · 문의 #' || crm_inq_no(th.id) when p_inquiry is not null then ' · 문의 #' || crm_inq_no(p_inquiry) else '' end
      || case when v_reason is not null then E'\n취소 사유: ' || v_reason else '' end);
    added := true;
  elsif v_reason is not null then
    update customer_logs set reason = v_reason, body = split_part(body, E'\n', 1) || E'\n취소 사유: ' || v_reason where id = log_id and reason is distinct from v_reason;
    if found then added := true; end if;
  end if;

  return jsonb_build_object('customer_id', cid, 'created', created, 'added', added, 'restored', coalesce(restored, false),
    'name', (select name from customers where id = cid));
end $$;
revoke all on function public.crm_reflect(text, uuid, uuid, text, uuid) from public, anon;
grant execute on function public.crm_reflect(text, uuid, uuid, text, uuid) to authenticated;

-- 4) 상담으로 '예약'한 손님을 확정 → 예약 페이지에 한 번만 등록
create or replace function public.crm_confirm_new(p_log bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l customer_logs; c customers; b bookings; k text; other uuid;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select * into l from customer_logs where id = p_log and kind = 'crm' for update;
  if not found then raise exception '반영 기록을 찾을 수 없어요'; end if;
  if l.booking_id is not null then
    select * into b from bookings where id = l.booking_id;
    if found and b.status <> 'cancelled' then return jsonb_build_object('id', b.id, 'code', b.code, 'created', false); end if;
  end if;
  select * into c from customers where id = l.customer_id;
  if coalesce(p ->> 'shop_id', '') = '' or coalesce(p ->> 'visit_date', '') = '' or coalesce(p ->> 'customer_name', '') = '' then
    raise exception '업체 · 날짜 · 손님 이름이 필요해요';
  end if;
  -- 같은 손님 · 같은 업체 · 같은 날짜와 시간 예약이 이미 있으면 그 예약을 써요
  select * into b from bookings where customer_id = c.id and shop_id = p ->> 'shop_id' and visit_date = (p ->> 'visit_date')::date
    and coalesce(visit_time, '') = coalesce(p ->> 'visit_time', '') and status not in ('cancelled', 'rejected', 'noshow') limit 1;
  if found then
    if b.status in ('requested', 'shop_ok', 'reschedule') then update bookings set status = 'confirmed' where id = b.id returning * into b; end if;
    update customer_logs set booking_id = b.id where id = l.id;
    return jsonb_build_object('id', b.id, 'code', b.code, 'created', false);
  end if;
  -- 연락처를 지금 처음 적었다면 임시 손님의 열쇠를 먼저 바꿔 둬요
  k := contact_key(p ->> 'contact');
  if k is not null and c.key ~ '^(chat|bk|inq):' and not exists (select 1 from customers where key = k) then
    update customers set key = k, contact = p ->> 'contact' where id = c.id;
  end if;
  perform set_config('app.chat_thread', coalesce(l.thread_id::text, ''), true);
  insert into bookings (shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price, visit_date, visit_time,
                        customer_name, contact, note, lang, source, status, commission_rate)
  values (p ->> 'shop_id', p ->> 'shop_name', p ->> 'menu_name', (p ->> 'menu_min')::int, (p ->> 'unit_price')::bigint,
    greatest(1, coalesce((p ->> 'people')::int, 1)), (p ->> 'list_price')::bigint, (p ->> 'visit_date')::date, nullif(p ->> 'visit_time', ''),
    p ->> 'customer_name', coalesce(p ->> 'contact', ''), p ->> 'note', coalesce(nullif(p ->> 'lang', ''), 'ko'), coalesce(nullif(p ->> 'source', ''), 'etc'),
    'confirmed', coalesce((p ->> 'commission_rate')::numeric, 0))
  returning * into b;
  perform set_config('app.chat_thread', '', true);
  -- 예약은 이 손님 카드에 묶어요 (연락처로 자동 연결된 카드가 다르면 한 장으로 합쳐요)
  select customer_id into other from bookings where id = b.id;
  if other is null then
    update bookings set customer_id = c.id where id = b.id;
  elsif other <> c.id then
    if (select key from customers where id = c.id) ~ '^(chat|bk|inq):' then
      perform crm_merge(c.id, other);
    elsif not exists (select 1 from bookings where customer_id = other and id <> b.id)
      and not exists (select 1 from customer_logs where customer_id = other and kind <> 'consent') then
      perform crm_merge(other, c.id);                       -- 방금 이 예약 때문에 생긴 빈 카드
    else
      update bookings set customer_id = c.id where id = b.id;
    end if;
  end if;
  update customer_logs set booking_id = b.id, body = body || E'\n예약 확정 · ' || b.code where id = l.id;
  if l.inquiry_id is not null then update inquiries set booking_code = b.code, result = 'book', updated_at = now() where id = l.inquiry_id; end if;
  return jsonb_build_object('id', b.id, 'code', b.code, 'created', true);
end $$;
revoke all on function public.crm_confirm_new(bigint, jsonb) from public, anon;
grant execute on function public.crm_confirm_new(bigint, jsonb) to authenticated;

-- 5) 관리자: 취소 확정 / 취소 거절
create or replace function public.booking_cancel_decide(p_booking uuid, p_ok boolean, p_reason text default null)
returns bookings language plpgsql security definer set search_path = public as $$
declare b bookings; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception '예약을 찾을 수 없어요'; end if;
  if p_ok then
    if b.status = 'cancelled' then return b; end if;
    if b.status in ('visited', 'settled', 'noshow') then raise exception '이미 방문 처리된 예약은 취소할 수 없어요'; end if;
    update bookings set status = 'cancelled', cancel_req_at = null, cancel_denied_at = null, cancel_reason = v_reason where id = b.id returning * into b;
    perform crm_reflect('cancelled', null, b.id, v_reason);
  else
    if b.cancel_req_at is null then return b; end if;
    update bookings set cancel_req_at = null, cancel_denied_at = now() where id = b.id returning * into b;
    insert into booking_events (booking_id, action, detail) values (b.id, 'cancel_denied', '{}');
  end if;
  return b;
end $$;
revoke all on function public.booking_cancel_decide(uuid, boolean, text) from public, anon;
grant execute on function public.booking_cancel_decide(uuid, boolean, text) to authenticated;

-- 6) 손님: 취소 요청 상태만 읽기 (예약확인증 열쇠가 있어야 해요 · 연락처는 안 돌려줘요)
create or replace function public.booking_cancel_state(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('req', cancel_req_at is not null and status <> 'cancelled', 'denied', cancel_denied_at is not null)
  from bookings where customer_token = t and length(t) >= 20
$$;
revoke all on function public.booking_cancel_state(text) from public;
grant execute on function public.booking_cancel_state(text) to anon, authenticated;

-- 7) 손님의 '취소'는 요청으로
create or replace function public.customer_action(t text, action text, pick int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; o jsonb;
begin
  perform set_config('app.actor', '손님', true);
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then raise exception '예약을 찾을 수 없어요'; end if;
  if action = 'visited' then
    if b.customer_visit_at is null then
      update bookings set customer_visit_at = now() where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_visited', '{}');
    end if;
  elsif action = 'cancel' then
    if b.status not in ('requested', 'shop_ok', 'confirmed', 'rejected', 'reschedule') then raise exception '이미 처리된 예약이라 취소할 수 없어요. 상담으로 문의해 주세요'; end if;
    -- 바로 취소하지 않아요: '취소 요청 중'으로 두고 관리자가 확정하거나 거절해요
    if b.cancel_req_at is null then
      update bookings set cancel_req_at = now(), cancel_denied_at = null where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'cancel_requested', '{}');
    end if;
  elsif action = 'kakao' then   -- 손님이 '카톡으로 확정 받기'를 누름 (채널 채팅방이 생겼을 가능성)
    if not exists (select 1 from booking_events e where e.booking_id = b.id and e.action = 'customer_kakao') then
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_kakao', '{}');
    end if;
  elsif action = 'pick' then
    if b.status <> 'reschedule' then raise exception '지금은 시간을 바꿀 수 없어요. 상담으로 문의해 주세요'; end if;
    o := b.offer_times -> pick;
    if o is null then raise exception '고른 시간을 찾을 수 없어요'; end if;
    update bookings set visit_date = (o ->> 'date')::date, visit_time = o ->> 'time', status = 'requested',
      sent_to_shop_at = null, shop_replied_at = null, change_count = change_count + 1,
      offer_times = '[]'::jsonb, proposed_times = '[]'::jsonb
    where id = b.id;
  else
    raise exception '알 수 없는 요청이에요';
  end if;
  return booking_for_customer(t);
end $$;

-- 8) 예약 조회: 연락처 비교를 바로잡고 (한글이 지워지던 허점), 5번 틀리면 10분 잠금
create or replace function public.find_booking(c text, ct text) returns text
language plpgsql security definer set search_path = public as $$
declare tok text; kc text := 'c:' || upper(btrim(coalesce(c, ''))); ip text; ki text;
begin
  begin ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1); exception when others then ip := ''; end;
  ki := 'i:' || encode(sha256(convert_to(coalesce(nullif(btrim(ip), ''), 'none'), 'UTF8')), 'hex');
  if (select count(*) from find_attempts where k = kc and at > now() - interval '10 minutes') >= 5
     or (ip <> '' and (select count(*) from find_attempts where k = ki and at > now() - interval '15 minutes') >= 20) then
    raise exception 'Too many tries';
  end if;
  select customer_token into tok from bookings
  where upper(trim(code)) = upper(trim(c))
    -- 전화는 국가번호까지 정리해서, 글자는 한글도 그대로 비교. 예전에 되던 조회(영문 · 숫자 6자 이상 일치)는 그대로 돼요
    and (contact_key(contact) = contact_key(ct)
      or (ct !~ '[가-힣]' and length(regexp_replace(lower(ct), '[^0-9a-z@._]', '', 'g')) >= 6
          and regexp_replace(lower(contact), '[^0-9a-z@._]', '', 'g') = regexp_replace(lower(ct), '[^0-9a-z@._]', '', 'g')))
  limit 1;
  if tok is null then
    insert into find_attempts (k) values (kc); if ip <> '' then insert into find_attempts (k) values (ki); end if;
    if random() < 0.05 then delete from find_attempts where at < now() - interval '1 day'; end if;
  end if;
  return tok;
end $$;
grant execute on function public.find_booking(text, text) to anon, authenticated;

-- 9) 상담에서 확정하면 그 대화에 '확정' 안내
create or replace function public.bookings_chat() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; tid text := nullif(current_setting('app.chat_thread', true), '');
begin
  if tg_op = 'INSERT' then
    -- 상담 대화에서 확정한 예약은 그 대화에 이어 붙여요 (새 대화를 만들지 않게)
    if tid is not null then update chat_threads set booking_id = new.id where id = tid::uuid and (booking_id is null or booking_id in (select id from bookings where status in ('cancelled','rejected','noshow','visited','settled'))); end if;
    k := case when new.status = 'confirmed' then 'confirmed' else 'new' end;
  elsif new.status is distinct from old.status then
    k := case new.status when 'confirmed' then 'confirmed' when 'reschedule' then 'reschedule' when 'cancelled' then 'cancelled'
           when 'requested' then case when old.status = 'reschedule' then 'moved' end end;
  end if;
  if k is not null then
    begin perform chat_post_booking(new.id, chat_booking_msg(new, k));
    exception when others then null;   -- 채팅이 안 돼도 예약 처리는 절대 막지 않아요
    end;
  end if;
  return null;
end $$;

-- 10) 취소 요청이 오면 슬랙 알림
create or replace function public.slack_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; head text; ev text; m text; st text;
begin
  select * into b from bookings where id = new.booking_id;
  if b is null then return new; end if;
  head := '`' || b.code || '` *' || coalesce(b.shop_name, '업체 미정') || '* · ' || coalesce(to_char(b.visit_date, 'MM/DD'), '날짜 미정')
          || coalesce(' ' || b.visit_time, '') || ' · ' || b.people || '명';
  st := case new.detail -> 'status' ->> 1 when 'confirmed' then '✅ 확정' when 'rejected' then '❌ 불가' when 'visited' then '🙌 방문 완료'
        when 'cancelled' then '🚫 취소' when 'noshow' then '👻 노쇼' when 'settled' then '💰 정산 완료' when 'requested' then '📥 업체 확인 대기로' when 'shop_ok' then '👍 가능 (엉클데이 확정 대기)' when 'reschedule' then '🔁 시간 변경 안내' else null end;
  if new.action = 'created' then
    ev := 'booking'; m := '📅 새 예약' || case when new.actor = '손님' then ' (사이트에서 손님이 직접)' else ' (' || nick(new.actor) || ' 등록)' end || E'\n' || head;
  elsif new.actor = '업체' then
    ev := 'shop';
    if new.action = 'shop_memo' then m := '🏪 업체 메모: ' || coalesce(new.detail ->> 'memo', '') || E'\n' || head;
    elsif st is not null then m := '🏪 업체가 링크로 답했어요: ' || st || coalesce(' · 결제 ' || slack_money(b.paid_amount), '') || E'\n' || head;
    else return new; end if;
  elsif new.actor = '손님' then
    ev := 'customer';
    if new.action = 'cancel_requested' then m := '🙏 손님이 취소를 요청했어요 · 관리자에서 확정 또는 거절해 주세요' || E'\n' || head;
    elsif new.action = 'customer_visited' then m := '🙋 손님이 "다녀왔어요"를 눌렀어요' || E'\n' || head;
    elsif st is not null then m := '🙋 손님: ' || st || E'\n' || head;
    else return new; end if;
  else
    return new;   -- 관리자가 바꾼 건 보내지 않아요 (본인이 한 일)
  end if;
  perform slack_send(ev, m || E'\n<https://www.uncleday.com/admin.html|관리자에서 보기>');
  return new;
end $$;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 앞의 '--' 를 지우고 실행)
--  · 먼저 화면도 이전 버전으로 되돌리세요. 새로 만든 예약은 남아요
-- ---------------------------------------------------------------
-- (거절 · 확정 전에 남은 '취소 요청'은 사라져요. 되돌리기 전에 먼저 처리하세요)
-- drop function if exists public.crm_reflect(text, uuid, uuid, text, uuid);
-- do $$ declare r record; begin for r in select def from public.backup_u97 loop execute r.def; end loop; end $$;
-- revoke all on function public.crm_reflect(text, uuid, uuid, text) from public, anon;
-- grant execute on function public.crm_reflect(text, uuid, uuid, text) to authenticated;
-- drop function if exists public.crm_confirm_new(bigint, jsonb);
-- drop function if exists public.booking_cancel_decide(uuid, boolean, text);
-- drop function if exists public.booking_cancel_state(text);
-- drop function if exists public.crm_merge(uuid, uuid);
-- drop function if exists public.crm_inq_no(uuid);
-- alter table public.bookings drop column if exists cancel_req_at, drop column if exists cancel_denied_at, drop column if exists cancel_reason;
-- alter table public.customer_logs drop column if exists inquiry_id;
-- 백업이 더 필요 없으면: drop table public.backup_u97;

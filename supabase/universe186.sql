-- universe186 · 채팅 손님과 따로 만든 예약을 예약번호로 연결 (관리자만)
--  · 새 표 booking_chat_links: 연결할 때 '이전 상태'를 적어 두는 되돌리기용 표 (관리자만 읽어요 · 연락처 없음)
--  · 새 함수 booking_link_chat(예약, 채팅, 강제로) · booking_unlink_chat(예약) · booking_dup_check(채팅, 문의)
--  · 연결하면: 예약의 손님 → 채팅 손님 · 문의 기록 '예약 번호 · 결과(예약함)' · 채팅에 예약 연결(비어 있을 때만) · 이력 한 줄
--  · 예약 상태(bookings.status) · 날짜 · 시간 · 인원은 바꾸지 않아요. 안내 언어도 자동으로 안 바꿔요 (화면이 제안만)
--  · 이미 다른 손님 · 다른 채팅에 묶인 예약이면 바로 안 묶고 conflict 를 돌려줘요 (p_force=true 로 다시 부르면 묶어요)
--  · 해제하면 이전 손님 · 이전 채팅 연결 · 이전 문의 결과로 되돌려요
--  · 두 번 실행해도 괜찮아요 · 기존 데이터는 안 바꿔요(백업할 데이터 없음 · 되돌리기 정보는 booking_chat_links)
-- 되돌리기: drop function if exists public.booking_link_chat(uuid, uuid, boolean); drop function if exists public.booking_unlink_chat(uuid);
--          drop function if exists public.booking_dup_check(uuid, uuid); drop table if exists public.booking_chat_links;

create table if not exists public.booking_chat_links (
  id              bigserial primary key,
  booking_id      uuid not null,
  thread_id       uuid not null,
  customer_id     uuid not null,          -- 연결 뒤 손님 (채팅 손님)
  prev_customer   uuid,                   -- 연결 전 예약의 손님
  moved_logs      bigint[] not null default '{}',   -- 손님을 옮긴 고객 기록
  thread_set_logs bigint[] not null default '{}',   -- 채팅 번호를 새로 적은 고객 기록
  new_log         bigint,                 -- 연결하면서 만든 고객 기록
  set_thread_bk   boolean not null default false,   -- chat_threads.booking_id 를 이때 채웠는지
  note_existed    boolean not null default false,
  prev_code       text,
  prev_result     text,
  active          boolean not null default true,
  actor           text,
  at              timestamptz not null default now(),
  unlinked_at     timestamptz
);
create unique index if not exists booking_chat_links_active_uq on public.booking_chat_links (booking_id) where active;
alter table public.booking_chat_links enable row level security;
revoke all on public.booking_chat_links from anon, authenticated;
grant select on public.booking_chat_links to authenticated;
drop policy if exists bcl_admin_read on public.booking_chat_links;
create policy bcl_admin_read on public.booking_chat_links for select to authenticated using (public.is_admin());

create or replace function public.booking_link_chat(p_booking uuid, p_thread uuid, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b bookings; th chat_threads; cid uuid; lk booking_chat_links; other_th uuid; prev_name text; was boolean;
  n_total int; n_logs int; mv bigint[]; ts bigint[]; nl bigint; sb boolean := false; ne boolean; pc text; pr text; actor text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into b from bookings where id = p_booking; if not found then raise exception '예약을 찾을 수 없어요'; end if;
  select * into th from chat_threads where id = p_thread; if not found then raise exception '대화를 찾을 수 없어요'; end if;
  actor := coalesce(nullif(actor_name(), ''), '관리자');
  perform pg_advisory_xact_lock(hashtext('booking_link_chat'));
  -- 이미 이 채팅에 연결돼 있으면 그대로
  select * into lk from booking_chat_links where booking_id = b.id and active;
  was := found;
  if was and lk.thread_id = p_thread then return jsonb_build_object('linked', true, 'already', true, 'customer_id', lk.customer_id); end if;
  -- 채팅 손님 (없으면 crm_reflect 가 문의 중으로 만들어요 · 임시 열쇠 chat: 방식 그대로)
  select customer_id into cid from customer_logs where thread_id = p_thread and kind = 'crm' order by id desc limit 1;
  if cid is null then cid := (public.crm_reflect('inquiry', p_thread) ->> 'customer_id')::uuid; end if;
  if cid is null then raise exception '채팅 손님을 만들 수 없어요'; end if;
  if b.customer_id = cid and (select booking_id from chat_threads where id = p_thread) is not distinct from b.id then
    return jsonb_build_object('linked', true, 'already', true, 'customer_id', cid);
  end if;
  -- 이미 다른 손님 · 다른 채팅에 묶여 있으면 확인부터
  select id into other_th from chat_threads where booking_id = b.id and id <> p_thread limit 1;
  if not p_force and (was or other_th is not null or (b.customer_id is not null and b.customer_id <> cid and
        (select count(*) from bookings where customer_id = b.customer_id and id <> b.id) + (select count(*) from customer_logs where customer_id = b.customer_id and booking_id is distinct from b.id) > 0)) then
    select name into prev_name from customers where id = b.customer_id;
    select count(*) into n_total from bookings where customer_id = b.customer_id and id <> b.id;
    select count(*) into n_logs from customer_logs where customer_id = b.customer_id and booking_id is distinct from b.id;
    return jsonb_build_object('linked', false, 'conflict', true, 'other_thread', other_th is not null, 'was_linked', was,
      'prev_name', prev_name, 'prev_bookings', n_total, 'prev_logs', n_logs);
  end if;
  -- 이미 다른 채팅에 묶여 있던 연결은 먼저 풀어요 (되돌리기 정보 그대로 보관)
  if was then
    perform public.booking_unlink_chat(b.id);
    select * into b from bookings where id = p_booking;   -- 풀린 뒤 예약 · 채팅 연결을 다시 읽어요
    select id into other_th from chat_threads where booking_id = b.id and id <> p_thread limit 1;
    select * into th from chat_threads where id = p_thread;
  end if;
  select coalesce(array_agg(id), '{}') into mv from customer_logs where booking_id = b.id and customer_id is distinct from cid;
  update customer_logs set customer_id = cid where booking_id = b.id and customer_id is distinct from cid;
  select coalesce(array_agg(id), '{}') into ts from customer_logs where booking_id = b.id and thread_id is null and kind = 'crm';
  update customer_logs set thread_id = p_thread where booking_id = b.id and thread_id is null and kind = 'crm';
  if not exists (select 1 from customer_logs where booking_id = b.id and thread_id = p_thread and kind = 'crm') then
    insert into customer_logs (customer_id, kind, status, thread_id, booking_id, body)
    values (cid, 'crm', 'booked', p_thread, b.id, 'CRM 반영 · 예약 · 예약 ' || b.code || ' (채팅과 연결)') returning id into nl;
  end if;
  update bookings set customer_id = cid where id = b.id;
  -- 채팅 ↔ 예약 (이 채팅에 연결된 예약이 아직 없을 때만)
  if th.booking_id is null and other_th is null then update chat_threads set booking_id = b.id where id = p_thread; sb := true; end if;
  -- 문의 기록 결과 · 예약 번호
  select true, booking_code, result into ne, pc, pr from chat_notes where thread_id = p_thread;
  if ne is null then ne := false; end if;
  insert into chat_notes (thread_id, booking_code, result) values (p_thread, b.code, 'book')
  on conflict (thread_id) do update set booking_code = excluded.booking_code, result = 'book', updated_at = now();
  insert into booking_chat_links (booking_id, thread_id, customer_id, prev_customer, moved_logs, thread_set_logs, new_log, set_thread_bk, note_existed, prev_code, prev_result, actor)
  values (b.id, p_thread, cid, b.customer_id, mv, ts, nl, sb, ne, pc, pr, actor) returning * into lk;
  insert into customer_history (at, actor, action, body, customer_id, booking_id, thread_id, src)
  values (now(), actor, '채팅 손님과 예약 연결', '예약 ' || b.code, cid, b.id, p_thread, 'lk:' || lk.id)
  on conflict (src) do nothing;
  if lk.prev_customer is not null and lk.prev_customer <> cid then
    insert into customer_history (at, actor, action, body, customer_id, booking_id, src)
    values (now(), actor, '예약이 다른 손님(채팅 손님)으로 옮겨짐', '예약 ' || b.code, lk.prev_customer, b.id, 'lk:' || lk.id || ':prev') on conflict (src) do nothing;
  end if;
  return jsonb_build_object('linked', true, 'customer_id', cid, 'booking_lang', b.lang, 'thread_lang', th.lang, 'code', b.code);
end $$;
revoke all on function public.booking_link_chat(uuid, uuid, boolean) from public, anon;
grant execute on function public.booking_link_chat(uuid, uuid, boolean) to authenticated;

create or replace function public.booking_unlink_chat(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare lk booking_chat_links; b bookings; actor text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into lk from booking_chat_links where booking_id = p_booking and active;
  if not found then raise exception '연결된 기록이 없어요'; end if;
  select * into b from bookings where id = p_booking;
  actor := coalesce(nullif(actor_name(), ''), '관리자');
  if lk.new_log is not null then delete from customer_logs where id = lk.new_log; end if;
  update customer_logs set thread_id = null where id = any(lk.thread_set_logs) and thread_id = lk.thread_id;
  if lk.prev_customer is not null then update customer_logs set customer_id = lk.prev_customer where id = any(lk.moved_logs); end if;
  update bookings set customer_id = lk.prev_customer where id = p_booking and customer_id = lk.customer_id;
  if lk.set_thread_bk then update chat_threads set booking_id = null where id = lk.thread_id and booking_id = p_booking; end if;
  if lk.note_existed then update chat_notes set booking_code = lk.prev_code, result = coalesce(lk.prev_result, 'only'), updated_at = now() where thread_id = lk.thread_id;
  else update chat_notes set booking_code = null, result = 'only', updated_at = now() where thread_id = lk.thread_id and booking_code is not distinct from b.code; end if;
  update booking_chat_links set active = false, unlinked_at = now() where id = lk.id;
  insert into customer_history (at, actor, action, body, customer_id, booking_id, thread_id, src)
  values (now(), actor, '채팅 손님과 예약 연결 해제', '예약 ' || b.code, lk.customer_id, p_booking, lk.thread_id, 'lk:' || lk.id || ':off') on conflict (src) do nothing;
  return jsonb_build_object('unlinked', true, 'prev_customer', lk.prev_customer);
end $$;
revoke all on function public.booking_unlink_chat(uuid) from public, anon;
grant execute on function public.booking_unlink_chat(uuid) to authenticated;

-- 연결 없이 '예약관리로 반영'을 누를 때 중복 예약 후보 (이름 · 연락처는 돌려주지 않아요)
create or replace function public.booking_dup_check(p_thread uuid default null, p_inquiry uuid default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare cid uuid; shop text; r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_thread is not null then
    select customer_id into cid from customer_logs where thread_id = p_thread and kind = 'crm' order by id desc limit 1;
    select shop_id into shop from chat_threads where id = p_thread;
  elsif p_inquiry is not null then
    select customer_id into cid from customer_logs where inquiry_id = p_inquiry and kind = 'crm' order by id desc limit 1;
    select shop_id into shop from inquiries where id = p_inquiry;
  end if;
  select coalesce(jsonb_agg(x order by x->>'created_at' desc), '[]'::jsonb) into r from (
    select jsonb_build_object('id', b.id, 'code', b.code, 'shop_id', b.shop_id, 'shop_name', b.shop_name, 'visit_date', b.visit_date, 'visit_time', b.visit_time,
             'status', b.status, 'created_at', b.created_at, 'same', (cid is not null and b.customer_id = cid)) x
      from bookings b
     where b.status in ('requested', 'shop_ok', 'reschedule', 'confirmed')
       and not exists (select 1 from chat_threads t where t.booking_id = b.id and t.id is distinct from p_thread)
       and not exists (select 1 from booking_chat_links l where l.booking_id = b.id and l.active)
       and ((cid is not null and b.customer_id = cid)
            or (nullif(btrim(coalesce(b.contact, '')), '') is null and b.created_at > now() - interval '7 days' and (shop is null or b.shop_id = shop)))
     order by b.created_at desc limit 5) s;
  return r;
end $$;
revoke all on function public.booking_dup_check(uuid, uuid) from public, anon;
grant execute on function public.booking_dup_check(uuid, uuid) to authenticated;

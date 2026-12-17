-- universe111 · 예약 대기 이력 · 보류 풀기
--  · 이 파일에는 연락처 · 웹후크 주소 · 키가 적혀 있지 않아요
--  · universe110 다음에 실행 · 두 번 실행해도 괜찮아요
--  · '예약 대기'는 상태로 저장하지 않아요 (화면에서 계산) · 여기서는 손님 이력 줄과 '보류 풀기'만 만들어요
--  · 예약 상태(bookings)는 바꾸지 않고 · 슬랙 알림 시점도 그대로예요

insert into public.settings (key, value)
select 'backup_u111', jsonb_build_object('resv_hold', pg_get_functiondef('public.resv_hold(uuid,uuid)'::regprocedure))
on conflict (key) do nothing;

-- 아직 오픈 전이면 오픈일, 아니면 null (오픈 = 희망 날짜 - 업체 예약 가능 기간(없으면 7일), 베트남 시간 오전 9시)
create or replace function public.wish_wait_open(l public.customer_logs) returns date
language plpgsql security definer set search_path = public as $$
declare sid text; w text; win int := 7; op date;
begin
  if l.wish_date is null or l.wish_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date then return null; end if;
  sid := coalesce(
    case when l.inquiry_id is not null then wish_info('inquiry', l.inquiry_id::text) ->> 'shop_id'
         when l.thread_id is not null then wish_info('chat_note', l.thread_id::text) ->> 'shop_id' end, '');
  select data ->> 'booking_window_days' into w from shops where id = sid;
  if w ~ '^[0-9]{1,3}$' and w::int > 0 then win := w::int; end if;
  op := l.wish_date - win;
  if now() >= (op::timestamp + time '09:00') at time zone 'Asia/Ho_Chi_Minh' then return null; end if;
  return op;
end $$;
revoke all on function public.wish_wait_open(public.customer_logs) from public, anon, authenticated;

-- 손님 줄(예약이 아직 없는 손님)에 '예약 대기 (오픈 MM/DD)' 한 줄. 직접 누른 '예약 보류'가 있으면 적지 않아요
create or replace function public.wish_wait_history() returns trigger
language plpgsql security definer set search_path = public as $$
declare op date; txt text; last record;
begin
  begin
    if new.kind <> 'crm' or new.booking_id is not null or coalesce(new.status, '') not in ('inquiry', 'booked') then return null; end if;
    -- 같은 손님의 가장 새 상담 기록만 봐요
    if exists (select 1 from customer_logs x where x.customer_id = new.customer_id and x.kind = 'crm' and x.id > new.id) then return null; end if;
    -- 접수 예약이 있는 손님은 대기로 보지 않아요
    if exists (select 1 from bookings b where b.customer_id = new.customer_id and b.status in ('requested', 'shop_ok', 'reschedule', 'rejected')) then return null; end if;
    op := wish_wait_open(new);
    if op is null then return null; end if;
    txt := '(오픈 ' || to_char(op, 'MM/DD') || ')';
    select action, body into last from customer_history
     where customer_id = new.customer_id and booking_id is null and action in ('문의중', '예약함', '예약 보류', '예약 대기')
     order by id desc limit 1;
    if last.action = '예약 보류' or (last.action = '예약 대기' and last.body = txt) then return null; end if;
    insert into customer_history (at, actor, action, body, customer_id, thread_id, inquiry_id)
    values (clock_timestamp(), actor_name(), '예약 대기', txt, new.customer_id, new.thread_id, new.inquiry_id);
  exception when others then raise warning 'wish_wait_history: %', sqlerrm;   -- 이력이 실패해도 상담 저장은 막지 않아요
  end;
  return null;
end $$;
revoke all on function public.wish_wait_history() from public, anon, authenticated;

-- 이름이 history_on_log 보다 뒤라서, '문의중' · '예약함' 줄 다음에 적혀요
drop trigger if exists wish_wait_ins on public.customer_logs;
create trigger wish_wait_ins after insert on public.customer_logs for each row
  when (new.wish_date is not null) execute function public.wish_wait_history();
drop trigger if exists wish_wait_upd on public.customer_logs;
create trigger wish_wait_upd after update of wish_date on public.customer_logs for each row
  when (old.wish_date is distinct from new.wish_date) execute function public.wish_wait_history();

-- '예약 보류' (universe99 와 같고 · 이미 보류인지 볼 때 '예약 대기' 줄도 함께 봐요)
create or replace function public.resv_hold(p_customer uuid, p_booking uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; cid uuid := p_customer; last text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_booking is not null then
    select * into b from bookings where id = p_booking;
    if not found then raise exception '예약을 찾을 수 없어요'; end if;
    if b.status not in ('requested', 'shop_ok') then raise exception '문의중인 예약만 보류로 바꿀 수 있어요'; end if;
    cid := b.customer_id;
  end if;
  if cid is null and p_booking is null then raise exception '손님을 찾을 수 없어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select action into last from customer_history
   where action in ('문의중', '예약함', '예약 보류', '예약 대기')
     and case when p_booking is not null then booking_id = p_booking else customer_id = cid and booking_id is null end
   order by id desc limit 1;
  if last = '예약 보류' then return; end if;
  insert into customer_history (actor, action, body, customer_id, booking_id)
  values (actor_name(), '예약 보류', case when p_booking is not null then '예약 ' || b.code end, cid, p_booking);
end $$;
revoke all on function public.resv_hold(uuid, uuid) from public, anon;
grant execute on function public.resv_hold(uuid, uuid) to authenticated;

-- '↩ 보류 풀기': 직접 누른 보류만 풀어요. 오픈 전이면 '예약 대기', 아니면 '문의중'
create or replace function public.resv_unhold(p_customer uuid, p_booking uuid default null) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; cid uuid := p_customer; last text; l customer_logs; op date;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_booking is not null then
    select * into b from bookings where id = p_booking;
    if not found then raise exception '예약을 찾을 수 없어요'; end if;
    cid := b.customer_id;
  end if;
  if cid is null and p_booking is null then raise exception '손님을 찾을 수 없어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select action into last from customer_history
   where action in ('문의중', '예약함', '예약 보류', '예약 대기')
     and case when p_booking is not null then booking_id = p_booking else customer_id = cid and booking_id is null end
   order by id desc limit 1;
  if last is distinct from '예약 보류' then return; end if;
  if p_booking is null then
    select * into l from customer_logs where customer_id = cid and kind = 'crm' order by id desc limit 1;
    if l.booking_id is null then op := wish_wait_open(l); end if;
  end if;
  insert into customer_history (actor, action, body, customer_id, booking_id)
  values (actor_name(), case when op is null then '문의중' else '예약 대기' end,
          case when op is not null then '(오픈 ' || to_char(op, 'MM/DD') || ')'
               else concat_ws(' · ', case when p_booking is not null then '예약 ' || b.code end, '보류 풀기') end,
          cid, p_booking);
end $$;
revoke all on function public.resv_unhold(uuid, uuid) from public, anon;
grant execute on function public.resv_unhold(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';

-- 실행 결과: 2 가 나오면 성공이에요
select count(*) as wish_wait_triggers from pg_trigger where tgname in ('wish_wait_ins', 'wish_wait_upd') and not tgisinternal;

-- 되돌리기 (필요할 때만): 아래를 실행한 뒤 universe99.sql 을 한 번 더 실행해요
-- drop trigger if exists wish_wait_ins on public.customer_logs; drop trigger if exists wish_wait_upd on public.customer_logs;
-- drop function if exists public.wish_wait_history(); drop function if exists public.resv_unhold(uuid, uuid); drop function if exists public.wish_wait_open(public.customer_logs);
-- delete from public.customer_history where action = '예약 대기';

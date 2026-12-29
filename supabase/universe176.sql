-- universe176: 직접 입력 문의(카톡 · 전화)도 문의 종료 · 다시 열기 (12/29) — universe175 의 resv_flag 를 이 파일로 바꿔요 (175 를 안 돌렸어도 이것만 실행하면 돼요)
-- 버튼 한 번 = 손님 이력(customer_history) 한 줄. 새 표 · 새 칸 없음 (그래서 백업할 데이터도 없어요).
--  shop_on  → '업체 확인 중'  (채팅 문의 · 직접 입력 문의 · 예약에서 업체에 물어보는 중)
--  shop_off → '업체 확인됨'
--  recheck  → '다시 확인일' (본문 = 날짜 · 날짜를 비우면 '지움')
--  end      → '문의 종료'   (채팅 문의: 채팅방 상태를 closed 로 · 손님이 다시 쓰면 서버가 다시 열어요 / 카톡 · 전화 직접 입력 문의: 이력 한 줄만)
--  reopen   → '문의 다시 열기' (직접 입력 문의의 종료를 풀어요 · 채팅 문의는 손님이 다시 쓰거나 채팅 화면에서 다시 열어요)
--  손님에게는 아무것도 안 보내요
-- 상태는 이 줄들 중 가장 나중 줄로 정해요. 예약 상태(bookings.status)는 안 바꿔요.
-- 되돌리기: 맨 아래 주석

create or replace function public.resv_flag(p_customer uuid, p_thread uuid, p_inquiry uuid, p_booking uuid, p_kind text, p_date date default null) returns void
language plpgsql security definer set search_path = public as $$
declare act text; cid uuid := p_customer; v_body text; last_b text; last_a text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  act := case p_kind when 'shop_on' then '업체 확인 중' when 'shop_off' then '업체 확인됨' when 'recheck' then '다시 확인일' when 'end' then '문의 종료' when 'reopen' then '문의 다시 열기' end;
  if act is null then raise exception '표시를 골라 주세요'; end if;
  if p_thread is null and p_inquiry is null and p_booking is null then raise exception '대상을 찾을 수 없어요'; end if;
  if p_kind = 'end' then
    if p_thread is null and p_inquiry is null then raise exception '채팅 또는 직접 입력 문의만 종료할 수 있어요'; end if;
    if p_thread is not null then update chat_threads set status = 'closed' where id = p_thread; end if;
  end if;
  if p_kind = 'reopen' and p_inquiry is null then raise exception '직접 입력 문의만 다시 열 수 있어요'; end if;
  if cid is null and p_booking is not null then select customer_id into cid from bookings where id = p_booking; end if;
  v_body := case when p_kind = 'recheck' then coalesce(p_date::text, '지움') end;
  perform pg_advisory_xact_lock(hashtext('resv_flag'));
  -- 같은 표시를 두 번 적지 않아요 (업체 확인 중 ↔ 확인됨은 가장 나중 줄끼리 비교)
  if p_kind in ('shop_on', 'shop_off') then
    select action into last_a from customer_history
     where action in ('업체 확인 중', '업체 확인됨')
       and thread_id is not distinct from p_thread and inquiry_id is not distinct from p_inquiry and booking_id is not distinct from p_booking
     order by id desc limit 1;
    if last_a = act then return; end if;
    if p_kind = 'shop_off' and last_a is null then return; end if;
  elsif p_kind in ('end', 'reopen') then
    select action into last_a from customer_history
     where action in ('문의 종료', '문의 다시 열기')
       and thread_id is not distinct from p_thread and inquiry_id is not distinct from p_inquiry and booking_id is not distinct from p_booking
     order by id desc limit 1;
    if last_a = act and p_thread is null then return; end if;   -- 같은 표시를 두 번 적지 않아요 (채팅은 닫힘 상태를 매번 맞춰요)
    if p_kind = 'reopen' and last_a is distinct from '문의 종료' then return; end if;
  elsif p_kind = 'recheck' then
    select body into last_b from customer_history
     where action = '다시 확인일'
       and thread_id is not distinct from p_thread and inquiry_id is not distinct from p_inquiry and booking_id is not distinct from p_booking
     order by id desc limit 1;
    if last_b is not distinct from v_body or (last_b is null and v_body = '지움') then return; end if;
  end if;
  insert into customer_history (at, actor, action, body, customer_id, booking_id, thread_id, inquiry_id)
  values (clock_timestamp(), actor_name(), act, v_body, cid, p_booking, p_thread, p_inquiry);
end $$;
revoke all on function public.resv_flag(uuid, uuid, uuid, uuid, text, date) from public, anon;
grant execute on function public.resv_flag(uuid, uuid, uuid, uuid, text, date) to authenticated;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  drop function if exists public.resv_flag(uuid, uuid, uuid, uuid, text, date);   (175 로 돌아가려면 universe175.sql 을 다시 실행)

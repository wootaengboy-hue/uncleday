-- universe99 · 예약관련고객 '예약 보류'
--  · 이 파일에는 연락처 · 손님 정보가 적혀 있지 않아요 (기능만)
--  · universe98 다음에 실행 · 지우거나 고치는 데이터 없음 · 두 번 실행해도 괜찮아요
--  · '예약 보류로 바꾸기'를 누르면 손님 이력에 한 줄만 남겨요. 예약 상태(bookings)는 바뀌지 않아요

-- 0) 실행 전 백업 (잠긴 표)
create table if not exists public.backup_u99 (name text primary key, data jsonb not null, at timestamptz not null default now());
alter table public.backup_u99 enable row level security;
revoke all on public.backup_u99 from anon, authenticated;
insert into public.backup_u99 (name, data)
select 'customer_history', coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customer_history x
on conflict (name) do nothing;

-- 1) 예약 보류 (예약이 있으면 그 예약 줄, 없으면 손님 줄)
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
  -- 이미 보류면 또 적지 않아요
  select action into last from customer_history
   where action in ('문의중', '예약함', '예약 보류')
     and case when p_booking is not null then booking_id = p_booking else customer_id = cid and booking_id is null end
   order by id desc limit 1;
  if last = '예약 보류' then return; end if;
  insert into customer_history (actor, action, body, customer_id, booking_id)
  values (actor_name(), '예약 보류', case when p_booking is not null then '예약 ' || b.code end, cid, p_booking);
end $$;
revoke all on function public.resv_hold(uuid, uuid) from public, anon;
grant execute on function public.resv_hold(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 앞의 '--' 를 지우고 실행)
--  · 먼저 화면도 이전 버전으로 되돌리세요
--  · 쌓인 '예약 보류' 줄까지 지우려면 아래 delete 도 실행
-- ---------------------------------------------------------------
-- drop function if exists public.resv_hold(uuid, uuid);
-- delete from public.customer_history where action = '예약 보류';
-- 백업이 더 필요 없으면: drop table public.backup_u99;

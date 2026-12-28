-- ===============================================================
-- universe168: 손님 '방문 확인'이 엉뚱한 때 들어가거나 옛 일정의 것이 남지 않게 (2026-12-31)
--  · public.visit_ok(booking): 지금 '다녀왔어요'를 받아도 되는 예약인지
--      방문 · 정산 · 노쇼 = 예 / 접수 · 업체 확인 · 시간 변경 안내 · 거절 · 취소 = 아니오
--      확정 = 방문 시각 2시간 전부터 예 (날짜 · 시간을 못 읽으면 예 · 오류가 나도 예 = 예전 동작)
--  · customer_action('visited'): visit_ok 가 아니면 조용히 아무것도 안 해요 (오류 없음 · 예전 universe108 정의에서 한 줄만 바꿈)
--  · settle_ev: 손님 방문 확인(customer_visited)이어도 visit_ok 가 아니면 금액 확인 요청을 만들지 않아요 (universe160 정의에서 한 줄 추가)
--  · 트리거 bookings_clear_visit: 접수 · 확정 · 시간 변경 안내 · 거절 상태에서 날짜 · 시간이 바뀌면
--    옛 일정에서의 손님 방문 확인(customer_visit_at)을 지우고 booking_events 에 'visit_cleared' 한 줄을 남겨요
--    (이미 만들어진 금액 확인 요청은 건드리지 않아요 · 방문 · 정산 · 노쇼 · 취소 예약은 그대로)
--  · 백업: settings.backup_u168 (두 함수의 예전 정의) · 두 번 실행해도 한 번만 바뀌어요 · 연락처 · 개인정보 없음
--  · 되돌리기(맨 아래 주석)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u168', jsonb_build_object(
  'customer_action', pg_get_functiondef('public.customer_action(text,text,integer)'::regprocedure),
  'settle_ev', pg_get_functiondef('public.settle_ev()'::regprocedure))
on conflict (key) do nothing;

create or replace function public.visit_ok(b public.bookings) returns boolean
language plpgsql stable set search_path = public as $$
begin
  if b.status in ('visited', 'settled', 'noshow') then return true; end if;
  if b.status is distinct from 'confirmed' then return false; end if;
  if b.visit_date is null or b.visit_time is null or b.visit_time !~ '^\d{1,2}:\d{2}$' then return true; end if;
  return now() >= ((b.visit_date + b.visit_time::time) at time zone 'Asia/Ho_Chi_Minh') - interval '2 hours';
exception when others then
  return true;
end $$;
grant execute on function public.visit_ok(public.bookings) to anon, authenticated;

do $$
declare def text; pat text; n int;
begin
  -- 1) customer_action
  def := pg_get_functiondef('public.customer_action(text,text,integer)'::regprocedure);
  if position('public.visit_ok(b)' in def) = 0 then
    pat := 'if b.customer_visit_at is null then';
    n := (length(def) - length(replace(def, pat, ''))) / length(pat);
    if n <> 1 then raise exception 'customer_action 정의가 예상과 달라요 (바꾸지 않았어요)'; end if;
    execute replace(def, pat, 'if b.customer_visit_at is null and public.visit_ok(b) then');
  end if;
  -- 2) settle_ev
  def := pg_get_functiondef('public.settle_ev()'::regprocedure);
  if position('public.visit_ok(b)' in def) = 0 then
    pat := 'select * into b from bookings where id = new.booking_id;';
    n := (length(def) - length(replace(def, pat, ''))) / length(pat);
    if n <> 1 then raise exception 'settle_ev 정의가 예상과 달라요 (바꾸지 않았어요)'; end if;
    execute replace(def, pat, pat || E'\n    if src = ''customer'' and not public.visit_ok(b) then return new; end if;');
  end if;
end $$;

create or replace function public.bookings_clear_visit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.customer_visit_at is not null
     and (new.visit_date is distinct from old.visit_date or new.visit_time is distinct from old.visit_time)
     and new.status in ('requested', 'shop_ok', 'confirmed', 'reschedule', 'rejected') then
    insert into booking_events (booking_id, action, detail)
    values (new.id, 'visit_cleared', jsonb_build_object('memo',
      '이전 일정(' || coalesce(old.visit_date::text, '') || ' ' || coalesce(old.visit_time, '') || ')에서의 손님 방문 확인(' || to_char(old.customer_visit_at at time zone 'Asia/Ho_Chi_Minh', 'MM-DD HH24:MI') || ')을 지웠어요'));
    new.customer_visit_at := null;
  end if;
  return new;
end $$;
revoke all on function public.bookings_clear_visit() from public, anon, authenticated;
drop trigger if exists bookings_clear_visit on public.bookings;
create trigger bookings_clear_visit before update of visit_date, visit_time on public.bookings
  for each row execute function public.bookings_clear_visit();

-- ↩ 되돌리기: drop trigger bookings_clear_visit on public.bookings;
--   settings 'backup_u168' 의 customer_action · settle_ev 정의를 꺼내 다시 실행 · drop function public.visit_ok(public.bookings);

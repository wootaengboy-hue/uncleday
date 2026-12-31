-- universe195 — 취소된 '0원 입금 완료' 줄 되살리기 (정산서 · 관리자 전용)
-- 배경: [0원 처리 되돌리기]를 잘못 눌러 '취소됨'이 된 0원 줄을 화면에서 다시 '입금 완료 ₫0'으로 되돌려요.
-- 하는 일 (한 번에, 중간에 실패하면 전부 취소):
--   1) 취소된 건별 정산 줄(결제액 0 · 수수료 0)을 '입금 완료'로 되돌려요 (입금일은 만든 날 그대로)
--   2) 그 예약을 다시 '정산 완료'로 바꾸고 정산서에 연결해요
--   3) 예약 이력(booking_events)에 'settle_restored' 한 줄 남겨요
-- 거절하는 경우: 금액이 있는 줄 · 월 묶음 정산서 · '0원 처리 정정'으로 취소한 줄 · 예약이 이미 다른 정산서에 들어갔거나 금액이 입력된 경우
-- 연락처 · 개인정보 없음 · 두 번 실행해도 같아요 (함수만 만들어요 · 함수를 쓸 때만 해당 줄이 바뀌어요)
create or replace function public.settle_one_restore(p_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare s public.settlements; b public.bookings;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  select * into s from public.settlements where id = p_id for update;
  if not found or s.kind is distinct from 'each' then return jsonb_build_object('ok', false, 'reason', 'not_each'); end if;
  if s.status <> 'void' then return jsonb_build_object('ok', false, 'reason', 'not_void'); end if;
  if coalesce(s.total_paid, 0) <> 0 or coalesce(s.total_commission, 0) <> 0 then return jsonb_build_object('ok', false, 'reason', 'not_zero'); end if;
  if coalesce(s.memo, '') like '%0원 처리 정정%' then return jsonb_build_object('ok', false, 'reason', 'corrected'); end if;
  if s.booking_id is null then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  select * into b from public.bookings where id = s.booking_id for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if b.status <> 'visited' or b.settlement_id is not null or coalesce(b.paid_amount, 0) <> 0 then
    return jsonb_build_object('ok', false, 'reason', 'booking_changed');
  end if;
  if exists (select 1 from public.settlements x where x.booking_id = b.id and x.status <> 'void' and x.id <> s.id) then
    return jsonb_build_object('ok', false, 'reason', 'booking_changed');
  end if;
  update public.settlements set status = 'paid', paid_at = s.created_at where id = s.id;
  update public.bookings set settlement_id = s.id, status = 'settled' where id = b.id;
  insert into public.booking_events (booking_id, actor, action, detail)
  values (b.id, coalesce(public.actor_name(), 'admin'), 'settle_restored', jsonb_build_object('settlement', s.id));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.settle_one_restore(uuid) from public, anon;
grant execute on function public.settle_one_restore(uuid) to authenticated;

-- 확인: 함수 1
select count(*) as fns from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'settle_one_restore';

-- 되돌리기: drop function if exists public.settle_one_restore(uuid);
--   (이미 되살린 줄은 예약 이력 'settle_restored' 로 남아 있고, 다시 '0원 처리 되돌리기'로 취소할 수 있어요)

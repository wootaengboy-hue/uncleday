-- universe193 — 예전 '0원 입금 완료' 줄의 실제 금액 확정 (정산서 개편 · 관리자 전용)
-- 배경: 초창기에 계약 전 업체의 방문 건을 결제액 0원으로 '입금 완료' 처리해 둔 건별 정산서 줄이 있어요.
--       입점일 이후 방문인데 금액을 안 적은 줄은, 직원이 실제 금액을 확인한 뒤 이 함수로 확정해요 (자동으로 확정하지 않아요).
-- 하는 일 (한 번에, 중간에 실패하면 전부 취소):
--   1) 그 0원 줄(건별 정산 · 예약 1건 · 입금 완료 · 결제액 0 · 수수료 0)을 '취소됨'으로 바꿔요 (줄은 지우지 않고 기록으로 남겨요 · 메모에 '0원 처리 정정')
--   2) 예약을 '방문 완료'로 되돌리고 정산서 연결을 풀어요 (settle_one_undo 와 같은 방식)
--   3) 입력한 결제 금액 · 수수료율을 예약에 저장해요 → 건별 정산 목록에 '입금 대기'로 나타나요 · 돈이 들어오면 그때 입금 확인
--   4) 예약 이력(booking_events)에 한 줄 남겨요
-- 이 줄(₫0 · 입금 완료 · 건별 1건)에만 쓸 수 있고, 다른 정산서 · 금액 있는 줄 · 월 묶음 정산서는 거절해요
-- 연락처 · 개인정보 없음 · 두 번 실행해도 같아요 (함수만 만들어요 · 기존 데이터는 바뀌지 않아요 · 함수를 쓸 때만 해당 줄이 바뀌고 이력이 남아요)
create or replace function public.zero_confirm(p_booking uuid, p_amount bigint, p_rate numeric, p_memo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare b public.bookings; s public.settlements;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  if p_amount is null or p_amount <= 0 or p_amount > 100000000000 then return jsonb_build_object('ok', false, 'reason', 'bad_amount'); end if;
  if p_rate is null or p_rate <= 0 or p_rate > 100 then return jsonb_build_object('ok', false, 'reason', 'bad_rate'); end if;
  select * into b from public.bookings where id = p_booking for update;
  if not found then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if b.status <> 'settled' or b.settlement_id is null then return jsonb_build_object('ok', false, 'reason', 'not_zero_row'); end if;
  select * into s from public.settlements where id = b.settlement_id for update;
  if not found or s.kind is distinct from 'each' or s.status <> 'paid' or coalesce(s.booking_count, 1) <> 1
     or s.booking_id is distinct from b.id or coalesce(s.total_paid, 0) <> 0 or coalesce(s.total_commission, 0) <> 0
     or coalesce(b.paid_amount, 0) <> 0 then
    return jsonb_build_object('ok', false, 'reason', 'not_zero_row');
  end if;
  update public.settlements set status = 'void', paid_at = null,
         memo = left(coalesce(s.memo, '') || ' · 0원 처리 정정', 300) where id = s.id;
  update public.bookings set status = 'visited' where id = b.id;                                   -- 정산 완료 잠금 풀기 (settle_one_undo 와 같아요)
  update public.bookings set settlement_id = null, paid_amount = p_amount, commission_rate = p_rate, amount_basis = null where id = b.id;
  insert into public.booking_events (booking_id, actor, action, detail)
  values (b.id, coalesce(public.actor_name(), 'admin'), 'zero_confirmed', jsonb_build_object('settlement', s.id, 'memo', nullif(left(coalesce(p_memo, ''), 200), '')));
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.zero_confirm(uuid, bigint, numeric, text) from public, anon;
grant execute on function public.zero_confirm(uuid, bigint, numeric, text) to authenticated;

-- 확인: 함수 1
select count(*) as fns from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'zero_confirm';

-- 되돌리기: drop function if exists public.zero_confirm(uuid, bigint, numeric, text);
--   (이 함수로 이미 확정한 줄은 정산서 '취소됨' 기록 + 예약 이력 'zero_confirmed' 로 남아 있어요)

-- universe211: 예약의 수수료율이 0 · 비어 있는 기존 예약에 업체 계약 율 채우기 (연락처 · 개인정보 없음 · universe210 다음에 실행)
--  대상: 상태 confirmed · visited · 정산서에 안 묶임(settlement_id 없음) · 정산 완료 아님 · 🧪 테스트 예약 아님 ·
--        예약 율이 0 또는 비어 있음 · 업체(shop_private.commission_rate)에 0 보다 큰 율이 있음
--  바꾸는 것: commission_rate 한 칸만 (금액 paid_amount · 상태 · 업체는 안 건드려요)
--  알아 둘 것: 수수료(commission)는 DB 가 '결제 금액 × 율'로 스스로 계산해 두는 칸이라, 결제 금액이 이미 있는 예약은 율을 채우면 수수료가 자동으로 따라와요 (이 파일이 따로 다시 계산하는 것은 아니에요)
--  두 번 실행해도 안전해요 (한 번 채우면 율이 0 이 아니라서 다시 대상이 안 돼요) · 정산 완료 · 0 이 아닌 율은 안 덮어써요

-- 0) 백업: 바꾸기 전 대상 예약의 율 (예약 id · 옛 율 · 업체 율) — 한 번만 만들어요
create table if not exists public.backup_u211_bookings (
  booking_id uuid primary key, shop_id text, old_rate numeric, new_rate numeric, status text, backed_at timestamptz not null default now()
);
alter table public.backup_u211_bookings enable row level security;   -- 정책 없음 = 관리자 SQL 편집기에서만 읽어요

insert into public.backup_u211_bookings (booking_id, shop_id, old_rate, new_rate, status)
select b.id, b.shop_id, b.commission_rate, sp.commission_rate, b.status
from public.bookings b
join public.shop_private sp on sp.shop_id = b.shop_id and coalesce(sp.commission_rate, 0) > 0
where coalesce(b.commission_rate, 0) = 0
  and b.status in ('confirmed', 'visited')
  and b.settlement_id is null
  and not public.booking_is_test(b.id)
on conflict (booking_id) do nothing;

-- 1) 율 채우기 (백업에 있는 예약만 · 정산 완료가 된 것은 다시 걸러요)
update public.bookings b
set commission_rate = q.new_rate
from public.backup_u211_bookings q
where q.booking_id = b.id
  and coalesce(b.commission_rate, 0) = 0
  and b.settlement_id is null and b.status in ('confirmed', 'visited')
  and coalesce(q.new_rate, 0) > 0;

-- 확인 (읽기만 · 건수만)
select (select count(*) from public.backup_u211_bookings) as 백업한_예약,
       (select count(*) from public.backup_u211_bookings q join public.bookings b on b.id = q.booking_id where coalesce(b.commission_rate, 0) = q.new_rate) as 율_채워진_예약,
       (select count(*) from public.bookings b join public.shop_private sp on sp.shop_id = b.shop_id and coalesce(sp.commission_rate, 0) > 0
         where coalesce(b.commission_rate, 0) = 0 and b.status in ('confirmed', 'visited') and b.settlement_id is null and not public.booking_is_test(b.id)) as 아직_율_0인_예약;

-- 되돌리기 (필요할 때만): 백업의 옛 율로 돌려요 (정산 완료가 된 예약은 제외)
--   update public.bookings b set commission_rate = q.old_rate from public.backup_u211_bookings q
--   where q.booking_id = b.id and b.settlement_id is null and b.status in ('confirmed', 'visited') and b.commission_rate = q.new_rate;

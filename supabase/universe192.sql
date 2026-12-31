-- universe192 — 정산서 개편 2단계: '가상 계산용 결제 금액' 별도 저장 (관리자 전용 · 정산 · 대시보드 · 예약 금액과 무관)
-- 이유: 정산서에 들어간 예약(상태 '정산 완료')은 결제 금액이 잠겨 있어요. 예전 '0원 입금 완료' 줄은 그대로 두고,
--       실제 결제 금액을 아는 건만 이 표에 가상 계산용 금액을 따로 적어요. (bookings · settlements 는 건드리지 않아요)
-- 연락처 · 개인정보 없음 · 두 번 실행해도 같아요 · 표는 새로 만드는 것이라 백업할 기존 데이터 없음
create table if not exists public.settle_virtual (
  booking_id uuid primary key references public.bookings(id) on delete cascade,
  amount     bigint not null check (amount >= 0 and amount <= 100000000000),
  memo       text,
  set_by     text,
  set_at     timestamptz not null default now()
);
alter table public.settle_virtual enable row level security;
drop policy if exists admin_read on public.settle_virtual;
create policy admin_read on public.settle_virtual for select to authenticated using (public.is_admin());
-- 표 직접 쓰기는 막고(정책 없음) 아래 함수로만 써요

create or replace function public.virtual_set(p_booking uuid, p_amount bigint, p_memo text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare st text;
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  select status into st from public.bookings where id = p_booking;
  if st is null then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if st not in ('visited', 'settled') then return jsonb_build_object('ok', false, 'reason', 'not_visited'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 100000000000 then return jsonb_build_object('ok', false, 'reason', 'bad_amount'); end if;
  insert into public.settle_virtual (booking_id, amount, memo, set_by, set_at)
  values (p_booking, p_amount, nullif(left(coalesce(p_memo, ''), 200), ''), coalesce(auth.jwt() ->> 'email', ''), now())
  on conflict (booking_id) do update set amount = excluded.amount, memo = excluded.memo, set_by = excluded.set_by, set_at = excluded.set_at;
  return jsonb_build_object('ok', true);
end $$;

create or replace function public.virtual_clear(p_booking uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then return jsonb_build_object('ok', false, 'reason', 'forbidden'); end if;
  delete from public.settle_virtual where booking_id = p_booking;
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.virtual_set(uuid, bigint, text), public.virtual_clear(uuid) from public, anon;
grant execute on function public.virtual_set(uuid, bigint, text), public.virtual_clear(uuid) to authenticated;

-- 확인: 표 1 · 함수 2 · 정책 1
select (select count(*) from pg_tables where schemaname = 'public' and tablename = 'settle_virtual') as tbl,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('virtual_set', 'virtual_clear')) as fns,
       (select count(*) from pg_policies where schemaname = 'public' and tablename = 'settle_virtual') as policies;

-- 되돌리기:
--   drop function if exists public.virtual_set(uuid, bigint, text), public.virtual_clear(uuid);
--   drop table if exists public.settle_virtual;

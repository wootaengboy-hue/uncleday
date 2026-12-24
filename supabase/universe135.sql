-- universe135: 업체 상세 '진행 중인 혜택' 상자 -- 12/24
-- 새 표 2개뿐이에요 (기존 표 · 함수는 안 바꿈 → 따로 백업할 데이터 없음 · 되돌리기 SQL 은 파일 끝).
-- 이 혜택은 '보여 주기만' 해요: 가격 계산 · 최저가 · 가격표 · 예약 할인(🎁 할인 이벤트 shops.data.promos)과 완전히 따로예요.
--   shop_benefits         손님에게 보이는 표 (제목 · 한 줄 설명 · 조건 · 기간 · 업체 확인일) · 읽기는 '숨김 아님 + 오늘(베트남 시간)이 기간 안 + 공개 업체'만
--   shop_benefit_private  관리자 전용 근거 메모 (업체가 알려 준 방법 등) · 손님 표와 따로라 손님 쪽으로 절대 안 나가요
-- 쓰기는 관리자(is_admin)만 — 현장 영업 계정(is_staff)은 못 써요.
-- 연락처 · 개인정보 · 실제 업체 데이터는 이 파일에 없어요.

-- ===== 표 =====
create table if not exists public.shop_benefits (
  id           bigserial primary key,
  shop_id      text not null references public.shops(id) on update cascade on delete cascade,
  kind         text not null check (kind in ('service', 'discount', 'package', 'coupon', 'event')),   -- 서비스 추가 · 할인 · 패키지 · 쿠폰 · 이벤트
  title        jsonb not null default '{}'::jsonb check (coalesce(title ->> 'ko', '') <> ''),          -- {ko, en, vi} 한국어 필수
  summary      jsonb not null default '{}'::jsonb,                                                      -- 한 줄 설명 {ko, en, vi}
  conditions   jsonb not null default '{}'::jsonb,                                                      -- 조건 {ko, en, vi}
  start_date   date not null,
  end_date     date not null,
  confirmed_on date not null,                                                                           -- 업체에 확인한 날
  sort         int not null default 0,
  hidden       boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  check (end_date >= start_date)
);
create index if not exists shop_benefits_shop on public.shop_benefits (shop_id, hidden, end_date);

create table if not exists public.shop_benefit_private (
  benefit_id bigint primary key references public.shop_benefits(id) on delete cascade,
  evidence   text not null default '',                                                                  -- 근거 메모 (관리자만)
  updated_at timestamptz not null default now()
);

-- ===== 권한 =====
alter table public.shop_benefits enable row level security;
alter table public.shop_benefit_private enable row level security;

revoke all on public.shop_benefits, public.shop_benefit_private from anon, authenticated;
grant select on public.shop_benefits to anon, authenticated;
grant insert, update, delete on public.shop_benefits to authenticated;       -- 실제로는 아래 정책이 관리자만 통과시켜요
grant select, insert, update, delete on public.shop_benefit_private to authenticated;
grant usage, select on sequence public.shop_benefits_id_seq to authenticated;

drop policy if exists public_read on public.shop_benefits;
create policy public_read on public.shop_benefits for select to anon, authenticated
  using (
    not hidden
    and start_date <= (now() at time zone 'Asia/Ho_Chi_Minh')::date
    and end_date   >= (now() at time zone 'Asia/Ho_Chi_Minh')::date
    and exists (select 1 from public.shops s where s.id = shop_id and s.published)
  );
drop policy if exists admin_all on public.shop_benefits;
create policy admin_all on public.shop_benefits for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists admin_all on public.shop_benefit_private;
create policy admin_all on public.shop_benefit_private for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- ===== 되돌리기 (필요할 때만 주석을 풀어 실행) =====
-- drop table if exists public.shop_benefit_private, public.shop_benefits;

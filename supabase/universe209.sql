-- universe209 — 수수료 적용 시작 '일시' 기준으로 가상 / 실제 나누기 (연락처 · 개인정보 · 금액 · 예약번호 없음 · 구조만)
-- 먼저 universe160 · 187 · 188 · 207 이 실행돼 있어야 해요. 두 번 실행해도 안전해요.
--
-- 규칙: 방문 일시(visit_date + visit_time · 베트남 시간)가 업체의 '수수료 적용 시작 일시'보다 앞이면 가상 수수료, 같거나 뒤면 실제 수수료예요.
--   시작 일시 = ① shop_private.contract.feeStart (관리자가 직접 넣은 일시 · 없으면 아래로)
--              ② 서명 시각(contracts.signed_at 중 가장 이른 것 · 서명 기록이 없으면 contract.signedAt 날짜 00:00) 과 계약일 칸(contract.date)의 날짜 00:00 중 더 늦은 쪽
--              ③ 둘 다 없으면 시작 일시 없음 = 가상
--   안전 장치: 서명 기록이 없고 업체 수수료율(shop_private.commission_rate)이 비었거나 0 이면 ②는 만들지 않아요 (계약일 칸이 있어도 가상)
--   방문 시각이 비었거나 읽을 수 없으면 가상 · 업체 ID 가 없는 예약(직접 입력 업체)은 분류하지 않고 예전처럼 둬요
--   정산 방식(settleMode)이 'light' 면 항상 가상 · 'full' 이면 항상 실제 (관리자가 고정한 값 · 예전과 같아요)
-- 바뀌는 것: fee_start_at · booking_virtual 함수 새로 · settle_is_light(text, date) 다시 · settle_one · create_settlement 에 한 줄씩 끼워 넣기
-- 안 바뀌는 것: 이미 정산 완료된 예약 · 발행된 정산서 · 옛 0원 처리 기록 (삭제 · 수정 없음)

-- 0) 백업: 바뀔 함수들의 지금 정의
insert into public.settings (key, value)
select 'backup_u209', coalesce(jsonb_agg(jsonb_build_object('fn', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid))), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and (p.proname in ('settle_one', 'create_settlement') or (p.proname = 'settle_is_light' and p.pronargs = 2))
on conflict (key) do nothing;

-- 1) 수수료 적용 시작 일시 (베트남 시간 · timestamptz)
create or replace function public.fee_start_at(p_shop text) returns timestamptz
language plpgsql stable security definer set search_path = public as $$
declare pr shop_private; fs text; sg timestamptz; d timestamptz; signed boolean; rt numeric; cands timestamptz[] := '{}';
begin
  if p_shop is null then return null; end if;
  select * into pr from shop_private where shop_id = p_shop;
  if not found then return null; end if;
  -- ① 직접 입력한 일시 (2026-12-31T09:00 처럼 · 시간대가 없으면 베트남 시간)
  fs := nullif(btrim(pr.contract ->> 'feeStart'), '');
  if fs ~ '^\d{4}-\d{2}-\d{2}([T ]\d{2}:\d{2}(:\d{2})?)?(Z|[+-]\d{2}(:?\d{2})?)?$' then
    begin
      if fs ~ '(Z|[+-]\d{2}(:?\d{2})?)$' and fs ~ '[T ]' then return fs::timestamptz;
      else return (fs::timestamp) at time zone 'Asia/Ho_Chi_Minh'; end if;
    exception when others then null; end;
  end if;
  -- ② 서명 시각 · 계약일
  select min(x.t) into sg from (
    select c.signed_at as t from contracts c where c.is_test = false and c.signed_at is not null and c.shop_id = p_shop
    union all
    select c.signed_at from contracts c join contract_shops cs on cs.contract_id = c.id
      where c.is_test = false and c.signed_at is not null and cs.shop_id = p_shop) x;
  if sg is null and (pr.contract ->> 'signedAt') ~ '^\d{4}-\d{2}-\d{2}' then
    begin sg := (left(pr.contract ->> 'signedAt', 10)::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'; exception when others then sg := null; end;
  end if;
  signed := sg is not null;
  rt := coalesce(pr.commission_rate, 0);
  if not signed and rt <= 0 then return null; end if;   -- 안전 장치: 서명 없음 + 수수료율 없음 → 시작 일시를 만들지 않아요
  if (pr.contract ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$' then
    begin d := ((pr.contract ->> 'date')::date)::timestamp at time zone 'Asia/Ho_Chi_Minh'; exception when others then d := null; end;
  end if;
  if sg is not null then cands := cands || sg; end if;
  if d is not null then cands := cands || d; end if;
  if cardinality(cands) = 0 then return null; end if;
  return (select max(t) from unnest(cands) t);
end $$;
revoke all on function public.fee_start_at(text) from public, anon;
grant execute on function public.fee_start_at(text) to authenticated;

-- 2) 방문 일시 + 가상 판정 (예약 한 건 · 업체 ID 없으면 분류 안 함 = false)
create or replace function public.booking_virtual(p_shop text, p_date date, p_time text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare mode text; st timestamptz; v timestamptz; hh int; mm int; m text[];
begin
  if p_shop is null then return false; end if;
  select nullif(contract ->> 'settleMode', '') into mode from shop_private where shop_id = p_shop;
  if mode = 'light' then return true; end if;
  if mode = 'full' then return false; end if;
  st := public.fee_start_at(p_shop);
  if st is null then return true; end if;
  if p_date is null then return true; end if;
  m := regexp_match(coalesce(p_time, ''), '^\s*(\d{1,2}):(\d{2})');
  if m is null then return true; end if;   -- 방문 시각을 읽을 수 없으면 가상
  hh := m[1]::int; mm := m[2]::int;
  if hh > 23 or mm > 59 then return true; end if;
  v := (p_date::timestamp + make_interval(hours => hh, mins => mm)) at time zone 'Asia/Ho_Chi_Minh';
  return v < st;
end $$;
revoke all on function public.booking_virtual(text, date, text) from public, anon;
grant execute on function public.booking_virtual(text, date, text) to authenticated;

-- 3) 날짜만 아는 곳(금액 요청 · 재알림 등)의 판정: 방문 '날'이 시작 일시의 '날'보다 앞이면 가상 (같은 날은 실제로 봐요 · 정산 · 입금은 위 시각 판정이 막아요)
create or replace function public.settle_is_light(p_shop text, p_date date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare mode text; st timestamptz;
begin
  if p_shop is null then return true; end if;
  select nullif(contract ->> 'settleMode', '') into mode from shop_private where shop_id = p_shop;
  if mode = 'light' then return true; end if;
  if mode = 'full' then return false; end if;
  st := public.fee_start_at(p_shop);
  if st is null then return true; end if;
  if p_date is null then return false; end if;
  return p_date < (st at time zone 'Asia/Ho_Chi_Minh')::date;
end $$;
revoke all on function public.settle_is_light(text, date) from public, anon;
grant execute on function public.settle_is_light(text, date) to authenticated;

-- 4) 건별 입금 확인(settle_one): 가상 건은 거절 (함수 본문에 한 줄 끼워 넣기 · 이미 넣었으면 건너뜀)
do $$
declare def text; pat text := 'if b.paid_amount is null then raise exception ''결제 금액을 먼저 넣어 주세요''; end if;';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'settle_one' limit 1;
  if def is null then raise exception 'settle_one 이 없어요 · 중단했어요'; end if;
  if position('booking_virtual' in def) > 0 then return; end if;
  if position(pat in def) = 0 then raise exception 'settle_one 의 모양이 예상과 달라요 · 중단했어요'; end if;
  execute replace(def, pat, pat || ' if public.booking_virtual(b.shop_id, b.visit_date, b.visit_time) then raise exception ''수수료 적용 시작 전 방문이라 실제 정산에 넣을 수 없어요''; end if;');
end $$;

-- 5) 정산서(create_settlement): 가상 건은 빼고 · 가상뿐이면 이유를 알려 줘요 (이미 바꿨으면 건너뜀)
do $$
declare def text; pat1 text := '(sd is null or visit_date >= sd)'; pat2 text := 'if n = 0 then raise exception ''정산할 방문 완료 예약이 없어요';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'create_settlement' limit 1;
  if def is null then raise exception 'create_settlement 가 없어요 · 중단했어요'; end if;
  if position('booking_virtual' in def) > 0 then return; end if;
  if position(pat1 in def) = 0 or position(pat2 in def) = 0 then raise exception 'create_settlement 의 모양이 예상과 달라요 · 중단했어요 (universe207 먼저)'; end if;
  def := replace(def, pat1, 'not public.booking_virtual(k.shop_id, k.visit_date, k.visit_time)');
  def := replace(def, pat2, 'if n = 0 and exists (select 1 from bookings k where k.shop_id = p_shop and k.status = ''visited'' and k.settlement_id is null and to_char(k.visit_date, ''YYYY-MM'') = p_month and not booking_is_test(k.id) and public.booking_virtual(k.shop_id, k.visit_date, k.visit_time)) then raise exception ''수수료 적용 시작 전 방문이라 실제 정산에 넣을 수 없어요''; end if; ' || pat2);
  execute def;
end $$;

-- 실행 결과 (숫자만 · 업체 이름 없음): 함수 4개 · 끼워 넣기 2곳 · 백업 1건이면 성공이에요
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('fee_start_at', 'booking_virtual')) as new_fns,
       (select position('booking_virtual' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'settle_one' limit 1) as settle_one_guard,
       (select position('booking_virtual' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'create_settlement' limit 1) as settlement_guard,
       (select count(*) from public.settings where key = 'backup_u209') as backup;

-- 참고용 숫자 (읽기만 · 업체 이름 없음)
--  A) 안전 장치에 걸리는 업체 수 = 서명 기록 없음 + 수수료율 없음(0 포함)
--  B) 서명 기록이 있는데 수수료율이 빈 업체 수
--  C) 시작 일시를 못 만드는 업체 수 (전체 기준)
select
  (select count(*) from shop_private sp where coalesce(sp.commission_rate, 0) <= 0
     and not exists (select 1 from contracts c where c.is_test = false and c.signed_at is not null and (c.shop_id = sp.shop_id or exists (select 1 from contract_shops cs where cs.contract_id = c.id and cs.shop_id = sp.shop_id)))
     and coalesce(sp.contract ->> 'signedAt', '') = '') as 안전장치_걸리는_업체,
  (select count(*) from shop_private sp where coalesce(sp.commission_rate, 0) <= 0
     and (exists (select 1 from contracts c where c.is_test = false and c.signed_at is not null and (c.shop_id = sp.shop_id or exists (select 1 from contract_shops cs where cs.contract_id = c.id and cs.shop_id = sp.shop_id)))
          or coalesce(sp.contract ->> 'signedAt', '') <> '')) as 서명있는데_수수료율_없음,
  (select count(*) from shop_private sp where public.fee_start_at(sp.shop_id) is null) as 시작일시_없음,
  (select count(*) from bookings where visit_time is null or visit_time !~ '^\s*\d{1,2}:\d{2}') as 방문시각_없는_예약;

-- 되돌리기 (필요할 때만): settings.backup_u209 의 'def' 를 한 개씩 실행하면 예전 그대로예요.
--   select value from settings where key = 'backup_u209';
--   drop function if exists public.booking_virtual(text, date, text), public.fee_start_at(text);   -- (위 함수를 되돌린 다음에)

-- universe188 — 정산 기준일을 '입점일'이 아니라 '계약일'로 (universe187 을 이미 실행한 뒤 실행)
-- 규칙: 방문일 < 계약일 → 미입점 시기 · 같거나 이후 → 계약 시기
-- 계약일 = ① 계약 정보의 '계약일'(shop_private.contract.date) ② 없으면 가장 이른 서명 계약의 서명일(베트남 날짜)
--          ③ 없으면 '서명 받음 표시'(contract.signedAt) ④ 없으면 null (날짜로 나누지 않음)
-- shop_start_date 함수 하나만 다시 만들어요 (개인정보 없음 · 몇 번 실행해도 같음)
insert into settings (key, value)
select 'backup_u188', jsonb_build_object('def', pg_get_functiondef('public.shop_start_date(text)'::regprocedure))
where to_regprocedure('public.shop_start_date(text)') is not null
on conflict (key) do nothing;

create or replace function public.shop_start_date(p_shop text) returns date
language plpgsql stable security definer set search_path = public as $$
declare d date; s text;
begin
  if p_shop is null then return null; end if;
  select nullif(contract ->> 'date', '') into s from shop_private where shop_id = p_shop;
  if s ~ '^\d{4}-\d{2}-\d{2}$' then return s::date; end if;
  select min((signed_at at time zone 'Asia/Ho_Chi_Minh')::date) into d from (
    select signed_at from contracts where is_test = false and signed_at is not null and shop_id = p_shop
    union all
    select c.signed_at from contracts c join contract_shops cs on cs.contract_id = c.id
      where c.is_test = false and c.signed_at is not null and cs.shop_id = p_shop) x;
  if d is not null then return d; end if;
  select left(contract ->> 'signedAt', 10) into s from shop_private where shop_id = p_shop;
  if s ~ '^\d{4}-\d{2}-\d{2}$' then return s::date; end if;
  return null;
end $$;
revoke all on function public.shop_start_date(text) from public, anon;
grant execute on function public.shop_start_date(text) to authenticated;

-- 되돌리기: settings.backup_u188 의 def 를 실행하거나 universe187.sql 의 shop_start_date 를 다시 실행
select public.shop_start_date('__none__') is null as ok;

-- universe187 (초안 · 아직 실행 전) — 미입점 정산: 입점일 기준 입점 전 · 후 나누기 + 예상 금액 취소
-- 개인정보 · 연락처 없음 (구조만). 실행은 대표님 확인 뒤.
-- 먼저 universe160 · 170 이 실행돼 있어야 해요.
--
-- 규칙: 방문일(visit_date) < 입점일 → 미입점 시기(간편 정산) · 같거나 이후 → 입점 시기(기존 정산)
-- 입점일 = ① 계약 정보 '입점일'(shop_private.contract.startDate) ② 없으면 가장 이른 서명 계약의 서명일(베트남 시간)
--          ③ 없으면 '서명 받음 표시'(contract.signedAt) ④ 없으면 null (= 날짜로 나누지 않고 예전 규칙 그대로)

-- 0) 백업: 바꾸기 전 함수 정의를 한 줄씩 저장
insert into settings (key, value)
select 'backup_u187', coalesce(jsonb_agg(jsonb_build_object('fn', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid))), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and (p.proname in ('create_settlement', 'settle_is_light') or p.prosrc like '%settle_is_light(b.shop_id)%')
on conflict (key) do nothing;

-- 1) 입점일 (날짜 · 없으면 null)
create or replace function public.shop_start_date(p_shop text) returns date
language plpgsql stable security definer set search_path = public as $$
declare d date; s text;
begin
  if p_shop is null then return null; end if;
  select nullif(contract ->> 'startDate', '') into s from shop_private where shop_id = p_shop;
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

-- 2) 방문일을 같이 보는 미입점 판정 (두 번째 값이 없으면 예전과 같아요)
create or replace function public.settle_is_light(p_shop text, p_date date) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare s date;
begin
  if public.settle_is_light(p_shop) then return true; end if;
  if p_date is null then return false; end if;
  s := public.shop_start_date(p_shop);
  return s is not null and p_date < s;
end $$;
revoke all on function public.settle_is_light(text, date) from public, anon;
grant execute on function public.settle_is_light(text, date) to authenticated;

-- 3) settle_is_light(b.shop_id) 를 쓰는 함수(금액 요청 · 재알림 등)를 방문일 판정으로 바꿔요 (문장 바꾸기 · 몇 번 해도 같음)
do $$
declare r record; def text;
begin
  for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.prosrc like '%settle_is_light(b.shop_id)%' and p.proname <> 'settle_is_light'
  loop
    def := pg_get_functiondef(r.oid);
    def := replace(def, 'settle_is_light(b.shop_id)', 'settle_is_light(b.shop_id, b.visit_date)');
    execute def;
  end loop;
end $$;

-- 4) 정산서: 입점 전 방문(미입점 시기)은 정산서에 안 들어가요 (간편 정산 · 가상 수수료 쪽이에요)
create or replace function public.create_settlement(p_shop text, p_month text, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; n int; tp bigint; tc bigint; sd date;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  sd := public.shop_start_date(p_shop);
  select count(*), coalesce(sum(paid_amount), 0), coalesce(sum(commission), 0) into n, tp, tc
  from bookings k where shop_id = p_shop and status = 'visited' and settlement_id is null
    and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and (sd is null or visit_date >= sd)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  if n = 0 then raise exception '정산할 방문 완료 예약이 없어요 (업체 금액 확인이 끝나지 않은 예약 · 입점 전 방문은 빠져요)'; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, memo, created_by)
  values (p_shop, (select data -> 'name' ->> 'ko' from shops where id = p_shop), p_month, n, tp, tc, p_memo, actor_name())
  returning id into sid;
  update bookings k set settlement_id = sid
  where shop_id = p_shop and status = 'visited' and settlement_id is null and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and (sd is null or visit_date >= sd)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  return sid;
end $$;

-- 5) 예상 금액 취소 (잘못 넣은 예상을 비워요 · 방문 완료 · 정산서 전 · 예상 기록만)
create or replace function public.settle_light_unconfirm(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking for update;
  if b.id is null then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if b.status <> 'visited' or b.settlement_id is not null then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if b.amount_basis is distinct from 'est' then return jsonb_build_object('ok', false, 'reason', 'not_est'); end if;
  who := actor_name();
  perform set_config('app.actor', who, true);
  update bookings set paid_amount = null, amount_basis = null where id = b.id;
  insert into booking_events (booking_id, actor, action, detail)
    values (b.id, who, 'light_unconfirm', jsonb_build_object('amount', b.paid_amount, 'rate', b.commission_rate));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.settle_light_unconfirm(uuid) from public, anon;
grant execute on function public.settle_light_unconfirm(uuid) to authenticated;

-- 되돌리기 (필요할 때만):
--   drop function if exists public.settle_light_unconfirm(uuid), public.settle_is_light(text, date), public.shop_start_date(text);
--   create_settlement 와 settle_is_light(b.shop_id, b.visit_date) 로 바꾼 함수들은 settings.backup_u187 의 'def' 를 한 개씩 실행하면 예전 그대로예요.
--   (또는 universe139.sql 의 create_settlement · universe160.sql 의 함수를 다시 실행)
select (select count(*) from pg_proc where proname in ('shop_start_date', 'settle_light_unconfirm')) as new_fns;

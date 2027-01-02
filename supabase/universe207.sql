-- universe207 — 미입점 정산 '추정 금액' 구멍 막기 (구조만 · 연락처 · 개인정보 없음)
-- 먼저 universe160 · 170 · 187 이 실행돼 있어야 해요. 두 번 실행해도 안전해요.
--
-- 1) create_settlement (정산서 발행): 추정(amount_basis = 'est') 예약이 들어가게 되면 막고
--    '추정 금액이 들어 있어요. 업체 확인 후 발행하세요' 로 알려요 (조용히 빼지 않아요 — 건수 · 합계가 어긋나지 않게)
--    · 업체 시작일이 비어 있으면(sd is null) 예전에는 모든 방문 완료 예약이 들어갔어요 → 이제는 추정 건이 있으면 막혀요
-- 2) settle_light_confirm: '입금도 같이 확인' (p_paid) 는 추정 금액과 함께 쓸 수 없어요 (업체가 금액을 확인한 뒤에 입금 확인)
--    · settle_light_confirm_many 는 이 함수를 건마다 불러서 같이 막혀요
-- 기존 정산 계산(확정 수수료 합계)은 바꾸지 않아요.

-- 0) 백업: 바꾸기 전 함수 정의
insert into settings (key, value)
select 'backup_u207', coalesce(jsonb_agg(jsonb_build_object('fn', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid))), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname in ('create_settlement', 'settle_light_confirm')
on conflict (key) do nothing;

-- 1) 정산서 발행
create or replace function public.create_settlement(p_shop text, p_month text, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; n int; tp bigint; tc bigint; sd date; ne int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  sd := public.shop_start_date(p_shop);
  select count(*), coalesce(sum(paid_amount), 0), coalesce(sum(commission), 0), count(*) filter (where amount_basis = 'est') into n, tp, tc, ne
  from bookings k where shop_id = p_shop and status = 'visited' and settlement_id is null
    and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and (sd is null or visit_date >= sd)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  if n = 0 then raise exception '정산할 방문 완료 예약이 없어요 (업체 금액 확인이 끝나지 않은 예약 · 입점 전 방문은 빠져요)'; end if;
  if ne > 0 then raise exception '추정 금액이 들어 있어요 (% 건). 업체 확인 후 발행하세요', ne; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, memo, created_by)
  values (p_shop, (select data -> 'name' ->> 'ko' from shops where id = p_shop), p_month, n, tp, tc, p_memo, actor_name())
  returning id into sid;
  update bookings k set settlement_id = sid
  where shop_id = p_shop and status = 'visited' and settlement_id is null and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and (sd is null or visit_date >= sd)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  return sid;
end $$;

-- 2) 간편 확정: 추정 금액 + 입금 확인 동시 처리 막기 (함수 본문에 한 줄 끼워 넣기 · 이미 넣었으면 건너뜀)
do $$
declare def text; pat text := 'if coalesce(p_paid, false) and (p_amount <= 0 or rate <= 0) then';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'settle_light_confirm' limit 1;
  if def is null then raise notice 'settle_light_confirm 이 없어요 (universe160 먼저)'; return; end if;
  if position('paid_needs_shop_amount' in def) > 0 then return; end if;
  if position(pat in def) = 0 then raise exception 'settle_light_confirm 의 모양이 예상과 달라요 · 중단했어요'; end if;
  execute replace(def, pat, 'if coalesce(p_paid, false) then return jsonb_build_object(''ok'', false, ''reason'', ''paid_needs_shop_amount''); end if; ' || pat);
end $$;

select (select position('paid_needs_shop_amount' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'settle_light_confirm' limit 1) as paid_guard,
       (select position('추정 금액이 들어 있어요' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'create_settlement' limit 1) as est_guard,
       (select count(*) from public.settings where key = 'backup_u207') as backup;

-- 되돌리기 (필요할 때만): settings.backup_u207 의 'def' 를 한 개씩 실행하면 예전 그대로예요.
--   select value from settings where key = 'backup_u207';

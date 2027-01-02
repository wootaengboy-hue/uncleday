-- universe210: 예약의 수수료율이 0 으로 남는 문제 재발 방지 (연락처 · 개인정보 없음 · 데이터는 안 바꿔요 — 기존 예약 정리는 universe211 에서 따로)
--  원인: 예약이 업체 없이(또는 율 없이) 만들어지면 율이 0 으로 저장되고, 나중에 업체가 붙어도 자동으로 채워 주는 곳이 없었어요
--        (crm_confirm_new 는 화면이 넘긴 율만 쓰고 기본 0 · MCP confirm_booking 은 율을 넘기지 않아 항상 0)
--  고침: ① 예약에 업체가 붙거나 바뀔 때(만들 때 포함) 율이 0 · 비어 있으면 shop_private.commission_rate 로 보완하는 트리거 bookings_rate_fill
--        ② crm_confirm_new 가 이미 있던 예약을 다시 쓸 때도 같은 보완 (함수 booking_rate_fill)
--  지키는 것: 정산 완료(settlement_id 있음 · 상태 settled) 예약은 안 건드려요 · 0 이 아닌 율은 덮어쓰지 않아요 · 업체 율이 없으면(0) 그대로 0
--  MCP confirm_booking 은 crm_confirm_new → 예약 만들기 → 트리거 길이라 따로 안 바꿔요 (함수 배포 없음)
-- 두 번 실행해도 안전해요.

-- 0) 백업: 바꾸기 전 crm_confirm_new 정의
insert into public.settings (key, value)
select 'backup_u210', jsonb_build_object('fn', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid))
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'crm_confirm_new'
limit 1
on conflict (key) do nothing;

-- 1) 한 예약의 율을 업체 계약 율로 보완 (0 · 비어 있을 때만 · 정산 완료 제외 · 율만 바꿔요)
create or replace function public.booking_rate_fill(p_booking uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  update bookings b set commission_rate = sp.commission_rate
  from shop_private sp
  where b.id = p_booking and sp.shop_id = b.shop_id and coalesce(sp.commission_rate, 0) > 0
    and coalesce(b.commission_rate, 0) = 0 and b.settlement_id is null and b.status <> 'settled';
end $$;
revoke all on function public.booking_rate_fill(uuid) from public, anon, authenticated;

-- 2) 업체가 붙거나 바뀔 때 (예약을 만들 때 포함) 율 보완
create or replace function public.bookings_rate_fill() returns trigger
language plpgsql security definer set search_path = public as $$
declare r numeric;
begin
  if new.shop_id is null or new.settlement_id is not null or new.status = 'settled' then return new; end if;
  if coalesce(new.commission_rate, 0) <> 0 then return new; end if;
  if tg_op = 'UPDATE' and new.shop_id is not distinct from old.shop_id then return new; end if;   -- 업체가 그대로면 손으로 0 으로 둔 것도 존중해요
  select commission_rate into r from shop_private where shop_id = new.shop_id;
  if coalesce(r, 0) > 0 then new.commission_rate := r; end if;
  return new;
end $$;
drop trigger if exists bookings_rate_fill on public.bookings;
create trigger bookings_rate_fill before insert or update of shop_id on public.bookings
  for each row execute function public.bookings_rate_fill();

-- 3) crm_confirm_new: 이미 있던 예약을 다시 쓸 때도 보완 (나머지는 universe198 그대로)
create or replace function public.crm_confirm_new(p_log bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l customer_logs; c customers; b bookings; k text; other uuid; ask boolean := coalesce(p ->> 'status', '') = 'requested';
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select * into l from customer_logs where id = p_log and kind = 'crm' for update;
  if not found then raise exception '반영 기록을 찾을 수 없어요'; end if;
  if l.booking_id is not null then
    select * into b from bookings where id = l.booking_id;
    if found and b.status <> 'cancelled' then perform public.booking_rate_fill(b.id); return jsonb_build_object('id', b.id, 'code', b.code, 'created', false); end if;
  end if;
  select * into c from customers where id = l.customer_id;
  if (coalesce(p ->> 'shop_id', '') = '' and coalesce(btrim(p ->> 'shop_name'), '') = '') or coalesce(p ->> 'visit_date', '') = '' or coalesce(p ->> 'customer_name', '') = '' then
    raise exception '업체 · 날짜 · 손님 이름이 필요해요';
  end if;
  -- 같은 손님 · 같은 업체 · 같은 날짜와 시간 예약이 이미 있으면 그 예약을 써요
  select * into b from bookings where customer_id = c.id and (shop_id = nullif(p ->> 'shop_id', '') or (nullif(p ->> 'shop_id', '') is null and shop_id is null and shop_name = btrim(p ->> 'shop_name'))) and visit_date = (p ->> 'visit_date')::date
    and coalesce(visit_time, '') = coalesce(p ->> 'visit_time', '') and status not in ('cancelled', 'rejected', 'noshow') limit 1;
  if found then
    if not ask and b.status in ('requested', 'shop_ok', 'reschedule') then update bookings set status = 'confirmed' where id = b.id returning * into b; end if;
    update customer_logs set booking_id = b.id where id = l.id;
    perform public.booking_rate_fill(b.id);   -- 이미 있던 예약도 율이 0 이면 업체 계약 율로 보완
    return jsonb_build_object('id', b.id, 'code', b.code, 'created', false);
  end if;
  -- 연락처를 지금 처음 적었다면 임시 손님의 열쇠를 먼저 바꿔 둬요
  k := contact_key(p ->> 'contact');
  if k is not null and c.key ~ '^(chat|bk|inq):' and not exists (select 1 from customers where key = k) then
    update customers set key = k, contact = p ->> 'contact' where id = c.id;
  end if;
  perform set_config('app.chat_thread', coalesce(l.thread_id::text, ''), true);
  insert into bookings (shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price, visit_date, visit_time,
                        customer_name, contact, note, lang, source, status, commission_rate)
  values (nullif(p ->> 'shop_id', ''), btrim(p ->> 'shop_name'), p ->> 'menu_name', (p ->> 'menu_min')::int, (p ->> 'unit_price')::bigint,
    greatest(1, coalesce((p ->> 'people')::int, 1)), (p ->> 'list_price')::bigint, (p ->> 'visit_date')::date, nullif(p ->> 'visit_time', ''),
    p ->> 'customer_name', coalesce(p ->> 'contact', ''), p ->> 'note', coalesce(nullif(p ->> 'lang', ''), 'ko'), coalesce(nullif(p ->> 'source', ''), 'etc'),
    case when ask then 'requested' else 'confirmed' end, coalesce((p ->> 'commission_rate')::numeric, 0))
  returning * into b;
  perform set_config('app.chat_thread', '', true);
  -- 예약은 이 손님 카드에 묶어요 (연락처로 자동 연결된 카드가 다르면 한 장으로 합쳐요)
  select customer_id into other from bookings where id = b.id;
  if other is null then
    update bookings set customer_id = c.id where id = b.id;
  elsif other <> c.id then
    if (select key from customers where id = c.id) ~ '^(chat|bk|inq):' then
      perform crm_merge(c.id, other);
    elsif not exists (select 1 from bookings where customer_id = other and id <> b.id)
      and not exists (select 1 from customer_logs where customer_id = other and kind <> 'consent') then
      perform crm_merge(other, c.id);                       -- 방금 이 예약 때문에 생긴 빈 카드
    else
      update bookings set customer_id = c.id where id = b.id;
    end if;
  end if;
  update customer_logs set booking_id = b.id, body = body || E'\n' || case when ask then '업체 확인 요청 · ' else '예약 확정 · ' end || b.code where id = l.id;
  if l.inquiry_id is not null then update inquiries set booking_code = b.code, result = 'book', updated_at = now() where id = l.inquiry_id; end if;
  return jsonb_build_object('id', b.id, 'code', b.code, 'created', true);
end $$;
revoke all on function public.crm_confirm_new(bigint, jsonb) from public, anon;
grant execute on function public.crm_confirm_new(bigint, jsonb) to authenticated;

-- 확인 (읽기만 · 건수만)
select (select count(*) from pg_trigger where tgname = 'bookings_rate_fill' and not tgisinternal) as 트리거,
       (select position('booking_rate_fill' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'crm_confirm_new' limit 1) as 확정함수_보완,
       (select count(*) from public.settings where key = 'backup_u210') as 백업;

-- 되돌리기 (필요할 때만):
--   drop trigger if exists bookings_rate_fill on public.bookings;
--   drop function if exists public.bookings_rate_fill(), public.booking_rate_fill(uuid);
--   crm_confirm_new 는 settings.backup_u210 의 'def' 를 실행하면 예전 그대로예요:  select value->>'def' from settings where key = 'backup_u210';

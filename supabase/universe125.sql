-- universe125: 예약 한 건에서 사람마다 다른 메뉴 고르기 (bookings.items)
-- 연락처 · 개인정보가 없는 SQL 이에요 (칸 하나 + 접수 함수 + 읽기 함수 3개).
--
-- ■ 무엇이 바뀌나요
--  1) bookings 에 items jsonb 칸 추가
--       형식: [{"menu":"메뉴 한국어 이름","min":60,"price":450000,"qty":2},{"menu":"…","min":90,"price":700000,"qty":1}]
--       · 메뉴가 2종류 이상일 때만 채워요. 1종류(모두 같은 메뉴) 예약은 예전 방식 그대로 items 가 비어 있어요
--       · 기존 예약은 하나도 안 바뀌어요 (items = null)
--  2) 기존 칸은 요약값으로 계속 채워요
--       people = qty 합계 · list_price = 메뉴별 (price × qty) 합계 · menu_min = 가장 긴 시간
--       menu_name = 1종류면 그 이름, 2종류 이상이면 "첫 메뉴 이름 외 N종" · unit_price = 1종류일 때만 (여러 종류면 null)
--  3) create_booking: p.items = [{"menu": 메뉴 번호, "qty": 인원}, …] 를 받아요 (없으면 예전 menu · people 방식)
--       · 가격 · 시간 · 이름은 손님이 보낸 값이 아니라 업체 메뉴(shops.data)에서 서버가 다시 읽어요
--       · 같은 번호는 qty 로 합쳐요 · 인원 합계 1~10명 (사이트 예약의 기존 제한 그대로)
--       · 할인(promo_pick)은 합계 인원 · 시간 조건으로 메뉴마다 고르고, booking.promo 에는 처음 적용된 할인을 남겨요
--  4) 읽기 함수 booking_for_customer · booking_for_shop · owner_row 가 items 도 같이 돌려줘요
--       (현재 정의를 읽어 'items' 한 줄만 끼워 넣어요 · 다른 부분은 그대로 · 이미 있으면 건너뜀)
--
-- ■ 실행 전 백업: backup_u125_bookings (표 전체 복사 · 잠금) · 두 번 실행해도 한 번만 만들어요
-- ■ 되돌리기: 파일 맨 끝 주석

alter table public.bookings add column if not exists items jsonb;

do $$ begin
  if to_regclass('public.backup_u125_bookings') is null then
    execute 'create table public.backup_u125_bookings as table public.bookings';
    execute 'alter table public.backup_u125_bookings enable row level security';   -- 정책 없음 = 관리자 SQL 편집기만 읽어요
  end if;
end $$;

-- 예약 접수: 사람마다 다른 메뉴 (items) · 없으면 예전 menu · people
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shops; sp shop_private; m jsonb; i int; ppl int; c text; b bookings;
  vd date; nm text; ct text; cp text; pr jsonb; up bigint; tm text;
  x jsonb; k int; q int; ks int[] := '{}'; qs int[] := '{}'; n int; j int;
  its jsonb := '[]'::jsonb; lp bigint := 0; lp_null boolean := false; mx int := 0; pr1 jsonb;
  mname text; first_name text; menu_text text; unit_one bigint; mn int;
begin
  perform set_config('app.actor', '손님', true);
  select * into s from shops where id = p ->> 'shop_id' and published;
  if not found then raise exception '업체를 찾을 수 없어요'; end if;
  vd := (p ->> 'date')::date;
  tm := left(p ->> 'time', 5);
  nm := left(trim(coalesce(p ->> 'name', '')), 60);
  ct := left(trim(coalesce(p ->> 'contact', '')), 80);
  cp := nullif(upper(left(regexp_replace(coalesce(p ->> 'coupon', ''), '[^A-Za-z0-9-]', '', 'g'), 30)), '');
  if vd is null or vd < (now() at time zone 'Asia/Ho_Chi_Minh')::date or vd > (now() at time zone 'Asia/Ho_Chi_Minh')::date + 365 then
    raise exception '날짜를 확인해 주세요';
  end if;
  if nm = '' or ct = '' then raise exception '이름과 연락처를 적어 주세요'; end if;
  if (select count(*) from bookings where contact = ct and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from bookings where source = 'web' and created_at > now() - interval '1 minute') >= 20 then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  -- 메뉴 줄 모으기: items 가 있으면 번호별 인원으로 묶고 · 없으면 예전 menu · people 한 줄
  if jsonb_typeof(p -> 'items') = 'array' and jsonb_array_length(p -> 'items') > 0 then
    if jsonb_array_length(p -> 'items') > 12 then raise exception '메뉴를 확인해 주세요'; end if;
    for x in select * from jsonb_array_elements(p -> 'items') loop
      if coalesce(x ->> 'menu', '') !~ '^[0-9]{1,3}$' or coalesce(x ->> 'qty', '1') !~ '^[0-9]{1,2}$' then raise exception '메뉴를 확인해 주세요'; end if;
      k := (x ->> 'menu')::int; q := coalesce((x ->> 'qty')::int, 1);
      if q < 1 then raise exception '인원을 확인해 주세요'; end if;
      j := array_position(ks, k);
      if j is null then ks := ks || k; qs := qs || q; else qs[j] := qs[j] + q; end if;
    end loop;
    ppl := (select coalesce(sum(v), 0) from unnest(qs) v);
    if ppl < 1 or ppl > 10 then raise exception '인원을 확인해 주세요'; end if;
  else
    ks := array[coalesce((p ->> 'menu')::int, 0)];
    ppl := greatest(1, least(10, coalesce((p ->> 'people')::int, 1)));
    qs := array[ppl];
  end if;
  select * into sp from shop_private where shop_id = s.id;
  n := array_length(ks, 1);
  for j in 1..n loop
    i := ks[j]; q := qs[j];
    m := s.data -> 'menu' -> i;
    if m is null then raise exception '메뉴를 찾을 수 없어요'; end if;
    pr := promo_pick(s.data -> 'promos', i, vd, (m ->> 'price')::bigint, ppl, tm);   -- 인원 · 시간 조건 할인 (합계 인원 기준)
    up := coalesce((pr ->> 'price')::bigint, (m ->> 'price')::bigint);
    if pr1 is null and pr is not null then pr1 := pr; end if;
    if up is null then lp_null := true; else lp := lp + up * q; end if;
    mn := nullif(m ->> 'min', '')::int;
    if coalesce(mn, 0) > mx then mx := mn; end if;
    if j = 1 then first_name := m -> 'name' ->> 'ko'; unit_one := up; end if;
    its := its || jsonb_build_array(jsonb_build_object('menu', m -> 'name' ->> 'ko', 'nm', m -> 'name', 'min', mn, 'price', up, 'qty', q));
  end loop;
  menu_text := case when n = 1 then first_name else first_name || ' 외 ' || (n - 1) || '종' end;
  c := new_booking_code();
  insert into bookings (code, shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price, items,
                        visit_date, visit_time, customer_name, contact, note, lang, source, commission_rate, marketing_ok, coupon_code, promo)
  values (c, s.id, s.data -> 'name' ->> 'ko', menu_text, case when mx > 0 then mx else (s.data -> 'menu' -> ks[1] ->> 'min')::int end,
          case when n = 1 then unit_one end, ppl, case when lp_null then null else lp end,
          case when n > 1 then its end,
          vd, tm, nm, ct, left(p ->> 'note', 500),
          left(coalesce(p ->> 'lang', 'ko'), 2), 'web', coalesce(sp.commission_rate, 0),
          coalesce((p ->> 'marketing')::boolean, false), cp, pr1)
  returning * into b;
  return jsonb_build_object('code', b.code, 'token', b.customer_token);
end $$;
revoke all on function public.create_booking(jsonb) from public;
grant execute on function public.create_booking(jsonb) to anon, authenticated;

-- 읽기 함수에 items 한 줄 끼워 넣기 (손님 예약확인증 · 업체 예약 화면 · 사장님 화면)
do $$
declare fn text; r record; def text; nd text;
begin
  foreach fn in array array['booking_for_customer', 'booking_for_shop', 'owner_row'] loop
    for r in select p.oid from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = fn loop
      def := pg_get_functiondef(r.oid);
      if position('''items'', b.items' in def) > 0 then continue; end if;
      nd := replace(def, '''menu_name'', b.menu_name', '''items'', b.items, ''menu_name'', b.menu_name');
      if nd = def then raise notice '% : menu_name 줄을 못 찾아서 건너뜀 (직접 확인 필요)', fn; else execute nd; end if;
    end loop;
  end loop;
end $$;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  1) create_booking 을 이전 정의(supabase/universe50.sql · 파일 안 create_booking 부분)로 다시 실행
--  2) 읽기 함수 3개는 이전 정의(schema.sql 의 booking_for_customer · booking_for_shop · owner_row)로 다시 실행
--  3) 칸을 지우려면 (여러 메뉴 예약이 이미 있으면 정보가 사라져요):
--       alter table public.bookings drop column if exists items;
--  4) 백업에서 예약을 복구하려면 (items 칸 이전 값 그대로):
--       -- select * from public.backup_u125_bookings;

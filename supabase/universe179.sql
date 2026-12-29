-- universe179: 업체별 '사이트 예약 받기' 끄기 — 서버 쪽 거절 (create_booking 한 줄 추가)
--  · 업체 편집의 '사이트 예약 받기'를 끄면 shops.data.bookOff = true (칸이 없으면 켜짐 · 기존 업체는 그대로)
--  · 꺼진 업체로 예약 요청이 오면 'BOOK_OFF' 로 시작하는 오류로 거절해요 (화면이 상담 안내로 바꿔 줘요)
--  · 관리자가 직접 만드는 예약 · 예약 확정은 create_booking 을 쓰지 않아서 그대로 가능해요 · 이미 접수된 예약은 영향 없음
--  · 표 · 데이터는 안 바뀌고 함수 하나만 다시 정의해요 (universe125 의 정의 + 위 한 줄) · 두 번 실행해도 같음 · 연락처 · 개인정보 없음
-- 되돌리기: supabase/universe125.sql 의 create_booking 정의를 다시 실행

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
  if coalesce(s.data ->> 'bookOff', 'false') = 'true' then raise exception 'BOOK_OFF: 이 업체는 상담 후 예약이 확정돼요'; end if;   -- universe179: 관리자가 '사이트 예약 받기'를 끈 업체는 서버도 거절해요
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

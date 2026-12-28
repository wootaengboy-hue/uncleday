-- ===============================================================
-- universe164: 업체 화면 2차 — 금액은 방문 완료 뒤 '금액 확인' 화면에서만 받고, 방문 전 '달라졌어요' 신호를 남겨요 (2026-12-28)
--  1) shop_reply 'visited' 가 금액 없이도 돼요 (계약 업체만 · 미입점 · 업체 미등록 예약은 예전처럼 금액을 꼭 받아요)
--       → 업체가 금액 없이 방문 완료를 누르면 관리자가 방문 완료를 누른 때와 똑같이 '금액 확인 요청'이 만들어져요 (정산 링크를 잘로로 보내는 길 그대로)
--       → 금액을 같이 보내면 예전처럼 바로 입력 · 자동 확정 (owner.js 사장님 화면은 그대로)
--  2) shop_reply 'flag_change' : 방문 전에 금액이나 메뉴가 달라졌다는 신호 (booking_events 'shop_change_flag' · 예약마다 한 번 · 금액 · 메모 없음)
--  3) settle_ev : 금액 없이 온 업체 방문 완료도 잘로 안내를 보내요 (바로 확정 처리하지 않아요)
--  4) booking_for_shop : amt_req(금액을 꼭 받아야 하는 예약인지) · flagged(신호를 보냈는지) 두 칸 추가
--  · 표 · 데이터는 안 바뀌고 함수만 바뀌어요 · 여러 번 실행해도 같아요 · 연락처 · 개인정보 없음
--  · 먼저 universe160 이 실행돼 있어야 해요 (settle_is_light 를 써요) · universe163 은 먼저든 나중이든 상관없어요
--  · 백업: settings.backup_u164 (shop_reply · settle_ev · booking_for_shop 바꾸기 전 정의) · 되돌리기는 맨 아래
-- ===============================================================

do $$ begin
  if to_regprocedure('public.settle_is_light(text)') is null then
    raise exception 'universe160.sql 을 먼저 실행해 주세요 (settle_is_light 가 없어요)';
  end if;
end $$;

-- 0) 백업 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u164', jsonb_build_object(
  'shop_reply', pg_get_functiondef('public.shop_reply(text,text,bigint,text,jsonb)'::regprocedure),
  'settle_ev', pg_get_functiondef('public.settle_ev()'::regprocedure),
  'booking_for_shop', pg_get_functiondef('public.booking_for_shop(text)'::regprocedure))
on conflict (key) do nothing;

-- 1) 업체 링크 답하기 (booking2.sql 의 정의에서 visited · flag_change 만 바뀜)
create or replace function public.shop_reply(t text, action text, amount bigint default null, memo text default null, times jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  perform set_config('app.actor', '업체', true);
  -- 이번 답에 금액이 실제로 들어 있었는지 (settle_ev 가 읽어요 · 같은 거래 안에서만 유효)
  perform set_config('app.shop_amt', case when amount is null then '' else '1' end, true);
  select * into b from bookings where shop_token = t;
  if not found or t is null or length(t) < 20 then raise exception 'Booking not found'; end if;
  if b.status in ('settled', 'cancelled') then raise exception 'This booking is closed'; end if;
  if action = 'accept' then
    if b.status not in ('requested', 'rejected') then raise exception 'Cannot change now'; end if;
    update bookings set status = 'shop_ok', proposed_times = '[]'::jsonb, shop_replied_at = now() where id = b.id;
  elsif action = 'reject' then
    if b.status not in ('requested', 'shop_ok', 'confirmed', 'rejected') then raise exception 'Cannot change now'; end if;
    update bookings set status = 'rejected', proposed_times = clean_times(times), shop_replied_at = now() where id = b.id;
  elsif action = 'visited' then
    -- 계약 업체는 금액 없이 방문 완료만 알릴 수 있어요 (금액은 '금액 확인' 링크에서) · 미입점 · 업체 미등록은 예전처럼 금액이 꼭 필요해요
    if amount is null and (b.shop_id is null or public.settle_is_light(b.shop_id)) then raise exception 'Please enter the amount'; end if;
    if amount is not null and amount < 0 then raise exception 'Please enter the amount'; end if;
    update bookings set status = 'visited', paid_amount = case when amount is null then b.paid_amount else amount end, shop_replied_at = now() where id = b.id;
  elsif action = 'noshow' then
    update bookings set status = 'noshow', shop_replied_at = now() where id = b.id and status in ('requested', 'shop_ok', 'confirmed');
  elsif action = 'flag_change' then
    -- 방문 전에 금액이나 메뉴가 달라졌다는 신호만 (금액 · 내용은 안 받아요 · 예약마다 한 번)
    if b.status not in ('shop_ok', 'confirmed') then raise exception 'Cannot change now'; end if;
    if not exists (select 1 from booking_events e where e.booking_id = b.id and e.action = 'shop_change_flag') then
      insert into booking_events (booking_id, action, detail) values (b.id, 'shop_change_flag', '{}'::jsonb);
    end if;
  else
    raise exception 'Unknown action';
  end if;
  if coalesce(memo, '') <> '' then
    insert into booking_events (booking_id, action, detail) values (b.id, 'shop_memo', jsonb_build_object('memo', left(memo, 500)));
  end if;
  return booking_for_shop(t);
end $$;
revoke all on function public.shop_reply(text, text, bigint, text, jsonb) from public;
grant execute on function public.shop_reply(text, text, bigint, text, jsonb) to anon, authenticated;

-- 2) 금액 없이 온 업체 방문 완료도 '금액 확인 요청'으로 (지금 쓰는 settle_ev 를 읽어서 몇 군데만 바꿔요 · 이미 바뀌어 있으면 건너뜀)
do $do$
declare def text; nd text;
begin
  select pg_get_functiondef('public.settle_ev()'::regprocedure) into def;
  if position('noamt' in def) > 0 then return; end if;
  nd := def;
  nd := replace(nd, 'declare b bookings; src text;', 'declare noamt boolean := false; b bookings; src text;');
  nd := replace(nd, 'select * into b from bookings where id = new.booking_id;',
                    E'noamt := (src = ''shop'' and coalesce(current_setting(''app.shop_amt'', true), '''') <> ''1'');\n    select * into b from bookings where id = new.booking_id;');
  nd := replace(nd, 'and src = ''shop'' and b.paid_amount is not null then', 'and src = ''shop'' and not noamt and b.paid_amount is not null then');
  nd := replace(nd, 'case when src = ''shop'' then ''manual'' else ''pending'' end', 'case when src = ''shop'' and not noamt then ''manual'' else ''pending'' end');
  nd := replace(nd, 'if src = ''shop'' then', 'if src = ''shop'' and not noamt then');
  if (length(nd) - length(replace(nd, 'noamt', ''))) / 5 <> 5 then
    raise exception 'settle_ev 를 예상한 모양으로 못 찾았어요 (자리 수가 달라요) — 아무것도 바꾸지 않았어요. 직접 확인이 필요해요';
  end if;
  execute nd;
end $do$;

-- 3) booking_for_shop 에 amt_req · flagged (지금 쓰는 정의를 읽어서 한 줄만 끼워 넣어요 · 이미 있으면 건너뜀)
do $do$
declare def text; nd text;
begin
  for def in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'booking_for_shop' loop
    if position('''amt_req'', ' in def) > 0 then continue; end if;
    nd := replace(def, '''menu_name'', b.menu_name',
      '''amt_req'', (b.shop_id is null or public.settle_is_light(b.shop_id)), ''flagged'', exists (select 1 from booking_events e where e.booking_id = b.id and e.action = ''shop_change_flag''), ''menu_name'', b.menu_name');
    if nd = def then raise notice 'booking_for_shop 에서 끼워 넣을 자리(menu_name)를 못 찾았어요 — 직접 확인 필요'; continue; end if;
    execute nd;
  end loop;
end $do$;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  do $$ begin
--    execute (select value ->> 'shop_reply' from public.settings where key = 'backup_u164');
--    execute (select value ->> 'settle_ev' from public.settings where key = 'backup_u164');
--    execute (select value ->> 'booking_for_shop' from public.settings where key = 'backup_u164');
--  end $$;
--  delete from public.settings where key = 'backup_u164';
--  (universe163 을 이미 실행했다면 booking_for_shop 되돌리기 뒤에 universe163.sql 을 한 번 더 실행)
--  (partner.html 은 amt_req · flagged 가 없으면 예전처럼 금액 칸을 보여 줘요)

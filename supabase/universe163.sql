-- ===============================================================
-- universe163: 업체 예약 화면(partner.html)에 '단계 이력'(history) 한 칸을 줘요 (2026-12-28)
--  · booking_for_shop 이 history = [{k, at}] 를 같이 돌려줘요
--      k : request(접수) · accept(업체 수락) · confirm(예약 확정) · change(날짜 · 시간 · 인원 변경) · cancel(취소)
--      at: 그 일이 일어난 시각 (화면에서 베트남 시간으로 바꿔 보여 줘요)
--  · 종류와 시각만 담아요. 행위자 이름 · 내부 메모(shop_memo 등) · 손님 연락처 · 금액은 넣지 않아요
--  · 이렇게 하면 방문 완료 뒤에도 수락 시각이 보여요 (shop_replied_at 은 방문 시각으로 덮이지만 기록(booking_events)은 그대로라서)
--  · 표 · 데이터는 안 바뀌고 함수만 바뀌어요 (읽기 전용 함수 shop_history 추가 + booking_for_shop 에 한 줄 끼워 넣기)
--  · 가장 최신 booking_for_shop(items 줄이 들어간 버전)을 그대로 읽어서 history 한 줄만 끼워 넣어요 → 다른 변경은 안 덮어써요
--  · 여러 번 실행해도 같아요 · 백업: settings.backup_u163 (바꾸기 전 booking_for_shop 정의) · 되돌리기는 맨 아래
--  · 연락처 · 개인정보 없음 · 2차(금액 정리) DB 변경은 universe164 로 따로
-- ===============================================================

-- 0) 백업 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u163', jsonb_build_object('booking_for_shop', pg_get_functiondef('public.booking_for_shop(text)'::regprocedure))
on conflict (key) do nothing;

-- 1) 이력 만들기 (종류와 시각만 · 직접 부를 수 없어요 · booking_for_shop 안에서만 써요)
create or replace function public.shop_history(bid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('k', x.k, 'at', x.at) order by x.at, x.o), '[]'::jsonb)
  from (
    -- 접수
    select 'request'::text as k, b.created_at as at, 0 as o from bookings b where b.id = bid
    union all
    -- 처음부터 확정으로 등록된 예약은 접수와 같은 시각에 확정
    select 'confirm', e.at, 1 from booking_events e
     where e.booking_id = bid and e.action = 'created' and e.detail ->> 'status' in ('confirmed', 'visited', 'settled')
    union all
    -- 업체 수락 · 확정 · 취소 (상태가 바뀐 기록)
    select case e.detail -> 'status' ->> 1 when 'shop_ok' then 'accept' when 'confirmed' then 'confirm' when 'cancelled' then 'cancel' end, e.at, 2
      from booking_events e
     where e.booking_id = bid and e.action = 'status' and (e.detail -> 'status' ->> 1) in ('shop_ok', 'confirmed', 'cancelled')
    union all
    -- 날짜 · 시간 · 인원이 바뀐 기록 (예약번호 · 상태 변경과 같은 기록에 같이 있어도 따로 한 줄)
    select 'change', e.at, 3 from booking_events e
     where e.booking_id = bid and e.action <> 'created' and (e.detail ? 'visit_date' or e.detail ? 'visit_time' or e.detail ? 'people')
  ) x
  where x.k is not null
$$;
revoke all on function public.shop_history(uuid) from public, anon, authenticated;

-- 2) booking_for_shop 에 history 한 줄 끼워 넣기 (지금 쓰는 정의를 그대로 읽어서 · 이미 있으면 건너뜀)
do $do$
declare def text; nd text;
begin
  for def in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
              where n.nspname = 'public' and p.proname = 'booking_for_shop' loop
    if position('''history'', ' in def) > 0 then continue; end if;
    nd := replace(def, '''menu_name'', b.menu_name', '''history'', public.shop_history(b.id), ''menu_name'', b.menu_name');
    if nd = def then raise notice 'booking_for_shop 에서 끼워 넣을 자리(menu_name)를 못 찾았어요 — 직접 확인 필요'; continue; end if;
    execute nd;
  end loop;
end $do$;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  1) 함수를 예전 정의로:
--       do $$ begin execute (select value ->> 'booking_for_shop' from public.settings where key = 'backup_u163'); end $$;
--  2) drop function if exists public.shop_history(uuid);
--  3) delete from public.settings where key = 'backup_u163';
--  (partner.html 은 history 가 없어도 그대로 동작해요: 수락 시각만 보이는 예전 모양)

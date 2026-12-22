-- universe128: 예약마다 '실제 방문 장소' 바꾸기 (bookings.loc) (2026-12-23)
--  1호점이 꽉 차서 2호점으로 안내할 때처럼, 업체를 새로 등록하지 않고 이 예약만 주소 · 구글 지도 링크를 바꿔요
--  · bookings.loc = {"name": 장소 이름(선택), "address": 주소, "map": 구글 지도 링크} · 비어 있으면 업체의 주소 · 지도 그대로
--  · 손님 예약확인증(booking_for_customer)이 loc 를 같이 돌려줘요 (현재 정의에 'loc' 한 줄만 끼워 넣음 · 이미 있으면 건너뜀)
--  · 기존 예약은 하나도 안 바뀌어요 (loc = null) · 백업 backup_u128_bookings (잠금)
alter table public.bookings add column if not exists loc jsonb;
create table if not exists public.backup_u128_bookings as table public.bookings with no data;
alter table public.backup_u128_bookings enable row level security;
insert into public.backup_u128_bookings select * from public.bookings where not exists (select 1 from public.backup_u128_bookings limit 1);
do $do$
declare def text; nd text; fn text;
begin
  foreach fn in array array['booking_for_customer'] loop
    for def in select pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = fn loop
      if position('''loc'', b.loc' in def) > 0 then continue; end if;
      nd := replace(def, '''menu_name'', b.menu_name', '''loc'', b.loc, ''menu_name'', b.menu_name');
      if nd = def then raise notice '% 에서 끼워 넣을 자리를 못 찾았어요 (menu_name)', fn; continue; end if;
      execute nd;
    end loop;
  end loop;
end $do$;
-- 되돌리기:
--  1) 함수는 schema.sql 의 booking_for_customer 정의를 다시 실행 (loc 줄이 빠진 버전)
--  2) alter table public.bookings drop column if exists loc;

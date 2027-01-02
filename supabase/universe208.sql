-- universe208 — 슬랙 알림의 업체 이름이 '업체 미정'으로 남는 것 고치기 (구조만 · 연락처 · 개인정보 · 금액 · 예약번호 없음)
-- 먼저 universe97 · 108 이 실행돼 있어야 해요. 두 번 실행해도 안전해요.
--
-- 원인: 슬랙 알림(새 예약 · 손님 방문 확인 · 취소 요청 등)은 bookings.shop_name(복사본 칸)만 읽는데,
--       관리자 화면은 shop_id 로 찾은 업체 이름을 먼저 보여 줘요. shop_id 만 맞고 shop_name 이 비었거나 옛 값이면 화면과 슬랙이 달라져요.
-- 1) slack_booking_ev: 업체 이름을 shops 한국어 이름(shop_id 기준) → bookings.shop_name → '업체 미정' 순으로 읽어요
-- 2) 트리거 bookings_shop_name_sync: shop_id 가 들어오거나 바뀔 때(또는 shop_name 을 비울 때) shop_name 을 그 업체의 한국어 이름으로 맞춰요
--    · shop_id 가 비어 있으면(직접 입력한 업체) shop_name 은 그대로 둬요
--    · shop_name 만 다른 칸을 고치는 수정에는 끼어들지 않아요 · 정산서 · 정산 계산 · 다른 알림 동작은 안 바꿔요
-- 3) 지금 어긋난 예약의 shop_name 맞추기 (정산 완료 건은 빼요) · 바꾸기 전 값은 backup_u208_bookings 에 저장해요

-- 0) 백업: 함수 정의 + 바뀔 예약의 옛 shop_name
insert into public.settings (key, value)
select 'backup_u208', coalesce(jsonb_agg(jsonb_build_object('fn', p.oid::regprocedure::text, 'def', pg_get_functiondef(p.oid))), '[]'::jsonb)
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and p.proname = 'slack_booking_ev'
on conflict (key) do nothing;

create table if not exists public.backup_u208_bookings (
  booking_id uuid primary key, old_shop_id text, old_shop_name text, saved_at timestamptz not null default now());
alter table public.backup_u208_bookings enable row level security;   -- 정책이 없어서 관리자 SQL 편집기에서만 읽어요
revoke all on public.backup_u208_bookings from anon, authenticated;

-- 1) 슬랙 문구: 업체 이름을 현재 업체(shop_id)에서 읽기 (이미 바꿨으면 건너뜀)
do $$
declare def text; pat text := 'coalesce(b.shop_name, ''업체 미정'')';
begin
  select pg_get_functiondef(p.oid) into def from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.proname = 'slack_booking_ev' limit 1;
  if def is null then raise notice 'slack_booking_ev 가 없어요 (universe97 · 108 먼저)'; return; end if;
  if position('shops s where s.id = b.shop_id' in def) > 0 then return; end if;
  if position(pat in def) = 0 then raise exception 'slack_booking_ev 의 모양이 예상과 달라요 · 중단했어요'; end if;
  execute replace(def, pat, 'coalesce(nullif(btrim((select s.data -> ''name'' ->> ''ko'' from shops s where s.id = b.shop_id)), ''''), nullif(btrim(b.shop_name), ''''), ''업체 미정'')');
end $$;

-- 2) shop_name 복사본 자동 맞춤
create or replace function public.bookings_shop_name_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  if new.shop_id is null then return new; end if;   -- 직접 입력한 업체 이름은 그대로
  if tg_op = 'INSERT' or new.shop_id is distinct from old.shop_id or nullif(btrim(new.shop_name), '') is null then
    select nullif(btrim(s.data -> 'name' ->> 'ko'), '') into nm from shops s where s.id = new.shop_id;
    if nm is not null then new.shop_name := nm; end if;
  end if;
  return new;
end $$;
revoke all on function public.bookings_shop_name_sync() from public, anon, authenticated;
drop trigger if exists bookings_shop_name_sync on public.bookings;
create trigger bookings_shop_name_sync before insert or update of shop_id, shop_name on public.bookings
  for each row execute function public.bookings_shop_name_sync();

-- 3) 지금 어긋난 예약 맞추기 (정산 완료 제외 · 한 번 저장한 백업은 덮어쓰지 않아요)
insert into public.backup_u208_bookings (booking_id, old_shop_id, old_shop_name)
select b.id, b.shop_id, b.shop_name
from public.bookings b join public.shops s on s.id = b.shop_id
where b.status <> 'settled' and nullif(btrim(s.data -> 'name' ->> 'ko'), '') is not null
  and b.shop_name is distinct from nullif(btrim(s.data -> 'name' ->> 'ko'), '')
on conflict (booking_id) do nothing;

update public.bookings b set shop_name = nullif(btrim(s.data -> 'name' ->> 'ko'), '')
from public.shops s
where s.id = b.shop_id and b.status <> 'settled' and nullif(btrim(s.data -> 'name' ->> 'ko'), '') is not null
  and b.shop_name is distinct from nullif(btrim(s.data -> 'name' ->> 'ko'), '');

-- 실행 결과: slack_ok · trigger_ok 가 true, mismatch 가 0 이면 성공이에요 (mismatch 는 정산 완료 건 제외한 어긋난 예약 수)
select (select position('shops s where s.id = b.shop_id' in pg_get_functiondef(p.oid)) > 0 from pg_proc p where p.proname = 'slack_booking_ev' limit 1) as slack_ok,
       exists (select 1 from pg_trigger where tgname = 'bookings_shop_name_sync') as trigger_ok,
       (select count(*) from public.bookings b join public.shops s on s.id = b.shop_id
         where b.status <> 'settled' and nullif(btrim(s.data -> 'name' ->> 'ko'), '') is not null
           and b.shop_name is distinct from nullif(btrim(s.data -> 'name' ->> 'ko'), '')) as mismatch,
       (select count(*) from public.backup_u208_bookings) as backed_up;

-- 되돌리기 (필요할 때만):
--   drop trigger if exists bookings_shop_name_sync on public.bookings; drop function if exists public.bookings_shop_name_sync();
--   slack_booking_ev: select value from public.settings where key = 'backup_u208';  -- 나온 'def' 를 실행
--   shop_name 옛 값: update public.bookings b set shop_name = k.old_shop_name from public.backup_u208_bookings k where k.booking_id = b.id;
--   (정리) drop table if exists public.backup_u208_bookings;

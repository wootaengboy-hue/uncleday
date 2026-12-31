-- universe189 — 업체 영업 2단계: 영업 후보 자동 등록 + 담당자 + 예약 처리 담당 (개인정보 · 연락처 없음)
-- 먼저 universe160(settle_is_light) · universe187~188 이 실행돼 있어야 해요.
-- 이 파일은 칸 · 함수 · 트리거만 만들어요. 기존 예약 · 영업 카드는 건드리지 않아요 (처음 채우기는 따로: lead_auto_backfill · bookings_handler_backfill)
--
-- 규칙
--  · 영업 후보 = 미입점(settle_is_light) 업체에 테스트가 아닌 예약이 한 번이라도 있으면 업체당 1줄 (이미 그 업체의 영업 카드가 있으면 새로 안 만들어요)
--  · 문의만 있고 예약이 없는 업체는 후보가 아니에요
--  · 담당자 = 그 업체에 가장 먼저 기록을 남긴 직원(문의 기록 inquiries · 예약 이력 customer_history 중 가장 이른 것) → 없으면 첫 예약 처리 담당 → 없으면 비움
--  · 담당자를 사람이 바꾸면 assignee_src = 'manual' 로 남고, 자동 계산이 다시 덮어쓰지 않아요
--  · 자동 등록이 실패해도 예약 저장은 절대 막지 않아요 (오류를 삼킴)

-- 1) 칸
alter table public.leads add column if not exists auto         boolean not null default false;
alter table public.leads add column if not exists assignee_src text;            -- inquiry · history · booking · manual
alter table public.leads add column if not exists bk_count     int  not null default 0;
alter table public.leads add column if not exists bk_people    int  not null default 0;
alter table public.leads add column if not exists first_bk     date;
alter table public.leads add column if not exists last_bk      date;
alter table public.bookings add column if not exists handler   text;            -- 예약을 처리한 직원 이메일 (예약관리에서 바꿀 수 있어요)
create index if not exists leads_shop_idx on public.leads (shop_id);

-- 2) 직원 이름('관리자 이메일') → 이메일
create or replace function public.actor_email(p_actor text) returns text
language sql stable security definer set search_path = public as $$
  select a.email from admins a where p_actor is not null and ('관리자 ' || a.email) = p_actor limit 1
$$;
revoke all on function public.actor_email(text) from public, anon, authenticated;

-- 3) 예약 처리 담당 자동: 직원이 만든 예약은 만든 사람 · 사이트 예약은 처음 확정한 사람 (이미 있으면 안 바꿔요)
create or replace function public.bookings_handler() returns trigger
language plpgsql security definer set search_path = public as $$
declare em text;
begin
  if new.handler is not null then return new; end if;
  if tg_op = 'INSERT' then
    em := public.actor_email(public.actor_name());
  elsif new.status is distinct from old.status and new.status in ('confirmed', 'visited', 'settled') then
    em := public.actor_email(public.actor_name());
  end if;
  if em is not null then new.handler := em; end if;
  return new;
exception when others then
  return new;
end $$;
revoke all on function public.bookings_handler() from public, anon, authenticated;
drop trigger if exists bookings_handler on public.bookings;
create trigger bookings_handler before insert or update of status on public.bookings for each row execute function public.bookings_handler();

-- 4) 담당자 고르기: 가장 먼저 기록을 남긴 직원 (문의 기록 · 예약 이력) → 첫 예약 처리 담당
create or replace function public.lead_pick_assignee(p_shop text) returns table (email text, src text)
language plpgsql stable security definer set search_path = public as $$
begin
  return query
  select x.email, x.src from (
    select a.email, 'inquiry'::text as src, i.created_at as at
      from inquiries i join admins a on a.user_id = i.created_by where i.shop_id = p_shop
    union all
    select public.actor_email(h.actor), 'history', h.at
      from customer_history h join bookings b on b.id = h.booking_id where b.shop_id = p_shop and public.actor_email(h.actor) is not null
  ) x order by x.at limit 1;
  if found then return; end if;
  return query select b.handler, 'booking'::text from bookings b where b.shop_id = p_shop and b.handler is not null order by b.created_at limit 1;
end $$;
revoke all on function public.lead_pick_assignee(text) from public, anon, authenticated;

-- 5) 영업 카드 숫자(예약 건수 · 인원 · 첫 · 마지막 예약일) 갱신 + 후보 등록
create or replace function public.lead_auto_sync(p_shop text) returns void
language plpgsql security definer set search_path = public as $$
declare n int; ppl int; f date; l date; lid uuid; a record; sh record;
begin
  if p_shop is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('lead_auto:' || p_shop));
  select count(*), coalesce(sum(people), 0), min(visit_date), max(visit_date) into n, ppl, f, l
    from bookings k where k.shop_id = p_shop and not public.booking_is_test(k.id);
  select id into lid from leads where shop_id = p_shop order by (auto) , created_at limit 1;
  if lid is null then
    if n = 0 or not public.settle_is_light(p_shop) then return; end if;   -- 미입점 + 예약 있음 일 때만 새 후보
    select s.id, s.data into sh from shops s where s.id = p_shop;
    if sh.id is null then return; end if;
    select * into a from public.lead_pick_assignee(p_shop);
    perform set_config('app.lead_auto', '1', true);
    insert into leads (name, city, cat, map, shop_id, stage, assignee, assignee_src, auto, created_by, bk_count, bk_people, first_bk, last_bk, rate)
    values (coalesce(nullif(sh.data -> 'name' ->> 'ko', ''), p_shop), sh.data ->> 'city', sh.data ->> 'cat', nullif(sh.data ->> 'map', ''), p_shop, 'found',
            a.email, a.src, true, 'auto', n, ppl, f, l, null);
    return;
  end if;
  -- 이미 있는 카드: 숫자만 바뀌었을 때 갱신 (같으면 건드리지 않아요)
  update leads set bk_count = n, bk_people = ppl, first_bk = f, last_bk = l
   where id = lid and (bk_count, bk_people, first_bk, last_bk) is distinct from (n, ppl, f, l);
  -- 자동으로 담당자를 정한 카드(사람이 안 바꾼)는 담당이 비어 있으면 채워요
  if exists (select 1 from leads where id = lid and assignee is null and coalesce(assignee_src, '') <> 'manual') then
    select * into a from public.lead_pick_assignee(p_shop);
    if a.email is not null then
      perform set_config('app.lead_auto', '1', true);
      update leads set assignee = a.email, assignee_src = a.src where id = lid and assignee is null;
    end if;
  end if;
end $$;
revoke all on function public.lead_auto_sync(text) from public, anon, authenticated;

-- 담당자를 사람이 바꾸면 'manual' (자동 계산이 하는 변경은 app.lead_auto 표시로 구분)
create or replace function public.leads_src() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is distinct from old.assignee and coalesce(current_setting('app.lead_auto', true), '') <> '1' then
    new.assignee_src := 'manual';
  end if;
  return new;
end $$;
revoke all on function public.leads_src() from public, anon, authenticated;
drop trigger if exists leads_src on public.leads;
create trigger leads_src before update on public.leads for each row execute function public.leads_src();

-- 6) 예약이 생기거나 상태 · 업체가 바뀌면 그 업체의 영업 후보를 맞춰요 (실패해도 예약은 그대로 저장돼요)
create or replace function public.bookings_lead_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.lead_auto_sync(new.shop_id);
    if tg_op = 'UPDATE' and old.shop_id is distinct from new.shop_id then perform public.lead_auto_sync(old.shop_id); end if;
  exception when others then null;
  end;
  return null;
end $$;
revoke all on function public.bookings_lead_sync() from public, anon, authenticated;
drop trigger if exists bookings_lead_sync on public.bookings;
create trigger bookings_lead_sync after insert or update of status, shop_id, people, visit_date on public.bookings for each row execute function public.bookings_lead_sync();

-- 7) 처음 채우기 (자동으로 돌지 않아요 · 대표님이 확인한 뒤 직접 실행)
--    select public.lead_auto_backfill();       -- 영업 카드가 없는 미입점 업체 중 예약이 있는 곳을 한 번에 만들고 숫자 갱신 (만든 카드 수를 돌려줘요)
--    select public.bookings_handler_backfill(); -- 예전 예약의 처리 담당을 예약 이력에서 채워요 (비어 있는 것만)
create or replace function public.lead_auto_backfill() returns int
language plpgsql security definer set search_path = public as $$
declare r record; before_n int; after_n int;
begin
  if auth.uid() is not null and not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select count(*) into before_n from leads;
  for r in select distinct shop_id from bookings where shop_id is not null loop
    perform public.lead_auto_sync(r.shop_id);
  end loop;
  select count(*) into after_n from leads;
  return after_n - before_n;
end $$;
revoke all on function public.lead_auto_backfill() from public, anon;
grant execute on function public.lead_auto_backfill() to authenticated;

create or replace function public.bookings_handler_backfill() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is not null and not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  with first_ev as (
    select distinct on (e.booking_id) e.booking_id, public.actor_email(e.actor) as em
      from booking_events e where e.action in ('created', 'status') and public.actor_email(e.actor) is not null
      order by e.booking_id, e.at
  )
  update bookings b set handler = f.em from first_ev f where b.id = f.booking_id and b.handler is null;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.bookings_handler_backfill() from public, anon;
grant execute on function public.bookings_handler_backfill() to authenticated;

-- 8) 예약 처리 담당 바꾸기 (관리자 · 이력 남김)
create or replace function public.booking_set_handler(p_booking uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; em text := nullif(trim(coalesce(p_email, '')), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking for update;
  if b.id is null then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if em is not null and not exists (select 1 from admins where email = em) then return jsonb_build_object('ok', false, 'reason', 'no_admin'); end if;
  if b.handler is not distinct from em then return jsonb_build_object('ok', true, 'same', true); end if;
  update bookings set handler = em where id = b.id;
  insert into booking_events (booking_id, actor, action, detail)
    values (b.id, actor_name(), 'handler', jsonb_build_object('from', b.handler, 'to', em));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.booking_set_handler(uuid, text) from public, anon;
grant execute on function public.booking_set_handler(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- 실행 결과: cols = 7 · fns = 7 이면 성공이에요
select (select count(*) from information_schema.columns where table_schema = 'public' and ((table_name = 'leads' and column_name in ('auto', 'assignee_src', 'bk_count', 'bk_people', 'first_bk', 'last_bk')) or (table_name = 'bookings' and column_name = 'handler'))) as cols,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('actor_email', 'bookings_handler', 'lead_pick_assignee', 'lead_auto_sync', 'lead_auto_backfill', 'bookings_handler_backfill', 'booking_set_handler')) as fns;

-- 되돌리기 (필요할 때만 · 칸을 지우기 전에 자동 등록한 카드를 지우려면 먼저: delete from leads where auto and created_by = 'auto' and stage = 'found' and assignee_src is distinct from 'manual';)
--   drop trigger if exists bookings_lead_sync on public.bookings; drop trigger if exists bookings_handler on public.bookings; drop trigger if exists leads_src on public.leads;
--   drop function if exists public.booking_set_handler(uuid, text), public.bookings_handler_backfill(), public.lead_auto_backfill(), public.bookings_lead_sync(), public.leads_src(), public.lead_auto_sync(text), public.lead_pick_assignee(text), public.bookings_handler(), public.actor_email(text);
--   alter table public.bookings drop column if exists handler;
--   alter table public.leads drop column if exists auto, drop column if exists assignee_src, drop column if exists bk_count, drop column if exists bk_people, drop column if exists first_bk, drop column if exists last_bk;

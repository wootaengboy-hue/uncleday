-- =====================================================================
-- 엉클데이 데이터베이스 설정
-- Supabase → SQL Editor → New query 에 이 파일 전체를 붙여넣고 Run 하세요.
-- 여러 번 실행해도 괜찮아요 (이미 있는 건 건너뛰거나 새로 고쳐요).
-- =====================================================================

-- ---------------------------------------------------------------
-- 1. 관리자
-- ---------------------------------------------------------------
create table if not exists public.admins (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  email      text not null,
  name       text,
  created_at timestamptz not null default now()
);
-- 관리자로 들어올 수 있는 이메일 목록 (직원 추가용)
create table if not exists public.admin_emails (
  email      text primary key,
  added_by   text,
  created_at timestamptz not null default now()
);

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;

-- 로그인한 사람이 관리자인지 확인. 관리자가 아직 한 명도 없으면 처음 로그인한 사람이 관리자가 돼요.
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from admins where user_id = auth.uid()) then return true; end if;
  if not exists (select 1 from admins) or exists (select 1 from admin_emails where lower(email) = em) then
    insert into admins (user_id, email) values (auth.uid(), em) on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

-- 누가 했는지 기록할 때 쓰는 이름
create or replace function public.actor_name() returns text
language sql stable security definer set search_path = public as $$
  select coalesce(
    nullif(current_setting('app.actor', true), ''),
    (select '관리자 ' || email from admins where user_id = auth.uid()),
    'system')
$$;

-- ---------------------------------------------------------------
-- 2. 업체
-- ---------------------------------------------------------------
create table if not exists public.shops (
  id          text primary key,
  data        jsonb not null,               -- 손님 화면에 보이는 정보 (이름, 메뉴, 사진, 후기 …)
  sort        int not null default 0,       -- 목록 순서
  published   boolean not null default true,-- false면 사이트에서 숨김
  updated_at  timestamptz not null default now(),
  updated_by  text
);

-- 관리자만 보는 업체 정보
create table if not exists public.shop_private (
  shop_id          text primary key references public.shops(id) on update cascade on delete cascade,
  notes            jsonb not null default '{}'::jsonb,  -- 확인 필요 메모, 정보 확인 체크
  commission_rate  numeric(5,2) not null default 0 check (commission_rate between 0 and 100),  -- 수수료율 %
  contract         jsonb not null default '{}'::jsonb,  -- 담당자, 연락처, 계약일, 정산 계좌, 메모
  updated_at       timestamptz not null default now()
);

-- 사이트 설정 (카테고리 사진 등)
create table if not exists public.settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------
-- 3. 정산 (업체별·월별 수수료 청구)
-- ---------------------------------------------------------------
create table if not exists public.settlements (
  id               uuid primary key default gen_random_uuid(),
  shop_id          text references public.shops(id) on update cascade on delete set null,
  shop_name        text,
  month            text not null,                 -- 2026-11
  booking_count    int not null default 0,
  total_paid       bigint not null default 0,     -- 손님이 업체에 낸 금액 합계 (VND)
  total_commission bigint not null default 0,     -- 수수료 합계 (VND)
  status           text not null default 'billed' check (status in ('billed', 'paid', 'void')),
  billed_at        timestamptz not null default now(),
  paid_at          timestamptz,
  memo             text,
  created_by       text
);

-- ---------------------------------------------------------------
-- 4. 예약
-- ---------------------------------------------------------------
-- 예약번호 만들기: UD-월일-4자리 (베트남 날짜 기준)
create or replace function public.new_booking_code() returns text
language plpgsql volatile set search_path = public as $$
declare c text; n int := 0;
begin
  loop
    c := 'UD-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'MMDD') || '-' || lpad((floor(random() * 10000))::int::text, 4, '0');
    exit when to_regclass('public.bookings') is null or not exists (select 1 from public.bookings where code = c);
    n := n + 1; if n > 50 then raise exception '잠시 후 다시 시도해 주세요'; end if;
  end loop;
  return c;
end $$;

create table if not exists public.bookings (
  id               uuid primary key default gen_random_uuid(),
  code             text unique not null,          -- 예약번호 UD-1106-4821
  shop_id          text references public.shops(id) on update cascade on delete set null,
  shop_name        text,
  menu_name        text,
  menu_min         int,
  unit_price       bigint,                        -- 메뉴 1인 가격 (VND)
  people           int not null default 1 check (people between 1 and 30),
  list_price       bigint,                        -- 메뉴 가격 × 인원 (예상 금액)
  visit_date       date,
  visit_time       text,
  customer_name    text,
  contact          text,
  note             text,
  lang             text not null default 'ko',
  source           text not null default 'web',   -- web 사이트 / kakao 카톡 / phone 전화 / etc 기타
  status           text not null default 'requested'
                   check (status in ('requested','confirmed','rejected','visited','settled','cancelled','noshow')),
  paid_amount      bigint check (paid_amount >= 0),   -- 손님이 업체에 실제로 낸 금액 (VND)
  commission_rate  numeric(5,2) not null default 0,   -- 예약 당시 수수료율
  commission       bigint generated always as (round(coalesce(paid_amount, 0) * commission_rate / 100)) stored,
  shop_token       text unique not null default replace(gen_random_uuid()::text, '-', ''),
  customer_token   text unique not null default replace(gen_random_uuid()::text, '-', ''),
  sent_to_shop_at  timestamptz,   -- 업체에 예약을 알린 시각
  shop_replied_at  timestamptz,   -- 업체가 링크로 답한 시각
  customer_visit_at timestamptz,  -- 손님이 '방문했어요'를 누른 시각
  visited_at       timestamptz,   -- 방문 완료 처리 시각
  settlement_id    uuid references public.settlements(id) on delete set null,
  admin_memo       text,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
alter table public.bookings alter column code set default public.new_booking_code();
create index if not exists bookings_shop_idx   on public.bookings (shop_id, visit_date);
create index if not exists bookings_status_idx on public.bookings (status, visit_date);

-- 예약 기록 (누가 언제 무엇을 했는지 — 지울 수 없어요)
create table if not exists public.booking_events (
  id          bigserial primary key,
  booking_id  uuid not null references public.bookings(id) on delete cascade,
  at          timestamptz not null default now(),
  actor       text not null default 'system',
  action      text not null,
  detail      jsonb not null default '{}'::jsonb
);
create index if not exists booking_events_booking_idx on public.booking_events (booking_id, at);

-- ---------------------------------------------------------------
-- 5. 이용 후기 (손님이 보내면 관리자가 확인 후 게시)
-- ---------------------------------------------------------------
create table if not exists public.reviews (
  id           uuid primary key default gen_random_uuid(),
  shop_id      text references public.shops(id) on update cascade on delete cascade,
  booking_id   uuid references public.bookings(id) on delete set null,  -- 예약한 손님이 쓴 후기면 연결
  stars        int not null check (stars between 1 and 5),
  name         text,
  visit_month  text,
  menu         text,
  body         text not null,
  lang         text not null default 'ko',
  contact      text,
  status       text not null default 'pending' check (status in ('pending','approved','rejected')),
  created_at   timestamptz not null default now(),
  decided_at   timestamptz
);

-- ---------------------------------------------------------------
-- 6. 자동 기록 (트리거)
-- ---------------------------------------------------------------
create or replace function public.touch_updated() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists shops_touch on public.shops;
create trigger shops_touch before update on public.shops for each row execute function public.touch_updated();
drop trigger if exists shop_private_touch on public.shop_private;
create trigger shop_private_touch before update on public.shop_private for each row execute function public.touch_updated();

create or replace function public.bookings_before() returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  if tg_op = 'UPDATE' then
    -- 예약번호와 링크 열쇠는 바꿀 수 없어요
    new.code := old.code; new.shop_token := old.shop_token; new.customer_token := old.customer_token;
    new.created_at := old.created_at;
    if new.status = 'visited' and old.status is distinct from 'visited' and new.visited_at is null then
      new.visited_at := now();
    end if;
    -- 정산이 끝난 예약은 금액을 바꿀 수 없어요
    if old.status = 'settled' and (new.paid_amount is distinct from old.paid_amount
        or new.commission_rate is distinct from old.commission_rate) then
      raise exception '정산이 끝난 예약은 금액을 바꿀 수 없어요';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_before on public.bookings;
create trigger bookings_before before insert or update on public.bookings
  for each row execute function public.bookings_before();

create or replace function public.bookings_log() returns trigger
language plpgsql security definer set search_path = public as $$
declare ch jsonb := '{}'::jsonb; k text;
begin
  if tg_op = 'INSERT' then
    insert into booking_events (booking_id, actor, action, detail)
    values (new.id, actor_name(), 'created', jsonb_build_object('source', new.source, 'status', new.status));
    return new;
  end if;
  foreach k in array array['status','shop_id','visit_date','visit_time','people','menu_name','paid_amount',
                           'commission_rate','customer_name','contact','settlement_id'] loop
    if (to_jsonb(old) -> k) is distinct from (to_jsonb(new) -> k) then
      ch := ch || jsonb_build_object(k, jsonb_build_array(to_jsonb(old) -> k, to_jsonb(new) -> k));
    end if;
  end loop;
  if ch <> '{}'::jsonb then
    insert into booking_events (booking_id, actor, action, detail)
    values (new.id, actor_name(), case when ch ? 'status' then 'status' else 'edit' end, ch);
  end if;
  return new;
end $$;
drop trigger if exists bookings_log on public.bookings;
create trigger bookings_log after insert or update on public.bookings
  for each row execute function public.bookings_log();

-- 기록의 작성자는 항상 실제로 한 사람으로
create or replace function public.events_before() returns trigger
language plpgsql security definer set search_path = public as $$
begin new.actor := actor_name(); new.at := now(); return new; end $$;
drop trigger if exists events_before on public.booking_events;
create trigger events_before before insert on public.booking_events
  for each row execute function public.events_before();

-- ---------------------------------------------------------------
-- 7. 보안 규칙 (Row Level Security)
-- ---------------------------------------------------------------
alter table public.admins          enable row level security;
alter table public.admin_emails    enable row level security;
alter table public.shops           enable row level security;
alter table public.shop_private    enable row level security;
alter table public.settings        enable row level security;
alter table public.settlements     enable row level security;
alter table public.bookings        enable row level security;
alter table public.booking_events  enable row level security;
alter table public.reviews         enable row level security;

do $$
declare t text;
begin
  -- 관리자는 전부 읽고 쓰기 (단, 기록은 지우거나 고칠 수 없음 — 아래에서 따로)
  foreach t in array array['admins','admin_emails','shops','shop_private','settings','settlements','bookings','reviews'] loop
    execute format('drop policy if exists admin_all on public.%I', t);
    execute format('create policy admin_all on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- 예약은 지우지 않고 '취소'로 남겨요
drop policy if exists admin_all on public.bookings;
drop policy if exists admin_read on public.bookings;
drop policy if exists admin_insert on public.bookings;
drop policy if exists admin_update on public.bookings;
create policy admin_read   on public.bookings for select to authenticated using (public.is_admin());
create policy admin_insert on public.bookings for insert to authenticated with check (public.is_admin());
create policy admin_update on public.bookings for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists admin_read on public.booking_events;
drop policy if exists admin_insert on public.booking_events;
create policy admin_read   on public.booking_events for select to authenticated using (public.is_admin());
create policy admin_insert on public.booking_events for insert to authenticated with check (public.is_admin());

-- 손님 화면: 공개된 업체와 설정만 읽기
drop policy if exists public_read on public.shops;
create policy public_read on public.shops for select to anon, authenticated using (published);
drop policy if exists public_read on public.settings;
create policy public_read on public.settings for select to anon, authenticated using (key in ('cat_imgs'));

-- ---------------------------------------------------------------
-- 8. 손님·업체가 쓰는 기능 (로그인 없이, 정해진 일만)
-- ---------------------------------------------------------------

-- 손님 예약 요청 → 예약번호와 예약확인증 열쇠를 돌려줘요
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shops; sp shop_private; m jsonb; i int; ppl int; c text; b bookings; tries int := 0;
  vd date; nm text; ct text;
begin
  perform set_config('app.actor', '손님', true);
  select * into s from shops where id = p ->> 'shop_id' and published;
  if not found then raise exception '업체를 찾을 수 없어요'; end if;
  i := coalesce((p ->> 'menu')::int, 0);
  m := s.data -> 'menu' -> i;
  if m is null then raise exception '메뉴를 찾을 수 없어요'; end if;
  ppl := greatest(1, least(10, coalesce((p ->> 'people')::int, 1)));
  vd := (p ->> 'date')::date;
  nm := left(trim(coalesce(p ->> 'name', '')), 60);
  ct := left(trim(coalesce(p ->> 'contact', '')), 80);
  if vd is null or vd < (now() at time zone 'Asia/Ho_Chi_Minh')::date or vd > (now() at time zone 'Asia/Ho_Chi_Minh')::date + 365 then
    raise exception '날짜를 확인해 주세요';
  end if;
  if nm = '' or ct = '' then raise exception '이름과 연락처를 적어 주세요'; end if;
  -- 장난 예약 막기: 같은 연락처로 1시간에 5건, 전체 1분에 20건까지
  if (select count(*) from bookings where contact = ct and created_at > now() - interval '1 hour') >= 5
     or (select count(*) from bookings where source = 'web' and created_at > now() - interval '1 minute') >= 20 then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  select * into sp from shop_private where shop_id = s.id;
  c := new_booking_code();
  insert into bookings (code, shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price,
                        visit_date, visit_time, customer_name, contact, note, lang, source, commission_rate)
  values (c, s.id, s.data -> 'name' ->> 'ko', m -> 'name' ->> 'ko', (m ->> 'min')::int, (m ->> 'price')::bigint, ppl,
          (m ->> 'price')::bigint * ppl, vd, left(p ->> 'time', 5), nm, ct, left(p ->> 'note', 500),
          left(coalesce(p ->> 'lang', 'ko'), 2), 'web', coalesce(sp.commission_rate, 0))
  returning * into b;
  return jsonb_build_object('code', b.code, 'token', b.customer_token);
end $$;

-- 예약확인증 (손님용)
create or replace function public.booking_for_customer(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops;
begin
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  return jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_id', b.shop_id, 'shop_name', b.shop_name,
    'shop', case when s.id is null then null else jsonb_build_object(
       'name', s.data -> 'name', 'address', s.data -> 'address', 'map', s.data -> 'map',
       'img', s.data -> 'img', 'imgPos', s.data -> 'imgPos', 'menu', s.data -> 'menu') end,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'created_at', b.created_at,
    'customer_visit_at', b.customer_visit_at,
    'reviewed', exists (select 1 from reviews where booking_id = b.id));
end $$;

-- 손님: 방문했어요 / 예약 취소
create or replace function public.customer_action(t text, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  perform set_config('app.actor', '손님', true);
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then raise exception '예약을 찾을 수 없어요'; end if;
  if action = 'visited' then
    if b.customer_visit_at is null then
      update bookings set customer_visit_at = now() where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_visited', '{}');
    end if;
  elsif action = 'cancel' then
    if b.status not in ('requested', 'confirmed') then raise exception '이미 처리된 예약이라 취소할 수 없어요. 상담으로 문의해 주세요'; end if;
    update bookings set status = 'cancelled' where id = b.id;
  else
    raise exception '알 수 없는 요청이에요';
  end if;
  return booking_for_customer(t);
end $$;

-- 예약 찾기 (예약번호 + 연락처)
create or replace function public.find_booking(c text, ct text) returns text
language sql security definer set search_path = public as $$
  select customer_token from bookings
  where upper(trim(code)) = upper(trim(c))
    and regexp_replace(lower(contact), '[^0-9a-z@._]', '', 'g') = regexp_replace(lower(ct), '[^0-9a-z@._]', '', 'g')
  limit 1
$$;

-- 업체용 예약 화면 (손님 연락처는 보여주지 않아요)
create or replace function public.booking_for_shop(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops;
begin
  select * into b from bookings where shop_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  return jsonb_build_object(
    'code', b.code, 'status', b.status,
    'shop_name', coalesce(s.data -> 'name', to_jsonb(b.shop_name)),
    'menu', (select m from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount, 'shop_replied_at', b.shop_replied_at);
end $$;

-- 업체: 예약 가능 / 불가 / 방문 완료(+받은 금액)
create or replace function public.shop_reply(t text, action text, amount bigint default null, memo text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  perform set_config('app.actor', '업체', true);
  select * into b from bookings where shop_token = t;
  if not found or t is null or length(t) < 20 then raise exception 'Booking not found'; end if;
  if b.status in ('settled', 'cancelled') then raise exception 'This booking is closed'; end if;
  if action = 'accept' then
    update bookings set status = 'confirmed', shop_replied_at = now() where id = b.id and status in ('requested', 'rejected');
  elsif action = 'reject' then
    if b.status not in ('requested', 'confirmed') then raise exception 'Cannot change now'; end if;
    update bookings set status = 'rejected', shop_replied_at = now() where id = b.id;
  elsif action = 'visited' then
    if amount is null or amount < 0 then raise exception 'Please enter the amount'; end if;
    update bookings set status = 'visited', paid_amount = amount, shop_replied_at = now() where id = b.id;
  elsif action = 'noshow' then
    update bookings set status = 'noshow', shop_replied_at = now() where id = b.id and status in ('requested', 'confirmed');
  else
    raise exception 'Unknown action';
  end if;
  if coalesce(memo, '') <> '' then
    insert into booking_events (booking_id, action, detail) values (b.id, 'shop_memo', jsonb_build_object('memo', left(memo, 500)));
  end if;
  return booking_for_shop(t);
end $$;

-- 손님 이용 후기 보내기 (예약확인증에서 쓰면 예약과 연결돼요)
create or replace function public.submit_review(p jsonb) returns boolean
language plpgsql security definer set search_path = public as $$
declare bid uuid; sid text := p ->> 'shop_id'; st int := (p ->> 'stars')::int;
begin
  if coalesce(p ->> 'token', '') <> '' then
    select id, shop_id into bid, sid from bookings where customer_token = p ->> 'token';
    if bid is null then raise exception '예약을 찾을 수 없어요'; end if;
    if exists (select 1 from reviews where booking_id = bid) then raise exception '이미 후기를 보내셨어요'; end if;
  end if;
  if not exists (select 1 from shops where id = sid and published) then raise exception '업체를 찾을 수 없어요'; end if;
  if st is null or st < 1 or st > 5 then raise exception '별점을 골라 주세요'; end if;
  if length(trim(coalesce(p ->> 'text', ''))) < 10 then raise exception '내용을 조금 더 적어 주세요'; end if;
  if (select count(*) from reviews where created_at > now() - interval '1 minute') >= 10 then
    raise exception '잠시 후 다시 시도해 주세요';
  end if;
  insert into reviews (shop_id, booking_id, stars, name, visit_month, menu, body, lang, contact)
  values (sid, bid, st, left(p ->> 'name', 40), left(p ->> 'month', 7), left(p ->> 'menu', 80),
          left(p ->> 'text', 2000), left(coalesce(p ->> 'lang', 'ko'), 2), left(p ->> 'contact', 80));
  return true;
end $$;

-- ---------------------------------------------------------------
-- 9. 관리자 기능: 정산서 만들기 / 입금 확인 / 취소
-- ---------------------------------------------------------------
create or replace function public.create_settlement(p_shop text, p_month text, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; n int; tp bigint; tc bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select count(*), coalesce(sum(paid_amount), 0), coalesce(sum(commission), 0) into n, tp, tc
  from bookings where shop_id = p_shop and status = 'visited' and settlement_id is null
    and to_char(visit_date, 'YYYY-MM') = p_month;
  if n = 0 then raise exception '정산할 방문 완료 예약이 없어요'; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, memo, created_by)
  values (p_shop, (select data -> 'name' ->> 'ko' from shops where id = p_shop), p_month, n, tp, tc, p_memo, actor_name())
  returning id into sid;
  update bookings set settlement_id = sid
  where shop_id = p_shop and status = 'visited' and settlement_id is null and to_char(visit_date, 'YYYY-MM') = p_month;
  return sid;
end $$;

create or replace function public.settlement_paid(p_id uuid, p_paid boolean default true) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_paid then
    update settlements set status = 'paid', paid_at = now() where id = p_id;
    update bookings set status = 'settled' where settlement_id = p_id and status = 'visited';
  else
    update settlements set status = 'billed', paid_at = null where id = p_id;
    update bookings set status = 'visited' where settlement_id = p_id and status = 'settled';
  end if;
end $$;

create or replace function public.settlement_void(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if (select status from settlements where id = p_id) = 'paid' then raise exception '입금 확인된 정산서는 먼저 입금 확인을 취소해 주세요'; end if;
  update settlements set status = 'void' where id = p_id;
  update bookings set settlement_id = null where settlement_id = p_id;
end $$;

-- ---------------------------------------------------------------
-- 10. 권한 정리
-- ---------------------------------------------------------------
revoke all on function public.create_settlement(text, text, text), public.settlement_paid(uuid, boolean),
  public.settlement_void(uuid) from public, anon;
grant execute on function public.create_settlement(text, text, text), public.settlement_paid(uuid, boolean),
  public.settlement_void(uuid) to authenticated;
revoke all on function public.create_booking(jsonb), public.booking_for_customer(text), 
  public.find_booking(text, text), public.booking_for_shop(text), public.shop_reply(text, text, bigint, text),
  public.submit_review(jsonb) from public;
grant execute on function public.create_booking(jsonb), public.booking_for_customer(text), public.customer_action(text, text),
  public.find_booking(text, text), public.booking_for_shop(text), public.shop_reply(text, text, bigint, text),
  public.submit_review(jsonb), public.claim_admin(), public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------
-- 11. 사진 저장소 (업체 사진, 가격표, 카테고리 사진)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('images', 'images', true, 5242880, array['image/jpeg','image/png','image/webp','image/gif'])
on conflict (id) do update set public = true;

drop policy if exists "uncleday admin write" on storage.objects;
create policy "uncleday admin write" on storage.objects for all to authenticated
  using (bucket_id = 'images' and public.is_admin()) with check (bucket_id = 'images' and public.is_admin());

-- ---------------------------------------------------------------
-- 12. 방문 통계 (날짜·업체별 숫자만 세요. 개인정보는 저장하지 않아요)
--   visit 방문자(브라우저당 하루 1번) / hit 방문 수(페이지를 열 때마다) / view 업체 상세 조회 / consult 상담하기 클릭 / map 지도 클릭
-- ---------------------------------------------------------------
create table if not exists public.stats_daily (
  day      date not null,
  shop_id  text not null default '',
  kind     text not null,
  n        int  not null default 0,
  primary key (day, shop_id, kind)
);
alter table public.stats_daily enable row level security;
drop policy if exists admin_read on public.stats_daily;
create policy admin_read on public.stats_daily for select to authenticated using (public.is_admin());

create or replace function public.track(k text, s text default null) returns void
language plpgsql security definer set search_path = public as $$
declare sid text := left(coalesce(s, ''), 80);
begin
  if k not in ('visit', 'hit', 'view', 'consult', 'map') then return; end if;
  if sid <> '' and not exists (select 1 from shops where id = sid) then sid := ''; end if;
  insert into stats_daily (day, shop_id, kind, n)
  values ((now() at time zone 'Asia/Ho_Chi_Minh')::date, sid, k, 1)
  on conflict (day, shop_id, kind) do update set n = stats_daily.n + 1;
end $$;
revoke all on function public.track(text, text) from public;
grant execute on function public.track(text, text) to anon, authenticated;

-- 12-1. 방문자 분석: 어디서 왔는지 · 기기 · 언어 · 지금 있는 나라(시간대) — 하루 1번, 숫자만
create table if not exists public.stats_dim (
  day  date not null,
  dim  text not null,   -- src(유입경로) / dev(기기) / lang(언어) / tz(시간대 나라)
  val  text not null,
  n    int  not null default 0,
  primary key (day, dim, val)
);
alter table public.stats_dim enable row level security;
drop policy if exists admin_read on public.stats_dim;
create policy admin_read on public.stats_dim for select to authenticated using (public.is_admin());

create or replace function public.track_src(src text, dev text, lang text, tz text) returns void
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; k text; v text;
begin
  foreach k in array array['src', 'dev', 'lang', 'tz'] loop
    v := case k when 'src' then src when 'dev' then dev when 'lang' then lang else tz end;
    v := left(regexp_replace(lower(coalesce(v, '')), '[^a-z0-9_.:-]', '', 'g'), 40);
    if v = '' then v := 'unknown'; end if;
    insert into stats_dim (day, dim, val, n) values (d, k, v, 1)
    on conflict (day, dim, val) do update set n = stats_dim.n + 1;
  end loop;
end $$;
revoke all on function public.track_src(text, text, text, text) from public;
grant execute on function public.track_src(text, text, text, text) to anon, authenticated;

-- ---------------------------------------------------------------
-- 13. 업무 관리: 할 일 보드, 업체 영업 진행
-- ---------------------------------------------------------------
create table if not exists public.leads (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  city        text,
  cat         text,
  stage       text not null default 'found'
              check (stage in ('found','contacted','meeting','negotiating','signed','live','hold')),
  person      text,                 -- 업체 담당자
  contact     text,                 -- 전화·잘로·카톡
  map         text,
  assignee    text,                 -- 우리 쪽 담당 (관리자 이메일)
  next_action text,
  next_date   date,
  rate        numeric(5,2),         -- 제안·합의 수수료율
  memo        text,
  shop_id     text references public.shops(id) on update cascade on delete set null,
  sort        double precision not null default 0,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create table if not exists public.lead_logs (
  id       bigserial primary key,
  lead_id  uuid not null references public.leads(id) on delete cascade,
  at       timestamptz not null default now(),
  actor    text not null default 'system',
  kind     text not null default 'memo',
  body     text,
  detail   jsonb not null default '{}'::jsonb
);
create index if not exists lead_logs_lead_idx on public.lead_logs (lead_id, at);
create table if not exists public.tasks (
  id          uuid primary key default gen_random_uuid(),
  title       text not null,
  memo        text,
  status      text not null default 'todo' check (status in ('todo','doing','done')),
  assignee    text,
  due         date,
  priority    int not null default 1 check (priority between 0 and 2),
  shop_id     text references public.shops(id) on update cascade on delete set null,
  lead_id     uuid references public.leads(id) on delete set null,
  sort        double precision not null default 0,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  done_at     timestamptz
);

-- 참조 담당자 (여러 명)
alter table public.tasks add column if not exists watchers text[] not null default '{}';

create or replace function public.tasks_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_by := actor_name(); new.created_at := now(); end if;
  if new.status = 'done' and (tg_op = 'INSERT' or old.status is distinct from 'done') then new.done_at := now(); end if;
  if new.status <> 'done' then new.done_at := null; end if;
  return new;
end $$;
drop trigger if exists tasks_before on public.tasks;
create trigger tasks_before before insert or update on public.tasks for each row execute function public.tasks_before();

create or replace function public.leads_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' then new.created_by := actor_name(); new.created_at := now(); end if;
  return new;
end $$;
drop trigger if exists leads_before on public.leads;
create trigger leads_before before insert or update on public.leads for each row execute function public.leads_before();

-- 영업 단계·담당자·업체 연결이 바뀌면 자동으로 기록
create or replace function public.leads_log() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    insert into lead_logs (lead_id, kind, body, detail) values (new.id, 'created', null, jsonb_build_object('stage', new.stage));
  else
    if new.stage is distinct from old.stage then
      insert into lead_logs (lead_id, kind, detail) values (new.id, 'stage', jsonb_build_object('from', old.stage, 'to', new.stage));
    end if;
    if new.assignee is distinct from old.assignee then
      insert into lead_logs (lead_id, kind, detail) values (new.id, 'assignee', jsonb_build_object('from', old.assignee, 'to', new.assignee));
    end if;
    if new.shop_id is distinct from old.shop_id and new.shop_id is not null then
      insert into lead_logs (lead_id, kind, detail) values (new.id, 'shop', jsonb_build_object('shop_id', new.shop_id));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists leads_log on public.leads;
create trigger leads_log after insert or update on public.leads for each row execute function public.leads_log();

create or replace function public.lead_logs_before() returns trigger language plpgsql security definer set search_path = public as $$
begin new.actor := actor_name(); new.at := now(); return new; end $$;
drop trigger if exists lead_logs_before on public.lead_logs;
create trigger lead_logs_before before insert on public.lead_logs for each row execute function public.lead_logs_before();

alter table public.leads     enable row level security;
alter table public.lead_logs enable row level security;
alter table public.tasks     enable row level security;
drop policy if exists admin_all on public.leads;
create policy admin_all on public.leads for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.tasks;
create policy admin_all on public.tasks for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_read on public.lead_logs;
drop policy if exists admin_insert on public.lead_logs;
create policy admin_read   on public.lead_logs for select to authenticated using (public.is_admin());
create policy admin_insert on public.lead_logs for insert to authenticated with check (public.is_admin());

-- ---------------------------------------------------------------
-- 14. 메모 템플릿 (관리자가 저장해 두고 불러 쓰는 양식)
-- ---------------------------------------------------------------
create table if not exists public.templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  body        text not null,
  created_by  text,
  created_at  timestamptz not null default now()
);
create or replace function public.templates_before() returns trigger language plpgsql security definer set search_path = public as $$
begin new.created_by := actor_name(); new.created_at := now(); return new; end $$;
drop trigger if exists templates_before on public.templates;
create trigger templates_before before insert on public.templates for each row execute function public.templates_before();
alter table public.templates enable row level security;
drop policy if exists admin_all on public.templates;
create policy admin_all on public.templates for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------
-- 15. 댓글 (할 일·영업 카드)
-- ---------------------------------------------------------------
create table if not exists public.comments (
  id            uuid primary key default gen_random_uuid(),
  target_type   text not null check (target_type in ('task', 'lead')),
  target_id     uuid not null,
  body          text not null,
  author        text,
  author_email  text,
  created_at    timestamptz not null default now(),
  edited_at     timestamptz
);
create index if not exists comments_target_idx on public.comments (target_type, target_id, created_at);
create or replace function public.comments_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.author := actor_name(); new.author_email := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now(); new.edited_at := null;
  else
    new.author := old.author; new.author_email := old.author_email; new.created_at := old.created_at;
    new.target_type := old.target_type; new.target_id := old.target_id; new.edited_at := now();
  end if;
  return new;
end $$;
drop trigger if exists comments_before on public.comments;
create trigger comments_before before insert or update on public.comments for each row execute function public.comments_before();
alter table public.comments enable row level security;
drop policy if exists admin_read on public.comments;
drop policy if exists admin_insert on public.comments;
drop policy if exists own_update on public.comments;
drop policy if exists own_delete on public.comments;
create policy admin_read   on public.comments for select to authenticated using (public.is_admin());
create policy admin_insert on public.comments for insert to authenticated with check (public.is_admin());
create policy own_update   on public.comments for update to authenticated
  using (public.is_admin() and author_email = lower(auth.jwt() ->> 'email')) with check (public.is_admin());
create policy own_delete   on public.comments for delete to authenticated
  using (public.is_admin() and author_email = lower(auth.jwt() ->> 'email'));

-- ---------------------------------------------------------------
-- 16. 알림 (@언급, 담당자 지정, 참조, 내 일에 달린 댓글)
-- ---------------------------------------------------------------
create table if not exists public.notifications (
  id               uuid primary key default gen_random_uuid(),
  recipient_email  text not null,
  kind             text not null,              -- mention / assign / ref / comment
  target_type      text not null,              -- task / lead
  target_id        uuid not null,
  title            text,
  body             text,
  actor            text,
  created_at       timestamptz not null default now(),
  read_at          timestamptz
);
create index if not exists notifications_rcpt_idx on public.notifications (recipient_email, created_at desc);
alter table public.notifications enable row level security;
drop policy if exists own_read on public.notifications;
drop policy if exists own_update on public.notifications;
drop policy if exists own_delete on public.notifications;
create policy own_read   on public.notifications for select to authenticated using (recipient_email = lower(auth.jwt() ->> 'email'));
create policy own_update on public.notifications for update to authenticated using (recipient_email = lower(auth.jwt() ->> 'email')) with check (recipient_email = lower(auth.jwt() ->> 'email'));
create policy own_delete on public.notifications for delete to authenticated using (recipient_email = lower(auth.jwt() ->> 'email'));

create or replace function public.notify(p_to text, p_kind text, p_type text, p_id uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if p_to is null or lower(p_to) = me then return; end if;              -- 내가 한 일은 나에게 알리지 않아요
  if not exists (select 1 from admins where lower(email) = lower(p_to)) then return; end if;
  insert into notifications (recipient_email, kind, target_type, target_id, title, body, actor)
  values (lower(p_to), p_kind, p_type, p_id, left(p_title, 200), left(p_body, 300), actor_name());
end $$;
revoke all on function public.notify(text, text, text, uuid, text, text) from public, anon, authenticated;

create or replace function public.comments_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare t_title text; owner text; refs text[]; m text; done text[] := '{}';
begin
  if new.target_type = 'task' then select title, assignee, watchers into t_title, owner, refs from tasks where id = new.target_id;
  else select name, assignee, '{}'::text[] into t_title, owner, refs from leads where id = new.target_id; end if;
  -- @이름 언급
  for m in select distinct lower(x[1]) from regexp_matches(new.body, '@([A-Za-z0-9._\-가-힣]+)', 'g') as x loop
    for owner in select email from admins where lower(split_part(email, '@', 1)) = m or lower(coalesce(name, '')) = m loop
      perform notify(owner, 'mention', new.target_type, new.target_id, t_title, new.body); done := done || lower(owner);
    end loop;
  end loop;
  -- 담당자·참조자에게 새 댓글
  if new.target_type = 'task' then select assignee into owner from tasks where id = new.target_id;
  else select assignee into owner from leads where id = new.target_id; end if;
  foreach m in array (array[owner] || coalesce(refs, '{}')) loop
    if m is not null and not (lower(m) = any(done)) then perform notify(m, 'comment', new.target_type, new.target_id, t_title, new.body); done := done || lower(m); end if;
  end loop;
  return new;
end $$;
drop trigger if exists comments_notify on public.comments;
create trigger comments_notify after insert on public.comments for each row execute function public.comments_notify();

create or replace function public.tasks_notify() returns trigger language plpgsql security definer set search_path = public as $$
declare w text;
begin
  if new.assignee is not null and (tg_op = 'INSERT' or new.assignee is distinct from old.assignee) then
    perform notify(new.assignee, 'assign', 'task', new.id, new.title, '할 일 담당자로 지정됐어요');
  end if;
  foreach w in array coalesce(new.watchers, '{}') loop
    if tg_op = 'INSERT' or not (w = any(coalesce(old.watchers, '{}'))) then
      perform notify(w, 'ref', 'task', new.id, new.title, '할 일에 참조됐어요');
    end if;
  end loop;
  if tg_op = 'UPDATE' and new.status = 'done' and old.status <> 'done' then
    foreach w in array (array[new.created_by] || coalesce(new.watchers, '{}')) loop
      perform notify(regexp_replace(coalesce(w, ''), '^관리자 ', ''), 'done', 'task', new.id, new.title, '할 일이 완료됐어요');
    end loop;
  end if;
  return new;
end $$;
drop trigger if exists tasks_notify on public.tasks;
create trigger tasks_notify after insert or update on public.tasks for each row execute function public.tasks_notify();

create or replace function public.leads_notify() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is not null and (tg_op = 'INSERT' or new.assignee is distinct from old.assignee) then
    perform notify(new.assignee, 'assign', 'lead', new.id, new.name, '영업 업체 담당자로 지정됐어요');
  end if;
  return new;
end $$;
drop trigger if exists leads_notify on public.leads;
create trigger leads_notify after insert or update on public.leads for each row execute function public.leads_notify();

-- ---------------------------------------------------------------
-- 17. 구글 지도 정보 사용량 제한 (무료 한도 안에서만 쓰도록 하루 횟수를 세요)
--   details: 영업시간·평점 (구글 무료 한도 월 1,000회) / photo: 사진 (월 1,000회)
--   하루 30회씩 → 한 달 최대 930회라서 요금이 나가지 않아요.
-- ---------------------------------------------------------------
create table if not exists public.gquota (
  day   date not null,
  kind  text not null,
  n     int  not null default 0,
  primary key (day, kind)
);
alter table public.gquota enable row level security;
drop policy if exists admin_read on public.gquota;
create policy admin_read on public.gquota for select to authenticated using (public.is_admin());
create or replace function public.gquota_take(k text) returns boolean
language plpgsql security definer set search_path = public as $$
declare lim int := case k when 'details' then 30 when 'photo' then 30 else 0 end; cur int;
begin
  if lim = 0 then return false; end if;
  insert into gquota (day, kind, n) values ((now() at time zone 'UTC')::date, k, 0) on conflict do nothing;
  update gquota set n = n + 1 where day = (now() at time zone 'UTC')::date and kind = k and n < lim returning n into cur;
  return cur is not null;
end $$;
revoke all on function public.gquota_take(text) from public;
grant execute on function public.gquota_take(text) to anon, authenticated;

-- ---------------------------------------------------------------
-- 17. 슬랙 알림: 예약·업체 답·손님·후기·팀(댓글/멘션)·영업 단계를 슬랙 채널로 보내요
--     웹후크 주소는 관리자만 볼 수 있는 칸에 저장돼요. 보내기는 DB 안에서(pg_net) 해요.
-- ---------------------------------------------------------------
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net 을 켤 수 없어요: %', sqlerrm; end $$;

create table if not exists public.slack_cfg (
  id          int primary key default 1 check (id = 1),
  webhook     text,
  enabled     boolean not null default true,
  events      text[] not null default array['booking','shop','customer','review','team','lead'],
  updated_at  timestamptz not null default now(),
  updated_by  text
);
alter table public.slack_cfg add column if not exists hooks jsonb not null default '{}'::jsonb;   -- 알림 종류별 채널 (비면 기본 채널)
insert into public.slack_cfg (id) values (1) on conflict do nothing;
alter table public.slack_cfg enable row level security;
drop policy if exists admin_all on public.slack_cfg;
create policy admin_all on public.slack_cfg for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.slack_send(ev text, msg text) returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text;
begin
  select * into c from slack_cfg where id = 1;
  if c is null or not c.enabled then return; end if;
  if ev <> 'test' and not (ev = any(c.events)) then return; end if;
  u := coalesce(nullif(c.hooks ->> ev, ''), c.webhook);   -- 종류별 채널이 있으면 거기로, 없으면 기본 채널로
  if u is null or u !~ '^https://hooks\.slack\.com/' then return; end if;
  begin
    perform net.http_post(url := u, body := jsonb_build_object('text', msg), headers := '{"Content-Type": "application/json"}'::jsonb);
  exception when others then null;   -- 슬랙이 안 돼도 예약 저장은 절대 막지 않아요
  end;
end $$;
revoke all on function public.slack_send(text, text) from public, anon, authenticated;

create or replace function public.slack_test() returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text; names text;
  lbl constant jsonb := '{"booking":"📅 새 예약","shop":"🏪 업체 답","customer":"🙋 손님 행동","review":"⭐ 새 후기","team":"💬 팀 알림","lead":"🤝 영업 단계"}';
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from slack_cfg where id = 1;
  -- 채널(웹후크)마다 한 번씩, 그 채널로 오는 알림 종류를 적어서 보내요
  for u in select distinct coalesce(nullif(c.hooks ->> e, ''), c.webhook) from unnest(c.events) e
           union select c.webhook where c.webhook is not null loop
    continue when u is null or u !~ '^https://hooks\.slack\.com/';
    select string_agg(lbl ->> e, ', ') into names from unnest(c.events) e where coalesce(nullif(c.hooks ->> e, ''), c.webhook) = u;
    begin
      perform net.http_post(url := u, body := jsonb_build_object('text', '✅ 엉클데이 슬랙 연결 테스트예요 (' || nick(actor_name()) || E')\n이 채널로 오는 알림: ' || coalesce(names, '없음 (기본 채널)')),
                            headers := '{"Content-Type": "application/json"}'::jsonb);
    exception when others then null; end;
  end loop;
end $$;
revoke all on function public.slack_test() from public, anon;
grant execute on function public.slack_test() to authenticated;

-- '관리자 someone@mail.com' → 닉네임 (없으면 이메일 앞부분)
create or replace function public.nick(t text) returns text language sql stable security definer set search_path = public as $$
  select coalesce((select coalesce(nullif(name, ''), split_part(email, '@', 1)) from admins where lower(email) = lower(regexp_replace(coalesce(t, ''), '^관리자 ', ''))), t) $$;

create or replace function public.slack_money(v bigint) returns text language sql immutable as $$
  select case when v is null then '' else to_char(v, 'FM999,999,999,999') || '₫' end $$;

-- 예약 기록이 생길 때
create or replace function public.slack_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; head text; ev text; m text; st text;
begin
  select * into b from bookings where id = new.booking_id;
  if b is null then return new; end if;
  head := '`' || b.code || '` *' || coalesce(b.shop_name, '업체 미정') || '* · ' || coalesce(to_char(b.visit_date, 'MM/DD'), '날짜 미정')
          || coalesce(' ' || b.visit_time, '') || ' · ' || b.people || '명';
  st := case new.detail -> 'status' ->> 1 when 'confirmed' then '✅ 확정' when 'rejected' then '❌ 불가' when 'visited' then '🙌 방문 완료'
        when 'cancelled' then '🚫 취소' when 'noshow' then '👻 노쇼' when 'settled' then '💰 정산 완료' when 'requested' then '📥 업체 확인 대기로' when 'shop_ok' then '👍 가능 (엉클데이 확정 대기)' when 'reschedule' then '🔁 시간 변경 안내' else null end;
  if new.action = 'created' then
    ev := 'booking'; m := '📅 새 예약' || case when new.actor = '손님' then ' (사이트에서 손님이 직접)' else ' (' || nick(new.actor) || ' 등록)' end || E'\n' || head;
  elsif new.actor = '업체' then
    ev := 'shop';
    if new.action = 'shop_memo' then m := '🏪 업체 메모: ' || coalesce(new.detail ->> 'memo', '') || E'\n' || head;
    elsif st is not null then m := '🏪 업체가 링크로 답했어요: ' || st || coalesce(' · 결제 ' || slack_money(b.paid_amount), '') || E'\n' || head;
    else return new; end if;
  elsif new.actor = '손님' then
    ev := 'customer';
    if new.action = 'customer_visited' then m := '🙋 손님이 "다녀왔어요"를 눌렀어요' || E'\n' || head;
    elsif st is not null then m := '🙋 손님: ' || st || E'\n' || head;
    else return new; end if;
  else
    return new;   -- 관리자가 바꾼 건 보내지 않아요 (본인이 한 일)
  end if;
  perform slack_send(ev, m || E'\n<https://www.uncleday.com/admin.html|관리자에서 보기>');
  return new;
end $$;
drop trigger if exists slack_booking_ev on public.booking_events;
create trigger slack_booking_ev after insert on public.booking_events for each row execute function public.slack_booking_ev();

-- 손님 후기가 들어올 때
create or replace function public.slack_review() returns trigger
language plpgsql security definer set search_path = public as $$
declare nm text;
begin
  select coalesce(data -> 'name' ->> 'ko', data -> 'name' ->> 'en', id) into nm from shops where id = new.shop_id;
  perform slack_send('review', '⭐ 새 후기 (게시 대기) · *' || coalesce(nm, '업체') || '* · ' || repeat('★', new.stars) || E'\n> '
    || left(replace(new.body, E'\n', ' '), 200) || E'\n<https://www.uncleday.com/admin.html|확인하고 게시하기>');
  return new;
end $$;
drop trigger if exists slack_review on public.reviews;
create trigger slack_review after insert on public.reviews for each row execute function public.slack_review();

-- 팀 알림(멘션·담당 지정·참조·댓글)이 생길 때
create or replace function public.slack_team() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text; k text;
begin
  select coalesce(nullif(name, ''), split_part(email, '@', 1)) into who from admins where lower(email) = new.recipient_email;
  k := case new.kind when 'mention' then '💬 언급' when 'assign' then '👉 담당 지정' when 'ref' then '👥 참조' when 'comment' then '🗨️ 새 댓글' else '🔔 알림' end;
  perform slack_send('team', k || ' → *' || coalesce(who, new.recipient_email) || '* · ' || coalesce(nick(new.actor), '') || E'\n'
    || case new.target_type when 'task' then '할 일: ' else '영업: ' end || coalesce(new.title, '')
    || coalesce(E'\n> ' || left(replace(regexp_replace(regexp_replace(new.body, '⟦q:[^|⟧]*\|([^⟧]*)⟧', '“\1” →', 'g'), '<[^>]+>', ' ', 'g'), E'\n', ' '), 200), ''));
  return new;
end $$;
drop trigger if exists slack_team on public.notifications;
create trigger slack_team after insert on public.notifications for each row execute function public.slack_team();

-- 영업 단계가 바뀔 때
create or replace function public.slack_lead() returns trigger
language plpgsql security definer set search_path = public as $$
declare l leads; f text; t text;
begin
  if new.kind not in ('stage', 'created') then return new; end if;
  select * into l from leads where id = new.lead_id;
  f := new.detail ->> 'from'; t := coalesce(new.detail ->> 'to', new.detail ->> 'stage');
  perform slack_send('lead', '🤝 영업 · *' || coalesce(l.name, '') || '* · '
    || case when new.kind = 'created' then '🆕 새 후보 추가' else
         (case f when 'found' then '후보 발굴' when 'contacted' then '연락함' when 'meeting' then '미팅' when 'negotiating' then '계약 협의' when 'signed' then '계약 완료' when 'live' then '입점 완료' when 'hold' then '보류·거절' else coalesce(f, '') end)
         || ' → ' || (case t when 'found' then '후보 발굴' when 'contacted' then '연락함' when 'meeting' then '미팅' when 'negotiating' then '계약 협의' when 'signed' then '🎉 계약 완료' when 'live' then '🎉 입점 완료' when 'hold' then '보류·거절' else coalesce(t, '') end) end
    || ' (' || coalesce(nick(new.actor), '') || ')');
  return new;
end $$;
drop trigger if exists slack_lead on public.lead_logs;
create trigger slack_lead after insert on public.lead_logs for each row execute function public.slack_lead();

-- ---------------------------------------------------------------
-- 18. 자동 백업: 매일 GitHub이 '백업 열쇠'로 DB 전체를 받아 가서 비밀번호로 잠가 보관해요 (30일)
--     열쇠 원본은 저장하지 않고 지문(sha256)만 저장해요. 열쇠는 관리자 ⚙️ 계정에서 만들어요.
-- ---------------------------------------------------------------
create table if not exists public.backup_keys (
  id          int primary key default 1 check (id = 1),
  token_hash  text,
  created_at  timestamptz,
  created_by  text,
  last_run    timestamptz,
  last_size   int
);
insert into public.backup_keys (id) values (1) on conflict do nothing;
alter table public.backup_keys enable row level security;
drop policy if exists admin_all on public.backup_keys;
create policy admin_all on public.backup_keys for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.backup_dump(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k backup_keys; out jsonb;
begin
  select * into k from backup_keys where id = 1;
  if k.token_hash is null or t is null or length(t) < 32 or encode(sha256(convert_to(t, 'UTF8')), 'hex') <> k.token_hash then
    perform pg_sleep(1); raise exception 'backup key mismatch';
  end if;
  out := jsonb_build_object(
    'version', 1, 'at', now(),
    'shops',          coalesce((select jsonb_agg(to_jsonb(x) order by x.sort, x.id) from shops x), '[]'),
    'shop_private',   coalesce((select jsonb_agg(to_jsonb(x)) from shop_private x), '[]'),
    'settings',       coalesce((select jsonb_agg(to_jsonb(x)) from settings x), '[]'),
    'settlements',    coalesce((select jsonb_agg(to_jsonb(x)) from settlements x), '[]'),
    'bookings',       coalesce((select jsonb_agg(to_jsonb(x)) from bookings x), '[]'),
    'booking_events', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from booking_events x), '[]'),
    'reviews',        coalesce((select jsonb_agg(to_jsonb(x)) from reviews x), '[]'),
    'leads',          coalesce((select jsonb_agg(to_jsonb(x)) from leads x), '[]'),
    'lead_logs',      coalesce((select jsonb_agg(to_jsonb(x)) from lead_logs x), '[]'),
    'tasks',          coalesce((select jsonb_agg(to_jsonb(x)) from tasks x), '[]'),
    'templates',      coalesce((select jsonb_agg(to_jsonb(x)) from templates x), '[]'),
    'comments',       coalesce((select jsonb_agg(to_jsonb(x)) from comments x), '[]'),
    'admins',         coalesce((select jsonb_agg(jsonb_build_object('email', email, 'name', name, 'created_at', created_at)) from admins), '[]'),
    'admin_emails',   coalesce((select jsonb_agg(to_jsonb(x)) from admin_emails x), '[]'),
    'stats_daily',    coalesce((select jsonb_agg(to_jsonb(x)) from stats_daily x), '[]'),
    'stats_dim',      coalesce((select jsonb_agg(to_jsonb(x)) from stats_dim x), '[]'));
  update backup_keys set last_run = now(), last_size = length(out::text) where id = 1;
  return out;
end $$;
revoke all on function public.backup_dump(text) from public;
grant execute on function public.backup_dump(text) to anon, authenticated;

-- ---------------------------------------------------------------
-- 19. 고객 관리 (CRM): 같은 연락처로 들어온 예약을 한 손님으로 묶고, 메모·태그·연락 기록·쿠폰을 관리해요
--     마케팅(쿠폰·이벤트 안내)은 손님이 '받을게요'에 동의한 경우에만 보내요
-- ---------------------------------------------------------------
create table if not exists public.customers (
  id             uuid primary key default gen_random_uuid(),
  key            text unique not null,          -- 연락처를 정리한 값 (tel:01012345678 / id:kakaoid)
  name           text,
  contact        text,
  lang           text,
  tags           text[] not null default '{}',
  memo           text,
  marketing_ok   boolean not null default false,
  marketing_at   timestamptz,
  marketing_src  text,                          -- 어디서 동의했는지 (예약 UD-…, 카톡 등)
  first_at       timestamptz not null default now(),
  last_at        timestamptz not null default now(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
alter table public.bookings add column if not exists customer_id  uuid references public.customers(id) on delete set null;
alter table public.bookings add column if not exists marketing_ok boolean not null default false;
alter table public.bookings add column if not exists coupon_code  text;
create index if not exists bookings_customer_idx on public.bookings(customer_id);

create table if not exists public.customer_logs (
  id           bigserial primary key,
  customer_id  uuid not null references public.customers(id) on delete cascade,
  kind         text not null check (kind in ('note','message','coupon','consent','edit')),
  body         text,
  actor        text,
  at           timestamptz not null default now()
);
create index if not exists customer_logs_c_idx on public.customer_logs(customer_id, at desc);

create table if not exists public.coupons (
  id           uuid primary key default gen_random_uuid(),
  code         text unique not null,
  title        text not null,                   -- 예: 재방문 감사 10% 할인
  benefit      text,                            -- 예: 10% 할인 / 음료 서비스
  customer_id  uuid references public.customers(id) on delete set null,   -- 비어 있으면 누구나
  shop_id      text references public.shops(id) on update cascade on delete set null,  -- 비어 있으면 모든 업체
  valid_until  date,
  status       text not null default 'issued' check (status in ('issued','used','void')),
  used_booking text,
  used_at      timestamptz,
  memo         text,
  created_by   text,
  created_at   timestamptz not null default now()
);
create index if not exists coupons_c_idx on public.coupons(customer_id);

alter table public.customers     enable row level security;
alter table public.customer_logs enable row level security;
alter table public.coupons       enable row level security;
drop policy if exists admin_all on public.customers;
create policy admin_all on public.customers for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.customer_logs;
create policy admin_all on public.customer_logs for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.coupons;
create policy admin_all on public.coupons for all to authenticated using (public.is_admin()) with check (public.is_admin());

create or replace function public.customer_logs_before() returns trigger language plpgsql security definer set search_path = public as $$
begin new.actor := coalesce(new.actor, actor_name()); new.at := now(); return new; end $$;
drop trigger if exists customer_logs_before on public.customer_logs;
create trigger customer_logs_before before insert on public.customer_logs for each row execute function public.customer_logs_before();
create or replace function public.coupons_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := actor_name(); new.created_at := now(); new.code := upper(new.code); end if;
  if new.status = 'used' and new.used_at is null then new.used_at := now(); end if;
  return new;
end $$;
drop trigger if exists coupons_before on public.coupons;
create trigger coupons_before before insert or update on public.coupons for each row execute function public.coupons_before();

-- 연락처 정리: 010-1234-5678 / +82 10 1234 5678 → tel:01012345678, 카톡ID·이메일 → id:소문자
create or replace function public.contact_key(c text) returns text language sql immutable as $$
  select case
    when c is null or btrim(c) = '' then null
    when c !~ '[A-Za-z@]' and length(regexp_replace(c, '\D', '', 'g')) >= 8 then
      'tel:' || (select case when d ~ '^(82|84)' then '0' || substr(d, 3) else d end from (select regexp_replace(c, '\D', '', 'g') as d) x)
    else 'id:' || lower(regexp_replace(regexp_replace(btrim(c), '^(kakao ?talk|kakao|카카오톡|카카오|카톡|zalo|line|라인|email|이메일)\s*(id|아이디)?\s*[:：]?\s*', '', 'i'), '^@|\s+', '', 'g'))
  end $$;

-- 예약이 생기거나 연락처가 바뀌면 손님 카드에 자동으로 묶어요
create or replace function public.bookings_crm() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; cid uuid;
begin
  k := contact_key(new.contact);
  if k is null then return new; end if;   -- 연락처가 없으면 같은 사람인지 알 수 없어서 묶지 않아요
  insert into customers (key, name, contact, lang, first_at, last_at)
  values (k, nullif(btrim(new.customer_name), ''), new.contact, new.lang, coalesce(new.created_at, now()), coalesce(new.created_at, now()))
  on conflict (key) do update set
    name = coalesce(customers.name, excluded.name), contact = excluded.contact, lang = coalesce(excluded.lang, customers.lang),
    first_at = least(customers.first_at, excluded.first_at), last_at = greatest(customers.last_at, excluded.last_at), updated_at = now()
  returning id into cid;
  new.customer_id := cid;
  if new.marketing_ok and (tg_op = 'INSERT' or not coalesce(old.marketing_ok, false)) then
    update customers set marketing_ok = true, marketing_at = now(), marketing_src = '예약 ' || coalesce(new.code, '') where id = cid and not marketing_ok;
    if found then insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '쿠폰·이벤트 안내 받기에 동의 (예약 ' || coalesce(new.code, '') || ')', '손님'); end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_crm on public.bookings;
create trigger bookings_crm before insert or update of contact, customer_name, marketing_ok on public.bookings
  for each row execute function public.bookings_crm();

-- 이미 있는 예약도 손님 카드로 묶기 (처음 한 번)
update public.bookings set contact = contact where customer_id is null and coalesce(btrim(contact), '') <> '';

-- 사이트 예약: 마케팅 동의(선택)·쿠폰 코드도 함께 받아요
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shops; sp shop_private; m jsonb; i int; ppl int; c text; b bookings;
  vd date; nm text; ct text; cp text;
begin
  perform set_config('app.actor', '손님', true);
  select * into s from shops where id = p ->> 'shop_id' and published;
  if not found then raise exception '업체를 찾을 수 없어요'; end if;
  i := coalesce((p ->> 'menu')::int, 0);
  m := s.data -> 'menu' -> i;
  if m is null then raise exception '메뉴를 찾을 수 없어요'; end if;
  ppl := greatest(1, least(10, coalesce((p ->> 'people')::int, 1)));
  vd := (p ->> 'date')::date;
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
  select * into sp from shop_private where shop_id = s.id;
  c := new_booking_code();
  insert into bookings (code, shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price,
                        visit_date, visit_time, customer_name, contact, note, lang, source, commission_rate, marketing_ok, coupon_code)
  values (c, s.id, s.data -> 'name' ->> 'ko', m -> 'name' ->> 'ko', (m ->> 'min')::int, (m ->> 'price')::bigint, ppl,
          (m ->> 'price')::bigint * ppl, vd, left(p ->> 'time', 5), nm, ct, left(p ->> 'note', 500),
          left(coalesce(p ->> 'lang', 'ko'), 2), 'web', coalesce(sp.commission_rate, 0),
          coalesce((p ->> 'marketing')::boolean, false), cp)
  returning * into b;
  return jsonb_build_object('code', b.code, 'token', b.customer_token);
end $$;
revoke all on function public.create_booking(jsonb) from public;
grant execute on function public.create_booking(jsonb) to anon, authenticated;


-- 자동 백업에 고객·쿠폰도 포함
create or replace function public.backup_dump(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k backup_keys; out jsonb;
begin
  select * into k from backup_keys where id = 1;
  if k.token_hash is null or t is null or length(t) < 32 or encode(sha256(convert_to(t, 'UTF8')), 'hex') <> k.token_hash then
    perform pg_sleep(1); raise exception 'backup key mismatch';
  end if;
  out := jsonb_build_object(
    'version', 1, 'at', now(),
    'shops',          coalesce((select jsonb_agg(to_jsonb(x) order by x.sort, x.id) from shops x), '[]'),
    'shop_private',   coalesce((select jsonb_agg(to_jsonb(x)) from shop_private x), '[]'),
    'settings',       coalesce((select jsonb_agg(to_jsonb(x)) from settings x), '[]'),
    'settlements',    coalesce((select jsonb_agg(to_jsonb(x)) from settlements x), '[]'),
    'bookings',       coalesce((select jsonb_agg(to_jsonb(x)) from bookings x), '[]'),
    'booking_events', coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from booking_events x), '[]'),
    'reviews',        coalesce((select jsonb_agg(to_jsonb(x)) from reviews x), '[]'),
    'leads',          coalesce((select jsonb_agg(to_jsonb(x)) from leads x), '[]'),
    'lead_logs',      coalesce((select jsonb_agg(to_jsonb(x)) from lead_logs x), '[]'),
    'tasks',          coalesce((select jsonb_agg(to_jsonb(x)) from tasks x), '[]'),
    'templates',      coalesce((select jsonb_agg(to_jsonb(x)) from templates x), '[]'),
    'comments',       coalesce((select jsonb_agg(to_jsonb(x)) from comments x), '[]'),
    'admins',         coalesce((select jsonb_agg(jsonb_build_object('email', email, 'name', name, 'created_at', created_at)) from admins), '[]'),
    'admin_emails',   coalesce((select jsonb_agg(to_jsonb(x)) from admin_emails x), '[]'),
    'stats_daily',    coalesce((select jsonb_agg(to_jsonb(x)) from stats_daily x), '[]'),
    'stats_dim',      coalesce((select jsonb_agg(to_jsonb(x)) from stats_dim x), '[]'),
    'customers',      coalesce((select jsonb_agg(to_jsonb(x)) from customers x), '[]'),
    'customer_logs',  coalesce((select jsonb_agg(to_jsonb(x) order by x.id) from customer_logs x), '[]'),
    'coupons',        coalesce((select jsonb_agg(to_jsonb(x)) from coupons x), '[]'));
  update backup_keys set last_run = now(), last_size = length(out::text) where id = 1;
  return out;
end $$;
revoke all on function public.backup_dump(text) from public;
grant execute on function public.backup_dump(text) to anon, authenticated;


-- 20. 낙서장 칸반 카드 순서
alter table public.tasks add column if not exists pos double precision;
alter table public.leads add column if not exists pos double precision;

-- 끝! 아래에 'Success. No rows returned' 가 보이면 완료예요.

-- ---------------------------------------------------------------
-- 21. 비공개 첨부파일 (supabase/files.sql 과 같아요)
-- ---------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('files', 'files', false, 10485760, array[
  'application/pdf','application/msword','application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.ms-excel','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.ms-powerpoint','application/vnd.openxmlformats-officedocument.presentationml.presentation',
  'application/x-hwp','application/vnd.hancom.hwpx','text/plain','text/csv',
  'image/jpeg','image/png','image/webp','image/heic'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "uncleday files admin" on storage.objects;
create policy "uncleday files admin" on storage.objects for all to authenticated
  using (bucket_id = 'files' and public.is_admin()) with check (bucket_id = 'files' and public.is_admin());

create table if not exists public.attachments (
  id           uuid primary key default gen_random_uuid(),
  target_type  text not null check (target_type in ('task', 'lead')),
  target_id    uuid not null,
  path         text not null unique,
  name         text not null,
  size         bigint not null default 0,
  mime         text,
  uploaded_by  text,
  created_at   timestamptz not null default now()
);
create index if not exists attachments_target_idx on public.attachments (target_type, target_id, created_at);
alter table public.attachments enable row level security;

create or replace function public.attachments_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.uploaded_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now();
  return new;
end $$;
drop trigger if exists attachments_before on public.attachments;
create trigger attachments_before before insert on public.attachments for each row execute function public.attachments_before();

drop policy if exists att_read on public.attachments;
create policy att_read on public.attachments for select to authenticated using (public.is_admin());
drop policy if exists att_add on public.attachments;
create policy att_add on public.attachments for insert to authenticated with check (public.is_admin());
drop policy if exists att_del on public.attachments;   -- 올린 사람만 지울 수 있어요
create policy att_del on public.attachments for delete to authenticated
  using (public.is_admin() and uploaded_by = lower(coalesce(auth.jwt() ->> 'email', '')));

-- ---------------------------------------------------------------
-- 22. 예약 흐름 2단계 (supabase/booking2.sql 과 같아요)
-- ---------------------------------------------------------------

-- 상태: requested 업체 확인 대기 → shop_ok 업체 가능(엉클데이 확정 대기) → confirmed 확정
--       업체 불가면 rejected(+업체가 제안한 시간) → reschedule 손님에게 변경 시간 안내 → 손님이 고르면 다시 requested
alter table public.bookings drop constraint if exists bookings_status_check;
alter table public.bookings add constraint bookings_status_check
  check (status in ('requested','shop_ok','confirmed','rejected','reschedule','visited','settled','cancelled','noshow'));
alter table public.bookings add column if not exists proposed_times jsonb not null default '[]'::jsonb;  -- 업체가 제안한 가능 시간
alter table public.bookings add column if not exists offer_times    jsonb not null default '[]'::jsonb;  -- 손님에게 안내한 변경 시간
alter table public.bookings add column if not exists change_count   int   not null default 0;           -- 시간 변경 횟수

-- 시간 목록 정리 (최대 3개, {date:'YYYY-MM-DD', time:'HH:MM'})
create or replace function public.clean_times(x jsonb) returns jsonb language sql immutable as $$
  select coalesce(jsonb_agg(jsonb_build_object('date', e ->> 'date', 'time', e ->> 'time')), '[]'::jsonb)
  from (select e from jsonb_array_elements(case when jsonb_typeof(x) = 'array' then x else '[]'::jsonb end) e
        where (e ->> 'date') ~ '^\d{4}-\d{2}-\d{2}$' and (e ->> 'time') ~ '^\d{2}:\d{2}$' limit 3) s
$$;

create or replace function public.booking_for_customer(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops;
begin
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  return jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_id', b.shop_id, 'shop_name', b.shop_name,
    'shop', case when s.id is null then null else jsonb_build_object(
       'name', s.data -> 'name', 'address', s.data -> 'address', 'map', s.data -> 'map',
       'img', s.data -> 'img', 'imgPos', s.data -> 'imgPos', 'menu', s.data -> 'menu') end,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'created_at', b.created_at,
    'customer_visit_at', b.customer_visit_at,
    'offer_times', case when b.status = 'reschedule' then b.offer_times else '[]'::jsonb end, 'change_count', b.change_count,
    'reviewed', exists (select 1 from reviews where booking_id = b.id));
end $$;

-- 손님: 방문했어요 / 예약 취소 / 변경 시간 고르기
drop function if exists public.customer_action(text, text);
create or replace function public.customer_action(t text, action text, pick int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; o jsonb;
begin
  perform set_config('app.actor', '손님', true);
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then raise exception '예약을 찾을 수 없어요'; end if;
  if action = 'visited' then
    if b.customer_visit_at is null then
      update bookings set customer_visit_at = now() where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_visited', '{}');
    end if;
  elsif action = 'cancel' then
    if b.status not in ('requested', 'shop_ok', 'confirmed', 'rejected', 'reschedule') then raise exception '이미 처리된 예약이라 취소할 수 없어요. 상담으로 문의해 주세요'; end if;
    update bookings set status = 'cancelled' where id = b.id;
  elsif action = 'kakao' then   -- 손님이 '카톡으로 확정 받기'를 누름 (채널 채팅방이 생겼을 가능성)
    if not exists (select 1 from booking_events e where e.booking_id = b.id and e.action = 'customer_kakao') then
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_kakao', '{}');
    end if;
  elsif action = 'pick' then
    if b.status <> 'reschedule' then raise exception '지금은 시간을 바꿀 수 없어요. 상담으로 문의해 주세요'; end if;
    o := b.offer_times -> pick;
    if o is null then raise exception '고른 시간을 찾을 수 없어요'; end if;
    update bookings set visit_date = (o ->> 'date')::date, visit_time = o ->> 'time', status = 'requested',
      sent_to_shop_at = null, shop_replied_at = null, change_count = change_count + 1,
      offer_times = '[]'::jsonb, proposed_times = '[]'::jsonb
    where id = b.id;
  else
    raise exception '알 수 없는 요청이에요';
  end if;
  return booking_for_customer(t);
end $$;

-- 업체용 예약 화면 (손님 연락처는 보여주지 않아요)
create or replace function public.booking_for_shop(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops;
begin
  select * into b from bookings where shop_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  return jsonb_build_object(
    'code', b.code, 'status', b.status,
    'shop_name', coalesce(s.data -> 'name', to_jsonb(b.shop_name)),
    'menu', (select m from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount, 'shop_replied_at', b.shop_replied_at,
    'proposed_times', b.proposed_times, 'change_count', b.change_count,
    'open', s.data -> 'open', 'close', s.data -> 'close');
end $$;

-- 업체: 가능 / 불가(+가능한 시간 제안) / 방문 완료(+받은 금액) / 노쇼
drop function if exists public.shop_reply(text, text, bigint, text);
create or replace function public.shop_reply(t text, action text, amount bigint default null, memo text default null, times jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  perform set_config('app.actor', '업체', true);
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
    if amount is null or amount < 0 then raise exception 'Please enter the amount'; end if;
    update bookings set status = 'visited', paid_amount = amount, shop_replied_at = now() where id = b.id;
  elsif action = 'noshow' then
    update bookings set status = 'noshow', shop_replied_at = now() where id = b.id and status in ('requested', 'shop_ok', 'confirmed');
  else
    raise exception 'Unknown action';
  end if;
  if coalesce(memo, '') <> '' then
    insert into booking_events (booking_id, action, detail) values (b.id, 'shop_memo', jsonb_build_object('memo', left(memo, 500)));
  end if;
  return booking_for_shop(t);
end $$;

grant execute on function public.booking_for_customer(text), public.customer_action(text, text, int),
  public.booking_for_shop(text), public.shop_reply(text, text, bigint, text, jsonb) to anon, authenticated;

-- ---------------------------------------------------------------
-- 23. 사이트 채팅 + 손님 로그인 (supabase/chat.sql 과 같아요)
-- ---------------------------------------------------------------

-- 0) 안전장치: 관리자 자동 등록은 '이메일·비밀번호' 로그인만 (소셜 로그인 이메일로 관리자가 되는 일 막기)
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', ''));
        prov text := coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', 'email');
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from admins where user_id = auth.uid()) then return true; end if;
  if prov <> 'email' then return false; end if;
  if not exists (select 1 from admins) or exists (select 1 from admin_emails where lower(email) = em) then
    insert into admins (user_id, email) values (auth.uid(), em) on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

-- 1) 예약에 '누가 했는지(로그인한 손님)' 기록
alter table public.bookings add column if not exists user_id uuid references auth.users on delete set null;
create index if not exists bookings_user_idx on public.bookings (user_id);
create or replace function public.bookings_owner() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  -- 사이트 예약 화면(create_booking)으로 들어온 예약만, 그때 로그인한 사람에게 연결 (관리자가 관리자 페이지에서 대신 넣은 예약은 연결 안 함)
  if new.user_id is null and auth.uid() is not null and current_setting('app.actor', true) = '손님' then new.user_id := auth.uid(); end if;
  return new;
end $$;
drop trigger if exists bookings_owner on public.bookings;
create trigger bookings_owner before insert on public.bookings for each row execute function public.bookings_owner();

-- 로그인한 손님의 내 예약 목록
create or replace function public.my_bookings() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('code', code, 'status', status, 'shop_name', shop_name, 'shop_id', shop_id,
    'visit_date', visit_date, 'visit_time', visit_time, 'menu_name', menu_name, 'people', people, 't', customer_token) order by created_at desc), '[]'::jsonb)
  from bookings where auth.uid() is not null and user_id = auth.uid()
$$;

-- 2) 채팅
create table if not exists public.chat_threads (
  id            uuid primary key default gen_random_uuid(),
  token         text not null unique default replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''),
  user_id       uuid references auth.users on delete set null,
  booking_id    uuid references public.bookings on delete set null,
  name          text,
  contact       text,
  lang          text not null default 'ko',
  page          text,
  status        text not null default 'open' check (status in ('open', 'closed')),
  created_at    timestamptz not null default now(),
  last_at       timestamptz not null default now(),
  last_from     text,
  last_body     text,
  guest_seen_at timestamptz,
  admin_seen_at timestamptz
);
create unique index if not exists chat_threads_booking_uq on public.chat_threads (booking_id) where booking_id is not null;
create index if not exists chat_threads_user_idx on public.chat_threads (user_id);
create index if not exists chat_threads_last_idx on public.chat_threads (last_at desc);
create table if not exists public.chat_messages (
  id         bigserial primary key,
  thread_id  uuid not null references public.chat_threads on delete cascade,
  sender     text not null check (sender in ('guest', 'admin')),
  author     text,
  body       text not null check (length(body) between 1 and 2000),
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_thread_idx on public.chat_messages (thread_id, id);
alter table public.chat_threads enable row level security;
alter table public.chat_messages enable row level security;
drop policy if exists admin_all on public.chat_threads;
create policy admin_all on public.chat_threads for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists admin_all on public.chat_messages;
create policy admin_all on public.chat_messages for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 손님이 볼 대화방 찾기: 예약 링크(bt) > 로그인 > 브라우저에 저장된 열쇠(t)
create or replace function public.chat_find(t text, bt text) returns public.chat_threads
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings;
begin
  if coalesce(bt, '') <> '' then
    select * into b from bookings where customer_token = bt;
    if found then select * into th from chat_threads where booking_id = b.id; return th; end if;
  end if;
  if coalesce(t, '') <> '' and length(t) >= 32 then
    select * into th from chat_threads where token = t;
    if found then return th; end if;
  end if;
  if auth.uid() is not null then
    -- 로그인한 손님: 가장 최근 대화 (예약 진행 안내가 쌓인 예약 대화 포함) → 다른 기기에서도 이어서 봐요
    select * into th from chat_threads where user_id = auth.uid() order by last_at desc limit 1;
  end if;
  return th;
end $$;
revoke all on function public.chat_find(text, text) from public, anon, authenticated;

create or replace function public.chat_view(th public.chat_threads, since bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when th.id is null then jsonb_build_object('token', null, 'messages', '[]'::jsonb) else jsonb_build_object(
    'token', th.token, 'name', th.name, 'contact', th.contact, 'booking', (select code from bookings where id = th.booking_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.sender, 'body', m.body, 'at', m.created_at) order by m.id)
                          from chat_messages m where m.thread_id = th.id and m.id > coalesce(since, 0)), '[]'::jsonb),
    'unread', (select count(*) from chat_messages m where m.thread_id = th.id and m.sender = 'admin' and m.created_at > coalesce(th.guest_seen_at, 'epoch'))) end
$$;
revoke all on function public.chat_view(public.chat_threads, bigint) from public, anon, authenticated;

-- 손님: 대화 불러오기 (seen = 창을 열어 보고 있으면 읽음 처리)
create or replace function public.chat_get(t text default null, bt text default null, since bigint default 0, seen boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; v jsonb;
begin
  th := chat_find(t, bt);
  if th.id is null then return jsonb_build_object('token', null, 'messages', '[]'::jsonb, 'unread', 0); end if;
  if auth.uid() is not null and th.user_id is null then update chat_threads set user_id = auth.uid() where id = th.id; end if;
  v := chat_view(th, since);
  if seen then update chat_threads set guest_seen_at = now() where id = th.id; v := v || jsonb_build_object('unread', 0); end if;
  return v;
end $$;

-- 손님: 메시지 보내기 (대화방이 없으면 만들어요)
create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 바로 앞 손님 메시지가 3분 안이고 그사이 관리자 답이 없으면 슬랙은 생략 (도배 방지)
  quiet := exists (select 1 from chat_messages m where m.thread_id = th.id and m.created_at > now() - interval '3 minutes'
                   and m.sender = 'guest' and not exists (select 1 from chat_messages a where a.thread_id = th.id and a.sender = 'admin' and a.id > m.id));
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · ' || coalesce(th.name, '손님') || coalesce(' (' || bcode || ')', '') || E'\n> ' || replace(left(body, 200), E'\n', ' '));
  end if;
  return chat_view(th, 0);
end $$;

-- 관리자: 답장 (보낸 사람 이름 기록)
create or replace function public.chat_reply(thread uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  body := btrim(coalesce(body, ''));
  if length(body) = 0 or length(body) > 2000 then raise exception '메시지를 확인해 주세요'; end if;
  insert into chat_messages (thread_id, sender, author, body) values (thread, 'admin', nick(actor_name()), body);
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(body, 200), admin_seen_at = now() where id = thread;
end $$;

revoke all on function public.chat_get(text, text, bigint, boolean), public.chat_send(text, text, text, text, text, text, text), public.my_bookings() from public;
grant execute on function public.chat_get(text, text, bigint, boolean), public.chat_send(text, text, text, text, text, text, text) to anon, authenticated;
grant execute on function public.my_bookings() to authenticated;

-- 로그인한 상태로 예약확인증을 열면, 아직 주인이 없는 그 예약을 내 예약에 붙여요 (예전 예약 연결용)
create or replace function public.claim_booking(t text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  -- 관리자는 손님 예약확인증을 자주 열어 보니까, 남의 예약을 가져가지 않게 제외
  if auth.uid() is null or coalesce(t, '') = '' or is_admin() then return false; end if;
  update bookings set user_id = auth.uid() where customer_token = t and user_id is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;
revoke all on function public.claim_booking(text) from public, anon;
grant execute on function public.claim_booking(text) to authenticated;
revoke all on function public.chat_reply(uuid, text) from public, anon;
grant execute on function public.chat_reply(uuid, text) to authenticated;

-- 3) 예약 진행 상황을 손님의 사이트 채팅창에 자동으로 남기기
create or replace function public.chat_fmt(b public.bookings) returns text
language sql stable set search_path = public as $$
  select case coalesce(b.lang, 'ko')
    when 'en' then coalesce(to_char(b.visit_date, 'Dy, Mon DD'), '-') || ' ' || coalesce(b.visit_time, '')
    when 'vi' then coalesce(to_char(b.visit_date, 'DD/MM'), '-') || ' ' || coalesce(b.visit_time, '')
    else coalesce(to_char(b.visit_date, 'FMMM/FMDD') || '(' || (array['일','월','화','수','목','금','토'])[extract(dow from b.visit_date)::int + 1] || ')', '-') || ' ' ||
         coalesce(case when b.visit_time ~ '^\d{2}:\d{2}$' then (case when left(b.visit_time, 2)::int < 12 then '오전 ' else '오후 ' end) ||
           (case when left(b.visit_time, 2)::int % 12 = 0 then 12 else left(b.visit_time, 2)::int % 12 end)::text || ':' || right(b.visit_time, 2) end, b.visit_time, '')
  end
$$;

-- 예약 대화방을 찾거나 만들고, 엉클데이 이름으로 메시지를 남겨요
create or replace function public.chat_post_booking(bid uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; th chat_threads;
begin
  select * into b from bookings where id = bid; if not found then return; end if;
  select * into th from chat_threads where booking_id = bid;
  if not found then
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (b.user_id, b.id, left(b.customer_name, 60), left(b.contact, 100), coalesce(b.lang, 'ko'), b.shop_id)
    returning * into th;
  end if;
  insert into chat_messages (thread_id, sender, author, body) values (th.id, 'admin', '엉클데이 (자동 안내)', left(body, 2000));
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(body, 200), status = 'open', admin_seen_at = now() where id = th.id;
end $$;
revoke all on function public.chat_post_booking(uuid, text) from public, anon, authenticated;

create or replace function public.chat_booking_msg(b public.bookings, kind text) returns text
language plpgsql stable set search_path = public as $$
declare l text := coalesce(b.lang, 'ko'); link text := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
        d text := chat_fmt(b); s text := coalesce(b.shop_name, ''); offers text;
begin
  select string_agg(x.n::text || ') ' ||
           chat_fmt(jsonb_populate_record(b, jsonb_build_object('visit_date', x.o ->> 'date', 'visit_time', x.o ->> 'time'))), E'\n' order by x.n)
    into offers from jsonb_array_elements(coalesce(b.offer_times, '[]'::jsonb)) with ordinality as x(o, n);
  if kind = 'new' then return case l
    when 'en' then '📥 We got your booking request (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWe''re checking with the shop now and will confirm shortly. Ask us anything here.'
    when 'vi' then '📥 Đã nhận yêu cầu đặt lịch (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nChúng tôi đang kiểm tra với cơ sở và sẽ sớm xác nhận. Có câu hỏi cứ nhắn tại đây.'
    else '📥 예약 요청을 받았어요 (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n업체에 바로 확인하고 신속하게 확정 안내드릴게요. 궁금한 점은 여기로 편하게 물어보세요.' end;
  elsif kind = 'confirmed' then return case l
    when 'en' then '✅ Your booking is confirmed! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWhen you arrive, show your voucher and tap 📍 Check in.\n' || link
    when 'vi' then '✅ Lịch hẹn đã được xác nhận! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nKhi đến, hãy đưa phiếu và bấm 📍 Check-in.\n' || link
    else '✅ 예약이 확정됐어요! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요.\n' || link end;
  elsif kind = 'reschedule' then return case l
    when 'en' then '🔁 Sorry, the shop can''t take ' || d || E' 🙏\nAvailable times:\n' || coalesce(offers, '-') || E'\nTap the one you want on your voucher, or reply here.\n' || link
    when 'vi' then '🔁 Xin lỗi, cơ sở không nhận được ' || d || E' 🙏\nGiờ có thể nhận:\n' || coalesce(offers, '-') || E'\nBấm chọn giờ trong phiếu hoặc trả lời tại đây.\n' || link
    else '🔁 요청하신 ' || d || E'은 업체 사정으로 어려워요 🙏\n가능한 시간:\n' || coalesce(offers, '-') || E'\n예약확인증에서 원하는 시간을 누르시거나 여기로 답해 주세요.\n' || link end;
  elsif kind = 'moved' then return case l
    when 'en' then '🔁 We got your new time: ' || d || '. We''re checking with the shop again.'
    when 'vi' then '🔁 Đã nhận giờ mới: ' || d || '. Chúng tôi đang kiểm tra lại với cơ sở.'
    else '🔁 ' || d || '(으)로 변경 요청을 받았어요. 업체에 다시 확인할게요.' end;
  elsif kind = 'cancelled' then return case l
    when 'en' then 'Your booking ' || b.code || ' has been cancelled. If you''d like another date, just tell us here.'
    when 'vi' then 'Lịch hẹn ' || b.code || ' đã được hủy. Nếu muốn đặt ngày khác, hãy nhắn cho chúng tôi.'
    else '예약 ' || b.code || '이(가) 취소됐어요. 다른 날짜로 다시 예약하고 싶으시면 여기로 말씀해 주세요.' end;
  end if;
  return null;
end $$;

create or replace function public.bookings_chat() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if tg_op = 'INSERT' then k := 'new';
  elsif new.status is distinct from old.status then
    k := case new.status when 'confirmed' then 'confirmed' when 'reschedule' then 'reschedule' when 'cancelled' then 'cancelled'
           when 'requested' then case when old.status = 'reschedule' then 'moved' end end;
  end if;
  if k is not null then
    begin perform chat_post_booking(new.id, chat_booking_msg(new, k));
    exception when others then null;   -- 채팅이 안 돼도 예약 처리는 절대 막지 않아요
    end;
  end if;
  return null;
end $$;
drop trigger if exists bookings_chat on public.bookings;
create trigger bookings_chat after insert or update of status on public.bookings for each row execute function public.bookings_chat();

-- 관리자: 예약 대화방에 메시지 남기기 (안부 메시지 등)
create or replace function public.chat_booking_reply(bid uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
declare th chat_threads;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform chat_post_booking(bid, body);
  select * into th from chat_threads where booking_id = bid;
  update chat_messages set author = nick(actor_name()) where id = (select max(id) from chat_messages where thread_id = th.id);
end $$;
revoke all on function public.chat_booking_reply(uuid, text) from public, anon;
grant execute on function public.chat_booking_reply(uuid, text) to authenticated;

-- 슬랙: 채팅 알림 종류 추가
update public.slack_cfg set events = array_append(events, 'chat') where id = 1 and not ('chat' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat'];

-- ============================================================
-- 24. 사장님 페이지 (1단계: 예약 받기)
-- 업체 사장님·직원이 www.uncleday.com/owner 에서 전화번호+비밀번호로 로그인해
-- 예약에 답하고(가능·불가+다른 시간·방문 완료·노쇼), 영업시간·휴무·시간 막기를 관리해요.
-- 계정은 관리자 페이지에서 만들어요 (Edge Function: owner-admin).
-- 여러 번 실행해도 괜찮아요.
-- ============================================================

-- 사장님·직원 계정 ↔ 업체
create table if not exists public.shop_members (
  user_id        uuid not null references auth.users on delete cascade,
  shop_id        text not null references public.shops(id) on update cascade on delete cascade,
  role           text not null default 'owner' check (role in ('owner', 'staff')),
  name           text,
  phone          text,
  active         boolean not null default true,
  must_change_pw boolean not null default true,      -- 임시 비밀번호로 처음 들어오면 바꾸게
  last_seen_at   timestamptz,
  created_at     timestamptz not null default now(),
  primary key (user_id, shop_id)
);
create index if not exists shop_members_shop_idx on public.shop_members (shop_id);

-- 요일별 영업시간 · 동시 수용 인원 · 예약 마감
create table if not exists public.shop_hours (
  shop_id     text primary key references public.shops(id) on update cascade on delete cascade,
  week        jsonb not null,                                   -- 월~일 7개: {"open":"10:00","close":"22:00","closed":false}
  capacity    int not null default 4 check (capacity between 1 and 50),
  cutoff_min  int not null default 120 check (cutoff_min between 0 and 2880),
  updated_at  timestamptz not null default now(),
  updated_by  text
);

-- 휴무일 · 막은 시간 (slot 이 비어 있으면 하루 전체)
create table if not exists public.shop_closures (
  id          bigserial primary key,
  shop_id     text not null references public.shops(id) on update cascade on delete cascade,
  day         date not null,
  slot        text check (slot is null or slot ~ '^\d{2}:\d{2}$'),
  created_by  text,
  created_at  timestamptz not null default now()
);
create unique index if not exists shop_closures_uniq on public.shop_closures (shop_id, day, coalesce(slot, ''));

alter table public.shop_members  enable row level security;
alter table public.shop_hours    enable row level security;
alter table public.shop_closures enable row level security;
drop policy if exists "shop_members admin"  on public.shop_members;
drop policy if exists "shop_hours admin"    on public.shop_hours;
drop policy if exists "shop_closures admin" on public.shop_closures;
create policy "shop_members admin"  on public.shop_members  for all to authenticated using (is_admin()) with check (is_admin());
create policy "shop_hours admin"    on public.shop_hours    for all to authenticated using (is_admin()) with check (is_admin());
create policy "shop_closures admin" on public.shop_closures for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.shop_members, public.shop_hours, public.shop_closures to authenticated;
grant usage, select on sequence public.shop_closures_id_seq to authenticated;

-- 사장님 계정(…@owner.uncleday.com)은 절대 관리자가 될 수 없어요
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', ''));
        prov text := coalesce(auth.jwt() -> 'app_metadata' ->> 'provider', 'email');
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from admins where user_id = auth.uid()) then return true; end if;
  if prov <> 'email' or em like '%@owner.uncleday.com' then return false; end if;
  if not exists (select 1 from admins) or exists (select 1 from admin_emails where lower(email) = em) then
    insert into admins (user_id, email) values (auth.uid(), em) on conflict do nothing;
    return true;
  end if;
  return false;
end $$;

-- 로그인한 사람이 이 업체의 (활성) 멤버인지 확인. need_owner = 사장님만 가능한 일
create or replace function public.owner_role(shop text) returns text
language sql stable security definer set search_path = public as $$
  select role from shop_members where user_id = auth.uid() and shop_id = shop and active limit 1
$$;
create or replace function public.owner_check(shop text, need_owner boolean default false) returns text
language plpgsql stable security definer set search_path = public as $$
declare r text := owner_role(shop);
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  if r is null and not is_admin() then raise exception 'No access to this shop'; end if;
  if need_owner and r = 'staff' and not is_admin() then raise exception 'Only the owner can change this'; end if;
  return coalesce(r, 'admin');
end $$;

-- 영업시간: 저장된 게 없으면 업체 정보(open/close/closed 요일)에서 만들어요
create or replace function public.shop_hours_of(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h shop_hours; s shops; o text; c text; cl jsonb; wk jsonb := '[]'::jsonb; i int;
begin
  select * into h from shop_hours where shop_id = shop;
  if found then return jsonb_build_object('week', h.week, 'capacity', h.capacity, 'cutoff_min', h.cutoff_min, 'managed', true); end if;
  select * into s from shops where id = shop;
  o := coalesce(nullif(s.data ->> 'open', ''), '10:00'); c := coalesce(nullif(s.data ->> 'close', ''), '22:00');
  cl := coalesce(s.data -> 'closed', '[]'::jsonb);   -- 0=일 … 6=토
  for i in 0..6 loop   -- 월(0)~일(6)
    wk := wk || jsonb_build_object('open', o, 'close', c, 'closed', cl @> to_jsonb((i + 1) % 7));
  end loop;
  return jsonb_build_object('week', wk, 'capacity', 4, 'cutoff_min', 120, 'managed', false);
end $$;

-- 시간 칸(30분)별 예약 인원: {"2026-11-12|15:00": 2, …}
create or replace function public.shop_booked(shop text, d1 date, d2 date) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_object_agg(k, n), '{}'::jsonb) from (
    select to_char(b.visit_date, 'YYYY-MM-DD') || '|' || to_char(s, 'HH24:MI') k, sum(b.people)::int n
    from bookings b,
         generate_series(b.visit_date + b.visit_time::time,
                         b.visit_date + b.visit_time::time + make_interval(mins => greatest(coalesce(b.menu_min, 60), 30) - 1),
                         interval '30 minutes') s
    where b.shop_id = shop and b.visit_date between d1 and d2
      and b.visit_time ~ '^\d{1,2}:\d{2}$'
      and b.status in ('requested', 'shop_ok', 'confirmed', 'reschedule')
    group by 1) x
$$;

-- 손님 예약 달력용 (로그인 필요 없음): 영업시간 + 휴무·막은 시간 + 칸별 남은 자리
create or replace function public.shop_availability(shop text, d1 date, d2 date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare h jsonb := shop_hours_of(shop); cap int; bk jsonb; lf jsonb := '{}'::jsonb; k text; v jsonb;
begin
  if d2 - d1 > 120 then d2 := d1 + 120; end if;
  cap := (h ->> 'capacity')::int;
  bk := shop_booked(shop, d1, d2);
  for k, v in select * from jsonb_each(bk) loop lf := lf || jsonb_build_object(k, greatest(cap - v::int, 0)); end loop;
  return jsonb_build_object(
    'week', h -> 'week', 'capacity', cap, 'cutoff_min', h -> 'cutoff_min', 'managed', h -> 'managed',
    'closures', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'slot', slot)) from shop_closures where shop_id = shop and day between d1 and d2), '[]'::jsonb),
    'left', lf);
end $$;

-- 내 정보 + 내 업체 목록 (로그인할 때마다 불러요)
create or replace function public.owner_me() returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then return null; end if;
  update shop_members set last_seen_at = now() where user_id = auth.uid();
  return (select jsonb_build_object(
      'name', max(m.name), 'phone', max(m.phone), 'must_change_pw', bool_or(m.must_change_pw),
      'shops', jsonb_agg(jsonb_build_object('id', s.id, 'name', s.data -> 'name', 'area', s.data -> 'area', 'role', m.role) order by s.sort))
    from shop_members m join shops s on s.id = m.shop_id
    where m.user_id = auth.uid() and m.active
    having count(*) > 0);
end $$;

create or replace function public.owner_pw_changed() returns void
language sql security definer set search_path = public as $$
  update shop_members set must_change_pw = false where user_id = auth.uid()
$$;

-- 사장님이 보는 예약 한 건 (손님 연락처·확인증 열쇠는 빼요)
create or replace function public.owner_row(b bookings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id, 'code', b.code, 'status', b.status, 'menu_name', b.menu_name, 'menu_min', b.menu_min,
    'menu', (select m from shops s, jsonb_array_elements(s.data -> 'menu') m where s.id = b.shop_id and m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'people', b.people, 'list_price', b.list_price, 'visit_date', b.visit_date, 'visit_time', b.visit_time,
    'customer_name', b.customer_name, 'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount,
    'proposed_times', b.proposed_times, 'offer_times', b.offer_times, 'created_at', b.created_at,
    'sent_to_shop_at', b.sent_to_shop_at, 'shop_replied_at', b.shop_replied_at)
$$;

-- 예약 목록: 답할 예약은 날짜와 상관없이 전부 + 지난 30일 ~ 앞으로 120일
create or replace function public.owner_bookings(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return coalesce((select jsonb_agg(owner_row(b) order by b.visit_date, b.visit_time) from bookings b
    where b.shop_id = shop and (b.status = 'requested' or b.visit_date between current_date - 30 and current_date + 120)), '[]'::jsonb);
end $$;

-- 예약에 답하기: 업체 링크(shop_reply)와 같은 규칙을 그대로 써요
create or replace function public.owner_reply(bid uuid, action text, amount bigint default null, memo text default null, times jsonb default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = bid;
  if not found then raise exception 'Booking not found'; end if;
  perform owner_check(b.shop_id);
  perform shop_reply(b.shop_token, action, amount, memo, times);
  insert into booking_events (booking_id, action, detail)
    values (b.id, 'owner_page', jsonb_build_object('action', action, 'by', coalesce((select name from shop_members where user_id = auth.uid() and shop_id = b.shop_id), 'owner')));
  select * into b from bookings where id = bid;
  return owner_row(b);
end $$;

-- 일정 화면: 영업시간 + 휴무·막은 시간 + 칸별 예약 인원
create or replace function public.owner_schedule(shop text, d1 date, d2 date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  if d2 - d1 > 62 then d2 := d1 + 62; end if;
  return shop_hours_of(shop) || jsonb_build_object(
    'closures', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'slot', slot)) from shop_closures where shop_id = shop and day between d1 and d2), '[]'::jsonb),
    'booked', shop_booked(shop, d1, d2));
end $$;

-- 영업시간·수용 인원·마감 저장 (사장님만)
create or replace function public.owner_hours_save(shop text, week jsonb, capacity int, cutoff_min int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d jsonb;
begin
  perform owner_check(shop, true);
  if jsonb_typeof(week) <> 'array' or jsonb_array_length(week) <> 7 then raise exception 'Need 7 days'; end if;
  for d in select * from jsonb_array_elements(week) loop
    if not coalesce((d ->> 'closed')::boolean, false) and not ((d ->> 'open') ~ '^\d{2}:\d{2}$' and (d ->> 'close') ~ '^\d{2}:\d{2}$' and d ->> 'open' < d ->> 'close') then
      raise exception 'Please check the opening hours'; end if;
  end loop;
  insert into shop_hours (shop_id, week, capacity, cutoff_min, updated_at, updated_by)
  values (shop, week, capacity, cutoff_min, now(), 'owner:' || auth.uid())
  on conflict (shop_id) do update set week = excluded.week, capacity = excluded.capacity, cutoff_min = excluded.cutoff_min, updated_at = now(), updated_by = excluded.updated_by;
  return shop_hours_of(shop);
end $$;

-- 휴무일·시간 막기 켜기/끄기 (직원도 가능)
create or replace function public.owner_closure(shop text, day date, slot text, closed boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  if closed then
    insert into shop_closures (shop_id, day, slot, created_by) values (shop, day, nullif(slot, ''), 'owner:' || auth.uid())
    on conflict do nothing;
  else
    delete from shop_closures c where c.shop_id = shop and c.day = owner_closure.day and coalesce(c.slot, '') = coalesce(nullif(owner_closure.slot, ''), '');
  end if;
end $$;

revoke all on function public.owner_role(text), public.owner_check(text, boolean), public.shop_booked(text, date, date), public.owner_row(bookings) from public, anon;
grant execute on function public.shop_hours_of(text), public.shop_availability(text, date, date) to anon, authenticated;
grant execute on function public.owner_me(), public.owner_pw_changed(), public.owner_bookings(text),
  public.owner_reply(uuid, text, bigint, text, jsonb), public.owner_schedule(text, date, date),
  public.owner_hours_save(text, jsonb, int, int), public.owner_closure(text, date, text, boolean) to authenticated;

-- 정산 보기 (사장님만): 최근 6개월 월별 방문·결제·수수료 + 엉클데이가 보낸 정산서 + 고른 달의 예약별 내역
create or replace function public.owner_settle(shop text, mon text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m text := coalesce(nullif(mon, ''), to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM'));
begin
  perform owner_check(shop, true);
  if m !~ '^\d{4}-\d{2}$' then raise exception 'Bad month'; end if;
  return jsonb_build_object(
    'month', m,
    'months', coalesce((select jsonb_agg(x order by x ->> 'month' desc) from (
        select jsonb_build_object('month', to_char(visit_date, 'YYYY-MM'), 'visits', count(*), 'paid', coalesce(sum(paid_amount), 0), 'commission', coalesce(sum(commission), 0)) x
        from bookings where shop_id = shop and status in ('visited', 'settled') and visit_date >= (date_trunc('month', now()) - interval '5 months')::date
        group by to_char(visit_date, 'YYYY-MM')) y), '[]'::jsonb),
    'statements', coalesce((select jsonb_agg(jsonb_build_object('month', s.month, 'count', s.booking_count, 'paid', s.total_paid, 'commission', s.total_commission,
        'status', s.status, 'billed_at', s.billed_at, 'paid_at', s.paid_at) order by s.month desc)
        from settlements s where s.shop_id = shop and s.status <> 'void'), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('code', b.code, 'date', b.visit_date, 'time', b.visit_time, 'name', b.customer_name, 'people', b.people,
        'menu_name', b.menu_name, 'paid', b.paid_amount, 'commission', b.commission, 'settled', b.status = 'settled') order by b.visit_date, b.visit_time)
        from bookings b where b.shop_id = shop and b.status in ('visited', 'settled') and to_char(b.visit_date, 'YYYY-MM') = m), '[]'::jsonb));
end $$;
grant execute on function public.owner_settle(text, text) to authenticated;

-- ============================================================
-- 25. 엉클데이 유니버스 1단계: 시술 현황판 데이터
-- 층·방·베드·장비, 직원(테라피스트·리셉션), 근무표·요청, 출퇴근,
-- 오늘 손님(워크인·엉클데이), 시술 기록, 테라피스트 후기.
-- 사장님 페이지(현황판 탭)는 아래 함수로만 읽고 써요. 표는 관리자만 직접 볼 수 있어요.
-- owner.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

-- 베트남 시간 기준 오늘 · 지금(분)
create or replace function public.vn_today() returns date
language sql stable as $$ select (now() at time zone 'Asia/Ho_Chi_Minh')::date $$;
create or replace function public.vn_min_now() returns int
language sql stable as $$ select extract(hour from now() at time zone 'Asia/Ho_Chi_Minh')::int * 60 + extract(minute from now() at time zone 'Asia/Ho_Chi_Minh')::int $$;

-- 매장 배치: 업종 · 층(방 · 베드 수 · 장비) · 현황판 코스 · 근무 시간 종류 · 최소 인원 · 꾸미기 물건
create table if not exists public.shop_layout (
  shop_id    text primary key references public.shops(id) on update cascade on delete cascade,
  kind       text not null default 'massage' check (kind in ('massage', 'skin')),
  floors     jsonb not null default '[]'::jsonb,     -- [{rooms:[{n:"201",type:"bed",count:1,eq:["rf"]}]}]  (2층부터)
  courses    jsonb not null default '[]'::jsonb,     -- [{id,ko,vi,min,price,type:"bed|chair|any",eq:""}]
  shifts     jsonb not null default '{"A":[600,1140],"B":[780,1320],"F":[600,1320]}'::jsonb,
  min_am     int not null default 2 check (min_am between 0 and 20),
  min_pm     int not null default 2 check (min_pm between 0 and 20),
  items      jsonb not null default '[]'::jsonb,     -- 소파 · 화분 · 장식 위치 (6단계)
  updated_at timestamptz not null default now(),
  updated_by text
);

-- 사람 (여러 업체를 옮겨 다녀도 같은 사람). 경력 프로필 · 구직은 본인이 동의해야만 써요.
create table if not exists public.staff_people (
  id             uuid primary key default gen_random_uuid(),
  name           text not null,
  phone          text unique,                       -- 숫자만 (84…)
  career_consent boolean not null default false,
  consent_at     timestamptz,
  open_to_work   boolean not null default false,
  created_at     timestamptz not null default now()
);

-- 업체 직원
create table if not exists public.shop_staff (
  id         uuid primary key default gen_random_uuid(),
  shop_id    text not null references public.shops(id) on update cascade on delete cascade,
  person_id  uuid references public.staff_people(id) on delete set null,
  user_id    uuid references auth.users on delete set null,     -- 직원 로그인 (4단계)
  name       text not null,
  role       text not null default 'tp' check (role in ('tp', 'rcp')),   -- 테라피스트 · 리셉션
  years      int not null default 0 check (years between 0 and 60),
  phone      text,
  look       jsonb not null default '{}'::jsonb,                 -- 도트 캐릭터 (머리 · 상의 · 하의)
  def_code   text not null default 'A' check (def_code in ('A', 'B', 'F')),  -- 평소 근무: 오전 · 오후 · 종일
  off_day    int not null default -1 check (off_day between -1 and 6),       -- 정기 휴무 0=일 … 6=토, -1 없음
  sort       int not null default 0,
  active     boolean not null default true,
  joined_at  date not null default current_date,
  left_at    date,
  created_at timestamptz not null default now()
);
create index if not exists shop_staff_shop_idx on public.shop_staff (shop_id, active);

-- 날짜별 근무 (없으면 평소 근무 · 정기 휴무를 따라요)
create table if not exists public.staff_shifts (
  staff_id   uuid not null references public.shop_staff(id) on delete cascade,
  day        date not null,
  shop_id    text not null references public.shops(id) on update cascade on delete cascade,
  code       text not null check (code in ('A', 'B', 'F', 'O')),
  updated_by text,
  updated_at timestamptz not null default now(),
  primary key (staff_id, day)
);
create index if not exists staff_shifts_shop_idx on public.staff_shifts (shop_id, day);

-- 직원 요청 (휴무 · 근무 변경 · 동료 교대)
create table if not exists public.staff_requests (
  id          bigserial primary key,
  shop_id     text not null references public.shops(id) on update cascade on delete cascade,
  staff_id    uuid not null references public.shop_staff(id) on delete cascade,
  day         date not null,
  type        text not null check (type in ('off', 'shift', 'swap')),
  must        boolean not null default false,
  want        text check (want in ('A', 'B', 'F')),
  mate_id     uuid references public.shop_staff(id) on delete cascade,
  reason      text,
  status      text not null default 'pending' check (status in ('peer', 'pending', 'ok', 'no', 'cancelled')),
  created_at  timestamptz not null default now(),
  decided_at  timestamptz,
  decided_by  text
);
create index if not exists staff_requests_shop_idx on public.staff_requests (shop_id, status);

-- 출퇴근
create table if not exists public.staff_attendance (
  staff_id  uuid not null references public.shop_staff(id) on delete cascade,
  day       date not null,
  shop_id   text not null references public.shops(id) on update cascade on delete cascade,
  in_at     timestamptz,
  out_at    timestamptz,
  late_min  int not null default 0,
  primary key (staff_id, day)
);

-- 오늘 손님 (워크인 · 엉클데이 예약)
create table if not exists public.board_guests (
  id         uuid primary key default gen_random_uuid(),
  shop_id    text not null references public.shops(id) on update cascade on delete cascade,
  day        date not null,
  name       text not null,
  course     jsonb not null,                        -- {id,ko,vi,min,price,type,eq}
  people     int not null default 1 check (people between 1 and 30),
  booking_id uuid unique references public.bookings(id) on delete set null,
  source     text not null default 'walkin' check (source in ('walkin', 'ud')),
  status     text not null default 'waiting' check (status in ('waiting', 'in_session', 'done', 'left')),
  created_at timestamptz not null default now()
);
create index if not exists board_guests_shop_idx on public.board_guests (shop_id, day);

-- 시술 기록 (누가 · 어느 베드에서 · 무엇을 · 얼마)
create table if not exists public.board_sessions (
  id          uuid primary key default gen_random_uuid(),
  shop_id     text not null references public.shops(id) on update cascade on delete cascade,
  day         date not null,
  guest_id    uuid references public.board_guests(id) on delete set null,
  booking_id  uuid references public.bookings(id) on delete set null,
  staff_id    uuid references public.shop_staff(id) on delete set null,
  staff_name  text,
  station     text not null,                        -- "201-2" = 201호 2번 베드
  course_name text,
  minutes     int not null check (minutes between 5 and 600),
  price       bigint not null default 0,
  paid        bigint,
  status      text not null default 'working' check (status in ('working', 'done', 'cancelled')),
  started_at  timestamptz not null default now(),
  ends_at     timestamptz not null,
  done_at     timestamptz,
  created_by  text
);
create index if not exists board_sessions_shop_idx on public.board_sessions (shop_id, day);
create index if not exists board_sessions_staff_idx on public.board_sessions (staff_id, day);
create index if not exists board_sessions_booking_idx on public.board_sessions (booking_id);

-- 테라피스트 후기 (엉클데이 예약 1건에 1개, 3단계에서 손님이 남겨요)
create table if not exists public.staff_reviews (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid unique references public.bookings(id) on delete set null,
  session_id     uuid references public.board_sessions(id) on delete set null,
  shop_id        text not null references public.shops(id) on update cascade on delete cascade,
  staff_id       uuid references public.shop_staff(id) on delete set null,
  stars          int not null check (stars between 1 and 5),
  tags           int[] not null default '{}',
  body           text,
  customer_label text,
  user_id        uuid,
  hidden         boolean not null default false,
  created_at     timestamptz not null default now()
);
create index if not exists staff_reviews_staff_idx on public.staff_reviews (staff_id);

-- 표는 관리자만 직접 (사장님 · 직원은 아래 함수로만)
do $$ declare t text; begin
  foreach t in array array['shop_layout','staff_people','shop_staff','staff_shifts','staff_requests','staff_attendance','board_guests','board_sessions','staff_reviews'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "%s admin" on public.%I', t, t);
    execute format('create policy "%s admin" on public.%I for all to authenticated using (is_admin()) with check (is_admin())', t, t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on sequence public.staff_requests_id_seq to authenticated;

-- ---------- 도우미 ----------
-- 그날 근무 코드: 날짜별 근무 > 정기 휴무 > 평소 근무
create or replace function public.staff_code(st shop_staff, d date) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select code from staff_shifts where staff_id = st.id and day = d),
                  case when st.off_day = extract(dow from d)::int then 'O' else st.def_code end)
$$;

-- 처음 열면 업체 메뉴로 코스를, 방 3개로 배치를 만들어 둬요
create or replace function public.layout_ensure(shop text) returns shop_layout
language plpgsql security definer set search_path = public as $$
declare l shop_layout;
begin
  select * into l from shop_layout where shop_id = shop;
  if found then return l; end if;
  insert into shop_layout (shop_id, floors, courses)
  values (shop,
    '[{"rooms":[{"n":"201","type":"bed","count":1,"eq":[]},{"n":"202","type":"bed","count":1,"eq":[]},{"n":"203","type":"bed","count":2,"eq":[]}]}]'::jsonb,
    coalesce((select jsonb_agg(jsonb_build_object('id', 'm' || o, 'ko', m -> 'name' ->> 'ko', 'vi', coalesce(m -> 'name' ->> 'vi', m -> 'name' ->> 'ko'),
        'min', coalesce((m ->> 'min')::int, 60), 'price', coalesce((m ->> 'price')::bigint, 0), 'type', 'any', 'eq', '') order by o)
      from shops s, jsonb_array_elements(s.data -> 'menu') with ordinality as x(m, o) where s.id = shop), '[]'::jsonb))
  on conflict (shop_id) do nothing;
  select * into l from shop_layout where shop_id = shop;
  return l;
end $$;

-- 배치 안의 베드 · 체어 id 목록 ("201-1" …)
create or replace function public.layout_stations(l shop_layout) returns text[]
language sql immutable as $$
  select coalesce(array_agg((r ->> 'n') || '-' || i), '{}')
  from jsonb_array_elements(l.floors) f, jsonb_array_elements(f -> 'rooms') r, generate_series(1, greatest(1, coalesce((r ->> 'count')::int, 1))) i
$$;

create or replace function public.actor_name(shop text) returns text
language sql stable security definer set search_path = public as $$
  select coalesce((select name from shop_members where user_id = auth.uid() and shop_id = shop limit 1), case when is_admin() then 'admin' else 'owner' end)
$$;

-- ---------- 현황판 한 번에 읽기 ----------
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'code', staff_code(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min,
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join staff_attendance a on a.staff_id = st.id and a.day = d
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.day = d and g.status in ('waiting', 'in_session')), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and x.day = d and x.status <> 'cancelled'), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

-- ---------- 매장 설정 (사장님만) ----------
create or replace function public.board_layout_save(shop text, cfg jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform owner_check(shop, true);
  perform layout_ensure(shop);
  if jsonb_typeof(cfg -> 'floors') <> 'array' or jsonb_array_length(cfg -> 'floors') not between 1 and 6 then raise exception 'Floors: 1 to 6'; end if;
  select count(*) into n from jsonb_array_elements(cfg -> 'floors') f, jsonb_array_elements(f -> 'rooms') r;
  if n < 1 or n > 40 then raise exception 'Rooms: 1 to 40'; end if;
  update shop_layout set
    kind = coalesce(cfg ->> 'kind', kind),
    floors = cfg -> 'floors',
    courses = coalesce(cfg -> 'courses', courses),
    shifts = coalesce(cfg -> 'shifts', shifts),
    min_am = coalesce((cfg ->> 'min_am')::int, min_am),
    min_pm = coalesce((cfg ->> 'min_pm')::int, min_pm),
    updated_at = now(), updated_by = actor_name(shop)
  where shop_id = shop;
  return board_get(shop);
end $$;

-- 꾸미기 물건 위치 (멤버 누구나)
create or replace function public.board_items_save(shop text, items jsonb) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  if jsonb_typeof(items) <> 'array' or jsonb_array_length(items) > 80 then raise exception 'Too many items'; end if;
  perform layout_ensure(shop);
  update shop_layout set items = board_items_save.items, updated_at = now() where shop_id = shop;
end $$;

-- 직원 추가 · 수정 (사장님만). 전화번호가 있으면 같은 사람으로 이어 줘요.
create or replace function public.staff_upsert(shop text, s jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid uuid := nullif(s ->> 'id', '')::uuid; ph text := nullif(regexp_replace(coalesce(s ->> 'phone', ''), '\D', '', 'g'), ''); pid uuid; nm text := btrim(coalesce(s ->> 'name', ''));
begin
  perform owner_check(shop, true);
  if nm = '' then raise exception 'Please enter a name'; end if;
  if ph is not null then
    if left(ph, 1) = '0' then ph := '84' || substr(ph, 2); end if;
    insert into staff_people (name, phone) values (nm, ph) on conflict (phone) do update set name = staff_people.name returning id into pid;
  end if;
  if sid is null then
    insert into shop_staff (shop_id, person_id, name, role, years, phone, look, def_code, off_day, sort)
    values (shop, pid, nm, coalesce(s ->> 'role', 'tp'), coalesce((s ->> 'years')::int, 0), ph, coalesce(s -> 'look', '{}'::jsonb),
            coalesce(s ->> 'def_code', 'A'), coalesce((s ->> 'off_day')::int, -1),
            coalesce((s ->> 'sort')::int, (select coalesce(max(sort), 0) + 1 from shop_staff where shop_id = shop)))
    returning id into sid;
  else
    update shop_staff set name = nm, role = coalesce(s ->> 'role', role), years = coalesce((s ->> 'years')::int, years),
      phone = coalesce(ph, phone), person_id = coalesce(pid, person_id), look = coalesce(s -> 'look', look),
      def_code = coalesce(s ->> 'def_code', def_code), off_day = coalesce((s ->> 'off_day')::int, off_day), sort = coalesce((s ->> 'sort')::int, sort)
    where id = sid and shop_id = shop;
    if not found then raise exception 'Staff not found'; end if;
  end if;
  return board_get(shop);
end $$;

-- 퇴사 처리 (기록은 남겨요)
create or replace function public.staff_remove(shop text, sid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  update shop_staff set active = false, left_at = vn_today() where id = sid and shop_id = shop;
  update shop_members set active = false where shop_id = shop and user_id = (select user_id from shop_staff where id = sid);
  return board_get(shop);
end $$;

-- ---------- 손님 ----------
create or replace function public.guest_add(shop text, nm text, course jsonb, people int default 1) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  if coalesce(btrim(nm), '') = '' then raise exception 'Please enter a name'; end if;
  if course is null or coalesce((course ->> 'min')::int, 0) < 5 then raise exception 'Please choose a course'; end if;
  insert into board_guests (shop_id, day, name, course, people) values (shop, vn_today(), left(btrim(nm), 40), course, greatest(1, coalesce(people, 1)));
  return board_get(shop);
end $$;

-- 엉클데이 예약 손님 도착
create or replace function public.guest_checkin(shop text, bid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  perform owner_check(shop);
  select * into b from bookings where id = bid and shop_id = shop;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('shop_ok', 'confirmed') then raise exception 'This booking is not confirmed'; end if;
  insert into board_guests (shop_id, day, name, course, people, booking_id, source)
  values (shop, vn_today(), coalesce(b.customer_name, b.code), jsonb_build_object('ko', b.menu_name, 'vi', b.menu_name, 'min', coalesce(b.menu_min, 60), 'price', coalesce(b.list_price, 0), 'type', 'any', 'eq', ''),
          b.people, b.id, 'ud')
  on conflict (booking_id) do nothing;
  return board_get(shop);
end $$;

create or replace function public.guest_leave(shop text, gid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  update board_guests set status = 'left' where id = gid and shop_id = shop and status = 'waiting';
  return board_get(shop);
end $$;

-- ---------- 시술 ----------
drop function if exists public.session_start(text, uuid, uuid, text);
create or replace function public.session_start(shop text, gid uuid, sid uuid, stn text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g board_guests; st shop_staff; l shop_layout; m int; d date := vn_today();
begin
  perform owner_check(shop);
  select * into g from board_guests where id = gid and shop_id = shop for update;
  if not found or g.status <> 'waiting' then raise exception 'This guest is not waiting'; end if;
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found or st.role <> 'tp' then raise exception 'Choose a therapist'; end if;
  if exists (select 1 from board_sessions where staff_id = sid and status = 'working') then raise exception 'This therapist is busy'; end if;
  l := layout_ensure(shop);
  if not (stn = any(layout_stations(l))) then raise exception 'Unknown bed'; end if;
  if exists (select 1 from board_sessions x where x.shop_id = shop and x.station = stn and x.status = 'working') then raise exception 'This bed is in use'; end if;
  m := greatest(5, coalesce((g.course ->> 'min')::int, 60));
  insert into board_sessions (shop_id, day, guest_id, booking_id, staff_id, staff_name, station, course_name, minutes, price, ends_at, created_by)
  values (shop, d, g.id, g.booking_id, st.id, st.name, stn, coalesce(g.course ->> 'ko', g.course ->> 'vi'), m,
          case when g.source = 'ud' then coalesce((g.course ->> 'price')::bigint, 0) else coalesce((g.course ->> 'price')::bigint, 0) * g.people end,
          now() + make_interval(mins => m), actor_name(shop));
  update board_guests set status = 'in_session' where id = g.id;
  return board_get(shop);
end $$;

-- 시술 끝: 받은 금액 기록. 엉클데이 예약이면 방문 완료 + 금액이 예약에 자동으로 들어가요.
create or replace function public.session_finish(shop text, xid uuid, paid bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x board_sessions; amt bigint;
begin
  perform owner_check(shop);
  select * into x from board_sessions where id = xid and shop_id = shop for update;
  if not found or x.status <> 'working' then raise exception 'Session not found'; end if;
  amt := coalesce(paid, x.price);
  if amt < 0 then raise exception 'Please enter the amount'; end if;
  update board_sessions set status = 'done', paid = amt, done_at = now() where id = x.id;
  update board_guests set status = 'done' where id = x.guest_id
    and not exists (select 1 from board_sessions y where y.guest_id = x.guest_id and y.status = 'working' and y.id <> x.id);
  if x.booking_id is not null and exists (select 1 from bookings where id = x.booking_id and status in ('shop_ok', 'confirmed', 'requested')) then
    perform owner_reply(x.booking_id, 'visited', amt, null, null);
  end if;
  return board_get(shop);
end $$;

create or replace function public.session_extend(shop text, xid uuid, mins int) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  update board_sessions set ends_at = ends_at + make_interval(mins => least(120, greatest(5, mins))), minutes = minutes + least(120, greatest(5, mins))
    where id = xid and shop_id = shop and status = 'working';
  return board_get(shop);
end $$;

create or replace function public.session_cancel(shop text, xid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x board_sessions;
begin
  perform owner_check(shop);
  update board_sessions set status = 'cancelled', done_at = now() where id = xid and shop_id = shop and status = 'working' returning * into x;
  if found then update board_guests set status = 'waiting' where id = x.guest_id and status = 'in_session'; end if;
  return board_get(shop);
end $$;

-- ---------- 출퇴근 · 휴무 ----------
create or replace function public.staff_attend(shop text, sid uuid, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st shop_staff; d date := vn_today(); l shop_layout; code text; startm int;
begin
  perform owner_check(shop);
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found then raise exception 'Staff not found'; end if;
  if action = 'in' then
    l := layout_ensure(shop); code := staff_code(st, d);
    startm := case when code = 'O' then null else coalesce((l.shifts -> code ->> 0)::int, 600) end;
    insert into staff_attendance (staff_id, day, shop_id, in_at, late_min)
    values (sid, d, shop, now(), greatest(0, vn_min_now() - coalesce(startm, vn_min_now())))
    on conflict (staff_id, day) do update set in_at = coalesce(staff_attendance.in_at, excluded.in_at), out_at = null;
  elsif action = 'out' then
    if exists (select 1 from board_sessions where staff_id = sid and status = 'working') then raise exception 'Still in a session'; end if;
    update staff_attendance set out_at = now() where staff_id = sid and day = d;
  else raise exception 'Unknown action';
  end if;
  return board_get(shop);
end $$;

-- 근무 코드 바꾸기 (사장님). code = A · B · F · O, null = 평소대로
create or replace function public.shift_set(shop text, sid uuid, d date, code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  if not exists (select 1 from shop_staff where id = sid and shop_id = shop) then raise exception 'Staff not found'; end if;
  if code is null then delete from staff_shifts where staff_id = sid and day = d;
  else
    insert into staff_shifts (staff_id, day, shop_id, code, updated_by) values (sid, d, shop, code, actor_name(shop))
    on conflict (staff_id, day) do update set code = excluded.code, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- 근무표 (d1부터 7일) + 요청
create or replace function public.shifts_get(shop text, d1 date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return jsonb_build_object(
    'from', d1,
    'layout', (select jsonb_build_object('shifts', shifts, 'min_am', min_am, 'min_pm', min_pm) from shop_layout where shop_id = shop),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'role', st.role, 'look', st.look,
        'codes', (select jsonb_agg(staff_code(st, d1 + i) order by i) from generate_series(0, 6) i)) order by st.sort, st.created_at)
      from shop_staff st where st.shop_id = shop and st.active), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'staff_id', q.staff_id, 'name', s1.name, 'day', q.day, 'type', q.type, 'must', q.must,
        'want', q.want, 'mate_id', q.mate_id, 'mate', s2.name, 'reason', q.reason, 'status', q.status, 'created_at', q.created_at) order by q.created_at desc)
      from staff_requests q join shop_staff s1 on s1.id = q.staff_id left join shop_staff s2 on s2.id = q.mate_id
      where q.shop_id = shop and (q.status in ('peer', 'pending') or q.created_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

-- 요청 승인 · 거절 (사장님)
create or replace function public.req_decide(shop text, rid bigint, ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q staff_requests; a shop_staff; b shop_staff; ca text; cb text;
begin
  perform owner_check(shop, true);
  select * into q from staff_requests where id = rid and shop_id = shop for update;
  if not found or q.status <> 'pending' then raise exception 'Request not found'; end if;
  update staff_requests set status = case when ok then 'ok' else 'no' end, decided_at = now(), decided_by = actor_name(shop) where id = rid;
  if ok then
    select * into a from shop_staff where id = q.staff_id;
    if q.type = 'off' then perform shift_set(shop, q.staff_id, q.day, 'O');
    elsif q.type = 'shift' then perform shift_set(shop, q.staff_id, q.day, q.want);
    else
      select * into b from shop_staff where id = q.mate_id;
      ca := staff_code(a, q.day); cb := staff_code(b, q.day);
      perform shift_set(shop, a.id, q.day, cb); perform shift_set(shop, b.id, q.day, ca);
    end if;
  end if;
  return shifts_get(shop, q.day - ((extract(isodow from q.day)::int) - 1));
end $$;

grant execute on function public.board_get(text), public.board_layout_save(text, jsonb), public.board_items_save(text, jsonb),
  public.staff_upsert(text, jsonb), public.staff_remove(text, uuid), public.guest_add(text, text, jsonb, int), public.guest_checkin(text, uuid),
  public.guest_leave(text, uuid), public.session_start(text, uuid, uuid, text), public.session_finish(text, uuid, bigint),
  public.session_extend(text, uuid, int), public.session_cancel(text, uuid), public.staff_attend(text, uuid, text),
  public.shift_set(text, uuid, date, text), public.shifts_get(text, date), public.req_decide(text, bigint, boolean) to authenticated;

-- ============================================================
-- 26. 엉클데이 유니버스: 영업 시작 · 마감 (출퇴근과 따로)
-- 영업은 사장님 페이지 '영업시간' 설정대로 시간이 되면 자동으로 시작 · 종료돼요.
-- 그 전에 일찍 열거나(지금 영업 시작), 일찍 닫거나(영업 마감), 늦게까지 연장할 수 있어요.
-- 직원 출근 · 퇴근은 이것과 상관없이 직원마다 따로 기록해요.
-- universe.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.shop_days (
  shop_id    text not null references public.shops(id) on update cascade on delete cascade,
  day        date not null,
  opened_at  timestamptz,
  closed_at  timestamptz,
  opened_by  text,
  closed_by  text,
  primary key (shop_id, day)
);
alter table public.shop_days enable row level security;
drop policy if exists "shop_days admin" on public.shop_days;
create policy "shop_days admin" on public.shop_days for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.shop_days to authenticated;

-- 오늘 영업 상태
--  before(오픈 전) · open_auto(영업시간 안) · open_manual(직접 시작) · after(영업 종료) · closed_manual(직접 마감) · dayoff(휴무일)
create or replace function public.shop_state(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := vn_today(); nowm int := vn_min_now(); h jsonb; w jsonb; o int; c int; sd shop_days; st text; off boolean;
begin
  h := shop_hours_of(shop);
  w := h -> 'week' -> (extract(isodow from d)::int - 1);
  off := coalesce((w ->> 'closed')::boolean, false) or exists (select 1 from shop_closures where shop_id = shop and day = d and slot is null);
  o := coalesce(split_part(w ->> 'open', ':', 1)::int * 60 + split_part(w ->> 'open', ':', 2)::int, 600);
  c := coalesce(split_part(w ->> 'close', ':', 1)::int * 60 + split_part(w ->> 'close', ':', 2)::int, 1320);
  if c <= o then c := c + 1440; end if;
  select * into sd from shop_days where shop_id = shop and day = d;
  if found and sd.closed_at is not null and (sd.opened_at is null or sd.closed_at >= sd.opened_at) then st := 'closed_manual';
  elsif found and sd.opened_at is not null then
    -- 영업시간 전에 일찍 열었으면 마감 시간에 자동 종료, 마감 뒤에 연 거면(연장) 직접 닫을 때까지
    if not off and nowm >= c and extract(hour from sd.opened_at at time zone 'Asia/Ho_Chi_Minh')::int * 60 + extract(minute from sd.opened_at at time zone 'Asia/Ho_Chi_Minh')::int < c then st := 'after';
    else st := 'open_manual'; end if;
  elsif off then st := 'dayoff';
  elsif nowm < o then st := 'before';
  elsif nowm < c then st := 'open_auto';
  else st := 'after';
  end if;
  return jsonb_build_object('status', st, 'open', w ->> 'open', 'close', w ->> 'close', 'dayoff', off,
    'opened_at', sd.opened_at, 'closed_at', sd.closed_at, 'opened_by', sd.opened_by, 'closed_by', sd.closed_by,
    'is_open', st in ('open_auto', 'open_manual'));
end $$;

-- 지금 영업 시작 / 영업 마감 (사장님 · 카운터 직원)
create or replace function public.shop_open(shop text, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); who text;
begin
  perform owner_check(shop);
  who := actor_name(shop);
  if action = 'open' then
    insert into shop_days (shop_id, day, opened_at, opened_by) values (shop, d, now(), who)
    on conflict (shop_id, day) do update set opened_at = now(), opened_by = who, closed_at = null, closed_by = null;
  elsif action = 'close' then
    insert into shop_days (shop_id, day, closed_at, closed_by) values (shop, d, now(), who)
    on conflict (shop_id, day) do update set closed_at = now(), closed_by = who;
  else raise exception 'Unknown action';
  end if;
  return board_get(shop);
end $$;

-- 현황판에 영업 상태를 같이 보내요
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'code', staff_code(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min,
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join staff_attendance a on a.staff_id = st.id and a.day = d
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.day = d and g.status in ('waiting', 'in_session')), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and x.day = d and x.status <> 'cancelled'), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

grant execute on function public.shop_state(text), public.shop_open(text, text) to authenticated;
-- ============================================================
-- 27. 엉클데이 유니버스: 직원마다 근무 시간 직접 정하기
-- 오전 · 오후 · 종일 말고, 4시간만 일하는 직원처럼 시간을 직접 정할 수 있어요 (근무 코드 C).
--  · 평소 근무: 직원 설정에서 "직접 정하기" + 시작 · 끝 시간
--  · 하루만: 근무표 칸에서 시작 · 끝 시간
-- 지각 계산, 근무표 인원 계산도 이 시간을 따라요.
-- universe2.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.shop_staff add column if not exists def_start int;
alter table public.shop_staff add column if not exists def_end int;
alter table public.staff_shifts add column if not exists start_min int;
alter table public.staff_shifts add column if not exists end_min int;

alter table public.shop_staff drop constraint if exists shop_staff_def_code_check;
alter table public.shop_staff add constraint shop_staff_def_code_check check (def_code in ('A', 'B', 'F', 'C'));
alter table public.shop_staff drop constraint if exists shop_staff_def_hours_check;
alter table public.shop_staff add constraint shop_staff_def_hours_check
  check (def_code <> 'C' or (def_start between 0 and 1680 and def_end > def_start and def_end <= 1800));
alter table public.staff_shifts drop constraint if exists staff_shifts_code_check;
alter table public.staff_shifts add constraint staff_shifts_code_check check (code in ('A', 'B', 'F', 'O', 'C'));
alter table public.staff_shifts drop constraint if exists staff_shifts_hours_check;
alter table public.staff_shifts add constraint staff_shifts_hours_check
  check (code <> 'C' or (start_min between 0 and 1680 and end_min > start_min and end_min <= 1800));

-- 그날 근무 시간 [시작분, 끝분]. 휴무면 null
create or replace function public.staff_hours(st shop_staff, d date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r staff_shifts; c text; sh jsonb;
begin
  select * into r from staff_shifts where staff_id = st.id and day = d;
  if found then
    c := r.code;
    if c = 'C' then return jsonb_build_array(r.start_min, r.end_min); end if;
  else
    c := case when st.off_day = extract(dow from d)::int then 'O' else st.def_code end;
    if c = 'C' then return jsonb_build_array(st.def_start, st.def_end); end if;
  end if;
  if c = 'O' then return null; end if;
  select shifts -> c into sh from shop_layout where shop_id = st.shop_id;
  return coalesce(sh, case c when 'A' then '[600,1140]' when 'B' then '[780,1320]' else '[600,1320]' end::jsonb);
end $$;

-- 하루만 시간 직접 정하기 (사장님)
create or replace function public.shift_set_custom(shop text, sid uuid, d date, s int, e int) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  if not exists (select 1 from shop_staff where id = sid and shop_id = shop) then raise exception 'Staff not found'; end if;
  if s is null or e is null or s < 0 or e <= s or e > 1800 then raise exception 'Please check the hours'; end if;
  insert into staff_shifts (staff_id, day, shop_id, code, start_min, end_min, updated_by) values (sid, d, shop, 'C', s, e, actor_name(shop))
  on conflict (staff_id, day) do update set code = 'C', start_min = s, end_min = e, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- 오전 · 오후 · 종일 · 휴무로 바꾸면 직접 정한 시간은 지워요
create or replace function public.shift_set(shop text, sid uuid, d date, code text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  if not exists (select 1 from shop_staff where id = sid and shop_id = shop) then raise exception 'Staff not found'; end if;
  if code is null then delete from staff_shifts where staff_id = sid and day = d;
  elsif code not in ('A', 'B', 'F', 'O') then raise exception 'Unknown shift';
  else
    insert into staff_shifts (staff_id, day, shop_id, code, updated_by) values (sid, d, shop, code, actor_name(shop))
    on conflict (staff_id, day) do update set code = excluded.code, start_min = null, end_min = null, updated_by = excluded.updated_by, updated_at = now();
  end if;
end $$;

-- 직원 추가 · 수정: 평소 근무 시간(def_start · def_end)도 받아요
create or replace function public.staff_upsert(shop text, s jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid uuid := nullif(s ->> 'id', '')::uuid; ph text := nullif(regexp_replace(coalesce(s ->> 'phone', ''), '\D', '', 'g'), ''); pid uuid;
  nm text := btrim(coalesce(s ->> 'name', '')); dc text := s ->> 'def_code'; ds int := (s ->> 'def_start')::int; de int := (s ->> 'def_end')::int;
begin
  perform owner_check(shop, true);
  if nm = '' then raise exception 'Please enter a name'; end if;
  if dc = 'C' and (ds is null or de is null or de <= ds) then raise exception 'Please check the hours'; end if;
  if dc is not null and dc <> 'C' then ds := null; de := null; end if;
  if ph is not null then
    if left(ph, 1) = '0' then ph := '84' || substr(ph, 2); end if;
    insert into staff_people (name, phone) values (nm, ph) on conflict (phone) do update set name = staff_people.name returning id into pid;
  end if;
  if sid is null then
    insert into shop_staff (shop_id, person_id, name, role, years, phone, look, def_code, def_start, def_end, off_day, sort)
    values (shop, pid, nm, coalesce(s ->> 'role', 'tp'), coalesce((s ->> 'years')::int, 0), ph, coalesce(s -> 'look', '{}'::jsonb),
            coalesce(dc, 'A'), ds, de, coalesce((s ->> 'off_day')::int, -1),
            coalesce((s ->> 'sort')::int, (select coalesce(max(sort), 0) + 1 from shop_staff where shop_id = shop)))
    returning id into sid;
  else
    update shop_staff set name = nm, role = coalesce(s ->> 'role', role), years = coalesce((s ->> 'years')::int, years),
      phone = coalesce(ph, phone), person_id = coalesce(pid, person_id), look = coalesce(s -> 'look', look),
      def_code = coalesce(dc, def_code),
      def_start = case when dc is null then def_start else ds end, def_end = case when dc is null then def_end else de end,
      off_day = coalesce((s ->> 'off_day')::int, off_day), sort = coalesce((s ->> 'sort')::int, sort)
    where id = sid and shop_id = shop;
    if not found then raise exception 'Staff not found'; end if;
  end if;
  return board_get(shop);
end $$;

-- 출근: 지각은 그날 근무 시작 시간 기준
create or replace function public.staff_attend(shop text, sid uuid, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st shop_staff; d date := vn_today(); hrs jsonb; startm int;
begin
  perform owner_check(shop);
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found then raise exception 'Staff not found'; end if;
  if action = 'in' then
    hrs := staff_hours(st, d);
    startm := (hrs ->> 0)::int;
    insert into staff_attendance (staff_id, day, shop_id, in_at, late_min)
    values (sid, d, shop, now(), greatest(0, vn_min_now() - coalesce(startm, vn_min_now())))
    on conflict (staff_id, day) do update set in_at = coalesce(staff_attendance.in_at, excluded.in_at), out_at = null;
  elsif action = 'out' then
    if exists (select 1 from board_sessions where staff_id = sid and status = 'working') then raise exception 'Still in a session'; end if;
    update staff_attendance set out_at = now() where staff_id = sid and day = d;
  else raise exception 'Unknown action';
  end if;
  return board_get(shop);
end $$;

-- 근무표 (d1부터 7일): 날마다 근무 시간도 같이
create or replace function public.shifts_get(shop text, d1 date) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return jsonb_build_object(
    'from', d1,
    'layout', (select jsonb_build_object('shifts', shifts, 'min_am', min_am, 'min_pm', min_pm) from shop_layout where shop_id = shop),
    'staff', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'role', st.role, 'look', st.look,
        'def_code', st.def_code, 'def_start', st.def_start, 'def_end', st.def_end,
        'codes', (select jsonb_agg(staff_code(st, d1 + i) order by i) from generate_series(0, 6) i),
        'hours', (select jsonb_agg(staff_hours(st, d1 + i) order by i) from generate_series(0, 6) i)) order by st.sort, st.created_at)
      from shop_staff st where st.shop_id = shop and st.active), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'staff_id', q.staff_id, 'name', s1.name, 'day', q.day, 'type', q.type, 'must', q.must,
        'want', q.want, 'mate_id', q.mate_id, 'mate', s2.name, 'reason', q.reason, 'status', q.status, 'created_at', q.created_at) order by q.created_at desc)
      from staff_requests q join shop_staff s1 on s1.id = q.staff_id left join shop_staff s2 on s2.id = q.mate_id
      where q.shop_id = shop and (q.status in ('peer', 'pending') or q.created_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

-- 요청 승인: 교대면 직접 정한 시간까지 서로 바꿔요
create or replace function public.req_decide(shop text, rid bigint, ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare q staff_requests; a shop_staff; b shop_staff; ca text; cb text; ha jsonb; hb jsonb;
begin
  perform owner_check(shop, true);
  select * into q from staff_requests where id = rid and shop_id = shop for update;
  if not found or q.status <> 'pending' then raise exception 'Request not found'; end if;
  update staff_requests set status = case when ok then 'ok' else 'no' end, decided_at = now(), decided_by = actor_name(shop) where id = rid;
  if ok then
    select * into a from shop_staff where id = q.staff_id;
    if q.type = 'off' then perform shift_set(shop, q.staff_id, q.day, 'O');
    elsif q.type = 'shift' then perform shift_set(shop, q.staff_id, q.day, q.want);
    else
      select * into b from shop_staff where id = q.mate_id;
      ca := staff_code(a, q.day); cb := staff_code(b, q.day); ha := staff_hours(a, q.day); hb := staff_hours(b, q.day);
      if cb = 'C' then perform shift_set_custom(shop, a.id, q.day, (hb ->> 0)::int, (hb ->> 1)::int); else perform shift_set(shop, a.id, q.day, cb); end if;
      if ca = 'C' then perform shift_set_custom(shop, b.id, q.day, (ha ->> 0)::int, (ha ->> 1)::int); else perform shift_set(shop, b.id, q.day, ca); end if;
    end if;
  end if;
  return shifts_get(shop, q.day - ((extract(isodow from q.day)::int) - 1));
end $$;

-- 현황판: 직원마다 오늘 근무 시간(hours)과 평소 근무 시간도 같이
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'def_start', st.def_start, 'def_end', st.def_end,
        'code', staff_code(st, d), 'hours', staff_hours(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min,
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join staff_attendance a on a.staff_id = st.id and a.day = d
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.day = d and g.status in ('waiting', 'in_session')), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and x.day = d and x.status <> 'cancelled'), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

grant execute on function public.staff_hours(shop_staff, date), public.shift_set_custom(text, uuid, date, int, int) to authenticated;
-- ============================================================
-- 28. 엉클데이 유니버스: 손님 한 명에 테라피스트 여러 명 (최대 4명, 포핸즈 등)
-- 같은 베드에 여러 명이 같이 들어가요. 시술은 직원마다 한 줄씩 기록하고 grp로 묶어요.
-- 금액은 같이 들어간 직원 수로 나눠서 직원별 매출에 들어가요 (합계는 그대로).
-- 끝내기 · 15분 연장 · 취소는 같이 들어간 직원 모두에게 한 번에 적용돼요.
-- universe3.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.board_sessions add column if not exists grp uuid;
create index if not exists board_sessions_grp_idx on public.board_sessions (grp);

-- 시술 시작: 테라피스트 1~4명
drop function if exists public.session_begin(text, uuid, uuid[], text);
create or replace function public.session_begin(shop text, gid uuid, tps jsonb, stn text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g board_guests; l shop_layout; m int; d date := vn_today(); n int; total bigint; each bigint; g_id uuid; st shop_staff; k int := 0; nid uuid; sids uuid[];
begin
  perform owner_check(shop);
  select * into g from board_guests where id = gid and shop_id = shop for update;
  if not found or g.status <> 'waiting' then raise exception 'This guest is not waiting'; end if;
  if jsonb_typeof(tps) <> 'array' then raise exception 'Choose a therapist'; end if;
  select array_agg(v::uuid order by o) into sids from (select v, min(o) o from jsonb_array_elements_text(tps) with ordinality e(v, o) where v <> '' group by v) q;
  n := coalesce(array_length(sids, 1), 0);
  if n < 1 then raise exception 'Choose a therapist'; end if;
  if n > 4 then raise exception 'Up to 4 therapists'; end if;
  if (select count(*) from shop_staff where id = any(sids) and shop_id = shop and active and role = 'tp') <> n then raise exception 'Choose a therapist'; end if;
  if exists (select 1 from board_sessions where staff_id = any(sids) and status = 'working') then raise exception 'This therapist is busy'; end if;
  l := layout_ensure(shop);
  if not (stn = any(layout_stations(l))) then raise exception 'Unknown bed'; end if;
  if exists (select 1 from board_sessions x where x.shop_id = shop and x.station = stn and x.status = 'working') then raise exception 'This bed is in use'; end if;
  m := greatest(5, coalesce((g.course ->> 'min')::int, 60));
  total := case when g.source = 'ud' then coalesce((g.course ->> 'price')::bigint, 0) else coalesce((g.course ->> 'price')::bigint, 0) * g.people end;
  each := total / n;
  g_id := gen_random_uuid();
  for st in select * from shop_staff where id = any(sids) order by array_position(sids, id) loop
    nid := case when k = 0 then g_id else gen_random_uuid() end;
    insert into board_sessions (id, grp, shop_id, day, guest_id, booking_id, staff_id, staff_name, station, course_name, minutes, price, ends_at, created_by)
    values (nid, g_id, shop, d, g.id, g.booking_id, st.id, st.name, stn, coalesce(g.course ->> 'ko', g.course ->> 'vi'), m,
            case when k = 0 then total - each * (n - 1) else each end, now() + make_interval(mins => m), actor_name(shop));
    k := k + 1;
  end loop;
  update board_guests set status = 'in_session' where id = g.id;
  return board_get(shop);
end $$;

-- 시술 끝: 같이 들어간 직원 모두 끝. 받은 금액은 나눠서 기록, 엉클데이 예약이면 합계로 방문 완료
create or replace function public.session_finish(shop text, xid uuid, paid bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x board_sessions; gp uuid; n int; amt bigint; each bigint; r record; k int := 0;
begin
  perform owner_check(shop);
  select * into x from board_sessions where id = xid and shop_id = shop for update;
  if not found or x.status <> 'working' then raise exception 'Session not found'; end if;
  gp := coalesce(x.grp, x.id);
  select count(*), sum(price) into n, amt from board_sessions where coalesce(grp, id) = gp and shop_id = shop and status = 'working';
  amt := coalesce(session_finish.paid, amt);
  if amt < 0 then raise exception 'Please enter the amount'; end if;
  each := amt / n;
  for r in select id from board_sessions where coalesce(grp, id) = gp and shop_id = shop and status = 'working' order by (id = gp) desc, started_at, id loop
    update board_sessions set status = 'done', paid = case when k = 0 then amt - each * (n - 1) else each end, done_at = now() where id = r.id;
    k := k + 1;
  end loop;
  update board_guests set status = 'done' where id = x.guest_id
    and not exists (select 1 from board_sessions y where y.guest_id = x.guest_id and y.status = 'working');
  if x.booking_id is not null and exists (select 1 from bookings where id = x.booking_id and status in ('shop_ok', 'confirmed', 'requested')) then
    perform owner_reply(x.booking_id, 'visited', amt, null, null);
  end if;
  return board_get(shop);
end $$;

create or replace function public.session_extend(shop text, xid uuid, mins int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare gp uuid; mm int := least(120, greatest(5, mins));
begin
  perform owner_check(shop);
  select coalesce(grp, id) into gp from board_sessions where id = xid and shop_id = shop;
  update board_sessions set ends_at = ends_at + make_interval(mins => mm), minutes = minutes + mm
    where coalesce(grp, id) = gp and shop_id = shop and status = 'working';
  return board_get(shop);
end $$;

create or replace function public.session_cancel(shop text, xid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare gp uuid; gid uuid;
begin
  perform owner_check(shop);
  select coalesce(grp, id), guest_id into gp, gid from board_sessions where id = xid and shop_id = shop and status = 'working';
  if gp is null then return board_get(shop); end if;
  update board_sessions set status = 'cancelled', done_at = now() where coalesce(grp, id) = gp and shop_id = shop and status = 'working';
  update board_guests set status = 'waiting' where id = gid and status = 'in_session';
  return board_get(shop);
end $$;

-- 현황판: 시술마다 같이 들어간 팀(grp)도 보내요
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'def_start', st.def_start, 'def_end', st.def_end,
        'code', staff_code(st, d), 'hours', staff_hours(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min,
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join staff_attendance a on a.staff_id = st.id and a.day = d
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.day = d and g.status in ('waiting', 'in_session')), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'grp', coalesce(x.grp, x.id), 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and x.day = d and x.status <> 'cancelled'), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

grant execute on function public.session_begin(text, uuid, jsonb, text) to authenticated;
-- ============================================================
-- 29. 엉클데이 유니버스: 자정을 넘긴 시술도 현황판에 보이게
-- 베트남 시간 자정이 지나면 날짜가 바뀌어서, 어제 시작해 아직 안 끝난 시술이 현황판에서 사라졌어요.
-- 그런데 그 직원은 계속 '시술 중'으로 잡혀서 배정할 때 "This therapist is busy"가 떴어요.
-- 이제 끝나지 않은 시술과 기다리는 손님은 날짜가 바뀌어도 끝낼 때까지 현황판에 보여요.
-- 어제 출근해서 아직 퇴근 안 한 직원도 자정 뒤에 '근무 중'으로 보이고, 퇴근을 누르면 그 기록에 퇴근이 찍혀요.
-- universe4.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'def_start', st.def_start, 'def_end', st.def_end,
        'code', staff_code(st, d), 'hours', staff_hours(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min,
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join lateral (select * from staff_attendance a0 where a0.staff_id = st.id and (a0.day = d or (a0.day = d - 1 and a0.out_at is null)) order by a0.day desc limit 1) a on true
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.status in ('waiting', 'in_session') and (g.day = d or g.day >= d - 1)), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'grp', coalesce(x.grp, x.id), 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and ((x.day = d and x.status <> 'cancelled') or x.status = 'working')), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;


-- 출근 · 퇴근: 퇴근은 아직 안 끝난 출근 기록(오늘 또는 어제)에 찍어요
create or replace function public.staff_attend(shop text, sid uuid, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st shop_staff; d date := vn_today(); hrs jsonb; startm int;
begin
  perform owner_check(shop);
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found then raise exception 'Staff not found'; end if;
  if action = 'in' then
    hrs := staff_hours(st, d);
    startm := (hrs ->> 0)::int;
    insert into staff_attendance (staff_id, day, shop_id, in_at, late_min)
    values (sid, d, shop, now(), greatest(0, vn_min_now() - coalesce(startm, vn_min_now())))
    on conflict (staff_id, day) do update set in_at = coalesce(staff_attendance.in_at, excluded.in_at), out_at = null;
  elsif action = 'out' then
    if exists (select 1 from board_sessions where staff_id = sid and status = 'working') then raise exception 'Still in a session'; end if;
    update staff_attendance set out_at = now() where staff_id = sid and out_at is null and in_at is not null and day in (d, d - 1);
  else raise exception 'Unknown action';
  end if;
  return board_get(shop);
end $$;

-- ============================================================
-- 30. 엉클데이 유니버스: 지난 기록 · 정산에 현장 손님 매출
--  · board_history(shop, d1, d2): 기간별 시술 기록, 직원별 건수 · 매출 · 출퇴근 (사장님만)
--  · owner_settle: 엉클데이 예약(수수료 대상)에 더해 현장 손님(워크인) 매출도 같이 보여 줘요.
--    현장 손님 매출에는 엉클데이 수수료가 붙지 않아요.
-- universe5.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

-- 시술 한 건(같이 들어간 테라피스트는 한 건으로 묶어요)
create or replace function public.board_rows(shop text, d1 date, d2 date, walk_only boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r ->> 'day', r ->> 'done_at'), '[]'::jsonb) from (
    select jsonb_build_object(
      'grp', coalesce(x.grp, x.id), 'day', min(x.day), 'started_at', min(x.started_at), 'done_at', max(x.done_at),
      'guest', max(g.name), 'people', max(g.people), 'course', max(x.course_name), 'minutes', max(x.minutes), 'station', max(x.station),
      'staff', string_agg(x.staff_name, ', ' order by (x.id = coalesce(x.grp, x.id)) desc, x.staff_name), 'n', count(*),
      'paid', sum(coalesce(x.paid, x.price, 0)), 'ud', bool_or(x.booking_id is not null),
      'code', max(b.code), 'commission', max(b.commission)) r
    from board_sessions x
    left join board_guests g on g.id = x.guest_id
    left join bookings b on b.id = x.booking_id
    where x.shop_id = shop and x.status = 'done' and x.day between d1 and d2 and (not walk_only or x.booking_id is null)
    group by coalesce(x.grp, x.id)) q
$$;
revoke execute on function public.board_rows(text, date, date, boolean) from public, anon, authenticated;

-- 지난 기록 (최대 93일)
create or replace function public.board_history(shop text, d1 date, d2 date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  if d1 is null or d2 is null or d2 < d1 or d2 - d1 > 92 then raise exception 'Bad period'; end if;
  return jsonb_build_object(
    'from', d1, 'to', d2, 'today', vn_today(),
    'rows', board_rows(shop, d1, d2),
    'left', (select count(*) from board_guests g where g.shop_id = shop and g.day between d1 and d2 and g.status = 'left'),
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'active', st.active,
        'cnt', (select count(*) from board_sessions x where x.staff_id = st.id and x.status = 'done' and x.day between d1 and d2),
        'rev', (select coalesce(sum(coalesce(x.paid, x.price, 0)), 0) from board_sessions x where x.staff_id = st.id and x.status = 'done' and x.day between d1 and d2),
        'mins', (select coalesce(sum(x.minutes), 0) from board_sessions x where x.staff_id = st.id and x.status = 'done' and x.day between d1 and d2),
        'days', (select count(*) from staff_attendance a where a.staff_id = st.id and a.day between d1 and d2 and a.in_at is not null),
        'work_min', (select coalesce(sum(extract(epoch from (a.out_at - a.in_at)) / 60), 0)::int from staff_attendance a
                     where a.staff_id = st.id and a.day between d1 and d2 and a.in_at is not null and a.out_at is not null),
        'late_n', (select count(*) from staff_attendance a where a.staff_id = st.id and a.day between d1 and d2 and a.late_min > 0),
        'late_min', (select coalesce(sum(a.late_min), 0) from staff_attendance a where a.staff_id = st.id and a.day between d1 and d2),
        'att', case when d1 = d2 then (select jsonb_build_object('in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min)
                     from staff_attendance a where a.staff_id = st.id and a.day = d1) end)
        order by st.active desc, st.sort, st.created_at)
      from shop_staff st where st.shop_id = shop
        and (st.active or exists (select 1 from board_sessions x where x.staff_id = st.id and x.day between d1 and d2))), '[]'::jsonb));
end $$;
grant execute on function public.board_history(text, date, date) to authenticated;

-- 정산: 엉클데이 예약 + 현장 손님 매출
create or replace function public.owner_settle(shop text, mon text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m text := coalesce(nullif(mon, ''), to_char((now() at time zone 'Asia/Ho_Chi_Minh')::date, 'YYYY-MM')); md date;
begin
  perform owner_check(shop, true);
  if m !~ '^\d{4}-\d{2}$' then raise exception 'Bad month'; end if;
  md := (m || '-01')::date;
  return jsonb_build_object(
    'month', m,
    'months', coalesce((select jsonb_agg(x order by x ->> 'month' desc) from (
        select jsonb_build_object('month', to_char(visit_date, 'YYYY-MM'), 'visits', count(*), 'paid', coalesce(sum(paid_amount), 0), 'commission', coalesce(sum(commission), 0)) x
        from bookings where shop_id = shop and status in ('visited', 'settled') and visit_date >= (date_trunc('month', now()) - interval '5 months')::date
        group by to_char(visit_date, 'YYYY-MM')) y), '[]'::jsonb),
    'walk_months', coalesce((select jsonb_agg(x order by x ->> 'month' desc) from (
        select jsonb_build_object('month', to_char(day, 'YYYY-MM'), 'count', count(distinct coalesce(grp, id)), 'paid', coalesce(sum(coalesce(paid, price, 0)), 0)) x
        from board_sessions where shop_id = shop and status = 'done' and booking_id is null and day >= (date_trunc('month', now()) - interval '5 months')::date
        group by to_char(day, 'YYYY-MM')) y), '[]'::jsonb),
    'statements', coalesce((select jsonb_agg(jsonb_build_object('month', s.month, 'count', s.booking_count, 'paid', s.total_paid, 'commission', s.total_commission,
        'status', s.status, 'billed_at', s.billed_at, 'paid_at', s.paid_at) order by s.month desc)
        from settlements s where s.shop_id = shop and s.status <> 'void'), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('code', b.code, 'date', b.visit_date, 'time', b.visit_time, 'name', b.customer_name, 'people', b.people,
        'menu_name', b.menu_name, 'paid', b.paid_amount, 'commission', b.commission, 'settled', b.status = 'settled',
        'staff', (select string_agg(x.staff_name, ', ' order by (x.id = coalesce(x.grp, x.id)) desc, x.staff_name) from board_sessions x where x.booking_id = b.id and x.status = 'done'))
        order by b.visit_date, b.visit_time)
        from bookings b where b.shop_id = shop and b.status in ('visited', 'settled') and to_char(b.visit_date, 'YYYY-MM') = m), '[]'::jsonb),
    'walk_rows', board_rows(shop, md, (md + interval '1 month' - interval '1 day')::date, true));
end $$;
grant execute on function public.owner_settle(text, text) to authenticated;
-- ============================================================
-- 31. 엉클데이 유니버스: 현황판 없이 '방문 완료'한 예약도 기록에
--  · 예약 탭 · 링크 · 관리자 페이지에서 방문 완료한 예약도 기록 탭에 나와요 ('담당 미기록').
--  · 사장님 페이지에서 담당 테라피스트를 고르거나 나중에 채울 수 있어요 (booking_staff_set).
--  · 시술 기록마다 담당을 누가 정했는지 남겨요 (src: board 현황판 · shop 사장님이 입력 · review 손님 후기).
-- universe6.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.board_sessions add column if not exists src text not null default 'board';
alter table public.board_sessions drop constraint if exists board_sessions_src_check;
alter table public.board_sessions add constraint board_sessions_src_check check (src in ('board', 'shop', 'review'));

-- 담당 고르기용 직원 목록 (사장님 · 카운터 직원)
create or replace function public.staff_list(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'role', role) order by sort, created_at)
    from shop_staff where shop_id = shop and active), '[]'::jsonb);
end $$;

-- 방문 완료한 엉클데이 예약의 담당 테라피스트 넣기 · 바꾸기 (빈 배열이면 담당 지우기)
create or replace function public.booking_staff_set(shop text, bid uuid, tps jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; sids uuid[]; n int; amt bigint; each bigint; st shop_staff; k int := 0; g_id uuid; nid uuid;
  t0 timestamptz; t1 timestamptz; stn text := ''; gid uuid; m int;
begin
  perform owner_check(shop);
  select * into b from bookings where id = bid and shop_id = shop;
  if not found then raise exception 'Booking not found'; end if;
  if b.status not in ('visited', 'settled') then raise exception 'This booking is not visited yet'; end if;
  if jsonb_typeof(coalesce(tps, '[]'::jsonb)) <> 'array' then raise exception 'Choose a therapist'; end if;
  select array_agg(v::uuid order by o) into sids from (select v, min(o) o from jsonb_array_elements_text(coalesce(tps, '[]'::jsonb)) with ordinality e(v, o) where v <> '' group by v) q;
  n := coalesce(array_length(sids, 1), 0);
  if n > 4 then raise exception 'Up to 4 therapists'; end if;
  if n > 0 and (select count(*) from shop_staff where id = any(sids) and shop_id = shop) <> n then raise exception 'Staff not found'; end if;
  -- 현황판에서 기록된 시간 · 방은 그대로 쓰고, 없으면 예약 시간으로
  select min(started_at), max(coalesce(done_at, ends_at)), max(station), max(guest_id::text)::uuid, max(minutes)
    into t0, t1, stn, gid, m from board_sessions where booking_id = bid and status = 'done';
  m := coalesce(m, b.menu_min, 60);
  t0 := coalesce(t0, ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh'));
  t1 := coalesce(t1, t0 + make_interval(mins => m));
  delete from board_sessions where booking_id = bid and status = 'done';
  if n = 0 then return jsonb_build_object('ok', true, 'n', 0); end if;
  amt := coalesce(b.paid_amount, 0); each := amt / n; g_id := gen_random_uuid();
  for st in select * from shop_staff where id = any(sids) order by array_position(sids, id) loop
    nid := case when k = 0 then g_id else gen_random_uuid() end;
    insert into board_sessions (id, grp, shop_id, day, guest_id, booking_id, staff_id, staff_name, station, course_name, minutes, price, paid, status, started_at, ends_at, done_at, created_by, src)
    values (nid, g_id, shop, b.visit_date, gid, bid, st.id, st.name, coalesce(stn, ''), b.menu_name, m,
            case when k = 0 then amt - each * (n - 1) else each end, case when k = 0 then amt - each * (n - 1) else each end,
            'done', t0, t1, t1, actor_name(shop), 'shop');
    k := k + 1;
  end loop;
  return jsonb_build_object('ok', true, 'n', n);
end $$;

-- 엉클데이 예약 금액이 바뀌면(방문 완료 금액 수정) 담당 기록 금액도 다시 나눠요
create or replace function public.board_sessions_repaid() returns trigger
language plpgsql security definer set search_path = public as $$
declare n int; each bigint; r record; k int := 0;
begin
  if new.paid_amount is distinct from old.paid_amount and new.status in ('visited', 'settled') then
    select count(*) into n from board_sessions where booking_id = new.id and status = 'done';
    if n > 0 then
      each := coalesce(new.paid_amount, 0) / n;
      for r in select id, (id = coalesce(grp, id)) lead from board_sessions where booking_id = new.id and status = 'done' order by (id = coalesce(grp, id)) desc, id loop
        update board_sessions set paid = case when k = 0 then coalesce(new.paid_amount, 0) - each * (n - 1) else each end where id = r.id;
        k := k + 1;
      end loop;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists bookings_repaid on public.bookings;
create trigger bookings_repaid after update of paid_amount on public.bookings for each row execute function public.board_sessions_repaid();

-- 시술 기록: 현황판 기록 + 담당 없이 방문 완료한 엉클데이 예약
create or replace function public.board_rows(shop text, d1 date, d2 date, walk_only boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r ->> 'day', r ->> 'started_at'), '[]'::jsonb) from (
    select jsonb_build_object(
      'grp', coalesce(x.grp, x.id), 'day', min(x.day), 'started_at', min(x.started_at), 'done_at', max(x.done_at),
      'guest', coalesce(max(g.name), max(b.customer_name)), 'people', coalesce(max(g.people), max(b.people)), 'course', max(x.course_name),
      'minutes', max(x.minutes), 'station', nullif(max(x.station), ''),
      'staff', string_agg(x.staff_name, ', ' order by (x.id = coalesce(x.grp, x.id)) desc, x.staff_name),
      'staff_ids', jsonb_agg(x.staff_id order by (x.id = coalesce(x.grp, x.id)) desc, x.staff_name), 'n', count(*),
      'paid', sum(coalesce(x.paid, x.price, 0)), 'ud', bool_or(x.booking_id is not null), 'booking_id', max(x.booking_id::text),
      'code', max(b.code), 'commission', max(b.commission), 'src', max(x.src)) r
    from board_sessions x
    left join board_guests g on g.id = x.guest_id
    left join bookings b on b.id = x.booking_id
    where x.shop_id = shop and x.status = 'done' and x.day between d1 and d2 and (not walk_only or x.booking_id is null)
    group by coalesce(x.grp, x.id)
    union all
    select jsonb_build_object(
      'grp', null, 'day', b.visit_date,
      'started_at', ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh'),
      'done_at', ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh') + make_interval(mins => coalesce(b.menu_min, 60)),
      'guest', b.customer_name, 'people', b.people, 'course', b.menu_name, 'minutes', coalesce(b.menu_min, 60), 'station', null,
      'staff', null, 'staff_ids', '[]'::jsonb, 'n', 0, 'paid', coalesce(b.paid_amount, 0), 'ud', true, 'booking_id', b.id,
      'code', b.code, 'commission', b.commission, 'src', null, 'nostaff', true)
    from bookings b
    where not walk_only and b.shop_id = shop and b.status in ('visited', 'settled') and b.visit_date between d1 and d2
      and not exists (select 1 from board_sessions x where x.booking_id = b.id and x.status = 'done')) q
$$;
revoke execute on function public.board_rows(text, date, date, boolean) from public, anon, authenticated;

grant execute on function public.staff_list(text), public.booking_staff_set(text, uuid, jsonb) to authenticated;

-- 엉클데이 예약의 지금 담당 테라피스트
create or replace function public.booking_staff_get(shop text, bid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return jsonb_build_object(
    'staff', staff_list(shop),
    'ids', coalesce((select jsonb_agg(x.staff_id order by (x.id = coalesce(x.grp, x.id)) desc, x.staff_name) from board_sessions x
      where x.booking_id = bid and x.shop_id = shop and x.status = 'done' and x.staff_id is not null), '[]'::jsonb),
    'src', (select max(src) from board_sessions x where x.booking_id = bid and x.shop_id = shop and x.status = 'done'));
end $$;
grant execute on function public.booking_staff_get(text, uuid) to authenticated;
-- ============================================================
-- 32. 엉클데이 유니버스 3단계: 담당 테라피스트 후기 · 후기 보너스
--  · 손님 예약확인증에 담당 테라피스트 이름이 보여요 (시술 중이면 '지금 담당').
--  · 후기를 쓸 때 담당 테라피스트를 골라 한마디를 남길 수 있어요 (같이 들어간 사람은 여러 명).
--  · 담당 규칙: 매장 기록이 먼저. 매장 기록이 없으면 그날 출근한 테라피스트 중에서 손님이 골라요.
--    손님이 고른 담당은 시술 기록에 '손님 후기로 확인'(src=review)으로 채워져요. 사장님이 바꿀 수 있어요.
--  · 보너스: 확인된 후기 1개당 같은 금액 (별점과 상관없음).
--    확인된 후기 = 엉클데이 예약 + 방문 확인 + 방문 뒤 14일 안 + (매장 기록에 있거나 그날 출근한 테라피스트).
--    금액은 관리자 페이지에서 정해요 (universe_config.review_bonus, 처음엔 0₫).
-- universe7.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

-- 설정값 (관리자만)
create table if not exists public.universe_config (
  key        text primary key,
  val        jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.universe_config enable row level security;
drop policy if exists "universe_config admin" on public.universe_config;
create policy "universe_config admin" on public.universe_config for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.universe_config to authenticated;
insert into public.universe_config (key, val) values ('review_bonus', '0'::jsonb) on conflict (key) do nothing;

-- 후기: 예약 한 건에 테라피스트 여러 명 가능 (예약 + 직원마다 1개)
alter table public.staff_reviews drop constraint if exists staff_reviews_booking_id_key;
create unique index if not exists staff_reviews_booking_staff_uq on public.staff_reviews (booking_id, staff_id);
alter table public.staff_reviews add column if not exists verified boolean not null default false;
alter table public.staff_reviews add column if not exists via text not null default 'booking';
alter table public.staff_reviews add column if not exists bonus_status text not null default 'none';
alter table public.staff_reviews drop constraint if exists staff_reviews_bonus_status_check;
alter table public.staff_reviews add constraint staff_reviews_bonus_status_check check (bonus_status in ('none', 'pending', 'approved', 'paid', 'rejected'));
alter table public.staff_reviews add column if not exists bonus_amount bigint not null default 0;
alter table public.staff_reviews add column if not exists bonus_decided_at timestamptz;
alter table public.staff_reviews add column if not exists bonus_paid_at timestamptz;
alter table public.staff_reviews add column if not exists bonus_memo text;
alter table public.staff_reviews add column if not exists staff_name text;
create index if not exists staff_reviews_bonus_idx on public.staff_reviews (bonus_status);

-- 이 예약의 담당 테라피스트 (기록 순서: 대표 먼저)
create or replace function public.booking_therapists(bid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', q.staff_id, 'name', q.staff_name, 'look', q.look, 'working', q.working) order by q.lead desc, q.staff_name), '[]'::jsonb)
  from (select distinct on (x.staff_id) x.staff_id, coalesce(st.name, x.staff_name) staff_name, st.look, x.status = 'working' working, (x.id = coalesce(x.grp, x.id)) lead
        from board_sessions x left join shop_staff st on st.id = x.staff_id
        where x.booking_id = bid and x.status in ('working', 'done') and x.staff_id is not null
        order by x.staff_id, (x.status = 'working') desc) q
$$;
revoke execute on function public.booking_therapists(uuid) from public, anon, authenticated;

-- 손님이 고를 수 있는 테라피스트: 매장 기록이 없을 때만, 그날 출근한 테라피스트
create or replace function public.booking_tp_options(bid uuid) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'look', st.look) order by st.sort, st.created_at), '[]'::jsonb)
  from bookings b join shop_staff st on st.shop_id = b.shop_id and st.role = 'tp'
  where b.id = bid
    and not exists (select 1 from board_sessions x where x.booking_id = b.id and x.status in ('working', 'done'))
    and exists (select 1 from staff_attendance a where a.staff_id = st.id and a.day = b.visit_date and a.in_at is not null)
$$;
revoke execute on function public.booking_tp_options(uuid) from public, anon, authenticated;

-- 손님 예약확인증: 담당 테라피스트 · 테라피스트 후기 정보 추가
create or replace function public.booking_for_customer(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops; win boolean;
begin
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  win := b.visit_date is not null and vn_today() between b.visit_date and b.visit_date + 14;
  return jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_id', b.shop_id, 'shop_name', b.shop_name,
    'shop', case when s.id is null then null else jsonb_build_object(
       'name', s.data -> 'name', 'address', s.data -> 'address', 'map', s.data -> 'map',
       'img', s.data -> 'img', 'imgPos', s.data -> 'imgPos', 'menu', s.data -> 'menu') end,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'created_at', b.created_at,
    'customer_visit_at', b.customer_visit_at,
    'offer_times', case when b.status = 'reschedule' then b.offer_times else '[]'::jsonb end, 'change_count', b.change_count,
    'reviewed', exists (select 1 from reviews where booking_id = b.id),
    'therapists', booking_therapists(b.id),
    'tp_options', case when win and b.status in ('confirmed', 'visited', 'settled') then booking_tp_options(b.id) else '[]'::jsonb end,
    'tp_window', win,
    'tp_reviewed', coalesce((select jsonb_agg(v.staff_id) from staff_reviews v where v.booking_id = b.id), '[]'::jsonb));
end $$;

-- 손님: 담당 테라피스트 후기 (예약확인증 열쇠로)
-- p = {token, staff:[id…], stars, text, name}
create or replace function public.staff_review_submit(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; rec jsonb; opt jsonb; ids uuid[]; sid uuid; st shop_staff; n int; stars int := (p ->> 'stars')::int;
  body text := left(btrim(coalesce(p ->> 'text', '')), 500); bonus bigint; ok boolean; filled boolean := false; amt bigint; each bigint; k int := 0; g_id uuid; nid uuid;
begin
  select * into b from bookings where customer_token = p ->> 'token';
  if not found or length(coalesce(p ->> 'token', '')) < 20 then raise exception 'Booking not found'; end if;
  if b.status not in ('confirmed', 'visited', 'settled') then raise exception 'Not visited yet'; end if;
  if b.visit_date is null or vn_today() not between b.visit_date and b.visit_date + 14 then raise exception 'Review window closed'; end if;
  if stars is null or stars < 1 or stars > 5 then raise exception 'Choose stars'; end if;
  if (select count(*) from staff_reviews where created_at > now() - interval '1 minute') >= 20 then raise exception 'Try again later'; end if;
  rec := booking_therapists(b.id);
  opt := booking_tp_options(b.id);
  if jsonb_typeof(p -> 'staff') = 'string' then p := jsonb_set(p, '{staff}', jsonb_build_array(p -> 'staff')); end if;
  if coalesce(jsonb_typeof(p -> 'staff'), 'null') <> 'array' then raise exception 'Choose a therapist'; end if;
  select array_agg(distinct v::uuid) into ids from jsonb_array_elements_text(coalesce(p -> 'staff', '[]'::jsonb)) v where v <> '';
  n := coalesce(array_length(ids, 1), 0);
  if n = 0 then raise exception 'Choose a therapist'; end if;
  if n > 4 then raise exception 'Up to 4 therapists'; end if;
  bonus := coalesce((select (val #>> '{}')::bigint from universe_config where key = 'review_bonus'), 0);
  foreach sid in array ids loop
    -- 매장 기록이 있으면 그 사람들만, 없으면 그날 출근한 테라피스트만
    if jsonb_array_length(rec) > 0 then
      if not exists (select 1 from jsonb_array_elements(rec) r where (r ->> 'id')::uuid = sid) then raise exception 'Choose a therapist'; end if;
    elsif not exists (select 1 from jsonb_array_elements(opt) r where (r ->> 'id')::uuid = sid) then raise exception 'Choose a therapist';
    end if;
    select * into st from shop_staff where id = sid and shop_id = b.shop_id;
    ok := b.customer_visit_at is not null or b.status in ('visited', 'settled');
    insert into staff_reviews (booking_id, shop_id, staff_id, staff_name, stars, body, customer_label, verified, via, bonus_status, bonus_amount)
    values (b.id, b.shop_id, sid, st.name, stars, nullif(body, ''), left(nullif(btrim(coalesce(p ->> 'name', b.customer_name, '')), ''), 20),
            ok, 'booking', case when ok then 'pending' else 'none' end, case when ok then bonus else 0 end)
    on conflict (booking_id, staff_id) do nothing;
  end loop;
  -- 매장 기록이 없고 방문 완료된 예약이면, 손님이 고른 사람으로 담당 채우기 (사장님이 나중에 바꿀 수 있어요)
  if jsonb_array_length(rec) = 0 and b.status in ('visited', 'settled') then
    amt := coalesce(b.paid_amount, 0); each := amt / n; g_id := gen_random_uuid();
    for st in select * from shop_staff where id = any(ids) order by sort, created_at loop
      nid := case when k = 0 then g_id else gen_random_uuid() end;
      insert into board_sessions (id, grp, shop_id, day, booking_id, staff_id, staff_name, station, course_name, minutes, price, paid, status, started_at, ends_at, done_at, created_by, src)
      values (nid, g_id, b.shop_id, b.visit_date, b.id, st.id, st.name, '', b.menu_name, coalesce(b.menu_min, 60),
              case when k = 0 then amt - each * (n - 1) else each end, case when k = 0 then amt - each * (n - 1) else each end, 'done',
              (b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh',
              ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh') + make_interval(mins => coalesce(b.menu_min, 60)),
              ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh') + make_interval(mins => coalesce(b.menu_min, 60)),
              '손님 후기', 'review');
      k := k + 1;
    end loop;
    filled := true;
  end if;
  return booking_for_customer(b.customer_token) || jsonb_build_object('filled', filled);
end $$;

-- 사장님 · 카운터: 테라피스트 후기 목록 (손님 연락처는 안 보여요)
create or replace function public.staff_reviews_list(shop text, lim int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'staff_id', v.staff_id, 'staff_name', coalesce(st.name, v.staff_name), 'stars', v.stars,
      'body', v.body, 'customer', v.customer_label, 'created_at', v.created_at, 'verified', v.verified, 'code', b.code, 'visit_date', b.visit_date) order by v.created_at desc)
    from (select * from staff_reviews where shop_id = shop and not hidden order by created_at desc limit least(greatest(coalesce(lim, 50), 1), 200)) v
    left join shop_staff st on st.id = v.staff_id left join bookings b on b.id = v.booking_id), '[]'::jsonb);
end $$;

-- 현황판 · 기록 탭: 시술 기록이 손님 후기로 채워진 경우 표시 (board_rows 의 src 로 이미 나가요)

grant execute on function public.staff_review_submit(jsonb) to anon, authenticated;
grant execute on function public.booking_for_customer(text) to anon, authenticated;
grant execute on function public.staff_reviews_list(text, int) to authenticated;
-- ============================================================
-- 33. 엉클데이 유니버스 4단계: 직원 화면 (www.uncleday.com/staff)
--  · 직원은 전화번호 + PIN(숫자 6자리)으로 로그인해요. PIN 은 사장님이 직원 설정에서 만들어 줘요.
--  · 내 근무표 · 오늘 근무 · 휴대폰 출퇴근 · 휴무/근무 변경/교대 요청 · 받은 후기와 보너스 · 경력 동의를 봐요.
--  · 휴대폰으로 출근하면 현황판에 📱 표시가 붙어요.
--  · '구직 중'은 본인만 켜고 끌 수 있고, 사장님 화면에는 절대 나오지 않아요.
--  · 로그인 열쇠는 원문을 저장하지 않고 해시만 저장해요. PIN 을 5번 틀리면 15분 잠겨요.
-- universe8.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.shop_staff add column if not exists pin_hash text;
alter table public.shop_staff add column if not exists pin_salt text;
alter table public.shop_staff add column if not exists pin_set_at timestamptz;
alter table public.shop_staff add column if not exists pin_fail int not null default 0;
alter table public.shop_staff add column if not exists pin_locked_until timestamptz;
alter table public.shop_staff add column if not exists last_login_at timestamptz;
alter table public.staff_attendance add column if not exists in_via text;
alter table public.staff_attendance add column if not exists out_via text;

create table if not exists public.staff_tokens (
  token_hash   text primary key,
  staff_id     uuid not null references public.shop_staff(id) on delete cascade,
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at   timestamptz not null default now() + interval '60 days'
);
create index if not exists staff_tokens_staff_idx on public.staff_tokens (staff_id);
alter table public.staff_tokens enable row level security;
drop policy if exists "staff_tokens admin" on public.staff_tokens;
create policy "staff_tokens admin" on public.staff_tokens for all to authenticated using (is_admin()) with check (is_admin());

create or replace function public.ud_hash(s text) returns text
language sql immutable as $$ select encode(sha256(convert_to(s, 'UTF8')), 'hex') $$;
create or replace function public.ud_rand() returns text
language sql volatile as $$ select replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') $$;
create or replace function public.ud_phone(p text) returns text
language sql immutable as $$
  select case when d = '' then null when left(d, 1) = '0' then '84' || substr(d, 2) else d end
  from (select regexp_replace(coalesce(p, ''), '\D', '', 'g') d) x
$$;

-- 사장님: 직원 화면 PIN 새로 만들기 (한 번만 보여 줘요) · 끄기
create or replace function public.staff_pin_reset(shop text, sid uuid) returns text
language plpgsql security definer set search_path = public as $$
declare st shop_staff; pin text; salt text := ud_rand();
begin
  perform owner_check(shop, true);
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found then raise exception 'Staff not found'; end if;
  if coalesce(st.phone, '') = '' then raise exception 'Please add a phone number first'; end if;
  pin := lpad((floor(random() * 1000000))::int::text, 6, '0');
  update shop_staff set pin_salt = salt, pin_hash = ud_hash(salt || pin), pin_set_at = now(), pin_fail = 0, pin_locked_until = null where id = sid;
  delete from staff_tokens where staff_id = sid;
  return pin;
end $$;
create or replace function public.staff_pin_off(shop text, sid uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform owner_check(shop, true);
  update shop_staff set pin_hash = null, pin_salt = null where id = sid and shop_id = shop;
  delete from staff_tokens where staff_id = sid;
end $$;

-- 직원 로그인: 전화번호 + PIN → 열쇠
create or replace function public.staff_login(phone text, pin text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ph text := ud_phone(phone); st shop_staff; tok text := ud_rand(); hit uuid;
begin
  if ph is null or coalesce(pin, '') !~ '^\d{4,6}$' then raise exception 'Wrong phone or PIN'; end if;
  if exists (select 1 from shop_staff where shop_staff.phone = ph and active and pin_locked_until > now()) then raise exception 'Too many tries. Wait 15 minutes'; end if;
  for st in select * from shop_staff where shop_staff.phone = ph and active and pin_hash is not null order by last_login_at desc nulls last loop
    if st.pin_hash = ud_hash(st.pin_salt || pin) then hit := st.id; exit; end if;
  end loop;
  if hit is null then
    update shop_staff set pin_fail = pin_fail + 1,
      pin_locked_until = case when pin_fail + 1 >= 5 then now() + interval '15 minutes' else pin_locked_until end
      where shop_staff.phone = ph and active and pin_hash is not null;
    perform pg_sleep(0.4);
    raise exception 'Wrong phone or PIN';
  end if;
  update shop_staff set pin_fail = 0, pin_locked_until = null, last_login_at = now() where id = hit;
  update shop_staff set pin_fail = 0 where shop_staff.phone = ph;
  delete from staff_tokens where staff_id = hit and expires_at < now();
  insert into staff_tokens (token_hash, staff_id) values (ud_hash(tok), hit);
  return jsonb_build_object('token', tok);
end $$;

-- 열쇠 확인 (내부용)
create or replace function public.staff_auth(tok text) returns shop_staff
language plpgsql security definer set search_path = public as $$
declare st shop_staff; th text := ud_hash(coalesce(tok, ''));
begin
  select s.* into st from staff_tokens k join shop_staff s on s.id = k.staff_id
  where k.token_hash = th and k.expires_at > now() and s.active and s.pin_hash is not null;
  if not found then raise exception 'Please log in again'; end if;
  update staff_tokens set last_used_at = now(), expires_at = greatest(expires_at, now() + interval '30 days') where token_hash = th and last_used_at < now() - interval '1 hour';
  return st;
end $$;
revoke execute on function public.staff_auth(text) from public, anon, authenticated;

create or replace function public.staff_logout(tok text) returns void
language sql security definer set search_path = public as $$ delete from staff_tokens where token_hash = ud_hash(coalesce(tok, '')) $$;

-- 내 화면 데이터
create or replace function public.staff_me(tok text, d1 date default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff; d date := vn_today(); w1 date; p staff_people; a staff_attendance; l shop_layout;
begin
  me := staff_auth(tok);
  w1 := coalesce(d1, d - (extract(isodow from d)::int - 1));
  select * into p from staff_people where id = me.person_id;
  select * into a from staff_attendance x where x.staff_id = me.id and (x.day = d or (x.day = d - 1 and x.out_at is null and x.in_at is not null)) order by x.day desc limit 1;
  l := layout_ensure(me.shop_id);
  return jsonb_build_object(
    'today', d, 'now', now(), 'from', w1,
    'me', jsonb_build_object('id', me.id, 'name', me.name, 'role', me.role, 'look', me.look, 'years', me.years, 'phone', me.phone,
        'def_code', me.def_code, 'def_start', me.def_start, 'def_end', me.def_end, 'off_day', me.off_day),
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = me.shop_id),
    'shop_state', shop_state(me.shop_id),
    'shifts', l.shifts,
    'today_code', staff_code(me, d), 'today_hours', staff_hours(me, d),
    'att', case when a.staff_id is null then null else jsonb_build_object('day', a.day, 'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min, 'in_via', a.in_via) end,
    'session', (select jsonb_build_object('station', x.station, 'course', x.course_name, 'ends_at', x.ends_at, 'started_at', x.started_at,
        'guest', (select g.name from board_guests g where g.id = x.guest_id), 'n', (select count(*) from board_sessions y where coalesce(y.grp, y.id) = coalesce(x.grp, x.id) and y.status = 'working'))
      from board_sessions x where x.staff_id = me.id and x.status = 'working' order by x.started_at desc limit 1),
    'done_today', (select count(*) from board_sessions x where x.staff_id = me.id and x.day = d and x.status = 'done'),
    'done_month', (select count(*) from board_sessions x where x.staff_id = me.id and x.status = 'done' and x.day >= date_trunc('month', d)::date),
    -- 2주 근무표: 나 + 같은 매장 동료 (교대 요청용)
    'rota', coalesce((select jsonb_agg(jsonb_build_object('id', st.id, 'name', st.name, 'role', st.role, 'me', st.id = me.id,
        'codes', (select jsonb_agg(staff_code(st, w1 + i) order by i) from generate_series(0, 13) i),
        'hours', (select jsonb_agg(staff_hours(st, w1 + i) order by i) from generate_series(0, 13) i)) order by (st.id = me.id) desc, st.sort, st.created_at)
      from shop_staff st where st.shop_id = me.shop_id and st.active), '[]'::jsonb),
    'requests', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'day', q.day, 'type', q.type, 'want', q.want, 'mate', s2.name, 'mate_id', q.mate_id,
        'reason', q.reason, 'status', q.status, 'created_at', q.created_at) order by q.day desc, q.created_at desc)
      from staff_requests q left join shop_staff s2 on s2.id = q.mate_id
      where q.staff_id = me.id and (q.status in ('peer', 'pending') or q.day >= d - 30)), '[]'::jsonb),
    'incoming', coalesce((select jsonb_agg(jsonb_build_object('id', q.id, 'day', q.day, 'from', s1.name, 'reason', q.reason,
        'their_code', staff_code(s1, q.day), 'my_code', staff_code(me, q.day)) order by q.day)
      from staff_requests q join shop_staff s1 on s1.id = q.staff_id
      where q.mate_id = me.id and q.status = 'peer' and q.day >= d), '[]'::jsonb),
    'reviews', coalesce((select jsonb_agg(jsonb_build_object('stars', v.stars, 'body', v.body, 'customer', v.customer_label, 'created_at', v.created_at,
        'bonus_status', v.bonus_status, 'bonus_amount', v.bonus_amount) order by v.created_at desc)
      from (select * from staff_reviews where staff_id = me.id and not hidden order by created_at desc limit 50) v), '[]'::jsonb),
    'bonus', (select jsonb_build_object(
        'pending', coalesce(sum(bonus_amount) filter (where bonus_status in ('pending', 'approved')), 0),
        'paid', coalesce(sum(bonus_amount) filter (where bonus_status = 'paid'), 0),
        'count', count(*), 'avg', round(avg(stars)::numeric, 1)) from staff_reviews where staff_id = me.id and not hidden),
    'bonus_each', coalesce((select (val #>> '{}')::bigint from universe_config where key = 'review_bonus'), 0),
    'consent', jsonb_build_object('career', coalesce(p.career_consent, false), 'open', coalesce(p.open_to_work, false), 'at', p.consent_at));
end $$;

-- 휴대폰 출근 · 퇴근
create or replace function public.staff_clock(tok text, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff; d date := vn_today(); hrs jsonb; startm int;
begin
  me := staff_auth(tok);
  if action = 'in' then
    hrs := staff_hours(me, d); startm := (hrs ->> 0)::int;
    insert into staff_attendance (staff_id, day, shop_id, in_at, late_min, in_via)
    values (me.id, d, me.shop_id, now(), greatest(0, vn_min_now() - coalesce(startm, vn_min_now())), 'phone')
    on conflict (staff_id, day) do update set in_at = coalesce(staff_attendance.in_at, excluded.in_at), in_via = coalesce(staff_attendance.in_via, 'phone'), out_at = null;
  elsif action = 'out' then
    if exists (select 1 from board_sessions where staff_id = me.id and status = 'working') then raise exception 'Still in a session'; end if;
    update staff_attendance set out_at = now(), out_via = 'phone' where staff_id = me.id and out_at is null and in_at is not null and day in (d, d - 1);
  else raise exception 'Unknown action';
  end if;
  return staff_me(tok);
end $$;

-- 요청 보내기: p = {type: off|shift|swap, day, want, mate_id, reason, must}
create or replace function public.staff_request(tok text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff; d date := (p ->> 'day')::date; ty text := p ->> 'type'; mate uuid := nullif(p ->> 'mate_id', '')::uuid; wt text := nullif(p ->> 'want', '');
begin
  me := staff_auth(tok);
  if d is null or d < vn_today() or d > vn_today() + 60 then raise exception 'Choose a day'; end if;
  if ty not in ('off', 'shift', 'swap') then raise exception 'Unknown request'; end if;
  if ty = 'shift' and (wt is null or wt not in ('A', 'B', 'F')) then raise exception 'Choose a shift'; end if;
  if ty = 'swap' and (mate is null or mate = me.id or not exists (select 1 from shop_staff where id = mate and shop_id = me.shop_id and active)) then raise exception 'Choose a coworker'; end if;
  if exists (select 1 from staff_requests where staff_id = me.id and day = d and status in ('peer', 'pending')) then raise exception 'You already asked for this day'; end if;
  if (select count(*) from staff_requests where staff_id = me.id and created_at > now() - interval '1 day') >= 10 then raise exception 'Try again later'; end if;
  insert into staff_requests (shop_id, staff_id, day, type, must, want, mate_id, reason, status)
  values (me.shop_id, me.id, d, ty, coalesce((p ->> 'must')::boolean, false), case when ty = 'shift' then wt end, case when ty = 'swap' then mate end,
          left(nullif(btrim(coalesce(p ->> 'reason', '')), ''), 200), case when ty = 'swap' then 'peer' else 'pending' end);
  return staff_me(tok);
end $$;

create or replace function public.staff_request_cancel(tok text, rid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff;
begin
  me := staff_auth(tok);
  update staff_requests set status = 'cancelled', decided_at = now(), decided_by = me.name where id = rid and staff_id = me.id and status in ('peer', 'pending');
  return staff_me(tok);
end $$;

-- 교대 요청 받은 동료: 수락하면 사장님 승인으로 넘어가요
create or replace function public.staff_peer_answer(tok text, rid bigint, ok boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff;
begin
  me := staff_auth(tok);
  update staff_requests set status = case when ok then 'pending' else 'no' end,
    decided_at = case when ok then null else now() end, decided_by = case when ok then null else me.name end
  where id = rid and mate_id = me.id and status = 'peer';
  if not found then raise exception 'Request not found'; end if;
  return staff_me(tok);
end $$;

create or replace function public.staff_pin_change(tok text, old_pin text, new_pin text) returns boolean
language plpgsql security definer set search_path = public as $$
declare me shop_staff; salt text := ud_rand();
begin
  me := staff_auth(tok);
  if me.pin_hash <> ud_hash(me.pin_salt || coalesce(old_pin, '')) then raise exception 'Wrong PIN'; end if;
  if coalesce(new_pin, '') !~ '^\d{6}$' then raise exception 'PIN must be 6 digits'; end if;
  update shop_staff set pin_salt = salt, pin_hash = ud_hash(salt || new_pin), pin_set_at = now() where id = me.id;
  delete from staff_tokens where staff_id = me.id and token_hash <> ud_hash(tok);
  return true;
end $$;

-- 경력 프로필 동의 · 구직 중 (본인만. 사장님 화면에는 안 나와요)
create or replace function public.staff_consent(tok text, career boolean, open_work boolean) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me shop_staff; pid uuid;
begin
  me := staff_auth(tok);
  pid := me.person_id;
  if pid is null then
    if coalesce(me.phone, '') = '' then raise exception 'Please ask the owner to add your phone number'; end if;
    insert into staff_people (name, phone) values (me.name, me.phone) on conflict (phone) do update set name = staff_people.name returning id into pid;
    update shop_staff set person_id = pid where id = me.id;
  end if;
  update staff_people set career_consent = coalesce(career, false), open_to_work = coalesce(career, false) and coalesce(open_work, false),
    consent_at = case when coalesce(career, false) then now() else null end where id = pid;
  return staff_me(tok);
end $$;

-- 사장님 · 카운터가 누른 출퇴근은 via = 'board'
create or replace function public.staff_attend(shop text, sid uuid, action text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare st shop_staff; d date := vn_today(); hrs jsonb; startm int;
begin
  perform owner_check(shop);
  select * into st from shop_staff where id = sid and shop_id = shop and active;
  if not found then raise exception 'Staff not found'; end if;
  if action = 'in' then
    hrs := staff_hours(st, d);
    startm := (hrs ->> 0)::int;
    insert into staff_attendance (staff_id, day, shop_id, in_at, late_min, in_via)
    values (sid, d, shop, now(), greatest(0, vn_min_now() - coalesce(startm, vn_min_now())), 'board')
    on conflict (staff_id, day) do update set in_at = coalesce(staff_attendance.in_at, excluded.in_at), out_at = null;
  elsif action = 'out' then
    if exists (select 1 from board_sessions where staff_id = sid and status = 'working') then raise exception 'Still in a session'; end if;
    update staff_attendance set out_at = now() where staff_id = sid and out_at is null and in_at is not null and day in (d, d - 1);
  else raise exception 'Unknown action';
  end if;
  return board_get(shop);
end $$;

-- 현황판: 휴대폰 출근(📱) · 직원 화면 사용 여부
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'def_start', st.def_start, 'def_end', st.def_end,
        'code', staff_code(st, d), 'hours', staff_hours(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min, 'in_via', a.in_via, 'app', st.pin_hash is not null, 'has_phone', coalesce(st.phone, '') <> '',
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join lateral (select * from staff_attendance a0 where a0.staff_id = st.id and (a0.day = d or (a0.day = d - 1 and a0.out_at is null)) order by a0.day desc limit 1) a on true
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.status in ('waiting', 'in_session') and (g.day = d or g.day >= d - 1)), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'grp', coalesce(x.grp, x.id), 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and ((x.day = d and x.status <> 'cancelled') or x.status = 'working')), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

revoke execute on function public.ud_hash(text), public.ud_rand(), public.ud_phone(text) from public, anon;
grant execute on function public.ud_hash(text), public.ud_rand(), public.ud_phone(text) to authenticated;
grant execute on function public.staff_login(text, text), public.staff_logout(text), public.staff_me(text, date), public.staff_clock(text, text),
  public.staff_request(text, jsonb), public.staff_request_cancel(text, bigint), public.staff_peer_answer(text, bigint, boolean),
  public.staff_pin_change(text, text, text), public.staff_consent(text, boolean, boolean) to anon, authenticated;
grant execute on function public.staff_pin_reset(text, uuid), public.staff_pin_off(text, uuid) to authenticated;
-- ============================================================
-- 34. 엉클데이 유니버스 5단계: 관리자 페이지 연동 (관리자만)
--  · 매장 현황: 현황판을 쓰는 매장들의 오늘 상태 (현황판은 읽기 전용으로 열어요)
--  · 직원 DB: 경력 프로필에 동의한 직원만 이름 · 경력 · 실적 · 후기를 봐요. 동의 안 한 직원은 숫자로만 세요.
--    '구직 중'은 관리자만 봐요 (사장님 화면에는 절대 안 나와요).
--  · 평판 · 후기 보너스: 보너스 금액 정하기, 확인 → 지급 처리, 후기 숨기기
-- universe9.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.admin_universe_shops() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := vn_today();
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(x order by (x ->> 'working')::int desc, (x ->> 'in_now')::int desc, x ->> 'name') from (
    select jsonb_build_object('id', s.id, 'name', coalesce(s.data -> 'name' ->> 'ko', s.data -> 'name' ->> 'vi', s.id), 'area', s.data -> 'area',
      'state', shop_state(s.id),
      'staff', (select count(*) from shop_staff st where st.shop_id = s.id and st.active),
      'app', (select count(*) from shop_staff st where st.shop_id = s.id and st.active and st.pin_hash is not null),
      'in_now', (select count(*) from staff_attendance a join shop_staff st on st.id = a.staff_id and st.active
                 where a.shop_id = s.id and a.in_at is not null and a.out_at is null and a.day >= d - 1),
      'working', (select count(*) from board_sessions x where x.shop_id = s.id and x.status = 'working'),
      'waiting', (select count(*) from board_guests g where g.shop_id = s.id and g.status = 'waiting' and g.day >= d - 1),
      'done_today', (select count(distinct coalesce(x.grp, x.id)) from board_sessions x where x.shop_id = s.id and x.day = d and x.status = 'done'),
      'rev_today', (select coalesce(sum(coalesce(x.paid, x.price, 0)), 0) from board_sessions x where x.shop_id = s.id and x.day = d and x.status = 'done'),
      'pending_req', (select count(*) from staff_requests q where q.shop_id = s.id and q.status = 'pending'),
      'rv_30', (select count(*) from staff_reviews v where v.shop_id = s.id and v.created_at > now() - interval '30 days'),
      'rv_avg', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.shop_id = s.id and not v.hidden),
      'last_used', (select max(x.started_at) from board_sessions x where x.shop_id = s.id)) x
    from shops s
    where exists (select 1 from shop_layout l where l.shop_id = s.id) or exists (select 1 from shop_staff st where st.shop_id = s.id)) q), '[]'::jsonb);
end $$;

-- 직원 DB (동의한 사람만 자세히)
create or replace function public.admin_staff_db() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'total', (select count(*) from shop_staff where active),
    'consented', (select count(*) from staff_people where career_consent),
    'open', (select count(*) from staff_people where career_consent and open_to_work),
    'people', coalesce((select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'phone', p.phone, 'open', p.open_to_work, 'consent_at', p.consent_at,
        'shops', (select jsonb_agg(jsonb_build_object('shop', coalesce(s.data -> 'name' ->> 'ko', s.id), 'shop_id', st.shop_id, 'role', st.role, 'years', st.years,
             'joined', st.joined_at, 'left', st.left_at, 'active', st.active) order by st.active desc, st.joined_at desc)
           from shop_staff st join shops s on s.id = st.shop_id where st.person_id = p.id),
        'years', (select max(st.years) from shop_staff st where st.person_id = p.id),
        'sessions', (select count(*) from board_sessions x join shop_staff st on st.id = x.staff_id where st.person_id = p.id and x.status = 'done'),
        'minutes', (select coalesce(sum(x.minutes), 0) from board_sessions x join shop_staff st on st.id = x.staff_id where st.person_id = p.id and x.status = 'done'),
        'reviews', (select count(*) from staff_reviews v join shop_staff st on st.id = v.staff_id where st.person_id = p.id and not v.hidden),
        'avg', (select round(avg(v.stars)::numeric, 1) from staff_reviews v join shop_staff st on st.id = v.staff_id where st.person_id = p.id and not v.hidden),
        'late_n', (select count(*) from staff_attendance a join shop_staff st on st.id = a.staff_id where st.person_id = p.id and a.late_min > 0),
        'days', (select count(*) from staff_attendance a join shop_staff st on st.id = a.staff_id where st.person_id = p.id and a.in_at is not null))
      order by p.open_to_work desc, p.name)
      from staff_people p where p.career_consent), '[]'::jsonb));
end $$;

-- 후기 · 보너스 목록
create or replace function public.admin_bonus_list(st text default 'pending') returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'bonus', coalesce((select (val #>> '{}')::bigint from universe_config where key = 'review_bonus'), 0),
    'counts', (select jsonb_object_agg(bonus_status, n) from (select bonus_status, count(*) n from staff_reviews group by bonus_status) c),
    'owed', coalesce((select jsonb_agg(o order by (o ->> 'amount')::bigint desc) from (
        select jsonb_build_object('staff_id', v.staff_id, 'name', coalesce(s2.name, v.staff_name), 'shop', coalesce(s.data -> 'name' ->> 'ko', v.shop_id),
          'n', count(*), 'amount', sum(v.bonus_amount), 'ids', jsonb_agg(v.id)) o
        from staff_reviews v left join shop_staff s2 on s2.id = v.staff_id left join shops s on s.id = v.shop_id
        where v.bonus_status = 'approved' group by v.staff_id, coalesce(s2.name, v.staff_name), coalesce(s.data -> 'name' ->> 'ko', v.shop_id)) oo), '[]'::jsonb),
    'rows', coalesce((select jsonb_agg(jsonb_build_object('id', v.id, 'staff_id', v.staff_id, 'staff', coalesce(s2.name, v.staff_name), 'shop', coalesce(s.data -> 'name' ->> 'ko', v.shop_id),
        'stars', v.stars, 'body', v.body, 'customer', v.customer_label, 'created_at', v.created_at, 'hidden', v.hidden, 'verified', v.verified,
        'status', v.bonus_status, 'amount', v.bonus_amount, 'memo', v.bonus_memo, 'paid_at', v.bonus_paid_at,
        'code', b.code, 'visit_date', b.visit_date,
        'recorded', exists (select 1 from board_sessions x where x.booking_id = v.booking_id and x.staff_id = v.staff_id and x.src <> 'review'),
        'attended', exists (select 1 from staff_attendance a where a.staff_id = v.staff_id and a.day = b.visit_date and a.in_at is not null))
        order by v.created_at desc)
      from (select * from staff_reviews where st = 'all' or bonus_status = st order by created_at desc limit 300) v
      left join shop_staff s2 on s2.id = v.staff_id left join shops s on s.id = v.shop_id left join bookings b on b.id = v.booking_id), '[]'::jsonb));
end $$;

-- 보너스 처리: pending → approved / rejected, approved → paid
create or replace function public.admin_bonus_set(ids jsonb, st text, memo text default null) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if st not in ('approved', 'rejected', 'paid', 'pending') then raise exception 'Unknown status'; end if;
  update staff_reviews v set bonus_status = st, bonus_memo = coalesce(memo, v.bonus_memo),
    bonus_decided_at = case when st in ('approved', 'rejected') then now() else v.bonus_decided_at end,
    bonus_paid_at = case when st = 'paid' then now() else null end
  where v.id in (select (x)::uuid from jsonb_array_elements_text(ids) x)
    and ((st in ('approved', 'rejected') and v.bonus_status in ('pending', 'none', 'rejected', 'approved'))
      or (st = 'paid' and v.bonus_status = 'approved') or (st = 'pending' and v.bonus_status in ('approved', 'rejected')));
  get diagnostics n = row_count;
  return n;
end $$;

-- 보너스 금액 (아직 지급 전인 후기에도 새 금액을 적용해요)
create or replace function public.admin_bonus_amount(amount bigint) returns bigint
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  if amount is null or amount < 0 or amount > 10000000 then raise exception 'Bad amount'; end if;
  insert into universe_config (key, val, updated_at) values ('review_bonus', to_jsonb(amount), now())
  on conflict (key) do update set val = excluded.val, updated_at = now();
  update staff_reviews set bonus_amount = amount where bonus_status in ('pending', 'approved') and verified;
  return amount;
end $$;

create or replace function public.admin_staff_review_hide(rid uuid, hide boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  update staff_reviews set hidden = hide, bonus_status = case when hide and bonus_status in ('pending', 'approved') then 'rejected' else bonus_status end where id = rid;
end $$;

grant execute on function public.admin_universe_shops(), public.admin_staff_db(), public.admin_bonus_list(text),
  public.admin_bonus_set(jsonb, text, text), public.admin_bonus_amount(bigint), public.admin_staff_review_hide(uuid, boolean) to authenticated;
-- ============================================================
-- 35. 엉클데이 관리자 '대신 수정' 기록
--  · 엉클데이 관리자가 사장님 대신 현황판 · 근무표 · 직원 · 매장 배치를 고치면 자동으로 기록돼요.
--  · 사장님 페이지 '오늘' 화면에 "엉클데이 관리자가 대신 수정했어요"로 보여요.
--  · 관리자도 그 매장의 사장님 · 카운터 계정이면(직접 쓰는 경우) 기록하지 않아요.
--  · 직원 PIN 은 관리자도 사장님과 같은 버튼(staff_pin_reset)으로 새로 만들 수 있어요. 이것도 기록돼요.
-- universe10.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.board_audit (
  id       bigserial primary key,
  shop_id  text not null,
  at       timestamptz not null default now(),
  actor    uuid,
  tbl      text not null,
  op       text not null,
  summary  text,
  data     jsonb
);
create index if not exists board_audit_shop_idx on public.board_audit (shop_id, at desc);
alter table public.board_audit enable row level security;
drop policy if exists "board_audit admin" on public.board_audit;
create policy "board_audit admin" on public.board_audit for all to authenticated using (is_admin()) with check (is_admin());

create or replace function public.board_audit_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare r jsonb := to_jsonb(coalesce(new, old)); o jsonb := case when tg_op = 'UPDATE' then to_jsonb(old) else null end; sid text; sm text; nm text;
begin
  if auth.uid() is null or not is_admin() then return coalesce(new, old); end if;
  sid := r ->> 'shop_id';
  if sid is null or exists (select 1 from shop_members m where m.user_id = auth.uid() and m.shop_id = sid and m.active) then return coalesce(new, old); end if;
  nm := coalesce(r ->> 'staff_name', r ->> 'name', (select s.name from shop_staff s where s.id = nullif(r ->> 'staff_id', '')::uuid), '');
  sm := case tg_table_name
    when 'shop_layout' then '매장 설정 (층 · 방 · 코스 · 근무 시간 · 꾸미기)'
    when 'shop_staff' then case tg_op when 'INSERT' then '직원 추가: ' || nm
        when 'DELETE' then '직원 삭제: ' || nm
        else case when (o ->> 'pin_hash') is distinct from (r ->> 'pin_hash') then '직원 화면 PIN: ' || nm
                  when (o ->> 'active') = 'true' and (r ->> 'active') = 'false' then '직원 퇴사 처리: ' || nm
                  else '직원 정보 수정: ' || nm end end
    when 'staff_shifts' then '근무표: ' || nm || ' ' || (r ->> 'day') || ' → ' || case when tg_op = 'DELETE' then '평소대로' else coalesce(case r ->> 'code' when 'A' then '오픈조' when 'B' then '마감조' when 'F' then '종일' when 'O' then '휴무' when 'C' then '시간 지정' end, '') end
    when 'staff_requests' then '직원 요청 처리: ' || nm || ' ' || (r ->> 'day') || ' (' || coalesce(r ->> 'status', '') || ')'
    when 'board_guests' then '손님 접수 · 상태: ' || coalesce(r ->> 'name', '') || ' (' || coalesce(r ->> 'status', '') || ')'
    when 'board_sessions' then '시술: ' || nm || ' (' || coalesce(r ->> 'status', '') || ')'
    when 'staff_attendance' then '출퇴근: ' || nm
    when 'shop_days' then '영업 시작 · 마감'
    else tg_table_name end;
  -- 같은 사람이 1분 안에 같은 내용을 여러 번 바꾸면 한 줄로
  if exists (select 1 from board_audit a where a.shop_id = sid and a.actor = auth.uid() and a.summary = sm and a.at > now() - interval '1 minute') then return coalesce(new, old); end if;
  insert into board_audit (shop_id, actor, tbl, op, summary, data) values (sid, auth.uid(), tg_table_name, tg_op, sm, r - 'pin_hash' - 'pin_salt' - 'phone');
  return coalesce(new, old);
end $$;
revoke execute on function public.board_audit_tg() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['shop_layout', 'shop_staff', 'staff_shifts', 'staff_requests', 'board_guests', 'board_sessions', 'staff_attendance', 'shop_days'] loop
    execute format('drop trigger if exists %I on public.%I', t || '_audit', t);
    execute format('create trigger %I after insert or update or delete on public.%I for each row execute function public.board_audit_tg()', t || '_audit', t);
  end loop;
end $$;

-- 사장님 · 카운터: 우리 매장을 엉클데이 관리자가 대신 고친 기록 (최근 30일)
create or replace function public.board_audit_list(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'summary', a.summary) order by a.at desc)
    from (select * from board_audit where shop_id = shop and at > now() - interval '30 days' order by at desc limit 50) a), '[]'::jsonb);
end $$;

-- 관리자: 모든 매장의 대신 수정 기록
create or replace function public.admin_audit_list(lim int default 50) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('at', a.at, 'summary', a.summary, 'shop_id', a.shop_id,
      'shop', (select coalesce(s.data -> 'name' ->> 'ko', s.id) from shops s where s.id = a.shop_id),
      'who', (select u.email from auth.users u where u.id = a.actor)) order by a.at desc)
    from (select * from board_audit order by at desc limit least(greatest(coalesce(lim, 50), 1), 300)) a), '[]'::jsonb);
end $$;

grant execute on function public.board_audit_list(text), public.admin_audit_list(int) to authenticated;
-- ============================================================
-- 36. 낙서장 📓 노트 (칸반 말고 자유롭게 쓰는 문서)
--  · 관리자끼리 같이 보는 노트, 또는 '나만 보기' 노트
--  · 폴더 · 📌 고정 · 마지막으로 고친 사람/시간
-- universe11.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.notes (
  id          uuid primary key default gen_random_uuid(),
  title       text not null default '',
  body        text,
  folder      text,
  pinned      boolean not null default false,
  private     boolean not null default false,
  owner       text,
  created_by  text,
  updated_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists notes_updated_idx on public.notes (updated_at desc);
alter table public.notes enable row level security;
drop policy if exists notes_admin on public.notes;
create policy notes_admin on public.notes for all to authenticated
  using (public.is_admin() and (not private or lower(owner) = lower(coalesce(auth.jwt() ->> 'email', ''))))
  with check (public.is_admin() and (not private or lower(owner) = lower(coalesce(auth.jwt() ->> 'email', ''))));
grant select, insert, update, delete on public.notes to authenticated;

create or replace function public.notes_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_at := now(); new.updated_by := actor_name();
  if tg_op = 'INSERT' then
    new.owner := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_by := actor_name(); new.created_at := now();
  else
    new.owner := old.owner; new.created_by := old.created_by; new.created_at := old.created_at;
    -- 비공개 노트는 만든 사람만 공개/비공개를 바꿀 수 있어요
    if new.private is distinct from old.private and lower(coalesce(old.owner, '')) <> lower(coalesce(auth.jwt() ->> 'email', '')) then new.private := old.private; end if;
  end if;
  new.title := left(btrim(coalesce(new.title, '')), 200); new.folder := nullif(left(btrim(coalesce(new.folder, '')), 40), '');
  return new;
end $$;
drop trigger if exists notes_before on public.notes;
create trigger notes_before before insert or update on public.notes for each row execute function public.notes_before();
-- ============================================================
-- 37. 엉클데이 유니버스 게임: 화분 물 주기 · 수확 · 테라피스트 챙기기 · 펫 · 오늘의 퀘스트 · 매장 레벨
--  · 매장마다 코인 · 경험치(XP) · 레벨을 서버에 저장해요 (사장님 · 카운터 어느 기기에서 해도 같아요).
--  · 퀘스트는 베트남 날짜로 매일 새로 시작해요. 완료하면 '받기'로 코인 · XP 를 받아요.
-- universe12.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.shop_game (
  shop_id    text primary key references public.shops(id) on update cascade on delete cascade,
  coins      int not null default 50,
  xp         int not null default 0,
  day        date,
  prog       jsonb not null default '{}'::jsonb,   -- {water, care, pet, claimed:[]}
  plants     jsonb not null default '{}'::jsonb,   -- {아이템id: {g: 0~3, w: 마지막 물 준 시각}}
  cool       jsonb not null default '{}'::jsonb,   -- {praise:{직원id: 시각}, pet:{아이템id: 시각}}
  updated_at timestamptz not null default now()
);
alter table public.shop_game enable row level security;
drop policy if exists "shop_game admin" on public.shop_game;
create policy "shop_game admin" on public.shop_game for all to authenticated using (is_admin()) with check (is_admin());

-- 오늘 줄 · 매일 초기화 (내부용)
create or replace function public.game_row(shop text) returns shop_game
language plpgsql security definer set search_path = public as $$
declare g shop_game; d date := vn_today();
begin
  insert into shop_game (shop_id, day) values (shop, d) on conflict (shop_id) do nothing;
  select * into g from shop_game where shop_id = shop for update;
  if g.day is distinct from d then
    update shop_game set day = d, prog = '{}'::jsonb, updated_at = now() where shop_id = shop returning * into g;
  end if;
  return g;
end $$;
revoke execute on function public.game_row(text) from public, anon, authenticated;

-- 레벨: 필요한 누적 XP
create or replace function public.game_level(xp int) returns jsonb
language sql immutable as $$
  select jsonb_build_object('lv', lv, 'from', a[lv], 'to', case when lv < array_length(a, 1) then a[lv + 1] end)
  from (select array[0, 60, 160, 320, 540, 840, 1240, 1760, 2400, 3200] a) x,
       lateral (select max(i) lv from generate_subscripts(x.a, 1) i where x.a[i] <= greatest(0, xp)) y
$$;

-- 오늘의 퀘스트 진행 (내부용)
create or replace function public.game_quests(shop text, g shop_game) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; nst int; done int; ud int; late int; ins int;
begin
  select * into l from shop_layout where shop_id = shop;
  nst := coalesce(array_length(layout_stations(l), 1), 3);
  select count(distinct coalesce(grp, id)), count(distinct coalesce(grp, id)) filter (where booking_id is not null) into done, ud
    from board_sessions where shop_id = shop and day = d and status = 'done';
  select count(*) filter (where late_min > 0), count(*) filter (where in_at is not null) into late, ins from staff_attendance where shop_id = shop and day = d;
  return jsonb_build_array(
    jsonb_build_object('id', 'done', 'n', greatest(5, least(30, nst * 2)), 'p', done, 'c', 20, 'x', 15),
    jsonb_build_object('id', 'water', 'n', 3, 'p', coalesce((g.prog ->> 'water')::int, 0), 'c', 10, 'x', 8),
    jsonb_build_object('id', 'care', 'n', 3, 'p', coalesce((g.prog ->> 'care')::int, 0), 'c', 10, 'x', 8),
    jsonb_build_object('id', 'ud', 'n', 2, 'p', ud, 'c', 15, 'x', 10),
    jsonb_build_object('id', 'ontime', 'n', 1, 'p', case when ins > 0 and late = 0 then 1 else 0 end, 'c', 10, 'x', 5, 'live', true)
  );
end $$;
revoke execute on function public.game_quests(text, shop_game) from public, anon, authenticated;

create or replace function public.game_out(shop text, g shop_game) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare q jsonb; cl jsonb := coalesce(g.prog -> 'claimed', '[]'::jsonb);
begin
  select coalesce(jsonb_agg(x || jsonb_build_object('claimed', cl ? (x ->> 'id'))), '[]'::jsonb) into q from jsonb_array_elements(game_quests(shop, g)) x;
  return jsonb_build_object('coins', g.coins, 'xp', g.xp, 'level', game_level(g.xp), 'day', g.day, 'prog', g.prog,
    'plants', g.plants, 'cool', g.cool, 'quests', q, 'now', now());
end $$;
revoke execute on function public.game_out(text, shop_game) from public, anon, authenticated;

create or replace function public.game_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g shop_game;
begin
  perform owner_check(shop);
  g := game_row(shop);
  return game_out(shop, g);
end $$;

-- 놀이: water(화분) · harvest(화분) · snack(직원) · praise(직원) · pet(펫) · claim(퀘스트)
create or replace function public.game_act(shop text, act text, arg text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g shop_game; p jsonb; t timestamptz; gr int; q jsonb; its jsonb;
begin
  perform owner_check(shop);
  g := game_row(shop);
  select coalesce(l.items, '[]'::jsonb) into its from shop_layout l where l.shop_id = shop;
  if act in ('water', 'harvest') then
    if arg is null or not exists (select 1 from jsonb_array_elements(its) e where coalesce(e ->> 'id', '') = arg and e ->> 'k' in ('plant', 'palm', 'flower', 'bamboo')) then raise exception 'Plant not found'; end if;
    p := coalesce(g.plants -> arg, '{}'::jsonb); gr := coalesce((p ->> 'g')::int, 0); t := (p ->> 'w')::timestamptz;
    if act = 'water' then
      if gr >= 3 then raise exception 'Ready to harvest'; end if;
      if t is not null and t > now() - interval '2 hours' then raise exception 'Still moist'; end if;
      g.plants := jsonb_set(g.plants, array[arg], jsonb_build_object('g', gr + 1, 'w', now()));
      g.xp := g.xp + 3; g.prog := jsonb_set(g.prog, '{water}', to_jsonb(coalesce((g.prog ->> 'water')::int, 0) + 1));
    else
      if gr < 3 then raise exception 'Not ready yet'; end if;
      g.plants := jsonb_set(g.plants, array[arg], jsonb_build_object('g', 0, 'w', now()));
      g.coins := g.coins + 10; g.xp := g.xp + 8;
    end if;
  elsif act in ('snack', 'praise') then
    if arg is null or not exists (select 1 from shop_staff where id = arg::uuid and shop_id = shop and active) then raise exception 'Staff not found'; end if;
    if act = 'snack' then
      if g.coins < 5 then raise exception 'Not enough coins'; end if;
      g.coins := g.coins - 5; g.xp := g.xp + 2;
    else
      t := (g.cool #>> array['praise', arg])::timestamptz;
      if t is not null and t > now() - interval '1 hour' then raise exception 'Praise once an hour'; end if;
      g.cool := jsonb_set(case when g.cool ? 'praise' then g.cool else g.cool || '{"praise":{}}'::jsonb end, array['praise', arg], to_jsonb(now()));
      g.xp := g.xp + 1;
    end if;
    g.prog := jsonb_set(g.prog, '{care}', to_jsonb(coalesce((g.prog ->> 'care')::int, 0) + 1));
  elsif act = 'pet' then
    t := (g.cool #>> array['pet', coalesce(arg, '')])::timestamptz;
    if t is not null and t > now() - interval '30 minutes' then raise exception 'Pet is napping'; end if;
    g.cool := jsonb_set(case when g.cool ? 'pet' then g.cool else g.cool || '{"pet":{}}'::jsonb end, array['pet', coalesce(arg, '')], to_jsonb(now()));
    g.xp := g.xp + 2; g.prog := jsonb_set(g.prog, '{pet}', to_jsonb(coalesce((g.prog ->> 'pet')::int, 0) + 1));
  elsif act = 'claim' then
    select x into q from jsonb_array_elements(game_quests(shop, g)) x where x ->> 'id' = arg;
    if q is null then raise exception 'Quest not found'; end if;
    if coalesce(g.prog -> 'claimed', '[]'::jsonb) ? arg then raise exception 'Already claimed'; end if;
    if (q ->> 'p')::int < (q ->> 'n')::int then raise exception 'Quest not finished'; end if;
    g.coins := g.coins + (q ->> 'c')::int; g.xp := g.xp + (q ->> 'x')::int;
    g.prog := jsonb_set(g.prog, '{claimed}', coalesce(g.prog -> 'claimed', '[]'::jsonb) || to_jsonb(arg));
  else raise exception 'Unknown action';
  end if;
  update shop_game set coins = g.coins, xp = g.xp, prog = g.prog, plants = g.plants, cool = g.cool, updated_at = now() where shop_id = shop;
  return game_out(shop, g);
end $$;

grant execute on function public.game_get(text), public.game_act(text, text, text) to authenticated;
-- ============================================================
-- 38. 방문자 분석: '그 밖의 나라'를 자세히 (시간대 이름까지)
--  · 지금까지는 시간대를 한국 / 베트남·동남아 / 그 밖 세 칸으로만 셌어요.
--  · 이제 휴대폰·PC의 시간대 이름(예: Asia/Tokyo, America/Los_Angeles)도 숫자로만 함께 세요 (dim = zone).
--  · IP 주소나 개인 정보는 저장하지 않아요. 이 SQL 실행 전 기록은 '그 밖'으로만 남아 있어요.
-- universe13.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================
drop function if exists public.track_src(text, text, text, text);
create or replace function public.track_src(src text, dev text, lang text, tz text, zone text default null) returns void
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; k text; v text;
begin
  foreach k in array array['src', 'dev', 'lang', 'tz', 'zone'] loop
    v := case k when 'src' then src when 'dev' then dev when 'lang' then lang when 'tz' then tz else zone end;
    if k = 'zone' then
      if zone is null then continue; end if;
      v := left(regexp_replace(coalesce(v, ''), '[^A-Za-z0-9_/+-]', '', 'g'), 48);
    else
      v := left(regexp_replace(lower(coalesce(v, '')), '[^a-z0-9_.:-]', '', 'g'), 40);
    end if;
    if v = '' then v := 'unknown'; end if;
    insert into stats_dim (day, dim, val, n) values (d, k, v, 1)
    on conflict (day, dim, val) do update set n = stats_dim.n + 1;
  end loop;
end $$;
revoke all on function public.track_src(text, text, text, text, text) from public;
grant execute on function public.track_src(text, text, text, text, text) to anon, authenticated;
-- ============================================================
-- 39. 예약 조회 보안: 예약번호 + 연락처를 여러 번 틀리면 잠시 막아요
--  · 같은 예약번호로 15분에 5번 틀리면, 또는 같은 접속(IP)에서 15분에 20번 틀리면 15분 동안 막혀요.
--  · 맞게 넣은 사람은 영향이 없어요. 틀린 기록은 하루 지나면 지워요. (IP 는 해시로만 저장)
-- universe14.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================
create table if not exists public.find_attempts (
  id  bigserial primary key,
  k   text not null,
  at  timestamptz not null default now()
);
create index if not exists find_attempts_k_idx on public.find_attempts (k, at desc);
alter table public.find_attempts enable row level security;
drop policy if exists "find_attempts admin" on public.find_attempts;
create policy "find_attempts admin" on public.find_attempts for select to authenticated using (is_admin());

create or replace function public.find_booking(c text, ct text) returns text
language plpgsql security definer set search_path = public as $$
declare tok text; kc text := 'c:' || upper(btrim(coalesce(c, ''))); ip text; ki text;
begin
  begin ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1); exception when others then ip := ''; end;
  ki := 'i:' || encode(sha256(convert_to(coalesce(nullif(btrim(ip), ''), 'none'), 'UTF8')), 'hex');
  if (select count(*) from find_attempts where k = kc and at > now() - interval '15 minutes') >= 5
     or (ip <> '' and (select count(*) from find_attempts where k = ki and at > now() - interval '15 minutes') >= 20) then
    raise exception 'Too many tries';
  end if;
  select customer_token into tok from bookings
  where upper(trim(code)) = upper(trim(c))
    and regexp_replace(lower(contact), '[^0-9a-z@._]', '', 'g') = regexp_replace(lower(ct), '[^0-9a-z@._]', '', 'g')
  limit 1;
  if tok is null then
    insert into find_attempts (k) values (kc); if ip <> '' then insert into find_attempts (k) values (ki); end if;
    if random() < 0.05 then delete from find_attempts where at < now() - interval '1 day'; end if;
  end if;
  return tok;
end $$;
grant execute on function public.find_booking(text, text) to anon, authenticated;

-- ============================================================
-- 40. 엉클데이 유니버스: 단체 손님 (홍길동 외 2명 = 3명)
--  · 손님 한 팀을 접수하면 인원수만큼 한 명씩 따로 배정해요 (1번 · 2번 · 3번 손님).
--  · 사람마다 베드 하나 + 테라피스트 1~4명을 따로 골라요.
--  · 금액: 팀 전체 금액을 인원수로 나눠요 (나머지는 1번 손님에게).
--  · 모두 끝나야 팀이 '완료'가 되고, 엉클데이 예약이면 그때 합계 금액으로 방문 완료돼요.
--  · '안 받음'을 누르면 아직 배정 안 된 분만 빠지고, 이미 받은 분 기록은 그대로 남아요.
-- universe15.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.board_sessions add column if not exists pno int not null default 1;

-- 이 팀에서 이미 배정된(진행 중 · 끝난) 사람 번호들 (내부용)
create or replace function public.guest_taken(gid uuid) returns int[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(distinct pno order by pno), '{}') from board_sessions where guest_id = gid and status in ('working', 'done')
$$;
revoke execute on function public.guest_taken(uuid) from public, anon, authenticated;

-- 팀이 다 끝났으면 완료 처리 + 엉클데이 예약이면 합계로 방문 완료 (내부용)
create or replace function public.guest_close(gid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare g board_guests; amt bigint;
begin
  select * into g from board_guests where id = gid for update;
  if not found or g.status not in ('waiting', 'in_session') then return; end if;
  if exists (select 1 from board_sessions where guest_id = gid and status = 'working') then return; end if;
  if coalesce(array_length(guest_taken(gid), 1), 0) < g.people then return; end if;
  update board_guests set status = 'done' where id = gid;
  if g.booking_id is not null and exists (select 1 from bookings where id = g.booking_id and status in ('shop_ok', 'confirmed', 'requested')) then
    select coalesce(sum(coalesce(paid, price, 0)), 0) into amt from board_sessions where guest_id = gid and status = 'done';
    perform owner_reply(g.booking_id, 'visited', amt, null, null);
  end if;
end $$;
revoke execute on function public.guest_close(uuid) from public, anon, authenticated;

-- 시술 시작: 팀에서 한 사람(pno) + 테라피스트 1~4명. pno 를 안 주면 다음 차례 사람
drop function if exists public.session_begin(text, uuid, jsonb, text);
create or replace function public.session_begin(shop text, gid uuid, tps jsonb, stn text, pno int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g board_guests; l shop_layout; m int; d date := vn_today(); n int; total bigint; per bigint; mine bigint; each bigint;
        g_id uuid; st shop_staff; k int := 0; nid uuid; sids uuid[]; taken int[]; p int := session_begin.pno;
begin
  perform owner_check(shop);
  select * into g from board_guests where id = gid and shop_id = shop for update;
  if not found or g.status <> 'waiting' then raise exception 'This guest is not waiting'; end if;
  taken := guest_taken(g.id);
  if p is null then
    select min(i) into p from generate_series(1, greatest(1, g.people)) i where not (i = any(taken));
    if p is null then raise exception 'Everyone is assigned'; end if;
  elsif p < 1 or p > greatest(1, g.people) then raise exception 'Unknown guest number';
  elsif p = any(taken) then raise exception 'This guest is already assigned';
  end if;
  if jsonb_typeof(tps) <> 'array' then raise exception 'Choose a therapist'; end if;
  select array_agg(v::uuid order by o) into sids from (select v, min(o) o from jsonb_array_elements_text(tps) with ordinality e(v, o) where v <> '' group by v) q;
  n := coalesce(array_length(sids, 1), 0);
  if n < 1 then raise exception 'Choose a therapist'; end if;
  if n > 4 then raise exception 'Up to 4 therapists'; end if;
  if (select count(*) from shop_staff where id = any(sids) and shop_id = shop and active and role = 'tp') <> n then raise exception 'Choose a therapist'; end if;
  if exists (select 1 from board_sessions where staff_id = any(sids) and status = 'working') then raise exception 'This therapist is busy'; end if;
  l := layout_ensure(shop);
  if not (stn = any(layout_stations(l))) then raise exception 'Unknown bed'; end if;
  if exists (select 1 from board_sessions x where x.shop_id = shop and x.station = stn and x.status = 'working') then raise exception 'This bed is in use'; end if;
  m := greatest(5, coalesce((g.course ->> 'min')::int, 60));
  -- 팀 전체 금액 → 한 사람 몫 (나머지는 1번 손님)
  total := case when g.source = 'ud' then coalesce((g.course ->> 'price')::bigint, 0) else coalesce((g.course ->> 'price')::bigint, 0) * greatest(1, g.people) end;
  per := total / greatest(1, g.people);
  mine := case when p = 1 then total - per * (greatest(1, g.people) - 1) else per end;
  each := mine / n;
  g_id := gen_random_uuid();
  for st in select * from shop_staff where id = any(sids) order by array_position(sids, id) loop
    nid := case when k = 0 then g_id else gen_random_uuid() end;
    insert into board_sessions (id, grp, pno, shop_id, day, guest_id, booking_id, staff_id, staff_name, station, course_name, minutes, price, ends_at, created_by)
    values (nid, g_id, p, shop, d, g.id, g.booking_id, st.id, st.name, stn, coalesce(g.course ->> 'ko', g.course ->> 'vi'), m,
            case when k = 0 then mine - each * (n - 1) else each end, now() + make_interval(mins => m), actor_name(shop));
    k := k + 1;
  end loop;
  if coalesce(array_length(guest_taken(g.id), 1), 0) >= g.people then
    update board_guests set status = 'in_session' where id = g.id;
  end if;
  return board_get(shop);
end $$;
grant execute on function public.session_begin(text, uuid, jsonb, text, int) to authenticated;

-- 시술 끝: 이 사람(같이 들어간 테라피스트 모두)만 끝. 팀이 다 끝나면 팀 완료
create or replace function public.session_finish(shop text, xid uuid, paid bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare x board_sessions; gp uuid; n int; amt bigint; each bigint; r record; k int := 0;
begin
  perform owner_check(shop);
  select * into x from board_sessions where id = xid and shop_id = shop for update;
  if not found or x.status <> 'working' then raise exception 'Session not found'; end if;
  gp := coalesce(x.grp, x.id);
  select count(*), sum(price) into n, amt from board_sessions where coalesce(grp, id) = gp and shop_id = shop and status = 'working';
  amt := coalesce(session_finish.paid, amt);
  if amt < 0 then raise exception 'Please enter the amount'; end if;
  each := amt / n;
  for r in select id from board_sessions where coalesce(grp, id) = gp and shop_id = shop and status = 'working' order by (id = gp) desc, started_at, id loop
    update board_sessions set status = 'done', paid = case when k = 0 then amt - each * (n - 1) else each end, done_at = now() where id = r.id;
    k := k + 1;
  end loop;
  if x.guest_id is not null then
    perform guest_close(x.guest_id);
  elsif x.booking_id is not null and exists (select 1 from bookings where id = x.booking_id and status in ('shop_ok', 'confirmed', 'requested')) then
    perform owner_reply(x.booking_id, 'visited', amt, null, null);
  end if;
  return board_get(shop);
end $$;

-- 시술 취소: 이 사람만 다시 대기로
create or replace function public.session_cancel(shop text, xid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare gp uuid; gid uuid;
begin
  perform owner_check(shop);
  select coalesce(grp, id), guest_id into gp, gid from board_sessions where id = xid and shop_id = shop and status = 'working';
  if gp is null then return board_get(shop); end if;
  update board_sessions set status = 'cancelled', done_at = now() where coalesce(grp, id) = gp and shop_id = shop and status = 'working';
  update board_guests set status = 'waiting' where id = gid and status = 'in_session';
  return board_get(shop);
end $$;

-- 안 받음: 아직 배정 안 된 분만 빼요. 이미 받은 분이 있으면 그분들 기록은 남기고 팀 인원을 줄여요
create or replace function public.guest_leave(shop text, gid uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare g board_guests; nt int;
begin
  perform owner_check(shop);
  select * into g from board_guests where id = gid and shop_id = shop and status = 'waiting' for update;
  if not found then return board_get(shop); end if;
  nt := coalesce(array_length(guest_taken(gid), 1), 0);
  if nt = 0 then
    update board_guests set status = 'left' where id = gid;
  else
    update board_guests set people = nt, status = case when exists (select 1 from board_sessions where guest_id = gid and status = 'working') then 'in_session' else status end where id = gid;
    perform guest_close(gid);
  end if;
  return board_get(shop);
end $$;

-- 지난 기록: 같은 팀(단체 손님)은 한 줄로 묶어요
create or replace function public.board_rows(shop text, d1 date, d2 date, walk_only boolean default false) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(r order by r ->> 'day', r ->> 'started_at'), '[]'::jsonb) from (
    select jsonb_build_object(
      'grp', min(coalesce(x.grp, x.id)::text)::uuid, 'day', min(x.day), 'started_at', min(x.started_at), 'done_at', max(x.done_at),
      'guest', coalesce(max(g.name), max(b.customer_name)), 'people', coalesce(max(g.people), max(b.people)), 'course', max(x.course_name),
      'minutes', max(x.minutes), 'station', nullif(string_agg(distinct x.station, ', '), ''),
      'staff', string_agg(x.staff_name, ', ' order by x.pno, (x.id = coalesce(x.grp, x.id)) desc, x.staff_name),
      'staff_ids', jsonb_agg(x.staff_id order by x.pno, (x.id = coalesce(x.grp, x.id)) desc, x.staff_name), 'n', count(*),
      'paid', sum(coalesce(x.paid, x.price, 0)), 'ud', bool_or(x.booking_id is not null), 'booking_id', max(x.booking_id::text),
      'code', max(b.code), 'commission', max(b.commission), 'src', max(x.src)) r
    from board_sessions x
    left join board_guests g on g.id = x.guest_id
    left join bookings b on b.id = x.booking_id
    where x.shop_id = shop and x.status = 'done' and x.day between d1 and d2 and (not walk_only or x.booking_id is null)
    group by coalesce(x.guest_id, x.grp, x.id)
    union all
    select jsonb_build_object(
      'grp', null, 'day', b.visit_date,
      'started_at', ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh'),
      'done_at', ((b.visit_date + coalesce(nullif(b.visit_time, ''), '12:00')::time) at time zone 'Asia/Ho_Chi_Minh') + make_interval(mins => coalesce(b.menu_min, 60)),
      'guest', b.customer_name, 'people', b.people, 'course', b.menu_name, 'minutes', coalesce(b.menu_min, 60), 'station', null,
      'staff', null, 'staff_ids', '[]'::jsonb, 'n', 0, 'paid', coalesce(b.paid_amount, 0), 'ud', true, 'booking_id', b.id,
      'code', b.code, 'commission', b.commission, 'src', null, 'nostaff', true)
    from bookings b
    where not walk_only and b.shop_id = shop and b.status in ('visited', 'settled') and b.visit_date between d1 and d2
      and not exists (select 1 from board_sessions x where x.booking_id = b.id and x.status = 'done')) q
$$;
revoke execute on function public.board_rows(text, date, date, boolean) from public, anon, authenticated;

-- 현황판: 시술마다 몇 번 손님인지(pno), 대기 팀마다 이미 배정된 번호(taken)
create or replace function public.board_get(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare d date := vn_today(); l shop_layout; r text;
begin
  r := owner_check(shop);
  l := layout_ensure(shop);
  return jsonb_build_object(
    'today', d, 'now', now(), 'now_min', vn_min_now(), 'role', r,
    'shop', (select jsonb_build_object('id', s.id, 'name', s.data -> 'name') from shops s where s.id = shop),
    'shop_state', shop_state(shop),
    'layout', to_jsonb(l) - 'shop_id',
    'staff', coalesce((select jsonb_agg(jsonb_build_object(
        'id', st.id, 'name', st.name, 'role', st.role, 'years', st.years, 'look', st.look, 'def_code', st.def_code, 'off_day', st.off_day,
        'def_start', st.def_start, 'def_end', st.def_end,
        'code', staff_code(st, d), 'hours', staff_hours(st, d),
        'in_at', a.in_at, 'out_at', a.out_at, 'late_min', a.late_min, 'in_via', a.in_via, 'app', st.pin_hash is not null, 'has_phone', coalesce(st.phone, '') <> '',
        'stars', (select round(avg(v.stars)::numeric, 1) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'reviews', (select count(*) from staff_reviews v where v.staff_id = st.id and not v.hidden),
        'done_today', (select count(*) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'),
        'rev_today', (select coalesce(sum(coalesce(x.paid, x.price)), 0) from board_sessions x where x.staff_id = st.id and x.day = d and x.status = 'done'))
        order by st.sort, st.created_at)
      from shop_staff st left join lateral (select * from staff_attendance a0 where a0.staff_id = st.id and (a0.day = d or (a0.day = d - 1 and a0.out_at is null)) order by a0.day desc limit 1) a on true
      where st.shop_id = shop and st.active), '[]'::jsonb),
    'guests', coalesce((select jsonb_agg(to_jsonb(g) || jsonb_build_object('taken', to_jsonb(guest_taken(g.id))) order by g.created_at) from board_guests g
      where g.shop_id = shop and g.status in ('waiting', 'in_session') and (g.day = d or g.day >= d - 1)), '[]'::jsonb),
    'expected', coalesce((select jsonb_agg(jsonb_build_object('id', b.id, 'code', b.code, 'name', b.customer_name, 'menu_name', b.menu_name,
        'min', b.menu_min, 'people', b.people, 'price', b.list_price, 'time', b.visit_time, 'status', b.status) order by b.visit_time)
      from bookings b where b.shop_id = shop and b.visit_date = d and b.status in ('shop_ok', 'confirmed')
        and not exists (select 1 from board_guests g where g.booking_id = b.id)), '[]'::jsonb),
    'sessions', coalesce((select jsonb_agg(jsonb_build_object('id', x.id, 'guest_id', x.guest_id, 'booking_id', x.booking_id, 'staff_id', x.staff_id,
        'staff_name', x.staff_name, 'station', x.station, 'course_name', x.course_name, 'minutes', x.minutes, 'price', x.price, 'paid', x.paid,
        'status', x.status, 'grp', coalesce(x.grp, x.id), 'pno', x.pno, 'started_at', x.started_at, 'ends_at', x.ends_at, 'done_at', x.done_at,
        'guest_name', (select g.name from board_guests g where g.id = x.guest_id),
        'people', (select g.people from board_guests g where g.id = x.guest_id), 'ud', x.booking_id is not null) order by x.started_at desc)
      from board_sessions x where x.shop_id = shop and ((x.day = d and x.status <> 'cancelled') or x.status = 'working')), '[]'::jsonb),
    'pending_req', (select count(*) from staff_requests q where q.shop_id = shop and q.status = 'pending'));
end $$;

-- ============================================================
-- 41. 🎨 브랜드 자료실 (CI) — 사내에서 쓰는 로고 · 명함 · 사진 · 홍보물 · 폰트 보관함
--  · 관리자만 볼 수 있는 비공개 저장소예요 (밖에서 주소만 알아도 못 열어요).
--  · 열기 · 내려받기는 그때그때 만든 임시 링크로 돼요. 한 파일 50MB까지.
-- universe16.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('brand', 'brand', false, 52428800, array[
  'image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/svg+xml', 'image/heic', 'image/vnd.adobe.photoshop',
  'application/pdf', 'application/postscript', 'application/illustrator', 'application/zip',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation', 'application/vnd.ms-powerpoint',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'application/x-hwp', 'application/vnd.hancom.hwpx',
  'font/ttf', 'font/otf', 'font/woff', 'font/woff2', 'video/mp4', 'application/octet-stream'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "uncleday brand admin" on storage.objects;
create policy "uncleday brand admin" on storage.objects for all to authenticated
  using (bucket_id = 'brand' and public.is_admin()) with check (bucket_id = 'brand' and public.is_admin());

create table if not exists public.brand_assets (
  id          uuid primary key default gen_random_uuid(),
  path        text not null unique,
  name        text not null,
  cat         text not null default 'etc' check (cat in ('logo', 'card', 'photo', 'promo', 'doc', 'font', 'etc')),
  note        text,
  size        bigint not null default 0,
  mime        text,
  w           int,
  h           int,
  pinned      boolean not null default false,
  uploaded_by text,
  created_at  timestamptz not null default now()
);
create index if not exists brand_assets_cat_idx on public.brand_assets (cat, created_at desc);
alter table public.brand_assets enable row level security;
drop policy if exists brand_assets_admin on public.brand_assets;
create policy brand_assets_admin on public.brand_assets for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.brand_assets to authenticated;

create or replace function public.brand_assets_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.uploaded_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now();
  else new.uploaded_by := old.uploaded_by; new.created_at := old.created_at; new.path := old.path; end if;
  new.name := left(btrim(coalesce(new.name, '')), 200); new.note := nullif(left(btrim(coalesce(new.note, '')), 500), '');
  return new;
end $$;
drop trigger if exists brand_assets_before on public.brand_assets;
create trigger brand_assets_before before insert or update on public.brand_assets for each row execute function public.brand_assets_before();

-- ============================================================
-- 42. 🔎 검색 유입 · 리드
--  · 자동으로 만든 페이지(도시 · 가이드 · 주제 · 미입점 업체 · 업체)에 누가 어디서(구글 · 네이버 · ChatGPT …) 들어왔는지 날짜별 숫자로만 세요.
--    IP · 개인 정보는 저장하지 않아요.
--  · 미입점 업체 페이지의 '예약 문의' · '사장님 입점 신청'을 리드로 받아 관리자 포털에서 처리해요.
--    같은 접속(IP)에서 1시간에 5건까지만 받아요 (IP 는 해시로만 잠깐 저장).
-- universe17.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.seo_hits (
  day  date not null,
  path text not null,
  src  text not null,
  kind text not null,
  n    int  not null default 0,
  primary key (day, path, src, kind)
);
alter table public.seo_hits enable row level security;
drop policy if exists "seo_hits admin" on public.seo_hits;
create policy "seo_hits admin" on public.seo_hits for select to authenticated using (is_admin());

create or replace function public.seo_hit(path text, src text, kind text) returns void
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; p text; s text; k text;
begin
  p := lower(left(coalesce(seo_hit.path, ''), 160));
  if p !~ '^/(c|en|p|s)/[a-z0-9/_-]*$' then return; end if;
  s := left(regexp_replace(lower(coalesce(seo_hit.src, '')), '[^a-z0-9_.-]', '', 'g'), 24); if s = '' then s := 'direct'; end if;
  k := lower(coalesce(seo_hit.kind, ''));
  if k not in ('view', 'book', 'shop', 'guide', 'lead_guest', 'lead_owner', 'kakao', 'map') then return; end if;
  insert into seo_hits (day, path, src, kind, n) values (d, p, s, k, 1)
  on conflict (day, path, src, kind) do update set n = seo_hits.n + 1;
end $$;
revoke all on function public.seo_hit(text, text, text) from public;
grant execute on function public.seo_hit(text, text, text) to anon, authenticated;

create table if not exists public.seo_leads (
  id         uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  kind       text not null check (kind in ('guest', 'owner')),
  path       text,
  ref        text,            -- 미입점 업체 id (예: osm:n123) 또는 업체 id
  shop_name  text,
  city       text,
  name       text,
  contact    text,            -- 카톡 ID · 전화 · 잘로 (엉클데이만 봐요)
  msg        text,
  visit_date text,
  people     int,
  lang       text,
  src        text,
  status     text not null default 'new' check (status in ('new', 'contacted', 'won', 'lost')),
  note       text,
  updated_by text
);
create index if not exists seo_leads_at_idx on public.seo_leads (created_at desc);
alter table public.seo_leads enable row level security;
drop policy if exists "seo_leads admin" on public.seo_leads;
create policy "seo_leads admin" on public.seo_leads for all to authenticated using (is_admin()) with check (is_admin());
grant select, update, delete on public.seo_leads to authenticated;

create or replace function public.seo_lead(p jsonb) returns text
language plpgsql security definer set search_path = public as $$
declare ip text; ki text; k text := lower(coalesce(p ->> 'kind', '')); c text := btrim(coalesce(p ->> 'contact', ''));
begin
  if k not in ('guest', 'owner') then raise exception 'Bad request'; end if;
  if length(c) < 3 then raise exception 'Please enter your contact'; end if;
  begin ip := split_part(coalesce(current_setting('request.headers', true)::json ->> 'x-forwarded-for', ''), ',', 1); exception when others then ip := ''; end;
  ki := 'lead:' || encode(sha256(convert_to(coalesce(nullif(btrim(ip), ''), 'none'), 'UTF8')), 'hex');
  if (select count(*) from find_attempts where find_attempts.k = ki and at > now() - interval '1 hour') >= 5 then raise exception 'Too many tries'; end if;
  insert into find_attempts (k) values (ki);
  insert into seo_leads (kind, path, ref, shop_name, city, name, contact, msg, visit_date, people, lang, src)
  values (k, left(p ->> 'path', 160), left(p ->> 'ref', 80), left(p ->> 'shop_name', 120), left(p ->> 'city', 20), left(btrim(coalesce(p ->> 'name', '')), 60),
          left(c, 120), left(p ->> 'msg', 1000), left(p ->> 'visit_date', 40), least(20, greatest(0, coalesce((p ->> 'people')::int, 0))), left(p ->> 'lang', 5), left(p ->> 'src', 24));
  begin perform seo_hit(p ->> 'path', p ->> 'src', 'lead_' || k); exception when others then null; end;
  return 'ok';
end $$;
revoke all on function public.seo_lead(jsonb) from public;
grant execute on function public.seo_lead(jsonb) to anon, authenticated;

-- 관리자: 기간 안의 페이지별 숫자
create or replace function public.seo_report(d1 date, d2 date) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  return jsonb_build_object(
    'by_src', coalesce((select jsonb_object_agg(src, n) from (select src, sum(n) n from seo_hits where day between d1 and d2 and kind = 'view' group by src) x), '{}'::jsonb),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('day', day, 'n', n) order by day) from (select day, sum(n) n from seo_hits where day between d1 and d2 and kind = 'view' group by day) x), '[]'::jsonb),
    'pages', coalesce((select jsonb_agg(x order by (x ->> 'views')::int desc) from (
        select jsonb_build_object('path', path, 'views', sum(n) filter (where kind = 'view'),
          'search', sum(n) filter (where kind = 'view' and src in ('google', 'naver', 'bing', 'daum', 'chatgpt', 'perplexity', 'claude', 'gemini')),
          'ai', sum(n) filter (where kind = 'view' and src in ('chatgpt', 'perplexity', 'claude', 'gemini')),
          'cta', sum(n) filter (where kind not in ('view', 'lead_guest', 'lead_owner')),
          'leads', sum(n) filter (where kind in ('lead_guest', 'lead_owner'))) x
        from seo_hits where day between d1 and d2 group by path) y(x)), '[]'::jsonb));
end $$;
grant execute on function public.seo_report(date, date) to authenticated;

create or replace function public.seo_leads_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.updated_by := actor_name(); return new;
end $$;
drop trigger if exists seo_leads_before on public.seo_leads;
create trigger seo_leads_before before update on public.seo_leads for each row execute function public.seo_leads_before();

-- ============================================================
-- 43. 📨 검색 문의 알림 + 📈 사장님 리포트
--  · 미입점 가게 페이지에서 손님 예약 문의 · 사장님 입점 신청이 들어오면 슬랙으로 바로 알려요 (알림 종류 'seo').
--    연락처는 슬랙에 보내지 않아요. 관리자 포털에서만 봐요.
--  · 사장님 페이지 '오늘' 화면에 "엉클데이에서 내 가게" 최근 30일 숫자를 보여 줘요.
--    (가게 조회 · 검색으로 들어온 수 · 상담 버튼 · 예약) — 개인 정보 없이 숫자만
-- universe18.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

update public.slack_cfg set events = array_append(events, 'seo') where id = 1 and not ('seo' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo'];

create or replace function public.slack_seo_lead() returns trigger
language plpgsql security definer set search_path = public as $$
declare cnm text; s text;
begin
  cnm := case new.city when 'danang' then '다낭' when 'nhatrang' then '나트랑' when 'hcm' then '호찌민' when 'hanoi' then '하노이' else new.city end;
  s := case new.src when 'google' then '구글' when 'naver' then '네이버' when 'chatgpt' then 'ChatGPT' when 'perplexity' then 'Perplexity' when 'gemini' then 'Gemini'
       when 'claude' then 'Claude' when 'kakao' then '카카오톡' when 'direct' then '직접' when 'internal' then '사이트 안' else new.src end;
  perform slack_send('seo',
    case new.kind when 'owner' then '🏪 사장님 입점 신청' else '💬 미입점 가게 예약 문의' end
    || ' · *' || coalesce(nullif(new.shop_name, ''), '가게 미상') || '*' || coalesce(' (' || cnm || ')', '')
    || case when new.kind = 'guest' then coalesce(E'\n📅 ' || nullif(new.visit_date, ''), '') || case when new.people > 0 then ' · ' || new.people || '명' else '' end else '' end
    || coalesce(' · ' || s || '에서 들어옴', '')
    || coalesce(E'\n> ' || left(replace(nullif(new.msg, ''), E'\n', ' '), 200), '')
    || E'\n<https://www.uncleday.com/admin.html|포털에서 연락처 보고 처리하기>');
  return new;
end $$;
drop trigger if exists slack_seo_lead on public.seo_leads;
create trigger slack_seo_lead after insert on public.seo_leads for each row execute function public.slack_seo_lead();

-- 사장님 리포트: 최근 30일 + 그 전 30일 (비교용)
create or replace function public.owner_report(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; p text := '/s/' || lower(shop) || '/';
  f constant text[] := array['google', 'naver', 'bing', 'daum', 'chatgpt', 'perplexity', 'claude', 'gemini'];
begin
  perform owner_check(shop);
  return (select jsonb_object_agg(k, v) from (
    select k || r.sfx k, v from (values ('', d - 29, d), ('_prev', d - 59, d - 30)) r(sfx, a, b),
    lateral (values
      ('views',   (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'view' and day between r.a and r.b)),
      ('consult', (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'consult' and day between r.a and r.b)),
      ('map',     (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'map' and day between r.a and r.b)),
      ('search',  (select coalesce(sum(n), 0) from seo_hits where path = p and kind = 'view' and src = any(f) and day between r.a and r.b)),
      ('bookings',(select count(*) from bookings where shop_id = shop and (created_at at time zone 'Asia/Ho_Chi_Minh')::date between r.a and r.b))
    ) x(k, v)) y);
end $$;
revoke all on function public.owner_report(text) from public, anon;
grant execute on function public.owner_report(text) to authenticated;

-- ============================================================
-- 44. 🗺️ 미입점 가게: 조회수 공개 · 숨기기
--  · 사장님용 베트남어 페이지(p/…/vi/)에 "최근 30일 조회수"를 보여 줘요.
--    미입점 가게(/p/…) 페이지 숫자만, 조회수 하나만 돌려줘요. 개인 정보 없음.
--  · 사장님이 원하지 않거나 정보가 틀린 가게는 관리자 포털에서 숨겨요.
--    숨긴 가게는 다음 자동 갱신(최대 3시간) 때 페이지 · 목록 · 사이트맵에서 빠져요.
-- universe19.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.seo_page_views(path text) returns int
language sql stable security definer set search_path = public as $$
  select coalesce(sum(n), 0)::int from seo_hits
  where seo_hits.path = lower(seo_page_views.path) and seo_hits.path ~ '^/p/[a-z]+/[a-z0-9-]+/$' and kind = 'view'
    and day >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 29 $$;
revoke all on function public.seo_page_views(text) from public;
grant execute on function public.seo_page_views(text) to anon, authenticated;

create table if not exists public.osm_hidden (
  ref        text primary key,          -- 오픈스트리트맵 id (예: n12345, w678)
  name       text,
  reason     text,
  created_at timestamptz not null default now(),
  created_by text
);
alter table public.osm_hidden enable row level security;
drop policy if exists "osm_hidden admin" on public.osm_hidden;
create policy "osm_hidden admin" on public.osm_hidden for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.osm_hidden to authenticated;

create or replace function public.osm_hidden_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.ref := lower(btrim(new.ref));
  if new.ref !~ '^[nwr][0-9]+$' then raise exception 'Bad id'; end if;
  new.created_by := actor_name(); return new;
end $$;
drop trigger if exists osm_hidden_before on public.osm_hidden;
create trigger osm_hidden_before before insert or update on public.osm_hidden for each row execute function public.osm_hidden_before();

-- 자동 갱신(깃허브)이 읽어 가는 숨김 목록: id 만
create or replace function public.osm_hidden_ids() returns text[]
language sql stable security definer set search_path = public as $$
  select coalesce(array_agg(ref order by ref), '{}') from osm_hidden $$;
revoke all on function public.osm_hidden_ids() from public;
grant execute on function public.osm_hidden_ids() to anon, authenticated;

-- ============================================================
-- 45. 🔗 링크로 가게 가져오기 (크롤링)
--  · 관리자가 포털에 링크(가게 홈페이지 · 가격표 · 블로그 등)를 넣으면
--    깃허브 자동 작업이 1시간 안에 그 페이지에서 사실 정보(이름 · 주소 · 영업시간 · 메뉴 가격)만 뽑아 와요.
--  · 관리자가 확인 · 수정하고 [게시]하면 다음 자동 갱신 때 미입점 가게 페이지처럼 사이트에 나와요.
--  · 깃허브는 '수집 열쇠'(토큰)로만 이 표에 접근해요. 열쇠는 포털에서 만들고(한 번만 보여요) 깃허브 Secrets 에 직접 넣어요.
-- universe20.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.crawl_jobs (
  id           bigserial primary key,
  url          text not null,
  city         text,
  kind         text,                         -- 마사지 · 스파 · 네일 · 뷰티 …
  status       text not null default 'pending' check (status in ('pending', 'done', 'error', 'published', 'rejected')),
  result       jsonb,                        -- 자동으로 뽑은 그대로
  data         jsonb,                        -- 관리자가 확인 · 고친 최종 내용 (게시용)
  err          text,
  created_by   text,
  updated_by   text,
  created_at   timestamptz not null default now(),
  crawled_at   timestamptz,
  published_at timestamptz
);
create index if not exists crawl_jobs_status_idx on public.crawl_jobs (status, created_at);
alter table public.crawl_jobs enable row level security;
drop policy if exists "crawl_jobs admin" on public.crawl_jobs;
create policy "crawl_jobs admin" on public.crawl_jobs for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.crawl_jobs to authenticated;
grant usage, select on sequence public.crawl_jobs_id_seq to authenticated;

create or replace function public.crawl_jobs_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then
    new.url := btrim(new.url);
    if new.url !~* '^https?://[^ ]+$' then raise exception '링크는 http:// 또는 https:// 로 시작해야 해요'; end if;
    new.created_by := actor_name();
  end if;
  new.updated_by := actor_name();
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists crawl_jobs_before on public.crawl_jobs;
create trigger crawl_jobs_before before insert or update on public.crawl_jobs for each row execute function public.crawl_jobs_before();

-- 수집 열쇠 (해시만 저장)
create table if not exists public.crawl_cfg (id int primary key default 1 check (id = 1), token_hash text, made_at timestamptz, made_by text);
alter table public.crawl_cfg enable row level security;
drop policy if exists "crawl_cfg admin" on public.crawl_cfg;
create policy "crawl_cfg admin" on public.crawl_cfg for select to authenticated using (is_admin());

create or replace function public.crawl_new_token() returns text
language plpgsql security definer set search_path = public as $$
declare t text := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
begin
  if not is_admin() then raise exception 'Admins only'; end if;
  insert into crawl_cfg (id, token_hash, made_at, made_by) values (1, encode(sha256(convert_to(t, 'UTF8')), 'hex'), now(), actor_name())
  on conflict (id) do update set token_hash = excluded.token_hash, made_at = now(), made_by = excluded.made_by;
  return t;
end $$;
revoke all on function public.crawl_new_token() from public, anon;
grant execute on function public.crawl_new_token() to authenticated;

create or replace function public.crawl_tok_ok(tok text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select token_hash = encode(sha256(convert_to(coalesce(tok, ''), 'UTF8')), 'hex') from crawl_cfg where id = 1 and token_hash is not null), false) $$;
revoke all on function public.crawl_tok_ok(text) from public, anon, authenticated;

-- 깃허브: 가져올 링크 목록
create or replace function public.crawl_pending(tok text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not crawl_tok_ok(tok) then raise exception 'Bad token'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'url', url, 'city', city, 'kind', kind) order by created_at)
                   from (select * from crawl_jobs where status = 'pending' order by created_at limit 20) x), '[]'::jsonb);
end $$;
revoke all on function public.crawl_pending(text) from public;
grant execute on function public.crawl_pending(text) to anon, authenticated;

-- 깃허브: 결과 저장
create or replace function public.crawl_result(tok text, job bigint, res jsonb, error text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not crawl_tok_ok(tok) then raise exception 'Bad token'; end if;
  update crawl_jobs set status = case when error is null or error = '' then 'done' else 'error' end,
    result = res, data = coalesce(data, res), err = nullif(left(error, 500), ''), crawled_at = now()
  where id = crawl_result.job and status = 'pending';
end $$;
revoke all on function public.crawl_result(text, bigint, jsonb, text) from public;
grant execute on function public.crawl_result(text, bigint, jsonb, text) to anon, authenticated;

-- 사이트 만들기: 게시된 것만 (어차피 공개 페이지가 될 내용)
create or replace function public.crawl_published() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'url', url, 'city', city, 'kind', kind, 'data', data, 'checked', to_char(coalesce(crawled_at, published_at), 'YYYY-MM-DD')) order by id), '[]'::jsonb)
  from crawl_jobs where status = 'published' and data is not null $$;
revoke all on function public.crawl_published() from public;
grant execute on function public.crawl_published() to anon, authenticated;

-- ============================================================
-- 46. 🔍 경쟁사 분석
--  · 포털에 경쟁 사이트 주소를 넣으면 깃허브 자동 작업이 그 사이트의 글 목록(사이트맵) · 글 제목 · 소제목만 읽어서
--    ① 어떤 검색어를 노리는지 ② 엉클데이에 그 검색어 페이지가 있는지 ③ 글에 나온 가게가 엉클데이에 있는지 알려 줘요.
--  · 글 내용은 저장하지 않아요 (제목 · 소제목 · 주소만). robots.txt 를 지켜요.
--  · universe21 의 crawl_jobs 를 같이 써요 (job = 'site').
-- universe21.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.crawl_jobs add column if not exists job text not null default 'shop';
do $$ begin
  alter table public.crawl_jobs add constraint crawl_jobs_job_chk check (job in ('shop', 'site'));
exception when duplicate_object then null; end $$;

create or replace function public.crawl_pending(tok text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not crawl_tok_ok(tok) then raise exception 'Bad token'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'url', url, 'city', city, 'kind', kind, 'job', job) order by created_at)
                   from (select * from crawl_jobs where status = 'pending' order by created_at limit 20) x), '[]'::jsonb);
end $$;

create or replace function public.crawl_published() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'url', url, 'city', city, 'kind', kind, 'data', data, 'checked', to_char(coalesce(crawled_at, published_at), 'YYYY-MM-DD')) order by id), '[]'::jsonb)
  from crawl_jobs where status = 'published' and data is not null and job = 'shop' $$;

-- 결과 저장: 새 job 열과 이름이 겹치지 않게 다시 만들어요
create or replace function public.crawl_result(tok text, job bigint, res jsonb, error text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not crawl_tok_ok(tok) then raise exception 'Bad token'; end if;
  update crawl_jobs set status = case when error is null or error = '' then 'done' else 'error' end,
    result = res, data = coalesce(data, res), err = nullif(left(error, 500), ''), crawled_at = now()
  where id = crawl_result.job and status = 'pending';
end $$;
revoke all on function public.crawl_result(text, bigint, jsonb, text) from public;
grant execute on function public.crawl_result(text, bigint, jsonb, text) to anon, authenticated;


-- ============================================================
-- 47. 📝 블로그 (우리 데이터로 만드는 글)
--  · 관리자가 검색어(예: 한시장 근처 마사지 추천)로 글을 만들면, 글의 '조건'(도시 · 장소 · 주제 · 시술)만 저장해요.
--  · 내용(업체 목록 · 거리 · 실제 가격 · 영업시간 · FAQ)은 매시간 자동 갱신 때 최신 업체 데이터로 다시 그려요.
--    그래서 가격이 바뀌어도 글이 저절로 최신이 돼요.
--  · 조건에 맞는 업체가 2곳보다 적으면 페이지를 만들지 않아요 (빈 글 = 구글 스팸 판정 위험).
-- universe22.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.blog_posts (
  id           bigserial primary key,
  slug         text unique,
  kw           text not null,               -- 노리는 검색어
  title        text,
  city         text,
  landmark     text,                        -- tools/landmarks.py 의 id
  topic        text,                        -- tools/topics.py 의 id
  treat        text,                        -- tools/treatments.py 의 id
  grp          text,                        -- spabody · beauty · clinic (비우면 마사지 · 스파)
  intro        text,                        -- 관리자가 쓴 첫 문단 (비우면 자동 문장)
  status       text not null default 'draft' check (status in ('draft', 'published')),
  from_url     text,                        -- 어느 경쟁사 글에서 주제를 얻었는지 (참고용, 페이지에는 안 나와요)
  created_by   text,
  updated_by   text,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  published_at timestamptz
);
alter table public.blog_posts enable row level security;
drop policy if exists "blog_posts admin" on public.blog_posts;
create policy "blog_posts admin" on public.blog_posts for all to authenticated using (is_admin()) with check (is_admin());
grant select, insert, update, delete on public.blog_posts to authenticated;
grant usage, select on sequence public.blog_posts_id_seq to authenticated;

create or replace function public.blog_posts_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.kw := btrim(new.kw);
  if length(new.kw) < 2 then raise exception '검색어를 적어 주세요'; end if;
  new.slug := nullif(btrim(lower(new.slug)), '');
  if new.slug is not null and new.slug !~ '^[a-z0-9-]{2,80}$' then raise exception '주소는 영어 소문자 · 숫자 · - 만 써요'; end if;
  if tg_op = 'INSERT' then new.created_by := actor_name(); end if;
  new.updated_by := actor_name(); new.updated_at := now();
  if new.status = 'published' and (tg_op = 'INSERT' or old.status <> 'published') then new.published_at := now(); end if;
  return new;
end $$;
drop trigger if exists blog_posts_before on public.blog_posts;
create trigger blog_posts_before before insert or update on public.blog_posts for each row execute function public.blog_posts_before();

-- 사이트 만들기: 게시된 글의 조건만 (공개 페이지가 될 내용)
create or replace function public.blog_published() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'kw', kw, 'title', title, 'city', city, 'landmark', landmark, 'topic', topic, 'treat', treat, 'grp', grp, 'intro', intro,
    'published', to_char(published_at, 'YYYY-MM-DD'), 'updated', to_char(updated_at, 'YYYY-MM-DD')) order by id), '[]'::jsonb)
  from blog_posts where status = 'published' $$;
revoke all on function public.blog_published() from public;
grant execute on function public.blog_published() to anon, authenticated;

-- ============================================================
-- 48. 🔎 엉클데이 서치 콘솔 — 페이지별 구글 색인 상태
--  · Edge Function gsc 가 구글 'URL 검사'로 사이트맵의 페이지를 매시간 70개씩 확인해서 여기에 적어요 (하루 구글 한도 2,000건 안).
--  · 관리자 포털 '🔎 엉클데이 서치 콘솔'에서 색인됨 / 안 됨 / 확인 전을 페이지 종류별로 봐요.
--  · 쓰기는 gsc 기능(서비스 키)만 해요. 관리자는 읽기만.
-- universe23.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.seo_index (
  url         text primary key,
  kind        text,                 -- 업체 · 도시 · 주제 · 가격 · 가이드 · 미입점 · 블로그 · 영어 …
  verdict     text,                 -- PASS · NEUTRAL · FAIL (구글 판정)
  coverage    text,                 -- 예: Submitted and indexed / Discovered - currently not indexed
  indexing    text,
  fetch_state text,
  robots      text,
  canonical   text,
  last_crawl  timestamptz,
  checked_at  timestamptz,
  in_sitemap  boolean not null default true,
  err         text
);
create index if not exists seo_index_checked_idx on public.seo_index (checked_at nulls first);
alter table public.seo_index enable row level security;
drop policy if exists "seo_index admin read" on public.seo_index;
create policy "seo_index admin read" on public.seo_index for select to authenticated using (is_admin());
grant select on public.seo_index to authenticated;

-- gsc 기능이 수집 열쇠(깃허브 CRAWL_TOKEN)로 불렸는지 확인할 때 써요 (서비스 키로만 호출)
create or replace function public.crawl_tok_check(tok text) returns boolean
language sql stable security definer set search_path = public as $$ select crawl_tok_ok(tok) $$;
revoke all on function public.crawl_tok_check(text) from public, anon, authenticated;
grant execute on function public.crawl_tok_check(text) to service_role;
-- ============================================================
-- 49. ⭐ 구글에도 후기 남기기
--  · 손님이 엉클데이 후기를 쓴 뒤 [⭐ 구글에도 남기기]를 누르면, 쓴 글이 복사되고 그 가게의 구글 후기 창이 열려요.
--    (구글은 다른 사이트가 대신 후기를 올리는 걸 허락하지 않아서, 손님이 직접 붙여 넣어요)
--  · 누른 수를 seo_hits(kind = 'grv')로 세고, 사장님 리포트에 '구글 후기 버튼' 숫자로 보여 줘요.
--  · 구글 정책: 별점과 상관없이 모든 손님에게 똑같이 보여 주고, 구글 후기에는 보상을 걸지 않아요.
-- universe24.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.seo_hit(path text, src text, kind text) returns void
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; p text; s text; k text;
begin
  p := lower(left(coalesce(seo_hit.path, ''), 160));
  if p !~ '^/(c|en|p|s)/[a-z0-9/_-]*$' then return; end if;
  s := left(regexp_replace(lower(coalesce(seo_hit.src, '')), '[^a-z0-9_.-]', '', 'g'), 24); if s = '' then s := 'direct'; end if;
  k := lower(coalesce(seo_hit.kind, ''));
  if k not in ('view', 'book', 'shop', 'guide', 'lead_guest', 'lead_owner', 'kakao', 'map', 'grv') then return; end if;
  insert into seo_hits (day, path, src, kind, n) values (d, p, s, k, 1)
  on conflict (day, path, src, kind) do update set n = seo_hits.n + 1;
end $$;
revoke all on function public.seo_hit(text, text, text) from public;
grant execute on function public.seo_hit(text, text, text) to anon, authenticated;

create or replace function public.owner_report(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; p text := '/s/' || lower(shop) || '/';
  f constant text[] := array['google', 'naver', 'bing', 'daum', 'chatgpt', 'perplexity', 'claude', 'gemini'];
begin
  perform owner_check(shop);
  return (select jsonb_object_agg(k, v) from (
    select k || r.sfx k, v from (values ('', d - 29, d), ('_prev', d - 59, d - 30)) r(sfx, a, b),
    lateral (values
      ('views',   (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'view' and day between r.a and r.b)),
      ('consult', (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'consult' and day between r.a and r.b)),
      ('map',     (select coalesce(sum(n), 0) from stats_daily where shop_id = shop and kind = 'map' and day between r.a and r.b)),
      ('search',  (select coalesce(sum(n), 0) from seo_hits where path = p and kind = 'view' and src = any(f) and day between r.a and r.b)),
      ('grv',     (select coalesce(sum(n), 0) from seo_hits where path = p and kind = 'grv' and day between r.a and r.b)),
      ('bookings',(select count(*) from bookings where shop_id = shop and (created_at at time zone 'Asia/Ho_Chi_Minh')::date between r.a and r.b))
    ) x(k, v)) y);
end $$;
revoke all on function public.owner_report(text) from public, anon;
grant execute on function public.owner_report(text) to authenticated;

-- ============================================================
-- 50. 💬 사이트 채팅 → 슬랙 알림 놓치지 않기
--  · 손님이 연달아 보낸 메시지도 하나씩 모두 슬랙으로 보내요 (예전엔 3분 안의 두 번째 메시지부터 생략)
--  · 알림에 손님 언어 표시와 '관리자에서 답장하기' 링크를 붙여요
--  · 채널은 관리자 → 설정 → 슬랙 알림에서 '💬 사이트 채팅' 줄에 새 채널의 웹후크 주소를 넣어요
-- universe25.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
      || ' · ' || case th.lang when 'en' then '🇬🇧' when 'vi' then '🇻🇳' else '🇰🇷' end
      || E'\n> ' || replace(left(body, 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat|👉 관리자에서 답장하기>');
  end if;
  return chat_view(th, 0);
end $$;
revoke all on function public.chat_send(text, text, text, text, text, text, text) from public;
grant execute on function public.chat_send(text, text, text, text, text, text, text) to anon, authenticated;
update public.slack_cfg set events = array_append(events, 'chat') where id = 1 and not ('chat' = any(events));
-- ============================================================
-- 51. 👷 직원 권한 나누기 — '현장 영업 직원(field)'
--  · 관리자(full): 지금처럼 전부.
--  · 현장 영업 직원(field): 업체 정보 · 가격 · 사진 입력, 업체 영업 보드, 링크 · QR, 영업 매뉴얼만.
--    예약 · 손님 · 채팅 · 정산 · 후기 · 유니버스 · 계약서 · 사장님 계정 · 설정은 화면도 데이터도 잠겨요.
--  · 직원은 '게시' · '엉클 인증 배지' · '입점 확인 완료'를 바꿀 수 없어요 (새 업체는 숨김으로 만들어지고, 관리자가 확인 후 게시).
--  · 직원 추가: 관리자 → ⚙️ 계정 → 관리자 목록에서 이메일 추가할 때 '현장 영업 직원'을 고르기.
-- universe26.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.admins add column if not exists role text not null default 'full';
alter table public.admins drop constraint if exists admins_role_chk;
alter table public.admins add constraint admins_role_chk check (role in ('full', 'field'));
alter table public.admin_emails add column if not exists role text not null default 'full';
alter table public.admin_emails drop constraint if exists admin_emails_role_chk;
alter table public.admin_emails add constraint admin_emails_role_chk check (role in ('full', 'field'));

-- 관리자(전부 볼 수 있는 사람)만 true — 기존 모든 잠금(RLS · 기능)이 이걸 써요
create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid() and role = 'full')
$$;
-- 관리자 + 현장 영업 직원
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from admins where user_id = auth.uid())
$$;
create or replace function public.my_role() returns text
language sql stable security definer set search_path = public as $$
  select role from admins where user_id = auth.uid()
$$;
revoke all on function public.is_staff(), public.my_role() from public, anon;
grant execute on function public.is_staff(), public.my_role() to authenticated;

-- 처음 로그인: 이메일 목록에 적힌 권한으로 들어와요
create or replace function public.claim_admin() returns boolean
language plpgsql security definer set search_path = public as $$
declare em text := lower(coalesce(auth.jwt() ->> 'email', '')); r text;
begin
  if auth.uid() is null then return false; end if;
  if exists (select 1 from admins where user_id = auth.uid()) then return true; end if;
  if not exists (select 1 from admins) then
    insert into admins (user_id, email, role) values (auth.uid(), em, 'full') on conflict do nothing; return true;
  end if;
  select role into r from admin_emails where lower(email) = em;
  if r is not null then
    insert into admins (user_id, email, role) values (auth.uid(), em, r) on conflict do nothing; return true;
  end if;
  return false;
end $$;

-- 관리자가 직원 권한 바꾸기 (이미 들어온 사람 + 이메일 목록 둘 다)
create or replace function public.admin_set_role(em text, r text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if r not in ('full', 'field') then raise exception '권한 이름이 이상해요'; end if;
  if lower(em) = lower(coalesce(auth.jwt() ->> 'email', '')) and r <> 'full' then raise exception '내 권한은 내릴 수 없어요'; end if;
  update admins set role = r where lower(email) = lower(em);
  update admin_emails set role = r where lower(email) = lower(em);
end $$;
revoke all on function public.admin_set_role(text, text) from public, anon;
grant execute on function public.admin_set_role(text, text) to authenticated;

-- ---- 현장 영업 직원이 쓸 수 있는 것 ----
-- 업체: 보기 · 추가 · 고치기 (지우기 X). 게시 상태는 못 바꿔요.
drop policy if exists staff_read on public.shops;
drop policy if exists staff_insert on public.shops;
drop policy if exists staff_update on public.shops;
create policy staff_read   on public.shops for select to authenticated using (public.is_staff());
create policy staff_insert on public.shops for insert to authenticated with check (public.is_staff());
create policy staff_update on public.shops for update to authenticated using (public.is_staff()) with check (public.is_staff());
create or replace function public.shops_field_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if public.is_staff() and not public.is_admin() then
    -- 게시 · 엉클 인증 배지 · 입점 확인 완료는 관리자만 바꿔요
    if tg_op = 'INSERT' then new.published := false; new.data := coalesce(new.data, '{}'::jsonb) - 'best' - 'verified';
    else new.published := old.published;
      new.data := (coalesce(new.data, '{}'::jsonb) - 'best' - 'verified') || jsonb_strip_nulls(jsonb_build_object('best', old.data -> 'best', 'verified', old.data -> 'verified'));
    end if;
  end if;
  return new;
end $$;
drop trigger if exists shops_field_guard on public.shops;
create trigger shops_field_guard before insert or update on public.shops for each row execute function public.shops_field_guard();

-- 업체 영업 보드: 보기 · 추가 · 단계 옮기기 (지우기 X)
drop policy if exists staff_read on public.leads;
drop policy if exists staff_insert on public.leads;
drop policy if exists staff_update on public.leads;
create policy staff_read   on public.leads for select to authenticated using (public.is_staff());
create policy staff_insert on public.leads for insert to authenticated with check (public.is_staff());
create policy staff_update on public.leads for update to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists staff_read on public.lead_logs;
drop policy if exists staff_insert on public.lead_logs;
create policy staff_read   on public.lead_logs for select to authenticated using (public.is_staff());
create policy staff_insert on public.lead_logs for insert to authenticated with check (public.is_staff());

-- 팀원 이름 (담당자 표시용) · 링크 유입 숫자
drop policy if exists staff_read on public.admins;
create policy staff_read on public.admins for select to authenticated using (public.is_staff());
drop policy if exists "seo_hits staff" on public.seo_hits;
create policy "seo_hits staff" on public.seo_hits for select to authenticated using (public.is_staff());

-- 업체 사진 올리기 (공개 사진 보관함만 · 지우기 X)
drop policy if exists "uncleday staff images" on storage.objects;
create policy "uncleday staff images" on storage.objects for insert to authenticated with check (bucket_id = 'images' and public.is_staff());
drop policy if exists "uncleday staff images upd" on storage.objects;
create policy "uncleday staff images upd" on storage.objects for update to authenticated using (bucket_id = 'images' and public.is_staff()) with check (bucket_id = 'images' and public.is_staff());
-- ============================================================
-- 52. ✍️ 블로그 정보 본문 — 검색어 주제 자체를 설명하는 글 (AI 초안 → 사람이 확인 · 고친 뒤 게시)
--  · blog_posts 에 본문(body) · 자주 묻는 질문(faq) 칸을 더해요
--  · 사이트 글은 '정보 본문 → 관련 업체 목록' 순서로 만들어져요
-- universe27.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================
alter table public.blog_posts add column if not exists body text;
alter table public.blog_posts add column if not exists faq jsonb not null default '[]'::jsonb;

create or replace function public.blog_published() returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'slug', slug, 'kw', kw, 'title', title, 'city', city, 'landmark', landmark, 'topic', topic, 'treat', treat, 'grp', grp, 'intro', intro,
    'body', body, 'faq', faq,
    'published', to_char(published_at, 'YYYY-MM-DD'), 'updated', to_char(updated_at, 'YYYY-MM-DD')) order by id), '[]'::jsonb)
  from blog_posts where status = 'published' $$;
revoke all on function public.blog_published() from public;
grant execute on function public.blog_published() to anon, authenticated;


-- ============================================================
-- 52. 💬 슬랙 채팅 알림 → 그 손님 대화창으로 바로 열기
--  · 슬랙 알림의 '👉 이 대화 열기' 링크가 관리자 페이지의 그 손님 대화를 바로 열어요 (#chat/대화번호)
-- universe28.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
      || ' · ' || case th.lang when 'en' then '🇬🇧' when 'vi' then '🇻🇳' else '🇰🇷' end
      || E'\n> ' || replace(left(body, 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  end if;
  return chat_view(th, 0);
end $$;


-- ============================================================
-- 53. 🟢 네이버 · 다음 · 빙 검색어 세기
--  · 네이버 서치어드바이저는 구글처럼 숫자를 가져오는 연결(API)이 없어서,
--    손님이 네이버 · 다음 · 빙 검색 결과에서 우리 페이지를 눌러 들어올 때 '무슨 말로 검색했는지'를 우리가 직접 세요.
--  · 검색어 · 날짜 · 들어온 페이지 · 횟수만 저장해요 (이름 · IP · 기기 정보 없음). 검색엔진이 검색어를 넘겨줄 때만 잡혀요.
--  · 관리자만 볼 수 있어요.
-- universe29.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.seo_kw (
  day date not null,
  src text not null,
  q text not null,
  path text not null,
  n integer not null default 0,
  primary key (day, src, q, path)
);
alter table public.seo_kw enable row level security;
drop policy if exists "seo_kw admin" on public.seo_kw;
create policy "seo_kw admin" on public.seo_kw for select to authenticated using (public.is_admin());

create or replace function public.seo_kw_hit(q text, src text, path text) returns void
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; k text; s text; p text;
begin
  k := left(lower(regexp_replace(btrim(coalesce(q, '')), '\s+', ' ', 'g')), 80);
  s := lower(coalesce(src, ''));
  p := left(coalesce(path, '/'), 200);
  if length(k) < 1 or s not in ('naver', 'daum', 'bing') or p !~ '^/' then return; end if;
  -- 이상하게 많이 들어오면(도배) 그날은 그만 세요
  if (select count(*) from seo_kw where day = d) > 3000 then return; end if;
  insert into seo_kw (day, src, q, path, n) values (d, s, k, p, 1)
  on conflict on constraint seo_kw_pkey do update set n = seo_kw.n + 1;
end $$;
revoke all on function public.seo_kw_hit(text, text, text) from public;
grant execute on function public.seo_kw_hit(text, text, text) to anon, authenticated;


-- ============================================================
-- 54. 💰 결제 확인 페이백 (샵백처럼)
--  · 다녀온 손님이 예약확인증에서 '받은 시술 · 결제한 금액 · 영수증 사진(선택)'을 알려 주면
--    결제 금액의 3%를 엉클데이 포인트로 쌓아 줘요. (로그인한 손님만 — 포인트가 계정에 쌓여요)
--  · 업체가 적은 결제 금액과 같으면 바로 확정, 다르면 관리자가 확인한 뒤 확정해요.
--    업체가 아직 금액을 안 적었으면 '업체 확인 기다림' → 업체가 적는 순간 자동으로 다시 비교해요.
--  · 관리자: 손님 금액이 맞으면 예약의 결제 금액도 그 금액으로 바꿀 수 있어요 (= 수수료도 그 금액 기준).
--  · 포인트는 이번엔 쌓기만 해요 (쓰는 방법은 다음 단계).
--  · 영수증 사진은 비공개 보관함(receipts)에 — 손님 본인과 관리자만 볼 수 있어요.
-- universe30.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.paybacks (
  id          uuid primary key default gen_random_uuid(),
  booking_id  uuid not null unique references public.bookings(id) on delete cascade,
  user_id     uuid not null,
  amount      bigint not null check (amount > 0),          -- 손님이 알려 준 결제 금액 (동)
  items       text,                                        -- 손님이 적은 받은 시술
  receipt     text,                                        -- 영수증 사진 경로 (receipts 보관함)
  shop_amount bigint,                                      -- 비교할 때의 업체 금액
  final_amount bigint,                                     -- 포인트 기준 금액 (확정 때)
  points      bigint not null default 0,
  status      text not null default 'wait' check (status in ('wait', 'review', 'ok', 'no')),
  -- wait: 업체 금액 기다림 · review: 금액이 달라서 관리자 확인 · ok: 확정 · no: 안 됨
  note        text,                                        -- 관리자 메모 (손님에게도 보여요)
  decided_by  text,
  decided_at  timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists paybacks_user on public.paybacks (user_id);
alter table public.paybacks enable row level security;
drop policy if exists "paybacks admin" on public.paybacks;
create policy "paybacks admin" on public.paybacks for select to authenticated using (public.is_admin());

create or replace function public.payback_rate() returns numeric language sql immutable as $$ select 0.03::numeric $$;

-- 업체 금액과 비교해서 상태 정하기 (차이 1,000동 이하는 같은 금액으로 봐요)
create or replace function public.payback_eval(p public.paybacks) returns public.paybacks
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if p.status in ('ok', 'no') then return p; end if;
  select * into b from bookings where id = p.booking_id;
  p.shop_amount := b.paid_amount;
  if b.paid_amount is null then p.status := 'wait';
  elsif abs(b.paid_amount - p.amount) <= 1000 then
    p.status := 'ok'; p.final_amount := b.paid_amount; p.points := floor(b.paid_amount * payback_rate());
    p.decided_by := 'auto'; p.decided_at := now();
  else p.status := 'review';
  end if;
  return p;
end $$;

-- 손님: 결제 금액 알려 주기 (확정 전이면 고칠 수 있어요)
create or replace function public.payback_submit(t text, amt bigint, items text default null, receipt text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; p paybacks; uid uuid := auth.uid();
begin
  if uid is null then raise exception '로그인해야 포인트를 받을 수 있어요'; end if;
  select * into b from bookings where customer_token = t;
  if b.id is null then raise exception '예약을 찾지 못했어요'; end if;
  if b.user_id is not null and b.user_id <> uid then raise exception '이 예약을 한 계정으로 로그인해 주세요'; end if;
  if b.status in ('cancelled', 'rejected', 'requested', 'reschedule') then raise exception '다녀온 예약만 알려 줄 수 있어요'; end if;
  if b.status <> 'visited' and b.status <> 'settled' and b.customer_visit_at is null and (b.visit_date is null or b.visit_date > (now() at time zone 'Asia/Ho_Chi_Minh')::date) then
    raise exception '방문한 뒤에 알려 주세요';
  end if;
  if amt is null or amt < 1000 or amt > 1000000000 then raise exception '결제 금액을 확인해 주세요'; end if;
  if receipt is not null and receipt !~ ('^' || uid::text || '/[A-Za-z0-9._-]+$') then receipt := null; end if;
  if b.user_id is null then update bookings set user_id = uid where id = b.id; end if;   -- 내 예약 목록에도 연결
  select * into p from paybacks where booking_id = b.id;
  if p.id is not null and p.status in ('ok', 'no') then raise exception '이미 확인이 끝났어요'; end if;
  if p.id is null then
    insert into paybacks (booking_id, user_id, amount, items, receipt) values (b.id, uid, amt, left(btrim(payback_submit.items), 300), payback_submit.receipt) returning * into p;
  else
    update paybacks set amount = amt, items = left(btrim(payback_submit.items), 300), receipt = coalesce(payback_submit.receipt, paybacks.receipt), updated_at = now()
    where id = p.id returning * into p;
  end if;
  p := payback_eval(p);
  update paybacks set status = p.status, shop_amount = p.shop_amount, final_amount = p.final_amount, points = p.points, decided_by = p.decided_by, decided_at = p.decided_at
  where id = p.id;
  if p.status = 'review' then
    perform slack_send('customer', '💰 결제 확인 금액이 달라요 · ' || coalesce(b.shop_name, '') || ' (' || b.code || ')'
      || E'\n손님 ' || to_char(amt, 'FM999,999,999') || '동 / 업체 ' || to_char(b.paid_amount, 'FM999,999,999') || '동'
      || E'\n<https://www.uncleday.com/admin.html#home/payback|👉 관리자에서 확인하기>');
  end if;
  return payback_get(t);
end $$;

-- 손님: 이 예약의 페이백 상태 + 내 포인트 합계
create or replace function public.payback_get(t text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; p paybacks; uid uuid := auth.uid();
begin
  select * into b from bookings where customer_token = t;
  if b.id is null then return null; end if;
  select * into p from paybacks where booking_id = b.id;
  return jsonb_build_object(
    'rate', payback_rate(),
    'mine', p.id is not null and uid is not null and p.user_id = uid,
    'other', p.id is not null and (uid is null or p.user_id <> uid),
    'status', case when p.id is not null and uid is not null and p.user_id = uid then p.status end,
    'amount', case when p.user_id = uid then p.amount end,
    'items', case when p.user_id = uid then p.items end,
    'receipt', case when p.user_id = uid then p.receipt is not null end,
    'points', case when p.user_id = uid then p.points end,
    'note', case when p.user_id = uid then p.note end,
    'total', case when uid is not null then (select coalesce(sum(points), 0) from paybacks where user_id = uid and status = 'ok') end,
    'waiting', case when uid is not null then (select count(*) from paybacks where user_id = uid and status in ('wait', 'review')) end);
end $$;

-- 손님: 내 포인트 (계정 화면)
create or replace function public.my_points() returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'total', (select coalesce(sum(points), 0) from paybacks where user_id = auth.uid() and status = 'ok'),
    'list', coalesce((select jsonb_agg(jsonb_build_object('shop', b.shop_name, 'date', b.visit_date, 'amount', coalesce(p.final_amount, p.amount), 'points', p.points,
      'est', floor(p.amount * payback_rate()), 'status', p.status, 't', b.customer_token) order by p.created_at desc)
      from paybacks p join bookings b on b.id = p.booking_id where p.user_id = auth.uid()), '[]'::jsonb))
$$;

-- 관리자: 확정 · 안 됨 (금액 고치기 + 예약 결제 금액도 바꾸기)
create or replace function public.admin_payback_decide(pid uuid, st text, amt bigint default null, note text default null, fix_booking boolean default false) returns void
language plpgsql security definer set search_path = public as $$
declare p paybacks; b bookings;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if st not in ('ok', 'no', 'review') then raise exception '상태 이름이 이상해요'; end if;
  select * into p from paybacks where id = pid; if p.id is null then raise exception '없는 요청이에요'; end if;
  select * into b from bookings where id = p.booking_id;
  if st = 'ok' then
    amt := coalesce(amt, b.paid_amount, p.amount);
    if amt is null or amt <= 0 then raise exception '금액을 확인해 주세요'; end if;
    if fix_booking and b.paid_amount is distinct from amt then
      if b.status = 'settled' then raise exception '정산이 끝난 예약은 결제 금액을 바꿀 수 없어요'; end if;
      update bookings set paid_amount = amt, status = case when status in ('confirmed', 'noshow') then 'visited' else status end where id = b.id;
    end if;
    update paybacks set status = 'ok', final_amount = amt, points = floor(amt * payback_rate()), shop_amount = b.paid_amount,   -- 고치기 전 업체 금액을 남겨요 (손님 덕분에 드러난 금액 계산용)
      note = nullif(btrim(admin_payback_decide.note), ''), decided_by = coalesce(auth.jwt() ->> 'email', 'admin'), decided_at = now(), updated_at = now() where id = pid;
  else
    update paybacks set status = st, points = 0, final_amount = null, note = nullif(btrim(admin_payback_decide.note), ''),
      decided_by = case when st = 'no' then coalesce(auth.jwt() ->> 'email', 'admin') end, decided_at = case when st = 'no' then now() end, updated_at = now() where id = pid;
  end if;
end $$;

-- 업체(또는 관리자)가 결제 금액을 적거나 고치면, 기다리던 페이백을 자동으로 다시 비교해요
create or replace function public.paybacks_on_paid() returns trigger
language plpgsql security definer set search_path = public as $$
declare p paybacks;
begin
  if new.paid_amount is distinct from old.paid_amount then
    select * into p from paybacks where booking_id = new.id and status in ('wait', 'review');
    if p.id is not null then
      p := payback_eval(p);
      update paybacks set status = p.status, shop_amount = p.shop_amount, final_amount = p.final_amount, points = p.points, decided_by = p.decided_by, decided_at = p.decided_at, updated_at = now()
      where id = p.id;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists paybacks_on_paid on public.bookings;
create trigger paybacks_on_paid after update of paid_amount on public.bookings for each row execute function public.paybacks_on_paid();

revoke all on function public.payback_eval(public.paybacks) from public, anon, authenticated;
revoke all on function public.payback_submit(text, bigint, text, text) from public, anon;
grant execute on function public.payback_submit(text, bigint, text, text) to authenticated;
revoke all on function public.payback_get(text) from public;
grant execute on function public.payback_get(text) to anon, authenticated;
revoke all on function public.my_points() from public, anon;
grant execute on function public.my_points() to authenticated;
revoke all on function public.admin_payback_decide(uuid, text, bigint, text, boolean) from public, anon;
grant execute on function public.admin_payback_decide(uuid, text, bigint, text, boolean) to authenticated;

-- 영수증 사진: 비공개 보관함 · 손님은 자기 폴더(사용자 번호/)에만 올리고 볼 수 있어요 · 관리자는 전부
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('receipts', 'receipts', false, 8388608, array['image/png', 'image/jpeg', 'image/webp', 'image/heic', 'image/heif'])
on conflict (id) do update set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
drop policy if exists "uncleday receipts own" on storage.objects;
create policy "uncleday receipts own" on storage.objects for insert to authenticated
  with check (bucket_id = 'receipts' and (storage.foldername(name))[1] = auth.uid()::text);
drop policy if exists "uncleday receipts read" on storage.objects;
create policy "uncleday receipts read" on storage.objects for select to authenticated
  using (bucket_id = 'receipts' and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()));


-- ============================================================
-- 55. 🌐 채팅 자동 번역 (채널톡처럼)
--  · 손님이 러시아어 · 일본어 등 어떤 말로 써도, 담당자는 내가 고른 말(한국어 · 베트남어 · 영어)로 봐요.
--  · 담당자가 한국어로 답하면 손님 말로 바꿔서 보내요. 손님에게는 번역된 글만 보이고, 담당자는 내가 쓴 원문을 봐요.
--  · 번역은 Edge Function 'chat-tr' (Claude) 이 하고, 한 번 번역한 건 여기에 저장해서 다시 돈이 들지 않아요.
-- universe31.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

alter table public.chat_messages add column if not exists src_lang text;              -- 이 메시지가 쓰인 말 (손님 글: 감지한 말 · 담당자 글: 손님에게 보낸 말)
alter table public.chat_messages add column if not exists tr jsonb not null default '{}'::jsonb;   -- 담당자용 번역 {"ko": "...", "vi": "..."}
alter table public.chat_messages add column if not exists orig text;                  -- 담당자가 실제로 쓴 글 (번역해서 보낸 경우)
alter table public.chat_messages add column if not exists orig_lang text;

-- 관리자: 번역 결과 저장 (손님 글을 담당자 말로)
create or replace function public.admin_chat_tr_save(mid bigint, src text, lang text, txt text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if lang !~ '^[a-z]{2}(-[A-Z]{2})?$' then raise exception '언어 코드가 이상해요'; end if;
  update chat_messages set src_lang = coalesce(nullif(left(src, 8), ''), src_lang),
    tr = tr || jsonb_build_object(lang, left(coalesce(txt, ''), 2000))
  where id = mid;
end $$;

-- 관리자: 번역해서 답장 (손님에게는 body = 번역문, 담당자에게는 orig = 내가 쓴 글)
create or replace function public.chat_reply_tr(thread uuid, body text, orig text, orig_lang text, to_lang text) returns void
language plpgsql security definer set search_path = public as $$
declare mid bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform chat_reply(thread, body);
  select max(id) into mid from chat_messages where thread_id = thread and sender = 'admin';
  update chat_messages set orig = left(chat_reply_tr.orig, 2000), orig_lang = left(chat_reply_tr.orig_lang, 8), src_lang = left(to_lang, 8)
  where id = mid;
end $$;

revoke all on function public.admin_chat_tr_save(bigint, text, text, text) from public, anon;
grant execute on function public.admin_chat_tr_save(bigint, text, text, text) to authenticated;
revoke all on function public.chat_reply_tr(uuid, text, text, text, text) from public, anon;
grant execute on function public.chat_reply_tr(uuid, text, text, text, text) to authenticated;

-- 손님 화면: 번역해서 보낸 답장에는 '🌐 자동 번역' 표시를 붙일 수 있게 (담당자 원문은 손님에게 보내지 않아요)
create or replace function public.chat_view(th public.chat_threads, since bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when th.id is null then jsonb_build_object('token', null, 'messages', '[]'::jsonb) else jsonb_build_object(
    'token', th.token, 'name', th.name, 'contact', th.contact, 'booking', (select code from bookings where id = th.booking_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.sender, 'body', m.body, 'at', m.created_at, 'auto', m.orig is not null) order by m.id)
                          from chat_messages m where m.thread_id = th.id and m.id > coalesce(since, 0)), '[]'::jsonb),
    'unread', (select count(*) from chat_messages m where m.thread_id = th.id and m.sender = 'admin' and m.created_at > coalesce(th.guest_seen_at, 'epoch'))) end
$$;
revoke all on function public.chat_view(public.chat_threads, bigint) from public, anon, authenticated;


-- ============================================================
-- 56. 🌐 손님 사이트 다국어 (일본어 · 중국어 간체/번체 · 러시아어 · 프랑스어 · 독일어 · 스페인어 · 힌디어 · 태국어 · 인도네시아어)
--  · 한국어 · 영어 · 베트남어는 직접 번역해 둔 그대로 쓰고, 나머지 10개 언어는 AI(Claude)로 번역해 여기에 저장해요.
--  · 관리자 → 포털 → 🌐 다국어 번역에서 [빠진 번역 모두 만들기]를 누르면 채워져요 (Edge Function 'i18n-tr').
--  · 누구나 읽을 수 있어요 (손님 화면이 읽어야 하니까) · 쓰기는 관리자만.
--  · key: 'ui' 화면 문구 · 'site' 지역/카테고리 등 · 'shop:<업체 id>' 업체 내용 / src_hash: 원문이 바뀌었는지 비교용
-- universe32.sql 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ============================================================

create table if not exists public.i18n_tr (
  key        text not null,
  lang       text not null check (lang ~ '^[a-z]{2}(-[A-Z]{2})?$'),
  tr         jsonb not null default '{}'::jsonb,
  src_hash   text,
  model      text,
  updated_at timestamptz not null default now(),
  primary key (key, lang)
);
alter table public.i18n_tr enable row level security;
drop policy if exists "i18n_tr read" on public.i18n_tr;
create policy "i18n_tr read" on public.i18n_tr for select to anon, authenticated using (true);
drop policy if exists "i18n_tr admin" on public.i18n_tr;
create policy "i18n_tr admin" on public.i18n_tr for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select on public.i18n_tr to anon, authenticated;
grant insert, update, delete on public.i18n_tr to authenticated;


-- 새 언어(일본어 · 러시아어 등)로 예약한 손님에게는 예약 진행 메시지를 영어로 보내요 (예전엔 한국어로 갔어요)
-- 채팅 담당자는 🌐 자동 번역으로 손님 말로 답할 수 있어요. 슬랙 알림에는 그 나라 국기가 붙어요.
create or replace function public.chat_fmt(b public.bookings) returns text
language sql stable set search_path = public as $$
  select case case when b.lang is null or b.lang in ('ko', 'vi') then coalesce(b.lang, 'ko') else 'en' end
    when 'en' then coalesce(to_char(b.visit_date, 'Dy, Mon DD'), '-') || ' ' || coalesce(b.visit_time, '')
    when 'vi' then coalesce(to_char(b.visit_date, 'DD/MM'), '-') || ' ' || coalesce(b.visit_time, '')
    else coalesce(to_char(b.visit_date, 'FMMM/FMDD') || '(' || (array['일','월','화','수','목','금','토'])[extract(dow from b.visit_date)::int + 1] || ')', '-') || ' ' ||
         coalesce(case when b.visit_time ~ '^\d{2}:\d{2}$' then (case when left(b.visit_time, 2)::int < 12 then '오전 ' else '오후 ' end) ||
           (case when left(b.visit_time, 2)::int % 12 = 0 then 12 else left(b.visit_time, 2)::int % 12 end)::text || ':' || right(b.visit_time, 2) end, b.visit_time, '')
  end
$$;

create or replace function public.chat_booking_msg(b public.bookings, kind text) returns text
language plpgsql stable set search_path = public as $$
declare l text := case when b.lang is null or b.lang in ('ko', 'vi') then coalesce(b.lang, 'ko') else 'en' end; link text := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
        d text := chat_fmt(b); s text := coalesce(b.shop_name, ''); offers text;
begin
  select string_agg(x.n::text || ') ' ||
           chat_fmt(jsonb_populate_record(b, jsonb_build_object('visit_date', x.o ->> 'date', 'visit_time', x.o ->> 'time'))), E'\n' order by x.n)
    into offers from jsonb_array_elements(coalesce(b.offer_times, '[]'::jsonb)) with ordinality as x(o, n);
  if kind = 'new' then return case l
    when 'en' then '📥 We got your booking request (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWe''re checking with the shop now and will confirm shortly. Ask us anything here.'
    when 'vi' then '📥 Đã nhận yêu cầu đặt lịch (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nChúng tôi đang kiểm tra với cơ sở và sẽ sớm xác nhận. Có câu hỏi cứ nhắn tại đây.'
    else '📥 예약 요청을 받았어요 (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n업체에 바로 확인하고 신속하게 확정 안내드릴게요. 궁금한 점은 여기로 편하게 물어보세요.' end;
  elsif kind = 'confirmed' then return case l
    when 'en' then '✅ Your booking is confirmed! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWhen you arrive, show your voucher and tap 📍 Check in.\n' || link
    when 'vi' then '✅ Lịch hẹn đã được xác nhận! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nKhi đến, hãy đưa phiếu và bấm 📍 Check-in.\n' || link
    else '✅ 예약이 확정됐어요! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요.\n' || link end;
  elsif kind = 'reschedule' then return case l
    when 'en' then '🔁 Sorry, the shop can''t take ' || d || E' 🙏\nAvailable times:\n' || coalesce(offers, '-') || E'\nTap the one you want on your voucher, or reply here.\n' || link
    when 'vi' then '🔁 Xin lỗi, cơ sở không nhận được ' || d || E' 🙏\nGiờ có thể nhận:\n' || coalesce(offers, '-') || E'\nBấm chọn giờ trong phiếu hoặc trả lời tại đây.\n' || link
    else '🔁 요청하신 ' || d || E'은 업체 사정으로 어려워요 🙏\n가능한 시간:\n' || coalesce(offers, '-') || E'\n예약확인증에서 원하는 시간을 누르시거나 여기로 답해 주세요.\n' || link end;
  elsif kind = 'moved' then return case l
    when 'en' then '🔁 We got your new time: ' || d || '. We''re checking with the shop again.'
    when 'vi' then '🔁 Đã nhận giờ mới: ' || d || '. Chúng tôi đang kiểm tra lại với cơ sở.'
    else '🔁 ' || d || '(으)로 변경 요청을 받았어요. 업체에 다시 확인할게요.' end;
  elsif kind = 'cancelled' then return case l
    when 'en' then 'Your booking ' || b.code || ' has been cancelled. If you''d like another date, just tell us here.'
    when 'vi' then 'Lịch hẹn ' || b.code || ' đã được hủy. Nếu muốn đặt ngày khác, hãy nhắn cho chúng tôi.'
    else '예약 ' || b.code || '이(가) 취소됐어요. 다른 날짜로 다시 예약하고 싶으시면 여기로 말씀해 주세요.' end;
  end if;
  return null;
end $$;

create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
      || ' · ' || case th.lang when 'en' then '🇬🇧' when 'vi' then '🇻🇳' when 'ko' then '🇰🇷' when 'ja' then '🇯🇵' when 'zh' then '🇨🇳' when 'zh-TW' then '🇹🇼' when 'ru' then '🇷🇺' when 'fr' then '🇫🇷' when 'de' then '🇩🇪' when 'es' then '🇪🇸' when 'hi' then '🇮🇳' when 'th' then '🇹🇭' when 'id' then '🇮🇩' else '🌐 ' || coalesce(th.lang, '') end
      || E'\n> ' || replace(left(body, 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  end if;
  return chat_view(th, 0);
end $$;

-- ===============================================================
-- universe34: 💰 건별 정산 — 방문 완료 1건마다 "입금 확인" 체크
--  계약서 제5조: 처음에는 손님 1건마다 정산 → 예약이 많아지면 협의해서 월말 정산
--  · 건별 입금 확인을 누르면 그 1건짜리 정산서가 '입금 완료'로 바로 만들어지고, 예약은 '정산 완료'가 돼요
--  · 잘못 눌렀으면 '입금 취소'로 되돌려요 (정산서는 '취소됨'으로 기록이 남고, 예약은 다시 '방문 완료')
--  · 월말 정산서(create_settlement)는 그대로 써요. 건별로 정산한 예약은 월말 정산서에 다시 들어가지 않아요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

alter table public.settlements add column if not exists kind text not null default 'month';
do $$ begin
  alter table public.settlements add constraint settlements_kind_chk check (kind in ('month', 'each'));
exception when duplicate_object then null; end $$;
alter table public.settlements add column if not exists booking_id uuid references public.bookings(id) on delete set null;

-- ✅ 건별 입금 확인 (관리자만)
create or replace function public.settle_one(p_booking uuid, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare b bookings; sid uuid;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking for update;
  if not found then raise exception '예약을 찾지 못했어요'; end if;
  if b.status <> 'visited' then raise exception '방문 완료 상태인 예약만 입금 확인할 수 있어요'; end if;
  if b.settlement_id is not null then raise exception '이미 정산서에 들어간 예약이에요'; end if;
  if b.paid_amount is null then raise exception '결제 금액을 먼저 넣어 주세요'; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, status, paid_at, memo, created_by, kind, booking_id)
  values (b.shop_id, coalesce((select data -> 'name' ->> 'ko' from shops where id = b.shop_id), b.shop_name),
          to_char(b.visit_date, 'YYYY-MM'), 1, coalesce(b.paid_amount, 0), coalesce(b.commission, 0),
          'paid', now(), coalesce(nullif(trim(p_memo), ''), '건별 정산 ' || b.code), actor_name(), 'each', b.id)
  returning id into sid;
  update bookings set settlement_id = sid, status = 'settled' where id = b.id;
  return sid;
end $$;

-- ↩️ 건별 입금 확인 되돌리기 (관리자만)
create or replace function public.settle_one_undo(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare s settlements;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into s from settlements where id = p_id for update;
  if not found or s.kind <> 'each' then raise exception '건별 정산이 아니에요'; end if;
  update bookings set status = 'visited' where settlement_id = p_id and status = 'settled';
  update bookings set settlement_id = null where settlement_id = p_id;
  update settlements set status = 'void', paid_at = null where id = p_id;
end $$;

revoke all on function public.settle_one(uuid, text), public.settle_one_undo(uuid) from public, anon;
grant execute on function public.settle_one(uuid, text), public.settle_one_undo(uuid) to authenticated;

-- ===============================================================
-- universe35: 🤖 채팅 자동 인사 + ⚡ 답장 · 예약 확정 속도 (실제 기록으로만)
--  · 손님이 채팅을 걸면 (최근 12시간 안에 엉클데이 쪽 메시지가 없을 때) 손님 언어로 인사가 바로 나가요
--    밤(한국 시간 23시 ~ 아침 8시)에는 '아침에 먼저 확인할게요' 한 줄을 더해요
--    문구는 관리자 → 채팅 → ⚙️ 자동 인사에서 고치거나 끌 수 있어요 (settings 'chat_greet')
--  · 자동 인사는 '답장 대기' 상태를 바꾸지 않아요 (담당자가 직접 답해야 처리됨)
--  · chat_speed(): 최근 30일 손님 메시지 → 담당자 첫 답장까지 걸린 시간의 가운데 값 (자동 인사 제외)
--  · shop_speed(): 최근 120일 예약 요청 → 확정까지 걸린 시간의 가운데 값 (업체별, 3건 이상만)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

insert into public.settings (key, value) values ('chat_greet', '{"on": true, "day": {"ko": "안녕하세요, 엉클데이예요 😊 메시지 잘 받았어요. 담당자가 확인하고 곧 답해 드릴게요. 이 창을 닫아도 대화는 그대로 남아요.", "en": "Hi, this is Uncle Day 😊 We got your message. Our team will check it and reply shortly. You can close this window — the conversation stays here.", "vi": "Xin chào, Uncle Day đây ạ 😊 Chúng tôi đã nhận được tin nhắn. Nhân viên sẽ kiểm tra và trả lời ngay. Bạn có thể đóng cửa sổ này — cuộc trò chuyện vẫn được lưu lại.", "ja": "こんにちは、Uncle Day です 😊 メッセージを受け取りました。担当者が確認して、すぐにお返事します。この画面を閉じても会話は残ります。", "zh": "您好，这里是 Uncle Day 😊 我们已收到您的消息，工作人员确认后会尽快回复。关闭此窗口后对话也会保留。", "zh-TW": "您好，這裡是 Uncle Day 😊 我們已收到您的訊息，工作人員確認後會盡快回覆。關閉此視窗後對話也會保留。", "ru": "Здравствуйте, это Uncle Day 😊 Мы получили ваше сообщение. Сотрудник проверит его и скоро ответит. Окно можно закрыть — переписка сохранится.", "fr": "Bonjour, ici Uncle Day 😊 Nous avons bien reçu votre message. Notre équipe le vérifie et vous répond très vite. Vous pouvez fermer cette fenêtre : la conversation est conservée.", "de": "Hallo, hier ist Uncle Day 😊 Wir haben Ihre Nachricht erhalten. Unser Team prüft sie und antwortet in Kürze. Sie können dieses Fenster schließen – der Chat bleibt gespeichert.", "es": "Hola, somos Uncle Day 😊 Hemos recibido tu mensaje. Nuestro equipo lo revisará y te responderá enseguida. Puedes cerrar esta ventana: la conversación se guarda.", "hi": "नमस्ते, यह Uncle Day है 😊 हमें आपका संदेश मिल गया है। हमारी टीम इसे देखकर जल्द ही जवाब देगी। आप यह विंडो बंद कर सकते हैं — बातचीत सेव रहेगी।", "th": "สวัสดีค่ะ Uncle Day ยินดีให้บริการ 😊 เราได้รับข้อความของคุณแล้ว เจ้าหน้าที่จะตรวจสอบและตอบกลับโดยเร็ว ปิดหน้าต่างนี้ได้เลย บทสนทนาจะยังอยู่", "id": "Halo, ini Uncle Day 😊 Pesan Anda sudah kami terima. Tim kami akan mengecek dan segera membalas. Anda boleh menutup jendela ini — percakapan tetap tersimpan."}, "night": {"ko": "지금은 밤 시간이라 답장이 조금 늦을 수 있어요. 아침에 가장 먼저 확인해 드릴게요.", "en": "It''s night time here, so our reply may take a little longer. We''ll check it first thing in the morning.", "vi": "Bây giờ là ban đêm nên có thể trả lời chậm hơn một chút. Sáng mai chúng tôi sẽ kiểm tra đầu tiên.", "ja": "現在は夜間のため、お返事が少し遅れることがあります。朝いちばんに確認します。", "zh": "现在是夜间，回复可能会稍晚一些，我们早上会第一时间处理。", "zh-TW": "現在是夜間，回覆可能會稍晚一些，我們早上會第一時間處理。", "ru": "Сейчас ночь, поэтому ответ может занять чуть больше времени. Утром мы проверим его в первую очередь.", "fr": "Il fait nuit chez nous, la réponse peut prendre un peu plus de temps. Nous la traiterons en priorité demain matin.", "de": "Bei uns ist gerade Nacht, daher kann die Antwort etwas länger dauern. Wir kümmern uns morgen früh als Erstes darum.", "es": "Ahora es de noche aquí, así que la respuesta puede tardar un poco más. Lo revisaremos a primera hora de la mañana.", "hi": "अभी यहाँ रात है, इसलिए जवाब में थोड़ा समय लग सकता है। सुबह सबसे पहले हम इसे देखेंगे।", "th": "ตอนนี้เป็นเวลากลางคืน อาจตอบช้ากว่าปกติเล็กน้อย เราจะตรวจสอบเป็นอันดับแรกในตอนเช้า", "id": "Saat ini sudah malam di sini, jadi balasan mungkin sedikit lebih lama. Kami akan mengeceknya pertama kali besok pagi."}}'::jsonb)
on conflict (key) do nothing;

create or replace function public.chat_greet(p_thread uuid, p_lang text) returns void
language plpgsql security definer set search_path = public as $$
declare g jsonb; l text; txt text; hr int;
begin
  select value into g from settings where key = 'chat_greet';
  if g is null or coalesce((g ->> 'on')::boolean, true) = false then return; end if;
  if exists (select 1 from chat_messages where thread_id = p_thread and sender = 'admin' and created_at > now() - interval '12 hours') then return; end if;
  l := case when g -> 'day' ? coalesce(p_lang, '') then p_lang when g -> 'day' ? 'en' and coalesce(p_lang, 'ko') <> 'ko' then 'en' else 'ko' end;
  txt := nullif(btrim(g -> 'day' ->> l), '');
  if txt is null then return; end if;
  hr := extract(hour from now() at time zone 'Asia/Seoul');
  if (hr >= 23 or hr < 8) and nullif(btrim(g -> 'night' ->> l), '') is not null then txt := txt || E'\n' || (g -> 'night' ->> l); end if;
  insert into chat_messages (thread_id, sender, author, body) values (p_thread, 'admin', '🤖 자동 인사', left(txt, 2000));
end $$;
revoke all on function public.chat_greet(uuid, text) from public, anon, authenticated;

create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  -- 🤖 자동 인사: 손님이 말을 걸었는데 최근 12시간 안에 엉클데이 쪽 메시지가 없으면 바로 인사를 보내요 (손님 언어로)
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
      || ' · ' || case th.lang when 'en' then '🇬🇧' when 'vi' then '🇻🇳' when 'ko' then '🇰🇷' when 'ja' then '🇯🇵' when 'zh' then '🇨🇳' when 'zh-TW' then '🇹🇼' when 'ru' then '🇷🇺' when 'fr' then '🇫🇷' when 'de' then '🇩🇪' when 'es' then '🇪🇸' when 'hi' then '🇮🇳' when 'th' then '🇹🇭' when 'id' then '🇮🇩' else '🌐 ' || coalesce(th.lang, '') end
      || E'\n> ' || replace(left(body, 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  end if;
  return chat_view(th, 0);
end $$;

-- ⚡ 채팅 답장 속도 (누구나 읽기 · 숫자만)
create or replace function public.chat_speed() returns jsonb
language sql stable security definer set search_path = public as $$
  with g as (   -- 손님이 말을 시작한 메시지 (바로 앞이 손님 메시지가 아닌 것)
    select m.id, m.thread_id, m.created_at from chat_messages m
    where m.sender = 'guest' and m.created_at > now() - interval '30 days'
      and coalesce((select p.sender from chat_messages p where p.thread_id = m.thread_id and p.id < m.id order by p.id desc limit 1), 'admin') <> 'guest'
  ), r as (
    select g.id, extract(epoch from (select min(a.created_at) from chat_messages a
      where a.thread_id = g.thread_id and a.id > g.id and a.sender = 'admin' and coalesce(a.author, '') <> '🤖 자동 인사') - g.created_at) / 60 as mins
    from g
  )
  select jsonb_build_object('n', count(mins), 'min', round(percentile_cont(0.5) within group (order by mins)::numeric, 0))
  from r where mins is not null and mins < 7 * 24 * 60
$$;
grant execute on function public.chat_speed() to anon, authenticated;

-- ⚡ 업체별 예약 확정 속도 (누구나 읽기 · 3건 이상인 업체만)
create or replace function public.shop_speed() returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (
    select b.shop_id, extract(epoch from (min(e.at) - b.created_at)) / 60 as mins
    from bookings b join booking_events e on e.booking_id = b.id and e.action = 'status' and e.detail -> 'status' ->> 1 = 'confirmed'
    where b.created_at > now() - interval '120 days' and b.shop_id is not null
    group by b.id, b.shop_id, b.created_at
  ), s as (
    select shop_id, count(*) n, round(percentile_cont(0.5) within group (order by mins)::numeric, 0) m from c where mins >= 0 and mins < 7 * 24 * 60 group by shop_id
  )
  select coalesce(jsonb_object_agg(shop_id, jsonb_build_object('n', n, 'min', m)), '{}'::jsonb) from s where n >= 3
$$;
grant execute on function public.shop_speed() to anon, authenticated;

-- ===============================================================
-- universe36: 👷 현장 영업 직원도 💬 채팅을 보고 답할 수 있게
--  · chat_threads / chat_messages 읽기 · 상태 바꾸기: 관리자 + 현장 영업 (is_staff)
--  · 답장 보내기(chat_reply · 번역 답장 chat_reply_tr · 번역 저장): 관리자 + 현장 영업
--  · 🤖 자동 인사 문구 설정(settings)은 그대로 관리자만
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================
drop policy if exists staff_chat on public.chat_threads;
create policy staff_chat on public.chat_threads for all to authenticated using (public.is_staff()) with check (public.is_staff());
drop policy if exists staff_chat on public.chat_messages;
create policy staff_chat on public.chat_messages for select to authenticated using (public.is_staff());

create or replace function public.chat_reply(thread uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  body := btrim(coalesce(body, ''));
  if length(body) = 0 or length(body) > 2000 then raise exception '메시지를 확인해 주세요'; end if;
  insert into chat_messages (thread_id, sender, author, body) values (thread, 'admin', nick(actor_name()), body);
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(body, 200), admin_seen_at = now() where id = thread;
end $$;

create or replace function public.chat_reply_tr(thread uuid, body text, orig text, orig_lang text, to_lang text) returns void
language plpgsql security definer set search_path = public as $$
declare mid bigint;
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  perform chat_reply(thread, body);
  select max(id) into mid from chat_messages where thread_id = thread and sender = 'admin';
  update chat_messages set orig = left(chat_reply_tr.orig, 2000), orig_lang = left(chat_reply_tr.orig_lang, 8), src_lang = left(to_lang, 8)
  where id = mid;
end $$;

create or replace function public.admin_chat_tr_save(mid bigint, src text, lang text, txt text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  if lang !~ '^[a-z]{2}(-[A-Z]{2})?$' then raise exception '언어 코드가 이상해요'; end if;
  update chat_messages set src_lang = coalesce(nullif(left(src, 8), ''), src_lang),
    tr = tr || jsonb_build_object(lang, left(coalesce(txt, ''), 2000))
  where id = mid;
end $$;

-- ===============================================================
-- universe37: 📋 시술 전 질문 (손님 → 가게)
--  · 예약이 확정되면 손님이 예약확인증에서 알레르기 · 복용 약 · 임신 여부 등 가게가 정한 질문에 답해요
--  · 질문: 업종별 기본 질문(data.js SURVEY_TPL) + 가게가 끄거나 더한 질문 (shops.data -> 'survey')
--      { on: 켜기(기본 켜짐), req: 꼭 작성, off: [끈 기본 질문], custom: [가게가 더한 질문] }
--  · 답은 건강 정보라 따로 잠가 둬요: 손님 본인(예약확인증 열쇠) · 그 가게 사장님/직원 · 관리자(전부)만. 현장 영업 직원은 못 봐요
--  · 손님이 '동의'해야 저장돼요. 방문일 30일 뒤 자동으로 지워지고, 예약이 취소되면 바로 지워져요. 손님이 직접 지울 수도 있어요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create table if not exists public.booking_surveys (
  booking_id  uuid primary key references public.bookings(id) on delete cascade,
  shop_id     text,
  answers     jsonb not null default '{}'::jsonb,
  lang        text,
  consent_at  timestamptz not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.booking_surveys enable row level security;
drop policy if exists admin_read on public.booking_surveys;
create policy admin_read on public.booking_surveys for select to authenticated using (public.is_admin());

-- 오래된 답 지우기 (방문 30일 뒤 · 취소/거절된 예약)
create or replace function public.survey_purge() returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from booking_surveys s using bookings b
   where b.id = s.booking_id and (b.visit_date < current_date - 30 or b.status in ('cancelled', 'rejected'));
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.survey_purge() from public, anon;
grant execute on function public.survey_purge() to authenticated;

-- 예약이 취소 · 거절되면 바로 지워요
create or replace function public.survey_on_cancel() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('cancelled', 'rejected') then delete from booking_surveys where booking_id = new.id; end if;
  return new;
end $$;
drop trigger if exists booking_surveys_cancel on public.bookings;
create trigger booking_surveys_cancel after update of status on public.bookings for each row execute function public.survey_on_cancel();

-- 손님: 내 답 보기 (예약확인증 열쇠)
-- (가게 업종 · 질문 설정도 같이 줘요 — 예약확인증이 질문 목록을 만들 때 써요)
create or replace function public.survey_get(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('answers', s.answers, 'updated_at', s.updated_at, 'cat', sh.data ->> 'cat', 'survey', coalesce(sh.data -> 'survey', '{}'::jsonb))
  from bookings b join shops sh on sh.id = b.shop_id left join booking_surveys s on s.booking_id = b.id where b.customer_token = t
$$;

-- 손님: 답 저장 (동의 필수 · 확정된 예약 · 방문일까지)
create or replace function public.survey_submit(t text, ans jsonb, consent boolean, lg text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; r booking_surveys;
begin
  select * into b from bookings where customer_token = t;
  if not found then raise exception 'Booking not found'; end if;
  if consent is not true then raise exception 'Consent is required'; end if;
  if b.status not in ('confirmed', 'shop_ok', 'reschedule') then raise exception 'You can answer after your booking is confirmed'; end if;
  if b.visit_date < (now() at time zone 'Asia/Ho_Chi_Minh')::date then raise exception 'This visit has already passed'; end if;
  if jsonb_typeof(ans) <> 'object' or length(ans::text) > 8000 then raise exception 'Answers are too long'; end if;
  insert into booking_surveys (booking_id, shop_id, answers, lang, consent_at)
  values (b.id, b.shop_id, ans, left(lg, 8), now())
  on conflict (booking_id) do update set answers = excluded.answers, lang = excluded.lang, consent_at = now(), updated_at = now()
  returning * into r;
  perform survey_purge();
  return jsonb_build_object('answers', r.answers, 'updated_at', r.updated_at);
end $$;

-- 손님: 내 답 지우기
create or replace function public.survey_delete(t text) returns void
language sql security definer set search_path = public as $$
  delete from booking_surveys s using bookings b where b.id = s.booking_id and b.customer_token = t
$$;
grant execute on function public.survey_get(text), public.survey_submit(text, jsonb, boolean, text), public.survey_delete(text) to anon, authenticated;

-- 사장님이 보는 예약 한 건에 '시술 전 질문 답'을 더해요 (손님 연락처 · 확인증 열쇠는 여전히 빼요)
create or replace function public.owner_row(b bookings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id, 'code', b.code, 'status', b.status, 'menu_name', b.menu_name, 'menu_min', b.menu_min,
    'menu', (select m from shops s, jsonb_array_elements(s.data -> 'menu') m where s.id = b.shop_id and m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'people', b.people, 'list_price', b.list_price, 'visit_date', b.visit_date, 'visit_time', b.visit_time,
    'customer_name', b.customer_name, 'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount,
    'proposed_times', b.proposed_times, 'offer_times', b.offer_times, 'created_at', b.created_at,
    'sent_to_shop_at', b.sent_to_shop_at, 'shop_replied_at', b.shop_replied_at,
    'survey', (select s.answers from booking_surveys s where s.booking_id = b.id),
    'survey_at', (select s.updated_at from booking_surveys s where s.booking_id = b.id))
$$;

-- 사장님: 질문 설정 저장 (사장님만 · 직원 ✕)
create or replace function public.owner_survey_save(shop text, cfg jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c jsonb; cu jsonb := '[]'::jsonb; x jsonb; i int := 0;
begin
  perform owner_check(shop, true);
  for x in select * from jsonb_array_elements(coalesce(cfg -> 'custom', '[]'::jsonb)) loop
    i := i + 1; exit when i > 10;
    if coalesce(btrim(x -> 'q' ->> 'vi'), btrim(x -> 'q' ->> 'ko'), btrim(x -> 'q' ->> 'en'), '') = '' then continue; end if;
    cu := cu || jsonb_build_object('id', left(coalesce(x ->> 'id', 'c' || i), 20), 'type', case when x ->> 'type' = 'yn' then 'yn' else 'text' end,
      'q', jsonb_strip_nulls(jsonb_build_object('vi', left(x -> 'q' ->> 'vi', 300), 'ko', left(x -> 'q' ->> 'ko', 300), 'en', left(x -> 'q' ->> 'en', 300))));
  end loop;
  c := jsonb_build_object('on', coalesce((cfg ->> 'on')::boolean, true), 'req', coalesce((cfg ->> 'req')::boolean, false),
    'off', coalesce((select jsonb_agg(v) from jsonb_array_elements_text(coalesce(cfg -> 'off', '[]'::jsonb)) v where v ~ '^[a-zA-Z0-9_]{1,20}$'), '[]'::jsonb),
    'custom', cu);
  update shops set data = jsonb_set(coalesce(data, '{}'::jsonb), '{survey}', c) where id = shop;
  return c;
end $$;
grant execute on function public.owner_survey_save(text, jsonb) to authenticated;

create or replace function public.chat_booking_msg(b public.bookings, kind text) returns text
language plpgsql stable set search_path = public as $$
declare l text := case when b.lang is null or b.lang in ('ko', 'vi') then coalesce(b.lang, 'ko') else 'en' end; link text := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
        sv jsonb := (select data -> 'survey' from shops where id = b.shop_id); svl text := '';
        d text := chat_fmt(b); s text := coalesce(b.shop_name, ''); offers text;
begin
  select string_agg(x.n::text || ') ' ||
           chat_fmt(jsonb_populate_record(b, jsonb_build_object('visit_date', x.o ->> 'date', 'visit_time', x.o ->> 'time'))), E'\n' order by x.n)
    into offers from jsonb_array_elements(coalesce(b.offer_times, '[]'::jsonb)) with ordinality as x(o, n);
  if kind = 'new' then return case l
    when 'en' then '📥 We got your booking request (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWe''re checking with the shop now and will confirm shortly. Ask us anything here.'
    when 'vi' then '📥 Đã nhận yêu cầu đặt lịch (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nChúng tôi đang kiểm tra với cơ sở và sẽ sớm xác nhận. Có câu hỏi cứ nhắn tại đây.'
    else '📥 예약 요청을 받았어요 (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n업체에 바로 확인하고 신속하게 확정 안내드릴게요. 궁금한 점은 여기로 편하게 물어보세요.' end;
  elsif kind = 'confirmed' then
    -- 📋 시술 전 질문이 켜진 가게면 한 줄 더 (universe37)
    if coalesce(sv ->> 'on', 'true') <> 'false' then
      svl := case l when 'en' then E'\n📋 Please fill in the short pre-visit questions (allergies etc.) on your voucher' || case when sv ->> 'req' = 'true' then ' — the shop needs them before your visit.' else '.' end
                    when 'vi' then E'\n📋 Vui lòng trả lời vài câu hỏi trước khi đến (dị ứng…) trong phiếu' || case when sv ->> 'req' = 'true' then ' — cơ sở cần trước khi bạn đến.' else '.' end
                    else E'\n📋 예약확인증에서 방문 전 질문(알레르기 등)을 작성해 주세요' || case when sv ->> 'req' = 'true' then ' — 가게에서 방문 전에 꼭 필요하다고 해요.' else '.' end end;
    end if;
    return (case l
    when 'en' then '✅ Your booking is confirmed! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWhen you arrive, show your voucher and tap 📍 Check in.\n' || link
    when 'vi' then '✅ Lịch hẹn đã được xác nhận! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nKhi đến, hãy đưa phiếu và bấm 📍 Check-in.\n' || link
    else '✅ 예약이 확정됐어요! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요.\n' || link end) || svl;
  elsif kind = 'reschedule' then return case l
    when 'en' then '🔁 Sorry, the shop can''t take ' || d || E' 🙏\nAvailable times:\n' || coalesce(offers, '-') || E'\nTap the one you want on your voucher, or reply here.\n' || link
    when 'vi' then '🔁 Xin lỗi, cơ sở không nhận được ' || d || E' 🙏\nGiờ có thể nhận:\n' || coalesce(offers, '-') || E'\nBấm chọn giờ trong phiếu hoặc trả lời tại đây.\n' || link
    else '🔁 요청하신 ' || d || E'은 업체 사정으로 어려워요 🙏\n가능한 시간:\n' || coalesce(offers, '-') || E'\n예약확인증에서 원하는 시간을 누르시거나 여기로 답해 주세요.\n' || link end;
  elsif kind = 'moved' then return case l
    when 'en' then '🔁 We got your new time: ' || d || '. We''re checking with the shop again.'
    when 'vi' then '🔁 Đã nhận giờ mới: ' || d || '. Chúng tôi đang kiểm tra lại với cơ sở.'
    else '🔁 ' || d || '(으)로 변경 요청을 받았어요. 업체에 다시 확인할게요.' end;
  elsif kind = 'cancelled' then return case l
    when 'en' then 'Your booking ' || b.code || ' has been cancelled. If you''d like another date, just tell us here.'
    when 'vi' then 'Lịch hẹn ' || b.code || ' đã được hủy. Nếu muốn đặt ngày khác, hãy nhắn cho chúng tôi.'
    else '예약 ' || b.code || '이(가) 취소됐어요. 다른 날짜로 다시 예약하고 싶으시면 여기로 말씀해 주세요.' end;
  end if;
  return null;
end $$;

-- 사장님: 질문 설정 읽기 (업종 + 현재 설정)
create or replace function public.owner_survey_get(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return (select jsonb_build_object('cat', data ->> 'cat', 'survey', coalesce(data -> 'survey', '{}'::jsonb)) from shops where id = shop);
end $$;
grant execute on function public.owner_survey_get(text) to authenticated;

-- ===============================================================
-- universe38: 📋 방문 전 질문 — ① 방문 전날 자동 안내 ② 손님이 쓴 글 번역 (가게 · 엉클데이가 읽을 수 있게)
--  ① survey_remind(): 내일(베트남 날짜) 방문하는 확정 예약 중 아직 안 쓴 손님에게 채팅으로 한 번만 안내해요
--     · 베트남 시간 아침 8시 ~ 밤 9시 사이에만 보내요 (밤중에 안 보내요) · 예약마다 1번 (survey_reminded_at)
--     · 1시간마다 도는 자동 갱신(GitHub)이 불러요. Supabase 에 pg_cron 이 켜져 있으면 매일 아침 8시(베트남)에도 불러요
--  ② survey_tr_save(): 손님이 직접 쓴 글(자세히 · 하고 싶은 말)을 베트남어 · 한국어로 번역해 같이 저장해요
--     · 번역은 Edge Function 'chat-tr' 이 DB 에 저장된 손님 글만 번역해요 (아무 글이나 번역해 주지 않아요)
-- universe37 다음에 실행하세요. 여러 번 실행해도 괜찮아요.
-- ===============================================================

alter table public.bookings add column if not exists survey_reminded_at timestamptz;

-- 손님 답 읽기: 손님이 쓴 언어도 같이 (번역할 때 써요)
create or replace function public.survey_get(t text) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('answers', s.answers, 'updated_at', s.updated_at, 'lang', coalesce(s.lang, b.lang),
                            'cat', sh.data ->> 'cat', 'survey', coalesce(sh.data -> 'survey', '{}'::jsonb))
  from bookings b join shops sh on sh.id = b.shop_id left join booking_surveys s on s.booking_id = b.id where b.customer_token = t
$$;

-- 번역 저장: { 질문id: { vi: "…", ko: "…" } } → answers[질문id].tr
create or replace function public.survey_tr_save(t text, tr jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare bid uuid; k text; v jsonb; a jsonb;
begin
  select b.id into bid from bookings b join booking_surveys s on s.booking_id = b.id where b.customer_token = t;
  if bid is null or jsonb_typeof(tr) <> 'object' then return; end if;
  select answers into a from booking_surveys where booking_id = bid;
  for k, v in select * from jsonb_each(tr) loop
    if a ? k and jsonb_typeof(v) = 'object' then
      a := jsonb_set(a, array[k, 'tr'], jsonb_strip_nulls(jsonb_build_object('vi', left(v ->> 'vi', 600), 'ko', left(v ->> 'ko', 600))));
    end if;
  end loop;
  update booking_surveys set answers = a where booking_id = bid;
end $$;
grant execute on function public.survey_tr_save(text, jsonb) to anon, authenticated;

-- ① 방문 전날 안내 (여러 번 불러도 예약마다 1번만)
create or replace function public.survey_remind() returns int
language plpgsql security definer set search_path = public as $$
declare vn timestamp := now() at time zone 'Asia/Ho_Chi_Minh'; b bookings; sv jsonb; l text; n int := 0; link text; msg text;
begin
  if extract(hour from vn) < 8 or extract(hour from vn) >= 21 then return 0; end if;
  for b in select bk.* from bookings bk
            where bk.status in ('confirmed', 'shop_ok') and bk.visit_date = vn::date + 1 and bk.survey_reminded_at is null
              and not exists (select 1 from booking_surveys s where s.booking_id = bk.id)
  loop
    select data -> 'survey' into sv from shops where id = b.shop_id;
    continue when coalesce(sv ->> 'on', 'true') = 'false';
    l := case when b.lang in ('ko', 'vi') then b.lang when b.lang is null then 'ko' else 'en' end;
    link := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
    msg := case l
      when 'en' then '📋 Your visit is tomorrow! Please answer a few short questions for the shop (allergies, etc.) on your voucher — it takes about a minute.' || case when sv ->> 'req' = 'true' then ' The shop needs them before your visit.' else '' end || E'\n' || link
      when 'vi' then '📋 Ngày mai là lịch hẹn của bạn! Vui lòng trả lời vài câu hỏi ngắn cho cơ sở (dị ứng…) trong phiếu — chỉ mất khoảng 1 phút.' || case when sv ->> 'req' = 'true' then ' Cơ sở cần trước khi bạn đến.' else '' end || E'\n' || link
      else '📋 내일 방문이에요! 예약확인증에서 가게가 미리 알고 싶어 하는 질문(알레르기 등)에 답해 주세요. 1분이면 돼요.' || case when sv ->> 'req' = 'true' then ' 가게에서 방문 전에 꼭 필요하다고 해요.' else '' end || E'\n' || link end;
    perform chat_post_booking(b.id, msg);
    update bookings set survey_reminded_at = now() where id = b.id;
    n := n + 1;
  end loop;
  return n;
end $$;
grant execute on function public.survey_remind() to anon, authenticated;

-- pg_cron 이 켜져 있으면 매일 베트남 아침 8시 5분(UTC 01:05)에도 불러요 (없으면 건너뜀 — GitHub 자동 갱신이 1시간마다 불러요)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    perform cron.schedule('ud-survey-remind', '5 1 * * *', 'select public.survey_remind()');
  end if;
exception when others then null; end $$;

-- ===============================================================
-- universe39: 🎁 업체별 할인 이벤트
--  · 시술별 할인, 개업 몇 주년 이벤트처럼 가게마다 다른 할인을 가게가 직접 (사장님 페이지) 또는 관리자가 (업체 편집) 넣어요
--  · 저장하면 바로 손님 화면에 보여요 (관리자는 언제든 끄거나 고칠 수 있어요)
--  · shops.data -> 'promos' = [{ id, on, kind: pct(%)|amt(₫)|text(문구만), v, menus: [메뉴 번호…] (비면 전 메뉴), from, to, t: {vi, ko, en} }] (최대 10개)
--  · 예약할 때 그 날짜 · 그 메뉴에 맞는 가장 큰 할인을 골라 예약에 적어 두고 (bookings.promo), 예상 금액도 할인가로 계산해요
--    → 사장님 페이지 · 잘로 예약 확인 화면 · 손님 예약확인증 · 관리자 예약 상세에서 '적용 이벤트'로 보여요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

alter table public.bookings add column if not exists promo jsonb;

-- 날짜 · 메뉴에 맞는 할인 고르기 (금액 할인이 가장 큰 것 · 없으면 문구 이벤트)
create or replace function public.promo_pick(promos jsonb, mi int, d date, price bigint) returns jsonb
language plpgsql immutable set search_path = public as $$
declare x jsonb; cut bigint; best jsonb; bcut bigint := 0; txt jsonb;
begin
  if promos is null or jsonb_typeof(promos) <> 'array' then return null; end if;
  for x in select * from jsonb_array_elements(promos) loop
    continue when coalesce((x ->> 'on')::boolean, true) = false;
    continue when nullif(x ->> 'from', '') is not null and d < (x ->> 'from')::date;
    continue when nullif(x ->> 'to', '') is not null and d > (x ->> 'to')::date;
    continue when jsonb_array_length(coalesce(x -> 'menus', '[]'::jsonb)) > 0 and not (x -> 'menus') @> to_jsonb(mi);
    if x ->> 'kind' = 'text' then txt := coalesce(txt, x); continue; end if;
    cut := case when coalesce(price, 0) <= 0 then 0
                when x ->> 'kind' = 'pct' then round(price * least(greatest(coalesce((x ->> 'v')::numeric, 0), 0), 90) / 100 / 1000) * 1000
                when x ->> 'kind' = 'amt' then least(greatest(coalesce((x ->> 'v')::bigint, 0), 0), price) else 0 end;
    if cut > bcut then bcut := cut; best := x; end if;
  end loop;
  if best is not null then
    return jsonb_build_object('id', best ->> 'id', 't', best -> 't', 'kind', best ->> 'kind', 'v', best -> 'v', 'orig', price, 'price', price - bcut);
  elsif txt is not null then
    return jsonb_build_object('id', txt ->> 'id', 't', txt -> 't', 'kind', 'text');
  end if;
  return null;
exception when others then return null;
end $$;

-- 사장님: 할인 이벤트 읽기 · 저장 (저장은 사장님만 · 직원 ✕)
create or replace function public.owner_promo_get(shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform owner_check(shop);
  return (select jsonb_build_object('menu', coalesce((select jsonb_agg(jsonb_build_object('name', m -> 'name', 'price', m -> 'price')) from jsonb_array_elements(coalesce(data -> 'menu', '[]'::jsonb)) m), '[]'::jsonb),
    'promos', coalesce(data -> 'promos', '[]'::jsonb)) from shops where id = shop);
end $$;
grant execute on function public.owner_promo_get(text) to authenticated;

create or replace function public.owner_promo_save(shop text, list jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb := '[]'::jsonb; x jsonb; i int := 0; k text; v numeric; nm int; ms jsonb; t jsonb;
begin
  perform owner_check(shop, true);
  select jsonb_array_length(coalesce(data -> 'menu', '[]'::jsonb)) into nm from shops where id = shop;
  for x in select * from jsonb_array_elements(coalesce(list, '[]'::jsonb)) loop
    i := i + 1; exit when i > 10;
    k := case when x ->> 'kind' in ('pct', 'amt', 'text') then x ->> 'kind' else 'pct' end;
    v := case when k = 'text' then null else coalesce(nullif(regexp_replace(coalesce(x ->> 'v', ''), '[^0-9.]', '', 'g'), '')::numeric, 0) end;
    if k = 'pct' and (v <= 0 or v > 90) then raise exception 'Discount %% must be 1–90'; end if;
    if k = 'amt' and (v <= 0 or v > 100000000) then raise exception 'Check the discount amount'; end if;
    t := jsonb_strip_nulls(jsonb_build_object('vi', nullif(left(btrim(x -> 't' ->> 'vi'), 80), ''), 'ko', nullif(left(btrim(x -> 't' ->> 'ko'), 80), ''), 'en', nullif(left(btrim(x -> 't' ->> 'en'), 80), '')));
    if k = 'text' and t = '{}'::jsonb then raise exception 'Write the event text'; end if;
    ms := coalesce((select jsonb_agg(distinct e::int) from jsonb_array_elements_text(coalesce(x -> 'menus', '[]'::jsonb)) e where e ~ '^[0-9]{1,3}$' and e::int < nm), '[]'::jsonb);
    if nullif(x ->> 'from', '') is not null and nullif(x ->> 'to', '') is not null and (x ->> 'to')::date < (x ->> 'from')::date then raise exception 'The end date is before the start date'; end if;
    out := out || jsonb_strip_nulls(jsonb_build_object('id', left(coalesce(nullif(x ->> 'id', ''), 'p' || i), 20), 'on', coalesce((x ->> 'on')::boolean, true),
      'kind', k, 'v', v, 'menus', ms, 't', t,
      'from', (nullif(x ->> 'from', ''))::date, 'to', (nullif(x ->> 'to', ''))::date));
  end loop;
  update shops set data = jsonb_set(coalesce(data, '{}'::jsonb), '{promos}', out), updated_at = now() where id = shop;
  return out;
end $$;
grant execute on function public.owner_promo_save(text, jsonb) to authenticated;

-- 예약 접수: 할인 이벤트를 골라 예약에 적어 둬요 (나머지는 그대로)
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shops; sp shop_private; m jsonb; i int; ppl int; c text; b bookings;
  vd date; nm text; ct text; cp text; pr jsonb; up bigint;
begin
  perform set_config('app.actor', '손님', true);
  select * into s from shops where id = p ->> 'shop_id' and published;
  if not found then raise exception '업체를 찾을 수 없어요'; end if;
  i := coalesce((p ->> 'menu')::int, 0);
  m := s.data -> 'menu' -> i;
  if m is null then raise exception '메뉴를 찾을 수 없어요'; end if;
  ppl := greatest(1, least(10, coalesce((p ->> 'people')::int, 1)));
  vd := (p ->> 'date')::date;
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
  select * into sp from shop_private where shop_id = s.id;
  pr := promo_pick(s.data -> 'promos', i, vd, (m ->> 'price')::bigint);
  up := coalesce((pr ->> 'price')::bigint, (m ->> 'price')::bigint);
  c := new_booking_code();
  insert into bookings (code, shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price,
                        visit_date, visit_time, customer_name, contact, note, lang, source, commission_rate, marketing_ok, coupon_code, promo)
  values (c, s.id, s.data -> 'name' ->> 'ko', m -> 'name' ->> 'ko', (m ->> 'min')::int, up, ppl,
          up * ppl, vd, left(p ->> 'time', 5), nm, ct, left(p ->> 'note', 500),
          left(coalesce(p ->> 'lang', 'ko'), 2), 'web', coalesce(sp.commission_rate, 0),
          coalesce((p ->> 'marketing')::boolean, false), cp, pr)
  returning * into b;
  return jsonb_build_object('code', b.code, 'token', b.customer_token);
end $$;
revoke all on function public.create_booking(jsonb) from public;
grant execute on function public.create_booking(jsonb) to anon, authenticated;

-- 적용 이벤트를 보여 주는 곳: 잘로 예약 확인 화면 · 손님 예약확인증 · 사장님 페이지
create or replace function public.booking_for_shop(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops;
begin
  select * into b from bookings where shop_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  return jsonb_build_object(
    'code', b.code, 'status', b.status,
    'shop_name', coalesce(s.data -> 'name', to_jsonb(b.shop_name)),
    'menu', (select m from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount, 'shop_replied_at', b.shop_replied_at,
    'proposed_times', b.proposed_times, 'change_count', b.change_count, 'promo', b.promo,
    'open', s.data -> 'open', 'close', s.data -> 'close');
end $$;

create or replace function public.booking_for_customer(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; s shops; win boolean;
begin
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  select * into s from shops where id = b.shop_id;
  win := b.visit_date is not null and vn_today() between b.visit_date and b.visit_date + 14;
  return jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_id', b.shop_id, 'shop_name', b.shop_name,
    'shop', case when s.id is null then null else jsonb_build_object(
       'name', s.data -> 'name', 'address', s.data -> 'address', 'map', s.data -> 'map',
       'img', s.data -> 'img', 'imgPos', s.data -> 'imgPos', 'menu', s.data -> 'menu') end,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'people', b.people, 'list_price', b.list_price,
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'customer_name', b.customer_name,
    'note', b.note, 'lang', b.lang, 'created_at', b.created_at, 'promo', b.promo,
    'customer_visit_at', b.customer_visit_at,
    'offer_times', case when b.status = 'reschedule' then b.offer_times else '[]'::jsonb end, 'change_count', b.change_count,
    'reviewed', exists (select 1 from reviews where booking_id = b.id),
    'therapists', booking_therapists(b.id),
    'tp_options', case when win and b.status in ('confirmed', 'visited', 'settled') then booking_tp_options(b.id) else '[]'::jsonb end,
    'tp_window', win,
    'tp_reviewed', coalesce((select jsonb_agg(v.staff_id) from staff_reviews v where v.booking_id = b.id), '[]'::jsonb));
end $$;

create or replace function public.owner_row(b bookings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'id', b.id, 'code', b.code, 'status', b.status, 'menu_name', b.menu_name, 'menu_min', b.menu_min,
    'menu', (select m from shops s, jsonb_array_elements(s.data -> 'menu') m where s.id = b.shop_id and m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'people', b.people, 'list_price', b.list_price, 'visit_date', b.visit_date, 'visit_time', b.visit_time,
    'customer_name', b.customer_name, 'note', b.note, 'lang', b.lang, 'paid_amount', b.paid_amount,
    'proposed_times', b.proposed_times, 'offer_times', b.offer_times, 'created_at', b.created_at,
    'sent_to_shop_at', b.sent_to_shop_at, 'shop_replied_at', b.shop_replied_at, 'promo', b.promo,
    'survey', (select s.answers from booking_surveys s where s.booking_id = b.id),
    'survey_at', (select s.updated_at from booking_surveys s where s.booking_id = b.id))
$$;

-- ===============================================================
-- universe40: 📎 채팅 사진 · 파일 보내기 (손님 ↔ 엉클데이)
--  · 사진(jpg · png · webp · gif)과 PDF를 채팅으로 주고받아요. 사진은 대화 안에 바로 보이고, PDF는 눌렀을 때 화면에서 바로 열려요
--  · 파일은 비공개 저장소 'chat' 에 보관해요. 그 대화방 손님(대화 열쇠 · 예약확인증 열쇠)과 엉클데이 직원만 볼 수 있어요
--    - 손님: Edge Function 'chat-file' 이 올리고 (POST), 볼 때도 'chat-file' 이 그 대화 손님인지 확인한 뒤 10분짜리 주소로 보내 줘요 (GET)
--    - 직원(관리자 · 현장 영업): 관리자 화면에서 바로 올리고 봐요 (아래 저장소 규칙)
--  · 사진은 올리기 전에 휴대폰 · 브라우저에서 줄이고(긴 쪽 1600px) 위치 정보(GPS)를 지워요. 파일 하나 10MB까지
--  · 손님이 파일만 보내도 슬랙 알림이 가요 ("📎 사진을 보냈어요")
-- 이 SQL을 실행한 뒤 Edge Function 'chat-file' 을 배포해 주세요 (supabase/functions/chat-file/index.ts)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

alter table public.chat_messages add column if not exists att jsonb;   -- 첨부: { p: 저장 경로, n: 파일 이름, m: 종류, s: 크기, w, h }

-- 비공개 저장소 (10MB · 사진 + PDF)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('chat', 'chat', false, 10485760, array['image/jpeg','image/png','image/webp','image/gif','application/pdf'])
on conflict (id) do update set public = false, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg','image/png','image/webp','image/gif','application/pdf'];

-- 직원(관리자 + 현장 영업)만 직접 올리고 · 읽어요. 손님은 Edge Function 을 거쳐요
drop policy if exists "uncleday chat files staff read" on storage.objects;
create policy "uncleday chat files staff read" on storage.objects for select to authenticated using (bucket_id = 'chat' and public.is_staff());
drop policy if exists "uncleday chat files staff add" on storage.objects;
create policy "uncleday chat files staff add" on storage.objects for insert to authenticated with check (bucket_id = 'chat' and public.is_staff() and name like 'a/%');

-- 첨부 정보 다듬기 (경로 · 이름 · 종류만 남겨요)
create or replace function public.chat_att_clean(a jsonb, pre text) returns jsonb
language plpgsql immutable set search_path = public as $$
begin
  if a is null or coalesce(a ->> 'p', '') !~ ('^' || pre || '/[0-9a-f]{32}/[^/]{1,120}$') then raise exception '파일을 확인해 주세요'; end if;
  if coalesce(a ->> 'm', '') not in ('image/jpeg', 'image/png', 'image/webp', 'image/gif', 'application/pdf') then raise exception '사진이나 PDF만 보낼 수 있어요'; end if;
  return jsonb_strip_nulls(jsonb_build_object('p', a ->> 'p', 'n', left(coalesce(nullif(btrim(a ->> 'n'), ''), 'file'), 120), 'm', a ->> 'm',
    's', nullif(regexp_replace(coalesce(a ->> 's', ''), '[^0-9]', '', 'g'), '')::bigint,
    'w', nullif(regexp_replace(coalesce(a ->> 'w', ''), '[^0-9]', '', 'g'), '')::int,
    'h', nullif(regexp_replace(coalesce(a ->> 'h', ''), '[^0-9]', '', 'g'), '')::int,
    'g', case when coalesce(a ->> 'g', '') ~ '^[0-9a-f]{8,32}$' then a ->> 'g' end));   -- g: 한꺼번에 보낸 사진 묶음 (카톡처럼 모아서 보여요)
end $$;

-- 손님: 파일 메시지 남기기 — Edge Function 'chat-file' 만 불러요 (파일을 올린 직후 · service_role)
-- p = { att, body(같이 쓴 글, 없어도 됨), t, bt, uid, name, contact, lang, page }
create or replace function public.chat_send_att(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; a jsonb; body text; bcode text; img boolean; quiet boolean; gn int;
begin
  a := chat_att_clean(p -> 'att', 'g');
  img := (a ->> 'm') like 'image/%';
  body := left(btrim(coalesce(p ->> 'body', '')), 2000);
  if body = '' then body := case when img then '📷' else '📄 ' || (a ->> 'n') end; end if;
  th := chat_find(p ->> 't', p ->> 'bt');
  if th.id is null and nullif(p ->> 'uid', '') is not null then
    select * into th from chat_threads where user_id = (p ->> 'uid')::uuid order by last_at desc limit 1;
  end if;
  if th.id is null then
    if coalesce(p ->> 'bt', '') <> '' then select * into b from bookings where customer_token = p ->> 'bt'; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (nullif(p ->> 'uid', '')::uuid, b.id, left(coalesce(nullif(btrim(p ->> 'name'), ''), b.customer_name), 60), left(coalesce(nullif(btrim(p ->> 'contact'), ''), b.contact), 100),
            coalesce(nullif(p ->> 'lang', ''), b.lang, 'ko'), left(p ->> 'page', 80))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and att is not null and created_at > now() - interval '1 hour';
    if n >= 40 then raise exception '파일은 1시간에 40개까지 보낼 수 있어요'; end if;
  end if;
  -- 묶음의 두 번째 사진부터는 슬랙 알림을 또 보내지 않아요 (첫 장에서 "사진 N장" 으로 한 번만)
  quiet := (a ? 'g') and exists (select 1 from chat_messages where thread_id = th.id and att ->> 'g' = a ->> 'g');
  insert into chat_messages (thread_id, sender, body, att) values (th.id, 'guest', body, a);
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(case when body = '📷' then '📷 사진' when body like '📄 %' then body when img then '📷 ' || body else '📄 ' || body end, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if quiet then return chat_view(th, 0); end if;
  gn := least(greatest(coalesce(nullif(regexp_replace(coalesce(p ->> 'gn', ''), '[^0-9]', '', 'g'), '')::int, 1), 1), 30);
  select code into bcode from bookings where id = th.booking_id;
  perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
    || E'\n> 📎 ' || case when img and gn > 1 then '사진 ' || gn || '장을 보냈어요' when img then '사진을 보냈어요' else '파일을 보냈어요: ' || (a ->> 'n') end
    || case when body not in ('📷') and body not like '📄 %' then E'\n> ' || replace(left(body, 300), E'\n', E'\n> ') else '' end
    || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  return chat_view(th, 0);
end $$;
revoke all on function public.chat_send_att(jsonb) from public, anon, authenticated;
grant execute on function public.chat_send_att(jsonb) to service_role;

-- 손님: 이 메시지의 파일 경로 (그 대화방 손님인지 확인) — Edge Function 'chat-file' (GET) 만 불러요
create or replace function public.chat_att_path(t text, bt text, mid bigint) returns text
language plpgsql stable security definer set search_path = public as $$
declare th chat_threads;
begin
  th := chat_find(t, bt);
  if th.id is null then return null; end if;
  return (select att ->> 'p' from chat_messages where id = mid and thread_id = th.id and att is not null);
end $$;
revoke all on function public.chat_att_path(text, text, bigint) from public, anon, authenticated;
grant execute on function public.chat_att_path(text, text, bigint) to service_role;

-- 직원: 사진 · 파일 보내기 (관리자 화면에서 저장소 'chat/a/…' 에 올린 뒤)
create or replace function public.chat_reply_att(thread uuid, att jsonb, body text default null) returns void
language plpgsql security definer set search_path = public as $$
declare a jsonb; img boolean; bd text;
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  a := chat_att_clean(att, 'a');
  img := (a ->> 'm') like 'image/%';
  bd := left(btrim(coalesce(body, '')), 2000);
  if bd = '' then bd := case when img then '📷' else '📄 ' || (a ->> 'n') end; end if;
  insert into chat_messages (thread_id, sender, author, body, att) values (thread, 'admin', nick(actor_name()), bd, a);
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(case when bd = '📷' then '📷 사진' when bd like '📄 %' then bd when img then '📷 ' || bd else '📄 ' || bd end, 200), admin_seen_at = now() where id = thread;
end $$;
revoke all on function public.chat_reply_att(uuid, jsonb, text) from public, anon;
grant execute on function public.chat_reply_att(uuid, jsonb, text) to authenticated;

-- 손님 화면에 첨부 정보도 내려줘요 (나머지는 그대로)
create or replace function public.chat_view(th public.chat_threads, since bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when th.id is null then jsonb_build_object('token', null, 'messages', '[]'::jsonb) else jsonb_build_object(
    'token', th.token, 'name', th.name, 'contact', th.contact, 'booking', (select code from bookings where id = th.booking_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.sender, 'body', m.body, 'at', m.created_at, 'auto', m.orig is not null,
                                                              'att', case when m.att is null then null else m.att - 'p' end) order by m.id)
                          from chat_messages m where m.thread_id = th.id and m.id > coalesce(since, 0)), '[]'::jsonb),
    'unread', (select count(*) from chat_messages m where m.thread_id = th.id and m.sender = 'admin' and m.created_at > coalesce(th.guest_seen_at, 'epoch'))) end
$$;
revoke all on function public.chat_view(public.chat_threads, bigint) from public, anon, authenticated;

-- ===============================================================
-- universe41: 🚫 채팅 '보내기 취소' (카톡처럼 보낸 메시지 · 사진 · 파일 지우기)
--  · 손님: 보낸 지 5분 안에만 지울 수 있어요
--  · 엉클데이 직원(관리자 · 현장 영업): 내가 보낸 메시지는 24시간 안에 지울 수 있어요 (다른 손님에게 잘못 보낸 사진 등)
--  · 지운 메시지는 양쪽 화면에 "삭제된 메시지예요" 로 남고, 글 · 번역 · 파일은 정말 지워요
--    (손님 파일은 Edge Function 'chat-file' 이 저장소에서 지우고, 직원 파일은 관리자 화면이 바로 지워요)
--  · 같이 보낸 사진 묶음은 한 번에 다 지워요
--  · 이미 간 슬랙 알림은 되돌릴 수 없어요
-- 먼저 universe40 이 실행돼 있어야 해요. Edge Function 'chat-file' 도 최신 코드로 다시 배포해 주세요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

alter table public.chat_messages add column if not exists deleted_at timestamptz;

-- 직원은 내가 올린 파일(chat/a/…)을 지울 수 있어요
drop policy if exists "uncleday chat files staff del" on storage.objects;
create policy "uncleday chat files staff del" on storage.objects for delete to authenticated using (bucket_id = 'chat' and public.is_staff() and name like 'a/%');

-- 공통: 메시지(와 같은 묶음 사진)를 지우고, 저장소에서 지울 파일 경로를 돌려줘요
create or replace function public.chat_unsend_do(m chat_messages) returns jsonb
language plpgsql security definer set search_path = public as $$
declare paths jsonb;
begin
  with t as (
    select id, att ->> 'p' p from chat_messages
    where thread_id = m.thread_id and sender = m.sender and deleted_at is null
      and (id = m.id or (m.att ? 'g' and att ->> 'g' = m.att ->> 'g')))
  , u as (
    update chat_messages c set deleted_at = now(), body = '🚫', tr = '{}'::jsonb, orig = null, orig_lang = null,
      att = case when c.att ? 'g' then jsonb_build_object('g', c.att ->> 'g') end   -- 묶음 번호만 남겨서 '삭제된 메시지' 도 한 줄로 보여요
    from t where c.id = t.id returning t.p)
  select coalesce(jsonb_agg(p) filter (where p is not null), '[]'::jsonb) into paths from u;
  -- 대화 목록 미리보기도 바꿔요 (마지막 메시지였으면)
  update chat_threads th set last_body = '🚫 삭제된 메시지'
  where th.id = m.thread_id and not exists (select 1 from chat_messages x where x.thread_id = m.thread_id and x.deleted_at is null and x.id > m.id);
  return paths;
end $$;
revoke all on function public.chat_unsend_do(chat_messages) from public, anon, authenticated;

-- 손님: 5분 안에 보내기 취소 (글만 있는 메시지는 여기서 바로 · 파일이 있으면 Edge Function 'chat-file' 을 거쳐요)
create or replace function public.chat_unsend(t text, bt text, mid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; m chat_messages; paths jsonb;
begin
  th := chat_find(t, bt);
  if th.id is null then raise exception 'Chat not found'; end if;
  select * into m from chat_messages where id = mid and thread_id = th.id and sender = 'guest' and deleted_at is null;
  if not found then raise exception 'Message not found'; end if;
  if m.created_at < now() - interval '5 minutes' then raise exception 'You can only unsend within 5 minutes'; end if;
  if m.att is not null and coalesce(auth.role(), '') <> 'service_role' then raise exception 'Use chat-file to unsend files'; end if;
  paths := chat_unsend_do(m);
  return jsonb_build_object('paths', paths, 'view', chat_view(th, 0));
end $$;
revoke all on function public.chat_unsend(text, text, bigint) from public;
grant execute on function public.chat_unsend(text, text, bigint) to anon, authenticated, service_role;

-- 직원: 내가 보낸 메시지 24시간 안에 지우기 → 지울 파일 경로를 돌려줘요 (관리자 화면이 저장소에서 지워요)
create or replace function public.chat_unsend_admin(mid bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare m chat_messages;
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  select * into m from chat_messages where id = mid and sender = 'admin' and deleted_at is null;
  if not found then raise exception '메시지를 찾지 못했어요'; end if;
  if m.created_at < now() - interval '24 hours' then raise exception '보낸 지 24시간이 지난 메시지는 지울 수 없어요'; end if;
  return chat_unsend_do(m);
end $$;
revoke all on function public.chat_unsend_admin(bigint) from public, anon;
grant execute on function public.chat_unsend_admin(bigint) to authenticated;

-- 손님 화면: 지운 메시지 표시 (del) — 나머지는 그대로
create or replace function public.chat_view(th public.chat_threads, since bigint) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when th.id is null then jsonb_build_object('token', null, 'messages', '[]'::jsonb) else jsonb_build_object(
    'token', th.token, 'name', th.name, 'contact', th.contact, 'booking', (select code from bookings where id = th.booking_id),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'from', m.sender, 'body', m.body, 'at', m.created_at, 'auto', m.orig is not null,
                                                              'att', case when m.att is null then null else m.att - 'p' end, 'del', m.deleted_at is not null) order by m.id)
                          from chat_messages m where m.thread_id = th.id and (m.id > coalesce(since, 0) or m.deleted_at > now() - interval '1 minute')), '[]'::jsonb),
    'unread', (select count(*) from chat_messages m where m.thread_id = th.id and m.sender = 'admin' and m.deleted_at is null and m.created_at > coalesce(th.guest_seen_at, 'epoch'))) end
$$;
revoke all on function public.chat_view(public.chat_threads, bigint) from public, anon, authenticated;

-- ===============================================================
-- universe42: 📒 손님 시술 기록 (손님 ↔ 가게 공유 · CRM)
--  · 방문이 끝나면 가게(사장님 · 직원)가 시술 기록을 남겨요
--      - 손님용 메모 (pub): 받은 시술 · 다음에 추천하는 시술 → 손님 예약확인증에 보여요 (손님 말로 자동 번역)
--      - 가게 전용 메모 (priv): 강도 · 주의할 점 등 → 그 가게와 엉클데이 관리자만 봐요
--  · 사장님 페이지 예약 상세에서 그 손님의 지난 시술 내역을 봐요
--      - 우리 가게에서 받은 시술: 날짜 · 메뉴 · 손님용 메모 · 가게 전용 메모
--      - 다른 가게에서 받은 시술은 사장님에게 안 보여요. 현장에서 손님에게 "엉클데이 시술 기록 보여 주세요" 하면
--        손님이 예약확인증의 '📒 내 시술 기록 → 🇻🇳 사장님께 보여 주기' 화면을 직접 보여 줘요 (손님이 고르는 방식)
--  · 손님 연락처는 지금처럼 사장님에게 절대 안 보여요
--  · 같은 손님 = CRM 과 같은 기준 (같은 연락처로 들어온 예약 → bookings.customer_id)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create table if not exists public.visit_notes (
  booking_id  uuid primary key references public.bookings(id) on delete cascade,
  shop_id     text,
  pub         text,                                  -- 손님용 (손님도 봐요)
  priv        text,                                  -- 가게 전용
  lang        text,                                  -- 쓴 말 (대개 vi)
  pub_tr      jsonb not null default '{}'::jsonb,    -- 손님용 메모 번역 { ko: "…", en: "…" }
  author      text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.visit_notes enable row level security;
drop policy if exists admin_all on public.visit_notes;
create policy admin_all on public.visit_notes for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- (예전 초안의 '다른 가게 공유 동의' 는 쓰지 않아요 — 손님이 현장에서 직접 보여 주는 방식으로)
drop function if exists public.customer_history_share(text, boolean);

-- 사장님 · 직원: 이 예약 손님의 시술 내역 (+ 이 예약의 시술 기록)
create or replace function public.owner_history(bid uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings; own jsonb; n jsonb;
begin
  select * into b from bookings where id = bid;
  if not found then raise exception 'Booking not found'; end if;
  perform owner_check(b.shop_id);
  select jsonb_build_object('pub', pub, 'priv', priv, 'author', author, 'updated_at', updated_at) into n from visit_notes where booking_id = b.id;
  if b.customer_id is null then return jsonb_build_object('note', n, 'own', '[]'::jsonb); end if;
  -- 우리 가게에서 받은 시술만 (다른 가게 기록은 손님이 현장에서 직접 보여 줘요)
  select coalesce(jsonb_agg(jsonb_build_object('date', x.visit_date, 'menu', x.menu_name, 'min', x.menu_min, 'people', x.people,
           'mn', (select m -> 'name' from shops s, jsonb_array_elements(s.data -> 'menu') m where s.id = x.shop_id and m -> 'name' ->> 'ko' = x.menu_name limit 1),
           'pub', v.pub, 'priv', v.priv, 'promo', x.promo) order by x.visit_date desc, x.visit_time desc), '[]'::jsonb) into own
  from bookings x left join visit_notes v on v.booking_id = x.id
  where x.customer_id = b.customer_id and x.shop_id = b.shop_id and x.id <> b.id and x.status in ('visited', 'settled');
  return jsonb_build_object('note', n, 'own', own);
end $$;
grant execute on function public.owner_history(uuid) to authenticated;

-- 사장님 · 직원: 시술 기록 저장 (확정된 예약부터 · 방문 후 30일까지)
create or replace function public.owner_note_save(bid uuid, pub text, priv text, lg text default 'vi') returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where id = bid;
  if not found then raise exception 'Booking not found'; end if;
  perform owner_check(b.shop_id);
  if b.status not in ('confirmed', 'shop_ok', 'visited', 'settled') then raise exception 'Only for confirmed or visited bookings'; end if;
  if b.visit_date < vn_today() - 30 then raise exception 'Notes can be written until 30 days after the visit'; end if;
  pub := nullif(left(btrim(coalesce(pub, '')), 1000), ''); priv := nullif(left(btrim(coalesce(priv, '')), 1000), '');
  insert into visit_notes (booking_id, shop_id, pub, priv, lang, author, pub_tr)
  values (b.id, b.shop_id, pub, priv, left(coalesce(lg, 'vi'), 8), actor_name(), '{}'::jsonb)
  on conflict (booking_id) do update set pub = excluded.pub, priv = excluded.priv, lang = excluded.lang, author = excluded.author, updated_at = now(),
    pub_tr = case when visit_notes.pub is distinct from excluded.pub then '{}'::jsonb else visit_notes.pub_tr end;   -- 글이 바뀌면 번역 다시
  return jsonb_build_object('pub', pub, 'priv', priv);
end $$;
grant execute on function public.owner_note_save(uuid, text, text, text) to authenticated;

-- 손님: 내 시술 기록 (예약확인증 열쇠로) — 모든 가게 · 손님용 메모만
create or replace function public.customer_history(t text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where customer_token = t;
  if not found or length(coalesce(t, '')) < 20 then return null; end if;
  if b.customer_id is null then
    return jsonb_build_object('list', coalesce((select jsonb_agg(jsonb_build_object('code', b.code, 'date', b.visit_date, 'menu', b.menu_name, 'shop', b.shop_name,
      'pub', v.pub, 'tr', v.pub_tr, 'lang', v.lang)) from visit_notes v where v.booking_id = b.id and b.status in ('visited', 'settled')), '[]'::jsonb));
  end if;
  return jsonb_build_object(
    'list', coalesce((select jsonb_agg(jsonb_build_object('code', x.code, 'date', x.visit_date, 'menu', x.menu_name, 'shop_id', x.shop_id,
              'mn', (select m -> 'name' from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = x.menu_name limit 1),
              'shop', coalesce(s.data -> 'name', to_jsonb(x.shop_name)), 'pub', v.pub, 'tr', v.pub_tr, 'lang', v.lang) order by x.visit_date desc)
            from bookings x left join visit_notes v on v.booking_id = x.id left join shops s on s.id = x.shop_id
            where x.customer_id = b.customer_id and x.status in ('visited', 'settled')), '[]'::jsonb));
end $$;
grant execute on function public.customer_history(text) to anon, authenticated;


-- 번역 (Edge Function chat-tr 의 { visit: 열쇠, to: 언어 }): 아직 번역 안 된 손님용 메모 → 번역 저장
create or replace function public.visit_tr_src(t text, lg text) returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', v.booking_id, 'text', v.pub)), '[]'::jsonb)
  from bookings b join bookings x on x.customer_id = b.customer_id or x.id = b.id join visit_notes v on v.booking_id = x.id
  where b.customer_token = t and length(coalesce(t, '')) >= 20 and v.pub is not null
    and coalesce(v.lang, 'vi') <> lg and not (v.pub_tr ? lg)
$$;
grant execute on function public.visit_tr_src(text, text) to anon, authenticated;

create or replace function public.visit_tr_save(t text, bid uuid, lg text, txt text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if lg !~ '^[a-z]{2}(-[A-Z]{2})?$' then return; end if;
  update visit_notes v set pub_tr = v.pub_tr || jsonb_build_object(lg, left(coalesce(txt, ''), 1500))
  where v.booking_id = bid and exists (
    select 1 from bookings b join bookings x on x.customer_id = b.customer_id or x.id = b.id
    where b.customer_token = t and length(coalesce(t, '')) >= 20 and x.id = bid);
end $$;
grant execute on function public.visit_tr_save(text, uuid, text, text) to anon, authenticated;

-- ===============================================================
-- universe43: 📒 '내 시술 기록' 따로 보기 (쇼핑몰의 '구매한 상품'처럼 예약과 별도 페이지)
--  · history.html: 지금까지 받은 시술을 한 곳에 — 날짜 · 가게 · 시술 · 가게 메모(손님 말로 번역) · 다시 예약하기
--  · 로그인한 손님: 내 계정의 예약 + 같은 연락처로 한 예약 전부
--  · 로그인 안 한 손님: 예약확인증 열쇠(이 기기에 저장된 예약)로
-- 먼저 universe42 가 실행돼 있어야 해요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

-- 한 줄 모양 (손님용 · 공통)
create or replace function public.history_row(x bookings) returns jsonb
language sql stable security definer set search_path = public as $$
  select jsonb_build_object('code', x.code, 'date', x.visit_date, 'menu', x.menu_name, 'min', x.menu_min, 'people', x.people, 'shop_id', x.shop_id,
    'mn', (select m -> 'name' from shops s, jsonb_array_elements(s.data -> 'menu') m where s.id = x.shop_id and m -> 'name' ->> 'ko' = x.menu_name limit 1),
    'shop', coalesce((select s.data -> 'name' from shops s where s.id = x.shop_id), to_jsonb(x.shop_name)),
    'cat', (select s.data ->> 'cat' from shops s where s.id = x.shop_id),
    'pub', v.pub, 'tr', v.pub_tr, 'lang', v.lang, 't', x.customer_token)
  from (select 1) one left join visit_notes v on v.booking_id = x.id
$$;
revoke all on function public.history_row(bookings) from public, anon, authenticated;

-- 손님: 예약확인증 열쇠로 (같은 연락처의 모든 방문)
create or replace function public.customer_history(t text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where customer_token = t;
  if not found or length(coalesce(t, '')) < 20 then return null; end if;
  return jsonb_build_object('t', t, 'list', coalesce((select jsonb_agg(history_row(x) order by x.visit_date desc, x.visit_time desc)
    from bookings x where (x.id = b.id or (b.customer_id is not null and x.customer_id = b.customer_id)) and x.status in ('visited', 'settled')), '[]'::jsonb));
end $$;
grant execute on function public.customer_history(text) to anon, authenticated;

-- 로그인한 손님: 내 계정 예약 + 같은 연락처 예약
create or replace function public.my_history() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare uid uuid := auth.uid(); tk text;
begin
  if uid is null then return null; end if;
  select customer_token into tk from bookings where user_id = uid order by created_at desc limit 1;
  return jsonb_build_object('t', tk, 'list', coalesce((select jsonb_agg(history_row(x) order by x.visit_date desc, x.visit_time desc)
    from bookings x where (x.user_id = uid or x.customer_id in (select customer_id from bookings where user_id = uid and customer_id is not null))
      and x.status in ('visited', 'settled')), '[]'::jsonb));
end $$;
revoke all on function public.my_history() from public, anon;
grant execute on function public.my_history() to authenticated;

-- ===============================================================
-- universe44: 🔎 검색 동의어 (캐시바이 '검색 동의어' 방식)
--  · 업체 · 카테고리마다 '다른 이름'을 등록하면, 그 말로 검색해도 그 업체가 나와요
--      예) Vinmec-View → 빈맥 · 빈멕   /   Dr. Harvard → 하버드 · 닥터하버드   /   마사지 → 안마 · 스웨디시
--  · 관리자 → 🔎 검색어 탭에서 칩으로 추가 · 삭제 (저장하면 손님 화면에 바로 적용)
--  · 손님이 검색했는데 결과가 0개였던 말은 '못 찾은 검색어'로 모여요 (검색어 · 언어 · 날짜 · 횟수만, 개인 정보 없음)
--    → 그 말을 눌러 바로 동의어로 붙일 수 있어요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요 · 관리자가 고친 동의어는 그대로 둬요)
-- ===============================================================

create table if not exists public.search_synonyms (
  kind        text not null check (kind in ('shop', 'cat')),   -- shop: 업체 id · cat: 카테고리 id (massage, derma …)
  target      text not null,
  words       text[] not null default '{}',
  updated_at  timestamptz not null default now(),
  updated_by  text,
  primary key (kind, target)
);
alter table public.search_synonyms enable row level security;
drop policy if exists syn_read on public.search_synonyms;
create policy syn_read on public.search_synonyms for select to anon, authenticated using (true);
drop policy if exists syn_staff on public.search_synonyms;
create policy syn_staff on public.search_synonyms for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- 못 찾은 검색어 (결과 0개) — 하루 단위로 횟수만
create table if not exists public.search_misses (
  q     text not null,
  lang  text not null default '',
  day   date not null default current_date,
  n     int  not null default 1,
  primary key (q, lang, day)
);
alter table public.search_misses enable row level security;
drop policy if exists miss_staff on public.search_misses;
create policy miss_staff on public.search_misses for all to authenticated using (public.is_staff()) with check (public.is_staff());

create or replace function public.search_miss(q text, lg text default '') returns void
language plpgsql security definer set search_path = public as $$
declare w text := lower(btrim(regexp_replace(coalesce(q, ''), '\s+', ' ', 'g')));
begin
  if length(w) < 2 or length(w) > 40 then return; end if;
  if w ~ '[<>{}]|https?:' then return; end if;                      -- 이상한 입력은 버려요
  insert into search_misses (q, lang, day) values (w, left(coalesce(lg, ''), 8), current_date)
  on conflict on constraint search_misses_pkey do update set n = least(search_misses.n + 1, 100000);
end $$;
revoke all on function public.search_miss(text, text) from public;
grant execute on function public.search_miss(text, text) to anon, authenticated;

-- 90일 지난 기록은 지워요 (관리자 화면을 열 때 함께)
create or replace function public.search_miss_list(days int default 30) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_staff() then raise exception '엉클데이 직원만 볼 수 있어요'; end if;
  delete from search_misses where day < current_date - 90;
  return coalesce((select jsonb_agg(x order by x.n desc, x.last desc) from (
    select q, sum(n)::int n, max(day) last, array_agg(distinct nullif(lang, '')) langs
    from search_misses where day >= current_date - greatest(1, least(days, 90)) group by q limit 200) x), '[]'::jsonb);
end $$;
grant execute on function public.search_miss_list(int) to authenticated;

-- 처음 넣어 두는 동의어 (이미 있으면 건드리지 않아요)
insert into public.search_synonyms (kind, target, words, updated_by) values
  ('cat', 'skin',    '{에스테틱,얼굴관리,페이셜,관리샵,여드름,모공,미백}', '기본'),
  ('cat', 'massage', '{안마,발마사지,타이마사지,아로마,스웨디시,지압,전신마사지,풋마사지}', '기본'),
  ('cat', 'spa',     '{사우나,찜질,스크럽,바디케어,커플스파}', '기본'),
  ('cat', 'derma',   '{피부과,보톡스,필러,레이저,리프팅,울쎄라,써마지,스킨부스터,리쥬란}', '기본'),
  ('cat', 'surgery', '{성형외과,성형,쌍꺼풀,쌍수,코성형,지방흡입,가슴성형,윤곽}', '기본'),
  ('cat', 'hair',    '{미용실,헤어샵,두피,헤드스파,샴푸,염색,펌}', '기본'),
  ('cat', 'nail',    '{네일샵,손톱,젤네일,페디큐어,속눈썹,래쉬}', '기본'),
  ('cat', 'body',    '{제모,왁싱,슈가링,체형관리}', '기본'),
  ('cat', 'dental',  '{치과,임플란트,치아미백,라미네이트,스케일링}', '기본'),
  ('shop', 'dahan-spa',            '{다한,다한마사지}', '기본'),
  ('shop', 'azit-spa',             '{아짓스파,아지트}', '기본'),
  ('shop', 'villa-de-spa',         '{빌라드스파,빌라데스파}', '기본'),
  ('shop', 'rendezvous-spa',       '{랑데부,랑데뷰,참스파,charm spa}', '기본'),
  ('shop', 'moringa-spa',          '{모링가}', '기본'),
  ('shop', 'herbal-spa',           '{허브스파,허벌}', '기본'),
  ('shop', 'sarangbang-spa',       '{사랑방}', '기본'),
  ('shop', 'clover-spa',           '{클로바스파,클로버}', '기본'),
  ('shop', 'sform-clinic',         '{에스폼,에스폼성형외과}', '기본'),
  ('shop', 'doctor-international', '{닥터인터내셔널,인터내셔널성형외과}', '기본'),
  ('shop', 'seoul-plastic-danang', '{서울센터,서울성형,seoul center}', '기본'),
  ('shop', 'dr-harvard',           '{하버드,닥터하버드,하버드성형외과}', '기본'),
  ('shop', 'linh-chau',            '{린쩌우,린차우,린짜우}', '기본'),
  ('shop', 'xuan-truong',          '{쑤언쯔엉,수언트엉,쑤언truong}', '기본'),
  ('shop', 'golden-lotus-spa',     '{골든로투스,골든로터스}', '기본'),
  ('shop', 'ngo-massage-spa',      '{응오,응오스파}', '기본'),
  ('shop', 'swan-spa',             '{스완}', '기본'),
  ('shop', 'jw-korea-hospital',    '{제이더블유,jw성형외과,제이더블유성형외과}', '기본'),
  ('shop', 'dr-quang-tuan',        '{꽝뚜안,광뚜언,꽝뚜언}', '기본'),
  ('shop', 'dr-thanh-hoa',         '{탄화,타인호아,닥터탄화}', '기본'),
  ('shop', 'villa-aesthetica',     '{빌라에스테틱,빌라에스테티카}', '기본'),
  ('shop', 'paragon-spa',          '{파라곤}', '기본'),
  ('shop', 'la-belle-spa',         '{라벨르,라벨스파,라벨비}', '기본'),
  ('shop', 'la-maison-grand-spa',  '{라메종,라메존}', '기본'),
  ('shop', 'vinmec-view',          '{빈맥,빈멕,빈멕뷰,vinmec}', '기본'),
  ('shop', 'dong-a-beauty',        '{동아성형,동아성형외과,동아병원}', '기본'),
  ('shop', 'white-spa-nail',       '{화이트스파,화이트네일}', '기본'),
  ('shop', 'j-spa',                '{제이스파,j스파}', '기본'),
  ('shop', 'w-spa-nail',           '{w네일,더블유스파}', '기본'),
  ('shop', 'lumi-lux-nail',        '{루미럭스,루미}', '기본'),
  ('shop', 'aramsa-nails',         '{아람사,아람사스파}', '기본'),
  ('shop', 'vinpearl-spa-nhatrang','{빈펄,빈펄스파,빈펄리조트}', '기본'),
  ('shop', 'cho-ray-aesthetic',    '{초레이,쪼라이,쩌라이}', '기본'),
  ('shop', 'dr-dung-clinic',       '{닥터둥,닥터중,둥클리닉}', '기본'),
  ('shop', 'anna-huynh',           '{안나,안나후인,안나훈}', '기본'),
  ('shop', 'vvs-nhatrang',         '{브이브이에스,vvs성형외과}', '기본'),
  ('shop', 'seras-spa',            '{세라스,세라스파}', '기본')
on conflict (kind, target) do nothing;

-- ===============================================================
-- universe45: 📋 피부 · 의료 가게는 '방문 전에 꼭 작성'을 기본으로 켜요
--  · 업종이 피부과(derma) · 성형(surgery) · 피부관리(skin) 인 가게
--  · 아직 아무도 정하지 않은 가게만 켜요 — 관리자나 사장님이 한 번이라도 켜고 끈 가게는 그대로 둬요
--  · 앞으로 새로 넣는 피부 · 의료 가게도 자동으로 켜져요 (관리자 → 업체 편집 → 📋 방문 전 질문에서 끌 수 있어요)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create or replace function public.shop_survey_req_default() returns trigger
language plpgsql as $$
begin
  if new.data ->> 'cat' in ('derma', 'surgery', 'skin') and not coalesce(new.data -> 'survey', '{}'::jsonb) ? 'req' then
    new.data := jsonb_set(new.data, '{survey}', coalesce(new.data -> 'survey', '{}'::jsonb) || '{"req": true}'::jsonb);
  end if;
  return new;
end $$;

drop trigger if exists shop_survey_req_default on public.shops;
create trigger shop_survey_req_default before insert or update of data on public.shops
  for each row execute function public.shop_survey_req_default();

-- 지금 있는 가게
update public.shops set data = data
where data ->> 'cat' in ('derma', 'surgery', 'skin') and not coalesce(data -> 'survey', '{}'::jsonb) ? 'req';

-- 확인: 켜진 가게 수
select data ->> 'cat' as 업종, count(*) filter (where (data -> 'survey' ->> 'req')::boolean) as 꼭작성_켜짐, count(*) as 전체
from public.shops where data ->> 'cat' in ('derma', 'surgery', 'skin') group by 1 order by 1;

-- ===============================================================
-- universe46: 🔎 검색 동의어 → 업체 페이지 해시태그 (캐시바이 상세페이지 해시태그 방식)
--  · 동의어 중 '👁 보이기'를 켠 말만 업체 상세 화면에 #해시태그로 보여요 (한국어 화면)
--  · 구글 · 네이버가 읽는 업체 페이지(s/업체/)에도 같은 해시태그가 들어가요 → 그 말로 검색해도 우리 페이지가 걸려요
--  · 해시태그를 누르면 그 말로 검색한 업체 목록이 나와요
--  · 오타 · 줄임말은 보이기를 끄고 사이트 안 검색에만 쓰세요
-- 먼저 universe44 가 실행돼 있어야 해요. Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

alter table public.search_synonyms add column if not exists shown text[] not null default '{}';

-- 처음 한 번: 업체 동의어 중 한글로만 된 이름은 보이게 켜 둬요 (이미 고친 업체는 그대로)
update public.search_synonyms
set shown = coalesce((select array_agg(w) from unnest(words) w where w ~ '^[가-힣 ]+$'), '{}')
where kind = 'shop' and shown = '{}' and updated_by = '기본';

select count(*) filter (where cardinality(shown) > 0) as 해시태그_있는_업체, sum(cardinality(shown)) as 해시태그_수 from public.search_synonyms where kind = 'shop';

-- ===============================================================
-- universe47: 🔎 업체 41곳 검색어 · #해시태그 채우기
--  · 업체마다 '도시 + 특징 + 업종' 모양의 해시태그 (예: 나트랑 커플 스파 · 다낭 한시장 근처 마사지)
--    → 업체 상세 화면과 구글 · 네이버용 업체 페이지에 #해시태그로 보여요
--  · 다른 한글 표기 · 오타 · 줄임말은 사이트 안 검색에만 써요 (해시태그로는 안 보여요)
--  · 관리자가 이미 넣은 말은 지우지 않아요. 관리자가 손댄 업체의 해시태그는 그대로 두고 빈 자리만 채워요
--  · 해시태그는 업체마다 10개까지 (넘으면 앞에서부터 10개)
-- 먼저 universe44 · 46 이 실행돼 있어야 해요. Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

with v(target, words, shown) as (values
  ('dahan-spa', array['다한스파','다낭 다한스파','다낭 한국어 마사지','다낭 픽업 마사지','다낭 핫스톤 마사지','다낭 임산부 마사지','다낭 대나무 마사지','다한','다한마사지','다한 스파']::text[], array['다한스파','다낭 다한스파','다낭 한국어 마사지','다낭 픽업 마사지','다낭 핫스톤 마사지','다낭 임산부 마사지','다낭 대나무 마사지']::text[]),
  ('azit-spa', array['아지트스파','다낭 아지트스파','한시장 마사지','다낭 한시장 근처 마사지','다낭 공항 샌딩 마사지','다낭 포핸드 마사지','다낭 키즈 마사지','아짓스파','아지트']::text[], array['아지트스파','다낭 아지트스파','한시장 마사지','다낭 한시장 근처 마사지','다낭 공항 샌딩 마사지','다낭 포핸드 마사지','다낭 키즈 마사지']::text[]),
  ('villa-de-spa', array['빌라드스파','다낭 빌라드스파','롯데마트 마사지','다낭 롯데마트 근처 마사지','다낭 픽업 샌딩 마사지','다낭 짐 보관 마사지','빌라데스파','빌라 드스파']::text[], array['빌라드스파','다낭 빌라드스파','롯데마트 마사지','다낭 롯데마트 근처 마사지','다낭 픽업 샌딩 마사지','다낭 짐 보관 마사지']::text[]),
  ('view-spa', array['뷰스파','다낭 뷰스파','한시장 마사지','다낭 한강 뷰 마사지','다낭 한국인 매니저 마사지','다낭 키즈 마사지','뷰 스파','view스파']::text[], array['뷰스파','다낭 뷰스파','한시장 마사지','다낭 한강 뷰 마사지','다낭 한국인 매니저 마사지','다낭 키즈 마사지']::text[]),
  ('rendezvous-spa', array['랑데뷰스파','다낭 랑데뷰 스파','미케비치 마사지','다낭 사우나 스파','다낭 커플 스파','랑데부','랑데뷰','참스파','charm spa']::text[], array['랑데뷰스파','다낭 랑데뷰 스파','미케비치 마사지','다낭 사우나 스파','다낭 커플 스파']::text[]),
  ('moringa-spa', array['모링가스파','다낭 모링가 스파','다낭 바디 스크럽','다낭 임산부 마사지','다낭 스파 패키지','다낭 마사지 네일','모링가']::text[], array['모링가스파','다낭 모링가 스파','다낭 바디 스크럽','다낭 임산부 마사지','다낭 스파 패키지','다낭 마사지 네일']::text[]),
  ('herbal-spa', array['허벌스파','다낭 허벌스파','다낭 포핸드 마사지','다낭 산전 마사지','다낭 한국어 마사지','허브스파','허벌']::text[], array['허벌스파','다낭 허벌스파','다낭 포핸드 마사지','다낭 산전 마사지','다낭 한국어 마사지']::text[]),
  ('sarangbang-spa', array['사랑방스파','다낭 사랑방 스파','다낭 쑥찜질','다낭 때밀이','미케비치 스파','다낭 한국인 스파','사랑방','사랑방 목욕탕']::text[], array['사랑방스파','다낭 사랑방 스파','다낭 쑥찜질','다낭 때밀이','미케비치 스파','다낭 한국인 스파']::text[]),
  ('papaya-spa', array['파파야스파','다낭 파파야 스파','다낭 발마사지','다낭 카드 결제 마사지','파파야']::text[], array['파파야스파','다낭 파파야 스파','다낭 발마사지','다낭 카드 결제 마사지']::text[]),
  ('clover-spa', array['클로버스파','다낭 클로버 스파','다낭 스웨디시','다낭 타이 마사지','다낭 족욕 마사지','다낭 한국어 메뉴 마사지','클로바스파','클로버']::text[], array['클로버스파','다낭 클로버 스파','다낭 스웨디시','다낭 타이 마사지','다낭 족욕 마사지','다낭 한국어 메뉴 마사지']::text[]),
  ('sform-clinic', array['에스폼 성형외과','다낭 에스폼','다낭 안면거상','다낭 성형외과','다낭 눈성형','다낭 사각턱','에스폼','sform','에스폼성형외과']::text[], array['에스폼 성형외과','다낭 에스폼','다낭 안면거상','다낭 성형외과','다낭 눈성형','다낭 사각턱']::text[]),
  ('doctor-international', array['닥터인터내셔널','다낭 닥터인터내셔널','다낭 코성형','다낭 가슴성형','다낭 지방흡입','다낭 성형 통역','인터내셔널성형외과','닥터 인터내셔널']::text[], array['닥터인터내셔널','다낭 닥터인터내셔널','다낭 코성형','다낭 가슴성형','다낭 지방흡입','다낭 성형 통역']::text[]),
  ('seoul-plastic-danang', array['서울성형외과 다낭','다낭 서울센터','다낭 코성형','다낭 성형외과','다낭 성형 무료상담','다낭 안면거상','서울센터','서울성형','seoul center']::text[], array['서울성형외과 다낭','다낭 서울센터','다낭 코성형','다낭 성형외과','다낭 성형 무료상담','다낭 안면거상']::text[]),
  ('dr-harvard', array['닥터하버드','다낭 닥터하버드','하버드 성형외과','다낭 성형외과','다낭 눈성형','다낭 주말 진료 성형','하버드','하버드성형외과']::text[], array['닥터하버드','다낭 닥터하버드','하버드 성형외과','다낭 성형외과','다낭 눈성형','다낭 주말 진료 성형']::text[]),
  ('linh-chau', array['린쩌우 클리닉','다낭 린쩌우','다낭 안면거상','다낭 눈성형','다낭 지방흡입','린차우','린짜우','린쩌우']::text[], array['린쩌우 클리닉','다낭 린쩌우','다낭 안면거상','다낭 눈성형','다낭 지방흡입']::text[]),
  ('xuan-truong', array['쑤언쯔엉 미용','다낭 쑤언쯔엉','다낭 필러','다낭 피부과','수언트엉','쑤언truong','쑤언쯔엉']::text[], array['쑤언쯔엉 미용','다낭 쑤언쯔엉','다낭 필러','다낭 피부과']::text[]),
  ('golden-lotus-spa', array['골든로터스','호치민 골든로터스','호치민 사우나','호치민 발마사지','호치민 한국어 마사지','호치민 팁 포함 마사지','골든로투스','골든 로투스']::text[], array['골든로터스','호치민 골든로터스','호치민 사우나','호치민 발마사지','호치민 한국어 마사지','호치민 팁 포함 마사지']::text[]),
  ('ngo-massage-spa', array['응오스파','호치민 응오스파','떤선녓 공항 마사지','호치민 공항 근처 마사지','호치민 사우나 자쿠지','호치민 팁 포함 마사지','응오','ngo spa']::text[], array['응오스파','호치민 응오스파','떤선녓 공항 마사지','호치민 공항 근처 마사지','호치민 사우나 자쿠지','호치민 팁 포함 마사지']::text[]),
  ('swan-spa', array['스완스파','호치민 스완스파','호치민 헤드스파','호치민 짐 보관 마사지','호치민 공항 픽업 마사지','스완']::text[], array['스완스파','호치민 스완스파','호치민 헤드스파','호치민 짐 보관 마사지','호치민 공항 픽업 마사지']::text[]),
  ('jw-korea-hospital', array['JW성형외과','호치민 JW성형외과','호치민 가슴성형','호치민 안면거상','호치민 엉덩이 리프팅','제이더블유','제이더블유성형외과','jw코리아']::text[], array['JW성형외과','호치민 JW성형외과','호치민 가슴성형','호치민 안면거상','호치민 엉덩이 리프팅']::text[]),
  ('dr-quang-tuan', array['닥터꽝뚜언','호치민 꽝뚜언 성형외과','호치민 코성형','호치민 안면거상','호치민 지방흡입','호치민 성형 무료상담','꽝뚜안','광뚜언','꽝뚜언']::text[], array['닥터꽝뚜언','호치민 꽝뚜언 성형외과','호치민 코성형','호치민 안면거상','호치민 지방흡입','호치민 성형 무료상담']::text[]),
  ('dr-thanh-hoa', array['닥터탄호아','호치민 탄호아 성형외과','호치민 지방이식','호치민 안면거상','호치민 눈성형','탄화','타인호아','닥터탄화']::text[], array['닥터탄호아','호치민 탄호아 성형외과','호치민 지방이식','호치민 안면거상','호치민 눈성형']::text[]),
  ('villa-aesthetica', array['빌라에스테티카','호치민 빌라에스테티카','타오디엔 피부과','호치민 필러','호치민 주름치료','호치민 쿨스컬핑','빌라에스테틱','빌라 에스테틱']::text[], array['빌라에스테티카','호치민 빌라에스테티카','타오디엔 피부과','호치민 필러','호치민 주름치료','호치민 쿨스컬핑']::text[]),
  ('paragon-spa', array['파라곤스파','하노이 파라곤 스파','하노이 서호 마사지','하노이 한국인 사장 마사지','하노이 스웨디시','하노이 딥티슈','파라곤']::text[], array['파라곤스파','하노이 파라곤 스파','하노이 서호 마사지','하노이 한국인 사장 마사지','하노이 스웨디시','하노이 딥티슈']::text[]),
  ('la-belle-spa', array['라벨르비스파','하노이 라벨르 스파','하노이 올드쿼터 마사지','하노이 대나무 마사지','하노이 포핸드 마사지','하노이 타이 마사지','라벨르','라벨스파','라벨비']::text[], array['라벨르비스파','하노이 라벨르 스파','하노이 올드쿼터 마사지','하노이 대나무 마사지','하노이 포핸드 마사지','하노이 타이 마사지']::text[]),
  ('la-maison-grand-spa', array['라메종 스파','하노이 라메종','하노이 올드쿼터 마사지','하노이 사우나','하노이 바디 스크럽','하노이 스파 패키지','라메종','라메존']::text[], array['라메종 스파','하노이 라메종','하노이 올드쿼터 마사지','하노이 사우나','하노이 바디 스크럽','하노이 스파 패키지']::text[]),
  ('vinmec-view', array['빈멕뷰','하노이 빈멕','하노이 성형외과','하노이 피부미용','하노이 대형병원 성형','빈맥','빈멕','vinmec']::text[], array['빈멕뷰','하노이 빈멕','하노이 성형외과','하노이 피부미용','하노이 대형병원 성형']::text[]),
  ('dong-a-beauty', array['동아성형외과','하노이 동아성형','하노이 얼굴윤곽','하노이 성형외과','동아성형','동아병원','동아 뷰티']::text[], array['동아성형외과','하노이 동아성형','하노이 얼굴윤곽','하노이 성형외과']::text[]),
  ('white-spa-nail', array['화이트스파','나트랑 화이트스파','나트랑 젤네일','나트랑 키즈 네일','나트랑 한국인 사장 네일','나트랑 짐 보관','화이트네일','화이트 네일']::text[], array['화이트스파','나트랑 화이트스파','나트랑 젤네일','나트랑 키즈 네일','나트랑 한국인 사장 네일','나트랑 짐 보관']::text[]),
  ('j-spa', array['제이스파','나트랑 제이스파','나트랑 해피아워 마사지','나트랑 시내 마사지','나트랑 임산부 마사지','j스파','J 스파']::text[], array['제이스파','나트랑 제이스파','나트랑 해피아워 마사지','나트랑 시내 마사지','나트랑 임산부 마사지']::text[]),
  ('well-spa', array['웰스파','나트랑 웰스파','나트랑 카톡 예약 마사지','나트랑 짐 보관 샤워 마사지','나트랑 핫스톤 마사지','웰 스파','well스파']::text[], array['웰스파','나트랑 웰스파','나트랑 카톡 예약 마사지','나트랑 짐 보관 샤워 마사지','나트랑 핫스톤 마사지']::text[]),
  ('grand-spa-nhatrang', array['그랜드스파','나트랑 그랜드스파','나트랑 단체 마사지','나트랑 가족 마사지','나트랑 허브볼 마사지','나트랑 족욕','그랜드 스파','그랜드']::text[], array['그랜드스파','나트랑 그랜드스파','나트랑 단체 마사지','나트랑 가족 마사지','나트랑 허브볼 마사지','나트랑 족욕']::text[]),
  ('w-spa-nail', array['더블유네일','나트랑 더블유 네일','나트랑 네일아트','나트랑 왁싱','w네일','더블유스파','W 네일']::text[], array['더블유네일','나트랑 더블유 네일','나트랑 네일아트','나트랑 왁싱']::text[]),
  ('lumi-lux-nail', array['루미럭스 네일','나트랑 루미럭스','나트랑 젤네일','나트랑 아크릴 네일','나트랑 네일아트','루미럭스','루미']::text[], array['루미럭스 네일','나트랑 루미럭스','나트랑 젤네일','나트랑 아크릴 네일','나트랑 네일아트']::text[]),
  ('aramsa-nails', array['아람사 네일','나트랑 아람사','나트랑 키즈 네일','나트랑 반나절 패키지','나트랑 공항 픽업 네일','아람사','아람사스파']::text[], array['아람사 네일','나트랑 아람사','나트랑 키즈 네일','나트랑 반나절 패키지','나트랑 공항 픽업 네일']::text[]),
  ('vinpearl-spa-nhatrang', array['빈펄 스파','나트랑 빈펄 스파','빈펄 리조트 스파','나트랑 리조트 스파','나트랑 커플 스파','빈펄','빈펄스파','빈펄리조트']::text[], array['빈펄 스파','나트랑 빈펄 스파','빈펄 리조트 스파','나트랑 리조트 스파','나트랑 커플 스파']::text[]),
  ('cho-ray-aesthetic', array['쩌러이 미용센터','나트랑 쩌러이','나트랑 코성형','나트랑 쌍꺼풀','나트랑 V라인','초레이','쪼라이','쩌라이']::text[], array['쩌러이 미용센터','나트랑 쩌러이','나트랑 코성형','나트랑 쌍꺼풀','나트랑 V라인']::text[]),
  ('dr-dung-clinic', array['닥터중 클리닉','나트랑 닥터중','나트랑 필러','나트랑 피부과','닥터둥','닥터중','둥클리닉']::text[], array['닥터중 클리닉','나트랑 닥터중','나트랑 필러','나트랑 피부과']::text[]),
  ('anna-huynh', array['안나후인 클리닉','나트랑 안나후인','나트랑 보톡스','나트랑 필러','나트랑 하이푸','안나','안나후인','안나훈']::text[], array['안나후인 클리닉','나트랑 안나후인','나트랑 보톡스','나트랑 필러','나트랑 하이푸']::text[]),
  ('vvs-nhatrang', array['VVS 성형외과','나트랑 VVS','나트랑 쌍꺼풀','나트랑 성형외과','나트랑 매몰 쌍꺼풀','브이브이에스','vvs성형외과']::text[], array['VVS 성형외과','나트랑 VVS','나트랑 쌍꺼풀','나트랑 성형외과','나트랑 매몰 쌍꺼풀']::text[]),
  ('seras-spa', array['세라스 스파','나트랑 세라스','나트랑 스킨케어','나트랑 피부관리','세라스','세라스파']::text[], array['세라스 스파','나트랑 세라스','나트랑 스킨케어','나트랑 피부관리']::text[])
)
insert into public.search_synonyms as s (kind, target, words, shown, updated_by)
select 'shop', target, words, shown, '기본' from v
on conflict (kind, target) do update set
  -- 띄어쓰기 · 대소문자만 다른 말은 한 번만
  words = s.words || array(select w from unnest(excluded.words) w
                           where not (lower(replace(w, ' ', '')) = any(array(select lower(replace(o, ' ', '')) from unnest(s.words) o)))),
  -- 관리자가 아직 손대지 않은 업체(기본)는 이 목록으로 바꾸고, 손댄 업체는 빈 자리만 채워요
  shown = case when s.updated_by = '기본' then excluded.shown
               else (s.shown || array(select w from unnest(excluded.shown) w
                                      where not (lower(replace(w, ' ', '')) = any(array(select lower(replace(o, ' ', '')) from unnest(s.shown) o)))))[1:10] end,
  updated_at = now();

-- 확인
select count(*) as 업체, sum(cardinality(words)) as 검색어, sum(cardinality(shown)) as 해시태그 from public.search_synonyms where kind = 'shop';

-- ===============================================================
-- universe48: 🔍 업체 정보 검수 · 🖼️ 이미지 검수 (캐시바이 방식)
--  · shop_sources: 업체마다 홈페이지 · 페이스북 링크, 홈페이지에서 모아 온 정보(초안), 검수 상태, 사진 사용 허락
--      → 직원만 봐요. 손님 업체 화면에서 직원이 로그인하면 [홈페이지] [페이스북] 버튼이 떠요 (비교하며 검수)
--  · shop_media: 업체 사진 후보 → 원본 | 작업본 | 실제 노출 비교 → 판정 (통과 · 문제 · 보류)
--      출처: field(현장에서 우리가 찍음) · owner(업체가 준 · 허락) · site(홈페이지 후보 — 허락 전엔 공개 안 됨)
--      공개는 '통과' + (현장 사진 또는 사진 사용 허락받은 업체) 일 때만
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create table if not exists public.shop_sources (
  shop_id      text primary key,
  web          text,                                   -- 공식 홈페이지
  fb           text,                                   -- 페이스북
  other        jsonb not null default '{}'::jsonb,     -- 잘로 · 인스타 · 카카오 등
  crawled      jsonb,                                  -- 모아 온 정보 { hours, address, phone, menu:[{name,minutes,price}], features, src:[url] }
  crawled_at   timestamptz,
  review       text not null default 'none' check (review in ('none', 'todo', 'done', 'skip')),   -- 정보 검수
  reviewed_at  timestamptz,
  reviewed_by  text,
  photo_ok     boolean not null default false,         -- 업체가 사진 사용을 허락했나
  photo_note   text,                                   -- 허락 받은 방법 · 날짜 (계약서 · 잘로 등)
  updated_at   timestamptz not null default now()
);
alter table public.shop_sources enable row level security;
drop policy if exists src_staff on public.shop_sources;
create policy src_staff on public.shop_sources for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- 손님 업체 화면: 직원이면 링크를 돌려줘요 (직원이 아니면 null)
create or replace function public.staff_shop_links(sid text) returns jsonb
language sql stable security definer set search_path = public as $$
  select case when is_staff() then (select jsonb_build_object('web', web, 'fb', fb, 'review', review, 'photo_ok', photo_ok) from shop_sources where shop_id = sid) end
$$;
grant execute on function public.staff_shop_links(text) to anon, authenticated;

create table if not exists public.shop_media (
  id          bigserial primary key,
  shop_id     text not null,
  source      text not null default 'field' check (source in ('field', 'owner', 'site')),
  orig_url    text,             -- 원본 (현장 사진은 우리 저장소 · 홈페이지 후보는 그 사이트 주소)
  work_url    text,             -- 작업본 (1024px · 밝기 · 자르기)
  verdict     text not null default 'none' check (verdict in ('none', 'pass', 'issue', 'hold')),
  issues      text[] not null default '{}',   -- 날조 · 왜곡 · 글자 · 워터마크 · 사람 얼굴 · 흐림 · 다른 가게
  note        text,
  is_main     boolean not null default false, -- 대표 사진
  created_at  timestamptz not null default now(),
  created_by  text,
  checked_at  timestamptz,
  checked_by  text
);
create index if not exists shop_media_shop on public.shop_media (shop_id);
alter table public.shop_media enable row level security;
drop policy if exists media_staff on public.shop_media;
create policy media_staff on public.shop_media for all to authenticated using (public.is_staff()) with check (public.is_staff());

-- 지금 알고 있는 링크 (11/25 정리한 연락처 시트) — 이미 있으면 그대로
insert into public.shop_sources (shop_id, web, fb, review) values
  ('dahan-spa', 'https://www.dahanspa.com/', 'https://www.facebook.com/luxurydahanspadanang/', 'todo'),
  ('azit-spa', null, null, 'none'),
  ('villa-de-spa', null, 'https://www.facebook.com/danangvilladespa/', 'todo'),
  ('view-spa', null, 'https://www.facebook.com/viewspa126/', 'todo'),
  ('rendezvous-spa', null, 'https://www.facebook.com/rendezvousspa.vn/', 'todo'),
  ('moringa-spa', 'https://moringaspadanang.com/', 'https://www.facebook.com/moringaspanails/', 'todo'),
  ('herbal-spa', 'https://herbalspa.vn/', 'https://www.facebook.com/herbalspadanang/', 'todo'),
  ('sarangbang-spa', null, null, 'none'),
  ('papaya-spa', null, null, 'none'),
  ('clover-spa', 'https://cloverspa.vn/', 'https://www.facebook.com/cloverspavn/', 'todo'),
  ('sform-clinic', null, null, 'none'),
  ('doctor-international', null, 'https://www.facebook.com/doctoraestheticdanang/', 'todo'),
  ('seoul-plastic-danang', null, 'https://www.facebook.com/seoulcenterdanang.vn/', 'todo'),
  ('dr-harvard', 'https://drharvard.vn/', 'https://www.facebook.com/drharvardplasticsurgery/', 'todo'),
  ('linh-chau', 'https://thammyvienlinhchau.com/', 'https://www.facebook.com/thammyvienlinhchau/', 'todo'),
  ('xuan-truong', 'https://thammyxuantruong.com/', 'https://www.facebook.com/bvthammyxuantruong/', 'todo'),
  ('golden-lotus-spa', 'https://saigonwellness.vn/', 'https://www.facebook.com/GoldenLotusSpaQ1/', 'todo'),
  ('ngo-massage-spa', 'https://www.ngospa.vn/', 'https://www.facebook.com/ngospa1/', 'todo'),
  ('swan-spa', 'https://swanspavn.com/', null, 'todo'),
  ('jw-korea-hospital', 'https://jwhospital.vn/', 'https://www.facebook.com/benhvienjw.vn', 'todo'),
  ('dr-quang-tuan', 'https://thammyquangtuan.com/', 'https://www.facebook.com/bacsiquangtuanchuyenkhoaphauthuatthammy', 'todo'),
  ('dr-thanh-hoa', null, null, 'none'),
  ('villa-aesthetica', 'http://www.villaaesthetica.com/', null, 'todo'),
  ('paragon-spa', null, 'https://www.facebook.com/p/Paragon-SPA-100087531035989/', 'todo'),
  ('la-belle-spa', 'https://hanoilabelleviespa.vn/', 'https://www.facebook.com/labellespamassage/', 'todo'),
  ('la-maison-grand-spa', 'https://lamaisonspa.com.vn/grand.html', 'https://www.facebook.com/lamaisonspavn/', 'todo'),
  ('vinmec-view', 'https://www.vinmec.com/eng/', null, 'todo'),
  ('dong-a-beauty', 'https://benhvienthammydonga.vn/', 'https://www.facebook.com/ThamMyDongA/', 'todo'),
  ('white-spa-nail', null, 'https://www.facebook.com/p/White-Spa-Nail-100064704200464/', 'todo'),
  ('j-spa', null, null, 'none'),
  ('well-spa', null, 'https://www.facebook.com/p/Well-Spa-100063464254328/', 'todo'),
  ('grand-spa-nhatrang', null, null, 'none'),
  ('w-spa-nail', null, 'https://www.facebook.com/wspanails/', 'todo'),
  ('lumi-lux-nail', null, 'https://www.facebook.com/p/Lumi-Lux-Nail-Spa-61574584509822/', 'todo'),
  ('aramsa-nails', null, 'https://www.facebook.com/61565089499434/', 'todo'),
  ('vinpearl-spa-nhatrang', 'https://vinpearl.com/en/hotels/vinpearl-resort-spa-nha-trang-bay', 'https://www.facebook.com/vinpearlresortandspanhatrangbay.official/', 'todo'),
  ('cho-ray-aesthetic', null, null, 'none'),
  ('dr-dung-clinic', null, null, 'none'),
  ('anna-huynh', null, null, 'none'),
  ('vvs-nhatrang', null, null, 'none'),
  ('seras-spa', 'https://seraspa.com.vn/', 'https://www.facebook.com/seraspaclinic/', 'todo')
on conflict (shop_id) do nothing;

-- ===============================================================
-- universe49: 📥 업체 정보 1차 수집 결과 (11/26) → 🔍 업체 정보 검수 '모아 온 정보'
--  · 공식 홈페이지 (없으면 공개 예약 · 비교 사이트 · 후기)에서 모은 영업시간 · 주소 · 메뉴 가격 — 초안이에요
--  · 관리자 → 포털 → 🔍 업체 정보 검수에서 원문과 비교하고 [넣기]를 눌러야 손님 화면에 나가요
--  · 페이스북은 자동으로 긁지 않았어요 (페이스북만 있는 곳은 현장 · 사람이 확인)
-- 먼저 universe48 이 실행돼 있어야 해요. Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

with v(shop_id, c) as (values
  ('dahan-spa', '{"hours": null, "address": "498/6 Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng", "note": "홈페이지 가격표가 그림이라 가격은 못 읽었어요 · 영업시간 표시 없음", "menu": [{"name": "60-minute Spa Care Program", "minutes": 60}, {"name": "90-minute Spa Care Program", "minutes": 90}, {"name": "120-minute Spa Care Program", "minutes": 120}, {"name": "Dry Body & Skin Vitality Care"}, {"name": "Aroma Oil Therapy & Skin Nourishment"}, {"name": "Hot Stone Therapy & Thermal Skin Renewal Care"}, {"name": "Bamboo Therapy & Cellulite Skin Improvement"}], "features": ["2017년 호이안에서 시작", "한국어 · 영어 · 베트남어 예약 응대"], "src": ["https://www.dahanspa.com/program", "https://www.dahanspa.com/contact"]}'::jsonb),
  ('moringa-spa', '{"hours": "09:00 - 22:00", "address": "44 Lê Mạnh Trinh, Phước Mỹ, Sơn Trà, Đà Nẵng", "note": "홈페이지에 영업시간이 두 가지(09:30~23:00 / 09:00~22:00, 마지막 예약 21:00)로 적혀 있어요 · 가격은 팁 · 부가세 10% 별도", "menu": [{"name": "Aroma Relaxation Massage", "minutes": 60, "price": "552.000đ"}, {"name": "Traditional Dry Massage", "minutes": 60, "price": "552.000đ"}, {"name": "Pregnancy Massage", "minutes": 90, "price": "851.000đ"}, {"name": "Body Scrub & Massage (Coffee & Pearl)", "minutes": 90, "price": "1.886.000đ"}, {"name": "Kids Massage", "minutes": 60, "price": "497.000đ"}, {"name": "Foot Massage", "minutes": 60, "price": "552.000đ"}, {"name": "Nail Care", "price": "100.000đ"}, {"name": "Hand/Foot Nail Design", "price": "600.000đ"}], "features": ["다낭 시내 · 관광지 무료 이동", "방음 개별 룸", "유기농 제품"], "src": ["https://moringaspadanang.com/", "https://moringaspadanang.com/services.html"]}'::jsonb),
  ('herbal-spa', '{"hours": "09:00 - 22:30", "address": "201 Dương Đình Nghệ, Đà Nẵng", "note": "''từ''(부터) 가격은 최저가예요", "menu": [{"name": "Mộc Bàn Bốn Tay Khô (건식 포핸드)", "minutes": 60, "price": "1.850.000đ"}, {"name": "Mộc Bàn Bốn Tay Khô (건식 포핸드)", "minutes": 90, "price": "2.350.000đ"}, {"name": "Mộc Bàn Bốn Tay Khô (건식 포핸드)", "minutes": 120, "price": "2.800.000đ"}, {"name": "Giao Hưởng Bốn Tay (포핸드)", "price": "từ 1.350.000đ"}, {"name": "Nghệ Thuật Sáu Tay (식스핸드)", "price": "từ 2.100.000đ"}, {"name": "Tuyệt Tác Tám Tay (에잇핸드)", "price": "từ 3.150.000đ"}, {"name": "An Dưỡng Kiểu Herbal (허벌 기본)", "price": "từ 630.000đ"}], "features": ["미케비치 500m", "포핸드 · 에잇핸드 전용 코스"], "src": ["https://herbalspa.vn/vi/chi-nhanh/herbal-spa-221.html", "https://herbalspa.vn/vi/dich-vu-yeu-thich-nhat/massage-bon-tay-da-nang-158.html"]}'::jsonb),
  ('clover-spa', '{"hours": "09:00 - 23:00", "address": "266 Trần Phú, Phước Ninh, Hải Châu, Đà Nẵng", "note": "가격표가 그림이라 가격은 못 읽었어요", "menu": [], "features": ["선인장 · 허벌 · 타이 · 핫스톤 · 시아추 · 스웨디시", "달팽이 껍데기 마사지(Ốc Massage)"], "src": ["https://cloverspa.vn/chi-nhanh.html", "https://cloverspa.vn/bang-gia-clover-spa.html"]}'::jsonb),
  ('dr-harvard', '{"hours": null, "address": "299 Dương Đình Nghệ, An Hải Bắc, Sơn Trà, Đà Nẵng", "note": "영업시간 표시 없음", "menu": [{"name": "Nose implant (L silicone)", "price": "15.000.000 VND"}, {"name": "Nose implant (Surgiform)", "price": "25.000.000 VND"}, {"name": "Nasal tip plasty", "price": "25.000.000 – 30.000.000 VND"}, {"name": "Double eyelid blepharoplasty", "price": "25.000.000 VND"}, {"name": "Lower eyelid (skin & fat)", "price": "30.000.000 VND"}, {"name": "Endoscopic brow lift", "price": "40.000.000 VND"}, {"name": "Total forehead lift", "price": "50.000.000 – 70.000.000 VND"}, {"name": "Buccal fat removal", "price": "25.000.000 – 30.000.000 VND"}, {"name": "Chin augmentation (implant)", "price": "28.000.000 VND"}, {"name": "Chin augmentation (fat graft)", "price": "20.000.000 VND"}], "features": ["여드름 · 마이크로니들 · PRP · 레이저 피부 시술도 있음"], "src": ["https://drharvard.vn/bang-gia/", "https://drharvard.vn/vi/lien-he/"]}'::jsonb),
  ('linh-chau', '{"hours": "08:00 - 18:00 (월~토)", "address": "06 Ngô Gia Tự, Thạch Thang, Hải Châu, Đà Nẵng", "note": "가격표 없음", "menu": [], "features": ["Huỳnh Thái Sơn 박사 직접 상담 (경력 25년+)", "코 · 눈 · 가슴 · 이마거상"], "src": ["https://thammyvienlinhchau.com/", "https://thammyvienlinhchau.com/dich-vu/"]}'::jsonb),
  ('xuan-truong', '{"hours": null, "address": null, "note": "⚠ 홈페이지에는 호치민 본점 주소만 있고 다낭 지점 주소 · 영업시간이 없어요 · 가격은 2022년 글이라 확인 필요", "menu": [{"name": "Cắt mí mắt (쌍꺼풀)", "price": "10.000.000 – 15.000.000 VND"}], "features": ["보건부 허가 01649/BYT-GPHĐ"], "src": ["https://thammyxuantruong.com/lien-he/", "https://thammyxuantruong.com/bang-gia-cat-mi-mat-moi-nhat/"]}'::jsonb),
  ('golden-lotus-spa', '{"hours": "09:00 - 23:00", "address": "15 Thái Văn Lung, Quận 1, TP.HCM", "note": "메뉴 · 가격이 예약 창 안에 있어 못 읽었어요", "menu": [], "features": ["사이공 23년 운영", "팁 포함 · 짐 보관"], "src": ["https://saigonwellness.vn/"]}'::jsonb),
  ('ngo-massage-spa', '{"hours": "11:00 - 22:00", "address": "44 Cửu Long, Tân Sơn Hòa, TP.HCM", "note": null, "menu": [{"name": "Liệu pháp đả thông kinh mạch (경락)", "minutes": 60, "price": "500.000đ"}, {"name": "Liệu pháp đả thông kinh mạch (경락)", "minutes": 90, "price": "600.000đ"}, {"name": "Bazan hot stone (현무암 핫스톤)", "minutes": 90, "price": "550.000đ"}, {"name": "Himalaya salt stone massage", "minutes": 90, "price": "650.000đ"}, {"name": "Ngõ''s Signature", "minutes": 60, "price": "550.000đ"}, {"name": "Ngõ''s Signature", "minutes": 90, "price": "650.000đ"}, {"name": "Natural facial care", "minutes": 60, "price": "350.000đ"}, {"name": "Linh Chi rejuvenation facial", "minutes": 75, "price": "900.000đ"}, {"name": "Hair & scalp care (헤드스파)", "minutes": 60, "price": "150.000đ"}], "features": ["떤선녓 공항 근처", "개별 룸", "허브 목욕"], "src": ["https://www.ngospa.vn/", "https://ngospa.vn/ngos-signature"]}'::jsonb),
  ('swan-spa', '{"hours": null, "address": "181A Điện Biên Phủ, Tân Định, TP.HCM", "note": "영업시간 표시 없음", "menu": [{"name": "Signature Basic", "minutes": 90, "price": "680,000VND"}, {"name": "Signature Basic", "minutes": 120, "price": "860,000VND"}, {"name": "Signature Basic + Shampoo", "minutes": 105, "price": "800,000VND"}, {"name": "Signature Basic + Shampoo", "minutes": 135, "price": "980,000VND"}, {"name": "Aroma Body Massage", "minutes": 60, "price": "550,000VND"}, {"name": "Aroma Body Massage", "minutes": 90, "price": "680,000VND"}, {"name": "Foot Massage", "minutes": 60, "price": "550,000VND"}, {"name": "Four Hands Massage", "minutes": 90, "price": "980,000VND"}, {"name": "Hair Wash & Hair Care", "minutes": 45, "price": "450,000VND"}, {"name": "Facial Care", "minutes": 30, "price": "350,000VND"}], "features": ["짐 보관 · 샤워 무료", "공항 드롭 무료"], "src": ["https://swanspavn.com/"]}'::jsonb),
  ('jw-korea-hospital', '{"hours": "08:00 - 18:00 (월~토 · 일요일 08:00~12:00)", "address": "50 Tôn Thất Tùng, Bến Thành, Quận 1, TP.HCM", "note": "홈페이지에 가격 없음", "menu": [], "features": ["보건부 허가 종합병원 (성형 · 치과 · 피부)", "외국인 24시간 상담", "외국인 공항 픽업"], "src": ["https://jwhospital.vn/policy/contact-jw-korea-hospital/", "https://jwhospital.vn/jw-anesthetic-hospital/about-us/"]}'::jsonb),
  ('dr-quang-tuan', '{"hours": null, "address": "City International Hospital, TP.HCM", "note": "가격 없음 · 진료 병원이 City International Hospital 로 적혀 있어요", "menu": [{"name": "Facelift (안면거상)"}, {"name": "Facial fat grafting (얼굴 지방이식)"}, {"name": "Rhinoplasty (코성형)"}, {"name": "Breast surgery (가슴성형)"}, {"name": "Breast lift"}, {"name": "Liposuction (지방흡입)"}, {"name": "Abdominoplasty (복부성형)"}], "features": ["경력 10년+", "국제병원(City International Hospital)에서 진료"], "src": ["https://thammyquangtuan.com/", "https://thammyquangtuan.com/contact-us"]}'::jsonb),
  ('villa-aesthetica', '{"hours": null, "address": null, "phone": null, "note": "⚠ 홈페이지가 정지(suspended) 상태예요 · 영업 중인지 현장 확인 필요", "menu": [], "features": [], "src": ["http://www.villaaesthetica.com/"]}'::jsonb),
  ('la-belle-spa', '{"hours": "09:00 - 22:00", "address": "48 Lương Văn Can, Hoàn Kiếm, Hà Nội", "note": "마사지 단품은 시간별 가격이 여러 개라 패키지 · 페이셜 위주로 모았어요", "menu": [{"name": "La Belle Signature Package", "minutes": 255, "price": "3.490.000 VND"}, {"name": "Romantic Honeymoon Package (커플)", "minutes": 210, "price": "5.390.000 VND"}, {"name": "Spirit of Vietnam", "minutes": 210, "price": "3.290.000 VND"}, {"name": "Relaxation Package for her", "minutes": 240, "price": "3.190.000 VND"}, {"name": "Relaxation Package for him", "minutes": 210, "price": "3.090.000 VND"}, {"name": "La Belle Classic Facial", "minutes": 60, "price": "1.090.000 VND"}, {"name": "Luxury Facial", "minutes": 60, "price": "1.290.000 VND"}, {"name": "Fantastic Treatment Combo", "minutes": 150, "price": "3.090.000 VND"}], "features": ["돌 · 대나무 시그니처 마사지", "포핸드 마사지", "베트남 전통 마사지 (지압 · 딥티슈 · 스트레칭)"], "src": ["https://hanoilabelleviespa.vn/our-menu/spa-packages/", "https://hanoilabelleviespa.vn/our-menu/facial-treatment/"]}'::jsonb),
  ('la-maison-grand-spa', '{"hours": "09:00 - 22:00", "address": "18-24 Nhà Chung, Hoàn Kiếm, Hà Nội", "note": "가격은 봉사료 · 세금 별도(++) · 마지막 예약 21:00 · 주소가 18-24 Nhà Chung 으로 바뀌어 있어요", "menu": [{"name": "Vietnamese Traditional Massage", "minutes": 60, "price": "850,000 VND"}, {"name": "Vietnamese Traditional Massage", "minutes": 90, "price": "1,257,000 VND"}, {"name": "Vietnamese Traditional Massage", "minutes": 120, "price": "1,679,000 VND"}, {"name": "Swedish Massage", "minutes": 60, "price": "783,000 VND"}, {"name": "Swedish Massage", "minutes": 90, "price": "1,133,000 VND"}, {"name": "Hot Stone Massage", "minutes": 75, "price": "1,087,000 VND"}, {"name": "Hot Stone Massage", "minutes": 90, "price": "1,308,000 VND"}, {"name": "Thai Traditional Massage", "minutes": 60, "price": "1,123,000 VND"}, {"name": "Thai Traditional Massage", "minutes": 90, "price": "1,329,000 VND"}, {"name": "Sport Massage", "minutes": 75, "price": "1,087,000 VND"}], "features": ["여러 마사지를 섞은 Maison 마사지"], "src": ["https://lamaisonspa.com.vn/grand/treatment-menu.html"]}'::jsonb),
  ('vinmec-view', '{"hours": null, "address": "458 Minh Khai, Vĩnh Tuy, Hà Nội (Vinmec Times City)", "note": "가격은 2026-04-03 기준 병원 요금표 (바뀔 수 있음)", "menu": [{"name": "성형외과 상담 (예약)", "price": "690,000 VND"}, {"name": "성형외과 상담 (예약 없이)", "price": "1,100,000 VND"}, {"name": "미용 재진", "price": "330,000 VND"}], "features": ["베트남 첫 JCI 인증 종합병원", "영어 · 프랑스어 · 일본어 · 한국어 통역", "성형은 Times City 병원에서만"], "src": ["https://www.vinmec.com/eng/hospital/vinmec-times-city-international-hospital", "https://www.vinmec.com/static/uploads/bang_gia_dich_vu_benh_vien_vmtc_t1_2026_35f34d50cb.pdf"]}'::jsonb),
  ('dong-a-beauty', '{"hours": null, "address": null, "phone": null, "note": "⚠ 홈페이지에 접속이 안 돼요 (주소가 없어짐) · 영업 중인지 확인 필요", "menu": [], "features": [], "src": ["https://benhvienthammydonga.vn/"]}'::jsonb),
  ('vinpearl-spa-nhatrang', '{"hours": null, "address": "Hòn Tre, Nha Trang, Khánh Hòa", "note": "리조트 페이지에 스파 메뉴 · 가격 · 시간 없음", "menu": [], "features": ["전용 해변", "큰 야외 수영장"], "src": ["https://vinpearl.com/en/hotels/vinpearl-resort-spa-nha-trang-bay"]}'::jsonb),
  ('seras-spa', '{"hours": "08:00 - 20:00", "address": "250 Dã Tượng, Vĩnh Nguyên, Nha Trang, Khánh Hòa", "note": "가격표가 그림이라 못 읽었어요 · ⚠ 홈페이지에 반영구(phun xăm) 시술도 있어요 — 엉클데이에는 넣지 마세요 (네이버 검수 기준)", "menu": [], "features": ["페이셜 · 바디 · 발 마사지 · 여드름 · 하이테크 피부 시술"], "src": ["https://seraspa.com.vn/lien-he", "https://seraspa.com.vn/bang-gia-dich-vu"]}'::jsonb),
  ('rendezvous-spa', '{"hours": null, "address": null, "phone": null, "note": "⚠ Wanderlog 에는 ''영구 폐업''으로 나와요 (Traveloka 는 09:00~23:00) · 영업 중인지 꼭 확인", "menu": [], "features": [], "src": ["https://wanderlog.com/place/details/4402336/rendez-vous-by-charm-spa--massage", "https://www.traveloka.com/en-en/activities/vietnam/product/rendz-vous-oleh-charm-spa-massage-da-nang-rawatan-urutan-2001647072639"]}'::jsonb),
  ('doctor-international', '{"hours": "08:00 - 18:00", "address": null, "phone": null, "note": "가격은 WhatClinic(의료 비교 사이트)에 공개된 것 · 업체 확인 필요", "menu": [{"name": "Rhinoplasty (코성형)", "price": "24,991,032–64,976,682 VND"}, {"name": "Full-face facelift (안면거상)", "price": "from 82,500,000 VND"}, {"name": "Partial SMAS facelift", "price": "49,500,000–60,000,000 VND"}, {"name": "Mid-facelift (하안검 절개)", "price": "27,500,000–35,000,000 VND"}, {"name": "Brow lift (눈썹 거상)", "price": "10,996,054–12,495,516 VND"}, {"name": "Eyelid revision (눈 재수술)", "price": "16,500,000–22,000,000 VND"}, {"name": "Fat grafting to eye area", "price": "16,500,000–22,000,000 VND"}], "features": [], "src": ["https://www.whatclinic.com/cosmetic-plastic-surgery/vietnam/da-nang/doctor-international-aesthetic-clinic"]}'::jsonb),
  ('seoul-plastic-danang', '{"hours": "08:00 - 19:30", "address": null, "phone": null, "note": "시술 목록만 있고 가격은 ''문의'' · 시작 시간이 08:00/08:45로 달라서 확인 필요", "menu": [{"name": "Dermal fillers (필러)"}, {"name": "Chin filler (턱 필러)"}, {"name": "IPL skin rejuvenation"}, {"name": "IPL hair removal"}], "features": [], "src": ["https://clinicbooking.com/plastic-surgery/vietnam/da-nang/seoul-plastic-surgery-center-da-nang-rhinoplasty-aesthetic-surgery-clinic"]}'::jsonb),
  ('paragon-spa', '{"hours": "09:30 - 22:00", "address": null, "phone": null, "note": "가격은 2025년 네이버 블로그 후기에 나온 것 · 업체 확인 필요", "menu": [{"name": "마사지 대부분 (90분 · 2025 후기 기준)", "minutes": 90, "price": "650,000 VND"}], "features": [], "src": ["https://m.blog.naver.com/pjuii/223944711480"]}'::jsonb),
  ('villa-de-spa', '{"hours": null, "address": null, "phone": null, "note": "페이스북 말고는 공개된 가격 · 시간이 없어요 (찾은 건 엉클데이 페이지 자신뿐) · 현장 확인", "menu": [], "features": [], "src": []}'::jsonb),
  ('view-spa', '{"hours": null, "address": null, "phone": null, "note": "페이스북 말고는 공개된 가격 · 시간이 없어요 · 현장 확인", "menu": [], "features": [], "src": []}'::jsonb),
  ('white-spa-nail', '{"hours": null, "address": null, "phone": null, "note": "페이스북 말고는 공개된 가격 · 시간이 없어요 · 현장 확인", "menu": [], "features": [], "src": []}'::jsonb),
  ('well-spa', '{"hours": null, "address": null, "phone": null, "note": "페이스북 말고는 공개된 가격 · 시간이 없어요 · 현장 확인", "menu": [], "features": [], "src": []}'::jsonb),
  ('w-spa-nail', '{"hours": "09:00 - 22:00", "address": null, "phone": null, "note": "가격 공개 없음", "menu": [], "features": [], "src": ["https://vinpearl.com/en/nha-trang-nail-salons"]}'::jsonb),
  ('lumi-lux-nail', '{"hours": "08:30 - 22:00", "address": null, "phone": null, "note": "가격 공개 없음", "menu": [], "features": [], "src": ["https://vinpearl.com/en/nha-trang-nail-salons"]}'::jsonb),
  ('aramsa-nails', '{"hours": "08:30 - 22:00", "address": null, "phone": null, "note": "가격 공개 없음 · Klook 에 상품 있음", "menu": [], "features": [], "src": ["https://www.klook.com/en-US/activity/124119-aramsa-spa-massage-experience-nha-trang/"]}'::jsonb)
)
insert into public.shop_sources as s (shop_id, crawled, crawled_at, review)
select shop_id, c, now(), 'todo' from v
on conflict (shop_id) do update set crawled = excluded.crawled, crawled_at = excluded.crawled_at,
  review = case when s.review = 'done' then 'done' else 'todo' end, updated_at = now();

select count(*) filter (where crawled is not null) as 모아온_업체, count(*) filter (where review = 'todo') as 검수_대기 from public.shop_sources;

-- ===============================================================
-- universe50: 🎁 조건 할인 (인원 · 시간대)
--  · 할인 이벤트에 조건을 붙여요: ppl = 최소 인원 (예: 2 → 2인 이상), tf ~ tt = 예약 시작 시간대 (예: 11:00 ~ 13:00)
--  · 조건이 여러 개면 모두 맞아야 해요 (골든 타임 + 2인 이상 → 40%)
--  · 이벤트가 여러 개 맞으면 가장 큰 할인 하나만 적용 (2인 20% · 4인 30% · 골든 타임 40% 중 맞는 것 중 최대)
--  · 예약할 때 인원 · 시간으로 골라 예약에 적어 둬요 (bookings.promo · unit_price)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create or replace function public.promo_pick(promos jsonb, mi int, d date, price bigint, ppl int, tm text) returns jsonb
language plpgsql immutable set search_path = public as $$
declare x jsonb; cut bigint; best jsonb; bcut bigint := 0; txt jsonb;
begin
  if promos is null or jsonb_typeof(promos) <> 'array' then return null; end if;
  for x in select * from jsonb_array_elements(promos) loop
    continue when coalesce((x ->> 'on')::boolean, true) = false;
    continue when nullif(x ->> 'from', '') is not null and d < (x ->> 'from')::date;
    continue when nullif(x ->> 'to', '') is not null and d > (x ->> 'to')::date;
    continue when jsonb_array_length(coalesce(x -> 'menus', '[]'::jsonb)) > 0 and not (x -> 'menus') @> to_jsonb(mi);
    -- 조건: 최소 인원 · 시간대 (모르면 조건 할인은 빼요)
    continue when nullif(x ->> 'ppl', '') is not null and coalesce(ppl, 0) < (x ->> 'ppl')::int;
    continue when nullif(x ->> 'tf', '') is not null and (tm is null or tm < (x ->> 'tf') or tm >= coalesce(nullif(x ->> 'tt', ''), '24:00'));
    if x ->> 'kind' = 'text' then txt := coalesce(txt, x); continue; end if;
    cut := case when coalesce(price, 0) <= 0 then 0
                when x ->> 'kind' = 'pct' then round(price * least(greatest(coalesce((x ->> 'v')::numeric, 0), 0), 90) / 100 / 1000) * 1000
                when x ->> 'kind' = 'amt' then least(greatest(coalesce((x ->> 'v')::bigint, 0), 0), price) else 0 end;
    if cut > bcut then bcut := cut; best := x; end if;
  end loop;
  if best is not null then
    return jsonb_strip_nulls(jsonb_build_object('id', best ->> 'id', 't', best -> 't', 'kind', best ->> 'kind', 'v', best -> 'v', 'orig', price, 'price', price - bcut,
      'ppl', best -> 'ppl', 'tf', best -> 'tf', 'tt', best -> 'tt'));
  elsif txt is not null then
    return jsonb_build_object('id', txt ->> 'id', 't', txt -> 't', 'kind', 'text');
  end if;
  return null;
exception when others then return null;
end $$;

-- 예전 모양 (인원 · 시간 모름) → 조건 없는 할인만
create or replace function public.promo_pick(promos jsonb, mi int, d date, price bigint) returns jsonb
language sql immutable set search_path = public as $$ select public.promo_pick(promos, mi, d, price, null::int, null::text) $$;

-- 사장님이 이벤트를 저장해도 조건이 지워지지 않게
create or replace function public.owner_promo_save(shop text, list jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare out jsonb := '[]'::jsonb; x jsonb; i int := 0; k text; v numeric; nm int; ms jsonb; t jsonb;
begin
  perform owner_check(shop, true);
  select jsonb_array_length(coalesce(data -> 'menu', '[]'::jsonb)) into nm from shops where id = shop;
  for x in select * from jsonb_array_elements(coalesce(list, '[]'::jsonb)) loop
    i := i + 1; exit when i > 10;
    k := case when x ->> 'kind' in ('pct', 'amt', 'text') then x ->> 'kind' else 'pct' end;
    v := case when k = 'text' then null else coalesce(nullif(regexp_replace(coalesce(x ->> 'v', ''), '[^0-9.]', '', 'g'), '')::numeric, 0) end;
    if k = 'pct' and (v <= 0 or v > 90) then raise exception 'Discount %% must be 1–90'; end if;
    if k = 'amt' and (v <= 0 or v > 100000000) then raise exception 'Check the discount amount'; end if;
    t := jsonb_strip_nulls(jsonb_build_object('vi', nullif(left(btrim(x -> 't' ->> 'vi'), 80), ''), 'ko', nullif(left(btrim(x -> 't' ->> 'ko'), 80), ''), 'en', nullif(left(btrim(x -> 't' ->> 'en'), 80), '')));
    if k = 'text' and t = '{}'::jsonb then raise exception 'Write the event text'; end if;
    ms := coalesce((select jsonb_agg(distinct e::int) from jsonb_array_elements_text(coalesce(x -> 'menus', '[]'::jsonb)) e where e ~ '^[0-9]{1,3}$' and e::int < nm), '[]'::jsonb);
    if nullif(x ->> 'from', '') is not null and nullif(x ->> 'to', '') is not null and (x ->> 'to')::date < (x ->> 'from')::date then raise exception 'The end date is before the start date'; end if;
    out := out || jsonb_strip_nulls(jsonb_build_object('id', left(coalesce(nullif(x ->> 'id', ''), 'p' || i), 20), 'on', coalesce((x ->> 'on')::boolean, true),
      'kind', k, 'v', v, 'menus', ms, 't', t,
      'from', (nullif(x ->> 'from', ''))::date, 'to', (nullif(x ->> 'to', ''))::date,
      'ppl', case when (x ->> 'ppl') ~ '^[0-9]{1,2}$' and (x ->> 'ppl')::int between 2 and 20 then (x ->> 'ppl')::int end,
      'tf', case when (x ->> 'tf') ~ '^[0-2][0-9]:[0-5][0-9]$' and (x ->> 'tt') ~ '^[0-2][0-9]:[0-5][0-9]$' then x ->> 'tf' end,
      'tt', case when (x ->> 'tf') ~ '^[0-2][0-9]:[0-5][0-9]$' and (x ->> 'tt') ~ '^[0-2][0-9]:[0-5][0-9]$' then x ->> 'tt' end));
  end loop;
  update shops set data = jsonb_set(coalesce(data, '{}'::jsonb), '{promos}', out), updated_at = now() where id = shop;
  return out;
end $$;
grant execute on function public.owner_promo_save(text, jsonb) to authenticated;

-- 예약 접수: 인원 · 시간까지 보고 할인을 골라요
create or replace function public.create_booking(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  s shops; sp shop_private; m jsonb; i int; ppl int; c text; b bookings;
  vd date; nm text; ct text; cp text; pr jsonb; up bigint;
begin
  perform set_config('app.actor', '손님', true);
  select * into s from shops where id = p ->> 'shop_id' and published;
  if not found then raise exception '업체를 찾을 수 없어요'; end if;
  i := coalesce((p ->> 'menu')::int, 0);
  m := s.data -> 'menu' -> i;
  if m is null then raise exception '메뉴를 찾을 수 없어요'; end if;
  ppl := greatest(1, least(10, coalesce((p ->> 'people')::int, 1)));
  vd := (p ->> 'date')::date;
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
  select * into sp from shop_private where shop_id = s.id;
  pr := promo_pick(s.data -> 'promos', i, vd, (m ->> 'price')::bigint, ppl, left(p ->> 'time', 5));   -- universe50: 인원 · 시간 조건 할인
  up := coalesce((pr ->> 'price')::bigint, (m ->> 'price')::bigint);
  c := new_booking_code();
  insert into bookings (code, shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price,
                        visit_date, visit_time, customer_name, contact, note, lang, source, commission_rate, marketing_ok, coupon_code, promo)
  values (c, s.id, s.data -> 'name' ->> 'ko', m -> 'name' ->> 'ko', (m ->> 'min')::int, up, ppl,
          up * ppl, vd, left(p ->> 'time', 5), nm, ct, left(p ->> 'note', 500),
          left(coalesce(p ->> 'lang', 'ko'), 2), 'web', coalesce(sp.commission_rate, 0),
          coalesce((p ->> 'marketing')::boolean, false), cp, pr)
  returning * into b;
  return jsonb_build_object('code', b.code, 'token', b.customer_token);
end $$;
revoke all on function public.create_booking(jsonb) from public;
grant execute on function public.create_booking(jsonb) to anon, authenticated;

-- ===============================================================
-- universe51: 다한스파 · 모링가 업체 정보 다시 정리 (11/26 · 최신 검수 방식)
--  · 메뉴 · 가격은 건드리지 않아요 (직원이 이미 반영한 것 그대로)
--  · 영업시간 · 주소 · 전화 · 특징 · 조건 할인 · 📝 소개 · 👍 추천 · 확인 메모를 '모아 온 정보'에 넣어요
--  · 손님 화면은 그대로예요 → 포털 🔍 업체 정보 검수에서 보고 [넣기] · ☑ 반영 · 검수 완료
--  · 소개는 홈페이지 문장을 베끼지 않고 사실만 뽑아 엉클데이 말투로 새로 썼어요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

insert into public.shop_sources (shop_id, review) values ('dahan-spa', 'todo'), ('moringa-spa', 'todo') on conflict (shop_id) do nothing;

update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "498/6 Võ Nguyên Giáp, Khuê Mỹ, Ngũ Hành Sơn, Đà Nẵng", "features": ["다낭 · 호이안 무료 픽업 · 드랍 (자체 차량)", "방마다 개별 샤워실", "한국어 매니저 상시"], "deals": ["모든 손님 20% 할인 (관리사 팁은 할인 없음)", "키즈 스파 케어 정상가 50% 할인 (추가 할인 없음)", "재방문 손님 음료 쿠폰"], "about": {"facts": ["2017년 호이안에서 시작 · 다낭점과 호이안 본점 운영", "독립된 개인 룸 · 방마다 샤워 시설", "다낭 · 호이안 무료 픽업 · 드랍 (자체 차량 · 전담 기사)", "한국어 매니저 상시", "원하는 시간까지 무료 짐 보관", "웰컴 티 · 케어 후 과일 · 음료 · 감사 선물"], "desc_ko": "2017년 호이안에서 시작해 다낭과 호이안에 지점을 둔 스파예요. 방마다 샤워 시설이 있는 개인 룸에서 받고, 한국어 매니저가 늘 있어요. 무료 픽업 · 드랍과 짐 보관이 돼서 출국 전 들르기 좋아요.", "desc_en": "A spa that started in Hoi An in 2017, now with branches in Da Nang and Hoi An. Treatments are in private rooms with their own shower, and a Korean-speaking manager is always on site. Free pick-up/drop-off and luggage storage make it easy to visit before your flight.", "desc_vi": "Spa bắt đầu tại Hội An từ năm 2017, hiện có chi nhánh ở Đà Nẵng và Hội An. Mỗi phòng riêng đều có phòng tắm, luôn có quản lý nói tiếng Hàn. Có đưa đón miễn phí và giữ hành lý, tiện ghé trước khi ra sân bay.", "reco_ko": "말이 잘 통하는 곳에서 픽업부터 편하게 받고 싶은 분, 출국 전 짐을 맡기고 쉬고 싶은 분", "reco_en": "Travelers who want easy communication and pick-up, or a place to rest with luggage before a flight", "reco_vi": "Khách muốn giao tiếp dễ dàng, có đưa đón, hoặc cần gửi hành lý nghỉ ngơi trước chuyến bay"}, "note": "11/26 Claude가 홈페이지 · 소개 페이지에서 다시 정리 · 메뉴 · 가격은 그대로 둠 (직원이 이미 반영) · 홈페이지에 영업시간 표시 없음 · '모든 손님 20% 할인'은 업체 편집 할인 이벤트와 맞는지 확인", "src": ["https://www.dahanspa.com/", "https://www.dahanspa.com/dahan-spa", "https://www.dahanspa.com/program"]}$j$::jsonb, crawled_at = now(), review = 'todo', updated_at = now() where shop_id = 'dahan-spa';

update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"hours": "09:00 - 22:00", "address": "44 Lê Mạnh Trinh, Phước Mỹ, Sơn Trà, Đà Nẵng", "features": ["무료 픽업 (다낭 시내 · 바나힐 · 호이안 등) · 공항 픽업", "개인 마사지룸 · 허브티", "무료 와이파이"], "deals": ["골든 타임 11:00~13:00 2인 이상 40% 할인", "2인 20% · 4인 30% · 7인 이상 40% 할인", "네일 서비스 20% 할인", "구글 지도에 사진 리뷰 남기면 선물"], "about": {"facts": ["유기농 · 천연 재료와 허브 사용", "임산부 · 아이 마사지 있음", "손 · 발 네일 함께 운영", "개인 마사지룸 · 허브티 · 무료 와이파이", "다낭 시내 · 관광지 무료 픽업, 공항 픽업", "미케 해변 근처 (선짜)"], "desc_ko": "미케 해변 근처 선짜에 있는 스파 & 네일 가게예요. 유기농 오일과 허브로 마사지하고, 임산부 · 아이 마사지와 손발 네일도 한곳에서 받을 수 있어요. 다낭 시내와 주요 관광지 무료 픽업이 있어요.", "desc_en": "A spa and nail salon in Son Tra, near My Khe Beach. Massages use organic oils and herbs, and you can get pregnancy or kids' massages and hand/foot nails in one place. Free pick-up from central Da Nang and major sights.", "desc_vi": "Tiệm spa & nail ở Sơn Trà, gần biển Mỹ Khê. Massage bằng tinh dầu hữu cơ và thảo mộc, có massage bầu, massage trẻ em và làm móng tay chân ở cùng một nơi. Đưa đón miễn phí trong trung tâm Đà Nẵng và các điểm tham quan chính.", "reco_ko": "임신 중이거나 아이와 함께인 가족, 마사지와 네일을 한 번에 받고 싶은 분", "reco_en": "Expecting mothers, families with kids, or anyone wanting massage and nails in one visit", "reco_vi": "Mẹ bầu, gia đình có trẻ nhỏ, hoặc ai muốn massage và làm móng cùng lúc"}, "note": "11/26 Claude가 홈페이지에서 다시 정리 · 메뉴 · 가격은 그대로 둠 (직원이 이미 반영) · ⚠️ 가격에 팁 · 부가세 10% 별도라고 적혀 있음 · ⚠️ 영업시간이 두 군데 다름 (09:30~23:00 / 09:00~22:00 · 마지막 예약 21:00) · ⚠️ 할인은 '가게 홈페이지 예약에만'이라고 적혀 있음 → 엉클데이 예약에도 되는지 가게 확인 필요", "src": ["https://moringaspadanang.com/", "https://moringaspadanang.com/services.html"]}$j$::jsonb, crawled_at = now(), review = 'todo', updated_at = now() where shop_id = 'moringa-spa';

select shop_id, jsonb_array_length(coalesce(crawled -> 'menu', '[]'::jsonb)) as "메뉴(그대로)", crawled -> 'about' ->> 'desc_ko' as "새 소개" from public.shop_sources where shop_id in ('dahan-spa', 'moringa-spa');
-- ===============================================================
-- universe52: 💳 AI 사용량 · 대략 잔액
--  · ai_usage: Edge Function(가져오기 · 이미지 AI 검사 · 블로그 AI · 다국어 번역 · 채팅 번역)이 AI 를 부를 때마다
--      쓴 토큰을 한 줄씩 남겨요 (금액은 포털에서 모델 단가로 계산)
--  · ai_balance: 콘솔에서 본 잔액을 직원이 적어 둬요 → 대략 잔액 = 마지막으로 적은 잔액 − 그 뒤 사용액
--  · 직원만 읽어요. 기록은 Edge Function 이 서버 키로만 써요 (손님 · 브라우저는 못 써요)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create table if not exists public.ai_usage (
  id            bigserial primary key,
  at            timestamptz not null default now(),
  fn            text not null,                -- shop-extract · media-check · blog-ai · i18n-tr · chat-tr
  model         text,
  input_tokens  integer not null default 0,
  output_tokens integer not null default 0,
  cache_read    integer not null default 0,
  cache_write   integer not null default 0,
  ref           text                          -- 어느 업체 · 검색어 등 (짧게)
);
create index if not exists ai_usage_at on public.ai_usage (at desc);
alter table public.ai_usage enable row level security;
drop policy if exists ai_usage_staff on public.ai_usage;
create policy ai_usage_staff on public.ai_usage for select to authenticated using (public.is_staff());

create table if not exists public.ai_balance (
  id    bigserial primary key,
  at    timestamptz not null default now(),
  usd   numeric(10, 2) not null check (usd >= 0),   -- 콘솔에서 본 잔액 ($)
  note  text,
  by_email text
);
alter table public.ai_balance enable row level security;
drop policy if exists ai_balance_staff on public.ai_balance;
create policy ai_balance_staff on public.ai_balance for all to authenticated using (public.is_staff()) with check (public.is_staff());
-- ===============================================================
-- universe53: 💳 AI 사용량 — 콘솔에 있던 지난 사용액(11/18~11/26)을 포털에 넣어요
--  · 콘솔은 날짜 · 모델별 금액만 보여 줘서 기능(가져오기 · 번역 …) · 업체 구분은 없어요 → '📊 콘솔 기록'으로 표시
--  · ai_usage 에 금액을 바로 적는 칸(usd)을 더해요 (토큰 대신 금액이 정해진 줄)
--  · 대략 잔액 계산엔 영향 없어요 (잔액은 '콘솔 잔액을 적은 뒤' 사용분만 빼요)
--  · universe52 다음에 실행 · 여러 번 실행해도 같은 결과예요
-- ===============================================================
alter table public.ai_usage add column if not exists usd numeric(12, 6);

delete from public.ai_usage where fn = 'console-past';
insert into public.ai_usage (at, fn, model, usd, ref) values
  ('2026-11-18 12:00+00', 'console-past', 'claude-sonnet-5-5', 0.25,     '콘솔 11/18 (UTC)'),
  ('2026-11-19 12:00+00', 'console-past', 'claude-sonnet-5-5', 1.81,     '콘솔 11/19 (UTC)'),
  ('2026-11-19 12:00+00', 'console-past', 'claude-haiku-5-5',  0.33,     '콘솔 11/19 (UTC)'),
  ('2026-11-20 12:00+00', 'console-past', 'claude-sonnet-5-5', 1.03,     '콘솔 11/20 (UTC)'),
  ('2026-11-23 12:00+00', 'console-past', 'claude-sonnet-5-5', 0.04,     '콘솔 11/23 (UTC)'),
  ('2026-11-24 12:00+00', 'console-past', 'claude-sonnet-5-5', 2.71,     '콘솔 11/24 (UTC)'),
  ('2026-11-24 12:00+00', 'console-past', 'claude-haiku-5-5',  0.00042,  '콘솔 11/24 (UTC)'),
  ('2026-11-26 12:00+00', 'console-past', 'claude-sonnet-5-5', 0.33,     '콘솔 11/26 (UTC) · 기록 시작 전까지'),
  ('2026-11-26 12:00+00', 'console-past', 'claude-haiku-5-5',  0.000049, '콘솔 11/26 (UTC) · 기록 시작 전까지');

select round(sum(usd), 2) as "콘솔 지난 사용 합계 ($)" from public.ai_usage where fn = 'console-past';

-- ===============================================================
-- universe54: 📥 업체 정보 2차 수집 (11/27 · 메뉴판 · 가격표 페이지까지 직접 확인) → 🔍 업체 정보 검수 '모아 온 정보'
--  · 1차(universe49)는 업체당 1~2쪽만 읽어서 메뉴가 적었어요 → 이번엔 가격표 페이지를 찾아 시간별 가격까지
--  · ✅ 검수 완료(review = 'done')된 업체는 건드리지 않아요
--  · 손님 화면은 그대로예요 → 포털 🔍 업체 정보 검수에서 보고 ☑ 고른 것만 [검수 완료] 때 반영
--  · 소개는 홈페이지 문장을 베끼지 않고 사실만 뽑아 엉클데이 말투로 새로 썼어요 · 페이스북은 긁지 않았어요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

insert into public.shop_sources (shop_id, review) values ('herbal-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "201 Dương Đình Nghệ, An Hải, Sơn Trà, Đà Nẵng (다낭 3곳 · 호이안 1곳 중 확인 필요)", "menu": [{"name": "Four Hands Harmony", "name_ko": "포핸즈 오일 · 핫스톤 (관리사 2명)", "minutes": 60, "price": "1.350.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 2명이 동시에 · 따뜻한 오일과 핫스톤으로 전신", "desc": "Two therapists at once, warm oil and hot stones, full body"}, {"name": "Four Hands Harmony", "name_ko": "포핸즈 오일 · 핫스톤 (관리사 2명)", "minutes": 90, "price": "1.650.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 2명이 동시에 · 따뜻한 오일과 핫스톤으로 전신", "desc": "Two therapists at once, warm oil and hot stones, full body"}, {"name": "Four Hands Harmony", "name_ko": "포핸즈 오일 · 핫스톤 (관리사 2명)", "minutes": 120, "price": "2.150.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 2명이 동시에 · 따뜻한 오일과 핫스톤으로 전신", "desc": "Two therapists at once, warm oil and hot stones, full body"}, {"name": "Six Hands Essence", "name_ko": "식스핸즈 전신 (관리사 3명)", "minutes": 60, "price": "2.100.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 3명이 함께 하는 전신 마사지", "desc": "Full-body massage by three therapists"}, {"name": "Six Hands Essence", "name_ko": "식스핸즈 전신 (관리사 3명)", "minutes": 90, "price": "2.700.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 3명이 함께 하는 전신 마사지", "desc": "Full-body massage by three therapists"}, {"name": "Six Hands Essence", "name_ko": "식스핸즈 전신 (관리사 3명)", "minutes": 120, "price": "3.600.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 3명이 함께 하는 전신 마사지", "desc": "Full-body massage by three therapists"}, {"name": "The Art of Eight Hands", "name_ko": "에잇핸즈 전신 (관리사 4명)", "minutes": 60, "price": "3.150.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 4명이 함께 하는 전신 마사지 (가장 고급 코스)", "desc": "Full-body massage by four therapists (top course)"}, {"name": "The Art of Eight Hands", "name_ko": "에잇핸즈 전신 (관리사 4명)", "minutes": 90, "price": "4.100.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 4명이 함께 하는 전신 마사지 (가장 고급 코스)", "desc": "Full-body massage by four therapists (top course)"}, {"name": "The Art of Eight Hands", "name_ko": "에잇핸즈 전신 (관리사 4명)", "minutes": 120, "price": "4.700.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 4명이 함께 하는 전신 마사지 (가장 고급 코스)", "desc": "Full-body massage by four therapists (top course)"}, {"name": "Herbal Fusion Oil Journey", "name_ko": "허브 오일 · 핫스톤 · 허브 찜질", "minutes": 90, "price": "950.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "허브 오일 + 핫스톤 + 허브 찜질로 뭉친 근육을 풀어요", "desc": "Herbal oil with hot stones and herbal compress for tight muscles"}, {"name": "Herbal Fusion Oil Journey", "name_ko": "허브 오일 · 핫스톤 · 허브 찜질", "minutes": 120, "price": "1.250.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "허브 오일 + 핫스톤 + 허브 찜질로 뭉친 근육을 풀어요", "desc": "Herbal oil with hot stones and herbal compress for tight muscles"}, {"name": "Herbal Aroma Journey", "name_ko": "허브 아로마 오일 마사지", "minutes": 60, "price": "630.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "따뜻한 허브 아로마 오일로 부드럽게 · 가장 기본 코스", "desc": "Gentle full body with warm herbal aroma oil · the basic course"}, {"name": "Herbal Aroma Journey", "name_ko": "허브 아로마 오일 마사지", "minutes": 90, "price": "860.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "따뜻한 허브 아로마 오일로 부드럽게 · 가장 기본 코스", "desc": "Gentle full body with warm herbal aroma oil · the basic course"}, {"name": "Herbal Aroma Journey", "name_ko": "허브 아로마 오일 마사지", "minutes": 120, "price": "1.150.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "따뜻한 허브 아로마 오일로 부드럽게 · 가장 기본 코스", "desc": "Gentle full body with warm herbal aroma oil · the basic course"}, {"name": "Four Hands Deep Restore", "name_ko": "포핸즈 건식 마사지 (오일 없이 · 2명)", "minutes": 60, "price": "1.850.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "오일 없이 관리사 2명이 동시에 · 지압 위주", "desc": "Oil-free, two therapists at once, pressure-focused"}, {"name": "Four Hands Deep Restore", "name_ko": "포핸즈 건식 마사지 (오일 없이 · 2명)", "minutes": 90, "price": "2.350.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "오일 없이 관리사 2명이 동시에 · 지압 위주", "desc": "Oil-free, two therapists at once, pressure-focused"}, {"name": "Four Hands Deep Restore", "name_ko": "포핸즈 건식 마사지 (오일 없이 · 2명)", "minutes": 120, "price": "2.800.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "오일 없이 관리사 2명이 동시에 · 지압 위주", "desc": "Oil-free, two therapists at once, pressure-focused"}, {"name": "Prenatal Harmony – Four Hands", "name_ko": "임산부 포핸즈 (임신 4개월부터)", "minutes": 60, "price": "1.450.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "임산부용 포핸즈 · 임신 4개월부터", "desc": "Four-hands prenatal massage, from the 4th month"}, {"name": "Prenatal Harmony – Four Hands", "name_ko": "임산부 포핸즈 (임신 4개월부터)", "minutes": 90, "price": "1.650.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "임산부용 포핸즈 · 임신 4개월부터", "desc": "Four-hands prenatal massage, from the 4th month"}, {"name": "Six-Hands Total Rebalance", "name_ko": "식스핸즈 얼굴 + 전신 (3명)", "minutes": 90, "price": "2.700.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 3명이 얼굴과 전신을 함께", "desc": "Face and body together by three therapists"}, {"name": "Six-Hands Total Rebalance", "name_ko": "식스핸즈 얼굴 + 전신 (3명)", "minutes": 120, "price": "3.600.000đ", "section": "Best Choice", "section_ko": "스파 > 대표 메뉴", "desc_ko": "관리사 3명이 얼굴과 전신을 함께", "desc": "Face and body together by three therapists"}, {"name": "Dry Deep Bodywork", "name_ko": "건식 지압 · 스트레칭 (타이 · 시아추)", "minutes": 60, "price": "680.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 · 깊은 지압 · 혈자리 · 스트레칭 (타이 · 시아추 계열)", "desc": "Oil-free deep pressure, acupressure and assisted stretching"}, {"name": "Dry Deep Bodywork", "name_ko": "건식 지압 · 스트레칭 (타이 · 시아추)", "minutes": 90, "price": "970.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 · 깊은 지압 · 혈자리 · 스트레칭 (타이 · 시아추 계열)", "desc": "Oil-free deep pressure, acupressure and assisted stretching"}, {"name": "Dry Deep Bodywork", "name_ko": "건식 지압 · 스트레칭 (타이 · 시아추)", "minutes": 120, "price": "1.300.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 · 깊은 지압 · 혈자리 · 스트레칭 (타이 · 시아추 계열)", "desc": "Oil-free deep pressure, acupressure and assisted stretching"}, {"name": "Foot Balance", "name_ko": "발 마사지 (발바닥 부항 포함)", "minutes": 60, "price": "630.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "발 혈자리 지압 + 발바닥 부항", "desc": "Foot pressure points plus sole cupping"}, {"name": "Foot Balance", "name_ko": "발 마사지 (발바닥 부항 포함)", "minutes": 90, "price": "860.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "발 혈자리 지압 + 발바닥 부항", "desc": "Foot pressure points plus sole cupping"}, {"name": "Prenatal Calm", "name_ko": "임산부 마사지 (임신 4개월부터)", "minutes": 60, "price": "630.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "임산부용 부드러운 마사지 · 임신 4개월부터", "desc": "Gentle prenatal massage, from the 4th month"}, {"name": "Prenatal Calm", "name_ko": "임산부 마사지 (임신 4개월부터)", "minutes": 90, "price": "860.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "임산부용 부드러운 마사지 · 임신 4개월부터", "desc": "Gentle prenatal massage, from the 4th month"}, {"name": "Herbal Cupping Flow", "name_ko": "오일 마사지 + 허브 부항", "minutes": 90, "price": "970.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "오일 마사지 + 허브 부항으로 깊이 뭉친 곳", "desc": "Oil massage with herbal cupping for deep knots"}, {"name": "Herbal Cupping Flow", "name_ko": "오일 마사지 + 허브 부항", "minutes": 120, "price": "1.300.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "오일 마사지 + 허브 부항으로 깊이 뭉친 곳", "desc": "Oil massage with herbal cupping for deep knots"}, {"name": "Head, Neck & Shoulder Care", "name_ko": "머리 · 목 · 어깨 마사지", "minutes": 60, "price": "600.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "머리 · 목 · 어깨 집중", "desc": "Focus on head, neck and shoulders"}, {"name": "Head, Neck & Shoulder Care", "name_ko": "머리 · 목 · 어깨 마사지", "minutes": 90, "price": "850.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "머리 · 목 · 어깨 집중", "desc": "Focus on head, neck and shoulders"}, {"name": "Kids Wellness (under 120cm)", "name_ko": "키즈 마사지 (키 120cm 이하)", "minutes": 60, "price": "500.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "아이용 순한 오일 · 부드러운 손길 · 키 120cm 이하", "desc": "Mild oils and gentle strokes, children up to 120 cm"}, {"name": "Kids Wellness (under 120cm)", "name_ko": "키즈 마사지 (키 120cm 이하)", "minutes": 90, "price": "700.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "아이용 순한 오일 · 부드러운 손길 · 키 120cm 이하", "desc": "Mild oils and gentle strokes, children up to 120 cm"}, {"name": "Tailored Body Ritual", "name_ko": "맞춤 바디 (그날 몸 상태에 맞춰)", "minutes": 90, "price": "1.050.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "그날 몸 상태를 보고 기술을 골라 맞춤으로", "desc": "Techniques chosen for your body on the day"}, {"name": "Tailored Body Ritual", "name_ko": "맞춤 바디 (그날 몸 상태에 맞춰)", "minutes": 120, "price": "1.400.000đ", "section": "Body Treatment", "section_ko": "스파 > 바디", "desc_ko": "그날 몸 상태를 보고 기술을 골라 맞춤으로", "desc": "Techniques chosen for your body on the day"}, {"name": "Intensive Facial Treatment", "name_ko": "얼굴 집중 관리", "minutes": 70, "price": "800.000đ", "section": "Body & Facial Skin Care", "section_ko": "피부관리", "desc_ko": "깊은 클렌징 · 피부 결 정돈", "desc": "Deep cleansing and skin rebalancing"}, {"name": "Intensive Body Skin Care Treatment", "name_ko": "전신 각질 · 허브 영양 관리", "minutes": 90, "price": "1.000.000đ", "section": "Body & Facial Skin Care", "section_ko": "피부관리", "desc_ko": "천연 허브로 전신 각질 제거 + 영양", "desc": "Full-body exfoliation and nourishing with natural herbs"}, {"name": "Four Hands Facial Nourish", "name_ko": "포핸즈 얼굴 + 전신 (2명)", "minutes": 90, "price": "1.650.000đ", "section": "Body & Facial Skin Care", "section_ko": "피부관리", "desc_ko": "관리사 2명이 얼굴 관리 + 몸 마사지를 함께", "desc": "Two therapists: facial plus body massage"}, {"name": "Four Hands Facial Nourish", "name_ko": "포핸즈 얼굴 + 전신 (2명)", "minutes": 120, "price": "2.150.000đ", "section": "Body & Facial Skin Care", "section_ko": "피부관리", "desc_ko": "관리사 2명이 얼굴 관리 + 몸 마사지를 함께", "desc": "Two therapists: facial plus body massage"}, {"name": "Ear Care Treatment", "name_ko": "귀 관리 (베트남 전통)", "minutes": 30, "price": "450.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "베트남 전통 방식 귀 관리", "desc": "Traditional Vietnamese ear care"}, {"name": "Ear Care Treatment", "name_ko": "귀 관리 (베트남 전통)", "minutes": 60, "price": "630.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "베트남 전통 방식 귀 관리", "desc": "Traditional Vietnamese ear care"}, {"name": "Herbal Wellness Shampoo", "name_ko": "허브 샴푸 + 두피 마사지", "minutes": 45, "price": "550.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 샴푸 + 두피 마사지 · 머리 말리는 시간(약 15분) 별도", "desc": "Herbal shampoo with scalp massage · drying (~15 min) extra"}, {"name": "Herbal Wellness Shampoo", "name_ko": "허브 샴푸 + 두피 마사지", "minutes": 60, "price": "650.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 샴푸 + 두피 마사지 · 머리 말리는 시간(약 15분) 별도", "desc": "Herbal shampoo with scalp massage · drying (~15 min) extra"}, {"name": "Herbal Wellness Shampoo", "name_ko": "허브 샴푸 + 두피 마사지", "minutes": 90, "price": "900.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 샴푸 + 두피 마사지 · 머리 말리는 시간(약 15분) 별도", "desc": "Herbal shampoo with scalp massage · drying (~15 min) extra"}, {"name": "Herbal Head Serenity – Four Hands", "name_ko": "헤드스파 + 전신 포핸즈 (2명)", "minutes": 90, "price": "1.650.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 헤드스파 + 관리사 2명 전신 케어", "desc": "Herbal head wash plus full-body care by two therapists"}, {"name": "Herbal Head Serenity – Four Hands", "name_ko": "헤드스파 + 전신 포핸즈 (2명)", "minutes": 120, "price": "2.150.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 헤드스파 + 관리사 2명 전신 케어", "desc": "Herbal head wash plus full-body care by two therapists"}, {"name": "Herbal Head Flow – Six Hands", "name_ko": "헤드스파 + 전신 식스핸즈 (3명)", "minutes": 90, "price": "3.000.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 헤드스파 + 관리사 3명 전신 케어", "desc": "Herbal head wash plus full-body care by three therapists"}, {"name": "Herbal Head Flow – Six Hands", "name_ko": "헤드스파 + 전신 식스핸즈 (3명)", "minutes": 120, "price": "3.600.000đ", "section": "Hair Wash & Ear Care", "section_ko": "헤드스파 · 귀 관리", "desc_ko": "허브 헤드스파 + 관리사 3명 전신 케어", "desc": "Herbal head wash plus full-body care by three therapists"}], "features": ["관리 후 간식 · 허브차 제공 (계절마다 바뀜)", "커플 · 가족 개별 룸", "샤워실 · 개인 사물함", "해외 카드 결제", "카카오톡 상담"], "deals": ["아침 9시~오후 1시 모든 서비스 30% 할인 (홈페이지 코드 · 15분 전 예약 · 11/30까지) — 엉클데이 예약에도 되는지 확인 필요"], "about": {"facts": ["10년 넘게 운영", "다낭 시내 3곳 · 호이안 1곳", "관리사 120명 이상 (경력 3년 이상)", "2명 · 3명 · 4명이 함께 하는 마사지가 대표 메뉴"], "desc_ko": "다낭과 호이안에 지점 4곳을 둔 허브 스파예요. 관리사 두세 명이 함께 하는 포핸즈 · 식스핸즈 마사지가 대표 메뉴이고, 임산부 · 아이 마사지와 헤드스파 · 귀 관리까지 있어요. 관리가 끝나면 간식과 허브차를 내줘요.", "desc_en": "A herbal spa with four branches in Da Nang and Hoi An. Its signature is massage by two to four therapists at once, and it also offers prenatal and kids massage, head spa and ear care. Snacks and herbal tea are served after each treatment.", "desc_vi": "Spa thảo dược có 4 chi nhánh ở Đà Nẵng và Hội An. Nổi bật với massage 4 tay, 6 tay; có massage bầu, trẻ em, gội đầu dưỡng sinh và chăm sóc tai. Sau liệu trình có đồ ăn nhẹ và trà thảo mộc.", "reco_ko": "둘 이상 관리사가 함께 하는 특별한 마사지를 받아 보고 싶은 분", "reco_en": "Those who want a multi-therapist massage", "reco_vi": "Người muốn trải nghiệm massage nhiều kỹ thuật viên"}, "note": "메뉴판 기준 22개 메뉴 · 49줄 · 지점이 여러 곳이라 엉클데이에 올릴 지점 확인 필요", "src": ["https://herbalspa.vn/en/herbal-spa-menu/herbal-spa-menu-56.html", "https://herbalspa.vn/"]}$j$::jsonb, crawled_at = now() where shop_id = 'herbal-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('ngo-massage-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"hours": "11:00 - 22:00 (홈페이지에 11:00~20:00 표기도 있어 확인 필요)", "address": "44 Cửu Long, Phường Tân Sơn Hòa, TP.HCM (떤선녓 공항 근처)", "menu": [{"name": "Aroma Massage", "name_ko": "아로마 마사지", "minutes": 60, "price": "400.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "천연 에센셜 오일 전신 마사지", "desc": "Full body with natural essential oils"}, {"name": "Aroma Massage", "name_ko": "아로마 마사지", "minutes": 90, "price": "500.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "천연 에센셜 오일 전신 마사지", "desc": "Full body with natural essential oils"}, {"name": "Liệu pháp đả thông kinh mạch", "name_ko": "경락 순환 마사지", "minutes": 60, "price": "500.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "혈자리 지압 · 근육 스트레칭으로 막힌 곳을 풀어요", "desc": "Acupressure and stretching for blocked points"}, {"name": "Liệu pháp đả thông kinh mạch", "name_ko": "경락 순환 마사지", "minutes": 90, "price": "600.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "혈자리 지압 · 근육 스트레칭으로 막힌 곳을 풀어요", "desc": "Acupressure and stretching for blocked points"}, {"name": "Liệu pháp đá nóng Bazan", "name_ko": "현무암 핫스톤 마사지", "minutes": 90, "price": "550.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "데운 현무암 돌 + 오일 전신", "desc": "Heated basalt stones with oil, full body"}, {"name": "Candle Massage", "name_ko": "캔들 마사지", "minutes": 90, "price": "550.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "녹인 캔들 오일로 하는 마사지", "desc": "Massage with warm melted candle oil"}, {"name": "Massage đá muối Himalaya", "name_ko": "히말라야 소금돌 마사지", "minutes": 90, "price": "650.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "히말라야 소금돌로 문지르는 마사지", "desc": "Massage with Himalayan salt stones"}, {"name": "Liệu pháp bóng thảo dược", "name_ko": "허브볼 찜질 마사지", "minutes": 90, "price": "550.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "따뜻한 허브볼 + 지압 · 스트레칭", "desc": "Warm herbal balls with acupressure and stretching"}, {"name": "Ngõ's Signature", "name_ko": "응오 시그니처 마사지", "minutes": 60, "price": "550.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "경락 마사지 + 타이식 스트레칭", "desc": "Meridian massage with Thai-style stretching"}, {"name": "Ngõ's Signature", "name_ko": "응오 시그니처 마사지", "minutes": 90, "price": "650.000đ", "section": "Massage", "section_ko": "스파 > 마사지", "desc_ko": "경락 마사지 + 타이식 스트레칭", "desc": "Meridian massage with Thai-style stretching"}, {"name": "Trị liệu thư giãn đôi chân", "name_ko": "발 마사지", "minutes": 60, "price": "300.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "가볍게 받는 발 마사지", "desc": "Light foot massage"}, {"name": "Trị liệu thư giãn đôi chân", "name_ko": "발 마사지", "minutes": 90, "price": "400.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "가볍게 받는 발 마사지", "desc": "Light foot massage"}, {"name": "Trị liệu đôi chân với đá nóng", "name_ko": "핫스톤 발 마사지", "minutes": 90, "price": "450.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "핫스톤 + 발 혈자리 지압", "desc": "Hot stones and foot acupressure"}, {"name": "Trị liệu đầu vai cổ", "name_ko": "머리 · 어깨 · 목", "minutes": 30, "price": "200.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "머리 · 어깨 · 목 집중", "desc": "Head, shoulders and neck"}, {"name": "Trị liệu đầu vai lưng", "name_ko": "머리 · 어깨 · 등", "minutes": 45, "price": "300.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "머리 · 어깨 · 등 집중", "desc": "Head, shoulders and back"}, {"name": "Liệu pháp thư giãn cho đôi mắt", "name_ko": "눈 피로 관리", "minutes": 20, "price": "200.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "눈 주변 지압으로 피로를 풀어요", "desc": "Acupressure around the eyes"}, {"name": "Liệu pháp thư giãn cho đôi mắt", "name_ko": "눈 피로 관리", "minutes": 30, "price": "300.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "눈 주변 지압으로 피로를 풀어요", "desc": "Acupressure around the eyes"}, {"name": "Chăm sóc tóc và da đầu", "name_ko": "헤어 · 두피 관리", "minutes": 60, "price": "150.000đ", "section": "Foot & Head", "section_ko": "스파 > 발 · 상체", "desc_ko": "두피 · 모발 세정 · 영양", "desc": "Scalp and hair cleansing and nourishing"}, {"name": "Chăm sóc da thiên nhiên", "name_ko": "천연 기본 피부관리", "minutes": 60, "price": "350.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "천연 재료로 하는 기본 얼굴 관리", "desc": "Basic facial with natural ingredients"}, {"name": "Liệu pháp Oxy tươi", "name_ko": "산소 피부관리", "minutes": 60, "price": "500.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "산소 관리 · 깊은 클렌징 · 여드름 예방", "desc": "Oxygen facial, deep cleansing, acne care"}, {"name": "Trắng sáng tảo thiên nhiên", "name_ko": "해조 미백 관리", "minutes": 75, "price": "700.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "해조 성분 · 피부 재생 · 미백", "desc": "Seaweed-based renewal and brightening"}, {"name": "Dưỡng ẩm Linseed chuyên sâu", "name_ko": "아마씨 집중 보습", "minutes": 75, "price": "800.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "아마씨(오메가3) 성분 집중 보습", "desc": "Linseed (omega-3) deep moisturizing"}, {"name": "Trẻ hóa Linh Chi toàn diện", "name_ko": "영지 안티에이징 관리", "minutes": 75, "price": "900.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "영지 성분 · 주름 · 탄력 관리", "desc": "Lingzhi for fine lines and firmness"}, {"name": "Collagen & Vàng 24k", "name_ko": "콜라겐 · 24K 골드 관리", "minutes": 90, "price": "950.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "콜라겐 · 24K 금 성분 안티에이징", "desc": "Collagen and 24K gold anti-aging"}, {"name": "Thanh tẩy làn da", "name_ko": "피부 클렌징", "minutes": 45, "price": "350.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "쌀겨 · 미네랄 소금 · 과일산으로 전신 각질 제거", "desc": "Rice bran, mineral salt and fruit acid body scrub"}, {"name": "Ủ dưỡng làn da", "name_ko": "피부 영양 팩", "minutes": 45, "price": "400.000đ", "section": "Facial", "section_ko": "피부관리", "desc_ko": "천연 재료로 전신 영양 팩", "desc": "Full-body nourishing wrap with natural ingredients"}, {"name": "Ngâm bồn lá dao đỏ", "name_ko": "다오족 약초 입욕", "minutes": 60, "price": "150.000đ", "section": "Bath", "section_ko": "사우나 · 입욕", "desc_ko": "다오족 약초 잎을 우린 탕 입욕", "desc": "Bath in Red Dao herbal leaves"}], "features": ["떤선녓 공항 근처", "2인 개인실 (예약제)", "건식 · 습식 사우나 · 냉온탕", "여성 · 남성 메뉴 따로 (가격 같음)"], "deals": [], "about": {"facts": ["떤선녓 공항 가까운 마사지 · 스파", "개인실 · 공용 공간 · 사우나", "같은 메뉴를 여성 · 남성 공간에서 따로 운영"], "desc_ko": "떤선녓 공항에서 가까운 마사지 · 스파예요. 예약하면 2인 개인실을 쓸 수 있고, 사우나와 다오족 약초 입욕도 있어요. 비행기 타기 전이나 내린 뒤 들르기 좋아요.", "desc_en": "A massage spa close to Tan Son Nhat Airport. Private rooms for two are available by booking, plus saunas and a Red Dao herbal bath — handy before or after a flight.", "desc_vi": "Spa massage gần sân bay Tân Sơn Nhất. Có phòng đôi riêng khi đặt trước, xông hơi và ngâm lá thuốc người Dao đỏ — tiện ghé trước hoặc sau chuyến bay.", "reco_ko": "공항 가기 전후로 쉬어 가고 싶은 분", "reco_en": "Travelers resting before or after a flight", "reco_vi": "Khách muốn nghỉ ngơi trước hoặc sau chuyến bay"}, "note": "홈페이지에 여성 · 남성 메뉴가 같은 가격으로 따로 있어 한 번만 넣었어요 · 사우나 가격은 홈페이지에 없어요", "src": ["https://www.ngospa.vn/"]}$j$::jsonb, crawled_at = now() where shop_id = 'ngo-massage-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('swan-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "181A Điện Biên Phủ, Tân Định, TP.HCM", "menu": [{"name": "Signature Basic", "name_ko": "시그니처 기본 (머리 · 아로마 · 핫스톤 · 목어깨)", "minutes": 90, "price": "680.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "머리 마사지 + 아로마 · 핫스톤 전신 + 목 · 어깨 케어", "desc": "Head massage + aroma & hot stone body + neck & shoulder care"}, {"name": "Signature Basic", "name_ko": "시그니처 기본 (머리 · 아로마 · 핫스톤 · 목어깨)", "minutes": 120, "price": "860.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "머리 마사지 + 아로마 · 핫스톤 전신 + 목 · 어깨 케어", "desc": "Head massage + aroma & hot stone body + neck & shoulder care"}, {"name": "Signature Basic + Shampoo", "name_ko": "시그니처 기본 + 샴푸", "minutes": 105, "price": "800.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "시그니처 기본 + 샴푸 · 헤어 케어", "desc": "Signature basic plus shampoo"}, {"name": "Signature Basic + Shampoo", "name_ko": "시그니처 기본 + 샴푸", "minutes": 135, "price": "980.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "시그니처 기본 + 샴푸 · 헤어 케어", "desc": "Signature basic plus shampoo"}, {"name": "Aroma Body Massage", "name_ko": "아로마 바디 마사지", "minutes": 60, "price": "550.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "desc": "Head massage, aroma & hot stone, neck & shoulder"}, {"name": "Aroma Body Massage", "name_ko": "아로마 바디 마사지", "minutes": 90, "price": "680.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "desc": "Head massage, aroma & hot stone, neck & shoulder"}, {"name": "Aroma Body Massage", "name_ko": "아로마 바디 마사지", "minutes": 120, "price": "860.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "desc": "Head massage, aroma & hot stone, neck & shoulder"}, {"name": "Foot Massage", "name_ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "minutes": 60, "price": "550.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "발 각질 · 케어 + 머리 마사지 포함", "desc": "Includes foot scrub and head massage"}, {"name": "Foot Massage", "name_ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "minutes": 90, "price": "680.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "발 각질 · 케어 + 머리 마사지 포함", "desc": "Includes foot scrub and head massage"}, {"name": "Foot Massage", "name_ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "minutes": 120, "price": "860.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "발 각질 · 케어 + 머리 마사지 포함", "desc": "Includes foot scrub and head massage"}, {"name": "Four Hands Massage", "name_ko": "포핸즈 마사지", "minutes": 90, "price": "980.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Kids Massage", "name_ko": "키즈 마사지", "minutes": 60, "price": "500.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "아이용 순한 케어", "desc": "Gentle care for kids"}, {"name": "Kids Massage", "name_ko": "키즈 마사지", "minutes": 90, "price": "600.000đ", "section": "Spa", "section_ko": "스파", "desc_ko": "아이용 순한 케어", "desc": "Gentle care for kids"}, {"name": "Hair Wash & Hair Care", "name_ko": "샴푸 · 헤어 케어", "minutes": 45, "price": "450.000đ", "section": "Add-on", "section_ko": "추가 메뉴", "desc_ko": "샴푸 + 헤어 케어", "desc": "Shampoo and hair care"}, {"name": "Facial Care", "name_ko": "얼굴 관리", "minutes": 30, "price": "350.000đ", "section": "Add-on", "section_ko": "추가 메뉴", "desc_ko": "30분 얼굴 관리 (추가용)", "desc": "30-minute facial (add-on)"}, {"name": "Body Massage", "name_ko": "바디 마사지 (짧게)", "minutes": 30, "price": "350.000đ", "section": "Add-on", "section_ko": "추가 메뉴", "desc_ko": "30분 바디 마사지 (추가용)", "desc": "30-minute body massage (add-on)"}, {"name": "Foot Massage (short)", "name_ko": "발 마사지 (짧게)", "minutes": 30, "price": "350.000đ", "section": "Add-on", "section_ko": "추가 메뉴", "desc_ko": "30분 발 마사지 (추가용)", "desc": "30-minute foot massage (add-on)"}], "features": ["무료 짐 보관", "무료 샤워", "VIP 커플룸 (+300,000동)", "사물함"], "deals": ["재방문 2인 이상이면 공항 드랍 무료"], "about": {"facts": ["호치민 1군 · 여행자 중심 스파", "짐 보관 · 샤워 · 공항 드랍", "커플룸 · 키즈 마사지"], "desc_ko": "호치민 1군에 있는 여행자용 스파예요. 짐을 맡기고 샤워할 수 있어서 체크아웃 뒤나 비행기 타기 전에 들르기 좋아요. 다시 오는 손님이 2명 이상이면 공항까지 무료로 데려다줘요.", "desc_en": "A traveler-friendly spa in District 1. Free luggage storage and showers make it easy to drop by after check-out or before a flight, and returning guests in groups of two or more get a free airport drop-off.", "desc_vi": "Spa dành cho du khách ở Quận 1. Có giữ hành lý và phòng tắm miễn phí, tiện ghé sau khi trả phòng hoặc trước chuyến bay; khách quay lại từ 2 người được đưa ra sân bay miễn phí.", "reco_ko": "체크아웃 뒤 비행기 시간까지 쉬어 갈 곳이 필요한 분", "reco_en": "Travelers killing time after check-out", "reco_vi": "Khách cần chỗ nghỉ sau khi trả phòng"}, "note": "30분 메뉴는 추가 · 단독 여부를 업체에 확인 필요 · 영업시간은 홈페이지에 없어요 (업체 확인)", "src": ["https://swanspavn.com/"]}$j$::jsonb, crawled_at = now() where shop_id = 'swan-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('golden-lotus-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "15 Thái Văn Lung, Quận 1, TP.HCM", "menu": [{"name": "VIP Golden Lotus", "name_ko": "VIP 골든 로터스 마사지", "minutes": 60, "price": "770.000đ", "section": "VIP", "section_ko": "스파", "desc_ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "desc": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}, {"name": "VIP Golden Lotus", "name_ko": "VIP 골든 로터스 마사지", "minutes": 90, "price": "880.000đ", "section": "VIP", "section_ko": "스파", "desc_ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "desc": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}, {"name": "VIP Golden Lotus", "name_ko": "VIP 골든 로터스 마사지", "minutes": 120, "price": "990.000đ", "section": "VIP", "section_ko": "스파", "desc_ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "desc": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}], "features": ["관리 전후 차 · 말린 과일 · 망고 제공", "무료 짐 보관"], "deals": ["해피아워 할인이 있다고 나와 있어요 (시간 · 조건 확인 필요)"], "about": {"facts": ["23년 된 브랜드", "호치민 1군 타이반룽 거리"], "desc_ko": "20년 넘게 운영한 호치민 1군의 마사지 스파예요. 관리 전후로 차와 과일을 내주고, 짐을 무료로 맡아 줘요.", "desc_en": "A massage spa in District 1 with over 20 years of history. Tea and fruit are served before and after treatments, and luggage storage is free.", "desc_vi": "Spa massage hơn 20 năm ở Quận 1. Có trà và trái cây trước và sau liệu trình, giữ hành lý miễn phí.", "reco_ko": "시내 중심에서 오래된 곳을 찾는 분", "reco_en": "Those who want a long-established spa downtown", "reco_vi": "Người tìm spa lâu năm ở trung tâm"}, "note": "홈페이지에 VIP 코스 3가지만 가격이 있어요 · 나머지 메뉴는 업체에 받아야 해요", "src": ["https://saigonwellness.vn/"]}$j$::jsonb, crawled_at = now() where shop_id = 'golden-lotus-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('la-maison-grand-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"menu": [{"name": "Vietnamese Traditional Massage", "name_ko": "베트남 전통 마사지", "minutes": 60, "price": "850.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "자몽 오일로 하는 베트남식 전신 마사지", "desc": "Vietnamese full body with grapefruit oil"}, {"name": "Vietnamese Traditional Massage", "name_ko": "베트남 전통 마사지", "minutes": 90, "price": "1.257.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "자몽 오일로 하는 베트남식 전신 마사지", "desc": "Vietnamese full body with grapefruit oil"}, {"name": "Vietnamese Traditional Massage", "name_ko": "베트남 전통 마사지", "minutes": 120, "price": "1.679.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "자몽 오일로 하는 베트남식 전신 마사지", "desc": "Vietnamese full body with grapefruit oil"}, {"name": "Swedish Massage", "name_ko": "스웨디시 마사지", "minutes": 60, "price": "783.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일로 부드럽게 하는 스웨디시", "desc": "Gentle Swedish oil massage"}, {"name": "Swedish Massage", "name_ko": "스웨디시 마사지", "minutes": 90, "price": "1.133.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일로 부드럽게 하는 스웨디시", "desc": "Gentle Swedish oil massage"}, {"name": "Swedish Massage", "name_ko": "스웨디시 마사지", "minutes": 120, "price": "1.571.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일로 부드럽게 하는 스웨디시", "desc": "Gentle Swedish oil massage"}, {"name": "Hot Stone Massage", "name_ko": "핫스톤 마사지", "minutes": 75, "price": "1.087.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "따뜻한 현무암 돌을 몸 위로 굴려 근육을 풀어요", "desc": "Warm basalt stones moved over the body"}, {"name": "Hot Stone Massage", "name_ko": "핫스톤 마사지", "minutes": 90, "price": "1.308.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "따뜻한 현무암 돌을 몸 위로 굴려 근육을 풀어요", "desc": "Warm basalt stones moved over the body"}, {"name": "Hot Stone Massage", "name_ko": "핫스톤 마사지", "minutes": 120, "price": "1.720.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "따뜻한 현무암 돌을 몸 위로 굴려 근육을 풀어요", "desc": "Warm basalt stones moved over the body"}, {"name": "Thai Traditional Massage", "name_ko": "타이 마사지", "minutes": 60, "price": "1.123.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 손 · 발 · 무릎 · 팔꿈치로 스트레칭", "desc": "Oil-free Thai stretching with hands, feet, knees, elbows"}, {"name": "Thai Traditional Massage", "name_ko": "타이 마사지", "minutes": 90, "price": "1.329.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 손 · 발 · 무릎 · 팔꿈치로 스트레칭", "desc": "Oil-free Thai stretching with hands, feet, knees, elbows"}, {"name": "Thai Traditional Massage", "name_ko": "타이 마사지", "minutes": 120, "price": "1.869.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "오일 없이 손 · 발 · 무릎 · 팔꿈치로 스트레칭", "desc": "Oil-free Thai stretching with hands, feet, knees, elbows"}, {"name": "Sport Massage", "name_ko": "스포츠 마사지", "minutes": 75, "price": "1.087.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "강한 압으로 근육 통증 위주", "desc": "Strong pressure for sore muscles"}, {"name": "Sport Massage", "name_ko": "스포츠 마사지", "minutes": 90, "price": "1.308.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "강한 압으로 근육 통증 위주", "desc": "Strong pressure for sore muscles"}, {"name": "Sport Massage", "name_ko": "스포츠 마사지", "minutes": 120, "price": "1.720.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "강한 압으로 근육 통증 위주", "desc": "Strong pressure for sore muscles"}, {"name": "Maison Special Massage", "name_ko": "메종 스페셜 마사지", "minutes": 75, "price": "1.195.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "여러 마사지 기법을 섞고 오일 향을 골라요", "desc": "Mixed techniques with your choice of oil scent"}, {"name": "Maison Special Massage", "name_ko": "메종 스페셜 마사지", "minutes": 90, "price": "1.360.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "여러 마사지 기법을 섞고 오일 향을 골라요", "desc": "Mixed techniques with your choice of oil scent"}, {"name": "Maison Special Massage", "name_ko": "메종 스페셜 마사지", "minutes": 120, "price": "1.869.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "여러 마사지 기법을 섞고 오일 향을 골라요", "desc": "Mixed techniques with your choice of oil scent"}, {"name": "Four Hands Massage", "name_ko": "포핸즈 마사지", "minutes": 60, "price": "1.560.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Four Hands Massage", "name_ko": "포핸즈 마사지", "minutes": 75, "price": "1.945.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Four Hands Massage", "name_ko": "포핸즈 마사지", "minutes": 90, "price": "2.340.000đ++", "section": "Body Relaxing", "section_ko": "스파 > 바디", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Special Bamboo Massage", "name_ko": "대나무 마사지", "minutes": 75, "price": "1.360.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 대나무 막대로 깊이 눌러 주는 마사지", "desc": "Massage with heated bamboo sticks"}, {"name": "Special Bamboo Massage", "name_ko": "대나무 마사지", "minutes": 90, "price": "1.530.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 대나무 막대로 깊이 눌러 주는 마사지", "desc": "Massage with heated bamboo sticks"}, {"name": "Special Bamboo Massage", "name_ko": "대나무 마사지", "minutes": 120, "price": "1.983.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 대나무 막대로 깊이 눌러 주는 마사지", "desc": "Massage with heated bamboo sticks"}, {"name": "Signature Bamboo Therapy", "name_ko": "시그니처 대나무 테라피", "minutes": 140, "price": "2.379.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "허브 스팀 30분 + 대나무 마사지 75분 + 소금 스크럽 35분", "desc": "Herbal steam 30' + bamboo massage 75' + salt scrub 35'"}, {"name": "Special Herbal Massage", "name_ko": "허브 마사지", "minutes": 75, "price": "1.473.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 약초 주머니로 문질러 순환을 도와요", "desc": "Heated herbal pouches over the body"}, {"name": "Special Herbal Massage", "name_ko": "허브 마사지", "minutes": 90, "price": "1.643.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 약초 주머니로 문질러 순환을 도와요", "desc": "Heated herbal pouches over the body"}, {"name": "Special Herbal Massage", "name_ko": "허브 마사지", "minutes": 120, "price": "2.096.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "데운 약초 주머니로 문질러 순환을 도와요", "desc": "Heated herbal pouches over the body"}, {"name": "Herbal Special Therapy", "name_ko": "허브 스페셜 테라피", "minutes": 165, "price": "2.832.000đ++", "section": "Bamboo & Herbal", "section_ko": "스파 > 대나무 · 허브", "desc_ko": "허브 스팀 30분 + 허브 마사지 75분 + 꽃 얼굴 관리 60분", "desc": "Herbal steam 30' + herbal massage 75' + flower facial 60'"}, {"name": "Indian Back, Neck & Shoulder Massage", "name_ko": "등 · 목 · 어깨 마사지", "minutes": 30, "price": "521.000đ++", "section": "Head & Foot", "section_ko": "스파 > 상체 · 발", "desc_ko": "아유르베다식 등 · 목 · 어깨", "desc": "Ayurvedic back, neck and shoulder"}, {"name": "Indian Back, Neck & Shoulder Massage", "name_ko": "등 · 목 · 어깨 마사지", "minutes": 45, "price": "685.000đ++", "section": "Head & Foot", "section_ko": "스파 > 상체 · 발", "desc_ko": "아유르베다식 등 · 목 · 어깨", "desc": "Ayurvedic back, neck and shoulder"}, {"name": "Foot Reflexology", "name_ko": "발 반사 마사지", "minutes": 45, "price": "521.000đ++", "section": "Head & Foot", "section_ko": "스파 > 상체 · 발", "desc_ko": "발바닥 반사구 · 혈자리 지압", "desc": "Reflex points on the soles"}, {"name": "Hot Stone Foot Massage", "name_ko": "핫스톤 발 마사지", "minutes": 60, "price": "685.000đ++", "section": "Head & Foot", "section_ko": "스파 > 상체 · 발", "desc_ko": "발 마사지 40분 + 핫스톤 20분", "desc": "Foot massage 40' + hot stone 20'"}, {"name": "Foot Mud Covering", "name_ko": "발 머드팩", "minutes": 77, "price": "870.000đ++", "section": "Head & Foot", "section_ko": "스파 > 상체 · 발", "desc_ko": "발 스크럽 15분 + 발 마사지 45분 + 파라핀 팩 15분", "desc": "Foot scrub 15' + foot massage 45' + paraffin 15'"}, {"name": "Basic Facial Care", "name_ko": "기본 얼굴 관리", "minutes": 45, "price": "657.000đ++", "section": "Facial Care", "section_ko": "피부관리", "desc_ko": "각질 · 여드름 정리 + 과일 팩", "desc": "Exfoliation, acne cleansing and a fruit mask"}, {"name": "Age Repair Skin Care", "name_ko": "안티에이징 관리", "minutes": 60, "price": "929.000đ++", "section": "Facial Care", "section_ko": "피부관리", "desc_ko": "클렌징 · 탄력 마사지 · 리프팅 팩", "desc": "Cleansing, firming massage and lifting mask"}, {"name": "Sensitive Skin Care", "name_ko": "민감 피부 관리", "minutes": 60, "price": "986.000đ++", "section": "Facial Care", "section_ko": "피부관리", "desc_ko": "민감 피부용 · 천연 제품으로 진정", "desc": "Calming care for sensitive skin with natural products"}, {"name": "Collagen Therapy", "name_ko": "콜라겐 관리", "minutes": 75, "price": "1.144.000đ++", "section": "Facial Care", "section_ko": "피부관리", "desc_ko": "콜라겐 마스크로 탄력 · 주름 관리", "desc": "Collagen mask for firmness and fine lines"}, {"name": "Body Scrub (coffee & honey / Himalaya salt)", "name_ko": "바디 스크럽 (커피꿀 · 히말라야 소금)", "minutes": 35, "price": "675.000đ++", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "커피꿀 또는 히말라야 소금으로 전신 각질 제거", "desc": "Full-body scrub with coffee & honey or Himalayan salt"}, {"name": "Body Wrap (Dead Sea mud)", "name_ko": "사해 머드 바디랩", "minutes": 35, "price": "736.000đ++", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "사해 머드로 전신 감싸기", "desc": "Dead Sea mud body wrap"}, {"name": "Steam Bath", "name_ko": "스팀 사우나", "minutes": 30, "price": "448.000đ++", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "에센셜 오일 스팀 사우나", "desc": "Essential oil steam bath"}, {"name": "Steam Bath", "name_ko": "스팀 사우나", "minutes": 45, "price": "520.000đ++", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "에센셜 오일 스팀 사우나", "desc": "Essential oil steam bath"}, {"name": "Vietnamese Touch", "name_ko": "베트남 터치 패키지", "minutes": 125, "price": "1.571.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "스팀 20분 + 베트남 마사지 60분 + 기본 얼굴 관리 45분", "desc": "Steam 20' + Vietnamese massage 60' + basic facial 45'"}, {"name": "Relaxing Package", "name_ko": "릴랙싱 패키지", "minutes": 135, "price": "1.633.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "스웨디시 90분 + 얼굴 관리 45분", "desc": "Swedish 90' + facial 45'"}, {"name": "Ginger", "name_ko": "진저 패키지", "minutes": 135, "price": "1.839.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "스팀 + 생강 오일 마사지 60분 + 생강 스크럽 + 파라핀 발 팩", "desc": "Steam + ginger-oil massage 60' + ginger scrub + paraffin feet"}, {"name": "La Maison Signature", "name_ko": "라메종 시그니처 패키지", "minutes": 165, "price": "2.328.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "스팀 + 메종 스페셜 75분 + 소금 스크럽 + 얼굴 관리 40분", "desc": "Steam + Maison special 75' + salt scrub + facial 40'"}, {"name": "Coconut Pre-Sun", "name_ko": "코코넛 프리선 패키지", "minutes": 175, "price": "2.467.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "코코넛 오일 마사지 60분 + 코코넛 얼굴 · 스크럽 + 스팀", "desc": "Coconut-oil massage 60' + coconut facial and scrub + steam"}, {"name": "Travel Package", "name_ko": "여행자 패키지", "minutes": 190, "price": "2.678.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "마사지 60분 + 핫스톤 발 30분 + 소금 스크럽 + 스팀 + 얼굴 관리", "desc": "Massage 60' + hot-stone feet 30' + salt scrub + steam + facial"}, {"name": "Deep Tissue Package", "name_ko": "딥티슈 패키지", "minutes": 180, "price": "2.307.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "딥티슈 90분 + 발 지압 45분 + 스크럽 45분", "desc": "Deep tissue 90' + foot acupressure 45' + scrub 45'"}, {"name": "Luxury La Maison", "name_ko": "럭셔리 라메종 패키지", "minutes": 235, "price": "3.116.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "스팀 + 마사지 60분 + 스크럽 + 콜라겐 얼굴 75분 + 발 반사 45분", "desc": "Steam + massage 60' + scrub + collagen facial 75' + reflexology 45'"}, {"name": "Sweet Love (Couple)", "name_ko": "커플 패키지 (2인)", "minutes": 230, "price": "5.408.000đ++", "section": "Collection", "section_ko": "패키지", "desc_ko": "2인 커플 · 시그니처 75분 + 스크럽 + 콜라겐 얼굴 + 발 마사지 · 미리 말하면 방 꾸밈", "desc": "For two: signature 75' + scrub + collagen facial + foot massage · room decor on request"}], "features": ["커플 패키지 · 미리 예약하면 방 꾸밈", "베트남 전통 약초 · 천연 재료 사용"], "deals": [], "about": {"facts": ["하노이 냐충 거리 그랜드 지점", "대나무 마사지를 2004년부터 운영", "패키지 메뉴가 다양함"], "desc_ko": "하노이 냐충 거리에 있는 라메종 스파의 그랜드 지점이에요. 대나무 · 허브 마사지와 2~4시간짜리 패키지가 많고, 커플 패키지는 미리 말하면 방을 꾸며 줘요.", "desc_en": "The Grand branch of La Maison Spa on Nha Chung Street, Hanoi. Known for bamboo and herbal massages and 2–4 hour packages; couple packages come with room decoration if booked ahead.", "desc_vi": "Chi nhánh Grand của La Maison Spa trên phố Nhà Chung, Hà Nội. Nổi bật với massage tre, thảo dược và các gói 2–4 tiếng; gói cặp đôi được trang trí phòng nếu đặt trước.", "reco_ko": "반나절 패키지로 길게 쉬고 싶은 분", "reco_en": "Those who want a half-day package", "reco_vi": "Người muốn thư giãn trọn nửa ngày"}, "note": "가격 뒤 ++ = 봉사료 · 세금 별도 · 공휴일 · 뗏 연휴 15% 추가 · 주소 · 영업시간은 업체 확인 필요", "src": ["https://lamaisonspa.com.vn/grand/treatment-menu.html"]}$j$::jsonb, crawled_at = now() where shop_id = 'la-maison-grand-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('la-belle-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"menu": [{"name": "La Belle Vie Unique Treatment", "name_ko": "라벨비 유니크 (스톤 + 대나무)", "minutes": 60, "price": "1.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "desc": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}, {"name": "La Belle Vie Unique Treatment", "name_ko": "라벨비 유니크 (스톤 + 대나무)", "minutes": 75, "price": "1.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "desc": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}, {"name": "La Belle Vie Unique Treatment", "name_ko": "라벨비 유니크 (스톤 + 대나무)", "minutes": 90, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "desc": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}, {"name": "La Belle Vie Unique Treatment", "name_ko": "라벨비 유니크 (스톤 + 대나무)", "minutes": 120, "price": "2.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "desc": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}, {"name": "La Belle Vie Gorgeous Treatment", "name_ko": "라벨비 고저스 트리트먼트", "minutes": 60, "price": "1.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "desc": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}, {"name": "La Belle Vie Gorgeous Treatment", "name_ko": "라벨비 고저스 트리트먼트", "minutes": 75, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "desc": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}, {"name": "La Belle Vie Gorgeous Treatment", "name_ko": "라벨비 고저스 트리트먼트", "minutes": 90, "price": "2.490.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "desc": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}, {"name": "La Belle Vie Gorgeous Treatment", "name_ko": "라벨비 고저스 트리트먼트", "minutes": 120, "price": "2.890.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "desc": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}, {"name": "Judo Bamboo & Hot Stone Therapy", "name_ko": "유도 대나무 · 핫스톤 테라피", "minutes": 60, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "desc": "Oil-free judo therapy with bamboo and hot stones"}, {"name": "Judo Bamboo & Hot Stone Therapy", "name_ko": "유도 대나무 · 핫스톤 테라피", "minutes": 75, "price": "2.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "desc": "Oil-free judo therapy with bamboo and hot stones"}, {"name": "Judo Bamboo & Hot Stone Therapy", "name_ko": "유도 대나무 · 핫스톤 테라피", "minutes": 90, "price": "3.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "desc": "Oil-free judo therapy with bamboo and hot stones"}, {"name": "Judo Bamboo & Hot Stone Therapy", "name_ko": "유도 대나무 · 핫스톤 테라피", "minutes": 120, "price": "3.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "desc": "Oil-free judo therapy with bamboo and hot stones"}, {"name": "Luxury Vietnamese Traditional massage", "name_ko": "럭셔리 베트남 전통 마사지", "minutes": 60, "price": "1.490.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "베트남 전통 + 딥티슈 + 스트레칭", "desc": "Vietnamese traditional, deep tissue and stretching"}, {"name": "Luxury Vietnamese Traditional massage", "name_ko": "럭셔리 베트남 전통 마사지", "minutes": 75, "price": "1.790.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "베트남 전통 + 딥티슈 + 스트레칭", "desc": "Vietnamese traditional, deep tissue and stretching"}, {"name": "Luxury Vietnamese Traditional massage", "name_ko": "럭셔리 베트남 전통 마사지", "minutes": 90, "price": "2.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "베트남 전통 + 딥티슈 + 스트레칭", "desc": "Vietnamese traditional, deep tissue and stretching"}, {"name": "Luxury Vietnamese Traditional massage", "name_ko": "럭셔리 베트남 전통 마사지", "minutes": 120, "price": "2.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "베트남 전통 + 딥티슈 + 스트레칭", "desc": "Vietnamese traditional, deep tissue and stretching"}, {"name": "Luxury Four Hands massage", "name_ko": "럭셔리 포핸즈", "minutes": 60, "price": "2.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Luxury Four Hands massage", "name_ko": "럭셔리 포핸즈", "minutes": 75, "price": "2.790.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Luxury Four Hands massage", "name_ko": "럭셔리 포핸즈", "minutes": 90, "price": "3.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Luxury Four Hands massage", "name_ko": "럭셔리 포핸즈", "minutes": 120, "price": "4.290.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명이 동시에", "desc": "Two therapists at once"}, {"name": "Gorgeous Four Hands Massage", "name_ko": "고저스 포핸즈", "minutes": 60, "price": "2.490.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 + 핫스톤", "desc": "Two therapists with bamboo and hot stones"}, {"name": "Gorgeous Four Hands Massage", "name_ko": "고저스 포핸즈", "minutes": 75, "price": "3.090.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 + 핫스톤", "desc": "Two therapists with bamboo and hot stones"}, {"name": "Gorgeous Four Hands Massage", "name_ko": "고저스 포핸즈", "minutes": 90, "price": "3.790.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 + 핫스톤", "desc": "Two therapists with bamboo and hot stones"}, {"name": "Gorgeous Four Hands Massage", "name_ko": "고저스 포핸즈", "minutes": 120, "price": "4.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 + 핫스톤", "desc": "Two therapists with bamboo and hot stones"}, {"name": "La Belle Vie Four Hands Massage", "name_ko": "라벨비 포핸즈", "minutes": 60, "price": "2.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "desc": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}, {"name": "La Belle Vie Four Hands Massage", "name_ko": "라벨비 포핸즈", "minutes": 75, "price": "3.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "desc": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}, {"name": "La Belle Vie Four Hands Massage", "name_ko": "라벨비 포핸즈", "minutes": 90, "price": "4.090.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "desc": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}, {"name": "La Belle Vie Four Hands Massage", "name_ko": "라벨비 포핸즈", "minutes": 120, "price": "4.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "desc": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}, {"name": "Imperial Balance Therapy", "name_ko": "임페리얼 밸런스 테라피", "minutes": 60, "price": "1.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 타이 스트레칭", "desc": "Judo therapy with Thai stretching"}, {"name": "Imperial Balance Therapy", "name_ko": "임페리얼 밸런스 테라피", "minutes": 75, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 타이 스트레칭", "desc": "Judo therapy with Thai stretching"}, {"name": "Imperial Balance Therapy", "name_ko": "임페리얼 밸런스 테라피", "minutes": 90, "price": "2.590.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 타이 스트레칭", "desc": "Judo therapy with Thai stretching"}, {"name": "Imperial Balance Therapy", "name_ko": "임페리얼 밸런스 테라피", "minutes": 120, "price": "3.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 타이 스트레칭", "desc": "Judo therapy with Thai stretching"}, {"name": "Elite Recovery Therapy", "name_ko": "엘리트 리커버리 테라피", "minutes": 60, "price": "2.090.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "desc": "Judo therapy with warm herbal balm · 120': airport transfer"}, {"name": "Elite Recovery Therapy", "name_ko": "엘리트 리커버리 테라피", "minutes": 75, "price": "2.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "desc": "Judo therapy with warm herbal balm · 120': airport transfer"}, {"name": "Elite Recovery Therapy", "name_ko": "엘리트 리커버리 테라피", "minutes": 90, "price": "3.490.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "desc": "Judo therapy with warm herbal balm · 120': airport transfer"}, {"name": "Elite Recovery Therapy", "name_ko": "엘리트 리커버리 테라피", "minutes": 120, "price": "4.090.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "desc": "Judo therapy with warm herbal balm · 120': airport transfer"}, {"name": "Judo Hattori Takuma Therapy", "name_ko": "유도 핫토리 타쿠마 테라피", "minutes": 60, "price": "1.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "desc": "Focus on glutes, spine, shoulder blades and groin"}, {"name": "Judo Hattori Takuma Therapy", "name_ko": "유도 핫토리 타쿠마 테라피", "minutes": 75, "price": "1.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "desc": "Focus on glutes, spine, shoulder blades and groin"}, {"name": "Judo Hattori Takuma Therapy", "name_ko": "유도 핫토리 타쿠마 테라피", "minutes": 90, "price": "2.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "desc": "Focus on glutes, spine, shoulder blades and groin"}, {"name": "Judo Hattori Takuma Therapy", "name_ko": "유도 핫토리 타쿠마 테라피", "minutes": 120, "price": "2.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "desc": "Focus on glutes, spine, shoulder blades and groin"}, {"name": "Bioelectric Massage", "name_ko": "바이오일렉트릭 마사지", "minutes": 60, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "생체 전기 + 동양 의학 기법", "desc": "Bioelectric method with oriental medicine techniques"}, {"name": "Bioelectric Massage", "name_ko": "바이오일렉트릭 마사지", "minutes": 75, "price": "2.490.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "생체 전기 + 동양 의학 기법", "desc": "Bioelectric method with oriental medicine techniques"}, {"name": "Bioelectric Massage", "name_ko": "바이오일렉트릭 마사지", "minutes": 90, "price": "2.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "생체 전기 + 동양 의학 기법", "desc": "Bioelectric method with oriental medicine techniques"}, {"name": "Bioelectric Massage", "name_ko": "바이오일렉트릭 마사지", "minutes": 120, "price": "3.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "생체 전기 + 동양 의학 기법", "desc": "Bioelectric method with oriental medicine techniques"}, {"name": "La Belle Vie Signature Bamboo massage", "name_ko": "라벨비 시그니처 대나무 마사지", "minutes": 60, "price": "1.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "데운 대나무 + 딥티슈", "desc": "Warm bamboo with deep tissue"}, {"name": "La Belle Vie Signature Bamboo massage", "name_ko": "라벨비 시그니처 대나무 마사지", "minutes": 75, "price": "1.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "데운 대나무 + 딥티슈", "desc": "Warm bamboo with deep tissue"}, {"name": "La Belle Vie Signature Bamboo massage", "name_ko": "라벨비 시그니처 대나무 마사지", "minutes": 90, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "데운 대나무 + 딥티슈", "desc": "Warm bamboo with deep tissue"}, {"name": "La Belle Vie Signature Bamboo massage", "name_ko": "라벨비 시그니처 대나무 마사지", "minutes": 120, "price": "2.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "데운 대나무 + 딥티슈", "desc": "Warm bamboo with deep tissue"}, {"name": "Signature massage", "name_ko": "시그니처 마사지", "minutes": 60, "price": "1.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "desc": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}, {"name": "Signature massage", "name_ko": "시그니처 마사지", "minutes": 75, "price": "1.390.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "desc": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}, {"name": "Signature massage", "name_ko": "시그니처 마사지", "minutes": 90, "price": "1.690.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "desc": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}, {"name": "Signature massage", "name_ko": "시그니처 마사지", "minutes": 120, "price": "1.990.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "desc": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}, {"name": "Royal Matrix Massage", "name_ko": "로열 매트릭스 마사지", "minutes": 75, "price": "7.290.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 4명 · 허브 찜질 · 대나무 · 핫스톤 · 식사 포함 · 90분이면 공항 편도 무료", "desc": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer"}, {"name": "Royal Matrix Massage", "name_ko": "로열 매트릭스 마사지", "minutes": 90, "price": "10.190.000đ", "section": "Signature Treatment", "section_ko": "스파 > 시그니처", "desc_ko": "관리사 4명 · 허브 찜질 · 대나무 · 핫스톤 · 식사 포함 · 90분이면 공항 편도 무료", "desc": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer"}, {"name": "Hot Stone Therapy", "name_ko": "핫스톤 마사지", "minutes": 60, "price": "990.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "desc": "Heated stones · 90': smoothie, 120': free meal"}, {"name": "Hot Stone Therapy", "name_ko": "핫스톤 마사지", "minutes": 75, "price": "1.190.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "desc": "Heated stones · 90': smoothie, 120': free meal"}, {"name": "Hot Stone Therapy", "name_ko": "핫스톤 마사지", "minutes": 90, "price": "1.390.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "desc": "Heated stones · 90': smoothie, 120': free meal"}, {"name": "Hot Stone Therapy", "name_ko": "핫스톤 마사지", "minutes": 120, "price": "1.790.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "desc": "Heated stones · 90': smoothie, 120': free meal"}, {"name": "Asian Blend massage", "name_ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "minutes": 60, "price": "890.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "desc": "Thai, Vietnamese and shiatsu blend with stretching"}, {"name": "Asian Blend massage", "name_ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "minutes": 75, "price": "1.090.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "desc": "Thai, Vietnamese and shiatsu blend with stretching"}, {"name": "Asian Blend massage", "name_ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "minutes": 90, "price": "1.390.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "desc": "Thai, Vietnamese and shiatsu blend with stretching"}, {"name": "Asian Blend massage", "name_ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "minutes": 120, "price": "1.790.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "desc": "Thai, Vietnamese and shiatsu blend with stretching"}, {"name": "Traditional Vietnamese massage", "name_ko": "베트남 전통 마사지", "minutes": 60, "price": "790.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "베트남 전통 지압 + 아로마 오일", "desc": "Vietnamese pressure-point massage with aroma oil"}, {"name": "Traditional Vietnamese massage", "name_ko": "베트남 전통 마사지", "minutes": 75, "price": "990.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "베트남 전통 지압 + 아로마 오일", "desc": "Vietnamese pressure-point massage with aroma oil"}, {"name": "Traditional Vietnamese massage", "name_ko": "베트남 전통 마사지", "minutes": 90, "price": "1.290.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "베트남 전통 지압 + 아로마 오일", "desc": "Vietnamese pressure-point massage with aroma oil"}, {"name": "Traditional Vietnamese massage", "name_ko": "베트남 전통 마사지", "minutes": 120, "price": "1.690.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "베트남 전통 지압 + 아로마 오일", "desc": "Vietnamese pressure-point massage with aroma oil"}, {"name": "Traditional Thai massage", "name_ko": "타이 마사지", "minutes": 60, "price": "990.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 지압 + 스트레칭", "desc": "Thai pressure and stretching"}, {"name": "Traditional Thai massage", "name_ko": "타이 마사지", "minutes": 75, "price": "1.190.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 지압 + 스트레칭", "desc": "Thai pressure and stretching"}, {"name": "Traditional Thai massage", "name_ko": "타이 마사지", "minutes": 90, "price": "1.490.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 지압 + 스트레칭", "desc": "Thai pressure and stretching"}, {"name": "Traditional Thai massage", "name_ko": "타이 마사지", "minutes": 120, "price": "1.990.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "타이 지압 + 스트레칭", "desc": "Thai pressure and stretching"}, {"name": "Aromatherapy", "name_ko": "아로마 마사지", "minutes": 60, "price": "690.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "desc": "Choose one of four blended oils · light to medium pressure"}, {"name": "Aromatherapy", "name_ko": "아로마 마사지", "minutes": 75, "price": "890.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "desc": "Choose one of four blended oils · light to medium pressure"}, {"name": "Aromatherapy", "name_ko": "아로마 마사지", "minutes": 90, "price": "1.190.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "desc": "Choose one of four blended oils · light to medium pressure"}, {"name": "Aromatherapy", "name_ko": "아로마 마사지", "minutes": 120, "price": "1.590.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "desc": "Choose one of four blended oils · light to medium pressure"}, {"name": "The charm of pregnant Treatment", "name_ko": "임산부 마사지", "minutes": 60, "price": "1.290.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "임산부용 · 천연 오일 + 따뜻한 돌", "desc": "Prenatal with natural oils and warm stones"}, {"name": "The charm of pregnant Treatment", "name_ko": "임산부 마사지", "minutes": 75, "price": "1.590.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "임산부용 · 천연 오일 + 따뜻한 돌", "desc": "Prenatal with natural oils and warm stones"}, {"name": "The charm of pregnant Treatment", "name_ko": "임산부 마사지", "minutes": 90, "price": "1.990.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "임산부용 · 천연 오일 + 따뜻한 돌", "desc": "Prenatal with natural oils and warm stones"}, {"name": "The charm of pregnant Treatment", "name_ko": "임산부 마사지", "minutes": 120, "price": "2.590.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "임산부용 · 천연 오일 + 따뜻한 돌", "desc": "Prenatal with natural oils and warm stones"}, {"name": "Children Care Therapy", "name_ko": "키즈 마사지", "minutes": 60, "price": "690.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "아이용 허브 오일 마사지", "desc": "Children's massage with herbal essences"}, {"name": "Children Care Therapy", "name_ko": "키즈 마사지", "minutes": 75, "price": "890.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "아이용 허브 오일 마사지", "desc": "Children's massage with herbal essences"}, {"name": "Children Care Therapy", "name_ko": "키즈 마사지", "minutes": 90, "price": "1.190.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "아이용 허브 오일 마사지", "desc": "Children's massage with herbal essences"}, {"name": "Children Care Therapy", "name_ko": "키즈 마사지", "minutes": 120, "price": "1.590.000đ", "section": "Body Massage", "section_ko": "스파 > 바디", "desc_ko": "아이용 허브 오일 마사지", "desc": "Children's massage with herbal essences"}, {"name": "Back - Shoulder - Head Therapy", "name_ko": "등 · 어깨 · 머리", "minutes": 30, "price": "560.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "desc": "Thai and deep-tissue work on back, shoulders and neck"}, {"name": "Back - Shoulder - Head Therapy", "name_ko": "등 · 어깨 · 머리", "minutes": 45, "price": "690.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "desc": "Thai and deep-tissue work on back, shoulders and neck"}, {"name": "Back - Shoulder - Head Therapy", "name_ko": "등 · 어깨 · 머리", "minutes": 60, "price": "890.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "desc": "Thai and deep-tissue work on back, shoulders and neck"}, {"name": "Back - Shoulder - Head Therapy", "name_ko": "등 · 어깨 · 머리", "minutes": 75, "price": "1.090.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "desc": "Thai and deep-tissue work on back, shoulders and neck"}, {"name": "Back - Shoulder - Head Therapy", "name_ko": "등 · 어깨 · 머리", "minutes": 90, "price": "1.390.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "desc": "Thai and deep-tissue work on back, shoulders and neck"}, {"name": "Stones Back massage", "name_ko": "스톤 등 마사지", "minutes": 45, "price": "750.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "데운 돌로 등 집중", "desc": "Heated stones on the back"}, {"name": "Stones Back massage", "name_ko": "스톤 등 마사지", "minutes": 60, "price": "990.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "데운 돌로 등 집중", "desc": "Heated stones on the back"}, {"name": "Stones Back massage", "name_ko": "스톤 등 마사지", "minutes": 75, "price": "1.290.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "데운 돌로 등 집중", "desc": "Heated stones on the back"}, {"name": "Stones Back massage", "name_ko": "스톤 등 마사지", "minutes": 90, "price": "1.590.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "데운 돌로 등 집중", "desc": "Heated stones on the back"}, {"name": "Bamboo back massage", "name_ko": "대나무 등 마사지", "minutes": 45, "price": "890.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "desc": "Bamboo and herbal compress on the back plus Vietnamese head massage"}, {"name": "Bamboo back massage", "name_ko": "대나무 등 마사지", "minutes": 60, "price": "1.290.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "desc": "Bamboo and herbal compress on the back plus Vietnamese head massage"}, {"name": "Bamboo back massage", "name_ko": "대나무 등 마사지", "minutes": 75, "price": "1.590.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "desc": "Bamboo and herbal compress on the back plus Vietnamese head massage"}, {"name": "Bamboo back massage", "name_ko": "대나무 등 마사지", "minutes": 90, "price": "1.890.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "desc": "Bamboo and herbal compress on the back plus Vietnamese head massage"}, {"name": "Lux Unique Back – Shoulder – Head", "name_ko": "럭스 유니크 등 · 어깨 · 머리", "minutes": 60, "price": "1.290.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 + 대나무로 머리 · 어깨 · 등", "desc": "Stones and bamboo on head, shoulders and back"}, {"name": "Lux Unique Back – Shoulder – Head", "name_ko": "럭스 유니크 등 · 어깨 · 머리", "minutes": 75, "price": "1.690.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 + 대나무로 머리 · 어깨 · 등", "desc": "Stones and bamboo on head, shoulders and back"}, {"name": "Lux Unique Back – Shoulder – Head", "name_ko": "럭스 유니크 등 · 어깨 · 머리", "minutes": 90, "price": "1.990.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 + 대나무로 머리 · 어깨 · 등", "desc": "Stones and bamboo on head, shoulders and back"}, {"name": "Gorgeous Back – Shoulder – Head", "name_ko": "고저스 등 · 어깨 · 머리", "minutes": 60, "price": "1.490.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "desc": "Stones, bamboo and herbs on head, shoulders and back"}, {"name": "Gorgeous Back – Shoulder – Head", "name_ko": "고저스 등 · 어깨 · 머리", "minutes": 75, "price": "1.790.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "desc": "Stones, bamboo and herbs on head, shoulders and back"}, {"name": "Gorgeous Back – Shoulder – Head", "name_ko": "고저스 등 · 어깨 · 머리", "minutes": 90, "price": "2.090.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "desc": "Stones, bamboo and herbs on head, shoulders and back"}, {"name": "Bioelectric Back Treatment", "name_ko": "바이오일렉트릭 등 관리", "minutes": 45, "price": "1.890.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 방식 등 관리", "desc": "Bioelectric back treatment"}, {"name": "Bioelectric Back Treatment", "name_ko": "바이오일렉트릭 등 관리", "minutes": 60, "price": "2.190.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 방식 등 관리", "desc": "Bioelectric back treatment"}, {"name": "Bioelectric Back Treatment", "name_ko": "바이오일렉트릭 등 관리", "minutes": 75, "price": "2.490.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 방식 등 관리", "desc": "Bioelectric back treatment"}, {"name": "Bioelectric Herbal Back massage", "name_ko": "바이오일렉트릭 허브 등 마사지", "minutes": 45, "price": "1.990.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "desc": "Bioelectric herbal back massage with herbal compress and head massage"}, {"name": "Bioelectric Herbal Back massage", "name_ko": "바이오일렉트릭 허브 등 마사지", "minutes": 60, "price": "2.290.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "desc": "Bioelectric herbal back massage with herbal compress and head massage"}, {"name": "Bioelectric Herbal Back massage", "name_ko": "바이오일렉트릭 허브 등 마사지", "minutes": 75, "price": "2.590.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "desc": "Bioelectric herbal back massage with herbal compress and head massage"}, {"name": "Bioelectric Herbal Back massage", "name_ko": "바이오일렉트릭 허브 등 마사지", "minutes": 90, "price": "3.090.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "desc": "Bioelectric herbal back massage with herbal compress and head massage"}, {"name": "Vietnamese Head massage", "name_ko": "베트남 헤드 마사지", "minutes": 30, "price": "490.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "베트남식 머리 마사지", "desc": "Vietnamese head massage"}, {"name": "Vietnamese Head massage", "name_ko": "베트남 헤드 마사지", "minutes": 45, "price": "590.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "베트남식 머리 마사지", "desc": "Vietnamese head massage"}, {"name": "Herbal Steam", "name_ko": "허브 스팀", "minutes": 15, "price": "350.000đ", "section": "Back – Shoulder – Head", "section_ko": "스파 > 등 · 어깨 · 머리", "desc_ko": "허브 스팀 사우나", "desc": "Herbal steam"}, {"name": "Foot Reflexology", "name_ko": "발 반사 마사지", "minutes": 45, "price": "690.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "발 반사구 마사지", "desc": "Foot reflexology"}, {"name": "Foot Reflexology", "name_ko": "발 반사 마사지", "minutes": 60, "price": "890.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "발 반사구 마사지", "desc": "Foot reflexology"}, {"name": "Foot Reflexology", "name_ko": "발 반사 마사지", "minutes": 75, "price": "990.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "발 반사구 마사지", "desc": "Foot reflexology"}, {"name": "Luxury Foot massage", "name_ko": "럭셔리 발 마사지", "minutes": 45, "price": "890.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "데운 돌 · 대나무 + 발 반사 마사지", "desc": "Heated stones and bamboo with reflexology"}, {"name": "Luxury Foot massage", "name_ko": "럭셔리 발 마사지", "minutes": 60, "price": "1.190.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "데운 돌 · 대나무 + 발 반사 마사지", "desc": "Heated stones and bamboo with reflexology"}, {"name": "Luxury Foot massage", "name_ko": "럭셔리 발 마사지", "minutes": 75, "price": "1.490.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "데운 돌 · 대나무 + 발 반사 마사지", "desc": "Heated stones and bamboo with reflexology"}, {"name": "Bioelectric Foot massage", "name_ko": "바이오일렉트릭 발 마사지", "minutes": 45, "price": "1.890.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "생체 전기 · 대나무 + 발 반사 마사지", "desc": "Bioelectric and bamboo with reflexology"}, {"name": "Bioelectric Foot massage", "name_ko": "바이오일렉트릭 발 마사지", "minutes": 60, "price": "2.190.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "생체 전기 · 대나무 + 발 반사 마사지", "desc": "Bioelectric and bamboo with reflexology"}, {"name": "Bioelectric Foot massage", "name_ko": "바이오일렉트릭 발 마사지", "minutes": 75, "price": "2.490.000đ", "section": "Foot Therapy", "section_ko": "스파 > 발", "desc_ko": "생체 전기 · 대나무 + 발 반사 마사지", "desc": "Bioelectric and bamboo with reflexology"}, {"name": "Oat Milk Moisturizing Body Scrub", "name_ko": "오트밀크 보습 스크럽", "minutes": 45, "price": "790.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "꿀 · 허브 · 쌀우유로 각질 제거 + 보습", "desc": "Honey, herbs and rice milk scrub"}, {"name": "Green Tea Scrub", "name_ko": "녹차 스크럽", "minutes": 45, "price": "990.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "녹차 스크럽 · 칙칙한 피부 톤 개선", "desc": "Green tea scrub for brighter skin"}, {"name": "Dead sea - Salt Scrub", "name_ko": "사해 소금 스크럽", "minutes": 45, "price": "890.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "사해 소금으로 깊은 각질 제거 · 미네랄", "desc": "Dead Sea salt deep exfoliation with minerals"}, {"name": "Vietnamese Coconut Scrub", "name_ko": "베트남 코코넛 스크럽", "minutes": 45, "price": "790.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "코코넛으로 순하게 각질 제거", "desc": "Gentle coconut exfoliation"}, {"name": "Dead Sea Detox Body Wrap", "name_ko": "사해 디톡스 바디랩", "minutes": 45, "price": "890.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "사해 머드로 전신 감싸기", "desc": "Dead Sea mud body wrap"}, {"name": "Oat Body Wrap", "name_ko": "오트 바디랩", "minutes": 45, "price": "890.000đ", "section": "Scrub & Wrap", "section_ko": "바디 스크럽 · 랩", "desc_ko": "오트로 전신 감싸기", "desc": "Oat body wrap"}], "features": ["시그니처 60~90분: 생과일주스 · 허브 스팀 15분 무료", "120분 이상: 점심 또는 저녁 무료", "90분 핫스톤: 망고 · 아보카도 스무디 무료"], "deals": [], "about": {"facts": ["하노이 구시가 스파", "포핸즈 · 대나무 · 핫스톤 등 메뉴가 많음", "120분 이상 받으면 식사 제공"], "desc_ko": "하노이 구시가에 있는 스파예요. 대나무 · 핫스톤 · 포핸즈 등 메뉴가 아주 많고, 120분 넘게 받으면 점심이나 저녁을 무료로 줘요.", "desc_en": "A spa in Hanoi's Old Quarter with a very wide menu — bamboo, hot stone, four-hands and more. Treatments of 120 minutes or longer include a free lunch or dinner.", "desc_vi": "Spa ở phố cổ Hà Nội với thực đơn rất đa dạng — tre, đá nóng, 4 tay… Liệu trình từ 120 phút được tặng bữa trưa hoặc tối.", "reco_ko": "길게 받고 식사까지 해결하고 싶은 분", "reco_en": "Those who want a long session with a meal included", "reco_vi": "Người muốn liệu trình dài kèm bữa ăn"}, "note": "같은 마사지가 '시그니처' 페이지와 '바디' 페이지에 가격이 달라요 (예: 아로마 60분 790,000 vs 690,000) — 바디 쪽 가격으로 넣었어요 · 업체 확인 필요 · 콤보 · 패키지 페이지는 뺐어요", "src": ["https://hanoilabelleviespa.vn/our-menu/la-belle-vie-signature-treatment/", "https://hanoilabelleviespa.vn/our-menu/body-massage/", "https://hanoilabelleviespa.vn/our-menu/back-shoulder-head-relaxation/", "https://hanoilabelleviespa.vn/our-menu/foot-therapy/", "https://hanoilabelleviespa.vn/our-menu/body-scrub/"]}$j$::jsonb, crawled_at = now() where shop_id = 'la-belle-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('dr-harvard', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "299 Dương Đình Nghệ, An Hải Bắc, Sơn Trà, Đà Nẵng", "menu": [{"name": "Botox – nếp nhăn trán", "name_ko": "보톡스 · 이마 주름", "minutes": null, "price": "6.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Botox – nếp nhăn cau mày", "name_ko": "보톡스 · 미간 주름", "minutes": null, "price": "3.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Botox – nếp nhăn đuôi mắt", "name_ko": "보톡스 · 눈가 주름", "minutes": null, "price": "2.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Botox – nâng góc miệng", "name_ko": "보톡스 · 입꼬리", "minutes": null, "price": "3.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Botox – cằm hạt sỏi", "name_ko": "보톡스 · 턱 오돌토돌", "minutes": null, "price": "4.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Botox – thon gọn cơ hàm", "name_ko": "보톡스 · 사각턱", "minutes": null, "price": "7.000.000đ", "section": "Botox", "section_ko": "시술 > 보톡스", "desc_ko": "보톡스 주사 시술 (부위별 가격)", "desc": "Botox injection, priced by area"}, {"name": "Filler Hàn Quốc (1ml)", "name_ko": "필러 한국산 (1ml)", "minutes": null, "price": "5.000.000đ", "section": "Filler", "section_ko": "시술 > 필러", "desc_ko": "필러 1ml 가격 · 원산지별", "desc": "Filler per 1 ml by origin"}, {"name": "Filler Thụy Sĩ (1ml)", "name_ko": "필러 스위스산 (1ml)", "minutes": null, "price": "8.000.000đ", "section": "Filler", "section_ko": "시술 > 필러", "desc_ko": "필러 1ml 가격 · 원산지별", "desc": "Filler per 1 ml by origin"}, {"name": "Filler Mỹ (1ml)", "name_ko": "필러 미국산 (1ml)", "minutes": null, "price": "10.000.000đ", "section": "Filler", "section_ko": "시술 > 필러", "desc_ko": "필러 1ml 가격 · 원산지별", "desc": "Filler per 1 ml by origin"}, {"name": "Nâng mũi bằng chỉ", "name_ko": "실 코 높이기", "minutes": null, "price": "15.000.000đ", "section": "Thread lift", "section_ko": "시술 > 실리프팅", "desc_ko": "실로 당겨 올리는 시술", "desc": "Thread lift procedure"}, {"name": "Căng da trán bằng chỉ", "name_ko": "실 이마 리프팅", "minutes": null, "price": "25.000.000đ", "section": "Thread lift", "section_ko": "시술 > 실리프팅", "desc_ko": "실로 당겨 올리는 시술", "desc": "Thread lift procedure"}, {"name": "Căng da mặt bằng chỉ", "name_ko": "실 얼굴 리프팅", "minutes": null, "price": "30.000.000 - 50.000.000đ", "section": "Thread lift", "section_ko": "시술 > 실리프팅", "desc_ko": "실로 당겨 올리는 시술", "desc": "Thread lift procedure"}], "note": "홈페이지 '비수술 시술 가격' 페이지 기준 (2025년 4월 수정) · 수술 가격은 공개돼 있지 않아요 · 영업시간은 홈페이지에 없어요", "src": ["https://drharvard.vn/vi/gia-noi-khoa-tham-my/"], "about": {"facts": ["대표원장 BS 호카빈년 (후에 의약대 · 팜응옥탁 의대 성형외과 1급 전문의)", "다낭대 의약학부 성형 · 미용과 강사", "프랑스 · 한국 연수 의료진", "성형 수술 · 피부 재생 · 비수술 시술"], "desc_ko": "다낭 선짜에 있는 성형 · 미용 클리닉이에요. 성형외과 전문의 원장이 다낭대 의대에서 강의도 하고, 보톡스 · 필러 · 실리프팅 같은 비수술 시술 가격을 홈페이지에 공개해 둬요.", "desc_en": "A cosmetic clinic in Son Tra, Da Nang, led by a plastic surgery specialist who also lectures at Da Nang University's medical school. Prices for non-surgical treatments such as Botox, fillers and thread lifts are published online.", "desc_vi": "Phòng khám thẩm mỹ ở Sơn Trà, Đà Nẵng, do bác sĩ chuyên khoa phẫu thuật thẩm mỹ – giảng viên Khoa Y Dược ĐH Đà Nẵng phụ trách. Giá botox, filler, căng chỉ được công khai trên website.", "reco_ko": "가격을 미리 알고 시술 상담받고 싶은 분", "reco_en": "Those who want to know prices before a consult", "reco_vi": "Người muốn biết giá trước khi tư vấn"}}$j$::jsonb, crawled_at = now() where shop_id = 'dr-harvard' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('linh-chau', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "06 Ngô Gia Tự, Thạch Thang, Hải Châu, Đà Nẵng", "features": ["보건부 기준 무균 수술실", "회복실 · 개인 상담실"], "about": {"facts": ["대표원장 TS.BS 후인타이선 (경력 25년 이상)", "베트남 성형외과학회 회원", "의사 3명"], "desc_ko": "다낭 하이쩌우에 있는 성형외과예요. 경력 25년이 넘는 원장이 코 · 가슴 · 눈 수술을 맡고, 회복실과 개인 상담실이 따로 있어요.", "desc_en": "A cosmetic surgery clinic in Hai Chau, Da Nang. A surgeon with over 25 years of experience leads nose, breast and eye procedures, with separate recovery and consultation rooms.", "desc_vi": "Thẩm mỹ viện ở Hải Châu, Đà Nẵng. Bác sĩ hơn 25 năm kinh nghiệm phụ trách nâng mũi, nâng ngực, mắt; có phòng hậu phẫu và phòng tư vấn riêng.", "reco_ko": "경력 많은 원장에게 직접 상담받고 싶은 분", "reco_en": "Those who want a consult with a senior surgeon", "reco_vi": "Người muốn được bác sĩ lâu năm tư vấn"}, "note": "⚠️ 서비스에 반영구(phun xăm)가 있어요 — 엉클데이에서는 빼야 해요 · 가격은 홈페이지에 없어요 (페이스북 · 상담 안내)", "src": ["https://thammyvienlinhchau.com/"]}$j$::jsonb, crawled_at = now() where shop_id = 'linh-chau' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('jw-korea-hospital', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "50 Tôn Thất Tùng, Phường Phạm Ngũ Lão, Quận 1, TP.HCM", "menu": [{"name": "Dental implant (all-inclusive)", "name_ko": "치과 임플란트 (모두 포함)", "minutes": null, "price": "từ $399", "section": "Dental", "section_ko": "치과", "desc_ko": "임플란트 · 모든 비용 포함 (홈페이지 기준 시작가)", "desc": "Implant, all-inclusive (starting price)"}], "features": ["24시간 상담", "공항 픽업", "수술 후 관리", "성형 · 치과 · 피부과 함께 운영"], "deals": ["한국식 성형 최대 50% 할인 (홈페이지 광고 · 조건 확인 필요)"], "about": {"facts": ["베트남 보건부 허가 종합 병원 (성형 · 치과 · 피부과)", "마취과 전문의 상주", "외국인 환자 공항 픽업 · 수술 후 관리"], "desc_ko": "호치민 1군에 있는 한국식 성형 병원이에요. 성형외과 · 치과 · 피부과를 함께 보고, 마취과 의사가 상주해요. 외국인 환자는 공항 픽업과 수술 후 관리를 받을 수 있어요.", "desc_en": "A Korean-style cosmetic hospital in District 1 covering plastic surgery, dentistry and dermatology, with an anesthesiologist on staff. International patients get airport pickup and post-op care.", "desc_vi": "Bệnh viện thẩm mỹ theo chuẩn Hàn Quốc ở Quận 1, gồm phẫu thuật thẩm mỹ, nha khoa và da liễu, có bác sĩ gây mê thường trực. Bệnh nhân quốc tế được đón sân bay và chăm sóc hậu phẫu.", "reco_ko": "성형과 치과를 한곳에서 상담받고 싶은 분", "reco_en": "Those who want surgery and dental consults in one place", "reco_vi": "Người muốn tư vấn thẩm mỹ và nha khoa cùng nơi"}, "note": "성형 가격은 홈페이지에 없어요 (상담)", "src": ["https://jwhospital.vn/"]}$j$::jsonb, crawled_at = now() where shop_id = 'jw-korea-hospital' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('dr-quang-tuan', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "City International Hospital (호치민) · Bắc Hà International Hospital (하노이)", "about": {"facts": ["성형 · 재건외과 경력 10년 이상", "성형외과 1급 전문의 · 의사 면허 003690/HNO-GPHN", "호치민 · 하노이 국제병원에서 수술"], "desc_ko": "응우옌꽝뚜언 원장은 성형 · 재건외과 전문의예요. 호치민과 하노이의 국제병원에서 얼굴 · 코 · 가슴 · 지방흡입 수술을 해요.", "desc_en": "Dr. Nguyen Quang Tuan is a plastic and reconstructive surgeon who operates at international hospitals in Ho Chi Minh City and Hanoi — face, nose, breast and body contouring.", "desc_vi": "BS Nguyễn Quang Tuấn là bác sĩ phẫu thuật tạo hình – thẩm mỹ, phẫu thuật tại các bệnh viện quốc tế ở TP.HCM và Hà Nội.", "reco_ko": "국제병원에서 수술받고 싶은 분", "reco_en": "Those who prefer surgery in an international hospital", "reco_vi": "Người muốn phẫu thuật tại bệnh viện quốc tế"}, "note": "개인 의사 사이트예요 · 가격 · 영업시간은 없어요", "src": ["https://thammyquangtuan.com/"]}$j$::jsonb, crawled_at = now() where shop_id = 'dr-quang-tuan' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('villa-aesthetica', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"note": "⚠️ 홈페이지가 정지됐어요 (Account Suspended · 11/27 확인) — 영업 중인지 업체 확인 필요", "src": ["http://www.villaaesthetica.com/"]}$j$::jsonb, crawled_at = now() where shop_id = 'villa-aesthetica' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('dong-a-beauty', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"note": "⚠️ 홈페이지 주소가 더 이상 열리지 않아요 (도메인 없음 · 11/27 확인) — 새 주소 · 영업 여부 확인 필요", "src": ["https://benhvienthammydonga.vn/"]}$j$::jsonb, crawled_at = now() where shop_id = 'dong-a-beauty' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('clover-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "266 Trần Phú, Phước Ninh, Hải Châu, Đà Nẵng", "deals": ["온라인 예약 최대 30% 할인 (60분 전 예약 · 홈페이지 가격은 정가)"], "about": {"facts": ["다낭 본점 · 달랏 · 나트랑 · 후에 지점", "천연 원료 스파 제품 사용", "핫스톤 · 타이 · 임산부 · 발 · 얼굴 관리"], "desc_ko": "다낭 쩐푸 거리에 본점이 있는 스파예요. 달랏 · 나트랑 · 후에에도 지점이 있고, 핫스톤 · 타이 · 임산부 마사지와 얼굴 관리를 해요. 홈페이지로 미리 예약하면 할인이 있어요.", "desc_en": "A spa headquartered on Tran Phu Street in Da Nang, with branches in Da Lat, Nha Trang and Hue. It offers hot stone, Thai and prenatal massage plus facials, with a discount for booking online in advance.", "desc_vi": "Spa có trụ sở trên đường Trần Phú, Đà Nẵng, chi nhánh ở Đà Lạt, Nha Trang, Huế. Có massage đá nóng, Thái, bầu và chăm sóc da mặt; đặt trước online được giảm giá.", "reco_ko": "시내 중심에서 조용한 개인실을 원하는 분", "reco_en": "Those who want a quiet private room downtown", "reco_vi": "Người muốn phòng riêng yên tĩnh ở trung tâm"}, "note": "가격표가 그림이에요 → 업체 검수에서 📋 캡처 붙여넣기로 가져오면 돼요 (https://cloverspa.vn/en/price-list.html)", "src": ["https://cloverspa.vn/en/price-list.html"]}$j$::jsonb, crawled_at = now() where shop_id = 'clover-spa' and coalesce(review, '') <> 'done';

insert into public.shop_sources (shop_id, review) values ('seras-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || $j${"address": "250 Dã Tượng, Vĩnh Nguyên, Nha Trang", "note": "⚠️ 반영구(phun xăm)도 해요 — 엉클데이에서는 빼야 해요 · 가격표가 그림 12장이에요 → 📋 캡처 붙여넣기로 가져오면 돼요 (https://seraspa.com.vn/bang-gia-dich-vu)", "src": ["https://seraspa.com.vn/bang-gia-dich-vu", "https://seraspa.com.vn/"], "hours": "08:00 - 20:00 (매일)", "about": {"facts": ["나트랑 다뜨엉 거리", "얼굴 · 바디 · 발 관리와 여드름 치료", "보톡스 · 필러 등 시술도 함께"], "desc_ko": "나트랑에 있는 스파 겸 미용 클리닉이에요. 얼굴 · 바디 · 발 관리와 여드름 치료를 하고, 매일 아침 8시부터 저녁 8시까지 열어요.", "desc_en": "A spa and beauty clinic in Nha Trang offering facials, body and foot care and acne treatment, open daily from 8 AM to 8 PM.", "desc_vi": "Spa kiêm phòng khám thẩm mỹ ở Nha Trang: chăm sóc da mặt, body, chân và điều trị mụn; mở cửa hằng ngày 8:00–20:00.", "reco_ko": "여드름 · 피부 고민을 관리받고 싶은 분", "reco_en": "Those with acne or skin concerns", "reco_vi": "Người có vấn đề về mụn, da"}}$j$::jsonb, crawled_at = now() where shop_id = 'seras-spa' and coalesce(review, '') <> 'done';

select shop_id, review as "검수", jsonb_array_length(coalesce(crawled -> 'menu', '[]'::jsonb)) as "메뉴 줄", crawled ->> 'note' as "확인 메모" from public.shop_sources where shop_id in ('herbal-spa', 'ngo-massage-spa', 'swan-spa', 'golden-lotus-spa', 'la-maison-grand-spa', 'la-belle-spa', 'dr-harvard', 'linh-chau', 'jw-korea-hospital', 'dr-quang-tuan', 'villa-aesthetica', 'dong-a-beauty', 'clover-spa', 'seras-spa') order by shop_id;

-- ===============================================================
-- universe55: 💬 채팅 손님이 어떤 화면을 보다가 문의했는지 · 어디서 왔는지 (구글 · 네이버 · 카톡 …)
--  · 손님 화면이 '지금 화면 | 처음 들어온 화면 | 들어온 곳 | 최근 본 화면' 을 보내요 → 관리자 채팅 위쪽에 표시
--  · 바뀐 것: page 칸 길이 80 → 300 자 (함수 내용은 그대로)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 300))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  -- 🤖 자동 인사: 손님이 말을 걸었는데 최근 12시간 안에 엉클데이 쪽 메시지가 없으면 바로 인사를 보내요 (손님 언어로)
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then
    select code into bcode from bookings where id = th.booking_id;
    perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
      || ' · ' || case th.lang when 'en' then '🇬🇧' when 'vi' then '🇻🇳' when 'ko' then '🇰🇷' when 'ja' then '🇯🇵' when 'zh' then '🇨🇳' when 'zh-TW' then '🇹🇼' when 'ru' then '🇷🇺' when 'fr' then '🇫🇷' when 'de' then '🇩🇪' when 'es' then '🇪🇸' when 'hi' then '🇮🇳' when 'th' then '🇹🇭' when 'id' then '🇮🇩' else '🌐 ' || coalesce(th.lang, '') end
      || E'\n> ' || replace(left(body, 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  end if;
  return chat_view(th, 0);
end $$;

create or replace function public.chat_send_att(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; a jsonb; body text; bcode text; img boolean; quiet boolean; gn int;
begin
  a := chat_att_clean(p -> 'att', 'g');
  img := (a ->> 'm') like 'image/%';
  body := left(btrim(coalesce(p ->> 'body', '')), 2000);
  if body = '' then body := case when img then '📷' else '📄 ' || (a ->> 'n') end; end if;
  th := chat_find(p ->> 't', p ->> 'bt');
  if th.id is null and nullif(p ->> 'uid', '') is not null then
    select * into th from chat_threads where user_id = (p ->> 'uid')::uuid order by last_at desc limit 1;
  end if;
  if th.id is null then
    if coalesce(p ->> 'bt', '') <> '' then select * into b from bookings where customer_token = p ->> 'bt'; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (nullif(p ->> 'uid', '')::uuid, b.id, left(coalesce(nullif(btrim(p ->> 'name'), ''), b.customer_name), 60), left(coalesce(nullif(btrim(p ->> 'contact'), ''), b.contact), 100),
            coalesce(nullif(p ->> 'lang', ''), b.lang, 'ko'), left(p ->> 'page', 300))
    returning * into th;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and att is not null and created_at > now() - interval '1 hour';
    if n >= 40 then raise exception '파일은 1시간에 40개까지 보낼 수 있어요'; end if;
  end if;
  -- 묶음의 두 번째 사진부터는 슬랙 알림을 또 보내지 않아요 (첫 장에서 "사진 N장" 으로 한 번만)
  quiet := (a ? 'g') and exists (select 1 from chat_messages where thread_id = th.id and att ->> 'g' = a ->> 'g');
  insert into chat_messages (thread_id, sender, body, att) values (th.id, 'guest', body, a);
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(case when body = '📷' then '📷 사진' when body like '📄 %' then body when img then '📷 ' || body else '📄 ' || body end, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if quiet then return chat_view(th, 0); end if;
  gn := least(greatest(coalesce(nullif(regexp_replace(coalesce(p ->> 'gn', ''), '[^0-9]', '', 'g'), '')::int, 1), 1), 30);
  select code into bcode from bookings where id = th.booking_id;
  perform slack_send('chat', '💬 사이트 채팅 · *' || coalesce(th.name, '손님') || '*' || coalesce(' (' || bcode || ')', '')
    || E'\n> 📎 ' || case when img and gn > 1 then '사진 ' || gn || '장을 보냈어요' when img then '사진을 보냈어요' else '파일을 보냈어요: ' || (a ->> 'n') end
    || case when body not in ('📷') and body not like '📄 %' then E'\n> ' || replace(left(body, 300), E'\n', E'\n> ') else '' end
    || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 이 손님 대화 바로 열기>');
  return chat_view(th, 0);
end $$;
-- universe56 · 채팅 손님 나라를 관리자가 직접 지정 (대시보드 🌍 나라별 카드의 '알 수 없음' 정리용)
--  · chat_threads.country : 두 글자 나라 코드 (GB, DE, KR ...) · 비어 있으면 자동 추정
alter table public.chat_threads add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$');
-- universe57 · 문의 기록 넓히기
--  ① 채팅마다 '어느 업체 문의인지' 관리자가 직접 고르기 (chat_threads.shop_id)
--  ② 카톡 · 잘로 · 왓츠앱 · 전화 등 사이트 밖에서 온 문의를 직접 입력 (inquiries 표)
--  손님 연락처가 들어 있어서 관리자 · 직원만 읽고 쓸 수 있어요 (손님 · 업체는 못 봐요)

alter table public.chat_threads add column if not exists shop_id text;

create table if not exists public.inquiries (
  id          uuid primary key default gen_random_uuid(),
  asked_at    timestamptz not null default now(),          -- 손님이 문의한 시각
  channel     text not null default 'kakao' check (channel in ('kakao', 'zalo', 'whatsapp', 'line', 'instagram', 'facebook', 'phone', 'email', 'visit', 'other')),
  name        text,
  contact     text,
  country     text check (country is null or country ~ '^[A-Z]{2}$'),
  shop_id     text,
  topics      text[] not null default '{}',
  body        text check (body is null or length(body) <= 4000),
  result      text not null default 'only' check (result in ('book', 'later', 'only', 'wait')),
  booking_code text,
  memo        text,
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists inquiries_asked_idx on public.inquiries (asked_at desc);
alter table public.inquiries enable row level security;
drop policy if exists admin_all on public.inquiries;
create policy admin_all on public.inquiries for all to authenticated using (public.is_admin()) with check (public.is_admin());
drop policy if exists staff_all on public.inquiries;
create policy staff_all on public.inquiries for all to authenticated using (public.is_staff()) with check (public.is_staff());
revoke all on public.inquiries from anon;
-- universe58 · 문의 종류 (손님 문의 / 입점·제휴 / 사업 협의 / 채용 / 기타)
--  · 사이트 채팅(chat_threads)과 직접 입력한 문의(inquiries) 둘 다
alter table public.chat_threads add column if not exists kind text check (kind is null or kind in ('guest', 'partner', 'biz', 'job', 'other'));
alter table public.inquiries   add column if not exists kind text not null default 'guest' check (kind in ('guest', 'partner', 'biz', 'job', 'other'));
-- ===============================================================
-- universe59: 💰 공식 홈페이지 가격표로 업체 메뉴 바로 반영 (11/28 홈페이지에서 다시 확인한 가격만)
--  · Ngõ 스파 · 스완 스파 · 골든 로터스 · Dr. Harvard(비수술 시술) · 라벨비 스파 · 클로버 스파
--  · 지금 손님 화면은 대부분 '가격 0 (문의)' 이었어요 → 홈페이지 정가로 채워요
--  · 예전 메뉴는 shop_sources.crawled.menu_before_u59 에 백업 → 되돌리기 SQL 은 맨 아래 주석
--  · 라벨비: 같은 마사지가 '시그니처' 페이지와 '바디' 페이지에 가격이 다르면 낮은 쪽(바디) 가격 · 오늘 페이지에 없는 바디랩 2개는 뺐어요
--  · 클로버: 가격표가 그림이라 두 번 읽어서 같은 값만 넣었어요 (핫스톤 90분 · 타이 90분 · 핫스톤+허브 · 얼굴 관리는 가격이 헷갈려서 뺐어요)
--  · 골든 로터스: 홈페이지에 가격이 있는 VIP 3개 + 나머지는 '가격 문의' 그대로 · Dr. Harvard: 수술은 '상담' 그대로
--  · 설명은 홈페이지 문장을 베끼지 않고 사실만 짧게 새로 썼어요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- ngo-massage-spa · 27개 · 출처 https://www.ngospa.vn/
insert into public.shop_sources (shop_id, review) select 'ngo-massage-spa', 'todo' where exists (select 1 from public.shops where id = 'ngo-massage-spa') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'ngo-massage-spa')) where shop_id = 'ngo-massage-spa' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 60, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "price": 400000, "desc": {"en": "Full body with natural essential oils", "ko": "천연 에센셜 오일 전신 마사지", "vi": "Full body with natural essential oils"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "price": 500000, "desc": {"en": "Full body with natural essential oils", "ko": "천연 에센셜 오일 전신 마사지", "vi": "Full body with natural essential oils"}}, {"min": 60, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Meridian Unblocking Therapy", "ko": "경락 순환 마사지", "vi": "Liệu pháp đả thông kinh mạch"}, "price": 500000, "desc": {"en": "Acupressure and stretching for blocked points", "ko": "혈자리 지압 · 근육 스트레칭으로 막힌 곳을 풀어요", "vi": "Acupressure and stretching for blocked points"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Meridian Unblocking Therapy", "ko": "경락 순환 마사지", "vi": "Liệu pháp đả thông kinh mạch"}, "price": 600000, "desc": {"en": "Acupressure and stretching for blocked points", "ko": "혈자리 지압 · 근육 스트레칭으로 막힌 곳을 풀어요", "vi": "Acupressure and stretching for blocked points"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Basalt Hot Stone Therapy", "ko": "현무암 핫스톤 마사지", "vi": "Liệu pháp đá nóng Bazan"}, "price": 550000, "desc": {"en": "Heated basalt stones with oil, full body", "ko": "데운 현무암 돌 + 오일 전신", "vi": "Heated basalt stones with oil, full body"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Candle Massage", "ko": "캔들 마사지", "vi": "Candle Massage"}, "price": 550000, "desc": {"en": "Massage with warm melted candle oil", "ko": "녹인 캔들 오일로 하는 마사지", "vi": "Massage with warm melted candle oil"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Himalayan Salt Stone Massage", "ko": "히말라야 소금돌 마사지", "vi": "Massage đá muối Himalaya"}, "price": 650000, "desc": {"en": "Massage with Himalayan salt stones", "ko": "히말라야 소금돌로 문지르는 마사지", "vi": "Massage with Himalayan salt stones"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Herbal Ball Therapy", "ko": "허브볼 찜질 마사지", "vi": "Liệu pháp bóng thảo dược"}, "price": 550000, "desc": {"en": "Warm herbal balls with acupressure and stretching", "ko": "따뜻한 허브볼 + 지압 · 스트레칭", "vi": "Warm herbal balls with acupressure and stretching"}}, {"min": 60, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Ngõ's Signature", "ko": "응오 시그니처 마사지", "vi": "Ngõ's Signature"}, "price": 550000, "desc": {"en": "Meridian massage with Thai-style stretching", "ko": "경락 마사지 + 타이식 스트레칭", "vi": "Meridian massage with Thai-style stretching"}}, {"min": 90, "sec": {"en": "Massage", "ko": "스파 > 마사지", "vi": "Massage"}, "name": {"en": "Ngõ's Signature", "ko": "응오 시그니처 마사지", "vi": "Ngõ's Signature"}, "price": 650000, "desc": {"en": "Meridian massage with Thai-style stretching", "ko": "경락 마사지 + 타이식 스트레칭", "vi": "Meridian massage with Thai-style stretching"}}, {"min": 60, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Relaxing Foot Therapy", "ko": "발 마사지", "vi": "Trị liệu thư giãn đôi chân"}, "price": 300000, "desc": {"en": "Light foot massage", "ko": "가볍게 받는 발 마사지", "vi": "Light foot massage"}}, {"min": 90, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Relaxing Foot Therapy", "ko": "발 마사지", "vi": "Trị liệu thư giãn đôi chân"}, "price": 400000, "desc": {"en": "Light foot massage", "ko": "가볍게 받는 발 마사지", "vi": "Light foot massage"}}, {"min": 90, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Hot Stone Foot Therapy", "ko": "핫스톤 발 마사지", "vi": "Trị liệu đôi chân với đá nóng"}, "price": 450000, "desc": {"en": "Hot stones and foot acupressure", "ko": "핫스톤 + 발 혈자리 지압", "vi": "Hot stones and foot acupressure"}}, {"min": 30, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Head, Shoulder & Neck Therapy", "ko": "머리 · 어깨 · 목", "vi": "Trị liệu đầu vai cổ"}, "price": 200000, "desc": {"en": "Head, shoulders and neck", "ko": "머리 · 어깨 · 목 집중", "vi": "Head, shoulders and neck"}}, {"min": 45, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Head, Shoulder & Back Therapy", "ko": "머리 · 어깨 · 등", "vi": "Trị liệu đầu vai lưng"}, "price": 300000, "desc": {"en": "Head, shoulders and back", "ko": "머리 · 어깨 · 등 집중", "vi": "Head, shoulders and back"}}, {"min": 20, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Eye Relaxation Therapy", "ko": "눈 피로 관리", "vi": "Liệu pháp thư giãn cho đôi mắt"}, "price": 200000, "desc": {"en": "Acupressure around the eyes", "ko": "눈 주변 지압으로 피로를 풀어요", "vi": "Acupressure around the eyes"}}, {"min": 30, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Eye Relaxation Therapy", "ko": "눈 피로 관리", "vi": "Liệu pháp thư giãn cho đôi mắt"}, "price": 300000, "desc": {"en": "Acupressure around the eyes", "ko": "눈 주변 지압으로 피로를 풀어요", "vi": "Acupressure around the eyes"}}, {"min": 60, "sec": {"en": "Foot & Head", "ko": "스파 > 발 · 상체", "vi": "Foot & Head"}, "name": {"en": "Hair & Scalp Care", "ko": "헤어 · 두피 관리", "vi": "Chăm sóc tóc và da đầu"}, "price": 150000, "desc": {"en": "Scalp and hair cleansing and nourishing", "ko": "두피 · 모발 세정 · 영양", "vi": "Scalp and hair cleansing and nourishing"}}, {"min": 60, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Natural Skin Care", "ko": "천연 기본 피부관리", "vi": "Chăm sóc da thiên nhiên"}, "price": 350000, "desc": {"en": "Basic facial with natural ingredients", "ko": "천연 재료로 하는 기본 얼굴 관리", "vi": "Basic facial with natural ingredients"}}, {"min": 60, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Fresh Oxygen Facial", "ko": "산소 피부관리", "vi": "Liệu pháp Oxy tươi"}, "price": 500000, "desc": {"en": "Oxygen facial, deep cleansing, acne care", "ko": "산소 관리 · 깊은 클렌징 · 여드름 예방", "vi": "Oxygen facial, deep cleansing, acne care"}}, {"min": 75, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Natural Seaweed Brightening", "ko": "해조 미백 관리", "vi": "Trắng sáng tảo thiên nhiên"}, "price": 700000, "desc": {"en": "Seaweed-based renewal and brightening", "ko": "해조 성분 · 피부 재생 · 미백", "vi": "Seaweed-based renewal and brightening"}}, {"min": 75, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Intensive Linseed Moisturizing", "ko": "아마씨 집중 보습", "vi": "Dưỡng ẩm Linseed chuyên sâu"}, "price": 800000, "desc": {"en": "Linseed (omega-3) deep moisturizing", "ko": "아마씨(오메가3) 성분 집중 보습", "vi": "Linseed (omega-3) deep moisturizing"}}, {"min": 75, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Lingzhi Rejuvenation", "ko": "영지 안티에이징 관리", "vi": "Trẻ hóa Linh Chi toàn diện"}, "price": 900000, "desc": {"en": "Lingzhi for fine lines and firmness", "ko": "영지 성분 · 주름 · 탄력 관리", "vi": "Lingzhi for fine lines and firmness"}}, {"min": 90, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Collagen & 24K Gold Facial", "ko": "콜라겐 · 24K 골드 관리", "vi": "Collagen & Vàng 24k"}, "price": 950000, "desc": {"en": "Collagen and 24K gold anti-aging", "ko": "콜라겐 · 24K 금 성분 안티에이징", "vi": "Collagen and 24K gold anti-aging"}}, {"min": 45, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Body Cleansing Scrub", "ko": "피부 클렌징", "vi": "Thanh tẩy làn da"}, "price": 350000, "desc": {"en": "Rice bran, mineral salt and fruit acid body scrub", "ko": "쌀겨 · 미네랄 소금 · 과일산으로 전신 각질 제거", "vi": "Rice bran, mineral salt and fruit acid body scrub"}}, {"min": 45, "sec": {"en": "Facial", "ko": "피부관리", "vi": "Facial"}, "name": {"en": "Body Nourishing Wrap", "ko": "피부 영양 팩", "vi": "Ủ dưỡng làn da"}, "price": 400000, "desc": {"en": "Full-body nourishing wrap with natural ingredients", "ko": "천연 재료로 전신 영양 팩", "vi": "Full-body nourishing wrap with natural ingredients"}}, {"min": 60, "sec": {"en": "Bath", "ko": "사우나 · 입욕", "vi": "Bath"}, "name": {"en": "Red Dao Herbal Bath", "ko": "다오족 약초 입욕", "vi": "Ngâm bồn lá dao đỏ"}, "price": 150000, "desc": {"en": "Bath in Red Dao herbal leaves", "ko": "다오족 약초 잎을 우린 탕 입욕", "vi": "Bath in Red Dao herbal leaves"}}]$m$::jsonb) where id = 'ngo-massage-spa';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://www.ngospa.vn/ · 2026-11-28 홈페이지 가격') where shop_id = 'ngo-massage-spa';

-- swan-spa · 17개 · 출처 https://swanspavn.com/
insert into public.shop_sources (shop_id, review) select 'swan-spa', 'todo' where exists (select 1 from public.shops where id = 'swan-spa') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'swan-spa')) where shop_id = 'swan-spa' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 90, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Signature Basic", "ko": "시그니처 기본 (머리 · 아로마 · 핫스톤 · 목어깨)", "vi": "Signature Basic"}, "price": 680000, "desc": {"en": "Head massage + aroma & hot stone body + neck & shoulder care", "ko": "머리 마사지 + 아로마 · 핫스톤 전신 + 목 · 어깨 케어", "vi": "Head massage + aroma & hot stone body + neck & shoulder care"}}, {"min": 120, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Signature Basic", "ko": "시그니처 기본 (머리 · 아로마 · 핫스톤 · 목어깨)", "vi": "Signature Basic"}, "price": 860000, "desc": {"en": "Head massage + aroma & hot stone body + neck & shoulder care", "ko": "머리 마사지 + 아로마 · 핫스톤 전신 + 목 · 어깨 케어", "vi": "Head massage + aroma & hot stone body + neck & shoulder care"}}, {"min": 105, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Signature Basic + Shampoo", "ko": "시그니처 기본 + 샴푸", "vi": "Signature Basic + Shampoo"}, "price": 800000, "desc": {"en": "Signature basic plus shampoo", "ko": "시그니처 기본 + 샴푸 · 헤어 케어", "vi": "Signature basic plus shampoo"}}, {"min": 135, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Signature Basic + Shampoo", "ko": "시그니처 기본 + 샴푸", "vi": "Signature Basic + Shampoo"}, "price": 980000, "desc": {"en": "Signature basic plus shampoo", "ko": "시그니처 기본 + 샴푸 · 헤어 케어", "vi": "Signature basic plus shampoo"}}, {"min": 60, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Aroma Body Massage", "ko": "아로마 바디 마사지", "vi": "Aroma Body Massage"}, "price": 550000, "desc": {"en": "Head massage, aroma & hot stone, neck & shoulder", "ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "vi": "Head massage, aroma & hot stone, neck & shoulder"}}, {"min": 90, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Aroma Body Massage", "ko": "아로마 바디 마사지", "vi": "Aroma Body Massage"}, "price": 680000, "desc": {"en": "Head massage, aroma & hot stone, neck & shoulder", "ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "vi": "Head massage, aroma & hot stone, neck & shoulder"}}, {"min": 120, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Aroma Body Massage", "ko": "아로마 바디 마사지", "vi": "Aroma Body Massage"}, "price": 860000, "desc": {"en": "Head massage, aroma & hot stone, neck & shoulder", "ko": "머리 마사지 + 아로마 · 핫스톤 + 목 · 어깨", "vi": "Head massage, aroma & hot stone, neck & shoulder"}}, {"min": 60, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Foot Massage", "ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "vi": "Foot Massage"}, "price": 550000, "desc": {"en": "Includes foot scrub and head massage", "ko": "발 각질 · 케어 + 머리 마사지 포함", "vi": "Includes foot scrub and head massage"}}, {"min": 90, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Foot Massage", "ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "vi": "Foot Massage"}, "price": 680000, "desc": {"en": "Includes foot scrub and head massage", "ko": "발 각질 · 케어 + 머리 마사지 포함", "vi": "Includes foot scrub and head massage"}}, {"min": 120, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Foot Massage", "ko": "발 마사지 (발 각질 · 머리 마사지 포함)", "vi": "Foot Massage"}, "price": 860000, "desc": {"en": "Includes foot scrub and head massage", "ko": "발 각질 · 케어 + 머리 마사지 포함", "vi": "Includes foot scrub and head massage"}}, {"min": 90, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Four Hands Massage", "ko": "포핸즈 마사지", "vi": "Four Hands Massage"}, "price": 980000, "desc": {"en": "Two therapists at once", "ko": "관리사 2명이 동시에", "vi": "Two therapists at once"}}, {"min": 60, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Kids Massage", "ko": "키즈 마사지", "vi": "Kids Massage"}, "price": 500000, "desc": {"en": "Gentle care for kids", "ko": "아이용 순한 케어", "vi": "Gentle care for kids"}}, {"min": 90, "sec": {"en": "Spa", "ko": "스파", "vi": "Spa"}, "name": {"en": "Kids Massage", "ko": "키즈 마사지", "vi": "Kids Massage"}, "price": 600000, "desc": {"en": "Gentle care for kids", "ko": "아이용 순한 케어", "vi": "Gentle care for kids"}}, {"min": 45, "sec": {"en": "Add-on", "ko": "추가 메뉴", "vi": "Add-on"}, "name": {"en": "Hair Wash & Hair Care", "ko": "샴푸 · 헤어 케어", "vi": "Hair Wash & Hair Care"}, "price": 450000, "desc": {"en": "Shampoo and hair care · ask if bookable alone", "ko": "샴푸 + 헤어 케어 · 단독으로 되는지 예약 때 확인", "vi": "Shampoo and hair care · ask if bookable alone"}}, {"min": 30, "sec": {"en": "Add-on", "ko": "추가 메뉴", "vi": "Add-on"}, "name": {"en": "Facial Care", "ko": "얼굴 관리", "vi": "Facial Care"}, "price": 350000, "desc": {"en": "30-minute facial (add-on) · ask if bookable alone", "ko": "30분 얼굴 관리 (추가용) · 단독으로 되는지 예약 때 확인", "vi": "30-minute facial (add-on) · ask if bookable alone"}}, {"min": 30, "sec": {"en": "Add-on", "ko": "추가 메뉴", "vi": "Add-on"}, "name": {"en": "Body Massage", "ko": "바디 마사지 (짧게)", "vi": "Body Massage"}, "price": 350000, "desc": {"en": "30-minute body massage (add-on) · ask if bookable alone", "ko": "30분 바디 마사지 (추가용) · 단독으로 되는지 예약 때 확인", "vi": "30-minute body massage (add-on) · ask if bookable alone"}}, {"min": 30, "sec": {"en": "Add-on", "ko": "추가 메뉴", "vi": "Add-on"}, "name": {"en": "Foot Massage (short)", "ko": "발 마사지 (짧게)", "vi": "Foot Massage (short)"}, "price": 350000, "desc": {"en": "30-minute foot massage (add-on) · ask if bookable alone", "ko": "30분 발 마사지 (추가용) · 단독으로 되는지 예약 때 확인", "vi": "30-minute foot massage (add-on) · ask if bookable alone"}}]$m$::jsonb) where id = 'swan-spa';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://swanspavn.com/ · 2026-11-28 홈페이지 가격') where shop_id = 'swan-spa';

-- golden-lotus-spa · 7개 · 출처 https://saigonwellness.vn/
insert into public.shop_sources (shop_id, review) select 'golden-lotus-spa', 'todo' where exists (select 1 from public.shops where id = 'golden-lotus-spa') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'golden-lotus-spa')) where shop_id = 'golden-lotus-spa' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 60, "sec": {"en": "VIP", "ko": "스파", "vi": "VIP"}, "name": {"en": "VIP Golden Lotus", "ko": "VIP 골든 로터스 마사지", "vi": "VIP Golden Lotus"}, "price": 770000, "desc": {"en": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks", "ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "vi": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}}, {"min": 90, "sec": {"en": "VIP", "ko": "스파", "vi": "VIP"}, "name": {"en": "VIP Golden Lotus", "ko": "VIP 골든 로터스 마사지", "vi": "VIP Golden Lotus"}, "price": 880000, "desc": {"en": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks", "ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "vi": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}}, {"min": 120, "sec": {"en": "VIP", "ko": "스파", "vi": "VIP"}, "name": {"en": "VIP Golden Lotus", "ko": "VIP 골든 로터스 마사지", "vi": "VIP Golden Lotus"}, "price": 990000, "desc": {"en": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks", "ko": "VIP 개인실 · 프랑스 아로마 오일 · 발 소금 스크럽 · 얼굴 팩 · 샤워 · 과일 · 음료", "vi": "VIP private room, French aroma oil, foot salt scrub, face mask, shower, fruit and drinks"}}, {"min": 60, "name": {"en": "Sauna + foot massage", "ko": "사우나 + 발 마사지", "vi": "Xông hơi + massage chân"}, "price": 0, "sec": {"en": "Other (ask for price)", "ko": "그 밖의 메뉴 (가격 문의)", "vi": "Other (ask for price)"}}, {"min": 60, "name": {"en": "Full-body massage", "ko": "전신 마사지", "vi": "Massage toàn thân"}, "price": 0, "sec": {"en": "Other (ask for price)", "ko": "그 밖의 메뉴 (가격 문의)", "vi": "Other (ask for price)"}}, {"min": 60, "name": {"en": "Oil massage", "ko": "오일 마사지", "vi": "Massage dầu"}, "price": 0, "sec": {"en": "Other (ask for price)", "ko": "그 밖의 메뉴 (가격 문의)", "vi": "Other (ask for price)"}}, {"min": 60, "name": {"en": "Facial massage", "ko": "페이셜 마사지", "vi": "Massage mặt"}, "price": 0, "sec": {"en": "Other (ask for price)", "ko": "그 밖의 메뉴 (가격 문의)", "vi": "Other (ask for price)"}}]$m$::jsonb) where id = 'golden-lotus-spa';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://saigonwellness.vn/ · 2026-11-28 홈페이지 가격') where shop_id = 'golden-lotus-spa';

-- dr-harvard · 17개 · 출처 https://drharvard.vn/vi/gia-noi-khoa-tham-my/
insert into public.shop_sources (shop_id, review) select 'dr-harvard', 'todo' where exists (select 1 from public.shops where id = 'dr-harvard') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'dr-harvard')) where shop_id = 'dr-harvard' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · forehead lines", "ko": "보톡스 · 이마 주름", "vi": "Botox – nếp nhăn trán"}, "price": 6000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · frown lines", "ko": "보톡스 · 미간 주름", "vi": "Botox – nếp nhăn cau mày"}, "price": 3000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · crow's feet", "ko": "보톡스 · 눈가 주름", "vi": "Botox – nếp nhăn đuôi mắt"}, "price": 2000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · mouth corner lift", "ko": "보톡스 · 입꼬리", "vi": "Botox – nâng góc miệng"}, "price": 3000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · pebbled chin", "ko": "보톡스 · 턱 오돌토돌", "vi": "Botox – cằm hạt sỏi"}, "price": 4000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Botox", "ko": "시술 > 보톡스", "vi": "Botox"}, "name": {"en": "Botox · jaw slimming", "ko": "보톡스 · 사각턱", "vi": "Botox – thon gọn cơ hàm"}, "price": 7000000, "desc": {"en": "Botox injection, priced by area", "ko": "보톡스 주사 시술 (부위별 가격)", "vi": "Botox injection, priced by area"}}, {"min": 0, "sec": {"en": "Filler", "ko": "시술 > 필러", "vi": "Filler"}, "name": {"en": "Korean filler (1 ml)", "ko": "필러 한국산 (1ml)", "vi": "Filler Hàn Quốc (1ml)"}, "price": 5000000, "desc": {"en": "Filler per 1 ml by origin", "ko": "필러 1ml 가격 · 원산지별", "vi": "Filler per 1 ml by origin"}}, {"min": 0, "sec": {"en": "Filler", "ko": "시술 > 필러", "vi": "Filler"}, "name": {"en": "Swiss filler (1 ml)", "ko": "필러 스위스산 (1ml)", "vi": "Filler Thụy Sĩ (1ml)"}, "price": 8000000, "desc": {"en": "Filler per 1 ml by origin", "ko": "필러 1ml 가격 · 원산지별", "vi": "Filler per 1 ml by origin"}}, {"min": 0, "sec": {"en": "Filler", "ko": "시술 > 필러", "vi": "Filler"}, "name": {"en": "US filler (1 ml)", "ko": "필러 미국산 (1ml)", "vi": "Filler Mỹ (1ml)"}, "price": 10000000, "desc": {"en": "Filler per 1 ml by origin", "ko": "필러 1ml 가격 · 원산지별", "vi": "Filler per 1 ml by origin"}}, {"min": 0, "sec": {"en": "Thread lift", "ko": "시술 > 실리프팅", "vi": "Thread lift"}, "name": {"en": "Thread nose lift", "ko": "실 코 높이기", "vi": "Nâng mũi bằng chỉ"}, "price": 15000000, "desc": {"en": "Thread lift procedure", "ko": "실로 당겨 올리는 시술", "vi": "Thread lift procedure"}}, {"min": 0, "sec": {"en": "Thread lift", "ko": "시술 > 실리프팅", "vi": "Thread lift"}, "name": {"en": "Thread forehead lift", "ko": "실 이마 리프팅", "vi": "Căng da trán bằng chỉ"}, "price": 25000000, "desc": {"en": "Thread lift procedure", "ko": "실로 당겨 올리는 시술", "vi": "Thread lift procedure"}}, {"min": 0, "sec": {"en": "Thread lift", "ko": "시술 > 실리프팅", "vi": "Thread lift"}, "name": {"en": "Thread face lift", "ko": "실 얼굴 리프팅", "vi": "Căng da mặt bằng chỉ"}, "price": 30000000, "desc": {"en": "From ₫30,000,000 up to ₫50,000,000 depending on the case", "ko": "₫30,000,000부터 · 상태에 따라 최대 ₫50,000,000", "vi": "From ₫30,000,000 up to ₫50,000,000 depending on the case"}}, {"min": 30, "name": {"en": "Consultation", "ko": "상담", "vi": "Tư vấn"}, "price": 0, "sec": {"en": "Surgery · consultation (ask for price)", "ko": "수술 · 상담 (가격 문의)", "vi": "Surgery · consultation (ask for price)"}}, {"min": 0, "name": {"en": "Eyelid surgery", "ko": "눈 성형", "vi": "Phẫu thuật mắt"}, "price": 0, "sec": {"en": "Surgery · consultation (ask for price)", "ko": "수술 · 상담 (가격 문의)", "vi": "Surgery · consultation (ask for price)"}}, {"min": 0, "name": {"en": "Rhinoplasty", "ko": "코 성형", "vi": "Nâng mũi"}, "price": 0, "sec": {"en": "Surgery · consultation (ask for price)", "ko": "수술 · 상담 (가격 문의)", "vi": "Surgery · consultation (ask for price)"}}, {"min": 0, "name": {"en": "Facelift", "ko": "안면거상", "vi": "Căng da mặt"}, "price": 0, "sec": {"en": "Surgery · consultation (ask for price)", "ko": "수술 · 상담 (가격 문의)", "vi": "Surgery · consultation (ask for price)"}}, {"min": 0, "name": {"en": "Liposuction", "ko": "지방흡입", "vi": "Hút mỡ"}, "price": 0, "sec": {"en": "Surgery · consultation (ask for price)", "ko": "수술 · 상담 (가격 문의)", "vi": "Surgery · consultation (ask for price)"}}]$m$::jsonb) where id = 'dr-harvard';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://drharvard.vn/vi/gia-noi-khoa-tham-my/ · 2026-11-28 홈페이지 가격') where shop_id = 'dr-harvard';

-- la-belle-spa · 124개 · 출처 https://hanoilabelleviespa.vn/our-menu/
insert into public.shop_sources (shop_id, review) select 'la-belle-spa', 'todo' where exists (select 1 from public.shops where id = 'la-belle-spa') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'la-belle-spa')) where shop_id = 'la-belle-spa' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Unique Treatment", "ko": "라벨비 유니크 (스톤 + 대나무)", "vi": "La Belle Vie Unique Treatment"}, "price": 1390000, "desc": {"en": "Stones and bamboo · 90': juice + herbal steam, 120': free meal", "ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "vi": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Unique Treatment", "ko": "라벨비 유니크 (스톤 + 대나무)", "vi": "La Belle Vie Unique Treatment"}, "price": 1690000, "desc": {"en": "Stones and bamboo · 90': juice + herbal steam, 120': free meal", "ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "vi": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Unique Treatment", "ko": "라벨비 유니크 (스톤 + 대나무)", "vi": "La Belle Vie Unique Treatment"}, "price": 1990000, "desc": {"en": "Stones and bamboo · 90': juice + herbal steam, 120': free meal", "ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "vi": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Unique Treatment", "ko": "라벨비 유니크 (스톤 + 대나무)", "vi": "La Belle Vie Unique Treatment"}, "price": 2590000, "desc": {"en": "Stones and bamboo · 90': juice + herbal steam, 120': free meal", "ko": "스톤 + 대나무 마사지 · 90분 생과일주스 · 허브스팀, 120분 식사 무료", "vi": "Stones and bamboo · 90': juice + herbal steam, 120': free meal"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Gorgeous Treatment", "ko": "라벨비 고저스 트리트먼트", "vi": "La Belle Vie Gorgeous Treatment"}, "price": 1590000, "desc": {"en": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial", "ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "vi": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Gorgeous Treatment", "ko": "라벨비 고저스 트리트먼트", "vi": "La Belle Vie Gorgeous Treatment"}, "price": 1990000, "desc": {"en": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial", "ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "vi": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Gorgeous Treatment", "ko": "라벨비 고저스 트리트먼트", "vi": "La Belle Vie Gorgeous Treatment"}, "price": 2490000, "desc": {"en": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial", "ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "vi": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Gorgeous Treatment", "ko": "라벨비 고저스 트리트먼트", "vi": "La Belle Vie Gorgeous Treatment"}, "price": 2890000, "desc": {"en": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial", "ko": "스톤 · 대나무 · 허브 · 90분 주스 · 스팀, 120분 식사 + 얼굴 20분 무료", "vi": "Stones, bamboo, herbs · 90': juice + steam, 120': meal + 20' facial"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Bamboo & Hot Stone Therapy", "ko": "유도 대나무 · 핫스톤 테라피", "vi": "Judo Bamboo & Hot Stone Therapy"}, "price": 1990000, "desc": {"en": "Oil-free judo therapy with bamboo and hot stones", "ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "vi": "Oil-free judo therapy with bamboo and hot stones"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Bamboo & Hot Stone Therapy", "ko": "유도 대나무 · 핫스톤 테라피", "vi": "Judo Bamboo & Hot Stone Therapy"}, "price": 2590000, "desc": {"en": "Oil-free judo therapy with bamboo and hot stones", "ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "vi": "Oil-free judo therapy with bamboo and hot stones"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Bamboo & Hot Stone Therapy", "ko": "유도 대나무 · 핫스톤 테라피", "vi": "Judo Bamboo & Hot Stone Therapy"}, "price": 3390000, "desc": {"en": "Oil-free judo therapy with bamboo and hot stones", "ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "vi": "Oil-free judo therapy with bamboo and hot stones"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Bamboo & Hot Stone Therapy", "ko": "유도 대나무 · 핫스톤 테라피", "vi": "Judo Bamboo & Hot Stone Therapy"}, "price": 3990000, "desc": {"en": "Oil-free judo therapy with bamboo and hot stones", "ko": "오일 없는 유도식 테라피 + 대나무 · 핫스톤", "vi": "Oil-free judo therapy with bamboo and hot stones"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Vietnamese Traditional massage", "ko": "럭셔리 베트남 전통 마사지", "vi": "Luxury Vietnamese Traditional massage"}, "price": 1490000, "desc": {"en": "Vietnamese traditional, deep tissue and stretching", "ko": "베트남 전통 + 딥티슈 + 스트레칭", "vi": "Vietnamese traditional, deep tissue and stretching"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Vietnamese Traditional massage", "ko": "럭셔리 베트남 전통 마사지", "vi": "Luxury Vietnamese Traditional massage"}, "price": 1790000, "desc": {"en": "Vietnamese traditional, deep tissue and stretching", "ko": "베트남 전통 + 딥티슈 + 스트레칭", "vi": "Vietnamese traditional, deep tissue and stretching"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Vietnamese Traditional massage", "ko": "럭셔리 베트남 전통 마사지", "vi": "Luxury Vietnamese Traditional massage"}, "price": 2190000, "desc": {"en": "Vietnamese traditional, deep tissue and stretching", "ko": "베트남 전통 + 딥티슈 + 스트레칭", "vi": "Vietnamese traditional, deep tissue and stretching"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Vietnamese Traditional massage", "ko": "럭셔리 베트남 전통 마사지", "vi": "Luxury Vietnamese Traditional massage"}, "price": 2690000, "desc": {"en": "Vietnamese traditional, deep tissue and stretching", "ko": "베트남 전통 + 딥티슈 + 스트레칭", "vi": "Vietnamese traditional, deep tissue and stretching"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Four Hands massage", "ko": "럭셔리 포핸즈", "vi": "Luxury Four Hands massage"}, "price": 2190000, "desc": {"en": "Two therapists at once", "ko": "관리사 2명이 동시에", "vi": "Two therapists at once"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Four Hands massage", "ko": "럭셔리 포핸즈", "vi": "Luxury Four Hands massage"}, "price": 2790000, "desc": {"en": "Two therapists at once", "ko": "관리사 2명이 동시에", "vi": "Two therapists at once"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Four Hands massage", "ko": "럭셔리 포핸즈", "vi": "Luxury Four Hands massage"}, "price": 3590000, "desc": {"en": "Two therapists at once", "ko": "관리사 2명이 동시에", "vi": "Two therapists at once"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Luxury Four Hands massage", "ko": "럭셔리 포핸즈", "vi": "Luxury Four Hands massage"}, "price": 4290000, "desc": {"en": "Two therapists at once", "ko": "관리사 2명이 동시에", "vi": "Two therapists at once"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Gorgeous Four Hands Massage", "ko": "고저스 포핸즈", "vi": "Gorgeous Four Hands Massage"}, "price": 2490000, "desc": {"en": "Two therapists with bamboo and hot stones", "ko": "관리사 2명 · 대나무 + 핫스톤", "vi": "Two therapists with bamboo and hot stones"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Gorgeous Four Hands Massage", "ko": "고저스 포핸즈", "vi": "Gorgeous Four Hands Massage"}, "price": 3090000, "desc": {"en": "Two therapists with bamboo and hot stones", "ko": "관리사 2명 · 대나무 + 핫스톤", "vi": "Two therapists with bamboo and hot stones"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Gorgeous Four Hands Massage", "ko": "고저스 포핸즈", "vi": "Gorgeous Four Hands Massage"}, "price": 3790000, "desc": {"en": "Two therapists with bamboo and hot stones", "ko": "관리사 2명 · 대나무 + 핫스톤", "vi": "Two therapists with bamboo and hot stones"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Gorgeous Four Hands Massage", "ko": "고저스 포핸즈", "vi": "Gorgeous Four Hands Massage"}, "price": 4690000, "desc": {"en": "Two therapists with bamboo and hot stones", "ko": "관리사 2명 · 대나무 + 핫스톤", "vi": "Two therapists with bamboo and hot stones"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Four Hands Massage", "ko": "라벨비 포핸즈", "vi": "La Belle Vie Four Hands Massage"}, "price": 2990000, "desc": {"en": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer", "ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "vi": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Four Hands Massage", "ko": "라벨비 포핸즈", "vi": "La Belle Vie Four Hands Massage"}, "price": 3590000, "desc": {"en": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer", "ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "vi": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Four Hands Massage", "ko": "라벨비 포핸즈", "vi": "La Belle Vie Four Hands Massage"}, "price": 4090000, "desc": {"en": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer", "ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "vi": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Four Hands Massage", "ko": "라벨비 포핸즈", "vi": "La Belle Vie Four Hands Massage"}, "price": 4990000, "desc": {"en": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer", "ko": "관리사 2명 · 대나무 · 핫스톤 · 허브 · 120분이면 공항 편도 무료", "vi": "Two therapists, bamboo, stones, herbs · 120': free one-way airport transfer"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Imperial Balance Therapy", "ko": "임페리얼 밸런스 테라피", "vi": "Imperial Balance Therapy"}, "price": 1590000, "desc": {"en": "Judo therapy with Thai stretching", "ko": "유도식 테라피 + 타이 스트레칭", "vi": "Judo therapy with Thai stretching"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Imperial Balance Therapy", "ko": "임페리얼 밸런스 테라피", "vi": "Imperial Balance Therapy"}, "price": 1990000, "desc": {"en": "Judo therapy with Thai stretching", "ko": "유도식 테라피 + 타이 스트레칭", "vi": "Judo therapy with Thai stretching"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Imperial Balance Therapy", "ko": "임페리얼 밸런스 테라피", "vi": "Imperial Balance Therapy"}, "price": 2590000, "desc": {"en": "Judo therapy with Thai stretching", "ko": "유도식 테라피 + 타이 스트레칭", "vi": "Judo therapy with Thai stretching"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Imperial Balance Therapy", "ko": "임페리얼 밸런스 테라피", "vi": "Imperial Balance Therapy"}, "price": 3190000, "desc": {"en": "Judo therapy with Thai stretching", "ko": "유도식 테라피 + 타이 스트레칭", "vi": "Judo therapy with Thai stretching"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Elite Recovery Therapy", "ko": "엘리트 리커버리 테라피", "vi": "Elite Recovery Therapy"}, "price": 2090000, "desc": {"en": "Judo therapy with warm herbal balm · 120': airport transfer", "ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "vi": "Judo therapy with warm herbal balm · 120': airport transfer"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Elite Recovery Therapy", "ko": "엘리트 리커버리 테라피", "vi": "Elite Recovery Therapy"}, "price": 2690000, "desc": {"en": "Judo therapy with warm herbal balm · 120': airport transfer", "ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "vi": "Judo therapy with warm herbal balm · 120': airport transfer"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Elite Recovery Therapy", "ko": "엘리트 리커버리 테라피", "vi": "Elite Recovery Therapy"}, "price": 3490000, "desc": {"en": "Judo therapy with warm herbal balm · 120': airport transfer", "ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "vi": "Judo therapy with warm herbal balm · 120': airport transfer"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Elite Recovery Therapy", "ko": "엘리트 리커버리 테라피", "vi": "Elite Recovery Therapy"}, "price": 4090000, "desc": {"en": "Judo therapy with warm herbal balm · 120': airport transfer", "ko": "유도식 테라피 + 따뜻한 허브 밤 · 120분이면 공항 편도 무료", "vi": "Judo therapy with warm herbal balm · 120': airport transfer"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Hattori Takuma Therapy", "ko": "유도 핫토리 타쿠마 테라피", "vi": "Judo Hattori Takuma Therapy"}, "price": 1390000, "desc": {"en": "Focus on glutes, spine, shoulder blades and groin", "ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "vi": "Focus on glutes, spine, shoulder blades and groin"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Hattori Takuma Therapy", "ko": "유도 핫토리 타쿠마 테라피", "vi": "Judo Hattori Takuma Therapy"}, "price": 1690000, "desc": {"en": "Focus on glutes, spine, shoulder blades and groin", "ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "vi": "Focus on glutes, spine, shoulder blades and groin"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Hattori Takuma Therapy", "ko": "유도 핫토리 타쿠마 테라피", "vi": "Judo Hattori Takuma Therapy"}, "price": 2190000, "desc": {"en": "Focus on glutes, spine, shoulder blades and groin", "ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "vi": "Focus on glutes, spine, shoulder blades and groin"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Judo Hattori Takuma Therapy", "ko": "유도 핫토리 타쿠마 테라피", "vi": "Judo Hattori Takuma Therapy"}, "price": 2690000, "desc": {"en": "Focus on glutes, spine, shoulder blades and groin", "ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 집중", "vi": "Focus on glutes, spine, shoulder blades and groin"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Bioelectric Massage", "ko": "바이오일렉트릭 마사지", "vi": "Bioelectric Massage"}, "price": 1990000, "desc": {"en": "Bioelectric method with oriental medicine techniques", "ko": "생체 전기 + 동양 의학 기법", "vi": "Bioelectric method with oriental medicine techniques"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Bioelectric Massage", "ko": "바이오일렉트릭 마사지", "vi": "Bioelectric Massage"}, "price": 2490000, "desc": {"en": "Bioelectric method with oriental medicine techniques", "ko": "생체 전기 + 동양 의학 기법", "vi": "Bioelectric method with oriental medicine techniques"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Bioelectric Massage", "ko": "바이오일렉트릭 마사지", "vi": "Bioelectric Massage"}, "price": 2990000, "desc": {"en": "Bioelectric method with oriental medicine techniques", "ko": "생체 전기 + 동양 의학 기법", "vi": "Bioelectric method with oriental medicine techniques"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Bioelectric Massage", "ko": "바이오일렉트릭 마사지", "vi": "Bioelectric Massage"}, "price": 3990000, "desc": {"en": "Bioelectric method with oriental medicine techniques", "ko": "생체 전기 + 동양 의학 기법", "vi": "Bioelectric method with oriental medicine techniques"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Signature Bamboo massage", "ko": "라벨비 시그니처 대나무 마사지", "vi": "La Belle Vie Signature Bamboo massage"}, "price": 1390000, "desc": {"en": "Warm bamboo with deep tissue", "ko": "데운 대나무 + 딥티슈", "vi": "Warm bamboo with deep tissue"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Signature Bamboo massage", "ko": "라벨비 시그니처 대나무 마사지", "vi": "La Belle Vie Signature Bamboo massage"}, "price": 1690000, "desc": {"en": "Warm bamboo with deep tissue", "ko": "데운 대나무 + 딥티슈", "vi": "Warm bamboo with deep tissue"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Signature Bamboo massage", "ko": "라벨비 시그니처 대나무 마사지", "vi": "La Belle Vie Signature Bamboo massage"}, "price": 1990000, "desc": {"en": "Warm bamboo with deep tissue", "ko": "데운 대나무 + 딥티슈", "vi": "Warm bamboo with deep tissue"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "La Belle Vie Signature Bamboo massage", "ko": "라벨비 시그니처 대나무 마사지", "vi": "La Belle Vie Signature Bamboo massage"}, "price": 2390000, "desc": {"en": "Warm bamboo with deep tissue", "ko": "데운 대나무 + 딥티슈", "vi": "Warm bamboo with deep tissue"}}, {"min": 60, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Signature massage", "ko": "시그니처 마사지", "vi": "Signature massage"}, "price": 1190000, "desc": {"en": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage", "ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "vi": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Signature massage", "ko": "시그니처 마사지", "vi": "Signature massage"}, "price": 1390000, "desc": {"en": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage", "ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "vi": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Signature massage", "ko": "시그니처 마사지", "vi": "Signature massage"}, "price": 1690000, "desc": {"en": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage", "ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "vi": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}}, {"min": 120, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Signature massage", "ko": "시그니처 마사지", "vi": "Signature massage"}, "price": 1990000, "desc": {"en": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage", "ko": "허브 족욕 + 오일 마사지 + 타이 허브볼 + 베트남 헤드 마사지", "vi": "Herbal foot ritual, oil massage, Thai herbal compress, Vietnamese head massage"}}, {"min": 75, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Royal Matrix Massage", "ko": "로열 매트릭스 마사지", "vi": "Royal Matrix Massage"}, "price": 7290000, "desc": {"en": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer", "ko": "관리사 4명 · 허브 찜질 · 대나무 · 핫스톤 · 식사 포함 · 90분이면 공항 편도 무료", "vi": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer"}}, {"min": 90, "sec": {"en": "Signature Treatment", "ko": "스파 > 시그니처", "vi": "Signature Treatment"}, "name": {"en": "Royal Matrix Massage", "ko": "로열 매트릭스 마사지", "vi": "Royal Matrix Massage"}, "price": 10190000, "desc": {"en": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer", "ko": "관리사 4명 · 허브 찜질 · 대나무 · 핫스톤 · 식사 포함 · 90분이면 공항 편도 무료", "vi": "Four therapists, herbal compress, bamboo, stones · meal included · 90': airport transfer"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Hot Stone Therapy", "ko": "핫스톤 마사지", "vi": "Hot Stone Therapy"}, "price": 990000, "desc": {"en": "Heated stones · 90': smoothie, 120': free meal", "ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "vi": "Heated stones · 90': smoothie, 120': free meal"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Hot Stone Therapy", "ko": "핫스톤 마사지", "vi": "Hot Stone Therapy"}, "price": 1190000, "desc": {"en": "Heated stones · 90': smoothie, 120': free meal", "ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "vi": "Heated stones · 90': smoothie, 120': free meal"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Hot Stone Therapy", "ko": "핫스톤 마사지", "vi": "Hot Stone Therapy"}, "price": 1390000, "desc": {"en": "Heated stones · 90': smoothie, 120': free meal", "ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "vi": "Heated stones · 90': smoothie, 120': free meal"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Hot Stone Therapy", "ko": "핫스톤 마사지", "vi": "Hot Stone Therapy"}, "price": 1790000, "desc": {"en": "Heated stones · 90': smoothie, 120': free meal", "ko": "데운 돌로 근육을 풀어요 · 90분 스무디 · 120분 식사 무료", "vi": "Heated stones · 90': smoothie, 120': free meal"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Asian Blend massage", "ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "vi": "Asian Blend massage"}, "price": 890000, "desc": {"en": "Thai, Vietnamese and shiatsu blend with stretching", "ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "vi": "Thai, Vietnamese and shiatsu blend with stretching"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Asian Blend massage", "ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "vi": "Asian Blend massage"}, "price": 1090000, "desc": {"en": "Thai, Vietnamese and shiatsu blend with stretching", "ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "vi": "Thai, Vietnamese and shiatsu blend with stretching"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Asian Blend massage", "ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "vi": "Asian Blend massage"}, "price": 1390000, "desc": {"en": "Thai, Vietnamese and shiatsu blend with stretching", "ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "vi": "Thai, Vietnamese and shiatsu blend with stretching"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Asian Blend massage", "ko": "아시안 블렌드 (타이 · 베트남 · 시아추)", "vi": "Asian Blend massage"}, "price": 1790000, "desc": {"en": "Thai, Vietnamese and shiatsu blend with stretching", "ko": "타이 · 베트남 · 시아추를 섞은 마사지 · 엄지 · 팔꿈치 · 스트레칭", "vi": "Thai, Vietnamese and shiatsu blend with stretching"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese massage"}, "price": 790000, "desc": {"en": "Vietnamese pressure-point massage with aroma oil", "ko": "베트남 전통 지압 + 아로마 오일", "vi": "Vietnamese pressure-point massage with aroma oil"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese massage"}, "price": 990000, "desc": {"en": "Vietnamese pressure-point massage with aroma oil", "ko": "베트남 전통 지압 + 아로마 오일", "vi": "Vietnamese pressure-point massage with aroma oil"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese massage"}, "price": 1290000, "desc": {"en": "Vietnamese pressure-point massage with aroma oil", "ko": "베트남 전통 지압 + 아로마 오일", "vi": "Vietnamese pressure-point massage with aroma oil"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese massage"}, "price": 1690000, "desc": {"en": "Vietnamese pressure-point massage with aroma oil", "ko": "베트남 전통 지압 + 아로마 오일", "vi": "Vietnamese pressure-point massage with aroma oil"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Thai massage", "ko": "타이 마사지", "vi": "Traditional Thai massage"}, "price": 990000, "desc": {"en": "Thai pressure and stretching", "ko": "타이 지압 + 스트레칭", "vi": "Thai pressure and stretching"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Thai massage", "ko": "타이 마사지", "vi": "Traditional Thai massage"}, "price": 1190000, "desc": {"en": "Thai pressure and stretching", "ko": "타이 지압 + 스트레칭", "vi": "Thai pressure and stretching"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Thai massage", "ko": "타이 마사지", "vi": "Traditional Thai massage"}, "price": 1490000, "desc": {"en": "Thai pressure and stretching", "ko": "타이 지압 + 스트레칭", "vi": "Thai pressure and stretching"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Thai massage", "ko": "타이 마사지", "vi": "Traditional Thai massage"}, "price": 1990000, "desc": {"en": "Thai pressure and stretching", "ko": "타이 지압 + 스트레칭", "vi": "Thai pressure and stretching"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aromatherapy", "ko": "아로마 마사지", "vi": "Aromatherapy"}, "price": 690000, "desc": {"en": "Choose one of four blended oils · light to medium pressure", "ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "vi": "Choose one of four blended oils · light to medium pressure"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aromatherapy", "ko": "아로마 마사지", "vi": "Aromatherapy"}, "price": 890000, "desc": {"en": "Choose one of four blended oils · light to medium pressure", "ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "vi": "Choose one of four blended oils · light to medium pressure"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aromatherapy", "ko": "아로마 마사지", "vi": "Aromatherapy"}, "price": 1190000, "desc": {"en": "Choose one of four blended oils · light to medium pressure", "ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "vi": "Choose one of four blended oils · light to medium pressure"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aromatherapy", "ko": "아로마 마사지", "vi": "Aromatherapy"}, "price": 1590000, "desc": {"en": "Choose one of four blended oils · light to medium pressure", "ko": "4가지 블렌딩 오일 중 골라요 · 약~중간 압", "vi": "Choose one of four blended oils · light to medium pressure"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "The charm of pregnant Treatment", "ko": "임산부 마사지", "vi": "The charm of pregnant Treatment"}, "price": 1290000, "desc": {"en": "Prenatal with natural oils and warm stones", "ko": "임산부용 · 천연 오일 + 따뜻한 돌", "vi": "Prenatal with natural oils and warm stones"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "The charm of pregnant Treatment", "ko": "임산부 마사지", "vi": "The charm of pregnant Treatment"}, "price": 1590000, "desc": {"en": "Prenatal with natural oils and warm stones", "ko": "임산부용 · 천연 오일 + 따뜻한 돌", "vi": "Prenatal with natural oils and warm stones"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "The charm of pregnant Treatment", "ko": "임산부 마사지", "vi": "The charm of pregnant Treatment"}, "price": 1990000, "desc": {"en": "Prenatal with natural oils and warm stones", "ko": "임산부용 · 천연 오일 + 따뜻한 돌", "vi": "Prenatal with natural oils and warm stones"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "The charm of pregnant Treatment", "ko": "임산부 마사지", "vi": "The charm of pregnant Treatment"}, "price": 2590000, "desc": {"en": "Prenatal with natural oils and warm stones", "ko": "임산부용 · 천연 오일 + 따뜻한 돌", "vi": "Prenatal with natural oils and warm stones"}}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Children Care Therapy", "ko": "키즈 마사지", "vi": "Children Care Therapy"}, "price": 690000, "desc": {"en": "Children's massage with herbal essences", "ko": "아이용 허브 오일 마사지", "vi": "Children's massage with herbal essences"}}, {"min": 75, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Children Care Therapy", "ko": "키즈 마사지", "vi": "Children Care Therapy"}, "price": 890000, "desc": {"en": "Children's massage with herbal essences", "ko": "아이용 허브 오일 마사지", "vi": "Children's massage with herbal essences"}}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Children Care Therapy", "ko": "키즈 마사지", "vi": "Children Care Therapy"}, "price": 1190000, "desc": {"en": "Children's massage with herbal essences", "ko": "아이용 허브 오일 마사지", "vi": "Children's massage with herbal essences"}}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Children Care Therapy", "ko": "키즈 마사지", "vi": "Children Care Therapy"}, "price": 1590000, "desc": {"en": "Children's massage with herbal essences", "ko": "아이용 허브 오일 마사지", "vi": "Children's massage with herbal essences"}}, {"min": 30, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Back - Shoulder - Head Therapy", "ko": "등 · 어깨 · 머리", "vi": "Back - Shoulder - Head Therapy"}, "price": 560000, "desc": {"en": "Thai and deep-tissue work on back, shoulders and neck", "ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "vi": "Thai and deep-tissue work on back, shoulders and neck"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Back - Shoulder - Head Therapy", "ko": "등 · 어깨 · 머리", "vi": "Back - Shoulder - Head Therapy"}, "price": 690000, "desc": {"en": "Thai and deep-tissue work on back, shoulders and neck", "ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "vi": "Thai and deep-tissue work on back, shoulders and neck"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Back - Shoulder - Head Therapy", "ko": "등 · 어깨 · 머리", "vi": "Back - Shoulder - Head Therapy"}, "price": 890000, "desc": {"en": "Thai and deep-tissue work on back, shoulders and neck", "ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "vi": "Thai and deep-tissue work on back, shoulders and neck"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Back - Shoulder - Head Therapy", "ko": "등 · 어깨 · 머리", "vi": "Back - Shoulder - Head Therapy"}, "price": 1090000, "desc": {"en": "Thai and deep-tissue work on back, shoulders and neck", "ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "vi": "Thai and deep-tissue work on back, shoulders and neck"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Back - Shoulder - Head Therapy", "ko": "등 · 어깨 · 머리", "vi": "Back - Shoulder - Head Therapy"}, "price": 1390000, "desc": {"en": "Thai and deep-tissue work on back, shoulders and neck", "ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목", "vi": "Thai and deep-tissue work on back, shoulders and neck"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Stones Back massage", "ko": "스톤 등 마사지", "vi": "Stones Back massage"}, "price": 750000, "desc": {"en": "Heated stones on the back", "ko": "데운 돌로 등 집중", "vi": "Heated stones on the back"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Stones Back massage", "ko": "스톤 등 마사지", "vi": "Stones Back massage"}, "price": 990000, "desc": {"en": "Heated stones on the back", "ko": "데운 돌로 등 집중", "vi": "Heated stones on the back"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Stones Back massage", "ko": "스톤 등 마사지", "vi": "Stones Back massage"}, "price": 1290000, "desc": {"en": "Heated stones on the back", "ko": "데운 돌로 등 집중", "vi": "Heated stones on the back"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Stones Back massage", "ko": "스톤 등 마사지", "vi": "Stones Back massage"}, "price": 1590000, "desc": {"en": "Heated stones on the back", "ko": "데운 돌로 등 집중", "vi": "Heated stones on the back"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bamboo back massage", "ko": "대나무 등 마사지", "vi": "Bamboo back massage"}, "price": 890000, "desc": {"en": "Bamboo and herbal compress on the back plus Vietnamese head massage", "ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "vi": "Bamboo and herbal compress on the back plus Vietnamese head massage"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bamboo back massage", "ko": "대나무 등 마사지", "vi": "Bamboo back massage"}, "price": 1290000, "desc": {"en": "Bamboo and herbal compress on the back plus Vietnamese head massage", "ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "vi": "Bamboo and herbal compress on the back plus Vietnamese head massage"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bamboo back massage", "ko": "대나무 등 마사지", "vi": "Bamboo back massage"}, "price": 1590000, "desc": {"en": "Bamboo and herbal compress on the back plus Vietnamese head massage", "ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "vi": "Bamboo and herbal compress on the back plus Vietnamese head massage"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bamboo back massage", "ko": "대나무 등 마사지", "vi": "Bamboo back massage"}, "price": 1890000, "desc": {"en": "Bamboo and herbal compress on the back plus Vietnamese head massage", "ko": "대나무 · 허브볼로 등 + 베트남 헤드 마사지", "vi": "Bamboo and herbal compress on the back plus Vietnamese head massage"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Lux Unique Back – Shoulder – Head", "ko": "럭스 유니크 등 · 어깨 · 머리", "vi": "Lux Unique Back – Shoulder – Head"}, "price": 1290000, "desc": {"en": "Stones and bamboo on head, shoulders and back", "ko": "스톤 + 대나무로 머리 · 어깨 · 등", "vi": "Stones and bamboo on head, shoulders and back"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Lux Unique Back – Shoulder – Head", "ko": "럭스 유니크 등 · 어깨 · 머리", "vi": "Lux Unique Back – Shoulder – Head"}, "price": 1690000, "desc": {"en": "Stones and bamboo on head, shoulders and back", "ko": "스톤 + 대나무로 머리 · 어깨 · 등", "vi": "Stones and bamboo on head, shoulders and back"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Lux Unique Back – Shoulder – Head", "ko": "럭스 유니크 등 · 어깨 · 머리", "vi": "Lux Unique Back – Shoulder – Head"}, "price": 1990000, "desc": {"en": "Stones and bamboo on head, shoulders and back", "ko": "스톤 + 대나무로 머리 · 어깨 · 등", "vi": "Stones and bamboo on head, shoulders and back"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Gorgeous Treatment Back – Shoulder – Head", "ko": "고저스 등 · 어깨 · 머리", "vi": "Gorgeous Treatment Back – Shoulder – Head"}, "price": 1490000, "desc": {"en": "Stones, bamboo and herbs on head, shoulders and back", "ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "vi": "Stones, bamboo and herbs on head, shoulders and back"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Gorgeous Treatment Back – Shoulder – Head", "ko": "고저스 등 · 어깨 · 머리", "vi": "Gorgeous Treatment Back – Shoulder – Head"}, "price": 1790000, "desc": {"en": "Stones, bamboo and herbs on head, shoulders and back", "ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "vi": "Stones, bamboo and herbs on head, shoulders and back"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Gorgeous Treatment Back – Shoulder – Head", "ko": "고저스 등 · 어깨 · 머리", "vi": "Gorgeous Treatment Back – Shoulder – Head"}, "price": 2090000, "desc": {"en": "Stones, bamboo and herbs on head, shoulders and back", "ko": "스톤 · 대나무 · 허브로 머리 · 어깨 · 등", "vi": "Stones, bamboo and herbs on head, shoulders and back"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Back Treatment", "ko": "바이오일렉트릭 등 관리", "vi": "Bioelectric Back Treatment"}, "price": 1890000, "desc": {"en": "Bioelectric back treatment", "ko": "생체 전기 방식 등 관리", "vi": "Bioelectric back treatment"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Back Treatment", "ko": "바이오일렉트릭 등 관리", "vi": "Bioelectric Back Treatment"}, "price": 2190000, "desc": {"en": "Bioelectric back treatment", "ko": "생체 전기 방식 등 관리", "vi": "Bioelectric back treatment"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Back Treatment", "ko": "바이오일렉트릭 등 관리", "vi": "Bioelectric Back Treatment"}, "price": 2490000, "desc": {"en": "Bioelectric back treatment", "ko": "생체 전기 방식 등 관리", "vi": "Bioelectric back treatment"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Herbal Back massage", "ko": "바이오일렉트릭 허브 등 마사지", "vi": "Bioelectric Herbal Back massage"}, "price": 1990000, "desc": {"en": "Bioelectric herbal back massage with herbal compress and head massage", "ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "vi": "Bioelectric herbal back massage with herbal compress and head massage"}}, {"min": 60, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Herbal Back massage", "ko": "바이오일렉트릭 허브 등 마사지", "vi": "Bioelectric Herbal Back massage"}, "price": 2290000, "desc": {"en": "Bioelectric herbal back massage with herbal compress and head massage", "ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "vi": "Bioelectric herbal back massage with herbal compress and head massage"}}, {"min": 75, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Herbal Back massage", "ko": "바이오일렉트릭 허브 등 마사지", "vi": "Bioelectric Herbal Back massage"}, "price": 2590000, "desc": {"en": "Bioelectric herbal back massage with herbal compress and head massage", "ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "vi": "Bioelectric herbal back massage with herbal compress and head massage"}}, {"min": 90, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Bioelectric Herbal Back massage", "ko": "바이오일렉트릭 허브 등 마사지", "vi": "Bioelectric Herbal Back massage"}, "price": 3090000, "desc": {"en": "Bioelectric herbal back massage with herbal compress and head massage", "ko": "생체 전기 + 허브볼 등 마사지 + 베트남 헤드 마사지", "vi": "Bioelectric herbal back massage with herbal compress and head massage"}}, {"min": 30, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Vietnamese Head massage", "ko": "베트남 헤드 마사지", "vi": "Vietnamese Head massage"}, "price": 490000, "desc": {"en": "Vietnamese head massage", "ko": "베트남식 머리 마사지", "vi": "Vietnamese head massage"}}, {"min": 45, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Vietnamese Head massage", "ko": "베트남 헤드 마사지", "vi": "Vietnamese Head massage"}, "price": 590000, "desc": {"en": "Vietnamese head massage", "ko": "베트남식 머리 마사지", "vi": "Vietnamese head massage"}}, {"min": 15, "sec": {"en": "Back – Shoulder – Head", "ko": "스파 > 등 · 어깨 · 머리", "vi": "Back – Shoulder – Head"}, "name": {"en": "Herbal Steam", "ko": "허브 스팀", "vi": "Herbal Steam"}, "price": 350000, "desc": {"en": "Herbal steam", "ko": "허브 스팀 사우나", "vi": "Herbal steam"}}, {"min": 45, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Foot Reflexology", "ko": "발 반사 마사지", "vi": "Foot Reflexology"}, "price": 690000, "desc": {"en": "Foot reflexology", "ko": "발 반사구 마사지", "vi": "Foot reflexology"}}, {"min": 60, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Foot Reflexology", "ko": "발 반사 마사지", "vi": "Foot Reflexology"}, "price": 890000, "desc": {"en": "Foot reflexology", "ko": "발 반사구 마사지", "vi": "Foot reflexology"}}, {"min": 75, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Foot Reflexology", "ko": "발 반사 마사지", "vi": "Foot Reflexology"}, "price": 990000, "desc": {"en": "Foot reflexology", "ko": "발 반사구 마사지", "vi": "Foot reflexology"}}, {"min": 45, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Luxury Foot massage", "ko": "럭셔리 발 마사지", "vi": "Luxury Foot massage"}, "price": 890000, "desc": {"en": "Heated stones and bamboo with reflexology", "ko": "데운 돌 · 대나무 + 발 반사 마사지", "vi": "Heated stones and bamboo with reflexology"}}, {"min": 60, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Luxury Foot massage", "ko": "럭셔리 발 마사지", "vi": "Luxury Foot massage"}, "price": 1190000, "desc": {"en": "Heated stones and bamboo with reflexology", "ko": "데운 돌 · 대나무 + 발 반사 마사지", "vi": "Heated stones and bamboo with reflexology"}}, {"min": 75, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Luxury Foot massage", "ko": "럭셔리 발 마사지", "vi": "Luxury Foot massage"}, "price": 1490000, "desc": {"en": "Heated stones and bamboo with reflexology", "ko": "데운 돌 · 대나무 + 발 반사 마사지", "vi": "Heated stones and bamboo with reflexology"}}, {"min": 45, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Bioelectric Foot massage", "ko": "바이오일렉트릭 발 마사지", "vi": "Bioelectric Foot massage"}, "price": 1890000, "desc": {"en": "Bioelectric and bamboo with reflexology", "ko": "생체 전기 · 대나무 + 발 반사 마사지", "vi": "Bioelectric and bamboo with reflexology"}}, {"min": 60, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Bioelectric Foot massage", "ko": "바이오일렉트릭 발 마사지", "vi": "Bioelectric Foot massage"}, "price": 2190000, "desc": {"en": "Bioelectric and bamboo with reflexology", "ko": "생체 전기 · 대나무 + 발 반사 마사지", "vi": "Bioelectric and bamboo with reflexology"}}, {"min": 75, "sec": {"en": "Foot Therapy", "ko": "스파 > 발", "vi": "Foot Therapy"}, "name": {"en": "Bioelectric Foot massage", "ko": "바이오일렉트릭 발 마사지", "vi": "Bioelectric Foot massage"}, "price": 2490000, "desc": {"en": "Bioelectric and bamboo with reflexology", "ko": "생체 전기 · 대나무 + 발 반사 마사지", "vi": "Bioelectric and bamboo with reflexology"}}, {"min": 45, "sec": {"en": "Scrub & Wrap", "ko": "바디 스크럽 · 랩", "vi": "Scrub & Wrap"}, "name": {"en": "Oat Milk Moisturizing Body Scrub", "ko": "오트밀크 보습 스크럽", "vi": "Oat Milk Moisturizing Body Scrub"}, "price": 790000, "desc": {"en": "Honey, herbs and rice milk scrub", "ko": "꿀 · 허브 · 쌀우유로 각질 제거 + 보습", "vi": "Honey, herbs and rice milk scrub"}}, {"min": 45, "sec": {"en": "Scrub & Wrap", "ko": "바디 스크럽 · 랩", "vi": "Scrub & Wrap"}, "name": {"en": "Green Tea Scrub", "ko": "녹차 스크럽", "vi": "Green Tea Scrub"}, "price": 990000, "desc": {"en": "Green tea scrub for brighter skin", "ko": "녹차 스크럽 · 칙칙한 피부 톤 개선", "vi": "Green tea scrub for brighter skin"}}, {"min": 45, "sec": {"en": "Scrub & Wrap", "ko": "바디 스크럽 · 랩", "vi": "Scrub & Wrap"}, "name": {"en": "Dead sea - Salt Scrub", "ko": "사해 소금 스크럽", "vi": "Dead sea - Salt Scrub"}, "price": 890000, "desc": {"en": "Dead Sea salt deep exfoliation with minerals", "ko": "사해 소금으로 깊은 각질 제거 · 미네랄", "vi": "Dead Sea salt deep exfoliation with minerals"}}, {"min": 45, "sec": {"en": "Scrub & Wrap", "ko": "바디 스크럽 · 랩", "vi": "Scrub & Wrap"}, "name": {"en": "Vietnamese Coconut Scrub", "ko": "베트남 코코넛 스크럽", "vi": "Vietnamese Coconut Scrub"}, "price": 790000, "desc": {"en": "Gentle coconut exfoliation", "ko": "코코넛으로 순하게 각질 제거", "vi": "Gentle coconut exfoliation"}}]$m$::jsonb) where id = 'la-belle-spa';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://hanoilabelleviespa.vn/our-menu/ · 2026-11-28 홈페이지 가격') where shop_id = 'la-belle-spa';

-- clover-spa · 34개 · 출처 https://cloverspa.vn/en/price-list.html
insert into public.shop_sources (shop_id, review) select 'clover-spa', 'todo' where exists (select 1 from public.shops where id = 'clover-spa') on conflict (shop_id) do nothing;
update public.shop_sources set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u59', (select coalesce(data->'menu', '[]'::jsonb) from public.shops where id = 'clover-spa')) where shop_id = 'clover-spa' and not (coalesce(crawled, '{}'::jsonb) ? 'menu_before_u59');
update public.shops set data = jsonb_set(data, '{menu}', $m$[{"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Kid Massage", "ko": "키즈 마사지", "vi": "Kid Massage"}, "desc": {"en": "Gentle coconut-oil massage for kids", "ko": "아이 피부에 맞춘 코코넛 오일로 부드럽게", "vi": "Gentle coconut-oil massage for kids"}, "price": 380000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Kid Massage", "ko": "키즈 마사지", "vi": "Kid Massage"}, "desc": {"en": "Gentle coconut-oil massage for kids", "ko": "아이 피부에 맞춘 코코넛 오일로 부드럽게", "vi": "Gentle coconut-oil massage for kids"}, "price": 550000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Swedish Massage", "ko": "스웨디시 마사지", "vi": "Swedish Massage"}, "desc": {"en": "Light, smooth oil massage", "ko": "가볍고 부드럽게 풀어 주는 오일 마사지", "vi": "Light, smooth oil massage"}, "price": 440000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Swedish Massage", "ko": "스웨디시 마사지", "vi": "Swedish Massage"}, "desc": {"en": "Light, smooth oil massage", "ko": "가볍고 부드럽게 풀어 주는 오일 마사지", "vi": "Light, smooth oil massage"}, "price": 630000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "desc": {"en": "Essential-oil massage to unwind", "ko": "에센셜 오일 향으로 긴장을 풀어요", "vi": "Essential-oil massage to unwind"}, "price": 500000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "desc": {"en": "Essential-oil massage to unwind", "ko": "에센셜 오일 향으로 긴장을 풀어요", "vi": "Essential-oil massage to unwind"}, "price": 720000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Deep Massage", "ko": "딥 마사지 (지압)", "vi": "Deep Massage"}, "desc": {"en": "Firm thumb and palm pressure for tight spots", "ko": "엄지 · 손바닥으로 깊게 눌러 뭉친 곳을 풀어요", "vi": "Firm thumb and palm pressure for tight spots"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Deep Massage", "ko": "딥 마사지 (지압)", "vi": "Deep Massage"}, "desc": {"en": "Firm thumb and palm pressure for tight spots", "ko": "엄지 · 손바닥으로 깊게 눌러 뭉친 곳을 풀어요", "vi": "Firm thumb and palm pressure for tight spots"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Herbal Massage", "ko": "허벌 마사지", "vi": "Herbal Massage"}, "desc": {"en": "Massage with warm herbal compresses", "ko": "따뜻한 약초 주머니로 순환을 도와요", "vi": "Massage with warm herbal compresses"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Herbal Massage", "ko": "허벌 마사지", "vi": "Herbal Massage"}, "desc": {"en": "Massage with warm herbal compresses", "ko": "따뜻한 약초 주머니로 순환을 도와요", "vi": "Massage with warm herbal compresses"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Hot-Stone Massage", "ko": "핫스톤 마사지", "vi": "Hot-Stone Massage"}, "desc": {"en": "Heated stones on the back and arms", "ko": "데운 돌을 등 · 팔에 올려 근육을 풀어요", "vi": "Heated stones on the back and arms"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Pregnancy Massage", "ko": "임산부 마사지", "vi": "Pregnancy Massage"}, "desc": {"en": "Care adapted for pregnancy", "ko": "임신 중 몸 상태에 맞춘 마사지", "vi": "Care adapted for pregnancy"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese Massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese Massage"}, "desc": {"en": "Vietnamese acupressure and rolling with lotion", "ko": "로션으로 지압 · 롤링 · 비틀기 · 뭉친 근육 위주", "vi": "Vietnamese acupressure and rolling with lotion"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Traditional Vietnamese Massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese Massage"}, "desc": {"en": "Vietnamese acupressure and rolling with lotion", "ko": "로션으로 지압 · 롤링 · 비틀기 · 뭉친 근육 위주", "vi": "Vietnamese acupressure and rolling with lotion"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Thai Massage", "ko": "타이 마사지", "vi": "Thai Massage"}, "desc": {"en": "Oil-free acupressure with assisted stretches", "ko": "오일 없이 지압 + 요가식 스트레칭", "vi": "Oil-free acupressure with assisted stretches"}, "price": 570000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Bamboo Massage", "ko": "대나무 마사지", "vi": "Bamboo Massage"}, "desc": {"en": "Warm bamboo tube rolled over the body", "ko": "데운 대나무 통을 굴려 풀어 주는 마사지", "vi": "Warm bamboo tube rolled over the body"}, "price": 850000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Cactus Massage", "ko": "선인장 마사지", "vi": "Cactus Massage"}, "desc": {"en": "Local plants and sage, soothing after sun", "ko": "현지 식물 · 세이지 · 햇볕에 탄 피부에 시원해요", "vi": "Local plants and sage, soothing after sun"}, "price": 850000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"en": "Clover Spa Massage", "ko": "클로버 시그니처 마사지", "vi": "Clover Spa Massage"}, "desc": {"en": "House signature with sea snail and herbs, slow deep strokes", "ko": "바다달팽이 · 허브를 쓰는 이곳만의 느리고 깊은 마사지", "vi": "House signature with sea snail and herbs, slow deep strokes"}, "price": 880000}, {"min": 30, "sec": {"en": "Partial Massage", "ko": "스파 > 부분", "vi": "Partial Massage"}, "name": {"en": "Shoulder, Neck & Head", "ko": "어깨 · 목 · 머리", "vi": "Shoulder, Neck & Head"}, "desc": {"en": "Upper-body focus", "ko": "상체 집중", "vi": "Upper-body focus"}, "price": 300000}, {"min": 60, "sec": {"en": "Partial Massage", "ko": "스파 > 부분", "vi": "Partial Massage"}, "name": {"en": "Shoulder, Neck, Head & Back", "ko": "어깨 · 목 · 머리 · 등", "vi": "Shoulder, Neck, Head & Back"}, "desc": {"en": "Upper body and back", "ko": "상체 + 등까지", "vi": "Upper body and back"}, "price": 500000}, {"min": 60, "sec": {"en": "Foot Massage", "ko": "스파 > 발", "vi": "Foot Massage"}, "name": {"en": "Foot Reflexology + Hot Stone", "ko": "발 반사 마사지 + 핫스톤", "vi": "Foot Reflexology + Hot Stone"}, "desc": {"en": "Foot reflex points with hot stones", "ko": "발 반사구 지압 + 핫스톤", "vi": "Foot reflex points with hot stones"}, "price": 450000}, {"min": 60, "sec": {"en": "Foot Massage", "ko": "스파 > 발", "vi": "Foot Massage"}, "name": {"en": "Foot Lover Therapy", "ko": "풋 러버 발 마사지", "vi": "Foot Lover Therapy"}, "desc": {"en": "The house foot therapy", "ko": "이곳 대표 발 마사지", "vi": "The house foot therapy"}, "price": 500000}, {"min": 45, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "name": {"en": "Body Scrub", "ko": "바디 스크럽", "vi": "Body Scrub"}, "desc": {"en": "Natural scrub with milk, brightening", "ko": "천연 재료 · 우유로 각질 제거 + 톤 정리", "vi": "Natural scrub with milk, brightening"}, "price": 395000}, {"min": 45, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "name": {"en": "Body Mask", "ko": "바디 팩", "vi": "Body Mask"}, "desc": {"en": "Natural brightening body mask", "ko": "천연 재료로 하는 전신 미백 팩", "vi": "Natural brightening body mask"}, "price": 395000}, {"min": 60, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "name": {"en": "Body Scrub & Mask (premium herbal)", "ko": "스크럽 + 팩 (허브 로션)", "vi": "Body Scrub & Mask (premium herbal)"}, "desc": {"en": "Gentle scrub plus herbal mask", "ko": "부드러운 각질 제거 + 허브 로션 팩", "vi": "Gentle scrub plus herbal mask"}, "price": 520000}, {"min": 120, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "name": {"en": "Feeling Package", "ko": "필링 패키지", "vi": "Feeling Package"}, "desc": {"en": "Swedish 60' + foot 30' + body scrub 30'", "ko": "스웨디시 60분 + 발 30분 + 바디 스크럽 30분", "vi": "Swedish 60' + foot 30' + body scrub 30'"}, "price": 995000}, {"min": 120, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "name": {"en": "Experience Package", "ko": "익스피리언스 패키지", "vi": "Experience Package"}, "desc": {"en": "Any 60' massage + body scrub & mask", "ko": "60분 마사지 하나 고르기 + 바디 스크럽 · 팩", "vi": "Any 60' massage + body scrub & mask"}, "price": 1010000}, {"min": 150, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "name": {"en": "Refreshment Package", "ko": "리프레시 패키지", "vi": "Refreshment Package"}, "desc": {"en": "60' massage + brightening facial + body scrub", "ko": "60분 마사지 + 미백 얼굴 관리 + 바디 스크럽", "vi": "60' massage + brightening facial + body scrub"}, "price": 1310000}, {"min": 180, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "name": {"en": "Natural Package", "ko": "내추럴 패키지", "vi": "Natural Package"}, "desc": {"en": "Hot stone & aroma 90' + natural facial + body scrub", "ko": "핫스톤 · 아로마 90분 + 천연 얼굴 관리 + 바디 스크럽", "vi": "Hot stone & aroma 90' + natural facial + body scrub"}, "price": 1510000}, {"min": 120, "sec": {"en": "Couple Package", "ko": "커플 패키지 (2인)", "vi": "Couple Package"}, "name": {"en": "Sweet Package (2 people)", "ko": "스위트 커플 패키지 (2인)", "vi": "Sweet Package (2 people)"}, "desc": {"en": "Price for two · aroma 60' + facial / deep tissue 60' + body scrub", "ko": "2인 가격 · 아로마 60분 + 미백 얼굴 / 딥티슈 60분 + 바디 스크럽", "vi": "Price for two · aroma 60' + facial / deep tissue 60' + body scrub"}, "price": 1790000}, {"min": 150, "sec": {"en": "Couple Package", "ko": "커플 패키지 (2인)", "vi": "Couple Package"}, "name": {"en": "Romantic Package (2 people)", "ko": "로맨틱 커플 패키지 (2인)", "vi": "Romantic Package (2 people)"}, "desc": {"en": "Price for two · Vietnamese 90' + facial 60' / bamboo 90' + natural facial 60'", "ko": "2인 가격 · 베트남 전통 90분 + 얼굴 60분 / 대나무 90분 + 천연 얼굴 60분", "vi": "Price for two · Vietnamese 90' + facial 60' / bamboo 90' + natural facial 60'"}, "price": 2320000}, {"min": 30, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "name": {"en": "Red Dao Herbal Bath", "ko": "다오족 약초 입욕", "vi": "Red Dao Herbal Bath"}, "desc": {"en": "Soak in Red Dao herbal water", "ko": "다오족 약초를 우린 물에 몸을 담가요", "vi": "Soak in Red Dao herbal water"}, "price": 250000}, {"min": 20, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "name": {"en": "Sauna", "ko": "사우나", "vi": "Sauna"}, "desc": {"en": "Sauna", "ko": "사우나", "vi": "Sauna"}, "price": 150000}, {"min": 30, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "name": {"en": "Hair Washing", "ko": "샴푸", "vi": "Hair Washing"}, "desc": {"en": "Hair wash", "ko": "머리 감기", "vi": "Hair wash"}, "price": 120000}]$m$::jsonb) where id = 'clover-spa';
update public.shop_sources set crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', coalesce((select jsonb_agg(e || '{"sent": true}'::jsonb) from jsonb_array_elements(coalesce(crawled->'menu', '[]'::jsonb)) e), '[]'::jsonb), 'applied_u59', 'https://cloverspa.vn/en/price-list.html · 2026-11-28 홈페이지 가격') where shop_id = 'clover-spa';

-- 되돌리기 (필요할 때만 · 업체 하나씩):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', x.crawled->'menu_before_u59') from public.shop_sources x where x.shop_id = s.id and s.id = '업체id' and x.crawled ? 'menu_before_u59';
-- ============================================================
-- universe60 · 📁 엉클데이 자료실 + 🔗 관리자 바로가기 바
--  · 우리 카톡 QR · 참고 링크 · 메모 · 파일을 모아 두는 곳 (브랜드 자료실과 따로)
--  · 링크에 '바로가기 바에 띄우기'를 켜면, 관리자로 로그인했을 때만 화면 아래에 계속 따라다녀요
--  · 관리자만 읽고 쓸 수 있어요. 파일은 비공개 저장소 'brand' 안 udlib/ 폴더에 넣어요 (universe17 필요)
-- 여러 번 실행해도 괜찮아요.
-- ============================================================
create table if not exists public.ud_library (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'link' check (kind in ('link', 'file', 'note')),
  cat         text not null default 'ref' check (cat in ('kakao', 'sns', 'ref', 'doc', 'etc')),
  title       text not null,
  url         text,
  path        text unique,
  mime        text,
  size        bigint not null default 0,
  note        text,
  icon        text,
  on_bar      boolean not null default false,
  sort        int not null default 0,
  pinned      boolean not null default false,
  created_by  text,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists ud_library_cat_idx on public.ud_library (cat, created_at desc);
alter table public.ud_library enable row level security;
drop policy if exists ud_library_admin on public.ud_library;
create policy ud_library_admin on public.ud_library for all to authenticated using (public.is_admin()) with check (public.is_admin());
revoke all on public.ud_library from anon;
grant select, insert, update, delete on public.ud_library to authenticated;

create or replace function public.ud_library_before() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' then new.created_by := lower(coalesce(auth.jwt() ->> 'email', '')); new.created_at := now();
  else new.created_by := old.created_by; new.created_at := old.created_at; end if;
  new.updated_at := now();
  new.title := left(btrim(coalesce(new.title, '')), 200);
  new.note := nullif(left(btrim(coalesce(new.note, '')), 2000), '');
  new.url := nullif(left(btrim(coalesce(new.url, '')), 2000), '');
  if new.url is not null and new.url !~* '^https?://' then raise exception '링크는 http:// 또는 https:// 로 시작해야 해요'; end if;
  new.icon := nullif(left(btrim(coalesce(new.icon, '')), 8), '');
  return new;
end $$;
drop trigger if exists ud_library_before on public.ud_library;
create trigger ud_library_before before insert or update on public.ud_library for each row execute function public.ud_library_before();

-- 처음 한 번만 넣는 기본 바로가기 (지우거나 고쳐도 돼요)
insert into public.ud_library (kind, cat, title, url, icon, on_bar, sort)
select * from (values
  ('link', 'kakao', '카톡 채널 상담함', 'https://center-pf.kakao.com/_xgkuxeX/chats', '💬', true, 1),
  ('link', 'kakao', '카톡 채널 (손님용 주소)', 'https://pf.kakao.com/_xgkuxeX/chat', '💛', false, 2),
  ('link', 'ref', '엉클데이 사이트', 'https://www.uncleday.com/', '🏠', true, 3),
  ('link', 'sns', '네이버 블로그 (주소 바꿔 주세요)', 'https://blog.naver.com/', '🟢', true, 4)
) v(kind, cat, title, url, icon, on_bar, sort)
where not exists (select 1 from public.ud_library);
-- universe61 · 업체 페이지 📸 사진 모음 — 검수 통과한 사진만 손님 화면에
--  · 현장 직원이 찍은 사진(field) · 사장님이 올린 사진(owner) 중 이미지 검수에서 '통과'한 것만
--  · 홈페이지에서 찾은 후보(site)는 허락을 받기 전이라 나오지 않아요
--  · 사진 주소만 돌려줘요 (메모 · 검수자 · 문제 표시는 안 보여요)
drop function if exists public.shop_photos(text);
create or replace function public.shop_photos(p_shop text)
returns jsonb
language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object('url', x.url, 'main', x.is_main) order by x.is_main desc, x.created_at), '[]'::jsonb)
  from (select coalesce(nullif(m.work_url, ''), m.orig_url) as url, m.is_main, m.created_at
        from public.shop_media m
        where m.shop_id = p_shop and m.verdict = 'pass' and m.source in ('field', 'owner')
          and coalesce(nullif(m.work_url, ''), m.orig_url) ~* '^https://'
        order by m.is_main desc, m.created_at limit 12) x
$$;
revoke all on function public.shop_photos(text) from public;
grant execute on function public.shop_photos(text) to anon, authenticated;

-- ===============================================================
-- universe62: 🔤 이미 넘긴 메뉴에도 '원래 이름(가게 메뉴판 이름)' 채우기
--  · 업체 정보 검수에서 모아 온 메뉴(shop_sources.crawled.menu)의 원문 이름을
--    손님 화면 메뉴(shops.data.menu)의 같은 메뉴(한국어 이름이 같은 것)에 orig 로 붙여요
--  · 손님 화면: 한국어 메뉴 이름 밑에 원래 이름이 작게 나와요 (shop.js mOrig)
--  · 이미 orig 가 있는 메뉴 · 원문이 없는 메뉴는 그대로 · 가격 · 시간 · 이름은 안 바꿔요
--  · 바꾸기 전 메뉴는 shop_sources.crawled.menu_before_u62 에 백업 (되돌리기 SQL 은 맨 아래 주석)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
update public.shop_sources src
   set crawled = src.crawled || jsonb_build_object('menu_before_u62', s.data->'menu')
  from public.shops s
 where s.id = src.shop_id
   and jsonb_typeof(src.crawled->'menu') = 'array'
   and jsonb_typeof(s.data->'menu') = 'array'
   and not (src.crawled ? 'menu_before_u62');

-- 2) 원래 이름 붙이기
with src as (
  select shop_id, crawled->'menu' as cm from public.shop_sources where jsonb_typeof(crawled->'menu') = 'array'
), fixed as (
  select s.id,
         jsonb_agg(
           case
             when nullif(trim(m->>'orig'), '') is not null then m
             else coalesce((
               select m || jsonb_build_object('orig', trim(c->>'name'))
                 from jsonb_array_elements(src.cm) c
                where nullif(trim(c->>'name'), '') is not null
                  and trim(c->>'name') <> trim(coalesce(c->>'name_ko', ''))
                  and lower(regexp_replace(coalesce(nullif(c->>'name_ko', ''), c->>'name'), '\s+', '', 'g'))
                    = lower(regexp_replace(coalesce(m->'name'->>'ko', ''), '\s+', '', 'g'))
                limit 1), m)
           end order by ord) as menu
    from public.shops s
    join src on src.shop_id = s.id
    cross join lateral jsonb_array_elements(s.data->'menu') with ordinality t(m, ord)
   where jsonb_typeof(s.data->'menu') = 'array'
   group by s.id
)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', f.menu)
  from fixed f
 where f.id = s.id
   and f.menu is distinct from s.data->'menu';

-- 3) 확인: 업체별로 원래 이름이 붙은 메뉴 수
select id, jsonb_array_length(data->'menu') as menus,
       (select count(*) from jsonb_array_elements(data->'menu') m where m ? 'orig') as with_orig
  from public.shops
 where jsonb_typeof(data->'menu') = 'array'
   and exists (select 1 from jsonb_array_elements(data->'menu') m where m ? 'orig')
 order by with_orig desc;

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'menu_before_u62')
--   from public.shop_sources src where src.shop_id = s.id and src.crawled ? 'menu_before_u62';

-- ===============================================================
-- universe63: 🏪 빌라 드 스파 (villa-de-spa) 업체 정보 — 가게 안내판 내용 반영 (2026-11-28)
--  · 첫 방문 10% · 재방문 20% 할인 → '문구 이벤트'(자동 계산 없음 · 업체 화면 🎁 할인 안내에 나와요)
--  · 무료 짐 보관 (10:30~22:50) · 다낭 시내 무료 픽업·샌딩 (2인 이상) · 무료 공항 샌딩 (2인 이상) · 무료 샤워
--  · 먼 곳 픽업 · 픽업과 함께 쓰는 공항 샌딩은 소액 추가 요금이 있을 수 있음
--  · 바꾸기 전 값은 shop_sources.crawled.before_u63 에 백업 (되돌리기 SQL 은 맨 아래 주석)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select 'villa-de-spa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'villa-de-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u63',
         jsonb_build_object('tags', s.data->'tags', 'desc', s.data->'desc', 'promos', s.data->'promos'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'villa-de-spa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u63');

-- 2) 태그 · 소개 · 할인 안내
update public.shops
   set data = data
     || jsonb_build_object('tags', '[
          {"ko": "롯데마트 맞은편", "en": "Opposite Lotte Mart", "vi": "Đối diện Lotte Mart"},
          {"ko": "첫 방문 10% · 재방문 20%", "en": "10% first visit · 20% revisit", "vi": "Lần đầu 10% · Quay lại 20%"},
          {"ko": "무료 짐 보관", "en": "Free luggage storage", "vi": "Giữ hành lý miễn phí"},
          {"ko": "무료 샤워", "en": "Free shower", "vi": "Tắm miễn phí"},
          {"ko": "무료 픽업·샌딩 (2인 이상)", "en": "Free pickup & drop (2+ people)", "vi": "Đón & đưa miễn phí (từ 2 người)"},
          {"ko": "무료 공항 샌딩 (2인 이상)", "en": "Free airport drop (2+ people)", "vi": "Đưa ra sân bay miễn phí (từ 2 người)"}
        ]'::jsonb)
     || jsonb_build_object('desc', '{
          "ko": "롯데마트 바로 앞이라 쇼핑 일정 사이에 들르기 좋아요. 처음 오면 10%, 다시 오면 20% 할인해 줘요. 짐은 10:30~22:50 무료로 맡아 주고, 샤워도 무료예요. 2인 이상이면 다낭 시내 픽업·샌딩과 공항 샌딩이 무료예요 (먼 곳이거나 픽업과 공항 샌딩을 함께 쓰면 소액 추가 요금이 있을 수 있어요). 한국어 가능한 직원이 있어요.",
          "en": "Right in front of Lotte Mart, handy between shopping stops. 10% off on your first visit and 20% off when you come back. Free luggage storage (10:30–22:50) and free shower. For 2 or more people, pickup & drop-off within Da Nang and airport drop-off are free (a small extra charge may apply for long distances or when combined with pickup). Korean-speaking staff.",
          "vi": "Nằm ngay trước Lotte Mart, tiện ghé giữa các điểm mua sắm. Giảm 10% lần đầu và 20% khi quay lại. Giữ hành lý miễn phí (10:30–22:50) và tắm miễn phí. Từ 2 người: đón & đưa trong Đà Nẵng và đưa ra sân bay miễn phí (có thể tính thêm một ít nếu đi xa hoặc dùng kèm đón). Có nhân viên nói tiếng Hàn."
        }'::jsonb)
     || jsonb_build_object('promos',
          coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(data->'promos', '[]'::jsonb)) p where p->>'id' not in ('u63-first', 'u63-revisit')), '[]'::jsonb)
          || '[
            {"id": "u63-first", "on": true, "kind": "text", "t": {"ko": "첫 방문 10% 할인 (가게 안내)", "en": "10% off your first visit (shop offer)", "vi": "Giảm 10% lần đầu (ưu đãi của tiệm)"}},
            {"id": "u63-revisit", "on": true, "kind": "text", "t": {"ko": "재방문 20% 할인 (가게 안내)", "en": "20% off when you come back (shop offer)", "vi": "Giảm 20% khi quay lại (ưu đãi của tiệm)"}}
          ]'::jsonb)
 where id = 'villa-de-spa';

-- 3) 확인
select id, data->'tags' as tags, data->'promos' as promos from public.shops where id = 'villa-de-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = s.data || (src.crawled->'before_u63') - 'promos' || jsonb_build_object('promos', coalesce(src.crawled->'before_u63'->'promos', 'null'::jsonb))
--   from public.shop_sources src where src.shop_id = s.id and s.id = 'villa-de-spa' and src.crawled ? 'before_u63';

-- ===============================================================
-- universe64: 🏪 클로버 스파 (clover-spa) — 가게 홈페이지 프로모션 반영 (2026-11-28)
--  출처: cloverspa.vn/kr/-30-.html (상시 프로모션) — 내용만 뽑아 엉클데이 말투로 새로 썼어요
--  · 사전 예약 시 마사지 최대 30% 할인 → '문구 이벤트' (최대 몇 %인지 메뉴마다 달라 자동 계산 없음)
--  · 시술 후 허브 족욕 · 허브 눈 찜질 · 간단한 간식 무료 → 태그 · 소개
--  ※ '11월 골든 위크' (7일 한정 · 4인 요금 5인 · 바우처 증정)는 날짜가 안 나와 있어 넣지 않았어요
--  · 바꾸기 전 값은 shop_sources.crawled.before_u64 에 백업 (되돌리기 SQL 은 맨 아래 주석)
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select 'clover-spa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'clover-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u64',
         jsonb_build_object('tags', s.data->'tags', 'desc', s.data->'desc', 'promos', s.data->'promos'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'clover-spa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u64');

-- 2) 태그 · 소개 · 할인 안내
update public.shops
   set data = data
     || jsonb_build_object('tags', '[
          {"ko": "사전 예약 최대 30% 할인", "en": "Up to 30% off when booked ahead", "vi": "Giảm đến 30% khi đặt trước"},
          {"ko": "개별 룸", "en": "Private rooms", "vi": "Phòng riêng"},
          {"ko": "허브 족욕 · 눈 찜질 · 간식 무료", "en": "Free herbal foot soak, eye compress & snack", "vi": "Miễn phí ngâm chân, chườm mắt thảo dược & đồ ăn nhẹ"},
          {"ko": "한국어 메뉴판", "en": "Korean menu", "vi": "Menu tiếng Hàn"}
        ]'::jsonb)
     || jsonb_build_object('desc', '{
          "ko": "다낭 시내 쩐푸 거리에 있는 스파예요. 미리 예약하면 마사지를 최대 30% 할인해 줘요. 마사지룸이 따로 나뉘어 있고, 시술이 끝나면 생강 · 레몬그라스 · 계피를 넣은 허브 족욕, 허브 눈 찜질, 간단한 간식을 무료로 줘요. 한국어 메뉴판으로 건강 상태와 불편한 부위를 먼저 확인해요. 샤워룸이 있고, 마지막 입장은 밤 9시예요.",
          "en": "A spa on Tran Phu Street downtown. Book ahead for up to 30% off massages. Private massage rooms, and after your treatment a free herbal foot soak (ginger, lemongrass, cinnamon), herbal eye compress and a light snack. A Korean-language menu is used to check your condition first. Shower room available; last entry 9 PM.",
          "vi": "Spa trên đường Trần Phú, trung tâm thành phố. Đặt trước được giảm đến 30% massage. Phòng massage riêng; sau liệu trình được ngâm chân thảo dược (gừng, sả, quế), chườm mắt thảo dược và đồ ăn nhẹ miễn phí. Có menu tiếng Hàn để hỏi tình trạng sức khỏe trước. Có phòng tắm; nhận khách cuối lúc 21:00."
        }'::jsonb)
     || jsonb_build_object('promos',
          coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(data->'promos', '[]'::jsonb)) p where p->>'id' not in ('u64-pre30', 'u64-free')), '[]'::jsonb)
          || '[
            {"id": "u64-pre30", "on": true, "kind": "text", "t": {"ko": "사전 예약 시 마사지 최대 30% 할인 (가게 이벤트 · 메뉴마다 할인율이 달라요)", "en": "Up to 30% off massages when booked ahead (shop offer · rate varies by menu)", "vi": "Giảm đến 30% massage khi đặt trước (ưu đãi của tiệm · tùy dịch vụ)"}},
            {"id": "u64-free", "on": true, "kind": "text", "t": {"ko": "시술 후 허브 족욕 · 허브 눈 찜질 · 간식 무료", "en": "Free herbal foot soak, eye compress & snack after your treatment", "vi": "Miễn phí ngâm chân, chườm mắt thảo dược & đồ ăn nhẹ sau liệu trình"}}
          ]'::jsonb)
 where id = 'clover-spa';

-- 3) 확인
select id, data->'tags' as tags, data->'promos' as promos from public.shops where id = 'clover-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = s.data || ((src.crawled->'before_u64') - 'promos') || jsonb_build_object('promos', coalesce(src.crawled->'before_u64'->'promos', 'null'::jsonb))
--   from public.shop_sources src where src.shop_id = s.id and s.id = 'clover-spa' and src.crawled ? 'before_u64';

-- ===============================================================
-- universe65: 🏪 클로버 스파 (clover-spa) 메뉴 · 가격 다시 맞추기 (2026-11-28)
--  출처: 가게 공식 가격표 (베트남어판 cloverspa.vn/bang-gia-clover-spa.html 이미지 · 영어판 /en/price-list.html)
--       + 서비스 소개 페이지의 '소요 시간' (cloverspa.vn/kr/dich-vu/)
--  메뉴 34개 → 48개
--  · 가격 고침: 베트남 전통 마사지 60분 550,000 → 570,000 · 90분 780,000 → 800,000
--  · 가격표에 있는데 빠졌던 것: 핫스톤 90분 780,000 · 임산부 60분 550,000 · 타이 90분 800,000
--      핫스톤 + 허브 70분 670,000 · 90분 820,000 · 페이셜 4가지 (내추럴 60분 420,000 · 브라이트닝 60분 440,000 · 비타민C 70분 500,000 · 기본 45분 395,000)
--  · 소개 페이지엔 시간이 있는데 가격표엔 가격이 없는 것 → '가격 상담'으로 추가 (가게가 '가격은 핫라인 문의'라고 적어 둠)
--      키즈 120분 · 스웨디시 120분 · 타이 120분 · 클로버 시그니처(달팽이) 60분 · 120분
--  · 바꾸기 전 메뉴는 shop_sources.crawled.menu_before_u65 에 백업 (되돌리기 SQL 은 맨 아래 주석)
--  · 그사이 관리자 화면에서 클로버 메뉴를 고쳤으면(34개가 아니면) 덮어쓰지 않아요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select 'clover-spa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'clover-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('menu_before_u65', s.data->'menu')
  from public.shops s
 where s.id = src.shop_id and s.id = 'clover-spa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'menu_before_u65');

-- 2) 새 메뉴 (지금 메뉴가 34개일 때만)
update public.shops
   set data = jsonb_set(data, '{menu}', $m$[{"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Gentle coconut-oil massage for kids", "ko": "아이 피부에 맞춘 코코넛 오일로 부드럽게", "vi": "Gentle coconut-oil massage for kids"}, "name": {"en": "Kid Massage", "ko": "키즈 마사지", "vi": "Kid Massage"}, "price": 380000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Gentle coconut-oil massage for kids", "ko": "아이 피부에 맞춘 코코넛 오일로 부드럽게", "vi": "Gentle coconut-oil massage for kids"}, "name": {"en": "Kid Massage", "ko": "키즈 마사지", "vi": "Kid Massage"}, "price": 550000}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Gentle coconut-oil massage for kids", "ko": "아이 피부에 맞춘 코코넛 오일로 부드럽게", "vi": "Gentle coconut-oil massage for kids"}, "name": {"en": "Kid Massage", "ko": "키즈 마사지", "vi": "Kid Massage"}, "price": 0}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Light, smooth oil massage", "ko": "가볍고 부드럽게 풀어 주는 오일 마사지", "vi": "Light, smooth oil massage"}, "name": {"en": "Swedish Massage", "ko": "스웨디시 마사지", "vi": "Swedish Massage"}, "price": 440000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Light, smooth oil massage", "ko": "가볍고 부드럽게 풀어 주는 오일 마사지", "vi": "Light, smooth oil massage"}, "name": {"en": "Swedish Massage", "ko": "스웨디시 마사지", "vi": "Swedish Massage"}, "price": 630000}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Light, smooth oil massage", "ko": "가볍고 부드럽게 풀어 주는 오일 마사지", "vi": "Light, smooth oil massage"}, "name": {"en": "Swedish Massage", "ko": "스웨디시 마사지", "vi": "Swedish Massage"}, "price": 0}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Essential-oil massage to unwind", "ko": "에센셜 오일 향으로 긴장을 풀어요", "vi": "Essential-oil massage to unwind"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "price": 500000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Essential-oil massage to unwind", "ko": "에센셜 오일 향으로 긴장을 풀어요", "vi": "Essential-oil massage to unwind"}, "name": {"en": "Aroma Massage", "ko": "아로마 마사지", "vi": "Aroma Massage"}, "price": 720000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Firm thumb and palm pressure for tight spots", "ko": "엄지 · 손바닥으로 깊게 눌러 뭉친 곳을 풀어요", "vi": "Firm thumb and palm pressure for tight spots"}, "name": {"en": "Deep Massage", "ko": "딥 마사지 (지압)", "vi": "Deep Massage"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Firm thumb and palm pressure for tight spots", "ko": "엄지 · 손바닥으로 깊게 눌러 뭉친 곳을 풀어요", "vi": "Firm thumb and palm pressure for tight spots"}, "name": {"en": "Deep Massage", "ko": "딥 마사지 (지압)", "vi": "Deep Massage"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Massage with warm herbal compresses", "ko": "따뜻한 약초 주머니로 순환을 도와요", "vi": "Massage with warm herbal compresses"}, "name": {"en": "Herbal Massage", "ko": "허벌 마사지", "vi": "Herbal Massage"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Massage with warm herbal compresses", "ko": "따뜻한 약초 주머니로 순환을 도와요", "vi": "Massage with warm herbal compresses"}, "name": {"en": "Herbal Massage", "ko": "허벌 마사지", "vi": "Herbal Massage"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Heated stones on the back and arms", "ko": "데운 돌을 등 · 팔에 올려 근육을 풀어요", "vi": "Heated stones on the back and arms"}, "name": {"en": "Hot-Stone Massage", "ko": "핫스톤 마사지", "vi": "Hot-Stone Massage"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Heated stones on the back and arms", "ko": "데운 돌을 등 · 팔에 올려 근육을 풀어요", "vi": "Heated stones on the back and arms"}, "name": {"en": "Hot-Stone Massage", "ko": "핫스톤 마사지", "vi": "Hot-Stone Massage"}, "price": 780000}, {"min": 70, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"ko": "핫스톤 + 허브 마사지", "en": "Hot-Stone Massage With Herbal", "vi": "Hot-Stone Massage With Herbal"}, "desc": {"ko": "따뜻한 돌과 허브 볼을 함께 써요", "en": "Hot stones combined with herbal compress", "vi": "Hot stones combined with herbal compress"}, "price": 670000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "name": {"ko": "핫스톤 + 허브 마사지", "en": "Hot-Stone Massage With Herbal", "vi": "Hot-Stone Massage With Herbal"}, "desc": {"ko": "따뜻한 돌과 허브 볼을 함께 써요", "en": "Hot stones combined with herbal compress", "vi": "Hot stones combined with herbal compress"}, "price": 820000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Care adapted for pregnancy", "ko": "임신 중 몸 상태에 맞춘 마사지", "vi": "Care adapted for pregnancy"}, "name": {"en": "Pregnancy Massage", "ko": "임산부 마사지", "vi": "Pregnancy Massage"}, "price": 550000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Care adapted for pregnancy", "ko": "임신 중 몸 상태에 맞춘 마사지", "vi": "Care adapted for pregnancy"}, "name": {"en": "Pregnancy Massage", "ko": "임산부 마사지", "vi": "Pregnancy Massage"}, "price": 780000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Vietnamese acupressure and rolling with lotion", "ko": "로션으로 지압 · 롤링 · 비틀기 · 뭉친 근육 위주", "vi": "Vietnamese acupressure and rolling with lotion"}, "name": {"en": "Traditional Vietnamese Massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese Massage"}, "price": 570000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Vietnamese acupressure and rolling with lotion", "ko": "로션으로 지압 · 롤링 · 비틀기 · 뭉친 근육 위주", "vi": "Vietnamese acupressure and rolling with lotion"}, "name": {"en": "Traditional Vietnamese Massage", "ko": "베트남 전통 마사지", "vi": "Traditional Vietnamese Massage"}, "price": 800000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Oil-free acupressure with assisted stretches", "ko": "오일 없이 지압 + 요가식 스트레칭", "vi": "Oil-free acupressure with assisted stretches"}, "name": {"en": "Thai Massage", "ko": "타이 마사지", "vi": "Thai Massage"}, "price": 570000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Oil-free acupressure with assisted stretches", "ko": "오일 없이 지압 + 요가식 스트레칭", "vi": "Oil-free acupressure with assisted stretches"}, "name": {"en": "Thai Massage", "ko": "타이 마사지", "vi": "Thai Massage"}, "price": 800000}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Oil-free acupressure with assisted stretches", "ko": "오일 없이 지압 + 요가식 스트레칭", "vi": "Oil-free acupressure with assisted stretches"}, "name": {"en": "Thai Massage", "ko": "타이 마사지", "vi": "Thai Massage"}, "price": 0}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Warm bamboo tube rolled over the body", "ko": "데운 대나무 통을 굴려 풀어 주는 마사지", "vi": "Warm bamboo tube rolled over the body"}, "name": {"en": "Bamboo Massage", "ko": "대나무 마사지", "vi": "Bamboo Massage"}, "price": 850000}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "Local plants and sage, soothing after sun", "ko": "현지 식물 · 세이지 · 햇볕에 탄 피부에 시원해요", "vi": "Local plants and sage, soothing after sun"}, "name": {"en": "Cactus Massage", "ko": "선인장 마사지", "vi": "Cactus Massage"}, "price": 850000}, {"min": 60, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "House signature with sea snail and herbs, slow deep strokes", "ko": "바다달팽이 · 허브를 쓰는 이곳만의 느리고 깊은 마사지", "vi": "House signature with sea snail and herbs, slow deep strokes"}, "name": {"en": "Clover Spa Massage", "ko": "클로버 시그니처 마사지", "vi": "Clover Spa Massage"}, "price": 0}, {"min": 90, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "House signature with sea snail and herbs, slow deep strokes", "ko": "바다달팽이 · 허브를 쓰는 이곳만의 느리고 깊은 마사지", "vi": "House signature with sea snail and herbs, slow deep strokes"}, "name": {"en": "Clover Spa Massage", "ko": "클로버 시그니처 마사지", "vi": "Clover Spa Massage"}, "price": 880000}, {"min": 120, "sec": {"en": "Body Massage", "ko": "스파 > 바디", "vi": "Body Massage"}, "desc": {"en": "House signature with sea snail and herbs, slow deep strokes", "ko": "바다달팽이 · 허브를 쓰는 이곳만의 느리고 깊은 마사지", "vi": "House signature with sea snail and herbs, slow deep strokes"}, "name": {"en": "Clover Spa Massage", "ko": "클로버 시그니처 마사지", "vi": "Clover Spa Massage"}, "price": 0}, {"min": 30, "sec": {"en": "Partial Massage", "ko": "스파 > 부분", "vi": "Partial Massage"}, "desc": {"en": "Upper-body focus", "ko": "상체 집중", "vi": "Upper-body focus"}, "name": {"en": "Shoulder, Neck & Head", "ko": "어깨 · 목 · 머리", "vi": "Shoulder, Neck & Head"}, "price": 300000}, {"min": 60, "sec": {"en": "Partial Massage", "ko": "스파 > 부분", "vi": "Partial Massage"}, "desc": {"en": "Upper body and back", "ko": "상체 + 등까지", "vi": "Upper body and back"}, "name": {"en": "Shoulder, Neck, Head & Back", "ko": "어깨 · 목 · 머리 · 등", "vi": "Shoulder, Neck, Head & Back"}, "price": 500000}, {"min": 60, "sec": {"en": "Foot Massage", "ko": "스파 > 발", "vi": "Foot Massage"}, "desc": {"en": "Foot reflex points with hot stones", "ko": "발 반사구 지압 + 핫스톤", "vi": "Foot reflex points with hot stones"}, "name": {"en": "Foot Reflexology + Hot Stone", "ko": "발 반사 마사지 + 핫스톤", "vi": "Foot Reflexology + Hot Stone"}, "price": 450000}, {"min": 60, "sec": {"en": "Foot Massage", "ko": "스파 > 발", "vi": "Foot Massage"}, "desc": {"en": "The house foot therapy", "ko": "이곳 대표 발 마사지", "vi": "The house foot therapy"}, "name": {"en": "Foot Lover Therapy", "ko": "풋 러버 발 마사지", "vi": "Foot Lover Therapy"}, "price": 500000}, {"min": 45, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "desc": {"en": "Natural scrub with milk, brightening", "ko": "천연 재료 · 우유로 각질 제거 + 톤 정리", "vi": "Natural scrub with milk, brightening"}, "name": {"en": "Body Scrub", "ko": "바디 스크럽", "vi": "Body Scrub"}, "price": 395000}, {"min": 45, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "desc": {"en": "Natural brightening body mask", "ko": "천연 재료로 하는 전신 미백 팩", "vi": "Natural brightening body mask"}, "name": {"en": "Body Mask", "ko": "바디 팩", "vi": "Body Mask"}, "price": 395000}, {"min": 60, "sec": {"en": "Body Treatment", "ko": "바디 스크럽 · 팩", "vi": "Body Treatment"}, "desc": {"en": "Gentle scrub plus herbal mask", "ko": "부드러운 각질 제거 + 허브 로션 팩", "vi": "Gentle scrub plus herbal mask"}, "name": {"en": "Body Scrub & Mask (premium herbal)", "ko": "스크럽 + 팩 (허브 로션)", "vi": "Body Scrub & Mask (premium herbal)"}, "price": 520000}, {"min": 60, "sec": {"en": "Facial", "ko": "페이셜", "vi": "Facial"}, "name": {"ko": "내추럴 페이셜", "en": "Natural Facial", "vi": "Natural Facial"}, "desc": {"ko": "딥 클렌징 + 천연 영양 팩", "en": "Deep cleansing and natural nutrient mask", "vi": "Deep cleansing and natural nutrient mask"}, "price": 420000}, {"min": 60, "sec": {"en": "Facial", "ko": "페이셜", "vi": "Facial"}, "name": {"ko": "브라이트닝 페이셜", "en": "Brilliant Whitening Facial", "vi": "Brilliant Whitening Facial"}, "desc": {"ko": "기미 · 잡티 케어 + 세럼", "en": "Brightening care with serum for spots", "vi": "Brightening care with serum for spots"}, "price": 440000}, {"min": 70, "sec": {"en": "Facial", "ko": "페이셜", "vi": "Facial"}, "name": {"ko": "비타민C 페이셜", "en": "Pushed Vitamin C Facial", "vi": "Pushed Vitamin C Facial"}, "desc": {"ko": "클렌징 · 마사지 · 비타민C 팩", "en": "Cleansing, massage and vitamin C mask", "vi": "Cleansing, massage and vitamin C mask"}, "price": 500000}, {"min": 45, "sec": {"en": "Facial", "ko": "페이셜", "vi": "Facial"}, "name": {"ko": "기본 페이셜", "en": "Deluxe Facial", "vi": "Deluxe Facial"}, "desc": {"ko": "짧게 받는 기본 얼굴 관리", "en": "Quick basic facial", "vi": "Quick basic facial"}, "price": 395000}, {"min": 120, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "desc": {"en": "Swedish 60' + foot 30' + body scrub 30'", "ko": "스웨디시 60분 + 발 30분 + 바디 스크럽 30분", "vi": "Swedish 60' + foot 30' + body scrub 30'"}, "name": {"en": "Feeling Package", "ko": "필링 패키지", "vi": "Feeling Package"}, "price": 995000}, {"min": 120, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "desc": {"en": "Any 60' massage + body scrub & mask", "ko": "60분 마사지 하나 고르기 + 바디 스크럽 · 팩", "vi": "Any 60' massage + body scrub & mask"}, "name": {"en": "Experience Package", "ko": "익스피리언스 패키지", "vi": "Experience Package"}, "price": 1010000}, {"min": 150, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "desc": {"en": "60' massage + brightening facial + body scrub", "ko": "60분 마사지 + 미백 얼굴 관리 + 바디 스크럽", "vi": "60' massage + brightening facial + body scrub"}, "name": {"en": "Refreshment Package", "ko": "리프레시 패키지", "vi": "Refreshment Package"}, "price": 1310000}, {"min": 180, "sec": {"en": "Package", "ko": "패키지", "vi": "Package"}, "desc": {"en": "Hot stone & aroma 90' + natural facial + body scrub", "ko": "핫스톤 · 아로마 90분 + 천연 얼굴 관리 + 바디 스크럽", "vi": "Hot stone & aroma 90' + natural facial + body scrub"}, "name": {"en": "Natural Package", "ko": "내추럴 패키지", "vi": "Natural Package"}, "price": 1510000}, {"min": 120, "sec": {"en": "Couple Package", "ko": "커플 패키지 (2인)", "vi": "Couple Package"}, "desc": {"en": "Price for two · aroma 60' + facial / deep tissue 60' + body scrub", "ko": "2인 가격 · 아로마 60분 + 미백 얼굴 / 딥티슈 60분 + 바디 스크럽", "vi": "Price for two · aroma 60' + facial / deep tissue 60' + body scrub"}, "name": {"en": "Sweet Package (2 people)", "ko": "스위트 커플 패키지 (2인)", "vi": "Sweet Package (2 people)"}, "price": 1790000}, {"min": 150, "sec": {"en": "Couple Package", "ko": "커플 패키지 (2인)", "vi": "Couple Package"}, "desc": {"en": "Price for two · Vietnamese 90' + facial 60' / bamboo 90' + natural facial 60'", "ko": "2인 가격 · 베트남 전통 90분 + 얼굴 60분 / 대나무 90분 + 천연 얼굴 60분", "vi": "Price for two · Vietnamese 90' + facial 60' / bamboo 90' + natural facial 60'"}, "name": {"en": "Romantic Package (2 people)", "ko": "로맨틱 커플 패키지 (2인)", "vi": "Romantic Package (2 people)"}, "price": 2320000}, {"min": 30, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "desc": {"en": "Soak in Red Dao herbal water", "ko": "다오족 약초를 우린 물에 몸을 담가요", "vi": "Soak in Red Dao herbal water"}, "name": {"en": "Red Dao Herbal Bath", "ko": "다오족 약초 입욕", "vi": "Red Dao Herbal Bath"}, "price": 250000}, {"min": 20, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "desc": {"en": "Sauna", "ko": "사우나", "vi": "Sauna"}, "name": {"en": "Sauna", "ko": "사우나", "vi": "Sauna"}, "price": 150000}, {"min": 30, "sec": {"en": "Other", "ko": "기타", "vi": "Other"}, "desc": {"en": "Hair wash", "ko": "머리 감기", "vi": "Hair wash"}, "name": {"en": "Hair Washing", "ko": "샴푸", "vi": "Hair Washing"}, "price": 120000}]$m$::jsonb)
 where id = 'clover-spa'
   and jsonb_array_length(coalesce(data->'menu', '[]'::jsonb)) = 34;

-- 3) 확인: 메뉴 수 (48이면 반영됨)
select id, jsonb_array_length(data->'menu') as menus from public.shops where id = 'clover-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'menu_before_u65')
--   from public.shop_sources src where src.shop_id = s.id and s.id = 'clover-spa' and src.crawled ? 'menu_before_u65';

-- (u63 · u64 다시: 배지용 짧은 문구)
-- ===============================================================
-- universe63: 🏪 빌라 드 스파 (villa-de-spa) 업체 정보 — 가게 안내판 내용 반영 (2026-11-28)
--  · 첫 방문 10% · 재방문 20% 할인 → '문구 이벤트'(자동 계산 없음 · 업체 화면 🎁 할인 안내에 나와요)
--  · 무료 짐 보관 (10:30~22:50) · 다낭 시내 무료 픽업·샌딩 (2인 이상) · 무료 공항 샌딩 (2인 이상) · 무료 샤워
--  · 먼 곳 픽업 · 픽업과 함께 쓰는 공항 샌딩은 소액 추가 요금이 있을 수 있음
--  · 바꾸기 전 값은 shop_sources.crawled.before_u63 에 백업 (되돌리기 SQL 은 맨 아래 주석)
--  · 2026-11-28 추가: 목록 카드 배지용 짧은 문구(b) — 다시 실행하면 배지가 짧게 나와요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select 'villa-de-spa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'villa-de-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u63',
         jsonb_build_object('tags', s.data->'tags', 'desc', s.data->'desc', 'promos', s.data->'promos'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'villa-de-spa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u63');

-- 2) 태그 · 소개 · 할인 안내
update public.shops
   set data = data
     || jsonb_build_object('tags', '[
          {"ko": "롯데마트 맞은편", "en": "Opposite Lotte Mart", "vi": "Đối diện Lotte Mart"},
          {"ko": "첫 방문 10% · 재방문 20%", "en": "10% first visit · 20% revisit", "vi": "Lần đầu 10% · Quay lại 20%"},
          {"ko": "무료 짐 보관", "en": "Free luggage storage", "vi": "Giữ hành lý miễn phí"},
          {"ko": "무료 샤워", "en": "Free shower", "vi": "Tắm miễn phí"},
          {"ko": "무료 픽업·샌딩 (2인 이상)", "en": "Free pickup & drop (2+ people)", "vi": "Đón & đưa miễn phí (từ 2 người)"},
          {"ko": "무료 공항 샌딩 (2인 이상)", "en": "Free airport drop (2+ people)", "vi": "Đưa ra sân bay miễn phí (từ 2 người)"}
        ]'::jsonb)
     || jsonb_build_object('desc', '{
          "ko": "롯데마트 바로 앞이라 쇼핑 일정 사이에 들르기 좋아요. 처음 오면 10%, 다시 오면 20% 할인해 줘요. 짐은 10:30~22:50 무료로 맡아 주고, 샤워도 무료예요. 2인 이상이면 다낭 시내 픽업·샌딩과 공항 샌딩이 무료예요 (먼 곳이거나 픽업과 공항 샌딩을 함께 쓰면 소액 추가 요금이 있을 수 있어요). 한국어 가능한 직원이 있어요.",
          "en": "Right in front of Lotte Mart, handy between shopping stops. 10% off on your first visit and 20% off when you come back. Free luggage storage (10:30–22:50) and free shower. For 2 or more people, pickup & drop-off within Da Nang and airport drop-off are free (a small extra charge may apply for long distances or when combined with pickup). Korean-speaking staff.",
          "vi": "Nằm ngay trước Lotte Mart, tiện ghé giữa các điểm mua sắm. Giảm 10% lần đầu và 20% khi quay lại. Giữ hành lý miễn phí (10:30–22:50) và tắm miễn phí. Từ 2 người: đón & đưa trong Đà Nẵng và đưa ra sân bay miễn phí (có thể tính thêm một ít nếu đi xa hoặc dùng kèm đón). Có nhân viên nói tiếng Hàn."
        }'::jsonb)
     || jsonb_build_object('promos',
          coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(data->'promos', '[]'::jsonb)) p where p->>'id' not in ('u63-first', 'u63-revisit')), '[]'::jsonb)
          || '[
            {"id": "u63-first", "on": true, "kind": "text", "b": {"ko": "첫 방문 10%", "en": "10% first visit", "vi": "Lần đầu 10%"}, "t": {"ko": "첫 방문 10% 할인 (가게 안내)", "en": "10% off your first visit (shop offer)", "vi": "Giảm 10% lần đầu (ưu đãi của tiệm)"}},
            {"id": "u63-revisit", "on": true, "kind": "text", "b": {"ko": "재방문 20%", "en": "20% revisit", "vi": "Quay lại 20%"}, "t": {"ko": "재방문 20% 할인 (가게 안내)", "en": "20% off when you come back (shop offer)", "vi": "Giảm 20% khi quay lại (ưu đãi của tiệm)"}}
          ]'::jsonb)
 where id = 'villa-de-spa';

-- 3) 확인
select id, data->'tags' as tags, data->'promos' as promos from public.shops where id = 'villa-de-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = s.data || (src.crawled->'before_u63') - 'promos' || jsonb_build_object('promos', coalesce(src.crawled->'before_u63'->'promos', 'null'::jsonb))
--   from public.shop_sources src where src.shop_id = s.id and s.id = 'villa-de-spa' and src.crawled ? 'before_u63';

-- ===============================================================
-- universe64: 🏪 클로버 스파 (clover-spa) — 가게 홈페이지 프로모션 반영 (2026-11-28)
--  출처: cloverspa.vn/kr/-30-.html (상시 프로모션) — 내용만 뽑아 엉클데이 말투로 새로 썼어요
--  · 사전 예약 시 마사지 최대 30% 할인 → '문구 이벤트' (최대 몇 %인지 메뉴마다 달라 자동 계산 없음)
--  · 시술 후 허브 족욕 · 허브 눈 찜질 · 간단한 간식 무료 → 태그 · 소개
--  ※ '11월 골든 위크' (7일 한정 · 4인 요금 5인 · 바우처 증정)는 날짜가 안 나와 있어 넣지 않았어요
--  · 바꾸기 전 값은 shop_sources.crawled.before_u64 에 백업 (되돌리기 SQL 은 맨 아래 주석)
--  · 2026-11-28 추가: 목록 카드 배지용 짧은 문구(b) · 배지와 겹치는 '사전 예약 최대 30% 할인' 태그 뺌 — 다시 실행하면 반영돼요
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 결과는 같아요)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select 'clover-spa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'clover-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u64',
         jsonb_build_object('tags', s.data->'tags', 'desc', s.data->'desc', 'promos', s.data->'promos'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'clover-spa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u64');

-- 2) 태그 · 소개 · 할인 안내
update public.shops
   set data = data
     || jsonb_build_object('tags', '[
          {"ko": "개별 룸", "en": "Private rooms", "vi": "Phòng riêng"},
          {"ko": "허브 족욕 · 눈 찜질 · 간식 무료", "en": "Free herbal foot soak, eye compress & snack", "vi": "Miễn phí ngâm chân, chườm mắt thảo dược & đồ ăn nhẹ"},
          {"ko": "한국어 메뉴판", "en": "Korean menu", "vi": "Menu tiếng Hàn"}
        ]'::jsonb)
     || jsonb_build_object('desc', '{
          "ko": "다낭 시내 쩐푸 거리에 있는 스파예요. 미리 예약하면 마사지를 최대 30% 할인해 줘요. 마사지룸이 따로 나뉘어 있고, 시술이 끝나면 생강 · 레몬그라스 · 계피를 넣은 허브 족욕, 허브 눈 찜질, 간단한 간식을 무료로 줘요. 한국어 메뉴판으로 건강 상태와 불편한 부위를 먼저 확인해요. 샤워룸이 있고, 마지막 입장은 밤 9시예요.",
          "en": "A spa on Tran Phu Street downtown. Book ahead for up to 30% off massages. Private massage rooms, and after your treatment a free herbal foot soak (ginger, lemongrass, cinnamon), herbal eye compress and a light snack. A Korean-language menu is used to check your condition first. Shower room available; last entry 9 PM.",
          "vi": "Spa trên đường Trần Phú, trung tâm thành phố. Đặt trước được giảm đến 30% massage. Phòng massage riêng; sau liệu trình được ngâm chân thảo dược (gừng, sả, quế), chườm mắt thảo dược và đồ ăn nhẹ miễn phí. Có menu tiếng Hàn để hỏi tình trạng sức khỏe trước. Có phòng tắm; nhận khách cuối lúc 21:00."
        }'::jsonb)
     || jsonb_build_object('promos',
          coalesce((select jsonb_agg(p) from jsonb_array_elements(coalesce(data->'promos', '[]'::jsonb)) p where p->>'id' not in ('u64-pre30', 'u64-free')), '[]'::jsonb)
          || '[
            {"id": "u64-pre30", "on": true, "kind": "text", "b": {"ko": "사전 예약 최대 30%", "en": "Up to 30% off", "vi": "Giảm đến 30%"}, "t": {"ko": "사전 예약 시 마사지 최대 30% 할인 (가게 이벤트 · 메뉴마다 할인율이 달라요)", "en": "Up to 30% off massages when booked ahead (shop offer · rate varies by menu)", "vi": "Giảm đến 30% massage khi đặt trước (ưu đãi của tiệm · tùy dịch vụ)"}},
            {"id": "u64-free", "on": true, "kind": "text", "b": {"ko": "족욕 · 간식 무료", "en": "Free foot soak", "vi": "Ngâm chân miễn phí"}, "t": {"ko": "시술 후 허브 족욕 · 허브 눈 찜질 · 간식 무료", "en": "Free herbal foot soak, eye compress & snack after your treatment", "vi": "Miễn phí ngâm chân, chườm mắt thảo dược & đồ ăn nhẹ sau liệu trình"}}
          ]'::jsonb)
 where id = 'clover-spa';

-- 3) 확인
select id, data->'tags' as tags, data->'promos' as promos from public.shops where id = 'clover-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = s.data || ((src.crawled->'before_u64') - 'promos') || jsonb_build_object('promos', coalesce(src.crawled->'before_u64'->'promos', 'null'::jsonb))
--   from public.shop_sources src where src.shop_id = s.id and s.id = 'clover-spa' and src.crawled ? 'before_u64';

-- ===============================================================
-- universe66: 📖 클로버 스파 메뉴 '자세히 보기' (menu[].more)
--  가게 홈페이지 · 가격표의 사실만 뽑아 엉클데이 말투로 새로 썼어요 (원문 문장을 옮기지 않았어요)
--  손님 화면: 메뉴 이름 밑 [자세히 보기 ▾] 를 누르면 펼쳐져요 (shop.js mMore)
--  메뉴 영어 이름(name.en)이 같은 줄에만 붙여요 · 이름 · 시간 · 가격은 안 바꿔요 · 여러 번 실행해도 같아요
--  ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5) 해 주세요
-- ===============================================================
with t as (select $j${"Kid Massage": {"ko": "3살 이상 아이를 위한 부드러운 마사지예요. 예민한 아이 피부에 맞춰 코코넛 오일을 써요.\n진행은 이렇게 돼요: 상담 · 건강 체크 → 따뜻한 약초 족욕 → 마사지 → 가벼운 간식\n원하면 마사지 전에 스팀 사우나도 할 수 있어요. 부모님과 같은 방 이용은 상담 때 확인해 드려요.", "en": "A gentle massage for children aged 3 and up, using coconut oil suited to sensitive skin.\nHow it goes: consultation & health check → warm herbal foot soak → massage → light snack\nAn optional steam bath is available before the massage. We'll check same-room options with parents when you book.", "vi": "Massage nhẹ nhàng cho bé từ 3 tuổi, dùng dầu dừa hợp với làn da nhạy cảm.\nQuy trình: tư vấn & kiểm tra sức khỏe → ngâm chân thảo dược ấm → massage → ăn nhẹ\nCó thể xông hơi trước khi massage. Việc ở cùng phòng với bố mẹ sẽ được xác nhận khi đặt lịch."}, "Swedish Massage": {"ko": "오일을 바르고 길게 쓸어 주고 주물러 풀어 주는 기본 전신 마사지예요.\n세기가 부드러운 편이라 마사지가 처음이거나 여행 첫날 피로를 풀고 싶을 때 잘 맞아요.", "en": "A classic full-body oil massage with long gliding and kneading strokes.\nThe pressure is on the gentle side, so it suits first-timers or a first-day-of-the-trip reset.", "vi": "Massage toàn thân cơ bản với dầu, vuốt dài và xoa bóp.\nLực nhẹ nhàng, hợp với người mới massage lần đầu hoặc muốn thư giãn ngày đầu chuyến đi."}, "Aroma Massage": {"ko": "천연 에센셜 오일을 쓰는 마사지예요. 문지르고 눌러 주는 동작으로 향이 깊이 스며들게 해요.\n몸보다 마음이 지쳤을 때, 푹 쉬고 싶은 날에 추천해요.", "en": "Massage with natural essential oils, using rubbing and pressing strokes so the scent sinks in.\nGood for days when your mind is more tired than your body.", "vi": "Massage với tinh dầu thiên nhiên, động tác xoa và miết giúp hương thơm thấm sâu.\nHợp với những ngày cần thư giãn tinh thần."}, "Deep Massage": {"ko": "지압점을 눌러 주면서 근육 깊은 곳까지 밀어 풀어 주는 마사지예요.\n뭉치고 굳은 어깨 · 허리처럼 아픈 곳이 있을 때 좋아요. 세게 받는 편이라 아프면 바로 말해 주세요.", "en": "Acupressure combined with deep strokes into the muscle.\nGood for stiff shoulders or a sore back. The pressure is firm, so tell your therapist if it's too strong.", "vi": "Kết hợp bấm huyệt và miết sâu vào cơ.\nHợp khi bị cứng vai, đau lưng. Lực khá mạnh, hãy báo kỹ thuật viên nếu thấy đau."}, "Herbal Massage": {"ko": "따뜻하게 데운 약초 주머니로 몸을 눌러 가며 하는 마사지예요. 주머니에는 생강 · 레몬그라스 · 감초 같은 약초가 들어가요.\n몸을 데워 순환을 돕고, 피로가 쌓였을 때 좋아요.", "en": "Massage with warm herbal compress balls filled with herbs like ginger, lemongrass and licorice.\nIt warms the body and helps circulation when you're worn out.", "vi": "Massage bằng túi thảo dược ấm (gừng, sả, cam thảo…).\nLàm ấm cơ thể, giúp lưu thông máu khi mệt mỏi."}, "Hot-Stone Massage": {"ko": "따뜻하게 데운 돌을 몸 위에 올리고 문질러 주는 마사지예요.\n돌의 열이 근육 깊은 곳까지 전해져 몸이 금방 따뜻해지고 긴장이 풀려요. 에어컨에 몸이 차가워졌을 때 좋아요.", "en": "Heated stones are placed and glided over your body.\nThe warmth reaches deep into the muscles and helps you relax — nice after a day in air-conditioning.", "vi": "Đá được làm nóng đặt và miết lên cơ thể.\nHơi ấm thấm sâu vào cơ, giúp thư giãn nhanh — rất hợp sau một ngày ở phòng máy lạnh."}, "Hot-Stone Massage With Herbal": {"ko": "핫스톤과 약초 주머니를 한 번에 받는 마사지예요.\n둘 중에 고르기 어렵다면 이걸로 두 가지를 다 느껴 보세요.", "en": "Hot stones and herbal compresses in one session.\nCan't choose between the two? Try both at once.", "vi": "Kết hợp đá nóng và túi thảo dược trong một liệu trình.\nKhông chọn được thì thử cả hai."}, "Pregnancy Massage": {"ko": "임신 중 몸 상태에 맞춘 마사지예요. 긴장과 스트레스를 덜고, 다리 쥐가 나는 것을 줄이는 데 도움을 줘요.\n촉촉한 오일로 예민해진 피부도 함께 챙겨요. 임신 주수는 예약할 때 알려 주세요.", "en": "A massage adapted for pregnancy — eases tension and stress and helps with leg cramps.\nA moisturising oil cares for sensitive skin. Please tell us how many weeks along you are when booking.", "vi": "Massage dành cho mẹ bầu — giảm căng thẳng, giảm chuột rút.\nDầu dưỡng ẩm chăm sóc làn da nhạy cảm. Vui lòng cho biết tuần thai khi đặt lịch."}, "Traditional Vietnamese Massage": {"ko": "로션을 바르고 굴리기 · 누르기 · 지압을 섞어 하는 베트남식 마사지예요.\n뭉친 근육을 풀고 순환을 돕는 데 좋아요. 베트남에 왔으니 한 번은 받아 볼 만해요.", "en": "Vietnamese-style massage with lotion — rolling, pressing and acupressure.\nGreat for knotted muscles and circulation. Worth trying once while you're in Vietnam.", "vi": "Massage kiểu Việt Nam với lotion — lăn, chặt, day ấn huyệt.\nGiảm căng cơ, tăng lưu thông máu."}, "Thai Massage": {"ko": "오일 없이 지압과 스트레칭을 섞어 하는 타이식 마사지예요. 관절을 부드럽게 늘려 줘요.\n몸이 뻣뻣하거나 오래 걸어 다닌 날에 좋아요.", "en": "Oil-free Thai massage mixing acupressure with gentle stretches and joint movement.\nGreat when you feel stiff or after a long day of walking.", "vi": "Massage Thái không dùng dầu, kết hợp bấm huyệt và kéo giãn nhẹ.\nHợp khi người cứng mỏi hoặc sau một ngày đi bộ nhiều."}, "Bamboo Massage": {"ko": "손 대신 따뜻하게 데운 대나무 통을 여러 방향으로 굴려 풀어 주는 마사지예요.\n넓은 면으로 고르게 눌러 줘서 시원하면서도 부드러워요.", "en": "Instead of hands, a warmed bamboo tube is rolled over the body in many directions.\nThe wide surface gives even, satisfying pressure.", "vi": "Dùng ống tre được làm ấm lăn theo nhiều hướng thay cho tay.\nLực đều, vừa đã vừa êm."}, "Cactus Massage": {"ko": "선인장 진액을 써서 하는 마사지예요. 피부가 매끄럽고 시원해져요.\n햇볕에 타서 피부가 화끈거릴 때 특히 좋아요.", "en": "Massage using cactus sap, leaving skin smooth and cool.\nEspecially soothing for sunburned skin.", "vi": "Massage bằng nhựa xương rồng, giúp da mịn và mát.\nĐặc biệt dễ chịu cho da bị cháy nắng."}, "Clover Spa Massage": {"ko": "클로버 스파에서만 받을 수 있는 대표 마사지예요. 바다달팽이(소라) 껍데기와 약초를 함께 써요.\n천천히 깊게 눌러 주는 동작으로 쑤시고 뭉친 곳을 풀고 몸을 따뜻하게 해 줘요. 클로버에 왔다면 한 번은 받아 볼 만해요.", "en": "Clover Spa's signature, only available here — sea snail shells and herbs together.\nSlow, deep strokes ease aches and stiffness and warm you up.", "vi": "Dịch vụ đặc trưng chỉ có tại Clover Spa — kết hợp ốc và thảo dược.\nĐộng tác chậm, sâu giúp giảm đau mỏi và làm ấm cơ thể."}, "Foot Reflexology + Hot Stone": {"ko": "발바닥 반사구를 지압하고 따뜻한 돌로 풀어 주는 발 마사지예요.\n하루 종일 걸어 다녀 발이 붓고 무거울 때 좋아요.", "en": "Foot reflexology on pressure points plus warm stones.\nPerfect when your feet are swollen and heavy after walking all day.", "vi": "Bấm huyệt phản xạ bàn chân kết hợp đá nóng.\nHợp khi chân mỏi, sưng sau một ngày đi nhiều."}, "Foot Lover Therapy": {"ko": "클로버의 대표 발 마사지예요. 핫스톤 발 지압에 발 각질 관리까지 함께 해 줘요.\n발이 피곤하면서 뒤꿈치도 거칠 때 한 번에 해결돼요.", "en": "Clover's signature foot treatment — hot-stone foot acupressure plus a foot scrub.\nTired feet and rough heels, sorted in one go.", "vi": "Liệu trình chân đặc trưng — bấm huyệt chân với đá nóng kèm tẩy tế bào chết chân."}, "Natural Facial": {"ko": "깨끗하게 딥 클렌징한 뒤 천연 재료 영양 팩을 올려 주는 얼굴 관리예요.\n햇볕과 에어컨에 건조해진 피부에 수분을 채워 줘요.", "en": "Deep cleansing followed by a natural nutrient mask.\nRehydrates skin dried out by sun and air-conditioning.", "vi": "Làm sạch sâu rồi đắp mặt nạ dưỡng chất thiên nhiên.\nCấp ẩm cho da khô do nắng và máy lạnh."}, "Brilliant Whitening Facial": {"ko": "톤을 밝혀 주는 얼굴 관리예요. 기미 · 잡티 쪽을 고급 세럼으로 관리하고 피부를 촉촉하게 정리해요.", "en": "A brightening facial — premium serum care for dark spots, leaving skin even and moist.", "vi": "Chăm sóc làm sáng da — serum cao cấp cho nám, đốm nâu, giúp da đều màu và ẩm mịn."}, "Pushed Vitamin C Facial": {"ko": "클렌징 → 얼굴 마사지 → 비타민C 팩 순서로 진행돼요.\n칙칙해진 피부 톤과 탄력을 함께 챙기고 싶을 때 좋아요.", "en": "Cleansing → relaxing facial massage → vitamin C mask.\nGood for dull skin tone and firmness.", "vi": "Làm sạch → massage mặt thư giãn → mặt nạ vitamin C.\nHợp với da xỉn màu, cần săn chắc."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'clover-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- 확인: 자세히 보기가 붙은 메뉴 수
select id, jsonb_array_length(data->'menu') as menus,
       (select count(*) from jsonb_array_elements(data->'menu') m where m ? 'more') as with_more
  from public.shops where id = 'clover-spa';

-- ===============================================================
-- universe66: 📖 클로버 스파 메뉴 '자세히 보기' (menu[].more)
--  가게 홈페이지 · 가격표의 사실만 뽑아 엉클데이 말투로 새로 썼어요 (원문 문장을 옮기지 않았어요)
--  손님 화면: 메뉴 이름 밑 [자세히 보기 ▾] 를 누르면 펼쳐져요 (shop.js mMore)
--  메뉴 영어 이름(name.en)이 같은 줄에만 붙여요 · 이름 · 시간 · 가격은 안 바꿔요 · 여러 번 실행해도 같아요
--  · 휴대폰에서 읽기 쉽게 한 문장씩 줄을 바꿔요 (다시 실행하면 덮어써요)
--  ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5) 해 주세요
-- ===============================================================
with t as (select $j${"Kid Massage": {"ko": "3살 이상 아이를 위한 부드러운 마사지예요.\n예민한 아이 피부에 맞춰 코코넛 오일을 써요.\n\n진행 순서\n① 상담 · 건강 체크\n② 따뜻한 약초 족욕\n③ 마사지\n④ 가벼운 간식\n\n원하면 마사지 전에 스팀 사우나도 할 수 있어요.\n부모님과 같은 방 이용은 상담 때 확인해 드려요.", "en": "A gentle massage for children aged 3 and up.\nCoconut oil suited to sensitive skin.\n\nHow it goes\n① Consultation & health check\n② Warm herbal foot soak\n③ Massage\n④ Light snack\n\nAn optional steam bath is available before the massage.\nWe'll check same-room options with parents when you book.", "vi": "Massage nhẹ nhàng cho bé từ 3 tuổi.\nDùng dầu dừa hợp với làn da nhạy cảm.\n\nQuy trình\n① Tư vấn & kiểm tra sức khỏe\n② Ngâm chân thảo dược ấm\n③ Massage\n④ Ăn nhẹ\n\nCó thể xông hơi trước khi massage.\nViệc ở cùng phòng với bố mẹ sẽ được xác nhận khi đặt lịch."}, "Swedish Massage": {"ko": "오일을 바르고 길게 쓸어 주고 주물러 풀어 주는 기본 전신 마사지예요.\n세기가 부드러운 편이라 마사지가 처음이거나 여행 첫날 피로를 풀고 싶을 때 잘 맞아요.", "en": "A classic full-body oil massage with long gliding and kneading strokes.\nThe pressure is on the gentle side, so it suits first-timers or a first-day-of-the-trip reset.", "vi": "Massage toàn thân cơ bản với dầu, vuốt dài và xoa bóp.\nLực nhẹ nhàng, hợp với người mới massage lần đầu hoặc muốn thư giãn ngày đầu chuyến đi."}, "Aroma Massage": {"ko": "천연 에센셜 오일을 쓰는 마사지예요.\n문지르고 눌러 주는 동작으로 향이 깊이 스며들게 해요.\n몸보다 마음이 지쳤을 때, 푹 쉬고 싶은 날에 추천해요.", "en": "Massage with natural essential oils, using rubbing and pressing strokes so the scent sinks in.\nGood for days when your mind is more tired than your body.", "vi": "Massage với tinh dầu thiên nhiên, động tác xoa và miết giúp hương thơm thấm sâu.\nHợp với những ngày cần thư giãn tinh thần."}, "Deep Massage": {"ko": "지압점을 눌러 주면서 근육 깊은 곳까지 밀어 풀어 주는 마사지예요.\n뭉치고 굳은 어깨 · 허리처럼 아픈 곳이 있을 때 좋아요.\n세게 받는 편이라 아프면 바로 말해 주세요.", "en": "Acupressure combined with deep strokes into the muscle.\nGood for stiff shoulders or a sore back.\nThe pressure is firm, so tell your therapist if it's too strong.", "vi": "Kết hợp bấm huyệt và miết sâu vào cơ.\nHợp khi bị cứng vai, đau lưng.\nLực khá mạnh, hãy báo kỹ thuật viên nếu thấy đau."}, "Herbal Massage": {"ko": "따뜻하게 데운 약초 주머니로 몸을 눌러 가며 하는 마사지예요.\n주머니에는 생강 · 레몬그라스 · 감초 같은 약초가 들어가요.\n몸을 데워 순환을 돕고, 피로가 쌓였을 때 좋아요.", "en": "Massage with warm herbal compress balls filled with herbs like ginger, lemongrass and licorice.\nIt warms the body and helps circulation when you're worn out.", "vi": "Massage bằng túi thảo dược ấm (gừng, sả, cam thảo…).\nLàm ấm cơ thể, giúp lưu thông máu khi mệt mỏi."}, "Hot-Stone Massage": {"ko": "따뜻하게 데운 돌을 몸 위에 올리고 문질러 주는 마사지예요.\n돌의 열이 근육 깊은 곳까지 전해져 몸이 금방 따뜻해지고 긴장이 풀려요.\n에어컨에 몸이 차가워졌을 때 좋아요.", "en": "Heated stones are placed and glided over your body.\nThe warmth reaches deep into the muscles and helps you relax — nice after a day in air-conditioning.", "vi": "Đá được làm nóng đặt và miết lên cơ thể.\nHơi ấm thấm sâu vào cơ, giúp thư giãn nhanh — rất hợp sau một ngày ở phòng máy lạnh."}, "Hot-Stone Massage With Herbal": {"ko": "핫스톤과 약초 주머니를 한 번에 받는 마사지예요.\n둘 중에 고르기 어렵다면 이걸로 두 가지를 다 느껴 보세요.", "en": "Hot stones and herbal compresses in one session.\nCan't choose between the two?\nTry both at once.", "vi": "Kết hợp đá nóng và túi thảo dược trong một liệu trình.\nKhông chọn được thì thử cả hai."}, "Pregnancy Massage": {"ko": "임신 중 몸 상태에 맞춘 마사지예요.\n긴장과 스트레스를 덜고, 다리 쥐가 나는 것을 줄이는 데 도움을 줘요.\n촉촉한 오일로 예민해진 피부도 함께 챙겨요.\n임신 주수는 예약할 때 알려 주세요.", "en": "A massage adapted for pregnancy — eases tension and stress and helps with leg cramps.\nA moisturising oil cares for sensitive skin.\nPlease tell us how many weeks along you are when booking.", "vi": "Massage dành cho mẹ bầu — giảm căng thẳng, giảm chuột rút.\nDầu dưỡng ẩm chăm sóc làn da nhạy cảm.\nVui lòng cho biết tuần thai khi đặt lịch."}, "Traditional Vietnamese Massage": {"ko": "로션을 바르고 굴리기 · 누르기 · 지압을 섞어 하는 베트남식 마사지예요.\n뭉친 근육을 풀고 순환을 돕는 데 좋아요.\n베트남에 왔으니 한 번은 받아 볼 만해요.", "en": "Vietnamese-style massage with lotion — rolling, pressing and acupressure.\nGreat for knotted muscles and circulation.\nWorth trying once while you're in Vietnam.", "vi": "Massage kiểu Việt Nam với lotion — lăn, chặt, day ấn huyệt.\nGiảm căng cơ, tăng lưu thông máu."}, "Thai Massage": {"ko": "오일 없이 지압과 스트레칭을 섞어 하는 타이식 마사지예요.\n관절을 부드럽게 늘려 줘요.\n몸이 뻣뻣하거나 오래 걸어 다닌 날에 좋아요.", "en": "Oil-free Thai massage mixing acupressure with gentle stretches and joint movement.\nGreat when you feel stiff or after a long day of walking.", "vi": "Massage Thái không dùng dầu, kết hợp bấm huyệt và kéo giãn nhẹ.\nHợp khi người cứng mỏi hoặc sau một ngày đi bộ nhiều."}, "Bamboo Massage": {"ko": "손 대신 따뜻하게 데운 대나무 통을 여러 방향으로 굴려 풀어 주는 마사지예요.\n넓은 면으로 고르게 눌러 줘서 시원하면서도 부드러워요.", "en": "Instead of hands, a warmed bamboo tube is rolled over the body in many directions.\nThe wide surface gives even, satisfying pressure.", "vi": "Dùng ống tre được làm ấm lăn theo nhiều hướng thay cho tay.\nLực đều, vừa đã vừa êm."}, "Cactus Massage": {"ko": "선인장 진액을 써서 하는 마사지예요.\n피부가 매끄럽고 시원해져요.\n햇볕에 타서 피부가 화끈거릴 때 특히 좋아요.", "en": "Massage using cactus sap, leaving skin smooth and cool.\nEspecially soothing for sunburned skin.", "vi": "Massage bằng nhựa xương rồng, giúp da mịn và mát.\nĐặc biệt dễ chịu cho da bị cháy nắng."}, "Clover Spa Massage": {"ko": "클로버 스파에서만 받을 수 있는 대표 마사지예요.\n바다달팽이(소라) 껍데기와 약초를 함께 써요.\n천천히 깊게 눌러 주는 동작으로 쑤시고 뭉친 곳을 풀고 몸을 따뜻하게 해 줘요.\n클로버에 왔다면 한 번은 받아 볼 만해요.", "en": "Clover Spa's signature, only available here — sea snail shells and herbs together.\nSlow, deep strokes ease aches and stiffness and warm you up.", "vi": "Dịch vụ đặc trưng chỉ có tại Clover Spa — kết hợp ốc và thảo dược.\nĐộng tác chậm, sâu giúp giảm đau mỏi và làm ấm cơ thể."}, "Foot Reflexology + Hot Stone": {"ko": "발바닥 반사구를 지압하고 따뜻한 돌로 풀어 주는 발 마사지예요.\n하루 종일 걸어 다녀 발이 붓고 무거울 때 좋아요.", "en": "Foot reflexology on pressure points plus warm stones.\nPerfect when your feet are swollen and heavy after walking all day.", "vi": "Bấm huyệt phản xạ bàn chân kết hợp đá nóng.\nHợp khi chân mỏi, sưng sau một ngày đi nhiều."}, "Foot Lover Therapy": {"ko": "클로버의 대표 발 마사지예요.\n핫스톤 발 지압에 발 각질 관리까지 함께 해 줘요.\n발이 피곤하면서 뒤꿈치도 거칠 때 한 번에 해결돼요.", "en": "Clover's signature foot treatment — hot-stone foot acupressure plus a foot scrub.\nTired feet and rough heels, sorted in one go.", "vi": "Liệu trình chân đặc trưng — bấm huyệt chân với đá nóng kèm tẩy tế bào chết chân."}, "Natural Facial": {"ko": "깨끗하게 딥 클렌징한 뒤 천연 재료 영양 팩을 올려 주는 얼굴 관리예요.\n햇볕과 에어컨에 건조해진 피부에 수분을 채워 줘요.", "en": "Deep cleansing followed by a natural nutrient mask.\nRehydrates skin dried out by sun and air-conditioning.", "vi": "Làm sạch sâu rồi đắp mặt nạ dưỡng chất thiên nhiên.\nCấp ẩm cho da khô do nắng và máy lạnh."}, "Brilliant Whitening Facial": {"ko": "톤을 밝혀 주는 얼굴 관리예요.\n기미 · 잡티 쪽을 고급 세럼으로 관리하고 피부를 촉촉하게 정리해요.", "en": "A brightening facial — premium serum care for dark spots, leaving skin even and moist.", "vi": "Chăm sóc làm sáng da — serum cao cấp cho nám, đốm nâu, giúp da đều màu và ẩm mịn."}, "Pushed Vitamin C Facial": {"ko": "진행 순서\n① 클렌징\n② 얼굴 마사지\n③ 비타민C 팩\n\n칙칙해진 피부 톤과 탄력을 함께 챙기고 싶을 때 좋아요.", "en": "Cleansing → relaxing facial massage → vitamin C mask.\nGood for dull skin tone and firmness.", "vi": "Làm sạch → massage mặt thư giãn → mặt nạ vitamin C.\nHợp với da xỉn màu, cần săn chắc."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'clover-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- 확인: 자세히 보기가 붙은 메뉴 수
select id, jsonb_array_length(data->'menu') as menus,
       (select count(*) from jsonb_array_elements(data->'menu') m where m ? 'more') as with_more
  from public.shops where id = 'clover-spa';

-- ===============================================================
-- universe67: 📖 메뉴 '자세히 보기' — 홈페이지가 있는 업체 4곳 (응오 · 스완 · 골든 로터스 · 라벨비)
--  가게 홈페이지 · 메뉴판의 사실만 뽑아 엉클데이 말투로 새로 썼어요 (원문 문장을 옮기지 않았어요)
--  휴대폰에서 읽기 쉽게 한 문장씩 줄을 바꿨어요 · 한국어 · 영어 · 베트남어
--  닥터 하버드(성형 · 시술)는 의료 정보라 넣지 않았어요
--  메뉴 영어 이름(name.en)이 같은 줄에만 붙여요 · 이름 · 시간 · 가격은 안 바꿔요 · 여러 번 실행해도 같아요
--  ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5) 해 주세요
-- ===============================================================

-- ngo-massage-spa · 22종
with t as (select $j${"Aroma Massage": {"ko": "천연 에센셜 오일로 하는 전신 마사지예요.\n은은한 향과 함께 천천히 풀어 줘서 푹 쉬고 싶을 때 좋아요.", "en": "Full-body massage with natural essential oils.\nGentle scent and a slow rhythm — good when you just want to rest.", "vi": "Massage toàn thân với tinh dầu thiên nhiên.\nHương thơm dịu nhẹ, nhịp chậm — hợp khi muốn nghỉ ngơi thật sự."}, "Meridian Unblocking Therapy": {"ko": "혈자리를 눌러 주고 근육을 늘려 주는 마사지예요.\n막히고 뭉친 곳을 풀어 주는 쪽이라 세게 받고 싶은 분께 맞아요.", "en": "Acupressure combined with muscle stretching.\nIt works on blocked, knotted spots — good if you like firm pressure.", "vi": "Day ấn huyệt kết hợp kéo căng cơ.\nGiải tỏa các điểm tắc nghẽn — hợp với người thích lực mạnh."}, "Basalt Hot Stone Therapy": {"ko": "데운 현무암 돌과 천연 오일로 전신을 풀어 주는 마사지예요.\n돌의 열이 깊이 전해져 몸이 금방 따뜻해져요.", "en": "Heated basalt stones with natural oil, all over the body.\nThe warmth goes deep and warms you up quickly.", "vi": "Đá Bazan làm nóng kết hợp tinh dầu thiên nhiên, massage toàn thân.\nHơi ấm thấm sâu, làm ấm cơ thể nhanh."}, "Candle Massage": {"ko": "캔들을 녹인 따뜻한 오일로 하는 마사지예요.\n오일이 따뜻해서 피부가 촉촉해지고 몸이 부드럽게 풀려요.", "en": "Massage with warm oil from a melted candle.\nThe warm oil leaves skin soft and helps you unwind.", "vi": "Massage bằng dầu ấm từ nến tan chảy.\nDầu ấm giúp da mềm mại và cơ thể thư giãn."}, "Himalayan Salt Stone Massage": {"ko": "따뜻하게 데운 히말라야 소금돌로 문질러 주는 마사지예요.\n핫스톤과 비슷하지만 소금돌만의 매끈한 느낌이 있어요.", "en": "Massage with warmed Himalayan salt stones.\nSimilar to hot stones, with the smooth feel of salt stone.", "vi": "Massage bằng đá muối Himalaya được làm ấm.\nGiống đá nóng nhưng có cảm giác mịn của đá muối."}, "Herbal Ball Therapy": {"ko": "따뜻한 허브볼로 찜질하면서 지압과 스트레칭을 함께 해요.\n몸이 무겁고 피곤할 때 좋아요.", "en": "Warm herbal balls combined with acupressure and stretching.\nGood when your body feels heavy and tired.", "vi": "Bóng thảo dược ấm kết hợp ấn huyệt và kéo giãn.\nHợp khi cơ thể nặng nề, mệt mỏi."}, "Ngõ's Signature": {"ko": "응오에서만 받을 수 있는 대표 마사지예요.\n경락 마사지에 타이식 스트레칭을 섞어서 시원하게 풀어 줘요.", "en": "Ngõ's own signature treatment.\nMeridian massage blended with traditional Thai stretching.", "vi": "Liệu pháp độc quyền của Ngõ.\nKết hợp đả thông kinh lạc và kéo căng cơ kiểu Thái."}, "Relaxing Foot Therapy": {"ko": "가볍게 받는 발 마사지예요.\n하루 종일 걸어 다닌 날 짧게 쉬어 가기 좋아요.", "en": "A light foot massage.\nA quick break after a long day on your feet.", "vi": "Massage chân nhẹ nhàng.\nNghỉ ngơi nhanh sau một ngày đi nhiều."}, "Hot Stone Foot Therapy": {"ko": "데운 현무암 돌과 따뜻한 오일로 발을 풀고, 발 혈자리를 눌러 줘요.\n붓고 무거운 다리에 좋아요.", "en": "Heated basalt stones and warm oil on the feet, plus foot acupressure.\nGreat for swollen, heavy legs.", "vi": "Đá Bazan nóng và dầu ấm cho bàn chân, kèm bấm huyệt.\nHợp với chân sưng, nặng."}, "Head, Shoulder & Neck Therapy": {"ko": "머리 · 어깨 · 목만 집중해서 풀어 줘요.\n비행기 · 버스로 오래 앉아 있어 목이 뻐근할 때 좋아요.", "en": "Focused work on the head, shoulders and neck.\nGood after long flights or bus rides.", "vi": "Tập trung vào đầu, vai, cổ.\nHợp sau những chuyến bay, xe dài."}, "Head, Shoulder & Back Therapy": {"ko": "머리 · 어깨 · 등을 집중해서 풀어 줘요.\n전신은 부담스럽고 상체만 시원하게 받고 싶을 때 좋아요.", "en": "Focused work on the head, shoulders and back.\nWhen you want just the upper body done.", "vi": "Tập trung vào đầu, vai, lưng.\nKhi chỉ muốn thư giãn phần thân trên."}, "Eye Relaxation Therapy": {"ko": "눈 주변 혈자리를 눌러 피로를 풀어 줘요.\n화면을 오래 보거나 잠을 설쳤을 때 좋아요.", "en": "Acupressure around the eyes to ease fatigue.\nGood after long screen time or a bad night's sleep.", "vi": "Ấn huyệt vùng mắt giúp giảm mỏi.\nHợp khi nhìn màn hình lâu hoặc ngủ không ngon."}, "Hair & Scalp Care": {"ko": "두피와 머리카락을 깨끗이 씻고 영양을 채워 줘요.\n더위에 땀을 많이 흘린 날 개운하게 마무리하기 좋아요.", "en": "Cleanses and nourishes the scalp and hair.\nA fresh finish on a hot, sweaty day.", "vi": "Làm sạch và nuôi dưỡng tóc, da đầu.\nKết thúc sảng khoái sau một ngày nóng."}, "Natural Skin Care": {"ko": "자연에 가까운 재료로 순하게 하는 기본 얼굴 관리예요.\n피부가 예민해도 부담 없이 받기 좋아요.", "en": "A gentle basic facial with natural ingredients.\nEasy on sensitive skin.", "vi": "Chăm sóc da cơ bản, nhẹ nhàng với nguyên liệu thiên nhiên.\nPhù hợp cả da nhạy cảm."}, "Fresh Oxygen Facial": {"ko": "산소로 피부 속까지 깨끗하게 해 주는 얼굴 관리예요.\n트러블이 걱정되거나 피부가 답답할 때 좋아요.", "en": "An oxygen facial for deep cleansing.\nGood when your skin feels congested or breakout-prone.", "vi": "Liệu pháp oxy làm sạch sâu.\nHợp khi da bí, dễ nổi mụn."}, "Natural Seaweed Brightening": {"ko": "해조 성분으로 피부를 다시 채우고 톤을 밝혀 주는 관리예요.\n피부를 부드럽고 환하게 하고 싶을 때 좋아요.", "en": "Seaweed-based care to renew skin and brighten tone.\nFor softer, brighter-looking skin.", "vi": "Chăm sóc bằng tảo giúp tái tạo và làm sáng da.\nCho làn da mềm mịn, tươi sáng."}, "Intensive Linseed Moisturizing": {"ko": "오메가3가 풍부한 아마씨 성분으로 수분과 영양을 채워 줘요.\n햇볕과 에어컨에 건조해진 피부에 좋아요.", "en": "Linseed, rich in omega-3, for deep moisture and nourishment.\nGood for skin dried out by sun and air-conditioning.", "vi": "Hạt lanh giàu omega-3 cấp ẩm và dưỡng chất.\nHợp với da khô do nắng và máy lạnh."}, "Lingzhi Rejuvenation": {"ko": "영지 성분으로 잔주름과 탄력을 챙기는 관리예요.\n피부에 생기가 없을 때 좋아요.", "en": "Lingzhi mushroom care for fine lines and firmness.\nGood when your skin looks tired.", "vi": "Linh chi giúp cải thiện nếp nhăn, độ săn chắc.\nHợp khi da thiếu sức sống."}, "Collagen & 24K Gold Facial": {"ko": "콜라겐과 24K 금 성분을 쓰는 응오의 가장 고급 얼굴 관리예요.\n탄력과 피부결을 함께 챙기고 싶을 때 좋아요.", "en": "Ngõ's premium facial with collagen and 24K gold.\nFor firmness and smoother texture.", "vi": "Liệu pháp cao cấp với Collagen và vàng 24K.\nCho độ săn chắc và làn da mịn hơn."}, "Body Cleansing Scrub": {"ko": "쌀겨 · 미네랄 소금 · 과일산으로 전신 각질을 벗겨 줘요.\n마사지 전에 받으면 오일이 더 잘 스며들어요.", "en": "Full-body scrub with rice bran, mineral salt and fruit acids.\nHave it before a massage so the oil absorbs better.", "vi": "Tẩy tế bào chết toàn thân với cám gạo, muối khoáng, acid trái cây.\nLàm trước khi massage để dầu thấm tốt hơn."}, "Body Nourishing Wrap": {"ko": "천연 재료를 전신에 바르고 감싸서 영양을 깊이 채워 줘요.\n스크럽과 같이 받으면 피부가 한층 매끈해져요.", "en": "A full-body wrap with natural ingredients for deep nourishment.\nPair it with a scrub for extra-smooth skin.", "vi": "Ủ dưỡng toàn thân với nguyên liệu thiên nhiên.\nKết hợp tẩy tế bào chết để da mịn hơn."}, "Red Dao Herbal Bath": {"ko": "다오족 전통 약초 잎을 우린 물에 몸을 담가요.\n몸이 따뜻해지고 개운해져서, 특히 여성분들이 많이 찾아요.", "en": "Soak in water infused with traditional Red Dao herbal leaves.\nWarming and refreshing — especially popular with women.", "vi": "Ngâm bồn lá Dao đỏ truyền thống.\nLàm ấm và sảng khoái — đặc biệt tốt cho phụ nữ."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'ngo-massage-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- swan-spa · 10종
with t as (select $j${"Signature Basic": {"ko": "스완의 대표 코스예요.\n머리 마사지로 시작해서 아로마 · 핫스톤 전신 마사지, 목 · 어깨 케어까지 한 번에 받아요.\n처음 와서 뭘 받을지 모르겠다면 이걸로 고르면 돼요.", "en": "Swan's signature course.\nStarts with a head massage, then aroma & hot-stone body massage and neck & shoulder care.\nNot sure what to pick? Start here.", "vi": "Liệu trình đặc trưng của Swan.\nMassage đầu, sau đó massage toàn thân với tinh dầu & đá nóng, chăm sóc cổ vai.\nChưa biết chọn gì thì chọn gói này."}, "Signature Basic + Shampoo": {"ko": "시그니처 기본 코스에 샴푸 · 헤어 케어를 더했어요.\n공항 가기 전이나 체크아웃 뒤 머리까지 개운하게 정리하고 싶을 때 좋아요.", "en": "The signature course plus shampoo and hair care.\nGreat before your flight or after check-out.", "vi": "Liệu trình đặc trưng kèm gội đầu & chăm sóc tóc.\nHợp trước giờ bay hoặc sau khi trả phòng."}, "Aroma Body Massage": {"ko": "머리 마사지 뒤에 아로마 오일과 핫스톤으로 전신을 풀어 주고, 목 · 어깨를 마무리해요.\n따뜻하고 부드러운 마사지를 원할 때 좋아요.", "en": "Head massage, then aroma oil and hot stones all over, finishing with neck & shoulders.\nFor a warm, soft massage.", "vi": "Massage đầu, sau đó toàn thân với tinh dầu & đá nóng, kết thúc ở cổ vai.\nCho một buổi massage ấm áp, nhẹ nhàng."}, "Foot Massage": {"ko": "발 각질 정리와 발 마사지에 머리 마사지까지 포함돼 있어요.\n많이 걸은 날, 짧게 받고 다시 다니기 좋아요.", "en": "Foot scrub and foot massage, with a head massage included.\nGreat for a quick reset after lots of walking.", "vi": "Tẩy da chết chân, massage chân, kèm massage đầu.\nThư giãn nhanh sau khi đi bộ nhiều."}, "Four Hands Massage": {"ko": "관리사 두 명이 동시에 마사지해요.\n짧은 시간에 몸 전체가 한꺼번에 풀려서 특별한 경험을 원할 때 좋아요.\n커플이라면 VIP 커플룸(추가 요금)도 물어봐 드려요.", "en": "Two therapists work on you at the same time.\nYour whole body relaxes at once — a special treat.\nFor couples, we can ask about the VIP couple room (extra charge).", "vi": "Hai kỹ thuật viên massage cùng lúc.\nToàn thân được thư giãn cùng lúc — một trải nghiệm đặc biệt.\nCặp đôi có thể hỏi phòng VIP (phụ thu)."}, "Kids Massage": {"ko": "아이를 위한 순한 마사지예요.\n부모님이 마사지 받는 동안 아이도 같이 쉬어 갈 수 있어요.", "en": "A gentle massage for kids.\nThe little ones can relax too while parents get their treatment.", "vi": "Massage nhẹ nhàng cho bé.\nBé cũng được thư giãn khi bố mẹ massage."}, "Hair Wash & Hair Care": {"ko": "샴푸와 헤어 케어예요.\n단독으로 받을 수 있는지는 예약할 때 확인해 드려요.", "en": "Shampoo and hair care.\nWe'll check whether it can be booked on its own.", "vi": "Gội đầu & chăm sóc tóc.\nChúng tôi sẽ xác nhận có đặt riêng được không."}, "Facial Care": {"ko": "30분 얼굴 관리예요. 다른 코스에 더해서 받는 추가 메뉴예요.\n단독으로 받을 수 있는지는 예약할 때 확인해 드려요.", "en": "A 30-minute facial, added to another course.\nWe'll check whether it can be booked on its own.", "vi": "Chăm sóc da mặt 30 phút, thêm vào liệu trình khác.\nChúng tôi sẽ xác nhận có đặt riêng được không."}, "Body Massage": {"ko": "30분 바디 마사지예요. 다른 코스에 더해서 시간을 늘리는 추가 메뉴예요.\n단독으로 받을 수 있는지는 예약할 때 확인해 드려요.", "en": "A 30-minute body massage to extend another course.\nWe'll check whether it can be booked on its own.", "vi": "Massage toàn thân 30 phút để kéo dài liệu trình khác.\nChúng tôi sẽ xác nhận có đặt riêng được không."}, "Foot Massage (short)": {"ko": "30분 발 마사지예요. 다른 코스에 더해서 받는 추가 메뉴예요.\n단독으로 받을 수 있는지는 예약할 때 확인해 드려요.", "en": "A 30-minute foot massage, added to another course.\nWe'll check whether it can be booked on its own.", "vi": "Massage chân 30 phút, thêm vào liệu trình khác.\nChúng tôi sẽ xác nhận có đặt riêng được không."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'swan-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- golden-lotus-spa · 5종
with t as (select $j${"VIP Golden Lotus": {"ko": "골든 로터스의 가장 좋은 코스예요.\nVIP 개인실에서 프랑스 아로마 오일 마사지를 받고, 발 소금 스크럽 · 얼굴 팩까지 해 줘요.\n샤워 · 열대 과일 · 음료가 포함돼 있어요.", "en": "Golden Lotus's top course.\nFrench aroma oil massage in a VIP private room, with a foot salt scrub and face mask.\nShower, tropical fruit and drinks included.", "vi": "Gói cao cấp nhất của Golden Lotus.\nMassage tinh dầu Pháp trong phòng VIP riêng, kèm tẩy da chết chân bằng muối và đắp mặt nạ.\nBao gồm tắm, trái cây nhiệt đới và đồ uống."}, "Sauna + foot massage": {"ko": "사우나로 몸을 데운 뒤 편한 의자에서 발 마사지를 받아요.\n건식 사우나 · 스팀 · 냉온 자쿠지 같은 시설은 이용 범위를 예약할 때 확인해 드려요.", "en": "Warm up in the sauna, then a foot massage in a comfy armchair.\nWe'll confirm which facilities (dry sauna, steam, hot & cold jacuzzi) are included when you book.", "vi": "Xông hơi làm ấm cơ thể, sau đó massage chân trên ghế bành.\nCác tiện ích (xông khô, xông ướt, bể sục nóng lạnh) sẽ được xác nhận khi đặt lịch."}, "Full-body massage": {"ko": "머리부터 발끝까지 전신을 풀어 주는 기본 마사지예요.\n23년째 운영해 온 곳이에요.", "en": "A head-to-toe full-body massage.\nA spa that has been running for 23 years.", "vi": "Massage toàn thân từ đầu đến chân.\nSpa đã hoạt động 23 năm."}, "Oil massage": {"ko": "오일을 바르고 부드럽게 쓸어 주는 전신 마사지예요.\n세게 누르는 것보다 편하게 쉬고 싶을 때 좋아요.", "en": "A smooth full-body oil massage.\nFor relaxing rather than strong pressure.", "vi": "Massage toàn thân với dầu, nhẹ nhàng.\nDành cho người muốn thư giãn hơn là lực mạnh."}, "Facial massage": {"ko": "클렌징 · 스팀 · 마사지로 짧게 받는 얼굴 관리예요.\n햇볕에 지친 얼굴을 개운하게 정리해 줘요.", "en": "A quick facial with cleansing, steam and massage.\nFreshens up sun-tired skin.", "vi": "Chăm sóc da mặt nhanh: làm sạch, xông hơi, massage.\nGiúp da mặt tươi tỉnh sau nắng."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'golden-lotus-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- la-belle-spa · 37종
with t as (select $j${"La Belle Vie Unique Treatment": {"ko": "데운 돌과 대나무를 함께 쓰는 라벨비 대표 코스예요.\n90분이면 생과일주스와 허브 스팀, 120분이면 식사까지 무료로 줘요.", "en": "La Belle Vie's signature course with warm stones and bamboo.\n90': fresh juice and herbal steam included; 120': a free meal too.", "vi": "Liệu trình đặc trưng với đá nóng và ống tre.\n90 phút: tặng nước ép và xông hơi thảo dược; 120 phút: tặng thêm bữa ăn."}, "La Belle Vie Gorgeous Treatment": {"ko": "돌 · 대나무 · 허브를 모두 쓰는 한 단계 위 코스예요.\n90분이면 주스와 스팀, 120분이면 식사와 20분 얼굴 관리까지 무료예요.", "en": "A step up — stones, bamboo and herbs together.\n90': juice and steam; 120': a meal plus a 20-minute facial, free.", "vi": "Cao cấp hơn — đá, ống tre và thảo dược.\n90 phút: nước ép và xông hơi; 120 phút: thêm bữa ăn và 20 phút chăm sóc da mặt."}, "Judo Bamboo & Hot Stone Therapy": {"ko": "오일 없이 하는 유도식 테라피에 대나무 · 핫스톤을 더했어요.\n오일이 싫거나 옷을 입고 받고 싶은 분께 맞아요.", "en": "Oil-free judo-style therapy with bamboo and hot stones.\nGood if you'd rather skip oil.", "vi": "Trị liệu kiểu judo không dầu, kết hợp ống tre và đá nóng.\nHợp với người không thích dầu."}, "Luxury Vietnamese Traditional massage": {"ko": "베트남 전통 마사지에 딥티슈와 스트레칭을 더한 코스예요.\n뭉친 곳을 확실히 풀고 싶을 때 좋아요.", "en": "Vietnamese traditional massage plus deep tissue and stretching.\nFor really working out knots.", "vi": "Massage truyền thống Việt Nam kết hợp deep tissue và kéo giãn.\nGiải tỏa các điểm căng cứng."}, "Luxury Four Hands massage": {"ko": "관리사 두 명이 동시에 마사지해요.\n짧은 시간에 몸 전체가 한꺼번에 풀려요.", "en": "Two therapists at the same time.\nYour whole body relaxes at once.", "vi": "Hai kỹ thuật viên cùng lúc.\nToàn thân được thư giãn cùng lúc."}, "Gorgeous Four Hands Massage": {"ko": "관리사 두 명이 대나무 · 핫스톤으로 동시에 풀어 줘요.\n포핸즈에 도구까지 더해 더 시원해요.", "en": "Two therapists working with bamboo and hot stones.\nFour hands plus tools for a deeper release.", "vi": "Hai kỹ thuật viên với ống tre và đá nóng.\nBốn tay cộng dụng cụ để thư giãn sâu hơn."}, "La Belle Vie Four Hands Massage": {"ko": "관리사 두 명이 대나무 · 핫스톤 · 허브를 모두 써요.\n120분이면 공항 편도 이동이 무료예요.", "en": "Two therapists with bamboo, hot stones and herbs.\n120': free one-way airport transfer.", "vi": "Hai kỹ thuật viên với ống tre, đá nóng và thảo dược.\n120 phút: miễn phí đưa đón sân bay một chiều."}, "Imperial Balance Therapy": {"ko": "유도식 테라피에 타이 스트레칭을 섞었어요.\n몸이 뻣뻣하고 자세가 무너진 느낌일 때 좋아요.", "en": "Judo-style therapy blended with Thai stretching.\nGood when you feel stiff and out of alignment.", "vi": "Trị liệu kiểu judo kết hợp kéo giãn Thái.\nHợp khi cơ thể cứng, mất cân bằng."}, "Elite Recovery Therapy": {"ko": "유도식 테라피에 따뜻한 허브 밤을 더한 회복 코스예요.\n120분이면 공항 편도 이동이 무료예요.", "en": "A recovery course: judo-style therapy with warm herbal balm.\n120': free one-way airport transfer.", "vi": "Liệu trình phục hồi: trị liệu kiểu judo với cao thảo dược ấm.\n120 phút: miễn phí đưa đón sân bay một chiều."}, "Judo Hattori Takuma Therapy": {"ko": "엉덩이 · 척추 · 날개뼈 · 사타구니 쪽을 집중해서 풀어 줘요.\n오래 앉아 있거나 많이 걸어서 골반 주변이 뻐근할 때 좋아요.", "en": "Focuses on the glutes, spine, shoulder blades and groin.\nGood for a tight hip area after long sitting or walking.", "vi": "Tập trung vào mông, cột sống, xương bả vai và háng.\nHợp khi vùng hông căng cứng do ngồi hoặc đi lâu."}, "Bioelectric Massage": {"ko": "생체 전기 방식과 동양 의학 기법을 섞은 마사지예요.\n다른 곳에서 받기 어려운 색다른 마사지를 원할 때 좋아요.", "en": "Bioelectric method blended with oriental medicine techniques.\nFor something you won't find everywhere.", "vi": "Phương pháp điện sinh học kết hợp kỹ thuật đông y.\nMột trải nghiệm khác biệt."}, "La Belle Vie Signature Bamboo massage": {"ko": "따뜻하게 데운 대나무로 깊게 풀어 주는 라벨비 시그니처예요.\n손보다 넓고 고르게 눌러 줘서 시원해요.", "en": "La Belle Vie's signature — warm bamboo with deep tissue.\nWide, even pressure that feels great.", "vi": "Đặc trưng của La Belle Vie — ống tre ấm kết hợp deep tissue.\nLực đều, rộng, rất dễ chịu."}, "Signature massage": {"ko": "진행 순서\n① 허브 족욕\n② 오일 마사지\n③ 타이 허브볼 찜질\n④ 베트남 헤드 마사지\n\n여러 가지를 조금씩 다 받아 보고 싶을 때 좋아요.", "en": "How it goes\n① Herbal foot ritual\n② Oil massage\n③ Thai herbal compress\n④ Vietnamese head massage\n\nA little of everything.", "vi": "Quy trình\n① Ngâm chân thảo dược\n② Massage dầu\n③ Chườm bóng thảo dược Thái\n④ Massage đầu kiểu Việt\n\nMỗi thứ một chút."}, "Royal Matrix Massage": {"ko": "관리사 네 명이 함께 하는 라벨비의 가장 특별한 코스예요.\n허브 찜질 · 대나무 · 핫스톤을 쓰고 식사도 포함돼요.\n90분이면 공항 편도 이동이 무료예요.", "en": "La Belle Vie's most special course — four therapists at once.\nHerbal compress, bamboo and hot stones, with a meal included.\n90': free one-way airport transfer.", "vi": "Liệu trình đặc biệt nhất — bốn kỹ thuật viên cùng lúc.\nChườm thảo dược, ống tre, đá nóng, kèm bữa ăn.\n90 phút: miễn phí đưa đón sân bay một chiều."}, "Hot Stone Therapy": {"ko": "데운 돌로 근육을 깊게 풀어 주는 마사지예요.\n90분이면 스무디, 120분이면 식사가 무료예요.", "en": "Heated stones to release deep muscles.\n90': free smoothie; 120': free meal.", "vi": "Đá nóng giúp thư giãn sâu cơ bắp.\n90 phút: tặng sinh tố; 120 phút: tặng bữa ăn."}, "Asian Blend massage": {"ko": "타이 · 베트남 · 시아추(일본식 지압)를 섞은 마사지예요.\n엄지 · 팔꿈치로 누르고 스트레칭을 해 줘서 세게 받고 싶은 분께 맞아요.", "en": "A blend of Thai, Vietnamese and shiatsu.\nThumbs, elbows and stretches — for those who like it firm.", "vi": "Kết hợp massage Thái, Việt và shiatsu.\nDùng ngón cái, khuỷu tay và kéo giãn — hợp với người thích lực mạnh."}, "Traditional Vietnamese massage": {"ko": "베트남 전통 지압에 아로마 오일을 더한 마사지예요.\n베트남에 왔으니 한 번은 받아 볼 만해요.", "en": "Vietnamese pressure-point massage with aroma oil.\nWorth trying once while you're in Vietnam.", "vi": "Massage bấm huyệt truyền thống Việt Nam với tinh dầu."}, "Traditional Thai massage": {"ko": "오일 없이 지압과 스트레칭으로 풀어 주는 타이 마사지예요.\n몸이 뻣뻣할 때 좋아요.", "en": "Oil-free Thai massage with pressure and stretching.\nGreat when you feel stiff.", "vi": "Massage Thái không dầu, bấm huyệt và kéo giãn.\nHợp khi cơ thể cứng mỏi."}, "Aromatherapy": {"ko": "4가지 블렌딩 오일 중 하나를 골라서 받아요.\n압은 약하게~중간이라 편하게 쉬고 싶을 때 좋아요.", "en": "Choose one of four blended oils.\nLight to medium pressure — for pure relaxation.", "vi": "Chọn một trong bốn loại tinh dầu pha.\nLực nhẹ đến vừa — để thư giãn."}, "The charm of pregnant Treatment": {"ko": "임신 중인 분을 위한 마사지예요. 천연 오일과 따뜻한 돌을 써요.\n임신 주수는 예약할 때 알려 주세요.", "en": "A prenatal massage with natural oils and warm stones.\nPlease tell us how many weeks along you are when booking.", "vi": "Massage cho mẹ bầu với dầu thiên nhiên và đá ấm.\nVui lòng cho biết tuần thai khi đặt lịch."}, "Children Care Therapy": {"ko": "아이를 위한 허브 오일 마사지예요.\n부모님이 받는 동안 아이도 같이 쉬어 갈 수 있어요.", "en": "A herbal-oil massage for children.\nKids can relax too while parents get their treatment.", "vi": "Massage tinh dầu thảo dược cho bé.\nBé cũng được thư giãn khi bố mẹ massage."}, "Back - Shoulder - Head Therapy": {"ko": "타이 · 딥티슈 기법으로 등 · 어깨 · 목을 집중해서 풀어 줘요.\n상체만 시원하게 받고 싶을 때 좋아요.", "en": "Thai and deep-tissue work on the back, shoulders and neck.\nWhen you want just the upper body done.", "vi": "Kỹ thuật Thái và deep tissue cho lưng, vai, cổ.\nKhi chỉ muốn thư giãn phần thân trên."}, "Stones Back massage": {"ko": "데운 돌로 등을 집중해서 풀어 줘요.\n짧은 시간에 등을 따뜻하게 풀고 싶을 때 좋아요.", "en": "Heated stones focused on the back.\nA quick, warm back release.", "vi": "Đá nóng tập trung vào lưng.\nThư giãn lưng nhanh và ấm."}, "Bamboo back massage": {"ko": "대나무와 허브볼로 등을 풀고, 베트남 헤드 마사지로 마무리해요.", "en": "Bamboo and herbal compress on the back, finishing with a Vietnamese head massage.", "vi": "Ống tre và bóng thảo dược cho lưng, kết thúc bằng massage đầu kiểu Việt."}, "Lux Unique Back – Shoulder – Head": {"ko": "데운 돌과 대나무로 머리 · 어깨 · 등을 풀어 줘요.\n대표 코스(유니크)의 상체 버전이에요.", "en": "Warm stones and bamboo on the head, shoulders and back.\nThe upper-body version of the Unique course.", "vi": "Đá ấm và ống tre cho đầu, vai, lưng.\nPhiên bản phần thân trên của Unique."}, "Gorgeous Treatment Back – Shoulder – Head": {"ko": "돌 · 대나무 · 허브로 머리 · 어깨 · 등을 풀어 줘요.\n고저스 코스의 상체 버전이에요.", "en": "Stones, bamboo and herbs on the head, shoulders and back.\nThe upper-body version of the Gorgeous course.", "vi": "Đá, ống tre và thảo dược cho đầu, vai, lưng.\nPhiên bản phần thân trên của Gorgeous."}, "Bioelectric Back Treatment": {"ko": "생체 전기 방식으로 등을 관리해요.\n등이 자주 뭉치는 분께 색다른 선택이에요.", "en": "Bioelectric care for the back.\nA different option if your back tightens up often.", "vi": "Chăm sóc lưng bằng phương pháp điện sinh học.\nLựa chọn khác biệt cho người hay mỏi lưng."}, "Bioelectric Herbal Back massage": {"ko": "생체 전기 방식에 허브볼 찜질을 더하고, 베트남 헤드 마사지로 마무리해요.", "en": "Bioelectric back care with herbal compress, finishing with a Vietnamese head massage.", "vi": "Điện sinh học kết hợp chườm thảo dược cho lưng, kết thúc bằng massage đầu."}, "Vietnamese Head massage": {"ko": "베트남식으로 머리를 눌러 주고 풀어 주는 마사지예요.\n두통이 있거나 머리가 무거울 때 좋아요.", "en": "A Vietnamese-style head massage.\nGood when your head feels heavy.", "vi": "Massage đầu kiểu Việt Nam.\nHợp khi đầu nặng, căng thẳng."}, "Herbal Steam": {"ko": "허브를 넣은 스팀 사우나예요.\n마사지 전에 하면 몸이 미리 풀려서 더 좋아요.", "en": "An herbal steam sauna.\nBest before a massage to warm up.", "vi": "Xông hơi thảo dược.\nTốt nhất trước khi massage."}, "Foot Reflexology": {"ko": "발바닥 반사구를 눌러 주는 발 마사지예요.\n많이 걸은 날 붓기를 풀기 좋아요.", "en": "Pressure-point foot reflexology.\nGreat for tired, swollen feet.", "vi": "Bấm huyệt phản xạ bàn chân.\nHợp với chân mỏi, sưng."}, "Luxury Foot massage": {"ko": "데운 돌과 대나무를 쓰고 발 반사 마사지까지 해 줘요.\n일반 발 마사지보다 한 단계 더 시원해요.", "en": "Warm stones and bamboo plus reflexology.\nA step up from a regular foot massage.", "vi": "Đá ấm, ống tre kèm bấm huyệt chân.\nCao cấp hơn massage chân thông thường."}, "Bioelectric Foot massage": {"ko": "생체 전기 방식과 대나무에 발 반사 마사지를 더했어요.", "en": "Bioelectric method and bamboo with foot reflexology.", "vi": "Điện sinh học, ống tre kèm bấm huyệt chân."}, "Oat Milk Moisturizing Body Scrub": {"ko": "꿀 · 허브 · 쌀우유로 각질을 정리하고 촉촉하게 채워 줘요.\n건조한 피부에 좋아요.", "en": "Honey, herbs and rice milk to exfoliate and moisturize.\nGood for dry skin.", "vi": "Mật ong, thảo dược và sữa gạo tẩy tế bào chết và dưỡng ẩm.\nHợp với da khô."}, "Green Tea Scrub": {"ko": "녹차로 각질을 정리해서 칙칙한 피부 톤을 밝혀 줘요.", "en": "A green tea scrub to brighten dull skin.", "vi": "Tẩy tế bào chết bằng trà xanh, giúp da sáng hơn."}, "Dead sea - Salt Scrub": {"ko": "사해 소금으로 깊이 각질을 벗기고 미네랄을 채워 줘요.\n피부결을 매끈하게 하고 싶을 때 좋아요.", "en": "Dead Sea salt for deep exfoliation and minerals.\nFor smoother skin texture.", "vi": "Muối Biển Chết tẩy tế bào chết sâu, bổ sung khoáng chất.\nCho làn da mịn màng."}, "Vietnamese Coconut Scrub": {"ko": "코코넛으로 순하게 각질을 정리해요.\n피부가 예민해도 부담 없어요.", "en": "A gentle coconut scrub.\nEasy on sensitive skin.", "vi": "Tẩy tế bào chết nhẹ nhàng bằng dừa.\nPhù hợp cả da nhạy cảm."}}$j$::jsonb as d)
update public.shops s
   set data = jsonb_set(s.data, '{menu}', (
         select jsonb_agg(case when t.d ? (m->'name'->>'en') then m || jsonb_build_object('more', t.d->(m->'name'->>'en')) else m end order by o)
           from jsonb_array_elements(s.data->'menu') with ordinality x(m, o), t))
 where s.id = 'la-belle-spa' and jsonb_typeof(s.data->'menu') = 'array';

-- 확인: 업체별 자세히 보기가 붙은 메뉴 수
select id, jsonb_array_length(data->'menu') as menus,
       (select count(*) from jsonb_array_elements(data->'menu') m where m ? 'more') as with_more
  from public.shops where id in ('ngo-massage-spa', 'swan-spa', 'golden-lotus-spa', 'la-belle-spa') order by id;

-- ===============================================================
-- universe68: 🕒 닥터 꽝뚜언 성형외과 (dr-quang-tuan) — 요일별 진료시간 · 점심시간 · 주소 정리 (2026-11-28)
--  · 진료: 월~금 07:00~12:00 / 13:00~16:30 (점심 12:00~13:00 휴진) · 토 07:00~12:00 (오전만) · 일 휴진
--  · 새 기능 shop.hours (요일별 여러 칸) — 손님 화면 영업시간 · '지금 진료 중' · 예약 가능 시간에 그대로 써요
--  · open / close / closed 도 맞춰 둬요 (목록 · 정렬용: 07:00 ~ 16:30 · 일요일 휴무)
--  · 주소: 3 đường số 17A 는 시티 국제병원(City International Hospital · CIH) 주소예요 → 병원 이름을 앞에 붙여요
--  · 바꾸기 전 값은 shop_sources.crawled.before_u68 에 백업
--  ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5) 해 주세요
-- ===============================================================
insert into public.shop_sources (shop_id, crawled)
select 'dr-quang-tuan', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'dr-quang-tuan');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u68',
         jsonb_build_object('hours', s.data->'hours', 'open', s.data->'open', 'close', s.data->'close', 'closed', s.data->'closed', 'address', s.data->'address'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'dr-quang-tuan'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u68');

update public.shops
   set data = data || '{
     "hours": {
       "1": [["07:00", "12:00"], ["13:00", "16:30"]],
       "2": [["07:00", "12:00"], ["13:00", "16:30"]],
       "3": [["07:00", "12:00"], ["13:00", "16:30"]],
       "4": [["07:00", "12:00"], ["13:00", "16:30"]],
       "5": [["07:00", "12:00"], ["13:00", "16:30"]],
       "6": [["07:00", "12:00"]]
     },
     "open": "07:00", "close": "16:30", "closed": [0],
     "address": {
       "ko": "시티 국제병원 (City International Hospital) · 3 đường số 17A, Bình Trị Đông B, TP. Hồ Chí Minh (AEON MALL 빈탄 옆)",
       "en": "City International Hospital · 3 Street No. 17A, Binh Tri Dong B, Ho Chi Minh City (next to AEON MALL Binh Tan)",
       "vi": "Bệnh viện Quốc tế City · Số 3 đường số 17A, Bình Trị Đông B, TP. Hồ Chí Minh (cạnh AEON MALL Bình Tân)"
     }
   }'::jsonb
 where id = 'dr-quang-tuan';

select id, data->'hours' as hours, data->>'open' as open, data->>'close' as close, data->'closed' as closed from public.shops where id = 'dr-quang-tuan';

-- ===============================================================
-- universe69: 📌 '방문 전 참고사항' (shop.notice) — 닥터 꽝뚜언 성형외과
--  · 새 칸: 업체 편집 → 소개 → '📌 방문 전 참고사항' (한국어 · 영어 · 베트남어) · 비우면 안 나와요
--  · 손님 화면: 영업시간 · 지도 바로 아래 파란 칸
--  · 여러 번 실행해도 같아요 · ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5)
-- ===============================================================
update public.shops
   set data = data || jsonb_build_object('notice', jsonb_build_object(
     'ko', E'닥터 꽝뚜언 원장님은 호치민(시티 국제병원 · 협력 클리닉)과 하노이(박하 국제병원)를 오가며 수술과 상담을 해요.\n병원 운영 시간이라도 원장님 수술 일정에 따라 당일 현장 상담이 어려울 수 있어요.\n방문할 날짜와 시간을 먼저 예약하고 오시는 게 가장 정확해요.',
     'en', E'Dr. Quang Tuan works between Ho Chi Minh City (City International Hospital and partner clinics) and Hanoi (Bac Ha International Hospital).\nEven during opening hours, a same-day walk-in consultation may not be possible because of his surgery schedule.\nPlease book your visit date and time in advance.',
     'vi', E'Bác sĩ Quang Tuấn làm việc luân phiên tại TP. Hồ Chí Minh (Bệnh viện Quốc tế City và phòng khám liên kết) và Hà Nội (Bệnh viện Quốc tế Bắc Hà).\nDù trong giờ hoạt động, có thể không tư vấn trực tiếp trong ngày do lịch phẫu thuật của bác sĩ.\nVui lòng đặt lịch ngày giờ đến trước.'))
 where id = 'dr-quang-tuan';

select id, data->'notice'->>'ko' as notice from public.shops where id = 'dr-quang-tuan';
-- ===============================================================
-- universe70: 🏥 닥터 탄호아 (dr-thanh-hoa) → 닥터 후인 탄 호아 · JW 한국병원 (2026-11-28)
--  출처: JW 병원 공식 의료진 소개 (benhvienjw.vn/en/doctor-profile/dr-huynh-thanh-hoa-…) + 대표님 조사 (진료시간)
--  · 이름 · 주소(1군 JW 병원) · 정확한 좌표 · 구글 지도(JW 병원과 같은 장소) · 요일별 진료시간 · 소개 · 태그 · 메뉴 · 방문 전 참고사항
--  · 의료 광고가 되지 않게 '잘한다 · 안전하다' 같은 말은 빼고 사실만 써요 · 전화번호는 넣지 않아요 (예약은 엉클데이로)
--  · 바꾸기 전 값은 shop_sources.crawled.before_u70 에 통째로 백업
--  ⚠️ 실행 뒤 열어 둔 관리자 화면은 새로고침(F5) 해 주세요
-- ===============================================================
insert into public.shop_sources (shop_id, crawled)
select 'dr-thanh-hoa', '{}'::jsonb where not exists (select 1 from public.shop_sources where shop_id = 'dr-thanh-hoa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u70', s.data)
  from public.shops s
 where s.id = src.shop_id and s.id = 'dr-thanh-hoa'
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u70');

update public.shops
   set data = (data - 'geoApprox') || $j${
     "name": {"ko": "닥터 후인 탄 호아 (JW 한국병원)", "en": "Dr. Huynh Thanh Hoa (JW Korea Hospital)", "vi": "ThS.BS. Huỳnh Thanh Hòa (Bệnh viện JW Hàn Quốc)"},
     "address": {
       "ko": "JW 한국병원 · 44–50 Tôn Thất Tùng, Bến Thành, Quận 1, TP. Hồ Chí Minh",
       "en": "JW Korea Hospital · 44–50 Ton That Tung, Ben Thanh, District 1, Ho Chi Minh City",
       "vi": "Bệnh viện JW Hàn Quốc · 44–50 Tôn Thất Tùng, Bến Thành, Quận 1, TP. Hồ Chí Minh"},
     "geo": [10.769773, 106.689188],
     "gplace": "ChIJ6do8IT0vdTERXCEtpaeSgRI",
     "hours": {"1": [["08:00", "18:00"]], "2": [["08:00", "18:00"]], "3": [["08:00", "18:00"]], "4": [["08:00", "18:00"]], "5": [["08:00", "18:00"]], "6": [["08:00", "17:00"]], "0": [["08:00", "12:00"]]},
     "open": "08:00", "close": "18:00", "closed": [],
     "staffLangs": ["vi", "en"],
     "desc": {
       "ko": "호치민 1군 JW 한국병원에서 진료하는 성형외과 전문의예요 (석사 · 1급 전문의).\n성형 · 미용외과와 종양외과를 함께 보고, 가슴 성형 · 눈 성형 · 안면 · 목 거상을 해요.\n개인 의원이 아니라 JW 병원 안의 수술실과 마취과에서 수술해요.",
       "en": "A plastic surgeon (MSc, Specialist Level I) practising at JW Korea Hospital in District 1, Ho Chi Minh City.\nCovers aesthetic and oncologic surgery — breast augmentation, eyelid surgery, face and neck lifts.\nSurgery is done in JW Hospital's own operating rooms with its anaesthesia team, not in a private clinic.",
       "vi": "Bác sĩ phẫu thuật thẩm mỹ (ThS.BS.CKI) làm việc tại Bệnh viện JW Hàn Quốc, Quận 1, TP. Hồ Chí Minh.\nThực hiện phẫu thuật thẩm mỹ và ung bướu — nâng ngực, phẫu thuật mắt, căng da mặt và cổ.\nPhẫu thuật tại phòng mổ và khoa gây mê của Bệnh viện JW."},
     "recommend": {"ko": "가슴 성형 · 눈 성형을 큰 병원에서 받고 싶은 분", "en": "Those who want breast or eyelid surgery at a large hospital", "vi": "Người muốn phẫu thuật ngực, mắt tại bệnh viện lớn"},
     "tags": [
       {"ko": "가슴 성형", "en": "Breast surgery", "vi": "Phẫu thuật ngực"},
       {"ko": "눈 성형", "en": "Eyelid surgery", "vi": "Phẫu thuật mắt"},
       {"ko": "안면 · 목 거상", "en": "Face & neck lift", "vi": "Căng da mặt & cổ"},
       {"ko": "1군 JW 한국병원", "en": "JW Korea Hospital, District 1", "vi": "Bệnh viện JW, Quận 1"}],
     "menu": [
       {"min": 30, "price": 0, "name": {"ko": "상담", "en": "Consultation", "vi": "Tư vấn"},
        "desc": {"ko": "원하는 수술 · 비용 · 일정을 먼저 이야기해요", "en": "Talk through the procedure, cost and schedule first", "vi": "Trao đổi trước về phẫu thuật, chi phí và lịch"}},
       {"min": 0, "price": 0, "name": {"ko": "가슴 성형 (보형물)", "en": "Breast augmentation (implants)", "vi": "Nâng ngực (túi độn)"},
        "desc": {"ko": "몸에 맞춰 크기 · 모양을 정해요", "en": "Size and shape planned to your body", "vi": "Kích thước, hình dáng theo cơ thể"},
        "more": {"ko": "병원이 안내하는 방법 두 가지가 있어요.\n① 유선 조직을 보존하는 방법: 풍선 박리기로 보형물 자리를 만들고, 보형물이 손에 닿지 않게 넣는 깔때기를 써요.\n② 내시경 방법: 내시경 카메라와 3D 시뮬레이션으로 보형물을 고르고 자리를 만들어요.\n어떤 방법이 맞는지는 상담 때 정해요.",
                 "en": "The hospital describes two approaches.\n① Glandular tissue preservation: a balloon dissector creates the implant pocket and a no-touch funnel is used to insert the implant.\n② Endoscopic: an endoscopic camera and 3D simulation help choose the implant and create the pocket.\nThe right approach is decided at consultation.",
                 "vi": "Bệnh viện giới thiệu hai phương pháp.\n① Bảo tồn mô tuyến: dùng bóng bóc tách tạo khoang và phễu đặt túi không chạm.\n② Nội soi: camera nội soi và mô phỏng 3D giúp chọn túi và tạo khoang.\nPhương pháp phù hợp sẽ được quyết định khi tư vấn."}},
       {"min": 0, "price": 0, "name": {"ko": "가슴 재수술 상담", "en": "Breast revision consultation", "vi": "Tư vấn sửa ngực"},
        "desc": {"ko": "구형구축 · 보형물 문제 등 재수술 상담", "en": "For capsular contracture, implant issues and other revisions", "vi": "Co thắt bao xơ, sự cố túi độn…"}},
       {"min": 0, "price": 0, "name": {"ko": "눈 성형 (상 · 하안검)", "en": "Eyelid surgery (upper / lower)", "vi": "Phẫu thuật mí (trên / dưới)"},
        "desc": {"ko": "처진 눈꺼풀 · 눈 밑 지방 · 남는 피부 정리", "en": "Drooping lids, under-eye fat and excess skin", "vi": "Mí sụp, bọng mỡ, da thừa"}},
       {"min": 0, "price": 0, "name": {"ko": "안면 · 목 거상", "en": "Face & neck lift", "vi": "Căng da mặt & cổ"},
        "desc": {"ko": "처진 얼굴 · 목 피부와 깊은 주름 상담", "en": "Sagging face and neck skin, deep lines", "vi": "Da mặt, cổ chảy xệ, nếp nhăn sâu"}}
     ],
     "notice": {
       "ko": "원장님 진료와 수술은 모두 1군 JW 한국병원에서 해요.\n수술 일정이 있어 방문 날짜와 시간을 먼저 예약하고 오시는 게 가장 정확해요.\n한국어 통역은 날짜마다 따로 배정돼요. 필요하면 예약할 때 꼭 말씀해 주세요.",
       "en": "All consultations and surgeries take place at JW Korea Hospital in District 1.\nBecause of the surgery schedule, please book your visit date and time in advance.\nA Korean interpreter is arranged per date — let us know when booking if you need one.",
       "vi": "Mọi buổi tư vấn và phẫu thuật đều tại Bệnh viện JW Hàn Quốc, Quận 1.\nDo lịch phẫu thuật, vui lòng đặt lịch ngày giờ đến trước.\nPhiên dịch tiếng Hàn được sắp xếp theo ngày — vui lòng báo khi đặt lịch nếu cần."}
   }$j$::jsonb
 where id = 'dr-thanh-hoa';

select id, data->'name'->>'ko' as name, data->'address'->>'ko' as address, jsonb_array_length(data->'menu') as menus from public.shops where id = 'dr-thanh-hoa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u70' from public.shop_sources src where src.shop_id = s.id and s.id = 'dr-thanh-hoa' and src.crawled ? 'before_u70';
-- ===============================================================
-- universe71: 🔀 같은 병원 두 업체 합치기 — 'JW 코리아 성형외과' + '닥터 후인 탄 호아' → JW 한국병원 하나로 (2026-11-28)
--  · 남는 업체: jw-korea-hospital (이름 → JW 한국병원 성형외과)
--      진료시간 · 정확한 위치 · 소개 · 메뉴 · 태그 · 방문 전 참고사항 · 언어 = universe70 에서 정리한 내용 + 원장님 소개
--      엉덩이 리프팅은 JW 공식 소개에서 확인 전이라 '상담 후 안내'로 남겨요
--  · 숨기는 업체: dr-thanh-hoa (지우지 않아요 · 손님 목록에서만 빠짐)
--      예전 주소(/s/dr-thanh-hoa/ · shop.html#dr-thanh-hoa)로 오면 JW 페이지로 바로 넘어가요 (data.aliases)
--  · 검색어: '탄호아 · 타인호아 · 닥터탄화 …'로 찾아도 JW 가 나오게 옮겨요
--  · 사진: 닥터 탄호아에 올린 사진은 JW 로 옮기고 '보류' + 메모 (예전 주소가 반쩐 병원이라 JW 사진이 맞는지 한 번 봐 주세요)
--  · 바꾸기 전 값은 shop_sources.crawled.before_u71 에 백업 (되돌리기 SQL 은 맨 아래 주석)
--  ⚠️ universe70 을 먼저 실행한 뒤에 실행해 주세요 · 실행 뒤 관리자 화면은 새로고침(F5)
-- ===============================================================

-- 1) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled)
select x, '{}'::jsonb from unnest(array['jw-korea-hospital', 'dr-thanh-hoa']) x
 where not exists (select 1 from public.shop_sources where shop_id = x);
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u71', jsonb_build_object('data', s.data, 'published', s.published))
  from public.shops s
 where s.id = src.shop_id and s.id in ('jw-korea-hospital', 'dr-thanh-hoa')
   and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u71');

-- 2) JW 한국병원 하나로 정리 (대표 사진 · 구글 지도 · 후기 숫자는 그대로)
update public.shops
   set data = (data - 'geoApprox') || $j${
     "name": {"ko": "JW 한국병원 성형외과", "en": "JW Korea Hospital (Plastic Surgery)", "vi": "Bệnh viện JW Hàn Quốc (Phẫu thuật thẩm mỹ)"},
     "address": {
       "ko": "44–50 Tôn Thất Tùng, Bến Thành, Quận 1, TP. Hồ Chí Minh",
       "en": "44–50 Ton That Tung, Ben Thanh, District 1, Ho Chi Minh City",
       "vi": "44–50 Tôn Thất Tùng, Bến Thành, Quận 1, TP. Hồ Chí Minh"},
     "geo": [10.769773, 106.689188],
     "gplace": "ChIJ6do8IT0vdTERXCEtpaeSgRI",
     "aliases": ["dr-thanh-hoa"],
     "hours": {"1": [["08:00", "18:00"]], "2": [["08:00", "18:00"]], "3": [["08:00", "18:00"]], "4": [["08:00", "18:00"]], "5": [["08:00", "18:00"]], "6": [["08:00", "17:00"]], "0": [["08:00", "12:00"]]},
     "open": "08:00", "close": "18:00", "closed": [],
     "staffLangs": ["vi", "en"],
     "desc": {
       "ko": "호치민 1군 벤탄 근처에 있는 JW 한국병원의 성형외과예요.\n가슴 성형 · 눈 성형 · 안면 · 목 거상은 후인 탄 호아 원장(석사 · 1급 전문의)이 맡아요.\n원장님은 성형 · 미용외과와 종양외과를 함께 봐요.\n개인 의원이 아니라 병원 안의 수술실과 마취과에서 수술해요.",
       "en": "The plastic surgery department of JW Korea Hospital, near Ben Thanh in District 1, Ho Chi Minh City.\nBreast, eyelid and face/neck lift surgery is handled by Dr. Huynh Thanh Hoa (MSc, Specialist Level I).\nShe covers both aesthetic and oncologic surgery.\nSurgery is done in the hospital's own operating rooms with its anaesthesia team, not in a private clinic.",
       "vi": "Khoa phẫu thuật thẩm mỹ của Bệnh viện JW Hàn Quốc, gần chợ Bến Thành, Quận 1, TP. Hồ Chí Minh.\nPhẫu thuật ngực, mí mắt, căng da mặt và cổ do ThS.BS.CKI Huỳnh Thanh Hòa phụ trách.\nBác sĩ thực hiện cả phẫu thuật thẩm mỹ và ung bướu.\nPhẫu thuật tại phòng mổ và khoa gây mê của bệnh viện."},
     "recommend": {"ko": "가슴 성형 · 눈 성형을 1군 큰 병원에서 받고 싶은 분", "en": "Those who want breast or eyelid surgery at a large hospital in District 1", "vi": "Người muốn phẫu thuật ngực, mắt tại bệnh viện lớn ở Quận 1"},
     "tags": [
       {"ko": "1군 벤탄 근처", "en": "Near Ben Thanh, District 1", "vi": "Gần Bến Thành, Quận 1"},
       {"ko": "가슴 성형", "en": "Breast surgery", "vi": "Phẫu thuật ngực"},
       {"ko": "눈 성형", "en": "Eyelid surgery", "vi": "Phẫu thuật mắt"},
       {"ko": "안면 · 목 거상", "en": "Face & neck lift", "vi": "Căng da mặt & cổ"},
       {"ko": "후인 탄 호아 원장", "en": "Dr. Huynh Thanh Hoa", "vi": "BS. Huỳnh Thanh Hòa"}],
     "menu": [
       {"min": 30, "price": 0, "name": {"ko": "상담", "en": "Consultation", "vi": "Tư vấn"},
        "desc": {"ko": "원하는 수술 · 비용 · 일정을 먼저 이야기해요", "en": "Talk through the procedure, cost and schedule first", "vi": "Trao đổi trước về phẫu thuật, chi phí và lịch"}},
       {"min": 0, "price": 0, "name": {"ko": "가슴 성형 (보형물)", "en": "Breast augmentation (implants)", "vi": "Nâng ngực (túi độn)"},
        "desc": {"ko": "몸에 맞춰 크기 · 모양을 정해요", "en": "Size and shape planned to your body", "vi": "Kích thước, hình dáng theo cơ thể"},
        "more": {"ko": "병원이 안내하는 방법 두 가지가 있어요.\n① 유선 조직을 보존하는 방법: 풍선 박리기로 보형물 자리를 만들고, 보형물이 손에 닿지 않게 넣는 깔때기를 써요.\n② 내시경 방법: 내시경 카메라와 3D 시뮬레이션으로 보형물을 고르고 자리를 만들어요.\n어떤 방법이 맞는지는 상담 때 정해요.",
                 "en": "The hospital describes two approaches.\n① Glandular tissue preservation: a balloon dissector creates the implant pocket and a no-touch funnel is used to insert the implant.\n② Endoscopic: an endoscopic camera and 3D simulation help choose the implant and create the pocket.\nThe right approach is decided at consultation.",
                 "vi": "Bệnh viện giới thiệu hai phương pháp.\n① Bảo tồn mô tuyến: dùng bóng bóc tách tạo khoang và phễu đặt túi không chạm.\n② Nội soi: camera nội soi và mô phỏng 3D giúp chọn túi và tạo khoang.\nPhương pháp phù hợp sẽ được quyết định khi tư vấn."}},
       {"min": 0, "price": 0, "name": {"ko": "가슴 재수술 상담", "en": "Breast revision consultation", "vi": "Tư vấn sửa ngực"},
        "desc": {"ko": "구형구축 · 보형물 문제 등 재수술 상담", "en": "For capsular contracture, implant issues and other revisions", "vi": "Co thắt bao xơ, sự cố túi độn…"}},
       {"min": 0, "price": 0, "name": {"ko": "눈 성형 (상 · 하안검)", "en": "Eyelid surgery (upper / lower)", "vi": "Phẫu thuật mí (trên / dưới)"},
        "desc": {"ko": "처진 눈꺼풀 · 눈 밑 지방 · 남는 피부 정리", "en": "Drooping lids, under-eye fat and excess skin", "vi": "Mí sụp, bọng mỡ, da thừa"}},
       {"min": 0, "price": 0, "name": {"ko": "안면 · 목 거상", "en": "Face & neck lift", "vi": "Căng da mặt & cổ"},
        "desc": {"ko": "처진 얼굴 · 목 피부와 깊은 주름 상담", "en": "Sagging face and neck skin, deep lines", "vi": "Da mặt, cổ chảy xệ, nếp nhăn sâu"}},
       {"min": 0, "price": 0, "name": {"ko": "엉덩이 리프팅", "en": "Butt lift", "vi": "Nâng mông"},
        "desc": {"ko": "가능 여부 · 방법은 상담 후 안내해요", "en": "Availability and method confirmed at consultation", "vi": "Thông tin cụ thể sẽ được tư vấn"}}
     ],
     "notice": {
       "ko": "가슴 · 눈 · 안면 거상 상담은 후인 탄 호아 원장님이 봐요.\n수술 일정이 있어 방문 날짜와 시간을 먼저 예약하고 오시는 게 가장 정확해요.\n한국어 통역은 날짜마다 따로 배정돼요. 필요하면 예약할 때 꼭 말씀해 주세요.",
       "en": "Breast, eyelid and facelift consultations are with Dr. Huynh Thanh Hoa.\nBecause of the surgery schedule, please book your visit date and time in advance.\nA Korean interpreter is arranged per date — let us know when booking if you need one.",
       "vi": "Tư vấn ngực, mí mắt, căng da mặt do BS. Huỳnh Thanh Hòa phụ trách.\nDo lịch phẫu thuật, vui lòng đặt lịch ngày giờ đến trước.\nPhiên dịch tiếng Hàn được sắp xếp theo ngày — vui lòng báo khi đặt lịch nếu cần."}
   }$j$::jsonb
 where id = 'jw-korea-hospital';

-- 3) 닥터 후인 탄 호아 숨기기 (지우지 않음)
update public.shops set published = false where id = 'dr-thanh-hoa';

-- 4) 검색어 옮기기 (예전 메뉴였던 '지방이식'은 빼요)
insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', 'jw-korea-hospital', '{}', 'universe71'
 where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = 'jw-korea-hospital');
update public.search_synonyms j
   set words = (select coalesce(array_agg(distinct w), '{}') from unnest(j.words || coalesce(d.words, '{}') || array['후인탄호아','탄호아','닥터탄호아','JW한국병원','JW병원']) w where w !~ '지방이식'),
       shown = (select coalesce(array_agg(distinct w), '{}') from unnest(coalesce(j.shown, '{}') || coalesce(d.shown, '{}')) w where w !~ '지방이식'),
       updated_at = now(), updated_by = 'universe71'
  from (select words, shown from public.search_synonyms where kind = 'shop' and target = 'dr-thanh-hoa'
        union all select null, null limit 1) d
 where j.kind = 'shop' and j.target = 'jw-korea-hospital';

-- 5) 사진 옮기기 → 보류 + 메모
update public.shop_media
   set shop_id = 'jw-korea-hospital', verdict = 'hold',
       note = trim(coalesce(note, '') || E'\n' || '🔀 예전 닥터 탄호아 업체에서 옮겨 온 사진 · JW 병원 사진이 맞는지 확인해 주세요')
 where shop_id = 'dr-thanh-hoa';

-- 6) 확인
select id, published, data->'name'->>'ko' as name, jsonb_array_length(data->'menu') as menus, data->'aliases' as aliases
  from public.shops where id in ('jw-korea-hospital', 'dr-thanh-hoa');

-- 되돌리기 (필요할 때만 · 사진 · 검색어는 그대로예요):
-- update public.shops s set data = src.crawled->'before_u71'->'data', published = (src.crawled->'before_u71'->>'published')::boolean
--   from public.shop_sources src where src.shop_id = s.id and s.id in ('jw-korea-hospital', 'dr-thanh-hoa') and src.crawled ? 'before_u71';
-- ===============================================================
-- universe72: 💆 참 스파 (Charm Spa) 다낭 — 랑데뷰 정리 + 2호점 새로 등록 (2026-11-29)
--  출처: charmspagrand.com/kr (지점 목록 · 지점 소개 · 시설) · 마맵 메뉴판 · 마이리얼트립 · Klook — 사실만 뽑아 엉클데이 말투로 새로 썼어요
--  1) rendezvous-spa → '참 스파 그랜드 (1호점)': 선짜 8 Dương Tự Minh 랑데뷰 지점은 공식 지점 목록에서 빠져 있어요
--     · 주소 36 Thái Phiên (하이쩌우 시내) · 정확한 위치 · 09:00~23:00 · 메뉴 26개(원문 이름 포함) · 방문 전 참고사항
--     · 구글 지도 연결은 예전 랑데뷰 장소라 지웠어요 → 업체 수정에서 'Charm Spa Grand Da Nang' 으로 찾기 해 주세요
--     · 대표 사진 · 후기 숫자는 그대로 (대표님 확인: 사진이 그랜드)
--  2) charm-spa-danang (새로): '참 스파 다낭 (2호점)' 283 Nguyễn Chí Thanh
--     · 가격 · 영업시간은 공개된 곳이 없어 비워 뒀어요 (메뉴는 상담 후 안내) → 검수 목록에서 채워 주세요
--     · 사진이 없어 우선 숨김(공개 전)으로 넣어요 → 검수 · 사진 뒤 업체 관리에서 공개
--  3) 두 곳 모두 업체 정보 검수 목록(검수 대기)에 올려요 · 홈페이지 링크 · 원문 메뉴 함께
--  · 전화번호는 넣지 않아요 · 바꾸기 전 값은 shop_sources.crawled.before_u72 에 백업
--  ⚠️ 실행 뒤 관리자 화면은 새로고침(F5)
-- ===============================================================

-- 0) 백업 (처음 한 번만)
insert into public.shop_sources (shop_id, crawled) select 'rendezvous-spa', '{}'::jsonb
 where not exists (select 1 from public.shop_sources where shop_id = 'rendezvous-spa');
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u72', s.data)
  from public.shops s
 where s.id = src.shop_id and s.id = 'rendezvous-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u72');

-- 1) 참 스파 그랜드 (1호점)
update public.shops
   set data = (data - 'geoApprox' - 'gplace') || $j${
     "name": {"ko": "참 스파 그랜드 (1호점)", "en": "Charm Spa Grand Da Nang", "vi": "Charm Spa Grand Đà Nẵng"},
     "address": {"ko": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng", "en": "36 Thai Phien, Phuoc Ninh, Hai Chau, Da Nang", "vi": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng"},
     "geo": [16.065148, 108.222730],
     "open": "09:00", "close": "23:00", "closed": [],
     "staffLangs": ["en", "vi"],
     "desc": {
       "ko": "다낭 시내 하이쩌우 타이피엔 거리에 있는 참 스파의 대표 지점이에요.\n유럽풍 건물에 라탄 · 대나무로 꾸민 방이고, 1인실 · 커플룸 · 가족룸 · VIP룸이 따로 있어요.\n남녀가 나뉜 건식 · 습식 사우나는 마사지를 받으면 무료예요.\n시술이 끝나면 매일 바뀌는 간식과 허브차를 줘요.\n페이셜은 더말로지카(Dermalogica) 제품을 써요.\n예전 선짜의 '랑데뷰' 지점은 지금 공식 지점 목록에 없어요.",
       "en": "Charm Spa's flagship branch on Thai Phien Street in downtown Hai Chau.\nA European-style building with rattan and bamboo rooms — singles, couple, family and VIP rooms.\nSeparate men's and women's dry and wet saunas are free with a massage.\nA light snack and herbal tea are served after your treatment, with a menu that changes daily.\nFacials use Dermalogica products.\nThe former 'Rendez Vous' branch in Son Tra is no longer on the official branch list.",
       "vi": "Chi nhánh chính của Charm Spa trên đường Thái Phiên, trung tâm Hải Châu.\nTòa nhà phong cách châu Âu, phòng mây tre — phòng đơn, cặp đôi, gia đình và VIP.\nXông hơi khô và ướt riêng nam nữ miễn phí khi dùng massage.\nSau liệu trình có đồ ăn nhẹ và trà thảo mộc, thực đơn đổi mỗi ngày.\nChăm sóc da mặt dùng sản phẩm Dermalogica.\nChi nhánh 'Rendez Vous' ở Sơn Trà không còn trong danh sách chi nhánh chính thức."},
     "recommend": {"ko": "시내에서 사우나까지 넉넉하게 즐기고 싶은 분", "en": "Those who want a full spa visit with sauna downtown", "vi": "Người muốn trải nghiệm spa trọn vẹn kèm xông hơi ở trung tâm"},
     "tags": [
       {"ko": "하이쩌우 시내", "en": "Downtown Hai Chau", "vi": "Trung tâm Hải Châu"},
       {"ko": "남녀 분리 사우나 무료", "en": "Free sauna (men/women separate)", "vi": "Xông hơi miễn phí (nam nữ riêng)"},
       {"ko": "시술 후 간식 · 허브차", "en": "Snack & herbal tea after", "vi": "Đồ ăn nhẹ & trà sau liệu trình"},
       {"ko": "커플 · 가족룸", "en": "Couple & family rooms", "vi": "Phòng cặp đôi & gia đình"}],
     "menu": [
       {"min": 60, "price": 660000, "orig": "Traditional (Lotion/Aloe Vera)", "name": {"ko": "베트남 전통 마사지", "en": "Vietnamese traditional massage", "vi": "Massage truyền thống"}, "desc": {"ko": "로션 · 알로에로 하는 전통 마사지 · 햇볕 탄 날에 좋아요", "en": "With lotion or aloe vera — good after a day in the sun", "vi": "Dùng lotion hoặc lô hội"}},
       {"min": 90, "price": 880000, "orig": "Traditional (Lotion/Aloe Vera)", "name": {"ko": "베트남 전통 마사지", "en": "Vietnamese traditional massage", "vi": "Massage truyền thống"}},
       {"min": 60, "price": 480000, "orig": "Swedish Therapy", "name": {"ko": "스웨디시 마사지", "en": "Swedish massage", "vi": "Massage Thụy Điển"}, "desc": {"ko": "부드러운 압의 오일 마사지", "en": "Gentle oil massage", "vi": "Massage dầu nhẹ nhàng"}},
       {"min": 90, "price": 680000, "orig": "Swedish Therapy", "name": {"ko": "스웨디시 마사지", "en": "Swedish massage", "vi": "Massage Thụy Điển"}},
       {"min": 60, "price": 620000, "orig": "Aroma Therapy", "name": {"ko": "아로마 마사지", "en": "Aroma massage", "vi": "Massage tinh dầu"}},
       {"min": 90, "price": 850000, "orig": "Aroma Therapy", "name": {"ko": "아로마 마사지", "en": "Aroma massage", "vi": "Massage tinh dầu"}},
       {"min": 60, "price": 610000, "orig": "Thai Therapy", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}, "desc": {"ko": "오일 없이 스트레칭 · 지압 위주", "en": "Stretching and pressure, no oil", "vi": "Kéo giãn & ấn huyệt, không dầu"}},
       {"min": 90, "price": 840000, "orig": "Thai Therapy", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}},
       {"min": 60, "price": 590000, "orig": "Deep Tissue", "name": {"ko": "딥티슈 · 지압 마사지", "en": "Deep tissue & acupressure", "vi": "Massage mô sâu & ấn huyệt"}, "desc": {"ko": "강한 압 · 뭉친 곳 집중", "en": "Strong pressure on tight spots", "vi": "Lực mạnh, tập trung điểm căng"}},
       {"min": 90, "price": 820000, "orig": "Deep Tissue", "name": {"ko": "딥티슈 · 지압 마사지", "en": "Deep tissue & acupressure", "vi": "Massage mô sâu & ấn huyệt"}},
       {"min": 60, "price": 620000, "orig": "Hot Stone", "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}},
       {"min": 90, "price": 850000, "orig": "Hot Stone", "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}},
       {"min": 70, "price": 710000, "orig": "Hot Stone & Herbal", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
       {"min": 90, "price": 880000, "orig": "Hot Stone & Herbal", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
       {"min": 90, "price": 905000, "orig": "Bamboo Cane", "name": {"ko": "따뜻한 대나무 마사지", "en": "Hot bamboo massage", "vi": "Massage ống tre"}},
       {"min": 60, "price": 590000, "orig": "Pregnant Lady", "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}},
       {"min": 60, "price": 490000, "orig": "Foot Reflexology with Hot Stone", "name": {"ko": "발 마사지 (핫스톤)", "en": "Foot reflexology with hot stone", "vi": "Massage chân đá nóng"}},
       {"min": 90, "price": 715000, "orig": "Foot Reflexology with Hot Stone", "name": {"ko": "발 마사지 (핫스톤)", "en": "Foot reflexology with hot stone", "vi": "Massage chân đá nóng"}},
       {"min": 50, "price": 510000, "orig": "Shoulder & Neck", "name": {"ko": "어깨 · 목 집중", "en": "Shoulder & neck", "vi": "Vai & cổ"}},
       {"min": 60, "price": 560000, "orig": "Shoulder & Back", "name": {"ko": "어깨 · 등 집중", "en": "Shoulder & back", "vi": "Vai & lưng"}},
       {"min": 60, "price": 490000, "orig": "Natural Facial", "name": {"ko": "천연 페이셜", "en": "Natural facial", "vi": "Chăm sóc da mặt thiên nhiên"}},
       {"min": 60, "price": 510000, "orig": "Dermalogica Whitening", "name": {"ko": "미백 페이셜 (더말로지카)", "en": "Whitening facial (Dermalogica)", "vi": "Chăm sóc da trắng sáng (Dermalogica)"}},
       {"min": 60, "price": 560000, "orig": "Premium Herbal Body Scrub & Body Mask", "name": {"ko": "프리미엄 허브 바디 스크럽 · 마스크", "en": "Premium herbal body scrub & mask", "vi": "Tẩy da chết & đắp mặt nạ toàn thân thảo dược"}},
       {"min": 60, "price": 319000, "orig": "Nourishing Hair Wash 1 – Relaxing", "name": {"ko": "헤드 스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}},
       {"min": 90, "price": 600000, "orig": "Nourishing Hair Wash 3 – New Life", "name": {"ko": "헤드 스파 샴푸 (긴 코스)", "en": "Head spa hair wash (long)", "vi": "Gội đầu dưỡng sinh (dài)"}},
       {"min": 120, "price": 934000, "orig": "Combo 1 – Rendez Vous (1 person)", "name": {"ko": "콤보 (마사지 + 관리)", "en": "Combo (massage + care)", "vi": "Combo (massage + chăm sóc)"}, "desc": {"ko": "구성은 상담 때 안내해요", "en": "Contents confirmed when booking", "vi": "Nội dung sẽ tư vấn khi đặt"}}
     ],
     "notice": {
       "ko": "마지막 예약은 60분 코스 밤 9시 · 90분 코스 밤 8시 반이에요.\n예약 시간 15분 전에 도착해 주세요. 10분 넘게 늦으면 예약이 취소될 수 있어요.\n만 5세 이상부터 받을 수 있어요.\n가격에 팁이 포함돼 있어요.",
       "en": "Last booking: 9 PM for 60-min and 8:30 PM for 90-min treatments.\nPlease arrive 15 minutes early — bookings may be cancelled if you are more than 10 minutes late.\nAges 5 and up.\nTips are included in the price.",
       "vi": "Nhận khách cuối: 21:00 cho gói 60 phút, 20:30 cho gói 90 phút.\nVui lòng đến trước 15 phút — trễ hơn 10 phút có thể bị hủy lịch.\nTừ 5 tuổi trở lên.\nGiá đã bao gồm tiền tip."}
   }$j$::jsonb
 where id = 'rendezvous-spa';

-- 2) 참 스파 다낭 (2호점) — 새로 (숨김으로 시작)
insert into public.shops (id, data, sort, published, updated_by)
select 'charm-spa-danang', $j${
  "id": "charm-spa-danang", "cat": "massage", "city": "danang",
  "name": {"ko": "참 스파 다낭 (2호점)", "en": "Charm Spa Da Nang (Nguyen Chi Thanh)", "vi": "Charm Spa Đà Nẵng (Nguyễn Chí Thanh)"},
  "address": {"ko": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng", "en": "283 Nguyen Chi Thanh, Hai Chau, Da Nang", "vi": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng"},
  "geo": [16.0688, 108.2209], "geoApprox": true, "map": "",
  "open": "", "close": "", "closed": [],
  "staffLangs": ["en", "vi"],
  "img": "", "imgPos": "50% 50%", "rating": 0, "reviews": 0, "verified": false,
  "desc": {
    "ko": "2013년에 문을 연 참 스파의 첫 지점이에요.\n한 시장 · 한강과 가까운 시내에 있어요.\n서비스룸 5개에 마사지 침대 15개 · 발 마사지 의자 3개가 있는 아담한 곳이에요.\n가족끼리 쓸 수 있는 가족 마사지룸이 따로 있어요.",
    "en": "Charm Spa's very first branch, opened in 2013.\nDowntown, close to Han Market and the Han River.\nA cosy spa with 5 treatment rooms — 15 massage beds and 3 foot massage chairs.\nThere is a separate family massage room.",
    "vi": "Chi nhánh đầu tiên của Charm Spa, mở từ 2013.\nỞ trung tâm, gần chợ Hàn và sông Hàn.\nSpa nhỏ xinh với 5 phòng — 15 giường massage và 3 ghế massage chân.\nCó phòng massage gia đình riêng."},
  "recommend": {"ko": "한 시장 구경 전후로 가볍게 받고 싶은 분", "en": "Those who want a massage before or after Han Market", "vi": "Người muốn massage trước hoặc sau khi đi chợ Hàn"},
  "tags": [
    {"ko": "한 시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"},
    {"ko": "가족 마사지룸", "en": "Family massage room", "vi": "Phòng massage gia đình"},
    {"ko": "참 스파 첫 지점", "en": "Charm Spa's first branch", "vi": "Chi nhánh đầu tiên"}],
  "menu": [
    {"min": 60, "price": 0, "orig": "Deep Tissue Body Massage", "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
    {"min": 90, "price": 0, "orig": "Deep Tissue Body Massage", "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
    {"min": 60, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
    {"min": 90, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
    {"min": 60, "price": 0, "orig": "Foot Massage", "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}},
    {"min": 60, "price": 0, "orig": "Dermalogica Facial", "name": {"ko": "페이셜 (더말로지카)", "en": "Facial (Dermalogica)", "vi": "Chăm sóc da mặt (Dermalogica)"}},
    {"min": 60, "price": 0, "orig": "Hair Wash", "name": {"ko": "헤드 스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}}
  ],
  "notice": {
    "ko": "가격과 영업시간은 지금 확인하고 있어요.\n예약을 요청하시면 엉클데이가 확인해서 안내해 드려요.",
    "en": "Prices and opening hours are being confirmed.\nSend a booking request and Uncle Day will confirm the details for you.",
    "vi": "Giá và giờ mở cửa đang được xác nhận.\nHãy gửi yêu cầu đặt lịch, Uncle Day sẽ xác nhận cho bạn."}
}$j$::jsonb, coalesce((select sort from public.shops where id = 'rendezvous-spa'), 0), false, 'universe72'
 where not exists (select 1 from public.shops where id = 'charm-spa-danang');

-- 3) 검수 목록(검수 대기)에 올리기 — 홈페이지 · 원문 메뉴
insert into public.shop_sources (shop_id, review) values ('charm-spa-danang', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources
   set web = 'https://charmspagrand.com/kr/', fb = 'https://www.facebook.com/charmspagrand', review = 'todo', updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || $j${
         "hours": "09:00 - 23:00 (마지막 예약 60분 21:00 · 90분 20:30)",
         "address": "36 Thái Phiên, Phước Ninh, Hải Châu, Đà Nẵng",
         "features": ["남녀 분리 건식 · 습식 사우나 (마사지 이용 시 무료)", "시술 후 간식 · 허브차", "1인실 · 커플룸 · 가족룸 · VIP룸", "더말로지카 페이셜", "팁 포함 가격 (마이리얼트립 · 블로그 기준 · 마맵은 불포함 표기 → 확인 필요)"],
         "src": ["https://charmspagrand.com/kr/charm-spa-grand-da-nang.html", "https://mamap.co.kr (참 스파 그랜드 메뉴판)", "https://experiences.myrealtrip.com/products/3442211"],
         "note_u72": "예전 랑데뷰(8 Dương Tự Minh, 선짜) 지점 → 공식 지점 목록에 없음 · 이 업체를 그랜드 1호점으로 바꿈 · 구글 지도 다시 연결 필요"
       }$j$::jsonb
 where shop_id = 'rendezvous-spa';
update public.shop_sources
   set web = 'https://charmspagrand.com/kr/', fb = 'https://www.facebook.com/charmspadanang', review = 'todo', updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || $j${
         "hours": "확인 필요",
         "address": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng",
         "menu": [
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 60, "price": ""},
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 90, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 60, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 90, "price": ""},
           {"name": "Foot Massage", "name_ko": "발 마사지", "minutes": 60, "price": ""},
           {"name": "Dermalogica Facial", "name_ko": "페이셜 (더말로지카)", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드 스파 샴푸", "minutes": 60, "price": ""}],
         "features": ["2013년 첫 지점", "서비스룸 5개 · 침대 15 · 발 마사지 의자 3", "가족 마사지룸", "한 시장 · 한강 근처"],
         "src": ["https://charmspagrand.com/kr/charm-spa-grand-da-nang.html", "https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/"],
         "note_u72": "가격 · 영업시간 공개 자료 없음 → 가게에 확인 · 페이스북 페이지에 '닫음' 표시가 보여 영업 중인지도 한 번 확인 · 사진 허락 · 구글 지도 연결 필요"
       }$j$::jsonb
 where shop_id = 'charm-spa-danang';

-- 4) 검색어: '참스파 · 랑데뷰'로 찾아도 나오게
insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', x, '{}', 'universe72' from unnest(array['rendezvous-spa', 'charm-spa-danang']) x
 where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = x);
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['참스파','참스파그랜드','참스파 그랜드','charm spa','charm spa grand','랑데뷰','랑데뷰스파','타이피엔']) w),
       updated_at = now(), updated_by = 'universe72'
 where kind = 'shop' and target = 'rendezvous-spa';
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['참스파','참스파다낭','참스파 2호점','charm spa','한시장 마사지']) w),
       updated_at = now(), updated_by = 'universe72'
 where kind = 'shop' and target = 'charm-spa-danang';

-- 5) 확인
select id, published, data->'name'->>'ko' as name, jsonb_array_length(data->'menu') as menus from public.shops where id in ('rendezvous-spa', 'charm-spa-danang');

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u72' from public.shop_sources src where src.shop_id = s.id and s.id = 'rendezvous-spa' and src.crawled ? 'before_u72';
-- delete from public.shops where id = 'charm-spa-danang';
-- ===============================================================
-- universe73: 🔧 참 스파 다낭 (2호점)에 1호점 정보가 들어간 것 되돌리기 (2026-11-29)
--  원인: universe72 에서 두 지점의 홈페이지 링크를 똑같이(charmspagrand.com/kr/) 넣었어요.
--        2호점 검수에서 [가져오기]를 누르면 그 홈페이지(1호점 그랜드 소개 · 36 Thái Phiên)를 읽어 와서
--        주소 · 영업시간 · 메뉴가 1호점 것으로 채워졌어요.
--  고침: ① 2호점 링크를 2호점 전용(Klook 2호점 상품 · 2호점 페이스북)으로 바꿔요
--        ② 2호점 '모아 온 정보'와 검수 초안을 2호점 것으로 되돌려요
--        ③ 손님 화면 정보에 1호점 주소(Thái Phiên)나 1호점 메뉴가 들어가 있으면 2호점 것으로 되돌려요
--           (대표 사진 · 공개 여부 · 직접 넣은 다른 값은 그대로)
--  ⚠️ 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================

-- 0) 지금 상태 확인 (고치기 전)
select id, published, data->'name'->>'ko' as name, data->'address'->>'ko' as address, data->>'open' as open, jsonb_array_length(coalesce(data->'menu','[]')) as menus
  from public.shops where id = 'charm-spa-danang';

-- 1) 백업 (처음 한 번만)
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u73', jsonb_build_object('data', s.data, 'web', src.web, 'crawled', src.crawled - 'before_u73'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'charm-spa-danang' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u73');

-- 2) 2호점 전용 링크 · 모아 온 정보 되돌리기 · 낡은 초안 지우기
update public.shop_sources
   set web = 'https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/',
       fb = 'https://www.facebook.com/charmspadanang', review = 'todo', updated_at = now(),
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft' - 'phone' - 'deals') || $j${
         "hours": "확인 필요",
         "address": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng",
         "menu": [
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 60, "price": ""},
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 90, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 60, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 90, "price": ""},
           {"name": "Foot Massage", "name_ko": "발 마사지", "minutes": 60, "price": ""},
           {"name": "Dermalogica Facial", "name_ko": "페이셜 (더말로지카)", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드스파 샴푸", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드스파 샴푸", "minutes": 90, "price": ""}],
         "features": ["2013년 첫 지점", "서비스룸 5개 · 침대 15 · 발 마사지 의자 3", "가족 마사지룸", "한 시장 · 한강 근처"],
         "src": ["https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/", "https://charmspagrand.com/kr/charm-spa-grand-da-nang.html (지점 2 소개 부분)"],
         "note_u72": "⚠️ 공식 홈페이지(charmspagrand.com)는 1호점 그랜드 소개라 여기서 가져오면 1호점 정보가 섞여요 · 2호점 가격 · 영업시간은 가게에 확인 (가격표 사진 → 📋 붙여넣기)"
       }$j$::jsonb
 where shop_id = 'charm-spa-danang';

-- 3) 손님 화면 정보: 1호점 주소 · 1호점 이름 · 1호점 메뉴가 들어가 있으면 2호점 것으로
update public.shops
   set data = data || jsonb_build_object(
         'name', '{"ko": "참 스파 다낭 (2호점)", "en": "Charm Spa Da Nang (Nguyen Chi Thanh)", "vi": "Charm Spa Đà Nẵng (Nguyễn Chí Thanh)"}'::jsonb,
         'address', '{"ko": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng", "en": "283 Nguyen Chi Thanh, Hai Chau, Da Nang", "vi": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng"}'::jsonb,
         'geo', '[16.0688, 108.2209]'::jsonb, 'geoApprox', true, 'open', '', 'close', '')
 where id = 'charm-spa-danang'
   and (data->'address'->>'ko' ilike '%Thái Phiên%' or data->'address'->>'ko' ilike '%Thai Phien%' or data->'name'->>'ko' ilike '%그랜드%' or data->'name'->>'en' ilike '%grand%');
update public.shops
   set data = data || jsonb_build_object('menu', $j$[
     {"min": 60, "price": 0, "orig": "Deep Tissue Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
     {"min": 90, "price": 0, "orig": "Deep Tissue Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
     {"min": 60, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
     {"min": 90, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
     {"min": 60, "price": 0, "orig": "Foot Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}},
     {"min": 60, "price": 0, "orig": "Dermalogica Facial", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "페이셜 (더말로지카)", "en": "Facial (Dermalogica)", "vi": "Chăm sóc da mặt (Dermalogica)"}},
     {"min": 60, "price": 0, "orig": "Hair Wash", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "헤드스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}},
     {"min": 90, "price": 0, "orig": "Hair Wash", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "헤드스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}}
   ]$j$::jsonb)
 where id = 'charm-spa-danang'
   and exists (select 1 from jsonb_array_elements(coalesce(data->'menu', '[]')) m
                where m->>'orig' in ('Swedish Therapy', 'Aroma Therapy', 'Thai Therapy', 'Bamboo Cane', 'Pregnant Lady', 'Traditional (Lotion/Aloe Vera)')
                   or m->'name'->>'ko' ilike any (array['%스웨디시%', '%아로마%', '%타이%', '%대나무%', '%임산부%']));

-- 4) 확인 (고친 뒤)
select id, published, data->'name'->>'ko' as name, data->'address'->>'ko' as address, jsonb_array_length(coalesce(data->'menu','[]')) as menus,
       (select web from public.shop_sources where shop_id = 'charm-spa-danang') as web
  from public.shops where id = 'charm-spa-danang';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u73'->'data' from public.shop_sources src where src.shop_id = s.id and s.id = 'charm-spa-danang' and src.crawled ? 'before_u73';
-- ===============================================================
-- universe74: 💆 뷰스파 (view-spa) 가격 · 메뉴 정리 + 검수 목록에 올리기 (2026-11-29)
--  출처: 마이리얼트립 '다낭 한시장 부산이발관&뷰스파 마사지' (상품 3886726) — 영업시간 · 픽업 · 팁 · 키즈 · 임산부 안내
--        메뉴별 가격은 마이리얼트립 화면에 안 나와(옵션 고를 때만 보여요) 마맵 '부산이발관&뷰스파' 메뉴판으로 채웠어요
--  · 이름 '뷰스파 (부산이발관 본점)' · 09:00~23:00 · 메뉴 29개 (마사지 / 헤드스파 · 페이셜 / 콤보 분류) · 방문 전 참고사항
--  · 네일 · 이발 · 귀청소 단독 메뉴는 넣지 않았어요 (마사지 업체라서) — 필요하면 검수에서 골라 넣어요
--  · ⚠️ 마이리얼트립에 '핑크성당 옆 650평 새 건물로 이전'이라고 나와요 → 주소 · 소개(한강 전망 · 용다리 쇼)는 그대로 두고 '확인 필요'로 표시
--  · 바꾸기 전 값은 shop_sources.crawled.before_u74 에 백업 · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
insert into public.shop_sources (shop_id, review) values ('view-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u74', s.data)
  from public.shops s where s.id = src.shop_id and s.id = 'view-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u74');

update public.shops set data = data || $j${"name": {"ko": "뷰스파 (부산이발관 본점)", "en": "View Spa (Busan Barbershop)", "vi": "View Spa (Busan Barbershop)"}, "open": "09:00", "close": "23:00", "closed": [], "staffLangs": ["ko", "en", "vi"], "tags": [{"ko": "한시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"}, {"ko": "한국인 사장님", "en": "Korean owner", "vi": "Chủ người Hàn"}, {"ko": "무료 짐 보관", "en": "Free luggage storage", "vi": "Giữ hành lý miễn phí"}, {"ko": "픽업 무료 (2인 · 90분)", "en": "Free pickup (2+ ppl, 90 min)", "vi": "Đón miễn phí (2 người, 90 phút)"}, {"ko": "키즈 · 임산부 마사지", "en": "Kids & pregnancy massage", "vi": "Massage trẻ em & bà bầu"}], "menu": [{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 450000, "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}, "desc": {"ko": "아로마 오일로 하는 전신 마사지", "en": "Full-body massage with aroma oil", "vi": "Massage toàn thân với tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 550000, "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 650000, "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 650000, "name": {"ko": "허브 블렌드 아로마 마사지", "en": "Herbal blend aroma therapy", "vi": "Massage tinh dầu thảo dược"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 750000, "name": {"ko": "허브 블렌드 아로마 마사지", "en": "Herbal blend aroma therapy", "vi": "Massage tinh dầu thảo dược"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 480000, "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 580000, "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 680000, "name": {"ko": "핫스톤 마사지", "en": "Hot stone massage", "vi": "Massage đá nóng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 650000, "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}, "desc": {"ko": "오일 없이 스트레칭 · 지압", "en": "Stretching and pressure, no oil", "vi": "Kéo giãn & ấn huyệt, không dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 750000, "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 650000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 750000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 450000, "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}, "desc": {"ko": "예약할 때 임신 중이라고 꼭 알려 주세요", "en": "Please tell us you are pregnant when booking", "vi": "Vui lòng báo khi đặt lịch"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 550000, "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 350000, "name": {"ko": "키즈 성장 마사지", "en": "Kids massage", "vi": "Massage trẻ em"}, "desc": {"ko": "키 130cm 이하 어린이", "en": "For children up to 130 cm tall", "vi": "Trẻ em cao dưới 130 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 450000, "name": {"ko": "키즈 성장 마사지", "en": "Kids massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 30, "price": 250000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 400000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "min": 30, "price": 200000, "name": {"ko": "샴푸 (헤드스파)", "en": "Hair wash (head spa)", "vi": "Gội đầu"}}, {"sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "min": 30, "price": 250000, "name": {"ko": "오이팩 + 얼굴 마사지", "en": "Cucumber mask + face massage", "vi": "Đắp dưa leo + massage mặt"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 60, "price": 450000, "name": {"ko": "부산 콤보", "en": "Busan combo", "vi": "Combo Busan"}, "desc": {"ko": "구성은 상담 때 안내해요", "en": "Contents confirmed when booking", "vi": "Nội dung sẽ tư vấn khi đặt"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 550000, "name": {"ko": "부산 콤보", "en": "Busan combo", "vi": "Combo Busan"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 60, "price": 500000, "name": {"ko": "부산 스킨 콤보", "en": "Busan skin combo", "vi": "Combo Busan Skin"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 600000, "name": {"ko": "부산 스킨 콤보", "en": "Busan skin combo", "vi": "Combo Busan Skin"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 120, "price": 800000, "name": {"ko": "부산 스페셜 콤보", "en": "Busan special combo", "vi": "Combo Busan Special"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 650000, "name": {"ko": "샴푸 30분 + 아로마 마사지", "en": "Hair wash 30 + aroma massage", "vi": "Gội đầu 30 + massage tinh dầu"}, "desc": {"ko": "아로마 60분 · 90분에 샴푸 30분을 더해요", "en": "Aroma 60 or 90 min plus a 30-min hair wash", "vi": "Tinh dầu 60/90 phút + gội đầu 30 phút"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 120, "price": 750000, "name": {"ko": "샴푸 30분 + 아로마 마사지", "en": "Hair wash 30 + aroma massage", "vi": "Gội đầu 30 + massage tinh dầu"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 750000, "name": {"ko": "발 콤보 30분 + 아로마 마사지 60분", "en": "Foot combo 30 + aroma 60", "vi": "Combo chân 30 + tinh dầu 60"}}], "notice": {"ko": "팁은 가격에 포함돼 있지 않아요.\n90분 코스 기준 2인 이상이면 다낭 시내 픽업 또는 드랍 1번 · 4인 이상이면 픽업과 드랍 모두 무료예요. 리조트가 멀면 추가 요금이 있을 수 있어요.\n키즈 마사지는 키 130cm 이하 어린이가 대상이에요.\n임신 중이면 예약할 때 꼭 알려 주세요.\n샵에 도착하면 예약자 이름을 말해 주세요.", "en": "Tips are not included in the price.\nFor 90-min treatments in Da Nang city: 2+ guests get one free pickup or drop-off, 4+ guests get both. Resorts far away may cost extra.\nKids massage is for children up to 130 cm tall.\nIf you are pregnant, please tell us when booking.\nGive the booking name when you arrive.", "vi": "Giá chưa bao gồm tiền tip.\nGói 90 phút trong nội thành Đà Nẵng: từ 2 khách được đón hoặc đưa 1 lần, từ 4 khách được cả đón và đưa. Resort xa có thể tính thêm.\nMassage trẻ em dành cho bé cao dưới 130 cm.\nNếu đang mang thai, vui lòng báo khi đặt lịch.\nKhi đến, vui lòng cho biết tên người đặt."}}$j$::jsonb where id = 'view-spa';

-- 검수 목록 (검수 대기) · 링크 · 원문 메뉴
update public.shop_sources
   set web = 'https://experiences.myrealtrip.com/products/3886726', review = 'todo', updated_at = now(),
       -- (업체 연락처 줄은 2026-12-04 에 저장소에서 지웠어요 · 이미 실행됨)
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || $j${"hours": "09:00 - 23:00 (마이리얼트립 · 이발관은 22:00 · 카카오 채널엔 22:30 표기 → 확인 필요)", "menu": [{"name": "아로마 전신 마사지", "name_ko": "아로마 전신 마사지", "minutes": 60, "price": "450.000đ"}, {"name": "아로마 전신 마사지", "name_ko": "아로마 전신 마사지", "minutes": 90, "price": "550.000đ"}, {"name": "아로마 전신 마사지", "name_ko": "아로마 전신 마사지", "minutes": 120, "price": "650.000đ"}, {"name": "허브 블렌드 아로마 마사지", "name_ko": "허브 블렌드 아로마 마사지", "minutes": 90, "price": "650.000đ"}, {"name": "허브 블렌드 아로마 마사지", "name_ko": "허브 블렌드 아로마 마사지", "minutes": 120, "price": "750.000đ"}, {"name": "핫스톤 마사지", "name_ko": "핫스톤 마사지", "minutes": 60, "price": "480.000đ"}, {"name": "핫스톤 마사지", "name_ko": "핫스톤 마사지", "minutes": 90, "price": "580.000đ"}, {"name": "핫스톤 마사지", "name_ko": "핫스톤 마사지", "minutes": 120, "price": "680.000đ"}, {"name": "타이 마사지", "name_ko": "타이 마사지", "minutes": 60, "price": "650.000đ"}, {"name": "타이 마사지", "name_ko": "타이 마사지", "minutes": 90, "price": "750.000đ"}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 60, "price": "650.000đ"}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 90, "price": "750.000đ"}, {"name": "임산부 마사지", "name_ko": "임산부 마사지", "minutes": 60, "price": "450.000đ"}, {"name": "임산부 마사지", "name_ko": "임산부 마사지", "minutes": 90, "price": "550.000đ"}, {"name": "키즈 성장 마사지", "name_ko": "키즈 성장 마사지", "minutes": 60, "price": "350.000đ"}, {"name": "키즈 성장 마사지", "name_ko": "키즈 성장 마사지", "minutes": 90, "price": "450.000đ"}, {"name": "발 마사지", "name_ko": "발 마사지", "minutes": 30, "price": "250.000đ"}, {"name": "발 마사지", "name_ko": "발 마사지", "minutes": 60, "price": "400.000đ"}, {"name": "발 마사지", "name_ko": "발 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "샴푸 (헤드스파)", "name_ko": "샴푸 (헤드스파)", "minutes": 30, "price": "200.000đ"}, {"name": "오이팩 + 얼굴 마사지", "name_ko": "오이팩 + 얼굴 마사지", "minutes": 30, "price": "250.000đ"}, {"name": "부산 콤보", "name_ko": "부산 콤보", "minutes": 60, "price": "450.000đ"}, {"name": "부산 콤보", "name_ko": "부산 콤보", "minutes": 90, "price": "550.000đ"}, {"name": "부산 스킨 콤보", "name_ko": "부산 스킨 콤보", "minutes": 60, "price": "500.000đ"}, {"name": "부산 스킨 콤보", "name_ko": "부산 스킨 콤보", "minutes": 90, "price": "600.000đ"}, {"name": "부산 스페셜 콤보", "name_ko": "부산 스페셜 콤보", "minutes": 120, "price": "800.000đ"}, {"name": "샴푸 30분 + 아로마 마사지", "name_ko": "샴푸 30분 + 아로마 마사지", "minutes": 90, "price": "650.000đ"}, {"name": "샴푸 30분 + 아로마 마사지", "name_ko": "샴푸 30분 + 아로마 마사지", "minutes": 120, "price": "750.000đ"}, {"name": "발 콤보 30분 + 아로마 마사지 60분", "name_ko": "발 콤보 30분 + 아로마 마사지 60분", "minutes": 90, "price": "750.000đ"}], "features": ["핑크성당 옆 650평 새 건물로 이전 (마이리얼트립 안내 · 새 주소 확인 필요)", "한국인 사장님", "짐 보관 무료", "90분 기준 2인 이상 픽업 또는 드랍 1회 · 4인 이상 왕복", "팁 별도", "키즈 마사지 키 130cm 이하", "이발 · 네일 · 귀청소도 함"], "src": ["https://experiences.myrealtrip.com/products/3886726", "https://xn----48166-0n20a65v8vf1q3ab0dxtbs8tnshdxuzp0c.mamap.co.kr/ (메뉴 가격)"], "note_u74": "가격은 마맵 메뉴판 기준 · 타이 · 건식 60분(65만)이 아로마(45만)보다 비싸게 나와 확인 필요 · 이전한 새 주소 · 지도 다시 연결"}$j$::jsonb
 where shop_id = 'view-spa';

-- ⚠ 확인 필요 표시 (업체 목록 '⚠ 확인 필요'에 나와요)
insert into public.shop_private (shop_id, notes) values ('view-spa', '{}'::jsonb) on conflict (shop_id) do nothing;
update public.shop_private
   set notes = jsonb_set(coalesce(notes, '{}'::jsonb), '{review}',
         coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '이전했다는|타이 · 건식 60분'), '[]'::jsonb)
         || '["이전했다는 안내가 있어요 (핑크성당 옆 650평) — 새 주소 · 구글 지도 · 소개의 한강 전망 / 용다리 쇼 문구 확인", "타이 · 건식 60분 65만동이 아로마 45만동보다 비싸요 — 가격표 사진으로 확인"]'::jsonb)
 where shop_id = 'view-spa';

select id, data->'name'->>'ko' as name, data->>'open' as open, jsonb_array_length(data->'menu') as menus from public.shops where id = 'view-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u74' from public.shop_sources src where src.shop_id = s.id and s.id = 'view-spa' and src.crawled ? 'before_u74';
-- ===============================================================
-- universe75: 💆 뷰스파 (view-spa) 가격을 가게 메뉴판 사진 기준으로 다시 맞추기 (2026-11-29)
--  출처: 구글 리뷰에 올라온 가게 메뉴판 사진 (2026년 7월 · 대표님 확인) — 사진은 저장하지 않고 숫자만 옮겼어요
--  · universe74 의 마맵 가격(아로마 60분 45만 · 타이 65만 등)보다 메뉴판이 더 최근 · 가게 자료라 메뉴판으로 바꿔요
--  · 메뉴 23개: 마사지 (아로마 · 아로마 스톤 · 타이 · 건식 · 임산부 · 키즈 · 발) / 헤드스파 · 케어 (샴푸 · 귀청소 · 발 각질) / 콤보 (이발관 90분 · 세트)
--  · 메뉴판에 없는 것(허브 블렌드 · 핫스톤 60분 · 부산 콤보 · 오이팩)은 뺐어요 · 네일은 넣지 않았어요
--  · 팁: 메뉴판에 '팁은 본인 마음' → 참고사항 고침 · '⚠ 확인 필요'의 가격 메모는 지우고 이전(새 주소) 메모만 남겨요
--  · 바꾸기 전 값은 shop_sources.crawled.before_u75 에 백업 · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u75', s.data)
  from public.shops s where s.id = src.shop_id and s.id = 'view-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u75');

update public.shops set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 400000, "orig": "Massage toàn thân", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}, "desc": {"ko": "아로마 오일로 하는 전신 마사지", "en": "Full-body massage with aroma oil", "vi": "Massage toàn thân với tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "Massage toàn thân", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 600000, "orig": "Massage toàn thân", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "Massage toàn thân tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "Massage toàn thân có đá nóng", "name": {"ko": "아로마 스톤 전신 마사지", "en": "Aroma hot stone massage", "vi": "Massage toàn thân có đá nóng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 600000, "orig": "Massage toàn thân có đá nóng", "name": {"ko": "아로마 스톤 전신 마사지", "en": "Aroma hot stone massage", "vi": "Massage toàn thân có đá nóng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 500000, "orig": "Massage Thái", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}, "desc": {"ko": "오일 없이 스트레칭 · 지압", "en": "Stretching and pressure, no oil", "vi": "Kéo giãn & ấn huyệt, không dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "orig": "Massage Thái", "name": {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 500000, "orig": "Massage không dầu", "name": {"ko": "건식 마사지", "en": "Dry massage (no oil)", "vi": "Massage không dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "orig": "Massage không dầu", "name": {"ko": "건식 마사지", "en": "Dry massage (no oil)", "vi": "Massage không dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 400000, "orig": "Massage bà bầu", "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}, "desc": {"ko": "예약할 때 임신 중이라고 꼭 알려 주세요", "en": "Please tell us you are pregnant when booking", "vi": "Vui lòng báo khi đặt lịch"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "Massage bà bầu", "name": {"ko": "임산부 마사지", "en": "Pregnancy massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 300000, "orig": "Massage trẻ em", "name": {"ko": "키즈 마사지", "en": "Kids massage", "vi": "Massage trẻ em"}, "desc": {"ko": "키 130cm 이하 어린이", "en": "For children up to 130 cm tall", "vi": "Trẻ em cao dưới 130 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 400000, "orig": "Massage trẻ em", "name": {"ko": "키즈 마사지", "en": "Kids massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 30, "price": 180000, "orig": "Massage chân", "name": {"ko": "아로마 발 마사지", "en": "Aroma foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 380000, "orig": "Massage chân", "name": {"ko": "아로마 발 마사지", "en": "Aroma foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 480000, "orig": "Massage chân", "name": {"ko": "아로마 발 마사지", "en": "Aroma foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "헤드스파 · 케어", "en": "Head spa & care", "vi": "Gội đầu & chăm sóc"}, "min": 0, "price": 100000, "orig": "Gội đầu", "name": {"ko": "베트남식 샴푸 (헤드스파)", "en": "Vietnamese hair wash (head spa)", "vi": "Gội đầu"}}, {"sec": {"ko": "헤드스파 · 케어", "en": "Head spa & care", "vi": "Gội đầu & chăm sóc"}, "min": 0, "price": 200000, "orig": "Lấy ráy tai", "name": {"ko": "귀청소", "en": "Ear cleaning", "vi": "Lấy ráy tai"}}, {"sec": {"ko": "헤드스파 · 케어", "en": "Head spa & care", "vi": "Gội đầu & chăm sóc"}, "min": 0, "price": 200000, "orig": "Tẩy da chết bàn chân", "name": {"ko": "발 각질 제거", "en": "Foot callus removal", "vi": "Tẩy da chết bàn chân"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 500000, "orig": "Combo 90 phút", "name": {"ko": "이발관 풀코스 90분", "en": "Barbershop full course 90 min", "vi": "Combo 90 phút"}, "desc": {"ko": "족욕 · 면도 · 오이팩 · 귀청소 · 손발톱 · 전신 · 두피 마사지 · 타이 스트레칭 · 베트남식 샴푸", "en": "Foot bath, shave, cucumber mask, ear cleaning, nails, body & scalp massage, Thai stretch, hair wash", "vi": "Rửa chân, cạo râu, đắp mặt nạ dưa leo, lấy ráy tai, cắt móng, massage, gội đầu"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 500000, "orig": "Combo 90 phút không đụng mặt", "name": {"ko": "이발관 코스 90분 (면도 없이)", "en": "Barbershop course 90 min (no shave)", "vi": "Combo 90 phút không đụng mặt"}, "desc": {"ko": "얼굴은 건드리지 않는 코스 · 족욕 · 귀청소 · 손발톱 · 전신 · 두피 마사지 · 샴푸", "en": "No face treatment · foot bath, ear cleaning, nails, massage, hair wash", "vi": "Không đụng mặt · rửa chân, lấy ráy tai, cắt móng, massage, gội đầu"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 600000, "orig": "Lấy ráy tai + Massage", "name": {"ko": "귀청소 + 마사지", "en": "Ear cleaning + massage", "vi": "Lấy ráy tai + Massage"}}, {"sec": {"ko": "콤보", "en": "Combos", "vi": "Combo"}, "min": 90, "price": 600000, "orig": "Chà chân + Massage", "name": {"ko": "발 각질 제거 + 마사지", "en": "Foot callus removal + massage", "vi": "Chà chân + Massage"}}]$j$::jsonb, 'notice', $j${"ko": "팁은 손님 마음대로 줘요 (가게 메뉴판 안내).\n90분 코스 기준 2인 이상이면 다낭 시내 픽업 또는 드랍 1번 · 4인 이상이면 픽업과 드랍 모두 무료예요. 리조트가 멀면 추가 요금이 있을 수 있어요.\n키즈 마사지는 키 130cm 이하 어린이가 대상이에요.\n임신 중이면 예약할 때 꼭 알려 주세요.\n샵에 도착하면 예약자 이름을 말해 주세요.", "en": "Tipping is up to you (as noted on the shop's menu).\nFor 90-min treatments in Da Nang city: 2+ guests get one free pickup or drop-off, 4+ guests get both. Resorts far away may cost extra.\nKids massage is for children up to 130 cm tall.\nIf you are pregnant, please tell us when booking.\nGive the booking name when you arrive.", "vi": "Tiền tip tùy tâm (theo bảng giá của tiệm).\nGói 90 phút trong nội thành Đà Nẵng: từ 2 khách được đón hoặc đưa 1 lần, từ 4 khách được cả đón và đưa. Resort xa có thể tính thêm.\nMassage trẻ em dành cho bé cao dưới 130 cm.\nNếu đang mang thai, vui lòng báo khi đặt lịch.\nKhi đến, vui lòng cho biết tên người đặt."}$j$::jsonb) where id = 'view-spa';

update public.shop_sources
   set review = 'todo', updated_at = now(),
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft' - 'note_u74') || $j${"menu": [{"name": "Massage toàn thân", "name_ko": "아로마 전신 마사지", "minutes": 60, "price": "400.000đ"}, {"name": "Massage toàn thân", "name_ko": "아로마 전신 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "Massage toàn thân", "name_ko": "아로마 전신 마사지", "minutes": 120, "price": "600.000đ"}, {"name": "Massage toàn thân có đá nóng", "name_ko": "아로마 스톤 전신 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "Massage toàn thân có đá nóng", "name_ko": "아로마 스톤 전신 마사지", "minutes": 120, "price": "600.000đ"}, {"name": "Massage Thái", "name_ko": "타이 마사지", "minutes": 60, "price": "500.000đ"}, {"name": "Massage Thái", "name_ko": "타이 마사지", "minutes": 90, "price": "600.000đ"}, {"name": "Massage không dầu", "name_ko": "건식 마사지", "minutes": 60, "price": "500.000đ"}, {"name": "Massage không dầu", "name_ko": "건식 마사지", "minutes": 90, "price": "600.000đ"}, {"name": "Massage bà bầu", "name_ko": "임산부 마사지", "minutes": 60, "price": "400.000đ"}, {"name": "Massage bà bầu", "name_ko": "임산부 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "Massage trẻ em", "name_ko": "키즈 마사지", "minutes": 60, "price": "300.000đ"}, {"name": "Massage trẻ em", "name_ko": "키즈 마사지", "minutes": 90, "price": "400.000đ"}, {"name": "Massage chân", "name_ko": "아로마 발 마사지", "minutes": 30, "price": "180.000đ"}, {"name": "Massage chân", "name_ko": "아로마 발 마사지", "minutes": 60, "price": "380.000đ"}, {"name": "Massage chân", "name_ko": "아로마 발 마사지", "minutes": 90, "price": "480.000đ"}, {"name": "Gội đầu", "name_ko": "베트남식 샴푸 (헤드스파)", "minutes": 0, "price": "100.000đ"}, {"name": "Lấy ráy tai", "name_ko": "귀청소", "minutes": 0, "price": "200.000đ"}, {"name": "Tẩy da chết bàn chân", "name_ko": "발 각질 제거", "minutes": 0, "price": "200.000đ"}, {"name": "Combo 90 phút", "name_ko": "이발관 풀코스 90분", "minutes": 90, "price": "500.000đ"}, {"name": "Combo 90 phút không đụng mặt", "name_ko": "이발관 코스 90분 (면도 없이)", "minutes": 90, "price": "500.000đ"}, {"name": "Lấy ráy tai + Massage", "name_ko": "귀청소 + 마사지", "minutes": 90, "price": "600.000đ"}, {"name": "Chà chân + Massage", "name_ko": "발 각질 제거 + 마사지", "minutes": 90, "price": "600.000đ"}], "menu_src": "구글 리뷰의 가게 메뉴판 사진 (2026-07) · 네일: 기본 16만 · 젤 32~35만 · 키즈 14만 · 남성 손 16만 · 발 24만 (안 넣음)", "note_u75": "가격 = 가게 메뉴판(7월) 기준 · 이전한 새 주소 · 구글 지도 · 한강 전망 문구 확인 필요"}$j$::jsonb
 where shop_id = 'view-spa';

update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '타이 · 건식 60분'), '[]'::jsonb))
 where shop_id = 'view-spa' and notes ? 'review';

select id, jsonb_array_length(data->'menu') as menus, (select notes->'review' from public.shop_private where shop_id = 'view-spa') as review from public.shops where id = 'view-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u75' from public.shop_sources src where src.shop_id = s.id and s.id = 'view-spa' and src.crawled ? 'before_u75';
-- ===============================================================
-- universe76: 🧾 뷰스파 가격표 이미지 넣기 (2026-11-29)
--  · 엉클데이가 새로 그린 가격표 (images/boards/view-spa-2607.webp) — 구글 리뷰 사진이 아니라
--    가게 메뉴판(2026년 7월)에서 옮겨 적은 숫자로 tools/price-card.py 가 만든 그림이에요
--  · 업체 페이지 '가격표 사진' 칸에 나와요 · 예전에 넣은 같은 그림이 있으면 바꾸고 다른 가격표 사진은 그대로
--  ⚠️ universe75 를 먼저 실행해 주세요 · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
update public.shops
   set data = jsonb_set(data, '{menuImgs}',
         '[{"src": "/images/boards/view-spa-2607.webp", "cap": "가격표 (2026년 7월 메뉴판 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/view-spa'), '[]'::jsonb))
 where id = 'view-spa';

select id, data->'menuImgs' as menu_imgs from public.shops where id = 'view-spa';
-- ===============================================================
-- universe77: 💈 뷰스파 (부산이발관 본점) 메뉴를 가게 메뉴판 이름 · 분류 그대로 (2026-11-29)
--  출처: 가게 메뉴판 사진 3장 (구글 지도 · 2026년 10월 · 대표님 확인) — 사진은 저장하지 않고 글자 · 숫자만 옮겼어요
--  · 원칙: 메뉴 이름은 가게가 쓰는 한국어 이름 그대로 (예: '태교 마사지'를 '임산부 마사지'로 바꾸지 않아요 · 상담 때 헷갈리지 않게)
--          가게 베트남어 이름은 원문(orig)으로 함께 · 영어는 뜻만 옮겨요
--  · 분류도 메뉴판대로: 이발관 (+ SET COMBO) / 마사지 / 네일 — 메뉴 32개
--  · 참고사항: 팁은 본인 마음 · 픽업/드랍/샌딩 2인 1회 · 4인 2회 · 캐리어 보관 · 우산 · 샤워 · 충전 무료 · 개인 수건
--  · 가격표 이미지(images/boards/view-spa-2610.webp)도 같은 이름 · 분류로 다시 그렸어요
--  · universe75 · 76 대신 이걸 실행하면 돼요 (이미 실행했어도 덮어써요) · 백업 before_u77 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u77', s.data)
  from public.shops s where s.id = src.shop_id and s.id = 'view-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u77');

update public.shops
   set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "이발관", "en": "Barbershop", "vi": "Barbershop"}, "min": 90, "price": 500000, "orig": "Combo 90 phút", "name": {"ko": "풀서비스", "en": "Full service (Combo 90 min)", "vi": "Combo 90 phút"}, "desc": {"ko": "족욕 – 면도 – 오이팩 – 귀청소 – 손발톱손질 – 전신마사지 – 두피마사지 – 태국식스트레칭 – 베트남식샴푸/트리트먼트", "en": "Foot bath – shave – cucumber mask – ear cleaning – nail care – body massage – scalp massage – Thai stretch – Vietnamese hair wash", "vi": "Combo 90 phút"}}, {"sec": {"ko": "이발관", "en": "Barbershop", "vi": "Barbershop"}, "min": 90, "price": 500000, "orig": "Combo 90 phút không đụng mặt", "name": {"ko": "얼굴건드리지않는풀서비스", "en": "Full service without face (Combo 90 min)", "vi": "Combo 90 phút không đụng mặt"}, "desc": {"ko": "족욕 – 귀청소 – 손발톱정리 – 전신마사지 – 두피마사지 – 태국식스트레칭 – 베트남식샴푸/트리트먼트", "en": "Foot bath – ear cleaning – nail trim – body massage – scalp massage – Thai stretch – Vietnamese hair wash", "vi": "Combo 90 phút không đụng mặt"}}, {"sec": {"ko": "이발관", "en": "Barbershop", "vi": "Barbershop"}, "min": 0, "price": 200000, "orig": "Tẩy da chết bàn chân", "name": {"ko": "발각질제거", "en": "Foot callus removal", "vi": "Tẩy da chết bàn chân"}}, {"sec": {"ko": "이발관", "en": "Barbershop", "vi": "Barbershop"}, "min": 0, "price": 200000, "orig": "Lấy ráy tai", "name": {"ko": "귀청소", "en": "Ear cleaning", "vi": "Lấy ráy tai"}}, {"sec": {"ko": "이발관", "en": "Barbershop", "vi": "Barbershop"}, "min": 0, "price": 100000, "orig": "Gội đầu", "name": {"ko": "베트남식샴푸", "en": "Vietnamese hair wash", "vi": "Gội đầu"}}, {"sec": {"ko": "이발관 > SET COMBO", "en": "Barbershop > SET COMBO", "vi": "Barbershop > SET COMBO"}, "min": 90, "price": 600000, "orig": "Lấy ráy tai + Massage", "name": {"ko": "귀청소+마사지", "en": "Ear cleaning + massage", "vi": "Lấy ráy tai + Massage"}}, {"sec": {"ko": "이발관 > SET COMBO", "en": "Barbershop > SET COMBO", "vi": "Barbershop > SET COMBO"}, "min": 90, "price": 600000, "orig": "Chà chân + Massage", "name": {"ko": "발각질제거+마사지", "en": "Foot callus removal + massage", "vi": "Chà chân + Massage"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 400000, "orig": "MASSAGE TOÀN THÂN", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "MASSAGE TOÀN THÂN"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "MASSAGE TOÀN THÂN", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "MASSAGE TOÀN THÂN"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 600000, "orig": "MASSAGE TOÀN THÂN", "name": {"ko": "아로마 전신 마사지", "en": "Aroma full-body massage", "vi": "MASSAGE TOÀN THÂN"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG", "name": {"ko": "아로마 스톤 전신 마사지", "en": "Aroma hot stone full-body massage", "vi": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 600000, "orig": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG", "name": {"ko": "아로마 스톤 전신 마사지", "en": "Aroma hot stone full-body massage", "vi": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 400000, "orig": "MASSAGE BÀ BẦU", "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "MASSAGE BÀ BẦU"}, "desc": {"ko": "임신 중이면 예약할 때 꼭 알려 주세요", "en": "Please tell us you are pregnant when booking", "vi": "MASSAGE BÀ BẦU"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "orig": "MASSAGE BÀ BẦU", "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "MASSAGE BÀ BẦU"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 300000, "orig": "MASSAGE TRẺ EM", "name": {"ko": "키즈 마사지", "en": "Kids massage", "vi": "MASSAGE TRẺ EM"}, "desc": {"ko": "키 130cm 이하 어린이", "en": "For children up to 130 cm tall", "vi": "MASSAGE TRẺ EM"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 400000, "orig": "MASSAGE TRẺ EM", "name": {"ko": "키즈 마사지", "en": "Kids massage", "vi": "MASSAGE TRẺ EM"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 500000, "orig": "MASSAGE THÁI", "name": {"ko": "태국 마사지", "en": "Thai massage", "vi": "MASSAGE THÁI"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "orig": "MASSAGE THÁI", "name": {"ko": "태국 마사지", "en": "Thai massage", "vi": "MASSAGE THÁI"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 500000, "orig": "MASSAGE KHÔNG DẦU", "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "MASSAGE KHÔNG DẦU"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "orig": "MASSAGE KHÔNG DẦU", "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "MASSAGE KHÔNG DẦU"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 30, "price": 180000, "orig": "MASSAGE CHÂN", "name": {"ko": "아로마 풋 마사지", "en": "Aroma foot massage", "vi": "MASSAGE CHÂN"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 380000, "orig": "MASSAGE CHÂN", "name": {"ko": "아로마 풋 마사지", "en": "Aroma foot massage", "vi": "MASSAGE CHÂN"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 480000, "orig": "MASSAGE CHÂN", "name": {"ko": "아로마 풋 마사지", "en": "Aroma foot massage", "vi": "MASSAGE CHÂN"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 160000, "orig": "Tay cơ bản (làm móng + sơn thường)", "name": {"ko": "손기본 (케어 + 컬러)", "en": "Hand basic (care + color)", "vi": "Tay cơ bản (làm móng + sơn thường)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 160000, "orig": "Chân cơ bản (làm móng + sơn thường)", "name": {"ko": "발기본 (케어 + 컬러)", "en": "Foot basic (care + color)", "vi": "Chân cơ bản (làm móng + sơn thường)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 320000, "orig": "Sơn gel tay (làm móng + sơn gel một màu)", "name": {"ko": "손젤", "en": "Hand gel (care + color)", "vi": "Sơn gel tay (làm móng + sơn gel một màu)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 350000, "orig": "Sơn gel chân (làm móng + sơn gel một màu)", "name": {"ko": "발젤", "en": "Foot gel (care + color)", "vi": "Sơn gel chân (làm móng + sơn gel một màu)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 140000, "orig": "Nail trẻ em (làm móng + sơn)", "name": {"ko": "키즈네일 (케어 + 컬러)", "en": "Kids nail (care + color)", "vi": "Nail trẻ em (làm móng + sơn)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 120000, "orig": "Phá móng gel", "name": {"ko": "젤 리무버 (젤 이용 시 무료)", "en": "Gel remove (free with gel)", "vi": "Phá móng gel"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 160000, "orig": "Quản lý tay nam (cắt móng + làm da)", "name": {"ko": "남성손관리", "en": "For man hand care", "vi": "Quản lý tay nam (cắt móng + làm da)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 240000, "orig": "Quản lý chân nam (chà chân + cắt móng + làm da)", "name": {"ko": "남성발관리", "en": "For man foot care + scrub", "vi": "Quản lý chân nam (chà chân + cắt móng + làm da)"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "orig": "Extra (Art/French)", "name": {"ko": "추가 (아트/프렌치)", "en": "Extra (art/French)", "vi": "Extra (Art/French)"}, "desc": {"ko": "개당 1,000원", "en": "1,000 KRW each", "vi": "Extra (Art/French)"}}]$j$::jsonb, 'notice', $j${"ko": "팁은 본인 마음이에요 (가게 메뉴판 안내).\n2인 이상이면 픽업 · 드랍 · 샌딩 중 1번, 4인 이상이면 2번 무료예요 (마이리얼트립엔 90분 코스 기준 · 리조트가 멀면 추가 요금이 있을 수 있어요).\n캐리어 보관 · 우산 대여 · 샤워 · 충전은 무료예요.\n이발관 · 마사지는 개인 수건을 써요.\n키즈 마사지는 키 130cm 이하 어린이가 대상이에요 · 태교 마사지는 예약할 때 임신 중이라고 알려 주세요.\n샵에 도착하면 예약자 이름을 말해 주세요.", "en": "Tipping is up to you (as noted on the shop's menu).\n2+ guests get one free pickup, drop-off or airport drop; 4+ guests get two (MyRealTrip says for 90-min courses · far resorts may cost extra).\nLuggage storage, umbrella rental, shower and phone charging are free.\nPersonal towels are used for barbershop and massage.\nKids massage is for children up to 130 cm · tell us you are pregnant when booking a prenatal massage.\nGive the booking name when you arrive.", "vi": "Tiền tip tùy tâm (theo bảng giá của tiệm).\nTừ 2 khách được miễn phí 1 lần đón/đưa/tiễn sân bay, từ 4 khách được 2 lần (gói 90 phút · resort xa có thể tính thêm).\nMiễn phí giữ vali, mượn ô, tắm và sạc điện thoại.\nBarbershop và massage dùng khăn riêng cho từng khách.\nMassage trẻ em dành cho bé cao dưới 130 cm · massage bà bầu vui lòng báo khi đặt.\nKhi đến, vui lòng cho biết tên người đặt."}$j$::jsonb, 'tags', $j$[{"ko": "한시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"}, {"ko": "이발관 · 마사지 · 네일", "en": "Barbershop · massage · nail", "vi": "Barbershop · massage · nail"}, {"ko": "한국인 사장님", "en": "Korean owner", "vi": "Chủ người Hàn"}, {"ko": "캐리어 보관 · 샤워 무료", "en": "Free luggage storage & shower", "vi": "Giữ vali & tắm miễn phí"}, {"ko": "픽업 · 드랍 무료 (2인 이상)", "en": "Free pickup/drop (2+ guests)", "vi": "Đón/đưa miễn phí (từ 2 khách)"}]$j$::jsonb,
                                         'secOrder', '["이발관", "마사지", "네일"]'::jsonb)
 where id = 'view-spa';
update public.shops
   set data = jsonb_set(data, '{menuImgs}',
         '[{"src": "/images/boards/view-spa-2610.webp", "cap": "가격표 (2026년 10월 메뉴판 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/view-spa'), '[]'::jsonb))
 where id = 'view-spa';

update public.shop_sources
   set review = 'todo', updated_at = now(),
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft' - 'note_u74' - 'note_u75') || $j${"menu": [{"name": "Combo 90 phút", "name_ko": "풀서비스", "minutes": 90, "price": "500.000đ"}, {"name": "Combo 90 phút không đụng mặt", "name_ko": "얼굴건드리지않는풀서비스", "minutes": 90, "price": "500.000đ"}, {"name": "Tẩy da chết bàn chân", "name_ko": "발각질제거", "minutes": 0, "price": "200.000đ"}, {"name": "Lấy ráy tai", "name_ko": "귀청소", "minutes": 0, "price": "200.000đ"}, {"name": "Gội đầu", "name_ko": "베트남식샴푸", "minutes": 0, "price": "100.000đ"}, {"name": "Lấy ráy tai + Massage", "name_ko": "귀청소+마사지", "minutes": 90, "price": "600.000đ"}, {"name": "Chà chân + Massage", "name_ko": "발각질제거+마사지", "minutes": 90, "price": "600.000đ"}, {"name": "MASSAGE TOÀN THÂN", "name_ko": "아로마 전신 마사지", "minutes": 60, "price": "400.000đ"}, {"name": "MASSAGE TOÀN THÂN", "name_ko": "아로마 전신 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "MASSAGE TOÀN THÂN", "name_ko": "아로마 전신 마사지", "minutes": 120, "price": "600.000đ"}, {"name": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG", "name_ko": "아로마 스톤 전신 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "MASSAGE TOÀN THÂN CÓ ĐÁ NÓNG", "name_ko": "아로마 스톤 전신 마사지", "minutes": 120, "price": "600.000đ"}, {"name": "MASSAGE BÀ BẦU", "name_ko": "태교 마사지", "minutes": 60, "price": "400.000đ"}, {"name": "MASSAGE BÀ BẦU", "name_ko": "태교 마사지", "minutes": 90, "price": "500.000đ"}, {"name": "MASSAGE TRẺ EM", "name_ko": "키즈 마사지", "minutes": 60, "price": "300.000đ"}, {"name": "MASSAGE TRẺ EM", "name_ko": "키즈 마사지", "minutes": 90, "price": "400.000đ"}, {"name": "MASSAGE THÁI", "name_ko": "태국 마사지", "minutes": 60, "price": "500.000đ"}, {"name": "MASSAGE THÁI", "name_ko": "태국 마사지", "minutes": 90, "price": "600.000đ"}, {"name": "MASSAGE KHÔNG DẦU", "name_ko": "건식 마사지", "minutes": 60, "price": "500.000đ"}, {"name": "MASSAGE KHÔNG DẦU", "name_ko": "건식 마사지", "minutes": 90, "price": "600.000đ"}, {"name": "MASSAGE CHÂN", "name_ko": "아로마 풋 마사지", "minutes": 30, "price": "180.000đ"}, {"name": "MASSAGE CHÂN", "name_ko": "아로마 풋 마사지", "minutes": 60, "price": "380.000đ"}, {"name": "MASSAGE CHÂN", "name_ko": "아로마 풋 마사지", "minutes": 90, "price": "480.000đ"}, {"name": "Tay cơ bản (làm móng + sơn thường)", "name_ko": "손기본 (케어 + 컬러)", "minutes": 0, "price": "160.000đ"}, {"name": "Chân cơ bản (làm móng + sơn thường)", "name_ko": "발기본 (케어 + 컬러)", "minutes": 0, "price": "160.000đ"}, {"name": "Sơn gel tay (làm móng + sơn gel một màu)", "name_ko": "손젤", "minutes": 0, "price": "320.000đ"}, {"name": "Sơn gel chân (làm móng + sơn gel một màu)", "name_ko": "발젤", "minutes": 0, "price": "350.000đ"}, {"name": "Nail trẻ em (làm móng + sơn)", "name_ko": "키즈네일 (케어 + 컬러)", "minutes": 0, "price": "140.000đ"}, {"name": "Phá móng gel", "name_ko": "젤 리무버 (젤 이용 시 무료)", "minutes": 0, "price": "120.000đ"}, {"name": "Quản lý tay nam (cắt móng + làm da)", "name_ko": "남성손관리", "minutes": 0, "price": "160.000đ"}, {"name": "Quản lý chân nam (chà chân + cắt móng + làm da)", "name_ko": "남성발관리", "minutes": 0, "price": "240.000đ"}, {"name": "Extra (Art/French)", "name_ko": "추가 (아트/프렌치)", "minutes": 0, "price": "개당 1,000원"}], "menu_src": "가게 메뉴판 사진 3장 (구글 지도 · 2026-10) · 이름 · 분류 그대로", "note_u77": "메뉴 이름은 가게 메뉴판 그대로 (바꾸지 않기) · 이전한 새 주소 · 구글 지도 확인 필요"}$j$::jsonb
 where shop_id = 'view-spa';
update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '타이 · 건식 60분'), '[]'::jsonb))
 where shop_id = 'view-spa' and notes ? 'review';

select id, jsonb_array_length(data->'menu') as menus, data->'secOrder' as sec_order, data->'menuImgs'->0->>'src' as board from public.shops where id = 'view-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u77' from public.shop_sources src where src.shop_id = s.id and s.id = 'view-spa' and src.crawled ? 'before_u77';
-- ===============================================================
-- universe78: 💆 참 스파 그랜드 (rendezvous-spa) 메뉴 이름을 가게 한국어 메뉴판 이름 그대로 (2026-11-29)
--  원칙: 메뉴 이름은 업체가 쓰는 용어 그대로 (손님 상담 때 가게와 이름이 달라 헷갈리지 않게)
--  출처: 참 스파 그랜드 한국어 메뉴판 (마맵에 올라온 업체 메뉴 · 원문 영어 이름과 짝)
--  · 한국어 이름(ko)과 영어 이름(en)만 바꿔요 — 가격 · 시간 · 분류(대표님이 붙인 마사지 / 헤드스파 · 페이셜 / 콤보) · 설명은 그대로
--  · 원문(orig)으로 짝을 찾아요 · 백업 before_u78 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u78', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id = 'rendezvous-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u78');

with names(orig, ko, en) as (values
    ('Traditional (Lotion/Aloe Vera)', '전통 마사지', 'Traditional (Lotion/Aloe Vera)'),
    ('Swedish Therapy', '스웨덴 치료', 'Swedish Therapy'),
    ('Aroma Therapy', '아로마 테라피', 'Aroma Therapy'),
    ('Thai Therapy', '타이 마사지', 'Thai Therapy'),
    ('Deep Tissue', '딥티슈 마사지 및 지압', 'Deep Tissue'),
    ('Hot Stone', '핫스톤 마사지', 'Hot Stone'),
    ('Hot Stone & Herbal', '허벌 마사지', 'Hot Stone & Herbal'),
    ('Bamboo Cane', '대나무 마사지', 'Bamboo Cane'),
    ('Pregnant Lady', '임산부를 위한 마사지', 'Pregnant Lady'),
    ('Foot Reflexology with Hot Stone', '지압발 다리 치료 마사지', 'Foot Reflexology with Hot Stone'),
    ('Shoulder & Neck', '어깨와 목', 'Shoulder & Neck'),
    ('Shoulder & Back', '어깨와 등', 'Shoulder & Back'),
    ('Natural Facial', '천연 페이셜', 'Natural Facial'),
    ('Dermalogica Whitening', '미백 페이셜', 'Dermalogica Whitening'),
    ('Premium Herbal Body Scrub & Body Mask', '프리미엄 허브 바디 스크럽 & 바디 마스크', 'Premium Herbal Body Scrub & Body Mask'),
    ('Nourishing Hair Wash 1 – Relaxing', '영양 샴푸 1 - 감각을 깨우기', 'Nourishing Hair Wash 1 – Relaxing'),
    ('Nourishing Hair Wash 3 – New Life', '영양 샴푸 3 - 감성 재생', 'Nourishing Hair Wash 3 – New Life'),
    ('Combo 1 – Rendez Vous (1 person)', '콤보 1: 인연 (1인)', 'Combo 1 – Rendez Vous (1 person)')
), fixed as (
  select s.id, jsonb_agg(
           case when n.orig is not null
                then jsonb_set(jsonb_set(m, '{name,ko}', to_jsonb(n.ko)), '{name,en}', to_jsonb(n.en))
                else m end order by ord) as menu
    from public.shops s
    cross join lateral jsonb_array_elements(s.data->'menu') with ordinality t(m, ord)
    left join names n on n.orig = m->>'orig'
   where s.id = 'rendezvous-spa'
   group by s.id
)
update public.shops s set data = jsonb_set(s.data, '{menu}', f.menu) from fixed f where f.id = s.id;

select m->'name'->>'ko' as name_ko, m->>'orig' as orig, m->>'min' as min, m->>'price' as price
  from public.shops s, jsonb_array_elements(s.data->'menu') m where s.id = 'rendezvous-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'before_u78') from public.shop_sources src where src.shop_id = s.id and s.id = 'rendezvous-spa' and src.crawled ? 'before_u78';
-- ===============================================================
-- universe79: 🏷️ 메뉴 이름을 업체가 쓰는 용어 그대로 — 전체 업체 점검 결과 고치기 (2026-11-29)
--  원칙: ① 업체가 쓴 한국어 이름이 있으면 글자 그대로  ② 영어 · 베트남어 이름만 있으면 그 이름을 그대로 읽거나 뜻만 옮겨요 (새 이름 X)
--        ③ 제가 이름에 덧붙였던 설명(관리사 수 · 포함 내용 · 임신 몇 개월 등)은 이름에서 빼고 '설명'으로 옮겨요 (설명이 비어 있을 때만)
--  대상 7곳 · 49종류: dahan-spa, herbal-spa, la-belle-spa, la-maison-grand-spa, moringa-spa, swan-spa, tam-an-medical
--  · 가격 · 시간 · 분류 · 원문 이름은 그대로 · 원문(orig)으로 짝을 찾아요 · 업체마다 백업 before_u79
--  · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u79', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id in ('dahan-spa', 'herbal-spa', 'la-belle-spa', 'la-maison-grand-spa', 'moringa-spa', 'swan-spa', 'tam-an-medical') and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u79');

with fix(shop_id, orig, ko, d) as (values
    ('dahan-spa', '핫스톤 테라피 & 온열 피부 재생 케어', '핫스톤 테라피 & 온열 피부 재생 케어', null),
    ('moringa-spa', 'Hand or foot gel pain', '여성 손 또는 발 젤 페인트', '기본 1~3색'),
    ('moringa-spa', 'MORINGA SPA REFRESH PACKAGE', '모링가 스파 리프레시 패키지', '약 3시간 20분'),
    ('tam-an-medical', 'Nhấn mí', '매몰법 쌍꺼풀', '눈 트임 없이 실로 고정'),
    ('tam-an-medical', 'Cắt mí Phượng', '봉황눈 절개', '앞트임 · 눈매 교정'),
    ('tam-an-medical', 'Hạ cơ nâng mi', '눈꺼풀 근육 조정', '안검하수 교정'),
    ('tam-an-medical', 'Căng da bụng mini', '미니 복부 거상', '복부 처짐 교정'),
    ('tam-an-medical', 'Căng da bụng toàn phần', '전체 복부 거상', '복부 처짐 교정'),
    ('swan-spa', 'Signature Basic', '시그니처 베이직', '머리 · 아로마 · 핫스톤 · 목어깨'),
    ('swan-spa', 'Signature Basic + Shampoo', '시그니처 베이직 + 샴푸', null),
    ('swan-spa', 'Foot Massage', '발 마사지', '발 각질 · 머리 마사지 포함'),
    ('swan-spa', 'Body Massage', '바디 마사지', '짧은 코스'),
    ('swan-spa', 'Four Hands Massage', '포핸즈 마사지', null),
    ('swan-spa', 'Hair Wash & Hair Care', '헤어 워시 & 헤어 케어', null),
    ('swan-spa', 'Facial Care', '페이셜 케어', null),
    ('herbal-spa', 'Four Hands Harmony', '포핸즈 하모니', '오일 · 핫스톤 · 관리사 2명'),
    ('herbal-spa', 'Six Hands Essence', '식스핸즈 에센스', '전신 · 관리사 3명'),
    ('herbal-spa', 'The Art of Eight Hands', '디 아트 오브 에잇핸즈', '전신 · 관리사 4명'),
    ('herbal-spa', 'Herbal Fusion Oil Journey', '허벌 퓨전 오일 저니', '허브 오일 · 핫스톤 · 허브 찜질'),
    ('herbal-spa', 'Herbal Aroma Journey', '허벌 아로마 저니', '허브 아로마 오일 마사지'),
    ('herbal-spa', 'Four Hands Deep Restore', '포핸즈 딥 리스토어', '오일 없이 하는 건식 · 관리사 2명'),
    ('herbal-spa', 'Prenatal Harmony – Four Hands', '프리네이탈 하모니 – 포핸즈', '임산부 포핸즈 · 임신 4개월부터'),
    ('herbal-spa', 'Six-Hands Total Rebalance', '식스핸즈 토탈 리밸런스', '얼굴 + 전신 · 관리사 3명'),
    ('herbal-spa', 'Dry Deep Bodywork', '드라이 딥 바디워크', '건식 지압 · 스트레칭 (타이 · 시아추)'),
    ('herbal-spa', 'Foot Balance', '풋 밸런스', '발 마사지 · 발바닥 부항 포함'),
    ('herbal-spa', 'Prenatal Calm', '프리네이탈 캄', '임산부 마사지 · 임신 4개월부터'),
    ('herbal-spa', 'Herbal Cupping Flow', '허벌 커핑 플로우', '오일 마사지 + 허브 부항'),
    ('herbal-spa', 'Head, Neck & Shoulder Care', '머리 · 목 · 어깨 케어', null),
    ('herbal-spa', 'Kids Wellness (under 120cm)', '키즈 웰니스 (120cm 이하)', null),
    ('herbal-spa', 'Tailored Body Ritual', '테일러드 바디 리추얼', '그날 몸 상태에 맞춘 맞춤 바디'),
    ('herbal-spa', 'Intensive Facial Treatment', '인텐시브 페이셜 트리트먼트', '얼굴 집중 관리'),
    ('herbal-spa', 'Intensive Body Skin Care Treatment', '인텐시브 바디 스킨 케어 트리트먼트', '전신 각질 · 허브 영양 관리'),
    ('herbal-spa', 'Four Hands Facial Nourish', '포핸즈 페이셜 너리시', '얼굴 + 전신 · 관리사 2명'),
    ('herbal-spa', 'Ear Care Treatment', '이어 케어 트리트먼트', '베트남 전통 귀 관리'),
    ('herbal-spa', 'Herbal Wellness Shampoo', '허벌 웰니스 샴푸', '허브 샴푸 + 두피 마사지'),
    ('herbal-spa', 'Herbal Head Serenity – Four Hands', '허벌 헤드 세레니티 – 포핸즈', '헤드스파 + 전신 · 관리사 2명'),
    ('herbal-spa', 'Herbal Head Flow – Six Hands', '허벌 헤드 플로우 – 식스핸즈', '헤드스파 + 전신 · 관리사 3명'),
    ('la-belle-spa', 'La Belle Vie Unique Treatment', '라벨비 유니크 트리트먼트', '스톤 + 대나무'),
    ('la-belle-spa', 'Asian Blend massage', '아시안 블렌드 마사지', '타이 · 베트남 · 시아추'),
    ('la-belle-spa', 'The charm of pregnant Treatment', '더 참 오브 프레그넌트 트리트먼트', '임산부 마사지'),
    ('la-belle-spa', 'Children Care Therapy', '칠드런 케어 테라피', '키즈 마사지'),
    ('la-belle-spa', 'Hot Stone Therapy', '핫스톤 테라피', null),
    ('la-belle-spa', 'Aromatherapy', '아로마테라피', null),
    ('la-maison-grand-spa', 'Sweet Love (Couple)', '스위트 러브 (커플)', '2인 커플 패키지'),
    ('la-maison-grand-spa', 'Indian Back, Neck & Shoulder Massage', '인디언 등 · 목 · 어깨 마사지', null),
    ('la-maison-grand-spa', 'Special Bamboo Massage', '스페셜 대나무 마사지', null),
    ('la-maison-grand-spa', 'Age Repair Skin Care', '에이지 리페어 스킨 케어', '안티에이징 관리'),
    ('la-maison-grand-spa', 'Collagen Therapy', '콜라겐 테라피', null),
    ('la-maison-grand-spa', 'Steam Bath', '스팀 배스', '스팀 사우나')
), fixed as (
  select s.id, jsonb_agg(
           case when f.orig is null then m
                else jsonb_set(m, '{name,ko}', to_jsonb(f.ko))
                     || case when f.d is not null and nullif(trim(coalesce(m->'desc'->>'ko', '')), '') is null
                             then jsonb_build_object('desc', coalesce(m->'desc', '{}'::jsonb) || jsonb_build_object('ko', f.d)) else '{}'::jsonb end
           end order by ord) as menu
    from public.shops s
    cross join lateral jsonb_array_elements(s.data->'menu') with ordinality t(m, ord)
    left join fix f on f.shop_id = s.id and f.orig = m->>'orig'
   where s.id in ('dahan-spa', 'herbal-spa', 'la-belle-spa', 'la-maison-grand-spa', 'moringa-spa', 'swan-spa', 'tam-an-medical')
   group by s.id
)
update public.shops s set data = jsonb_set(s.data, '{menu}', f.menu) from fixed f where f.id = s.id and f.menu is distinct from s.data->'menu';

-- 확인: 바뀐 이름
with fix(shop_id, orig) as (values ('dahan-spa', '핫스톤 테라피 & 온열 피부 재생 케어'), ('moringa-spa', 'Hand or foot gel pain'), ('moringa-spa', 'MORINGA SPA REFRESH PACKAGE'), ('tam-an-medical', 'Nhấn mí'), ('tam-an-medical', 'Cắt mí Phượng'), ('tam-an-medical', 'Hạ cơ nâng mi'), ('tam-an-medical', 'Căng da bụng mini'), ('tam-an-medical', 'Căng da bụng toàn phần'), ('swan-spa', 'Signature Basic'), ('swan-spa', 'Signature Basic + Shampoo'), ('swan-spa', 'Foot Massage'), ('swan-spa', 'Body Massage'), ('swan-spa', 'Four Hands Massage'), ('swan-spa', 'Hair Wash & Hair Care'), ('swan-spa', 'Facial Care'), ('herbal-spa', 'Four Hands Harmony'), ('herbal-spa', 'Six Hands Essence'), ('herbal-spa', 'The Art of Eight Hands'), ('herbal-spa', 'Herbal Fusion Oil Journey'), ('herbal-spa', 'Herbal Aroma Journey'), ('herbal-spa', 'Four Hands Deep Restore'), ('herbal-spa', 'Prenatal Harmony – Four Hands'), ('herbal-spa', 'Six-Hands Total Rebalance'), ('herbal-spa', 'Dry Deep Bodywork'), ('herbal-spa', 'Foot Balance'), ('herbal-spa', 'Prenatal Calm'), ('herbal-spa', 'Herbal Cupping Flow'), ('herbal-spa', 'Head, Neck & Shoulder Care'), ('herbal-spa', 'Kids Wellness (under 120cm)'), ('herbal-spa', 'Tailored Body Ritual'), ('herbal-spa', 'Intensive Facial Treatment'), ('herbal-spa', 'Intensive Body Skin Care Treatment'), ('herbal-spa', 'Four Hands Facial Nourish'), ('herbal-spa', 'Ear Care Treatment'), ('herbal-spa', 'Herbal Wellness Shampoo'), ('herbal-spa', 'Herbal Head Serenity – Four Hands'), ('herbal-spa', 'Herbal Head Flow – Six Hands'), ('la-belle-spa', 'La Belle Vie Unique Treatment'), ('la-belle-spa', 'Asian Blend massage'), ('la-belle-spa', 'The charm of pregnant Treatment'), ('la-belle-spa', 'Children Care Therapy'), ('la-belle-spa', 'Hot Stone Therapy'), ('la-belle-spa', 'Aromatherapy'), ('la-maison-grand-spa', 'Sweet Love (Couple)'), ('la-maison-grand-spa', 'Indian Back, Neck & Shoulder Massage'), ('la-maison-grand-spa', 'Special Bamboo Massage'), ('la-maison-grand-spa', 'Age Repair Skin Care'), ('la-maison-grand-spa', 'Collagen Therapy'), ('la-maison-grand-spa', 'Steam Bath'))
select distinct s.id, m->'name'->>'ko' as name_ko, m->>'orig' as orig, m->'desc'->>'ko' as desc_ko
  from public.shops s cross join lateral jsonb_array_elements(s.data->'menu') m join fix f on f.shop_id = s.id and f.orig = m->>'orig' order by 1, 2;

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'before_u79') from public.shop_sources src where src.shop_id = s.id and src.crawled ? 'before_u79';
-- ===============================================================
-- universe80: 📍 뷰스파 (부산이발관 본점) 새 주소 · 소개 (2026-11-29)
--  · 주소: 21 Trần Quốc Toản, Hải Châu, Đà Nẵng (대표님이 구글 지도에서 확인 · 가게 안내 '핑크성당 바로 옆 · 한시장 도보 3분'과 같은 곳)
--  · 위치: 16.067688, 108.224813 (마맵 위치 코드 369F+3W) · 구글 지도 연결(gplace)은 그대로
--  · 소개: 예전 강변 매장 이야기(한강 전망 방 · 용다리 불꽃쇼)를 빼고 가게가 직접 안내한 사실로 새로 써요
--  · '⚠ 확인 필요'의 이전 메모를 지워요 · 백업 before_u80 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u80', jsonb_build_object('address', s.data->'address', 'geo', s.data->'geo', 'desc', s.data->'desc'))
  from public.shops s where s.id = src.shop_id and s.id = 'view-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u80');

update public.shops
   set data = (data - 'geoApprox') || $j${
     "address": {"ko": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng", "en": "21 Tran Quoc Toan, Hai Chau, Da Nang", "vi": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng"},
     "geo": [16.067688, 108.224813],
     "desc": {
       "ko": "핑크성당 바로 옆, 한시장에서 걸어서 3분 거리예요.\n650평 매장에서 이발관 · 마사지 · 네일을 한곳에서 받을 수 있어요.\n한국인 사장님이 직접 관리하고, 캐리어 보관 · 우산 대여 · 샤워 · 충전은 무료예요.",
       "en": "Right next to the Pink Cathedral, a 3-minute walk from Han Market.\nBarbershop, massage and nails all in one 650-pyeong (about 2,150 m²) building.\nRun by a Korean owner; luggage storage, umbrella rental, shower and phone charging are free.",
       "vi": "Ngay cạnh Nhà thờ Chính tòa (nhà thờ màu hồng), cách chợ Hàn 3 phút đi bộ.\nBarbershop, massage và nail trong một tòa nhà 650 pyeong (khoảng 2.150 m²).\nChủ người Hàn trực tiếp quản lý; giữ vali, mượn ô, tắm và sạc điện thoại miễn phí."}
   }$j$::jsonb
 where id = 'view-spa';

update public.shop_sources
   set updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || '{"address": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng", "note_u77": "메뉴 이름은 가게 메뉴판 그대로 (바꾸지 않기) · 새 주소 21 Trần Quốc Toản (2026-11-29 구글 지도 확인)"}'::jsonb
 where shop_id = 'view-spa';

update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '이전했다는'), '[]'::jsonb))
 where shop_id = 'view-spa' and notes ? 'review';

select id, data->'address'->>'ko' as address, data->'geo' as geo, (select notes->'review' from public.shop_private where shop_id = 'view-spa') as review from public.shops where id = 'view-spa';
-- ===============================================================
-- universe81: 💆 아지트 스파 1호점 정리 + 2호점(아지트 M · 멀티플렉스) 새로 (2026-11-29)
--  출처: 대표님이 주신 기본 정보 (주소 · 영업시간 · 카카오 채널) + 마이리얼트립 '아지트 멀티플렉스' 상품(4901371)의 메뉴 이름 · 안내
--        마사지 7종 이름은 가게 메뉴판 이름 그대로 (아로마스톤 · 아로마바디 · 성장마사지 · 태교마사지 · 건식마사지 · 발마사지 · 포핸드)
--  ⚠️ 가격: 마이리얼트립 화면에는 옵션 가격이 '날짜 · 옵션 고르기' 뒤에만 나와서 읽어 오지 못했어요 → 모두 '상담 후 안내'(0)로 두고
--          대표님이 옵션 가격 화면을 보내 주시면 1 · 2호점 같은 가격으로 채워요 (1 · 2호점 가격 같음)
--  · 분류: 마사지 / 이발소 (귀청소 · 스킨케어) / 네일 · 참고사항: 필수 팁 · 15분 전 도착 · 어린이 · 임산부 · 짐 보관
--  · 전화번호는 손님 화면에 넣지 않아요 (관리자 검수 자료에만) · 카카오 채널은 관리자 업체 정보(other)에만
--  · 2호점은 사진이 없어도 사이트에 보이게 넣어요 (대표님 요청) · 두 곳 모두 검수 대기 · 백업 before_u81
--  ⚠️ 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u81', s.data)
  from public.shops s where s.id = src.shop_id and s.id = 'azit-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u81');

-- 1) 1호점
update public.shops set data = data || $j${"name": {"ko": "아지트 스파 (1호점)", "en": "Azit Spa (Branch 1)", "vi": "Azit Spa (Chi nhánh 1)"}, "address": {"ko": "16 Nguyễn Thái Học, Hải Châu, Đà Nẵng", "en": "16 Nguyen Thai Hoc, Hai Chau, Da Nang", "vi": "16 Nguyễn Thái Học, Hải Châu, Đà Nẵng"}, "open": "09:00", "close": "22:00", "closed": [], "staffLangs": ["ko", "en", "vi"], "menu": [{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "아로마스톤", "en": "Aroma stone", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "아로마스톤", "en": "Aroma stone", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}, "desc": {"ko": "원하는 오일을 고를 수 있어요 (오일에 따라 현장 추가 요금)", "en": "Choose your oil (extra charge on site for some oils)", "vi": "Choose your oil (extra charge on site for some oils)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 10세 이하 · 키 120cm까지", "en": "Up to age 10 · 120 cm", "vi": "Up to age 10 · 120 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "태교마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "태교마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 30, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 60, "price": 0, "name": {"ko": "귀청소 콤보 1", "en": "Ear cleaning combo 1", "vi": "Combo lấy ráy tai 1"}, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 0, "name": {"ko": "귀청소 콤보 2", "en": "Ear cleaning combo 2", "vi": "Combo lấy ráy tai 2"}, "desc": {"ko": "족욕 + 면도 + 오이팩/마스크 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 0, "name": {"ko": "귀청소 콤보 3 (얼굴 제외)", "en": "Ear cleaning combo 3 (no face)", "vi": "Combo lấy ráy tai 3 (không mặt)"}, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 60, "price": 0, "name": {"ko": "스킨케어 콤보 1", "en": "Skin care combo 1", "vi": "Combo chăm sóc da 1"}, "desc": {"ko": "면도 + 얼굴 및 두피마사지 + 페이스 핫 스팀 + 피지, 블랙헤드 제거 + 오이팩/마스크팩 + 손발톱 정리 + 샴푸 + 두피 스케일링 + 드라이", "en": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry", "vi": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 90, "price": 0, "name": {"ko": "스페셜 콤보 2", "en": "Special combo 2", "vi": "Special combo 2"}, "desc": {"ko": "스킨케어 콤보 1 + 귀청소", "en": "Skin care combo 1 + ear cleaning", "vi": "Skin care combo 1 + ear cleaning"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 120, "price": 0, "name": {"ko": "스페셜 콤보 3", "en": "Special combo 3", "vi": "Special combo 3"}, "desc": {"ko": "세족 + 스킨케어 콤보 + 귀청소 + 전신마사지 + 태국식 스트레칭", "en": "Foot wash + skin care combo + ear cleaning + body massage + Thai stretch", "vi": "Foot wash + skin care combo + ear cleaning + body massage + Thai stretch"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "en": "Hand care special", "vi": "Chăm sóc tay đặc biệt"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "en": "Foot care special", "vi": "Chăm sóc chân đặc biệt"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "손 or 발 매니큐어 (케어 + 컬러)", "en": "Hand or foot manicure (care + color)", "vi": "Sơn tay hoặc chân"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "젤 디자인 네일아트", "en": "Gel design nail art", "vi": "Nail gel thiết kế"}, "desc": {"ko": "기본 디자인 기준 · 디자인에 따라 현장 추가 요금", "en": "Basic design · extra charge on site depending on design", "vi": "Basic design · extra charge on site depending on design"}}], "notice": {"ko": "마사지 가격에는 필수 서비스차지(필수 팁)가 빠져 있어요. 카운터에 내요: 30·60분 5만동 · 90분 7만동 · 120분 10만동 (건식 · 포핸드는 60분 10만동 · 90분 12만동).\n네일 · 이발소는 팁이 포함된 가격이에요.\n예약 시간 15분 전에 와 주세요. 늦으면 남은 시간만 받을 수 있어요.\n어린이는 만 10세 이하 · 키 120cm까지예요 · 임신 중이면 태교마사지로 예약해 주세요.\n샤워할 수 있고, 잠긴 캐리어는 리셉션에 맡길 수 있어요 (귀중품은 직접 보관).", "en": "Massage prices do not include the mandatory service charge (tip), paid at the counter: 30/60 min 50,000₫ · 90 min 70,000₫ · 120 min 100,000₫ (dry/four-hands: 60 min 100,000₫ · 90 min 120,000₫).\nNail and barbershop prices include the tip.\nPlease arrive 15 minutes early — late arrivals get only the remaining time.\nKids: up to age 10 / 120 cm · if pregnant, book the prenatal massage.\nShower available; locked suitcases can be left at reception (keep valuables with you).", "vi": "Giá massage chưa gồm phí dịch vụ bắt buộc (tip), trả tại quầy: 30/60 phút 50.000₫ · 90 phút 70.000₫ · 120 phút 100.000₫ (massage khô/4 tay: 60 phút 100.000₫ · 90 phút 120.000₫).\nGiá nail và barbershop đã gồm tip.\nVui lòng đến trước 15 phút — đến trễ chỉ được phần thời gian còn lại.\nTrẻ em: đến 10 tuổi / 120 cm · nếu mang thai, vui lòng đặt massage bà bầu.\nCó phòng tắm; vali khóa có thể gửi tại lễ tân (tự giữ đồ quý)."}, "tags": [{"ko": "한시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"}, {"ko": "스파 · 네일 · 이발소", "en": "Spa · nail · barbershop", "vi": "Spa · nail · barbershop"}, {"ko": "한국어 응대", "en": "Korean-speaking", "vi": "Nói tiếng Hàn"}, {"ko": "짐 보관 · 샤워", "en": "Luggage storage & shower", "vi": "Giữ hành lý & tắm"}, {"ko": "키즈 · 태교 마사지", "en": "Kids & prenatal massage", "vi": "Massage trẻ em & bà bầu"}], "secOrder": ["마사지", "이발소", "네일"], "desc": {"ko": "한시장에서 걸어서 1분 거리예요.\n마사지 후 생망고와 디저트를 줘요.\n한국어가 잘 통하고, 짐을 맡기고 마지막 날 들르기 좋아요.\n2호점(아지트 M · 22 Hùng Vương)과 메뉴 · 가격이 같아요.", "en": "A one-minute walk from Han Market.\nFresh mango and dessert are served after your massage.\nKorean-speaking staff, and handy for your last day with luggage storage.\nSame menu and prices as Branch 2 (Azit M · 22 Hung Vuong).", "vi": "Cách chợ Hàn một phút đi bộ.\nSau massage có xoài tươi và tráng miệng.\nNhân viên nói tiếng Hàn, có giữ hành lý — tiện cho ngày cuối.\nMenu và giá giống chi nhánh 2 (Azit M · 22 Hùng Vương)."}}$j$::jsonb where id = 'azit-spa';

-- 2) 2호점 (새로 · 공개)
insert into public.shops (id, data, sort, published, updated_by)
select 'azit-m-spa', $j${"id": "azit-m-spa", "cat": "massage", "city": "danang", "name": {"ko": "아지트 M 스파 (2호점 · 멀티플렉스)", "en": "Azit M Spa (Branch 2 · Multiplex)", "vi": "AZIT Multiplex (Chi nhánh 2)"}, "address": {"ko": "22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng", "en": "22 Hung Vuong, Hai Chau 1, Hai Chau, Da Nang", "vi": "22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng"}, "geo": [16.0676, 108.2228], "geoApprox": true, "map": "https://www.google.com/maps/search/?api=1&query=22+Hung+Vuong,+Hai+Chau,+Da+Nang", "open": "10:00", "close": "24:00", "closed": [], "staffLangs": ["ko", "en", "vi"], "img": "", "imgPos": "50% 50%", "rating": 0, "reviews": 0, "verified": false, "menu": [{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "아로마스톤", "en": "Aroma stone", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "아로마스톤", "en": "Aroma stone", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}, "desc": {"ko": "원하는 오일을 고를 수 있어요 (오일에 따라 현장 추가 요금)", "en": "Choose your oil (extra charge on site for some oils)", "vi": "Choose your oil (extra charge on site for some oils)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "아로마바디", "en": "Aroma body", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 10세 이하 · 키 120cm까지", "en": "Up to age 10 · 120 cm", "vi": "Up to age 10 · 120 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "성장마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "태교마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "태교마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "건식마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 30, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "발마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 0, "name": {"ko": "포핸드", "en": "Four hands", "vi": "Massage 4 tay"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 60, "price": 0, "name": {"ko": "귀청소 콤보 1", "en": "Ear cleaning combo 1", "vi": "Combo lấy ráy tai 1"}, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 0, "name": {"ko": "귀청소 콤보 2", "en": "Ear cleaning combo 2", "vi": "Combo lấy ráy tai 2"}, "desc": {"ko": "족욕 + 면도 + 오이팩/마스크 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 0, "name": {"ko": "귀청소 콤보 3 (얼굴 제외)", "en": "Ear cleaning combo 3 (no face)", "vi": "Combo lấy ráy tai 3 (không mặt)"}, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 60, "price": 0, "name": {"ko": "스킨케어 콤보 1", "en": "Skin care combo 1", "vi": "Combo chăm sóc da 1"}, "desc": {"ko": "면도 + 얼굴 및 두피마사지 + 페이스 핫 스팀 + 피지, 블랙헤드 제거 + 오이팩/마스크팩 + 손발톱 정리 + 샴푸 + 두피 스케일링 + 드라이", "en": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry", "vi": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 90, "price": 0, "name": {"ko": "스페셜 콤보 2", "en": "Special combo 2", "vi": "Special combo 2"}, "desc": {"ko": "스킨케어 콤보 1 + 귀청소", "en": "Skin care combo 1 + ear cleaning", "vi": "Skin care combo 1 + ear cleaning"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 120, "price": 0, "name": {"ko": "스페셜 콤보 3", "en": "Special combo 3", "vi": "Special combo 3"}, "desc": {"ko": "세족 + 스킨케어 콤보 + 귀청소 + 전신마사지 + 태국식 스트레칭", "en": "Foot wash + skin care combo + ear cleaning + body massage + Thai stretch", "vi": "Foot wash + skin care combo + ear cleaning + body massage + Thai stretch"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "en": "Hand care special", "vi": "Chăm sóc tay đặc biệt"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "en": "Foot care special", "vi": "Chăm sóc chân đặc biệt"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "손 or 발 매니큐어 (케어 + 컬러)", "en": "Hand or foot manicure (care + color)", "vi": "Sơn tay hoặc chân"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "젤 디자인 네일아트", "en": "Gel design nail art", "vi": "Nail gel thiết kế"}, "desc": {"ko": "기본 디자인 기준 · 디자인에 따라 현장 추가 요금", "en": "Basic design · extra charge on site depending on design", "vi": "Basic design · extra charge on site depending on design"}}], "notice": {"ko": "마사지 가격에는 필수 서비스차지(필수 팁)가 빠져 있어요. 카운터에 내요: 30·60분 5만동 · 90분 7만동 · 120분 10만동 (건식 · 포핸드는 60분 10만동 · 90분 12만동).\n네일 · 이발소는 팁이 포함된 가격이에요.\n마지막 예약: 마사지 60분 밤 11시 · 90분 10시 반 · 120분 9시 / 네일 10:00~21:00 / 이발소 10:00~22:00.\n예약 시간 15분 전에 와 주세요. 늦으면 남은 시간만 받을 수 있어요.\n어린이는 만 10세 이하 · 키 120cm까지예요 · 임신 중이면 태교마사지로 예약해 주세요.\n샤워할 수 있고, 잠긴 캐리어는 리셉션에 맡길 수 있어요 (귀중품은 직접 보관).", "en": "Massage prices do not include the mandatory service charge (tip), paid at the counter: 30/60 min 50,000₫ · 90 min 70,000₫ · 120 min 100,000₫ (dry/four-hands: 60 min 100,000₫ · 90 min 120,000₫).\nNail and barbershop prices include the tip.\nLast booking: massage 60 min 11 PM · 90 min 10:30 PM · 120 min 9 PM / nail 10:00–21:00 / barbershop 10:00–22:00.\nPlease arrive 15 minutes early — late arrivals get only the remaining time.\nKids: up to age 10 / 120 cm · if pregnant, book the prenatal massage.\nShower available; locked suitcases can be left at reception (keep valuables with you).", "vi": "Giá massage chưa gồm phí dịch vụ bắt buộc (tip), trả tại quầy: 30/60 phút 50.000₫ · 90 phút 70.000₫ · 120 phút 100.000₫ (massage khô/4 tay: 60 phút 100.000₫ · 90 phút 120.000₫).\nGiá nail và barbershop đã gồm tip.\nNhận khách cuối: massage 60 phút 23:00 · 90 phút 22:30 · 120 phút 21:00 / nail 10:00–21:00 / barbershop 10:00–22:00.\nVui lòng đến trước 15 phút — đến trễ chỉ được phần thời gian còn lại.\nTrẻ em: đến 10 tuổi / 120 cm · nếu mang thai, vui lòng đặt massage bà bầu.\nCó phòng tắm; vali khóa có thể gửi tại lễ tân (tự giữ đồ quý)."}, "tags": [{"ko": "한시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"}, {"ko": "스파 · 네일 · 이발소", "en": "Spa · nail · barbershop", "vi": "Spa · nail · barbershop"}, {"ko": "한국어 응대", "en": "Korean-speaking", "vi": "Nói tiếng Hàn"}, {"ko": "자정까지 영업", "en": "Open until midnight", "vi": "Mở đến nửa đêm"}, {"ko": "키즈 · 태교 마사지", "en": "Kids & prenatal massage", "vi": "Massage trẻ em & bà bầu"}], "secOrder": ["마사지", "이발소", "네일"], "desc": {"ko": "스파 · 네일 · 이발소를 한곳에서 받는 아지트의 멀티플렉스 매장이에요.\n1호점 근처 큰길가에 있고, 밤 12시까지 열어요.\n오일 마사지는 원하는 오일을 고를 수 있고, 샤워도 할 수 있어요.\n1호점과 메뉴 · 가격이 같아요.", "en": "Azit's multiplex — spa, nails and barbershop under one roof.\nOn the main road near Branch 1, open until midnight.\nChoose your own oil for oil massages; shower available.\nSame menu and prices as Branch 1.", "vi": "Cơ sở multiplex của Azit — spa, nail và barbershop cùng một nơi.\nTrên đường lớn gần chi nhánh 1, mở đến nửa đêm.\nMassage dầu được chọn loại dầu; có phòng tắm.\nMenu và giá giống chi nhánh 1."}, "recommend": {"ko": "늦은 밤에 마사지 받고 싶은 분", "en": "Those who want a late-night massage", "vi": "Người muốn massage khuya"}}$j$::jsonb, coalesce((select sort from public.shops where id = 'azit-spa'), 0), true, 'universe81'
 where not exists (select 1 from public.shops where id = 'azit-m-spa');

-- 3) 검수 목록 (검수 대기)
insert into public.shop_sources (shop_id, review) values ('azit-spa', 'todo'), ('azit-m-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources
   set web = 'https://experiences.myrealtrip.com/products/4901371', review = 'todo', updated_at = now(),
       -- (업체 연락처 줄은 2026-12-04 에 저장소에서 지웠어요 · 이미 실행됨)
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object(
         'hours', case when shop_id = 'azit-spa' then '매일 09:00 - 22:00' else '매일 10:00 - 24:00 (네일 10-21 · 이발소 10-22)' end,
         'address', case when shop_id = 'azit-spa' then '16 Nguyễn Thái Học, Hải Châu, Đà Nẵng' else '22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng' end,
         -- (업체 연락처 줄은 2026-12-04 에 저장소에서 지웠어요 · 이미 실행됨)
         'menu', $j$[{"name": "아로마스톤", "name_ko": "아로마스톤", "minutes": 90, "price": ""}, {"name": "아로마스톤", "name_ko": "아로마스톤", "minutes": 120, "price": ""}, {"name": "아로마바디", "name_ko": "아로마바디", "minutes": 60, "price": ""}, {"name": "아로마바디", "name_ko": "아로마바디", "minutes": 90, "price": ""}, {"name": "아로마바디", "name_ko": "아로마바디", "minutes": 120, "price": ""}, {"name": "성장마사지", "name_ko": "성장마사지", "minutes": 60, "price": ""}, {"name": "성장마사지", "name_ko": "성장마사지", "minutes": 90, "price": ""}, {"name": "성장마사지", "name_ko": "성장마사지", "minutes": 120, "price": ""}, {"name": "태교마사지", "name_ko": "태교마사지", "minutes": 60, "price": ""}, {"name": "태교마사지", "name_ko": "태교마사지", "minutes": 90, "price": ""}, {"name": "건식마사지", "name_ko": "건식마사지", "minutes": 60, "price": ""}, {"name": "건식마사지", "name_ko": "건식마사지", "minutes": 90, "price": ""}, {"name": "건식마사지", "name_ko": "건식마사지", "minutes": 120, "price": ""}, {"name": "발마사지", "name_ko": "발마사지", "minutes": 30, "price": ""}, {"name": "발마사지", "name_ko": "발마사지", "minutes": 60, "price": ""}, {"name": "발마사지", "name_ko": "발마사지", "minutes": 90, "price": ""}, {"name": "발마사지", "name_ko": "발마사지", "minutes": 120, "price": ""}, {"name": "포핸드", "name_ko": "포핸드", "minutes": 60, "price": ""}, {"name": "포핸드", "name_ko": "포핸드", "minutes": 90, "price": ""}, {"name": "포핸드", "name_ko": "포핸드", "minutes": 120, "price": ""}, {"name": "귀청소 콤보 1", "name_ko": "귀청소 콤보 1", "minutes": 60, "price": ""}, {"name": "귀청소 콤보 2", "name_ko": "귀청소 콤보 2", "minutes": 90, "price": ""}, {"name": "귀청소 콤보 3 (얼굴 제외)", "name_ko": "귀청소 콤보 3 (얼굴 제외)", "minutes": 90, "price": ""}, {"name": "스킨케어 콤보 1", "name_ko": "스킨케어 콤보 1", "minutes": 60, "price": ""}, {"name": "스페셜 콤보 2", "name_ko": "스페셜 콤보 2", "minutes": 90, "price": ""}, {"name": "스페셜 콤보 3", "name_ko": "스페셜 콤보 3", "minutes": 120, "price": ""}, {"name": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "name_ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "minutes": 0, "price": ""}, {"name": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "name_ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "minutes": 0, "price": ""}, {"name": "손 or 발 매니큐어 (케어 + 컬러)", "name_ko": "손 or 발 매니큐어 (케어 + 컬러)", "minutes": 0, "price": ""}, {"name": "젤 디자인 네일아트", "name_ko": "젤 디자인 네일아트", "minutes": 0, "price": ""}]$j$::jsonb,
         'src', '["https://experiences.myrealtrip.com/products/4901371", "대표님 기본 정보 (2026-11-29)"]'::jsonb,
         'note_u81', '가격 = 마이리얼트립 옵션 가격 화면을 받아 채우기 (1 · 2호점 같음) · 마이리얼트립엔 아지트 스파가 멀티플렉스(22 Hùng Vương)로 확장 이전했다고 나옴 → 1호점(16 Nguyễn Thái Học) 영업 중인지 확인 · 무료 샌딩(2인 60분↑ · 1인 90분)은 스파 직접 예약 조건 → 엉클데이 손님도 되는지 확인')
 where shop_id in ('azit-spa', 'azit-m-spa');

-- 4) ⚠ 확인 필요
insert into public.shop_private (shop_id, notes) values ('azit-spa', '{}'::jsonb), ('azit-m-spa', '{}'::jsonb) on conflict (shop_id) do nothing;
update public.shop_private
   set notes = jsonb_set(coalesce(notes, '{}'::jsonb), '{review}',
         coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '옵션 가격|확장 이전|무료 샌딩|AZIT Multiplex'), '[]'::jsonb)
         || case when shop_id = 'azit-spa'
                 then '["메뉴 가격 비어 있음 — 마이리얼트립 옵션 가격 화면으로 채우기 (2호점과 같음)", "마이리얼트립엔 멀티플렉스로 확장 이전했다고 나와요 — 1호점(16 Nguyễn Thái Học) 영업 중인지 확인", "무료 샌딩(2인 60분↑ · 1인 90분)이 엉클데이 손님도 되는지 확인"]'::jsonb
                 else '["메뉴 가격 비어 있음 — 마이리얼트립 옵션 가격 화면으로 채우기 (1호점과 같음)", "사진 · 구글 지도(업체 수정에서 \"AZIT Multiplex\" 찾기) 연결", "무료 샌딩(2인 60분↑ · 1인 90분)이 엉클데이 손님도 되는지 확인"]'::jsonb end)
 where shop_id in ('azit-spa', 'azit-m-spa');

-- 5) 검색어
insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', x, '{}', 'universe81' from unnest(array['azit-spa', 'azit-m-spa']) x
 where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = x);
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || case when target = 'azit-spa' then array['아지트','아지트스파','azit','azit spa','아지트 1호점'] else array['아지트','아지트M','아지트 멀티플렉스','azit multiplex','azit m','아지트 2호점'] end) w),
       updated_at = now(), updated_by = 'universe81'
 where kind = 'shop' and target in ('azit-spa', 'azit-m-spa');

select id, published, data->'name'->>'ko' as name, data->>'open' as open, data->>'close' as close, jsonb_array_length(data->'menu') as menus from public.shops where id in ('azit-spa', 'azit-m-spa');

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u81' from public.shop_sources src where src.shop_id = s.id and s.id = 'azit-spa' and src.crawled ? 'before_u81';
-- delete from public.shops where id = 'azit-m-spa';
-- ===============================================================
-- universe82: 💆 아지트 스파 → 아지트 M 스파 (멀티플렉스) 하나로 · 가격 넣기 (2026-11-29)
--  · 대표님 확인: 지금 영업하는 곳은 22 Hùng Vương (아지트 M · 멀티플렉스) 한 곳뿐 → 기존 '아지트스파'(azit-spa) 페이지를 이 매장으로 바꿔요
--  · universe81 에서 만든 2호점 페이지(azit-m-spa)는 숨기고, 그 주소로 오면 이 페이지로 넘어가요 (aliases) · 81을 안 돌렸어도 이것만 돌리면 돼요
--  · 가격: 마이리얼트립 옵션 가격(원 · 2026-12-01 기준 화면)을 동으로 바꿔 만 동 단위로 맞췄어요 (환산 = 원 ÷ 0.055 · 사이트 '약 ₩' 계산과 같은 비율)
--          메뉴 이름도 그 화면 이름 그대로 · 네일 매니큐어 · 젤 디자인은 캡처에 가격이 없어 '상담 후 안내'
--  · 구글 지도 연결(gplace)은 예전 매장이라 지워요 → 업체 수정에서 'AZIT Multiplex' 찾기
--  · 백업 before_u82 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.shop_sources (shop_id, review) values ('azit-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u82', s.data)
  from public.shops s where s.id = src.shop_id and s.id = 'azit-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u82');

update public.shops set data = (data - 'gplace') || $j${"name": {"ko": "아지트 M 스파 (멀티플렉스)", "en": "Azit M Spa (AZIT Multiplex)", "vi": "AZIT Multiplex"}, "address": {"ko": "22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng", "en": "22 Hung Vuong, Hai Chau 1, Hai Chau, Da Nang", "vi": "22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng"}, "geo": [16.0679, 108.2232], "geoApprox": true, "map": "https://www.google.com/maps/search/?api=1&query=22+Hung+Vuong,+Hai+Chau,+Da+Nang", "open": "10:00", "close": "24:00", "closed": [], "staffLangs": ["ko", "en", "vi"], "menu": [{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 420000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}, "krw": 23291}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 550000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}, "krw": 30099}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 480000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 26217, "desc": {"ko": "원하는 오일을 고를 수 있어요 (오일에 따라 현장 추가 요금)", "en": "Choose your oil (extra charge on site for some oils)", "vi": "Choose your oil (extra charge on site for some oils)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 33024}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 720000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 39775}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}, "krw": 35443}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 780000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}, "krw": 42701}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}, "krw": 28636}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}, "krw": 35443}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 780000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}, "krw": 42701}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 810000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}, "krw": 44614}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 390000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "krw": 21322, "desc": {"ko": "만 10세 이하 · 키 120cm까지", "en": "Up to age 10 · 120 cm", "vi": "Up to age 10 · 120 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "krw": 27679}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}, "krw": 28636}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}, "krw": 35443}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 60, "price": 400000, "name": {"ko": "귀청소 콤보 1", "en": "Ear cleaning combo 1", "vi": "Combo lấy ráy tai 1"}, "krw": 21885, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 490000, "name": {"ko": "귀청소 콤보 2", "en": "Ear cleaning combo 2", "vi": "Combo lấy ráy tai 2"}, "krw": 26723, "desc": {"ko": "족욕 + 면도 + 오이팩/마스크 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 490000, "name": {"ko": "귀청소 콤보 3", "en": "Ear cleaning combo 3", "vi": "Combo lấy ráy tai 3"}, "krw": 26723, "desc": {"ko": "얼굴 제외 · 족욕 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "No face · foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "No face · foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 60, "price": 490000, "name": {"ko": "스킨케어 스페셜 콤보 1", "en": "Skin care special combo 1", "vi": "Skin care special combo 1"}, "krw": 26723, "desc": {"ko": "면도 + 얼굴 및 두피마사지 + 페이스 핫 스팀 + 피지, 블랙헤드 제거 + 오이팩/마스크팩 + 손발톱 정리 + 샴푸 + 두피 스케일링 + 드라이", "en": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry", "vi": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 90, "price": 570000, "name": {"ko": "스킨케어 스페셜 콤보 2", "en": "Skin care special combo 2", "vi": "Skin care special combo 2"}, "krw": 31561, "desc": {"ko": "콤보 1 + 귀청소", "en": "Combo 1 + ear cleaning", "vi": "Combo 1 + ear cleaning"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 120, "price": 660000, "name": {"ko": "스킨케어 스페셜 콤보 3", "en": "Skin care special combo 3", "vi": "Skin care special combo 3"}, "krw": 36400, "desc": {"ko": "세족 + 콤보 1 + 귀청소 + 전신마사지 + 태국식 스트레칭", "en": "Foot wash + combo 1 + ear cleaning + body massage + Thai stretch", "vi": "Foot wash + combo 1 + ear cleaning + body massage + Thai stretch"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 20, "price": 230000, "name": {"ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "en": "Hand care special (care + nourish + exfoliation)", "vi": "Chăm sóc tay đặc biệt"}, "krw": 12602}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 40, "price": 380000, "name": {"ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "en": "Foot care special (care + nourish + exfoliation + mini massage)", "vi": "Chăm sóc chân đặc biệt"}, "krw": 20928}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "손 or 발 매니큐어 (케어 + 컬러)", "en": "Hand or foot manicure (care + color)", "vi": "Sơn tay hoặc chân"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 0, "price": 0, "name": {"ko": "젤 디자인 네일아트", "en": "Gel design nail art", "vi": "Nail gel thiết kế"}, "desc": {"ko": "기본 디자인 기준 · 디자인에 따라 현장 추가 요금", "en": "Basic design · extra charge on site depending on design", "vi": "Basic design · extra charge on site depending on design"}}], "notice": {"ko": "마사지 가격에는 필수 서비스차지(필수 팁)가 빠져 있어요. 카운터에 내요: 30·60분 5만동 · 90분 7만동 · 120분 10만동 (건식 · 포핸드는 60분 10만동 · 90분 12만동).\n네일 · 이발소는 팁이 포함된 가격이에요.\n가격은 마이리얼트립 판매가(원)를 동으로 바꿔 만 동 단위로 맞춘 값이에요 · 예약할 때 다시 확인해 드려요.\n마지막 예약: 마사지 60분 밤 11시 · 90분 10시 반 · 120분 9시 / 네일 10:00~21:00 / 이발소 10:00~22:00.\n예약 시간 15분 전에 와 주세요. 늦으면 남은 시간만 받을 수 있어요.\n어린이는 만 10세 이하 · 키 120cm까지예요 · 임신 중이면 태교 마사지로 예약해 주세요.\n샤워할 수 있고, 잠긴 캐리어는 리셉션에 맡길 수 있어요 (귀중품은 직접 보관).", "en": "Massage prices do not include the mandatory service charge (tip), paid at the counter: 30/60 min 50,000₫ · 90 min 70,000₫ · 120 min 100,000₫ (dry/four-hands: 60 min 100,000₫ · 90 min 120,000₫).\nNail and barbershop prices include the tip.\nPrices are MyRealTrip prices (KRW) converted to VND and rounded to 10,000₫ — we confirm when you book.\nLast booking: massage 60 min 11 PM · 90 min 10:30 PM · 120 min 9 PM / nail 10:00–21:00 / barbershop 10:00–22:00.\nPlease arrive 15 minutes early — late arrivals get only the remaining time.\nKids: up to age 10 / 120 cm · if pregnant, book the prenatal massage.\nShower available; locked suitcases can be left at reception (keep valuables with you).", "vi": "Giá massage chưa gồm phí dịch vụ bắt buộc (tip), trả tại quầy: 30/60 phút 50.000₫ · 90 phút 70.000₫ · 120 phút 100.000₫ (massage khô/4 tay: 60 phút 100.000₫ · 90 phút 120.000₫).\nGiá nail và barbershop đã gồm tip.\nGiá quy đổi từ giá MyRealTrip (KRW) sang VND, làm tròn 10.000₫ — sẽ xác nhận khi đặt.\nNhận khách cuối: massage 60 phút 23:00 · 90 phút 22:30 · 120 phút 21:00 / nail 10:00–21:00 / barbershop 10:00–22:00.\nVui lòng đến trước 15 phút — đến trễ chỉ được phần thời gian còn lại.\nTrẻ em: đến 10 tuổi / 120 cm · nếu mang thai, vui lòng đặt massage bà bầu.\nCó phòng tắm; vali khóa có thể gửi tại lễ tân (tự giữ đồ quý)."}, "secOrder": ["마사지", "이발소", "네일"], "aliases": ["azit-m-spa"], "tags": [{"ko": "한시장 근처", "en": "Near Han Market", "vi": "Gần chợ Hàn"}, {"ko": "스파 · 네일 · 이발소", "en": "Spa · nail · barbershop", "vi": "Spa · nail · barbershop"}, {"ko": "한국어 응대", "en": "Korean-speaking", "vi": "Nói tiếng Hàn"}, {"ko": "자정까지 영업", "en": "Open until midnight", "vi": "Mở đến nửa đêm"}, {"ko": "아동 성장 · 태교 마사지", "en": "Kids & prenatal massage", "vi": "Massage trẻ em & bà bầu"}], "desc": {"ko": "아지트 스파가 스파 · 네일 · 이발소를 한곳에 모은 멀티플렉스로 넓혀 옮겼어요.\n한시장 근처 큰길가에 있고, 밤 12시까지 열어요.\n오일 마사지는 원하는 오일을 고를 수 있고, 샤워도 할 수 있어요.\n예전 16 Nguyễn Thái Học 매장이 아니라 22 Hùng Vương 매장이에요.", "en": "Azit Spa has expanded and moved into a multiplex with spa, nails and barbershop under one roof.\nOn the main road near Han Market, open until midnight.\nChoose your own oil for oil massages; shower available.\nNote: it is now at 22 Hung Vuong, not the old 16 Nguyen Thai Hoc shop.", "vi": "Azit Spa đã mở rộng và chuyển sang cơ sở multiplex gồm spa, nail và barbershop.\nTrên đường lớn gần chợ Hàn, mở đến nửa đêm.\nMassage dầu được chọn loại dầu; có phòng tắm.\nLưu ý: nay ở 22 Hùng Vương, không còn ở 16 Nguyễn Thái Học."}, "recommend": {"ko": "한시장 구경 뒤 늦게까지 쉬고 싶은 분", "en": "Those who want to relax late after Han Market", "vi": "Người muốn thư giãn muộn sau khi đi chợ Hàn"}}$j$::jsonb where id = 'azit-spa';
update public.shops set published = false where id = 'azit-m-spa';
-- 가격표 이미지 (엉클데이가 새로 그림 · tools/price-card.py)
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/azit-m-spa-2612.webp", "cap": "가격표 (마이리얼트립 판매가 환산 · 2026년 12월)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/azit'), '[]'::jsonb))
 where id = 'azit-spa';

update public.shop_sources
   set web = 'https://experiences.myrealtrip.com/products/4901371', review = 'todo', updated_at = now(),
       -- (업체 연락처 줄은 2026-12-04 에 저장소에서 지웠어요 · 이미 실행됨)
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft' - 'note_u81') || jsonb_build_object(
         'hours', '매일 10:00 - 24:00 (네일 10-21 · 이발소 10-22)', 'address', '22 Hùng Vương, Hải Châu 1, Hải Châu, Đà Nẵng',
         'menu', $j$[{"name": "발 마사지", "name_ko": "발 마사지", "minutes": 60, "price": "420.000đ", "krw": 23291}, {"name": "발 마사지", "name_ko": "발 마사지", "minutes": 90, "price": "550.000đ", "krw": 30099}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 60, "price": "480.000đ", "krw": 26217}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 90, "price": "600.000đ", "krw": 33024}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 120, "price": "720.000đ", "krw": 39775}, {"name": "아로마 스톤 마사지", "name_ko": "아로마 스톤 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "아로마 스톤 마사지", "name_ko": "아로마 스톤 마사지", "minutes": 120, "price": "780.000đ", "krw": 42701}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 60, "price": "520.000đ", "krw": 28636}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "포핸드 마사지", "name_ko": "포핸드 마사지", "minutes": 60, "price": "780.000đ", "krw": 42701}, {"name": "포핸드 마사지", "name_ko": "포핸드 마사지", "minutes": 90, "price": "810.000đ", "krw": 44614}, {"name": "아동 성장 마사지", "name_ko": "아동 성장 마사지", "minutes": 60, "price": "390.000đ", "krw": 21322}, {"name": "아동 성장 마사지", "name_ko": "아동 성장 마사지", "minutes": 90, "price": "500.000đ", "krw": 27679}, {"name": "태교 마사지", "name_ko": "태교 마사지", "minutes": 60, "price": "520.000đ", "krw": 28636}, {"name": "태교 마사지", "name_ko": "태교 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "귀청소 콤보 1", "name_ko": "귀청소 콤보 1", "minutes": 60, "price": "400.000đ", "krw": 21885}, {"name": "귀청소 콤보 2", "name_ko": "귀청소 콤보 2", "minutes": 90, "price": "490.000đ", "krw": 26723}, {"name": "귀청소 콤보 3", "name_ko": "귀청소 콤보 3", "minutes": 90, "price": "490.000đ", "krw": 26723}, {"name": "스킨케어 스페셜 콤보 1", "name_ko": "스킨케어 스페셜 콤보 1", "minutes": 60, "price": "490.000đ", "krw": 26723}, {"name": "스킨케어 스페셜 콤보 2", "name_ko": "스킨케어 스페셜 콤보 2", "minutes": 90, "price": "570.000đ", "krw": 31561}, {"name": "스킨케어 스페셜 콤보 3", "name_ko": "스킨케어 스페셜 콤보 3", "minutes": 120, "price": "660.000đ", "krw": 36400}, {"name": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "name_ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "minutes": 20, "price": "230.000đ", "krw": 12602}, {"name": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "name_ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "minutes": 40, "price": "380.000đ", "krw": 20928}, {"name": "손 or 발 매니큐어 (케어 + 컬러)", "name_ko": "손 or 발 매니큐어 (케어 + 컬러)", "minutes": 0, "price": "", "krw": null}, {"name": "젤 디자인 네일아트", "name_ko": "젤 디자인 네일아트", "minutes": 0, "price": "", "krw": null}]$j$::jsonb,
         'note_u82', '1호점(16 Nguyễn Thái Học)은 영업 안 함 (대표님 확인 2026-11-29) · 가격 = 마이리얼트립 원화 판매가 ÷ 0.055 · 만 동 반올림 · 매니큐어 · 젤 디자인 가격 확인 필요')
 where shop_id = 'azit-spa';
update public.shop_sources set review = 'done', updated_at = now() where shop_id = 'azit-m-spa';

insert into public.shop_private (shop_id, notes) values ('azit-spa', '{}'::jsonb) on conflict (shop_id) do nothing;
update public.shop_private
   set notes = jsonb_set(coalesce(notes, '{}'::jsonb), '{review}',
         coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '옵션 가격|확장 이전|무료 샌딩|AZIT Multiplex|매니큐어'), '[]'::jsonb)
         || '["구글 지도 · 사진 다시 연결 — 업체 수정에서 \"AZIT Multiplex\" 찾기 (예전 매장 사진이면 바꾸기)", "손 or 발 매니큐어 · 젤 디자인 네일아트 가격 확인", "무료 샌딩(2인 60분↑ · 1인 90분)이 엉클데이 손님도 되는지 확인"]'::jsonb)
 where shop_id = 'azit-spa';
update public.shop_private set notes = notes - 'review' where shop_id = 'azit-m-spa';

insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', 'azit-spa', '{}', 'universe82' where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = 'azit-spa');
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['아지트','아지트스파','아지트M','아지트 M 스파','아지트 멀티플렉스','azit','azit spa','azit multiplex']) w), updated_at = now(), updated_by = 'universe82'
 where kind = 'shop' and target = 'azit-spa';

select id, published, data->'name'->>'ko' as name, data->'address'->>'ko' as address, jsonb_array_length(data->'menu') as menus from public.shops where id in ('azit-spa', 'azit-m-spa');

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u82' from public.shop_sources src where src.shop_id = s.id and s.id = 'azit-spa' and src.crawled ? 'before_u82';
-- ===============================================================
-- universe83: 💅 아지트 M 스파 네일 가격 채우기 (2026-12-02)
--  출처: 마이리얼트립 옵션 가격 화면 (대표님 캡처) — 원 ÷ 0.055 · 만 동 반올림 (universe82 와 같은 방법)
--  · 손 or 발 매니큐어 (케어 + 컬러) 40분 ₩12,939 → 240,000₫
--  · 남성 발 관리 (케어+각질제거+스크럽+미니마사지) 40분 ₩20,534 → 370,000₫ (새로 · 이름은 화면 그대로)
--  · 젤 디자인 네일아트: 지금 옵션 목록에 없어(판매 안 함) 메뉴에서 빼요 — 필요하면 업체 수정에서 다시 넣으면 돼요
--  · 가격표 이미지도 다시 그렸어요 · universe82 다음에 실행 · 백업 before_u83 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u83', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id = 'azit-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u83');

update public.shops set data = jsonb_set(data, '{menu}', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 420000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}, "krw": 23291}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 550000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}, "krw": 30099}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 480000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 26217, "desc": {"ko": "원하는 오일을 고를 수 있어요 (오일에 따라 현장 추가 요금)", "en": "Choose your oil (extra charge on site for some oils)", "vi": "Choose your oil (extra charge on site for some oils)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 33024}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 720000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "krw": 39775}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}, "krw": 35443}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 780000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}, "krw": 42701}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}, "krw": 28636}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}, "krw": 35443}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 780000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}, "krw": 42701}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 810000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}, "krw": 44614}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 390000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "krw": 21322, "desc": {"ko": "만 10세 이하 · 키 120cm까지", "en": "Up to age 10 · 120 cm", "vi": "Up to age 10 · 120 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "krw": 27679}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}, "krw": 28636}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}, "krw": 35443}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 60, "price": 400000, "name": {"ko": "귀청소 콤보 1", "en": "Ear cleaning combo 1", "vi": "Combo lấy ráy tai 1"}, "krw": 21885, "desc": {"ko": "족욕 + 손발톱 정리 + 귀청소 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry", "vi": "Foot bath + nail trim + ear cleaning + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 490000, "name": {"ko": "귀청소 콤보 2", "en": "Ear cleaning combo 2", "vi": "Combo lấy ráy tai 2"}, "krw": 26723, "desc": {"ko": "족욕 + 면도 + 오이팩/마스크 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "Foot bath + shave + cucumber/mask + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 귀청소", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 490000, "name": {"ko": "귀청소 콤보 3", "en": "Ear cleaning combo 3", "vi": "Combo lấy ráy tai 3"}, "krw": 26723, "desc": {"ko": "얼굴 제외 · 족욕 + 손발톱 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피마사지 + 드라이", "en": "No face · foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry", "vi": "No face · foot bath + nails + ear cleaning + Thai stretch + mini massage + shampoo + scalp massage + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 60, "price": 490000, "name": {"ko": "스킨케어 스페셜 콤보 1", "en": "Skin care special combo 1", "vi": "Skin care special combo 1"}, "krw": 26723, "desc": {"ko": "면도 + 얼굴 및 두피마사지 + 페이스 핫 스팀 + 피지, 블랙헤드 제거 + 오이팩/마스크팩 + 손발톱 정리 + 샴푸 + 두피 스케일링 + 드라이", "en": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry", "vi": "Shave + face & scalp massage + hot steam + sebum/blackhead removal + mask + nails + shampoo + scalp scaling + blow-dry"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 90, "price": 570000, "name": {"ko": "스킨케어 스페셜 콤보 2", "en": "Skin care special combo 2", "vi": "Skin care special combo 2"}, "krw": 31561, "desc": {"ko": "콤보 1 + 귀청소", "en": "Combo 1 + ear cleaning", "vi": "Combo 1 + ear cleaning"}}, {"sec": {"ko": "이발소 > 스킨케어", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 120, "price": 660000, "name": {"ko": "스킨케어 스페셜 콤보 3", "en": "Skin care special combo 3", "vi": "Skin care special combo 3"}, "krw": 36400, "desc": {"ko": "세족 + 콤보 1 + 귀청소 + 전신마사지 + 태국식 스트레칭", "en": "Foot wash + combo 1 + ear cleaning + body massage + Thai stretch", "vi": "Foot wash + combo 1 + ear cleaning + body massage + Thai stretch"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 20, "price": 230000, "name": {"ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "en": "Hand care special (care + nourish + exfoliation)", "vi": "Chăm sóc tay đặc biệt"}, "krw": 12602}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 40, "price": 380000, "name": {"ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "en": "Foot care special (care + nourish + exfoliation + mini massage)", "vi": "Chăm sóc chân đặc biệt"}, "krw": 20928}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 40, "price": 370000, "krw": 20534, "name": {"ko": "남성 발 관리 (케어+각질제거+스크럽+미니마사지)", "en": "Men's foot care (care + exfoliation + scrub + mini massage)", "vi": "Chăm sóc chân nam"}}, {"sec": {"ko": "네일", "en": "Nail", "vi": "Nail"}, "min": 40, "price": 240000, "name": {"ko": "손 or 발 매니큐어 (케어 + 컬러)", "en": "Hand or foot manicure (care + color)", "vi": "Sơn tay hoặc chân"}, "krw": 12939}]$j$::jsonb) where id = 'azit-spa';
update public.shops set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/azit-m-spa-2612b.webp", "cap": "가격표 (마이리얼트립 판매가 환산 · 2026년 12월)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/azit'), '[]'::jsonb))
 where id = 'azit-spa';
update public.shop_sources set updated_at = now(), crawled = (coalesce(crawled, '{}'::jsonb) - 'draft') || jsonb_build_object('menu', $j$[{"name": "발 마사지", "name_ko": "발 마사지", "minutes": 60, "price": "420.000đ", "krw": 23291}, {"name": "발 마사지", "name_ko": "발 마사지", "minutes": 90, "price": "550.000đ", "krw": 30099}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 60, "price": "480.000đ", "krw": 26217}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 90, "price": "600.000đ", "krw": 33024}, {"name": "아로마 바디 마사지", "name_ko": "아로마 바디 마사지", "minutes": 120, "price": "720.000đ", "krw": 39775}, {"name": "아로마 스톤 마사지", "name_ko": "아로마 스톤 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "아로마 스톤 마사지", "name_ko": "아로마 스톤 마사지", "minutes": 120, "price": "780.000đ", "krw": 42701}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 60, "price": "520.000đ", "krw": 28636}, {"name": "건식 마사지", "name_ko": "건식 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "포핸드 마사지", "name_ko": "포핸드 마사지", "minutes": 60, "price": "780.000đ", "krw": 42701}, {"name": "포핸드 마사지", "name_ko": "포핸드 마사지", "minutes": 90, "price": "810.000đ", "krw": 44614}, {"name": "아동 성장 마사지", "name_ko": "아동 성장 마사지", "minutes": 60, "price": "390.000đ", "krw": 21322}, {"name": "아동 성장 마사지", "name_ko": "아동 성장 마사지", "minutes": 90, "price": "500.000đ", "krw": 27679}, {"name": "태교 마사지", "name_ko": "태교 마사지", "minutes": 60, "price": "520.000đ", "krw": 28636}, {"name": "태교 마사지", "name_ko": "태교 마사지", "minutes": 90, "price": "640.000đ", "krw": 35443}, {"name": "귀청소 콤보 1", "name_ko": "귀청소 콤보 1", "minutes": 60, "price": "400.000đ", "krw": 21885}, {"name": "귀청소 콤보 2", "name_ko": "귀청소 콤보 2", "minutes": 90, "price": "490.000đ", "krw": 26723}, {"name": "귀청소 콤보 3", "name_ko": "귀청소 콤보 3", "minutes": 90, "price": "490.000đ", "krw": 26723}, {"name": "스킨케어 스페셜 콤보 1", "name_ko": "스킨케어 스페셜 콤보 1", "minutes": 60, "price": "490.000đ", "krw": 26723}, {"name": "스킨케어 스페셜 콤보 2", "name_ko": "스킨케어 스페셜 콤보 2", "minutes": 90, "price": "570.000đ", "krw": 31561}, {"name": "스킨케어 스페셜 콤보 3", "name_ko": "스킨케어 스페셜 콤보 3", "minutes": 120, "price": "660.000đ", "krw": 36400}, {"name": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "name_ko": "손 케어 스페셜 (케어 + 영양 + 각질제거)", "minutes": 20, "price": "230.000đ", "krw": 12602}, {"name": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "name_ko": "발 케어 스페셜 (케어 + 영양 + 각질제거 + 미니마사지)", "minutes": 40, "price": "380.000đ", "krw": 20928}, {"name": "남성 발 관리 (케어+각질제거+스크럽+미니마사지)", "name_ko": "남성 발 관리 (케어+각질제거+스크럽+미니마사지)", "minutes": 40, "price": "370.000đ", "krw": 20534}, {"name": "손 or 발 매니큐어 (케어 + 컬러)", "name_ko": "손 or 발 매니큐어 (케어 + 컬러)", "minutes": 40, "price": "240.000đ", "krw": 12939}]$j$::jsonb) where shop_id = 'azit-spa';
update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '매니큐어'), '[]'::jsonb))
 where shop_id = 'azit-spa' and notes ? 'review';

select m->'name'->>'ko' as name, m->>'min' as min, m->>'price' as price from public.shops s, jsonb_array_elements(s.data->'menu') m where s.id = 'azit-spa' and m->'sec'->>'ko' = '네일';
-- ===============================================================
-- universe84: 🧾 아지트 M 스파 메뉴 · 가격 = 대표님이 올린 가게 가격표 그대로 (2026-12-02)
--  출처: 업체 수정 > 가격표 사진 4장 (이발관 · 네일 팁표 / AZIT NAIL 메뉴판 / 귀청소 서비스 / 스킨케어 서비스)
--  · 이름 · 카테고리는 가게 메뉴판 말 그대로 (이발관 > 귀청소 서비스 · 스킨케어 서비스 / 네일 > 베이직케어 · 스페셜케어 · 젤네일&디자인 · 옵션)
--  · 메뉴판 오타만 고쳤어요: 젤리1-2 → 컬러 1-2 · 역양 → 영양 · 미나마사지 → 미니마사지
--  · 소요 시간이 '약 35~40분' 처럼 범위면 긴 쪽(40분)으로 예약 칸을 잡고, 범위는 설명에 적어요
--  · 마사지 15개는 그대로 두고 '마이리얼트립 원화 환산' 흔적(krw · 메모)은 모두 지워요 — 다른 업체(뷰스파 안내문)도 같이
--  · 실행 뒤 관리자 새로고침(F5) · 백업 before_u84
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u84', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id = 'azit-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u84');

-- 1) 메뉴 · 카테고리 순서
update public.shops
   set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 420000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 550000, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 480000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}, "desc": {"ko": "원하는 오일을 고를 수 있어요 (오일에 따라 현장 추가 요금)", "en": "Choose your oil (extra charge on site for some oils)", "vi": "Choose your oil (extra charge on site for some oils)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 600000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 720000, "name": {"ko": "아로마 바디 마사지", "en": "Aroma body massage", "vi": "Massage body tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 780000, "name": {"ko": "아로마 스톤 마사지", "en": "Aroma stone massage", "vi": "Massage đá nóng tinh dầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "건식 마사지", "en": "Dry massage", "vi": "Massage khô"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 780000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 810000, "name": {"ko": "포핸드 마사지", "en": "Four hands massage", "vi": "Massage 4 tay"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 390000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 10세 이하 · 키 120cm까지", "en": "Up to age 10 · 120 cm", "vi": "Up to age 10 · 120 cm"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 500000, "name": {"ko": "아동 성장 마사지", "en": "Kids growth massage", "vi": "Massage trẻ em"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 520000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 640000, "name": {"ko": "태교 마사지", "en": "Prenatal massage", "vi": "Massage bà bầu"}}, {"sec": {"ko": "이발관 > 귀청소 서비스", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 60, "price": 450000, "name": {"ko": "콤보 1", "en": "Combo 1", "vi": "Combo 1"}, "desc": {"ko": "족욕 + 손발톱 기본 정리 + 귀청소 + 샴푸 + 두피 마사지 + 드라이", "en": "Foot bath + basic nail care + ear cleaning + shampoo + scalp massage + dry", "vi": "Foot bath + basic nail care + ear cleaning + shampoo + scalp massage + dry"}}, {"sec": {"ko": "이발관 > 귀청소 서비스", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 550000, "name": {"ko": "콤보 2", "en": "Combo 2", "vi": "Combo 2"}, "desc": {"ko": "족욕 + 면도 + 오이팩/마스크 + 손발톱 기본 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피 마사지 + 드라이", "en": "Foot bath + shave + cucumber pack/mask + basic nail care + ear cleaning + Thai stretching + mini massage + shampoo + scalp massage + dry", "vi": "Foot bath + shave + cucumber pack/mask + basic nail care + ear cleaning + Thai stretching + mini massage + shampoo + scalp massage + dry"}}, {"sec": {"ko": "이발관 > 귀청소 서비스", "en": "Barbershop > Ear cleaning", "vi": "Barbershop > Lấy ráy tai"}, "min": 90, "price": 550000, "name": {"ko": "콤보 3 (얼굴 터치 제외 콤보)", "en": "Combo 3 (combo excluding face touch)", "vi": "Combo 3 (combo excluding face touch)"}, "desc": {"ko": "족욕 + 손발톱 기본 정리 + 귀청소 + 태국식 스트레칭 + 미니 마사지 + 샴푸 + 두피 마사지 + 드라이", "en": "Foot bath + basic nail care + ear cleaning + Thai stretching + mini massage + shampoo + scalp massage + dry", "vi": "Foot bath + basic nail care + ear cleaning + Thai stretching + mini massage + shampoo + scalp massage + dry"}}, {"sec": {"ko": "이발관 > 스킨케어 서비스", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 60, "price": 550000, "name": {"ko": "스킨 케어 콤보", "en": "Skin care combo", "vi": "Skin care combo"}, "desc": {"ko": "족욕 → 면도 → 얼굴, 두피 마사지 → 페이스 핫스팀 → 피지, 블랙헤드 제거 → 오이팩 / 마스크팩 → 손발톱 기본 정리 → 샴푸 → 두피 마사지 → 드라이", "en": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → mask pack → basic nail care → shampoo → scalp massage → dry", "vi": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → mask pack → basic nail care → shampoo → scalp massage → dry"}}, {"sec": {"ko": "이발관 > 스킨케어 서비스", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 90, "price": 650000, "name": {"ko": "아지트 스페셜 콤보", "en": "Azit special combo", "vi": "Azit special combo"}, "desc": {"ko": "족욕 → 면도 → 얼굴, 두피 마사지 → 페이스 핫스팀 → 피지, 블랙헤드 제거 → 오이팩 / 마스크팩 → 귀청소 → 손발톱 기본 정리 → 샴푸 → 두피 마사지 → 드라이", "en": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → mask pack → ear cleaning → basic nail care → shampoo → scalp massage → dry", "vi": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → mask pack → ear cleaning → basic nail care → shampoo → scalp massage → dry"}}, {"sec": {"ko": "이발관 > 스킨케어 서비스", "en": "Barbershop > Skin care", "vi": "Barbershop > Chăm sóc da"}, "min": 120, "price": 750000, "name": {"ko": "스킨 케어 스페셜 콤보", "en": "Skin care special combo", "vi": "Skin care special combo"}, "desc": {"ko": "족욕 → 면도 → 얼굴, 두피 마사지 → 페이스 핫스팀 → 피지, 블랙헤드 제거 → 오이팩 / 마스크팩 → 귀청소 → 손발톱 기본 정리 → 미니 전신 마사지 → 태국식 스트레칭 → 샴푸 → 두피 마사지 → 드라이", "en": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → cucumber pack/mask → ear cleaning → basic nail care → mini body massage → Thai stretching → shampoo → scalp massage → dry", "vi": "Foot bath → shaving → facial, scalp massage → facial hot steam → removing sebum → cucumber pack/mask → ear cleaning → basic nail care → mini body massage → Thai stretching → shampoo → scalp massage → dry"}}, {"sec": {"ko": "네일 > 베이직케어", "en": "Nail > Basic Care", "vi": "Nail > Basic Care"}, "min": 40, "price": 250000, "name": {"ko": "손or발 일반 매니큐어", "en": "Manicure or Pedicure", "vi": "Manicure or Pedicure"}, "desc": {"ko": "약 35~40분", "en": "About 35-40 min", "vi": "About 35-40 min"}}, {"sec": {"ko": "네일 > 베이직케어", "en": "Nail > Basic Care", "vi": "Nail > Basic Care"}, "min": 40, "price": 280000, "name": {"ko": "키즈 손or발 일반 매니큐어", "en": "Kids Manicure or Pedicure", "vi": "Kids Manicure or Pedicure"}, "desc": {"ko": "약 35~40분", "en": "About 35-40 min", "vi": "About 35-40 min"}}, {"sec": {"ko": "네일 > 스페셜케어", "en": "Nail > Special Care", "vi": "Nail > Special Care"}, "min": 25, "price": 260000, "name": {"ko": "손 케어 스페셜 (케어+영양+각질+스크럽)", "en": "Hand Special Care (Care + Nutrition + Cuticle + Scrub)", "vi": "Hand Special Care (Care + Nutrition + Cuticle + Scrub)"}, "desc": {"ko": "약 20~25분", "en": "About 20-25 min", "vi": "About 20-25 min"}}, {"sec": {"ko": "네일 > 스페셜케어", "en": "Nail > Special Care", "vi": "Nail > Special Care"}, "min": 45, "price": 430000, "name": {"ko": "발 케어 스페셜 (케어+영양+각질+스크럽+발마사지)", "en": "Foot Special Care (Care + Nutrition + Cuticle + Scrub + Foot Massage)", "vi": "Foot Special Care (Care + Nutrition + Cuticle + Scrub + Foot Massage)"}, "desc": {"ko": "약 40~45분", "en": "About 40-45 min", "vi": "About 40-45 min"}}, {"sec": {"ko": "네일 > 스페셜케어", "en": "Nail > Special Care", "vi": "Nail > Special Care"}, "min": 25, "price": 280000, "name": {"ko": "남성 손관리 (케어+영양+스크럽+미니마사지)", "en": "Man's Hand Care (Care + Cuticle + Scrub + Mini Massage)", "vi": "Man's Hand Care (Care + Cuticle + Scrub + Mini Massage)"}, "desc": {"ko": "약 20~25분", "en": "About 20-25 min", "vi": "About 20-25 min"}}, {"sec": {"ko": "네일 > 스페셜케어", "en": "Nail > Special Care", "vi": "Nail > Special Care"}, "min": 45, "price": 450000, "name": {"ko": "남성 발 관리 (케어+각질+스크럽+발마사지)", "en": "Man's Foot Care (Care + Cuticle + Scrub + Mini Massage)", "vi": "Man's Foot Care (Care + Cuticle + Scrub + Mini Massage)"}, "desc": {"ko": "약 40~45분", "en": "About 40-45 min", "vi": "About 40-45 min"}}, {"sec": {"ko": "네일 > 스페셜케어", "en": "Nail > Special Care", "vi": "Nail > Special Care"}, "min": 65, "price": 700000, "name": {"ko": "남성 손&발관리 세트", "en": "Man's Hand & Foot Care Set", "vi": "Man's Hand & Foot Care Set"}, "desc": {"ko": "약 40~65분", "en": "About 40-65 min", "vi": "About 40-65 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 40, "price": 430000, "name": {"ko": "키즈 손or발 젤 네일", "en": "Kids Hand or Foot Gel Nail (Care + color + art)", "vi": "Kids Hand or Foot Gel Nail (Care + color + art)"}, "desc": {"ko": "약 30~40분", "en": "About 30-40 min", "vi": "About 30-40 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 60, "price": 520000, "name": {"ko": "손or발 젤 네일 (컬러 1-2)", "en": "Gel Nail (Hand or Foot, 1-2 Colors)", "vi": "Gel Nail (Hand or Foot, 1-2 Colors)"}, "desc": {"ko": "약 40~60분", "en": "About 40-60 min", "vi": "About 40-60 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 90, "price": 600000, "name": {"ko": "손or발 자석 네일", "en": "Magnetic Gel Nail (Hand or Foot)", "vi": "Magnetic Gel Nail (Hand or Foot)"}, "desc": {"ko": "약 60~90분", "en": "About 60-90 min", "vi": "About 60-90 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 90, "price": 630000, "name": {"ko": "손or발 젤 파우더", "en": "Gel Powder Extension (Hand or Foot)", "vi": "Gel Powder Extension (Hand or Foot)"}, "desc": {"ko": "약 60~90분", "en": "About 60-90 min", "vi": "About 60-90 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 90, "price": 650000, "name": {"ko": "손or발 젤 프렌치", "en": "Gel French Nail (Hand or Foot)", "vi": "Gel French Nail (Hand or Foot)"}, "desc": {"ko": "약 60~90분", "en": "About 60-90 min", "vi": "About 60-90 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 90, "price": 650000, "name": {"ko": "손or발 젤 그라데이션", "en": "Gel Gradation Nail (Hand or Foot)", "vi": "Gel Gradation Nail (Hand or Foot)"}, "desc": {"ko": "약 60~90분", "en": "About 60-90 min", "vi": "About 60-90 min"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 90, "price": 550000, "name": {"ko": "손or발 젤 아트 디자인", "en": "Gel Art Design (Hand or Foot)", "vi": "Gel Art Design (Hand or Foot)"}, "desc": {"ko": "약 60~90분 · 550,000~880,000동 (디자인에 따라)", "en": "About 60-90 min · 550,000-880,000 VND by design", "vi": "About 60-90 min · 550,000-880,000 VND by design"}}, {"sec": {"ko": "네일 > 젤네일&디자인", "en": "Nail > Gel Nail & Design", "vi": "Nail > Gel Nail & Design"}, "min": 120, "price": 1000000, "name": {"ko": "아지트 젤 프리미엄 디자인", "en": "AZIT Premium Gel Design", "vi": "AZIT Premium Gel Design"}, "desc": {"ko": "약 60~120분 · 1,000,000동부터", "en": "About 60-120 min · From 1,000,000 VND", "vi": "About 60-120 min · From 1,000,000 VND"}}, {"sec": {"ko": "네일 > 옵션", "en": "Nail > Options", "vi": "Nail > Options"}, "min": 5, "price": 50000, "name": {"ko": "팁 연장 (1손가락)", "en": "Tip Extension (per nail)", "vi": "Tip Extension (per nail)"}, "desc": {"ko": "약 3~5분", "en": "About 3-5 min", "vi": "About 3-5 min"}}, {"sec": {"ko": "네일 > 옵션", "en": "Nail > Options", "vi": "Nail > Options"}, "min": 5, "price": 70000, "name": {"ko": "클리어 연장 (1손가락)", "en": "Clear Gel Extension (per nail)", "vi": "Clear Gel Extension (per nail)"}, "desc": {"ko": "약 3~5분", "en": "About 3-5 min", "vi": "About 3-5 min"}}, {"sec": {"ko": "네일 > 옵션", "en": "Nail > Options", "vi": "Nail > Options"}, "min": 10, "price": 50000, "name": {"ko": "램핑 (1손가락)", "en": "Refilling (per nail)", "vi": "Refilling (per nail)"}, "desc": {"ko": "깨지거나 들뜬 네일 보수 · 약 5~10분", "en": "Fix for cracked or chipped nails · About 5-10 min", "vi": "Fix for cracked or chipped nails · About 5-10 min"}}, {"sec": {"ko": "네일 > 옵션", "en": "Nail > Options", "vi": "Nail > Options"}, "min": 20, "price": 220000, "name": {"ko": "스크럽+각질제거", "en": "Scrub + Callus Removal", "vi": "Scrub + Callus Removal"}, "desc": {"ko": "약 15~20분", "en": "About 15-20 min", "vi": "About 15-20 min"}}, {"sec": {"ko": "네일 > 옵션", "en": "Nail > Options", "vi": "Nail > Options"}, "min": 15, "price": 100000, "name": {"ko": "젤 제거", "en": "Gel Removal", "vi": "Gel Removal"}, "desc": {"ko": "약 10~15분", "en": "About 10-15 min", "vi": "About 10-15 min"}}]$j$::jsonb, 'secOrder', '["마사지", "이발관", "네일"]'::jsonb), updated_at = now()
 where id = 'azit-spa';

-- 2) 가격표 사진 설명이 비어 있으면 채우기 (대표님이 쓴 설명은 그대로)
update public.shops
   set data = jsonb_set(data, '{menuImgs}', (select jsonb_agg(case when coalesce(m->>'cap', '') = '' and m->>'src' ~ 'mx1qr4ddpcr' then m || '{"cap": "직원 팁 안내 (이발관 · 네일)"}'::jsonb else m end) from jsonb_array_elements(data->'menuImgs') m))
 where id = 'azit-spa' and jsonb_typeof(data->'menuImgs') = 'array';

-- 3) 마이리얼트립 환산 흔적 지우기 (검수 메모 · 확인 필요 · 메뉴 krw · 다른 업체 안내문)
update public.shop_sources
   set crawled = (coalesce(crawled, '{}'::jsonb) - 'note_u81' - 'note_u82' - 'draft')
         || jsonb_build_object('menu', (select coalesce(jsonb_agg(jsonb_build_object('name', m->'name'->>'ko', 'name_ko', m->'name'->>'ko', 'minutes', (m->>'min')::int, 'price', to_char((m->>'price')::int, 'FM999G999G999') || 'đ')), '[]'::jsonb) from public.shops s, jsonb_array_elements(s.data->'menu') m where s.id = 'azit-spa'),
                               'src', '["대표님이 올린 가게 가격표 사진 (2026-12-02)"]'::jsonb,
                               'note_u84', '가격 = 가게 가격표 사진 그대로 (이발관 · 네일) · 마사지 가격은 예전 그대로'),
       updated_at = now()
 where shop_id = 'azit-spa';

update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(notes->'review') x where x::text !~ '마이리얼트립|매니큐어|젤 디자인|옵션 가격'), '[]'::jsonb))
 where jsonb_typeof(notes->'review') = 'array';

update public.shops
   set data = jsonb_set(data, '{menu}', (select jsonb_agg(m - 'krw') from jsonb_array_elements(data->'menu') m))
 where jsonb_typeof(data->'menu') = 'array' and data->'menu' @? '$[*] ? (exists(@.krw))';

update public.shops
   set data = jsonb_set(data, '{notice}', replace(replace(replace((data->'notice')::text, '마이리얼트립엔 ', ''), 'MyRealTrip says ', ''), 'theo MyRealTrip, ', '')::jsonb)
 where (data->'notice')::text ~* 'realtrip|리얼트립';

update public.shops
   set data = jsonb_set(data, '{notice}', (select jsonb_object_agg(k, case when jsonb_typeof(v) = 'string' then to_jsonb(regexp_replace(v #>> '{}', '[^\n]*(realtrip|리얼트립)[^\n]*\n?', '', 'gi')) else v end) from jsonb_each(data->'notice') e(k, v)))
 where jsonb_typeof(data->'notice') = 'object' and (data->'notice')::text ~* 'realtrip|리얼트립';

update public.shops
   set data = jsonb_set(data, '{menuImgs}', (select jsonb_agg(case when m->>'cap' ~* 'realtrip|리얼트립' then m || '{"cap": "가격표"}'::jsonb else m end) from jsonb_array_elements(data->'menuImgs') m))
 where jsonb_typeof(data->'menuImgs') = 'array' and (data->'menuImgs')::text ~* 'realtrip|리얼트립';

-- 확인: 아래 두 줄 모두 0 이면 끝
select count(*) as 남은_마이리얼트립_문구 from public.shops where data::text ~* 'realtrip|리얼트립';
select m->'sec'->>'ko' as 카테고리, count(*) as 메뉴수 from public.shops s, jsonb_array_elements(s.data->'menu') m where s.id = 'azit-spa' group by 1 order by 1;

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'before_u84') from public.shop_sources src where src.shop_id = s.id and s.id = 'azit-spa' and src.crawled ? 'before_u84';

-- ===============================================================
-- universe85: 🔒 업체 연락처 → 관리자 계약 정보 (2026-12-03 실행 완료)
--  · 업체 연락처와 내부 메모가 들어 있어서 2026-12-04 에 내용을 저장소에서 지웠어요
--  · 데이터는 Supabase 관리자 전용 칸(shop_private.contract)에 그대로 있어요 · 다시 실행할 필요 없어요
--  · 되돌리기가 필요하면 settings.backup_u85 (실행 전 계약 정보 백업) 를 써요
--  · 앞으로 연락처 · 개인정보가 들어가는 SQL 은 저장소에 올리지 않고 대화로만 전달해요 (CLAUDE.md)
-- ===============================================================

-- ===============================================================
-- universe86: 💬 슬랙 알림이 실제로 갔는지 기록 · 손님 문의는 @channel 로 휴대폰까지 울리기
--  · 예전: 슬랙으로 보내다 실패해도 아무 흔적이 없었어요 (주소가 끊겨도, pg_net 이 꺼져 있어도 조용히 넘어감)
--  · 이제: 보낼 때마다 slack_log 에 한 줄 남기고, 슬랙의 대답(성공 ok / 실패 이유)을 관리자 → 계정 → 슬랙 알림 아래에서 볼 수 있어요
--  · 손님 채팅 · 검색 문의 알림 앞에 @channel 을 붙여서, 채널 알림 설정이 '멘션만' 이어도 휴대폰이 울려요
--  · 백업 settings.backup_u86 (바꾸기 전 slack_send · slack_test 함수 내용) · 되돌리기는 맨 아래
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요) · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================

-- 0) 백업: 지금 함수 내용을 남겨요 (처음 실행할 때만) · 웹후크 주소는 백업하지 않아요
insert into public.settings (key, value)
select 'backup_u86', jsonb_build_object(
  'slack_send', pg_get_functiondef('public.slack_send(text,text)'::regprocedure),
  'slack_test', pg_get_functiondef('public.slack_test()'::regprocedure))
on conflict (key) do nothing;

-- 1) 슬랙으로 보내는 기능(pg_net) 켜기 · 이미 켜져 있으면 그대로
do $$ begin create extension if not exists pg_net; exception when others then raise notice 'pg_net 을 켤 수 없어요: %', sqlerrm; end $$;

-- 2) 보낸 기록 (관리자만 읽어요 · 14일 지나면 지워요)
create table if not exists public.slack_log (
  id    bigserial primary key,
  at    timestamptz not null default now(),
  ev    text,
  req   bigint,        -- pg_net 요청 번호 → 슬랙의 대답과 이어 봐요
  err   text,          -- 보내기 전에 난 오류 (pg_net 없음 등)
  note  text           -- 무엇을 보냈는지 한 줄 (손님 연락처는 넣지 않아요)
);
alter table public.slack_log enable row level security;
drop policy if exists admin_read on public.slack_log;
create policy admin_read on public.slack_log for select to authenticated using (public.is_admin());

-- 3) @channel 로 휴대폰까지 울릴 알림 종류 (기본: 손님 채팅 · 검색 문의)
alter table public.slack_cfg add column if not exists ping_events text[] not null default array['chat','seo'];

-- 4) 실제로 보내고 기록하는 함수
create or replace function public.slack_post(ev text, u text, msg text) returns void
language plpgsql security definer set search_path = public as $$
declare rid bigint;
begin
  begin
    rid := net.http_post(url := u, body := jsonb_build_object('text', msg), headers := '{"Content-Type": "application/json"}'::jsonb);
    insert into slack_log (ev, req, note) values (ev, rid, left(split_part(regexp_replace(msg, '^<!channel> ', ''), E'\n', 1), 120));
  exception when others then
    begin insert into slack_log (ev, err, note) values (ev, left(sqlerrm, 300), left(split_part(regexp_replace(msg, '^<!channel> ', ''), E'\n', 1), 120)); exception when others then null; end;
  end;
  begin delete from slack_log where at < now() - interval '14 days'; exception when others then null; end;
end $$;
revoke all on function public.slack_post(text, text, text) from public, anon, authenticated;

create or replace function public.slack_send(ev text, msg text) returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text;
begin
  begin
    select * into c from slack_cfg where id = 1;
    if c is null or not c.enabled then return; end if;
    if ev <> 'test' and not (ev = any(c.events)) then return; end if;
    u := coalesce(nullif(c.hooks ->> ev, ''), c.webhook);   -- 종류별 채널이 있으면 거기로, 없으면 기본 채널로
    if u is null or u !~ '^https://hooks\.slack\.com/' then
      insert into slack_log (ev, err, note) values (ev, '웹후크 주소가 없어요', left(split_part(msg, E'\n', 1), 120));
      return;
    end if;
    if ev = any(coalesce(c.ping_events, '{}')) then msg := '<!channel> ' || msg; end if;   -- 휴대폰까지 울리게
    perform slack_post(ev, u, msg);
  exception when others then null;   -- 슬랙이 안 돼도 예약 · 채팅 저장은 절대 막지 않아요
  end;
end $$;
revoke all on function public.slack_send(text, text) from public, anon, authenticated;

create or replace function public.slack_test() returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text; names text;
  lbl constant jsonb := '{"booking":"📅 새 예약","shop":"🏪 업체 답","customer":"🙋 손님 행동","review":"⭐ 새 후기","team":"💬 팀 알림","lead":"🤝 영업 단계","chat":"💬 사이트 채팅","seo":"📨 검색 문의 · 입점 신청"}';
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from slack_cfg where id = 1;
  for u in select distinct coalesce(nullif(c.hooks ->> e, ''), c.webhook) from unnest(c.events) e
           union select c.webhook where c.webhook is not null loop
    continue when u is null or u !~ '^https://hooks\.slack\.com/';
    select string_agg(coalesce(lbl ->> e, e), ', ') into names from unnest(c.events) e where coalesce(nullif(c.hooks ->> e, ''), c.webhook) = u;
    perform slack_post('test', u, '✅ 엉클데이 슬랙 연결 테스트예요 (' || nick(actor_name()) || E')\n이 채널로 오는 알림: ' || coalesce(names, '없음 (기본 채널)'));
  end loop;
end $$;
revoke all on function public.slack_test() from public, anon;
grant execute on function public.slack_test() to authenticated;

-- 5) 관리자 화면용: 설정 상태 + 최근 기록 20개 (슬랙의 대답 포함)
create or replace function public.slack_status() returns jsonb
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; has_net boolean; logs jsonb;
begin
  if not is_admin() then raise exception '관리자만 볼 수 있어요'; end if;
  select * into c from slack_cfg where id = 1;
  has_net := exists (select 1 from pg_extension where extname = 'pg_net');
  if has_net then
    execute $q$
      select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) from (
        select l.at, l.ev, l.note, l.err, r.status_code as code, left(r.content, 120) as body, r.timed_out, left(r.error_msg, 200) as net_err,
               (l.req is not null and r.id is null) as no_reply
          from (select * from slack_log order by at desc limit 20) l
          left join net._http_response r on r.id = l.req) x $q$ into logs;
  else
    select coalesce(jsonb_agg(x order by x.at desc), '[]'::jsonb) into logs
      from (select at, ev, note, err from slack_log order by at desc limit 20) x;
  end if;
  return jsonb_build_object('pg_net', has_net, 'enabled', coalesce(c.enabled, false), 'webhook', c.webhook is not null,
    'chat_on', coalesce('chat' = any(c.events), false), 'chat_own', coalesce(c.hooks ->> 'chat', '') <> '', 'log', logs);
end $$;
revoke all on function public.slack_status() from public, anon;
grant execute on function public.slack_status() to authenticated;

-- 6) 사이트 채팅 알림이 꺼져 있었다면 켜요
update public.slack_cfg set events = array_append(events, 'chat') where id = 1 and not ('chat' = any(events));

-- 확인: 지금 설정 (주소는 보이지 않아요)
select enabled as 알림켜짐, webhook is not null as 기본채널있음, 'chat' = any(events) as 채팅알림,
       coalesce(hooks ->> 'chat', '') <> '' as 채팅따로채널, ping_events as 휴대폰까지울림,
       exists (select 1 from pg_extension where extname = 'pg_net') as pg_net켜짐
  from public.slack_cfg where id = 1;

-- 되돌리기 (필요할 때만): 아래 두 줄 실행 뒤, 나온 글을 SQL 편집기에 붙여 넣고 Run
-- select value->>'slack_send' from public.settings where key = 'backup_u86';
-- select value->>'slack_test' from public.settings where key = 'backup_u86';
-- 그리고: alter table public.slack_cfg drop column if exists ping_events; drop function if exists public.slack_status(); drop function if exists public.slack_post(text,text,text); drop table if exists public.slack_log;


-- ===============================================================
-- universe87: 🔔 슬랙 채팅 알림을 눈에 띄게 (큰 제목 · 빨간 색 줄 · '지금 답하기' 버튼)
--  · 예전: "💬 사이트 채팅 · 이름 > 내용" 한 줄 글자 → 다른 알림에 묻혀요
--  · 이제: @channel 🔔 새 채팅 문의 (휴대폰 · PC 알림 첫 줄) + 큰 제목 + 손님 메시지 + 언어 · 첫 문의 · 보던 화면 · 들어온 곳 + 버튼
--  · 손님 연락처는 슬랙에 넣지 않아요 (이름 · 메시지만)
--  · '테스트 메시지 보내기'를 누르면 채팅 알림 예시도 한 번 와요
--  · universe86 을 먼저 실행해야 해요 (slack_log · slack_post)
--  · 백업 settings.backup_u87 (바꾸기 전 chat_send · chat_send_att · slack_test 함수) · 되돌리기는 맨 아래
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

-- 0) 백업 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u87', jsonb_build_object(
  'chat_send', pg_get_functiondef('public.chat_send(text,text,text,text,text,text,text)'::regprocedure),
  'chat_send_att', pg_get_functiondef('public.chat_send_att(jsonb)'::regprocedure),
  'slack_test', pg_get_functiondef('public.slack_test()'::regprocedure))
on conflict (key) do nothing;

-- 1) 슬랙에 꾸민 메시지(JSON)를 보내고 기록해요
create or replace function public.slack_post_json(ev text, u text, payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare rid bigint; nt text := left(split_part(regexp_replace(coalesce(payload ->> 'text', ''), '^<!channel> ', ''), E'\n', 1), 120);
begin
  begin
    rid := net.http_post(url := u, body := payload, headers := '{"Content-Type": "application/json"}'::jsonb);
    insert into slack_log (ev, req, note) values (ev, rid, nt);
  exception when others then
    begin insert into slack_log (ev, err, note) values (ev, left(sqlerrm, 300), nt); exception when others then null; end;
  end;
end $$;
revoke all on function public.slack_post_json(text, text, jsonb) from public, anon, authenticated;

create or replace function public.slack_send_json(ev text, payload jsonb) returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text;
begin
  begin
    select * into c from slack_cfg where id = 1;
    if c is null or not c.enabled then return; end if;
    if ev <> 'test' and not (ev = any(c.events)) then return; end if;
    u := coalesce(nullif(c.hooks ->> ev, ''), c.webhook);
    if u is null or u !~ '^https://hooks\.slack\.com/' then
      insert into slack_log (ev, err, note) values (ev, '웹후크 주소가 없어요', left(payload ->> 'text', 120));
      return;
    end if;
    if ev = any(coalesce(c.ping_events, '{}')) then payload := jsonb_set(payload, '{text}', to_jsonb('<!channel> ' || coalesce(payload ->> 'text', ''))); end if;
    perform slack_post_json(ev, u, payload);
  exception when others then null;   -- 슬랙이 안 돼도 채팅 저장은 절대 막지 않아요
  end;
end $$;
revoke all on function public.slack_send_json(text, jsonb) from public, anon, authenticated;

-- 슬랙 글자 안전하게 (& < > 는 슬랙에서 특별한 글자라 바꿔요)
create or replace function public.slack_esc(t text) returns text language sql immutable as $$
  select replace(replace(replace(coalesce(t, ''), '&', '&amp;'), '<', '&lt;'), '>', '&gt;') $$;

create or replace function public.slack_flag(l text) returns text language sql immutable as $$
  select case l when 'en' then '🇬🇧 영어' when 'vi' then '🇻🇳 베트남어' when 'ko' then '🇰🇷 한국어' when 'ja' then '🇯🇵 일본어' when 'zh' then '🇨🇳 중국어'
    when 'zh-TW' then '🇹🇼 중국어(번체)' when 'ru' then '🇷🇺 러시아어' when 'fr' then '🇫🇷 프랑스어' when 'de' then '🇩🇪 독일어' when 'es' then '🇪🇸 스페인어'
    when 'hi' then '🇮🇳 힌디어' when 'th' then '🇹🇭 태국어' when 'id' then '🇮🇩 인도네시아어' else '🌐 ' || coalesce(l, '') end $$;

-- 2) 채팅 알림 카드: 큰 제목 · 빨간 색 줄 · 손님 메시지 · 정보 한 줄 · '지금 답하기' 버튼
create or replace function public.slack_chat_card(th chat_threads, body text, extra text, isnew boolean) returns void
language plpgsql security definer set search_path = public as $$
declare nm text; bcode text; here text; src text; sid text; sname text; info text[]; quote text; payload jsonb; url text;
begin
  begin
    nm := coalesce(nullif(btrim(th.name), ''), '손님');
    select code into bcode from bookings where id = th.booking_id;
    here := nullif(split_part(coalesce(th.page, ''), '|', 1), '');
    src := nullif(split_part(coalesce(th.page, ''), '|', 3), '');
    sid := substring(coalesce(here, '') from '#/shop/([^/?&#]+)');
    if sid is not null then
      select coalesce(data -> 'name' ->> 'ko', data -> 'name' ->> 'en', id) into sname from shops where id = sid;
    end if;
    info := array_remove(array[
      slack_flag(th.lang),
      case when isnew then '🆕 첫 문의' else '↩️ 이어서 문의' end,
      case when bcode is not null then '📅 예약 `' || bcode || '`' end,
      case when sname is not null then '🏪 보던 업체: *' || slack_esc(sname) || '*' when here is not null then '📍 보던 화면: ' || slack_esc(left(here, 60)) end,
      case when src is not null and src not in ('internal') then '🚪 들어온 곳: ' || slack_esc(src) end,
      '<https://www.uncleday.com/admin.html#chat/' || th.id || '|관리자에서 열기>'
    ], null);
    quote := btrim(concat_ws(E'\n', nullif(extra, ''), nullif(left(btrim(coalesce(body, '')), 500), '')));
    url := 'https://www.uncleday.com/admin.html#chat/' || th.id;
    payload := jsonb_build_object(
      'text', '🔔 새 채팅 문의 · ' || slack_esc(nm) || ' — ' || slack_esc(left(replace(coalesce(nullif(quote, ''), '(내용 없음)'), E'\n', ' '), 80)),
      'attachments', jsonb_build_array(jsonb_build_object(
        'color', '#E01E5A',
        'fallback', '새 채팅 문의 · ' || nm,
        'blocks', jsonb_build_array(
          jsonb_build_object('type', 'header', 'text', jsonb_build_object('type', 'plain_text', 'emoji', true,
            'text', left('🔔 새 채팅 문의 · ' || nm, 150))),
          jsonb_build_object('type', 'section', 'text', jsonb_build_object('type', 'mrkdwn',
            'text', '> ' || replace(slack_esc(coalesce(nullif(quote, ''), '(내용 없음)')), E'\n', E'\n> '))),
          jsonb_build_object('type', 'context', 'elements', jsonb_build_array(jsonb_build_object('type', 'mrkdwn', 'text', array_to_string(info, '   ·   ')))),
          jsonb_build_object('type', 'actions', 'elements', jsonb_build_array(jsonb_build_object('type', 'button', 'style', 'primary',
            'text', jsonb_build_object('type', 'plain_text', 'emoji', true, 'text', '👉 지금 답하기'), 'url', url)))
        )
      )));
    perform slack_send_json('chat', payload);
  exception when others then
    -- 꾸민 카드가 실패하면 예전처럼 글자로라도 보내요
    perform slack_send('chat', '🔔 새 채팅 문의 · *' || coalesce(th.name, '손님') || E'*\n> ' || replace(left(coalesce(body, ''), 300), E'\n', E'\n> ')
      || E'\n<https://www.uncleday.com/admin.html#chat/' || th.id || '|👉 지금 답하기>');
  end;
end $$;
revoke all on function public.slack_chat_card(chat_threads, text, text, boolean) from public, anon, authenticated;

-- 3) 손님 채팅 보내기 (universe55 그대로 · 슬랙 부분만 카드로)
create or replace function public.chat_send(body text, t text default null, bt text default null, name text default null,
  contact text default null, lang text default 'ko', page text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; quiet boolean; bcode text; isnew boolean := false;
begin
  body := btrim(coalesce(body, ''));
  if length(body) = 0 then raise exception '메시지를 적어 주세요'; end if;
  if length(body) > 2000 then raise exception '메시지가 너무 길어요 (2000자까지)'; end if;
  th := chat_find(t, bt);
  if th.id is null then
    if coalesce(bt, '') <> '' then select * into b from bookings where customer_token = bt; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (auth.uid(), b.id, left(coalesce(nullif(btrim(name), ''), b.customer_name), 60), left(coalesce(nullif(btrim(contact), ''), b.contact), 100),
            coalesce(nullif(lang, ''), b.lang, 'ko'), left(page, 300))
    returning * into th;
    isnew := true;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    update chat_threads set name = coalesce(nullif(left(btrim(chat_send.name), 60), ''), chat_threads.name),
      contact = coalesce(nullif(left(btrim(chat_send.contact), 100), ''), chat_threads.contact),
      user_id = coalesce(chat_threads.user_id, auth.uid())
    where id = th.id;
  end if;
  -- 손님 메시지는 하나도 빠짐없이 슬랙으로 보내요 (예전: 3분 안에 연달아 보내면 생략 → 알림을 놓치는 일이 있었어요)
  -- 도배는 위의 '10분에 30개' 제한이 막아요
  quiet := false;
  insert into chat_messages (thread_id, sender, body) values (th.id, 'guest', body);
  -- 🤖 자동 인사: 손님이 말을 걸었는데 최근 12시간 안에 엉클데이 쪽 메시지가 없으면 바로 인사를 보내요 (손님 언어로)
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(body, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if not quiet then perform slack_chat_card(th, body, null, isnew); end if;
  return chat_view(th, 0);
end $$;


create or replace function public.chat_send_att(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; b bookings; n int; a jsonb; body text; bcode text; img boolean; quiet boolean; gn int; isnew boolean := false;
begin
  a := chat_att_clean(p -> 'att', 'g');
  img := (a ->> 'm') like 'image/%';
  body := left(btrim(coalesce(p ->> 'body', '')), 2000);
  if body = '' then body := case when img then '📷' else '📄 ' || (a ->> 'n') end; end if;
  th := chat_find(p ->> 't', p ->> 'bt');
  if th.id is null and nullif(p ->> 'uid', '') is not null then
    select * into th from chat_threads where user_id = (p ->> 'uid')::uuid order by last_at desc limit 1;
  end if;
  if th.id is null then
    if coalesce(p ->> 'bt', '') <> '' then select * into b from bookings where customer_token = p ->> 'bt'; end if;
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (nullif(p ->> 'uid', '')::uuid, b.id, left(coalesce(nullif(btrim(p ->> 'name'), ''), b.customer_name), 60), left(coalesce(nullif(btrim(p ->> 'contact'), ''), b.contact), 100),
            coalesce(nullif(p ->> 'lang', ''), b.lang, 'ko'), left(p ->> 'page', 300))
    returning * into th;
    isnew := true;
  else
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and created_at > now() - interval '10 minutes';
    if n >= 30 then raise exception '잠시 뒤에 다시 보내 주세요'; end if;
    select count(*) into n from chat_messages where thread_id = th.id and sender = 'guest' and att is not null and created_at > now() - interval '1 hour';
    if n >= 40 then raise exception '파일은 1시간에 40개까지 보낼 수 있어요'; end if;
  end if;
  -- 묶음의 두 번째 사진부터는 슬랙 알림을 또 보내지 않아요 (첫 장에서 "사진 N장" 으로 한 번만)
  quiet := (a ? 'g') and exists (select 1 from chat_messages where thread_id = th.id and att ->> 'g' = a ->> 'g');
  insert into chat_messages (thread_id, sender, body, att) values (th.id, 'guest', body, a);
  perform chat_greet(th.id, th.lang);
  update chat_threads set last_at = now(), last_from = 'guest', last_body = left(case when body = '📷' then '📷 사진' when body like '📄 %' then body when img then '📷 ' || body else '📄 ' || body end, 200), status = 'open', guest_seen_at = now() where id = th.id;
  select * into th from chat_threads where id = th.id;
  if quiet then return chat_view(th, 0); end if;
  gn := least(greatest(coalesce(nullif(regexp_replace(coalesce(p ->> 'gn', ''), '[^0-9]', '', 'g'), '')::int, 1), 1), 30);
  perform slack_chat_card(th, case when body not in ('📷') and body not like '📄 %' then body else '' end,
    '📎 ' || case when img and gn > 1 then '사진 ' || gn || '장을 보냈어요' when img then '사진을 보냈어요' else '파일을 보냈어요: ' || (a ->> 'n') end, isnew);
  return chat_view(th, 0);
end $$;


-- 4) 테스트: 채널마다 연결 확인 + 채팅 알림 예시 한 번
create or replace function public.slack_test() returns void
language plpgsql security definer set search_path = public as $$
declare c slack_cfg; u text; names text; th chat_threads;
  lbl constant jsonb := '{"booking":"📅 새 예약","shop":"🏪 업체 답","customer":"🙋 손님 행동","review":"⭐ 새 후기","team":"💬 팀 알림","lead":"🤝 영업 단계","chat":"💬 사이트 채팅","seo":"📨 검색 문의 · 입점 신청"}';
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from slack_cfg where id = 1;
  for u in select distinct coalesce(nullif(c.hooks ->> e, ''), c.webhook) from unnest(c.events) e
           union select c.webhook where c.webhook is not null loop
    continue when u is null or u !~ '^https://hooks\.slack\.com/';
    select string_agg(coalesce(lbl ->> e, e), ', ') into names from unnest(c.events) e where coalesce(nullif(c.hooks ->> e, ''), c.webhook) = u;
    perform slack_post('test', u, '✅ 엉클데이 슬랙 연결 테스트예요 (' || nick(actor_name()) || E')\n이 채널로 오는 알림: ' || coalesce(names, '없음 (기본 채널)'));
  end loop;
  -- 채팅 알림이 어떻게 보이는지 예시 (진짜 손님 아님)
  if 'chat' = any(c.events) then
    th.id := '00000000-0000-0000-0000-000000000000'; th.name := '테스트 손님 (예시)'; th.lang := 'ko';
    th.page := '/#/shop/example|/|google|/|Asia/Seoul';
    perform slack_chat_card(th, '안녕하세요! 내일 오후 3시에 2명 마사지 예약 가능할까요? (테스트 메시지예요)', null, true);
  end if;
end $$;
revoke all on function public.slack_test() from public, anon;
grant execute on function public.slack_test() to authenticated;

-- 되돌리기 (필요할 때만): 아래 세 줄 실행 뒤, 나온 글을 하나씩 SQL 편집기에 붙여 넣고 Run
-- select value->>'chat_send' from public.settings where key = 'backup_u87';
-- select value->>'chat_send_att' from public.settings where key = 'backup_u87';
-- select value->>'slack_test' from public.settings where key = 'backup_u87';

-- ===============================================================
-- universe88: NQ 스파 가격표 · 방문 전 참고 (2026-12-03)
--  출처: 업체 안내 이미지 (대표님이 받은 NQ SPA 안내 9장) · 인기 시술 7개 가격
--  · 가격표와 방문 전 참고가 '비어 있을 때만' 채워요 (직접 적어 둔 내용은 덮어쓰지 않아요)
--  · 영업시간 · 사진은 바꾸지 않아요
--  · 백업 settings.backup_u88 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u88', data from public.shops where id = 'nq-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$[
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "CO2 카복시 (얼굴)",
   "en": "CO2 Carboxy (Face)",
   "vi": "CO2 Carboxy (mặt)"
  },
  "price": 500000,
  "orig": "CO2 CARBOXY (Face)",
  "desc": {
   "ko": "지성 · 여드름성 피부, 막힌 모공, 진한 화장이 잦은 피부용",
   "en": "For oily and acne-prone skin, clogged pores and heavy-makeup skin",
   "vi": "Cho da dầu, da mụn, lỗ chân lông bít tắc, da trang điểm đậm"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "CO2 카복시 (목 + 얼굴)",
   "en": "CO2 Carboxy (Neck & Face)",
   "vi": "CO2 Carboxy (cổ và mặt)"
  },
  "price": 1500000,
  "orig": "CO2 CARBOXY (Neck & Face Area)",
  "desc": {
   "ko": "지성 · 여드름성 피부, 막힌 모공, 진한 화장이 잦은 피부용",
   "en": "For oily and acne-prone skin, clogged pores and heavy-makeup skin",
   "vi": "Cho da dầu, da mụn, lỗ chân lông bít tắc, da trang điểm đậm"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "DMK 엔자임",
   "en": "DMK Enzyme",
   "vi": "DMK Enzyme"
  },
  "price": 1500000,
  "orig": "DMK ENZYME",
  "desc": {
   "ko": "피부 생기 · 디톡스, 순환과 탄력 관리",
   "en": "Skin rejuvenation and detox, circulation and sagging care",
   "vi": "Trẻ hóa và thải độc da, hỗ trợ tuần hoàn, giảm chảy xệ"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "IPL 관리",
   "en": "IPL Technology",
   "vi": "Công nghệ IPL"
  },
  "price": 800000,
  "orig": "IPL TECHNOLOGY",
  "desc": {
   "ko": "빛을 이용한 피부 톤 · 여드름 · 붉은기 관리",
   "en": "Light treatment for skin tone, acne and redness",
   "vi": "Ánh sáng chăm sóc tông da, mụn và vùng da đỏ"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "나노 테라피",
   "en": "Nano Therapy",
   "vi": "Liệu pháp Nano"
  },
  "price": 1500000,
  "orig": "NANO THERAPY",
  "desc": {
   "ko": "바늘 없이 압축 공기로 세럼을 넣어 주는 관리",
   "en": "Needle-free serum infusion using pressurized air",
   "vi": "Đưa serum vào da bằng khí nén, không dùng kim"
  },
  "more": {
   "ko": "진행 순서\n① 피부 분석\n② 메이크업 지우기\n③ 딥 클렌징\n④ 각질 제거\n⑤ 스팀 · 블랙헤드와 피지 제거\n⑥ 얼굴 마사지 (여드름 피부는 15분 압출)\n⑦ 전용 마스크 + LED 10분\n⑧ 나노 테라피 20분\n⑨ 피부에 맞는 유효 성분 넣기 10분\n⑩ 두피 마사지\n⑪ 집에서 하는 관리 안내",
   "en": "How it goes\n① Skin analysis\n② Makeup removal\n③ Deep cleansing\n④ Exfoliation\n⑤ Steam, blackhead and excess oil removal\n⑥ Facial massage (15-minute extraction for acne-prone skin)\n⑦ Special mask + LED light, 10 min\n⑧ Nano therapy, 20 min\n⑨ Active ingredient infusion, 10 min\n⑩ Scalp massage\n⑪ Home skincare guidance",
   "vi": "Quy trình\n① Soi da\n② Tẩy trang\n③ Làm sạch sâu\n④ Tẩy tế bào chết\n⑤ Xông hơi, lấy mụn đầu đen và dầu thừa\n⑥ Massage mặt (da mụn: lấy mụn 15 phút)\n⑦ Đắp mặt nạ chuyên dụng + ánh sáng LED 10 phút\n⑧ Liệu pháp Nano 20 phút\n⑨ Đưa dưỡng chất phù hợp vào da 10 phút\n⑩ Massage da đầu\n⑪ Hướng dẫn chăm sóc tại nhà"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "산소 디톡스",
   "en": "Oxygen Detox",
   "vi": "Thải độc oxy"
  },
  "price": 500000,
  "orig": "OXYGEN DETOX",
  "desc": {
   "ko": "딥 디톡스 · 수분 · 톤 관리, 가벼운 여드름 피부용",
   "en": "Deep detox, hydration and brightening, for mild acne",
   "vi": "Thải độc sâu, cấp ẩm, làm sáng, cho da mụn nhẹ"
  },
  "more": {
   "ko": "산소 기기 관리 순서\n① 메이크업 지우기\n② 딥 클렌징\n③ 각질 제거\n④ 노폐물 · 블랙헤드 제거\n⑤ 에센스 + 산소 분사로 수분 공급\n⑥ 얼굴 마사지 (여드름이 없을 때)\n⑦ 산소 주입 10~15분\n⑧ LED 라이트\n⑨ 피부에 맞는 세럼\n⑩ 마무리 얼굴 마사지\n⑪ 보습제 · 자외선 차단제",
   "en": "Oxygen machine treatment steps\n① Makeup removal\n② Deep cleansing\n③ Exfoliation\n④ Impurity and blackhead extraction\n⑤ Hydration with essence and oxygen spray\n⑥ Facial massage (if no acne)\n⑦ Oxygen infusion, 10–15 min\n⑧ LED light therapy\n⑨ Suitable serum\n⑩ Final facial massage\n⑪ Moisturizer and sunscreen",
   "vi": "Quy trình máy oxy\n① Tẩy trang\n② Làm sạch sâu\n③ Tẩy tế bào chết\n④ Lấy bụi bẩn và mụn đầu đen\n⑤ Cấp ẩm bằng tinh chất + phun oxy\n⑥ Massage mặt (nếu không có mụn)\n⑦ Đẩy oxy 10–15 phút\n⑧ Ánh sáng LED\n⑨ Thoa serum phù hợp\n⑩ Massage mặt lần cuối\n⑪ Kem dưỡng ẩm và chống nắng"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "오가휴 + 더마플래닝",
   "en": "Orgahue + Dermaplaning",
   "vi": "Orgahue + Dermaplaning"
  },
  "price": 1500000,
  "orig": "ORGAHUE + DERMAPLANING",
  "desc": {
   "ko": "딥 클렌징과 각질 · 솜털 제거",
   "en": "Deep cleansing, dead skin and peach fuzz removal",
   "vi": "Làm sạch sâu, loại bỏ tế bào chết và lông tơ"
  }
 }
]$j$::jsonb, true)
 where id = 'nq-spa' and coalesce(jsonb_array_length(data->'menu'), 0) = 0;

update public.shops
   set data = jsonb_set(data, '{notice}', $j${
 "ko": "## 방문 전 참고\n\n### 🔍 무료 피부 분석\n* 방문하면 피부 분석기(Meicet)로 무료 분석과 상담을 받을 수 있어요.\n* 분석 결과는 이메일로도 받을 수 있어요.\n\n### 🧴 성분 주의\n* 관리를 받을 예정이면 AHA · BHA · 트레티노인 · 레티놀처럼 강한 성분의 제품은 처음 3일 동안 피해 주세요.\n* 보습 · 진정 제품은 계속 써도 돼요.\n\n### 💬 불편할 때\n* 관리 중에 불편하면 바로 직원에게 알려 주세요.",
 "en": "## Before you visit\n\n### 🔍 Free skin analysis\n* Free analysis and consultation with a Meicet skin analyzer when you visit.\n* You can also receive the results by email.\n\n### 🧴 Active ingredients\n* If you plan a treatment, avoid strong actives such as AHA, BHA, tretinoin and retinol for the first three days.\n* Moisturizing and restorative products are fine.\n\n### 💬 Any discomfort\n* Tell the staff right away during the treatment.",
 "vi": "## Lưu ý trước khi đến\n\n### 🔍 Soi da miễn phí\n* Được soi da bằng máy Meicet và tư vấn miễn phí khi đến spa.\n* Có thể nhận kết quả qua email.\n\n### 🧴 Hoạt chất\n* Nếu dự định làm dịch vụ, tránh sản phẩm chứa AHA, BHA, tretinoin, retinol trong ba ngày đầu.\n* Vẫn dùng được sản phẩm dưỡng ẩm, phục hồi.\n\n### 💬 Khi khó chịu\n* Hãy báo ngay cho nhân viên trong khi làm."
}$j$::jsonb, true)
 where id = 'nq-spa' and coalesce(data->'notice'->>'ko', '') = '';

select id, jsonb_array_length(data->'menu') as menu_count, left(data->'notice'->>'ko', 20) as notice
  from public.shops where id = 'nq-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u88') where id = 'nq-spa';

-- universe89 · 사이트 채팅 문의에도 상담 기록 남기기 (관리자 · 직원만 보는 칸)
--  · chat_threads 에 칸을 더하지 않고 따로 만든 표 (손님용 함수가 chat_threads 줄을 통째로 읽어서, 메모가 손님 쪽으로 새지 않게)
--  · 새 표라서 지우거나 바꾸는 데이터 없음 · 두 번 실행해도 괜찮아요
create table if not exists public.chat_notes (
  thread_id    uuid primary key references public.chat_threads on delete cascade,
  name         text check (length(name) <= 100),
  contact      text check (length(contact) <= 200),
  note         text check (length(note) <= 8000),
  topics       text[],
  result       text check (result is null or result in ('book', 'later', 'only', 'wait')),
  booking_code text check (length(booking_code) <= 40),
  updated_at   timestamptz not null default now()
);
alter table public.chat_notes enable row level security;
drop policy if exists staff_all on public.chat_notes;
create policy staff_all on public.chat_notes for all to authenticated using (public.is_staff()) with check (public.is_staff());
revoke all on public.chat_notes from anon;
grant select, insert, update, delete on public.chat_notes to authenticated;

-- 되돌리기 (적어 둔 상담 기록이 함께 지워져요)
-- drop table if exists public.chat_notes;

-- ===============================================================
-- universe90: 응우온 스파 가격표 · 소개 · 방문 전 참고 (2026-12-09)
--  출처: 업체 가격표 이미지 6장 (대표님이 사이트에 올린 것) · 메뉴 32개
--  · 가격표 · 방문 전 참고 · 추천은 '비어 있을 때만' 채워요
--  · 소개 글 · 태그는 지금 글 그대로일 때만 바꿔요 (직접 고친 글은 덮어쓰지 않아요)
--  · 마감 시간은 23:00 → 00:00 (대표님 확인) · 커플 패키지는 넣지 않음 · 분야 · 사진은 그대로
--  · 백업 settings.backup_u90 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u90', data from public.shops where id = 'nguon-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$[
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "기본 피부 관리",
   "en": "Basic skincare",
   "vi": "Chăm da cơ bản"
  },
  "orig": "Basic skincare",
  "min": 50,
  "price": 405000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 마스크 · 보습",
   "en": "Cleansing, steaming, facial, mask, moisturizer",
   "vi": "Làm sạch, xông hơi, làm mặt, mặt nạ, dưỡng ẩm"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "빛나는",
   "en": "Shining",
   "vi": "Rạng ngời"
  },
  "orig": "Shining",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 자소엽 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, perilla leaf mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ lá tía tô, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "광채",
   "en": "Glowing complexion",
   "vi": "Căng bóng"
  },
  "orig": "Glowing complexion",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 실크 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, silk mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ tơ tằm, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "순수한",
   "en": "Pure",
   "vi": "Thanh khiết"
  },
  "orig": "Pure",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 병풀 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, centella mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ rau má, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "괄사 얼굴 관리",
   "en": "Gua Sha face care",
   "vi": "Liệu trình mặt ngọc"
  },
  "orig": "Gua Sha",
  "min": 75,
  "price": 715000,
  "desc": {
   "ko": "괄사 · 실크 마스크 · 머리 · 팔 이완",
   "en": "Gua sha, silk mask, head and arm relaxation",
   "vi": "Gua sha, mặt nạ tơ tằm, thư giãn đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "리텐션 패키지",
   "en": "Retention Package",
   "vi": "Gói Lưu Giữ"
  },
  "orig": "Gói Lưu Giữ / Retention Package",
  "min": 95,
  "price": 705000,
  "desc": {
   "ko": "얼굴 관리 50분 + 머리 마사지 샴푸 45분",
   "en": "Facial 50 min + hair wash with head massage 45 min",
   "vi": "Chăm sóc da mặt 50 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "응우온 하우스 케어",
   "en": "Nguồn's House Care",
   "vi": "Gói Nâng Niu Nhà Nguồn"
  },
  "orig": "Gói Nâng Niu Nhà Nguồn / Nurturing oneself Nguồn's House",
  "min": 105,
  "price": 855000,
  "desc": {
   "ko": "전신 60분 + 머리 마사지 샴푸 45분",
   "en": "Full body 60 min + hair wash with head massage 45 min",
   "vi": "Toàn thân 60 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "올인원 영양 패키지",
   "en": "Synchronized Nourishment",
   "vi": "Gói Nuôi Dưỡng Đồng Bộ"
  },
  "orig": "Gói Nuôi Dưỡng Đồng Bộ / Synchronized Nourishment Package",
  "min": 135,
  "price": 1110000,
  "desc": {
   "ko": "얼굴 30분 + 전신 60분 + 머리 마사지 샴푸 45분",
   "en": "Facial 30 min + full body 60 min + hair wash with head massage 45 min",
   "vi": "Da mặt 30 phút + toàn thân 60 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "에너지 회복 패키지",
   "en": "Energy Recovery",
   "vi": "Gói Phục Hồi Năng Lượng"
  },
  "orig": "Gói Phục Hồi Năng Lượng / Energy Recovery Package",
  "min": 165,
  "price": 1225000,
  "desc": {
   "ko": "사우나 15분 + 괄사 마사지 75분 + 전신 75분",
   "en": "Sauna 15 min + gua sha massage 75 min + full body 75 min",
   "vi": "Xông hơi 15 phút + massage gua sha 75 phút + toàn thân 75 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "종합 휴양 패키지",
   "en": "Comprehensive Vacation",
   "vi": "Gói Nghỉ Dưỡng Toàn Diện"
  },
  "orig": "Gói Nghỉ Dưỡng Toàn Diện / Comprehensive Vacation",
  "min": 210,
  "price": 1795000,
  "desc": {
   "ko": "사우나 30분 + 히말라야 스톤 마사지 120분 + 광채(얼굴 관리) 60분",
   "en": "Sauna 30 min + Himalaya stone massage 120 min + glowing complexion facial 60 min",
   "vi": "Xông hơi 30 phút + massage đá muối Himalaya 120 phút + chăm sóc da căng bóng 60 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "응우온 파라다이스",
   "en": "Nguồn Spa Paradise",
   "vi": "Gói Thiên Đường Nguồn Spa"
  },
  "orig": "Gói Thiên Đường / Nguồn Spa Paradise",
  "min": 255,
  "price": 1995000,
  "desc": {
   "ko": "사우나 30분 + 괄사 마사지 75분 + 전신 75분 + 96가지 허브 샴푸 75분",
   "en": "Sauna 30 min + gua sha massage 75 min + full body 75 min + 96-herb hair wash 75 min",
   "vi": "Xông hơi 30 phút + massage gua sha 75 phút + toàn thân 75 phút + gội 96 loại thảo dược 75 phút"
  }
 },
 {
  "sec": {
   "ko": "VIP 패키지",
   "en": "VIP packages",
   "vi": "Gói VIP"
  },
  "name": {
   "ko": "VIP 1 · 퀵 리프레시",
   "en": "VIP 1 · Quick Refresh",
   "vi": "VIP 1 · Quick Refresh"
  },
  "orig": "Vip 1 Quick Refresh",
  "min": 75,
  "price": 845000,
  "desc": {
   "ko": "히말라야 소금 사우나 15분 + 오일 없는 전신 60분",
   "en": "Himalaya salt sauna 15 min + no-oil full body 60 min",
   "vi": "Xông đá muối Himalaya 15 phút + toàn thân không dầu 60 phút"
  }
 },
 {
  "sec": {
   "ko": "VIP 패키지",
   "en": "VIP packages",
   "vi": "Gói VIP"
  },
  "name": {
   "ko": "VIP 2 · 딥 리트릿",
   "en": "VIP 2 · Deep Retreats",
   "vi": "VIP 2 · Deep Retreats"
  },
  "orig": "Vip 2 Deep Retreats",
  "min": 90,
  "price": 925000,
  "desc": {
   "ko": "히말라야 소금 사우나 15분 + 괄사(얼굴 리프팅) 75분",
   "en": "Himalaya salt sauna 15 min + gua sha face lifting 75 min",
   "vi": "Xông đá muối Himalaya 15 phút + gua sha nâng cơ mặt 75 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "Nguồn 건식",
   "en": "Nguồn Home no-oil body",
   "vi": "Nhà Nguồn - không dầu"
  },
  "orig": "Nhà Nguồn / Body no-oil",
  "min": 60,
  "price": 735000
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "건식 + 사우나 15분",
   "en": "No-oil body + 15-min sauna",
   "vi": "Toàn thân không dầu + xông 15 phút"
  },
  "orig": "Body no-oil 75 + Sauna 15",
  "min": 90,
  "price": 955000,
  "desc": {
   "ko": "건식 전신 75분 + 사우나 15분",
   "en": "No-oil body 75 min + sauna 15 min",
   "vi": "Toàn thân không dầu 75 phút + xông hơi 15 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "Nguồn 마사지",
   "en": "No-oil body + 30-min sauna",
   "vi": "Toàn thân không dầu + xông 30 phút"
  },
  "orig": "Body no-oil 90 + Sauna 30",
  "min": 120,
  "price": 1220000,
  "desc": {
   "ko": "건식 전신 90분 + 사우나 30분",
   "en": "No-oil body 90 min + sauna 30 min",
   "vi": "Toàn thân không dầu 90 phút + xông hơi 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 핫스톤 · 대나무 마사지",
   "en": "Body > Hot stone or bamboo",
   "vi": "Toàn thân > Đá muối hoặc tre nóng"
  },
  "name": {
   "ko": "뜨거운 대나무 / 히말라야 솔트 스톤",
   "en": "Himalaya stone or hot bamboo",
   "vi": "Đá muối Himalaya hoặc tre nóng"
  },
  "orig": "Himalayan Stone or Hot Bamboo",
  "min": 90,
  "price": 845000
 },
 {
  "sec": {
   "ko": "전신 > 핫스톤 · 대나무 마사지",
   "en": "Body > Hot stone or bamboo",
   "vi": "Toàn thân > Đá muối hoặc tre nóng"
  },
  "name": {
   "ko": "뜨거운 대나무 / 히말라야 솔트 스톤 마사지",
   "en": "Stone or bamboo + 30-min sauna",
   "vi": "Đá muối hoặc tre nóng + xông 30 phút"
  },
  "orig": "Stone or Bamboo 90 + Sauna 30",
  "min": 120,
  "price": 1070000,
  "desc": {
   "ko": "전신 90분 + 사우나 30분",
   "en": "Body 90 min + sauna 30 min",
   "vi": "Toàn thân 90 phút + xông hơi 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 임산부",
   "en": "Body > Pregnancy",
   "vi": "Toàn thân > Mẹ bầu"
  },
  "name": {
   "ko": "임산부 전신",
   "en": "Pregnancy full body",
   "vi": "Toàn thân mẹ bầu"
  },
  "orig": "Pregnancy Full body",
  "min": 60,
  "price": 605000
 },
 {
  "sec": {
   "ko": "전신 > 임산부",
   "en": "Body > Pregnancy",
   "vi": "Toàn thân > Mẹ bầu"
  },
  "name": {
   "ko": "임산부 전신 + 샴푸",
   "en": "Pregnancy body + shampoo",
   "vi": "Toàn thân mẹ bầu + gội đầu"
  },
  "orig": "Pregnancy Full body + Shampoo",
  "min": 90,
  "price": 785000,
  "desc": {
   "ko": "전신 60분 + 샴푸 30분",
   "en": "Full body 60 min + shampoo 30 min",
   "vi": "Toàn thân 60 phút + gội đầu 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 어린이 마사지",
   "en": "Body > Children",
   "vi": "Toàn thân > Trẻ em"
  },
  "name": {
   "ko": "어린이 전신",
   "en": "Children's full body",
   "vi": "Toàn thân trẻ em"
  },
  "orig": "Child Full body",
  "min": 60,
  "price": 495000
 },
 {
  "sec": {
   "ko": "전신 > 어린이 마사지",
   "en": "Body > Children",
   "vi": "Toàn thân > Trẻ em"
  },
  "name": {
   "ko": "어린이 전신 + 샴푸",
   "en": "Children's body + shampoo",
   "vi": "Toàn thân trẻ em + gội đầu"
  },
  "orig": "Child Full body + Shampoo",
  "min": 90,
  "price": 650000,
  "desc": {
   "ko": "전신 60분 + 샴푸 30분",
   "en": "Full body 60 min + shampoo 30 min",
   "vi": "Toàn thân 60 phút + gội đầu 30 phút"
  }
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "히말라야 소금 찜질방",
   "en": "Himalaya stone sauna",
   "vi": "Xông hơi đá muối Himalaya"
  },
  "orig": "Himalaya stone sauna",
  "min": 30,
  "price": 150000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "황토 찜질 사우나",
   "en": "Clay sauna",
   "vi": "Xông Hoàng Thổ"
  },
  "orig": "Clay sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "보석 찜질 사우나",
   "en": "Gemstone sauna",
   "vi": "Xông Đá Quý"
  },
  "orig": "Gemstone sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "자쿠지",
   "en": "Jacuzzi",
   "vi": "Ngâm bồn sục thủy lực"
  },
  "orig": "Jacuzzi",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "습식 사우나",
   "en": "Steam sauna",
   "vi": "Xông thảo dược nhà vòm"
  },
  "orig": "Steam sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "샴푸 | 머리 마사지",
   "en": "Shampoo | Head spa",
   "vi": "Gội giảm stress"
  },
  "orig": "Shampoo / Head spa",
  "min": 45,
  "price": 325000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "샴푸 | 머리 · 목 · 어깨 · 팔 마사지",
   "en": "Shampoo | Head, neck, shoulder, arms",
   "vi": "Gội dưỡng sinh gồm cổ, vai, gáy"
  },
  "orig": "Shampoo / Head, neck, shoulder, arms",
  "min": 60,
  "price": 455000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "몰입형 두피 트리트먼트",
   "en": "96-herb deep hair wash",
   "vi": "Gội chuyên sâu 96 loại thảo dược"
  },
  "orig": "Gội chuyên sâu Nhà Nguồn",
  "min": 75,
  "price": 595000,
  "desc": {
   "ko": "데운 96가지 허브 샴푸 + 머리 · 목 · 어깨 · 팔",
   "en": "Warm 96-herb hair wash + head, neck, shoulders, arms",
   "vi": "Gội 96 loại thảo dược làm ấm + đầu, cổ, vai, tay"
  }
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 추가 서비스",
   "en": "Hair & scalp > Extras",
   "vi": "Tóc & da đầu > Dịch vụ đi kèm"
  },
  "name": {
   "ko": "세안 + 얼굴 마사지",
   "en": "Face cleansing + facial massage",
   "vi": "Rửa mặt + làm mặt"
  },
  "orig": "Cleansing + Facials",
  "min": 15,
  "price": 115000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 추가 서비스",
   "en": "Hair & scalp > Extras",
   "vi": "Tóc & da đầu > Dịch vụ đi kèm"
  },
  "name": {
   "ko": "세안 + 마스크",
   "en": "Face cleansing + mask",
   "vi": "Rửa mặt + đắp mặt nạ"
  },
  "orig": "Cleansing + Mask",
  "min": 15,
  "price": 115000
 }
]$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(jsonb_array_length(data->'menu'), 0) = 0;

update public.shops
   set data = jsonb_set(data, '{desc}', $j${
 "ko": "허브 샴푸(헤드스파)로 시작해 얼굴 관리, 전신 마사지, 사우나 · 자쿠지까지 한곳에서 받는 스파예요. 96가지 허브를 쓰는 샴푸, 히말라야 스톤 · 뜨거운 대나무 마사지, 임산부 · 어린이 메뉴도 있어요. 샴푸만 45분 받아도 되고, 3~4시간 패키지로 길게 쉬어도 돼요.",
 "en": "A spa where you can have a herbal hair wash (head spa), facial care, body massage, sauna and jacuzzi in one place. The menu includes a 96-herb shampoo, Himalaya stone or hot bamboo massage, and options for expectant mothers and children. Drop in for a 45-minute shampoo or rest longer with a 3 to 4 hour package.",
 "vi": "Spa có gội đầu thảo dược (head spa), chăm sóc da mặt, massage toàn thân, xông hơi và bồn sục tại một nơi. Có gội 96 loại thảo dược, massage đá muối Himalaya hoặc tre nóng, cùng gói cho mẹ bầu và trẻ em. Có thể chỉ gội 45 phút hoặc thư giãn với gói 3–4 giờ."
}$j$::jsonb, true)
 where id = 'nguon-spa' and data->'desc'->>'ko' = '베트남식 헤드스파(건강 샴푸) 전문점이에요. 오일 두피 마사지와 헤어 트리트먼트, 마사지를 해요. 밤 11시까지 열어요.';

update public.shops
   set data = jsonb_set(data, '{tags}', $j$[
 {
  "ko": "베트남식 헤드스파",
  "en": "Vietnamese head spa",
  "vi": "Gội đầu dưỡng sinh"
 },
 {
  "ko": "사우나 · 자쿠지",
  "en": "Sauna & jacuzzi",
  "vi": "Xông hơi & bồn sục"
 },
 {
  "ko": "임산부 · 어린이 메뉴",
  "en": "Pregnancy & kids menu",
  "vi": "Cho mẹ bầu & trẻ em"
 },
 {
  "ko": "밤 12시까지",
  "en": "Open until midnight",
  "vi": "Mở đến 24h"
 },
 {
  "ko": "구글 후기 1500개 이상",
  "en": "1500+ Google reviews",
  "vi": "1500+ đánh giá Google"
 }
]$j$::jsonb, true)
 where id = 'nguon-spa' and data->'tags' = $j$[
 {
  "en": "Vietnamese head spa",
  "ko": "베트남식 헤드스파",
  "vi": "Gội đầu dưỡng sinh"
 },
 {
  "en": "Open until 11 pm",
  "ko": "밤 11시까지",
  "vi": "Mở đến 23h"
 },
 {
  "en": "1500+ Google reviews",
  "ko": "구글 후기 1500개 이상",
  "vi": "1500+ đánh giá Google"
 }
]$j$::jsonb;

update public.shops
   set data = jsonb_set(data, '{recommend}', $j${
 "ko": "샴푸 · 마사지 · 얼굴 관리를 한 번에 받고 싶은 분, 아이와 함께 가는 분",
 "en": "Anyone who wants hair wash, massage and facial in one visit, and families with children",
 "vi": "Ai muốn gội đầu, massage và chăm sóc da trong một lần, và gia đình có trẻ nhỏ"
}$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(data->'recommend'->>'ko', '') = '';

update public.shops
   set data = jsonb_set(data, '{notice}', $j${
 "ko": "## 방문 전 참고\n\n### ⏱️ 시간 늘리기\n* 전신 마사지는 75 · 90 · 120분 패키지도 있어요.\n* 원하는 시간이 표에 없으면 상담할 때 물어봐 주세요.\n\n### ♨️ 사우나\n* 사우나와 자쿠지는 30분씩 따로 받을 수 있어요.\n* 일부 패키지에는 사우나가 포함돼 있어요.\n\n### 🤰 임산부 · 어린이\n* 전용 전신 메뉴가 따로 있어요.\n* 임신 중이거나 몸이 불편하면 예약할 때 미리 알려 주세요.\n\n### 💰 가격\n* 가게 가격표를 직접 모아 정리했어요.\n* 가격은 가게 사정에 따라 바뀔 수 있어요.",
 "en": "## Before you visit\n\n### ⏱️ Longer sessions\n* Full-body massage also comes in 75, 90 and 120 minute packages.\n* If the length you want is not listed, ask us when you inquire.\n\n### ♨️ Sauna\n* Sauna and jacuzzi can be booked on their own, 30 minutes each.\n* Some packages already include a sauna.\n\n### 🤰 Pregnancy and children\n* There are separate full-body menus.\n* If you are pregnant or have a health concern, tell us when you book.\n\n### 💰 Prices\n* Compiled from the shop's price list.\n* Prices may change.",
 "vi": "## Lưu ý trước khi đến\n\n### ⏱️ Thời lượng dài hơn\n* Massage toàn thân còn có gói 75, 90 và 120 phút.\n* Nếu không thấy thời lượng mong muốn, hãy hỏi khi tư vấn.\n\n### ♨️ Xông hơi\n* Xông hơi và bồn sục có thể đặt riêng, mỗi lượt 30 phút.\n* Một số gói đã gồm xông hơi.\n\n### 🤰 Mẹ bầu và trẻ em\n* Có menu toàn thân riêng.\n* Nếu đang mang thai hoặc có vấn đề sức khỏe, hãy báo khi đặt lịch.\n\n### 💰 Giá\n* Tổng hợp từ bảng giá của spa.\n* Giá có thể thay đổi."
}$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(data->'notice'->>'ko', '') = '';

update public.shops
   set data = jsonb_set(data, '{close}', '"00:00"'::jsonb, true)
 where id = 'nguon-spa' and data->>'close' = '23:00';

select id, data->>'close' as close, jsonb_array_length(data->'menu') as menu_count, jsonb_array_length(data->'tags') as tag_count,
       left(data->'desc'->>'ko', 20) as intro, left(data->'notice'->>'ko', 20) as notice
  from public.shops where id = 'nguon-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u90') where id = 'nguon-spa';

-- ===============================================================
-- universe91: 응우온 스파 '가격표' 첫 번째에 엉클데이 가격표 (2026-12-09)
--  · 그림 images/boards/nguon-spa-2612.webp (tools/price-card.py · 가게 가격표 숫자로 새로 그림)
--  · 이미 올려 둔 가격표 사진은 그대로 두고 맨 앞에 붙여요 · 커플 패키지가 있는 사진 1장은 커플을 뺀 사진으로 (두 번 실행해도 한 번만)
--  · 백업 settings.backup_u91 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u91', data from public.shops where id = 'nguon-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/nguon-spa-2612.webp", "cap": "엉클데이 가격표 (2026년 12월 가게 가격표 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/nguon-spa-2612'), '[]'::jsonb), true)
 where id = 'nguon-spa';

-- 커플 패키지가 남아 있는 가격표 사진은 커플 부분을 뺀 사진으로 바꿔요
update public.shops
   set data = jsonb_set(data, '{menuImgs}',
         (select jsonb_agg(case when m->>'src' ~ 'nguon-spa-menu-mxfiqlyhoij' then jsonb_set(m, '{src}', '"/images/boards/nguon-spa-vip-2612.webp"'::jsonb) else m end order by n)
            from jsonb_array_elements(data->'menuImgs') with ordinality as t(m, n)))
 where id = 'nguon-spa' and data->>'menuImgs' ~ 'nguon-spa-menu-mxfiqlyhoij';

select id, jsonb_array_length(data->'menuImgs') as img_count, data->'menuImgs'->0->>'src' as first_img
  from public.shops where id = 'nguon-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행) : 가격표 사진을 실행 전 상태로
-- update public.shops set data = jsonb_set(data, '{menuImgs}', (select value->'menuImgs' from public.settings where key = 'backup_u91')) where id = 'nguon-spa';

-- ===============================================================
-- universe92: 엠리 뷰티(emly-beauty) 메뉴 분류 · 소개 · 추천 정리 (2026-12-09)
--  · 새 가격이나 메뉴를 넣지 않아요 · 이미 있는 메뉴 17개의 이름 · 가격 · 시간은 그대로
--  · 분류가 없는 메뉴만 '헤드스파' / '피부 관리' 로 나눠요 (지금은 모두 '기타'로 섞여 보여요)
--  · 소개 글은 지금 글 그대로일 때만, 추천은 비어 있을 때만 바꿔요
--  · 가격표 사진 맨 앞에 엉클데이 가격표를 붙여요 (두 번 실행해도 한 번만)
--  · 영업시간 · 분야 · 위치 · 대표 사진은 바꾸지 않아요
--  · 백업 settings.backup_u92 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u92', data from public.shops where id = 'emly-beauty'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(jsonb_set(data, '{menu}',
         (select jsonb_agg(case when m ? 'sec' then m
                                when m->'name'->>'ko' in ('부드러운 꿈', '꿈속에서 길을 잃다', '두둥실 꿈') then m || jsonb_build_object('sec', $j${"ko": "헤드스파", "en": "Head spa", "vi": "Gội đầu dưỡng sinh"}$j$::jsonb)
                                else m || jsonb_build_object('sec', $j${"ko": "피부 관리", "en": "Skin care", "vi": "Chăm sóc da"}$j$::jsonb) end order by n)
            from jsonb_array_elements(data->'menu') with ordinality as t(m, n)), true),
         '{secOrder}', $j$["헤드스파", "피부 관리", "추가 서비스"]$j$::jsonb, true)
 where id = 'emly-beauty'
   and exists (select 1 from jsonb_array_elements(data->'menu') m where not (m ? 'sec'));

update public.shops
   set data = jsonb_set(data, '{desc}', $j${"ko": "다낭 탁잔(Thạc Gián) 동네에 있는 베트남식 스파예요. 허브로 몸을 데우고 샴푸 · 두피 마사지를 받는 헤드스파 코스(30~100분)와 피부 관리가 있고, 제모도 해요. 코스 순서가 단계별로 적혀 있어서 고르기 쉬워요.", "en": "A Vietnamese-style spa in the Thạc Gián area of Da Nang. It offers head spa courses with herbal warming, shampoo and scalp massage (30 to 100 minutes), skin care treatments and hair removal. Each course lists its steps, so it is easy to choose.", "vi": "Spa phong cách Việt ở khu Thạc Gián, Đà Nẵng. Có các liệu trình gội đầu dưỡng sinh với xông thảo dược, gội và massage da đầu (30–100 phút), chăm sóc da và triệt lông. Mỗi liệu trình ghi rõ từng bước nên dễ chọn."}$j$::jsonb, true)
 where id = 'emly-beauty' and data->'desc'->>'ko' = '피부관리, 제모, 헤드스파를 하는 뷰티숍이에요.';

update public.shops
   set data = jsonb_set(data, '{recommend}', $j${"ko": "헤드스파로 푹 쉬고 피부 관리까지 한곳에서 받고 싶은 분", "en": "Anyone who wants a relaxing head spa and skin care in one place", "vi": "Ai muốn thư giãn với gội đầu dưỡng sinh và chăm sóc da tại một nơi"}$j$::jsonb, true)
 where id = 'emly-beauty' and coalesce(data->'recommend'->>'ko', '') = '';

-- 가격표 사진 첫 번째에 엉클데이 가격표 (images/boards/emly-beauty-2612.webp · tools/price-card.py)
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/emly-beauty-2612.webp", "cap": "엉클데이 가격표 (가게 메뉴판 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/emly-beauty'), '[]'::jsonb), true)
 where id = 'emly-beauty';

select id, jsonb_array_length(data->'menu') as menu_count, jsonb_array_length(coalesce(data->'menuImgs', '[]'::jsonb)) as img_count, data->'secOrder' as sec_order, left(data->'desc'->>'ko', 20) as intro
  from public.shops where id = 'emly-beauty';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u92') where id = 'emly-beauty';

-- ===============================================================
-- universe93: 정보가 적은 비인증 업체 23곳 풍성하게 (2026-12-09)
--  · 업체마다 '엉클데이 가격표' 사진을 가격표 맨 앞에 추가 (images/boards/<id>-2612.webp · tools/price-card.py)
--  · 소개 · 태그 · 추천 문구는 메뉴에 있는 사실만 · 소개는 지금 글 그대로일 때만, 태그 · 추천 · 방문 전 참고는 비어 있을 때만 채움
--  · 메뉴 이름 · 가격 · 시간 · 영업시간 · 위치 · 사진은 바꾸지 않아요 · 연락처 없음
--  · 백업 settings.backup_u93 (바뀌는 업체 전체) · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u93', jsonb_object_agg(id, data) from public.shops where id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical')
on conflict (key) do nothing;

-- clover-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/clover-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/clover-spa'), '[]'::jsonb), true)
 where id = 'clover-spa';

-- dr-harvard
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/dr-harvard-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/dr-harvard'), '[]'::jsonb), true)
 where id = 'dr-harvard';

-- golden-lotus-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/golden-lotus-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/golden-lotus-spa'), '[]'::jsonb), true)
 where id = 'golden-lotus-spa';

-- ngo-massage-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/ngo-massage-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/ngo-massage-spa'), '[]'::jsonb), true)
 where id = 'ngo-massage-spa';

-- swan-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/swan-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/swan-spa'), '[]'::jsonb), true)
 where id = 'swan-spa';

-- villa-aesthetica
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/villa-aesthetica-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/villa-aesthetica'), '[]'::jsonb), true)
 where id = 'villa-aesthetica';

-- la-belle-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/la-belle-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/la-belle-spa'), '[]'::jsonb), true)
 where id = 'la-belle-spa';

-- well-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/well-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/well-spa'), '[]'::jsonb), true)
 where id = 'well-spa';

-- grand-spa-nhatrang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/grand-spa-nhatrang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/grand-spa-nhatrang'), '[]'::jsonb), true)
 where id = 'grand-spa-nhatrang';

-- soul-skin-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/soul-skin-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/soul-skin-spa'), '[]'::jsonb), true)
 where id = 'soul-skin-spa';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "기미 · 여드름 같은 피부 고민을 집중 관리로 풀고 싶은 분, 남성 피부관리를 찾는 분", "en": "Anyone who wants focused care for melasma or acne, and men looking for skin care", "vi": "Ai muốn chăm sóc chuyên sâu nám, mụn, và nam giới cần chăm sóc da"}$j$::jsonb, true)
 where id = 'soul-skin-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- coleni-beauty
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/coleni-beauty-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/coleni-beauty'), '[]'::jsonb), true)
 where id = 'coleni-beauty';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "하이드라페이셜이나 딥클렌징처럼 얼굴 관리에만 집중하고 싶은 분", "en": "Anyone who wants to focus on facials such as HydraFacial and deep cleansing", "vi": "Ai muốn tập trung làm mặt như HydraFacial và làm sạch sâu"}$j$::jsonb, true)
 where id = 'coleni-beauty' and coalesce(data->'recommend'->>'ko', '') = '';

-- miti-nail-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/miti-nail-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/miti-nail-spa'), '[]'::jsonb), true)
 where id = 'miti-nail-spa';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "한시장 근처에서 스파 · 네일 · 이발을 한 번에 하고 싶은 분", "en": "Anyone near Han Market who wants spa, nails and a haircut in one visit", "vi": "Ai ở gần chợ Hàn muốn spa, nail và cắt tóc trong một lần"}$j$::jsonb, true)
 where id = 'miti-nail-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- face-wash-fox
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/face-wash-fox-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/face-wash-fox'), '[]'::jsonb), true)
 where id = 'face-wash-fox';

-- skin-bar
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/skin-bar-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/skin-bar'), '[]'::jsonb), true)
 where id = 'skin-bar';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "피부 상태를 상담한 뒤 1:1 맞춤 페이셜을 해 주는 스튜디오예요. 에센셜 페이셜 · 필링(얼굴 · 바디) · 마이크로니들링 같은 고급 스킨 트리트먼트와 DPL 제모도 있어요.", "en": "A studio that gives a one-to-one custom facial after a skin consultation. It also offers peels (face and body), advanced skin treatments such as microneedling, and DPL hair removal.", "vi": "Studio làm mặt theo từng người sau khi tư vấn tình trạng da. Còn có peel (mặt và body), liệu trình da cao cấp như microneedling và triệt lông DPL."}$j$::jsonb, true)
 where id = 'skin-bar' and coalesce(data->'desc'->>'ko', '') = $j$피부 상태를 상담한 뒤 1:1 맞춤 페이셜을 해 주는 스튜디오예요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "DPL 제모", "en": "DPL hair removal", "vi": "Triệt lông DPL"}]$j$::jsonb, true)
 where id = 'skin-bar' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$DPL 제모$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "상담 뒤 내 피부에 맞는 페이셜과 필링을 받고 싶은 분", "en": "Anyone who wants a facial or peel chosen for their skin after a consultation", "vi": "Ai muốn làm mặt hoặc peel phù hợp sau khi được tư vấn"}$j$::jsonb, true)
 where id = 'skin-bar' and coalesce(data->'recommend'->>'ko', '') = '';

-- soon-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/soon-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/soon-spa'), '[]'::jsonb), true)
 where id = 'soon-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭의 피부관리 숍이에요. 집중 피부 관리 · 딥 클린 · CO2 디톡스 · 화이트닝 · 여드름 관리 · 입술 관리 같은 얼굴 관리를 하고, 대부분 5회권 · 10회권으로도 살 수 있어요.", "en": "A skin care shop in Da Nang. It offers face treatments such as intensive skin care, deep clean, CO2 detox, whitening, acne care and lip care, and most are also sold as 5 or 10 session passes.", "vi": "Tiệm chăm sóc da ở Đà Nẵng. Có các liệu trình mặt như chăm sóc da chuyên sâu, deep clean, detox CO2, làm trắng, trị mụn và chăm sóc môi; phần lớn có thêm gói 5 và 10 buổi."}$j$::jsonb, true)
 where id = 'soon-spa' and coalesce(data->'desc'->>'ko', '') = $j$다낭의 피부관리 숍이에요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "피부관리", "en": "Skin care", "vi": "Chăm sóc da"}, {"ko": "5회권 · 10회권", "en": "5 & 10 session passes", "vi": "Gói 5 & 10 buổi"}, {"ko": "여드름 관리", "en": "Acne care", "vi": "Trị mụn"}]$j$::jsonb, true)
 where id = 'soon-spa' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "얼굴 관리를 여러 번 나눠 받고 싶은 분", "en": "Anyone planning several facial sessions", "vi": "Ai muốn làm mặt nhiều buổi"}$j$::jsonb, true)
 where id = 'soon-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- the-tien-con2our
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/the-tien-con2our-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/the-tien-con2our'), '[]'::jsonb), true)
 where id = 'the-tien-con2our';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭의 얼굴 윤곽 관리 경락 피부관리숍이에요. 메뉴 맨 앞에 JH윤곽술과 작은 얼굴 관리가 있고, 작은 얼굴은 1회 · 10회 · 20회 중에 고를 수 있어요. 아쿠아필 · 브라이트닝필 · 올가휴 디톡스 · 약초필 같은 스킨케어도 있어요.", "en": "A face contouring and meridian skin care shop in Da Nang. The menu starts with JH contouring and a small-face treatment (1, 10 or 20 sessions), and also includes skin care such as aqua peel, brightening peel, Orgahue detox and herbal peel.", "vi": "Tiệm chăm sóc da và tạo đường nét khuôn mặt ở Đà Nẵng. Menu có liệu trình JH và mặt nhỏ (1, 10 hoặc 20 buổi), cùng chăm sóc da như aqua peel, brightening peel, detox Orgahue và peel thảo dược."}$j$::jsonb, true)
 where id = 'the-tien-con2our' and coalesce(data->'desc'->>'ko', '') = $j$다낭의 얼굴 윤곽 관리 경락 피부관리숍이에요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "얼굴 윤곽 관리", "en": "Face contouring", "vi": "Tạo đường nét mặt"}, {"ko": "작은 얼굴 코스", "en": "Small-face course", "vi": "Liệu trình mặt nhỏ"}, {"ko": "스킨케어", "en": "Skin care", "vi": "Chăm sóc da"}]$j$::jsonb, true)
 where id = 'the-tien-con2our' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "얼굴 윤곽 관리를 여러 번 받아 보고 싶은 분", "en": "Anyone who wants a multi-session face contouring course", "vi": "Ai muốn làm liệu trình tạo đường nét mặt nhiều buổi"}$j$::jsonb, true)
 where id = 'the-tien-con2our' and coalesce(data->'recommend'->>'ko', '') = '';

-- dany-style
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/dany-style-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/dany-style'), '[]'::jsonb), true)
 where id = 'dany-style';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "커트, 염색, 펌·매직을 하는 미용실이에요. 기본 커트는 샴푸와 드라이까지 포함돼요. 펌은 머리 길이별로 BASIC · PLUS · PREMIUM 3단계가 있고, 뿌리 염색 · 뿌리 매직 · 탈색 · 케라틴 복구도 해요. 남성 커트는 5만 동부터예요.", "en": "A hair salon for cuts, color, perms and straightening. A basic cut includes shampoo and blow-dry. Perms come in BASIC, PLUS and PREMIUM by hair length, and there are root color, root straightening, bleaching and keratin repair. Men's cuts start at 50,000 VND.", "vi": "Salon tóc cắt, nhuộm, uốn và duỗi. Cắt cơ bản đã gồm gội và sấy. Uốn có 3 mức BASIC, PLUS, PREMIUM theo độ dài tóc; ngoài ra có nhuộm chân tóc, duỗi chân tóc, tẩy và phục hồi keratin. Cắt tóc nam từ 50.000 VND."}$j$::jsonb, true)
 where id = 'dany-style' and coalesce(data->'desc'->>'ko', '') = $j$커트, 염색, 펌·매직을 하는 미용실이에요. 기본 커트는 샴푸와 드라이까지 포함돼요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "탈색 · 복구", "en": "Bleach & repair", "vi": "Tẩy & phục hồi"}]$j$::jsonb, true)
 where id = 'dany-style' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$탈색 · 복구$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "커트부터 염색 · 펌 · 탈색 · 복구까지 한곳에서 하고 싶은 분", "en": "Anyone who wants cut, color, perm, bleach and repair in one place", "vi": "Ai muốn cắt, nhuộm, uốn, tẩy và phục hồi tại một nơi"}$j$::jsonb, true)
 where id = 'dany-style' and coalesce(data->'recommend'->>'ko', '') = '';

-- an-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/an-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/an-spa'), '[]'::jsonb), true)
 where id = 'an-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭 시내에 있는 마사지 숍이에요. 등록된 메뉴는 샴푸 · 두피 케어(일반 · 힐링 · 안스파 · 안니엔)와 속눈썹 펌이고, 샴푸는 5회권 · 10회권도 있어요.", "en": "A massage shop in central Da Nang. The listed menu is shampoo and scalp care (regular, healing, An Spa and An Nien) plus lash perms, and shampoos also come as 5 or 10 session passes.", "vi": "Tiệm massage ở trung tâm Đà Nẵng. Menu đang đăng gồm gội đầu và chăm sóc da đầu (thường, healing, An Spa, An Niên) cùng uốn mi; gội đầu có thêm gói 5 và 10 buổi."}$j$::jsonb, true)
 where id = 'an-spa' and coalesce(data->'desc'->>'ko', '') = $j$다낭 시내에 있는 마사지 숍이에요. $j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "샴푸 · 두피 케어", "en": "Shampoo & scalp care", "vi": "Gội đầu & da đầu"}]$j$::jsonb, true)
 where id = 'an-spa' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$샴푸 · 두피 케어$j$);
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "속눈썹 펌", "en": "Lash perm", "vi": "Uốn mi"}]$j$::jsonb, true)
 where id = 'an-spa' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$속눈썹 펌$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "샴푸와 두피 케어, 속눈썹 펌을 받고 싶은 분", "en": "Anyone who wants a shampoo, scalp care or a lash perm", "vi": "Ai muốn gội đầu, chăm sóc da đầu hoặc uốn mi"}$j$::jsonb, true)
 where id = 'an-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- ada-tran-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/ada-tran-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/ada-tran-spa'), '[]'::jsonb), true)
 where id = 'ada-tran-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "마사지와 얼굴 피부관리를 함께 하는 스파예요. 얼굴 피부 관리 메뉴가 A1~A9로 나뉘어 있고, 기본 스킨케어부터 여드름 · 미백 · 리프팅 · 재생 케어까지 있어요.", "en": "A spa for massage and facial skin care. The facial menu is numbered A1 to A9, from basic skin care to acne, whitening, lifting and renewal care.", "vi": "Spa massage và chăm sóc da mặt. Menu da mặt đánh số A1–A9, từ chăm sóc da cơ bản đến trị mụn, làm trắng, nâng cơ và tái tạo da."}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'desc'->>'ko', '') = $j$마사지와 얼굴 피부관리를 함께 하는 스파예요.$j$;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "피부 고민에 맞는 얼굴 관리를 번호로 골라 보고 싶은 분", "en": "Anyone who wants to pick a facial by number for their skin concern", "vi": "Ai muốn chọn liệu trình mặt theo số cho vấn đề da"}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'recommend'->>'ko', '') = '';
update public.shops set data = jsonb_set(data, '{notice}', $j${"ko": "## 방문 전 참고\n\n### 🧴 피부 상태\n* A8 (각질층 두꺼운 피부 전용 관리)는 민감성 피부는 제외예요.\n* 피부 고민에 맞는 번호를 골라 상담할 때 알려 주세요.", "en": "## Before you visit\n\n### 🧴 Skin type\n* A8 (care for thick keratin layers) is not for sensitive skin.\n* Tell us the number that fits your skin concern when you inquire.", "vi": "## Lưu ý trước khi đến\n\n### 🧴 Loại da\n* A8 (chăm sóc lớp sừng dày) không dành cho da nhạy cảm.\n* Khi tư vấn, hãy cho biết số liệu trình phù hợp với vấn đề da của bạn."}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'notice'->>'ko', '') = '';

-- waxing-danang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/waxing-danang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/waxing-danang'), '[]'::jsonb), true)
 where id = 'waxing-danang';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "브라질리언 · 다리 · 겨드랑이 왁싱을 한곳에서 받고 싶은 분", "en": "Anyone who wants Brazilian, leg and underarm waxing in one place", "vi": "Ai muốn waxing bikini, chân và nách tại một nơi"}$j$::jsonb, true)
 where id = 'waxing-danang' and coalesce(data->'recommend'->>'ko', '') = '';

-- anna-spa-vinwonders
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/anna-spa-vinwonders-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/anna-spa-vinwonders'), '[]'::jsonb), true)
 where id = 'anna-spa-vinwonders';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "나짱 Vinpearl Harbour 상가에 있는 스파예요. 발 · 다리 테라피, 스톤 · 코코넛 오일 바디 테라피, 타이 전통 테라피, 페이셜, 샴푸까지 메뉴가 넓고, 콤보 메뉴도 있어요.", "en": "A spa in the Vinpearl Harbour shophouses in Nha Trang. The menu is broad: foot and leg therapy, hot stone and coconut oil body therapy, traditional Thai therapy, facials and shampoo, plus combo packages.", "vi": "Spa ở dãy nhà phố Vinpearl Harbour, Nha Trang. Menu rộng: trị liệu chân và cẳng chân, trị liệu đá nóng và dầu dừa, trị liệu Thái truyền thống, chăm sóc mặt, gội đầu và các gói combo."}$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and coalesce(data->'desc'->>'ko', '') = $j$$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "발 · 다리 테라피", "en": "Foot & leg therapy", "vi": "Trị liệu chân"}, {"ko": "스톤 바디 테라피", "en": "Hot stone body therapy", "vi": "Trị liệu đá nóng"}, {"ko": "콤보 메뉴", "en": "Combo packages", "vi": "Gói combo"}]$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "빈원더스를 다녀온 뒤 발과 다리를 풀고 쉬어 가고 싶은 분", "en": "Anyone who wants to rest tired feet and legs after Vinwonders", "vi": "Ai muốn thư giãn đôi chân sau khi đi Vinwonders"}$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and coalesce(data->'recommend'->>'ko', '') = '';

-- face-wash-fox-aeon-mall-da-nang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/face-wash-fox-aeon-mall-da-nang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/face-wash-fox-aeon-mall-da-nang'), '[]'::jsonb), true)
 where id = 'face-wash-fox-aeon-mall-da-nang';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "AEON몰 바로 옆 건물에 있는 페이스워시폭스 다낭 AEON몰점이에요. 딥 클렌즈 · 크라이오 · 루미글로우 · 짐밍 · 아이리바이브 클렌즈(40분)와 콤보(45~55분), 집중 케어 콤보가 있어요.", "en": "Face Wash Fox Da Nang AEON Mall branch, in the building right next to AEON Mall. Choose from deep, cryo, lumi glow, gymming and eye revive cleanses (40 min), combos (45 to 55 min) and intensive care combos.", "vi": "Chi nhánh Face Wash Fox Đà Nẵng AEON Mall, ở tòa nhà ngay cạnh AEON Mall. Có các liệu trình làm sạch deep, cryo, lumi glow, gymming, eye revive (40 phút), combo (45–55 phút) và combo chăm sóc chuyên sâu."}$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and coalesce(data->'desc'->>'ko', '') = $j$페이스워시폭스 다낭 AEON몰점 입니다 AEON몰 바로 옆 건물에 위치하고 있습니다.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "AEON몰 옆", "en": "Next to AEON Mall", "vi": "Cạnh AEON Mall"}, {"ko": "클렌즈 40분", "en": "40-min cleanse", "vi": "Làm sạch 40 phút"}, {"ko": "인기 콤보", "en": "Popular combos", "vi": "Combo phổ biến"}]$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "짧은 시간에 얼굴 딥클렌징이나 콤보 관리를 받고 싶은 분", "en": "Anyone who wants a quick deep-cleansing or combo facial", "vi": "Ai muốn làm sạch sâu hoặc combo mặt trong thời gian ngắn"}$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and coalesce(data->'recommend'->>'ko', '') = '';

-- tam-an-medical
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/tam-an-medical-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/tam-an-medical'), '[]'::jsonb), true)
 where id = 'tam-an-medical';

select id, jsonb_array_length(coalesce(data->'menuImgs', '[]'::jsonb)) as img_count, jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) as tag_count,
       coalesce(data->'recommend'->>'ko', '') <> '' as has_reco, left(data->'desc'->>'ko', 18) as intro
  from public.shops where id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical') order by id;

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops s set data = (select value -> s.id from public.settings where key = 'backup_u93') where s.id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical');

-- ===============================================================
-- universe94: 업체 지도 위치(위도 · 경도) 정확하게 채우기 (2026-12-09)
--  · 구글 장소 번호(gplace)로 확인한 위치를 shop.geo 에 넣고, '대략 위치' 표시(geoApprox)를 지워요
--  · 위치 없던 업체 · 대략 위치였던 업체 · 이미 있던 위치(0.3km 안팎 차이)를 모두 맞춰요 · 51곳
--  · 사랑방 스파(sarangbang-spa)는 저장된 장소 번호가 하노이 가게를 가리켜서, 주소(42B Lâm Hoành)로 다시 찾아 장소 번호도 바로잡아요
--  · 지도 사진 · 후기는 저장하지 않아요 · 위도 · 경도 숫자만 저장
--  · 백업 settings.backup_u94 (바뀌는 업체 전체) · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u94', jsonb_object_agg(id, data) from public.shops where id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong')
on conflict (key) do nothing;

update public.shops set data = (jsonb_set(data, '{geo}', '[16.048226, 108.245687]'::jsonb, true) - 'geoApprox') where id = 'ada-tran-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062381, 108.211858]'::jsonb, true) - 'geoApprox') where id = 'an-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.238717, 109.191483]'::jsonb, true) - 'geoApprox') where id = 'aramsa-nails';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.074073, 108.17315]'::jsonb, true) - 'geoApprox') where id = 'aura-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062214, 108.223188]'::jsonb, true) - 'geoApprox') where id = 'clover-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.079113, 108.219967]'::jsonb, true) - 'geoApprox') where id = 'coleni-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.038386, 108.249444]'::jsonb, true) - 'geoApprox') where id = 'dahan-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.030018, 108.222484]'::jsonb, true) - 'geoApprox') where id = 'dany-style';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.059004, 108.210453]'::jsonb, true) - 'geoApprox') where id = 'doctor-international';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.018444, 105.849409]'::jsonb, true) - 'geoApprox') where id = 'dong-a-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.070033, 108.234702]'::jsonb, true) - 'geoApprox') where id = 'dr-harvard';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.741017, 106.609125]'::jsonb, true) - 'geoApprox') where id = 'dr-quang-tuan';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.063443, 108.208522]'::jsonb, true) - 'geoApprox') where id = 'emly-beauty';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.066422, 108.223857]'::jsonb, true) - 'geoApprox') where id = 'face-wash-fox';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.059821, 108.208676]'::jsonb, true) - 'geoApprox') where id = 'foxy-md-clinic';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.779154, 106.704483]'::jsonb, true) - 'geoApprox') where id = 'golden-lotus-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.240105, 109.194828]'::jsonb, true) - 'geoApprox') where id = 'grand-spa-nhatrang';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.055558, 108.221835]'::jsonb, true) - 'geoApprox') where id = 'happy-skin';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.069025, 108.237026]'::jsonb, true) - 'geoApprox') where id = 'herbal-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.078291, 108.222181]'::jsonb, true) - 'geoApprox') where id = 'hieu-dep';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239651, 109.191404]'::jsonb, true) - 'geoApprox') where id = 'j-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.76955, 106.689152]'::jsonb, true) - 'geoApprox') where id = 'jw-korea-hospital';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.032747, 105.850428]'::jsonb, true) - 'geoApprox') where id = 'la-belle-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.028396, 105.849644]'::jsonb, true) - 'geoApprox') where id = 'la-maison-grand-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.071683, 108.216608]'::jsonb, true) - 'geoApprox') where id = 'linh-chau';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239179, 109.191945]'::jsonb, true) - 'geoApprox') where id = 'lumi-lux-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.068055, 108.222973]'::jsonb, true) - 'geoApprox') where id = 'miti-nail-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.075997, 108.243418]'::jsonb, true) - 'geoApprox') where id = 'moringa-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.072571, 108.208627]'::jsonb, true) - 'geoApprox') where id = 'mouse-hair-salon';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.810242, 106.667353]'::jsonb, true) - 'geoApprox') where id = 'ngo-massage-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.058869, 108.24481]'::jsonb, true) - 'geoApprox') where id = 'nguon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.069689, 108.237043]'::jsonb, true) - 'geoApprox') where id = 'nha-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.075549, 108.220608]'::jsonb, true) - 'geoApprox') where id = 'nq-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[21.078733, 105.816344]'::jsonb, true) - 'geoApprox') where id = 'paragon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.065148, 108.22273]'::jsonb, true) - 'geoApprox') where id = 'rendezvous-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.061612, 108.245268]'::jsonb, true) - 'geoApprox') || jsonb_build_object('gplace', 'ChIJIxvQZrbG64URr1P42ntOyIM') where id = 'sarangbang-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.056945, 108.206709]'::jsonb, true) - 'geoApprox') where id = 'seoul-plastic-danang';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.058981, 108.211775]'::jsonb, true) - 'geoApprox') where id = 'sform-clinic';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.062899, 108.221881]'::jsonb, true) - 'geoApprox') where id = 'skin-bar';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.064357, 108.218889]'::jsonb, true) - 'geoApprox') where id = 'soon-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.079802, 108.218499]'::jsonb, true) - 'geoApprox') where id = 'soul-skin-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.786824, 106.694368]'::jsonb, true) - 'geoApprox') where id = 'swan-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.045424, 108.210963]'::jsonb, true) - 'geoApprox') where id = 'the-tien-con2our';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.066022, 108.223161]'::jsonb, true) - 'geoApprox') where id = 'view-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[10.805043, 106.735779]'::jsonb, true) - 'geoApprox') where id = 'villa-aesthetica';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.034504, 108.229748]'::jsonb, true) - 'geoApprox') where id = 'villa-de-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.240078, 109.192488]'::jsonb, true) - 'geoApprox') where id = 'w-spa-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.056368, 108.241793]'::jsonb, true) - 'geoApprox') where id = 'waxing-danang';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.239508, 109.192339]'::jsonb, true) - 'geoApprox') where id = 'well-spa';
update public.shops set data = (jsonb_set(data, '{geo}', '[12.238922, 109.190014]'::jsonb, true) - 'geoApprox') where id = 'white-spa-nail';
update public.shops set data = (jsonb_set(data, '{geo}', '[16.026426, 108.221651]'::jsonb, true) - 'geoApprox') where id = 'xuan-truong';

select id, data->'geo' as geo, data ? 'geoApprox' as approx from public.shops where id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong') order by id;

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops s set data = (select value -> s.id from public.settings where key = 'backup_u94') where s.id in ('ada-tran-spa', 'an-spa', 'aramsa-nails', 'aura-beauty', 'clover-spa', 'coleni-beauty', 'dahan-spa', 'dany-style', 'doctor-international', 'dong-a-beauty', 'dr-harvard', 'dr-quang-tuan', 'emly-beauty', 'face-wash-fox', 'foxy-md-clinic', 'golden-lotus-spa', 'grand-spa-nhatrang', 'happy-skin', 'herbal-spa', 'hieu-dep', 'j-spa', 'jw-korea-hospital', 'la-belle-spa', 'la-maison-grand-spa', 'linh-chau', 'lumi-lux-nail', 'miti-nail-spa', 'moringa-spa', 'mouse-hair-salon', 'ngo-massage-spa', 'nguon-spa', 'nha-spa', 'nq-spa', 'paragon-spa', 'rendezvous-spa', 'sarangbang-spa', 'seoul-plastic-danang', 'sform-clinic', 'skin-bar', 'soon-spa', 'soul-skin-spa', 'swan-spa', 'the-tien-con2our', 'view-spa', 'villa-aesthetica', 'villa-de-spa', 'w-spa-nail', 'waxing-danang', 'well-spa', 'white-spa-nail', 'xuan-truong');

-- ===============================================================
-- universe95: 아람사 네일(aramsa-nails) 가격표 · 메뉴 (2026-12-09)
--  · 업체 공식 사이트(aramsa.vn) 가격표의 마사지 · 네일 가격을 메뉴로 넣어요 (모두 업체가 올린 가격 그대로 · 마사지 12가지 · 네일 12가지)
--  · 지금 메뉴 4개가 모두 가격 0일 때만 바꿔요 (반나절 패키지는 가격 상담으로 남겨요)
--  · '엉클데이 가격표' 사진을 가격표 맨 앞에 추가 (images/boards/aramsa-nails-2612.webp)
--  · 영업시간 · 소개 · 태그 · 위치는 바꾸지 않아요 · 연락처 없음
--  · 백업 settings.backup_u95 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u95', data from public.shops where id = 'aramsa-nails'
on conflict (key) do nothing;
update public.shops
   set data = jsonb_set(jsonb_set(data, '{menu}', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "아람사 시그니처 전신 마사지", "en": "Aramsa Signature full body massage", "vi": "Massage toàn thân Aramsa Signature"}, "orig": "Aramsa Signature full body massage", "min": 60, "price": 565000, "desc": {"ko": "코코넛 오일 · 핫스톤 · 허브 주머니를 함께 써요.", "en": "Uses coconut oil, hot stones and herbal bags.", "vi": "Dùng dầu dừa, đá nóng và túi thảo dược."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "아람사 시그니처 전신 마사지", "en": "Aramsa Signature full body massage", "vi": "Massage toàn thân Aramsa Signature"}, "orig": "Aramsa Signature full body massage", "min": 90, "price": 765000, "desc": {"ko": "코코넛 오일 · 핫스톤 · 허브 주머니를 함께 써요.", "en": "Uses coconut oil, hot stones and herbal bags.", "vi": "Dùng dầu dừa, đá nóng và túi thảo dược."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "아람사 시그니처 전신 마사지", "en": "Aramsa Signature full body massage", "vi": "Massage toàn thân Aramsa Signature"}, "orig": "Aramsa Signature full body massage", "min": 120, "price": 940000, "desc": {"ko": "코코넛 오일 · 핫스톤 · 허브 주머니를 함께 써요.", "en": "Uses coconut oil, hot stones and herbal bags.", "vi": "Dùng dầu dừa, đá nóng và túi thảo dược."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "타이 스타일 바디 마사지", "en": "Thai style body massage", "vi": "Massage kiểu Thái"}, "orig": "Thai style body massage", "min": 60, "price": 600000, "desc": {"ko": "허브 주머니 · 근육 스트레칭 · 리듬 압박 · 요가 자세를 함께 해요.", "en": "Herbal bags, muscle stretching, rhythmic pressure and yoga postures.", "vi": "Túi thảo dược, giãn cơ, ấn nhịp nhàng và tư thế yoga."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "타이 스타일 바디 마사지", "en": "Thai style body massage", "vi": "Massage kiểu Thái"}, "orig": "Thai style body massage", "min": 90, "price": 810000, "desc": {"ko": "허브 주머니 · 근육 스트레칭 · 리듬 압박 · 요가 자세를 함께 해요.", "en": "Herbal bags, muscle stretching, rhythmic pressure and yoga postures.", "vi": "Túi thảo dược, giãn cơ, ấn nhịp nhàng và tư thế yoga."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "타이 스타일 바디 마사지", "en": "Thai style body massage", "vi": "Massage kiểu Thái"}, "orig": "Thai style body massage", "min": 120, "price": 1000000, "desc": {"ko": "허브 주머니 · 근육 스트레칭 · 리듬 압박 · 요가 자세를 함께 해요.", "en": "Herbal bags, muscle stretching, rhythmic pressure and yoga postures.", "vi": "Túi thảo dược, giãn cơ, ấn nhịp nhàng và tư thế yoga."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "오일 바디 마사지 (핫스톤 없음)", "en": "Oil body massage (no hot stones)", "vi": "Massage dầu (không đá nóng)"}, "orig": "Oil body massage (no hot stones)", "min": 60, "price": 475000, "desc": {"ko": "코코넛 오일로 해요. 핫스톤은 쓰지 않아요.", "en": "With coconut oil, no hot stones.", "vi": "Dùng dầu dừa, không dùng đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "오일 바디 마사지 (핫스톤 없음)", "en": "Oil body massage (no hot stones)", "vi": "Massage dầu (không đá nóng)"}, "orig": "Oil body massage (no hot stones)", "min": 90, "price": 650000, "desc": {"ko": "코코넛 오일로 해요. 핫스톤은 쓰지 않아요.", "en": "With coconut oil, no hot stones.", "vi": "Dùng dầu dừa, không dùng đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "오일 바디 마사지 (핫스톤 없음)", "en": "Oil body massage (no hot stones)", "vi": "Massage dầu (không đá nóng)"}, "orig": "Oil body massage (no hot stones)", "min": 120, "price": 815000, "desc": {"ko": "코코넛 오일로 해요. 핫스톤은 쓰지 않아요.", "en": "With coconut oil, no hot stones.", "vi": "Dùng dầu dừa, không dùng đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "향초 마사지", "en": "Scented candle massage", "vi": "Massage nến thơm"}, "orig": "Scented candle massage", "min": 60, "price": 600000, "desc": {"ko": "허브 주머니 · 핫스톤과 함께 따뜻한 캔들 오일로 해요.", "en": "Warm candle oil with herbal bags and hot stones.", "vi": "Dầu nến ấm cùng túi thảo dược và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "향초 마사지", "en": "Scented candle massage", "vi": "Massage nến thơm"}, "orig": "Scented candle massage", "min": 90, "price": 810000, "desc": {"ko": "허브 주머니 · 핫스톤과 함께 따뜻한 캔들 오일로 해요.", "en": "Warm candle oil with herbal bags and hot stones.", "vi": "Dầu nến ấm cùng túi thảo dược và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "향초 마사지", "en": "Scented candle massage", "vi": "Massage nến thơm"}, "orig": "Scented candle massage", "min": 120, "price": 1000000, "desc": {"ko": "허브 주머니 · 핫스톤과 함께 따뜻한 캔들 오일로 해요.", "en": "Warm candle oil with herbal bags and hot stones.", "vi": "Dầu nến ấm cùng túi thảo dược và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "대나무 마사지", "en": "Bamboo massage", "vi": "Massage ống tre"}, "orig": "Bamboo massage", "min": 75, "price": 775000, "desc": {"ko": "따뜻한 대나무 통을 등에 굴려요.", "en": "Warm bamboo tubes rolled over the back.", "vi": "Lăn ống tre ấm trên lưng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "대나무 마사지", "en": "Bamboo massage", "vi": "Massage ống tre"}, "orig": "Bamboo massage", "min": 90, "price": 900000, "desc": {"ko": "따뜻한 대나무 통을 등에 굴려요.", "en": "Warm bamboo tubes rolled over the back.", "vi": "Lăn ống tre ấm trên lưng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "대나무 마사지", "en": "Bamboo massage", "vi": "Massage ống tre"}, "orig": "Bamboo massage", "min": 120, "price": 1150000, "desc": {"ko": "따뜻한 대나무 통을 등에 굴려요.", "en": "Warm bamboo tubes rolled over the back.", "vi": "Lăn ống tre ấm trên lưng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브볼 바디 마사지", "en": "Herbal ball body massage", "vi": "Massage túi thảo dược"}, "orig": "Herbal ball body massage", "min": 75, "price": 775000, "desc": {"ko": "따뜻한 허브볼 · 핫스톤으로 눌러 풀어요.", "en": "Warm herbal balls and hot stones pressed and rolled over the body.", "vi": "Dùng túi thảo dược ấm và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브볼 바디 마사지", "en": "Herbal ball body massage", "vi": "Massage túi thảo dược"}, "orig": "Herbal ball body massage", "min": 90, "price": 900000, "desc": {"ko": "따뜻한 허브볼 · 핫스톤으로 눌러 풀어요.", "en": "Warm herbal balls and hot stones pressed and rolled over the body.", "vi": "Dùng túi thảo dược ấm và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브볼 바디 마사지", "en": "Herbal ball body massage", "vi": "Massage túi thảo dược"}, "orig": "Herbal ball body massage", "min": 120, "price": 1150000, "desc": {"ko": "따뜻한 허브볼 · 핫스톤으로 눌러 풀어요.", "en": "Warm herbal balls and hot stones pressed and rolled over the body.", "vi": "Dùng túi thảo dược ấm và đá nóng."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "베트남 전통 마사지 + 부항", "en": "Traditional Vietnamese massage + cupping", "vi": "Massage truyền thống Việt + giác hơi"}, "orig": "Traditional Vietnamese massage + cupping", "min": 90, "price": 750000, "desc": {"ko": "90분 = 전신 마사지 60분 + 부항 30분 · 120분 = 전신 90분 + 부항 30분", "en": "90 min = 60 min massage + 30 min cupping; 120 min = 90 min massage + 30 min cupping.", "vi": "90 phút = massage 60 + giác hơi 30; 120 phút = massage 90 + giác hơi 30."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "베트남 전통 마사지 + 부항", "en": "Traditional Vietnamese massage + cupping", "vi": "Massage truyền thống Việt + giác hơi"}, "orig": "Traditional Vietnamese massage + cupping", "min": 120, "price": 940000, "desc": {"ko": "90분 = 전신 마사지 60분 + 부항 30분 · 120분 = 전신 90분 + 부항 30분", "en": "90 min = 60 min massage + 30 min cupping; 120 min = 90 min massage + 30 min cupping.", "vi": "90 phút = massage 60 + giác hơi 30; 120 phút = massage 90 + giác hơi 30."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "시아츠 마사지", "en": "Shiatsu massage", "vi": "Massage Shiatsu"}, "orig": "Shiatsu massage", "min": 60, "price": 625000, "desc": {"ko": "손가락 · 손바닥 · 팔꿈치로 지압해요.", "en": "Pressure with fingers, palms and elbows.", "vi": "Ấn huyệt bằng ngón tay, lòng bàn tay và khuỷu tay."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "시아츠 마사지", "en": "Shiatsu massage", "vi": "Massage Shiatsu"}, "orig": "Shiatsu massage", "min": 90, "price": 875000, "desc": {"ko": "손가락 · 손바닥 · 팔꿈치로 지압해요.", "en": "Pressure with fingers, palms and elbows.", "vi": "Ấn huyệt bằng ngón tay, lòng bàn tay và khuỷu tay."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "시아츠 마사지", "en": "Shiatsu massage", "vi": "Massage Shiatsu"}, "orig": "Shiatsu massage", "min": 120, "price": 1125000, "desc": {"ko": "손가락 · 손바닥 · 팔꿈치로 지압해요.", "en": "Pressure with fingers, palms and elbows.", "vi": "Ấn huyệt bằng ngón tay, lòng bàn tay và khuỷu tay."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "임산부 마사지", "en": "Massage for pregnant women", "vi": "Massage cho bà bầu"}, "orig": "Massage for pregnant women", "min": 60, "price": 600000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "임산부 마사지", "en": "Massage for pregnant women", "vi": "Massage cho bà bầu"}, "orig": "Massage for pregnant women", "min": 90, "price": 810000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "임산부 마사지", "en": "Massage for pregnant women", "vi": "Massage cho bà bầu"}, "orig": "Massage for pregnant women", "min": 120, "price": 1000000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "등 마사지", "en": "Back massage", "vi": "Massage lưng"}, "orig": "Back massage", "min": 60, "price": 540000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "부항 (30분)", "en": "Cupping (30 min)", "vi": "Giác hơi (30 phút)"}, "orig": "Cupping (30 min)", "min": 30, "price": 200000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "등 마사지 + 부항 (60분 + 30분)", "en": "Back massage + cupping (60 + 30 min)", "vi": "Massage lưng + giác hơi (60 + 30 phút)"}, "orig": "Back massage + cupping (60 + 30 min)", "min": 90, "price": 740000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "다리 · 발 마사지", "en": "Leg & foot massage", "vi": "Massage chân"}, "orig": "Leg & foot massage", "min": 60, "price": 440000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "다리 · 발 마사지", "en": "Leg & foot massage", "vi": "Massage chân"}, "orig": "Leg & foot massage", "min": 90, "price": 625000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "다리 · 발 마사지", "en": "Leg & foot massage", "vi": "Massage chân"}, "orig": "Leg & foot massage", "min": 120, "price": 775000}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "포핸드 마사지 (2명이 동시에)", "en": "Four-hand massage", "vi": "Massage bốn tay"}, "orig": "Four-hand massage", "min": 60, "price": 1130000, "desc": {"ko": "테라피스트 2명이 동시에 해요.", "en": "Two therapists at the same time.", "vi": "Hai kỹ thuật viên cùng làm."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "포핸드 마사지 (2명이 동시에)", "en": "Four-hand massage", "vi": "Massage bốn tay"}, "orig": "Four-hand massage", "min": 90, "price": 1530000, "desc": {"ko": "테라피스트 2명이 동시에 해요.", "en": "Two therapists at the same time.", "vi": "Hai kỹ thuật viên cùng làm."}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "포핸드 마사지 (2명이 동시에)", "en": "Four-hand massage", "vi": "Massage bốn tay"}, "orig": "Four-hand massage", "min": 120, "price": 1880000, "desc": {"ko": "테라피스트 2명이 동시에 해요.", "en": "Two therapists at the same time.", "vi": "Hai kỹ thuật viên cùng làm."}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "손 · 발 케어 (컬러 없음)", "en": "Hand or toes nail care (no color)", "vi": "Cắt da tạo form móng (tay hoặc chân)"}, "orig": "Hand or toes nail care (no color)", "min": 0, "price": 100000}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "글로시 폴리시", "en": "Glossy polish", "vi": "Sơn bóng"}, "orig": "Glossy polish", "min": 0, "price": 90000, "desc": {"ko": "추가 요금이에요.", "en": "Add-on price.", "vi": "Giá cộng thêm."}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "키즈 네일 · 기본 젤", "en": "Kid nails · basic gel", "vi": "Sơn móng trẻ em · gel cơ bản"}, "orig": "Kid nails · basic gel", "min": 0, "price": 270000, "desc": {"ko": "스티커 4개 무료", "en": "Free 4 stickers", "vi": "Tặng 4 sticker"}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "키즈 네일 · 캣아이", "en": "Kid nails · cat eye", "vi": "Sơn móng trẻ em · mắt mèo"}, "orig": "Kid nails · cat eye", "min": 0, "price": 340000, "desc": {"ko": "스티커 4개 무료", "en": "Free 4 stickers", "vi": "Tặng 4 sticker"}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "키즈 네일 · 네일 디자인", "en": "Kid nails · nail design", "vi": "Sơn móng trẻ em · thiết kế"}, "orig": "Kid nails · nail design", "min": 0, "price": 450000, "desc": {"ko": "스티커 4개 무료", "en": "Free 4 stickers", "vi": "Tặng 4 sticker"}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "케어 + 젤 컬러 · 기본 (손 또는 발)", "en": "Care + gel color · basic (hand or toes)", "vi": "Cắt da + sơn gel cơ bản (tay hoặc chân)"}, "orig": "Care + gel color · basic (hand or toes)", "min": 0, "price": 300000}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "케어 + 젤 컬러 · 젤리 / 마그네틱 / 길터 젤 (손 또는 발)", "en": "Care + gel color · jelly, magnetic or glitter gel (hand or toes)", "vi": "Cắt da + gel thạch, mắt mèo, kim tuyến (tay hoặc chân)"}, "orig": "Care + gel color · jelly, magnetic or glitter gel (hand or toes)", "min": 0, "price": 400000}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "네일 연장 · 풀 세트 팁", "en": "Nail extension · full set tips", "vi": "Úp móng giả"}, "orig": "Nail extension · full set tips", "min": 0, "price": 200000, "desc": {"ko": "추가 요금이에요.", "en": "Add-on price.", "vi": "Giá cộng thêm."}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "네일 연장 · 젤 연장", "en": "Nail extension · apply gel", "vi": "Đắp gel"}, "orig": "Nail extension · apply gel", "min": 0, "price": 470000, "desc": {"ko": "추가 요금이에요.", "en": "Add-on price.", "vi": "Giá cộng thêm."}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "네일 강화제", "en": "Nail hardener", "vi": "Sơn cứng móng"}, "orig": "Nail hardener", "min": 0, "price": 90000, "desc": {"ko": "추가 요금이에요.", "en": "Add-on price.", "vi": "Giá cộng thêm."}}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "일반 젤 제거 (손가락 1개당)", "en": "Remove regular gel polish (per finger)", "vi": "Xóa sơn gel thường (mỗi ngón)"}, "orig": "Remove regular gel polish (per finger)", "min": 0, "price": 11000}, {"sec": {"ko": "네일", "en": "Nails", "vi": "Nail"}, "name": {"ko": "팁 · 아크릴 · 스톤 많은 네일 제거 (손가락 1개당)", "en": "Remove tip, acrylic and heavily decorated nails (per finger)", "vi": "Xóa móng úp, móng bột, đính nhiều đá (mỗi ngón)"}, "orig": "Remove tip, acrylic and heavily decorated nails (per finger)", "min": 0, "price": 20000}, {"sec": {"ko": "패키지", "en": "Package", "vi": "Gói"}, "name": {"ko": "반나절 패키지 (마사지 + 호텔룸 + 공항 픽업)", "en": "Half-day package (massage + hotel room + airport transfer)", "vi": "Gói nửa ngày (massage + phòng khách sạn + đưa đón sân bay)"}, "orig": "Half-day package (massage + hotel room + airport transfer)", "min": 480, "price": 0, "desc": {"ko": "마사지 · 호텔 객실 최대 8시간 · 공항 픽업/샌딩. 가격은 상담 때 안내해요.", "en": "Massage, up to 8 hours of hotel room use and airport pickup or drop-off. Price on inquiry.", "vi": "Massage, phòng khách sạn tối đa 8 giờ và đưa đón sân bay. Giá báo khi tư vấn."}}]$j$::jsonb, true), '{secOrder}', $j$[{"ko": "마사지", "en": "Massage", "vi": "Massage"}, {"ko": "네일", "en": "Nails", "vi": "Nail"}, {"ko": "패키지", "en": "Package", "vi": "Gói"}]$j$::jsonb, true)
 where id = 'aramsa-nails'
   and not exists (select 1 from jsonb_array_elements(data->'menu') m where coalesce((m->>'price')::numeric, 0) > 0);
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/aramsa-nails-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/aramsa-nails'), '[]'::jsonb), true)
 where id = 'aramsa-nails';
select id, jsonb_array_length(data->'menu') as menu_count, jsonb_array_length(coalesce(data->'menuImgs', '[]'::jsonb)) as img_count from public.shops where id = 'aramsa-nails';
-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u95') where id = 'aramsa-nails';

-- universe96 · CRM에 반영 버튼 · 손님 숨김(휴지통) · 영구 삭제 · 테스트 표시
--  · 이 파일에는 연락처 · 손님 정보가 적혀 있지 않아요 (표 모양과 기능만)
--  · 지우는 데이터 없음 · 두 번 실행해도 괜찮아요

-- 0) 실행 전 백업 (관리자 화면 · API 에서도 못 읽는 잠긴 표 · SQL 편집기에서만 보여요)
create table if not exists public.backup_u96_crm (
  id int primary key default 1, at timestamptz not null default now(),
  customers jsonb, customer_logs jsonb, coupons jsonb, bookings_crm_def text
);
alter table public.backup_u96_crm enable row level security;
revoke all on public.backup_u96_crm from anon, authenticated;
insert into public.backup_u96_crm (id, customers, customer_logs, coupons, bookings_crm_def)
select 1,
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customers x),
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customer_logs x),
  (select coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.coupons x),
  pg_get_functiondef('public.bookings_crm()'::regprocedure)
on conflict (id) do nothing;

-- 1) 칸 추가
alter table public.customers add column if not exists hidden_at timestamptz;              -- 값이 있으면 휴지통
alter table public.customers add column if not exists is_test boolean not null default false;
alter table public.customer_logs add column if not exists status text;
alter table public.customer_logs add column if not exists reason text;
alter table public.customer_logs add column if not exists thread_id uuid;                 -- 연결된 채팅
alter table public.customer_logs add column if not exists booking_id uuid;                -- 연결된 예약
alter table public.customer_logs drop constraint if exists customer_logs_kind_check;
alter table public.customer_logs add constraint customer_logs_kind_check
  check (kind in ('note','message','coupon','consent','edit','crm'));
alter table public.customer_logs drop constraint if exists customer_logs_status_check;
alter table public.customer_logs add constraint customer_logs_status_check
  check (status is null or status in ('inquiry','booked','cancelled','visited'));
create index if not exists customer_logs_thread_idx on public.customer_logs(thread_id) where thread_id is not null;
create index if not exists customer_logs_booking_idx on public.customer_logs(booking_id) where booking_id is not null;

-- 2) 숨긴 손님이 새로 예약하면 휴지통에서 자동으로 꺼내요 (그 밖의 동작은 그대로)
create or replace function public.bookings_crm() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; cid uuid;
begin
  k := contact_key(new.contact);
  if k is null then return new; end if;   -- 연락처가 없으면 같은 사람인지 알 수 없어서 묶지 않아요
  -- 연락처 없이 'CRM에 반영'해 둔 예약에 연락처가 생기면 그 손님을 이어 써요
  update customers set key = k, contact = new.contact where key = 'bk:' || new.code and not exists (select 1 from customers where key = k);
  insert into customers (key, name, contact, lang, first_at, last_at)
  values (k, nullif(btrim(new.customer_name), ''), new.contact, new.lang, coalesce(new.created_at, now()), coalesce(new.created_at, now()))
  on conflict (key) do update set
    name = coalesce(customers.name, excluded.name), contact = excluded.contact, lang = coalesce(excluded.lang, customers.lang),
    first_at = least(customers.first_at, excluded.first_at), last_at = greatest(customers.last_at, excluded.last_at),
    hidden_at = case when tg_op = 'INSERT' then null else customers.hidden_at end, updated_at = now()
  returning id into cid;
  new.customer_id := cid;
  if new.marketing_ok and (tg_op = 'INSERT' or not coalesce(old.marketing_ok, false)) then
    update customers set marketing_ok = true, marketing_at = now(), marketing_src = '예약 ' || coalesce(new.code, '') where id = cid and not marketing_ok;
    if found then insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '쿠폰·이벤트 안내 받기에 동의 (예약 ' || coalesce(new.code, '') || ')', '손님'); end if;
  end if;
  return new;
end $$;

-- 3) 'CRM에 반영' — 같은 손님을 찾아 기록을 붙이고, 없으면 만들어요
--    같은 손님: ① 예약이 이미 묶인 손님 ② 같은 연락처 ③ 같은 채팅 · 같은 예약으로 반영한 적 있는 손님
--    예약 상태(bookings.status)는 바꾸지 않아요
create or replace function public.crm_reflect(p_status text, p_thread uuid default null, p_booking uuid default null, p_reason text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  th chat_threads; b bookings; n_name text; n_contact text;
  v_name text; v_contact text; v_lang text; k text; cid uuid; ref_id uuid; ref_key text;
  created boolean := false; added boolean := false; restored boolean := false; log_id bigint;
  label text; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  label := case p_status when 'inquiry' then '문의' when 'booked' then '예약' when 'cancelled' then '예약 취소' when 'visited' then '방문 완료' end;
  if label is null then raise exception '상태를 골라 주세요'; end if;
  if p_status <> 'cancelled' then v_reason := null; end if;

  if p_thread is not null then
    select * into th from chat_threads where id = p_thread;
    if not found then raise exception '대화를 찾을 수 없어요'; end if;
    if to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = p_thread; end if;
  end if;
  if coalesce(p_booking, th.booking_id) is not null then
    select * into b from bookings where id = coalesce(p_booking, th.booking_id);
  end if;
  if p_booking is not null and b.id is null then raise exception '예약을 찾을 수 없어요'; end if;
  if p_thread is null and b.id is null then raise exception '대화나 예약이 필요해요'; end if;
  if p_thread is null then
    select * into th from chat_threads where booking_id = b.id;
    if th.id is not null and to_regclass('public.chat_notes') is not null then select name, contact into n_name, n_contact from chat_notes where thread_id = th.id; end if;
  end if;

  v_name := coalesce(nullif(btrim(b.customer_name), ''), nullif(btrim(n_name), ''), nullif(btrim(th.name), ''));
  v_contact := coalesce(nullif(btrim(b.contact), ''), nullif(btrim(n_contact), ''), nullif(btrim(th.contact), ''));
  v_lang := coalesce(b.lang, th.lang);
  k := contact_key(v_contact);

  -- 두 사람이 동시에 눌러도 손님이 두 명 생기지 않게
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));

  cid := b.customer_id;
  if cid is null and k is not null then select id into cid from customers where key = k; end if;

  select c.id, c.key into ref_id, ref_key from customer_logs l join customers c on c.id = l.customer_id
   where (th.id is not null and l.thread_id = th.id) or (b.id is not null and l.booking_id = b.id)
   order by l.id desc limit 1;

  if cid is null then
    cid := ref_id;
    -- 연락처가 나중에 생긴 경우: 임시 열쇠를 연락처 열쇠로 바꿔요
    if cid is not null and k is not null and ref_key ~ '^(chat|bk):' then
      update customers set key = k, contact = v_contact where id = cid;
    end if;
  elsif ref_id is not null and ref_id <> cid and ref_key ~ '^(chat|bk):' then
    -- 연락처 없이 만들어 둔 임시 손님을 진짜 손님에게 합쳐요
    update customer_logs set customer_id = cid where customer_id = ref_id;
    update coupons set customer_id = cid where customer_id = ref_id;
    update bookings set customer_id = cid where customer_id = ref_id;
    -- 임시 손님 카드에 적어 둔 태그 · 메모 · 안내 동의도 옮겨요 (테스트 표시는 옮기지 않아요)
    update customers c set tags = array(select distinct unnest(c.tags || t.tags)),
      memo = nullif(concat_ws(E'\n', c.memo, t.memo), ''),
      marketing_ok = c.marketing_ok or t.marketing_ok,
      marketing_at = case when c.marketing_ok then c.marketing_at else t.marketing_at end,
      marketing_src = case when c.marketing_ok then c.marketing_src else t.marketing_src end
    from customers t where c.id = cid and t.id = ref_id;
    delete from customers where id = ref_id;
  end if;

  if cid is null then
    insert into customers (key, name, contact, lang)
    values (coalesce(k, 'bk:' || b.code, 'chat:' || th.id::text), v_name, v_contact, v_lang)
    returning id into cid;
    created := true;
  else
    select hidden_at is not null into restored from customers where id = cid;
    update customers set name = coalesce(name, v_name), contact = coalesce(contact, v_contact), lang = coalesce(lang, v_lang),
      last_at = greatest(last_at, now()), hidden_at = null, updated_at = now() where id = cid;
  end if;

  select id into log_id from customer_logs
   where customer_id = cid and kind = 'crm' and status = p_status
     and (case when b.id is not null then booking_id = b.id or (booking_id is null and thread_id = th.id)
               else thread_id = th.id and booking_id is null end)
   order by id desc limit 1;

  if log_id is null then
    insert into customer_logs (customer_id, kind, status, reason, thread_id, booking_id, body)
    values (cid, 'crm', p_status, v_reason, th.id, b.id,
      'CRM 반영 · ' || label || case when b.id is not null then ' · 예약 ' || b.code else '' end
      || case when th.id is not null then ' · 채팅 대화' else '' end
      || case when v_reason is not null then E'\n취소 사유: ' || v_reason else '' end);
    added := true;
  elsif v_reason is not null then
    update customer_logs set reason = v_reason, body = split_part(body, E'\n', 1) || E'\n취소 사유: ' || v_reason where id = log_id and reason is distinct from v_reason;
    if found then added := true; end if;
  end if;

  return jsonb_build_object('customer_id', cid, 'created', created, 'added', added, 'restored', coalesce(restored, false),
    'name', (select name from customers where id = cid));
end $$;
revoke all on function public.crm_reflect(text, uuid, uuid, text) from public, anon;
grant execute on function public.crm_reflect(text, uuid, uuid, text) to authenticated;

-- 4) 영구 삭제 — 휴지통(숨김)에 있는 손님만 · 남은 쿠폰은 '취소'로 바꿔요 (주인 없는 쿠폰은 누구나 쓸 수 있게 되니까)
--    예약 기록은 지우지 않아요 (손님 연결만 풀려요)
create or replace function public.crm_purge(p_ids uuid[]) returns int
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select coalesce(array_agg(id), '{}') into ids from customers where id = any(p_ids) and hidden_at is not null;
  update coupons set status = 'void' where customer_id = any(ids) and status = 'issued';
  delete from customers where id = any(ids);
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.crm_purge(uuid[]) from public, anon;
grant execute on function public.crm_purge(uuid[]) to authenticated;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 앞의 '--' 를 지우고 실행)
--  · 'CRM에 반영' 기록과 숨김 · 테스트 표시가 사라져요 · 영구 삭제한 손님은 아래 백업에서만 찾을 수 있어요
-- ---------------------------------------------------------------
-- drop function if exists public.crm_reflect(text, uuid, uuid, text);
-- drop function if exists public.crm_purge(uuid[]);
-- do $$ begin execute (select bookings_crm_def from public.backup_u96_crm where id = 1); end $$;
-- delete from public.customers where key ~ '^(chat|bk):';   -- 'CRM에 반영'이 만든 연락처 없는 손님
-- delete from public.customer_logs where kind = 'crm';
-- alter table public.customer_logs drop constraint if exists customer_logs_kind_check;
-- alter table public.customer_logs add constraint customer_logs_kind_check check (kind in ('note','message','coupon','consent','edit'));
-- alter table public.customer_logs drop column if exists status, drop column if exists reason, drop column if exists thread_id, drop column if exists booking_id;
-- alter table public.customers drop column if exists hidden_at, drop column if exists is_test;
-- 영구 삭제한 손님 되살리기:
-- insert into public.customers select * from jsonb_populate_recordset(null::public.customers, (select customers from public.backup_u96_crm where id = 1)) on conflict do nothing;
-- 백업이 더 필요 없으면: drop table public.backup_u96_crm;

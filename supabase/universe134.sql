-- universe134: 사장님 휴대폰(Web Push) 예약 알림 -- 12/24
-- 구조만 있어요. VAPID 키 · 비밀값 · 함수 주소는 이 파일에 없어요 (대화로 받은 SQL 로 settings 에 넣어요).
-- 기본은 전부 꺼짐: settings.push_cfg.enabled = false, 업체별 push_shops.notify_on = false.
-- Zalo(universe132 · 133)와 따로 켜고 끄지만, 같은 분류(새 예약 · 확정 · 시간 변경 · 취소)와 같은 규칙(시험 예약 제외 · 중복 방지)을 써요.
-- 실행 전 백업: 기존 표는 바꾸지 않고 새 표 · 새 함수만 만들어서 따로 백업할 데이터가 없어요. 되돌리기 SQL 은 파일 끝.
--
-- 실행 뒤에 대화로 받은 SQL 로 아래를 settings 에 넣어요 (저장소에는 없음):
--   settings.push_fn  = {"url": "<push-notify 함수 주소>", "secret": "<PUSH_NOTIFY_SECRET 과 같은 글자>"}

-- ===== 표 =====
create table if not exists public.owner_push_subscriptions (
  id          bigserial primary key,
  shop_id     text not null references public.shops(id) on update cascade on delete cascade,
  endpoint    text not null unique,
  p256dh      text not null,
  auth        text not null,
  user_agent  text,
  lang        text not null default 'vi' check (lang in ('vi', 'ko', 'en')),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  last_ok_at  timestamptz,
  fail_count  int not null default 0
);
create index if not exists push_subs_shop on public.owner_push_subscriptions (shop_id);

create table if not exists public.push_shops (                -- 업체별 Web Push 스위치 (Zalo 와 따로)
  shop_id   text primary key references public.shops(id) on update cascade on delete cascade,
  notify_on boolean not null default false
);

create table if not exists public.push_logs (
  id         bigserial primary key,
  booking_id uuid,
  shop_id    text,
  sub_id     bigint,
  event_type text not null,        -- new · time · confirmed · cancelled · remind15 · test · subscribe
  dedupe_key text not null unique, -- 같은 일을 두 번 보내지 않는 열쇠 (본문 · 구독 주소 · 키는 저장 안 함)
  ok         boolean not null default false,
  status     int,                  -- 푸시 서버가 돌려준 상태 번호
  error_msg  text,                 -- 'pending' · 'skip:이유' · 짧은 오류 글
  created_at timestamptz not null default now()
);
create index if not exists push_logs_booking on public.push_logs (booking_id);
create index if not exists push_logs_shop on public.push_logs (shop_id, id desc);

alter table public.owner_push_subscriptions enable row level security;
alter table public.push_shops               enable row level security;
alter table public.push_logs                enable row level security;
revoke all on public.owner_push_subscriptions, public.push_shops, public.push_logs from anon, authenticated;
revoke all on sequence public.owner_push_subscriptions_id_seq, public.push_logs_id_seq from anon, authenticated;
-- 관리자만 읽어요 (구독 주소 · 키 칸은 아래 함수로만 돌려주고, 표를 직접 읽는 건 관리자뿐)
grant select on public.owner_push_subscriptions, public.push_shops, public.push_logs to authenticated;
drop policy if exists push_admin_read on public.owner_push_subscriptions;
create policy push_admin_read on public.owner_push_subscriptions for select to authenticated using (public.is_admin());
drop policy if exists push_admin_read on public.push_shops;
create policy push_admin_read on public.push_shops for select to authenticated using (public.is_admin());
drop policy if exists push_admin_read on public.push_logs;
create policy push_admin_read on public.push_logs for select to authenticated using (public.is_admin());

insert into settings (key, value) values ('push_cfg', '{"enabled": false, "max_devices": 10, "fail_limit": 5}'::jsonb)
  on conflict (key) do nothing;

create or replace function public.push_cfg_num(k text, d int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value ->> k, '')::int from settings where key = 'push_cfg'), d)
$$;
revoke all on function public.push_cfg_num(text, int) from public, anon, authenticated;
create or replace function public.push_enabled() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> 'enabled')::boolean from settings where key = 'push_cfg'), false)
$$;
revoke all on function public.push_enabled() from public, anon, authenticated;

-- ===== 예약 이벤트 → 알림 종류 (zalo_classify 와 같은 규칙 · '이미 알린 예약'만 push_logs 로 셈) =====
create or replace function public.push_classify(eid bigint) returns text
language plpgsql stable security definer set search_path = public as $$
declare e booking_events; b bookings; ns text; os text; known boolean;
begin
  select * into e from booking_events where id = eid;
  if e.id is null then return null; end if;
  select * into b from bookings where id = e.booking_id;
  if b.id is null then return null; end if;
  select exists (select 1 from push_logs where booking_id = b.id and ok and event_type in ('new', 'confirmed', 'time')) into known;
  if e.action = 'created' then
    ns := e.detail ->> 'status';
    if ns = 'requested' then return 'new'; elsif ns = 'confirmed' then return 'confirmed'; end if;
    return null;
  elsif e.action = 'status' then
    ns := e.detail -> 'status' ->> 1; os := e.detail -> 'status' ->> 0;
    if ns = 'confirmed' then return 'confirmed'; end if;
    if ns = 'cancelled' then return case when known then 'cancelled' else null end; end if;
    if ns = 'requested' and os in ('reschedule', 'rejected') and known then return 'time'; end if;
    return null;
  elsif e.action = 'edit' then
    if known and b.status in ('requested', 'shop_ok', 'confirmed')
       and (e.detail ?| array['visit_date', 'visit_time', 'people', 'menu_name', 'items']) then return 'time'; end if;
    return null;
  end if;
  return null;
end $$;
revoke all on function public.push_classify(bigint) from public, anon, authenticated;

-- ===== 예약 이벤트가 생기면 push-notify 를 불러요 (실패해도 예약 저장은 절대 막지 않음) =====
create or replace function public.push_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare fn jsonb; t text; sid text;
begin
  begin
    if new.action not in ('created', 'status', 'edit') then return new; end if;
    if not public.push_enabled() then return new; end if;
    select value into fn from settings where key = 'push_fn';
    if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then return new; end if;
    t := public.push_classify(new.id);
    if t is null then return new; end if;
    select shop_id into sid from bookings where id = new.booking_id;
    if sid is null
       or not exists (select 1 from push_shops where shop_id = sid and notify_on)
       or not exists (select 1 from owner_push_subscriptions where shop_id = sid) then return new; end if;
    perform net.http_post(url := fn ->> 'url',
      body := jsonb_build_object('event_id', new.id, 'booking_id', new.booking_id, 'event_type', t),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-notify-secret', fn ->> 'secret'));
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.push_booking_ev() from public, anon, authenticated;
drop trigger if exists push_booking_ev on public.booking_events;
create trigger push_booking_ev after insert on public.booking_events for each row execute function public.push_booking_ev();

-- ===== push-notify 가 부르는 함수 (service_role 만) =====
-- 받을 기기를 정하고 · 건너뛸 이유를 기록하고 · 같은 일 중복을 막아요. 글은 이 함수가 만들지 않아요(알림 글은 함수에서 업체 정보로 만들어요).
create or replace function public.push_claim_send(p_type text, p_booking uuid, p_event bigint, p_shop text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b bookings; sid text; rec record; recips jsonb := '[]'::jsonb; lid bigint; k text; sname text;
begin
  if p_type = 'test' then
    sid := p_shop;
  else
    if not public.push_enabled() then return jsonb_build_object('skip', 'disabled'); end if;
    select * into b from bookings where id = p_booking;
    if b.id is null then return jsonb_build_object('skip', 'no_booking'); end if;
    sid := b.shop_id;
    k := coalesce(p_booking::text, '') || ':' || p_type || ':' || coalesce(p_event::text, '');
    if sid is null then return jsonb_build_object('skip', 'no_shop'); end if;
    if public.booking_is_test(b.id) then
      insert into push_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values (b.id, sid, p_type, k || ':skip', 'skip:test_booking') on conflict do nothing;
      return jsonb_build_object('skip', 'test_booking');
    end if;
    if b.customer_id is not null and exists (select 1 from customers where id = b.customer_id and is_test) then
      insert into push_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values (b.id, sid, p_type, k || ':skip', 'skip:test_customer') on conflict do nothing;
      return jsonb_build_object('skip', 'test_customer');
    end if;
    if not exists (select 1 from push_shops where shop_id = sid and notify_on) then
      insert into push_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values (b.id, sid, p_type, k || ':skip', 'skip:shop_off') on conflict do nothing;
      return jsonb_build_object('skip', 'shop_off');
    end if;
  end if;
  for rec in select * from owner_push_subscriptions where shop_id = sid order by id loop
    if p_type = 'test' then k := 'test:' || gen_random_uuid()::text;
    else k := coalesce(p_booking::text, '') || ':' || p_type || ':' || coalesce(p_event::text, '') || ':' || rec.id; end if;
    lid := null;
    insert into push_logs (booking_id, shop_id, sub_id, event_type, dedupe_key, error_msg)
      values (p_booking, sid, rec.id, p_type, k, 'pending') on conflict (dedupe_key) do nothing returning id into lid;
    if lid is null then continue; end if;   -- 같은 알림이 이미 있어요
    recips := recips || jsonb_build_array(jsonb_build_object('log_id', lid, 'sub_id', rec.id, 'endpoint', rec.endpoint,
      'p256dh', rec.p256dh, 'auth', rec.auth, 'lang', rec.lang));
  end loop;
  if jsonb_array_length(recips) = 0 then return jsonb_build_object('skip', 'no_recipient'); end if;
  select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = sid;
  if p_type = 'test' then return jsonb_build_object('recipients', recips, 'shop_name', sname); end if;
  -- 손님 이름 · 연락처 · 요청사항은 돌려주지 않아요
  return jsonb_build_object('recipients', recips, 'booking', jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_name', sname, 'shop_token', b.shop_token, 'visit_date', b.visit_date,
    'visit_time', b.visit_time, 'people', b.people, 'menu_name', b.menu_name, 'menu_min', b.menu_min, 'items', b.items,
    'shop_menu', (select s2.data -> 'menu' from shops s2 where s2.id = sid)));
end $$;
revoke all on function public.push_claim_send(text, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.push_claim_send(text, uuid, bigint, text) to service_role;

-- 보낸 결과 기록. 404 · 410 이면 그 기기 구독을 지우고, 그 밖의 실패는 연속 횟수가 한도(기본 5)에 닿으면 지워요.
create or replace function public.push_finish_send(p_log bigint, p_ok boolean, p_status int default null, p_err text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare l push_logs; lim int := public.push_cfg_num('fail_limit', 5);
begin
  select * into l from push_logs where id = p_log;
  if l.id is null then return; end if;
  update push_logs set ok = coalesce(p_ok, false), status = p_status,
         error_msg = case when p_ok then null else left(coalesce(p_err, 'error'), 120) end where id = p_log;
  if l.sub_id is null then return; end if;
  if p_ok then
    update owner_push_subscriptions set fail_count = 0, last_ok_at = now() where id = l.sub_id;
  elsif p_status in (404, 410) then
    delete from owner_push_subscriptions where id = l.sub_id;
  else
    update owner_push_subscriptions set fail_count = fail_count + 1 where id = l.sub_id;
    delete from owner_push_subscriptions where id = l.sub_id and fail_count >= lim;
  end if;
end $$;
revoke all on function public.push_finish_send(bigint, boolean, int, text) from public, anon, authenticated;
grant execute on function public.push_finish_send(bigint, boolean, int, text) to service_role;

-- ===== 사장님 화면이 부르는 함수 (로그인한 업체 구성원 · 관리자) =====
-- 표를 직접 쓰지 않고 이 함수로만 저장해요. 로그인이 없거나 그 업체 사람이 아니면 거절(owner_check).
-- 같은 계정 · 같은 업체는 한 시간에 30번까지만 저장할 수 있고, 기기는 업체당 10대까지예요.
create or replace function public.owner_push_subscribe(shop text, p_endpoint text, p_p256dh text, p_auth text, p_ua text default null, p_lang text default 'vi')
returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int; lim int := public.push_cfg_num('max_devices', 10); tries int; cur text;
begin
  perform public.owner_check(shop);
  if p_endpoint is null or p_endpoint !~ '^https://' or length(p_endpoint) > 1000
     or coalesce(p_p256dh, '') = '' or length(p_p256dh) > 200 or coalesce(p_auth, '') = '' or length(p_auth) > 100 then
    raise exception 'bad subscription';
  end if;
  select count(*) into tries from push_logs where shop_id = shop and event_type = 'subscribe' and created_at > now() - interval '1 hour';
  if tries >= 30 then raise exception 'too many tries'; end if;
  insert into push_logs (shop_id, event_type, dedupe_key, ok) values (shop, 'subscribe', 'subscribe:' || gen_random_uuid()::text, true);
  select shop_id into cur from owner_push_subscriptions where endpoint = p_endpoint;
  if cur is null or cur <> shop then
    select count(*) into n from owner_push_subscriptions where shop_id = shop;
    if n >= lim then raise exception 'too many devices'; end if;
  end if;
  insert into owner_push_subscriptions (shop_id, endpoint, p256dh, auth, user_agent, lang)
    values (shop, p_endpoint, p_p256dh, p_auth, left(p_ua, 300), case when p_lang in ('vi', 'ko', 'en') then p_lang else 'vi' end)
    on conflict (endpoint) do update set shop_id = excluded.shop_id, p256dh = excluded.p256dh, auth = excluded.auth,
      user_agent = excluded.user_agent, lang = excluded.lang, updated_at = now(), fail_count = 0;
  insert into push_shops (shop_id) values (shop) on conflict do nothing;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.owner_push_subscribe(text, text, text, text, text, text) from public, anon;
grant execute on function public.owner_push_subscribe(text, text, text, text, text, text) to authenticated;

create or replace function public.owner_push_unsubscribe(shop text, p_endpoint text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform public.owner_check(shop);
  delete from owner_push_subscriptions where shop_id = shop and endpoint = p_endpoint;
end $$;
revoke all on function public.owner_push_unsubscribe(text, text) from public, anon;
grant execute on function public.owner_push_unsubscribe(text, text) to authenticated;

-- 이 기기가 켜져 있는지 · 업체 스위치(관리자가 켠 것)가 켜져 있는지
create or replace function public.owner_push_status(shop text, p_endpoint text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  perform public.owner_check(shop);
  return jsonb_build_object(
    'enabled', public.push_enabled(),
    'shop_on', coalesce((select notify_on from push_shops where shop_id = shop), false),
    'this_device', exists (select 1 from owner_push_subscriptions where shop_id = shop and endpoint = p_endpoint),
    'devices', (select count(*) from owner_push_subscriptions where shop_id = shop));
end $$;
revoke all on function public.owner_push_status(text, text) from public, anon;
grant execute on function public.owner_push_status(text, text) to authenticated;

-- 사장님 시험 알림 (이 업체 기기 모두 · 전체 · 업체 스위치와 상관없이 · 1분에 한 번까지)
create or replace function public.owner_push_test(shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fn jsonb; rid bigint;
begin
  perform public.owner_check(shop);
  select value into fn from settings where key = 'push_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then
    return jsonb_build_object('ok', false, 'why', 'no_fn');
  end if;
  if not exists (select 1 from owner_push_subscriptions where shop_id = shop) then return jsonb_build_object('ok', false, 'why', 'no_device'); end if;
  if exists (select 1 from push_logs where shop_id = shop and event_type = 'test' and created_at > now() - interval '1 minute') then
    return jsonb_build_object('ok', false, 'why', 'wait');
  end if;
  rid := net.http_post(url := fn ->> 'url', body := jsonb_build_object('event_type', 'test', 'shop_id', shop),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true, 'req', rid);
end $$;
revoke all on function public.owner_push_test(text) from public, anon;
grant execute on function public.owner_push_test(text) to authenticated;

-- ===== 관리자 화면 (업체 편집 → 휴대폰(Web Push) 알림) =====
create or replace function public.push_status(p_shop text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return jsonb_build_object('enabled', public.push_enabled(),
    'notify_on', coalesce((select notify_on from push_shops where shop_id = p_shop), false),
    'devices', (select count(*) from owner_push_subscriptions where shop_id = p_shop),
    'last_ok_at', (select max(last_ok_at) from owner_push_subscriptions where shop_id = p_shop));
end $$;
revoke all on function public.push_status(text) from public, anon;
grant execute on function public.push_status(text) to authenticated;

create or replace function public.push_set_notify(p_shop text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  insert into push_shops (shop_id, notify_on) values (p_shop, coalesce(p_on, false))
    on conflict (shop_id) do update set notify_on = excluded.notify_on;
end $$;
revoke all on function public.push_set_notify(text, boolean) from public, anon;
grant execute on function public.push_set_notify(text, boolean) to authenticated;

create or replace function public.push_test(p_shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fn jsonb; rid bigint;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select value into fn from settings where key = 'push_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then
    return jsonb_build_object('ok', false, 'why', 'no_fn');
  end if;
  if not exists (select 1 from owner_push_subscriptions where shop_id = p_shop) then return jsonb_build_object('ok', false, 'why', 'no_device'); end if;
  rid := net.http_post(url := fn ->> 'url', body := jsonb_build_object('event_type', 'test', 'shop_id', p_shop),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true, 'req', rid, 'notify_on', coalesce((select notify_on from push_shops where shop_id = p_shop), false), 'enabled', public.push_enabled());
end $$;
revoke all on function public.push_test(text) from public, anon;
grant execute on function public.push_test(text) to authenticated;

-- 시험 결과 (관리자 · 사장님 둘 다 같은 요청 번호로 읽음 · 본문에는 보낸 수만 있어요)
create or replace function public.push_test_result(p_req bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if auth.uid() is null then raise exception 'Please log in'; end if;
  select status_code, left(coalesce(content, ''), 200) as body, timed_out, left(coalesce(error_msg, ''), 120) as err
    into r from net._http_response where id = p_req;
  if not found then return jsonb_build_object('done', false); end if;
  return jsonb_build_object('done', true, 'status', r.status_code, 'body', r.body, 'timed_out', coalesce(r.timed_out, false), 'err', r.err);
end $$;
revoke all on function public.push_test_result(bigint) from public, anon;
grant execute on function public.push_test_result(bigint) to authenticated;

create or replace function public.push_recent(p_shop text, p_n int default 8) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(x) from (
    select created_at as at, event_type as type, ok, status, error_msg as note from push_logs
     where shop_id = p_shop and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test') and dedupe_key not like '%:skip'
     order by id desc limit least(coalesce(p_n, 8), 30)) x), '[]'::jsonb);
end $$;
revoke all on function public.push_recent(text, int) from public, anon;
grant execute on function public.push_recent(text, int) to authenticated;

-- ===== 업체가 답하지 않을 때: 15분 다시 알림 · 30분 슬랙 (zalo_unanswered_tick 과 같은 규칙) =====
-- Web Push 로 새 예약 알림이 간 예약만 봐요. 30분 슬랙은 Zalo 와 같은 열쇠(slack30:예약)를 써서 둘 다 켜져 있어도 한 번만 가요.
create or replace function public.push_unanswered_tick() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; fn jsonb; n15 int := 0; n30 int := 0; got bigint; sname text;
begin
  if not public.push_enabled() then return jsonb_build_object('r15', 0, 'r30', 0); end if;
  select value into fn from settings where key = 'push_fn';
  for r in
    select l.booking_id, l.shop_id, min(l.created_at) as notified_at, b.code, b.shop_name
      from push_logs l join bookings b on b.id = l.booking_id
     where l.event_type = 'new' and l.ok and l.created_at > now() - interval '24 hours' and l.created_at <= now() - interval '15 minutes'
       and b.status = 'requested' and b.shop_replied_at is null
     group by l.booking_id, l.shop_id, b.code, b.shop_name
  loop
    if public.booking_is_test(r.booking_id) then continue; end if;
    if not public.zalo_shop_open(r.shop_id, now()) then
      insert into push_logs (booking_id, shop_id, event_type, dedupe_key, error_msg)
        values (r.booking_id, r.shop_id, 'remind15', 'remind15:' || r.booking_id || ':skip', 'skip:closed') on conflict do nothing;
    elsif exists (select 1 from push_logs where booking_id = r.booking_id and event_type = 'remind15') then
      null;                                   -- 이미 다시 알렸거나 영업 전이라 건너뛴 예약
    elsif fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> ''
          and exists (select 1 from push_shops where shop_id = r.shop_id and notify_on)
          and exists (select 1 from owner_push_subscriptions where shop_id = r.shop_id) then
      begin
        perform net.http_post(url := fn ->> 'url',
          body := jsonb_build_object('event_type', 'remind15', 'booking_id', r.booking_id),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-push-notify-secret', fn ->> 'secret'));
        n15 := n15 + 1;
      exception when others then null;
      end;
    end if;
    if r.notified_at <= now() - interval '30 minutes' then
      got := null;
      insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg)
        values (r.booking_id, r.shop_id, 'slack30', 'slack30:' || r.booking_id, 'alert') on conflict do nothing returning id into got;
      if got is not null then
        select coalesce(r.shop_name, s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
        perform public.zalo_alert('⚠️ ' || coalesce(sname, r.shop_id) || ' ' || r.code || ' 30분 미응답');
        n30 := n30 + 1;
      end if;
    end if;
  end loop;
  return jsonb_build_object('r15', n15, 'r30', n30);
end $$;
revoke all on function public.push_unanswered_tick() from public, anon, authenticated;

-- 5분마다 확인 (pg_cron 이 꺼져 있으면 안내만 나오고, 켠 뒤 이 파일을 한 번 더 실행하면 돼요)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-push-unanswered'); exception when others then null; end;
    perform cron.schedule('ud-push-unanswered', '*/5 * * * *', 'select public.push_unanswered_tick()');
    raise notice '✅ 5분마다 도는 작업(ud-push-unanswered)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- ===== 되돌리기 (필요할 때만 주석을 풀어 실행) =====
-- do $$ begin perform cron.unschedule('ud-push-unanswered'); exception when others then null; end $$;
-- drop trigger if exists push_booking_ev on public.booking_events;
-- drop function if exists public.push_booking_ev(), public.push_classify(bigint), public.push_claim_send(text, uuid, bigint, text),
--   public.push_finish_send(bigint, boolean, int, text), public.owner_push_subscribe(text, text, text, text, text, text),
--   public.owner_push_unsubscribe(text, text), public.owner_push_status(text, text), public.owner_push_test(text),
--   public.push_status(text), public.push_set_notify(text, boolean), public.push_test(text), public.push_test_result(bigint),
--   public.push_recent(text, int), public.push_unanswered_tick(), public.push_enabled(), public.push_cfg_num(text, int);
-- drop table if exists public.push_logs, public.push_shops, public.owner_push_subscriptions;
-- delete from settings where key in ('push_cfg', 'push_fn');

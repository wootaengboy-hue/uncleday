-- universe132: 업체 Zalo 예약 알림 (1단계 · DB) -- 12/24
-- 구조만 있어요. 업체 연락처 · 토큰 · 비밀값 · 연결 번호는 이 파일에 없어요.
-- 모든 새 표는 관리자(is_admin)만 읽어요. 손님 · 현장 영업 · 업체는 못 읽어요. 쓰기는 아래 함수로만 해요.
-- 기본은 전부 꺼짐: settings.zalo_cfg.enabled = false, 업체별 notify_on = false.
-- 새 표만 만들어서 따로 백업할 데이터는 없어요(기존 표는 안 바꿈). 되돌리기 SQL은 파일 끝.
--
-- 실행 뒤에 대표님이 대화로 받은 SQL 로 함수 주소 · 비밀값 · 봇 링크를 settings 에 넣어요 (저장소에는 없음):
--   settings.zalo_fn   = {"url": "<zalo-notify 함수 주소>", "secret": "<ZALO_NOTIFY_SECRET 과 같은 글자>"}
--   settings.zalo_bots = {"1": {"link": "https://zalo.me/..."}, "2": {...}, "3": {...}}

-- ===== 표 =====
create table if not exists public.shop_zalo (
  id            bigserial primary key,
  shop_id       text not null references public.shops(id) on update cascade on delete cascade,
  bot_slot      int  not null check (bot_slot between 1 and 3),
  chat_id       text not null,
  linked_at     timestamptz not null default now(),
  notify_on     boolean not null default false,   -- 업체별 알림 켜기 (기본 꺼짐)
  active        boolean not null default true,    -- 연속 실패 3번이면 꺼져요
  fail_count    int not null default 0,
  last_error_at timestamptz,
  unique (shop_id, chat_id)
);
create index if not exists shop_zalo_chat on public.shop_zalo (bot_slot, chat_id);

create table if not exists public.zalo_link_codes (
  id         bigserial primary key,
  code_hash  text not null unique,                 -- 코드 자체는 저장 안 하고 해시만
  shop_id    text not null references public.shops(id) on update cascade on delete cascade,
  bot_slot   int  not null check (bot_slot between 1 and 3),
  expires_at timestamptz not null,
  used_at    timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.zalo_notify_logs (
  id         bigserial primary key,
  booking_id uuid,
  shop_id    text,
  bot_slot   int,
  event_type text not null,        -- new · time · confirmed · cancelled · remind15 · slack30 · test · reply · quota80 · quota100
  dedupe_key text not null unique, -- 같은 일을 두 번 보내지 않는 열쇠 (본문 · 링크 · 토큰은 저장 안 함)
  ok         boolean not null default false,
  error_msg  text,                 -- 'pending' · 'skip:이유' · 오류 번호 같은 짧은 글
  created_at timestamptz not null default now()
);
create index if not exists zalo_logs_month on public.zalo_notify_logs (bot_slot, created_at) where ok;
create index if not exists zalo_logs_booking on public.zalo_notify_logs (booking_id);

create table if not exists public.zalo_seen_msgs (          -- 웹훅 같은 메시지 두 번 처리 방지
  bot_slot int not null, message_id text not null, at timestamptz not null default now(),
  primary key (bot_slot, message_id)
);
create table if not exists public.zalo_bad_tries (          -- 틀린 코드 시도 (1시간에 10번 넘으면 1시간 무시)
  id bigserial primary key, bot_slot int not null, chat_id text not null, at timestamptz not null default now()
);
create index if not exists zalo_bad_tries_chat on public.zalo_bad_tries (bot_slot, chat_id, at);

alter table public.shop_zalo        enable row level security;
alter table public.zalo_link_codes  enable row level security;
alter table public.zalo_notify_logs enable row level security;
alter table public.zalo_seen_msgs   enable row level security;
alter table public.zalo_bad_tries   enable row level security;
revoke all on public.shop_zalo, public.zalo_link_codes, public.zalo_notify_logs, public.zalo_seen_msgs, public.zalo_bad_tries from anon, authenticated;
revoke all on sequence public.shop_zalo_id_seq, public.zalo_link_codes_id_seq, public.zalo_notify_logs_id_seq, public.zalo_bad_tries_id_seq from anon, authenticated;
grant select on public.shop_zalo, public.zalo_notify_logs to authenticated;
drop policy if exists zalo_admin_read on public.shop_zalo;
create policy zalo_admin_read on public.shop_zalo for select to authenticated using (public.is_admin());
drop policy if exists zalo_admin_read on public.zalo_notify_logs;
create policy zalo_admin_read on public.zalo_notify_logs for select to authenticated using (public.is_admin());

insert into public.settings (key, value) values
  ('zalo_cfg', '{"enabled": false, "monthly_limit": 3000, "warn_pct": 80, "bot_user_limit": 50}'::jsonb)
on conflict (key) do nothing;

-- ===== 도우미 =====
create or replace function public.zalo_alert(msg text) returns void
language plpgsql security definer set search_path = public as $$
begin
  begin perform public.slack_send('reminder', msg); exception when others then null; end;
end $$;
revoke all on function public.zalo_alert(text) from public, anon, authenticated;

create or replace function public.zalo_cfg_num(k text, d int) returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value ->> k, '')::int from settings where key = 'zalo_cfg'), d)
$$;
revoke all on function public.zalo_cfg_num(text, int) from public, anon, authenticated;

create or replace function public.zalo_enabled() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (value ->> 'enabled')::boolean from settings where key = 'zalo_cfg'), false)
$$;
revoke all on function public.zalo_enabled() from public, anon, authenticated;

-- 이번 달(베트남 시간) 봇별로 실제 보낸 수 (알림 · 시험 · 답장 모두 한도에 들어가요)
create or replace function public.zalo_month_count(slot int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from zalo_notify_logs
   where ok and bot_slot = slot
     and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'reply')
     and created_at >= date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
$$;
revoke all on function public.zalo_month_count(int) from public, anon, authenticated;

-- 영업 중인지 (영업시간 자료가 없거나 읽을 수 없으면 true)
create or replace function public.zalo_shop_open(sid text, at_ts timestamptz) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare d jsonb; o text; c text; lt timestamp; t time; ot time; ct time; wd int;
begin
  select data into d from shops where id = sid;
  if d is null then return true; end if;
  o := d ->> 'open'; c := d ->> 'close';
  if o !~ '^\d{1,2}:\d\d$' or c !~ '^\d{1,2}:\d\d$' then return true; end if;
  lt := at_ts at time zone 'Asia/Ho_Chi_Minh';
  t := lt::time; ot := o::time; ct := c::time; wd := extract(dow from lt)::int;
  if jsonb_typeof(d -> 'closed') = 'array' and (d -> 'closed') @> to_jsonb(wd) then return false; end if;
  if ot = ct then return true; end if;
  if ot < ct then return t >= ot and t < ct; end if;
  return t >= ot or t < ct;                           -- 밤을 넘기는 영업
exception when others then return true;
end $$;
revoke all on function public.zalo_shop_open(text, timestamptz) from public, anon, authenticated;

-- ===== 예약 이벤트 → 알림 종류 =====
-- new = 새 예약 접수 · confirmed = 확정 · time = 시간(날짜 · 시간 · 인원 · 메뉴) 변경 · cancelled = 취소(이미 알린 예약만)
-- 손님 취소 요청(cancel_requested)은 아직 취소가 아니라서 알리지 않고, 관리자가 취소를 확정하면 cancelled 로 알려요.
create or replace function public.zalo_classify(eid bigint) returns text
language plpgsql stable security definer set search_path = public as $$
declare e booking_events; b bookings; ns text; os text; known boolean;
begin
  select * into e from booking_events where id = eid;
  if e.id is null then return null; end if;
  select * into b from bookings where id = e.booking_id;
  if b.id is null then return null; end if;
  select exists (select 1 from zalo_notify_logs where booking_id = b.id and ok and event_type in ('new', 'confirmed', 'time')) into known;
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
revoke all on function public.zalo_classify(bigint) from public, anon, authenticated;

-- ===== 예약 이벤트가 생기면 zalo-notify 를 불러요 (실패해도 예약 저장은 절대 막지 않음) =====
create or replace function public.zalo_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare fn jsonb; t text; sid text;
begin
  begin
    if new.action not in ('created', 'status', 'edit') then return new; end if;
    if not public.zalo_enabled() then return new; end if;
    select value into fn from settings where key = 'zalo_fn';
    if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then return new; end if;
    t := public.zalo_classify(new.id);
    if t is null then return new; end if;
    select shop_id into sid from bookings where id = new.booking_id;
    if sid is null or not exists (select 1 from shop_zalo where shop_id = sid and notify_on and active) then return new; end if;
    perform net.http_post(url := fn ->> 'url',
      body := jsonb_build_object('event_id', new.id, 'booking_id', new.booking_id, 'event_type', t),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.zalo_booking_ev() from public, anon, authenticated;
drop trigger if exists zalo_booking_ev on public.booking_events;
create trigger zalo_booking_ev after insert on public.booking_events for each row execute function public.zalo_booking_ev();

-- ===== zalo-notify 가 부르는 함수 (service_role 만) =====
-- 보낼 수신자를 정하고 · 건너뛸 이유를 기록하고 · 같은 일 중복을 막고 · 한도(80% 알림 · 100% 중지)를 확인해요.
create or replace function public.zalo_claim_send(p_type text, p_booking uuid, p_event bigint, p_shop text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  b bookings; sid text; rec record; recips jsonb := '[]'::jsonb; lid bigint; k text; cnt int; lim int; warn int;
  ym text := to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYYMM'); got bigint; sname text;
begin
  lim := public.zalo_cfg_num('monthly_limit', 3000); warn := public.zalo_cfg_num('warn_pct', 80);
  if p_type = 'test' then
    sid := p_shop;
  else
    if not public.zalo_enabled() then return jsonb_build_object('skip', 'disabled'); end if;
    select * into b from bookings where id = p_booking;
    if b.id is null then return jsonb_build_object('skip', 'no_booking'); end if;
    sid := b.shop_id;
    k := coalesce(p_booking::text, '') || ':' || p_type || ':' || coalesce(p_event::text, '');
    if sid is null then return jsonb_build_object('skip', 'no_shop'); end if;
    if public.booking_is_test(b.id) then
      insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values (b.id, sid, p_type, k || ':skip', 'skip:test_booking') on conflict do nothing;
      return jsonb_build_object('skip', 'test_booking');
    end if;
    if b.customer_id is not null and exists (select 1 from customers where id = b.customer_id and is_test) then
      insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg) values (b.id, sid, p_type, k || ':skip', 'skip:test_customer') on conflict do nothing;
      return jsonb_build_object('skip', 'test_customer');
    end if;
  end if;
  for rec in select * from shop_zalo where shop_id = sid and active and (p_type = 'test' or notify_on) order by id loop
    if p_type = 'test' then k := 'test:' || gen_random_uuid()::text;
    else k := coalesce(p_booking::text, '') || ':' || p_type || ':' || coalesce(p_event::text, '') || ':' || rec.id; end if;
    cnt := public.zalo_month_count(rec.bot_slot);
    if cnt >= lim then
      insert into zalo_notify_logs (booking_id, shop_id, bot_slot, event_type, dedupe_key, error_msg)
        values (p_booking, sid, rec.bot_slot, p_type, k || ':skip', 'skip:quota_full') on conflict do nothing;
      got := null;
      insert into zalo_notify_logs (bot_slot, event_type, dedupe_key, error_msg) values (rec.bot_slot, 'quota100', 'quota100:' || rec.bot_slot || ':' || ym, 'alert')
        on conflict do nothing returning id into got;
      if got is not null then
        perform public.zalo_alert('🚫 Zalo 봇 ' || rec.bot_slot || ' 이번 달 한도(' || lim || '통)에 닿아 Zalo 알림을 멈췄어요. 업체 알림은 예약관리의 [업체에 알리기]로 직접 보내 주세요.');
      end if;
      continue;
    end if;
    lid := null;
    insert into zalo_notify_logs (booking_id, shop_id, bot_slot, event_type, dedupe_key, error_msg)
      values (p_booking, sid, rec.bot_slot, p_type, k, 'pending') on conflict (dedupe_key) do nothing returning id into lid;
    if lid is null then continue; end if;   -- 같은 알림이 이미 있어요
    if cnt + 1 >= ceil(lim * warn / 100.0) then
      got := null;
      insert into zalo_notify_logs (bot_slot, event_type, dedupe_key, error_msg) values (rec.bot_slot, 'quota80', 'quota80:' || rec.bot_slot || ':' || ym, 'alert')
        on conflict do nothing returning id into got;
      if got is not null then
        perform public.zalo_alert('⚠️ Zalo 봇 ' || rec.bot_slot || ' 이번 달 ' || (cnt + 1) || '/' || lim || '통(' || warn || '%)을 썼어요.');
      end if;
    end if;
    recips := recips || jsonb_build_array(jsonb_build_object('log_id', lid, 'chat_id', rec.chat_id, 'slot', rec.bot_slot));
  end loop;
  if jsonb_array_length(recips) = 0 then return jsonb_build_object('skip', 'no_recipient'); end if;
  if p_type = 'test' then return jsonb_build_object('recipients', recips); end if;
  select coalesce(b.shop_name, s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = sid;
  return jsonb_build_object('recipients', recips, 'booking', jsonb_build_object(
    'code', b.code, 'status', b.status, 'shop_name', sname, 'shop_token', b.shop_token, 'visit_date', b.visit_date,
    'visit_time', b.visit_time, 'people', b.people, 'customer_name', b.customer_name, 'menu_name', b.menu_name,
    'menu_min', b.menu_min, 'items', b.items,
    'shop_menu', (select s2.data -> 'menu' from shops s2 where s2.id = sid)));
end $$;
revoke all on function public.zalo_claim_send(text, uuid, bigint, text) from public, anon, authenticated;
grant execute on function public.zalo_claim_send(text, uuid, bigint, text) to service_role;

-- 보낸 결과 기록. 연속 3번 실패하면 그 업체 연결을 끄고 슬랙에 한 번 알려요.
create or replace function public.zalo_finish_send(p_log bigint, p_ok boolean, p_err text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare l zalo_notify_logs; z shop_zalo; sname text;
begin
  select * into l from zalo_notify_logs where id = p_log;
  if l.id is null then return; end if;
  update zalo_notify_logs set ok = coalesce(p_ok, false), error_msg = case when p_ok then null else left(coalesce(p_err, 'error'), 200) end where id = p_log;
  if l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test') or l.shop_id is null then return; end if;
  if p_ok then
    update shop_zalo set fail_count = 0 where shop_id = l.shop_id and bot_slot = l.bot_slot and fail_count > 0;
  else
    update shop_zalo set fail_count = fail_count + 1, last_error_at = now()
     where shop_id = l.shop_id and bot_slot = l.bot_slot and active;
    for z in select * from shop_zalo where shop_id = l.shop_id and bot_slot = l.bot_slot and active and fail_count >= 3 loop
      update shop_zalo set active = false where id = z.id;
      select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = l.shop_id;
      perform public.zalo_alert('⚠️ ' || coalesce(sname, l.shop_id) || ' Zalo 알림이 3번 연속 실패해서 껐어요. 관리자 → 업체 → Zalo 알림에서 다시 연결해 주세요.');
    end loop;
  end if;
end $$;
revoke all on function public.zalo_finish_send(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.zalo_finish_send(bigint, boolean, text) to service_role;

-- 봇이 보낸 답장도 한도에 들어가요
create or replace function public.zalo_log_reply(p_slot int, p_ok boolean) returns void
language sql security definer set search_path = public as $$
  insert into zalo_notify_logs (bot_slot, event_type, dedupe_key, ok, error_msg)
  values (p_slot, 'reply', 'reply:' || gen_random_uuid()::text, coalesce(p_ok, false), null)
$$;
revoke all on function public.zalo_log_reply(int, boolean) from public, anon, authenticated;
grant execute on function public.zalo_log_reply(int, boolean) to service_role;

-- ===== zalo-webhook 이 부르는 함수 (service_role 만) =====
-- 반환: {r:'linked', shop:이름} · {r:'bad'} 틀린 코드 · {r:'blocked'} 시도 많음 · {r:'dup'} 이미 처리 · {r:'none'} 코드 모양 아님
create or replace function public.zalo_link_by_code(p_slot int, p_chat text, p_text text, p_msg text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare code text; h text; lc zalo_link_codes; sname text; tries int;
begin
  if p_msg is not null and p_msg <> '' then
    insert into zalo_seen_msgs (bot_slot, message_id) values (p_slot, p_msg) on conflict do nothing;
    if not found then return jsonb_build_object('r', 'dup'); end if;
  end if;
  delete from zalo_seen_msgs where at < now() - interval '2 days';
  delete from zalo_bad_tries where at < now() - interval '1 day';
  code := upper(substring(coalesce(p_text, '') from '(?i)\mUD-[A-Za-z0-9]{6,8}\M'));
  if code is null or code = '' then return jsonb_build_object('r', 'none'); end if;
  select count(*) into tries from zalo_bad_tries where bot_slot = p_slot and chat_id = p_chat and at > now() - interval '1 hour';
  if tries > 10 then return jsonb_build_object('r', 'blocked'); end if;
  h := encode(sha256(convert_to(code, 'UTF8')), 'hex');
  select * into lc from zalo_link_codes where code_hash = h and bot_slot = p_slot and used_at is null and expires_at > now() for update;
  if lc.id is null then
    insert into zalo_bad_tries (bot_slot, chat_id) values (p_slot, p_chat);
    return jsonb_build_object('r', 'bad');
  end if;
  update zalo_link_codes set used_at = now() where id = lc.id;
  insert into shop_zalo (shop_id, bot_slot, chat_id) values (lc.shop_id, p_slot, p_chat)
    on conflict (shop_id, chat_id) do update set bot_slot = excluded.bot_slot, active = true, fail_count = 0, linked_at = now();
  select coalesce(s.data -> 'name' ->> 'vi', s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = lc.shop_id;
  return jsonb_build_object('r', 'linked', 'shop', sname);
end $$;
revoke all on function public.zalo_link_by_code(int, text, text, text) from public, anon, authenticated;
grant execute on function public.zalo_link_by_code(int, text, text, text) to service_role;

create or replace function public.zalo_unlink_chat(p_slot int, p_chat text) returns int
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  delete from shop_zalo where bot_slot = p_slot and chat_id = p_chat;
  get diagnostics n = row_count;
  return n;
end $$;
revoke all on function public.zalo_unlink_chat(int, text) from public, anon, authenticated;
grant execute on function public.zalo_unlink_chat(int, text) to service_role;

-- ===== 관리자 화면용 함수 (관리자 full 만) =====
create or replace function public.zalo_status(p_shop text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare bots jsonb := '[]'::jsonb; s int; lim int; ul int; links jsonb; mine jsonb := '[]'::jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  lim := public.zalo_cfg_num('monthly_limit', 3000); ul := public.zalo_cfg_num('bot_user_limit', 50);
  select value into links from settings where key = 'zalo_bots';
  for s in 1..3 loop
    bots := bots || jsonb_build_array(jsonb_build_object(
      'slot', s,
      'users', (select count(distinct chat_id) from shop_zalo where bot_slot = s),
      'month_sent', public.zalo_month_count(s),
      'has_link', coalesce(links -> s::text ->> 'link', '') ~ '^https://zalo\.me/'));
  end loop;
  if p_shop is not null then
    select coalesce(jsonb_agg(jsonb_build_object('bot_slot', bot_slot, 'linked_at', linked_at, 'notify_on', notify_on, 'active', active, 'fail_count', fail_count) order by id), '[]'::jsonb)
      into mine from shop_zalo where shop_id = p_shop;
  end if;
  return jsonb_build_object('enabled', public.zalo_enabled(), 'monthly_limit', lim, 'bot_user_limit', ul, 'bots', bots, 'links', mine);
end $$;
revoke all on function public.zalo_status(text) from public, anon;
grant execute on function public.zalo_status(text) to authenticated;

-- 연결 코드 만들기: 연결이 가장 적은 봇(한도 미만)에 배정. 코드는 이때 한 번만 보여요.
create or replace function public.zalo_make_code(p_shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare slot int; ul int; best int; bestn int := 1000000; n int; plain text; i int; ab text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; hx text; links jsonb; lk text;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if not exists (select 1 from shops where id = p_shop) then raise exception 'no shop'; end if;
  ul := public.zalo_cfg_num('bot_user_limit', 50);
  select value into links from settings where key = 'zalo_bots';
  for slot in 1..3 loop
    -- 봇 링크가 설정된 봇만 (아무 봇도 설정 전이면 3개 모두 후보)
    if links is not null and links <> '{}'::jsonb and coalesce(links -> slot::text ->> 'link', '') = '' then continue; end if;
    select count(distinct chat_id) into n from shop_zalo where bot_slot = slot;
    -- 이 업체가 이미 그 봇에 연결돼 있으면 같은 봇으로 (사람만 더 추가)
    if exists (select 1 from shop_zalo where shop_id = p_shop and bot_slot = slot) then best := slot; bestn := -1; exit; end if;
    if n < ul and n < bestn then best := slot; bestn := n; end if;
  end loop;
  if best is null then raise exception 'full'; end if;
  hx := replace(gen_random_uuid()::text, '-', '');
  plain := 'UD-';
  for i in 0..7 loop
    plain := plain || substr(ab, (('x' || substr(hx, i * 2 + 1, 2))::bit(8)::int % 32) + 1, 1);
  end loop;
  insert into zalo_link_codes (code_hash, shop_id, bot_slot, expires_at)
    values (encode(sha256(convert_to(plain, 'UTF8')), 'hex'), p_shop, best, now() + interval '7 days');
  lk := coalesce(links -> best::text ->> 'link', '');
  if lk !~ '^https://zalo\.me/' then lk := null; end if;
  return jsonb_build_object('code', plain, 'slot', best, 'expires_at', now() + interval '7 days', 'link', lk);
end $$;
revoke all on function public.zalo_make_code(text) from public, anon;
grant execute on function public.zalo_make_code(text) to authenticated;

create or replace function public.zalo_set_notify(p_shop text, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  update shop_zalo set notify_on = coalesce(p_on, false), active = case when p_on then true else active end,
         fail_count = case when p_on then 0 else fail_count end where shop_id = p_shop;
end $$;
revoke all on function public.zalo_set_notify(text, boolean) from public, anon;
grant execute on function public.zalo_set_notify(text, boolean) to authenticated;

create or replace function public.zalo_unlink(p_shop text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  delete from shop_zalo where shop_id = p_shop;
  delete from zalo_link_codes where shop_id = p_shop and used_at is null;
end $$;
revoke all on function public.zalo_unlink(text) from public, anon;
grant execute on function public.zalo_unlink(text) to authenticated;

-- 시험 알림: 연결된 업체에 시험 글 한 통. 한도(이번 달 통수)에 들어가요. notify_on 이 꺼져 있어도 보내요.
create or replace function public.zalo_test(p_shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fn jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select value into fn from settings where key = 'zalo_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then
    return jsonb_build_object('ok', false, 'why', 'no_fn');
  end if;
  if not exists (select 1 from shop_zalo where shop_id = p_shop and active) then
    return jsonb_build_object('ok', false, 'why', 'not_linked');
  end if;
  perform net.http_post(url := fn ->> 'url',
    body := jsonb_build_object('event_type', 'test', 'shop_id', p_shop),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.zalo_test(text) from public, anon;
grant execute on function public.zalo_test(text) to authenticated;

-- 최근 보낸 기록 (본문 · 링크 없음)
create or replace function public.zalo_recent(p_shop text, p_n int default 10) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  return coalesce((select jsonb_agg(x) from (
    select created_at as at, event_type as type, ok, error_msg as note from zalo_notify_logs
     where shop_id = p_shop and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test') and dedupe_key not like '%:skip'
     order by id desc limit least(coalesce(p_n, 10), 30)) x), '[]'::jsonb);
end $$;
revoke all on function public.zalo_recent(text, int) from public, anon;
grant execute on function public.zalo_recent(text, int) to authenticated;

-- ===== 업체가 답하지 않을 때 (4단계) =====
-- 업체에 새 예약 알림을 보낸 지 15분 뒤에도 업체가 아직 답하지 않았으면 Zalo 로 한 번 더(영업 중일 때만),
-- 30분 뒤에는 슬랙으로 한 번 알려요(업체 이름 · 예약번호만). 예약마다 각각 한 번. 🧪 테스트 예약은 제외.
-- '업체가 답했다' = 예약 상태가 requested 를 벗어났거나 shop_replied_at 이 있는 경우 (partner.html 의 shop_reply 가 바꾸는 값).
create or replace function public.zalo_unanswered_tick() returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record; fn jsonb; n15 int := 0; n30 int := 0; got bigint; sname text; opened boolean;
begin
  if not public.zalo_enabled() then return jsonb_build_object('r15', 0, 'r30', 0); end if;
  select value into fn from settings where key = 'zalo_fn';
  for r in
    select l.booking_id, l.shop_id, min(l.created_at) as notified_at, b.code, b.shop_name
      from zalo_notify_logs l join bookings b on b.id = l.booking_id
     where l.event_type = 'new' and l.ok and l.created_at > now() - interval '24 hours' and l.created_at <= now() - interval '15 minutes'
       and b.status = 'requested' and b.shop_replied_at is null
     group by l.booking_id, l.shop_id, b.code, b.shop_name
  loop
    if public.booking_is_test(r.booking_id) then continue; end if;
    -- 15분: Zalo 다시 알림
    got := null;
    opened := public.zalo_shop_open(r.shop_id, now());
    if not opened then
      insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg)
        values (r.booking_id, r.shop_id, 'remind15', 'remind15:' || r.booking_id || ':skip', 'skip:closed') on conflict do nothing;
    elsif exists (select 1 from zalo_notify_logs where dedupe_key like 'remind15:' || r.booking_id || '%') then
      null;
    elsif fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> ''
          and exists (select 1 from shop_zalo where shop_id = r.shop_id and notify_on and active) then
      begin
        perform net.http_post(url := fn ->> 'url',
          body := jsonb_build_object('event_type', 'remind15', 'booking_id', r.booking_id),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
        n15 := n15 + 1;
      exception when others then null;
      end;
    end if;
    -- 30분: 슬랙
    if r.notified_at <= now() - interval '30 minutes' then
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
revoke all on function public.zalo_unanswered_tick() from public, anon, authenticated;

-- 5분마다 확인 (pg_cron 이 꺼져 있으면 안내만 나오고, 켠 뒤 이 파일을 한 번 더 실행하면 돼요)
do $$
begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-zalo-unanswered'); exception when others then null; end;
    perform cron.schedule('ud-zalo-unanswered', '*/5 * * * *', 'select public.zalo_unanswered_tick()');
    raise notice '✅ 5분마다 도는 작업(ud-zalo-unanswered)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- ===== 되돌리기 (필요할 때만 주석을 풀어 실행) =====
-- drop trigger if exists zalo_booking_ev on public.booking_events;
-- select cron.unschedule('ud-zalo-unanswered');
-- drop function if exists public.zalo_unanswered_tick(), public.zalo_recent(text,int), public.zalo_test(text), public.zalo_unlink(text),
--   public.zalo_set_notify(text,boolean), public.zalo_make_code(text), public.zalo_status(text), public.zalo_unlink_chat(int,text),
--   public.zalo_link_by_code(int,text,text,text), public.zalo_log_reply(int,boolean), public.zalo_finish_send(bigint,boolean,text),
--   public.zalo_claim_send(text,uuid,bigint,text), public.zalo_booking_ev(), public.zalo_classify(bigint), public.zalo_shop_open(text,timestamptz),
--   public.zalo_month_count(int), public.zalo_enabled(), public.zalo_cfg_num(text,int), public.zalo_alert(text);
-- drop table if exists public.zalo_bad_tries, public.zalo_seen_msgs, public.zalo_notify_logs, public.zalo_link_codes, public.shop_zalo;
-- delete from public.settings where key in ('zalo_cfg', 'zalo_fn', 'zalo_bots');

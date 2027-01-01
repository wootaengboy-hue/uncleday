-- universe203: AI 오류 기록 · 한도 알림 · 번역 이어서 하기 · 번역 실행 잠금 (연락처 · 개인정보 없음 · 두 번 실행해도 안전)
-- 1) ai_fail: 실패 호출 기록 (관리자만 읽어요) · Anthropic 원문 메시지는 저장하지 않아요 (쉬운 한국어 한 줄만)
-- 2) ai_fail 에 한 줄이 생길 때 api_limit · api_key 는 같은 종류를 6시간에 한 번만 슬랙 'ai_error' 로 알려요 (웹후크 주소는 관리자 → 계정 → 슬랙 알림에서 넣어요)
-- 3) i18n_tr.item_hash + i18n_tr_merge(): 번역을 조각마다 저장해 이어서 할 수 있어요 (tr 는 덮어쓰지 않고 합쳐요 · src_hash 는 다 끝났을 때만 적어요)
-- 4) ai_lock: 다국어 번역 · 업체 한꺼번에 가져오기의 '실행 중' 표시 (탭 두 개 · 새로고침 뒤 중복 실행 막기 · 3분 동안 신호가 없으면 자동으로 풀려요)
-- 백업이 필요한 변경은 없어요 (새 표 · 새 열 · 새 함수만). 되돌리기: 파일 끝 주석

-- ---------- 1) 실패 기록 ----------
create table if not exists public.ai_fail (
  id            bigserial primary key,
  at            timestamptz not null default now(),
  fn            text not null,
  code          text not null check (code in ('api_limit', 'api_key', 'rate', 'busy', 'other')),
  msg           text,
  calls         integer not null default 1,
  input_tokens  integer,
  output_tokens integer
);
create index if not exists ai_fail_at on public.ai_fail (at desc);
alter table public.ai_fail enable row level security;
drop policy if exists ai_fail_admin on public.ai_fail;
create policy ai_fail_admin on public.ai_fail for select to authenticated using (public.is_admin());

create table if not exists public.ai_fail_alert (code text primary key, last_at timestamptz not null);
alter table public.ai_fail_alert enable row level security;   -- 정책 없음 = 서버 함수만

-- Edge Function(서비스 권한)만 부르는 기록 함수 — 종류와 함수 이름을 다시 확인하고 메시지는 짧게 자름
create or replace function public.ai_fail_log(p_fn text, p_code text, p_msg text, p_calls integer default 1, p_in integer default null, p_out integer default null) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_fn not in ('chat-tr', 'i18n-tr', 'blog-ai', 'shop-extract') or p_code not in ('api_limit', 'api_key', 'rate', 'busy', 'other') then return; end if;
  insert into ai_fail (fn, code, msg, calls, input_tokens, output_tokens)
  values (p_fn, p_code, left(coalesce(p_msg, ''), 200), greatest(1, least(coalesce(p_calls, 1), 1000)), p_in, p_out);
end $$;

-- 같은 종류(api_limit · api_key)는 6시간에 한 번만 — 동시에 여러 줄이 들어와도 한 번만 보내도록 한 문장으로 확인
create or replace function public.ai_fail_alert_trg() returns trigger
language plpgsql security definer set search_path = public as $$
declare n integer; nm text;
begin
  if new.code not in ('api_limit', 'api_key') then return new; end if;
  with up as (
    insert into ai_fail_alert (code, last_at) values (new.code, now())
    on conflict (code) do update set last_at = now() where ai_fail_alert.last_at < now() - interval '6 hours'
    returning 1)
  select count(*) into n from up;
  if n > 0 then
    nm := case new.fn when 'chat-tr' then '채팅 번역' when 'i18n-tr' then '다국어 번역' when 'blog-ai' then '블로그 초안' when 'shop-extract' then '업체 정보 가져오기' else new.fn end;
    perform slack_send('ai_error', '⚠️ AI 호출이 멈췄어요 · ' || nm || E'\n' || case new.code when 'api_limit' then 'AI 사용 한도 또는 잔액을 확인해 주세요.' else 'AI 키 설정을 확인해 주세요.' end
      || E'\n<https://www.uncleday.com/admin.html|관리자에서 보기>');
  end if;
  return new;
end $$;
drop trigger if exists ai_fail_alert_t on public.ai_fail;
create trigger ai_fail_alert_t after insert on public.ai_fail for each row execute function public.ai_fail_alert_trg();

-- 슬랙 알림 종류 'ai_error' 추가 (지금 기본값에 덧붙임)
update public.slack_cfg set events = array_append(events, 'ai_error') where id = 1 and not ('ai_error' = any(events));
do $$ declare ex text;
begin
  select pg_get_expr(d.adbin, d.adrelid) into ex from pg_attrdef d join pg_attribute a on a.attrelid = d.adrelid and a.attnum = d.adnum
   where d.adrelid = 'public.slack_cfg'::regclass and a.attname = 'events';
  if ex is not null and ex not like '%ai_error%' and ex like '%]' then
    execute 'alter table public.slack_cfg alter column events set default ' || substr(ex, 1, length(ex) - 1) || ', ''ai_error''::text]';
  end if;
end $$;

-- ---------- 3) 번역 이어서 하기 ----------
alter table public.i18n_tr add column if not exists item_hash jsonb;   -- { 항목 경로: 원문 해시 } · 없으면 예전 방식(통째로)

create or replace function public.i18n_tr_merge(p_key text, p_lang text, p_tr jsonb, p_ih jsonb, p_hash text, p_model text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 쓸 수 있어요'; end if;
  insert into i18n_tr as t (key, lang, tr, item_hash, src_hash, model, updated_at)
  values (p_key, p_lang, coalesce(p_tr, '{}'::jsonb), coalesce(p_ih, '{}'::jsonb), p_hash, p_model, now())
  on conflict (key, lang) do update set
    tr = t.tr || coalesce(p_tr, '{}'::jsonb),
    item_hash = coalesce(t.item_hash, '{}'::jsonb) || coalesce(p_ih, '{}'::jsonb),
    src_hash = coalesce(p_hash, t.src_hash),        -- 다 끝났을 때만 새 해시 · 중간 저장은 예전 값 유지
    model = coalesce(p_model, t.model), updated_at = now();
end $$;
revoke all on function public.i18n_tr_merge(text, text, jsonb, jsonb, text, text) from public, anon;
grant execute on function public.i18n_tr_merge(text, text, jsonb, jsonb, text, text) to authenticated;

-- ---------- 4) 실행 잠금 ----------
create table if not exists public.ai_lock (name text primary key, holder text not null, started_at timestamptz not null default now(), beat_at timestamptz not null default now());
alter table public.ai_lock enable row level security;   -- 정책 없음 = 아래 함수로만

create or replace function public.ai_lock_take(p_name text, p_holder text, p_ttl integer default 180) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not is_admin() then raise exception '관리자만 쓸 수 있어요'; end if;
  with up as (
    insert into ai_lock as l (name, holder) values (left(p_name, 40), left(p_holder, 80))
    on conflict (name) do update set holder = excluded.holder, started_at = now(), beat_at = now()
      where l.holder = excluded.holder or l.beat_at < now() - make_interval(secs => greatest(30, least(coalesce(p_ttl, 180), 900)))
    returning 1)
  select count(*) into n from up;
  return n > 0;
end $$;
create or replace function public.ai_lock_beat(p_name text, p_holder text) returns boolean
language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not is_admin() then raise exception '관리자만 쓸 수 있어요'; end if;
  update ai_lock set beat_at = now() where name = left(p_name, 40) and holder = left(p_holder, 80);
  get diagnostics n = row_count; return n > 0;
end $$;
create or replace function public.ai_lock_release(p_name text, p_holder text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 쓸 수 있어요'; end if;
  delete from ai_lock where name = left(p_name, 40) and holder = left(p_holder, 80);
end $$;
revoke all on function public.ai_lock_take(text, text, integer), public.ai_lock_beat(text, text), public.ai_lock_release(text, text) from public, anon;
grant execute on function public.ai_lock_take(text, text, integer), public.ai_lock_beat(text, text), public.ai_lock_release(text, text) to authenticated;

-- 기록 · 알림 함수는 브라우저에서 못 부르게 (Edge Function 의 서비스 권한만)
revoke all on function public.ai_fail_log(text, text, text, integer, integer, integer) from public, anon, authenticated;
revoke all on function public.ai_fail_alert_trg() from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    execute 'grant execute on function public.ai_fail_log(text, text, text, integer, integer, integer) to service_role';
  end if;
end $$;

-- 되돌리기 (필요할 때만 주석을 풀어 실행):
--   drop trigger if exists ai_fail_alert_t on public.ai_fail;
--   drop function if exists public.ai_fail_alert_trg(); drop function if exists public.ai_fail_log(text, text, text, integer, integer, integer);
--   drop table if exists public.ai_fail, public.ai_fail_alert, public.ai_lock;
--   drop function if exists public.i18n_tr_merge(text, text, jsonb, jsonb, text, text);
--   drop function if exists public.ai_lock_take(text, text, integer), public.ai_lock_beat(text, text), public.ai_lock_release(text, text);
--   alter table public.i18n_tr drop column if exists item_hash;
--   update public.slack_cfg set events = array_remove(events, 'ai_error') where id = 1;

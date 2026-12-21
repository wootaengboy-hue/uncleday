-- ===============================================================
-- universe119: 📧 채팅 '답변 안내 이메일' (2026-12-21)
--  · 손님이 채팅에서 이메일을 남기면, 관리자 답변을 손님이 3분 안에 안 읽었을 때 메일로도 알려요 (한 대화의 여러 답변은 한 통으로)
--  · 이메일은 chat_threads 에 넣지 않아요 (chat_find 가 손님에게 행 전체를 돌려줘서) → 새 표 chat_emails (관리자 · 직원만 읽기 · 업체에는 안 보임)
--  · 손님이 쓰는 입구는 chat_set_email · chat_email_state · chat_resume · chat_unsub (모두 security definer · 표를 직접 못 읽음)
--  · 메일 링크는 '일회성 열쇠'(chat_mail_links · 해시만 저장 · 7일) 라서 대화 열쇠(chat_threads.token)가 메일 주소 줄에 안 들어가요
--  · 한도: 한 대화 24시간 5통 · 같은 이메일 1시간 3통 · 손님이 방금(2분 안) 채팅을 봤으면 안 보냄 · 손님이 쓴 글은 메일로 안 보냄
--  · 발송: pg_cron 'ud-chatmail' 1분마다 chat_mail_tick() → Edge Function chat-mail (pg_net) → Resend
--    chat_mail_cfg(주소 · 공유 비밀번호)가 비어 있으면 아무것도 보내지 않고 대기해요 (표시도 안 해서 나중에 보내져요)
--  · 이 SQL 에는 이메일 · 키 같은 값이 없어요 (구조만) · 백업: 새 표만 만들어서 되돌리기가 DROP 이에요
-- ===============================================================
create table if not exists public.chat_emails (
  thread_id        uuid primary key references public.chat_threads(id) on delete cascade,
  email            text not null check (length(email) <= 254 and email ~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'),
  lang             text not null default 'ko',
  consent_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now(),
  changes          int not null default 0,
  last_mail_msg_id bigint not null default 0,       -- 여기까지의 관리자 답변은 이미 메일로 알렸거나(또는 이메일을 남기기 전 것)
  last_sent_at     timestamptz,
  sent_count       int not null default 0
);
create table if not exists public.chat_mail_log (
  id        bigserial primary key,
  thread_id uuid not null references public.chat_threads(id) on delete cascade,
  email_h   text not null,                          -- md5(소문자 이메일) · 한도 계산용 (이메일 자체는 안 남김)
  sent_at   timestamptz not null default now(),
  msg_from  bigint, msg_to bigint, n int,
  status    text not null default 'queued'          -- queued(함수에 넘김) · dry(시험) · error
);
create index if not exists chat_mail_log_thread_idx on public.chat_mail_log (thread_id, sent_at desc);
create index if not exists chat_mail_log_email_idx on public.chat_mail_log (email_h, sent_at desc);
create table if not exists public.chat_mail_links (
  hash       text primary key,                      -- sha256(열쇠) · 열쇠 자체는 메일에만 있어요
  thread_id  uuid not null references public.chat_threads(id) on delete cascade,
  kind       text not null check (kind in ('resume', 'unsub')),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create table if not exists public.chat_mail_cfg (
  id     int primary key default 1 check (id = 1),
  url    text,                                      -- https://<프로젝트>.supabase.co/functions/v1/chat-mail
  secret text                                       -- Edge Function 비밀값 CHAT_MAIL_SECRET 과 같은 값 (직접 정한 긴 글자 · 서비스 키 아님)
);
alter table public.chat_emails enable row level security;
alter table public.chat_mail_log enable row level security;
alter table public.chat_mail_links enable row level security;
alter table public.chat_mail_cfg enable row level security;
revoke all on public.chat_emails, public.chat_mail_log, public.chat_mail_links, public.chat_mail_cfg from anon, authenticated;
grant select on public.chat_emails, public.chat_mail_log to authenticated;
drop policy if exists staff_read on public.chat_emails;
create policy staff_read on public.chat_emails for select to authenticated using (public.is_staff());
drop policy if exists staff_read on public.chat_mail_log;
create policy staff_read on public.chat_mail_log for select to authenticated using (public.is_staff());
-- chat_mail_links · chat_mail_cfg 는 정책이 없어요 → 손님 · 직원 모두 직접 못 읽어요 (함수 · 관리자 SQL 편집기만)

-- 손님: 이메일 남기기 (대화 열쇠 확인 · 형식 검사 · 너무 자주 바꾸기 제한)
create or replace function public.chat_set_email(t text default null, bt text default null, em text default null, lg text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; cur chat_emails; isnew boolean := false; nm text;
begin
  th := chat_find(t, bt);
  if th.id is null then raise exception '대화를 찾을 수 없어요'; end if;
  em := lower(btrim(coalesce(em, '')));
  if length(em) > 254 or em !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception '이메일 주소를 확인해 주세요'; end if;
  select * into cur from chat_emails where thread_id = th.id;
  if found then
    if cur.email <> em and cur.updated_at > now() - interval '1 minute' then raise exception '잠시 뒤에 다시 바꿔 주세요'; end if;
    if cur.email <> em and cur.changes >= 10 then raise exception '이메일을 너무 자주 바꿨어요'; end if;
    update chat_emails set email = em, lang = coalesce(nullif(left(lg, 8), ''), lang), updated_at = now(), consent_at = now(),
           changes = changes + (case when cur.email <> em then 1 else 0 end) where thread_id = th.id;
  else
    isnew := true;
    insert into chat_emails (thread_id, email, lang, last_mail_msg_id)
    values (th.id, em, coalesce(nullif(left(lg, 8), ''), th.lang, 'ko'),
            coalesce((select max(id) from chat_messages where thread_id = th.id and sender = 'admin'), 0));   -- 이미 온 답변은 메일로 안 보내요
  end if;
  if isnew then
    nm := coalesce(nullif(th.name, ''), '손님');
    begin perform slack_send('chat', '📧 ' || nm || ' 님이 답변 안내 이메일을 남겼어요 (주소는 관리자 화면에서만 보여요)'); exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.chat_set_email(text, text, text, text) from public;
grant execute on function public.chat_set_email(text, text, text, text) to anon, authenticated;

-- 손님: 이 대화에 이메일이 있는지 (주소는 안 돌려줘요)
create or replace function public.chat_email_state(t text default null, bt text default null) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare th chat_threads;
begin
  th := chat_find(t, bt);
  if th.id is null then return jsonb_build_object('has', false); end if;
  return jsonb_build_object('has', exists (select 1 from chat_emails where thread_id = th.id));
end $$;
revoke all on function public.chat_email_state(text, text) from public;
grant execute on function public.chat_email_state(text, text) to anon, authenticated;

-- 메일의 [채팅 이어서 하기] 링크: 일회성 열쇠로 대화 열쇠를 돌려줘요 (한 번 쓰면 끝 · 7일)
create or replace function public.chat_resume(k text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l chat_mail_links; th chat_threads; h text;
begin
  if coalesce(k, '') !~ '^[0-9a-f]{64}$' then raise exception '링크가 맞지 않아요'; end if;
  h := encode(sha256(convert_to(k, 'utf8')), 'hex');
  update chat_mail_links set used_at = now() where hash = h and kind = 'resume' and used_at is null and expires_at > now() returning * into l;
  if l.hash is null then raise exception '링크가 만료됐거나 이미 썼어요'; end if;
  select * into th from chat_threads where id = l.thread_id;
  return jsonb_build_object('token', th.token);
end $$;
revoke all on function public.chat_resume(text) from public;
grant execute on function public.chat_resume(text) to anon, authenticated;

-- 메일의 [수신 거부] 링크: 그 대화의 이메일을 지워요
create or replace function public.chat_unsub(k text) returns boolean
language plpgsql security definer set search_path = public as $$
declare l chat_mail_links; h text;
begin
  if coalesce(k, '') !~ '^[0-9a-f]{64}$' then return false; end if;
  h := encode(sha256(convert_to(k, 'utf8')), 'hex');
  select * into l from chat_mail_links where hash = h and kind = 'unsub' and expires_at > now();
  if l.hash is null then return false; end if;
  delete from chat_emails where thread_id = l.thread_id;
  update chat_mail_links set used_at = coalesce(used_at, now()) where hash = h;
  return true;
end $$;
revoke all on function public.chat_unsub(text) from public;
grant execute on function public.chat_unsub(text) to anon, authenticated;

-- 관리자 화면: 이 대화의 이메일 · 발송 기록 (직원만 · 이메일은 관리자 화면에서만 보여요)
create or replace function public.chat_email_admin(thread uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e chat_emails;
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  select * into e from chat_emails where thread_id = thread;
  if not found then return null; end if;
  return jsonb_build_object('email', e.email, 'lang', e.lang, 'consent_at', e.consent_at, 'last_sent_at', e.last_sent_at, 'sent_count', e.sent_count,
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.sent_at, 'n', l.n, 'status', l.status) order by l.sent_at desc)
                       from (select * from chat_mail_log where thread_id = thread order by sent_at desc limit 10) l), '[]'::jsonb));
end $$;
revoke all on function public.chat_email_admin(uuid) from public, anon;
grant execute on function public.chat_email_admin(uuid) to authenticated;

-- 보낼 것 고르기 + 표시 + (send 이면) Edge Function 부르기 · 시험할 때는 chat_mail_run(false) 로 내용만 봐요
create or replace function public.chat_mail_run(send boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare cfg chat_mail_cfg; e record; msgs jsonb; mx bigint; mn bigint; cnt int; rtok text; utok text; payload jsonb := '[]'::jsonb;
begin
  select * into cfg from chat_mail_cfg where id = 1;
  if send and (coalesce(cfg.url, '') = '' or coalesce(cfg.secret, '') = '') then return jsonb_build_object('skipped', 'no_cfg'); end if;   -- 설정 전에는 표시도 안 해요 (나중에 보내져요)
  for e in select ce.*, th.guest_seen_at, th.lang as th_lang from chat_emails ce join chat_threads th on th.id = ce.thread_id
            where exists (select 1 from chat_messages m where m.thread_id = ce.thread_id and m.sender = 'admin' and m.id > ce.last_mail_msg_id)
  loop
    if e.guest_seen_at is not null and e.guest_seen_at > now() - interval '2 minutes' then continue; end if;   -- 지금 채팅창을 보고 있어요
    if (select count(*) from chat_mail_log where thread_id = e.thread_id and sent_at > now() - interval '24 hours') >= 5 then continue; end if;
    if (select count(*) from chat_mail_log where email_h = md5(lower(e.email)) and sent_at > now() - interval '1 hour') >= 3 then continue; end if;
    select jsonb_agg(jsonb_build_object('id', m.id, 'body', m.body, 'tr', m.tr, 'pre', m.orig is not null) order by m.id), max(m.id), min(m.id), count(*)
      into msgs, mx, mn, cnt
      from chat_messages m
     where m.thread_id = e.thread_id and m.sender = 'admin' and m.deleted_at is null and m.id > e.last_mail_msg_id
       and m.created_at < now() - interval '3 minutes' and m.created_at > now() - interval '3 days'
       and m.created_at > coalesce(e.guest_seen_at, 'epoch')                         -- 아직 안 읽은 답변만
       and coalesce(m.author, '') !~ '자동|🤖' and m.body !~ '^📷';                  -- 자동 안내 · 사진만 있는 글은 제외
    if msgs is null then continue; end if;
    rtok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    utok := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
    insert into chat_mail_links (hash, thread_id, kind, expires_at) values
      (encode(sha256(convert_to(rtok, 'utf8')), 'hex'), e.thread_id, 'resume', now() + interval '7 days'),
      (encode(sha256(convert_to(utok, 'utf8')), 'hex'), e.thread_id, 'unsub', now() + interval '180 days');
    update chat_emails set last_mail_msg_id = mx, last_sent_at = now(), sent_count = sent_count + 1 where thread_id = e.thread_id;
    insert into chat_mail_log (thread_id, email_h, msg_from, msg_to, n, status) values (e.thread_id, md5(lower(e.email)), mn, mx, cnt, case when send then 'queued' else 'dry' end);
    payload := payload || jsonb_build_object('to', e.email, 'lang', coalesce(e.lang, e.th_lang, 'ko'), 'msgs', msgs, 'resume', rtok, 'unsub', utok);
  end loop;
  if jsonb_array_length(payload) = 0 then return jsonb_build_object('n', 0); end if;
  if not send then return jsonb_build_object('n', jsonb_array_length(payload), 'payload', payload); end if;
  begin
    perform net.http_post(url := cfg.url, body := jsonb_build_object('mails', payload),
                          headers := jsonb_build_object('Content-Type', 'application/json', 'x-chat-mail-secret', cfg.secret));
  exception when others then
    update chat_mail_log set status = 'error' where status = 'queued' and sent_at > now() - interval '1 minute';
  end;
  return jsonb_build_object('n', jsonb_array_length(payload));
end $$;
revoke all on function public.chat_mail_run(boolean) from public, anon, authenticated;
create or replace function public.chat_mail_tick() returns void
language plpgsql security definer set search_path = public as $$
begin perform chat_mail_run(true); exception when others then null; end $$;
revoke all on function public.chat_mail_tick() from public, anon, authenticated;

-- 1분마다 부르기 (pg_cron 이 있을 때만 · 같은 이름이 있으면 덮어써요)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-chatmail'); exception when others then null; end;
    perform cron.schedule('ud-chatmail', '* * * * *', 'select public.chat_mail_tick()');
    raise notice '✅ 1분마다 도는 작업(ud-chatmail)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- 확인: 표 4개 · 함수가 보이면 돼요 (이메일은 아직 없어요)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('chat_emails', 'chat_mail_log', 'chat_mail_links', 'chat_mail_cfg')) as 표_4개,
       (select count(*) from pg_proc where proname in ('chat_set_email', 'chat_email_state', 'chat_resume', 'chat_unsub', 'chat_email_admin', 'chat_mail_run', 'chat_mail_tick')) as 함수_7개;
-- 되돌리기 (필요할 때만 · 손님이 남긴 이메일도 모두 지워져요):
-- do $$ begin begin perform cron.unschedule('ud-chatmail'); exception when others then null; end; end $$;
-- drop function if exists public.chat_mail_tick(), public.chat_mail_run(boolean), public.chat_email_admin(uuid), public.chat_unsub(text), public.chat_resume(text), public.chat_email_state(text, text), public.chat_set_email(text, text, text, text);
-- drop table if exists public.chat_mail_links, public.chat_mail_log, public.chat_emails, public.chat_mail_cfg;

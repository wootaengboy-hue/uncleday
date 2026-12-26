-- ===============================================================
-- universe142 — 관리자 채팅: 손님이 대화에서 알려 준 이메일을 관리자(full)가 등록 · 해지 · 수신 거부 기록
--  · 손님이 이메일 카드에 안 적고 상담 중 대화로 알려 준 주소를, 관리자가 채팅 화면에서 등록해요 (답변 안내 메일용)
--  · 등록은 is_admin()(full)만 · 주소를 두 번 입력해 같아야 하고 · '손님이 직접 알려 준 주소이며 받기로 확인' 체크가 있어야 해요
--  · 저장 위치는 기존 chat_emails(직원만 읽는 표) · 손님에게 돌아가는 chat_threads 에는 넣지 않아요
--  · 수신 거부: 메일의 [수신 거부] 링크 또는 관리자 [해지 + 거부 기록] → chat_mail_optout(주소 해시만) → 그 주소로는 보내지 않아요
--    (손님이 채팅에서 직접 다시 남기면 풀려요 · 관리자는 거부한 주소를 다시 등록할 수 없어요)
--  · 이력(chat_email_hist): 날짜 · 행위자 · 무엇을 했는지 + 주소 해시(md5)만 · 주소 원문은 안 남겨요
--  · 보내는 규칙(chat_mail_run)은 그대로예요: 읽지 않은 답변만 · 3분 뒤 ~ 3일 안 · 대화당 24시간 5통 · 주소당 1시간 3통 · 한 번만
--    다른 점 하나: 수신 거부한 주소는 건너뛰어요
--  · 이 SQL 에는 이메일 · 키 같은 값이 없어요 (구조 · 함수만)
--  · 백업: 칸 추가 + 새 표 + 함수 바꾸기라서 데이터 백업은 없고(행 수만 settings.backup_u142 에 적어 둠),
--    되돌리기는 파일 맨 끝 주석 · 함수는 universe119.sql 의 같은 이름 부분을 다시 실행하면 예전 모습이에요
-- ===============================================================

-- 1) 칸 추가 (등록 방식 · 등록한 직원 · 확인 메모)
alter table public.chat_emails add column if not exists src text not null default 'guest';
alter table public.chat_emails add column if not exists added_by text;
alter table public.chat_emails add column if not exists added_at timestamptz;
alter table public.chat_emails add column if not exists consent_note text;
do $$ begin
  alter table public.chat_emails add constraint chat_emails_src_chk check (src in ('guest', 'admin'));
exception when duplicate_object then null; end $$;

insert into public.settings (key, value)
values ('backup_u142', jsonb_build_object('at', now(), 'note', 'universe142 실행 전 · chat_emails 줄 수만 적어요 (주소는 안 적어요)', 'chat_emails_rows', (select count(*) from public.chat_emails)))
on conflict (key) do nothing;

-- 2) 수신 거부 기록 · 이력 (주소 원문 없음 · 해시만)
create table if not exists public.chat_mail_optout (
  email_h   text primary key,                         -- md5(소문자 이메일)
  at        timestamptz not null default now(),
  via       text not null default 'link',             -- link(메일의 거부 링크) · admin(관리자가 거부 기록)
  thread_id uuid
);
create table if not exists public.chat_email_hist (
  id        bigserial primary key,
  thread_id uuid not null,
  at        timestamptz not null default now(),
  actor     text not null default '손님',
  action    text not null check (action in ('register', 'change', 'clear', 'unsub')),
  src       text,
  email_h   text,                                     -- md5(소문자 이메일)
  note      text
);
create index if not exists chat_email_hist_thread_idx on public.chat_email_hist (thread_id, at desc);
alter table public.chat_mail_optout enable row level security;
alter table public.chat_email_hist enable row level security;
revoke all on public.chat_mail_optout, public.chat_email_hist from anon, authenticated;
grant select on public.chat_mail_optout, public.chat_email_hist to authenticated;
drop policy if exists admin_read on public.chat_mail_optout;
create policy admin_read on public.chat_mail_optout for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.chat_email_hist;
create policy admin_read on public.chat_email_hist for select to authenticated using (public.is_admin());

-- 3) 트리거: 어느 길로 바뀌어도 등록 방식 · 이력이 맞게 (손님이 직접 남기면 guest 로, 그 주소의 수신 거부는 풀려요)
create or replace function public.chat_email_bi() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if current_setting('ud.chat_email_admin', true) = '1' then
    new.src := 'admin';
  elsif tg_op = 'INSERT' or new.email is distinct from old.email then
    new.src := 'guest'; new.added_by := null; new.added_at := null; new.consent_note := null;
    delete from chat_mail_optout where email_h = md5(lower(new.email));   -- 손님이 직접 다시 남긴 주소는 다시 받겠다는 뜻이에요
  end if;
  return new;
end $$;
drop trigger if exists chat_email_bi on public.chat_emails;
create trigger chat_email_bi before insert or update on public.chat_emails for each row execute function public.chat_email_bi();

create or replace function public.chat_email_hist_t() returns trigger
language plpgsql security definer set search_path = public as $$
declare who text := nullif(current_setting('ud.chat_actor', true), ''); nt text := nullif(current_setting('ud.chat_note', true), '');
begin
  if tg_op = 'INSERT' then
    insert into chat_email_hist (thread_id, actor, action, src, email_h, note) values (new.thread_id, coalesce(who, '손님'), 'register', new.src, md5(lower(new.email)), nt);
  elsif tg_op = 'UPDATE' then
    if new.email is distinct from old.email then
      insert into chat_email_hist (thread_id, actor, action, src, email_h, note) values (new.thread_id, coalesce(who, '손님'), 'change', new.src, md5(lower(new.email)), nt);
    end if;
  else
    insert into chat_email_hist (thread_id, actor, action, src, email_h, note)
    values (old.thread_id, coalesce(who, '시스템'), coalesce(nullif(current_setting('ud.chat_action', true), ''), 'clear'), old.src, md5(lower(old.email)), nt);
  end if;
  return null;
end $$;
drop trigger if exists chat_email_hist_t on public.chat_emails;
create trigger chat_email_hist_t after insert or update or delete on public.chat_emails for each row execute function public.chat_email_hist_t();
revoke all on function public.chat_email_bi(), public.chat_email_hist_t() from public, anon, authenticated;

-- 4) 읽지 않은 답변이 몇 개인지 (등록 창에서 '등록 직후 보낼 답변 N개'로 보여 줘요 · 관리자만)
create or replace function public.chat_email_backlog(thread uuid) returns int
language plpgsql stable security definer set search_path = public as $$
declare n int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select count(*) into n from chat_messages m join chat_threads th on th.id = m.thread_id
   where m.thread_id = thread and m.sender = 'admin' and m.deleted_at is null and m.created_at > now() - interval '3 days'
     and m.created_at > coalesce(th.guest_seen_at, 'epoch') and coalesce(m.author, '') !~ '자동|🤖' and m.body !~ '^📷';
  return n;
end $$;
revoke all on function public.chat_email_backlog(uuid) from public, anon;
grant execute on function public.chat_email_backlog(uuid) to authenticated;

-- 5) 관리자 등록 (full 만 · 주소 두 번 · 확인 체크 · 수신 거부한 주소는 거절)
--    send_backlog = true  → 등록 전에 온 '읽지 않은 답변(3일 안)'도 등록 직후 한 번 보내요 (확인 체크가 있어야 등록되니 동의가 있는 경우에만)
--    send_backlog = false → 등록한 뒤의 답변부터만 보내요
create or replace function public.chat_email_admin_set(thread uuid, em text, em2 text, lg text default null, consent boolean default false, send_backlog boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; cur chat_emails; who text; mx bigint; nm text;
begin
  if not is_admin() then raise exception '관리자만 등록할 수 있어요'; end if;
  em := lower(btrim(coalesce(em, ''))); em2 := lower(btrim(coalesce(em2, '')));
  if em <> em2 then raise exception '두 번 입력한 주소가 달라요'; end if;
  if length(em) > 254 or em !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception '이메일 주소를 확인해 주세요'; end if;
  if not coalesce(consent, false) then raise exception '손님이 대화에서 직접 알려 준 주소인지 확인 체크가 필요해요'; end if;
  select * into th from chat_threads where id = thread;
  if not found then raise exception '대화를 찾을 수 없어요'; end if;
  if exists (select 1 from chat_mail_optout where email_h = md5(em)) then
    raise exception '이 주소는 수신을 거부한 주소예요 · 손님이 채팅에서 직접 다시 남기기 전에는 등록할 수 없어요';
  end if;
  select * into cur from chat_emails where thread_id = thread;
  who := left(coalesce(nullif(actor_name(), ''), '관리자'), 80);
  mx := coalesce((select max(id) from chat_messages where thread_id = thread and sender = 'admin'), 0);
  perform set_config('ud.chat_email_admin', '1', true);
  perform set_config('ud.chat_actor', who, true);
  perform set_config('ud.chat_note', case when send_backlog then '읽지 않은 답변도 보냄' else '등록 뒤 답변부터' end, true);
  if cur.thread_id is null then
    insert into chat_emails (thread_id, email, lang, last_mail_msg_id, src, added_by, added_at, consent_note)
    values (thread, em, coalesce(nullif(left(lg, 8), ''), th.lang, 'ko'), case when send_backlog then 0 else mx end, 'admin', who, now(), '손님이 대화에서 직접 알려 줌 (관리자 확인)');
  else
    if cur.email <> em and cur.changes >= 10 then raise exception '이메일을 너무 자주 바꿨어요'; end if;
    update chat_emails set email = em, lang = coalesce(nullif(left(lg, 8), ''), lang), updated_at = now(), consent_at = now(),
           changes = changes + (case when cur.email <> em then 1 else 0 end), src = 'admin', added_by = who, added_at = now(),
           consent_note = '손님이 대화에서 직접 알려 줌 (관리자 확인)',
           last_mail_msg_id = case when send_backlog then cur.last_mail_msg_id else mx end
     where thread_id = thread;
  end if;
  perform set_config('ud.chat_email_admin', '', true); perform set_config('ud.chat_actor', '', true); perform set_config('ud.chat_note', '', true);
  nm := coalesce(nullif(th.name, ''), '손님');
  begin perform slack_send('chat', '📧 ' || nm || ' 님의 답변 안내 이메일을 관리자가 등록했어요 (주소는 관리자 화면에서만 보여요)'); exception when others then null; end;
  return jsonb_build_object('ok', true, 'backlog', case when send_backlog then (select chat_email_backlog(thread)) else 0 end);
end $$;
revoke all on function public.chat_email_admin_set(uuid, text, text, text, boolean, boolean) from public, anon;
grant execute on function public.chat_email_admin_set(uuid, text, text, text, boolean, boolean) to authenticated;

-- 6) 관리자 해지 (옵션: 수신 거부 기록도 남기기 → 같은 주소는 다시 등록 못 해요)
create or replace function public.chat_email_admin_clear(thread uuid, optout boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare em text; who text;
begin
  if not is_admin() then raise exception '관리자만 해지할 수 있어요'; end if;
  select email into em from chat_emails where thread_id = thread;
  if em is null then return jsonb_build_object('ok', true, 'none', true); end if;
  who := left(coalesce(nullif(actor_name(), ''), '관리자'), 80);
  perform set_config('ud.chat_actor', who, true);
  perform set_config('ud.chat_action', 'clear', true);
  perform set_config('ud.chat_note', case when coalesce(optout, false) then '수신 거부 기록' else null end, true);
  if coalesce(optout, false) then
    insert into chat_mail_optout (email_h, via, thread_id) values (md5(lower(em)), 'admin', thread) on conflict (email_h) do nothing;
  end if;
  delete from chat_emails where thread_id = thread;
  perform set_config('ud.chat_actor', '', true); perform set_config('ud.chat_action', '', true); perform set_config('ud.chat_note', '', true);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.chat_email_admin_clear(uuid, boolean) from public, anon;
grant execute on function public.chat_email_admin_clear(uuid, boolean) to authenticated;

-- 7) 메일의 [수신 거부]: 그 대화의 이메일을 지우고 + 주소 해시를 거부 기록에 남겨요
create or replace function public.chat_unsub(k text) returns boolean
language plpgsql security definer set search_path = public as $$
declare l chat_mail_links; h text; em text;
begin
  if coalesce(k, '') !~ '^[0-9a-f]{64}$' then return false; end if;
  h := encode(sha256(convert_to(k, 'utf8')), 'hex');
  select * into l from chat_mail_links where hash = h and kind = 'unsub' and expires_at > now();
  if l.hash is null then return false; end if;
  select email into em from chat_emails where thread_id = l.thread_id;
  if em is not null then
    insert into chat_mail_optout (email_h, via, thread_id) values (md5(lower(em)), 'link', l.thread_id) on conflict (email_h) do nothing;
    perform set_config('ud.chat_actor', '손님', true); perform set_config('ud.chat_action', 'unsub', true);
    delete from chat_emails where thread_id = l.thread_id;
    perform set_config('ud.chat_actor', '', true); perform set_config('ud.chat_action', '', true);
  end if;
  update chat_mail_links set used_at = coalesce(used_at, now()) where hash = h;
  return true;
end $$;
revoke all on function public.chat_unsub(text) from public;
grant execute on function public.chat_unsub(text) to anon, authenticated;

-- 8) 관리자 화면: 이 대화의 이메일 · 발송 기록 · 등록 이력 (직원만 · 등록 방식 포함)
create or replace function public.chat_email_admin(thread uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare e chat_emails;
begin
  if not is_staff() then raise exception '엉클데이 직원만 할 수 있어요'; end if;
  select * into e from chat_emails where thread_id = thread;
  if not found then return null; end if;
  return jsonb_build_object('email', e.email, 'lang', e.lang, 'consent_at', e.consent_at, 'last_sent_at', e.last_sent_at, 'sent_count', e.sent_count,
    'src', e.src, 'added_by', e.added_by, 'added_at', e.added_at,
    'log', coalesce((select jsonb_agg(jsonb_build_object('at', l.sent_at, 'n', l.n, 'status', l.status) order by l.sent_at desc)
                       from (select * from chat_mail_log where thread_id = thread order by sent_at desc limit 10) l), '[]'::jsonb),
    'hist', case when is_admin() then coalesce((select jsonb_agg(jsonb_build_object('at', h.at, 'actor', h.actor, 'action', h.action, 'src', h.src, 'note', h.note) order by h.at desc)
                       from (select * from chat_email_hist where thread_id = thread order by at desc limit 10) h), '[]'::jsonb) else '[]'::jsonb end);
end $$;
revoke all on function public.chat_email_admin(uuid) from public, anon;
grant execute on function public.chat_email_admin(uuid) to authenticated;

-- 9) 이 대화에 남은 수신 거부 여부 (등록 창에서 미리 안내 · 관리자만 · 주소를 받아 해시로만 비교)
create or replace function public.chat_email_optout_check(em text) returns boolean
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return exists (select 1 from chat_mail_optout where email_h = md5(lower(btrim(coalesce(em, '')))));
end $$;
revoke all on function public.chat_email_optout_check(text) from public, anon;
grant execute on function public.chat_email_optout_check(text) to authenticated;

-- 10) 보낼 것 고르기 (universe119 와 같아요 · 수신 거부한 주소만 건너뛰어요)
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
    if exists (select 1 from chat_mail_optout where email_h = md5(lower(e.email))) then continue; end if;   -- 수신 거부한 주소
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

notify pgrst, 'reload schema';

-- 실행 결과 확인(읽기): 새 칸 4개 · 새 표 2개
select (select count(*) from information_schema.columns where table_name = 'chat_emails' and column_name in ('src', 'added_by', 'added_at', 'consent_note')) as new_cols,
       (select count(*) from information_schema.tables where table_name in ('chat_mail_optout', 'chat_email_hist')) as new_tables;

-- ===== 되돌리기 (필요할 때만 · 등록해 둔 이력은 지워져요) =====
-- drop trigger if exists chat_email_bi on public.chat_emails; drop trigger if exists chat_email_hist_t on public.chat_emails;
-- drop function if exists public.chat_email_bi(); drop function if exists public.chat_email_hist_t(); drop function if exists public.chat_email_backlog(uuid);
-- drop function if exists public.chat_email_admin_set(uuid, text, text, text, boolean, boolean); drop function if exists public.chat_email_admin_clear(uuid, boolean);
-- drop function if exists public.chat_email_optout_check(text);
-- drop table if exists public.chat_email_hist; drop table if exists public.chat_mail_optout;
-- alter table public.chat_emails drop constraint if exists chat_emails_src_chk;
-- alter table public.chat_emails drop column if exists src, drop column if exists added_by, drop column if exists added_at, drop column if exists consent_note;
-- 함수 chat_unsub · chat_email_admin · chat_mail_run 은 supabase/universe119.sql 의 같은 이름 부분을 다시 실행하면 예전 모습으로 돌아와요.

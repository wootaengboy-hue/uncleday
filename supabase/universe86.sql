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

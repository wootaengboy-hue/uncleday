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

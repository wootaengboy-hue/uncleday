-- universe110 · 예약 오픈일 리마인드 (관리자 슬랙만)
--  · 이 파일에는 연락처 · 웹후크 주소 · 키가 적혀 있지 않아요
--  · universe109 다음에 실행 · universe103 은 다시 실행하지 않아요 · 두 번 실행해도 괜찮아요
--  · 손님에게는 아무것도 보내지 않아요 (채팅 · 문자 없음) · 기존 booking_reminders 는 건드리지 않아요
--  · 실행하면 지금 적혀 있는 희망 날짜도 알림 대상이 돼요 (이미 오픈된 날짜는 5분 안에 슬랙으로 와요)

insert into public.settings (key, value)
select 'backup_u110', jsonb_build_object(
  'chat_notes', (select coalesce(jsonb_agg(jsonb_build_object('thread_id', thread_id, 'wish_date', wish_date)), '[]'::jsonb) from public.chat_notes where wish_date is not null),
  'inquiries', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'wish_date', wish_date)), '[]'::jsonb) from public.inquiries where wish_date is not null))
on conflict (key) do nothing;

create table if not exists public.wish_reminders (
  id                  uuid primary key default gen_random_uuid(),
  src_kind            text not null check (src_kind in ('chat_note', 'inquiry', 'customer_log')),
  src_id              text not null,
  shop_id             text,
  wish_date           date not null,
  booking_window_days int,                 -- null 이면 7일
  remind_at           timestamptz not null, -- 희망 날짜 - 기간(일), 베트남 시간 오전 9시
  sent_at             timestamptz,
  skipped_reason      text,
  failed_at           timestamptz,
  created_at          timestamptz not null default now(),
  unique (src_kind, src_id)
);
alter table public.wish_reminders enable row level security;
revoke all on public.wish_reminders from anon, authenticated;
grant select on public.wish_reminders to authenticated;
drop policy if exists admin_read on public.wish_reminders;
create policy admin_read on public.wish_reminders for select to authenticated using (public.is_admin());

-- 문의 한 건의 내용 · 알림에서 뺄 이유가 있으면 drop = true
create or replace function public.wish_info(p_kind text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  th chat_threads; n chat_notes; q inquiries; l customer_logs;
  d date; ppl int; menu text; sid text; nm text; ct text; cc text; lang text;
  v_ref uuid; bids uuid[]; cids uuid[]; k text; drop_it boolean := false;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  if p_kind = 'chat_note' then
    select * into n from chat_notes where thread_id = p_id::uuid;
    if n.thread_id is null then return null; end if;
    select * into th from chat_threads where id = n.thread_id;
    d := n.wish_date; ppl := n.wish_people; menu := n.wish_menu; v_ref := th.id; lang := th.lang; cc := th.country;
    nm := coalesce(nullif(btrim(n.name), ''), nullif(btrim(th.name), ''));
    ct := coalesce(nullif(btrim(n.contact), ''), nullif(btrim(th.contact), ''));
    drop_it := concat_ws(' ', th.name, th.contact, n.name, n.contact) ~* 'test|테스트|テスト|测试|тест|example\.(com|org)';
    select coalesce(array_agg(x.id), '{}') into bids from (
      select th.booking_id as id where th.booking_id is not null
      union select booking_id from customer_logs where kind = 'crm' and thread_id = th.id and inquiry_id is null and booking_id is not null
      union select id from bookings where upper(code) = upper(btrim(coalesce(n.booking_code, '')))) x;
    select coalesce(array_agg(distinct customer_id), '{}') into cids from customer_logs where kind = 'crm' and thread_id = th.id and inquiry_id is null;
    sid := nullif(th.shop_id, '');
    if sid is null then select shop_id into sid from bookings where id = th.booking_id; end if;
    if sid is null then
      select s.id into sid from shops s where position('/s/' || s.id || '/' in coalesce(th.page, '')) > 0
        or coalesce(th.page, '') ~ ('(#/shop/|shop\.html#)' || s.id || '([^a-z0-9-]|$)') or split_part(coalesce(th.page, ''), '|', 1) = s.id limit 1;
    end if;
  elsif p_kind = 'inquiry' then
    select * into q from inquiries where id = p_id::uuid;
    if q.id is null then return null; end if;
    d := q.wish_date; ppl := q.wish_people; menu := q.wish_menu; v_ref := q.id; cc := q.country; sid := nullif(q.shop_id, '');
    nm := nullif(btrim(q.name), ''); ct := nullif(btrim(q.contact), '');
    drop_it := concat_ws(' ', q.name, q.contact) ~* 'test|테스트|テスト|测试|тест|example\.(com|org)';
    select coalesce(array_agg(x.id), '{}') into bids from (
      select booking_id as id from customer_logs where kind = 'crm' and inquiry_id = q.id and booking_id is not null
      union select id from bookings where upper(code) = upper(btrim(coalesce(q.booking_code, '')))) x;
    select coalesce(array_agg(distinct customer_id), '{}') into cids from customer_logs where kind = 'crm' and inquiry_id = q.id;
  elsif p_kind = 'customer_log' then
    select * into l from customer_logs where id = p_id::bigint;
    if l.id is null or l.kind <> 'crm' or l.thread_id is not null or l.inquiry_id is not null then return null; end if;
    d := l.wish_date; ppl := l.wish_people; menu := l.wish_menu;
    cids := array[l.customer_id];
    bids := case when l.booking_id is null then '{}'::uuid[] else array[l.booking_id] end;
    select name, contact into nm, ct from customers where id = l.customer_id;
    drop_it := concat_ws(' ', nm, ct) ~* 'test|테스트|テスト|测试|тест|example\.(com|org)';
    select shop_id into sid from bookings where id = l.booking_id;
  else
    return null;
  end if;

  k := contact_key(ct);
  if k is not null then
    select coalesce(array_agg(distinct x.id), '{}') into cids from (select unnest(cids) as id union select id from customers where key = k) x;
  end if;

  drop_it := drop_it or coalesce(cc = 'ZZ', false)
    or exists (select 1 from inq_hidden h where h.ref = v_ref)
    or exists (select 1 from customers c where c.id = any(cids) and (c.hidden_at is not null or coalesce(c.is_test, false)))
    -- 테스트 예약
    or exists (select 1 from bookings b where b.id = any(bids) and booking_is_test(b.id))
    -- 연결된 예약이 확정 · 취소 · 노쇼 · 방문 완료 · 정산 (지난번에 끝난 다른 날짜의 예약은 빼고 봐요)
    or exists (select 1 from bookings b where b.id = any(bids) and b.status in ('confirmed', 'cancelled', 'noshow', 'visited', 'settled')
               and (b.visit_date is null or b.visit_date >= today or b.visit_date = d))
    -- 연결 안 된 예약: 같은 손님 + 방문일이 희망 날짜
    or exists (select 1 from bookings b where b.visit_date = d and b.status in ('confirmed', 'cancelled', 'noshow', 'visited', 'settled')
               and (b.customer_id = any(cids) or (k is not null and contact_key(b.contact) = k)))
    -- '직접 예약으로 종료'
    or exists (select 1 from unnest(cids) c(id) where (
         select x.body = '[직접 예약] 업체에 직접 예약 · 대기 손님에서 뺌' and x.at >= coalesce((select max(y.at) from customer_logs y where y.customer_id = c.id and y.kind = 'crm'), x.at)
           from customer_logs x where x.customer_id = c.id and x.booking_id is null and x.kind = 'note' and x.body like '[직접 예약%' order by x.id desc limit 1))
    or exists (select 1 from unnest(bids) b(id) where (
         select x.body = '[직접 예약] 업체에 직접 예약 · 대기 손님에서 뺌'
           from customer_logs x where x.booking_id = b.id and x.kind = 'note' and x.body like '[직접 예약%' order by x.id desc limit 1));

  return jsonb_build_object('wish_date', d, 'people', ppl, 'menu', menu, 'shop_id', sid, 'name', nm, 'lang', lang, 'drop', drop_it);
end $$;
revoke all on function public.wish_info(text, text) from public, anon, authenticated;

create or replace function public.wish_remind_sync(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare
  j jsonb; d date; sid text; win int; w text; at_ timestamptz; why text := null; r wish_reminders;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
begin
  j := wish_info(p_kind, p_id);
  d := (j ->> 'wish_date')::date;
  if j is null or d is null or (j ->> 'drop')::boolean then
    delete from wish_reminders where src_kind = p_kind and src_id = p_id and sent_at is null;
    return;
  end if;
  sid := j ->> 'shop_id';
  select data ->> 'booking_window_days' into w from shops where id = sid;
  if w ~ '^[0-9]{1,3}$' and w::int > 0 then win := w::int; end if;
  at_ := ((d - coalesce(win, 7))::timestamp + time '09:00') at time zone 'Asia/Ho_Chi_Minh';
  if d < today then why := 'visit_passed'; elsif at_ <= now() then at_ := now(); end if;

  select * into r from wish_reminders where src_kind = p_kind and src_id = p_id for update;
  if r.id is null then
    insert into wish_reminders (src_kind, src_id, shop_id, wish_date, booking_window_days, remind_at, skipped_reason)
    values (p_kind, p_id, sid, d, win, at_, why)
    on conflict (src_kind, src_id) do nothing;
  elsif r.wish_date <> d then
    -- 날짜가 바뀌면 새 날짜로 한 번 더
    update wish_reminders set shop_id = sid, wish_date = d, booking_window_days = win, remind_at = at_,
      sent_at = null, failed_at = null, skipped_reason = why where id = r.id;
  elsif r.sent_at is null and r.failed_at is null then
    update wish_reminders set shop_id = sid, booking_window_days = win, skipped_reason = why,
      remind_at = case when r.remind_at <= now() and at_ <= now() then r.remind_at else at_ end where id = r.id;
  end if;
end $$;
revoke all on function public.wish_remind_sync(text, text) from public, anon, authenticated;

-- 예약 · 숨김 · 직접 예약처럼 다른 곳이 바뀌면 앞으로의 희망 날짜를 다시 봐요
create or replace function public.wish_resync_all() returns void
language plpgsql security definer set search_path = public as $$
declare x record; since date := (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1;
begin
  for x in
    select 'chat_note'::text as k, thread_id::text as i from chat_notes where wish_date >= since
    union select 'inquiry', id::text from inquiries where wish_date >= since
    union select 'customer_log', id::text from customer_logs where kind = 'crm' and thread_id is null and inquiry_id is null and wish_date >= since
    union select src_kind, src_id from wish_reminders where sent_at is null and skipped_reason is null
  loop
    perform wish_remind_sync(x.k, x.i);
  end loop;
end $$;
revoke all on function public.wish_resync_all() from public, anon, authenticated;

-- 희망 날짜가 바뀔 때 (알림 계산이 실패해도 문의 저장은 막지 않아요)
create or replace function public.wish_remind_tg() returns trigger
language plpgsql security definer set search_path = public as $$
declare j jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  begin
    if tg_table_name = 'chat_notes' then perform wish_remind_sync('chat_note', j ->> 'thread_id');
    elsif tg_table_name = 'inquiries' then perform wish_remind_sync('inquiry', j ->> 'id');
    elsif j ->> 'thread_id' is null and j ->> 'inquiry_id' is null then perform wish_remind_sync('customer_log', j ->> 'id');
    end if;
  exception when others then raise warning 'wish_remind_tg: %', sqlerrm;
  end;
  return null;
end $$;
revoke all on function public.wish_remind_tg() from public, anon, authenticated;

create or replace function public.wish_recheck_tg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform wish_resync_all(); exception when others then raise warning 'wish_recheck_tg: %', sqlerrm; end;
  return null;
end $$;
revoke all on function public.wish_recheck_tg() from public, anon, authenticated;

do $do$
declare t text;
begin
  foreach t in array array['chat_notes', 'inquiries', 'customer_logs'] loop
    execute format('drop trigger if exists wish_remind_ins on public.%I', t);
    execute format('create trigger wish_remind_ins after insert on public.%I for each row when (new.wish_date is not null) execute function public.wish_remind_tg()', t);
    execute format('drop trigger if exists wish_remind_upd on public.%I', t);
    execute format('create trigger wish_remind_upd after update of wish_date on public.%I for each row when (old.wish_date is distinct from new.wish_date) execute function public.wish_remind_tg()', t);
    execute format('drop trigger if exists wish_remind_del on public.%I', t);
    execute format('create trigger wish_remind_del after delete on public.%I for each row when (old.wish_date is not null) execute function public.wish_remind_tg()', t);
  end loop;
end $do$;

-- 예약 확정 · 취소 · 날짜 변경 (저장이 다 끝난 뒤에 확인)
drop trigger if exists wish_recheck on public.bookings;
create constraint trigger wish_recheck after insert or update of status, visit_date, customer_id on public.bookings
  deferrable initially deferred for each row execute function public.wish_recheck_tg();
drop trigger if exists wish_recheck on public.inq_hidden;
create trigger wish_recheck after insert or delete on public.inq_hidden for each row execute function public.wish_recheck_tg();
drop trigger if exists wish_recheck on public.customers;
create trigger wish_recheck after update of hidden_at on public.customers for each row
  when (old.hidden_at is distinct from new.hidden_at) execute function public.wish_recheck_tg();
drop trigger if exists wish_recheck on public.customer_logs;
create trigger wish_recheck after insert on public.customer_logs for each row
  when (new.kind = 'note' and new.body like '[직접 예약%') execute function public.wish_recheck_tg();
drop trigger if exists wish_recheck on public.shops;
create trigger wish_recheck after update on public.shops for each row
  when ((old.data ->> 'booking_window_days') is distinct from (new.data ->> 'booking_window_days')) execute function public.wish_recheck_tg();

create or replace function public.wish_day(d date) returns text language sql immutable as $$
  select to_char(d, 'MM/DD') || '(' || (array['일', '월', '화', '수', '목', '금', '토'])[extract(dow from d)::int + 1] || ')' $$;

-- 5분마다: 때가 된 알림을 관리자 슬랙 '예약 알림' 채널로
create or replace function public.wish_send_due() returns int
language plpgsql security definer set search_path = public as $$
declare
  c slack_cfg; u text; r wish_reminders; cur wish_reminders; j jsonb; s shops; sent int := 0;
  sn text; nm text; menu text; vmenu text; l text; ppl int; msg text; title text; payload jsonb; rid bigint; win int;
begin
  -- 슬랙이 꺼져 있거나 주소가 없으면 '보냄'으로 찍지 않고 그대로 기다려요
  select * into c from slack_cfg where id = 1;
  if c.id is null or not c.enabled or not coalesce('reminder' = any(c.events), false) then return 0; end if;
  u := coalesce(nullif(c.hooks ->> 'reminder', ''), c.webhook);
  if u is null or u !~ '^https://hooks\.slack\.com/' then return 0; end if;

  for r in select * from wish_reminders where sent_at is null and skipped_reason is null and remind_at <= now()
           order by remind_at limit 50 for update skip locked loop
    begin
      perform wish_remind_sync(r.src_kind, r.src_id);   -- 보내기 직전에 한 번 더 확인
      select * into cur from wish_reminders where id = r.id;
      if cur.id is null or cur.sent_at is not null or cur.skipped_reason is not null or cur.remind_at > now() then continue; end if;
      j := wish_info(cur.src_kind, cur.src_id);
      select * into s from shops where id = cur.shop_id;
      sn := coalesce(s.data -> 'name' ->> 'ko', '업체 미정');
      win := coalesce(cur.booking_window_days, 7);
      ppl := (j ->> 'people')::int;
      nm := btrim(regexp_replace(regexp_replace(coalesce(j ->> 'name', ''), '\S+@\S+', '', 'g'), '\+?\d[\d\s().-]{5,}\d', '', 'g'));
      menu := btrim(regexp_replace(regexp_replace(coalesce(j ->> 'menu', ''), '\S+@\S+', '', 'g'), '\+?\d[\d\s().-]{5,}\d', '', 'g'));
      l := null;
      select nullif(btrim(contract ->> 'msgLang'), '') into l from shop_private where shop_id = cur.shop_id;
      l := case when l in ('ko', 'en', 'vi') then l else 'vi' end;
      vmenu := null;
      select coalesce(nullif(m -> 'name' ->> l, ''), nullif(m -> 'name' ->> 'en', ''), m -> 'name' ->> 'ko') into vmenu
        from jsonb_array_elements(coalesce(s.data -> 'menu', '[]'::jsonb)) m where m -> 'name' ->> 'ko' = menu limit 1;
      vmenu := coalesce(vmenu, menu);
      msg := case l
        when 'ko' then concat_ws(' ', to_char(cur.wish_date, 'MM/DD'), ppl || '명', nullif(vmenu, ''), '예약 가능할까요?')
        when 'en' then 'Can we book ' || coalesce(nullif(vmenu, ''), 'a visit') || coalesce(' for ' || ppl || case when ppl = 1 then ' person' else ' people' end, '') || ' on ' || to_char(cur.wish_date, 'DD/MM') || '?'
        else 'Ngày ' || to_char(cur.wish_date, 'DD/MM') || coalesce(', ' || ppl || ' người', '') || coalesce(', ' || nullif(vmenu, ''), '') || ' đặt lịch được không ạ?' end;
      title := left('📅 예약 오픈 · ' || sn, 150);
      payload := jsonb_build_object(
        'text', case when 'reminder' = any(coalesce(c.ping_events, '{}')) then '<!channel> ' else '' end || slack_esc(title) || ' · ' || wish_day(cur.wish_date),
        'blocks', jsonb_build_array(
          jsonb_build_object('type', 'header', 'text', jsonb_build_object('type', 'plain_text', 'text', title, 'emoji', true)),
          jsonb_build_object('type', 'section', 'fields', jsonb_build_array(
            jsonb_build_object('type', 'mrkdwn', 'text', '*손님*' || E'\n' || slack_esc(coalesce(nullif(nm, ''), '(이름 없음)'))),
            jsonb_build_object('type', 'mrkdwn', 'text', '*희망 날짜*' || E'\n' || wish_day(cur.wish_date)),
            jsonb_build_object('type', 'mrkdwn', 'text', '*인원*' || E'\n' || coalesce(ppl || '명', '아직 모름')),
            jsonb_build_object('type', 'mrkdwn', 'text', '*메뉴*' || E'\n' || slack_esc(coalesce(nullif(menu, ''), '아직 모름'))),
            jsonb_build_object('type', 'mrkdwn', 'text', '*예약 가능 기간*' || E'\n' || win || '일 전부터'),
            jsonb_build_object('type', 'mrkdwn', 'text', '*오픈일*' || E'\n' || wish_day(cur.wish_date - win)))),
          jsonb_build_object('type', 'section', 'text', jsonb_build_object('type', 'mrkdwn', 'text', '*📋 업체에 보낼 문구*' || E'\n```' || left(slack_esc(msg), 500) || '```')),
          jsonb_build_object('type', 'section', 'text', jsonb_build_object('type', 'mrkdwn', 'text', '<https://www.uncleday.com/admin.html#crm/resv|관리자 화면에서 예약 확정하기>'))));
      rid := net.http_post(url := u, body := payload, headers := '{"Content-Type": "application/json"}'::jsonb);
      insert into slack_log (ev, req, note) values ('reminder', rid, left(title, 120));
      update wish_reminders set sent_at = now() where id = cur.id;
      sent := sent + 1;
    exception when others then
      update wish_reminders set skipped_reason = '발송 실패', failed_at = now() where id = r.id;
      begin insert into slack_log (ev, err, note) values ('reminder', left(sqlerrm, 300), '예약 오픈 알림'); exception when others then null; end;
    end;
  end loop;
  return sent;
end $$;
revoke all on function public.wish_send_due() from public, anon, authenticated;

-- 지금 적혀 있는 희망 날짜도 알림 대상으로
select public.wish_resync_all();

do $do$
begin
  perform cron.unschedule(jobid) from cron.job where jobname = 'ud-wish';
  perform cron.schedule('ud-wish', '*/5 * * * *', 'select public.wish_send_due()');
end $do$;

notify pgrst, 'reload schema';

-- 실행 결과: ud-wish 와 ud-reminders 두 줄이 보이면 성공이에요
select jobname, schedule, active from cron.job where jobname in ('ud-wish', 'ud-reminders') order by jobname;

-- 되돌리기 (필요할 때만 · 희망 날짜 자체는 그대로예요)
-- select cron.unschedule('ud-wish');
-- drop trigger if exists wish_remind_ins on public.chat_notes; drop trigger if exists wish_remind_upd on public.chat_notes; drop trigger if exists wish_remind_del on public.chat_notes;
-- drop trigger if exists wish_remind_ins on public.inquiries; drop trigger if exists wish_remind_upd on public.inquiries; drop trigger if exists wish_remind_del on public.inquiries;
-- drop trigger if exists wish_remind_ins on public.customer_logs; drop trigger if exists wish_remind_upd on public.customer_logs; drop trigger if exists wish_remind_del on public.customer_logs;
-- drop trigger if exists wish_recheck on public.bookings; drop trigger if exists wish_recheck on public.inq_hidden; drop trigger if exists wish_recheck on public.customers;
-- drop trigger if exists wish_recheck on public.customer_logs; drop trigger if exists wish_recheck on public.shops;
-- drop function if exists public.wish_send_due(); drop function if exists public.wish_remind_tg(); drop function if exists public.wish_recheck_tg();
-- drop function if exists public.wish_resync_all(); drop function if exists public.wish_remind_sync(text, text); drop function if exists public.wish_info(text, text);
-- drop function if exists public.wish_day(date); drop table if exists public.wish_reminders;

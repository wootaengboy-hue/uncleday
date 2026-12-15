-- ===============================================================
-- universe103: ⏰ 예약 2시간 전 알림
--  · 예약이 '예약 확정'이고 방문 날짜 · 시간이 있으면, 방문 2시간 전(베트남 시간)에
--    ① 슬랙 '예약 알림' 채널에 카드로 알리고 ② 이 예약의 사이트 채팅방에 손님 안내를 남겨요
--  · 새 표 booking_reminders (예약마다 1줄 · 관리자만 읽어요) · 기존 예약 데이터는 바꾸지 않아요
--  · 예약이 확정 · 날짜 · 시간 · 업체가 바뀌면 트리거가 예정 시각을 다시 계산해요
--    (취소 · 거절 · 방문 완료 · 정산 · 테스트 예약이면 아직 안 보낸 알림은 지워요)
--  · 5분마다 send_due_reminders() 를 불러요 (pg_cron 이 켜져 있어야 해요 · 아래 마지막 결과 표에서 확인)
--  · 손님 연락처 · 업체 연락처는 슬랙에도 채팅에도 넣지 않아요
--  · 방문 2시간 안에 확정한 예약은 '건너뜀 (too_late)' 으로 남기고 보내지 않아요
--  · 슬랙 알림 종류 'reminder' 가 새로 생겨요 → 관리자 → 계정 → 슬랙 알림에서 '⏰ 예약 알림' 채널 주소를 넣어요
--    (비워 두면 기본 채널로 가요)
--  · 전제: universe86 · universe87 (slack_log · slack_send_json) 실행 · chat_fmt · chat 표 (schema.sql 에 이미 있음)
--  · 백업: settings.backup_u103 (바꾸기 전 슬랙 알림 종류 목록) · 되돌리기는 맨 아래
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

-- 0) 백업 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u103', jsonb_build_object('slack_events', to_jsonb((select events from public.slack_cfg where id = 1)))
on conflict (key) do nothing;

-- 1) 새 표
create table if not exists public.booking_reminders (
  id             uuid primary key default gen_random_uuid(),
  booking_id     uuid not null references public.bookings(id) on delete cascade,
  kind           text not null default 'visit_2h' check (kind in ('visit_2h')),
  remind_at      timestamptz,            -- 방문 시각 - 2시간 (베트남 시간 기준으로 계산)
  sent_at        timestamptz,            -- 슬랙 · 채팅에 보낸 시각
  skipped_reason text,                   -- bad_time 시간을 못 읽음 · too_late 방문 2시간 안에 확정 · passed 이미 지남 · no_chat 채팅방 없음(슬랙만 보냄) · error
  created_at     timestamptz not null default now(),
  unique (booking_id, kind)
);
create index if not exists booking_reminders_due_idx on public.booking_reminders (remind_at) where sent_at is null and skipped_reason is null;
alter table public.booking_reminders enable row level security;
drop policy if exists admin_read on public.booking_reminders;
create policy admin_read on public.booking_reminders for select to authenticated using (public.is_admin());

-- 2) 슬랙 알림 종류 'reminder' 추가
update public.slack_cfg set events = array_append(events, 'reminder') where id = 1 and not ('reminder' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo','reminder'];

-- 3) 테스트 예약인지 (booking_events 의 test_on / test_off 중 가장 나중 것)
create or replace function public.booking_is_test(bid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select action = 'test_on' from booking_events where booking_id = bid and action in ('test_on', 'test_off') order by id desc limit 1), false) $$;
revoke all on function public.booking_is_test(uuid) from public, anon, authenticated;

-- 4) 방문 시각 (베트남 시간) · 못 읽으면 null
create or replace function public.booking_visit_at(b public.bookings) returns timestamptz
language plpgsql immutable set search_path = public as $$
declare m text[];
begin
  if b.visit_date is null or b.visit_time is null then return null; end if;
  m := regexp_match(btrim(b.visit_time), '^(\d{1,2}):(\d{2})$');
  if m is null or m[1]::int > 23 or m[2]::int > 59 then return null; end if;
  return (b.visit_date + make_time(m[1]::int, m[2]::int, 0)) at time zone 'Asia/Ho_Chi_Minh';
end $$;
revoke all on function public.booking_visit_at(public.bookings) from public, anon, authenticated;

-- 5) 예정 시각 계산 · 갱신
create or replace function public.reminder_sync(bid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; t timestamptz; ra timestamptz; r booking_reminders;
begin
  select * into b from bookings where id = bid;
  if not found then return; end if;
  -- 확정이 아니거나 테스트 예약이면 아직 안 보낸 알림은 지워요
  if b.status <> 'confirmed' or booking_is_test(bid) then
    delete from booking_reminders where booking_id = bid and kind = 'visit_2h' and sent_at is null;
    return;
  end if;
  if b.visit_date is null then
    delete from booking_reminders where booking_id = bid and kind = 'visit_2h' and sent_at is null;
    return;
  end if;
  t := booking_visit_at(b);
  select * into r from booking_reminders where booking_id = bid and kind = 'visit_2h';
  if t is null then
    if r.id is null then insert into booking_reminders (booking_id, kind, remind_at, skipped_reason) values (bid, 'visit_2h', null, 'bad_time');
    else update booking_reminders set remind_at = null, sent_at = null, skipped_reason = 'bad_time' where id = r.id; end if;
    return;
  end if;
  ra := t - interval '2 hours';
  if r.id is null then
    insert into booking_reminders (booking_id, kind, remind_at, skipped_reason) values (bid, 'visit_2h', ra, case when ra <= now() then 'too_late' end);
  elsif r.remind_at is distinct from ra or r.skipped_reason = 'bad_time' then
    -- 시간이 바뀌었어요 → 새 시각으로 다시 알려요 (이미 보낸 알림도 새 시각에 한 번 더)
    update booking_reminders set remind_at = ra, sent_at = null, skipped_reason = case when ra <= now() then 'too_late' end where id = r.id;
  end if;
end $$;
revoke all on function public.reminder_sync(uuid) from public, anon, authenticated;

-- 6) 트리거: 예약이 바뀔 때만 (실패해도 예약 저장은 막지 않아요)
create or replace function public.bookings_reminder_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform reminder_sync(new.id); exception when others then null; end;
  return null;
end $$;
drop trigger if exists bookings_reminder_ins on public.bookings;
create trigger bookings_reminder_ins after insert on public.bookings for each row
  when (new.status = 'confirmed') execute function public.bookings_reminder_trg();
drop trigger if exists bookings_reminder_upd on public.bookings;
create trigger bookings_reminder_upd after update of status, visit_date, visit_time, shop_id on public.bookings for each row
  when (old.status is distinct from new.status or old.visit_date is distinct from new.visit_date
        or old.visit_time is distinct from new.visit_time or old.shop_id is distinct from new.shop_id)
  execute function public.bookings_reminder_trg();

-- 테스트로 옮기거나 되돌리면 (booking_events test_on / test_off)
create or replace function public.reminder_test_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform reminder_sync(new.booking_id); exception when others then null; end;
  return null;
end $$;
drop trigger if exists booking_events_reminder on public.booking_events;
create trigger booking_events_reminder after insert on public.booking_events for each row
  when (new.action in ('test_on', 'test_off')) execute function public.reminder_test_trg();

-- 7) 보낼 때가 된 알림 보내기 (한 번에 50건까지 · 같은 예약은 한 번만)
create or replace function public.send_due_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; b bookings; s shops; th chat_threads; l text; t timestamptz; n int := 0;
  sn_ko text; sn text; addr_ko text; addr text; menu text; vd text; chat_body text; link text; payload jsonb; adm text := 'https://www.uncleday.com/admin.html#bk';
begin
  for r in select id, booking_id from booking_reminders
           where sent_at is null and skipped_reason is null and remind_at <= now()
           order by remind_at limit 50 for update skip locked loop
    begin
      select * into b from bookings where id = r.booking_id;
      if not found or b.status <> 'confirmed' or booking_is_test(b.id) then
        delete from booking_reminders where id = r.id; continue;
      end if;
      t := booking_visit_at(b);
      if t is null then update booking_reminders set skipped_reason = 'bad_time' where id = r.id; continue; end if;
      if t <= now() then update booking_reminders set skipped_reason = 'passed' where id = r.id; continue; end if;
      -- 먼저 '보냄'으로 찍어 둬요 (같은 알림이 두 번 가지 않게)
      update booking_reminders set sent_at = now() where id = r.id;
      select * into s from shops where id = b.shop_id;
      l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
      sn_ko := coalesce(s.data -> 'name' ->> 'ko', b.shop_name, '');
      sn := coalesce(s.data -> 'name' ->> l, s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', b.shop_name, '');
      addr_ko := coalesce(nullif(s.data -> 'address' ->> 'ko', ''), nullif(s.data -> 'address' ->> 'en', ''), nullif(s.data -> 'address' ->> 'vi', ''), '');
      addr := coalesce(nullif(s.data -> 'address' ->> l, ''), nullif(s.data -> 'address' ->> 'en', ''), nullif(s.data -> 'address' ->> 'ko', ''), '');
      menu := coalesce(b.menu_name, '-');
      link := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
      -- ① 슬랙 카드 (고객 연락처는 넣지 않아요)
      begin
        payload := jsonb_build_object(
          'text', '⏰ 곧 방문 · ' || slack_esc(sn_ko) || ' · ' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'MM/DD HH24:MI') || ' (베트남 시간)',
          'attachments', jsonb_build_array(jsonb_build_object('color', '#F06000', 'fallback', '곧 방문 · ' || b.code,
            'blocks', jsonb_build_array(
              jsonb_build_object('type', 'header', 'text', jsonb_build_object('type', 'plain_text', 'emoji', true, 'text', left('⏰ 곧 방문 · ' || sn_ko, 150))),
              jsonb_build_object('type', 'section', 'fields', jsonb_build_array(
                jsonb_build_object('type', 'mrkdwn', 'text', '*예약번호*' || E'\n`' || b.code || '`'),
                jsonb_build_object('type', 'mrkdwn', 'text', '*방문 (베트남 시간)*' || E'\n' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI')),
                jsonb_build_object('type', 'mrkdwn', 'text', '*업체*' || E'\n' || slack_esc(sn_ko)),
                jsonb_build_object('type', 'mrkdwn', 'text', '*메뉴 · 인원*' || E'\n' || slack_esc(menu) || ' · ' || b.people || '명'),
                jsonb_build_object('type', 'mrkdwn', 'text', '*손님*' || E'\n' || slack_esc(coalesce(nullif(btrim(b.customer_name), ''), '(이름 없음)'))),
                jsonb_build_object('type', 'mrkdwn', 'text', '*장소*' || E'\n' || slack_esc(coalesce(nullif(addr_ko, ''), '(주소 없음)'))))),
              jsonb_build_object('type', 'actions', 'elements', jsonb_build_array(jsonb_build_object('type', 'button',
                'text', jsonb_build_object('type', 'plain_text', 'emoji', true, 'text', '📅 예약관리 열기'), 'url', adm)))))));
        perform slack_send_json('reminder', payload);
      exception when others then
        perform slack_send('reminder', '⏰ 곧 방문 · ' || sn_ko || E'\n예약 ' || b.code || ' · ' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') || ' (베트남 시간) · ' || menu || ' · ' || b.people || '명 · 손님 ' || coalesce(b.customer_name, '') || E'\n' || addr_ko);
      end;
      -- ② 이 예약의 사이트 채팅방에 안내 (채팅방이 없으면 만들지 않고 건너뜀 표시)
      select * into th from chat_threads where booking_id = b.id;
      if not found then
        update booking_reminders set skipped_reason = 'no_chat' where id = r.id;
      else
        vd := chat_fmt(jsonb_populate_record(b, jsonb_build_object('lang', l)));
        chat_body := case l
          when 'en' then '⏰ Your booking is coming up (' || b.code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || case when b.people > 1 then ' guests' else ' guest' end
            || case when addr <> '' then E'\n📍 ' || addr else '' end
            || E'\nWhen you arrive, show the voucher to the shop and tap 📍 Check in. If you will be late or cannot come, please tell us here.\nVoucher: ' || link
          when 'vi' then '⏰ Sắp đến giờ hẹn của bạn (' || b.code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || E' người'
            || case when addr <> '' then E'\n📍 ' || addr else '' end
            || E'\nKhi đến, đưa phiếu đặt lịch cho cơ sở và bấm 📍 Check-in. Nếu đến trễ hoặc không thể đến, hãy nhắn cho chúng tôi tại đây.\nPhiếu đặt lịch: ' || link
          else '⏰ 방문 시간이 가까워요 (' || b.code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || '명'
            || case when addr <> '' then E'\n📍 ' || addr else '' end
            || E'\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요. 늦거나 못 가게 되면 이 채팅으로 알려 주세요.\n예약확인증: ' || link end;
        insert into chat_messages (thread_id, sender, author, body) values (th.id, 'admin', '엉클데이 (자동 안내)', left(chat_body, 2000));
        update chat_threads set last_at = now(), last_from = 'admin', last_body = left(chat_body, 200), status = 'open', admin_seen_at = now() where id = th.id;
      end if;
      n := n + 1;
    exception when others then
      -- 이 건이 실패해도 다른 예약은 계속 보내요 (실패한 건은 error 로 남겨 다시 안 보내요)
      update booking_reminders set sent_at = null, skipped_reason = 'error' where id = r.id;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.send_due_reminders() from public, anon, authenticated;

-- 8) 5분마다 부르기 (pg_cron 이 있을 때만 · 같은 이름이 있으면 덮어써요)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-reminders'); exception when others then null; end;
    perform cron.schedule('ud-reminders', '*/5 * * * *', 'select public.send_due_reminders()');
    raise notice '✅ 5분마다 도는 작업(ud-reminders)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- 9) 지금 확정돼 있고 아직 방문 전인 예약만 채워요 (예약 데이터는 안 바꿔요 · 방문 2시간 안인 예약은 too_late 로 남고 보내지 않아요)
select public.reminder_sync(id) from public.bookings where status = 'confirmed' and visit_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date;

-- 확인: 5분 작업이 등록됐는지 · 예정된 알림 수
select (select count(*) from pg_extension where extname = 'pg_cron') as pg_cron_켜짐,
       (select count(*) from pg_extension where extname = 'pg_net') as pg_net_켜짐,
       (select count(*) from public.booking_reminders where sent_at is null and skipped_reason is null) as 예정_알림,
       (select count(*) from public.booking_reminders where skipped_reason is not null) as 건너뜀;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 한 번에 붙여 넣고 Run)
--   do $$ begin perform cron.unschedule('ud-reminders'); exception when others then null; end $$;
--   drop trigger if exists bookings_reminder_ins on public.bookings;
--   drop trigger if exists bookings_reminder_upd on public.bookings;
--   drop trigger if exists booking_events_reminder on public.booking_events;
--   drop function if exists public.send_due_reminders();
--   drop function if exists public.reminder_sync(uuid);
--   drop function if exists public.bookings_reminder_trg();
--   drop function if exists public.reminder_test_trg();
--   drop function if exists public.booking_visit_at(public.bookings);
--   drop function if exists public.booking_is_test(uuid);
--   drop table if exists public.booking_reminders;
--   update public.slack_cfg set events = array(select jsonb_array_elements_text((select value -> 'slack_events' from public.settings where key = 'backup_u103'))) where id = 1;
--   alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo'];
--   delete from public.settings where key = 'backup_u103';

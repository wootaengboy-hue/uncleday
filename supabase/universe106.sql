-- ===============================================================
-- universe106: ⏰ 예약 2시간 전 알림 — 확정 즉시 발송 · 카톡 손님 문구 · 발송 실패 기록
--  · 알림의 목적은 '방문 전에 손님을 환기시키는 것'이에요
--    → 방문 2시간 안에 확정해도 건너뛰지 않아요 (방문 시각이 아직 안 지났으면 확정 즉시 보내요)
--    → 방문 시각이 이미 지났을 때만 'visit_passed' 로 건너뛰어요 (예전 too_late · passed 줄도 이 규칙으로 다시 계산해요)
--  · 슬랙 카드 맨 아래에 '📋 손님에게 보낼 문구 (복사해서 카톡으로)' 가 생겨요 (예약 언어 ko · en · vi, 나머지는 en · 예약확인증 링크 포함 · 연락처 없음)
--  · 사이트 채팅방이 없는 손님(카톡 문의)이면 카드 제목에 '카톡 손님 — 문구를 복사해 보내 주세요' 가 붙어요
--  · 보내다 실패하면 'error' + 실패 시각(failed_at)을 남겨 예약관리 화면에 빨갛게 보여요
--  · 새 함수 (관리자 로그인에서만 · is_admin): reminder_guest_text(예약) 손님 문구 · reminder_mark_manual(예약) 카톡으로 보냄 표시 · reminder_tick() 관리자 화면이 열려 있을 때 1분마다 부르는 보조 장치
--  · 시간이 바뀐 예약은 sent_at 을 비우고 새 시각에 다시 보내는 기존 동작 그대로 · 연락처는 어디에도 넣지 않아요
--  · 전제: universe103 실행 · 백업: public.backup_u106_booking_reminders (기존 알림 줄 전체) · 되돌리기는 맨 아래
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

-- 0) 백업 (처음 실행할 때만)
create table if not exists public.backup_u106_booking_reminders as select * from public.booking_reminders;
alter table public.backup_u106_booking_reminders enable row level security;

-- 1) 칸 추가: 방문 시각 · 실패 시각 · 카톡으로 직접 보낸 시각
alter table public.booking_reminders add column if not exists visit_at  timestamptz;   -- 계산에 쓴 방문 시각 (시간이 바뀌었는지 알아보려고)
alter table public.booking_reminders add column if not exists failed_at timestamptz;   -- 발송에 실패한 시각
alter table public.booking_reminders add column if not exists manual_at timestamptz;   -- 관리자가 카톡으로 직접 보냈다고 표시한 시각
update public.booking_reminders set visit_at = remind_at + interval '2 hours' where visit_at is null and remind_at is not null;
update public.booking_reminders set skipped_reason = 'visit_passed' where skipped_reason = 'passed';
drop index if exists public.booking_reminders_due_idx;
create index if not exists booking_reminders_due_idx on public.booking_reminders (remind_at) where sent_at is null and skipped_reason is null;

-- 2) 손님 문구 (슬랙 카드 · 채팅 · 복사 버튼이 모두 같은 글을 써요)
create or replace function public.reminder_text_i(b public.bookings) returns text
language plpgsql stable security definer set search_path = public as $$
declare s shops; l text; sn text; addr text; vd text; link text; code text;
begin
  select * into s from shops where id = b.shop_id;
  l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
  sn := coalesce(s.data -> 'name' ->> l, s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', b.shop_name, '');
  addr := coalesce(nullif(s.data -> 'address' ->> l, ''), nullif(s.data -> 'address' ->> 'en', ''), nullif(s.data -> 'address' ->> 'ko', ''), '');
  vd := chat_fmt(jsonb_populate_record(b, jsonb_build_object('lang', l)));
  link := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
  code := b.code;
  return case l
    when 'en' then '⏰ Your booking is coming up (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || case when b.people > 1 then ' guests' else ' guest' end
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\nWhen you arrive, show the voucher to the shop and tap 📍 Check in. If you will be late or cannot come, please tell us here.\nVoucher: ' || link
    when 'vi' then '⏰ Sắp đến giờ hẹn của bạn (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || E' người'
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\nKhi đến, đưa phiếu đặt lịch cho cơ sở và bấm 📍 Check-in. Nếu đến trễ hoặc không thể đến, hãy nhắn cho chúng tôi tại đây.\nPhiếu đặt lịch: ' || link
    else '⏰ 방문 시간이 가까워요 (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || '명'
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요. 늦거나 못 가게 되면 이 채팅으로 알려 주세요.\n예약확인증: ' || link end;
end $$;
revoke all on function public.reminder_text_i(public.bookings) from public, anon, authenticated;

-- 3) 예정 시각 계산 · 갱신 (건너뜀은 방문 시각이 이미 지났을 때만)
create or replace function public.reminder_sync(bid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; t timestamptz; ra timestamptz; r booking_reminders;
begin
  select * into b from bookings where id = bid;
  if not found then return; end if;
  if b.status <> 'confirmed' or booking_is_test(bid) or b.visit_date is null then
    delete from booking_reminders where booking_id = bid and kind = 'visit_2h' and sent_at is null;
    return;
  end if;
  t := booking_visit_at(b);
  select * into r from booking_reminders where booking_id = bid and kind = 'visit_2h';
  if t is null then
    if r.id is null then insert into booking_reminders (booking_id, kind, remind_at, visit_at, skipped_reason) values (bid, 'visit_2h', null, null, 'bad_time');
    else update booking_reminders set remind_at = null, visit_at = null, sent_at = null, failed_at = null, manual_at = null, skipped_reason = 'bad_time' where id = r.id; end if;
    return;
  end if;
  ra := t - interval '2 hours';
  if ra <= now() then ra := now(); end if;   -- 2시간 전이 이미 지났으면 지금 바로
  if r.id is null then
    insert into booking_reminders (booking_id, kind, remind_at, visit_at, skipped_reason)
      values (bid, 'visit_2h', ra, t, case when t <= now() then 'visit_passed' end);
  elsif r.visit_at is distinct from t or r.skipped_reason in ('bad_time', 'too_late', 'passed') then
    -- 시간이 바뀌었어요 (또는 예전 규칙으로 건너뛴 줄) → 새 시각으로 다시 알려요 (이미 보낸 알림도 새 시각에 한 번 더)
    update booking_reminders set remind_at = ra, visit_at = t, sent_at = null, failed_at = null, manual_at = null,
           skipped_reason = case when t <= now() then 'visit_passed' end where id = r.id;
  end if;
end $$;
revoke all on function public.reminder_sync(uuid) from public, anon, authenticated;

-- 4) 보낼 때가 된 알림 보내기 (한 번에 50건까지 · 같은 예약은 한 번만)
create or replace function public.send_due_reminders() returns int
language plpgsql security definer set search_path = public as $$
declare r record; b bookings; s shops; th chat_threads; l text; t timestamptz; n int := 0;
  sn_ko text; addr_ko text; menu text; vd text; guest text; payload jsonb; hdr text; adm text := 'https://www.uncleday.com/admin.html#bk';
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
      if t <= now() then update booking_reminders set skipped_reason = 'visit_passed' where id = r.id; continue; end if;
      -- 먼저 '보냄'으로 찍어 둬요 (같은 알림이 두 번 가지 않게)
      update booking_reminders set sent_at = now(), failed_at = null where id = r.id;
      select * into s from shops where id = b.shop_id;
      l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
      sn_ko := coalesce(s.data -> 'name' ->> 'ko', b.shop_name, '');
      addr_ko := coalesce(nullif(s.data -> 'address' ->> 'ko', ''), nullif(s.data -> 'address' ->> 'en', ''), nullif(s.data -> 'address' ->> 'vi', ''), '');
      menu := coalesce(b.menu_name, '-');
      guest := reminder_text_i(b);
      select * into th from chat_threads where booking_id = b.id;
      hdr := '⏰ 곧 방문 · ' || left(sn_ko, 60) || case when th.id is null then ' · 카톡 손님 — 문구를 복사해 보내 주세요' else '' end;
      -- ① 슬랙 카드 (고객 연락처는 넣지 않아요 · 맨 아래에 손님에게 보낼 문구)
      begin
        payload := jsonb_build_object(
          'text', hdr || ' · ' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'MM/DD HH24:MI') || ' (베트남 시간)',
          'attachments', jsonb_build_array(jsonb_build_object('color', '#F06000', 'fallback', '곧 방문 · ' || b.code,
            'blocks', jsonb_build_array(
              jsonb_build_object('type', 'header', 'text', jsonb_build_object('type', 'plain_text', 'emoji', true, 'text', left(hdr, 150))),
              jsonb_build_object('type', 'section', 'fields', jsonb_build_array(
                jsonb_build_object('type', 'mrkdwn', 'text', '*예약번호*' || E'\n`' || b.code || '`'),
                jsonb_build_object('type', 'mrkdwn', 'text', '*방문 (베트남 시간)*' || E'\n' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI')),
                jsonb_build_object('type', 'mrkdwn', 'text', '*업체*' || E'\n' || slack_esc(sn_ko)),
                jsonb_build_object('type', 'mrkdwn', 'text', '*메뉴 · 인원*' || E'\n' || slack_esc(menu) || ' · ' || b.people || '명'),
                jsonb_build_object('type', 'mrkdwn', 'text', '*손님*' || E'\n' || slack_esc(coalesce(nullif(btrim(b.customer_name), ''), '(이름 없음)'))),
                jsonb_build_object('type', 'mrkdwn', 'text', '*장소*' || E'\n' || slack_esc(coalesce(nullif(addr_ko, ''), '(주소 없음)'))))),
              jsonb_build_object('type', 'section', 'text', jsonb_build_object('type', 'mrkdwn',
                'text', left('*📋 손님에게 보낼 문구 (복사해서 카톡으로)*' || E'\n```' || slack_esc(guest) || '```', 2900))),
              jsonb_build_object('type', 'actions', 'elements', jsonb_build_array(jsonb_build_object('type', 'button',
                'text', jsonb_build_object('type', 'plain_text', 'emoji', true, 'text', '📅 예약관리 열기'), 'url', adm)))))));
        perform slack_send_json('reminder', payload);
      exception when others then
        perform slack_send('reminder', hdr || E'\n예약 ' || b.code || ' · ' || to_char(t at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD HH24:MI') || ' (베트남 시간) · ' || menu || ' · ' || b.people || '명 · 손님 ' || coalesce(b.customer_name, '') || E'\n' || addr_ko || E'\n\n📋 손님에게 보낼 문구\n' || guest);
      end;
      -- ② 이 예약의 사이트 채팅방에 안내 (채팅방이 없으면 만들지 않고 no_chat 표시)
      if th.id is null then
        update booking_reminders set skipped_reason = 'no_chat' where id = r.id;
      else
        insert into chat_messages (thread_id, sender, author, body) values (th.id, 'admin', '엉클데이 (자동 안내)', left(guest, 2000));
        update chat_threads set last_at = now(), last_from = 'admin', last_body = left(guest, 200), status = 'open', admin_seen_at = now() where id = th.id;
      end if;
      n := n + 1;
    exception when others then
      -- 이 건이 실패해도 다른 예약은 계속 보내요 (실패한 건은 error + 실패 시각을 남겨 다시 안 보내요 · 화면에 빨갛게 보여요)
      update booking_reminders set sent_at = null, skipped_reason = 'error', failed_at = now() where id = r.id;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.send_due_reminders() from public, anon, authenticated;

-- 5) 트리거: 예약이 바뀌면 예정 시각을 다시 계산하고, 지금 보낼 때가 된 알림이면 바로 보내요 (실패해도 예약 저장은 막지 않아요)
create or replace function public.bookings_reminder_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform reminder_sync(new.id); exception when others then null; end;
  begin
    if exists (select 1 from booking_reminders where booking_id = new.id and sent_at is null and skipped_reason is null and remind_at <= now()) then
      perform send_due_reminders();
    end if;
  exception when others then null; end;
  return null;
end $$;
create or replace function public.reminder_test_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform reminder_sync(new.booking_id); exception when others then null; end;
  begin
    if exists (select 1 from booking_reminders where booking_id = new.booking_id and sent_at is null and skipped_reason is null and remind_at <= now()) then
      perform send_due_reminders();
    end if;
  exception when others then null; end;
  return null;
end $$;

-- 6) 관리자 화면용 함수 (관리자 로그인에서만)
create or replace function public.reminder_guest_text(bid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into b from bookings where id = bid;
  if not found then return null; end if;
  return reminder_text_i(b);
end $$;
revoke all on function public.reminder_guest_text(uuid) from public, anon;
grant execute on function public.reminder_guest_text(uuid) to authenticated;

create or replace function public.reminder_mark_manual(bid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into b from bookings where id = bid;
  if not found then return; end if;
  insert into booking_reminders (booking_id, kind, remind_at, visit_at, sent_at, manual_at)
    values (bid, 'visit_2h', now(), booking_visit_at(b), now(), now())
  on conflict (booking_id, kind) do update
    set sent_at = coalesce(booking_reminders.sent_at, now()), manual_at = now(), skipped_reason = null, failed_at = null,
        visit_at = coalesce(booking_reminders.visit_at, booking_visit_at(b));
  insert into booking_events (booking_id, actor, action, detail)
    values (bid, coalesce(nullif(auth.jwt() ->> 'email', ''), 'admin'), 'reminder_manual', '{}'::jsonb);
end $$;
revoke all on function public.reminder_mark_manual(uuid) from public, anon;
grant execute on function public.reminder_mark_manual(uuid) to authenticated;

-- 보조 장치: pg_cron 이 안 돌 때를 대비해, 관리자 화면이 열려 있으면 1분마다 부르는 함수 (같은 예약은 두 번 안 나가요)
create or replace function public.reminder_tick() returns int
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  return send_due_reminders();
end $$;
revoke all on function public.reminder_tick() from public, anon;
grant execute on function public.reminder_tick() to authenticated;

-- 7) 5분마다 부르기 (pg_cron 이 있을 때만 · 같은 이름이 있으면 덮어써요)
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-reminders'); exception when others then null; end;
    perform cron.schedule('ud-reminders', '*/5 * * * *', 'select public.send_due_reminders()');
    raise notice '✅ 5분마다 도는 작업(ud-reminders)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요 (그동안은 관리자 화면이 열려 있을 때 1분마다 보내요)';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- 8) 예전 규칙(too_late · passed · bad_time)으로 남은 줄과 앞으로 올 확정 예약을 새 규칙으로 다시 계산해요 (예약 데이터는 안 바꿔요)
--    방문 시각이 아직 안 지났다면 '지금 보낼 알림'이 되고, 5분 작업(또는 관리자 화면)이 바로 보내요
select public.reminder_sync(id) from public.bookings
 where status = 'confirmed' and visit_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 1;

-- 확인: 작업 등록 여부 · 보낼 알림 수
select (select count(*) from pg_extension where extname = 'pg_cron') as pg_cron_켜짐,
       (select count(*) from public.booking_reminders where sent_at is null and skipped_reason is null and remind_at <= now()) as 지금_보낼_알림,
       (select count(*) from public.booking_reminders where sent_at is null and skipped_reason is null and remind_at > now()) as 예정_알림,
       (select count(*) from public.booking_reminders where skipped_reason = 'visit_passed') as 방문시각_지나_건너뜀;

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 새 규칙 전으로: universe103 파일을 다시 실행하면 함수 · 트리거가 예전 규칙으로 돌아가요)
--   drop function if exists public.reminder_tick();
--   drop function if exists public.reminder_mark_manual(uuid);
--   drop function if exists public.reminder_guest_text(uuid);
--   drop function if exists public.reminder_text_i(public.bookings);
--   (universe103.sql 을 한 번 더 실행)
--   update public.booking_reminders r set remind_at = b.remind_at, sent_at = b.sent_at, skipped_reason = b.skipped_reason
--     from public.backup_u106_booking_reminders b where r.id = b.id;
--   alter table public.booking_reminders drop column if exists visit_at, drop column if exists failed_at, drop column if exists manual_at;
--   drop table if exists public.backup_u106_booking_reminders;

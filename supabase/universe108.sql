-- ===============================================================
-- universe108: 🙋 방문 확인 질문 — 손님이 '다녀왔어요' · '가지 못했어요' 를 알려요
--  · 방문 시각 + 30분이 지난 확정 예약의 예약확인증(booking.html)에 '방문하셨나요?' 상자가 떠요
--    (이미 있는 '다녀왔어요' = customer_action 'visited' 를 그대로 쓰고, '가지 못했어요' = 'not_visited' 를 더해요)
--  · '가지 못했어요' 는 예약 상태를 바꾸지 않고 booking_events 에 customer_not_visited 로 기록만 해요 (한 번만)
--    예약 상태(확정 · 방문 완료)는 자동으로 안 바뀌어요 · 관리자가 확인하고 처리해요
--  · 손님이 누르면 슬랙 '🙋 손님 행동' 으로 알려요 (방문했어요 / 못 갔어요 + 예약번호) · slack_booking_ev 문구만 고쳐요
--  · 새 함수: booking_visit_state(손님 링크) 손님 화면용 · booking_visit_check() 관리자용 '방문 확인 필요' 목록
--    · visit_check_text(예약) 손님에게 보낼 문구 · visit_check_mark(예약, 방법) '보냄' 표시 · visit_check_chat(예약) 사이트 채팅방에 보내기 (누를 때만)
--  · 문구는 ko · en · vi (나머지는 en) · 연락처 · 가격 · 시간 약속 문구 없음 · 자동 발송 없음
--  · 전제: universe103 (booking_is_test · booking_visit_at) · universe97 (customer_action · slack_booking_ev) · chat_fmt
--  · 백업: settings.backup_u108 (바꾸기 전 customer_action · slack_booking_ev 정의) · 되돌리기는 맨 아래
-- Supabase → SQL Editor 에 붙여 넣고 Run (여러 번 실행해도 괜찮아요)
-- ===============================================================

-- 0) 백업 (처음 실행할 때만)
insert into public.settings (key, value)
select 'backup_u108', jsonb_build_object(
  'customer_action', pg_get_functiondef('public.customer_action(text,text,int)'::regprocedure),
  'slack_booking_ev', pg_get_functiondef('public.slack_booking_ev()'::regprocedure))
on conflict (key) do nothing;

-- 1) 손님 화면 요청: 'not_visited' (가지 못했어요) 를 받아요
create or replace function public.customer_action(t text, action text, pick int default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; o jsonb;
begin
  perform set_config('app.actor', '손님', true);
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then raise exception '예약을 찾을 수 없어요'; end if;
  if action = 'visited' then
    if b.customer_visit_at is null then
      update bookings set customer_visit_at = now() where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_visited', '{}');
    end if;
  elsif action = 'not_visited' then   -- 손님이 '가지 못했어요'를 누름 (예약 상태는 바꾸지 않고 기록만 · 한 번만)
    if b.status = 'confirmed' and b.customer_visit_at is null
       and not exists (select 1 from booking_events e where e.booking_id = b.id and e.action = 'customer_not_visited') then
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_not_visited', '{}');
    end if;
  elsif action = 'cancel' then
    if b.status not in ('requested', 'shop_ok', 'confirmed', 'rejected', 'reschedule') then raise exception '이미 처리된 예약이라 취소할 수 없어요. 상담으로 문의해 주세요'; end if;
    -- 바로 취소하지 않아요: '취소 요청 중'으로 두고 관리자가 확정하거나 거절해요
    if b.cancel_req_at is null then
      update bookings set cancel_req_at = now(), cancel_denied_at = null where id = b.id;
      insert into booking_events (booking_id, action, detail) values (b.id, 'cancel_requested', '{}');
    end if;
  elsif action = 'kakao' then   -- 손님이 '카톡으로 확정 받기'를 누름 (채널 채팅방이 생겼을 가능성)
    if not exists (select 1 from booking_events e where e.booking_id = b.id and e.action = 'customer_kakao') then
      insert into booking_events (booking_id, action, detail) values (b.id, 'customer_kakao', '{}');
    end if;
  elsif action = 'pick' then
    if b.status <> 'reschedule' then raise exception '지금은 시간을 바꿀 수 없어요. 상담으로 문의해 주세요'; end if;
    o := b.offer_times -> pick;
    if o is null then raise exception '고른 시간을 찾을 수 없어요'; end if;
    update bookings set visit_date = (o ->> 'date')::date, visit_time = o ->> 'time', status = 'requested',
      sent_to_shop_at = null, shop_replied_at = null, change_count = change_count + 1,
      offer_times = '[]'::jsonb, proposed_times = '[]'::jsonb
    where id = b.id;
  else
    raise exception '알 수 없는 요청이에요';
  end if;
  return booking_for_customer(t);
end $$;

-- 2) 슬랙 문구: '방문했어요' · '못 갔어요' (손님 행동 채널)
create or replace function public.slack_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; head text; ev text; m text; st text;
begin
  select * into b from bookings where id = new.booking_id;
  if b is null then return new; end if;
  head := '`' || b.code || '` *' || coalesce(b.shop_name, '업체 미정') || '* · ' || coalesce(to_char(b.visit_date, 'MM/DD'), '날짜 미정')
          || coalesce(' ' || b.visit_time, '') || ' · ' || b.people || '명';
  st := case new.detail -> 'status' ->> 1 when 'confirmed' then '✅ 확정' when 'rejected' then '❌ 불가' when 'visited' then '🙌 방문 완료'
        when 'cancelled' then '🚫 취소' when 'noshow' then '👻 노쇼' when 'settled' then '💰 정산 완료' when 'requested' then '📥 업체 확인 대기로' when 'shop_ok' then '👍 가능 (엉클데이 확정 대기)' when 'reschedule' then '🔁 시간 변경 안내' else null end;
  if new.action = 'created' then
    ev := 'booking'; m := '📅 새 예약' || case when new.actor = '손님' then ' (사이트에서 손님이 직접)' else ' (' || nick(new.actor) || ' 등록)' end || E'\n' || head;
  elsif new.actor = '업체' then
    ev := 'shop';
    if new.action = 'shop_memo' then m := '🏪 업체 메모: ' || coalesce(new.detail ->> 'memo', '') || E'\n' || head;
    elsif st is not null then m := '🏪 업체가 링크로 답했어요: ' || st || coalesce(' · 결제 ' || slack_money(b.paid_amount), '') || E'\n' || head;
    else return new; end if;
  elsif new.actor = '손님' then
    ev := 'customer';
    if new.action = 'cancel_requested' then m := '🙏 손님이 취소를 요청했어요 · 관리자에서 확정 또는 거절해 주세요' || E'\n' || head;
    elsif new.action = 'customer_visited' then m := '🙋 손님이 방문했다고 알려 왔어요 ("다녀왔어요")' || E'\n' || head;
    elsif new.action = 'customer_not_visited' then m := '🙋 손님이 "가지 못했어요"를 눌렀어요 · 예약 상태는 확정 그대로예요 · 관리자에서 확인해 주세요' || E'\n' || head;
    elsif st is not null then m := '🙋 손님: ' || st || E'\n' || head;
    else return new; end if;
  else
    return new;   -- 관리자가 바꾼 건 보내지 않아요 (본인이 한 일)
  end if;
  perform slack_send(ev, m || E'\n<https://www.uncleday.com/admin.html|관리자에서 보기>');
  return new;
end $$;

-- 3) 손님 화면용: 이 예약에서 '가지 못했어요' 를 눌렀는지 (테스트 예약이면 test = true → 질문 상자를 안 보여요)
create or replace function public.booking_visit_state(t text) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare b bookings;
begin
  select * into b from bookings where customer_token = t;
  if not found or t is null or length(t) < 20 then return null; end if;
  return jsonb_build_object(
    'visited_at', b.customer_visit_at,
    'novisit_at', (select min(e.at) from booking_events e where e.booking_id = b.id and e.action = 'customer_not_visited'),
    'test', booking_is_test(b.id));
end $$;
revoke all on function public.booking_visit_state(text) from public;
grant execute on function public.booking_visit_state(text) to anon, authenticated;

-- 4) 손님에게 보낼 문구 (예약 언어 ko · en · vi, 나머지는 en · 예약확인증 링크 · 연락처 없음)
create or replace function public.visit_check_text_i(b public.bookings) returns text
language plpgsql stable security definer set search_path = public as $$
declare s shops; l text; sn text; vd text; link text;
begin
  select * into s from shops where id = b.shop_id;
  l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
  sn := coalesce(s.data -> 'name' ->> l, s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', b.shop_name, '');
  vd := chat_fmt(jsonb_populate_record(b, jsonb_build_object('lang', l)));
  link := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
  return case l
    when 'en' then 'Hello, this is Uncle Day. Did you visit ' || sn || ' for your booking on ' || vd || E'? Please tap "I visited" or "I couldn\'t go" on your booking voucher.\n' || link
    when 'vi' then 'Xin chào, đây là Uncle Day. Bạn đã đến ' || sn || ' theo lịch hẹn ' || vd || E' chưa? Vui lòng bấm "Tôi đã ghé" hoặc "Tôi không đến được" trong phiếu đặt lịch.\n' || link
    else '안녕하세요, 엉클데이입니다. ' || sn || ' ' || vd || E' 예약 방문하셨나요? 예약확인증에서 ''다녀왔어요'' 또는 ''가지 못했어요''를 눌러 주세요.\n' || link end;
end $$;
revoke all on function public.visit_check_text_i(public.bookings) from public, anon, authenticated;

create or replace function public.visit_check_text(bid uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare b bookings;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into b from bookings where id = bid;
  if not found then return null; end if;
  return visit_check_text_i(b);
end $$;
revoke all on function public.visit_check_text(uuid) from public, anon;
grant execute on function public.visit_check_text(uuid) to authenticated;

-- 5) 관리자용 '방문 확인' 목록: 확정 · 방문 시각 + 30분 지남 · 손님이 방문 확인 안 함 · 테스트 아님
--    state = need (아직 응답 없음) | not_visited (손님이 '가지 못했어요') · sent_at = 문구를 보냈다고 표시한 가장 나중 시각 · has_chat = 사이트 채팅방이 있는지
create or replace function public.booking_visit_check() returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb := '{}'::jsonb; b bookings; t timestamptz; nv timestamptz;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  for b in select * from bookings where status = 'confirmed' and customer_visit_at is null and visit_date is not null
                  and visit_date >= (now() at time zone 'Asia/Ho_Chi_Minh')::date - 60 loop
    t := booking_visit_at(b);
    continue when t is null or t + interval '30 minutes' > now() or booking_is_test(b.id);
    nv := (select min(e.at) from booking_events e where e.booking_id = b.id and e.action = 'customer_not_visited');
    r := r || jsonb_build_object(b.id::text, jsonb_build_object(
      'state', case when nv is not null then 'not_visited' else 'need' end,
      'at', nv,
      'sent_at', (select max(e.at) from booking_events e where e.booking_id = b.id and e.action = 'visit_check_sent'),
      'has_chat', exists (select 1 from chat_threads c where c.booking_id = b.id)));
  end loop;
  return r;
end $$;
revoke all on function public.booking_visit_check() from public, anon;
grant execute on function public.booking_visit_check() to authenticated;

-- 6) '보냄' 표시 (카톡 · 전화로 직접 보냈을 때 · 실제 발송은 하지 않아요)
create or replace function public.visit_check_mark(bid uuid, via text default 'manual') returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if not exists (select 1 from bookings where id = bid) then return; end if;
  insert into booking_events (booking_id, actor, action, detail)
    values (bid, coalesce(nullif(auth.jwt() ->> 'email', ''), 'admin'), 'visit_check_sent', jsonb_build_object('via', case when via = 'chat' then 'chat' else 'manual' end));
end $$;
revoke all on function public.visit_check_mark(uuid, text) from public, anon;
grant execute on function public.visit_check_mark(uuid, text) to authenticated;

-- 7) 사이트 채팅방에 보내기 (관리자가 누를 때만 · 채팅방이 없으면 보내지 않고 오류)
create or replace function public.visit_check_chat(bid uuid) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; th chat_threads; body text;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  select * into b from bookings where id = bid;
  if not found then raise exception 'no booking'; end if;
  select * into th from chat_threads where booking_id = b.id order by last_at desc nulls last limit 1;
  if not found then raise exception 'no_chat'; end if;
  body := visit_check_text_i(b);
  insert into chat_messages (thread_id, sender, author, body) values (th.id, 'admin', '엉클데이', left(body, 2000));
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(body, 200), status = 'open', admin_seen_at = now() where id = th.id;
  perform visit_check_mark(bid, 'chat');
end $$;
revoke all on function public.visit_check_chat(uuid) from public, anon;
grant execute on function public.visit_check_chat(uuid) to authenticated;

-- 확인: 함수 6개가 있으면 돼요
select count(*) as 함수_개수 from pg_proc where proname in ('booking_visit_state', 'visit_check_text', 'booking_visit_check', 'visit_check_mark', 'visit_check_chat', 'visit_check_text_i');

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 한 번에 붙여 넣고 Run)
--   drop function if exists public.visit_check_chat(uuid);
--   drop function if exists public.visit_check_mark(uuid, text);
--   drop function if exists public.booking_visit_check();
--   drop function if exists public.visit_check_text(uuid);
--   drop function if exists public.visit_check_text_i(public.bookings);
--   drop function if exists public.booking_visit_state(text);
--   do $$ begin execute (select value ->> 'customer_action' from public.settings where key = 'backup_u108'); execute (select value ->> 'slack_booking_ev' from public.settings where key = 'backup_u108'); end $$;
--   delete from public.settings where key = 'backup_u108';

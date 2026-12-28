-- ===============================================================
-- universe162: 링크 미리보기 이미지를 상황별로 (2026-12-28)
--  · 한국어 안내 링크만 상황별 입구 주소로 바뀌어요: 방문 2시간 전 = booking-near.html · 방문 확인 = booking-visit.html · 확정 뒤 일정 변경 = booking-changed.html
--    (영어 · 베트남어 안내는 예전 booking.html?v=2# 그대로 · 열쇠는 # 뒤라 서버에 안 가요)
--  · 함수 문구 · 링크만 바꿔요 (표 · 데이터 변경 없음) · 여러 번 실행해도 같아요 · 연락처 · 개인정보 없음
--  · 가장 최근 정의(universe107 · universe108 · universe98)에서 링크 한 줄만 바꾼 것이에요
--  · 되돌리기: universe107.sql 의 reminder_text_i · universe108.sql 의 visit_check_text_i · universe98.sql 의 bookings_changed 함수 정의를 다시 실행
-- ===============================================================

create or replace function public.reminder_text_i(b public.bookings) returns text
language plpgsql stable security definer set search_path = public as $$
declare s shops; l text; sn text; addr text; vd text; link text; code text;
begin
  select * into s from shops where id = b.shop_id;
  l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
  sn := coalesce(s.data -> 'name' ->> l, s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', b.shop_name, '');
  addr := coalesce(nullif(s.data -> 'address' ->> l, ''), nullif(s.data -> 'address' ->> 'en', ''), nullif(s.data -> 'address' ->> 'ko', ''), '');
  vd := chat_fmt(jsonb_populate_record(b, jsonb_build_object('lang', l)));
  link := case when l = 'ko' then 'https://www.uncleday.com/booking-near.html#' else 'https://www.uncleday.com/booking.html?v=2#' end || b.customer_token;
  code := b.code;
  return case l
    when 'en' then '⏰ Your booking is coming up (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || case when b.people > 1 then ' guests' else ' guest' end
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\nWhen you arrive, tap 📍 Check in. If you will be late or cannot come, please tell us here.\nVoucher: ' || link
    when 'vi' then '⏰ Sắp đến giờ hẹn của bạn (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || E' người'
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\nKhi đến, bấm 📍 Check-in. Nếu đến trễ hoặc không thể đến, hãy nhắn cho chúng tôi tại đây.\nPhiếu đặt lịch: ' || link
    else '⏰ 방문 시간이 가까워요 (' || code || E')\n' || sn || ' · ' || vd || ' · ' || b.people || '명'
      || case when addr <> '' then E'\n📍 ' || addr else '' end
      || E'\n도착하면 📍 체크인을 눌러 주세요. 늦거나 못 가게 되면 이 채팅으로 알려 주세요.\n예약확인증: ' || link end;
end $$;
revoke all on function public.reminder_text_i(public.bookings) from public, anon, authenticated;

create or replace function public.visit_check_text_i(b public.bookings) returns text
language plpgsql stable security definer set search_path = public as $$
declare s shops; l text; sn text; vd text; link text;
begin
  select * into s from shops where id = b.shop_id;
  l := case when b.lang in ('ko', 'en', 'vi') then b.lang else 'en' end;
  sn := coalesce(s.data -> 'name' ->> l, s.data -> 'name' ->> 'en', s.data -> 'name' ->> 'ko', b.shop_name, '');
  vd := chat_fmt(jsonb_populate_record(b, jsonb_build_object('lang', l)));
  link := case when l = 'ko' then 'https://www.uncleday.com/booking-visit.html#' else 'https://www.uncleday.com/booking.html?v=2#' end || b.customer_token;
  return case l
    when 'en' then 'Hello, this is Uncle Day. Did you visit ' || sn || ' for your booking on ' || vd || E'? Please tap "I visited" or "I couldn\'t go" on your booking voucher.\n' || link
    when 'vi' then 'Xin chào, đây là Uncle Day. Bạn đã đến ' || sn || ' theo lịch hẹn ' || vd || E' chưa? Vui lòng bấm "Tôi đã ghé" hoặc "Tôi không đến được" trong phiếu đặt lịch.\n' || link
    else '안녕하세요, 엉클데이입니다. ' || sn || ' ' || vd || E' 예약 방문하셨나요? 예약확인증에서 ''다녀왔어요'' 또는 ''가지 못했어요''를 눌러 주세요.\n' || link end;
end $$;
revoke all on function public.visit_check_text_i(public.bookings) from public, anon, authenticated;

create or replace function public.bookings_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare l text := coalesce(new.lang, 'ko'); d text; link text := case when coalesce(new.lang, 'ko') = 'ko' then 'https://www.uncleday.com/booking-changed.html#' else 'https://www.uncleday.com/booking.html?v=2#' end || new.customer_token; m text;
begin
  begin
    d := chat_fmt(new);
    m := case l
      when 'en' then '🔁 Your booking has been changed (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E' guest(s)\n' || link
      when 'vi' then '🔁 Lịch hẹn đã được thay đổi (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E' người\n' || link
      else '🔁 예약이 변경됐어요 (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E'명\n' || link end;
    perform chat_post_booking(new.id, m);
  exception when others then null;   -- 채팅이 안 돼도 예약 변경은 막지 않아요
  end;
  return null;
end $$;

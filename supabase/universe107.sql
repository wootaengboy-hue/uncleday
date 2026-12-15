-- ===============================================================
-- universe107: ⏰ 2시간 전 알림 문구에서 '예약확인증을 업체에 보여 주고' 를 뺐어요 (2026-12-15)
--  · 슬랙 카드의 손님 문구 · 사이트 채팅 안내 · [📋 손님 문구 복사] 가 모두 같은 함수(reminder_text_i)를 써서 한 번에 바뀌어요
--  · 이제 '도착하면 📍 체크인을 눌러 주세요. 늦거나 못 가게 되면 …' (영어 · 베트남어도 같은 뜻) · 예약확인증 링크는 그대로
--  · 함수 문구만 바꿔요 (표 · 데이터 변경 없음) · 여러 번 실행해도 괜찮아요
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
  link := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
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

-- 되돌리기: universe106.sql 의 '2) 손님 문구' 부분(create or replace function public.reminder_text_i …)을 다시 실행하면 예전 문구로 돌아가요

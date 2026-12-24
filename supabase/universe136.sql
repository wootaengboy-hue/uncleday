-- universe136: 예약 확정 채팅 안내에 방문 안내 한 줄 (예약자명 '엉클데이') · chat_booking_msg 의 'confirmed' 문구만 바뀜
-- 연락처 · 개인정보 없음 · 표 · 데이터는 안 바뀜 (함수 하나만 다시 정의)
-- 두 번 실행해도 같음 · 백업: 아래 되돌리기는 universe124.sql 의 같은 함수 정의를 다시 실행하면 돼요
create or replace function public.chat_booking_msg(b public.bookings, kind text) returns text
language plpgsql stable set search_path = public as $$
declare l text := case when b.lang is null or b.lang in ('ko', 'vi') then coalesce(b.lang, 'ko') else 'en' end; link text := 'https://www.uncleday.com/booking.html?v=2#' || b.customer_token;
        sv jsonb := coalesce((select data -> 'survey' from shops where id = b.shop_id),
                                case when b.shop_id is null or not exists (select 1 from shops where id = b.shop_id) then
                                  jsonb_build_object('on', coalesce(b.survey ->> 'on', 'false'), 'req', coalesce(b.survey ->> 'req', 'false')) end); svl text := '';
        d text := chat_fmt(b); s text := coalesce(b.shop_name, ''); offers text;
begin
  select string_agg(x.n::text || ') ' ||
           chat_fmt(jsonb_populate_record(b, jsonb_build_object('visit_date', x.o ->> 'date', 'visit_time', x.o ->> 'time'))), E'\n' order by x.n)
    into offers from jsonb_array_elements(coalesce(b.offer_times, '[]'::jsonb)) with ordinality as x(o, n);
  if kind = 'new' then return case l
    when 'en' then '📥 We got your booking request (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWe''re checking with the shop now and will confirm shortly. Ask us anything here.'
    when 'vi' then '📥 Đã nhận yêu cầu đặt lịch (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nChúng tôi đang kiểm tra với cơ sở và sẽ sớm xác nhận. Có câu hỏi cứ nhắn tại đây.'
    else '📥 예약 요청을 받았어요 (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n업체에 바로 확인하고 신속하게 확정 안내드릴게요. 궁금한 점은 여기로 편하게 물어보세요.' end;
  elsif kind = 'confirmed' then
    -- 📋 시술 전 질문이 켜진 가게면 한 줄 더 (universe37)
    if coalesce(sv ->> 'on', 'true') <> 'false' then
      svl := case l when 'en' then E'\n📋 Please fill in the short pre-visit questions (allergies etc.) on your voucher' || case when sv ->> 'req' = 'true' then ' — the shop needs them before your visit.' else '.' end
                    when 'vi' then E'\n📋 Vui lòng trả lời vài câu hỏi trước khi đến (dị ứng…) trong phiếu' || case when sv ->> 'req' = 'true' then ' — cơ sở cần trước khi bạn đến.' else '.' end
                    else E'\n📋 예약확인증에서 방문 전 질문(알레르기 등)을 작성해 주세요' || case when sv ->> 'req' = 'true' then ' — 가게에서 방문 전에 꼭 필요하다고 해요.' else '.' end end;
    end if;
    return (case l
    when 'en' then '✅ Your booking is confirmed! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' guest(s)\nWhen you arrive, please tell the staff the booking name is “엉클데이”.\nShow your voucher and tap 📍 Check in.\n' || link
    when 'vi' then '✅ Lịch hẹn đã được xác nhận! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E' người\nKhi đến, vui lòng nói với nhân viên tên đặt lịch là “엉클데이”.\nĐưa phiếu và bấm 📍 Check-in.\n' || link
    else '✅ 예약이 확정됐어요! (' || b.code || E')\n' || s || ' · ' || d || ' · ' || b.people || E'명\n방문하셔서 직원에게 예약자명 ''엉클데이''라고 말씀해 주시면 됩니다.\n도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요.\n' || link end) || svl;
  elsif kind = 'reschedule' then return case l
    when 'en' then '🔁 Sorry, the shop can''t take ' || d || E' 🙏\nAvailable times:\n' || coalesce(offers, '-') || E'\nTap the one you want on your voucher, or reply here.\n' || link
    when 'vi' then '🔁 Xin lỗi, cơ sở không nhận được ' || d || E' 🙏\nGiờ có thể nhận:\n' || coalesce(offers, '-') || E'\nBấm chọn giờ trong phiếu hoặc trả lời tại đây.\n' || link
    else '🔁 요청하신 ' || d || E'은 업체 사정으로 어려워요 🙏\n가능한 시간:\n' || coalesce(offers, '-') || E'\n예약확인증에서 원하는 시간을 누르시거나 여기로 답해 주세요.\n' || link end;
  elsif kind = 'moved' then return case l
    when 'en' then '🔁 We got your new time: ' || d || '. We''re checking with the shop again.'
    when 'vi' then '🔁 Đã nhận giờ mới: ' || d || '. Chúng tôi đang kiểm tra lại với cơ sở.'
    else '🔁 ' || d || '(으)로 변경 요청을 받았어요. 업체에 다시 확인할게요.' end;
  elsif kind = 'cancelled' then return case l
    when 'en' then 'Your booking ' || b.code || ' has been cancelled. If you''d like another date, just tell us here.'
    when 'vi' then 'Lịch hẹn ' || b.code || ' đã được hủy. Nếu muốn đặt ngày khác, hãy nhắn cho chúng tôi.'
    else '예약 ' || b.code || '이(가) 취소됐어요. 다른 날짜로 다시 예약하고 싶으시면 여기로 말씀해 주세요.' end;
  end if;
  return null;
end $$;

-- 되돌리기 (필요할 때만): supabase/universe124.sql 의 chat_booking_msg 정의를 다시 실행

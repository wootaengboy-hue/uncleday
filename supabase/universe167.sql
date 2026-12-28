-- ===============================================================
-- universe167: 사이트 채팅 자동 안내(접수 · 확정 · 시간 변경 안내)의 링크도 상황별 미리보기 입구 주소로 (2026-12-28)
--  · 한국어 예약만: 접수 = booking-requested.html · 확정 = booking-confirmed.html · 시간 변경 안내 = booking-offer.html
--    (영어 · 베트남어 예약, 취소 · 새 시간 받음 안내는 그대로 · 열쇠는 # 뒤라 서버에 안 가요)
--  · chat_booking_msg 의 지금 정의(universe136 이후)를 읽어 링크 한 줄만 끼워 넣어요 · 표 · 데이터는 안 바뀌어요 · 연락처 · 개인정보 없음
--  · 백업: settings.backup_u167 · 두 번 실행해도 한 번만 바뀌어요
-- ===============================================================

insert into public.settings (key, value)
select 'backup_u167', jsonb_build_object('chat_booking_msg', pg_get_functiondef('public.chat_booking_msg(public.bookings,text)'::regprocedure))
on conflict (key) do nothing;

do $$
declare def text := pg_get_functiondef('public.chat_booking_msg(public.bookings,text)'::regprocedure);
        ins text;
begin
  if position($m$kind in ('new', 'confirmed', 'reschedule')$m$ in def) > 0 then return; end if;   -- 이미 바뀜
  if position('booking.html?v=2#' in def) = 0 or def !~* E'\\nbegin[ \\t]*\\r?\\n' or position('kind' in def) = 0 then
    raise exception 'chat_booking_msg 정의가 예상과 달라요 (바꾸지 않았어요)';
  end if;
  -- kind 가 new · confirmed · reschedule 이 아닐 때(취소 · 새 시간 받음)는 case 가 null 이 되어 링크가 null → 옛 링크를 그대로 쓰게 보호
  ins := E'begin\n  if l = ''ko'' and kind in (''new'', ''confirmed'', ''reschedule'') then link := ''https://www.uncleday.com/booking-'' || case kind when ''new'' then ''requested'' when ''confirmed'' then ''confirmed'' else ''offer'' end || ''.html#'' || b.customer_token; end if;\n';
  execute regexp_replace(def, E'\\nbegin[ \\t]*\\r?\\n', E'\n' || ins, 'i');   -- 처음 나오는 begin(본문 시작) 한 곳만
end $$;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  do $$ begin execute (select value ->> 'chat_booking_msg' from public.settings where key = 'backup_u167'); end $$;
--  delete from public.settings where key = 'backup_u167';

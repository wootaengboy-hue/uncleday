-- universe184 · 손님이 채팅에서 실제로 쓰는 말을 관리자 화면이 읽게 (예약 언어를 정할 때 쓰려고)
--  · chat_threads.lang 은 손님이 채팅을 연 사이트 화면 언어예요 (영어로 쓰는 손님도 한국어 화면에서 열면 'ko')
--  · chat_messages.src_lang 은 손님 글에서 감지한 말이라서, 마지막 손님 글의 src_lang 을 '손님 말'로 써요
--  · 새 함수 둘만 더해요 (표 · 기존 데이터는 안 바꿔요 · 백업할 데이터 없음 · 읽기 전용 · 관리자만)
-- 되돌리기: drop function if exists public.chat_guest_langs(uuid[]); drop function if exists public.booking_guest_lang(uuid);

-- 대화마다 손님 말: { "<thread id>": "en", ... }  (감지한 말이 없는 대화는 빠져요)
create or replace function public.chat_guest_langs(p_threads uuid[]) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare r jsonb;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select coalesce(jsonb_object_agg(thread_id::text, src_lang), '{}'::jsonb) into r
    from (select distinct on (thread_id) thread_id, src_lang
            from chat_messages
           where thread_id = any(p_threads) and sender = 'guest' and nullif(src_lang, '') is not null
           order by thread_id, id desc) x;
  return r;
end $$;
revoke all on function public.chat_guest_langs(uuid[]) from public, anon;
grant execute on function public.chat_guest_langs(uuid[]) to authenticated;

-- 예약 하나의 손님 말: 그 예약에 이어진 대화 (chat_threads.booking_id → 없으면 고객 기록에 적힌 대화)
create or replace function public.booking_guest_lang(p_booking uuid) returns text
language plpgsql stable security definer set search_path = public as $$
declare t uuid; l text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select id into t from chat_threads where booking_id = p_booking limit 1;
  if t is null then
    select thread_id into t from customer_logs where booking_id = p_booking and thread_id is not null order by id desc limit 1;
  end if;
  if t is null then return null; end if;
  select src_lang into l from chat_messages
   where thread_id = t and sender = 'guest' and nullif(src_lang, '') is not null order by id desc limit 1;
  return l;
end $$;
revoke all on function public.booking_guest_lang(uuid) from public, anon;
grant execute on function public.booking_guest_lang(uuid) to authenticated;

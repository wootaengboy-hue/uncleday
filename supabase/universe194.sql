-- universe194 — 관리자 알림 개선 2가지 (연락처 · 개인정보 없음)
-- ① 업체 영업(target_type = 'lead') 알림은 만들지 않아요 → 종 · 슬랙 '팀' 채널에 안 올라가요
--    제외 종류는 settings.notify_hidden_types (JSON 목록) 한 곳에서 관리해요 · 기본 ["lead"] · 목록을 비우면 다시 만들어져요
--    이미 쌓인 알림은 지우지 않아요 (화면에서만 숨겨요 · admin-work.js NOTI_HIDE_TYPES)
-- ② 카톡 · 전화 · 기타로 받은 예약(source <> 'web') 중 손님이 사이트 채팅에 글을 쓴 적이 없는 예약은
--    사이트 채팅방을 새로 만들지도, 자동 안내를 넣지도 않아요 (chat_post_booking 한 곳 · 예약 확정 · 변경 · 취소 · 방문 전날 안내가 모두 이 함수를 지나요)
--    손님이 사이트 채팅에 글을 쓰면 그때부터 지금처럼 안내가 가요 · 이미 있는 대화방 · 메시지는 그대로
-- 두 번 실행해도 같아요 · 백업: settings.backup_u194 (바꾸기 전 함수 정의)

insert into public.settings (key, value)
select 'backup_u194', jsonb_build_object(
  'notify', pg_get_functiondef('public.notify(text,text,text,uuid,text,text)'::regprocedure),
  'chat_post_booking', pg_get_functiondef('public.chat_post_booking(uuid,text)'::regprocedure))
on conflict (key) do nothing;

insert into public.settings (key, value) values ('notify_hidden_types', '["lead"]'::jsonb) on conflict (key) do nothing;

create or replace function public.notify(p_to text, p_kind text, p_type text, p_id uuid, p_title text, p_body text) returns void
language plpgsql security definer set search_path = public as $$
declare me text := lower(coalesce(auth.jwt() ->> 'email', ''));
begin
  if p_to is null or lower(p_to) = me then return; end if;              -- 내가 한 일은 나에게 알리지 않아요
  -- 알림에서 뺀 종류(예: 업체 영업 'lead') — settings.notify_hidden_types
  if exists (select 1 from settings s where s.key = 'notify_hidden_types' and jsonb_typeof(s.value) = 'array'
             and s.value ? p_type) then return; end if;
  if not exists (select 1 from admins where lower(email) = lower(p_to)) then return; end if;
  insert into notifications (recipient_email, kind, target_type, target_id, title, body, actor)
  values (lower(p_to), p_kind, p_type, p_id, left(p_title, 200), left(p_body, 300), actor_name());
end $$;

create or replace function public.chat_post_booking(bid uuid, body text) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; th chat_threads;
begin
  select * into b from bookings where id = bid; if not found then return; end if;
  -- 카톡 · 전화 등 사이트 밖에서 받은 예약 + 손님이 사이트 채팅에 글을 쓴 적 없음 → 사이트 채팅 안내를 만들지 않아요
  if b.source is distinct from 'web'
     and not exists (select 1 from chat_messages m join chat_threads t on t.id = m.thread_id where t.booking_id = bid and m.sender = 'guest') then
    return;
  end if;
  select * into th from chat_threads where booking_id = bid;
  if not found then
    insert into chat_threads (user_id, booking_id, name, contact, lang, page)
    values (b.user_id, b.id, left(b.customer_name, 60), left(b.contact, 100), coalesce(b.lang, 'ko'), b.shop_id)
    returning * into th;
  end if;
  insert into chat_messages (thread_id, sender, author, body) values (th.id, 'admin', '엉클데이 (자동 안내)', left(body, 2000));
  update chat_threads set last_at = now(), last_from = 'admin', last_body = left(body, 200), status = 'open', admin_seen_at = now() where id = th.id;
end $$;
revoke all on function public.notify(text, text, text, uuid, text, text) from public, anon, authenticated;
revoke all on function public.chat_post_booking(uuid, text) from public, anon, authenticated;

-- 확인: 제외 종류와 두 함수
select (select value from public.settings where key = 'notify_hidden_types') as 제외_종류,
       (select count(*) from pg_proc where proname in ('notify', 'chat_post_booking')) as 함수;

-- 되돌리기 (필요할 때만): settings.backup_u194 의 'notify' · 'chat_post_booking' 글(함수 정의)을 그대로 실행해요
--   예) select value->>'notify' from public.settings where key = 'backup_u194';  (나온 글을 복사해 실행)
--   업체 영업 알림을 다시 받으려면: update public.settings set value = '[]'::jsonb where key = 'notify_hidden_types';

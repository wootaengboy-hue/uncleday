-- universe197: 2시간 전 알림도 '카톡 손님'에게는 사이트 채팅에 넣지 않아요 (2026-12-31)
--  · 카톡 · 전화 등으로 받은 예약(source <> 'web')이고 손님이 사이트 채팅에 글을 쓴 적이 없으면
--    이미 만들어져 있던 빈 채팅방이 있어도 사이트 채팅에는 안 넣고, 슬랙 카드의 '손님에게 보낼 문구'만 보내요 (no_chat 으로 표시)
--  · universe194 (자동 안내 · 방 만들기)와 같은 규칙이에요 · 손님이 채팅에 글을 쓰면 그때부터 지금처럼 들어가요
--  · 함수 정의를 읽어 그 줄만 바꿔요 (다른 부분은 그대로) · 두 번 실행해도 같아요 · 백업: settings.backup_u197
-- 확인: 마지막 select 가 '적용됨' 이면 끝이에요

insert into public.settings (key, value)
select 'backup_u197', jsonb_build_object('send_due_reminders', pg_get_functiondef('public.send_due_reminders()'::regprocedure))
on conflict (key) do nothing;

do $$
declare def text := pg_get_functiondef('public.send_due_reminders()'::regprocedure);
  nd text;
  anchor constant text := 'select * into th from chat_threads where booking_id = b.id;';
begin
  if position('u197' in def) > 0 then raise notice '이미 적용돼 있어요'; return; end if;
  if (length(def) - length(replace(def, anchor, ''))) / length(anchor) <> 1 then
    raise notice '바꿀 줄(%)을 한 번만 찾지 못했어요 — 직접 확인이 필요해요', anchor; return;
  end if;
  nd := replace(def, anchor, anchor || E'\n      if found and b.source is distinct from ''web'' and not exists (select 1 from chat_messages m where m.thread_id = th.id and m.sender = ''guest'') then th := null; end if;   -- u197');
  execute nd;
end $$;

select case when position('u197' in pg_get_functiondef('public.send_due_reminders()'::regprocedure)) > 0 then '적용됨' else '적용 안 됨 — 위 메시지를 확인해 주세요' end as universe197;

-- ↩ 되돌리기: settings.backup_u197 의 send_due_reminders 값을 SQL 편집기에 붙여 실행
--   select value ->> 'send_due_reminders' from settings where key = 'backup_u197';

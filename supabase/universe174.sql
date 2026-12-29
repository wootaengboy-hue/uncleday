-- universe174: 예약관리 '누구 차례' 상태용 읽기 전용 함수 (12/29 · 1단계 보기만)
-- 상담 기록(customer_logs)에 연결된 채팅방마다 '사람이 쓴 마지막 글'이 손님인지 직원인지 알려 줘요.
--  · 자동 안내(author 에 '자동' · '🤖' 가 들어가거나 author 가 '엉클데이') · 📥 ✅ 📋 ❌ 🔁 로 시작하는 시스템 글은 사람 글로 안 봐요
--  · chat_threads.last_from 은 자동 안내도 'admin' 으로 바꿔서 쓸 수 없어요
--  · 읽기만 해요. 데이터를 바꾸거나 새 표를 만들지 않아요 (백업 필요 없음). 관리자만 결과가 나와요.
-- 되돌리기: 맨 아래 주석

create or replace function public.chat_turns()
returns table (thread_id uuid, last_from text, last_at timestamptz, last_staff_at timestamptz, status text)
language sql stable security invoker set search_path = public as $$
  select t.id, lm.sender, lm.created_at, ls.created_at, t.status
  from public.chat_threads t
  left join lateral (
    select m.sender, m.created_at from public.chat_messages m
    where m.thread_id = t.id
      and (m.sender = 'guest'
        or (m.sender = 'admin' and coalesce(m.author, '') !~ '자동|🤖' and coalesce(m.author, '') <> '엉클데이' and m.body !~ '^(📥|✅|📋|❌|🔁)'))
    order by m.id desc limit 1) lm on true
  left join lateral (
    select m.created_at from public.chat_messages m
    where m.thread_id = t.id and m.sender = 'admin'
      and coalesce(m.author, '') !~ '자동|🤖' and coalesce(m.author, '') <> '엉클데이' and m.body !~ '^(📥|✅|📋|❌|🔁)'
    order by m.id desc limit 1) ls on true
  where public.is_admin()
    and exists (select 1 from public.customer_logs l where l.thread_id = t.id)
  order by t.id;
$$;
revoke all on function public.chat_turns() from public, anon;
grant execute on function public.chat_turns() to authenticated;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  drop function if exists public.chat_turns();

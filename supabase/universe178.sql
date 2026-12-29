-- universe178: 손님이 우리 메시지를 읽은 시각 (관리자 채팅 '읽음 12/30 00:20' · '여기까지 읽음')
--  · chat_messages.read_at (관리자만 읽는 표 · 손님 화면 chat_view 에는 안 내보내요) 한 칸 추가
--  · 손님이 채팅창을 열어 화면에 보고 있을 때(chat_get 의 seen = true) 아직 안 읽은 직원 메시지에 한 번만 시각을 적어요
--  · chat_threads 에는 새로 넣는 것이 없어요 (guest_seen_at 은 이미 있던 칸)
--  · 예전 메시지는 read_at 이 비어 있고 화면에서는 '읽음'(시각 없음)으로만 보여요 · 연락처 · 개인정보 없음 · 두 번 실행해도 같음
alter table public.chat_messages add column if not exists read_at timestamptz;

create or replace function public.chat_get(t text default null, bt text default null, since bigint default 0, seen boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; v jsonb;
begin
  th := chat_find(t, bt);
  if th.id is null then return jsonb_build_object('token', null, 'messages', '[]'::jsonb, 'unread', 0); end if;
  if auth.uid() is not null and th.user_id is null then update chat_threads set user_id = auth.uid() where id = th.id; end if;
  v := chat_view(th, since);
  if seen then
    update chat_threads set guest_seen_at = now() where id = th.id;
    update chat_messages set read_at = now() where thread_id = th.id and sender = 'admin' and read_at is null and deleted_at is null and created_at <= now();
    v := v || jsonb_build_object('unread', 0);
  end if;
  return v;
end $$;

-- 되돌리기 (필요할 때만): 아래 이전 chat_get 정의를 다시 실행하고, 칸은 지워도 돼요 (alter table public.chat_messages drop column read_at;)
--   create or replace function public.chat_get(t text default null, bt text default null, since bigint default 0, seen boolean default false) returns jsonb
--   language plpgsql security definer set search_path = public as $$
--   declare th chat_threads; v jsonb;
--   begin
--     th := chat_find(t, bt);
--     if th.id is null then return jsonb_build_object('token', null, 'messages', '[]'::jsonb, 'unread', 0); end if;
--     if auth.uid() is not null and th.user_id is null then update chat_threads set user_id = auth.uid() where id = th.id; end if;
--     v := chat_view(th, since);
--     if seen then update chat_threads set guest_seen_at = now() where id = th.id; v := v || jsonb_build_object('unread', 0); end if;
--     return v;
--   end $$;

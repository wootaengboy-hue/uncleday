-- universe89 · 사이트 채팅 문의에도 상담 기록 남기기 (관리자 · 직원만 보는 칸)
--  · chat_threads 에 칸을 더하지 않고 따로 만든 표 (손님용 함수가 chat_threads 줄을 통째로 읽어서, 메모가 손님 쪽으로 새지 않게)
--  · 새 표라서 지우거나 바꾸는 데이터 없음 · 두 번 실행해도 괜찮아요
create table if not exists public.chat_notes (
  thread_id    uuid primary key references public.chat_threads on delete cascade,
  name         text check (length(name) <= 100),
  contact      text check (length(contact) <= 200),
  note         text check (length(note) <= 8000),
  topics       text[],
  result       text check (result is null or result in ('book', 'later', 'only', 'wait')),
  booking_code text check (length(booking_code) <= 40),
  updated_at   timestamptz not null default now()
);
alter table public.chat_notes enable row level security;
drop policy if exists staff_all on public.chat_notes;
create policy staff_all on public.chat_notes for all to authenticated using (public.is_staff()) with check (public.is_staff());
revoke all on public.chat_notes from anon;
grant select, insert, update, delete on public.chat_notes to authenticated;

-- 되돌리기 (적어 둔 상담 기록이 함께 지워져요)
-- drop table if exists public.chat_notes;

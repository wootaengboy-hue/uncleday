-- universe171 · 관리자 채팅 단축 답변(매크로) 표
-- 12/29 대표님 요청. 새 표 chat_macros (연락처 · 개인정보 없음)
--  · 읽기: 관리자 + 현장 영업 직원(공용 문구만) / 쓰기: 관리자(full)만
--  · owner 칸은 나중에 개인용 문구를 만들 때 쓰려고 비워 둠 (지금은 항상 null = 공용)
--  · 기본 문구 7개는 표가 비어 있을 때만 넣어요 (두 번 실행해도 한 번만)
--  · 본문 자리표시: {손님이름} {업체} (화면에서 채워요)

create table if not exists public.chat_macros (
  id         bigint generated always as identity primary key,
  title      text not null check (length(title) between 1 and 60),
  body       text not null check (length(body) between 1 and 1500),
  sort       int  not null default 0,
  owner      uuid,
  is_active  boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 실행 전 백업 (표 내용 · 한 번만)
insert into public.settings (key, value)
select 'backup_u171', jsonb_build_object('at', now(), 'macros', coalesce((select jsonb_agg(to_jsonb(m)) from public.chat_macros m), '[]'::jsonb))
on conflict (key) do nothing;

alter table public.chat_macros enable row level security;
drop policy if exists macro_read  on public.chat_macros;
drop policy if exists macro_write on public.chat_macros;
create policy macro_read  on public.chat_macros for select to authenticated
  using (public.is_staff() and (owner is null or owner = auth.uid()));
create policy macro_write on public.chat_macros for all to authenticated
  using (public.is_admin() and owner is null) with check (public.is_admin() and owner is null);
revoke all on public.chat_macros from anon;
grant select, insert, update, delete on public.chat_macros to authenticated;

-- 기본 문구 (표가 비어 있을 때만)
insert into public.chat_macros (title, body, sort)
select v.t, v.b, v.s from (values
  ('첫 인사', '안녕하세요, {손님이름}님. 엉클데이입니다 😊 어떤 도움이 필요하세요?', 10),
  ('예약 접수 확인', '{손님이름}님, 예약 요청을 잘 받았어요. {업체} 쪽 일정을 확인한 뒤 결과를 이 채팅으로 알려 드릴게요.', 20),
  ('필요한 정보 요청', E'예약을 위해 아래 내용을 알려 주세요.\n1. 이름\n2. 인원\n3. 희망 날짜와 시간\n4. 원하시는 메뉴', 30),
  ('예약 변경 안내', '{손님이름}님, 요청하신 시간은 어렵다고 해요. 가능한 다른 시간으로 안내해 드려도 될까요?', 40),
  ('예약 확정 안내', '{손님이름}님, {업체} 예약이 확정됐어요. 방문 전에 예약확인증을 한 번 확인해 주세요.', 50),
  ('방문 뒤 후기 요청', '{업체}는 어떠셨어요? 괜찮으시면 후기를 남겨 주시면 다른 여행객에게 큰 도움이 돼요 🙏', 60),
  ('마무리 인사', '더 궁금한 점이 있으면 편하게 물어봐 주세요. 즐거운 여행 되세요 😊', 70)
) as v(t, b, s)
where not exists (select 1 from public.chat_macros);

-- ===== 되돌리기 (필요할 때만 · 주석 풀고 실행) =====
--   drop table if exists public.chat_macros;
--   delete from public.settings where key = 'backup_u171';

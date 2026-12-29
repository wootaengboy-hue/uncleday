-- ===============================================================
-- universe173: 관리자 번역기 — 사용 글자 수 기록 · 한도 (2026-12-29)
--  · 새 표 tr_usage(day, actor, calls, chars) : 날짜(베트남 시간) · 관리자 · 번역 횟수 · 글자 수. 번역한 글은 저장하지 않아요 (숫자만)
--  · tr_quota_use(글자 수) : 관리자만. 한 번에 1~3,000자 · 관리자 1인 하루 50,000자 · 전체 한 달 400,000자 안에서만 허락하고 사용량을 더해요
--      → 답 {ok, reason('day'|'month'), day(오늘 내가 쓴 글자), month(이번 달 전체)} · Edge Function tr-text 가 번역 전에 불러요
--  · 읽기: 관리자(is_admin)만 / 쓰기: 직접 쓰기 막음 (함수로만)
--  · 실행 전 백업은 필요 없어요 (새 표만 만들어요) · 두 번 실행해도 같아요 · 연락처 · 개인정보 없음
--  · 한도를 바꾸려면 아래 함수의 50000 · 400000 을 고쳐서 다시 실행
--  · 되돌리기: 맨 아래 주석
-- ===============================================================

create table if not exists public.tr_usage (
  day   date   not null,
  actor text   not null,
  calls int    not null default 0,
  chars int    not null default 0,
  primary key (day, actor)
);
alter table public.tr_usage enable row level security;
drop policy if exists tr_usage_admin_read on public.tr_usage;
create policy tr_usage_admin_read on public.tr_usage for select to authenticated using (public.is_admin());
revoke all on public.tr_usage from anon, authenticated;
grant select on public.tr_usage to authenticated;

create or replace function public.tr_quota_use(p_chars int) returns jsonb
language plpgsql security definer set search_path = public as $$
declare me text := coalesce(auth.jwt() ->> 'email', '?'); d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date; dc int; mc int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_chars is null or p_chars < 1 or p_chars > 3000 then raise exception '한 번에 1~3,000자까지 번역할 수 있어요'; end if;
  perform pg_advisory_xact_lock(hashtext('tr_quota'));
  select coalesce(chars, 0) into dc from tr_usage where day = d and actor = me; dc := coalesce(dc, 0);
  select coalesce(sum(chars), 0) into mc from tr_usage where day >= date_trunc('month', d)::date;
  if dc + p_chars > 50000 then return jsonb_build_object('ok', false, 'reason', 'day', 'day', dc, 'month', mc); end if;
  if mc + p_chars > 400000 then return jsonb_build_object('ok', false, 'reason', 'month', 'day', dc, 'month', mc); end if;
  insert into tr_usage (day, actor, calls, chars) values (d, me, 1, p_chars)
    on conflict (day, actor) do update set calls = tr_usage.calls + 1, chars = tr_usage.chars + p_chars;
  return jsonb_build_object('ok', true, 'day', dc + p_chars, 'month', mc + p_chars);
end $$;
revoke all on function public.tr_quota_use(int) from public, anon;
grant execute on function public.tr_quota_use(int) to authenticated;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  drop function if exists public.tr_quota_use(int);
--  drop table if exists public.tr_usage;

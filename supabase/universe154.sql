-- universe154: 손님 화면 '문장으로 찾기'(자연어 검색) 하루 사용 한도 장치
-- 하는 일: ① nl_usage(하루 전체 횟수) · nl_dev(기기별 하루 횟수) 표 — 글자(검색 문장)는 저장하지 않고 횟수만 세요
--          ② nl_take(기기 열쇠) 함수 — Edge Function(search-nl)이 AI 를 부르기 전에 한도를 확인하고 1회 차감해요 (서버 키로만 실행)
--          ③ 한도 설정: settings 표 key='nl_cfg' · 예) {"on": true, "daily": 300, "per_dev": 15}  (없으면 기본값: 켜짐 · 하루 300 · 기기당 15)
-- 하루 기준은 베트남 시간 · 표는 직원(관리자)만 읽어요 · 손님 · 브라우저는 표를 직접 못 읽고 못 써요
-- 백업: 필요 없어요 (새 표 · 새 함수만 만들어요 · 기존 표는 안 건드려요) · 두 번 실행해도 같아요 · 되돌리기는 파일 끝
-- 순서: 이 SQL 실행 → Edge Function search-nl 올리기(Verify JWT 끔) → 사이트 반영 (SQL · 함수가 없으면 문장 검색 칸은 '지금은 쓸 수 없어요'만 보이고 일반 검색은 그대로예요)

create table if not exists public.nl_usage (
  day date primary key,
  n   integer not null default 0
);
create table if not exists public.nl_dev (
  day date not null,
  dev text not null,            -- 기기 열쇠의 해시 (원래 글자는 저장 안 함)
  n   integer not null default 0,
  primary key (day, dev)
);
alter table public.nl_usage enable row level security;
alter table public.nl_dev enable row level security;
drop policy if exists nl_usage_staff on public.nl_usage;
create policy nl_usage_staff on public.nl_usage for select to authenticated using (public.is_staff());
drop policy if exists nl_dev_staff on public.nl_dev;
create policy nl_dev_staff on public.nl_dev for select to authenticated using (public.is_staff());
revoke all on public.nl_usage, public.nl_dev from anon, authenticated;
grant select on public.nl_usage, public.nl_dev to authenticated;

-- 한도 확인 + 1회 차감. 답: {ok:true, left:남은 횟수} 또는 {ok:false, reason:'off'|'cap'|'dev'|'bad'}
create or replace function public.nl_take(p_dev text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  cfg jsonb := coalesce((select value from public.settings where key = 'nl_cfg'), '{}'::jsonb);
  d date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  cap int := coalesce(nullif(cfg ->> 'daily', '')::int, 300);
  per int := coalesce(nullif(cfg ->> 'per_dev', '')::int, 15);
  h text; v int;
begin
  if coalesce(cfg ->> 'on', 'true') in ('false', '0') then return jsonb_build_object('ok', false, 'reason', 'off'); end if;
  if p_dev is null or length(p_dev) < 8 or length(p_dev) > 80 then return jsonb_build_object('ok', false, 'reason', 'bad'); end if;
  h := md5(p_dev);
  insert into public.nl_usage(day, n) values (d, 0) on conflict do nothing;
  update public.nl_usage set n = n + 1 where day = d and n < cap returning n into v;
  if not found then return jsonb_build_object('ok', false, 'reason', 'cap'); end if;
  insert into public.nl_dev(day, dev, n) values (d, h, 0) on conflict do nothing;
  update public.nl_dev set n = n + 1 where day = d and dev = h and n < per;
  if not found then
    update public.nl_usage set n = n - 1 where day = d;   -- 기기 한도에 걸리면 전체 횟수는 되돌려요
    return jsonb_build_object('ok', false, 'reason', 'dev');
  end if;
  delete from public.nl_dev where day < d - 7; delete from public.nl_usage where day < d - 60;
  return jsonb_build_object('ok', true, 'left', cap - v);
end $$;
revoke all on function public.nl_take(text) from public, anon, authenticated;
grant execute on function public.nl_take(text) to service_role;

-- ↩ 되돌리기(필요할 때만):
--   drop function if exists public.nl_take(text);
--   drop table if exists public.nl_dev; drop table if exists public.nl_usage;
--   delete from public.settings where key = 'nl_cfg';

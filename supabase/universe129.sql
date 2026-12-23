-- universe129: 여행자 정보 · ATM 수수료 제보 (2026-12-23)
--  손님이 '이 ATM 에서 내 카드로 써 봤어요' 라고 남기는 제보를 받는 표와 함수예요 (카드 × ATM 단위)
--  · 새 표 atm_reports 만 만들어요 · 기존 표 · 데이터는 하나도 안 바뀌어요 (그래서 백업할 기존 표가 없어요)
--  · 개인정보 · 연락처 칸이 없어요 · 기기 식별은 브라우저가 만든 무작위 글자를 서버가 해시(sha256)로만 저장해요
--  · 표에는 직접 쓰기가 막혀 있고(RLS 정책 없음) 손님은 atm_report_submit 으로만 남길 수 있어요
--  · 같은 기기 · 같은 ATM · 같은 카드는 24시간에 1번, 한 기기는 24시간에 10건까지
--  · 화면에는 '승인된 제보'만 보여요 (atm_report_stats) · 승인 · 거절은 관리자만 (atm_report_decide)
--  · 표의 판정(엉클데이 조사)을 제보가 덮어쓰지 않아요 · 어긋남은 관리자 화면에서만 알려요
--  · 이 SQL 에는 연락처 · 개인정보가 없어서 저장소에 올려도 돼요
create table if not exists public.atm_reports (
  id          bigserial primary key,
  atm_id      text not null check (atm_id ~ '^[nwr][0-9]{1,15}$'),               -- OpenStreetMap 번호 (예: n123456)
  card_id     text not null check (card_id ~ '^[a-z0-9-]{2,40}$'),               -- data/atm-matrix.json 의 카드 id
  result      text not null check (result in ('free', 'fee')),                   -- free = 수수료 없었어요 · fee = 수수료가 있었어요
  fee_vnd     integer check (fee_vnd is null or fee_vnd between 1000 and 500000),
  bank        text check (bank is null or bank ~ '^[a-z0-9]{1,30}$'),            -- 화면이 알려 준 ATM 운영은행 키 (참고용)
  expect      text check (expect is null or expect in ('free', 'fee', 'unknown')), -- 그때 화면에 있던 표의 판정 (참고용)
  status      text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  device_hash text not null,
  created_at  timestamptz not null default now(),
  decided_at  timestamptz
);
create index if not exists atm_reports_atm_idx on public.atm_reports (atm_id, card_id) where status = 'approved';
create index if not exists atm_reports_dev_idx on public.atm_reports (device_hash, created_at desc);
create index if not exists atm_reports_status_idx on public.atm_reports (status, created_at desc);
alter table public.atm_reports enable row level security;
drop policy if exists atm_reports_admin_read on public.atm_reports;
create policy atm_reports_admin_read on public.atm_reports for select using (public.is_admin());
-- (쓰기 · 지우기 정책은 일부러 없어요: 손님 · 직원 모두 함수로만)

-- 손님 제보 (잘못된 값은 예외 대신 {ok:false, error:…} 로 돌려줘요)
create or replace function public.atm_report_submit(p_atm text, p_card text, p_result text, p_fee integer default null,
                                                    p_bank text default null, p_expect text default null, p_dev text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare dh text; fee integer; bk text; ex text;
begin
  if p_atm is null or p_atm !~ '^[nwr][0-9]{1,15}$' then return jsonb_build_object('ok', false, 'error', 'bad_atm'); end if;
  if p_card is null or p_card !~ '^[a-z0-9-]{2,40}$' then return jsonb_build_object('ok', false, 'error', 'bad_card'); end if;
  if p_result is null or p_result not in ('free', 'fee') then return jsonb_build_object('ok', false, 'error', 'bad_result'); end if;
  if p_dev is null or length(p_dev) < 16 or length(p_dev) > 80 then return jsonb_build_object('ok', false, 'error', 'bad_device'); end if;
  fee := case when p_result = 'fee' and p_fee between 1000 and 500000 then p_fee else null end;
  bk := case when p_bank ~ '^[a-z0-9]{1,30}$' then p_bank else null end;
  ex := case when p_expect in ('free', 'fee', 'unknown') then p_expect else null end;
  dh := encode(sha256(convert_to(p_dev, 'UTF8')), 'hex');
  if exists (select 1 from atm_reports where device_hash = dh and atm_id = p_atm and card_id = p_card and created_at > now() - interval '24 hours') then
    return jsonb_build_object('ok', false, 'error', 'dup'); end if;
  if (select count(*) from atm_reports where device_hash = dh and created_at > now() - interval '24 hours') >= 10 then
    return jsonb_build_object('ok', false, 'error', 'limit'); end if;
  insert into atm_reports (atm_id, card_id, result, fee_vnd, bank, expect, device_hash) values (p_atm, p_card, p_result, fee, bk, ex, dh);
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.atm_report_submit(text, text, text, integer, text, text, text) from public;
grant execute on function public.atm_report_submit(text, text, text, integer, text, text, text) to anon, authenticated;

-- 화면에 보여 줄 숫자: 승인된 제보만 · 선택한 카드의 ATM 별 (한 번에 200개까지)
create or replace function public.atm_report_stats(p_card text, p_atms text[])
returns table (atm_id text, free_n integer, fee_n integer) language sql stable security definer set search_path = public as $$
  select r.atm_id, count(*) filter (where r.result = 'free')::int, count(*) filter (where r.result = 'fee')::int
    from atm_reports r
   where r.status = 'approved' and r.card_id = p_card and r.atm_id = any (p_atms[1:200])
   group by r.atm_id
$$;
revoke all on function public.atm_report_stats(text, text[]) from public;
grant execute on function public.atm_report_stats(text, text[]) to anon, authenticated;

-- 관리자: 승인 · 거절 (여러 건 한 번에)
create or replace function public.atm_report_decide(p_ids bigint[], p_status text)
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'not admin'; end if;
  if p_status not in ('approved', 'rejected', 'pending') then raise exception 'bad status'; end if;
  update atm_reports set status = p_status, decided_at = case when p_status = 'pending' then null else now() end where id = any (p_ids);
  get diagnostics n = row_count; return n;
end $$;
revoke all on function public.atm_report_decide(bigint[], text) from public;
grant execute on function public.atm_report_decide(bigint[], text) to authenticated;

-- 되돌리기 (이 기능만 지워요 · 다른 표는 안 건드려요):
--  drop function if exists public.atm_report_decide(bigint[], text);
--  drop function if exists public.atm_report_stats(text, text[]);
--  drop function if exists public.atm_report_submit(text, text, text, integer, text, text, text);
--  drop table if exists public.atm_reports;

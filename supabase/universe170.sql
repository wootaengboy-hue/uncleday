-- ===============================================================
-- universe170: 미입점 정산 금액에 '추정(업체 확인 전)' 표시 (2026-12-29)
--  · bookings.amount_basis: null/'shop' = 업체 확인 · 입금 확인을 거친 금액 · 'est' = 업체 확인 전 예상(추정) 금액
--  · settle_light_confirm(미입점 간편 정산 확정): 금액을 저장할 때 amount_basis = 'est' 로 표시 (예전 정의에서 한 줄만 바꿈)
--  · 트리거 bookings_basis_settled: 예약이 '정산 완료'(입금 확인)가 되면 est → shop 으로 자동 전환
--    (수수료가 실제로 입금됐다면 그 금액은 업체가 인정한 것으로 봐요 · 계약서 서명 뒤 새 예약은 원래 방식이라 est 가 안 생겨요)
--  · 지난 기록 채우기: 방문 완료(visited)인데 light_confirm 기록이 있는 예약만 est (이미 정산 완료된 건은 그대로)
--  · 백업: settings.backup_u170 (settle_light_confirm 예전 정의 · est 로 바뀐 예약 번호) · 두 번 실행해도 한 번만 바뀌어요 · 연락처 · 개인정보 없음
--  · 되돌리기(맨 아래 주석)
insert into public.settings (key, value)
select 'backup_u170', jsonb_build_object('settle_light_confirm', pg_get_functiondef('public.settle_light_confirm(uuid,bigint,numeric,boolean,text)'::regprocedure))
on conflict (key) do nothing;
alter table public.bookings add column if not exists amount_basis text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'bookings_amount_basis_chk') then
    alter table public.bookings add constraint bookings_amount_basis_chk check (amount_basis is null or amount_basis in ('shop', 'est'));
  end if;
end $$;
-- 지난 기록: 아직 입금 확인 전인 간편 확정 건 → 추정 (이 번호들을 백업에 남겨요)
update public.settings set value = value || jsonb_build_object('est_ids', coalesce((
  select jsonb_agg(b.id) from public.bookings b
  where b.status = 'visited' and b.amount_basis is null
    and exists (select 1 from public.booking_events e where e.booking_id = b.id and e.action = 'light_confirm')), '[]'::jsonb))
where key = 'backup_u170' and not (value ? 'est_ids');
update public.bookings b set amount_basis = 'est'
where b.status = 'visited' and b.amount_basis is null
  and exists (select 1 from public.booking_events e where e.booking_id = b.id and e.action = 'light_confirm');
-- 새 간편 확정은 est 로 저장
do $$
declare def text; pat text; n int;
begin
  def := pg_get_functiondef('public.settle_light_confirm(uuid,bigint,numeric,boolean,text)'::regprocedure);
  if position('amount_basis' in def) = 0 then
    pat := 'update bookings set paid_amount = p_amount, commission_rate = rate where id = b.id;';
    n := (length(def) - length(replace(def, pat, ''))) / length(pat);
    if n <> 1 then raise exception 'settle_light_confirm 정의가 예상과 달라요 (바꾸지 않았어요)'; end if;
    execute replace(def, pat, 'update bookings set paid_amount = p_amount, commission_rate = rate, amount_basis = ''est'' where id = b.id;');
  end if;
end $$;
-- 정산 완료(입금 확인)가 되면 est → shop
create or replace function public.bookings_basis_settled() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.status = 'settled' and old.status is distinct from 'settled' and new.amount_basis = 'est' then new.amount_basis := 'shop'; end if;
  return new;
end $$;
drop trigger if exists bookings_basis_settled on public.bookings;
create trigger bookings_basis_settled before update of status on public.bookings
  for each row execute function public.bookings_basis_settled();
-- 되돌리기:
--   drop trigger if exists bookings_basis_settled on public.bookings; drop function if exists public.bookings_basis_settled();
--   select value->>'settle_light_confirm' from settings where key = 'backup_u170';  → 나온 글을 그대로 실행
--   alter table public.bookings drop constraint if exists bookings_amount_basis_chk; alter table public.bookings drop column if exists amount_basis;

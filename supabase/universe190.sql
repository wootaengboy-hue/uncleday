-- universe190 — 업체 영업 3단계: 단계 '긍정' 추가 · 현장 영업은 내 담당만 · 계약 서명되면 '입점' 자동
-- 개인정보 없음 (구조만). 두 번 실행해도 같아요.
-- 되돌리기(맨 아래 주석) 참고.

-- 0) 백업: 지금 정책 · 단계 제약
insert into public.settings (key, value)
select 'backup_u190', jsonb_build_object('at', now(),
  'check', (select pg_get_constraintdef(oid) from pg_constraint where conname = 'leads_stage_check' and conrelid = 'public.leads'::regclass),
  'policies', (select coalesce(jsonb_agg(jsonb_build_object('t', tablename, 'n', policyname, 'cmd', cmd, 'q', qual, 'w', with_check)), '[]'::jsonb)
               from pg_policies where schemaname = 'public' and tablename in ('leads', 'lead_logs')))
on conflict (key) do nothing;

-- 1) 단계 '긍정(positive)' 추가
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads add constraint leads_stage_check
  check (stage in ('found','contacted','meeting','positive','negotiating','signed','live','hold'));

-- 2) 현장 영업: 내 담당 카드만 (관리자는 그대로 전부)
create or replace function public.lead_mine(p_assignee text) returns boolean
language sql stable security definer set search_path = public as $$
  select public.is_admin() or (public.is_staff() and p_assignee is not null
         and lower(p_assignee) = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.lead_mine(text) from public, anon;
grant execute on function public.lead_mine(text) to authenticated;

drop policy if exists staff_read on public.leads;
drop policy if exists staff_insert on public.leads;
drop policy if exists staff_update on public.leads;
create policy staff_read   on public.leads for select to authenticated using (public.lead_mine(assignee));
create policy staff_insert on public.leads for insert to authenticated with check (public.lead_mine(assignee));
create policy staff_update on public.leads for update to authenticated using (public.lead_mine(assignee)) with check (public.lead_mine(assignee));

create or replace function public.lead_log_mine(p_lead uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.leads l where l.id = p_lead and public.lead_mine(l.assignee));
$$;
revoke all on function public.lead_log_mine(uuid) from public, anon;
grant execute on function public.lead_log_mine(uuid) to authenticated;

drop policy if exists staff_read on public.lead_logs;
drop policy if exists staff_insert on public.lead_logs;
create policy staff_read   on public.lead_logs for select to authenticated using (public.lead_log_mine(lead_id));
create policy staff_insert on public.lead_logs for insert to authenticated with check (public.lead_log_mine(lead_id));

-- 3) 계약이 서명되면 그 업체의 영업 카드를 '입점'으로 (보류 · 이미 입점은 그대로 · 실패해도 서명은 막지 않음)
create or replace function public.lead_sync_live(p_shop text) returns int
language plpgsql security definer set search_path = public as $$
declare n int := 0;
begin
  if p_shop is null then return 0; end if;
  update public.leads set stage = 'live'
   where shop_id = p_shop and stage in ('found','contacted','meeting','positive','negotiating','signed');
  get diagnostics n = row_count;
  return n;
exception when others then return 0;
end $$;
revoke all on function public.lead_sync_live(text) from public, anon, authenticated;

create or replace function public.contracts_lead_live() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'signed' and (tg_op = 'INSERT' or old.status is distinct from 'signed') and coalesce(new.is_test, false) = false then
    perform public.lead_sync_live(new.shop_id);
  end if;
  return new;
exception when others then return new;
end $$;
drop trigger if exists contracts_lead_live on public.contracts;
create trigger contracts_lead_live after insert or update of status on public.contracts
  for each row execute function public.contracts_lead_live();

-- 되돌리기:
--   drop trigger if exists contracts_lead_live on public.contracts;
--   drop function if exists public.contracts_lead_live(), public.lead_sync_live(text);
--   update public.leads set stage = 'meeting' where stage = 'positive';
--   alter table public.leads drop constraint leads_stage_check;  -- 그 뒤 settings.backup_u190 의 check 로 다시 추가
--   drop policy staff_read/insert/update on leads · staff_read/insert on lead_logs → is_staff() 로 다시 (universe27)
--   drop function if exists public.lead_log_mine(uuid), public.lead_mine(text);
--   delete from public.settings where key = 'backup_u190';

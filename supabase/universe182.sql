-- universe182: 같은 이름 손님 구분 표시(별칭) · 손님 합치기 전 백업
-- 하는 일 (연락처 · 이름 같은 값은 안 들어 있어요):
--   ① customers.label : 관리자 전용 구분 표시 (30자 이내 · 예: 다낭 · 3명 · 12/29). 손님 · 업체 알림 · 예약확인증 · 채팅에는 안 나가요
--   ② crm_set_label(손님, 글자) : 관리자만 저장 (비우면 지움) · 손님 기록에 한 줄 남김
--   ③ merge_backups 표 : 손님 합치기 직전의 두 손님 기록 + 옮겨질 예약 · 기록 번호를 그대로 저장 (관리자만 읽음 · 되돌릴 때 참고)
--   ④ crm_merge_customers 를 다시 정의해 합치기 전에 ③ 에 저장
-- 기존 값은 안 바꿔서 백업 표(settings)는 필요 없어요 · 두 번 실행해도 같아요

alter table public.customers add column if not exists label text;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'customers_label_len') then
    alter table public.customers add constraint customers_label_len check (label is null or char_length(label) <= 30);
  end if;
end $$;

create table if not exists public.merge_backups (
  id bigserial primary key,
  at timestamptz not null default now(),
  actor uuid default auth.uid(),
  from_row jsonb not null,
  into_row jsonb not null,
  booking_ids jsonb not null default '[]',
  log_ids jsonb not null default '[]',
  history_ids jsonb not null default '[]'
);
alter table public.merge_backups enable row level security;
drop policy if exists merge_backups_admin on public.merge_backups;
create policy merge_backups_admin on public.merge_backups for select using (is_admin());
revoke all on public.merge_backups from anon, authenticated;
grant select on public.merge_backups to authenticated;

create or replace function public.crm_set_label(p_cid uuid, p_label text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v text := nullif(btrim(coalesce(p_label, '')), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if v is not null and char_length(v) > 30 then raise exception '구분 표시는 30자 이하로 적어 주세요'; end if;
  update customers set label = v, updated_at = now() where id = p_cid;
  if not found then raise exception '손님을 찾을 수 없어요'; end if;
  insert into customer_logs (customer_id, kind, body, actor) values (p_cid, 'note', case when v is null then '구분 표시를 지웠어요' else '구분 표시를 바꿨어요' end, '관리자');
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.crm_set_label(uuid, text) from public, anon;
grant execute on function public.crm_set_label(uuid, text) to authenticated;

create or replace function public.crm_merge_customers(p_from uuid, p_into uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f customers; t customers;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_from is null or p_into is null or p_from = p_into then raise exception '서로 다른 손님 두 명을 골라 주세요'; end if;
  select * into f from customers where id = p_from; if not found then raise exception '합칠 손님을 찾을 수 없어요'; end if;
  select * into t from customers where id = p_into; if not found then raise exception '남길 손님을 찾을 수 없어요'; end if;
  if f.is_test is distinct from t.is_test then raise exception '테스트 손님과 실제 손님은 합칠 수 없어요'; end if;
  insert into merge_backups (from_row, into_row, booking_ids, log_ids, history_ids)
  values (to_jsonb(f), to_jsonb(t),
    coalesce((select jsonb_agg(id) from bookings where customer_id = f.id), '[]'),
    coalesce((select jsonb_agg(id) from customer_logs where customer_id = f.id), '[]'),
    coalesce((select jsonb_agg(id) from customer_history where customer_id = f.id), '[]'));
  perform crm_merge(f.id, t.id);
  if t.key ~ '^(chat|bk|inq):' and f.key !~ '^(chat|bk|inq):' then
    update customers set key = f.key, contact = coalesce(f.contact, contact), updated_at = now() where id = t.id;
  end if;
  -- 남길 손님에게 구분 표시가 없으면 합친 손님의 것을 이어받아요
  update customers set label = coalesce(label, f.label) where id = t.id;
  insert into customer_logs (customer_id, kind, body, actor) values (t.id, 'note', '다른 손님 기록과 합쳤어요', '관리자');
  return jsonb_build_object('ok', true, 'id', t.id);
end $$;
revoke all on function public.crm_merge_customers(uuid, uuid) from public, anon;
grant execute on function public.crm_merge_customers(uuid, uuid) to authenticated;

-- 되돌리기: alter table customers drop column label; drop function crm_set_label(uuid, text); drop table merge_backups;
--   crm_merge_customers 는 universe181.sql 의 정의를 다시 실행해요

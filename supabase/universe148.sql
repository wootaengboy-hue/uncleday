-- ===============================================================
-- universe148 · 그룹 계약 (한 회사가 운영하는 업체 여러 곳을 계약서 한 장으로)
--  · 이 SQL 에는 회사 정보 · 연락처 · 사업자번호 · 계약 조건 값이 없어요 (표 구조와 함수만)
--    → 그룹에 회사 정보를 넣는 일은 관리자 화면(🏢 운영 회사 관리)에서 해요 (저장소에는 안 올라가요)
--  · 새 표 3개 (모두 관리자(full)만 읽어요 · 쓰기는 함수로만 · 현장 영업 계정에는 안 보여요)
--      contract_groups       운영 회사(그룹): 이름 · 기본 수수료율 · 회사 정보(info)
--      contract_group_shops  업체 → 그룹 연결 (shop_id 가 기본키라 업체 한 곳은 그룹 하나에만 속해요)
--      contract_shops        계약서 한 건이 적용되는 업체 목록 (보낸 순간의 수수료율 예외를 얼려 둬요)
--  · contracts 에 새 칸만 추가: group_id · cancelled_at · cancel_note (이미 서명한 계약은 건드리지 않아요)
--    shop_id 는 비워 둘 수 있게 풀어요 (그룹 계약은 업체 한 곳에 매이지 않아요)
--  · 이중 계약 막기: 서명 끝났거나 서명 대기 중인 계약서가 있는 업체는 그룹에 넣을 수 없어요
--    (서명 전 대기 계약은 '취소하고 넣기'를 고르면 취소해요 · 서명 끝난 계약은 항상 막아요)
--    개별 계약서(contract_issue)도 그룹에 속한 업체에는 만들 수 없어요
--  · 취소(contract_cancel)는 상태만 '취소'로 바꾸고 링크를 끊어요 · 보낸 날짜 · 열람 기록은 그대로 남아요
--  · 두 번 실행해도 안전해요 · 되돌리기는 파일 끝
-- 실행 전 백업: contracts 전체를 settings.backup_u148 에 한 번 남겨요 (이미 있으면 덮어쓰지 않아요)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u148', jsonb_build_object('at', now(), 'contracts', coalesce((select jsonb_agg(to_jsonb(c) - 'sign_image' - 'ud_sign_image') from public.contracts c), '[]'::jsonb))
where not exists (select 1 from public.settings where key = 'backup_u148');

-- 1. 표 ------------------------------------------------------------
create table if not exists public.contract_groups (
  id              uuid primary key default gen_random_uuid(),
  name            text not null check (char_length(btrim(name)) between 1 and 120),   -- 관리용 이름 (예: 운영 회사 이름)
  commission_rate numeric check (commission_rate is null or (commission_rate >= 0 and commission_rate <= 100)),
  info            jsonb not null default '{}'::jsonb check (jsonb_typeof(info) = 'object' and pg_column_size(info) < 60000),  -- 회사 정보 · 연락처 (shop_private.contract 와 같은 모양)
  created_by      uuid,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);
create table if not exists public.contract_group_shops (
  shop_id       text primary key,                                                 -- 업체 한 곳은 그룹 하나에만
  group_id      uuid not null references public.contract_groups (id) on delete restrict,
  rate_override numeric check (rate_override is null or (rate_override >= 0 and rate_override <= 100)),   -- 비우면 그룹 기본 수수료율
  added_at      timestamptz not null default now()
);
create index if not exists contract_group_shops_group_idx on public.contract_group_shops (group_id);

alter table public.contracts add column if not exists group_id     uuid references public.contract_groups (id) on delete restrict;
alter table public.contracts add column if not exists cancelled_at timestamptz;
alter table public.contracts add column if not exists cancel_note  text;
alter table public.contracts alter column shop_id drop not null;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'contracts_target_chk') then
    alter table public.contracts add constraint contracts_target_chk check (shop_id is not null or group_id is not null);
  end if;
end $$;
create index if not exists contracts_group_idx on public.contracts (group_id, version desc);

create table if not exists public.contract_shops (
  contract_id   uuid not null references public.contracts (id) on delete cascade,
  shop_id       text not null,
  rate_override numeric check (rate_override is null or (rate_override >= 0 and rate_override <= 100)),
  primary key (contract_id, shop_id)
);
create index if not exists contract_shops_shop_idx on public.contract_shops (shop_id);

-- 2. 권한: 관리자(full)만 읽고, 쓰기는 아래 함수로만 --------------------------
alter table public.contract_groups      enable row level security;
alter table public.contract_group_shops enable row level security;
alter table public.contract_shops       enable row level security;
revoke all on public.contract_groups, public.contract_group_shops, public.contract_shops from anon, authenticated;
grant select on public.contract_groups, public.contract_group_shops, public.contract_shops to authenticated;
drop policy if exists admin_read on public.contract_groups;
create policy admin_read on public.contract_groups for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.contract_group_shops;
create policy admin_read on public.contract_group_shops for select to authenticated using (public.is_admin());
drop policy if exists admin_read on public.contract_shops;
create policy admin_read on public.contract_shops for select to authenticated using (public.is_admin());

-- 3. 서명이 끝난 계약은 그대로 지켜요 (기존 guard 에 group_id 한 줄만 더함) ----------
create or replace function public.contracts_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.signed_at is not null then raise exception '서명이 끝난 계약은 지울 수 없어요'; end if;
    return old;
  end if;
  if new.body_html is distinct from old.body_html or new.body_hash is distinct from old.body_hash or new.shop_id is distinct from old.shop_id
     or new.group_id is distinct from old.group_id then
    raise exception '계약 내용은 바꿀 수 없어요 (새 계약을 만들어 주세요)';
  end if;
  if old.signed_at is not null
     and (to_jsonb(new) - 'is_test' - 'updated_at') is distinct from (to_jsonb(old) - 'is_test' - 'updated_at') then
    raise exception '서명이 끝난 계약은 고칠 수 없어요 (새 계약을 만들어 주세요)';
  end if;
  return new;
end $$;

-- 적용 업체 목록은 서명 뒤에 바꿀 수 없어요
create or replace function public.contract_shops_guard() returns trigger
language plpgsql set search_path = public as $$
declare cid uuid := coalesce(new.contract_id, old.contract_id);
begin
  if exists (select 1 from contracts where id = cid and signed_at is not null) then
    raise exception '서명이 끝난 계약의 적용 업체는 바꿀 수 없어요';
  end if;
  if tg_op = 'DELETE' then return old; end if; return new;
end $$;
drop trigger if exists contract_shops_guard on public.contract_shops;
create trigger contract_shops_guard before insert or update or delete on public.contract_shops for each row execute function public.contract_shops_guard();

-- 4. 업체의 계약서가 이중 계약을 만드는지 살펴보는 도우미 (함수 안에서만 써요) --------------
-- 돌려주는 값: { signed: 서명 끝난 건수, open: 서명 대기 중인 건수 }  (🧪 테스트 계약은 세지 않아요)
create or replace function public.contract_shop_busy(p_shop text, p_skip uuid default null) returns jsonb
language sql stable security definer set search_path = public as $$
  with c as (
    select k.id, k.signed_at, k.status, k.expires_at from contracts k
    where not k.is_test and k.status <> 'cancelled' and k.id is distinct from p_skip
      and (k.shop_id = p_shop or exists (select 1 from contract_shops s where s.contract_id = k.id and s.shop_id = p_shop))
  )
  select jsonb_build_object(
    'signed', (select count(*) from c where signed_at is not null),
    'open',   (select count(*) from c where signed_at is null and status in ('sent', 'opened') and (expires_at is null or expires_at > now())));
$$;
revoke all on function public.contract_shop_busy(text, uuid) from public, anon, authenticated;

-- 5. 관리자 함수 -----------------------------------------------------------
-- 그룹 만들기 · 고치기 (p_id 가 비면 새로 만들어요) · 회사 정보는 info 에 통째로
create or replace function public.cgroup_save(p_id uuid, p_name text, p_rate numeric, p_info jsonb) returns uuid
language plpgsql security definer set search_path = public as $$
declare gid uuid := p_id;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if coalesce(btrim(p_name), '') = '' then raise exception '그룹 이름을 적어 주세요'; end if;
  if p_info is not null and jsonb_typeof(p_info) <> 'object' then raise exception '회사 정보 형식이 달라요'; end if;
  if gid is null then
    insert into contract_groups (name, commission_rate, info, created_by) values (btrim(p_name), p_rate, coalesce(p_info, '{}'::jsonb), auth.uid()) returning id into gid;
  else
    update contract_groups set name = btrim(p_name), commission_rate = p_rate, info = coalesce(p_info, info), updated_at = now() where id = gid;
    if not found then raise exception '그룹을 찾을 수 없어요'; end if;
  end if;
  return gid;
end $$;

-- 그룹 지우기: 업체도 계약서도 없을 때만
create or replace function public.cgroup_delete(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if exists (select 1 from contract_group_shops where group_id = p_id) then raise exception '속한 업체가 있어요 · 먼저 업체를 빼 주세요'; end if;
  if exists (select 1 from contracts where group_id = p_id) then raise exception '이 그룹으로 만든 계약서가 있어서 지울 수 없어요'; end if;
  delete from contract_groups where id = p_id;
end $$;

-- 업체를 그룹에 넣기 · 옮기기 · 빼기 (p_group 이 비면 빼기)
--   서명 끝난 계약이 있으면 항상 막아요 · 서명 대기 중인 계약은 p_cancel_open = true 일 때만 취소하고 넣어요
create or replace function public.cgroup_set_shop(p_shop text, p_group uuid, p_rate_override numeric default null, p_cancel_open boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare busy jsonb; cur uuid; cancelled uuid[] := '{}'; r record;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if not exists (select 1 from shops where id = p_shop) then raise exception '업체를 찾을 수 없어요'; end if;
  select group_id into cur from contract_group_shops where shop_id = p_shop;
  if p_group is null then
    -- 빼기: 이 업체가 들어 있는 그룹 계약이 서명됐거나 대기 중이면 막아요
    busy := contract_shop_busy(p_shop);
    if (busy ->> 'signed')::int > 0 then raise exception '이 업체가 적용된 서명 완료 계약이 있어서 그룹에서 뺄 수 없어요'; end if;
    if (busy ->> 'open')::int > 0 then raise exception '이 업체가 적용된 서명 대기 계약이 있어요 · ✍️ 계약 탭에서 먼저 취소해 주세요'; end if;
    delete from contract_group_shops where shop_id = p_shop;
    return jsonb_build_object('ok', true, 'cancelled', cancelled);
  end if;
  if not exists (select 1 from contract_groups where id = p_group) then raise exception '그룹을 찾을 수 없어요'; end if;
  if cur is not null and cur <> p_group then
    busy := contract_shop_busy(p_shop);
    if (busy ->> 'signed')::int > 0 or (busy ->> 'open')::int > 0 then raise exception '이 업체는 다른 그룹 계약에 묶여 있어서 옮길 수 없어요 · 계약을 먼저 정리해 주세요'; end if;
  end if;
  if cur is distinct from p_group then
    busy := contract_shop_busy(p_shop);
    if (busy ->> 'signed')::int > 0 then
      raise exception '이미 서명한 계약서가 있는 업체는 그룹에 넣을 수 없어요 (이중 계약 방지)';
    end if;
    if (busy ->> 'open')::int > 0 then
      if not coalesce(p_cancel_open, false) then
        raise exception '서명 대기 중인 계약서가 % 건 있어요 · 취소하고 넣으려면 확인이 필요해요', (busy ->> 'open')::int;
      end if;
      for r in select id from contracts where shop_id = p_shop and not is_test and signed_at is null and status in ('sent', 'opened') and (expires_at is null or expires_at > now()) for update loop
        update contracts set status = 'cancelled', key_hash = null, cancelled_at = now(), cancel_note = '그룹 계약으로 합쳐서 취소', updated_at = now() where id = r.id;
        cancelled := cancelled || r.id;
      end loop;
    end if;
  end if;
  insert into contract_group_shops (shop_id, group_id, rate_override) values (p_shop, p_group, p_rate_override)
  on conflict (shop_id) do update set group_id = excluded.group_id, rate_override = excluded.rate_override;
  return jsonb_build_object('ok', true, 'cancelled', cancelled);
end $$;

-- 업체별 수수료율 예외만 고치기 (비우면 그룹 기본값)
create or replace function public.cgroup_set_rate(p_shop text, p_rate numeric) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  update contract_group_shops set rate_override = p_rate where shop_id = p_shop;
  if not found then raise exception '그룹에 속한 업체가 아니에요'; end if;
end $$;

-- 계약 취소: 서명 전만 · 상태만 바꾸고 보낸 날짜 · 열람 기록은 그대로 남겨요 · 링크는 바로 끊어요
drop function if exists public.contract_cancel(uuid);
create or replace function public.contract_cancel(p_id uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare c contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from contracts where id = p_id for update;
  if not found then raise exception '계약을 찾을 수 없어요'; end if;
  if c.signed_at is not null then raise exception '서명이 끝난 계약은 취소할 수 없어요'; end if;
  update contracts set status = 'cancelled', key_hash = null, cancelled_at = coalesce(cancelled_at, now()),
    cancel_note = coalesce(nullif(btrim(p_note), ''), cancel_note), updated_at = now() where id = p_id;
end $$;

-- 개별 계약서: 그룹에 속한 업체는 만들 수 없어요 (그룹 계약으로) · 나머지는 universe120 과 같아요
create or replace function public.contract_issue(p_shop_id text, p_lang text, p_html text, p_rate numeric default null, p_days int default 14,
                                                 p_test boolean default false, p_replace uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v int; sig jsonb; cid uuid; exp timestamptz; old contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if not exists (select 1 from shops where id = p_shop_id) then raise exception '업체를 찾을 수 없어요'; end if;
  if exists (select 1 from contract_group_shops where shop_id = p_shop_id) and not coalesce(p_test, false) then
    raise exception '이 업체는 운영 회사(그룹)에 속해 있어요 · 그룹 계약서로 보내 주세요 (이중 계약 방지)';
  end if;
  if coalesce(btrim(p_html), '') = '' or char_length(p_html) > 1500000 then raise exception '계약 내용이 비었거나 너무 길어요'; end if;
  if p_html ~* '<\s*(script|iframe|object|embed|link|meta|form|input|style)\y' or p_html ~* '<[^>]*\son[a-z]+\s*=' or p_html ~* 'javascript\s*:' then
    raise exception '계약 내용에 넣을 수 없는 코드가 있어요';
  end if;
  if p_html ~ 'ct-miss' then raise exception '아직 입력이 필요한 칸이 남아 있어요'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then p_days := 14; end if;
  if p_replace is not null then
    select * into old from contracts where id = p_replace for update;
    if found and old.signed_at is null and old.status <> 'cancelled' then
      update contracts set status = 'cancelled', key_hash = null, cancelled_at = now(), updated_at = now() where id = old.id;
    end if;
  end if;
  select coalesce(max(version), 0) + 1 into v from contracts where shop_id = p_shop_id;
  select value into sig from settings where key = 'contract_sig';
  k := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  exp := now() + make_interval(days => p_days);
  insert into contracts (shop_id, version, lang, body_html, body_hash, commission_rate, status, key_hash, expires_at, sent_at,
                         ud_signer, ud_title, ud_sign_image, ud_signed_at, is_test, created_by)
  values (p_shop_id, v, coalesce(nullif(btrim(p_lang), ''), 'ko'), p_html, contract_sha(p_html), p_rate, 'sent', contract_sha(k), exp, now(),
          nullif(sig ->> 'signer', ''), nullif(sig ->> 'title', ''), nullif(sig ->> 'image', ''),
          case when coalesce(sig ->> 'image', '') <> '' then now() end, coalesce(p_test, false), auth.uid())
  returning id into cid;
  return jsonb_build_object('id', cid, 'key', k, 'expires_at', exp, 'version', v, 'ud_signed', coalesce(sig ->> 'image', '') <> '');
end $$;

-- 그룹 계약서 만들기: 그룹 + 적용 업체 목록 (본문은 화면이 별지까지 채워서 보내요 · 서버가 업체 목록을 따로 적어 둬요)
create or replace function public.contract_issue_group(p_group uuid, p_shops text[], p_lang text, p_html text, p_rate numeric default null,
                                                       p_days int default 14, p_test boolean default false, p_replace uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v int; sig jsonb; cid uuid; exp timestamptz; old contracts; sid text; busy jsonb; ids text[];
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if not exists (select 1 from contract_groups where id = p_group) then raise exception '그룹을 찾을 수 없어요'; end if;
  ids := (select coalesce(array_agg(distinct x), '{}') from unnest(coalesce(p_shops, '{}')) as x);
  if coalesce(array_length(ids, 1), 0) = 0 then raise exception '적용할 업체를 하나 이상 골라 주세요'; end if;
  if array_length(ids, 1) > 50 then raise exception '한 계약서에 적용할 수 있는 업체는 50곳까지예요'; end if;
  foreach sid in array ids loop
    if not exists (select 1 from contract_group_shops where shop_id = sid and group_id = p_group) then
      raise exception '그룹에 속하지 않은 업체가 들어 있어요 (%)', sid;
    end if;
    busy := contract_shop_busy(sid, p_replace);
    if (busy ->> 'signed')::int > 0 and not coalesce(p_test, false) then raise exception '이미 서명한 계약서가 있는 업체가 있어요 (%) · 이중 계약 방지', sid; end if;
    if (busy ->> 'open')::int > 0 and not coalesce(p_test, false) then raise exception '서명 대기 중인 계약서가 있는 업체가 있어요 (%) · ✍️ 계약 탭에서 먼저 취소해 주세요', sid; end if;
  end loop;
  if coalesce(btrim(p_html), '') = '' or char_length(p_html) > 1500000 then raise exception '계약 내용이 비었거나 너무 길어요'; end if;
  if p_html ~* '<\s*(script|iframe|object|embed|link|meta|form|input|style)\y' or p_html ~* '<[^>]*\son[a-z]+\s*=' or p_html ~* 'javascript\s*:' then
    raise exception '계약 내용에 넣을 수 없는 코드가 있어요';
  end if;
  if p_html ~ 'ct-miss' then raise exception '아직 입력이 필요한 칸이 남아 있어요'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then p_days := 14; end if;
  if p_replace is not null then
    select * into old from contracts where id = p_replace for update;
    if found and old.signed_at is null and old.status <> 'cancelled' then
      update contracts set status = 'cancelled', key_hash = null, cancelled_at = now(), updated_at = now() where id = old.id;
    end if;
  end if;
  select coalesce(max(version), 0) + 1 into v from contracts where group_id = p_group;
  select value into sig from settings where key = 'contract_sig';
  k := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  exp := now() + make_interval(days => p_days);
  insert into contracts (shop_id, group_id, version, lang, body_html, body_hash, commission_rate, status, key_hash, expires_at, sent_at,
                         ud_signer, ud_title, ud_sign_image, ud_signed_at, is_test, created_by)
  values (null, p_group, v, coalesce(nullif(btrim(p_lang), ''), 'ko'), p_html, contract_sha(p_html), p_rate, 'sent', contract_sha(k), exp, now(),
          nullif(sig ->> 'signer', ''), nullif(sig ->> 'title', ''), nullif(sig ->> 'image', ''),
          case when coalesce(sig ->> 'image', '') <> '' then now() end, coalesce(p_test, false), auth.uid())
  returning id into cid;
  insert into contract_shops (contract_id, shop_id, rate_override)
  select cid, g.shop_id, g.rate_override from contract_group_shops g where g.group_id = p_group and g.shop_id = any (ids);
  return jsonb_build_object('id', cid, 'key', k, 'expires_at', exp, 'version', v, 'ud_signed', coalesce(sig ->> 'image', '') <> '', 'shops', array_length(ids, 1));
end $$;

revoke all on function public.cgroup_save(uuid, text, numeric, jsonb), public.cgroup_delete(uuid), public.cgroup_set_shop(text, uuid, numeric, boolean), public.cgroup_set_rate(text, numeric),
  public.contract_cancel(uuid, text), public.contract_issue(text, text, text, numeric, int, boolean, uuid),
  public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid) from public, anon;
grant execute on function public.cgroup_save(uuid, text, numeric, jsonb), public.cgroup_delete(uuid), public.cgroup_set_shop(text, uuid, numeric, boolean), public.cgroup_set_rate(text, numeric),
  public.contract_cancel(uuid, text), public.contract_issue(text, text, text, numeric, int, boolean, uuid),
  public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid) to authenticated;

-- 확인: 표 3개 · 새 함수 6개가 보이면 돼요 (그룹은 아직 없어요)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('contract_groups', 'contract_group_shops', 'contract_shops')) as 표_3개,
       (select count(*) from pg_proc where proname in ('cgroup_save', 'cgroup_delete', 'cgroup_set_shop', 'cgroup_set_rate', 'contract_issue_group', 'contract_shop_busy')) as 함수_6개;
-- 되돌리기 (필요할 때만 · 그룹으로 만든 계약서가 없을 때):
-- drop function if exists public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid), public.contract_shop_busy(text, uuid), public.cgroup_set_rate(text, numeric), public.cgroup_set_shop(text, uuid, numeric, boolean), public.cgroup_delete(uuid), public.cgroup_save(uuid, text, numeric, jsonb), public.contract_shops_guard();
-- drop table if exists public.contract_shops, public.contract_group_shops, public.contract_groups;
-- alter table public.contracts drop constraint if exists contracts_target_chk, drop column if exists group_id, drop column if exists cancelled_at, drop column if exists cancel_note;
-- (contract_cancel · contract_issue · contracts_guard 는 universe120 의 정의로 다시 실행하면 돼요 · 백업은 settings.backup_u148)

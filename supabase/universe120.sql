-- ===============================================================
-- universe120 · 계약서 전자서명 (업체가 링크로 계약서를 읽고 서명)
--  · 이 SQL 에는 계약 내용 · 계좌 · 연락처 · 서명 그림 · 값이 없어요 (표 구조와 함수만)
--  · 표 contracts: 관리자(full)만 읽어요. 쓰기는 아래 함수로만 (표를 직접 고칠 수 없어요)
--  · 업체(로그인 없음)는 함수 2개만 열려 있어요: contract_view(열쇠) · contract_sign(열쇠 …)
--  · 열쇠 원문은 저장하지 않아요 (sha256 해시만) · 서명할 때 시각 · IP · 기기는 서버가 직접 적어요
--  · 서명이 끝난 계약은 트리거가 고치기 · 지우기를 막아요 (고치려면 새 계약을 만들어요)
--  · 잘못된 열쇠를 반복하면 그 IP 를 15분 막아요 (contract_fails)
--  · 슬랙 알림 종류 'contract' 가 새로 생겨요 (이벤트 이름만 · 업체명 · 내용 없음)
--    → 관리자 → 계정 → 슬랙 알림에서 '✍️ 계약 서명' 채널 주소를 넣어요 (비우면 기본 채널)
--  · 두 번 실행해도 안전해요 · 되돌리기는 파일 끝
-- ===============================================================
create table if not exists public.contracts (
  id               uuid primary key default gen_random_uuid(),
  shop_id          text not null,                          -- shops.id
  version          int  not null default 1,                -- 같은 업체의 몇 번째 계약서
  lang             text not null default 'ko+vi',          -- 계약서 언어 (표시용)
  body_html        text not null,                          -- 계약 내용 스냅샷 (값이 채워진 최종본 · 한 번 만들면 못 바꿔요)
  body_hash        text not null,                          -- sha256(body_html) · 서버가 계산
  commission_rate  numeric,
  status           text not null default 'sent' check (status in ('draft', 'sent', 'opened', 'signed', 'expired', 'cancelled')),
  key_hash         text unique,                            -- sha256(열쇠) · 열쇠 원문은 저장하지 않아요
  expires_at       timestamptz,
  sent_at          timestamptz,
  first_opened_at  timestamptz,
  open_count       int not null default 0,
  -- 업체 서명 (서버가 적어요)
  signed_at        timestamptz,
  signer_name      text,
  signer_title     text,
  sign_method      text check (sign_method in ('draw', 'type')),
  sign_image       text,                                   -- data:image/png;base64,…
  sign_lang        text,                                   -- 서명 화면 언어
  sign_ip          text,
  sign_ua          text,
  sign_hdr         jsonb,                                  -- 증거용 요청 헤더 (IP 관련 · 기기)
  sign_hash        text,                                   -- 서명 순간 계산한 sha256(body_html)
  -- 엉클데이 서명 (링크를 만들 때 설정의 서명을 붙여요)
  ud_signer        text,
  ud_title         text,
  ud_sign_image    text,
  ud_signed_at     timestamptz,
  is_test          boolean not null default false,
  created_by       uuid,
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index if not exists contracts_shop_idx on public.contracts (shop_id, version desc);
create table if not exists public.contract_fails (
  ip           text primary key,
  n            int not null default 0,
  first_at     timestamptz not null default now(),
  locked_until timestamptz
);
alter table public.contracts enable row level security;
alter table public.contract_fails enable row level security;
revoke all on public.contracts, public.contract_fails from anon, authenticated;
grant select on public.contracts to authenticated;                      -- 읽기만 · 쓰기는 함수로만
drop policy if exists admin_read on public.contracts;
create policy admin_read on public.contracts for select to authenticated using (public.is_admin());
-- contract_fails 는 정책이 없어요 → 함수만 읽고 써요

-- 서명이 끝난 계약은 고치기 · 지우기 · 비우기 금지 / 내용 · 업체는 처음부터 못 바꿈 (바꾸려면 새 계약)
create or replace function public.contracts_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    if old.signed_at is not null then raise exception '서명이 끝난 계약은 지울 수 없어요'; end if;
    return old;
  end if;
  if new.body_html is distinct from old.body_html or new.body_hash is distinct from old.body_hash or new.shop_id is distinct from old.shop_id then
    raise exception '계약 내용은 바꿀 수 없어요 (새 계약을 만들어 주세요)';
  end if;
  if old.signed_at is not null
     and (to_jsonb(new) - 'is_test' - 'updated_at') is distinct from (to_jsonb(old) - 'is_test' - 'updated_at') then
    raise exception '서명이 끝난 계약은 고칠 수 없어요 (새 계약을 만들어 주세요)';
  end if;
  return new;
end $$;
drop trigger if exists contracts_guard on public.contracts;
create trigger contracts_guard before update or delete on public.contracts for each row execute function public.contracts_guard();
create or replace function public.contracts_no_truncate() returns trigger
language plpgsql set search_path = public as $$
begin raise exception '계약 표는 비울 수 없어요'; end $$;
drop trigger if exists contracts_no_truncate on public.contracts;
create trigger contracts_no_truncate before truncate on public.contracts for each statement execute function public.contracts_no_truncate();

-- 요청 헤더 (PostgREST 가 넣어 줘요 · 직접 SQL 이면 비어 있어요)
create or replace function public.contract_hdr() returns jsonb
language plpgsql stable set search_path = public as $$
declare s text;
begin
  s := nullif(current_setting('request.headers', true), '');
  return coalesce(s::jsonb, '{}'::jsonb);
exception when others then return '{}'::jsonb;
end $$;
create or replace function public.contract_ip(h jsonb) returns text
language sql immutable as $$
  select coalesce(nullif(btrim(h ->> 'cf-connecting-ip'), ''), nullif(btrim(h ->> 'x-real-ip'), ''),
                  nullif(btrim(split_part(coalesce(h ->> 'x-forwarded-for', ''), ',', 1)), ''), 'unknown')
$$;
create or replace function public.contract_sha(t text) returns text
language sql immutable as $$ select encode(sha256(convert_to(coalesce(t, ''), 'utf8')), 'hex') $$;

-- 잘못된 열쇠 반복 막기: 10분 안에 8번 틀리면 15분 막아요 (이 함수는 아래 함수들 안에서만 불려요)
create or replace function public.contract_fail(p_ip text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if coalesce(p_ip, 'unknown') = 'unknown' then return; end if;   -- IP 를 알 수 없으면 세지 않아요 (모두가 한 묶음이 돼서 전체가 잠기는 것을 막아요)
  insert into contract_fails (ip, n, first_at) values (p_ip, 1, now())
  on conflict (ip) do update set
    n = case when contract_fails.first_at < now() - interval '10 minutes' then 1 else contract_fails.n + 1 end,
    first_at = case when contract_fails.first_at < now() - interval '10 minutes' then now() else contract_fails.first_at end,
    locked_until = case when (case when contract_fails.first_at < now() - interval '10 minutes' then 1 else contract_fails.n + 1 end) >= 8
                        then now() + interval '15 minutes' else contract_fails.locked_until end;
end $$;
create or replace function public.contract_locked(p_ip text) returns boolean
language sql stable security definer set search_path = public as $$
  select p_ip is distinct from 'unknown' and exists (select 1 from contract_fails where ip = p_ip and locked_until > now())
$$;

-- 업체: 열쇠로 계약서 한 건 열기 (열쇠가 틀리거나 · 만료 · 이미 서명 · 취소 · 잠김 모두 같은 답: ok=false)
-- ⚠ 실패해도 예외를 던지지 않고 값으로 돌려줘요 (예외를 던지면 '틀린 횟수' 기록도 같이 취소돼요)
create or replace function public.contract_view(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h jsonb := contract_hdr(); ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); c contracts;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  select * into c from contracts where key_hash = contract_sha(k) for update;
  if not found or c.status not in ('sent', 'opened') or c.signed_at is not null then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  if c.expires_at is not null and c.expires_at < now() then
    update contracts set status = 'expired', updated_at = now() where id = c.id;
    return jsonb_build_object('ok', false);
  end if;
  if c.first_opened_at is null then
    update contracts set status = 'opened', first_opened_at = now(), open_count = 1, updated_at = now() where id = c.id;
    if not c.is_test then begin perform slack_send('contract', '👀 업체가 계약서를 열었어요 (관리자 → 계약에서 확인)'); exception when others then null; end; end if;
  else
    update contracts set open_count = least(open_count + 1, 1000), updated_at = now() where id = c.id;
  end if;
  return jsonb_build_object('ok', true, 'lang', c.lang, 'body_html', c.body_html, 'body_hash', c.body_hash, 'expires_at', c.expires_at,
    'ud_signer', c.ud_signer, 'ud_title', c.ud_title, 'ud_sign_image', c.ud_sign_image, 'ud_signed_at', c.ud_signed_at, 'version', c.version);
end $$;

-- 업체: 서명하기 (시각 · IP · 기기 · 해시는 서버가 직접 적어요 · 업체가 보낼 수 없어요)
create or replace function public.contract_sign(p_key text, p_name text, p_title text, p_image text, p_method text, p_agree boolean, p_lang text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare h jsonb := contract_hdr(); ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); c contracts;
        nm text; ti text; hh text; t timestamptz := clock_timestamp();
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false, 'err', 'unavailable'); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'unavailable'); end if;
  select * into c from contracts where key_hash = contract_sha(k) for update;
  if not found or c.status not in ('sent', 'opened') or c.signed_at is not null or (c.expires_at is not null and c.expires_at < now()) then
    perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'unavailable');
  end if;
  nm := btrim(regexp_replace(coalesce(p_name, ''), '[[:cntrl:]]', '', 'g'));
  ti := btrim(regexp_replace(coalesce(p_title, ''), '[[:cntrl:]]', '', 'g'));
  if coalesce(p_agree, false) is not true then return jsonb_build_object('ok', false, 'err', 'agree'); end if;
  if nm = '' or char_length(nm) > 80 then return jsonb_build_object('ok', false, 'err', 'name'); end if;
  if ti = '' or char_length(ti) > 80 then return jsonb_build_object('ok', false, 'err', 'title'); end if;
  if p_method is null or p_method not in ('draw', 'type') then return jsonb_build_object('ok', false, 'err', 'method'); end if;
  if p_image is null or p_image !~ '^data:image/png;base64,[A-Za-z0-9+/]+={0,2}$' or char_length(p_image) < 300 or char_length(p_image) > 200000 then
    return jsonb_build_object('ok', false, 'err', 'image');
  end if;
  hh := contract_sha(c.body_html);
  update contracts set status = 'signed', signed_at = t, signer_name = nm, signer_title = ti, sign_method = p_method, sign_image = p_image,
         sign_lang = case when p_lang in ('vi', 'ko', 'en') then p_lang else null end, sign_ip = ip, sign_ua = left(coalesce(h ->> 'user-agent', ''), 400),
         sign_hdr = jsonb_strip_nulls(jsonb_build_object('cf-connecting-ip', left(h ->> 'cf-connecting-ip', 100), 'x-real-ip', left(h ->> 'x-real-ip', 100),
                    'x-forwarded-for', left(h ->> 'x-forwarded-for', 300), 'accept-language', left(h ->> 'accept-language', 100))),
         sign_hash = hh, updated_at = now()
   where id = c.id;
  if not c.is_test then begin perform slack_send('contract', '✅ 업체가 계약서에 서명했어요 (관리자 → 계약에서 서명본을 받을 수 있어요)'); exception when others then null; end; end if;
  return jsonb_build_object('ok', true, 'signed_at', t, 'hash', left(hh, 16), 'match', hh = c.body_hash);
end $$;
revoke all on function public.contract_view(text), public.contract_sign(text, text, text, text, text, boolean, text) from public;
grant execute on function public.contract_view(text), public.contract_sign(text, text, text, text, text, boolean, text) to anon, authenticated;
revoke all on function public.contract_fail(text), public.contract_locked(text) from public, anon, authenticated;
revoke all on function public.contract_hdr(), public.contract_ip(jsonb), public.contract_sha(text) from public, anon, authenticated;

-- 관리자: 계약 만들고 서명 링크의 열쇠 받기 (열쇠는 이때 한 번만 보여요 · 서버에는 해시만 남아요)
create or replace function public.contract_issue(p_shop_id text, p_lang text, p_html text, p_rate numeric default null, p_days int default 14,
                                                 p_test boolean default false, p_replace uuid default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v int; sig jsonb; cid uuid; exp timestamptz; old contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if not exists (select 1 from shops where id = p_shop_id) then raise exception '업체를 찾을 수 없어요'; end if;
  if coalesce(btrim(p_html), '') = '' or char_length(p_html) > 1500000 then raise exception '계약 내용이 비었거나 너무 길어요'; end if;
  if p_html ~* '<\s*(script|iframe|object|embed|link|meta|form|input|style)\y' or p_html ~* '<[^>]*\son[a-z]+\s*=' or p_html ~* 'javascript\s*:' then
    raise exception '계약 내용에 넣을 수 없는 코드가 있어요';
  end if;
  if p_html ~ 'ct-miss' then raise exception '아직 입력이 필요한 칸이 남아 있어요'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then p_days := 14; end if;
  if p_replace is not null then
    select * into old from contracts where id = p_replace for update;
    if found and old.signed_at is null and old.status <> 'cancelled' then
      update contracts set status = 'cancelled', key_hash = null, updated_at = now() where id = old.id;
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

-- 관리자: 링크 다시 만들기 (예전 링크는 바로 무효 · 서명 전만)
create or replace function public.contract_reissue(p_id uuid, p_days int default 14) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; exp timestamptz; c contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from contracts where id = p_id for update;
  if not found then raise exception '계약을 찾을 수 없어요'; end if;
  if c.signed_at is not null then raise exception '서명이 끝난 계약은 링크를 다시 만들 수 없어요'; end if;
  if c.status = 'cancelled' then raise exception '취소된 계약이에요 (새 계약을 만들어 주세요)'; end if;
  if p_days is null or p_days < 1 or p_days > 60 then p_days := 14; end if;
  k := replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '');
  exp := now() + make_interval(days => p_days);
  update contracts set key_hash = contract_sha(k), expires_at = exp, sent_at = now(), status = case when first_opened_at is null then 'sent' else 'opened' end, updated_at = now() where id = p_id;
  return jsonb_build_object('id', p_id, 'key', k, 'expires_at', exp);
end $$;
create or replace function public.contract_cancel(p_id uuid) returns void
language plpgsql security definer set search_path = public as $$
declare c contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from contracts where id = p_id for update;
  if not found then raise exception '계약을 찾을 수 없어요'; end if;
  if c.signed_at is not null then raise exception '서명이 끝난 계약은 취소할 수 없어요'; end if;
  update contracts set status = 'cancelled', key_hash = null, updated_at = now() where id = p_id;
end $$;
create or replace function public.contract_set_test(p_id uuid, p_on boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  update contracts set is_test = coalesce(p_on, false), updated_at = now() where id = p_id;
end $$;
-- 관리자: 서명 증거 확인 (저장된 해시 · 지금 다시 계산한 해시 · 서명 순간의 해시가 모두 같은지)
create or replace function public.contract_verify(p_id uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c contracts; nowh text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from contracts where id = p_id;
  if not found then raise exception '계약을 찾을 수 없어요'; end if;
  nowh := contract_sha(c.body_html);
  return jsonb_build_object('stored', c.body_hash, 'computed', nowh, 'signed', c.sign_hash,
    'match', nowh = c.body_hash and (c.sign_hash is null or c.sign_hash = c.body_hash));
end $$;
revoke all on function public.contract_issue(text, text, text, numeric, int, boolean, uuid), public.contract_reissue(uuid, int), public.contract_cancel(uuid),
  public.contract_set_test(uuid, boolean), public.contract_verify(uuid) from public, anon;
grant execute on function public.contract_issue(text, text, text, numeric, int, boolean, uuid), public.contract_reissue(uuid, int), public.contract_cancel(uuid),
  public.contract_set_test(uuid, boolean), public.contract_verify(uuid) to authenticated;

-- 슬랙 알림 종류 'contract' 추가
update public.slack_cfg set events = array_append(events, 'contract') where id = 1 and not ('contract' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo','reminder','contract'];

-- 확인: 표 2개 · 함수 8개가 보이면 돼요 (계약은 아직 없어요)
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('contracts', 'contract_fails')) as 표_2개,
       (select count(*) from pg_proc where proname in ('contract_view', 'contract_sign', 'contract_issue', 'contract_reissue', 'contract_cancel', 'contract_set_test', 'contract_verify', 'contracts_guard')) as 함수_8개;
-- 되돌리기 (필요할 때만 · 서명 기록이 모두 지워져요):
-- drop trigger if exists contracts_guard on public.contracts; drop trigger if exists contracts_no_truncate on public.contracts;
-- drop function if exists public.contract_view(text), public.contract_sign(text, text, text, text, text, boolean, text), public.contract_issue(text, text, text, numeric, int, boolean, uuid), public.contract_reissue(uuid, int), public.contract_cancel(uuid), public.contract_set_test(uuid, boolean), public.contract_verify(uuid), public.contract_fail(text), public.contract_locked(text), public.contract_hdr(), public.contract_ip(jsonb), public.contract_sha(text), public.contracts_guard(), public.contracts_no_truncate();
-- drop table if exists public.contract_fails, public.contracts;
-- update public.slack_cfg set events = array_remove(events, 'contract') where id = 1;

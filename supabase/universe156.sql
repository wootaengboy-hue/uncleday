-- ===============================================================
-- universe156 · 소개 용역형 계약서 (그룹 계약) — 검토용 초안 상태 · 형광펜 기본값
--  · 이 SQL 에는 이름 · 연락처 · 업체 정보 · 계약 조건 값이 없어요 (칸과 함수만)
--    → 갑(Bên A) 성명 · 국적 · 연락처는 관리자 → 계정 → '갑 정보'에서 입력해요 (settings.contract_party_a · 저장소에는 안 올라가요)
--  · contracts 에 새 칸 3개
--      ctype   계약 유형: 'platform'(기본 · 예전 계약 전부) / 'intro'(소개 용역형)
--      review  검토용 초안이면 true → 업체는 읽을 수만 있고 서명은 서버가 막아요 (서명 요청으로 바꾸면 같은 링크로 서명)
--      hl      업체가 여는 화면에서 '노란 형광펜(바뀐 내용)'을 처음부터 켜 둘지
--    (본문 · 해시는 못 바꾸는 규칙은 그대로예요 · 이 칸들은 서명 전에만 바꿀 수 있어요 · 서명이 끝나면 contracts_guard 가 모두 막아요)
--  · contract_view  → ctype · review · hl 를 함께 돌려줘요
--  · contract_sign  → review 상태면 서명을 받지 않아요 (err: 'review')
--  · contract_issue_group → 새 값 3개(p_ctype · p_review · p_hl · 기본값 있음 · 예전 방식 호출도 그대로 돼요)
--  · contract_set_state(p_id, p_review, p_hl) → 서명 전 계약의 상태만 바꿈 (관리자만)
--  · 두 번 실행해도 안전해요 · 되돌리기는 파일 끝
-- 실행 전 백업: contracts 전체(서명 그림 제외)를 settings.backup_u156 에 한 번 남겨요 (이미 있으면 덮어쓰지 않아요)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u156', jsonb_build_object('at', now(), 'contracts', coalesce((select jsonb_agg(to_jsonb(c) - 'sign_image' - 'ud_sign_image') from public.contracts c), '[]'::jsonb))
where not exists (select 1 from public.settings where key = 'backup_u156');

alter table public.contracts add column if not exists ctype  text    not null default 'platform';
alter table public.contracts add column if not exists review boolean not null default false;
alter table public.contracts add column if not exists hl     boolean not null default true;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'contracts_ctype_chk') then
    alter table public.contracts add constraint contracts_ctype_chk check (ctype in ('platform', 'intro'));
  end if;
end $$;

-- 업체: 열쇠로 계약서 한 건 열기 (universe120 과 같고 ctype · review · hl 만 더 돌려줘요)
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
    'ud_signer', c.ud_signer, 'ud_title', c.ud_title, 'ud_sign_image', c.ud_sign_image, 'ud_signed_at', c.ud_signed_at, 'version', c.version,
    'ctype', c.ctype, 'review', c.review, 'hl', c.hl);
end $$;

-- 업체: 서명하기 (universe120 과 같고, 검토용 초안(review)이면 서명을 받지 않아요)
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
  if c.review then return jsonb_build_object('ok', false, 'err', 'review'); end if;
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

-- 관리자: 그룹 계약서 만들기 (universe148 과 같고 p_ctype · p_review · p_hl 만 더해요 · 예전 8개 값만 보내도 돼요)
drop function if exists public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid);
create or replace function public.contract_issue_group(p_group uuid, p_shops text[], p_lang text, p_html text, p_rate numeric default null,
                                                       p_days int default 14, p_test boolean default false, p_replace uuid default null,
                                                       p_ctype text default 'platform', p_review boolean default false, p_hl boolean default true) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v int; sig jsonb; cid uuid; exp timestamptz; old contracts; sid text; busy jsonb; ids text[]; ct text := coalesce(nullif(btrim(p_ctype), ''), 'platform');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if ct not in ('platform', 'intro') then raise exception '계약 유형이 올바르지 않아요'; end if;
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
                         ud_signer, ud_title, ud_sign_image, ud_signed_at, is_test, created_by, ctype, review, hl)
  values (null, p_group, v, coalesce(nullif(btrim(p_lang), ''), 'ko'), p_html, contract_sha(p_html), p_rate, 'sent', contract_sha(k), exp, now(),
          nullif(sig ->> 'signer', ''), nullif(sig ->> 'title', ''), nullif(sig ->> 'image', ''),
          case when coalesce(sig ->> 'image', '') <> '' then now() end, coalesce(p_test, false), auth.uid(), ct, coalesce(p_review, false), coalesce(p_hl, true))
  returning id into cid;
  insert into contract_shops (contract_id, shop_id, rate_override)
  select cid, g.shop_id, g.rate_override from contract_group_shops g where g.group_id = p_group and g.shop_id = any (ids);
  return jsonb_build_object('id', cid, 'key', k, 'expires_at', exp, 'version', v, 'ud_signed', coalesce(sig ->> 'image', '') <> '', 'shops', array_length(ids, 1), 'review', coalesce(p_review, false));
end $$;

-- 관리자: 서명 전 계약의 상태 바꾸기 (검토용 초안 ↔ 서명 요청 · 형광펜 기본값) · 본문 · 링크는 그대로예요
create or replace function public.contract_set_state(p_id uuid, p_review boolean, p_hl boolean) returns void
language plpgsql security definer set search_path = public as $$
declare c contracts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from contracts where id = p_id for update;
  if not found then raise exception '계약을 찾을 수 없어요'; end if;
  if c.signed_at is not null then raise exception '서명이 끝난 계약은 바꿀 수 없어요'; end if;
  if c.status in ('cancelled', 'expired') then raise exception '취소되거나 만료된 계약이에요'; end if;
  update contracts set review = coalesce(p_review, review), hl = coalesce(p_hl, hl), updated_at = now() where id = p_id;
end $$;
revoke all on function public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid, text, boolean, boolean), public.contract_set_state(uuid, boolean, boolean) from public, anon;
grant execute on function public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid, text, boolean, boolean), public.contract_set_state(uuid, boolean, boolean) to authenticated;

-- 확인: 새 칸 3개 · 함수가 보이면 돼요
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'contracts' and column_name in ('ctype', 'review', 'hl')) as 새_칸_3개,
       (select count(*) from pg_proc where proname in ('contract_view', 'contract_sign', 'contract_issue_group', 'contract_set_state')) as 함수_4개,
       (select count(*) from contracts where review) as 검토용_계약;
-- 되돌리기 (필요할 때만 · 검토용 상태로 만든 계약이 없을 때): 아래를 실행한 뒤 universe120 의 contract_view · contract_sign 과 universe148 의 contract_issue_group 정의를 다시 실행해요
-- drop function if exists public.contract_set_state(uuid, boolean, boolean), public.contract_issue_group(uuid, text[], text, text, numeric, int, boolean, uuid, text, boolean, boolean);
-- alter table public.contracts drop constraint if exists contracts_ctype_chk, drop column if exists ctype, drop column if exists review, drop column if exists hl;
-- (백업은 settings.backup_u156)

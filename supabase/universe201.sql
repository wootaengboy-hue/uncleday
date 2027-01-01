-- ===============================================================
-- universe201: Claude 연결(MCP) 2차 — 바로 저장 도구 · 준비 → 확인 → 실행 (2027-01-01)
--  · 1단계(바로 저장): 문의 추가 · 업체 문의 기록 · 업체 답변 기록 · 담당 지정 · 메모 · 처리 중 목록
--  · 2단계(준비 → 확인 → 실행): 예약 확정 · 보류 · 반영 · 사이트 채팅 보내기 · 업체 공개 정보 수정
--  · 실행은 관리자(full)만 · 1회용 토큰(계정 · 입력 해시 묶음 · 10분) · 직원(field)은 제안 상자로
--  · 기존 함수(crm_reflect · crm_confirm_new · resv_hold · chat_reply)는 바꾸지 않고 그대로 불러요
--  · 새 표는 RLS 로 직원만 · 직접 쓰기 금지 · 연락처는 어떤 응답에도 안 돌려줘요
--  · universe200 다음에 실행 · 두 번 실행해도 안전
-- ===============================================================
create table if not exists public.backup_u201 as select now() as at, 'universe201 전 상태: mcp 표는 universe200 것만 있었어요' as memo;
alter table public.backup_u201 enable row level security; revoke all on public.backup_u201 from anon, authenticated;

-- 감사 기록: 누가 · 언제 · 무엇을 · 이전 값 · 새 값
alter table public.mcp_audit add column if not exists actor_name text;
alter table public.mcp_audit add column if not exists before jsonb;
alter table public.mcp_audit add column if not exists after jsonb;

-- 확인 토큰 (원문은 저장하지 않고 해시만)
create table if not exists public.mcp_tokens (
  token_hash text primary key,
  user_id    uuid not null,
  action     text not null,
  input_hash text not null,
  summary    jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz,
  result     jsonb
);
alter table public.mcp_tokens enable row level security;
revoke all on public.mcp_tokens from anon, authenticated;

-- 제안 상자를 여러 종류로
alter table public.mcp_proposals add column if not exists action text not null default 'reflect';
alter table public.mcp_proposals add column if not exists payload jsonb;
alter table public.mcp_proposals add column if not exists summary jsonb;
alter table public.mcp_proposals add column if not exists input_hash text;
alter table public.mcp_proposals drop constraint if exists mcp_proposals_kind_check;
alter table public.mcp_proposals drop constraint if exists mcp_proposals_status_to_check;
alter table public.mcp_proposals drop constraint if exists mcp_proposals_check;
alter table public.mcp_proposals alter column status_to drop not null;
alter table public.mcp_proposals drop constraint if exists mcp_proposals_action_ck;
alter table public.mcp_proposals add constraint mcp_proposals_action_ck check (
  action in ('reflect', 'confirm_booking', 'hold_booking', 'send_site_chat', 'update_shop')
  and (action <> 'reflect' or (status_to in ('inquiry', 'booked', 'cancelled', 'visited') and (inquiry_id is not null or thread_id is not null)))
  and (action = 'reflect' or payload is not null));
create unique index if not exists mcp_proposals_open_payload_uq on public.mcp_proposals (action, input_hash) where state = 'pending' and action <> 'reflect';

-- 업체 문의 · 답변 기록 (업체 연락처 없음)
create table if not exists public.vendor_contacts (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  kind       text not null check (kind in ('sent', 'reply')),
  shop_id    text not null,
  inquiry_id uuid,
  channel    text check (channel is null or channel in ('zalo', 'whatsapp', 'kakao', 'line', 'email', 'phone', 'other')),
  summary    text check (summary is null or length(summary) <= 300),
  reply      text check (reply is null or reply in ('ok', 'no', 'retime', 'checking')),
  new_time   text check (new_time is null or length(new_time) <= 40),
  by_user    uuid default auth.uid(),
  by_name    text
);
create index if not exists vendor_contacts_shop_idx on public.vendor_contacts (shop_id, inquiry_id, at desc);
alter table public.vendor_contacts enable row level security;
drop policy if exists staff_read on public.vendor_contacts;
create policy staff_read on public.vendor_contacts for select to authenticated using (public.is_staff());
revoke all on public.vendor_contacts from anon, authenticated; grant select on public.vendor_contacts to authenticated;

-- 업체별 엉클데이 연락 담당
create table if not exists public.shop_contact_owner (
  shop_id    text primary key,
  owner_user uuid,
  owner_name text not null,
  set_at     timestamptz not null default now()
);
alter table public.shop_contact_owner enable row level security;
drop policy if exists staff_read on public.shop_contact_owner;
create policy staff_read on public.shop_contact_owner for select to authenticated using (public.is_staff());
revoke all on public.shop_contact_owner from anon, authenticated; grant select on public.shop_contact_owner to authenticated;

-- 같은 문의를 두 번 만들지 않는 열쇠
alter table public.inquiries add column if not exists mcp_key text;
create unique index if not exists inquiries_mcp_key_uq on public.inquiries (mcp_key) where mcp_key is not null;

-- ---------- 공통 도우미 ----------
create or replace function public.mcp_client() returns text language sql stable as $$ select nullif(auth.jwt() ->> 'client_id', '') $$;

create or replace function public.mcp_audit_w(p_action text, p_target text, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = public as $$
  insert into public.mcp_audit (client_id, action, target, actor_name, before, after)
  values (public.mcp_client(), p_action, p_target, public.actor_name(), p_before, p_after)
$$;

-- 남용 방지: 준비 분당 20 · 실행 분당 5 · 하루 100 · 저장 분당 30
create or replace function public.mcp_rate(p_kind text) returns void
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if p_kind = 'exec' then
    select count(*) into n from mcp_audit where actor = auth.uid() and action like 'exec:%' and at > now() - interval '1 minute';
    if n >= 5 then raise exception '너무 자주 실행했어요. 잠시 뒤에 다시 해 주세요'; end if;
    select count(*) into n from mcp_audit where actor = auth.uid() and action like 'exec:%' and at > now() - interval '1 day';
    if n >= 100 then raise exception '오늘 실행 횟수를 넘었어요'; end if;
  else
    select count(*) into n from mcp_audit where actor = auth.uid() and at > now() - interval '1 minute';
    if n >= 30 then raise exception '너무 자주 요청했어요. 잠시 뒤에 다시 해 주세요'; end if;
  end if;
end $$;

-- 엉클데이 규칙 검사 (시간 약속 문구 · 문신 시술 · 포인트 적립률)
create or replace function public.mcp_check_text(t text, p_shop boolean default false) returns void
language plpgsql immutable as $$
begin
  if t ~* '(1분 ?예약|24/7|즉시|곧[ ,.!]|곧$|바로 확정|immediately|instantly|right away|within [0-9]+ ?(min|minute))' then
    raise exception '시간을 약속하는 문구는 쓸 수 없어요';
  end if;
  if p_shop and (t ~* '(문신|tattoo)' or t ~ '적립[^"]{0,12}[0-9]+ ?%') then
    raise exception '문신 시술 · 포인트 적립률은 올릴 수 없어요';
  end if;
end $$;

-- ---------- 1단계: 바로 저장 ----------
create or replace function public.mcp_add_inquiry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v uuid; ch text := coalesce(nullif(p ->> 'channel', ''), 'kakao'); ct text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if ch not in ('kakao', 'zalo', 'whatsapp', 'line', 'instagram', 'facebook', 'phone', 'email', 'visit', 'other') then raise exception '채널을 확인해 주세요'; end if;
  if coalesce(btrim(p ->> 'body'), '') = '' then raise exception '문의 내용 요약이 필요해요'; end if;
  k := md5(ch || '|' || lower(coalesce(btrim(p ->> 'name'), '')) || '|' || coalesce(left(btrim(p ->> 'body'), 200), '') || '|' || to_char(coalesce((p ->> 'asked_at')::timestamptz, now()) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'));
  select id into v from inquiries where mcp_key = k;
  if v is not null then return jsonb_build_object('id', v, 'duplicate', true); end if;
  ct := case when coalesce(btrim(p ->> 'contact_id'), '') = '' then null else coalesce(nullif(btrim(p ->> 'contact_app'), ''), 'Contact') || ': ' || btrim(p ->> 'contact_id') end;
  insert into inquiries (channel, asked_at, name, contact, shop_id, topics, body, wish_date, wish_people, wish_menu, mcp_key)
  values (ch, coalesce((p ->> 'asked_at')::timestamptz, now()), left(nullif(btrim(p ->> 'name'), ''), 100), left(ct, 200), nullif(p ->> 'shop_id', ''),
          coalesce(array(select jsonb_array_elements_text(p -> 'topics')), '{}'), left(btrim(p ->> 'body'), 4000),
          nullif(p ->> 'wish_date', '')::date, nullif(p ->> 'wish_people', '')::int, left(nullif(p ->> 'wish_menu', ''), 120), k)
  returning id into v;
  perform mcp_audit_w('write:add_inquiry', v::text, null, jsonb_build_object('id', v));
  return jsonb_build_object('id', v, 'duplicate', false);
end $$;

create or replace function public.mcp_log_vendor_contact(p_shop text, p_inquiry uuid, p_channel text, p_summary text, p_force boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare prev vendor_contacts;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if not exists (select 1 from shops where id = p_shop) then raise exception '업체를 찾을 수 없어요'; end if;
  select * into prev from vendor_contacts where kind = 'sent' and shop_id = p_shop and inquiry_id is not distinct from p_inquiry order by at desc limit 1;
  if found and not p_force then
    return jsonb_build_object('warning', 'already_sent', 'by', prev.by_name, 'at', prev.at, 'saved', false);
  end if;
  insert into vendor_contacts (kind, shop_id, inquiry_id, channel, summary, by_name) values ('sent', p_shop, p_inquiry, nullif(p_channel, ''), left(p_summary, 300), actor_name());
  insert into shop_contact_owner (shop_id, owner_user, owner_name) values (p_shop, auth.uid(), actor_name()) on conflict do nothing;
  perform mcp_audit_w('write:log_vendor_contact', p_shop, null, jsonb_build_object('inquiry', p_inquiry, 'channel', p_channel));
  return jsonb_build_object('saved', true);
end $$;

create or replace function public.mcp_record_vendor_reply(p_shop text, p_inquiry uuid, p_reply text, p_new_time text, p_summary text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if p_reply not in ('ok', 'no', 'retime', 'checking') then raise exception '답변 종류를 확인해 주세요'; end if;
  if p_reply = 'retime' and coalesce(btrim(p_new_time), '') = '' then raise exception '새 시간이 필요해요'; end if;
  insert into vendor_contacts (kind, shop_id, inquiry_id, reply, new_time, summary, by_name) values ('reply', p_shop, p_inquiry, p_reply, left(p_new_time, 40), left(p_summary, 300), actor_name());
  perform mcp_audit_w('write:record_vendor_reply', p_shop, null, jsonb_build_object('inquiry', p_inquiry, 'reply', p_reply));
  return jsonb_build_object('saved', true);
end $$;

create or replace function public.mcp_set_shop_owner(p_shop text, p_name text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare old jsonb; nm text := coalesce(nullif(btrim(p_name), ''), actor_name());
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if not exists (select 1 from shops where id = p_shop) then raise exception '업체를 찾을 수 없어요'; end if;
  select to_jsonb(o) into old from shop_contact_owner o where shop_id = p_shop;
  insert into shop_contact_owner (shop_id, owner_user, owner_name) values (p_shop, case when p_name is null then auth.uid() end, left(nm, 60))
  on conflict (shop_id) do update set owner_user = excluded.owner_user, owner_name = excluded.owner_name, set_at = now();
  perform mcp_audit_w('write:set_shop_owner', p_shop, old, jsonb_build_object('owner', nm));
  return jsonb_build_object('shop_id', p_shop, 'owner', nm);
end $$;

create or replace function public.mcp_add_note(p_kind text, p_id uuid, p_body text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare old text; line text := E'\n[' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'MM/DD') || ' ' || coalesce(actor_name(), '') || '] ' || left(btrim(p_body), 500);
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if coalesce(btrim(p_body), '') = '' then raise exception '메모 내용이 필요해요'; end if;
  if p_kind = 'inquiry' then
    select memo into old from inquiries where id = p_id; if not found then raise exception '문의를 찾을 수 없어요'; end if;
    update inquiries set memo = left(btrim(coalesce(old, '') || line), 2000), updated_at = now() where id = p_id;
  elsif p_kind = 'customer' then
    select memo into old from customers where id = p_id; if not found then raise exception '손님을 찾을 수 없어요'; end if;
    update customers set memo = left(btrim(coalesce(old, '') || line), 2000) where id = p_id;
  else raise exception '대상을 확인해 주세요'; end if;
  perform mcp_audit_w('write:add_note', p_kind || ':' || p_id, jsonb_build_object('memo', old), jsonb_build_object('added', left(btrim(p_body), 500)));
  return jsonb_build_object('saved', true);
end $$;

create or replace function public.mcp_open_cases() returns table (kind text, id text, shop_id text, label text, state text, wish_date date, people int, owner_name text, last_reply text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select 'inquiry'::text, i.id::text, i.shop_id, left(coalesce(i.name, '이름 없음') || ' · ' || coalesce(i.wish_menu, left(i.body, 40)), 80),
           case when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' and v.reply = 'ok') then '업체 가능'
                when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'sent') then '업체 확인 중' else '문의중' end,
           i.wish_date, i.wish_people, o.owner_name,
           (select v.reply from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' order by v.at desc limit 1), i.asked_at
    from inquiries i left join shop_contact_owner o on o.shop_id = i.shop_id
    where public.is_admin() and i.asked_at > now() - interval '30 days' and i.booking_code is null and coalesce(i.result, 'only') <> 'book' and not coalesce(i.is_test, false)
    union all
    select 'booking', b.code, b.shop_id, left(coalesce(b.customer_name, '') || ' · ' || coalesce(b.menu_name, ''), 80),
           case b.status when 'requested' then '업체 확인 전' when 'shop_ok' then '업체 확인됨' else '시간 변경 안내' end,
           b.visit_date, b.people, o.owner_name, null, b.created_at
    from bookings b left join shop_contact_owner o on o.shop_id = b.shop_id
    where public.is_admin() and b.status in ('requested', 'shop_ok', 'reschedule')
  ) q order by 10 desc limit 50
$$;

-- ---------- 2단계 공통: 요약 · 실행 ----------
create or replace function public.mcp_summary(p_action text, p jsonb) returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare lines text[] := '{}'; warns text[] := '{}'; sn text; k text; oldv jsonb; newv jsonb; ok boolean;
begin
  if p_action in ('confirm_booking') then
    select coalesce(data -> 'name' ->> 'ko', id) into sn from shops where id = p ->> 'shop_id';
    sn := coalesce(sn, p ->> 'shop_name', '(업체 없음)');
    lines := array['손님: ' || coalesce(p ->> 'customer_name', '-'), '업체: ' || sn,
      '일시: ' || coalesce(p ->> 'visit_date', '-') || ' ' || coalesce(p ->> 'visit_time', ''), '인원: ' || coalesce(p ->> 'people', '1') || '명',
      '메뉴: ' || coalesce(nullif(p ->> 'menu_name', ''), '(비어 있음)'), '금액: ' || coalesce(p ->> 'list_price', '-'), '출처: ' || coalesce(p ->> 'source', 'etc')];
    select exists (select 1 from vendor_contacts where kind = 'reply' and reply = 'ok' and shop_id = p ->> 'shop_id' and inquiry_id is not distinct from nullif(p ->> 'inquiry_id', '')::uuid) into ok;
    if not ok then warns := warns || '업체 가능 답변 기록이 없어요'::text; end if;
    if coalesce(btrim(p ->> 'menu_name'), '') = '' then warns := warns || '메뉴가 비어 있어요'::text; end if;
  elsif p_action = 'hold_booking' then
    lines := array['예약 보류로 표시해요', '대상: ' || coalesce(p ->> 'booking_code', p ->> 'customer_id')];
  elsif p_action = 'reflect' then
    lines := array['고객 기록에 반영: ' || (p ->> 'status'), '문의: ' || coalesce(p ->> 'inquiry_id', '-'), '상담 기록: ' || coalesce(p ->> 'thread_id', '-')];
  elsif p_action = 'send_site_chat' then
    lines := array['받는 손님: ' || coalesce((select name from chat_notes where thread_id = (p ->> 'thread_id')::uuid), '이름 없는 손님'), '보낼 문구 전문:', p ->> 'body'];
  elsif p_action = 'update_shop' then
    select coalesce(data -> 'name' ->> 'ko', id) into sn from shops where id = p ->> 'shop_id';
    lines := array['업체: ' || coalesce(sn, '?')];
    for k in select jsonb_object_keys(p -> 'changes') loop
      select data -> k into oldv from shops where id = p ->> 'shop_id'; newv := p -> 'changes' -> k;
      lines := lines || ('[' || k || '] 이전: ' || left(coalesce(oldv::text, '(없음)'), 400) || '  →  새 값: ' || left(newv::text, 400));
    end loop;
  end if;
  return jsonb_build_object('lines', to_jsonb(lines), 'warnings', to_jsonb(warns));
end $$;

create or replace function public.mcp_dispatch(p_action text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare v jsonb; lg bigint; t uuid := nullif(p ->> 'thread_id', '')::uuid; i uuid := nullif(p ->> 'inquiry_id', '')::uuid;
        bid uuid; cid uuid; ct text; pj jsonb; k text; old jsonb := '{}'; d jsonb; n int;
begin
  if p_action = 'reflect' then
    return crm_reflect(p ->> 'status', t, null, null, i);
  elsif p_action = 'confirm_booking' then
    if t is null and i is null then raise exception '문의 또는 상담 기록이 필요해요'; end if;
    perform mcp_check_text(coalesce(p ->> 'note', ''));
    if t is not null then select contact into ct from chat_notes where thread_id = t; else select contact into ct from inquiries where id = i; end if;
    v := crm_reflect('booked', t, null, null, case when t is null then i end);
    select id into lg from customer_logs where kind = 'crm' and status = 'booked' and (case when t is not null then thread_id = t else inquiry_id = i end) order by id desc limit 1;
    if lg is null then raise exception '반영 기록을 찾지 못했어요'; end if;
    pj := (p - 'thread_id' - 'inquiry_id') || jsonb_build_object('contact', coalesce(ct, ''));
    return crm_confirm_new(lg, pj);
  elsif p_action = 'hold_booking' then
    if coalesce(p ->> 'booking_code', '') <> '' then
      select id, customer_id into bid, cid from bookings where code = p ->> 'booking_code';
      if bid is null then raise exception '예약을 찾을 수 없어요'; end if;
    else cid := nullif(p ->> 'customer_id', '')::uuid; end if;
    perform resv_hold(cid, bid);
    return jsonb_build_object('held', true);
  elsif p_action = 'send_site_chat' then
    perform mcp_check_text(p ->> 'body');
    perform chat_reply(t, p ->> 'body');
    return jsonb_build_object('sent', true);
  elsif p_action = 'update_shop' then
    if jsonb_typeof(p -> 'changes') <> 'object' or (select count(*) from jsonb_object_keys(p -> 'changes')) = 0 then raise exception '바꿀 내용이 없어요'; end if;
    select data into d from shops where id = p ->> 'shop_id' for update;
    if d is null then raise exception '업체를 찾을 수 없어요'; end if;
    for k in select jsonb_object_keys(p -> 'changes') loop
      if k not in ('desc', 'menu', 'hours', 'tags', 'notice', 'recommend') then raise exception '이 칸은 바꿀 수 없어요: %', k; end if;
      perform mcp_check_text((p -> 'changes' -> k)::text, true);
      old := old || jsonb_build_object(k, d -> k);
    end loop;
    update shops set data = data || (p -> 'changes'), updated_at = now(), updated_by = 'mcp:' || coalesce(actor_name(), '') where id = p ->> 'shop_id';
    perform mcp_audit_w('write:update_shop', p ->> 'shop_id', old, p -> 'changes');
    return jsonb_build_object('updated', true);
  end if;
  raise exception '알 수 없는 작업이에요';
end $$;

create or replace function public.mcp_hash(p jsonb) returns text language sql immutable as $$ select encode(sha256(convert_to(p::text, 'utf8')), 'hex') $$;

-- 준비: 아무것도 바꾸지 않아요 · 관리자는 확인 토큰 · 직원은 제안 상자로
create or replace function public.mcp_prepare(p_action text, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare tok text; s jsonb; h text := mcp_hash(p);
begin
  if not is_staff() then raise exception '직원만 할 수 있어요'; end if;
  perform mcp_rate('prepare');
  if p_action not in ('reflect', 'confirm_booking', 'hold_booking', 'send_site_chat', 'update_shop') then raise exception '알 수 없는 작업이에요'; end if;
  -- 검증은 준비 단계에서도 (문구 · 칸 · 규칙)
  if p_action = 'send_site_chat' then perform mcp_check_text(coalesce(p ->> 'body', '')); if coalesce(btrim(p ->> 'body'), '') = '' or length(p ->> 'body') > 2000 then raise exception '메시지를 확인해 주세요'; end if; end if;
  if p_action = 'update_shop' then
    if exists (select 1 from jsonb_object_keys(p -> 'changes') k where k not in ('desc', 'menu', 'hours', 'tags', 'notice', 'recommend')) then raise exception '바꿀 수 없는 칸이 있어요'; end if;
    perform mcp_check_text((p -> 'changes')::text, true);
  end if;
  s := mcp_summary(p_action, p);
  if is_admin() then
    tok := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
    insert into mcp_tokens (token_hash, user_id, action, input_hash, summary, expires_at)
    values (encode(sha256(convert_to(tok, 'utf8')), 'hex'), auth.uid(), p_action, h, s, now() + interval '10 minutes');
    perform mcp_audit_w('prepare:' || p_action, h, null, null);
    return jsonb_build_object('token', tok, 'expires_minutes', 10, 'summary', s);
  end if;
  insert into mcp_proposals (action, status_to, inquiry_id, thread_id, payload, summary, input_hash)
  values (p_action, case when p_action = 'reflect' then p ->> 'status' end, nullif(p ->> 'inquiry_id', '')::uuid, nullif(p ->> 'thread_id', '')::uuid, p, s, h)
  on conflict do nothing;
  perform mcp_audit_w('prepare:' || p_action, h, null, null);
  return jsonb_build_object('proposal', true, 'summary', s);
end $$;

-- 실행: 관리자만 · 토큰 1회 · 같은 입력 · 같은 계정 · 10분
create or replace function public.mcp_execute(p_action text, p jsonb, p_token text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th text := encode(sha256(convert_to(coalesce(p_token, ''), 'utf8')), 'hex'); h text := mcp_hash(p); tk mcp_tokens; v jsonb;
begin
  if not is_admin() then raise exception '관리자만 실행할 수 있어요'; end if;
  perform mcp_rate('exec');
  select * into tk from mcp_tokens where token_hash = th and user_id = auth.uid() and action = p_action and input_hash = h for update;
  if not found then raise exception '확인 토큰이 맞지 않아요. 준비 단계부터 다시 해 주세요'; end if;
  if tk.used_at is not null then return jsonb_build_object('already', true, 'result', tk.result); end if;
  if tk.expires_at < now() then raise exception '확인 토큰이 만료됐어요. 준비 단계부터 다시 해 주세요'; end if;
  update mcp_tokens set used_at = now() where token_hash = th;
  v := mcp_dispatch(p_action, p);
  update mcp_tokens set result = v - 'contact' where token_hash = th;
  perform mcp_audit_w('exec:' || p_action, h, null, jsonb_build_object('ok', true));
  return jsonb_build_object('done', true, 'result', v - 'contact');
end $$;

-- 제안 상자: 모든 종류 · 사람이 승인 (Claude 연결 토큰은 거절)
drop function if exists public.mcp_proposals_open();
create or replace function public.mcp_proposals_open()
returns table (id uuid, action text, status_to text, note text, created_at timestamptz, inquiry_id uuid, thread_id uuid, inq_body text, chat_note text, summary jsonb)
language sql stable security definer set search_path = public as $$
  select p.id, p.action, p.status_to, p.note, p.created_at, p.inquiry_id, p.thread_id, left(i.body, 200), left(n.note, 200), p.summary
  from public.mcp_proposals p
  left join public.inquiries i on i.id = p.inquiry_id
  left join public.chat_notes n on n.thread_id = p.thread_id
  where p.state = 'pending' and public.is_admin()
  order by p.created_at
$$;

create or replace function public.mcp_proposal_decide(p_id uuid, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.mcp_proposals%rowtype; v jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if nullif(auth.jwt() ->> 'client_id', '') is not null then raise exception 'human approval only'; end if;
  select * into r from public.mcp_proposals where id = p_id and state = 'pending' for update;
  if not found then raise exception 'proposal not pending'; end if;
  if p_approve then
    v := public.mcp_dispatch(r.action, case when r.action = 'reflect' then jsonb_build_object('status', r.status_to, 'inquiry_id', r.inquiry_id, 'thread_id', r.thread_id) else r.payload end);
    update public.mcp_proposals set state = 'approved', decided_by = auth.uid(), decided_at = now(), result = v - 'contact' where id = p_id;
  else
    update public.mcp_proposals set state = 'rejected', decided_by = auth.uid(), decided_at = now() where id = p_id;
  end if;
  insert into public.mcp_audit (action, target, actor_name) values (case when p_approve then 'approve' else 'reject' end, p_id::text, public.actor_name());
  return jsonb_build_object('ok', true, 'approved', p_approve);
end $$;

-- 업체 정보 수정 되돌리기 (사람만 · 감사 기록의 이전 값으로)
create or replace function public.mcp_revert_shop(p_audit bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare a mcp_audit;
begin
  if not is_admin() then raise exception 'admin only'; end if;
  if mcp_client() is not null then raise exception 'human only'; end if;
  select * into a from mcp_audit where id = p_audit and action = 'write:update_shop';
  if not found then raise exception '기록을 찾을 수 없어요'; end if;
  update shops set data = data || a.before, updated_at = now(), updated_by = 'revert:' || coalesce(actor_name(), '') where id = a.target;
  perform mcp_audit_w('write:revert_shop', a.target, a.after, a.before);
  return jsonb_build_object('reverted', true);
end $$;

-- 권한
do $$ declare f text; begin
  foreach f in array array['mcp_client()', 'mcp_audit_w(text,text,jsonb,jsonb)', 'mcp_rate(text)', 'mcp_summary(text,jsonb)', 'mcp_dispatch(text,jsonb)', 'mcp_hash(jsonb)', 'mcp_check_text(text,boolean)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['mcp_add_inquiry(jsonb)', 'mcp_log_vendor_contact(text,uuid,text,text,boolean)', 'mcp_record_vendor_reply(text,uuid,text,text,text)', 'mcp_set_shop_owner(text,text)', 'mcp_add_note(text,uuid,text)', 'mcp_open_cases()', 'mcp_prepare(text,jsonb)', 'mcp_execute(text,jsonb,text)', 'mcp_proposals_open()', 'mcp_proposal_decide(uuid,boolean)', 'mcp_revert_shop(bigint)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- 되돌리기 (새 표 · 함수만 지워요 · 이미 실행된 예약 · 메시지 · 업체 정보는 그대로)
-- drop function if exists public.mcp_revert_shop(bigint), public.mcp_execute(text,jsonb,text), public.mcp_prepare(text,jsonb), public.mcp_dispatch(text,jsonb), public.mcp_summary(text,jsonb),
--   public.mcp_open_cases(), public.mcp_add_note(text,uuid,text), public.mcp_set_shop_owner(text,text), public.mcp_record_vendor_reply(text,uuid,text,text,text),
--   public.mcp_log_vendor_contact(text,uuid,text,text,boolean), public.mcp_add_inquiry(jsonb), public.mcp_check_text(text,boolean), public.mcp_rate(text), public.mcp_audit_w(text,text,jsonb,jsonb), public.mcp_hash(jsonb), public.mcp_client();
-- drop table if exists public.mcp_tokens, public.vendor_contacts, public.shop_contact_owner;
-- (universe200 의 mcp_proposals · mcp_proposal_decide · mcp_proposals_open 은 universe200 파일 되돌리기 참고)

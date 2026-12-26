-- universe140: 방문 완료 뒤 업체 정산 금액 안내 2단계 — 손님 결제 금액 확인 · 수수료 입금 안내 · 업체 '입금했어요' · 한 번만 다시 알림
-- (universe139 다음에 실행 · 두 번 실행해도 같아요 · 연락처 · 키 · 계좌 번호가 이 파일에 없어요)
-- 1) 손님 확인: 업체가 금액을 입력하면 이상 신호가 있는 건은 항상, 없는 건은 일부(settings.settle_cfg.cust_sample_pct %)를 무작위로 손님에게 물어요.
--    손님은 예약확인증에서 [맞아요] 또는 [금액이 달라요 + 실제 금액]을 눌러요 (안 눌러도 정산을 막지 않고 참고 자료로만 써요). 업체에는 손님 답을 보여 주지 않아요.
--    손님 답이 업체 입력과 다르면 'cust_diff' 이상 신호가 붙어 관리자 확인 대상이 돼요.
-- 2) 수수료 입금: 관리자가 금액을 확정(또는 업체 직접 입력이 자동 확정)되면 수수료 입금 안내가 업체에 가요 (Zalo 연결 업체는 자동 · 아닌 업체는 관리자가 문구 복사).
--    업체는 같은 링크에서 수수료 · 입금 계좌를 보고 [입금했어요]를 눌러요 → 관리자가 입금을 확인하면(건별 정산 '입금 확인') 끝나요.
--    입금 안내 뒤 7일이 지나도 입금 확인이 없으면 한 번만 다시 알려요 (pg_cron 작업 ud-settle-pay · 1시간마다).
-- ⚠ 실행 뒤 supabase/functions/zalo-notify 를 다시 Deploy 해 주세요 (Verify JWT 끔)
-- 백업: 바꾸는 표 · 함수가 universe139 의 것이라 데이터 백업은 필요 없어요 (칸만 더해요) · 되돌리기는 파일 끝

insert into public.settings (key, value) values ('backup_u140', jsonb_build_object('at', now(), 'note', 'universe140 실행 전 · 칸 추가 + 함수 · 되돌리기는 파일 끝')) on conflict (key) do nothing;
update public.settings set value = value || '{"cust_sample_pct": 10}'::jsonb where key = 'settle_cfg' and not (value ? 'cust_sample_pct');

-- 1) 칸
alter table public.booking_settle_req
  add column if not exists cust_state text check (cust_state in ('pending', 'ok', 'diff')),
  add column if not exists cust_amount bigint,
  add column if not exists cust_sampled boolean,
  add column if not exists cust_asked_at timestamptz,
  add column if not exists cust_answered_at timestamptz,
  add column if not exists pay_state text not null default 'none' check (pay_state in ('none', 'asked', 'shop_paid', 'received')),
  add column if not exists pay_asked_at timestamptz,
  add column if not exists shop_paid_at timestamptz,
  add column if not exists shop_paid_note text,
  add column if not exists pay_confirmed_at timestamptz,
  add column if not exists pay_reminded_at timestamptz;

-- 2) 손님에게 물을지 정해요 (업체가 금액을 낸 직후 · 한 요청에 한 번만)
create or replace function public.settle_cust_maybe(p_req uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; pct int; ask boolean; smp boolean := false;
begin
  select * into r from booking_settle_req where id = p_req for update;
  if r.id is null or r.cust_state is not null or r.state not in ('agreed', 'amended') then return; end if;
  select * into b from bookings where id = r.booking_id;
  if b.id is null or b.customer_token is null then return; end if;
  pct := coalesce((select nullif(value ->> 'cust_sample_pct', '')::int from settings where key = 'settle_cfg'), 10);
  if cardinality(r.flags) > 0 then ask := true;
  else smp := true; ask := random() * 100 < pct; end if;
  if not ask then update booking_settle_req set cust_sampled = false where id = r.id; return; end if;
  update booking_settle_req set cust_state = 'pending', cust_asked_at = now(), cust_sampled = smp where id = r.id;
  perform public.settle_hist_add(r.id, 'system', 'cust_asked', null, r.shop_amount, jsonb_build_object('sample', smp));
end $$;
revoke all on function public.settle_cust_maybe(uuid) from public, anon, authenticated;

-- 업체가 금액을 고치면 손님 답은 다시 받아요
create or replace function public.settle_apply(p_req uuid, p_amt bigint, p_reason text, p_note text, p_actor text, p_auto boolean) returns text
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; fl text[]; st text;
begin
  select * into r from booking_settle_req where id = p_req for update;
  if r.id is null or r.state in ('confirmed', 'void') then return null; end if;
  fl := public.settle_flags(r.expected_amount, r.expected_src, p_amt);
  if exists (select 1 from booking_events where booking_id = r.booking_id and action = 'customer_not_visited') then fl := fl || 'cust_not_visited'::text; end if;
  st := case when 'cust_not_visited' = any (fl) then 'disputed'
             when r.expected_amount is not null and p_amt = r.expected_amount then 'agreed' else 'amended' end;
  if p_auto and cardinality(fl) = 0 then
    update booking_settle_req set shop_amount = p_amt, shop_reason = p_reason, shop_note = p_note, flags = fl, state = 'confirmed', answered_at = now(),
           final_amount = p_amt, confirmed_at = now(), confirmed_by = p_actor where id = r.id;
    perform public.settle_hist_add(r.id, p_actor, 'shop_amount', r.shop_amount, p_amt, jsonb_build_object('auto_confirmed', true));
    perform public.settle_pay_start(r.id);
    return 'confirmed';
  end if;
  if r.cust_state in ('ok', 'diff') and p_amt is distinct from r.shop_amount then
    update booking_settle_req set cust_state = null, cust_amount = null, cust_answered_at = null where id = r.id;   -- 금액이 바뀌었으니 손님에게 다시 물어요
  end if;
  update booking_settle_req set shop_amount = p_amt, shop_reason = p_reason, shop_note = p_note, flags = fl, state = st, answered_at = now() where id = r.id;
  perform public.settle_hist_add(r.id, p_actor, 'shop_amount', r.shop_amount, p_amt, jsonb_build_object('state', st, 'flags', to_jsonb(fl), 'reason', p_reason));
  if st in ('agreed', 'amended') then
    if exists (select 1 from booking_settle_req where id = r.id and cust_state = 'pending') then
      null;   -- 이미 묻는 중이면 금액만 따라가요
    else
      perform public.settle_cust_maybe(r.id);
    end if;
  end if;
  return st;
end $$;
revoke all on function public.settle_apply(uuid, bigint, text, text, text, boolean) from public, anon, authenticated;

-- 3) 손님: 묻는 중인 건 보기 · 답하기 (예약확인증 열쇠로 · 수수료 · 예상 금액 · 업체 연락처는 안 줘요)
create or replace function public.settle_cust_get(t text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; r booking_settle_req;
begin
  if t is null or length(t) < 20 then return jsonb_build_object('ask', false); end if;
  select * into b from bookings where customer_token = t;
  if b.id is null then return jsonb_build_object('ask', false); end if;
  select * into r from booking_settle_req where booking_id = b.id;
  if r.id is null or r.cust_state is distinct from 'pending' or r.state not in ('agreed', 'amended', 'disputed') or r.shop_amount is null then return jsonb_build_object('ask', false); end if;
  return jsonb_build_object('ask', true, 'amount', r.shop_amount);
end $$;
revoke all on function public.settle_cust_get(text) from public;
grant execute on function public.settle_cust_get(text) to anon, authenticated;

create or replace function public.settle_cust_answer(t text, p_same boolean, p_amount bigint default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; r booking_settle_req; sname text;
begin
  if t is null or length(t) < 20 then return jsonb_build_object('ok', false); end if;
  select * into b from bookings where customer_token = t;
  if b.id is null then return jsonb_build_object('ok', false); end if;
  select * into r from booking_settle_req where booking_id = b.id for update;
  if r.id is null or r.cust_state is distinct from 'pending' or r.shop_amount is null then return jsonb_build_object('ok', false); end if;
  if coalesce(p_same, false) or p_amount = r.shop_amount then
    update booking_settle_req set cust_state = 'ok', cust_amount = r.shop_amount, cust_answered_at = now() where id = r.id;
    perform public.settle_hist_add(r.id, '손님', 'cust_ok', r.shop_amount, r.shop_amount, '{}'::jsonb);
    return jsonb_build_object('ok', true);
  end if;
  if p_amount is null or p_amount < 0 or p_amount > 500000000 then return jsonb_build_object('ok', false, 'err', 'amount'); end if;
  update booking_settle_req set cust_state = 'diff', cust_amount = p_amount, cust_answered_at = now(),
         flags = case when 'cust_diff' = any (flags) then flags else flags || 'cust_diff'::text end where id = r.id;
  perform public.settle_hist_add(r.id, '손님', 'cust_diff', r.shop_amount, p_amount, '{}'::jsonb);
  select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
  begin perform public.zalo_alert('⚠️ 손님이 정산 금액이 다르다고 답했어요 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — 관리자 → 정산 → 업체 금액 확인'); exception when others then null; end;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.settle_cust_answer(text, boolean, bigint) from public;
grant execute on function public.settle_cust_answer(text, boolean, bigint) to anon, authenticated;

-- 4) 수수료 입금 안내 시작 (금액이 확정되면 불려요 · 수수료가 0 이면 안내하지 않아요)
create or replace function public.settle_pay_start(p_req uuid) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; fn jsonb; zon boolean; sname text;
begin
  select * into r from booking_settle_req where id = p_req for update;
  if r.id is null or r.state <> 'confirmed' or r.pay_state <> 'none' then return; end if;
  select * into b from bookings where id = r.booking_id;
  if b.id is null or coalesce(b.commission, 0) <= 0 then return; end if;
  update booking_settle_req set pay_state = 'asked', pay_asked_at = now(), pay_reminded_at = null, shop_paid_at = null where id = r.id;
  perform public.settle_hist_add(r.id, 'system', 'pay_asked', null, b.commission, '{}'::jsonb);
  begin
    zon := public.zalo_enabled() and exists (select 1 from shop_zalo where shop_id = b.shop_id and notify_on and active);
    select value into fn from settings where key = 'zalo_fn';
    if zon and fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> '' then
      perform net.http_post(url := fn ->> 'url', body := jsonb_build_object('event_id', 1, 'booking_id', b.id, 'event_type', 'settle_pay'),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
    else
      select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = b.shop_id;
      perform public.zalo_alert('💳 수수료 입금 안내 필요 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — Zalo 가 없어요. 관리자 → 정산 → 수수료 입금 대기에서 안내 문구를 복사해 직접 보내 주세요.');
    end if;
  exception when others then null;
  end;
end $$;
revoke all on function public.settle_pay_start(uuid) from public, anon, authenticated;

-- 관리자 확정 (universe139 것 + 입금 안내 시작)
create or replace function public.settle_confirm(p_req uuid, p_amount bigint default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; amt bigint; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into r from booking_settle_req where id = p_req for update;
  if r.id is null then raise exception '요청을 찾을 수 없어요'; end if;
  if r.state in ('confirmed', 'void') then raise exception '이미 닫힌 요청이에요'; end if;
  amt := coalesce(p_amount, r.shop_amount, r.expected_amount);
  if amt is null or amt < 0 or amt > 500000000 then raise exception '확정할 금액을 입력해 주세요'; end if;
  select * into b from bookings where id = r.booking_id for update;
  if b.settlement_id is not null or b.status in ('settled', 'cancelled', 'noshow', 'rejected') then raise exception '이 예약은 금액을 확정할 수 없는 상태예요'; end if;
  who := actor_name();
  update booking_settle_req set state = 'confirmed', final_amount = amt, confirmed_at = now(), confirmed_by = who, admin_note = left(nullif(btrim(coalesce(p_note, '')), ''), 300) where id = r.id;
  perform public.settle_hist_add(r.id, who, 'confirmed', r.shop_amount, amt, jsonb_build_object('flags', to_jsonb(r.flags)));
  perform set_config('app.actor', who, true);
  update bookings set paid_amount = amt, status = 'visited' where id = b.id;
  perform public.settle_pay_start(r.id);
  return jsonb_build_object('ok', true, 'amount', amt);
end $$;
revoke all on function public.settle_confirm(uuid, bigint, text) from public, anon;
grant execute on function public.settle_confirm(uuid, bigint, text) to authenticated;

-- 5) 열쇠: 입금 안내용은 확정된 요청도 허용 · 안내 링크 다시 만들기도 입금 대기 건은 허용
drop function if exists public.settle_mint_token(uuid);
create or replace function public.settle_mint_token(p_booking uuid, p_pay boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; tk text; b bookings;
begin
  select * into r from booking_settle_req where booking_id = p_booking for update;
  if r.id is null or r.state = 'void' or (r.state = 'confirmed' and not (p_pay and r.pay_state in ('asked', 'shop_paid'))) then return jsonb_build_object('skip', 'closed'); end if;
  select * into b from bookings where id = p_booking;
  tk := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update booking_settle_req set token_hash = public.contract_sha(tk), token_exp = now() + interval '45 days' where id = r.id;
  return jsonb_build_object('token', tk, 'expected', r.expected_amount, 'expected_src', r.expected_src, 'paid', r.final_amount, 'commission', b.commission);
end $$;
revoke all on function public.settle_mint_token(uuid, boolean) from public, anon, authenticated;
grant execute on function public.settle_mint_token(uuid, boolean) to service_role;

create or replace function public.settle_link(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; tk text; exp bigint; esrc text; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking;
  if b.id is null or b.shop_id is null then raise exception '업체가 정해진 예약만 안내할 수 있어요'; end if;
  who := actor_name();
  select * into r from booking_settle_req where booking_id = b.id for update;
  if r.id is null then
    if b.settlement_id is not null then raise exception '이미 정산서에 들어간 예약이에요'; end if;
    if nullif(b.paid_amount, 0) is not null then exp := b.paid_amount; esrc := 'admin';
    elsif b.list_price is not null and b.list_price > 0 then exp := b.list_price; esrc := case when public.settle_fixed_shop(b.shop_id) then 'menu' else 'ref' end; end if;
    insert into booking_settle_req (booking_id, shop_id, source, expected_amount, expected_src, notify_state) values (b.id, b.shop_id, 'admin', exp, esrc, 'manual') returning * into r;
    perform public.settle_hist_add(r.id, who, 'created', null, exp, jsonb_build_object('source', 'admin', 'manual', true));
  end if;
  if r.state = 'void' or (r.state = 'confirmed' and r.pay_state not in ('asked', 'shop_paid')) then raise exception '이미 닫힌 요청이에요'; end if;
  tk := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update booking_settle_req set token_hash = public.contract_sha(tk), token_exp = now() + interval '45 days', notify_state = 'manual', notified_at = now() where id = r.id;
  perform public.settle_hist_add(r.id, who, 'link_made', null, null, '{}'::jsonb);
  return jsonb_build_object('token', tk, 'req', r.id);
end $$;
revoke all on function public.settle_link(uuid) from public, anon;
grant execute on function public.settle_link(uuid) to authenticated;

-- zalo-notify: 입금 안내를 보낸 결과 기록
create or replace function public.settle_pay_notify_done(p_booking uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; sname text;
begin
  select * into r from booking_settle_req where booking_id = p_booking;
  if r.id is null then return; end if;
  perform public.settle_hist_add(r.id, 'system', case when p_ok then 'pay_notified' else 'pay_notify_failed' end, null, null, '{}'::jsonb);
  if not p_ok then
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
    perform public.zalo_alert('💳 수수료 입금 안내 Zalo 가 가지 않았어요 · ' || coalesce(sname, '') || ' — 관리자 → 정산 → 수수료 입금 대기에서 안내 문구를 복사해 직접 보내 주세요.');
  end if;
end $$;
revoke all on function public.settle_pay_notify_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.settle_pay_notify_done(uuid, boolean) to service_role;

-- 6) 업체 화면: 확정된 건이면 수수료 · 입금 계좌 · [입금했어요] (수수료율 · 계약 조건은 안 보여요)
create or replace function public.settle_view(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); r booking_settle_req; b bookings; s shops; nm text; co jsonb; ct jsonb; pay jsonb := null;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  select * into r from booking_settle_req where token_hash = contract_sha(k);
  if r.id is null or r.state = 'void' or (r.token_exp is not null and r.token_exp < now()) then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  select * into b from bookings where id = r.booking_id;
  select * into s from shops where id = r.shop_id;
  nm := btrim(coalesce(b.customer_name, ''));
  if r.state = 'confirmed' and r.pay_state in ('asked', 'shop_paid', 'received') then
    select value -> 'company' into co from settings where key = 'contract_tpl';
    select contract into ct from shop_private where shop_id = r.shop_id;
    pay := jsonb_build_object('state', r.pay_state, 'commission', b.commission, 'paid_at', r.shop_paid_at,
      'bank', case when r.pay_state = 'received' then null else jsonb_build_object(
        'name', coalesce(nullif(ct ->> 'bankName', ''), co ->> 'bankName'), 'branch', coalesce(nullif(ct ->> 'bankBranch', ''), co ->> 'bankBranch'),
        'holder', coalesce(nullif(ct ->> 'bankHolder', ''), co ->> 'bankHolder'), 'no', coalesce(nullif(ct ->> 'bankNo', ''), co ->> 'bankNo'),
        'cur', coalesce(nullif(ct ->> 'bankCur', ''), co ->> 'bankCur')) end);
  end if;
  return jsonb_build_object('ok', true,
    'code', b.code, 'shop_name', coalesce(s.data -> 'name', to_jsonb(b.shop_name)),
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'people', b.people,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'items', b.items,
    'menu', (select m from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'guest', case when nm = '' then null else left(nm, 1) || '**' end,
    'state', r.state, 'editable', r.state not in ('confirmed'),
    'expected_amount', r.expected_amount, 'expected_src', r.expected_src,
    'shop_amount', r.shop_amount, 'shop_reason', r.shop_reason, 'final_amount', r.final_amount, 'pay', pay);
end $$;
revoke all on function public.settle_view(text) from public;
grant execute on function public.settle_view(text) to anon, authenticated;

-- 업체: 입금했어요 (관리자가 입금 확인을 하기 전까지 · 두 번 눌러도 같아요)
create or replace function public.settle_paid_report(p_key text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); r booking_settle_req; b bookings; sname text;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  select * into r from booking_settle_req where token_hash = contract_sha(k) for update;
  if r.id is null or r.state = 'void' or (r.token_exp is not null and r.token_exp < now()) then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if r.state <> 'confirmed' or r.pay_state not in ('asked', 'shop_paid') then return jsonb_build_object('ok', false, 'err', 'closed'); end if;
  if r.pay_state = 'shop_paid' then return jsonb_build_object('ok', true, 'state', 'shop_paid'); end if;
  update booking_settle_req set pay_state = 'shop_paid', shop_paid_at = now(), shop_paid_note = left(nullif(btrim(coalesce(p_note, '')), ''), 200) where id = r.id;
  perform public.settle_hist_add(r.id, '업체(링크)', 'shop_paid', null, null, '{}'::jsonb);
  select * into b from bookings where id = r.booking_id;
  select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
  begin perform public.zalo_alert('💳 업체가 수수료를 입금했다고 알렸어요 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — 입금을 확인하고 관리자 → 정산 → 수수료 입금 대기에서 [입금 확인]을 눌러 주세요.'); exception when others then null; end;
  return jsonb_build_object('ok', true, 'state', 'shop_paid');
end $$;
revoke all on function public.settle_paid_report(text, text) from public;
grant execute on function public.settle_paid_report(text, text) to anon, authenticated;

-- 7) 입금 확인(건별 정산 · 정산서 지급 확인 어느 쪽이든 예약이 '정산 완료'가 되면) → 요청도 '입금 확인'
create or replace function public.settle_paid_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'settled' and old.status is distinct from 'settled' then
    update booking_settle_req set pay_state = 'received', pay_confirmed_at = now() where booking_id = new.id and pay_state in ('none', 'asked', 'shop_paid');
    perform public.settle_hist_add(q.id, coalesce(nullif(current_setting('app.actor', true), ''), 'system'), 'pay_received', null, new.commission, '{}'::jsonb) from booking_settle_req q where q.booking_id = new.id;
  end if;
  return new;
end $$;
revoke all on function public.settle_paid_sync() from public, anon, authenticated;
drop trigger if exists settle_paid_sync on public.bookings;
create trigger settle_paid_sync after update on public.bookings for each row execute function public.settle_paid_sync();

-- 8) 입금 안내 7일 뒤에도 입금 확인이 없으면 한 번만 다시 알려요
create or replace function public.settle_pay_tick() returns int
language plpgsql security definer set search_path = public as $$
declare r record; fn jsonb; zon boolean; n int := 0; sname text;
begin
  select value into fn from settings where key = 'zalo_fn';
  for r in select q.*, b.code, b.shop_id as bshop from booking_settle_req q join bookings b on b.id = q.booking_id
            where q.pay_state = 'asked' and q.pay_reminded_at is null and q.pay_asked_at < now() - interval '7 days' and b.status = 'visited' limit 50 loop
    update booking_settle_req set pay_reminded_at = now() where id = r.id;
    perform public.settle_hist_add(r.id, 'system', 'pay_reminded', null, null, '{}'::jsonb);
    n := n + 1;
    begin
      zon := public.zalo_enabled() and exists (select 1 from shop_zalo where shop_id = r.bshop and notify_on and active);
      if zon and fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> '' then
        perform net.http_post(url := fn ->> 'url', body := jsonb_build_object('event_id', 2, 'booking_id', r.booking_id, 'event_type', 'settle_pay'),
          headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
      else
        select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.bshop;
        perform public.zalo_alert('⏰ 수수료 입금 안내 후 7일이 지났어요 · ' || coalesce(r.code, '') || ' · ' || coalesce(sname, '') || ' — 직접 한 번 더 안내해 주세요.');
      end if;
    exception when others then null;
    end;
  end loop;
  return n;
end $$;
revoke all on function public.settle_pay_tick() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-settle-pay'); exception when others then null; end;
    perform cron.schedule('ud-settle-pay', '17 * * * *', 'select public.settle_pay_tick()');
    raise notice '✅ 1시간마다 도는 작업(ud-settle-pay)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요 (다시 알림만 멈춰 있어요)';
  end if;
exception when others then
  raise notice '작업 등록은 건너뛰었어요 (%)', sqlerrm;
end $$;

-- 9) Zalo 한도 · 연속 실패 계산에 'settle_pay' 도 포함
create or replace function public.zalo_month_count(slot int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from zalo_notify_logs
   where ok and bot_slot = slot
     and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'reply', 'settle', 'settle_pay')
     and created_at >= date_trunc('month', now() at time zone 'Asia/Ho_Chi_Minh') at time zone 'Asia/Ho_Chi_Minh'
$$;
revoke all on function public.zalo_month_count(int) from public, anon, authenticated;

create or replace function public.zalo_finish_send(p_log bigint, p_ok boolean, p_err text default null)
returns void
language plpgsql security definer set search_path = public as $$
declare l zalo_notify_logs; z shop_zalo; sname text;
begin
  select * into l from zalo_notify_logs where id = p_log;
  if l.id is null then return; end if;
  update zalo_notify_logs set ok = coalesce(p_ok, false), error_msg = case when p_ok then null else left(coalesce(p_err, 'error'), 200) end where id = p_log;
  if l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'settle', 'settle_pay') or l.shop_id is null then return; end if;
  if p_ok then
    update shop_zalo set fail_count = 0 where shop_id = l.shop_id and bot_slot = l.bot_slot and fail_count > 0;
  else
    update shop_zalo set fail_count = fail_count + 1, last_error_at = now()
     where shop_id = l.shop_id and bot_slot = l.bot_slot and active;
    for z in select * from shop_zalo where shop_id = l.shop_id and bot_slot = l.bot_slot and active and fail_count >= 3 loop
      update shop_zalo set active = false where id = z.id;
      select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = l.shop_id;
      perform public.zalo_alert('⚠️ ' || coalesce(sname, l.shop_id) || ' Zalo 알림이 3번 연속 실패해서 껐어요. 관리자 → 업체 → Zalo 알림에서 다시 연결해 주세요.');
    end loop;
  end if;
end $$;
revoke all on function public.zalo_finish_send(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.zalo_finish_send(bigint, boolean, text) to service_role;

notify pgrst, 'reload schema';

-- 실행 결과: cols = 11 이면 성공이에요
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'booking_settle_req'
          and column_name in ('cust_state', 'cust_amount', 'cust_sampled', 'cust_asked_at', 'cust_answered_at', 'pay_state', 'pay_asked_at', 'shop_paid_at', 'shop_paid_note', 'pay_confirmed_at', 'pay_reminded_at')) as cols;

-- 되돌리기 (필요할 때만):
--   select cron.unschedule('ud-settle-pay');
--   drop trigger if exists settle_paid_sync on public.bookings;
--   drop function if exists public.settle_paid_sync(), public.settle_pay_tick(), public.settle_pay_start(uuid), public.settle_pay_notify_done(uuid, boolean),
--     public.settle_paid_report(text, text), public.settle_cust_get(text), public.settle_cust_answer(text, boolean, bigint), public.settle_cust_maybe(uuid), public.settle_mint_token(uuid, boolean);
--   alter table public.booking_settle_req drop column if exists cust_state, drop column if exists cust_amount, drop column if exists cust_sampled, drop column if exists cust_asked_at,
--     drop column if exists cust_answered_at, drop column if exists pay_state, drop column if exists pay_asked_at, drop column if exists shop_paid_at, drop column if exists shop_paid_note,
--     drop column if exists pay_confirmed_at, drop column if exists pay_reminded_at;
--   settle_apply · settle_confirm · settle_link · settle_view 는 universe139.sql 의 정의를, settle_mint_token(uuid) 도 universe139.sql 의 정의를,
--   zalo_month_count · zalo_finish_send 는 universe139.sql 의 정의를 다시 실행해요.

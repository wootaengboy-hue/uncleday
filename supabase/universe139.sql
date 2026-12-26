-- universe139: 방문 완료 뒤 업체 정산 금액 안내 (1단계 · 알림 + 링크 + 금액 입력)
-- 흐름: 관리자 '방문 완료' 또는 손님 '다녀왔어요' 중 먼저 온 신호로 예약마다 정산 요청 1건을 만들고,
--       Zalo 연결 업체에는 Zalo 로 · 아닌 업체는 관리자가 문구를 복사해 직접 보내요 (자동 발송은 Zalo 만).
--       업체는 로그인 없이 일회용 링크(settle.html#열쇠)에서 [맞아요] [금액이 달라요] [방문 안 했어요] 중 하나를 눌러요.
--       업체가 입력한 금액은 '입력됨' 상태이고, 관리자가 확인해야 정산에 들어가요 (업체가 partner.html 로 직접 입력한 건은 이상 신호가 없으면 자동 확정).
-- 안전: 열쇠 원문은 저장하지 않아요(해시만) · 업체 화면에는 손님 연락처 · 메모 · 채팅이 없어요 · 이 파일에 연락처 · 키 · 웹후크가 없어요.
-- 순서: universe138 다음 · 두 번 실행해도 같아요 · 백업은 아래 settings.backup_u139 (바꾸는 함수 정의는 파일 끝 되돌리기 참고)
-- ⚠ 이 파일을 실행한 뒤 supabase/functions/zalo-notify 도 다시 Deploy 해 주세요 (Verify JWT 는 그대로 끔)

-- 0) 백업: 이 파일이 바꾸는 표 · 함수가 새로 만드는 것뿐이라 데이터 백업은 필요 없어요 (설정 한 줄만 기록)
insert into public.settings (key, value) values ('backup_u139', jsonb_build_object('at', now(), 'note', 'universe139 실행 전 · 새 표 2개 + 함수 · 되돌리기는 파일 끝'))
on conflict (key) do nothing;

-- 1) 설정: 금액 차이 허용 % · '고정 가격' 분야(메뉴 가격이 정해진 분야는 가격표보다 낮게 입력하면 확인 대상)
insert into public.settings (key, value) values
  ('settle_cfg', '{"tolerance_pct": 30, "fixed_cats": ["spa", "massage", "body", "nail", "hair"]}'::jsonb)
on conflict (key) do nothing;

-- 2) 표
create table if not exists public.booking_settle_req (
  id              uuid primary key default gen_random_uuid(),
  booking_id      uuid not null unique references public.bookings(id) on delete cascade,
  shop_id         text,
  state           text not null default 'requested'
                  check (state in ('requested', 'agreed', 'amended', 'no_visit', 'disputed', 'confirmed', 'void')),
  source          text not null default 'admin' check (source in ('admin', 'customer', 'shop')),
  expected_amount bigint,
  expected_src    text check (expected_src in ('menu', 'admin', 'ref')),   -- menu 고정 가격표 · admin 관리자가 업체와 확인한 금액 · ref 참고용 가격표
  shop_amount     bigint,
  shop_reason     text,
  shop_note       text,
  flags           text[] not null default '{}',
  token_hash      text,
  token_exp       timestamptz,
  notify_state    text not null default 'pending' check (notify_state in ('pending', 'sent', 'no_zalo', 'failed', 'manual')),
  notified_at     timestamptz,
  requested_at    timestamptz not null default now(),
  answered_at     timestamptz,
  confirmed_at    timestamptz,
  confirmed_by    text,
  final_amount    bigint,
  admin_note      text
);
create index if not exists booking_settle_req_state on public.booking_settle_req (state, requested_at);
create index if not exists booking_settle_req_shop on public.booking_settle_req (shop_id);
create index if not exists booking_settle_req_tok on public.booking_settle_req (token_hash) where token_hash is not null;

create table if not exists public.booking_settle_hist (
  id         bigserial primary key,
  req_id     uuid not null references public.booking_settle_req(id) on delete cascade,
  at         timestamptz not null default now(),
  actor      text not null default 'system',
  action     text not null,
  old_amount bigint,
  new_amount bigint,
  detail     jsonb not null default '{}'::jsonb
);
create index if not exists booking_settle_hist_req on public.booking_settle_hist (req_id, at);

alter table public.booking_settle_req  enable row level security;
alter table public.booking_settle_hist enable row level security;
revoke all on public.booking_settle_req, public.booking_settle_hist from anon, authenticated;
revoke all on sequence public.booking_settle_hist_id_seq from anon, authenticated;
grant select on public.booking_settle_req, public.booking_settle_hist to authenticated;
drop policy if exists settle_admin_read on public.booking_settle_req;
create policy settle_admin_read on public.booking_settle_req for select to authenticated using (public.is_admin());
drop policy if exists settle_admin_read on public.booking_settle_hist;
create policy settle_admin_read on public.booking_settle_hist for select to authenticated using (public.is_admin());

-- 3) 도우미
create or replace function public.settle_tol() returns int
language sql stable security definer set search_path = public as $$
  select coalesce((select nullif(value ->> 'tolerance_pct', '')::int from settings where key = 'settle_cfg'), 30)
$$;
revoke all on function public.settle_tol() from public, anon, authenticated;

-- 가격이 정해진 분야인지 (메뉴판 가격 = 정해진 금액)
create or replace function public.settle_fixed_shop(sid text) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select (select value -> 'fixed_cats' from settings where key = 'settle_cfg') ? (s.data ->> 'cat') from shops s where s.id = sid), false)
$$;
revoke all on function public.settle_fixed_shop(text) from public, anon, authenticated;

-- 이상 신호: zero 0원 · far 예상과 차이가 허용 % 초과 · lower_fixed 고정 가격 메뉴를 가격표보다 낮게
create or replace function public.settle_flags(p_exp bigint, p_src text, p_amt bigint) returns text[]
language plpgsql stable security definer set search_path = public as $$
declare f text[] := '{}'; tol int := public.settle_tol();
begin
  if p_amt is null then return f; end if;
  if p_amt = 0 then f := f || 'zero'::text; end if;
  if p_exp is not null and p_exp > 0 then
    if abs(p_amt - p_exp) * 100 > p_exp * tol then f := f || 'far'::text; end if;
    if p_src = 'menu' and p_amt < p_exp then f := f || 'lower_fixed'::text; end if;
  end if;
  return f;
end $$;
revoke all on function public.settle_flags(bigint, text, bigint) from public, anon, authenticated;

create or replace function public.settle_hist_add(p_req uuid, p_actor text, p_action text, p_old bigint, p_new bigint, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = public as $$
  insert into booking_settle_hist (req_id, actor, action, old_amount, new_amount, detail) values (p_req, coalesce(p_actor, 'system'), p_action, p_old, p_new, coalesce(p_detail, '{}'::jsonb))
$$;
revoke all on function public.settle_hist_add(uuid, text, text, bigint, bigint, jsonb) from public, anon, authenticated;

-- 업체가 낸 금액을 요청에 적고 상태를 정해요 (링크 · partner.html 이 같이 써요)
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
    return 'confirmed';
  end if;
  update booking_settle_req set shop_amount = p_amt, shop_reason = p_reason, shop_note = p_note, flags = fl, state = st, answered_at = now() where id = r.id;
  perform public.settle_hist_add(r.id, p_actor, 'shop_amount', r.shop_amount, p_amt, jsonb_build_object('state', st, 'flags', to_jsonb(fl), 'reason', p_reason));
  return st;
end $$;
revoke all on function public.settle_apply(uuid, bigint, text, text, text, boolean) from public, anon, authenticated;

-- 4) 신호를 받아 요청을 만들고 · Zalo 로 알려요 (실패해도 예약 저장은 절대 막지 않아요)
create or replace function public.settle_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare b bookings; src text; exp bigint; esrc text; rid uuid; r booking_settle_req; fn jsonb; zon boolean; sname text;
begin
  begin
    if new.action = 'status' and (new.detail -> 'status' ->> 1) = 'visited' then
      src := case when new.actor = '업체' then 'shop' else 'admin' end;
    elsif new.action = 'customer_visited' then
      src := 'customer';
    elsif new.action = 'customer_not_visited' then
      update booking_settle_req set flags = flags || 'cust_not_visited'::text,
             state = case when state in ('agreed', 'amended') then 'disputed' else state end
       where booking_id = new.booking_id and state not in ('confirmed', 'void') and not ('cust_not_visited' = any (flags));
      return new;
    else
      return new;
    end if;
    select * into b from bookings where id = new.booking_id;
    if b.id is null or b.shop_id is null or b.settlement_id is not null then return new; end if;
    if public.booking_is_test(b.id) then return new; end if;
    if b.customer_id is not null and exists (select 1 from customers c where c.id = b.customer_id and c.is_test) then return new; end if;

    select * into r from booking_settle_req where booking_id = b.id;
    if r.id is not null then
      -- 이미 요청이 있어요: 다른 신호가 늦게 와도 새로 만들거나 다시 알리지 않고, 값만 보충해요
      if r.state = 'requested' and src = 'admin' and nullif(b.paid_amount, 0) is not null and r.expected_src is distinct from 'admin' then
        update booking_settle_req set expected_amount = b.paid_amount, expected_src = 'admin' where id = r.id;
        perform public.settle_hist_add(r.id, new.actor, 'expected', r.expected_amount, b.paid_amount, jsonb_build_object('src', 'admin'));
      elsif r.state in ('requested', 'agreed', 'amended', 'no_visit', 'disputed') and src = 'shop' and b.paid_amount is not null then
        perform public.settle_apply(r.id, b.paid_amount, null, null, '업체 직접 입력', true);
      end if;
      return new;
    end if;

    if src = 'admin' and nullif(b.paid_amount, 0) is not null then exp := b.paid_amount; esrc := 'admin';
    elsif b.list_price is not null and b.list_price > 0 then exp := b.list_price; esrc := case when public.settle_fixed_shop(b.shop_id) then 'menu' else 'ref' end;
    end if;
    insert into booking_settle_req (booking_id, shop_id, source, expected_amount, expected_src, notify_state)
      values (b.id, b.shop_id, src, exp, esrc, case when src = 'shop' then 'manual' else 'pending' end)
      on conflict (booking_id) do nothing returning id into rid;
    if rid is null then return new; end if;
    perform public.settle_hist_add(rid, new.actor, 'created', null, exp, jsonb_build_object('source', src, 'expected_src', esrc));

    if src = 'shop' then
      -- partner.html 에서 업체가 직접 입력: 알릴 필요 없이 금액을 바로 적고, 이상 신호가 없으면 자동 확정
      perform public.settle_apply(rid, b.paid_amount, null, null, '업체 직접 입력', true);
      return new;
    end if;

    zon := public.zalo_enabled() and exists (select 1 from shop_zalo where shop_id = b.shop_id and notify_on and active);
    select value into fn from settings where key = 'zalo_fn';
    if zon and fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> '' then
      perform net.http_post(url := fn ->> 'url',
        body := jsonb_build_object('event_id', new.id, 'booking_id', b.id, 'event_type', 'settle'),
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
    else
      update booking_settle_req set notify_state = 'no_zalo' where id = rid;
      select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = b.shop_id;
      perform public.zalo_alert('💰 정산 금액 확인 요청 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — Zalo 가 연결돼 있지 않아요. 관리자 → 정산 → 업체 금액 확인에서 안내 문구를 복사해 직접 보내 주세요.');
    end if;
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.settle_ev() from public, anon, authenticated;
drop trigger if exists settle_ev on public.booking_events;
create trigger settle_ev after insert on public.booking_events for each row execute function public.settle_ev();

-- 5) Zalo 함수: 한도 · 연속 실패 계산에 'settle' 도 포함
create or replace function public.zalo_month_count(slot int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from zalo_notify_logs
   where ok and bot_slot = slot
     and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'reply', 'settle')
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
  if l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'settle') or l.shop_id is null then return; end if;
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

-- 6) zalo-notify 가 부르는 함수 (service_role 만): 열쇠를 새로 만들고(원문은 이때 한 번만 돌려줘요) · 보낸 결과를 적어요
create or replace function public.settle_mint_token(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; tk text;
begin
  select * into r from booking_settle_req where booking_id = p_booking for update;
  if r.id is null or r.state in ('confirmed', 'void') then return jsonb_build_object('skip', 'closed'); end if;
  tk := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update booking_settle_req set token_hash = public.contract_sha(tk), token_exp = now() + interval '45 days' where id = r.id;
  return jsonb_build_object('token', tk, 'expected', r.expected_amount, 'expected_src', r.expected_src);
end $$;
revoke all on function public.settle_mint_token(uuid) from public, anon, authenticated;
grant execute on function public.settle_mint_token(uuid) to service_role;

create or replace function public.settle_notify_done(p_booking uuid, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; sname text;
begin
  select * into r from booking_settle_req where booking_id = p_booking;
  if r.id is null then return; end if;
  update booking_settle_req set notify_state = case when p_ok then 'sent' else 'failed' end, notified_at = case when p_ok then now() else notified_at end where id = r.id;
  perform public.settle_hist_add(r.id, 'system', case when p_ok then 'notified' else 'notify_failed' end, null, null, '{}'::jsonb);
  if not p_ok then
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
    perform public.zalo_alert('💰 정산 금액 안내 Zalo 가 가지 않았어요 · ' || coalesce(sname, '') || ' — 관리자 → 정산 → 업체 금액 확인에서 안내 문구를 복사해 직접 보내 주세요.');
  end if;
end $$;
revoke all on function public.settle_notify_done(uuid, boolean) from public, anon, authenticated;
grant execute on function public.settle_notify_done(uuid, boolean) to service_role;

-- 7) 업체: 열쇠로 한 건 열기 (틀림 · 만료 · 이미 닫힘 · 잠김 모두 같은 답 ok=false · 예외 대신 값으로 돌려줘요)
create or replace function public.settle_view(p_key text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); r booking_settle_req; b bookings; s shops; nm text;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  select * into r from booking_settle_req where token_hash = contract_sha(k);
  if r.id is null or r.state = 'void' or (r.token_exp is not null and r.token_exp < now()) then perform contract_fail(ip); return jsonb_build_object('ok', false); end if;
  select * into b from bookings where id = r.booking_id;
  select * into s from shops where id = r.shop_id;
  nm := btrim(coalesce(b.customer_name, ''));
  return jsonb_build_object('ok', true,
    'code', b.code, 'shop_name', coalesce(s.data -> 'name', to_jsonb(b.shop_name)),
    'visit_date', b.visit_date, 'visit_time', b.visit_time, 'people', b.people,
    'menu_name', b.menu_name, 'menu_min', b.menu_min, 'items', b.items,
    'menu', (select m from jsonb_array_elements(s.data -> 'menu') m where m -> 'name' ->> 'ko' = b.menu_name limit 1),
    'guest', case when nm = '' then null else left(nm, 1) || '**' end,
    'state', r.state, 'editable', r.state not in ('confirmed'),
    'expected_amount', r.expected_amount, 'expected_src', r.expected_src,
    'shop_amount', r.shop_amount, 'shop_reason', r.shop_reason, 'final_amount', r.final_amount);
end $$;
revoke all on function public.settle_view(text) from public;
grant execute on function public.settle_view(text) to anon, authenticated;

-- 업체: 금액 보내기 ([맞아요] 는 예상 금액 그대로 · [금액이 달라요] 는 실제 금액 + 이유) · 관리자 확인 전까지는 고칠 수 있고 고친 기록이 남아요
create or replace function public.settle_submit(p_key text, p_amount bigint, p_reason text default null, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); r booking_settle_req; st text; why text := nullif(btrim(coalesce(p_reason, '')), ''); sname text; b bookings;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  select * into r from booking_settle_req where token_hash = contract_sha(k) for update;
  if r.id is null or r.state = 'void' or (r.token_exp is not null and r.token_exp < now()) then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if r.state = 'confirmed' then return jsonb_build_object('ok', false, 'err', 'closed'); end if;
  if p_amount is null or p_amount < 0 or p_amount > 500000000 then return jsonb_build_object('ok', false, 'err', 'amount'); end if;
  if why is not null and why not in ('discount', 'menu_changed', 'extra', 'other') then why := 'other'; end if;
  if r.expected_amount is not null and p_amount < r.expected_amount and why is null then return jsonb_build_object('ok', false, 'err', 'reason'); end if;
  st := public.settle_apply(r.id, p_amount, why, left(nullif(btrim(coalesce(p_note, '')), ''), 200), '업체(링크)', false);
  if st is null then return jsonb_build_object('ok', false, 'err', 'closed'); end if;
  select * into r from booking_settle_req where id = r.id;
  if cardinality(r.flags) > 0 or st = 'disputed' then
    select * into b from bookings where id = r.booking_id;
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
    begin perform public.zalo_alert('⚠️ 정산 금액 확인 필요 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — 관리자 → 정산 → 업체 금액 확인'); exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true, 'state', st, 'amount', p_amount);
end $$;
revoke all on function public.settle_submit(text, bigint, text, text) from public;
grant execute on function public.settle_submit(text, bigint, text, text) to anon, authenticated;

-- 업체: 방문 안 했어요 → 정산 요청을 만들지 않고 '관리자 확인 대기' (손님이 다녀왔다고 했으면 의견 충돌 표시)
create or replace function public.settle_no_visit(p_key text, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare ip text := contract_ip(contract_hdr()); k text := lower(btrim(coalesce(p_key, ''))); r booking_settle_req; fl text[]; sname text; b bookings;
begin
  if contract_locked(ip) then return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if k !~ '^[0-9a-f]{64}$' then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  select * into r from booking_settle_req where token_hash = contract_sha(k) for update;
  if r.id is null or r.state = 'void' or (r.token_exp is not null and r.token_exp < now()) then perform contract_fail(ip); return jsonb_build_object('ok', false, 'err', 'invalid'); end if;
  if r.state = 'confirmed' then return jsonb_build_object('ok', false, 'err', 'closed'); end if;
  fl := array['shop_no_visit'];
  if exists (select 1 from booking_events where booking_id = r.booking_id and action = 'customer_visited') then fl := fl || 'cust_visited'::text; end if;
  update booking_settle_req set state = case when 'cust_visited' = any (fl) then 'disputed' else 'no_visit' end, flags = fl, shop_amount = null,
         shop_note = left(nullif(btrim(coalesce(p_note, '')), ''), 200), answered_at = now() where id = r.id;
  perform public.settle_hist_add(r.id, '업체(링크)', 'no_visit', r.shop_amount, null, jsonb_build_object('flags', to_jsonb(fl)));
  select * into b from bookings where id = r.booking_id;
  select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
  begin perform public.zalo_alert('⚠️ 업체가 "방문 안 했어요"라고 답했어요 · ' || coalesce(b.code, '') || ' · ' || coalesce(sname, '') || ' — 관리자 → 정산 → 업체 금액 확인'); exception when others then null; end;
  return jsonb_build_object('ok', true, 'state', case when 'cust_visited' = any (fl) then 'disputed' else 'no_visit' end);
end $$;
revoke all on function public.settle_no_visit(text, text) from public;
grant execute on function public.settle_no_visit(text, text) to anon, authenticated;

-- 8) 관리자
-- 금액을 확정해요 → 예약의 결제 금액 · 방문 완료로 반영 (정산서에 들어갈 수 있어요)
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
  return jsonb_build_object('ok', true, 'amount', amt);
end $$;
revoke all on function public.settle_confirm(uuid, bigint, text) from public, anon;
grant execute on function public.settle_confirm(uuid, bigint, text) to authenticated;

-- 요청을 접어요 (방문하지 않은 건 등 · 예약 상태는 건드리지 않아요 · 상태는 예약관리에서 따로 바꿔요)
create or replace function public.settle_void(p_req uuid, p_note text default null) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into r from booking_settle_req where id = p_req for update;
  if r.id is null or r.state in ('confirmed', 'void') then raise exception '이미 닫힌 요청이에요'; end if;
  who := actor_name();
  update booking_settle_req set state = 'void', token_hash = null, admin_note = left(nullif(btrim(coalesce(p_note, '')), ''), 300) where id = r.id;
  perform public.settle_hist_add(r.id, who, 'void', r.shop_amount, null, '{}'::jsonb);
end $$;
revoke all on function public.settle_void(uuid, text) from public, anon;
grant execute on function public.settle_void(uuid, text) to authenticated;

-- 안내 링크를 새로 만들어요 (Zalo 가 없는 업체 · 다시 보내기). 이전 링크는 바로 못 써요. 요청이 없으면 만들어요(방문 완료 · 손님 확인 건)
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
  if r.state in ('confirmed', 'void') then raise exception '이미 닫힌 요청이에요'; end if;
  tk := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  update booking_settle_req set token_hash = public.contract_sha(tk), token_exp = now() + interval '45 days', notify_state = 'manual', notified_at = now() where id = r.id;
  perform public.settle_hist_add(r.id, who, 'link_made', null, null, '{}'::jsonb);
  return jsonb_build_object('token', tk, 'req', r.id);
end $$;
revoke all on function public.settle_link(uuid) from public, anon;
grant execute on function public.settle_link(uuid) to authenticated;

-- 9) 정산: 금액 확인 요청이 있는 예약은 '확정'(또는 관리자가 접은 것)만 정산에 넣어요 (요청이 없는 예전 예약은 그대로)
--    정산서(create_settlement) 외에 건별 정산(settle_one) 등 어떤 길로도 못 들어가게 예약 표에 안전장치를 걸어요
create or replace function public.create_settlement(p_shop text, p_month text, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; n int; tp bigint; tc bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select count(*), coalesce(sum(paid_amount), 0), coalesce(sum(commission), 0) into n, tp, tc
  from bookings k where shop_id = p_shop and status = 'visited' and settlement_id is null
    and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  if n = 0 then raise exception '정산할 방문 완료 예약이 없어요 (업체 금액 확인이 끝나지 않은 예약은 빠져요)'; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, memo, created_by)
  values (p_shop, (select data -> 'name' ->> 'ko' from shops where id = p_shop), p_month, n, tp, tc, p_memo, actor_name())
  returning id into sid;
  update bookings k set settlement_id = sid
  where shop_id = p_shop and status = 'visited' and settlement_id is null and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id)
    and not exists (select 1 from booking_settle_req q where q.booking_id = k.id and q.state not in ('confirmed', 'void'));
  return sid;
end $$;

create or replace function public.settle_guard() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if (new.settlement_id is not null and new.settlement_id is distinct from old.settlement_id)
     or (new.status = 'settled' and old.status is distinct from 'settled') then
    if exists (select 1 from booking_settle_req q where q.booking_id = new.id and q.state not in ('confirmed', 'void')) then
      raise exception '업체 금액 확인이 끝나지 않은 예약이에요 (관리자 → 정산 → 업체 금액 확인)';
    end if;
  end if;
  return new;
end $$;
revoke all on function public.settle_guard() from public, anon, authenticated;
drop trigger if exists settle_guard on public.bookings;
create trigger settle_guard before update on public.bookings for each row execute function public.settle_guard();

notify pgrst, 'reload schema';

-- 실행 결과: tables = 2 · fns = 상수(8 이상) 이면 성공이에요
select (select count(*) from information_schema.tables where table_schema = 'public' and table_name in ('booking_settle_req', 'booking_settle_hist')) as tables,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname like 'settle\_%') as fns;

-- 되돌리기 (필요할 때만):
--   drop trigger if exists settle_ev on public.booking_events; drop trigger if exists settle_guard on public.bookings; drop function if exists public.settle_guard();
--   drop function if exists public.settle_ev(), public.settle_view(text), public.settle_submit(text, bigint, text, text), public.settle_no_visit(text, text),
--     public.settle_confirm(uuid, bigint, text), public.settle_void(uuid, text), public.settle_link(uuid), public.settle_mint_token(uuid),
--     public.settle_notify_done(uuid, boolean), public.settle_apply(uuid, bigint, text, text, text, boolean), public.settle_flags(bigint, text, bigint),
--     public.settle_hist_add(uuid, text, text, bigint, bigint, jsonb), public.settle_fixed_shop(text), public.settle_tol();
--   drop table if exists public.booking_settle_hist, public.booking_settle_req;
--   delete from public.settings where key = 'settle_cfg';
--   create_settlement 는 universe112.sql 의 3) 정의를 다시 실행하고, zalo_month_count · zalo_finish_send 는 universe132.sql 의 정의를 다시 실행해요.

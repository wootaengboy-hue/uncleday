-- universe160: 미입점 업체 간편 정산 (12/30 대표님 요청)
-- · 미입점 = 계약서 서명이 없는 업체 (전자서명 완료 · 그룹 계약 적용 · '서명 받음으로 표시' 중 하나라도 있으면 입점) · 업체 ID 가 없는 예약도 미입점
--   업체별 예외: 업체 편집 → 계약 정보 '정산 방식' (자동 / 간편 고정 / 일반 고정) → shop_private.contract.settleMode ('light' | 'full')
-- · 미입점 예약은 방문 완료돼도 금액 요청(booking_settle_req)을 안 만들고, 자동 재알림 · 금액 미입력 · 직접 연락 필요 · 업체 금액 확인에 안 나와요
-- · 관리자가 '실제 결제 금액'만 입력해 확정: settle_light_confirm (한 건) · settle_light_confirm_many (여러 건) · 입금 확인까지 같이 할 수도 있어요 (p_paid)
--   → bookings.paid_amount · commission_rate 에 쓰고 상태는 방문 완료 그대로 (수수료 = 결제 금액 × 수수료율 자동 계산 · 대시보드 · 정산서 · 건별 입금 확인이 그대로 이어져요)
--   → 이력은 booking_events 'light_confirm' (누가 · 금액 · 수수료율 · 예상 금액)
-- · 수수료율 기본값: settings.default_commission_rate (처음 10) · 순서: 이 예약에 이미 있는 수수료율 → 업체별 수수료율 → 기본값
-- · 이미 열려 있는 미입점 금액 요청은 settle_light_adopt_open() 으로 접어서 간편 목록으로 옮겨요 (화면의 버튼 · 예약 상태는 안 바뀌어요)
-- · 연락처 없음 · 두 번 실행해도 같아요 · 백업: 아래 0)이 booking_settle_req 전체를 backup_u160_settle_req 로 한 번 복사해요

-- 0) 백업 (처음 한 번만 · 관리자도 못 읽게 잠금)
create table if not exists public.backup_u160_settle_req as select * from public.booking_settle_req;
alter table public.backup_u160_settle_req enable row level security;
revoke all on public.backup_u160_settle_req from anon, authenticated;

-- 1) 기본 수수료율 (한 곳)
insert into public.settings (key, value) values ('default_commission_rate', '10'::jsonb) on conflict (key) do nothing;

-- 2) 미입점 판정
create or replace function public.settle_is_light(p_shop text) returns boolean
language plpgsql stable security definer set search_path = public as $$
declare mode text; signed boolean;
begin
  if p_shop is null then return true; end if;
  select nullif(contract ->> 'settleMode', '') into mode from shop_private where shop_id = p_shop;
  if mode = 'light' then return true; end if;
  if mode = 'full' then return false; end if;
  signed := exists (select 1 from contracts c where c.signed_at is not null and not coalesce(c.is_test, false)
                      and (c.shop_id = p_shop or exists (select 1 from contract_shops cs where cs.contract_id = c.id and cs.shop_id = p_shop)))
            or coalesce((select nullif(contract ->> 'signedAt', '') from shop_private where shop_id = p_shop), '') <> '';
  return not signed;
end $$;
revoke all on function public.settle_is_light(text) from public, anon;
grant execute on function public.settle_is_light(text) to authenticated;

-- 3) 수수료율: 예약에 이미 있으면 그것 → 업체별 → 기본값
create or replace function public.settle_light_rate(p_shop text, p_cur numeric) returns numeric
language sql stable security definer set search_path = public as $$
  select coalesce(nullif(p_cur, 0), (select nullif(commission_rate, 0) from shop_private where shop_id = p_shop),
                  (select (value #>> '{}')::numeric from settings where key = 'default_commission_rate'), 0) $$;
revoke all on function public.settle_light_rate(text, numeric) from public, anon, authenticated;

-- 4) 요청을 만드는 신호 처리: 미입점이면 요청을 안 만들어요 (universe139 의 함수에 한 줄만 더함)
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
    if public.settle_is_light(b.shop_id) then return new; end if;   -- 미입점(계약 없음)은 금액 요청 · 재알림 없이 간편 정산 (universe160)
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

-- 5) 자동 재알림: 미입점은 제외 (universe158 의 함수에 한 줄만 더함)
create or replace function public.settle_remind_tick(p_now timestamptz default now()) returns int
language plpgsql security definer set search_path = public as $$
declare r record; fn jsonb; zon boolean; n int := 0; sname text; hr int; base timestamptz; due timestamptz;
        cnt int; lastat timestamptz; finalat timestamptz; st int;
begin
  if not public.zalo_enabled() then return 0; end if;          -- 전체 기능이 꺼져 있으면 아무것도 안 해요
  hr := extract(hour from p_now at time zone 'Asia/Ho_Chi_Minh')::int;
  if hr >= 21 or hr < 8 then return 0; end if;                  -- 조용한 시간 (베트남 21:00 ~ 08:00) · 다음 허용 시각의 첫 실행에서 처리
  select value into fn from settings where key = 'zalo_fn';
  for r in
    select q.*, b.code as bcode, b.shop_id as bshop
      from booking_settle_req q join bookings b on b.id = q.booking_id
     where q.state = 'requested' and q.shop_amount is null
       and b.status = 'visited' and b.settlement_id is null and b.shop_id is not null
       and not public.booking_is_test(b.id)
       and not public.settle_is_light(b.shop_id)                    -- 미입점(계약 없음)은 자동 재알림 대상이 아니에요 (universe160)
       and not (b.customer_id is not null and exists (select 1 from customers c where c.id = b.customer_id and c.is_test))
     order by q.requested_at limit 50
  loop
    begin
      base := coalesce(r.notified_at, r.requested_at);
      cnt := coalesce(r.sr_count, 0); lastat := r.sr_last_at; finalat := r.sr_final_at;
      if r.sr_base is distinct from base then                   -- 일정 기준이 새로 잡혔거나 바뀌었어요 (다시 확인 요청 · 새 안내 링크)
        update booking_settle_req set sr_base = base, sr_count = 0, sr_last_at = null, sr_manual = false, sr_final_at = null where id = r.id;
        cnt := 0; lastat := null; finalat := null;
      end if;
      if cnt < 2 then
        due := base + case cnt when 0 then interval '1 day' else interval '3 days' end;
        if cnt = 1 and lastat is not null then due := greatest(due, lastat + interval '1 day'); end if;
        if p_now >= due and greatest(r.sr_now_at, r.sr_link_at) is not null and p_now < greatest(r.sr_now_at, r.sr_link_at) + interval '24 hours' then
          null;                                                 -- 관리자가 [Zalo로 지금 보내기]로 보내거나 문구 · 링크를 만들어 직접 알린 뒤 24시간은 자동 재알림을 쉬어요 (횟수 · 기준 시각은 그대로 · 지나면 이어서 가요)
        elsif p_now >= due then
          st := cnt + 1;
          zon := exists (select 1 from shop_zalo where shop_id = r.bshop and notify_on and active)
                 and fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> '';
          if zon then
            update booking_settle_req set sr_count = st, sr_last_at = p_now where id = r.id;
            perform net.http_post(url := fn ->> 'url',
              body := jsonb_build_object('event_id', st, 'booking_id', r.booking_id, 'event_type', 'settle_remind', 'stage', st),
              headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
          else
            update booking_settle_req set sr_count = 2, sr_last_at = p_now, sr_manual = true, sr_final_at = p_now where id = r.id;
            perform public.settle_hist_add(r.id, 'system', 'remind_manual', null, null, '{}'::jsonb);
            select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.bshop;
            perform public.zalo_alert('💰 정산 금액 미입력 · ' || coalesce(r.bcode, '') || ' · ' || coalesce(sname, '') || ' — Zalo 가 연결돼 있지 않아 업체에 보내지 못했어요. 관리자 → 정산 → 금액 미입력에서 문구를 복사해 직접 알려 주세요.');
          end if;
          n := n + 1;
        end if;
      elsif finalat is null and lastat is not null and p_now >= lastat + interval '24 hours' then
        update booking_settle_req set sr_final_at = p_now, sr_manual = true where id = r.id;
        perform public.settle_hist_add(r.id, 'system', 'remind_final', null, null, '{}'::jsonb);
        select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.bshop;
        perform public.zalo_alert('💰 정산 금액 미입력 · ' || coalesce(r.bcode, '') || ' · ' || coalesce(sname, '') || ' — 재알림을 2번 보냈지만 아직 입력이 없어요. 업체에 직접 연락해 주세요 (관리자 → 정산 → 금액 미입력).');
        n := n + 1;
      end if;
    exception when others then null;   -- 한 건이 잘못돼도 나머지는 계속
    end;
  end loop;
  return n;
end $$;
revoke all on function public.settle_remind_tick(timestamptz) from public, anon, authenticated;

-- 6) 간편 확정 (한 건) · 입금 확인까지 같이(p_paid) 할 수 있어요
create or replace function public.settle_light_confirm(p_booking uuid, p_amount bigint, p_rate numeric default null, p_paid boolean default false, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b bookings; rate numeric; who text; sid uuid;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from bookings where id = p_booking for update;
  if b.id is null then return jsonb_build_object('ok', false, 'reason', 'no_booking'); end if;
  if b.status <> 'visited' or b.settlement_id is not null then return jsonb_build_object('ok', false, 'reason', 'closed'); end if;
  if public.booking_is_test(b.id) or (b.customer_id is not null and exists (select 1 from customers c where c.id = b.customer_id and c.is_test)) then
    return jsonb_build_object('ok', false, 'reason', 'test');
  end if;
  if exists (select 1 from booking_settle_req q where q.booking_id = b.id and q.state not in ('confirmed', 'void')) then
    return jsonb_build_object('ok', false, 'reason', 'has_req');     -- 금액 요청이 열려 있으면 업체 금액 확인에서 처리해요
  end if;
  if p_amount is null or p_amount < 0 or p_amount > 500000000 then return jsonb_build_object('ok', false, 'reason', 'bad_amount'); end if;
  rate := coalesce(p_rate, public.settle_light_rate(b.shop_id, b.commission_rate));
  if rate < 0 or rate > 100 then return jsonb_build_object('ok', false, 'reason', 'bad_rate'); end if;
  if coalesce(p_paid, false) and (p_amount <= 0 or rate <= 0) then return jsonb_build_object('ok', false, 'reason', 'no_commission'); end if;
  who := actor_name();
  perform set_config('app.actor', who, true);
  update bookings set paid_amount = p_amount, commission_rate = rate where id = b.id;
  insert into booking_events (booking_id, actor, action, detail)
    values (b.id, who, 'light_confirm', jsonb_build_object('amount', p_amount, 'rate', rate, 'expected', b.list_price, 'note', left(coalesce(p_note, ''), 200), 'paid', coalesce(p_paid, false)));
  if coalesce(p_paid, false) then sid := public.settle_one(b.id, p_note); end if;
  return jsonb_build_object('ok', true, 'amount', p_amount, 'rate', rate, 'commission', round(p_amount * rate / 100), 'paid', sid is not null);
end $$;
revoke all on function public.settle_light_confirm(uuid, bigint, numeric, boolean, text) from public, anon;
grant execute on function public.settle_light_confirm(uuid, bigint, numeric, boolean, text) to authenticated;

-- 7) 여러 건 한 번에 (한 번에 50건까지 · 건마다 따로 성공 · 실패해도 나머지는 계속)
create or replace function public.settle_light_confirm_many(p_items jsonb, p_paid boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare it jsonb; res jsonb := '[]'::jsonb; r jsonb; n int := 0;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    n := n + 1; exit when n > 50;
    begin
      r := public.settle_light_confirm((it ->> 'b')::uuid, nullif(it ->> 'amount', '')::bigint, nullif(it ->> 'rate', '')::numeric, p_paid, null);
    exception when others then
      r := jsonb_build_object('ok', false, 'reason', 'error', 'msg', left(sqlerrm, 120));
    end;
    res := res || jsonb_build_array(r || jsonb_build_object('b', it ->> 'b'));
  end loop;
  return res;
end $$;
revoke all on function public.settle_light_confirm_many(jsonb, boolean) from public, anon;
grant execute on function public.settle_light_confirm_many(jsonb, boolean) to authenticated;

-- 8) 이미 열려 있는 미입점 금액 요청 접기 (업체가 아직 금액을 안 넣은 요청만 · 예약 상태는 그대로 · 이력에 남겨요)
create or replace function public.settle_light_adopt_open() returns int
language plpgsql security definer set search_path = public as $$
declare r record; n int := 0; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  who := actor_name();
  for r in select id from booking_settle_req where state = 'requested' and shop_amount is null and public.settle_is_light(shop_id) for update loop
    update booking_settle_req set state = 'void', token_hash = null, token_exp = null where id = r.id;
    perform public.settle_hist_add(r.id, who, 'void', null, null, jsonb_build_object('why', '간편 정산으로 옮김'));
    n := n + 1;
  end loop;
  return n;
end $$;
revoke all on function public.settle_light_adopt_open() from public, anon;
grant execute on function public.settle_light_adopt_open() to authenticated;

notify pgrst, 'reload schema';

-- 실행 결과: fns = 5 이면 성공이에요 (settle_is_light · settle_light_rate · settle_light_confirm · settle_light_confirm_many · settle_light_adopt_open)
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('settle_is_light', 'settle_light_rate', 'settle_light_confirm', 'settle_light_confirm_many', 'settle_light_adopt_open')) as fns;

-- 되돌리기 (필요할 때만):
--   drop function if exists public.settle_light_adopt_open(), public.settle_light_confirm_many(jsonb, boolean), public.settle_light_confirm(uuid, bigint, numeric, boolean, text), public.settle_light_rate(text, numeric), public.settle_is_light(text);
--   settle_ev 는 universe139.sql 의 함수를, settle_remind_tick 은 universe158.sql 의 함수를 다시 실행하면 예전 그대로예요 (settle_is_light 를 지우기 전에 먼저!)
--   delete from public.settings where key = 'default_commission_rate';
--   접은 요청을 되살리려면 backup_u160_settle_req 의 state 로 되돌려요

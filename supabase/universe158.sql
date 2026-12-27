-- universe158: 직접 알리기(문구 · 링크 만들기)가 재알림 일정을 새로 시작하지 않게 (12/30 대표님 요청)
-- 원인: settle_link 가 notified_at = now() 로 바꿔서 → 0일째가 되고 → 다음 정각 23분 작업이 재알림 횟수를 0 으로 되돌려 → '금액 미입력' 구역에서 사라졌어요.
-- 고침: ① settle_link 는 notified_at 을 안 바꾸고, 새 칸 sr_link_at(마지막으로 직접 안내 문구를 만든 시각) · sr_link_by(누가)만 적어요.
--       ② settle_remind_tick 은 sr_now_at(Zalo 로 직접 보냄) 또는 sr_link_at(직접 안내) 뒤 24시간은 자동 재알림을 건너뛰어요 (지나면 원래 일정으로 이어가요).
--       ③ 화면의 'N일째'는 요청이 만들어진 날(방문 완료)부터 세요 (admin-sreq.js).
-- · 연락처 없음 · 두 번 실행해도 같아요 · 백업할 표 변경 없음(새 칸 + 함수 두 개 · 되돌리기는 파일 끝)

alter table public.booking_settle_req add column if not exists sr_link_at timestamptz;   -- 마지막으로 직접 안내 문구 · 링크를 만든 시각
alter table public.booking_settle_req add column if not exists sr_link_by text;          -- 만든 관리자 이름 (관리자 화면에만 보여요)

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
  update booking_settle_req set token_hash = public.contract_sha(tk), token_exp = now() + interval '45 days', notify_state = 'manual', sr_link_at = now(), sr_link_by = who where id = r.id;   -- notified_at 은 안 바꿔요 (재알림 일정 · 횟수 · 'N일째'가 그대로)
  perform public.settle_hist_add(r.id, who, 'link_made', null, null, '{}'::jsonb);
  return jsonb_build_object('token', tk, 'req', r.id);
end $$;
revoke all on function public.settle_link(uuid) from public, anon;
grant execute on function public.settle_link(uuid) to authenticated;

-- 자동 재알림 (universe157 의 함수에서 건너뛰는 조건만 넓혔어요)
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

notify pgrst, 'reload schema';

-- 실행 결과: cols = 2, fns = 2 이면 성공이에요
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'booking_settle_req' and column_name in ('sr_link_at', 'sr_link_by')) as cols,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('settle_link', 'settle_remind_tick')) as fns;

-- 되돌리기 (필요할 때만):
--   settle_link 는 universe140.sql 의 함수를, settle_remind_tick 은 universe157.sql 의 함수를 다시 실행하면 예전 그대로예요
--   alter table public.booking_settle_req drop column if exists sr_link_at, drop column if exists sr_link_by;

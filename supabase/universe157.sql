-- universe157: 정산 금액 미입력 [Zalo로 지금 보내기] (관리자가 버튼으로 업체 Zalo 에 재알림을 바로 보내요)
-- · 새 관리자 전용 함수 settle_remind_now(예약): 대상 확인 → 이력 한 줄('remind_zalo_now') → zalo-notify 에 settle_remind 로 요청
--   (zalo-notify 는 다시 배포하지 않아도 돼요: 기존 settle_remind 문구 · 새 열쇠 · 결과 기록을 그대로 써요)
-- · 대상: 요청 state='requested' · 업체 금액 없음 · 예약 '방문 완료' · 정산서에 안 들어감 · 업체 있음 · 🧪 테스트 예약 · 테스트 손님은 거절
--   업체 Zalo 연결(active) + 알림 켜짐(notify_on) + Zalo 전체 켜짐이 아니면 거절해요 (화면은 그때 복사 방식 + 이유 한 줄)
-- · 중복 방지: 수동은 밀리초 번호(event_id)라 자동 1 · 2 단계와 안 부딪히고, 같은 예약에 60초 안에 다시 누르면 거절해요
-- · 자동 재알림 일정(sr_count · sr_base · sr_last_at · notified_at)은 바꾸지 않아요. 새 칸 sr_now_at(마지막 직접 보냄) · sr_now_n(직접 보낸 횟수)만 적어요
-- · settle_remind_tick 은 sr_now_at 뒤 24시간 동안 자동 재알림을 건너뛰어요(그 시간이 지나면 원래 일정으로 이어서 가요)
-- · 연락처 없음 · 두 번 실행해도 같아요 · 백업할 표 변경 없음(새 칸만 더해요 · 되돌리기는 파일 끝)

alter table public.booking_settle_req add column if not exists sr_now_at timestamptz;                      -- 마지막으로 관리자가 Zalo 로 직접 보낸 시각
alter table public.booking_settle_req add column if not exists sr_now_n  smallint not null default 0;      -- 직접 보낸 횟수

create or replace function public.settle_remind_now(p_booking uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; fn jsonb; ev bigint; who text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into r from booking_settle_req where booking_id = p_booking for update;
  if r.id is null then return jsonb_build_object('ok', false, 'reason', 'no_req'); end if;
  select * into b from bookings where id = p_booking;
  if r.state <> 'requested' or r.shop_amount is not null or b.status is distinct from 'visited' or b.settlement_id is not null or b.shop_id is null then
    return jsonb_build_object('ok', false, 'reason', 'closed');
  end if;
  if public.booking_is_test(b.id) or (b.customer_id is not null and exists (select 1 from customers c where c.id = b.customer_id and c.is_test)) then
    return jsonb_build_object('ok', false, 'reason', 'test');
  end if;
  if not public.zalo_enabled() then return jsonb_build_object('ok', false, 'reason', 'disabled'); end if;
  if not exists (select 1 from shop_zalo where shop_id = b.shop_id and active) then return jsonb_build_object('ok', false, 'reason', 'no_zalo'); end if;
  if not exists (select 1 from shop_zalo where shop_id = b.shop_id and active and notify_on) then return jsonb_build_object('ok', false, 'reason', 'notify_off'); end if;
  select value into fn from settings where key = 'zalo_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then return jsonb_build_object('ok', false, 'reason', 'no_fn'); end if;
  if r.sr_now_at is not null and r.sr_now_at > now() - interval '60 seconds' then return jsonb_build_object('ok', false, 'reason', 'recent'); end if;
  who := actor_name();
  ev := (extract(epoch from clock_timestamp()) * 1000)::bigint;      -- 매번 다른 번호 (자동 1 · 2 단계와 겹치지 않아요)
  update booking_settle_req set sr_now_at = now(), sr_now_n = coalesce(sr_now_n, 0) + 1 where id = r.id;
  perform public.settle_hist_add(r.id, who, 'remind_zalo_now', null, null, jsonb_build_object('n', coalesce(r.sr_now_n, 0) + 1));
  perform net.http_post(url := fn ->> 'url',
    body := jsonb_build_object('event_id', ev, 'booking_id', r.booking_id, 'event_type', 'settle_remind', 'stage', 1),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.settle_remind_now(uuid) from public, anon;
grant execute on function public.settle_remind_now(uuid) to authenticated;

-- 자동 재알림: 직접 보낸 뒤 24시간은 건너뛰어요 (universe155 의 함수에 한 줄만 더함)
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
        if p_now >= due and r.sr_now_at is not null and p_now < r.sr_now_at + interval '24 hours' then
          null;                                                 -- 관리자가 [Zalo로 지금 보내기]로 보낸 뒤 24시간은 자동 재알림을 쉬어요 (횟수 · 기준 시각은 그대로 · 지나면 이어서 가요)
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
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'booking_settle_req' and column_name in ('sr_now_at', 'sr_now_n')) as cols,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('settle_remind_now', 'settle_remind_tick')) as fns;

-- 되돌리기 (필요할 때만):
--   drop function if exists public.settle_remind_now(uuid);
--   alter table public.booking_settle_req drop column if exists sr_now_at, drop column if exists sr_now_n;
--   settle_remind_tick 은 universe155.sql 의 4) 함수를 다시 실행하면 예전 그대로예요

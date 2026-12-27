-- universe155: 정산 금액 입력 재알림 (업체가 '손님이 낸 금액'을 아직 입력하지 않은 예약)
-- · 대상: booking_settle_req.state = 'requested' 이고 shop_amount 가 비어 있고, 예약 상태가 '방문 완료'(visited)이며 정산서에 안 들어간 예약
--         (🧪 테스트 예약 · 테스트 손님 제외 · 업체가 정해진 예약만)
-- · 일정: 첫 알림(notified_at · 없으면 요청 시각) 기준 1일 뒤 · 3일 뒤, 최대 2번 (두 번째는 첫 번째 재알림 1일 뒤보다 빨리 가지 않아요)
-- · 2번을 보낸 뒤 24시간이 지나도 입력이 없으면 업체에는 더 안 보내고 슬랙(정산 채널)으로만 알려요 (sr_final_at · sr_manual)
-- · 베트남 시간 21:00 ~ 08:00 에는 보내지 않고 다음 08시 이후 첫 실행(1시간마다)으로 미뤄요
-- · Zalo 가 없거나 연결이 꺼진 업체: 업체에는 못 보내고 슬랙 한 번 + 관리자 화면에 '직접 연락 필요'(sr_manual)
-- · Zalo 전체 기능이 꺼져 있으면 아무것도 안 해요 (일정은 그대로 흘러가고, 켜면 이어서 · 두 번이 한꺼번에 가지 않아요)
-- · 멈추는 조건: 금액 입력(agreed/amended) · 방문 안 함(no_visit) · 취소(예약 상태) · 정산 완료(confirmed · settlement_id) · 접음(void)
-- · 중복 방지: zalo_notify_logs.dedupe_key = 예약:settle_remind:단계(1|2):연결 (같은 예약 · 같은 단계는 한 번만)
-- · 한도 · 연속 실패 꺼짐은 기존 규칙 그대로 (zalo_month_count · zalo_finish_send 에 'settle_remind' 만 더해요)
-- · 연락처 없음 · 손님 정보 없음 (글에는 예약번호 · 방문일 · 메뉴 · 인원 · settle 링크만)
-- · 순서: ① 이 SQL 실행 ② zalo-notify 새 코드 Deploy (Verify JWT 끔 그대로) ③ 사이트 올리기
--   (② 전에 실행돼도 안전해요: 함수가 새 종류를 모르면 'type' 으로 건너뛰어요 — 다만 그동안 단계가 소모되니 ①과 ②를 이어서 해 주세요)
-- · 두 번 실행해도 같아요 · 연락처가 없는 SQL 이라 저장소에 올려요
-- 백업: 아래 0)이 booking_settle_req 전체를 backup_u155_settle_req 로 한 번 복사해요 (표 · 함수 되돌리기는 파일 끝)

-- 0) 백업 (처음 한 번만 · 관리자도 못 읽게 잠금 · Supabase 대시보드에서만 봐요)
create table if not exists public.backup_u155_settle_req as select * from public.booking_settle_req;
alter table public.backup_u155_settle_req enable row level security;
revoke all on public.backup_u155_settle_req from anon, authenticated;

-- 1) 재알림 기록 칸
alter table public.booking_settle_req add column if not exists sr_base     timestamptz;                     -- 일정 기준 시각 (바뀌면 횟수를 0으로 되돌려요: 다시 확인 요청 · 안내 링크 새로 만들기)
alter table public.booking_settle_req add column if not exists sr_count    smallint not null default 0;     -- 업체에 보낸 재알림 수 (0~2)
alter table public.booking_settle_req add column if not exists sr_last_at  timestamptz;                     -- 마지막 재알림 시각
alter table public.booking_settle_req add column if not exists sr_manual   boolean not null default false;  -- 직원이 직접 연락해야 해요
alter table public.booking_settle_req add column if not exists sr_final_at timestamptz;                     -- 업체 재알림을 끝내고 슬랙으로만 알린 시각

-- 2) 이번 달 보낸 수 · 연속 실패 계산에 'settle_remind' 포함
create or replace function public.zalo_month_count(slot int) returns int
language sql stable security definer set search_path = public as $$
  select count(*)::int from zalo_notify_logs
   where ok and bot_slot = slot
     and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'reply', 'settle', 'settle_pay', 'settle_remind')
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
  if l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'test', 'settle', 'settle_pay', 'settle_remind') or l.shop_id is null then return; end if;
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
  perform public.zalo_slack_note(p_log, p_ok);
end $$;
revoke all on function public.zalo_finish_send(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.zalo_finish_send(bigint, boolean, text) to service_role;

-- 3) zalo-notify 가 보낸 결과를 적는 함수 (service_role 만)
create or replace function public.settle_remind_done(p_booking uuid, p_ok boolean, p_stage int default null) returns void
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; sname text; bcode text;
begin
  select * into r from booking_settle_req where booking_id = p_booking;
  if r.id is null then return; end if;
  perform public.settle_hist_add(r.id, 'system', case when p_ok then 'remind_sent' else 'remind_failed' end, null, null, jsonb_build_object('stage', p_stage));
  if not p_ok then
    update booking_settle_req set sr_manual = true where id = r.id;
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = r.shop_id;
    select code into bcode from bookings where id = p_booking;
    perform public.zalo_alert('💰 정산 금액 재알림 Zalo 가 가지 않았어요 · ' || coalesce(sname, '') || ' · ' || coalesce(bcode, '') || ' — 관리자 → 정산 → 금액 미입력에서 문구를 복사해 직접 알려 주세요.');
  end if;
end $$;
revoke all on function public.settle_remind_done(uuid, boolean, int) from public, anon, authenticated;
grant execute on function public.settle_remind_done(uuid, boolean, int) to service_role;

-- 4) 1시간마다 도는 재알림 (pg_cron ud-settle-remind) · p_now 는 시험용으로만 써요 (평소엔 지금 시각)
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
        if p_now >= due then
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

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-settle-remind'); exception when others then null; end;
    perform cron.schedule('ud-settle-remind', '23 * * * *', 'select public.settle_remind_tick()');
    raise notice '✅ 1시간마다 도는 작업(ud-settle-remind)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요 (재알림만 멈춰 있어요)';
  end if;
exception when others then
  raise notice '작업 등록은 건너뛰었어요 (%)', sqlerrm;
end $$;

notify pgrst, 'reload schema';

-- 실행 결과: cols = 5, fns = 3 이면 성공이에요 (자동 작업 등록은 위 '✅ … 등록했어요' 메시지로 확인)
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'booking_settle_req' and column_name in ('sr_base', 'sr_count', 'sr_last_at', 'sr_manual', 'sr_final_at')) as cols,
       (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('settle_remind_tick', 'settle_remind_done', 'zalo_month_count')) as fns;

-- 되돌리기 (필요할 때만 · 순서대로):
--   select cron.unschedule('ud-settle-remind');
--   drop function if exists public.settle_remind_tick(timestamptz), public.settle_remind_done(uuid, boolean, int);
--   alter table public.booking_settle_req drop column if exists sr_base, drop column if exists sr_count, drop column if exists sr_last_at, drop column if exists sr_manual, drop column if exists sr_final_at;
--   -- zalo_month_count · zalo_finish_send 는 'settle_remind' 가 목록에 들어 있어도 해가 없어서 그대로 둬도 돼요 (예전 정의로 돌리려면 universe140 · universe150 의 해당 함수 부분을 다시 실행)
--   -- 백업 표: public.backup_u155_settle_req (필요 없으면 drop table)

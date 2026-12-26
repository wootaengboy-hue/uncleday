-- universe150: Zalo 자동 발송 결과를 슬랙으로 알려요 (universe149 다음에 실행 · 두 번 실행해도 같아요)
-- 보내는 규칙 (대표님 확정 · 12/28):
--   · 실패: '잘로 발송' 채널에 @channel 개별 알림 · 한 업체의 연속 실패 중 첫 번째만 (3번째에 연결이 꺼질 때 알림은 지금처럼 따로 가요)
--   · 성공: 금액 확인 요청 · 수수료 입금 안내 → 정산 채널 개별 / 예약 확정 → 잘로 발송 채널 개별 / 나머지는 하루 한 번 요약
--   · 정산 안내 실패는 이미 정산 채널로 가고 있어서 여기서 또 보내지 않아요
--   · 업체에 Zalo 가 연결돼 있지 않아 못 보낸 새 예약 · 변경 · 확정 · 취소는 예약마다 한 줄만 기록하고 요약에만 넣어요
--   · 요약: 매일 오전 9시(베트남 시간) · 지난 24시간 · 보낼 내용이 없으면 안 보내요
--   · 알림에는 종류 · 업체 이름 · 예약번호 · 상태 · 시각만 있어요 (손님 이름 · 연락처 · 업체 연락처 · 메시지 본문 · 링크 없음)
-- 웹후크 주소는 관리자 → 계정 → 슬랙 알림의 '📨 잘로 발송' 칸에 직접 넣어요 (비우면 기본 채널 · 예약 알림 칸이 있으면 거기로)
-- ⚠ zalo-notify Edge Function 은 다시 Deploy 하지 않아도 돼요 (DB 함수만 바뀌어요)
-- 백업: 바꾸는 함수(zalo_alert · zalo_finish_send · zalo_booking_ev)의 예전 정의는 universe146 · 140 · 132 파일에 있어요 · 설정만 settings.backup_u150 에 적어요 · 되돌리기는 파일 끝

insert into public.settings (key, value)
select 'backup_u150', jsonb_build_object('at', now(), 'slack_events', to_jsonb((select events from public.slack_cfg where id = 1)))
on conflict (key) do nothing;

-- 1) 슬랙 알림 종류 'zalo'
update public.slack_cfg set events = array_append(events, 'zalo') where id = 1 and not ('zalo' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo','reminder','contract','settle','zalo'];

-- 2) 예전부터 가던 Zalo 관련 알림(연결 꺼짐 · 한도 · 30분 미응답)도 '잘로 발송' 채널로 (그 칸이 비어 있고 '예약 알림' 칸이 있으면 예전처럼 거기로)
create or replace function public.zalo_alert(msg text) returns void
language plpgsql security definer set search_path = public as $$
declare k text; c slack_cfg;
begin
  begin
    if coalesce(msg, '') ~ '정산|수수료' then k := 'settle';
    else
      select * into c from slack_cfg where id = 1;
      k := case when coalesce(c.hooks ->> 'zalo', '') = '' and coalesce(c.hooks ->> 'reminder', '') <> '' then 'reminder' else 'zalo' end;
    end if;
    perform public.slack_send(k, msg);
  exception when others then null;
  end;
end $$;

-- 3) 발송 결과 한 건을 슬랙으로 (zalo_finish_send 가 부르고 · 슬랙이 안 돼도 Zalo 발송은 절대 막지 않아요)
create or replace function public.zalo_slack_note(p_log bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare l zalo_notify_logs; sname text; bcode text; fc int; lbl text; t text; err text;
begin
  begin
    select * into l from zalo_notify_logs where id = p_log;
    if l.id is null or l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_pay') then return; end if;
    lbl := case l.event_type when 'new' then '새 예약' when 'time' then '시간 변경' when 'confirmed' then '예약 확정' when 'cancelled' then '예약 취소'
                             when 'remind15' then '15분 재알림' when 'settle' then '금액 확인 요청' else '수수료 입금 안내' end;
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = l.shop_id;
    select b.code into bcode from bookings b where b.id = l.booking_id;
    t := to_char(l.created_at at time zone 'Asia/Ho_Chi_Minh', 'MM/DD HH24:MI');
    if not coalesce(p_ok, false) then
      if l.event_type in ('settle', 'settle_pay') then return; end if;   -- 정산 안내 실패는 정산 채널로 이미 가요
      select fail_count into fc from shop_zalo where shop_id = l.shop_id and bot_slot = l.bot_slot order by id limit 1;
      if coalesce(fc, 1) <> 1 then return; end if;                       -- 연속 실패는 첫 번째만 (3번째 '껐어요'는 따로 가요)
      err := case when coalesce(l.error_msg, '') ~ '^[A-Za-z0-9_:. -]{1,40}$' then l.error_msg else '오류' end;
      perform public.slack_send('zalo', '<!channel> ❌ Zalo 발송 실패 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간) · ' || err
        || E'\n관리자 → 예약관리에서 예약번호로 찾아 [업체에 알리기]로 직접 보내 주세요.');
    elsif l.event_type in ('settle', 'settle_pay') then
      perform public.slack_send('settle', '✅ Zalo 발송 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간)');
    elsif l.event_type = 'confirmed' then
      perform public.slack_send('zalo', '✅ Zalo 발송 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간)');
    end if;
  exception when others then null;
  end;
end $$;
revoke all on function public.zalo_slack_note(bigint, boolean) from public, anon, authenticated;

-- 4) 발송 결과 기록 함수 (universe140 의 것에 슬랙 알림 한 줄만 더함)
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
  perform public.zalo_slack_note(p_log, p_ok);
end $$;
revoke all on function public.zalo_finish_send(bigint, boolean, text) from public, anon, authenticated;
grant execute on function public.zalo_finish_send(bigint, boolean, text) to service_role;

-- 5) 예약 이벤트 트리거 (universe132 의 것에 '업체에 Zalo 가 없어 못 보냄' 기록만 더함)
create or replace function public.zalo_booking_ev() returns trigger
language plpgsql security definer set search_path = public as $$
declare fn jsonb; t text; sid text;
begin
  begin
    if new.action not in ('created', 'status', 'edit') then return new; end if;
    if not public.zalo_enabled() then return new; end if;
    t := public.zalo_classify(new.id);
    if t is null then return new; end if;
    select shop_id into sid from bookings where id = new.booking_id;
    if sid is null then return new; end if;
    if not exists (select 1 from shop_zalo where shop_id = sid and notify_on and active) then
      if not public.booking_is_test(new.booking_id) then   -- 예약마다 · 종류마다 한 줄 (요약에만 들어가요)
        insert into zalo_notify_logs (booking_id, shop_id, event_type, dedupe_key, error_msg)
          values (new.booking_id, sid, t, 'nozalo:' || new.booking_id || ':' || t, 'skip:no_zalo') on conflict do nothing;
      end if;
      return new;
    end if;
    select value into fn from settings where key = 'zalo_fn';
    if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then return new; end if;
    perform net.http_post(url := fn ->> 'url',
      body := jsonb_build_object('event_id', new.id, 'booking_id', new.booking_id, 'event_type', t),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  exception when others then null;
  end;
  return new;
end $$;
revoke all on function public.zalo_booking_ev() from public, anon, authenticated;
drop trigger if exists zalo_booking_ev on public.booking_events;
create trigger zalo_booking_ev after insert on public.booking_events for each row execute function public.zalo_booking_ev();

-- 6) 하루 한 번 요약 (지난 24시간 · 보낼 내용이 없으면 안 보내요 · @channel 없음)
create or replace function public.zalo_daily_digest() returns jsonb
language plpgsql security definer set search_path = public as $$
declare ok_n int; ok_t text; fail_n int; nz_n int; nz_s int; q_n int; pend_n int; off_n int; m text := '';
begin
  select count(*), string_agg(lbl || ' ' || c, ' · ' order by ord) into ok_n, ok_t from (
    select event_type, count(*)::text c,
      case event_type when 'new' then '새 예약' when 'time' then '시간 변경' when 'confirmed' then '예약 확정' when 'cancelled' then '예약 취소'
                      when 'remind15' then '15분 재알림' when 'settle' then '금액 확인 요청' else '수수료 입금 안내' end lbl,
      case event_type when 'new' then 1 when 'time' then 2 when 'confirmed' then 3 when 'cancelled' then 4 when 'remind15' then 5 when 'settle' then 6 else 7 end ord
    from zalo_notify_logs
    where ok and created_at > now() - interval '24 hours' and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_pay')
    group by event_type) x;
  select coalesce(sum(c::int), 0) into ok_n from (select count(*)::text c from zalo_notify_logs
    where ok and created_at > now() - interval '24 hours' and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_pay')) y;
  select count(*) into fail_n from zalo_notify_logs
   where not ok and created_at > now() - interval '24 hours' and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_pay')
     and coalesce(error_msg, '') not like 'skip:%' and coalesce(error_msg, '') not in ('pending', 'alert');
  select count(*), count(distinct shop_id) into nz_n, nz_s from zalo_notify_logs where error_msg = 'skip:no_zalo' and created_at > now() - interval '24 hours';
  select count(*) into q_n from zalo_notify_logs where error_msg = 'skip:quota_full' and created_at > now() - interval '24 hours';
  select count(*) into pend_n from zalo_notify_logs where error_msg = 'pending' and not ok and created_at < now() - interval '1 hour' and created_at > now() - interval '24 hours'
     and event_type in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_pay');
  select count(*) into off_n from shop_zalo where not active and last_error_at > now() - interval '24 hours';
  if ok_n > 0 then m := m || E'\n• 성공 ' || ok_n || '건' || case when ok_t is not null then ' (' || ok_t || ')' else '' end; end if;
  if fail_n > 0 then m := m || E'\n• 실패 ' || fail_n || '건'; end if;
  if nz_n > 0 then m := m || E'\n• Zalo 가 연결되지 않은 업체 ' || nz_s || '곳에 못 보낸 알림 ' || nz_n || '건 (예약관리 [업체에 알리기]로 직접)'; end if;
  if q_n > 0 then m := m || E'\n• 이번 달 한도로 건너뜀 ' || q_n || '건'; end if;
  if pend_n > 0 then m := m || E'\n• 발송 확인이 안 된 알림 ' || pend_n || '건 (zalo-notify 로그 확인)'; end if;
  if off_n > 0 then m := m || E'\n• 연결이 꺼진 업체 ' || off_n || '곳 (관리자 → 업체 → Zalo 알림에서 다시 연결)'; end if;
  if m = '' then return jsonb_build_object('sent', false); end if;
  perform public.slack_send('zalo', '📊 Zalo 발송 요약 (최근 24시간)' || m);
  return jsonb_build_object('sent', true);
end $$;
revoke all on function public.zalo_daily_digest() from public, anon, authenticated;

do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-zalo-digest'); exception when others then null; end;
    perform cron.schedule('ud-zalo-digest', '0 2 * * *', 'select public.zalo_daily_digest()');   -- 02:00 UTC = 베트남 오전 9시
    raise notice '✅ 하루 한 번 도는 작업(ud-zalo-digest)을 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Supabase → Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요 (일일 요약만 멈춰 있어요)';
  end if;
exception when others then
  raise notice '작업 등록은 건너뛰었어요 (%)', sqlerrm;
end $$;

notify pgrst, 'reload schema';

-- 실행 결과: fns = 2 · ev = true 이면 성공이에요
select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('zalo_slack_note', 'zalo_daily_digest')) as fns,
       (select 'zalo' = any(events) from public.slack_cfg where id = 1) as ev;

-- 되돌리기 (필요할 때만):
--   select cron.unschedule('ud-zalo-digest');
--   drop function if exists public.zalo_daily_digest(), public.zalo_slack_note(bigint, boolean);
--   예전 정의로: zalo_alert → universe146.sql · zalo_finish_send → universe140.sql · zalo_booking_ev → universe132.sql 의 해당 함수를 다시 실행
--   update public.slack_cfg set events = array_remove(events, 'zalo') where id = 1;

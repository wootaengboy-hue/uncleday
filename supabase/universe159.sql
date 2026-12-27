-- universe159: 잘로봇으로 간 알림은 모두 슬랙에 '보냈어요' 한 줄 (12/30 대표님 요청)
-- · 지금까지: 예약 확정 · 금액 확인 요청 · 수수료 입금 안내만 성공 알림이 갔어요 (새 예약 · 시간 변경 · 예약 취소 · 15분 재알림 · 금액 재알림 · 테스트는 없었어요)
-- · 이제: 위 모두 성공하면 한 줄 · 정산 종류(금액 확인 요청 · 금액 재알림 · 수수료 입금 안내)는 정산 채널, 나머지(테스트 포함)는 Zalo 채널
-- · 실패 알림은 그대로예요 (정산 종류 실패는 정산 채널 · 테스트 실패는 화면에서 · 나머지는 @channel 첫 번째 실패만)
-- · 글에는 업체 이름 · 예약번호 · 시각만 있고 손님 · 업체 연락처는 없어요 · 두 번 실행해도 같아요 · 표 변경 없음 (함수 하나 · 되돌리기는 파일 끝)
-- · 아침 요약(하루 한 번 모아 보내는 것)은 그대로라 같은 내용이 한 번 더 나올 수 있어요

create or replace function public.zalo_slack_note(p_log bigint, p_ok boolean) returns void
language plpgsql security definer set search_path = public as $$
declare l zalo_notify_logs; sname text; bcode text; fc int; lbl text; t text; err text;
begin
  begin
    select * into l from zalo_notify_logs where id = p_log;
    if l.id is null or l.event_type not in ('new', 'time', 'confirmed', 'cancelled', 'remind15', 'settle', 'settle_remind', 'settle_pay', 'test') then return; end if;
    lbl := case l.event_type when 'new' then '새 예약' when 'time' then '시간 변경' when 'confirmed' then '예약 확정' when 'cancelled' then '예약 취소'
                             when 'remind15' then '15분 재알림' when 'settle' then '금액 확인 요청' when 'settle_remind' then '금액 재알림' when 'test' then '테스트 메시지' else '수수료 입금 안내' end;
    select coalesce(s.data -> 'name' ->> 'ko', s.id) into sname from shops s where s.id = l.shop_id;
    select b.code into bcode from bookings b where b.id = l.booking_id;
    t := to_char(l.created_at at time zone 'Asia/Ho_Chi_Minh', 'MM/DD HH24:MI');
    if not coalesce(p_ok, false) then
      if l.event_type in ('settle', 'settle_pay', 'settle_remind', 'test') then return; end if;   -- 정산 안내 실패는 정산 채널로 이미 가고, 테스트 실패는 화면에서 바로 보여요
      select fail_count into fc from shop_zalo where shop_id = l.shop_id and bot_slot = l.bot_slot order by id limit 1;
      if coalesce(fc, 1) <> 1 then return; end if;                       -- 연속 실패는 첫 번째만 (3번째 '껐어요'는 따로 가요)
      err := case when coalesce(l.error_msg, '') ~ '^[A-Za-z0-9_:. -]{1,40}$' then l.error_msg else '오류' end;
      perform public.slack_send('zalo', '<!channel> ❌ Zalo 발송 실패 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간) · ' || err
        || E'\n관리자 → 예약관리에서 예약번호로 찾아 [업체에 알리기]로 직접 보내 주세요.');
    elsif l.event_type in ('settle', 'settle_remind', 'settle_pay') then
      perform public.slack_send('settle', '✅ Zalo 발송 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간)');
    else   -- 새 예약 · 시간 변경 · 예약 확정 · 예약 취소 · 15분 재알림 · 테스트: 잘로봇으로 간 건 모두 '보냈어요' 한 줄
      perform public.slack_send('zalo', '✅ Zalo 발송 · ' || lbl || ' · ' || coalesce(sname, l.shop_id, '-') || ' · ' || coalesce(bcode, '-') || ' · ' || t || ' (베트남 시간)');
    end if;
  exception when others then null;
  end;
end $$;
revoke all on function public.zalo_slack_note(bigint, boolean) from public, anon, authenticated;

select (select count(*) from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'zalo_slack_note') as fns;   -- 1 이면 성공

-- 되돌리기 (필요할 때만): universe150.sql 의 zalo_slack_note 함수를 다시 실행하면 예전 그대로예요

-- ===============================================================
-- universe146: 💰 정산 알림 슬랙 채널 따로 (2026-12-27)
--  · 문제: 정산 관련 알림(금액 확인 요청 · 금액 확인 필요 · 업체 '방문 안 했어요' · 손님 금액 다름 · 수수료 입금 안내 필요 ·
--          업체 입금 알림 · 7일 재안내 필요)이 '⏰ 예약 알림' 채널(reminder)로 섞여 왔어요
--  · 바꾸는 것: 슬랙 알림 종류 'settle'(💰 정산 알림)을 새로 만들고, zalo_alert() 가 글에 '정산' 또는 '수수료'가 있으면 settle 로, 아니면 예전처럼 reminder 로 보내요
--    (Zalo 봇 한도 · 연속 실패 · 30분 미응답 · 방문 2시간 전 · 예약 오픈 알림은 그대로 '⏰ 예약 알림')
--  · 채널 주소는 관리자 → 계정 → 슬랙 알림의 '💰 정산 알림'에 넣어요 (비우면 기본 채널로 가요) · 주소는 이 파일에 없어요
--  · 백업: settings.backup_u146 (슬랙 종류 목록 · zalo_alert 정의 설명) · 두 번 실행해도 같아요
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u146', jsonb_build_object('at', now(), 'slack_events', to_jsonb((select events from public.slack_cfg where id = 1)))
on conflict (key) do nothing;

update public.slack_cfg set events = array_append(events, 'settle') where id = 1 and not ('settle' = any(events));
alter table public.slack_cfg alter column events set default array['booking','shop','customer','review','team','lead','chat','seo','reminder','contract','settle'];

create or replace function public.zalo_alert(msg text) returns void
language plpgsql security definer set search_path = public as $$
begin
  begin
    perform public.slack_send(case when coalesce(msg, '') ~ '정산|수수료' then 'settle' else 'reminder' end, msg);
  exception when others then null;
  end;
end $$;
revoke all on function public.zalo_alert(text) from public, anon, authenticated;

-- 확인: settle_on = true 면 돼요
select 'settle' = any(events) as settle_on from public.slack_cfg where id = 1;

-- 되돌리기 (필요할 때만):
-- create or replace function public.zalo_alert(msg text) returns void language plpgsql security definer set search_path = public as $f$ begin begin perform public.slack_send('reminder', msg); exception when others then null; end; end $f$;
-- update public.slack_cfg set events = array_remove(events, 'settle') where id = 1;

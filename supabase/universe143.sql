-- ===============================================================
-- universe143 — 서버 쓰기 · 읽기 줄이기 (pg_cron)
--  1) 답변 안내 메일 확인(ud-chatmail)을 1분 → 3분마다 (하루 1,439번 → 480번 · 메일은 어차피 '3분 뒤'부터 보내는 규칙이라 체감 차이 없음)
--  2) pg_cron 실행 기록(cron.job_run_details)이 계속 쌓여서 · 하루에 3일 지난 것만 지우는 작업(ud-cron-clean) 추가
--  · 이 파일에는 주소 · 키 · 연락처가 없어요 · pg_cron 이 꺼져 있으면 안내만 나오고 아무것도 안 바뀌어요
--  · 되돌리기는 파일 끝 주석
-- ===============================================================
do $$ begin
  if exists (select 1 from pg_extension where extname = 'pg_cron') then
    begin perform cron.unschedule('ud-chatmail'); exception when others then null; end;
    perform cron.schedule('ud-chatmail', '*/3 * * * *', 'select public.chat_mail_tick()');
    begin perform cron.unschedule('ud-cron-clean'); exception when others then null; end;
    perform cron.schedule('ud-cron-clean', '17 19 * * *', $c$delete from cron.job_run_details where end_time < now() - interval '3 days'$c$);   -- 매일 한국 시간 04:17
    raise notice '✅ ud-chatmail 3분마다 · ud-cron-clean 매일 등록했어요';
  else
    raise notice '⚠ pg_cron 이 꺼져 있어요. Database → Extensions 에서 pg_cron 을 켠 뒤 이 파일을 한 번 더 실행해 주세요';
  end if;
exception when others then
  raise notice '⚠ 작업 등록에 실패했어요: %', sqlerrm;
end $$;

-- 확인(읽기): 등록된 작업
select jobname, schedule, active from cron.job where jobname in ('ud-chatmail', 'ud-cron-clean') order by jobname;

-- ===== 되돌리기 =====
-- select cron.unschedule('ud-cron-clean');
-- select cron.unschedule('ud-chatmail'); select cron.schedule('ud-chatmail', '* * * * *', 'select public.chat_mail_tick()');

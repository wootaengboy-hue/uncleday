-- universe113 · 확정한 예약도 '📅 오픈 알림 받기'를 켰으면 오픈일에 업체 재확인 알림을 보내요
--  · 이 파일에는 연락처 · 웹후크 주소 · 키가 적혀 있지 않아요
--  · universe112 다음에 실행 · 두 번 실행해도 괜찮아요
--  · 예약 상태(bookings.status)는 바꾸지 않아요
--  · 바뀌는 것: 연결된 예약이 '확정'이어도 알림을 지우지 않아요 (취소 · 노쇼 · 방문 완료 · 정산이면 지금처럼 지워요)

do $do$ begin
  if to_regprocedure('public.wish_info_base(text,text)') is null then
    raise exception 'supabase/universe111.sql 을 먼저 실행해 주세요';
  end if;
end $do$;

insert into public.settings (key, value)
select 'backup_u113', jsonb_build_object('wish_info_base', pg_get_functiondef('public.wish_info_base(text,text)'::regprocedure))
on conflict (key) do nothing;

do $do$
declare src text := pg_get_functiondef('public.wish_info_base(text,text)'::regprocedure); dst text;
begin
  dst := replace(src, $a$b.status in ('confirmed', 'cancelled', 'noshow', 'visited', 'settled')$a$,
                      $b$b.status in ('cancelled', 'noshow', 'visited', 'settled')$b$);
  if dst <> src then execute dst; end if;
end $do$;

select public.wish_resync_all();
notify pgrst, 'reload schema';

-- 실행 결과: confirmed_kept = true 이면 성공이에요 (두 번째 실행은 false 여도 괜찮아요)
select pg_get_functiondef('public.wish_info_base(text,text)'::regprocedure) not like '%''confirmed'', ''cancelled''%' as confirmed_kept;

-- 되돌리기 (필요할 때만 · 백업은 settings.backup_u113)
-- do $$ begin execute (select value ->> 'wish_info_base' from public.settings where key = 'backup_u113'); end $$;
-- select public.wish_resync_all();

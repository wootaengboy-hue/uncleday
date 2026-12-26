-- universe151: 잘로 '나가는 문구 미리보기' (관리자 화면 · 읽기 전용)
-- · zalo-notify 함수에 'preview' 요청을 더했어요 (함수를 새 코드로 다시 올려야 해요 · 아무에게도 안 보내요)
-- · 이 파일은 관리자 화면이 그 함수를 부를 수 있게 하는 DB 함수 2개만 만들어요 (표 변경 · 데이터 없음)
-- 백업: 새 함수만 만들어서 필요 없음 · 두 번 실행해도 같아요
create or replace function public.zalo_preview() returns jsonb
language plpgsql security definer set search_path = public as $$
declare fn jsonb; rid bigint;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select value into fn from settings where key = 'zalo_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then
    return jsonb_build_object('ok', false, 'why', 'no_fn');
  end if;
  rid := net.http_post(url := fn ->> 'url',
    body := jsonb_build_object('event_type', 'preview'),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true, 'req', rid);
end $$;
revoke all on function public.zalo_preview() from public, anon;
grant execute on function public.zalo_preview() to authenticated;

-- 미리보기 결과 (zalo_test_result 는 300자까지만 돌려줘서 따로 · 문구는 가짜 예시라 길게 받아요)
create or replace function public.zalo_preview_result(p_req bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select status_code, coalesce(content, '') as body, timed_out, left(coalesce(error_msg, ''), 200) as err
    into r from net._http_response where id = p_req;
  if not found then return jsonb_build_object('done', false); end if;
  return jsonb_build_object('done', true, 'status', r.status_code, 'body', left(r.body, 20000), 'timed_out', coalesce(r.timed_out, false), 'err', r.err);
end $$;
revoke all on function public.zalo_preview_result(bigint) from public, anon;
grant execute on function public.zalo_preview_result(bigint) to authenticated;

select count(*) as fns from pg_proc where proname in ('zalo_preview', 'zalo_preview_result') and pronamespace = 'public'::regnamespace;   -- 2 가 나오면 정상

-- 되돌리기:
--   drop function if exists public.zalo_preview(), public.zalo_preview_result(bigint);

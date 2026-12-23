-- universe133: Zalo 테스트 알림이 어떻게 됐는지 화면에서 바로 볼 수 있게 (연락처 · 비밀값 없음 · 두 번 실행해도 같아요)
-- 바뀌는 것
--   zalo_test(p_shop)        : 예전처럼 요청을 보내고, pg_net 요청 번호(req)와 현재 상태(enabled · notify_on · slot)를 같이 돌려줘요
--   zalo_test_result(p_req)  : 그 요청의 결과(상태 번호 · 함수 대답)를 읽어요 (관리자만)
-- 테스트는 전체 스위치(zalo_cfg.enabled)와 업체의 '알림 보내기'(notify_on)와 상관없이 가요 (연결이 켜져 있고 이번 달 한도 안일 때)
-- 되돌리기: universe132.sql 의 zalo_test 정의를 다시 실행하고, drop function public.zalo_test_result(bigint);

create or replace function public.zalo_test(p_shop text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare fn jsonb; rid bigint; sl int; non boolean;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select value into fn from settings where key = 'zalo_fn';
  if fn is null or coalesce(fn ->> 'url', '') !~ '^https://' or coalesce(fn ->> 'secret', '') = '' then
    return jsonb_build_object('ok', false, 'why', 'no_fn');
  end if;
  select bot_slot, notify_on into sl, non from shop_zalo where shop_id = p_shop and active order by id limit 1;
  if sl is null then return jsonb_build_object('ok', false, 'why', 'not_linked'); end if;
  rid := net.http_post(url := fn ->> 'url',
    body := jsonb_build_object('event_type', 'test', 'shop_id', p_shop),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
  return jsonb_build_object('ok', true, 'req', rid, 'slot', sl, 'notify_on', non, 'enabled', public.zalo_enabled());
end $$;
revoke all on function public.zalo_test(text) from public, anon;
grant execute on function public.zalo_test(text) to authenticated;

create or replace function public.zalo_test_result(p_req bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r record;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  select status_code, left(coalesce(content, ''), 300) as body, timed_out, left(coalesce(error_msg, ''), 200) as err
    into r from net._http_response where id = p_req;
  if not found then return jsonb_build_object('done', false); end if;
  return jsonb_build_object('done', true, 'status', r.status_code, 'body', r.body, 'timed_out', coalesce(r.timed_out, false), 'err', r.err);
end $$;
revoke all on function public.zalo_test_result(bigint) from public, anon;
grant execute on function public.zalo_test_result(bigint) to authenticated;

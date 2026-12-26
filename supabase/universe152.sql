-- universe152: 업체에 '금액 다시 확인 요청'을 Zalo 로 보낼 때, 처음 요청과 다른 문구로 (universe149 다음에 실행 · 두 번 실행해도 같아요)
-- · 지금은 다시 요청도 처음 요청과 똑같은 글이 가요 → zalo-notify 에 'again' 표시를 넘겨 '금액을 다시 확인해 주세요(먼저 입력이 잘못됐을 수 있어요)' 문구로
-- · settle_reask 함수만 다시 정의해요 (universe149 와 같고 Zalo 호출 body 에 'again': true 한 칸만 더해요) · 표 변경 · 데이터 · 연락처 없음
-- · 순서: 이 SQL 실행 → zalo-notify 새 코드 Deploy (함수가 먼저 새 코드여도 'again' 이 없으면 예전처럼 동작해요)
-- 백업: 함수 하나만 바꿔서 데이터 백업은 필요 없어요 · 되돌리기는 파일 끝

create or replace function public.settle_reask(p_booking uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = public as $$
declare r booking_settle_req; b bookings; who text; zon boolean := false; fn jsonb; ev bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into r from booking_settle_req where booking_id = p_booking for update;
  if r.id is null then raise exception '금액 확인 요청이 없는 예약이에요'; end if;
  if r.state in ('confirmed', 'void') then raise exception '이미 확정되었거나 접은 요청이에요'; end if;
  select * into b from bookings where id = p_booking;
  who := actor_name();
  update booking_settle_req set
    shop_amount = null, shop_reason = null, shop_note = null, flags = '{}', state = 'requested', answered_at = null,
    cust_state = null, cust_amount = null, cust_sampled = null, cust_asked_at = null, cust_answered_at = null,
    token_hash = null, token_exp = null
   where id = r.id;
  perform public.settle_hist_add(r.id, who, 'reask', r.shop_amount, null, jsonb_build_object('note', left(coalesce(p_note, ''), 200), 'prev_state', r.state));
  begin
    zon := exists (select 1 from shop_zalo where shop_id = r.shop_id and notify_on and active);
    select value into fn from settings where key = 'zalo_fn';
    if zon and fn is not null and coalesce(fn ->> 'url', '') ~ '^https://' and coalesce(fn ->> 'secret', '') <> '' then
      ev := (extract(epoch from clock_timestamp()) * 1000)::bigint;   -- 같은 알림이 한 번 더 가도 중복으로 막히지 않게 매번 다른 번호
      update booking_settle_req set notify_state = 'pending' where id = r.id;
      perform net.http_post(url := fn ->> 'url',
        body := jsonb_build_object('event_id', ev, 'booking_id', r.booking_id, 'event_type', 'settle', 'again', true),   -- again: 다시 확인 요청 문구로 (universe152)
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-zalo-notify-secret', fn ->> 'secret'));
      return jsonb_build_object('ok', true, 'zalo', true);
    end if;
  exception when others then zon := false;
  end;
  update booking_settle_req set notify_state = 'manual' where id = r.id;
  return jsonb_build_object('ok', true, 'zalo', false);
end $$;
revoke all on function public.settle_reask(uuid, text) from public, anon;
grant execute on function public.settle_reask(uuid, text) to authenticated;

notify pgrst, 'reload schema';

-- 실행 결과: fns = 1 이면 성공이에요
select count(*) as fns from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname = 'settle_reask';

-- 되돌리기 (필요할 때만): supabase/universe149.sql 의 settle_reask 부분을 다시 실행하면 예전 정의로 돌아가요

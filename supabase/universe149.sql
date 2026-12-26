-- universe149: 업체가 입력한 금액이 이상할 때 관리자가 '업체에 다시 확인 요청' (universe139 · 140 다음에 실행 · 두 번 실행해도 같아요)
-- 흐름: 관리자 → 정산 → 업체 금액 확인 → [🔁 업체에 다시 확인 요청]
--   · 업체가 입력한 금액 · 이유 · 메모 · 이상 신호 · 손님 확인 답을 비우고 요청을 '답 기다림'으로 되돌려요 (이전 금액은 이력에 남아요)
--   · Zalo 가 연결된 업체는 새 링크가 들어간 안내가 Zalo 로 바로 가요 (예전 링크는 이 순간 못 써요)
--   · Zalo 가 없는 업체는 관리자가 새 링크 문구를 복사해 직접 보내요 (자동 발송 아님)
--   · 이미 확정(또는 접은) 건은 못 해요 · 연락처 · 키 · 웹후크가 이 파일에 없어요
-- 백업: 새 함수 하나뿐이라 데이터 백업은 필요 없어요 (설정 한 줄만 기록) · 되돌리기는 파일 끝

insert into public.settings (key, value) values ('backup_u149', jsonb_build_object('at', now(), 'note', 'universe149 실행 전 · 새 함수 settle_reask 하나 · 되돌리기는 파일 끝'))
on conflict (key) do nothing;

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
        body := jsonb_build_object('event_id', ev, 'booking_id', r.booking_id, 'event_type', 'settle'),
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

-- 되돌리기 (필요할 때만):
--   drop function if exists public.settle_reask(uuid, text);

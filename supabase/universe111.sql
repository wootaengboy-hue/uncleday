-- universe111 · 예약 상태 기준 정리 (예약 대기 · 보류 · 취소를 버튼으로)
--  · 이 파일에는 연락처 · 웹후크 주소 · 키가 적혀 있지 않아요
--  · universe110 다음에 실행 · 두 번 실행해도 괜찮아요 · 예전 universe111(자동 '예약 대기')을 실행했어도 이 파일이 정리해요
--  · 예약 상태(bookings.status)와 지금까지의 이력 줄은 바꾸지 않아요

insert into public.settings (key, value)
select 'backup_u111_state', jsonb_build_object(
  'wish_info', pg_get_functiondef('public.wish_info(text,text)'::regprocedure),
  'history', (select coalesce(jsonb_agg(to_jsonb(h)), '[]'::jsonb) from public.customer_history h where h.action in ('예약 대기', '예약 보류')))
on conflict (key) do nothing;

-- 예전 자동 '예약 대기' 기능 치우기
drop trigger if exists wish_wait_ins on public.customer_logs;
drop trigger if exists wish_wait_upd on public.customer_logs;
drop function if exists public.wish_wait_history();
drop function if exists public.resv_unhold(uuid, uuid);
drop function if exists public.wish_wait_open(public.customer_logs);

-- 버튼 한 번 = 손님 이력 한 줄. p_mark: wait(예약 대기) · hold(예약 보류) · ask(문의중으로) · cancel(확정 전 취소 · 예약이 아직 없는 손님만)
--  예약이 있는 손님의 취소는 지금처럼 '취소 확정'(booking_cancel_decide)을 써요
create or replace function public.resv_mark(p_customer uuid, p_booking uuid, p_mark text, p_reason text default null) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; cid uuid := p_customer; act text; last text; v_reason text := nullif(left(btrim(coalesce(p_reason, '')), 500), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  act := case p_mark when 'wait' then '예약 대기' when 'hold' then '예약 보류' when 'ask' then '문의중' when 'cancel' then '예약 취소' end;
  if act is null then raise exception '상태를 골라 주세요'; end if;
  if p_booking is not null then
    select * into b from bookings where id = p_booking;
    if not found then raise exception '예약을 찾을 수 없어요'; end if;
    if p_mark = 'cancel' then raise exception '예약이 있는 손님은 취소 확정으로 해 주세요'; end if;
    if b.status not in ('requested', 'shop_ok', 'rejected', 'reschedule') then raise exception '확정 전 예약만 바꿀 수 있어요'; end if;
    cid := b.customer_id;
  end if;
  if cid is null and p_booking is null then raise exception '손님을 찾을 수 없어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select action into last from customer_history
   where action in ('문의중', '예약함', '예약 대기', '예약 보류', '예약 취소')
     and not (action = '예약 대기' and coalesce(body, '') like '(오픈%')
     and case when p_booking is not null then booking_id = p_booking else customer_id = cid and booking_id is null end
   order by id desc limit 1;
  if last = act then return; end if;   -- 같은 상태를 두 번 적지 않아요
  insert into customer_history (at, actor, action, body, customer_id, booking_id)
  values (clock_timestamp(), actor_name(), act,
          nullif(concat_ws(' · ', case when p_booking is not null then '예약 ' || b.code end,
                 case when p_mark = 'cancel' then '확정 전 취소' end, case when v_reason is not null then '사유: ' || v_reason end), ''),
          cid, p_booking);
end $$;
revoke all on function public.resv_mark(uuid, uuid, text, text) from public, anon;
grant execute on function public.resv_mark(uuid, uuid, text, text) to authenticated;

-- 오픈 알림(universe110): 확정 전에 취소한 손님은 알림에서 빼요
do $do$
begin
  if to_regprocedure('public.wish_info_base(text,text)') is null then
    alter function public.wish_info(text, text) rename to wish_info_base;
  end if;
end $do$;
create or replace function public.wish_info(p_kind text, p_id text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare j jsonb := wish_info_base(p_kind, p_id);
begin
  if j is not null and exists (
    select 1 from customer_logs l
     where l.kind = 'crm' and l.booking_id is null
       and case p_kind when 'chat_note' then l.thread_id::text = p_id and l.inquiry_id is null
                       when 'inquiry' then l.inquiry_id::text = p_id
                       else l.id::text = p_id end
       and (select h.action from customer_history h
             where h.customer_id = l.customer_id and h.booking_id is null
               and h.action in ('문의중', '예약함', '예약 대기', '예약 보류', '예약 취소')
             order by h.id desc limit 1) = '예약 취소')
  then j := j || jsonb_build_object('drop', true);
  end if;
  return j;
end $$;
revoke all on function public.wish_info(text, text) from public, anon, authenticated;
revoke all on function public.wish_info_base(text, text) from public, anon, authenticated;

drop trigger if exists wish_recheck on public.customer_history;
create trigger wish_recheck after insert on public.customer_history for each row
  when (new.booking_id is null and new.action in ('문의중', '예약함', '예약 취소')) execute function public.wish_recheck_tg();

select public.wish_resync_all();
notify pgrst, 'reload schema';

-- 실행 결과: resv_mark = 1 · old_auto = 0 이면 성공이에요
select (select count(*) from pg_proc where proname = 'resv_mark') as resv_mark,
       (select count(*) from pg_trigger where tgname in ('wish_wait_ins', 'wish_wait_upd') and not tgisinternal) as old_auto;

-- 되돌리기 (필요할 때만 · 백업은 settings.backup_u111_state)
-- drop trigger if exists wish_recheck on public.customer_history;
-- drop function if exists public.wish_info(text, text); alter function public.wish_info_base(text, text) rename to wish_info;
-- drop function if exists public.resv_mark(uuid, uuid, text, text);
-- 이 기능으로 새로 적힌 이력 줄까지 지우려면 (백업에 없는 '예약 대기' · '예약 보류' 줄):
-- delete from public.customer_history h where h.action in ('예약 대기', '예약 보류')
--   and h.id not in (select (x ->> 'id')::bigint from public.settings s, jsonb_array_elements(s.value -> 'history') x where s.key = 'backup_u111_state');

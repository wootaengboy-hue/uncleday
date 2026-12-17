-- universe112 · 🧪 테스트 문의 빼기 · 📅 오픈 알림 받기 체크
--  · 이 파일에는 연락처 · 웹후크 주소 · 키가 적혀 있지 않아요
--  · universe111 다음에 실행 · 두 번 실행해도 괜찮아요
--  · 예약 상태(bookings.status)는 바꾸지 않아요
--  · 지금 적혀 있는 희망 날짜는 알림을 '꺼짐'으로 두고, 아직 보내지 않은 대기 알림을 지워요

do $do$ begin
  if to_regprocedure('public.wish_info_base(text,text)') is null then
    raise exception 'supabase/universe111.sql 을 먼저 실행해 주세요';
  end if;
end $do$;

insert into public.settings (key, value)
select 'backup_u112', jsonb_build_object(
  'wish_reminders', (select coalesce(jsonb_agg(to_jsonb(w)), '[]'::jsonb) from public.wish_reminders w where w.sent_at is null),
  'wish_remind_sync', pg_get_functiondef('public.wish_remind_sync(text,text)'::regprocedure),
  'wish_sync', pg_get_functiondef('public.wish_sync()'::regprocedure),
  'create_settlement', pg_get_functiondef('public.create_settlement(text,text,text)'::regprocedure))
on conflict (key) do nothing;

-- 1) 칸
alter table public.chat_notes    add column if not exists is_test boolean not null default false, add column if not exists wish_notify boolean not null default false;
alter table public.inquiries     add column if not exists is_test boolean not null default false, add column if not exists wish_notify boolean not null default false;
alter table public.customer_logs add column if not exists wish_notify boolean not null default false;

-- 2) 알림 대기는 체크한 건만
create or replace function public.wish_remind_sync(p_kind text, p_id text) returns void
language plpgsql security definer set search_path = public as $$
declare
  j jsonb; d date; sid text; win int; w text; at_ timestamptz; why text := null; r wish_reminders;
  today date := (now() at time zone 'Asia/Ho_Chi_Minh')::date;
  v_on boolean;
begin
  -- 📅 '오픈 알림 받기'를 켠 건만 · 🧪 테스트 문의는 빼요 (universe112)
  if p_kind = 'chat_note' then
    select wish_notify and not is_test into v_on from chat_notes where thread_id::text = p_id;
  elsif p_kind = 'inquiry' then
    select wish_notify and not is_test into v_on from inquiries where id::text = p_id;
  else
    select wish_notify into v_on from customer_logs where id::text = p_id;
  end if;
  if not coalesce(v_on, false) then
    delete from wish_reminders where src_kind = p_kind and src_id = p_id and sent_at is null;
    return;
  end if;
  j := wish_info(p_kind, p_id);
  d := (j ->> 'wish_date')::date;
  if j is null or d is null or (j ->> 'drop')::boolean then
    delete from wish_reminders where src_kind = p_kind and src_id = p_id and sent_at is null;
    return;
  end if;
  sid := j ->> 'shop_id';
  select data ->> 'booking_window_days' into w from shops where id = sid;
  if w ~ '^[0-9]{1,3}$' and w::int > 0 then win := w::int; end if;
  at_ := ((d - coalesce(win, 7))::timestamp + time '09:00') at time zone 'Asia/Ho_Chi_Minh';
  if d < today then why := 'visit_passed'; elsif at_ <= now() then at_ := now(); end if;

  select * into r from wish_reminders where src_kind = p_kind and src_id = p_id for update;
  if r.id is null then
    insert into wish_reminders (src_kind, src_id, shop_id, wish_date, booking_window_days, remind_at, skipped_reason)
    values (p_kind, p_id, sid, d, win, at_, why)
    on conflict (src_kind, src_id) do nothing;
  elsif r.wish_date <> d then
    -- 날짜가 바뀌면 새 날짜로 한 번 더
    update wish_reminders set shop_id = sid, wish_date = d, booking_window_days = win, remind_at = at_,
      sent_at = null, failed_at = null, skipped_reason = why where id = r.id;
  elsif r.sent_at is null and r.failed_at is null then
    update wish_reminders set shop_id = sid, booking_window_days = win, skipped_reason = why,
      remind_at = case when r.remind_at <= now() and at_ <= now() then r.remind_at else at_ end where id = r.id;
  end if;
end $$;
revoke all on function public.wish_remind_sync(text, text) from public, anon, authenticated;

-- 체크 값도 반영 기록(예약관련고객 줄)으로 따라가요
create or replace function public.wish_sync() returns trigger language plpgsql security definer set search_path = public as $$
declare d date; p int; m text; n boolean := false;
begin
  if tg_op = 'DELETE' then
    if old.wish_date is null and old.wish_people is null and old.wish_menu is null then return old; end if;
  else
    if tg_op = 'UPDATE' then
      if (new.wish_date, new.wish_people, new.wish_menu, new.wish_notify) is not distinct from (old.wish_date, old.wish_people, old.wish_menu, old.wish_notify) then return new; end if;
    elsif new.wish_date is null and new.wish_people is null and new.wish_menu is null and not new.wish_notify then
      return new;
    end if;
    d := new.wish_date; p := new.wish_people; m := new.wish_menu; n := new.wish_notify;
  end if;
  if tg_table_name = 'chat_notes' then
    update customer_logs set wish_date = d, wish_people = p, wish_menu = m, wish_notify = n
     where kind = 'crm' and inquiry_id is null and thread_id = case when tg_op = 'DELETE' then old.thread_id else new.thread_id end;
  else
    update customer_logs set wish_date = d, wish_people = p, wish_menu = m, wish_notify = n
     where kind = 'crm' and inquiry_id = case when tg_op = 'DELETE' then old.id else new.id end;
  end if;
  if tg_op = 'DELETE' then return old; end if;
  return new;
end $$;
revoke all on function public.wish_sync() from public, anon, authenticated;

create or replace function public.wish_notify_copy() returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.inquiry_id is not null then
    new.wish_notify := coalesce((select wish_notify from inquiries where id = new.inquiry_id), false);
  elsif new.thread_id is not null then
    new.wish_notify := coalesce((select wish_notify from chat_notes where thread_id = new.thread_id), false);
  end if;
  return new;
end $$;
revoke all on function public.wish_notify_copy() from public, anon, authenticated;
drop trigger if exists wish_notify_copy on public.customer_logs;
create trigger wish_notify_copy before insert on public.customer_logs for each row when (new.kind = 'crm') execute function public.wish_notify_copy();

-- 체크 · 테스트 표시가 바뀌면 알림을 다시 계산
drop trigger if exists wish_remind_upd on public.chat_notes;
create trigger wish_remind_upd after update of wish_date, wish_notify, is_test on public.chat_notes for each row
  when ((old.wish_date, old.wish_notify, old.is_test) is distinct from (new.wish_date, new.wish_notify, new.is_test)) execute function public.wish_remind_tg();
drop trigger if exists wish_remind_upd on public.inquiries;
create trigger wish_remind_upd after update of wish_date, wish_notify, is_test on public.inquiries for each row
  when ((old.wish_date, old.wish_notify, old.is_test) is distinct from (new.wish_date, new.wish_notify, new.is_test)) execute function public.wish_remind_tg();
drop trigger if exists wish_remind_upd on public.customer_logs;
create trigger wish_remind_upd after update of wish_date, wish_notify on public.customer_logs for each row
  when ((old.wish_date, old.wish_notify) is distinct from (new.wish_date, new.wish_notify)) execute function public.wish_remind_tg();
drop trigger if exists wish_recheck_test on public.customers;
create trigger wish_recheck_test after update of is_test on public.customers for each row
  when (old.is_test is distinct from new.is_test) execute function public.wish_recheck_tg();

-- 3) 🧪 테스트 예약은 정산서에 넣지 않아요
create or replace function public.create_settlement(p_shop text, p_month text, p_memo text default null) returns uuid
language plpgsql security definer set search_path = public as $$
declare sid uuid; n int; tp bigint; tc bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select count(*), coalesce(sum(paid_amount), 0), coalesce(sum(commission), 0) into n, tp, tc
  from bookings where shop_id = p_shop and status = 'visited' and settlement_id is null
    and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id);
  if n = 0 then raise exception '정산할 방문 완료 예약이 없어요'; end if;
  insert into settlements (shop_id, shop_name, month, booking_count, total_paid, total_commission, memo, created_by)
  values (p_shop, (select data -> 'name' ->> 'ko' from shops where id = p_shop), p_month, n, tp, tc, p_memo, actor_name())
  returning id into sid;
  update bookings set settlement_id = sid
  where shop_id = p_shop and status = 'visited' and settlement_id is null and to_char(visit_date, 'YYYY-MM') = p_month and not booking_is_test(id);
  return sid;
end $$;

-- 4) 슬랙: 테스트 건은 보내지 않아요 (표시하기 전에 이미 간 알림은 되돌릴 수 없어요)
create or replace function public.slack_skip_test(bid uuid) returns boolean language sql stable security definer set search_path = public as
$$ select booking_is_test(bid) $$;
grant execute on function public.slack_skip_test(uuid) to anon, authenticated;
drop trigger if exists slack_booking_ev on public.booking_events;
create trigger slack_booking_ev after insert on public.booking_events for each row
  when (not public.slack_skip_test(new.booking_id)) execute function public.slack_booking_ev();

do $do$ begin
  if to_regprocedure('public.slack_chat_card_base(public.chat_threads,text,text,boolean)') is null then
    alter function public.slack_chat_card(public.chat_threads, text, text, boolean) rename to slack_chat_card_base;
  end if;
end $do$;
create or replace function public.slack_chat_card(th public.chat_threads, body text, extra text, isnew boolean) returns void
language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from chat_notes where thread_id = th.id and is_test)
     or (th.booking_id is not null and booking_is_test(th.booking_id)) then return; end if;
  perform slack_chat_card_base(th, body, extra, isnew);
end $$;
revoke all on function public.slack_chat_card(public.chat_threads, text, text, boolean) from public, anon, authenticated;
revoke all on function public.slack_chat_card_base(public.chat_threads, text, text, boolean) from public, anon, authenticated;

-- 5) 지금 쌓여 있는 대기 알림 정리 (체크한 건이 있으면 바로 다시 만들어져요)
delete from public.wish_reminders where sent_at is null;
select public.wish_resync_all();
notify pgrst, 'reload schema';

-- 실행 결과: columns = 5 · pending = 0 이면 성공이에요 (나중에 다시 실행하면 pending 은 체크한 건수)
select (select count(*) from information_schema.columns where table_schema = 'public'
          and ((table_name in ('chat_notes', 'inquiries') and column_name in ('is_test', 'wish_notify')) or (table_name = 'customer_logs' and column_name = 'wish_notify'))) as columns,
       (select count(*) from public.wish_reminders where sent_at is null and skipped_reason is null) as pending;

-- 되돌리기 (필요할 때만 · 백업은 settings.backup_u112)
-- do $$ declare b jsonb := (select value from public.settings where key = 'backup_u112'); begin
--   execute b ->> 'wish_remind_sync'; execute b ->> 'wish_sync'; execute b ->> 'create_settlement'; end $$;
-- drop trigger if exists wish_notify_copy on public.customer_logs; drop function if exists public.wish_notify_copy();
-- drop trigger if exists wish_recheck_test on public.customers;
-- drop trigger if exists slack_booking_ev on public.booking_events;
-- create trigger slack_booking_ev after insert on public.booking_events for each row execute function public.slack_booking_ev();
-- drop function if exists public.slack_skip_test(uuid);
-- drop function if exists public.slack_chat_card(public.chat_threads, text, text, boolean);
-- alter function public.slack_chat_card_base(public.chat_threads, text, text, boolean) rename to slack_chat_card;
-- insert into public.wish_reminders select * from jsonb_populate_recordset(null::public.wish_reminders,
--   (select value -> 'wish_reminders' from public.settings where key = 'backup_u112')) on conflict do nothing;
-- 칸까지 지우면 테스트 표시 · 체크 값이 사라져요 (트리거를 universe110 으로 되돌린 뒤에)
-- alter table public.chat_notes drop column if exists is_test cascade, drop column if exists wish_notify cascade;

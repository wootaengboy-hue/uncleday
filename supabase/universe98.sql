-- universe98 · 손님 이력 · 문의 숨김 · 확정 예약 변경 안내
--  · 이 파일에는 연락처 · 손님 정보가 적혀 있지 않아요 (표 모양과 기능만)
--  · universe97 다음에 실행 · 지우거나 고치는 데이터 없음 · 두 번 실행해도 괜찮아요
--  · 새로 생기는 동작: 확정된 예약의 날짜 · 시간 · 인원을 바꾸면 손님 사이트 채팅에 변경 안내

-- 0) 실행 전 백업 (잠긴 표)
create table if not exists public.backup_u98 (name text primary key, data jsonb not null, at timestamptz not null default now());
alter table public.backup_u98 enable row level security;
revoke all on public.backup_u98 from anon, authenticated;
insert into public.backup_u98 (name, data)
select 'bookings', coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.bookings x
on conflict (name) do nothing;
insert into public.backup_u98 (name, data)
select 'customer_logs', coalesce(jsonb_agg(to_jsonb(x)), '[]'::jsonb) from public.customer_logs x
on conflict (name) do nothing;

-- 1) 손님 이력 (쌓기만 해요 · 화면에서 고치거나 지울 수 없어요)
create table if not exists public.customer_history (
  id          bigserial primary key,
  at          timestamptz not null default now(),
  actor       text not null,
  action      text not null,
  body        text,
  customer_id uuid,
  booking_id  uuid,
  thread_id   uuid,
  inquiry_id  uuid,
  src         text unique            -- 같은 일을 두 번 적지 않기 위한 표시
);
create index if not exists customer_history_cust_idx on public.customer_history (customer_id);
create index if not exists customer_history_bk_idx on public.customer_history (booking_id);
alter table public.customer_history enable row level security;
revoke all on public.customer_history from anon, authenticated;
grant select on public.customer_history to authenticated;
drop policy if exists admin_read on public.customer_history;
create policy admin_read on public.customer_history for select to authenticated using (public.is_admin());

-- 2) 문의 기록 숨김 (문의 · 대화는 그대로 두고 숨김 표시만 따로)
create table if not exists public.inq_hidden (ref uuid primary key, at timestamptz not null default now(), actor text not null default public.actor_name());
alter table public.inq_hidden enable row level security;
revoke all on public.inq_hidden from anon, authenticated;
grant select, insert, delete on public.inq_hidden to authenticated;
drop policy if exists admin_all on public.inq_hidden;
create policy admin_all on public.inq_hidden for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- 3) '확정된 적이 있는' 예약인지 · 확정 뒤에 언제 바뀌고 취소됐는지 (기존 예약 기록에서 계산)
create or replace function public.booking_flags() returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return (select coalesce(jsonb_object_agg(f.booking_id, jsonb_build_object('ch', f.ch, 'cx', f.cx)), '{}'::jsonb) from (
    select c.booking_id,
      (select max(e.at) from booking_events e where e.booking_id = c.booking_id and e.id > c.first_id and e.action in ('edit', 'status')
         and (e.detail ? 'visit_date' or e.detail ? 'visit_time' or e.detail ? 'people')) as ch,
      (select max(e.at) from booking_events e where e.booking_id = c.booking_id and e.action = 'status' and e.detail -> 'status' ->> 1 = 'cancelled') as cx
    from (select booking_id, min(id) as first_id from booking_events where
            (action = 'created' and detail ->> 'status' in ('confirmed', 'visited'))
            or (action = 'status' and (detail -> 'status' ->> 0 = 'confirmed' or detail -> 'status' ->> 1 = 'confirmed'))
          group by booking_id) c) f);
end $$;
revoke all on function public.booking_flags() from public, anon;
grant execute on function public.booking_flags() to authenticated;

-- 4) 예약 기록 한 줄 → 손님 이력 한 줄
create or replace function public.history_add_event(e public.booking_events) returns void
language plpgsql security definer set search_path = public as $$
declare b bookings; a text; t text; st text; was boolean; part text[] := '{}';
begin
  select * into b from bookings where id = e.booking_id;
  if not found then return; end if;
  was := exists (select 1 from booking_events x where x.booking_id = e.booking_id and x.id < e.id and (
           (x.action = 'created' and x.detail ->> 'status' in ('confirmed', 'visited'))
           or (x.action = 'status' and (x.detail -> 'status' ->> 0 = 'confirmed' or x.detail -> 'status' ->> 1 = 'confirmed'))));
  if e.detail ? 'visit_date' then part := part || ('날짜 ' || coalesce(e.detail -> 'visit_date' ->> 0, '-') || ' → ' || coalesce(e.detail -> 'visit_date' ->> 1, '-')); end if;
  if e.detail ? 'visit_time' then part := part || ('시간 ' || coalesce(e.detail -> 'visit_time' ->> 0, '-') || ' → ' || coalesce(e.detail -> 'visit_time' ->> 1, '-')); end if;
  if e.detail ? 'people' then part := part || ('인원 ' || coalesce(e.detail -> 'people' ->> 0, '-') || ' → ' || coalesce(e.detail -> 'people' ->> 1, '-')); end if;
  if e.action = 'created' then
    a := case when e.detail ->> 'status' = 'confirmed' then '예약 확정' when e.detail ->> 'status' = 'visited' then '방문 완료' else '예약 접수' end;
  elsif e.action = 'status' then
    st := e.detail -> 'status' ->> 1;
    a := case st when 'confirmed' then '예약 확정' when 'cancelled' then case when was then '확정 후 취소' else '예약 취소' end
      when 'visited' then '방문 완료' when 'noshow' then '노쇼' when 'rejected' then '업체 불가' when 'reschedule' then '시간 변경 안내'
      when 'shop_ok' then '업체 가능' when 'requested' then '업체 확인 대기' when 'settled' then '정산 완료' end;
    if st = 'cancelled' and coalesce(b.cancel_reason, '') <> '' then t := '사유: ' || b.cancel_reason;
    elsif array_length(part, 1) > 0 then t := array_to_string(part, ' · '); end if;
  elsif e.action = 'edit' and was and array_length(part, 1) > 0 then
    a := '예약 변경'; t := array_to_string(part, ' · ');
  elsif e.action = 'cancel_requested' then a := '손님 취소 요청';
  elsif e.action = 'cancel_denied' then a := '취소 요청 거절';
  elsif e.action = 'sent_to_shop' then a := '업체에 알림';
  end if;
  if a is null then return; end if;
  insert into customer_history (at, actor, action, body, customer_id, booking_id, src)
  values (e.at, e.actor, a, concat_ws(' · ', '예약 ' || b.code, t), b.customer_id, b.id, 'e:' || e.id)
  on conflict (src) do nothing;
end $$;
revoke all on function public.history_add_event(public.booking_events) from public, anon, authenticated;

create or replace function public.history_add_log(l public.customer_logs) returns void
language plpgsql security definer set search_path = public as $$
declare a text;
begin
  if l.kind <> 'crm' then return; end if;
  a := case when l.status = 'inquiry' then '문의중' when l.status = 'booked' then '예약함'
            when l.status = 'cancelled' and l.booking_id is null then '예약 취소' end;
  if a is null then return; end if;
  insert into customer_history (at, actor, action, body, customer_id, booking_id, thread_id, inquiry_id, src)
  values (l.at, coalesce(nullif(l.actor, ''), actor_name()), a, case when l.reason is not null then '사유: ' || l.reason end,
          l.customer_id, l.booking_id, l.thread_id, l.inquiry_id, 'l:' || l.id)
  on conflict (src) do nothing;
end $$;
revoke all on function public.history_add_log(public.customer_logs) from public, anon, authenticated;

-- 이력이 실패해도 예약 · 상담 처리는 막지 않아요
create or replace function public.history_on_event() returns trigger language plpgsql security definer set search_path = public as $$
begin begin perform history_add_event(new); exception when others then raise warning 'history: %', sqlerrm; end; return null; end $$;
drop trigger if exists history_on_event on public.booking_events;
create trigger history_on_event after insert on public.booking_events for each row execute function public.history_on_event();

create or replace function public.history_on_log() returns trigger language plpgsql security definer set search_path = public as $$
begin begin perform history_add_log(new); exception when others then raise warning 'history: %', sqlerrm; end; return null; end $$;
drop trigger if exists history_on_log on public.customer_logs;
create trigger history_on_log after insert on public.customer_logs for each row execute function public.history_on_log();

-- 지금까지의 기록도 이력에 옮겨 적어요 (원래 기록은 그대로 · src 때문에 두 번 안 들어가요)
do $$ declare e public.booking_events; l public.customer_logs;
begin
  for e in select * from public.booking_events order by id loop perform public.history_add_event(e); end loop;
  for l in select * from public.customer_logs where kind = 'crm' order by id loop perform public.history_add_log(l); end loop;
end $$;

-- 5) 손님 한 명의 이력 (문의 시작 시각은 채팅 · 직접 입력 문의에서 읽어 함께 보여 줘요)
create or replace function public.customer_history_list(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = public as $$
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  return (with
    bk as (select id from bookings where customer_id = p_customer),
    th as (select thread_id as id from customer_logs where customer_id = p_customer and thread_id is not null
           union select id from chat_threads where booking_id in (select id from bk)),
    iq as (select inquiry_id as id from customer_logs where customer_id = p_customer and inquiry_id is not null),
    rows as (
      select at, actor, action, body, booking_id, thread_id from customer_history
       where customer_id = p_customer or booking_id in (select id from bk) or thread_id in (select id from th) or inquiry_id in (select id from iq)
      union all
      select min(m.created_at), '손님', '문의', '사이트 채팅', null::uuid, m.thread_id from chat_messages m
       where m.sender = 'guest' and m.thread_id in (select id from th) group by m.thread_id
      union all
      select asked_at, '직접 입력', '문의', '카톡 · 전화 등', null::uuid, null::uuid from inquiries where id in (select id from iq))
    select coalesce(jsonb_agg(to_jsonb(rows) order by at), '[]'::jsonb) from rows);
end $$;
revoke all on function public.customer_history_list(uuid) from public, anon;
grant execute on function public.customer_history_list(uuid) to authenticated;

-- 6) 확정된 예약의 날짜 · 시간 · 인원이 바뀌면 손님 사이트 채팅에 안내
create or replace function public.bookings_changed() returns trigger
language plpgsql security definer set search_path = public as $$
declare l text := coalesce(new.lang, 'ko'); d text; link text := 'https://www.uncleday.com/booking.html?v=2#' || new.customer_token; m text;
begin
  begin
    d := chat_fmt(new);
    m := case l
      when 'en' then '🔁 Your booking has been changed (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E' guest(s)\n' || link
      when 'vi' then '🔁 Lịch hẹn đã được thay đổi (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E' người\n' || link
      else '🔁 예약이 변경됐어요 (' || new.code || E')\n' || coalesce(new.shop_name, '') || ' · ' || d || ' · ' || new.people || E'명\n' || link end;
    perform chat_post_booking(new.id, m);
  exception when others then null;   -- 채팅이 안 돼도 예약 변경은 막지 않아요
  end;
  return null;
end $$;
drop trigger if exists bookings_changed on public.bookings;
create trigger bookings_changed after update of visit_date, visit_time, people on public.bookings for each row
  when (old.status = 'confirmed' and new.status = 'confirmed'
        and (old.visit_date is distinct from new.visit_date or old.visit_time is distinct from new.visit_time or old.people is distinct from new.people))
  execute function public.bookings_changed();

-- ---------------------------------------------------------------
-- 되돌리기 (필요할 때만 · 앞의 '--' 를 지우고 실행)
--  · 먼저 화면도 이전 버전으로 되돌리세요. 예약 · 문의 · 상담 기록은 그대로예요
--  · 쌓인 손님 이력과 문의 '숨김' 표시는 사라져요
-- ---------------------------------------------------------------
-- drop trigger if exists bookings_changed on public.bookings;
-- drop trigger if exists history_on_event on public.booking_events;
-- drop trigger if exists history_on_log on public.customer_logs;
-- drop function if exists public.bookings_changed();
-- drop function if exists public.history_on_event();
-- drop function if exists public.history_on_log();
-- drop function if exists public.history_add_event(public.booking_events);
-- drop function if exists public.history_add_log(public.customer_logs);
-- drop function if exists public.customer_history_list(uuid);
-- drop function if exists public.booking_flags();
-- drop table if exists public.customer_history;
-- drop table if exists public.inq_hidden;
-- 백업이 더 필요 없으면: drop table public.backup_u98;

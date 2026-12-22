-- universe121 · 손님이 채팅에 남긴 이메일 주소를 '고객'에도 기록 (구조만 · 값은 없어요)
--  · 지금까지 이메일은 chat_emails(대화마다 · 직원만 읽기)에만 있었어요 → 고객(customers)에 칸을 만들어 함께 적어 둬요
--  · 채팅 대화가 고객과 이어진 경우(예약관련고객 · 예약 · 상담 반영)에만 적어요. 이어지기 전이면 반영하는 순간에 같이 적어요
--  · 주소를 바꾸면 고객에도 바뀌고(마지막 주소가 남아요), 손님이 메일 수신 거부를 하면 고객에서도 지워요
--  · 답변 안내를 받으려고 남긴 주소예요. '안내 받기(마케팅) 동의'는 바꾸지 않아요
--  · 이력(customer_history)에는 '이메일 기록' 한 줄만 남기고 주소 자체는 적지 않아요
--  · 맨 아래 한 줄(select crm_email_sync …)이 지금까지 받은 주소를 한 번 채워 줘요 · 두 번 실행해도 같아요
--  · 되돌리기는 맨 아래 주석

alter table public.customers add column if not exists email text;
alter table public.customers add column if not exists email_src text;       -- chat = 사이트 채팅 답변 안내용
alter table public.customers add column if not exists email_at timestamptz;

-- 채팅 대화 → 이어진 고객 찾기 (고객 기록에 붙은 대화 → 그 대화의 예약에 붙은 고객)
create or replace function public.crm_thread_customer(p_thread uuid) returns uuid
language plpgsql stable security definer set search_path = public as $$
declare cid uuid;
begin
  select l.customer_id into cid from customer_logs l where l.thread_id = p_thread order by l.id desc limit 1;
  if cid is null then
    select b.customer_id into cid from chat_threads t join bookings b on b.id = t.booking_id where t.id = p_thread;
  end if;
  return cid;
end $$;

-- 대화의 이메일을 고객에 적기
create or replace function public.crm_email_sync(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare em text; cid uuid; old text;
begin
  select email into em from chat_emails where thread_id = p_thread;
  if em is null then return; end if;
  cid := crm_thread_customer(p_thread);
  if cid is null then return; end if;
  select email into old from customers where id = cid;
  if lower(coalesce(old, '')) = lower(em) then return; end if;
  update customers set email = em, email_src = 'chat', email_at = now(), updated_at = now() where id = cid;
  insert into customer_logs (customer_id, kind, body, actor)
  values (cid, 'edit', case when old is null then '이메일 기록 (사이트 채팅 · 답변 안내용 · 안내 받기 동의는 아님)' else '이메일 변경 (사이트 채팅 · 답변 안내용)' end, '시스템');
end $$;

-- 수신 거부 · 삭제 → 고객에서도 지우기 (그 대화에서 받은 주소와 같을 때만)
create or replace function public.crm_email_clear(p_thread uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid;
begin
  cid := crm_thread_customer(p_thread);
  if cid is null then return; end if;
  if exists (select 1 from customers where id = cid and email_src = 'chat' and lower(email) = lower(p_email)) then
    update customers set email = null, email_src = null, email_at = null, updated_at = now() where id = cid;
    insert into customer_logs (customer_id, kind, body, actor) values (cid, 'edit', '이메일 삭제 (손님이 메일 안내를 그만 받기로 함)', '시스템');
  end if;
end $$;

create or replace function public.crm_email_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then perform crm_email_clear(old.thread_id, old.email); return old; end if;
  perform crm_email_sync(new.thread_id); return new;
end $$;
drop trigger if exists crm_email_ins on public.chat_emails;
create trigger crm_email_ins after insert or update of email on public.chat_emails for each row execute function public.crm_email_trg();
drop trigger if exists crm_email_del on public.chat_emails;
create trigger crm_email_del after delete on public.chat_emails for each row execute function public.crm_email_trg();

-- 대화가 고객에 이어지는 순간(반영 · 상담 기록 등) 이미 받아 둔 주소를 함께 적기
create or replace function public.crm_email_log_trg() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  perform crm_email_sync(new.thread_id); return new;
end $$;
drop trigger if exists crm_email_log on public.customer_logs;
create trigger crm_email_log after insert on public.customer_logs for each row when (new.thread_id is not null) execute function public.crm_email_log_trg();

revoke all on function public.crm_thread_customer(uuid), public.crm_email_sync(uuid), public.crm_email_clear(uuid, text), public.crm_email_trg(), public.crm_email_log_trg() from public, anon, authenticated;

-- 지금까지 받은 주소를 한 번 채우기
select public.crm_email_sync(thread_id) from public.chat_emails;

-- 확인용: 고객에 이메일이 적힌 수 (주소는 보여 주지 않아요)
select (select count(*) from public.customers where email is not null) as 이메일_있는_고객,
       (select count(*) from public.chat_emails) as 대화에_남긴_주소;

-- 되돌리기 (필요할 때만):
-- drop trigger if exists crm_email_ins on public.chat_emails; drop trigger if exists crm_email_del on public.chat_emails; drop trigger if exists crm_email_log on public.customer_logs;
-- drop function if exists public.crm_email_trg(), public.crm_email_log_trg(), public.crm_email_sync(uuid), public.crm_email_clear(uuid, text), public.crm_thread_customer(uuid);
-- alter table public.customers drop column if exists email, drop column if exists email_src, drop column if exists email_at;

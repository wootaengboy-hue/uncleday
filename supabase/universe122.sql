-- universe122 · 채팅 이메일 카드에 '할인 · 이벤트 소식 받기(선택)' 동의 + 고객 마케팅 동의에 연결 (구조만 · 값은 없어요)
--  · 손님이 체크박스를 켜고 주소를 남기면 chat_emails 에 동의(promo_ok · 시각)가 남고,
--    이어진 고객의 '안내 동의'(marketing_ok · marketing_at · marketing_src='chat')가 켜져요 (이력에 '마케팅 수신 동의' 한 줄)
--  · 체크하지 않으면 지금처럼 답변 안내용 주소로만 저장돼요 (동의는 안 바뀜)
--  · 이미 받은 주소는 동의 없음으로 시작해요 (옛 주소는 광고에 쓰지 않아요)
--  · 손님이 메일 수신 거부를 하면 그 대화에서 받은 동의도 함께 거둬요 (채팅에서 받은 동의일 때만)
--  · 두 번 실행해도 같아요 · 되돌리기는 맨 아래 주석

alter table public.chat_emails add column if not exists promo_ok boolean not null default false;
alter table public.chat_emails add column if not exists promo_at timestamptz;

-- 손님: 이메일 남기기 (pr = 광고 수신 동의 · 기본 꺼짐)
drop function if exists public.chat_set_email(text, text, text, text);
create or replace function public.chat_set_email(t text default null, bt text default null, em text default null, lg text default null, pr boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare th chat_threads; cur chat_emails; isnew boolean := false; nm text; agree boolean := coalesce(pr, false);
begin
  th := chat_find(t, bt);
  if th.id is null then raise exception '대화를 찾을 수 없어요'; end if;
  em := lower(btrim(coalesce(em, '')));
  if length(em) > 254 or em !~* '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception '이메일 주소를 확인해 주세요'; end if;
  select * into cur from chat_emails where thread_id = th.id;
  if found then
    if cur.email <> em and cur.updated_at > now() - interval '1 minute' then raise exception '잠시 뒤에 다시 바꿔 주세요'; end if;
    if cur.email <> em and cur.changes >= 10 then raise exception '이메일을 너무 자주 바꿨어요'; end if;
    update chat_emails set email = em, lang = coalesce(nullif(left(lg, 8), ''), lang), updated_at = now(), consent_at = now(),
           changes = changes + (case when cur.email <> em then 1 else 0 end),
           promo_ok = promo_ok or agree, promo_at = case when promo_ok then promo_at when agree then now() else promo_at end
     where thread_id = th.id;
  else
    isnew := true;
    insert into chat_emails (thread_id, email, lang, last_mail_msg_id, promo_ok, promo_at)
    values (th.id, em, coalesce(nullif(left(lg, 8), ''), th.lang, 'ko'),
            coalesce((select max(id) from chat_messages where thread_id = th.id and sender = 'admin'), 0),
            agree, case when agree then now() end);
  end if;
  if isnew then
    nm := coalesce(nullif(th.name, ''), '손님');
    begin perform slack_send('chat', '📧 ' || nm || ' 님이 답변 안내 이메일을 남겼어요' || case when agree then ' (소식 받기 동의 ✓)' else '' end || ' (주소는 관리자 화면에서만 보여요)'); exception when others then null; end;
  end if;
  return jsonb_build_object('ok', true);
end $$;
revoke all on function public.chat_set_email(text, text, text, text, boolean) from public;
grant execute on function public.chat_set_email(text, text, text, text, boolean) to anon, authenticated;

-- 대화의 이메일(+동의)을 고객에 적기
create or replace function public.crm_email_sync(p_thread uuid) returns void
language plpgsql security definer set search_path = public as $$
declare ce chat_emails; cid uuid; old text; mk boolean;
begin
  select * into ce from chat_emails where thread_id = p_thread;
  if not found then return; end if;
  cid := crm_thread_customer(p_thread);
  if cid is null then return; end if;
  select email, coalesce(marketing_ok, false) into old, mk from customers where id = cid;
  if lower(coalesce(old, '')) <> lower(ce.email) then
    update customers set email = ce.email, email_src = 'chat', email_at = now(), updated_at = now() where id = cid;
    insert into customer_logs (customer_id, kind, body, actor)
    values (cid, 'edit', case when old is null then '이메일 기록 (사이트 채팅 · 답변 안내용)' else '이메일 변경 (사이트 채팅 · 답변 안내용)' end, '시스템');
  end if;
  if ce.promo_ok and not mk then
    update customers set marketing_ok = true, marketing_at = coalesce(ce.promo_at, now()), marketing_src = 'chat', updated_at = now() where id = cid;
    insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '마케팅 수신 동의 (사이트 채팅에서 손님이 직접 체크)', '시스템');
  end if;
end $$;

-- 수신 거부 · 삭제 → 고객의 이메일과 (채팅에서 받은) 동의도 거둬요
create or replace function public.crm_email_clear(p_thread uuid, p_email text) returns void
language plpgsql security definer set search_path = public as $$
declare cid uuid; c customers;
begin
  cid := crm_thread_customer(p_thread);
  if cid is null then return; end if;
  select * into c from customers where id = cid;
  if c.email_src = 'chat' and lower(coalesce(c.email, '')) = lower(p_email) then
    update customers set email = null, email_src = null, email_at = null, updated_at = now() where id = cid;
    insert into customer_logs (customer_id, kind, body, actor) values (cid, 'edit', '이메일 삭제 (손님이 메일 안내를 그만 받기로 함)', '시스템');
    if coalesce(c.marketing_ok, false) and c.marketing_src = 'chat' then
      update customers set marketing_ok = false, updated_at = now() where id = cid;
      insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '마케팅 수신 동의 철회 (손님이 메일 수신 거부)', '시스템');
    end if;
  end if;
end $$;

drop trigger if exists crm_email_ins on public.chat_emails;
create trigger crm_email_ins after insert or update of email, promo_ok on public.chat_emails for each row execute function public.crm_email_trg();

revoke all on function public.crm_email_sync(uuid), public.crm_email_clear(uuid, text) from public, anon, authenticated;

-- 확인용 (주소는 안 보여 줘요)
select (select count(*) from public.chat_emails) as 대화에_남긴_주소,
       (select count(*) from public.chat_emails where promo_ok) as 소식_받기_동의;

-- 되돌리기 (필요할 때만):
-- drop function if exists public.chat_set_email(text, text, text, text, boolean);
-- (그다음 universe119.sql 의 chat_set_email 정의를 다시 실행 · universe121.sql 의 crm_email_sync · crm_email_clear 도 다시 실행)
-- alter table public.chat_emails drop column if exists promo_ok, drop column if exists promo_at;

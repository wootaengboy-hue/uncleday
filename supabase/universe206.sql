-- universe206 · 문의 · 고객에 '접속 국가' · '손님이 말한 국적' · '손님 언어' 저장 (MCP · 관리자 화면)
--  · IP 주소는 저장하지 않아요 (두 글자 국가 코드만) · 손님 이름 · 연락처 없음 · 값이 없으면 비어 있어요
--  · inquiries.country = 접속 국가(관리자가 고르거나 MCP 가 넣은 값) · inquiries.nationality = 손님이 직접 말한 국적 · inquiries.lang = 손님 언어
--  · customers.country / nationality (lang 은 예전부터 있음) — 예약관련고객 반영 때 연결된 문의 · 채팅에서 빈 칸만 채워요 (사람이 넣은 값은 안 덮어요)
--  · mcp_add_inquiry 는 country · nationality · lang 도 받아요 (없으면 예전처럼)
-- 실행 전 백업: 아래 함수 정의를 settings.backup_u206 에 한 번만 저장해요 · 두 번 실행해도 안전해요
insert into public.settings (key, value)
select 'backup_u206', jsonb_build_object('mcp_add_inquiry', pg_get_functiondef('public.mcp_add_inquiry(jsonb)'::regprocedure))
where not exists (select 1 from public.settings where key = 'backup_u206');

alter table public.inquiries add column if not exists nationality text check (nationality is null or nationality ~ '^[A-Z]{2}$');
alter table public.inquiries add column if not exists lang text check (lang is null or lang ~ '^[a-z]{2}(-[a-z]{2,4})?$');
alter table public.customers add column if not exists country text check (country is null or country ~ '^[A-Z]{2}$');
alter table public.customers add column if not exists nationality text check (nationality is null or nationality ~ '^[A-Z]{2}$');

create or replace function public.mcp_add_inquiry(p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare k text; v uuid; cc text := upper(nullif(btrim(p ->> 'country'), '')); nat text := upper(nullif(btrim(p ->> 'nationality'), '')); lg text := lower(nullif(btrim(p ->> 'lang'), '')); ch text := coalesce(nullif(p ->> 'channel', ''), 'kakao'); ct text;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform mcp_rate('write');
  if ch not in ('kakao', 'zalo', 'whatsapp', 'line', 'instagram', 'facebook', 'phone', 'email', 'visit', 'other') then raise exception '채널을 확인해 주세요'; end if;
  if coalesce(btrim(p ->> 'body'), '') = '' then raise exception '문의 내용 요약이 필요해요'; end if;
  k := md5(ch || '|' || lower(coalesce(btrim(p ->> 'name'), '')) || '|' || coalesce(left(btrim(p ->> 'body'), 200), '') || '|' || to_char(coalesce((p ->> 'asked_at')::timestamptz, now()) at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM-DD'));
  if cc is not null and cc !~ '^[A-Z]{2}$' then raise exception '접속 국가는 두 글자 코드로 적어 주세요'; end if;
  if nat is not null and nat !~ '^[A-Z]{2}$' then raise exception '국적은 두 글자 코드로 적어 주세요'; end if;
  if lg is not null and lg !~ '^[a-z]{2}(-[a-z]{2,4})?$' then raise exception '언어는 ko · en · ja 처럼 적어 주세요'; end if;
  select id into v from inquiries where mcp_key = k;
  if v is not null then return jsonb_build_object('id', v, 'duplicate', true); end if;
  ct := case when coalesce(btrim(p ->> 'contact_id'), '') = '' then null else coalesce(nullif(btrim(p ->> 'contact_app'), ''), 'Contact') || ': ' || btrim(p ->> 'contact_id') end;
  insert into inquiries (channel, asked_at, name, contact, shop_id, topics, body, wish_date, wish_people, wish_menu, mcp_key, country, nationality, lang)
  values (ch, coalesce((p ->> 'asked_at')::timestamptz, now()), left(nullif(btrim(p ->> 'name'), ''), 100), left(ct, 200), nullif(p ->> 'shop_id', ''),
          coalesce(array(select jsonb_array_elements_text(p -> 'topics')), '{}'), left(btrim(p ->> 'body'), 4000),
          nullif(p ->> 'wish_date', '')::date, nullif(p ->> 'wish_people', '')::int, left(nullif(p ->> 'wish_menu', ''), 120), k, cc, nat, lg)
  returning id into v;
  perform mcp_audit_w('write:add_inquiry', v::text, null, jsonb_build_object('id', v));
  return jsonb_build_object('id', v, 'duplicate', false);
end $$;

-- 고객 기록이 문의 · 채팅에 연결될 때, 고객 카드의 빈 국가 · 국적 · 언어 칸만 채워요 (사람이 넣은 값은 그대로)
create or replace function public.crm_geo_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare c text; n text; l text;
begin
  if new.customer_id is null then return new; end if;
  if new.inquiry_id is not null then
    select i.country, i.nationality, i.lang into c, n, l from inquiries i where i.id = new.inquiry_id;
  end if;
  if c is null and new.thread_id is not null then
    select t.country into c from chat_threads t where t.id = new.thread_id and t.country <> 'ZZ';
  end if;
  if c is null and n is null and l is null then return new; end if;
  update customers u set country = coalesce(u.country, c), nationality = coalesce(u.nationality, n), lang = coalesce(u.lang, l)
   where u.id = new.customer_id and (u.country is null and c is not null or u.nationality is null and n is not null or u.lang is null and l is not null);
  return new;
end $$;
drop trigger if exists crm_geo_sync on public.customer_logs;
create trigger crm_geo_sync after insert on public.customer_logs for each row execute function public.crm_geo_sync();

-- 이미 연결된 고객도 한 번 채워요 (빈 칸만)
update public.customers u set country = coalesce(u.country, x.c), nationality = coalesce(u.nationality, x.n), lang = coalesce(u.lang, x.l)
from (
  select distinct on (l.customer_id) l.customer_id, i.country c, i.nationality n, i.lang l
    from public.customer_logs l join public.inquiries i on i.id = l.inquiry_id
   where i.country is not null or i.nationality is not null or i.lang is not null
   order by l.customer_id, l.at desc
) x
where u.id = x.customer_id and (u.country is null and x.c is not null or u.nationality is null and x.n is not null or u.lang is null and x.l is not null);

-- 실행 결과 (한 줄): 칸 3/3 · 고객 칸 2/2 · 함수 OK
select (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'inquiries' and column_name in ('nationality', 'lang')) as inquiry_cols,
       (select count(*) from information_schema.columns where table_schema = 'public' and table_name = 'customers' and column_name in ('country', 'nationality')) as customer_cols,
       (select count(*) from pg_trigger where tgname = 'crm_geo_sync') as trigger_ok,
       (select count(*) from public.settings where key = 'backup_u206') as backup;

-- ===== 되돌리기 =====
--   drop trigger if exists crm_geo_sync on public.customer_logs; drop function if exists public.crm_geo_sync();
--   (이전 mcp_add_inquiry) select value ->> 'mcp_add_inquiry' from settings where key = 'backup_u206';  -- 나온 글을 실행
--   alter table public.inquiries drop column if exists nationality, drop column if exists lang;
--   alter table public.customers drop column if exists country, drop column if exists nationality;

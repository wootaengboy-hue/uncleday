-- universe181: 연락처 없는 손님도 같은 손님으로 이어 가기 · 연락처 나중에 채우기 · 손님 합치기
-- 하는 일 (함수와 트리거만 다시 정의해요 · 표 · 값은 안 바꿔요 · 연락처 · 개인정보 없음):
--   ① bookings_crm 트리거: 연락처 없이 만든 임시 손님(키가 chat: bk: inq: 로 시작)의 예약에 연락처가 생기면
--      그 손님을 진짜 손님으로 바꾸거나, 같은 연락처의 손님이 이미 있으면 그 손님에게 합쳐요 (예전에는 새 손님이 따로 생겼어요)
--      연락처가 비어 있고 customer_id 가 이미 들어 있으면 그대로 둬요 (예전과 같아요 → '이 손님으로 새 예약'이 이걸 써요)
--   ② crm_merge: 합칠 때 손님 이력(customer_history)과 이메일도 함께 옮겨요 (예전에는 이력이 빠졌어요) · 안에서만 쓰는 함수
--   ③ crm_set_contact(손님, 연락처, 합치기): 고객 상세에서 연락처 입력 · 같은 연락처의 다른 손님이 있으면 {conflict:true} 로 알려 주고
--      합치기=true 로 다시 부르면 그 손님에게 합쳐요 (관리자만)
--   ④ crm_merge_customers(합칠 손님, 남길 손님): 고객 상세의 '다른 손님과 합치기' (관리자만 · 테스트 손님과 실제 손님은 거절)
-- 두 번 실행해도 같아요 · 백업 필요 없음(값을 안 바꿔요) · 되돌리기는 파일 끝
-- 순서: 이 SQL 실행 → 사이트 새로고침 (안 돌려도 새 예약은 화면 쪽에서 customer_id 를 넣어 같은 손님으로 묶여요)

create or replace function public.crm_merge(ref_id uuid, cid uuid) returns void language plpgsql security definer set search_path = public as $$
begin
  if ref_id is null or cid is null or ref_id = cid then return; end if;
  update customer_logs set customer_id = cid where customer_id = ref_id;
  update coupons set customer_id = cid where customer_id = ref_id;
  update bookings set customer_id = cid where customer_id = ref_id;
  update customer_history set customer_id = cid where customer_id = ref_id;
  -- 임시 손님 카드에 적어 둔 태그 · 메모 · 안내 동의 · 이메일도 옮겨요 (테스트 표시는 옮기지 않아요)
  update customers c set tags = array(select distinct unnest(c.tags || t.tags)),
    memo = nullif(concat_ws(E'\n', c.memo, t.memo), ''),
    marketing_ok = c.marketing_ok or t.marketing_ok,
    marketing_at = case when c.marketing_ok then c.marketing_at else t.marketing_at end,
    marketing_src = case when c.marketing_ok then c.marketing_src else t.marketing_src end,
    name = coalesce(c.name, t.name),
    first_at = least(c.first_at, t.first_at), last_at = greatest(c.last_at, t.last_at)
  from customers t where c.id = cid and t.id = ref_id;
  if exists (select 1 from information_schema.columns where table_schema = 'public' and table_name = 'customers' and column_name = 'email') then
    execute 'update customers c set email = t.email, email_src = t.email_src, email_at = t.email_at from customers t where c.id = $1 and t.id = $2 and c.email is null and t.email is not null' using cid, ref_id;
  end if;
  delete from customers where id = ref_id;
end $$;
revoke all on function public.crm_merge(uuid, uuid) from public, anon, authenticated;

create or replace function public.bookings_crm() returns trigger
language plpgsql security definer set search_path = public as $$
declare k text; cid uuid; tc customers; ex uuid;
begin
  k := contact_key(new.contact);
  if k is null then return new; end if;   -- 연락처가 없으면 같은 사람인지 알 수 없어서 새로 묶지 않아요 (customer_id 가 이미 있으면 그대로)
  -- 연락처 없이 만든 임시 손님의 예약에 연락처가 생기면: 그 손님을 진짜 손님으로 바꾸거나, 같은 연락처의 손님이 있으면 합쳐요
  if new.customer_id is not null then
    select * into tc from customers where id = new.customer_id;
    if found and tc.key ~ '^(chat|bk|inq):' then
      select id into ex from customers where key = k;
      if ex is null then update customers set key = k, contact = new.contact where id = tc.id; end if;   -- 같은 연락처의 손님이 있으면 아래 AFTER 트리거가 합쳐요
    end if;
  end if;
  -- 연락처 없이 'CRM에 반영'해 둔 예약에 연락처가 생기면 그 손님을 이어 써요
  update customers set key = k, contact = new.contact where key = 'bk:' || new.code and not exists (select 1 from customers where key = k);
  insert into customers (key, name, contact, lang, first_at, last_at)
  values (k, nullif(btrim(new.customer_name), ''), new.contact, new.lang, coalesce(new.created_at, now()), coalesce(new.created_at, now()))
  on conflict (key) do update set
    name = coalesce(customers.name, excluded.name), contact = excluded.contact, lang = coalesce(excluded.lang, customers.lang),
    first_at = least(customers.first_at, excluded.first_at), last_at = greatest(customers.last_at, excluded.last_at),
    hidden_at = case when tg_op = 'INSERT' then null else customers.hidden_at end, updated_at = now()
  returning id into cid;
  new.customer_id := cid;
  if new.marketing_ok and (tg_op = 'INSERT' or not coalesce(old.marketing_ok, false)) then
    update customers set marketing_ok = true, marketing_at = now(), marketing_src = '예약 ' || coalesce(new.code, '') where id = cid and not marketing_ok;
    if found then insert into customer_logs (customer_id, kind, body, actor) values (cid, 'consent', '쿠폰·이벤트 안내 받기에 동의 (예약 ' || coalesce(new.code, '') || ')', '손님'); end if;
  end if;
  return new;
end $$;

-- 같은 연락처의 손님이 이미 있으면: 예약은 그 손님으로 옮겨 가고, 남은 임시 손님은 여기서 합쳐요
-- (BEFORE 트리거 안에서는 지금 고치는 예약 줄을 또 고칠 수 없어서 AFTER 로 따로 해요 · contact 가 바뀔 때만 → 합치는 중의 customer_id 변경은 다시 부르지 않아요)
create or replace function public.bookings_crm_after() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.customer_id is not null and new.customer_id is not null and old.customer_id <> new.customer_id
     and exists (select 1 from customers where id = old.customer_id and key ~ '^(chat|bk|inq):') then
    perform crm_merge(old.customer_id, new.customer_id);
  end if;
  return null;
end $$;
drop trigger if exists bookings_crm_after on public.bookings;
create trigger bookings_crm_after after update of contact on public.bookings
  for each row when (old.customer_id is distinct from new.customer_id) execute function public.bookings_crm_after();

create or replace function public.crm_set_contact(p_cid uuid, p_contact text, p_merge boolean default false) returns jsonb
language plpgsql security definer set search_path = public as $$
declare c customers; k text; o customers; ct text := nullif(btrim(coalesce(p_contact, '')), '');
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into c from customers where id = p_cid;
  if not found then raise exception '손님을 찾을 수 없어요'; end if;
  if ct is null or length(ct) > 200 then raise exception '연락처를 적어 주세요 (200자 이하)'; end if;
  k := contact_key(ct);
  if k is null then raise exception '연락처를 읽을 수 없어요'; end if;
  if c.key = k then
    update customers set contact = ct, updated_at = now() where id = c.id;
    return jsonb_build_object('ok', true, 'id', c.id);
  end if;
  select * into o from customers where key = k and id <> c.id;
  if found then
    if o.is_test is distinct from c.is_test then raise exception '테스트 손님과 실제 손님은 합칠 수 없어요'; end if;
    if not coalesce(p_merge, false) then
      return jsonb_build_object('conflict', true, 'other_id', o.id, 'other_name', coalesce(o.name, ''));
    end if;
    perform crm_merge(c.id, o.id);
    update customers set contact = ct, updated_at = now() where id = o.id;
    insert into customer_logs (customer_id, kind, body, actor) values (o.id, 'note', '연락처를 적으면서 같은 연락처의 손님 기록과 합쳤어요', '관리자');
    return jsonb_build_object('ok', true, 'id', o.id, 'merged', true);
  end if;
  update customers set key = k, contact = ct, updated_at = now() where id = c.id;
  insert into customer_logs (customer_id, kind, body, actor) values (c.id, 'note', case when c.key ~ '^(chat|bk|inq):' then '연락처를 적었어요' else '연락처를 바꿨어요' end, '관리자');
  return jsonb_build_object('ok', true, 'id', c.id);
end $$;
revoke all on function public.crm_set_contact(uuid, text, boolean) from public, anon;
grant execute on function public.crm_set_contact(uuid, text, boolean) to authenticated;

create or replace function public.crm_merge_customers(p_from uuid, p_into uuid) returns jsonb
language plpgsql security definer set search_path = public as $$
declare f customers; t customers;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_from is null or p_into is null or p_from = p_into then raise exception '서로 다른 손님 두 명을 골라 주세요'; end if;
  select * into f from customers where id = p_from; if not found then raise exception '합칠 손님을 찾을 수 없어요'; end if;
  select * into t from customers where id = p_into; if not found then raise exception '남길 손님을 찾을 수 없어요'; end if;
  if f.is_test is distinct from t.is_test then raise exception '테스트 손님과 실제 손님은 합칠 수 없어요'; end if;
  perform crm_merge(f.id, t.id);
  -- 남길 손님에게 연락처가 없었으면 합친 손님의 연락처를 이어받아요 (임시 열쇠 → 진짜 열쇠)
  if t.key ~ '^(chat|bk|inq):' and f.key !~ '^(chat|bk|inq):' then
    update customers set key = f.key, contact = coalesce(f.contact, contact), updated_at = now() where id = t.id;
  end if;
  insert into customer_logs (customer_id, kind, body, actor) values (t.id, 'note', '다른 손님 기록과 합쳤어요', '관리자');
  return jsonb_build_object('ok', true, 'id', t.id);
end $$;
revoke all on function public.crm_merge_customers(uuid, uuid) from public, anon;
grant execute on function public.crm_merge_customers(uuid, uuid) to authenticated;

-- 되돌리기: crm_set_contact · crm_merge_customers 는 drop function 으로 지우고,
--   트리거 bookings_crm_after 는 drop trigger / drop function 으로 지우고,
--   crm_merge 는 universe97.sql(28~43줄) · bookings_crm 은 universe96.sql(37~58줄) 정의를 다시 실행해요

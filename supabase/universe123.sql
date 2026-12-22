-- universe123 · 예약 확정할 때 '등록하지 않은 업체'도 이름만 적어서 확정할 수 있게 (구조만 · 값은 없어요)
--  · crm_confirm_new(예약관련 손님 → 예약 확정) 가 업체 ID 가 비어 있어도 업체 이름(shop_name)이 있으면 받아요 (shop_id 는 비워 둠 · 예약 표는 원래 업체 없이도 저장돼요)
--  · 같은 손님 · 같은 업체 · 같은 날짜 · 시간 예약을 다시 쓰는 규칙은 업체 이름이 같을 때 똑같이 적용돼요
--  · 그 밖의 동작은 universe97 과 같아요 · 두 번 실행해도 같아요
--  · 되돌리기: universe97.sql 의 crm_confirm_new 정의를 다시 실행하면 돼요

create or replace function public.crm_confirm_new(p_log bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l customer_logs; c customers; b bookings; k text; other uuid;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform pg_advisory_xact_lock(hashtext('crm_reflect'));
  select * into l from customer_logs where id = p_log and kind = 'crm' for update;
  if not found then raise exception '반영 기록을 찾을 수 없어요'; end if;
  if l.booking_id is not null then
    select * into b from bookings where id = l.booking_id;
    if found and b.status <> 'cancelled' then return jsonb_build_object('id', b.id, 'code', b.code, 'created', false); end if;
  end if;
  select * into c from customers where id = l.customer_id;
  if (coalesce(p ->> 'shop_id', '') = '' and coalesce(btrim(p ->> 'shop_name'), '') = '') or coalesce(p ->> 'visit_date', '') = '' or coalesce(p ->> 'customer_name', '') = '' then
    raise exception '업체 · 날짜 · 손님 이름이 필요해요';
  end if;
  -- 같은 손님 · 같은 업체 · 같은 날짜와 시간 예약이 이미 있으면 그 예약을 써요
  select * into b from bookings where customer_id = c.id and (shop_id = nullif(p ->> 'shop_id', '') or (nullif(p ->> 'shop_id', '') is null and shop_id is null and shop_name = btrim(p ->> 'shop_name'))) and visit_date = (p ->> 'visit_date')::date
    and coalesce(visit_time, '') = coalesce(p ->> 'visit_time', '') and status not in ('cancelled', 'rejected', 'noshow') limit 1;
  if found then
    if b.status in ('requested', 'shop_ok', 'reschedule') then update bookings set status = 'confirmed' where id = b.id returning * into b; end if;
    update customer_logs set booking_id = b.id where id = l.id;
    return jsonb_build_object('id', b.id, 'code', b.code, 'created', false);
  end if;
  -- 연락처를 지금 처음 적었다면 임시 손님의 열쇠를 먼저 바꿔 둬요
  k := contact_key(p ->> 'contact');
  if k is not null and c.key ~ '^(chat|bk|inq):' and not exists (select 1 from customers where key = k) then
    update customers set key = k, contact = p ->> 'contact' where id = c.id;
  end if;
  perform set_config('app.chat_thread', coalesce(l.thread_id::text, ''), true);
  insert into bookings (shop_id, shop_name, menu_name, menu_min, unit_price, people, list_price, visit_date, visit_time,
                        customer_name, contact, note, lang, source, status, commission_rate)
  values (nullif(p ->> 'shop_id', ''), btrim(p ->> 'shop_name'), p ->> 'menu_name', (p ->> 'menu_min')::int, (p ->> 'unit_price')::bigint,
    greatest(1, coalesce((p ->> 'people')::int, 1)), (p ->> 'list_price')::bigint, (p ->> 'visit_date')::date, nullif(p ->> 'visit_time', ''),
    p ->> 'customer_name', coalesce(p ->> 'contact', ''), p ->> 'note', coalesce(nullif(p ->> 'lang', ''), 'ko'), coalesce(nullif(p ->> 'source', ''), 'etc'),
    'confirmed', coalesce((p ->> 'commission_rate')::numeric, 0))
  returning * into b;
  perform set_config('app.chat_thread', '', true);
  -- 예약은 이 손님 카드에 묶어요 (연락처로 자동 연결된 카드가 다르면 한 장으로 합쳐요)
  select customer_id into other from bookings where id = b.id;
  if other is null then
    update bookings set customer_id = c.id where id = b.id;
  elsif other <> c.id then
    if (select key from customers where id = c.id) ~ '^(chat|bk|inq):' then
      perform crm_merge(c.id, other);
    elsif not exists (select 1 from bookings where customer_id = other and id <> b.id)
      and not exists (select 1 from customer_logs where customer_id = other and kind <> 'consent') then
      perform crm_merge(other, c.id);                       -- 방금 이 예약 때문에 생긴 빈 카드
    else
      update bookings set customer_id = c.id where id = b.id;
    end if;
  end if;
  update customer_logs set booking_id = b.id, body = body || E'\n예약 확정 · ' || b.code where id = l.id;
  if l.inquiry_id is not null then update inquiries set booking_code = b.code, result = 'book', updated_at = now() where id = l.inquiry_id; end if;
  return jsonb_build_object('id', b.id, 'code', b.code, 'created', true);
end $$;
revoke all on function public.crm_confirm_new(bigint, jsonb) from public, anon;
grant execute on function public.crm_confirm_new(bigint, jsonb) to authenticated;

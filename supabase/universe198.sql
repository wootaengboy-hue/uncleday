-- universe198 · 카톡 · 전화로 받은 예약을 '업체 확인 먼저'로 접수할 수 있게 (구조만 · 값은 없어요)
--  · crm_confirm_new 가 p.status = 'requested' 를 받으면 '접수(업체 확인 전)' 상태로 예약을 만들어요 (기본은 예전처럼 '확정')
--  · 접수로 만들 때는 이미 있던 접수 예약을 확정으로 올리지 않고, 고객 기록에 '업체 확인 요청 · 예약번호' 한 줄만 적어요
--  · 그 뒤는 사이트 예약과 같아요: 예약 상세 '📨 업체에 확인 요청 보내기' → 업체가 수락하면 확정
--  · 두 번 실행해도 같아요 · 백업 없음(함수만 바꿈)
--  · 되돌리기: universe123.sql 의 crm_confirm_new 정의를 다시 실행하면 돼요

create or replace function public.crm_confirm_new(p_log bigint, p jsonb) returns jsonb
language plpgsql security definer set search_path = public as $$
declare l customer_logs; c customers; b bookings; k text; other uuid; ask boolean := coalesce(p ->> 'status', '') = 'requested';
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
    if not ask and b.status in ('requested', 'shop_ok', 'reschedule') then update bookings set status = 'confirmed' where id = b.id returning * into b; end if;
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
    case when ask then 'requested' else 'confirmed' end, coalesce((p ->> 'commission_rate')::numeric, 0))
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
  update customer_logs set booking_id = b.id, body = body || E'\n' || case when ask then '업체 확인 요청 · ' else '예약 확정 · ' end || b.code where id = l.id;
  if l.inquiry_id is not null then update inquiries set booking_code = b.code, result = 'book', updated_at = now() where id = l.inquiry_id; end if;
  return jsonb_build_object('id', b.id, 'code', b.code, 'created', true);
end $$;
revoke all on function public.crm_confirm_new(bigint, jsonb) from public, anon;
grant execute on function public.crm_confirm_new(bigint, jsonb) to authenticated;

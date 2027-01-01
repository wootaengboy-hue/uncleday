-- universe204: Claude 연결(MCP) '열린 문의 · 예약' 목록에서 🧪 테스트 예약 제외
-- 바꾸는 것: 함수 mcp_open_cases() 하나만 (같은 이름 · 같은 반환 모양 · 표는 건드리지 않아요 · 권한은 그대로 유지돼요)
-- 규칙: 예약의 test_on / test_off 기록 중 가장 나중 것이 test_on 이면 목록에서 뺍니다 (문의 쪽은 원래 is_test 로 거르고 있어요).
-- 두 번 실행해도 안전해요 (create or replace). 연락처 · 개인정보는 들어 있지 않아요.
-- 선행: universe201 (mcp_open_cases 가 있어야 해요)

-- ===== 백업: 실행 전(universe201)의 함수 정의 =====
-- create or replace function public.mcp_open_cases() returns table (kind text, id text, shop_id text, label text, state text, wish_date date, people int, owner_name text, last_reply text, at timestamptz)
-- language sql stable security definer set search_path = public as $$
--   select * from (
--     select 'inquiry'::text, i.id::text, i.shop_id, left(coalesce(i.name, '이름 없음') || ' · ' || coalesce(i.wish_menu, left(i.body, 40)), 80),
--            case when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' and v.reply = 'ok') then '업체 가능'
--                 when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'sent') then '업체 확인 중' else '문의중' end,
--            i.wish_date, i.wish_people, o.owner_name,
--            (select v.reply from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' order by v.at desc limit 1), i.asked_at
--     from inquiries i left join shop_contact_owner o on o.shop_id = i.shop_id
--     where public.is_admin() and i.asked_at > now() - interval '30 days' and i.booking_code is null and coalesce(i.result, 'only') <> 'book' and not coalesce(i.is_test, false)
--     union all
--     select 'booking', b.code, b.shop_id, left(coalesce(b.customer_name, '') || ' · ' || coalesce(b.menu_name, ''), 80),
--            case b.status when 'requested' then '업체 확인 전' when 'shop_ok' then '업체 확인됨' else '시간 변경 안내' end,
--            b.visit_date, b.people, o.owner_name, null, b.created_at
--     from bookings b left join shop_contact_owner o on o.shop_id = b.shop_id
--     where public.is_admin() and b.status in ('requested', 'shop_ok', 'reschedule')
--   ) q order by 10 desc limit 50
-- $$;
-- ===== 백업 끝 =====

create or replace function public.mcp_open_cases() returns table (kind text, id text, shop_id text, label text, state text, wish_date date, people int, owner_name text, last_reply text, at timestamptz)
language sql stable security definer set search_path = public as $$
  select * from (
    select 'inquiry'::text, i.id::text, i.shop_id, left(coalesce(i.name, '이름 없음') || ' · ' || coalesce(i.wish_menu, left(i.body, 40)), 80),
           case when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' and v.reply = 'ok') then '업체 가능'
                when exists (select 1 from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'sent') then '업체 확인 중' else '문의중' end,
           i.wish_date, i.wish_people, o.owner_name,
           (select v.reply from vendor_contacts v where v.inquiry_id = i.id and v.kind = 'reply' order by v.at desc limit 1), i.asked_at
    from inquiries i left join shop_contact_owner o on o.shop_id = i.shop_id
    where public.is_admin() and i.asked_at > now() - interval '30 days' and i.booking_code is null and coalesce(i.result, 'only') <> 'book' and not coalesce(i.is_test, false)
    union all
    select 'booking', b.code, b.shop_id, left(coalesce(b.customer_name, '') || ' · ' || coalesce(b.menu_name, ''), 80),
           case b.status when 'requested' then '업체 확인 전' when 'shop_ok' then '업체 확인됨' else '시간 변경 안내' end,
           b.visit_date, b.people, o.owner_name, null, b.created_at
    from bookings b left join shop_contact_owner o on o.shop_id = b.shop_id
    where public.is_admin() and b.status in ('requested', 'shop_ok', 'reschedule')
      -- 🧪 테스트 예약 제외: booking_events 의 test_on / test_off 중 가장 나중 것이 test_on 인 예약
      and coalesce((select e.action from booking_events e where e.booking_id = b.id and e.action in ('test_on', 'test_off') order by e.id desc limit 1), '') <> 'test_on'
  ) q order by 10 desc limit 50
$$;

-- ===== 되돌리기: 위 '백업' 주석의 정의를 주석 기호(-- )만 지우고 실행하면 universe201 의 정의로 돌아가요 =====

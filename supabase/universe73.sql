-- ===============================================================
-- universe73: 🔧 참 스파 다낭 (2호점)에 1호점 정보가 들어간 것 되돌리기 (2026-11-29)
--  원인: universe72 에서 두 지점의 홈페이지 링크를 똑같이(charmspagrand.com/kr/) 넣었어요.
--        2호점 검수에서 [가져오기]를 누르면 그 홈페이지(1호점 그랜드 소개 · 36 Thái Phiên)를 읽어 와서
--        주소 · 영업시간 · 메뉴가 1호점 것으로 채워졌어요.
--  고침: ① 2호점 링크를 2호점 전용(Klook 2호점 상품 · 2호점 페이스북)으로 바꿔요
--        ② 2호점 '모아 온 정보'와 검수 초안을 2호점 것으로 되돌려요
--        ③ 손님 화면 정보에 1호점 주소(Thái Phiên)나 1호점 메뉴가 들어가 있으면 2호점 것으로 되돌려요
--           (대표 사진 · 공개 여부 · 직접 넣은 다른 값은 그대로)
--  ⚠️ 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================

-- 0) 지금 상태 확인 (고치기 전)
select id, published, data->'name'->>'ko' as name, data->'address'->>'ko' as address, data->>'open' as open, jsonb_array_length(coalesce(data->'menu','[]')) as menus
  from public.shops where id = 'charm-spa-danang';

-- 1) 백업 (처음 한 번만)
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u73', jsonb_build_object('data', s.data, 'web', src.web, 'crawled', src.crawled - 'before_u73'))
  from public.shops s
 where s.id = src.shop_id and s.id = 'charm-spa-danang' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u73');

-- 2) 2호점 전용 링크 · 모아 온 정보 되돌리기 · 낡은 초안 지우기
update public.shop_sources
   set web = 'https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/',
       fb = 'https://www.facebook.com/charmspadanang', review = 'todo', updated_at = now(),
       crawled = (coalesce(crawled, '{}'::jsonb) - 'draft' - 'phone' - 'deals') || $j${
         "hours": "확인 필요",
         "address": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng",
         "menu": [
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 60, "price": ""},
           {"name": "Deep Tissue Body Massage", "name_ko": "딥티슈 마사지", "minutes": 90, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 60, "price": ""},
           {"name": "Herbal & Hot Stone Body Massage", "name_ko": "허브 · 핫스톤 마사지", "minutes": 90, "price": ""},
           {"name": "Foot Massage", "name_ko": "발 마사지", "minutes": 60, "price": ""},
           {"name": "Dermalogica Facial", "name_ko": "페이셜 (더말로지카)", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드스파 샴푸", "minutes": 60, "price": ""},
           {"name": "Hair Wash", "name_ko": "헤드스파 샴푸", "minutes": 90, "price": ""}],
         "features": ["2013년 첫 지점", "서비스룸 5개 · 침대 15 · 발 마사지 의자 3", "가족 마사지룸", "한 시장 · 한강 근처"],
         "src": ["https://www.klook.com/vi/activity/155424-charm-spa-massage-nguyen-chi-thanh-street-in-da-nang/", "https://charmspagrand.com/kr/charm-spa-grand-da-nang.html (지점 2 소개 부분)"],
         "note_u72": "⚠️ 공식 홈페이지(charmspagrand.com)는 1호점 그랜드 소개라 여기서 가져오면 1호점 정보가 섞여요 · 2호점 가격 · 영업시간은 가게에 확인 (가격표 사진 → 📋 붙여넣기)"
       }$j$::jsonb
 where shop_id = 'charm-spa-danang';

-- 3) 손님 화면 정보: 1호점 주소 · 1호점 이름 · 1호점 메뉴가 들어가 있으면 2호점 것으로
update public.shops
   set data = data || jsonb_build_object(
         'name', '{"ko": "참 스파 다낭 (2호점)", "en": "Charm Spa Da Nang (Nguyen Chi Thanh)", "vi": "Charm Spa Đà Nẵng (Nguyễn Chí Thanh)"}'::jsonb,
         'address', '{"ko": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng", "en": "283 Nguyen Chi Thanh, Hai Chau, Da Nang", "vi": "283 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng"}'::jsonb,
         'geo', '[16.0688, 108.2209]'::jsonb, 'geoApprox', true, 'open', '', 'close', '')
 where id = 'charm-spa-danang'
   and (data->'address'->>'ko' ilike '%Thái Phiên%' or data->'address'->>'ko' ilike '%Thai Phien%' or data->'name'->>'ko' ilike '%그랜드%' or data->'name'->>'en' ilike '%grand%');
update public.shops
   set data = data || jsonb_build_object('menu', $j$[
     {"min": 60, "price": 0, "orig": "Deep Tissue Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
     {"min": 90, "price": 0, "orig": "Deep Tissue Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "딥티슈 마사지", "en": "Deep tissue massage", "vi": "Massage mô sâu"}},
     {"min": 60, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
     {"min": 90, "price": 0, "orig": "Herbal & Hot Stone Body Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "허브 · 핫스톤 마사지", "en": "Herbal & hot stone massage", "vi": "Massage thảo dược & đá nóng"}},
     {"min": 60, "price": 0, "orig": "Foot Massage", "sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "name": {"ko": "발 마사지", "en": "Foot massage", "vi": "Massage chân"}},
     {"min": 60, "price": 0, "orig": "Dermalogica Facial", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "페이셜 (더말로지카)", "en": "Facial (Dermalogica)", "vi": "Chăm sóc da mặt (Dermalogica)"}},
     {"min": 60, "price": 0, "orig": "Hair Wash", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "헤드스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}},
     {"min": 90, "price": 0, "orig": "Hair Wash", "sec": {"ko": "헤드스파 · 페이셜", "en": "Head spa & facial", "vi": "Gội đầu & chăm sóc da"}, "name": {"ko": "헤드스파 샴푸", "en": "Head spa hair wash", "vi": "Gội đầu dưỡng sinh"}}
   ]$j$::jsonb)
 where id = 'charm-spa-danang'
   and exists (select 1 from jsonb_array_elements(coalesce(data->'menu', '[]')) m
                where m->>'orig' in ('Swedish Therapy', 'Aroma Therapy', 'Thai Therapy', 'Bamboo Cane', 'Pregnant Lady', 'Traditional (Lotion/Aloe Vera)')
                   or m->'name'->>'ko' ilike any (array['%스웨디시%', '%아로마%', '%타이%', '%대나무%', '%임산부%']));

-- 4) 확인 (고친 뒤)
select id, published, data->'name'->>'ko' as name, data->'address'->>'ko' as address, jsonb_array_length(coalesce(data->'menu','[]')) as menus,
       (select web from public.shop_sources where shop_id = 'charm-spa-danang') as web
  from public.shops where id = 'charm-spa-danang';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = src.crawled->'before_u73'->'data' from public.shop_sources src where src.shop_id = s.id and s.id = 'charm-spa-danang' and src.crawled ? 'before_u73';

-- ===============================================================
-- universe79: 🏷️ 메뉴 이름을 업체가 쓰는 용어 그대로 — 전체 업체 점검 결과 고치기 (2026-11-29)
--  원칙: ① 업체가 쓴 한국어 이름이 있으면 글자 그대로  ② 영어 · 베트남어 이름만 있으면 그 이름을 그대로 읽거나 뜻만 옮겨요 (새 이름 X)
--        ③ 제가 이름에 덧붙였던 설명(관리사 수 · 포함 내용 · 임신 몇 개월 등)은 이름에서 빼고 '설명'으로 옮겨요 (설명이 비어 있을 때만)
--  대상 7곳 · 49종류: dahan-spa, herbal-spa, la-belle-spa, la-maison-grand-spa, moringa-spa, swan-spa, tam-an-medical
--  · 가격 · 시간 · 분류 · 원문 이름은 그대로 · 원문(orig)으로 짝을 찾아요 · 업체마다 백업 before_u79
--  · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u79', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id in ('dahan-spa', 'herbal-spa', 'la-belle-spa', 'la-maison-grand-spa', 'moringa-spa', 'swan-spa', 'tam-an-medical') and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u79');

with fix(shop_id, orig, ko, d) as (values
    ('dahan-spa', '핫스톤 테라피 & 온열 피부 재생 케어', '핫스톤 테라피 & 온열 피부 재생 케어', null),
    ('moringa-spa', 'Hand or foot gel pain', '여성 손 또는 발 젤 페인트', '기본 1~3색'),
    ('moringa-spa', 'MORINGA SPA REFRESH PACKAGE', '모링가 스파 리프레시 패키지', '약 3시간 20분'),
    ('tam-an-medical', 'Nhấn mí', '매몰법 쌍꺼풀', '눈 트임 없이 실로 고정'),
    ('tam-an-medical', 'Cắt mí Phượng', '봉황눈 절개', '앞트임 · 눈매 교정'),
    ('tam-an-medical', 'Hạ cơ nâng mi', '눈꺼풀 근육 조정', '안검하수 교정'),
    ('tam-an-medical', 'Căng da bụng mini', '미니 복부 거상', '복부 처짐 교정'),
    ('tam-an-medical', 'Căng da bụng toàn phần', '전체 복부 거상', '복부 처짐 교정'),
    ('swan-spa', 'Signature Basic', '시그니처 베이직', '머리 · 아로마 · 핫스톤 · 목어깨'),
    ('swan-spa', 'Signature Basic + Shampoo', '시그니처 베이직 + 샴푸', null),
    ('swan-spa', 'Foot Massage', '발 마사지', '발 각질 · 머리 마사지 포함'),
    ('swan-spa', 'Body Massage', '바디 마사지', '짧은 코스'),
    ('swan-spa', 'Four Hands Massage', '포핸즈 마사지', null),
    ('swan-spa', 'Hair Wash & Hair Care', '헤어 워시 & 헤어 케어', null),
    ('swan-spa', 'Facial Care', '페이셜 케어', null),
    ('herbal-spa', 'Four Hands Harmony', '포핸즈 하모니', '오일 · 핫스톤 · 관리사 2명'),
    ('herbal-spa', 'Six Hands Essence', '식스핸즈 에센스', '전신 · 관리사 3명'),
    ('herbal-spa', 'The Art of Eight Hands', '디 아트 오브 에잇핸즈', '전신 · 관리사 4명'),
    ('herbal-spa', 'Herbal Fusion Oil Journey', '허벌 퓨전 오일 저니', '허브 오일 · 핫스톤 · 허브 찜질'),
    ('herbal-spa', 'Herbal Aroma Journey', '허벌 아로마 저니', '허브 아로마 오일 마사지'),
    ('herbal-spa', 'Four Hands Deep Restore', '포핸즈 딥 리스토어', '오일 없이 하는 건식 · 관리사 2명'),
    ('herbal-spa', 'Prenatal Harmony – Four Hands', '프리네이탈 하모니 – 포핸즈', '임산부 포핸즈 · 임신 4개월부터'),
    ('herbal-spa', 'Six-Hands Total Rebalance', '식스핸즈 토탈 리밸런스', '얼굴 + 전신 · 관리사 3명'),
    ('herbal-spa', 'Dry Deep Bodywork', '드라이 딥 바디워크', '건식 지압 · 스트레칭 (타이 · 시아추)'),
    ('herbal-spa', 'Foot Balance', '풋 밸런스', '발 마사지 · 발바닥 부항 포함'),
    ('herbal-spa', 'Prenatal Calm', '프리네이탈 캄', '임산부 마사지 · 임신 4개월부터'),
    ('herbal-spa', 'Herbal Cupping Flow', '허벌 커핑 플로우', '오일 마사지 + 허브 부항'),
    ('herbal-spa', 'Head, Neck & Shoulder Care', '머리 · 목 · 어깨 케어', null),
    ('herbal-spa', 'Kids Wellness (under 120cm)', '키즈 웰니스 (120cm 이하)', null),
    ('herbal-spa', 'Tailored Body Ritual', '테일러드 바디 리추얼', '그날 몸 상태에 맞춘 맞춤 바디'),
    ('herbal-spa', 'Intensive Facial Treatment', '인텐시브 페이셜 트리트먼트', '얼굴 집중 관리'),
    ('herbal-spa', 'Intensive Body Skin Care Treatment', '인텐시브 바디 스킨 케어 트리트먼트', '전신 각질 · 허브 영양 관리'),
    ('herbal-spa', 'Four Hands Facial Nourish', '포핸즈 페이셜 너리시', '얼굴 + 전신 · 관리사 2명'),
    ('herbal-spa', 'Ear Care Treatment', '이어 케어 트리트먼트', '베트남 전통 귀 관리'),
    ('herbal-spa', 'Herbal Wellness Shampoo', '허벌 웰니스 샴푸', '허브 샴푸 + 두피 마사지'),
    ('herbal-spa', 'Herbal Head Serenity – Four Hands', '허벌 헤드 세레니티 – 포핸즈', '헤드스파 + 전신 · 관리사 2명'),
    ('herbal-spa', 'Herbal Head Flow – Six Hands', '허벌 헤드 플로우 – 식스핸즈', '헤드스파 + 전신 · 관리사 3명'),
    ('la-belle-spa', 'La Belle Vie Unique Treatment', '라벨비 유니크 트리트먼트', '스톤 + 대나무'),
    ('la-belle-spa', 'Asian Blend massage', '아시안 블렌드 마사지', '타이 · 베트남 · 시아추'),
    ('la-belle-spa', 'The charm of pregnant Treatment', '더 참 오브 프레그넌트 트리트먼트', '임산부 마사지'),
    ('la-belle-spa', 'Children Care Therapy', '칠드런 케어 테라피', '키즈 마사지'),
    ('la-belle-spa', 'Hot Stone Therapy', '핫스톤 테라피', null),
    ('la-belle-spa', 'Aromatherapy', '아로마테라피', null),
    ('la-maison-grand-spa', 'Sweet Love (Couple)', '스위트 러브 (커플)', '2인 커플 패키지'),
    ('la-maison-grand-spa', 'Indian Back, Neck & Shoulder Massage', '인디언 등 · 목 · 어깨 마사지', null),
    ('la-maison-grand-spa', 'Special Bamboo Massage', '스페셜 대나무 마사지', null),
    ('la-maison-grand-spa', 'Age Repair Skin Care', '에이지 리페어 스킨 케어', '안티에이징 관리'),
    ('la-maison-grand-spa', 'Collagen Therapy', '콜라겐 테라피', null),
    ('la-maison-grand-spa', 'Steam Bath', '스팀 배스', '스팀 사우나')
), fixed as (
  select s.id, jsonb_agg(
           case when f.orig is null then m
                else jsonb_set(m, '{name,ko}', to_jsonb(f.ko))
                     || case when f.d is not null and nullif(trim(coalesce(m->'desc'->>'ko', '')), '') is null
                             then jsonb_build_object('desc', coalesce(m->'desc', '{}'::jsonb) || jsonb_build_object('ko', f.d)) else '{}'::jsonb end
           end order by ord) as menu
    from public.shops s
    cross join lateral jsonb_array_elements(s.data->'menu') with ordinality t(m, ord)
    left join fix f on f.shop_id = s.id and f.orig = m->>'orig'
   where s.id in ('dahan-spa', 'herbal-spa', 'la-belle-spa', 'la-maison-grand-spa', 'moringa-spa', 'swan-spa', 'tam-an-medical')
   group by s.id
)
update public.shops s set data = jsonb_set(s.data, '{menu}', f.menu) from fixed f where f.id = s.id and f.menu is distinct from s.data->'menu';

-- 확인: 바뀐 이름
with fix(shop_id, orig) as (values ('dahan-spa', '핫스톤 테라피 & 온열 피부 재생 케어'), ('moringa-spa', 'Hand or foot gel pain'), ('moringa-spa', 'MORINGA SPA REFRESH PACKAGE'), ('tam-an-medical', 'Nhấn mí'), ('tam-an-medical', 'Cắt mí Phượng'), ('tam-an-medical', 'Hạ cơ nâng mi'), ('tam-an-medical', 'Căng da bụng mini'), ('tam-an-medical', 'Căng da bụng toàn phần'), ('swan-spa', 'Signature Basic'), ('swan-spa', 'Signature Basic + Shampoo'), ('swan-spa', 'Foot Massage'), ('swan-spa', 'Body Massage'), ('swan-spa', 'Four Hands Massage'), ('swan-spa', 'Hair Wash & Hair Care'), ('swan-spa', 'Facial Care'), ('herbal-spa', 'Four Hands Harmony'), ('herbal-spa', 'Six Hands Essence'), ('herbal-spa', 'The Art of Eight Hands'), ('herbal-spa', 'Herbal Fusion Oil Journey'), ('herbal-spa', 'Herbal Aroma Journey'), ('herbal-spa', 'Four Hands Deep Restore'), ('herbal-spa', 'Prenatal Harmony – Four Hands'), ('herbal-spa', 'Six-Hands Total Rebalance'), ('herbal-spa', 'Dry Deep Bodywork'), ('herbal-spa', 'Foot Balance'), ('herbal-spa', 'Prenatal Calm'), ('herbal-spa', 'Herbal Cupping Flow'), ('herbal-spa', 'Head, Neck & Shoulder Care'), ('herbal-spa', 'Kids Wellness (under 120cm)'), ('herbal-spa', 'Tailored Body Ritual'), ('herbal-spa', 'Intensive Facial Treatment'), ('herbal-spa', 'Intensive Body Skin Care Treatment'), ('herbal-spa', 'Four Hands Facial Nourish'), ('herbal-spa', 'Ear Care Treatment'), ('herbal-spa', 'Herbal Wellness Shampoo'), ('herbal-spa', 'Herbal Head Serenity – Four Hands'), ('herbal-spa', 'Herbal Head Flow – Six Hands'), ('la-belle-spa', 'La Belle Vie Unique Treatment'), ('la-belle-spa', 'Asian Blend massage'), ('la-belle-spa', 'The charm of pregnant Treatment'), ('la-belle-spa', 'Children Care Therapy'), ('la-belle-spa', 'Hot Stone Therapy'), ('la-belle-spa', 'Aromatherapy'), ('la-maison-grand-spa', 'Sweet Love (Couple)'), ('la-maison-grand-spa', 'Indian Back, Neck & Shoulder Massage'), ('la-maison-grand-spa', 'Special Bamboo Massage'), ('la-maison-grand-spa', 'Age Repair Skin Care'), ('la-maison-grand-spa', 'Collagen Therapy'), ('la-maison-grand-spa', 'Steam Bath'))
select distinct s.id, m->'name'->>'ko' as name_ko, m->>'orig' as orig, m->'desc'->>'ko' as desc_ko
  from public.shops s cross join lateral jsonb_array_elements(s.data->'menu') m join fix f on f.shop_id = s.id and f.orig = m->>'orig' order by 1, 2;

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'before_u79') from public.shop_sources src where src.shop_id = s.id and src.crawled ? 'before_u79';

-- ===============================================================
-- universe78: 💆 참 스파 그랜드 (rendezvous-spa) 메뉴 이름을 가게 한국어 메뉴판 이름 그대로 (2026-11-29)
--  원칙: 메뉴 이름은 업체가 쓰는 용어 그대로 (손님 상담 때 가게와 이름이 달라 헷갈리지 않게)
--  출처: 참 스파 그랜드 한국어 메뉴판 (마맵에 올라온 업체 메뉴 · 원문 영어 이름과 짝)
--  · 한국어 이름(ko)과 영어 이름(en)만 바꿔요 — 가격 · 시간 · 분류(대표님이 붙인 마사지 / 헤드스파 · 페이셜 / 콤보) · 설명은 그대로
--  · 원문(orig)으로 짝을 찾아요 · 백업 before_u78 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u78', s.data->'menu')
  from public.shops s where s.id = src.shop_id and s.id = 'rendezvous-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u78');

with names(orig, ko, en) as (values
    ('Traditional (Lotion/Aloe Vera)', '전통 마사지', 'Traditional (Lotion/Aloe Vera)'),
    ('Swedish Therapy', '스웨덴 치료', 'Swedish Therapy'),
    ('Aroma Therapy', '아로마 테라피', 'Aroma Therapy'),
    ('Thai Therapy', '타이 마사지', 'Thai Therapy'),
    ('Deep Tissue', '딥티슈 마사지 및 지압', 'Deep Tissue'),
    ('Hot Stone', '핫스톤 마사지', 'Hot Stone'),
    ('Hot Stone & Herbal', '허벌 마사지', 'Hot Stone & Herbal'),
    ('Bamboo Cane', '대나무 마사지', 'Bamboo Cane'),
    ('Pregnant Lady', '임산부를 위한 마사지', 'Pregnant Lady'),
    ('Foot Reflexology with Hot Stone', '지압발 다리 치료 마사지', 'Foot Reflexology with Hot Stone'),
    ('Shoulder & Neck', '어깨와 목', 'Shoulder & Neck'),
    ('Shoulder & Back', '어깨와 등', 'Shoulder & Back'),
    ('Natural Facial', '천연 페이셜', 'Natural Facial'),
    ('Dermalogica Whitening', '미백 페이셜', 'Dermalogica Whitening'),
    ('Premium Herbal Body Scrub & Body Mask', '프리미엄 허브 바디 스크럽 & 바디 마스크', 'Premium Herbal Body Scrub & Body Mask'),
    ('Nourishing Hair Wash 1 – Relaxing', '영양 샴푸 1 - 감각을 깨우기', 'Nourishing Hair Wash 1 – Relaxing'),
    ('Nourishing Hair Wash 3 – New Life', '영양 샴푸 3 - 감성 재생', 'Nourishing Hair Wash 3 – New Life'),
    ('Combo 1 – Rendez Vous (1 person)', '콤보 1: 인연 (1인)', 'Combo 1 – Rendez Vous (1 person)')
), fixed as (
  select s.id, jsonb_agg(
           case when n.orig is not null
                then jsonb_set(jsonb_set(m, '{name,ko}', to_jsonb(n.ko)), '{name,en}', to_jsonb(n.en))
                else m end order by ord) as menu
    from public.shops s
    cross join lateral jsonb_array_elements(s.data->'menu') with ordinality t(m, ord)
    left join names n on n.orig = m->>'orig'
   where s.id = 'rendezvous-spa'
   group by s.id
)
update public.shops s set data = jsonb_set(s.data, '{menu}', f.menu) from fixed f where f.id = s.id;

select m->'name'->>'ko' as name_ko, m->>'orig' as orig, m->>'min' as min, m->>'price' as price
  from public.shops s, jsonb_array_elements(s.data->'menu') m where s.id = 'rendezvous-spa';

-- 되돌리기 (필요할 때만):
-- update public.shops s set data = jsonb_set(s.data, '{menu}', src.crawled->'before_u78') from public.shop_sources src where src.shop_id = s.id and s.id = 'rendezvous-spa' and src.crawled ? 'before_u78';

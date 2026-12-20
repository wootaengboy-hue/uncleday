-- ===============================================================
-- universe117: 💆 티엔푹 마사지 & 스파 메뉴 · 엉클데이 가격표 (2026-12-20)
--  · 기준 = 관리자에 올려 둔 가게 가격표 사진 1장 (읽기 애매한 숫자 없음 · 사진에 업체 연락처 없음)
--  · 메뉴 8줄: 목 · 어깨 40분 / 발 40분 / 두피 40분 (각 150,000₫) · 바디 · 부위별 치료 70 · 100 · 120분 (250,000 · 350,000 · 450,000₫) · 타이 60 · 90분 (350,000 · 450,000₫)
--  · 메뉴판에 한국어가 없어서 한국어 이름은 뜻 그대로 옮겼어요 (영어 · 베트남어는 메뉴판 말 그대로)
--  · 메뉴는 비어 있을 때만 넣어요 (두 번 실행해도 두 번 안 들어가요) · 태그도 비어 있을 때만
--  · 소개 · 영업시간 · 방문 전 참고는 안 건드려요 (사진에 없는 내용)
--  · '가격표' 맨 앞에 엉클데이 가격표 · 가게 가격표 사진은 뒤에 그대로
--  · 백업 settings.backup_u117 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u117', data from public.shops where id = 'thien-phuc-massage-spa'
on conflict (key) do nothing;

update public.shops
   set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 40, "price": 150000, "name": {"ko": "목 · 어깨 마사지", "en": "Neck and Shoulder Massage", "vi": "Massage cổ vai gáy"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 40, "price": 150000, "name": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 40, "price": 150000, "name": {"ko": "두피 마사지", "en": "Head Massage", "vi": "Massage đầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 70, "price": 250000, "name": {"ko": "바디 마사지 · 부위별 치료", "en": "Massage Body / Regional Therapy", "vi": "Massage Body / Trị liệu theo vùng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 100, "price": 350000, "name": {"ko": "바디 마사지 · 부위별 치료", "en": "Massage Body / Regional Therapy", "vi": "Massage Body / Trị liệu theo vùng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 450000, "name": {"ko": "바디 마사지 · 부위별 치료", "en": "Massage Body / Regional Therapy", "vi": "Massage Body / Trị liệu theo vùng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 350000, "name": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 450000, "name": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}}]$j$::jsonb), updated_at = now()
 where id = 'thien-phuc-massage-spa' and jsonb_array_length(coalesce(data->'menu', '[]'::jsonb)) = 0;

update public.shops
   set data = data || jsonb_build_object('tags', $j$[{"ko": "목 · 어깨", "en": "Neck & shoulders", "vi": "Cổ vai gáy"}, {"ko": "타이 마사지", "en": "Thai massage", "vi": "Massage Thái"}, {"ko": "부위별 치료", "en": "Regional therapy", "vi": "Trị liệu theo vùng"}]$j$::jsonb), updated_at = now()
 where id = 'thien-phuc-massage-spa' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;

update public.shops
   set data = jsonb_set(data, '{menuImgs}',
     '[{"src": "/images/boards/thien-phuc-massage-spa-2612.webp", "cap": "엉클데이가 모아 정리한 가격표"}]'::jsonb
     || coalesce((select jsonb_agg(m.v order by m.n)
                    from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) with ordinality as m(v, n)
                   where coalesce(m.v->>'src', m.v#>>'{}') !~ 'boards/thien-phuc-massage-spa-2612'), '[]'::jsonb), true),
       updated_at = now()
 where id = 'thien-phuc-massage-spa';

-- 확인: menus = 8 · imgs = 2 · 첫 번째가 /images/boards/thien-phuc-massage-spa-2612.webp 면 돼요
select id, jsonb_array_length(data->'menu') as menus, jsonb_array_length(data->'menuImgs') as imgs, data->'menuImgs'->0->>'src' as first
  from public.shops where id = 'thien-phuc-massage-spa';

-- 되돌리기 (필요할 때만): update public.shops s set data = (select value from public.settings where key = 'backup_u117') where s.id = 'thien-phuc-massage-spa' and exists (select 1 from public.settings where key = 'backup_u117');

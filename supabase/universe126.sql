-- universe126: 웰 스파(well-spa) 마사지 메뉴 14줄 · 엉클데이 가격표 다시 (2026-12-23)
--  출처: 대표님이 보내 준 가게 메뉴 (키즈 마사지 60 · 90분 모두 넣음)
--  · 맨 앞 마사지 7줄을 새 메뉴 14줄로 바꿈 (분류가 있는 피부관리 4줄은 그대로)
--  · 이름은 메뉴판 말 그대로: 시그니처 · 아로마 · 핫스톤 트리트먼트 / 썬번 케어 / 임산부 케어 / 발 · 키즈 마사지
--  · 시그니처 '팁 포함 참고가' 문구는 팁이 별도라서 뺌 · 방문 전 참고에 '팁은 별도예요'는 비어 있을 때만
--  · 가격표 이미지 images/boards/well-spa-2612.webp 는 같은 파일 이름으로 다시 만듦
--  · 백업 settings.backup_u126 · 두 번 실행해도 같음 · 실행 뒤 관리자 새로고침(F5)
insert into public.settings (key, value)
select 'backup_u126', data from public.shops where id = 'well-spa'
on conflict (key) do nothing;
update public.shops
   set data = jsonb_set(data, '{menu}', $j$[
 {
  "name": {
   "ko": "웰 스파 시그니처 트리트먼트",
   "en": "Well Spa Signature Treatment",
   "vi": "Liệu trình đặc trưng Well Spa"
  },
  "min": 90,
  "price": 790000
 },
 {
  "name": {
   "ko": "웰 스파 시그니처 트리트먼트",
   "en": "Well Spa Signature Treatment",
   "vi": "Liệu trình đặc trưng Well Spa"
  },
  "min": 120,
  "price": 990000
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "min": 60,
  "price": 580000
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "min": 90,
  "price": 740000
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "min": 120,
  "price": 910000
 },
 {
  "name": {
   "ko": "핫스톤 트리트먼트",
   "en": "Hotstone Treatment",
   "vi": "Liệu trình đá nóng"
  },
  "min": 90,
  "price": 740000
 },
 {
  "name": {
   "ko": "핫스톤 트리트먼트",
   "en": "Hotstone Treatment",
   "vi": "Liệu trình đá nóng"
  },
  "min": 120,
  "price": 910000
 },
 {
  "name": {
   "ko": "썬번 케어",
   "en": "Sunburn Care",
   "vi": "Chăm sóc da cháy nắng"
  },
  "min": 60,
  "price": 580000
 },
 {
  "name": {
   "ko": "썬번 케어",
   "en": "Sunburn Care",
   "vi": "Chăm sóc da cháy nắng"
  },
  "min": 90,
  "price": 740000
 },
 {
  "name": {
   "ko": "임산부 케어",
   "en": "Pregnancy Care",
   "vi": "Chăm sóc mẹ bầu"
  },
  "min": 60,
  "price": 580000
 },
 {
  "name": {
   "ko": "임산부 케어",
   "en": "Pregnancy Care",
   "vi": "Chăm sóc mẹ bầu"
  },
  "min": 90,
  "price": 740000
 },
 {
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "min": 60,
  "price": 460000
 },
 {
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "min": 90,
  "price": 580000
 },
 {
  "name": {
   "ko": "키즈 마사지",
   "en": "Kid Massage",
   "vi": "Massage cho trẻ"
  },
  "min": 60,
  "price": 460000
 },
 {
  "name": {
   "ko": "키즈 마사지",
   "en": "Kid Massage",
   "vi": "Massage cho trẻ"
  },
  "min": 90,
  "price": 580000
 }
]$j$::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(data->'menu') m where m ? 'sec'), '[]'::jsonb), true)
 where id = 'well-spa';
update public.shops
   set data = jsonb_set(data, '{notice}', '{"ko":"팁은 별도예요.","en":"Tips are not included.","vi":"Chưa bao gồm tiền tip."}'::jsonb, true)
 where id = 'well-spa' and coalesce(data->'notice'->>'ko', '') = '' and coalesce(data->'notice'->>'en', '') = '' and coalesce(data->'notice'->>'vi', '') = '';
-- 되돌리기: update public.shops set data = (select value from public.settings where key = 'backup_u126') where id = 'well-spa';

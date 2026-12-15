-- ===============================================================
-- universe105: 소울 스킨 스파 메뉴를 업체 메뉴판 기준으로 다시 맞춤 (2026-12-15)
--  출처: 대표님이 업체에서 받아 올린 메뉴판 사진 1장 (업체 확인 완료 · 사진이 메뉴 전부)
--  · 지금 사이트의 피부관리 8줄은 메뉴판에 없어서 빼고, 메뉴판의 6가지(12줄)로 바꿔요
--  · 전신 SOUL 마사지 · 전통 태국식 마사지 60/90/120분 · 치유 · 고요(포핸드) 90/120분 · 헤어 스파 90분 500,000 · 딥 스킨 케어 90분
--  · 카드 최저가는 ₫500K~ 로 바뀌어요
--  · 맨 앞 '엉클데이 가격표' 이미지는 같은 파일 이름으로 다시 만들었어요 · 소개 · 태그 · 사진은 그대로
--  · 백업 settings.backup_u105 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u105', data from public.shops where id = 'soul-skin-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$
[
 {
  "min": 60,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전신 SOUL 마사지",
   "en": "Full-body SOUL massage",
   "vi": "Massage toàn thân SOUL"
  },
  "price": 500000
 },
 {
  "min": 90,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전신 SOUL 마사지",
   "en": "Full-body SOUL massage",
   "vi": "Massage toàn thân SOUL"
  },
  "price": 650000
 },
 {
  "min": 120,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전신 SOUL 마사지",
   "en": "Full-body SOUL massage",
   "vi": "Massage toàn thân SOUL"
  },
  "price": 800000
 },
 {
  "min": 60,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전통 태국식 마사지",
   "en": "Traditional Thai massage",
   "vi": "Massage Thái truyền thống"
  },
  "price": 600000
 },
 {
  "min": 90,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전통 태국식 마사지",
   "en": "Traditional Thai massage",
   "vi": "Massage Thái truyền thống"
  },
  "price": 800000
 },
 {
  "min": 120,
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "전통 태국식 마사지",
   "en": "Traditional Thai massage",
   "vi": "Massage Thái truyền thống"
  },
  "price": 950000
 },
 {
  "min": 90,
  "sec": {
   "ko": "포핸드 마사지 LUXURY",
   "en": "4-hand massage LUXURY",
   "vi": "Massage 4 tay LUXURY"
  },
  "name": {
   "ko": "치유",
   "en": "Healing (4-hand)",
   "vi": "Chữa lành (4 tay)"
  },
  "price": 950000
 },
 {
  "min": 120,
  "sec": {
   "ko": "포핸드 마사지 LUXURY",
   "en": "4-hand massage LUXURY",
   "vi": "Massage 4 tay LUXURY"
  },
  "name": {
   "ko": "치유",
   "en": "Healing (4-hand)",
   "vi": "Chữa lành (4 tay)"
  },
  "price": 1150000
 },
 {
  "min": 90,
  "sec": {
   "ko": "포핸드 마사지 LUXURY",
   "en": "4-hand massage LUXURY",
   "vi": "Massage 4 tay LUXURY"
  },
  "name": {
   "ko": "고요",
   "en": "Serenity (4-hand)",
   "vi": "Tĩnh lặng (4 tay)"
  },
  "price": 1050000
 },
 {
  "min": 120,
  "sec": {
   "ko": "포핸드 마사지 LUXURY",
   "en": "4-hand massage LUXURY",
   "vi": "Massage 4 tay LUXURY"
  },
  "name": {
   "ko": "고요",
   "en": "Serenity (4-hand)",
   "vi": "Tĩnh lặng (4 tay)"
  },
  "price": 1250000
 },
 {
  "min": 90,
  "sec": {
   "ko": "헤어 스파 · 피부관리",
   "en": "Hair spa & skin care",
   "vi": "Gội đầu & chăm sóc da"
  },
  "name": {
   "ko": "머리를 세정하고 피부를 관리하는 헤어 스파",
   "en": "Hair spa: scalp cleansing and skin care",
   "vi": "Gội đầu dưỡng sinh và chăm sóc da"
  },
  "price": 500000
 },
 {
  "min": 90,
  "sec": {
   "ko": "헤어 스파 · 피부관리",
   "en": "Hair spa & skin care",
   "vi": "Gội đầu & chăm sóc da"
  },
  "name": {
   "ko": "딥 스킨 케어",
   "en": "Deep skin care",
   "vi": "Chăm sóc da chuyên sâu"
  },
  "price": 750000
 }
]
$j$::jsonb, true),
       updated_at = now()
 where id = 'soul-skin-spa';

-- 확인: 12줄이면 돼요
select id, jsonb_array_length(data->'menu') as menu_rows, jsonb_array_length(data->'menuImgs') as imgs
  from public.shops where id = 'soul-skin-spa';

-- 되돌리기:
-- update public.shops set data = (select value from public.settings where key = 'backup_u105') where id = 'soul-skin-spa';

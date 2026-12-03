-- ===============================================================
-- universe88: NQ 스파 가격표 · 방문 전 참고 (2026-12-03)
--  출처: 업체 안내 이미지 (대표님이 받은 NQ SPA 안내 9장) · 인기 시술 7개 가격
--  · 가격표와 방문 전 참고가 '비어 있을 때만' 채워요 (직접 적어 둔 내용은 덮어쓰지 않아요)
--  · 영업시간 · 사진은 바꾸지 않아요
--  · 백업 settings.backup_u88 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u88', data from public.shops where id = 'nq-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$[
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "CO2 카복시 (얼굴)",
   "en": "CO2 Carboxy (Face)",
   "vi": "CO2 Carboxy (mặt)"
  },
  "price": 500000,
  "orig": "CO2 CARBOXY (Face)",
  "desc": {
   "ko": "지성 · 여드름성 피부, 막힌 모공, 진한 화장이 잦은 피부용",
   "en": "For oily and acne-prone skin, clogged pores and heavy-makeup skin",
   "vi": "Cho da dầu, da mụn, lỗ chân lông bít tắc, da trang điểm đậm"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "CO2 카복시 (목 + 얼굴)",
   "en": "CO2 Carboxy (Neck & Face)",
   "vi": "CO2 Carboxy (cổ và mặt)"
  },
  "price": 1500000,
  "orig": "CO2 CARBOXY (Neck & Face Area)",
  "desc": {
   "ko": "지성 · 여드름성 피부, 막힌 모공, 진한 화장이 잦은 피부용",
   "en": "For oily and acne-prone skin, clogged pores and heavy-makeup skin",
   "vi": "Cho da dầu, da mụn, lỗ chân lông bít tắc, da trang điểm đậm"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "DMK 엔자임",
   "en": "DMK Enzyme",
   "vi": "DMK Enzyme"
  },
  "price": 1500000,
  "orig": "DMK ENZYME",
  "desc": {
   "ko": "피부 생기 · 디톡스, 순환과 탄력 관리",
   "en": "Skin rejuvenation and detox, circulation and sagging care",
   "vi": "Trẻ hóa và thải độc da, hỗ trợ tuần hoàn, giảm chảy xệ"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "IPL 관리",
   "en": "IPL Technology",
   "vi": "Công nghệ IPL"
  },
  "price": 800000,
  "orig": "IPL TECHNOLOGY",
  "desc": {
   "ko": "빛을 이용한 피부 톤 · 여드름 · 붉은기 관리",
   "en": "Light treatment for skin tone, acne and redness",
   "vi": "Ánh sáng chăm sóc tông da, mụn và vùng da đỏ"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "나노 테라피",
   "en": "Nano Therapy",
   "vi": "Liệu pháp Nano"
  },
  "price": 1500000,
  "orig": "NANO THERAPY",
  "desc": {
   "ko": "바늘 없이 압축 공기로 세럼을 넣어 주는 관리",
   "en": "Needle-free serum infusion using pressurized air",
   "vi": "Đưa serum vào da bằng khí nén, không dùng kim"
  },
  "more": {
   "ko": "진행 순서\n① 피부 분석\n② 메이크업 지우기\n③ 딥 클렌징\n④ 각질 제거\n⑤ 스팀 · 블랙헤드와 피지 제거\n⑥ 얼굴 마사지 (여드름 피부는 15분 압출)\n⑦ 전용 마스크 + LED 10분\n⑧ 나노 테라피 20분\n⑨ 피부에 맞는 유효 성분 넣기 10분\n⑩ 두피 마사지\n⑪ 집에서 하는 관리 안내",
   "en": "How it goes\n① Skin analysis\n② Makeup removal\n③ Deep cleansing\n④ Exfoliation\n⑤ Steam, blackhead and excess oil removal\n⑥ Facial massage (15-minute extraction for acne-prone skin)\n⑦ Special mask + LED light, 10 min\n⑧ Nano therapy, 20 min\n⑨ Active ingredient infusion, 10 min\n⑩ Scalp massage\n⑪ Home skincare guidance",
   "vi": "Quy trình\n① Soi da\n② Tẩy trang\n③ Làm sạch sâu\n④ Tẩy tế bào chết\n⑤ Xông hơi, lấy mụn đầu đen và dầu thừa\n⑥ Massage mặt (da mụn: lấy mụn 15 phút)\n⑦ Đắp mặt nạ chuyên dụng + ánh sáng LED 10 phút\n⑧ Liệu pháp Nano 20 phút\n⑨ Đưa dưỡng chất phù hợp vào da 10 phút\n⑩ Massage da đầu\n⑪ Hướng dẫn chăm sóc tại nhà"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "산소 디톡스",
   "en": "Oxygen Detox",
   "vi": "Thải độc oxy"
  },
  "price": 500000,
  "orig": "OXYGEN DETOX",
  "desc": {
   "ko": "딥 디톡스 · 수분 · 톤 관리, 가벼운 여드름 피부용",
   "en": "Deep detox, hydration and brightening, for mild acne",
   "vi": "Thải độc sâu, cấp ẩm, làm sáng, cho da mụn nhẹ"
  },
  "more": {
   "ko": "산소 기기 관리 순서\n① 메이크업 지우기\n② 딥 클렌징\n③ 각질 제거\n④ 노폐물 · 블랙헤드 제거\n⑤ 에센스 + 산소 분사로 수분 공급\n⑥ 얼굴 마사지 (여드름이 없을 때)\n⑦ 산소 주입 10~15분\n⑧ LED 라이트\n⑨ 피부에 맞는 세럼\n⑩ 마무리 얼굴 마사지\n⑪ 보습제 · 자외선 차단제",
   "en": "Oxygen machine treatment steps\n① Makeup removal\n② Deep cleansing\n③ Exfoliation\n④ Impurity and blackhead extraction\n⑤ Hydration with essence and oxygen spray\n⑥ Facial massage (if no acne)\n⑦ Oxygen infusion, 10–15 min\n⑧ LED light therapy\n⑨ Suitable serum\n⑩ Final facial massage\n⑪ Moisturizer and sunscreen",
   "vi": "Quy trình máy oxy\n① Tẩy trang\n② Làm sạch sâu\n③ Tẩy tế bào chết\n④ Lấy bụi bẩn và mụn đầu đen\n⑤ Cấp ẩm bằng tinh chất + phun oxy\n⑥ Massage mặt (nếu không có mụn)\n⑦ Đẩy oxy 10–15 phút\n⑧ Ánh sáng LED\n⑨ Thoa serum phù hợp\n⑩ Massage mặt lần cuối\n⑪ Kem dưỡng ẩm và chống nắng"
  }
 },
 {
  "sec": {
   "ko": "인기 시술",
   "en": "Most popular services",
   "vi": "Dịch vụ được chọn nhiều"
  },
  "name": {
   "ko": "오가휴 + 더마플래닝",
   "en": "Orgahue + Dermaplaning",
   "vi": "Orgahue + Dermaplaning"
  },
  "price": 1500000,
  "orig": "ORGAHUE + DERMAPLANING",
  "desc": {
   "ko": "딥 클렌징과 각질 · 솜털 제거",
   "en": "Deep cleansing, dead skin and peach fuzz removal",
   "vi": "Làm sạch sâu, loại bỏ tế bào chết và lông tơ"
  }
 }
]$j$::jsonb, true)
 where id = 'nq-spa' and coalesce(jsonb_array_length(data->'menu'), 0) = 0;

update public.shops
   set data = jsonb_set(data, '{notice}', $j${
 "ko": "## 방문 전 참고\n\n### 🔍 무료 피부 분석\n* 방문하면 피부 분석기(Meicet)로 무료 분석과 상담을 받을 수 있어요.\n* 분석 결과는 이메일로도 받을 수 있어요.\n\n### 🧴 성분 주의\n* 관리를 받을 예정이면 AHA · BHA · 트레티노인 · 레티놀처럼 강한 성분의 제품은 처음 3일 동안 피해 주세요.\n* 보습 · 진정 제품은 계속 써도 돼요.\n\n### 💬 불편할 때\n* 관리 중에 불편하면 바로 직원에게 알려 주세요.",
 "en": "## Before you visit\n\n### 🔍 Free skin analysis\n* Free analysis and consultation with a Meicet skin analyzer when you visit.\n* You can also receive the results by email.\n\n### 🧴 Active ingredients\n* If you plan a treatment, avoid strong actives such as AHA, BHA, tretinoin and retinol for the first three days.\n* Moisturizing and restorative products are fine.\n\n### 💬 Any discomfort\n* Tell the staff right away during the treatment.",
 "vi": "## Lưu ý trước khi đến\n\n### 🔍 Soi da miễn phí\n* Được soi da bằng máy Meicet và tư vấn miễn phí khi đến spa.\n* Có thể nhận kết quả qua email.\n\n### 🧴 Hoạt chất\n* Nếu dự định làm dịch vụ, tránh sản phẩm chứa AHA, BHA, tretinoin, retinol trong ba ngày đầu.\n* Vẫn dùng được sản phẩm dưỡng ẩm, phục hồi.\n\n### 💬 Khi khó chịu\n* Hãy báo ngay cho nhân viên trong khi làm."
}$j$::jsonb, true)
 where id = 'nq-spa' and coalesce(data->'notice'->>'ko', '') = '';

select id, jsonb_array_length(data->'menu') as menu_count, left(data->'notice'->>'ko', 20) as notice
  from public.shops where id = 'nq-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u88') where id = 'nq-spa';

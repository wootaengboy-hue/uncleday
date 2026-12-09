-- ===============================================================
-- universe90: 응우온 스파 가격표 · 소개 · 방문 전 참고 (2026-12-09)
--  출처: 업체 가격표 이미지 6장 (대표님이 사이트에 올린 것) · 메뉴 32개
--  · 가격표 · 방문 전 참고 · 추천은 '비어 있을 때만' 채워요
--  · 소개 글 · 태그는 지금 글 그대로일 때만 바꿔요 (직접 고친 글은 덮어쓰지 않아요)
--  · 마감 시간은 23:00 → 00:00 (대표님 확인) · 커플 패키지는 넣지 않음 · 분야 · 사진은 그대로
--  · 백업 settings.backup_u90 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u90', data from public.shops where id = 'nguon-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$[
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "기본 피부 관리",
   "en": "Basic skincare",
   "vi": "Chăm da cơ bản"
  },
  "orig": "Basic skincare",
  "min": 50,
  "price": 405000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 마스크 · 보습",
   "en": "Cleansing, steaming, facial, mask, moisturizer",
   "vi": "Làm sạch, xông hơi, làm mặt, mặt nạ, dưỡng ẩm"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "빛나는",
   "en": "Shining",
   "vi": "Rạng ngời"
  },
  "orig": "Shining",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 자소엽 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, perilla leaf mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ lá tía tô, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "광채",
   "en": "Glowing complexion",
   "vi": "Căng bóng"
  },
  "orig": "Glowing complexion",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 실크 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, silk mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ tơ tằm, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "순수한",
   "en": "Pure",
   "vi": "Thanh khiết"
  },
  "orig": "Pure",
  "min": 60,
  "price": 675000,
  "desc": {
   "ko": "클렌징 · 스팀 · 페이셜 · 얼음 마사지 · 병풀 마스크 · 머리 · 팔",
   "en": "Cleansing, steaming, facial, ice rub, centella mask, head and arms",
   "vi": "Làm sạch, xông hơi, làm mặt, chườm đá, mặt nạ rau má, đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "얼굴 피부",
   "en": "Facial care",
   "vi": "Chăm sóc da mặt"
  },
  "name": {
   "ko": "괄사 얼굴 관리",
   "en": "Gua Sha face care",
   "vi": "Liệu trình mặt ngọc"
  },
  "orig": "Gua Sha",
  "min": 75,
  "price": 715000,
  "desc": {
   "ko": "괄사 · 실크 마스크 · 머리 · 팔 이완",
   "en": "Gua sha, silk mask, head and arm relaxation",
   "vi": "Gua sha, mặt nạ tơ tằm, thư giãn đầu và tay"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "리텐션 패키지",
   "en": "Retention Package",
   "vi": "Gói Lưu Giữ"
  },
  "orig": "Gói Lưu Giữ / Retention Package",
  "min": 95,
  "price": 705000,
  "desc": {
   "ko": "얼굴 관리 50분 + 머리 마사지 샴푸 45분",
   "en": "Facial 50 min + hair wash with head massage 45 min",
   "vi": "Chăm sóc da mặt 50 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "응우온 하우스 케어",
   "en": "Nguồn's House Care",
   "vi": "Gói Nâng Niu Nhà Nguồn"
  },
  "orig": "Gói Nâng Niu Nhà Nguồn / Nurturing oneself Nguồn's House",
  "min": 105,
  "price": 855000,
  "desc": {
   "ko": "전신 60분 + 머리 마사지 샴푸 45분",
   "en": "Full body 60 min + hair wash with head massage 45 min",
   "vi": "Toàn thân 60 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "올인원 영양 패키지",
   "en": "Synchronized Nourishment",
   "vi": "Gói Nuôi Dưỡng Đồng Bộ"
  },
  "orig": "Gói Nuôi Dưỡng Đồng Bộ / Synchronized Nourishment Package",
  "min": 135,
  "price": 1110000,
  "desc": {
   "ko": "얼굴 30분 + 전신 60분 + 머리 마사지 샴푸 45분",
   "en": "Facial 30 min + full body 60 min + hair wash with head massage 45 min",
   "vi": "Da mặt 30 phút + toàn thân 60 phút + gội đầu massage 45 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "에너지 회복 패키지",
   "en": "Energy Recovery",
   "vi": "Gói Phục Hồi Năng Lượng"
  },
  "orig": "Gói Phục Hồi Năng Lượng / Energy Recovery Package",
  "min": 165,
  "price": 1225000,
  "desc": {
   "ko": "사우나 15분 + 괄사 마사지 75분 + 전신 75분",
   "en": "Sauna 15 min + gua sha massage 75 min + full body 75 min",
   "vi": "Xông hơi 15 phút + massage gua sha 75 phút + toàn thân 75 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "종합 휴양 패키지",
   "en": "Comprehensive Vacation",
   "vi": "Gói Nghỉ Dưỡng Toàn Diện"
  },
  "orig": "Gói Nghỉ Dưỡng Toàn Diện / Comprehensive Vacation",
  "min": 210,
  "price": 1795000,
  "desc": {
   "ko": "사우나 30분 + 히말라야 스톤 마사지 120분 + 광채(얼굴 관리) 60분",
   "en": "Sauna 30 min + Himalaya stone massage 120 min + glowing complexion facial 60 min",
   "vi": "Xông hơi 30 phút + massage đá muối Himalaya 120 phút + chăm sóc da căng bóng 60 phút"
  }
 },
 {
  "sec": {
   "ko": "콤보 패키지",
   "en": "Combo packages",
   "vi": "Gói kết hợp"
  },
  "name": {
   "ko": "응우온 파라다이스",
   "en": "Nguồn Spa Paradise",
   "vi": "Gói Thiên Đường Nguồn Spa"
  },
  "orig": "Gói Thiên Đường / Nguồn Spa Paradise",
  "min": 255,
  "price": 1995000,
  "desc": {
   "ko": "사우나 30분 + 괄사 마사지 75분 + 전신 75분 + 96가지 허브 샴푸 75분",
   "en": "Sauna 30 min + gua sha massage 75 min + full body 75 min + 96-herb hair wash 75 min",
   "vi": "Xông hơi 30 phút + massage gua sha 75 phút + toàn thân 75 phút + gội 96 loại thảo dược 75 phút"
  }
 },
 {
  "sec": {
   "ko": "VIP 패키지",
   "en": "VIP packages",
   "vi": "Gói VIP"
  },
  "name": {
   "ko": "VIP 1 · 퀵 리프레시",
   "en": "VIP 1 · Quick Refresh",
   "vi": "VIP 1 · Quick Refresh"
  },
  "orig": "Vip 1 Quick Refresh",
  "min": 75,
  "price": 845000,
  "desc": {
   "ko": "히말라야 소금 사우나 15분 + 오일 없는 전신 60분",
   "en": "Himalaya salt sauna 15 min + no-oil full body 60 min",
   "vi": "Xông đá muối Himalaya 15 phút + toàn thân không dầu 60 phút"
  }
 },
 {
  "sec": {
   "ko": "VIP 패키지",
   "en": "VIP packages",
   "vi": "Gói VIP"
  },
  "name": {
   "ko": "VIP 2 · 딥 리트릿",
   "en": "VIP 2 · Deep Retreats",
   "vi": "VIP 2 · Deep Retreats"
  },
  "orig": "Vip 2 Deep Retreats",
  "min": 90,
  "price": 925000,
  "desc": {
   "ko": "히말라야 소금 사우나 15분 + 괄사(얼굴 리프팅) 75분",
   "en": "Himalaya salt sauna 15 min + gua sha face lifting 75 min",
   "vi": "Xông đá muối Himalaya 15 phút + gua sha nâng cơ mặt 75 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "Nguồn 건식",
   "en": "Nguồn Home no-oil body",
   "vi": "Nhà Nguồn - không dầu"
  },
  "orig": "Nhà Nguồn / Body no-oil",
  "min": 60,
  "price": 735000
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "건식 + 사우나 15분",
   "en": "No-oil body + 15-min sauna",
   "vi": "Toàn thân không dầu + xông 15 phút"
  },
  "orig": "Body no-oil 75 + Sauna 15",
  "min": 90,
  "price": 955000,
  "desc": {
   "ko": "건식 전신 75분 + 사우나 15분",
   "en": "No-oil body 75 min + sauna 15 min",
   "vi": "Toàn thân không dầu 75 phút + xông hơi 15 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 건식 마사지",
   "en": "Body > No oil",
   "vi": "Toàn thân > Không dầu"
  },
  "name": {
   "ko": "Nguồn 마사지",
   "en": "No-oil body + 30-min sauna",
   "vi": "Toàn thân không dầu + xông 30 phút"
  },
  "orig": "Body no-oil 90 + Sauna 30",
  "min": 120,
  "price": 1220000,
  "desc": {
   "ko": "건식 전신 90분 + 사우나 30분",
   "en": "No-oil body 90 min + sauna 30 min",
   "vi": "Toàn thân không dầu 90 phút + xông hơi 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 핫스톤 · 대나무 마사지",
   "en": "Body > Hot stone or bamboo",
   "vi": "Toàn thân > Đá muối hoặc tre nóng"
  },
  "name": {
   "ko": "뜨거운 대나무 / 히말라야 솔트 스톤",
   "en": "Himalaya stone or hot bamboo",
   "vi": "Đá muối Himalaya hoặc tre nóng"
  },
  "orig": "Himalayan Stone or Hot Bamboo",
  "min": 90,
  "price": 845000
 },
 {
  "sec": {
   "ko": "전신 > 핫스톤 · 대나무 마사지",
   "en": "Body > Hot stone or bamboo",
   "vi": "Toàn thân > Đá muối hoặc tre nóng"
  },
  "name": {
   "ko": "뜨거운 대나무 / 히말라야 솔트 스톤 마사지",
   "en": "Stone or bamboo + 30-min sauna",
   "vi": "Đá muối hoặc tre nóng + xông 30 phút"
  },
  "orig": "Stone or Bamboo 90 + Sauna 30",
  "min": 120,
  "price": 1070000,
  "desc": {
   "ko": "전신 90분 + 사우나 30분",
   "en": "Body 90 min + sauna 30 min",
   "vi": "Toàn thân 90 phút + xông hơi 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 임산부",
   "en": "Body > Pregnancy",
   "vi": "Toàn thân > Mẹ bầu"
  },
  "name": {
   "ko": "임산부 전신",
   "en": "Pregnancy full body",
   "vi": "Toàn thân mẹ bầu"
  },
  "orig": "Pregnancy Full body",
  "min": 60,
  "price": 605000
 },
 {
  "sec": {
   "ko": "전신 > 임산부",
   "en": "Body > Pregnancy",
   "vi": "Toàn thân > Mẹ bầu"
  },
  "name": {
   "ko": "임산부 전신 + 샴푸",
   "en": "Pregnancy body + shampoo",
   "vi": "Toàn thân mẹ bầu + gội đầu"
  },
  "orig": "Pregnancy Full body + Shampoo",
  "min": 90,
  "price": 785000,
  "desc": {
   "ko": "전신 60분 + 샴푸 30분",
   "en": "Full body 60 min + shampoo 30 min",
   "vi": "Toàn thân 60 phút + gội đầu 30 phút"
  }
 },
 {
  "sec": {
   "ko": "전신 > 어린이 마사지",
   "en": "Body > Children",
   "vi": "Toàn thân > Trẻ em"
  },
  "name": {
   "ko": "어린이 전신",
   "en": "Children's full body",
   "vi": "Toàn thân trẻ em"
  },
  "orig": "Child Full body",
  "min": 60,
  "price": 495000
 },
 {
  "sec": {
   "ko": "전신 > 어린이 마사지",
   "en": "Body > Children",
   "vi": "Toàn thân > Trẻ em"
  },
  "name": {
   "ko": "어린이 전신 + 샴푸",
   "en": "Children's body + shampoo",
   "vi": "Toàn thân trẻ em + gội đầu"
  },
  "orig": "Child Full body + Shampoo",
  "min": 90,
  "price": 650000,
  "desc": {
   "ko": "전신 60분 + 샴푸 30분",
   "en": "Full body 60 min + shampoo 30 min",
   "vi": "Toàn thân 60 phút + gội đầu 30 phút"
  }
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "히말라야 소금 찜질방",
   "en": "Himalaya stone sauna",
   "vi": "Xông hơi đá muối Himalaya"
  },
  "orig": "Himalaya stone sauna",
  "min": 30,
  "price": 150000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "황토 찜질 사우나",
   "en": "Clay sauna",
   "vi": "Xông Hoàng Thổ"
  },
  "orig": "Clay sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "보석 찜질 사우나",
   "en": "Gemstone sauna",
   "vi": "Xông Đá Quý"
  },
  "orig": "Gemstone sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "자쿠지",
   "en": "Jacuzzi",
   "vi": "Ngâm bồn sục thủy lực"
  },
  "orig": "Jacuzzi",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "사우나",
   "en": "Sauna services",
   "vi": "Dịch vụ xông"
  },
  "name": {
   "ko": "습식 사우나",
   "en": "Steam sauna",
   "vi": "Xông thảo dược nhà vòm"
  },
  "orig": "Steam sauna",
  "min": 30,
  "price": 200000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "샴푸 | 머리 마사지",
   "en": "Shampoo | Head spa",
   "vi": "Gội giảm stress"
  },
  "orig": "Shampoo / Head spa",
  "min": 45,
  "price": 325000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "샴푸 | 머리 · 목 · 어깨 · 팔 마사지",
   "en": "Shampoo | Head, neck, shoulder, arms",
   "vi": "Gội dưỡng sinh gồm cổ, vai, gáy"
  },
  "orig": "Shampoo / Head, neck, shoulder, arms",
  "min": 60,
  "price": 455000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 허브 헤드 테라피",
   "en": "Hair & scalp > Herbal shampoo",
   "vi": "Tóc & da đầu > Gội thảo dược"
  },
  "name": {
   "ko": "몰입형 두피 트리트먼트",
   "en": "96-herb deep hair wash",
   "vi": "Gội chuyên sâu 96 loại thảo dược"
  },
  "orig": "Gội chuyên sâu Nhà Nguồn",
  "min": 75,
  "price": 595000,
  "desc": {
   "ko": "데운 96가지 허브 샴푸 + 머리 · 목 · 어깨 · 팔",
   "en": "Warm 96-herb hair wash + head, neck, shoulders, arms",
   "vi": "Gội 96 loại thảo dược làm ấm + đầu, cổ, vai, tay"
  }
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 추가 서비스",
   "en": "Hair & scalp > Extras",
   "vi": "Tóc & da đầu > Dịch vụ đi kèm"
  },
  "name": {
   "ko": "세안 + 얼굴 마사지",
   "en": "Face cleansing + facial massage",
   "vi": "Rửa mặt + làm mặt"
  },
  "orig": "Cleansing + Facials",
  "min": 15,
  "price": 115000
 },
 {
  "sec": {
   "ko": "머리카락과 두피 > 추가 서비스",
   "en": "Hair & scalp > Extras",
   "vi": "Tóc & da đầu > Dịch vụ đi kèm"
  },
  "name": {
   "ko": "세안 + 마스크",
   "en": "Face cleansing + mask",
   "vi": "Rửa mặt + đắp mặt nạ"
  },
  "orig": "Cleansing + Mask",
  "min": 15,
  "price": 115000
 }
]$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(jsonb_array_length(data->'menu'), 0) = 0;

update public.shops
   set data = jsonb_set(data, '{desc}', $j${
 "ko": "허브 샴푸(헤드스파)로 시작해 얼굴 관리, 전신 마사지, 사우나 · 자쿠지까지 한곳에서 받는 스파예요. 96가지 허브를 쓰는 샴푸, 히말라야 스톤 · 뜨거운 대나무 마사지, 임산부 · 어린이 메뉴도 있어요. 샴푸만 45분 받아도 되고, 3~4시간 패키지로 길게 쉬어도 돼요.",
 "en": "A spa where you can have a herbal hair wash (head spa), facial care, body massage, sauna and jacuzzi in one place. The menu includes a 96-herb shampoo, Himalaya stone or hot bamboo massage, and options for expectant mothers and children. Drop in for a 45-minute shampoo or rest longer with a 3 to 4 hour package.",
 "vi": "Spa có gội đầu thảo dược (head spa), chăm sóc da mặt, massage toàn thân, xông hơi và bồn sục tại một nơi. Có gội 96 loại thảo dược, massage đá muối Himalaya hoặc tre nóng, cùng gói cho mẹ bầu và trẻ em. Có thể chỉ gội 45 phút hoặc thư giãn với gói 3–4 giờ."
}$j$::jsonb, true)
 where id = 'nguon-spa' and data->'desc'->>'ko' = '베트남식 헤드스파(건강 샴푸) 전문점이에요. 오일 두피 마사지와 헤어 트리트먼트, 마사지를 해요. 밤 11시까지 열어요.';

update public.shops
   set data = jsonb_set(data, '{tags}', $j$[
 {
  "ko": "베트남식 헤드스파",
  "en": "Vietnamese head spa",
  "vi": "Gội đầu dưỡng sinh"
 },
 {
  "ko": "사우나 · 자쿠지",
  "en": "Sauna & jacuzzi",
  "vi": "Xông hơi & bồn sục"
 },
 {
  "ko": "임산부 · 어린이 메뉴",
  "en": "Pregnancy & kids menu",
  "vi": "Cho mẹ bầu & trẻ em"
 },
 {
  "ko": "밤 12시까지",
  "en": "Open until midnight",
  "vi": "Mở đến 24h"
 },
 {
  "ko": "구글 후기 1500개 이상",
  "en": "1500+ Google reviews",
  "vi": "1500+ đánh giá Google"
 }
]$j$::jsonb, true)
 where id = 'nguon-spa' and data->'tags' = $j$[
 {
  "en": "Vietnamese head spa",
  "ko": "베트남식 헤드스파",
  "vi": "Gội đầu dưỡng sinh"
 },
 {
  "en": "Open until 11 pm",
  "ko": "밤 11시까지",
  "vi": "Mở đến 23h"
 },
 {
  "en": "1500+ Google reviews",
  "ko": "구글 후기 1500개 이상",
  "vi": "1500+ đánh giá Google"
 }
]$j$::jsonb;

update public.shops
   set data = jsonb_set(data, '{recommend}', $j${
 "ko": "샴푸 · 마사지 · 얼굴 관리를 한 번에 받고 싶은 분, 아이와 함께 가는 분",
 "en": "Anyone who wants hair wash, massage and facial in one visit, and families with children",
 "vi": "Ai muốn gội đầu, massage và chăm sóc da trong một lần, và gia đình có trẻ nhỏ"
}$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(data->'recommend'->>'ko', '') = '';

update public.shops
   set data = jsonb_set(data, '{notice}', $j${
 "ko": "## 방문 전 참고\n\n### ⏱️ 시간 늘리기\n* 전신 마사지는 75 · 90 · 120분 패키지도 있어요.\n* 원하는 시간이 표에 없으면 상담할 때 물어봐 주세요.\n\n### ♨️ 사우나\n* 사우나와 자쿠지는 30분씩 따로 받을 수 있어요.\n* 일부 패키지에는 사우나가 포함돼 있어요.\n\n### 🤰 임산부 · 어린이\n* 전용 전신 메뉴가 따로 있어요.\n* 임신 중이거나 몸이 불편하면 예약할 때 미리 알려 주세요.\n\n### 💰 가격\n* 가게 가격표를 직접 모아 정리했어요.\n* 가격은 가게 사정에 따라 바뀔 수 있어요.",
 "en": "## Before you visit\n\n### ⏱️ Longer sessions\n* Full-body massage also comes in 75, 90 and 120 minute packages.\n* If the length you want is not listed, ask us when you inquire.\n\n### ♨️ Sauna\n* Sauna and jacuzzi can be booked on their own, 30 minutes each.\n* Some packages already include a sauna.\n\n### 🤰 Pregnancy and children\n* There are separate full-body menus.\n* If you are pregnant or have a health concern, tell us when you book.\n\n### 💰 Prices\n* Compiled from the shop's price list.\n* Prices may change.",
 "vi": "## Lưu ý trước khi đến\n\n### ⏱️ Thời lượng dài hơn\n* Massage toàn thân còn có gói 75, 90 và 120 phút.\n* Nếu không thấy thời lượng mong muốn, hãy hỏi khi tư vấn.\n\n### ♨️ Xông hơi\n* Xông hơi và bồn sục có thể đặt riêng, mỗi lượt 30 phút.\n* Một số gói đã gồm xông hơi.\n\n### 🤰 Mẹ bầu và trẻ em\n* Có menu toàn thân riêng.\n* Nếu đang mang thai hoặc có vấn đề sức khỏe, hãy báo khi đặt lịch.\n\n### 💰 Giá\n* Tổng hợp từ bảng giá của spa.\n* Giá có thể thay đổi."
}$j$::jsonb, true)
 where id = 'nguon-spa' and coalesce(data->'notice'->>'ko', '') = '';

update public.shops
   set data = jsonb_set(data, '{close}', '"00:00"'::jsonb, true)
 where id = 'nguon-spa' and data->>'close' = '23:00';

select id, data->>'close' as close, jsonb_array_length(data->'menu') as menu_count, jsonb_array_length(data->'tags') as tag_count,
       left(data->'desc'->>'ko', 20) as intro, left(data->'notice'->>'ko', 20) as notice
  from public.shops where id = 'nguon-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u90') where id = 'nguon-spa';

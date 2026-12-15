-- ===============================================================
-- universe104: 미티 네일&스파(명품토탈케어) 메뉴판 기준 점검 · 빠진 메뉴 추가 (2026-12-15)
--  출처: 가게가 올린 메뉴판 사진 6장 (엉클데이 '가격표' 안의 가게 사진)
--  · 점검 결과: 지금 사이트의 19줄 가격은 메뉴판과 전부 같아요 (바꾼 가격 없음)
--  · 메뉴판에 있는데 사이트에 없던 10줄을 더해요 (19줄 → 29줄)
--      발 케어(베이직 · 디럭스 콤보, 발 마사지 30 · 60 · 90 · 120분, 발각질제거) · 헤드스파 2종 · 시그니처 14단계 이발소 90분
--  · 맨 앞 '엉클데이 가격표' 이미지는 새 메뉴까지 넣어 같은 파일 이름으로 다시 만들었어요
--  · 방문 전 참고(팁 포함 · 할인 · 핫스톤 · 탈모케어)는 비어 있을 때만 · 소개 · 태그 · 사진 · 영업시간은 그대로
--  · 카드 최저가는 발 마사지 30분 ₫150K~ 로 바뀌어요
--  · 백업 settings.backup_u104 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u104', data from public.shops where id = 'miti-nail-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menu}', $j$
[
 {
  "min": 60,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "AROMA OIL RELAXATION",
   "ko": "아로마 릴렉스 스파",
   "vi": "AROMA OIL RELAXATION"
  },
  "orig": "AROMA OIL RELAXATION",
  "price": 300000
 },
 {
  "min": 90,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "AROMA OIL RELAXATION",
   "ko": "아로마 릴렉스 스파",
   "vi": "AROMA OIL RELAXATION"
  },
  "orig": "AROMA OIL RELAXATION",
  "price": 450000
 },
 {
  "min": 120,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "AROMA OIL RELAXATION",
   "ko": "아로마 릴렉스 스파",
   "vi": "AROMA OIL RELAXATION"
  },
  "orig": "AROMA OIL RELAXATION",
  "price": 550000
 },
 {
  "min": 60,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "THAI STRETCH THERAPY",
   "ko": "타이식 스트레칭 테라피",
   "vi": "THAI STRETCH THERAPY"
  },
  "orig": "THAI STRETCH THERAPY",
  "price": 380000
 },
 {
  "min": 90,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "THAI STRETCH THERAPY",
   "ko": "타이식 스트레칭 테라피",
   "vi": "THAI STRETCH THERAPY"
  },
  "orig": "THAI STRETCH THERAPY",
  "price": 490000
 },
 {
  "min": 120,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "THAI STRETCH THERAPY",
   "ko": "타이식 스트레칭 테라피",
   "vi": "THAI STRETCH THERAPY"
  },
  "orig": "THAI STRETCH THERAPY",
  "price": 590000
 },
 {
  "min": 60,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "PRENATAL RELAXATION CARE",
   "ko": "임산부 릴렉스 케어",
   "vi": "PRENATAL RELAXATION CARE"
  },
  "orig": "PRENATAL RELAXATION CARE",
  "price": 380000
 },
 {
  "min": 90,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "PRENATAL RELAXATION CARE",
   "ko": "임산부 릴렉스 케어",
   "vi": "PRENATAL RELAXATION CARE"
  },
  "orig": "PRENATAL RELAXATION CARE",
  "price": 490000
 },
 {
  "min": 120,
  "sec": {
   "en": "Spa",
   "ko": "스파",
   "vi": "Spa"
  },
  "name": {
   "en": "PRENATAL RELAXATION CARE",
   "ko": "임산부 릴렉스 케어",
   "vi": "PRENATAL RELAXATION CARE"
  },
  "orig": "PRENATAL RELAXATION CARE",
  "price": 590000
 },
 {
  "min": 60,
  "name": {
   "ko": "베이직 발 케어 콤보",
   "en": "BASIC FOOT CARE COMBO",
   "vi": "COMBO CHĂM SÓC CHÂN CƠ BẢN"
  },
  "orig": "BASIC FOOT CARE COMBO",
  "price": 350000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  },
  "desc": {
   "ko": "짧은 여행 중 가볍고 산뜻한 발케어를 원할 때",
   "en": "Perfect for travelers who want quick and refreshing foot care",
   "vi": "Perfect for travelers who want quick and refreshing foot care"
  }
 },
 {
  "min": 90,
  "name": {
   "ko": "디럭스 발 케어 콤보",
   "en": "DELUXE FOOT CARE COMBO",
   "vi": "COMBO CHĂM SÓC CHÂN CAO CẤP"
  },
  "orig": "DELUXE FOOT CARE COMBO",
  "price": 600000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  },
  "desc": {
   "ko": "손&발톱 큐티클 제거 추가",
   "en": "+ Cuticle care for hands & feet",
   "vi": "+ Cuticle care for hands & feet"
  }
 },
 {
  "min": 30,
  "name": {
   "ko": "발 마사지",
   "en": "FOOT CARE MASSAGE",
   "vi": "MASSAGE CHÂN"
  },
  "orig": "FOOT CARE MASSAGE",
  "price": 150000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  }
 },
 {
  "min": 60,
  "name": {
   "ko": "발 마사지",
   "en": "FOOT CARE MASSAGE",
   "vi": "MASSAGE CHÂN"
  },
  "orig": "FOOT CARE MASSAGE",
  "price": 300000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  },
  "desc": {
   "ko": "60분 이상 핫스톤, 눈마스크 팩 포함",
   "en": "Hot stones and eye mask pack included from 60 minutes",
   "vi": "Hot stones and eye mask pack included from 60 minutes"
  }
 },
 {
  "min": 90,
  "name": {
   "ko": "발 마사지",
   "en": "FOOT CARE MASSAGE",
   "vi": "MASSAGE CHÂN"
  },
  "orig": "FOOT CARE MASSAGE",
  "price": 450000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  },
  "desc": {
   "ko": "60분 이상 핫스톤, 눈마스크 팩 포함",
   "en": "Hot stones and eye mask pack included from 60 minutes",
   "vi": "Hot stones and eye mask pack included from 60 minutes"
  }
 },
 {
  "min": 120,
  "name": {
   "ko": "발 마사지",
   "en": "FOOT CARE MASSAGE",
   "vi": "MASSAGE CHÂN"
  },
  "orig": "FOOT CARE MASSAGE",
  "price": 550000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  },
  "desc": {
   "ko": "60분 이상 핫스톤, 눈마스크 팩 포함",
   "en": "Hot stones and eye mask pack included from 60 minutes",
   "vi": "Hot stones and eye mask pack included from 60 minutes"
  }
 },
 {
  "min": 30,
  "name": {
   "ko": "발각질제거",
   "en": "FOOT CALLUS CARE",
   "vi": "CHÀ GÓT CHÂN"
  },
  "orig": "FOOT CALLUS CARE",
  "price": 200000,
  "sec": {
   "ko": "발 케어",
   "en": "Foot Care",
   "vi": "Chăm sóc chân"
  }
 },
 {
  "min": 60,
  "name": {
   "ko": "시그니처 프리미엄 두피 디톡스 헤드스파",
   "en": "SIGNATURE PREMIUM SCALP DETOX HEAD SPA",
   "vi": "LIỆU TRÌNH CHĂM SÓC VÀ PHỤC HỒI DA ĐẦU CAO CẤP"
  },
  "orig": "SIGNATURE PREMIUM SCALP DETOX HEAD SPA",
  "price": 500000,
  "sec": {
   "ko": "헤드스파",
   "en": "Head spa",
   "vi": "Gội đầu dưỡng sinh"
  },
  "desc": {
   "ko": "14단계: 두피 상태 분석(BEFORE) > 릴렉스 발세척 > 두피 브러싱 케어 > 프리미엄 두피 디톡스 스크럽 > 두피 릴렉스 샴푸 케어 > 두피 딥클렌징 > 목·어깨 릴렉스 케어 > 허브 두피&모발 영양 케어 > 두피 온열 케어 > 손발 릴렉스 케어 > 헤어 컨디셔닝 케어 > 헤어 드라이 > 두피 영양 토닉케어 > 두피 케어 후 확인(AFTER) · 탈모케어 추가 +90,000동",
   "en": "14 steps: Scalp Analysis (BEFORE) > Foot Cleansing > Scalp Brushing Care > Premium Scalp Detox Scrub > Scalp Relaxing Shampoo Care > Deep Scalp Cleansing > Neck & Shoulder Relax Care > Herbal Scalp & Hair Nourishing Care > Scalp Heat Care > Hand & Foot Relax Care > Hair Conditioning Care > Hair Dry > Scalp Nourishing Tonic Care > Final Scalp Condition Check (AFTER) · Hair loss care upgrade +90,000 VND",
   "vi": "14 steps: Scalp Analysis (BEFORE) > Foot Cleansing > Scalp Brushing Care > Premium Scalp Detox Scrub > Scalp Relaxing Shampoo Care > Deep Scalp Cleansing > Neck & Shoulder Relax Care > Herbal Scalp & Hair Nourishing Care > Scalp Heat Care > Hand & Foot Relax Care > Hair Conditioning Care > Hair Dry > Scalp Nourishing Tonic Care > Final Scalp Condition Check (AFTER) · Hair loss care upgrade +90,000 VND"
  }
 },
 {
  "min": 90,
  "name": {
   "ko": "20단계 프리미엄 헤드 & 스킨 힐링 테라피",
   "en": "20-STEP PREMIUM HEAD & SKIN HEALING THERAPY",
   "vi": "LIỆU TRÌNH HEALING CAO CẤP 20 BƯỚC"
  },
  "orig": "20-STEP PREMIUM HEAD & SKIN HEALING THERAPY",
  "price": 600000,
  "sec": {
   "ko": "헤드스파",
   "en": "Head spa",
   "vi": "Gội đầu dưỡng sinh"
  },
  "desc": {
   "ko": "20단계: 두피 상태 분석(BEFORE) > 릴렉스 발세척 > 페이스클렌징 > 페이스릴렉스케어 > 두피 브러싱 케어 > 두피 디톡스 스크럽 > 샴푸케어 > 두피 딥클렌징 > 목·어깨 릴렉스 케어 > 릴렉스세안 > 페이스각질제거 > 스팀 테라피 > 허브 두피&모발 영양 케어 > 두피 온열 케어 > 젤리마스크 > 손발 릴렉스 케어 > 세안 & 헤어컨디셔닝 케어 > 헤어드라이 > 두피 영양 토닉케어 > 두피 케어 후 확인(AFTER) · 탈모케어 추가 +90,000동",
   "en": "20 steps: Scalp Analysis (BEFORE) > Foot Cleansing > Face Cleansing > Face Relax Care > Scalp Brushing Care > Scalp Detox Scrub > Shampoo Care > Deep Scalp Cleansing > Neck & Shoulder Relax Care > Relaxing Facial Cleansing > Facial Exfoliation > Steam Therapy > Herbal Scalp & Hair Nourishing Care > Scalp Heat Care > Jelly Mask > Hand & Foot Relax Care > Face Wash & Hair Conditioning Care > Hair Dry > Scalp Nourishing Tonic Care > Final Scalp Condition Check (AFTER) · Hair loss care upgrade +90,000 VND",
   "vi": "20 steps: Scalp Analysis (BEFORE) > Foot Cleansing > Face Cleansing > Face Relax Care > Scalp Brushing Care > Scalp Detox Scrub > Shampoo Care > Deep Scalp Cleansing > Neck & Shoulder Relax Care > Relaxing Facial Cleansing > Facial Exfoliation > Steam Therapy > Herbal Scalp & Hair Nourishing Care > Scalp Heat Care > Jelly Mask > Hand & Foot Relax Care > Face Wash & Hair Conditioning Care > Hair Dry > Scalp Nourishing Tonic Care > Final Scalp Condition Check (AFTER) · Hair loss care upgrade +90,000 VND"
  }
 },
 {
  "min": 30,
  "sec": {
   "en": "Premium Individual Services",
   "ko": "명품 단품 케어 메뉴",
   "vi": "Premium Individual Services"
  },
  "desc": {
   "en": "Professional ear care for cleanliness & freshness",
   "ko": "정교하고 부드러운 귀 관리로 청결과 시원함을 동시에",
   "vi": "Professional ear care for cleanliness & freshness"
  },
  "name": {
   "en": "EAR CARE",
   "ko": "귀 청소",
   "vi": "EAR CARE"
  },
  "orig": "EAR CARE",
  "price": 200000
 },
 {
  "min": 30,
  "sec": {
   "en": "Premium Individual Services",
   "ko": "명품 단품 케어 메뉴",
   "vi": "Premium Individual Services"
  },
  "desc": {
   "en": "Relaxing shampoo with head, neck, and shoulder massage",
   "ko": "머리, 목, 어깨를 아우르는 릴렉싱 워터 테라피",
   "vi": "Relaxing shampoo with head, neck, and shoulder massage"
  },
  "name": {
   "en": "VIETNAMESE SHAMPOO",
   "ko": "베트남식 샴푸",
   "vi": "VIETNAMESE SHAMPOO"
  },
  "orig": "VIETNAMESE SHAMPOO",
  "price": 200000
 },
 {
  "min": 30,
  "sec": {
   "en": "Premium Individual Services",
   "ko": "명품 단품 케어 메뉴",
   "vi": "Premium Individual Services"
  },
  "desc": {
   "en": "Traditional shaving with massage for a clean look",
   "ko": "전통 쉐이빙과 마사지의 조화로 깔끔한 인상 완성",
   "vi": "Traditional shaving with massage for a clean look"
  },
  "name": {
   "en": "CLASSIC SHAVING",
   "ko": "클래식 면도",
   "vi": "CLASSIC SHAVING"
  },
  "orig": "CLASSIC SHAVING",
  "price": 200000
 },
 {
  "min": 50,
  "sec": {
   "en": "Premium Individual Services",
   "ko": "명품 단품 케어 메뉴",
   "vi": "Premium Individual Services"
  },
  "desc": {
   "en": "Natural-looking color for a youthful and stylish appearance",
   "ko": "자연스러운 컬러로 젊고 세련된 이미지 연출",
   "vi": "Natural-looking color for a youthful and stylish appearance"
  },
  "name": {
   "en": "MEN'S HAIR COLORING",
   "ko": "새치 염색 남자",
   "vi": "MEN'S HAIR COLORING"
  },
  "orig": "MEN'S HAIR COLORING",
  "price": 300000
 },
 {
  "min": 90,
  "sec": {
   "en": "Premium Individual Services",
   "ko": "명품 단품 케어 메뉴",
   "vi": "Premium Individual Services"
  },
  "desc": {
   "en": "Natural-looking color for a youthful and stylish appearance",
   "ko": "자연스러운 컬러로 젊고 세련된 이미지 연출",
   "vi": "Natural-looking color for a youthful and stylish appearance"
  },
  "name": {
   "en": "WOMEN'S HAIR COLORING",
   "ko": "새치 염색 여자",
   "vi": "WOMEN'S HAIR COLORING"
  },
  "orig": "WOMEN'S HAIR COLORING",
  "price": 450000
 },
 {
  "min": 120,
  "desc": {
   "en": "발세척 > 전신테라피 > 클렌징 > 스팀 테라피 > 손발톱 정리 > 면도 > 얼굴 테라피 > 피지 집중 케어 > 젤리 마스크 > 귀청소 > 샴푸 > 세안 > 얼굴각질제거 > 머리.어깨.목 테라피 > 헤어 드라이",
   "ko": "발세척 > 전신테라피 > 클렌징 > 스팀 테라피 > 손발톱 정리 > 면도 > 얼굴 테라피 > 피지 집중 케어 > 젤리 마스크 > 귀청소 > 샴푸 > 세안 > 얼굴각질제거 > 머리.어깨.목 테라피 > 헤어 드라이",
   "vi": "발세척 > 전신테라피 > 클렌징 > 스팀 테라피 > 손발톱 정리 > 면도 > 얼굴 테라피 > 피지 집중 케어 > 젤리 마스크 > 귀청소 > 샴푸 > 세안 > 얼굴각질제거 > 머리.어깨.목 테라피 > 헤어 드라이"
  },
  "name": {
   "en": "VIP 15-STEP PREMIUM FULL SERVICE",
   "ko": "VIP 15단계 명품 풀서비스",
   "vi": "VIP 15-STEP PREMIUM FULL SERVICE"
  },
  "orig": "VIP 15-STEP PREMIUM FULL SERVICE",
  "price": 600000
 },
 {
  "min": 90,
  "name": {
   "ko": "시그니처 14단계 이발소 90분 풀서비스",
   "en": "SIGNATURE 14-STEP WELLNESS SPA EXPERIENCE (90 MINUTES)",
   "vi": "GÓI SPA CHĂM SÓC TOÀN DIỆN 14 BƯỚC – 90 PHÚT"
  },
  "orig": "SIGNATURE 14-STEP WELLNESS SPA EXPERIENCE",
  "price": 400000,
  "desc": {
   "ko": "발세척 > 클렌징 > 손발톱 자르기 > 면도(남) / 얼굴 쉐이빙(여) > 얼굴 테라피 > 피지집중케어 > 오이팩 > 귀청소 > 손.발 테라피 > 등 테라피 > 샴푸 > 세안 > 머리.목.어깨 테라피 > 헤어 드라이 · 여성은 면도 대신 마사지 시간이 늘어나요",
   "en": "Foot Wash > Facial Cleansing > Nail Clipping & Filing > Traditional Wet Shave (M) / Facial Peach Fuzz Removal (F) > Facial Therapy > Deep Pore Care > Cooling Cucumber Mask > Ear Care > Hand & Foot Therapy > Back Therapy > Shampoo > Refreshing Face Wash > Head, Neck & Shoulder Therapy > Hair Drying · For women, shaving is replaced with an extended massage time",
   "vi": "Foot Wash > Facial Cleansing > Nail Clipping & Filing > Traditional Wet Shave (M) / Facial Peach Fuzz Removal (F) > Facial Therapy > Deep Pore Care > Cooling Cucumber Mask > Ear Care > Hand & Foot Therapy > Back Therapy > Shampoo > Refreshing Face Wash > Head, Neck & Shoulder Therapy > Hair Drying · For women, shaving is replaced with an extended massage time"
  }
 },
 {
  "min": 90,
  "desc": {
   "en": "클렌징 > 얼굴 테라피 > 스팀 테라피 > 피지 집중 케어 > 세안 > 얼굴각질제거 > 젤리마스크 > 바이오 라이트 > 손발 테라피 > 샴푸 > 목.어깨 테라피 > 헤어",
   "ko": "클렌징 > 얼굴 테라피 > 스팀 테라피 > 피지 집중 케어 > 세안 > 얼굴각질제거 > 젤리마스크 > 바이오 라이트 > 손발 테라피 > 샴푸 > 목.어깨 테라피 > 헤어",
   "vi": "클렌징 > 얼굴 테라피 > 스팀 테라피 > 피지 집중 케어 > 세안 > 얼굴각질제거 > 젤리마스크 > 바이오 라이트 > 손발 테라피 > 샴푸 > 목.어깨 테라피 > 헤어"
  },
  "name": {
   "en": "PREMIUM SKIN CARE FULL SERVICE",
   "ko": "프리미엄 피부케어 풀서비스",
   "vi": "PREMIUM SKIN CARE FULL SERVICE"
  },
  "orig": "PREMIUM SKIN CARE FULL SERVICE",
  "price": 500000
 },
 {
  "min": 120,
  "desc": {
   "en": "발세척 > 클렌징 > 면도 > 얼굴 테라피 > 오이팩 > 귀청소 > 손.발 테라피 > 새치 염색 > 샴푸 > 머리.어깨.목 테라피 > 세안 > 헤어 드라이",
   "ko": "발세척 > 클렌징 > 면도 > 얼굴 테라피 > 오이팩 > 귀청소 > 손.발 테라피 > 새치 염색 > 샴푸 > 머리.어깨.목 테라피 > 세안 > 헤어 드라이",
   "vi": "발세척 > 클렌징 > 면도 > 얼굴 테라피 > 오이팩 > 귀청소 > 손.발 테라피 > 새치 염색 > 샴푸 > 머리.어깨.목 테라피 > 세안 > 헤어 드라이"
  },
  "name": {
   "en": "GRAY COVERAGE HAIR COLORING SERVICE",
   "ko": "그레이 커버 염색 풀서비스",
   "vi": "GRAY COVERAGE HAIR COLORING SERVICE"
  },
  "orig": "GRAY COVERAGE HAIR COLORING SERVICE",
  "price": 600000
 },
 {
  "min": 90,
  "desc": {
   "en": "A. 새치 염색 + 면도 + 얼굴 테라피 + 세안 / B. 염색 + 귀청소 + 머리.어깨.목 테라피",
   "ko": "A. 새치 염색 + 면도 + 얼굴 테라피 + 세안 / B. 염색 + 귀청소 + 머리.어깨.목 테라피",
   "vi": "A. 새치 염색 + 면도 + 얼굴 테라피 + 세안 / B. 염색 + 귀청소 + 머리.어깨.목 테라피"
  },
  "name": {
   "en": "BASIC GRAY HAIR COLORING",
   "ko": "베이직 그레이 커버 염색",
   "vi": "BASIC GRAY HAIR COLORING"
  },
  "orig": "BASIC GRAY HAIR COLORING",
  "price": 500000
 },
 {
  "min": 60,
  "desc": {
   "en": "시그니처 14단계 풀서비스 코스 중 원하시는 코스 3개 선택",
   "ko": "시그니처 14단계 풀서비스 코스 중 원하시는 코스 3개 선택",
   "vi": "시그니처 14단계 풀서비스 코스 중 원하시는 코스 3개 선택"
  },
  "name": {
   "en": "CUSTOMIZABLE 60-MINUTE SPA EXPERIENCE",
   "ko": "내 마음대로 60분 서비스",
   "vi": "CUSTOMIZABLE 60-MINUTE SPA EXPERIENCE"
  },
  "orig": "CUSTOMIZABLE 60-MINUTE SPA EXPERIENCE",
  "price": 300000
 }
]
$j$::jsonb, true),
       updated_at = now()
 where id = 'miti-nail-spa';

update public.shops
   set data = jsonb_set(data, '{notice}', $j$
{
 "ko": "메뉴판의 가격은 팁이 포함된 가격이에요.\n아로마 릴렉스 스파는 90분 이상이면 핫스톤 테라피를 무료로 해 줘요.\n아로마 릴렉스 스파는 키즈 성장 케어 또는 4핸드(마사지사 2인)로 받으면 10% 할인이에요. 모든 마사지는 4핸드로 받을 수 있고 10% 할인이에요.\n발 마사지는 60분 이상이면 핫스톤과 눈마스크 팩이 포함돼요.\n두피 헤드스파는 탈모케어를 추가하면 +90,000₫예요 (20단계 690,000₫ · 14단계 590,000₫).",
 "en": "Prices on the shop's menu include tips.\nAroma Oil Relaxation of 90 minutes or more includes a free hot stone therapy.\nKids wellness care or 4-hand service (two therapists) for the Aroma Oil Relaxation is 10% off. Every massage can be done as 4-hand service for 10% off.\nFoot massage of 60 minutes or more includes hot stones and an eye mask pack.\nHair loss care can be added to the head spa for +90,000₫ (20-step 690,000₫ · 14-step 590,000₫).",
 "vi": "Giá trên menu của cơ sở đã bao gồm tiền tip.\nAroma Oil Relaxation từ 90 phút trở lên được tặng liệu pháp đá nóng.\nChăm sóc tăng trưởng cho trẻ hoặc dịch vụ 4 tay (2 kỹ thuật viên) cho Aroma Oil Relaxation giảm 10%. Mọi loại massage đều có thể làm 4 tay và giảm 10%.\nMassage chân từ 60 phút trở lên đã gồm đá nóng và mặt nạ mắt.\nThêm chăm sóc chống rụng tóc cho gội đầu dưỡng sinh: +90.000₫ (20 bước 690.000₫ · 14 bước 590.000₫)."
}
$j$::jsonb, true)
 where id = 'miti-nail-spa'
   and coalesce(btrim(data->'notice'->>'ko'), '') = '';

-- 확인: 29줄이면 돼요
select id, jsonb_array_length(data->'menu') as menu_rows, jsonb_array_length(data->'menuImgs') as imgs
  from public.shops where id = 'miti-nail-spa';

-- 되돌리기:
-- update public.shops set data = (select value from public.settings where key = 'backup_u104') where id = 'miti-nail-spa';

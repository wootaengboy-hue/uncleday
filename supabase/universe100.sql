-- ===============================================================
-- universe100: 제이 스파 메뉴판 · 카카오톡 예약 20% 안내 (2026-12-14)
--  출처: 대표님이 사이트에 올린 가격표 사진 (관리 7종 · 시간별 15줄)
--  · 메뉴 · 가격표 사진을 바꿔요 (가격표 사진은 아래 연락처 줄을 지운 것)
--  · 🎁 '엉클데이 카카오톡으로 예약하면 20% 할인'은 안내 문구예요 (가격 계산은 그대로)
--  · 팁 안내는 방문 전 참고가 비어 있을 때만 넣어요 · 소개 · 태그 · 사진은 그대로
--  · 백업 settings.backup_u100 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u100', data from public.shops where id = 'j-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(jsonb_set(data, '{menu}', $j$[
 {
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "orig": "Foot Massage",
  "min": 60,
  "price": 530000,
  "desc": {
   "ko": "뭉친 근육을 풀어주고 혈액순환을 원활하게 하여 피로회복에 도움을 줍니다.",
   "en": "Loosens tight muscles and helps circulation and recovery from fatigue.",
   "vi": "Thư giãn cơ căng cứng, hỗ trợ tuần hoàn máu và giảm mệt mỏi."
  }
 },
 {
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "orig": "Foot Massage",
  "min": 90,
  "price": 670000,
  "desc": {
   "ko": "뭉친 근육을 풀어주고 혈액순환을 원활하게 하여 피로회복에 도움을 줍니다.",
   "en": "Loosens tight muscles and helps circulation and recovery from fatigue.",
   "vi": "Thư giãn cơ căng cứng, hỗ trợ tuần hoàn máu và giảm mệt mỏi."
  }
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "orig": "Aroma Treatment",
  "min": 60,
  "price": 630000,
  "desc": {
   "ko": "자연에서 추출한 오일을 통해 몸을 편안하게 하며 혈액순환을 도와줍니다.",
   "en": "Naturally extracted oils relax the body and help circulation.",
   "vi": "Tinh dầu chiết xuất tự nhiên giúp cơ thể thư giãn và hỗ trợ tuần hoàn máu."
  }
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "orig": "Aroma Treatment",
  "min": 90,
  "price": 810000,
  "desc": {
   "ko": "자연에서 추출한 오일을 통해 몸을 편안하게 하며 혈액순환을 도와줍니다.",
   "en": "Naturally extracted oils relax the body and help circulation.",
   "vi": "Tinh dầu chiết xuất tự nhiên giúp cơ thể thư giãn và hỗ trợ tuần hoàn máu."
  }
 },
 {
  "name": {
   "ko": "아로마 트리트먼트",
   "en": "Aroma Treatment",
   "vi": "Liệu trình tinh dầu"
  },
  "orig": "Aroma Treatment",
  "min": 120,
  "price": 990000,
  "desc": {
   "ko": "자연에서 추출한 오일을 통해 몸을 편안하게 하며 혈액순환을 도와줍니다.",
   "en": "Naturally extracted oils relax the body and help circulation.",
   "vi": "Tinh dầu chiết xuất tự nhiên giúp cơ thể thư giãn và hỗ trợ tuần hoàn máu."
  }
 },
 {
  "name": {
   "ko": "핫스톤 트리트먼트",
   "en": "Hotstone Treatment",
   "vi": "Liệu trình đá nóng"
  },
  "orig": "Hotstone Treatment",
  "min": 90,
  "price": 810000,
  "desc": {
   "ko": "따뜻한 돌로 심신의 스트레스를 해소하며 면역력 향상에 도움을 줍니다.",
   "en": "Warm stones ease stress in body and mind and help support immunity.",
   "vi": "Đá ấm giúp giải tỏa căng thẳng và hỗ trợ tăng sức đề kháng."
  }
 },
 {
  "name": {
   "ko": "핫스톤 트리트먼트",
   "en": "Hotstone Treatment",
   "vi": "Liệu trình đá nóng"
  },
  "orig": "Hotstone Treatment",
  "min": 120,
  "price": 990000,
  "desc": {
   "ko": "따뜻한 돌로 심신의 스트레스를 해소하며 면역력 향상에 도움을 줍니다.",
   "en": "Warm stones ease stress in body and mind and help support immunity.",
   "vi": "Đá ấm giúp giải tỏa căng thẳng và hỗ trợ tăng sức đề kháng."
  }
 },
 {
  "name": {
   "ko": "선번 케어",
   "en": "Sunburn Care",
   "vi": "Chăm sóc da cháy nắng"
  },
  "orig": "Sunburn Care",
  "min": 60,
  "price": 630000,
  "desc": {
   "ko": "시원한 알로에로 지친 피부를 회복하고 스트레스 완화에 도움을 줍니다.",
   "en": "Cooling aloe helps tired skin recover and eases stress.",
   "vi": "Lô hội mát lạnh giúp phục hồi làn da mệt mỏi và giảm căng thẳng."
  }
 },
 {
  "name": {
   "ko": "선번 케어",
   "en": "Sunburn Care",
   "vi": "Chăm sóc da cháy nắng"
  },
  "orig": "Sunburn Care",
  "min": 90,
  "price": 810000,
  "desc": {
   "ko": "시원한 알로에로 지친 피부를 회복하고 스트레스 완화에 도움을 줍니다.",
   "en": "Cooling aloe helps tired skin recover and eases stress.",
   "vi": "Lô hội mát lạnh giúp phục hồi làn da mệt mỏi và giảm căng thẳng."
  }
 },
 {
  "name": {
   "ko": "임산부 케어",
   "en": "Pregnancy Care",
   "vi": "Chăm sóc mẹ bầu"
  },
  "orig": "Pregnancy Care",
  "min": 60,
  "price": 630000,
  "desc": {
   "ko": "임산부를 위한 마사지입니다. 근육통과 경련 완화 및 혈액순환을 도와줍니다.",
   "en": "A massage for expectant mothers that helps ease muscle aches and cramps and supports circulation.",
   "vi": "Massage dành cho mẹ bầu, giúp giảm đau nhức, chuột rút và hỗ trợ tuần hoàn máu."
  }
 },
 {
  "name": {
   "ko": "임산부 케어",
   "en": "Pregnancy Care",
   "vi": "Chăm sóc mẹ bầu"
  },
  "orig": "Pregnancy Care",
  "min": 90,
  "price": 810000,
  "desc": {
   "ko": "임산부를 위한 마사지입니다. 근육통과 경련 완화 및 혈액순환을 도와줍니다.",
   "en": "A massage for expectant mothers that helps ease muscle aches and cramps and supports circulation.",
   "vi": "Massage dành cho mẹ bầu, giúp giảm đau nhức, chuột rút và hỗ trợ tuần hoàn máu."
  }
 },
 {
  "name": {
   "ko": "J SPA 시그니처 트리트먼트",
   "en": "J SPA Signature Treatment",
   "vi": "Liệu trình đặc trưng J SPA"
  },
  "orig": "J SPA Signature Treatment",
  "min": 90,
  "price": 860000,
  "desc": {
   "ko": "핫스톤과 아로마 오일을 통해 몸을 릴랙스 시켜주는 J SPA 대표 마사지입니다.",
   "en": "J SPA's signature massage, relaxing the body with hot stones and aroma oil.",
   "vi": "Massage đặc trưng của J SPA, thư giãn cơ thể bằng đá nóng và tinh dầu."
  }
 },
 {
  "name": {
   "ko": "J SPA 시그니처 트리트먼트",
   "en": "J SPA Signature Treatment",
   "vi": "Liệu trình đặc trưng J SPA"
  },
  "orig": "J SPA Signature Treatment",
  "min": 120,
  "price": 1060000,
  "desc": {
   "ko": "핫스톤과 아로마 오일을 통해 몸을 릴랙스 시켜주는 J SPA 대표 마사지입니다.",
   "en": "J SPA's signature massage, relaxing the body with hot stones and aroma oil.",
   "vi": "Massage đặc trưng của J SPA, thư giãn cơ thể bằng đá nóng và tinh dầu."
  }
 },
 {
  "name": {
   "ko": "키즈 트리트먼트",
   "en": "Kid Treatment",
   "vi": "Liệu trình trẻ em"
  },
  "orig": "Kid Treatment",
  "min": 60,
  "price": 530000,
  "desc": {
   "ko": "혈액순환을 도와 성장을 촉진시키며 아이들 피부 보습에 도움을 줍니다.",
   "en": "Helps circulation and growth and keeps children's skin moisturized.",
   "vi": "Hỗ trợ tuần hoàn máu, phát triển và giữ ẩm cho da trẻ."
  }
 },
 {
  "name": {
   "ko": "키즈 트리트먼트",
   "en": "Kid Treatment",
   "vi": "Liệu trình trẻ em"
  },
  "orig": "Kid Treatment",
  "min": 90,
  "price": 670000,
  "desc": {
   "ko": "혈액순환을 도와 성장을 촉진시키며 아이들 피부 보습에 도움을 줍니다.",
   "en": "Helps circulation and growth and keeps children's skin moisturized.",
   "vi": "Hỗ trợ tuần hoàn máu, phát triển và giữ ẩm cho da trẻ."
  }
 }
]$j$::jsonb),
                        '{menuImgs}', $j$[
 {
  "cap": "",
  "src": "https://www.uncleday.com/images/boards/j-spa-menu-2612.jpg"
 }
]$j$::jsonb),
       updated_at = now()
 where id = 'j-spa';

-- 같은 안내가 이미 있으면 다시 넣지 않아요
update public.shops
   set data = jsonb_set(data, '{promos}', coalesce(data->'promos', '[]'::jsonb) || $j$[
 {
  "id": "ud-kakao20",
  "on": true,
  "kind": "text",
  "t": {
   "ko": "엉클데이 카카오톡으로 예약하면 20% 할인",
   "en": "20% off when you book through Uncle Day on KakaoTalk",
   "vi": "Giảm 20% khi đặt lịch qua KakaoTalk của Uncle Day"
  },
  "b": {
   "ko": "카톡 예약 20%",
   "en": "KakaoTalk 20% off",
   "vi": "Đặt qua KakaoTalk -20%"
  }
 }
]$j$::jsonb),
       updated_at = now()
 where id = 'j-spa'
   and not coalesce(data->'promos', '[]'::jsonb) @> '[{"id":"ud-kakao20"}]'::jsonb;

update public.shops
   set data = jsonb_set(data, '{notice}', $j${
 "ko": "팁은 별도예요. 계산할 때 함께 내 주세요.\n팁: 60분 $2 · 90분 $3 · 120분 $4",
 "en": "Tips are not included. Please pay them with your bill.\nTip: 60 min $2 · 90 min $3 · 120 min $4",
 "vi": "Giá chưa gồm tiền tip. Vui lòng trả cùng hóa đơn.\nTip: 60 phút $2 · 90 phút $3 · 120 phút $4"
}$j$::jsonb),
       updated_at = now()
 where id = 'j-spa'
   and coalesce(btrim(data->'notice'->>'ko'), '') = '';

select id, jsonb_array_length(data->'menu') as menu_rows, data->'promos' is not null as has_promo
  from public.shops where id = 'j-spa';

-- 되돌리기
-- update public.shops set data = (select value from public.settings where key = 'backup_u100') where id = 'j-spa';

-- ===============================================================
-- universe102: 빌라 드 스파 메뉴 · 엉클데이 가격표 2장 (2026-12-15)
--  출처: 대표님이 보내 준 가게 마사지 · 네일 가격표
--  · 참고가 3줄 → 마사지 19줄 + 네일 11줄
--  · '가격표'는 엉클데이 가격표 2장으로 바꿔요 (예전 10% 세일 전단은 지금 가격과 달라서 뺌)
--  · 방문 전 참고(오일 · 팁 · 네일 추가)는 비어 있을 때만 · 할인 · 태그 · 소개 · 사진은 그대로
--  · 백업 settings.backup_u102 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u102', data from public.shops where id = 'villa-de-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(jsonb_set(data, '{menu}', $j$
[
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "아로마 마사지",
   "en": "Aroma Massage",
   "vi": "Massage tinh dầu"
  },
  "orig": "Aroma Massage",
  "min": 60,
  "price": 500000,
  "desc": {
   "ko": "천연 아로마 오일로 전신을 부드럽게 풀어 주는 마사지예요. 뭉친 근육을 이완하고 편안함을 줘요.",
   "en": "A gentle full-body massage with natural aroma oil to loosen tight muscles and help you relax.",
   "vi": "Massage toàn thân nhẹ nhàng với tinh dầu thiên nhiên, giúp thư giãn cơ và tinh thần."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "아로마 마사지",
   "en": "Aroma Massage",
   "vi": "Massage tinh dầu"
  },
  "orig": "Aroma Massage",
  "min": 90,
  "price": 630000,
  "desc": {
   "ko": "천연 아로마 오일로 전신을 부드럽게 풀어 주는 마사지예요. 뭉친 근육을 이완하고 편안함을 줘요.",
   "en": "A gentle full-body massage with natural aroma oil to loosen tight muscles and help you relax.",
   "vi": "Massage toàn thân nhẹ nhàng với tinh dầu thiên nhiên, giúp thư giãn cơ và tinh thần."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "아로마 마사지",
   "en": "Aroma Massage",
   "vi": "Massage tinh dầu"
  },
  "orig": "Aroma Massage",
  "min": 120,
  "price": 780000,
  "desc": {
   "ko": "천연 아로마 오일로 전신을 부드럽게 풀어 주는 마사지예요. 뭉친 근육을 이완하고 편안함을 줘요.",
   "en": "A gentle full-body massage with natural aroma oil to loosen tight muscles and help you relax.",
   "vi": "Massage toàn thân nhẹ nhàng với tinh dầu thiên nhiên, giúp thư giãn cơ và tinh thần."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "탄(THANN) 오일 마사지",
   "en": "Premium Aroma Massage (THANN oil)",
   "vi": "Massage tinh dầu cao cấp (dầu THANN)"
  },
  "orig": "Premium Aroma Massage",
  "min": 60,
  "price": 600000,
  "desc": {
   "ko": "태국 아로마 브랜드 탄(THANN) 오일을 써요. 쌀겨 오일과 식물성 오일이 들어 있어 보습에 좋아요.",
   "en": "Uses oil from the Thai aroma brand THANN, with rice bran and plant oils for moisture.",
   "vi": "Dùng dầu của thương hiệu Thái THANN, có dầu cám gạo và dầu thực vật giúp dưỡng ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "탄(THANN) 오일 마사지",
   "en": "Premium Aroma Massage (THANN oil)",
   "vi": "Massage tinh dầu cao cấp (dầu THANN)"
  },
  "orig": "Premium Aroma Massage",
  "min": 90,
  "price": 730000,
  "desc": {
   "ko": "태국 아로마 브랜드 탄(THANN) 오일을 써요. 쌀겨 오일과 식물성 오일이 들어 있어 보습에 좋아요.",
   "en": "Uses oil from the Thai aroma brand THANN, with rice bran and plant oils for moisture.",
   "vi": "Dùng dầu của thương hiệu Thái THANN, có dầu cám gạo và dầu thực vật giúp dưỡng ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "탄(THANN) 오일 마사지",
   "en": "Premium Aroma Massage (THANN oil)",
   "vi": "Massage tinh dầu cao cấp (dầu THANN)"
  },
  "orig": "Premium Aroma Massage",
  "min": 120,
  "price": 880000,
  "desc": {
   "ko": "태국 아로마 브랜드 탄(THANN) 오일을 써요. 쌀겨 오일과 식물성 오일이 들어 있어 보습에 좋아요.",
   "en": "Uses oil from the Thai aroma brand THANN, with rice bran and plant oils for moisture.",
   "vi": "Dùng dầu của thương hiệu Thái THANN, có dầu cám gạo và dầu thực vật giúp dưỡng ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "핫스톤 마사지",
   "en": "Hot Stone Massage",
   "vi": "Massage đá nóng"
  },
  "orig": "Hot Stone Massage",
  "min": 90,
  "price": 660000,
  "desc": {
   "ko": "따뜻한 돌로 온기를 주며 근육을 풀어 줘요. 열에 예민한 피부에는 권하지 않아요.",
   "en": "Warm stones relax the muscles. Not recommended for heat-sensitive skin.",
   "vi": "Đá ấm giúp thư giãn cơ. Không khuyến nghị cho da nhạy cảm với nhiệt."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "핫스톤 마사지",
   "en": "Hot Stone Massage",
   "vi": "Massage đá nóng"
  },
  "orig": "Hot Stone Massage",
  "min": 120,
  "price": 800000,
  "desc": {
   "ko": "따뜻한 돌로 온기를 주며 근육을 풀어 줘요. 열에 예민한 피부에는 권하지 않아요.",
   "en": "Warm stones relax the muscles. Not recommended for heat-sensitive skin.",
   "vi": "Đá ấm giúp thư giãn cơ. Không khuyến nghị cho da nhạy cảm với nhiệt."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "알로에 마사지",
   "en": "Aloe Massage",
   "vi": "Massage nha đam"
  },
  "orig": "Aloe Massage",
  "min": 60,
  "price": 510000,
  "desc": {
   "ko": "알로에 베라 수딩젤을 써요. 햇볕에 지친 피부를 진정시키고 수분을 채워 줘요.",
   "en": "Uses aloe vera soothing gel to calm sun-tired skin and add moisture.",
   "vi": "Dùng gel nha đam làm dịu da sau nắng và cấp ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "알로에 마사지",
   "en": "Aloe Massage",
   "vi": "Massage nha đam"
  },
  "orig": "Aloe Massage",
  "min": 90,
  "price": 660000,
  "desc": {
   "ko": "알로에 베라 수딩젤을 써요. 햇볕에 지친 피부를 진정시키고 수분을 채워 줘요.",
   "en": "Uses aloe vera soothing gel to calm sun-tired skin and add moisture.",
   "vi": "Dùng gel nha đam làm dịu da sau nắng và cấp ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "알로에 마사지",
   "en": "Aloe Massage",
   "vi": "Massage nha đam"
  },
  "orig": "Aloe Massage",
  "min": 120,
  "price": 800000,
  "desc": {
   "ko": "알로에 베라 수딩젤을 써요. 햇볕에 지친 피부를 진정시키고 수분을 채워 줘요.",
   "en": "Uses aloe vera soothing gel to calm sun-tired skin and add moisture.",
   "vi": "Dùng gel nha đam làm dịu da sau nắng và cấp ẩm."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "임산부 마사지",
   "en": "Prenatal Massage",
   "vi": "Massage cho mẹ bầu"
  },
  "orig": "Prenatal Massage",
  "min": 60,
  "price": 530000,
  "desc": {
   "ko": "임신으로 늘어난 체중 부담을 덜고 근육을 풀어 주는 마사지예요.",
   "en": "A massage that eases the load of pregnancy and relaxes the muscles.",
   "vi": "Massage giúp giảm cảm giác nặng nề khi mang thai và thư giãn cơ."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "임산부 마사지",
   "en": "Prenatal Massage",
   "vi": "Massage cho mẹ bầu"
  },
  "orig": "Prenatal Massage",
  "min": 90,
  "price": 670000,
  "desc": {
   "ko": "임신으로 늘어난 체중 부담을 덜고 근육을 풀어 주는 마사지예요.",
   "en": "A massage that eases the load of pregnancy and relaxes the muscles.",
   "vi": "Massage giúp giảm cảm giác nặng nề khi mang thai và thư giãn cơ."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "키즈 마사지",
   "en": "Kids Massage",
   "vi": "Massage cho trẻ"
  },
  "orig": "Kids Massage",
  "min": 60,
  "price": 370000,
  "desc": {
   "ko": "10세 이하 어린이를 위한 마사지예요. 스트레칭 동작이 들어가요.",
   "en": "For children aged 10 and under, with gentle stretching.",
   "vi": "Dành cho trẻ từ 10 tuổi trở xuống, có động tác kéo giãn."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "키즈 마사지",
   "en": "Kids Massage",
   "vi": "Massage cho trẻ"
  },
  "orig": "Kids Massage",
  "min": 90,
  "price": 540000,
  "desc": {
   "ko": "10세 이하 어린이를 위한 마사지예요. 스트레칭 동작이 들어가요.",
   "en": "For children aged 10 and under, with gentle stretching.",
   "vi": "Dành cho trẻ từ 10 tuổi trở xuống, có động tác kéo giãn."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "키즈 마사지",
   "en": "Kids Massage",
   "vi": "Massage cho trẻ"
  },
  "orig": "Kids Massage",
  "min": 120,
  "price": 670000,
  "desc": {
   "ko": "10세 이하 어린이를 위한 마사지예요. 스트레칭 동작이 들어가요.",
   "en": "For children aged 10 and under, with gentle stretching.",
   "vi": "Dành cho trẻ từ 10 tuổi trở xuống, có động tác kéo giãn."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "orig": "Foot Massage",
  "min": 60,
  "price": 480000,
  "desc": {
   "ko": "발바닥 · 발등 · 종아리의 지압점을 눌러 혈액순환을 도와요.",
   "en": "Presses points on the soles, feet and calves to help circulation.",
   "vi": "Ấn huyệt lòng bàn chân, mu bàn chân và bắp chân, hỗ trợ tuần hoàn."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "orig": "Foot Massage",
  "min": 90,
  "price": 610000,
  "desc": {
   "ko": "발바닥 · 발등 · 종아리의 지압점을 눌러 혈액순환을 도와요.",
   "en": "Presses points on the soles, feet and calves to help circulation.",
   "vi": "Ấn huyệt lòng bàn chân, mu bàn chân và bắp chân, hỗ trợ tuần hoàn."
  }
 },
 {
  "sec": {
   "ko": "마사지",
   "en": "Massage",
   "vi": "Massage"
  },
  "name": {
   "ko": "발 마사지",
   "en": "Foot Massage",
   "vi": "Massage chân"
  },
  "orig": "Foot Massage",
  "min": 120,
  "price": 730000,
  "desc": {
   "ko": "발바닥 · 발등 · 종아리의 지압점을 눌러 혈액순환을 도와요.",
   "en": "Presses points on the soles, feet and calves to help circulation.",
   "vi": "Ấn huyệt lòng bàn chân, mu bàn chân và bắp chân, hỗ trợ tuần hoàn."
  }
 },
 {
  "sec": {
   "ko": "네일 > 손",
   "en": "Nail > Hands",
   "vi": "Nail > Tay"
  },
  "name": {
   "ko": "손 케어",
   "en": "Hand care",
   "vi": "Chăm sóc móng tay"
  },
  "orig": "",
  "min": 0,
  "price": 100000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 손",
   "en": "Nail > Hands",
   "vi": "Nail > Tay"
  },
  "name": {
   "ko": "손 기본 (케어+컬러)",
   "en": "Hand basic (care + color)",
   "vi": "Móng tay cơ bản (chăm sóc + sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 135000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 손",
   "en": "Nail > Hands",
   "vi": "Nail > Tay"
  },
  "name": {
   "ko": "손 젤 기본 (케어+컬러)",
   "en": "Hand gel basic (care + color)",
   "vi": "Móng tay gel (chăm sóc + sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 360000,
  "desc": {
   "ko": "팁 70,000₫",
   "en": "Tip 70,000₫",
   "vi": "Tip 70,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 발",
   "en": "Nail > Feet",
   "vi": "Nail > Chân"
  },
  "name": {
   "ko": "발 케어",
   "en": "Foot care",
   "vi": "Chăm sóc móng chân"
  },
  "orig": "",
  "min": 0,
  "price": 100000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 발",
   "en": "Nail > Feet",
   "vi": "Nail > Chân"
  },
  "name": {
   "ko": "발 기본 (케어+컬러)",
   "en": "Foot basic (care + color)",
   "vi": "Móng chân cơ bản (chăm sóc + sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 135000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 발",
   "en": "Nail > Feet",
   "vi": "Nail > Chân"
  },
  "name": {
   "ko": "발 젤 기본 (케어+컬러)",
   "en": "Foot gel basic (care + color)",
   "vi": "Móng chân gel (chăm sóc + sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 360000,
  "desc": {
   "ko": "팁 70,000₫",
   "en": "Tip 70,000₫",
   "vi": "Tip 70,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 키즈",
   "en": "Nail > Kids",
   "vi": "Nail > Trẻ em"
  },
  "name": {
   "ko": "키즈 기본 (컬러)",
   "en": "Kids basic (color)",
   "vi": "Trẻ em cơ bản (sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 120000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 키즈",
   "en": "Nail > Kids",
   "vi": "Nail > Trẻ em"
  },
  "name": {
   "ko": "키즈 젤 기본 (컬러)",
   "en": "Kids gel basic (color)",
   "vi": "Trẻ em gel (sơn)"
  },
  "orig": "",
  "min": 0,
  "price": 300000,
  "desc": {
   "ko": "팁 70,000₫",
   "en": "Tip 70,000₫",
   "vi": "Tip 70,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 포맨",
   "en": "Nail > For Men",
   "vi": "Nail > Nam"
  },
  "name": {
   "ko": "포맨 케어 (손/발)",
   "en": "For men care (hands/feet)",
   "vi": "Nam: chăm sóc (tay/chân)"
  },
  "orig": "",
  "min": 0,
  "price": 110000,
  "desc": {
   "ko": "팁 50,000₫",
   "en": "Tip 50,000₫",
   "vi": "Tip 50,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 포맨",
   "en": "Nail > For Men",
   "vi": "Nail > Nam"
  },
  "name": {
   "ko": "포맨 발 기본 (케어+스크럽)",
   "en": "For men foot basic (care + scrub)",
   "vi": "Nam: chân cơ bản (chăm sóc + tẩy tế bào chết)"
  },
  "orig": "",
  "min": 0,
  "price": 290000,
  "desc": {
   "ko": "팁 70,000₫",
   "en": "Tip 70,000₫",
   "vi": "Tip 70,000₫"
  }
 },
 {
  "sec": {
   "ko": "네일 > 추가",
   "en": "Nail > Extra",
   "vi": "Nail > Dịch vụ thêm"
  },
  "name": {
   "ko": "각질관리",
   "en": "Callus care",
   "vi": "Tẩy da chai"
  },
  "orig": "",
  "min": 0,
  "price": 180000,
  "desc": {
   "ko": "",
   "en": "",
   "vi": ""
  }
 }
]
$j$::jsonb, true), '{menuImgs}', $j$
[
 {
  "src": "/images/boards/villa-de-spa-massage-2612.webp",
  "cap": "엉클데이 가격표 · 마사지 (2026년 12월 가게 가격표 기준)"
 },
 {
  "src": "/images/boards/villa-de-spa-nail-2612.webp",
  "cap": "엉클데이 가격표 · 네일 (2026년 12월 가게 가격표 기준)"
 }
]
$j$::jsonb, true),
       updated_at = now()
 where id = 'villa-de-spa';

update public.shops
   set data = jsonb_set(data, '{notice}', $j$
{
 "ko": "마사지 오일은 라벤더 · 코코넛 · 로즈 · 일랑일랑 중에서 골라요.\n마사지 팁은 별도예요: 60분 60,000₫ · 90분 85,000₫ · 120분 110,000₫ (계산할 때 함께 청구돼요)\n네일 팁은 네일 요금과 함께 계산돼요.\n네일 추가: 그라데이션 30,000₫ · 컬러 20,000₫ · 연장 25,000₫ · 프렌치 30,000₫ (모두 개당) · 쏙오프 무료",
 "en": "Choose your massage oil: lavender, coconut, rose or ylang-ylang.\nMassage tips are extra: 60 min 60,000₫ · 90 min 85,000₫ · 120 min 110,000₫ (charged with your bill).\nNail tips are charged with the nail price.\nNail extras: gradation 30,000₫ · color 20,000₫ · extension 25,000₫ · French 30,000₫ (each) · soak-off free.",
 "vi": "Chọn dầu massage: oải hương, dừa, hoa hồng hoặc ngọc lan tây.\nTiền tip massage tính riêng: 60 phút 60.000₫ · 90 phút 85.000₫ · 120 phút 110.000₫ (tính cùng hóa đơn).\nTip làm móng tính cùng giá dịch vụ.\nDịch vụ thêm: ombre 30.000₫ · sơn màu 20.000₫ · nối móng 25.000₫ · kiểu Pháp 30.000₫ (mỗi móng) · tháo gel miễn phí."
}
$j$::jsonb, true)
 where id = 'villa-de-spa'
   and coalesce(btrim(data->'notice'->>'ko'), '') = '';

-- 확인: 30줄 · 가격표 2장이면 돼요
select id, jsonb_array_length(data->'menu') as menu_rows, jsonb_array_length(data->'menuImgs') as imgs
  from public.shops where id = 'villa-de-spa';

-- 되돌리기:
-- update public.shops set data = (select value from public.settings where key = 'backup_u102') where id = 'villa-de-spa';

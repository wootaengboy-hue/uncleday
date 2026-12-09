-- ===============================================================
-- universe93: 정보가 적은 비인증 업체 23곳 풍성하게 (2026-12-09)
--  · 업체마다 '엉클데이 가격표' 사진을 가격표 맨 앞에 추가 (images/boards/<id>-2612.webp · tools/price-card.py)
--  · 소개 · 태그 · 추천 문구는 메뉴에 있는 사실만 · 소개는 지금 글 그대로일 때만, 태그 · 추천 · 방문 전 참고는 비어 있을 때만 채움
--  · 메뉴 이름 · 가격 · 시간 · 영업시간 · 위치 · 사진은 바꾸지 않아요 · 연락처 없음
--  · 백업 settings.backup_u93 (바뀌는 업체 전체) · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u93', jsonb_object_agg(id, data) from public.shops where id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical')
on conflict (key) do nothing;

-- clover-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/clover-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/clover-spa'), '[]'::jsonb), true)
 where id = 'clover-spa';

-- dr-harvard
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/dr-harvard-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/dr-harvard'), '[]'::jsonb), true)
 where id = 'dr-harvard';

-- golden-lotus-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/golden-lotus-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/golden-lotus-spa'), '[]'::jsonb), true)
 where id = 'golden-lotus-spa';

-- ngo-massage-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/ngo-massage-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/ngo-massage-spa'), '[]'::jsonb), true)
 where id = 'ngo-massage-spa';

-- swan-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/swan-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/swan-spa'), '[]'::jsonb), true)
 where id = 'swan-spa';

-- villa-aesthetica
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/villa-aesthetica-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/villa-aesthetica'), '[]'::jsonb), true)
 where id = 'villa-aesthetica';

-- la-belle-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/la-belle-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/la-belle-spa'), '[]'::jsonb), true)
 where id = 'la-belle-spa';

-- well-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/well-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/well-spa'), '[]'::jsonb), true)
 where id = 'well-spa';

-- grand-spa-nhatrang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/grand-spa-nhatrang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/grand-spa-nhatrang'), '[]'::jsonb), true)
 where id = 'grand-spa-nhatrang';

-- soul-skin-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/soul-skin-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/soul-skin-spa'), '[]'::jsonb), true)
 where id = 'soul-skin-spa';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "기미 · 여드름 같은 피부 고민을 집중 관리로 풀고 싶은 분, 남성 피부관리를 찾는 분", "en": "Anyone who wants focused care for melasma or acne, and men looking for skin care", "vi": "Ai muốn chăm sóc chuyên sâu nám, mụn, và nam giới cần chăm sóc da"}$j$::jsonb, true)
 where id = 'soul-skin-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- coleni-beauty
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/coleni-beauty-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/coleni-beauty'), '[]'::jsonb), true)
 where id = 'coleni-beauty';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "하이드라페이셜이나 딥클렌징처럼 얼굴 관리에만 집중하고 싶은 분", "en": "Anyone who wants to focus on facials such as HydraFacial and deep cleansing", "vi": "Ai muốn tập trung làm mặt như HydraFacial và làm sạch sâu"}$j$::jsonb, true)
 where id = 'coleni-beauty' and coalesce(data->'recommend'->>'ko', '') = '';

-- miti-nail-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/miti-nail-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/miti-nail-spa'), '[]'::jsonb), true)
 where id = 'miti-nail-spa';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "한시장 근처에서 스파 · 네일 · 이발을 한 번에 하고 싶은 분", "en": "Anyone near Han Market who wants spa, nails and a haircut in one visit", "vi": "Ai ở gần chợ Hàn muốn spa, nail và cắt tóc trong một lần"}$j$::jsonb, true)
 where id = 'miti-nail-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- face-wash-fox
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/face-wash-fox-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/face-wash-fox'), '[]'::jsonb), true)
 where id = 'face-wash-fox';

-- skin-bar
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/skin-bar-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/skin-bar'), '[]'::jsonb), true)
 where id = 'skin-bar';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "피부 상태를 상담한 뒤 1:1 맞춤 페이셜을 해 주는 스튜디오예요. 에센셜 페이셜 · 필링(얼굴 · 바디) · 마이크로니들링 같은 고급 스킨 트리트먼트와 DPL 제모도 있어요.", "en": "A studio that gives a one-to-one custom facial after a skin consultation. It also offers peels (face and body), advanced skin treatments such as microneedling, and DPL hair removal.", "vi": "Studio làm mặt theo từng người sau khi tư vấn tình trạng da. Còn có peel (mặt và body), liệu trình da cao cấp như microneedling và triệt lông DPL."}$j$::jsonb, true)
 where id = 'skin-bar' and coalesce(data->'desc'->>'ko', '') = $j$피부 상태를 상담한 뒤 1:1 맞춤 페이셜을 해 주는 스튜디오예요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "DPL 제모", "en": "DPL hair removal", "vi": "Triệt lông DPL"}]$j$::jsonb, true)
 where id = 'skin-bar' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$DPL 제모$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "상담 뒤 내 피부에 맞는 페이셜과 필링을 받고 싶은 분", "en": "Anyone who wants a facial or peel chosen for their skin after a consultation", "vi": "Ai muốn làm mặt hoặc peel phù hợp sau khi được tư vấn"}$j$::jsonb, true)
 where id = 'skin-bar' and coalesce(data->'recommend'->>'ko', '') = '';

-- soon-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/soon-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/soon-spa'), '[]'::jsonb), true)
 where id = 'soon-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭의 피부관리 숍이에요. 집중 피부 관리 · 딥 클린 · CO2 디톡스 · 화이트닝 · 여드름 관리 · 입술 관리 같은 얼굴 관리를 하고, 대부분 5회권 · 10회권으로도 살 수 있어요.", "en": "A skin care shop in Da Nang. It offers face treatments such as intensive skin care, deep clean, CO2 detox, whitening, acne care and lip care, and most are also sold as 5 or 10 session passes.", "vi": "Tiệm chăm sóc da ở Đà Nẵng. Có các liệu trình mặt như chăm sóc da chuyên sâu, deep clean, detox CO2, làm trắng, trị mụn và chăm sóc môi; phần lớn có thêm gói 5 và 10 buổi."}$j$::jsonb, true)
 where id = 'soon-spa' and coalesce(data->'desc'->>'ko', '') = $j$다낭의 피부관리 숍이에요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "피부관리", "en": "Skin care", "vi": "Chăm sóc da"}, {"ko": "5회권 · 10회권", "en": "5 & 10 session passes", "vi": "Gói 5 & 10 buổi"}, {"ko": "여드름 관리", "en": "Acne care", "vi": "Trị mụn"}]$j$::jsonb, true)
 where id = 'soon-spa' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "얼굴 관리를 여러 번 나눠 받고 싶은 분", "en": "Anyone planning several facial sessions", "vi": "Ai muốn làm mặt nhiều buổi"}$j$::jsonb, true)
 where id = 'soon-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- the-tien-con2our
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/the-tien-con2our-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/the-tien-con2our'), '[]'::jsonb), true)
 where id = 'the-tien-con2our';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭의 얼굴 윤곽 관리 경락 피부관리숍이에요. 메뉴 맨 앞에 JH윤곽술과 작은 얼굴 관리가 있고, 작은 얼굴은 1회 · 10회 · 20회 중에 고를 수 있어요. 아쿠아필 · 브라이트닝필 · 올가휴 디톡스 · 약초필 같은 스킨케어도 있어요.", "en": "A face contouring and meridian skin care shop in Da Nang. The menu starts with JH contouring and a small-face treatment (1, 10 or 20 sessions), and also includes skin care such as aqua peel, brightening peel, Orgahue detox and herbal peel.", "vi": "Tiệm chăm sóc da và tạo đường nét khuôn mặt ở Đà Nẵng. Menu có liệu trình JH và mặt nhỏ (1, 10 hoặc 20 buổi), cùng chăm sóc da như aqua peel, brightening peel, detox Orgahue và peel thảo dược."}$j$::jsonb, true)
 where id = 'the-tien-con2our' and coalesce(data->'desc'->>'ko', '') = $j$다낭의 얼굴 윤곽 관리 경락 피부관리숍이에요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "얼굴 윤곽 관리", "en": "Face contouring", "vi": "Tạo đường nét mặt"}, {"ko": "작은 얼굴 코스", "en": "Small-face course", "vi": "Liệu trình mặt nhỏ"}, {"ko": "스킨케어", "en": "Skin care", "vi": "Chăm sóc da"}]$j$::jsonb, true)
 where id = 'the-tien-con2our' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "얼굴 윤곽 관리를 여러 번 받아 보고 싶은 분", "en": "Anyone who wants a multi-session face contouring course", "vi": "Ai muốn làm liệu trình tạo đường nét mặt nhiều buổi"}$j$::jsonb, true)
 where id = 'the-tien-con2our' and coalesce(data->'recommend'->>'ko', '') = '';

-- dany-style
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/dany-style-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/dany-style'), '[]'::jsonb), true)
 where id = 'dany-style';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "커트, 염색, 펌·매직을 하는 미용실이에요. 기본 커트는 샴푸와 드라이까지 포함돼요. 펌은 머리 길이별로 BASIC · PLUS · PREMIUM 3단계가 있고, 뿌리 염색 · 뿌리 매직 · 탈색 · 케라틴 복구도 해요. 남성 커트는 5만 동부터예요.", "en": "A hair salon for cuts, color, perms and straightening. A basic cut includes shampoo and blow-dry. Perms come in BASIC, PLUS and PREMIUM by hair length, and there are root color, root straightening, bleaching and keratin repair. Men's cuts start at 50,000 VND.", "vi": "Salon tóc cắt, nhuộm, uốn và duỗi. Cắt cơ bản đã gồm gội và sấy. Uốn có 3 mức BASIC, PLUS, PREMIUM theo độ dài tóc; ngoài ra có nhuộm chân tóc, duỗi chân tóc, tẩy và phục hồi keratin. Cắt tóc nam từ 50.000 VND."}$j$::jsonb, true)
 where id = 'dany-style' and coalesce(data->'desc'->>'ko', '') = $j$커트, 염색, 펌·매직을 하는 미용실이에요. 기본 커트는 샴푸와 드라이까지 포함돼요.$j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "탈색 · 복구", "en": "Bleach & repair", "vi": "Tẩy & phục hồi"}]$j$::jsonb, true)
 where id = 'dany-style' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$탈색 · 복구$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "커트부터 염색 · 펌 · 탈색 · 복구까지 한곳에서 하고 싶은 분", "en": "Anyone who wants cut, color, perm, bleach and repair in one place", "vi": "Ai muốn cắt, nhuộm, uốn, tẩy và phục hồi tại một nơi"}$j$::jsonb, true)
 where id = 'dany-style' and coalesce(data->'recommend'->>'ko', '') = '';

-- an-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/an-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/an-spa'), '[]'::jsonb), true)
 where id = 'an-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "다낭 시내에 있는 마사지 숍이에요. 등록된 메뉴는 샴푸 · 두피 케어(일반 · 힐링 · 안스파 · 안니엔)와 속눈썹 펌이고, 샴푸는 5회권 · 10회권도 있어요.", "en": "A massage shop in central Da Nang. The listed menu is shampoo and scalp care (regular, healing, An Spa and An Nien) plus lash perms, and shampoos also come as 5 or 10 session passes.", "vi": "Tiệm massage ở trung tâm Đà Nẵng. Menu đang đăng gồm gội đầu và chăm sóc da đầu (thường, healing, An Spa, An Niên) cùng uốn mi; gội đầu có thêm gói 5 và 10 buổi."}$j$::jsonb, true)
 where id = 'an-spa' and coalesce(data->'desc'->>'ko', '') = $j$다낭 시내에 있는 마사지 숍이에요. $j$;
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "샴푸 · 두피 케어", "en": "Shampoo & scalp care", "vi": "Gội đầu & da đầu"}]$j$::jsonb, true)
 where id = 'an-spa' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$샴푸 · 두피 케어$j$);
update public.shops set data = jsonb_set(data, '{tags}', coalesce(data->'tags', '[]'::jsonb) || $j$[{"ko": "속눈썹 펌", "en": "Lash perm", "vi": "Uốn mi"}]$j$::jsonb, true)
 where id = 'an-spa' and not exists (select 1 from jsonb_array_elements(coalesce(data->'tags', '[]'::jsonb)) x where x->>'ko' = $j$속눈썹 펌$j$);
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "샴푸와 두피 케어, 속눈썹 펌을 받고 싶은 분", "en": "Anyone who wants a shampoo, scalp care or a lash perm", "vi": "Ai muốn gội đầu, chăm sóc da đầu hoặc uốn mi"}$j$::jsonb, true)
 where id = 'an-spa' and coalesce(data->'recommend'->>'ko', '') = '';

-- ada-tran-spa
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/ada-tran-spa-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/ada-tran-spa'), '[]'::jsonb), true)
 where id = 'ada-tran-spa';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "마사지와 얼굴 피부관리를 함께 하는 스파예요. 얼굴 피부 관리 메뉴가 A1~A9로 나뉘어 있고, 기본 스킨케어부터 여드름 · 미백 · 리프팅 · 재생 케어까지 있어요.", "en": "A spa for massage and facial skin care. The facial menu is numbered A1 to A9, from basic skin care to acne, whitening, lifting and renewal care.", "vi": "Spa massage và chăm sóc da mặt. Menu da mặt đánh số A1–A9, từ chăm sóc da cơ bản đến trị mụn, làm trắng, nâng cơ và tái tạo da."}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'desc'->>'ko', '') = $j$마사지와 얼굴 피부관리를 함께 하는 스파예요.$j$;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "피부 고민에 맞는 얼굴 관리를 번호로 골라 보고 싶은 분", "en": "Anyone who wants to pick a facial by number for their skin concern", "vi": "Ai muốn chọn liệu trình mặt theo số cho vấn đề da"}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'recommend'->>'ko', '') = '';
update public.shops set data = jsonb_set(data, '{notice}', $j${"ko": "## 방문 전 참고\n\n### 🧴 피부 상태\n* A8 (각질층 두꺼운 피부 전용 관리)는 민감성 피부는 제외예요.\n* 피부 고민에 맞는 번호를 골라 상담할 때 알려 주세요.", "en": "## Before you visit\n\n### 🧴 Skin type\n* A8 (care for thick keratin layers) is not for sensitive skin.\n* Tell us the number that fits your skin concern when you inquire.", "vi": "## Lưu ý trước khi đến\n\n### 🧴 Loại da\n* A8 (chăm sóc lớp sừng dày) không dành cho da nhạy cảm.\n* Khi tư vấn, hãy cho biết số liệu trình phù hợp với vấn đề da của bạn."}$j$::jsonb, true)
 where id = 'ada-tran-spa' and coalesce(data->'notice'->>'ko', '') = '';

-- waxing-danang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/waxing-danang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/waxing-danang'), '[]'::jsonb), true)
 where id = 'waxing-danang';
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "브라질리언 · 다리 · 겨드랑이 왁싱을 한곳에서 받고 싶은 분", "en": "Anyone who wants Brazilian, leg and underarm waxing in one place", "vi": "Ai muốn waxing bikini, chân và nách tại một nơi"}$j$::jsonb, true)
 where id = 'waxing-danang' and coalesce(data->'recommend'->>'ko', '') = '';

-- anna-spa-vinwonders
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/anna-spa-vinwonders-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/anna-spa-vinwonders'), '[]'::jsonb), true)
 where id = 'anna-spa-vinwonders';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "나짱 Vinpearl Harbour 상가에 있는 스파예요. 발 · 다리 테라피, 스톤 · 코코넛 오일 바디 테라피, 타이 전통 테라피, 페이셜, 샴푸까지 메뉴가 넓고, 콤보 메뉴도 있어요.", "en": "A spa in the Vinpearl Harbour shophouses in Nha Trang. The menu is broad: foot and leg therapy, hot stone and coconut oil body therapy, traditional Thai therapy, facials and shampoo, plus combo packages.", "vi": "Spa ở dãy nhà phố Vinpearl Harbour, Nha Trang. Menu rộng: trị liệu chân và cẳng chân, trị liệu đá nóng và dầu dừa, trị liệu Thái truyền thống, chăm sóc mặt, gội đầu và các gói combo."}$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and coalesce(data->'desc'->>'ko', '') = $j$$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "발 · 다리 테라피", "en": "Foot & leg therapy", "vi": "Trị liệu chân"}, {"ko": "스톤 바디 테라피", "en": "Hot stone body therapy", "vi": "Trị liệu đá nóng"}, {"ko": "콤보 메뉴", "en": "Combo packages", "vi": "Gói combo"}]$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "빈원더스를 다녀온 뒤 발과 다리를 풀고 쉬어 가고 싶은 분", "en": "Anyone who wants to rest tired feet and legs after Vinwonders", "vi": "Ai muốn thư giãn đôi chân sau khi đi Vinwonders"}$j$::jsonb, true)
 where id = 'anna-spa-vinwonders' and coalesce(data->'recommend'->>'ko', '') = '';

-- face-wash-fox-aeon-mall-da-nang
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/face-wash-fox-aeon-mall-da-nang-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/face-wash-fox-aeon-mall-da-nang'), '[]'::jsonb), true)
 where id = 'face-wash-fox-aeon-mall-da-nang';
update public.shops set data = jsonb_set(data, '{desc}', $j${"ko": "AEON몰 바로 옆 건물에 있는 페이스워시폭스 다낭 AEON몰점이에요. 딥 클렌즈 · 크라이오 · 루미글로우 · 짐밍 · 아이리바이브 클렌즈(40분)와 콤보(45~55분), 집중 케어 콤보가 있어요.", "en": "Face Wash Fox Da Nang AEON Mall branch, in the building right next to AEON Mall. Choose from deep, cryo, lumi glow, gymming and eye revive cleanses (40 min), combos (45 to 55 min) and intensive care combos.", "vi": "Chi nhánh Face Wash Fox Đà Nẵng AEON Mall, ở tòa nhà ngay cạnh AEON Mall. Có các liệu trình làm sạch deep, cryo, lumi glow, gymming, eye revive (40 phút), combo (45–55 phút) và combo chăm sóc chuyên sâu."}$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and coalesce(data->'desc'->>'ko', '') = $j$페이스워시폭스 다낭 AEON몰점 입니다 AEON몰 바로 옆 건물에 위치하고 있습니다.$j$;
update public.shops set data = jsonb_set(data, '{tags}', $j$[{"ko": "AEON몰 옆", "en": "Next to AEON Mall", "vi": "Cạnh AEON Mall"}, {"ko": "클렌즈 40분", "en": "40-min cleanse", "vi": "Làm sạch 40 phút"}, {"ko": "인기 콤보", "en": "Popular combos", "vi": "Combo phổ biến"}]$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) = 0;
update public.shops set data = jsonb_set(data, '{recommend}', $j${"ko": "짧은 시간에 얼굴 딥클렌징이나 콤보 관리를 받고 싶은 분", "en": "Anyone who wants a quick deep-cleansing or combo facial", "vi": "Ai muốn làm sạch sâu hoặc combo mặt trong thời gian ngắn"}$j$::jsonb, true)
 where id = 'face-wash-fox-aeon-mall-da-nang' and coalesce(data->'recommend'->>'ko', '') = '';

-- tam-an-medical
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/tam-an-medical-2612.webp", "cap": "엉클데이 가격표"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/tam-an-medical'), '[]'::jsonb), true)
 where id = 'tam-an-medical';

select id, jsonb_array_length(coalesce(data->'menuImgs', '[]'::jsonb)) as img_count, jsonb_array_length(coalesce(data->'tags', '[]'::jsonb)) as tag_count,
       coalesce(data->'recommend'->>'ko', '') <> '' as has_reco, left(data->'desc'->>'ko', 18) as intro
  from public.shops where id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical') order by id;

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops s set data = (select value -> s.id from public.settings where key = 'backup_u93') where s.id in ('clover-spa', 'dr-harvard', 'golden-lotus-spa', 'ngo-massage-spa', 'swan-spa', 'villa-aesthetica', 'la-belle-spa', 'well-spa', 'grand-spa-nhatrang', 'soul-skin-spa', 'coleni-beauty', 'miti-nail-spa', 'face-wash-fox', 'skin-bar', 'soon-spa', 'the-tien-con2our', 'dany-style', 'an-spa', 'ada-tran-spa', 'waxing-danang', 'anna-spa-vinwonders', 'face-wash-fox-aeon-mall-da-nang', 'tam-an-medical');

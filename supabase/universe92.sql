-- ===============================================================
-- universe92: 엠리 뷰티(emly-beauty) 메뉴 분류 · 소개 · 추천 정리 (2026-12-09)
--  · 새 가격이나 메뉴를 넣지 않아요 · 이미 있는 메뉴 17개의 이름 · 가격 · 시간은 그대로
--  · 분류가 없는 메뉴만 '헤드스파' / '피부 관리' 로 나눠요 (지금은 모두 '기타'로 섞여 보여요)
--  · 소개 글은 지금 글 그대로일 때만, 추천은 비어 있을 때만 바꿔요
--  · 가격표 사진 맨 앞에 엉클데이 가격표를 붙여요 (두 번 실행해도 한 번만)
--  · 영업시간 · 분야 · 위치 · 대표 사진은 바꾸지 않아요
--  · 백업 settings.backup_u92 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u92', data from public.shops where id = 'emly-beauty'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(jsonb_set(data, '{menu}',
         (select jsonb_agg(case when m ? 'sec' then m
                                when m->'name'->>'ko' in ('부드러운 꿈', '꿈속에서 길을 잃다', '두둥실 꿈') then m || jsonb_build_object('sec', $j${"ko": "헤드스파", "en": "Head spa", "vi": "Gội đầu dưỡng sinh"}$j$::jsonb)
                                else m || jsonb_build_object('sec', $j${"ko": "피부 관리", "en": "Skin care", "vi": "Chăm sóc da"}$j$::jsonb) end order by n)
            from jsonb_array_elements(data->'menu') with ordinality as t(m, n)), true),
         '{secOrder}', $j$["헤드스파", "피부 관리", "추가 서비스"]$j$::jsonb, true)
 where id = 'emly-beauty'
   and exists (select 1 from jsonb_array_elements(data->'menu') m where not (m ? 'sec'));

update public.shops
   set data = jsonb_set(data, '{desc}', $j${"ko": "다낭 탁잔(Thạc Gián) 동네에 있는 베트남식 스파예요. 허브로 몸을 데우고 샴푸 · 두피 마사지를 받는 헤드스파 코스(30~100분)와 피부 관리가 있고, 제모도 해요. 코스 순서가 단계별로 적혀 있어서 고르기 쉬워요.", "en": "A Vietnamese-style spa in the Thạc Gián area of Da Nang. It offers head spa courses with herbal warming, shampoo and scalp massage (30 to 100 minutes), skin care treatments and hair removal. Each course lists its steps, so it is easy to choose.", "vi": "Spa phong cách Việt ở khu Thạc Gián, Đà Nẵng. Có các liệu trình gội đầu dưỡng sinh với xông thảo dược, gội và massage da đầu (30–100 phút), chăm sóc da và triệt lông. Mỗi liệu trình ghi rõ từng bước nên dễ chọn."}$j$::jsonb, true)
 where id = 'emly-beauty' and data->'desc'->>'ko' = '피부관리, 제모, 헤드스파를 하는 뷰티숍이에요.';

update public.shops
   set data = jsonb_set(data, '{recommend}', $j${"ko": "헤드스파로 푹 쉬고 피부 관리까지 한곳에서 받고 싶은 분", "en": "Anyone who wants a relaxing head spa and skin care in one place", "vi": "Ai muốn thư giãn với gội đầu dưỡng sinh và chăm sóc da tại một nơi"}$j$::jsonb, true)
 where id = 'emly-beauty' and coalesce(data->'recommend'->>'ko', '') = '';

-- 가격표 사진 첫 번째에 엉클데이 가격표 (images/boards/emly-beauty-2612.webp · tools/price-card.py)
update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/emly-beauty-2612.webp", "cap": "엉클데이 가격표 (가게 메뉴판 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/emly-beauty'), '[]'::jsonb), true)
 where id = 'emly-beauty';

select id, jsonb_array_length(data->'menu') as menu_count, jsonb_array_length(coalesce(data->'menuImgs', '[]'::jsonb)) as img_count, data->'secOrder' as sec_order, left(data->'desc'->>'ko', 20) as intro
  from public.shops where id = 'emly-beauty';

-- 되돌리기 (필요할 때만 주석을 풀고 실행)
-- update public.shops set data = (select value from public.settings where key = 'backup_u92') where id = 'emly-beauty';

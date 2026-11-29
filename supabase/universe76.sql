-- ===============================================================
-- universe76: 🧾 뷰스파 가격표 이미지 넣기 (2026-11-29)
--  · 엉클데이가 새로 그린 가격표 (images/boards/view-spa-2607.webp) — 구글 리뷰 사진이 아니라
--    가게 메뉴판(2026년 7월)에서 옮겨 적은 숫자로 tools/price-card.py 가 만든 그림이에요
--  · 업체 페이지 '가격표 사진' 칸에 나와요 · 예전에 넣은 같은 그림이 있으면 바꾸고 다른 가격표 사진은 그대로
--  ⚠️ universe75 를 먼저 실행해 주세요 · 실행 뒤 관리자 화면 새로고침(F5)
-- ===============================================================
update public.shops
   set data = jsonb_set(data, '{menuImgs}',
         '[{"src": "/images/boards/view-spa-2607.webp", "cap": "가격표 (2026년 7월 메뉴판 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/view-spa'), '[]'::jsonb))
 where id = 'view-spa';

select id, data->'menuImgs' as menu_imgs from public.shops where id = 'view-spa';

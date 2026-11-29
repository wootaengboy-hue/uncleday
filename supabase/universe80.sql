-- ===============================================================
-- universe80: 📍 뷰스파 (부산이발관 본점) 새 주소 · 소개 (2026-11-29)
--  · 주소: 21 Trần Quốc Toản, Hải Châu, Đà Nẵng (대표님이 구글 지도에서 확인 · 가게 안내 '핑크성당 바로 옆 · 한시장 도보 3분'과 같은 곳)
--  · 위치: 16.067688, 108.224813 (마맵 위치 코드 369F+3W) · 구글 지도 연결(gplace)은 그대로
--  · 소개: 예전 강변 매장 이야기(한강 전망 방 · 용다리 불꽃쇼)를 빼고 가게가 직접 안내한 사실로 새로 써요
--  · '⚠ 확인 필요'의 이전 메모를 지워요 · 백업 before_u80 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
update public.shop_sources src
   set crawled = coalesce(src.crawled, '{}'::jsonb) || jsonb_build_object('before_u80', jsonb_build_object('address', s.data->'address', 'geo', s.data->'geo', 'desc', s.data->'desc'))
  from public.shops s where s.id = src.shop_id and s.id = 'view-spa' and not (coalesce(src.crawled, '{}'::jsonb) ? 'before_u80');

update public.shops
   set data = (data - 'geoApprox') || $j${
     "address": {"ko": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng", "en": "21 Tran Quoc Toan, Hai Chau, Da Nang", "vi": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng"},
     "geo": [16.067688, 108.224813],
     "desc": {
       "ko": "핑크성당 바로 옆, 한시장에서 걸어서 3분 거리예요.\n650평 매장에서 이발관 · 마사지 · 네일을 한곳에서 받을 수 있어요.\n한국인 사장님이 직접 관리하고, 캐리어 보관 · 우산 대여 · 샤워 · 충전은 무료예요.",
       "en": "Right next to the Pink Cathedral, a 3-minute walk from Han Market.\nBarbershop, massage and nails all in one 650-pyeong (about 2,150 m²) building.\nRun by a Korean owner; luggage storage, umbrella rental, shower and phone charging are free.",
       "vi": "Ngay cạnh Nhà thờ Chính tòa (nhà thờ màu hồng), cách chợ Hàn 3 phút đi bộ.\nBarbershop, massage và nail trong một tòa nhà 650 pyeong (khoảng 2.150 m²).\nChủ người Hàn trực tiếp quản lý; giữ vali, mượn ô, tắm và sạc điện thoại miễn phí."}
   }$j$::jsonb
 where id = 'view-spa';

update public.shop_sources
   set updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || '{"address": "21 Trần Quốc Toản, Hải Châu, Đà Nẵng", "note_u77": "메뉴 이름은 가게 메뉴판 그대로 (바꾸지 않기) · 새 주소 21 Trần Quốc Toản (2026-11-29 구글 지도 확인)"}'::jsonb
 where shop_id = 'view-spa';

update public.shop_private
   set notes = jsonb_set(notes, '{review}', coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '이전했다는'), '[]'::jsonb))
 where shop_id = 'view-spa' and notes ? 'review';

select id, data->'address'->>'ko' as address, data->'geo' as geo, (select notes->'review' from public.shop_private where shop_id = 'view-spa') as review from public.shops where id = 'view-spa';

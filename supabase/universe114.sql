-- ===============================================================
-- universe114: 💆 새 업체 초안 '티엔푹 마사지 & 스파' (Massage & Spa Thiên Phúc · 다낭) (2026-12-20)
--  · id = thien-phuc-massage-spa (기존 id 와 겹치면 아무것도 넣지 않아요 · 두 번 실행해도 한 번만)
--  · 비공개 초안(published = false) · '준비 중'(verified = false · 영업시간 · 메뉴 없음) → 공개해도 예약 없이 상담만 돼요
--  · 위치: Places API(New) 로 이름 + 주소를 찾아 주소가 같은 것을 확인 → gplace(장소 번호)와 위도 · 경도(geo)만 저장 · 구글 사진 · 후기 · 평점은 저장 안 함
--  · 구글 지도 링크(ftid)는 참고로만 shop_sources.crawled.src 에 적음 (ftid 는 장소 번호가 아니에요)
--  · 영업시간 · 메뉴 · 가격: 업체 공식 홈페이지를 못 찾았어요 → 비워 둠 (블로그 · 예약 대행 · 페이스북 가격은 쓰지 않음)
--  · 업체 연락처 · 담당자 · 계약 정보는 넣지 않아요 (공개 저장소)
--  · 실행 뒤 관리자 새로고침(F5) · 되돌리기는 파일 끝
insert into public.settings (key, value)
select 'backup_u114', coalesce(jsonb_object_agg(id, data), '{}'::jsonb) from public.shops where id = 'thien-phuc-massage-spa'
on conflict (key) do nothing;

insert into public.shops (id, data, sort, published, updated_by)
select 'thien-phuc-massage-spa', $j${"id": "thien-phuc-massage-spa", "cat": "massage", "city": "danang", "name": {"ko": "티엔푹 마사지 & 스파", "en": "Massage & Spa Thiên Phúc", "vi": "Massage & Spa Thiên Phúc"}, "address": {"ko": "82 Cao Xuân Dục, Hải Châu, Đà Nẵng 550000", "en": "82 Cao Xuan Duc, Hai Chau, Da Nang 550000", "vi": "82 Cao Xuân Dục, Hải Châu, Đà Nẵng 550000"}, "geo": [16.0881007, 108.2183488], "gplace": "ChIJ7cBJSQAZQjER-KUVwGZxq2Q", "map": "https://www.google.com/maps/search/?api=1&query=Massage+%26+Spa+Thi%C3%AAn+Ph%C3%BAc&query_place_id=ChIJ7cBJSQAZQjER-KUVwGZxq2Q", "open": "", "close": "", "closed": [], "staffLangs": [], "img": "", "imgPos": "50% 50%", "rating": 0, "reviews": 0, "verified": false, "desc": {"ko": "다낭 하이쩌우 구 Cao Xuân Dục 거리에 있는 마사지 · 스파예요.\n영업시간 · 메뉴 · 가격은 확인 중이에요. 상담으로 먼저 안내해 드려요.", "en": "A massage and spa in Hai Chau District, Da Nang, on Cao Xuan Duc Street.\nHours, menu and prices are being confirmed. Ask us and we will help first.", "vi": "Massage & spa trên đường Cao Xuân Dục, quận Hải Châu, Đà Nẵng.\nGiờ mở cửa, menu và giá đang được xác nhận. Hãy nhắn cho Uncle Day để được hỗ trợ trước."}, "tags": [], "recommend": {"ko": "", "en": "", "vi": ""}, "menu": []}$j$::jsonb,
       coalesce((select max(sort) from public.shops), 0) + 1, false, 'universe114'
 where not exists (select 1 from public.shops where id = 'thien-phuc-massage-spa');

insert into public.shop_sources (shop_id, review) values ('thien-phuc-massage-spa', 'todo') on conflict (shop_id) do nothing;
update public.shop_sources
   set review = 'todo', updated_at = now(),
       crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object(
         'address', '82 Cao Xuân Dục, Hải Châu, Đà Nẵng 550000',
         'src', '["https://www.google.com/maps?ftid=0x314219004949c0ed:0x64ab7166c015a5f8", "대표님 기본 정보 (2026-12-20)"]'::jsonb,
         'note_u114', '공식 홈페이지를 못 찾아 영업시간 · 메뉴 · 가격은 비어 있어요')
 where shop_id = 'thien-phuc-massage-spa';

insert into public.shop_private (shop_id, notes) values ('thien-phuc-massage-spa', '{}'::jsonb) on conflict (shop_id) do nothing;
update public.shop_private
   set notes = jsonb_set(coalesce(notes, '{}'::jsonb), '{review}',
         coalesce((select jsonb_agg(x) from jsonb_array_elements(coalesce(notes->'review', '[]'::jsonb)) x where x::text !~ '업체 공식 가격표|대표 사진 · 가격표|staffLangs'), '[]'::jsonb)
         || '["영업시간 · 메뉴 · 가격이 비어 있음 — 업체 공식 가격표(사진 · 메뉴판)를 받아 채우기", "대표 사진 · 가격표 사진 · 방문 전 참고 · 태그 · 추천이 비어 있음", "응대 가능한 언어(staffLangs)가 비어 있음 — 업체에 확인"]'::jsonb)
 where shop_id = 'thien-phuc-massage-spa';

insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', 'thien-phuc-massage-spa', '{}', 'universe114'
 where not exists (select 1 from public.search_synonyms where kind = 'shop' and target = 'thien-phuc-massage-spa');
update public.search_synonyms
   set words = (select array_agg(distinct w) from unnest(words || array['티엔푹','티엔푹스파','티엔푹 마사지','thien phuc','thien phuc spa','thien phuc massage','thiên phúc']) w),
       updated_at = now(), updated_by = 'universe114'
 where kind = 'shop' and target = 'thien-phuc-massage-spa';

select id, published, data->'name'->>'ko' as name, data->>'gplace' as gplace, data->>'verified' as verified, jsonb_array_length(data->'menu') as menus from public.shops where id = 'thien-phuc-massage-spa';
-- 되돌리기 (필요할 때만 · 이 업체를 이 SQL 로 만든 경우):
-- delete from public.search_synonyms where kind = 'shop' and target = 'thien-phuc-massage-spa';
-- delete from public.shops where id = 'thien-phuc-massage-spa' and updated_by = 'universe114';   -- shop_sources · shop_private 는 같이 지워져요

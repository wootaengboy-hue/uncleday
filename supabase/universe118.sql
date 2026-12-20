-- ===============================================================
-- universe118: 🏷️ 티엔푹 마사지 & 스파 해시태그 · 추천 검색어 (2026-12-20)
--  · 대표님이 직접 다녀온 내용만: 한국식 부항 관리 · 한방 마사지와 비슷한 관리 · 다낭 해주(Hải Châu)구 · 일반 마사지(가격표 메뉴)
--  · 의학적 표현(치료 · 효과 · 통증 · 한의사 · 한의원 등)은 쓰지 않았어요
--  · ⚠️ 부항 · 한방 마사지는 가격표 메뉴에 없어요 (대표님 방문 내용 기준) → 메뉴에 올릴 때 이름 · 가격 확인
--  · 태그: 이미 있는 태그는 지우지 않아요 · 새 태그 5개를 앞에 두고(업체 페이지는 앞 6개만 보여요) 겹치는 이름은 한 번만
--    (이미 있는 태그가 universe117 의 기본 3개가 아니면 새 태그를 뒤에 붙여요)
--  · 검색어: 이미 있는 것은 중복하지 않아요 (대소문자 무시) · '#해시태그로 보이기'(shown)는 건드리지 않아요
--  · 두 번 실행해도 한 번만 들어가요 · 백업 settings.backup_u118
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u118', jsonb_build_object('data', s.data, 'words', (select to_jsonb(y.words) from public.search_synonyms y where y.kind = 'shop' and y.target = s.id))
  from public.shops s where s.id = 'thien-phuc-massage-spa'
on conflict (key) do nothing;

update public.shops s
   set data = jsonb_set(s.data, '{tags}',
         case when jsonb_array_length(coalesce(s.data->'tags', '[]'::jsonb)) = 0
                or (jsonb_array_length(s.data->'tags') = 3
                    and (select count(*) from jsonb_array_elements(s.data->'tags') t where t->>'ko' in ('목 · 어깨', '타이 마사지', '부위별 치료')) = 3)
              then n.tags || coalesce((select jsonb_agg(t) from jsonb_array_elements(coalesce(s.data->'tags', '[]'::jsonb)) t
                                        where not exists (select 1 from jsonb_array_elements(n.tags) x where x->>'ko' = t->>'ko')), '[]'::jsonb)
              else coalesce(s.data->'tags', '[]'::jsonb) || coalesce((select jsonb_agg(x) from jsonb_array_elements(n.tags) x
                                        where not exists (select 1 from jsonb_array_elements(coalesce(s.data->'tags', '[]'::jsonb)) t where t->>'ko' = x->>'ko')), '[]'::jsonb)
         end, true),
       updated_at = now()
  from (select $j$[{"ko": "부항", "en": "Cupping", "vi": "Giác hơi"}, {"ko": "한방 마사지", "en": "Herbal massage", "vi": "Massage đông y"}, {"ko": "다낭 마사지", "en": "Da Nang massage", "vi": "Massage Đà Nẵng"}, {"ko": "한국식 관리", "en": "Korean-style care", "vi": "Chăm sóc kiểu Hàn"}, {"ko": "해주구", "en": "Hai Chau District", "vi": "Quận Hải Châu"}]$j$::jsonb as tags) n
 where s.id = 'thien-phuc-massage-spa';

insert into public.search_synonyms (kind, target, words, updated_by)
select 'shop', 'thien-phuc-massage-spa', '{}', 'universe118'
 where exists (select 1 from public.shops where id = 'thien-phuc-massage-spa')
   and not exists (select 1 from public.search_synonyms where kind = 'shop' and target = 'thien-phuc-massage-spa');
update public.search_synonyms
   set words = words || coalesce((select array_agg(n.w order by n.o) from unnest(array['다낭 부항', '다낭 한방마사지', '다낭 부항마사지', '다낭 한국식 마사지', '다낭 해주 마사지', 'Da Nang cupping massage', 'Da Nang Korean cupping', 'Da Nang herbal massage', 'giác hơi Đà Nẵng', 'massage đông y Đà Nẵng', 'massage Thiên Phúc', 'Thien Phuc', 'Thiên Phúc']) with ordinality as n(w, o)
                                   where not exists (select 1 from unnest(search_synonyms.words) e where lower(e) = lower(n.w))), '{}'),
       updated_at = now(), updated_by = 'universe118'
 where kind = 'shop' and target = 'thien-phuc-massage-spa';

-- 확인: tags 8개(새 5개가 앞) · words 에 새 검색어가 들어갔으면 돼요
select s.id, jsonb_array_length(s.data->'tags') as tags, (select string_agg(t->>'ko', ' / ') from jsonb_array_elements(s.data->'tags') t) as 태그, cardinality(y.words) as 검색어수
  from public.shops s left join public.search_synonyms y on y.kind = 'shop' and y.target = s.id where s.id = 'thien-phuc-massage-spa';
-- 되돌리기 (필요할 때만): update public.shops s set data = jsonb_set(s.data, '{tags}', (select value->'data'->'tags' from public.settings where key = 'backup_u118')) where s.id = 'thien-phuc-massage-spa' and exists (select 1 from public.settings where key = 'backup_u118');
--                       update public.search_synonyms set words = (select array(select jsonb_array_elements_text(value->'words')) from public.settings where key = 'backup_u118') where kind = 'shop' and target = 'thien-phuc-massage-spa' and exists (select 1 from public.settings where key = 'backup_u118' and jsonb_typeof(value->'words') = 'array');

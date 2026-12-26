-- ===============================================================
-- universe144: 💆 아리스파(ARI Spa · 다낭 안하이) 메뉴 · 엉클데이 가격표 (2026-12-26)
--  · 기준 = 대표님이 보낸 가게 메뉴판 사진 (달러 표기) · 사진에 업체 연락처 없음
--  · 메뉴판 한쪽에 '$1 = 23,000VND' 안내가 있어 동 가격 = 달러 × 23,000 으로 옮겼어요
--  · 메뉴 7가지 · 18줄 (스페셜 아리 스파 90 · 120 / 아로마 60 · 90 · 120 / 핫스톤 90 · 120 / 썬번 케어 90 · 120 / 임산부 진정 60 · 90 · 120 / 발 60 · 90 · 120 / 키즈 60 · 90 · 120)
--  · 썬번 케어 · 임산부 진정은 대표님 글에는 없고 메뉴판 사진에만 있어요 → 필요 없으면 관리자에서 지우기
--  · 한국어 · 베트남어 이름은 영어 메뉴 이름을 뜻 그대로 옮긴 것이라 확인이 필요해요
--  · 메뉴는 비어 있을 때만 · 방문 전 참고(팁)는 비어 있을 때만 · 태그 · 소개 · 영업시간은 안 건드려요
--  · '가격표' 맨 앞에 엉클데이 가격표 (images/boards/aria-spa-danang-2612.webp)
--  · 백업 settings.backup_u144 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u144', data from public.shops where id = 'aria-spa-danang'
on conflict (key) do nothing;

update public.shops
   set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 874000, "name": {"ko": "스페셜 아리 스파 마사지", "en": "Special Ari Spa Massage", "vi": "Massage Special Ari Spa"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 1035000, "name": {"ko": "스페셜 아리 스파 마사지", "en": "Special Ari Spa Massage", "vi": "Massage Special Ari Spa"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 644000, "name": {"ko": "아로마 마사지", "en": "Aroma Massage", "vi": "Massage tinh dầu (Aroma)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 828000, "name": {"ko": "아로마 마사지", "en": "Aroma Massage", "vi": "Massage tinh dầu (Aroma)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 989000, "name": {"ko": "아로마 마사지", "en": "Aroma Massage", "vi": "Massage tinh dầu (Aroma)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 828000, "name": {"ko": "핫스톤 마사지", "en": "Hotstone Massage", "vi": "Massage đá nóng (Hotstone)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 989000, "name": {"ko": "핫스톤 마사지", "en": "Hotstone Massage", "vi": "Massage đá nóng (Hotstone)"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 874000, "name": {"ko": "썬번 케어 마사지", "en": "Sunburn Care Massage", "vi": "Massage chăm sóc da cháy nắng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 989000, "name": {"ko": "썬번 케어 마사지", "en": "Sunburn Care Massage", "vi": "Massage chăm sóc da cháy nắng"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 644000, "name": {"ko": "임산부 진정 마사지", "en": "Pregnancy Calming Massage", "vi": "Massage dịu nhẹ cho bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 828000, "name": {"ko": "임산부 진정 마사지", "en": "Pregnancy Calming Massage", "vi": "Massage dịu nhẹ cho bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 989000, "name": {"ko": "임산부 진정 마사지", "en": "Pregnancy Calming Massage", "vi": "Massage dịu nhẹ cho bà bầu"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 529000, "name": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 667000, "name": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 805000, "name": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 60, "price": 529000, "name": {"ko": "키즈 마사지", "en": "Kids Massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 11세까지", "en": "Up to age 11", "vi": "Đến 11 tuổi"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 90, "price": 667000, "name": {"ko": "키즈 마사지", "en": "Kids Massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 11세까지", "en": "Up to age 11", "vi": "Đến 11 tuổi"}}, {"sec": {"ko": "마사지", "en": "Massage", "vi": "Massage"}, "min": 120, "price": 805000, "name": {"ko": "키즈 마사지", "en": "Kids Massage", "vi": "Massage trẻ em"}, "desc": {"ko": "만 11세까지", "en": "Up to age 11", "vi": "Đến 11 tuổi"}}]$j$::jsonb)
 where id = 'aria-spa-danang' and jsonb_array_length(coalesce(data->'menu', '[]'::jsonb)) = 0;

update public.shops
   set data = jsonb_set(data, '{notice}', $j${"ko": "팁은 별도예요 (계산할 때 같이 내요): 60분 $2 · 90분 $3 · 120분 $4. 가게 메뉴판은 달러 표기이고, 동으로 낼 때는 $1 = 23,000₫ 기준이에요.", "en": "Tips are not included (paid with the bill): 60 min $2 · 90 min $3 · 120 min $4. The shop's menu is in US dollars; when paying in dong the rate is $1 = 23,000 VND.", "vi": "Chưa bao gồm tiền tip (trả cùng lúc thanh toán): 60 phút $2 · 90 phút $3 · 120 phút $4. Menu của quán tính bằng USD; khi trả bằng đồng, tỷ giá $1 = 23.000 VND."}$j$::jsonb, true)
 where id = 'aria-spa-danang' and coalesce(data->'notice'->>'ko', '') = '';

update public.shops
   set data = jsonb_set(data, '{menuImgs}',
     '[{"src": "/images/boards/aria-spa-danang-2612.webp", "cap": "엉클데이가 모아 정리한 가격표"}]'::jsonb
     || coalesce((select jsonb_agg(m.v order by m.n)
                    from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) with ordinality as m(v, n)
                   where coalesce(m.v->>'src', m.v#>>'{}') !~ 'boards/aria-spa-danang-2612'), '[]'::jsonb), true),
       updated_at = now()
 where id = 'aria-spa-danang';

-- 확인: menus = 18 · imgs = 1 · 첫 번째가 /images/boards/aria-spa-danang-2612.webp 면 돼요
select id, jsonb_array_length(data->'menu') as menus, jsonb_array_length(data->'menuImgs') as imgs, data->'menuImgs'->0->>'src' as first
  from public.shops where id = 'aria-spa-danang';

-- 되돌리기 (필요할 때만): update public.shops s set data = (select value from public.settings where key = 'backup_u144') where s.id = 'aria-spa-danang' and exists (select 1 from public.settings where key = 'backup_u144');

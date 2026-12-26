-- ===============================================================
-- universe145: 💆 51 스파(51 Spa · 다낭) 메뉴 · 엉클데이 가격표 (2026-12-26)
--  · 기준 = 대표님이 보낸 가게 메뉴판 사진 (한국어 · 동(VND) 표기) · 사진에 업체 연락처 없음
--  · 메뉴 13줄: 발 마사지 45 · 60 · 90 · 120분 / 전신 마사지 45 · 60 · 90 · 120분 / 치료 마사지 90 · 120분 / 타이 마사지 60 · 90 · 120분
--  · 메뉴 이름 = 메뉴판의 구성 문구(예: 약초에 발을 담그세요 + 에센셜 오일 마사지) 그대로 · 타이 마사지는 분류 이름 그대로, 영어 · 베트남어는 뜻 그대로 옮긴 것이라 확인이 필요해요
--  · 메뉴판의 달러($) 표기는 참고용이라 넣지 않았어요 (동 가격 기준)
--  · 영업시간 09:00~23:30 은 사이트 값과 같아요 · 메뉴는 비어 있을 때만 · 태그 · 소개 · 방문 전 참고는 안 건드려요
--  · '가격표' 맨 앞에 엉클데이 가격표 (images/boards/51-spa-danang-2612.webp)
--  · 백업 settings.backup_u145 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u145', data from public.shops where id = '51-spa-danang'
on conflict (key) do nothing;

update public.shops
   set data = data || jsonb_build_object('menu', $j$[{"sec": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}, "min": 45, "price": 350000, "name": {"ko": "약초에 발을 담그세요 + 에센셜 오일 마사지", "en": "Herbal foot soak + Essential oil massage", "vi": "Ngâm chân với thảo mộc + Massage tinh dầu"}}, {"sec": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}, "min": 60, "price": 400000, "name": {"ko": "약초에 발을 담그세요 + 에센셜 오일 마사지 + 핫스톤", "en": "Herbal foot soak + Essential oil massage + Hot stone", "vi": "Ngâm chân với thảo mộc + Massage tinh dầu + Đá nóng"}}, {"sec": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}, "min": 90, "price": 550000, "name": {"ko": "약초에 발을 담그세요 + 에센셜 오일 마사지 + 핫스톤 + 마스크", "en": "Herbal foot soak + Essential oil massage + Hot stone + Mask", "vi": "Ngâm chân với thảo mộc + Massage tinh dầu + Đá nóng + Mặt nạ"}}, {"sec": {"ko": "발 마사지", "en": "Foot Massage", "vi": "Massage chân"}, "min": 120, "price": 690000, "name": {"ko": "약초에 발을 담그세요 + 에센셜 오일 마사지 + 핫스톤 + 마스크", "en": "Herbal foot soak + Essential oil massage + Hot stone + Mask", "vi": "Ngâm chân với thảo mộc + Massage tinh dầu + Đá nóng + Mặt nạ"}}, {"sec": {"ko": "전신 마사지", "en": "Body Massage", "vi": "Massage toàn thân"}, "min": 45, "price": 350000, "name": {"ko": "에센셜 오일 마사지", "en": "Essential oil massage", "vi": "Massage tinh dầu"}}, {"sec": {"ko": "전신 마사지", "en": "Body Massage", "vi": "Massage toàn thân"}, "min": 60, "price": 400000, "name": {"ko": "에센셜 오일 마사지 + 핫스톤", "en": "Essential oil massage + Hot stone", "vi": "Massage tinh dầu + Đá nóng"}}, {"sec": {"ko": "전신 마사지", "en": "Body Massage", "vi": "Massage toàn thân"}, "min": 90, "price": 550000, "name": {"ko": "에센셜 오일 마사지 + 핫스톤 + 마스크", "en": "Essential oil massage + Hot stone + Mask", "vi": "Massage tinh dầu + Đá nóng + Mặt nạ"}}, {"sec": {"ko": "전신 마사지", "en": "Body Massage", "vi": "Massage toàn thân"}, "min": 120, "price": 690000, "name": {"ko": "약초에 발을 담그세요 + 에센셜 오일 마사지 + 핫스톤 + 마스크", "en": "Herbal foot soak + Essential oil massage + Hot stone + Mask", "vi": "Ngâm chân với thảo mộc + Massage tinh dầu + Đá nóng + Mặt nạ"}}, {"sec": {"ko": "치료 마사지", "en": "Therapeutic Massage", "vi": "Massage trị liệu"}, "min": 90, "price": 650000, "name": {"ko": "에센셜 오일을 이용한 마사지 요법 + 약초 + 핫스톤", "en": "Massage technique with essential oil + Herbs + Hot stone", "vi": "Kỹ thuật massage với tinh dầu + Thảo mộc + Đá nóng"}}, {"sec": {"ko": "치료 마사지", "en": "Therapeutic Massage", "vi": "Massage trị liệu"}, "min": 120, "price": 790000, "name": {"ko": "에센셜 오일을 이용한 마사지 요법 + 약초 + 핫스톤", "en": "Massage technique with essential oil + Herbs + Hot stone", "vi": "Kỹ thuật massage với tinh dầu + Thảo mộc + Đá nóng"}}, {"sec": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}, "min": 60, "price": 470000, "name": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}}, {"sec": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}, "min": 90, "price": 620000, "name": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}}, {"sec": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}, "min": 120, "price": 770000, "name": {"ko": "타이 마사지", "en": "Thai Massage", "vi": "Massage Thái"}}]$j$::jsonb)
 where id = '51-spa-danang' and jsonb_array_length(coalesce(data->'menu', '[]'::jsonb)) = 0;

update public.shops
   set data = jsonb_set(data, '{menuImgs}',
     '[{"src": "/images/boards/51-spa-danang-2612.webp", "cap": "엉클데이가 모아 정리한 가격표"}]'::jsonb
     || coalesce((select jsonb_agg(m.v order by m.n)
                    from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) with ordinality as m(v, n)
                   where coalesce(m.v->>'src', m.v#>>'{}') !~ 'boards/51-spa-danang-2612'), '[]'::jsonb), true),
       updated_at = now()
 where id = '51-spa-danang';

-- 확인: menus = 13 · 첫 번째가 /images/boards/51-spa-danang-2612.webp 면 돼요
select id, jsonb_array_length(data->'menu') as menus, jsonb_array_length(data->'menuImgs') as imgs, data->'menuImgs'->0->>'src' as first
  from public.shops where id = '51-spa-danang';

-- 되돌리기 (필요할 때만): update public.shops s set data = (select value from public.settings where key = 'backup_u145') where s.id = '51-spa-danang' and exists (select 1 from public.settings where key = 'backup_u145');

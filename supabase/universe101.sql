-- ===============================================================
-- universe101: 제이 스파 엉클데이 가격표 (2026-12-14)
--  · '가격표' 맨 앞에 엉클데이 가격표를 넣어요 (가게 가격표 사진은 그 뒤에 그대로)
--  · 메뉴 · 가격 · 소개 · 사진은 안 바꿔요
--  · 백업 settings.backup_u101 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u101', data from public.shops where id = 'j-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menuImgs}',
     '[{"src": "/images/boards/j-spa-2612.webp", "cap": "엉클데이 가격표 (2026년 12월 가게 가격표 기준)"}]'::jsonb
     || coalesce((select jsonb_agg(m.v order by m.n)
                    from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) with ordinality as m(v, n)
                   where coalesce(m.v->>'src', m.v#>>'{}') !~ 'boards/j-spa-2612'), '[]'::jsonb), true),
       updated_at = now()
 where id = 'j-spa';

-- 확인: 2장 · 첫 번째가 /images/boards/j-spa-2612.webp 면 돼요
select id, jsonb_array_length(data->'menuImgs') as imgs, data->'menuImgs'->0->>'src' as first
  from public.shops where id = 'j-spa';

-- 되돌리기:
-- update public.shops set data = jsonb_set(data, '{menuImgs}',
--   (select value->'menuImgs' from public.settings where key = 'backup_u101')) where id = 'j-spa';

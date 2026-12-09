-- ===============================================================
-- universe91: 응우온 스파 '가격표' 첫 번째에 엉클데이 가격표 (2026-12-09)
--  · 그림 images/boards/nguon-spa-2612.webp (tools/price-card.py · 가게 가격표 숫자로 새로 그림)
--  · 이미 올려 둔 가격표 사진은 그대로 두고 맨 앞에 붙여요 · 커플 패키지가 있는 사진 1장은 커플을 뺀 사진으로 (두 번 실행해도 한 번만)
--  · 백업 settings.backup_u91 · 실행 뒤 관리자 새로고침(F5)
-- ===============================================================
insert into public.settings (key, value)
select 'backup_u91', data from public.shops where id = 'nguon-spa'
on conflict (key) do nothing;

update public.shops
   set data = jsonb_set(data, '{menuImgs}', '[{"src": "/images/boards/nguon-spa-2612.webp", "cap": "엉클데이 가격표 (2026년 12월 가게 가격표 기준)"}]'::jsonb
         || coalesce((select jsonb_agg(m) from jsonb_array_elements(coalesce(data->'menuImgs', '[]'::jsonb)) m where m->>'src' !~ 'boards/nguon-spa-2612'), '[]'::jsonb), true)
 where id = 'nguon-spa';

-- 커플 패키지가 남아 있는 가격표 사진은 커플 부분을 뺀 사진으로 바꿔요
update public.shops
   set data = jsonb_set(data, '{menuImgs}',
         (select jsonb_agg(case when m->>'src' ~ 'nguon-spa-menu-mxfiqlyhoij' then jsonb_set(m, '{src}', '"/images/boards/nguon-spa-vip-2612.webp"'::jsonb) else m end order by n)
            from jsonb_array_elements(data->'menuImgs') with ordinality as t(m, n)))
 where id = 'nguon-spa' and data->>'menuImgs' ~ 'nguon-spa-menu-mxfiqlyhoij';

select id, jsonb_array_length(data->'menuImgs') as img_count, data->'menuImgs'->0->>'src' as first_img
  from public.shops where id = 'nguon-spa';

-- 되돌리기 (필요할 때만 주석을 풀고 실행) : 가격표 사진을 실행 전 상태로
-- update public.shops set data = jsonb_set(data, '{menuImgs}', (select value->'menuImgs' from public.settings where key = 'backup_u91')) where id = 'nguon-spa';

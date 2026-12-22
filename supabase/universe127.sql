-- universe127: 웰 스파(well-spa) 키즈 마사지 90분 추가 (2026-12-23)
--  universe126 에서 키즈 마사지 90분(580,000₫)을 잘못 뺐어서 다시 넣어요 (메뉴판: 발 마사지 · 키즈 마사지 60분 460,000 · 90분 580,000)
--  · 키즈 마사지 60분 바로 뒤에 넣음 · 이미 있으면 건너뜀 · 두 번 실행해도 같음
--  · 가격표 이미지 images/boards/well-spa-2612.webp 도 키즈 90분 포함으로 다시 만듦
--  · 백업 settings.backup_u127 · universe126 다음에 실행 · 실행 뒤 관리자 새로고침(F5)
insert into public.settings (key, value)
select 'backup_u127', data from public.shops where id = 'well-spa'
on conflict (key) do nothing;
update public.shops
   set data = jsonb_set(data, '{menu}', (
         select jsonb_agg(e.m order by e.o, e.k)
           from (
             select m, o, k from (
               select m, ord::int * 10 as o, 0 as k from jsonb_array_elements(data->'menu') with ordinality t(m, ord)
               union all
               select jsonb_build_object('name', jsonb_build_object('ko','키즈 마사지','en','Kid Massage','vi','Massage cho trẻ'), 'min', 90, 'price', 580000),
                      (select ord::int * 10 from jsonb_array_elements(data->'menu') with ordinality t(m, ord) where m->'name'->>'ko' = '키즈 마사지' and (m->>'min')::int = 60 limit 1), 1
             ) x where m is not null and o is not null
           ) e
       ), true)
 where id = 'well-spa'
   and exists (select 1 from jsonb_array_elements(data->'menu') m where m->'name'->>'ko' = '키즈 마사지' and (m->>'min')::int = 60)
   and not exists (select 1 from jsonb_array_elements(data->'menu') m where m->'name'->>'ko' = '키즈 마사지' and (m->>'min')::int = 90);
-- 되돌리기: update public.shops set data = (select value from public.settings where key = 'backup_u127') where id = 'well-spa';

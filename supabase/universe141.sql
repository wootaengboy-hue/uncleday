-- universe141: 관리자 업체 목록 페이지 나눠 보기 (서버에서 검색 · 필터 · 정렬 · 페이지)
-- 하는 일: shops_page() 함수 하나 + 목록용 인덱스. 표 · 칸은 바꾸지 않고 값도 안 넣어요 (연락처 · 비밀값 없음).
-- 권한: 관리자 · 현장 영업 직원만 (함수는 호출한 사람의 권한으로 실행돼서 표의 잠금(RLS)을 그대로 따라요 · 현장 영업은 shop_private 를 못 읽어 수수료는 0 으로 보여요).
-- 실행 전 백업: 필요 없음 (읽기 전용 함수 + 인덱스). 두 번 실행해도 같아요.

-- 정렬용 · 이름 검색용 인덱스
create index if not exists shops_sort_id_idx on public.shops (sort, id);
create index if not exists shops_city_idx on public.shops ((data ->> 'city'));
create index if not exists shops_cat_idx on public.shops ((data ->> 'cat'));
do $$ begin
  create extension if not exists pg_trgm with schema extensions;
  execute 'create index if not exists shops_search_trgm on public.shops using gin ((lower(id || '' '' || (data -> ''name'')::text || '' '' || coalesce((data -> ''tags'')::text, ''''))) extensions.gin_trgm_ops)';
exception when others then raise notice '이름 검색 인덱스는 건너뛰었어요 (검색은 되지만 업체가 아주 많으면 느릴 수 있어요): %', sqlerrm;
end $$;

create or replace function public.shops_page(
  p_q text default null, p_city text default null, p_cat text default null, p_status text default null,
  p_sort text default 'sort', p_limit int default 20, p_offset int default 0) returns jsonb
language plpgsql stable set search_path = public as $$
declare lim int := least(greatest(coalesce(p_limit, 20), 1), 100); off int := greatest(coalesce(p_offset, 0), 0);
  q text := lower(btrim(coalesce(p_q, ''))); pat text; total bigint; rows jsonb; st jsonb;
begin
  if not public.is_staff() then raise exception 'denied'; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with f as (
    select s.id, s.sort, s.published, s.data, coalesce(sp.commission_rate, 0) as rate
    from shops s left join shop_private sp on sp.shop_id = s.id
    where (coalesce(p_city, '') = '' or s.data ->> 'city' = p_city)
      and (coalesce(p_cat, '') = '' or s.data ->> 'cat' = p_cat)
      and (q = '' or lower(s.id || ' ' || (s.data -> 'name')::text || ' ' || coalesce((s.data -> 'tags')::text, '')) like pat)
      and (coalesce(p_status, '') = ''
        or (p_status = 'review' and jsonb_typeof(s.data -> 'review') = 'array' and jsonb_array_length(s.data -> 'review') > 0)
        or (p_status = 'hidden' and s.published = false)
        or (p_status = 'norate' and coalesce(sp.commission_rate, 0) = 0)
        or (p_status = 'ok' and (s.data -> 'verified') is distinct from 'false'::jsonb)
        or (p_status = 'wait' and (s.data -> 'verified') is not distinct from 'false'::jsonb))
  ), c as (select count(*) as n from f),
  pg0 as (
    select f.*, row_number() over (order by case p_sort when 'name' then coalesce(data -> 'name' ->> 'ko', data -> 'name' ->> 'en', id) end,
             case p_sort when 'city' then data ->> 'city' end, case p_sort when 'cat' then data ->> 'cat' end,
             case p_sort when 'rate' then rate end desc nulls last, sort, id) as rn from f),
  pg as (select * from pg0 where rn > off and rn <= off + lim)
  select (select n from c), coalesce(jsonb_agg(jsonb_build_object(
      'id', pg.id, 'published', pg.published, 'rate', pg.rate, 'name', pg.data -> 'name', 'cat', pg.data ->> 'cat', 'city', pg.data ->> 'city',
      'img', pg.data ->> 'img', 'imgPos', pg.data ->> 'imgPos', 'best', coalesce((pg.data ->> 'best')::boolean, false),
      'verified', (pg.data -> 'verified') is distinct from 'false'::jsonb,
      'hasGeo', pg.data -> 'geo' is not null and pg.data -> 'geo' <> 'null'::jsonb, 'geoApprox', coalesce((pg.data ->> 'geoApprox')::boolean, false),
      'review', case when jsonb_typeof(pg.data -> 'review') = 'array' then pg.data -> 'review' else '[]'::jsonb end,
      'checks', coalesce(pg.data -> 'checks', '{}'::jsonb),
      'low', (select coalesce(jsonb_agg(jsonb_build_object('n', coalesce(m -> 'name' ->> 'ko', m -> 'name' ->> 'en', ''), 'p', (m ->> 'price')::numeric)), '[]'::jsonb)
              from jsonb_array_elements(case when jsonb_typeof(pg.data -> 'menu') = 'array' then pg.data -> 'menu' else '[]'::jsonb end) m
              where (m ->> 'price') ~ '^[0-9]+(\.[0-9]+)?$' and (m ->> 'price')::numeric > 0 and (m ->> 'price')::numeric < 10000)
    ) order by pg.rn), '[]'::jsonb) into total, rows from pg;
  select jsonb_build_object('all', count(*), 'ok', count(*) filter (where (data -> 'verified') is distinct from 'false'::jsonb),
    'review', count(*) filter (where jsonb_typeof(data -> 'review') = 'array' and jsonb_array_length(data -> 'review') > 0)) into st from shops;
  return jsonb_build_object('total', total, 'rows', rows, 'stats', st, 'limit', lim, 'offset', off);
end $$;
revoke all on function public.shops_page(text, text, text, text, text, int, int) from public, anon;
grant execute on function public.shops_page(text, text, text, text, text, int, int) to authenticated;

select 'universe141 완료' as msg, (select count(*) from shops) as shops;

-- 되돌리기 (필요할 때만):
-- drop function if exists public.shops_page(text, text, text, text, text, int, int);
-- drop index if exists public.shops_sort_id_idx, public.shops_city_idx, public.shops_cat_idx, public.shops_search_trgm;

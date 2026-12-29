-- universe180: 관리자 업체 목록에 '💬 사이트 예약 꺼짐' 거르기 + 줄마다 bookOff 표시 (shops_page 다시 정의)
-- 하는 일: shops_page 의 상태 거르기에 p_status = 'bookoff' (shops.data.bookOff = true 인 업체) 와 줄마다 'bookOff' 칸을 더해요
--          나머지는 universe153 과 똑같아요 · 표 · 값은 안 바꾸고 읽기 전용 함수라 백업이 필요 없어요 · 두 번 실행해도 같아요
-- 순서: universe179 실행 → 이 파일 실행 (이 SQL 을 안 돌려도 목록은 그대로 보이고 '사이트 예약 꺼짐' 거르기만 서버 쪽에서 안 먹어요)
-- 되돌리기: universe153.sql 의 shops_page 정의(32~81줄)를 다시 실행

create or replace function public.shops_page(
  p_q text default null, p_city text default null, p_cat text default null, p_status text default null,
  p_sort text default 'sort', p_limit int default 20, p_offset int default 0, p_gaps text default null) returns jsonb
language plpgsql stable set search_path = public as $$
declare lim int := least(greatest(coalesce(p_limit, 20), 1), 100); off int := greatest(coalesce(p_offset, 0), 0);
  q text := lower(btrim(coalesce(p_q, ''))); pat text; total bigint; rows jsonb; st jsonb; gaps_j jsonb;
  want text[] := coalesce((select array_agg(btrim(w)) from unnest(string_to_array(lower(coalesce(p_gaps, '')), ',')) w where btrim(w) <> ''), '{}');
begin
  if not public.is_staff() then raise exception 'denied'; end if;
  pat := '%' || replace(replace(replace(q, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  with f0 as (
    select s.id, s.sort, s.published, s.data, coalesce(sp.commission_rate, 0) as rate, public.shop_gaps(s.data) as gp
    from shops s left join shop_private sp on sp.shop_id = s.id
    where (coalesce(p_city, '') = '' or s.data ->> 'city' = p_city)
      and (coalesce(p_cat, '') = '' or s.data ->> 'cat' = p_cat)
      and (q = '' or lower(s.id || ' ' || (s.data -> 'name')::text || ' ' || coalesce((s.data -> 'tags')::text, '')) like pat)
      and (coalesce(p_status, '') = ''
        or (p_status = 'review' and jsonb_typeof(s.data -> 'review') = 'array' and jsonb_array_length(s.data -> 'review') > 0)
        or (p_status = 'hidden' and s.published = false)
        or (p_status = 'bookoff' and s.data ->> 'bookOff' = 'true')
        or (p_status = 'norate' and coalesce(sp.commission_rate, 0) = 0)
        or (p_status = 'ok' and (s.data -> 'verified') is distinct from 'false'::jsonb)
        or (p_status = 'wait' and (s.data -> 'verified') is not distinct from 'false'::jsonb))
  ), f as (select * from f0 where want <@ gp), c as (select count(*) as n from f),
  pg0 as (
    select f.*, row_number() over (order by case p_sort when 'name' then coalesce(data -> 'name' ->> 'ko', data -> 'name' ->> 'en', id) end,
             case p_sort when 'city' then data ->> 'city' end, case p_sort when 'cat' then data ->> 'cat' end,
             case p_sort when 'rate' then rate end desc nulls last, sort, id) as rn from f),
  pg as (select * from pg0 where rn > off and rn <= off + lim)
  select (select n from c), (select jsonb_build_object(
      'hours', count(*) filter (where 'hours' = any(gp)), 'langs', count(*) filter (where 'langs' = any(gp)), 'geo', count(*) filter (where 'geo' = any(gp)),
      'menu', count(*) filter (where 'menu' = any(gp)), 'price', count(*) filter (where 'price' = any(gp)), 'addr', count(*) filter (where 'addr' = any(gp)),
      'feat', count(*) filter (where 'feat' = any(gp))) from f), coalesce(jsonb_agg(jsonb_build_object(
      'id', pg.id, 'published', pg.published, 'rate', pg.rate, 'name', pg.data -> 'name', 'cat', pg.data ->> 'cat', 'city', pg.data ->> 'city',
      'img', pg.data ->> 'img', 'imgPos', pg.data ->> 'imgPos', 'best', coalesce((pg.data ->> 'best')::boolean, false),
      'verified', (pg.data -> 'verified') is distinct from 'false'::jsonb,
      'bookOff', (pg.data ->> 'bookOff') = 'true',
      'hasGeo', pg.data -> 'geo' is not null and pg.data -> 'geo' <> 'null'::jsonb, 'geoApprox', coalesce((pg.data ->> 'geoApprox')::boolean, false),
      'review', case when jsonb_typeof(pg.data -> 'review') = 'array' then pg.data -> 'review' else '[]'::jsonb end,
      'checks', coalesce(pg.data -> 'checks', '{}'::jsonb),
      'gaps', to_jsonb(pg.gp),
      'low', (select coalesce(jsonb_agg(jsonb_build_object('n', coalesce(m -> 'name' ->> 'ko', m -> 'name' ->> 'en', ''), 'p', (m ->> 'price')::numeric)), '[]'::jsonb)
              from jsonb_array_elements(case when jsonb_typeof(pg.data -> 'menu') = 'array' then pg.data -> 'menu' else '[]'::jsonb end) m
              where (m ->> 'price') ~ '^[0-9]+(\.[0-9]+)?$' and (m ->> 'price')::numeric > 0 and (m ->> 'price')::numeric < 10000)
    ) order by pg.rn), '[]'::jsonb) into total, gaps_j, rows from pg;
  -- 칩 숫자(gaps_j): 지금 보이는 목록(도시 · 분야 · 상태 · 검색어 + 켜 둔 칩) 안에서 그 정보가 비어 있는 업체 수 → 칩을 더 켜면 남는 수
  select jsonb_build_object('all', count(*), 'ok', count(*) filter (where (data -> 'verified') is distinct from 'false'::jsonb),
    'review', count(*) filter (where jsonb_typeof(data -> 'review') = 'array' and jsonb_array_length(data -> 'review') > 0), 'gaps', gaps_j) into st from shops;
  return jsonb_build_object('total', total, 'rows', rows, 'stats', st, 'limit', lim, 'offset', off);
end $$;
revoke all on function public.shops_page(text, text, text, text, text, int, int, text) from public, anon;
grant execute on function public.shops_page(text, text, text, text, text, int, int, text) to authenticated;

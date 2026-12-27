-- universe153: 관리자 업체 목록 '정보 없음 모아 보기' (shops_page 에 p_gaps 칸 추가 + shop_gaps 함수)
-- 하는 일: ① shop_gaps(data) = 한 업체에서 비어 있는 정보 이름 목록 (hours · langs · geo · menu · price · addr · feat)
--          ② shops_page() 를 다시 만들어요: 맨 끝에 p_gaps(쉼표로 이은 이름들 · 모두 비어 있는 업체만)가 늘고,
--             각 줄에 gaps(빈 정보 목록)가 붙고, stats.gaps 에 '지금 필터에서 비어 있는 업체 수'가 붙어요
-- 표 · 칸은 안 바꾸고 값도 안 넣어요 (읽기 전용 함수 · 연락처 · 비밀값 없음) · 두 번 실행해도 같아요
-- 권한: universe141 과 같아요 (관리자 · 현장 영업 직원만 · 호출한 사람의 권한으로 실행)
-- 순서: 이 SQL 실행 → 사이트 새로고침 (SQL 을 안 돌려도 화면은 예전처럼 보이고 '정보 없음' 칩은 눌러도 예전 방식으로 거를 수 있어요)
-- 백업: 필요 없어요 (함수만 바꿔요) · 되돌리기는 파일 끝

-- 같은 이름의 예전 함수(7칸)를 지워요: 남겨 두면 같은 이름 함수가 둘이 돼서 호출이 헷갈려요
drop function if exists public.shops_page(text, text, text, text, text, int, int);

create or replace function public.shop_gaps(d jsonb) returns text[]
language sql immutable set search_path = public as $$
  select array_remove(array[
    case when not coalesce((nullif(btrim(d ->> 'open'), '') is not null and nullif(btrim(d ->> 'close'), '') is not null)
                   or (jsonb_typeof(d -> 'hours') = 'object' and d -> 'hours' <> '{}'::jsonb), false) then 'hours' end,
    case when not coalesce(jsonb_typeof(d -> 'staffLangs') = 'array' and jsonb_array_length(d -> 'staffLangs') > 0, false) then 'langs' end,
    case when d -> 'geo' is null or d -> 'geo' = 'null'::jsonb then 'geo' end,
    case when not coalesce(jsonb_typeof(d -> 'menu') = 'array' and jsonb_array_length(d -> 'menu') > 0, false) then 'menu' end,
    case when not coalesce(jsonb_typeof(d -> 'menu') = 'array' and exists (
           select 1 from jsonb_array_elements(d -> 'menu') m
           where (m ->> 'price') ~ '^[0-9]+(\.[0-9]+)?$' and (m ->> 'price')::numeric > 0), false) then 'price' end,
    case when not exists (select 1 from jsonb_each_text(case when jsonb_typeof(d -> 'address') = 'object' then d -> 'address' else '{}'::jsonb end) a
                          where btrim(a.value) <> '') then 'addr' end,
    case when not coalesce(jsonb_typeof(d -> 'feat') = 'object' and d -> 'feat' <> '{}'::jsonb, false) then 'feat' end
  ], null);
$$;
revoke all on function public.shop_gaps(jsonb) from public, anon;
grant execute on function public.shop_gaps(jsonb) to authenticated;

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
        or (p_status = 'norate' and coalesce(sp.commission_rate, 0) = 0)
        or (p_status = 'ok' and (s.data -> 'verified') is distinct from 'false'::jsonb)
        or (p_status = 'wait' and (s.data -> 'verified') is not distinct from 'false'::jsonb))
  ), f as (select * from f0 where want <@ gp), c as (select count(*) as n from f),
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
      'gaps', to_jsonb(pg.gp),
      'low', (select coalesce(jsonb_agg(jsonb_build_object('n', coalesce(m -> 'name' ->> 'ko', m -> 'name' ->> 'en', ''), 'p', (m ->> 'price')::numeric)), '[]'::jsonb)
              from jsonb_array_elements(case when jsonb_typeof(pg.data -> 'menu') = 'array' then pg.data -> 'menu' else '[]'::jsonb end) m
              where (m ->> 'price') ~ '^[0-9]+(\.[0-9]+)?$' and (m ->> 'price')::numeric > 0 and (m ->> 'price')::numeric < 10000)
    ) order by pg.rn), '[]'::jsonb) into total, rows from pg;
  -- 칩 숫자: 위의 도시 · 분야 · 상태 · 검색어 조건 안에서, 정보가 비어 있는 업체 수
  select jsonb_build_object(
      'hours', count(*) filter (where 'hours' = any(gp)), 'langs', count(*) filter (where 'langs' = any(gp)), 'geo', count(*) filter (where 'geo' = any(gp)),
      'menu', count(*) filter (where 'menu' = any(gp)), 'price', count(*) filter (where 'price' = any(gp)), 'addr', count(*) filter (where 'addr' = any(gp)),
      'feat', count(*) filter (where 'feat' = any(gp))) into gaps_j
    from (select public.shop_gaps(s.data) as gp from shops s left join shop_private sp on sp.shop_id = s.id
          where (coalesce(p_city, '') = '' or s.data ->> 'city' = p_city) and (coalesce(p_cat, '') = '' or s.data ->> 'cat' = p_cat)
            and (q = '' or lower(s.id || ' ' || (s.data -> 'name')::text || ' ' || coalesce((s.data -> 'tags')::text, '')) like pat)
            and (coalesce(p_status, '') = ''
              or (p_status = 'review' and jsonb_typeof(s.data -> 'review') = 'array' and jsonb_array_length(s.data -> 'review') > 0)
              or (p_status = 'hidden' and s.published = false)
              or (p_status = 'norate' and coalesce(sp.commission_rate, 0) = 0)
              or (p_status = 'ok' and (s.data -> 'verified') is distinct from 'false'::jsonb)
              or (p_status = 'wait' and (s.data -> 'verified') is not distinct from 'false'::jsonb))) z;
  select jsonb_build_object('all', count(*), 'ok', count(*) filter (where (data -> 'verified') is distinct from 'false'::jsonb),
    'review', count(*) filter (where jsonb_typeof(data -> 'review') = 'array' and jsonb_array_length(data -> 'review') > 0), 'gaps', gaps_j) into st from shops;
  return jsonb_build_object('total', total, 'rows', rows, 'stats', st, 'limit', lim, 'offset', off);
end $$;
revoke all on function public.shops_page(text, text, text, text, text, int, int, text) from public, anon;
grant execute on function public.shops_page(text, text, text, text, text, int, int, text) to authenticated;

-- 실행 결과: fns = 2 이면 성공이에요 (shop_gaps · shops_page 각각 하나)
select count(*) as fns from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'public' and p.proname in ('shop_gaps', 'shops_page');

-- 되돌리기 (필요할 때만): drop function if exists public.shops_page(text, text, text, text, text, int, int, text); drop function if exists public.shop_gaps(jsonb);
--   그다음 supabase/universe141.sql 의 shops_page 부분(함수 · revoke · grant)을 다시 실행하면 예전 정의로 돌아가요

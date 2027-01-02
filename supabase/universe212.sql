-- universe212: 여행자 정보 › 환전소 (1단계: 표 · 권한 · 손님용 읽기 함수)
-- 연락처 · 개인정보 없음(구조만). 두 번 실행해도 안전해요.
-- 실행 전 백업: 새 표만 만들고 기존 표는 건드리지 않아서 백업할 표가 없어요.
-- 손님이 읽는 길은 exchange_public() 하나뿐이에요. 표 세 개는 모두 관리자(full)만 읽고 써요(현장 영업 계정 제외).

create table if not exists public.exchange_shops (
  id          text primary key,                                   -- 예: ex-012
  city        text not null,                                      -- cities.js 의 도시 id
  area        text,                                               -- 생활권(한시장 · 미케비치 …) · 근거가 없으면 null
  name        text not null,
  name_local  text,
  kind        text not null default 'other' check (kind in ('bank','gold','mart','airport','hotel','other')),
  address     text,
  hours_text  text,                                               -- 비우면 손님 화면에 '영업시간 방문 전 확인'
  currencies  text[] not null default '{}',
  verify_level text not null default 'review' check (verify_level in ('rate','uncle','review')),
  warn_note   jsonb not null default '{}'::jsonb,                 -- {ko,en,vi} 주의 문구
  place_id    text,                                               -- 구글 place_id(사진 · 후기는 저장 안 함)
  lat         double precision,
  lng         double precision,
  status      text not null default 'hidden' check (status in ('published','hidden')),
  sort        integer not null default 0,
  updated_at  timestamptz not null default now()
);
create index if not exists exchange_shops_city_idx on public.exchange_shops (city, status);

create table if not exists public.exchange_private (
  shop_id      text primary key references public.exchange_shops(id) on delete cascade,
  phone        text,
  zalo         text,
  whatsapp     text,
  kakao        text,
  contact_raw  text,
  source_urls  text,
  source_note  text,                                              -- 조사 원문 메모(손님 화면에 안 나감)
  dup_of       text,                                              -- 합친 다른 줄의 자료 id
  raw_id       text unique                                        -- 조사 자료의 원래 id(다시 넣어도 중복이 안 생기게)
);

-- 2단계(환율 비교 · 계산기)에서 쓸 자리. 지금 화면은 '있으면 보여 주는 보너스'로만 읽어요.
create table if not exists public.exchange_rates (
  id            bigserial primary key,
  shop_id       text not null references public.exchange_shops(id) on delete cascade,
  usd100_vnd    bigint check (usd100_vnd is null or (usd100_vnd > 0 and usd100_vnd < 10000000)),
  krw50000_vnd  bigint check (krw50000_vnd is null or (krw50000_vnd > 0 and krw50000_vnd < 10000000)),
  rate_at       timestamptz not null,
  source        text not null check (source in ('vendor','staff')),
  entered_by    uuid default auth.uid(),
  created_at    timestamptz not null default now(),
  check (usd100_vnd is not null or krw50000_vnd is not null),
  check (rate_at <= now() + interval '10 minutes')
);
create index if not exists exchange_rates_shop_idx on public.exchange_rates (shop_id, rate_at desc);

create or replace function public.exchange_touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists exchange_shops_touch on public.exchange_shops;
create trigger exchange_shops_touch before update on public.exchange_shops
  for each row execute function public.exchange_touch();

alter table public.exchange_shops   enable row level security;
alter table public.exchange_private enable row level security;
alter table public.exchange_rates   enable row level security;

drop policy if exists exchange_shops_admin   on public.exchange_shops;
drop policy if exists exchange_private_admin on public.exchange_private;
drop policy if exists exchange_rates_admin   on public.exchange_rates;
create policy exchange_shops_admin   on public.exchange_shops   for all using (public.is_admin()) with check (public.is_admin());
create policy exchange_private_admin on public.exchange_private for all using (public.is_admin()) with check (public.is_admin());
create policy exchange_rates_admin   on public.exchange_rates   for all using (public.is_admin()) with check (public.is_admin());
revoke all on public.exchange_shops, public.exchange_private, public.exchange_rates from anon;
revoke all on public.exchange_shops, public.exchange_private, public.exchange_rates from public;
grant select, insert, update, delete on public.exchange_shops, public.exchange_private, public.exchange_rates to authenticated;   -- 실제 접근은 위 정책(관리자 full)만 통과
grant usage, select on sequence public.exchange_rates_id_seq to authenticated;

-- 손님이 읽는 유일한 길: 공개된 곳만 · 연락처 칸 없음 · 시세는 48시간 안의 최신 1건만(24시간이 지나면 stale=true)
create or replace function public.exchange_public()
returns jsonb language sql stable security definer set search_path = public as $$
  select coalesce(jsonb_agg(x order by (x->>'sort')::int, x->>'name'), '[]'::jsonb) from (
    select jsonb_build_object(
      'id', s.id, 'city', s.city, 'area', s.area, 'name', s.name, 'name_local', s.name_local,
      'kind', s.kind, 'address', s.address, 'hours_text', s.hours_text, 'currencies', s.currencies,
      'verify_level', s.verify_level, 'warn_note', s.warn_note, 'place_id', s.place_id,
      'lat', s.lat, 'lng', s.lng, 'sort', s.sort,
      'rate', case when r.id is null then null else jsonb_build_object(
        'usd100_vnd', r.usd100_vnd, 'krw50000_vnd', r.krw50000_vnd, 'rate_at', r.rate_at, 'source', r.source,
        'stale', r.rate_at < now() - interval '24 hours') end
    ) as x
    from public.exchange_shops s
    left join lateral (
      select * from public.exchange_rates e
      where e.shop_id = s.id and e.rate_at >= now() - interval '48 hours' and e.rate_at <= now()
      order by e.rate_at desc, e.id desc limit 1) r on true
    where s.status = 'published'
  ) t
$$;
revoke all on function public.exchange_public() from public;
grant execute on function public.exchange_public() to anon, authenticated;

-- ── 되돌리기(필요할 때만 주석을 풀어 실행) ──
-- drop function if exists public.exchange_public();
-- drop table if exists public.exchange_rates;
-- drop table if exists public.exchange_private;
-- drop table if exists public.exchange_shops;
-- drop function if exists public.exchange_touch();

-- universe205 — 업체 영업 보드 6칸 · 확정 1건 후보군 / 2건 컨택 대상 자동 이동 · 테스트 업체 숨기기 (구조만 · 연락처 · 개인정보 없음)
-- 먼저 universe189 · 190 · 191 (영업 후보 자동 등록) 이 실행돼 있어야 해요. 두 번 실행해도 같아요.
--
-- 화면의 6칸과 기존 단계(stage)의 대응 — 기존 카드는 지우거나 옮기지 않아요 (묶어서 보여 줄 뿐이에요)
--   후보군        = found                       (확정 1건 · 자동 등록)
--   컨택 대상     = target  (새 단계)            (확정 2건 이상이 되면 자동 이동)
--   연락함        = contacted
--   답변·협의 중  = meeting · positive · negotiating
--   계약          = signed · live               (계약서가 서명된 업체는 단계와 상관없이 이 칸)
--   보류·거절     = hold
--
-- 규칙
--  · 확정 건수 = 예약 상태 confirmed · visited · settled 만 (취소 · 🧪 테스트 예약 · 🧪 테스트 업체의 예약은 뺌)
--  · 확정 1건 → 미입점 업체를 '후보군'에 자동 등록 (이미 있는 카드는 새로 안 만들어요)
--  · 확정 2건 이상 → 자동 등록 카드가 '후보군'에 그대로 있고 사람이 단계를 옮긴 적이 없으면 '컨택 대상'으로 자동 이동
--  · 자동 이동은 그 하나뿐이에요 · 사람이 옮긴 카드(stage_src = 'manual')는 덮어쓰지 않고 · 취소로 건수가 줄어도 카드는 그대로예요
--  · 테스트 업체 = shop_private.is_test · 카드(leads.is_test)는 지우지 않고 화면에서만 숨겨요
-- 1) 백업
insert into public.settings (key, value)
select 'backup_u205', jsonb_build_object('at', now(),
  'check', (select pg_get_constraintdef(oid) from pg_constraint where conname = 'leads_stage_check' and conrelid = 'public.leads'::regclass),
  'lead_auto_sync', pg_get_functiondef('public.lead_auto_sync(text)'::regprocedure),
  'leads_src', pg_get_functiondef('public.leads_src()'::regprocedure),
  'leads', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'stage', stage, 'auto', auto, 'bk_count', bk_count)), '[]'::jsonb) from public.leads))
on conflict (key) do nothing;

-- 2) 칸 · 단계
alter table public.leads        add column if not exists stage_src    text;                          -- 'manual' = 사람이 단계를 옮김 (없으면 자동 등록 그대로)
alter table public.leads        add column if not exists is_test      boolean not null default false; -- 테스트 업체의 카드 (화면에서 기본 숨김)
alter table public.leads        add column if not exists last_confirm timestamptz;                   -- 마지막으로 확정된 시각
alter table public.leads        add column if not exists board_note   text check (board_note is null or length(board_note) <= 120); -- 카드에 보이는 메모 한 줄
alter table public.shop_private add column if not exists is_test      boolean not null default false; -- 테스트 업체 표시 (관리자만 읽어요)
alter table public.leads drop constraint if exists leads_stage_check;
alter table public.leads add constraint leads_stage_check
  check (stage in ('found','target','contacted','meeting','positive','negotiating','signed','live','hold'));

-- 3) 마지막 확정 시각 (예약 이력의 첫 '확정' 기록 · 없으면 예약을 만든 시각)
create or replace function public.lead_confirm_at(p_shop text) returns timestamptz
language sql stable security definer set search_path = public as $$
  select max(t) from (
    select coalesce(
      (select min(e.at) from booking_events e where e.booking_id = b.id
         and ((e.action = 'created' and e.detail ->> 'status' in ('confirmed', 'visited'))
           or (e.action = 'status' and e.detail -> 'status' ->> 1 = 'confirmed'))),
      b.created_at) as t
    from bookings b
    where b.shop_id = p_shop and b.status in ('confirmed', 'visited', 'settled') and not public.booking_is_test(b.id)
  ) x $$;
revoke all on function public.lead_confirm_at(text) from public, anon, authenticated;

-- 4) 사람이 단계 · 담당자를 바꾸면 'manual' (자동 계산이 하는 변경은 app.lead_auto 표시로 구분)
create or replace function public.leads_src() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.assignee is distinct from old.assignee and coalesce(current_setting('app.lead_auto', true), '') <> '1' then
    new.assignee_src := 'manual';
  end if;
  if new.stage is distinct from old.stage and coalesce(current_setting('app.lead_auto', true), '') <> '1' then
    new.stage_src := 'manual';
  end if;
  return new;
end $$;
revoke all on function public.leads_src() from public, anon, authenticated;

-- 5) 영업 카드 숫자 갱신 + 후보군 등록 + 2건이면 컨택 대상
create or replace function public.lead_auto_sync(p_shop text) returns void
language plpgsql security definer set search_path = public as $$
declare n int; ppl int; f date; l date; lc timestamptz; lid uuid; a record; sh record; tst boolean;
begin
  if p_shop is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('lead_auto:' || p_shop));
  select coalesce(p.is_test, false) into tst from shop_private p where p.shop_id = p_shop;
  tst := coalesce(tst, false);
  if tst then   -- 테스트 업체: 카드는 지우지 않고 숨기기만 · 새 카드도 만들지 않아요
    update leads set is_test = true where shop_id = p_shop and not is_test;
    return;
  end if;
  update leads set is_test = false where shop_id = p_shop and is_test;
  select count(*), coalesce(sum(people), 0), min(visit_date), max(visit_date) into n, ppl, f, l
    from bookings k where k.shop_id = p_shop and k.status in ('confirmed', 'visited', 'settled') and not public.booking_is_test(k.id);
  lc := public.lead_confirm_at(p_shop);
  select id into lid from leads where shop_id = p_shop order by (auto), created_at limit 1;
  if lid is null then
    if n = 0 or not public.settle_is_light(p_shop) then return; end if;   -- 미입점 + 확정 이상 예약 있음 일 때만 새 후보
    select s.id, s.data into sh from shops s where s.id = p_shop;
    if sh.id is null then return; end if;
    select * into a from public.lead_pick_assignee(p_shop);
    perform set_config('app.lead_auto', '1', true);
    insert into leads (name, city, cat, map, shop_id, stage, assignee, assignee_src, auto, created_by, bk_count, bk_people, first_bk, last_bk, last_confirm, rate)
    values (coalesce(nullif(sh.data -> 'name' ->> 'ko', ''), p_shop), sh.data ->> 'city', sh.data ->> 'cat', nullif(sh.data ->> 'map', ''), p_shop,
            case when n >= 2 then 'target' else 'found' end,
            a.email, a.src, true, 'auto', n, ppl, f, l, lc, null);
    return;
  end if;
  -- 이미 있는 카드: 숫자만 바뀌었을 때 갱신 (건수가 줄어도 카드는 그대로)
  update leads set bk_count = n, bk_people = ppl, first_bk = f, last_bk = l, last_confirm = lc
   where id = lid and (bk_count, bk_people, first_bk, last_bk, last_confirm) is distinct from (n, ppl, f, l, lc);
  -- 확정 2건 이상: 자동 등록 카드가 '후보군'에 그대로 있고 사람이 옮긴 적이 없을 때만 '컨택 대상'으로
  if n >= 2 then
    perform set_config('app.lead_auto', '1', true);
    update leads set stage = 'target' where id = lid and auto and stage = 'found' and coalesce(stage_src, '') <> 'manual';
  end if;
  if exists (select 1 from leads where id = lid and assignee is null and coalesce(assignee_src, '') <> 'manual') then
    select * into a from public.lead_pick_assignee(p_shop);
    if a.email is not null then
      perform set_config('app.lead_auto', '1', true);
      update leads set assignee = a.email, assignee_src = a.src where id = lid and assignee is null;
    end if;
  end if;
end $$;
revoke all on function public.lead_auto_sync(text) from public, anon, authenticated;

-- 6) 테스트 표시를 바꾸면 그 업체의 카드도 맞춰요 (예약의 🧪 표시가 바뀌어도 건수를 다시 세요) · 실패해도 원래 저장은 그대로
create or replace function public.shop_private_lead_sync() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  begin perform public.lead_auto_sync(new.shop_id); exception when others then null; end;
  return null;
end $$;
revoke all on function public.shop_private_lead_sync() from public, anon, authenticated;
drop trigger if exists shop_private_lead_sync on public.shop_private;
create trigger shop_private_lead_sync after insert or update of is_test on public.shop_private for each row execute function public.shop_private_lead_sync();

create or replace function public.booking_events_lead_sync() returns trigger
language plpgsql security definer set search_path = public as $$
declare sid text;
begin
  if new.action in ('test_on', 'test_off') then
    begin
      select shop_id into sid from bookings where id = new.booking_id;
      perform public.lead_auto_sync(sid);
    exception when others then null;
    end;
  end if;
  return null;
end $$;
revoke all on function public.booking_events_lead_sync() from public, anon, authenticated;
drop trigger if exists booking_events_lead_sync on public.booking_events;
create trigger booking_events_lead_sync after insert on public.booking_events for each row execute function public.booking_events_lead_sync();

-- 7) 기존 카드 정리 (지우지 않아요)
--  · 사람이 단계를 옮긴 카드: 단계가 '후보군'(또는 이 파일이 자동으로 옮긴 '컨택 대상')이 아니거나 단계 변경 기록이 있으면 stage_src = 'manual'
update public.leads l set stage_src = 'manual'
 where l.stage_src is null
   and (l.stage not in ('found', 'target') or exists (select 1 from public.lead_logs g where g.lead_id = l.id and g.kind = 'stage'
                  and not (g.detail ->> 'from' = 'found' and g.detail ->> 'to' = 'target')));   -- 이 파일의 자동 이동 기록은 사람이 옮긴 것이 아니에요
--  · 이미 서명된 계약이 있는 업체의 카드는 입점 단계로 (계약 칸)
do $$
declare r record;
begin
  for r in select distinct l.shop_id from public.leads l
            where l.shop_id is not null and l.stage in ('found', 'target', 'contacted', 'meeting', 'positive', 'negotiating', 'signed')
              and exists (select 1 from public.contracts c where c.shop_id = l.shop_id and c.status = 'signed' and coalesce(c.is_test, false) = false)
  loop
    perform public.lead_sync_live(r.shop_id);
  end loop;
end $$;
--  · 확정 건수 · 마지막 확정 시각 다시 세기 + 2건 이상인 자동 카드를 컨택 대상으로
do $$
declare r record;
begin
  for r in select distinct shop_id from (
             select shop_id from public.bookings where status in ('confirmed', 'visited', 'settled')
             union select shop_id from public.leads) x
           where shop_id is not null
  loop
    perform public.lead_auto_sync(r.shop_id);
  end loop;
end $$;

-- 확인: 단계별 카드 수 (옮김표) — 화면의 칸 이름으로 묶어 보여 줘요
select case stage when 'found' then '1 후보군' when 'target' then '2 컨택 대상' when 'contacted' then '3 연락함'
                  when 'meeting' then '4 답변·협의 중 (서비스 설명)' when 'positive' then '4 답변·협의 중 (긍정)' when 'negotiating' then '4 답변·협의 중 (협의)'
                  when 'signed' then '5 계약 (서명)' when 'live' then '5 계약 (입점)' else '6 보류·거절' end as 칸,
       count(*) as 카드, count(*) filter (where stage_src = 'manual') as 사람이_옮김, count(*) filter (where is_test) as 테스트
  from public.leads group by 1 order by 1;

-- ↩ 되돌리기 (카드는 지우지 않아요) — 아래를 차례로 실행
--   drop trigger if exists booking_events_lead_sync on public.booking_events;
--   drop trigger if exists shop_private_lead_sync on public.shop_private;
--   drop function if exists public.booking_events_lead_sync(), public.shop_private_lead_sync(), public.lead_confirm_at(text);
--   update public.leads set stage = 'found' where stage = 'target';
--   alter table public.leads drop constraint if exists leads_stage_check;
--   alter table public.leads add constraint leads_stage_check check (stage in ('found','contacted','meeting','positive','negotiating','signed','live','hold'));
--   (이전 함수) select value ->> 'lead_auto_sync' from settings where key = 'backup_u205';  -- 나온 글을 실행
--   (이전 함수) select value ->> 'leads_src' from settings where key = 'backup_u205';       -- 나온 글을 실행
--   alter table public.leads drop column if exists stage_src, drop column if exists is_test, drop column if exists last_confirm, drop column if exists board_note;
--   alter table public.shop_private drop column if exists is_test;

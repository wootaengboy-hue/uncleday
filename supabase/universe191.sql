-- universe191 — 업체 영업 자동 등록 기준을 '예약 확정 이상'으로 (개인정보 없음 · 두 번 실행해도 같아요)
-- 전: 예약이 1건이라도 생기면(접수 · 취소 포함) 카드 자동 등록
-- 후: 예약이 확정(confirmed) · 방문 완료(visited) · 정산 완료(settled)가 된 미입점 업체만 · 카드의 예약 건수 · 인원 · 날짜도 같은 기준
-- 되돌리기: 맨 아래 주석

insert into public.settings (key, value)
values ('backup_u191', jsonb_build_object('at', now(), 'def', pg_get_functiondef('public.lead_auto_sync(text)'::regprocedure)))
on conflict (key) do nothing;

create or replace function public.lead_auto_sync(p_shop text) returns void
language plpgsql security definer set search_path = public as $$
declare n int; ppl int; f date; l date; lid uuid; a record; sh record;
begin
  if p_shop is null then return; end if;
  perform pg_advisory_xact_lock(hashtext('lead_auto:' || p_shop));
  select count(*), coalesce(sum(people), 0), min(visit_date), max(visit_date) into n, ppl, f, l
    from bookings k where k.shop_id = p_shop and k.status in ('confirmed', 'visited', 'settled') and not public.booking_is_test(k.id);
  select id into lid from leads where shop_id = p_shop order by (auto) , created_at limit 1;
  if lid is null then
    if n = 0 or not public.settle_is_light(p_shop) then return; end if;   -- 미입점 + 확정 이상 예약 있음 일 때만 새 후보
    select s.id, s.data into sh from shops s where s.id = p_shop;
    if sh.id is null then return; end if;
    select * into a from public.lead_pick_assignee(p_shop);
    perform set_config('app.lead_auto', '1', true);
    insert into leads (name, city, cat, map, shop_id, stage, assignee, assignee_src, auto, created_by, bk_count, bk_people, first_bk, last_bk, rate)
    values (coalesce(nullif(sh.data -> 'name' ->> 'ko', ''), p_shop), sh.data ->> 'city', sh.data ->> 'cat', nullif(sh.data ->> 'map', ''), p_shop, 'found',
            a.email, a.src, true, 'auto', n, ppl, f, l, null);
    return;
  end if;
  update leads set bk_count = n, bk_people = ppl, first_bk = f, last_bk = l
   where id = lid and (bk_count, bk_people, first_bk, last_bk) is distinct from (n, ppl, f, l);
  if exists (select 1 from leads where id = lid and assignee is null and coalesce(assignee_src, '') <> 'manual') then
    select * into a from public.lead_pick_assignee(p_shop);
    if a.email is not null then
      perform set_config('app.lead_auto', '1', true);
      update leads set assignee = a.email, assignee_src = a.src where id = lid and assignee is null;
    end if;
  end if;
end $$;
revoke all on function public.lead_auto_sync(text) from public, anon, authenticated;

-- 이미 자동으로 만들어진 카드 정리 (직접 실행 · 먼저 숫자만 보려면 p_dry = true)
-- 지우는 것: 자동 등록(auto) · 단계가 아직 '예약 발생' · 사람이 담당을 바꾼 적 없음 · 확정 이상 예약 0건 · 할 일 · 댓글 · 연락 기록 · 다음 할 일 없음
create or replace function public.lead_auto_prune(p_dry boolean default true) returns int
language plpgsql security definer set search_path = public as $$
declare ids uuid[]; n int;
begin
  if auth.uid() is not null and not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  perform public.lead_auto_backfill();   -- 숫자부터 새 기준으로 맞춰요
  select coalesce(array_agg(l.id), '{}') into ids from leads l
   where l.auto and l.stage = 'found' and coalesce(l.assignee_src, '') <> 'manual' and coalesce(l.bk_count, 0) = 0
     and l.next_action is null and l.next_date is null
     and not exists (select 1 from tasks t where t.lead_id = l.id)
     and not exists (select 1 from comments c where c.target_id::text = l.id::text)
     and not exists (select 1 from lead_logs g where g.lead_id = l.id and g.kind in ('call', 'msg', 'visit', 'memo'));
  n := coalesce(array_length(ids, 1), 0);
  if p_dry or n = 0 then return n; end if;
  insert into settings (key, value) values ('backup_u191_leads', (select jsonb_agg(to_jsonb(x)) from leads x where x.id = any(ids)))
    on conflict (key) do nothing;
  delete from leads where id = any(ids);
  return n;
end $$;
revoke all on function public.lead_auto_prune(boolean) from public, anon;
grant execute on function public.lead_auto_prune(boolean) to authenticated;

-- 사용:  select public.lead_auto_prune(true);   -- 지워질 카드 수만 보기
--        select public.lead_auto_prune(false);  -- 실제로 지우기 (지운 카드는 settings.backup_u191_leads 에 보관)
-- 되돌리기: settings.backup_u191.def 로 lead_auto_sync 를 다시 만들고, backup_u191_leads 의 카드를 leads 에 다시 넣기 · drop function public.lead_auto_prune(boolean);

-- ===============================================================
-- universe115: 🕗 티엔푹 마사지 & 스파 영업시간 (2026-12-20)
--  · 매일(월~일) 08:30 ~ 19:00 · 휴무 칸(closed)은 비워 둠 · 마지막 입장 시간 같은 자료 없는 것은 넣지 않아요
--  · 12/24 · 12/25 는 시간이 다를 수 있다는 표시가 있었지만 영업시간 칸에는 반영하지 않아요
--  · 영업시간이 비어 있을 때만 채워요 (이미 값이 있으면 그대로) · 두 번 실행해도 한 번만
--  · 메뉴가 아직 없어서 '준비 중'(상담만) 상태는 그대로예요
insert into public.settings (key, value)
select 'backup_u115', coalesce(jsonb_object_agg(id, data), '{}'::jsonb) from public.shops where id = 'thien-phuc-massage-spa'
on conflict (key) do nothing;

update public.shops
   set data = data || jsonb_build_object('open', '08:30', 'close', '19:00', 'closed', '[]'::jsonb), updated_by = 'universe115', updated_at = now()
 where id = 'thien-phuc-massage-spa' and coalesce(data->>'open', '') = '' and coalesce(data->>'close', '') = '';

update public.shop_sources
   set crawled = coalesce(crawled, '{}'::jsonb) || jsonb_build_object('hours', '매일 08:30 - 19:00'), updated_at = now()
 where shop_id = 'thien-phuc-massage-spa' and coalesce(crawled->>'hours', '') = '';

select id, data->>'open' as open, data->>'close' as close, data->'closed' as closed from public.shops where id = 'thien-phuc-massage-spa';
-- 되돌리기 (필요할 때만): update public.shops s set data = (select value -> s.id from public.settings where key = 'backup_u115') where s.id = 'thien-phuc-massage-spa' and exists (select 1 from public.settings where key = 'backup_u115' and value ? s.id);

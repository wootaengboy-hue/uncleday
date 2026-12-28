-- universe166: 사진 검수 '출처 일괄 적용'이 statement timeout 으로 실패하던 것 고침
-- 원인: media_orphan_why 가 업체마다 shop_media 를 orig_url / work_url 로 처음부터 끝까지 훑음 (색인 없음 · 110곳 한 번에 처리하면 제한 시간 초과)
-- 고침: ① shop_media 주소 색인 2개 ② 일괄 함수 3개에 실행 시간 60초 (함수 내용은 안 바뀜 · 백업 필요 없음)
-- 두 번 실행해도 같아요.

create index if not exists shop_media_orig_url_idx on public.shop_media (orig_url);
create index if not exists shop_media_work_url_idx on public.shop_media (work_url);
analyze public.shop_media;

alter function public.media_batch_source(text[], text) set statement_timeout = '60s';
alter function public.media_batch_down(text[]) set statement_timeout = '60s';
alter function public.media_batch_undo(bigint) set statement_timeout = '60s';

-- 되돌리기 (필요할 때만):
-- drop index if exists public.shop_media_orig_url_idx;
-- drop index if exists public.shop_media_work_url_idx;
-- alter function public.media_batch_source(text[], text) reset statement_timeout;
-- alter function public.media_batch_down(text[]) reset statement_timeout;
-- alter function public.media_batch_undo(bigint) reset statement_timeout;

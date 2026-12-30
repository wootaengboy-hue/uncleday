-- universe185 · 예약관련고객 줄에서 문의 정리를 고친 뒤 이력(customer_history)에 '문의 정리 수정' 한 줄 (관리자만)
--  · 새 함수 inq_tidy_note(고객 기록 번호, 요약 글) 하나만 더해요 (표 · 기존 데이터는 안 바꿔요 · 백업할 데이터 없음)
--  · 요약 글에는 업체 · 메뉴 · 날짜 · 인원만 담아요 (이름 · 연락처 없음 · 화면이 만들어 보내요 · 200자까지)
--  · 예약 상태(bookings.status)는 건드리지 않아요
--  · 이 SQL 을 안 돌려도 문의 정리 저장은 되고 이력 한 줄만 빠져요
--  · 두 번 실행해도 괜찮아요 (create or replace)
-- 되돌리기: drop function if exists public.inq_tidy_note(bigint, text);

create or replace function public.inq_tidy_note(p_log bigint, p_body text default null) returns void
language plpgsql security definer set search_path = public as $$
declare l customer_logs;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  select * into l from customer_logs where id = p_log and kind = 'crm';
  if not found then raise exception '기록을 찾을 수 없어요'; end if;
  insert into customer_history (at, actor, action, body, customer_id, thread_id, inquiry_id, src)
  values (now(), coalesce(nullif(actor_name(), ''), '관리자'), '문의 정리 수정', left(coalesce(p_body, ''), 200),
          l.customer_id, l.thread_id, l.inquiry_id, 't:' || l.id || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint)
  on conflict (src) do nothing;
end $$;
revoke all on function public.inq_tidy_note(bigint, text) from public, anon;
grant execute on function public.inq_tidy_note(bigint, text) to authenticated;

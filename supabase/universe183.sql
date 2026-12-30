-- universe183 · 예약관련고객 줄에서 희망 날짜 · 시간 · 인원 바로 입력 (관리자만)
--  · 새 함수 wish_set(고객 기록 번호, 날짜, 시간, 인원) 하나만 더해요 (표 · 기존 데이터는 안 바꿔요 · 백업할 데이터 없음)
--  · 고객 기록(customer_logs)의 희망 칸을 고치고, 원본(문의 기록 inquiries · 채팅 상담 기록 chat_notes)에도 같이 적어요
--    → 반영 뒤 문의 기록 창에서 고쳐도 값이 되돌아가지 않아요 (wish_sync 트리거가 같은 값을 옮겨요)
--  · 상태 · 예약 상태는 건드리지 않아요 · 이력(customer_history)에 '희망 날짜 입력' 또는 '희망 날짜 변경' 한 줄
--  · 두 번 실행해도 괜찮아요 (create or replace)
-- 되돌리기: drop function if exists public.wish_set(bigint, date, text, int);

create or replace function public.wish_set(p_log bigint, p_date date, p_time text default null, p_people int default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare l customer_logs; had boolean; txt text; wd text;
begin
  if not public.is_admin() then raise exception 'forbidden'; end if;
  if p_date is null then raise exception '날짜를 골라 주세요'; end if;
  if p_time is not null and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then raise exception '시간 형식이 맞지 않아요'; end if;
  if p_people is not null and (p_people < 1 or p_people > 30) then raise exception '인원은 1~30명이에요'; end if;
  select * into l from customer_logs where id = p_log and kind = 'crm';
  if not found then raise exception '기록을 찾을 수 없어요'; end if;
  had := l.wish_date is not null;
  -- 원본부터: 문의 기록 → 채팅 상담 기록 (트리거 wish_sync 가 고객 기록에 같은 값을 옮겨요)
  if l.inquiry_id is not null then
    update inquiries set wish_date = p_date, wish_time = p_time, wish_people = p_people where id = l.inquiry_id;
  elsif l.thread_id is not null then
    insert into chat_notes (thread_id, wish_date, wish_time, wish_people) values (l.thread_id, p_date, p_time, p_people)
    on conflict (thread_id) do update set wish_date = excluded.wish_date, wish_time = excluded.wish_time, wish_people = excluded.wish_people, updated_at = now();
  end if;
  update customer_logs set wish_date = p_date, wish_time = p_time, wish_people = p_people where id = l.id;
  wd := to_char(p_date, 'MM/DD') || '(' || substr('일월화수목금토', extract(dow from p_date)::int + 1, 1) || ')';
  txt := concat_ws(' · ', wd || coalesce(' ' || p_time, ''), case when p_people is not null then p_people || '명' end);
  insert into customer_history (at, actor, action, body, customer_id, thread_id, inquiry_id, src)
  values (now(), coalesce(nullif(actor_name(), ''), '관리자'), case when had then '희망 날짜 변경' else '희망 날짜 입력' end, txt,
          l.customer_id, l.thread_id, l.inquiry_id, 'w:' || l.id || ':' || (extract(epoch from clock_timestamp()) * 1000)::bigint)
  on conflict (src) do nothing;
  return jsonb_build_object('wish_date', p_date, 'wish_time', p_time, 'wish_people', p_people);
end $$;
revoke all on function public.wish_set(bigint, date, text, int) from public, anon;
grant execute on function public.wish_set(bigint, date, text, int) to authenticated;

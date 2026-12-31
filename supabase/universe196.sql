-- universe196: 알림에 '완료' 구분 (done_at) — 종 알림에서 완료된 알림을 기본 목록 · 숫자에서 빼요 (2026-12-31)
--  · 읽음(read_at)과 완료(done_at)는 따로예요 · 데이터는 지우지 않고 화면에서만 빼요
--  · 할 일이 '완료'가 되면 그 할 일의 알림이 자동으로 완료 (done_src='task') · 다시 열면 자동 완료만 풀려요
--  · 직접 [완료] · [모두 완료]를 누르면 done_src='manual' (할 일을 다시 열어도 그대로)
--  · 이미 완료된 할 일의 예전 알림은 한 번 정리해요 (백업: settings.backup_u196_notifications)
-- 두 번 실행해도 같아요

insert into public.settings (key, value)
select 'backup_u196_notifications', coalesce((select jsonb_agg(jsonb_build_object('id', n.id, 'read_at', n.read_at)) from public.notifications n), '[]'::jsonb)
on conflict (key) do nothing;

alter table public.notifications add column if not exists done_at timestamptz;
alter table public.notifications add column if not exists done_src text;   -- 'task' 자동 · 'manual' 직접
create index if not exists notifications_done_idx on public.notifications (recipient_email, done_at);

create or replace function public.notif_task_done() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'done' and old.status is distinct from 'done' then
    update notifications set done_at = now(), done_src = 'task'
     where target_type = 'task' and target_id = new.id and done_at is null and kind <> 'done';
  elsif new.status <> 'done' and old.status = 'done' then
    update notifications set done_at = null, done_src = null
     where target_type = 'task' and target_id = new.id and done_src = 'task';
  end if;
  return new;
end $$;
drop trigger if exists notif_task_done on public.tasks;
create trigger notif_task_done after update of status on public.tasks for each row execute function public.notif_task_done();

-- 이미 완료된 할 일의 예전 알림 정리
update public.notifications n set done_at = coalesce(t.done_at, t.updated_at, now()), done_src = 'task'
  from public.tasks t
 where n.target_type = 'task' and n.target_id = t.id and t.status = 'done' and n.done_at is null and n.kind <> 'done';

select count(*) filter (where done_at is not null) as 완료, count(*) filter (where done_at is null and read_at is null) as 안읽음_진행 from public.notifications;

-- ↩ 되돌리기:
--   drop trigger if exists notif_task_done on public.tasks; drop function if exists public.notif_task_done();
--   alter table public.notifications drop column if exists done_at, drop column if exists done_src;

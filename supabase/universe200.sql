-- ===============================================================
-- universe200: Claude 연결(MCP) 2단계 — 제안 승인 대기열 (2027-01-01)
--  · Claude 는 '문의 → 고객 기록 반영'을 직접 하지 못하고 제안(mcp_proposals)만 남겨요
--  · 사람이 관리자 화면(문의 기록 위쪽 상자)에서 [승인]해야 crm_reflect 가 실행돼요
--  · 승인 · 거절은 '사람이 로그인한 토큰'만 가능 (Claude 연결 토큰에는 client_id 가 있어 막혀요)
--  · 표는 직접 쓰기 금지 · 함수로만 · 제안 기록은 mcp_audit 에 남겨요 (연락처 · 본문 없음)
--  · 기존 표 · 함수는 바꾸지 않아요 (새 표 2개 + 함수 4개)
-- ===============================================================
create table if not exists public.mcp_proposals (
  id          uuid primary key default gen_random_uuid(),
  kind        text not null default 'reflect' check (kind in ('reflect')),
  status_to   text not null check (status_to in ('inquiry', 'booked', 'cancelled', 'visited')),
  inquiry_id  uuid,
  thread_id   uuid,
  note        text check (note is null or length(note) <= 500),
  state       text not null default 'pending' check (state in ('pending', 'approved', 'rejected')),
  created_by  uuid default auth.uid(),
  created_at  timestamptz not null default now(),
  decided_by  uuid,
  decided_at  timestamptz,
  result      jsonb,
  check (inquiry_id is not null or thread_id is not null)
);
create unique index if not exists mcp_proposals_open_uq on public.mcp_proposals
  (status_to, coalesce(inquiry_id::text, ''), coalesce(thread_id::text, '')) where state = 'pending';
alter table public.mcp_proposals enable row level security;
drop policy if exists admin_read on public.mcp_proposals;
create policy admin_read on public.mcp_proposals for select to authenticated using (public.is_admin());
revoke all on public.mcp_proposals from anon, authenticated;
grant select on public.mcp_proposals to authenticated;

create table if not exists public.mcp_audit (
  id         bigint generated always as identity primary key,
  at         timestamptz not null default now(),
  actor      uuid default auth.uid(),
  client_id  text,
  action     text not null,
  target     text
);
alter table public.mcp_audit enable row level security;
drop policy if exists admin_read on public.mcp_audit;
create policy admin_read on public.mcp_audit for select to authenticated using (public.is_admin());
revoke all on public.mcp_audit from anon, authenticated;
grant select on public.mcp_audit to authenticated;

-- Claude(또는 사람)가 제안을 남겨요 · 반영은 하지 않아요
create or replace function public.mcp_propose_reflect(p_status text, p_inquiry uuid default null, p_thread uuid default null, p_note text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_id uuid; v_cid text := nullif(auth.jwt() ->> 'client_id', '');
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if p_inquiry is null and p_thread is null then raise exception 'inquiry or thread required'; end if;
  if p_inquiry is not null and not exists (select 1 from public.inquiries where id = p_inquiry) then raise exception 'inquiry not found'; end if;
  if p_thread is not null and not exists (select 1 from public.chat_threads where id = p_thread) then raise exception 'thread not found'; end if;
  insert into public.mcp_proposals (status_to, inquiry_id, thread_id, note)
    values (p_status, p_inquiry, p_thread, left(p_note, 500))
    on conflict do nothing returning id into v_id;
  if v_id is null then return jsonb_build_object('ok', true, 'duplicate', true); end if;
  insert into public.mcp_audit (client_id, action, target) values (v_cid, 'propose_reflect', v_id::text);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- 사람이 승인 · 거절 (Claude 연결 토큰은 client_id 가 있어 거절돼요)
create or replace function public.mcp_proposal_decide(p_id uuid, p_approve boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r public.mcp_proposals%rowtype; v jsonb;
begin
  if not public.is_admin() then raise exception 'admin only'; end if;
  if nullif(auth.jwt() ->> 'client_id', '') is not null then raise exception 'human approval only'; end if;
  select * into r from public.mcp_proposals where id = p_id and state = 'pending' for update;
  if not found then raise exception 'proposal not pending'; end if;
  if p_approve then
    v := public.crm_reflect(r.status_to, r.thread_id, null, null, r.inquiry_id);
    update public.mcp_proposals set state = 'approved', decided_by = auth.uid(), decided_at = now(), result = v where id = p_id;
  else
    update public.mcp_proposals set state = 'rejected', decided_by = auth.uid(), decided_at = now() where id = p_id;
  end if;
  insert into public.mcp_audit (action, target) values (case when p_approve then 'approve' else 'reject' end, p_id::text);
  return jsonb_build_object('ok', true, 'approved', p_approve, 'reflect', v);
end $$;

-- 대기 중 제안 (문의 · 상담 기록의 이름 · 메모 요약과 함께 · 연락처 없음)
create or replace function public.mcp_proposals_open()
returns table (id uuid, status_to text, note text, created_at timestamptz, inquiry_id uuid, thread_id uuid, inq_body text, chat_note text)
language sql stable security definer set search_path = public as $$
  select p.id, p.status_to, p.note, p.created_at, p.inquiry_id, p.thread_id,
         left(i.body, 200), left(n.note, 200)
  from public.mcp_proposals p
  left join public.inquiries i on i.id = p.inquiry_id
  left join public.chat_notes n on n.thread_id = p.thread_id
  where p.state = 'pending' and public.is_admin()
  order by p.created_at
$$;

revoke all on function public.mcp_propose_reflect(text, uuid, uuid, text) from public, anon;
revoke all on function public.mcp_proposal_decide(uuid, boolean) from public, anon;
revoke all on function public.mcp_proposals_open() from public, anon;
grant execute on function public.mcp_propose_reflect(text, uuid, uuid, text) to authenticated;
grant execute on function public.mcp_proposal_decide(uuid, boolean) to authenticated;
grant execute on function public.mcp_proposals_open() to authenticated;

-- 되돌리기 (제안 기록이 함께 지워져요 · 이미 반영된 고객 기록은 그대로)
-- drop function if exists public.mcp_proposals_open();
-- drop function if exists public.mcp_proposal_decide(uuid, boolean);
-- drop function if exists public.mcp_propose_reflect(text, uuid, uuid, text);
-- drop table if exists public.mcp_audit;
-- drop table if exists public.mcp_proposals;

-- ===============================================================
-- universe172: 사진 검수 '판정 대기' 일괄 통과 — 기록 · 되돌리기 (2026-12-29)
--  · universe165 의 media_batches 표에 종류 'verdict' 를 더해요 (기존 기록 · 기능은 그대로)
--  · media_batch_verdict(사진 번호 목록, 'pass') : 고른 '판정 대기' 사진을 통과로 바꿔요 (관리자만 · 한 번에 1~300장)
--      → 서버가 다시 걸러서 건너뛰어요: 없는 사진 · 이미 판정함 · 바깥 사이트(site) 출처 · 문제 표시가 있는 사진 · 작업본 없음 · 구글 사진 의심
--      → '통과'는 사진을 손님에게 공개하는 것이 아니에요 (대표 사진 공개는 따로 [★ 대표 사진으로])
--  · media_batch_undo(기록 번호) : 'verdict' 기록이면 이전 판정으로 되돌려요 (그 사이 다시 판정한 사진은 그대로 둬요)
--  · 실행 전 판정 현황을 settings.backup_u172 에 백업 · 두 번 실행해도 같아요 · 연락처 · 개인정보 없음
--  · 되돌리기(이 SQL 자체): 맨 아래 주석
-- ===============================================================

insert into public.settings (key, value)
select 'backup_u172', jsonb_build_object('at', now(), 'media', coalesce((select jsonb_agg(jsonb_build_object('id', id, 'verdict', verdict, 'checked_at', checked_at, 'checked_by', checked_by)) from public.shop_media), '[]'::jsonb))
where not exists (select 1 from public.settings where key = 'backup_u172');

alter table public.media_batches drop constraint if exists media_batches_kind_check;
alter table public.media_batches add constraint media_batches_kind_check check (kind in ('source', 'down', 'verdict'));

create or replace function public.media_batch_verdict(p_ids bigint[], p_verdict text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare i bigint; m shop_media; me text := coalesce(auth.jwt() ->> 'email', '?'); ok jsonb := '[]'::jsonb; sk jsonb := '[]'::jsonb; sids text[] := '{}'; bid bigint; n int := 0;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_verdict <> 'pass' then raise exception '일괄 처리는 통과만 할 수 있어요'; end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 300 then raise exception '한 번에 1~300장까지 처리할 수 있어요'; end if;
  foreach i in array (select array(select distinct x from unnest(p_ids) x)) loop
    select * into m from shop_media where id = i for update;
    if m.id is null then sk := sk || jsonb_build_object('id', i, 'why', 'not_found'); continue; end if;
    if m.verdict <> 'none' then sk := sk || jsonb_build_object('id', i, 'why', 'not_none'); continue; end if;
    if m.source = 'site' then sk := sk || jsonb_build_object('id', i, 'why', 'site'); continue; end if;
    if coalesce(array_length(m.issues, 1), 0) > 0 then sk := sk || jsonb_build_object('id', i, 'why', 'issues'); continue; end if;
    if coalesce(m.work_url, '') = '' then sk := sk || jsonb_build_object('id', i, 'why', 'no_work'); continue; end if;
    if coalesce(m.orig_url, '') || ' ' || coalesce(m.work_url, '') || ' ' || coalesce(m.note, '') ~* '(googleusercontent|ggpht|gstatic\.com|maps\.google|google\.[a-z.]+/|goo\.gl|maps\.app)' then sk := sk || jsonb_build_object('id', i, 'why', 'google'); continue; end if;
    update shop_media set verdict = 'pass', checked_at = now(), checked_by = me where id = i;
    ok := ok || jsonb_build_object('media_id', i, 'shop_id', m.shop_id, 'prev_verdict', m.verdict, 'prev_checked_at', m.checked_at, 'prev_checked_by', m.checked_by);
    if not (m.shop_id = any (sids)) then sids := sids || m.shop_id; end if;
    n := n + 1;
  end loop;
  if n > 0 then
    insert into media_batches (actor, kind, shop_ids, undo, skipped) values (me, 'verdict', sids, ok, sk) returning id into bid;
  end if;
  return jsonb_build_object('batch', bid, 'applied', n, 'skipped', sk);
end $$;
revoke all on function public.media_batch_verdict(bigint[], text) from public, anon;
grant execute on function public.media_batch_verdict(bigint[], text) to authenticated;

create or replace function public.media_batch_undo(p_batch bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare b media_batches; e jsonb; me text := coalesce(auth.jwt() ->> 'email', '?'); done int := 0; kept int := 0; n int;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  select * into b from media_batches where id = p_batch for update;
  if b.id is null then raise exception '기록을 찾을 수 없어요'; end if;
  if b.undone_at is not null then raise exception '이미 되돌렸어요'; end if;
  for e in select * from jsonb_array_elements(b.undo) loop
    if b.kind = 'source' then
      delete from shop_media where id = (e ->> 'media_id')::bigint and verdict = 'none' and source = b.source;
      get diagnostics n = row_count;
    elsif b.kind = 'verdict' then
      -- 그 사이 다시 판정한 사진(통과가 아니거나 검사한 사람 · 시각이 달라진 것)은 그대로 둬요
      update shop_media set verdict = coalesce(e ->> 'prev_verdict', 'none'),
             checked_at = nullif(e ->> 'prev_checked_at', '')::timestamptz, checked_by = nullif(e ->> 'prev_checked_by', '')
       where id = (e ->> 'media_id')::bigint and verdict = 'pass' and checked_by = b.actor and checked_at >= b.at - interval '1 minute' and checked_at <= b.at + interval '1 minute';
      get diagnostics n = row_count;
    else
      update shops set data = data || jsonb_build_object('img', e ->> 'img'), updated_by = me
       where id = e ->> 'shop_id' and coalesce(data ->> 'img', '') = '';
      get diagnostics n = row_count;
    end if;
    if n > 0 then done := done + 1; else kept := kept + 1; end if;
  end loop;
  update media_batches set undone_at = now(), undone_by = me where id = b.id;
  return jsonb_build_object('undone', done, 'kept', kept, 'kind', b.kind, 'ids', to_jsonb(b.shop_ids));
end $$;
revoke all on function public.media_batch_undo(bigint) from public, anon;
grant execute on function public.media_batch_undo(bigint) to authenticated;

-- ===== 되돌리기 (필요할 때만 · 아래 주석을 풀어서 실행) =====
--  drop function if exists public.media_batch_verdict(bigint[], text);
--  -- media_batch_undo 는 universe165.sql 의 정의를 다시 실행하면 예전 모양으로 돌아가요
--  delete from public.media_batches where kind = 'verdict';
--  alter table public.media_batches drop constraint if exists media_batches_kind_check;
--  alter table public.media_batches add constraint media_batches_kind_check check (kind in ('source', 'down'));
--  delete from public.settings where key = 'backup_u172';

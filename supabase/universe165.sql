-- ===============================================================
-- universe165: 사진 검수 '출처 확인 필요' 일괄 처리 — 기록 · 되돌리기 (2026-12-28)
--  · 새 표 media_batches : 일괄 처리 기록 (언제 · 누가 · 어떤 출처로 · 어떤 업체 · 되돌리기용 이전 값) — 관리자만 읽어요
--  · media_batch_source(업체 id 목록, 출처) : 출처 일괄 적용. shop_media 에 '검사 전' 줄만 만들어요 (사진 공개 여부는 안 바뀜)
--      → 구글 사진 주소 · 바깥 사이트 주소 · 이미 출처 기록이 있는 사진은 서버가 건너뛰어요 (이유를 돌려줘요)
--  · media_batch_down(업체 id 목록)       : 일괄 내리기. 업체의 대표 사진 주소(data.img)만 지우고 이전 주소를 기록에 남겨요
--      → Storage 사진 파일은 지우지 않아요 · 되돌릴 수 있어요
--  · media_batch_undo(기록 번호)           : 되돌리기. 출처 적용 = 아직 '검사 전'인 줄만 지움 / 내리기 = 그 사이 새 사진이 없을 때만 주소를 되돌림
--  · 기존 표 · 함수는 바꾸지 않아요 (새 것만 만들어요) · 여러 번 실행해도 같아요 · 연락처 · 개인정보 없음
--  · 되돌리기(이 SQL 자체): 맨 아래 주석
-- ===============================================================

create table if not exists public.media_batches (
  id         bigserial primary key,
  at         timestamptz not null default now(),
  actor      text,
  kind       text not null check (kind in ('source', 'down')),
  source     text check (source in ('field', 'owner')),
  shop_ids   text[] not null default '{}',
  undo       jsonb not null default '[]'::jsonb,     -- source: [{shop_id, media_id}] · down: [{shop_id, img}]
  skipped    jsonb not null default '[]'::jsonb,     -- [{id, why}]
  undone_at  timestamptz,
  undone_by  text
);
alter table public.media_batches enable row level security;
drop policy if exists mb_admin_read on public.media_batches;
create policy mb_admin_read on public.media_batches for select to authenticated using (public.is_admin());
revoke all on public.media_batches from anon, authenticated;
grant select on public.media_batches to authenticated;

-- 건너뛰는 이유: 구글 사진 · 바깥 사이트 · 이미 기록 있음 · 사진 없음
create or replace function public.media_orphan_why(sid text) returns text
language sql stable security definer set search_path = public as $$
  select case
    when s.id is null or coalesce(s.data ->> 'img', '') = '' then 'no_img'
    when exists (select 1 from shop_media m where m.orig_url = s.data ->> 'img' or m.work_url = s.data ->> 'img') then 'has_record'
    when s.data ->> 'img' ~* '(googleusercontent|ggpht|gstatic\.com|maps\.google|google\.[a-z.]+/|goo\.gl|maps\.app)' then 'google'
    when s.data ->> 'img' ~* '^https?://' and s.data ->> 'img' !~ '/storage/v1/object/public/' and s.data ->> 'img' !~* '^https://(www\.)?uncleday\.com/' then 'ext'
    else '' end
  from (select sid as id) q left join shops s on s.id = q.id and s.published $$;
revoke all on function public.media_orphan_why(text) from public, anon, authenticated;

create or replace function public.media_batch_source(p_ids text[], p_source text) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid text; why text; mid bigint; img text; me text := coalesce(auth.jwt() ->> 'email', '?'); ok jsonb := '[]'::jsonb; sk jsonb := '[]'::jsonb; ids text[] := '{}'; bid bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_source not in ('field', 'owner') then raise exception '출처를 확인해 주세요'; end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 300 then raise exception '한 번에 1~300곳까지 처리할 수 있어요'; end if;
  foreach sid in array (select array(select distinct x from unnest(p_ids) x)) loop
    why := media_orphan_why(sid);
    if why <> '' then sk := sk || jsonb_build_object('id', sid, 'why', why); continue; end if;
    select data ->> 'img' into img from shops where id = sid;
    insert into shop_media (shop_id, source, orig_url, work_url, verdict, created_by) values (sid, p_source, img, img, 'none', me) returning id into mid;
    ok := ok || jsonb_build_object('shop_id', sid, 'media_id', mid); ids := ids || sid;
  end loop;
  if cardinality(ids) > 0 then
    insert into media_batches (actor, kind, source, shop_ids, undo, skipped) values (me, 'source', p_source, ids, ok, sk) returning id into bid;
  end if;
  return jsonb_build_object('batch', bid, 'applied', cardinality(ids), 'skipped', sk);
end $$;
revoke all on function public.media_batch_source(text[], text) from public, anon;
grant execute on function public.media_batch_source(text[], text) to authenticated;

create or replace function public.media_batch_down(p_ids text[]) returns jsonb
language plpgsql security definer set search_path = public as $$
declare sid text; why text; img text; me text := coalesce(auth.jwt() ->> 'email', '?'); ok jsonb := '[]'::jsonb; sk jsonb := '[]'::jsonb; ids text[] := '{}'; bid bigint;
begin
  if not is_admin() then raise exception '관리자만 할 수 있어요'; end if;
  if p_ids is null or cardinality(p_ids) = 0 or cardinality(p_ids) > 300 then raise exception '한 번에 1~300곳까지 처리할 수 있어요'; end if;
  foreach sid in array (select array(select distinct x from unnest(p_ids) x)) loop
    why := media_orphan_why(sid);
    if why in ('no_img', 'has_record') then sk := sk || jsonb_build_object('id', sid, 'why', why); continue; end if;   -- 구글 · 바깥 사이트 사진은 내릴 수 있어요
    select data ->> 'img' into img from shops where id = sid;
    update shops set data = data - 'img', updated_by = me where id = sid;
    ok := ok || jsonb_build_object('shop_id', sid, 'img', img); ids := ids || sid;
  end loop;
  if cardinality(ids) > 0 then
    insert into media_batches (actor, kind, shop_ids, undo, skipped) values (me, 'down', ids, ok, sk) returning id into bid;
  end if;
  return jsonb_build_object('batch', bid, 'applied', cardinality(ids), 'skipped', sk, 'ids', to_jsonb(ids));
end $$;
revoke all on function public.media_batch_down(text[]) from public, anon;
grant execute on function public.media_batch_down(text[]) to authenticated;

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
--  drop function if exists public.media_batch_undo(bigint);
--  drop function if exists public.media_batch_down(text[]);
--  drop function if exists public.media_batch_source(text[], text);
--  drop function if exists public.media_orphan_why(text);
--  drop table if exists public.media_batches;   -- 기록이 같이 지워져요 (일괄 처리를 되돌릴 수 없게 돼요)

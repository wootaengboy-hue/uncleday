-- universe138: 자동 백업을 '표 나눠 받기'로 바꿈 (57014 statement timeout 고침 · 빠진 표 자동 포함 · 표 대조 점검)
--  · 원인: backup_dump 한 번의 호출이 표 19개를 한 번에 JSON 으로 만들다가 익명 역할의 실행 시간 제한(57014)에 걸림
--  · 바뀐 것
--    1) backup_tables(t)  → 백업할 표 목록 + 제외한 표 + 대조 점검 (information_schema 에서 읽음 → 새 표가 생겨도 저절로 포함)
--    2) backup_table(t, 표이름, 시작, 개수) → 표 하나를 한 쪽씩 (기본 정렬: 기본키 → 없으면 ctid)
--    3) backup_done(t, 크기, 표 수, 메모) → 백업 끝났다고 기록 (관리자 백업 화면에 표시)
--    4) 위 세 함수에만 실행 시간 제한 120초 (set statement_timeout) · 다른 함수 · 역할 기본값은 그대로
--  · 예전 backup_dump(t) 는 그대로 둠 (새 방식이 한 번 성공한 뒤 정리 · 시간 제한 120초만 같이 적용)
--  · 열쇠 확인은 예전과 같음 (backup_keys 지문 · 틀리면 1초 쉬고 오류)
--  · 백업에서 빼는 표: 열쇠 · 세션 · 비밀값 · 시도 횟수 · 큰 로그 · 임시 백업 표 (아래 _backup_skip 에 이유)
--  · 이 파일에는 백업 데이터 · 연락처가 없어요 (함수 정의만)
--  · 백업: settings.backup_u138 (바꾸기 전 backup_dump 정의 · backup_keys 줄) · 두 번 실행해도 같음
-- ---------------------------------------------------------------------------------------

insert into public.settings (key, value)
select 'backup_u138', jsonb_build_object(
  'backup_dump', pg_get_functiondef('public.backup_dump(text)'::regprocedure),
  'keys', (select to_jsonb(k) - 'token_hash' from public.backup_keys k where id = 1))
where not exists (select 1 from public.settings where key = 'backup_u138');

alter table public.backup_keys add column if not exists last_tables int;
alter table public.backup_keys add column if not exists last_note text;

-- 백업에서 뺄 표인지 (이름이 같으면 true) · 새 표는 기본으로 백업에 들어가요
create or replace function public._backup_skip_names() returns text[]
language sql immutable set search_path = public as $$
  select array[
    'backup_keys',                        -- 백업 열쇠 지문 자체
    'chat_mail_cfg', 'slack_cfg',         -- 메일 · 슬랙 비밀값 (웹후크 주소 · 공유 비밀번호)
    'chat_mail_links', 'staff_tokens', 'board_sessions', 'zalo_link_codes', 'owner_push_subscriptions', -- 일회용 열쇠 · 로그인 · 알림 구독 (다시 만들면 됨)
    'zalo_bad_tries', 'contract_fails', 'find_attempts', 'gquota',  -- 틀린 횟수 · 쿼터 (잠깐 쓰는 숫자)
    'slack_log', 'push_logs', 'zalo_notify_logs', 'zalo_seen_msgs', 'chat_mail_log'  -- 큰 보낸 기록 (복구에 필요 없음)
  ]::text[];
$$;
create or replace function public._backup_skip(n text) returns boolean
language sql immutable set search_path = public as $$
  select n like 'backup\_u%' or n = any (public._backup_skip_names());   -- backup_u*: 바꾸기 전 임시 백업 표 (다른 표의 복사본)
$$;

create or replace function public._backup_auth(t text) returns void
language plpgsql security definer set search_path = public as $$
declare k backup_keys;
begin
  select * into k from backup_keys where id = 1;
  if k.token_hash is null or t is null or length(t) < 32 or encode(sha256(convert_to(t, 'UTF8')), 'hex') <> k.token_hash then
    perform pg_sleep(1); raise exception 'backup key mismatch';
  end if;
end $$;
revoke all on function public._backup_auth(text) from public, anon, authenticated;

-- 1) 표 목록 + 대조 점검
create or replace function public.backup_tables(t text) returns jsonb
language plpgsql security definer set search_path = public set statement_timeout = '120s' as $$
declare names text[]; skipped text[]; stale text[];
  listed text[] := public._backup_skip_names();
begin
  perform public._backup_auth(t);
  select coalesce(array_agg(c.relname::text order by c.relname), '{}') into names
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and not public._backup_skip(c.relname::text);
  select coalesce(array_agg(c.relname::text order by c.relname), '{}') into skipped
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and public._backup_skip(c.relname::text);
  -- 제외 목록에 적었는데 DB 에 없는 표 (이름이 바뀌었거나 지워진 것) → 알려 줘요
  select coalesce(array_agg(x order by x), '{}') into stale from unnest(listed) x
    where not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace where n.nspname = 'public' and c.relname = x);
  return jsonb_build_object('version', 2, 'at', now(),
    'tables', to_jsonb(names), 'skipped', to_jsonb(skipped), 'stale_skip', to_jsonb(stale),
    'approx', coalesce((select jsonb_object_agg(c.relname, greatest(c.reltuples, 0)::bigint) from pg_class c join pg_namespace n on n.oid = c.relnamespace
                         where n.nspname = 'public' and c.relkind in ('r', 'p') and c.relname = any (names)), '{}'));
end $$;

-- 2) 표 하나를 한 쪽씩
create or replace function public.backup_table(t text, p_name text, p_off int default 0, p_lim int default 2000) returns jsonb
language plpgsql security definer set search_path = public set statement_timeout = '120s' as $$
declare ord text; cols text := '*'; total bigint; rows jsonb;
begin
  perform public._backup_auth(t);
  if p_off is null or p_off < 0 or p_lim is null or p_lim < 1 or p_lim > 20000 then raise exception 'bad page'; end if;
  if p_name is null or public._backup_skip(p_name) or not exists (
       select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
       where n.nspname = 'public' and c.relkind in ('r', 'p') and not c.relispartition and c.relname = p_name) then
    raise exception 'table not allowed';
  end if;
  select string_agg(format('%I', a.attname), ', ' order by array_position(i.indkey::int2[], a.attnum)) into ord
    from pg_index i join pg_attribute a on a.attrelid = i.indrelid and a.attnum = any (i.indkey)
    where i.indrelid = format('public.%I', p_name)::regclass and i.indisprimary;
  if ord is null then ord := 'ctid'; end if;
  if p_name = 'admins' then cols := 'email, name, created_at'; end if;   -- 예전 백업과 같게 (다른 칸은 안 담음)
  execute format('select count(*) from public.%I', p_name) into total;
  execute format('select coalesce(jsonb_agg(to_jsonb(x)), ''[]''::jsonb) from (select %s from public.%I order by %s offset %s limit %s) x', cols, p_name, ord, p_off, p_lim) into rows;
  return jsonb_build_object('name', p_name, 'off', p_off, 'n', jsonb_array_length(rows), 'total', total, 'order', ord, 'rows', rows);
end $$;

-- 3) 끝났다고 기록
create or replace function public.backup_done(t text, p_size int, p_tables int, p_note text default null) returns void
language plpgsql security definer set search_path = public set statement_timeout = '120s' as $$
begin
  perform public._backup_auth(t);
  update backup_keys set last_run = now(), last_size = p_size, last_tables = p_tables, last_note = left(p_note, 500) where id = 1;
end $$;

revoke all on function public.backup_tables(text) from public;
revoke all on function public.backup_table(text, text, int, int) from public;
revoke all on function public.backup_done(text, int, int, text) from public;
grant execute on function public.backup_tables(text) to anon, authenticated;
grant execute on function public.backup_table(text, text, int, int) to anon, authenticated;
grant execute on function public.backup_done(text, int, int, text) to anon, authenticated;

-- 예전 backup_dump 도 시간 제한만 같이 늘림 (함수가 있을 때만)
do $$ begin
  if to_regprocedure('public.backup_dump(text)') is not null then
    execute 'alter function public.backup_dump(text) set statement_timeout = ''120s''';
  end if;
end $$;

notify pgrst, 'reload schema';

-- 되돌리기 (필요할 때만):
--   drop function if exists public.backup_tables(text);
--   drop function if exists public.backup_table(text, text, int, int);
--   drop function if exists public.backup_done(text, int, int, text);
--   drop function if exists public._backup_auth(text);
--   drop function if exists public._backup_skip(text);
--   drop function if exists public._backup_skip_names();
--   alter function public.backup_dump(text) reset statement_timeout;
--   (backup_keys.last_tables · last_note 칸은 남겨도 돼요)

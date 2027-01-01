-- universe202: MCP 출력 · 로그의 글 속 연락처 가리기 (연락처 · 개인정보 없음 · 두 번 실행해도 안전)
-- Edge 함수 scrub.ts 와 같은 규칙: 전화번호(숫자 7개 이상) · 이메일 · 메신저 · SNS 링크 · @아이디 · '카톡 ID' 뒤 값 → [연락처 가림]
-- 날짜 · 시간 · 예약번호(UD-MMDD-NNNN) · UUID · 가격(₫ · 원 · 1.200.000)은 먼저 보호해서 안 가려요
-- 바뀌는 것: ① mcp_scrub(text) · mcp_scrub_j(jsonb) 새로 ② mcp_summary (확인 요약 · 제안 상자 요약) 결과를 가림
--            ③ mcp_audit_w (로그 before · after) 를 가림 — 단 update_shop · revert_shop 로그는 되돌리기에 원문이 필요해 그대로 (업체 공개 칸이라 연락처를 넣지 않는 곳)
-- 이미 저장된 예전 로그 · 요약은 안 바꿔요 (앞으로 쌓이는 것부터)
-- 되돌리기: 파일 끝 주석

create or replace function public.mcp_scrub(t text) returns text
language plpgsql immutable set search_path = public as $f$
declare
  s text := t; held text[] := '{}'; m text; i int; ph text; pat text; rules text[][];
  prot text[] := array[
    $r$[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$r$,
    $r$(?<![A-Za-z0-9])[Uu][Dd]-\d{4}-\d{4}(?![A-Za-z0-9])$r$,
    $r$\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}(?::?\d{2})?)?)?$r$,
    $r$\d{4}[/.]\d{1,2}[/.]\d{1,2}$r$,
    $r$\d{1,2}[-/.]\d{1,2}[-/.]\d{2,4}(?![\d.-])$r$,
    $r$\d{1,2}:\d{2}(?::\d{2})?$r$,
    $r$[₫đĐ]\s?\d[\d.,]*\s?[KkMm]?$r$,
    $r$\d[\d.,]*\s?[KkMm]?\s?(?:₫|đ|Đ|vnd|VND|원|만원)$r$,
    $r$(?<![\w.])[1-9]\d{0,2}(?:\.\d{3}){2,}(?![\w.]*\d)$r$
  ];
  kw text := $r$(?:(?<![A-Za-z])(?:kakao\s?talk|kakao|zalo|whats\s?app|line|wechat|telegram|facebook|instagram)(?![A-Za-z])|카카오톡|카카오|카톡|잘로|왓츠앱|왓쯔앱|와츠앱|라인|위챗|텔레그램|페이스북|페북|인스타그램|인스타)$r$;
  tok text := $r$[A-Za-z0-9_.+@-]$r$;
  mask text := '[연락처 가림]';
begin
  if s is null or s = '' then return s; end if;
  foreach pat in array prot loop
    for m in select x[1] from regexp_matches(s, pat, 'g') as x loop
      i := array_position(held, m);
      if i is null then held := held || m; i := array_length(held, 1); end if;
      s := replace(s, m, chr(57344) || chr(57600 + i) || chr(57345));
    end loop;
  end loop;
  -- 이메일 · 메신저 · SNS 링크
  s := regexp_replace(s, $r$[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$r$, mask, 'g');
  s := regexp_replace(s, $r$(?:https?://)?(?:[\w-]+\.)*(?:kakao\.com|kakaocdn\.net|zalo\.me|zaloapp\.com|wa\.me|whatsapp\.com|line\.me|lin\.ee|weixin\.qq\.com|wechat\.com|t\.me|telegram\.(?:me|org)|facebook\.com|fb\.com|fb\.me|m\.me|messenger\.com|instagram\.com)(?:[/?#]\S*)?$r$, mask, 'gi');
  -- 카톡 ID: abc123 · 카톡 아이디 abc · 잘로 abc123
  s := regexp_replace(s, '(' || kw || $r$\s*(?:ID|아이디|계정|번호|채널)?\s*[:：=]\s*)$r$ || tok || '{3,}', '\1' || mask, 'gi');
  s := regexp_replace(s, '(' || kw || $r$\s*(?:ID|아이디|계정|번호)\s+)$r$ || tok || '{3,}', '\1' || mask, 'gi');
  s := regexp_replace(s, '(' || kw || $r$\s+)(?=$r$ || tok || $r$*\d)$r$ || tok || '{3,}', '\1' || mask, 'gi');
  -- @아이디 · 전화번호
  s := regexp_replace(s, $r$(?<![\w.@])@[A-Za-z0-9_.]{3,}$r$, mask, 'g');
  s := regexp_replace(s, $r$(?<!\w)\(?\+?\d(?:[\s().-]{0,2}\d){6,}$r$, mask, 'g');
  if array_length(held, 1) is not null then
    for i in reverse array_length(held, 1)..1 loop
      s := replace(s, chr(57344) || chr(57600 + i) || chr(57345), held[i]);
    end loop;
  end if;
  return s;
end $f$;

-- jsonb 안의 모든 글 값을 가려요 (칸 이름이 id · *_id · *_at · *_token · confirm_token 인 식별자는 그대로)
create or replace function public.mcp_scrub_j(j jsonb) returns jsonb
language plpgsql immutable set search_path = public as $f$
begin
  if j is null then return null; end if;
  case jsonb_typeof(j)
    when 'string' then return to_jsonb(public.mcp_scrub(j #>> '{}'));
    when 'array' then return coalesce((select jsonb_agg(public.mcp_scrub_j(e) order by n) from jsonb_array_elements(j) with ordinality as t(e, n)), '[]'::jsonb);
    when 'object' then return coalesce((select jsonb_object_agg(k, case when k ~ '^(id|confirm_token)$|_id$|_at$|_token$' then v else public.mcp_scrub_j(v) end) from jsonb_each(j) as t(k, v)), '{}'::jsonb);
    else return j;
  end case;
end $f$;

-- 확인 요약 · 제안 상자 요약: 원래 함수는 _raw 로 이름만 바꾸고 새 함수가 가려서 돌려줘요 (처음 한 번만 이름 바꿈)
do $$ begin
  if to_regprocedure('public.mcp_summary_raw(text,jsonb)') is null and to_regprocedure('public.mcp_summary(text,jsonb)') is not null then
    alter function public.mcp_summary(text, jsonb) rename to mcp_summary_raw;
  end if;
  if to_regprocedure('public.mcp_audit_w_raw(text,text,jsonb,jsonb)') is null and to_regprocedure('public.mcp_audit_w(text,text,jsonb,jsonb)') is not null then
    alter function public.mcp_audit_w(text, text, jsonb, jsonb) rename to mcp_audit_w_raw;
  end if;
end $$;
create or replace function public.mcp_summary(p_action text, p jsonb) returns jsonb
language sql stable security definer set search_path = public as $$ select public.mcp_scrub_j(public.mcp_summary_raw(p_action, p)) $$;
create or replace function public.mcp_audit_w(p_action text, p_target text, p_before jsonb, p_after jsonb) returns void
language sql security definer set search_path = public as $$
  select public.mcp_audit_w_raw(p_action, p_target,
    case when p_action in ('write:update_shop', 'write:revert_shop') then p_before else public.mcp_scrub_j(p_before) end,
    case when p_action in ('write:update_shop', 'write:revert_shop') then p_after else public.mcp_scrub_j(p_after) end)
$$;

-- 내부 함수: 브라우저(anon · authenticated)에서 직접 못 부르게 (universe201 과 같은 방식)
do $$ declare f text; begin
  foreach f in array array['mcp_scrub(text)', 'mcp_scrub_j(jsonb)', 'mcp_summary_raw(text,jsonb)', 'mcp_audit_w_raw(text,text,jsonb,jsonb)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
end $$;
-- mcp_summary · mcp_audit_w 는 예전과 같은 권한 상태 유지 (새로 만든 함수라 다시 막음)
revoke all on function public.mcp_summary(text, jsonb) from public, anon, authenticated;
revoke all on function public.mcp_audit_w(text, text, jsonb, jsonb) from public, anon, authenticated;

-- 되돌리기 (필요할 때만 주석을 풀어 실행):
--   drop function if exists public.mcp_audit_w(text,text,jsonb,jsonb);  alter function public.mcp_audit_w_raw(text,text,jsonb,jsonb) rename to mcp_audit_w;
--   drop function if exists public.mcp_summary(text,jsonb);             alter function public.mcp_summary_raw(text,jsonb) rename to mcp_summary;
--   drop function if exists public.mcp_scrub_j(jsonb); drop function if exists public.mcp_scrub(text);

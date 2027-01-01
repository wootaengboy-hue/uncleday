-- universe199 · 예약 폼 '연락받을 앱' 값(예: "WhatsApp: +821012345678" · "Telegram: @abcde")을 같은 손님으로 묶는 규칙 (구조만 · 값은 없어요)
--  · 손님 예약 폼이 연락처를 '앱이름: 값' 한 줄로 bookings.contact 에 저장해요 (칸 추가 없음 · 예전 예약은 그대로)
--  · contact_key 가 앞의 앱 이름(WhatsApp · WeChat · Telegram · Messenger · KakaoTalk · LINE · Zalo + 한글 이름)과 ':' 을 먼저 떼고 계산해요
--    → 왓츠앱 · 잘로 전화번호는 예전 전화번호 손님과 같은 사람으로 묶이고 (010… = +82 10…), 아이디는 대소문자 · 띄어쓰기 · 앞의 @ 를 무시해요
--  · 이 SQL 을 실행하기 전에도 예약은 정상 접수돼요 (묶는 기준만 예전 방식) · 두 번 실행해도 같아요
--  · 되돌리기: schema.sql 에서 이 파일 앞의 contact_key 정의(universe97)를 다시 실행하면 돼요


create or replace function public.contact_key(c text) returns text language sql immutable as $$
  with s as (
    select btrim(regexp_replace(coalesce(c, ''), '^\s*(whats ?app|왓츠앱|왓츠|we ?chat|weixin|위챗|telegram|텔레그램|facebook messenger|페이스북 메신저|messenger|메신저|kakao ?talk|kakao|카카오톡|카카오|카톡|zalo|잘로|line|라인)\s*[:：]\s*', '', 'i')) as v
  )
  select case
    when v = '' then null
    when v !~ '[A-Za-z@]' and length(regexp_replace(v, '\D', '', 'g')) >= 8 then
      'tel:' || (select case when d ~ '^(82|84)' then '0' || substr(d, 3) else d end from (select regexp_replace(v, '\D', '', 'g') as d) x)
    else 'id:' || lower(regexp_replace(regexp_replace(v, '^(kakao ?talk|kakao|카카오톡|카카오|카톡|zalo|line|라인|email|이메일)\s*(id|아이디)?\s*[:：]?\s*', '', 'i'), '^@|\s+', '', 'g'))
  end from s $$;

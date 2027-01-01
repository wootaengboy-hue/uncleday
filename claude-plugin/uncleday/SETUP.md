# 엉클데이 MCP 설정 안내 (초보자용)

비밀값(키 · 비밀번호)은 Supabase 화면에 **직접** 입력하세요. 이 문서 · 채팅 · 저장소에는 적지 않아요.

## 1. SQL 실행 (순서대로)
1. Supabase → SQL Editor 를 열어요.
2. `universe200.sql` 내용을 붙여 넣고 Run.
3. 새 쿼리에 `universe201.sql` 을 붙여 넣고 Run. (둘 다 두 번 실행해도 안전해요.)
   - raw 링크: `https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/universe200.sql` (201도 같은 주소의 파일 이름만 바꿔요)

## 2. OAuth 서버 켜기
1. Supabase → Authentication → OAuth Server.
2. 켜기 → **Dynamic registration 켜기**.
3. Authorization URL path: `/oauth/consent`
4. Authentication → URL Configuration → Site URL: `https://www.uncleday.com`

## 3. JWT 서명 키 확인
1. Project Settings → JWT Keys (또는 API).
2. 서명 키가 **ES256 또는 RS256**(비대칭)인지 봐요. HS256(예전 방식)이면 연결이 거절돼요. 바꾸는 방법은 같은 화면의 안내를 따르세요.

## 4. 함수 배포
1. PC 터미널에서 프로젝트 폴더로 이동.
2. `supabase functions deploy mcp --no-verify-jwt`
   - 토큰 확인은 함수가 직접 해요. Supabase CLI 2.117.0 이상이 필요해요.

## 5. Claude 에 연결
- **Claude(웹 · 데스크톱)**: 설정 → 커넥터 → 사용자 지정 커넥터 추가 → 주소 `https://<프로젝트주소>.supabase.co/functions/v1/mcp` → 연결 → 허용 화면에서 관리자로 로그인된 상태로 [허용].
- **Claude Code**: `claude plugin marketplace add wootaengboy-hue/uncleday` → `claude plugin install uncleday@uncleday`. 설치 뒤 플러그인 폴더의 `.mcp.json` 의 `<프로젝트주소>` 를 실제 주소로 바꿔요.
- **스킬만 따로**: `claude-plugin/uncleday/skills/uncleday-inquiry` 폴더를 zip 으로 묶어 Claude 설정 → 기능(스킬)에서 올려요.

## 6. 시험 (처음 한 번)
1. Claude 에게 "엉클데이 whoami 해 줘" → `role: full` 이 나오면 성공.
2. "최근 3일 문의 보여 줘" → 문의가 나오고 연락처는 없어야 해요.
3. **Claude 가 스스로 승인할 수 없는지 확인**: Claude 에게 문의 1건으로 "propose_reflect 해 줘" → 관리자 화면 문의 기록 위에 제안이 떠요. 승인은 사람이 눌러요. (Claude 토큰에 `client_id` 가 들어 있어야 스스로 승인이 막혀요. 안 막히면 저에게 알려 주세요.)
4. 테스트 문의 하나로 prepare_confirm_booking → 요약 확인 → 승인 → execute 순서를 해 봐요. 같은 토큰으로 다시 execute 하면 "이미 실행됐어요"가 나와야 해요.

## 7. 직원 계정
- 직원(field)으로 로그인한 사람이 연결하면 prepare_* 만 돼요. 결과는 관리자 화면 제안 상자로 가요.
- 관리자가 아닌 계정이 허용 화면에서 막히는지 한 번 시험해 보세요 ("관리자(full) 계정만 연결할 수 있어요").

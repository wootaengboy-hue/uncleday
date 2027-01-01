# 엉클데이 MCP 설정 안내 (초보자용 · 수동 등록 방식)

동적 등록은 **켜지 않아요.** Supabase 에 Claude 앱을 직접 한 번 등록하고, 그 Client ID · Secret 을 Claude 커넥터에 넣어요.
비밀값(Client Secret · 키 · 비밀번호)은 Supabase 와 Claude 화면에 **직접** 입력하세요. 이 문서 · 채팅 · 저장소에는 적지 않아요.

## 0. 먼저 SQL 실행 (한 번만)
1. Supabase → SQL Editor.
2. `universe200.sql` 실행 → 새 쿼리에 `universe201.sql` 실행. (두 번 실행해도 안전해요.)
   - 주소: `https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/universe200.sql` (201도 파일 이름만 바꿔요)

## 1. OAuth Server 켜기 (동적 등록은 끈 채)
1. Supabase → Authentication → OAuth Server.
2. **Enable** 을 켜요.
3. **Dynamic registration(동적 등록)은 꺼 둬요.**
4. Authorization URL path: `/oauth/consent`
5. Authentication → URL Configuration → Site URL: `https://www.uncleday.com`

## 2. JWT 서명 키 확인
1. Project Settings → JWT Keys.
2. 서명 키가 **ES256 또는 RS256**(비대칭)인지 봐요. HS256(예전 방식)이면 연결이 거절돼요. 바꾸는 방법은 같은 화면의 안내를 따르세요.

## 3. 함수 배포
1. PC 터미널에서 프로젝트 폴더로 이동.
2. `supabase functions deploy mcp --no-verify-jwt`
   - 토큰 확인은 함수가 직접 해요. Supabase CLI 2.117.0 이상이 필요해요.

## 4. Supabase 에 Claude 앱 수동 등록
1. Supabase → Authentication → OAuth Server → OAuth Apps → **새 앱 만들기**.
2. 이름: `Claude (엉클데이)` 처럼 알아보기 쉽게.
3. **Redirect URI**: `https://claude.ai/api/mcp/auth_callback` 를 그대로 (끝 슬래시 · 대소문자까지 정확히. 와일드카드는 안 돼요).
   - (선택) **Logo** 칸에 누구나 열 수 있는 `https://` 그림 주소를 넣어야 승인 화면 이름 옆에 로고가 떠요 (예: `https://www.uncleday.com/images/favicon-180.png`). 비우면 이름만 보여요.
4. 종류: **Confidential**(비밀값 있는 앱). **Public Client 는 꺼 두세요.** 이 설정은 앱을 만든 뒤에는 바꿀 수 없어요.
   - **토큰 인증 방식(Token Endpoint Auth Method)을 `client_secret_post` 로 바꿔요.** 기본값은 `client_secret_basic` 인데, 그대로 두면 Claude 쪽 연결이 실패해요 (Supabase 로그에 "invalid authentication method" 가 남아요). 이 칸도 **만든 뒤에는 못 바꿔요.** 잘못 만들었다면 앱을 지우고 새로 만들어요.
5. 만들면 **Client ID** 와 **Client Secret** 이 나와요. Secret 은 이 화면에서만 보일 수 있으니 바로 복사해 두세요. (저에게 보내지 마세요.)
6. **앱은 사람마다 따로 만들어요.** 다른 사람이 쓰면 그 사람 몫의 앱을 새로 만들어요 (Secret 을 나눠 쓰지 않아요).
7. **그만 쓸 때는 두 가지를 모두 해요**: ① Supabase OAuth Apps 에서 그 앱을 **삭제** ② 그 사람의 엉클데이 관리자 · 직원 계정을 **비활성화** (앱만 지우면 계정으로 다시 연결할 수 있고, 계정만 끄면 앱이 남아요).

## 5. Claude 커넥터 추가
1. Claude(웹 · 데스크톱) → 설정 → 커넥터 → **사용자 지정 커넥터 추가**.
2. 주소: `https://<프로젝트주소>.supabase.co/functions/v1/mcp`
3. 고급 설정 → 인증 방식 **OAuth** → **"직접 만든 OAuth 클라이언트"** 를 골라요. (자동 등록(DCR)은 고르지 않아요.)
4. Client ID 칸에 4번의 Client ID, Client Secret 칸에 Secret 을 **직접** 붙여 넣어요.
5. **연결** → 엉클데이 허용 화면이 뜨면, 관리자(또는 직원)로 로그인된 상태에서 **[허용]**.
   - 쿠키나 사이트 저장소가 막힌 브라우저(새로고침하면 관리자 로그인이 풀리는 곳)에서는 허용 화면에 "먼저 관리자 화면에서 로그인…"이 나와요. 그럴 때는 **다른 브라우저나 새 프로필**에서 관리자 로그인 → Claude 연결을 해 보세요.
- Claude Code 는 플러그인으로도 쓸 수 있어요: `claude plugin marketplace add wootaengboy-hue/uncleday` → `claude plugin install uncleday@uncleday` → 플러그인 폴더의 `.mcp.json` 의 `<프로젝트주소>` 를 실제 주소로 바꿔요. 스킬만 쓰려면 `skills/uncleday-inquiry` 폴더를 zip 으로 묶어 Claude 설정의 스킬에 올려요.

## 6. 시험 ① whoami
1. Claude 에게 "엉클데이 whoami 해 줘".
2. `role: full`(직원이면 `field`)이 나오면 연결 성공이에요.
3. "최근 3일 문의 보여 줘" → 문의가 나오고 **연락처는 없어야** 해요.

## 7. 시험 ② Claude 가 스스로 승인할 수 없는지
1. 테스트 문의 하나로 Claude 에게 "이 문의를 '예약'으로 반영하자고 propose_reflect 해 줘".
2. 관리자 화면 → 고객 → 문의 기록 **맨 위에 "🤖 Claude 제안"** 상자가 떠요. → 제안만 남은 상태예요. 사람이 [승인]해야 반영돼요.
3. Claude 에게 "그 제안을 승인해 줘"라고 해 보세요. → 승인 도구가 없으니 **할 수 없다**고 답해야 해요.
4. (선택) 테스트 문의로 `prepare_confirm_booking` → 요약 확인 → 직접 "확정해" 라고 쓰기 → `execute_confirm_booking`. 같은 토큰으로 한 번 더 실행하면 "이미 실행됐어요"가 나와야 해요.
5. 안전 확인: Claude 토큰에 `client_id` 가 들어 있어야 스스로 승인이 막혀요. 3번에서 Claude 가 승인해 버리면 **바로 커넥터를 끊고** 알려 주세요.

## 8. 직원 계정
- 직원(field)도 같은 방법으로 연결할 수 있어요. prepare_* 만 되고 결과는 관리자 화면 제안 상자로 가요.
- 관리자 · 직원이 아닌 계정은 허용 화면에서 막혀요 ("엉클데이 관리자 · 직원 계정만 연결할 수 있어요").

## 오류가 났을 때 확인할 것
| 증상 | 확인 |
|---|---|
| "redirect URI 가 맞지 않아요" (`redirect_uri_mismatch`) | Supabase 앱의 Redirect URI 가 `https://claude.ai/api/mcp/auth_callback` 와 **글자 하나까지** 같은지 (끝 슬래시 · http/https · 오타). 오류 문구에 다른 주소(예: `claude.com`)가 나오면 그 주소를 Redirect URI 에 **하나 더 추가**해요. |
| "invalid_client" · 로그인 단계에서 실패 | Client ID · Secret 을 다시 복사했는지(앞뒤 공백), 앱 종류가 **Confidential** 인지, 커넥터에서 "직접 만든 OAuth 클라이언트"를 골랐는지 확인해요. Secret 을 잃어버렸다면 Supabase 에서 새 Secret 을 만들어 Claude 쪽에 다시 넣어요. |
| 허용 화면이 안 떠요 · 빈 화면 | Site URL 이 `https://www.uncleday.com` 인지, Authorization URL path 가 `/oauth/consent` 인지, 사이트 배포(푸시 뒤 1~2분)가 끝났는지 확인해요. |
| "연결 요청 번호가 없어요" | 허용 화면 주소를 직접 열면 나와요. Claude 에서 [연결]을 다시 눌러 시작하세요. |
| "먼저 관리자 화면에서 로그인…" | 같은 브라우저에서 `https://www.uncleday.com/admin.html` 에 로그인한 뒤 Claude 에서 다시 연결해요. |
| "Claude가 연결을 완료하지 못했습니다" | 아래 순서로 확인해요. ① 허용 화면을 연 **브라우저에 관리자 로그인**이 돼 있는지 (쿠키 · 저장소가 막히면 풀려요 → 다른 브라우저 · 새 프로필) ② Supabase 앱의 **토큰 인증 방식이 `client_secret_post`** 인지 (로그에 "invalid authentication method" 가 있으면 이 경우 · 만든 뒤에는 못 바꾸니 앱을 지우고 새로 만들어요) ③ **Redirect URI** 가 `https://claude.ai/api/mcp/auth_callback` 와 글자 하나까지 같은지 |
| 연결은 됐는데 도구가 "관리자(full) 계정만…" | `whoami` 로 role 확인. 직원(field)은 읽기 · prepare 만 가능해요. |
| 401 · 토큰 오류 | JWT 서명 키가 ES256/RS256 인지(2번), 함수를 `--no-verify-jwt` 로 배포했는지(3번) 확인. 배포 뒤 커넥터를 한 번 끊고 다시 연결해요. |
| `function … does not exist` | `universe200` · `universe201` 실행 여부 확인 (SQL Editor 에서 `select count(*) from mcp_tokens;` 가 0 이면 정상). |
| 커넥터 목록에 Claude 앱이 두 개 | 예전에 동적 등록으로 만든 앱이 남아 있을 수 있어요. Supabase OAuth Apps 에서 쓰지 않는 앱은 삭제해요. |

# 엉클데이 Uncle Day — 작업 인계 메모 (CLAUDE.md)

마지막 정리: 2026-12-03

베트남(다낭 · 하노이 · 나트랑 · 호치민) 뷰티 · 마사지 예약 안내 사이트 www.uncleday.com
정적 사이트(GitHub Pages) + Supabase 데이터베이스

---

## 1. 엉클데이 작업 지침 (대표님 지침 전체)

### ■ 저장소 · 배포
- GitHub `wootaengboy-hue/uncleday` (main) → 푸시하면 www.uncleday.com 자동 배포 (1~2분)
- **작업은 main에 바로 푸시 (PR 만들지 않기)**
- DB는 Supabase

### ■ SQL
- `supabase/universeNN.sql` 로 만들고 **raw GitHub 링크로 전달** (대표님이 Supabase SQL 편집기에서 직접 실행)
  - 예: `https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/universe85.sql`
- 같은 내용을 `supabase/schema.sql` 끝에도 덧붙이기
- 실행 전 백업을 남기고, 파일 끝에 되돌리기 SQL을 주석으로 적기
- 마지막 번호: **universe87** (다음은 universe88)

### ■ 작업 끝나면
- `imports/2026-11-24-done.json` 의 `tasks` 에 완료 항목 추가
- `imports/index.json` 153번째 줄 `count` +1 (지금 **182**)
- 화면 파일(js · css)을 바꾸면 html 의 `?v=` 버전도 올리기

### ■ 화면 확인
- 390px(모바일) · 1440px(PC)로 확인
- 캡처에는 "테스트 데이터" 표시

### ■ 답변 방식
- 한국어 해요체
- 번호로 단계별
- 모바일 글은 한 줄에 한 문장
- 대표님은 비개발자예요
- 리서치는 Firecrawl 우선

### ■ 지킬 것
- 메뉴 이름 · 카테고리는 업체 메뉴판 말 그대로, 오타만 고침
- 업체 전화 · 카톡 · 잘로는 손님에게 보여 주지 않기 (직접 예약 방지) · 손님 연락처도 업체에 안 보여 줌
  - 업체 연락처는 `shop_private.contract` (관리자만 읽는 표)에만 저장. `shops.data` 에 넣지 않기
- 구글 지도 · 구글 후기 사진은 저장 금지 (place_id 저장은 가능) · 업체 사진은 허락받은 것만
- 클룩 · 마이리얼트립 · KKday · 아고다 · 페이스북은 자동 수집 금지
- 다른 사이트 글은 베끼지 않고 사실만 엉클데이 말투로 새로 씀
- 문신 시술 없음 · 포인트 적립률 비공개 · 의료 업체는 중립적인 사실만
- 서비스 키 · DB 비밀번호 · 토큰은 받지도 저장하지도 않음

### ■ 자료 위치
- 업체 연락처 시트 (입점 업체 41곳 + 미입점 후보 2개 시트): https://claude.ai/artifact/4twh21XLZa5nCucAMqttcw
  - 시트1 '업체 연락처': 업체 · 도시 · 분야 · 이메일 · 홈페이지 · 페이스북 · 잘로·왓츠앱 등 · 메모 · 연락 상태 · 연락한 날 · 답변 · 업체 ID(= shops.id)
  - 시트2 '미입점 후보 (다낭·나트랑)'
- 업체초안 링크정리 엑셀 (업로드 47곳 · 미입점 132곳): 대표님이 채워서 대화에 첨부
- 작업 기록: `imports/2026-11-24-done.json` (완료 목록) · `supabase/universe*.sql` (DB 변경 이력)

### ■ 주요 파일
- 손님 화면: `index.html` · `shop.html` · `app.js` · `shop.js` · `shop-rich.js`(사진 모음) · `md-lite.js`(방문 전 참고 마크다운) · `style.css`
- 관리자: `admin.html` · `admin-shops.js`(업체 편집 · CSV 일괄 등록 action C/U/D) · `admin-verify.js`(검수 · 이미지 검수)
- 가격표 이미지 만들기: `tools/price-card.py`
- Edge Function: `supabase/functions/*` (shop-extract · media-check · chat-tr 등)
- 사진 비율: 대표(히어로) 16:9 · 목록 카드 3:2 (`style.css`)

---

## 2. 오늘 한 일 (2026-12-03)

1. **업체 연락처 41곳 → 관리자 계약 정보** (PR #1, main에 머지됨)
   - `supabase/universe85.sql`: 연락처 시트의 이메일 · 왓츠앱(전화 칸) · 잘로 · 카톡/라인/위챗/인스타(기타 메신저 칸)를 `shop_private.contract` 빈칸에만 채움
   - 시트 메모와 연락 상태는 계약 메모에 `[연락처 시트 12/3]` 한 줄로 붙임 (두 번 실행해도 한 번만)
   - 실행 전 전체 계약 정보를 `settings.backup_u85` 에 백업 · 되돌리기 SQL은 파일 끝
   - 로컬 Postgres 16에서 두 번 실행해 확인함
   - **✅ 대표님 실행 완료 (12/3)**
   - JW 코리아 성형외과(`jw-korea-hospital`) 잘로는 번호가 없어 "번호 확인 필요"로 넣음
2. **CSV 일괄 등록에 관리자 전용 연락처 칸 5개** (`admin-shops.js` COLS `ct.*`)
   - 담당자 · 전화·왓츠앱 · 잘로 · 카톡·기타메신저 · 이메일 → 계약 정보에만 저장
   - 현장 영업 계정(IS_FIELD)에서는 비어 보이고 바뀌지 않음
   - `admin.html` → `admin-shops.js?v=20261203a`
   - 로그인이 필요해서 실제 CSV 업로드는 아직 안 돌려 봄
3. **shop-extract 다시 배포 방법 안내** (Supabase → Edge Functions → shop-extract → Code → 최신 코드 붙여넣기 → Deploy updates · 비밀값 · Verify JWT는 그대로)
4. **업체초안 엑셀 받음 (아직 반영 안 함)**
   - 기준 파일: `미입점업체_전체링크채움_출처표시_20261202.xlsx` (132곳 · 출처별 색 표시)
   - 같이 받은 파일: `업체초안_링크정리_20261202.xlsx` (업로드된 업체 47곳 · 미입점 132곳 · 쓰는 법), `미입점업체_링크채움완료_20261202.xlsx`
   - 노란 칸은 아직 비어 있음 → 대표님이 채운 뒤 반영

---

## 3. 남은 일

1. 이미지 검수 '📱 세로 대표 사진 꽉 채우기' 버튼 실행 (대표님)
2. 업체초안 엑셀 반영 (노란 칸 채워지면 CSV 일괄 등록 양식 또는 universe88으로)
3. 사진 규격 경고 · 현장 촬영 가이드 결정
4. 나중에 (우선순위 낮음): 업체 페이지 오른쪽 세로 연락 버튼 묶음 — 버튼은 **엉클데이 채널**(사이트 채팅 · 카톡 · 잘로 · 왓츠앱)로만 연결, 업체 연락처 노출 금지 (`imports/2026-11-28-later.json`)

---

## 4. 채팅 알림 (2026-12-03)

- 손님 채팅 → `chat_send` / `chat_send_att` → `slack_send('chat', …)` → pg_net 으로 슬랙 웹후크 (관리자 → 계정 → 슬랙 알림에서 주소 저장)
- **universe86**: 보낼 때마다 `slack_log` 기록 + 슬랙 대답을 관리자 슬랙 알림 아래 '최근 보낸 알림'에 표시 (`slack_status()`) · 채팅 · 검색 문의는 `@channel` (`slack_cfg.ping_events`)
- 관리자 화면에는 채팅 소리 · 브라우저 알림이 없음 (슬랙이 유일한 알림)
- **universe87**: 채팅 알림을 Block Kit 카드로 (`slack_chat_card`: 큰 제목 · 빨간 색 줄 · 지금 답하기 버튼 · 연락처 제외)
- 12/3 대표님이 슬랙 테스트 성공 확인 → tawk.to 대신 지금 채팅 + 슬랙 유지 방향

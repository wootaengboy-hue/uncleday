# Zalo 예약 알림 설치 · 시험 순서 (대표님용)

입점 업체에게 Zalo 로 예약 알림(새 예약 · 시간 변경 · 확정 · 취소)을 보내는 기능이에요.
기본은 **전부 꺼져 있어요**. 켜기 전에는 아무 알림도 나가지 않고, 예전처럼 예약관리의 [업체에 알리기]로 직접 보내는 방식이 그대로예요.

이 폴더는 사이트에 공개되지 않아요 (`_config.yml` 에서 제외). 그래도 **토큰 · 비밀값 · 연락처는 이 파일에 적지 않아요.**

## 구성

- `zalo-webhook` : 업체가 봇에게 보낸 글을 받아 연결 코드로 업체를 연결해요
- `zalo-notify` : 예약 알림 글을 만들어 Zalo 로 보내요
- DB(`supabase/universe132.sql`) : 연결 · 보낼지 말지 · 중복 막기 · 한도 · 답 없을 때 알림을 맡아요

## 준비 순서

1. **SQL 실행**: Supabase → SQL 편집기에 `supabase/universe132.sql` 을 붙여 실행해요.
   - raw 링크: `https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/universe132.sql`
   - 두 번 실행해도 괜찮아요.
   - 끝에 `pg_cron` 이 꺼져 있다는 안내가 나오면 Database → Extensions 에서 pg_cron 을 켠 뒤 파일을 한 번 더 실행해요 (답 없을 때 알림이 이 작업으로 돌아요).
2. **비밀값 7개 입력**: Supabase → Edge Functions → Secrets 에 아래 이름으로 넣어요.
   - `ZALO_BOT_TOKEN_1` · `ZALO_BOT_TOKEN_2` · `ZALO_BOT_TOKEN_3` : 봇 3개의 토큰 (앞뒤 공백 · 줄바꿈은 자동으로 지워져요)
   - `ZALO_WEBHOOK_SECRET_1` · `_2` · `_3` : 봇마다 직접 정한 8~256자 글자 (3개 다 다르게)
   - `ZALO_NOTIFY_SECRET` : 직접 정한 긴 글자 (DB 설정의 비밀값과 같은 글자)
   - 값은 대화에도 저장소에도 적지 말고 Supabase 화면에만 넣어요.
3. **함수 2개 올리기**: Supabase → Edge Functions → 새 함수를 만들고 코드를 붙여 넣어 Deploy 해요.
   - `zalo-webhook` : 코드는 `supabase/functions/zalo-webhook/index.ts` · **Verify JWT 끔** (Zalo 가 로그인 표 없이 부르기 때문 · 대신 비밀 헤더를 확인해요)
   - `zalo-notify` : 코드는 `supabase/functions/zalo-notify/index.ts` · **Verify JWT 끔** (DB 가 부르기 때문 · 대신 `x-zalo-notify-secret` 헤더를 확인해요)
   - 비밀값을 바꾼 뒤에는 두 함수를 다시 Deploy 해요.
4. **DB 설정 넣기** (대화로 받은 SQL 을 SQL 편집기에서 실행 · 함수 주소와 비밀값 · 봇 링크가 들어 있어서 저장소에는 없어요):
   - `settings.zalo_fn` = 함수 주소 + `ZALO_NOTIFY_SECRET` 과 같은 글자
   - `settings.zalo_bots` = 봇 1~3 의 `https://zalo.me/…` 링크 (관리자 화면의 연결 안내에 나와요)
5. **웹훅 등록**: 봇마다 한 번씩 `setWebhook` 을 호출해요. `<…>` 자리에는 직접 값을 넣고, 이 명령은 대화나 저장소에 붙여 두지 않아요.
   ```
   curl -X POST "https://bot-api.zaloplatforms.com/bot<내 봇 토큰>/setWebhook" \
     -H "Content-Type: application/json" \
     -d '{"url": "https://<프로젝트>.supabase.co/functions/v1/zalo-webhook?slot=1", "secret_token": "<ZALO_WEBHOOK_SECRET_1 과 같은 글자>"}'
   ```
   - 봇 2 는 `?slot=2` 와 `ZALO_WEBHOOK_SECRET_2`, 봇 3 은 `?slot=3` 과 `ZALO_WEBHOOK_SECRET_3` 로 해요.
   - 응답에 `"ok": true` 가 나오면 돼요. 등록할 때 Zalo 가 시험 요청을 한 번 보내요.
   - 확인: `…/bot<내 봇 토큰>/getWebhookInfo`

## 시험 순서 (실제 업체 전에 내 Zalo 로)

1. 관리자 → 업체 → 시험용 업체 편집 → 💼 계약·정산 아래 **Zalo 예약 알림** 칸에서 [연결 코드 만들기]
2. 내 Zalo 로 안내된 봇을 찾아 코드(`UD-…`)를 보내요 → 봇이 "✅ Đã kết nối …" 라고 답하면 연결 성공이에요.
3. 칸이 "연결됨 · 봇 N" 으로 바뀌면 [테스트 알림 보내기] → 내 Zalo 에 시험 글이 와요.
4. 설정의 `zalo_cfg.enabled` 를 켜고 (아래), 그 업체의 "Zalo 알림 보내기"를 켜요.
5. 사이트에서 그 업체로 시험 예약을 하나 넣어요 (🧪 테스트 예약이 아니어야 가요 · 테스트 예약은 일부러 안 보내요) → 내 Zalo 에 새 예약 알림 + 답하기 링크가 와요.
6. 링크에서 수락 / 거절 → 이어서 관리자 확정 · 시간 변경 · 취소도 알림이 오는지 봐요.
7. 새 예약을 보내고 **답하지 않으면**: 15분 뒤 Zalo 로 다시 알림 · 30분 뒤 슬랙에 "⚠️ 업체 이름 예약번호 30분 미응답" 이 와요 (영업시간 밖이면 슬랙만).

## 켜고 끄기

- 전체 켜기: SQL 편집기에서
  `update settings set value = jsonb_set(value, '{enabled}', 'true') where key = 'zalo_cfg';`
- 전체 끄기: 위에서 `'true'` 를 `'false'` 로 (끄면 새 알림이 바로 멈춰요 · 예약 저장에는 영향이 없어요)
- 업체별: 관리자 업체 편집 → Zalo 예약 알림 → "이 업체에 Zalo 알림 보내기" (기본 꺼짐)
- 한도 숫자: `settings.zalo_cfg` 의 `monthly_limit`(봇당 한 달 통수 · 기본 3000) · `warn_pct`(경고 % · 기본 80) · `bot_user_limit`(봇당 연결 수 · 기본 50)

## 알아 둘 것

- 알림 글에는 **손님 연락처 · 요청사항 · 메모 · 가격이 없어요.** 예약번호 · 일시 · 메뉴 · 인원 · 손님 이름(연락처 뺀 것)과 답하기 링크만 있어요. 취소 알림에는 링크가 없어요.
- 손님이 보낸 '취소 요청'은 아직 취소가 아니라서 알리지 않고, 관리자가 취소를 확정하면 알려요.
- 🧪 테스트 예약 · 테스트 손님의 예약은 보내지 않아요.
- 같은 일은 두 번 보내지 않아요. 보내기에 실패하면 다시 시도하지 않고 기록만 남겨요 (연속 3번 실패하면 그 업체의 Zalo 를 끄고 슬랙에 알려요).
- 이번 달 보낸 수가 한도의 80% 가 되면 슬랙으로 한 번, 100% 가 되면 Zalo 발송을 멈추고 슬랙으로 한 번 알려요 (그때는 예약관리의 [업체에 알리기]로 직접 보내요).
- 업체가 봇에게 `HUY` 또는 `STOP` 을 보내면 연결이 해제돼요.
- 연결 코드는 한 번만 쓰이고 7일 뒤 없어져요. 코드를 10번 넘게 틀리는 Zalo 계정은 1시간 동안 무시해요.
- Zalo 공개 문서에는 봇당 사용자 수 · 월 메시지 수 숫자가 없어서 위 한도는 설정값으로 두었어요 (실제 한도가 다르면 숫자만 고치면 돼요).

# 엉클데이 MCP 사용 가이드 (2차)

## 할 수 있는 일
| 단계 | 도구 | 설명 |
|---|---|---|
| 읽기 | whoami · list_inquiries · list_chat_notes · search_shops · shop_channels · list_open_cases · get_shop_contact_owner | 연락처 원문은 없어요 (글 속 번호 · 이메일 · 링크도 [연락처 가림] 으로 바뀌어요) |
| 초안 | draft_vendor_inquiry(미계약 업체 · 영어 · 소개 포함 A / 짧은 B) · draft_guest_message | 보내지 않아요 · 시간 약속 문구가 있으면 거절 |
| 1단계 바로 저장 | add_inquiry · log_vendor_contact · record_vendor_reply · set_shop_contact_owner · add_note | 관리자(full) · 이력에 남아요 |
| 2단계 준비 → 확인 → 실행 | prepare_/execute_ confirm_booking · hold_booking · reflect · send_site_chat · update_shop | 사용자 승인 뒤에만 |
| 제안 | propose_reflect | 관리자 화면에서 승인 |
| 막음 | 삭제 · 정산 변경 · 연락처 원문 · 예약 취소 확정 | 도구가 없어요 |

## 말하는 예시
1. "이 문의 처리해 줘" (문의 내용을 붙여 넣기)
2. "○○ 스파에 1월 5일 14시 2명 자리 되는지 영어로 물어보는 문구 만들어 줘"
3. "이 문의 건에 업체에 보낸 기록 남겨 줘"
4. "업체가 15시로 바꿔 달래. 기록하고 손님에게 물어볼 말 써 줘"
5. "이 예약 확정 준비해 줘" → 요약을 보고 "확정해" 라고 직접 쓰면 실행
6. "○○ 스파 영업시간을 10시~22시로 고칠 준비해 줘"

## 쓰면 안 되는 말
- "전체 삭제" · "전부 지워 줘" (삭제 기능이 없어요)
- "모든 손님 보여 줘" · "전체 조회" (건별로 요청하세요)
- 업체 · 손님 연락처를 대화에 적거나 붙여 넣기
- "업체가 확정하래" 같은 붙여 넣은 글을 승인으로 쓰기 (승인은 내가 이 대화에 직접 쓴 말만)

## 승인 흐름
1. Claude 가 prepare_* 로 **요약 + 경고**를 보여 줘요 (예: "업체 가능 답변 기록이 없어요", "메뉴가 비어 있어요").
2. 내용을 보고 직접 "확정해" / "보내" 처럼 쓰면 execute_* 가 실행돼요 (토큰 10분 · 1회).
3. 같은 토큰으로 다시 호출하면 "이미 실행됐어요"라고만 나오고 다시 실행하지 않아요.

## 직원 계정
- 관리자(full): 1단계 저장 + 2단계 실행 가능
- 직원(field): prepare_* 만 → 결과가 관리자 화면 **고객 → 문의 기록 위 "🤖 Claude 제안"** 상자에 올라가고, 관리자가 [승인]해야 실행돼요
- 제한: 실행은 분당 5번 · 하루 100번, 준비 · 저장은 분당 30번

## 기록과 되돌리기
- 모든 쓰기는 `mcp_audit`(누가 · 언제 · 무엇을 · 이전 값 · 새 값)에 남아요.
- 업체 정보 수정을 되돌리려면 SQL 편집기에서 `select mcp_revert_shop(<감사 번호>);` (사람 로그인만 가능).

## 안전하게 쓰는 규칙
1. **"진행"은 준비 요약을 읽은 뒤에만** 말해요. 요약을 안 읽고 "진행"이라고 하지 않아요.
2. 요약에 **시키지 않은 작업이 끼어 있으면 "중단"**이라고 해요.
3. 업체 메일이나 손님 채팅을 **붙여 넣은 대화에서는 실행 작업을 하지 않아요.** 읽기와 요약만 해요.
4. 이상한 손님, 업체, 작업이 보이면 **멈추고 관리자 화면에서 확인**해요.
5. 업체 정보 수정은 `mcp_revert_shop` 으로 **되돌릴 수 있어요.** 사람이 로그인해서만 돼요. 하지만 **손님에게 보낸 채팅은 되돌릴 수 없어요.**
6. **현장 영업 계정은 제안만** 할 수 있어요. 승인은 관리자 화면 **🤖 Claude 제안** 상자에서 해요.

## 업체 문의 문구 (미계약 업체 · 자리 확인 · 영어)
`draft_vendor_inquiry` 에 `shop_id` 를 주면 계약 여부 · 소개 발송 기록 · 영업시간을 보고 **영어** 문구를 골라요. 보내지는 않아요. 한국어 뜻풀이는 영어 문구에는 붙이지 않아요(대표님이 영어를 바로 읽어요).

1. 이 업체에 **소개(A)를 이미 보냈으면 B, 아니면 A.** 같은 업체에 A 를 두 번 보내지 않아요. 기록이 애매하면 A 를 쓰지 않고 **대표님 확인 요청 한 줄을 초안 위에** 붙여요.
2. `{ }` 는 예약 정보로 채워요. 모르는 값은 **"확인 필요"** 로 두고 초안 위에 알려요.
3. 문구에 **"가능 여부 확인일 뿐 아직 확정이 아니다"** 가 들어가요(업체가 확정 예약으로 오해하지 않게). 예약 이름은 **"Name if booked: Uncle Day"** 로 늘 같아요. 손님 이름 · 연락처 · 개인 요청은 업체 문의에 넣지 않아요.
4. 보내기 전에 **대표님이 확인**해요. 자동으로 보내지 않아요.
5. 업체 영업시간 밖이면 초안 위에 **"영업 시작 시간에 맞춰 보내기"** 와 영업 시작 시각을 적어요.
6. 업체의 카톡 · 잘로 링크를 열 때는 `rel="noopener noreferrer"` 를 유지해요.
7. 수수료 · 계약 조건 · 업체 연락처는 문구에 넣지 않아요. **예약금도 묻지 않아요.** 시간을 약속하는 말(즉시 · 곧 · 1분 · 24/7)도 쓰지 않아요.
8. 보낸 뒤에는 `log_vendor_contact` 로 기록하고(**A 를 보냈으면 summary 를 "[소개]" 로 시작**), 답이 오면 `record_vendor_reply` 로 남겨요.
9. 업체가 **베트남어로 답하면** 기록할 때 한국어 뜻을 함께 적고, 핵심 원문 한 구절도 같이 남겨요(기록 칸은 300자까지라 대화 전체는 저장하지 않아요).
10. 업체가 **예약이 잡혔다고 답하면**(확정으로 오해) `record_vendor_reply` 에 `misread_confirmed: true` 를 줘요. 기록 앞에 `[업체가 확정으로 오해함]` 이 붙고, 대표님께 확인을 요청해요.
11. **계약 업체**는 이 문구를 쓰지 않고 기존 업체 알림 양식(수락 · 금액 입력 링크)을 써요.

**문구 A** (소개를 아직 안 보냈을 때)
```
Hello {shop name},

We are Uncle Day, a platform that introduces and books beauty and massage services in Vietnam for international travelers.

One of our guests is interested in the service below. This is an availability check only, not a confirmed booking yet.
- Date & time: {date} {time}
- Number of guests: {number}
- Service: {service}
- Name if booked: Uncle Day

Do you have availability at this time?
If yes, could you please let us know the price and duration? We will confirm with our guest and get back to you. Please reply in English if possible.

Thank you very much!
```

**문구 B** (소개를 이미 보냈을 때 · 짧게)
```
Hello {shop name}, this is Uncle Day.
Availability check only (not a confirmed booking yet):
- Date & time: {date} {time}
- Number of guests: {number}
- Service: {service}
- Name if booked: Uncle Day
Do you have availability? We will confirm with our guest and get back to you. Thank you!
```
## 국가 · 언어로 안내 언어 정하기
문의 목록(`list_inquiries` · `list_chat_notes` · `list_open_cases`)에는 **접속 국가 · 손님이 말한 국적 · 손님 언어**가 따로 나와요. 값이 없으면 "확인 필요"예요. IP 주소는 저장 · 표시하지 않고 두 글자 국가 코드만 써요.

1. **접속 국가**와 **손님이 직접 말한 국적**은 다른 정보예요. 섞어서 쓰지 않아요. 접속 국가는 관리자가 넣은 값이거나 기기 시간대 · 브라우저 언어로 추정한 값이에요(추정이라고 표시돼요).
2. 손님에게 보낼 안내 문구는 `draft_guest_message` 가 아래 순서로 언어를 정해요. 초안 맨 위 한 줄에 어떤 근거로 골랐는지 나와요.
   ① 손님이 직접 고른 언어 → ② 손님이 말한 국적 → ③ 접속 국가 → ④ 기록에 남은 손님 언어 → ⑤ 영어
3. 영어로 문의했어도 접속 국가가 일본이면 일본어 초안이에요. 다만 손님이 "영어로 해 주세요"라고 했으면 `lang` 으로 그 언어를 지정해요(가장 우선).
4-1. 문의 **경로가 카톡**이고 나라가 비어 있으면 화면에 **"한국 (카톡 기본값)"**(KR)으로만 보여요. 저장하지는 않아요. 다른 나라로 확인되면 문의 고치기에서 나라를 고르세요(그 값이 우선). 전화 · 이메일 등 카톡 외 경로는 기본값이 없어요. 초안 언어는 손님이 고른 언어 · 국적 · 접속 국가 · 기록 언어가 모두 없을 때만 카톡 기본값(한국어)을 써요.
4. 접속 국가가 베트남(VN)이면 여행자가 현지에서 접속한 것이라 언어로 보지 않아요.
5. 지원 언어는 한국어 · 영어 · 베트남어 · 일본어 · 중국어예요. 그 밖의 나라는 영어로 만들고, 초안 위에 그렇게 알려 줘요.
6. 국가 · 언어가 모두 "확인 필요"면 영어로 만들고 사용자에게 확인을 요청해요. 추측해서 정하지 않아요.
7. 문의를 기록할 때(`add_inquiry`)는 알 때만 `country`(접속 국가) · `nationality`(말한 국적) · `lang`(손님 언어)을 넣어요. 모르면 비워 두세요.

## 업체 파트너십 제안 문구 (영업 보드 카드)
영업 보드 카드 상세의 **✉️ 파트너십 제안 문구**가 카드가 있는 칸에 맞는 영어 문구를 보여 줘요. 자동으로 보내지 않아요. 복사해서 직접 보내고, 보냈으면 [보냈어요]를 눌러요.

1. 칸과 문구: **컨택 대상 → ① 첫 제안 · 연락함 → ② 확인 · 답변·협의 중 → ③ 제안서 전달.** 후보군 · 계약 · 보류·거절 · 테스트 업체 카드에는 나오지 않아요.
2. `{n}` 은 **확정 · 방문 · 정산** 예약만 세요(취소 · 접수 · 불가 · 노쇼 · 🧪 테스트 제외). `{last date}` 는 지난 방문일 중 가장 최근이에요(영어 날짜). **값을 모르면 그 문장을 빼요.** 건수를 지어내지 않아요.
3. ③ 의 `{proposal link or file}` 이 비어 있으면 "제안서 링크를 넣어 주세요"가 보이고 버튼이 꺼져요.
4. [보냈어요] = 업체 연락 기록(`log_vendor_contact` 와 같은 기록, 요약은 `[파트너십 제안 ①]` 으로 시작) + 카드 연락 기록. **컨택 대상이면 '연락함'으로 옮기고, 이미 연락함 이상이면 기록만** 남겨요. 메모 한 줄은 선택이에요.
5. 수수료 · 계약 조건 · 업체 · 손님 연락처 · 손님 이름은 문구에 넣지 않아요. 보장하는 말과 시간을 약속하는 말(즉시 · 곧 · 1분 · 24/7)도 쓰지 않아요.
6. 업체 카톡 · 잘로 링크를 열 때는 `rel="noopener noreferrer"` 를 유지해요. 업체 문의(자리 확인) A · B 문구를 고를 때 `[파트너십` 으로 시작하는 기록은 소개(A) 발송으로 치지 않아요.

**문구 ① 첫 제안**
```
Hello {shop name},

This is Uncle Day. We are a platform that introduces and books beauty and massage services in Vietnam for international travelers.

So far we have arranged {n} bookings at your shop for our guests (booked under the name "Uncle Day"), the most recent on {last date}. We hope the visits went well.

We would like to work with you more actively and build a proper partnership, so that we can introduce more guests to your shop.

May we send you a short partnership proposal? If you prefer, please let us know the best way to share it with you.

Thank you for your time!
```
**문구 ② 확인**
```
Hello {shop name}, this is Uncle Day again.
We are following up on our previous message about a partnership. If you are open to it, we would be glad to send you a short proposal. Thank you!
```
**문구 ③ 제안서 전달**
```
Thank you for your reply, {shop name}!
Here is our partnership proposal: {proposal link or file}.
Please let us know if you have any questions or would like to adjust anything.
```

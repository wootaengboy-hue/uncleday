/* 엉클데이 관리자 — '업체영업'(영업 보드) 화면 전용 한국어 / 베트남어 전환
   · 이 화면에서 쓰는 글만 (다른 탭은 안 건드려요 · 기존 admin-vi.js 와도 따로: 보드는 .notranslate 로 표시)
   · 사전은 이 파일 한 곳: K 한 줄 = [키, 한국어, 베트남어]. 베트남어가 비면 한국어가 보여요.
   · 번역은 한 번 만들어 코드에 저장해 둔 것이에요 (실행 중 AI 호출 없음 · 비용 0)
   · 콘솔에서 salesMissing() → 베트남어가 빠진 키 · 쓰이는데 사전에 없는 키 목록
   · 용어집(베트남 직원 확인용): 영업 보드 = Bảng theo dõi đối tác · 후보군 = Danh sách tiềm năng · 컨택 대상 = Cần liên hệ
     · 연락함 = Đã liên hệ · 답변·협의 중 = Đang trao đổi · 계약 = Đã ký hợp đồng · 보류·거절 = Tạm hoãn / Từ chối
     · 복사 = Sao chép · 보냈어요 = Đã gửi · 업체 = cửa hàng · 카드 = thẻ · 확정 = xác nhận · 예약 = lịch đặt · 손님 = khách
   · 영어 제안 문구 ①②③ 는 영어 그대로 (뜻풀이만 베트남어) · 날짜는 베트남어 화면에서 일/월/년 */
(() => {
  const K = [
    // ── 공통 ──
    ["c.close", "닫기", "Đóng"], ["c.save", "저장", "Lưu"], ["c.del", "삭제", "Xóa"], ["c.cancel", "취소", "Hủy"],
    ["c.saved", "저장했어요", "Đã lưu"], ["c.loading", "불러오는 중…", "Đang tải…"], ["c.none", "기록이 없어요", "Chưa có ghi nhận"],
    ["c.open", "열기", "Mở"], ["c.copy", "복사", "Sao chép"], ["c.unset", "미지정", "Chưa chọn"], ["c.me", " (나)", " (tôi)"],
    ["c.lang", "언어", "Ngôn ngữ"],
    // ── 위쪽 줄 ──
    ["h.title", "🤝 업체 영업", "🤝 Bảng theo dõi đối tác"], ["h.all", "전체", "Tất cả"], ["h.me", "👤 내 담당", "👤 Của tôi"],
    ["h.pick", "담당자 고르기", "Chọn người phụ trách"], ["h.other", "다른 담당자…", "Người phụ trách khác…"], ["h.none", "담당 없음", "Chưa có người phụ trách"],
    ["h.test", "🧪 테스트 업체 보기", "🧪 Xem cửa hàng thử nghiệm"], ["h.add", "＋ 영업 업체 추가", "＋ Thêm đối tác"],
    ["h.nick", "👋 <b>닉네임</b>을 정하면 팀원들이 이메일 대신 이름으로 보고, <b>@이름</b>으로 부를 수 있어요. ", "👋 Đặt <b>biệt danh</b> để đồng đội thấy tên thay vì email và có thể gọi bạn bằng <b>@tên</b>. "],
    ["h.nickBtn", "⚙️ 계정에서 정하기", "⚙️ Đặt trong Tài khoản"],
    ["h.hint", "업체 카드를 끌거나 <b>이동 ▸</b>(휴대폰은 <b>칸 옮기기</b>)으로 옮기고 메모 한 줄을 남겨요. 확정 예약이 1건이면 <b>후보군</b>에 자동으로 올라오고, 2건 이상이면 <b>컨택 대상</b>으로 한 번 옮겨져요 (사람이 옮긴 카드는 그대로 두고, 취소로 건수가 줄어도 카드는 그대로예요). 계약서가 서명된 업체는 <b>계약</b> 칸에만 보여요. 다음 연락일이 지나면 빨갛게 표시돼요.",
      "Kéo thẻ cửa hàng hoặc dùng <b>Chuyển ▸</b> (điện thoại: <b>Chuyển cột</b>) để chuyển cột và để lại một dòng ghi chú. Có 1 lịch đặt đã xác nhận thì thẻ tự vào <b>Danh sách tiềm năng</b>; từ 2 lịch trở lên sẽ tự chuyển một lần sang <b>Cần liên hệ</b> (thẻ do người chuyển thì giữ nguyên, số lịch giảm vì hủy cũng không đổi thẻ). Cửa hàng đã ký hợp đồng chỉ hiển thị ở cột <b>Đã ký hợp đồng</b>. Quá ngày liên hệ tiếp theo thì thẻ hiện màu đỏ."],
    // ── 여섯 칸 ──
    ["col.found", "후보군", "Danh sách tiềm năng"], ["sub.found", "확정 1건 · 자동 등록", "1 lịch đã xác nhận · tự động thêm"],
    ["col.target", "컨택 대상", "Cần liên hệ"], ["sub.target", "확정 2건 이상", "Từ 2 lịch đã xác nhận"],
    ["col.contacted", "연락함", "Đã liên hệ"], ["sub.contacted", "업체에 연락함", "Đã liên hệ cửa hàng"],
    ["col.negotiating", "답변·협의 중", "Đang trao đổi"], ["sub.negotiating", "답변 받음 · 조건 조율", "Đã có phản hồi · trao đổi điều kiện"],
    ["col.signed", "계약", "Đã ký hợp đồng"], ["sub.signed", "계약 서명 · 입점", "Đã ký hợp đồng · vào hệ thống"],
    ["col.hold", "보류·거절", "Tạm hoãn / Từ chối"], ["sub.hold", "나중에 다시", "Xem lại sau"],
    // ── 빈 보드 ──
    ["seed.msg", "영업 보드가 비어 있어요. 이미 사이트에 등록된 업체 {n}곳을 계약 상태에 맞춰 불러올까요? (수수료율이 있고 입점 확인된 곳 → 입점 완료, 나머지 → 후보 발굴)",
      "Bảng đang trống. Nhập {n} cửa hàng đã đăng ký trên trang theo tình trạng hợp đồng? (Có tỷ lệ hoa hồng và đã xác nhận hợp tác → Đã ký hợp đồng; còn lại → Danh sách tiềm năng)"],
    ["seed.btn", "불러오기", "Nhập"], ["seed.done", "{n}곳을 불러왔어요", "Đã nhập {n} cửa hàng"],
    // ── 카드 ──
    ["card.test", "테스트 업체 · 건수에 안 세요", "Cửa hàng thử nghiệm · không tính vào số liệu"], ["card.reg", "🏪 등록됨", "🏪 Đã đăng ký"],
    ["card.auto", "자동 등록", "Tự động thêm"], ["card.autoT", "미입점 업체의 예약이 확정돼 자동으로 등록됐어요", "Tự động thêm vì lịch đặt của cửa hàng chưa hợp tác đã được xác nhận"],
    ["card.src.inquiry", "문의 기록", "Nhật ký tư vấn"], ["card.src.history", "예약 이력", "Lịch sử đặt lịch"], ["card.src.booking", "첫 예약 처리", "Xử lý lịch đặt đầu tiên"], ["card.src.auto", "자동", "Tự động"],
    ["card.srcT", "가장 먼저 기록을 남긴 직원으로 자동 지정됐어요 (바꿀 수 있어요)", "Tự động gán cho nhân viên ghi nhận đầu tiên (có thể thay đổi)"],
    ["card.bkT", "엉클데이를 거쳐 확정된 예약 (확정 · 방문 완료 · 정산 · 취소 · 테스트 제외)", "Lịch đặt đã xác nhận qua Uncle Day (xác nhận · đã đến · đã quyết toán; không gồm hủy và thử nghiệm)"],
    ["card.bk", "📅 확정 {n}건", "📅 Xác nhận {n} lịch"], ["card.bkP", " · {n}명", " · {n} khách"], ["card.bkLast", " · 마지막 확정 {d}", " · Xác nhận gần nhất {d}"],
    ["card.vcT", "업체에 문의 · 답변을 남긴 기록 (연락처는 여기 없어요)", "Nhật ký hỏi và phản hồi với cửa hàng (không có thông tin liên hệ ở đây)"],
    ["card.vc", "📨 업체 연락 {d}", "📨 Liên hệ cửa hàng {d}"], ["card.vcNone", "기록 없음", "Chưa có ghi nhận"], ["card.own", " · 담당 {x}", " · Phụ trách {x}"],
    ["card.nextDef", "다음 연락", "Liên hệ tiếp"], ["card.mvAria", "칸 옮기기", "Chuyển cột"], ["card.mvOpt", "칸 옮기기…", "Chuyển cột…"],
    ["card.lastT", "마지막으로 연락 기록을 남긴 날", "Ngày ghi nhận liên hệ gần nhất"],
    // ── 전자서명 칩 ──
    ["ct.signed", "✍️ 계약 서명", "✍️ Đã ký hợp đồng"], ["ct.signedT", "전자서명 계약 완료", "Đã hoàn tất hợp đồng ký điện tử"],
    ["ct.opened", "👀 계약서 열람", "👀 Đã mở hợp đồng"], ["ct.openedT", "업체가 계약서를 열었지만 아직 서명 전이에요", "Cửa hàng đã mở hợp đồng nhưng chưa ký"],
    ["ct.sent", "📨 계약서 보냄", "📨 Đã gửi hợp đồng"], ["ct.sentT", "계약서 링크를 보냈어요", "Đã gửi liên kết hợp đồng"],
    ["ct.exp", "⌛ 계약서 만료", "⌛ Hợp đồng hết hạn"], ["ct.expT", "계약서 링크가 만료됐어요 · 관리자 → 계약에서 다시 만들 수 있어요", "Liên kết hợp đồng đã hết hạn · có thể tạo lại ở Quản trị → Hợp đồng"],
    // ── 칸 옮기기 창 ──
    ["mv.text", "‘{col}’ 칸으로 옮겨요.", "Chuyển thẻ sang cột ‘{col}’."], ["mv.memo", "메모 한 줄", "Ghi chú một dòng"],
    ["mv.memoHint", "(선택 · 카드에 보여요 · 120자까지)", "(không bắt buộc · hiển thị trên thẻ · tối đa 120 ký tự)"],
    ["mv.ph", "예: 잘로로 첫 연락 보냄", "VD: Đã nhắn Zalo lần đầu"], ["mv.go", "옮기기", "Chuyển"],
    ["mv.locked", "옮기지 못했어요 · 계약서가 서명된 업체의 카드는 '계약' 칸에만 보여요 (계약이 테스트라면 업체 계약서 화면에서 '🧪 테스트로' 표시한 뒤 옮겨 주세요)", "Không chuyển được · thẻ của cửa hàng đã ký hợp đồng chỉ hiển thị ở cột ‘Đã ký hợp đồng’"],
    ["mv.unBody", "이 카드의 업체에 서명된 계약 기록이 {n}건 있어요 ({why}). 테스트 계약이 맞으면 그 기록을 '🧪 테스트'로 표시하고 카드를 옮길 수 있어요. 실제 계약이면 누르지 마세요.", "Cửa hàng của thẻ này có {n} bản hợp đồng đã ký ({why}). Nếu là hợp đồng thử nghiệm, đánh dấu ‘🧪 Thử nghiệm’ để chuyển thẻ. Nếu là hợp đồng thật, đừng bấm."],
    ["mv.unWhyTest", "테스트 카드", "thẻ thử nghiệm"],
    ["mv.unWhyNoShop", "목록에 없는 업체", "cửa hàng không có trong danh sách"],
    ["mv.unGo", "테스트 계약이 맞아요 · 표시하고 옮기기", "Đúng là thử nghiệm · Đánh dấu và chuyển"],
    ["mv.unDone", "계약 기록을 테스트로 표시했어요", "Đã đánh dấu hợp đồng là thử nghiệm"],
    ["mv.signed", "계약서가 서명된 업체는 '계약' 칸에만 보여요", "Cửa hàng đã ký hợp đồng chỉ hiển thị ở cột ‘Đã ký hợp đồng’"],
    ["mv.done", "계약 완료! 업체 카드를 열어 '사이트에 업체 등록'을 눌러 주세요.", "Đã ký hợp đồng! Hãy mở thẻ và bấm ‘Đăng ký cửa hàng lên trang’."],
    // ── 새 업체 ──
    ["new.title", "영업 업체 추가", "Thêm đối tác"], ["new.add", "추가", "Thêm"], ["new.need", "업체 이름을 적어 주세요", "Vui lòng nhập tên cửa hàng"],
    ["new.nextPh", "예: 잘로로 첫 연락", "VD: Liên hệ lần đầu qua Zalo"],
    ["f.name", "업체 이름", "Tên cửa hàng"], ["f.city", "지역", "Khu vực"], ["f.cat", "카테고리", "Danh mục"], ["f.map", "구글 지도 링크", "Liên kết Google Maps"],
    ["f.next", "다음 할 일", "Việc tiếp theo"], ["f.date", "날짜", "Ngày"], ["f.person", "업체 담당자", "Người phụ trách bên cửa hàng"],
    ["f.contact", "연락처 (전화·잘로·카톡)", "Liên hệ (điện thoại · Zalo · KakaoTalk)"], ["f.rate", "수수료율 (%)", "Tỷ lệ hoa hồng (%)"], ["f.ours", "우리 담당자", "Người phụ trách bên mình"],
    // ── 카드 자세히 ──
    ["lead.aria", "영업 업체", "Đối tác"], ["lead.stages", "진행 단계", "Giai đoạn"], ["lead.what", "무엇을", "Việc gì"],
    ["lead.nextPh", "예: 수수료 15% 제안서 보내기", "VD: Gửi bản đề xuất hoa hồng 15%"], ["lead.when", "언제", "Khi nào"], ["lead.info", "업체 정보", "Thông tin cửa hàng"],
    ["lead.personPh", "예: Ms. Linh (매니저)", "VD: Ms. Linh (quản lý)"], ["lead.ratePh", "제안·합의", "Đề xuất / thỏa thuận"],
    ["lead.memo", "메모", "Ghi chú"], ["lead.memoHint", "— 미팅 노트, 조건 등 ('/' 또는 📄 템플릿)", "— ghi chú cuộc họp, điều kiện… (gõ ‘/’ hoặc 📄 mẫu)"],
    ["lead.tasks", "할 일", "Công việc"], ["lead.tasksSub", "이 업체와 관련된 일", "Việc liên quan đến cửa hàng này"], ["lead.taskAdd", "＋ 할 일 만들기", "＋ Tạo công việc"],
    ["lead.files", "📎 첨부파일", "📎 Tệp đính kèm"], ["lead.filesSub", "계약서·사업자등록증 (관리자만 열람)", "Hợp đồng · giấy đăng ký kinh doanh (chỉ quản trị viên xem)"],
    ["lead.cmt", "💬 댓글", "💬 Bình luận"], ["lead.cmtSub", "관리자끼리 의견 나누기", "Trao đổi ý kiến giữa các quản trị viên"],
    ["lead.log", "연락 기록", "Nhật ký liên hệ"], ["lead.logSub", "업체와 연락한 내역", "Lịch sử liên hệ với cửa hàng"],
    ["lead.logPh", "예: 매니저와 통화, 다음 주 화요일 방문 약속", "VD: Gọi cho quản lý, hẹn ghé thăm thứ Ba tuần sau"], ["lead.logAdd", "남기기", "Ghi lại"],
    ["lead.noTask", "아직 없어요", "Chưa có"], ["lead.testTag", " · 🧪 테스트", " · 🧪 Thử nghiệm"],
    ["lead.moved", "{col}(으)로 옮겼어요", "Đã chuyển sang ‘{col}’"], ["lead.shopOpen", "🏪 {name} 업체 정보", "🏪 Thông tin cửa hàng {name}"],
    ["lead.testBtnT", "테스트 업체는 보드에서 숨기고 확정 건수에 안 세요 (카드는 지우지 않아요)", "Cửa hàng thử nghiệm bị ẩn khỏi bảng và không tính vào số lịch xác nhận (thẻ không bị xóa)"],
    ["lead.testOff", "🧪 테스트 업체 해제", "🧪 Bỏ đánh dấu thử nghiệm"], ["lead.testOn", "🧪 테스트 업체로 표시", "🧪 Đánh dấu là thử nghiệm"],
    ["lead.shopNew", "🏪 사이트에 업체 등록", "🏪 Đăng ký cửa hàng lên trang"], ["lead.linkOpt", "기존 업체와 연결…", "Liên kết với cửa hàng có sẵn…"],
    ["lead.testedOn", "테스트 업체로 표시했어요 · 보드에서 숨겨져요", "Đã đánh dấu thử nghiệm · sẽ ẩn khỏi bảng"], ["lead.testedOff", "테스트 업체 표시를 풀었어요", "Đã bỏ đánh dấu thử nghiệm"],
    ["lead.linked", "사이트 업체와 연결했어요", "Đã liên kết với cửa hàng trên trang"],
    ["lead.registered", "업체를 등록하고 영업 카드와 연결했어요 ✅ (사이트에는 '보이기'를 켜야 나와요)", "Đã đăng ký cửa hàng và liên kết với thẻ ✅ (cần bật ‘Hiển thị’ thì trên trang mới thấy)"],
    ["lead.nextSaved", "다음 할 일을 저장했어요", "Đã lưu việc tiếp theo"],
    ["lead.delQ", "'{name}' 영업 카드를 지울까요?", "Xóa thẻ ‘{name}’?"],
    ["lead.delDesc", "연락 기록도 함께 지워져요. 진행을 멈춘 업체는 지우지 말고 '보류·거절'로 옮기는 걸 권해요.", "Nhật ký liên hệ cũng sẽ bị xóa. Với cửa hàng đã ngừng, nên chuyển sang ‘Tạm hoãn / Từ chối’ thay vì xóa."],
    ["log.call", "📞 통화", "📞 Gọi điện"], ["log.msg", "💬 메시지", "💬 Tin nhắn"], ["log.visit", "🚶 방문", "🚶 Ghé thăm"], ["log.memo", "📝 메모", "📝 Ghi chú"],
    ["log.created", "영업 시작", "Bắt đầu tiếp cận"], ["log.stage", "단계 변경", "Đổi giai đoạn"], ["log.assignee", "담당자 변경", "Đổi người phụ trách"], ["log.shop", "사이트 업체와 연결", "Liên kết với cửa hàng trên trang"],
    // ── 예약 상태 (목록 표) ──
    ["bk.requested", "접수", "Tiếp nhận"], ["bk.shop_ok", "업체가능", "Cửa hàng nhận được"], ["bk.confirmed", "확정", "Đã xác nhận"], ["bk.rejected", "불가", "Không nhận được"],
    ["bk.reschedule", "변경안내", "Đề nghị đổi giờ"], ["bk.visited", "방문완료", "Đã đến"], ["bk.settled", "정산완료", "Đã quyết toán"], ["bk.cancelled", "취소", "Đã hủy"], ["bk.noshow", "노쇼", "Khách không đến"],
    // ── 영업 자료 상자 (admin-sales.js) ──
    ["s.title", "🗂 영업 자료", "🗂 Tài liệu tiếp cận"], ["s.badgeAdm", "관리자 · 영업", "Quản trị · Kinh doanh"], ["s.badge", "영업", "Kinh doanh"],
    ["s.bk", "📅 예약 {n}건 · {p}명", "📅 {n} lịch đặt · {p} khách"], ["s.needShop", "사이트 업체와 연결되면 예약이 보여요", "Liên kết với cửa hàng trên trang thì sẽ hiện lịch đặt"],
    ["s.bkList", "예약 {n}건 보기", "Xem {n} lịch đặt"], ["s.thDate", "방문일", "Ngày đến"], ["s.thPpl", "인원", "Số khách"], ["s.thMenu", "메뉴", "Dịch vụ"],
    ["s.thSt", "상태", "Trạng thái"], ["s.thAmt", "예상 금액", "Số tiền dự kiến"], ["s.ppl", "{n}명", "{n} khách"],
    ["s.links", "🔗 소개 자료 링크", "🔗 Liên kết tài liệu giới thiệu"],
    ["s.l1", "📘 사장님 소개 페이지", "📘 Trang giới thiệu cho chủ cửa hàng"], ["s.l2", "🎬 시뮬레이션 (데모)", "🎬 Mô phỏng (demo)"], ["s.l3", "💬 잘로 알림 설정 안내", "💬 Hướng dẫn cài thông báo Zalo"],
    ["s.sum", "✉️ 업체에 보낼 요약 문구", "✉️ Nội dung tóm tắt gửi cửa hàng"], ["s.sumSub", "숫자만 · 손님 이름 · 연락처 없음", "chỉ có số liệu · không có tên và liên hệ của khách"],
    ["s.langVi", "베트남어", "Tiếng Việt"], ["s.langEn", "영어", "Tiếng Anh"], ["s.langKo", "한국어", "Tiếng Hàn"], ["s.copyTxt", "📋 문구 복사", "📋 Sao chép nội dung"],
    ["s.ctTitle", "✍️ 전자서명 계약", "✍️ Hợp đồng ký điện tử"],
    ["s.ct.signed", "서명 완료", "Đã ký"], ["s.ct.opened", "업체가 열었지만 서명 전", "Cửa hàng đã mở nhưng chưa ký"], ["s.ct.sent", "링크 보냄 (서명 전)", "Đã gửi liên kết (chưa ký)"], ["s.ct.expired", "링크 만료", "Liên kết hết hạn"],
    ["s.ctHint", "서명되면 카드가 입점으로 옮겨져요 · 이 카드는 서명 전에 이미 있던 거라면 직접 옮겨 주세요", "Khi cửa hàng ký, thẻ sẽ tự chuyển sang cột hợp đồng · nếu thẻ này đã có từ trước khi ký thì hãy tự chuyển"],
    ["s.inq", "💬 문의 이력 {n}건", "💬 Lịch sử tư vấn ({n})"],
    ["s.ctcHint", "직원만 보여요 · 열기만 하고 아무것도 보내지 않아요", "Chỉ nhân viên thấy · chỉ mở ứng dụng, không tự gửi gì"],
    ["s.ctcNone", "등록된 업체 연락처가 없어요 (업체 편집 → 계약)", "Chưa có thông tin liên hệ của cửa hàng (Sửa cửa hàng → Hợp đồng)"],
    ["s.vTitle", "📊 계약했다면 벌었을 수수료", "📊 Hoa hồng có thể thu nếu đã ký hợp đồng"], ["s.vTag", "가상(분석용)", "Giả định (để phân tích)"],
    ["s.vN", "{n}건", "{n} lịch"], ["s.vAssume", " (가정 {nA}건 포함 · 확실한 것만 ~ 가정 포함)", " (gồm {nA} lịch giả định · chỉ phần chắc chắn ~ gồm giả định)"],
    ["s.vRateA", "수수료율 {r}% (이 카드)", "tỷ lệ hoa hồng {r}% (thẻ này)"], ["s.vRateB", "수수료율 예약 · 업체 · 기본 순서", "tỷ lệ hoa hồng theo thứ tự: lịch đặt › cửa hàng › mặc định"],
    ["s.vUnk", " · 금액 없음 {n}건 제외", " · bỏ qua {n} lịch chưa có số tiền"], ["s.vNote", "실제 정산 · 매출에는 안 섞이는 참고 숫자예요.", "Đây chỉ là số tham khảo, không lẫn vào quyết toán hay doanh thu thực tế."],
    // ── 파트너십 제안 문구 ──
    ["pt.title", "✉️ 파트너십 제안 문구", "✉️ Nội dung đề xuất hợp tác"], ["pt.sub", "{step} · 영어 · 자동으로 보내지 않아요", "{step} · tiếng Anh · không tự động gửi"],
    ["pt.n1", "① 첫 제안", "① Đề xuất đầu tiên"], ["pt.n2", "② 확인", "② Nhắc lại"], ["pt.n3", "③ 제안서 전달", "③ Gửi bản đề xuất"],
    ["pt.link", "제안서 링크 또는 파일 이름", "Liên kết hoặc tên tệp bản đề xuất"], ["pt.linkPh", "제안서 링크를 넣어 주세요", "Nhập liên kết bản đề xuất"], ["pt.linkEn", "[제안서 링크를 넣어 주세요]", "[Nhập liên kết bản đề xuất]"],
    ["pt.noName", "⚠ 영문 업체명 확인 필요 · 한국어 이름은 영어 문구에 쓰지 않아요 · 문구의 {ph} 자리를 채워서 보내 주세요", "⚠ Cần kiểm tra tên cửa hàng bằng tiếng Anh · không dùng tên tiếng Hàn trong nội dung tiếng Anh · hãy điền vào chỗ {ph} rồi mới gửi"],
    ["pt.noN", "⚠ 확정 건수를 확인하지 못해 건수 문장을 뺐어요", "⚠ Không xác định được số lịch đã xác nhận nên đã bỏ câu nêu số lượng"],
    ["pt.why1", "사이트 업체와 연결되면 확정 건수가 채워져요", "Liên kết với cửa hàng trên trang thì số lịch xác nhận sẽ được điền"], ["pt.why2", "예약 표를 아직 못 불러와 카드에 저장된 숫자를 썼어요", "Chưa tải được bảng đặt lịch nên dùng số đã lưu trên thẻ"],
    ["pt.noLast", "지난 확정 방문일이 없어 '가장 최근' 날짜 문장은 뺐어요", "Chưa có ngày đến đã xác nhận trong quá khứ nên bỏ câu về ngày gần nhất"],
    ["pt.mean", "한국어 뜻 보기", "Xem nghĩa tiếng Việt"], ["pt.need", "확인 필요", "cần kiểm tra"],
    ["pt.m1", "엉클데이 소개 → 지금까지 '엉클데이' 이름으로 {n}건을 연결했고 가장 최근은 {date} → 더 적극적으로 협력하고 정식 파트너십을 맺고 싶다 → 짧은 제안서를 보내도 될지, 편한 전달 방법은 무엇인지 → 감사",
      "Giới thiệu Uncle Day → Đến nay đã kết nối {n} lượt đặt lịch dưới tên ‘Uncle Day’, gần nhất vào {date} → Muốn hợp tác tích cực hơn và ký hợp tác chính thức → Hỏi có thể gửi bản đề xuất ngắn không và gửi bằng cách nào thuận tiện → Cảm ơn"],
    ["pt.m2", "엉클데이예요. 앞서 보낸 파트너십 메시지의 후속이에요. 관심이 있으시면 짧은 제안서를 보내 드릴게요. 감사합니다.",
      "Đây là Uncle Day. Tin nhắn này tiếp nối thư đề nghị hợp tác đã gửi trước đó. Nếu quý cửa hàng quan tâm, chúng tôi sẽ gửi bản đề xuất ngắn. Xin cảm ơn."],
    ["pt.m3", "답변 감사합니다. 파트너십 제안서를 보내 드려요. 궁금한 점이나 조정하고 싶은 부분이 있으면 알려 주세요.",
      "Cảm ơn quý cửa hàng đã phản hồi. Chúng tôi gửi bản đề xuất hợp tác. Nếu có thắc mắc hoặc muốn điều chỉnh phần nào, xin cho chúng tôi biết."],
    ["pt.memo1", "옮길 때 남길 메모 한 줄 (선택)", "Ghi chú một dòng khi chuyển cột (không bắt buộc)"], ["pt.memo", "메모 한 줄 (선택)", "Ghi chú một dòng (không bắt buộc)"],
    ["pt.copy", "📋 복사", "📋 Sao chép"], ["pt.sent", "✅ 보냈어요", "✅ Đã gửi"],
    ["pt.hint", "[보냈어요]를 누르면 업체 연락 기록을 남겨요{mv} · 실제 전송은 직접 해 주세요", "Bấm [Đã gửi] để ghi nhận liên hệ với cửa hàng{mv} · bạn cần tự gửi tin nhắn"],
    ["pt.mv1", " · 카드는 '연락함'으로 옮겨져요", " · thẻ sẽ chuyển sang ‘Đã liên hệ’"], ["pt.mv2", " · 카드 칸은 그대로예요", " · thẻ giữ nguyên cột"],
    ["pt.noNameQ", "영문 업체명이 비어 있어요. 그래도 복사할까요?", "Chưa có tên cửa hàng bằng tiếng Anh. Vẫn sao chép chứ?"],
    ["pt.copied", "제안 문구를 복사했어요", "Đã sao chép nội dung đề xuất"], ["s.copied", "문구를 복사했어요", "Đã sao chép nội dung"], ["s.linkCopied", "링크를 복사했어요", "Đã sao chép liên kết"],
    ["pt.logged", "업체 연락 기록을 남겼어요", "Đã ghi nhận liên hệ với cửa hàng"], ["pt.movedLogged", "연락함으로 옮기고 업체 연락 기록을 남겼어요", "Đã chuyển sang ‘Đã liên hệ’ và ghi nhận liên hệ"],
    ["pt.errLbl", "연락 기록", "Nhật ký liên hệ"], ["pt.errNo", "기록하지 못했어요", "Không ghi nhận được"],
    ["db.seed", "불러오기", "Nhập"], ["db.add", "추가", "Thêm"], ["db.del", "삭제", "Xóa"],
  ];
  const KO = {}, VI = {}; K.forEach(([k, ko, vi]) => { KO[k] = ko; if (vi) VI[k] = vi; });
  const KEY = "ud_sales_lang";
  let LANG = "ko";
  try { if (localStorage.getItem(KEY) === "vi") LANG = "vi"; } catch (e) { /* 저장 못 해도 한국어 */ }
  const warned = {};
  const fill = (s, v) => v ? s.replace(/\{(\w+)\}/g, (m, k) => (k in v ? v[k] : m)) : s;
  const pick = (k, lang) => {
    if (!(k in KO)) { if (!warned[k]) { warned[k] = 1; try { console.warn("[업체영업 번역] 사전에 없는 키:", k); } catch (e) {} } return k; }
    return lang === "vi" && VI[k] ? VI[k] : KO[k];
  };
  // salesT(키, {변수}) — 지금 고른 언어 · salesT.ko(키, {변수}) — 항상 한국어 (DB 에 남기는 글 · 다른 탭과 같이 쓰는 자리)
  const T = (k, v) => fill(pick(k, LANG), v);
  T.ko = (k, v) => fill(pick(k, "ko"), v);
  window.salesT = T;
  window.salesLang = () => LANG;
  window.salesSetLang = l => { LANG = l === "vi" ? "vi" : "ko"; try { localStorage.setItem(KEY, LANG); } catch (e) {} };
  const pad = n => String(n).padStart(2, "0");
  // 날짜: 한국어는 기존 dayKo · 베트남어는 일/월/년 (문자열만 읽어서 시간대 영향 없음)
  window.salesDate = ymd => {
    if (!ymd) return "";
    if (LANG !== "vi") return typeof dayKo === "function" ? dayKo(ymd) : ymd;
    const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd)); return m ? `${m[3]}/${m[2]}/${m[1]}` : String(ymd);
  };
  window.salesDm = ymd => { const m = /^\d{4}-(\d{2})-(\d{2})/.exec(String(ymd || "")); return m ? (LANG === "vi" ? `${m[2]}/${m[1]}` : `${m[1]}/${m[2]}`) : ""; };
  window.salesDt = ts => {
    if (!ts) return ""; if (LANG !== "vi") return typeof dt === "function" ? dt(ts) : "";
    const d = new Date(ts); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
  };
  window.salesNum = x => (+x || 0).toLocaleString(LANG === "vi" ? "vi-VN" : "ko-KR");
  // 위쪽 KO | VI 고르기
  window.salesLangSeg = () => `<div class="seg notranslate" id="slLangSeg" role="group" aria-label="${T("c.lang")}"><button type="button" data-sl="ko" class="${LANG === "ko" ? "on" : ""}" aria-pressed="${LANG === "ko"}">KO</button><button type="button" data-sl="vi" class="${LANG === "vi" ? "on" : ""}" aria-pressed="${LANG === "vi"}">VI</button></div>`;
  // 콘솔: 베트남어가 빠진 키 · (warned 에 쌓인) 사전에 없는 키
  window.salesMissing = () => { const r = { 베트남어_없음: K.filter(x => !x[2]).map(x => x[0]), 사전에_없는_키: Object.keys(warned), 전체: K.length }; console.log(r); return r; };
})();

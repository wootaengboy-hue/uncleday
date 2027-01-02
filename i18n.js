/* 화면에 고정으로 나오는 문구(버튼, 제목 등)의 번역표입니다.
   일본어를 추가하려면 아래 en 덩어리를 복사해 ja: { ... } 로 만들고 번역하세요. */
const UI = {
  ko: {
    search: "마사지, 얼굴윤곽, 피부관리 검색", consult: "상담하기", all: "전체",
    catTitle: "어떤 케어를 찾으세요?", recommend: "추천 업체", shopsOf: "{n} 업체",
    steps: "이용 방법", reviews: "이용 후기", faq: "자주 묻는 질문",
    partner: "업체 사장님이신가요?", partnerDesc: "입점 문의를 남겨 주세요.", partnerBtn: "입점 문의하기",
    empty: "조건에 맞는 업체가 아직 없어요.", notFound: "업체를 찾을 수 없어요.", back: "← 목록으로",
    about: "소개", info: "이용 안내", address: "주소", hours: "영업시간", closedDays: "휴무", none: "없음",
    staffLangs: "응대 언어", map: "지도 보기", menu: "메뉴", consultPrice: "상담 후 안내", min: "분",
    book: "예약 요청", bookBtn: "예약 요청하기", mgPick: "시간을 골라 예약해요", ex_fee: "추가 요금", ex_tip: "관리사 팁", pm_ppl: "{n}인 이상", m_all: "전체", tot_title: "예상 결제 금액", tot_disc: "할인", tot_sum: "가게에서 낼 금액 (예상)", tot_note: "결제는 가게에서 해요. 인원 · 시간 할인은 실제 방문 인원 · 시간으로 가게가 확인해요.", m_other: "기타", pm_time: "{a}~{b} 예약", ex_total: "가게에서 낼 금액 (예상)", ex_noDisc: "할인 없음", pick: "선택",
    fMenu: "메뉴", fDate: "날짜", fTime: "시간", fPeople: "인원", fName: "이름",
    fContact: "연락처 (전화번호 / 카카오톡 ID / WhatsApp / 이메일)", fNote: "요청사항",
    closedAlert: "이 날은 쉬는 날이에요. 다른 날짜를 골라 주세요.",
    notice: "※ 예약 '요청'입니다. 업체 확인 후 확정 연락을 드려요.",
    doneTitle: "예약 요청이 준비됐어요", doneSent: "요청이 전송되었어요. 확정되면 연락드릴게요.",
    doneManual: "아래 내용을 복사해서 카카오톡이나 이메일로 보내 주세요.",
    copy: "내용 복사", copied: "복사됨!", viaKakao: "카카오톡 열기", viaMail: "이메일로 보내기",
    days: ["일", "월", "화", "수", "목", "금", "토"],
    recoFor: "이런 분께 추천해요:", price: "가격", overview: "한눈에 보기", status: "정보 확인 현황", confirmed: "확인됨", chkConsent: "업체 확인·입점 동의", similar: "비슷한 업체", soon: "준비 중", comingSoon: "아직 준비 중이에요. 곧 만나볼 수 있도록 업체를 모으고 있어요.", unverified: "정보 확인 중", unverifiedNote: "이 업체 정보는 아직 확인 중이에요. 가격·영업시간은 상담 시 안내해 드려요.", tbd: "확인 중", menuBoard: "가격표", certBadge: "엉클 인증업체", noRating: "아직 후기가 없어요", nearBtn: "📍 내 위치에서 가까운 순", nearPick: "기준 장소 고르기", nearOff: "기본 순서", nearFromMe: "내 위치에서 가까운 순이에요", nearFromPlace: "{p}에서 가까운 순이에요", nearWait: "위치를 확인하고 있어요…", nearFail: "위치를 쓸 수 없어요. 대신 기준 장소를 골라 주세요.", nearApprox: "거리는 대략적인 값이에요", rvTitle: "이용 후기", rvNone: "아직 후기가 없어요. 다녀오셨다면 첫 후기를 남겨 주세요!", rvWrite: "후기 남기기", rvStars: "별점", rvName: "이름 (닉네임)", rvVisit: "방문한 달", rvMenu: "이용한 메뉴 (선택)", rvText: "후기 내용", rvTextPh: "좋았던 점, 아쉬웠던 점을 편하게 적어 주세요", rvContact: "연락처 (선택 · 공개 안 돼요)", rvSend: "후기 보내기", rvNotice: "※ 보내 주신 후기는 확인 후 게시돼요.", rvDoneSent: "후기가 전송되었어요. 확인 후 게시할게요. 감사합니다!", rvDoneManual: "아래 내용을 복사해서 카카오톡이나 이메일로 보내 주시면 확인 후 게시할게요.", rvNeedStar: "별점을 골라 주세요.", rvShort: "후기를 10자 이상 적어 주세요.", rvAt: "이용 업체", rvCount: "후기 {n}개", tapZoom: "가격표를 누르면 크게 볼 수 있어요.",
    approx: "약", lang_ko: "한국어", lang_en: "영어", lang_vi: "베트남어", lang_ja: "일본어", lang_zh: "중국어"
  },
  en: {
    search: "Search massage, facial, contouring…", consult: "Contact us", all: "All",
    catTitle: "What are you looking for?", recommend: "Recommended", shopsOf: "{n} shops",
    steps: "How it works", reviews: "Reviews", faq: "FAQ",
    partner: "Own a shop?", partnerDesc: "Contact us to get listed.", partnerBtn: "Apply to list",
    empty: "No shops match yet.", notFound: "Shop not found.", back: "← Back to list",
    about: "About", info: "Details", address: "Address", hours: "Hours", closedDays: "Closed", none: "None",
    staffLangs: "Languages", map: "View map", menu: "Menu", consultPrice: "Price on consultation", min: "min",
    book: "Booking request", bookBtn: "Send request", mgPick: "Pick a duration to book", ex_fee: "Extra fee", ex_tip: "Therapist tip", pm_ppl: "{n}+ guests", m_all: "All", tot_title: "Estimated total", tot_disc: "Discount", tot_sum: "Pay at the shop (est.)", tot_note: "You pay at the shop. Group and time discounts are confirmed by the shop on your visit.", m_other: "Other", pm_time: "booking {a}–{b}", ex_total: "Pay at the shop (est.)", ex_noDisc: "no discount", pick: "Select",
    fMenu: "Service", fDate: "Date", fTime: "Time", fPeople: "Guests", fName: "Name",
    fContact: "Contact (Phone / KakaoTalk ID / WhatsApp / Email)", fNote: "Notes",
    closedAlert: "The shop is closed that day. Please pick another date.",
    notice: "* This is a request. We will confirm after checking with the shop.",
    doneTitle: "Your request is ready", doneSent: "Request sent. We will contact you once confirmed.",
    doneManual: "Please copy the text below and send it via KakaoTalk or email.",
    copy: "Copy text", copied: "Copied!", viaKakao: "Open KakaoTalk", viaMail: "Send by email",
    days: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"],
    recoFor: "Great for:", price: "Price", overview: "At a glance", status: "Verification status", confirmed: "Confirmed", chkConsent: "Shop confirmation", similar: "Similar shops", soon: "Coming soon", comingSoon: "Coming soon. We are lining up shops for this section.", unverified: "Info pending", unverifiedNote: "This shop's details are still being verified. Prices and hours will be confirmed on inquiry.", tbd: "To be confirmed", menuBoard: "Price list", certBadge: "Uncle Certified", noRating: "No reviews yet", nearBtn: "📍 Nearest to me", nearPick: "Choose a place", nearOff: "Default order", nearFromMe: "Sorted by distance from you", nearFromPlace: "Sorted by distance from {p}", nearWait: "Finding your location…", nearFail: "Location is unavailable. Please choose a place instead.", nearApprox: "Distances are approximate", rvTitle: "Reviews", rvNone: "No reviews yet. If you have visited, be the first to leave one!", rvWrite: "Write a review", rvStars: "Rating", rvName: "Name (nickname)", rvVisit: "Month of visit", rvMenu: "Service used (optional)", rvText: "Your review", rvTextPh: "Tell us what you liked or what could be better", rvContact: "Contact (optional, not published)", rvSend: "Send review", rvNotice: "* Reviews are published after we check them.", rvDoneSent: "Thanks! Your review was sent and will appear after we check it.", rvDoneManual: "Please copy the text below and send it via KakaoTalk or email. We will publish it after checking.", rvNeedStar: "Please choose a rating.", rvShort: "Please write at least 10 characters.", rvAt: "Shop", rvCount: "{n} reviews", tapZoom: "Tap a price list to enlarge it.",
    approx: "≈", lang_ko: "Korean", lang_en: "English", lang_vi: "Vietnamese", lang_ja: "Japanese", lang_zh: "Chinese"
  },
  vi: {
    search: "Tìm massage, chăm sóc da, gọt mặt…", consult: "Liên hệ", all: "Tất cả",
    catTitle: "Bạn đang tìm dịch vụ gì?", recommend: "Gợi ý cho bạn", shopsOf: "Cơ sở {n}",
    steps: "Cách sử dụng", reviews: "Đánh giá", faq: "Câu hỏi thường gặp",
    partner: "Bạn là chủ cơ sở?", partnerDesc: "Hãy liên hệ để được đăng trên Uncle Day.", partnerBtn: "Đăng ký hợp tác",
    empty: "Chưa có cơ sở phù hợp.", notFound: "Không tìm thấy cơ sở.", back: "← Quay lại danh sách",
    about: "Giới thiệu", info: "Thông tin", address: "Địa chỉ", hours: "Giờ mở cửa", closedDays: "Ngày nghỉ", none: "Không có",
    staffLangs: "Ngôn ngữ hỗ trợ", map: "Xem bản đồ", menu: "Dịch vụ", consultPrice: "Báo giá khi tư vấn", min: "phút",
    book: "Yêu cầu đặt lịch", bookBtn: "Gửi yêu cầu", mgPick: "Chọn thời lượng để đặt", ex_fee: "Phụ phí", ex_tip: "Tiền tip KTV", pm_ppl: "từ {n} khách", m_all: "Tất cả", tot_title: "Tổng dự kiến", tot_disc: "Giảm giá", tot_sum: "Thanh toán tại tiệm (dự kiến)", tot_note: "Bạn thanh toán tại tiệm. Ưu đãi theo số người và giờ sẽ được tiệm xác nhận khi bạn đến.", m_other: "Khác", pm_time: "đặt lúc {a}–{b}", ex_total: "Thanh toán tại tiệm (dự kiến)", ex_noDisc: "không giảm giá", pick: "Chọn",
    fMenu: "Dịch vụ", fDate: "Ngày", fTime: "Giờ", fPeople: "Số người", fName: "Họ tên",
    fContact: "Liên hệ (Số điện thoại / KakaoTalk ID / Zalo / WhatsApp / Email)", fNote: "Yêu cầu thêm",
    closedAlert: "Cơ sở nghỉ vào ngày này. Vui lòng chọn ngày khác.",
    notice: "* Đây là yêu cầu đặt lịch. Chúng tôi sẽ xác nhận sau khi kiểm tra với cơ sở.",
    doneTitle: "Yêu cầu đã sẵn sàng", doneSent: "Đã gửi yêu cầu. Chúng tôi sẽ liên hệ khi lịch được xác nhận.",
    doneManual: "Vui lòng sao chép nội dung bên dưới và gửi qua KakaoTalk hoặc email.",
    copy: "Sao chép", copied: "Đã sao chép!", viaKakao: "Mở KakaoTalk", viaMail: "Gửi email",
    days: ["CN", "T2", "T3", "T4", "T5", "T6", "T7"],
    recoFor: "Phù hợp với:", price: "Giá", overview: "Tổng quan", status: "Tình trạng xác minh", confirmed: "Đã xác nhận", chkConsent: "Cơ sở xác nhận", similar: "Cơ sở tương tự", soon: "Sắp có", comingSoon: "Sắp ra mắt. Chúng tôi đang tìm các cơ sở cho mục này.", unverified: "Đang xác minh", unverifiedNote: "Thông tin cơ sở này đang được xác minh. Giá và giờ mở cửa sẽ được báo khi bạn liên hệ.", tbd: "Đang xác minh", menuBoard: "Bảng giá", certBadge: "Uncle chứng nhận", noRating: "Chưa có đánh giá", nearBtn: "📍 Gần tôi nhất", nearPick: "Chọn địa điểm", nearOff: "Thứ tự mặc định", nearFromMe: "Sắp xếp theo khoảng cách từ bạn", nearFromPlace: "Sắp xếp theo khoảng cách từ {p}", nearWait: "Đang xác định vị trí…", nearFail: "Không dùng được vị trí. Vui lòng chọn một địa điểm.", nearApprox: "Khoảng cách chỉ mang tính ước lượng", rvTitle: "Đánh giá", rvNone: "Chưa có đánh giá. Nếu đã ghé, hãy là người đầu tiên đánh giá nhé!", rvWrite: "Viết đánh giá", rvStars: "Chấm điểm", rvName: "Tên (biệt danh)", rvVisit: "Tháng ghé thăm", rvMenu: "Dịch vụ đã dùng (không bắt buộc)", rvText: "Nội dung đánh giá", rvTextPh: "Hãy chia sẻ điều bạn thích hoặc điều cần cải thiện", rvContact: "Liên hệ (không bắt buộc, không công khai)", rvSend: "Gửi đánh giá", rvNotice: "* Đánh giá sẽ được đăng sau khi chúng tôi kiểm tra.", rvDoneSent: "Cảm ơn bạn! Đánh giá đã được gửi và sẽ hiển thị sau khi kiểm tra.", rvDoneManual: "Vui lòng sao chép nội dung bên dưới và gửi qua KakaoTalk hoặc email. Chúng tôi sẽ đăng sau khi kiểm tra.", rvNeedStar: "Vui lòng chọn số sao.", rvShort: "Vui lòng viết ít nhất 10 ký tự.", rvAt: "Cơ sở", rvCount: "{n} đánh giá", tapZoom: "Chạm vào bảng giá để phóng to.",
    approx: "≈", lang_ko: "Tiếng Hàn", lang_en: "Tiếng Anh", lang_vi: "Tiếng Việt", lang_ja: "Tiếng Nhật", lang_zh: "Tiếng Trung"
  }
};

/* 온라인 예약 · 예약확인증 문구 */
Object.assign(UI.ko, {
  bkSending: "보내는 중…", bkDoneTitle: "예약 요청이 접수됐어요",
  bkDoneDesc: "업체에 예약 가능 여부를 확인한 뒤 연락드릴게요. 예약확인증에서 진행 상황을 볼 수 있어요.",
  bkVoucher: "예약확인증 보기", bkKakao: "카카오톡으로 예약번호 보내기", bkKakaoCopied: "예약 내용이 복사됐어요. 카카오톡 채팅창에 붙여 넣어 주세요.",
  bkFail: "온라인 접수가 잠시 안 돼요. 아래 내용을 복사해서 카카오톡으로 보내 주세요.",
  vTitle: "예약확인증", vCode: "예약번호", vStatus: "진행 상황", vShop: "업체", vDate: "방문 일시", vMenu: "메뉴", vPeople: "인원",
  vPeopleN: "{n}명", vPrice: "예상 금액", vPriceNote: "결제는 업체에서 직접 해요. 엉클데이에 따로 내는 돈은 없어요.",
  vName: "예약자", vNote: "요청사항", vShow: "업체에 도착하면 이 화면을 보여 주세요.",
  st_requested: "업체에 확인 중이에요", st_confirmed: "예약이 확정됐어요", st_rejected: "이 시간은 예약이 어려워요. 다른 시간을 안내해 드릴게요",
  st_visited: "방문 완료", st_settled: "방문 완료", st_cancelled: "취소된 예약이에요", st_noshow: "방문하지 않은 예약이에요",
  vVisited: "✅ 다녀왔어요", vVisitedDone: "방문 확인 감사합니다!", vCancel: "예약 취소하기", vCancelAsk: "정말 예약을 취소할까요?", vYes: "네, 취소할게요", vNo: "아니요",
  vReview: "✍️ 후기 남기기", vReviewed: "후기를 보내 주셔서 감사해요. 확인 후 게시할게요.",
  vSave: "이 화면 주소를 저장해 두면 언제든 다시 볼 수 있어요.", vCopyLink: "링크 복사", vLinkCopied: "링크를 복사했어요",
  vNotFound: "예약을 찾을 수 없어요. 예약번호와 연락처로 다시 찾아 주세요.", vFind: "예약 조회", vFindDesc: "예약번호와 예약할 때 적은 연락처를 넣어 주세요.",
  vFindCode: "예약번호 (예: UD-1106-1234)", vFindContact: "연락처", vFindBtn: "찾기", vAsk: "카카오톡 문의", vMap: "지도 보기", vHome: "엉클데이 홈"
});
Object.assign(UI.en, {
  bkSending: "Sending…", bkDoneTitle: "Your booking request is in",
  bkDoneDesc: "We will check availability with the shop and get back to you. You can follow the progress on your booking voucher.",
  bkVoucher: "View booking voucher", bkKakao: "Send booking no. via KakaoTalk", bkKakaoCopied: "Booking details copied. Paste them into the KakaoTalk chat.",
  bkFail: "Online booking is temporarily unavailable. Please copy the text below and send it via KakaoTalk.",
  vTitle: "Booking voucher", vCode: "Booking no.", vStatus: "Status", vShop: "Shop", vDate: "Date & time", vMenu: "Service", vPeople: "Guests",
  vPeopleN: "{n}", vPrice: "Estimated price", vPriceNote: "You pay the shop directly. There is no extra fee to Uncle Day.",
  vName: "Name", vNote: "Requests", vShow: "Show this screen when you arrive at the shop.",
  st_requested: "Checking with the shop", st_confirmed: "Your booking is confirmed", st_rejected: "This time is not available. We will suggest another time",
  st_visited: "Visited", st_settled: "Visited", st_cancelled: "This booking was cancelled", st_noshow: "Marked as not visited",
  vVisited: "✅ I visited", vVisitedDone: "Thanks for confirming your visit!", vCancel: "Cancel booking", vCancelAsk: "Cancel this booking?", vYes: "Yes, cancel", vNo: "No",
  vReview: "✍️ Write a review", vReviewed: "Thanks for your review. It will appear after we check it.",
  vSave: "Save this page's address to come back any time.", vCopyLink: "Copy link", vLinkCopied: "Link copied",
  vNotFound: "Booking not found. Please search with your booking number and contact.", vFind: "Find my booking", vFindDesc: "Enter your booking number and the contact you used.",
  vFindCode: "Booking no. (e.g. UD-1106-1234)", vFindContact: "Contact", vFindBtn: "Find", vAsk: "Ask on KakaoTalk", vMap: "Map", vHome: "Uncle Day home"
});
Object.assign(UI.vi, {
  bkSending: "Đang gửi…", bkDoneTitle: "Đã nhận yêu cầu đặt lịch",
  bkDoneDesc: "Chúng tôi sẽ kiểm tra lịch với cơ sở và liên hệ lại. Bạn có thể theo dõi trên phiếu đặt lịch.",
  bkVoucher: "Xem phiếu đặt lịch", bkKakao: "Gửi mã đặt lịch qua KakaoTalk", bkKakaoCopied: "Đã sao chép nội dung. Hãy dán vào khung chat KakaoTalk.",
  bkFail: "Đặt lịch trực tuyến tạm thời không khả dụng. Vui lòng sao chép nội dung bên dưới và gửi qua KakaoTalk.",
  vTitle: "Phiếu đặt lịch", vCode: "Mã đặt lịch", vStatus: "Trạng thái", vShop: "Cơ sở", vDate: "Ngày giờ", vMenu: "Dịch vụ", vPeople: "Số người",
  vPeopleN: "{n} người", vPrice: "Giá dự kiến", vPriceNote: "Bạn thanh toán trực tiếp tại cơ sở. Không mất thêm phí cho Uncle Day.",
  vName: "Người đặt", vNote: "Yêu cầu", vShow: "Hãy đưa màn hình này cho cơ sở khi bạn đến.",
  st_requested: "Đang kiểm tra với cơ sở", st_confirmed: "Đã xác nhận lịch hẹn", st_rejected: "Khung giờ này không khả dụng. Chúng tôi sẽ đề xuất giờ khác",
  st_visited: "Đã ghé", st_settled: "Đã ghé", st_cancelled: "Lịch hẹn đã hủy", st_noshow: "Không đến",
  vVisited: "✅ Tôi đã ghé", vVisitedDone: "Cảm ơn bạn đã xác nhận!", vCancel: "Hủy lịch hẹn", vCancelAsk: "Bạn muốn hủy lịch hẹn này?", vYes: "Hủy", vNo: "Không",
  vReview: "✍️ Viết đánh giá", vReviewed: "Cảm ơn bạn! Đánh giá sẽ hiển thị sau khi kiểm tra.",
  vSave: "Lưu địa chỉ trang này để xem lại bất cứ lúc nào.", vCopyLink: "Sao chép liên kết", vLinkCopied: "Đã sao chép liên kết",
  vNotFound: "Không tìm thấy lịch hẹn. Hãy tìm bằng mã đặt lịch và thông tin liên hệ.", vFind: "Tra cứu lịch hẹn", vFindDesc: "Nhập mã đặt lịch và thông tin liên hệ bạn đã dùng.",
  vFindCode: "Mã đặt lịch (vd: UD-1106-1234)", vFindContact: "Liên hệ", vFindBtn: "Tìm", vAsk: "Hỏi qua KakaoTalk", vMap: "Bản đồ", vHome: "Trang chủ Uncle Day"
});

/* 업체 페이지에서 상담하기를 누르면 복사되는 문의 문구 */
Object.assign(UI.ko, { askCopied: "문의 문구가 복사됐어요. 카톡 채팅창에 붙여넣기 해 주세요 🙂", askCopyHint: "누르면 이 업체 문의 문구가 자동으로 복사돼요",
  askMsg: "[엉클데이 문의] {shop}\n({city} · {cat})\n\n날짜·시간: \n인원: \n원하는 메뉴: " });
Object.assign(UI.en, { askCopied: "Inquiry text copied. Please paste it into the KakaoTalk chat 🙂", askCopyHint: "Tapping copies an inquiry about this shop",
  askMsg: "[Uncle Day inquiry] {shop}\n({city} · {cat})\n\nDate & time: \nGuests: \nService: " });
Object.assign(UI.vi, { askCopied: "Đã sao chép nội dung hỏi. Hãy dán vào khung chat KakaoTalk 🙂", askCopyHint: "Bấm để tự động sao chép nội dung hỏi về cơ sở này",
  askMsg: "[Hỏi qua Uncle Day] {shop}\n({city} · {cat})\n\nNgày giờ: \nSố người: \nDịch vụ: " });

Object.assign(UI.ko, { askTitle: "카카오톡으로 문의하기", askStep: "아래 문의 문구를 복사했어요. 카톡이 열리면 채팅창에 <b>붙여넣기</b>만 하세요. (날짜·인원을 채워 주시면 더 빨라요)",
  askCopyBtn: "다시 복사", askOpen: "카카오톡 열기 →", askCopiedShort: "복사됐어요. 카톡 채팅창에 붙여넣기 해 주세요.", askCopyFail: "자동 복사가 안 됐어요. 위 글을 길게 눌러 복사해 주세요." });
Object.assign(UI.en, { askTitle: "Ask on KakaoTalk", askStep: "We copied the inquiry below. When KakaoTalk opens, just <b>paste</b> it into the chat. (Adding date and guests helps us reply faster)",
  askCopyBtn: "Copy again", askOpen: "Open KakaoTalk →", askCopiedShort: "Copied. Paste it into the KakaoTalk chat.", askCopyFail: "Couldn't copy automatically. Press and hold the text above to copy it." });
Object.assign(UI.vi, { askTitle: "Hỏi qua KakaoTalk", askStep: "Chúng tôi đã sao chép nội dung bên dưới. Khi KakaoTalk mở, chỉ cần <b>dán</b> vào khung chat. (Điền ngày và số người để được trả lời nhanh hơn)",
  askCopyBtn: "Sao chép lại", askOpen: "Mở KakaoTalk →", askCopiedShort: "Đã sao chép. Hãy dán vào khung chat KakaoTalk.", askCopyFail: "Không tự sao chép được. Hãy nhấn giữ đoạn chữ phía trên để sao chép." });

/* 구글 지도 정보 */
Object.assign(UI.ko, { gTitle: "구글 지도 정보", gNote: "Google 제공", gHours: "영업시간 보기 (구글)", gMore: "구글 지도에서 사진·후기 더 보기", gRev: "⭐ 구글 지도에서 평점·후기 보기" });
Object.assign(UI.en, { gTitle: "On Google Maps", gNote: "Provided by Google", gHours: "Opening hours (Google)", gMore: "More photos & reviews on Google Maps", gRev: "⭐ See rating & reviews on Google Maps" });
Object.assign(UI.vi, { gTitle: "Thông tin Google Maps", gNote: "Do Google cung cấp", gHours: "Giờ mở cửa (Google)", gMore: "Xem thêm ảnh & đánh giá trên Google Maps", gRev: "⭐ Xem điểm & đánh giá trên Google Maps" });
Object.assign(UI.ko, { gToday: "오늘", gHoursNote: "구글 지도 기준 · 아래에서 요일별 시간 보기" });
Object.assign(UI.en, { gToday: "Today", gHoursNote: "From Google Maps · see all days below" });
Object.assign(UI.vi, { gToday: "Hôm nay", gHoursNote: "Theo Google Maps · xem các ngày bên dưới" });
Object.assign(UI.ko, { gAddrNote: "구글 지도 기준" }); Object.assign(UI.en, { gAddrNote: "From Google Maps" }); Object.assign(UI.vi, { gAddrNote: "Theo Google Maps" });
Object.assign(UI.ko, { phNote: "매장 사진 준비 중 · 카테고리 대표 이미지" }); Object.assign(UI.en, { phNote: "Shop photos coming soon · Category image" }); Object.assign(UI.vi, { phNote: "Ảnh cửa hàng sắp có · Ảnh minh họa danh mục" });
Object.assign(UI.ko, { shareBtn: "공유하기", shareCopied: "링크를 복사했어요. 카톡에 붙여넣어 보내세요" }); Object.assign(UI.en, { shareBtn: "Share", shareCopied: "Link copied" }); Object.assign(UI.vi, { shareBtn: "Chia sẻ", shareCopied: "Đã sao chép liên kết" });
Object.assign(UI.ko, { rideBtn: "그랩으로 가기", rideTitle: "그랩으로 이 업체 가기", rideTo: "목적지", rideStep: "‘그랩 열기’를 누르면 목적지가 채워진 채로 그랩이 열려요. 출발지·요금을 확인하고 그랩에서 호출하세요. 목적지가 비어 있으면 주소가 복사돼 있으니 붙여넣으세요.", ridePc: "휴대폰에서 이 페이지를 열면 그랩 앱이 목적지가 채워진 채로 열려요. PC에서는 주소를 복사해 쓰세요.", rideCopy: "주소 복사", rideGrab: "그랩 열기", rideCopied: "주소를 복사했어요", rideEtc: "Xanh SM·be 같은 다른 앱은 주소를 복사해서 목적지에 붙여넣으세요. 요금은 각 앱에서 바로 결제해요." });
Object.assign(UI.en, { rideBtn: "Ride with Grab", rideTitle: "Get there with Grab", rideTo: "Destination", rideStep: "Tap ‘Open Grab’ to open Grab with this destination filled in. Check pickup and fare, then book in Grab. If the destination is empty, the address is already copied — just paste it.", ridePc: "Open this page on your phone to launch Grab with the destination filled in. On a computer, copy the address.", rideCopy: "Copy address", rideGrab: "Open Grab", rideCopied: "Address copied", rideEtc: "For other apps like Xanh SM or be, copy the address and paste it as the destination. You pay in each app." });
Object.assign(UI.vi, { rideBtn: "Đi bằng Grab", rideTitle: "Đến cửa hàng bằng Grab", rideTo: "Điểm đến", rideStep: "Nhấn ‘Mở Grab’ để mở Grab với điểm đến đã điền sẵn. Kiểm tra điểm đón và giá rồi đặt xe trong Grab. Nếu điểm đến trống, địa chỉ đã được sao chép — chỉ cần dán.", ridePc: "Mở trang này trên điện thoại để mở Grab với điểm đến điền sẵn. Trên máy tính, hãy sao chép địa chỉ.", rideCopy: "Sao chép địa chỉ", rideGrab: "Mở Grab", rideCopied: "Đã sao chép địa chỉ", rideEtc: "Với ứng dụng khác như Xanh SM hoặc be, hãy sao chép địa chỉ và dán vào điểm đến. Thanh toán trong từng ứng dụng." });
Object.assign(UI.ko, { fCoupon: "쿠폰 코드 (있으면)", fMarketing: "(선택) 엉클데이 쿠폰·이벤트 소식을 카카오톡·문자로 받을게요. 언제든 '그만'이라고 하면 멈춰요." });
Object.assign(UI.en, { fCoupon: "Coupon code (optional)", fMarketing: "(Optional) Send me Uncle Day coupons and offers by message. Reply 'STOP' anytime." });
Object.assign(UI.vi, { fCoupon: "Mã ưu đãi (nếu có)", fMarketing: "(Không bắt buộc) Gửi cho tôi ưu đãi và sự kiện của Uncle Day qua tin nhắn. Trả lời 'DỪNG' bất cứ lúc nào." });

/* 네이버 예약식 날짜·시간 고르기 + 시간 변경 안내 */
Object.assign(UI.ko, { pickDT: "날짜와 시간을 선택해 주세요", pickTime: "시간을 선택해 주세요", pickDateFirst: "먼저 날짜를 골라 주세요", pickDTFirst: "날짜와 시간을 먼저 골라 주세요",
  am: "오전", pm: "오후", closedDay: "휴무", noSlot: "이 메뉴는 예약 가능한 시간이 없어요. 카톡으로 문의해 주세요.",
  bkDoneDesc: "업체에 예약 가능 여부를 바로 확인하고, 신속하게 예약 확정 안내드릴게요. 예약확인증에서 진행 상황을 볼 수 있어요.",
  st_shop_ok: "업체 확인 완료 · 곧 확정 안내드려요", st_reschedule: "업체 사정으로 시간 변경이 필요해요",
  vResTitle: "다른 시간으로 바꿔 주실 수 있을까요?", vResDesc: "요청하신 시간은 업체 사정으로 어려워요. 아래 시간 중 괜찮은 시간을 골라 주시면 업체에 다시 확인해 확정 안내드릴게요.",
  vResPick: "이 시간으로 변경", vResAsk: "이 시간으로 바꿔서 다시 요청할까요?", vResDone: "변경 요청했어요. 업체 확인 후 신속하게 확정 안내드릴게요.", vResNone: "맞는 시간이 없으면 카톡으로 편한 시간을 알려 주세요.", vChanged: "시간 변경 {n}회" });
Object.assign(UI.en, { pickDT: "Select a date and time", pickTime: "Select a time", pickDateFirst: "Pick a date first", pickDTFirst: "Please pick a date and time first",
  am: "Morning", pm: "Afternoon", closedDay: "Closed", noSlot: "No time slots for this service. Please ask us on KakaoTalk.",
  bkDoneDesc: "We are checking availability with the shop right now and will confirm your booking shortly. You can follow the progress on your booking voucher.",
  st_shop_ok: "Shop checked · confirming shortly", st_reschedule: "The shop needs a different time",
  vResTitle: "Could you pick a different time?", vResDesc: "The shop can't take the time you asked for. Pick one of the times below and we'll check with the shop again and confirm.",
  vResPick: "Change to this time", vResAsk: "Request this time instead?", vResDone: "Change requested. We'll confirm with the shop shortly.", vResNone: "If none of these work, tell us a good time on KakaoTalk.", vChanged: "Time changed {n}×" });
Object.assign(UI.vi, { pickDT: "Chọn ngày và giờ", pickTime: "Chọn giờ", pickDateFirst: "Hãy chọn ngày trước", pickDTFirst: "Vui lòng chọn ngày và giờ trước",
  am: "Buổi sáng", pm: "Buổi chiều", closedDay: "Nghỉ", noSlot: "Dịch vụ này chưa có khung giờ. Vui lòng hỏi qua KakaoTalk.",
  bkDoneDesc: "Chúng tôi đang kiểm tra lịch với cơ sở và sẽ sớm xác nhận lịch hẹn. Bạn có thể theo dõi trên phiếu đặt lịch.",
  st_shop_ok: "Cơ sở đã kiểm tra · sắp xác nhận", st_reschedule: "Cơ sở cần đổi giờ khác",
  vResTitle: "Bạn có thể chọn giờ khác không?", vResDesc: "Cơ sở không nhận được giờ bạn chọn. Hãy chọn một giờ bên dưới, chúng tôi sẽ kiểm tra lại và xác nhận.",
  vResPick: "Đổi sang giờ này", vResAsk: "Gửi yêu cầu đổi sang giờ này?", vResDone: "Đã gửi yêu cầu đổi giờ. Chúng tôi sẽ sớm xác nhận.", vResNone: "Nếu không có giờ phù hợp, hãy nhắn giờ bạn muốn qua KakaoTalk.", vChanged: "Đã đổi giờ {n} lần" });

/* 도착 체크인 · 별점 한 번 */
Object.assign(UI.ko, { ciTitle: "매장에 도착하셨나요?", ciDesc: "직원에게 이 화면을 보여 주고 체크인을 눌러 주세요. 엉클데이 예약으로 오신 게 기록돼서, 혹시 문제가 생기면 저희가 바로 도와드릴 수 있어요.", ciBtn: "📍 도착했어요 · 체크인", ciDone: "체크인했어요. 즐거운 시간 보내세요!",
  rateTitle: "오늘 어떠셨어요?", rateHint: "별을 눌러 주세요. 한 번만 눌러도 다음 손님들께 큰 도움이 돼요.", rateThanks: "고마워요! 한 줄만 더 남겨 주시면 후기로 올라가요." });
Object.assign(UI.en, { ciTitle: "Have you arrived at the shop?", ciDesc: "Show this screen to the staff and tap check-in. It records that you came through Uncle Day, so we can help right away if anything goes wrong.", ciBtn: "📍 I'm here · Check in", ciDone: "You're checked in. Enjoy!",
  rateTitle: "How was it today?", rateHint: "Tap a star. Even one tap really helps the next guests.", rateThanks: "Thank you! Add a line and it becomes a review." });
Object.assign(UI.vi, { ciTitle: "Bạn đã đến cơ sở chưa?", ciDesc: "Đưa màn hình này cho nhân viên và bấm check-in. Việc này ghi nhận bạn đặt qua Uncle Day để chúng tôi hỗ trợ ngay nếu có vấn đề.", ciBtn: "📍 Tôi đã đến · Check-in", ciDone: "Đã check-in. Chúc bạn thư giãn!",
  rateTitle: "Hôm nay thế nào?", rateHint: "Hãy bấm sao. Chỉ một lần bấm cũng giúp ích cho khách sau.", rateThanks: "Cảm ơn bạn! Viết thêm một dòng để thành đánh giá." });

/* 예약 완료 2단계: 카톡으로 확정 받기 */
Object.assign(UI.ko, { bkStep1: "예약 요청 완료 (1/2)", kStepTitle: "마지막 단계 · 카톡으로 확정 받기", kStepDesc: "예약 확정·시간 변경 소식을 카카오톡으로 보내 드려요. 버튼을 누르면 예약번호가 복사되고 엉클데이 채팅이 열려요. 붙여넣고 보내기만 하면 끝이에요.",
  kStepBtn: "카톡으로 확정 받기", kStepNote: "카톡을 안 쓰시면 남겨 주신 번호로 문자를 보내 드려요.", kMsgHead: "예약확인", kAllDone: "예약 요청이 끝났어요", kStepDone: "이제 기다리시면 돼요", kStepDoneDesc: "업체 확인 후 카톡으로 확정 소식을 보내 드릴게요.", kStepAgain: "카톡에 아직 못 보냈다면 · 채팅 다시 열기" });
Object.assign(UI.en, { bkStep1: "Booking request sent (1/2)", kStepTitle: "Last step · Get your confirmation on KakaoTalk", kStepDesc: "We send confirmations and time changes on KakaoTalk. Tap the button: your booking number is copied and our chat opens. Just paste and send.",
  kStepBtn: "Get confirmation on KakaoTalk", kStepNote: "No KakaoTalk? We'll text the number you gave us.", kMsgHead: "Booking", kAllDone: "Your booking request is done", kStepDone: "All set — just wait for us", kStepDoneDesc: "Once the shop confirms, we'll send the confirmation on KakaoTalk.", kStepAgain: "Haven't sent it on KakaoTalk yet? · Open chat again" });
Object.assign(UI.vi, { bkStep1: "Đã gửi yêu cầu đặt lịch (1/2)", kStepTitle: "Bước cuối · Nhận xác nhận qua KakaoTalk", kStepDesc: "Chúng tôi gửi xác nhận và thay đổi giờ qua KakaoTalk. Bấm nút: mã đặt lịch được sao chép và khung chat mở ra. Chỉ cần dán và gửi.",
  kStepBtn: "Nhận xác nhận qua KakaoTalk", kStepNote: "Không dùng KakaoTalk? Chúng tôi sẽ nhắn tin SMS đến số bạn để lại.", kMsgHead: "Đặt lịch", kAllDone: "Đã gửi yêu cầu đặt lịch", kStepDone: "Xong rồi, bạn chỉ cần chờ", kStepDoneDesc: "Khi cơ sở xác nhận, chúng tôi sẽ gửi thông báo qua KakaoTalk.", kStepAgain: "Chưa gửi qua KakaoTalk? · Mở lại chat" });

Object.assign(UI.ko, { vChat: "채팅으로 문의" }); Object.assign(UI.en, { vChat: "Chat with Uncle Day" }); Object.assign(UI.vi, { vChat: "Nhắn tin với Uncle Day" });

Object.assign(UI.ko, { chLive: "진행 상황은 채팅으로 바로 알려 드려요", chLiveDesc: "업체 확인, 예약 확정, 시간 변경 안내가 오른쪽 아래 💬 채팅창에 실시간으로 남아요. 궁금한 점도 거기서 바로 물어보세요.", chOpen: "채팅창 열기" });
Object.assign(UI.en, { chLive: "We'll update you in the chat", chLiveDesc: "Shop check, confirmation and any time changes show up live in the 💬 chat at the bottom right. Ask us anything there too.", chOpen: "Open chat" });
Object.assign(UI.vi, { chLive: "Chúng tôi sẽ cập nhật trong khung chat", chLiveDesc: "Việc kiểm tra, xác nhận và thay đổi giờ sẽ hiện ngay trong khung chat 💬 ở góc dưới bên phải. Có câu hỏi cũng nhắn tại đó.", chOpen: "Mở chat" });

Object.assign(UI.ko, { ctaBook: "날짜 골라 예약하기", ctaAsk: "상담", ctaAskFull: "엉클데이에 상담하기" });
Object.assign(UI.en, { ctaBook: "Pick a date & book", ctaAsk: "Ask", ctaAskFull: "Chat with Uncle Day" });
Object.assign(UI.vi, { ctaBook: "Chọn ngày & đặt lịch", ctaAsk: "Hỏi", ctaAskFull: "Chat với Uncle Day" });

/* 담당 테라피스트 · 테라피스트 후기 */
Object.assign(UI.ko, { vTp: "담당 테라피스트", vTpNow: "지금 시술 중", tpRvTitle: "담당 테라피스트에게 한마디 (선택)", tpRvWho: "누가 해 주셨나요? (여러 명 고를 수 있어요)",
  tpRvNote: "칭찬 한마디", tpRvPh: "예: 압이 딱 좋았어요", tpRvSend: "테라피스트 후기 보내기", tpRvDone: "테라피스트에게 후기가 전달됐어요. 고마워요!",
  tpRvBoxTitle: "담당 테라피스트도 칭찬해 주세요", tpRvBoxDesc: "고른 테라피스트에게 후기가 전달돼요. 확인된 후기 한 건마다 엉클데이가 테라피스트에게 작은 보너스를 드려요.",
  tpRvNeed: "테라피스트를 골라 주세요.", tpQrFind: "테라피스트 후기를 쓰려면 먼저 내 예약을 찾아 주세요. 예약을 열면 테라피스트를 고를 수 있어요.", tpRvSent: "후기를 남긴 테라피스트" });
Object.assign(UI.en, { vTp: "Your therapist", vTpNow: "in session now", tpRvTitle: "A word for your therapist (optional)", tpRvWho: "Who took care of you? (you can pick more than one)",
  tpRvNote: "A kind word", tpRvPh: "e.g. The pressure was just right", tpRvSend: "Send to therapist", tpRvDone: "Your review reached the therapist. Thank you!",
  tpRvBoxTitle: "Say thanks to your therapist", tpRvBoxDesc: "Your review goes to the therapist you pick. For each verified review, Uncle Day gives the therapist a small bonus.",
  tpRvNeed: "Please pick a therapist.", tpQrFind: "To review your therapist, first find your booking. You can pick the therapist there.", tpRvSent: "Therapists you reviewed" });
Object.assign(UI.vi, { vTp: "Kỹ thuật viên phụ trách", vTpNow: "đang làm", tpRvTitle: "Gửi lời cho kỹ thuật viên (không bắt buộc)", tpRvWho: "Ai đã phục vụ bạn? (có thể chọn nhiều người)",
  tpRvNote: "Một lời khen", tpRvPh: "VD: Lực tay rất vừa", tpRvSend: "Gửi cho kỹ thuật viên", tpRvDone: "Đánh giá đã đến kỹ thuật viên. Cảm ơn bạn!",
  tpRvBoxTitle: "Hãy khen kỹ thuật viên của bạn", tpRvBoxDesc: "Đánh giá sẽ đến kỹ thuật viên bạn chọn. Mỗi đánh giá được xác nhận, Uncle Day tặng kỹ thuật viên một khoản thưởng nhỏ.",
  tpRvNeed: "Hãy chọn kỹ thuật viên.", tpQrFind: "Để đánh giá kỹ thuật viên, hãy tìm lịch hẹn của bạn trước. Mở lịch hẹn là chọn được kỹ thuật viên.", tpRvSent: "Kỹ thuật viên đã được bạn đánh giá" });

/* 예약 조회 입구 */
Object.assign(UI.ko, { vAlready: "이미 예약하셨나요?", vFindFoot: "로그인 없이 예약번호와 연락처로 내 예약을 볼 수 있어요.", vTooMany: "여러 번 틀려서 잠시 막혔어요. 10분 뒤에 다시 해 주세요." });
Object.assign(UI.en, { vAlready: "Already booked?", vFindFoot: "See your booking without logging in — just your booking number and contact.", vTooMany: "Too many tries. Please try again in 10 minutes." });
Object.assign(UI.vi, { vAlready: "Bạn đã đặt lịch rồi?", vFindFoot: "Xem lịch hẹn không cần đăng nhập — chỉ cần mã đặt lịch và thông tin liên hệ.", vTooMany: "Bạn nhập sai nhiều lần. Hãy thử lại sau 10 phút." });

/* 채팅 · 로그인 · 결제 확인 페이백 · 기타 문구 (예전엔 각 파일에 있던 것을 여기로 모았어요 — 다국어 번역이 한 번에 되게) */
Object.assign(UI.ko, {"pb_title":"💰 결제 금액 알려 주고 {p}% 포인트 받기", "pb_desc":"가게에서 실제로 받은 시술과 결제한 금액을 알려 주세요. 결제 금액의 {p}%를 엉클데이 포인트로 쌓아 드려요 (1P = 1동).", "pb_why":"상담 후 메뉴를 바꾸거나 추가했어도 그대로 적어 주세요. 엉클데이가 가게와 정확히 정산하는 데 쓰여요.", "pb_login":"로그인하고 포인트 받기", "pb_loginHint":"포인트는 계정에 쌓여요. 카카오 · 구글로 10초면 돼요.", "pb_amt":"결제한 금액 (동)", "pb_amtPh":"예: 1,500,000", "pb_items":"받은 시술", "pb_itemsPh":"예: 아쿠아필 + 재생관리 업그레이드", "pb_rc":"영수증 사진 (선택)", "pb_rcHint":"영수증이 있으면 더 빨리 확정돼요", "pb_est":"예상 포인트", "pb_send":"알려 주기", "pb_edit":"고치기", "pb_sending":"보내는 중…", "pb_done":"알려 주셔서 고마워요 🙏", "pb_st_wait":"⏳ 가게가 결제 금액을 적으면 확인해서 바로 쌓아 드려요", "pb_st_review":"🔎 엉클데이가 가게와 금액을 확인하고 있어요", "pb_st_ok":"✅ 포인트가 쌓였어요", "pb_st_no":"확인이 어려워 포인트를 드리지 못했어요", "pb_you":"알려 준 금액", "pb_total":"내 포인트", "pb_waiting":"확인 중 {n}건", "pb_other":"이 예약은 다른 계정으로 이미 알려 주셨어요.", "pb_soon":"포인트 쓰는 방법은 곧 안내해 드릴게요.", "pb_rcSaved":"영수증 있음", "pb_needAmt":"결제 금액을 적어 주세요", "pb_upFail":"영수증을 올리지 못했어요. 금액만 먼저 보낼게요.", "cb_title":"엉클데이 상담", "cb_sub":"보통 몇 분 안에 답해 드려요 (한국 시간 기준)", "cb_hello":"안녕하세요! 엉클데이예요 😊\n예약, 메뉴, 가격, 위치 등 궁금한 걸 편하게 물어보세요.", "cb_ph":"메시지를 입력하세요", "cb_send":"보내기", "cb_name":"이름 (선택)", "cb_contact":"답장 알림 받을 휴대폰·카톡 ID (선택)", "cb_keep":"이 창을 닫아도 대화는 남아요. 다시 💬를 누르면 이어서 볼 수 있어요.", "cb_login":"로그인하면 다른 기기에서도 이어져요", "cb_kakao":"카톡으로 상담", "cb_me":"나", "cb_us":"엉클데이", "cb_err":"보내지 못했어요. 잠시 뒤 다시 해 주세요.", "cb_bk":"예약 {c} 문의", "ac_login":"로그인", "ac_title":"엉클데이 시작하기", "ac_desc":"로그인하면 예약 내역과 상담 대화를 어느 기기에서나 이어서 볼 수 있어요.", "ac_skip":"로그인 없이도 예약할 수 있어요.", "ac_my":"내 예약", "ac_out":"로그아웃", "ac_none":"아직 예약이 없어요.", "ac_hi":"{n}님", "ac_vo":"예약확인증", "ac_fail":"로그인을 시작하지 못했어요. 잠시 뒤 다시 해 주세요.", "ac_terms":"로그인하면 예약·상담 관리를 위해 이름과 이메일(제공하는 경우)을 저장해요.", "ac_close":"닫기", "cb_voucher":"📄 예약확인증 열기", "cb_link":"🔗 열기", "cb_shopQ":"[{shop}] 문의드려요\n", "ac_pts":"💰 내 포인트", "ac_ptsWait":"확인 중", "privacy":"개인정보처리방침", "guideSub":"가격 · 팁 · 고르는 법 · 공항 가기 전 꿀팁", "guide_danang":"다낭 마사지 가이드", "guide_nhatrang":"나트랑 마사지 가이드", "guide_hcm":"호치민 마사지 가이드", "guide_hanoi":"하노이 마사지 가이드", "langPick":"언어"});
Object.assign(UI.en, {"pb_title":"💰 Tell us what you paid — get {p}% back in points", "pb_desc":"Tell us the treatments you actually received and the amount you paid. We'll add {p}% of it as Uncle Day points (1P = 1 VND).", "pb_why":"If you changed or added treatments after the consultation, please include them. It helps us settle accurately with the shop.", "pb_login":"Log in to get points", "pb_loginHint":"Points are saved to your account. Takes 10 seconds with Kakao or Google.", "pb_amt":"Amount paid (VND)", "pb_amtPh":"e.g. 1,500,000", "pb_items":"Treatments received", "pb_itemsPh":"e.g. Aqua peel + recovery upgrade", "pb_rc":"Receipt photo (optional)", "pb_rcHint":"A receipt helps us confirm faster", "pb_est":"Estimated points", "pb_send":"Send", "pb_edit":"Edit", "pb_sending":"Sending…", "pb_done":"Thank you for letting us know 🙏", "pb_st_wait":"⏳ We'll confirm as soon as the shop records the amount", "pb_st_review":"🔎 We're checking the amount with the shop", "pb_st_ok":"✅ Points added", "pb_st_no":"We couldn't confirm this one", "pb_you":"Amount you reported", "pb_total":"My points", "pb_waiting":"{n} being checked", "pb_other":"This booking was already reported from another account.", "pb_soon":"We'll let you know soon how to use your points.", "pb_rcSaved":"Receipt attached", "pb_needAmt":"Please enter the amount you paid", "pb_upFail":"Couldn't upload the receipt. Sending the amount first.", "cb_title":"Uncle Day chat", "cb_sub":"We usually reply within minutes (Korea time)", "cb_hello":"Hi! This is Uncle Day 😊\nAsk us anything about bookings, menus, prices or locations.", "cb_ph":"Type a message", "cb_send":"Send", "cb_name":"Name (optional)", "cb_contact":"Phone / KakaoTalk ID for reply alerts (optional)", "cb_keep":"Your chat stays here even if you close this window. Tap 💬 again to continue.", "cb_login":"Log in to continue on other devices", "cb_kakao":"Chat on KakaoTalk", "cb_me":"Me", "cb_us":"Uncle Day", "cb_err":"Couldn't send. Please try again shortly.", "cb_bk":"About booking {c}", "ac_login":"Log in", "ac_title":"Start with Uncle Day", "ac_desc":"Log in to see your bookings and chats on any device.", "ac_skip":"You can book without logging in.", "ac_my":"My bookings", "ac_out":"Log out", "ac_none":"No bookings yet.", "ac_hi":"{n}", "ac_vo":"Voucher", "ac_fail":"Couldn't start login. Please try again later.", "ac_terms":"We store your name and email (if provided) to manage your bookings and chats.", "ac_close":"Close", "cb_voucher":"📄 Open voucher", "cb_link":"🔗 Open", "cb_shopQ":"Question about {shop}\n", "ac_pts":"💰 My points", "ac_ptsWait":"being checked", "privacy":"Privacy Policy", "guideSub":"prices, tipping, how to choose", "guide_danang":"Da Nang massage guide", "guide_nhatrang":"Nha Trang massage guide", "guide_hcm":"Ho Chi Minh massage guide", "guide_hanoi":"Hanoi massage guide", "langPick":"Language"});
Object.assign(UI.vi, {"pb_title":"💰 Báo số tiền đã trả — nhận lại {p}% điểm", "pb_desc":"Hãy cho chúng tôi biết dịch vụ bạn đã làm và số tiền đã trả. Uncle Day tặng {p}% số tiền đó thành điểm (1P = 1 đồng).", "pb_why":"Nếu bạn đổi hoặc thêm dịch vụ sau khi tư vấn, hãy ghi đầy đủ. Thông tin này giúp Uncle Day đối soát chính xác với cửa hàng.", "pb_login":"Đăng nhập để nhận điểm", "pb_loginHint":"Điểm được lưu vào tài khoản. Chỉ 10 giây với Kakao hoặc Google.", "pb_amt":"Số tiền đã trả (đồng)", "pb_amtPh":"VD: 1.500.000", "pb_items":"Dịch vụ đã làm", "pb_itemsPh":"VD: Aqua peel + nâng cấp phục hồi", "pb_rc":"Ảnh hóa đơn (không bắt buộc)", "pb_rcHint":"Có hóa đơn sẽ được xác nhận nhanh hơn", "pb_est":"Điểm dự kiến", "pb_send":"Gửi", "pb_edit":"Sửa", "pb_sending":"Đang gửi…", "pb_done":"Cảm ơn bạn đã cho biết 🙏", "pb_st_wait":"⏳ Khi cửa hàng nhập số tiền, chúng tôi sẽ xác nhận ngay", "pb_st_review":"🔎 Uncle Day đang kiểm tra số tiền với cửa hàng", "pb_st_ok":"✅ Đã cộng điểm", "pb_st_no":"Chưa thể xác nhận nên không cộng điểm", "pb_you":"Số tiền bạn báo", "pb_total":"Điểm của tôi", "pb_waiting":"{n} đang kiểm tra", "pb_other":"Lịch hẹn này đã được báo từ tài khoản khác.", "pb_soon":"Cách dùng điểm sẽ được thông báo sớm.", "pb_rcSaved":"Đã có hóa đơn", "pb_needAmt":"Hãy nhập số tiền đã trả", "pb_upFail":"Không tải được hóa đơn. Gửi số tiền trước.", "cb_title":"Uncle Day hỗ trợ", "cb_sub":"Thường trả lời trong vài phút (giờ Hàn Quốc)", "cb_hello":"Xin chào! Đây là Uncle Day 😊\nHãy hỏi bất cứ điều gì về đặt lịch, dịch vụ, giá hoặc địa điểm.", "cb_ph":"Nhập tin nhắn", "cb_send":"Gửi", "cb_name":"Tên (không bắt buộc)", "cb_contact":"SĐT / Zalo / KakaoTalk để nhận thông báo (không bắt buộc)", "cb_keep":"Cuộc trò chuyện vẫn được lưu khi bạn đóng cửa sổ. Bấm 💬 để tiếp tục.", "cb_login":"Đăng nhập để tiếp tục trên thiết bị khác", "cb_kakao":"Chat KakaoTalk", "cb_me":"Tôi", "cb_us":"Uncle Day", "cb_err":"Không gửi được. Vui lòng thử lại.", "cb_bk":"Hỏi về lịch {c}", "ac_login":"Đăng nhập", "ac_title":"Bắt đầu với Uncle Day", "ac_desc":"Đăng nhập để xem lịch hẹn và trò chuyện trên mọi thiết bị.", "ac_skip":"Bạn vẫn có thể đặt lịch mà không cần đăng nhập.", "ac_my":"Lịch hẹn của tôi", "ac_out":"Đăng xuất", "ac_none":"Chưa có lịch hẹn.", "ac_hi":"{n}", "ac_vo":"Phiếu đặt lịch", "ac_fail":"Không thể đăng nhập. Vui lòng thử lại sau.", "ac_terms":"Chúng tôi lưu tên và email (nếu có) để quản lý lịch hẹn và trò chuyện.", "ac_close":"Đóng", "cb_voucher":"📄 Mở phiếu đặt lịch", "cb_link":"🔗 Mở", "cb_shopQ":"Hỏi về {shop}\n", "ac_pts":"💰 Điểm của tôi", "ac_ptsWait":"đang kiểm tra", "privacy":"Chính sách quyền riêng tư", "guideSub":"giá, tiền tip, cách chọn (tiếng Anh)", "guide_danang":"Cẩm nang massage Đà Nẵng", "guide_nhatrang":"Cẩm nang massage Nha Trang", "guide_hcm":"Cẩm nang massage TP.HCM", "guide_hanoi":"Cẩm nang massage Hà Nội", "langPick":"Ngôn ngữ"});

/* 직접 번역하지 않은 언어(일본어 · 중국어 · 러시아어 등)는 빈 칸으로 두고,
   관리자 → 포털 → 🌐 다국어 번역에서 AI로 번역한 문구를 i18n-live.js 가 채워요 (안 채워진 문구는 영어로 보여요) */
if (typeof LANGS !== "undefined") LANGS.forEach(l => { if (!UI[l.id]) UI[l.id] = {}; });
Object.assign(UI.ko, { ac_p_kakao: "카카오로 시작하기", ac_p_naver: "네이버로 시작하기", ac_p_google: "구글로 시작하기", ac_p_facebook: "페이스북으로 시작하기" });
Object.assign(UI.en, { ac_p_kakao: "Continue with Kakao", ac_p_naver: "Continue with Naver", ac_p_google: "Continue with Google", ac_p_facebook: "Continue with Facebook" });
Object.assign(UI.vi, { ac_p_kakao: "Tiếp tục với Kakao", ac_p_naver: "Tiếp tục với Naver", ac_p_google: "Tiếp tục với Google", ac_p_facebook: "Tiếp tục với Facebook" });

// 11/20: 지금 영업 중 · 포인트 적립 표시 · 호텔 출장 · 확정 속도 · 홈 화면 추가 · 채팅 답장 속도
Object.assign(UI.ko, {"op_now": "🟢 영업 중", "op_until": "{t}까지", "op_soon": "🟠 곧 마감 · {t}", "op_before": "🕘 {t} 오픈", "op_off": "오늘 휴무", "op_closed": "영업 종료", "op_filter": "🟢 지금 영업 중", "op_none": "지금 영업 중인 곳이 없어요. '지금 영업 중'을 끄면 모두 보여요.", "pts_badge": "💸 포인트 적립", "pts_badgeN": "💸 {p}% 포인트 적립", "pts_hint": "엉클데이로 예약하고 방문 후 결제 금액을 알려 주면 엉클데이 포인트가 쌓여요", "oc_badge": "🏨 호텔 출장 가능", "oc_filter": "🏨 호텔 출장", "sp_min": "⚡ 보통 {n}분 안에 예약 확정", "sp_hr": "⚡ 보통 {n}시간 안에 예약 확정", "pwa_btn": "📲 홈 화면에 추가", "pwa_ios": "Safari 아래쪽 공유 버튼(⬆️)을 누르고 '홈 화면에 추가'를 골라 주세요.", "pwa_desc": "앱처럼 바로 열 수 있어요", "pb_titleN": "💰 결제 금액 알려 주고 포인트 받기", "pb_descN": "가게에서 실제로 받은 시술과 결제한 금액을 알려 주세요. 확인되면 엉클데이 포인트를 쌓아 드려요 (1P = 1동).", "cb_sub": "확인하는 대로 바로 답해 드려요", "cb_subMin": "보통 {n}분 안에 답해 드려요 (최근 30일)", "cb_subHr": "보통 {n}시간 안에 답해 드려요 (최근 30일)"});
Object.assign(UI.en, {"op_now": "🟢 Open now", "op_until": "until {t}", "op_soon": "🟠 Closing soon · {t}", "op_before": "🕘 Opens {t}", "op_off": "Closed today", "op_closed": "Closed now", "op_filter": "🟢 Open now", "op_none": "No shops are open right now. Turn off 'Open now' to see all.", "pts_badge": "💸 Earn points", "pts_badgeN": "💸 Earn {p}% points", "pts_hint": "Book with Uncle Day and tell us what you paid after your visit to earn Uncle Day points", "oc_badge": "🏨 Hotel visits available", "oc_filter": "🏨 Hotel visits", "sp_min": "⚡ Usually confirmed within {n} min", "sp_hr": "⚡ Usually confirmed within {n} h", "pwa_btn": "📲 Add to Home Screen", "pwa_ios": "In Safari, tap the Share button (⬆️) and choose 'Add to Home Screen'.", "pwa_desc": "Open it like an app", "pb_titleN": "💰 Tell us what you paid — earn points", "pb_descN": "Tell us the treatments you actually received and the amount you paid. Once confirmed, we'll add Uncle Day points (1P = 1 VND).", "cb_sub": "We reply as soon as we see your message", "cb_subMin": "Usually replies within {n} min (last 30 days)", "cb_subHr": "Usually replies within {n} h (last 30 days)"});
Object.assign(UI.vi, {"op_now": "🟢 Đang mở cửa", "op_until": "đến {t}", "op_soon": "🟠 Sắp đóng cửa · {t}", "op_before": "🕘 Mở cửa lúc {t}", "op_off": "Hôm nay nghỉ", "op_closed": "Đã đóng cửa", "op_filter": "🟢 Đang mở cửa", "op_none": "Hiện không có cơ sở nào đang mở. Tắt 'Đang mở cửa' để xem tất cả.", "pts_badge": "💸 Tích điểm", "pts_badgeN": "💸 Tích {p}% điểm", "pts_hint": "Đặt lịch qua Uncle Day và báo số tiền đã trả sau khi đến để tích điểm Uncle Day", "oc_badge": "🏨 Phục vụ tại khách sạn", "oc_filter": "🏨 Tại khách sạn", "sp_min": "⚡ Thường xác nhận trong {n} phút", "sp_hr": "⚡ Thường xác nhận trong {n} giờ", "pwa_btn": "📲 Thêm vào màn hình chính", "pwa_ios": "Trong Safari, bấm nút Chia sẻ (⬆️) rồi chọn 'Thêm vào MH chính'.", "pwa_desc": "Mở nhanh như một ứng dụng", "pb_titleN": "💰 Báo số tiền đã trả — nhận điểm", "pb_descN": "Hãy cho chúng tôi biết dịch vụ bạn đã làm và số tiền đã trả. Khi xác nhận xong, Uncle Day sẽ cộng điểm cho bạn (1P = 1 đồng).", "cb_sub": "Chúng tôi sẽ trả lời ngay khi nhận được tin nhắn", "cb_subMin": "Thường trả lời trong {n} phút (30 ngày qua)", "cb_subHr": "Thường trả lời trong {n} giờ (30 ngày qua)"});

// 📒 시술 기록 (universe42)
Object.assign(UI.ko, {"hi_sub": "엉클데이로 받은 시술이 예약과 따로 여기에 모여요. 가게가 남긴 메모도 같이 봐요.", "hi_times": "번 방문", "hi_shops": "곳의 가게", "hi_last": "최근 방문", "hi_note": "가게 메모", "hi_again": "다시 예약하기", "hi_voucher": "예약확인증", "hi_none": "이 기기에서 찾은 예약이 없어요. 예약번호로 예약을 찾거나 로그인하면 내 시술 기록이 보여요.", "hi_login": "로그인", "hi_open": "내 시술 기록 보기", "hi_openD": "지금까지 받은 시술 · 가게 메모 · 사장님께 보여 주기", "vh_show": "사장님께 보여 주기", "vh_showD": "가게에서 지난 시술을 물어보면 이 버튼을 눌러 보여 주세요. 베트남어 화면으로 크게 나와요. 가게에는 자기 가게 기록만 보이고, 다른 가게 기록은 내가 보여 줄 때만 볼 수 있어요.", "vh_title": "📒 내 시술 기록", "vh_empty": "방문을 마치면 가게가 남긴 시술 기록(받은 시술 · 다음 추천)이 여기에 쌓여요."});
Object.assign(UI.en, {"hi_sub": "Your Uncle Day treatments, kept separately from bookings — with the shop's notes.", "hi_times": "visits", "hi_shops": "shops", "hi_last": "Last visit", "hi_note": "Shop's note", "hi_again": "Book again", "hi_voucher": "Booking page", "hi_none": "No bookings found on this device. Find your booking by number or log in to see your history.", "hi_login": "Log in", "hi_open": "See my treatment history", "hi_openD": "Past treatments · shop notes · show the shop owner", "vh_show": "Show the shop owner", "vh_showD": "If the shop asks about your past treatments, tap this to show them in Vietnamese. Shops only see their own records — others only when you show this screen.", "vh_title": "📒 My treatment history", "vh_empty": "After your visit, the shop's notes (what was done · next suggestion) will appear here."});
Object.assign(UI.vi, {"hi_sub": "Các dịch vụ bạn đã dùng qua Uncle Day, tách riêng với lịch hẹn — kèm ghi chú của cửa hàng.", "hi_times": "lần", "hi_shops": "cửa hàng", "hi_last": "Lần gần nhất", "hi_note": "Ghi chú cửa hàng", "hi_again": "Đặt lại", "hi_voucher": "Phiếu đặt lịch", "hi_none": "Không tìm thấy lịch hẹn trên thiết bị này. Tìm bằng mã đặt lịch hoặc đăng nhập để xem lịch sử.", "hi_login": "Đăng nhập", "hi_open": "Xem lịch sử dịch vụ", "hi_openD": "Dịch vụ đã dùng · ghi chú cửa hàng · cho chủ cửa hàng xem", "vh_show": "Cho chủ cửa hàng xem", "vh_showD": "Khi cửa hàng hỏi về dịch vụ bạn đã làm, bấm nút này để cho xem bằng tiếng Việt. Mỗi cửa hàng chỉ thấy lịch sử tại cửa hàng mình — nơi khác chỉ khi bạn cho xem.", "vh_title": "📒 Lịch sử dịch vụ của tôi", "vh_empty": "Sau khi bạn đến, ghi chú của cửa hàng (dịch vụ đã làm · gợi ý lần sau) sẽ hiện ở đây."});
// 📎 채팅 사진 · 파일 (universe40)
Object.assign(UI.ko, {"cb_unsend": "보내기 취소", "cb_unsendQ": "이 메시지를 지울까요? 엉클데이 화면에서도 지워져요.", "cb_unsendLate": "보낸 지 5분이 지나서 지울 수 없어요.", "cb_deleted": "삭제된 메시지예요", "cb_cancel": "취소", "cb_max": "한 번에 10개까지 보낼 수 있어요. 앞의 10개만 보낼게요.", "cb_attach": "사진 · 파일 보내기", "cb_upl": "보내는 중…", "cb_big": "파일이 너무 커요 (10MB까지)", "cb_type": "사진이나 PDF만 보낼 수 있어요", "cb_open": "열기"});
Object.assign(UI.en, {"cb_unsend": "Unsend", "cb_unsendQ": "Delete this message? It will also disappear for Uncle Day.", "cb_unsendLate": "You can only unsend within 5 minutes.", "cb_deleted": "This message was deleted", "cb_cancel": "Cancel", "cb_max": "You can send up to 10 at once. Sending the first 10.", "cb_attach": "Send a photo or file", "cb_upl": "Sending…", "cb_big": "The file is too large (max 10MB)", "cb_type": "You can send photos or PDF files", "cb_open": "Open"});
Object.assign(UI.vi, {"cb_unsend": "Thu hồi", "cb_unsendQ": "Thu hồi tin nhắn này? Tin nhắn cũng sẽ bị xóa ở phía Uncle Day.", "cb_unsendLate": "Chỉ thu hồi được trong 5 phút.", "cb_deleted": "Tin nhắn đã bị thu hồi", "cb_cancel": "Hủy", "cb_max": "Gửi tối đa 10 tệp mỗi lần. Sẽ gửi 10 tệp đầu tiên.", "cb_attach": "Gửi ảnh · tệp", "cb_upl": "Đang gửi…", "cb_big": "Tệp quá lớn (tối đa 10MB)", "cb_type": "Chỉ gửi được ảnh hoặc PDF", "cb_open": "Mở"});
// 🎁 할인 이벤트 (universe39)
Object.assign(UI.ko, {"pm_title": "🎁 할인 이벤트", "pm_pct": "{v}% 할인", "pm_amt": "{v} 할인", "pm_all": "전 메뉴", "pm_some": "일부 메뉴", "pm_until": "{d}까지", "pm_from": "{d}부터", "pm_note": "할인은 가게에서 결제할 때 적용돼요. 이벤트 내용은 가게 사정으로 바뀔 수 있어요.", "pm_applied": "적용 이벤트", "pm_est": "할인 적용 예상 금액"});
Object.assign(UI.en, {"pm_title": "🎁 Deals", "pm_pct": "{v}% off", "pm_amt": "{v} off", "pm_all": "All menus", "pm_some": "Selected menus", "pm_until": "until {d}", "pm_from": "from {d}", "pm_note": "The discount is applied when you pay at the shop. Deals may change at the shop's discretion.", "pm_applied": "Deal applied", "pm_est": "Estimated price with deal"});
Object.assign(UI.vi, {"pm_title": "🎁 Ưu đãi", "pm_pct": "giảm {v}%", "pm_amt": "giảm {v}", "pm_all": "Tất cả dịch vụ", "pm_some": "Một số dịch vụ", "pm_until": "đến {d}", "pm_from": "từ {d}", "pm_note": "Giảm giá khi thanh toán tại cửa hàng. Ưu đãi có thể thay đổi theo cửa hàng.", "pm_applied": "Ưu đãi áp dụng", "pm_est": "Giá dự kiến sau ưu đãi"});
// 11/24: 📋 시술 전 질문 (universe37)
Object.assign(UI.ko, {"sv_title": "방문 전 질문", "sv_req": "가게 요청: 방문 전에 꼭 작성", "sv_desc": "가게가 안전한 시술을 위해 미리 알고 싶어 하는 것들이에요. 간단히 답해 주세요.", "sv_yes": "예", "sv_no": "아니요", "sv_detail": "자세히 적어 주세요 (예: 땅콩, 페니실린)", "sv_ph": "선택 사항", "sv_consent": "작성한 내용(건강 정보 포함)을 안전한 시술을 위해 예약한 가게와 엉클데이에 전달하는 데 동의해요. 방문 30일 뒤 자동으로 지워지고, 언제든 직접 지울 수 있어요.", "sv_send": "제출하기", "sv_done": "작성 완료 — 가게에 전달됐어요", "sv_edit": "고치기", "sv_del": "내 답 지우기", "sv_delSure": "정말 지울까요? 한 번 더 누르면 지워져요", "sv_deleted": "지웠어요", "sv_need": "예/아니요 · 고르기 질문에 모두 답해 주세요", "sv_needConsent": "맨 아래 동의에 체크해 주세요", "sv_saved": "저장했어요. 가게에 전달됐어요 ✅"});
Object.assign(UI.en, {"sv_title": "Pre-visit questions", "sv_req": "The shop asks you to fill this in before your visit", "sv_desc": "The shop would like to know these for a safe treatment. Short answers are fine.", "sv_yes": "Yes", "sv_no": "No", "sv_detail": "Please give details (e.g. peanuts, penicillin)", "sv_ph": "Optional", "sv_consent": "I agree to share these answers (including health information) with the shop I booked and Uncle Day for a safe treatment. They are deleted automatically 30 days after the visit, and I can delete them any time.", "sv_send": "Submit", "sv_done": "Done — sent to the shop", "sv_edit": "Edit", "sv_del": "Delete my answers", "sv_delSure": "Delete for sure? Tap again to delete", "sv_deleted": "Deleted", "sv_need": "Please answer every Yes/No and choice question", "sv_needConsent": "Please tick the consent box at the bottom", "sv_saved": "Saved and sent to the shop ✅"});
Object.assign(UI.vi, {"sv_title": "Câu hỏi trước khi đến", "sv_req": "Cơ sở yêu cầu: vui lòng trả lời trước khi đến", "sv_desc": "Cơ sở muốn biết trước những điều này để thực hiện an toàn. Chỉ cần trả lời ngắn gọn.", "sv_yes": "Có", "sv_no": "Không", "sv_detail": "Vui lòng ghi rõ (vd: đậu phộng, penicillin)", "sv_ph": "Không bắt buộc", "sv_consent": "Tôi đồng ý chia sẻ câu trả lời (bao gồm thông tin sức khỏe) với cơ sở đã đặt và Uncle Day để thực hiện an toàn. Thông tin tự động xóa sau 30 ngày kể từ ngày đến và tôi có thể tự xóa bất cứ lúc nào.", "sv_send": "Gửi", "sv_done": "Đã trả lời — đã gửi cho cơ sở", "sv_edit": "Sửa", "sv_del": "Xóa câu trả lời", "sv_delSure": "Chắc chắn xóa? Bấm lần nữa để xóa", "sv_deleted": "Đã xóa", "sv_need": "Vui lòng trả lời tất cả câu hỏi Có/Không và câu hỏi chọn", "sv_needConsent": "Vui lòng đánh dấu ô đồng ý ở cuối", "sv_saved": "Đã lưu và gửi cho cơ sở ✅"});

/* 💛 카카오톡 상담 버튼 (머리글 · 사이트 채팅과 따로) */
Object.assign(UI.ko, { kkTalk: "카톡 상담", kkTalkFull: "카카오톡으로 상담하기" });
Object.assign(UI.en, { kkTalk: "KakaoTalk", kkTalkFull: "Chat with us on KakaoTalk" });
Object.assign(UI.vi, { kkTalk: "KakaoTalk", kkTalkFull: "Nhắn tin qua KakaoTalk" });

/* ⭐ 업체 페이지 구글 리뷰 카드 */
Object.assign(UI.ko, { gRvTitle: "리뷰", gRvAll: "구글에서 전체 리뷰 보기", gRvNote: "구글 지도에 올라온 리뷰예요 · 다른 언어 리뷰는 구글이 번역해서 보여 줘요" });
Object.assign(UI.en, { gRvTitle: "Reviews", gRvAll: "See all reviews on Google", gRvNote: "Reviews from Google Maps · translated by Google when written in another language" });
Object.assign(UI.vi, { gRvTitle: "Đánh giá", gRvAll: "Xem tất cả đánh giá trên Google", gRvNote: "Đánh giá từ Google Maps · Google tự dịch nếu viết bằng ngôn ngữ khác" });

/* ✨ 업체 페이지: 좋은 점 · 사진 · 안심 포인트 */
Object.assign(UI.ko, { richHi: "✨ 이 가게의 좋은 점", richGal: "가게 사진", richTrustH: "🛡️ 엉클데이로 예약하면",
  richT1: "가게 가격 그대로", richT1d: "엉클데이에 따로 내는 돈이 없어요", richT2: "내 언어로 채팅 상담", richT2d: "한국어 · 영어 등 13개 언어 · 자동 번역",
  richT3: "직접 확인한 정보", richT3d: "주소 · 영업시간 · 가격을 엉클데이가 확인해요", richT4: "결제는 가게에서", richT4d: "미리 결제할 필요 없이 받은 뒤에 내요" });
Object.assign(UI.en, { richHi: "✨ Why guests like it", richGal: "Photos", richTrustH: "🛡️ Booking with Uncle Day",
  richT1: "Same price as the shop", richT1d: "No extra fee to Uncle Day", richT2: "Chat in your language", richT2d: "13 languages · auto-translated",
  richT3: "Checked by our team", richT3d: "Address, hours and prices verified", richT4: "Pay at the shop", richT4d: "No prepayment — pay after your treatment" });
Object.assign(UI.vi, { richHi: "✨ Điểm nổi bật", richGal: "Hình ảnh", richTrustH: "🛡️ Đặt lịch qua Uncle Day",
  richT1: "Giá như tại tiệm", richT1d: "Không mất thêm phí cho Uncle Day", richT2: "Tư vấn bằng ngôn ngữ của bạn", richT2d: "13 ngôn ngữ · tự động dịch",
  richT3: "Thông tin đã kiểm tra", richT3d: "Địa chỉ, giờ mở cửa, giá đã được xác nhận", richT4: "Thanh toán tại tiệm", richT4d: "Không cần trả trước — trả sau khi dùng dịch vụ" });

/* 🚕 그랩 말고 다른 차 부르기 앱 */
Object.assign(UI.ko, { rideBtn: "그랩 · 택시 부르기", rideTitle: "차 불러서 이 업체 가기", rideOther: "다른 앱으로 부르기 (누르면 주소가 복사돼요)", rideEtc2: "inDrive · Maxim · Xanh SM은 앱이 열리면 목적지 칸에 주소를 붙여넣으세요. 앱이 없으면 설치 화면이 열려요. 요금은 각 앱에서 바로 결제해요." });
Object.assign(UI.en, { rideBtn: "Get a ride (Grab & more)", rideTitle: "Get a ride to this shop", rideOther: "Other ride apps (the address is copied when you tap)", rideEtc2: "For inDrive, Maxim and Xanh SM, paste the address as your destination when the app opens. If you don't have the app, the store page opens. You pay in each app." });
Object.assign(UI.vi, { rideBtn: "Gọi xe (Grab & khác)", rideTitle: "Gọi xe đến cửa hàng", rideOther: "Ứng dụng khác (nhấn để sao chép địa chỉ)", rideEtc2: "Với inDrive, Maxim và Xanh SM, hãy dán địa chỉ vào điểm đến khi ứng dụng mở. Nếu chưa có ứng dụng, trang cài đặt sẽ mở. Thanh toán trong từng ứng dụng." });
// 🚕 업체 화면의 차 부르기 버튼 4개
Object.assign(UI["ko"] || (UI["ko"] = {}), { ridePaste: "주소를 복사했어요. 앱이 열리면 목적지 칸에 붙여넣으세요" });
Object.assign(UI["en"] || (UI["en"] = {}), { ridePaste: "Address copied. Paste it as your destination when the app opens" });
Object.assign(UI["vi"] || (UI["vi"] = {}), { ridePaste: "Đã sao chép địa chỉ. Hãy dán vào ô điểm đến khi ứng dụng mở" });
Object.assign(UI["ja"] || (UI["ja"] = {}), { ridePaste: "住所をコピーしました。アプリが開いたら目的地に貼り付けてください" });
Object.assign(UI["zh"] || (UI["zh"] = {}), { ridePaste: "地址已复制。应用打开后请粘贴到目的地" });
Object.assign(UI["zh-TW"] || (UI["zh-TW"] = {}), { ridePaste: "地址已複製。App 開啟後請貼到目的地" });
Object.assign(UI["ru"] || (UI["ru"] = {}), { ridePaste: "Адрес скопирован. Вставьте его в поле «Куда», когда откроется приложение" });
Object.assign(UI["fr"] || (UI["fr"] = {}), { ridePaste: "Adresse copiée. Collez-la comme destination à l’ouverture de l’appli" });
Object.assign(UI["de"] || (UI["de"] = {}), { ridePaste: "Adresse kopiert. Füge sie als Ziel ein, wenn die App geöffnet ist" });
Object.assign(UI["es"] || (UI["es"] = {}), { ridePaste: "Dirección copiada. Pégala como destino cuando se abra la app" });
Object.assign(UI["hi"] || (UI["hi"] = {}), { ridePaste: "पता कॉपी हो गया। ऐप खुलने पर इसे गंतव्य में पेस्ट करें" });
Object.assign(UI["th"] || (UI["th"] = {}), { ridePaste: "คัดลอกที่อยู่แล้ว วางในช่องปลายทางเมื่อแอปเปิด" });
Object.assign(UI["id"] || (UI["id"] = {}), { ridePaste: "Alamat disalin. Tempel sebagai tujuan saat aplikasi terbuka" });
// 📖 메뉴 자세히 보기
Object.assign(UI["ko"] || (UI["ko"] = {}), { mMore: "자세히 보기" });
Object.assign(UI["en"] || (UI["en"] = {}), { mMore: "More details" });
Object.assign(UI["vi"] || (UI["vi"] = {}), { mMore: "Xem chi tiết" });
Object.assign(UI["ja"] || (UI["ja"] = {}), { mMore: "詳しく見る" });
Object.assign(UI["zh"] || (UI["zh"] = {}), { mMore: "查看详情" });
Object.assign(UI["zh-TW"] || (UI["zh-TW"] = {}), { mMore: "查看詳情" });
Object.assign(UI["ru"] || (UI["ru"] = {}), { mMore: "Подробнее" });
Object.assign(UI["fr"] || (UI["fr"] = {}), { mMore: "Plus de détails" });
Object.assign(UI["de"] || (UI["de"] = {}), { mMore: "Mehr Details" });
Object.assign(UI["es"] || (UI["es"] = {}), { mMore: "Más detalles" });
Object.assign(UI["hi"] || (UI["hi"] = {}), { mMore: "और जानकारी" });
Object.assign(UI["th"] || (UI["th"] = {}), { mMore: "ดูรายละเอียด" });
Object.assign(UI["id"] || (UI["id"] = {}), { mMore: "Lihat detail" });
// 📌 방문 전 참고사항
Object.assign(UI["ko"] || (UI["ko"] = {}), { visitNote: "방문 전 참고사항" });
Object.assign(UI["en"] || (UI["en"] = {}), { visitNote: "Before you visit" });
Object.assign(UI["vi"] || (UI["vi"] = {}), { visitNote: "Lưu ý trước khi đến" });
Object.assign(UI["ja"] || (UI["ja"] = {}), { visitNote: "ご来店前のご案内" });
Object.assign(UI["zh"] || (UI["zh"] = {}), { visitNote: "到店前须知" });
Object.assign(UI["zh-TW"] || (UI["zh-TW"] = {}), { visitNote: "到店前須知" });
Object.assign(UI["ru"] || (UI["ru"] = {}), { visitNote: "Перед визитом" });
Object.assign(UI["fr"] || (UI["fr"] = {}), { visitNote: "Avant votre visite" });
Object.assign(UI["de"] || (UI["de"] = {}), { visitNote: "Vor Ihrem Besuch" });
Object.assign(UI["es"] || (UI["es"] = {}), { visitNote: "Antes de tu visita" });
Object.assign(UI["hi"] || (UI["hi"] = {}), { visitNote: "आने से पहले" });
Object.assign(UI["th"] || (UI["th"] = {}), { visitNote: "ก่อนเข้ารับบริการ" });
Object.assign(UI["id"] || (UI["id"] = {}), { visitNote: "Sebelum berkunjung" });

// 📱 예약 조회: 이 기기에서 한 예약 카드
Object.assign(UI.ko, { vMineH: "📱 이 기기에서 한 예약", vUp: "다가오는 예약", vPast: "지난 예약" });
Object.assign(UI.en, { vMineH: "📱 Bookings on this device", vUp: "Upcoming", vPast: "Past" });
Object.assign(UI.vi, { vMineH: "📱 Lịch đã đặt trên máy này", vUp: "Sắp tới", vPast: "Đã qua" });
Object.assign(UI.ko, { withUs: "엉클데이와 함께하는 곳", withUsSub: "엉클데이에서 바로 예약할 수 있는 곳이에요", withUsCrown: "엉클데이와 계약한 업체" });
Object.assign(UI.en, { withUs: "Shops on Uncle Day", withUsSub: "Places you can book right here on Uncle Day", withUsCrown: "Partner shop with a signed agreement" });
Object.assign(UI.vi, { withUs: "Đối tác của Uncle Day", withUsSub: "Những nơi bạn có thể đặt lịch ngay trên Uncle Day", withUsCrown: "Đối tác đã ký hợp đồng" });
// 상담 안내 · 사진 준비 중 — 13개 언어를 여기에 직접 적어요 (AI 번역을 기다리지 않게)
Object.entries({
  "ko": { askNote2: "가격 · 예약 가능 시간은 상담으로 확인해 드려요.", phSoon: "사진 준비 중" },
  "en": { askNote2: "Chat with us and we’ll check prices and available times for you.", phSoon: "Photos coming soon" },
  "vi": { askNote2: "Hãy nhắn cho chúng tôi để được xác nhận giá và giờ còn trống.", phSoon: "Đang cập nhật ảnh" },
  "ja": { askNote2: "料金と予約可能な時間は、ご相談の際に確認してご案内します。", phSoon: "写真準備中" },
  "zh": { askNote2: "价格和可预约时间，咨询后为您确认。", phSoon: "照片准备中" },
  "zh-TW": { askNote2: "價格和可預約時間，諮詢後為您確認。", phSoon: "照片準備中" },
  "ru": { askNote2: "Напишите нам — мы уточним цены и свободное время.", phSoon: "Фото скоро будет" },
  "fr": { askNote2: "Écrivez-nous : nous vérifions pour vous les tarifs et les créneaux disponibles.", phSoon: "Photos à venir" },
  "de": { askNote2: "Schreiben Sie uns – wir klären Preise und freie Zeiten für Sie.", phSoon: "Fotos folgen" },
  "es": { askNote2: "Escríbenos y te confirmamos precios y horarios disponibles.", phSoon: "Fotos próximamente" },
  "hi": { askNote2: "कीमत और उपलब्ध समय हम बातचीत में पक्का करके बताएँगे।", phSoon: "फ़ोटो जल्द आएँगी" },
  "th": { askNote2: "ทักมาสอบถามได้ เราจะเช็กราคาและเวลาว่างให้ค่ะ", phSoon: "กำลังเตรียมรูป" },
  "id": { askNote2: "Hubungi kami, kami cek harga dan jadwal yang tersedia untuk Anda.", phSoon: "Foto segera hadir" },
}).forEach(([l, v]) => { UI[l] = Object.assign(UI[l] || {}, v); });
// 버튼 글씨가 길어 두 줄을 넘던 언어만 짧게 적어요 · UI_FIXED 는 저장해 둔 AI 번역이 덮지 않아요 (i18n-live.js)
const UI_FIXED = {
  ru: { ctaBook: "Забронировать", ctaAsk: "Чат", vChat: "Написать в чат" },
  fr: { ctaBook: "Réserver", ctaAskFull: "Écrire à Uncle Day", vChat: "Écrire à Uncle Day" },
  de: { ctaBook: "Buchen", vChat: "Im Chat fragen" },
  es: { ctaBook: "Reservar", ctaAskFull: "Chat Uncle Day", vChat: "Chatear con Uncle Day" },
  id: { ctaBook: "Pesan", ctaAskFull: "Chat Uncle Day", vChat: "Chat dengan Uncle Day" },
  ko: { vChat: "채팅으로 문의" },
  en: { vChat: "Chat with Uncle Day" },
  vi: { vChat: "Nhắn tin với Uncle Day" },
  ja: { vChat: "チャットで相談" },
  zh: { vChat: "在线聊天咨询" },
  "zh-TW": { vChat: "線上聊天諮詢" },
  hi: { vChat: "चैट से पूछें" },
  th: { vChat: "แชทสอบถาม" },
};
// 손님 예약 확인 화면 [채팅으로 문의] 버튼: 짧은 문구 13개 언어 (버튼에 text-wrap: balance · 360px 두 줄 이하 확인)
Object.entries(UI_FIXED).forEach(([l, v]) => { if (v.vChat) (UI[l] || (UI[l] = {})).vChat = v.vChat; });
Object.entries(UI_FIXED).forEach(([l, v]) => { UI[l] = Object.assign(UI[l] || {}, v); });
// 맨 아래 소개 · 블로그 줄 — 13개 언어 (소개 · 블로그 글 자체는 아직 한국어)
Object.entries({
  "ko": { footTravel: "베트남 여행자 정보 · ATM 수수료", footAbout: "엉클데이 소개", footBlog: "엉클데이 블로그", footBlogSub: "장소 근처 · 시술별 실제 가격 정리" },
  "en": { footTravel: "Vietnam travel info · ATM fees", footAbout: "About Uncle Day", footBlog: "Uncle Day blog", footBlogSub: "real prices by area and treatment" },
  "vi": { footTravel: "Thông tin du lịch Việt Nam · phí ATM", footAbout: "Giới thiệu Uncle Day", footBlog: "Blog Uncle Day", footBlogSub: "giá thực tế theo khu vực và dịch vụ" },
  "ja": { footAbout: "Uncle Dayについて", footBlog: "Uncle Day ブログ", footBlogSub: "エリア別・施術別の実際の料金まとめ" },
  "zh": { footAbout: "关于 Uncle Day", footBlog: "Uncle Day 博客", footBlogSub: "按地点和项目整理的实际价格" },
  "zh-TW": { footAbout: "關於 Uncle Day", footBlog: "Uncle Day 部落格", footBlogSub: "依地點和項目整理的實際價格" },
  "ru": { footAbout: "Об Uncle Day", footBlog: "Блог Uncle Day", footBlogSub: "реальные цены по районам и процедурам" },
  "fr": { footAbout: "À propos d’Uncle Day", footBlog: "Blog Uncle Day", footBlogSub: "les vrais prix par quartier et par soin" },
  "de": { footAbout: "Über Uncle Day", footBlog: "Uncle-Day-Blog", footBlogSub: "echte Preise nach Ort und Behandlung" },
  "es": { footAbout: "Sobre Uncle Day", footBlog: "Blog de Uncle Day", footBlogSub: "precios reales por zona y tratamiento" },
  "hi": { footAbout: "Uncle Day के बारे में", footBlog: "Uncle Day ब्लॉग", footBlogSub: "इलाके और सेवा के हिसाब से असली कीमतें" },
  "th": { footAbout: "เกี่ยวกับ Uncle Day", footBlog: "บล็อก Uncle Day", footBlogSub: "ราคาจริงแยกตามย่านและบริการ" },
  "id": { footAbout: "Tentang Uncle Day", footBlog: "Blog Uncle Day", footBlogSub: "harga asli menurut area dan perawatan" },
}).forEach(([l, v]) => { UI[l] = Object.assign(UI[l] || {}, v); });

// 업체 페이지 신뢰 상자 : 인증업체가 아닌 곳은 '직접 확인' 대신 '모아 정리' (13개 언어)
Object.entries({
  "ko": { richInfo: "직접 모아 정리한 정보", richInfoD: "주소 · 영업시간 · 가격을 엉클데이가 모아 정리했어요" },
  "en": { richInfo: "Info compiled by our team", richInfoD: "Address, hours and prices gathered by Uncle Day" },
  "vi": { richInfo: "Thông tin được tổng hợp", richInfoD: "Địa chỉ, giờ mở cửa, giá do Uncle Day tổng hợp" },
  "ja": { richInfo: "まとめた店舗情報", richInfoD: "住所・営業時間・料金を Uncle Day がまとめました" },
  "zh": { richInfo: "整理好的信息", richInfoD: "地址、营业时间和价格由 Uncle Day 整理" },
  "zh-TW": { richInfo: "整理好的資訊", richInfoD: "地址、營業時間和價格由 Uncle Day 整理" },
  "ru": { richInfo: "Собранная информация", richInfoD: "Адрес, часы и цены собраны Uncle Day" },
  "fr": { richInfo: "Infos rassemblées", richInfoD: "Adresse, horaires et tarifs réunis par Uncle Day" },
  "de": { richInfo: "Zusammengestellte Infos", richInfoD: "Adresse, Öffnungszeiten und Preise von Uncle Day gesammelt" },
  "es": { richInfo: "Información recopilada", richInfoD: "Dirección, horario y precios reunidos por Uncle Day" },
  "hi": { richInfo: "जुटाई गई जानकारी", richInfoD: "पता, समय और कीमत Uncle Day ने जुटाई है" },
  "th": { richInfo: "ข้อมูลที่รวบรวมไว้", richInfoD: "ที่อยู่ เวลาเปิด และราคา รวบรวมโดย Uncle Day" },
  "id": { richInfo: "Info yang dihimpun", richInfoD: "Alamat, jam buka, dan harga dihimpun Uncle Day" },
}).forEach(([l, v]) => { UI[l] = Object.assign(UI[l] || {}, v); });
// 🗺️ 지도 · 하단 탭 문구 — 13개 언어 (UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요)
Object.entries({
  "ko": {"mapCertFirst": "✦ 인증업체 먼저", "mapOpen": "상세 보기: {n}", "tabArea": "지역찾기", "mapBig": "지도 크게 보기", "mapShow": "지도로 보기", "mapHide": "지도 접기", "backHome": "홈", "mapMe": "내 위치", "mapCat_massage": "마사지", "mapCat_barber": "이발관", "mapCat_nail": "네일", "viewMap": "지도", "viewList": "목록", "mapNoGeo": "위치 정보 없는 업체 {n}곳", "mapFrom": "{p} 중심에서 가까운 순", "mapFromMe": "내 위치에서 가까운 순", "mapApprox": "대략 위치", "mapEmpty": "여기에는 지도에 보여 줄 업체가 아직 없어요", "mapFail": "지도를 불러오지 못했어요. 목록으로 보여 드려요", "locFail": "내 위치를 확인하지 못했어요", "locFar": "지금 계신 곳 가까이에 서비스 도시가 없어요", "mapClose": "닫기"},
  "en": {"mapCertFirst": "✦ Certified first", "mapOpen": "View details: {n}", "tabArea": "By area", "mapBig": "Bigger map", "mapShow": "Show map", "mapHide": "Hide map", "backHome": "Home", "mapMe": "My location", "mapCat_massage": "Massage", "mapCat_barber": "Barber", "mapCat_nail": "Nails", "viewMap": "Map", "viewList": "List", "mapNoGeo": "Shops without location: {n}", "mapFrom": "Nearest to central {p}", "mapFromMe": "Nearest to you", "mapApprox": "Approx. location", "mapEmpty": "No shops to show here yet", "mapFail": "The map could not load. Showing the list", "locFail": "Could not get your location", "locFar": "No service city near you right now", "mapClose": "Close"},
  "vi": {"mapCertFirst": "✦ Ưu tiên chứng nhận", "mapOpen": "Xem chi tiết: {n}", "tabArea": "Theo khu vực", "mapBig": "Xem bản đồ lớn", "mapShow": "Xem bản đồ", "mapHide": "Ẩn bản đồ", "backHome": "Trang chủ", "mapMe": "Vị trí của tôi", "mapCat_massage": "Massage", "mapCat_barber": "Cắt tóc nam", "mapCat_nail": "Nail", "viewMap": "Bản đồ", "viewList": "Danh sách", "mapNoGeo": "{n} nơi chưa có vị trí", "mapFrom": "Gần trung tâm {p}", "mapFromMe": "Gần bạn nhất", "mapApprox": "Vị trí gần đúng", "mapEmpty": "Chưa có nơi nào để hiển thị", "mapFail": "Không tải được bản đồ. Hiển thị danh sách", "locFail": "Không lấy được vị trí của bạn", "locFar": "Gần bạn chưa có thành phố được hỗ trợ", "mapClose": "Đóng"},
  "ja": {"mapCertFirst": "✦ 認証店を先に表示", "mapOpen": "詳しく見る: {n}", "tabArea": "エリア検索", "mapBig": "地図を大きく見る", "mapShow": "地図で見る", "mapHide": "地図を閉じる", "backHome": "ホーム", "mapMe": "現在地", "mapCat_massage": "マッサージ", "mapCat_barber": "理髪店", "mapCat_nail": "ネイル", "viewMap": "地図", "viewList": "一覧", "mapNoGeo": "位置情報のない店舗 {n}件", "mapFrom": "{p}中心部から近い順", "mapFromMe": "現在地から近い順", "mapApprox": "おおよその位置", "mapEmpty": "表示できる店舗はまだありません", "mapFail": "地図を読み込めませんでした。一覧を表示します", "locFail": "現在地を確認できませんでした", "locFar": "現在地の近くに対応都市がありません", "mapClose": "閉じる"},
  "zh": {"mapCertFirst": "✦ 认证店优先", "mapOpen": "查看详情：{n}", "tabArea": "按地区找", "mapBig": "放大地图", "mapShow": "地图查看", "mapHide": "收起地图", "backHome": "首页", "mapMe": "我的位置", "mapCat_massage": "按摩", "mapCat_barber": "理发店", "mapCat_nail": "美甲", "viewMap": "地图", "viewList": "列表", "mapNoGeo": "无位置信息的店铺 {n}家", "mapFrom": "按距{p}中心由近到远", "mapFromMe": "按距您由近到远", "mapApprox": "大致位置", "mapEmpty": "这里暂时没有可显示的店铺", "mapFail": "地图加载失败，已显示列表", "locFail": "无法获取您的位置", "locFar": "您附近暂无服务城市", "mapClose": "关闭"},
  "zh-TW": {"mapCertFirst": "✦ 認證店優先", "mapOpen": "查看詳情：{n}", "tabArea": "依地區找", "mapBig": "放大地圖", "mapShow": "地圖查看", "mapHide": "收合地圖", "backHome": "首頁", "mapMe": "我的位置", "mapCat_massage": "按摩", "mapCat_barber": "理髮店", "mapCat_nail": "美甲", "viewMap": "地圖", "viewList": "列表", "mapNoGeo": "無位置資訊的店家 {n}間", "mapFrom": "依距{p}中心由近到遠", "mapFromMe": "依距您由近到遠", "mapApprox": "大約位置", "mapEmpty": "這裡暫時沒有可顯示的店家", "mapFail": "地圖載入失敗，已顯示列表", "locFail": "無法取得您的位置", "locFar": "您附近暫無服務城市", "mapClose": "關閉"},
  "ru": {"mapCertFirst": "✦ Проверенные выше", "mapOpen": "Подробнее: {n}", "tabArea": "По районам", "mapBig": "Большая карта", "mapShow": "На карте", "mapHide": "Скрыть карту", "backHome": "Главная", "mapMe": "Где я", "mapCat_massage": "Массаж", "mapCat_barber": "Барбершоп", "mapCat_nail": "Ногти", "viewMap": "Карта", "viewList": "Список", "mapNoGeo": "Мест без координат: {n}", "mapFrom": "Ближе к центру: {p}", "mapFromMe": "Ближе к вам", "mapApprox": "Примерное место", "mapEmpty": "Здесь пока нечего показать", "mapFail": "Карта не загрузилась. Показан список", "locFail": "Не удалось определить ваше местоположение", "locFar": "Рядом с вами пока нет наших городов", "mapClose": "Закрыть"},
  "fr": {"mapCertFirst": "✦ Certifiés d’abord", "mapOpen": "Voir la fiche : {n}", "tabArea": "Par quartier", "mapBig": "Agrandir la carte", "mapShow": "Voir la carte", "mapHide": "Masquer la carte", "backHome": "Accueil", "mapMe": "Ma position", "mapCat_massage": "Massage", "mapCat_barber": "Barbier", "mapCat_nail": "Ongles", "viewMap": "Carte", "viewList": "Liste", "mapNoGeo": "Adresses sans position : {n}", "mapFrom": "Près du centre : {p}", "mapFromMe": "Les plus proches de vous", "mapApprox": "Position approximative", "mapEmpty": "Rien à afficher ici pour le moment", "mapFail": "La carte ne se charge pas. Voici la liste", "locFail": "Impossible d’obtenir votre position", "locFar": "Aucune de nos villes près de vous", "mapClose": "Fermer"},
  "de": {"mapCertFirst": "✦ Zertifizierte zuerst", "mapOpen": "Details ansehen: {n}", "tabArea": "Nach Gebiet", "mapBig": "Große Karte", "mapShow": "Karte zeigen", "mapHide": "Karte schließen", "backHome": "Start", "mapMe": "Mein Standort", "mapCat_massage": "Massage", "mapCat_barber": "Barbier", "mapCat_nail": "Nägel", "viewMap": "Karte", "viewList": "Liste", "mapNoGeo": "Ohne Standortangabe: {n}", "mapFrom": "Nahe Zentrum {p}", "mapFromMe": "Nach Nähe zu dir", "mapApprox": "Ungefähre Lage", "mapEmpty": "Hier gibt es noch nichts anzuzeigen", "mapFail": "Karte nicht geladen. Liste wird gezeigt", "locFail": "Standort konnte nicht ermittelt werden", "locFar": "Keine unserer Städte in deiner Nähe", "mapClose": "Schließen"},
  "es": {"mapCertFirst": "✦ Certificados primero", "mapOpen": "Ver detalles: {n}", "tabArea": "Por zona", "mapBig": "Ampliar mapa", "mapShow": "Ver mapa", "mapHide": "Ocultar mapa", "backHome": "Inicio", "mapMe": "Mi ubicación", "mapCat_massage": "Masaje", "mapCat_barber": "Barbería", "mapCat_nail": "Uñas", "viewMap": "Mapa", "viewList": "Lista", "mapNoGeo": "Locales sin ubicación: {n}", "mapFrom": "Cerca del centro: {p}", "mapFromMe": "Más cercanos a ti", "mapApprox": "Ubicación aproximada", "mapEmpty": "Todavía no hay nada que mostrar aquí", "mapFail": "No se pudo cargar el mapa. Se muestra la lista", "locFail": "No se pudo obtener tu ubicación", "locFar": "No hay ciudades disponibles cerca de ti", "mapClose": "Cerrar"},
  "hi": {"mapCertFirst": "✦ प्रमाणित पहले", "mapOpen": "विवरण देखें: {n}", "tabArea": "इलाके से खोजें", "mapBig": "बड़ा नक्शा देखें", "mapShow": "नक्शे पर देखें", "mapHide": "नक्शा छिपाएँ", "backHome": "होम", "mapMe": "मेरी लोकेशन", "mapCat_massage": "मसाज", "mapCat_barber": "नाई", "mapCat_nail": "नेल", "viewMap": "नक्शा", "viewList": "सूची", "mapNoGeo": "बिना लोकेशन वाली दुकानें: {n}", "mapFrom": "{p} के केंद्र से सबसे नज़दीक", "mapFromMe": "आपके सबसे नज़दीक", "mapApprox": "अनुमानित जगह", "mapEmpty": "यहाँ अभी दिखाने को कुछ नहीं है", "mapFail": "नक्शा लोड नहीं हुआ। सूची दिखा रहे हैं", "locFail": "आपकी लोकेशन नहीं मिल सकी", "locFar": "आपके पास अभी कोई सेवा शहर नहीं है", "mapClose": "बंद करें"},
  "th": {"mapCertFirst": "✦ ร้านรับรองก่อน", "mapOpen": "ดูรายละเอียด: {n}", "tabArea": "ค้นตามพื้นที่", "mapBig": "ดูแผนที่ใหญ่", "mapShow": "ดูบนแผนที่", "mapHide": "ซ่อนแผนที่", "backHome": "หน้าแรก", "mapMe": "ตำแหน่งของฉัน", "mapCat_massage": "นวด", "mapCat_barber": "ร้านตัดผมชาย", "mapCat_nail": "ทำเล็บ", "viewMap": "แผนที่", "viewList": "รายการ", "mapNoGeo": "ร้านที่ไม่มีข้อมูลตำแหน่ง {n} ร้าน", "mapFrom": "เรียงจากใกล้ใจกลาง{p}", "mapFromMe": "เรียงจากใกล้คุณ", "mapApprox": "ตำแหน่งโดยประมาณ", "mapEmpty": "ยังไม่มีร้านให้แสดงที่นี่", "mapFail": "โหลดแผนที่ไม่ได้ จึงแสดงเป็นรายการ", "locFail": "หาตำแหน่งของคุณไม่ได้", "locFar": "ยังไม่มีเมืองที่ให้บริการใกล้คุณ", "mapClose": "ปิด"},
  "id": {"mapCertFirst": "✦ Bersertifikat dulu", "mapOpen": "Lihat detail: {n}", "tabArea": "Cari area", "mapBig": "Perbesar peta", "mapShow": "Lihat peta", "mapHide": "Tutup peta", "backHome": "Beranda", "mapMe": "Lokasi saya", "mapCat_massage": "Pijat", "mapCat_barber": "Pangkas rambut", "mapCat_nail": "Kuku", "viewMap": "Peta", "viewList": "Daftar", "mapNoGeo": "Tempat tanpa lokasi: {n}", "mapFrom": "Terdekat dari pusat {p}", "mapFromMe": "Terdekat dari Anda", "mapApprox": "Lokasi perkiraan", "mapEmpty": "Belum ada tempat untuk ditampilkan", "mapFail": "Peta gagal dimuat. Menampilkan daftar", "locFail": "Lokasi Anda tidak dapat diambil", "locFar": "Belum ada kota layanan di dekat Anda", "mapClose": "Tutup"},
}).forEach(([l, v]) => { UI[l] = Object.assign(UI[l] || {}, v); UI_FIXED[l] = Object.assign(UI_FIXED[l] || {}, v); });
// 카드의 가격 줄: 가격이 아직 없는 업체 — 13개 언어 (UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요)
Object.entries({
  "ko": { priceSoon: "가격 준비 중" },
  "en": { priceSoon: "Price coming soon" },
  "vi": { priceSoon: "Đang cập nhật giá" },
  "ja": { priceSoon: "料金は準備中" },
  "zh": { priceSoon: "价格准备中" },
  "zh-TW": { priceSoon: "價格準備中" },
  "ru": { priceSoon: "Цены уточняются" },
  "fr": { priceSoon: "Prix bientôt" },
  "de": { priceSoon: "Preise folgen" },
  "es": { priceSoon: "Precio próximamente" },
  "hi": { priceSoon: "कीमत जल्द आएगी" },
  "th": { priceSoon: "กำลังเตรียมราคา" },
  "id": { priceSoon: "Harga segera hadir" }
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 프랑스어 위 칩: 저장해 둔 번역이 길어 360px 에서 칩 줄이 두 줄이 돼서 짧게 고정해요
(UI.fr || (UI.fr = {})).nearBtn = (UI_FIXED.fr || (UI_FIXED.fr = {})).nearBtn = "📍 Près de moi";

// 첫 화면 배너 4장(banner.js) 문구와 '가까운 순' 자리의 안내 글 — 13개 언어 (UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요)
// ⚠ '1분 예약' · '24/7' 처럼 시간을 약속하는 문구는 넣지 않아요
Object.entries({
  "ko": { "banner.s1.main": "전 세계 어디서든 모국어로 예약", "banner.s1.sub": "현지 언어 걱정 없는 글로벌 컨시어지", "banner.s1.btn": "무료 상담 시작 >", "banner.s2.ask": "내일 2시, 2명 마사지 예약될까요?", "banner.s2.reply": "네! 내 모국어로 바로 예약 확정 😊", "banner.s2.main": "언어 장벽 ZERO! 실시간 상담·예약", "banner.s2.sub": "전 세계 어떤 언어로도 예약 가능", "banner.s2.btn": "1:1 글로벌 상담 >", "banner.s3.bubble": "내 언어로 바로 예약 완료!", "banner.s3.main": "베트남어 몰라도 OK! 글로벌 예약", "banner.s3.btn": "바로 예약하기 >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "전 세계 여행자 1:1 맞춤 예약", "banner.s4.sub": "다국어 실시간 컨시어지 서비스", "banner.s4.stamp": "ALL OK", "nearDenied": "위치가 꺼져 있어요 · 브라우저 설정에서 켜 주세요", "nearAsk": "위 버튼을 누르면 가까운 곳부터 보여 드려요", "nearDeniedHow": "위치가 꺼져 있어요 · 켜는 방법 보기 ›", "howBtn": "위치 켜는 방법 보기", "howTitle": "위치를 켜면 가까운 순으로 보여 드려요", "howChrome": "크롬(안드로이드 · PC): 주소창 왼쪽 아이콘(자물쇠 또는 설정 아이콘) → 권한 → 위치 → 허용", "howSafari": "사파리(아이폰): 설정 앱 → 사파리 → 위치 → 허용 (주소창 aA 메뉴 → 웹사이트 설정에서도 가능)", "howSamsung": "삼성 인터넷: 주소창 옆 메뉴 → 사이트 권한 → 위치 → 허용", "howInApp": "크롬이나 사파리로 열어 주세요", "howGps": "휴대폰 위치 서비스가 켜져 있나요? 꺼져 있으면 휴대폰 설정에서 먼저 켜 주세요", "howStill": "아직 허용되지 않았어요. 설정을 한 번 더 확인해 주세요.", "howReset": "그래도 안 되면 (크롬): ⋮ → 설정 → 사이트 설정 → 모든 사이트 → uncleday → 삭제 및 재설정 → 페이지 새로 고침", "howRecheck": "허용했어요, 다시 확인" },
  "en": { "banner.s1.main": "Book in Your Native Language", "banner.s1.sub": "Global concierge with zero language barriers", "banner.s1.btn": "Free Consultation >", "banner.s2.ask": "Massage for 2 tomorrow?", "banner.s2.reply": "Booked in your language 😊", "banner.s2.main": "Zero Language Barriers!", "banner.s2.sub": "Live booking in any language", "banner.s2.btn": "1:1 Live Chat >", "banner.s3.bubble": "Booked in your language!", "banner.s3.main": "No Vietnamese? No Problem!", "banner.s3.btn": "Book Now >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "1:1 Custom Booking Worldwide", "banner.s4.sub": "Real-time multilingual concierge service", "banner.s4.stamp": "ALL OK", "nearDenied": "Location is off · enable it in settings", "nearAsk": "Tap the button above to see places near you", "nearDeniedHow": "Location is off · How to turn it on ›", "howBtn": "How to turn on location", "howTitle": "Turn on location to see the nearest first", "howChrome": "Chrome (Android · PC): icon left of the address bar (lock or settings icon) → Permissions → Location → Allow", "howSafari": "Safari (iPhone): Settings app → Safari → Location → Allow (or address bar aA menu → Website Settings)", "howSamsung": "Samsung Internet: menu next to the address bar → Site permissions → Location → Allow", "howInApp": "Please open this page in Chrome or Safari", "howGps": "Is your phone's location service on? If not, turn it on in your phone settings first", "howStill": "Not allowed yet. Please check your settings once more.", "howReset": "Still not working? (Chrome): ⋮ → Settings → Site settings → All sites → uncleday → Delete & reset → reload the page", "howRecheck": "I allowed it, check again" },
  "vi": { "banner.s1.main": "Đặt lịch bằng ngôn ngữ của bạn", "banner.s1.sub": "Trợ lý toàn cầu không rào cản ngôn ngữ", "banner.s1.btn": "Tư vấn miễn phí >", "banner.s2.ask": "Đặt massage 2 người mai nhé?", "banner.s2.reply": "Đã đặt bằng ngôn ngữ bạn 😊", "banner.s2.main": "Xóa bỏ rào cản ngôn ngữ!", "banner.s2.sub": "Đặt lịch trực tiếp bằng mọi ngôn ngữ", "banner.s2.btn": "Chat 1:1 ngay >", "banner.s3.bubble": "Đặt bằng ngôn ngữ của bạn!", "banner.s3.main": "Không rành tiếng địa phương? Không sao!", "banner.s3.btn": "Đặt ngay >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "Đặt lịch riêng 1:1 cho du khách toàn cầu", "banner.s4.sub": "Dịch vụ trợ lý đa ngôn ngữ trực tuyến", "banner.s4.stamp": "ALL OK", "nearDenied": "Vị trí đang tắt · bật trong cài đặt", "nearAsk": "Nhấn nút phía trên để xem nơi gần bạn", "nearDeniedHow": "Vị trí đang tắt · Cách bật ›", "howBtn": "Cách bật vị trí", "howTitle": "Bật vị trí để xem nơi gần nhất trước", "howChrome": "Chrome (Android · PC): biểu tượng bên trái thanh địa chỉ (ổ khóa hoặc cài đặt) → Quyền → Vị trí → Cho phép", "howSafari": "Safari (iPhone): Cài đặt → Safari → Vị trí → Cho phép (hoặc menu aA trên thanh địa chỉ → Cài đặt trang web)", "howSamsung": "Samsung Internet: menu cạnh thanh địa chỉ → Quyền của trang → Vị trí → Cho phép", "howInApp": "Hãy mở bằng Chrome hoặc Safari", "howGps": "Dịch vụ vị trí của điện thoại đã bật chưa? Nếu chưa, hãy bật trong Cài đặt điện thoại trước", "howStill": "Chưa được cho phép. Vui lòng kiểm tra lại cài đặt.", "howReset": "Vẫn không được? (Chrome): ⋮ → Cài đặt → Cài đặt trang web → Tất cả trang web → uncleday → Xóa và đặt lại → tải lại trang", "howRecheck": "Tôi đã cho phép, kiểm tra lại" },
  "ja": { "banner.s1.main": "世界中どこからでも母国語で予約", "banner.s1.sub": "現地の言葉が不要なグローバルコンシェルジュ", "banner.s1.btn": "無料相談を始める >", "banner.s2.ask": "明日2時、2名マッサージ可能？", "banner.s2.reply": "はい！母国語で確定 😊", "banner.s2.main": "言語の壁ゼロ！リアルタイム相談・予約", "banner.s2.sub": "どんな言語でも予約できます", "banner.s2.btn": "1:1 グローバル相談 >", "banner.s3.bubble": "自分の言葉ですぐ予約！", "banner.s3.main": "ベトナム語が分からなくてもOK！", "banner.s3.btn": "今すぐ予約 >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "世界中の旅行者へ1:1オーダーメイド予約", "banner.s4.sub": "多言語リアルタイムコンシェルジュ", "banner.s4.stamp": "ALL OK", "nearDenied": "位置情報がオフです · 設定でオンに", "nearAsk": "上のボタンを押すと近い順に表示します", "nearDeniedHow": "位置情報がオフです · オンにする方法 ›", "howBtn": "位置情報をオンにする方法", "howTitle": "位置情報をオンにすると近い順に表示します", "howChrome": "Chrome（Android・PC）：アドレスバー左のアイコン（鍵または設定） → 権限 → 位置情報 → 許可", "howSafari": "Safari（iPhone）：設定アプリ → Safari → 位置情報 → 許可（アドレスバーのaAメニュー → Webサイト設定でも可）", "howSamsung": "Samsung Internet：アドレスバー横のメニュー → サイトの権限 → 位置情報 → 許可", "howInApp": "ChromeかSafariで開いてください", "howGps": "スマホの位置情報サービスはオンですか？オフなら先にスマホの設定でオンにしてください", "howStill": "まだ許可されていません。設定をもう一度ご確認ください。", "howReset": "それでもだめなら（Chrome）：⋮ → 設定 → サイトの設定 → すべてのサイト → uncleday → 削除してリセット → ページを再読み込み", "howRecheck": "許可しました、再確認" },
  "zh": { "banner.s1.main": "随时随地使用母语轻松预订", "banner.s1.sub": "零语言障碍的全球专属礼宾服务", "banner.s1.btn": "开始免费咨询 >", "banner.s2.ask": "明天2点2位按摩能订吗？", "banner.s2.reply": "好的！已用母语确认 😊", "banner.s2.main": "零语言障碍！实时咨询与预订", "banner.s2.sub": "任何语言都能轻松预订", "banner.s2.btn": "1对1全球咨询 >", "banner.s3.bubble": "母语轻松搞定预订！", "banner.s3.main": "不懂越南语也没关系！全球轻松订", "banner.s3.btn": "立即预订 >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "全球旅客1对1专属定制预订", "banner.s4.sub": "多语言实时在线礼宾服务", "banner.s4.stamp": "ALL OK", "nearDenied": "定位已关闭 · 请在设置中开启", "nearAsk": "点上方按钮，按由近到远显示", "nearDeniedHow": "定位已关闭 · 查看开启方法 ›", "howBtn": "查看如何开启定位", "howTitle": "开启定位后，按距离由近到远显示", "howChrome": "Chrome（安卓 · 电脑）：地址栏左侧图标（锁或设置图标）→ 权限 → 位置信息 → 允许", "howSafari": "Safari（iPhone）：设置 App → Safari → 位置 → 允许（也可在地址栏 aA 菜单 → 网站设置中设置）", "howSamsung": "三星浏览器：地址栏旁菜单 → 网站权限 → 位置信息 → 允许", "howInApp": "请用 Chrome 或 Safari 打开", "howGps": "手机的定位服务已开启吗？未开启请先在手机设置中打开", "howStill": "尚未允许。请再检查一次设置。", "howReset": "还是不行？（Chrome）：⋮ → 设置 → 网站设置 → 所有网站 → uncleday → 删除并重置 → 刷新页面", "howRecheck": "我已允许，重新检查" },
  "zh-TW": { "banner.s1.main": "隨時隨地使用母語輕鬆預訂", "banner.s1.sub": "零語言障礙的全球專屬禮賓服務", "banner.s1.btn": "開始免費諮詢 >", "banner.s2.ask": "明天2點2位按摩能訂嗎？", "banner.s2.reply": "好的！已用母語確認 😊", "banner.s2.main": "零語言障礙！即時諮詢與預訂", "banner.s2.sub": "任何語言都能輕鬆預訂", "banner.s2.btn": "1對1全球諮詢 >", "banner.s3.bubble": "母語輕鬆搞定預訂！", "banner.s3.main": "不懂越南語也沒關係！全球輕鬆訂", "banner.s3.btn": "立即預訂 >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "全球旅客1對1專屬客製預訂", "banner.s4.sub": "多語言即時線上禮賓服務", "banner.s4.stamp": "ALL OK", "nearDenied": "定位已關閉 · 請在設定中開啟", "nearAsk": "點上方按鈕，依由近到遠顯示", "nearDeniedHow": "定位已關閉 · 查看開啟方法 ›", "howBtn": "查看如何開啟定位", "howTitle": "開啟定位後，依距離由近到遠顯示", "howChrome": "Chrome（Android · 電腦）：網址列左側圖示（鎖或設定圖示）→ 權限 → 位置 → 允許", "howSafari": "Safari（iPhone）：設定 App → Safari → 位置 → 允許（也可在網址列 aA 選單 → 網站設定中設定）", "howSamsung": "Samsung Internet：網址列旁選單 → 網站權限 → 位置 → 允許", "howInApp": "請用 Chrome 或 Safari 開啟", "howGps": "手機的定位服務已開啟嗎？未開啟請先到手機設定中打開", "howStill": "尚未允許。請再檢查一次設定。", "howReset": "還是不行？（Chrome）：⋮ → 設定 → 網站設定 → 所有網站 → uncleday → 刪除並重設 → 重新整理頁面", "howRecheck": "我已允許，重新檢查" },
  "ru": { "banner.s1.main": "Бронируйте на родном языке", "banner.s1.sub": "Глобальный консьерж без языкового барьера", "banner.s1.btn": "Бесплатный чат >", "banner.s2.ask": "Массаж на двоих завтра?", "banner.s2.reply": "Да! На вашем языке 😊", "banner.s2.main": "Ноль языковых барьеров!", "banner.s2.sub": "Бронирование на любом языке", "banner.s2.btn": "Чат 1 на 1 >", "banner.s3.bubble": "Бронь на вашем языке!", "banner.s3.main": "Не знаете вьетнамский? Не проблема!", "banner.s3.btn": "Забронировать >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "Индивидуальная бронь 1 на 1", "banner.s4.sub": "Мультиязычный консьерж-сервис", "banner.s4.stamp": "ALL OK", "nearDenied": "Геопозиция выключена · см. настройки", "nearAsk": "Нажмите кнопку выше — покажем ближайшие", "nearDeniedHow": "Геопозиция выкл. · Как включить ›", "howBtn": "Как включить геопозицию", "howTitle": "Включите геопозицию — покажем ближайшие места", "howChrome": "Chrome (Android · ПК): значок слева от адресной строки (замок или настройки) → Разрешения → Геопозиция → Разрешить", "howSafari": "Safari (iPhone): Настройки → Safari → Геопозиция → Разрешить (или меню aA в адресной строке → Настройки веб-сайта)", "howSamsung": "Samsung Internet: меню рядом с адресной строкой → Разрешения сайта → Геопозиция → Разрешить", "howInApp": "Откройте в Chrome или Safari", "howGps": "Включена ли служба геолокации на телефоне? Если нет, сначала включите её в настройках", "howStill": "Пока не разрешено. Проверьте настройки ещё раз.", "howReset": "Не помогло? (Chrome): ⋮ → Настройки → Настройки сайтов → Все сайты → uncleday → Удалить и сбросить → обновите страницу", "howRecheck": "Я разрешил(а), проверить снова" },
  "fr": { "banner.s1.main": "Réservez dans votre langue", "banner.s1.sub": "Conciergerie mondiale sans barrière linguistique", "banner.s1.btn": "Consultation gratuite >", "banner.s2.ask": "Massage pour 2 demain ?", "banner.s2.reply": "Confirmé ! Votre langue", "banner.s2.main": "Zéro barrière linguistique !", "banner.s2.sub": "Réservation en direct, en toute langue", "banner.s2.btn": "Chat en direct >", "banner.s3.bubble": "Réservé dans votre langue !", "banner.s3.main": "Pas de vietnamien ? Aucun problème !", "banner.s3.btn": "Réserver >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "Réservation sur mesure 1:1", "banner.s4.sub": "Service de conciergerie multilingue", "banner.s4.stamp": "ALL OK", "nearDenied": "Position désactivée · à activer dans les réglages", "nearAsk": "Touchez le bouton : les lieux proches", "nearDeniedHow": "Position désactivée · Comment l'activer ›", "howBtn": "Comment activer la position", "howTitle": "Activez la position pour voir les plus proches", "howChrome": "Chrome (Android · PC) : icône à gauche de la barre d'adresse (cadenas ou réglages) → Autorisations → Position → Autoriser", "howSafari": "Safari (iPhone) : Réglages → Safari → Position → Autoriser (ou menu aA de la barre d'adresse → Réglages du site)", "howSamsung": "Samsung Internet : menu à côté de la barre d'adresse → Autorisations du site → Position → Autoriser", "howInApp": "Ouvrez la page dans Chrome ou Safari", "howGps": "La localisation du téléphone est-elle activée ? Sinon, activez-la d'abord dans les réglages", "howStill": "Pas encore autorisé. Vérifiez à nouveau les réglages.", "howReset": "Toujours rien ? (Chrome) : ⋮ → Paramètres → Paramètres des sites → Tous les sites → uncleday → Supprimer et réinitialiser → actualisez la page", "howRecheck": "C'est autorisé, vérifier" },
  "de": { "banner.s1.main": "Buchen in Ihrer Muttersprache", "banner.s1.sub": "Globaler Concierge ohne Sprachbarrieren", "banner.s1.btn": "Kostenlose Beratung >", "banner.s2.ask": "Massage für 2, morgen?", "banner.s2.reply": "Bestätigt in Ihrer Sprache 😊", "banner.s2.main": "Null Sprachbarrieren!", "banner.s2.sub": "Live-Buchung in jeder Sprache", "banner.s2.btn": "1:1 Live-Chat >", "banner.s3.bubble": "In Ihrer Sprache gebucht!", "banner.s3.main": "Kein Vietnamesisch? Kein Problem!", "banner.s3.btn": "Jetzt buchen >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "1:1 Wunschbuchung weltweit", "banner.s4.sub": "Mehrsprachiger Live-Concierge-Service", "banner.s4.stamp": "ALL OK", "nearDenied": "Standort aus · in Einstellungen aktivieren", "nearAsk": "Oben tippen: Orte in deiner Nähe", "nearDeniedHow": "Standort aus · So schalten Sie ihn ein ›", "howBtn": "So schalten Sie den Standort ein", "howTitle": "Standort einschalten – die nächsten Orte zuerst", "howChrome": "Chrome (Android · PC): Symbol links neben der Adressleiste (Schloss oder Einstellungen) → Berechtigungen → Standort → Zulassen", "howSafari": "Safari (iPhone): Einstellungen → Safari → Standort → Zulassen (oder aA-Menü in der Adressleiste → Website-Einstellungen)", "howSamsung": "Samsung Internet: Menü neben der Adressleiste → Website-Berechtigungen → Standort → Zulassen", "howInApp": "Bitte in Chrome oder Safari öffnen", "howGps": "Ist der Standortdienst Ihres Handys an? Wenn nicht, zuerst in den Handy-Einstellungen einschalten", "howStill": "Noch nicht erlaubt. Bitte prüfen Sie die Einstellungen noch einmal.", "howReset": "Klappt es nicht? (Chrome): ⋮ → Einstellungen → Websiteeinstellungen → Alle Websites → uncleday → Löschen und zurücksetzen → Seite neu laden", "howRecheck": "Erlaubt, erneut prüfen" },
  "es": { "banner.s1.main": "Reserva en tu idioma nativo", "banner.s1.sub": "Conserjería global sin barreras de idioma", "banner.s1.btn": "Consulta gratis >", "banner.s2.ask": "¿Masaje para 2 mañana?", "banner.s2.reply": "¡Hecho! En tu idioma 😊", "banner.s2.main": "¡Cero barreras de idioma!", "banner.s2.sub": "Reserva en vivo en cualquier idioma", "banner.s2.btn": "Chat 1:1 en vivo >", "banner.s3.bubble": "¡Reservado en tu idioma!", "banner.s3.main": "¿No hablas vietnamita? ¡Sin problema!", "banner.s3.btn": "Reservar ahora >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "Reserva personalizada 1:1 global", "banner.s4.sub": "Servicio de conserjería multilingüe", "banner.s4.stamp": "ALL OK", "nearDenied": "Ubicación desactivada · actívala en ajustes", "nearAsk": "Toca el botón de arriba y verás lo cercano", "nearDeniedHow": "Ubicación desactivada · Cómo activarla ›", "howBtn": "Cómo activar la ubicación", "howTitle": "Activa la ubicación y verás primero lo más cercano", "howChrome": "Chrome (Android · PC): icono a la izquierda de la barra de direcciones (candado o ajustes) → Permisos → Ubicación → Permitir", "howSafari": "Safari (iPhone): Ajustes → Safari → Ubicación → Permitir (o menú aA de la barra → Ajustes del sitio web)", "howSamsung": "Samsung Internet: menú junto a la barra de direcciones → Permisos del sitio → Ubicación → Permitir", "howInApp": "Abre la página en Chrome o Safari", "howGps": "¿Está activada la ubicación del teléfono? Si no, actívala primero en los ajustes", "howStill": "Aún no está permitido. Revisa los ajustes otra vez.", "howReset": "¿Sigue sin funcionar? (Chrome): ⋮ → Configuración → Configuración de sitios → Todos los sitios → uncleday → Borrar y restablecer → recarga la página", "howRecheck": "Ya lo permití, comprobar de nuevo" },
  "hi": { "banner.s1.main": "अपनी मातृभाषा में बुक करें", "banner.s1.sub": "बिना भाषा बाधा के ग्लोबल कंसीयज सेवा", "banner.s1.btn": "निःशुल्क परामर्श >", "banner.s2.ask": "कल 2 लोगों के लिए मसाज?", "banner.s2.reply": "पक्का! आपकी भाषा में 😊", "banner.s2.main": "भाषा की कोई बाधा नहीं!", "banner.s2.sub": "किसी भी भाषा में लाइव बुकिंग", "banner.s2.btn": "1:1 लाइव चैट >", "banner.s3.bubble": "आपकी भाषा में बुकिंग!", "banner.s3.main": "वियतनामी नहीं आती? कोई बात नहीं!", "banner.s3.btn": "अभी बुक करें >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "वैश्विक यात्रियों के लिए 1:1 कस्टम बुकिंग", "banner.s4.sub": "रीयल-टाइम बहुभाषी कंसीयज सेवा", "banner.s4.stamp": "ALL OK", "nearDenied": "लोकेशन बंद है · सेटिंग में चालू करें", "nearAsk": "ऊपर का बटन दबाएँ, पास की जगहें दिखेंगी", "nearDeniedHow": "लोकेशन बंद है · चालू करने का तरीका ›", "howBtn": "लोकेशन चालू करने का तरीका", "howTitle": "लोकेशन चालू करें, सबसे पास की जगहें पहले दिखेंगी", "howChrome": "Chrome (Android · PC): एड्रेस बार के बाईं ओर आइकन (ताला या सेटिंग) → अनुमतियाँ → स्थान → अनुमति दें", "howSafari": "Safari (iPhone): सेटिंग्स ऐप → Safari → स्थान → अनुमति दें (या एड्रेस बार का aA मेन्यू → वेबसाइट सेटिंग्स)", "howSamsung": "Samsung Internet: एड्रेस बार के पास मेन्यू → साइट अनुमतियाँ → स्थान → अनुमति दें", "howInApp": "कृपया Chrome या Safari में खोलें", "howGps": "क्या फ़ोन की लोकेशन सेवा चालू है? बंद हो तो पहले फ़ोन की सेटिंग्स में चालू करें", "howStill": "अभी अनुमति नहीं मिली है। कृपया सेटिंग्स एक बार फिर जाँचें।", "howReset": "फिर भी न हो तो (Chrome): ⋮ → सेटिंग्स → साइट सेटिंग्स → सभी साइटें → uncleday → मिटाएँ और रीसेट करें → पेज रीफ़्रेश करें", "howRecheck": "मैंने अनुमति दे दी, फिर जाँचें" },
  "th": { "banner.s1.main": "จองด้วยภาษาของคุณได้ทุกที่", "banner.s1.sub": "บริการผู้ช่วยส่วนตัว ไร้กำแพงภาษา", "banner.s1.btn": "ปรึกษาฟรี >", "banner.s2.ask": "พรุ่งนี้ จองนวด 2 ท่านได้ไหม", "banner.s2.reply": "ยืนยันแล้ว! ภาษาของคุณ", "banner.s2.main": "ไร้กำแพงภาษา! ปรึกษาและจองทันที", "banner.s2.sub": "จองสดได้ รองรับทุกภาษา", "banner.s2.btn": "แชทสด 1:1 >", "banner.s3.bubble": "จองด้วยภาษาของคุณ!", "banner.s3.main": "ไม่รู้ภาษาเวียดนามก็ไม่ใช่ปัญหา!", "banner.s3.btn": "จองเลย >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "จองแบบส่วนตัว 1:1 สำหรับนักเดินทางทั่วโลก", "banner.s4.sub": "บริการผู้ช่วยส่วนตัวหลายภาษาแบบเรียลไทม์", "banner.s4.stamp": "ALL OK", "nearDenied": "ปิดตำแหน่งอยู่ · เปิดในการตั้งค่า", "nearAsk": "แตะปุ่มด้านบนเพื่อดูร้านใกล้คุณ", "nearDeniedHow": "ปิดตำแหน่งอยู่ · วิธีเปิด ›", "howBtn": "วิธีเปิดตำแหน่ง", "howTitle": "เปิดตำแหน่งเพื่อดูที่ใกล้ที่สุดก่อน", "howChrome": "Chrome (Android · PC): ไอคอนซ้ายแถบที่อยู่ (กุญแจหรือการตั้งค่า) → สิทธิ์ → ตำแหน่ง → อนุญาต", "howSafari": "Safari (iPhone): แอปการตั้งค่า → Safari → ตำแหน่ง → อนุญาต (หรือเมนู aA ที่แถบที่อยู่ → การตั้งค่าเว็บไซต์)", "howSamsung": "Samsung Internet: เมนูข้างแถบที่อยู่ → สิทธิ์ของไซต์ → ตำแหน่ง → อนุญาต", "howInApp": "โปรดเปิดด้วย Chrome หรือ Safari", "howGps": "บริการตำแหน่งของมือถือเปิดอยู่ไหม ถ้าปิดอยู่ให้เปิดในการตั้งค่ามือถือก่อน", "howStill": "ยังไม่ได้อนุญาต โปรดตรวจสอบการตั้งค่าอีกครั้ง", "howReset": "ยังไม่ได้? (Chrome): ⋮ → การตั้งค่า → การตั้งค่าเว็บไซต์ → ทุกเว็บไซต์ → uncleday → ลบและรีเซ็ต → รีเฟรชหน้า", "howRecheck": "อนุญาตแล้ว ตรวจสอบอีกครั้ง" },
  "id": { "banner.s1.main": "Pesan dengan Bahasa Anda", "banner.s1.sub": "Layanan pramutamu global tanpa kendala bahasa", "banner.s1.btn": "Konsultasi Gratis >", "banner.s2.ask": "Pijat untuk 2 orang besok?", "banner.s2.reply": "Oke! Dalam bahasa Anda 😊", "banner.s2.main": "Tanpa Kendala Bahasa!", "banner.s2.sub": "Booking langsung dalam bahasa apa pun", "banner.s2.btn": "Chat Langsung 1:1 >", "banner.s3.bubble": "Dipesan dalam Bahasa Anda!", "banner.s3.main": "Tidak Bisa Bahasa Vietnam? Tak Masalah!", "banner.s3.btn": "Pesan Sekarang >", "banner.s4.badge": "GLOBAL VIP PASS", "banner.s4.main": "Pemesanan Khusus 1:1 Seluruh Dunia", "banner.s4.sub": "Layanan pramutamu multibahasa langsung", "banner.s4.stamp": "ALL OK", "nearDenied": "Lokasi nonaktif · aktifkan di pengaturan", "nearAsk": "Ketuk tombol di atas untuk lihat yang terdekat", "nearDeniedHow": "Lokasi mati · Cara menyalakan ›", "howBtn": "Cara mengaktifkan lokasi", "howTitle": "Aktifkan lokasi untuk melihat yang terdekat dulu", "howChrome": "Chrome (Android · PC): ikon di kiri bilah alamat (gembok atau pengaturan) → Izin → Lokasi → Izinkan", "howSafari": "Safari (iPhone): aplikasi Pengaturan → Safari → Lokasi → Izinkan (atau menu aA di bilah alamat → Pengaturan Situs Web)", "howSamsung": "Samsung Internet: menu di samping bilah alamat → Izin situs → Lokasi → Izinkan", "howInApp": "Silakan buka di Chrome atau Safari", "howGps": "Apakah layanan lokasi ponsel menyala? Jika mati, nyalakan dulu di pengaturan ponsel", "howStill": "Belum diizinkan. Periksa pengaturan sekali lagi.", "howReset": "Masih belum bisa? (Chrome): ⋮ → Setelan → Setelan situs → Semua situs → uncleday → Hapus & setel ulang → muat ulang halaman", "howRecheck": "Sudah diizinkan, periksa lagi" }
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 📒 내 예약 내역 · 손님 취소 요청 (universe97) · 저장해 둔 AI 번역이 덮지 않게 UI_FIXED 에도 넣어요
Object.entries({
  "ko": { mb_title: "내 예약 내역", mb_sub: "예약이 확정된 내역만 보여요.", mb_empty: "아직 확정된 예약이 없어요.", mb_find: "예약번호로 조회", cx_btn: "취소 요청", cx_ask: "이 예약의 취소를 요청할까요? 확인 후 확정해 드려요.", cx_yes: "네, 요청할게요", cx_wait: "취소 요청 중", cx_denied: "취소 요청이 받아들여지지 않았어요. 예약은 그대로예요. 궁금하시면 상담해 주세요." },
  "en": { mb_title: "My bookings", mb_sub: "Only confirmed bookings are shown.", mb_empty: "No confirmed bookings yet.", mb_find: "Look up by booking number", cx_btn: "Request cancellation", cx_ask: "Ask to cancel this booking? We'll check and confirm.", cx_yes: "Yes, request it", cx_wait: "Cancellation requested", cx_denied: "Your cancellation request wasn't accepted. The booking stays. Message us if you have questions." },
  "vi": { mb_title: "Lịch hẹn của tôi", mb_sub: "Chỉ hiển thị lịch đã được xác nhận.", mb_empty: "Chưa có lịch hẹn nào được xác nhận.", mb_find: "Tra cứu bằng mã đặt lịch", cx_btn: "Yêu cầu hủy", cx_ask: "Bạn muốn yêu cầu hủy lịch này? Chúng tôi sẽ kiểm tra và xác nhận.", cx_yes: "Vâng, gửi yêu cầu", cx_wait: "Đang yêu cầu hủy", cx_denied: "Yêu cầu hủy không được chấp nhận. Lịch hẹn vẫn giữ nguyên. Hãy nhắn cho chúng tôi nếu cần." },
  "ja": { mb_title: "予約履歴", mb_sub: "確定した予約だけを表示します。", mb_empty: "確定した予約はまだありません。", mb_find: "予約番号で照会", cx_btn: "キャンセルを依頼", cx_ask: "この予約のキャンセルを依頼しますか？確認してからお知らせします。", cx_yes: "はい、依頼します", cx_wait: "キャンセル依頼中", cx_denied: "キャンセル依頼は受け付けられませんでした。予約はそのままです。ご不明な点はご相談ください。" },
  "zh": { mb_title: "我的预约记录", mb_sub: "仅显示已确认的预约。", mb_empty: "暂无已确认的预约。", mb_find: "用预约号查询", cx_btn: "申请取消", cx_ask: "要申请取消这个预约吗？我们核实后为您确认。", cx_yes: "是的，提交申请", cx_wait: "取消申请中", cx_denied: "取消申请未通过，预约保持不变。如有疑问请咨询我们。" },
  "zh-TW": { mb_title: "我的預約紀錄", mb_sub: "僅顯示已確認的預約。", mb_empty: "目前沒有已確認的預約。", mb_find: "用預約編號查詢", cx_btn: "申請取消", cx_ask: "要申請取消這筆預約嗎？我們確認後再通知您。", cx_yes: "是的，送出申請", cx_wait: "取消申請中", cx_denied: "取消申請未通過，預約維持不變。如有疑問請與我們聯絡。" },
  "ru": { mb_title: "Мои записи", mb_sub: "Показаны только подтверждённые записи.", mb_empty: "Подтверждённых записей пока нет.", mb_find: "Поиск по номеру записи", cx_btn: "Запросить отмену", cx_ask: "Запросить отмену этой записи? Мы проверим и подтвердим.", cx_yes: "Да, запросить", cx_wait: "Запрос на отмену", cx_denied: "Запрос на отмену не принят, запись сохраняется. Напишите нам, если есть вопросы." },
  "th": { mb_title: "การจองของฉัน", mb_sub: "แสดงเฉพาะการจองที่ยืนยันแล้ว", mb_empty: "ยังไม่มีการจองที่ยืนยันแล้ว", mb_find: "ค้นหาด้วยรหัสการจอง", cx_btn: "ขอยกเลิก", cx_ask: "ต้องการขอยกเลิกการจองนี้ใช่ไหม เราจะตรวจสอบแล้วยืนยันให้", cx_yes: "ใช่ ส่งคำขอ", cx_wait: "กำลังขอยกเลิก", cx_denied: "คำขอยกเลิกไม่ได้รับการอนุมัติ การจองยังคงเดิม หากมีข้อสงสัยทักหาเราได้" },
  "fr": { mb_title: "Mes réservations", mb_sub: "Seules les réservations confirmées sont affichées.", mb_empty: "Aucune réservation confirmée pour l’instant.", mb_find: "Rechercher par numéro", cx_btn: "Demander l’annulation", cx_ask: "Demander l’annulation de cette réservation ? Nous vérifions puis confirmons.", cx_yes: "Oui, demander", cx_wait: "Annulation demandée", cx_denied: "Votre demande d’annulation n’a pas été acceptée. La réservation est maintenue. Écrivez-nous en cas de question." },
  "de": { mb_title: "Meine Buchungen", mb_sub: "Es werden nur bestätigte Buchungen angezeigt.", mb_empty: "Noch keine bestätigte Buchung.", mb_find: "Mit Buchungsnummer suchen", cx_btn: "Stornierung anfragen", cx_ask: "Stornierung dieser Buchung anfragen? Wir prüfen und bestätigen sie.", cx_yes: "Ja, anfragen", cx_wait: "Stornierung angefragt", cx_denied: "Die Stornierungsanfrage wurde nicht angenommen. Die Buchung bleibt bestehen. Bei Fragen schreiben Sie uns." },
  "es": { mb_title: "Mis reservas", mb_sub: "Solo se muestran las reservas confirmadas.", mb_empty: "Aún no hay reservas confirmadas.", mb_find: "Buscar por número de reserva", cx_btn: "Pedir cancelación", cx_ask: "¿Pedir la cancelación de esta reserva? La revisamos y te confirmamos.", cx_yes: "Sí, pedirla", cx_wait: "Cancelación solicitada", cx_denied: "No se aceptó la solicitud de cancelación. La reserva se mantiene. Escríbenos si tienes dudas." },
  "id": { mb_title: "Reservasi saya", mb_sub: "Hanya reservasi yang sudah dikonfirmasi yang ditampilkan.", mb_empty: "Belum ada reservasi yang dikonfirmasi.", mb_find: "Cari dengan nomor reservasi", cx_btn: "Minta pembatalan", cx_ask: "Minta pembatalan reservasi ini? Kami cek lalu konfirmasi.", cx_yes: "Ya, minta", cx_wait: "Pembatalan diminta", cx_denied: "Permintaan pembatalan tidak diterima. Reservasi tetap berlaku. Hubungi kami bila ada pertanyaan." },
  "hi": { mb_title: "मेरी बुकिंग", mb_sub: "सिर्फ़ पक्की हो चुकी बुकिंग दिखती हैं।", mb_empty: "अभी कोई पक्की बुकिंग नहीं है।", mb_find: "बुकिंग नंबर से खोजें", cx_btn: "रद्द करने का अनुरोध", cx_ask: "क्या इस बुकिंग को रद्द करने का अनुरोध भेजें? जाँच कर हम पुष्टि करेंगे।", cx_yes: "हाँ, भेजें", cx_wait: "रद्द करने का अनुरोध भेजा गया", cx_denied: "रद्द करने का अनुरोध स्वीकार नहीं हुआ। बुकिंग वैसी ही है। सवाल हो तो हमें लिखें।" }
}).forEach(([l, d]) => { Object.assign(UI[l] = UI[l] || {}, d); UI_FIXED[l] = Object.assign(UI_FIXED[l] || {}, d); });
// 🙋 방문 확인 질문 문구 — 13개 언어 (UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요 · universe108)
Object.entries({
  "ko": { vqTitle: "방문하셨나요?", vqYes: "✅ 다녀왔어요", vqNo: "❌ 가지 못했어요", vqThanks: "응답 감사합니다", vNotYet: "아직 확정 전이에요. 확정 안내를 받은 뒤 방문해 주세요." },
  "en": { vqTitle: "Did you visit?", vqYes: "✅ I visited", vqNo: "❌ I couldn't go", vqThanks: "Thank you for your reply", vNotYet: "Not confirmed yet. Please visit after you receive the confirmation." },
  "vi": { vqTitle: "Bạn đã ghé chưa?", vqYes: "✅ Tôi đã ghé", vqNo: "❌ Tôi không đến được", vqThanks: "Cảm ơn bạn đã phản hồi", vNotYet: "Chưa được xác nhận. Vui lòng đến sau khi nhận thông báo xác nhận." },
  "ja": { vqTitle: "ご利用されましたか？", vqYes: "✅ 行きました", vqNo: "❌ 行けませんでした", vqThanks: "ご回答ありがとうございます", vNotYet: "まだ確定前です。確定のご案内を受け取ってからご来店ください。" },
  "zh": { vqTitle: "您已经到店了吗？", vqYes: "✅ 已到店", vqNo: "❌ 没能去", vqThanks: "感谢您的回复", vNotYet: "尚未确认。请在收到确认通知后再前往。" },
  "zh-TW": { vqTitle: "您已經到店了嗎？", vqYes: "✅ 已到店", vqNo: "❌ 沒能去", vqThanks: "感謝您的回覆", vNotYet: "尚未確認。請在收到確認通知後再前往。" },
  "ru": { vqTitle: "Вы уже были?", vqYes: "✅ Был(а)", vqNo: "❌ Не смог(ла)", vqThanks: "Спасибо за ответ", vNotYet: "Бронь ещё не подтверждена. Приходите после получения подтверждения." },
  "fr": { vqTitle: "Y êtes-vous allé ?", vqYes: "✅ J’y suis allé", vqNo: "❌ Je n’ai pas pu", vqThanks: "Merci de votre réponse", vNotYet: "Pas encore confirmée. Merci de vous présenter après avoir reçu la confirmation." },
  "de": { vqTitle: "Waren Sie dort?", vqYes: "✅ War dort", vqNo: "❌ Konnte nicht", vqThanks: "Danke für Ihre Antwort", vNotYet: "Noch nicht bestätigt. Bitte kommen Sie erst nach der Bestätigung." },
  "es": { vqTitle: "¿Fue a su cita?", vqYes: "✅ Sí, fui", vqNo: "❌ No pude ir", vqThanks: "Gracias por su respuesta", vNotYet: "Aún no está confirmada. Acuda después de recibir la confirmación." },
  "hi": { vqTitle: "क्या आप गए थे?", vqYes: "✅ मैं गया/गई", vqNo: "❌ नहीं जा सका", vqThanks: "जवाब के लिए धन्यवाद", vNotYet: "अभी पुष्टि नहीं हुई है। पुष्टि का संदेश मिलने के बाद ही जाएँ।" },
  "th": { vqTitle: "คุณไปใช้บริการแล้วหรือยัง", vqYes: "✅ ไปแล้ว", vqNo: "❌ ไปไม่ได้", vqThanks: "ขอบคุณสำหรับคำตอบ", vNotYet: "ยังไม่ได้ยืนยัน กรุณามาหลังได้รับการยืนยัน" },
  "id": { vqTitle: "Apakah Anda sudah datang?", vqYes: "✅ Sudah datang", vqNo: "❌ Tidak bisa datang", vqThanks: "Terima kasih atas jawaban Anda", vNotYet: "Belum dikonfirmasi. Silakan datang setelah menerima konfirmasi." },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 🏷️ 확정 예약확인증 · 방문 안내: 예약자명 '엉클데이' (13개 언어 · 회사명은 번역하지 않아요 · UI_FIXED 에도 넣어요)
Object.entries({
  "ko": { vSayName: "방문하셔서 직원에게 예약자명 '엉클데이'라고 말씀해 주시면 됩니다." },
  "en": { vSayName: "When you arrive, please tell the staff the booking name is “엉클데이”." },
  "vi": { vSayName: "Khi đến, vui lòng nói với nhân viên tên đặt lịch là “엉클데이”." },
  "ja": { vSayName: "ご来店の際、スタッフに予約者名は「엉클데이」とお伝えください。" },
  "zh": { vSayName: "到店后，请告知店员预约人姓名为“엉클데이”。" },
  "zh-TW": { vSayName: "到店後，請告知店員預約人姓名為「엉클데이」。" },
  "ru": { vSayName: "По прибытии скажите сотруднику, что бронь оформлена на имя «엉클데이»." },
  "fr": { vSayName: "À votre arrivée, indiquez au personnel que la réservation est au nom de « 엉클데이 »." },
  "de": { vSayName: "Bitte nennen Sie bei Ihrer Ankunft dem Personal den Buchungsnamen „엉클데이“." },
  "es": { vSayName: "Al llegar, indique al personal que la reserva está a nombre de «엉클데이»." },
  "hi": { vSayName: "पहुँचने पर स्टाफ़ को बताइए कि बुकिंग “엉클데이” नाम से है।" },
  "th": { vSayName: "เมื่อถึงร้าน กรุณาแจ้งพนักงานว่าจองในชื่อ “엉클데이”" },
  "id": { vSayName: "Saat tiba, mohon sebutkan kepada staf bahwa nama pemesanan adalah “엉클데이”." },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });

// 💬 방문 뒤 결제 금액 확인 (손님 예약확인증 · 13개 언어 · UI_FIXED 에도 넣어요 · 시간 약속 문구 없음)
Object.entries({
  "ko": { scQ: "{a} 결제하셨나요?", scYes: "✅ 맞아요", scNo: "❌ 금액이 달라요", scAmt: "실제 결제한 금액 (₫)", scSend: "보내기", scThanks: "답변 감사합니다", scErr: "보내지 못했어요. 다시 눌러 주세요." },
  "en": { scQ: "Did you pay {a}?", scYes: "✅ Yes, correct", scNo: "❌ The amount was different", scAmt: "Amount you actually paid (₫)", scSend: "Send", scThanks: "Thank you for your reply", scErr: "Could not send. Please try again." },
  "vi": { scQ: "Bạn đã thanh toán {a} đúng không?", scYes: "✅ Đúng rồi", scNo: "❌ Số tiền khác", scAmt: "Số tiền bạn thực trả (₫)", scSend: "Gửi", scThanks: "Cảm ơn bạn đã phản hồi", scErr: "Không gửi được. Vui lòng thử lại." },
  "ja": { scQ: "{a}をお支払いになりましたか？", scYes: "✅ はい、合っています", scNo: "❌ 金額が違います", scAmt: "実際のお支払い額（₫）", scSend: "送信", scThanks: "ご回答ありがとうございます", scErr: "送信できませんでした。もう一度お試しください。" },
  "zh": { scQ: "您支付的是 {a} 吗？", scYes: "✅ 是的", scNo: "❌ 金额不对", scAmt: "实际支付金额（₫）", scSend: "提交", scThanks: "感谢您的回复", scErr: "发送失败，请重试。" },
  "zh-TW": { scQ: "您支付的是 {a} 嗎？", scYes: "✅ 是的", scNo: "❌ 金額不對", scAmt: "實際支付金額（₫）", scSend: "送出", scThanks: "感謝您的回覆", scErr: "送出失敗，請再試一次。" },
  "ru": { scQ: "Вы заплатили {a}?", scYes: "✅ Да, верно", scNo: "❌ Сумма другая", scAmt: "Сколько вы заплатили (₫)", scSend: "Отправить", scThanks: "Спасибо за ответ", scErr: "Не удалось отправить. Попробуйте ещё раз." },
  "fr": { scQ: "Avez-vous payé {a} ?", scYes: "✅ Oui, exact", scNo: "❌ Montant différent", scAmt: "Montant réellement payé (₫)", scSend: "Envoyer", scThanks: "Merci de votre réponse", scErr: "Envoi impossible. Veuillez réessayer." },
  "de": { scQ: "Haben Sie {a} bezahlt?", scYes: "✅ Ja, stimmt", scNo: "❌ Betrag war anders", scAmt: "Tatsächlich bezahlter Betrag (₫)", scSend: "Senden", scThanks: "Danke für Ihre Antwort", scErr: "Senden fehlgeschlagen. Bitte erneut versuchen." },
  "es": { scQ: "¿Pagó {a}?", scYes: "✅ Sí, es correcto", scNo: "❌ El importe fue otro", scAmt: "Importe que pagó (₫)", scSend: "Enviar", scThanks: "Gracias por su respuesta", scErr: "No se pudo enviar. Inténtelo de nuevo." },
  "hi": { scQ: "क्या आपने {a} का भुगतान किया?", scYes: "✅ हाँ, सही है", scNo: "❌ राशि अलग थी", scAmt: "आपने जो राशि दी (₫)", scSend: "भेजें", scThanks: "जवाब के लिए धन्यवाद", scErr: "भेजा नहीं जा सका। कृपया फिर कोशिश करें।" },
  "th": { scQ: "คุณจ่าย {a} ใช่ไหม", scYes: "✅ ใช่ ถูกต้อง", scNo: "❌ ยอดไม่ตรง", scAmt: "ยอดที่จ่ายจริง (₫)", scSend: "ส่ง", scThanks: "ขอบคุณสำหรับคำตอบ", scErr: "ส่งไม่สำเร็จ กรุณาลองใหม่" },
  "id": { scQ: "Apakah Anda membayar {a}?", scYes: "✅ Ya, benar", scNo: "❌ Jumlahnya berbeda", scAmt: "Jumlah yang Anda bayar (₫)", scSend: "Kirim", scThanks: "Terima kasih atas jawaban Anda", scErr: "Gagal mengirim. Silakan coba lagi." },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });

// ✍️ 화면 문구 다듬기 (12/20 · 대표님 요청): 직역 느낌 · 말투(존댓말)를 고친 문구를 언어별로 덮어써요.
// 고친 키는 UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요 · 새로 고칠 때도 refineUI("언어", { 키: "문구" }) 한 줄이면 돼요.
const UI_PIN = ["rvSrcG", "rvSrcU", "rvSrcUs", "ridePaste", "mMore", "visitNote", "askNote2", "phSoon", "footAbout", "footBlog", "footBlogSub", "richInfo", "richInfoD"];   // 그동안 UI_FIXED 에 없던 직접 번역 키
function refineUI(l, o) { const U = UI[l] || (UI[l] = {}), F = UI_FIXED[l] || (UI_FIXED[l] = {}); Object.assign(U, o); UI_PIN.forEach(k => { if (U[k]) F[k] = U[k]; }); Object.assign(F, o); }
// 일본어 · 바뀐 문구 10개
refineUI("ja", {
  "richInfo": "Uncle Dayがまとめた情報",
  "cx_btn": "キャンセルを申請",
  "cx_wait": "キャンセル申請中",
  "cx_ask": "この予約のキャンセルを申請しますか？確認のうえ、改めてご連絡します。",
  "cx_yes": "はい、申請します",
  "cx_denied": "キャンセルの申請は承認されませんでした。ご予約はそのままです。ご不明な点はお気軽にご相談ください。",
  "vqTitle": "ご来店されましたか？",
  "vqYes": "✅ 来店しました",
  "nearDenied": "位置情報がオフです · 設定でオンにしてください",
  "mapCat_barber": "バーバー",
});
// 중국어 간체 · 바뀐 문구 6개
refineUI("zh", {
  "ridePaste": "地址已复制，打开应用后请粘贴到目的地栏",
  "richInfo": "Uncle Day 整理的信息",
  "mapShow": "查看地图",
  "mb_title": "我的预约",
  "mb_find": "按预约号查询",
  "vqNo": "❌ 没去成",
});
// 중국어 번체 · 바뀐 문구 6개
refineUI("zh-TW", {
  "ridePaste": "地址已複製，開啟 App 後請貼到目的地欄",
  "richInfo": "Uncle Day 整理的資訊",
  "mapShow": "查看地圖",
  "mb_title": "我的預約",
  "mb_find": "以預約編號查詢",
  "vqNo": "❌ 沒去成",
});
// 러시아어 · 바뀐 문구 4개
refineUI("ru", {
  "phSoon": "Фото скоро появятся",
  "richInfo": "Собрано Uncle Day",
  "mapCat_nail": "Маникюр",
  "cx_wait": "Отмена запрошена",
});
// 프랑스어 · 바뀐 문구 5개
refineUI("fr", {
  "richInfo": "Infos réunies par nos soins",
  "priceSoon": "Prix à venir",
  "howRecheck": "J’ai autorisé, revérifier",
  "vqTitle": "Avez-vous effectué votre visite ?",
  "vqYes": "✅ J’y suis allé(e)",
});
// 독일어 · 바뀐 문구 9개
refineUI("de", {
  "ridePaste": "Adresse kopiert. Fügen Sie sie als Ziel ein, sobald die App geöffnet ist",
  "richInfo": "Von uns zusammengestellt",
  "mapCat_nail": "Maniküre",
  "mapFrom": "Nächste zum Zentrum {p}",
  "mapFromMe": "Nächste zu Ihnen",
  "locFar": "Keine unserer Städte in Ihrer Nähe",
  "nearAsk": "Oben tippen: Orte in Ihrer Nähe",
  "vqYes": "✅ Ich war dort",
  "vqNo": "❌ Leider nicht",
});
// 스페인어 · 바뀐 문구 19개
refineUI("es", {
  "ridePaste": "Dirección copiada. Péguela como destino cuando se abra la app",
  "visitNote": "Antes de su visita",
  "askNote2": "Escríbanos y le confirmamos precios y horarios disponibles.",
  "mapFromMe": "Más cercanos a usted",
  "locFail": "No se pudo obtener su ubicación",
  "locFar": "No hay ciudades disponibles cerca de usted",
  "banner.s1.main": "Reserve en su idioma nativo",
  "banner.s2.reply": "¡Hecho! En su idioma 😊",
  "banner.s3.bubble": "¡Reservado en su idioma!",
  "banner.s3.main": "¿No habla vietnamita? ¡Sin problema!",
  "nearDenied": "Ubicación desactivada · actívela en ajustes",
  "nearAsk": "Toque el botón de arriba y verá lo más cercano",
  "howTitle": "Active la ubicación y verá primero lo más cercano",
  "howInApp": "Abra la página en Chrome o Safari",
  "howGps": "¿Está activada la ubicación del teléfono? Si no, actívela primero en los ajustes",
  "howStill": "Aún no está permitido. Revise los ajustes otra vez.",
  "howReset": "¿Sigue sin funcionar? (Chrome): ⋮ → Configuración → Configuración de sitios → Todos los sitios → uncleday → Borrar y restablecer → recargue la página",
  "cx_ask": "¿Pedir la cancelación de esta reserva? La revisamos y se la confirmamos.",
  "cx_denied": "No se aceptó la solicitud de cancelación. La reserva se mantiene. Escríbanos si tiene dudas.",
});
// 힌디어 · 바뀐 문구 3개
refineUI("hi", {
  "richInfo": "हमारी जुटाई गई जानकारी",
  "mapCertFirst": "✦ पहले प्रमाणित दुकानें",
  "mapCat_nail": "नेल केयर",
});
// 태국어 · 바뀐 문구 2개
refineUI("th", {
  "askNote2": "ทักมาสอบถามได้ เราจะเช็กราคาและเวลาว่างให้",
  "vqNo": "❌ ไม่ได้ไป",
});
// 인도네시아어 · 바뀐 문구 3개
refineUI("id", {
  "banner.s1.main": "Pesan dalam bahasa Anda",
  "locFail": "Lokasi Anda tidak dapat ditemukan",
  "tabArea": "Cari per area",
});

// 📧 채팅 답변 안내 이메일 (12/21) · 13개 언어 · UI_FIXED 로 고정(저장해 둔 AI 번역이 덮지 않음) · 시간을 약속하는 말 없음
refineUI("ko", {"cb_emBody": "답변이 늦어질 수 있어요. 이메일을 남기면 답변을 메일로도 보내 드려요.", "cb_emPh": "이메일 주소", "cb_emSave": "남기기", "cb_emLater": "나중에", "cb_emDone": "이메일을 남겨 주셨어요. 답변이 오면 메일로도 알려 드려요.", "cb_emBad": "이메일 주소를 확인해 주세요", "cb_emOff": "수신 거부가 완료됐어요. 이 대화의 이메일을 삭제했어요.", "cb_emExpired": "링크가 만료됐거나 이미 사용했어요"});
refineUI("en", {"cb_emBody": "Replies may take a while. Leave your email and we’ll send the reply to your inbox too.", "cb_emPh": "Email address", "cb_emSave": "Save", "cb_emLater": "Not now", "cb_emDone": "Thanks! We’ll also email you when a reply arrives.", "cb_emBad": "Please check your email address", "cb_emOff": "Unsubscribed. We deleted your email for this chat.", "cb_emExpired": "This link has expired or was already used"});
refineUI("vi", {"cb_emBody": "Phản hồi có thể hơi chậm. Hãy để lại email, chúng tôi sẽ gửi câu trả lời qua email cho bạn.", "cb_emPh": "Địa chỉ email", "cb_emSave": "Gửi", "cb_emLater": "Để sau", "cb_emDone": "Cảm ơn bạn! Khi có phản hồi, chúng tôi cũng sẽ báo qua email.", "cb_emBad": "Vui lòng kiểm tra địa chỉ email", "cb_emOff": "Đã hủy nhận email. Chúng tôi đã xóa email của cuộc trò chuyện này.", "cb_emExpired": "Liên kết đã hết hạn hoặc đã được dùng"});
refineUI("ja", {"cb_emBody": "返信が遅れることも。メールを残すと、返信をメールでもお送りします。", "cb_emPh": "メールアドレス", "cb_emSave": "登録", "cb_emLater": "あとで", "cb_emDone": "登録しました。返信が届いたらメールでもお知らせします。", "cb_emBad": "メールアドレスをご確認ください", "cb_emOff": "配信を停止し、この会話のメールアドレスを削除しました。", "cb_emExpired": "リンクの期限切れ、または使用済みです"});
refineUI("zh", {"cb_emBody": "回复可能会有些延迟。留下邮箱，我们也会把回复发到您的邮箱。", "cb_emPh": "邮箱地址", "cb_emSave": "提交", "cb_emLater": "稍后", "cb_emDone": "已记下您的邮箱。有回复时也会通过邮件通知您。", "cb_emBad": "请检查邮箱地址", "cb_emOff": "已取消接收，并删除了此对话的邮箱。", "cb_emExpired": "链接已过期或已使用"});
refineUI("zh-TW", {"cb_emBody": "回覆可能會稍有延遲。留下電子郵件，我們也會將回覆寄到您的信箱。", "cb_emPh": "電子郵件地址", "cb_emSave": "送出", "cb_emLater": "稍後", "cb_emDone": "已記下您的電子郵件。有回覆時也會以郵件通知您。", "cb_emBad": "請確認電子郵件地址", "cb_emOff": "已取消接收，並刪除此對話的電子郵件。", "cb_emExpired": "連結已過期或已使用"});
refineUI("ru", {"cb_emBody": "Ответ может прийти не сразу. Оставьте e-mail — мы продублируем ответ на почту.", "cb_emPh": "E-mail", "cb_emSave": "Оставить", "cb_emLater": "Позже", "cb_emDone": "Спасибо! Когда придёт ответ, мы сообщим и по почте.", "cb_emBad": "Проверьте адрес e-mail", "cb_emOff": "Вы отписались. E-mail из этого чата удалён.", "cb_emExpired": "Ссылка устарела или уже использована"});
refineUI("fr", {"cb_emBody": "Réponse parfois tardive. Laissez votre e-mail, nous vous l’enverrons aussi.", "cb_emPh": "Adresse e-mail", "cb_emSave": "Envoyer", "cb_emLater": "Plus tard", "cb_emDone": "Merci ! Nous vous préviendrons aussi par e-mail.", "cb_emBad": "Vérifiez votre adresse e-mail", "cb_emOff": "Désabonnement effectué. L’e-mail de ce chat est supprimé.", "cb_emExpired": "Ce lien a expiré ou a déjà été utilisé"});
refineUI("de", {"cb_emBody": "Antworten können dauern. Mit Ihrer E-Mail senden wir sie Ihnen auch per Mail.", "cb_emPh": "E-Mail-Adresse", "cb_emSave": "Senden", "cb_emLater": "Später", "cb_emDone": "Danke! Wir informieren Sie auch per E-Mail.", "cb_emBad": "Bitte E-Mail-Adresse prüfen", "cb_emOff": "Abgemeldet. Die E-Mail dieses Chats wurde gelöscht.", "cb_emExpired": "Der Link ist abgelaufen oder bereits verwendet"});
refineUI("es", {"cb_emBody": "La respuesta puede tardar. Deje su correo y también se la enviaremos por email.", "cb_emPh": "Correo electrónico", "cb_emSave": "Enviar", "cb_emLater": "Más tarde", "cb_emDone": "¡Gracias! También le avisaremos por correo.", "cb_emBad": "Revise su correo electrónico", "cb_emOff": "Baja realizada. Eliminamos el correo de este chat.", "cb_emExpired": "El enlace caducó o ya se usó"});
refineUI("hi", {"cb_emBody": "जवाब आने में समय लग सकता है। अपना ईमेल छोड़ें, हम जवाब ईमेल पर भी भेज देंगे।", "cb_emPh": "ईमेल पता", "cb_emSave": "भेजें", "cb_emLater": "बाद में", "cb_emDone": "धन्यवाद! जवाब आने पर हम ईमेल से भी बताएँगे।", "cb_emBad": "कृपया ईमेल पता जाँचें", "cb_emOff": "सदस्यता रद्द हो गई। इस चैट का ईमेल हटा दिया गया है।", "cb_emExpired": "लिंक की अवधि समाप्त हो गई है या पहले ही इस्तेमाल हो चुका है"});
refineUI("th", {"cb_emBody": "การตอบกลับอาจใช้เวลา ฝากอีเมลไว้ แล้วเราจะส่งคำตอบทางอีเมลให้ด้วย", "cb_emPh": "อีเมล", "cb_emSave": "ฝากอีเมล", "cb_emLater": "ไว้ก่อน", "cb_emDone": "ขอบคุณ! เมื่อมีคำตอบ เราจะแจ้งทางอีเมลด้วย", "cb_emBad": "กรุณาตรวจสอบอีเมล", "cb_emOff": "ยกเลิกการรับแล้ว และลบอีเมลของแชตนี้แล้ว", "cb_emExpired": "ลิงก์หมดอายุหรือถูกใช้แล้ว"});
refineUI("id", {"cb_emBody": "Balasan bisa lama. Tinggalkan email, balasan juga kami kirim lewat email.", "cb_emPh": "Alamat email", "cb_emSave": "Kirim", "cb_emLater": "Nanti", "cb_emDone": "Terima kasih! Kami juga akan memberi tahu lewat email saat ada balasan.", "cb_emBad": "Periksa alamat email Anda", "cb_emOff": "Berhenti berlangganan berhasil. Email untuk chat ini sudah kami hapus.", "cb_emExpired": "Tautan sudah kedaluwarsa atau sudah dipakai"});
refineUI("ko", {"cb_emPromo": "할인 · 이벤트 소식도 받을게요 (선택)"});
refineUI("en", {"cb_emPromo": "Also send me deals & event news (optional)"});
refineUI("vi", {"cb_emPromo": "Gửi cho tôi cả ưu đãi và sự kiện (tùy chọn)"});
refineUI("ja", {"cb_emPromo": "お得な情報・イベントのお知らせも受け取る(任意)"});
refineUI("zh", {"cb_emPromo": "同时接收优惠和活动消息(可选)"});
refineUI("zh-TW", {"cb_emPromo": "同時接收優惠與活動消息(選填)"});
refineUI("ru", {"cb_emPromo": "Присылать акции и новости (по желанию)"});
refineUI("fr", {"cb_emPromo": "Recevoir aussi les offres et actualités (facultatif)"});
refineUI("de", {"cb_emPromo": "Auch Angebote und Neuigkeiten erhalten (optional)"});
refineUI("es", {"cb_emPromo": "Recibir también ofertas y novedades (opcional)"});
refineUI("hi", {"cb_emPromo": "ऑफ़र और इवेंट की जानकारी भी भेजें (वैकल्पिक)"});
refineUI("th", {"cb_emPromo": "รับข่าวโปรโมชันและกิจกรรมด้วย (ไม่บังคับ)"});
refineUI("id", {"cb_emPromo": "Kirimi juga promo dan info acara (opsional)"});

// 🏙️ 새 도시 '준비 중' 문구 (cities.js 의 coming 도시 · 13개 언어)
refineUI("ko", {"citySoon": "준비 중", "citySoonMsg": "{c} 업체를 준비하고 있어요."});
refineUI("en", {"citySoon": "Coming soon", "citySoonMsg": "We're preparing shops in {c}."});
refineUI("vi", {"citySoon": "Sắp ra mắt", "citySoonMsg": "Chúng tôi đang chuẩn bị các cơ sở tại {c}."});
refineUI("ja", {"citySoon": "準備中", "citySoonMsg": "{c}のお店を準備しています。"});
refineUI("zh", {"citySoon": "筹备中", "citySoonMsg": "我们正在筹备{c}的店铺。"});
refineUI("zh-TW", {"citySoon": "籌備中", "citySoonMsg": "我們正在籌備{c}的店家。"});
refineUI("ru", {"citySoon": "Скоро", "citySoonMsg": "Мы готовим салоны в городе {c}."});
refineUI("fr", {"citySoon": "Bientôt", "citySoonMsg": "Nous préparons les adresses de {c}."});
refineUI("de", {"citySoon": "Bald", "citySoonMsg": "Wir bereiten Salons in {c} vor."});
refineUI("es", {"citySoon": "Próximamente", "citySoonMsg": "Estamos preparando locales en {c}."});
refineUI("hi", {"citySoon": "जल्द आ रहा है", "citySoonMsg": "हम {c} में दुकानें तैयार कर रहे हैं।"});
refineUI("th", {"citySoon": "เร็ว ๆ นี้", "citySoonMsg": "เรากำลังเตรียมร้านใน{c}"});
refineUI("id", {"citySoon": "Segera hadir", "citySoonMsg": "Kami sedang menyiapkan tempat di {c}."});

// 👥 사람마다 다른 메뉴 (12/23)
UI_PIN.push("ppMix","ppSame","ppNth","ppHint");
refineUI("ko", {"ppMix": "사람마다 다른 메뉴 고르기", "ppSame": "모두 같은 메뉴로", "ppNth": "{n}번째 손님 메뉴", "ppHint": "위에서 고른 메뉴는 1번째 손님 몫이에요"});
refineUI("en", {"ppMix": "Pick a different treatment per guest", "ppSame": "Same treatment for all", "ppNth": "Guest {n}'s treatment", "ppHint": "The treatment above is for guest 1"});
refineUI("vi", {"ppMix": "Mỗi khách chọn dịch vụ khác nhau", "ppSame": "Cùng một dịch vụ cho tất cả", "ppNth": "Dịch vụ của khách {n}", "ppHint": "Dịch vụ ở trên là của khách 1"});
refineUI("ja", {"ppMix": "お客様ごとにメニューを選ぶ", "ppSame": "全員同じメニューにする", "ppNth": "{n}人目のメニュー", "ppHint": "上で選んだメニューは1人目の分です"});
refineUI("zh", {"ppMix": "每位客人选不同项目", "ppSame": "全部选同一项目", "ppNth": "第{n}位客人的项目", "ppHint": "上方所选项目为第1位客人"});
refineUI("zh-TW", {"ppMix": "每位客人選不同項目", "ppSame": "全部選同一項目", "ppNth": "第{n}位客人的項目", "ppHint": "上方所選項目為第1位客人"});
refineUI("ru", {"ppMix": "Своя услуга для каждого гостя", "ppSame": "Одна услуга для всех", "ppNth": "Услуга для гостя {n}", "ppHint": "Услуга выше — для 1-го гостя"});
refineUI("fr", {"ppMix": "Un soin différent par personne", "ppSame": "Même soin pour tous", "ppNth": "Soin du client {n}", "ppHint": "Le soin ci-dessus est pour le client 1"});
refineUI("de", {"ppMix": "Pro Gast eine andere Behandlung", "ppSame": "Für alle dieselbe", "ppNth": "Behandlung Gast {n}", "ppHint": "Die obige gilt für Gast 1"});
refineUI("es", {"ppMix": "Un tratamiento distinto por persona", "ppSame": "El mismo para todos", "ppNth": "Tratamiento del cliente {n}", "ppHint": "El de arriba es del cliente 1"});
refineUI("hi", {"ppMix": "हर मेहमान के लिए अलग मेन्यू", "ppSame": "सभी के लिए एक ही मेन्यू", "ppNth": "मेहमान {n} का मेन्यू", "ppHint": "ऊपर का मेन्यू मेहमान 1 के लिए है"});
refineUI("th", {"ppMix": "เลือกเมนูต่างกันแต่ละคน", "ppSame": "ทุกคนเมนูเดียวกัน", "ppNth": "เมนูของผู้เข้าใช้คนที่ {n}", "ppHint": "เมนูด้านบนคือของคนที่ 1"});
refineUI("id", {"ppMix": "Pilih menu berbeda tiap tamu", "ppSame": "Menu sama untuk semua", "ppNth": "Menu tamu ke-{n}", "ppHint": "Menu di atas untuk tamu ke-1"});
// 🏙️ '다른 도시 ▾' (12/23)
UI_PIN.push("cityMore");
refineUI("ko", {"cityMore": "다른 도시"});
refineUI("en", {"cityMore": "More cities"});
refineUI("vi", {"cityMore": "Thành phố khác"});
refineUI("ja", {"cityMore": "他の都市"});
refineUI("zh", {"cityMore": "其他城市"});
refineUI("zh-TW", {"cityMore": "其他城市"});
refineUI("ru", {"cityMore": "Другие города"});
refineUI("fr", {"cityMore": "Autres villes"});
refineUI("de", {"cityMore": "Weitere Städte"});
refineUI("es", {"cityMore": "Otras ciudades"});
refineUI("hi", {"cityMore": "अन्य शहर"});
refineUI("th", {"cityMore": "เมืองอื่น ๆ"});
refineUI("id", {"cityMore": "Kota lain"});
UI_PIN.push("cityByArea");
refineUI("ko", {"cityByArea": "지역별 보기"});
refineUI("en", {"cityByArea": "Browse by area"});
refineUI("vi", {"cityByArea": "Xem theo khu vực"});
refineUI("ja", {"cityByArea": "エリアで探す"});
refineUI("zh", {"cityByArea": "按地区查看"});
refineUI("zh-TW", {"cityByArea": "依地區查看"});
refineUI("ru", {"cityByArea": "По регионам"});
refineUI("fr", {"cityByArea": "Par région"});
refineUI("de", {"cityByArea": "Nach Region"});
refineUI("es", {"cityByArea": "Por zona"});
refineUI("hi", {"cityByArea": "क्षेत्र के अनुसार"});
refineUI("th", {"cityByArea": "ดูตามพื้นที่"});
refineUI("id", {"cityByArea": "Lihat per area"});
// 🧳 여행자 정보 입구 (12/23) — 지금은 한국어만 보여요 (켜는 언어는 data.js 의 TRAVEL_LANGS) · 번역을 붙일 때는 아래에 언어별 refineUI 한 줄씩
UI_PIN.push("travelBtn", "travelBtnAria", "travelNear");
refineUI("ko", {"travelBtn": "여행자 정보", "travelBtnAria": "베트남 여행자 정보 보기", "travelNear": "이 근처 ATM 찾기 →"});
// (12/24) 버튼 이름 한 곳(travelBtn) · 다른 언어는 아직 안 보임(TRAVEL_LANGS=ko) · 켤 때 원어민 확인 필요
refineUI("en", {"travelBtn": "Travel info", "travelBtnAria": "Open travel info for Vietnam"});
refineUI("vi", {"travelBtn": "Thông tin du lịch", "travelBtnAria": "Xem thông tin du lịch Việt Nam"});
refineUI("ja", {"travelBtn": "旅行情報", "travelBtnAria": "ベトナム旅行情報を見る"});
refineUI("zh", {"travelBtn": "旅行信息", "travelBtnAria": "查看越南旅行信息"});
refineUI("zh-TW", {"travelBtn": "旅遊資訊", "travelBtnAria": "查看越南旅遊資訊"});
refineUI("ru", {"travelBtn": "Для туристов", "travelBtnAria": "Информация для туристов во Вьетнаме"});
refineUI("fr", {"travelBtn": "Infos voyage", "travelBtnAria": "Voir les infos voyage Vietnam"});
refineUI("de", {"travelBtn": "Reiseinfos", "travelBtnAria": "Reiseinfos für Vietnam ansehen"});
refineUI("es", {"travelBtn": "Info viaje", "travelBtnAria": "Ver información de viaje de Vietnam"});
refineUI("hi", {"travelBtn": "यात्रा जानकारी", "travelBtnAria": "वियतनाम यात्रा जानकारी देखें"});
refineUI("th", {"travelBtn": "ข้อมูลท่องเที่ยว", "travelBtnAria": "ดูข้อมูลท่องเที่ยวเวียดนาม"});
refineUI("id", {"travelBtn": "Info wisata", "travelBtnAria": "Lihat info wisata Vietnam"});
// 🪜 한시장 지도 계단 안내 문장 (12/24) — 내려가요 · 올라가요 · {n} = 도착 층
UI_PIN.push("stDown", "stUp");
refineUI("ko", {"stDown": "계단으로 {n}층으로 내려가세요", "stUp": "계단으로 {n}층으로 올라가세요"});
refineUI("en", {"stDown": "Take the stairs down to floor {n}", "stUp": "Take the stairs up to floor {n}"});
refineUI("vi", {"stDown": "Đi cầu thang xuống tầng {n}", "stUp": "Đi cầu thang lên tầng {n}"});
refineUI("ja", {"stDown": "階段で{n}階へ下りてください", "stUp": "階段で{n}階へ上がってください"});
refineUI("zh", {"stDown": "请走楼梯下到{n}楼", "stUp": "请走楼梯上到{n}楼"});
refineUI("zh-TW", {"stDown": "請走樓梯下到{n}樓", "stUp": "請走樓梯上到{n}樓"});
refineUI("ru", {"stDown": "Спуститесь по лестнице на {n}-й этаж", "stUp": "Поднимитесь по лестнице на {n}-й этаж"});
refineUI("fr", {"stDown": "Descendez l'escalier au niveau {n}", "stUp": "Montez l'escalier au niveau {n}"});
refineUI("de", {"stDown": "Gehen Sie die Treppe hinunter in Etage {n}", "stUp": "Gehen Sie die Treppe hinauf in Etage {n}"});
refineUI("es", {"stDown": "Baje por las escaleras a la planta {n}", "stUp": "Suba por las escaleras a la planta {n}"});
refineUI("hi", {"stDown": "सीढ़ियों से मंज़िल {n} पर नीचे जाइए", "stUp": "सीढ़ियों से मंज़िल {n} पर ऊपर जाइए"});
refineUI("th", {"stDown": "ลงบันไดไปชั้น {n}", "stUp": "ขึ้นบันไดไปชั้น {n}"});
refineUI("id", {"stDown": "Turun lewat tangga ke lantai {n}", "stUp": "Naik tangga ke lantai {n}"});
// 🪜 L · T 모양 계단: 중간에서 꺾이는 것을 알리는 덧붙임 (12/25)
UI_PIN.push("stBend");
refineUI("ko", {"stBend": "(중간에서 꺾어져요)"});
refineUI("en", {"stBend": "(it turns partway)"});
refineUI("vi", {"stBend": "(giữa chừng cầu thang rẽ hướng)"});
refineUI("ja", {"stBend": "(途中で曲がります)"});
refineUI("zh", {"stBend": "(中途会拐弯)"});
refineUI("zh-TW", {"stBend": "(中途會轉彎)"});
refineUI("ru", {"stBend": "(посередине лестница поворачивает)"});
refineUI("fr", {"stBend": "(l'escalier tourne à mi-chemin)"});
refineUI("de", {"stBend": "(die Treppe biegt auf halber Strecke ab)"});
refineUI("es", {"stBend": "(la escalera gira a mitad de camino)"});
refineUI("hi", {"stBend": "(बीच में सीढ़ी मुड़ती है)"});
refineUI("th", {"stBend": "(บันไดจะเลี้ยวตรงกลาง)"});
refineUI("id", {"stBend": "(tangga berbelok di tengah)"});

// 🎁 진행 중인 혜택 상자 (12/24 · universe135 · 13개 언어 · 직접 번역 고정)
refineUI("ko", {"bn_title": "진행 중인 혜택", "bn_service": "서비스 추가", "bn_discount": "할인", "bn_package": "패키지", "bn_coupon": "쿠폰", "bn_event": "이벤트", "bn_until": "{d}까지", "bn_cond": "조건", "bn_more": "혜택 {n}개 더 보기", "bn_less": "접기", "bn_foot": "업체 확인 {d} · 혜택은 업체 사정에 따라 바뀔 수 있어요. 예약 상담 때 한 번 더 확인해 드려요.", "bn_price": "가격은 매장 가격 그대로예요. 혜택은 위에 따로 정리했어요."});
refineUI("en", {"bn_title": "Current benefits", "bn_service": "Added service", "bn_discount": "Discount", "bn_package": "Package", "bn_coupon": "Coupon", "bn_event": "Event", "bn_until": "Until {d}", "bn_cond": "Conditions", "bn_more": "Show {n} more", "bn_less": "Show less", "bn_foot": "Confirmed with the shop on {d} · Benefits may change depending on the shop. We'll double-check when you book.", "bn_price": "Prices are the shop's own prices. Benefits are listed separately above."});
refineUI("vi", {"bn_title": "Ưu đãi đang có", "bn_service": "Tặng thêm dịch vụ", "bn_discount": "Giảm giá", "bn_package": "Gói dịch vụ", "bn_coupon": "Phiếu ưu đãi", "bn_event": "Sự kiện", "bn_until": "Đến {d}", "bn_cond": "Điều kiện", "bn_more": "Xem thêm {n} ưu đãi", "bn_less": "Thu gọn", "bn_foot": "Đã xác nhận với cửa hàng ngày {d} · Ưu đãi có thể thay đổi tùy cửa hàng. Chúng tôi sẽ kiểm tra lại khi bạn đặt lịch.", "bn_price": "Giá là giá niêm yết tại cửa hàng. Ưu đãi được ghi riêng ở phía trên."});
refineUI("ja", {"bn_title": "実施中の特典", "bn_service": "サービス追加", "bn_discount": "割引", "bn_package": "パッケージ", "bn_coupon": "クーポン", "bn_event": "イベント", "bn_until": "{d}まで", "bn_cond": "条件", "bn_more": "特典をあと{n}件見る", "bn_less": "閉じる", "bn_foot": "店舗確認 {d} · 特典は店舗の都合で変わることがあります。ご予約の相談時にあらためて確認します。", "bn_price": "料金は店舗の料金のままです。特典は上に別にまとめています。"});
refineUI("zh", {"bn_title": "进行中的优惠", "bn_service": "加赠服务", "bn_discount": "折扣", "bn_package": "套餐", "bn_coupon": "优惠券", "bn_event": "活动", "bn_until": "截至{d}", "bn_cond": "条件", "bn_more": "再看{n}个优惠", "bn_less": "收起", "bn_foot": "{d}已与店家确认 · 优惠可能因店家情况调整，预约咨询时会再为您确认。", "bn_price": "价格为店内原价，优惠已在上方单独列出。"});
refineUI("zh-TW", {"bn_title": "進行中的優惠", "bn_service": "加贈服務", "bn_discount": "折扣", "bn_package": "套餐", "bn_coupon": "優惠券", "bn_event": "活動", "bn_until": "至{d}", "bn_cond": "條件", "bn_more": "再看{n}個優惠", "bn_less": "收合", "bn_foot": "{d}已與店家確認 · 優惠可能依店家狀況調整，預約諮詢時會再為您確認。", "bn_price": "價格為店內原價，優惠已在上方另外列出。"});
refineUI("ru", {"bn_title": "Действующие предложения", "bn_service": "Доп. услуга", "bn_discount": "Скидка", "bn_package": "Пакет", "bn_coupon": "Купон", "bn_event": "Акция", "bn_until": "До {d}", "bn_cond": "Условия", "bn_more": "Ещё предложений: {n}", "bn_less": "Свернуть", "bn_foot": "Подтверждено салоном {d} · Предложения могут меняться по решению салона. При записи мы уточним ещё раз.", "bn_price": "Цены — как в салоне. Предложения указаны отдельно выше."});
refineUI("fr", {"bn_title": "Avantages en cours", "bn_service": "Service offert", "bn_discount": "Remise", "bn_package": "Forfait", "bn_coupon": "Bon", "bn_event": "Événement", "bn_until": "Jusqu’au {d}", "bn_cond": "Conditions", "bn_more": "Voir {n} avantage(s) de plus", "bn_less": "Réduire", "bn_foot": "Confirmé auprès de l’établissement le {d} · Les avantages peuvent changer selon l’établissement. Nous vérifierons à nouveau lors de votre réservation.", "bn_price": "Les prix sont ceux de l’établissement. Les avantages sont indiqués séparément ci-dessus."});
refineUI("de", {"bn_title": "Aktuelle Vorteile", "bn_service": "Zusatzleistung", "bn_discount": "Rabatt", "bn_package": "Paket", "bn_coupon": "Gutschein", "bn_event": "Aktion", "bn_until": "Bis {d}", "bn_cond": "Bedingungen", "bn_more": "{n} weitere Vorteile anzeigen", "bn_less": "Einklappen", "bn_foot": "Mit dem Betrieb bestätigt am {d} · Vorteile können sich je nach Betrieb ändern. Bei der Buchung prüfen wir es noch einmal.", "bn_price": "Die Preise sind die Preise des Betriebs. Vorteile sind oben separat aufgeführt."});
refineUI("es", {"bn_title": "Beneficios vigentes", "bn_service": "Servicio extra", "bn_discount": "Descuento", "bn_package": "Paquete", "bn_coupon": "Cupón", "bn_event": "Evento", "bn_until": "Hasta el {d}", "bn_cond": "Condiciones", "bn_more": "Ver {n} beneficios más", "bn_less": "Ocultar", "bn_foot": "Confirmado con el local el {d} · Los beneficios pueden cambiar según el local. Lo volveremos a confirmar al reservar.", "bn_price": "Los precios son los del local. Los beneficios se indican aparte, arriba."});
refineUI("hi", {"bn_title": "चल रहे लाभ", "bn_service": "अतिरिक्त सेवा", "bn_discount": "छूट", "bn_package": "पैकेज", "bn_coupon": "कूपन", "bn_event": "इवेंट", "bn_until": "{d} तक", "bn_cond": "शर्तें", "bn_more": "{n} और लाभ देखें", "bn_less": "छोटा करें", "bn_foot": "{d} को दुकान से पुष्टि · दुकान की स्थिति के अनुसार लाभ बदल सकते हैं। बुकिंग के समय हम एक बार फिर पुष्टि करेंगे।", "bn_price": "कीमतें दुकान की ही कीमतें हैं। लाभ ऊपर अलग से दिए गए हैं।"});
refineUI("th", {"bn_title": "สิทธิพิเศษที่ใช้ได้ตอนนี้", "bn_service": "บริการเพิ่ม", "bn_discount": "ส่วนลด", "bn_package": "แพ็กเกจ", "bn_coupon": "คูปอง", "bn_event": "กิจกรรม", "bn_until": "ถึง {d}", "bn_cond": "เงื่อนไข", "bn_more": "ดูสิทธิพิเศษอีก {n} รายการ", "bn_less": "ย่อ", "bn_foot": "ยืนยันกับร้านเมื่อ {d} · สิทธิพิเศษอาจเปลี่ยนตามทางร้าน เราจะตรวจสอบอีกครั้งตอนจอง", "bn_price": "ราคาเป็นราคาของร้าน สิทธิพิเศษแยกไว้ด้านบน"});
refineUI("id", {"bn_title": "Promo yang berlaku", "bn_service": "Layanan tambahan", "bn_discount": "Diskon", "bn_package": "Paket", "bn_coupon": "Kupon", "bn_event": "Acara", "bn_until": "Sampai {d}", "bn_cond": "Syarat", "bn_more": "Lihat {n} promo lainnya", "bn_less": "Ciutkan", "bn_foot": "Dikonfirmasi dengan tempat pada {d} · Promo bisa berubah sesuai kebijakan tempat. Kami akan memastikan lagi saat Anda memesan.", "bn_price": "Harga sesuai harga di tempat. Promo dicantumkan terpisah di atas."});

// 🔗 공유하기: 언어 고르기 문구 (12/24)
refineUI("ko", {"shareLang": "공유할 언어를 고르세요"});
refineUI("en", {"shareLang": "Choose the language to share"});
refineUI("vi", {"shareLang": "Chọn ngôn ngữ để chia sẻ"});
refineUI("ja", {"shareLang": "共有する言語を選んでください"});
refineUI("zh", {"shareLang": "请选择要分享的语言"});
refineUI("zh-TW", {"shareLang": "請選擇要分享的語言"});
refineUI("ru", {"shareLang": "Выберите язык ссылки"});
refineUI("fr", {"shareLang": "Choisissez la langue du lien"});
refineUI("de", {"shareLang": "Sprache des Links wählen"});
refineUI("es", {"shareLang": "Elige el idioma del enlace"});
refineUI("hi", {"shareLang": "शेयर करने की भाषा चुनें"});
refineUI("th", {"shareLang": "เลือกภาษาที่จะแชร์"});
refineUI("id", {"shareLang": "Pilih bahasa untuk dibagikan"});
// 💱 환율 안내 문구 (12/26 · 참고용 · 기준일 · 실제 결제는 매장 가격) — ja · zh · zh-TW · ru · fr · de · es · hi · th · id 는 원어민 확인 필요
UI_PIN.push("fxNote", "fxNoteN", "fxOld");
refineUI("ko", {"fxNote": "환산은 참고용이에요 · 환율 {d} 기준 · 실제 결제는 매장 가격(₫) 기준이에요", "fxNoteN": "환산은 참고용이에요 · 실제 결제는 매장 가격(₫) 기준이에요", "fxOld": "(환율이 오래됐어요)"});
refineUI("en", {"fxNote": "Converted amounts are a guide · rate as of {d} · you pay the shop's price in ₫", "fxNoteN": "Converted amounts are a guide · you pay the shop's price in ₫", "fxOld": "(rate may be out of date)"});
refineUI("vi", {"fxNote": "Quy đổi chỉ để tham khảo · tỷ giá ngày {d} · thanh toán theo giá ₫ tại cửa hàng", "fxNoteN": "Quy đổi chỉ để tham khảo · thanh toán theo giá ₫ tại cửa hàng", "fxOld": "(tỷ giá có thể đã cũ)"});
refineUI("ja", {"fxNote": "換算額は目安です · レート {d} 時点 · 実際のお支払いは店舗価格(₫)です", "fxNoteN": "換算額は目安です · 実際のお支払いは店舗価格(₫)です", "fxOld": "(レートが古い可能性があります)"});
refineUI("zh", {"fxNote": "换算金额仅供参考 · 汇率截至 {d} · 实际以门店价格(₫)支付", "fxNoteN": "换算金额仅供参考 · 实际以门店价格(₫)支付", "fxOld": "(汇率可能已过时)"});
refineUI("zh-TW", {"fxNote": "換算金額僅供參考 · 匯率截至 {d} · 實際以店家價格(₫)付款", "fxNoteN": "換算金額僅供參考 · 實際以店家價格(₫)付款", "fxOld": "(匯率可能已過時)"});
refineUI("ru", {"fxNote": "Пересчёт ориентировочный · курс на {d} · оплата по цене салона в ₫", "fxNoteN": "Пересчёт ориентировочный · оплата по цене салона в ₫", "fxOld": "(курс мог устареть)"});
refineUI("fr", {"fxNote": "Conversion indicative · taux du {d} · vous payez le prix du salon en ₫", "fxNoteN": "Conversion indicative · vous payez le prix du salon en ₫", "fxOld": "(taux peut-être dépassé)"});
refineUI("de", {"fxNote": "Umrechnung nur zur Orientierung · Kurs vom {d} · bezahlt wird der Preis im Salon in ₫", "fxNoteN": "Umrechnung nur zur Orientierung · bezahlt wird der Preis im Salon in ₫", "fxOld": "(Kurs evtl. veraltet)"});
refineUI("es", {"fxNote": "Conversión orientativa · tipo de cambio del {d} · se paga el precio del local en ₫", "fxNoteN": "Conversión orientativa · se paga el precio del local en ₫", "fxOld": "(el tipo puede estar desactualizado)"});
refineUI("hi", {"fxNote": "बदली गई राशि सिर्फ़ अंदाज़ा है · दर {d} की · भुगतान दुकान की कीमत (₫) में होगा", "fxNoteN": "बदली गई राशि सिर्फ़ अंदाज़ा है · भुगतान दुकान की कीमत (₫) में होगा", "fxOld": "(दर पुरानी हो सकती है)"});
refineUI("th", {"fxNote": "ราคาแปลงเป็นเพียงค่าประมาณ · อัตราแลกเปลี่ยน ณ {d} · ชำระตามราคาร้าน (₫)", "fxNoteN": "ราคาแปลงเป็นเพียงค่าประมาณ · ชำระตามราคาร้าน (₫)", "fxOld": "(อัตราอาจไม่เป็นปัจจุบัน)"});
refineUI("id", {"fxNote": "Konversi hanya perkiraan · kurs per {d} · pembayaran sesuai harga toko (₫)", "fxNoteN": "Konversi hanya perkiraan · pembayaran sesuai harga toko (₫)", "fxOld": "(kurs mungkin sudah lama)"});

// ⭐ 엉클 강추 배지 (12/27) — 인증업체 배지(certBadge)와 별개 · 새 문구도 '직접 확인' · 시간 · 수량 약속 문구 금지 · 원어민 확인 필요: ja zh zh-TW ru hi th
UI_PIN.push("pickBadge");
refineUI("ko", {"pickBadge": "엉클 강추"});
refineUI("en", {"pickBadge": "Uncle's Pick"});
refineUI("vi", {"pickBadge": "Uncle chọn"});
refineUI("ja", {"pickBadge": "おすすめ"});
refineUI("zh", {"pickBadge": "大叔推荐"});
refineUI("zh-TW", {"pickBadge": "大叔推薦"});
refineUI("ru", {"pickBadge": "Выбор Uncle"});
refineUI("fr", {"pickBadge": "Coup de cœur"});
refineUI("de", {"pickBadge": "Uncle-Tipp"});
refineUI("es", {"pickBadge": "Favorito de Uncle"});
refineUI("hi", {"pickBadge": "अंकल की पसंद"});
refineUI("th", {"pickBadge": "แนะนำโดย Uncle"});
refineUI("id", {"pickBadge": "Pilihan Uncle"});

// 🧩 지원 항목 필터 칩 (12/28 · 조건 필터 4단계) — 원어민 확인 필요: ja zh zh-TW ru hi th id · 시간 · 수량 약속 문구 금지
UI_PIN.push("ft_pickup", "ft_card", "ft_couple", "ft_shower", "ft_kids", "ft_pregnant", "ft_note", "ft_none");
refineUI("ko", {"ft_pickup": "픽업", "ft_card": "카드 결제", "ft_couple": "커플룸", "ft_shower": "샤워", "ft_kids": "어린이", "ft_pregnant": "임산부", "ft_note": "확인된 곳만 보여요 · 정보가 없는 곳은 빠져요", "ft_none": "조건에 맞는 확인된 업체가 아직 없어요"});
refineUI("en", {"ft_pickup": "Pickup", "ft_card": "Cards", "ft_couple": "Couple room", "ft_shower": "Shower", "ft_kids": "Kids", "ft_pregnant": "Pregnancy", "ft_note": "Showing confirmed places only · places without info are left out", "ft_none": "No confirmed places match yet"});
refineUI("vi", {"ft_pickup": "Đưa đón", "ft_card": "Thanh toán thẻ", "ft_couple": "Phòng đôi", "ft_shower": "Phòng tắm", "ft_kids": "Trẻ em", "ft_pregnant": "Bà bầu", "ft_note": "Chỉ hiện nơi đã xác nhận · nơi chưa có thông tin bị ẩn", "ft_none": "Chưa có nơi đã xác nhận phù hợp"});
refineUI("ja", {"ft_pickup": "送迎", "ft_card": "カード払い", "ft_couple": "カップルルーム", "ft_shower": "シャワー", "ft_kids": "お子様", "ft_pregnant": "妊婦さん", "ft_note": "確認できたお店のみ表示 · 情報のないお店は含まれません", "ft_none": "条件に合う確認済みのお店はまだありません"});
refineUI("zh", {"ft_pickup": "接送", "ft_card": "可刷卡", "ft_couple": "双人房", "ft_shower": "淋浴", "ft_kids": "儿童", "ft_pregnant": "孕妇", "ft_note": "仅显示已确认的店铺 · 暂无信息的店铺不显示", "ft_none": "暂时没有符合条件的已确认店铺"});
refineUI("zh-TW", {"ft_pickup": "接送", "ft_card": "可刷卡", "ft_couple": "雙人房", "ft_shower": "淋浴", "ft_kids": "兒童", "ft_pregnant": "孕婦", "ft_note": "僅顯示已確認的店家 · 尚無資訊的店家不顯示", "ft_none": "目前沒有符合條件的已確認店家"});
refineUI("ru", {"ft_pickup": "Трансфер", "ft_card": "Оплата картой", "ft_couple": "Парная комната", "ft_shower": "Душ", "ft_kids": "Для детей", "ft_pregnant": "Для беременных", "ft_note": "Только подтверждённые места · без данных — скрыты", "ft_none": "Подходящих подтверждённых мест пока нет"});
refineUI("fr", {"ft_pickup": "Navette", "ft_card": "Carte bancaire", "ft_couple": "Salle duo", "ft_shower": "Douche", "ft_kids": "Enfants", "ft_pregnant": "Femmes enceintes", "ft_note": "Seuls les lieux confirmés sont affichés · ceux sans info sont exclus", "ft_none": "Aucun lieu confirmé ne correspond pour le moment"});
refineUI("de", {"ft_pickup": "Abholservice", "ft_card": "Kartenzahlung", "ft_couple": "Paarraum", "ft_shower": "Dusche", "ft_kids": "Kinder", "ft_pregnant": "Schwangere", "ft_note": "Nur bestätigte Orte · Orte ohne Angabe fehlen", "ft_none": "Noch keine passenden bestätigten Orte"});
refineUI("es", {"ft_pickup": "Traslado", "ft_card": "Pago con tarjeta", "ft_couple": "Sala de pareja", "ft_shower": "Ducha", "ft_kids": "Niños", "ft_pregnant": "Embarazadas", "ft_note": "Solo lugares confirmados · los que no tienen datos no aparecen", "ft_none": "Aún no hay lugares confirmados que coincidan"});
refineUI("hi", {"ft_pickup": "पिकअप", "ft_card": "कार्ड भुगतान", "ft_couple": "कपल रूम", "ft_shower": "शॉवर", "ft_kids": "बच्चे", "ft_pregnant": "गर्भवती", "ft_note": "सिर्फ़ पुष्ट जगहें दिख रही हैं · जानकारी न होने वाली छूटी हैं", "ft_none": "अभी कोई पुष्ट जगह मेल नहीं खाती"});
refineUI("th", {"ft_pickup": "รับส่ง", "ft_card": "จ่ายบัตร", "ft_couple": "ห้องคู่", "ft_shower": "ห้องอาบน้ำ", "ft_kids": "เด็ก", "ft_pregnant": "คนท้อง", "ft_note": "แสดงเฉพาะร้านที่ยืนยันแล้ว · ร้านที่ยังไม่มีข้อมูลจะไม่แสดง", "ft_none": "ยังไม่มีร้านที่ยืนยันแล้วตรงเงื่อนไข"});
refineUI("id", {"ft_pickup": "Antar-jemput", "ft_card": "Bayar kartu", "ft_couple": "Ruang pasangan", "ft_shower": "Shower", "ft_kids": "Anak", "ft_pregnant": "Ibu hamil", "ft_note": "Hanya tempat terkonfirmasi · tempat tanpa info tidak ditampilkan", "ft_none": "Belum ada tempat terkonfirmasi yang cocok"});

// ✨ 문장으로 찾기 (12/28 · 조건 필터 6단계) — 원어민 확인 필요: ja zh zh-TW ru hi th id · 시간 · 수량 약속 문구 금지
UI_PIN.push("nl_aria", "nl_hint", "nl_found", "nl_undo", "nl_fail", "nl_skip", "nl_ko", "nl_none");
refineUI("ko", {"nl_found": "이렇게 찾았어요", "nl_undo": "원래대로", "nl_fail": "지금은 문장 찾기를 쓸 수 없어요 · 위 검색창으로 찾아 주세요", "nl_skip": "시간 · 가격 · 인원 조건은 아직 읽지 못해요 · 업체에 직접 확인해 주세요", "nl_ko": "한국어 응대", "nl_none": "읽을 수 있는 조건이 없어요 · 도시 · 분야 · 지원 항목을 적어 주세요", "nl_aria": "AI로 문장 검색"});
refineUI("en", {"nl_found": "Here's what I used", "nl_undo": "Reset", "nl_fail": "Sentence search isn't available right now · please use the search box", "nl_skip": "Time, price and party size aren't read yet · please check with the shop", "nl_ko": "Korean-speaking", "nl_none": "No usable conditions found · try a city, type or feature", "nl_aria": "Search with AI"});
refineUI("vi", {"nl_found": "Đã tìm theo", "nl_undo": "Đặt lại", "nl_fail": "Hiện chưa dùng được tìm bằng câu · vui lòng dùng ô tìm kiếm", "nl_skip": "Chưa đọc được giờ, giá, số người · vui lòng hỏi cửa hàng", "nl_ko": "Nói tiếng Hàn", "nl_none": "Không tìm thấy điều kiện · hãy ghi thành phố, loại hình hoặc tiện ích", "nl_aria": "Tìm bằng AI"});
refineUI("ja", {"nl_found": "この条件で探しました", "nl_undo": "元に戻す", "nl_fail": "現在、文章検索は利用できません · 検索欄をご利用ください", "nl_skip": "時間・料金・人数はまだ読み取れません · お店にご確認ください", "nl_ko": "韓国語対応", "nl_none": "読み取れる条件がありません · 都市・種類・設備をご入力ください", "nl_aria": "AIで検索"});
refineUI("zh", {"nl_found": "已按以下条件查找", "nl_undo": "恢复原样", "nl_fail": "暂时无法使用句子搜索 · 请使用搜索框", "nl_skip": "暂时无法识别时间、价格、人数 · 请向店家确认", "nl_ko": "可说韩语", "nl_none": "没有可识别的条件 · 请写明城市、类别或服务", "nl_aria": "用 AI 搜索"});
refineUI("zh-TW", {"nl_found": "已依下列條件搜尋", "nl_undo": "恢復原樣", "nl_fail": "目前無法使用句子搜尋 · 請使用搜尋框", "nl_skip": "暫時無法辨識時間、價格、人數 · 請向店家確認", "nl_ko": "可說韓語", "nl_none": "沒有可辨識的條件 · 請寫明城市、類別或服務", "nl_aria": "用 AI 搜尋"});
refineUI("ru", {"nl_found": "Искали так", "nl_undo": "Сбросить", "nl_fail": "Поиск по фразе сейчас недоступен · воспользуйтесь строкой поиска", "nl_skip": "Время, цену и число гостей пока не учитываем · уточните в салоне", "nl_ko": "По-корейски", "nl_none": "Условия не найдены · укажите город, тип или услугу", "nl_aria": "Искать с помощью ИИ"});
refineUI("fr", {"nl_found": "Critères utilisés", "nl_undo": "Réinitialiser", "nl_fail": "La recherche par phrase est indisponible · utilisez la barre de recherche", "nl_skip": "Heure, prix et nombre de personnes ne sont pas lus · vérifiez auprès du lieu", "nl_ko": "Parle coréen", "nl_none": "Aucun critère trouvé · indiquez ville, type ou service", "nl_aria": "Rechercher avec l'IA"});
refineUI("de", {"nl_found": "So wurde gesucht", "nl_undo": "Zurücksetzen", "nl_fail": "Satzsuche derzeit nicht verfügbar · bitte das Suchfeld nutzen", "nl_skip": "Zeit, Preis und Personenzahl werden noch nicht gelesen · bitte beim Salon nachfragen", "nl_ko": "Spricht Koreanisch", "nl_none": "Keine Kriterien gefunden · Stadt, Art oder Ausstattung angeben", "nl_aria": "Mit KI suchen"});
refineUI("es", {"nl_found": "Así se buscó", "nl_undo": "Restablecer", "nl_fail": "La búsqueda por frase no está disponible · use el cuadro de búsqueda", "nl_skip": "Aún no se leen hora, precio ni personas · consulte con el local", "nl_ko": "Habla coreano", "nl_none": "No se hallaron condiciones · indique ciudad, tipo o servicio", "nl_aria": "Buscar con IA"});
refineUI("hi", {"nl_found": "इन शर्तों से खोजा", "nl_undo": "रीसेट", "nl_fail": "अभी वाक्य से खोज उपलब्ध नहीं है · कृपया खोज बॉक्स इस्तेमाल करें", "nl_skip": "समय, कीमत और लोगों की संख्या अभी नहीं पढ़ी जाती · कृपया दुकान से पूछें", "nl_ko": "कोरियाई बोलते हैं", "nl_none": "कोई शर्त नहीं मिली · शहर, प्रकार या सुविधा लिखें", "nl_aria": "AI से खोजें"});
refineUI("th", {"nl_found": "ค้นหาตามนี้", "nl_undo": "รีเซ็ต", "nl_fail": "ตอนนี้ยังใช้ค้นหาด้วยประโยคไม่ได้ · กรุณาใช้ช่องค้นหา", "nl_skip": "ยังอ่านเวลา ราคา จำนวนคนไม่ได้ · กรุณาสอบถามร้าน", "nl_ko": "พูดภาษาเกาหลี", "nl_none": "ไม่พบเงื่อนไข · ลองระบุเมือง ประเภท หรือบริการ", "nl_aria": "ค้นหาด้วย AI"});
refineUI("id", {"nl_found": "Dicari dengan ini", "nl_undo": "Atur ulang", "nl_fail": "Pencarian kalimat sedang tidak tersedia · silakan gunakan kolom pencarian", "nl_skip": "Waktu, harga, dan jumlah orang belum dibaca · mohon tanyakan ke tempatnya", "nl_ko": "Bisa bahasa Korea", "nl_none": "Tidak ada kondisi yang terbaca · sebutkan kota, jenis, atau fasilitas", "nl_aria": "Cari dengan AI"});
/* 이름 검색에서 결과가 없을 때 · 문장으로 다시 찾기 (nl.js) */
UI_PIN.push("nl_noname", "nl_ask");
refineUI("ko", {"nl_noname": "그 이름의 업체는 찾지 못했어요. 문장으로 다시 찾아볼까요?", "nl_ask": "문장으로 찾기"});
refineUI("en", {"nl_noname": "No shop with that name. Try searching by sentence?", "nl_ask": "Search by sentence"});
refineUI("vi", {"nl_noname": "Không tìm thấy cửa hàng tên này. Thử tìm bằng câu nhé?", "nl_ask": "Tìm bằng câu"});
refineUI("ja", {"nl_noname": "その名前のお店は見つかりませんでした。文章で探してみますか？", "nl_ask": "文章で探す"});
refineUI("zh", {"nl_noname": "没有找到这个名字的店。要试试用一句话来找吗？", "nl_ask": "用句子搜索"});
refineUI("zh-TW", {"nl_noname": "找不到這個名稱的店家。要試試用句子搜尋嗎？", "nl_ask": "用句子搜尋"});
refineUI("ru", {"nl_noname": "Заведение с таким названием не найдено. Попробовать поиск по фразе?", "nl_ask": "Поиск по фразе"});
refineUI("fr", {"nl_noname": "Aucun établissement de ce nom. Essayer une recherche par phrase ?", "nl_ask": "Chercher par phrase"});
refineUI("de", {"nl_noname": "Kein Betrieb mit diesem Namen gefunden. Mit einem Satz suchen?", "nl_ask": "Mit Satz suchen"});
refineUI("es", {"nl_noname": "No encontramos ningún local con ese nombre. ¿Buscar con una frase?", "nl_ask": "Buscar con frase"});
refineUI("hi", {"nl_noname": "इस नाम की कोई दुकान नहीं मिली। वाक्य लिखकर खोजें?", "nl_ask": "वाक्य से खोजें"});
refineUI("th", {"nl_noname": "ไม่พบร้านชื่อนี้ ลองค้นหาด้วยประโยคไหม", "nl_ask": "ค้นหาด้วยประโยค"});
refineUI("id", {"nl_noname": "Tidak ada tempat dengan nama itu. Coba cari dengan kalimat?", "nl_ask": "Cari dengan kalimat"});

/* 첫 화면 검색창: AI 가 찾는 동안에만 보이는 한 줄 · 실패 안내 (12/28 · 시간을 약속하는 말 없음) */
UI_PIN.push("nl_busy", "nl_busy_s", "nl_fail");
refineUI("ko", {"nl_busy": "엉클AI가 찾고 있어요", "nl_fail": "지금은 찾지 못했어요. 다시 시도해 주세요"});
refineUI("en", {"nl_busy": "Uncle AI is searching", "nl_fail": "Couldn't find results right now. Please try again"});
refineUI("vi", {"nl_busy": "Uncle AI đang tìm", "nl_fail": "Hiện chưa tìm được. Vui lòng thử lại"});
refineUI("ja", {"nl_busy": "Uncle AIが探しています", "nl_fail": "今は見つけられませんでした。もう一度お試しください"});
refineUI("zh", {"nl_busy": "Uncle AI 正在查找", "nl_fail": "暂时没能找到，请重试"});
refineUI("zh-TW", {"nl_busy": "Uncle AI 正在搜尋", "nl_fail": "暫時沒能找到，請再試一次"});
refineUI("ru", {"nl_busy": "Uncle AI ищет", "nl_fail": "Сейчас не удалось найти. Попробуйте ещё раз"});
refineUI("fr", {"nl_busy": "Uncle AI cherche", "nl_fail": "Recherche impossible pour le moment. Réessayez"});
refineUI("de", {"nl_busy": "Uncle AI sucht", "nl_fail": "Gerade nicht gefunden. Bitte erneut versuchen"});
refineUI("es", {"nl_busy": "Uncle AI está buscando", "nl_fail": "Ahora no se pudo buscar. Inténtelo de nuevo"});
refineUI("hi", {"nl_busy": "Uncle AI खोज रहा है", "nl_fail": "अभी खोज नहीं हो सकी। कृपया फिर से कोशिश करें"});
refineUI("th", {"nl_busy": "Uncle AI กำลังค้นหา", "nl_fail": "ตอนนี้ค้นหาไม่ได้ กรุณาลองอีกครั้ง"});
refineUI("id", {"nl_busy": "Uncle AI sedang mencari", "nl_fail": "Saat ini tidak dapat mencari. Silakan coba lagi"});
// 좁은 화면용 짧은 안내 (검색창 안 · 입력한 글이 우선일 때)
["en", "vi", "ja", "zh", "zh-TW", "ru", "fr", "de", "es", "hi", "th", "id"].forEach(function (l) { refineUI(l, { "nl_busy_s": "✦ Uncle AI" }); });
refineUI("ko", { "nl_busy_s": "✦ 엉클AI" });

// 🏷️ 다른 이름 줄 (12/28)
UI_PIN.push("akaLbl");
refineUI("ko", {"akaLbl": "다른 이름"});
refineUI("en", {"akaLbl": "Also known as"});
refineUI("vi", {"akaLbl": "Còn gọi là"});
refineUI("ja", {"akaLbl": "別名"});
refineUI("zh", {"akaLbl": "又名"});
refineUI("zh-TW", {"akaLbl": "又稱"});
refineUI("ru", {"akaLbl": "Также известно как"});
refineUI("fr", {"akaLbl": "Aussi appelé"});
refineUI("de", {"akaLbl": "Auch bekannt als"});
refineUI("es", {"akaLbl": "También conocido como"});
refineUI("hi", {"akaLbl": "अन्य नाम"});
refineUI("th", {"akaLbl": "ชื่ออื่น"});
refineUI("id", {"akaLbl": "Nama lain"});

// ⏳ 마지막 예약 시간 안내 (12/29) — {t} = 시간 · 요일 예외는 shop.js 가 이어 붙임
UI_PIN.push("lastBookNote");
refineUI("ko", {"lastBookNote": "마지막 예약 {t}"});
refineUI("en", {"lastBookNote": "Last booking {t}"});
refineUI("vi", {"lastBookNote": "Đặt lịch muộn nhất {t}"});
refineUI("ja", {"lastBookNote": "最終受付 {t}"});
refineUI("zh", {"lastBookNote": "最晚预约 {t}"});
refineUI("zh-TW", {"lastBookNote": "最晚預約 {t}"});
refineUI("ru", {"lastBookNote": "Последняя запись {t}"});
refineUI("fr", {"lastBookNote": "Dernière réservation {t}"});
refineUI("de", {"lastBookNote": "Letzte Buchung {t}"});
refineUI("es", {"lastBookNote": "Última reserva {t}"});
refineUI("hi", {"lastBookNote": "अंतिम बुकिंग {t}"});
refineUI("th", {"lastBookNote": "จองล่าสุด {t}"});
refineUI("id", {"lastBookNote": "Pemesanan terakhir {t}"});

// 📝 상담창: 칸 없이 글로 적는 문의 (안내 글 · 인사 예시 · 빠른 선택 칩 · 양식 글 · 상단 문구) — 13개 언어 · UI_FIXED 에도 넣어 저장해 둔 AI 번역이 덮지 않아요 · 시간을 약속하는 문구 없음
Object.entries({"ko": {"cb_ph2": "희망 날짜 · 시간 · 업체 · 인원을 적어 주세요", "cb_ph2s": "날짜 · 시간 · 업체 · 인원", "cb_ex": "예) {d} 오후 5시, 2명, ○○ 스파 마사지 가능한가요?", "cb_q1": "예약 문의", "cb_q2": "가격 문의", "cb_q3": "위치 문의", "cb_f1": "희망 날짜: \n시간: \n업체: {shop}\n인원: ", "cb_f2": "업체: {shop}\n메뉴: ", "cb_f3": "업체: {shop}\n궁금한 점: ", "cb_subS": "최근 30일 첫 답장까지 중간 {n}분", "cb_subSH": "최근 30일 첫 답장까지 중간 {n}시간", "cb_sub2": "남겨 주신 메시지를 확인한 뒤 답해 드려요", "cb_fill": "빈칸에 내용을 적어 주세요"}, "en": {"cb_ph2": "Tell us your date, time, shop and guests", "cb_ph2s": "Date · time · shop · guests", "cb_ex": "e.g. {d}, 5 PM, 2 people, massage at ○○ Spa?", "cb_q1": "Booking", "cb_q2": "Prices", "cb_q3": "Location", "cb_f1": "Date: \nTime: \nShop: {shop}\nGuests: ", "cb_f2": "Shop: {shop}\nTreatment: ", "cb_f3": "Shop: {shop}\nQuestion: ", "cb_subS": "Median first reply, last 30 days: {n} min", "cb_subSH": "Median first reply, last 30 days: {n} h", "cb_sub2": "Leave a message and we'll reply after reading it", "cb_fill": "Please fill in the blanks"}, "vi": {"cb_ph2": "Nhập ngày, giờ, cơ sở và số người", "cb_ph2s": "Ngày · giờ · cơ sở · số người", "cb_ex": "VD: {d}, 5 giờ chiều, 2 người, massage tại ○○ Spa được không?", "cb_q1": "Đặt lịch", "cb_q2": "Hỏi giá", "cb_q3": "Địa điểm", "cb_f1": "Ngày: \nGiờ: \nCơ sở: {shop}\nSố người: ", "cb_f2": "Cơ sở: {shop}\nDịch vụ: ", "cb_f3": "Cơ sở: {shop}\nCâu hỏi: ", "cb_subS": "Phản hồi đầu tiên 30 ngày qua: trung vị {n} phút", "cb_subSH": "Phản hồi đầu tiên 30 ngày qua: trung vị {n} giờ", "cb_sub2": "Hãy để lại tin nhắn, chúng tôi sẽ xem và trả lời", "cb_fill": "Vui lòng điền phần còn trống"}, "ja": {"cb_ph2": "希望の日付・時間・店名・人数をご記入ください", "cb_ph2s": "日付・時間・店名・人数", "cb_ex": "例）{d} 17時、2名、○○スパのマッサージは可能ですか？", "cb_q1": "予約の相談", "cb_q2": "料金の相談", "cb_q3": "場所の相談", "cb_f1": "希望日：\n時間：\n店名：{shop}\n人数：", "cb_f2": "店名：{shop}\nメニュー：", "cb_f3": "店名：{shop}\nご質問：", "cb_subS": "直近30日の最初の返信まで 中央値{n}分", "cb_subSH": "直近30日の最初の返信まで 中央値{n}時間", "cb_sub2": "メッセージを確認のうえ、ご返信します", "cb_fill": "空欄にご記入ください"}, "zh": {"cb_ph2": "请填写希望日期、时间、店铺和人数", "cb_ph2s": "日期 · 时间 · 店铺 · 人数", "cb_ex": "例：{d} 下午5点，2位，○○水疗按摩可以吗？", "cb_q1": "预约咨询", "cb_q2": "价格咨询", "cb_q3": "位置咨询", "cb_f1": "希望日期：\n时间：\n店铺：{shop}\n人数：", "cb_f2": "店铺：{shop}\n项目：", "cb_f3": "店铺：{shop}\n问题：", "cb_subS": "近30天首次回复用时 中位数 {n} 分钟", "cb_subSH": "近30天首次回复用时 中位数 {n} 小时", "cb_sub2": "留言后，我们确认后会回复您", "cb_fill": "请填写空白处"}, "zh-TW": {"cb_ph2": "請填寫希望日期、時間、店家和人數", "cb_ph2s": "日期 · 時間 · 店家 · 人數", "cb_ex": "例：{d} 下午5點，2位，○○ SPA 可以按摩嗎？", "cb_q1": "預約諮詢", "cb_q2": "價格諮詢", "cb_q3": "位置諮詢", "cb_f1": "希望日期：\n時間：\n店家：{shop}\n人數：", "cb_f2": "店家：{shop}\n項目：", "cb_f3": "店家：{shop}\n問題：", "cb_subS": "近30天首次回覆時間 中位數 {n} 分鐘", "cb_subSH": "近30天首次回覆時間 中位數 {n} 小時", "cb_sub2": "留言後，我們確認後會回覆您", "cb_fill": "請填寫空白處"}, "ru": {"cb_ph2": "Укажите дату, время, салон и число гостей", "cb_ph2s": "Дата · время · салон · гости", "cb_ex": "Напр.: {d}, 17:00, 2 человека, массаж в ○○ Spa?", "cb_q1": "Запись", "cb_q2": "Цены", "cb_q3": "Адрес", "cb_f1": "Дата: \nВремя: \nСалон: {shop}\nГостей: ", "cb_f2": "Салон: {shop}\nУслуга: ", "cb_f3": "Салон: {shop}\nВопрос: ", "cb_subS": "Первый ответ за 30 дней: медиана {n} мин", "cb_subSH": "Первый ответ за 30 дней: медиана {n} ч", "cb_sub2": "Оставьте сообщение — мы прочитаем и ответим", "cb_fill": "Заполните пустые поля"}, "fr": {"cb_ph2": "Indiquez date, heure, lieu et nombre de personnes", "cb_ph2s": "Date · heure · lieu · personnes", "cb_ex": "Ex. : {d}, 17 h, 2 personnes, massage chez ○○ Spa ?", "cb_q1": "Réservation", "cb_q2": "Tarifs", "cb_q3": "Adresse", "cb_f1": "Date : \nHeure : \nLieu : {shop}\nPersonnes : ", "cb_f2": "Lieu : {shop}\nSoin : ", "cb_f3": "Lieu : {shop}\nQuestion : ", "cb_subS": "Première réponse sur 30 jours : médiane {n} min", "cb_subSH": "Première réponse sur 30 jours : médiane {n} h", "cb_sub2": "Laissez un message, nous répondrons après l'avoir lu", "cb_fill": "Veuillez compléter les champs vides"}, "de": {"cb_ph2": "Datum, Uhrzeit, Salon und Personenzahl angeben", "cb_ph2s": "Datum · Uhrzeit · Salon · Personen", "cb_ex": "z. B. {d}, 17 Uhr, 2 Personen, Massage im ○○ Spa?", "cb_q1": "Buchung", "cb_q2": "Preise", "cb_q3": "Lage", "cb_f1": "Datum: \nUhrzeit: \nSalon: {shop}\nPersonen: ", "cb_f2": "Salon: {shop}\nBehandlung: ", "cb_f3": "Salon: {shop}\nFrage: ", "cb_subS": "Erste Antwort, letzte 30 Tage: Median {n} Min.", "cb_subSH": "Erste Antwort, letzte 30 Tage: Median {n} Std.", "cb_sub2": "Hinterlassen Sie eine Nachricht, wir antworten nach dem Lesen", "cb_fill": "Bitte füllen Sie die leeren Felder aus"}, "es": {"cb_ph2": "Indique fecha, hora, local y número de personas", "cb_ph2s": "Fecha · hora · local · personas", "cb_ex": "Ej.: {d}, 17:00, 2 personas, ¿masaje en ○○ Spa?", "cb_q1": "Reserva", "cb_q2": "Precios", "cb_q3": "Ubicación", "cb_f1": "Fecha: \nHora: \nLocal: {shop}\nPersonas: ", "cb_f2": "Local: {shop}\nServicio: ", "cb_f3": "Local: {shop}\nPregunta: ", "cb_subS": "Primera respuesta en 30 días: mediana de {n} min", "cb_subSH": "Primera respuesta en 30 días: mediana de {n} h", "cb_sub2": "Deje un mensaje y le responderemos tras leerlo", "cb_fill": "Complete los campos vacíos"}, "hi": {"cb_ph2": "तारीख, समय, दुकान और लोगों की संख्या लिखें", "cb_ph2s": "तारीख · समय · दुकान · लोग", "cb_ex": "जैसे: {d}, शाम 5 बजे, 2 लोग, ○○ स्पा में मसाज?", "cb_q1": "बुकिंग", "cb_q2": "कीमत", "cb_q3": "स्थान", "cb_f1": "तारीख: \nसमय: \nदुकान: {shop}\nलोग: ", "cb_f2": "दुकान: {shop}\nसेवा: ", "cb_f3": "दुकान: {shop}\nसवाल: ", "cb_subS": "पिछले 30 दिनों में पहले जवाब का माध्य समय: {n} मिनट", "cb_subSH": "पिछले 30 दिनों में पहले जवाब का माध्य समय: {n} घंटे", "cb_sub2": "संदेश छोड़ें, पढ़ने के बाद हम जवाब देंगे", "cb_fill": "खाली जगह भरें"}, "th": {"cb_ph2": "ระบุวันที่ เวลา ร้าน และจำนวนคน", "cb_ph2s": "วันที่ · เวลา · ร้าน · จำนวนคน", "cb_ex": "เช่น {d} ห้าโมงเย็น 2 ท่าน นวดที่ ○○ สปา ได้ไหม", "cb_q1": "จอง", "cb_q2": "ราคา", "cb_q3": "ที่ตั้ง", "cb_f1": "วันที่: \nเวลา: \nร้าน: {shop}\nจำนวนคน: ", "cb_f2": "ร้าน: {shop}\nบริการ: ", "cb_f3": "ร้าน: {shop}\nคำถาม: ", "cb_subS": "การตอบครั้งแรกใน 30 วัน: มัธยฐาน {n} นาที", "cb_subSH": "การตอบครั้งแรกใน 30 วัน: มัธยฐาน {n} ชั่วโมง", "cb_sub2": "ฝากข้อความไว้ เราจะตรวจสอบแล้วตอบกลับ", "cb_fill": "กรุณากรอกช่องว่าง"}, "id": {"cb_ph2": "Tulis tanggal, jam, toko, dan jumlah orang", "cb_ph2s": "Tanggal · jam · toko · orang", "cb_ex": "Contoh: {d}, jam 17.00, 2 orang, pijat di ○○ Spa?", "cb_q1": "Reservasi", "cb_q2": "Harga", "cb_q3": "Lokasi", "cb_f1": "Tanggal: \nJam: \nToko: {shop}\nJumlah orang: ", "cb_f2": "Toko: {shop}\nLayanan: ", "cb_f3": "Toko: {shop}\nPertanyaan: ", "cb_subS": "Balasan pertama 30 hari terakhir: median {n} menit", "cb_subSH": "Balasan pertama 30 hari terakhir: median {n} jam", "cb_sub2": "Tinggalkan pesan, kami balas setelah membacanya", "cb_fill": "Mohon isi bagian yang kosong"}}).forEach(function (e) { Object.assign(UI[e[0]] || (UI[e[0]] = {}), e[1]); Object.assign(UI_FIXED[e[0]] || (UI_FIXED[e[0]] = {}), e[1]); });
// 🔕 업체별 '사이트 예약 받기' 끔 안내 (13개 언어 · 시간 약속 없음)
refineUI("ko", {"bookOffNote": "이 업체는 상담 후 예약이 확정돼요."});
refineUI("en", {"bookOffNote": "Bookings at this shop are confirmed through a chat with us."});
refineUI("vi", {"bookOffNote": "Lịch hẹn tại cơ sở này được xác nhận sau khi trao đổi với chúng tôi."});
refineUI("ja", {"bookOffNote": "このお店のご予約は、ご相談のうえで確定します。"});
refineUI("zh", {"bookOffNote": "这家店的预约需经咨询后确认。"});
refineUI("zh-TW", {"bookOffNote": "這間店的預約需經諮詢後確認。"});
refineUI("ru", {"bookOffNote": "Бронь в этом заведении подтверждается после общения с нами в чате."});
refineUI("fr", {"bookOffNote": "La réservation dans cet établissement est confirmée après échange avec nous."});
refineUI("de", {"bookOffNote": "Bei diesem Betrieb wird die Buchung nach einer Beratung bestätigt."});
refineUI("es", {"bookOffNote": "La reserva en este local se confirma tras hablar con nosotros."});
refineUI("hi", {"bookOffNote": "इस दुकान की बुकिंग हमसे बात करने के बाद पक्की होती है।"});
refineUI("th", {"bookOffNote": "ร้านนี้ยืนยันการจองหลังจากพูดคุยกับเรา"});
refineUI("id", {"bookOffNote": "Reservasi di tempat ini dikonfirmasi setelah berkonsultasi dengan kami."});
// ⭐ 별점 출처 표시 (구글 · 엉클데이 후기는 따로 보여 줘요 · 13개 언어)
refineUI("ko", {"rvSrcG": "구글", "rvSrcU": "엉클데이 후기", "rvSrcUs": "엉클"});
refineUI("en", {"rvSrcG": "Google", "rvSrcU": "Uncle Day reviews", "rvSrcUs": "Uncle"});
refineUI("vi", {"rvSrcG": "Google", "rvSrcU": "Đánh giá Uncle Day", "rvSrcUs": "Uncle"});
refineUI("ja", {"rvSrcG": "Google", "rvSrcU": "Uncle Day のレビュー", "rvSrcUs": "Uncle"});
refineUI("zh", {"rvSrcG": "谷歌", "rvSrcU": "Uncle Day 评价", "rvSrcUs": "Uncle"});
refineUI("zh-TW", {"rvSrcG": "Google", "rvSrcU": "Uncle Day 評價", "rvSrcUs": "Uncle"});
refineUI("ru", {"rvSrcG": "Google", "rvSrcU": "Отзывы Uncle Day", "rvSrcUs": "Uncle"});
refineUI("fr", {"rvSrcG": "Google", "rvSrcU": "Avis Uncle Day", "rvSrcUs": "Uncle"});
refineUI("de", {"rvSrcG": "Google", "rvSrcU": "Uncle Day Bewertungen", "rvSrcUs": "Uncle"});
refineUI("es", {"rvSrcG": "Google", "rvSrcU": "Reseñas de Uncle Day", "rvSrcUs": "Uncle"});
refineUI("hi", {"rvSrcG": "Google", "rvSrcU": "Uncle Day समीक्षाएँ", "rvSrcUs": "Uncle"});
refineUI("th", {"rvSrcG": "Google", "rvSrcU": "รีวิว Uncle Day", "rvSrcUs": "Uncle"});
refineUI("id", {"rvSrcG": "Google", "rvSrcU": "Ulasan Uncle Day", "rvSrcUs": "Uncle"});

// 📋 주소 칸 복사 (업체 상세 '한눈에 보기') · 12/31 · 13개 언어
Object.entries({
  "ko": { addrCopy: "주소 복사", addrCopied: "주소를 복사했어요", addrCopyFail: "복사하지 못했어요. 주소를 길게 눌러 복사해 주세요" },
  "en": { addrCopy: "Copy address", addrCopied: "Address copied", addrCopyFail: "Couldn't copy. Press and hold the address to copy it." },
  "vi": { addrCopy: "Sao chép địa chỉ", addrCopied: "Đã sao chép địa chỉ", addrCopyFail: "Không sao chép được. Hãy nhấn giữ địa chỉ để sao chép." },
  "ja": { addrCopy: "住所をコピー", addrCopied: "住所をコピーしました", addrCopyFail: "コピーできませんでした。住所を長押ししてコピーしてください" },
  "zh": { addrCopy: "复制地址", addrCopied: "已复制地址", addrCopyFail: "复制失败，请长按地址进行复制" },
  "zh-TW": { addrCopy: "複製地址", addrCopied: "已複製地址", addrCopyFail: "複製失敗，請長按地址進行複製" },
  "ru": { addrCopy: "Скопировать адрес", addrCopied: "Адрес скопирован", addrCopyFail: "Не удалось скопировать. Зажмите адрес, чтобы скопировать его." },
  "fr": { addrCopy: "Copier l’adresse", addrCopied: "Adresse copiée", addrCopyFail: "Copie impossible. Maintenez l’adresse appuyée pour la copier." },
  "de": { addrCopy: "Adresse kopieren", addrCopied: "Adresse kopiert", addrCopyFail: "Kopieren nicht möglich. Halten Sie die Adresse gedrückt, um sie zu kopieren." },
  "es": { addrCopy: "Copiar dirección", addrCopied: "Dirección copiada", addrCopyFail: "No se pudo copiar. Mantenga pulsada la dirección para copiarla." },
  "hi": { addrCopy: "पता कॉपी करें", addrCopied: "पता कॉपी हो गया", addrCopyFail: "कॉपी नहीं हो सका। पते को देर तक दबाकर कॉपी करें।" },
  "th": { addrCopy: "คัดลอกที่อยู่", addrCopied: "คัดลอกที่อยู่แล้ว", addrCopyFail: "คัดลอกไม่สำเร็จ กดที่อยู่ค้างไว้เพื่อคัดลอก" },
  "id": { addrCopy: "Salin alamat", addrCopied: "Alamat disalin", addrCopyFail: "Gagal menyalin. Tekan lama alamat untuk menyalinnya." },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 📲 예약 폼 '연락받을 앱' (12/31 · 13개 언어 · 시간 약속 문구 없음)
Object.entries({
  "ko": { fApp: "연락받을 앱", fAppPick: "앱 선택", errAppPick: "연락받을 앱을 골라 주세요", errAppEmpty: "선택한 앱의 ID나 번호를 입력해 주세요", errPhone: "번호는 국가번호를 포함해 숫자로 적어 주세요 (예: +82 10 1234 5678)", errTg: "텔레그램 아이디는 영문·숫자·_ 5자 이상으로 적어 주세요 (예: @username)", errLink: "프로필 링크를 https:// 로 시작하게 적어 주세요", errSpace: "ID에는 띄어쓰기를 넣지 말아 주세요", appNote: "선택한 앱으로 연락드려요" },
  "en": { fApp: "App for contact", fAppPick: "Choose app", errAppPick: "Please choose an app for contact", errAppEmpty: "Please enter your ID or number for that app", errPhone: "Enter the number with country code (e.g. +82 10 1234 5678)", errTg: "Telegram username: 5+ letters, numbers or _ (e.g. @username)", errLink: "Enter the profile link starting with https://", errSpace: "Please remove spaces from the ID", appNote: "We'll contact you through the app you chose" },
  "vi": { fApp: "Ứng dụng liên hệ", fAppPick: "Chọn ứng dụng", errAppPick: "Vui lòng chọn ứng dụng để liên hệ", errAppEmpty: "Vui lòng nhập ID hoặc số điện thoại của ứng dụng đã chọn", errPhone: "Nhập số điện thoại kèm mã quốc gia (vd: +84 90 123 4567)", errTg: "Tên Telegram: từ 5 ký tự chữ, số hoặc _ (vd: @username)", errLink: "Nhập liên kết hồ sơ bắt đầu bằng https://", errSpace: "ID không được có khoảng trắng", appNote: "Chúng tôi sẽ liên hệ qua ứng dụng bạn đã chọn" },
  "ja": { fApp: "連絡を受けるアプリ", fAppPick: "アプリを選ぶ", errAppPick: "連絡を受けるアプリを選んでください", errAppEmpty: "選んだアプリのIDまたは番号を入力してください", errPhone: "国番号つきの番号を入力してください（例: +82 10 1234 5678）", errTg: "Telegramのユーザー名は英数字と_で5文字以上（例: @username）", errLink: "https:// で始まるプロフィールのリンクを入力してください", errSpace: "IDにスペースは入れないでください", appNote: "選んでいただいたアプリでご連絡します" },
  "zh": { fApp: "联系用应用", fAppPick: "选择应用", errAppPick: "请选择联系用的应用", errAppEmpty: "请输入所选应用的账号或号码", errPhone: "请输入含国家区号的号码（如 +82 10 1234 5678）", errTg: "Telegram 用户名需5个以上字母、数字或_（如 @username）", errLink: "请输入以 https:// 开头的主页链接", errSpace: "ID 中不能有空格", appNote: "我们将通过您选择的应用联系您" },
  "zh-TW": { fApp: "聯絡用應用程式", fAppPick: "選擇應用程式", errAppPick: "請選擇聯絡用的應用程式", errAppEmpty: "請輸入所選應用程式的帳號或號碼", errPhone: "請輸入含國碼的號碼（例：+82 10 1234 5678）", errTg: "Telegram 使用者名稱需5個以上英數字或 _（例：@username）", errLink: "請輸入以 https:// 開頭的個人檔案連結", errSpace: "ID 中不能有空格", appNote: "我們將透過您選擇的應用程式聯絡您" },
  "ru": { fApp: "Приложение для связи", fAppPick: "Выбрать", errAppPick: "Выберите приложение для связи", errAppEmpty: "Введите ID или номер для выбранного приложения", errPhone: "Укажите номер с кодом страны (например, +82 10 1234 5678)", errTg: "Имя Telegram: от 5 букв, цифр или _ (например, @username)", errLink: "Введите ссылку на профиль, начинающуюся с https://", errSpace: "В ID не должно быть пробелов", appNote: "Мы свяжемся с вами через выбранное приложение" },
  "fr": { fApp: "Application de contact", fAppPick: "Choisir", errAppPick: "Choisissez une application de contact", errAppEmpty: "Saisissez votre identifiant ou numéro pour cette application", errPhone: "Saisissez le numéro avec l’indicatif du pays (ex. +82 10 1234 5678)", errTg: "Nom Telegram : 5 caractères minimum (lettres, chiffres, _), ex. @username", errLink: "Saisissez le lien du profil commençant par https://", errSpace: "L’identifiant ne doit pas contenir d’espaces", appNote: "Nous vous contacterons via l’application choisie" },
  "de": { fApp: "Kontakt-App", fAppPick: "App wählen", errAppPick: "Bitte wählen Sie eine Kontakt-App", errAppEmpty: "Bitte geben Sie Ihre ID oder Nummer für diese App ein", errPhone: "Nummer mit Ländervorwahl eingeben (z. B. +82 10 1234 5678)", errTg: "Telegram-Name: mind. 5 Zeichen (Buchstaben, Zahlen, _), z. B. @username", errLink: "Profillink mit https:// am Anfang eingeben", errSpace: "Die ID darf keine Leerzeichen enthalten", appNote: "Wir melden uns über die gewählte App" },
  "es": { fApp: "App de contacto", fAppPick: "Elegir app", errAppPick: "Elija una aplicación de contacto", errAppEmpty: "Escriba su ID o número de esa aplicación", errPhone: "Escriba el número con prefijo de país (p. ej., +82 10 1234 5678)", errTg: "Usuario de Telegram: mínimo 5 letras, números o _ (p. ej., @username)", errLink: "Escriba el enlace del perfil que empiece por https://", errSpace: "El ID no puede tener espacios", appNote: "Le contactaremos por la app que eligió" },
  "hi": { fApp: "संपर्क ऐप", fAppPick: "ऐप चुनें", errAppPick: "संपर्क के लिए ऐप चुनें", errAppEmpty: "चुने गए ऐप की ID या नंबर लिखें", errPhone: "देश कोड के साथ नंबर लिखें (जैसे +82 10 1234 5678)", errTg: "Telegram यूज़रनेम: कम से कम 5 अक्षर, अंक या _ (जैसे @username)", errLink: "https:// से शुरू होने वाला प्रोफ़ाइल लिंक लिखें", errSpace: "ID में स्पेस न डालें", appNote: "हम आपके चुने ऐप पर संपर्क करेंगे" },
  "th": { fApp: "แอปสำหรับติดต่อ", fAppPick: "เลือกแอป", errAppPick: "กรุณาเลือกแอปสำหรับติดต่อ", errAppEmpty: "กรุณากรอก ID หรือเบอร์ของแอปที่เลือก", errPhone: "กรอกเบอร์พร้อมรหัสประเทศ (เช่น +82 10 1234 5678)", errTg: "ชื่อ Telegram: ตัวอักษร ตัวเลข หรือ _ อย่างน้อย 5 ตัว (เช่น @username)", errLink: "กรอกลิงก์โปรไฟล์ที่ขึ้นต้นด้วย https://", errSpace: "ID ต้องไม่มีช่องว่าง", appNote: "เราจะติดต่อทางแอปที่คุณเลือก" },
  "id": { fApp: "Aplikasi kontak", fAppPick: "Pilih aplikasi", errAppPick: "Pilih aplikasi untuk dihubungi", errAppEmpty: "Isi ID atau nomor untuk aplikasi itu", errPhone: "Isi nomor dengan kode negara (mis. +82 10 1234 5678)", errTg: "Username Telegram: minimal 5 huruf, angka, atau _ (mis. @username)", errLink: "Isi tautan profil yang diawali https://", errSpace: "ID tidak boleh mengandung spasi", appNote: "Kami akan menghubungi lewat aplikasi pilihan Anda" },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 🌐 번역 준비 중 안내 (시술 기록 · 가게 메모 번역이 안 됐을 때 원문 아래에 작게) — 13개 언어 · UI_FIXED 에도 넣어요
Object.entries({
  "ko": { trPending: "번역을 준비 중이에요 · 지금은 원문이 보여요" },
  "en": { trPending: "Translation is being prepared · showing the original for now" },
  "vi": { trPending: "Bản dịch đang được chuẩn bị · tạm hiển thị bản gốc" },
  "ja": { trPending: "翻訳を準備中です · 今は原文を表示しています" },
  "zh": { trPending: "翻译准备中 · 目前显示原文" },
  "zh-TW": { trPending: "翻譯準備中 · 目前顯示原文" },
  "ru": { trPending: "Перевод готовится · пока показан оригинал" },
  "fr": { trPending: "Traduction en préparation · texte d’origine affiché" },
  "de": { trPending: "Übersetzung in Vorbereitung · vorerst Originaltext" },
  "es": { trPending: "Traducción en preparación · se muestra el original" },
  "hi": { trPending: "अनुवाद तैयार हो रहा है · अभी मूल पाठ दिख रहा है" },
  "th": { trPending: "กำลังเตรียมคำแปล · ตอนนี้แสดงต้นฉบับ" },
  "id": { trPending: "Terjemahan sedang disiapkan · sementara tampil teks asli" },
}).forEach(([l, v]) => { Object.assign(UI[l] || (UI[l] = {}), v); Object.assign(UI_FIXED[l] || (UI_FIXED[l] = {}), v); });
// 💱 여행자 정보 › 환전소 (1/3) — 13개 언어 · 가게 이름 · 주소는 원문 그대로 · 기사님께 드리는 베트남어 문장은 모든 언어에서 같아요 (번역 안 함) · 원어민 확인 필요
UI_PIN.push("exBack", "exTitle", "exSub", "exNote", "exLaw", "exLabCity", "exLabArea", "exLabKind", "exAll", "exKBank", "exKGold", "exKAir", "exKOther", "exList", "exMap", "exNear", "exLocOff", "exCount", "exDist", "exHours", "exHoursUnk", "exCur", "exCurUnk", "exLvReview", "exLvUncle", "exLvRate", "exWarnLbl", "exRateAt", "exSrcV", "exSrcS", "exRateOld", "exRUsd", "exRKrw", "exShow", "exGmap", "exTaxiTitle", "exCopy", "exCopied", "exCopyFail", "exClose", "exEmpty", "exMapNote", "exMapFail", "exLoadErr", "exChkH", "exC1T", "exC1", "exC2T", "exC2", "exC3T", "exC3", "exFoot", "exShowAria", "exNoAddr");
refineUI("ko", {"exBack": "여행자 정보", "exTitle": "환전소", "exSub": "도시와 동네를 고르면 환전소 위치 · 영업시간 · 받는 통화를 보여 드려요.", "exNote": "환율 · 영업시간은 바뀔 수 있어요. 방문 전 확인해 주세요.", "exLaw": "베트남은 2026년 2월부터 허가받지 않은 곳의 외화 거래에 과태료를 정했어요(베트남 정부 포털 기준). 방문 전에 영업 여부를 확인해 주세요.", "exLabCity": "도시", "exLabArea": "동네", "exLabKind": "종류", "exAll": "전체", "exKBank": "은행", "exKGold": "금은방", "exKAir": "공항", "exKOther": "기타", "exList": "목록", "exMap": "지도", "exNear": "📍 내 위치에서 가까운 순", "exLocOff": "위치를 사용할 수 없어요. 브라우저의 위치 권한을 확인해 주세요.", "exCount": "{n}곳", "exDist": "내 위치에서 {d}", "exHours": "영업시간", "exHoursUnk": "영업시간은 방문 전에 확인해 주세요", "exCur": "받는 통화", "exCurUnk": "받는 통화는 방문 전에 확인해 주세요", "exLvReview": "후기 기준 · 방문 전 확인", "exLvUncle": "엉클 확인", "exLvRate": "시세 확인", "exWarnLbl": "주의", "exRateAt": "{t} 기준 · {s} · 참고용", "exSrcV": "업체 제공", "exSrcS": "엉클데이 확인", "exRateOld": "어제 시세", "exRUsd": "100달러", "exRKrw": "5만원", "exShow": "기사님께 보여주기", "exGmap": "구글 지도", "exTaxiTitle": "기사님께 보여 주세요", "exCopy": "주소 복사", "exCopied": "복사했어요", "exCopyFail": "복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.", "exClose": "닫기", "exEmpty": "조건에 맞는 환전소가 아직 없어요.", "exMapNote": "위치 좌표가 없는 곳은 지도에 나오지 않아요. 목록에서 확인해 주세요.", "exMapFail": "지도를 불러오지 못했어요. 목록에서 확인해 주세요.", "exLoadErr": "환전소 정보를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요.", "exChkH": "환전 전에 확인할 것", "exC1T": "지폐 상태", "exC1": "새 100달러 지폐일수록 받아 주는 곳이 많아요. 접히거나 낙서가 있으면 낮게 쳐 주거나 거절할 수 있어요.", "exC2T": "공항과 소액", "exC2": "공항은 시내보다 환율이 낮은 편이에요. 공항에서는 택시비 · 첫 식사 정도의 소액만 바꾸는 방법이 있어요.", "exC3T": "받은 뒤 바로 확인", "exC3": "그 자리에서 금액과 장수를 세어 확인해 주세요. 영수증이 없는 곳도 있어요.", "exFoot": "후기와 공개 자료를 바탕으로 엉클데이가 정리했어요. 직접 확인한 곳에는 '엉클 확인'이 붙어요.", "exShowAria": "{name} · 기사님께 보여주기", "exNoAddr": "주소가 없어요"});
refineUI("en", {"exBack": "Travel info", "exTitle": "Currency exchange", "exSub": "Pick a city and a neighborhood to see exchange shops, opening hours and the currencies they take.", "exNote": "Rates and opening hours can change. Please check before you go.", "exLaw": "Since February 2026, Vietnam fines foreign-currency trading at places without a license (per the Vietnamese government portal). Please check that a shop is open and authorized before you go.", "exLabCity": "City", "exLabArea": "Area", "exLabKind": "Type", "exAll": "All", "exKBank": "Banks", "exKGold": "Gold shops", "exKAir": "Airport", "exKOther": "Other", "exList": "List", "exMap": "Map", "exNear": "📍 Nearest to me", "exLocOff": "Location is not available. Please check your browser's location permission.", "exCount": "{n} places", "exDist": "{d} from you", "exHours": "Opening hours", "exHoursUnk": "Please check the opening hours before you go", "exCur": "Currencies accepted", "exCurUnk": "Please check which currencies they accept", "exLvReview": "Based on reviews · check before you go", "exLvUncle": "Checked by Uncle Day", "exLvRate": "Rate checked", "exWarnLbl": "Note", "exRateAt": "As of {t} · {s} · for reference", "exSrcV": "Shared by the shop", "exSrcS": "Checked by Uncle Day", "exRateOld": "Yesterday's rate", "exRUsd": "USD 100", "exRKrw": "KRW 50,000", "exShow": "Show to driver", "exGmap": "Google Maps", "exTaxiTitle": "Please show this to your driver", "exCopy": "Copy address", "exCopied": "Copied", "exCopyFail": "Could not copy. Press and hold the address to copy it.", "exClose": "Close", "exEmpty": "No exchange shops match yet.", "exMapNote": "Places without coordinates do not appear on the map. Please use the list.", "exMapFail": "The map could not be loaded. Please use the list.", "exLoadErr": "Could not load exchange shops. Please try again in a moment.", "exChkH": "Before you exchange", "exC1T": "Condition of bills", "exC1": "New US$100 bills are accepted at more places. Folded or marked bills may get a lower rate or be refused.", "exC2T": "Airports and small amounts", "exC2": "Airport rates are usually lower than in the city. At the airport, you can exchange just a small amount, such as for a taxi and a first meal.", "exC3T": "Check right away", "exC3": "Count the amount and the number of bills on the spot. Some places do not give receipts.", "exFoot": "Compiled by Uncle Day from reviews and public information. Places we checked ourselves are marked 'Checked by Uncle Day'.", "exShowAria": "{name} · Show to driver", "exNoAddr": "No address"});
refineUI("vi", {"exBack": "Thông tin du lịch", "exTitle": "Đổi tiền", "exSub": "Chọn thành phố và khu vực để xem tiệm đổi tiền, giờ mở cửa và loại tiền họ nhận.", "exNote": "Tỷ giá và giờ mở cửa có thể thay đổi. Vui lòng kiểm tra trước khi đến.", "exLaw": "Từ tháng 2/2026, Việt Nam phạt giao dịch ngoại tệ tại nơi không được cấp phép (theo cổng thông tin Chính phủ). Vui lòng kiểm tra cửa hàng có mở cửa và được phép hoạt động trước khi đến.", "exLabCity": "Thành phố", "exLabArea": "Khu vực", "exLabKind": "Loại", "exAll": "Tất cả", "exKBank": "Ngân hàng", "exKGold": "Tiệm vàng", "exKAir": "Sân bay", "exKOther": "Khác", "exList": "Danh sách", "exMap": "Bản đồ", "exNear": "📍 Gần tôi nhất", "exLocOff": "Không dùng được vị trí. Vui lòng kiểm tra quyền vị trí của trình duyệt.", "exCount": "{n} nơi", "exDist": "Cách bạn {d}", "exHours": "Giờ mở cửa", "exHoursUnk": "Vui lòng kiểm tra giờ mở cửa trước khi đến", "exCur": "Loại tiền nhận", "exCurUnk": "Vui lòng kiểm tra loại tiền nhận trước khi đến", "exLvReview": "Theo đánh giá · kiểm tra trước khi đến", "exLvUncle": "Uncle Day đã kiểm tra", "exLvRate": "Đã kiểm tra tỷ giá", "exWarnLbl": "Lưu ý", "exRateAt": "Tính đến {t} · {s} · tham khảo", "exSrcV": "Do cửa hàng cung cấp", "exSrcS": "Uncle Day kiểm tra", "exRateOld": "Tỷ giá hôm qua", "exRUsd": "100 USD", "exRKrw": "50.000 KRW", "exShow": "Đưa cho tài xế xem", "exGmap": "Google Maps", "exTaxiTitle": "Vui lòng đưa cho tài xế xem", "exCopy": "Sao chép địa chỉ", "exCopied": "Đã sao chép", "exCopyFail": "Không sao chép được. Hãy nhấn giữ địa chỉ để sao chép.", "exClose": "Đóng", "exEmpty": "Chưa có tiệm đổi tiền phù hợp.", "exMapNote": "Nơi chưa có tọa độ sẽ không hiện trên bản đồ. Vui lòng xem trong danh sách.", "exMapFail": "Không tải được bản đồ. Vui lòng xem trong danh sách.", "exLoadErr": "Không tải được thông tin tiệm đổi tiền. Vui lòng thử lại sau.", "exChkH": "Trước khi đổi tiền", "exC1T": "Tình trạng tiền giấy", "exC1": "Tờ 100 USD mới được nhiều nơi nhận hơn. Tờ bị gấp hoặc có vết viết có thể bị tính tỷ giá thấp hơn hoặc bị từ chối.", "exC2T": "Sân bay và số tiền nhỏ", "exC2": "Tỷ giá ở sân bay thường thấp hơn trong thành phố. Ở sân bay, bạn có thể chỉ đổi một ít, ví dụ đủ cho tiền taxi và bữa ăn đầu tiên.", "exC3T": "Kiểm tra ngay", "exC3": "Hãy đếm số tiền và số tờ ngay tại quầy. Một số nơi không đưa biên lai.", "exFoot": "Uncle Day tổng hợp từ đánh giá và thông tin công khai. Nơi chúng tôi đã tự kiểm tra có nhãn 'Uncle Day đã kiểm tra'.", "exShowAria": "{name} · Đưa cho tài xế xem", "exNoAddr": "Chưa có địa chỉ"});
refineUI("ja", {"exBack": "旅行情報", "exTitle": "両替所", "exSub": "都市とエリアを選ぶと、両替所の場所・営業時間・取り扱い通貨が分かります。", "exNote": "レートと営業時間は変わることがあります。行く前にご確認ください。", "exLaw": "ベトナムでは2026年2月から、許可のない場所での外貨取引に過料が定められました(ベトナム政府ポータルによる)。行く前に、営業しているか・許可があるかをご確認ください。", "exLabCity": "都市", "exLabArea": "エリア", "exLabKind": "種類", "exAll": "すべて", "exKBank": "銀行", "exKGold": "貴金属店", "exKAir": "空港", "exKOther": "その他", "exList": "リスト", "exMap": "地図", "exNear": "📍 現在地から近い順", "exLocOff": "位置情報を使えません。ブラウザの位置情報の許可をご確認ください。", "exCount": "{n}件", "exDist": "現在地から{d}", "exHours": "営業時間", "exHoursUnk": "営業時間は行く前にご確認ください", "exCur": "取り扱い通貨", "exCurUnk": "取り扱い通貨は行く前にご確認ください", "exLvReview": "口コミをもとに掲載・行く前にご確認ください", "exLvUncle": "Uncle Day確認済み", "exLvRate": "レート確認済み", "exWarnLbl": "ご注意", "exRateAt": "{t}時点 · {s} · 参考", "exSrcV": "店舗提供", "exSrcS": "Uncle Day確認", "exRateOld": "昨日のレート", "exRUsd": "100ドル", "exRKrw": "5万ウォン", "exShow": "運転手に見せる", "exGmap": "Googleマップ", "exTaxiTitle": "運転手さんに見せてください", "exCopy": "住所をコピー", "exCopied": "コピーしました", "exCopyFail": "コピーできませんでした。住所を長押ししてコピーしてください。", "exClose": "閉じる", "exEmpty": "条件に合う両替所はまだありません。", "exMapNote": "位置情報がない場所は地図に表示されません。リストでご確認ください。", "exMapFail": "地図を読み込めませんでした。リストでご確認ください。", "exLoadErr": "両替所の情報を読み込めませんでした。しばらくしてからもう一度お試しください。", "exChkH": "両替の前に確認すること", "exC1T": "紙幣の状態", "exC1": "新しい100ドル札のほうが受け付けてくれる店が多いです。折れや書き込みがあると、レートが下がったり断られたりすることがあります。", "exC2T": "空港と少額", "exC2": "空港は市内よりレートが低めです。空港ではタクシー代と最初の食事代くらいの少額だけ両替する方法があります。", "exC3T": "受け取ったらすぐ確認", "exC3": "その場で金額と枚数を数えて確認してください。レシートが出ない店もあります。", "exFoot": "Uncle Dayが口コミと公開情報をもとにまとめました。自分たちで確認した場所には「Uncle Day確認」が付きます。", "exShowAria": "{name} · 運転手に見せる", "exNoAddr": "住所がありません"});
refineUI("zh", {"exBack": "旅行信息", "exTitle": "兑换点", "exSub": "选择城市和区域,即可查看兑换点的位置、营业时间和可兑换的货币。", "exNote": "汇率和营业时间可能会变化,前往前请先确认。", "exLaw": "自2026年2月起,越南对在无许可场所进行外币交易的行为规定了罚款(依据越南政府门户网站)。前往前请确认是否营业、是否获得许可。", "exLabCity": "城市", "exLabArea": "区域", "exLabKind": "类型", "exAll": "全部", "exKBank": "银行", "exKGold": "金饰店", "exKAir": "机场", "exKOther": "其他", "exList": "列表", "exMap": "地图", "exNear": "📍 离我最近", "exLocOff": "无法使用定位。请检查浏览器的定位权限。", "exCount": "{n}处", "exDist": "距您{d}", "exHours": "营业时间", "exHoursUnk": "营业时间请前往前确认", "exCur": "可兑换货币", "exCurUnk": "可兑换的货币请前往前确认", "exLvReview": "依据评价 · 前往前请确认", "exLvUncle": "Uncle Day已确认", "exLvRate": "已确认汇率", "exWarnLbl": "提示", "exRateAt": "截至{t} · {s} · 仅供参考", "exSrcV": "商家提供", "exSrcS": "Uncle Day确认", "exRateOld": "昨日汇率", "exRUsd": "100美元", "exRKrw": "5万韩元", "exShow": "给司机看", "exGmap": "谷歌地图", "exTaxiTitle": "请把这个给司机看", "exCopy": "复制地址", "exCopied": "已复制", "exCopyFail": "复制失败。请长按地址进行复制。", "exClose": "关闭", "exEmpty": "暂时没有符合条件的兑换点。", "exMapNote": "没有坐标的地点不会显示在地图上,请在列表中查看。", "exMapFail": "无法加载地图。请在列表中查看。", "exLoadErr": "无法加载兑换点信息。请稍后再试。", "exChkH": "兑换前请确认", "exC1T": "纸币状况", "exC1": "崭新的100美元纸币被接受的地方更多。有折痕或涂写的钞票可能被压低汇率或被拒收。", "exC2T": "机场和小额兑换", "exC2": "机场的汇率通常比市区低。在机场可以只兑换少量,比如够付打车费和第一顿饭的金额。", "exC3T": "拿到后马上确认", "exC3": "请当场清点金额和张数。有些地方不提供收据。", "exFoot": "Uncle Day根据评价和公开资料整理。我们亲自确认过的地点会标有“Uncle Day确认”。", "exShowAria": "{name} · 给司机看", "exNoAddr": "暂无地址"});
refineUI("zh-TW", {"exBack": "旅遊資訊", "exTitle": "換匯處", "exSub": "選擇城市和區域,即可查看換匯處的位置、營業時間和可兌換的貨幣。", "exNote": "匯率和營業時間可能會變動,前往前請先確認。", "exLaw": "自2026年2月起,越南對在無許可場所進行外幣交易的行為訂有罰款(依據越南政府入口網站)。前往前請確認是否營業、是否取得許可。", "exLabCity": "城市", "exLabArea": "區域", "exLabKind": "類型", "exAll": "全部", "exKBank": "銀行", "exKGold": "金飾店", "exKAir": "機場", "exKOther": "其他", "exList": "列表", "exMap": "地圖", "exNear": "📍 離我最近", "exLocOff": "無法使用定位。請檢查瀏覽器的定位權限。", "exCount": "{n}處", "exDist": "距您{d}", "exHours": "營業時間", "exHoursUnk": "營業時間請前往前確認", "exCur": "可兌換貨幣", "exCurUnk": "可兌換的貨幣請前往前確認", "exLvReview": "依據評價 · 前往前請確認", "exLvUncle": "Uncle Day已確認", "exLvRate": "已確認匯率", "exWarnLbl": "提醒", "exRateAt": "截至{t} · {s} · 僅供參考", "exSrcV": "商家提供", "exSrcS": "Uncle Day確認", "exRateOld": "昨日匯率", "exRUsd": "100美元", "exRKrw": "5萬韓元", "exShow": "給司機看", "exGmap": "Google 地圖", "exTaxiTitle": "請把這個給司機看", "exCopy": "複製地址", "exCopied": "已複製", "exCopyFail": "複製失敗。請長按地址進行複製。", "exClose": "關閉", "exEmpty": "目前沒有符合條件的換匯處。", "exMapNote": "沒有座標的地點不會顯示在地圖上,請在列表中查看。", "exMapFail": "無法載入地圖。請在列表中查看。", "exLoadErr": "無法載入換匯處資訊。請稍後再試。", "exChkH": "換匯前請確認", "exC1T": "紙鈔狀況", "exC1": "全新的100美元紙鈔被接受的地方較多。有摺痕或塗寫的鈔票可能被壓低匯率或被拒收。", "exC2T": "機場與小額換匯", "exC2": "機場的匯率通常比市區低。在機場可以只換少量,例如夠付計程車費和第一餐的金額。", "exC3T": "拿到後立刻確認", "exC3": "請當場清點金額和張數。有些地方不提供收據。", "exFoot": "Uncle Day根據評價和公開資料整理。我們親自確認過的地點會標示「Uncle Day確認」。", "exShowAria": "{name} · 給司機看", "exNoAddr": "暫無地址"});
refineUI("ru", {"exBack": "Путеводитель", "exTitle": "Обмен валюты", "exSub": "Выберите город и район — покажем пункты обмена, часы работы и принимаемые валюты.", "exNote": "Курсы и часы работы могут меняться. Проверьте перед поездкой.", "exLaw": "С февраля 2026 года во Вьетнаме введены штрафы за обмен валюты в местах без лицензии (по данным правительственного портала). Перед визитом проверьте, что пункт работает и имеет разрешение.", "exLabCity": "Город", "exLabArea": "Район", "exLabKind": "Тип", "exAll": "Все", "exKBank": "Банки", "exKGold": "Ювелирные", "exKAir": "Аэропорт", "exKOther": "Другое", "exList": "Список", "exMap": "Карта", "exNear": "📍 Ближайшие ко мне", "exLocOff": "Геолокация недоступна. Проверьте разрешение на определение местоположения в браузере.", "exCount": "{n} мест", "exDist": "{d} от вас", "exHours": "Часы работы", "exHoursUnk": "Проверьте часы работы перед визитом", "exCur": "Принимаемые валюты", "exCurUnk": "Проверьте принимаемые валюты перед визитом", "exLvReview": "По отзывам · проверьте перед визитом", "exLvUncle": "Проверено Uncle Day", "exLvRate": "Курс проверен", "exWarnLbl": "Внимание", "exRateAt": "На {t} · {s} · для справки", "exSrcV": "От пункта обмена", "exSrcS": "Проверено Uncle Day", "exRateOld": "Вчерашний курс", "exRUsd": "100 долларов", "exRKrw": "50 000 вон", "exShow": "Показать водителю", "exGmap": "Google Карты", "exTaxiTitle": "Покажите это водителю", "exCopy": "Скопировать адрес", "exCopied": "Скопировано", "exCopyFail": "Не удалось скопировать. Нажмите и удерживайте адрес, чтобы скопировать.", "exClose": "Закрыть", "exEmpty": "Подходящих пунктов обмена пока нет.", "exMapNote": "Места без координат не показываются на карте. Смотрите список.", "exMapFail": "Не удалось загрузить карту. Смотрите список.", "exLoadErr": "Не удалось загрузить данные. Попробуйте чуть позже.", "exChkH": "Что проверить перед обменом", "exC1T": "Состояние купюр", "exC1": "Новые 100 долларов принимают чаще. Помятые или с надписями могут обменять по худшему курсу или не принять.", "exC2T": "Аэропорт и небольшие суммы", "exC2": "В аэропорту курс обычно хуже, чем в городе. В аэропорту можно обменять небольшую сумму — например, на такси и первый обед.", "exC3T": "Проверьте сразу", "exC3": "Пересчитайте сумму и количество купюр на месте. В некоторых местах не дают чек.", "exFoot": "Составлено Uncle Day по отзывам и открытым данным. Места, которые мы проверили сами, отмечены «Проверено Uncle Day».", "exShowAria": "{name} · Показать водителю", "exNoAddr": "Адреса нет"});
refineUI("fr", {"exBack": "Infos voyage", "exTitle": "Bureaux de change", "exSub": "Choisissez une ville et un quartier pour voir les bureaux de change, leurs horaires et les devises acceptées.", "exNote": "Les taux et les horaires peuvent changer. Vérifiez avant d'y aller.", "exLaw": "Depuis février 2026, le Vietnam sanctionne par une amende les opérations de change dans les lieux sans autorisation (d'après le portail du gouvernement). Vérifiez que le lieu est ouvert et autorisé avant d'y aller.", "exLabCity": "Ville", "exLabArea": "Quartier", "exLabKind": "Type", "exAll": "Tous", "exKBank": "Banques", "exKGold": "Bijouteries", "exKAir": "Aéroport", "exKOther": "Autre", "exList": "Liste", "exMap": "Carte", "exNear": "📍 Près de moi", "exLocOff": "La localisation n'est pas disponible. Vérifiez l'autorisation de localisation du navigateur.", "exCount": "{n} lieux", "exDist": "À {d} de vous", "exHours": "Horaires", "exHoursUnk": "Vérifiez les horaires avant d'y aller", "exCur": "Devises acceptées", "exCurUnk": "Vérifiez les devises acceptées avant d'y aller", "exLvReview": "D'après des avis · vérifiez avant d'y aller", "exLvUncle": "Vérifié par Uncle Day", "exLvRate": "Taux vérifié", "exWarnLbl": "À savoir", "exRateAt": "Au {t} · {s} · à titre indicatif", "exSrcV": "Donné par la boutique", "exSrcS": "Vérifié par Uncle Day", "exRateOld": "Taux d'hier", "exRUsd": "100 USD", "exRKrw": "50 000 KRW", "exShow": "Montrer au chauffeur", "exGmap": "Google Maps", "exTaxiTitle": "Montrez ceci à votre chauffeur", "exCopy": "Copier l'adresse", "exCopied": "Copié", "exCopyFail": "Copie impossible. Appuyez longuement sur l'adresse pour la copier.", "exClose": "Fermer", "exEmpty": "Aucun bureau de change ne correspond pour l'instant.", "exMapNote": "Les lieux sans coordonnées n'apparaissent pas sur la carte. Consultez la liste.", "exMapFail": "Impossible de charger la carte. Consultez la liste.", "exLoadErr": "Impossible de charger les bureaux de change. Réessayez dans un instant.", "exChkH": "À vérifier avant de changer", "exC1T": "État des billets", "exC1": "Les billets de 100 USD neufs sont acceptés dans plus d'endroits. Un billet plié ou annoté peut être changé à un taux plus bas ou refusé.", "exC2T": "Aéroport et petites sommes", "exC2": "À l'aéroport, le taux est en général moins bon qu'en ville. Vous pouvez n'y changer qu'une petite somme, par exemple pour le taxi et un premier repas.", "exC3T": "Vérifiez tout de suite", "exC3": "Comptez la somme et le nombre de billets sur place. Certains endroits ne donnent pas de reçu.", "exFoot": "Rassemblé par Uncle Day à partir d'avis et d'informations publiques. Les lieux que nous avons vérifiés portent la mention « Vérifié par Uncle Day ».", "exShowAria": "{name} · Montrer au chauffeur", "exNoAddr": "Pas d'adresse"});
refineUI("de", {"exBack": "Reiseinfos", "exTitle": "Geldwechsel", "exSub": "Wählen Sie Stadt und Viertel, um Wechselstuben, Öffnungszeiten und akzeptierte Währungen zu sehen.", "exNote": "Kurse und Öffnungszeiten können sich ändern. Bitte vor dem Besuch prüfen.", "exLaw": "Seit Februar 2026 ahndet Vietnam Devisengeschäfte an Orten ohne Lizenz mit Bußgeld (laut Regierungsportal). Bitte prüfen Sie vor dem Besuch, ob die Stelle geöffnet und zugelassen ist.", "exLabCity": "Stadt", "exLabArea": "Viertel", "exLabKind": "Art", "exAll": "Alle", "exKBank": "Banken", "exKGold": "Goldgeschäfte", "exKAir": "Flughafen", "exKOther": "Sonstige", "exList": "Liste", "exMap": "Karte", "exNear": "📍 Nächste zu mir", "exLocOff": "Standort nicht verfügbar. Bitte prüfen Sie die Standortfreigabe Ihres Browsers.", "exCount": "{n} Orte", "exDist": "{d} von Ihnen", "exHours": "Öffnungszeiten", "exHoursUnk": "Bitte Öffnungszeiten vor dem Besuch prüfen", "exCur": "Akzeptierte Währungen", "exCurUnk": "Bitte akzeptierte Währungen vor dem Besuch prüfen", "exLvReview": "Nach Bewertungen · vor dem Besuch prüfen", "exLvUncle": "Von Uncle Day geprüft", "exLvRate": "Kurs geprüft", "exWarnLbl": "Hinweis", "exRateAt": "Stand {t} · {s} · zur Orientierung", "exSrcV": "Vom Geschäft angegeben", "exSrcS": "Von Uncle Day geprüft", "exRateOld": "Kurs von gestern", "exRUsd": "100 USD", "exRKrw": "50.000 KRW", "exShow": "Dem Fahrer zeigen", "exGmap": "Google Maps", "exTaxiTitle": "Bitte zeigen Sie das Ihrem Fahrer", "exCopy": "Adresse kopieren", "exCopied": "Kopiert", "exCopyFail": "Kopieren nicht möglich. Halten Sie die Adresse gedrückt, um sie zu kopieren.", "exClose": "Schließen", "exEmpty": "Noch keine passenden Wechselstuben.", "exMapNote": "Orte ohne Koordinaten erscheinen nicht auf der Karte. Bitte die Liste nutzen.", "exMapFail": "Karte konnte nicht geladen werden. Bitte die Liste nutzen.", "exLoadErr": "Wechselstuben konnten nicht geladen werden. Bitte gleich noch einmal versuchen.", "exChkH": "Vor dem Wechseln prüfen", "exC1T": "Zustand der Scheine", "exC1": "Neue 100-US-Dollar-Scheine werden an mehr Orten angenommen. Geknickte oder beschriftete Scheine werden eventuell schlechter bewertet oder abgelehnt.", "exC2T": "Flughafen und kleine Beträge", "exC2": "Am Flughafen ist der Kurs meist schlechter als in der Stadt. Dort können Sie nur einen kleinen Betrag tauschen, etwa für Taxi und die erste Mahlzeit.", "exC3T": "Gleich nachprüfen", "exC3": "Zählen Sie Betrag und Scheine vor Ort nach. Manche Stellen geben keine Quittung.", "exFoot": "Von Uncle Day aus Bewertungen und öffentlichen Angaben zusammengestellt. Orte, die wir selbst geprüft haben, tragen den Hinweis „Von Uncle Day geprüft“.", "exShowAria": "{name} · Dem Fahrer zeigen", "exNoAddr": "Keine Adresse"});
refineUI("es", {"exBack": "Info de viaje", "exTitle": "Casas de cambio", "exSub": "Elija una ciudad y una zona para ver casas de cambio, horarios y las monedas que aceptan.", "exNote": "Los tipos de cambio y los horarios pueden cambiar. Compruébelos antes de ir.", "exLaw": "Desde febrero de 2026, Vietnam sanciona con multa el cambio de divisas en lugares sin licencia (según el portal del Gobierno). Compruebe que el local esté abierto y autorizado antes de ir.", "exLabCity": "Ciudad", "exLabArea": "Zona", "exLabKind": "Tipo", "exAll": "Todos", "exKBank": "Bancos", "exKGold": "Joyerías", "exKAir": "Aeropuerto", "exKOther": "Otros", "exList": "Lista", "exMap": "Mapa", "exNear": "📍 Más cerca de mí", "exLocOff": "No se puede usar la ubicación. Revise el permiso de ubicación del navegador.", "exCount": "{n} lugares", "exDist": "A {d} de usted", "exHours": "Horario", "exHoursUnk": "Compruebe el horario antes de ir", "exCur": "Monedas que aceptan", "exCurUnk": "Compruebe las monedas que aceptan antes de ir", "exLvReview": "Según reseñas · compruebe antes de ir", "exLvUncle": "Verificado por Uncle Day", "exLvRate": "Cambio verificado", "exWarnLbl": "Aviso", "exRateAt": "A {t} · {s} · orientativo", "exSrcV": "Dado por el local", "exSrcS": "Verificado por Uncle Day", "exRateOld": "Cambio de ayer", "exRUsd": "100 USD", "exRKrw": "50.000 KRW", "exShow": "Mostrar al conductor", "exGmap": "Google Maps", "exTaxiTitle": "Muestre esto a su conductor", "exCopy": "Copiar dirección", "exCopied": "Copiado", "exCopyFail": "No se pudo copiar. Mantenga pulsada la dirección para copiarla.", "exClose": "Cerrar", "exEmpty": "Todavía no hay casas de cambio que coincidan.", "exMapNote": "Los lugares sin coordenadas no aparecen en el mapa. Consulte la lista.", "exMapFail": "No se pudo cargar el mapa. Consulte la lista.", "exLoadErr": "No se pudo cargar la información. Inténtelo de nuevo en un momento.", "exChkH": "Qué revisar antes de cambiar", "exC1T": "Estado de los billetes", "exC1": "Los billetes nuevos de 100 USD se aceptan en más sitios. Los doblados o con marcas pueden cambiarse a peor tipo o rechazarse.", "exC2T": "Aeropuerto y cantidades pequeñas", "exC2": "En el aeropuerto el tipo suele ser peor que en la ciudad. Allí puede cambiar solo una cantidad pequeña, por ejemplo para el taxi y la primera comida.", "exC3T": "Compruebe al momento", "exC3": "Cuente el importe y el número de billetes en el mostrador. Algunos sitios no dan recibo.", "exFoot": "Reunido por Uncle Day a partir de reseñas e información pública. Los lugares que hemos comprobado llevan la marca «Verificado por Uncle Day».", "exShowAria": "{name} · Mostrar al conductor", "exNoAddr": "Sin dirección"});
refineUI("hi", {"exBack": "यात्रा जानकारी", "exTitle": "करेंसी एक्सचेंज", "exSub": "शहर और इलाका चुनें — एक्सचेंज की जगह, खुलने का समय और स्वीकार की जाने वाली मुद्राएँ दिखेंगी।", "exNote": "रेट और खुलने का समय बदल सकते हैं। जाने से पहले जाँच लें।", "exLaw": "फ़रवरी 2026 से वियतनाम में बिना लाइसेंस वाली जगहों पर विदेशी मुद्रा का लेन-देन करने पर जुर्माना तय है (वियतनाम सरकारी पोर्टल के अनुसार)। जाने से पहले जाँच लें कि दुकान खुली है और अधिकृत है।", "exLabCity": "शहर", "exLabArea": "इलाका", "exLabKind": "प्रकार", "exAll": "सभी", "exKBank": "बैंक", "exKGold": "सोने की दुकानें", "exKAir": "एयरपोर्ट", "exKOther": "अन्य", "exList": "सूची", "exMap": "नक्शा", "exNear": "📍 मेरे सबसे पास", "exLocOff": "लोकेशन उपलब्ध नहीं है। कृपया ब्राउज़र की लोकेशन अनुमति जाँचें।", "exCount": "{n} जगहें", "exDist": "आपसे {d}", "exHours": "खुलने का समय", "exHoursUnk": "जाने से पहले खुलने का समय जाँच लें", "exCur": "स्वीकार की जाने वाली मुद्राएँ", "exCurUnk": "जाने से पहले स्वीकार की जाने वाली मुद्राएँ जाँच लें", "exLvReview": "रिव्यू के आधार पर · जाने से पहले जाँच लें", "exLvUncle": "Uncle Day ने जाँचा", "exLvRate": "रेट जाँचा गया", "exWarnLbl": "ध्यान दें", "exRateAt": "{t} तक · {s} · केवल जानकारी के लिए", "exSrcV": "दुकान द्वारा दिया गया", "exSrcS": "Uncle Day ने जाँचा", "exRateOld": "कल का रेट", "exRUsd": "100 डॉलर", "exRKrw": "50,000 वॉन", "exShow": "ड्राइवर को दिखाएँ", "exGmap": "Google Maps", "exTaxiTitle": "कृपया यह ड्राइवर को दिखाएँ", "exCopy": "पता कॉपी करें", "exCopied": "कॉपी हो गया", "exCopyFail": "कॉपी नहीं हो सका। पते को देर तक दबाकर कॉपी करें।", "exClose": "बंद करें", "exEmpty": "अभी कोई मेल खाता एक्सचेंज नहीं है।", "exMapNote": "जिन जगहों के निर्देशांक नहीं हैं, वे नक्शे पर नहीं दिखतीं। कृपया सूची देखें।", "exMapFail": "नक्शा लोड नहीं हो सका। कृपया सूची देखें।", "exLoadErr": "जानकारी लोड नहीं हो सकी। थोड़ी देर बाद फिर कोशिश करें।", "exChkH": "बदलवाने से पहले जाँचें", "exC1T": "नोट की हालत", "exC1": "नए 100 डॉलर के नोट ज़्यादा जगह लिए जाते हैं। मुड़े हुए या लिखे हुए नोट कम रेट पर लिए जा सकते हैं या मना किए जा सकते हैं।", "exC2T": "एयरपोर्ट और छोटी रकम", "exC2": "एयरपोर्ट पर रेट आमतौर पर शहर से कम होता है। वहाँ टैक्सी और पहले खाने जितनी छोटी रकम ही बदलवाने का तरीका है।", "exC3T": "लेते ही जाँचें", "exC3": "वहीं रकम और नोटों की गिनती जाँच लें। कुछ जगहें रसीद नहीं देतीं।", "exFoot": "Uncle Day ने रिव्यू और सार्वजनिक जानकारी से यह सूची बनाई है। जिन जगहों को हमने खुद जाँचा है, उन पर 'Uncle Day ने जाँचा' लिखा है।", "exShowAria": "{name} · ड्राइवर को दिखाएँ", "exNoAddr": "पता उपलब्ध नहीं"});
refineUI("th", {"exBack": "ข้อมูลท่องเที่ยว", "exTitle": "แลกเงิน", "exSub": "เลือกเมืองและย่าน เพื่อดูร้านแลกเงิน เวลาเปิด และสกุลเงินที่รับ", "exNote": "อัตราแลกเปลี่ยนและเวลาเปิดอาจเปลี่ยนได้ โปรดตรวจสอบก่อนไป", "exLaw": "ตั้งแต่กุมภาพันธ์ 2026 เวียดนามกำหนดค่าปรับสำหรับการแลกเงินตราต่างประเทศในที่ที่ไม่ได้รับอนุญาต (ตามพอร์ทัลรัฐบาลเวียดนาม) โปรดตรวจสอบว่าร้านเปิดและได้รับอนุญาตก่อนไป", "exLabCity": "เมือง", "exLabArea": "ย่าน", "exLabKind": "ประเภท", "exAll": "ทั้งหมด", "exKBank": "ธนาคาร", "exKGold": "ร้านทอง", "exKAir": "สนามบิน", "exKOther": "อื่น ๆ", "exList": "รายการ", "exMap": "แผนที่", "exNear": "📍 ใกล้ฉันที่สุด", "exLocOff": "ใช้ตำแหน่งไม่ได้ โปรดตรวจสอบสิทธิ์ตำแหน่งของเบราว์เซอร์", "exCount": "{n} แห่ง", "exDist": "ห่างจากคุณ {d}", "exHours": "เวลาเปิด", "exHoursUnk": "โปรดตรวจสอบเวลาเปิดก่อนไป", "exCur": "สกุลเงินที่รับ", "exCurUnk": "โปรดตรวจสอบสกุลเงินที่รับก่อนไป", "exLvReview": "อ้างอิงจากรีวิว · ตรวจสอบก่อนไป", "exLvUncle": "Uncle Day ตรวจสอบแล้ว", "exLvRate": "ตรวจสอบอัตราแล้ว", "exWarnLbl": "โปรดทราบ", "exRateAt": "ณ {t} · {s} · ใช้อ้างอิง", "exSrcV": "ร้านแจ้งมา", "exSrcS": "Uncle Day ตรวจสอบ", "exRateOld": "อัตราเมื่อวาน", "exRUsd": "100 ดอลลาร์", "exRKrw": "50,000 วอน", "exShow": "แสดงให้คนขับดู", "exGmap": "Google Maps", "exTaxiTitle": "โปรดแสดงข้อความนี้ให้คนขับดู", "exCopy": "คัดลอกที่อยู่", "exCopied": "คัดลอกแล้ว", "exCopyFail": "คัดลอกไม่ได้ ให้กดที่อยู่ค้างไว้เพื่อคัดลอก", "exClose": "ปิด", "exEmpty": "ยังไม่มีร้านแลกเงินที่ตรงเงื่อนไข", "exMapNote": "ที่ที่ไม่มีพิกัดจะไม่แสดงบนแผนที่ โปรดดูในรายการ", "exMapFail": "โหลดแผนที่ไม่ได้ โปรดดูในรายการ", "exLoadErr": "โหลดข้อมูลร้านแลกเงินไม่ได้ โปรดลองใหม่อีกครั้ง", "exChkH": "สิ่งที่ควรตรวจสอบก่อนแลกเงิน", "exC1T": "สภาพธนบัตร", "exC1": "ธนบัตร 100 ดอลลาร์ใหม่มีร้านรับมากกว่า ธนบัตรที่พับหรือมีรอยเขียนอาจได้อัตราต่ำลงหรือถูกปฏิเสธ", "exC2T": "สนามบินและจำนวนเล็กน้อย", "exC2": "อัตราที่สนามบินมักต่ำกว่าในเมือง ที่สนามบินอาจแลกแค่จำนวนเล็กน้อย เช่น พอสำหรับค่าแท็กซี่และมื้อแรก", "exC3T": "ตรวจสอบทันทีที่ได้รับ", "exC3": "นับจำนวนเงินและจำนวนใบที่เคาน์เตอร์ บางที่ไม่ออกใบเสร็จ", "exFoot": "Uncle Day รวบรวมจากรีวิวและข้อมูลสาธารณะ ที่ที่เราตรวจสอบเองจะมีป้าย “Uncle Day ตรวจสอบแล้ว”", "exShowAria": "{name} · แสดงให้คนขับดู", "exNoAddr": "ไม่มีที่อยู่"});
refineUI("id", {"exBack": "Info wisata", "exTitle": "Penukaran uang", "exSub": "Pilih kota dan area untuk melihat tempat penukaran uang, jam buka, dan mata uang yang diterima.", "exNote": "Kurs dan jam buka bisa berubah. Mohon cek dulu sebelum berkunjung.", "exLaw": "Sejak Februari 2026, Vietnam mendenda transaksi valuta asing di tempat tanpa izin (menurut portal pemerintah Vietnam). Mohon pastikan tempatnya buka dan berizin sebelum berkunjung.", "exLabCity": "Kota", "exLabArea": "Area", "exLabKind": "Jenis", "exAll": "Semua", "exKBank": "Bank", "exKGold": "Toko emas", "exKAir": "Bandara", "exKOther": "Lainnya", "exList": "Daftar", "exMap": "Peta", "exNear": "📍 Terdekat dari saya", "exLocOff": "Lokasi tidak tersedia. Mohon cek izin lokasi di browser.", "exCount": "{n} tempat", "exDist": "{d} dari Anda", "exHours": "Jam buka", "exHoursUnk": "Mohon cek jam buka sebelum berkunjung", "exCur": "Mata uang yang diterima", "exCurUnk": "Mohon cek mata uang yang diterima sebelum berkunjung", "exLvReview": "Berdasarkan ulasan · cek sebelum berkunjung", "exLvUncle": "Dicek Uncle Day", "exLvRate": "Kurs sudah dicek", "exWarnLbl": "Catatan", "exRateAt": "Per {t} · {s} · sebagai acuan", "exSrcV": "Dari pihak toko", "exSrcS": "Dicek Uncle Day", "exRateOld": "Kurs kemarin", "exRUsd": "USD 100", "exRKrw": "KRW 50.000", "exShow": "Tunjukkan ke sopir", "exGmap": "Google Maps", "exTaxiTitle": "Mohon tunjukkan ini ke sopir", "exCopy": "Salin alamat", "exCopied": "Tersalin", "exCopyFail": "Gagal menyalin. Tekan lama alamat untuk menyalinnya.", "exClose": "Tutup", "exEmpty": "Belum ada tempat penukaran yang sesuai.", "exMapNote": "Tempat tanpa koordinat tidak muncul di peta. Mohon lihat daftar.", "exMapFail": "Peta gagal dimuat. Mohon lihat daftar.", "exLoadErr": "Gagal memuat data. Coba lagi sebentar lagi.", "exChkH": "Yang perlu dicek sebelum menukar", "exC1T": "Kondisi uang kertas", "exC1": "Uang kertas USD 100 yang baru diterima di lebih banyak tempat. Uang yang terlipat atau bertulisan bisa dihargai lebih rendah atau ditolak.", "exC2T": "Bandara dan jumlah kecil", "exC2": "Kurs di bandara biasanya lebih rendah daripada di kota. Di bandara Anda bisa menukar jumlah kecil saja, misalnya untuk taksi dan makan pertama.", "exC3T": "Cek langsung", "exC3": "Hitung jumlah uang dan lembarannya di tempat. Beberapa tempat tidak memberi kuitansi.", "exFoot": "Disusun Uncle Day dari ulasan dan informasi publik. Tempat yang kami cek sendiri diberi tanda \"Dicek Uncle Day\".", "exShowAria": "{name} · Tunjukkan ke sopir", "exNoAddr": "Alamat belum ada"});

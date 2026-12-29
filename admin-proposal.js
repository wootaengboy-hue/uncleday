/* 📄 업체별 제안서 만들기 (관리자 full 만 · 현장 영업 계정 · 손님 화면에는 없음)
 *  - 업체 편집 → 계약 칸의 [📄 제안서 만들기] → 입력 칸을 고치면 16:9 슬라이드가 바로 바뀜 → [PDF로 저장](브라우저 인쇄 · 서버 없음)
 *  - 문서 언어: 한국어 · 베트남어 · 영어
 *  - QR: vendor/qrcode-generator-1.4.4.js (MIT · 이미 저장소에 있음) · 외부 서비스 없음
 *  - 문구를 고치려면 아래 PP_T (언어별 문구) · 디자인은 PP_CSS
 *  - 저장: settings 표(관리자만 읽는 표)의 `proposal:<업체id>` 한 줄. 업체 연락처 · 계좌 · 담당자는 다루지 않음
 *  - 슬라이드: 표지 · 한눈에 · 소개 · (노출 수 장 | 업체 페이지 장) · (예약 현황 장) · 맡는 일 · 수수료 · 얻는 것 · 절차 · (초기 혜택 장) · 마무리
 */
const PP_BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : "https://www.uncleday.com";
const PP_LANGS = { ko: "한국어", vi: "베트남어", en: "영어" };

/* ---------- 문구 (여기를 고치면 제안서 문구가 바뀌어요) ---------- */
const PP_T = {
  ko: {
    font: "'Pretendard Variable',Pretendard,'Noto Sans KR','Malgun Gothic',sans-serif",
    brand: "엉클데이", cover: { eb: "PARTNERSHIP PROPOSAL", t1: n => `${n} 제휴 제안서`, t2: "방문 고객 중개 파트너십", tag: "여행자가 오고, 아저씨가 안내합니다" },
    date: d => `${d.getFullYear()}년 ${d.getMonth() + 1}월 ${d.getDate()}일`,
    sum: { eb: "PROPOSAL", t: "제안 한눈에 보기", st: "엉클데이를 통해 예약하고 방문한 손님에게만 수수료가 발생합니다", fee: "중개 수수료", feeS: "결제 금액 기준", when: "수수료 발생 시점", whenV: "방문 완료", whenS: "방문이 완료된 건에만 발생해요", term: "계약 기간", termV: "1년", termS: "매년 갱신 방식", payT: "손님은 업체에 직접 결제", payB: "엉클데이는 결제를 받지 않아요. 업체가 평소처럼 현금·카드를 받습니다.", negT: "협의로 정하는 부분", negB: "정산 주기와 지급 방식은 상호 협의합니다.", perT: "정산 방식", perB: "방문이 완료된 건마다 정산해요. 지급 방식은 상호 협의합니다." },
    about: { eb: "ABOUT UNCLE DAY", t: "엉클데이는 이런 곳이에요", st: "직접 모아 정리한 베트남 뷰티·마사지 예약 안내 사이트", shops: "게시된 업체", shopsV: n => `${n}곳`, grow: "늘어나는 중", city: "지역", cityV: "전 지역", cityS: "엉클데이가 안내하는 모든 지역", lang: "손님 안내 언어", langV: "13개", nv: "상담·예약 확정", nvV: "고객 언어", c1: "가격을 한곳에", c1b: "업체 메뉴판 기준 가격표와 방문 전 참고사항을 한 페이지에 정리해요.", c2: "말이 달라도 상담", c2b: "사이트 채팅 문의를 자동 번역해, 엉클데이가 먼저 응대해요.", c3: "직원이 확인 후 전달", c3b: "예약 요청을 직원이 확인한 뒤 업체에 전달해, 업체 부담을 줄여요." },
    page: { eb: n => `${n} ON UNCLE DAY`, t: "엉클데이 안의 업체 페이지", st: "손님이 가격표와 업체 정보를 보고 바로 상담을 시작해요", k1: "업체 전용 페이지", v1: "13개 언어", s1: "여행객이 자기 언어로 읽어요", k2: "업체 메뉴판 기준", v2: "가격표", s2: "엉클데이가 제작해 게시", k3: "상담·예약", v3: "사이트 채팅", s3: "메시지는 자동 번역돼요", addr: "페이지 주소", body: "손님의 모든 상담·예약 요청이 이 페이지에서 시작됩니다.", priv: "지금은 비공개 처리되어 있어 보이지 않을 수 있어요", qr: "업체 페이지 보기" },
    expo: { t: n => `${n}, 이미 엉클데이와 함께해요`, st1: "페이지 노출과 예약 진행까지 경험한 업체입니다", st0: "엉클데이 업체 페이지가 검색에 노출되고 있어요", k1: "구글 검색 노출", v1: n => `${n}회`, s1: (p, n) => `${p ? p + " · " : ""}${n} 페이지 기준`, k2: "가격표 메뉴", v2: n => `${n}개`, s2: "업체 메뉴판 기준 등록", k3: "예약 진행", v3: "예약 접수", s3: "실제 손님 예약 접수 완료", kl: "손님 안내 언어", vl: "13개 언어", sl: "13개 언어로 업체 페이지를 제공" },
    res: { eb: "RESERVATION STATUS", t: n => `${n} 예약 현황`, st: a => `엉클데이 예약 기록 기준${a ? ` · ${a} 현재` : ""}`, k1: "예약 손님 수", v1: n => `${n}명`, s1: "취소·노쇼·업체 불가 제외", k2: "예약 접수", v2: n => `${n}건`, s2: "엉클데이를 통해 접수된 예약", k3: "엉클데이 예약", v3: "진행 중", s3: "예약 접수가 이어지고 있어요", bt: "예약이 이어지고 있어요", bb: "검색 노출과 사이트 채팅 문의가 늘어나는 시점이라, 지금 제휴하면 초기부터 함께할 수 있어요." },
    what: { eb: "WHAT WE DO", t: "엉클데이가 맡는 일", st: "예약이 들어오는 순간부터 방문 후 후기까지", i: [["사이트 노출", "업체 페이지를 13개 언어로 제공"], ["가격표 제작", "메뉴판 기준 가격표 이미지 제작"], ["상담 대응", "사이트 채팅 문의를 먼저 응대"], ["예약 확인", "요청을 직원이 확인해 업체에 전달"], ["예약 안내", "확정 내용을 손님에게 안내"], ["후기 관리", "방문 후 후기를 확인하고 공개"]] },
    com: { eb: "COMMISSION", t: "수수료 제안", st: r => `결제 금액의 ${r}% · 방문이 완료된 건에만 적용`, h1: "항목", h2: "제안 내용", rows: r => [["수수료율", `결제 금액의 ${r}%`], ["대상 건", "엉클데이를 통해 예약이 확정되고 방문이 완료된 건"], ["결제 방식", "손님이 업체에 직접 결제"]], tail: [["계약 기간", "1년, 매년 갱신 방식"], ["사진·가격표 사용", "업체가 제공한 범위 안에서 사용"]], setNeg: ["정산 주기·지급 방식", "협의 필요"], setPer: ["정산 방식", "방문이 완료된 건별 정산 · 지급 방식은 협의"] },
    ben: { eb: "BENEFITS", t: "업체가 얻는 것", st: "새 손님과 예약 대응을 함께 드립니다", i: [["새 고객 유입", "13개 언어 사이트에서 외국인 여행객을 만나요."], ["상담 부담 감소", "채팅 문의를 엉클데이가 먼저 응대해요."], ["예약 업무 단순화", "직원이 확인한 요청만 업체에 전달돼요."], ["성과 기반 비용", "선불 비용 없이, 방문이 완료된 건에만 수수료가 발생해요."], ["홍보 자료 제작", "가격표와 소개 페이지를 엉클데이가 만들어 게시해요."]] },
    stp: { eb: "NEXT STEPS", t: "진행 절차", st: "제안부터 오픈까지 여섯 단계", i: [["제안 미팅", "조건 협의"], ["업체 정보 확인", "영업시간·메뉴"], ["계약 체결", "1년 단위"], ["정보 업데이트", "소개·사진"], ["가격표 최신화", "메뉴·가격 확인"], ["정식 제휴 시작", "예약 중개 지속"]], bt: "먼저 정할 것", bNeg: "정산 주기와 지급 방식 · 사진·가격표 사용 범위", bPer: "지급 방식 · 사진·가격표 사용 범위" },
    early: { rbA: "FOUNDING PARTNER", rbB: "초기 입점 업체 한정", nf: 1, suf: "에게만", post: "드리는 특별 혜택", anon: "입점 업체", stamp: "무료", k1: "메인 페이지 상단 배너", v1: "무료 게시", s1: "추후 유료 전환 예정 · 지금 시작하면 무료", k2: "각종 SNS", v2: "홍보영상 배포", s2: "귀사 홍보영상을 엉클데이 SNS 에 배포", bt: "초기 입점 업체만의 혜택이에요", bb: "배너 무료 게시는 추후 유료로 변경될 예정입니다" },
    end: { l: n => [`${n}에`, "손님을 연결해 드릴게요", "함께 시작해 보시겠어요?"], q1: "사장님 소개 자료", q2: "엉클데이 사이트", note: "편하게 검토해 보시고, 조정하고 싶은 부분은 부담 없이 말씀해 주세요." }
  },
  vi: {
    font: "Roboto,'Be Vietnam Pro','Segoe UI',Arial,sans-serif",
    brand: "Uncle Day", cover: { eb: "PARTNERSHIP PROPOSAL", t1: () => "Đề xuất hợp tác", t2: n => n, tag: "Du khách đến, chú Uncle hướng dẫn" },
    date: d => `Ngày ${d.getDate()} tháng ${d.getMonth() + 1} năm ${d.getFullYear()}`,
    sum: { eb: "PROPOSAL", t: "Tóm tắt đề xuất", st: "Chỉ phát sinh phí với khách đặt qua Uncle Day và đã đến sử dụng dịch vụ", fee: "Phí giới thiệu", feeS: "Tính trên số tiền thanh toán", when: "Thời điểm phát sinh phí", whenV: "Khách đã đến", whenS: "Chỉ phát sinh khi khách đã đến sử dụng dịch vụ", term: "Thời hạn hợp đồng", termV: "1 năm", termS: "Gia hạn hằng năm", payT: "Khách trả tiền trực tiếp cho quán", payB: "Uncle Day không thu tiền của khách. Quán nhận tiền mặt/thẻ như bình thường.", negT: "Điều khoản cần thống nhất", negB: "Chu kỳ đối soát và phương thức chi trả do hai bên cùng thỏa thuận.", perT: "Phương thức đối soát", perB: "Đối soát theo từng đơn khách đã đến. Phương thức chi trả do hai bên thỏa thuận." },
    about: { eb: "ABOUT UNCLE DAY", t: "Uncle Day là gì?", st: "Trang hướng dẫn đặt lịch làm đẹp và massage tại Việt Nam do Uncle Day tự tổng hợp", shops: "Cửa hàng đã đăng", shopsV: n => `${n}`, grow: "Đang tăng", city: "Khu vực", cityV: "Mọi khu vực", cityS: "Mọi khu vực Uncle Day hướng dẫn", lang: "Ngôn ngữ", langV: "13", nv: "Tư vấn và xác nhận đặt chỗ", nvV: "Tiếng của khách", c1: "Giá cả gom về một chỗ", c1b: "Bảng giá theo menu của quán và lưu ý trước khi đến nằm gọn trong một trang.", c2: "Tư vấn dù khác ngôn ngữ", c2b: "Tin nhắn chat trên web được dịch tự động, Uncle Day phản hồi trước.", c3: "Nhân viên xác nhận trước", c3b: "Yêu cầu đặt chỗ được nhân viên kiểm tra rồi mới chuyển đến quán, giúp quán đỡ việc." },
    page: { eb: n => `${n} ON UNCLE DAY`, t: "Trang của quán trên Uncle Day", st: "Khách xem bảng giá, thông tin quán và gửi yêu cầu tư vấn ngay trên một trang", k1: "Trang riêng của quán", v1: "13 ngôn ngữ", s1: "Du khách đọc bằng tiếng của mình", k2: "Theo menu của quán", v2: "Bảng giá", s2: "Uncle Day thiết kế và đăng", k3: "Tư vấn và đặt chỗ", v3: "Chat trên web", s3: "Tin nhắn được dịch tự động", addr: "Địa chỉ trang", body: "Mọi yêu cầu tư vấn và đặt chỗ của khách bắt đầu từ trang này.", priv: "Hiện trang đang ở chế độ không công khai nên có thể chưa xem được.", qr: "Xem trang của quán" },
    expo: { t: n => `${n} đã đồng hành cùng Uncle Day`, st1: "Quán đã có lượt hiển thị trang và đơn đặt chỗ", st0: "Trang của quán trên Uncle Day đang hiển thị trên tìm kiếm", k1: "Lượt hiển thị trên Google", v1: n => `${n} lượt`, s1: (p, n) => `${p ? p + " · " : ""}Theo trang của ${n}`, k2: "Menu trong bảng giá", v2: n => `${n} món`, s2: "Đăng ký theo menu của quán", k3: "Đặt chỗ", v3: "Đã có đơn", s3: "Đã tiếp nhận đơn đặt chỗ của khách thật", kl: "Ngôn ngữ hỗ trợ khách", vl: "13 ngôn ngữ", sl: "Trang của quán có 13 ngôn ngữ" },
    res: { eb: "RESERVATION STATUS", t: n => `Tình hình đặt chỗ của ${n}`, st: a => `Theo ghi nhận đặt chỗ của Uncle Day${a ? ` · tính đến ${a}` : ""}`, k1: "Số khách đặt chỗ", v1: n => `${n} khách`, s1: "Không tính đơn hủy, no-show, quán không nhận", k2: "Đơn đã tiếp nhận", v2: n => `${n} đơn`, s2: "Đơn nhận qua Uncle Day", k3: "Đặt chỗ qua Uncle Day", v3: "Đang diễn ra", s3: "Đơn đặt chỗ vẫn tiếp tục đến", bt: "Đơn đặt chỗ vẫn đang tiếp tục", bb: "Lượt hiển thị tìm kiếm và tin nhắn chat đang tăng, hợp tác ngay bây giờ quán sẽ đồng hành từ giai đoạn đầu." },
    what: { eb: "WHAT WE DO", t: "Uncle Day đảm nhận những gì", st: "Từ lúc có yêu cầu đặt chỗ đến đánh giá sau khi khách đến", i: [["Hiển thị trên web", "Trang của quán có 13 ngôn ngữ"], ["Làm bảng giá", "Thiết kế bảng giá theo menu của quán"], ["Tư vấn khách", "Phản hồi tin nhắn chat trên web trước"], ["Xác nhận đặt chỗ", "Nhân viên kiểm tra rồi chuyển đến quán"], ["Báo lại cho khách", "Thông báo nội dung đã xác nhận"], ["Quản lý đánh giá", "Kiểm tra và đăng đánh giá sau khi khách đến"]] },
    com: { eb: "COMMISSION", t: "Đề xuất phí giới thiệu", st: r => `${r}% số tiền thanh toán · chỉ áp dụng cho khách đã đến`, h1: "Hạng mục", h2: "Nội dung đề xuất", rows: r => [["Tỷ lệ phí", `${r}% số tiền thanh toán`], ["Đơn áp dụng", "Đơn đặt qua Uncle Day đã xác nhận và khách đã đến"], ["Thanh toán", "Khách trả trực tiếp cho cửa hàng"]], tail: [["Thời hạn hợp đồng", "1 năm, gia hạn hằng năm"], ["Hình ảnh · bảng giá", "Dùng trong phạm vi cửa hàng cung cấp"]], setNeg: ["Chu kỳ đối soát · chi trả", "Cần thỏa thuận"], setPer: ["Phương thức đối soát", "Đối soát theo từng đơn khách đã đến · chi trả do hai bên thỏa thuận"] },
    ben: { eb: "BENEFITS", t: "Quý quán nhận được gì", st: "Khách mới và hỗ trợ xử lý đặt chỗ", i: [["Khách hàng mới", "Tiếp cận du khách nước ngoài qua web 13 ngôn ngữ."], ["Giảm việc tư vấn", "Uncle Day phản hồi tin nhắn chat trước."], ["Đặt chỗ đơn giản hơn", "Chỉ yêu cầu đã được nhân viên kiểm tra mới chuyển đến quán."], ["Chi phí theo kết quả", "Không phí trả trước, chỉ tính phí khi khách đã đến."], ["Làm tài liệu quảng bá", "Uncle Day làm và đăng bảng giá, trang giới thiệu cho quán."]] },
    stp: { eb: "NEXT STEPS", t: "Quy trình", st: "Sáu bước từ đề xuất đến khi bắt đầu hợp tác", i: [["Họp đề xuất", "Trao đổi điều kiện"], ["Xác nhận thông tin", "Giờ mở cửa · menu"], ["Ký hợp đồng", "Theo năm"], ["Cập nhật thông tin", "Giới thiệu · ảnh"], ["Cập nhật bảng giá", "Kiểm tra menu · giá"], ["Bắt đầu hợp tác", "Tiếp tục đưa khách"]], bt: "Cần thống nhất trước", bNeg: "Chu kỳ đối soát và phương thức chi trả · Phạm vi sử dụng hình ảnh, bảng giá", bPer: "Phương thức chi trả · Phạm vi sử dụng hình ảnh, bảng giá" },
    early: { rbA: "FOUNDING PARTNER", rbB: "Dành riêng cho đối tác đầu tiên", nf: 0, pre: "Ưu đãi đặc biệt chỉ dành riêng cho", anon: "quý đối tác", stamp: "MIỄN PHÍ", k1: "Banner đầu trang chủ", v1: "Đăng miễn phí", s1: "Sau này sẽ có phí · bắt đầu bây giờ là miễn phí", k2: "Các mạng xã hội", v2: "Phát video quảng bá", s2: "Video quảng bá của quý quán được đăng trên mạng xã hội của Uncle Day", bt: "Ưu đãi dành riêng cho đối tác đầu tiên", bb: "Việc đăng banner miễn phí sẽ chuyển sang có phí trong tương lai" },
    end: { l: () => ["Uncle Day sẽ đưa", "khách đến quán", "Cùng bắt đầu nhé?"], q1: "Tài liệu giới thiệu", q2: "Website Uncle Day", note: "Bạn cứ thong thả xem qua. Nếu muốn điều chỉnh phần nào, xin cứ cho chúng tôi biết, đừng ngại." }
  },
  en: {
    font: "Roboto,'Be Vietnam Pro','Segoe UI',Arial,sans-serif",
    brand: "Uncle Day", cover: { eb: "PARTNERSHIP PROPOSAL", t1: () => "Partnership Proposal", t2: n => n, tag: "Travelers arrive, Uncle shows the way" },
    date: d => d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric" }),
    sum: { eb: "PROPOSAL", t: "Proposal at a Glance", st: "A fee applies only to guests who booked through Uncle Day and completed their visit", fee: "Referral fee", feeS: "Based on the amount paid", when: "When the fee applies", whenV: "Visit completed", whenS: "Only on bookings where the guest has visited", term: "Contract term", termV: "1 year", termS: "Renewed every year", payT: "Guests pay the shop directly", payB: "Uncle Day does not take payments. The shop accepts cash and cards as usual.", negT: "Terms to agree together", negB: "The settlement cycle and payment method are agreed by both sides.", perT: "Settlement method", perB: "Settled for each completed visit. The payment method is agreed by both sides." },
    about: { eb: "ABOUT UNCLE DAY", t: "What is Uncle Day?", st: "A beauty and massage booking guide for Vietnam, compiled by Uncle Day", shops: "Listed shops", shopsV: n => `${n}`, grow: "Growing", city: "Areas", cityV: "All areas", cityS: "Every area Uncle Day covers", lang: "Guest languages", langV: "13", nv: "Chat and booking confirmation", nvV: "In the guest's language", c1: "Prices in one place", c1b: "Menu-based price lists and pre-visit notes on a single page.", c2: "Chat across languages", c2b: "Website chat messages are translated automatically, and Uncle Day replies first.", c3: "Staff check first", c3b: "Staff review each booking request before passing it to the shop, so the shop has less to handle." },
    page: { eb: n => `${n} ON UNCLE DAY`, t: "The Shop Page on Uncle Day", st: "Guests see the price list and shop details, then start a chat right on the page", k1: "Dedicated shop page", v1: "13 languages", s1: "Travelers read it in their own language", k2: "Based on the shop menu", v2: "Price list", s2: "Designed and posted by Uncle Day", k3: "Chat and booking", v3: "Website chat", s3: "Messages are translated automatically", addr: "Page address", body: "Every guest inquiry and booking request starts from this page.", priv: "The page is currently private, so it may not be visible yet.", qr: "View the shop page" },
    expo: { t: n => `${n} is already with Uncle Day`, st1: "A shop that has already seen page views and bookings", st0: "The shop page on Uncle Day is showing up in search", k1: "Google search impressions", v1: n => `${n}`, s1: (p, n) => `${p ? p + " · " : ""}${n} page`, k2: "Price list items", v2: n => `${n}`, s2: "Registered from the shop menu", k3: "Bookings", v3: "Received", s3: "Real guest bookings have come in", kl: "Guest languages", vl: "13 languages", sl: "The shop page is offered in 13 languages" },
    res: { eb: "RESERVATION STATUS", t: n => `${n} Booking Status`, st: a => `Based on Uncle Day booking records${a ? ` · as of ${a}` : ""}`, k1: "Guests booked", v1: n => `${n}`, s1: "Excludes cancellations, no-shows and shop-unavailable", k2: "Bookings received", v2: n => `${n}`, s2: "Received through Uncle Day", k3: "Uncle Day bookings", v3: "Ongoing", s3: "Booking requests keep coming in", bt: "Bookings are continuing", bb: "Search views and website chat inquiries are growing, so partnering now means joining from the early stage." },
    what: { eb: "WHAT WE DO", t: "What Uncle Day Takes Care Of", st: "From the moment a booking comes in to the review after the visit", i: [["Website listing", "The shop page in 13 languages"], ["Price list design", "A price list made from the shop menu"], ["Guest chat", "We answer website chat first"], ["Booking check", "Staff review and pass it to the shop"], ["Booking notice", "We tell the guest what was confirmed"], ["Review care", "We check and publish reviews after the visit"]] },
    com: { eb: "COMMISSION", t: "Referral Fee Proposal", st: r => `${r}% of the amount paid · only on completed visits`, h1: "Item", h2: "Proposal", rows: r => [["Fee rate", `${r}% of the amount paid`], ["Applies to", "Bookings confirmed through Uncle Day where the guest has visited"], ["Payment", "Guests pay the shop directly"]], tail: [["Contract term", "1 year, renewed every year"], ["Photos · price lists", "Used within what the shop provides"]], setNeg: ["Settlement cycle · payment", "To be agreed"], setPer: ["Settlement method", "Per completed visit · payment method to be agreed"] },
    ben: { eb: "BENEFITS", t: "What the Shop Gains", st: "New guests and help with handling bookings", i: [["New guests", "Reach foreign travelers through a 13-language website."], ["Less chat to handle", "Uncle Day answers chat messages first."], ["Simpler bookings", "Only requests checked by staff are passed to the shop."], ["Results-based cost", "No upfront fee; a fee applies only when the guest has visited."], ["Promotional material", "Uncle Day makes and posts the price list and the intro page."]] },
    stp: { eb: "NEXT STEPS", t: "Process", st: "Six steps from proposal to partnership", i: [["Proposal meeting", "Discuss terms"], ["Confirm details", "Hours · menu"], ["Sign contract", "Yearly"], ["Update details", "Intro · photos"], ["Update price list", "Check menu · prices"], ["Start partnership", "Keep sending guests"]], bt: "To agree first", bNeg: "Settlement cycle and payment method · Scope of use for photos and price lists", bPer: "Payment method · Scope of use for photos and price lists" },
    early: { rbA: "FOUNDING PARTNER", rbB: "Early partners only", nf: 0, pre: "A special offer just for", anon: "our partner shops", stamp: "FREE", k1: "Top banner on the home page", v1: "Free posting", s1: "Will become paid later · free if you start now", k2: "Social media", v2: "Promo video posting", s2: "Your promo video is shared on Uncle Day's social channels", bt: "Only for early partner shops", bb: "Free banner posting will become paid in the future" },
    end: { l: n => [`Uncle Day will bring`, `guests to ${n}`, "Shall we get started?"], q1: "Intro for shop owners", q2: "Uncle Day website", note: "Please review at your leisure, and feel free to tell us if you'd like to adjust anything." }
  }
};

/* ---------- 디자인 (960×540 = 16:9 · 인쇄 한 장 = 한 쪽) ---------- */
const PP_CSS = `
*{box-sizing:border-box;margin:0;padding:0}
html,body{background:#d9d4c7}
body{-webkit-print-color-adjust:exact;print-color-adjust:exact;font-family:var(--ff);color:#12284C}
.sl{position:relative;width:960px;height:540px;overflow:hidden;background:#FBF3E1;margin:0 auto 16px;break-after:page;page-break-after:always}
.sl::before{content:"";position:absolute;left:0;right:0;top:0;height:8px;background:#F06000}
.sl:last-child{break-after:auto;page-break-after:auto;margin-bottom:0}
.eb{position:absolute;left:65px;top:26px;font-size:13px;font-weight:700;color:#C45100;letter-spacing:.02em;white-space:nowrap}
.tt{position:absolute;left:65px;top:52px;font-size:29px;font-weight:700;line-height:1.2;color:#12284C;width:640px;white-space:nowrap}
.st{position:absolute;left:65px;top:109px;width:700px;font-size:15px;line-height:1.35;color:#5b6677;white-space:nowrap}
.lg{position:absolute;right:62px;top:14px;width:142px}
.ft{position:absolute;left:57px;right:57px;bottom:24px;height:30px;border-top:3px solid rgba(18,40,76,.08);padding-top:8px;display:flex;justify-content:space-between;font-size:11px;color:#667085}
.g{position:absolute;left:57px;width:846px;display:grid;gap:20px;grid-auto-rows:minmax(0,1fr)}
.cd{position:relative;background:#fff;border-radius:24px;box-shadow:0 4px 12px rgba(18,40,76,.13);padding:22px 26px;overflow:hidden}
.cd.nv{background:#12284C;color:#fff}
.cd .k{font-size:13px;font-weight:700;color:#C45100;line-height:1.25}
.cd.nv .k{color:#FFB070}
.cd .v{font-size:36px;font-weight:700;line-height:1.15;margin-top:14px;white-space:nowrap}
.cd .v.m{font-size:28px}
.cd .s{font-size:12px;line-height:1.4;color:#5b6677;margin-top:12px}
.cd.nv .s{color:#e8ecf3}
.cd.tc{padding:20px 26px 18px 30px}
.cd.tc::before{content:"";position:absolute;left:0;top:22px;width:6px;height:26px;background:#F06000;border-radius:0 3px 3px 0}
.cd.tc .h{font-size:16px;font-weight:700;line-height:1.3}
.cd .b,.cd .s{word-break:keep-all;overflow-wrap:break-word}
.cd.tc .b{font-size:13px;line-height:1.5;color:#5b6677;margin-top:18px}
.cd.sm .k{font-size:13px}.cd.sm .v{font-size:28px;margin-top:12px}
.cd .url{font-size:18px;font-weight:700;margin-left:10px}
.cd.tc .h .url{margin-left:12px}
.qr{display:flex;flex-direction:column;align-items:center;justify-content:center;padding:14px}
.qr svg{width:110px;height:110px;display:block}
.qr .c{font-size:12px;font-weight:700;margin-top:8px;text-align:center;line-height:1.25}
.cover .logo{position:absolute;left:58px;top:50px;width:260px}
.cover .eb{top:213px;font-size:15px}
.cover .ct{position:absolute;left:65px;top:250px;width:520px;font-size:34px;font-weight:700;line-height:1.28;color:#12284C}
.cover .dt{position:absolute;left:65px;top:403px;font-size:16px;color:#5b6677}
.cover .tg{position:absolute;left:605px;width:317px;top:346px;text-align:center;font-size:13px;color:#5b6677}
.cover .ill{position:absolute;left:605px;top:209px;width:317px}
.cover .bar{position:absolute;left:0;right:0;bottom:0;height:10px;background:#12284C}
.cover .meta{position:absolute;left:65px;top:430px;font-size:13px;color:#5b6677}
.tb{position:absolute;left:57px;top:158px;width:846px;border-collapse:collapse;font-size:15px;background:#fff}
.tb th{background:#12284C;color:#fff;text-align:left;font-weight:700;padding:10px 16px;font-size:15px}
.tb td{padding:11px 16px;line-height:1.3}
.tb td:first-child{font-weight:700;width:260px}
.tb tr:nth-child(odd) td{background:#fff}.tb tr:nth-child(even) td{background:#F3E6C8}
.stp{position:absolute;left:57px;width:846px;top:196px;display:grid;grid-template-columns:repeat(6,1fr);text-align:center}
.stp::before{content:"";position:absolute;left:8%;right:8%;top:24px;height:2px;background:#F06000}
.stp .n{position:relative;width:50px;height:50px;border-radius:50%;background:#F06000;color:#fff;font-size:20px;font-weight:700;line-height:50px;margin:0 auto;box-shadow:0 3px 8px rgba(18,40,76,.25)}
.stp .n.l{background:#12284C}
.stp .a{font-size:14px;font-weight:700;margin-top:22px;line-height:1.25;padding:0 4px}
.stp .z{font-size:11.5px;color:#5b6677;margin-top:36px;line-height:1.3;padding:0 4px}
.end{background:#FBF3E1}
.end .logo{position:absolute;left:58px;top:56px;width:230px}
.end .msg{position:absolute;left:65px;top:196px;width:540px;font-size:30px;font-weight:700;line-height:1.28;color:#12284C}
.end .qs{position:absolute;right:45px;top:194px;display:flex;gap:50px}
.end .q{width:123px;text-align:center;font-size:12.5px;font-weight:700}
.end .q svg{width:123px;height:123px;display:block;margin-bottom:10px}
.end .nt{position:absolute;left:65px;top:344px;width:560px;font-size:17px;font-weight:500;line-height:1.4;color:#3F4F6B}
.end .lk{position:absolute;left:65px;top:420px;font-size:14px;color:#12284C}.end .lk a{color:#C45100;font-weight:700;text-decoration:none}
.end .bt{position:absolute;left:0;right:0;bottom:0;height:66px;background:#12284C;color:#fff;font-size:16px;padding:22px 65px}
.sl.early{background:radial-gradient(circle at 84% 34%,transparent 0,transparent 16%,rgba(251,243,225,.6) 80%),repeating-conic-gradient(from 0deg at 84% 34%,rgba(240,96,0,.09) 0deg 6deg,transparent 6deg 12deg),#FBF3E1}
.sl.early .lg{top:24px;right:50px;width:128px}
.sl.early .rb{position:absolute;left:0;top:16px;height:56px;padding:0 54px 0 65px;display:flex;align-items:center;gap:16px;background:linear-gradient(90deg,#F06000,#FF8A3D);color:#fff;white-space:nowrap;clip-path:polygon(0 0,100% 0,calc(100% - 24px) 50%,100% 100%,0 100%)}
.sl.early .rb b{font-size:25px;font-weight:800;letter-spacing:.04em}
.sl.early .rb span{background:#fff;color:#C45100;border-radius:999px;padding:5px 16px;font-size:15px;font-weight:800;line-height:1.2}
.sl.early .rs{position:absolute;left:0;top:72px;width:520px;height:8px;background:linear-gradient(180deg,rgba(18,40,76,.2),rgba(18,40,76,0))}
.sl.early .rf{position:absolute;left:0;top:72px;width:20px;height:14px;background:#8F3A00;clip-path:polygon(0 0,100% 0,0 100%)}
.sl.early .etl{position:absolute;left:65px;top:92px;width:700px;height:128px;font-size:46px;font-weight:800;line-height:1.18;color:#12284C}
.sl.early .etl span{display:block}
.sl.early .etl .l1{margin-bottom:2px}
.sl.early .etl em{font-style:normal;font-size:1.3em;color:#C45100;padding:0 .1em;background:linear-gradient(transparent 62%,#FFE3C4 62%,#FFE3C4 94%,transparent 94%);-webkit-box-decoration-break:clone;box-decoration-break:clone}
.sl.early .etl i{font-style:normal;font-size:.8em}
.sl.early .ecs{top:228px;height:160px;gap:26px}
.cpw{border-radius:22px;box-shadow:0 14px 20px -10px rgba(18,40,76,.5)}
.cp{position:relative;height:100%;box-sizing:border-box;padding:22px 30px;border-radius:22px;text-align:center;display:flex;flex-direction:column;justify-content:center;background:#fff;border:3px solid #F3E6C8;color:#12284C;-webkit-mask:radial-gradient(circle 17px at 0 50%,transparent 97%,#000) left/51% 100% no-repeat,radial-gradient(circle 17px at 100% 50%,transparent 97%,#000) right/51% 100% no-repeat;mask:radial-gradient(circle 17px at 0 50%,transparent 97%,#000) left/51% 100% no-repeat,radial-gradient(circle 17px at 100% 50%,transparent 97%,#000) right/51% 100% no-repeat}
.cp::after{content:"";position:absolute;inset:9px;border:2px dashed #FFC88F;border-radius:14px;pointer-events:none}
.cp.nv{background:linear-gradient(180deg,#24467C 0,#12284C 34%,#0A1A33 100%);border-color:#0A1A33;color:#fff}
.cp .k{font-size:14px;font-weight:800;color:#C45100;letter-spacing:.02em}.cp.nv .k{color:#FFC88F}
.cp .v{font-size:40px;font-weight:800;line-height:1.1;margin-top:10px;white-space:nowrap}
.cp .s{font-size:13px;line-height:1.45;margin-top:12px;color:#5b6677}.cp.nv .s{color:#e8ecf3}
.stw{position:absolute;left:786px;top:112px;width:144px;height:144px;transform:rotate(-10deg)}
.stp2{position:absolute;inset:0;background:#8F3A00;clip-path:polygon(50.0% 0.0%,59.6% 8.1%,71.7% 5.0%,76.8% 16.4%,89.1% 18.8%,88.7% 31.3%,98.7% 38.9%,93.0% 50.0%,98.7% 61.1%,88.7% 68.7%,89.1% 81.2%,76.8% 83.6%,71.7% 95.0%,59.6% 91.9%,50.0% 100.0%,40.4% 91.9%,28.3% 95.0%,23.2% 83.6%,10.9% 81.2%,11.3% 68.7%,1.3% 61.1%,7.0% 50.0%,1.3% 38.9%,11.3% 31.3%,10.9% 18.8%,23.2% 16.4%,28.3% 5.0%,40.4% 8.1%);display:flex;align-items:center;justify-content:center}
.stp2::before{content:"";position:absolute;inset:6px;background:#F06000;clip-path:polygon(50.0% 0.0%,59.6% 8.1%,71.7% 5.0%,76.8% 16.4%,89.1% 18.8%,88.7% 31.3%,98.7% 38.9%,93.0% 50.0%,98.7% 61.1%,88.7% 68.7%,89.1% 81.2%,76.8% 83.6%,71.7% 95.0%,59.6% 91.9%,50.0% 100.0%,40.4% 91.9%,28.3% 95.0%,23.2% 83.6%,10.9% 81.2%,11.3% 68.7%,1.3% 61.1%,7.0% 50.0%,1.3% 38.9%,11.3% 31.3%,10.9% 18.8%,23.2% 16.4%,28.3% 5.0%,40.4% 8.1%)}
.stp2::after{content:"";position:absolute;inset:18px;border:3px dashed #fff;border-radius:50%}
.stp2 span{position:relative;z-index:1;display:block;width:84px;color:#fff;font-size:30px;font-weight:800;letter-spacing:.02em;text-align:center;line-height:1.02}.stp2 span.two{font-size:26px}
.spk{position:absolute;background:#FF8A3D;clip-path:polygon(50% 0,60% 40%,100% 50%,60% 60%,50% 100%,40% 60%,0 50%,40% 40%)}
.sl.early .ebt{position:absolute;left:0;right:0;top:408px;min-height:66px;padding:10px 57px;background:#12284C;color:#fff;font-size:15.5px;line-height:1.45;display:flex;align-items:center;gap:14px}
.sl.early .ebt b{font-weight:800;font-size:21px;color:#FF9D57;white-space:nowrap}
.sl.early .ebt span{color:#fff}
@page{size:960px 540px;margin:0}
@media print{html,body{background:none}.sl{margin:0}}
`;

/* ---------- 입력값 → 슬라이드 ---------- */
const ppEsc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
function ppQr(url) {
  try { const q = qrcode(0, "M"); q.addData(url); q.make(); return q.createSvgTag({ cellSize: 6, margin: 0, scalable: true }); } catch (e) { return ""; }
}
function ppUrls(d) {
  const lg = d.lang === "ko" ? "" : "?lang=" + d.lang;
  return { page: `${PP_BASE}/s/${d.id}/${lg}`, pageShow: `www.uncleday.com/s/${d.id}/`, video: `${PP_BASE}/gioi-thieu.html${d.lang === "ko" ? "?lang=ko" : ""}`, videoShow: `www.uncleday.com/gioi-thieu.html${d.lang === "ko" ? "?lang=ko" : ""}`, site: `${PP_BASE}/${lg}` };
}
const ppNum = v => { const n = String(v == null ? "" : v).replace(/[^\d.]/g, ""); return n === "" ? "" : n; };

function ppSlides(d) {
  const T = PP_T[d.lang], U = ppUrls(d), name = d.name || "", rate = ppNum(d.rate) || "20";
  const per = d.settle === "per";
  const hasExpo = !!ppNum(d.expo), hasRes = !!(ppNum(d.guests) || ppNum(d.receipts));
  const S = [];   // { cls, html }
  const hd = (eb, t, st) => `<div class="eb">${ppEsc(eb)}</div><div class="tt">${ppEsc(t)}</div>${st ? `<div class="st">${ppEsc(st)}</div>` : ""}<img class="lg" src="${PP_BASE}/images/logo-full.webp" alt="">`;
  const card = (o) => `<div class="cd ${o.nv ? "nv" : ""} ${o.cls || ""}"><div class="k">${ppEsc(o.k)}</div><div class="v ${o.m ? "m" : ""}">${ppEsc(o.v)}</div>${o.s ? `<div class="s">${ppEsc(o.s)}</div>` : ""}</div>`;
  const tcard = (h, b, extra) => `<div class="cd tc"><div class="h">${ppEsc(h)}${extra || ""}</div>${b ? `<div class="b">${ppEsc(b)}</div>` : ""}</div>`;

  // 1 표지
  const tagLine = d.coverTag && (d.city || d.cat) ? `<div class="meta">${ppEsc([d.city, d.cat].filter(Boolean).join(" · "))}</div>` : "";
  S.push({ cls: "cover", html: `<img class="logo" src="${PP_BASE}/images/logo-full.webp" alt=""><div class="eb">${T.cover.eb}</div><div class="ct">${ppEsc(T.cover.t1(name))}<br>${ppEsc(T.cover.t2 instanceof Function ? T.cover.t2(name) : T.cover.t2)}</div><div class="dt">${ppEsc(T.date(d.date))}  |  ${ppEsc(T.brand)}</div>${tagLine}<img class="ill" src="${PP_BASE}/images/story-faces.webp" alt=""><div class="tg">${ppEsc(T.cover.tag)}</div><div class="bar"></div>`, nofoot: true });
  // 2 한눈에
  S.push({ html: `${hd(T.sum.eb, T.sum.t, T.sum.st)}<div class="g" style="top:165px;grid-template-columns:repeat(3,1fr);height:165px">${card({ nv: 1, k: T.sum.fee, v: rate + "%", s: T.sum.feeS })}${card({ k: T.sum.when, v: T.sum.whenV, m: 1, s: T.sum.whenS })}${card({ k: T.sum.term, v: T.sum.termV, s: T.sum.termS })}</div><div class="g" style="top:352px;grid-template-columns:1fr 1fr;height:132px">${tcard(T.sum.payT, T.sum.payB)}${tcard(per ? T.sum.perT : T.sum.negT, per ? T.sum.perB : T.sum.negB)}</div>` });
  // 3 소개
  // 지역 카드: 도시를 나열하지 않고 '엉클데이가 안내하는 모든 지역'으로 써요 (도시가 늘어도 문구는 그대로)
  const cityV = T.about.cityV, cityS = T.about.cityS;
  const shopsV = d.shopsMode === "num" && ppNum(d.shopsN) ? T.about.shopsV(ppNum(d.shopsN)) : T.about.grow;
  S.push({ html: `${hd(T.about.eb, T.about.t, T.about.st)}<div class="g" style="top:165px;grid-template-columns:178px 178px 178px 1fr;height:138px">${card({ cls: "sm", k: T.about.shops, v: shopsV, m: shopsV === T.about.grow })}${card({ cls: "sm", k: T.about.city, v: cityV, s: cityS })}${card({ cls: "sm", k: T.about.lang, v: T.about.langV })}${card({ nv: 1, cls: "sm", k: T.about.nv, v: T.about.nvV, m: 1 })}</div><div class="g" style="top:325px;grid-template-columns:repeat(3,1fr);height:157px">${tcard(T.about.c1, T.about.c1b)}${tcard(T.about.c2, T.about.c2b)}${tcard(T.about.c3, T.about.c3b)}</div>` });
  // 4 노출 수 장 | 업체 페이지 장
  const priv = d.privNote ? ` ${T.page.priv}` : "";
  const addrCard = `<div class="g" style="top:346px;grid-template-columns:1fr 168px;height:136px;gap:16px"><div class="cd tc" style="padding-top:26px"><div class="h">${ppEsc(T.page.addr)}<span class="url">${ppEsc(U.pageShow)}</span></div><div class="b">${ppEsc(T.page.body + priv)}</div></div><div class="cd qr">${ppQr(U.page)}<div class="c">${ppEsc(T.page.qr)}</div></div></div>`;
  if (hasExpo) {
    const menuN = ppNum(d.menuN);
    const c1 = card({ nv: 1, k: T.expo.k1, v: T.expo.v1(ppNum(d.expo)), s: T.expo.s1(d.expoPeriod, name) });
    const c2 = menuN ? card({ k: T.expo.k2, v: T.expo.v2(menuN), s: T.expo.s2 }) : card({ k: T.expo.kl, v: T.expo.vl, m: 1, s: T.expo.sl });
    const c3 = hasRes ? card({ k: T.expo.k3, v: T.expo.v3, m: 1, s: T.expo.s3 }) : (menuN ? card({ k: T.expo.kl, v: T.expo.vl, m: 1, s: T.expo.sl }) : card({ k: T.page.k2, v: T.page.v2, m: 1, s: T.page.s2 }));
    S.push({ html: `${hd(T.page.eb(name.toUpperCase()), T.expo.t(name), hasRes ? T.expo.st1 : T.expo.st0)}<div class="g" style="top:165px;grid-template-columns:repeat(3,1fr);height:165px">${c1}${c2}${c3}</div>${addrCard}` });
  } else {
    S.push({ html: `${hd(T.page.eb(name.toUpperCase()), T.page.t, T.page.st)}<div class="g" style="top:165px;grid-template-columns:repeat(3,1fr);height:165px">${card({ nv: 1, k: T.page.k1, v: T.page.v1, m: 1, s: T.page.s1 })}${card({ k: T.page.k2, v: T.page.v2, m: 1, s: T.page.s2 })}${card({ k: T.page.k3, v: T.page.v3, m: 1, s: T.page.s3 })}</div>${addrCard}` });
  }
  // 5 예약 현황 (선택)
  if (hasRes) {
    const cs = [];
    if (ppNum(d.guests)) cs.push(card({ nv: 1, k: T.res.k1, v: T.res.v1(ppNum(d.guests)), s: T.res.s1 }));
    if (ppNum(d.receipts)) cs.push(card({ nv: !cs.length, k: T.res.k2, v: T.res.v2(ppNum(d.receipts)), s: T.res.s2 }));
    cs.push(card({ k: T.res.k3, v: T.res.v3, m: 1, s: T.res.s3 }));
    S.push({ html: `${hd(T.res.eb, T.res.t(name), T.res.st(d.asof))}<div class="g" style="top:165px;grid-template-columns:repeat(${cs.length},1fr);height:165px">${cs.join("")}</div><div class="g" style="top:352px;grid-template-columns:1fr;height:132px">${tcard(T.res.bt, T.res.bb)}</div>` });
  }
  // 6 맡는 일
  const wi = T.what.i.map((x, i) => `<div class="cd tc" style="padding-top:22px"><div class="h">${String(i + 1).padStart(2, "0")}&nbsp; ${ppEsc(x[0])}</div><div class="b">${ppEsc(x[1])}</div></div>`).join("");
  S.push({ html: `${hd(T.what.eb, T.what.t, T.what.st)}<div class="g" style="top:158px;grid-template-columns:repeat(3,1fr);grid-template-rows:1fr 1fr;height:324px">${wi}</div>` });
  // 7 수수료
  const rows = [...T.com.rows(rate), per ? T.com.setPer : T.com.setNeg, ...T.com.tail];
  S.push({ html: `${hd(T.com.eb, T.com.t, T.com.st(rate))}<table class="tb"><tr><th>${ppEsc(T.com.h1)}</th><th>${ppEsc(T.com.h2)}</th></tr>${rows.map(r => `<tr><td>${ppEsc(r[0])}</td><td>${ppEsc(r[1])}</td></tr>`).join("")}</table>` });
  // 8 얻는 것
  const bi = T.ben.i.map(x => tcard(x[0], x[1]));
  S.push({ html: `${hd(T.ben.eb, T.ben.t, T.ben.st)}<div class="g" style="top:158px;grid-template-columns:repeat(3,1fr);height:152px">${bi.slice(0, 3).join("")}</div><div class="g" style="top:331px;grid-template-columns:1fr 1fr;height:151px">${bi.slice(3).join("")}</div>` });
  // 9 절차
  const si = T.stp.i.map((x, i) => `<div><div class="n ${i === 5 ? "l" : ""}">${i + 1}</div><div class="a">${ppEsc(x[0])}</div><div class="z">${ppEsc(x[1])}</div></div>`).join("");
  S.push({ html: `${hd(T.stp.eb, T.stp.t, T.stp.st)}<div class="stp">${si}</div><div class="g" style="top:367px;grid-template-columns:1fr;height:116px">${tcard(T.stp.bt, per ? T.stp.bPer : T.stp.bNeg)}</div>` });
  // 10 초기 입점 혜택 (선택) — 특별한 느낌의 전단지 장 (리본 · 큰 제목 · 도장 · 쿠폰 카드)
  const ec = [];
  const coupon = (o) => `<div class="cpw"><div class="cp ${o.nv ? "nv" : ""}"><div class="k">${ppEsc(o.k)}</div><div class="v">${ppEsc(o.v)}</div><div class="s">${ppEsc(o.s)}</div></div></div>`;
  if (d.earlyBanner) ec.push(coupon({ nv: 1, k: T.early.k1, v: T.early.v1, s: T.early.s1 }));
  if (d.earlyVideo) ec.push(coupon({ nv: !ec.length, k: T.early.k2, v: T.early.v2, s: T.early.s2 }));
  if (ec.length) {
    const E = T.early, en = String(d.earlyName || "").trim() || name || E.anon;
    const title = E.nf ? `<span class="l1"><em>${ppEsc(en)}</em><i>${ppEsc(E.suf)}</i></span><span class="l2">${ppEsc(E.post)}</span>` : `<span class="l1">${ppEsc(E.pre)}</span><span class="l2"><em>${ppEsc(en)}</em></span>`;
    S.push({ cls: "early", html: `<div class="rb"><b>${ppEsc(E.rbA)}</b><span>${ppEsc(E.rbB)}</span></div><i class="rs"></i><i class="rf"></i><img class="lg" src="${PP_BASE}/images/logo-full.webp" alt=""><div class="etl">${title}</div><div class="g ecs" style="grid-template-columns:repeat(${ec.length},1fr)">${ec.join("")}</div>${d.earlyBanner ? `<div class="stw"><div class="stp2"><span${/\s/.test(E.stamp) ? ' class="two"' : ""}>${ppEsc(E.stamp)}</span></div></div>` : ""}<i class="spk" style="left:22px;top:118px;width:20px;height:20px"></i><i class="spk" style="left:738px;top:34px;width:18px;height:18px"></i><i class="spk" style="left:926px;top:300px;width:22px;height:22px"></i><i class="spk" style="left:26px;top:386px;width:14px;height:14px"></i><div class="ebt"><b>${ppEsc(E.bt)}</b>${d.earlyBanner ? `<span>${ppEsc(E.bb)}</span>` : ""}</div>` });
  }
  // 마무리
  const L = T.end.l(name);
  S.push({ cls: "end", nofoot: true, html: `<img class="logo" src="${PP_BASE}/images/logo-full.webp" alt=""><div class="msg">${L.map(ppEsc).join("<br>")}</div><div class="qs"><div class="q">${ppQr(U.video)}${ppEsc(T.end.q1)}</div><div class="q">${ppQr(U.site)}${ppEsc(T.end.q2)}</div></div><div class="nt">${ppEsc(T.end.note)}</div><div class="lk"><b>${ppEsc(T.end.q1)}</b> <a href="${ppEsc(U.video)}">${ppEsc(U.videoShow)}</a></div><div class="bt">${ppEsc(T.brand)}  |  TODAY IS YOUR SPECIAL DAY  |  www.uncleday.com</div>` });
  return S;
}
function ppDoc(d, zoom) {
  const T = PP_T[d.lang], S = ppSlides(d);
  const body = S.map((s, i) => `<section class="sl ${s.cls || ""}">${s.html}${s.nofoot ? "" : `<div class="ft"><span>${ppEsc(T.brand)} · TODAY IS YOUR SPECIAL DAY · www.uncleday.com</span><span>${i + 1}</span></div>`}</section>`).join("");
  return `<!DOCTYPE html><html lang="${d.lang}"><head><meta charset="utf-8"><title>${ppEsc(T.brand)} — ${ppEsc(d.name || "")}</title>
<link rel="stylesheet" href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Roboto:wght@400;500;700&display=swap">
<style>:root{--ff:${T.font}}${PP_CSS}${zoom ? `html{zoom:${zoom}}` : ""}</style></head><body>${body}<script>(function(){function fit(){document.querySelectorAll(".tt,.st,.cd .v,.cp .v,.rb,.stp2 span,.etl").forEach(function(e){var f=parseFloat(getComputedStyle(e).fontSize),min=e.matches(".st")?12:e.matches(".tt")?20:e.matches(".etl")?20:e.matches(".rb,.stp2 span")?19:16;while((e.scrollWidth>e.clientWidth+1||(e.matches(".etl")&&e.scrollHeight>e.clientHeight+1))&&f>min){f-=1;e.style.fontSize=f+"px"}})}fit();if(document.fonts&&document.fonts.ready)document.fonts.ready.then(fit);window.addEventListener("load",fit)})()<\/script></body></html>`;
}

/* ---------- 입력 칸 · 창 ---------- */
function ppDefaults(s, lang) {
  const m = (typeof META !== "undefined" && META[s.id]) || {};
  const nm = s.name || {};
  const cityId = s.city, c = (typeof CITIES !== "undefined" ? CITIES : []).find(x => x.id === cityId);
  const cat = typeof catOf === "function" ? catOf(s.cat) : null;
  const pick = o => o && (o[lang] || o.en || o.ko) || "";
  return {
    id: s.id, lang, name: lang === "ko" ? (nm.ko || nm.en || "") : lang === "vi" ? (nm.vi || nm.en || nm.ko || "") : (nm.en || nm.ko || ""),
    city: pick(c && c.name), cat: pick(cat && cat.name), coverTag: false, rate: "20", settle: "per", date: new Date(),
    expo: "", expoPeriod: "", menuN: String((s.menu || []).length || ""), guests: "", receipts: "", asof: "",
    shopsMode: "grow", shopsN: "", earlyBanner: true, earlyVideo: true, earlyName: "", privNote: m.published === false, _privAuto: m.published === false
  };
}
async function openProposal(shopId) {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;
  if (typeof ROLE !== "undefined" && ROLE !== "full") { toast("관리자만 쓸 수 있어요"); return; }
  const s = (typeof shops !== "undefined" ? shops : []).find(x => x.id === shopId);
  if (!s) { toast("업체를 먼저 저장해 주세요"); return; }
  if (typeof qrcode !== "function") { toast("QR 도구를 불러오지 못했어요 · 새로고침해 주세요"); return; }
  let saved = null;
  try { const r = await sb.from("settings").select("value").eq("key", "proposal:" + s.id).maybeSingle(); saved = r.data && r.data.value; } catch (e) { /* 저장값 없이 시작 */ }
  let lang = (saved && saved.lang) || "ko";
  let d = ppDefaults(s, lang);
  if (saved) { Object.assign(d, saved.fields || {}); d.lang = lang; d.id = s.id; d.date = saved.fields && saved.fields.date ? new Date(saved.fields.date) : new Date(); }
  const edited = new Set((saved && saved.edited) || []);
  const el = document.createElement("div"); el.className = "overlay center"; el.style.zIndex = 90;
  const F = (id, label, inner) => `<label class="f"><span>${label}</span>${inner}</label>`;
  el.innerHTML = `<div class="modal task-modal" style="width:min(1280px,calc(100% - 24px));max-height:calc(100vh - 24px);display:flex;flex-direction:column"><h2>📄 제안서 만들기 · ${ppEsc((s.name && (s.name.ko || s.name.en)) || s.id)} <small class="hint">입력 칸을 고치면 오른쪽 미리보기가 바로 바뀌어요</small></h2>
  <div style="display:grid;grid-template-columns:340px 1fr;gap:14px;overflow:hidden;min-height:0;flex:1">
   <div id="ppForm" style="overflow:auto;padding-right:6px;font-size:13px">
    ${F("lang", "문서 언어", `<select id="ppLang">${Object.entries(PP_LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`)}
    ${F("name", "업체명", `<input id="ppName" data-k="name" autocomplete="off">`)}
    <div class="two">${F("city", "도시", `<input data-k="city" autocomplete="off">`)}${F("cat", "분야", `<input data-k="cat" autocomplete="off">`)}</div>
    <label class="chk"><input type="checkbox" data-k="coverTag"> 표지에 도시 · 분야 표시</label>
    <div class="two">${F("rate", "수수료율 (%)", `<input data-k="rate" inputmode="decimal" autocomplete="off">`)}${F("settle", "정산 방식", `<select data-k="settle"><option value="per">건별 정산 (기본)</option><option value="neg">협의</option></select>`)}</div>
    ${F("date", "문서 날짜", `<input type="date" id="ppDate">`)}
    <fieldset class="box" style="margin:10px 0"><legend>📈 노출 수 장 (선택 · 노출 수를 적으면 장이 생겨요)</legend>
     <div class="two">${F("expo", "구글 노출 수", `<input data-k="expo" inputmode="numeric" autocomplete="off">`)}${F("expoPeriod", "기간", `<input data-k="expoPeriod" placeholder="예: 2026.11.07 ~ 12.01" autocomplete="off">`)}</div>
     ${F("menuN", "메뉴 수 (업체 데이터에서 자동)", `<input data-k="menuN" inputmode="numeric" autocomplete="off">`)}</fieldset>
    <fieldset class="box" style="margin:10px 0"><legend>🗓 예약 현황 장 (선택 · 숫자를 적으면 장이 생겨요)</legend>
     <div class="two">${F("guests", "예약 손님 수", `<input data-k="guests" inputmode="numeric" autocomplete="off">`)}${F("receipts", "접수 건수", `<input data-k="receipts" inputmode="numeric" autocomplete="off">`)}</div>
     ${F("asof", "기준일", `<input data-k="asof" placeholder="예: 12/20" autocomplete="off">`)}</fieldset>
    <fieldset class="box" style="margin:10px 0"><legend>게시 업체 수 표시</legend>
     <label class="chk"><input type="radio" name="ppShops" value="grow"> 숫자 없이 '늘어나는 중' (기본)</label>
     <label class="chk"><input type="radio" name="ppShops" value="num"> 숫자로 쓰기 <input data-k="shopsN" inputmode="numeric" style="width:70px" autocomplete="off"></label></fieldset>
    <fieldset class="box" style="margin:10px 0"><legend>초기 입점 혜택 장</legend>
     ${F("earlyName", "혜택 제목에 쓸 이름 (선택)", `<input data-k="earlyName" autocomplete="off" placeholder="비우면 업체명 · 길면 짧게 (예: 순 스파)">`)}
     <label class="chk"><input type="checkbox" data-k="earlyBanner"> 메인 배너 무료 게시</label>
     <label class="chk"><input type="checkbox" data-k="earlyVideo"> SNS 홍보영상</label>
     <div class="hint">둘 다 끄면 이 장이 통째로 빠져요</div></fieldset>
    <label class="chk"><input type="checkbox" data-k="privNote"> 업체 페이지 비공개 안내 문구 <span class="hint" id="ppPrivHint"></span></label>
    <fieldset class="box" style="margin:10px 0"><legend>📨 업체에 보낼 전달 문구</legend>
     <div class="hint" style="margin:0 0 6px">PDF 파일과 함께 메신저로 보내세요 (자동으로 보내지 않아요 · 문구는 고쳐서 써도 돼요)</div>
     ${F("ppMsgLg", "문구 언어", `<select id="ppMsgLg">${Object.entries(PP_LANGS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select>`)}
     <textarea id="ppMsg" style="width:100%;min-height:210px;font-size:13px;line-height:1.5;margin-top:6px"></textarea>
     <div class="btn-row" style="margin-top:6px"><button type="button" class="btn sm main" id="ppMsgCp">📋 전달 문구 복사</button></div></fieldset>
    <div class="hint" style="margin-top:10px">총 건수 · 비율 · 순위처럼 역산되는 숫자는 쓰지 않는 것이 원칙이에요. 숫자는 '이만큼 하고 있다'는 뜻으로만 적어 주세요.</div>
   </div>
   <div style="display:flex;flex-direction:column;min-height:0"><iframe id="ppPrev" title="미리보기" style="flex:1;width:100%;border:1px solid #d6d0c2;border-radius:10px;background:#d9d4c7;min-height:420px"></iframe><div class="hint" id="ppCount" style="margin-top:6px"></div></div>
  </div>
  <div class="btns"><button class="btn" data-no>닫기</button><button class="btn" id="ppSave">💾 입력값 저장</button><button class="btn" id="ppPrint">🖨 인쇄 창으로 저장</button><button class="btn main" id="ppPdf">⬇️ PDF 파일 받기</button></div></div>`;
  document.body.appendChild(el);
  const prev = el.querySelector("#ppPrev");
  const fillForm = () => {
    el.querySelector("#ppLang").value = d.lang;
    el.querySelectorAll("[data-k]").forEach(i => { const k = i.dataset.k; if (i.type === "checkbox") i.checked = !!d[k]; else i.value = d[k] == null ? "" : d[k]; });
    el.querySelector("#ppDate").value = ppIso(d.date);
    el.querySelectorAll("[name=ppShops]").forEach(r => r.checked = r.value === d.shopsMode);
    el.querySelector("#ppPrivHint").textContent = d._privAuto ? "(비공개 업체라 자동으로 켜짐)" : "";
  };
  let tmr = null;
  const render = () => {
    clearTimeout(tmr); tmr = setTimeout(() => {
      const w = prev.clientWidth || 700; prev.srcdoc = ppDoc(d, Math.max(.3, (w - 40) / 980).toFixed(3));
      el.querySelector("#ppCount").textContent = `슬라이드 ${ppSlides(d).length}장 · 문서 언어 ${PP_LANGS[d.lang]}`;
    }, 120);
  };
  const stamp = () => { const f = { ...d }; delete f.id; delete f.lang; delete f._privAuto; f.date = ppIso(d.date); return f; };
  el.addEventListener("input", ev => {
    const i = ev.target;
    if (i.id === "ppDate") { d.date = i.value ? new Date(i.value + "T12:00:00") : new Date(); render(); return; }
    if (i.name === "ppShops") { d.shopsMode = i.value; render(); return; }
    const k = i.dataset && i.dataset.k; if (!k) return;
    d[k] = i.type === "checkbox" ? i.checked : i.value;
    if (["name", "city", "cat"].includes(k)) edited.add(k);
    if (k === "privNote") { d._privAuto = false; el.querySelector("#ppPrivHint").textContent = ""; }
    render();
  });
  el.querySelector("#ppLang").onchange = ev => {
    d.lang = ev.target.value;
    const dd = ppDefaults(s, d.lang);
    ["name", "city", "cat"].forEach(k => { if (!edited.has(k)) d[k] = dd[k]; });
    fillForm(); render();
  };
  el.querySelector("[data-no]").onclick = () => el.remove();
  el.querySelector("#ppSave").onclick = async () => {
    try { await q(sb.from("settings").upsert({ key: "proposal:" + s.id, value: { lang: d.lang, fields: stamp(), edited: [...edited], by: (ME.email || "").toLowerCase(), at: new Date().toISOString() } }), "제안서 입력값 저장"); toast("입력값을 저장했어요 ✅"); } catch (e) { /* q 가 안내함 */ }
  };
  el.querySelector("#ppPrint").onclick = () => ppPrint(d);
  el.querySelector("#ppPdf").onclick = async ev => {
    const b = ev.currentTarget; if (b.disabled) return; b.disabled = true; const t0 = b.textContent; b.textContent = "만드는 중…";
    try { const r = await ppPdfFile(d); toast(`PDF ${r.pages}쪽을 내려받았어요 ✅`); }
    catch (e) { toast("PDF 파일을 만들지 못했어요 · '인쇄 창으로 저장'을 써 주세요 (" + (e && e.message || e) + ")", 6000); }
    finally { b.disabled = false; b.textContent = t0; }
  };
  const msgBox = el.querySelector("#ppMsg"), msgLg = el.querySelector("#ppMsgLg"); let msgEdited = false;
  const msgFill = () => { if (!msgEdited) msgBox.value = ppMsg(msgLg.value, d.name); };
  msgLg.value = d.lang; msgBox.oninput = () => { msgEdited = true; };
  msgLg.onchange = () => { msgEdited = false; msgFill(); };
  el.addEventListener("input", ev => { if (ev.target && ev.target.dataset && ev.target.dataset.k === "name") msgFill(); });
  el.querySelector("#ppLang").addEventListener("change", ev => { msgLg.value = ev.target.value; msgEdited = false; msgFill(); });
  el.querySelector("#ppMsgCp").onclick = async () => {
    try { await navigator.clipboard.writeText(msgBox.value); toast("전달 문구를 복사했어요 ✅"); } catch (e) { msgBox.select(); document.execCommand("copy"); toast("전달 문구를 복사했어요 ✅"); }
  };
  msgFill();
  fillForm(); render();
}
/* ---------- 전달 문구 (복사해서 메신저로 보내요 · 자동 발송 없음 · 업체 연락처 · 열쇠 링크 없음) ---------- */
function ppMsg(lang, name) {
  const base = "https://www.uncleday.com/gioi-thieu.html", n = String(name || "").trim();
  if (lang === "ko") return `안녕하세요${n ? ", " + n + " 사장님" : ""}. 엉클데이입니다.\n엉클데이 제안서를 PDF 파일로 보내 드려요.\n편하게 검토해 보시고, 제안드린 내용 중 조정하고 싶은 부분이 있으면 부담 없이 말씀해 주세요.\n\n엉클데이가 처음이시면 사장님 소개 자료도 함께 봐 주세요 (한 장씩 넘겨 보는 자료예요):\n${base}?lang=ko`;
  if (lang === "vi") return `Xin chào${n ? " " + n : ""}, đây là Uncle Day.\nChúng tôi gửi bạn bản đề xuất hợp tác (file PDF đính kèm).\nBạn cứ thong thả xem qua nhé. Nếu có phần nào muốn điều chỉnh, xin cứ cho chúng tôi biết, đừng ngại.\n\nNếu bạn chưa biết nhiều về Uncle Day, mời bạn xem thêm tài liệu giới thiệu (lướt từng trang):\n${base}`;
  return `Hello${n ? " " + n : ""}, this is Uncle Day.\nWe're sending our partnership proposal as a PDF file.\nPlease take a look at your convenience, and if there's anything you'd like to adjust, feel free to let us know.\n\nIf Uncle Day is new to you, here is a short introduction (Vietnamese / Korean, page by page):\n${base}`;
}
/* PDF 파일 받기: 슬라이드를 숨긴 창에서 그려 한 장 = 한 쪽(16:9) 파일로 내려받아요 (인쇄 창을 거치지 않아요) */
async function ppPdfFile(d) {
  const T = PP_T[d.lang];
  const ifr = document.createElement("iframe"); ifr.style.cssText = "position:fixed;left:-12000px;top:0;width:1000px;height:600px;border:0;visibility:hidden";
  const lib = new URL("vendor/html2pdf.bundle.min.js", location.href).href;
  // 그림으로 바꿀 때 못 그리는 CSS(원뿔 줄무늬 · 마스크)는 같은 모양의 그림 · 동그라미로 바꿔서 그려요 (화면 · 인쇄용 문서는 그대로)
  const cx = 960 * 0.84, cy = 540 * 0.34, R = 1300; let wd = "";
  for (let a = 0; a < 360; a += 12) { const p1 = a * Math.PI / 180, p2 = (a + 6) * Math.PI / 180; wd += `M${cx} ${cy}L${(cx + R * Math.sin(p1)).toFixed(1)} ${(cy - R * Math.cos(p1)).toFixed(1)}L${(cx + R * Math.sin(p2)).toFixed(1)} ${(cy - R * Math.cos(p2)).toFixed(1)}Z`; }
  const rays = encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' width='960' height='540' viewBox='0 0 960 540'><path d='${wd}' fill='#F06000' fill-opacity='.09'/></svg>`);
  const capCss = `.sl{margin:0!important}.sl.early{background-color:#FBF3E1!important;background-image:radial-gradient(circle at 84% 34%,rgba(251,243,225,0) 0%,rgba(251,243,225,0) 16%,rgba(251,243,225,.6) 80%),url("data:image/svg+xml,${rays}")!important;background-size:100% 100%,960px 540px!important;background-repeat:no-repeat!important;background-position:0 0!important}.cp::before,.cp::after{content:"";position:absolute;top:50%;width:34px;height:34px;margin-top:-17px;border-radius:50%;background:#FBF3E1;z-index:2}.cp::before{left:-17px}.cp::after{right:-17px}`;
  ifr.srcdoc = ppDoc(d, 0).replace("</body>", () => `<style>${capCss}</style><script src="${lib}"><\/script></body>`);
  document.body.appendChild(ifr);
  try {
    await new Promise((ok, no) => { ifr.onload = ok; setTimeout(() => no(new Error("시간이 너무 오래 걸려요")), 25000); });
    const w = ifr.contentWindow, doc = ifr.contentDocument;
    for (let i = 0; i < 100 && !w.html2pdf; i++) await new Promise(r => setTimeout(r, 100));
    if (!w.html2pdf) throw new Error("PDF 도구를 불러오지 못했어요");
    await Promise.all([...doc.images].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; })));
    try { await doc.fonts.load("700 16px Roboto", "Đề xuất hợp tác ặ ớ"); await doc.fonts.load("700 16px Pretendard Variable", "제안서"); await doc.fonts.ready; } catch (e) { /* 시스템 글꼴 */ }
    // QR(SVG)은 그림 파일로 바꿔 두어야 크기가 틀어지지 않고 그려져요
    for (const sv of [...doc.querySelectorAll(".q svg")]) {
      sv.setAttribute("width", "246"); sv.setAttribute("height", "246");
      const im = doc.createElement("img"); im.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(new w.XMLSerializer().serializeToString(sv));
      im.style.cssText = "width:123px;height:123px;display:block;margin-bottom:10px"; sv.replaceWith(im); try { await im.decode(); } catch (e) { /* 그대로 진행 */ }
    }
    await new Promise(r => setTimeout(r, 400));   // 글자 크기 맞춤(fit)이 끝나길 기다려요
    const sl = [...doc.querySelectorAll(".sl")];
    const opt = { image: { type: "jpeg", quality: 0.92 }, jsPDF: { unit: "px", format: [960, 540], orientation: "landscape", hotfixes: ["px_scaling"] }, html2canvas: { scale: 2, useCORS: true, backgroundColor: "#FBF3E1", logging: false } };
    let pdf = null;
    for (const el of sl) {
      const cv = await w.html2pdf().set(opt).from(el).toCanvas().get("canvas");
      if (!pdf) pdf = await w.html2pdf().set(opt).from(cv, "canvas").toPdf().get("pdf");
      else { pdf.addPage([960, 540], "landscape"); pdf.addImage(cv.toDataURL("image/jpeg", 0.92), "JPEG", 0, 0, 960, 540); }
    }
    const blob = pdf.output("blob");
    const nm = String(d.name || "").replace(/[\\/:*?"<>|]+/g, " ").trim() || "partner";
    const file = (d.lang === "ko" ? "엉클데이_제안서_" : "UncleDay_Proposal_") + nm + ".pdf";
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = file; document.body.appendChild(a); a.click();
    setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 4000);
    return { blob, pages: sl.length, file };
  } finally { ifr.remove(); }
}
function ppIso(dt) { const x = dt instanceof Date ? dt : new Date(dt); const p = n => String(n).padStart(2, "0"); return `${x.getFullYear()}-${p(x.getMonth() + 1)}-${p(x.getDate())}`; }
/* 인쇄: 새 창에 같은 슬라이드를 열고 글꼴 · 그림이 다 뜬 뒤에 인쇄창을 열어요 (한 장 = 한 쪽) */
function ppPrint(d) {
  const w = window.open("", "_blank");
  if (!w) { toast("팝업이 막혀 있어요 · 허용해 주세요", 5000); return; }
  w.document.open(); w.document.write(ppDoc(d, 0)); w.document.close();
  const go = async () => {
    try { await Promise.all([...w.document.images].map(im => im.complete ? 0 : new Promise(r => { im.onload = im.onerror = r; }))); } catch (e) { /* 그림 없이도 진행 */ }
    try { await w.document.fonts.load("700 16px Roboto", "Đề xuất hợp tác ặ ớ"); await w.document.fonts.load("700 16px Pretendard Variable", "제안서"); await w.document.fonts.ready; } catch (e) { /* 시스템 글꼴 */ }
    setTimeout(() => { try { w.focus(); w.print(); } catch (e) { /* */ } }, 200);
  };
  if (w.document.readyState === "complete") go(); else w.addEventListener("load", go);
}
window.openProposal = openProposal;
window.ppMsg = ppMsg; window.ppPdfFile = ppPdfFile; window.ppSlides = ppSlides; window.ppDoc = ppDoc; window.ppDefaults = ppDefaults;

/* 📑 '소개 용역형' 계약서 양식 (고객 소개 협력자 용역 계약서) — 그룹 계약에서만 쓰는 검토용 초안
   - 기본 플랫폼형 양식(admin-contract-default.js)은 그대로 두고, 그 양식에서 달라진 곳만 표시해서 새 양식을 만들어요
     · 새로 바뀐 내용 = <mark class="ct-chg"> (노란 형광펜) · 삭제된 내용 = <del class="ct-del"> (회색 취소선)
     · 업체가 서명 · 입력할 칸 = <span class="ct-sign ct-s-…"> (주황 형광펜)  ← 서명 요청 상태에서만 보여요
   - 표시는 화면 · PDF 에서 CSS 클래스(.hl · .sg)로만 켜고 꺼요. 계약 내용(해시)은 같고, 서명이 끝난 서명본에는 표시가 없어요
   - 갑(Bên A) 정보(성명 · 국적 · 연락처)는 코드에 없어요 → 관리자 계정 설정(settings.contract_party_a · 관리자만 읽기)에 입력해요
   - ⚠ 법률 문구를 새로 만든 것이 아니라, 플랫폼형 양식에서 '플랫폼 · 예약 중개 · 결제' 같은 말을 소개 용역에 맞게 바꾼 초안이에요 → 변호사 확인 전 */
const CT_C = s => `<mark class="ct-chg">${s}</mark>`, CT_D = s => `<del class="ct-del">${s}</del>`;
const CT_SG = (k, t) => `<span class="ct-sign ct-s-${k}">${t}</span>`;
const CT_PARTY_A = [["name", "성명", "예: 홍길동 / Hong Gildong"], ["nation", "국적 (한국어 계약서)", "예: 대한민국"], ["nationVi", "국적 (베트남어 계약서)", "예: Hàn Quốc"], ["nationEn", "국적 (영어 계약서)", "예: Republic of Korea"], ["contact", "연락처", "전화 · 메신저 · 이메일 중 계약서에 적을 것"]];

// 한국어/베트남어 양식에서 바꿀 곳. [찾을 글(문자열 또는 정규식), 바꿀 글, 모두 바꾸기?] — 앞에서부터 차례로, 바꾼 글은 뒤의 일반 치환에서 건드리지 않아요
function ctIntroBuild(base, rules, gen, post) {
  const keep = [], hold = s => { keep.push(s); return `\u0001${keep.length - 1}\u0002`; };
  let h = String(base || "");
  for (const [a, b, all] of rules) {
    const hit = typeof a === "string" ? h.includes(a) : a.test(h);
    if (!hit) throw new Error("양식이 바뀌어 맞는 곳을 못 찾았어요: " + String(a).slice(0, 48));
    h = typeof a === "string" ? (all ? h.split(a).join(hold(b)) : h.replace(a, () => hold(b))) : h.replace(a, () => hold(b));
  }
  for (const [re, fn] of gen) h = h.replace(re, (...m) => hold(fn(...m)));
  if (post) h += post;
  return h.replace(/\u0001(\d+)\u0002/g, (m, i) => keep[+i]);
}
const CT_GRP = "<!--GRP-->", CT_APX = "<!--APX-->";

/* ---------- 한국어 ---------- */
function ctIntroKo(base) {
  const P = { 는: "은", 가: "이", 를: "을", 와: "과", 로: "으로" }, Q = { 는: "은", 가: "이", 를: "을", 와: "과", 로: "로" };
  const rules = [
    ['<h2>뷰티·마사지 서비스 입점 제휴 계약서</h2><p>Uncle Day Partner Agreement</p>',
      `<h2>${CT_D("뷰티·마사지 서비스 입점 제휴 계약서")} ${CT_C("고객 소개 협력자 용역 계약서")}</h2><p>${CT_D("Uncle Day Partner Agreement")} ${CT_C("Customer Referral Service Agreement")}</p>`],
    [/<p>\{\{회사명\}\} \(이하 "\{\{회사명_표기\}\}"\)와 \{\{업체명\}\} \(이하 "파트너"\)는[^<]*<\/p>/,
      `<p>${CT_D('{{회사명}} (이하 "{{회사명_표기}}")')} ${CT_C('{{갑_성명}} ({{갑_국적}} 국적 · 연락처 {{갑_연락처}}, 이하 "갑")')}와 {{업체명}} (이하 ${CT_D('"파트너"')} ${CT_C('"을"')})는 ${CT_D("다양한 국적의 여행객이 베트남에서 믿고 예약할 수 있는 뷰티·마사지 서비스를 함께 만들기 위해")} ${CT_C("갑이 다양한 국적의 여행객을 베트남의 뷰티·마사지 업체인 을에게 소개하는 용역에 관해")} 다음과 같이 계약합니다.</p>${CT_GRP}`],
    ['<blockquote>한 줄 요약: {{회사명_표기}}는 다양한 국적의 손님을 연결하고, 파트너는 좋은 서비스로 맞이합니다.</blockquote>',
      `<blockquote>한 줄 요약: ${CT_D("{{회사명_표기}}는 다양한 국적의 손님을 연결하고, 파트너는")} ${CT_C("갑은 다양한 국적의 손님을 소개하고, 을은")} 좋은 서비스로 맞이합니다.</blockquote>`],
    [/<p>이 계약은 \{\{회사명_표기\}\}가 운영하는 예약 중개 서비스[^<]*<\/p>/,
      `<p>이 계약은 ${CT_D('{{회사명_표기}}가 운영하는 예약 중개 서비스(웹사이트 www.uncleday.com과 사이트 채팅 · 메신저 상담 채널, 이하 &quot;플랫폼&quot;)를 통해 다양한 국적의 여행객을 파트너에 연결하고 예약을 중개하는 데')} ${CT_C("갑이 운영하는 {{회사명_표기}} 소개 채널(웹사이트 www.uncleday.com과 사이트 채팅 · 메신저 상담 채널, 이하 &quot;소개 채널&quot;)을 통해 다양한 국적의 여행객을 을에게 소개하고 을이 그 대가로 소개 수수료를 내는 데")} 필요한 양쪽의 권리와 의무를 정하는 것을 목적으로 합니다.</p>`],
    ["손님이 실제로 방문해 결제한 건에 대해서만", `손님이 실제로 방문해 ${CT_D("결제한")} ${CT_C("이용금액을 낸")} 건에 대해서만`],
    ["서비스를 받고 결제한 것", `서비스를 받고 ${CT_D("결제한")} ${CT_C("이용금액을 낸")} 것`],
    ["연결하는 사람이고", `${CT_D("연결하는")} ${CT_C("소개하는")} 사람이고`],
    ['<li>{{회사명_표기}}는 예약을 중개하는 플랫폼이며, 파트너가 제공하는 시술·서비스의 당사자가 아닙니다.</li>',
      `<li>${CT_C("갑은")} ${CT_D("예약을 중개하는 플랫폼이며")} ${CT_C("손님을 소개하는 용역을 제공할 뿐이며")}, ${CT_C("을이")} 제공하는 시술·서비스의 당사자가 아닙니다.</li>`],
    ["<h3>제4조 (수수료)</h3>", `<h3>제4조 (${CT_D("수수료")} ${CT_C("소개 수수료")})</h3>`],
    ["노쇼, 취소, 결제가 없었던 예약에는", `노쇼, 취소, ${CT_D("결제가 없었던")} ${CT_C("이용금액을 낸 일이 없는")} 예약에는`],
    ["<li><b>수수료율</b>: 결제금액의 {{수수료율}}%</li>", `<li><b>수수료율</b>: ${CT_D("결제금액")} ${CT_C("이용금액")}의 {{수수료율}}%${CT_C(" (업체별 수수료율이 다르면 별지 A를 따름)")}</li>`],
    ["<li><b>{{회사명_표기}} 연락처</b>: {{회사_연락처}}</li>", `<li><b>${CT_C("갑")} 연락처</b>: ${CT_C("{{갑_연락처}}")}</li>`],
    [/<h3>서명<\/h3>[\s\S]*?(?=<h3>별첨 1\.)/,
      `<h3>서명</h3><p>이 계약을 증명하기 위해 계약서 2부를 만들어 서명(또는 날인)한 뒤 한 부씩 보관합니다.</p><p>계약일: {{계약일}}</p>` +
      `<table class="ct-sigtb"><thead><tr><th></th><th>${CT_C("갑 (Bên A)")}</th><th>${CT_C("을 (Bên B)")}</th></tr></thead><tbody>` +
      `<tr><th>상호 · 성명</th><td>${CT_C("{{갑_성명}}")}</td><td>{{업체명}} · 세금번호(MST): {{업체_세금번호}} · 주소: {{업체_주소}}</td></tr>` +
      `<tr><th>국적 · 대표자</th><td>${CT_C("{{갑_국적}}")}</td><td>대표자: {{업체_대표자}}</td></tr>` +
      `<tr><th>서명</th><td><span class="ct-a-sig">갑 서명 ✍</span></td><td>${CT_SG("sig", "서명 ✍ Ký tên")}</td></tr>` +
      `<tr><th>서명자 이름</th><td>${CT_C("{{갑_성명}}")}</td><td>${CT_SG("name", "이름 · Họ tên")}</td></tr>` +
      `<tr><th>직함</th><td>-</td><td>${CT_SG("title", "직함 · Chức vụ")}</td></tr>` +
      `<tr><th>서명일</th><td><span class="ct-a-date">-</span></td><td>${CT_SG("date", "서명일 · Ngày ký")}</td></tr>` +
      `<tr><th>도장 위치</th><td>-</td><td>${CT_SG("seal", "도장 · Đóng dấu")}</td></tr></tbody></table>`],
    ["<h3>별첨 1. 수수료와 정산 조건</h3>", `<h3>별첨 1. ${CT_C("소개")} 수수료와 정산 조건</h3>`],
    ["{{회사명_표기}} 예약", CT_C("소개 예약"), true],
    ["플랫폼으로", CT_C("소개 채널로"), true],
    ["중개 수수료", `${CT_D("중개 수수료")} ${CT_C("소개 수수료")}`, true]
  ];
  const gen = [
    [/\{\{회사명_표기\}\}(는|가|를|와|로|에게|에|의|도)?/g, (m, p) => CT_C("갑" + (P[p] || p || ""))],
    [/파트너(는|가|를|와|로|에게|에|의|도)?/g, (m, p) => CT_C("을" + (Q[p] || p || ""))],
    [/결제금액/g, () => CT_C("이용금액")],
    [/플랫폼/g, () => CT_C("소개 채널")]
  ];
  return ctIntroBuild(base, rules, gen, CT_APX);
}

/* ---------- 베트남어 ---------- */
function ctIntroVi(base) {
  const A = CT_C("Bên A"), B = CT_C("Bên B");
  const rules = [
    ['<h2>HỢP ĐỒNG HỢP TÁC NIÊM YẾT DỊCH VỤ LÀM ĐẸP – MASSAGE</h2><p>Uncle Day Partner Agreement</p>',
      `<h2>${CT_D("HỢP ĐỒNG HỢP TÁC NIÊM YẾT DỊCH VỤ LÀM ĐẸP – MASSAGE")} ${CT_C("HỢP ĐỒNG DỊCH VỤ CỘNG TÁC VIÊN GIỚI THIỆU KHÁCH HÀNG")}</h2><p>${CT_D("Uncle Day Partner Agreement")} ${CT_C("Customer Referral Service Agreement")}</p>`],
    [/<p>\{\{회사명\}\} \(sau đây gọi là &quot;\{\{회사명_표기\}\}&quot;\) và \{\{업체명\}\}[^<]*<\/p>/,
      `<p>${CT_D("{{회사명}} (sau đây gọi là &quot;{{회사명_표기}}&quot;)")} ${CT_C("{{갑_성명}} (quốc tịch {{갑_국적}}, liên hệ {{갑_연락처}}; sau đây gọi là &quot;Bên A&quot;)")} và {{업체명}} (sau đây gọi là ${CT_D("&quot;Đối tác&quot;")} ${CT_C("&quot;Bên B&quot;")}) cùng thỏa thuận ký kết hợp đồng này ${CT_D("nhằm xây dựng dịch vụ làm đẹp – massage mà du khách đến từ nhiều quốc gia có thể yên tâm đặt lịch khi ở Việt Nam")} ${CT_C("về dịch vụ Bên A giới thiệu du khách đến từ nhiều quốc gia tới các cơ sở làm đẹp – massage của Bên B tại Việt Nam")}, với các điều khoản như sau.</p>${CT_GRP}`],
    ['<blockquote>Tóm tắt: {{회사명_표기}} kết nối khách du lịch đến từ nhiều quốc gia, Đối tác đón tiếp bằng dịch vụ tốt.</blockquote>',
      `<blockquote>Tóm tắt: ${CT_D("{{회사명_표기}} kết nối khách du lịch đến từ nhiều quốc gia, Đối tác")} ${CT_C("Bên A giới thiệu khách du lịch đến từ nhiều quốc gia, Bên B")} đón tiếp bằng dịch vụ tốt.</blockquote>`],
    [/<p>Hợp đồng này quy định quyền và nghĩa vụ của hai bên trong việc kết nối[^<]*<\/p>/,
      `<p>Hợp đồng này quy định quyền và nghĩa vụ của hai bên trong việc ${CT_D("kết nối khách du lịch đến từ nhiều quốc gia với Đối tác và môi giới đặt lịch thông qua dịch vụ trung gian đặt lịch do {{회사명_표기}} vận hành (website www.uncleday.com và kênh chat trên website và kênh tư vấn qua ứng dụng nhắn tin, sau đây gọi là &quot;Nền tảng&quot;)")} ${CT_C("Bên A giới thiệu khách du lịch đến từ nhiều quốc gia tới Bên B thông qua kênh giới thiệu {{회사명_표기}} do Bên A vận hành (website www.uncleday.com, kênh chat trên website và kênh tư vấn qua ứng dụng nhắn tin, sau đây gọi là &quot;Kênh giới thiệu&quot;), và Bên B trả phí giới thiệu cho dịch vụ đó")}.</p>`],
    ['<li>&quot;Đã đến&quot; là khi Khách đến cửa hàng, sử dụng dịch vụ và thanh toán.</li>',
      `<li>&quot;Đã đến&quot; là khi Khách đến cửa hàng, sử dụng dịch vụ và ${CT_D("thanh toán")} ${CT_C("trả tiền sử dụng dịch vụ")}.</li>`],
    ["những lượt Khách thực tế đến và thanh toán.", `những lượt Khách thực tế đến và ${CT_D("thanh toán")} ${CT_C("trả tiền sử dụng dịch vụ")}.`],
    ["là bên kết nối,", `là bên ${CT_D("kết nối")} ${CT_C("giới thiệu")},`],
    ['<li>{{회사명_표기}} là nền tảng trung gian đặt lịch, không phải là bên cung cấp dịch vụ mà Đối tác thực hiện.</li>',
      `<li>${A} ${CT_D("là nền tảng trung gian đặt lịch")} ${CT_C("chỉ cung cấp dịch vụ giới thiệu khách")}, không phải là bên cung cấp dịch vụ mà ${B} thực hiện.</li>`],
    ["<h3>Điều 4. Phí hoa hồng</h3>", `<h3>Điều 4. ${CT_D("Phí hoa hồng")} ${CT_C("Phí giới thiệu (hoa hồng)")}</h3>`],
    ["không phát sinh thanh toán.", `${CT_D("không phát sinh thanh toán")} ${CT_C("không phát sinh việc trả tiền sử dụng dịch vụ")}.`],
    ["{{수수료율}}% Số tiền thanh toán</li>", `{{수수료율}}% ${CT_D("Số tiền thanh toán")} ${CT_C("Số tiền sử dụng dịch vụ")}${CT_C(" (nếu tỷ lệ riêng của từng cửa hàng khác nhau thì theo Phụ lục A)")}</li>`],
    ["<li><b>Liên hệ {{회사명_표기}}</b>: {{회사_연락처}}</li>", `<li><b>Liên hệ ${CT_C("Bên A")}</b>: ${CT_C("{{갑_연락처}}")}</li>`],
    [/<h3>Ký tên<\/h3>[\s\S]*?(?=<h3>Phụ lục 1\.)/,
      `<h3>Ký tên</h3><p>Để làm bằng chứng, hợp đồng được lập thành 2 bản, hai bên ký (hoặc đóng dấu) và mỗi bên giữ một bản.</p><p>Ngày ký: {{계약일}}</p>` +
      `<table class="ct-sigtb"><thead><tr><th></th><th>${CT_C("Bên A")}</th><th>${CT_C("Bên B")}</th></tr></thead><tbody>` +
      `<tr><th>Tên</th><td>${CT_C("{{갑_성명}}")}</td><td>{{업체명}} · Mã số thuế (MST): {{업체_세금번호}} · Địa chỉ: {{업체_주소}}</td></tr>` +
      `<tr><th>Quốc tịch · Đại diện</th><td>${CT_C("{{갑_국적}}")}</td><td>Người đại diện: {{업체_대표자}}</td></tr>` +
      `<tr><th>Chữ ký</th><td><span class="ct-a-sig">Chữ ký Bên A ✍</span></td><td>${CT_SG("sig", "Ký tên ✍")}</td></tr>` +
      `<tr><th>Họ tên người ký</th><td>${CT_C("{{갑_성명}}")}</td><td>${CT_SG("name", "Họ tên")}</td></tr>` +
      `<tr><th>Chức vụ</th><td>-</td><td>${CT_SG("title", "Chức vụ")}</td></tr>` +
      `<tr><th>Ngày ký</th><td><span class="ct-a-date">-</span></td><td>${CT_SG("date", "Ngày ký")}</td></tr>` +
      `<tr><th>Đóng dấu</th><td>-</td><td>${CT_SG("seal", "Đóng dấu")}</td></tr></tbody></table>`],
    ["<h3>Phụ lục 1. Hoa hồng và điều kiện đối soát</h3>", `<h3>Phụ lục 1. ${CT_C("Phí giới thiệu")} (hoa hồng) và điều kiện đối soát</h3>`],
    ["Lượt đặt {{회사명_표기}}", CT_C("Lượt đặt giới thiệu"), true],
    ["phí trung gian", `${CT_D("phí trung gian")} ${CT_C("phí giới thiệu")}`, true]
  ];
  const gen = [
    [/\{\{회사명_표기\}\}/g, () => A],
    [/Đối tác/g, () => B],
    [/Nền tảng/g, () => CT_C("Kênh giới thiệu")],
    [/Số tiền thanh toán/g, () => CT_C("Số tiền sử dụng dịch vụ")]
  ];
  return ctIntroBuild(base, rules, gen, CT_APX);
}

/* ---------- 영어 (플랫폼형 영어 기본 양식이 없어서 삭제선 없이 새로 쓴 문장만 노란색) ---------- */
function ctIntroEn() {
  const A = CT_C("Party A"), B = CT_C("Party B"), C = CT_C;
  const S = (a, b, c) => `<h3>${a}</h3>${b ? `<blockquote>Summary: ${b}</blockquote>` : ""}${c}`;
  return [
    `<h2>${C("Customer Referral Service Agreement")}</h2><p>${C("Uncle Day Customer Referral Service Agreement")}</p>`,
    `<p>${C("{{갑_성명}} (nationality: {{갑_국적}}; contact: {{갑_연락처}}; hereinafter &quot;Party A&quot;)")} and {{업체명}} (hereinafter ${C("&quot;Party B&quot;")}) enter into this agreement ${C("on the service by which Party A refers travelers of many nationalities to the beauty and massage businesses of Party B in Vietnam")}, on the following terms.</p>${CT_GRP}`,
    S("Article 1 (Purpose)", `${A} ${C("refers guests, and")} ${B} welcomes them with good service.`,
      `<p>This agreement sets out the rights and duties of both parties for ${C("Party A to refer travelers of many nationalities to Party B through the {{회사명_표기}} referral channel operated by Party A (the website www.uncleday.com, the site chat and messenger consultation channels; the &quot;Referral Channel&quot;), and for Party B to pay a referral fee for that service")}.</p>`),
    S("Article 2 (Definitions)", "", `<ol><li>&quot;Guest&quot; means a person who books Party B's service through the ${C("Referral Channel")}.</li><li>${C("&quot;Referred Booking&quot;")} means a booking received through the ${C("Referral Channel")} and passed by ${A} to ${B}. It is confirmed by a booking confirmation message, a booking number or a coupon code.</li><li>&quot;Completed Visit&quot; means that the Guest came to the shop, received the service and ${C("paid for the service")}.</li><li>${C("&quot;Service Amount&quot;")} means the amount the Guest actually paid at the shop for the service, excluding tips.</li><li>&quot;No-show&quot; means that the Guest did not come at the booked time without notice.</li></ol>`),
    S(`Article 3 (Role of ${C("Party A")})`, `${A} ${C("introduces guests")}; the service itself is ${B}'s work. Guests are not charged any extra fee.`,
      `<ol><li>${A} creates the shop page of ${B} free of charge, consults guests in the language they use, confirms the booking and passes it to ${B}.</li><li>${A} ${C("only provides the service of referring guests and")} is not a party to the treatments or services that ${B} provides.</li><li>${B} is a business independent of ${A} and is legally responsible for its own services.</li><li>${A} does not charge guests any ${C("referral fee")} or extra fee. Guests pay the shop's price as it is.</li></ol>`),
    S(`Article 4 (${C("Referral Fee")})`, `A fee is paid only for visits that actually took place and were paid for.`,
      `<ol><li>For each ${C("Referred Booking")} that becomes a Completed Visit, ${B} pays ${A} the ${C("Service Amount")} multiplied by the rate in Annex 1.</li><li>No fee is due for no-shows, cancellations or bookings for which ${C("no service amount was paid")}.</li><li>To change the rate, both parties must agree in writing (messages included); a new rate applies to bookings made 30 days or more after the agreement.</li></ol>`),
    S("Article 5 (Settlement and Payment)", "Settlement is made for each completed visit.",
      `<ol><li>When a Guest of a ${C("Referred Booking")} visits, ${B} tells ${A} the ${C("Service Amount")} on the same day. A photo of the receipt or a message is enough.</li><li>(Per-visit settlement) ${A} replies by message (Zalo etc.) with the booking number, visit date, ${C("Service Amount")} and fee for that visit.</li><li>If the amount is wrong, ${B} may object within 3 days of the message. Without an objection the amount is final.</li><li>${B} sends the confirmed fee to the account in Annex 1 within [7] days of the message.</li><li>If a fee is more than 15 days late, ${A} may, after notice, pause the display of ${B}'s shop.</li></ol>`),
    S("Article 6 (Cancellation and No-show)", "No fee for guests who do not come. If the shop cannot receive a guest, tell us at once.",
      `<ol><li>If a no-show happens, ${B} tells ${A} within 30 minutes of the booked time. ${A} contacts the Guest and may restrict bookings by Guests who repeat no-shows.</li><li>${A} does not currently take a deposit from Guests. If a deposit is introduced, the parties agree separately how to split it on a no-show.</li><li>If ${B} cannot keep a confirmed booking because of overbooking or shop circumstances, it tells ${A} as soon as it knows and offers another time or service of the same level.</li><li>In the case of paragraph 3, if the Guest has already arrived or was on the way, ${B} bears the actual transport cost.</li></ol>`),
    S("Article 7 (Same Price, Fair Dealing)", `${C("Referred")} guests pay the shop's price as it is, with no extra charge they were not told about.`,
      `<ol><li>Prices ${B} posts on the ${C("Referral Channel")} must not be higher than the walk-in price. If the shop runs a discount, ${C("referred")} guests get the same benefit.</li><li>${B} does not ask for extra charges not announced in advance. If a Guest wants an extra treatment, ${B} states the price and gets agreement before starting.</li><li>To change a price, ${B} tells ${A} 7 days before. Confirmed bookings keep the price at the time of booking.</li><li>${B} does not urge a ${C("referred")} Guest to book directly without ${A}, or lure them with discounts. If it does, ${A} may charge the fee for that Guest's visits for [12] months from the first visit.</li></ol>`),
    S("Article 8 (Division of Responsibility)", `Matters inside the shop are ${B}'s responsibility; booking and information mistakes are ${A}'s.`,
      `<ol><li>${B} is fully responsible for the following accidents and damage that occur in the shop:<ol><li>Side effects of treatments: burns, skin trouble, cosmetic allergies, bruising, pain, infection and other physical or mental harm</li><li>Theft and loss: theft, loss or damage of a Guest's belongings in lockers or changing rooms</li><li>Safety accidents: injuries from slippery floors, broken facilities or poor facility care</li><li>On-site mistakes: wrong explanations by staff, unfair charges, or treatments different from the description</li></ol></li><li>${B} holds the permits and qualifications required for its business, uses lawfully distributed products and follows Vietnamese hygiene standards. Business liability insurance is recommended.</li><li>${A} is responsible for a Guest's damage caused by ${A} passing on a booking wrongly or missing it, or by telling prices or services different from what ${B} provided.</li><li>Unless intentional or grossly negligent, the total ${A} owes ${B} under this agreement does not exceed the total fees ${A} received from ${B} in the previous 12 months.</li></ol>`),
    S("Article 9 (Handling Guest Complaints)", `If a problem arises, ${A} helps with interpreting and contact; the party responsible resolves it and pays any compensation.`,
      `<ol><li>When a complaint comes in, ${A} helps communication between the Guest and ${B}, for example by providing booking details and chat records and helping with interpreting. This is service support and not an admission of legal liability by ${A}.</li><li>${B} gives an answer and a solution within 48 hours of receiving the complaint.</li><li>If a Guest claims compensation from ${A} or sues ${A} over an accident in Article 8(1), ${B} handles it at its own cost and compensates ${A} for the damage it suffers (including lawyer fees).</li><li>If ${A} wants to refund or compensate first to protect a Guest, it tells ${B} beforehand and hears its opinion for 48 hours. ${A} may then claim from ${B} the part that is ${B}'s responsibility, and ${B} pays within 14 days of the claim.</li><li>Paragraphs 3 and 4 do not apply if ${B} shows that it was not at fault.</li></ol>`),
    S("Article 10 (Shop Information and Photos)", "",
      `<ol><li>${B} allows ${A} to use the name, logo, photos, menu and prices that ${B} provides on the ${C("Referral Channel")} and in {{회사명_표기}}'s promotion (including social media), free of charge. ${A} uses them only within what ${B} provided. This permission lasts for the term of the agreement and a 30-day wind-down period after termination.</li><li>${B} guarantees that it has the right to use the materials provided. Photos showing the faces of staff or Guests are provided only with their consent.</li><li>${B} tells ${A} 7 days in advance when opening hours, prices or the menu change.</li></ol>`),
    S("Article 11 (Coupons and Reviews)", "",
      `<ol><li>The discount of a coupon issued by ${A} is borne by ${A}. ${B} gives the discount and the amount is returned by reducing the fee on the next settlement. If the discount is more than the fee, ${A} sends the difference to ${B}.</li><li>Joint promotions that share costs are agreed in writing (messages included) case by case.</li><li>Only Guests who actually visited may write reviews. ${A} removes only reviews that are untrue or abusive, and ${B} may reply.</li><li>${B} does not pay for reviews or ask Guests to change or delete a review.</li></ol>`),
    S("Article 12 (Personal Data and Confidentiality)", "Guest information is used only for that booking; the terms between the parties are not disclosed.",
      `<ol><li>${A} passes to ${B} only the information needed to carry out the booking (name, contact, visit date and time, party size, requests).</li><li>${B} uses it only to carry out that booking, not for marketing, and does not pass it on. Unless the law requires keeping it, ${B} deletes it within 90 days of the end of the service.</li><li>If personal data is found to have leaked, the parties tell each other within 24 hours and follow the relevant laws, including Vietnam's personal data protection rules.</li><li>Neither party discloses the fee rate, settlement details, contract terms or the other's business information. This lasts for 2 years after the agreement ends.</li></ol>`),
    S("Article 13 (Term and Termination)", "It renews each year; if it does not suit, either side may stop with 30 days' notice.",
      `<ol><li>This agreement is valid for 1 year from signing and renews for 1 year on the same terms unless either party gives notice of ending at least 30 days before it ends.</li><li>Either party may terminate without reason with 30 days' written notice (messages included).</li><li>The other party may terminate at once if: (a) serious treatment accidents repeat or the business permit is lost; (b) false information is registered or Article 7 is repeatedly broken; (c) a fee or an Article 9 claim is unpaid for over 30 days; (d) personal data is used contrary to Article 12; (e) there is another serious breach not corrected within 7 days of a request.</li><li>Confirmed bookings before termination are carried out, and fees up to the termination date are settled under Article 5.</li><li>Articles 8, 9 and 12 remain in force after the agreement ends.</li></ol>`),
    S("Article 14 (Dispute Resolution)", "",
      `<ol><li>This agreement is governed by [the law of Vietnam].</li><li>In a dispute, the parties first try for 30 days to settle it by talking.</li><li>If that fails, it is resolved at [the body to be set with a lawyer: e.g. the Vietnam International Arbitration Centre (VIAC), Ho Chi Minh City branch, or the court where Party B is located].</li></ol>`),
    S("Article 15 (Other)", "",
      `<ol><li>This agreement is written in Korean, Vietnamese and English. If they differ, [the Vietnamese version] prevails.</li><li>The &quot;Summary&quot; lines are for easier understanding; if they differ from the text, the text prevails.</li><li>Messages sent to the contacts in Annex 1 (messenger, Zalo, email) count as written notice.</li><li>This agreement can be changed only by written agreement of both parties.</li><li>If a clause is invalid, the others remain in force.</li></ol>`),
    `<h3>Signatures</h3><p>To prove this agreement, two copies are made, signed (or sealed) and kept one by each party.</p><p>Date: {{계약일}}</p>` +
      `<table class="ct-sigtb"><thead><tr><th></th><th>${A}</th><th>${B}</th></tr></thead><tbody>` +
      `<tr><th>Name</th><td>${C("{{갑_성명}}")}</td><td>{{업체명}} · Tax code (MST): {{업체_세금번호}} · Address: {{업체_주소}}</td></tr>` +
      `<tr><th>Nationality · Representative</th><td>${C("{{갑_국적}}")}</td><td>Representative: {{업체_대표자}}</td></tr>` +
      `<tr><th>Signature</th><td><span class="ct-a-sig">Party A signature ✍</span></td><td>${CT_SG("sig", "Sign ✍ Ký tên")}</td></tr>` +
      `<tr><th>Signer's name</th><td>${C("{{갑_성명}}")}</td><td>${CT_SG("name", "Full name")}</td></tr>` +
      `<tr><th>Job title</th><td>-</td><td>${CT_SG("title", "Job title")}</td></tr>` +
      `<tr><th>Date signed</th><td><span class="ct-a-date">-</span></td><td>${CT_SG("date", "Date signed")}</td></tr>` +
      `<tr><th>Seal</th><td>-</td><td>${CT_SG("seal", "Seal · Đóng dấu")}</td></tr></tbody></table>`,
    `<h3>Annex 1. ${C("Referral Fee")} and Settlement Terms</h3><ul><li><b>Fee rate</b>: {{수수료율}}% of the ${C("Service Amount")}${C(" (if the rate differs by shop, Schedule A applies)")}</li><li><b>Settlement</b>: per visit (fee sent within [7] days of the message)</li><li><b>${A}'s receiving account</b>: {{회사_계좌}}</li><li><b>Contact for payment confirmation</b>: {{회사_송금연락처}}</li><li><b>${A}'s contact</b>: ${C("{{갑_연락처}}")}</li><li><b>${B}'s contact person</b>: {{업체_담당자}} / {{업체_연락처}}</li></ul>`,
    CT_APX
  ].join("");
}

// 한국어 · 베트남어 · 영어 양식 (읽는 곳에서 실패하면 CT_INTRO.err 에 이유를 담고 소개 용역형은 숨겨요 · 플랫폼형은 영향 없음)
const CT_INTRO = (() => {
  try {
    if (typeof CONTRACT_DEFAULT_KO !== "string" || typeof CONTRACT_DEFAULT_VI !== "string") throw new Error("기본 양식을 못 읽었어요");
    return { ko: ctIntroKo(CONTRACT_DEFAULT_KO), vi: ctIntroVi(CONTRACT_DEFAULT_VI), en: ctIntroEn(), err: "" };
  } catch (e) { return { ko: "", vi: "", en: "", err: String((e && e.message) || e) }; }
})();

// 화면 문구 (관리자 화면은 한국어) · 검토용 초안 · 범례
const CT_INTRO_UI = {
  review: "검토용 초안 (변호사 확인 전)",
  legend: "노란색 = 새로 바뀐 내용, 취소선 = 삭제된 내용, 주황 = 업체가 직접 서명·입력할 곳",
  legendHl: "노란색 = 새로 바뀐 내용, 취소선 = 삭제된 내용",
  legendSg: "주황 = 업체가 직접 서명·입력할 곳"
};

/* ---------- 갑 정보 (관리자 계정 설정 · settings.contract_party_a) ---------- */
async function ctPartyALoad() {
  const r = await sb.from("settings").select("value").eq("key", "contract_party_a").maybeSingle();
  return (r.data && r.data.value) || {};
}
function ctIntroVals(a, lang) {
  const nat = lang === "ko" ? a.nation : lang === "vi" ? (a.nationVi || a.nation) : (a.nationEn || a.nation);
  return { 갑_성명: a.name || "", 갑_국적: nat || "", 갑_연락처: a.contact || "" };
}
const ctPartyAReady = a => !!(a && a.name && (a.nation || a.nationVi || a.nationEn) && a.contact);
async function openPartyA(after) {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;
  const a = await ctPartyALoad().catch(() => ({}));
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 96;
  d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 24px))"><h2>👤 갑 (Bên A) 정보 <small class="hint">소개 용역형 계약서에 자동으로 들어가요</small></h2>
    <div class="ct-grid">${CT_PARTY_A.map(([k, n, ph]) => `<label class="f"><span>${esc(n)}</span><input data-pa="${k}" value="${esc(a[k] || "")}" placeholder="${esc(ph)}" autocomplete="off"></label>`).join("")}</div>
    <p class="hint">관리자만 읽을 수 있는 설정 표에만 저장돼요 (코드 · 저장소에는 없어요). <b>여권번호 같은 신분증 번호는 받지 않아요.</b> 이미 만든 계약에는 영향이 없고, 앞으로 만드는 계약부터 바뀐 내용이 들어가요.</p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes>저장</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const v = {}; d.querySelectorAll("[data-pa]").forEach(i => { v[i.dataset.pa] = i.value.trim().slice(0, 200); });
    v.updated_at = new Date().toISOString(); v.by = (ME.email || "").toLowerCase();
    try { await q(sb.from("settings").upsert({ key: "contract_party_a", value: v }), "갑 정보 저장"); } catch (e) { return; }
    d.remove(); toast("갑 정보를 저장했어요 ✅"); if (after) after(v);
  };
}

/* ---------- 그룹 계약: 소개 용역형 본문의 '적용 업체' 문단과 별지 A ---------- */
const CGI_T = {
  ko: n => `※ 이 계약은 을(${n})이 운영하는 <b>별지 A (적용 업체 목록)</b>의 모든 업체에 함께 적용됩니다. 이 계약에서 을의 매장 · 서비스 · 가격 · 예약은 별지 A의 각 업체의 것을 뜻합니다. 예약 · 소개 수수료 · 정산은 예약이 이루어진 업체별로 구분해 알립니다. 수수료율은 별지 A에 적은 업체별 수수료율을 따릅니다. 적용 업체를 더하거나 빼려면 양쪽이 서면(메시지 포함)으로 합의합니다.`,
  vi: n => `※ Hợp đồng này áp dụng chung cho tất cả các cửa hàng do Bên B (${n}) vận hành trong <b>Phụ lục A (Danh sách cửa hàng áp dụng)</b>. Trong hợp đồng này, cửa hàng, dịch vụ, giá và lượt đặt của Bên B là của từng cửa hàng trong Phụ lục A. Lượt đặt, phí giới thiệu và đối soát được thông báo riêng theo từng cửa hàng nơi lượt đặt phát sinh. Tỷ lệ hoa hồng theo từng cửa hàng ghi trong Phụ lục A. Muốn thêm hoặc bớt cửa hàng áp dụng, hai bên thỏa thuận bằng văn bản (bao gồm tin nhắn).`,
  en: n => `※ This agreement applies to all of the shops operated by Party B (${n}) that are listed in <b>Schedule A (Applicable Shops)</b>. In this agreement, Party B's shops, services, prices and bookings mean those of each shop in Schedule A. Bookings, referral fees and settlements are reported separately for the shop where the booking was made. The commission rate for each shop is the rate shown in Schedule A. To add or remove a shop, both parties agree in writing (messages included).`
};
function ctGroupifyIntro(html, lang, g, rows, base, sup) {
  const T = (typeof CG_T !== "undefined" && CG_T[lang]) || CG_T.ko, nm = esc(g.nameShow || g.name);
  const rate = r => r == null ? "-" : r + "%";
  const tb = `<table class="cg-appx"><thead><tr>${T.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.addr || "")}</td><td>${rate(r.rate)}</td></tr>`).join("")}</tbody></table>`;
  const apx = `<div class="cg-appx-box"><h3>${CT_C(esc(T.h))}</h3>${base != null ? `<p>${esc(T.base(+base))}</p>` : ""}${tb}${sup ? `<p>${esc(T.sup)}</p>` : ""}</div>`;
  let h = String(html || "");
  const intro = `<p class="cg-intro">${CT_C(CGI_T[lang] ? CGI_T[lang](nm) : CGI_T.ko(nm))}</p>`;
  h = h.includes(CT_GRP) ? h.replace(CT_GRP, () => intro) : intro + h;
  h = h.includes(CT_APX) ? h.replace(CT_APX, () => apx) : h + apx;
  return h;
}

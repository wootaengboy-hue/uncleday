/* =========================================================
   🏠 엉클데이 사내 포털 (관리자 페이지 첫 화면)
   - 오늘 할 일 모음 · 4개 공간 바로가기 · 매장별 관리 카드 · 대신 수정 기록 · 운영 가이드
   매장 관련 서버 함수는 universe10 · universe11.sql 에 있어요.
   ========================================================= */
let PORTAL = { shops: null, bonus: null, audit: null, err: null, loading: false, guide: false, view: (() => { try { return sessionStorage.getItem("ptView"); } catch (e) { return null; } })() || "home" };

async function portalLoad() {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;   // 현장 영업 직원: 매장 운영 정보는 안 불러와요
  if (PORTAL.loading) return; PORTAL.loading = true;
  const r = await Promise.allSettled([sb.rpc("admin_universe_shops"), sb.rpc("admin_bonus_list", { st: "pending" }), sb.rpc("admin_audit_list", { lim: 12 })]);
  const val = x => x.status === "fulfilled" && !x.value.error ? x.value.data : null;
  PORTAL.shops = val(r[0]) || []; PORTAL.bonus = val(r[1]); PORTAL.audit = val(r[2]) || [];
  PORTAL.err = r[0].status === "fulfilled" && r[0].value.error ? "매장 정보를 못 불러왔어요 (universe10.sql 실행 여부 확인)" : null;
  PORTAL.loading = false;
  if (TAB === "home") drawPortal(true);
}

const PORTAL_SPACES = [
  { ic: "🌐", nm: "엉클데이 (손님 사이트)", url: "/", who: "손님", how: "로그인 없이 예약 · 카카오/구글 로그인 선택", desc: "업체 찾기 · 예약 · 예약확인증 · 채팅 · 후기 · 담당 테라피스트 후기" },
  { ic: "🛠️", nm: "관리자 페이지 (지금 여기)", url: "/admin.html", who: "엉클데이 운영팀", how: "관리자 이메일 + 비밀번호", desc: "예약 · 채팅 · 고객 · 정산 · 업체 · 후기 · 유니버스 · 계정 · 백업" },
  { ic: "🏪", nm: "사장님 페이지", url: "/owner", who: "업체 사장님 · 카운터 직원", how: "전화번호 + 비밀번호 (업체 → 수정 → 👤 사장님 페이지 계정에서 만들어요)", desc: "예약 답하기 · 일정 · 현황판 · 근무표 · 기록 · 정산" },
  { ic: "👩", nm: "직원 화면", url: "/staff", who: "테라피스트 · 리셉션", how: "전화번호 + PIN 6자리 (사장님 또는 포털의 👩 직원 · PIN에서 만들어요)", desc: "내 근무 · 휴대폰 출퇴근 · 휴무/교대 요청 · 후기 · 보너스 · 경력 동의" },
  { ic: "📝", nm: "엉클데이 블로그", url: "/blog/", who: "손님 (구글 · 네이버 · AI 검색으로 들어와요)", how: "로그인 없음 · 글은 포털 📝 블로그에서 만들고 게시", desc: "장소 근처 · 주제 · 시술 가격별 글 · 매시간 최신 업체 데이터로 다시 그려져요" },
];
const PORTAL_MSG = {
  owner: { vi: "Uncle Day: Trang chủ cửa hàng www.uncleday.com/owner — đăng nhập bằng số điện thoại và mật khẩu tạm thời chúng tôi gửi. Lần đầu đăng nhập hãy đổi mật khẩu.", ko: "엉클데이: 사장님 페이지 www.uncleday.com/owner — 보내 드린 전화번호와 임시 비밀번호로 로그인하고, 처음 들어오면 비밀번호를 바꿔 주세요." },
  staff: { vi: "Uncle Day: Màn hình nhân viên www.uncleday.com/staff — đăng nhập bằng số điện thoại của bạn và mã PIN 6 số chủ cửa hàng đưa. Xem lịch làm, chấm công, xin nghỉ và đánh giá của bạn.", ko: "엉클데이: 직원 화면 www.uncleday.com/staff — 내 전화번호와 사장님이 알려 준 PIN 6자리로 로그인해요. 근무표 · 출퇴근 · 휴무 요청 · 내 후기를 볼 수 있어요." },
};

// 할 일은 이곳 한 군데에서만 세요 (예약 할 일 = TODO, 팀 일 = workTodos)
function portalTodos() {
  const shops = PORTAL.shops || [], B = (PORTAL.bonus && PORTAL.bonus.counts) || {};
  const bk = TODO.map(([k, ic, label, f]) => [ic, label, BOOKINGS.filter(f).length, () => goTodo(k)]);
  const team = workTodos().map(([k, ic, label, n, go]) => [ic, label, n, go]);
  const etc = [
    ["💬", "답 안 한 채팅", typeof chatCount === "function" ? chatCount() : 0, () => showTab("chat")],
    ["⭐", "게시를 기다리는 손님 후기", RVS.filter(x => x.status === "pending").length, () => showTab("rv")],
    ["💌", "승인할 테라피스트 보너스", +B.pending || 0, () => { udEnsure("uni").then(() => { UNI.seg = "bonus"; UNI.bst = "pending"; UNI.bonus = null; showTab("uni"); }).catch(() => {}); }],
    ["💸", "결제 금액이 달라 확인할 페이백", typeof pbCount === "function" ? pbCount() : 0, () => portalGo("payback")],
    ["📨", "검색 문의 · 입점 신청 (새 것)", typeof SEO !== "undefined" && SEO.leads ? SEO.leads.filter(x => x.status === "new").length : 0, () => portalGo("seo")],
    ["🙋", "사장님 승인 기다리는 직원 요청 (매장 카드에서 보기)", shops.reduce((a, s) => a + (+s.pending_req || 0), 0), null],
  ];
  return [["📅 예약 · 손님", bk], ["🌌 매장 · 직원 · 후기", etc], ["📝 팀 일 (낙서장)", team]];
}

const PORTAL_SIMS = [
  { role: "all", ic: "🎬", nm: "전체 흐름 (4개 입장)", def: "vi", desc: "손님 예약 → 엉클데이 확정 → 업체 현황판 → 테라피스트 → 후기 · 보너스 · 정산까지 19단계를 순서대로 보여 줘요." },
  { role: "guest", ic: "🇰🇷", nm: "손님 입장", def: "ko", desc: "한국인 손님이 휴대폰으로 매장을 찾고 예약 → 카카오톡 확정 안내 → 테라피스트별 후기를 남기는 화면." },
  { role: "ud", ic: "🧡", nm: "엉클데이 운영 입장", def: "ko", desc: "예약 접수 → 업체 자동 알림 → 예약 확정 → 후기 확인 · 테라피스트 보너스 지급 → 업체별 정산." },
  { role: "owner", ic: "🏪", nm: "업체 사장님 입장", def: "vi", desc: "예약 수락 → 현황판 도착 · 배정 · 끝내기 → 워크인 → 근무표 요청 승인 → 정산. 입점 영업 때 보여 주기 좋아요." },
  { role: "staff", ic: "💆", nm: "테라피스트 입장", def: "vi", desc: "휴대폰 출근 → 지금 시술 확인 → 후기 · 보너스 → 휴무 · 근무 변경 요청 → 경력 프로필(본인 동의)." },
];

// 🧩 사내 앱 — 포털을 목적별로 나눠서, 하나씩 열어 봐요 (한 화면에 다 펼치면 스크롤이 너무 길어서)
const PORTAL_APPS = [
  ["🧭 운영", [["payback", "💸", "결제 확인 · 페이백", "손님이 알려 준 금액 vs 업체 금액 · 포인트 확정"], ["spaces", "🧭", "공간 바로가기", "손님 사이트 · 사장님 · 직원 화면 주소 · 안내 문구"], ["field", "📒", "현장 영업 매뉴얼", "베트남 영업 담당자용 · 베/한 · 잘로로 보내기 · 인쇄"], ["shops", "🏪", "매장별 관리", "현황판 · 대신 수정 · 직원 PIN · 사장님 계정"], ["audit", "🛠️", "대신 수정 기록", "사장님 화면 '오늘'에도 보여요"], ["sim", "🎬", "운영 시뮬레이션", "입점 영업 · 직원 교육용 데모"], ["ai", "💳", "AI 사용량", "대략 잔액 · 기능별 사용액 · 콘솔 잔액 적기"]]],
  ["🏪 가게 정보", [["verify", "🔍", "업체 정보 검수", "홈페이지 · 페이스북과 비교 · 영업시간 · 가격 넣기"], ["imgqa", "🖼️", "이미지 검수", "원본 | 작업본 | 실제 노출 · 판정 · AI 검사"], ["fill", "📋", "가게 정보 채우기", "업체별 검색 점수 · 빈 칸 · 후기 요청"], ["price", "💰", "가격 채우기", "메뉴 가격을 휴대폰으로 바로"], ["links", "🔗", "가게에 링크 달기", "구글 지도 · 페북 · 잘로 · QR"], ["crawl", "📥", "링크로 가게 가져오기", "홈페이지 · 가격표 링크로 페이지 만들기"]]],
  ["🔎 검색 · 마케팅", [["i18n", "🌐", "다국어 번역", "일본어 · 중국어 · 러시아어 등 10개 언어 AI 번역"], ["blog", "📝", "블로그", "검색어로 글 만들기 · 네이버 요약본"], ["comp", "🔍", "경쟁사 분석", "빠진 검색어 · 소개된 가게"], ["con", "📈", "엉클데이 서치 콘솔", "구글 색인 상태 · URL 검사"], ["seo", "📨", "검색 유입 · 리드", "어디서 왔는지 · 미입점 문의"]]],
  ["📚 자료", [["guide", "📘", "운영 가이드", "팀원용 설명서 · 자주 묻는 질문"], ["brand", "🎨", "브랜드 자료실 (CI)", "로고 · 색 · 글꼴 · 원본"], ["udlib", "📁", "엉클데이 자료실", "카톡 QR · 참고 링크 · 메모 · 바로가기 바"]]],
];
const FIELD_APPS = ["field", "fill", "price", "links", "verify", "imgqa"];
// 현장 영업 직원에게는 영업 · 가게 정보 앱만 보여요
const portalAppsFor = () => typeof IS_FIELD === "function" && IS_FIELD() ? PORTAL_APPS.map(([g, A]) => [g, A.filter(a => FIELD_APPS.includes(a[0]))]).filter(([, A]) => A.length) : PORTAL_APPS;
const portalApp = k => portalAppsFor().flatMap(g => g[1]).find(a => a[0] === k);
function portalBadge(k) {
  try {
    if (k === "seo" && typeof SEO !== "undefined" && SEO.leads) return SEO.leads.filter(x => x.status === "new").length;
    if (k === "payback" && typeof pbCount === "function") return pbCount();
    if (k === "i18n" && typeof i18nPending === "function") return i18nPending();
    if (k === "fill" && typeof filRvTargets === "function") return filRvTargets().length;
    if (k === "verify" && typeof VF !== "undefined" && VF.src) return VF.src.filter(x => x.review === "todo").length;
    if (k === "imgqa" && typeof MQ !== "undefined" && MQ.list) return MQ.list.filter(x => x.verdict === "none").length;
    if (k === "shops") return (PORTAL.shops || []).reduce((a, s) => a + (+s.pending_req || 0), 0);
  } catch (e) {}
  return 0;
}
function portalApps() {
  return portalAppsFor().map(([g, A]) => `<h4 class="pt-gh">${g}</h4><div class="pt-apps">${A.map(([k, ic, nm, d]) => { const n = portalBadge(k);
    return `<button class="pt-app" data-pgo="${k}"><span class="ic">${ic}</span><span class="t"><b>${esc(nm)}${n ? ` <em>${n}</em>` : ""}</b><small>${esc(d)}</small></span></button>`; }).join("")}</div>`).join("");
}
function portalNav() {
  return `<button data-pgo="home"><span>🏠</span>포털 홈</button>` + portalAppsFor().map(([g, A]) => `<small>${g}</small>${A.map(([k, ic, nm]) => { const n = portalBadge(k); return `<button data-pgo="${k}"><span>${ic}</span>${esc(nm)}${n ? `<em>${n}</em>` : ""}</button>`; }).join("")}`).join("");
}
// 앱 스크립트는 처음 열 때 불러와요 (admin.js UD_LAZY) · 불러온 뒤 그 앱 칸만 다시 그려요
const PORTAL_GROUP = { seo: "seo", payback: "payback", i18n: "i18n", price: "price", fill: "fill", verify: "verify", imgqa: "verify", guide: "guide", brand: "brand", udlib: "udlib", con: "con", crawl: "crawl", comp: "crawl", blog: "blog", field: "field", links: "links" };
const PORTAL_DRAW = { seo: ["seoDraw"], payback: ["pbDraw"], i18n: ["i18nDraw"], price: ["priceDraw"], fill: ["fillDraw"], verify: ["vfDraw", "mqDraw"], brand: ["brandDraw"], udlib: ["udlDraw"], con: ["conDraw"], crawl: ["crawlDraw", "blogDraw"], blog: ["crawlDraw", "blogDraw"], field: ["fieldDraw"], links: ["linksDraw"] };
function portalEnsure(k) {
  const g = PORTAL_GROUP[k]; if (!g) return Promise.resolve();
  return udEnsure(g).then(() => {
    if (TAB !== "home" || !$("tab-home")) return;
    if (g === "guide") { if (PORTAL.view === "guide" && !PORTAL.faqDone) { PORTAL.faqDone = true; drawPortal(true); } return; }   // 질문 목록(GUIDE)은 한 번만 다시 그려요
    if (g === "i18n" && PORTAL.view !== "i18n") return;   // 다국어 번역은 열었을 때만 그려요
    (PORTAL_DRAW[g] || []).forEach(fn => { if (typeof window[fn] === "function") { try { window[fn](); } catch (e) { console.error(e); } } });
  }).catch(() => {});
}
// 화면 바꾸기: 섹션은 모두 그려 두고 지금 고른 것만 보여요 (입력 중인 내용이 안 날아가요)
function portalGo(k, quiet) {
  const el = $("tab-home"); if (!el) return;
  if (k !== "home" && !portalApp(k)) k = "home";
  // 업체 전체(메뉴 · 소개 등)를 뒤에서 받는 중이면 앱 화면은 다 받은 뒤에 열어요
  if (k !== "home" && typeof SHOPS_LITE !== "undefined" && SHOPS_LITE && typeof BG !== "undefined") { el.innerHTML = `<div class="empty">불러오는 중…</div>`; BG.then(() => { if (TAB === "home") portalGo(k, quiet); }); return; }
  PORTAL.view = k; try { sessionStorage.setItem("ptView", k); } catch (e) {}
  if (typeof navSync === "function" && TAB === "home") { const q = NAV_QUIET; if (quiet) NAV_QUIET = true; navSync(); NAV_QUIET = q; }
  el.querySelectorAll("[data-pv]").forEach(s => s.hidden = !(s.dataset.pv === k || (s.dataset.pv === "sub" && k !== "home")));
  el.querySelectorAll(".pt-side [data-pgo]").forEach(b => b.classList.toggle("on", b.dataset.pgo === k));
  // 같은 묶음의 다른 앱으로 바로 가는 칩 (휴대폰에서 왼쪽 메뉴 대신)
  const g = portalAppsFor().find(x => x[1].some(a => a[0] === k)), cur = el.querySelector("#ptCur");
  if (cur) { cur.innerHTML = g ? g[1].map(([id, ic, nm]) => `<button class="${id === k ? "on" : ""}" data-pgo="${id}">${ic} ${esc(nm)}</button>`).join("") : ""; cur.querySelectorAll("[data-pgo]").forEach(x => x.onclick = () => portalGo(x.dataset.pgo)); }
  portalEnsure(k);
  // 처음 열 때 그려야 하는 앱 (다국어 번역은 열어야 불러와요 — 안 그러면 빈 화면이라 새로고침이 필요했어요)
  if (k === "i18n" && typeof i18nDraw === "function") { const b = document.getElementById("ptI18n"); if (b && !b.innerHTML.trim()) i18nDraw(); }
  if (!quiet) { const m = el.querySelector(".pt-main"); if (m) window.scrollTo({ top: Math.max(0, m.getBoundingClientRect().top + window.scrollY - 70), behavior: "smooth" }); }
}
// 대시보드 '할 일' 줄로 들어오면 ✅ 오늘 할 일 칸까지 내려가요.
// 포털은 숫자를 불러온 뒤 다시 그려지니(위쪽 내용 길이가 바뀜) 5초 동안은 다시 그릴 때마다 맞춰서 내려가요. 직접 스크롤하면 멈춰요.
function portalTodoScroll() {
  if (!PORTAL.todoUntil || Date.now() > PORTAL.todoUntil) return;
  if (!PORTAL.todoHook) { PORTAL.todoHook = true; const stop = () => { PORTAL.todoUntil = 0; }; ["wheel", "touchstart", "keydown"].forEach(e => window.addEventListener(e, stop, { passive: true })); }
  requestAnimationFrame(() => { const t = $("ptTodo"); if (t && TAB === "home") window.scrollTo({ top: Math.max(0, t.getBoundingClientRect().top + scrollY - 120) }); });
}
function drawPortal(skip) {
  const el = $("tab-home"); if (!el) return;
  if (!skip && !PORTAL.loading) portalLoad();
  const G = portalTodos(), T = G.flatMap(g => g[1]), todoN = T.reduce((a, x) => a + (x[2] || 0), 0);
  const S = PORTAL.shops || [];
  const vnd = n => "₫" + Math.round(+n || 0).toLocaleString("en-US");
  const stTxt = st => ({ before: "영업 전", open_auto: "영업 중", open_manual: "영업 중", after: "영업 종료", closed_manual: "마감", dayoff: "휴무일" })[(st || {}).status] || "-";
  const others = (typeof shops !== "undefined" ? shops : []).filter(s => !S.some(x => x.id === s.id));
  el.innerHTML = `<div class="pt-wrap"><nav class="pt-side">${portalNav()}</nav><div class="pt-main">
    <div class="pt-back" data-pv="sub"><button class="btn sm" data-pgo="home">← 포털 홈</button><div class="pt-chips" id="ptCur"></div></div>
    <div class="pt-hero" data-pv="home"><div><h2>🏠 엉클데이 사내 포털</h2><p>오늘 처리할 일, 공간 바로가기, 매장 관리, 운영 가이드를 한곳에 모았어요.</p></div><button class="btn sm" data-pact="reload">↻ 새로고침</button></div>
    ${PORTAL.err ? `<div class="uni-err">${esc(PORTAL.err)}</div>` : ""}
    <section class="pt-sec" data-pv="home"><h3>🧩 사내 앱 <span class="hint">눌러서 들어가요 · 큰 화면은 왼쪽 메뉴로도 이동</span></h3>${portalApps()}</section>
    <section class="pt-sec" data-pv="home" id="ptTodo"><h3>✅ 오늘 할 일 <span class="hint">${typeof BG_BUSY !== "undefined" && BG_BUSY ? (todoN ? `${todoN}건 · 더 불러오는 중…` : "불러오는 중…") : todoN ? `${todoN}건` : "모두 처리했어요 🎉"}</span></h3>
      ${(() => { let k = -1; return G.map(([gn, items]) => `<h4 class="pt-gh">${gn} <span class="hint">${items.reduce((a, x) => a + (x[2] || 0), 0)}건</span></h4><div class="pt-todos">${items.map(([ic, l, n, go]) => { k++; return `<button class="pt-todo ${n ? "" : "zero"}" data-ptodo="${k}" ${go && n ? "" : "disabled"}><span class="ic">${ic}</span><span class="l">${esc(l)}</span><b>${n || 0}</b></button>`; }).join("")}</div>`).join(""); })()}</section>
    <section class="pt-sec" data-pv="spaces"><h3>🧭 공간 바로가기</h3>
      <div class="pt-spaces">${PORTAL_SPACES.map(s => `<div class="pt-space"><div class="h"><span class="ic">${s.ic}</span><b>${esc(s.nm)}</b></div>
        <small><b>누가</b> ${esc(s.who)}</small><small><b>로그인</b> ${esc(s.how)}</small><small><b>하는 일</b> ${esc(s.desc)}</small>
        <div class="pt-row"><a class="btn sm main" href="${s.url}" target="_blank" rel="noopener">열기 ↗</a><button class="btn sm" data-pcopy="${esc("https://www.uncleday.com" + (s.url === "/" ? "" : s.url))}">주소 복사</button></div></div>`).join("")}</div>
      <div class="pt-msgs"><b>📋 보낼 안내 문구</b>${[["owner", "사장님께"], ["staff", "직원에게"]].map(([k, l]) => `<div class="pt-msg"><span>${l}</span><button class="btn sm" data-pmsg="${k}" data-l="vi">베트남어 복사</button><button class="btn sm" data-pmsg="${k}" data-l="ko">한국어 복사</button></div>`).join("")}</div></section>
    <section class="pt-sec" data-pv="sim"><h3>🎬 운영 시뮬레이션 <span class="hint">입점 영업 · 직원 교육용 · 가짜 데이터라 아무것도 저장되지 않아요</span></h3>
      <div class="pt-spaces">${PORTAL_SIMS.map(s => `<div class="pt-space"><div class="h"><span class="ic">${s.ic}</span><b>${esc(s.nm)}</b></div><small>${esc(s.desc)}</small>
        <div class="pt-row">${[["vi", "🇻🇳 베트남어"], ["ko", "🇰🇷 한국어"]].map(([l, ln]) => `<a class="btn sm ${l === s.def ? "main" : ""}" href="/demo.html?role=${s.role}&lang=${l}" target="_blank" rel="noopener">${ln} ↗</a>`).join("")}<button class="btn sm" data-pcopy="https://www.uncleday.com/demo.html?role=${s.role}&lang=${s.def}">주소 복사</button></div></div>`).join("")}</div></section>
    <section class="pt-sec" data-pv="links" id="ptLinksSec"><h3>🔗 가게에 엉클데이 링크 달기 <span class="hint">구글 지도 예약 링크 · 페이스북 · 잘로 · 인스타 · 매장 QR — 검색 노출 1순위</span></h3><div id="ptLinks"></div></section>
    <section class="pt-sec" data-pv="field" id="ptFieldSec"><h3>📒 현장 영업 매뉴얼 <span class="hint">베트남 현지 영업 담당자용 · 베트남어 / 한국어</span></h3><div id="ptField"></div></section>
    <section class="pt-sec" data-pv="fill" id="ptFillSec"><h3>📋 가게 정보 채우기 <span class="hint">업체별 검색 점수 100점 만점 — 사진 · 가격 · 후기 · 소개 · 위치 빈 칸 찾기 · 사장님께 요청 · 후기 요청</span></h3><div id="ptFill"></div></section>
    <section class="pt-sec" data-pv="price" id="ptPriceSec"><h3>💰 가격 채우기 <span class="hint">업체 메뉴 가격 — 채울수록 검색 · AI 에 강해져요 · 영업 현장에서 휴대폰으로</span></h3><div id="ptPrice"></div></section>
    <section class="pt-sec" data-pv="verify" id="ptVerifySec"><h3>🔍 업체 정보 검수 <span class="hint">홈페이지 · 페이스북 원문과 엉클데이에 들어간 내용을 나란히 — 모아 온 정보는 초안이라 [넣기]를 눌러야 손님 화면에 나가요</span></h3><div id="ptVerify"></div></section>
    <section class="pt-sec" data-pv="ai"><h3>💳 AI 사용량 <span class="hint">엉클데이 기능이 쓴 AI 토큰 · 금액 · 콘솔 잔액을 적어 두면 대략 잔액</span></h3><div id="ptAi"></div></section>
    <section class="pt-sec" data-pv="imgqa" id="ptImgqaSec"><h3>🖼️ 이미지 검수 <span class="hint">원본 · 작업본 · 실제 노출 비교 → 통과 · 문제 · 보류 — 현장 사진이나 사진 사용을 허락한 업체만 공개돼요</span></h3><div id="ptImgqa"></div></section>
    <section class="pt-sec" data-pv="crawl" id="ptCrawlSec"><h3>🔗 링크로 가게 가져오기 <span class="hint">가게 홈페이지 · 가격표 링크를 넣으면 정보를 뽑아 와서 검색 페이지로 만들어요</span></h3><div id="ptCrawl"></div></section>
    <section class="pt-sec" data-pv="comp" id="ptCompSec"><h3>🔍 경쟁사 분석 <span class="hint">경쟁 사이트가 노리는 검색어 중 엉클데이에 없는 것 · 경쟁사가 소개한 가게 중 엉클데이에 없는 곳</span></h3><div id="ptComp"></div></section>
    <section class="pt-sec" data-pv="blog" id="ptBlogSec"><h3>📝 블로그 <span class="hint">검색어 하나로 우리 데이터 글 만들기 — 가까운 순 · 실제 가격 · 영업시간 · FAQ, 매시간 최신으로</span></h3><div id="ptBlog"></div></section>
    <section class="pt-sec" data-pv="con" id="ptConSec"><h3>🔎 엉클데이 서치 콘솔 <span class="hint">사이트의 모든 페이지가 구글에 색인됐는지 — 종류별 · URL 검사 · 사이트맵</span></h3><div id="ptCon"></div></section>
    <section class="pt-sec" data-pv="i18n" id="ptI18nSec"><h3>🌐 다국어 번역 <span class="hint">손님 사이트 13개 언어 — 한 · 영 · 베는 직접, 나머지 10개는 AI 번역</span></h3><div id="ptI18n"></div></section>
    <section class="pt-sec" data-pv="payback" id="ptPaybackSec"><h3>💸 결제 확인 · 페이백 <span class="hint">다녀온 손님이 알려 준 받은 시술 · 결제 금액 · 영수증과 업체가 적은 금액 비교 — 다르면 여기서 확정</span></h3><div id="ptPayback"></div></section>
    <section class="pt-sec" data-pv="seo" id="ptSeoSec"><h3>🔎 검색 유입 · 리드 <span class="hint">구글 · 네이버 · AI 에서 들어온 손님 수 · 미입점 가게 문의 · 영업용 조회수</span></h3><div id="ptSeo"></div></section>
    <section class="pt-sec" data-pv="udlib"><h3>📁 엉클데이 자료실 <span class="hint">우리 카톡 QR · 채널 주소 · 블로그 · 참고 링크 · 자주 쓰는 문구 · 파일 (관리자만)</span></h3><div id="ptUdlib"></div></section>
    <section class="pt-sec" data-pv="brand"><h3>🎨 브랜드 자료실 (CI) <span class="hint">명함 · 홍보물 · 자료 만들 때 쓰는 로고 · 색 · 글꼴 · 원본 파일</span></h3><div id="ptBrand"></div></section>
    <section class="pt-sec" data-pv="shops"><h3>🏪 매장별 관리 <span class="hint">현황판 쓰는 매장 ${S.length}곳</span></h3>
      ${S.length ? `<div class="pt-shops">${S.map(s => `<div class="pt-shop"><div class="h"><b>${esc(s.name)}</b><span class="uni-chip ${(s.state || {}).is_open ? "ok" : ""}">${stTxt(s.state)}</span></div>
        <div class="nums"><span>출근 <b>${s.in_now}/${s.staff}</b></span><span>시술 중 <b>${s.working}</b></span><span>대기 <b>${s.waiting}</b></span><span>오늘 <b>${s.done_today}</b> · ${vnd(s.rev_today)}</span>${s.pending_req ? `<span class="warn">요청 대기 <b>${s.pending_req}</b></span>` : ""}<span>📱 ${s.app}명</span></div>
        <div class="pt-row"><button class="btn sm" data-pboard="${esc(s.id)}" data-nm="${esc(s.name)}">🗺️ 보기</button><button class="btn sm" data-pedit="${esc(s.id)}" data-nm="${esc(s.name)}">✏️ 대신 수정</button><button class="btn sm" data-pstaff="${esc(s.id)}" data-nm="${esc(s.name)}">👩 직원 · PIN</button><button class="btn sm" data-pacc="${esc(s.id)}">🔑 사장님 계정</button><button class="btn sm" data-plinks="${esc(s.id)}">🔗 링크 · QR</button></div></div>`).join("")}</div>` : `<div class="uni-empty">아직 현황판을 쓰는 매장이 없어요.</div>`}
      ${others.length ? `<div class="pt-start"><span>현황판을 아직 안 쓰는 업체를 대신 설정해 주기:</span><select id="ptOther" data-ss>${others.map(s => `<option value="${esc(s.id)}">${esc((s.name && (s.name.ko || s.name.en || s.name.vi)) || s.id)}</option>`).join("")}</select><button class="btn sm main" data-pact="start">✏️ 대신 설정 시작</button></div>` : ""}
    </section>
    <section class="pt-sec" data-pv="audit"><h3>🛠️ 최근 대신 수정 기록 <span class="hint">사장님 화면 '오늘'에도 똑같이 보여요</span></h3>
      ${(PORTAL.audit || []).length ? `<div class="pt-audit">${PORTAL.audit.map(a => `<div><span>${esc(new Date(a.at).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }))}</span><b>${esc(a.shop || a.shop_id)}</b> ${esc(a.summary || "")} <small>${esc(a.who || "")}</small></div>`).join("")}</div>` : `<p class="hint">아직 대신 수정한 기록이 없어요.</p>`}</section>
    <section class="pt-sec" data-pv="guide" id="ptGuide"><h3>📘 운영 가이드 · 매뉴얼 <span class="hint">내용은 📘 사용 안내 한 곳에서만 고쳐요</span></h3>
      ${PORTAL.guide ? `<button class="btn sm" data-pact="guideclose">← 포털 요약으로</button><div id="ptGuideBox" style="margin-top:10px"></div>` : `<div class="pt-guide">
        <div><b>📘 전체 사용 안내</b><small>예약 처리 · 업체 관리 · 채팅 · 백업 · 사장님 페이지 · 유니버스까지 팀원용 설명서 (검색 가능)</small><button class="btn sm main" data-pact="guide">열기</button></div>
        ${portalFaq().map(it => `<div><b>${it.ic || "❓"} ${esc(it.t)}</b><small>${it.b}</small></div>`).join("")}</div>`}</section></div></div>`;
  if (typeof IS_FIELD === "function" && IS_FIELD()) {   // 현장 영업 직원: 허락된 앱 칸만 남겨요
    el.querySelectorAll("[data-pv]").forEach(x => { const v = x.dataset.pv; if (v === "sub") return;
      if (v === "home") { if (x.matches("section") && !x.querySelector(".pt-apps")) x.remove(); return; }
      if (!FIELD_APPS.includes(v)) x.remove(); });
    const hp = el.querySelector(".pt-hero p"); if (hp) hp.textContent = "가게 정보 · 가격 · 사진 입력, 업체 영업 보드, 링크 · QR, 현장 영업 매뉴얼";
  }
  portalBind(el);
  portalGo(PORTAL.view || "home", true);
  if (typeof brandDraw === "function") brandDraw();
  if (typeof udlDraw === "function") udlDraw();
  if (typeof seoDraw === "function") seoDraw();
  if (typeof pbDraw === "function") pbDraw();
  if (typeof i18nDraw === "function" && PORTAL.view === "i18n") i18nDraw();
  if (typeof priceDraw === "function") priceDraw();
  if (typeof fillDraw === "function") fillDraw();
  if (typeof fieldDraw === "function") fieldDraw();
  if (typeof linksDraw === "function") linksDraw();
  if (typeof crawlDraw === "function") crawlDraw();
  if (typeof vfDraw === "function") vfDraw();
  if (typeof mqDraw === "function") mqDraw();
  if (typeof aiDraw === "function") aiDraw();
  if (typeof blogDraw === "function") blogDraw();
  if (typeof conDraw === "function") conDraw();
  if (PORTAL.guide && $("ptGuideBox") && typeof drawGuide === "function") drawGuide($("ptGuideBox"));
}
// 포털 요약에 보여 줄 질문: 📘 사용 안내의 '🌌 유니버스 · 포털' 묶음에서 가져와요 (따로 쓰지 않아요)
function portalFaq() {
  const G = typeof GUIDE !== "undefined" ? GUIDE : [];
  const srch = G.find(s => /검색 노출/.test(s.sec)), sec = G.find(s => /유니버스/.test(s.sec));   // 🔎 검색 노출(중요)을 맨 앞에
  return [...(srch ? srch.items : []), ...(sec ? sec.items : [])];
}

function portalBind(el) {
  const T = portalTodos().flatMap(g => g[1]);
  el.querySelectorAll("[data-ptodo]").forEach(b => b.onclick = () => { const go = T[+b.dataset.ptodo][3]; if (go) go(); });
  el.querySelectorAll("[data-pgo]").forEach(b => b.onclick = () => portalGo(b.dataset.pgo));
  el.querySelectorAll("[data-pcopy]").forEach(b => b.onclick = () => portalCopy(b.dataset.pcopy));
  el.querySelectorAll("[data-pmsg]").forEach(b => b.onclick = () => portalCopy(PORTAL_MSG[b.dataset.pmsg][b.dataset.l]));
  el.querySelectorAll("[data-pboard]").forEach(b => b.onclick = () => udEnsure("uni").then(() => uniOpenBoard(b.dataset.pboard, b.dataset.nm)).catch(() => {}));
  el.querySelectorAll("[data-pedit]").forEach(b => b.onclick = () => udEnsure("uni").then(() => uniOpenBoard(b.dataset.pedit, b.dataset.nm, true)).catch(() => {}));
  el.querySelectorAll("[data-pstaff]").forEach(b => b.onclick = () => portalStaff(b.dataset.pstaff, b.dataset.nm));
  el.querySelectorAll("[data-plinks]").forEach(b => b.onclick = () => udEnsure("links").then(() => { LNK.id = b.dataset.plinks; LNK.q = ""; linksDraw(); portalGo("links"); }).catch(() => {}));
  el.querySelectorAll("[data-pacc]").forEach(b => b.onclick = () => { if (typeof openEditor === "function") openEditor(b.dataset.pacc); });
  el.querySelectorAll("[data-pact]").forEach(b => b.onclick = () => {
    const a = b.dataset.pact;
    if (a === "reload") { PORTAL.shops = null; return drawPortal(); }
    if (a === "guide") { PORTAL.guide = true; drawPortal(true); return; }
    if (a === "guideclose") { PORTAL.guide = false; return drawPortal(true); }
    if (a === "start") { const s = el.querySelector("#ptOther"); if (!s) return; const v = s.value, nm = s.options[s.selectedIndex].text; udEnsure("uni").then(() => uniOpenBoard(v, nm, true)).catch(() => {}); }
  });
}
async function portalCopy(txt) {
  try { await navigator.clipboard.writeText(txt); toast("복사했어요"); }
  catch (e) { prompt("아래 내용을 복사해 주세요", txt); }
}

// 👩 직원 · PIN (사장님과 연락이 안 될 때 엉클데이가 대신 PIN 만들기 — 기록이 남아요)
async function portalStaff(shopId, name) {
  const ov = document.createElement("div"); ov.className = "uni-ov";
  ov.innerHTML = `<div class="uni-ov-in pt-pin"><div class="uni-ov-h"><b>👩 ${esc(name)} · 직원 · PIN</b><button class="btn sm" data-x>닫기</button></div><div class="uni-ov-b" id="ptPinB"><p class="hint">불러오는 중…</p></div></div>`;
  document.body.appendChild(ov);
  const close = () => { ov.remove(); document.removeEventListener("keydown", onKey); }, onKey = e => { if (e.key === "Escape") close(); };
  document.addEventListener("keydown", onKey); ov.querySelector("[data-x]").onclick = close; ov.onclick = e => { if (e.target === ov) close(); };
  const body = ov.querySelector("#ptPinB"); let shown = {};
  const draw = async () => {
    const { data, error } = await sb.rpc("board_get", { shop: shopId });
    if (error) { body.innerHTML = `<div class="uni-err">${esc(error.message)}</div>`; return; }
    const S = data.staff || [];
    body.innerHTML = `<p class="uni-note" style="margin-top:0">PIN은 보통 사장님이 만들어요. 사장님과 연락이 안 될 때만 여기서 새로 만들어 직원에게 보내 주세요. 새로 만들면 그 직원의 예전 PIN과 로그인은 바로 끊기고, 사장님 화면에 기록이 남아요.</p>
      ${S.length ? S.map(s => `<div class="pt-st"><div><b>${esc(s.name)}</b> <small>${s.role === "rcp" ? "리셉션" : "테라피스트"}</small><br><small>${s.has_phone ? "📞 전화번호 있음" : "⚠️ 전화번호 없음 → ✏️ 대신 수정 → ⚙️ → 직원에서 넣어 주세요"} · ${s.app ? "📱 직원 화면 사용 중" : "직원 화면 안 씀"}</small>
          ${shown[s.id] ? `<div class="pt-pinshow">PIN <b>${esc(shown[s.id])}</b> <button class="btn sm" data-cp="${esc(shown[s.id])}" data-nm="${esc(s.name)}">안내 문구 복사</button></div>` : ""}</div>
        <button class="btn sm ${s.app ? "" : "main"}" data-pin="${s.id}" data-nm="${esc(s.name)}" ${s.has_phone ? "" : "disabled"}>${s.app ? "PIN 다시 만들기" : "PIN 만들기"}</button></div>`).join("") : `<p class="hint">직원이 아직 없어요. ✏️ 대신 수정 → ⚙️ 매장 설정 → 직원에서 넣을 수 있어요.</p>`}`;
    body.querySelectorAll("[data-pin]").forEach(b => b.onclick = async () => {
      if (!confirm(`${b.dataset.nm}님 PIN을 새로 만들까요? 예전 PIN은 더 이상 안 돼요.`)) return;
      const r = await sb.rpc("staff_pin_reset", { shop: shopId, sid: b.dataset.pin });
      if (r.error) return toast(r.error.message);
      shown[b.dataset.pin] = r.data; draw();
    });
    body.querySelectorAll("[data-cp]").forEach(b => b.onclick = () => portalCopy(`Uncle Day: ${b.dataset.nm} ơi, mã PIN mới của bạn là ${b.dataset.cp}. Đăng nhập www.uncleday.com/staff bằng số điện thoại của bạn và PIN này. (직원 화면 www.uncleday.com/staff — 새 PIN ${b.dataset.cp})`));
  };
  draw();
}
// 포털을 다시 그릴 때마다 '오늘 할 일로 내려가기' 요청이 남아 있으면 맞춰서 내려가요
{ const _drawPortal = drawPortal; drawPortal = function (skip) { const r = _drawPortal(skip); portalTodoScroll(); return r; }; }

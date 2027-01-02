/* =========================================================
   👥 고객 관리 (CRM)
   - 같은 연락처로 들어온 예약을 한 손님으로 자동으로 묶어요 (DB가 해 줘요)
   - 손님 카드: 이용 내역 · 메모 · 태그 · 연락 기록 · 쿠폰
   - 쿠폰·이벤트 안내는 '받을게요'에 동의한 손님에게만
   ========================================================= */
let CUSTOMERS = [], COUPONS = [], CRM_READY = null;
let crmSeg = "all", crmQ = "", crmTag = "", crmSel = new Set();
// 🙈 숨긴 손님 · 🧪 테스트 · 📌 상담 반영 (universe96)
let CRM_V96 = false, CRM_TESTLOG = new Set(), trashSel = new Set();

async function loadCrm() {
  const [c, k] = await Promise.all([
    fetchAll(() => sb.from("customers").select("*").order("last_at", { ascending: false }).order("id")),   // 1,000줄씩 이어 받기 (서버는 한 번에 1,000줄까지)
    fetchAll(() => sb.from("coupons").select("*").order("created_at", { ascending: false }).order("id"))]);
  if (c.error) { CRM_READY = false; CUSTOMERS = []; COUPONS = []; return; }
  CRM_READY = true; CUSTOMERS = c.data || []; COUPONS = k.error ? [] : (k.data || []);
  CRM_V96 = !(await sb.from("customers").select("hidden_at").limit(1)).error;
  if (typeof loadV97 === "function") await loadV97();
  // 기록 글에 '테스트'가 적힌 손님 (🧪 테스트 후보 찾기용)
  const tl = await fetchAll(() => sb.from("customer_logs").select("customer_id").or("body.ilike.%테스트%,body.ilike.%test%").order("id"));
  CRM_TESTLOG = new Set((tl.data || []).map(x => x.customer_id));
}
const CRM_TEST_RE = /test|테스트|テスト|测试|тест|example\.(com|org)/i;
const crmLive = () => CUSTOMERS.filter(c => !c.hidden_at);
const crmName = c => c.name || "(이름 없음)";
/* 같은 이름 손님 구분: 이름은 그대로 두고, 같은 이름이 2명 이상이면 #번호표 · 첫 문의일을 붙여요 (id 앞 4글자 · 관리자 화면에서만)
   + 직원이 적은 구분 표시(customers.label · 관리자 전용). 이름만 보고 손님을 묶거나 합치지 않아요 */
const nmKey = n => String(n || "").trim().toLowerCase().replace(/\s+/g, " ");
const TH_CUST = {};   // 채팅 대화 번호 → 손님 번호 (상담 기록에서 알게 된 것만)
let DUP = { src: null, len: -1, m: null };
const dupReset = () => { DUP.m = null; };
function dupGroups() {
  if (DUP.m && DUP.src === CUSTOMERS && DUP.len === CUSTOMERS.length) return DUP.m;
  const m = new Map();
  CUSTOMERS.forEach(c => { const k = nmKey(c.name); if (!k || c.hidden_at) return; const g = k + "|" + (c.is_test ? 1 : 0); (m.get(g) || m.set(g, []).get(g)).push(c); });
  m.forEach(a => a.sort((x, y) => String(x.first_at || x.created_at || "").localeCompare(String(y.first_at || y.created_at || ""))));
  DUP = { src: CUSTOMERS, len: CUSTOMERS.length, m }; return m;
}
const dupOthers = (name, isTest) => dupGroups().get(nmKey(name) + "|" + (isTest ? 1 : 0)) || [];
const custNo = c => "#" + String(c.id || "").replace(/-/g, "").slice(0, 4);
const custFirst = c => { const t = String(c.first_at || c.created_at || ""); return t ? t.slice(5, 10).replace("-", "/") : ""; };
function custTagText(c) {   // 글자만 (확인 창 · 알림용)
  if (!c) return ""; const g = dupOthers(c.name, c.is_test);
  return [g.length >= 2 ? custNo(c) + (custFirst(c) ? " · " + custFirst(c) : "") : "", c.label || ""].filter(Boolean).join(" · ");
}
function custTag(cid) {   // 이름 옆에 붙이는 작은 표시 (없으면 빈 글자)
  const c = cid && CUSTOMERS.find(x => x.id === cid); if (!c) return "";
  const g = dupOthers(c.name, c.is_test); let h = "";
  if (g.length >= 2) h += ` <small class="dup-tag" title="같은 이름의 손님이 ${g.length}명 있어요 · 첫 문의 ${esc(custFirst(c))}">${esc(custNo(c))}${custFirst(c) ? " · " + esc(custFirst(c)) : ""}</small>`;
  if (typeof ccBadge === "function" && (c.country || c.nationality)) h += " " + ccBadge(c.country, c.nationality);
  if (c.label) h += ` <small class="cu-label" title="${esc(c.label)} (관리자에게만 보여요)">${esc(c.label)}</small>`;
  return h;
}
const crmLooksTest = c => c.is_test || CRM_TESTLOG.has(c.id) || CRM_TEST_RE.test([c.name, c.contact, c.memo, (c.tags || []).join(" ")].join(" "))
  || BOOKINGS.some(b => b.customer_id === c.id && CRM_TEST_RE.test([b.customer_name, b.contact, b.note, b.admin_memo].join(" ")));
const crmTestBadge = c => c.is_test ? ` <span class="ctag test">🧪 테스트</span>` : crmLooksTest(c) ? ` <span class="ctag maybe">테스트로 보임</span>` : "";

const CRM_TAGS = ["VIP", "재방문", "가족", "커플", "친구·단체", "출장", "피부관리", "마사지", "주의 필요"];
const DONE_ST = ["visited", "settled"];
const daysAgo = d => d ? Math.floor((Date.now() - new Date(d)) / 864e5) : null;
// 손님이 한 칸에 "전화 / 카톡 ID / 이메일"을 같이 적은 연락처를 종류별로 나눠 보여요 (저장된 글자는 그대로 · 화면에서만 나눔)
const ctSplit = t => { const o = { phone: [], email: [], id: [] }, keep = []; String(t || "").replace(/https?:\/\/[^\s,;|]+/gi, u => "\u0001" + (keep.push(u) - 1) + "\u0001").split(/[\/,;|\n]+/).map(x => x.trim().replace(/\u0001(\d+)\u0001/g, (_, i) => keep[+i])).filter(x => x && !/^(none|null|undefined|-|없음|x|n\/a)$/i.test(x)).forEach(x => { if (/@/.test(x)) o.email.push(x); else if (/^\+?[\d\s().-]{8,}$/.test(x)) o.phone.push(x); else o.id.push(x); }); return o; };
// 연락처 입력칸 세 개(전화 · 카톡 ID · 이메일) · 저장할 때는 예전처럼 한 글자열 "전화/ID/이메일" (DB 변경 없음)
const ctFields = (p, v, ph) => { const o = ctSplit(v), a = x => esc(x.join(" / ")); ph = ph || {}; return `<div class="ct-3">
  <label class="f"><span>📞 전화 · 왓츠앱</span><input id="${p}Ph" inputmode="tel" autocomplete="off" value="${a(o.phone)}" placeholder="${esc(ph.ph || "+82 10 1234 5678")}"></label>
  <label class="f"><span>💬 카톡 · 잘로 · 라인 ID</span><input id="${p}Id" autocomplete="off" value="${a(o.id)}" placeholder="${esc(ph.id || "kakao ID")}"></label>
  <label class="f"><span>✉️ 이메일</span><input id="${p}Em" type="email" autocomplete="off" value="${a(o.email)}" placeholder="${esc(ph.em || "name@example.com")}"></label></div>`; };
const ctRead = p => ["Ph", "Id", "Em"].map(k => { const e = document.getElementById(p + k); return e ? e.value.trim() : ""; }).filter(Boolean).join("/");
const ctPh = t => { const o = ctSplit(t); return { ph: o.phone[0], id: o.id[0], em: o.email[0] }; };
const ctHtml = (t, mask) => { const o = ctSplit(t), m = mask === false ? (x => x) : (x => maskContact(x)), e = x => String(x).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])); const L = [["📞", o.phone.map(m)], ["💬", o.id], ["✉️", o.email]].filter(x => x[1].length).map(x => `<span class="ct-l">${x[0]} ${x[1].map(e).join(" · ")}</span>`); return L.length ? L.join("") : ""; };
const maskContact = c => { c = String(c || ""); const d = c.replace(/\D/g, ""); return d.length >= 8 && !/[A-Za-z@]/.test(c) ? c.replace(/\d(?=\d{4})/g, (x, i) => i < c.length - 8 ? x : "•") : c; };

const custBookingIds = ids => BOOKINGS.concat(TEST_BK).filter(b => ids.includes(b.customer_id)).map(b => b.id);
// 손님별 이용 통계 (예약 목록에서 계산)
function custStats(cid) {
  const bs = BOOKINGS.filter(b => b.customer_id === cid);
  const done = bs.filter(b => DONE_ST.includes(b.status));
  const paid = done.reduce((t, b) => t + (+b.paid_amount || 0), 0), estN = done.filter(b => b.amount_basis === "est" && b.paid_amount != null).length;
  const cnt = {}; done.forEach(b => { cnt[b.shop_id] = (cnt[b.shop_id] || 0) + 1; });
  const fav = Object.entries(cnt).sort((a, b) => b[1] - a[1])[0];
  const lastVisit = done.map(b => b.visit_date).filter(Boolean).sort().pop() || null;
  return { bs, estN, all: bs.length, done: done.length, cancel: bs.filter(b => ["cancelled", "noshow"].includes(b.status)).length,
    noshow: bs.filter(b => b.status === "noshow").length, paid, fav: fav ? fav[0] : null, favN: fav ? fav[1] : 0, lastVisit,
    coupons: COUPONS.filter(k => k.customer_id === cid && k.status === "issued").length };
}
const SEGS = [
  ["all", "전체", () => true],
  ["repeat", "🔁 재방문 (2회+)", (c, s) => s.done >= 2],
  ["once", "1️⃣ 한 번 방문", (c, s) => s.done === 1],
  ["never", "⏳ 아직 방문 전", (c, s) => s.done === 0],
  ["ok", "✅ 안내 동의", c => c.marketing_ok],
  ["sleep", "💤 90일 넘게 안 옴", (c, s) => s.lastVisit && daysAgo(s.lastVisit) > 90],
  ["coupon", "🎟 쿠폰 보유", (c, s) => s.coupons > 0],
  ["new", "🆕 이번 달 처음", c => (c.first_at || "").slice(0, 7) === vnToday().slice(0, 7)],
  ["test", "🧪 테스트", c => crmLooksTest(c)]];

let crmView = "inq";   // inq 문의 기록 · cust 전체 손님 · trash 숨긴 손님 (예약 손님은 📅 예약관리)
const crmViewBar = () => `<div class="crm-views"><button class="chip ${crmView === "inq" ? "on" : ""}" data-crmv="inq">💬 문의 기록 <small>채팅 자동 기록</small></button><button class="chip ${crmView === "cust" ? "on" : ""}" data-crmv="cust">👥 전체 손님</button>${CRM_V96 ? `<button class="chip ${crmView === "trash" ? "on" : ""}" data-crmv="trash">🙈 숨긴 손님 <small>${CUSTOMERS.filter(c => c.hidden_at).length}</small></button>` : ""}</div>`;
function crmViewBind(el) { el.querySelectorAll("[data-crmv]").forEach(b => b.onclick = () => { if (crmView === b.dataset.crmv) return; crmView = b.dataset.crmv; if (typeof INQ !== "undefined") INQ.rows = null; NAV_QUIET = false; navSync(); drawCrm(); }); }
// 손님 카드 등에서 바꾼 뒤: 지금 보고 있는 탭만 다시 그려요
function crmRefresh() { if (TAB === "crm") drawCrm(); else if (TAB === "bk") drawBookings(); }
async function drawCrm() {
  const el = $("tab-crm");
  if (crmView === "inq" && typeof drawInq === "function") { if (CRM_READY === null) await loadCrm(); await drawInq(el); if (typeof mcpBox === "function") await mcpBox(el).catch(() => {}); el.insertAdjacentHTML("afterbegin", crmViewBar()); crmViewBind(el); return; }
  if (CRM_READY === null) { el.innerHTML = `<p class="hint" style="padding:20px">불러오는 중…</p>`; await loadCrm(); }
  if (!CRM_READY) {
    el.innerHTML = `<div class="box" style="margin-top:16px"><h3>👥 고객 관리 준비가 필요해요</h3><p class="hint">사장님이 Supabase SQL Editor에서 <a href="https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/crm.sql" target="_blank">crm.sql</a>을 한 번 실행해 주세요. 실행하면 지금까지의 예약이 손님별로 자동으로 묶여요.</p></div>`;
    return;
  }
  if (crmView === "trash") return drawTrash(el);
  const everyC = crmLive(), live = everyC.filter(c => !c.is_test), testSeg = crmSeg === "test";   // 테스트 손님은 '🧪 테스트'에서만
  crmSel.forEach(id => { if (!(testSeg ? everyC : live).some(c => c.id === id)) crmSel.delete(id); });
  const rows = live.map(c => ({ c, s: custStats(c.id) })), everyRows = everyC.map(c => ({ c, s: custStats(c.id) }));
  const segFn = (SEGS.find(x => x[0] === crmSeg) || SEGS[0])[2];
  const q = crmQ.trim().toLowerCase();
  const list = (testSeg ? everyRows : rows).filter(({ c, s }) => segFn(c, s) && (!crmTag || (c.tags || []).includes(crmTag))
    && (!q || [c.name, c.contact, (c.tags || []).join(" "), c.memo].join(" ").toLowerCase().includes(q)));
  const tagsAll = [...new Set(live.flatMap(c => c.tags || []))].sort();
  const sum = k => (k === "test" ? everyRows : rows).filter(({ c, s }) => SEGS.find(x => x[0] === k)[2](c, s)).length;
  const totalPaid = rows.reduce((t, r) => t + r.s.paid, 0), repeat = sum("repeat"), visited = rows.filter(r => r.s.done > 0).length;
  el.innerHTML = `
    <div class="kpis" style="margin-top:14px">
      <div class="kpi"><small>손님</small><b>${live.length.toLocaleString()}명</b><span class="hint">이번 달 처음 ${sum("new")}명</span></div>
      <div class="kpi"><small>재방문율</small><b>${visited ? Math.round(repeat / visited * 100) : 0}%</b><span class="hint">방문 손님 ${visited}명 중 ${repeat}명</span></div>
      <div class="kpi"><small>안내 동의</small><b>${sum("ok")}명</b><span class="hint">쿠폰·이벤트를 보낼 수 있는 손님</span></div>
      <div class="kpi"><small>손님 결제 합계</small><b>${vnd(totalPaid)}</b><span class="hint">1인 평균 ${visited ? vnd(totalPaid / visited) : "-"}</span></div>
    </div>
    <div class="crm-bar">
      <div class="crm-segs">${SEGS.map(([k, n]) => `<button class="chip ${crmSeg === k ? "on" : ""}" data-seg="${k}">${n} <small>${sum(k)}</small></button>`).join("")}</div>
      <div class="crm-filters"><input id="crmQ" placeholder="🔎 이름·연락처·태그·메모 검색" value="${esc(crmQ)}">
        <select id="crmTag"><option value="">태그 전체</option>${tagsAll.map(t => `<option ${t === crmTag ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
        <button class="btn" id="crmEmails" title="안내 받기에 동의했고 이메일이 있는 손님">📧 동의한 이메일 복사</button><button class="btn" id="crmCoupons">🎟 쿠폰 목록 (${COUPONS.filter(k => k.status === "issued").length})</button></div>
    </div>
    <div class="crm-bulk" ${crmSel.size ? "" : "hidden"}><b>${crmSel.size}명 선택</b>
      <button class="btn main sm" id="crmBulkCoupon">🎟 쿠폰 한꺼번에 발급</button><button class="btn sm" id="crmBulkMsg">💬 메시지 만들기</button>${CRM_V96 ? `<button class="btn sm" id="crmBulkTest">🧪 테스트 표시</button><button class="btn sm danger" id="crmBulkHide">🙈 숨기기</button>` : ""}<button class="btn sm" id="crmBulkClear">선택 풀기</button>
      <span class="hint">동의하지 않은 손님은 자동으로 빠져요</span></div>
    ${CRM_V96 ? "" : `<p class="hint">숨기기 · 테스트 표시 · 상담 반영을 쓰려면 <code>supabase/universe96.sql</code> 을 한 번 실행해 주세요.</p>`}
    <div class="tscroll"><table class="t crm-tbl"><thead><tr><th class="ck"><input type="checkbox" id="crmAll"></th><th>손님</th><th>연락처</th><th class="num">예약 · 방문</th><th class="num">결제 합계</th><th>마지막 방문</th><th>자주 간 업체</th><th class="c" title="마케팅 수신 동의 · 🎟 쓸 수 있는 쿠폰">안내 동의</th>${CRM_V96 ? "<th></th>" : ""}</tr></thead>
    <tbody>${list.slice(0, 500).map(({ c, s }) => `<tr data-cid="${c.id}">
      <td class="ck"><input type="checkbox" data-sel="${c.id}" ${crmSel.has(c.id) ? "checked" : ""}></td>
      <td><b>${esc(crmName(c))}</b>${custTag(c.id)} <small class="hint">${LANG_KO[c.lang] || ""}</small>${crmTestBadge(c)}${(c.tags || []).length ? `<div class="crm-tags">${c.tags.map(t => `<span class="ctag">${esc(t)}</span>`).join("")}</div>` : ""}</td>
      <td class="hint">${ctHtml(c.contact) || `<span class="badge wait" title="연락처가 없어요 · 손님 상세에서 적을 수 있어요">연락처 없음</span>`}</td>
      <td class="num">${s.all}건 · <b>${s.done}회</b>${s.cancel ? `<br><small class="hint">취소·노쇼 ${s.cancel}</small>` : ""}</td>
      <td class="num">${s.paid ? vnd(s.paid) : `<span class="hint">-</span>`}${s.estN ? ' <span class="est-tag" title="업체 확인 전 추정 금액이 들어 있어요">추정 포함</span>' : ""}</td>
      <td>${s.lastVisit ? `${s.lastVisit.slice(5).replace("-", "/")} <small class="hint">${daysAgo(s.lastVisit)}일 전</small>` : `<small class="hint">-</small>`}</td>
      <td>${s.fav ? `${esc((shopById(s.fav) || {}).name ? shopById(s.fav).name.ko : s.fav)} <small class="hint">${s.favN}회</small>` : `<span class="hint">-</span>`}</td>
      <td class="c">${c.marketing_ok ? "✅" : `<span class="hint">—</span>`}${s.coupons ? ` 🎟${s.coupons}` : ""}</td>${CRM_V96 ? `<td class="nw"><button class="btn sm" data-hide="${c.id}">숨김</button>${c.is_test ? ` <button class="btn sm" data-untest="${c.id}">해제</button>` : ""}</td>` : ""}</tr>`).join("")
      || `<tr><td colspan="9" class="hint" style="padding:24px;text-align:center">${live.length ? "조건에 맞는 손님이 없어요" : "아직 손님이 없어요. 예약이 들어오면 연락처별로 자동으로 생겨요."}</td></tr>`}</tbody></table></div>
    ${list.length > 500 ? `<p class="hint">앞의 500명만 보여요. 검색이나 조건으로 좁혀 주세요.</p>` : ""}
    <p class="hint" style="margin-top:10px">💡 같은 <b>연락처</b>로 들어온 예약은 한 손님으로 자동으로 묶여요 (010-1234-5678 = +82 10 1234 5678, 카톡 ID는 대소문자·띄어쓰기 무시). 연락처가 없는 예약은 묶이지 않아요.</p>`;
  el.insertAdjacentHTML("afterbegin", crmViewBar()); crmViewBind(el);
  el.querySelectorAll("[data-seg]").forEach(b => b.onclick = () => { crmSeg = b.dataset.seg; drawCrm(); });
  const qi = $("crmQ"); qi.oninput = () => { crmQ = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { drawCrm(); const n = $("crmQ"); n.focus(); n.setSelectionRange(n.value.length, n.value.length); }, 250); };
  $("crmTag").onchange = e => { crmTag = e.target.value; drawCrm(); };
  $("crmCoupons").onclick = openCouponList;
  $("crmEmails").onclick = async () => {
    const q = c => `"${String(c || "").replace(/"/g, '""')}"`;
    const rows = live.filter(c => c.marketing_ok && c.email);
    if (!rows.length) return toast("안내 받기에 동의한 이메일이 아직 없어요");
    const txt = ["이름,이메일,언어"].concat(rows.map(c => [q(crmName(c)), q(c.email), q(c.lang)].join(","))).join("\n");
    try { await navigator.clipboard.writeText(txt); toast(`동의한 ${rows.length}명의 이메일을 복사했어요 (엑셀에 붙여 넣기)`); } catch (e) { toast("복사하지 못했어요"); }
  };
  el.querySelectorAll("tr[data-cid]").forEach(tr => tr.onclick = e => { if (e.target.closest("input,button")) return; openCustomer(tr.dataset.cid); });
  el.querySelectorAll("[data-hide]").forEach(b => b.onclick = e => { e.stopPropagation(); crmHide([b.dataset.hide], () => drawCrm()); });
  el.querySelectorAll("[data-untest]").forEach(b => b.onclick = async e => { e.stopPropagation(); b.disabled = true; if (await markTest({ customers: [b.dataset.untest], bookings: custBookingIds([b.dataset.untest]) }, false)) drawCrm(); else b.disabled = false; });
  el.querySelectorAll("[data-sel]").forEach(x => x.onchange = () => { x.checked ? crmSel.add(x.dataset.sel) : crmSel.delete(x.dataset.sel); drawCrm(); });
  $("crmAll").onchange = e => { list.slice(0, 500).forEach(({ c }) => e.target.checked ? crmSel.add(c.id) : crmSel.delete(c.id)); drawCrm(); };
  if ($("crmBulkClear")) {
    $("crmBulkClear").onclick = () => { crmSel.clear(); drawCrm(); };
    $("crmBulkCoupon").onclick = () => issueCoupon([...crmSel]);
    $("crmBulkMsg").onclick = () => composeMsg([...crmSel]);
    if ($("crmBulkHide")) {
      $("crmBulkHide").onclick = () => crmHide([...crmSel], () => drawCrm());
      $("crmBulkTest").onclick = async () => {
        const ids = [...crmSel]; if (!await markTest({ customers: ids, bookings: custBookingIds(ids) }, true)) return;
        crmSel.clear(); drawCrm();
      };
    }
  }
}

/* ----- 손님 카드 ----- */
// 🔗 다른 손님과 합치기: 이 손님을 고른 손님에게 합쳐요 (예약 · 기록 · 쿠폰 · 이력 · 메모가 고른 손님으로 모이고 이 손님 카드는 사라져요)
function crmMergePick(cid, parent) {
  const me = CUSTOMERS.find(x => x.id === cid); if (!me) return;
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 32px))"><h2>🔗 다른 손님과 합치기</h2>
    <p class="hint"><b>${esc(crmName(me))}</b> 기록을 아래에서 고른 손님에게 합쳐요. 예약 · 기록 · 쿠폰 · 메모가 그 손님으로 모이고, 이 손님 카드는 사라져요. 이름이 같아도 다른 분일 수 있으니 번호표 · 연락처 · 구분 표시로 확인해 주세요.</p>
    <input id="mgQ" placeholder="🔎 이름 · 연락처 검색" style="width:100%;box-sizing:border-box;padding:9px 12px;border:1px solid var(--line);border-radius:10px"><div id="mgList" style="max-height:300px;overflow:auto;margin:10px 0"></div>
    <div class="btns"><button class="btn" data-no>닫기</button></div></div>`;
  document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove();
  const draw = () => {
    const q = d.querySelector("#mgQ").value.trim().toLowerCase();
    const list = CUSTOMERS.filter(c => c.id !== cid && !c.hidden_at && !!c.is_test === !!me.is_test && (!q || (String(c.name || "") + " " + String(c.contact || "")).toLowerCase().includes(q))).slice(0, 40);
    d.querySelector("#mgList").innerHTML = list.map(c => `<button class="btn" style="display:flex;width:100%;justify-content:space-between;margin-bottom:6px;text-align:left" data-into="${c.id}"><b>${esc(crmName(c))}</b>${custTag(c.id)}<small class="hint">${esc(maskContact(c.contact) || "연락처 없음")}</small></button>`).join("") || `<p class="hint">고를 수 있는 손님이 없어요 (테스트 손님과 실제 손님은 합칠 수 없어요)</p>`;
    d.querySelectorAll("[data-into]").forEach(b => b.onclick = async () => {
      const into = CUSTOMERS.find(x => x.id === b.dataset.into); if (!into) return;
      if (!confirm(`'${crmName(me)}'${custTagText(me) ? " (" + custTagText(me) + ")" : ""} 기록을 '${crmName(into)}'${custTagText(into) ? " (" + custTagText(into) + ")" : ""} 손님에게 합칠까요?\n이름이 같아도 다른 분일 수 있어요. 맞는지 확인해 주세요.\n이 손님 카드는 사라져요. (합치기 직전 기록은 백업에 남아요)`)) return;
      b.disabled = true;
      const r = await sb.rpc("crm_merge_customers", { p_from: cid, p_into: into.id });
      if (r.error) { b.disabled = false; return /crm_merge_customers|does not exist|schema cache/i.test(r.error.message) ? toast("먼저 supabase/universe181.sql 을 실행해 주세요") : dbErr(r.error); }
      BOOKINGS.forEach(x => { if (x.customer_id === cid) x.customer_id = into.id; }); dupReset();
      await loadCrm(); d.remove(); if (parent) parent.remove(); toast("손님 기록을 합쳤어요"); crmRefresh();
    });
  };
  d.querySelector("#mgQ").oninput = draw; draw();
}
async function openCustomer(cid) {
  const c = CUSTOMERS.find(x => x.id === cid); if (!c) return;
  const s = custStats(cid);
  const logs = await sb.from("customer_logs").select("*").eq("customer_id", cid).order("at", { ascending: false }).limit(300);
  const cps = COUPONS.filter(k => k.customer_id === cid);
  const hr = await sb.rpc("customer_history_list", { p_customer: cid }), hist = (!hr.error && hr.data) || [];
  const actorKo = a => typeof who === "function" ? who(String(a || "").replace(/^관리자 /, "")) : a || "";
  const HIST = `<div class="box cu-hist"><h3>📜 손님 이력 <small class="hint">날짜 순서</small></h3>${hr.error ? `<p class="hint">이력을 보려면 <code>supabase/universe98.sql</code> 을 한 번 실행해 주세요.</p>`
    : hist.length ? `<p class="hist-flow">${hist.map(h => esc(histKo(h.action))).filter((x, i, a) => x !== a[i - 1]).join(" → ")}</p><ol class="hist">${hist.map(h => `<li><time>${dt(h.at)}</time><div><b>${esc(histKo(h.action))}</b> <small class="hint">${esc(actorKo(h.actor))}</small>${h.body ? `<br><small>${esc(h.body)}</small>` : ""}</div></li>`).join("")}</ol>` : `<p class="hint">이력이 없어요</p>`}</div>`;
  // 📒 시술 기록 (universe42 · 가게가 남긴 손님용 / 가게 전용 메모)
  const vnR = s.bs.length ? await sb.from("visit_notes").select("*").in("booking_id", s.bs.map(b => b.id)) : { data: [] };
  const VN = {}; (vnR.data || []).forEach(v => VN[v.booking_id] = v);
  const visits = s.bs.filter(b => DONE_ST.includes(b.status)).sort((a, b) => String(b.visit_date).localeCompare(String(a.visit_date)));
  const ST = { requested: "접수", confirmed: "확정", rejected: "불가", visited: "방문 완료", settled: "정산 완료", cancelled: "취소", noshow: "노쇼" };
  const tl = [
    ...s.bs.map(b => ({ at: b.created_at, html: `<span class="tl-ic">📅</span><div><b>${esc(b.shop_name || "")}</b> · ${esc(b.menu_name || "")} · ${b.people}명 <span class="st st-${b.status}">${ST[b.status] || b.status}</span>${typeof chgBadge === "function" ? chgBadge(b) : ""}<br><small class="hint">${b.visit_date || ""} ${b.visit_time || ""} · <a href="#" data-bk="${b.id}">${esc(b.code)}</a>${b.paid_amount ? ` · 결제 ${vnd(b.paid_amount)}` : ""}${b.coupon_code ? ` · 🎟 ${esc(b.coupon_code)}` : ""}</small></div>` })),
    ...(logs.data || []).map(l => ({ at: l.at, html: `<span class="tl-ic">${{ note: "📝", message: "💬", coupon: "🎟", consent: "✅", edit: "✏️", crm: "📌" }[l.kind] || "•"}</span><div>${l.status ? `<span class="cst s-${l.status}">${CRM_ST[l.status] || ""}</span> ` : ""}${esc(l.body || "").replace(/\n/g, "<br>")}${l.thread_id ? ` <a href="#" data-gochat="${esc(l.thread_id)}">💬 대화 열기</a>` : ""}${l.booking_id && BOOKINGS.some(b => b.id === l.booking_id) ? ` <a href="#" data-bk="${esc(l.booking_id)}">📅 예약 열기</a>` : ""}<br><small class="hint">${dt(l.at)} · ${esc(typeof who === "function" ? who(String(l.actor || "").replace(/^관리자 /, "")) : l.actor || "")}</small></div>` }))
  ].sort((a, b) => String(b.at).localeCompare(String(a.at)));
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal crm-modal" style="width:min(1040px,calc(100% - 32px))">
    <div class="crm-head"><div>${c.hidden_at ? `<div class="notice warn">🙈 숨긴 손님이에요 (${dt(c.hidden_at)} 에 숨김)</div>` : ""}<h2 style="margin:0">👤 <input id="cuName" class="cu-name" value="${esc(c.name || "")}" placeholder="이름"></h2>
      <div class="hint">${esc(c.contact || "")} · ${LANG_KO[c.lang] || c.lang || ""} · 처음 ${dt(c.first_at)} · 최근 ${dt(c.last_at)}</div>${(w0 => wishLine(w0) + wishItemsHtml(w0))((logs.data || []).find(l => l.kind === "crm" && wishHas(l)))}</div>
      <div class="btn-row" style="margin:0"><button class="btn main" id="cuMsg">💬 메시지</button><button class="btn" id="cuCoupon">🎟 쿠폰 발급</button>${c.hidden_at || IS_FIELD() ? "" : `<button class="btn" id="cuAgain">↻ 이 손님으로 새 예약</button>`}${!CRM_V96 ? "" : c.hidden_at ? `<button class="btn" id="cuRestore">👁 다시 보이기</button>` : `<button class="btn" id="cuHide">🙈 숨기기</button>`}</div></div>
    <div class="crm-body">
    <div class="kpis crm-kpis">
      <div class="kpi"><small>예약</small><b>${s.all}건</b></div><div class="kpi"><small>방문</small><b>${s.done}회</b></div>
      <div class="kpi"><small>결제 합계</small><b>${s.paid ? vnd(s.paid) : "-"}</b>${s.estN ? ' <span class="est-tag" title="업체 확인 전 추정 금액이 들어 있어요">추정 포함</span>' : ""}</div><div class="kpi"><small>취소·노쇼</small><b>${s.cancel}건</b></div>
      <div class="kpi"><small>자주 간 업체</small><b style="font-size:15px">${s.fav ? esc(shopById(s.fav) ? shopById(s.fav).name.ko : s.fav) : "-"}</b></div></div>
    ${IS_FIELD() ? "" : `<div class="box cu-lab" style="margin:6px 0"><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><b>🏷 구분 표시</b>${custTag(c.id) ? `<span>${custTag(c.id)}</span>` : ""}<small class="hint">같은 이름의 손님을 구분하는 관리자 메모예요 · 손님 · 업체 알림 · 예약확인증 · 채팅에는 나가지 않아요</small></div>
      <div class="cu-row" style="margin-top:6px"><input id="cuLabel" maxlength="30" value="${esc(c.label || "")}" placeholder="예: 다낭 · 3명 · 12/29" style="padding:8px 10px;border:1px solid var(--line);border-radius:10px"><button class="btn sm" id="cuLabelSave" type="button">저장</button></div></div>`}
    <div class="box cu-ct" style="margin:6px 0"><div style="display:flex;flex-wrap:wrap;gap:6px;align-items:center"><b>📞 연락처</b> ${c.contact ? `<span class="hint">${ctHtml(c.contact)}</span>` : `<span class="badge wait">연락처 없음</span>`}
      ${IS_FIELD() ? "" : `<input id="cuCt" placeholder="${c.contact ? "연락처 바꾸기" : "전화 · 카톡 ID · 이메일"}" maxlength="200" style="flex:1 1 150px;min-width:0;box-sizing:border-box;padding:7px 10px;border:1px solid var(--line);border-radius:9px"><button class="btn sm" id="cuCtSave" type="button">연락처 저장</button><button class="btn sm" id="cuMerge" type="button">🔗 다른 손님과 합치기</button>`}</div>
      <small class="hint">연락처가 없으면 손님이 '내 예약 내역'(예약번호 + 연락처)을 조회할 수 없고, 같은 손님인지 자동으로 알 수 없어요. 나중에 적으면 같은 연락처의 손님 기록과 합쳐 드려요.</small></div>
    ${c.email ? `<p class="hint" id="cuEmail" style="margin:6px 0">📧 <b>${esc(c.email)}</b> <small>· ${c.email_src === "chat" ? "사이트 채팅에서 받은 주소" : "직접 입력"}${c.email_at ? " · " + dt(c.email_at) : ""} · ${c.marketing_ok ? "안내 받기 동의함 ✓" : "답변 안내용이에요 (안내 받기 동의는 아님)"}</small></p>` : ""}
    <div class="crm-cols">
      <div>
        <div class="box"><h3>🏷️ 태그 <small class="hint">누르면 붙고, 다시 누르면 빠져요</small></h3><div class="crm-tagpick">${[...new Set([...CRM_TAGS, ...(c.tags || [])])].map(t => `<button type="button" class="chip ${(c.tags || []).includes(t) ? "on" : ""}" aria-pressed="${(c.tags || []).includes(t)}" data-tag="${esc(t)}">${esc(t)}</button>`).join("")}</div>
          <input id="cuNewTag" placeholder="+ 새 태그 입력 후 Enter" class="at-in" style="width:100%"></div>
        ${CRM_V96 ? `<div class="box"><label class="sl-ck"><input type="checkbox" id="cuTest" ${c.is_test ? "checked" : ""}><span><b>🧪 테스트 손님</b><small>'저장'을 누르면 반영돼요. 🧪 테스트 목록에서 모아 숨길 수 있어요</small></span></label></div>` : ""}
        <div class="box"><h3>📝 메모 <small class="hint">손님 취향·주의할 점 (팀만 봐요)</small></h3><textarea id="cuMemo" rows="4" style="width:100%;box-sizing:border-box">${esc(c.memo || "")}</textarea></div>
        <div class="box"><h3>📒 시술 기록 <small class="hint">손님은 모든 가게 기록을 보고, 각 가게는 자기 가게 기록만 봐요</small></h3>
          ${visits.length ? visits.map(b => { const v = VN[b.id]; return `<div class="vn-row"><span class="hint">${esc(b.visit_date || "")}</span><div><b>${esc(shopById(b.shop_id) ? shopById(b.shop_id).name.ko : b.shop_name || "")}</b> · ${esc(b.menu_name || "")}
            ${v && v.pub ? `<p>🧾 ${esc(v.pub)}${v.pub_tr && v.pub_tr.ko && v.lang !== "ko" ? `<br><small class="hint">🌐 ${esc(v.pub_tr.ko)}</small>` : ""}</p>` : ""}${v && v.priv ? `<p class="vn-priv">🔒 ${esc(v.priv)}</p>` : ""}${!v ? `<p class="hint">가게 기록 없음</p>` : ""}</div></div>`; }).join("") : `<p class="hint">아직 방문 완료된 예약이 없어요</p>`}</div>
        <div class="box"><h3>📣 쿠폰·이벤트 안내</h3>
          <label class="sl-ck"><input type="checkbox" id="cuOk" ${c.marketing_ok ? "checked" : ""}><span><b>안내 받기에 동의함</b><small>${c.marketing_ok ? `${dt(c.marketing_at)} · ${esc(c.marketing_src || "")}` : "동의한 손님에게만 쿠폰·이벤트 메시지를 보낼 수 있어요"}</small></span></label></div>
        <div class="box"><h3>🎟 쿠폰 <small class="hint">${cps.length}장</small></h3>${cps.length ? cps.map(k => couponRow(k)).join("") : `<p class="hint">아직 없어요</p>`}</div>
      </div>
      <div>${HIST}<div class="box"><h3>🕓 이용·연락 기록</h3>
        <div class="cu-row" style="margin-bottom:10px"><input id="cuNote" placeholder="기록 남기기 (예: 카톡으로 재방문 문의함)" style="padding:8px 10px;border:1px solid var(--line);border-radius:9px"><button class="btn sm" id="cuNoteAdd">기록</button></div>
        <div class="crm-tl">${tl.map(x => `<div class="tl-row">${x.html}</div>`).join("") || `<p class="hint">기록이 없어요</p>`}</div></div></div>
    </div>
    </div>
    <div class="btns crm-foot"><span class="hint cf-h" style="margin-right:auto"><span class="cf-l">태그는 누르면 바로 저장돼요 · 메모 · 이름 · 안내 동의는 '저장'을 눌러야 반영돼요</span><span class="cf-s">태그만 바로 저장 · 나머지는 [저장]</span></span><button class="btn" data-no>닫기</button><button class="btn main" id="cuSave">저장</button></div></div>`;
  document.body.appendChild(d);
  let tags = [...(c.tags || [])];
  // 태그는 누르면 바로 붙고(초록 ✓) 다시 누르면 빠져요 — '저장' 안 눌러도 바로 저장
  const drawTags = () => d.querySelectorAll("[data-tag]").forEach(b => { const on = tags.includes(b.dataset.tag); b.classList.toggle("on", on); b.setAttribute("aria-pressed", on); });
  const saveTags = async (t, added) => {
    const r = await sb.from("customers").update({ tags, updated_at: new Date().toISOString() }).eq("id", cid);
    if (r.error) { tags = [...(c.tags || [])]; drawTags(); return dbErr(r.error); }
    c.tags = [...tags]; toast(added ? `'${t}' 태그를 붙였어요` : `'${t}' 태그를 뺐어요`);
  };
  const toggleTag = t => { const added = !tags.includes(t); tags = added ? [...tags, t] : tags.filter(x => x !== t); drawTags(); saveTags(t, added); };
  d.querySelectorAll("[data-tag]").forEach(b => b.onclick = () => toggleTag(b.dataset.tag));
  d.querySelector("#cuNewTag").onkeydown = e => { if (e.key !== "Enter" || e.isComposing) return; e.preventDefault(); const t = e.target.value.trim().slice(0, 20); if (!t) return;
    e.target.value = ""; const box = d.querySelector(".crm-tagpick"); if (!box.querySelector(`[data-tag="${CSS.escape(t)}"]`)) { const b = document.createElement("button"); b.type = "button"; b.className = "chip"; b.dataset.tag = t; b.textContent = t; b.onclick = () => toggleTag(t); box.appendChild(b); }
    if (!tags.includes(t)) toggleTag(t); };
  d.querySelectorAll("[data-bk]").forEach(a => a.onclick = e => { e.preventDefault(); d.remove(); showTab("bk"); openBooking(a.dataset.bk); });
  d.querySelectorAll("[data-gochat]").forEach(a => a.onclick = e => { e.preventDefault(); d.remove(); goChat(a.dataset.gochat); });
  const after = () => { d.remove(); crmRefresh(); };
  if (d.querySelector("#cuHide")) d.querySelector("#cuHide").onclick = () => crmHide([cid], after);
  if (d.querySelector("#cuRestore")) d.querySelector("#cuRestore").onclick = () => crmRestore([cid], after);
  d.querySelectorAll("[data-cp-use]").forEach(b => b.onclick = () => useCoupon(b.dataset.cpUse, () => { d.remove(); openCustomer(cid); }));
  d.querySelectorAll("[data-cp-void]").forEach(b => b.onclick = () => voidCoupon(b.dataset.cpVoid, () => { d.remove(); openCustomer(cid); }));
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("#cuMsg").onclick = () => composeMsg([cid]);
  if (d.querySelector("#cuAgain")) d.querySelector("#cuAgain").onclick = () => { d.remove(); newBookingAgain(cid); };   // 연락처가 없어도 손님 번호(customer_id)로 같은 손님에 묶여요
  const ctNeedSql = e => /crm_set_contact|crm_merge_customers|does not exist|schema cache/i.test(String(e && e.message)) ? toast("먼저 supabase/universe181.sql 을 실행해 주세요") : dbErr(e);
  const moveBk = (from, into) => { BOOKINGS.forEach(b => { if (b.customer_id === from) b.customer_id = into; }); };
  if (d.querySelector("#cuLabelSave")) d.querySelector("#cuLabelSave").onclick = async e => {
    const btn = e.currentTarget, v = d.querySelector("#cuLabel").value.trim().slice(0, 30); btn.disabled = true;
    const r = await sb.rpc("crm_set_label", { p_cid: cid, p_label: v });
    btn.disabled = false;
    if (r.error) return /crm_set_label|does not exist|schema cache/i.test(String(r.error.message)) ? toast("먼저 supabase/universe182.sql 을 실행해 주세요") : dbErr(r.error);
    c.label = v || null; dupReset(); toast(v ? "구분 표시를 저장했어요" : "구분 표시를 지웠어요"); if (typeof crmRefresh === "function") crmRefresh();
  };
  if (d.querySelector("#cuCtSave")) d.querySelector("#cuCtSave").onclick = async e => {
    const btn = e.currentTarget, v = d.querySelector("#cuCt").value.trim(); if (!v) return toast("연락처를 적어 주세요");
    btn.disabled = true;
    let r = await sb.rpc("crm_set_contact", { p_cid: cid, p_contact: v, p_merge: false });
    if (r.error) { btn.disabled = false; return ctNeedSql(r.error); }
    if (r.data && r.data.conflict) {
      if (!confirm(`같은 연락처의 손님(${r.data.other_name || "이름 없음"})이 이미 있어요.\n이 손님 기록을 그 손님과 합칠까요?\n(예약 · 기록 · 쿠폰이 한 손님으로 모여요)`)) { btn.disabled = false; return; }
      r = await sb.rpc("crm_set_contact", { p_cid: cid, p_contact: v, p_merge: true });
      if (r.error) { btn.disabled = false; return ctNeedSql(r.error); }
      if (r.data && r.data.merged) moveBk(cid, r.data.id);
    }
    await loadCrm(); d.remove(); toast("연락처를 저장했어요"); crmRefresh();
  };
  if (d.querySelector("#cuMerge")) d.querySelector("#cuMerge").onclick = () => crmMergePick(cid, d);
  d.querySelector("#cuCoupon").onclick = () => issueCoupon([cid], () => { d.remove(); openCustomer(cid); });
  d.querySelector("#cuNoteAdd").onclick = async () => {
    const v = d.querySelector("#cuNote").value.trim(); if (!v) return;
    const r = await sb.from("customer_logs").insert({ customer_id: cid, kind: "note", body: v }); if (r.error) return dbErr(r.error);
    d.remove(); openCustomer(cid);
  };
  d.querySelector("#cuOk").onchange = e => {
    if (!e.target.checked) return;
    const src = prompt("손님이 어디서 동의했나요? (예: 카톡 상담에서 '쿠폰 안내 받을게요'라고 함)");
    if (!src || !src.trim()) { e.target.checked = false; toast("동의 받은 곳을 적어야 켤 수 있어요"); return; }
    e.target.dataset.src = src.trim();
  };
  d.querySelector("#cuSave").onclick = async () => {
    dupReset(); const ok = d.querySelector("#cuOk"), upd = { name: d.querySelector("#cuName").value.trim() || null, tags, memo: d.querySelector("#cuMemo").value.trim() || null, updated_at: new Date().toISOString() };
    const logsAdd = [];
    const testTo = d.querySelector("#cuTest") ? d.querySelector("#cuTest").checked : !!c.is_test;
    if (ok.checked !== !!c.marketing_ok) {
      upd.marketing_ok = ok.checked;
      if (ok.checked) { upd.marketing_at = new Date().toISOString(); upd.marketing_src = ok.dataset.src || "관리자 입력"; logsAdd.push({ customer_id: cid, kind: "consent", body: `안내 받기 동의 기록: ${upd.marketing_src}` }); }
      else logsAdd.push({ customer_id: cid, kind: "consent", body: "안내 받기 동의 철회 (더 이상 쿠폰·이벤트를 보내지 않아요)" });
    }
    const r = await sb.from("customers").update(upd).eq("id", cid); if (r.error) return dbErr(r.error);
    if (logsAdd.length) await sb.from("customer_logs").insert(logsAdd);
    Object.assign(c, upd); d.remove(); toast("저장했어요");
    if (testTo !== !!c.is_test) await markTest({ customers: [cid], bookings: custBookingIds([cid]) }, testTo); crmRefresh();
  };
}

/* ----- 🙈 숨긴 손님 (universe96) · 삭제 기능은 화면에 두지 않아요 ----- */
// 지워지는 사람 수와 이름을 보여 주는 확인 창
function crmConfirm(title, ids, note, yes, danger) {
  return new Promise(done => {
    const list = ids.map(id => CUSTOMERS.find(c => c.id === id)).filter(Boolean);
    const d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = `<div class="modal crm-confirm" style="width:min(460px,calc(100% - 32px))" role="alertdialog"><h2>${title} · ${list.length}명</h2>
      <ul class="crm-names">${list.map(c => `<li><b>${esc(crmName(c))}</b>${custTag(c.id)} <small class="hint">${esc(maskContact(c.contact) || "연락처 없음")}</small></li>`).join("")}</ul>
      <p class="hint">${note}</p>
      <div class="btns"><button class="btn" data-no>취소</button><button class="btn ${danger ? "danger" : "main"}" data-yes>${yes}</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector("[data-no]").onclick = () => { d.remove(); done(false); };
    d.querySelector("[data-yes]").onclick = () => { d.remove(); done(true); };
  });
}
async function crmSetHidden(ids, at) {
  const r = await sb.from("customers").update({ hidden_at: at, updated_at: new Date().toISOString() }).in("id", ids);
  if (r.error) { dbErr(r.error, at ? "숨기기" : "다시 보이기"); return false; }
  CUSTOMERS.forEach(c => { if (ids.includes(c.id)) c.hidden_at = at; });
  ids.forEach(id => { crmSel.delete(id); trashSel.delete(id); });
  return true;
}
async function crmHide(ids, after) {
  if (!await crmConfirm("손님을 숨겨요", ids, "목록에서만 숨겨요. 기록은 그대로이고 '숨긴 손님' 탭에서 다시 보이게 할 수 있어요. 새 예약이 들어오면 자동으로 다시 나와요.", "숨기기")) return;
  if (await crmSetHidden(ids, new Date().toISOString())) { toast(`${ids.length}명을 숨겼어요`); after && after(); }
}
async function crmRestore(ids, after) { if (await crmSetHidden(ids, null)) { toast(`${ids.length}명을 다시 보이게 했어요`); after && after(); } }
function drawTrash(el) {
  const list = CUSTOMERS.filter(c => c.hidden_at).sort((a, b) => String(b.hidden_at).localeCompare(String(a.hidden_at)));
  trashSel.forEach(id => { if (!list.some(c => c.id === id)) trashSel.delete(id); });
  el.innerHTML = `
    <p class="hint" style="margin:14px 0">숨긴 손님이에요. <b>👁 다시 보이기</b>를 누르면 전체 손님 목록으로 돌아가요.</p>
    <div class="crm-bulk" ${trashSel.size ? "" : "hidden"}><b>${trashSel.size}명 선택</b><button class="btn sm main" id="trRestore">👁 다시 보이기</button></div>
    <div class="tscroll"><table class="t crm-tbl crm-trash"><thead><tr><th class="ck"><input type="checkbox" id="trAll" ${list.length && trashSel.size === list.length ? "checked" : ""}></th><th>손님</th><th>연락처</th><th>숨긴 때</th><th></th></tr></thead>
    <tbody>${list.map(c => `<tr data-cid="${c.id}"><td class="ck"><input type="checkbox" data-tsel="${c.id}" ${trashSel.has(c.id) ? "checked" : ""}></td>
      <td><b>${esc(crmName(c))}</b>${custTag(c.id)}${crmTestBadge(c)}</td><td class="hint">${ctHtml(c.contact) || "-"}</td><td class="hint nw">${dt(c.hidden_at)}</td>
      <td class="nw"><button class="btn sm" data-tr="${c.id}">👁 다시 보이기</button></td></tr>`).join("") || `<tr><td colspan="5" class="hint" style="padding:24px;text-align:center">숨긴 손님이 없어요</td></tr>`}</tbody></table></div>`;
  el.insertAdjacentHTML("afterbegin", crmViewBar()); crmViewBind(el);
  el.querySelectorAll("tr[data-cid]").forEach(tr => tr.onclick = e => { if (e.target.closest("input,button")) return; openCustomer(tr.dataset.cid); });
  el.querySelectorAll("[data-tsel]").forEach(x => x.onchange = () => { x.checked ? trashSel.add(x.dataset.tsel) : trashSel.delete(x.dataset.tsel); drawCrm(); });
  el.querySelectorAll("[data-tr]").forEach(b => b.onclick = () => crmRestore([b.dataset.tr], drawCrm));
  $("trAll").onchange = e => { list.forEach(c => e.target.checked ? trashSel.add(c.id) : trashSel.delete(c.id)); drawCrm(); };
  if (trashSel.size) { $("trRestore").onclick = () => crmRestore([...trashSel], drawCrm); }
}

// 이력 표에 적힌 말을 화면 말로
const histKo = a => ({ "문의중": "예약관련고객 등록(문의중)", "예약함": "예약관련고객 등록(예약함)", "예약 변경": "확정 후 변경", "예약관리 등록(문의중)": "예약관련고객 등록(문의중)", "예약관리 등록(예약함)": "예약관련고객 등록(예약함)" })[a] || a;

/* ----- 📅 희망 날짜 · 인원 · 메뉴 (universe109) · 채팅 상담 기록 · 카톡/전화 문의 · 반영 기록이 같은 칸 이름을 써요 ----- */
const wishHas = w => !!(w && (w.wish_date || w.wish_people || w.wish_menu || w.wish_time || wishItems(w).length));
// 👥 사람마다 다르게 (universe147): wish_items = [{menu, time}] · 사람 한 명이 한 줄 · 비어 있으면 예전처럼 메뉴 한 줄(wish_menu)
const wishItems = w => Array.isArray(w && w.wish_items) ? w.wish_items.filter(x => x && (x.menu || x.time)) : [];
const wishItemsTxt = w => wishItems(w).map((x, i) => `${i + 1}) ${[x.menu || "메뉴 미정", x.time || ""].filter(Boolean).join(" ")}`).join(" · ");
// 요약: 첫 메뉴 + 다른 메뉴인 사람 수 → '아로마 90분 외 3명' · 모두 같으면 메뉴 하나
const wishSummary = rows => { const ms = rows.map(x => x.menu || ""), first = ms.find(Boolean) || ""; if (!first) return null; const diff = ms.filter(m => m !== first).length; return diff ? `${first} 외 ${diff}명` : first; };
const wishDay = v => { const d = new Date(v + "T00:00:00Z"); return `${v.slice(5, 7)}/${v.slice(8, 10)}(${"일월화수목금토"[d.getUTCDay()]})`; };
const wishTxt = w => !wishHas(w) ? "" : [(w.wish_date ? wishDay(w.wish_date) : "날짜 미정") + (w.wish_time ? " " + w.wish_time : ""), w.wish_people ? w.wish_people + "명" : "", w.wish_menu || ""].filter(Boolean).join(" · ");
const wishLine = w => wishHas(w) ? `<span class="wish"${wishItems(w).length ? ` title="${esc("👥 사람별 · " + wishItemsTxt(w))}"` : ""}>📅 희망 ${esc(wishTxt(w))}${wishItems(w).length > 1 ? " 👥" : ""}</span>` : "";
// 사람별 목록(고객 카드 · 예약 확정 창 안내용)
const wishItemsHtml = w => wishItems(w).length > 1 ? `<div class="wish-ppl"><b>👥 사람별 희망</b>${wishItems(w).map((x, i) => `<div>${i + 1}. ${esc(x.menu || "메뉴 미정")}${x.time ? " · " + esc(x.time) : ""}</div>`).join("")}</div>` : "";
// 예약에 붙은 희망 날짜: 그 예약에 연결된 반영 기록 → 없으면 같은 손님의 연결 안 된 기록(확정 전이거나 희망 날짜가 방문일과 같을 때)
// 예약 오픈일 칩: 희망 날짜 - 업체의 예약 가능 기간(일, 없으면 7) · 방문일이 지났으면 안 보여요
// 오픈 = 희망 날짜 - 기간, 베트남 시간 오전 9시 (슬랙 알림과 같은 기준). waiting = 아직 오픈 전
function wishOpen(w, shopId) {
  if (!w || !w.wish_date) return null;
  const today = vnToday(); if (w.wish_date < today) return null;
  const s = shopId ? shopById(shopId) : null, n = (s && +s.booking_window_days) || 7;
  const open = new Date(Date.parse(w.wish_date + "T00:00:00Z") - n * 864e5).toISOString().slice(0, 10);
  return { open, md: open.slice(5).replace("-", "/"), left: Math.round((Date.parse(open) - Date.parse(today)) / 864e5), waiting: Date.now() < Date.parse(open + "T09:00:00+07:00") };
}
function wishOpenChip(w, shopId) {
  if (!w || !w.wish_notify) return "";   // '📅 오픈 알림 받기'를 켠 건만 D-n · 오늘 오픈 · 오픈 지남 칩
  const o = wishOpen(w, shopId); if (!o) return "";
  const { left, md } = o;
  if (o.waiting) return `<span class="chip">📅 D-${left} · ${md}${left ? "" : " 9시"} 오픈</span>`;
  return left === 0 ? `<span class="chip today">오늘 오픈 · 업체에 예약</span>` : `<span class="chip late">오픈 지남 · 확인 필요</span>`;
}
// 같은 손님의 그 날짜 예약이 이미 확정 · 취소 · 방문 쪽이면 칩을 숨겨요
const wishBooked = (cust, date) => !!cust && BOOKINGS.some(b => b.customer_id === cust && b.visit_date === date && ["confirmed", "cancelled", "noshow", "visited", "settled"].includes(b.status));
function wishForBooking(logs, b) {
  const has = logs.filter(wishHas);
  return has.find(l => l.booking_id === b.id) || has.find(l => !l.booking_id && b.customer_id && l.customer_id === b.customer_id
    && (["requested", "shop_ok", "reschedule"].includes(b.status) || l.wish_date === b.visit_date)) || null;
}
const wishPPRow = (i, x) => `<div class="wish-pr"><b>${i + 1}</b><input data-pp="menu" maxlength="80" value="${esc((x && x.menu) || "")}" placeholder="메뉴 (예: 아로마 90분)" aria-label="${i + 1}번째 손님 메뉴"><input type="time" data-pp="time" value="${esc((x && x.time) || "")}" aria-label="${i + 1}번째 손님 시간"></div>`;
const wishFields = w => { const its = wishItems(w), on = its.length > 0;
  return `<div class="wish-wrap"><div class="wish-f"><label class="f"><span>희망 날짜</span><input type="date" data-wish="date" value="${esc((w && w.wish_date) || "")}"></label>
  <label class="f"><span>희망 시간</span><input type="time" data-wish="time" value="${esc((w && w.wish_time) || "")}"></label>
  <label class="f"><span>인원</span><input type="number" min="1" max="30" inputmode="numeric" data-wish="people" value="${esc(String((w && w.wish_people) || ""))}" oninput="wishPP(this)"></label>
  <label class="f" data-wish-menu ${on ? "hidden" : ""}><span>희망 메뉴</span><input data-wish="menu" maxlength="200" value="${esc((w && w.wish_menu) || "")}" placeholder="예: 아로마 90분"></label></div>
  <label class="sl-ck wish-nt"><input type="checkbox" data-wish="pp" ${on ? "checked" : ""} onchange="wishPP(this)"><span><b>👥 사람마다 다르게</b><small>인원수만큼 줄이 생겨요 · 손님마다 메뉴 · 시간이 다를 때만 켜요</small></span></label>
  <div class="wish-pps" data-wish="pprows" ${on ? "" : "hidden"}>${its.map((x, i) => wishPPRow(i, x)).join("")}</div>
  <label class="sl-ck wish-nt"><input type="checkbox" data-wish="notify" ${w && w.wish_notify ? "checked" : ""}><span><b>📅 오픈 알림 받기</b><small>켠 건만 예약 오픈일 오전 9시에 슬랙으로 알려요</small></span></label>
  <p class="hint">날짜가 '1월 중순'처럼 대략이면 날짜 칸은 비우고 메모에 적어 주세요.</p></div>`; };
// 👥 줄 늘리기 · 줄이기: 인원 칸 · 체크를 바꿀 때 불러요 (줄 수 = 인원수 · 적어 둔 값은 남겨요)
function wishPP(el) {
  const w = el.closest(".wish-wrap"); if (!w) return;
  const cb = w.querySelector('[data-wish="pp"]'), box = w.querySelector('[data-wish="pprows"]'), pe = w.querySelector('[data-wish="people"]'), mi = w.querySelector('[data-wish="menu"]'), ml = w.querySelector("[data-wish-menu]");
  if (!cb.checked) { box.hidden = true; ml.hidden = false; return; }
  const had = box.querySelectorAll(".wish-pr").length;
  let n = Math.floor(+pe.value) || had || 2; n = Math.max(1, Math.min(30, n));
  if (el === cb || !pe.value) pe.value = n;
  while (box.querySelectorAll(".wish-pr").length < n) { const i = box.querySelectorAll(".wish-pr").length; box.insertAdjacentHTML("beforeend", wishPPRow(i, i === 0 && !had && mi ? { menu: mi.value.trim() } : null)); }
  while (box.querySelectorAll(".wish-pr").length > n) box.lastElementChild.remove();
  box.hidden = false; ml.hidden = true;
}
// 창에서 읽기 · 인원이 1~30 밖이면 null 대신 false
function wishRead(d) {
  const v = k => d.querySelector(`[data-wish="${k}"]`).value.trim(), p = v("people");
  if (p && !(/^\d+$/.test(p) && +p >= 1 && +p <= 30)) return false;
  const out = { wish_date: v("date") || null, wish_time: v("time") || null, wish_people: p ? +p : null, wish_menu: v("menu") || null, wish_items: null, wish_notify: d.querySelector('[data-wish="notify"]').checked };
  const pp = d.querySelector('[data-wish="pp"]');
  if (pp && pp.checked) {   // 👥 사람마다 다르게: 줄마다 메뉴 · 시간 (다 비어 있으면 예전처럼 한 줄)
    const rows = [...d.querySelectorAll('[data-wish="pprows"] .wish-pr')].map(r => ({ menu: r.querySelector('[data-pp="menu"]').value.trim(), time: r.querySelector('[data-pp="time"]').value || "" }));
    if (rows.some(x => x.menu || x.time)) {
      out.wish_items = rows.map(x => x.time ? { menu: x.menu, time: x.time } : { menu: x.menu });
      out.wish_people = rows.length; out.wish_menu = wishSummary(rows) || out.wish_menu;
    }
  }
  return out;
}
const NEED137 = "희망 시간은 저장되지 않았어요 · supabase/universe137.sql 을 실행해 주세요";
const NEED147 = "사람별 메뉴는 저장되지 않았어요 · supabase/universe147.sql 을 실행해 주세요";
const NEED109 = "희망 날짜는 저장되지 않았어요 · supabase/universe109.sql 을 실행해 주세요";
// universe109 전에도 나머지는 저장돼요: 칸이 없다는 오류면 희망 칸을 빼고 한 번 더
async function wishSave(row, send) {
  let r = await send(row), noNotify = false, noTime = false, noItems = false;
  if (r.error && /wish_items/.test(r.error.message || "")) {   // universe147 전: 사람별 칸만 빼고 저장
    noItems = !!row.wish_items; row = { ...row }; delete row.wish_items; r = await send(row);
  }
  if (r.error && /wish_time/.test(r.error.message || "")) {   // universe137 전: 시간 칸만 빼고 저장
    noTime = !!row.wish_time; row = { ...row }; delete row.wish_time; r = await send(row);
  }
  if (r.error && /wish_notify/.test(r.error.message || "")) {   // universe112 전: 체크 칸만 빼고 저장
    noNotify = !!row.wish_notify; row = { ...row }; delete row.wish_notify; r = await send(row);
  }
  if (r.error && /wish_/.test(r.error.message || "")) {
    const rest = { ...row }; delete rest.wish_date; delete rest.wish_time; delete rest.wish_people; delete rest.wish_menu; delete rest.wish_items; delete rest.wish_notify;
    r = await send(rest);
    if (!r.error && wishHas(row)) r.wishSkipped = true;
  }
  if (!r.error && noNotify) r.notifySkipped = true;
  if (!r.error && noTime) r.timeSkipped = true;
  if (!r.error && noItems) r.itemsSkipped = true;
  return r;
}

/* ----- 📌 예약관련고객으로 반영 (채팅 대화 · 문의 기록) ----- */
// '문의중' · '예약' 둘 다 📅 예약관리에 등록해요. 취소 · 방문 처리는 예약관리에서 해요
const CRM_ST = { inquiry: "문의중", booked: "예약", cancelled: "예약 취소", visited: "방문 완료" };
function crmReflect({ threadId = null, inquiryId = null, name = "", after = null }) {
  const th = threadId ? THREADS.find(x => x.id === threadId) : null;
  const b = th && BOOKINGS.find(x => x.id === th.booking_id);
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal crm-reflect" style="width:min(440px,calc(100% - 32px))"><h2>👤 예약관련고객으로 반영</h2>
    <p class="hint"><b>${esc((b && b.customer_name) || (th && th.name) || name || "손님")}</b>${th ? ` · 채팅 대화 · 문의 #${inqNo(th.id)}` : inquiryId ? ` · 문의 #${inqNo(inquiryId)}` : ""}</p>
    <div class="crm-stpick">${["inquiry", "booked"].map(k => `<button type="button" class="btn ${k === "booked" ? "main" : ""}" data-st="${k}">${CRM_ST[k]}</button>`).join("")}</div>
    ${(() => { const nm = (b && b.customer_name) || (th && th.name) || name || ""; const same = nm ? dupOthers(nm, false) : []; return same.length ? `<p class="notice warn" style="margin:6px 0">같은 이름의 손님이 ${same.length}명 있어요. 이 대화는 <b>이 대화의 손님 기록</b>으로만 반영하고 이름만 보고 묶지 않아요. 같은 분이면 반영 뒤 고객 상세의 [🔗 다른 손님과 합치기]를 써 주세요.</p>` : ""; })()}
    <p class="hint">예약을 하지 않아도 고객 기록으로 남아요. 예약 상태는 바뀌지 않아요.</p>
    <p class="crm-done" role="status" hidden></p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn" data-card hidden>👤 손님 카드 열기</button></div></div>`;
  document.body.appendChild(d);
  const done = d.querySelector(".crm-done"), card = d.querySelector("[data-card]"), picks = d.querySelectorAll("[data-st]");
  d.querySelector("[data-no]").onclick = () => d.remove();
  picks.forEach(x => x.onclick = async () => {
    picks.forEach(y => y.disabled = true);
    const st = x.dataset.st;
    // 같은 손님의 예약이 이미 있거나 연락처 없이 만든 최근 예약이 있으면 먼저 물어봐요 (중복 예약 방지)
    if ((st === "inquiry" || st === "booked") && typeof bkDupAsk === "function") {
      const q = await bkDupAsk(threadId, inquiryId);
      if (q.a === "no") { picks.forEach(y => y.disabled = false); return; }
      if (q.a === "link" && th) { picks.forEach(y => y.disabled = false); d.remove(); return bkLinkBox(th, q.code); }
    }
    const r = await sb.rpc("crm_reflect", { p_status: st, p_thread: threadId, p_booking: null, p_reason: null, ...(inquiryId ? { p_inquiry: inquiryId } : {}) });
    picks.forEach(y => y.disabled = false);
    if (r.error) return dbErr(r.error, /crm_reflect/.test(r.error.message || "") ? "반영 (supabase/universe96 · 97.sql 실행 필요)" : "반영");
    const o = r.data, nm = o.name || "이름 없는 손님";
    done.hidden = false;
    done.textContent = o.created ? `✅ ${nm} · 새 손님으로 만들고 '${CRM_ST[st]}' 기록을 남겼어요`
      : o.added ? `✅ ${nm} · 이미 있는 손님에 '${CRM_ST[st]}' 기록을 더했어요`
      : `ℹ️ ${nm} · 같은 '${CRM_ST[st]}' 기록이 이미 있어요 (새로 만들지 않았어요)`;
    if (o.restored) done.textContent += " · 숨긴 손님에서 다시 보이게 했어요";
    await loadCrm(); if (typeof INQ !== "undefined") INQ.rows = null;
    card.hidden = false; card.onclick = () => { d.remove(); openCustomer(o.customer_id); };
    crmRefresh();
    after && after();
  });
}

/* ----- 쿠폰 ----- */
const couponState = k => k.status === "used" ? "사용함" : k.status === "void" ? "취소됨" : (k.valid_until && k.valid_until < vnToday() ? "기간 지남" : "사용 가능");
function couponRow(k, withCust) {
  const st = couponState(k), c = withCust && k.customer_id ? CUSTOMERS.find(x => x.id === k.customer_id) : null;
  return `<div class="cp-row ${k.status !== "issued" || st === "기간 지남" ? "dim" : ""}"><code>${esc(k.code)}</code><div><b>${esc(k.title)}</b>${k.benefit ? ` · ${esc(k.benefit)}` : ""}
    <br><small class="hint">${withCust ? (c ? `👤 ${esc(c.name || c.contact)} · ` : "누구나 · ") : ""}${k.shop_id ? "🏪 " + esc(shopById(k.shop_id) ? shopById(k.shop_id).name.ko : k.shop_id) : "모든 업체"}${k.valid_until ? ` · ~${k.valid_until}` : ""} · <b>${st}</b>${k.used_booking ? ` (${esc(k.used_booking)})` : ""}</small></div>
    ${k.status === "issued" ? `<span class="cp-acts"><button class="btn sm" data-cp-use="${k.id}">사용 처리</button><button class="btn sm" data-cp-void="${k.id}">취소</button></span>` : ""}</div>`;
}
const newCode = () => "UD" + [...crypto.getRandomValues(new Uint8Array(6))].map(b => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"[b % 32]).join("");
function issueCoupon(cids, after) {
  const all = cids.map(id => CUSTOMERS.find(c => c.id === id)).filter(Boolean);
  const ok = all.filter(c => c.marketing_ok), skip = all.length - ok.length;
  const until = new Date(Date.now() + 60 * 864e5).toISOString().slice(0, 10);
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(620px,calc(100% - 32px))"><h2>🎟 쿠폰 발급</h2>
    <p class="hint">${all.length === 1 ? `👤 ${esc(all[0].name || all[0].contact)}` : `${ok.length}명에게 한 장씩`}${skip ? ` · <b style="color:#c0362c">안내 미동의 ${skip}명은 빠져요</b>` : ""}</p>
    ${all.length === 1 && !all[0].marketing_ok ? `<p class="warn">이 손님은 쿠폰·이벤트 안내에 동의하지 않았어요. 손님이 직접 요청했거나 사과·보상용일 때만 발급하세요.</p>` : ""}
    <div style="display:grid;gap:10px;margin-top:10px">
      <label class="f"><span>쿠폰 이름 <em>*</em></span><input id="cpTitle" value="재방문 감사 쿠폰"></label>
      <label class="f"><span>혜택 <em>*</em> <small class="hint">— 업체와 미리 합의한 혜택만 적어 주세요</small></span><input id="cpBenefit" placeholder="예: 10% 할인 / 발마사지 10분 추가 / 음료 서비스"></label>
      <div class="two"><label class="f"><span>사용 기한</span><input type="date" id="cpUntil" value="${until}"></label>
        <label class="f"><span>쓸 수 있는 업체</span><select id="cpShop" data-ss><option value="">모든 업체</option>${shops.filter(isPub).map(s => `<option value="${esc(s.id)}">${esc(s.name.ko)}</option>`).join("")}</select></label></div>
      <label class="f"><span>메모 (팀만 봐요)</span><input id="cpMemo" placeholder="예: 11월 재방문 이벤트"></label>
    </div>
    <div class="btns"><button class="btn" data-no>취소</button><button class="btn main" data-yes>${all.length === 1 ? "발급" : ok.length + "장 발급"}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const title = d.querySelector("#cpTitle").value.trim(), benefit = d.querySelector("#cpBenefit").value.trim();
    if (!title || !benefit) return toast("쿠폰 이름과 혜택을 적어 주세요");
    const targets = all.length === 1 ? all : ok; if (!targets.length) return toast("보낼 수 있는 손님이 없어요 (안내 동의 손님만)");
    const rows = targets.map(c => ({ code: newCode(), title, benefit, customer_id: c.id, valid_until: d.querySelector("#cpUntil").value || null, shop_id: d.querySelector("#cpShop").value || null, memo: d.querySelector("#cpMemo").value.trim() || null }));
    const r = await sb.from("coupons").insert(rows).select(); if (r.error) return dbErr(r.error, "쿠폰 발급");
    await sb.from("customer_logs").insert(r.data.map(k => ({ customer_id: k.customer_id, kind: "coupon", body: `쿠폰 발급: ${k.code} · ${k.title} (${k.benefit})${k.valid_until ? " · ~" + k.valid_until : ""}` })));
    COUPONS = [...r.data, ...COUPONS]; d.remove(); toast(`쿠폰 ${r.data.length}장을 발급했어요. 이제 손님에게 알려 주세요`);
    composeMsg(r.data.map(k => k.customer_id), "coupon", after);
  };
}
function useCoupon(id, after) {
  const k = COUPONS.find(x => x.id === id); if (!k) return;
  const code = prompt(`${k.code} 쿠폰을 사용 처리할게요.\n쓴 예약번호를 적어 주세요 (모르면 비워도 돼요)`, "");
  if (code === null) return;
  sb.from("coupons").update({ status: "used", used_booking: code.trim() || null }).eq("id", id).select().single().then(async r => {
    if (r.error) return dbErr(r.error); Object.assign(k, r.data);
    if (k.customer_id) await sb.from("customer_logs").insert({ customer_id: k.customer_id, kind: "coupon", body: `쿠폰 사용: ${k.code}${code.trim() ? " · " + code.trim() : ""}` });
    toast("사용 처리했어요"); after && after();
  });
}
function voidCoupon(id, after) {
  const k = COUPONS.find(x => x.id === id); if (!k) return;
  confirmBox(`${k.code} 쿠폰을 취소할까요?`, async () => {
    const r = await sb.from("coupons").update({ status: "void" }).eq("id", id).select().single(); if (r.error) return dbErr(r.error); Object.assign(k, r.data);
    if (k.customer_id) await sb.from("customer_logs").insert({ customer_id: k.customer_id, kind: "coupon", body: `쿠폰 취소: ${k.code}` });
    after && after();
  }, "손님이 이 코드를 더 이상 쓸 수 없어요.", "쿠폰 취소", true);
}
function openCouponList() {
  const d = document.createElement("div"); d.className = "overlay center";
  const draw = f => {
    const list = COUPONS.filter(k => !f || couponState(k) === f);
    d.innerHTML = `<div class="modal" style="width:min(820px,calc(100% - 32px))"><h2>🎟 쿠폰 목록</h2>
      <div class="crm-segs" style="margin:8px 0 12px">${["", "사용 가능", "사용함", "기간 지남", "취소됨"].map(s => `<button class="chip ${s === f ? "on" : ""}" data-f="${s}">${s || "전체"} <small>${COUPONS.filter(k => !s || couponState(k) === s).length}</small></button>`).join("")}</div>
      <div style="display:flex;gap:8px;margin-bottom:10px"><input id="cpFind" placeholder="쿠폰 코드로 찾기 (손님이 알려 준 코드)" style="flex:1;padding:8px 10px;border:1px solid var(--line);border-radius:9px;text-transform:uppercase"></div>
      <div id="cpList">${list.map(k => couponRow(k, true)).join("") || `<p class="hint">쿠폰이 없어요</p>`}</div>
      <div class="btns"><button class="btn" data-no>닫기</button></div></div>`;
    d.querySelectorAll("[data-f]").forEach(b => b.onclick = () => draw(b.dataset.f));
    d.querySelector("[data-no]").onclick = () => d.remove();
    d.querySelector("#cpFind").oninput = e => { const v = e.target.value.trim().toUpperCase(); d.querySelector("#cpList").innerHTML = list.filter(k => !v || k.code.includes(v)).map(k => couponRow(k, true)).join("") || `<p class="hint">없는 코드예요</p>`; wire(); };
    const wire = () => { d.querySelectorAll("[data-cp-use]").forEach(b => b.onclick = () => useCoupon(b.dataset.cpUse, () => draw(f))); d.querySelectorAll("[data-cp-void]").forEach(b => b.onclick = () => voidCoupon(b.dataset.cpVoid, () => draw(f))); };
    wire();
  };
  document.body.appendChild(d); draw("사용 가능");
}

/* ----- 메시지 (복사해서 카톡 채널·문자·Zalo로 보내고 기록) ----- */
const MSG_TPL = {
  thanks: { n: "🙏 방문 감사", mk: false, ko: "{이름}님, 엉클데이로 {업체}에 다녀와 주셔서 감사해요! 이용은 어떠셨나요? 불편했던 점이 있으면 편하게 말씀해 주세요 😊", en: "Hi {이름}, thank you for visiting {업체} with Uncle Day! How was it? Let us know anytime if anything could be better 😊", vi: "Chào {이름}, cảm ơn bạn đã ghé {업체} qua Uncle Day! Trải nghiệm thế nào ạ? Có gì chưa ổn cứ nhắn chúng tôi nhé 😊" },
  coupon: { n: "🎟 쿠폰 안내", mk: true, ko: "{이름}님, 엉클데이에서 쿠폰을 드려요 🎁\n\n🎟 {쿠폰이름} — {혜택}\n코드: {코드}\n사용 기한: {기한}\n\n예약하실 때 상담 창이나 예약 요청사항에 코드를 알려 주세요!\n(안내를 원하지 않으시면 '그만'이라고 답해 주세요)", en: "Hi {이름}, here's a coupon from Uncle Day 🎁\n\n🎟 {쿠폰이름} — {혜택}\nCode: {코드}\nValid until: {기한}\n\nJust tell us the code when you book!\n(Reply 'STOP' if you don't want these messages)", vi: "Chào {이름}, Uncle Day gửi bạn một phiếu ưu đãi 🎁\n\n🎟 {쿠폰이름} — {혜택}\nMã: {코드}\nHạn dùng: {기한}\n\nHãy báo mã khi đặt lịch nhé!\n(Trả lời 'DỪNG' nếu bạn không muốn nhận tin)" },
  back: { n: "💌 다시 오세요", mk: true, ko: "{이름}님, 오랜만이에요! 다음 베트남 여행 계획 있으시면 엉클데이가 한국어로 예약 도와드릴게요 😊 www.uncleday.com\n(안내를 원하지 않으시면 '그만'이라고 답해 주세요)", en: "Hi {이름}, it's been a while! Planning another trip to Vietnam? Uncle Day can help you book 😊 www.uncleday.com\n(Reply 'STOP' to opt out)", vi: "Chào {이름}, lâu rồi không gặp! Nếu bạn có kế hoạch đi chơi, Uncle Day luôn sẵn sàng hỗ trợ đặt lịch 😊 www.uncleday.com\n(Trả lời 'DỪNG' để không nhận tin)" },
  free: { n: "✏️ 직접 쓰기", mk: false, ko: "{이름}님, ", en: "Hi {이름}, ", vi: "Chào {이름}, " }
};
function fillMsg(tpl, c, k) {
  const s = custStats(c.id), fav = s.fav && shopById(s.fav) ? (c.lang === "ko" || !c.lang ? shopById(s.fav).name.ko : (shopById(s.fav).name.en || shopById(s.fav).name.ko)) : (c.lang === "en" ? "the shop" : c.lang === "vi" ? "cửa hàng" : "업체");
  return tpl.replace(/\{이름\}/g, c.name || "").replace(/\{업체\}/g, fav).replace(/\{쿠폰이름\}/g, k ? k.title : "").replace(/\{혜택\}/g, k ? k.benefit || "" : "")
    .replace(/\{코드\}/g, k ? k.code : "").replace(/\{기한\}/g, k && k.valid_until ? k.valid_until : "-");
}
function composeMsg(cids, tplKey = "thanks", after) {
  const all = cids.map(id => CUSTOMERS.find(c => c.id === id)).filter(Boolean);
  const d = document.createElement("div"); d.className = "overlay center";
  const draw = key => {
    const T = MSG_TPL[key], list = T.mk ? all.filter(c => c.marketing_ok) : all, out = all.length - list.length;
    const cp = c => COUPONS.filter(k => k.customer_id === c.id && k.status === "issued").sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)))[0];
    d.innerHTML = `<div class="modal" style="width:min(760px,calc(100% - 32px))"><h2>💬 메시지 만들기</h2>
      <div class="crm-segs" style="margin:8px 0">${Object.entries(MSG_TPL).map(([k, t]) => `<button class="chip ${k === key ? "on" : ""}" data-t="${k}">${t.n}</button>`).join("")}</div>
      <p class="hint">손님 언어(한국어·영어·베트남어)에 맞춰 문구가 바뀌어요. <b>📋 복사</b> → 카톡 채널 관리자센터 1:1 채팅·문자·Zalo에 붙여넣어 보내고 → <b>보냈어요</b>를 누르면 손님 기록에 남아요.
      ${T.mk ? `<br>📣 홍보 메시지라 <b>안내 동의 손님에게만</b> 만들어져요${out ? ` (<b style="color:#c0362c">${out}명 빠짐</b>)` : ""}.` : ""}</p>
      <div class="msg-list">${list.map(c => { const txt = fillMsg(T[c.lang] || T.ko, c, cp(c)); const tel = /^tel:/.test(c.key) ? c.key.slice(4) : "";
        return `<div class="msg-item" data-cid="${c.id}"><div class="msg-top"><b>${esc(c.name || "")}</b> <small class="hint">${esc(c.contact || "")} · ${LANG_KO[c.lang] || ""}</small></div>
        <textarea rows="${Math.min(8, txt.split("\n").length + 1)}">${esc(txt)}</textarea>
        <div class="btn-row" style="margin:6px 0 0"><button class="btn sm" data-copy>📋 복사</button>${tel ? `<a class="btn sm" data-sms href="sms:${tel}">📱 문자</a>` : ""}<a class="btn sm" href="https://center-pf.kakao.com/" target="_blank" rel="noopener">💬 카톡 채널 관리자센터</a><button class="btn sm main" data-sent>보냈어요</button></div></div>`; }).join("") || `<p class="hint">보낼 수 있는 손님이 없어요</p>`}</div>
      <div class="btns"><button class="btn" data-no>닫기</button></div></div>`;
    d.querySelectorAll("[data-t]").forEach(b => b.onclick = () => draw(b.dataset.t));
    d.querySelector("[data-no]").onclick = () => { d.remove(); after && after(); };
    d.querySelectorAll(".msg-item").forEach(it => {
      const ta = it.querySelector("textarea");
      it.querySelector("[data-copy]").onclick = async () => { try { await navigator.clipboard.writeText(ta.value); } catch (e) { ta.select(); document.execCommand("copy"); } toast("복사했어요"); };
      const sms = it.querySelector("[data-sms]"); if (sms) sms.onclick = () => { sms.href = sms.href.split("?")[0] + "?body=" + encodeURIComponent(ta.value); };
      it.querySelector("[data-sent]").onclick = async e => {
        const r = await sb.from("customer_logs").insert({ customer_id: it.dataset.cid, kind: "message", body: `[${T.n.replace(/^\S+\s/, "")}] ${ta.value}` }); if (r.error) return dbErr(r.error);
        e.target.disabled = true; e.target.textContent = "✅ 기록됨"; it.classList.add("sent");
      };
    });
  };
  document.body.appendChild(d); draw(tplKey);
}

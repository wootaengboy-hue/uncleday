/* =========================================================
   📅 예약관련고객 · 예약관리(변경 · 취소 · 월별 보기) · 업체 알림 (universe97 · 98)
   - 예약관련고객 (고객 탭): 상담에서 '예약'한 손님 + 모든 예약. 여기서는 '예약 확정'만
   - 예약관리 (bk 탭): 확정된 적이 있는 예약. 변경 · 취소 · 업체에 알리기
   - 관리자 화면 전용 (현장 영업 계정은 예약 · 고객 탭에 들어올 수 없어요)
   - 업체에 자동으로 보내지 않아요. 문구를 복사하고 연락 수단을 열기만 해요
   ========================================================= */
let V97 = null;                       // universe97 실행 여부
let SHOPTOLD = {};                    // 예약 id → '업체 알림 완료' 시각
let bkView = "list", calMonth = null, calDay = null;
let V98 = false, FLAGS = {};          // universe98 · 확정된 적 있는 예약 {id: {ch: 변경 시각, cx: 취소 시각}}
let resvTodo = "";                    // 대시보드 할 일에서 넘어온 조건 (예약관련고객)
const inqNo = id => String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
const cancelReqs = () => BOOKINGS.filter(b => b.cancel_req_at && b.status !== "cancelled");
const RESV_NEED = "supabase/universe97.sql 을 한 번 실행해 주세요";
const NEED98 = "supabase/universe98.sql 을 한 번 실행해 주세요";
const DONE_BK = ["confirmed", "visited", "settled", "noshow"];
const PRE_ST = ["requested", "shop_ok", "reschedule", "rejected"];
const PRE_TODO = ["notSent", "shopOk", "noReply", "rejected", "resWait"];   // 확정 전 할 일 → 예약관련고객

async function loadFlags() {
  const r = await sb.rpc("booking_flags");
  V98 = !r.error; FLAGS = (!r.error && r.data) || {};
}
// 예약관리에 보이는 예약: 확정 · 방문 · 정산 · 노쇼 + 확정한 뒤에 취소한 것 (98 전에는 취소 전부)
const managed = b => DONE_BK.includes(b.status) || (b.status === "cancelled" && (!V98 || !!FLAGS[b.id]));
const cxAfter = b => b.status === "cancelled" && !!FLAGS[b.id];
const wasChanged = b => !!(FLAGS[b.id] && FLAGS[b.id].ch);
const needTell = b => b.status === "confirmed" || cxAfter(b);
const toldStale = b => { const f = FLAGS[b.id]; if (!f) return false; const c = b.status === "cancelled" ? f.cx : f.ch; return !!c && (!SHOPTOLD[b.id] || Date.parse(SHOPTOLD[b.id]) < Date.parse(c)); };
const resvBadge = b => (cxAfter(b) ? `<span class="st cancelled">확정 후 취소</span>` : stBadge(b.status))
  + (b.status !== "cancelled" && wasChanged(b) ? ` <span class="chip chg">변경됨</span>` : "")
  + (b.cancel_req_at && b.status !== "cancelled" ? ` <span class="chip late">취소 요청 중</span>` : "");
function goTodo(k) {
  if (PRE_TODO.includes(k)) { resvTodo = k; crmView = "resv"; showTab("crm"); }
  else { bkF = { ...BKF0, todo: k }; bkView = "list"; showTab("bk"); }
}

async function loadV97() {
  V97 = !(await sb.from("bookings").select("cancel_req_at").limit(1)).error;
  const r = await sb.from("booking_events").select("booking_id,at,detail").eq("action", "sent_to_shop").order("at", { ascending: true }).limit(10000);
  SHOPTOLD = {};
  (r.data || []).forEach(e => { if (e.detail && e.detail.kind === "confirmed") SHOPTOLD[e.booking_id] = e.at; });
  await loadFlags();
}
const toldTxt = id => {
  const b = BOOKINGS.find(x => x.id === id);
  if (b && toldStale(b)) return `⚠ ${b.status === "cancelled" ? "취소를" : "변경을"} 업체에 다시 알려 주세요`;
  return SHOPTOLD[id] ? `업체 알림 완료 · ${dt(SHOPTOLD[id])}` : "";
};

/* ----- 업체에 보내는 '확정 · 변경 · 취소 안내' 문구 (손님 연락처 · 요청사항은 넣지 않아요) ----- */
function shopConfirmMsg(b, l) {
  const s = shopById(b.shop_id), m = s && (s.menu || []).find(x => x.name.ko === b.menu_name);
  const mn = (m ? (m.name[l] || m.name.en || m.name.ko) : b.menu_name) || "-";
  const nm = String(b.customer_name || "").replace(/\S+@\S+/g, "").replace(/\+?\d[\d\s().-]{5,}\d/g, "").trim() || "-";
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", t = b.visit_time || "-";
  const link = siteUrl("partner.html?v=2#" + b.shop_token);
  const T = {
    vi: [`[Uncle Day] ✅ Lịch đã XÁC NHẬN · ${b.code}`, `📅 ${d} lúc ${t}`, `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`, `💆 Dịch vụ: ${mn}`, `Xem lịch và nhập số tiền sau khi khách đến:`],
    en: [`[Uncle Day] ✅ Booking CONFIRMED · ${b.code}`, `📅 ${d} at ${t}`, `👤 Guest: ${nm}`, `👥 People: ${b.people}`, `💆 Menu: ${mn}`, `View the booking and enter the amount paid after the visit:`],
    ko: [`[엉클데이] ✅ 예약 확정 · ${b.code}`, `📅 ${d} ${t}`, `👤 손님: ${nm}`, `👥 인원: ${b.people}명`, `💆 메뉴: ${mn}`, `예약 확인 · 방문 뒤 결제 금액 입력:`]
  };
  const out = (T[l] || T.vi).slice();
  const head = b.status === "cancelled" ? { vi: "❌ Lịch đã HỦY", en: "❌ Booking CANCELLED", ko: "❌ 예약 취소" }
    : wasChanged(b) ? { vi: "🔁 Lịch đã THAY ĐỔI", en: "🔁 Booking CHANGED", ko: "🔁 예약 변경" } : null;
  if (head) out[0] = `${l === "ko" ? "[엉클데이]" : "[Uncle Day]"} ${head[l] || head.vi} · ${b.code}`;
  if (b.status === "cancelled") return out.slice(0, 5).join("\n");
  return out.join("\n") + "\n" + link;
}
// 계약 정보의 연락 수단을 여는 버튼 (관리자 전용 값)
function shopOpenBtns(ct) {
  const a = (href, label) => `<a class="btn sm" href="${esc(href)}" target="_blank" rel="noopener">${label}</a>`;
  const ph = String(ct.phone || "").split(/[,/·]/)[0].replace(/[^\d+]/g, "");
  const wa = ph.replace(/\D/g, "").replace(/^0/, "84");
  return (ph ? a("tel:" + ph, "📞 전화") + a("https://wa.me/" + wa, "왓츠앱 열기") : "")
    + (ct.email ? a("mailto:" + String(ct.email).split(/[,\s]+/)[0], "✉️ 이메일") : "")
    + (ct.kakao ? `<span class="hint">카톡 · 기타: ${esc(ct.kakao)}</span>` : "");
}
// 예약 상세를 열고 '업체에 알리기' 칸으로
async function openShopTell(id) {
  await openBooking(id);
  const el = $("shopBox"); if (el) el.scrollIntoView({ block: "start" });
}

/* ----- 취소 확정 / 거절 ----- */
function askCancel(title, note, done) {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal cx-ask" style="width:min(440px,calc(100% - 32px))" role="alertdialog"><h2>${title}</h2><p class="hint">${note}</p>
    <label class="f"><span>취소 사유 <small class="hint">(안 적어도 돼요)</small></span><textarea rows="2" maxlength="500" placeholder="예: 일정 변경"></textarea></label>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn danger" data-yes>취소 확정</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = () => { const v = d.querySelector("textarea").value.trim() || null; d.remove(); done(v); };
}
async function cancelDecide(id, ok, reason, after) {
  const r = await sb.rpc("booking_cancel_decide", { p_booking: id, p_ok: ok, p_reason: reason || null });
  if (r.error) return dbErr(r.error, /booking_cancel_decide/.test(r.error.message || "") ? "취소 처리 (" + RESV_NEED + ")" : "취소 처리");
  const row = Array.isArray(r.data) ? r.data[0] : r.data, i = BOOKINGS.findIndex(x => x.id === id);
  if (i >= 0 && row) Object.assign(BOOKINGS[i], row);
  await loadFlags();
  toast(ok ? "취소를 확정했어요 · 손님 사이트 채팅에 안내가 들어갔어요" : "취소 요청을 거절했어요 · 예약은 그대로예요");
  drawCounts(); after && after();
}
const cancelOk = (b, after) => askCancel(`예약 ${esc(b.code)} ${b.status === "confirmed" ? "확정 후 취소" : "취소 확정"}`, `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>확정하면 예약이 '취소'가 되고 손님 사이트 채팅에 안내가 들어가요.`, why => cancelDecide(b.id, true, why, after));
const cancelNo = (b, after) => confirmBox("취소 요청을 거절할까요?", () => cancelDecide(b.id, false, null, after), "예약은 그대로 남아요. 손님에게는 '내 예약 내역'에서 거절로 보여요. 이유는 상담 채팅으로 알려 주세요.", "거절", false);

/* ----- 예약 탭: 취소 요청 목록 + 보기 전환 ----- */
function resvBkHead() {
  const list = cancelReqs();
  return `<div class="bk-views" role="tablist">${[["list", "📋 목록"], ["month", "📅 월별 보기"]].map(([k, n]) => `<button class="chip ${bkView === k ? "on" : ""}" data-bkv="${k}">${n}</button>`).join("")}</div>
    ${list.length ? `<div class="box cx-box"><h3>🙏 취소 요청 ${list.length}건 <small>확정 또는 거절을 눌러 주세요</small></h3>${list.map(b => `<div class="cx-row">
      <div><b>${dayKo(b.visit_date)} ${esc(b.visit_time || "")}</b> · ${esc(shopName(b))}<br><span class="hint">${esc(b.code)} · ${esc(b.customer_name || "")} · 요청 ${dt(b.cancel_req_at)}</span></div>
      <div class="btn-row"><button class="btn sm" data-cxopen="${b.id}">예약 열기</button><button class="btn sm" data-cxno="${b.id}">취소 거절</button><button class="btn sm danger" data-cxok="${b.id}">취소 확정</button></div></div>`).join("")}</div>` : ""}`;
}
function resvBkBind(el) {
  const by = id => BOOKINGS.find(b => b.id === id);
  el.querySelectorAll("[data-bkv]").forEach(x => x.onclick = () => { bkView = x.dataset.bkv; drawBookings(); });
  el.querySelectorAll("[data-cxopen]").forEach(x => x.onclick = () => openBooking(x.dataset.cxopen));
  el.querySelectorAll("[data-cxok]").forEach(x => x.onclick = () => cancelOk(by(x.dataset.cxok), drawBookings));
  el.querySelectorAll("[data-cxno]").forEach(x => x.onclick = () => cancelNo(by(x.dataset.cxno), drawBookings));
}

/* ----- 월별 예약 보기 (달력) ----- */
const byTime = (a, b) => String(a.visit_time || "99").localeCompare(String(b.visit_time || "99"));
function drawMonth(el) {
  calMonth = calMonth || vnMonth();
  const [y, m] = calMonth.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const inM = BOOKINGS.filter(b => (b.visit_date || "").startsWith(calMonth) && managed(b));
  if (!calDay || !calDay.startsWith(calMonth)) calDay = vnToday().startsWith(calMonth) ? vnToday() : (inM.map(b => b.visit_date).sort()[0] || calMonth + "-01");
  const on = d => inM.filter(b => b.visit_date === d).sort(byTime);
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(`<div class="cal-cell off"></div>`);
  for (let d = 1; d <= days; d++) {
    const iso = `${calMonth}-${String(d).padStart(2, "0")}`, l = on(iso), ok = l.filter(b => b.status !== "cancelled"), no = l.filter(b => b.status === "cancelled"), ch = ok.filter(wasChanged);
    const shown = [...ok, ...no].slice(0, 3);
    cells.push(`<button type="button" class="cal-cell${iso === calDay ? " sel" : ""}${iso === vnToday() ? " today" : ""}" data-day="${iso}" aria-label="${m}월 ${d}일 · 확정 ${ok.length}건 · 변경 ${ch.length}건 · 취소 ${no.length}건">
      <span class="cal-n">${d}</span>
      <span class="cal-ev">${shown.map(b => `<span class="ev${b.status === "cancelled" ? " cx" : wasChanged(b) ? " chg" : ""}">${b.status === "cancelled" ? "<b>취소</b> " : wasChanged(b) ? "<b>변경</b> " : ""}${esc(b.visit_time || "")} ${esc(b.customer_name || "")} · ${esc(shopName(b))}</span>`).join("")}${l.length > 3 ? `<span class="more">+${l.length - 3}건</span>` : ""}</span>
      <span class="cal-ct">${ok.length - ch.length ? `<i class="ok">${ok.length - ch.length}</i>` : ""}${ch.length ? `<i class="chg">변${ch.length}</i>` : ""}${no.length ? `<i class="cx">취${no.length}</i>` : ""}</span></button>`);
  }
  const day = on(calDay), ok = day.filter(b => b.status !== "cancelled"), no = day.filter(b => b.status === "cancelled");
  const row = b => `<button type="button" class="cal-row${b.status === "cancelled" ? " cx" : wasChanged(b) ? " chg" : ""}" data-cb="${b.id}"><b>${esc(b.visit_time || "시간 미정")}</b>
    <span><b>${esc(b.customer_name || "(이름 없음)")}</b> · ${b.people}명<br><small class="hint">${esc(shopName(b))} · ${esc(b.menu_name || "-")}${b.cancel_reason ? ` · 사유: ${esc(b.cancel_reason)}` : ""}${toldTxt(b.id) ? ` · ${toldTxt(b.id)}` : ""}</small></span>
    <span>${resvBadge(b)}</span></button>`;
  el.innerHTML = resvBkHead() + `
    <div class="cal-top"><button class="btn sm" data-mv="-1" aria-label="이전 달">‹</button><h3>${monthKo(calMonth)}</h3><button class="btn sm" data-mv="1" aria-label="다음 달">›</button><button class="btn sm" data-mv="0">이번 달</button>
      <span class="hint">확정 ${inM.filter(b => b.status !== "cancelled").length}건 (변경 ${inM.filter(b => b.status !== "cancelled" && wasChanged(b)).length}) · 취소 ${inM.filter(b => b.status === "cancelled").length}건</span></div>
    <div class="cal">${["일", "월", "화", "수", "목", "금", "토"].map(x => `<div class="cal-w">${x}</div>`).join("")}${cells.join("")}</div>
    <div class="box cal-day"><h3>${dayKo(calDay)} 예약</h3>
      ${ok.map(row).join("") || `<p class="hint">확정된 예약이 없어요</p>`}
      ${no.length ? `<h4>취소</h4>${no.map(row).join("")}` : ""}</div>
    <p class="hint" style="margin:10px 0 40px">달력에는 확정된 예약이 보여요. <b>초록</b> 확정 · <b>주황</b> 확정 후 변경 · <b>빨강</b> 확정 후 취소예요. 날짜를 누르면 아래에 그날 목록이 나와요.</p>`;
  resvBkBind(el);
  el.querySelectorAll("[data-day]").forEach(x => x.onclick = () => { calDay = x.dataset.day; drawMonth(el); });
  el.querySelectorAll("[data-mv]").forEach(x => x.onclick = () => { const v = +x.dataset.mv; calMonth = v ? addMonth(calMonth, v) : vnMonth(); calDay = null; drawMonth(el); });
  el.querySelectorAll("[data-cb]").forEach(x => x.onclick = () => openBooking(x.dataset.cb));
}

/* ----- 예약관리: 변경 창 (날짜 · 시간 · 인원) ----- */
function resvEdit(b, after) {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal rv-edit" style="width:min(440px,calc(100% - 32px))"><h2>🔁 예약 ${esc(b.code)} 변경</h2>
    <p class="hint">${esc(b.customer_name || "")} · ${esc(shopName(b))}</p>
    <label class="f"><span>날짜</span><input type="date" data-f="date" value="${esc(b.visit_date || "")}"></label>
    <label class="f"><span>시간</span><input type="time" data-f="time" value="${esc(b.visit_time || "")}"></label>
    <label class="f"><span>인원</span><input type="number" min="1" max="30" data-f="ppl" value="${b.people}"></label>
    <p class="hint">${b.status === "confirmed" && V98 ? "저장하면 손님 사이트 채팅에 변경 안내가 가요. " : ""}업체에는 자동으로 가지 않으니 '업체에 알리기'를 눌러 주세요.</p>
    ${V98 ? "" : `<p class="notice warn">손님 채팅 안내 · 변경 표시를 쓰려면 <code>${NEED98}</code></p>`}
    <p class="err-text"></p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes>변경 저장</button></div></div>`;
  document.body.appendChild(d);
  const f = k => d.querySelector(`[data-f="${k}"]`), err = d.querySelector(".err-text"), yes = d.querySelector("[data-yes]");
  d.querySelector("[data-no]").onclick = () => d.remove();
  yes.onclick = async () => {
    const date = f("date").value, time = f("time").value || null, ppl = Math.floor(+f("ppl").value);
    if (!date) { err.textContent = "날짜를 골라 주세요."; return; }
    if (!(ppl >= 1 && ppl <= 30)) { err.textContent = "인원은 1~30명으로 적어 주세요."; return; }
    if (date === b.visit_date && (time || "") === (b.visit_time || "") && ppl === b.people) { err.textContent = "바뀐 내용이 없어요."; return; }
    const patch = { visit_date: date, visit_time: time, people: ppl };
    if (b.unit_price && ppl !== b.people) patch.list_price = b.unit_price * ppl;
    yes.disabled = true;
    try { await updBooking(b.id, patch, "예약 변경"); } catch (e) { yes.disabled = false; return; }
    d.remove(); toast("변경했어요 · 업체에도 알려 주세요"); drawCounts(); after && after();
  };
}

/* ----- 고객 탭: 📅 예약관련고객 ----- */
// 상담에서 '예약'으로 반영했지만 아직 예약이 없는 손님 + 모든 예약 (확정해도 줄이 남아요)
async function resvLogs() {
  const r = await sb.from("customer_logs").select("*").eq("kind", "crm").order("id", { ascending: false }).limit(2000);
  return r.data || [];
}
async function drawResv(el) {
  if (V97 === null) await loadV97();
  const logs = await resvLogs();
  const hidden = new Set(CUSTOMERS.filter(c => c.hidden_at).map(c => c.id));
  const seen = new Set(), who = new Set(), pending = [], noOf = {};
  logs.forEach(l => {
    const k = l.thread_id || l.inquiry_id || (l.booking_id ? "b:" + l.booking_id : "c:" + l.customer_id);
    if (l.booking_id && !noOf[l.booking_id] && (l.thread_id || l.inquiry_id)) noOf[l.booking_id] = inqNo(l.thread_id || l.inquiry_id);
    if (seen.has(k)) return; seen.add(k);
    if (l.status !== "booked" || l.booking_id || hidden.has(l.customer_id) || who.has(l.customer_id)) return;
    // 같은 손님의 확정 전 예약이 이미 있으면 한 줄만 · 반영한 뒤에 잡힌 예약이 있어도 마찬가지
    if (BOOKINGS.some(b => b.customer_id === l.customer_id && (PRE_ST.includes(b.status) || (b.status === "confirmed" && b.created_at >= l.at)))) return;
    who.add(l.customer_id); pending.push(l);
  });
  const ids = a => [...new Set(a.filter(Boolean))];
  const tids = ids(pending.map(l => l.thread_id)), qids = ids(pending.map(l => l.inquiry_id));
  const [th, qs] = await Promise.all([
    tids.length ? sb.from("chat_threads").select("id,name,contact,lang,page").in("id", tids) : { data: [] },
    qids.length ? sb.from("inquiries").select("*").in("id", qids) : { data: [] }]);
  const TH = {}, Q = {}; (th.data || []).forEach(x => TH[x.id] = x); (qs.data || []).forEach(x => Q[x.id] = x);
  const when = b => (b.visit_date || "9999") + (b.visit_time || "");
  const live = BOOKINGS.filter(b => !hidden.has(b.customer_id));
  const pre = live.filter(b => PRE_ST.includes(b.status)).sort((a, b) => when(a).localeCompare(when(b)));
  const rest = live.filter(b => !PRE_ST.includes(b.status)).sort((a, b) => when(b).localeCompare(when(a))).slice(0, 300);
  const td0 = resvTodo ? TODO.find(t => t[0] === resvTodo) : null;
  const books = td0 ? live.filter(td0[3]) : [...pre, ...rest];
  const cust = id => CUSTOMERS.find(c => c.id === id) || {};
  const pend = l => {
    const c = cust(l.customer_id), t = TH[l.thread_id] || {}, q = Q[l.inquiry_id] || {};
    const shop = q.shop_id || (shops.find(s => String(t.page || "").includes(s.id)) || {}).id || "";
    return { l, c, name: c.name || q.name || t.name || "", contact: c.contact || q.contact || t.contact || "", lang: t.lang || c.lang || "ko", shop,
      src: q.channel === "phone" ? "phone" : q.channel === "kakao" ? "kakao" : l.thread_id ? "web" : "etc" };
  };
  const P = td0 ? [] : pending.map(pend);
  const td = (label, html) => `<td data-l="${label}"><div>${html}</div></td>`;
  const rowP = (p, i) => `<tr class="click rv-pend" data-pcard="${esc(p.l.customer_id)}">${td("방문", `<span class="chip today">날짜 입력 전</span>`)}${td("손님", `<b>${esc(p.name || "(이름 없음)")}</b><br><small class="hint">${esc(maskContact(p.contact) || "연락처 없음")}</small>`)}
    ${td("업체 · 메뉴", p.shop ? esc(shopById(p.shop) ? shopById(p.shop).name.ko : p.shop) : `<span class="hint">아직 안 정함</span>`)}
    ${td("상태", `<span class="cst s-booked">예약함</span><br><small class="hint">${p.l.thread_id || p.l.inquiry_id ? "문의 #" + inqNo(p.l.thread_id || p.l.inquiry_id) : ""} · ${dt(p.l.at)}</small>`)}
    ${td("", `<div class="btn-row"><button class="btn sm main" data-pok="${i}">✅ 예약 확정</button></div>`)}</tr>`;
  const rowB = b => `<tr class="click" data-open="${b.id}">${td("방문", `<b>${dayKo(b.visit_date)}</b> ${esc(b.visit_time || "")}`)}${td("손님", `<b>${esc(b.customer_name || "")}</b><br><small class="hint">${esc(maskContact(b.contact) || "연락처 없음")} · ${b.people}명</small>`)}
    ${td("업체 · 메뉴", `${esc(shopName(b))}<br><small class="hint">${esc(b.menu_name || "-")}</small>`)}
    ${td("상태", `${resvBadge(b)}<br><small class="hint">${esc(b.code)}${noOf[b.id] ? ` · 문의 #${noOf[b.id]}` : ""}</small>`)}
    ${td("", ["requested", "shop_ok", "reschedule"].includes(b.status) ? `<div class="btn-row"><button class="btn sm main" data-ok="${b.id}">✅ 예약 확정</button></div>` : "")}</tr>`;
  if (crmView !== "resv") return;
  el.innerHTML = `
    <p class="hint" style="margin:14px 0">상담에서 '예약'한 손님과 예약이에요. <b>✅ 예약 확정</b>을 누르면 📅 예약관리에 등록되고, 손님 사이트 채팅에 확정 안내가 가요. 줄을 누르면 자세히 볼 수 있어요.</p>
    ${td0 ? `<div class="notice warn" style="margin:0 0 8px"><span class="grow">${td0[1]} <b>${td0[2]}</b> 만 보는 중</span><button class="btn sm" id="rvTodoOff">전체 보기</button></div>` : ""}
    ${V97 ? "" : `<p class="notice warn">예약 확정을 쓰려면 <code>${RESV_NEED}</code></p>`}
    <div class="tscroll"><table class="t rv-tbl"><thead><tr><th>방문</th><th>손님</th><th>업체 · 메뉴</th><th>상태</th><th></th></tr></thead>
    <tbody>${P.map(rowP).join("")}${books.map(rowB).join("") || (P.length ? "" : `<tr><td colspan="5" class="hint" style="padding:24px;text-align:center">예약관련고객이 없어요</td></tr>`)}</tbody></table></div>`;
  el.insertAdjacentHTML("afterbegin", crmViewBar()); crmViewBind(el);
  const by = id => BOOKINGS.find(b => b.id === id), again = () => drawCrm();
  const off = $("rvTodoOff"); if (off) off.onclick = () => { resvTodo = ""; drawCrm(); };
  el.querySelectorAll("tr[data-open]").forEach(x => x.onclick = e => { if (!e.target.closest("button")) openBooking(x.dataset.open); });
  el.querySelectorAll("tr[data-pcard]").forEach(x => x.onclick = e => { if (!e.target.closest("button")) openCustomer(x.dataset.pcard); });
  el.querySelectorAll("[data-ok]").forEach(x => x.onclick = () => {
    const b = by(x.dataset.ok);
    confirmBox("예약을 확정할까요?", async () => { try { await updBooking(b.id, { status: "confirmed" }, "예약 확정"); } catch (e) { return; } toast("예약을 확정했어요 · 📅 예약관리에서 업체에 알려 주세요"); drawCounts(); again(); },
      `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>손님 사이트 채팅에 확정 안내가 바로 들어가요.`, "예약 확정", false);
  });
  el.querySelectorAll("[data-pok]").forEach(x => x.onclick = () => {
    const p = P[+x.dataset.pok];
    if (!V97) return toast(RESV_NEED);
    newBooking({ title: "예약 확정", name: p.name, contact: p.contact, lang: p.lang, shop: p.shop, src: p.src,
      save: async row => {
        const r = await sb.rpc("crm_confirm_new", { p_log: p.l.id, p: row });
        if (r.error) { dbErr(r.error, "예약 확정"); throw r.error; }
        const o = r.data, b = await q(sb.from("bookings").select("*").eq("id", o.id).single(), "예약 불러오기");
        const i = BOOKINGS.findIndex(z => z.id === b.id); if (i >= 0) BOOKINGS[i] = b; else BOOKINGS.unshift(b);
        await loadCrm(); toast(o.created ? `${o.code} 예약을 확정했어요` : `이미 있는 예약 ${o.code} 에 이어 붙였어요 (새로 만들지 않았어요)`);
        drawCounts(); again(); return b;
      } });
  });
}

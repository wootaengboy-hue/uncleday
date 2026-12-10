/* =========================================================
   📅 예약 고객 · 취소 요청 · 월별 예약 보기 · 업체 확정 알림 (universe97)
   - 관리자 화면 전용 (현장 영업 계정은 예약 · 고객 탭에 들어올 수 없어요)
   - 업체에 자동으로 보내지 않아요. 문구를 복사하고 연락 수단을 열기만 해요
   ========================================================= */
let V97 = null;                       // universe97 실행 여부
let SHOPTOLD = {};                    // 예약 id → '업체 알림 완료' 시각
let bkView = "list", calMonth = null, calDay = null;
const RESV_ST = ["requested", "shop_ok", "reschedule", "confirmed"];
const CAL_ST = ["confirmed", "visited", "settled"];
const inqNo = id => String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
const cancelReqs = () => BOOKINGS.filter(b => b.cancel_req_at && b.status !== "cancelled");
const RESV_NEED = "supabase/universe97.sql 을 한 번 실행해 주세요";

async function loadV97() {
  V97 = !(await sb.from("bookings").select("cancel_req_at").limit(1)).error;
  const r = await sb.from("booking_events").select("booking_id,at,detail").eq("action", "sent_to_shop").order("at", { ascending: true }).limit(10000);
  SHOPTOLD = {};
  (r.data || []).forEach(e => { if (e.detail && e.detail.kind === "confirmed") SHOPTOLD[e.booking_id] = e.at; });
}
const toldTxt = id => SHOPTOLD[id] ? `업체 알림 완료 · ${dt(SHOPTOLD[id])}` : "";

/* ----- 업체에 보내는 '확정 안내' 문구 (손님 연락처 · 요청사항은 넣지 않아요) ----- */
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
  return (T[l] || T.vi).join("\n") + "\n" + link;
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
  toast(ok ? "취소를 확정했어요 · 손님 사이트 채팅에 안내가 들어갔어요" : "취소 요청을 거절했어요 · 예약은 그대로예요");
  drawCounts(); after && after();
}
const cancelOk = (b, after) => askCancel(`예약 ${esc(b.code)} 취소 확정`, `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>확정하면 예약이 '취소'가 되고 손님 사이트 채팅에 안내가 들어가요.`, why => cancelDecide(b.id, true, why, after));
const cancelNo = (b, after) => confirmBox("취소 요청을 거절할까요?", () => cancelDecide(b.id, false, null, after), "예약은 그대로 남아요. 손님에게는 '내 예약 내역'에서 거절로 보여요. 이유는 상담 채팅으로 알려 주세요.", "거절", false);

/* ----- 예약 탭: 취소 요청 목록 + 보기 전환 ----- */
function resvBkHead() {
  const list = cancelReqs();
  return `<div class="bk-views" role="tablist">${[["list", "📋 목록"], ["month", "📅 월별 예약 보기"]].map(([k, n]) => `<button class="chip ${bkView === k ? "on" : ""}" data-bkv="${k}">${n}</button>`).join("")}</div>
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
  const inM = BOOKINGS.filter(b => (b.visit_date || "").startsWith(calMonth) && (CAL_ST.includes(b.status) || b.status === "cancelled"));
  if (!calDay || !calDay.startsWith(calMonth)) calDay = vnToday().startsWith(calMonth) ? vnToday() : (inM.map(b => b.visit_date).sort()[0] || calMonth + "-01");
  const on = d => inM.filter(b => b.visit_date === d).sort(byTime);
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(`<div class="cal-cell off"></div>`);
  for (let d = 1; d <= days; d++) {
    const iso = `${calMonth}-${String(d).padStart(2, "0")}`, l = on(iso), ok = l.filter(b => CAL_ST.includes(b.status)), no = l.filter(b => b.status === "cancelled");
    const shown = [...ok, ...no].slice(0, 3);
    cells.push(`<button type="button" class="cal-cell${iso === calDay ? " sel" : ""}${iso === vnToday() ? " today" : ""}" data-day="${iso}" aria-label="${m}월 ${d}일 · 확정 ${ok.length}건 · 취소 ${no.length}건">
      <span class="cal-n">${d}</span>
      <span class="cal-ev">${shown.map(b => `<span class="ev${b.status === "cancelled" ? " cx" : ""}">${b.status === "cancelled" ? "<b>취소</b> " : ""}${esc(b.visit_time || "")} ${esc(b.customer_name || "")} · ${esc(shopName(b))}</span>`).join("")}${l.length > 3 ? `<span class="more">+${l.length - 3}건</span>` : ""}</span>
      <span class="cal-ct">${ok.length ? `<i class="ok">${ok.length}</i>` : ""}${no.length ? `<i class="cx">취${no.length}</i>` : ""}</span></button>`);
  }
  const day = on(calDay), ok = day.filter(b => CAL_ST.includes(b.status)), no = day.filter(b => b.status === "cancelled");
  const row = b => `<button type="button" class="cal-row${b.status === "cancelled" ? " cx" : ""}" data-cb="${b.id}"><b>${esc(b.visit_time || "시간 미정")}</b>
    <span><b>${esc(b.customer_name || "(이름 없음)")}</b> · ${b.people}명<br><small class="hint">${esc(shopName(b))} · ${esc(b.menu_name || "-")}${b.cancel_reason ? ` · 사유: ${esc(b.cancel_reason)}` : ""}${toldTxt(b.id) ? ` · ${toldTxt(b.id)}` : ""}</small></span>
    <span class="st st-${b.status}">${ST_SHORT[b.status] || b.status}</span></button>`;
  el.innerHTML = resvBkHead() + `
    <div class="cal-top"><button class="btn sm" data-mv="-1" aria-label="이전 달">‹</button><h3>${monthKo(calMonth)}</h3><button class="btn sm" data-mv="1" aria-label="다음 달">›</button><button class="btn sm" data-mv="0">이번 달</button>
      <span class="hint">확정 ${inM.filter(b => CAL_ST.includes(b.status)).length}건 · 취소 ${inM.filter(b => b.status === "cancelled").length}건</span></div>
    <div class="cal">${["일", "월", "화", "수", "목", "금", "토"].map(x => `<div class="cal-w">${x}</div>`).join("")}${cells.join("")}</div>
    <div class="box cal-day"><h3>${dayKo(calDay)} 예약</h3>
      ${ok.map(row).join("") || `<p class="hint">확정된 예약이 없어요</p>`}
      ${no.length ? `<h4>취소</h4>${no.map(row).join("")}` : ""}</div>
    <p class="hint" style="margin:10px 0 40px">달력에는 확정 · 방문 완료 · 정산 완료 예약이 보이고, 취소된 예약은 '취소'로 따로 표시해요. 날짜를 누르면 아래에 그날 목록이 나와요.</p>`;
  resvBkBind(el);
  el.querySelectorAll("[data-day]").forEach(x => x.onclick = () => { calDay = x.dataset.day; drawMonth(el); });
  el.querySelectorAll("[data-mv]").forEach(x => x.onclick = () => { const v = +x.dataset.mv; calMonth = v ? addMonth(calMonth, v) : vnMonth(); calDay = null; drawMonth(el); });
  el.querySelectorAll("[data-cb]").forEach(x => x.onclick = () => openBooking(x.dataset.cb));
}

/* ----- 고객 탭: 📅 예약 고객 ----- */
// 상담에서 '예약'으로 반영했지만 아직 예약 페이지에 없는 손님 = 대화 · 문의별 마지막 기록이 '예약'이고 예약이 안 묶인 것
async function resvLogs() {
  const r = await sb.from("customer_logs").select("*").eq("kind", "crm").order("id", { ascending: false }).limit(2000);
  return r.data || [];
}
async function drawResv(el) {
  if (V97 === null) await loadV97();
  const logs = await resvLogs();
  const hidden = new Set(CUSTOMERS.filter(c => c.hidden_at).map(c => c.id));
  const seen = new Set(), pending = [], noOf = {};
  logs.forEach(l => {
    const k = l.thread_id || l.inquiry_id || (l.booking_id ? "b:" + l.booking_id : "c:" + l.customer_id);
    if (l.booking_id && !noOf[l.booking_id] && (l.thread_id || l.inquiry_id)) noOf[l.booking_id] = inqNo(l.thread_id || l.inquiry_id);
    if (seen.has(k)) return; seen.add(k);
    if (l.status === "booked" && !l.booking_id && !hidden.has(l.customer_id)) pending.push(l);
  });
  const ids = a => [...new Set(a.filter(Boolean))];
  const tids = ids(pending.map(l => l.thread_id)), qids = ids(pending.map(l => l.inquiry_id));
  const [th, qs] = await Promise.all([
    tids.length ? sb.from("chat_threads").select("id,name,contact,lang,page").in("id", tids) : { data: [] },
    qids.length ? sb.from("inquiries").select("*").in("id", qids) : { data: [] }]);
  const TH = {}, Q = {}; (th.data || []).forEach(x => TH[x.id] = x); (qs.data || []).forEach(x => Q[x.id] = x);
  const books = BOOKINGS.filter(b => RESV_ST.includes(b.status) && !hidden.has(b.customer_id))
    .sort((a, b) => ((a.visit_date || "9999") + (a.visit_time || "")).localeCompare((b.visit_date || "9999") + (b.visit_time || "")));
  const cust = id => CUSTOMERS.find(c => c.id === id) || {};
  const pend = l => {
    const c = cust(l.customer_id), t = TH[l.thread_id] || {}, q = Q[l.inquiry_id] || {};
    const shop = q.shop_id || (shops.find(s => String(t.page || "").includes(s.id)) || {}).id || "";
    return { l, c, name: c.name || q.name || t.name || "", contact: c.contact || q.contact || t.contact || "", lang: t.lang || c.lang || "ko", shop,
      src: q.channel === "phone" ? "phone" : q.channel === "kakao" ? "kakao" : l.thread_id ? "web" : "etc" };
  };
  const P = pending.map(pend);
  const td = (label, html) => `<td data-l="${label}"><div>${html}</div></td>`;
  const rowP = (p, i) => `<tr class="rv-pend">${td("방문", `<span class="chip today">날짜 입력 전</span>`)}${td("손님", `<b>${esc(p.name || "(이름 없음)")}</b><br><small class="hint">${esc(maskContact(p.contact) || "연락처 없음")}</small>`)}
    ${td("업체 · 메뉴", p.shop ? esc(shopById(p.shop) ? shopById(p.shop).name.ko : p.shop) : `<span class="hint">아직 안 정함</span>`)}
    ${td("상태", `<span class="cst s-booked">상담에서 예약</span><br><small class="hint">${p.l.thread_id || p.l.inquiry_id ? "문의 #" + inqNo(p.l.thread_id || p.l.inquiry_id) : ""} · ${dt(p.l.at)}</small>`)}
    ${td("", `<div class="btn-row"><button class="btn sm main" data-pok="${i}">✅ 예약 확정</button>${p.l.thread_id ? `<button class="btn sm" data-pchat="${esc(p.l.thread_id)}">💬 대화</button>` : ""}<button class="btn sm danger" data-pno="${i}">취소 확정</button></div>`)}</tr>`;
  const rowB = b => `<tr>${td("방문", `<b>${dayKo(b.visit_date)}</b> ${esc(b.visit_time || "")}`)}${td("손님", `<b>${esc(b.customer_name || "")}</b><br><small class="hint">${esc(maskContact(b.contact) || "연락처 없음")} · ${b.people}명</small>`)}
    ${td("업체 · 메뉴", `${esc(shopName(b))}<br><small class="hint">${esc(b.menu_name || "-")}</small>`)}
    ${td("상태", `${stBadge(b.status)}${b.cancel_req_at ? ` <span class="chip late">취소 요청 중</span>` : ""}<br><small class="hint">${esc(b.code)}${noOf[b.id] ? ` · 문의 #${noOf[b.id]}` : ""}</small>${toldTxt(b.id) ? `<br><small class="ok-t">✓ ${toldTxt(b.id)}</small>` : ""}`)}
    ${td("", `<div class="btn-row">${b.status === "confirmed" ? `<button class="btn sm" data-tell="${b.id}">🏪 업체에 알리기</button>` : `<button class="btn sm main" data-ok="${b.id}">✅ 예약 확정</button>`}
      <button class="btn sm" data-open="${b.id}">예약 열기</button>${b.cancel_req_at ? `<button class="btn sm" data-no="${b.id}">취소 거절</button>` : ""}<button class="btn sm danger" data-cx="${b.id}">취소 확정</button></div>`)}</tr>`;
  if (crmView !== "resv") return;
  el.innerHTML = `
    <p class="hint" style="margin:14px 0">상담에서 '예약'으로 반영한 손님과 진행 중인 예약이에요. <b>✅ 예약 확정</b>을 누르면 🗓️ 예약 탭에 '확정'으로 들어가고, 손님 사이트 채팅에 확정 안내가 가요.</p>
    ${V97 ? "" : `<p class="notice warn">예약 확정 · 취소 확정을 쓰려면 <code>${RESV_NEED}</code></p>`}
    <div class="tscroll"><table class="t rv-tbl"><thead><tr><th>방문</th><th>손님</th><th>업체 · 메뉴</th><th>상태</th><th></th></tr></thead>
    <tbody>${P.map(rowP).join("")}${books.map(rowB).join("") || (P.length ? "" : `<tr><td colspan="5" class="hint" style="padding:24px;text-align:center">예약 고객이 없어요</td></tr>`)}</tbody></table></div>`;
  el.insertAdjacentHTML("afterbegin", crmViewBar()); crmViewBind(el);
  const by = id => BOOKINGS.find(b => b.id === id), again = () => drawCrm();
  el.querySelectorAll("[data-open]").forEach(x => x.onclick = () => openBooking(x.dataset.open));
  el.querySelectorAll("[data-tell]").forEach(x => x.onclick = () => openShopTell(x.dataset.tell));
  el.querySelectorAll("[data-cx]").forEach(x => x.onclick = () => cancelOk(by(x.dataset.cx), again));
  el.querySelectorAll("[data-no]").forEach(x => x.onclick = () => cancelNo(by(x.dataset.no), again));
  el.querySelectorAll("[data-ok]").forEach(x => x.onclick = () => {
    const b = by(x.dataset.ok);
    confirmBox("예약을 확정할까요?", async () => { try { await updBooking(b.id, { status: "confirmed" }, "예약 확정"); } catch (e) { return; } toast("예약을 확정했어요 · 이제 업체에 알려 주세요"); drawCounts(); again(); },
      `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>손님 사이트 채팅에 확정 안내가 바로 들어가요.`, "예약 확정", false);
  });
  el.querySelectorAll("[data-pchat]").forEach(x => x.onclick = () => goChat(x.dataset.pchat));
  el.querySelectorAll("[data-pno]").forEach(x => x.onclick = () => {
    const p = P[+x.dataset.pno];
    askCancel("예약 취소 확정", `${esc(p.name || "손님")} · 아직 예약 페이지에 등록하기 전이에요. CRM에 '예약 취소' 기록만 남고 손님에게 알림은 가지 않아요.`, async why => {
      const r = await sb.rpc("crm_reflect", { p_status: "cancelled", p_thread: p.l.thread_id || null, p_booking: null, p_reason: why, p_inquiry: p.l.inquiry_id || null });
      if (r.error) return dbErr(r.error, "취소 확정");
      toast("예약 취소로 기록했어요"); again();
    });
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

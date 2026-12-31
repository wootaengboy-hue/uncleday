// 🧾 미입점 간편 정산 (universe160) — 계약서 서명이 없는 업체는 금액 요청 · 재알림 없이, 관리자가 실제 결제 금액만 넣어 확정해요.
// 판정(lightOf)은 admin.js · 저장은 DB 함수 settle_light_confirm(_many) · 기존 건별 입금 확인(settle_one)은 그대로 이어져요.
(function () {
  "use strict";
  const LS = { sel: new Set(), paid: false, rate: null, busy: false, z2m: true };
  const REASON = { closed: "이미 처리됐거나 방문 완료가 아니에요", has_req: "업체 금액 요청이 열려 있어요", test: "테스트 예약이에요", bad_amount: "금액을 확인해 주세요", bad_rate: "수수료율을 확인해 주세요", no_commission: "수수료가 0원이라 입금 확인을 못 해요 (수수료율을 넣어 주세요)", no_booking: "예약을 찾을 수 없어요", not_est: "예상으로 기록한 건이 아니에요", error: "저장하지 못했어요" };
  const num = v => { const t = String(v == null ? "" : v).replace(/[,\s]/g, ""); return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN; };   // 숫자만 (글자 · 음수는 NaN)
  const rateNum = v => String(v == null ? "" : v).trim() === "" ? 0 : num(v);
  const fmt = n => Math.round(n).toLocaleString("en-US");
  const dayAgo = d => d ? Math.max(0, Math.round((new Date(vnToday()) - new Date(d)) / 864e5)) : 0;
  const pendIds = () => new Set((window.sreqPayList ? window.sreqPayList() : []).map(r => r.booking_id));

  // 설정 행이 없으면 기본 10 (null >= 0 이 참이라 0 이 되던 것 막음)
  async function loadRate() {
    if (LS.rate != null) return;
    LS.rate = 10;
    try { const r = await sb.from("settings").select("value").eq("key", "default_commission_rate").maybeSingle(); const raw = r && r.data ? r.data.value : null, v = raw == null || raw === "" ? NaN : +raw; if (v >= 0 && v <= 100) LS.rate = v; } catch (e) { /* 기본 10 */ }
  }
  const rateFor = b => (+b.commission_rate || 0) || (typeof rateOf === "function" ? +rateOf(b.shop_id) || 0 : 0) || LS.rate || 0;

  function rows() {
    const open = new Set((window.sreqOpenList ? window.sreqOpenList() : []).map(r => r.booking_id)), pay = pendIds();
    const all = BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id && lightOf(b.shop_id, b.visit_date) === true && !open.has(b.id) && !pay.has(b.id));
    const by = (x, y) => (x.visit_date || "").localeCompare(y.visit_date || "");
    const rec = b => b.paid_amount != null && b.paid_amount !== "";   // 비어 있음(null)과 0원은 달라요
    return { wait: all.filter(b => !rec(b)).sort(by), pay: all.filter(b => +b.paid_amount > 0).sort(by), zero: all.filter(b => rec(b) && !(+b.paid_amount > 0)).sort(by) };
  }

  const head = b => `<div class="each-main"><b>${esc(shopName(b))}</b> <span class="hint">${esc(b.code || "")}</span>${typeof preStart === "function" && preStart(b) ? ` <span class="ls-pre" title="계약일(${esc(startDateOf(b.shop_id))}) 전 방문">계약 전</span>` : ""}
    <small>${esc(b.visit_date || "")} 방문 · ${dayAgo(b.visit_date) ? dayAgo(b.visit_date) + "일 지남" : "오늘"}${b.menu_name ? " · " + esc(b.menu_name) : ""}${b.people ? " · " + (+b.people) + "명" : ""}</small></div>`;

  function waitRow(b) {
    const exp = +b.list_price > 0 ? +b.list_price : null, rt = rateFor(b);
    return `<div class="each-row ls-row" data-b="${b.id}" data-exp="${exp == null ? "" : exp}" data-rt0="${rt}">
      <label class="ls-ck"><input type="checkbox" data-lsck="${b.id}" ${LS.sel.has(b.id) ? "checked" : ""} aria-label="고르기"></label>${head(b)}
      <div class="ls-in"><label class="ls-al">예상 금액 (업체 확인 전) ₫<input class="ls-amt" inputmode="numeric" value="${exp == null ? "" : fmt(exp)}" placeholder="${exp == null ? "금액 입력" : ""}"></label>
        <label class="ls-rl">수수료율 %<input class="ls-rt" inputmode="decimal" value="${rt || ""}" placeholder="%"></label></div>
      <div class="each-act"><button class="btn sm main" data-lsone="${b.id}"></button></div>
      <small class="hint ls-calc"></small><small class="ls-err" role="alert"></small></div>`;
  }
  function payRow(b) {
    const rt = +b.commission_rate || 0, com = +b.commission || 0;
    return `<div class="each-row ls-row ls-pay" data-b="${b.id}">${head(b)}
      <div class="each-amt"><small>${vnd(b.paid_amount)} × ${rt ? rt + "%" : `<span class="err-text">수수료율 미정</span>`}</small><b>${vnd(com)}</b></div>
      <div class="each-act">${rt ? `<button class="btn sm main" data-lspay="${b.id}">✅ 입금 확인</button>` : `<input class="ls-rt2" inputmode="decimal" placeholder="%" value="${LS.rate || ""}" style="width:64px"><button class="btn sm main" data-lsrate="${b.id}">수수료율 저장</button>`}
        <button class="btn sm" data-lsopen="${b.id}">예약</button>${cancelBtn(b)}</div></div>`;
  }
  const cancelBtn = b => typeof isEst === "function" && isEst(b) ? `<button class="btn sm" data-lsun="${b.id}" title="예상 금액을 비워요 · 다시 기록할 수 있어요">예상 취소</button>` : "";
  function zeroRow(b) {
    return `<div class="each-row ls-row ls-pay ls-zero" data-b="${b.id}">${head(b)}
      <div class="each-amt"><span class="ls-z0">0원 확인</span><small>수수료 ${vnd(0)}</small></div>
      <div class="each-act"><button class="btn sm" data-lsopen="${b.id}">예약</button>${cancelBtn(b)}</div></div>`;
  }

  function calc(row) {
    const amt = num(row.querySelector(".ls-amt").value), rt = rateNum(row.querySelector(".ls-rt").value), exp = row.dataset.exp === "" ? null : +row.dataset.exp;
    const same = exp != null && amt === exp && rt === +row.dataset.rt0;
    const blank = row.querySelector(".ls-amt").value.trim() === "";   // 비어 있으면 막고 · 0 은 기록해요
    const ok = !blank && isFinite(amt) && amt >= 0 && isFinite(rt) && rt >= 0 && rt <= 100;
    row.querySelector(".ls-calc").textContent = ok ? `수수료 ${vnd(Math.round(amt * rt / 100))}${exp != null && amt !== exp ? ` · 예상 ${vnd(exp)}과 달라요` : ""}` : "";
    const bt = row.querySelector("[data-lsone]"); bt.textContent = ok && amt === 0 ? "0원으로 기록" : same ? "예상대로 기록" : "예상으로 기록";
    return { b: row.dataset.b, amount: ok ? amt : null, rate: rt, ok };
  }

  function refreshBar(box) {
    const n = LS.sel.size; box.querySelector("#lsSelN").textContent = n; box.querySelector("#lsBulk").disabled = !n;
  }

  async function after(msg) { await Promise.all([loadSettles(), loadBookings()]); drawSettle(); if (msg) toast(msg); }
  const failText = res => res.filter(r => !r.ok).slice(0, 6).map(r => { const b = BOOKINGS.find(x => x.id === r.b); return `${b ? b.code : ""} ${REASON[r.reason] || r.reason}${r.msg ? " (" + r.msg + ")" : ""}`; }).join("\n");

  async function confirmMany(items, withPaid) {
    if (LS.busy) return; LS.busy = true;
    try {
      const call = (list, paid) => sb.rpc("settle_light_confirm_many", { p_items: list.map(x => ({ b: x.b, amount: x.amount, rate: x.rate })), p_paid: !!paid });
      const nz = items.filter(x => x.amount > 0), zr = items.filter(x => !(x.amount > 0));   // 0원은 입금 확인 없이 기록만 (서버: 수수료 0원은 입금 확인 불가)
      const rs = []; let r = { data: [] };
      if (nz.length) { r = await call(nz, withPaid); if (r.error) { dbErr(r.error, "간편 정산 확정"); return; } rs.push(...(r.data || [])); }
      if (zr.length) { const r0 = await call(zr, false); if (r0.error) { dbErr(r0.error, "간편 정산 확정"); await after(); return; } rs.push(...(r0.data || [])); }
      const res = rs, bad = res.filter(x => !x.ok);
      items.forEach(x => LS.sel.delete(x.b));
      await after(`${res.length - bad.length}건 예상으로 기록했어요${withPaid ? " · 입금 확인까지" : ""} ✅${bad.length ? ` · 못 한 건 ${bad.length}건` : ""}`);
      if (bad.length) alert("처리하지 못한 건이 있어요:\n" + failText(res));
    } finally { LS.busy = false; }
  }


  // 📊 계약했다면 벌었을 수수료 (가상 · 분석용) — 계약일 전 방문만 · 화면에서만 계산 · 실제 매출 · 정산 · 대시보드 숫자에는 절대 안 섞여요
  // 가상 수수료용 예상 금액 — 기록된 금액 → 예약에 저장된 가격(list_price) → 단가 × 인원 → 업체 메뉴판에서 메뉴 이름으로 찾기 → 기본 마사지로 가정
  // (예전에 0으로만 넣은 건은 '0원 칸 → 메뉴 가격으로 추정'이 켜져 있으면 메뉴 가격으로 봐요 · 새로 확인한 0원은 끄면 0원 그대로)
  const menuOf = id => { const s = typeof shopById === "function" ? shopById(id) : null; return s && Array.isArray(s.menu) ? s.menu.filter(m => +m.price > 0) : []; };
  function estAmt(b) {
    const pa = b.paid_amount == null || b.paid_amount === "" ? null : +b.paid_amount;
    if (pa > 0) return { amt: pa, src: "기록" };
    if (pa === 0 && !LS.z2m) return { amt: 0, src: "0원 확인" };
    const ppl = Math.max(1, +b.people || 1);
    if (+b.list_price > 0) return { amt: +b.list_price, src: "예약 가격" };
    if (+b.unit_price > 0) return { amt: +b.unit_price * ppl, src: "예약 가격" };
    const ms = menuOf(b.shop_id); if (!ms.length) return { amt: null, src: "" };
    const nm = String(b.menu_name || "").replace(/\s*외\s*\d+종.*$/, "").trim().toLowerCase();
    const hit = nm && ms.find(m => [m.name && m.name.ko, m.name && m.name.en, m.name && m.name.vi].some(x => x && String(x).trim().toLowerCase() === nm));
    if (hit) return { amt: +hit.price * ppl, src: "메뉴 가격" };
    const mm = ms.filter(m => /마사지|massage/i.test((m.name && (m.name.ko || m.name.en)) || "")), pool = mm.length ? mm : ms;
    const base = pool.slice().sort((x, y) => Math.abs((+x.min || 60) - 60) - Math.abs((+y.min || 60) - 60) || x.price - y.price)[0];
    return { amt: +base.price * ppl, src: "기본 마사지 가정" };
  }
  function virtData() {
    const all = BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && typeof preStart === "function" && preStart(b));
    let unrec = 0; const rows = [], est = {};
    all.forEach(b => { const e = estAmt(b); if (e.amt == null) unrec++; else { rows.push(b); b._vamt = e.amt; b._vsrc = e.src; est[e.src] = (est[e.src] || 0) + 1; } });
    const g = {};
    rows.forEach(b => {
      const k = (b.shop_id || "-") + "|" + (b.visit_date || "").slice(0, 7), rt = rateFor(b), amt = b._vamt;
      const o = g[k] = g[k] || { shop: b.shop_id, name: shopName(b), month: (b.visit_date || "").slice(0, 7), n: 0, amt: 0, virt: 0, zero: 0, rts: new Set(), list: [] };
      const v = Math.round(amt * rt / 100);
      o.n++; o.amt += amt; o.virt += v; if (amt === 0) o.zero++; o.rts.add(rt); o.list.push({ b, amt, rt, v, src: b._vsrc });
    });
    return { groups: Object.values(g).sort((x, y) => y.month.localeCompare(x.month) || x.name.localeCompare(y.name)), unrec, est };
  }
  function virtHtml() {
    const { groups, unrec, est } = virtData();
    if (!groups.length && !unrec) return "";
    const tot = groups.reduce((t, o) => ({ n: t.n + o.n, amt: t.amt + o.amt, virt: t.virt + o.virt, zero: t.zero + o.zero }), { n: 0, amt: 0, virt: 0, zero: 0 });
    const realBy = {};   // 같은 업체 · 같은 달의 계약 후 실제(확정 · 예상 아님) 수수료
    BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && !preStart(b) && !(typeof isEst === "function" && isEst(b))).forEach(b => { const k = (b.shop_id || "-") + "|" + (b.visit_date || "").slice(0, 7); if (groups.some(o => o.shop + "|" + o.month === k)) realBy[k] = (realBy[k] || 0) + (+b.commission || 0); });
    const rtTxt = o => { const a = [...o.rts].sort((x, y) => x - y); return a.length === 1 ? a[0] + "%" : a[0] + "~" + a[a.length - 1] + "%"; };
    // 월별 막대: 가상(보라 점선) vs 실제(계약 시기 · 예상 아닌 확정 수수료)
    const mon = {}; groups.forEach(o => { mon[o.month] = mon[o.month] || { v: 0, r: 0 }; mon[o.month].v += o.virt; });
    BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && !(typeof preStart === "function" && preStart(b)) && !(typeof isEst === "function" && isEst(b))).forEach(b => { const m = (b.visit_date || "").slice(0, 7); if (mon[m]) mon[m].r += +b.commission || 0; });
    const ms = Object.keys(mon).sort().slice(-6), mx = Math.max(1, ...ms.map(m => Math.max(mon[m].v, mon[m].r)));
    const bar = (v, c) => `<div class="vr-bar ${c}" style="width:${Math.max(v ? 2 : 0, Math.round(v / mx * 100))}%"></div><small>${vnd(v)}</small>`;
    return `<div class="vr-box" id="lsVirt"><h3 class="sec">📊 계약했다면 벌었을 수수료 <span class="vr-tag">가상(분석용)</span></h3>
      <p class="hint">계약일 전 방문을 ‘계약했다면’ 기준으로 계산한 참고 숫자예요. 실제 정산 · 매출 · 대시보드에는 들어가지 않아요. 수수료율은 예약 → 업체 → 기본 수수료율 순서로 써요.</p>
      <div class="vr-sum"><b>${vnd(tot.virt)}</b><span>가상 수수료 합계 · ${tot.n}건 · 예상 결제 ${vnd(tot.amt)}</span></div>
      <p class="hint">예상 금액 근거: ${Object.entries(est).map(([k, n]) => `${esc(k)} ${n}건`).join(" · ")} <label class="vr-z"><input type="checkbox" id="lsZ2m" ${LS.z2m ? "checked" : ""}> 0원으로 적힌 건은 메뉴 가격으로 추정</label></p>
      ${unrec ? `<p class="hint">가격을 알 수 없는(업체 메뉴판도 없는) 계약 전 방문 ${unrec}건은 빠져 있어요.</p>` : ""}
      ${groups.length ? `<div class="tscroll"><table class="t vr-t"><thead><tr><th>업체 (계약일)</th><th>월</th><th class="num">건수</th><th class="num">예상 금액 합</th><th class="num">수수료율</th><th class="num">가상 수수료<br><small>계약 전</small></th><th class="num">실제 수수료<br><small>계약 후</small></th></tr></thead><tbody>
        ${groups.map(o => `<tr><td><b>${esc(o.name)}</b> <small class="hint">입점 ${esc(startDateOf(o.shop) || "")}</small><details class="vr-d"><summary>예약 ${o.n}건 보기</summary><ul>${o.list.map(x => `<li>${esc(x.b.visit_date || "")} · ${esc(x.b.code || "")} · ${esc(x.b.menu_name || "")} · ${vnd(x.amt)} × ${x.rt}% = ${vnd(x.v)} <span class="vr-src">${esc(x.src)}</span></li>`).join("")}</ul></details></td><td>${monthKo(o.month)}</td><td class="num">${o.n}</td><td class="num">${vnd(o.amt)}</td><td class="num">${rtTxt(o)}</td><td class="num"><b>${vnd(o.virt)}</b></td><td class="num vr-real">${realBy[o.shop + "|" + o.month] ? vnd(realBy[o.shop + "|" + o.month]) : "-"}</td></tr>`).join("")}
        <tr class="vr-total"><td colspan="2"><b>합계</b></td><td class="num">${tot.n}</td><td class="num">${vnd(tot.amt)}</td><td></td><td class="num"><b>${vnd(tot.virt)}</b></td><td class="num vr-real">${vnd(Object.values(realBy).reduce((a, v) => a + v, 0))}</td></tr></tbody></table></div>` : ""}
      ${ms.length ? `<div class="vr-chart" aria-label="월별 가상 수수료와 실제 수수료"><div class="vr-leg"><i class="vr-bar v"></i>가상 <i class="vr-bar r"></i>실제(계약 후 확정)</div>${ms.map(m => `<div class="vr-m"><span>${monthKo(m)}</span><div>${bar(mon[m].v, "v")}${bar(mon[m].r, "r")}</div></div>`).join("")}</div>` : ""}</div>`;
  }

  async function mount() {
    const tab = document.getElementById("tab-settle"); if (!tab || (typeof IS_FIELD === "function" && IS_FIELD())) return;
    let box = document.getElementById("lsBox");
    if (!box) { box = document.createElement("div"); box.id = "lsBox"; tab.insertBefore(box, tab.firstChild); }
    if (CT_OK === null) { box.innerHTML = `<h2 class="sec">🧾 미입점 정산</h2><p class="hint">계약 정보를 불러오는 중…</p>`; return; }
    try { const ids = [...new Set(BOOKINGS.filter(b => b.shop_id && typeof preStart === "function" && preStart(b)).map(b => b.shop_id))]; await Promise.all([loadRate(), window.sreqLoad ? window.sreqLoad() : null, typeof hydrateMany === "function" ? hydrateMany(ids) : null]); } catch (e) { /* 요청 표를 못 읽어도 계속 */ }
    if (!document.body.contains(box)) return;
    const { wait, pay, zero } = rows(), openL = (window.sreqOpenList ? window.sreqOpenList() : []).filter(r => lightOf(r.shop_id) === true && r.state === "requested" && r.shop_amount == null);
    LS.sel = new Set([...LS.sel].filter(id => wait.some(b => b.id === id)));
    box.innerHTML = `<h2 class="sec">🧾 미입점 정산 (예상) <small>계약서 서명이 없는 업체 · 업체 확인 전이라 예상 금액으로 기록해요 · 기록 대기 ${wait.length}건 · 수수료 입금 대기 ${pay.length}건${zero.length ? ` · 0원 확인 ${zero.length}건` : ""}</small></h2>
      <div class="ls-top"><label>기본 수수료율 <input id="lsRate" inputmode="decimal" value="${LS.rate}" style="width:64px"> %</label><button class="btn sm" id="lsRateSave">저장</button>
        <span class="hint">예약에 수수료율이 없고 업체에도 없을 때 쓰는 값이에요 (업체별 수수료율이 있으면 그게 먼저예요)</span></div>
      ${openL.length ? `<div class="notice warn" style="margin:8px 0"><span class="grow">미입점 업체인데 <b>업체 금액 요청이 열려 있는 건 ${openL.length}건</b> 있어요 (업체가 아직 금액을 안 넣은 건). 간편 목록으로 옮기면 그 요청은 닫혀요 (예약 상태는 그대로 · 이력 남음).</span><button class="btn sm" id="lsAdopt">간편 목록으로 옮기기</button></div>` : ""}
      ${wait.length ? `<div class="ls-bar"><label><input type="checkbox" id="lsAll"> 전체 고르기</label><span><b id="lsSelN">0</b>건 고름</span>
        <label title="돈이 이미 들어온 건만 켜세요"><input type="checkbox" id="lsPaid" ${LS.paid ? "checked" : ""}> 입금도 같이 확인했어요</label><button class="btn sm main" id="lsBulk" disabled>고른 건 예상으로 기록</button></div>
        <div class="each-list">${wait.map(waitRow).join("")}</div>` : `<div class="todo"><div class="empty">기록을 기다리는 미입점 방문 완료 예약이 없어요.</div></div>`}
      ${pay.length ? `<h3 class="sec" style="margin-top:14px">수수료 입금 대기 (예상) <small>예상 금액으로 기록했고 수수료 입금을 기다려요 · 입금을 확인하면 정식 금액이 돼요</small></h3><div class="each-list">${pay.map(payRow).join("")}</div>` : ""}
      ${zero.length ? `<h3 class="sec" style="margin-top:14px">0원 확인 <small>실제 결제가 0원이라고 확인한 건 · 수수료 ₫0 · 입금 확인은 필요 없어요 · 잘못 넣었으면 ‘예상 취소’</small></h3><div class="each-list">${zero.map(zeroRow).join("")}</div>` : ""}
      ${virtHtml()}
      <p class="hint" style="margin:6px 0 20px">미입점 업체에는 금액 요청 · 재알림이 가지 않아요. 예상으로 기록하면 건별 정산과 같은 방식(수수료 = 금액 × 수수료율)으로 계산하되, 대시보드 · 정산에는 ‘추정’으로 따로 보여요. 계약서에 서명하면 그때부터 일반 방식(업체 금액 확인)이 돼요.</p>`;
    box.querySelectorAll(".ls-row[data-exp]").forEach(r => { calc(r); });
    refreshBar(box);
    box.oninput = e => { const r = e.target.closest(".ls-row[data-exp]"); if (r && /ls-amt|ls-rt/.test(e.target.className)) { calc(r); const er = r.querySelector(".ls-err"); if (er) er.textContent = ""; r.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid")); } };
    box.onchange = e => {
      const t = e.target;
      if (t.dataset.lsck) { t.checked ? LS.sel.add(t.dataset.lsck) : LS.sel.delete(t.dataset.lsck); refreshBar(box); }
      if (t.id === "lsAll") { box.querySelectorAll("[data-lsck]").forEach(c => { c.checked = t.checked; t.checked ? LS.sel.add(c.dataset.lsck) : LS.sel.delete(c.dataset.lsck); }); refreshBar(box); }
      if (t.id === "lsPaid") LS.paid = t.checked;
      if (t.id === "lsZ2m") { LS.z2m = t.checked; mount(); }
    };
    box.onclick = async e => {
      const t = e.target.closest("button"); if (!t) return;
      if (t.id === "lsRateSave") { const v = num(box.querySelector("#lsRate").value); if (!(v >= 0 && v <= 100)) { toast("0~100 사이로 넣어 주세요"); return; }
        const r = await sb.from("settings").upsert({ key: "default_commission_rate", value: v }); if (r.error) { dbErr(r.error, "기본 수수료율 저장"); return; } LS.rate = v; toast("기본 수수료율을 저장했어요"); mount(); return; }
      if (t.id === "lsAdopt") { confirmBox(`업체 금액 요청 ${openL.length}건을 닫고 간편 목록으로 옮길까요?`, async () => { const r = await sb.rpc("settle_light_adopt_open"); if (r.error) { dbErr(r.error, "옮기기"); return; } if (window.sreqMount) { /* 요청 표 새로 */ await window.sreqLoad(); } await after(`${r.data}건을 간편 목록으로 옮겼어요`); }, "업체가 이미 금액을 보낸 요청은 건드리지 않아요. 예약 상태는 그대로예요.", "옮기기", false); return; }
      if (t.dataset.lsone) { const row = t.closest(".ls-row"), c = calc(row), b = BOOKINGS.find(x => x.id === c.b); if (!b) return;
        if (!c.ok) {   // 저장하지 않고 입력 칸 아래에 이유를 보여 줘요
          const ai = row.querySelector(".ls-amt"), ri = row.querySelector(".ls-rt"), a = num(ai.value), r = rateNum(ri.value), badAmt = !(ai.value.trim() !== "" && isFinite(a) && a >= 0), bad = badAmt ? ai : ri;
          row.querySelector(".ls-err").textContent = badAmt ? "예상 금액을 입력해 주세요 (0원이면 0 을 넣어요)" : "수수료율은 0~100 사이로 넣어 주세요";
          ai.setAttribute("aria-invalid", badAmt ? "true" : "false"); ri.setAttribute("aria-invalid", badAmt || (isFinite(r) && r >= 0 && r <= 100) ? "false" : "true"); bad.focus(); return; }
        const paid = LS.paid && c.amount > 0; confirmBox(c.amount === 0 ? `${shopName(b)} · ${b.code} 결제 0원 · 수수료 ${vnd(0)} 으로 기록할까요?` : `${shopName(b)} · ${b.code} 결제 ${vnd(c.amount)} · 수수료 ${c.rate}% = ${vnd(Math.round(c.amount * c.rate / 100))}${paid ? " (입금 확인까지)" : ""} 예상으로 기록할까요?`, () => confirmMany([c], paid), paid ? "'입금도 같이 확인했어요'가 켜져 있어서 건별 정산이 바로 끝나요." : "기록 뒤 수수료가 들어오면 '수수료 입금 대기'에서 ✅ 입금 확인을 눌러요. 입금 확인을 하면 정식 금액이 돼요.", "예상으로 기록", false); return; }
      if (t.id === "lsBulk") { const items = [...LS.sel].map(id => calc(box.querySelector(`.ls-row[data-b="${id}"]`))).filter(c => c.ok), skip = LS.sel.size - items.length;
        if (!items.length) { toast("금액을 확인해 주세요"); return; }
        const sum = items.reduce((s, c) => s + c.amount, 0), paid = LS.paid;
        confirmBox(`${items.length}건 (예상 결제 합계 ${vnd(sum)})을 예상으로 기록할까요?${skip ? ` 금액이 비어 건너뛰는 ${skip}건은 제외해요.` : ""}`, () => confirmMany(items, paid), paid ? "'입금도 같이 확인했어요'가 켜져 있어서 건별 정산이 바로 끝나요. 돈이 실제로 들어온 건만 켜 두세요." : "각 건의 금액은 칸에 적힌 값이에요.", "예상으로 기록", false); return; }
      if (t.dataset.lspay) { const b = BOOKINGS.find(x => x.id === t.dataset.lspay); if (!b) return;
        confirmBox(`${shopName(b)} · ${b.code} 수수료 ${vnd(b.commission)} 입금을 확인했나요?`, async () => { const r = await sb.rpc("settle_one", { p_booking: b.id }); if (r.error) { dbErr(r.error); return; } await after("입금 완료로 바꿨어요 ✅"); }, "예약이 '정산 완료'로 바뀌고 금액이 잠겨요.", "입금 확인", false); return; }
      if (t.dataset.lsrate) { const b = BOOKINGS.find(x => x.id === t.dataset.lsrate), v = num(t.parentElement.querySelector(".ls-rt2").value); if (!b || !(v > 0 && v <= 100)) { toast("수수료율을 1~100 사이로 넣어 주세요"); return; }
        const r = await sb.rpc("settle_light_confirm", { p_booking: b.id, p_amount: +b.paid_amount, p_rate: v, p_paid: false, p_note: null }); if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: REASON[r.data && r.data.reason] || "저장하지 못했어요" }, "수수료율 저장"); return; } await after("수수료율을 저장했어요"); return; }
      if (t.dataset.lsun) { const b = BOOKINGS.find(x => x.id === t.dataset.lsun); if (!b) return;
        confirmBox(`${shopName(b)} · ${b.code} 예상 금액 ${vnd(b.paid_amount)} 을 취소할까요?`, async () => { const r = await sb.rpc("settle_light_unconfirm", { p_booking: b.id }); if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: REASON[r.data && r.data.reason] || "취소하지 못했어요" }, "예상 취소"); return; } await after("예상 금액을 비웠어요 · 다시 기록할 수 있어요"); }, "금액이 비워져 ‘기록 대기’로 돌아가요. 이력은 남아요.", "예상 취소", false); return; }
      if (t.dataset.lsopen) openBooking(t.dataset.lsopen);
    };
  }
  window.lsMount = mount;
  window.lsEstAmt = estAmt; window.lsLoadRate = loadRate;
  // 영업 카드용: 예약 묶음의 가상 수수료 (rate 를 주면 그 %로, 없으면 예약 → 업체 → 기본 순서)
  window.lsVirtOf = (bks, rate) => { let n = 0, amt = 0, virt = 0, unk = 0; (bks || []).forEach(b => { const e = estAmt(b); if (e.amt == null) { unk++; return; } n++; amt += e.amt; virt += Math.round(e.amt * (rate != null ? rate : rateFor(b)) / 100); }); return { n, amt, virt, unk }; };
})();

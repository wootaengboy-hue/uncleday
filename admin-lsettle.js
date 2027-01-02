// 🧾 미입점 간편 정산 (universe160) — 계약서 서명이 없는 업체는 금액 요청 · 재알림 없이, 관리자가 실제 결제 금액만 넣어 확정해요.
// 판정(lightOf)은 admin.js · 저장은 DB 함수 settle_light_confirm(_many) · 기존 건별 입금 확인(settle_one)은 그대로 이어져요.
(function () {
  "use strict";
  const LS = { sel: new Set(), paid: false, rate: null, busy: false, virt: {}, virtOk: false, ready: false };
  const REASON = { closed: "이미 처리됐거나 방문 완료가 아니에요", has_req: "업체 금액 요청이 열려 있어요", test: "테스트 예약이에요", bad_amount: "금액을 확인해 주세요", bad_rate: "수수료율을 확인해 주세요", no_commission: "수수료가 0원이라 입금 확인을 못 해요 (수수료율을 넣어 주세요)", no_booking: "예약을 찾을 수 없어요", not_est: "예상으로 기록한 건이 아니에요", error: "저장하지 못했어요" };
  const num = v => { const t = String(v == null ? "" : v).replace(/[,\s]/g, ""); return /^(\d+\.?\d*|\.\d+)$/.test(t) ? Number(t) : NaN; };   // 숫자만 (글자 · 음수는 NaN)
  const rateNum = v => String(v == null ? "" : v).trim() === "" ? 0 : num(v);
  const fmt = n => Math.round(n).toLocaleString("en-US");
  const dayAgo = d => d ? Math.max(0, Math.round((new Date(vnToday()) - new Date(d)) / 864e5)) : 0;
  const pendIds = () => new Set((window.sreqPayList ? window.sreqPayList() : []).map(r => r.booking_id));

  // 💱 원화(₩) 작게 보기 (관리자 화면 전용 · 표시만): 사이트 상세 화면의 원화 환산과 같은 환율 파일(data/fx.json · 하루 한 번 자동 갱신)을 써요
  // 읽지 못하거나 30일 넘게 오래됐으면 원화는 통째로 숨기고 ₫ 만 보여요 (새로 정한 환율 · 비상용 고정값은 안 써요)
  const KW = { r: 0, d: "" };
  function kwApply(j) {
    try {
      if (!j || !j.vnd || !/^\d{4}-\d\d-\d\d$/.test(j.date || "")) return false;
      const age = Math.floor((Date.now() - Date.parse(j.date + "T00:00:00Z")) / 864e5), v = +j.vnd.KRW;
      if (!(age <= 30) || !(v > 0 && v < 5)) return false;
      const ch = KW.r !== v; KW.r = v; KW.d = j.date; return ch || KW.r > 0;
    } catch (e) { return false; }
  }
  try { kwApply(JSON.parse(localStorage.getItem("ud_fx") || "null")); } catch (e) { /* 저장값 없음 */ }
  try { fetch("/data/fx.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => { const was = KW.r; if (j && kwApply(j) && KW.r !== was && document.getElementById("stlSum") && window.lsMount) window.lsMount(); }).catch(() => {}); } catch (e) { /* 환율 없음 → 원화 숨김 */ }
  const wonF = n => "₩" + (Math.round(n * KW.r / 1000) * 1000).toLocaleString("en-US");
  // 금액(범위) → 작은 회색 '≈ ₩A ~ ₩B' · 환율이 없거나 0원이면 빈 글자
  const won = (lo, hi) => !(KW.r > 0) || !(lo > 0 || hi > 0) ? "" : `<i class="won">≈ ${wonF(lo)}${hi > lo ? " ~ " + wonF(hi) : ""}</i>`;
  const wonNote = () => KW.r > 0 ? `<p class="hint won-note">≈ 원화는 참고용이에요 · 환율 1₫ = ${(+KW.r.toPrecision(3))}원 기준 (${esc(KW.d)})</p>` : "";

  // 설정 행이 없으면 기본 10 (null >= 0 이 참이라 0 이 되던 것 막음)
  async function loadRate() {
    if (LS.rate != null) return;
    LS.rate = 10;
    try { const r = await sb.from("settings").select("value").eq("key", "default_commission_rate").maybeSingle(); const raw = r && r.data ? r.data.value : null, v = raw == null || raw === "" ? NaN : +raw; if (v >= 0 && v <= 100) LS.rate = v; } catch (e) { /* 기본 10 */ }
  }
  const rateFor = b => (+b.commission_rate || 0) || (typeof rateOf === "function" ? +rateOf(b.shop_id) || 0 : 0) || LS.rate || 0;

  function rows() {
    const open = new Set((window.sreqOpenList ? window.sreqOpenList() : []).map(r => r.booking_id)), pay = pendIds();
    const all = BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id && lightOf(b.shop_id, b.visit_date, b.visit_time || "") === true && !open.has(b.id) && !pay.has(b.id));
    const by = (x, y) => (x.visit_date || "").localeCompare(y.visit_date || "");
    const rec = b => b.paid_amount != null && b.paid_amount !== "";   // 비어 있음(null)과 0원은 달라요
    return { wait: all.filter(b => !rec(b)).sort(by), pay: all.filter(b => +b.paid_amount > 0 && !(typeof preStart === "function" && preStart(b))).sort(by), zero: all.filter(b => rec(b) && !(+b.paid_amount > 0)).sort(by) };
  }

  const vTip = b => { const i = typeof feeStartInfo === "function" && b.shop_id ? feeStartInfo(b.shop_id) : null; return i ? `수수료 적용 시작 ${vnStampOf(i.ms)} (${i.src}) 전에 방문했어요 · 서명한 당일이면 서명 시각 기준이에요` : "수수료 적용 시작 일시가 없어요 · 가상 수수료로만 잡혀요"; };
  const head = b => `<div class="each-main"><b>${esc(shopName(b))}</b> <span class="hint">${esc(b.code || "")}</span><span class="vtag" title="${esc(vTip(b))}">가상</span>
    <small>${esc(b.visit_date || "")} 방문 · ${dayAgo(b.visit_date) ? dayAgo(b.visit_date) + "일 지남" : "오늘"}${b.menu_name ? " · " + esc(b.menu_name) : ""}${b.people ? " · " + (+b.people) + "명" : ""}</small></div>`;

  const TAG_TXT = { menu: "메뉴 추정", none: "메뉴 가격 없음", manual: "직접 입력" };
  // 줄의 금액 출처: 처음 채운 값(menu · assume · none)이 그대로면 그 출처, 직접 고치거나 새로 넣으면 '직접 입력'
  const rowKind = row => { const a = row.querySelector(".ls-amt").value.trim(), exp = row.dataset.exp, src = row.dataset.src; if (a === "") return src === "none" ? "none" : "blank"; const n = num(a); return exp !== "" && isFinite(n) && n === +exp ? src : "manual"; };
  function tagRow(row) {
    const k = rowKind(row), t = row.querySelector(".ls-src"); if (!t) return k;
    const txt = k === "assume" ? row.dataset.atag || "가정" : k === "blank" ? "" : TAG_TXT[k] || "";
    t.textContent = txt; t.className = "ls-src" + (k === "assume" ? " as" : k === "none" ? " np" : k === "manual" ? " man" : ""); t.title = k === "assume" || k === "menu" ? row.dataset.stip || "" : ""; return k;
  }
  function waitRow(b) {
    const e = estAmt(b), has = e.amt != null && e.amt > 0, exp = has ? Math.round(e.amt) : null, rt = rateFor(b), src = !has ? "none" : e.kind === "assume" ? "assume" : "menu";   // 가상 수수료와 같은 계산(estAmt) 그대로 채워요 · 출처는 태그로 구분
    const tag = src === "assume" ? e.tag || "가정" : src === "menu" ? TAG_TXT.menu : TAG_TXT.none;
    return `<div class="each-row ls-row" data-b="${b.id}" data-exp="${exp == null ? "" : exp}" data-src="${src}" data-atag="${esc(e.tag || "")}" data-stip="${esc(e.src || "")}" data-np="${has ? "" : "1"}" data-rt0="${rt}">
      <label class="ls-ck"><input type="checkbox" data-lsck="${b.id}" ${LS.sel.has(b.id) ? "checked" : ""} aria-label="고르기"></label>${head(b)}
      <div class="ls-in"><label class="ls-al"><span class="ls-lh"><span class="ls-lt">예상 금액 ₫</span><small class="ls-src${src === "assume" ? " as" : src === "none" ? " np" : ""}" title="${src === "none" ? "" : esc(e.src || "")}">${esc(tag)}</small></span><input class="ls-amt" inputmode="numeric" value="${exp == null ? "" : fmt(exp)}" placeholder="금액 입력"></label>
        <label class="ls-rl"><span class="ls-lh"><span class="ls-lt">수수료율 %</span></span><input class="ls-rt" inputmode="decimal" value="${rt || ""}" placeholder="%"></label></div>
      <div class="each-act"><button class="btn sm main" data-lsone="${b.id}"></button></div>
      <small class="hint ls-calc"></small><small class="ls-err" role="alert"></small></div>`;
  }
  function payRow(b) {
    // 예약 율이 0 이면 업체 계약 율로 대신 보여요 (수수료도 그 율로 계산 · 저장된 값은 그대로)
    const own = +b.commission_rate || 0, fb = own ? 0 : (+(typeof rateOf === "function" ? rateOf(b.shop_id) : 0) || 0), rt = own || fb;
    const com = fb && b.paid_amount != null ? Math.round(b.paid_amount * fb / 100) : (+b.commission || 0);
    return `<div class="each-row ls-row ls-pay" data-b="${b.id}">${head(b)}
      <div class="each-amt"><small>${vnd(b.paid_amount)} × ${rt ? rt + "%" : `<span class="err-text">수수료율 미정</span>`}</small><b>${vnd(com)}</b></div>
      <div class="each-act">${rt ? `<button class="btn sm main" data-lspay="${b.id}">✅ 입금 확인</button>` : `<input class="ls-rt2" inputmode="decimal" placeholder="%" value="${LS.rate || ""}" style="width:64px"><button class="btn sm main" data-lsrate="${b.id}">수수료율 저장</button>`}
        <button class="btn sm" data-lsopen="${b.id}">예약</button>${cancelBtn(b)}</div></div>`;
  }
  const cancelBtn = b => typeof isEst === "function" && isEst(b) ? `<button class="btn sm" data-lsun="${b.id}" title="기록한 금액을 비워요 · 다시 기록할 수 있어요">기록 취소</button>` : "";
  // 0원으로 기록한 줄(예상 기록 · 확인되지 않은 것만)을 메뉴 가격으로 다시 계산할 수 있는 줄
  const zeroEst = b => b.status === "visited" && !b.settlement_id && typeof isEst === "function" && isEst(b) && b.paid_amount != null && +b.paid_amount === 0;
  const recalcBtn = b => { if (!zeroEst(b) || LS.virt[b.id] != null) return ""; const m = menuEst(b); return m.kind === "sure" && m.amt > 0 ? ` <button class="btn sm" data-lsre="${b.id}" title="0원으로 기록돼 있어요 · 메뉴 가격 ${esc(vnd(m.amt))} (${esc(m.src)})으로 다시 기록해요">메뉴 가격으로 다시 계산</button>` : ""; };
  function zeroRow(b) {
    return `<div class="each-row ls-row ls-pay ls-zero" data-b="${b.id}">${head(b)}
      <div class="each-amt"><span class="ls-z0">0원 확인</span><small>수수료 ${vnd(0)}</small></div>
      <div class="each-act"><button class="btn sm" data-lsopen="${b.id}">예약</button>${cancelBtn(b)}</div></div>`;
  }

  function calc(row) {
    const amt = num(row.querySelector(".ls-amt").value), rt = rateNum(row.querySelector(".ls-rt").value), exp = row.dataset.exp === "" ? null : +row.dataset.exp;
    const same = exp != null && amt === exp && rt === +row.dataset.rt0;
    const blank = row.querySelector(".ls-amt").value.trim() === "";   // 비어 있으면 막고 · 0 은 기록해요
    const np = row.dataset.np === "1";   // 메뉴 가격이 없는 줄: 0원으로는 기록 못 해요 (직접 넣은 금액만)
    const ok = !blank && isFinite(amt) && (np ? amt > 0 : amt >= 0) && isFinite(rt) && rt >= 0 && rt <= 100;
    row.querySelector(".ls-calc").textContent = ok ? `수수료 ${vnd(Math.round(amt * rt / 100))}${exp != null && amt !== exp ? ` · 예상 ${vnd(exp)}과 달라요` : ""}` : "";
    const bt = row.querySelector("[data-lsone]"); bt.textContent = ok && amt === 0 ? "0원으로 기록" : "가상 수수료에 기록";
    return { b: row.dataset.b, amount: ok ? amt : null, rate: rt, ok, np, noAmt: np && (blank || !(amt > 0)), kind: tagRow(row) };
  }

  function refreshBar(box) {
    const n = LS.sel.size; box.querySelector("#lsSelN").textContent = n; box.querySelector("#lsBulk").disabled = !n;
  }

  async function after(msg, ms) { await Promise.all([loadSettles(), loadBookings()]); drawSettle(); if (msg) toast(msg, ms); }
  const failText = res => res.filter(r => !r.ok).slice(0, 6).map(r => { const b = BOOKINGS.find(x => x.id === r.b); return `${b ? b.code : ""} ${REASON[r.reason] || r.reason}${r.msg ? " (" + r.msg + ")" : ""}`; }).join("\n");

  async function confirmMany(items, withPaid, skipNp, skipOther) {
    if (LS.busy) return; LS.busy = true;
    try {
      const call = (list, paid) => sb.rpc("settle_light_confirm_many", { p_items: list.map(x => ({ b: x.b, amount: x.amount, rate: x.rate })), p_paid: !!paid });
      const nz = items.filter(x => x.amount > 0), zr = items.filter(x => !(x.amount > 0));   // 0원은 입금 확인 없이 기록만 (서버: 수수료 0원은 입금 확인 불가)
      const rs = []; let r = { data: [] };
      if (nz.length) { r = await call(nz, withPaid); if (r.error) { dbErr(r.error, "간편 정산 확정"); return; } rs.push(...(r.data || [])); }
      if (zr.length) { const r0 = await call(zr, false); if (r0.error) { dbErr(r0.error, "간편 정산 확정"); await after(); return; } rs.push(...(r0.data || [])); }
      const res = rs, bad = res.filter(x => !x.ok), badIds = new Set(bad.map(x => x.b)), done = items.filter(x => !badIds.has(x.b));
      const nK = k => done.filter(x => x.kind === k).length, skipped = (skipNp || 0) + (skipOther || 0) + bad.length;   // 결과: 가정 · 직접 입력 · 메뉴 추정 · 건너뜀을 나눠서 알려 줘요
      items.forEach(x => LS.sel.delete(x.b));
      await after(`${done.length}건 가상 수수료에 기록했어요${withPaid ? " · 입금 확인까지" : ""} ✅ · 가정 ${nK("assume")}건 / 직접 입력 ${nK("manual")}건 / 메뉴 추정 ${nK("menu")}건 · 건너뜀 ${skipped}건${skipNp ? ` (메뉴 가격이 없어 금액이 비어 있던 ${skipNp}건 포함)` : ""}`, 7000);
      if (bad.length) alert("처리하지 못한 건이 있어요:\n" + failText(res));
    } finally { LS.busy = false; }
  }


  // 📊 계약했다면 벌었을 수수료 (가상 · 분석용) — 미입점 시기 방문만 · 화면에서만 계산 · 실제 매출 · 정산 · 대시보드 숫자에는 절대 안 섞여요
  // 결제 금액 정하는 순서: ① 확인됨(실제 금액) → ② 기록 예상(직원이 적은 금액 · 0원 포함 · 가상 금액 직접 수정 포함) → ③ 메뉴 추정(예약 가격 · 현재 가격표 × 인원)
  //   → ④ 가정(마사지 · 스파 업체만: 기준 메뉴 가격 × 인원) → ⑤ 금액 없음(합계에 안 넣고 건수만)
  // 예전에 0원으로 한꺼번에 정산 처리된 줄(금액 0 · 예상 아님)은 '안 적음'으로 보고 ② 이후로 자동 계산해요
  const menuOf = id => { const s = typeof shopById === "function" ? shopById(id) : null; return s && Array.isArray(s.menu) ? s.menu.filter(m => +m.price > 0) : []; };
  const isMs = id => { const s = typeof shopById === "function" ? shopById(id) : null; return !!s && (s.cat === "massage" || s.cat === "spa"); };   // 가정은 마사지 · 스파만 (의료 · 네일 · 헤어 · 피부는 금액 없음)
  const nmOf = m => (m && m.name && (m.name.ko || m.name.en || m.name.vi)) || "";
  // 기준 메뉴 (가정): 업체 편집에서 고른 메뉴 → '전신 마사지 60분' (한국어 · 영어 · 베트남어 이름 모두) → 60분 메뉴 중 가장 싼 것 → 없음 (마사지 · 스파 업체만 · 1/2 대표님 기준)
  const BODY_RE = /전신|full[\s-]*body|toàn\s*thân|toan\s*than/i, MASS_RE = /마사지|massage|mát\s*xa|mat\s*xa/i;
  const namesOf = m => [m && m.name && m.name.ko, m && m.name && m.name.en, m && m.name && m.name.vi].filter(Boolean).map(String);
  const is60 = m => +m.min === 60 || (!(+m.min > 0) && namesOf(m).some(x => /(^|[^\d])60\s*(분|min|phút|')/i.test(x)));
  function baseMenuOf(id) {
    const ms = menuOf(id); if (!ms.length) return null;
    const cheap = a => a.slice().sort((x, y) => x.price - y.price)[0];
    const c = typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract, want = c && String(c.baseMenu || "").trim().toLowerCase();
    if (want) { const h = ms.find(m => namesOf(m).some(x => x.trim().toLowerCase() === want)); if (h) return { m: h, tag: "기준 메뉴" }; }
    const m60 = ms.filter(is60);
    const body = m60.filter(m => namesOf(m).some(x => BODY_RE.test(x)) && namesOf(m).some(x => MASS_RE.test(x)));
    if (body.length) return { m: cheap(body), tag: "전신 60분" };
    if (m60.length) return { m: cheap(m60), tag: "60분 최저가" };
    return null;
  }
  // (진단용) 예전 기준: 고른 메뉴 → 90분 마사지 → 가장 싼 마사지
  function baseMenuOld(id) {
    const ms = menuOf(id); if (!ms.length) return null;
    const c = typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract, want = c && String(c.baseMenu || "").trim().toLowerCase();
    if (want) { const h = ms.find(m => [m.name && m.name.ko, m.name && m.name.en, m.name && m.name.vi].some(x => x && String(x).trim().toLowerCase() === want)); if (h) return h; }
    const mm = ms.filter(m => /마사지|massage/i.test((m.name && (m.name.ko || m.name.en)) || "")), pool = mm.length ? mm : ms;
    const n90 = pool.filter(m => +m.min === 90); if (n90.length) return n90.sort((x, y) => x.price - y.price)[0];
    return pool.slice().sort((x, y) => x.price - y.price)[0];
  }
  function estAmt(b) {
    const ov = LS.virt[b.id]; if (ov != null && ov !== "") return { amt: +ov, src: "기록 예상 · 직접 수정", kind: "sure", rank: 2 };
    const pa = b.paid_amount == null || b.paid_amount === "" ? null : +b.paid_amount, est = typeof isEst === "function" && isEst(b);
    if (pa > 0) { if (!est) return { amt: pa, src: "확인됨", kind: "sure", rank: 1 }; const m = menuEst(b), as = m.kind === "assume" && Math.round(m.amt) === Math.round(pa);   // 가정 값을 그대로 기록한 건은 '가정 값' 표시가 남아 업체 확인 금액과 구분돼요 (합계 · 분류는 그대로)
      return { amt: pa, src: as ? "기록 예상 · 가정 값" : "기록 예상", kind: "sure", rank: 2, assumed: as }; }
    if (pa === 0 && est) return { amt: 0, src: "0원 확인", kind: "sure", rank: 2 };
    return menuEst(b);
  }
  // 메뉴 기준 추정 (예약 가격 → 현재 가격표 → 가정 → 금액 없음) — 기록 · 직접 수정 값은 보지 않아요 (estAmt 의 ③ 이후 그대로)
  function menuEst(b) {
    const ppl = Math.max(1, +b.people || 1);
    if (+b.list_price > 0) return { amt: +b.list_price, src: "메뉴 추정 · 예약 가격", kind: "sure", rank: 3 };
    if (+b.unit_price > 0) return { amt: +b.unit_price * ppl, src: "메뉴 추정 · 예약 가격", kind: "sure", rank: 3 };
    const ms = menuOf(b.shop_id);
    const nm = String(b.menu_name || "").replace(/\s*외\s*\d+종.*$/, "").trim().toLowerCase();
    const hit = nm && ms.find(m => [m.name && m.name.ko, m.name && m.name.en, m.name && m.name.vi].some(x => x && String(x).trim().toLowerCase() === nm));
    if (hit) return { amt: +hit.price * ppl, src: "메뉴 추정 · 현재 가격표", kind: "sure", rank: 3, cur: true };
    if (isMs(b.shop_id)) { const base = baseMenuOf(b.shop_id); if (base) return { amt: +base.m.price * ppl, src: "가정 · " + base.tag + " · " + nmOf(base.m), tag: "가정 · " + base.tag, kind: "assume", rank: 4 }; }
    return { amt: null, src: "금액 없음", kind: "none", rank: 5 };
  }
  // 가상(미입점 시기) 방문인가 — admin.js lightOf 와 한 기준: 방문 일시 < 수수료 적용 시작 일시 (시작 일시가 없거나 방문 시각을 읽을 수 없으면 가상 · 업체 ID 없는 예약은 분류 안 함)
  const isVirt = b => !!b && !!b.shop_id && typeof lightOf === "function" && lightOf(b.shop_id, b.visit_date, b.visit_time || "") === true;
  // 예전에 0원으로 한꺼번에 정산 처리된 줄 (금액 0 · 예상으로 기록한 게 아님)
  const old0 = b => b.status === "settled" && b.paid_amount != null && +b.paid_amount === 0 && !(typeof isEst === "function" && isEst(b));
  const testShop = id => { try { return !!(id && typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].is_test); } catch (e) { return false; } };   // 🧪 테스트 업체는 통계에서 빼요 (테스트 예약은 BOOKINGS 에 없어요)
  function virtData(m) {
    const all = BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && isVirt(b) && !testShop(b.shop_id) && (!m || (b.visit_date || "").slice(0, 7) === m));
    const g = {}, tot = { n: 0, none: 0, nA: 0, sure: 0, assume: 0, vSure: 0, vAssume: 0, old0: 0, o0s: 0, o0a: 0, o0n: 0 };
    all.forEach(b => {
      const e = estAmt(b), k = (b.shop_id || "-") + "|" + (b.visit_date || "").slice(0, 7), rt = rateFor(b);
      const o = g[k] = g[k] || { shop: b.shop_id, name: shopName(b), month: (b.visit_date || "").slice(0, 7), n: 0, none: 0, nA: 0, sure: 0, assume: 0, vSure: 0, vAssume: 0, rts: new Set(), list: [] };
      const v = e.amt == null ? 0 : Math.round(e.amt * rt / 100);
      o.n++; o.rts.add(rt);
      if (e.kind === "none") o.none++; else if (e.kind === "assume") { o.nA++; o.assume += e.amt; o.vAssume += v; } else { o.sure += e.amt; o.vSure += v; }
      o.list.push({ b, e, rt, v });
      tot.n++; if (e.kind === "none") tot.none++; else if (e.kind === "assume") { tot.nA++; tot.assume += e.amt; tot.vAssume += v; } else { tot.sure += e.amt; tot.vSure += v; }
      if (old0(b)) { tot.old0++; if (e.kind === "none") tot.o0n++; else if (e.kind === "assume") tot.o0a++; else tot.o0s++; }
    });
    return { groups: Object.values(g).sort((x, y) => y.month.localeCompare(x.month) || x.name.localeCompare(y.name)), tot };
  }
  // ===== 정산 요약 (3단계): 월 선택 + 한 줄 요약 + 카드 3개 + 탭 3개 [입점 업체 / 미입점 · 가상 / 확인 필요] · 건별 줄은 업체 줄을 눌러 펼쳐요 · 화면에서만 계산해요 =====
  const SM = { tab: "real", open: new Set(), all: false, month: null, city: "" };   // all: 정산 요약을 전체 기간으로 보기
  const mOf = b => (b.visit_date || "").slice(0, 7);
  const noAmt = b => b.paid_amount == null || b.paid_amount === "" || (+b.paid_amount === 0 && !(typeof isEst === "function" && isEst(b)));   // 입점 시기인데 금액을 안 적은 건 (예전 0원 처리 포함)
  const stOf = id => (typeof ctState === "function" ? ctState(id) : null);
  function monthParts(m) {
    const all = BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && b.shop_id && (!m || mOf(b) === m));
    const virt = all.filter(b => isVirt(b));
    const chk = all.filter(b => !virt.includes(b) && (() => { const st = stOf(b.shop_id); return st && st.k === "check"; })());
    const rest = all.filter(b => !chk.includes(b) && !virt.includes(b));
    return { all, chk, virt, real: rest.filter(b => !noAmt(b)), noamt: rest.filter(noAmt) };
  }
  const code4 = b => String(b.code || "").slice(-4);
  function bRow(b, amt, fee, tag) {   // 건별 줄: 방문일 · 시간 · 업체 · 손님 · 인원 · 메뉴 · 예약번호 뒷자리 · 금액(출처) · 수수료
    return `<div class="sm-r" data-sbk="${b.id}" tabindex="0" role="link" aria-label="예약 상세 열기"><span class="c-d"><b>${esc((b.visit_date || "").slice(5))}</b> <small>${esc((b.visit_time || "").slice(0, 5))}</small></span><span class="c-s">${esc(shopName(b))}</span><span class="c-g">${esc(b.customer_name || "-")}</span><span class="c-p">${+b.people || 1}명</span><span class="c-m">${esc(b.menu_name || "-")}</span><span class="c-c">#${esc(code4(b))}${tag || ""}</span><span class="c-a">${amt}</span><span class="c-f">${fee}</span></div>`;
  }
  const rowsHead = `<div class="sm-h"><span class="c-d">방문일</span><span class="c-s">업체</span><span class="c-g">손님</span><span class="c-p">인원</span><span class="c-m">메뉴</span><span class="c-c">예약</span><span class="c-a">금액 · 출처</span><span class="c-f">수수료</span></div>`;
  const grp = (key, head, rows) => { const o = SM.open.has(key); return `<div class="sm-grp${o ? " open" : ""}"><button class="sm-gh" data-sg="${esc(key)}" aria-expanded="${o}">${head}<i aria-hidden="true">${o ? "▾" : "▸"}</i></button>${o ? `<div class="sm-rows">${rowsHead}${rows}</div>` : ""}</div>`; };
  function realTab(list) {
    if (!list.length) return `<div class="todo"><div class="empty">이 달 입점 시기 방문(금액 입력됨)이 없어요.</div></div>`;
    const by = {}; list.forEach(b => (by[b.shop_id] = by[b.shop_id] || []).push(b));
    const allFee = list.reduce((s, b) => s + (+b.commission || 0), 0);
    const realTot = `<div class="sm-sr sm-tot sm-rtot"><span>합계 · ${list.length}건</span><span>실제 수수료 ${vnd(allFee)}${won(allFee)}</span></div>`;
    return Object.entries(by).sort((x, y) => shopName(x[1][0]).localeCompare(shopName(y[1][0]))).map(([id, arr]) => {
      const paid = arr.reduce((t, b) => t + (+b.paid_amount || 0), 0), fee = arr.reduce((t, b) => t + (+b.commission || 0), 0), rt = (typeof rateOf === "function" ? +rateOf(id) || 0 : 0);
      const sets = arr.filter(b => b.status === "settled").length, bil = arr.filter(b => b.settlement_id && b.status !== "settled").length;
      const st = sets === arr.length ? `<span class="st settled">입금 완료</span>` : bil ? `<span class="st requested">입금 대기</span>` : sets ? `<span class="st requested">일부 입금</span>` : `<span class="st visited">정산 전</span>`;
      return grp("r|" + id, `<span class="g-n"><b>${esc(shopName(arr[0]))}</b>${typeof cgTagS === "function" ? cgTagS(id) : ""}</span><span class="g-v">${arr.length}건</span><span class="g-v">매출 ${vnd(paid)}</span><span class="g-v">${rt ? rt + "%" : "율 미정"}</span><span class="g-v"><b>${vnd(fee)}</b></span><span class="g-v">${st}</span>`,
        arr.sort((x, y) => (x.visit_date || "").localeCompare(y.visit_date || "")).map(b => bRow(b, `${vnd(b.paid_amount)} <small class="vr-src">${typeof isEst === "function" && isEst(b) ? "기록 예상" : "확인됨"}</small>`, vnd(b.commission))).join(""));
    }).join("") + realTot;
  }
  // 업체의 도시 (업체 편집의 '지역' 값 · 없으면 '도시 없음')
  const cityId = id => { const s = id && typeof shopById === "function" ? shopById(id) : null; return (s && s.city) || ""; };
  const cityNm = c => { const x = c && typeof CITIES !== "undefined" ? CITIES.find(y => y.id === c) : null; return x ? x.name.ko : (c || "도시 없음"); };
  // 정산 요약 · 대시보드 · 월별이 함께 쓰는 '가상 수수료' 한 기준 (virtData · isVirt · estAmt) — 계약 정보를 아직 못 읽었으면 null
  function virtStat(m) {
    if (typeof CT_OK === "undefined" || CT_OK === null || !LS.ready) return null;
    const t = virtData(m).tot; return { n: t.n, lo: t.vSure, hi: t.vSure + t.vAssume, none: t.none, nA: t.nA };
  }
  async function virtEnsure() {
    if (LS.ready) return;
    if (typeof CT_OK !== "undefined" && CT_OK === null && typeof ctLoad === "function") { try { await ctLoad(); } catch (e) { /* 못 읽으면 계속 */ } }
    const ids = [...new Set(BOOKINGS.filter(b => b.shop_id && (b.status === "visited" || b.status === "settled")).map(b => b.shop_id))];
    try { await Promise.all([loadRate(), loadVirt(), typeof hydrateMany === "function" ? hydrateMany(ids) : null]); } catch (e) { /* 읽은 만큼만 */ }
    LS.ready = true;
  }
  // 정산서 표에서 빠진 옛 0원 처리 · 계약 전 입금 완료 줄 (기록은 그대로 · 되돌리기는 여기서)
  function old0Area(m) {
    const list = typeof window.settleOldRows === "function" ? window.settleOldRows().filter(x => !m || x.month === m) : [];
    if (!list.length) return "";
    const kind = x => { const z = typeof zeroInfo === "function" ? zeroInfo(x) : null; return z ? (z.k === "post" ? "0원 · 입점 시기 금액 안 적음" : "예전 0원 처리") : "계약 전 입금 완료 기록"; };
    return `<details class="old0-det"><summary><b>옛 0원 처리 기록</b> <small class="hint">${list.length}건 · 정산서 표에서 옮겨 왔어요 · 기록은 그대로예요</small></summary><div class="tscroll"><table class="t"><thead><tr><th>정산 월</th><th>업체</th><th class="num">건수</th><th>구분</th><th></th></tr></thead><tbody>${list.map(x => `<tr><td>${esc(monthKo(x.month))}</td><td><b>${esc(x.shop_name || x.shop_id || "")}</b></td><td class="num">${x.booking_count}</td><td>${kind(x)}</td><td class="num"><button class="btn sm" data-lsold="${x.id}">${typeof zeroInfo === "function" && zeroInfo(x) ? "0원 처리 되돌리기" : "입금 취소"}</button></td></tr>`).join("")}</tbody></table></div></details>`;
  }
  function virtTab(m) {
    const { groups: all, tot: tot0 } = virtData(m);
    const cities = [...new Set(all.map(o => cityId(o.shop)))].sort((a, b) => { const ia = typeof CITIES !== "undefined" ? CITIES.findIndex(c => c.id === a) : -1, ib = typeof CITIES !== "undefined" ? CITIES.findIndex(c => c.id === b) : -1; return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
    if (SM.city && !cities.includes(SM.city)) SM.city = "";
    const groups = SM.city ? all.filter(o => cityId(o.shop) === SM.city) : all;
    const tot = groups.reduce((t, o) => { t.n += o.n; t.vSure += o.vSure; t.vAssume += o.vAssume; t.none += o.none; t.nA += o.nA; return t; }, { n: 0, vSure: 0, vAssume: 0, none: 0, nA: 0, old0: tot0.old0, o0s: tot0.o0s, o0a: tot0.o0a, o0n: tot0.o0n });
    const rng = (a, b) => `${vnd(a)}${b > a ? ` <span class="vr-as">~ ${vnd(b)}</span>` : ""}`;
    const pick = `<div class="sm-top"><label>도시 <select id="smCity" aria-label="도시 고르기"><option value="">전체</option>${cities.map(c => `<option value="${esc(c)}" ${SM.city === c ? "selected" : ""}>${esc(cityNm(c))}</option>`).join("")}</select></label><span class="hint">가상 수수료 ${rng(tot.vSure, tot.vSure + tot.vAssume)}${won(tot.vSure, tot.vSure + tot.vAssume)} · ${tot.n}건${tot.none ? ` · 금액 없음 ${tot.none}건` : ""}</span></div>`;
    const cityRows = !SM.city && cities.length > 1 ? `<div class="sm-sub"><b>도시별</b>${cities.map(c => { const g = all.filter(o => cityId(o.shop) === c), n = g.reduce((t, o) => t + o.n, 0), lo = g.reduce((t, o) => t + o.vSure, 0), hi = lo + g.reduce((t, o) => t + o.vAssume, 0); return `<div class="sm-sr"><span>${esc(cityNm(c))}</span><span>${n}건</span><span>${rng(lo, hi)}</span></div>`; }).join("")}</div>` : "";
    let monthRows = "";
    if (!m) {   // 전체 기간: 월별 한 줄 표 (업체 × 월 묶음을 월로 다시 합쳐요)
      const by = {}; groups.forEach(o => { const x = by[o.month] = by[o.month] || { n: 0, lo: 0, hi: 0 }; x.n += o.n; x.lo += o.vSure; x.hi += o.vSure + o.vAssume; });
      const ms = Object.keys(by).sort().reverse();
      if (ms.length) monthRows = `<div class="sm-sub"><b>월별</b><div class="sm-sr sm-sh"><span>월</span><span>건수</span><span>가상 수수료</span></div>${ms.map(k => `<div class="sm-sr"><span>${esc(k)}</span><span>${by[k].n}건</span><span>${rng(by[k].lo, by[k].hi)}</span></div>`).join("")}<div class="sm-sr sm-tot"><span>합계</span><span>${tot.n}건</span><span>${rng(tot.vSure, tot.vSure + tot.vAssume)}${won(tot.vSure, tot.vSure + tot.vAssume)}</span></div></div>`;
    }
    if (!groups.length) return pick + `<div class="todo"><div class="empty">${SM.city ? "이 도시의 " : "이 달 "}미입점 시기 방문이 없어요.</div></div>` + old0Area(m);
    const srcCls = e => e.kind === "assume" ? "vr-src as" : e.kind === "none" ? "vr-src no" : "vr-src";
    return pick + cityRows + monthRows + `<p class="hint">미입점 시기 방문을 ‘입점했다면’ 기준으로 계산한 참고 숫자예요 (가상 · 분석용 · 정산 · 입금과 무관해요). 수수료율은 예약 → 업체 → 기본 수수료율 순서예요.${tot.old0 ? ` <b>예전 0원 처리 ${tot.old0}건 · 자동 계산됨</b> (확실 ${tot.o0s} · 가정 ${tot.o0a} · 금액 없음 ${tot.o0n}) — 실제 금액을 아는 건 줄 끝 [금액 수정]으로 고쳐요.` : ""}</p>` +
      groups.map(o => grp("v|" + o.shop, `<span class="g-n"><b>${esc(o.name)}</b>${typeof cgTagS === "function" ? cgTagS(o.shop) : ""}<small class="hint">${startDateOf(o.shop) ? "입점 " + esc(startDateOf(o.shop)) : "입점일 없음"}</small></span><span class="g-v">${o.n}건</span><span class="g-v">확실 ${vnd(o.sure)}</span><span class="g-v vr-as">${o.nA ? "가정 " + vnd(o.assume) : "가정 -"}</span><span class="g-v"><b>${vnd(o.vSure)}</b>${o.nA ? ` <span class="vr-as">~ ${vnd(o.vSure + o.vAssume)}</span>` : ""}</span><span class="g-v">${o.none ? `금액 없음 ${o.none}건` : ""}</span>`,
        o.list.slice().sort((x, y) => (x.b.visit_date || "").localeCompare(y.b.visit_date || "")).map(x => bRow(x.b, x.e.amt == null ? `<span class="vr-src no" title="금액 없음 · 계산에 안 넣어요">금액 없음</span>` : `${vnd(x.e.amt)} <span class="src-i ${x.e.kind === "assume" || x.e.assumed ? "as" : ""}" tabindex="0" title="${esc(x.e.src + (old0(x.b) ? " · 예전 0원 처리된 예약" : ""))}" aria-label="금액 출처: ${esc(x.e.src)}">ⓘ</span>`, (x.e.amt == null ? "-" : vnd(x.v)) + ` <button class="btn sm" data-vset="${x.b.id}">금액 수정</button>${cancelBtn(x.b)}${recalcBtn(x.b)}${LS.virt[x.b.id] != null ? ` <button class="btn sm" data-vclr="${x.b.id}">↩</button>` : ""}`, `<span class="vtag" title="${esc(vTip(x.b))}">가상</span>`)).join(""))).join("") + old0Area(m);
  }
  // 입점 시기 · 금액 안 적음: 계산한 예상 금액(③ 메뉴 추정만)을 미리 채워 보여 주고, 직원이 확인한 뒤 [이 금액으로 저장]을 눌러야 확정돼요 (자동 확정 없음 · ④ 가정은 채우지 않아요)
  function fixRow(b) {
    const e = estAmt(b), rt = rateFor(b), pre = e.kind === "sure" && e.amt > 0 ? e.amt : "";
    const hint = e.kind === "sure" ? `예상 ${vnd(e.amt)} · ${esc(e.src)}${e.cur ? " ※ 예약에 저장된 가격이 없어 지금 가격표로 계산했어요 · 예약 당시 가격과 다를 수 있어요" : ""}` : e.kind === "assume" ? `가정 ${vnd(e.amt)} (${esc(e.src)}) · 가정은 채우지 않았어요 — 실제 금액을 확인해서 넣어 주세요` : "가격을 알 수 없어요 — 실제 금액을 확인해서 넣어 주세요";
    return `<div class="sm-fix" data-fixb="${b.id}"><label>실제 결제 금액 ₫<input class="fx-amt" inputmode="numeric" value="${pre === "" ? "" : fmt(pre)}" placeholder="금액 입력"></label><label>수수료율 %<input class="fx-rt" inputmode="decimal" value="${rt || ""}" placeholder="%"></label><button class="btn sm main" data-fixsave="${b.id}">이 금액으로 저장</button><small class="hint">${hint}${b.status === "settled" ? " · 저장하면 예전 0원 줄은 ‘취소됨’으로 남고 예약이 ‘건별 정산’ 입금 대기로 돌아와요" : ""}</small><small class="ls-err" role="alert"></small></div>`;
  }
  function chkTab(parts) {
    const cs = shops.map(sh => ({ sh, st: stOf(sh.id) })).filter(x => x.st && x.st.k === "check");
    const n = cs.length + parts.noamt.length + parts.chk.length;
    if (!n) return `<div class="todo"><div class="empty">확인할 것이 없어요 👍</div></div>`;
    return `<p class="hint">자동으로 정산 · 가상 어느 쪽에도 넣지 않은 것들이에요. 확인하고 입점일 · 수수료율 · 금액을 채우면 자리를 찾아가요.</p>` +
      (cs.length ? `<div class="sm-box"><b>⚠ ‘계약됨’ 표시가 있는데 수수료율이 미정이거나 입점일이 없는 업체 ${cs.length}곳</b><ul>${cs.map(x => `<li>${esc(x.sh.name.ko)} <span class="hint">${esc(x.st.why)}</span></li>`).join("")}</ul><small class="hint">업체 편집 → 💼 계약·정산에서 입점일과 수수료율을 확인해 주세요 (계약 전이었을 수 있어요).</small></div>` : "") +
      (parts.noamt.length ? `<div class="sm-box"><b>입점 시기 · 금액 안 적음 ${parts.noamt.length}건</b> <span class="hint">(예전 0원 처리 포함 · 가상으로 넘기지 않아요 · 줄을 눌러 예약에서 금액을 확인해 주세요)</span>${rowsHead}${parts.noamt.sort((x, y) => (x.visit_date || "").localeCompare(y.visit_date || "")).map(b => bRow(b, `<span class="vr-src as">금액 안 적음</span>`, "-") + fixRow(b)).join("")}</div>` : "") +
      (parts.chk.length ? `<div class="sm-box"><b>⚠ 확인 필요 업체의 방문 ${parts.chk.length}건</b> <span class="hint">(이 달)</span>${rowsHead}${parts.chk.map(b => bRow(b, noAmt(b) ? `<span class="vr-src as">금액 안 적음</span>` : vnd(b.paid_amount), noAmt(b) ? "-" : vnd(b.commission))).join("")}</div>` : "");
  }
  function summaryHtml() {
    const cur = SM.month || (typeof vnMonth === "function" ? vnMonth() : "");   // 요약은 정산서 월과 따로 · 처음에는 이번 달
    const m = SM.all ? "" : cur;   // "" = 전체 기간
    const months = [...new Set([cur, ...BOOKINGS.map(mOf).filter(Boolean)])].sort().reverse();
    const parts = monthParts(m), vd = virtData(m).tot;
    const realFee = parts.real.reduce((t, b) => t + (+b.commission || 0), 0), lo = vd.vSure, hi = vd.vSure + vd.vAssume;
    const realPaid = parts.real.filter(b => b.status === "settled").reduce((t, b) => t + (+b.commission || 0), 0), nPaid = parts.real.filter(b => b.status === "settled").length;
    // 입점 시기인데 금액을 아직 안 적은 건 — 예상 금액 × 수수료율로 미리 세어 봐요 (확정 전 · 화면 전용 · 확실 / 가정 분리)
    const est = { n: 0, nA: 0, none: 0, sure: 0, assume: 0 };
    parts.noamt.forEach(b => { const e = estAmt(b); if (e.amt == null || !(e.amt > 0)) { est.none++; return; } const v = Math.round(e.amt * rateFor(b) / 100); if (e.kind === "assume") { est.nA++; est.assume += v; } else { est.n++; est.sure += v; } });
    const eLo = est.sure, eHi = est.sure + est.assume;
    const nChk = shops.filter(sh => { const st = stOf(sh.id); return st && st.k === "check"; }).length + parts.noamt.length + parts.chk.length;
    const tabBtn = (k, t, n) => `<button class="sm-tab${SM.tab === k ? " on" : ""}" data-stab="${k}" role="tab" aria-selected="${SM.tab === k}">${t}${n != null ? ` <em>${n}</em>` : ""}</button>`;
    return `<div class="stl" id="stlSum"><div class="stl-top"><h2 class="sec">💰 정산 요약</h2><select class="month-pick" id="stlMonth" aria-label="월 선택"><option value="all" ${SM.all ? "selected" : ""}>전체 기간</option>${months.map(x => `<option value="${x}" ${!SM.all && x === cur ? "selected" : ""}>${monthKo(x)}</option>`).join("")}</select></div>
      <p class="stl-line">방문 완료 <b>${parts.all.length}건</b> · 실제 수수료 <b>${vnd(realFee)}</b> · 금액 미확정 예상 <b class="vr-es">${vnd(eLo)}${eHi > eLo ? " ~ " + vnd(eHi) : ""}</b> · 입점했다면 추가로 <b class="vr-pp">${vnd(lo)}${hi > lo ? " ~ " + vnd(hi) : ""}</b> · 금액 없음 <b>${vd.none + parts.noamt.length}건</b></p>${KW.r > 0 && (realFee || eHi || hi) ? `<p class="stl-won">${[realFee ? "실제 " + won(realFee) : "", eHi ? "예상 " + won(eLo, eHi) : "", hi ? "가상 " + won(lo, hi) : ""].filter(Boolean).join(" · ")}</p>` : ""}
      <div class="stl-cards"><div class="stl-c real"><small>실제 수수료 <em>입점 시기</em></small><b>${vnd(realFee)}</b>${won(realFee)}<span>${parts.real.length}건 · 입금 완료 ${nPaid}건 ${vnd(realPaid)}${parts.real.length > nPaid ? ` · 입금 전 ${parts.real.length - nPaid}건 ${vnd(realFee - realPaid)}` : ""}</span></div>
        <div class="stl-c est"><small>금액 미확정 예상 <em>(계약 업체)</em></small><b>${vnd(eLo)}${eHi > eLo ? `<span class="vr-as"> ~ ${vnd(eHi)}</span>` : ""}</b>${won(eLo, eHi)}<span>${est.n + est.nA}건${est.nA ? ` · 가정 ${est.nA}건` : ""}${est.none ? ` · 금액 없음 ${est.none}건` : ""} · ⚠ 확인 필요 탭에서 금액을 확정하면 실제로 바뀌어요</span></div>
        <div class="stl-c virt"><small>가상 수수료 <em>미입점 시기 · 분석용</em></small><b>${vnd(lo)}${hi > lo ? `<span class="vr-as"> ~ ${vnd(hi)}</span>` : ""}</b>${won(lo, hi)}<span>${vd.n}건${vd.nA ? ` · 가정 ${vd.nA}건` : ""}${vd.none ? ` · 금액 없음 ${vd.none}건` : ""}</span></div>
        <div class="stl-c all"><small>합계 <em>전부 입점했다면</em></small><b>${vnd(realFee + eLo + lo)}${eHi + hi > eLo + lo ? ` ~ ${vnd(realFee + eHi + hi)}` : ""}</b>${won(realFee + eLo + lo, realFee + eHi + hi)}<span>실제 + 예상 + 가상 · 정산 · 매출에는 안 들어가요</span></div></div>
      ${wonNote()}<div class="sm-tabs" role="tablist">${tabBtn("real", "입점 업체", parts.real.length)}${tabBtn("virt", "미입점 · 가상", vd.n + vd.none)}${tabBtn("chk", "⚠ 확인 필요", nChk)}</div>
      <div class="sm-body">${SM.tab === "virt" ? virtTab(m) : SM.tab === "chk" ? chkTab(parts) : realTab(parts.real)}</div></div>`;
  }
  async function loadVirt() {
    try { const r = await fetchAll(() => sb.from("settle_virtual").select("booking_id,amount").order("booking_id")); LS.virt = {}; (r.data || r || []).forEach(x => { if (x && x.booking_id) LS.virt[x.booking_id] = +x.amount; }); LS.virtOk = !(r && r.error); } catch (e) { LS.virtOk = false; }
  }

  async function mount() {
    const tab = document.getElementById("tab-settle"); if (!tab || (typeof IS_FIELD === "function" && IS_FIELD())) return;
    let box = document.getElementById("lsBox");
    if (!box) { box = document.createElement("div"); box.id = "lsBox"; tab.insertBefore(box, tab.firstChild); }
    if (CT_OK === null) { box.innerHTML = `<h2 class="sec">🧾 미입점 정산</h2><p class="hint">계약 정보를 불러오는 중…</p>`; return; }
    try { const ids = [...new Set(BOOKINGS.filter(b => b.shop_id && isVirt(b)).map(b => b.shop_id))]; await Promise.all([loadRate(), loadVirt(), window.sreqLoad ? window.sreqLoad() : null, typeof hydrateMany === "function" ? hydrateMany(ids) : null]); } catch (e) { /* 요청 표를 못 읽어도 계속 */ }
    if (!document.body.contains(box)) return;
    const { wait, pay, zero } = rows(), openL = (window.sreqOpenList ? window.sreqOpenList() : []).filter(r => lightOf(r.shop_id) === true && r.state === "requested" && r.shop_amount == null);
    LS.sel = new Set([...LS.sel].filter(id => wait.some(b => b.id === id)));
    box.innerHTML = `${summaryHtml()}<h2 class="sec">🧾 미입점 금액 기록 <small>미입점 시기 방문 · 금액을 한 번 기록하면 가상 수수료에 반영돼요 (정산 · 입금과 무관) · 기록 대기 ${wait.length}건${pay.length + zero.length ? ` · 기록 완료 ${pay.length + zero.length}건은 ‘미입점 · 가상’ 탭에서 보고 취소해요` : ""}</small></h2>
      <p class="hint ls-note">기록하지 않아도 가상 수수료에는 이미 들어가 있어요 (메뉴 추정 · 메뉴가 없으면 가정: 전신 마사지 60분 → 60분 최저가 메뉴). 가정 값을 기록하면 ‘가정 값’ 표시가 남아 업체 확인 금액과 구분돼요.</p>
      <div class="ls-top"><label>기본 수수료율 <input id="lsRate" inputmode="decimal" value="${LS.rate}" style="width:64px"> %</label><button class="btn sm" id="lsRateSave">저장</button>
        <span class="hint">예약에 수수료율이 없고 업체에도 없을 때 쓰는 값이에요 (업체별 수수료율이 있으면 그게 먼저예요)</span></div>
      ${openL.length ? `<div class="notice warn" style="margin:8px 0"><span class="grow">미입점 업체인데 <b>업체 금액 요청이 열려 있는 건 ${openL.length}건</b> 있어요 (업체가 아직 금액을 안 넣은 건). 간편 목록으로 옮기면 그 요청은 닫혀요 (예약 상태는 그대로 · 이력 남음).</span><button class="btn sm" id="lsAdopt">간편 목록으로 옮기기</button></div>` : ""}
      ${wait.length ? `<div class="ls-bar"><label><input type="checkbox" id="lsAll"> 전체 고르기</label><span><b id="lsSelN">0</b>건 고름</span>
        <button class="btn sm main" id="lsBulk" disabled>고른 건 가상 수수료에 기록</button></div>
        <div class="each-list">${wait.map(waitRow).join("")}</div>` : `<div class="todo"><div class="empty">기록을 기다리는 미입점 방문 완료 예약이 없어요.</div></div>`}
      <p class="hint" style="margin:6px 0 20px">미입점 업체에는 금액 요청 · 재알림이 가지 않아요. 기록한 금액은 가상 수수료(금액 × 수수료율)의 ‘확실한 금액’이 되고, 입금 확인 · 정산서 · 받을 수수료에는 들어가지 않아요. 방문일이 업체 입점일보다 뒤인 건은 실제 정산 흐름이에요 (업체가 나중에 계약해도 계약 전 방문은 계속 가상이에요).</p>`;
    box.querySelectorAll(".ls-row[data-exp]").forEach(r => { calc(r); });
    refreshBar(box);
    box.oninput = e => { const r = e.target.closest(".ls-row[data-exp]"); if (r && /ls-amt|ls-rt/.test(e.target.className)) { calc(r); const er = r.querySelector(".ls-err"); if (er) er.textContent = ""; r.querySelectorAll("[aria-invalid]").forEach(i => i.removeAttribute("aria-invalid")); } };
    box.onkeydown = e => { const rw = e.target.closest && e.target.closest("[data-sbk]"); if (rw && (e.key === "Enter" || e.key === " ") && e.target === rw) { e.preventDefault(); openBooking(rw.dataset.sbk); } };
    box.oninput = e => { const t = e.target; if (t && t.classList && t.classList.contains("ls-amt")) tagRow(t.closest(".ls-row")); };
    box.onchange = e => {
      const t = e.target;
      if (t.id === "smCity") { SM.city = t.value; mount(); return; }
      if (t.id === "stlMonth") { if (t.value === "all") SM.all = true; else { SM.all = false; SM.month = t.value; } mount(); return; }
      if (t.dataset.lsck) { t.checked ? LS.sel.add(t.dataset.lsck) : LS.sel.delete(t.dataset.lsck); refreshBar(box); }
      if (t.id === "lsAll") { box.querySelectorAll("[data-lsck]").forEach(c => { c.checked = t.checked; t.checked ? LS.sel.add(c.dataset.lsck) : LS.sel.delete(c.dataset.lsck); }); refreshBar(box); }
      if (t.id === "lsPaid") LS.paid = t.checked;
    };
    box.onclick = async e => {
      const rw = e.target.closest("[data-sbk]"); if (rw && !e.target.closest("button")) { openBooking(rw.dataset.sbk); return; }
      const t = e.target.closest("button"); if (!t) return;
      if (t.dataset.stab) { SM.tab = t.dataset.stab; mount(); return; }
      if (t.dataset.sg) { SM.open.has(t.dataset.sg) ? SM.open.delete(t.dataset.sg) : SM.open.add(t.dataset.sg); mount(); return; }
      if (t.id === "lsRateSave") { const v = num(box.querySelector("#lsRate").value); if (!(v >= 0 && v <= 100)) { toast("0~100 사이로 넣어 주세요"); return; }
        const r = await sb.from("settings").upsert({ key: "default_commission_rate", value: v }); if (r.error) { dbErr(r.error, "기본 수수료율 저장"); return; } LS.rate = v; toast("기본 수수료율을 저장했어요"); mount(); return; }
      if (t.id === "lsAdopt") { confirmBox(`업체 금액 요청 ${openL.length}건을 닫고 간편 목록으로 옮길까요?`, async () => { const r = await sb.rpc("settle_light_adopt_open"); if (r.error) { dbErr(r.error, "옮기기"); return; } if (window.sreqMount) { /* 요청 표 새로 */ await window.sreqLoad(); } await after(`${r.data}건을 간편 목록으로 옮겼어요`); }, "업체가 이미 금액을 보낸 요청은 건드리지 않아요. 예약 상태는 그대로예요.", "옮기기", false); return; }
      if (t.dataset.lsone) { const row = t.closest(".ls-row"), c = calc(row), b = BOOKINGS.find(x => x.id === c.b); if (!b) return;
        if (!c.ok) {   // 저장하지 않고 입력 칸 아래에 이유를 보여 줘요
          const ai = row.querySelector(".ls-amt"), ri = row.querySelector(".ls-rt"), a = num(ai.value), r = rateNum(ri.value), badAmt = !(ai.value.trim() !== "" && isFinite(a) && (c.np ? a > 0 : a >= 0)), bad = badAmt ? ai : ri;
          row.querySelector(".ls-err").textContent = badAmt ? (c.np ? "메뉴 가격이 없어요 · 실제 금액을 직접 넣어 주세요 (0원으로는 기록할 수 없어요)" : "예상 금액을 입력해 주세요 (0원이면 0 을 넣어요)") : "수수료율은 0~100 사이로 넣어 주세요";
          ai.setAttribute("aria-invalid", badAmt ? "true" : "false"); ri.setAttribute("aria-invalid", badAmt || (isFinite(r) && r >= 0 && r <= 100) ? "false" : "true"); bad.focus(); return; }
        const paid = false; confirmBox(c.amount === 0 ? `${shopName(b)} · ${b.code} 결제 0원 · 수수료 ${vnd(0)} 으로 기록할까요?` : `${shopName(b)} · ${b.code} 결제 ${vnd(c.amount)} · 수수료 ${c.rate}% = ${vnd(Math.round(c.amount * c.rate / 100))} 가상 수수료에 기록할까요?`, () => confirmMany([c], false, 0, 0), "기록한 금액은 가상 수수료 계산에만 쓰여요 · 입금 확인 · 정산서와는 상관없어요. 잘못 넣었으면 '미입점 · 가상' 탭에서 [기록 취소]를 눌러요.", "기록", false); return; }
      if (t.id === "lsBulk") { const all = [...LS.sel].map(id => calc(box.querySelector(`.ls-row[data-b="${id}"]`))), items = all.filter(c => c.ok), skipNp = all.filter(c => !c.ok && c.noAmt).length, skip = all.length - items.length - skipNp;   // 메뉴 가격이 있거나 금액을 직접 넣은 건만 기록해요
        if (!items.length) { toast(skipNp ? `기록할 수 있는 건이 없어요 · 메뉴 가격이 없는 ${skipNp}건은 금액을 직접 넣어 주세요` : "금액을 확인해 주세요", 5000); return; }
        const sum = items.reduce((s, c) => s + c.amount, 0), paid = false;   // 추정 금액은 입금 확인과 같이 처리하지 않아요 (universe207)
        confirmBox(`${items.length}건 (예상 결제 합계 ${vnd(sum)} · 가정 ${items.filter(c => c.kind === "assume").length}건 / 직접 입력 ${items.filter(c => c.kind === "manual").length}건 / 메뉴 추정 ${items.filter(c => c.kind === "menu").length}건)을 예상으로 기록할까요?${skipNp ? ` 메뉴 가격이 없어 금액이 비어 있는 ${skipNp}건은 건너뛰어요.` : ""}${skip ? ` 금액 · 수수료율을 확인해야 하는 ${skip}건도 제외해요.` : ""}`, () => confirmMany(items, paid, skipNp, skip), paid ? "'입금도 같이 확인했어요'가 켜져 있어서 건별 정산이 바로 끝나요. 돈이 실제로 들어온 건만 켜 두세요." : "각 건의 금액은 칸에 적힌 값이에요.", "예상으로 기록", false); return; }
      if (t.dataset.lspay) { const b = BOOKINGS.find(x => x.id === t.dataset.lspay); if (!b) return;
        confirmBox(`${shopName(b)} · ${b.code} 수수료 ${vnd(b.commission)} 입금을 확인했나요?`, async () => { const r = await sb.rpc("settle_one", { p_booking: b.id }); if (r.error) { dbErr(r.error); return; } await after("입금 완료로 바꿨어요 ✅"); }, "예약이 '정산 완료'로 바뀌고 금액이 잠겨요.", "입금 확인", false); return; }
      if (t.dataset.lsrate) { const b = BOOKINGS.find(x => x.id === t.dataset.lsrate), v = num(t.parentElement.querySelector(".ls-rt2").value); if (!b || !(v > 0 && v <= 100)) { toast("수수료율을 1~100 사이로 넣어 주세요"); return; }
        const r = await sb.rpc("settle_light_confirm", { p_booking: b.id, p_amount: +b.paid_amount, p_rate: v, p_paid: false, p_note: null }); if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: REASON[r.data && r.data.reason] || "저장하지 못했어요" }, "수수료율 저장"); return; } await after("수수료율을 저장했어요"); return; }
      if (t.dataset.lsun) { const b = BOOKINGS.find(x => x.id === t.dataset.lsun); if (!b) return;
        confirmBox(`${shopName(b)} · ${b.code} 예상 금액 ${vnd(b.paid_amount)} 을 취소할까요?`, async () => { const r = await sb.rpc("settle_light_unconfirm", { p_booking: b.id }); if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: REASON[r.data && r.data.reason] || "취소하지 못했어요" }, "예상 취소"); return; } await after("예상 금액을 비웠어요 · 다시 기록할 수 있어요"); }, "금액이 비워져 ‘기록 대기’로 돌아가요. 이력은 남아요.", "예상 취소", false); return; }
      if (t.dataset.lsre) { const b = BOOKINGS.find(x => x.id === t.dataset.lsre); if (!b || !zeroEst(b)) return;
        const m = menuEst(b), rt = rateFor(b); if (!(m.kind === "sure" && m.amt > 0)) { toast("메뉴 가격을 알 수 없어요"); return; }
        const amt = Math.round(m.amt);
        confirmBox(`${shopName(b)} · ${b.code} 0원 기록을 메뉴 가격 ${vnd(amt)}으로 다시 계산할까요?`, async () => {
          const f = await sb.from("bookings").select("status,settlement_id,amount_basis,paid_amount").eq("id", b.id).single();   // 업체가 확인한 금액 · 이미 정산된 건은 덮어쓰지 않아요 (지금 상태를 다시 읽어서 확인)
          const x = f.data; if (f.error || !x || x.status !== "visited" || x.settlement_id || x.amount_basis !== "est" || +x.paid_amount !== 0) { toast("이 건은 지금 바꿀 수 없어요 (이미 금액이 확인됐거나 바뀌었어요)", 5000); await after(); return; }
          const r = await sb.rpc("settle_light_confirm", { p_booking: b.id, p_amount: amt, p_rate: rt, p_paid: false, p_note: "메뉴 가격으로 다시 계산" });
          if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: REASON[r.data && r.data.reason] || "저장하지 못했어요" }, "다시 계산"); return; }
          await after("메뉴 가격으로 다시 계산했어요 ✅");
        }, `수수료 ${rt}% = ${vnd(Math.round(amt * rt / 100))} · ${m.src}${m.cur ? " (예약에 저장된 가격이 없어 지금 가격표로 계산했어요)" : ""}. 기록만 바뀌고 입금 확인 · 정산서와는 상관없어요.`, "다시 계산", false); return; }
      if (t.dataset.lsopen) openBooking(t.dataset.lsopen);
      if (t.dataset.lsold && typeof window.settleUndo === "function") { window.settleUndo(t.dataset.lsold); return; }
      if (t.dataset.vset) { const b = BOOKINGS.find(x => x.id === t.dataset.vset); if (!b) return;
        const cur = LS.virt[b.id] != null ? LS.virt[b.id] : (estAmt(b).amt != null ? estAmt(b).amt : ""), raw = prompt(`${shopName(b)} · ${b.code}\n실제 결제 금액(₫)을 알면 넣어 주세요 (가상 계산에만 쓰이고 정산서 · 예약 금액은 안 바뀌어요 · 0원이면 0)`, cur === "" ? "" : String(cur));
        if (raw == null) return; if (String(raw).trim() === "") { toast("금액을 넣어 주세요 (되돌리려면 ↩ 되돌리기)"); return; }
        const v = num(raw); if (!isFinite(v) || v < 0) { toast("숫자만 넣어 주세요"); return; }
        const r = await sb.rpc("virtual_set", { p_booking: b.id, p_amount: Math.round(v), p_memo: null });
        if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: r.data && r.data.reason === "forbidden" ? "관리자만 쓸 수 있어요" : "저장하지 못했어요 (universe192 를 먼저 실행해야 해요)" }, "가상 금액 저장"); return; }
        LS.virt[b.id] = Math.round(v); mount(); toast("가상 계산용 금액을 저장했어요"); return; }
      if (t.dataset.fixsave) { const b = BOOKINGS.find(x => x.id === t.dataset.fixsave), row = t.closest(".sm-fix"); if (!b || !row) return;
        const amt = num(row.querySelector(".fx-amt").value), rt = num(row.querySelector(".fx-rt").value), er = row.querySelector(".ls-err");
        if (!(isFinite(amt) && amt > 0)) { er.textContent = "실제 결제 금액을 넣어 주세요 (0원이면 정산서 줄을 그대로 두면 돼요)"; row.querySelector(".fx-amt").focus(); return; }
        if (!(isFinite(rt) && rt > 0 && rt <= 100)) { er.textContent = "수수료율을 1~100 사이로 넣어 주세요 (업체 편집 → 계약에 수수료율이 없어요)"; row.querySelector(".fx-rt").focus(); return; }
        er.textContent = "";
        const run = async () => {
          if (b.status === "settled") { const r = await sb.rpc("zero_confirm", { p_booking: b.id, p_amount: Math.round(amt), p_rate: rt, p_memo: null });
            if (r.error || !(r.data && r.data.ok)) { const rs = r.data && r.data.reason; dbErr(r.error || { message: rs === "not_zero_row" ? "예전 0원 줄이 아니에요 (이미 바뀌었거나 금액이 있어요)" : rs === "forbidden" ? "관리자만 쓸 수 있어요" : "저장하지 못했어요 (universe193 를 먼저 실행해야 해요)" }, "금액 확정"); return; } }
          else { const r = await sb.from("bookings").update({ paid_amount: Math.round(amt), commission_rate: rt, amount_basis: null }).eq("id", b.id).eq("status", "visited"); if (r.error) { dbErr(r.error, "금액 저장"); return; } }
          await after(`${vnd(Math.round(amt))} 로 저장했어요 · 건별 정산에서 입금을 확인해 주세요 ✅`);
        };
        confirmBox(`${shopName(b)} · ${b.code} 결제 ${vnd(Math.round(amt))} · 수수료 ${rt}% = ${vnd(Math.round(amt * rt / 100))} 으로 저장할까요?`, run, b.status === "settled" ? "예전 0원 '입금 완료' 줄은 '취소됨'으로 남고, 예약은 '방문 완료'로 돌아가 건별 정산에 입금 대기로 나타나요. 돈이 들어오면 그때 입금 확인을 눌러요." : "저장하면 건별 정산에 입금 대기로 나타나요. 돈이 들어오면 그때 입금 확인을 눌러요.", "이 금액으로 저장", false); return; }
      if (t.dataset.vclr) { const r = await sb.rpc("virtual_clear", { p_booking: t.dataset.vclr }); if (r.error || !(r.data && r.data.ok)) { dbErr(r.error || { message: "되돌리지 못했어요" }, "가상 금액 되돌리기"); return; } delete LS.virt[t.dataset.vclr]; mount(); toast("자동 계산으로 되돌렸어요"); return; }
    };
  }
  // 🔎 분류 전 · 후 비교 (관리자 화면 콘솔에서 lsClassDiff() · 읽기만 · 건수만 돌려줘요): 예전 날짜 기준과 지금 일시 기준이 다르게 나눈 예약 수
  window.lsClassDiff = () => {
    const okd = x => /^\d{4}-\d{2}-\d{2}$/.test(x || ""), pv = id => (typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract) || {};
    const oldStart = id => { const c = pv(id); if (okd(c.date)) return c.date; if (typeof CT_DATE !== "undefined" && CT_DATE[id]) return CT_DATE[id]; const d = String(c.signedAt || "").slice(0, 10); return okd(d) ? d : null; };
    const oldState = id => { const c = pv(id), signed = CT_OK.has(id) || !!c.signedAt, st = oldStart(id), rt = typeof rateOf === "function" ? +rateOf(id) || 0 : 0; return signed && (!rt || !st) ? "check" : st && rt ? "ok" : "pre"; };
    const oldBucket = b => { const st = oldState(b.shop_id), sd = oldStart(b.shop_id); if (st === "check") return "확인필요"; if (sd && b.visit_date && b.visit_date < sd) return "가상"; if (!sd && st === "pre") return "가상"; return "실제"; };
    const newBucket = b => isVirt(b) ? "가상" : (stOf(b.shop_id) || {}).k === "check" ? "확인필요" : "실제";
    const out = { 전체: 0, 같음: 0 }, moves = {};
    BOOKINGS.filter(b => (b.status === "visited" || b.status === "settled") && b.shop_id && !testShop(b.shop_id)).forEach(b => { const o = oldBucket(b), n = newBucket(b); out.전체++; if (o === n) out.같음++; else { const k = o + " → " + n; moves[k] = (moves[k] || 0) + 1; } });
    return { ...out, 달라짐: out.전체 - out.같음, 이동: moves };
  };
  // 🔎 화면 대상 건수 (관리자 콘솔에서 lsPriceDiag() · 읽기만 · 건수만): 기록 대기 중 메뉴 가격으로 채워지는 건 / 비는 건 · 이미 0원으로 기록된 건 · 그중 메뉴 가격으로 다시 계산할 수 있는 건
  window.lsPriceDiag = () => { const { wait } = rows(), est = wait.map(estAmt), filled = est.filter(e => e.kind === "sure" && e.amt > 0).length, assume = est.filter(e => e.kind === "assume").length;
    const z = BOOKINGS.filter(b => zeroEst(b) && isVirt(b));
    const noBase = new Set(wait.filter((b, i) => est[i].kind === "none" && isMs(b.shop_id)).map(b => b.shop_id));   // 기준 메뉴를 못 찾은 마사지 · 스파 업체
    const tag = t => est.filter(e => e.kind === "assume" && e.tag === "가정 · " + t).length;
    return { 기록대기: wait.length, 메뉴추정으로채워짐: filled, 가정으로채워짐: assume, 그중전신60분: tag("전신 60분"), 그중60분최저가: tag("60분 최저가"), 그중업체지정기준메뉴: tag("기준 메뉴"), 계속비어있음: wait.length - filled - assume, 기준메뉴못찾은업체수: noBase.size, 이미0원기록: z.length, 다시계산가능: z.filter(b => { const m = menuEst(b); return m.kind === "sure" && m.amt > 0 && LS.virt[b.id] == null; }).length }; };
  // 🔎 기준 메뉴를 '전신 60분 → 60분 최저가'로 바꾼 뒤 가상 수수료 합계가 달라지는지 (읽기만 · 건수와 예 / 아니오만): 가정으로 잡힌 가상 방문 중 예전 기준(90분 마사지 등)과 금액이 다른 건
  window.lsAssumeDiff = () => { let n = 0, diff = 0, up = 0, down = 0, noOld = 0; BOOKINGS.forEach(b => { if (!((b.status === "visited" || b.status === "settled") && isVirt(b)) || testShop(b.shop_id)) return; const e = estAmt(b); if (e.kind !== "sure" && e.kind !== "assume") return; const m = menuEst(b); if (m.kind !== "assume") return; n++; const o = baseMenuOld(b.shop_id), oa = o ? +o.price * Math.max(1, +b.people || 1) : null; if (oa == null) { noOld++; return; } const d = Math.round(m.amt) - Math.round(oa); if (d) { diff++; d > 0 ? up++ : down++; } });
    return { 가정건수: n, 예전기준과금액이다른건: diff, 더커짐: up, 더작아짐: down, 예전엔금액없던건: noOld, 가상수수료합계가바뀜: diff + noOld > 0 }; };
  window.lsMount = mount;
  window.lsEstAmt = estAmt; window.lsLoadRate = loadRate; window.lsVirtStat = virtStat; window.lsVirtEnsure = virtEnsure;
  // 영업 카드용: 예약 묶음의 가상 수수료 (rate 를 주면 그 %로, 없으면 예약 → 업체 → 기본 순서)
  window.lsVirtOf = (bks, rate) => { let n = 0, nA = 0, amt = 0, virt = 0, sure = 0, unk = 0; (bks || []).forEach(b => { const e = estAmt(b); if (e.amt == null) { unk++; return; } const v = Math.round(e.amt * (rate != null ? rate : rateFor(b)) / 100); n++; amt += e.amt; virt += v; if (e.kind === "assume") nA++; else sure += v; }); return { n, nA, amt, virt, sure, unk }; };
  window.lsIsVirt = isVirt; window.lsRateOf = rateFor; window.lsSM = SM;
  // 정산서 줄(예약 1건 이상)의 예상 금액 — 화면 표시용 (정산서 목록의 ₫0 줄 아래)
  window.lsZeroEst = st => { const bks = BOOKINGS.filter(b => b.settlement_id === st.id); if (!bks.length) return null;
    let amt = 0, kind = "sure", cur = false, src = ""; const es = bks.map(estAmt);
    if (es.some(e => e.kind === "none")) return { amt: null, kind: "none", src: "금액 없음" };
    es.forEach(e => { amt += e.amt; if (e.kind === "assume") kind = "assume"; if (e.cur) cur = true; });
    src = bks.length === 1 ? es[0].src : "예약 " + bks.length + "건 합계";
    const rts = bks.map(rateFor), fee = bks.reduce((t, b, i) => t + Math.round(es[i].amt * rts[i] / 100), 0);   // 가상 · 예상 수수료 (예약 → 업체 → 기본 수수료율)
    return { amt, kind, src, cur, fee, rate: rts.every(r => r === rts[0]) ? rts[0] : null }; };
})();

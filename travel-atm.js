/* 여행자 정보 · 내 카드로 수수료 없이 뽑는 ATM 찾기
   - 판정은 [카드 × ATM 운영은행] 하나만 봐요 (data/atm-matrix.json · 엉클데이 조사 기준). 제보는 판정을 덮어쓰지 않고 숫자로만 보여 줘요.
   - ATM 위치는 오픈스트리트맵(© OpenStreetMap contributors, ODbL)만 써요 (data/atm-vn.json · tools/atm-fetch.py 가 매주 갱신).
   - 위치는 손님이 누를 때만 읽고, 저장 · 전송하지 않아요. 구글 지도는 [지도로 보기]를 누르기 전에는 불러오지 않아요. */
(() => {
  if (typeof drawCommon === "function") drawCommon();   // 머리글 · 꼬리글 (로고 · 언어 · 상담 버튼)
  const L = (typeof lang !== "undefined" && lang === "ko") ? "ko" : "en";   // 한국어 먼저 · 다른 언어는 영어 (다른 언어 번역은 다음 단계)
  const T = {
    ko: {
      title: "내 카드로 수수료 없이 뽑을 수 있는 ATM", sub: "카드를 고르면 가까운 ATM 중 현지 ATM 수수료가 없는 곳을 먼저 보여 드려요.",
      notice: "정보 안내용이에요. 은행 · 카드사 정책에 따라 바뀔 수 있으니, 인출 전 ATM 화면의 수수료 안내를 꼭 확인해 주세요. 엉클데이는 카드사 · 은행과 관계가 없고, 카드 이름은 구분을 위해서만 써요.",
      src: "엉클데이 조사 기준 · 확인일 {d}", stale: "확인한 지 오래됐어요 · 다시 확인 중이에요 (확인일 {d})",
      pickCard: "내 카드", pickCardHint: "카드를 먼저 골라 주세요", free: "수수료 없음", fee: "수수료 발생", unk: "확인 필요",
      freeSub: "인출 금액 그대로 나와요", feeSub: "현지 ATM 수수료가 붙어요", unkSub: "이 운영은행은 아직 조사하지 못했어요",
      near: "📍 내 위치에서 찾기", city: "도시 고르기", cityPick: "도시를 골라 주세요", showAll: "수수료 있는 ATM · 확인 필요 ATM도 보기",
      onlyFree: "수수료 없는 ATM만 보기", allShown: "모든 ATM 보는 중", list: "목록", map: "🗺️ 지도로 보기", mapOff: "목록으로 보기",
      limit: "1회 출금 한도 ₫{n}", limitNone: "1회 출금 한도는 확인 필요", noBank: "운영은행 정보 없음", dist: "{d}", open: "구글 지도에서 열기",
      used: "이 ATM에서 써 봤어요", more: "더 보기", none: "가까운 곳에 수수료 없는 ATM을 찾지 못했어요.", noneHint: "위 버튼으로 수수료 있는 ATM · 확인 필요 ATM도 함께 볼 수 있어요.",
      noPick: "카드를 고르면 ATM이 나와요.", noLoc: "내 위치를 쓰거나 도시를 골라 주세요.", locBusy: "위치 확인 중…", locFar: "엉클데이가 다루는 도시에서 멀리 계세요. 도시를 골라 주세요.",
      locDenied: "위치가 꺼져 있어요 · 켜는 방법 보기 ›", fromCity: "{c} 중심에서 가까운 순", fromMe: "내 위치에서 가까운 순 (위치는 저장 · 전송하지 않아요)",
      repTitle: "이 ATM에서 써 봤어요", repFree: "수수료 없었어요", repFee: "수수료가 있었어요", repAmt: "수수료 금액 (선택 · ₫)", repSend: "제보하기",
      repNote: "이름 · 연락처는 받지 않아요. 확인 후 숫자로만 보여 드려요.", repOk: "제보 고마워요. 확인 후 반영돼요.", repDup: "이 카드로 이 ATM은 오늘 이미 제보하셨어요.", repLimit: "오늘은 더 제보할 수 없어요.", repErr: "지금은 제보를 보내지 못했어요. 잠시 뒤에 다시 해 주세요.",
      stat: "{a}명이 수수료 없었다고 · {b}명이 수수료가 있었다고 제보", statNote: "제보는 참고용이고 위 판정은 바뀌지 않아요.",
      howTitle: "위치 켜는 방법", howGps: "먼저 휴대폰의 위치 서비스가 켜져 있는지 확인해 주세요.", howChrome: "크롬: 주소창 왼쪽 자물쇠 → 권한 → 위치 → 허용", howSafari: "사파리: 주소창 aA → 웹사이트 설정 → 위치 → 허용", howSamsung: "삼성 인터넷: 주소창 자물쇠 → 권한 → 위치 → 허용", howRecheck: "허용했어요, 다시 확인", howStill: "아직 허용되지 않았어요. 설정을 한 번 더 확인해 주세요.",
      osm: "ATM 위치: © OpenStreetMap contributors", close: "닫기", cluster: "{n}곳",
      introH: "베트남 ATM, 내 카드는 수수료가 있을까?", introP: "한국 여행자 카드는 베트남 ATM 운영은행에 따라 현지 ATM 수수료가 붙기도 하고 안 붙기도 해요. 카드를 고르면 다낭 · 호이안 · 하노이 · 호치민 · 나트랑 등 가까운 ATM과 수수료 여부를 한눈에 볼 수 있어요.",
      total: "ATM {n}곳 기준",
      sumFree: "{c} · 수수료 없는 ATM {n}곳", sumMe: "(내 위치 기준 가까운 순 · 15km 안)", sumCity: "({c} 중심 기준 가까운 순 · 15km 안)", sumNo: "{c} · 수수료 없이 뽑는 은행 {n}곳", sumNoHint: "내 위치를 쓰거나 도시를 고르면 가까운 ATM이 나와요.",
      gFree: "수수료 없이 뽑는 은행", gFee: "수수료가 생기는 은행", gUnk: "표에 없는 은행은 확인 필요", gUnkBody: "아래 은행은 아직 조사하지 못해서 수수료 여부를 알려 드릴 수 없어요. ATM 화면의 수수료 안내를 꼭 확인해 주세요.",
      limitChip: "1회 {n}", prev: "이전 카드", next: "다음 카드", cardsAria: "내 카드 고르기",
    },
    en: {
      title: "Find ATMs with no local fee for your card", sub: "Choose your card and we show nearby ATMs without a local ATM fee first.",
      notice: "For information only. Policies of banks and card issuers may change, so please check the fee notice on the ATM screen before you withdraw. Uncle Day is not affiliated with any card company or bank; card names are used only to tell cards apart.",
      src: "Based on our research · checked {d}", stale: "Checked a while ago · we are re-checking (checked {d})",
      pickCard: "My card", pickCardHint: "Choose your card first", free: "No fee", fee: "Fee applies", unk: "Not confirmed",
      freeSub: "You get the full amount", feeSub: "A local ATM fee is charged", unkSub: "We have not checked this ATM bank yet",
      near: "📍 Find near me", city: "Choose a city", cityPick: "Choose a city", showAll: "Also show ATMs with a fee or not confirmed",
      onlyFree: "Show no-fee ATMs only", allShown: "Showing all ATMs", list: "List", map: "🗺️ Show map", mapOff: "Back to list",
      limit: "Limit per withdrawal ₫{n}", limitNone: "Per-withdrawal limit not confirmed", noBank: "Operator bank unknown", dist: "{d}", open: "Open in Google Maps",
      used: "I used this ATM", more: "Show more", none: "No no-fee ATM found nearby.", noneHint: "Use the button above to also see ATMs with a fee or not confirmed.",
      noPick: "Choose a card to see ATMs.", noLoc: "Use your location or choose a city.", locBusy: "Finding your location…", locFar: "You seem far from the cities we cover. Please choose a city.",
      locDenied: "Location is off · How to turn it on ›", fromCity: "Nearest to the {c} center", fromMe: "Nearest to you (your location is not stored or sent)",
      repTitle: "I used this ATM", repFree: "No fee", repFee: "There was a fee", repAmt: "Fee amount (optional · ₫)", repSend: "Send report",
      repNote: "We do not collect names or contacts. Reports are shown only as counts after review.", repOk: "Thank you. It will appear after review.", repDup: "You already reported this ATM with this card today.", repLimit: "No more reports today.", repErr: "Could not send the report. Please try again later.",
      stat: "{a} reported no fee · {b} reported a fee", statNote: "Reports are for reference and do not change the result above.",
      howTitle: "How to turn on location", howGps: "First make sure location services are on in your phone.", howChrome: "Chrome: lock icon left of the address bar → Permissions → Location → Allow", howSafari: "Safari: aA in the address bar → Website Settings → Location → Allow", howSamsung: "Samsung Internet: lock icon → Permissions → Location → Allow", howRecheck: "I allowed it, check again", howStill: "Still not allowed. Please check the settings once more.",
      osm: "ATM locations: © OpenStreetMap contributors", close: "Close", cluster: "{n}",
      introH: "Vietnam ATMs: will my card be charged?", introP: "Whether a local ATM fee applies to a travel card in Vietnam depends on the bank that runs the ATM. Choose your card to see nearby ATMs in Da Nang, Hoi An, Hanoi, Ho Chi Minh City, Nha Trang and more, and whether a fee applies.",
      total: "Based on {n} ATMs",
      sumFree: "{c} · {n} no-fee ATMs", sumMe: "(nearest to you first · within 15 km)", sumCity: "(nearest to the {c} center first · within 15 km)", sumNo: "{c} · {n} banks with no fee", sumNoHint: "Use your location or choose a city to see nearby ATMs.",
      gFree: "Banks with no fee", gFee: "Banks that charge a fee", gUnk: "Banks not in our table: not confirmed", gUnkBody: "We have not checked the banks below yet, so we cannot tell whether a fee applies. Please check the fee notice on the ATM screen.",
      limitChip: "{n} per withdrawal", prev: "Previous cards", next: "Next cards", cardsAria: "Choose your card",
    },
  };
  const t = (k, v) => { let s = T[L][k] ?? T.ko[k] ?? k; if (v) for (const x in v) s = s.split("{" + x + "}").join(v[x]); return s; };
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const hav = (a, b) => { const p = Math.PI / 180, x = (b[1] - a[1]) * p * Math.cos((a[0] + b[0]) / 2 * p), y = (b[0] - a[0]) * p; return 6371 * Math.hypot(x, y); };

  let M = null, D = null, card = null, origin = null, originName = "", showAll = false, shown = 30, stats = {}, view = "list", gmap = null, markers = [], loadP = null, locState = "";

  /* ───── 판정 (카드 × 운영은행) ───── */
  function verdict(c, bank) {
    if (!c || !bank) return "unk";
    if (c.free.includes(bank)) return "free";
    if (c.fee.includes(bank)) return "fee";
    return "unk";
  }
  function bankName(k) { const b = M.banks[k]; return b ? (L === "ko" ? b.ko : b.en) : ""; }
  const VCLS = { free: "ta-v-free", fee: "ta-v-fee", unk: "ta-v-unk" }, VICON = { free: "🟢", fee: "🔴", unk: "⚪" };

  function stale() { const d = new Date(M.checked + "T00:00:00Z"); return (Date.now() - d.getTime()) / 864e5 > (M.staleDays || 90); }
  function drawNotice() {
    $("taNotice").innerHTML = `<p class="ta-src ${stale() ? "old" : ""}">${esc(t(stale() ? "stale" : "src", { d: M.checked }))}</p><p>${esc(t("notice"))}</p>`;
  }

  /* ───── 카드 고르기 (카드 모양 타일 · 옆으로 넘겨 보기) ───── */
  // 타일은 직접 그린 CSS 디자인이에요. 카드사 · 카드 브랜드의 실제 카드 그림과 로고는 쓰지 않고 글자로만 적어요.
  // data/atm-matrix.json 의 카드마다 image(허락받은 이미지 주소)를 채우면 그 타일만 이미지로 바뀌어요.
  const cardName = c => L === "ko" ? c.ko : (c.en || c.ko);
  const cardFull = c => L === "ko" ? c.name : (c.en || c.name);
  const BRAND_EN = { "마스터": "Master", "유니온": "Union", "비자": "Visa" };
  const brandName = c => L === "ko" ? c.brand : (BRAND_EN[c.brand] || c.brand);
  function tileHtml(c) {
    const on = card && card.id === c.id, col = c.color || ["#26323F", "#FFFFFF"];
    const check = `<span class="tc-ck" aria-hidden="true">✓</span>`;
    if (c.image) return `<button type="button" class="ta-card img ${on ? "on" : ""}" data-c="${esc(c.id)}" aria-pressed="${on ? "true" : "false"}"><img src="${esc(c.image)}" alt="" loading="lazy">${check}<span class="sr">${esc(cardFull(c))}</span></button>`;
    return `<button type="button" class="ta-card ${on ? "on" : ""}" data-c="${esc(c.id)}" aria-pressed="${on ? "true" : "false"}" style="--cbg:${esc(col[0])};--cink:${esc(col[1])}">
      <span class="tc-top"><span class="tc-iss">${esc(c.issuer || "")}</span>${check}</span>
      <span class="tc-name">${esc(cardName(c))}</span>
      <span class="tc-bot"><span class="tc-brand">${esc(brandName(c))}</span><span class="tc-chip" aria-hidden="true"></span></span></button>`;
  }
  function drawCards() {
    const box = $("taCards");
    box.setAttribute("aria-label", t("cardsAria")); box.classList.toggle("has-pick", !!card);
    box.innerHTML = M.cards.map(tileHtml).join("");
    railArrows();
  }
  function railArrows() {
    const r = $("taCards"), fine = matchMedia("(hover: hover) and (pointer: fine)").matches, more = r.scrollWidth > r.clientWidth + 4;
    $("taPrev").hidden = $("taNext").hidden = !(fine && more);
    $("taPrev").disabled = r.scrollLeft < 4; $("taNext").disabled = r.scrollLeft + r.clientWidth >= r.scrollWidth - 4;
  }
  // 은행 묶음: 🟢 수수료 없음 / 🔴 수수료 발생 / ⚪ 표에 없는 은행(접어 둠) — 판정은 verdict() 와 같은 표를 읽어요
  const limTxt = n => L === "ko" ? (n >= 10000 ? (n / 10000) + "만동" : n + "동") : "₫" + n.toLocaleString("en-US");
  function drawBanks() {
    const box = $("taBanks"); if (!card) { box.innerHTML = ""; return; }
    const tb = Object.keys(M.banks).filter(k => M.banks[k].table);
    const chip = (k, cls) => { const b = M.banks[k]; return `<li class="bk ${cls}"><b>${esc(bankName(k))}</b>${b.limit ? `<small>${esc(t("limitChip", { n: limTxt(b.limit) }))}</small>` : ""}</li>`; };
    const free = tb.filter(k => verdict(card, k) === "free"), fee = tb.filter(k => verdict(card, k) === "fee");
    const unk = Object.keys(M.banks).filter(k => !M.banks[k].table);
    box.innerHTML = `<div class="bk-row"><h3>🟢 ${esc(t("gFree"))}</h3><ul class="bk-chips">${free.map(k => chip(k, "free")).join("")}</ul></div>
      <div class="bk-row"><h3>🔴 ${esc(t("gFee"))}</h3><ul class="bk-chips">${fee.map(k => chip(k, "fee")).join("")}</ul></div>
      <details class="bk-unk"><summary>⚪ ${esc(t("gUnk"))}</summary><p>${esc(t("gUnkBody"))}</p><ul class="bk-chips">${unk.map(k => `<li class="bk unk"><b>${esc(bankName(k))}</b></li>`).join("")}</ul></details>`;
  }
  function drawSummary(freeN) {
    const nf = Object.keys(M.banks).filter(k => M.banks[k].table && verdict(card, k) === "free").length;
    $("taSummary").innerHTML = origin
      ? `<b>${esc(t("sumFree", { c: cardFull(card), n: freeN }))}</b> <span>${esc(originName === "__me" ? t("sumMe") : t("sumCity", { c: originName }))}</span>`
      : `<b>${esc(t("sumNo", { c: cardFull(card), n: nf }))}</b> <span>${esc(t("sumNoHint"))}</span>`;
  }

  /* ───── 가까운 ATM 목록 ───── */
  function candidates() {
    if (!origin || !card) return [];
    const rows = [];
    for (const x of D.atms) {
      if (x[6]) continue;                                             // 지도에서 사라진 것(gone)은 안 보여요
      const d = hav(origin, [x[1], x[2]]); if (d > 15) continue;
      const v = verdict(card, x[3]); if (!showAll && v !== "free") continue;
      rows.push({ id: x[0], lat: x[1], lon: x[2], bank: x[3], op: x[4], d, v });
    }
    rows.sort((a, b) => a.d - b.d); return rows;
  }
  const fmtD = d => d < 1 ? Math.round(d * 100) * 10 + "m" : d.toFixed(1) + "km";
  function atmHtml(r) {
    const b = M.banks[r.bank], st = stats[r.id];
    const lim = b && b.limit ? t("limit", { n: b.limit.toLocaleString("en-US") }) : t("limitNone");
    return `<article class="ta-atm ${VCLS[r.v]}" data-id="${r.id}">
      <div class="ta-v"><span>${VICON[r.v]} ${esc(t(r.v))}</span><small>${esc(t(r.v + "Sub"))}</small></div>
      <h3>${esc(r.bank ? bankName(r.bank) : (r.op ? r.op : t("noBank")))}</h3>
      <p class="ta-meta"><b>${esc(fmtD(r.d))}</b> · ${esc(lim)}</p>
      ${st && (st.free_n || st.fee_n) ? `<p class="ta-stat">${esc(t("stat", { a: st.free_n, b: st.fee_n }))}<small>${esc(t("statNote"))}</small></p>` : ""}
      <div class="ta-act"><a class="ta-open" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}" target="_blank" rel="noopener noreferrer">${esc(t("open"))}</a>
      <button type="button" class="ta-used" data-id="${r.id}">${esc(t("used"))}</button></div></article>`;
  }
  function draw() {
    drawCards(); drawBanks();
    $("taResult").hidden = !card; $("taFirst").hidden = !!card; $("taFirst").textContent = t("noPick");
    if (card) drawSummary(origin ? candidatesAll().filter(r => r.v === "free").length : 0);
    $("taWhere").textContent = origin ? (originName === "__me" ? t("fromMe") : t("fromCity", { c: originName })) : "";
    $("taToggle").textContent = showAll ? t("onlyFree") : t("showAll");
    $("taToggle").hidden = !card;
    $("taMapBtn").hidden = !(card && origin);
    $("taMapBtn").textContent = view === "map" ? t("mapOff") : t("map");
    const box = $("taList");
    if (!card) { box.innerHTML = ""; return; }
    if (!origin) { box.innerHTML = `<p class="ta-empty">${esc(locState === "busy" ? t("locBusy") : t("noLoc"))}</p>`; return; }
    const rows = candidates();
    if (!rows.length) { box.innerHTML = `<p class="ta-empty">${esc(t("none"))}<br><small>${esc(t("noneHint"))}</small></p>`; if (view === "map") drawMap(rows); return; }
    box.innerHTML = rows.slice(0, shown).map(atmHtml).join("") + (rows.length > shown ? `<button type="button" class="ta-more" id="taMore">${esc(t("more"))} (${rows.length - shown})</button>` : "");
    loadStats(rows.slice(0, shown));
    if (view === "map") drawMap(rows);
  }
  async function loadStats(rows) {
    const ids = rows.map(r => r.id).filter(i => !(i in stats)).slice(0, 200);
    if (!ids.length || !card || typeof LIVE === "undefined" || !LIVE.on) return;
    try {
      const got = await LIVE.rpc("atm_report_stats", { p_card: card.id, p_atms: ids });
      ids.forEach(i => stats[i] = { free_n: 0, fee_n: 0 });
      (got || []).forEach(g => stats[g.atm_id] = g);
      if (got && got.length) { const keep = $("taList").scrollTop; draw(); }
    } catch (e) { ids.forEach(i => stats[i] = { free_n: 0, fee_n: 0 }); }
  }

  /* ───── 위치 · 도시 ───── */
  function citiesIn() { return Object.entries(D.cities).map(([id, c]) => ({ id, geo: c.geo })); }
  function cityName(id) { const c = (typeof CITY_DB !== "undefined" ? CITY_DB : []).find(x => x.id === id); return c ? (c.name[lang] || c.name.en || c.name.ko) : id; }
  function setCity(id) { const c = D.cities[id]; if (!c) return; origin = c.geo; originName = cityName(id); LS.set("ud_atm_city", id); $("taCity").value = id; shown = 30; stats = {}; draw(); }
  function useMe(auto) {
    if (!navigator.geolocation) { locState = "off"; draw(); return; }
    locState = "busy"; draw();
    navigator.geolocation.getCurrentPosition(p => {
      const me = [p.coords.latitude, p.coords.longitude];                       // 저장 · 전송하지 않아요 (이 화면 메모리에서만)
      const near = citiesIn().map(c => ({ id: c.id, d: hav(me, c.geo) })).sort((a, b) => a.d - b.d)[0];
      if (!near || near.d > 60) { locState = "far"; origin = null; $("taNote").textContent = t("locFar"); $("taNote").className = "ta-note"; draw(); return; }
      locState = "ok"; origin = me; originName = "__me"; $("taNote").textContent = ""; $("taNote").className = "ta-note"; shown = 30; stats = {}; draw();
    }, err => {
      locState = "denied"; if (err && err.code === 1 && !auto) { $("taNote").className = "ta-note how"; $("taNote").textContent = t("locDenied"); openHow(); } draw();
    }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
  }
  function openHow() {
    if ($("taHow")) return;
    const d = document.createElement("div"); d.className = "how-dim"; d.id = "taHow";
    const inApp = /KAKAOTALK|NAVER|Line\/|FBAN|FBAV|Instagram/i.test(navigator.userAgent);
    d.innerHTML = `<div class="how-box" role="dialog" aria-modal="true"><button type="button" class="how-x" aria-label="${esc(t("close"))}">✕</button><h2>${esc(t("howTitle"))}</h2>
      <p class="how-gps">${esc(t("howGps"))}</p><ol><li>${esc(t("howChrome"))}</li><li>${esc(t("howSafari"))}</li><li>${esc(t("howSamsung"))}</li></ol>
      <p class="how-st" id="taHowSt"></p><button type="button" class="how-go" id="taHowGo">${esc(t("howRecheck"))}</button></div>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    d.addEventListener("click", e => { if (e.target === d || e.target.closest(".how-x")) close(); });
    document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
    $("taHowGo").onclick = async () => {
      let st = "";
      try { st = (await navigator.permissions.query({ name: "geolocation" })).state; } catch (e) {}
      if (st === "granted") { close(); useMe(false); } else $("taHowSt").textContent = t("howStill");
    };
  }

  /* ───── 제보 ───── */
  function devId() { let v = LS.get("ud_dev"); if (!v) { v = "d" + Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2); LS.set("ud_dev", v); } return v; }
  function openReport(id) {
    const r = candidatesAll().find(x => x.id === id); if (!r || !card) return;
    const d = document.createElement("div"); d.className = "how-dim";
    d.innerHTML = `<div class="how-box" role="dialog" aria-modal="true"><button type="button" class="how-x" aria-label="${esc(t("close"))}">✕</button><h2>${esc(t("repTitle"))}</h2>
      <p class="ta-meta">${esc(L === "ko" ? card.name : (card.en || card.name))} · ${esc(r.bank ? bankName(r.bank) : t("noBank"))}</p>
      <div class="ta-rep"><label><input type="radio" name="tr" value="free" checked> ${esc(t("repFree"))}</label><label><input type="radio" name="tr" value="fee"> ${esc(t("repFee"))}</label></div>
      <label class="ta-amt" id="taAmtL" hidden>${esc(t("repAmt"))}<input type="number" id="taAmt" min="1000" max="500000" step="1000" inputmode="numeric"></label>
      <p class="how-st" id="taRepSt"></p><p class="ta-note-s">${esc(t("repNote"))}</p><button type="button" class="how-go" id="taRepGo">${esc(t("repSend"))}</button></div>`;
    document.body.appendChild(d);
    const close = () => d.remove();
    d.addEventListener("click", e => { if (e.target === d || e.target.closest(".how-x")) close(); if (e.target.name === "tr") $("taAmtL").hidden = e.target.value !== "fee"; });
    $("taRepGo").onclick = async () => {
      const res = d.querySelector("input[name=tr]:checked").value, amt = res === "fee" ? parseInt($("taAmt").value, 10) : NaN;
      $("taRepGo").disabled = true;
      try {
        const out = await LIVE.rpc("atm_report_submit", { p_atm: id, p_card: card.id, p_result: res, p_fee: isFinite(amt) && amt >= 1000 && amt <= 500000 ? amt : null, p_bank: r.bank || null, p_expect: r.v === "unk" ? "unknown" : r.v, p_dev: devId() });
        $("taRepSt").textContent = out && out.ok ? t("repOk") : out && out.error === "dup" ? t("repDup") : out && out.error === "limit" ? t("repLimit") : t("repErr");
        if (out && out.ok) setTimeout(close, 1800);
      } catch (e) { $("taRepSt").textContent = t("repErr"); }
      $("taRepGo").disabled = false;
    };
  }
  function candidatesAll() { const s = showAll; showAll = true; const r = candidates(); showAll = s; return r; }

  /* ───── 지도 ([지도로 보기]를 누를 때만 구글 지도를 불러와요) ───── */
  function loadMaps() {
    if (loadP) return loadP;
    return (loadP = new Promise(ok => {
      if (typeof GMAPS === "undefined" || !GMAPS.key || (typeof LIVE !== "undefined" && LIVE.bot)) return ok(false);
      const to = setTimeout(() => ok(false), 15000);
      window.gm_authFailure = () => { clearTimeout(to); ok(false); };
      window.__taMapReady = () => { clearTimeout(to); ok(true); };
      const s = document.createElement("script"); s.async = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(GMAPS.key) + "&loading=async&callback=__taMapReady&v=quarterly&language=" + (lang === "zh" ? "zh-CN" : lang);
      s.onerror = () => { clearTimeout(to); ok(false); }; document.head.appendChild(s);
    }));
  }
  const COL = { free: "#1E9E5A", fee: "#D6402F", unk: "#8A94A0" };
  async function drawMap(rows) {
    const host = $("taMap"); host.hidden = false;
    if (!(await loadMaps())) { host.innerHTML = `<p class="ta-empty">${esc(t("noPick"))}</p>`; host.hidden = true; view = "list"; draw(); return; }
    if (!gmap) { gmap = new google.maps.Map(host, { center: { lat: origin[0], lng: origin[1] }, zoom: 15, disableDefaultUI: true, zoomControl: true, clickableIcons: false }); gmap.addListener("idle", () => drawPins(window.__taRows || [])); }
    window.__taRows = rows.slice(0, 300);
    const b = new google.maps.LatLngBounds(); b.extend({ lat: origin[0], lng: origin[1] }); rows.slice(0, 12).forEach(r => b.extend({ lat: r.lat, lng: r.lon }));
    gmap.fitBounds(b, 40); drawPins(window.__taRows);
  }
  function drawPins(rows) {
    markers.forEach(m => m.setMap(null)); markers = [];
    if (!gmap || !rows.length) return;
    const proj = gmap.getProjection(), z = gmap.getZoom(); if (!proj) return;
    const cell = 40 / Math.pow(2, z), grid = {};
    rows.forEach(r => { const p = proj.fromLatLngToPoint(new google.maps.LatLng(r.lat, r.lon)); const k = Math.floor(p.x / cell) + "," + Math.floor(p.y / cell); (grid[k] = grid[k] || []).push(r); });
    Object.values(grid).forEach(g => {
      if (g.length === 1) {
        const r = g[0]; const m = new google.maps.Marker({ map: gmap, position: { lat: r.lat, lng: r.lon }, title: r.bank ? bankName(r.bank) : "ATM", icon: { path: google.maps.SymbolPath.CIRCLE, scale: 9, fillColor: COL[r.v], fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        m.addListener("click", () => { const e = document.querySelector(`.ta-atm[data-id="${r.id}"]`); if (e) { e.scrollIntoView({ behavior: "smooth", block: "center" }); e.classList.add("hit"); setTimeout(() => e.classList.remove("hit"), 1600); } });
        markers.push(m);
      } else {
        const lat = g.reduce((s, r) => s + r.lat, 0) / g.length, lon = g.reduce((s, r) => s + r.lon, 0) / g.length;
        const m = new google.maps.Marker({ map: gmap, position: { lat, lng: lon }, label: { text: String(g.length), color: "#fff", fontWeight: "800" }, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 15, fillColor: "#0D2C47", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } });
        m.addListener("click", () => gmap.setZoom(Math.min(19, gmap.getZoom() + 2)) || gmap.panTo({ lat, lng: lon })); markers.push(m);
      }
    });
    markers.push(new google.maps.Marker({ map: gmap, position: { lat: origin[0], lng: origin[1] }, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#F06000", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 }, zIndex: 999 }));
  }

  /* ───── 시작 ───── */
  async function init() {
    document.title = t("title") + " | " + (L === "ko" ? "엉클데이 Uncle Day" : "Uncle Day");
    $("taTitle").textContent = t("title"); $("taSub").textContent = t("sub"); $("taPick").textContent = t("pickCard"); $("taPrev").setAttribute("aria-label", t("prev")); $("taNext").setAttribute("aria-label", t("next"));
    $("taNear").textContent = t("near"); $("taIntroH").textContent = t("introH"); $("taIntroP").textContent = t("introP"); $("taOsm").textContent = t("osm");
    try {
      [M, D] = await Promise.all([fetch("/data/atm-matrix.json").then(r => r.json()), fetch("/data/atm-vn.json").then(r => r.json())]);
    } catch (e) { $("taList").innerHTML = `<p class="ta-empty">${esc(t("repErr"))}</p>`; return; }
    window.UDATM = { verdict, matrix: M, data: D, state: () => ({ card, origin, showAll }), pick: id => pickCard(id), setCity, setShowAll: v => { showAll = v; draw(); } };
    $("taCity").innerHTML = `<option value="">${esc(t("cityPick"))}</option>` + Object.keys(D.cities).filter(id => D.atms.some(x => x[5] === id && !x[6])).map(id => `<option value="${id}">${esc(cityName(id))}</option>`).join("");
    $("taTotal").textContent = t("total", { n: D.atms.filter(x => !x[6]).length.toLocaleString("en-US") });
    drawNotice();
    const urlCard = new URLSearchParams(location.search).get("card"), saved = LS.get("ud_atm_card");   // 주소의 ?card= 가 먼저 · 없으면 이 기기에 기억해 둔 카드
    const first = M.cards.find(c => c.id === urlCard) || M.cards.find(c => c.id === saved); if (first) card = first;
    $("taCards").onclick = e => { const b = e.target.closest(".ta-card"); if (b) pickCard(b.dataset.c, "click"); };
    $("taCards").addEventListener("scroll", railArrows, { passive: true }); addEventListener("resize", railArrows);
    $("taPrev").onclick = () => $("taCards").scrollBy({ left: -$("taCards").clientWidth * 0.8, behavior: "smooth" });
    $("taNext").onclick = () => $("taCards").scrollBy({ left: $("taCards").clientWidth * 0.8, behavior: "smooth" });
    addEventListener("popstate", () => { const id = new URLSearchParams(location.search).get("card"); card = M.cards.find(c => c.id === id) || null; stats = {}; shown = 30; draw(); focusTile(false); });
    $("taNear").onclick = () => useMe(false);
    $("taCity").onchange = e => { if (e.target.value) { $("taNote").textContent = ""; setCity(e.target.value); } };
    $("taToggle").onclick = () => { showAll = !showAll; shown = 30; draw(); };
    $("taMapBtn").onclick = () => { view = view === "map" ? "list" : "map"; $("taMap").hidden = view !== "map"; draw(); };
    $("taList").onclick = e => { const u = e.target.closest(".ta-used"); if (u) openReport(u.dataset.id); if (e.target.id === "taMore") { shown += 30; draw(); } };
    $("taNote").onclick = () => { if ($("taNote").classList.contains("how")) openHow(); };
    draw(); focusTile(false);
    // 위치를 이미 허용한 손님만 저절로 · 처음 오는 손님에게 먼저 묻지 않아요
    try { const p = await navigator.permissions.query({ name: "geolocation" }); if (p.state === "granted" && card) useMe(true); else { const c = LS.get("ud_atm_city"); if (c && D.cities[c] && card) setCity(c); } } catch (e) { const c = LS.get("ud_atm_city"); if (c && D.cities[c] && card) setCity(c); }
  }
  function focusTile(keepFocus) {   // 고른 타일이 줄 가운데로 오게 (페이지는 안 움직여요)
    const on = document.querySelector("#taCards .ta-card.on"); if (!on) return;
    const r = $("taCards"); r.scrollTo({ left: on.offsetLeft - (r.clientWidth - on.offsetWidth) / 2, behavior: keepFocus ? "smooth" : "auto" });
    if (keepFocus) on.focus({ preventScroll: true });
  }
  function pickCard(id, from) {
    card = M.cards.find(c => c.id === id) || null; if (card) LS.set("ud_atm_card", card.id);
    if (card && from === "click") { try { const u = new URL(location.href); if (u.searchParams.get("card") !== card.id) { u.searchParams.set("card", card.id); history.pushState({ card: card.id }, "", u); } } catch (e) {} }   // 주소에 ?card= 가 붙어 공유 · 뒤로 가기가 돼요
    stats = {}; shown = 30; draw(); if (from === "click") focusTile(true); if (card && !origin) { const c = LS.get("ud_atm_city"); if (c && D.cities[c]) setCity(c); } }
  init();
})();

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
      pickCard: "내 카드", pickCardHint: "카드를 먼저 골라 주세요", free: "수수료 없음", cond: "조건부 무료", fee: "수수료 발생", unk: "확인 필요",
      freeSub: "인출 금액 그대로 나와요", condSub: "조건을 지키면 수수료가 없어요", feeSub: "현지 ATM 수수료가 붙어요", unkSub: "이 운영은행은 아직 확인하지 못했어요",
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
      gCond: "조건을 지키면 수수료 없는 은행", gCondNote: "카드 조건:", gUnkTable: "확인 필요 은행", gUnkTableBody: "조사 결과가 서로 달라 확인 중이거나, 아직 조사하지 못한 은행이에요.",
      cdTitle: "이 카드의 수수료 조건 · 한도", cdMore: "자세히 보기", cdAtm: "해외 ATM 출금 한도", cdOnce: "1회", cdDay: "하루", cdMonth: "한 달", cdPay: "해외 오프라인 결제 한도", cdPayFee: "결제 수수료가 붙어요", cdPayFree: "결제 수수료 없음", cdTop: "충전 한도", cdTopMax: "최대", cdTopBal: "잔액 한도", cdTopDay: "하루", cdTopUn: "표기 없는 한도", cdAuto: "부족금액 자동충전", cdAutoYes: "가능해요", cdAutoPart: "일부만 가능해요", cdUnk: "확인 필요", cdCond: "수수료 조건", cdNoCond: "특별한 횟수 · 금액 조건이 없어요.", cdFootnote: "숫자는 엉클데이 조사 기준이에요. 카드사 앱에서 한 번 더 확인해 주세요.",
      howAtm: "이 은행 ATM 사용법", howAtmFam: "{f} 카드 기준 안내", famMv: "마스터 · 비자", famUnion: "유니온페이", pinTitle: "비밀번호", pin4: "4자리 + OK", pin400: "4자리 + 00 (6자리)", pinBoth: "4자리 또는 4자리 + 00 · 기기마다 달라요", howNoPw: "이 사이트는 카드 비밀번호를 받거나 저장하지 않아요. ATM 기계에서만 눌러 주세요.", howNone: "이 은행의 사용 안내는 아직 없어요. ATM 화면의 안내를 따라 주세요.",
      gFree: "수수료 없이 뽑는 은행", gFee: "수수료가 생기는 은행", gUnk: "표에 없는 은행은 확인 필요", gUnkBody: "아래 은행은 아직 조사하지 못해서 수수료 여부를 알려 드릴 수 없어요. ATM 화면의 수수료 안내를 꼭 확인해 주세요.",
      noteAll: "수수료 정책은 카드사 · 은행 사정에 따라 바뀔 수 있어요. 인출 전 ATM 화면의 수수료 안내를 확인해 주세요.",
      warn: "이 안내는 참고용이에요. 실제와 다를 수 있어요. 맞지 않는 곳은 아래 ATM 목록의 [이 ATM에서 써 봤어요] 버튼으로 알려 주세요. 확인한 뒤 고칠게요.",
      bankPickH: "은행 골라서 보기", bankAll: "전체 은행", bankOnly: "{b} ATM만 보는 중 · 수수료 여부와 상관없이 모두 보여 드려요", walk: "도보", car: "차", estNote: "🚶 · 🚗 시간은 직선거리로 어림한 값이에요. 길 · 교통에 따라 달라져요.",
      share: "🔗 이 페이지 공유하기", shareCopied: "✅ 주소를 복사했어요", shareTitle: "내 카드로 수수료 없이 뽑는 ATM 찾기 · 엉클데이",
      guideGo: "📖 그림으로 사용법 보기", chipTip: "👆 은행을 누르면 현금 인출 방법을 안내해요",
      rideTitle: "차 부르기 (이 ATM으로)", rideCopied: "✅ 도착지 좌표를 복사했어요. 앱에서 도착지에 붙여 넣어 주세요.", ridePc: "휴대폰에서 누르면 앱이 열려요. 좌표를 복사했어요.", rideNone: "이 은행 ATM은 목록에 없어요.",
      limitChip: "1회 {n}", limitUnk: "한도 확인 필요", prev: "이전 카드", next: "다음 카드", cardsAria: "내 카드 고르기",
    },
    en: {
      title: "Find ATMs with no local fee for your card", sub: "Choose your card and we show nearby ATMs without a local ATM fee first.",
      notice: "For information only. Policies of banks and card issuers may change, so please check the fee notice on the ATM screen before you withdraw. Uncle Day is not affiliated with any card company or bank; card names are used only to tell cards apart.",
      src: "Based on our research · checked {d}", stale: "Checked a while ago · we are re-checking (checked {d})",
      pickCard: "My card", pickCardHint: "Choose your card first", free: "No fee", cond: "Free with conditions", fee: "Fee applies", unk: "Not confirmed",
      freeSub: "You get the full amount", condSub: "No fee if you meet the card's conditions", feeSub: "A local ATM fee is charged", unkSub: "We have not confirmed this ATM bank yet",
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
      gCond: "Free if you meet the conditions", gCondNote: "Card condition:", gUnkTable: "Not confirmed banks", gUnkTableBody: "Our sources disagree and we are checking, or we have not researched these banks yet.",
      cdTitle: "Fee conditions and limits of this card", cdMore: "Details", cdAtm: "Overseas ATM limit", cdOnce: "Per withdrawal", cdDay: "Per day", cdMonth: "Per month", cdPay: "Overseas in-store payment limit", cdPayFee: "A payment fee applies", cdPayFree: "No payment fee", cdTop: "Top-up limit", cdTopMax: "Max", cdTopBal: "Balance limit", cdTopDay: "Per day", cdTopUn: "Limit (unlabeled)", cdAuto: "Auto top-up", cdAutoYes: "Available", cdAutoPart: "Partly available", cdUnk: "Not confirmed", cdCond: "Fee condition", cdNoCond: "No special count or amount condition.", cdFootnote: "Numbers are based on our research. Please check once more in your card app.",
      howAtm: "How to use this bank's ATM", howAtmFam: "Steps for {f} cards", famMv: "Mastercard / Visa", famUnion: "UnionPay", pinTitle: "PIN", pin4: "4 digits + OK", pin400: "4 digits + 00 (6 digits)", pinBoth: "4 digits, or 4 digits + 00 (depends on the machine)", howNoPw: "This site never asks for or stores your PIN. Type it only on the ATM.", howNone: "No guide for this bank yet. Please follow the ATM screen.",
      gFree: "Banks with no fee", gFee: "Banks that charge a fee", gUnk: "Banks not in our table: not confirmed", gUnkBody: "We have not checked the banks below yet, so we cannot tell whether a fee applies. Please check the fee notice on the ATM screen.",
      noteAll: "Fee policies may change. Check the fee notice on the ATM screen before you withdraw.",
      warn: "This guide is for reference only and may differ from reality. If something is wrong, tap [I used this ATM] on an ATM below and tell us. We will check and fix it.",
      bankPickH: "Show one bank only", bankAll: "All banks", bankOnly: "Showing {b} ATMs only, with or without a fee", walk: "Walk", car: "Car", estNote: "🚶 · 🚗 times are rough estimates from straight-line distance. Roads and traffic change them.",
      share: "🔗 Share this page", shareCopied: "✅ Link copied", shareTitle: "Find fee-free ATMs for your card · Uncle Day",
      guideGo: "📖 Step-by-step guide", chipTip: "👆 Tap a bank to see how to withdraw cash",
      rideTitle: "Call a ride to this ATM", rideCopied: "✅ Destination coordinates copied. Paste them into the app.", ridePc: "On a phone the app opens. Coordinates are copied.", rideNone: "This bank has no ATM in the list.",
      limitChip: "{n} per withdrawal", limitUnk: "Limit not confirmed", prev: "Previous cards", next: "Next cards", cardsAria: "Choose your card",
    },
  };
  const t = (k, v) => { let s = T[L][k] ?? T.ko[k] ?? k; if (v) for (const x in v) s = s.split("{" + x + "}").join(v[x]); return s; };
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const LS = { get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} } };
  const hav = (a, b) => { const p = Math.PI / 180, x = (b[1] - a[1]) * p * Math.cos((a[0] + b[0]) / 2 * p), y = (b[0] - a[0]) * p; return 6371 * Math.hypot(x, y); };

  let bankSel = "", M = null, D = null, card = null, origin = null, originName = "", showAll = false, shown = 30, stats = {}, view = "list", gmap = null, markers = [], loadP = null, locState = "";

  /* ───── 판정 (카드 × 운영은행) ───── */
  // 표 판정(c.v)이 기본 · 먼저 만든 표와 이번 표가 다른 칸(conflicts)은 resolved 가 정해지기 전까지 ⚪ 확인 필요
  let CF = null;
  function cfMap() { CF = {}; (M.conflicts || []).forEach(x => { if (x.kind === "verdict") CF[x.card + "|" + x.bank] = x; else CF["L|" + x.bank] = x; }); }
  function verdict(c, bank) {
    if (!c || !bank) return "unk";
    if (!CF) cfMap();
    const x = CF[c.id + "|" + bank];
    if (x) return x.resolved === "free" || x.resolved === "cond" || x.resolved === "fee" ? x.resolved : "unk";
    return (c.v && c.v[bank]) || "unk";
  }
  // 1회 한도: 표가 서로 다르면(conflicts kind=limit) resolved 숫자가 정해지기 전까지 '한도 확인 필요'
  function bankLimit(k) {
    const b = M.banks[k]; if (!b) return null; if (!CF) cfMap();
    const x = CF["L|" + k]; if (x) return typeof x.resolved === "number" ? x.resolved : null;
    return b.limit || null;
  }
  function bankName(k) { const b = M.banks[k]; return b ? (L === "ko" ? b.ko : b.en) : ""; }
  const VCLS = { free: "ta-v-free", cond: "ta-v-cond", fee: "ta-v-fee", unk: "ta-v-unk" }, VICON = { free: "🟢", cond: "🟡", fee: "🔴", unk: "⚪" };
  const isFree = v => v === "free" || v === "cond";   // 목록 · 지도 · 요약에서 '수수료 없이 뽑을 수 있는' 쪽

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
  function tileHtml(c, clone) {
    const on = card && card.id === c.id, col = c.color || ["#26323F", "#FFFFFF"];
    const check = `<span class="tc-ck" aria-hidden="true">✓</span>`, cap = `<span class="ta-cap" data-c="${esc(c.id)}">${esc(cardFull(c))}</span>`;
    const cl = clone ? ` data-clone="1" tabindex="-1" aria-hidden="true"` : "";
    const btn = c.image ? `<button type="button" class="ta-card img ${c.imageRot ? "rot" : ""} ${on ? "on" : ""}" data-c="${esc(c.id)}" aria-pressed="${on ? "true" : "false"}"${cl}><img src="${esc(c.image)}" alt="">${check}<span class="sr">${esc(cardFull(c))}</span></button>`
      : `<button type="button" class="ta-card ${on ? "on" : ""}" data-c="${esc(c.id)}" aria-pressed="${on ? "true" : "false"}"${cl} style="--cbg:${esc(col[0])};--cink:${esc(col[1])}">
      <span class="tc-top"><span class="tc-iss">${esc(c.issuer || "")}</span>${check}</span>
      <span class="tc-name">${esc(cardName(c))}</span>
      <span class="tc-bot"><span class="tc-brand">${esc(brandName(c))}</span><span class="tc-chip" aria-hidden="true"></span></span></button>`;
    return `<div class="ta-item ${on ? "on" : ""}">${btn}${cap}</div>`;
  }
  function drawCards() {
    const box = $("taCards");
    box.setAttribute("aria-label", t("cardsAria")); box.classList.toggle("has-pick", !!card);
    // 똑같은 묶음 3개를 이어 붙여 끝없이 흘러가요 (진짜는 첫 묶음 · 나머지는 장식)
    box.innerHTML = M.cards.map(c => tileHtml(c, false)).join("") + M.cards.map(c => tileHtml(c, true)).join("") + M.cards.map(c => tileHtml(c, true)).join("");
    railArrows(); railRun();
  }
  function railArrows() {
    const fine = matchMedia("(hover: hover) and (pointer: fine)").matches;
    $("taPrev").hidden = $("taNext").hidden = !fine; $("taPrev").disabled = $("taNext").disabled = false;
  }
  // 엉클데이와 함께하는 곳 띠처럼 저절로 흘러가요 · 손 · 마우스를 올리면 멈추고 잠시 뒤 다시 · '움직임 줄이기'면 손으로만
  let railOn = false, railHalt = false, railHold = 0;
  const railHoldFor = ms => { railHold = Math.max(railHold, performance.now() + ms); };
  const railUnit = () => { const r = $("taCards"); return (r.scrollWidth + (parseFloat(getComputedStyle(r).columnGap) || 0)) / 3; };
  function railRun() {
    if (railOn) return; railOn = true;
    const r = $("taCards"), calm = matchMedia("(prefers-reduced-motion: reduce)");
    let pos = null, last = 0, hover = false, touching = false, drag = null;
    r.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") hover = true; });
    r.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { hover = false; railHoldFor(1200); } });
    r.addEventListener("touchstart", () => { touching = true; }, { passive: true });
    r.addEventListener("touchend", () => { touching = false; railHoldFor(2500); }, { passive: true });
    r.addEventListener("touchcancel", () => { touching = false; railHoldFor(2500); }, { passive: true });
    r.addEventListener("dragstart", e => e.preventDefault());   // 사진을 끌면 사진이 따로 끌려 나가지 않게
    r.addEventListener("wheel", () => railHoldFor(2500), { passive: true });
    r.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && e.button === 0) drag = { x: e.clientX, s: r.scrollLeft, moved: false }; });
    addEventListener("pointermove", e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 5) drag.moved = true; if (drag.moved) r.scrollLeft = drag.s - dx; });
    addEventListener("pointerup", () => { if (drag) { const m = drag.moved; drag = null; railHoldFor(2500); if (m) r.dataset.dragged = "1", setTimeout(() => delete r.dataset.dragged, 80); } });
    const frame = now => {
      requestAnimationFrame(frame);
      const dt = Math.min(now - (last || now), 64) / 1000; last = now;
      if (!r.clientWidth || calm.matches) { pos = null; return; }
      const u = railUnit(); if (u <= 0) return;
      if (pos === null) { pos = u + (r.scrollLeft % u); r.scrollLeft = pos; return; }
      const x = r.scrollLeft, idle = !hover && !touching && !drag && now > railHold && !railHalt && !r.querySelector(":focus-visible");
      if (!idle || Math.abs(x - pos) > 2) { pos = x; } else { pos += dt * 26; r.scrollLeft = pos; }   // 소수점 위치는 따로 들고 있어요 (scrollLeft 는 정수로 잘릴 수 있어서)
      const max = r.scrollWidth - r.clientWidth;
      if (x < u * .5 || x > u * 2.5 || x < 20 || x > max - 20) { pos = ((x % u) + u) % u + u; r.scrollLeft = pos; }   // 같은 그림 자리로 옮겨 끊김 없이
    };
    requestAnimationFrame(frame);
  }
  // 은행 묶음: 🟢 수수료 없음 / 🟡 조건부 무료(카드 조건 문장) / 🔴 수수료 발생 / ⚪ 확인 필요(접어 둠) — 판정은 verdict() 와 같은 표를 읽어요
  const limTxt = n => L === "ko" ? (n >= 10000 ? (n / 10000) + "만동" : n + "동") : "₫" + n.toLocaleString("en-US");
  const logoImg = k => { const b = M.banks[k]; return b && b.logo ? `<img class="bk-logo" src="${esc(b.logo)}" alt="${esc(bankName(k))}" loading="lazy">` : ""; };
  function bkChip(k, cls, withLimit) {
    const b = M.banks[k], lg = logoImg(k), lim = bankLimit(k);
    const limit = !withLimit || !b.table ? "" : `<small>${esc(lim ? t("limitChip", { n: limTxt(lim) }) : t("limitUnk"))}</small>`;
    const hasG = b.steps && b.steps.length;
    return `<li class="bk ${cls} ${lg ? "has-logo" : ""}"${hasG ? ` data-guide="${esc(k)}" tabindex="0" role="link" aria-label="${esc(bankName(k))} ${esc(t("guideGo"))}"` : ""}>${lg || `<b>${esc(bankName(k))}</b>`}${limit}</li>`;
  }
  const tableKeys = () => Object.keys(M.banks).filter(k => M.banks[k].table);
  function drawBanks() {
    const box = $("taBanks"); if (!card) { box.innerHTML = ""; return; }
    const tb = tableKeys(), by = v => tb.filter(k => verdict(card, k) === v);
    const free = by("free"), cond = by("cond"), fee = by("fee"), unkT = by("unk");
    const unkO = Object.keys(M.banks).filter(k => !M.banks[k].table);
    const row = (ic, h, keys, cls, extra) => keys.length ? `<div class="bk-row"><h3>${ic} ${esc(h)}</h3>${extra || ""}<p class="bk-tip">${esc(t("chipTip"))}</p><ul class="bk-chips">${keys.map(k => bkChip(k, cls, true)).join("")}</ul></div>` : "";
    const ctext = card.cond && card.cond.text ? `<p class="bk-cond"><b>${esc(t("gCondNote"))}</b> ${esc(card.cond.text)}</p>` : "";
    box.innerHTML = row("🟢", t("gFree"), free, "free") + row("🟡", t("gCond"), cond, "cond", ctext) + row("🔴", t("gFee"), fee, "fee")
      + `<details class="bk-unk"><summary>⚪ ${esc(t("gUnk"))}</summary><p>${esc(t("gUnkBody"))}</p>
        ${unkT.length ? `<h4>${esc(t("gUnkTable"))}</h4><p>${esc(t("gUnkTableBody"))}</p><ul class="bk-chips">${unkT.map(k => bkChip(k, "unk", true)).join("")}</ul>` : ""}
        <ul class="bk-chips">${unkO.map(k => bkChip(k, "unk", false)).join("")}</ul></details>`;
  }
  // 카드 조건 · 해외 한도 (휴대폰에서는 접어 두고 '자세히 보기')
  const usd = n => (L === "ko" ? n.toLocaleString("en-US") + "달러" : "$" + n.toLocaleString("en-US"));
  const krw = n => L === "ko" ? (n >= 100000000 ? (n / 100000000) + "억원" : n >= 10000 ? (n / 10000).toLocaleString("en-US") + "만원" : n + "원") : "₩" + n.toLocaleString("en-US");
  const money = a => a ? (a[1] === "USD" ? usd(a[0]) : krw(a[0])) : t("cdUnk");
  function drawCond() {
    const box = $("taCond"); if (!card) { box.innerHTML = ""; return; }
    const c = card, ab = c.abroad || {}, atm = ab.atm || {}, pay = ab.pay || {}, top = ab.topup || {};
    const li = (k, v) => `<li><span>${esc(k)}</span><b>${esc(v)}</b></li>`;
    const atmL = ["once", "day", "month"].map(k => atm[k] ? li(t("cd" + k[0].toUpperCase() + k.slice(1)), money(atm[k])) : "").join("");
    const payL = (pay.day ? li(t("cdDay"), money(pay.day)) : "") + (pay.month ? li(t("cdMonth"), money(pay.month)) : "") + li(pay.free === false ? t("cdPayFee") : t("cdPayFree"), "");
    const topL = (top.max ? li(t("cdTopMax"), money(top.max)) : "") + (top.day ? li(t("cdTopDay"), money(top.day)) : "") + (top.balance ? li(t("cdTopBal"), money(top.balance)) : "") + (top.unlabeled ? li(t("cdTopUn"), money(top.unlabeled)) : "");
    const auto = ab.auto === "yes" ? t("cdAutoYes") : ab.auto === "partial" ? t("cdAutoPart") : t("cdUnk");
    box.innerHTML = `<details class="cd" ${matchMedia("(min-width: 760px)").matches ? "open" : ""}><summary><span>${esc(t("cdTitle"))}</span><i>${esc(t("cdMore"))}</i></summary>
      <div class="cd-in"><p class="cd-cond"><b>${esc(t("cdCond"))}</b> ${esc(c.cond && c.cond.text ? c.cond.text : t("cdNoCond"))}</p>
      <h4>${esc(t("cdAtm"))}</h4><ul>${atmL || li(t("cdUnk"), "")}</ul>
      <h4>${esc(t("cdPay"))}</h4><ul>${payL}</ul>
      <h4>${esc(t("cdTop"))}</h4><ul>${topL || li(t("cdUnk"), "")}</ul>
      <h4>${esc(t("cdAuto"))}</h4><ul>${li(auto, "")}</ul>
      <p class="cd-fine">${esc(t("cdFootnote"))}</p></div></details>`;
  }
  function drawBankPick() {
    const box = $("taBankPick"); if (!card) { box.innerHTML = ""; return; }
    const tb = tableKeys().filter(k => D.atms.some(x => x[3] === k && !x[6]));
    box.innerHTML = `<h3>${esc(t("bankPickH"))}</h3><div class="bp-row" role="group" aria-label="${esc(t("bankPickH"))}"><button type="button" class="bp ${bankSel ? "" : "on"}" data-b="" aria-pressed="${bankSel ? "false" : "true"}">${esc(t("bankAll"))}</button>${tb.map(k => {
      const b = M.banks[k], on = bankSel === k;
      return `<button type="button" class="bp ${on ? "on" : ""}" data-b="${esc(k)}" aria-pressed="${on}" aria-label="${esc(bankName(k))}">${b.logo ? `<img src="${esc(b.logo)}" alt="" loading="lazy"><span class="sr">${esc(bankName(k))}</span>` : esc(bankName(k))}</button>`; }).join("")}</div>`
      + (bankSel ? `<p class="bp-only">${esc(t("bankOnly", { b: bankName(bankSel) }))}</p>` : "");
  }
  function drawSummary(freeN) {
    const nf = tableKeys().filter(k => isFree(verdict(card, k))).length;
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
      if (bankSel && x[3] !== bankSel) continue;
      const v = verdict(card, x[3]); if (!showAll && !bankSel && !isFree(v)) continue;
      rows.push({ id: x[0], lat: x[1], lon: x[2], bank: x[3], op: x[4], d, v });
    }
    rows.sort((a, b) => a.d - b.d); return rows;
  }
  const fmtD = d => d < 1 ? Math.round(d * 100) * 10 + "m" : d.toFixed(1) + "km";
  // 🚶 도보 · 🚗 자동차 시간: 직선거리 × 1.3(길 굽음)을 속도로 나눈 어림값이에요
  const etaMin = (d, kmh) => { const m = Math.max(1, Math.round(d * 1.3 / kmh * 60)); return m >= 60 ? Math.floor(m / 60) + (L === "ko" ? "시간 " : "h ") + (m % 60 ? (m % 60) + (L === "ko" ? "분" : "m") : "") : m + (L === "ko" ? "분" : " min"); };
  const MOBILE = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const RIDES = [{ id: "grab", n: "Grab", c: "#509A4A" }, { id: "indrive", n: "inDrive", c: "#32291E", pkg: "sinet.startup.inDriver", ios: "https://apps.apple.com/app/id780125801" }, { id: "maxim", n: "Maxim", c: "#F4CD45", pkg: "com.taxsee.taxsee", ios: "https://apps.apple.com/app/id579985456" }, { id: "xanhsm", n: "Xanh SM", c: "#67BABE", pkg: "com.gsm.customer", ios: "https://apps.apple.com/app/id6446425595" }];
  const rideName = r => (r.bank ? bankName(r.bank) : (r.op || "")) + " ATM";
  function grabLink(r) {
    const p = new URLSearchParams({ screenType: "BOOKING", dropOffLatitude: String(r.lat), dropOffLongitude: String(r.lon), dropOffAddress: rideName(r), dropOffKeywords: rideName(r) });
    const u = new URL("https://grab.onelink.me/2695613898");
    u.search = new URLSearchParams({ pid: "organic_web", af_force_deeplink: "true", af_dp: "grab://open?" + p.toString().replace(/\+/g, "%20") }).toString(); return u.href;
  }
  function rideLink(a, r) {
    if (a.id === "grab") return grabLink(r);
    if (/iPhone|iPad|iPod/i.test(navigator.userAgent)) return a.ios;
    return `intent:#Intent;action=android.intent.action.MAIN;category=android.intent.category.LAUNCHER;package=${a.pkg};S.browser_fallback_url=${encodeURIComponent("https://play.google.com/store/apps/details?id=" + a.pkg)};end`;
  }
  function rideHtml(r) {
    return `<div class="ride-row ta-ride"><small class="rr-h">🚕 ${esc(t("rideTitle"))}</small><div class="rr-btns">${RIDES.map(a => {
      const inner = `<img src="/images/ride/${a.id}.png?v=1" alt="${esc(a.n)}">`, st = `style="--c:${a.c}"`;
      return MOBILE ? `<a class="rr-b" ${st} data-ride="${a.id}" href="${esc(rideLink(a, r))}" rel="noopener noreferrer" aria-label="${esc(a.n)}">${inner}</a>`
        : `<button type="button" class="rr-b" ${st} data-ride="${a.id}" aria-label="${esc(a.n)}">${inner}</button>`; }).join("")}</div><p class="ta-ridest" aria-live="polite"></p></div>`;
  }
  function copyCoord(r) {
    const txt = r.lat.toFixed(6) + ", " + r.lon.toFixed(6);
    try { if (navigator.clipboard && window.isSecureContext) { navigator.clipboard.writeText(txt).catch(() => {}); return true; } } catch (e) {}
    const ta = document.createElement("textarea"); ta.value = txt; ta.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(ta); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} ta.remove(); return ok;
  }
  function atmHtml(r) {
    const b = M.banks[r.bank], st = stats[r.id];
    const bl = r.bank ? bankLimit(r.bank) : null, lim = bl ? t("limit", { n: bl.toLocaleString("en-US") }) : t("limitNone");
    return `<article class="ta-atm ${VCLS[r.v]}" data-id="${r.id}">
      <div class="ta-v"><span>${VICON[r.v]} ${esc(t(r.v))}</span><small>${esc(t(r.v + "Sub"))}</small></div>
      ${r.v === "cond" && card.cond && card.cond.text ? `<p class="ta-condline">${esc(card.cond.text)}</p>` : ""}
      <h3>${esc(r.bank ? bankName(r.bank) : (r.op ? r.op : t("noBank")))}</h3>
      <p class="ta-meta"><b>${esc(fmtD(r.d))}</b> · ${esc(lim)}</p>
      <p class="ta-eta"><span>🚶 ${esc(t("walk"))} <b>${etaMin(r.d, 4.8)}</b></span><span>🚗 ${esc(t("car"))} <b>${etaMin(r.d, 20)}</b></span></p>
      ${st && (st.free_n || st.fee_n) ? `<p class="ta-stat">${esc(t("stat", { a: st.free_n, b: st.fee_n }))}<small>${esc(t("statNote"))}</small></p>` : ""}
      ${rideHtml(r)}
      ${howDetails(r)}
      <div class="ta-act"><a class="ta-open" href="https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lon}" target="_blank" rel="noopener noreferrer">${esc(t("open"))}</a>
      <button type="button" class="ta-used" data-id="${r.id}">${esc(t("used"))}</button></div></article>`;
  }
  // 이 은행 ATM 사용법 (펼칠 때 그려요 · 비밀번호는 입력받지도 저장하지도 않아요)
  const PINCLS = { "4": "pin4", "4+00": "pin400", both: "pinBoth" };
  function guideFor(k) {
    const b = M.banks[k]; if (!b || !b.guide) return null;
    const uni = card && card.brand === "유니온", fam = uni ? (b.guide.union ? "union" : b.guide.mv ? "mv" : null) : (b.guide.mv ? "mv" : b.guide.union ? "union" : null);
    return fam ? { fam, steps: b.guide[fam] } : null;
  }
  function howDetails(r) { return r.bank && M.banks[r.bank] && M.banks[r.bank].table ? `<details class="ta-how" data-bank="${esc(r.bank)}"><summary>${esc(t("howAtm"))}</summary><div class="ta-how-in"></div></details>` : ""; }
  const guideHref = k => "/travel/atm/bank/" + k + "/" + (card ? "?card=" + encodeURIComponent(card.id) : "");
  function howFill(d) {
    const k = d.dataset.bank, b = M.banks[k], g = guideFor(k), box = d.querySelector(".ta-how-in");
    if (!g) { box.innerHTML = `<p class="ta-how-none">${esc(t("howNone"))}</p>`; return; }
    const pinT = b.pin && PINCLS[b.pin] ? `<p class="ta-pin"><span>🔑 ${esc(t("pinTitle"))}</span> <b>${esc(t(PINCLS[b.pin]))}</b></p>` : "";
    box.innerHTML = `<p class="ta-how-fam">${esc(t("howAtmFam", { f: t(g.fam === "union" ? "famUnion" : "famMv") }))}</p>${pinT}
      <ol class="ta-steps">${g.steps.map(x => `<li class="${x.warn ? "warn" : ""}">${x.pin ? `<span class="pinchip">${esc(t(PINCLS[b.pin] || "pin4"))}</span> ` : ""}${esc(x.t)}</li>`).join("")}</ol>
      <p class="ta-how-pw">${esc(t("howNoPw"))}</p>${b.steps && b.steps.length ? `<a class="ta-guidelink" href="${guideHref(k)}">${esc(t("guideGo"))}</a>` : ""}`;
  }
  function draw() {
    drawCards(); drawBanks(); drawCond(); drawBankPick(); $("taEst").textContent = card && origin ? t("estNote") : "";
    $("taResult").hidden = !card; $("taFirst").hidden = !!card; $("taFirst").textContent = t("noPick");
    if (card) drawSummary(origin ? candidatesAll().filter(r => isFree(r.v)).length : 0);
    $("taWhere").textContent = origin ? (originName === "__me" ? t("fromMe") : t("fromCity", { c: originName })) : "";
    $("taToggle").textContent = showAll ? t("onlyFree") : t("showAll"); $("taToggle").classList.toggle("free", showAll);
    $("taToggle").hidden = !card;
    $("taMapBtn").hidden = !(card && origin);
    $("taMapBtn").textContent = view === "map" ? t("mapOff") : t("map");
    const box = $("taList");
    if (!card) { box.innerHTML = ""; return; }
    if (!origin) { box.innerHTML = `<p class="ta-empty">${esc(locState === "busy" ? t("locBusy") : t("noLoc"))}</p>`; return; }
    const openIds = [...box.querySelectorAll(".ta-how[open]")].map(d => d.closest(".ta-atm").dataset.id);
    const rows = candidates();
    if (!rows.length) { box.innerHTML = `<p class="ta-empty">${esc(t("none"))}<br><small>${esc(t("noneHint"))}</small></p>`; if (view === "map") drawMap(rows); return; }
    box.innerHTML = rows.slice(0, shown).map(atmHtml).join("") + (rows.length > shown ? `<button type="button" class="ta-more" id="taMore">${esc(t("more"))} (${rows.length - shown})</button>` : "");
    openIds.forEach(id => { const d = box.querySelector(`.ta-atm[data-id="${id}"] .ta-how`); if (d) { d.dataset.done = "1"; howFill(d); d.open = true; } });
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
        const out = await LIVE.rpc("atm_report_submit", { p_atm: id, p_card: card.id, p_result: res, p_fee: isFinite(amt) && amt >= 1000 && amt <= 500000 ? amt : null, p_bank: r.bank || null, p_expect: r.v === "unk" ? "unknown" : r.v === "cond" ? "free" : r.v, p_dev: devId() });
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
  const COL = { free: "#1E9E5A", cond: "#C98A00", fee: "#D6402F", unk: "#8A94A0" };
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
    $("taTitle").textContent = t("title"); $("taWarn").textContent = "⚠️ " + t("warn"); $("taSub").textContent = t("sub"); $("taPick").textContent = t("pickCard"); $("taPrev").setAttribute("aria-label", t("prev")); $("taNext").setAttribute("aria-label", t("next"));
    { const A = {"ko": "ATM에서 카드로 현금을 뽑는 여행자", "en": "A traveler withdrawing cash from an ATM with a card", "vi": "Du khách dùng thẻ rút tiền mặt tại cây ATM", "ja": "ATMでカードを使って現金を引き出す旅行者", "zh": "游客在ATM机上刷卡取现金", "zh-tw": "旅客在ATM上用卡片提領現金", "ru": "Путешественница снимает наличные в банкомате по карте", "fr": "Une voyageuse retire de l'argent à un distributeur avec sa carte", "de": "Reisende hebt mit der Karte Bargeld am Geldautomaten ab", "es": "Una viajera saca efectivo de un cajero automático con su tarjeta", "hi": "एटीएम से कार्ड द्वारा नकद निकालती यात्री", "th": "นักท่องเที่ยวใช้บัตรกดเงินสดจากตู้ ATM", "id": "Wisatawan menarik uang tunai dari ATM dengan kartu"}, h = $("taHero"); if (h) h.alt = A[lang] || A[String(lang).toLowerCase()] || A.en; }
    $("taNear").textContent = t("near"); $("taIntroH").textContent = t("introH"); $("taIntroP").textContent = t("introP"); $("taOsm").textContent = t("osm");
    try {
      [M, D] = await Promise.all([fetch("/data/atm-matrix.json").then(r => r.json()), fetch("/data/atm-vn.json").then(r => r.json())]);
      // 사진을 바꿔도 예전 사진이 남아 보이지 않게 주소 뒤에 버전을 붙여요
      const IV = "?v=20261224h"; Object.values(M.banks).forEach(b => { if (b.logo) b.logo += IV; }); M.cards.forEach(c => { if (c.image) c.image += IV; });
    } catch (e) { $("taList").innerHTML = `<p class="ta-empty">${esc(t("repErr"))}</p>`; return; }
    window.UDATM = { setBank: k => { bankSel = k; draw(); }, etaMin, verdict, bankLimit, guideFor, matrix: M, data: D, state: () => ({ card, origin, showAll }), pick: id => pickCard(id), setCity, setShowAll: v => { showAll = v; draw(); } };
    $("taCity").innerHTML = `<option value="">${esc(t("cityPick"))}</option>` + Object.keys(D.cities).filter(id => D.atms.some(x => x[5] === id && !x[6])).map(id => `<option value="${id}">${esc(cityName(id))}</option>`).join("");
    $("taTotal").textContent = t("total", { n: D.atms.filter(x => !x[6]).length.toLocaleString("en-US") });
    drawNotice();
    const urlCard = new URLSearchParams(location.search).get("card"), saved = LS.get("ud_atm_card");   // 주소의 ?card= 가 먼저 · 없으면 이 기기에 기억해 둔 카드
    const first = M.cards.find(c => c.id === urlCard) || M.cards.find(c => c.id === saved); if (first) card = first;
    { const qb = new URLSearchParams(location.search).get("bank"); if (qb && M.banks[qb]) bankSel = qb; }   // 은행 사용법 페이지에서 '가까운 ATM 찾기'로 오면 그 은행만
    $("taCards").onclick = e => { if ($("taCards").dataset.dragged) return; const b = e.target.closest("[data-c]"); if (b) { railHalt = true; pickCard(b.dataset.c, "click"); } };
    addEventListener("resize", railArrows);
    $("taPrev").onclick = () => { railHoldFor(3000); $("taCards").scrollBy({ left: -$("taCards").clientWidth * 0.8, behavior: "smooth" }); };
    $("taNext").onclick = () => { railHoldFor(3000); $("taCards").scrollBy({ left: $("taCards").clientWidth * 0.8, behavior: "smooth" }); };
    addEventListener("popstate", () => { const id = new URLSearchParams(location.search).get("card"); card = M.cards.find(c => c.id === id) || null; stats = {}; shown = 30; draw(); focusTile(false); });
    $("taNear").onclick = () => useMe(false);
    $("taCity").onchange = e => { if (e.target.value) { $("taNote").textContent = ""; setCity(e.target.value); } };
    document.addEventListener("click", e => { const c = e.target.closest("[data-guide]"); if (c) location.href = guideHref(c.dataset.guide); });
    document.addEventListener("keydown", e => { if (e.key === "Enter") { const c = e.target.closest && e.target.closest("[data-guide]"); if (c) location.href = guideHref(c.dataset.guide); } });
    $("taShare").textContent = t("share");
    $("taShare").onclick = async () => {
      const url = location.href, st = $("taShareSt");
      try { if (navigator.share) { await navigator.share({ title: t("shareTitle"), url }); return; } } catch (e) { if (e && e.name === "AbortError") return; }
      let ok = false; try { await navigator.clipboard.writeText(url); ok = true; } catch (e) {}
      if (!ok) { const i = document.createElement("input"); i.value = url; document.body.appendChild(i); i.select(); try { ok = document.execCommand("copy"); } catch (e) {} i.remove(); }
      st.textContent = ok ? t("shareCopied") : url; setTimeout(() => { st.textContent = ""; }, 3500);
    };
    $("taToggle").onclick = () => { showAll = !showAll; shown = 30; draw(); };
    $("taMapBtn").onclick = () => { view = view === "map" ? "list" : "map"; $("taMap").hidden = view !== "map"; draw(); };
    $("taList").addEventListener("toggle", e => { const d = e.target; if (d.classList && d.classList.contains("ta-how") && d.open && !d.dataset.done) { d.dataset.done = "1"; howFill(d); } }, true);
    $("taList").addEventListener("click", e => {   // 🚕 차 부르기: 좌표를 복사하고(Grab 은 도착지가 채워진 채로 열려요) 앱을 열어요
      const b = e.target.closest(".rr-b"); if (!b) return; const art = b.closest(".ta-atm"), r = candidatesAll().find(x => x.id === art.dataset.id); if (!r) return;
      const ok = copyCoord(r); if (typeof LIVE !== "undefined" && LIVE.track) LIVE.track("map", "atm");
      art.querySelector(".ta-ridest").textContent = ok ? (MOBILE ? t("rideCopied") : t("ridePc")) : "";
    });
    $("taBankPick").onclick = e => { const b = e.target.closest(".bp"); if (!b) return; bankSel = b.dataset.b || ""; shown = 30; stats = {}; draw(); };
    $("taList").onclick = e => { const u = e.target.closest(".ta-used"); if (u) openReport(u.dataset.id); if (e.target.id === "taMore") { shown += 30; draw(); } };
    $("taNote").onclick = () => { if ($("taNote").classList.contains("how")) openHow(); };
    draw(); focusTile(false);
    // 위치를 이미 허용한 손님만 저절로 · 처음 오는 손님에게 먼저 묻지 않아요
    try { const p = await navigator.permissions.query({ name: "geolocation" }); if (p.state === "granted" && card) useMe(true); else { const c = LS.get("ud_atm_city"); if (c && D.cities[c] && card) setCity(c); } } catch (e) { const c = LS.get("ud_atm_city"); if (c && D.cities[c] && card) setCity(c); }
  }
  function focusTile(keepFocus) {   // 고른 타일(가운데 묶음의 진짜)이 줄 가운데로 오게 (페이지는 안 움직여요)
    const on = document.querySelector("#taCards .ta-item.on:not([data-clone])"); if (!on) return;
    const r = $("taCards"), u = railUnit(), rr = r.getBoundingClientRect(), orc = on.getBoundingClientRect();
    let left = r.scrollLeft + (orc.left - rr.left) - (r.clientWidth - orc.width) / 2 + u;   // 가운데 묶음 같은 자리
    r.scrollTo({ left, behavior: keepFocus ? "smooth" : "auto" });
    if (keepFocus) { const b = on.querySelector(".ta-card"); if (b) b.focus({ preventScroll: true }); }
  }
  function pickCard(id, from) {
    card = M.cards.find(c => c.id === id) || null; if (card) LS.set("ud_atm_card", card.id);
    if (card && from === "click") { try { const u = new URL(location.href); if (u.searchParams.get("card") !== card.id) { u.searchParams.set("card", card.id); history.pushState({ card: card.id }, "", u); } } catch (e) {} }   // 주소에 ?card= 가 붙어 공유 · 뒤로 가기가 돼요
    stats = {}; shown = 30; draw(); if (from === "click") focusTile(true); if (card && !origin) { const c = LS.get("ud_atm_city"); if (c && D.cities[c]) setCity(c); } }
  init();
})();

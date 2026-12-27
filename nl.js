/* ✨ 문장으로 찾기 — 손님이 버튼을 눌렀을 때만 AI(Edge Function search-nl)가 문장을 조건으로 바꿔 줘요 (자동 실행 없음 · 글은 저장 안 함)
   ↑ 버튼 · 엔터는 입력에 따라 저절로 갈라져요:
   · 이름(별칭 · 태그 포함)이 맞는 업체가 1곳 이상 → AI 안 부르고 일반 검색 결과를 바로 보여 줘요 ('name')
   · 맞는 업체가 없고 문장처럼 보이거나, 조건 낱말(임산부 · 키즈 · 커플 · 픽업 · 카드 · 샤워 · 한국어)이 섞인 키워드 나열(2낱말 이상)이면 → AI ('ai')
   · 그 밖에 일반 검색 결과가 있으면 → AI 안 부르고 결과로 이동 ('name')
   · 아무것도 없으면 → AI 안 부르고 '문장으로 다시 찾아볼까요?' 버튼만 ('ask') */
(function () {
  const box = document.getElementById("nlBox");
  const inp = document.getElementById("search");
  if (!box || !inp || typeof state === "undefined" || typeof SUPA === "undefined") return;
  const FK = ["pickup", "card", "couple", "shower", "kids", "pregnant"];
  const bar = document.createElement("div"); bar.id = "nlBar"; bar.className = "nl-bar"; bar.hidden = true; document.body.appendChild(bar);
  let busy = false, prev = null, found = null, msg = "", ask = false;
  const cache = new Map();   // 같은 글은 5분 동안 결과를 다시 써요 (AI 를 또 부르지 않아요)
  const COND = /(되는|가능|있는|없는|추천|어디|근처|가까운|하는|할 수|싶|찾|원해|해주|까요|인가요|\?|？|where|can i|can you|near|best|looking|want|find|recommend|ở đâu|gần|có thể|muốn|tìm|cho tôi|可能|可以|哪里|哪裡|附近|推荐|推薦|想|找|有没有|有沒有|おすすめ|できる|近く|探し|たい|где|рядом|хочу|найти|où|près|cherche|veux|in der nähe|suche|möchte|dónde|cerca|busco|quiero|कहाँ|पास|ढूं|ต้องการ|ใกล้|ที่ไหน|หา|di mana|dekat|cari|ingin)/i;
  const sentenceLike = q => (q.split(/\s+/).filter(Boolean).length >= 3 || q.length >= 12) && COND.test(q);
  // 조건 낱말(13개 언어): 지원 항목(임산부 · 어린이 · 커플 · 픽업 · 카드 · 샤워) · 한국어 응대 — 도시 · 분야 이름과 섞인 나열이면 AI 가 조건으로 바꿔 줘요
  const FEATW = /(임산부|산모|임신|키즈|어린이|아이|아기|커플|픽업|송영|카드|샤워|한국어|pregnan|prenatal|kids?\b|child|couple|pick-?\s?up|shuttle|card|shower|korean|bà bầu|mang thai|trẻ em|cặp đôi|đưa đón|thẻ|vòi sen|tiếng hàn|妊婦|キッズ|子供|子ども|カップル|送迎|カード|シャワー|韓国語|孕妇|孕婦|儿童|兒童|情侣|情侶|接送|刷卡|淋浴|韩语|韓語|беремен|дет|пара|трансфер|карт|душ|корей|enceinte|enfant|navette|carte|douche|coréen|schwanger|kinder|paar|abholung|karte|dusche|koreanisch|embarazada|niños|pareja|recogida|tarjeta|ducha|coreano|गर्भवती|बच्चों|कपल|पिकअप|कार्ड|शावर|कोरियाई|ตั้งครรภ์|เด็ก|คู่รัก|รับส่ง|บัตร|ฝักบัว|เกาหลี|hamil|anak|pasangan|jemput|kartu|korea)/i;
  const keywordList = q => q.split(/\s+/).filter(Boolean).length >= 2 && FEATW.test(q);
  const hasResults = () => !!document.querySelector("#shopGrid .shop") && !document.querySelector("#shopGrid .empty");
  const modeOf = q => {
    if (q.length < 2) return "none";
    if (typeof window.UD_nameHits === "function" && window.UD_nameHits(q) >= 1) return "name";
    if (sentenceLike(q) || keywordList(q)) return "ai";
    return hasResults() ? "name" : "ask";
  };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dev = () => { try { let v = localStorage.getItem("ud_dev"); if (!v) { v = "d" + Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2); localStorage.setItem("ud_dev", v); } return v; } catch (e) { return "d" + Math.random().toString(36).slice(2) + "xxxxxxxx"; } };
  // 검색창 안쪽 오른쪽(✕ 왼쪽)에 붙는 작은 글: AI 대상 입력일 때 "엉클AI가 찾고 있어요" · AI 를 부르는 동안은 점 3개가 깜빡여요 (자리는 늘 같아 흔들리지 않아요)
  const hint = document.createElement("div"); hint.id = "nlHint"; hint.className = "nl-fhint"; hint.hidden = true; hint.setAttribute("role", "status");
  hint.innerHTML = '<span class="nl-t"></span><i class="nl-d" aria-hidden="true"><b></b><b></b><b></b></i>'; document.body.appendChild(hint);
  const hintT = hint.firstChild;
  const vocab = () => ({
    cities: CITIES.filter(c => cityState(c.id) === "active").map(c => [c.id, [c.name.ko, c.name.en].filter(Boolean).join(" / ")]),
    cats: CATEGORIES.map(c => [c.id, ((c.name && c.name.en) || "") + " — " + ((c.desc && c.desc.en) || "")]),
  });
  function redraw() { drawCities(); drawNear(); drawCats(); drawShops(); if (window.UDMAP && UDMAP.sync) UDMAP.sync(); }
  function chips() {
    if (!found) return "";
    const c = [];
    if (found.city) c.push(["city", cityName(found.city)]);
    if (found.cat) { const g = CATEGORIES.find(x => x.id === found.cat); if (g) c.push(["cat", tx(g.name)]); }
    found.feat.forEach(k => c.push(["feat:" + k, ui("ft_" + k)]));
    if (found.ko) c.push(["ko", ui("nl_ko")]);
    if (found.q) c.push(["q", "“" + found.q + "”"]);
    return c.map(x => `<button type="button" class="chip on nl-chip" data-rm="${esc(x[0])}" aria-label="${esc(x[1])} ✕">${esc(x[1])} ✕</button>`).join("");
  }
  function draw() {
    const q = inp.value.trim();
    const wantBtn = !found && !msg && (busy || q.length >= 2);
    const aiHint = wantBtn && (busy || modeOf(q) === "ai");   // AI 대상 입력일 때만 (업체 이름 검색 · 결과가 나온 뒤에는 숨김)
    bar.hidden = !wantBtn; hint.hidden = !aiHint;
    if (busy) hint.setAttribute("data-busy", ""); else hint.removeAttribute("data-busy");
    bar.innerHTML = wantBtn ? `<button type="button" class="nl-go" id="nlGo" aria-label="${esc(ui("nl_aria"))}" title="${esc(ui("nl_aria"))}" ${busy ? 'disabled aria-busy="true"' : ""}><svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" focusable="false"><path d="M12 19V5M5.5 11.5 12 5l6.5 6.5" fill="none" stroke="#fff" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg></button>` : "";
    place();
    const show = found || msg;
    box.hidden = !show;
    if (!show) { box.innerHTML = ""; const g = document.getElementById("nlGo"); if (g) g.onclick = start; return; }
    let h = "";
    if (found) {
      h = `<div class="nl-row"><b>${ui("nl_found")}</b>${chips()}<button type="button" class="chip nl-undo" id="nlUndo">${ui("nl_undo")}</button></div>` +
        (found.skip && found.skip.length ? `<div class="nl-note">${ui("nl_skip")}</div>` : "");
    } else if (msg) {
      h = `<div class="nl-note" role="status">${esc(msg)}${ask ? ` <button type="button" class="chip" id="nlAsk">${esc(ui("nl_ask"))}</button>` : ""}</div>`;
    }
    box.innerHTML = h;
    const go = document.getElementById("nlGo"); if (go) go.onclick = start;
    const ak = document.getElementById("nlAsk"); if (ak) ak.onclick = run;
    const un = document.getElementById("nlUndo"); if (un) un.onclick = undo;
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => remove(b.dataset.rm));
  }
  // 버튼은 검색창 안쪽 오른쪽 끝에 붙여요 (검색창이 머리글에 있어 위치를 재서 맞춰요)
  function place() {
    const r = inp.getBoundingClientRect();
    if (bar.hidden || !r.width || !r.height) { inp.style.paddingRight = ""; inp.style.removeProperty("--nl-shift"); hint.style.visibility = bar.style.visibility = r.width ? "" : "hidden"; return; }
    bar.style.visibility = hint.style.visibility = "";
    const bh = Math.max(30, Math.min(38, r.height - 4)), bw = bh;
    bar.style.width = bw + "px"; bar.style.height = bh + "px";
    bar.style.top = Math.round(r.top + (r.height - bh) / 2) + "px";
    bar.style.left = Math.round(r.right - 6 - bw) + "px";
    inp.style.paddingRight = (bw + 14) + "px";
    // 안내 글: 버튼 왼쪽 · 브라우저 ✕(약 24px) 왼쪽 빈 곳 · 입력한 글이 우선 → 자리가 모자라면 짧은 형태("✦ 엉클AI") → 그래도 모자라면 숨김
    inp.style.removeProperty("--nl-shift");
    if (hint.hidden) return;
    const MIN_TEXT = 130, X_W = 24, GAP = 8;
    const avail = r.width - 14 - (bw + 14) - X_W - GAP - MIN_TEXT;   // 안내 글에 쓸 수 있는 폭
    let shown = "";
    for (const k of ["nl_busy", "nl_busy_s"]) { hintT.textContent = ui(k); hint.style.visibility = "hidden"; hint.style.left = "0px"; if (hint.offsetWidth <= avail) { shown = k; break; } }
    if (!shown) { hint.style.visibility = "hidden"; hintT.textContent = ""; return; }
    const hw = hint.offsetWidth, hh = Math.min(r.height, 38);
    hint.style.visibility = ""; hint.style.height = hh + "px";
    hint.style.top = Math.round(r.top + (r.height - hh) / 2) + "px";
    hint.style.left = Math.round(r.right - 6 - bw - X_W - hw) + "px";
    inp.style.paddingRight = Math.round(bw + 14 + X_W + hw + GAP) + "px";
    // 브라우저 ✕ 는 글자 칸 오른쪽 끝에 있어서, 안내 글 오른쪽(버튼 바로 왼쪽 4px)으로 밀어요
    const cr = r.right - (parseFloat(getComputedStyle(inp).borderRightWidth) || 0) - (bw + 14 + X_W + hw + GAP);
    inp.style.setProperty("--nl-shift", Math.max(0, Math.round(r.right - 6 - bw - 4 - cr)) + "px");
    hint.setAttribute("aria-label", ui("nl_busy"));
  }
  let pt = 0; const pl = () => { if (!pt) pt = requestAnimationFrame(() => { pt = 0; place(); }); };
  addEventListener("scroll", pl, { passive: true }); addEventListener("resize", pl);
  // ↑ 버튼 · 엔터: 입력을 보고 갈라요 (AI 는 문장일 때만)
  function start() {
    const q = inp.value.trim().slice(0, 120); if (busy || found || q.length < 2) return;
    const m = modeOf(q);
    if (m === "name") { inp.blur(); const g = document.getElementById("shopGrid"), hd = document.querySelector("header.top"); if (g) scrollTo({ top: g.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0) - 10, behavior: "smooth" }); return; }
    if (m === "ask") { ask = true; msg = ui("nl_noname"); draw(); return; }
    run();
  }
  async function run() {
    const q = inp.value.trim().slice(0, 120); if (busy || q.length < 2) return;
    const ck = lang + "|" + q.toLowerCase(), hit = cache.get(ck);
    if (hit && Date.now() - hit.t < 300000) { msg = ""; ask = false; apply(hit.f); draw(); inp.style.paddingRight = ""; if (found || msg) { const hd = document.querySelector("header.top"); scrollTo({ top: box.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0) - 10, behavior: "smooth" }); } return; }
    busy = true; msg = ""; ask = false; draw();
    try {
      const r = await fetch(`${SUPA.url}/functions/v1/search-nl`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPA.key, Authorization: "Bearer " + (window.UD_TOKEN || SUPA.key) },
        body: JSON.stringify({ q, lang, dev: dev(), v: vocab() }),
      });
      const j = await r.json();
      if (!j || !j.ok || !j.f) throw new Error("fail");
      cache.set(ck, { t: Date.now(), f: j.f });
      apply(j.f);
    } catch (e) { msg = ui("nl_fail"); }
    busy = false; draw();
    inp.style.paddingRight = "";
    if (found || msg) { const hd = document.querySelector("header.top"); scrollTo({ top: box.getBoundingClientRect().top + scrollY - (hd ? hd.offsetHeight : 0) - 10, behavior: "smooth" }); }
  }
  function apply(f) {
    const feat = (f.feat || []).filter(k => FK.includes(k));
    const city = f.city && CITIES.some(c => c.id === f.city && cityState(c.id) === "active") ? f.city : null;
    const cat = f.cat && CATEGORIES.some(c => c.id === f.cat) ? f.cat : null;
    const ko = f.ko === true, q = (f.q || "").trim();
    if (!city && !cat && !feat.length && !ko && !q) { msg = ui("nl_none"); return; }
    prev = { city: state.city, cat: state.cat, feat: state.feat.slice(), ko: !!state.ko, q: state.q };
    if (city) state.city = city;
    if (cat) state.cat = cat;
    if (feat.length) state.feat = feat;
    state.ko = ko; state.q = q; inp.value = q; window.NL_Q = q;
    found = { city, cat, feat, ko, q, skip: f.skip || [] };
    redraw();
  }
  function remove(k) {
    if (!found) return;
    if (k === "city") { state.city = "all"; found.city = null; }
    else if (k === "cat") { state.cat = ""; found.cat = null; }
    else if (k === "ko") { state.ko = false; found.ko = false; }
    else if (k === "q") { state.q = ""; inp.value = ""; found.q = ""; }
    else if (k.indexOf("feat:") === 0) { const f = k.slice(5); state.feat = state.feat.filter(x => x !== f); found.feat = found.feat.filter(x => x !== f); }
    if (!found.city && !found.cat && !found.feat.length && !found.ko && !found.q) found = null;
    redraw(); draw();
  }
  function undo() {
    if (prev) { state.city = prev.city; state.cat = prev.cat; state.feat = prev.feat; state.ko = prev.ko; state.q = prev.q; inp.value = prev.q; }
    found = null; prev = null; msg = ""; ask = false; redraw(); draw();
  }
  inp.addEventListener("keydown", e => { if (e.key === "Enter" && !e.isComposing && e.keyCode !== 229 && !busy && !found && inp.value.trim().length >= 2) { e.preventDefault(); start(); } });
  inp.addEventListener("input", () => { if (found) { found = null; prev = null; } msg = ""; ask = false; draw(); });
  draw();
})();

/* ✨ 문장으로 찾기 — 손님이 버튼을 눌렀을 때만 AI(Edge Function search-nl)가 문장을 조건으로 바꿔 줘요 (자동 실행 없음 · 글은 저장 안 함) */
(function () {
  const box = document.getElementById("nlBox");
  const inp = document.getElementById("search");
  if (!box || !inp || typeof state === "undefined" || typeof SUPA === "undefined") return;
  const FK = ["pickup", "card", "couple", "shower", "kids", "pregnant"];
  const bar = document.createElement("div"); bar.id = "nlBar"; bar.className = "nl-bar"; bar.hidden = true; document.body.appendChild(bar);
  let busy = false, prev = null, found = null, msg = "";
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const dev = () => { try { let v = localStorage.getItem("ud_dev"); if (!v) { v = "d" + Math.random().toString(36).slice(2) + Date.now().toString(36) + Math.random().toString(36).slice(2); localStorage.setItem("ud_dev", v); } return v; } catch (e) { return "d" + Math.random().toString(36).slice(2) + "xxxxxxxx"; } };
  const long = q => q.length >= 10 || q.split(/\s+/).filter(Boolean).length >= 3;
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
    const wantBtn = !found && !msg && (busy || long(q));
    bar.hidden = !wantBtn;
    bar.innerHTML = wantBtn ? `<button type="button" class="nl-btn" id="nlGo" title="${esc(ui("nl_hint"))}" ${busy ? "disabled" : ""}>${busy ? ui("nl_busy") : ui("nl_btn")}</button>` : "";
    place();
    const show = found || msg;
    box.hidden = !show;
    if (!show) { box.innerHTML = ""; const g = document.getElementById("nlGo"); if (g) g.onclick = run; return; }
    let h = "";
    if (found) {
      h = `<div class="nl-row"><b>${ui("nl_found")}</b>${chips()}<button type="button" class="chip nl-undo" id="nlUndo">${ui("nl_undo")}</button></div>` +
        (found.skip && found.skip.length ? `<div class="nl-note">${ui("nl_skip")}</div>` : "");
    } else if (msg) {
      h = `<div class="nl-note" role="status">${esc(msg)}</div>`;
    }
    box.innerHTML = h;
    const go = document.getElementById("nlGo"); if (go) go.onclick = run;
    const un = document.getElementById("nlUndo"); if (un) un.onclick = undo;
    box.querySelectorAll("[data-rm]").forEach(b => b.onclick = () => remove(b.dataset.rm));
  }
  // 버튼은 검색창 안쪽 오른쪽 끝에 붙여요 (검색창이 머리글에 있어 위치를 재서 맞춰요)
  function place() {
    const r = inp.getBoundingClientRect();
    if (bar.hidden || !r.width || !r.height) { inp.style.paddingRight = ""; if (!r.width) bar.style.visibility = "hidden"; return; }
    bar.style.visibility = "";
    const bh = Math.max(26, Math.min(36, r.height - 8)), bw = bar.offsetWidth;
    bar.style.height = bh + "px";
    bar.style.top = Math.round(r.top + (r.height - bh) / 2) + "px";
    bar.style.left = Math.round(r.right - 38 - bw) + "px";
    inp.style.paddingRight = (bw + 46) + "px";
  }
  let pt = 0; const pl = () => { if (!pt) pt = requestAnimationFrame(() => { pt = 0; place(); }); };
  addEventListener("scroll", pl, { passive: true }); addEventListener("resize", pl);
  async function run() {
    const q = inp.value.trim().slice(0, 120); if (busy || q.length < 2) return;
    busy = true; msg = ""; draw();
    try {
      const r = await fetch(`${SUPA.url}/functions/v1/search-nl`, {
        method: "POST",
        headers: { "Content-Type": "application/json", apikey: SUPA.key, Authorization: "Bearer " + (window.UD_TOKEN || SUPA.key) },
        body: JSON.stringify({ q, lang, dev: dev(), v: vocab() }),
      });
      const j = await r.json();
      if (!j || !j.ok || !j.f) throw new Error("fail");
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
    state.ko = ko; state.q = q; inp.value = q;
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
    found = null; prev = null; msg = ""; redraw(); draw();
  }
  inp.addEventListener("input", () => { if (found) { found = null; prev = null; } msg = ""; draw(); });
  draw();
})();

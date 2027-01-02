/* 🧳 여행자 정보 › 환전소 (손님 화면 · 새 디자인)
   - 자료: DB 함수 exchange_public() 한 곳에서만 읽어요 (공개된 곳 · 연락처 없음 · 시세는 48시간 안의 최신 1건)
   - 손님 화면에는 환전소 전화 · 잘로 · 카톡 · 메일을 싣지 않아요 (DB 에서도 이 함수가 주지 않아요)
   - 계산기는 '선택한 환전소가 입력한 시세'로만 계산해요 (보정값 · 가상 수치 없음) · 도시에 시세가 한 곳도 없으면 계산기 자체를 숨겨요
   - '영업시간 내 · 외' 는 hours_text 가 '07:00–20:00' 한 구간으로 분명할 때만 베트남 시간으로 계산해요
   - 위치는 손님이 누를 때만 읽고 저장 · 전송하지 않아요 · 구글 지도는 '지도'를 누르기 전에는 불러오지 않아요 */
(() => {
  if (typeof drawCommon === "function") drawCommon();
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const t = (k, v) => ui(k, v);
  const VI_LINE = "Làm ơn chở tôi đến địa chỉ này:";
  const VN = "Asia/Ho_Chi_Minh", LOC = lang === "zh" ? "zh-CN" : lang;
  const KINDS = [["gold", "exKGold"], ["bank", "exKBank"], ["airport", "exKAir"], ["other", "exKOther"]];
  const kindOf = k => (k === "gold" || k === "bank" || k === "airport") ? k : "other";
  const CDB = () => (typeof CITY_DB !== "undefined" ? CITY_DB : []);
  const cityName = id => { const c = CDB().find(x => x.id === id); return c ? (c.name[lang] || c.name.en || c.name.ko) : id; };
  const cityOrder = id => { const i = CDB().findIndex(x => x.id === id); return i < 0 ? 99 : i; };
  const cityGeo = id => { const c = CDB().find(x => x.id === id); return c && c.geo; };
  const hav = (a, b) => { const p = Math.PI / 180, x = (b[1] - a[1]) * p * Math.cos((a[0] + b[0]) / 2 * p), y = (b[0] - a[0]) * p; return 6371 * Math.hypot(x, y); };
  const fmtD = km => km < 1 ? Math.round(km * 100) * 10 + " m" : km.toFixed(1) + " km";
  const num = n => Number(n).toLocaleString("en-US");
  const isPC = () => matchMedia("(min-width: 1024px)").matches;
  const fmtT = iso => { try { return new Intl.DateTimeFormat(LOC, { timeZone: VN, month: "short", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)); } catch (e) { return String(iso).slice(5, 16).replace("T", " "); } };

  let ALL = [], city = "", area = "", kind = "", view = "list", origin = null, nearOn = false, sel = "";
  let NUMS = {}, calc = { cur: "usd", amt: "100", shop: "", noRate: false }, gmap = null, markers = [], mapP = null, mapOk = false, fitKey = "";
  const byId = id => ALL.find(r => r.id === id);

  /* ───── 자료 계산 ───── */
  const inCity = () => ALL.filter(r => r.city === city);
  const prim = r => { const x = r.rate; if (!x) return null; if (x.usd100_vnd) return { key: "usd", v: +x.usd100_vnd, lbl: "exRLblUsd" }; if (x.krw50000_vnd) return { key: "krw", v: +x.krw50000_vnd, lbl: "exRLblKrw" }; return null; };
  function avgs(rows) {      // 같은 도시에서 '어제 시세'가 아닌 시세가 3곳 이상일 때만 평균을 내요
    const a = { usd: [], krw: [] };
    rows.forEach(r => { const p = prim(r); if (p && !r.rate.stale) a[p.key].push(p.v); });
    const o = {}; for (const k in a) if (a[k].length >= 3) o[k] = a[k].reduce((s, v) => s + v, 0) / a[k].length;
    return o;
  }
  function hoursOpen(s) {    // true · false · null(분명하지 않으면 칩을 숨겨요)
    if (!s) return null;
    const m = String(s).match(/^\s*(?:매일|daily|everyday)?\s*(\d{1,2})[:h](\d{2})\s*[~\-–—]\s*(\d{1,2})[:h](\d{2})\s*$/i); if (!m) return null;
    if (+m[1] > 24 || +m[3] > 24 || +m[2] > 59 || +m[4] > 59) return null;
    const a = +m[1] * 60 + +m[2], b0 = +m[3] * 60 + +m[4];
    let n; try { const p = new Intl.DateTimeFormat("en-GB", { timeZone: VN, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date()); n = +p.find(x => x.type === "hour").value * 60 + +p.find(x => x.type === "minute").value; } catch (e) { return null; }
    return b0 > a ? (n >= a && n < b0) : (n >= a || n < b0);
  }
  const rowsNow = () => inCity().filter(r => (!area || r.area === area) && (!kind || kindOf(r.kind) === kind));
  function ordered() {
    const out = rowsNow();
    if (nearOn && origin) out.forEach(r => { r._d = r.lat != null && r.lng != null ? hav(origin, [r.lat, r.lng]) : null; });
    out.sort((a, b) => {
      if (nearOn && origin) { if (a._d != null && b._d != null) return a._d - b._d; if (a._d != null) return -1; if (b._d != null) return 1; }
      return (a.sort - b.sort) || String(a.name).localeCompare(String(b.name));
    });
    return out;
  }

  /* ───── 머리글 · 계산기 ───── */
  function drawHead() {
    const cities = [...new Set(ALL.map(r => r.city))].sort((a, b) => cityOrder(a) - cityOrder(b));
    $("exCity").innerHTML = cities.map(c => `<option value="${esc(c)}"${c === city ? " selected" : ""}>${esc(cityName(c))}</option>`).join("");
    $("exCity").hidden = cities.length < 2; $("exCity").setAttribute("aria-label", t("exLabCity"));
    $("exTitle").textContent = t("exCityTitle", { c: cityName(city) });
    const latest = inCity().filter(r => r.rate).map(r => r.rate.rate_at).sort().pop();
    $("exBasis").textContent = latest ? t("exBasis", { t: fmtT(latest) }) : t("exNote");
  }
  function buildCalc() {
    const box = $("exCalc"), rated = inCity().filter(r => r.rate);
    if (!rated.length) { box.hidden = true; box.innerHTML = ""; calc.shop = ""; return; }
    if (!calc.shop || !rated.some(r => r.id === calc.shop)) { calc.shop = (ordered().find(r => r.rate) || rated[0]).id; calc.noRate = false; }
    const sh = byId(calc.shop).rate;
    if (calc.cur === "usd" && !sh.usd100_vnd) { calc.cur = "krw"; calc.amt = "500000"; } else if (calc.cur === "krw" && !sh.krw50000_vnd && sh.usd100_vnd) { calc.cur = "usd"; calc.amt = "100"; }
    box.hidden = false;
    box.setAttribute("role", "group"); box.setAttribute("aria-label", t("exCalcT"));
    box.innerHTML = `<div class="xc-cur" role="group"><button type="button" data-cur="usd">${esc(t("exCalcUsd"))}</button><button type="button" data-cur="krw">${esc(t("exCalcKrw"))}</button></div>
      <label class="xc-in"><span class="xc-pre" id="xcPre" aria-hidden="true"></span><input id="xcAmt" inputmode="decimal" autocomplete="off" maxlength="10" aria-label="${esc(t("exCalcIn"))}"></label>
      <div class="xc-out"><small>${esc(t("exCalcOut"))}</small><output id="xcOut" aria-live="polite"></output></div>
      <p class="xc-for" id="xcFor"></p><p class="xc-note" id="xcNote" role="status"></p>
      <div class="xc-q"><button type="button" data-q="krw:100000">₩100,000</button><button type="button" data-q="krw:500000">₩500,000</button><button type="button" data-q="usd:100">$100</button><button type="button" data-q="usd:500">$500</button></div>`;
    $("xcAmt").value = calc.amt; updateCalc();
  }
  function updateCalc() {
    if ($("exCalc").hidden || !$("xcAmt")) return;
    const sh = byId(calc.shop), rt = sh && sh.rate, amt = parseFloat(calc.amt);
    const per = rt ? (calc.cur === "usd" ? (rt.usd100_vnd || 0) / 100 : (rt.krw50000_vnd || 0) / 50000) : 0;
    document.querySelectorAll("#exCalc [data-cur]").forEach(b => b.setAttribute("aria-pressed", b.dataset.cur === calc.cur ? "true" : "false"));
    $("xcPre").textContent = calc.cur === "usd" ? "$" : "₩";
    $("xcOut").textContent = per && isFinite(amt) && amt > 0 ? num(Math.round(amt * per)) + "₫" : "—";
    $("xcFor").innerHTML = `<b>${esc(sh ? sh.name : "")}</b> · ${esc(t("exCalcFor"))}`;
    $("xcNote").textContent = calc.noRate ? t("exCalcNoRate") : (!per ? t("exCalcNoCur") : "");
  }

  /* ───── 필터 ───── */
  const pill = (v, label, on, attr) => `<button type="button" ${attr}="${esc(v)}" aria-pressed="${on ? "true" : "false"}">${esc(label)}</button>`;
  function drawFilter() {
    const base = inCity(), ks = new Set(base.map(r => kindOf(r.kind))), kl = KINDS.filter(([k]) => ks.has(k));
    $("exKinds").hidden = kl.length < 2; $("exKinds").innerHTML = kl.length < 2 ? "" : pill("", t("exAll"), !kind, "data-k") + kl.map(([k, key]) => pill(k, t(key), kind === k, "data-k")).join("");
    $("exKinds").setAttribute("aria-label", t("exLabKind"));
    const areas = [...new Set(base.filter(r => !kind || kindOf(r.kind) === kind).map(r => r.area).filter(Boolean))];
    $("exAreas").hidden = areas.length < 2; $("exAreas").innerHTML = areas.length < 2 ? "" : pill("", t("exAll"), !area, "data-a") + areas.map(a => pill(a, a, area === a, "data-a")).join("");
    $("exAreas").setAttribute("aria-label", t("exLabArea"));
    $("exNear").textContent = t("exNear").replace(/^📍\s*/, ""); $("exNear").setAttribute("aria-pressed", nearOn ? "true" : "false");
  }

  /* ───── 카드 ───── */
  function cardHtml(r) {
    const p = prim(r), n = NUMS[r.id], w = r.warn_note && (r.warn_note[lang] || r.warn_note.en || r.warn_note.ko || r.warn_note.vi);
    const op = hoursOpen(r.hours_text), kd = kindOf(r.kind), kl = (KINDS.find(x => x[0] === kd) || KINDS[3])[1];
    const av = p && !r.rate.stale ? avgs(inCity())[p.key] : null;
    let avl = ""; if (av) { const d = (p.v - av) / av * 100; avl = `<em>${esc(t("exAvg", { p: (d > 0.04 ? "+" : d < -0.04 ? "−" : "±") + Math.abs(d).toFixed(1) + "%" }))}</em>`; }
    const at = p ? `<span class="xr-at">${r.rate.stale ? esc(t("exRateOld")) + " · " : ""}${esc(t("exAsOf", { t: fmtT(r.rate.rate_at) }))}</span>` : "";
    const numBox = p ? `<div class="xr-num${r.rate.stale ? " old" : ""}"><small>${esc(t(p.lbl))}</small><strong>${num(p.v)}₫</strong>${avl}</div>` : "";
    const cur = (r.currencies || []).length ? `<p class="xr-cur">${esc(t("exCur"))} ${esc(r.currencies.join(" · "))}</p>` : "";
    const walk = nearOn && origin && r._d != null ? `<span class="dist">${esc(t("exWalk", { m: Math.max(1, Math.round(r._d * 1.3 / 4.8 * 60)), d: fmtD(r._d) }))}</span>` : "";
    const hrs = r.hours_text ? `<span>${esc(t("exHours"))} ${esc(r.hours_text)}</span>` : "";
    const meta = walk || hrs ? `<p class="xr-meta">${walk}${hrs}</p>` : "";
    const sub = r.name_local && r.name_local !== r.name ? `<span class="xr-loc">${esc(r.name_local)}</span>` : "";
    const has = !!(r.address || "").trim();
    return `<article class="xr${r.id === sel ? " sel" : ""}" data-id="${esc(r.id)}">
      <div class="xr-top">${n ? `<span class="xr-no" aria-hidden="true">${n}</span>` : ""}<span class="xr-kind">${esc(t(kl))}</span>${op === null ? "" : `<span class="xr-open${op ? "" : " out"}">${esc(t(op ? "exOpenIn" : "exOpenOut"))}</span>`}${r.verify_level === "review" ? "" : `<span class="xr-ok">${esc(t(r.verify_level === "uncle" ? "exLvUncle" : "exLvRate"))}</span>`}${at}</div>
      <div class="xr-mid"><div><h3 class="xr-name"><button type="button" data-sel="${esc(r.id)}">${esc(r.name)}</button>${sub}</h3>${has ? `<p class="xr-addr">${esc(r.address)}</p>` : `<p class="xr-addr">${esc(t("exNoAddr"))}</p>`}${cur}</div>${numBox}</div>
      ${w ? `<p class="xr-warn"><b>${esc(t("exWarnLbl"))}</b>${esc(w)}</p>` : ""}${meta}
      ${has ? `<div class="xr-act"><button type="button" class="xr-copy" data-copy="${esc(r.id)}">${esc(t("exCopy"))}</button><button type="button" class="xr-show" data-show="${esc(r.id)}" aria-label="${esc(t("exShowAria", { name: r.name }))}">${esc(t("exShow"))}</button></div>` : ""}
    </article>`;
  }
  function drawList() {
    const rows = ordered(); NUMS = {}; let k = 0; rows.forEach(r => { if (r.lat != null && r.lng != null) NUMS[r.id] = ++k; });
    $("exCount").textContent = t("exShown", { n: rows.length });
    $("exList").innerHTML = rows.length ? rows.map(cardHtml).join("") : `<p class="ex-empty">${esc(t("exEmpty"))}</p>`;
    drawSel();
    return rows;
  }
  function drawSel() { const r = sel && byId(sel); $("exSelCard").innerHTML = r && r.city === city ? cardHtml(r) : ""; }

  /* ───── 지도 ───── */
  function loadMaps() {
    if (mapP) return mapP;
    return (mapP = new Promise(ok => {
      if (typeof GMAPS === "undefined" || !GMAPS.key || (typeof LIVE !== "undefined" && LIVE.bot)) return ok(false);
      const to = setTimeout(() => ok(false), 15000);
      window.gm_authFailure = () => { clearTimeout(to); ok(false); };
      window.__exMapReady = () => { clearTimeout(to); ok(true); };
      const s = document.createElement("script"); s.async = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(GMAPS.key) + "&loading=async&callback=__exMapReady&v=quarterly&language=" + (lang === "zh" ? "zh-CN" : lang);
      s.onerror = () => { clearTimeout(to); ok(false); }; document.head.appendChild(s);
    }));
  }
  function placeholder() { if (mapOk) return; $("exMap").innerHTML = `<div class="xm-ph"><button type="button" data-loadmap>${esc(t("exMapOpen"))}</button></div>`; }
  const pinIcon = on => ({ path: google.maps.SymbolPath.CIRCLE, scale: on ? 15 : 12, fillColor: on ? "#F06000" : "#0E2843", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 });
  function syncMarkers() {
    if (!mapOk) return;
    markers.forEach(m => m.setMap(null)); markers = [];
    const rows = ordered().filter(r => NUMS[r.id]); if (!rows.length) return;
    const b = new google.maps.LatLngBounds();
    rows.forEach(r => {
      const m = new google.maps.Marker({ map: gmap, position: { lat: r.lat, lng: r.lng }, title: r.name, icon: pinIcon(r.id === sel), label: { text: String(NUMS[r.id]), color: "#fff", fontSize: "12px", fontWeight: "700" }, zIndex: r.id === sel ? 9 : 1 });
      m._id = r.id; m.addListener("click", () => select(r.id, { pin: true })); markers.push(m); b.extend(m.getPosition());
    });
    if (nearOn && origin) b.extend({ lat: origin[0], lng: origin[1] });
    const key = [city, kind, area, nearOn].join("|");
    if (key !== fitKey) { fitKey = key; rows.length === 1 ? (gmap.setCenter(b.getCenter()), gmap.setZoom(16)) : gmap.fitBounds(b, 40); }
  }
  async function showMap() {
    const host = $("exMap");
    if (!mapOk) {
      host.innerHTML = "";
      if (!(await loadMaps())) { mapOk = false; view = "list"; document.body.classList.remove("ex-mv"); $("exNote").textContent = t("exMapFail"); placeholder(); syncSeg(); return; }
      gmap = new google.maps.Map(host, { center: { lat: 16.05, lng: 108.2 }, zoom: 12, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: "greedy" });
      mapOk = true; fitKey = "";
    }
    syncMarkers();
  }

  /* ───── 선택 · 보기 전환 ───── */
  function select(id, o = {}) {
    sel = id; const r = byId(id); if (!r) return;
    document.querySelectorAll("#exList .xr").forEach(e => e.classList.toggle("sel", e.dataset.id === id));
    drawSel();
    if (r.rate) {
      const had = $("xcAmt") ? $("xcAmt").value : calc.amt; calc.shop = id; calc.noRate = false; calc.amt = had;
      if (calc.cur === "usd" && !r.rate.usd100_vnd && r.rate.krw50000_vnd) { calc.cur = "krw"; calc.amt = "500000"; } else if (calc.cur === "krw" && !r.rate.krw50000_vnd && r.rate.usd100_vnd) { calc.cur = "usd"; calc.amt = "100"; }
      if ($("xcAmt")) $("xcAmt").value = calc.amt; updateCalc();
    } else { calc.noRate = !!calc.shop; updateCalc(); }
    if (mapOk) { markers.forEach(m => { m.setIcon(pinIcon(m._id === id)); m.setZIndex(m._id === id ? 9 : 1); }); if (r.lat != null) gmap.panTo({ lat: r.lat, lng: r.lng }); }
    if (o.pin && isPC()) { const el = document.querySelector('#exList .xr[data-id="' + CSS.escape(id) + '"]'); if (el) el.scrollIntoView({ block: "nearest", behavior: "smooth" }); }
  }
  function syncSeg() { $("exBList").textContent = t("exList"); $("exBMap").textContent = t("exMap"); $("exBList").classList.toggle("on", view === "list"); $("exBMap").classList.toggle("on", view === "map"); $("exBList").setAttribute("aria-pressed", view === "list"); $("exBMap").setAttribute("aria-pressed", view === "map"); }
  function drawAll(o = {}) {
    drawHead(); if (!o.keepCalc) buildCalc(); drawFilter(); drawList(); syncSeg();
    document.body.classList.toggle("ex-mv", view === "map" && !isPC());
    if (mapOk) syncMarkers(); else if (isPC()) placeholder();
  }

  /* ───── 창 (기사님께 보여주기 · 기준 안내) ───── */
  function sheet(html, cls, label) {
    const last = document.activeElement, d = document.createElement("div"); d.className = "ex-dim"; d.id = "exDim"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", label);
    d.innerHTML = `<div class="ex-sheet ${cls}">${html}</div>`; document.body.appendChild(d); document.body.style.overflow = "hidden";
    const key = e => { if (e.key === "Escape") close(); };
    const close = () => { d.remove(); document.body.style.overflow = ""; removeEventListener("keydown", key); if (last && last.focus) last.focus(); };
    addEventListener("keydown", key); d.onclick = e => { if (e.target === d) close(); };
    return { el: d, close };
  }
  async function copyText(txt) {
    try { await navigator.clipboard.writeText(txt); return true; } catch (e) {}
    const i = document.createElement("textarea"); i.value = txt; i.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(i); i.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} i.remove(); return ok;
  }
  function openTaxi(id) {
    const r = byId(id); if (!r || !(r.address || "").trim()) return;
    const gm = "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([r.name_local || r.name, r.address].filter(Boolean).join(" "));
    const s = sheet(`<p class="ex-sh-t">${esc(t("exTaxiTitle"))}</p><p class="ex-vi" lang="vi">${esc(VI_LINE)}</p><p class="ex-sh-n">${esc(r.name)}</p><p class="ex-sh-a">${esc(r.address)}</p><p class="ex-sh-st" id="exSt" role="status" aria-live="polite"></p>
      <div class="ex-sh-b"><button type="button" class="ex-big" id="exCp">${esc(t("exCopy"))}</button><a class="ex-big alt" href="${esc(gm)}" target="_blank" rel="noopener noreferrer">${esc(t("exGmap"))}</a><button type="button" class="ex-x" id="exCl">${esc(t("exClose"))}</button></div>`, "ctr", t("exTaxiTitle"));
    s.el.querySelector("#exCl").onclick = s.close;
    s.el.querySelector("#exCp").onclick = async () => { const ok = await copyText(`${VI_LINE}\n${r.name}\n${r.address}`); s.el.querySelector("#exSt").textContent = ok ? "✓ " + t("exCopied") : t("exCopyFail"); };
    s.el.querySelector("#exCp").focus();
    if (typeof LIVE !== "undefined" && LIVE.track) LIVE.track("travel");
  }
  function openInfo() {
    const s = sheet(`<div class="ex-info"><h2>${esc(t("exInfoT"))}</h2><p>${esc(t("exInfoB"))}</p><p>${esc(t("exLaw"))}</p><p>${esc(t("exFoot"))}</p></div><div class="ex-sh-b"><button type="button" class="ex-x" id="exCl">${esc(t("exClose"))}</button></div>`, "", t("exInfoT"));
    s.el.querySelector("#exCl").onclick = s.close; s.el.querySelector("#exCl").focus();
  }

  /* ───── 내 위치 ───── */
  function useMe() {
    if (nearOn) { nearOn = false; origin = null; $("exNote").textContent = ""; fitKey = ""; drawAll({ keepCalc: true }); return; }
    if (!navigator.geolocation) { $("exNote").textContent = t("exLocOff"); return; }
    navigator.geolocation.getCurrentPosition(p => {
      origin = [p.coords.latitude, p.coords.longitude]; nearOn = true;   // 저장 · 전송하지 않아요 (이 화면 메모리에서만)
      const near = [...new Set(ALL.map(r => r.city))].map(c => ({ c, d: cityGeo(c) ? hav(origin, cityGeo(c)) : 1e9 })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 60 && city !== near.c) { city = near.c; area = ""; kind = ""; sel = ""; calc.shop = ""; }
      $("exNote").textContent = ""; fitKey = ""; drawAll();
    }, () => { $("exNote").textContent = t("exLocOff"); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
  }

  /* ───── 시작 ───── */
  async function init() {
    document.documentElement.lang = lang;
    $("exBack").textContent = t("exBack"); $("exInfoBtn").textContent = t("exInfoBtn");
    document.title = t("exTitle") + " · " + t("exBack") + " | " + (lang === "ko" ? "엉클데이 Uncle Day" : "Uncle Day");
    $("exChk").innerHTML = `<h2>${esc(t("exChkH"))}</h2>` + [1, 2, 3].map(i => `<details><summary>${esc(t("exC" + i + "T"))}</summary><p>${esc(t("exC" + i))}</p></details>`).join("");
    $("exSrc").textContent = t("exFoot"); $("exLaw").textContent = t("exLaw");
    $("exInfoBtn").onclick = openInfo;
    $("exCity").onchange = e => { city = e.target.value; area = ""; kind = ""; sel = ""; calc.shop = ""; calc.noRate = false; fitKey = ""; drawAll(); };
    $("exKinds").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; kind = b.dataset.k; area = ""; drawAll({ keepCalc: true }); };
    $("exAreas").onclick = e => { const b = e.target.closest("[data-a]"); if (!b) return; area = b.dataset.a; drawAll({ keepCalc: true }); };
    $("exSeg").onclick = async e => { const b = e.target.closest("[data-v]"); if (!b) return; view = b.dataset.v; document.body.classList.toggle("ex-mv", view === "map" && !isPC()); syncSeg(); if (view === "map") await showMap(); };
    $("exNear").onclick = useMe;
    addEventListener("resize", () => { document.body.classList.toggle("ex-mv", view === "map" && !isPC()); if (mapOk && gmap) google.maps.event.trigger(gmap, "resize"); });
    document.addEventListener("click", async e => {
      const a = e.target.closest("[data-sel]"); if (a) return select(a.dataset.sel);
      const s = e.target.closest("[data-show]"); if (s) return openTaxi(s.dataset.show);
      const c = e.target.closest("[data-copy]"); if (c) { const r = byId(c.dataset.copy), old = c.textContent; if (r && await copyText(r.address)) { c.textContent = t("exCopied"); setTimeout(() => { c.textContent = old; }, 1600); } else c.textContent = t("exCopyFail"); return; }
      if (e.target.closest("[data-loadmap]")) { await showMap(); return; }
      const u = e.target.closest("#exCalc [data-cur]"); if (u) { calc.cur = u.dataset.cur; calc.amt = calc.cur === "usd" ? "100" : "100000"; $("xcAmt").value = calc.amt; calc.noRate = false; updateCalc(); return; }
      const q = e.target.closest("#exCalc [data-q]"); if (q) { const [k, v] = q.dataset.q.split(":"); calc.cur = k; calc.amt = v; $("xcAmt").value = v; updateCalc(); }
    });
    document.addEventListener("input", e => { if (e.target.id !== "xcAmt") return; const v = e.target.value.replace(/[^0-9.]/g, "").replace(/(\..*)\./g, "$1"); if (v !== e.target.value) e.target.value = v; calc.amt = v; updateCalc(); });
    try {
      const j = await LIVE.rpc("exchange_public", {});
      ALL = Array.isArray(j) ? j : [];
    } catch (e) { $("exList").innerHTML = `<p class="ex-empty">${esc(t("exLoadErr"))}</p>`; return; }
    const cs = [...new Set(ALL.map(r => r.city))].sort((a, b) => cityOrder(a) - cityOrder(b)), fb = location.search.match(/[?&]city=([a-z]+)/);
    city = fb && cs.includes(fb[1]) ? fb[1] : cs.includes("danang") ? "danang" : (cs[0] || "");
    window.UDEX = { all: () => ALL, state: () => ({ city, area, kind, view, nearOn, sel, calc: { ...calc } }), open: openTaxi, setCity: c => { $("exCity").value = c; $("exCity").onchange({ target: $("exCity") }); } };
    if (!city) { $("exList").innerHTML = `<p class="ex-empty">${esc(t("exEmpty"))}</p>`; return; }
    drawAll();
  }
  init();
})();

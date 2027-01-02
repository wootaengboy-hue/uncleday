/* 🧳 여행자 정보 › 환전소 (1단계)
   - 자료: DB 함수 exchange_public() 한 곳에서만 읽어요 (공개된 곳 · 연락처 없음 · 시세는 48시간 안의 최신 1건)
   - 손님 화면에는 환전소 전화 · 잘로 · 카톡 · 메일을 싣지 않아요 (DB 에서도 이 함수가 주지 않아요)
   - 위치는 손님이 누를 때만 읽고 저장 · 전송하지 않아요 · 구글 지도는 [지도]를 누르기 전에는 불러오지 않아요
   - 가게 이름 · 주소는 원문 그대로 · '기사님께 보여주기'의 베트남어 문장은 모든 언어에서 같아요 */
(() => {
  if (typeof drawCommon === "function") drawCommon();
  const $ = id => document.getElementById(id);
  const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const t = (k, v) => ui(k, v);
  const VI_LINE = "Làm ơn chở tôi đến địa chỉ này:";
  const KINDS = [["gold", "exKGold"], ["bank", "exKBank"], ["airport", "exKAir"]];   // 칩으로 보이는 종류(마트 · 호텔 · 기타는 '기타'로 묶어요)
  const kindOf = k => (k === "gold" || k === "bank" || k === "airport") ? k : "other";
  const cityName = id => { const c = (typeof CITY_DB !== "undefined" ? CITY_DB : []).find(x => x.id === id); return c ? (c.name[lang] || c.name.en || c.name.ko) : id; };
  const cityOrder = id => { const i = (typeof CITY_DB !== "undefined" ? CITY_DB : []).findIndex(x => x.id === id); return i < 0 ? 99 : i; };
  const cityGeo = id => { const c = (typeof CITY_DB !== "undefined" ? CITY_DB : []).find(x => x.id === id); return c && c.geo; };
  const hav = (a, b) => { const p = Math.PI / 180, x = (b[1] - a[1]) * p * Math.cos((a[0] + b[0]) / 2 * p), y = (b[0] - a[0]) * p; return 6371 * Math.hypot(x, y); };
  const fmtD = d => d < 1 ? Math.round(d * 100) * 10 + " m" : d.toFixed(1) + " km";
  let ALL = [], city = "", area = "", kind = "", view = "list", origin = null, nearOn = false, gmap = null, markers = [], loadP = null, sel = "";

  const rowsNow = () => ALL.filter(r => (!city || r.city === city) && (!area || r.area === area) && (!kind || kindOf(r.kind) === kind));
  function asList(rows) {
    const out = rows.slice();
    if (nearOn && origin) out.forEach(r => { r._d = r.lat != null && r.lng != null ? hav(origin, [r.lat, r.lng]) : null; });
    out.sort((a, b) => {
      if (nearOn && origin) { const da = a._d, db = b._d; if (da != null && db != null) return da - db; if (da != null) return -1; if (db != null) return 1; }
      return (a.sort - b.sort) || String(a.name).localeCompare(String(b.name));
    });
    return out;
  }
  /* ───── 칩 ───── */
  const chip = (val, label, on, attr) => `<button type="button" class="ex-chip${on ? " on" : ""}" ${attr}="${esc(val)}" aria-pressed="${on ? "true" : "false"}">${esc(label)}</button>`;
  function drawChips() {
    const cities = [...new Set(ALL.map(r => r.city))].sort((a, b) => cityOrder(a) - cityOrder(b));
    $("exCities").innerHTML = chip("", t("exAll"), !city, "data-c") + cities.map(c => chip(c, cityName(c), city === c, "data-c")).join("");
    const inCity = ALL.filter(r => !city || r.city === city);
    const areas = city ? [...new Set(inCity.map(r => r.area).filter(Boolean))] : [];
    $("exAreaRow").hidden = !areas.length; $("exAreas").innerHTML = areas.length ? chip("", t("exAll"), !area, "data-a") + areas.map(a => chip(a, a, area === a, "data-a")).join("") : "";
    const base = inCity.filter(r => !area || r.area === area), ks = new Set(base.map(r => kindOf(r.kind)));
    const list = KINDS.filter(([k]) => ks.has(k)).concat(ks.has("other") ? [["other", "exKOther"]] : []);
    $("exKindRow").hidden = list.length < 2; $("exKinds").innerHTML = list.length < 2 ? "" : chip("", t("exAll"), !kind, "data-k") + list.map(([k, key]) => chip(k, t(key), kind === k, "data-k")).join("");
  }
  /* ───── 카드 ───── */
  const taxiAddr = r => (r.address || "").trim();
  function rateHtml(r) {
    const x = r.rate; if (!x) return "";
    const d = new Date(x.rate_at), p = n => String(n).padStart(2, "0"), tm = `${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
    const rows = [x.usd100_vnd ? `<span><b>${esc(t("exRUsd"))}</b> ₫${Number(x.usd100_vnd).toLocaleString("en-US")}</span>` : "", x.krw50000_vnd ? `<span><b>${esc(t("exRKrw"))}</b> ₫${Number(x.krw50000_vnd).toLocaleString("en-US")}</span>` : ""].join("");
    return `<p class="ex-rate${x.stale ? " old" : ""}">${rows}<small>${x.stale ? esc(t("exRateOld")) + " · " : ""}${esc(t("exRateAt", { t: tm, s: x.source === "vendor" ? t("exSrcV") : t("exSrcS") }))}</small></p>`;
  }
  const LV = { review: "exLvReview", uncle: "exLvUncle", rate: "exLvRate" };
  const gmapUrl = r => "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent([r.name_local || r.name, r.address].filter(Boolean).join(" "));
  function cardHtml(r) {
    const w = r.warn_note && (r.warn_note[lang] || r.warn_note.en || r.warn_note.ko || r.warn_note.vi);
    const cur = (r.currencies || []).length ? `<li><b>${esc(t("exCur"))}</b> ${esc(r.currencies.join(" · "))}</li>` : `<li class="ex-unk">${esc(t("exCurUnk"))}</li>`;
    const hrs = r.hours_text ? `<li><b>${esc(t("exHours"))}</b> ${esc(r.hours_text)}</li>` : `<li class="ex-unk">${esc(t("exHoursUnk"))}</li>`;
    const kd = kindOf(r.kind), kl = kd === "gold" ? "exKGold" : kd === "bank" ? "exKBank" : kd === "airport" ? "exKAir" : "exKOther";
    const dist = nearOn && origin && r._d != null ? `<span class="ex-dist">${esc(t("exDist", { d: fmtD(r._d) }))}</span>` : "";
    const sub = r.name_local && r.name_local !== r.name ? `<small class="ex-loc">${esc(r.name_local)}</small>` : "";
    return `<article class="ex-card${r.id === sel ? " sel" : ""}" data-id="${esc(r.id)}"><header><h3>${esc(r.name)}</h3>${sub}<p class="ex-meta"><span>${esc(cityName(r.city))}${r.area ? " · " + esc(r.area) : ""}</span><span>${esc(t(kl))}</span>${dist}</p></header>
      ${r.address ? `<p class="ex-addr">${esc(r.address)}</p>` : `<p class="ex-addr ex-unk">${esc(t("exNoAddr"))}</p>`}
      <ul class="ex-facts">${hrs}${cur}</ul>${rateHtml(r)}
      <p class="ex-lv ${r.verify_level === "review" ? "" : "ok"}">${r.verify_level === "review" ? "" : "✓ "}${esc(t(LV[r.verify_level] || "exLvReview"))}</p>
      ${w ? `<p class="ex-warnnote" role="note"><b>⚠ ${esc(t("exWarnLbl"))}</b> ${esc(w)}</p>` : ""}
      <div class="ex-btns"><button type="button" class="ex-btn main" data-show="${esc(r.id)}" aria-label="${esc(t("exShowAria", { name: r.name }))}"${taxiAddr(r) ? "" : " disabled"}>${esc(t("exShow"))}</button>
      <a class="ex-btn" href="${esc(gmapUrl(r))}" target="_blank" rel="noopener noreferrer">${esc(t("exGmap"))}</a></div></article>`;
  }
  function draw() {
    drawChips();
    const rows = asList(rowsNow());
    $("exCount").textContent = t("exCount", { n: rows.length });
    $("exBList").classList.toggle("on", view === "list"); $("exBMap").classList.toggle("on", view === "map");
    $("exBList").setAttribute("aria-pressed", view === "list"); $("exBMap").setAttribute("aria-pressed", view === "map");
    $("exNear").classList.toggle("on", nearOn); $("exNear").setAttribute("aria-pressed", nearOn ? "true" : "false");
    $("exList").innerHTML = rows.length ? rows.map(cardHtml).join("") : `<p class="ta-empty">${esc(t("exEmpty"))}</p>`;
    if (view === "map") drawMap(rows); else { $("exMap").hidden = true; }
  }
  /* ───── 지도 (누르기 전에는 구글 지도를 불러오지 않아요) ───── */
  function loadMaps() {
    if (loadP) return loadP;
    return (loadP = new Promise(ok => {
      if (typeof GMAPS === "undefined" || !GMAPS.key || (typeof LIVE !== "undefined" && LIVE.bot)) return ok(false);
      const to = setTimeout(() => ok(false), 15000);
      window.gm_authFailure = () => { clearTimeout(to); ok(false); };
      window.__exMapReady = () => { clearTimeout(to); ok(true); };
      const s = document.createElement("script"); s.async = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(GMAPS.key) + "&loading=async&callback=__exMapReady&v=quarterly&language=" + (lang === "zh" ? "zh-CN" : lang);
      s.onerror = () => { clearTimeout(to); ok(false); }; document.head.appendChild(s);
    }));
  }
  async function drawMap(rows) {
    const host = $("exMap"), pts = rows.filter(r => r.lat != null && r.lng != null);
    $("exNote").textContent = pts.length < rows.length ? t("exMapNote") : "";
    host.hidden = false;
    if (!(await loadMaps())) { host.hidden = true; view = "list"; $("exNote").textContent = t("exMapFail"); $("exBList").classList.add("on"); $("exBMap").classList.remove("on"); return; }
    if (view !== "map") return;
    if (!gmap) gmap = new google.maps.Map(host, { center: { lat: 16.05, lng: 108.2 }, zoom: 12, mapTypeControl: false, streetViewControl: false, fullscreenControl: false, clickableIcons: false, gestureHandling: "greedy" });
    markers.forEach(m => m.setMap(null)); markers = [];
    if (!pts.length) return;
    const b = new google.maps.LatLngBounds();
    pts.forEach(r => {
      const m = new google.maps.Marker({ map: gmap, position: { lat: r.lat, lng: r.lng }, title: r.name, icon: { path: google.maps.SymbolPath.CIRCLE, scale: r.id === sel ? 11 : 9, fillColor: r.id === sel ? "#F06000" : "#0D2C47", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 2 } });
      m.addListener("click", () => { sel = r.id; $("exList").innerHTML = cardHtml(r); drawMap(rows); });   // 핀을 누르면 아래 카드가 그 곳으로 바뀌어요
      markers.push(m); b.extend(m.getPosition());
    });
    if (origin) { markers.push(new google.maps.Marker({ map: gmap, position: { lat: origin[0], lng: origin[1] }, icon: { path: google.maps.SymbolPath.CIRCLE, scale: 6, fillColor: "#F06000", fillOpacity: 1, strokeColor: "#fff", strokeWeight: 3 } })); b.extend({ lat: origin[0], lng: origin[1] }); }
    pts.length === 1 ? (gmap.setCenter(b.getCenter()), gmap.setZoom(16)) : gmap.fitBounds(b, 40);
    if (sel) { const r = rows.find(x => x.id === sel); if (r) $("exList").innerHTML = cardHtml(r) + rows.filter(x => x.id !== sel).map(cardHtml).join(""); }
  }
  /* ───── 기사님께 보여주기 ───── */
  let lastFocus = null;
  function openTaxi(id) {
    const r = ALL.find(x => x.id === id); if (!r || !taxiAddr(r)) return; lastFocus = document.activeElement;
    const d = document.createElement("div"); d.className = "ex-dim"; d.id = "exDim"; d.setAttribute("role", "dialog"); d.setAttribute("aria-modal", "true"); d.setAttribute("aria-label", t("exTaxiTitle"));
    d.innerHTML = `<div class="ex-sheet"><p class="ex-sh-t">${esc(t("exTaxiTitle"))}</p><p class="ex-vi" lang="vi">${esc(VI_LINE)}</p><p class="ex-sh-n">${esc(r.name)}</p><p class="ex-sh-a">${esc(taxiAddr(r))}</p><p class="ex-sh-st" id="exSt" role="status" aria-live="polite"></p>
      <div class="ex-sh-b"><button type="button" class="ex-big" id="exCp">${esc(t("exCopy"))}</button><a class="ex-big alt" href="${esc(gmapUrl(r))}" target="_blank" rel="noopener noreferrer">${esc(t("exGmap"))}</a><button type="button" class="ex-x" id="exCl">${esc(t("exClose"))}</button></div></div>`;
    document.body.appendChild(d); document.body.style.overflow = "hidden";
    const close = () => { d.remove(); document.body.style.overflow = ""; removeEventListener("keydown", key); if (lastFocus && lastFocus.focus) lastFocus.focus(); };
    const key = e => { if (e.key === "Escape") close(); };
    addEventListener("keydown", key);
    d.onclick = e => { if (e.target === d) close(); }; $("exCl").onclick = close;
    $("exCp").onclick = async () => {
      const txt = `${VI_LINE}\n${r.name}\n${taxiAddr(r)}`; let ok = false;
      try { await navigator.clipboard.writeText(txt); ok = true; } catch (e) {}
      if (!ok) { const i = document.createElement("textarea"); i.value = txt; i.style.position = "fixed"; i.style.opacity = "0"; document.body.appendChild(i); i.select(); try { ok = document.execCommand("copy"); } catch (e) {} i.remove(); }
      $("exSt").textContent = ok ? "✅ " + t("exCopied") : t("exCopyFail");
    };
    $("exCp").focus();
    if (typeof LIVE !== "undefined" && LIVE.track) LIVE.track("travel");
  }
  /* ───── 내 위치 ───── */
  function useMe() {
    if (nearOn) { nearOn = false; origin = null; $("exNote").textContent = ""; draw(); return; }
    if (!navigator.geolocation) { $("exNote").textContent = t("exLocOff"); return; }
    navigator.geolocation.getCurrentPosition(p => {
      origin = [p.coords.latitude, p.coords.longitude]; nearOn = true;   // 저장 · 전송하지 않아요 (이 화면 메모리에서만)
      // 가까운 도시가 있으면 그 도시로 (60km 안)
      const near = [...new Set(ALL.map(r => r.city))].map(c => ({ c, d: cityGeo(c) ? hav(origin, cityGeo(c)) : 1e9 })).sort((a, b) => a.d - b.d)[0];
      if (near && near.d < 60 && city !== near.c) { city = near.c; area = ""; kind = ""; }
      $("exNote").textContent = ""; draw();
    }, () => { $("exNote").textContent = t("exLocOff"); }, { enableHighAccuracy: false, timeout: 12000, maximumAge: 120000 });
  }
  /* ───── 시작 ───── */
  async function init() {
    document.documentElement.lang = lang;
    $("exBack").textContent = t("exBack"); $("exTitle").textContent = t("exTitle"); $("exSub").textContent = t("exSub"); $("exWarn").textContent = "⚠️ " + t("exNote"); $("exLaw").textContent = t("exLaw");
    document.title = t("exTitle") + " · " + t("exBack") + " | " + (lang === "ko" ? "엉클데이 Uncle Day" : "Uncle Day");
    $("exLabCity").textContent = t("exLabCity"); $("exLabArea").textContent = t("exLabArea"); $("exLabKind").textContent = t("exLabKind");
    $("exBList").textContent = t("exList"); $("exBMap").textContent = t("exMap"); $("exNear").textContent = t("exNear");
    $("exChk").innerHTML = `<h2>${esc(t("exChkH"))}</h2>` + [1, 2, 3].map(i => `<details class="ex-d"><summary>${esc(t("exC" + i + "T"))}</summary><p>${esc(t("exC" + i))}</p></details>`).join("");
    $("exSrc").textContent = t("exFoot");
    const fb = location.search.match(/[?&]city=([a-z]+)/); if (fb) city = fb[1];
    $("exCities").onclick = e => { const b = e.target.closest("[data-c]"); if (!b) return; city = b.dataset.c; area = ""; kind = ""; draw(); };
    $("exAreas").onclick = e => { const b = e.target.closest("[data-a]"); if (!b) return; area = b.dataset.a; draw(); };
    $("exKinds").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; kind = b.dataset.k; draw(); };
    $("exSeg").onclick = e => { const b = e.target.closest("[data-v]"); if (!b) return; view = b.dataset.v; draw(); };
    $("exNear").onclick = useMe;
    $("exList").onclick = e => { const s = e.target.closest("[data-show]"); if (s && !s.disabled) { openTaxi(s.dataset.show); return; } const c = e.target.closest(".ex-card"); if (c && view === "map") { sel = c.dataset.id; draw(); } };
    try {
      const j = await LIVE.rpc("exchange_public", {});
      ALL = Array.isArray(j) ? j : [];
      if (city && !ALL.some(r => r.city === city)) city = "";
    } catch (e) { $("exList").innerHTML = `<p class="ta-empty">${esc(t("exLoadErr"))}</p>`; $("exCount").textContent = ""; return; }
    window.UDEX = { all: () => ALL, state: () => ({ city, area, kind, view, nearOn }), open: openTaxi, setCity: c => { city = c; area = ""; kind = ""; draw(); } };
    draw();
  }
  init();
})();

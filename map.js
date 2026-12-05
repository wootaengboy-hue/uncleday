/* 🗺️ 지도 — 첫 화면 작은 지도 + 하단 탭 '지역찾기'
 *  · 업체 위치는 우리가 가진 위도 · 경도(shop.geo)만 써요. 구글 지도의 사진 · 리뷰는 받지도 저장하지도 않아요.
 *  · 카드 · 목록에는 사진 · 이름 · 분야 · 도시 · 별점 · 가격 · 거리만 넣어요 (업체 연락처는 넣지 않아요).
 *  · 내 위치는 이 화면의 변수에만 두고 저장하거나 서버로 보내지 않아요.
 *  · 지도가 안 떠도 카드 · 목록 · 업체 상세는 그대로 동작해요 (body.map-fail).
 *  · 지도(Maps JavaScript API)는 한 번만 만들어 두 화면이 옮겨 써요 (구글은 지도를 만들 때마다 횟수를 세요). */
const UDMAP = (() => {
  const CENTER = { danang: [16.0544, 108.2022], hcm: [10.7760, 106.7000], hanoi: [21.0285, 105.8520], nhatrang: [12.2388, 109.1967] };
  const CITY_IDS = ["danang", "hcm", "hanoi", "nhatrang"];
  const HOME_N = 20;                     // 첫 화면 가로 카드 수
  const CHIPS = {
    all: () => true,
    massage: s => s.cat === "massage" || s.cat === "spa",
    barber: s => /이발|barber|hớt tóc/i.test(JSON.stringify([s.name, s.tags, (s.menu || []).map(m => m.name)])),
    nail: s => s.cat === "nail" || /네일|nail|móng/i.test(JSON.stringify([s.name, s.tags]))
  };
  const el = id => document.getElementById(id);
  const hasGeo = s => Array.isArray(s.geo) && s.geo.length === 2 && isFinite(s.geo[0]) && isFinite(s.geo[1]) && (s.geo[0] || s.geo[1]);
  const shops = () => SHOPS.filter(s => !s.hidden);

  let view = "";                          // "home" | "area" | "" (업체 상세)
  let me = null;                          // 내 위치 [위도, 경도] — 메모리에만
  let asked = false;                      // 지역찾기에서 위치를 한 번 물어봤는지
  const area = { cat: "all", city: "", mode: "map", sel: "", msg: "" };
  const home = { list: [], sel: "", key: "" };

  // ---------- 보여 줄 업체
  const homeCity = () => state.city !== "all" ? state.city : (me && nearCity(me)) || "danang";
  const homeFrom = () => me && (state.city === "all" || nearCity(me) === state.city) ? me : CENTER[homeCity()] || CENTER.danang;
  // 첫 화면 카드: 보고 있는 도시의 ✦ 엉클 인증업체 먼저, 그다음 나머지 (각각 가까운 순 · 다른 도시 인증업체는 앞으로 안 당겨요)
  function homeList() {
    const from = homeFrom(), city = homeCity(), top = s => s.best && s.city === city ? 1 : 0;
    return shops().filter(s => hasGeo(s) && (state.city === "all" || s.city === state.city))
      .sort((a, b) => top(b) - top(a) || distKm(from, a.geo) - distKm(from, b.geo)).slice(0, HOME_N);
  }
  const areaAll = () => shops().filter(s => s.city === area.city && CHIPS[area.cat](s));
  function areaList() {
    const from = me && nearCity(me) === area.city ? me : CENTER[area.city];
    return areaAll().filter(hasGeo).sort((a, b) => distKm(from, a.geo) - distKm(from, b.geo));
  }
  function nearCity(p) {                  // 60km 안에 있는 도시
    return CITY_IDS.map(c => [c, distKm(p, CENTER[c])]).filter(x => x[1] <= 60).sort((a, b) => a[1] - b[1]).map(x => x[0])[0] || "";
  }

  // ---------- 카드 (여기에 적은 칸만 나와요)
  function cardHtml(s, cls) {
    const img = s.img ? `<img src="${s.img}" alt="" loading="lazy" decoding="async" style="object-position:${s.imgPos || "50% 50%"}">` : phCard(s);
    const cat = catDetail(s.cat) || catGroup(s.cat);
    const dist = me && hasGeo(s) && distKm(me, s.geo) < 100 ? `<b class="dist">📍 ${distText(distKm(me, s.geo))}</b> · ` : "";
    return `<article class="mc ${cls || ""}" data-id="${esc(s.id)}">
      <a class="mc-top" href="${shopLink(s.id)}" tabindex="-1" aria-hidden="true"><div class="shop-media">${img}</div></a>
      <div class="mc-info"><b>${esc(tx(s.name))}</b>
        ${s.best ? `<span class="mc-cert">✦ ${esc(ui("certBadge"))}</span>` : ""}
        <div class="meta">${dist}${esc(tx(cat.name))} · ${esc(cityName(s.city))}${s.geoApprox ? ` · <small>${esc(ui("mapApprox"))}</small>` : ""}</div>
        ${s.rating ? `<div class="rate"><span class="rate-stars">${stars(Math.round(s.rating))}</span><b>${(+s.rating).toFixed(1)}</b><small>(${+s.reviews || 0})</small></div>` : ""}
        <div class="price">${priceFrom(s)}</div>
        <a class="mc-go" href="${shopLink(s.id)}">${esc(ui("mapDetail"))}</a>
      </div></article>`;
  }

  // ---------- 구글 지도 (한 번만 불러와요)
  let gmap = null, host = null, loading = null, failed = false, pins = [], mePin = null, drawnZoom = 0, shown = [], selId = "", onPick = null;
  function fail() {
    if (failed) return; failed = true;
    document.body.classList.add("map-fail");
    if (view === "area") drawArea();
  }
  function load() {
    if (loading) return loading;
    return (loading = new Promise(ok => {
      if (typeof GMAPS === "undefined" || !GMAPS.key || (typeof LIVE !== "undefined" && LIVE.bot)) { fail(); return ok(false); }   // 검색 로봇은 지도를 안 불러와요
      const t = setTimeout(() => { fail(); ok(false); }, 15000);
      window.gm_authFailure = () => { clearTimeout(t); fail(); ok(false); };
      window.__udMapReady = () => { clearTimeout(t); ok(!failed); };
      const s = document.createElement("script");
      s.async = true;
      s.src = "https://maps.googleapis.com/maps/api/js?key=" + encodeURIComponent(GMAPS.key) + "&loading=async&callback=__udMapReady&v=quarterly&language=" + (lang === "zh" ? "zh-CN" : lang);
      s.onerror = () => { clearTimeout(t); fail(); ok(false); };
      document.head.appendChild(s);
    }));
  }
  function ensureMap() {
    if (gmap) return;
    host = document.createElement("div"); host.className = "ud-gmap";
    (el(view === "area" ? "amCanvas" : "hmCanvas")).appendChild(host);
    gmap = new google.maps.Map(host, { center: ll(CENTER.danang), zoom: 13, disableDefaultUI: true, zoomControl: true, clickableIcons: false });
    gmap.addListener("idle", () => { if (gmap.getZoom() !== drawnZoom) drawPins(); });
    gmap.addListener("click", () => { if (view === "area") pick(""); });
  }
  const ll = p => ({ lat: +p[0], lng: +p[1] });
  function overlay(pos, node) {
    const o = new google.maps.OverlayView();
    o.onAdd = () => { o.getPanes().overlayMouseTarget.appendChild(node); google.maps.OverlayView.preventMapHitsFrom(node); };
    o.draw = () => { const p = o.getProjection().fromLatLngToDivPixel(new google.maps.LatLng(+pos[0], +pos[1])); if (p) { node.style.left = p.x + "px"; node.style.top = p.y + "px"; } };
    o.onRemove = () => node.remove();
    o.setMap(gmap);
    return o;
  }
  const world = (g, z) => { const k = 256 * Math.pow(2, z), s = Math.sin(g[0] * Math.PI / 180); return [(g[1] + 180) / 360 * k, (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * k]; };
  function clusters(list, z) {            // 화면에서 44px 안에 모인 핀은 숫자 묶음으로
    const out = [];
    list.forEach(s => {
      if (s.id === selId) return;
      const p = world(s.geo, z), c = out.find(c => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < 44);
      if (c) c.items.push(s); else out.push({ p, items: [s] });
    });
    const sel = list.find(s => s.id === selId); if (sel) out.push({ items: [sel], sel: true });
    return out;
  }
  function drawPins() {
    if (!gmap) return;
    pins.forEach(o => o.setMap(null)); pins = [];
    drawnZoom = gmap.getZoom();
    clusters(shown, drawnZoom).forEach(c => {
      const b = document.createElement("button"); b.type = "button";
      const one = c.items.length === 1, s = c.items[0];
      const pos = one ? s.geo : [c.items.reduce((a, x) => a + +x.geo[0], 0) / c.items.length, c.items.reduce((a, x) => a + +x.geo[1], 0) / c.items.length];
      b.className = one ? "ud-pin" + (c.sel ? " on" : "") : "ud-cluster";
      b.setAttribute("aria-label", one ? tx(s.name) : String(c.items.length));
      if (one) { b.dataset.id = s.id; b.innerHTML = "<i></i>"; } else b.textContent = c.items.length;
      b.onclick = e => { e.stopPropagation();
        if (one) { if (onPick) onPick(s.id); return; }
        const box = new google.maps.LatLngBounds(); c.items.forEach(x => box.extend(ll(x.geo)));
        gmap.fitBounds(box, 60);
        google.maps.event.addListenerOnce(gmap, "idle", () => { if (gmap.getZoom() > 18) gmap.setZoom(18); });
      };
      pins.push(overlay(pos, b));
    });
  }
  function drawMe() {
    if (mePin) { mePin.setMap(null); mePin = null; }
    if (!gmap || !me) return;
    const d = document.createElement("div"); d.className = "ud-me"; d.setAttribute("role", "img"); d.setAttribute("aria-label", ui("mapMe"));
    d.innerHTML = "<span></span>";
    mePin = overlay(me, d);
  }
  function zoomToShow(center, g, z, box) {  // 고른 핀이 칸 밖이거나 지도 위 버튼에 가리면 중심은 그대로 두고 한 단계씩 넓게
    const W = box.clientWidth, H = box.clientHeight, o = box.getBoundingClientRect();
    const btns = [...box.parentNode.querySelectorAll(":scope > a, :scope > button")].map(e => e.getBoundingClientRect()).filter(r => r.width);
    for (; z > 10; z--) {
      const a = world(center, z), b = world(g, z), x = W / 2 + b[0] - a[0], y = H / 2 + b[1] - a[1];   // 핀 끝이 놓이는 곳
      const l = x - 17, r = x + 17, t = y - 40;   // 끝 몇 점 닿는 것까지는 괜찮아요
      if (l >= 4 && r <= W - 4 && t >= 4 && y <= H - 28 && !btns.some(q => l < q.right - o.left && r > q.left - o.left && t < q.bottom - o.top && y > q.top - o.top)) break;
    }
    return z;
  }
  // 지도를 지금 화면의 칸으로 옮기고 핀을 그려요
  async function paint(opt) {
    if (!(await load()) || failed || view !== opt.view) return;
    ensureMap();
    const box = el(opt.box); if (host.parentNode !== box) box.appendChild(host);
    gmap.setOptions({ gestureHandling: opt.view === "home" ? "cooperative" : "greedy", zoomControl: opt.view === "area",
      zoomControlOptions: google.maps.ControlPosition ? { position: google.maps.ControlPosition.RIGHT_TOP } : undefined });
    shown = opt.list; selId = opt.sel; onPick = opt.pick;
    if (opt.center) { gmap.setCenter(ll(opt.center)); gmap.setZoom(opt.show ? zoomToShow(opt.center, opt.show, opt.zoom || 13, box) : opt.zoom || 13); }
    drawPins(); drawMe();
  }

  // ---------- 첫 화면
  let homeSeen = false, scrollT = 0, painted = "";
  function drawHome(force) {
    const box = el("homeMap"); if (!box) return;
    const list = homeList(), from = homeFrom();
    const key = [lang, state.city, me ? me.join() : "", list.map(s => s.id + (s.img || "")).join()].join("|");
    if (key !== home.key || force) {
      home.key = key; home.list = list; home.sel = list[0] ? list[0].id : "";
      const near = me && from === me ? ui("mapFromMe") : ui("mapFrom", { p: cityName(homeCity()) });
      el("hmNote").textContent = list[0] && list[0].best ? ui("mapCertFirst") + " · " + near : near;
      el("hmCards").innerHTML = list.length ? list.map(s => cardHtml(s, s.id === home.sel ? "on" : "")).join("") : `<p class="empty">${esc(ui("mapEmpty"))}</p>`;
      el("hmCards").scrollLeft = 0;
    }
    el("hmBig").textContent = ui("mapBig");
    el("hmMe").textContent = "📍 " + ui("mapMe");
    if (view !== "home" || !homeSeen) return;
    const mk = "home|" + home.key, first = home.list.find(s => s.id === home.sel);
    paint({ view: "home", box: "hmCanvas", list: home.list, sel: home.sel, center: painted === mk ? null : from, zoom: 13, show: first && first.geo,
      pick: id => { homeSelect(id, false); const c = homeCard(id); if (c) el("hmCards").scrollTo({ left: c.offsetLeft - el("hmCards").offsetLeft, behavior: "smooth" }); scrollT = -1; setTimeout(() => { scrollT = 0; }, 700); } })
      .then(() => { if (gmap && view === "home") painted = mk; });
  }
  const homeCard = id => [...el("hmCards").querySelectorAll(".mc")].find(c => c.dataset.id === id);
  function homeSelect(id, pan) {
    if (!id) return;
    home.sel = id;
    el("hmCards").querySelectorAll(".mc").forEach(c => c.classList.toggle("on", c.dataset.id === id));
    if (view !== "home" || !gmap || failed) return;
    selId = id; drawPins();
    const s = home.list.find(x => x.id === id); if (s && pan) gmap.panTo(ll(s.geo));
  }
  function homeScrolled() {               // 카드를 넘기면 맨 앞 카드의 핀으로
    if (scrollT === -1) return;
    clearTimeout(scrollT);
    scrollT = setTimeout(() => {
      const row = el("hmCards"), cards = [...row.querySelectorAll(".mc")]; if (!cards.length) return;
      const atEnd = row.scrollLeft >= row.scrollWidth - row.clientWidth - 4;
      const left = row.getBoundingClientRect().left;
      const c = atEnd && row.scrollLeft > 0 ? cards[cards.length - 1] : cards.reduce((a, b) => Math.abs(b.getBoundingClientRect().left - left) < Math.abs(a.getBoundingClientRect().left - left) ? b : a);
      if (c.dataset.id !== home.sel) homeSelect(c.dataset.id, true);
    }, 120);
  }

  // ---------- 지역찾기
  function drawArea(recenter) {
    const list = areaList(), total = areaAll(), noGeo = total.length - list.length;
    el("amTitle").textContent = ui("tabArea");
    el("amCats").innerHTML = ["all", "massage", "barber", "nail"].map(c => `<button type="button" class="chip ${area.cat === c ? "on" : ""}" aria-pressed="${area.cat === c}" data-k="${c}">${esc(c === "all" ? ui("all") : ui("mapCat_" + c))}</button>`).join("");
    el("amCities").innerHTML = CITY_IDS.map(c => `<button type="button" class="chip ${area.city === c ? "on" : ""}" aria-pressed="${area.city === c}" data-k="${c}">${esc(cityName(c))}</button>`).join("");
    const mode = failed ? "list" : area.mode;
    el("amModes").hidden = failed;
    el("amModes").querySelectorAll("button").forEach(b => { b.textContent = ui(b.dataset.k === "map" ? "viewMap" : "viewList"); b.setAttribute("aria-pressed", String(b.dataset.k === mode)); });
    el("area").dataset.mode = mode; document.body.classList.toggle("am-full", view === "area" && mode === "map");
    el("amMe").textContent = "📍 " + ui("mapMe");
    el("amMeList").textContent = "📍 " + ui("mapMe");
    const msg = failed ? ui("mapFail") : area.msg;
    ["amMsg", "amMsgList"].forEach(i => { el(i).textContent = msg; el(i).hidden = !msg; });
    el("amList").innerHTML = (list.length ? `<div class="am-grid">${list.map(s => cardHtml(s)).join("")}</div>` : `<p class="empty">${esc(ui("mapEmpty"))}</p>`)
      + (noGeo ? `<p class="am-nogeo">${esc(ui("mapNoGeo", { n: noGeo }))}</p>` : "");
    el("amEmpty").textContent = ui("mapEmpty"); el("amEmpty").hidden = !!list.length || mode !== "map";
    if (!list.some(s => s.id === area.sel)) area.sel = "";
    preview();
    if (view !== "area" || mode !== "map") return;
    const mine = me && nearCity(me) === area.city;
    paint({ view: "area", box: "amCanvas", list, sel: area.sel, center: recenter || painted.slice(0, 4) !== "area" ? (mine ? me : CENTER[area.city]) : null, zoom: mine ? 14 : 13, pick })
      .then(() => { if (gmap && view === "area") painted = "area"; });
  }
  function preview() {
    const s = area.sel && shops().find(x => x.id === area.sel), box = el("amPre");
    box.hidden = !s; document.body.classList.toggle("am-preview", !!s && view === "area"); box.innerHTML = s ? `<button type="button" class="am-x" aria-label="${esc(ui("mapClose"))}">✕</button>${cardHtml(s)}` : "";
    if (s) box.querySelector(".am-x").onclick = () => pick("");
  }
  function pick(id) {                     // 핀을 누르면 아래에 미리보기 카드
    area.sel = id; preview();
    if (!gmap || view !== "area") return;
    selId = id; drawPins();
    const s = id && shops().find(x => x.id === id); if (s) gmap.panTo(ll(s.geo));
  }

  // ---------- 내 위치 (허용했을 때만 · 저장 · 전송 없음)
  function locate(byUser) {
    const say = k => { area.msg = k ? ui(k) : ""; if (view === "area") drawArea(); else if (byUser && el("hmNote")) el("hmNote").textContent = ui(k); };
    if (!navigator.geolocation) { if (byUser) say("locFail"); return; }
    try {
      navigator.geolocation.getCurrentPosition(p => {
        me = [p.coords.latitude, p.coords.longitude];
        const c = nearCity(me);
        area.msg = c ? "" : ui("locFar");
        if (view === "area") { if (c) area.city = c; drawArea(!!c); }
        else if (view === "home") { drawHome(true); if (byUser && !c) el("hmNote").textContent = ui("locFar"); }
      }, () => { if (byUser) say("locFail"); },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    } catch (e) { if (byUser) say("locFail"); }
  }
  async function locateIfAllowed() {      // 이미 허용해 둔 경우에만 조용히
    try { const r = await navigator.permissions.query({ name: "geolocation" }); if (r.state === "granted") locate(false); } catch (e) {}
  }

  // ---------- 화면 전환 (app.js route 가 불러요)
  function show(v) {
    view = v;
    document.body.classList.toggle("view-area", v === "area"); if (v !== "area") document.body.classList.remove("am-full", "am-preview");
    document.body.classList.toggle("view-detail", v === "");
    const a = el("area"); if (a) a.hidden = v !== "area";
    document.querySelectorAll(".ud-tabs a").forEach(t => { const on = t.dataset.tab === v; t.classList.toggle("on", on); if (on) t.setAttribute("aria-current", "page"); else t.removeAttribute("aria-current"); });
    if (v === "area") {
      if (!area.city) area.city = state.city !== "all" ? state.city : (me && nearCity(me)) || "danang";
      fit(); drawArea();
      if (!asked && !me) { asked = true; locate(false); }
    } else if (v === "home") drawHome();
  }
  function fit() {                        // 지역찾기 화면 높이 = 화면 − 머리글 − 하단 탭
    const h = document.querySelector("header.top");
    if (h) document.documentElement.style.setProperty("--hd-h", h.offsetHeight + "px");
  }
  function sync() { if (view === "home") drawHome(); else if (view === "area") drawArea(); }

  function init() {
    if (!el("homeMap")) return;
    el("hmCards").addEventListener("scroll", homeScrolled, { passive: true });
    el("hmMe").onclick = () => locate(true);
    el("amMe").onclick = el("amMeList").onclick = () => locate(true);
    el("amCats").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; area.cat = b.dataset.k; area.sel = ""; drawArea(); };
    el("amCities").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; area.city = b.dataset.k; area.sel = ""; area.msg = ""; drawArea(true); };
    el("amModes").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; area.mode = b.dataset.k; drawArea(); };
    addEventListener("resize", () => { if (view === "area") fit(); });
    // 첫 화면 지도는 첫 그림이 다 뜬 뒤, 지도 칸이 보일 때 불러와요 (첫 화면 속도를 지켜요)
    const watch = () => {
      if (!("IntersectionObserver" in window)) { homeSeen = true; sync(); return; }
      const io = new IntersectionObserver(x => { if (x.some(e => e.isIntersecting)) { io.disconnect(); homeSeen = true; if (view === "home") drawHome(); } });
      io.observe(el("hmCanvas"));
    };
    const later = () => setTimeout(watch, 300);
    if (document.readyState === "complete") later(); else addEventListener("load", later);
    locateIfAllowed();
  }
  return { init, show, sync };
})();

/* 🗺️ 지도 — 첫 화면 '지도로 보기'(접어 둠 · 누를 때만 불러와요) + 지역찾기 화면
 *  · 업체 위치는 우리가 가진 위도 · 경도(shop.geo)만 써요. 구글 지도의 사진 · 리뷰는 받지도 저장하지도 않아요.
 *  · 카드 · 목록에는 사진 · 이름 · 분야 · 도시 · 별점 · 가격 · 거리만 넣어요 (업체 연락처는 넣지 않아요).
 *  · 내 위치는 이 화면의 변수에만 두고 저장하거나 서버로 보내지 않아요.
 *  · 지도가 안 떠도 카드 · 목록 · 업체 상세는 그대로 동작해요 (body.map-fail).
 *  · 지도(Maps JavaScript API)는 한 번만 만들어 두 화면이 옮겨 써요 (구글은 지도를 만들 때마다 횟수를 세요). */
const UDMAP = (() => {
  // 도시 중심 · 확대 · 가까운 순 거리는 cities.js 에서 와요 (도시를 더해도 여기는 안 고쳐요)
  const CENTER = Object.fromEntries(CITIES.map(c => [c.id, c.geo]));
  const cityOf = id => CITIES.find(c => c.id === id) || {};
  const cityZoom = id => cityOf(id).zoom || 13;
  const HOME_N = 50;                     // 첫 화면 가로 카드 · 지도 핀 수 (같은 목록)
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
  let perm = "";                          // 위치 허용 상태 (granted · denied · prompt) — 거부한 손님에게는 다른 안내 글
  let optOut = false;                     // 손님이 가까운 순을 끄거나 기준 장소를 고름 → 저절로 다시 켜지 않아요
  const mine = () => me && state.fromName === "me";   // 가까운 순 칩이 켜져 있음 (위 · 아래 칩 · 카드 순서 · 안내 글이 모두 이 값을 따라요)
  const area = { cat: "all", city: "", mode: "map", sel: "", msg: "" };
  const home = { list: [], sel: "", key: "", open: false };   // open = 지도를 펼쳤는지 (이 화면에만 · 저장 안 함)

  // ---------- 보여 줄 업체
  const homeCity = () => state.city !== "all" ? state.city : (mine() && nearCity(me)) || "danang";
  const homeFrom = () => mine() && nearCity(me) && (state.city === "all" || nearCity(me) === state.city) ? me : CENTER[homeCity()] || CENTER.danang;
  // 같이 보기 도시 (cities.js 의 nearby · nearbyMin): 도시 칩을 따로 누르면 그 도시만 · '전체'에서는 서로 같이 (다낭 ↔ 호이안)
  const linked = (id, both) => {
    const out = new Map();
    const add = (c, min) => { if (c && cityState(c) === "active" && c !== id && !out.has(c)) out.set(c, min); };
    const me0 = cityOf(id); (me0.nearby || []).forEach(c => add(c, me0.nearbyMin || 15));
    if (both) CITIES.forEach(d => { if ((d.nearby || []).includes(id)) add(d.id, d.nearbyMin || 15); });
    return out;
  };
  // 첫 화면 카드 · 핀: 보고 있는 도시(와 같이 보는 도시)의 업체 중 ✦ 엉클 인증업체 먼저, 그다음 가까운 순 (다른 도시 인증업체는 앞으로 안 당겨요)
  // 같이 보는 도시는 거리순으로는 자리가 안 나서(다낭 업체가 훨씬 많아요) 최소 nearbyMin 곳을 따로 채워 넣어요
  function homeList() {
    const from = homeFrom(), city = homeCity(), top = s => (isPick(s) && s.city === city ? 2 : 0) + (s.best && s.city === city ? 1 : 0);   // 강추 > 인증 > 나머지
    const group = linked(city, state.city === "all");              // 도시 칩을 누른 경우에는 그 도시의 nearby 만
    const inScope = s => state.city === "all" ? s.city === city || group.has(s.city) : s.city === state.city || (city === state.city && group.has(s.city));
    const rank = (a, b) => top(b) - top(a) || (isPick(a) && isPick(b) ? pickMix(a) - pickMix(b) : 0) || distKm(from, a.geo) - distKm(from, b.geo);
    const all = shops().filter(s => hasGeo(s) && inScope(s)).sort(rank);
    let pick = all.slice(0, HOME_N);
    group.forEach((min, c) => {
      const have = pick.filter(s => s.city === c).length, more = all.filter(s => s.city === c && !pick.includes(s));
      const need = Math.min(min, have + more.length) - have; if (need <= 0) return;
      const drop = [...pick].reverse().filter(s => s.city !== c).slice(0, need);   // 맨 뒤(가까운 순 끝)에서 빼요
      pick = pick.filter(s => !drop.includes(s)).concat(more.slice(0, need));
    });
    return pick.sort(rank).slice(0, HOME_N);
  }
  const areaAll = () => shops().filter(s => s.city === area.city && CHIPS[area.cat](s));
  function areaList() {
    const from = me && nearCity(me) === area.city ? me : CENTER[area.city];
    return areaAll().filter(hasGeo).sort((a, b) => pickCmp(a, b) || distKm(from, a.geo) - distKm(from, b.geo));   // 강추 먼저 · 그 안에서 가까운 순
  }
  function nearCity(p) {                  // 60km 안에 있는 도시
    // 지금 열려 있는(active) 도시 중, 그 도시의 거리(radiusKm · 기본 60km) 안에서 가장 가까운 곳
    return CITIES.filter(c => cityState(c.id) === "active").map(c => [c.id, distKm(p, CENTER[c.id]), c.radiusKm || 60]).filter(x => x[1] <= x[2]).sort((a, b) => a[1] - b[1]).map(x => x[0])[0] || "";
  }

  // ---------- 카드 (여기에 적은 칸만 나와요)
  const ARROW = '<span class="mc-arrow" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M5.5 2.5 11 8l-5.5 5.5" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg></span>';
  // 손님 언어의 업체 페이지 주소. 어느 업체에 어느 언어 페이지가 있는지는 index.html 의 UD_PAGES (share-previews 가 만들어요)
  // 그 언어 페이지가 없으면(베트남어 · 번역 전 업체) 전체 업체 페이지를 그 언어로 열어요
  function pageUrl(id) {
    const base = shopLink(id); if (lang === "ko") return base;
    const P = window.UD_PAGES, dir = P && P.dirs[lang];
    return dir && P.ids.includes(id) && !(P.miss[lang] || []).includes(id) ? "/" + dir + base : base + "?lang=" + encodeURIComponent(lang);
  }
  // 가로 카드 · 미리보기 카드 · 목록 카드 모두 카드 전체가 업체 상세 링크
  function cardHtml(s, cls, cityFirst) {   // cityFirst = 두 도시가 섞인 목록: 도시 이름을 앞에 (줄이 길어 … 로 잘려도 어느 도시인지 보이게)
    const img = s.img ? `<img src="${s.img}" alt="" loading="lazy" decoding="async" style="object-position:${s.imgPos || "50% 50%"}">` : phCard(s);
    const cat = catDetail(s.cat) || catGroup(s.cat);
    const dist = me && hasGeo(s) && distKm(me, s.geo) < 100 ? `<b class="dist"><span class="pin">📍 </span>${distText(distKm(me, s.geo))}</b> · ` : "";
    return `<a class="mc mc-link ${cls || ""}${isPick(s) ? " is-pick" : ""}" data-id="${esc(s.id)}" href="${pageUrl(s.id)}" draggable="false" aria-label="${esc(ui("mapOpen", { n: tx(s.name) }))}">
      <div class="mc-top"><div class="shop-media">${img}</div></div>
      <div class="mc-info">${hidBadge(s)}${pickBadge(s)}<b>${esc(tx(s.name))}</b>
        ${s.best ? `<span class="mc-cert">✦ ${esc(ui("certBadge"))}</span>` : ""}
        <div class="mc-line"><div class="meta">${hasAddr(s) || cityFirst ? `${cityFirst ? `${esc(cityName(s.city))} · ${dist}${esc(tx(cat.name))}` : `${dist}${esc(tx(cat.name))} · ${esc(cityName(s.city))}`}${s.geoApprox ? ` · <small>${esc(ui("mapApprox"))}</small>` : ""}` : `${esc(cityName(s.city))} · ${esc(tx(cat.name))}`}</div>
          ${cardPrice(s)}</div>
        ${s.rating ? `<div class="rate"><span class="rate-stars">${stars(Math.round(s.rating))}</span><b>${(+s.rating).toFixed(1)}</b><small>(${+s.reviews || 0})</small></div>` : ""}
      </div>${ARROW}</a>`;
  }

  // ---------- 사진 핀: tools/pin-thumbs.py 가 만든 작은 파일 (images/pins/) · 없으면 기본 핀
  function pinHash(t) { let h = 0; for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0; return ("0000000" + h.toString(16)).slice(-8); }
  const pinFile = s => typeof s.img === "string" && s.img && !s.img.startsWith("data:") ? `images/pins/${String(s.id).toLowerCase().replace(/[^a-z0-9-]/g, "")}-${pinHash(s.img + "|" + (s.imgPos || ""))}.webp` : "";
  const pinState = new Map();             // 파일 → true(받음) · false(없음)
  function pinPhoto(b, s) {
    const f = pinFile(s); if (!f || pinState.get(f) === false) return;
    const i = new Image(); i.alt = ""; i.draggable = false;
    i.onload = () => { pinState.set(f, true); b.classList.add("photo"); };
    i.onerror = () => { pinState.set(f, false); b.classList.remove("photo"); i.remove(); };
    if (pinState.get(f)) b.classList.add("photo");
    i.src = f; b.appendChild(i);
  }

  // ---------- 구글 지도 (한 번만 불러와요)
  let gmap = null, host = null, loading = null, failed = false, pins = [], mePin = null, drawnZoom = 0, shown = [], selId = "", onPick = null;
  function fail() {
    if (failed) return; failed = true;
    document.body.classList.add("map-fail");
    if (el("hmBig")) el("hmBig").textContent = ui("viewList");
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
  const NEAR = 56;                        // 화면에서 이 거리 안에 모인 핀은 숫자 묶음으로 (사진 핀 48px 이 겹치지 않게)
  function clusters(list, z) {
    const out = [];
    list.forEach(s => {
      if (s.id === selId) return;
      const p = world(s.geo, z), c = out.find(c => Math.hypot(c.p[0] - p[0], c.p[1] - p[1]) < NEAR);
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
      b.className = one ? "ud-pin" + (c.sel ? " on" : "") + (isPick(s) ? " pick" : "") : "ud-cluster";
      b.setAttribute("aria-label", one ? tx(s.name) : String(c.items.length));
      if (one) { b.dataset.id = s.id; b.innerHTML = "<i></i>"; pinPhoto(b, s); } else b.textContent = c.items.length;
      b.onclick = e => { e.stopPropagation();
        if (one) { if (onPick) onPick(s.id); return; }
        const box = new google.maps.LatLngBounds(); c.items.forEach(x => box.extend(ll(x.geo)));
        gmap.fitBounds(box, 60);
        google.maps.event.addListenerOnce(gmap, "idle", () => { if (gmap.getZoom() > 20) gmap.setZoom(20); });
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
  function zoomToShow(center, s, z, box) {  // 고른 핀이 칸 밖이거나 지도 위 버튼에 가리면 중심은 그대로 두고 한 단계씩 넓게
    const W = box.clientWidth, H = box.clientHeight, o = box.getBoundingClientRect(), photo = !!pinFile(s) && pinState.get(pinFile(s)) !== false;
    const btns = [...box.parentNode.querySelectorAll(":scope > a, :scope > button")].map(e => e.getBoundingClientRect()).filter(r => r.width);
    for (; z > 10; z--) {
      const a = world(center, z), b = world(s.geo, z), x = W / 2 + b[0] - a[0], y = H / 2 + b[1] - a[1];   // 위치가 놓이는 곳
      const half = photo ? 29 : 17, l = x - half, r = x + half, t = y - (photo ? 29 : 40), d = y + (photo ? 29 : 0);   // 사진 핀은 가운데, 기본 핀은 끝이 위치
      if (l >= 4 && r <= W - 4 && t >= 4 && d <= H - 22 && !btns.some(q => l < q.right - o.left && r > q.left - o.left && t < q.bottom - o.top && d > q.top - o.top)) break;
    }
    return z;
  }
  // 지도를 지금 화면의 칸으로 옮기고 핀을 그려요
  async function paint(opt) {
    if (!(await load()) || failed || view !== opt.view || (opt.view === "home" && !home.open)) return;
    ensureMap();
    const box = el(opt.box); if (host.parentNode !== box) box.appendChild(host);
    gmap.setOptions({ gestureHandling: opt.view === "home" ? "cooperative" : "greedy", zoomControl: opt.view === "area",
      zoomControlOptions: google.maps.ControlPosition ? { position: google.maps.ControlPosition.RIGHT_TOP } : undefined });
    shown = opt.list; selId = opt.sel; onPick = opt.pick;
    if (opt.bounds) {                     // 두 도시가 같이 보일 때: 지금 보여 줄 핀이 모두 들어오게 (지도 위 버튼 자리는 더 비워요)
      const bx = new google.maps.LatLngBounds(); opt.bounds.forEach(p => bx.extend(ll(p)));
      gmap.fitBounds(bx, { top: 56, right: 70, bottom: 40, left: 40 });
    } else if (opt.center) { gmap.setCenter(ll(opt.center)); gmap.setZoom(opt.show ? zoomToShow(opt.center, opt.show, opt.zoom || 13, box) : opt.zoom || 13); }
    drawPins(); drawMe();
  }

  // ---------- 첫 화면
  let scrollT = 0, painted = "";
  function drawHome(force) {
    const box = el("homeMap"); if (!box) return;
    const list = homeList(), from = homeFrom();
    const withCards = state.fromName === "me" || home.open;   // 가까운 순이 꺼져 있고 지도도 접혀 있으면 안내 글만
    const key = [lang, state.city, state.fromName, withCards, perm, me ? me.join() : "", list.map(s => s.id + (s.img || "")).join()].join("|");
    if (key !== home.key || force) {
      home.key = key; home.list = list; home.sel = list[0] ? list[0].id : "";
      const near = me && from === me ? ui("mapFromMe") : ui("mapFrom", { p: cityName(homeCity()) });
      el("hmNote").textContent = !withCards ? ui(me && !nearCity(me) ? "locFar" : perm === "denied" ? "nearDeniedHow" : "nearAsk") : list[0] && list[0].best ? ui("mapCertFirst") + " · " + near : near;
      el("hmNote").classList.toggle("ask", !withCards); el("hmCards").hidden = !withCards;
      el("hmCards").innerHTML = list.length ? list.map(s => cardHtml(s, s.id === home.sel ? "on" : "", new Set(list.map(x => x.city)).size > 1)).join("") : `<p class="empty">${esc(ui("mapEmpty"))}</p>`;
      requestAnimationFrame(() => { el("hmCards").scrollLeft = 0; });
    }
    howBtn();
    el("hmBig").textContent = ui(failed ? "viewList" : "mapBig");   // 지도가 안 떠도 지역찾기(목록)로 가는 길은 남겨요
    el("hmNear").textContent = ui("nearBtn");
    const near = state.fromName === "me"; el("hmNear").classList.toggle("on", near); el("hmNear").setAttribute("aria-pressed", String(near));
    el("hmToggle").textContent = "🗺️ " + ui(home.open ? "mapHide" : "mapShow");
    el("hmToggle").setAttribute("aria-expanded", String(home.open));
    el("hmBox").hidden = !home.open; box.classList.toggle("open", home.open);
    if (view !== "home" || !home.open) return;      // 접혀 있으면 지도를 불러오지 않아요
    const mk = "home|" + home.key, first = home.list.find(s => s.id === home.sel);
    const multi = new Set(home.list.map(s => s.city)).size > 1;       // 다낭 + 호이안처럼 두 도시가 섞인 목록
    const fresh = painted !== mk;
    paint({ view: "home", box: "hmCanvas", list: home.list, sel: home.sel, center: fresh ? from : null, bounds: fresh && multi ? home.list.map(s => s.geo).concat(from === me ? [me] : []) : null, zoom: cityZoom(homeCity()), show: first,
      pick: id => { homeSelect(id, false); const c = homeCard(id); if (c) el("hmCards").scrollTo({ left: c.offsetLeft - el("hmCards").offsetLeft, behavior: "smooth" }); scrollT = -1; setTimeout(() => { scrollT = 0; }, 700); } })
      .then(() => { if (gmap && view === "home") painted = mk; });
  }
  const homeCard = id => [...el("hmCards").querySelectorAll(".mc")].find(c => c.dataset.id === id);
  function homeSelect(id, pan) {
    if (!id) return;
    home.sel = id;
    el("hmCards").querySelectorAll(".mc").forEach(c => c.classList.toggle("on", c.dataset.id === id));
    if (view !== "home" || !home.open || !gmap || failed) return;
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
    el("amBack").textContent = "‹ " + ui("backHome");
    el("amCat").innerHTML = ["all", "massage", "barber", "nail"].map(c => `<option value="${c}"${area.cat === c ? " selected" : ""}>${esc(c === "all" ? ui("all") : ui("mapCat_" + c))}</option>`).join("");   // 분야 · 도시는 드롭다운 (한 줄)
    el("amCat").setAttribute("aria-label", ui("all") + " · " + ui("mapCat_massage"));
    el("amCity").innerHTML = cityOrder().map(({ id: c }) => `<option value="${c}"${area.city === c ? " selected" : ""}>${esc(cityName(c))}${cityState(c) === "coming" ? " · " + esc(ui("citySoon")) : ""}</option>`).join("");
    el("amCity").setAttribute("aria-label", ui("tabArea"));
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
    paint({ view: "area", box: "amCanvas", list, sel: area.sel, center: recenter || painted.slice(0, 4) !== "area" ? (mine ? me : CENTER[area.city]) : null, zoom: mine ? 14 : cityZoom(area.city), pick })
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
  // 위치를 받으면 가까운 순 칩(위 · 아래)을 켜요. 서비스 도시 60km 밖이면 저절로 켜지 않아요 (직접 누르면 켜져요)
  function adopt() {
    if (!me || optOut) return;
    if (state.fromName !== "me" && (state.fromName || !nearCity(me))) return;
    state.from = me; state.fromName = "me"; drawNear(); drawShops();
  }
  function locate(byUser, done) {
    const say = k => { area.msg = k ? ui(k) : ""; if (view === "area") drawArea(); else if (byUser && el("hmNote")) el("hmNote").textContent = ui(k); };
    if (!navigator.geolocation) { if (byUser) say("locFail"); return; }
    try {
      navigator.geolocation.getCurrentPosition(p => {
        me = [p.coords.latitude, p.coords.longitude];
        const c = nearCity(me);
        if (byUser) { optOut = false; if (c) state.fromName = "me"; }   // 직접 누른 경우: 골라 둔 기준 장소보다 내 위치
        adopt();
        area.msg = c ? "" : ui("locFar");
        if (view === "area") { if (c) area.city = c; drawArea(!!c); }
        else if (view === "home") { drawHome(true); if (byUser && !c) el("hmNote").textContent = ui("locFar"); }
        if (done) done();
      }, err => { if (byUser) { say("locFail"); if (/[?&]geodebug/.test(location.search) && el("hmNote")) el("hmNote").textContent = `위치 오류 ${err.code} (1=거부 2=못 찾음 3=시간 초과) · ${err.message || "-"} · 권한 ${perm || "?"} · ${isSecureContext ? "https" : "http 아님"}`; } },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
    } catch (e) { if (byUser) say("locFail"); }
  }
  // 맨 위 '내 위치에서 가까운 순' 칩: 가로 카드와 아래 업체 목록을 함께 가까운 순으로 (다시 누르면 풀기)
  function nearToggle() {
    if (state.fromName === "me") { state.from = null; state.fromName = ""; drawNear(); drawShops(); setMe(null); return; }
    if (perm === "denied") { openHow(); return; }   // 거부해 둔 브라우저는 허용 창을 다시 띄우지 않아요 → 켜는 방법 창
    locate(true, () => { state.from = me; state.fromName = "me"; drawNear(); drawShops(); drawHome(); if (!nearCity(me)) el("hmNote").textContent = ui("locFar"); });
  }
  function setMe(p) { me = p; optOut = !p; drawHome(true); drawMe(); }   // 맨 위 칩을 끄거나 켤 때
  const keepOff = () => { optOut = true; };                              // 아래에서 기준 장소를 고른 경우 (app.js)
  function forget() {                      // 사이트를 보는 중에 위치 허용을 거둔 경우
    if (!me) return;
    me = null;
    if (state.fromName === "me") { state.from = null; state.fromName = ""; drawNear(); drawShops(); }
    drawMe(); sync();
  }
  // 위치 상태: prompt(아직 안 물어봄 · 칩을 누르면 브라우저 허용 창) · granted(가까운 순) · denied(안내 글 + '위치 켜는 방법 보기')
  async function readPerm() {
    try {
      const r = await navigator.permissions.query({ name: "geolocation" });
      perm = r.state;
      if (!r.__bound) { r.__bound = true; r.onchange = () => { perm = r.state; if (r.state === "granted") locate(false); else { forget(); sync(); } howBtn(); }; }
    } catch (e) {}
    howBtn(); return perm;
  }
  async function locateIfAllowed() {      // 이미 허용해 둔 경우에만 조용히 (아직 안 물어본 상태에서는 묻지 않아요)
    await readPerm(); if (perm === "denied") sync();
    if (perm === "granted") locate(false);
    // 설정을 바꾸고 돌아오면 상태를 다시 읽어요
    const back = async () => { if (document.hidden) return; const was = perm; await readPerm(); if (perm === "granted" && !me) locate(false); else if (perm !== "granted" && was === "granted") { forget(); sync(); } else if (perm !== was) sync(); };
    document.addEventListener("visibilitychange", back); addEventListener("pageshow", back); addEventListener("focus", back);
  }
  // ---------- '위치 켜는 방법 보기' 버튼 + 설정 안내 창
  function howBtn() {                     // 거부 상태의 안내 글 한 줄이 그대로 '켜는 방법 보기' 버튼이 돼요
    const n = el("hmNote"); if (!n) return;
    const on = view === "home" && perm === "denied" && n.classList.contains("ask") && n.textContent === ui("nearDeniedHow");
    n.classList.toggle("how", on);
    if (on) { n.setAttribute("role", "button"); n.tabIndex = 0; n.onclick = openHow; n.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); openHow(); } }; }
    else { n.removeAttribute("role"); n.removeAttribute("tabindex"); n.onclick = n.onkeydown = null; }
  }
  function openHow() {
    if (el("howDim")) return;
    const inApp = /KAKAOTALK|NAVER\(inapp|; wv\)|Line\/|FBAN|FBAV|Instagram|DaumApps/i.test(navigator.userAgent);
    const d = document.createElement("div"); d.id = "howDim"; d.className = "how-dim";
    d.innerHTML = `<div class="how-box" role="dialog" aria-modal="true" aria-labelledby="howT"><button type="button" class="how-x" aria-label="${esc(ui("mapClose"))}">✕</button>
      ${inApp ? `<p class="how-app">${esc(ui("howInApp"))}</p>` : ""}<h2 id="howT">${esc(ui("howTitle"))}</h2>
      <p class="how-gps">${esc(ui("howGps"))}</p>
      <ol><li>${esc(ui("howChrome"))}</li><li>${esc(ui("howSafari"))}</li><li>${esc(ui("howSamsung"))}</li></ol>
      <p class="how-reset">${esc(ui("howReset"))}</p>
      <p class="how-st" aria-live="polite"></p><button type="button" class="how-go">${esc(ui("howRecheck"))}</button></div>`;
    document.body.appendChild(d); document.body.classList.add("how-open");
    const close = () => { d.remove(); document.body.classList.remove("how-open"); document.removeEventListener("keydown", key); const b = el("hmNote"); if (b && b.classList.contains("how")) b.focus(); };
    const key = e => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", key);
    d.onclick = e => { if (e.target === d) close(); };
    d.querySelector(".how-x").onclick = close;
    d.querySelector(".how-go").onclick = async () => {
      await readPerm();
      if (perm === "granted") { close(); if (state.fromName !== "me") nearToggle(); else locate(false); }
      else d.querySelector(".how-st").textContent = ui("howStill");
    };
    d.querySelector(".how-go").focus();
  }

  // ---------- 화면 전환 (app.js route 가 불러요)
  function show(v) {
    view = v;
    document.body.classList.toggle("view-area", v === "area"); if (v !== "area") document.body.classList.remove("am-full", "am-preview");
    const a = el("area"); if (a) a.hidden = v !== "area";
    if (v === "area") {
      if (!area.city) area.city = state.city !== "all" ? state.city : (me && nearCity(me)) || "danang";
      fit(); drawArea();
      if (!asked && !me) { asked = true; locate(false); }
    } else if (v === "home") drawHome();
  }
  function fit() {                        // 지역찾기 화면 높이 = 화면 − 머리글 − 상담 버튼 자리
    const h = document.querySelector("header.top");
    if (h) document.documentElement.style.setProperty("--hd-h", h.offsetHeight + "px");
  }
  function sync() { if (view === "home") drawHome(); else if (view === "area") drawArea(); }

  function init() {
    if (!el("homeMap")) return;
    el("hmCards").addEventListener("scroll", homeScrolled, { passive: true });
    howBtn();
    // PC: 마우스로 끌어서 옆으로 넘기기 (휴대폰 손가락 밀기는 그대로) · 끈 뒤의 클릭은 업체 열기를 막아요
    (() => {
      const row = el("hmCards"); let d = null, moved = false;
      row.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button || e.offsetY >= row.clientHeight) return; d = { x: e.clientX, left: row.scrollLeft, on: false }; moved = false; });
      row.addEventListener("pointermove", e => {
        if (!d) return; const dx = e.clientX - d.x;
        if (!d.on) { if (Math.abs(dx) < 6) return; d.on = true; moved = true; row.classList.add("drag"); row.setPointerCapture(e.pointerId); }
        row.scrollLeft = d.left - dx;
      });
      const end = e => { if (!d) return; const was = d.on; d = null; row.classList.remove("drag"); if (was) { try { row.releasePointerCapture(e.pointerId); } catch (_) {} setTimeout(() => { moved = false; }, 50); } };
      row.addEventListener("pointerup", end); row.addEventListener("pointercancel", end);
      row.addEventListener("dragstart", e => e.preventDefault());
      row.addEventListener("mousedown", e => { if (!e.button) e.preventDefault(); });   // 링크 · 사진이 끌려가는 기본 동작 막기
      row.addEventListener("click", e => { if (moved) { moved = false; e.preventDefault(); e.stopPropagation(); } }, true);
    })();
    el("hmNear").onclick = nearToggle;
    el("hmToggle").onclick = () => { home.open = !home.open; drawHome(); };
    el("amMe").onclick = el("amMeList").onclick = () => locate(true);
    el("amCat").onchange = e => { area.cat = e.target.value; area.sel = ""; drawArea(); };
    el("amCity").onchange = e => { area.city = e.target.value; area.sel = ""; area.msg = ""; drawArea(true); };
    el("amModes").onclick = e => { const b = e.target.closest("[data-k]"); if (!b) return; area.mode = b.dataset.k; drawArea(); };
    addEventListener("resize", () => { if (view === "area") fit(); });
    locateIfAllowed();
  }
  return { init, show, sync, keepOff };
})();

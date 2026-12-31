/* 메인 페이지를 그려주는 파일. 내용 수정은 data.js에서 하세요. */
window.SPA = true;
const HOME_TITLE = document.title;
const state = { cat: "", city: "all", q: "", from: null, fromName: "", openNow: false, outcall: false, feat: [], ko: false };
// 🧩 지원 항목 필터: 업체가 '있음'으로 확인된 곳만 걸러요 (모름 ≠ 없음) · 확인된 업체가 FEAT_MIN 곳 이상인 항목만 칩으로 보여요
const FEAT_KEYS = ["pickup", "card", "couple", "shower", "kids", "pregnant"], FEAT_MIN = 5;
const featYes = (s, k) => !!(s.feat && s.feat[k] === true);
// 도시 모아보기(c/<도시>/)에서 들어오면 그 도시를 먼저 보여 줘요: /?city=danang
// 🔎 해시태그(#빈펄 …)를 누르면 /?q=빈펄 로 와요 → 그 말로 검색한 결과
try { const qq = new URLSearchParams(location.search).get("q"); if (qq) state.q = qq.trim().slice(0, 60); } catch (e) {}
try { const qc = new URLSearchParams(location.search).get("city"); if (qc && typeof CITIES !== "undefined" && CITIES.some(c => c.id === qc)) state.city = qc; } catch (e) {}

// 두 지점 사이 거리(km)
const distKm = (a, b) => {
  const R = 6371, r = x => x * Math.PI / 180;
  const dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
  const h = Math.sin(dLa / 2) ** 2 + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const distText = km => km < 1 ? Math.round(km * 1000 / 50) * 50 + "m" : km < 100 ? km.toFixed(1) + "km" : Math.round(km) + "km";

// 칩으로 보여 줄 지원 항목: 지금 보는 도시에서 확인된 업체가 FEAT_MIN 곳 이상인 것 (이미 켠 것은 끌 수 있게 항상 보여요)
function featKeysShown() {
  const pool = SHOPS.filter(s => !s._hidden && (state.city === "all" || s.city === state.city));
  return FEAT_KEYS.filter(k => state.feat.includes(k) || pool.filter(s => featYes(s, k)).length >= FEAT_MIN);
}
// 가까운 순 정렬 칸
function drawNear() {
  const places = PLACES.filter(p => state.city === "all" || p.city === state.city);
  const groups = CITIES.filter(c => places.some(p => p.city === c.id));
  const sel = state.fromName && state.fromName !== "me" ? state.fromName : "";
  $("near").innerHTML = `
    <select id="nearPlace" class="near-sel" aria-label="${lang === "ko" ? "내 위치 선택" : "Choose a place"}">
      <option value="">${ui("nearPick")}</option>
      ${groups.map(c => `<optgroup label="${tx(c.name)}">${places.filter(p => p.city === c.id).map(p =>
        `<option value="${PLACES.indexOf(p)}" ${String(PLACES.indexOf(p)) === sel ? "selected" : ""}>${tx(p.name)}</option>`).join("")}</optgroup>`).join("")}
    </select>
    ${sel ? `<button class="chip" id="nearOff" type="button">${ui("nearOff")}</button>` : ""}
    <button class="chip op-chip ${state.openNow ? "on" : ""}" id="openNow" type="button">${ui("op_filter")}</button>
    ${SHOPS.some(s => s.outcall) ? `<button class="chip ${state.outcall ? "on" : ""}" id="ocOnly" type="button">${ui("oc_filter")}</button>` : ""}
    ${featKeysShown().map(k => `<button class="chip ft-chip ${state.feat.includes(k) ? "on" : ""}" data-ft="${k}" type="button" aria-pressed="${state.feat.includes(k)}">${ui("ft_" + k)}</button>`).join("")}
    ${state.feat.length ? `<div class="ft-note" id="ftNote">${ui("ft_note")}</div>` : ""}
    <div class="near-msg" id="nearMsg">${sel ? ui("nearFromPlace", { p: tx(PLACES[+sel].name) }) + ` · <small>${ui("nearApprox")}</small>` : ""}</div>`;
  $("nearPlace").onchange = e => {
    const v = e.target.value;
    if (v === "") { state.from = null; state.fromName = ""; }
    else { const p = PLACES[+v]; state.from = p.geo; state.fromName = v; state.city = p.city; drawCities(); }
    UDMAP.keepOff(); drawNear(); drawShops(); UDMAP.sync();   // 위 지도 카드의 칩 표시도 맞춰요
  };
  $("openNow").onclick = () => { state.openNow = !state.openNow; drawNear(); drawShops(); };
  if ($("ocOnly")) $("ocOnly").onclick = () => { state.outcall = !state.outcall; drawNear(); drawShops(); };
  $("near").querySelectorAll("[data-ft]").forEach(b => b.onclick = () => { const k = b.dataset.ft; state.feat = state.feat.includes(k) ? state.feat.filter(x => x !== k) : [...state.feat, k]; drawNear(); drawShops(); });
  if ($("nearOff")) $("nearOff").onclick = () => { state.from = null; state.fromName = ""; drawNear(); drawShops(); UDMAP.sync(); };
}
document.title = HOME_TITLE;
drawCommon();

// 배너 (banner.js)
initHero($("banner"));

// 🧳 맨 아래 '여행자 정보' 링크는 TRAVEL_LANGS(data.js) 에 있는 언어에서만 보여요 (머리글 버튼 · 허브는 common.js · travel/)
if ($("footTravelP")) $("footTravelP").hidden = !travelOn();

let cityMoreOpen = false;                 // '지역별 보기' 목록이 열려 있는지
// 🏙️ 지역별 보기: 버튼 하나 + 목록 (언어 선택과 같은 모양) · 도시마다 업체 수 · 목록의 도시는 /c/<도시>/ 링크 (검색엔진용 · 누르면 그 자리에서 거름)
function cityCounts() { const n = { all: 0 }; SHOPS.forEach(s => { if (s._hidden) return; n.all++; n[s.city] = (n[s.city] || 0) + 1; }); return n; }
function drawCities() {
  if (state.city !== "all" && cityState(state.city) === "hidden") state.city = "all";
  const list = cityOrder().filter(c => cityState(c.id) !== "hidden"), n = cityCounts();
  const act = list.filter(c => cityState(c.id) === "active"), soon = list.filter(c => cityState(c.id) === "coming");
  const cur = state.city === "all" ? null : list.find(c => c.id === state.city);
  const label = cur ? tx(cur.name) : ui("cityByArea");
  const row = (id, name, cnt, soonCls) => `<a role="option" title="${esc(name)}" class="cm-o${id === state.city ? " on" : ""}${soonCls ? " soon" : ""}" aria-selected="${id === state.city}" data-c="${id}" href="${id === "all" ? "/" : "/c/" + id + "/"}"><span>${id === state.city ? "✓ " : ""}${name}</span>${cnt ? `<b>${cnt}</b>` : ""}</a>`;
  const rows = [row("all", ui("all"), n.all), ...act.filter(c => c.id !== "other").map(c => row(c.id, tx(c.name), n[c.id] || 0)), ...(soon.some(c => c.id !== "other") ? [`<div class="cm-sec" role="presentation">${esc(ui("citySoon"))}</div>`] : []), ...soon.filter(c => c.id !== "other").map(c => row(c.id, tx(c.name), n[c.id] || 0, true)), ...list.filter(c => c.id === "other").map(c => row(c.id, tx(c.name), n[c.id] || 0, cityState(c.id) === "coming" && !n[c.id]))];
  $("cities").innerHTML = `<button type="button" class="city-btn${cur ? " on" : ""}" aria-haspopup="listbox" aria-expanded="${cityMoreOpen}" aria-label="${esc(ui("cityByArea") + (cur ? " · " + label : ""))}"><span class="cb-pin" aria-hidden="true"><svg class="cb-ic" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 5.5l6-2 6 2.4 6-2.4v14.6l-6 2.4-6-2.2-6 2.1zM9 3.5v14.8M15 5.9v14.6"/><circle cx="6.3" cy="15.2" r="1.3"/><circle cx="18" cy="11.4" r="1.3"/><path d="M6.3 9.2v4.7M7.6 14.8L9 14.4M15.2 13.4l1.5-.9"/><path d="M18 6v3.6M18 13.3V19" stroke-dasharray="1.3 1.9"/></svg></span><span class="cb-t">${esc(label)}</span><span class="cb-caret" aria-hidden="true">▾</span></button>
    <div class="city-dim" ${cityMoreOpen ? "" : "hidden"}></div><div class="city-menu" role="listbox" aria-label="${esc(ui("cityByArea"))}" ${cityMoreOpen ? "" : "hidden"}><div class="cm-h"><b>${esc(ui("cityByArea"))}${cur ? ` <span class="cm-cur">· ${esc(label)}</span>` : ""}</b><button type="button" class="cm-x" aria-label="${esc(ui("close") || "×")}">✕</button></div>${rows.join("")}</div>`;
  document.body.classList.toggle("city-open", cityMoreOpen);
  const btn = $("cities").querySelector(".city-btn"), menu = $("cities").querySelector(".city-menu"), dim = $("cities").querySelector(".city-dim");
  const setOpen = (o) => { cityMoreOpen = o; menu.hidden = dim.hidden = !o; document.body.classList.toggle("city-open", o); btn.setAttribute("aria-expanded", String(o)); if (o) { const on = menu.querySelector(".cm-o.on") || menu.querySelector(".cm-o"); if (on && on.scrollIntoView) on.scrollIntoView({ block: "nearest" }); } };
  btn.onclick = e => { e.stopPropagation(); setOpen(!cityMoreOpen); };
  dim.onclick = () => { setOpen(false); btn.focus(); };
  menu.querySelector(".cm-x").onclick = () => { setOpen(false); btn.focus(); };
  menu.onkeydown = e => {
    const os = [...menu.querySelectorAll(".cm-o")], i = os.indexOf(document.activeElement);
    if (e.key === "ArrowDown") { e.preventDefault(); (os[i + 1] || os[0]).focus(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); (os[i - 1] || os[os.length - 1]).focus(); }
    else if (e.key === "Home") { e.preventDefault(); os[0].focus(); }
    else if (e.key === "End") { e.preventDefault(); os[os.length - 1].focus(); }
  };
  btn.onkeydown = e => { if (e.key === "ArrowDown" && !cityMoreOpen) { e.preventDefault(); setOpen(true); const on = menu.querySelector(".cm-o.on") || menu.querySelector(".cm-o"); on && on.focus(); } };
  menu.querySelectorAll(".cm-o").forEach(el => el.onclick = e => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1) return;   // 새 탭으로 열기는 그대로
    e.preventDefault();
    pickCity(el.dataset.c, true);
  });
  if (!window._cityDocWired) {
    window._cityDocWired = true;
    document.addEventListener("click", e => { if (cityMoreOpen && !$("cities").contains(e.target)) { cityMoreOpen = false; drawCities(); } });
    document.addEventListener("keydown", e => { if (e.key === "Escape" && cityMoreOpen) { cityMoreOpen = false; drawCities(); const b = $("cities").querySelector(".city-btn"); b && b.focus(); } });
    // 뒤로 가기: 고른 도시를 되돌려요
    window.addEventListener("popstate", e => { if (e.state && "udCity" in e.state) pickCity(e.state.udCity, false); });
  }
}
function pickCity(id, push) {
  cityMoreOpen = false;
  const prev = state.city; state.city = id;
  if (push) { try { if (!(history.state && "udCity" in history.state)) history.replaceState({ udCity: prev }, ""); const u = new URL(location.href); if (id === "all") u.searchParams.delete("city"); else u.searchParams.set("city", id); history.pushState({ udCity: id }, "", u.pathname + u.search + u.hash); } catch (e) {} }
  if (!$("detail").hidden) location.hash = "";
  // 다른 도시를 고르면 그 도시와 맞지 않는 기준 장소는 해제
  if (state.from && state.fromName !== "me" && state.city !== "all" && PLACES[+state.fromName].city !== state.city) { state.from = null; state.fromName = ""; }
  drawCities(); drawNear(); drawShops(); UDMAP.sync();
}
function citiesFit() {}
// 🏙️ 지역별 보기 위치: PC · 휴대폰 모두 머리글 첫 줄 언어 선택 바로 옆 (휴대폰은 건물 아이콘만 · 자리가 좁으면 common.js 의 hd 단계가 줄여요)
(function placeCities() {
  const el = $("cities"), langs = $("langs"); if (!el || !langs) return;
  langs.parentNode.insertBefore(el, langs.nextSibling); el.classList.add("in-row"); el.classList.remove("wrap");
  window.dispatchEvent(new Event("resize"));
})();

function citiesFade() {}
let catHtml = "";
function drawCats() {
  const gImg = c => catImg(c.id) || c.members.map(catImg).find(Boolean) || "";
  $("catGrid").classList.toggle("two", CATEGORIES.length <= 3);
  const html = CATEGORIES.length <= 3
    // 묶음 카테고리: 사진이 카드 전체를 채우고 글자는 사진 위에
    ? CATEGORIES.map(c => { const n = SHOPS.filter(s => catGroup(s.cat).id === c.id).length;
        return `<button class="cat-hero ${c.id === state.cat ? "on" : ""} cat-${c.id}" data-id="${c.id}"${gImg(c) ? ` style="background-image:url('${gImg(c)}')"` : ""}>
          <span class="ch-shade"></span><span class="ch-txt"><b>${tx(c.name)}</b><small>${tx(c.desc)}</small></span>
          ${n ? "" : `<span class="ch-cnt">${ui("soon")}</span>`}${c.id === state.cat ? `<span class="ch-on">✓</span>` : ""}</button>`; }).join("")
    : CATEGORIES.map(c =>
    `<button class="cat ${c.id === state.cat ? "on" : ""} ${gImg(c) ? "has-img" : ""}" data-id="${c.id}">${gImg(c) ? `<i class="cat-img" style="background-image:url('${gImg(c)}')"></i>` : `<span>${c.icon}</span>`}<b class="cat-n">${tx(c.name)}</b>${c.desc ? `<small class="cat-d">${tx(c.desc)}</small>` : ""}${SHOPS.some(s => catGroup(s.cat).id === c.id) ? "" : `<em class="soon">${ui("soon")}</em>`}</button>`).join("");
  // 새 업체 정보가 와도 내용이 같으면 사진 칸을 다시 만들지 않아요 (다시 만들면 첫 화면 사진이 늦게 뜬 것으로 돼요)
  if (html === catHtml && $("catGrid").firstElementChild) return;
  $("catGrid").innerHTML = catHtml = html;
  $("catGrid").querySelectorAll("button").forEach(el => el.onclick = () => {
    state.cat = state.cat === el.dataset.id ? "" : el.dataset.id;
    drawCats(); drawShops();
  });
  const cur = CATEGORIES.find(c => c.id === state.cat);
  $("subs").innerHTML = cur ? cur.sub.map(s => `<span class="chip">${tx(s)}</span>`).join("") : "";
}

// 🔎 검색 동의어: 관리자가 업체 · 카테고리에 붙인 다른 이름 (universe44)
function synOf(s, only) {
  const L = window.SEARCH_SYN || []; if (!L.length) return "";
  return L.filter(x => (only !== "cat" && x.kind === "shop" && x.target === s.id) || (only !== "shop" && x.kind === "cat" && x.target === s.cat)).map(x => (x.words || []).join(" ")).join(" ");
}
let missT = null, missLast = "";
function missLater(q) {
  clearTimeout(missT);
  missT = setTimeout(() => {   // 다 친 다음(1.5초 멈춤)에 한 번만
    const w = String(q || "").trim().toLowerCase(); if (w.length < 2 || w === missLast || state.q.trim().toLowerCase() !== w) return;
    // 문장처럼 긴 글(10자 이상 · 3단어 이상)이나 AI 문장 검색에서 나온 말은 '못 찾은 검색어'로 남기지 않아요 (AI 검색 안내의 '저장하지 않아요'가 사실이 되게)
    if (w.length >= 10 || w.split(/\s+/).length >= 3 || w === String(window.NL_Q || "").toLowerCase()) return;
    missLast = w; if (typeof LIVE !== "undefined" && LIVE.on && !LIVE.bot) LIVE.rpc("search_miss", { q: w, lg: typeof lang !== "undefined" ? lang : "" }).catch(() => {});
  }, 1500);
}
// 📱 휴대폰 첫 화면: 분야마다 6곳만 먼저 보여 주고 '더 보기'로 펼쳐요 (숨긴 업체도 링크는 그대로 있어요 · PC는 전부)
const MORE_N = 6, moreOpen = new Set();
const CARD_TAGS = 6;   // 목록 카드에는 태그를 앞에서 6개까지만 (이 숫자 한 곳) · 나머지는 +N (카드 전체가 링크라 누르면 업체 상세 · 상세 화면은 전부)
const RESTQ = []; let restTok = 0, restTimer = 0;   // 아직 안 그린 카드 (⚡ 속도)
const isMobileList = () => window.matchMedia("(max-width: 700px)").matches;
function restPut(it, n) {   // 보관해 둔 카드를 n장 더 그려요
  const g = document.querySelector(`[data-gid="${it.id}"]`); if (!g) { it.rest = []; return null; }
  const part = it.rest.splice(0, n); g.insertAdjacentHTML("beforeend", part.map(s => it.card(s, false)).join(""));
  return g.children[g.children.length - part.length] || null;
}
function restDrain(tok) {   // 조용한 시간에 24장씩 이어서 그려요 (휴대폰의 '더 보기' 묶음은 누를 때까지 기다려요)
  if (tok !== restTok) return;
  const it = RESTQ.find(x => x.rest.length && !(x.cut && isMobileList()));
  if (!it) return;
  restPut(it, 24);
  restTimer = setTimeout(() => restDrain(tok), 60);
}
const MORE_T = { ko: "더 보기 (+{n}곳)", en: "Show more (+{n})", vi: "Xem thêm (+{n})", ja: "もっと見る（+{n}件）", zh: "查看更多（+{n}家）", "zh-TW": "查看更多（+{n}家）",
  ru: "Показать ещё (+{n})", fr: "Voir plus (+{n})", de: "Mehr anzeigen (+{n})", es: "Ver más (+{n})", hi: "और देखें (+{n})", th: "ดูเพิ่ม (+{n})", id: "Lihat lainnya (+{n})" };
/* 이름 검색 결과 수: 업체 이름(한 · 영 · 베트남어) · 별칭(동의어) · 태그에 입력한 말이 들어간 업체 (띄어쓰기 · 대소문자 · 성조 무시 · 일반 검색과 같은 규칙) — 문장으로 찾기(nl.js)가 AI 를 부를지 정할 때 써요 */
window.UD_nameHits = q => {
  const norm = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, "");
  const full = norm(q); if (!full) return 0;
  const words = String(q).split(/\s+/).map(norm).filter(Boolean);
  let n = 0;
  for (const s of SHOPS) { const t = norm(JSON.stringify([s.name, s.tags, synOf(s, "shop")])); if (t.includes(full) || words.every(w => t.includes(w))) n++; }
  return n;
};
function drawShops() {
  // 검색: 띄어쓰기·대소문자·베트남어 성조 무시, 여러 단어는 모두 들어간 업체만
  const norm = t => String(t).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/\s+/g, "");
  const words = state.q.split(/\s+/).map(norm).filter(Boolean);
  const full = norm(state.q);
  // 업체 자체 글(이름 · 업체 동의어 · 메뉴 · 소개 …)과 업종 글(업종 이름 · 업종 동의어)을 나눠요
  //  → "그랜드"처럼 업체 이름에 있는 말은 그 업체(이름 · 메뉴 · 소개에 있는 곳)만 · 업종 동의어("그랜드마사지" 같은)로 마사지 업체 전부가 딸려 나오지 않게
  const TX = new Map();
  const textOf = s => { let t = TX.get(s.id); if (t) return t;
    const cat = catDetail(s.cat) || {}, grp = catGroup(s.cat), city = CITIES.find(c => c.id === s.city) || {};
    const name = norm(JSON.stringify(s.name)), own = norm(JSON.stringify([s.name, s.tags, s.menu.map(m => [m.name, m.orig]), s.desc, s.recommend, s.address, city.name, synOf(s, "shop")]));
    t = { name, own, all: own + norm(JSON.stringify([cat.name, cat.sub, grp.name, synOf(s, "cat")])) }; TX.set(s.id, t); return t; };
  const any = (t, k) => full && (t[k].includes(full) || words.every(w => t[k].includes(w)));
  // 1) 업체 이름에 들어간 말(예: 그랜드 · 다한)이면 업체 자체 글로만 → 2) 아니면(예: 피부과 · 다낭 마사지) 업종까지 넓혀서 찾아요
  const lvl = full ? (SHOPS.some(s => any(textOf(s), "name")) ? "own" : "all") : "";
  // 검색어 전체가 그대로 들어간 업체가 있으면 그것만, 없으면 단어별로 모두 들어간 업체
  const whole = full && SHOPS.some(s => textOf(s)[lvl].includes(full));
  const hit = (t, k) => full && (k === lvl && whole ? t[k].includes(full) : any(t, k));
  const rank = s => !full ? 0 : hit(textOf(s), "name") ? 0 : 1;   // 이름에 들어간 업체가 맨 앞
  // 첫 화면이 병원 위주로 무겁게 보이지 않게: 피부관리 → 피부과 → 성형외과(중간) → 네일 · 헤어 · 바디 순서 (같은 업종 안에서는 인증업체 먼저, 그다음 실제 사진이 있는 곳 먼저)
  const CAT_ORDER = { skin: 0, derma: 1, surgery: 2, dental: 3, nail: 4, hair: 5, barber: 5.5, body: 6, package: 7 };
  const weight = s => CAT_ORDER[s.cat] ?? 0;
  const list = SHOPS.slice().sort((a, b) => rank(a) - rank(b) || pickRankCmp(a, b) || weight(a) - weight(b) || (b.best ? 1 : 0) - (a.best ? 1 : 0) || rankCmp(a, b) || (b.img ? 1 : 0) - (a.img ? 1 : 0)).filter(s => {
    return (!state.cat || catGroup(s.cat).id === state.cat) &&
           (state.city === "all" || s.city === state.city) &&
           (!state.openNow || isOpenNow(s)) && (!state.outcall || s.outcall) && state.feat.every(k => featYes(s, k)) && (!state.ko || (s.staffLangs || []).includes("ko")) &&
           (!full || hit(textOf(s), lvl));
  });
  const cur = CATEGORIES.find(c => c.id === state.cat);
  $("shopTitle").textContent = cur ? ui("shopsOf", { n: tx(cur.name) }) : ui("recommend");
  const card = (s, extra) => {
    const img = s.img ? `<img src="${s.img}" alt="" loading="lazy" decoding="async" data-fit="${s.imgFit || ""}" style="object-position:${s.imgPos || "50% 50%"}">` : phCard(s);
    return `<a class="shop ${s.best ? "is-best" : ""}${isPick(s) ? " is-pick" : ""}${extra ? " more-hide" : ""}" href="${shopLink(s.id)}"><div class="shop-media">${img}${s.best ? `<span class="best-badge"><i>✦</i>${ui("certBadge")}<i>✦</i></span>` : ""}</div><div class="info">
      ${hidBadge(s)}${pickBadge(s)}<b>${tx(s.name)}</b>
      ${s.rating ? `<div class="rate"><span class="rate-stars">${stars(Math.round(s.rating))}</span><b>${(+s.rating).toFixed(1)}</b><small>(${s.reviews})</small></div>` : ""}
      <div class="meta">${hasAddr(s) ? `${state.from && s.geo ? `<b class="dist">📍 ${distText(distKm(state.from, s.geo))}</b> · ` : ""}${shopCity(s)}` : `${cityName(s.city)} · ${tx((catDetail(s.cat) || catGroup(s.cat)).name)}`}</div>
      ${cardPrice(s)}
      <div class="card-badges">${openBadge(s)}${pmBadge(s)}${ocBadge(s)}${ptsBadge(s)}</div>
      <div class="tags card-tags">${s.tags.slice(0, CARD_TAGS).map(t => `<span class="tag">${tx(t)}</span>`).join("")}${s.tags.length > CARD_TAGS ? `<span class="tag tag-more" aria-hidden="true">+${s.tags.length - CARD_TAGS}</span>` : ""}</div>
    </div></a>`;
  };
  // ⚡ 속도: 업체가 수백 곳이라 한꺼번에 그리면 휴대폰이 2~3초 멈춰요 → 처음에는 앞쪽만 그리고 나머지는 '더 보기' · 조용한 시간에 이어서 그려요
  const LIM_M = window.matchMedia("(max-width: 700px)").matches ? MORE_N : 18;
  RESTQ.length = 0; restTok++; clearTimeout(restTimer); restTimer = setTimeout(() => restDrain(restTok), 350);
  const grid = (arr, cut) => { const lim = cut ? LIM_M : (arr.length > 60 ? 60 : arr.length), id = "g" + RESTQ.length;
    if (arr.length > lim) RESTQ.push({ id, rest: arr.slice(lim), cut, card });
    return `<div class="shop-grid" data-gid="${id}">${arr.slice(0, lim).map(s => card(s, false)).join("")}</div>`; };
  // 도시를 골랐고 그 도시 안내 글이 있으면 목록 위에 띠 하나
  const gb = $("cityGuide"); if (gb) gb.innerHTML = state.city !== "all" ? guideBar(state.city) : "";
  // 🔎 아무 업체에도 없는 말이면 '못 찾은 검색어'로 세요 (관리자 → 검색어 탭에서 동의어로 붙여요)
  if (full && !SHOPS.some(s => any(textOf(s), "all"))) missLater(state.q);
  if (!list.length) { $("shopGrid").innerHTML = `<p class="empty">${state.openNow ? ui("op_none") : state.feat.length ? ui("ft_none") : state.q ? ui("empty") : state.city !== "all" && cityState(state.city) === "coming" ? ui("citySoonMsg", { c: cityName(state.city) }) : ui("comingSoon")}</p>`; return; }
  // 카테고리를 고르지 않았으면 카테고리별로 묶어서 보여줘요
  // 가까운 순: 위치가 있는 업체를 가까운 차례로, 위치가 없는 업체는 그 뒤에
  const byFrom = arr => !state.from ? arr : arr.filter(s => s.geo).sort((a, b) => pickCmp(a, b) || distKm(state.from, a.geo) - distKm(state.from, b.geo)).concat(arr.filter(s => !s.geo));
  // 기준 장소를 고르면 한 줄로 · '내 위치에서 가까운 순'은 아래의 분야 묶음을 그대로 두고 묶음 안에서만 가까운 순
  if (state.from && state.fromName !== "me") {
    $("shopGrid").innerHTML = grid(byFrom(list));
    return;
  }
  if (!state.cat) {
    const first = state.city === "all" && !full && !state.openNow && !state.outcall && !state.feat.length && !state.ko;   // 검색 · 지역 · 필터를 고르면 결과를 다 보여 줘요
    $("shopGrid").innerHTML = CATEGORIES.map(c => {
      const arr = byFrom(list.filter(s => catGroup(s.cat).id === c.id));
      const cut = first && !moreOpen.has(c.id) && arr.length > MORE_N;
      return arr.length ? `<h3 class="cat-title">${c.icon} ${tx(c.name)} <small>${arr.length}</small></h3>${grid(arr, cut)}${cut ? `<button type="button" class="more-btn" data-more="${c.id}">${(MORE_T[lang] || MORE_T.en).replace("{n}", arr.length - MORE_N)} ▾</button>` : ""}` : "";
    }).join("");
  } else {
    $("shopGrid").innerHTML = grid(byFrom(list));
  }
}

$("shopGrid").addEventListener("click", e => {
  const btn = e.target.closest(".more-btn"); if (!btn) return;
  moreOpen.add(btn.dataset.more);
  const g = btn.previousElementSibling, it = RESTQ.find(x => x.id === g.dataset.gid);
  const first = it ? restPut(it, it.rest.length) : null; btn.remove();
  if (first) first.focus({ preventScroll: true });
});

// 📏 첫 화면에서 내려가면 머리글을 로고 · 검색 · 언어만 남는 얇은 한 줄로, 맨 위로 오면 원래대로
//    줄어든 높이만큼 아래 여백을 줘서 본문은 한 칸도 움직이지 않아요
const HD = document.querySelector("header.top");
let hdFull = 0, hdWait = 0;
// 모양을 바꾸는 순간은 안 보이게 한 뒤 살짝 나타나게 (버튼이 옮겨 다니는 것처럼 보이지 않아요)
function hdSwap(change) {
  HD.classList.add("swap"); change();
  requestAnimationFrame(() => requestAnimationFrame(() => HD.classList.remove("swap")));
}
function hdOff() {
  if (!HD.classList.contains("slim")) return;
  hdSwap(() => { HD.classList.remove("slim"); HD.style.marginBottom = ""; dispatchEvent(new Event("ud-fit")); });
}
function hdSlim() {
  hdWait = 0;
  if ($("home").hidden) { hdOff(); return; }
  if (!HD.classList.contains("slim")) {
    hdFull = HD.offsetHeight;
    if (scrollY >= hdFull) hdSwap(() => { HD.classList.add("slim"); HD.style.marginBottom = Math.max(0, hdFull - HD.offsetHeight) + "px"; });
  } else if (scrollY <= Math.max(0, hdFull - HD.offsetHeight)) hdOff();
}
const hdLater = () => { if (!hdWait) hdWait = requestAnimationFrame(hdSlim); };
addEventListener("scroll", hdLater, { passive: true });
addEventListener("resize", () => { hdOff(); hdLater(); });
hdLater();

if (state.q) { $("search").value = state.q; setTimeout(() => { const g = $("shopGrid"); if (g) g.scrollIntoView({ block: "start" }); }, 300); }
$("search").oninput = e => { state.q = e.target.value.trim(); if (!$("detail").hidden) location.hash = ""; drawShops();
  // 얇은 머리글에서 검색하면 결과 제목이 바로 아래에 오게
  if (HD.classList.contains("slim")) scrollTo(0, $("shopTitle").getBoundingClientRect().top + scrollY - HD.offsetHeight - 8); };

const STEP_SVG = ['<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/>','<rect x="3.5" y="5" width="17" height="15" rx="3"/><path d="M3.5 10h17M8 3v4M16 3v4"/>','<circle cx="12" cy="12" r="8.5"/><path d="m8.5 12.3 2.4 2.4 4.6-5"/>','<path d="m12 3.5 2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9 6.8 19.6l1-5.8-4.3-4.1 5.9-.9z"/>'];
$("steps").innerHTML = STEPS.map((s, i) => `<div class="card step"><span class="st-no">0${i + 1}</span><div class="big" aria-hidden="true"><svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${STEP_SVG[i] || ""}</svg></div><b>${tx(s.title).replace(/^\d+\.\s*/, "")}</b><p>${tx(s.desc)}</p></div>`).join("");
// 이용 후기: 업체별로 게시된 후기 중 최신 6개 (없으면 칸을 숨겨요)
function drawReviews() {
  const allRevs = SHOPS.flatMap(s => (s.userReviews || []).map(r => ({ ...r, shop: s })))
    .sort((a, b) => (b.date || "").localeCompare(a.date || "")).slice(0, 6);
  $("reviews").closest("section").hidden = !allRevs.length;
  $("reviews").innerHTML = allRevs.map(r => `<a class="card rv-home" href="${shopLink(r.shop.id)}">
    <div class="rv-stars">${stars(r.stars)}</div><p>${esc(r.text.length > 90 ? r.text.slice(0, 90) + "…" : r.text)}</p>
    <small>${esc(r.name)} · ${esc(tx(r.shop.name))}</small></a>`).join("");
}
drawReviews();
$("faq").innerHTML = FAQ.map(f => `<details><summary>${tx(f.q)}</summary><p>${tx(f.a)}</p></details>`).join("");

drawCities(); drawNear(); drawCats(); drawShops();

// ---------- 화면 전환: 업체를 누르면 새로고침 없이 상세 화면으로, 뒤로 가면 보던 위치로 (첫 화면 · 지역찾기 · 업체 상세)
let homeY = 0, areaY = 0;
// 지도 카드(.mc)의 주소는 손님 언어의 업체 페이지예요 (새 탭 · 주소 복사용) · 그냥 누르면 새로고침 없이 상세 화면
const CARD_PAGE = /^(?:\/(?:en|ja|zh|zh-tw|ru|fr|de|es|hi|th|id))?\/s\/([^/?#]+)\/(?:\?lang=[\w-]+)?$/;
document.addEventListener("click", e => {
  const a = e.target.closest('a[href*="/s/"], a[href^="#/shop/"], a[href="#/map"]'); if (!a) return;
  if (!$("home").hidden) homeY = window.scrollY; else if (!$("area").hidden) areaY = window.scrollY;
  const m = a.getAttribute("href").match(a.classList.contains("mc") ? CARD_PAGE : /^\/s\/([^/]+)\/$/);
  if (m && !e.ctrlKey && !e.metaKey && !e.shiftKey && e.button === 0 && a.target !== "_blank") { e.preventDefault(); location.hash = "#/shop/" + m[1]; }
}, true);
function closeDetail() {
  $("detail").hidden = true; $("detail").innerHTML = "";
  document.querySelectorAll(".cta-bar").forEach(e => e.remove());
  document.body.classList.remove("has-cta");
  document.title = HOME_TITLE;
}
function route() {
  const m = location.hash.match(/^#\/shop\/(.+)$/);
  if (m) {
    $("home").hidden = true; $("detail").hidden = false;
    UDMAP.show("");
    renderShop(decodeURIComponent(m[1]));
    window.scrollTo(0, 0);
  } else if (location.hash === "#/map") {
    if (!$("detail").hidden) closeDetail();
    $("home").hidden = true;
    UDMAP.show("area");
    window.scrollTo(0, areaY);
  } else {
    if (!$("home").hidden) return;
    if (!$("detail").hidden) closeDetail();
    $("home").hidden = false;
    UDMAP.show("home");
    window.scrollTo(0, homeY);
  }
}
UDMAP.init();
UDMAP.show("home");
addEventListener("hashchange", () => { route(); hdOff(); hdLater(); });
route();

/* 🤝 엉클데이와 함께하는 곳 — 제휴 업체 사진이 옆으로 천천히 흘러가요 (labsby 로고 띠처럼)
 *  예약 받는(검수 끝난) 업체 중 사진 있는 곳만 · 인증업체(✦) 먼저 · 평소에는 저절로 흐르고, 손가락으로 밀거나 마우스로 끌어서 찾을 수 있어요
 *  (만지는 동안 · 마우스를 올린 동안은 멈추고, 놓으면 2초 뒤 다시 흘러요) · 누르면 업체 상세 화면 · '움직임 줄이기' 설정이면 손으로 넘기는 줄로 */
let wuStop = null, wuAt = 0;   // wuAt: 한 묶음 안에서 지금 보고 있는 자리 (0~1) — 다시 그려도 이어져요
function wuRun(box, secs) {
  const mask = box.querySelector(".wu-mask"), track = box.querySelector(".wu-track");
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  // ⚡ 속도: 폭은 매 프레임 다시 재지 않고(재면 화면 전체를 다시 계산해요) 크기가 바뀔 때만 · 화면 밖이거나 탭이 숨겨졌으면 멈춰요
  let uCache = 0, uDirty = true, onScreen = true, focusIn = false;
  const unit = () => { if (uDirty) { uCache = (track.scrollWidth + (parseFloat(getComputedStyle(track).columnGap) || 0)) / 3; uDirty = false; } return uCache; };   // 똑같은 묶음 3개 중 하나의 폭
  const ro = window.ResizeObserver ? new ResizeObserver(() => { uDirty = true; }) : null; if (ro) { ro.observe(track); ro.observe(mask); }
  const io = window.IntersectionObserver ? new IntersectionObserver(es => { onScreen = es[es.length - 1].isIntersecting; if (onScreen) last = 0; }) : null; if (io) io.observe(mask);
  mask.addEventListener("focusin", () => { focusIn = true; }); mask.addEventListener("focusout", () => { focusIn = false; });
  track.addEventListener("load", () => { uDirty = true; }, true);
  let pos = null, last = 0, raf = 0, hover = false, touching = false, drag = null, until = 0, dragged = false;
  const hold = ms => { until = Math.max(until, performance.now() + ms); };
  const frame = now => {
    raf = requestAnimationFrame(frame);
    if (!onScreen || document.hidden) { last = 0; return; }
    const dt = Math.min(now - (last || now), 64) / 1000; last = now;
    if (calm.matches) { pos = null; return; }
    const u = unit(); if (u <= 0) return;
    if (pos === null) { pos = u * (1 + wuAt); mask.scrollLeft = pos; return; }   // 처음 · 상세 화면에서 돌아왔을 때
    if (hover || touching || drag || now < until || (focusIn && mask.querySelector(":focus-visible"))) {
      const x = mask.scrollLeft;   // ⚡ 읽기는 만지는 동안에만 (평소 흐를 때 읽으면 매 프레임 화면을 다시 계산해요)
      pos = x;
      // 가운데 묶음에서 벗어나면 같은 그림 자리로 옮겨요 — 밀고 있을 때는 끝에 닿기 직전에만 (관성 스크롤이 끊기지 않게)
      const idle = !touching && !drag && now > until - 1500, max = mask.scrollWidth - mask.clientWidth;
      if ((idle && (x < u * .5 || x > u * 1.5)) || x < 40 || x > max - 40) {
        const to = x < u ? x + u : x - u;
        if (drag) drag.left += to - x;
        mask.scrollLeft = pos = to;
      }
    } else {
      pos += u / secs * dt;
      if (pos >= u * 2) pos -= u; else if (pos < u * .5) pos += u;
      mask.scrollLeft = pos;
    }
    wuAt = (((pos % u) + u) % u) / u;
  };
  mask.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") hover = true; });
  mask.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { hover = false; hold(300); } });
  mask.addEventListener("touchstart", () => { touching = true; }, { passive: true });
  ["touchend", "touchcancel"].forEach(t => mask.addEventListener(t, () => { touching = false; hold(2000); }, { passive: true }));
  mask.addEventListener("wheel", () => hold(2000), { passive: true });
  mask.addEventListener("scroll", () => { if (performance.now() < until) hold(2000); }, { passive: true });   // 밀고 난 뒤 미끄러지는 동안은 계속 기다려요
  // PC: 마우스로 끌어서 넘기기 (끌었으면 업체가 눌리지 않아요)
  const move = e => { if (!drag) return; const dx = e.clientX - drag.x; if (Math.abs(dx) > 6) { dragged = true; mask.classList.add("wu-drag"); } if (dragged) mask.scrollLeft = drag.left - dx; };
  const up = () => { if (!drag) return; drag = null; mask.classList.remove("wu-drag"); hold(2000); setTimeout(() => { dragged = false; }, 0); };
  const eat = e => { if (dragged && mask.contains(e.target)) { e.preventDefault(); e.stopPropagation(); } };
  mask.addEventListener("pointerdown", e => { if (e.pointerType !== "mouse" || e.button !== 0) return; dragged = false; drag = { x: e.clientX, left: mask.scrollLeft }; });
  mask.addEventListener("dragstart", e => e.preventDefault());
  addEventListener("pointermove", move); addEventListener("pointerup", up); addEventListener("pointercancel", up); addEventListener("click", eat, true);
  raf = requestAnimationFrame(frame);
  return () => { cancelAnimationFrame(raf); removeEventListener("pointermove", move); removeEventListener("pointerup", up); removeEventListener("pointercancel", up); removeEventListener("click", eat, true); };
}
function drawWithUs() {
  const box = $("withUs"); if (!box) return;
  // 엉클 인증업체(best)와 엉클강추(pick)만 · 인증 먼저, 강추(인증이기도 해요)가 뒤 · 같은 그룹 안은 예전 정렬(강추는 하루 단위 섞기, 그 외 별점)
  const list = SHOPS.filter(s => s.img && s.verified && !s.hidden && (s.best || isPick(s))).sort((a, b) => (isPick(a) ? 1 : 0) - (isPick(b) ? 1 : 0) || pickCmp(a, b) || (b.rating || 0) - (a.rating || 0)).slice(0, 18);
  if (list.length < 4) { box.hidden = true; return; }
  const item = (s, dup) => `<a class="wu-i${isPick(s) ? " is-pick" : ""}" href="${shopLink(s.id)}"${dup ? ' tabindex="-1" aria-hidden="true"' : ""}><span class="wu-img">${s.contracted ? `<i class="wu-crown" role="img" aria-label="${ui("withUsCrown")}" title="${ui("withUsCrown")}"><svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="#fff" d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z"/></svg></i>` : ""}<img src="${s.img}" alt="" loading="lazy" decoding="async" onerror="this.closest('.wu-i').remove()" style="object-position:${s.imgPos || "50% 50%"}"></span><b>${esc(tx(s.name).replace(/\s*\(.*\)\s*$/, ""))}</b></a>`;
  // 곳 수가 적어 한 줄에 다 들어가면 흐르지 않고 가운데에 가만히 보여요 (반복 · 흐르기 없음)
  const tileW = innerWidth <= 600 ? 100 : 130, room = (box.clientWidth || innerWidth - 32);
  if (wuStop) { wuStop(); wuStop = null; }
  if (list.length * tileW <= room) {
    box.innerHTML = `<h2>${ui("withUs")}</h2><p class="wu-sub">${ui("withUsSub")}</p>
    <div class="wu-mask wu-static"><div class="wu-track wu-static">${list.map(s => item(s, false)).join("")}</div></div>`;
    box.hidden = false; box.classList.remove("wu-wait"); return;
  }
  // 넓은 화면에서도 띠가 끊기지 않게 최소 14칸이 되도록 반복한 묶음을 3번 이어 붙여요 (양쪽으로 밀 수 있게 가운데에서 시작 · 가운데 묶음만 키보드로 고를 수 있게)
  const base = Array.from({ length: Math.max(1, Math.ceil(14 / list.length)) }, () => list).flat();
  const copy = real => base.map((s, i) => item(s, !real || i >= list.length)).join("");
  if (wuStop) wuStop();
  box.innerHTML = `<h2>${ui("withUs")}</h2><p class="wu-sub">${ui("withUsSub")}</p>
    <div class="wu-mask"><div class="wu-track">${copy(false)}${copy(true)}${copy(false)}</div></div>`;
  box.hidden = false; box.classList.remove("wu-wait");
  wuStop = wuRun(box, base.length * 3.2);   // 한 묶음이 지나가는 시간(초) = 예전 흐르는 속도 그대로
}
drawWithUs();
setTimeout(() => $("withUs")?.classList.remove("wu-wait"), 6000);

// 데이터베이스에서 새 정보가 오면 화면을 다시 그려요
window.onLiveUpdate = () => {
  drawCities(); drawNear(); drawCats(); drawShops(); drawReviews(); drawWithUs(); $("withUs")?.classList.remove("wu-wait"); UDMAP.sync();
  const m = location.hash.match(/^#\/shop\/(.+)$/);
  if (m && !document.querySelector("#detail form:not([hidden]) input:focus, #detail textarea:focus")) renderShop(decodeURIComponent(m[1]));
};

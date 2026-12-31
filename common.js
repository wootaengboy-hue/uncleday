/* 모든 페이지가 같이 쓰는 도구(언어 전환, 가격 표시). 보통 수정할 일 없어요. */
const $ = id => document.getElementById(id);

// 현재 언어 결정: 주소의 ?lang= → 직접 고른(저장된) 값 → 언어가 정해진 주소(/s/ 업체 페이지) → 브라우저 언어
let lang = (() => {
  const ids = LANGS.map(l => l.id);
  let v = null;
  try { v = v || localStorage.getItem("lang"); } catch (e) {}
  // 예약확인증(booking.html)은 직원이 링크에 붙인 ?lang= 으로 열리지만, 손님이 그 페이지에서 직접 고른 언어가 있으면 그게 우선이에요
  try { const q = new URLSearchParams(location.search).get("lang"), pk = /\/booking\.html$/.test(location.pathname) ? localStorage.getItem("ud_bk_pick") : null;
    if (pk && ids.includes(pk)) v = pk; else if (q && ids.includes(q)) { v = q; localStorage.setItem("lang", q); } } catch (e) {}
  // 처음 온 손님은 주소의 언어로 보여 줘요 (검색엔진도 같은 언어를 봐요)
  if (!v && /^\/s\/[^/]+\//.test(location.pathname)) v = /^vi/i.test(navigator.language || "") ? "vi" : document.documentElement.lang;   // 베트남어 브라우저는 저장된 선택이 없을 때만 베트남어로 (구글 로봇은 영어라 한국어 그대로)
  if (!v) { const n = navigator.language || ""; v = /^zh-(TW|HK|MO|Hant)/i.test(n) ? "zh-TW" : n.slice(0, 2); }
  return ids.includes(v) ? v : ids.includes("en") && v !== "ko" ? "en" : "ko";
})();
document.documentElement.lang = lang;

// 언어별 글자 꺼내기 (없으면 영어 → 한국어)
// 도시별 안내 글 (c/<도시>/guide/). 새 가이드를 만들면 여기에 한 줄 추가해요 (tools/guides.py 와 같이)
const CITY_GUIDES = {
  danang: { ko: "다낭 마사지 가이드", en: "Da Nang massage guide", vi: "Cẩm nang massage Đà Nẵng" },
  nhatrang: { ko: "나트랑 마사지 가이드", en: "Nha Trang massage guide", vi: "Cẩm nang massage Nha Trang" },
  hcm: { ko: "호치민 마사지 가이드", en: "Ho Chi Minh massage guide", vi: "Cẩm nang massage TP.HCM" },
  hanoi: { ko: "하노이 마사지 가이드", en: "Hanoi massage guide", vi: "Cẩm nang massage Hà Nội" },
};
const guideBar = (city, cls) => { const g = CITY_GUIDES[city]; if (!g) return "";
  return `<a class="guide-bar ${cls || ""}" href="${lang === "ko" ? "" : "/en"}/c/${city}/guide/"><span class="gb-ic">📘</span><span><b>${ui("guide_" + city)}</b><small>${ui("guideSub")}</small></span><span class="gb-go">›</span></a>`; };
const tx = v => (v && typeof v === "object" && !Array.isArray(v)) ? (v[lang] || v.en || v.ko || "") : (v ?? "");
const travelOn = () => typeof TRAVEL_LANGS !== "undefined" && TRAVEL_LANGS.includes(lang);   // 여행자 정보 입구를 보일 언어인지 (data.js 의 TRAVEL_LANGS)
const ui = (k, vars = {}) => {
  let s = (UI[lang] && UI[lang][k]) ?? UI.en[k] ?? UI.ko[k] ?? k;
  if (typeof s === "string") for (const x in vars) s = s.replace("{" + x + "}", vars[x]);
  return s;
};

// 가격: ₫450,000 (약 ₩24,700)
function money(vnd) {
  if (!vnd) return ui("consultPrice");
  let s = "₫" + vnd.toLocaleString("en-US");
  const r = SITE.rates[lang];
  if (r) {
    const v = Math.round(vnd * r.rate / r.round) * r.round;
    s += ` (${ui("approx")} ${r.symbol}${v.toLocaleString("en-US")})`;
  }
  return s;
}
// 환산 부분만: " (약 ₩24,700)" · 환산이 없는 언어(베트남어)나 가격이 없으면 빈 글자 (추가 항목 · 할인 전 정가처럼 ₫ 가격 옆에 따로 붙일 때)
function fxAfter(vnd) {
  const r = vnd && SITE.rates[lang]; if (!r) return "";
  return ` (${ui("approx")} ${r.symbol}${(Math.round(vnd * r.rate / r.round) * r.round).toLocaleString("en-US")})`;
}
// 💱 환율: data/fx.json(하루 한 번 자동 갱신) → 이 브라우저에 저장해 둔 값 → data.js 의 비상용 고정값 순서 · 30일 넘게 오래된 값은 안 써요
const FX = { d: "", src: "", age: -1 };
(function loadFx() {
  const apply = j => {
    if (!j || !j.vnd || !/^\d{4}-\d\d-\d\d$/.test(j.date || "")) return false;
    const age = Math.floor((Date.now() - Date.parse(j.date + "T00:00:00Z")) / 864e5);
    if (!(age <= 30)) return false;
    let n = 0;
    for (const l in SITE.rates) { const r = SITE.rates[l], v = r.cur && j.vnd[r.cur]; if (v > 0 && v < 5) { r.rate = v; n++; } }
    if (!n) return false;
    FX.d = j.date; FX.src = j.source || ""; FX.age = age; return true;
  };
  try { apply(JSON.parse(localStorage.getItem("ud_fx") || "null")); } catch (e) {}
  try { fetch("/data/fx.json", { cache: "no-cache" }).then(r => r.ok ? r.json() : null).then(j => { if (j && apply(j)) { try { localStorage.setItem("ud_fx", JSON.stringify(j)); } catch (e) {} } }).catch(() => {}); } catch (e) {}
})();
// 가격 아래 작은 안내: 환산은 참고용 · 환율 기준일 · 실제 결제는 매장 가격(₫) 기준 · 환율 값이 없으면(고정값) 기준일 없이 참고용만
function fxNote() {
  if (!SITE.rates[lang]) return "";
  const old = FX.age > 7 ? " " + ui("fxOld") : "";
  const src = FX.src === "exchangerate-api" ? ' · <a href="https://www.exchangerate-api.com" target="_blank" rel="noopener">Rates By Exchange Rate API</a>' : "";
  return `<small class="fx-note">${FX.d ? ui("fxNote", { d: FX.d }) : ui("fxNoteN")}${old}${src}</small>`;
}
// 10,000동 미만 가격은 입력 실수로 보고 "~부터 가격" 계산에서만 빼요 (업체 상세의 실제 메뉴 표시는 그대로 · tools/share-build.py 의 PRICE_FLOOR 와 같은 값)
const PRICE_FLOOR = 10000;
// 가장 싼 메뉴 가격 (🎁 할인 중이면 할인가 기준) · 가격이 없으면 0
const minPrice = shop => {
  const ps = shop.menu.filter(m => m.price >= PRICE_FLOOR).map((m, i) => { const pf = typeof promoFor === "function" && m.price > 0 ? promoFor(shop, shop.menu.indexOf(m)) : null; return pf && pf.cut ? pf.price : m.price; }).filter(p => p > 0);
  return ps.length ? Math.min(...ps) : 0;
};
// 카드용 짧은 가격: ₫319K~ · ₫1.25M~ (원화 환산은 상세 화면에만) · 실제 가장 싼 값보다 낮거나 높게 보이지 않게 필요한 소수까지 적어요
const shortVnd = v => {
  const f = (n, u) => String(+(v / n).toFixed(String(n).length - 1)) + u;
  return "₫" + (v >= 1e6 ? f(1e6, "M") : v >= 1e3 ? f(1e3, "K") : String(v));
};
// 카드의 가격 줄 (항상 한 줄 · 같은 높이)
// 🔒 관리자(full) 미리보기에서만 보이는 숨김 업체 표시 (live.js 가 _hidden 을 붙여요 · 손님에게는 없음)
/* ⭐ 엉클 강추 등급 (shops.data.pick = true · 관리자 업체 편집 스위치) — 인증(best)과 별개 · 정렬: 강추 → 인증 → 나머지 */
const isPick = s => !!(s && s.pick);
const pickDay = (() => { try { const d = new Date(Date.now() + 7 * 3600e3); return d.getUTCFullYear() * 400 + d.getUTCMonth() * 31 + d.getUTCDate(); } catch (e) { return 0; } })();   // 베트남 날짜 기준 하루 한 번 바뀌는 숫자
const pickMix = s => { let h = pickDay; const t = String(s && s.id || ""); for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0; return h % 1000; };   // 강추끼리 순서를 하루 단위로 고정해서 섞어요
const pickCmp = (a, b) => (isPick(b) ? 1 : 0) - (isPick(a) ? 1 : 0) || (isPick(a) && isPick(b) ? pickMix(a) - pickMix(b) : 0);
/* 🏅 노출 순서 (shops.data.rank · 작은 숫자가 위 · 비우면 뒤) — 같은 도시 · 같은 분야 안에서만 의미가 있어요. 거리 기준인 지도 · 가까운 순에는 안 써요 */
const rankOf = s => { const n = s && s.rank != null && s.rank !== "" ? Number(s.rank) : NaN; return isFinite(n) ? n : Infinity; };
const rankCmp = (a, b) => { const x = rankOf(a), y = rankOf(b); return x === y ? 0 : x < y ? -1 : 1; };
const pickRankCmp = (a, b) => (isPick(b) ? 1 : 0) - (isPick(a) ? 1 : 0) || (isPick(a) && isPick(b) ? rankCmp(a, b) || (rankOf(a) === Infinity ? pickMix(a) - pickMix(b) : 0) : 0);   // 강추: 노출 순서가 있는 곳 먼저 · 없는 곳은 하루 단위로 섞기(예전 그대로)
const pickBadge = s => isPick(s) ? `<span class="pick-badge" title="${ui("pickBadge")}"><i>★</i>${ui("pickBadge")}</span>` : "";
const hidBadge = s => s && s._hidden ? '<span class="hid-badge">🔒 비공개 · 관리자만 보여요</span>' : "";
const cardPrice = shop => { const v = minPrice(shop); return v ? `<div class="price card-price">${shortVnd(v)}~</div>` : `<div class="price card-price soon">${ui("priceSoon")}</div>`; };
// 주소가 적혀 있는지 (업체 상세 화면과 같은 기준)
const hasAddr = shop => !!String(tx(shop.address) || "").trim() && !/확인 중|to be confirmed/i.test(JSON.stringify(shop.address));
// 업체 상세 💰 가격: 가장 싼 것 ~ 가장 비싼 것 (할인 중이면 할인가) · 예: ₫448,000 ~ ₫5,408,000 (약 ₩24,600 ~ ₩297,000)
const priceRange = shop => {
  const ps = shop.menu.map((m, i) => { const pf = typeof promoFor === "function" && m.price > 0 ? promoFor(shop, i) : null; return pf && pf.cut ? pf.price : m.price; }).filter(p => p > 0);
  if (!ps.length) return ui("consultPrice");
  const lo = Math.min(...ps), hi = Math.max(...ps); if (lo === hi) return money(lo);
  const r = SITE.rates[lang], k = v => Math.round(v * r.rate / r.round) * r.round;
  return `₫${lo.toLocaleString("en-US")} ~ ₫${hi.toLocaleString("en-US")}` + (r ? ` (${ui("approx")} ${r.symbol}${k(lo).toLocaleString("en-US")} ~ ${r.symbol}${k(hi).toLocaleString("en-US")})` : "");
};

// 🕒 요일별 영업시간 (shop.hours · 병원처럼 점심시간이 있거나 요일마다 다른 곳)
//   hours = { "1": [["07:00","12:00"],["13:00","16:30"]], "6": [["07:00","12:00"]] } · 키 0=일 … 6=토 · 없는 요일 = 휴무
//   hours 가 없으면 예전처럼 open ~ close · closed(쉬는 요일)
const hmMin = t => { const [h, m] = String(t || "").split(":").map(Number); return (h || 0) * 60 + (m || 0); };
const minHm = x => { x = ((x % 1440) + 1440) % 1440; return String(Math.floor(x / 60)).padStart(2, "0") + ":" + String(x % 60).padStart(2, "0"); };
function dayRanges(shop, d) {
  if (shop && shop.hours && typeof shop.hours === "object") return (shop.hours[d] || shop.hours[String(d)] || []).filter(r => r && r[0] && r[1]);
  if (!shop || !shop.open || !shop.close || (shop.closed || []).includes(d)) return [];
  return [[shop.open, shop.close]];
}
// ⏳ 마지막 예약 시간 (shop.lastBook = 기본 "18:30" · shop.lastBookWd = {"5":"17:00"} 요일별 예외 · 0=일 … 6=토) · 없으면 null
//   null 이면 예전처럼 "닫는 시간 − 시술 시간"이 마지막 시작 시간
function lastBookFor(shop, wd) {
  if (!shop) return null;
  const ok = v => typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : null;
  return ok((shop.lastBookWd || {})[wd]) || ok(shop.lastBook);
}
// "월~금 07:00~12:00, 13:00~16:30" 처럼 같은 시간끼리 묶은 줄들 (월요일부터)
function hoursLines(shop) {
  const days = ui("days"), order = [1, 2, 3, 4, 5, 6, 0], txt = d => dayRanges(shop, d).map(r => r[0] + "~" + r[1]).join(", ");
  const out = []; let i = 0;
  while (i < 7) { const t = txt(order[i]); let j = i; while (j + 1 < 7 && txt(order[j + 1]) === t) j++;
    if (t) out.push((i === j ? days[order[i]] : days[order[i]] + "~" + days[order[j]]) + " " + t); i = j + 1; }
  return out;
}
// 🟢 지금 영업 중? — 베트남 시간(UTC+7) 기준 · 자정 넘어 끝나는 가게(예: 10:00 ~ 02:00) · 점심시간(쉬는 시간)도 맞게
function openInfo(shop) {
  if (!shop || !((shop.open && shop.close) || shop.hours)) return null;
  const now = new Date(Date.now() + 7 * 36e5), d = now.getUTCDay(), m = now.getUTCHours() * 60 + now.getUTCMinutes();
  const span = r => { const o = hmMin(r[0]); let c = hmMin(r[1]); if (c <= o) c += 1440; return [o, c]; };
  for (const r of dayRanges(shop, d)) { const [o, c] = span(r); if (m >= o && m < c) return { open: true, soon: c - m <= 60, until: minHm(c) }; }
  for (const r of dayRanges(shop, (d + 6) % 7)) { const [o, c] = span(r); if (c > 1440 && m + 1440 < c) return { open: true, soon: c - 1440 - m <= 60, until: minHm(c) }; }
  const today = dayRanges(shop, d); if (!today.length) return { open: false, off: true };
  const next = today.map(span).filter(([o]) => o > m).sort((x, y) => x[0] - y[0])[0];
  if (next) return { open: false, at: minHm(next[0]) };
  return { open: false, done: true };
}
function openBadge(shop) {
  const i = openInfo(shop); if (!i) return "";
  if (i.open) return `<span class="op ${i.soon ? "op-soon" : "op-on"}">${i.soon ? ui("op_soon", { t: i.until }) : ui("op_now") + " · " + ui("op_until", { t: i.until })}</span>`;
  return `<span class="op op-off">${i.off ? ui("op_off") : i.at ? ui("op_before", { t: i.at }) : ui("op_closed")}</span>`;
}
const isOpenNow = shop => { const i = openInfo(shop); return !!(i && i.open); };
// 💸 포인트 적립 표시 (비율은 업체와 협의되면 SITE.ptsRate 로 숫자 표시) · 예약 가능한 업체에만
const ptsOn = shop => shop && shop.verified !== false && shop.open && shop.menu && shop.menu.length;
const ptsBadge = shop => ptsOn(shop) ? `<span class="pts-b" title="${esc(ui("pts_hint"))}">${SITE.ptsRate ? ui("pts_badgeN", { p: SITE.ptsRate }) : ui("pts_badge")}</span>` : "";
// 🎁 업체별 할인 이벤트 (universe39 · shop.promos) — 오늘(베트남 시간) 진행 중인 것만
// { id, on, kind: pct|amt|text, v, menus: [메뉴 번호…] (비면 전 메뉴), from, to, t: {vi, ko, en} }
const pmDay = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
const pmLive = (p, d) => p && p.on !== false && (!p.from || d >= p.from) && (!p.to || d <= p.to) && (p.kind === "text" ? !!(p.t && (p.t.vi || p.t.ko || p.t.en)) : p.v > 0);
const promosOn = (shop, d) => ((shop && shop.promos) || []).filter(p => pmLive(p, d || pmDay()));
const pmCut = (p, price) => !price || !p ? 0 : p.kind === "pct" ? Math.round(price * Math.min(p.v, 90) / 100 / 1000) * 1000 : p.kind === "amt" ? Math.min(p.v, price) : 0;
const pmFits = (p, i) => !(p.menus && p.menus.length) || p.menus.includes(i);
// 조건 할인 (universe50): ppl = 최소 인원 · tf ~ tt = 예약 시작 시간대. 인원 · 시간을 모르면(메뉴 목록) 조건 할인은 빼고 계산해요
const pmCond = p => !!(p && (+p.ppl > 1 || p.tf));
const pmOk = (p, cx) => !pmCond(p) || (!!cx && (!(+p.ppl > 1) || (+cx.ppl || 1) >= +p.ppl) && (!p.tf || (!!cx.tm && cx.tm >= p.tf && cx.tm < (p.tt || "24:00"))));
function promoFor(shop, i, d, cx) {   // 그 메뉴에 맞는 가장 큰 할인 (서버 promo_pick 과 같은 규칙) · cx = { ppl, tm } 예약 폼의 인원 · 시간
  const m = shop.menu[i]; let best = null, bc = 0, txt = null;
  promosOn(shop, d).filter(p => pmFits(p, i) && pmOk(p, cx)).forEach(p => { if (p.kind === "text") { txt = txt || p; return; } const c = pmCut(p, m && m.price); if (c > bc) { bc = c; best = p; } });
  return best ? { p: best, cut: bc, price: m.price - bc } : txt ? { p: txt, cut: 0, price: m && m.price } : null;
}
// ➕ 추가 요금 (shop.extras) — 관리사 팁처럼 할인 없이 가게에서 함께 내는 돈 (엉클데이 정산 대상 아님)
// { id, t: {vi, ko, en}, amt: 모든 메뉴 같은 금액, mins: { "60": 50000, … } 시간별 금액(있으면 우선), menus: [메뉴 번호…] (비면 전 메뉴) }
function extrasFor(shop, i) {
  const m = shop && shop.menu && shop.menu[i]; if (!m) return [];
  return ((shop.extras) || []).filter(e => !(e.menus && e.menus.length) || e.menus.includes(i)).map(e => {
    const v = e.mins && e.mins[m.min] != null && e.mins[m.min] !== "" ? +e.mins[m.min] : +e.amt || 0;
    return { n: tx(e.t) || ui("ex_fee"), v };
  }).concat(+m.tip > 0 ? [{ n: ui("ex_tip"), v: +m.tip }] : []).filter(x => x.v > 0);   // 메뉴마다 다른 팁 (m.tip)
}
const pmName = p => { const t = p.t || {}; return t[lang] || (lang === "vi" ? "" : t.en || (lang === "ko" ? t.ko : "")) || (p.kind === "text" ? t.en || t.ko || t.vi || "" : ""); };
const pmOff = p => p.kind === "pct" ? ui("pm_pct", { v: p.v }) : p.kind === "amt" ? ui("pm_amt", { v: "₫" + Number(p.v).toLocaleString("en-US") }) : "";
const pmTag = p => p.kind === "pct" ? "-" + p.v + "%" : p.kind === "amt" ? "-₫" + Number(p.v).toLocaleString("en-US") : "🎁";
const pmMD = d => d ? (+d.slice(5, 7)) + "/" + (+d.slice(8, 10)) : "";
function pmLine(p, shop) {   // "개업 3주년 · 전 메뉴 20% 할인 · 12/31까지"
  const nm = p.menus && p.menus.length && shop ? [...new Set(p.menus.map(i => shop.menu[i] ? tx(shop.menu[i].name) : "").filter(Boolean))] : [];   // 시간만 다른 메뉴는 이름 하나로
  const scope = p.menus && p.menus.length ? (nm.length && nm.length <= 2 ? nm.join(", ") : ui("pm_some")) : ui("pm_all");
  const when = p.to ? ui("pm_until", { d: pmMD(p.to) }) : p.from && p.from > pmDay() ? ui("pm_from", { d: pmMD(p.from) }) : "";
  const cond = [+p.ppl > 1 ? ui("pm_ppl", { n: p.ppl }) : "", p.tf ? ui("pm_time", { a: p.tf, b: p.tt || "24:00" }) : ""].filter(Boolean).join(" + ");
  return [pmName(p), cond && !pmName(p).includes(cond) ? cond : "", p.kind === "text" ? "" : scope + " " + pmOff(p), when].filter(Boolean).join(" · ");
}
// 문구 이벤트의 배지용 짧은 말: p.b(짧은 문구 · 언어별)가 있으면 그것 · 없으면 이름에서 괄호 앞까지
const pmShort = p => { const b = p && p.b; const v = b && (b[lang] || (lang === "vi" ? "" : b.en || (lang === "ko" ? b.ko : ""))); return v || (pmName(p) || "").replace(/\s*[(（].*$/, ""); };
const pmBadge = shop => { const ps = promosOn(shop); if (!ps.length) return "";
  // 목록 배지: 가장 많은 메뉴에 걸린 % 할인 (키즈 50%처럼 일부 메뉴만 큰 할인이면 대표 할인을 보여요)
  const wide = p => (pmCond(p) ? 0 : 1e7) + (p.menus && p.menus.length ? p.menus.length : 1e6), pp = ps.filter(p => p.kind === "pct").sort((a, b) => wide(b) - wide(a) || b.v - a.v);   // 조건 없는 할인 먼저
  const pct = pp.length ? pp[0].v : 0, amt = ps.find(p => p.kind === "amt");
  return `<span class="pm-b">🎁 ${pct ? "-" + pct + "%" : amt ? pmTag(amt) : `<span class="pm-bt">${esc(pmShort(ps[0]) || ui("pm_title").replace("🎁 ", ""))}</span>`}</span>`; };
const ocBadge = shop => shop && shop.outcall ? `<span class="oc-b">${ui("oc_badge")}</span>` : "";
// ⚡ 업체별 예약 확정 속도 (universe35 shop_speed · 실제 기록 3건 이상인 업체만)
let SHOP_SPEED = null;
function shopSpeed() {
  if (SHOP_SPEED) return SHOP_SPEED;
  try { const c = JSON.parse(sessionStorage.getItem("ud-shop-speed") || "null"); if (c) return (SHOP_SPEED = Promise.resolve(c)); } catch (e) {}
  SHOP_SPEED = (typeof LIVE !== "undefined" && LIVE.on ? LIVE.rpc("shop_speed", {}) : Promise.resolve({})).then(j => { j = j || {}; try { sessionStorage.setItem("ud-shop-speed", JSON.stringify(j)); } catch (e) {} return j; }).catch(() => ({}));
  return SHOP_SPEED;
}
function speedText(sp) {
  if (!sp || !(sp.n >= 3) || sp.min == null) return "";
  const m = Math.max(1, +sp.min);
  return m <= 60 ? ui("sp_min", { n: m }) : m <= 12 * 60 ? ui("sp_hr", { n: Math.ceil(m / 60) }) : "";
}

// 📲 홈 화면에 추가 (앱처럼) — 안드로이드 · 크롬은 설치 창, 아이폰은 Safari 안내 문구
window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); window.UD_BIP = e; pwaBtn(); });
if ("serviceWorker" in navigator) { try { navigator.serviceWorker.register("/sw.js").catch(() => {}); } catch (e) {} }
function pwaBtn() {
  const fp = document.getElementById("footPriv"); if (!fp) return;
  const standalone = (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && /safari/i.test(navigator.userAgent) && !/crios|fxios|kakaotalk|naver|instagram|fban/i.test(navigator.userAgent);
  let w = document.getElementById("pwaWrap");
  if (standalone || !(window.UD_BIP || ios)) { if (w) w.remove(); return; }
  if (!w) { w = document.createElement("div"); w.id = "pwaWrap"; w.className = "pwa-wrap"; fp.after(w); }
  w.innerHTML = `<button type="button" class="pwa-btn">${ui("pwa_btn")}</button><small>${ui("pwa_desc")}</small><p class="pwa-ios" hidden>${ui("pwa_ios")}</p>`;
  w.querySelector(".pwa-btn").onclick = async () => {
    if (window.UD_BIP) { const e = window.UD_BIP; window.UD_BIP = null; try { e.prompt(); await e.userChoice; } catch (er) {} pwaBtn(); }
    else w.querySelector(".pwa-ios").hidden = false;
  };
}

// 머리글 아이콘: 직접 만든 선 아이콘(두께 1.8 · 색은 글자색을 따라요 · 외부 이미지 없음)
const HD_SVG = d => `<svg class="hd-ic" viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${d}</svg>`;
window.HD_IC = {
  find: HD_SVG('<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4.5 4.5"/>'),
  hist: HD_SVG('<path d="M5 4.5h11a2 2 0 012 2v13H7a2 2 0 01-2-2z"/><path d="M8.5 9h6M8.5 12.5h6"/>'),
  user: HD_SVG('<circle cx="12" cy="8.5" r="3.6"/><path d="M5 20c.8-3.6 3.6-5.5 7-5.5s6.2 1.9 7 5.5"/>'),
  trv: HD_SVG('<rect x="5" y="8" width="14" height="12" rx="2.5"/><path d="M9 8V6a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 6v2M5 13h14"/>')
};
// 공통 머리글/바닥글 채우기
function drawCommon() {
  document.querySelectorAll("[data-i18n]").forEach(e => e.textContent = ui(e.dataset.i18n));
  document.querySelectorAll("[data-i18n-ph]").forEach(e => e.placeholder = ui(e.dataset.i18nPh));
  $("siteName").innerHTML = `<img class="logo-full" src="images/logo-full.webp" width="710" height="300" alt="Uncle Day - Today is your special day">`;
  if (window.SPA) $("siteName").setAttribute("href", "#");
  $("footName").textContent = tx(SITE.name);
  $("footInfo").textContent = `${tx(SITE.slogan)} · ${SITE.email} · ${tx(SITE.hours)}`;
  { const fi = $("footInfo"); let pl = document.getElementById("footPriv");
    if (!pl) { pl = document.createElement("a"); pl.id = "footPriv"; pl.className = "foot-priv"; pl.href = "privacy.html"; fi.after(pl); }
    pl.textContent = ui("privacy"); }
  document.querySelectorAll(".find-bk .fb-ic").forEach(e => { e.innerHTML = window.HD_IC.find; });
  pwaBtn();
  // 💛 카카오톡 상담 — 사이트 채팅(상담하기)과 따로, 카톡 채널 1:1 채팅으로 바로
  { const top = document.querySelector(".top-in"), cs = top && top.querySelector(".kakao-link[data-chat]");
    if (cs) { let k = top.querySelector(".kk-btn");
      if (!k) { k = document.createElement("a"); k.className = "btn kk-btn kakao-link"; k.target = "_blank"; k.rel = "noopener"; cs.after(k); }
      k.title = ui("kkTalkFull"); k.setAttribute("aria-label", ui("kkTalkFull"));
      k.setAttribute("aria-label", ui("kkTalk")); k.title = ui("kkTalk"); k.innerHTML = `<img class="kk-ic" src="/images/kakao-talk.png?v=1" alt="" width="22" height="20"><span class="kk-l">${esc(ui("kkTalk"))}</span>`; } }
  // 🧳 여행자 정보 버튼 — 카톡 바로 옆(맨 오른쪽) · TRAVEL_LANGS(data.js) 에 있는 언어에서만 · 허브 /travel/ 로
  { const top = document.querySelector(".top-in"), last = top && (top.querySelector(".kk-btn") || top.querySelector(".kakao-link[data-chat]"));
    let b = top && top.querySelector(".trv-btn");
    if (last && travelOn()) {
      if (!b) { b = document.createElement("a"); b.className = "btn trv-btn"; b.href = "/travel/"; last.after(b);
        b.addEventListener("click", () => { try { if (typeof LIVE !== "undefined" && LIVE.track) LIVE.track("travel"); } catch (e) {} }); }
      b.setAttribute("aria-label", ui("travelBtnAria")); b.title = ui("travelBtn");
      if (location.pathname.startsWith("/travel")) b.setAttribute("aria-current", "page");
      b.innerHTML = `<span class="tb-ic" aria-hidden="true">${window.HD_IC.trv}</span><span class="tb-l">${esc(ui("travelBtn"))}</span>`;
    } else if (b) b.remove(); }
  document.querySelectorAll(".kakao-link").forEach(a => a.href = SITE.kakao);
  // 🔗 관리자로 로그인해 둔 브라우저면 바로가기 바를 불러와요 (관리자가 아니면 서버가 빈 목록을 줘서 안 보여요)
  try { const ref = new URL(SUPA.url).hostname.split(".")[0];
    if (ref && localStorage.getItem(`sb-${ref}-auth-token`) && !window.UDL_BAR && !document.querySelector('script[src^="admin-quick.js"]')) { const sc = document.createElement("script"); sc.src = "admin-quick.js?v=20261128s"; sc.defer = true; document.body.appendChild(sc); } } catch (e) {}
  // 언어 고르기: 13개라 버튼 대신 펼침 목록 (국기 + 그 나라 말 이름)
  const cur = LANGS.find(l => l.id === lang) || LANGS[0];
  $("langs").innerHTML = `<button type="button" class="lang-btn" aria-haspopup="listbox" aria-expanded="false" title="${esc(ui("langPick"))}"><span class="lg-flag">${langFlag(cur)}</span><span class="lg-full">${cur.label}</span><span class="lg-short">${cur.id.toUpperCase()}</span><span class="lg-caret">▾</span></button>
    <div class="lang-menu" role="listbox" hidden>${LANGS.map(l => `<button type="button" role="option" class="${l.id === lang ? "on" : ""}" data-l="${l.id}" lang="${l.id}"><span>${langFlag(l)}</span>${l.label}</button>`).join("")}</div>`;
  { const lb = $("langs").querySelector(".lang-btn"), lm = $("langs").querySelector(".lang-menu");
    const shut = () => { lm.hidden = true; lb.setAttribute("aria-expanded", "false"); };
    lb.onclick = e => { e.stopPropagation(); lm.hidden = !lm.hidden; lb.setAttribute("aria-expanded", String(!lm.hidden)); };
    document.addEventListener("click", e => { if (!$("langs").contains(e.target)) shut(); });
    document.addEventListener("keydown", e => { if (e.key === "Escape") shut(); });
    lm.querySelectorAll("[data-l]").forEach(b => b.onclick = () => {
      try { localStorage.setItem("lang", b.dataset.l); if (/\/booking\.html$/.test(location.pathname)) localStorage.setItem("ud_bk_pick", b.dataset.l); } catch (e) {}
      try { const u = new URL(location.href); if (u.searchParams.has("lang")) { u.searchParams.set("lang", b.dataset.l); location.href = u.toString(); return; } } catch (e) {}
      location.reload();
    }); }
}
const cityName = id => tx((CITIES.find(c => c.id === id) || {}).name || "");
// 🏙️ 도시 상태 (cities.js): active=보임 · coming=칩에 '준비 중' · hidden=칩에서 숨김 · auto 인 coming 은 공개 업체가 1곳 생기면 저절로 active
const cityShopN = id => (typeof SHOPS !== "undefined" ? SHOPS : []).filter(s => s.city === id && s.published !== false && !s._hidden).length;
const cityState = id => { const c = CITIES.find(x => x.id === id); if (!c || c.status === "hidden") return "hidden"; if (c.status === "active") return "active"; if (c.hideEmpty && cityShopN(id) === 0) return "hidden"; return c.auto && cityShopN(id) > 0 ? "active" : "coming"; };
// '그 외 지역'(other) 업체는 카드에 실제 지역 이름(shop.region · ko/en/vi)을 보여줘요 · 없으면 '그 외 지역'
const shopCity = s => (s.city === "other" && s.region && tx(s.region)) || cityName(s.city);
const shownCities = () => CITIES.filter(c => cityState(c.id) !== "hidden");
// 칩 · 드롭다운 순서: 열려 있는(active) 도시 먼저 · 준비 중(coming)은 뒤에 (각각 cities.js 순서)
const cityOrder = () => { const l = shownCities(); return [...l.filter(c => cityState(c.id) === "active"), ...l.filter(c => cityState(c.id) === "coming")]; };

// 편집 권한이 있는 사람에게만 머리글에 '관리자' 버튼을 보여줘요 (손님에게는 안 보여요)
(async () => {
  try {
    if (!window.claude || !claude.use) return;
    const user = await claude.use("user");
    if (!user || !(await user.canEdit())) return;
    const top = document.querySelector(".top-in");
    if (!top || document.querySelector(".admin-btn")) return;
    const a = document.createElement("a");
    a.className = "btn admin-btn"; a.href = "admin.html"; a.textContent = "⚙️ 관리자";
    top.appendChild(a);
  } catch (e) {}
})();

// 카테고리 사진 주소 (없으면 빈 값)
const catImg = id => (typeof CAT_IMGS !== "undefined" && CAT_IMGS[id]) || "";

// 손님이 쓴 글을 화면에 안전하게 넣기
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const stars = n => "★".repeat(n) + "☆".repeat(5 - n);
// ⭐ 별점은 두 가지를 따로 보여 줘요 (합치거나 평균 내지 않아요)
//  · 구글: shop.rating · shop.reviews (관리자가 적어 둔 값 · 구글 후기 글 · 사진은 저장하지 않아요)
//  · 엉클데이 후기: shop.userReviews 에서 그때그때 계산 (저장하지 않아요)
//  예전에는 후기를 게시할 때 shop.rating · reviews 를 엉클 후기 평균으로 덮어써서 구글 숫자가 사라졌어요 → 이제 덮어쓰지 않아요
//  (이미 덮어써진 업체는 값이 엉클 후기 평균과 똑같아서 구글 숫자로 보지 않아요)
const uStat = s => { const a = ((s && s.userReviews) || []).map(r => +r.stars).filter(v => v > 0); return a.length ? { n: a.length, avg: Math.round(a.reduce((t, v) => t + v, 0) / a.length * 10) / 10 } : null; };
const gStat = s => { const r = +(s && s.rating) || 0, n = +(s && s.reviews) || 0; if (!(r > 0)) return null; const u = uStat(s); return u && u.avg === Math.round(r * 10) / 10 && u.n === n ? null : { r, n }; };
// 카드용 별점 줄: 구글 먼저 · 엉클데이 후기는 짧게 (둘 다 없으면 아무것도 안 보여요)
const cardRate = s => {
  const g = gStat(s), u = uStat(s); if (!g && !u) return "";
  const line = (avg, n, src) => `<div class="rate"><span class="rate-stars">${stars(Math.round(avg))}</span><b>${(+avg).toFixed(1)}</b><small>(${(+n).toLocaleString()})</small><i class="rsrc">${src}</i></div>`;
  return g ? line(g.r, g.n, esc(ui("rvSrcG"))) + (u ? `<div class="rate rate-u"><small>${esc(ui("rvSrcUs"))} ★ ${u.avg.toFixed(1)} (${u.n})</small></div>` : "") : line(u.avg, u.n, "") + `<div class="rate rate-u"><small>${esc(ui("rvSrcU"))}</small></div>`;
};
// 업체 페이지 칩: 구글 ★ 4.8 (123) · 엉클데이 후기 ★ 5.0 (1)
const rateChips = s => { const g = gStat(s), u = uStat(s);
  return (g ? `<span class="tag">${esc(ui("rvSrcG"))} ★ ${g.r.toFixed(1)} (${g.n.toLocaleString()})</span>` : "") + (u ? `<span class="tag">${esc(ui("rvSrcU"))} ★ ${u.avg.toFixed(1)} (${u.n})</span>` : ""); };
const reviewDate = d => d ? d.replace(/^(\d{4})-(\d{2}).*/, lang === "ko" ? "$1년 $2월" : "$2/$1") : "";

/* 사진이 없는 업체: 카테고리 대표 이미지 + 업체 이름 카드 (여러 장이면 업체마다 돌아가며) */
const PH_IMGS = { skin: ["images/ph-skin-1.jpg", "images/ph-skin-2.jpg", "images/ph-skin-3.jpg", "images/ph-skin-4.jpg"] };
function phCard(shop, big) {
  const cat = catGroup(shop.cat);
  const set = PH_IMGS[shop.cat];
  let bg = catImg(shop.cat);
  if (set && set.length) { const i = SHOPS.filter(x => x.cat === shop.cat && !x.img).findIndex(x => x.id === shop.id); bg = set[Math.max(0, i) % set.length]; }
  const lab = cat ? `${cat.icon} ${esc(tx(cat.name))}` : "";
  // 업체 화면(big)에는 이름 · 분야가 바로 아래에 있어서 '사진 준비 중' 안내만 보여요
  return `<div class="${big ? "hero " : ""}ph ph-card${bg ? " has-bg" : ""}"${bg ? ` style="background-image:url('${bg}')"` : ""}>
    ${big ? `<small class="ph-note">${esc(ui("phNote"))}</small>` : `<span class="ph-tags"><span class="ph-cat">${lab}</span><span class="ph-soon">${esc(ui("phSoon"))}</span></span>`}</div>`;
}

/* ⭐ 구글에도 후기 남기기 — 엉클데이 후기를 쓴 손님에게 (별점과 상관없이 모두에게 똑같이)
 *  누르면 방금 쓴 글이 복사되고 그 가게의 구글 후기 창이 열려요. 손님이 별을 누르고 붙여 넣어요.
 *  구글은 다른 사이트가 대신 올리는 걸 허락하지 않고, 구글 후기에 보상을 거는 것도 금지해요 → 보상 없음. */
const GRV_T = {
  ko: ["⭐ 구글에도 남겨 주실래요?", "가게에 큰 힘이 돼요. 버튼을 누르면 방금 쓴 글이 복사되고 구글 후기 창이 열려요 — 별을 누르고 붙여 넣기만 하세요.", "⭐ 구글에도 남기기", "📋 글을 복사했어요. 구글 창에 붙여 넣어 주세요"],
  en: ["⭐ Share it on Google too?", "It really helps the shop. Tap the button: your review is copied and the shop's Google review page opens — pick the stars and paste.", "⭐ Post on Google too", "📋 Copied. Paste it on Google"],
  vi: ["⭐ Đánh giá trên Google nữa nhé?", "Điều này giúp cửa hàng rất nhiều. Bấm nút: nội dung vừa viết được sao chép và trang đánh giá Google của cửa hàng sẽ mở — chọn sao và dán vào.", "⭐ Đánh giá trên Google", "📋 Đã sao chép. Hãy dán vào Google"],
};
function grvHtml(lg) { const T = GRV_T[lg] || GRV_T.ko; return `<div class="grv"><b>${T[0]}</b><p>${T[1]}</p><button type="button" class="btn grv-btn">${T[2]}</button></div>`; }
function grvBind(root, { gplace, text, shopId, lg }) {
  const b = root && root.querySelector(".grv-btn"); if (!b || !gplace) return;
  b.onclick = () => {
    try { navigator.clipboard.writeText(text || ""); } catch (e) {}
    try { if (typeof SUPA !== "undefined" && SUPA.url && shopId) fetch(`${SUPA.url}/rest/v1/rpc/seo_hit`, { method: "POST", keepalive: true, headers: { apikey: SUPA.key, ...(String(SUPA.key).startsWith("eyJ") ? { Authorization: "Bearer " + SUPA.key } : {}), "Content-Type": "application/json" }, body: JSON.stringify({ path: `/s/${shopId}/`, src: "review", kind: "grv" }) }).catch(() => {}); } catch (e) {}
    window.open("https://search.google.com/local/writereview?placeid=" + encodeURIComponent(gplace), "_blank", "noopener");
    const T = GRV_T[lg] || GRV_T.ko; b.textContent = T[3];
  };
}
// 예약확인증처럼 가게 정보에 구글 연결이 없을 때: 가게 id로 구글 연결만 가져와요 (공개 정보)
async function grvPlace(shopId) {
  try { if (typeof SUPA === "undefined" || !SUPA.url || !shopId) return null;
    const r = await fetch(`${SUPA.url}/rest/v1/shops?id=eq.${encodeURIComponent(shopId)}&select=gp:data->>gplace`, { headers: { apikey: SUPA.key, ...(String(SUPA.key).startsWith("eyJ") ? { Authorization: "Bearer " + SUPA.key } : {}) } });
    const j = r.ok ? await r.json() : []; return (j[0] && j[0].gp) || null; } catch (e) { return null; }
}

// 🖼️ 사진 비율 맞추기 — 칸(16:9 · 카드)에 꽉 채우는 게 기본이에요 (사진은 조금 잘려도 꽉 찬 게 보기 좋아요).
//    단, 많이 잘리는 '로고 · 그래픽'(색이 적고 바탕이 한 색)만 자르지 않고 전체를 보여 주고, 남는 여백은 로고 바탕색으로 채워요.
//    업체 편집 '칸에 맞추기'에서 항상 전체(contain) · 항상 꽉(cover)을 고르면 그대로 따라요.
const UD_FIT = {};
function udFitLook(src) {
  if (UD_FIT[src]) return UD_FIT[src];
  return UD_FIT[src] = new Promise(ok => { const i = new Image(); i.crossOrigin = "anonymous";
    i.onload = () => { try { const c = document.createElement("canvas"), N = 48; c.width = N; c.height = N; const x = c.getContext("2d"); x.drawImage(i, 0, 0, N, N);
      const d = x.getImageData(0, 0, N, N).data, q = new Set(); let r = 0, g = 0, b = 0, n = 0;
      for (let k = 0; k < d.length; k += 4) q.add((d[k] >> 4) * 256 + (d[k + 1] >> 4) * 16 + (d[k + 2] >> 4));
      for (let y = 0; y < N; y++) for (let k = 0; k < N; k++) { if (y > 1 && y < N - 2 && k > 1 && k < N - 2) continue; const p = (y * N + k) * 4; r += d[p]; g += d[p + 1]; b += d[p + 2]; n++; }
      r /= n; g /= n; b /= n; let same = 0; for (let k = 0; k < d.length; k += 4) if (Math.abs(d[k] - r) + Math.abs(d[k + 1] - g) + Math.abs(d[k + 2] - b) < 60) same++;
      const bg = same / (N * N); ok({ logo: (q.size < 140 && bg > 0.35) || q.size < 70, edge: `rgb(${Math.round(r)},${Math.round(g)},${Math.round(b)})` }); } catch (e) { ok(null); } };
    i.onerror = () => ok(null); i.src = src; });
}
function udContain(im, color) { im.dataset.fit = "done"; im.style.objectFit = "contain"; im.style.objectPosition = "50% 50%"; im.style.background = color || "#f3efe6"; }
function udFitImg(im) {
  if (!im || !im.naturalWidth || im.dataset.fit === "done" || im.dataset.fit === "cover" || im.dataset.fit === "look") return;
  const src = im.currentSrc || im.src;
  if (im.dataset.fit === "contain") { udContain(im); udFitLook(src).then(a => { if (a) im.style.background = a.edge; }); return; }
  const W = im.clientWidth, H = im.clientHeight; if (!W || !H) return;
  const nr = im.naturalWidth / im.naturalHeight, tr = W / H, loss = 1 - Math.min(nr / tr, tr / nr);
  if (loss < 0.22) return;   // 조금 잘리는 건 꽉 채워요
  im.dataset.fit = "look";
  udFitLook(src).then(a => { if (a && a.logo) udContain(im, a.edge); else im.dataset.fit = ""; });
}
document.addEventListener("load", e => { const t = e.target; if (t && t.tagName === "IMG" && t.matches(".hero, .shop img, .shop-media img, .v-img, .mq-lv img, .fp img")) udFitImg(t); }, true);
window.addEventListener("resize", () => document.querySelectorAll(".hero, .shop-media img, .v-img").forEach(im => { if (!im.dataset.fit) udFitImg(im); }));

// 🚪 손님이 어디서 왔고 어떤 화면을 보다가 문의했는지 (관리자 채팅에 보여 줘요 · 이 브라우저 탭 안에서만 기억)
//    처음 들어온 화면 + 들어온 곳(구글 · 네이버 · 카톡 · 직접 등) + 최근 본 화면 3개
const UD_TRAIL = (() => {
  const here = () => (location.pathname.replace(/index\.html$/, "") + (location.hash && !/^#(access_token|error)/.test(location.hash) ? location.hash : "")).slice(0, 90);
  const srcOf = () => { try {
    const v = new URLSearchParams(location.search).get("via"); if (v && /^[a-z0-9_-]{2,20}$/i.test(v)) return v;
    const r = document.referrer; if (!r) return "direct"; const h = new URL(r).hostname; if (h === location.hostname) return "internal";
    const m = [["google", "google"], ["naver", "naver"], ["bing", "bing"], ["daum", "daum"], ["chatgpt", "chatgpt"], ["openai", "chatgpt"], ["perplexity", "perplexity"], ["claude", "claude"], ["gemini", "gemini"], ["kakao", "kakao"], ["facebook", "facebook"], ["instagram", "instagram"], ["youtube", "youtube"], ["zalo", "zalo"], ["tiktok", "tiktok"]];
    for (const [k, n] of m) if (h.includes(k)) return n; return h.replace(/^www\./, "").slice(0, 30);
  } catch (e) { return "other"; } };
  let t = {}; try { t = JSON.parse(sessionStorage.getItem("ud-trail") || "{}"); } catch (e) {}
  if (!t.land) { t.land = here(); t.src = srcOf(); t.at = Date.now(); }
  const push = () => { const p = here(); t.pages = (t.pages || []).filter(x => x !== p).concat(p).slice(-3); try { sessionStorage.setItem("ud-trail", JSON.stringify(t)); } catch (e) {} };
  push(); window.addEventListener("hashchange", push);
  // chat_send 의 page 칸에 넣는 글자: 지금 화면 | 처음 들어온 화면 | 들어온 곳 | 최근 본 화면들
  // 🌍 마지막 칸: 기기 시간대 ~ 브라우저 언어 (나라별 문의 수 세기용 · 개인 정보 아님)
  const geo = () => { let z = "", l = ""; try { z = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) {} try { l = (navigator.languages && navigator.languages[0]) || navigator.language || ""; } catch (e) {} let d = "d"; try { d = /iPad|Tablet/i.test(navigator.userAgent) || (matchMedia("(pointer:coarse)").matches && Math.min(screen.width, screen.height) >= 600) ? "t" : matchMedia("(pointer:coarse)").matches ? "m" : "d"; } catch (e) {} return (z.slice(0, 40) + "~" + l.slice(0, 12) + "~" + d).replace(/\|/g, ""); };
  return { pack: () => { push(); const g = geo(); return [here(), t.land, t.src, (t.pages || []).join(",")].join("|").slice(0, 299 - g.length) + "|" + g; } };
})();

// 📏 머리글 한 줄 유지: 러시아어처럼 글자가 긴 언어에서 버튼이 아랫줄로 밀리면 단계별로 줄여요
//    hd-1 간격 · 글자 · 로고 작게 (여행자 정보 글자는 그대로) → hd-2 시술 기록 · 여행자 정보만 아이콘 → hd-3 예약 조회 · 내 예약도 아이콘 → hd-4 카톡 · 언어도 짧게 → hd-5 아주 좁은 폰(약 340px 이하): 로고 · 버튼을 조금 더 작게
(function () {
  let t, wait = 0;
  const wrapped = () => {
    const mids = [...t.children].filter(e => e.offsetWidth && e.offsetHeight && e.id !== "search").map(e => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    return mids.length > 1 && Math.max(...mids) - Math.min(...mids) > 16;
  };
  const fit = () => {
    wait = 0;
    if (t.parentElement.classList.contains("slim")) return;   // 얇은 머리글일 때는 그대로 둬요
    t.classList.remove("hd-1", "hd-2", "hd-3", "hd-4", "hd-5");
    for (const c of ["hd-1", "hd-2", "hd-3", "hd-4", "hd-5"]) { if (!wrapped()) break; t.classList.add(c); }
    t.querySelectorAll(".find-bk, .hist-btn, .acct-btn").forEach(b => { const l = b.querySelector(".fb-t, .hist-l, .acct-l"); if (l && l.textContent) { b.title = l.textContent; b.setAttribute("aria-label", l.textContent); } });
  };
  const later = () => { if (!wait) wait = requestAnimationFrame(fit); };
  const start = () => {
    t = document.querySelector("header.top .top-in"); if (!t) return;
    new MutationObserver(later).observe(t, { childList: true, subtree: true, characterData: true });
    t.addEventListener("load", later, true); addEventListener("resize", later); addEventListener("ud-fit", later);
    if (document.fonts) { document.fonts.ready.then(later); document.fonts.addEventListener("loadingdone", later); }   // 글꼴이 늦게 오면 머리글 폭을 다시 맞춰요
    later();
  };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", start); else start();
})();

/* 🗺️ 지도 보기 링크 — 예약확인증 · 업체 상세가 같은 기준으로 만들어요 (구글 공식 형식)
   순서: 장소 ID(gplace) → 위치(geo) → 저장된 링크. 예전에 저장된 `maps/place/?q=place_id:…` 모양은
   모바일 구글 지도에서 '검색결과 없음'이 떠서 그대로 쓰지 않고 장소 ID 만 뽑아 공식 형식으로 바꿔요.
   GPLACE_SKIP = 저장된 장소 ID 가 다른 도시 · 다른 가게를 가리켜서 위치(geo)로만 여는 업체 (12/28 점검 · 데이터를 고치면 지우기 · tools/share-build.py 의 GPLACE_SKIP 과 같게) */
const GPLACE_SKIP = new Set(["eva-beauty-spa-phu-quoc", "glow-day-spa-2-phu-quoc", "healing-massage-bac-ninh", "heart-spa-bac-ninh", "hoang-gia-spa-dalat", "hong-kong-massage-nhatrang", "k-beauty-zen-spa-ha-long", "la-belle-vie-spa-da-nang", "m-healing-phu-quoc", "mai-beauty-center-cho", "maily-head-massage-ha-long", "moc-van-spa-yen-phong", "my-nguyen-beauty", "nail-mi-spa-nguyen-hue-sapa", "nam-cuong-foot-massage-ha-long", "nana-spa-2-phu-quoc", "nu-hoang-beauty-center-phu-quoc", "qlady-spa-beauty-nhatrang", "queenpearl-luxury-spa-phu-my-hung-ho-chi", "smile-spa-phu-quoc", "soryy-head-spa-dalat", "spa-like-phu-quoc", "sun-spa-phu-quoc", "thp-spa-dalat", "thuy-ella-spa-hoi-an", "tropic-spa-nhatrang", "tu-ngan-spa-beauty-nail-phu-quoc", "vedana-wellness-spa-hue"]);
function mapHref(shop) {
  if (!shop) return "";
  const nm = (shop.name && (shop.name.vi || shop.name.en || shop.name.ko)) || "";
  const G = "https://www.google.com/maps/search/?api=1";
  const geo = Array.isArray(shop.geo) && shop.geo.length === 2 && isFinite(shop.geo[0]) && isFinite(shop.geo[1]) ? shop.geo : null;
  const byGeo = () => geo ? `${G}&query=${geo[0]},${geo[1]}` : "";
  const byPid = pid => `${G}&query=${encodeURIComponent(nm || (geo ? geo[0] + "," + geo[1] : "map"))}&query_place_id=${encodeURIComponent(pid)}`;
  const skip = shop.id && GPLACE_SKIP.has(shop.id);
  if (shop.gplace && !skip) return byPid(shop.gplace);
  if (geo) return byGeo();
  const m = String(shop.map || "");
  const old = m.match(/[?&]q=place_id:([^&]+)/);
  if (old && !skip) return byPid(decodeURIComponent(old[1]));
  return /^https:\/\//i.test(m) ? m : "";
}

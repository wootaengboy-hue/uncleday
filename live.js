/* 데이터베이스에서 최신 업체 정보를 받아와요.
   먼저 이 기기에 저장해 둔 최근 정보로 바로 그리고, 새 정보가 오면 화면을 다시 그려요. */
/* 🛡️ 업체 한 곳의 정보에 빈 칸이 있어도(예: 링크로 새로 만든 업체에 '휴무요일' · '응대 언어' 칸이 없음)
   업체 페이지 · 목록이 통째로 안 나오지 않게, 빠진 칸을 빈 값으로 채워요 (화면에서만 · 저장된 정보는 그대로) */
function fixShop(s) {
  if (!s || typeof s !== "object" || !s.id) return null;
  const L = v => v && typeof v === "object" && !Array.isArray(v) ? v : { ko: typeof v === "string" ? v : "", en: typeof v === "string" ? v : "", vi: typeof v === "string" ? v : "" };
  ["name", "desc", "address", "recommend"].forEach(k => { s[k] = L(s[k]); });
  ["tags", "menu", "closed", "staffLangs"].forEach(k => { if (!Array.isArray(s[k])) s[k] = []; });
  s.menu = s.menu.filter(m => m && typeof m === "object").map(m => (m.name = L(m.name), m));
  s.tags = s.tags.filter(t => t != null);
  ["open", "close", "map", "cat", "city"].forEach(k => { if (typeof s[k] !== "string") s[k] = s[k] == null ? "" : String(s[k]); });
  if (typeof s.rating !== "number") s.rating = +s.rating || 0;
  if (typeof s.reviews !== "number") s.reviews = +s.reviews || 0;
  return s;
}
function fixShops(list) { return (list || []).map(s => { try { return fixShop(s); } catch (e) { return null; } }).filter(Boolean); }
if (typeof SHOPS !== "undefined") { const ok = fixShops(SHOPS); SHOPS.length = 0; SHOPS.push(...ok); }

const LIVE = (() => {
  const on = typeof SUPA !== "undefined" && SUPA.url && SUPA.key;
  const KEY = "uncleday-live-v1";
  const headers = on ? { apikey: SUPA.key, ...(SUPA.key.startsWith("eyJ") ? { Authorization: "Bearer " + SUPA.key } : {}) } : {};
  function apply(d) {
    if (!d || !Array.isArray(d.shops) || !d.shops.length) return false;
    SHOPS.length = 0; SHOPS.push(...fixShops(d.shops));
    SHOPS.push(...PREVIEW.shops.filter(h => !SHOPS.some(s => s.id === h.id)));   // 🔒 관리자(full) 미리보기: 숨김 업체 (저장해 두지 않고 메모리에만)
    if (typeof window.I18N_APPLY === "function") window.I18N_APPLY();   // 🌐 일본어 · 중국어 등 번역 다시 입히기
    window.SEARCH_SYN = Array.isArray(d.syn) ? d.syn : [];   // 🔎 검색 동의어 (universe44)
    if (d.cat && typeof CAT_IMGS !== "undefined") { Object.keys(CAT_IMGS).forEach(k => delete CAT_IMGS[k]); Object.assign(CAT_IMGS, d.cat); }
    return true;
  }
  // 🔒 관리자(full) 로그인 상태에서만 숨김(비공개) 업체를 손님 화면에 미리 보여요 (반영이 어떻게 보이는지 확인용)
  //    · 읽는 길: 로그인 표(UD_TOKEN)로 shops 를 읽어요 → DB 의 staff_read 권한 (손님 읽기 권한은 그대로) · 그중 my_role = 'full' 일 때만 써요 (현장 영업 계정 제외)
  //    · 이 브라우저에 저장하지 않아요 (메모리에만 · 로그아웃하면 바로 지워요) · 조회수 · 예약은 세지 않아요
  const PREVIEW = { shops: [], ids: new Set(), busy: null };
  async function hiddenSync() {
    const tok = window.UD_TOKEN;
    if (!on || !tok) { PREVIEW.shops = []; PREVIEW.ids = new Set(); if (SHOPS.some(s => s._hidden)) { for (let i = SHOPS.length - 1; i >= 0; i--) if (SHOPS[i]._hidden) SHOPS.splice(i, 1); if (typeof window.onLiveUpdate === "function") window.onLiveUpdate(); } return; }
    if (PREVIEW.busy === tok) return; PREVIEW.busy = tok;
    try {
      const h = { apikey: SUPA.key, Authorization: "Bearer " + tok, "Content-Type": "application/json" };
      const role = await (await fetch(`${SUPA.url}/rest/v1/rpc/my_role`, { method: "POST", headers: h, body: "{}" })).json().catch(() => null);
      if (role !== "full" || window.UD_TOKEN !== tok) return;
      const r = await fetch(`${SUPA.url}/rest/v1/shops?select=data&published=eq.false&order=sort.asc,id.asc`, { headers: h });
      const rows = r.ok ? await r.json() : []; if (window.UD_TOKEN !== tok) return;
      PREVIEW.shops = fixShops(rows.map(x => x.data)).map(s => (s._hidden = true, s));
      PREVIEW.ids = new Set(PREVIEW.shops.map(s => s.id));
      SHOPS.push(...PREVIEW.shops.filter(h2 => !SHOPS.some(s => s.id === h2.id)));
      if (typeof window.I18N_APPLY === "function") window.I18N_APPLY();
      if (PREVIEW.shops.length && typeof window.onLiveUpdate === "function") window.onLiveUpdate();
    } catch (e) {} finally { PREVIEW.busy = null; }
  }
  const isHidden = id => PREVIEW.ids.has(id);
  let cached = null;
  if (on) { try { cached = localStorage.getItem(KEY); apply(JSON.parse(cached || "null")); } catch (e) {} }

  async function rpc(name, args) {
    if (name === "create_booking" && args && args.p && isHidden(args.p.shop_id)) { const e = new Error("preview"); e.preview = true; throw e; }   // 🔒 미리보기에서는 예약 데이터를 만들지 않아요
    // 로그인한 손님이면 그 사람 열쇠로 (내 예약·채팅 이어가기)
    const h = { ...headers, "Content-Type": "application/json", ...(window.UD_TOKEN ? { Authorization: "Bearer " + window.UD_TOKEN } : {}) };
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/${name}`, { method: "POST", headers: h, body: JSON.stringify(args) });
    const t = await r.text(); let j = null; try { j = JSON.parse(t); } catch (e) {}
    if (!r.ok) { const e = new Error((j && j.message) || "error " + r.status); e.status = r.status; e.server = !!(j && j.message); throw e; }
    return j;
  }
  // 🏪 업체 읽기: 서버가 한 번에 1,000줄까지만 주므로(Max rows) 1,000줄씩 이어서 받아요 (예전엔 1,000곳을 넘으면 뒤쪽 업체가 손님 화면에서 빠졌어요)
  // 첫 쪽의 Content-Range 로 전체 수를 알면 나머지는 한꺼번에 · 못 읽으면 끝날 때까지 차례로 · 쪽 나눔이 막히면 예전 방식(한 번)으로
  async function fetchShopRows() {
    const PAGE = 1000, url = `${SUPA.url}/rest/v1/shops?select=data&order=sort.asc,id.asc`;
    const page = from => fetch(url, { headers: { ...headers, Range: `${from}-${from + PAGE - 1}`, "Range-Unit": "items", Prefer: "count=exact" } });
    try {
      const r0 = await page(0); if (!r0.ok) throw new Error("page " + r0.status);
      let rows = await r0.json(); if (!Array.isArray(rows)) throw new Error("page");
      const total = +((r0.headers.get("content-range") || "").split("/")[1]);
      if (rows.length >= PAGE) {
        if (total > PAGE) {
          const more = await Promise.all(Array.from({ length: Math.ceil((total - PAGE) / PAGE) }, (_, i) => page(PAGE * (i + 1)).then(r => r.ok ? r.json() : Promise.reject(r.status))));
          more.forEach(m => { rows = rows.concat(m); });
        } else {
          for (let from = PAGE; ; from += PAGE) { const r = await page(from); if (!r.ok) throw new Error("page " + r.status); const m = await r.json(); rows = rows.concat(m); if (m.length < PAGE) break; }
        }
      }
      return rows;
    } catch (e) {
      return fetch(url, { headers }).then(r => r.ok ? r.json() : Promise.reject(r.status));   // 쪽 나눔이 안 되면 예전처럼 (최대 1,000곳)
    }
  }
  const ready = !on ? Promise.resolve(false) : (async () => {
    try {
      const [sh, st, syn] = await Promise.all([
        fetchShopRows(),
        fetch(`${SUPA.url}/rest/v1/settings?select=key,value&key=eq.cat_imgs`, { headers }).then(r => r.ok ? r.json() : []).catch(() => []),
        fetch(`${SUPA.url}/rest/v1/search_synonyms?select=kind,target,words,shown`, { headers }).then(r => r.ok ? r.json()
          : fetch(`${SUPA.url}/rest/v1/search_synonyms?select=kind,target,words`, { headers }).then(r => r.ok ? r.json() : [])).catch(() => [])
      ]);
      const d = { shops: sh.map(x => x.data), cat: (st[0] || {}).value || null, syn: syn.filter(x => (x.words || []).length).map(x => ({ ...x, shown: (x.shown || []).filter(w => (x.words || []).includes(w)) })) };
      const text = JSON.stringify(d);
      if (!d.shops.length || text === cached) return false;
      try { localStorage.setItem(KEY, text); } catch (e) {}
      apply(d);
      if (typeof window.onLiveUpdate === "function") window.onLiveUpdate();
      return true;
    } catch (e) { return false; }
  })();
  // 방문 통계: 숫자만 세요 (개인정보·쿠키 없음). 로봇·자동화 브라우저는 세지 않아요.
  const bot = navigator.webdriver || /bot|crawl|spider|slurp|preview|headless|lighthouse/i.test(navigator.userAgent);
  function track(k, s) {
    if (!on || bot || (s && isHidden(s))) return;
    try {
      fetch(`${SUPA.url}/rest/v1/rpc/track`, { method: "POST", keepalive: true, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ k, s: s || null }) }).catch(() => {});
    } catch (e) {}
  }
  // 어디서 왔는지 (카톡·네이버·구글…), 기기, 언어, 지금 있는 나라(시간대) — 하루 1번, 이름·IP 없이 분류만
  function srcOf() {
    const q = new URLSearchParams(location.search), ua = navigator.userAgent;
    const utm = q.get("utm_source"); if (utm) return "utm:" + utm.toLowerCase().slice(0, 30);
    let ref = q.get("ref") || ""; const viaShare = q.get("via") === "share";
    if (!ref) { try { const h = new URL(document.referrer).hostname; if (!/uncleday\.com$/.test(h)) ref = h; } catch (e) {} }
    const rules = [[/kakao|daum\.net/i, "kakao"], [/naver/i, "naver"], [/google\./i, "google"], [/instagram/i, "instagram"], [/facebook|fb\.com|^m\.me$/i, "facebook"],
      [/youtube|youtu\.be/i, "youtube"], [/tiktok/i, "tiktok"], [/threads/i, "threads"], [/^t\.co$|twitter|x\.com/i, "x"], [/bing\./i, "bing"], [/line\.me/i, "line"], [/zalo/i, "zalo"], [/chatgpt|openai|perplexity|claude\.ai/i, "ai"]];
    for (const [re, k] of rules) if (re.test(ref)) return k;
    const app = [[/KAKAOTALK/i, "kakao"], [/NAVER\(inapp|NAVER/i, "naver"], [/Instagram/i, "instagram"], [/FBAN|FBAV/i, "facebook"], [/ Line\//i, "line"], [/Zalo/i, "zalo"]];
    for (const [re, k] of app) if (re.test(ua)) return k;
    if (ref) return "etc";
    return viaShare ? "share" : "direct";
  }
  function trackSrc() {
    if (!on || bot) return;
    const ua = navigator.userAgent;
    const dev = /iPad|Tablet/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua)) ? "tablet" : /Mobi|iPhone|Android/i.test(ua) ? "mobile" : "pc";
    const lang = ((navigator.language || "").slice(0, 2) || "unknown").toLowerCase();
    let tz = "unknown", zone = null; try { const z = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; zone = z || null; tz = z === "Asia/Seoul" ? "kr" : /Ho_Chi_Minh|Saigon|Bangkok/.test(z) ? "vn" : z ? "etc" : "unknown"; } catch (e) {}
    // 시간대 이름(예: Asia/Tokyo)은 나라를 세는 데만 써요. IP · 개인 정보는 보내지 않아요.
    try { fetch(`${SUPA.url}/rest/v1/rpc/track_src`, { method: "POST", keepalive: true, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ src: SRC, dev, lang, tz, zone }) }).catch(() => {}); } catch (e) {}
  }
  const SRC = srcOf();
  // 주소창에 붙은 공유 꼬리표(?via=share&ref=…)는 지워요
  try { window.UD_VIA = (location.search.match(/[?&]via=([a-z]+)/) || [])[1] || ""; } catch (e) {}   // 지우기 전에 기억 (가게 QR → 메뉴로 내려가기 등)
  try { if (/[?&](via|ref)=/.test(location.search)) history.replaceState(null, "", location.pathname + location.hash); } catch (e) {}
  function once(store, key) { try { if (store.getItem(key)) return false; store.setItem(key, "1"); } catch (e) {} return true; }
  const today = new Date().toISOString().slice(0, 10);
  if (once(localStorage, "ud-visit-" + today)) { track("visit"); trackSrc(); }
  // 네이버 · 다음 · 빙 검색 결과에서 들어왔으면 무슨 말로 검색했는지만 세요 (검색어 · 페이지 · 날짜 · 횟수만, 개인 정보 없음)
  try {
    const r = new URL(document.referrer), h = r.hostname, se = /search\.naver\.com$/.test(h) ? "naver" : /search\.daum\.net$/.test(h) ? "daum" : /bing\.com$/.test(h) ? "bing" : "";
    const kw = se && r.searchParams.get(se === "naver" ? "query" : "q");
    if (on && !bot && kw) fetch(`${SUPA.url}/rest/v1/rpc/seo_kw_hit`, { method: "POST", keepalive: true, headers: { ...headers, "Content-Type": "application/json" }, body: JSON.stringify({ q: kw, src: se, path: location.pathname }) }).catch(() => {});
  } catch (e) {}
  track("hit");
  const curShop = () => { if (window.SHOP_ID) return window.SHOP_ID; const m = location.hash.match(/^#\/shop\/(.+)$/); if (m) return decodeURIComponent(m[1]); if (/shop\.html$/.test(location.pathname)) return decodeURIComponent(location.hash.slice(1)); return null; };
  const view = id => { if (id && once(sessionStorage, "ud-view-" + id)) track("view", id); };
  document.addEventListener("click", e => {
    const a = e.target.closest("a"); if (!a) return;
    if (a.classList.contains("kakao-link")) track("consult", curShop());
    else if (a.classList.contains("map-link")) track("map", curShop());
  }, true);
  setTimeout(() => { if (window.UD_TOKEN) hiddenSync(); }, 0);
  return { on, rpc, ready, track, view, bot, hiddenSync, isHidden };
})();

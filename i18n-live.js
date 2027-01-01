/* 🌐 다국어: 직접 번역하지 않은 언어(일본어 · 중국어 · 러시아어 · 프랑스어 …)의 번역을 받아와서 화면에 입혀요.
   - 번역은 관리자 → 포털 → 🌐 다국어 번역에서 AI(Claude)로 만들어 Supabase 'i18n_tr' 표에 저장해 둔 것 (SQL universe33)
   - key 'ui'    : 화면 문구 (i18n.js 의 UI 키 → 번역)
     key 'site'  : 지역 · 카테고리 · 배너 · 이용 방법 · 자주 묻는 질문 (data.js 의 { ko, en, vi } 글자들)
     key 'shop:<업체 id>' : 업체 이름 · 소개 · 메뉴 등
   - 번역이 없으면 영어로 보여요. 이 기기에 저장해 두고(빠르게), 새 번역이 오면 다시 그려요. */
const I18N = (() => {
  const core = typeof CORE_LANGS !== "undefined" ? CORE_LANGS : ["ko", "en", "vi"];
  const on = typeof SUPA !== "undefined" && SUPA.url && SUPA.key && typeof lang !== "undefined" && !core.includes(lang);
  const KEY = "ud-i18n-" + (typeof lang !== "undefined" ? lang : "");
  let rows = null;   // { key: { path: text } }

  // 경로("menu.2.name")로 { ko, en, vi } 글자 묶음을 찾아 이 언어 번역을 넣어요
  const put = (root, path, text) => {
    const ps = path.split("."); let o = root;
    for (const p of ps) { if (o == null) return; o = o[/^\d+$/.test(p) ? +p : p]; }
    if (o && typeof o === "object" && !Array.isArray(o) && !o._keep && typeof text === "string" && text) o[lang] = text;
  };
  const SITE_ROOTS = () => ({ SITE: typeof SITE !== "undefined" ? SITE : null, CITIES: typeof CITIES !== "undefined" ? CITIES : null,
    CATEGORY_DETAIL: typeof CATEGORY_DETAIL !== "undefined" ? CATEGORY_DETAIL : null, CATEGORIES: typeof CATEGORIES !== "undefined" ? CATEGORIES : null,
    BANNERS: typeof BANNERS !== "undefined" ? BANNERS : null, PLACES: typeof PLACES !== "undefined" ? PLACES : null,
    STEPS: typeof STEPS !== "undefined" ? STEPS : null, FAQ: typeof FAQ !== "undefined" ? FAQ : null,
    SURVEY_Q: typeof SURVEY_Q !== "undefined" ? SURVEY_Q : null });   // 📋 방문 전 질문 (survey.js)

  function apply() {
    if (!rows) return;
    // 화면 문구
    if (rows.ui && typeof UI !== "undefined") { UI[lang] = UI[lang] || {}; for (const [k, v] of Object.entries(rows.ui)) {
      if (/^days\.\d$/.test(k)) { (UI[lang].days = UI[lang].days || [...UI.en.days])[+k.slice(5)] = v; } else if (!(typeof UI_FIXED !== "undefined" && UI_FIXED[lang] && k in UI_FIXED[lang])) UI[lang][k] = v; } }
    // 지역 · 카테고리 등
    if (rows.site) { const R = SITE_ROOTS(); for (const [p, v] of Object.entries(rows.site)) { const i = p.indexOf("."); const r = R[p.slice(0, i)]; if (r) put(r, p.slice(i + 1), v); } }
    // 업체
    if (typeof SHOPS !== "undefined") SHOPS.forEach(s => { const t = rows["shop:" + s.id]; if (t) for (const [p, v] of Object.entries(t)) put(s, p, v); });
  }
  /* ===== 필요한 줄만 받아요 (표 전체는 약 22,400줄이라 통째로 받지 않아요) =====
     · 화면 문구 'ui' · 사이트 글 'site' 두 줄: 페이지를 열 때마다 (작고, 처음 그릴 때 꼭 필요)
     · 업체 'shop:<id>': 지금 화면에 있는 업체만 — 업체 상세는 그 업체 하나, 목록은 카드로 보이는 업체 (40곳씩 나눠서)
     · 받은 업체 줄은 이 브라우저에 저장해 두고 6시간 동안 다시 안 받아요 (번역이 없는 업체도 '없음'으로 기억) · 저장은 200곳까지 (오래된 것부터 지워요)
     · 번역이 없는 업체는 원문 그대로 보여요 */
  const CK = "ud-i18n3-" + (typeof lang !== "undefined" ? lang : ""), TTL = 6 * 3600e3, CAP = 200, CHUNK = 40;
  const SHOP_RE = /(?:\/s\/([A-Za-z0-9_-]{1,80})\/?(?:[?#].*)?$)|(?:#\/shop\/([^/?&#]+))|(?:shop\.html#([^/?&#]+))/;
  let shopC = {};            // { id: { tr: {...}|null, t: 받은 시각 } }
  const inflight = new Set(), failAt = {}; let timer = null;
  const hdr = () => ({ apikey: SUPA.key, ...(SUPA.key.startsWith("eyJ") ? { Authorization: "Bearer " + SUPA.key } : {}) });
  const getRows = q => fetch(`${SUPA.url}/rest/v1/i18n_tr?select=key,tr&lang=eq.${encodeURIComponent(lang)}&${q}`, { headers: hdr() }).then(r => r.ok ? r.json() : null);
  function save() {
    const ids = Object.keys(shopC);
    if (ids.length > CAP) ids.sort((x, y) => shopC[y].t - shopC[x].t).slice(CAP).forEach(id => { delete shopC[id]; delete (rows || {})["shop:" + id]; });
    const put1 = () => localStorage.setItem(CK, JSON.stringify({ ui: rows && rows.ui, site: rows && rows.site, shops: shopC }));
    try { put1(); } catch (e) {   // 저장 공간이 모자라면 오래된 절반을 지우고 한 번 더
      try { Object.keys(shopC).sort((x, y) => shopC[x].t - shopC[y].t).slice(0, Math.ceil(Object.keys(shopC).length / 2)).forEach(id => delete shopC[id]); put1(); } catch (e2) {}
    }
  }
  // 지금 화면에 있는 업체 id: 업체 상세 주소 + 카드 · 지도 카드의 링크 (더 보기로 접힌 카드는 펼칠 때 다시 확인)
  function wanted() {
    const known = new Set((typeof SHOPS !== "undefined" ? SHOPS : []).map(s => s.id)), ids = new Set();
    const add = id => { try { id = decodeURIComponent(id); } catch (e) {} if (id && known.has(id)) ids.add(id); };
    if (window.SHOP_ID) add(window.SHOP_ID);
    const h = location.hash, m = h.match(/^#\/shop\/([^/?&#]+)/) || (/shop\.html$/.test(location.pathname) && h.match(/^#([^/?&#]+)/));
    if (m) add(m[1]);
    document.querySelectorAll("a[href]").forEach(a => { if (a.closest(".more-hide")) return; const x = SHOP_RE.exec(a.getAttribute("href") || ""); if (x) add(x[1] || x[2] || x[3]); });
    return [...ids];
  }
  async function scan() {
    timer = null;
    const now = Date.now(), need = wanted().filter(id => !inflight.has(id) && !(failAt[id] && now - failAt[id] < 60000) && !(shopC[id] && now - shopC[id].t < TTL));
    if (!need.length) return;
    need.forEach(id => inflight.add(id));
    let changed = false;
    const chunks = []; for (let i = 0; i < need.length; i += CHUNK) chunks.push(need.slice(i, i + CHUNK));
    await Promise.all(chunks.map(async ids => {
      try {
        const list = await getRows("key=in.(" + ids.map(id => encodeURIComponent('"shop:' + id + '"')).join(",") + ")");
        if (!Array.isArray(list)) { ids.forEach(id => failAt[id] = Date.now()); return; }
        const got = {}; list.forEach(x => got[x.key] = x.tr || null);
        ids.forEach(id => { const tr = got["shop:" + id] || null; shopC[id] = { tr, t: Date.now() }; if (tr) { (rows = rows || {})["shop:" + id] = tr; changed = true; } });
      } catch (e) { ids.forEach(id => failAt[id] = Date.now()); }
      finally { ids.forEach(id => inflight.delete(id)); }
    }));
    save();
    if (changed) { apply(); if (typeof window.onLiveUpdate === "function") window.onLiveUpdate(); }
  }
  const schedule = () => { if (on && !timer) timer = setTimeout(scan, 250); };
  if (on) {
    try { localStorage.removeItem("ud-i18n-" + lang); } catch (e) {}   // 예전 방식(표 전체를 한 덩어리로 저장)은 지워서 저장 공간을 돌려줘요
    try {
      const c = JSON.parse(localStorage.getItem(CK) || "null");
      if (c) { shopC = c.shops || {}; if (c.ui || c.site) { rows = {}; if (c.ui) rows.ui = c.ui; if (c.site) rows.site = c.site; } else rows = null;
        for (const [id, e] of Object.entries(shopC)) if (e && e.tr) (rows = rows || {})["shop:" + id] = e.tr; }
    } catch (e) {}
    apply();
    window.I18N_APPLY = () => { apply(); schedule(); };   // live.js 가 새 업체 정보를 받으면 다시 입히고, 새로 보이는 업체 줄을 확인해요
    const first0 = !(rows && (rows.ui || rows.site));
    getRows("key=in.(ui,site)").then(list => {
      if (!Array.isArray(list)) return;
      const cur = rows || {}, next = { ...Object.fromEntries(Object.entries(cur).filter(([k]) => k.startsWith("shop:"))) };
      list.forEach(x => { next[x.key] = x.tr || {}; });
      const sig = o => JSON.stringify([o && o.ui, o && o.site]);
      if (sig(next) === sig(cur)) { schedule(); return; }
      rows = next; save();
      // 이 언어를 처음 여는 거면 화면 전체를 번역으로 다시 그리려고 한 번만 새로고침해요 (다음부터는 저장해 둔 번역으로 바로 그려요)
      if (first0 && list.length) { try { if (!sessionStorage.getItem(CK + "-r")) { sessionStorage.setItem(CK + "-r", "1"); location.reload(); return; } } catch (e) {} }
      apply();
      if (typeof drawCommon === "function") { try { drawCommon(); } catch (e) {} }
      if (typeof window.onLiveUpdate === "function") window.onLiveUpdate();
      else { try { if (!sessionStorage.getItem(CK + "-r")) { sessionStorage.setItem(CK + "-r", "1"); location.reload(); } } catch (e) {} }   // 다시 그리는 기능이 없는 화면은 한 번만 새로고침
      schedule();
    }).catch(() => {});
    // 화면이 바뀌면(카드가 그려지거나 '더 보기' · 도시 바꾸기) 새로 보이는 업체만 다시 확인해요
    const start = () => { try { new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true }); } catch (e) {} document.addEventListener("click", schedule, true); schedule(); };
    if (document.body) start(); else document.addEventListener("DOMContentLoaded", start);
  }
  return { on, apply, want: schedule };
})();

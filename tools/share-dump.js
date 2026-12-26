/* 공유 미리보기 만들기 1단계: 업체 데이터를 모아 JSON으로 저장해요.
   DB(수파베이스)에서 공개 업체를 읽고, 안 되면 shops.js 를 써요.
   사용: node tools/share-dump.js out.json */
const fs = require("fs");
const read = f => fs.readFileSync(f, "utf8").replace(/^const /gm, "var ");
eval(read("config.js") + read("cities.js") + read("data.js") + read("shops.js") + read("catimgs.js"));
(async () => {
  let shops = SHOPS, src = "shops.js", cat = CAT_IMGS;
  try {
    const h = { apikey: SUPA.key }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    // updated_at: 업체 정보를 마지막으로 고친 날 → 페이지의 '정보 확인' 날짜 · 사이트맵 lastmod
    // 서버는 한 번에 1,000줄까지만 줘요(Max rows) → 1,000줄씩 이어 받아요 (예전엔 1,000곳을 넘으면 뒤쪽 업체 페이지가 안 만들어졌어요)
    const getAll = async cols => {
      const url = `${SUPA.url}/rest/v1/shops?select=${cols}&order=sort.asc,id.asc`, PAGE = 1000; let out = [];
      for (let from = 0; from < 100000; from += PAGE) {
        const r = await fetch(url, { headers: { ...h, Range: `${from}-${from + PAGE - 1}`, "Range-Unit": "items" } });
        if (!r.ok) { const e = new Error("HTTP " + r.status); e.status = r.status; throw e; }
        const m = await r.json(); out = out.concat(m); if (m.length < PAGE) break;
      }
      return out;
    };
    let rows;
    try { rows = await getAll("data,updated_at"); } catch (e) { rows = await getAll("data"); }
    console.log("업체 읽기:", rows.length, "곳");
    if (rows.length) { shops = rows.map(x => x.updated_at ? { ...x.data, _updated: x.updated_at } : x.data); src = "db"; }
    const s = await fetch(`${SUPA.url}/rest/v1/settings?select=value&key=eq.cat_imgs`, { headers: h }).then(r => r.ok ? r.json() : []);
    if (s[0] && s[0].value) cat = { ...cat, ...s[0].value };
  } catch (e) { console.error("DB 읽기 실패, shops.js 사용:", e.message); }
  // 🔎 해시태그: 검색 동의어 중 '보이기'를 켠 말 (universe44 · 46) → 업체 페이지에 #해시태그로
  try {
    const h = { apikey: SUPA.key }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/search_synonyms?select=target,words,shown&kind=eq.shop`, { headers: h });
    if (r.ok) { const syn = await r.json(); let n = 0;
      shops = shops.map(x => { const y = syn.find(z => z.target === x.id); const w = y ? (y.shown || []).filter(t => (y.words || []).includes(t)).slice(0, 12) : [];
        if (w.length) { n++; return { ...x, _hash: w }; } return x; });
      console.log("해시태그 있는 업체", n, "곳"); }
    else console.error("해시태그 없음 (universe46.sql 실행 전?)", r.status);
  } catch (e) { console.error("해시태그 읽기 실패:", e.message); }
  // 관리자가 숨긴 미입점 가게 (universe20.sql)
  let hidden = [];
  try {
    const h = { apikey: SUPA.key, "Content-Type": "application/json" }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/osm_hidden_ids`, { method: "POST", headers: h, body: "{}" });
    if (r.ok) hidden = await r.json() || []; else console.error("숨김 목록 없음 (universe20.sql 실행 전?)", r.status);
  } catch (e) { console.error("숨김 목록 읽기 실패:", e.message); }
  // 🔗 포털에서 링크로 가져와 게시한 가게 (universe21.sql)
  let crawled = [];
  try {
    const h = { apikey: SUPA.key, "Content-Type": "application/json" }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/crawl_published`, { method: "POST", headers: h, body: "{}" });
    if (r.ok) crawled = await r.json() || []; else console.error("링크 가져오기 목록 없음 (universe21.sql 실행 전?)", r.status);
  } catch (e) { console.error("링크 가져오기 목록 읽기 실패:", e.message); }
  // 📝 블로그 글 조건 (universe23.sql)
  let blog = [];
  try {
    const h = { apikey: SUPA.key, "Content-Type": "application/json" }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/blog_published`, { method: "POST", headers: h, body: "{}" });
    if (r.ok) blog = await r.json() || []; else console.error("블로그 목록 없음 (universe23.sql 실행 전?)", r.status);
  } catch (e) { console.error("블로그 목록 읽기 실패:", e.message); }
  // 🌐 다국어 번역 (universe33 i18n_tr · 공개 읽기) → 언어별 검색 페이지 /ja/ · /zh/ …
  let i18n = [];
  try {
    const h = { apikey: SUPA.key }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    for (let from = 0; from < 20000; from += 1000) {
      const r = await fetch(`${SUPA.url}/rest/v1/i18n_tr?select=key,lang,tr&order=key.asc,lang.asc`, { headers: { ...h, Range: `${from}-${from + 999}` } });
      if (!r.ok) { console.error("번역 목록 없음", r.status); break; }
      const rows = await r.json(); i18n = i18n.concat(rows); if (rows.length < 1000) break;
    }
  } catch (e) { console.error("번역 읽기 실패:", e.message); }
  console.log("번역", i18n.length, "줄");
  const common = read("common.js"); const m = common.match(/(?:const|var) PH_IMGS = (\{[^\n]*\});/);
  const ph = m ? eval("(" + m[1] + ")") : {};
  fs.writeFileSync(process.argv[2] || "share.json", JSON.stringify({ src, i18n, supa: { url: SUPA.url, key: SUPA.key }, hidden, crawled, blog, kakao: (typeof SITE !== "undefined" && SITE.kakao) || "", shops, categories: CATEGORIES, cities: CITIES, catImgs: cat, phImgs: ph }));
  console.log(src, shops.length, "곳");
})();

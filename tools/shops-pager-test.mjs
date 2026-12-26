// 업체 목록 페이지 나눠 보기 화면 시험 (가짜 서버 함수 · 테스트 데이터) — 390 · 1440
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const src = fs.readFileSync("admin-shops.js", "utf8");
const code = src.slice(src.indexOf("function fillFilters() {"), src.indexOf("/* ===== 편집 창 ===== */"));
const html = (rpcMode) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{font:14px system-ui;margin:8px}.row{display:grid;grid-template-columns:60px 1fr 90px;gap:6px;border-bottom:1px solid #ddd}.pager{display:flex;gap:10px 16px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin:12px 0}.pg-nav{display:flex;gap:4px;flex-wrap:wrap}.pg-n{min-width:36px;height:36px}</style>
<section id="tab-shops"><div class="stats" id="stats"></div><div class="toolbar"><input type="search" id="q"><select id="fCity"></select><select id="fCat"></select><select id="fSt"><option value="">상태 전체</option><option value="review">r</option></select><select id="fSort"><option value="sort">기본</option><option value="name">이름</option></select><span id="shopListCount"></span></div><div id="list"></div><div id="shopPager"></div></section>
<script>
window.CALLS = []; window.EDITS = [];
const $ = id => document.getElementById(id), esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const CITIES = [{ id: "danang", name: { ko: "다낭" } }], CATEGORY_DETAIL = [{ id: "spa", icon: "💆", name: { ko: "마사지" } }];
const catOf = id => CATEGORY_DETAIL.find(c => c.id === id), catName = id => "마사지", cityName = id => "다낭", adminNm = n => n.ko, imgSrc = u => u;
const CHK = [["address", "주소"]], isOk = s => s.verified !== false, needsReview = s => Array.isArray(s.review) && s.review.length > 0, isPub = s => true, rateOf = id => 0, META = {}; let shops = [];
const thumbSrc = s => s.img || "", chkCount = s => [CHK.filter(([k]) => (s.checks || {})[k]).length + (isOk(s) ? 1 : 0), CHK.length + 1];
const dbErr = e => window.CALLS.push("dbErr"); const openEditor = id => window.EDITS.push(id); const ensureShopsFull = async () => { CALLS.push("full"); };
const ALL = Array.from({ length: 137 }, (_, i) => ({ id: "s" + i, published: true, rate: 0, name: { ko: "업체" + i, en: "Shop " + i }, cat: "spa", city: "danang", img: "", best: i % 50 === 0, verified: i % 3 !== 0, hasGeo: true, geoApprox: false, review: i % 10 === 0 ? ["확인"] : [], checks: {}, low: i === 4 ? [{ n: "x", p: 5000 }] : [] }));
const sb = { rpc: async (fn, a) => { CALLS.push(a); ${rpcMode === "missing" ? 'return { data: null, error: { code: "PGRST202", message: "Could not find the function" } };' : `
  const q = (a.p_q || "").toLowerCase(); let L = ALL.filter(r => (!q || (r.id + r.name.ko).toLowerCase().includes(q)) && (a.p_status !== "review" || r.review.length));
  if (a.p_sort === "name") L = [...L].sort((x, y) => y.name.ko.localeCompare(x.name.ko));
  return { data: { total: L.length, rows: L.slice(a.p_offset, a.p_offset + a.p_limit), stats: { all: ALL.length, ok: ALL.filter(r => r.verified).length, review: ALL.filter(r => r.review.length).length }, limit: a.p_limit, offset: a.p_offset }, error: null };`} } };
${code}
fillFilters();
</script>`;
const setHtml = async (pg, body) => { await pg.route("http://t.test/", r => r.fulfill({ contentType: "text/html; charset=utf-8", body })); await pg.goto("http://t.test/"); };
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
for (const [w, h] of [[390, 800], [1440, 900]]) {
  const p = await b.newPage({ viewport: { width: w, height: h } }); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await setHtml(p, html("ok")); await p.evaluate(() => { localStorage.removeItem("ud_shop_per"); return drawList(); });
  const rows = () => p.$$eval("#list .row:not(.head)", e => e.length);
  R(`${w} 처음 20개`, (await rows()) === 20);
  R(`${w} 전체 N개 중 a-b`, (await p.textContent("#shopPager .pg-info")).includes("전체 137개 중 1-20"));
  R(`${w} 통계는 서버 숫자`, (await p.textContent("#stats")).includes("137"));
  R(`${w} 이상 가격 배지`, (await p.textContent("#list")).includes("가격 10,000동 미만 1개"));
  await p.click('#shopPager [data-pg="3"]'); await p.waitForTimeout(100);
  R(`${w} 3쪽 41-60`, (await p.textContent("#shopPager .pg-info")).includes("41-60") && (await p.textContent("#list")).includes("업체40"));
  await p.selectOption("#pgPer", "50"); await p.waitForTimeout(100);
  R(`${w} 50개로 바꾸면 1쪽 · 50줄`, (await rows()) === 50 && (await p.textContent("#shopPager .pg-info")).includes("1-50") && (await p.evaluate(() => localStorage.getItem("ud_shop_per"))) === "50");
  await p.click('#shopPager [data-pg="3"]'); await p.waitForTimeout(100);
  R(`${w} 마지막 쪽 일부만(37줄)`, (await rows()) === 37 && (await p.textContent("#shopPager .pg-info")).includes("101-137"));
  // 검색: 250ms 쉬고 한 번만
  await p.evaluate(() => { CALLS.length = 0; }); await p.fill("#q", "업체12"); await p.waitForTimeout(80); await p.fill("#q", "업체127"); await p.waitForTimeout(500);
  const calls = await p.evaluate(() => CALLS.filter(c => c && c.p_q !== undefined));
  R(`${w} 검색은 쉬었다가 한 번만 · 1쪽부터`, calls.length === 1 && calls[0].p_q === "업체127" && calls[0].p_offset === 0, JSON.stringify(calls.map(c => [c.p_q, c.p_offset])));
  R(`${w} 검색 결과 줄 수`, (await rows()) === 1 && (await p.textContent("#shopPager .pg-info")).includes("전체 1개 중 1-1"));
  await p.fill("#q", ""); await p.waitForTimeout(500);
  await p.selectOption("#fSt", "review"); await p.waitForTimeout(100);
  R(`${w} 필터 → 1쪽 · 14개`, (await p.textContent("#shopPager .pg-info")).includes("전체 14개"));
  await p.selectOption("#fSt", ""); await p.waitForTimeout(100);
  await p.selectOption("#fSort", "name"); await p.waitForTimeout(100);
  R(`${w} 정렬은 서버에 전달`, (await p.evaluate(() => CALLS[CALLS.length - 1].p_sort)) === "name");
  await p.click("#list [data-edit]"); R(`${w} 수정 버튼 → 편집 열기`, (await p.evaluate(() => EDITS.length)) === 1);
  R(`${w} 옆 넘침 없음`, (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  R(`${w} 화면 오류 없음`, errs.length === 0, errs.join("|"));
  if (w === 390) await p.screenshot({ path: "작업물/캡처/shops-pager-390.png" });
  // 서버 함수가 없을 때: 예전 방식(전체 받은 뒤 화면에서 거르기)
  const p2 = await b.newPage({ viewport: { width: w, height: h } });
  await setHtml(p2, html("missing")); await p2.evaluate(() => { shops = ALL.map(r => ({ ...r, geo: r.hasGeo ? [1, 2] : null, menu: r.low.length ? [{ name: { ko: "x" }, price: 5000 }] : [] })); return drawList(); });
  R(`${w} 함수 없으면 전체 받고 20개 · 쪽 번호`, (await p2.$$eval("#list .row:not(.head)", e => e.length)) === 20 && (await p2.textContent("#shopPager .pg-info")).includes("전체 137개") && (await p2.evaluate(() => CALLS.includes("full"))));
  await p2.close(); await p.close();
}
await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 100)); process.exit(fail ? 1 : 0);

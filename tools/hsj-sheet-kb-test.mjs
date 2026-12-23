// 한시장 장소 선택 창 · 키보드 흉내 검사 (터치 기기 설정). 진짜 키보드는 헤드리스에서 안 떠서 "보이는 영역이 줄어든 상황"으로 흉내 내요.
// 쓰는 법: PW_DIR=<playwright-core 폴더> node tools/hsj-sheet-kb-test.mjs [캡처폴더] [태그]
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/x.js"); const { chromium } = require("playwright-core");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html"; const f = path.resolve(ROOT, "." + u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
const capDir = process.argv[2] || path.join(ROOT, "작업물", "캡처"), tag = process.argv[3] || "kb"; fs.mkdirSync(capDir, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }); const rows = []; let fails = 0;
const R = (name, ok, note = "") => { rows.push({ name, ok, note }); if (!ok) fails++; };
const PAGE = "/travel/market/hansijang/";
async function open(opt, url) { const ctx = await b.newContext(opt); const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message)); await pg.route(/supabase|googleapis|gstatic|google/, r => r.abort()); await pg.goto(base + (url || PAGE), { waitUntil: "load" }); await pg.waitForSelector("#hsFrame", { state: "attached" }); await pg.waitForTimeout(800); return { ctx, pg, errs }; }
const measure = (pg) => pg.evaluate(() => {
  const vvh = (visualViewport ? visualViewport.height : innerHeight), vvt = visualViewport ? visualViewport.offsetTop : 0, bottom = vvt + vvh;
  const sin = document.querySelector(".hs-sin").getBoundingClientRect(), q = id => document.querySelector(id).getBoundingClientRect(), inV = r => r.top >= vvt - 1 && r.bottom <= bottom + 1;
  const L = q("#hsShL"), cards = [...document.querySelectorAll("#hsShL .hs-opt")].filter(o => { const r = o.getBoundingClientRect(); return r.top >= L.top - 1 && r.bottom <= L.bottom + 1; }).length;
  const inp = document.querySelector("#hsShQ"), cs = getComputedStyle(inp), sp = document.createElement("span"); sp.style.cssText = "position:absolute;visibility:hidden;white-space:nowrap;font:" + cs.font; sp.textContent = inp.placeholder; document.body.appendChild(sp); const pw = sp.getBoundingClientRect().width; sp.remove();
  const avail = inp.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
  const bg = document.querySelector(".hs-sbg").getBoundingClientRect();
  return { gap: Math.round(bottom - sin.bottom), top: Math.round(sin.top - vvt), titleIn: inV(q("#hsShT")), inputIn: inV(q("#hsShQ")), mapIn: inV(q("#hsShMap")), listH: Math.round(L.height), cards, phClip: pw > avail + 1, ph: inp.placeholder, fs: parseFloat(cs.fontSize), focus: document.activeElement === inp, bgFull: bg.width >= innerWidth - 1 && bg.height >= innerHeight - 1 };
});
const SIZES = [[390, 844, "열림"], [390, 500, "키보드"], [390, 440, "키보드"], [320, 480, "키보드"]];
for (const [w0, h0, hs] of [[390, 844, [500, 440]], [320, 800, [480]]]) {
  const { ctx, pg, errs } = await open({ viewport: { width: w0, height: h0 }, hasTouch: true, isMobile: true });
  await pg.evaluate(() => sessionStorage.setItem("hsj_recent", "[]")); await pg.locator("#hsPlanBtn").tap(); await pg.waitForTimeout(250);
  await pg.locator('.hs-field[data-w="from"]').first().tap(); await pg.waitForTimeout(700);
  const m0 = await measure(pg); R(`[${w0}] 터치: 열리자마자 입력칸 포커스 안 감`, !m0.focus, "focus=" + m0.focus);
  R(`[${w0}] 입력칸 글자 16px 이상`, m0.fs >= 16, m0.fs + "px"); R(`[${w0}] 안내 글 안 잘림 ("${m0.ph}")`, !m0.phClip && m0.ph.length <= 14, m0.ph);
  R(`[${w0}] 뒤 막이 화면 전체`, m0.bgFull);
  const list = [[w0, h0, "열림"]].concat(hs.map(h => [w0, h, "키보드"]));
  for (const [w, h, st] of list) {
    if (st === "키보드") { await pg.locator("#hsShQ").tap().catch(() => {}); }
    await pg.setViewportSize({ width: w, height: h }); await pg.waitForTimeout(500);
    const m = await measure(pg); const tag2 = `[${w}×${h} ${st}]`;
    R(tag2 + " 창 아래에 뒤 화면 비침 없음", Math.abs(m.gap) <= 1, "틈 " + m.gap + "px"); R(tag2 + " 제목 · 입력칸 · [지도에서 선택] 모두 보임", m.titleIn && m.inputIn && m.mapIn, JSON.stringify([m.titleIn, m.inputIn, m.mapIn]));
    if (st === "키보드") R(tag2 + " 목록 카드 3개 이상 완전히 보임", m.cards >= 3, "목록 높이 " + m.listH + " · 카드 " + m.cards + "장");
    else R(tag2 + " 목록 카드 2개 이상 보임", m.cards >= 2, "목록 높이 " + m.listH + " · 카드 " + m.cards + "장");
    if (w0 === 390) await pg.screenshot({ path: path.join(capDir, `hsj-${tag}-${w}x${h}.png`) });
  }
  // 쓸어서 키보드 내리기
  await pg.setViewportSize({ width: w0, height: hs[0] }); await pg.locator("#hsShQ").tap().catch(() => {}); await pg.waitForTimeout(300);
  const cdp = await ctx.newCDPSession(pg); const lb = await pg.locator("#hsShL").boundingBox(); const x = lb.x + lb.width / 2, y = lb.y + lb.height / 2; const tp = (t, yy) => cdp.send("Input.dispatchTouchEvent", { type: t, touchPoints: t === "touchEnd" ? [] : [{ x, y: yy, id: 0 }] });
  await tp("touchStart", y); for (let i = 1; i <= 6; i++) { await tp("touchMove", y - i * 10); await pg.waitForTimeout(16); } await tp("touchEnd"); await pg.waitForTimeout(300);
  R(`[${w0}] 목록을 쓸면 입력칸 포커스 풀림`, !(await pg.evaluate(() => document.activeElement && document.activeElement.id === "hsShQ")));
  await pg.setViewportSize({ width: w0, height: h0 }); await pg.waitForTimeout(300);
  await pg.locator("#hsShL .hs-opt").first().tap(); await pg.waitForTimeout(500);
  R(`[${w0}] 항목 선택 → 창 닫힘 · 포커스 풀림`, await pg.evaluate(() => document.querySelector(".hs-sheet").hidden && !(document.activeElement && document.activeElement.tagName === "INPUT")));
  R(`[${w0}] 닫은 뒤 뒤 화면 스크롤 잠금 풀림`, await pg.evaluate(() => !document.documentElement.classList.contains("hs-sheetopen")));
  R(`[${w0}] 자바스크립트 오류 없음`, errs.length === 0, errs.join("|")); await ctx.close();
}
{ // 숫자 키패드 · PC 포커스 · 도착 칸 · 크게 보기
  const { ctx, pg } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  await pg.locator("#hsPlanBtn").tap(); await pg.locator('.hs-field[data-w="to"]').first().tap(); await pg.waitForTimeout(500);
  const t = await pg.evaluate(() => document.querySelector(".hs-sheet").hidden === false && document.querySelector("#hsShT").textContent); R("[도착] 선택 창 열림", /도착/.test(t), t);
  await pg.locator("#hsShNum").tap(); await pg.waitForTimeout(300);
  R("[숫자] 누르면 입력칸이 숫자 자판(inputmode=numeric) + 포커스", await pg.evaluate(() => { const i = document.querySelector("#hsShQ"); return i.inputMode === "numeric" && document.activeElement === i; }));
  await pg.locator("#hsShNum").tap(); await pg.waitForTimeout(200);
  R("[숫자] 한 번 더 → 일반 자판(inputmode=search)", await pg.evaluate(() => document.querySelector("#hsShQ").inputMode === "search")); await pg.locator("#hsShX").tap(); await pg.waitForTimeout(300);
  await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await pg.locator("#hsFull").tap(); await pg.waitForTimeout(500);
  await pg.locator('.hs-field[data-w="from"]').first().tap({ timeout: 3000 }).catch(() => {}); await pg.waitForTimeout(500);
  const f = await pg.evaluate(() => { const s = document.querySelector(".hs-sheet"); return !s.hidden && getComputedStyle(s).zIndex; }); R("[크게 보기] 안에서도 선택 창이 열림", !!f, "z=" + f);
  if (f) { const m = await measure(pg); R("[크게 보기] 창 아래 틈 0 · 열리자마자 포커스 없음", Math.abs(m.gap) <= 1 && !m.focus, JSON.stringify({ gap: m.gap, focus: m.focus })); }
  await ctx.close(); }
{ const { ctx, pg } = await open({ viewport: { width: 1440, height: 900 } }); await pg.locator("#hsPlanBtn").click(); await pg.locator('.hs-field[data-w="from"]').first().click(); await pg.waitForTimeout(500);
  R("[PC] 열리자마자 입력칸 포커스", await pg.evaluate(() => document.activeElement && document.activeElement.id === "hsShQ")); await ctx.close(); }
{ const { ctx, pg } = await open({ viewport: { width: 1024, height: 768 }, hasTouch: true, isMobile: true }, PAGE + "?kiosk=gate03"); await pg.locator('.hs-field[data-w="to"]').first().tap().catch(() => {}); await pg.waitForTimeout(500);
  R("[키오스크] 도착 입력은 소프트 키보드를 안 띄움 (자체 숫자판 · 읽기 전용)", await pg.evaluate(() => { const i = document.querySelector("#hsShQ"); return i.readOnly && i.inputMode === "none" && document.querySelectorAll(".hs-key").length > 0; })); await ctx.close(); }
console.log("\n| 검사 | 결과 | 값 |\n|---|---|---|"); for (const r of rows) console.log(`| ${r.name} | ${r.ok ? "통과" : "실패"} | ${r.note} |`);
console.log("\n통과", rows.filter(r => r.ok).length, "· 실패", fails); await b.close(); srv.close(); process.exit(fails ? 1 : 0);

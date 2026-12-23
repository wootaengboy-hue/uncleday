// 한시장 장소 선택 창 목록 카드 겹침 · 넘침 검사 (폭 320 · 390 · 768 · 1440).
// 쓰는 법: PW_DIR=<playwright-core 폴더> node tools/hsj-card-check.mjs [캡처폴더]
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/x.js"); const { chromium } = require("playwright-core");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html"; const f = path.resolve(ROOT, "." + u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
const capDir = process.argv[2] || path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const b = await chromium.launch({ channel: "chrome" }); let cards = 0, childOut = 0, overlap = 0, clip = 0;
for (const [w, h, touch] of [[320, 640, true], [390, 800, true], [768, 900, false], [1440, 900, false]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch }); const pg = await ctx.newPage();
  await pg.route(/supabase|googleapis|gstatic|google/, r => r.abort());
  await pg.goto(base + "/travel/market/hansijang/", { waitUntil: "load" }); await pg.waitForSelector("#hsFrame", { state: "attached" }); await pg.waitForTimeout(800);
  await pg.evaluate(() => sessionStorage.setItem("hsj_recent", "[]"));
  await pg.locator("#hsPlanBtn").click(); await pg.waitForTimeout(250);
  for (const [q, nm] of [["", "입구"], ["화장", "시설"], ["12", "검색"]]) {
    await pg.locator('.hs-field[data-w="from"]').first().click(); await pg.waitForTimeout(350);
    if (q) { await pg.locator("#hsShQ").fill(q); await pg.waitForTimeout(250); }
    await pg.evaluate(() => { const l = document.querySelector("#hsShL"); ["2층 228-241호 · 먹거리 · 아주아주 긴 이름의 가게 이름 테스트 아주아주 긴 이름의 가게 이름 테스트", "1층 정문 (한강 방향)"].forEach((t, i) => { const o = document.createElement("button"); o.type = "button"; o.className = "hs-opt"; o.innerHTML = "<b>" + t + "</b><small>" + (i ? "출입문" : "2층 · 먹거리 · 아주 긴 구역 이름 테스트 테스트 데이터 구역 구역 구역 구역") + "</small>"; l.appendChild(o); }); });
    const r = await pg.evaluate(() => { const L = document.querySelector("#hsShL"), opts = [...L.querySelectorAll(".hs-opt")]; let co = 0, ov = 0, cl = 0; const rs = opts.map(o => o.getBoundingClientRect());
      opts.forEach((o, i) => { const R = rs[i]; [...o.children].forEach(c => { const c2 = c.getBoundingClientRect(); if (c2.bottom > R.bottom + .5 || c2.top < R.top - .5 || c2.right > R.right + .5 || c2.left < R.left - .5) co++; if (c.scrollWidth > c.clientWidth + 1) cl++; }); if (i && rs[i - 1].bottom > R.top + .5) ov++; });
      const sin = document.querySelector(".hs-sin").getBoundingClientRect(); return { n: opts.length, co, ov, cl, sin: [Math.round(sin.width), Math.round(sin.height)], inView: sin.top >= -1 && sin.bottom <= innerHeight + 1 }; });
    cards += r.n; childOut += r.co; overlap += r.ov; clip += r.cl;
    console.log(`폭 ${w} · ${nm}: 카드 ${r.n}장 · 글자가 카드 밖 ${r.co} · 겹침 ${r.ov} · 옆으로 넘침 ${r.cl} · 창 ${r.sin.join("×")} 화면 안=${r.inView}`);
    if (nm === "입구") await pg.screenshot({ path: path.join(capDir, `hsj-cards-${w}.png`) });
    await pg.locator("#hsShX").click(); await pg.waitForTimeout(250);
  }
  await ctx.close();
}
const fail = childOut + overlap + clip; console.log(`\n카드 ${cards}장 · 실패 ${fail} (글자 밖 ${childOut} · 겹침 ${overlap} · 넘침 ${clip})`);
await b.close(); srv.close(); process.exit(fail ? 1 : 0);

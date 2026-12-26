// 엉클 강추 등급 시험 (테스트 데이터 · 실제 업체 목록에 가짜로 강추 2곳을 켜고 본다 · DB 에 안 씀)
import { createRequire } from "module"; import fs from "fs"; import http from "http"; import path from "path";
const req = createRequire(process.env.PW_DIR + "/package.json"); const { chromium } = req("playwright-core");
const root = process.cwd(), live = JSON.parse(fs.readFileSync(root + "/작업물/시험파일/shops-live.json", "utf8"));
for (const r of live) if (["thien-phuc-massage-spa", "nq-spa"].includes(r.id)) r.data.pick = true;
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html"; const f = path.join(root, p); fs.readFile(f, (e, b) => { if (e) { r.writeHead(404); r.end(); } else { r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); r.end(b); } }); }).listen(0);
const port = srv.address().port; const out = []; const ok = (n, c, d = "") => { out.push((c ? "PASS " : "FAIL ") + n + (d ? " · " + d : "")); };
const br = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe" });
for (const [w, lang] of [[390, "ko"], [1440, "ko"], [320, "th"], [390, "ru"]]) {
  const ctx = await br.newContext({ viewport: { width: w, height: 900 } }); const pg = await ctx.newPage();
  await pg.addInitScript(l => localStorage.setItem("lang", l), lang);
  await pg.route(/supabase\.co\/rest\/v1\/shops/, r => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(live) }));
  await pg.route(/supabase\.co\//, r => r.request().url().includes("/shops") ? r.fallback() : r.fulfill({ status: 200, contentType: "application/json", body: "[]" }));
  const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.goto(`http://localhost:${port}/`); await pg.waitForTimeout(2500);
  const r = await pg.evaluate(() => ({ picks: [...document.querySelectorAll("a.shop.is-pick")].map(a => a.getAttribute("href")), badges: document.querySelectorAll(".shop .pick-badge").length,
    firstOfGroups: [...document.querySelectorAll("#shopGrid .shop-grid, .shop-grid")].map(g => { const a = g.querySelector("a.shop"); return a ? a.getAttribute("href") : ""; }).filter(Boolean), over: document.documentElement.scrollWidth - innerWidth,
    pbox: (() => { const b = document.querySelector(".shop .pick-badge"); if (!b) return null; const c = b.closest("a.shop").getBoundingClientRect(), x = b.getBoundingClientRect(); return { inside: x.right <= c.right + 1, h: Math.round(x.height), txt: b.textContent }; })() }));
  ok(`${w}/${lang} 강추 카드 2곳`, r.picks.length >= 2 || r.picks.length === 2, JSON.stringify(r.picks));
  ok(`${w}/${lang} 배지`, r.badges >= 2 && r.pbox && r.pbox.inside, JSON.stringify(r.pbox));
  ok(`${w}/${lang} 옆 넘침 0`, r.over <= 0, String(r.over)); ok(`${w}/${lang} 오류 없음`, !errs.length, errs.join("|"));
  if (w === 390 && lang === "ko") { ok("각 분야 맨 앞", r.firstOfGroups.some(h => h.includes("nq-spa")) && r.firstOfGroups.some(h => h.includes("thien-phuc")), JSON.stringify(r.firstOfGroups));
    await pg.screenshot({ path: root + "/작업물/캡처/pick-390.png", fullPage: false }); await pg.evaluate(() => document.querySelector("a.shop.is-pick").scrollIntoView()); await pg.screenshot({ path: root + "/작업물/캡처/pick-390-card.png" }); }
  await ctx.close();
}
await br.close(); srv.close(); console.log(out.join("\n")); await new Promise(r => setTimeout(r, 80)); process.exit(0);

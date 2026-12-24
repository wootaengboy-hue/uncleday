// 🧳 머리글 '여행자 정보' 버튼: 13개 언어 × 320 · 390 · 1440 에서 머리글이 한 줄인지 · 글자가 한 곳(travelBtn)에서 오는지 확인
// 쓰는 법: PW_DIR=<playwright-core 가 있는 폴더> node tools/travel-btn-test.mjs [out.txt]   (테스트 데이터 · 가짜 연결)
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const require = createRequire(process.env.PW_DIR + "/");
const { chromium } = require("playwright-core");
const ROOT = process.cwd(), OUT = process.argv[2], SHOT = process.env.SHOT_DIR;
const log = []; const P = (s) => { log.push(s); console.log(s); };
const mime = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => {
  let p = decodeURIComponent(q.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
  const f = path.join(ROOT, p); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { "Content-Type": mime[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r);
}).listen(0);
const port = srv.address().port, base = `http://127.0.0.1:${port}`;
const LANGS = ["ko", "en", "vi", "ja", "zh", "zh-TW", "ru", "fr", "de", "es", "hi", "th", "id"];
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
let bad = 0, n = 0;
// withBtn=true: TRAVEL_LANGS 를 13개 전부로(시험용) · false: 버튼 없이(기준선)
async function run(withBtn, page_, lang, w) {
  const ctx = await browser.newContext({ viewport: { width: w, height: 800 }, locale: "ko-KR" });
  await ctx.route("**/data.js*", async (r) => { const res = await r.fetch(); let t = await res.text(); t = t.replace(/const TRAVEL_LANGS = \[[^\]]*\];/, `const TRAVEL_LANGS = ${withBtn ? JSON.stringify(LANGS) : "[]"};`); r.fulfill({ response: res, body: t }); });
  await ctx.route(/supabase|googleapis|gstatic|google/, (r) => r.abort());
  await ctx.addInitScript((l) => { try { localStorage.setItem("lang", l); } catch (e) {} }, lang);
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", (e) => errs.push(String(e).slice(0, 100)));
  await pg.goto(base + page_ + (page_.includes("?") ? "&" : "?") + "lang=" + lang, { waitUntil: "load" }); await pg.waitForTimeout(1400);
  const m = await pg.evaluate(() => {
    const top = document.querySelector(".top-in"); if (!top) return { none: 1 };
    const kids = [...top.children].filter((e) => e.offsetParent && e.getBoundingClientRect().width > 0);
    const mids = kids.map((e) => { const r = e.getBoundingClientRect(); return r.top + r.height / 2; });
    const b = top.querySelector(".trv-btn"), bl = b && b.querySelector(".tb-l"), bs = b && b.querySelector(".tb-s");
    return { rows: mids.length ? Math.max(...mids) - Math.min(...mids) : 0, h: Math.round(top.getBoundingClientRect().height), cls: top.className.replace("top-in", "").trim(), over: document.documentElement.scrollWidth - innerWidth,
      btn: !!b, label: bl ? bl.textContent : "", labelVisible: bl ? getComputedStyle(bl).display !== "none" : false, hasS: !!bs, w: b ? Math.round(b.getBoundingClientRect().width) : 0, aria: b ? b.getAttribute("aria-label") : "", btnRight: b ? Math.round(b.getBoundingClientRect().right) : 0 };
  });
  m.errs = errs; if (SHOT && withBtn && lang === "ko" && (w === 390 || w === 1440)) { fs.mkdirSync(SHOT, { recursive: true }); await pg.screenshot({ path: path.join(SHOT, `travel-btn-${page_.replace(/[^a-z]/g, "") || "home"}-${w}.png`), clip: { x: 0, y: 0, width: w, height: 170 } }); }
  await ctx.close(); return m;
}
for (const pg of ["/index.html", "/travel/"]) for (const w of [320, 390, 1440]) for (const l of LANGS) {
  const a = await run(false, pg, l, w), b = await run(true, pg, l, w); n++;
  const oneLine = b.rows <= 16, base0 = a.rows <= 16;
  const flag = !oneLine && base0 ? "❌ 버튼 때문에 두 줄" : !oneLine ? "· 버튼 없이도 두 줄(기존)" : "ok";
  if (flag.startsWith("❌")) bad++;
  P(`${pg} ${w} ${l.padEnd(5)} ${flag} | 단계=${b.cls || "-"} 높이 ${a.h}→${b.h} | 버튼 ${b.btn ? (b.labelVisible ? `"${b.label}" ${b.w}px` : `아이콘 ${b.w}px`) : "없음"} tb-s=${b.hasS} 옆넘침 ${b.over}${b.errs.length ? " 오류 " + b.errs[0] : ""}`);
}
P(`\n총 ${n}가지 · 버튼 때문에 두 줄 ${bad}`);
if (OUT) fs.writeFileSync(OUT, log.join("\n"), "utf8");
await browser.close(); srv.close();

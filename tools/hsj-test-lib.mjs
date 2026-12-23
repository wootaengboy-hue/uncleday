// 한시장 지도 시험 공용 부품: 로컬 서버 · 페이지 열기 · "테스트 데이터" 표시 캡처 · 결과 모으기
//   (PW_DIR 을 안 주면 현재 폴더에서 playwright-core 를 찾아요. 크롬이 설치돼 있어야 해요.)
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/x.js"); const { chromium } = require("playwright-core");
export const ROOT = process.env.SITE_ROOT ? path.resolve(process.env.SITE_ROOT) : path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");   // SITE_ROOT = 예전 버전 폴더(전 · 후 비교용)
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html"; const f = path.join(ROOT, u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end("no"); return; } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, "127.0.0.1", r));
export const base = "http://127.0.0.1:" + srv.address().port;
export const PAGE = "/travel/market/hansijang/";
const HOME = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
export const capDir = process.env.CAP_DIR || path.join(HOME, "작업물", "캡처");
fs.mkdirSync(capDir, { recursive: true });
export const b = await chromium.launch({ channel: "chrome" });
export const rows = []; export let fails = 0;
export function R(id, name, ok, note) { rows.push({ id, name, ok: !!ok, note: note || "" }); if (!ok) fails++; console.log((ok ? "ok  " : "FAIL") + " " + id + " " + name + (note ? "  · " + note : "")); }
export async function open(opt, url, errs) {
  const ctx = await b.newContext(opt); const pg = await ctx.newPage();
  pg.on("pageerror", e => (errs || []).push("pageerror: " + e.message));
  pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) (errs || []).push("console: " + m.text().slice(0, 160)); });
  await pg.route(/supabase|googleapis|gstatic|google/, r => r.abort());
  await pg.goto(base + (url || PAGE), { waitUntil: "load" }); await pg.waitForSelector("#hsFrame", { state: "attached", timeout: 8000 }).catch(() => {}); await pg.waitForFunction(() => window.HSJUI && HSJUI.cam, null, { timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(700);
  return { ctx, pg };
}
// 지도 틀만 캡처 (빨간 "테스트 데이터" 표시를 화면에 얹어서)
export async function cap(pg, name, clip) {
  await pg.evaluate(() => { const d = document.createElement("div"); d.id = "tdLabel"; d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;left:6px;top:6px;z-index:99999;background:#d00;color:#fff;font:700 13px sans-serif;padding:2px 8px;border-radius:6px;pointer-events:none"; document.body.appendChild(d); });
  const f = path.join(capDir, name + ".png");
  if (clip === "frame") { await pg.locator("#hsFrame").screenshot({ path: f }); } else await pg.screenshot({ path: f, fullPage: false });
  await pg.evaluate(() => { const d = document.getElementById("tdLabel"); if (d) d.remove(); });
  return f;
}
export async function finish() { await b.close(); srv.close(); fs.writeFileSync(path.join(HOME, "작업물", "시험파일", (process.env.TEST_NAME || "hsj-map-test") + "-result.json"), JSON.stringify({ at: new Date().toISOString(), fails, rows }, null, 1)); console.log("\n" + (rows.length - fails) + " / " + rows.length + " 통과" + (fails ? " · 실패 " + fails : "")); process.exit(fails ? 1 : 0); }

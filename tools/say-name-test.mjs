// 확인증 '예약자명 엉클데이' 안내 13개 언어 넘침 시험 (진짜 style.css + 진짜 i18n.js 문구 · 테스트 데이터)
import { createRequire } from "module"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const capDir = path.join(process.cwd(), "작업물", "캡처");
const i18n = fs.readFileSync("i18n.js", "utf8");
const S = {}; for (const m of i18n.matchAll(/"([\w-]+)": \{ vSayName: "([^"]+)" \}/g)) S[m[1]] = m[2];
const css = fs.readFileSync("style.css", "utf8");
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
R("언어 13개", Object.keys(S).length === 13, Object.keys(S).join()); R("회사명 그대로", Object.values(S).every(v => v.includes("엉클데이")));
for (const w of [320, 390, 1440]) {
  const pg = await b.newPage({ viewport: { width: w, height: 800 } });
  await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><main style="padding:16px"><div style="position:fixed;top:0;right:0;background:red;color:#fff;padding:2px 6px;z-index:9">테스트 데이터</div>${Object.entries(S).map(([l, v]) => `<div class="done voucher" style="margin:6px 0"><p class="v-show" lang="${l}">📱 …</p><p class="v-show" lang="${l}">🏷️ ${v}</p></div>`).join("")}</main></body></html>`);
  const o = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, over: [...document.querySelectorAll(".v-show")].filter(e => e.scrollWidth > e.clientWidth + 1).length }));
  R(w + " 옆 넘침 없음", o.sw <= o.iw + 1 && !o.over, JSON.stringify(o));
  if (w === 390) await pg.screenshot({ path: path.join(capDir, "say-name-390.png"), fullPage: true });
  await pg.close();
}
await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

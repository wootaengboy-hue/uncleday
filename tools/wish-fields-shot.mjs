// 상담 기록 창의 '희망 날짜 · 시간 · 인원 · 메뉴' 칸 모양 확인 (진짜 wishFields + 진짜 admin CSS · 테스트 데이터)
import { createRequire } from "module"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const capDir = path.join(process.cwd(), "작업물", "캡처");
const src = fs.readFileSync("admin-crm.js", "utf8"); const i = src.indexOf("const wishFields ="), j = src.indexOf("// 창에서 읽기");
const css = fs.readFileSync("admin.html", "utf8").match(/<style>([\s\S]*?)<\/style>/)[1];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true }); let fail = 0;
for (const w of [1440, 390, 320]) {
  const pg = await b.newPage({ viewport: { width: w, height: 600 } });
  await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div style="position:fixed;top:0;right:0;background:red;color:#fff;padding:2px 6px;z-index:9">테스트 데이터</div><div class="overlay center"><div class="modal" id="m" style="width:min(720px,calc(100% - 32px));padding:16px;background:#fff"><h2>📝 상담 기록</h2><div id="h"></div></div></div>
<script>const esc=s=>String(s==null?"":s);${src.slice(i, j)};h.innerHTML=wishFields({wish_date:"2026-12-30",wish_time:"14:30",wish_people:2,wish_menu:"아로마 90분",wish_notify:true});</script></body></html>`);
  const o = await pg.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, t: document.querySelector('[data-wish="time"]').value, r: [...document.querySelectorAll(".wish-f input")].map(e => Math.round(e.getBoundingClientRect().width)) }));
  const ok = o.sw <= o.iw + 1 && o.t === "14:30" && o.r.every(x => x >= 60); console.log(ok ? "OK  " : "FAIL", w, JSON.stringify(o)); if (!ok) fail++;
  if (w !== 320) await pg.screenshot({ path: path.join(capDir, `wish-time-${w}.png`) }); await pg.close();
}
await b.close(); process.exit(fail ? 1 : 0);

// 관리자 업체 고르기(admin-shopsel.js) 시험 — 진짜 관리자 CSS + 진짜 부품 + 가짜/공개 업체 목록 (테스트 데이터)
// 사용: PW_DIR=<playwright-core 가 있는 폴더> SHOPS_JSON=<업체 JSON> node tools/shopsel-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path"; import http from "http";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const ROOT = process.cwd(), capDir = path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const css = fs.readFileSync("admin.html", "utf8").split("<style>")[1].split("</style>")[0];
const live = JSON.parse(fs.readFileSync(process.env.SHOPS_JSON, "utf8")).map(r => r.data || r);
const VI = ["Xuân Trường Spa", "Hương Sen Spa", "Ánh Dương Beauty", "Trường An Massage", "Đà Nẵng Nail House"];
const shops = [...live.slice(0, 110).map(s => ({ id: s.id, city: s.city, name: s.name })),
  { id: "xt-truong", city: "danang", name: { ko: "쑤언쯔엉 스파", en: "Xuan Truong Spa", vi: VI[0] } },
  { id: "wel-spa", city: "danang", name: { ko: "웰스파", en: "Well Spa", vi: "Well Spa" } },
  { id: "wel-house", city: "nhatrang", name: { ko: "웰니스 하우스", en: "Wellness House", vi: VI[1] } }];
const cityKo = { danang: "다낭", nhatrang: "나트랑", hanoi: "하노이", hcm: "호치민" };
const opt = s => `<option value="${s.id}">${String((s.name && s.name.ko) || s.id).replace(/</g, "")} · ${cityKo[s.city] || s.city || ""}</option>`;
const page = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>
<script>const CITIES=[{id:"danang",name:{ko:"다낭",en:"Da Nang",vi:"Đà Nẵng"}},{id:"nhatrang",name:{ko:"나트랑",en:"Nha Trang",vi:"Nha Trang"}},{id:"hanoi",name:{ko:"하노이",en:"Hanoi",vi:"Hà Nội"}},{id:"hcm",name:{ko:"호치민",en:"Ho Chi Minh",vi:"Hồ Chí Minh"}}];
const shops=${JSON.stringify(shops)};</script>
<div class="overlay center"><div class="modal" style="max-width:520px;width:100%;padding:20px;background:#fff;border-radius:14px;max-height:90vh;overflow:auto"><h3 style="margin:0 0 12px">예약 직접 등록 (테스트 데이터)</h3>
<div class="two"><label class="f"><span>업체 <em>*</em></span><select id="nShop" data-ss>${shops.map(opt).join("")}<option value="__other">＋ 목록에 없는 업체 (이름 직접 입력)</option></select></label>
<label class="f"><span>메뉴</span><select id="nMenu"><option>—</option></select></label></div>
<label class="f"><span>필터 (빈 값 있음)</span><select id="fS" data-ss><option value="">모든 업체</option><option value="a">하나만</option></select></label>
</div></div>
<script>window.__ch=[];document.getElementById("nShop").addEventListener("change",function(e){window.__ch.push(e.target.value);document.getElementById("nMenu").innerHTML="<option>"+e.target.value+" 메뉴</option>"});</script>
<script src="/admin-shopsel.js"></script></body></html>`;
const srv = http.createServer((q, r) => { if (q.url.startsWith("/admin-shopsel.js")) { r.setHeader("content-type", "text/javascript"); return r.end(fs.readFileSync("admin-shopsel.js")); } r.setHeader("content-type", "text/html; charset=utf-8"); r.end(page); }).listen(0);
const base = "http://localhost:" + srv.address().port;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const label = pg => pg.evaluate(() => { const d = document.createElement("div"); d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;top:0;left:0;z-index:999999;background:#d00;color:#fff;font:700 13px sans-serif;padding:2px 8px"; document.body.append(d); });
const rowsTxt = pg => pg.$$eval(".ss-pop .ss-row", e => e.map(x => x.innerText.replace(/\s+/g, " ")));
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500, isMobile: w < 500 }); const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(String(e)));
  await pg.goto(base); await pg.waitForSelector(".ss-btn"); await label(pg); const T = w + "px ";
  R(T + "native select 숨김 · 버튼 2개", await pg.$eval("#nShop", e => getComputedStyle(e).display === "none") && (await pg.$$(".ss-btn")).length === 2);
  let t0 = Date.now(); await pg.click(".ss-wrap .ss-btn"); await pg.waitForSelector(".ss-pop .ss-in"); const tOpen = Date.now() - t0;
  const n0 = (await rowsTxt(pg)).length; R(T + "열기 빠름 (옵션 " + (shops.length + 1) + "곳)", tOpen < 400 && n0 > 100, tOpen + "ms rows=" + n0);
  R(T + "입력칸 16px 이상 · 화면 안", (await pg.$eval(".ss-in", e => parseFloat(getComputedStyle(e).fontSize))) >= 16 && await pg.$eval(".ss-pop", (e, vw) => { const r = e.getBoundingClientRect(); return r.left >= 0 && r.right <= vw; }, w));
  const type = async s => { await pg.fill(".ss-in", ""); const t = Date.now(); await pg.type(".ss-in", s, { delay: 0 }); return Date.now() - t; };
  let ms = await type("웰"); let r1 = await rowsTxt(pg); R(T + "'웰' → 웰 포함만 · 굵게 표시", r1.length > 0 && r1.every(x => /웰/.test(x)) && (await pg.$$(".ss-pop .ss-t b")).length > 0, r1.slice(0, 3).join(" | ") + " " + ms + "ms");
  await pg.screenshot({ path: path.join(capDir, `shopsel-${w}-wel.png`) });
  await type("xuan"); r1 = await rowsTxt(pg); R(T + "'xuan' → 베트남어 성조 무시로 찾음", r1.some(x => /Xuan Truong|쑤언/.test(x)) && r1.length < 30, r1.slice(0, 3).join(" | "));
  await pg.screenshot({ path: path.join(capDir, `shopsel-${w}-xuan.png`) });
  await type("ㅇㅅㅍ"); r1 = await rowsTxt(pg); R(T + "초성 ㅇㅅㅍ → 웰스파 찾음", r1.some(x => /웰스파/.test(x) || /웰/.test(x)), r1.slice(0, 4).join(" | "));
  await type("DANANG"); r1 = await rowsTxt(pg); R(T + "도시 DANANG (대소문자 무시)", r1.length > 5, String(r1.length));
  await type("다 낭"); r1 = await rowsTxt(pg); R(T + "띄어쓰기 무시 '다 낭'", r1.length > 5, String(r1.length));
  await type("wel-house"); r1 = await rowsTxt(pg); R(T + "업체 ID 로 찾기", r1.some(x => /웰니스 하우스/.test(x)), r1[0]);
  await type("zzzzqq"); const none = await pg.$eval(".ss-pop .ss-list", e => e.innerText); R(T + "결과 없음 문구", /찾는 업체가 없어요/.test(none));
  await pg.screenshot({ path: path.join(capDir, `shopsel-${w}-none.png`) });
  await type("웰스파"); await pg.keyboard.press("ArrowDown"); await pg.keyboard.press("ArrowUp"); const want = await pg.$eval(".ss-row.cur", e => e.dataset.v); await pg.keyboard.press("Enter"); await pg.waitForTimeout(100);
  R(T + "Enter 선택 → 닫힘 · 값 · change · 메뉴 칸 이어서 바뀜", !!want && await pg.$eval("#nShop", e => e.value) === want && !(await pg.$(".ss-pop")) && (await pg.evaluate(() => window.__ch)).includes(want) && (await pg.$eval("#nMenu", e => e.innerText)).includes(want + " 메뉴"), want + " " + await pg.$eval(".ss-lab", e => e.textContent));
  await pg.click(".ss-wrap .ss-btn"); await pg.waitForSelector(".ss-pop"); const head = await pg.$eval(".ss-list", e => e.innerText);
  R(T + "최근 고른 업체가 맨 위", /최근에 고른 업체/.test(head) && /웰스파/.test(head.split("전체")[0]));
  await pg.keyboard.press("Escape"); R(T + "Esc 로 닫힘", !(await pg.$(".ss-pop")));
  await pg.evaluate(() => { document.getElementById("nShop").value = "xt-truong"; }); R(T + "코드가 value 를 바꾸면 글자도 따라감", /쑤언쯔엉/.test(await pg.$eval(".ss-lab", e => e.textContent)));
  const rec = await pg.evaluate(() => localStorage.getItem("ud_ss_recent")); R(T + "최근 목록은 업체 ID 만 저장", /^\["[a-z0-9_-]+"/.test(rec) && !/스파/.test(rec), rec);
  await pg.click(".ss-wrap .ss-btn"); await pg.waitForSelector(".ss-in"); await pg.fill(".ss-in", "");
  const cdp = await ctx.newCDPSession(pg); await pg.focus(".ss-in"); await cdp.send("Input.imeSetComposition", { text: "ㅇ", selectionStart: 1, selectionEnd: 1 }); await pg.waitForTimeout(80);
  const comp = await pg.evaluate(() => ({ v: document.querySelector(".ss-in").value, open: !!document.querySelector(".ss-pop") }));
  await cdp.send("Input.insertText", { text: "웰" }); await pg.waitForTimeout(100);
  const after = await pg.evaluate(() => ({ v: document.querySelector(".ss-in").value, rows: [...document.querySelectorAll(".ss-row .ss-t")].map(x => x.innerText) }));
  R(T + "한글 조합 중에도 입력칸 유지 · 확정 뒤 걸러짐", comp.open && after.v === "웰" && after.rows.length > 0 && after.rows.every(x => /웰/.test(x)), JSON.stringify(comp) + " → " + after.v + " " + after.rows.length);
  await pg.keyboard.press("Escape");
  R(T + "옆으로 안 넘쳐요", await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  R(T + "스크립트 오류 없음", errs.length === 0, errs.join("|"));
  await ctx.close();
}
srv.close(); await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

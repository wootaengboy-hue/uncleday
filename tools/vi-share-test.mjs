// 베트남어 공유 개선 시험 — PW_DIR=<playwright-core 폴더> node tools/vi-share-test.mjs (가짜 데이터 없이 정적 업체 페이지 + 막은 DB)
import path from "node:path";
import { b, base, R, capDir, finish } from "./hsj-test-lib.mjs";
async function open(w, loc, url, pre) {
  const ctx = await b.newContext({ viewport: { width: w, height: 844 }, locale: loc, hasTouch: w < 500, permissions: ["clipboard-read", "clipboard-write"] }); const pg = await ctx.newPage(); const errs = [];
  pg.on("pageerror", x => errs.push(String(x)));
  await pg.route(/supabase|googleapis|gstatic/, r => r.abort());
  if (pre) await pg.addInitScript(pre);
  await pg.goto(base + url, { waitUntil: "load" }); await pg.waitForTimeout(1200); return { ctx, pg, errs };
}
const L = pg => pg.evaluate(() => document.documentElement.lang);
{ const { ctx, pg } = await open(390, "vi-VN", "/s/dahan-spa/"); R("v1", "베트남어 브라우저 · 저장된 선택 없음 → 베트남어로 자동 전환", (await L(pg)) === "vi"); await ctx.close(); }
{ const { ctx, pg } = await open(390, "vi-VN", "/s/dahan-spa/", () => localStorage.setItem("lang", "ko")); R("v2", "직접 고른 언어(한국어)는 그대로", (await L(pg)) === "ko"); await ctx.close(); }
{ const { ctx, pg } = await open(390, "en-US", "/s/dahan-spa/"); R("v3", "영어 브라우저(구글 로봇 같은) · 저장 없음 → 한국어 그대로", (await L(pg)) === "ko"); await ctx.close(); }
{ const { ctx, pg } = await open(390, "vi-VN", "/s/dahan-spa/"); const t = await pg.evaluate(() => document.body.innerText); R("v4", "베트남어로 자동 전환된 한국어 페이지에는 언어 안내 띠가 안 떠요", !/Trang này bằng tiếng Hàn/.test(t)); await ctx.close(); }
{ const { ctx, pg } = await open(390, "vi-VN", "/en/s/dahan-spa/", () => localStorage.removeItem("lang")); const t = await pg.evaluate(() => document.body.innerText.slice(0, 400)); const hasBar = /Xem trang này bằng tiếng Việt|Xem trang này bằng tiếng Anh/.test(t); R("v5", "영어 페이지를 연 베트남어 브라우저에 베트남어 안내 띠(베트남어 글)", hasBar, t.slice(0, 120).replace(/\n/g, " ")); await ctx.close(); }
// 공유 버튼
for (const w of [320, 390]) { const { ctx, pg, errs } = await open(w, "ko-KR", "/s/dahan-spa/");
  await pg.click("#shareBtn"); await pg.waitForSelector("#shareLangs .chip");
  const o = await pg.evaluate(() => { const p = document.getElementById("shareLangs"), r = p.getBoundingClientRect(); return { n: p.querySelectorAll(".chip").length, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, right: Math.round(r.right), minH: Math.min(...[...p.querySelectorAll(".chip")].map(c => c.getBoundingClientRect().height)), t: p.querySelector("small").textContent }; });
  R("s" + w + "a", `공유 언어 칩 13개 · 옆 넘침 없음 · 높이 40px 이상 (${w}px)`, o.n === 13 && o.sw <= o.cw && o.right <= o.cw && o.minH >= 40, JSON.stringify(o));
  const urls = {}; for (const l of ["ko", "en", "vi", "ja", "zh-TW"]) { await pg.click(`#shareLangs [data-l="${l}"]`); await pg.waitForTimeout(150); urls[l] = await pg.evaluate(() => navigator.clipboard.readText()); }
  const ok = urls.ko.endsWith("/s/dahan-spa/") && urls.en.endsWith("/en/s/dahan-spa/") && urls.vi.endsWith("/vi/s/dahan-spa/") && urls.ja.endsWith("/s/dahan-spa/?lang=ja") && urls["zh-TW"].endsWith("?lang=zh-TW");
  R("s" + w + "b", "고른 언어의 주소가 복사돼요 (ko · en · vi · ja · zh-TW)", ok, JSON.stringify(urls));
  if (w === 390) { await pg.evaluate(() => { const d = document.createElement("div"); d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;top:0;left:0;z-index:99999;background:#d00;color:#fff;font:700 13px sans-serif;padding:2px 8px"; document.body.appendChild(d); document.getElementById("shareLangs").scrollIntoView({ block: "center" }); }); await pg.screenshot({ path: path.join(capDir, "share-langs-390.png") }); }
  await pg.click("#shareBtn"); R("s" + w + "c", "다시 누르면 접혀요", await pg.evaluate(() => document.getElementById("shareLangs").hidden)); R("s" + w + "d", "오류 없음", errs.length === 0, errs.join()); await ctx.close(); }
// 13개 언어 화면에서 안내 문구가 넘치지 않음
const bad = [];
for (const w of [320, 390]) for (const l of ["ko","en","vi","ja","zh","zh-TW","ru","fr","de","es","hi","th","id"]) { const { ctx, pg } = await open(w, "ko-KR", `/s/dahan-spa/?lang=${l}`); await pg.click("#shareBtn");
  const o = await pg.evaluate(() => { const p = document.getElementById("shareLangs"); const t = p.querySelector("small"); return { sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, o: t.scrollWidth > t.clientWidth + 1, txt: t.textContent }; });
  if (o.sw > o.cw || o.o || /^shareLang$/.test(o.txt)) bad.push(l + "@" + w + " " + JSON.stringify(o)); await ctx.close(); }
R("s13", "13개 언어 × 320 · 390 안내 문구 넘침 없음", bad.length === 0, bad.join(" | "));
await finish();

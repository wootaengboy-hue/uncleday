// booking.html 결제 금액 확인 상자 시험 — 가짜 DB 응답(테스트 데이터)으로 흐름 · 문구 · 넘침 확인 (390 · 320 · 1440 · vi ko en)
import { createRequire } from "module"; import http from "http"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const root = process.cwd(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); try { s.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : f.endsWith(".webp") ? "image/webp" : f.endsWith(".woff2") ? "font/woff2" : f.endsWith(".png") ? "image/png" : "text/html"); s.end(fs.readFileSync(f)); } catch { s.statusCode = 404; s.end(); } });
await new Promise(r => srv.listen(0, r)); const base = "http://127.0.0.1:" + srv.address().port;

const TK = "t".repeat(40);
const BK = { code: "UD-TEST-1", status: "visited", shop: { name: { ko: "테스트 마사지", en: "Test Massage", vi: "Tiệm Test" } }, visit_date: "2026-12-20", visit_time: "15:00", people: 2, menu_name: "발 마사지", customer_visit_at: new Date().toISOString() };
async function run(vp, lang, ask, fn) {
  const calls = []; const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
  const c = await b.newContext({ viewport: vp, locale: lang === "ko" ? "ko-KR" : "en-US" }); const p = await c.newPage();
  await p.addInitScript(l => { try { localStorage.setItem("ud_lang", l); localStorage.setItem("lang", l); } catch (e) {} }, lang);
  await p.route(/supabase\.co|\/rest\/v1\//, async rt => { const u = rt.request().url(); const fnn = (u.match(/rpc\/(\w+)/) || [])[1]; let body = {}; try { body = JSON.parse(rt.request().postData() || "{}"); } catch (e) {}
    calls.push(fnn + ":" + JSON.stringify(body)); let out = {};
    if (fnn === "booking_for_customer") out = BK; else if (fnn === "settle_cust_get") out = ask ? { ask: true, amount: 160000 } : { ask: false }; else if (fnn === "settle_cust_answer") out = { ok: true }; else if (fnn === "booking_visit_state") out = { test: false }; else if (fnn === "customer_history") out = { list: [] };
    await rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(out), headers: { "access-control-allow-origin": "*" } }); });
  await p.goto(base + "/booking.html?lang=" + lang + "#" + TK); await p.waitForSelector(".voucher"); await p.waitForTimeout(500);
  const res = await fn(p, calls); await b.close(); return res;
}
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
for (const [vp, nm] of [[{ width: 390, height: 800 }, "390"], [{ width: 320, height: 700 }, "320"], [{ width: 1440, height: 900 }, "1440"]]) for (const lang of ["ko", "en", "vi", "th", "de", "hi", "ru", "ja"]) {
  await run(vp, lang, true, async (p, calls) => {
    R(`상자 보임 ${nm} ${lang}`, !!(await p.$("#scBox:not([hidden]) #scYes")) && (await p.innerText("#scBox")).includes("160,000"));
    R(`옆 넘침 없음 ${nm} ${lang}`, (await overflow(p)) <= 0);
    const bs = await p.$$eval("#scBox .big-btn", a => a.map(e => e.getBoundingClientRect().height).filter(h => h > 0)); R(`버튼 높이 44px 이상 ${nm} ${lang}`, bs.every(h => h >= 44), bs.join());
    if (lang === "ko" && nm === "390") await p.screenshot({ path: "작업물/캡처/booking-sc-390-ko.png" });
    await p.click("#scYes"); await p.waitForSelector(".sc-thanks");
    R(`[맞아요] → settle_cust_answer(same) ${nm} ${lang}`, calls.some(c => c.startsWith("settle_cust_answer") && c.includes('"p_same":true')));
  });
}
await run({ width: 390, height: 800 }, "ko", true, async (p, calls) => {
  await p.click("#scNo"); R("금액이 달라요 → 입력 칸", await p.$eval("#scForm", e => !e.hidden));
  await p.click("#scSend"); R("금액 비면 안 보냄", !calls.some(c => c.startsWith("settle_cust_answer")));
  await p.fill("#scAmtIn", "120000"); R("천 단위 쉼표", (await p.inputValue("#scAmtIn")) === "120,000");
  await p.click("#scSend"); await p.waitForSelector(".sc-thanks");
  R("금액 보냄: p_same false · 120000", calls.some(c => c.startsWith("settle_cust_answer") && c.includes('"p_same":false') && c.includes("120000")));
});
await run({ width: 390, height: 800 }, "ko", false, async p => { R("묻지 않으면 상자 숨김", !!(await p.$("#scBox[hidden]"))); });
srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 300)); process.exit(fail ? 1 : 0);

// settle.html 시험 — 가짜 DB 응답(테스트 데이터)으로 흐름 · 문구 · 넘침 확인 (390 · 320 · 1440 · vi ko en)
import { createRequire } from "module"; import http from "http"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const root = process.cwd(); let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const srv = http.createServer((q, s) => { const f = path.join(root, decodeURIComponent(q.url.split("?")[0])); try { s.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : "text/html"); s.end(fs.readFileSync(f)); } catch { s.statusCode = 404; s.end(); } });
await new Promise(r => srv.listen(0, r)); const base = "http://127.0.0.1:" + srv.address().port;
const KEY = "c".repeat(64);
const SHOT = "작업물/캡처";
fs.mkdirSync(SHOT, { recursive: true });
const view = (o = {}) => ({ ok: true, code: "UD-TEST-1", shop_name: { ko: "테스트 마사지", vi: "Tiệm Test", en: "Test Massage" }, visit_date: "2026-12-20", visit_time: "15:00", people: 2,
  menu_name: "발 마사지", menu_min: 60, items: null, menu: { name: { ko: "발 마사지", vi: "Massage chân", en: "Foot massage" } }, guest: "김**", state: "requested", editable: true,
  expected_amount: 300000, expected_src: "menu", shop_amount: null, shop_reason: null, final_amount: null, ...o });
async function run(viewObj, vp, lang, fn) {
  const calls = []; const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
  const c = await b.newContext({ viewport: vp, locale: lang === "ko" ? "ko-KR" : lang === "en" ? "en-US" : "vi-VN" }); const p = await c.newPage();
  const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.route("**/rest/v1/rpc/**", async rt => { const fnn = rt.request().url().split("/rpc/")[1]; const body = JSON.parse(rt.request().postData() || "{}"); calls.push([fnn, body]);
    let out = { ok: true }; if (fnn === "settle_view") out = viewObj; else if (fnn === "settle_submit") out = body.p_amount > 5e8 ? { ok: false, err: "amount" } : { ok: true, state: "agreed", amount: body.p_amount }; else if (fnn === "settle_no_visit") out = { ok: true, state: "no_visit" };
    await rt.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify(out) }); });
  await p.goto(base + "/settle.html#" + KEY); await p.waitForSelector("#root .card, #root .center"); await p.waitForTimeout(150);
  const res = await fn(p, calls, errs); await b.close(); return res;
}
const overflow = p => p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
for (const [vp, name] of [[{ width: 390, height: 800 }, "390"], [{ width: 320, height: 700 }, "320"], [{ width: 1440, height: 900 }, "1440"]]) for (const lang of ["vi", "ko", "en"]) {
  await run(view(), vp, lang, async (p, calls, errs) => {
    const txt = await p.innerText("#root");
    R(`${name}/${lang} 손님 연락처 · 메모 칸 없음 · 예약 정보 보임`, !/010|@|메모 내용/.test(txt) && txt.includes("UD-TEST-1") && txt.includes("300,000 ₫"));
    R(`${name}/${lang} 옆 넘침 없음`, (await overflow(p)) <= 0);
    R(`${name}/${lang} 시간 약속 문구 없음`, !/(1분|24\/7|선착순|곧 |몇 분|ngay lập tức|within \d+ min)/i.test(txt));
    R(`${name}/${lang} 큰 버튼 19px 800`, await p.$eval("#bSame", e => { const s = getComputedStyle(e); return s.fontSize === "19px" && s.fontWeight === "800" && e.getBoundingClientRect().height >= 44; }));
    R(`${name}/${lang} 스크립트 오류 없음`, errs.length === 0, errs.join());
    if (lang === "ko" && name === "390") await p.screenshot({ path: `${SHOT}/settle-390-ko.png` });
  });
}
// 흐름
await run(view(), { width: 390, height: 800 }, "ko", async (p, calls) => {
  await p.click("#bSame"); await p.waitForSelector(".ok");
  const c = calls.find(x => x[0] === "settle_submit");
  R("[맞아요] → 예상 금액 그대로 보냄 · 열쇠 전달", c && c[1].p_amount === 300000 && c[1].p_key === KEY && c[1].p_reason === null);
  R("보냄 화면 + 다시 고치기", (await p.innerText("#root")).includes("보냈어요") && !!(await p.$("#bEdit")));
  await p.click("#bEdit"); await p.click("#bOther");
  await p.fill("#fAmt", "250000"); R("금액 칸 천 단위 쉼표", (await p.inputValue("#fAmt")) === "250,000");
  R("낮은 금액 → 이유 칸 보임", await p.$eval("#wReason", e => !e.hidden));
  await p.click("#bSend"); R("이유 없이 보내기 막힘", (await p.innerText("#err")).includes("이유") && calls.filter(x => x[0] === "settle_submit").length === 1);
  await p.selectOption("#fReason", "discount"); await p.fill("#fNote", "10% 할인"); await p.click("#bSend"); await p.waitForSelector(".ok");
  const c2 = calls.filter(x => x[0] === "settle_submit")[1][1]; R("금액 · 이유 · 메모 전달", c2.p_amount === 250000 && c2.p_reason === "discount" && c2.p_note === "10% 할인");
  await p.reload(); await p.waitForSelector(".card"); R("새로고침해도 열쇠 유지(주소의 #)", (await p.url()).endsWith("#" + KEY));
});
await run(view(), { width: 390, height: 800 }, "vi", async (p, calls) => {
  await p.click("#bNoV"); await p.waitForSelector("#bNo"); await p.click("#bNo"); await p.waitForSelector(".ok");
  R("방문 안 했어요 → settle_no_visit", calls.some(x => x[0] === "settle_no_visit") && !calls.some(x => x[0] === "settle_submit"));
});
// 가격표가 없는 업체(피부관리 등): 금액 입력 칸이 바로 보임
await run(view({ expected_amount: null, expected_src: null }), { width: 390, height: 800 }, "en", async (p, calls) => {
  R("예상 금액이 없으면 입력 칸이 바로", !(await p.$("#bSame")) && await p.$eval("#box", e => !e.hidden));
  await p.fill("#fAmt", "420000"); await p.click("#bSend"); await p.waitForSelector(".ok");
  R("이유 없이도 보냄", calls.find(x => x[0] === "settle_submit")[1].p_amount === 420000);
});
// 이미 확정 · 잘못된 열쇠
await run(view({ state: "confirmed", editable: false, final_amount: 250000 }), { width: 390, height: 800 }, "ko", async p => {
  R("확정된 건은 고칠 수 없음", (await p.innerText("#root")).includes("250,000 ₫") && !(await p.$("#bSame")) && !(await p.$("#bSend")));
});
await run({ ok: false }, { width: 390, height: 800 }, "ko", async p => {
  const t = await p.innerText("#root"); R("잘못된 · 만료 링크 → 같은 안내 하나", t.includes("링크를 열 수 없어요") && !t.includes("UD-"));
});
srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 300)); process.exit(fail ? 1 : 0);

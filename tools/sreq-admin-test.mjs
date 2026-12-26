// admin-sreq.js 시험 — 가짜 DB · 가짜 예약(테스트 데이터)으로 목록 · 확정 · 안내 문구 · 건별 정산 줄 바꾸기 확인 (390 · 1440)
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const js = fs.readFileSync("admin-sreq.js", "utf8");
const page = (missing) => `<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1"><style>body{font:14px system-ui}.overlay{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center}.modal{background:#fff;padding:16px;border-radius:12px;max-width:560px}.each-row{border:1px solid #ccc;margin:6px 0;padding:8px}</style>
<div id="tab-settle"><h2>정산</h2><div class="each-list"><div class="each-row"><div class="each-main">pend</div><div class="each-act"><button data-eok="b2">✅ 입금 확인</button></div></div>
<div class="each-row"><div class="each-main">old</div><div class="each-act"><button data-eok="b9">✅ 입금 확인</button></div></div></div></div>
<script>
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const vnd = n => n == null ? "-" : "₫" + Math.round(+n).toLocaleString("en-US"); const dt = t => String(t).slice(5, 16);
window.CALLS = []; window.TOASTS = []; window.COPIED = [];
const toast = m => TOASTS.push(m); const copy = (t) => COPIED.push(t);
const BOOKINGS = [{ id: "b1", shop_id: "s1", code: "UD-1", visit_date: "2026-12-20", visit_time: "15:00", menu_name: "발 마사지", people: 2, status: "visited" },
  { id: "b2", shop_id: "s1", code: "UD-2", visit_date: "2026-12-21", visit_time: "11:00", menu_name: "페이셜", people: 1, status: "visited" },
  { id: "b5", shop_id: "s1", code: "UD-5", visit_date: "2026-12-10", visit_time: "10:00", menu_name: "바디", people: 1, status: "visited", commission: 32000 },
  { id: "b6", shop_id: "s1", code: "UD-6", visit_date: "2026-12-11", visit_time: "10:00", menu_name: "바디", people: 1, status: "visited", commission: 20000 },
  { id: "b3", shop_id: "s1", code: "UD-3", visit_date: "2026-12-22", visit_time: "11:00", menu_name: "바디", people: 1, status: "visited" }];
const TEST_BK = []; const shops = [{ id: "s1", name: { ko: "시험 마사지" } }]; const shopById = id => shops.find(s => s.id === id); const shopName = b => "시험 마사지";
function openBooking(id) { CALLS.push(["open", id]); } async function loadBookings() { CALLS.push(["loadBookings"]); } function drawSettle() { CALLS.push(["drawSettle"]); }
function confirmBox(m, yes) { CALLS.push(["confirm", m]); yes(); }
const REQ = [
 { id: "r1", booking_id: "b1", shop_id: "s1", state: "amended", flags: ["lower_fixed", "cust_diff"], cust_state: "diff", cust_amount: 200000, expected_amount: 300000, expected_src: "menu", shop_amount: 250000, shop_reason: "discount", shop_note: "10% 할인", notify_state: "sent", requested_at: "2026-12-20T10:00:00Z" },
 { id: "r2", booking_id: "b2", shop_id: "s1", state: "requested", flags: [], expected_amount: null, expected_src: null, shop_amount: null, notify_state: "no_zalo", requested_at: "2026-12-21T10:00:00Z" },
 { id: "r3", booking_id: "b3", shop_id: "s1", state: "disputed", flags: ["cust_visited", "shop_no_visit"], expected_amount: 100000, expected_src: "ref", shop_amount: null, notify_state: "failed", requested_at: "2026-12-22T10:00:00Z" },
 { id: "r5", booking_id: "b5", shop_id: "s1", state: "confirmed", flags: [], final_amount: 160000, pay_state: "asked", pay_asked_at: new Date(Date.now() - 9 * 864e5).toISOString(), requested_at: "2026-12-10T10:00:00Z" },
 { id: "r6", booking_id: "b6", shop_id: "s1", state: "confirmed", flags: [], final_amount: 100000, pay_state: "shop_paid", pay_asked_at: new Date(Date.now() - 1 * 864e5).toISOString(), shop_paid_at: new Date().toISOString(), requested_at: "2026-12-11T10:00:00Z" },
 { id: "r4", booking_id: "b4", shop_id: "s1", state: "confirmed", flags: [], requested_at: "2026-12-01T10:00:00Z" }];
const q = t => ({ select() { return this; }, order() { return this; }, eq() { return this; }, limit() { return Promise.resolve(${missing} ? { data: null, error: { code: "42P01", message: "relation does not exist" } } : { data: t === "booking_settle_req" ? REQ : [], error: null }); },
  then(f) { return Promise.resolve({ data: t === "booking_settle_hist" ? [{ at: "2026-12-20T10:00:00Z", actor: "시스템", action: "created", old_amount: null, new_amount: 300000 }] : [], error: null }).then(f); } });
const sb = { from: q, rpc: async (fn, a) => { CALLS.push([fn, a]); if (fn === "settle_link") return { data: { token: "d".repeat(64), req: a.p_booking }, error: null }; return { data: { ok: true }, error: null }; } };
</script><script>${js}</script>`;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
for (const [w, h] of [[390, 800], [1440, 900]]) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } }); const p = await ctx.newPage(); const errs = []; p.on("pageerror", e => errs.push(e.message));
  await p.setContent(page(false)); await p.evaluate(() => sreqMount()); await p.waitForSelector("#sreqBox .each-row");
  const rows = await p.$$eval("#sreqBox .each-row", e => e.map(x => x.innerText));
  R(`${w} 확인할 건 3건 + 입금 대기 2건(확정은 빠짐) · 의견 충돌 · 이상 신호 먼저`, rows.length === 5 && rows[0].includes("의견이 달라요") && rows[1].includes("금액 입력됨"), rows.map(x => x.slice(0, 12)).join("|"));
  R(`${w} 이상 신호 · 예상/입력 금액 · Zalo 상태 표시`, rows[1].includes("가격표보다 낮아요") && rows[1].includes("₫300,000") && rows[1].includes("₫250,000") && rows[1].includes("Zalo 로 보냄") && rows[0].includes("Zalo 실패 · 직접 안내 필요") && rows[2].includes("직접 안내 필요"));
  R(`${w} 옆 넘침 없음`, (await p.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)) <= 0);
  R(`${w} 건별 정산 줄: 확인 대기 예약만 입금 확인 버튼이 바뀜`, await p.$eval("[data-eok=b2]", e => false).catch(() => true) && !!(await p.$("[data-eok=b9]")));
  await p.click("[data-sq-ok=r1]"); await p.waitForTimeout(100);
  let c = await p.evaluate(() => CALLS); const conf = c.find(x => x[0] === "settle_confirm");
  R(`${w} 이상 신호 있는 건은 확인 창을 한 번 거치고 업체 금액으로 확정`, c.some(x => x[0] === "confirm" && /이상 신호/.test(x[1])) && conf && conf[1].p_req === "r1" && conf[1].p_amount === null);
  await p.evaluate(() => sreqMount()); await p.waitForSelector("#sreqBox .each-row");
  await p.click("[data-sq-fix=r2]"); await p.fill("#sqAmt", "420000"); R(`${w} 금액 칸 쉼표`, (await p.inputValue("#sqAmt")) === "420,000"); await p.fill("#sqNote", "통화 확인"); await p.click(".modal [data-yes]"); await p.waitForTimeout(100);
  c = await p.evaluate(() => CALLS); const f = c.filter(x => x[0] === "settle_confirm")[1];
  R(`${w} 고쳐서 확정 → 금액 · 메모 전달`, f && f[1].p_req === "r2" && f[1].p_amount === 420000 && f[1].p_note === "통화 확인");
  await p.evaluate(() => sreqMount()); await p.waitForSelector("#sreqBox .each-row");
  await p.click("[data-sq-link=r2]"); await p.waitForSelector(".modal pre");
  const txt = await p.innerText(".modal pre"); const cop = await p.evaluate(() => COPIED);
  R(`${w} 안내 문구: 링크 · 베트남어+한국어 · 연락처 없음 · 시간 약속 없음`, txt.includes("https://www.uncleday.com/settle.html#" + "d".repeat(64)) && txt.includes("Xác nhận số tiền") && txt.includes("엉클데이") && !/010|@|\+84|1분|24\/7|선착순/.test(txt) && cop.length >= 1);
  await p.click(".modal [data-no]");
  await p.click("[data-sq-hist=r1]"); await p.waitForSelector(".modal table"); R(`${w} 이력 창`, (await p.innerText(".modal")).includes("요청 만듦")); await p.click(".modal [data-no]");
  await p.click("[data-sq-void=r3]"); await p.waitForTimeout(100); R(`${w} 접기 → settle_void`, (await p.evaluate(() => CALLS)).some(x => x[0] === "settle_void" && x[1].p_req === "r3"));
  { const pr = await p.$$eval("#sreqBox .each-row", e => e.map(x => x.innerText)); const pay = pr.filter(x => x.includes("입금")).join("|");
    R(`${w} 손님 답 칩 · cust_diff 라벨`, pr.some(x => x.includes("₫200,000 라고 답함") && x.includes("손님이 다른 금액이라고 답했어요")));
    R(`${w} 입금 대기: 수수료 · 9일 · 업체가 알림`, pay.includes("₫32,000") && pay.includes("9일") && pay.includes("아직 입금 확인이 없어요") && pay.includes("업체가 입금했다고 알렸어요") && pay.includes("₫20,000"));
    await p.click("[data-sq-plink=r5]"); await p.waitForSelector(".modal pre"); const pt = await p.innerText(".modal pre");
    R(`${w} 입금 안내 문구: 수수료 · 링크 · 연락처 · 계좌 없음 · 시간 약속 없음`, pt.includes("Hoa hồng: 32,000 ₫") && pt.includes("settle.html#" + "d".repeat(64)) && pt.includes("Đã chuyển khoản") && !/010|@|STK|Số tài khoản|1분|24\/7|선착순/.test(pt)); await p.click(".modal [data-no]");
    await p.click("[data-sq-paid=r5]"); await p.waitForTimeout(150); const so = await p.evaluate(() => CALLS.find(c => c[0] === "settle_one"));
    R(`${w} [입금 확인] → settle_one(예약)`, so && so[1].p_booking === "b5"); }
  R(`${w} 스크립트 오류 없음`, errs.length === 0, errs.join());
  if (w === 390) await p.screenshot({ path: "작업물/캡처/sreq-admin-390.png", fullPage: true });
  await ctx.close();
}
// 표가 아직 없을 때(universe139 실행 전)
const ctx = await b.newContext({ viewport: { width: 390, height: 800 } }); const p = await ctx.newPage(); await p.setContent(page(true)); await p.evaluate(() => sreqMount()); await p.waitForFunction(() => /universe139/.test(document.getElementById("sreqBox").innerText));
R("SQL 실행 전에는 안내 한 줄만", true); await ctx.close();
await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 300)); process.exit(fail ? 1 : 0);

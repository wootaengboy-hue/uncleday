// 예약관리 도구 줄 · 위쪽 카드 3개 시험 — 진짜 admin.html + 가짜 Supabase 응답(테스트 데이터)
// 사용: PW_DIR=<playwright-core 폴더> SHOPS_JSON=<업체 JSON> node tools/resv-toolbar-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path"; import http from "http";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const ROOT = process.cwd(), capDir = path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const SU = "https://miftvdayembakwtvckxk.supabase.co";
const live = JSON.parse(fs.readFileSync(process.env.SHOPS_JSON, "utf8")).map(r => r.data || r).slice(0, 12);
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const add = n => new Date(Date.parse(today + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const mk = (i, o) => ({ id: "b" + i, code: "UD" + String(1000 + i), customer_id: "c" + i, customer_name: o.n, contact: "테스트-0000", status: o.s || "confirmed", visit_date: o.d, visit_time: o.t || "14:00", people: o.p || 2, shop_id: live[o.sh || 0].id, shop_name: live[o.sh || 0].name.ko, menu_name: "테스트 메뉴", unit_price: 300000, list_price: 600000, created_at: new Date(Date.now() - i * 36e5).toISOString(), customer_token: "tok" + i, source: "kakao", lang: "ko", commission_rate: 10, ...(o.x || {}) });
const days = n => new Date(Date.now() - n * 864e5).toISOString();
const bookings = [];
// 오래된 방문 완료 70건(60~200일 전) · 최근 방문 완료 10건 · 확정(앞으로) 20건 · 취소 15건(오래됨) · 요청(문의중) 15건
for (let k = 0; k < 70; k++) bookings.push({ ...mk(100 + k, { n: "예전 손님" + k, d: add(-60 - k), s: "visited" }), created_at: days(60 + k) });
for (let k = 0; k < 10; k++) bookings.push({ ...mk(200 + k, { n: "최근 손님" + k, d: add(-3 - k), s: "visited" }), created_at: days(3 + k) });
for (let k = 0; k < 20; k++) bookings.push({ ...mk(300 + k, { n: "확정 손님" + k, d: add(1 + k), s: "confirmed" }), created_at: days(1 + k / 4) });
for (let k = 0; k < 15; k++) bookings.push({ ...mk(400 + k, { n: "취소 손님" + k, d: add(-90 - k), s: "cancelled" }), created_at: days(90 + k) });
for (let k = 0; k < 15; k++) bookings.push({ ...mk(500 + k, { n: "요청 손님" + k, d: add(5 + k), s: "requested" }), created_at: days(k / 3) });
const custs = [1, 2, 3].map(i => ({ id: "q" + i, key: "chat:q" + i, name: "문의 손님" + i, contact: "테스트-" + i, lang: "ko", last_at: new Date().toISOString(), created_at: new Date().toISOString() }));
const logs = [1, 2, 3].map(i => ({ id: i, customer_id: "q" + i, kind: "crm", status: "inquiry", at: new Date(Date.now() - i * 36e5).toISOString(), thread_id: null, inquiry_id: null, booking_id: null, body: "CRM 반영 · 문의 중", reason: null }));
const tabs = { shops: live.map(s => ({ id: s.id, data: s, published: true, verified: !!s.verified, sort_idx: 0 })), bookings, customers: custs, customer_logs: logs };
const exp = Math.floor(Date.now() / 1000) + 86400 * 30;
const session = { access_token: "x.y.z", refresh_token: "r", token_type: "bearer", expires_in: 3600 * 24 * 30, expires_at: exp, user: { id: "u1", email: "test@example.com", aud: "authenticated", app_metadata: {}, user_metadata: { pw_set: true } } };
const srv = http.createServer((q, r) => { const p = decodeURIComponent(q.url.split("?")[0]); const f = path.join(ROOT, p === "/" ? "admin.html" : p);
  fs.readFile(f, (e, d) => { if (e) { r.statusCode = 404; return r.end(); } r.setHeader("content-type", f.endsWith(".js") ? "text/javascript" : f.endsWith(".css") ? "text/css" : f.endsWith(".html") ? "text/html" : "application/octet-stream"); r.end(d); }); }).listen(0);
await new Promise(r => srv.on("listening", r)); const base = "http://localhost:" + srv.address().port;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const label = pg => pg.evaluate(() => { const d = document.createElement("div"); d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;top:0;right:0;background:#d00;color:#fff;padding:2px 8px;z-index:99999;font:700 12px sans-serif"; document.body.appendChild(d); });
async function open(w, h, mobile) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: !!mobile, hasTouch: !!mobile, deviceScaleFactor: 1 });
  await ctx.addInitScript(s => { localStorage.setItem("sb-miftvdayembakwtvckxk-auth-token", JSON.stringify(s)); localStorage.setItem("ud_kpi_open", "1"); }, session);
  await ctx.route(SU + "/**", async rt => { const u = new URL(rt.request().url()), m = rt.request().method(), hdr = { "access-control-allow-origin": "*", "content-type": "application/json", "content-range": "0-0/*" };
    if (m === "OPTIONS") return rt.fulfill({ status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods": "*" } });
    const p = u.pathname;
    if (p.startsWith("/auth/v1/user")) return rt.fulfill({ headers: hdr, body: JSON.stringify(session.user) });
    if (p.startsWith("/rest/v1/rpc/")) { const fn = p.split("/").pop(); const v = fn === "claim_admin" ? true : fn === "my_role" ? "full" : fn === "is_admin" ? true : null; return rt.fulfill({ headers: hdr, body: JSON.stringify(v) }); }
    if (p.startsWith("/rest/v1/")) { const t = p.split("/").pop(); const rows = tabs[t] || []; const one = /object/.test(rt.request().headers()["accept"] || ""); return rt.fulfill({ headers: hdr, body: JSON.stringify(one ? rows[0] || null : rows) }); }
    return rt.fulfill({ headers: hdr, body: "{}" }); });
  await ctx.route(/(googletagmanager|google-analytics|fonts\.g|cdn\.jsdelivr)/, rt => rt.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.goto(base + "/admin.html#bk"); await pg.waitForSelector("#tab-bk .rv-tools", { timeout: 20000 }).catch(() => { });
  await pg.waitForTimeout(800); return { pg, ctx, errs };
}

const rows = pg => pg.evaluate(() => document.querySelectorAll("#tab-bk .rv-tbl tbody tr").length);
for (const [w, h, mob] of [[1440, 900, false], [390, 844, true]]) {
  const { pg, ctx, errs } = await open(w, h, mob);
  await pg.waitForSelector("#tab-bk .pager", { timeout: 15000 }).catch(() => {}); await label(pg);
  const info = () => pg.evaluate(() => (document.querySelector("#tab-bk .pager .pg-info") || {}).textContent || "");
  R(w + " 쪽 나누기 표시", !!(await pg.$("#tab-bk .pager")), await info());
  R(w + " 기본 한 쪽 20줄", (await rows(pg)) === 20, String(await rows(pg)));
  // 기본: 최근 30일 + 진행 중. 취소 15 + 예전 완료 70 은 숨김 → 최근 10 + 확정 20 + 요청 15 = 45
  const t0 = await info(); R(w + " 기본 기간: 진행 중 + 최근 30일만 = 45건", /45건 중/.test(t0), t0);
  R(w + " 숨긴 기록 안내 + 전체 기간 버튼", await pg.evaluate(() => /오래된 기록/.test(document.querySelector("#tab-bk").textContent) && !!document.getElementById("rvAllOn")));
  await pg.evaluate(() => document.querySelector("#tab-bk .pager [data-rvpg='2']") ? 0 : 0);
  await pg.click("#tab-bk .pager [aria-label='다음 쪽']"); await pg.waitForTimeout(200);
  R(w + " 다음 쪽: 21-40", /21-40/.test(await info()), await info());
  await pg.click("#tab-bk .pager [aria-label='다음 쪽']"); await pg.waitForTimeout(200);
  R(w + " 마지막 쪽 5줄 · 다음 막힘", (await rows(pg)) === 5 && await pg.evaluate(() => document.querySelector("#tab-bk .pager [aria-label='다음 쪽']").disabled), String(await rows(pg)));
  await pg.selectOption("#tab-bk .rv-per", "50"); await pg.waitForTimeout(250);
  R(w + " 50개 보기 → 1쪽 45줄", (await rows(pg)) === 45 && /1 \/ 1쪽/.test(await pg.evaluate(() => document.querySelector("#tab-bk .pager .pg-nav").textContent)));
  R(w + " 선택한 개수 이 브라우저에 기억", await pg.evaluate(() => localStorage.getItem("ud_resv_per") === "50"));
  await pg.click("#rvAllOn"); await pg.waitForTimeout(250);
  const t1 = await info(); R(w + " 전체 기간: 115건 (취소 15건은 기존 규칙대로 숨김)", /115건 중/.test(t1), t1);
  R(w + " 전체 기간 안내 + 되돌리기 버튼", !!(await pg.$("#rvAllOff")));
  await pg.selectOption("#tab-bk .rv-per", "100"); await pg.waitForTimeout(250);
  R(w + " 100개 보기: 100줄 + 2쪽", (await rows(pg)) === 100 && /1 \/ 2쪽/.test(await pg.evaluate(() => document.querySelector("#tab-bk .pager .pg-nav").textContent)));
  await pg.fill("#bkQ", "예전 손님3"); await pg.waitForTimeout(600);
  const t2 = await info(); R(w + " 검색하면 기간 제한 없이 찾음(예전 손님3x 11건) · 1쪽으로", /11건 중/.test(t2), t2);
  await pg.fill("#bkQ", ""); await pg.waitForTimeout(600);
  await pg.click("#rvAllOff"); await pg.waitForTimeout(250);
  R(w + " 최근 30일로 되돌리면 다시 45건", /45건 중/.test(await info()), await info());
  R(w + " 옆으로 안 밀림", await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await pg.evaluate(() => document.documentElement.scrollWidth + "/" + innerWidth));
  // 이 쪽 전부 고르기는 이 쪽 줄만
  await pg.selectOption("#tab-bk .rv-per", "20"); await pg.waitForTimeout(250);
  await pg.evaluate(() => { const g = document.getElementById("rvSelTg"); if (g && g.getAttribute("aria-expanded") !== "true") g.click(); });
  await pg.click("#rvSelAll"); const n1 = await pg.evaluate(() => document.querySelectorAll("#tab-bk [data-rsel]:checked").length);
  R(w + " 이 쪽 전부 고르기 = 20줄", n1 === 20, String(n1));
  await pg.screenshot({ path: path.join(capDir, `resv-pager-${w}.png`) });
  R(w + " 화면 오류 없음", !errs.length, errs.join("|"));
  await ctx.close();
}
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

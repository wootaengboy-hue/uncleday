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
const bookings = [];
const mins = n => new Date(Date.now() - n * 6e4 * 30).toISOString();
const threads = [], messages = [];
for (let k = 0; k < 130; k++) { const id = "th" + String(1000 + k); threads.push({ id, name: "문의 손님" + k, contact: "연락-" + k, lang: "ko", created_at: mins(k), last_at: mins(k), last_from: "guest", status: "open", page: "", token: "t" + k, kind: "guest", shop_id: null, booking_id: null, guest_seen_at: null, admin_seen_at: null });
  messages.push({ id: 5000 + k, thread_id: id, sender: "guest", author: "손님", body: "문의 내용 " + k, created_at: mins(k), tr: null, orig: null, deleted_at: null }); }
const custs = [1, 2, 3].map(i => ({ id: "q" + i, key: "chat:q" + i, name: "문의 손님" + i, contact: "테스트-" + i, lang: "ko", last_at: new Date().toISOString(), created_at: new Date().toISOString() }));
const logs = [1, 2, 3].map(i => ({ id: i, customer_id: "q" + i, kind: "crm", status: "inquiry", at: new Date(Date.now() - i * 36e5).toISOString(), thread_id: null, inquiry_id: null, booking_id: null, body: "CRM 반영 · 문의 중", reason: null }));
const tabs = { shops: live.map(s => ({ id: s.id, data: s, published: true, verified: !!s.verified, sort_idx: 0 })), bookings, customers: [], customer_logs: [], chat_threads: threads, chat_messages: messages };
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
  await pg.goto(base + "/admin.html#crm"); await pg.waitForSelector(".inq-list", { timeout: 20000 }).catch(() => { });
  await pg.waitForTimeout(800); return { pg, ctx, errs };
}

const rows = pg => pg.evaluate(() => document.querySelectorAll(".inq-list .inq-row").length);
for (const [w, h, mob] of [[1440, 900, false], [390, 844, true]]) {
  const { pg, ctx, errs } = await open(w, h, mob);
  await pg.waitForSelector(".inq-list .inq-row", { timeout: 15000 }).catch(() => {}); await label(pg);
  const info = () => pg.evaluate(() => (document.querySelector(".pager .pg-info") || {}).textContent || "");
  R(w + " 쪽 나누기 표시", !!(await pg.$(".pager")), await info());
  R(w + " 기본 한 쪽 20줄", (await rows(pg)) === 20, String(await rows(pg)));
  R(w + " 전체 130건", /130건 중 1-20/.test(await info()), await info());
  await pg.click(".pager [aria-label='다음 쪽']"); await pg.waitForTimeout(500);
  R(w + " 다음 쪽 21-40", /21-40/.test(await info()), await info());
  await pg.selectOption(".inq-per", "100"); await pg.waitForTimeout(500);
  R(w + " 100개 보기: 100줄 · 1 / 2쪽", (await rows(pg)) === 100 && /1 \/ 2쪽/.test(await pg.evaluate(() => document.querySelector(".pager .pg-nav").textContent)), String(await rows(pg)));
  await pg.click(".pager [aria-label='마지막 쪽']"); await pg.waitForTimeout(500);
  R(w + " 마지막 쪽 30줄", (await rows(pg)) === 30, String(await rows(pg)));
  await pg.fill("#inqQ", "문의 손님12"); await pg.waitForTimeout(900);
  R(w + " 검색하면 1쪽으로 (12 · 120~129 = 11건)", /11건 중 1-11/.test(await info()), await info());
  R(w + " 옆으로 안 밀림", await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  R(w + " 선택값 기억", await pg.evaluate(() => localStorage.getItem("ud_inq_per") === "100"));
  await pg.screenshot({ path: path.join(capDir, `inq-pager-${w}.png`) });
  R(w + " 화면 오류 없음", !errs.length, errs.join("|"));
  await ctx.close();
}
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

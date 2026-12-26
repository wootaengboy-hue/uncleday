// 예약 상세 '손님에게 안내' 칸 정돈 시험 — 진짜 admin.html + 가짜 Supabase 응답(테스트 데이터)
// 사용: PW_DIR=<playwright-core 폴더> SHOPS_JSON=<업체 JSON> node tools/resv-toolbar-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path"; import http from "http";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const ROOT = process.cwd(), capDir = path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const SU = "https://miftvdayembakwtvckxk.supabase.co";
const live = JSON.parse(fs.readFileSync(process.env.SHOPS_JSON, "utf8")).map(r => r.data || r).slice(0, 12);
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const add = n => new Date(Date.parse(today + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const mk = (i, o) => ({ id: "b" + i, code: "UD" + String(1000 + i), customer_id: "c" + i, customer_name: o.n, contact: "010-0000-0000 (테스트)", status: o.s || "confirmed", visit_date: o.d, visit_time: o.t || "14:00", people: o.p || 2, shop_id: live[o.sh || 0].id, shop_name: live[o.sh || 0].name.ko, menu_name: "테스트 메뉴", unit_price: 300000, list_price: 600000, created_at: new Date(Date.now() - i * 36e5).toISOString(), customer_token: "tok" + i, source: "kakao", lang: "ko", commission_rate: 10, ...(o.x || {}) });
const its = n => Array.from({ length: n }, (_, i) => ({ menu: "테스트 메뉴 " + (i + 1), nm: { ko: "테스트 메뉴 " + (i + 1), en: "Test menu " + (i + 1), vi: "Menu thử " + (i + 1) }, min: 60, price: 300000, qty: 1 }));
const bookings0 = [mk(1, { n: "오늘 손님A", d: today, t: "10:00", sh: 0 }), mk(2, { n: "오늘 손님B", d: today, t: "15:30", p: 3, sh: 1 }), mk(3, { n: "내일 손님C", d: add(1), t: "11:00", sh: 2 }), mk(4, { n: "내일 손님D", d: add(1), t: "18:00", sh: 0 }),
  mk(5, { n: "모레 손님E", d: add(2), sh: 1 }), mk(6, { n: "취소 손님", d: today, s: "cancelled" }), mk(7, { n: "요청 손님", d: add(3), s: "requested" }), mk(8, { n: "취소요청 손님", d: add(4), x: { cancel_req_at: new Date().toISOString() } })];
bookings0.push(mk(20, { n: "짧은 문구 손님", d: add(2), t: "09:00", p: 1 }), mk(21, { n: "긴 문구 손님", d: add(2), t: "10:00", p: 6, x: { items: its(6), menu_name: "테스트 메뉴 1 외 5종", loc: { name: "테스트 2호점", address: "테스트시 테스트구 테스트로 123 (긴 주소를 넣어 줄바꿈을 확인해요)", map: "https://maps.example.com/x" } } }), mk(22, { n: "아주 긴 손님", d: add(2), t: "11:00", p: 12, x: { items: its(12), menu_name: "테스트 메뉴 1 외 11종" } }));
bookings0.push(mk(30, { n: "방문확인 손님", d: add(-1), t: "10:00", p: 2, sh: 0 }), mk(31, { n: "문구없음 손님", d: add(-1), t: "11:00", p: 2, sh: 1 }));
const bookings = bookings0;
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
    if (p.startsWith("/rest/v1/rpc/")) { const fn = p.split("/").pop(); let body = {}; try { body = JSON.parse(rt.request().postData() || "{}"); } catch (e) {} const v = fn === "claim_admin" ? true : fn === "my_role" ? "full" : fn === "is_admin" ? true : fn === "booking_visit_check" ? { b30: { state: "need", has_chat: false }, b31: { state: "need", has_chat: false } } : fn === "visit_check_text" ? (body.bid === "b31" ? null : "[테스트] 방문 확인 문구 " + body.bid) : null; return rt.fulfill({ headers: hdr, body: JSON.stringify(v) }); }
    if (p.startsWith("/rest/v1/")) { const t = p.split("/").pop(); const rows = tabs[t] || []; const one = /object/.test(rt.request().headers()["accept"] || ""); return rt.fulfill({ headers: hdr, body: JSON.stringify(one ? rows[0] || null : rows) }); }
    return rt.fulfill({ headers: hdr, body: "{}" }); });
  await ctx.route(/(googletagmanager|google-analytics|fonts\.g|cdn\.jsdelivr)/, rt => rt.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.goto(base + "/admin.html#bk"); await pg.waitForSelector("#tab-bk .rv-tools", { timeout: 20000 }).catch(() => { });
  await pg.waitForTimeout(800); return { pg, ctx, errs };
}


const grant = async (ctx) => ctx.grantPermissions(["clipboard-read", "clipboard-write"], { origin: base });
// 보이는 날짜 범위에 과거 예약이 들어오게 '전체' 기간
async function openList(ctxOpt) {
  const o = await open(1440, 900, false); const { pg, ctx } = o; await grant(ctx);
  await pg.evaluate(() => { bkF.from = ""; bkF.to = ""; bkF.q = ""; bkF.chip = ""; bkF.col = {}; drawBookings(); }); await pg.waitForTimeout(400);
  return o;
}
let o = await openList(); let pg = o.pg;
await pg.evaluate(() => loadVc && loadVc()); await pg.evaluate(() => drawBookings()); await pg.waitForTimeout(300);
const hasBtn = await pg.evaluate(() => document.querySelectorAll("[data-vccp]").length);
R("목록에 방문 확인 문구 복사 버튼", hasBtn >= 1, String(hasBtn));
// A) 정상 클립보드
await pg.evaluate(() => { window.__rowClicks = 0; document.querySelectorAll("tr.click").forEach(t => t.addEventListener("click", () => window.__rowClicks++)); });
await pg.click('[data-vccp="b30"]'); await pg.waitForTimeout(500);
let clip = await pg.evaluate(() => navigator.clipboard.readText().catch(e => "ERR " + e.message));
R("A 목록: 문구가 복사됨", clip === "[테스트] 방문 확인 문구 b30", clip);
R("A 목록: '복사했어요' 안내", /방문 확인 문구를 복사했어요/.test(await pg.evaluate(() => (document.querySelector(".toast") || {}).textContent || "")));
R("A 목록: 버튼 눌러도 행(상세)이 안 열림", (await pg.evaluate(() => window.__rowClicks)) === 0 && (await pg.locator("#bkDlg, .overlay .modal").count()) === 0);
// B) 클립보드 API 막힘 → 숨은 입력칸 복사
await pg.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: undefined, configurable: true }); window.__ex = 0; document.execCommand = c => { window.__ex++; return true; }; });
await pg.click('[data-vccp="b30"]'); await pg.waitForTimeout(400);
R("B 클립보드 API 없음 → execCommand 복사 + 안내", (await pg.evaluate(() => window.__ex)) >= 1 && /복사했어요/.test(await pg.evaluate(() => (document.querySelector(".toast") || {}).textContent || "")));
// C) 전부 막힘 → 창에 문구
await pg.evaluate(() => { document.execCommand = () => false; });
await pg.click('[data-vccp="b30"]'); await pg.waitForTimeout(400);
const box = await pg.evaluate(() => { const t = document.querySelector("#cpTa"); return t ? t.value : null; });
R("C 복사 불가 환경 → 문구를 창에 띄움", box === "[테스트] 방문 확인 문구 b30", String(box));
await pg.screenshot({ path: "작업물/캡처/copybox-1440.png" }); await pg.click("#cpTa ~ .btns [data-no]"); 
// D) 연락처 없는 예약 · 문구 없음(서버가 null) → 이유 안내
await pg.click('[data-vccp="b31"]'); await pg.waitForTimeout(400);
const dT = await pg.evaluate(() => [...document.querySelectorAll(".toast")].map(x => x.textContent).join("//")); R("D 문구가 비어 오면 이유 안내(창 안 띄움)", /문구를 만들지 못했어요/.test(dT) && (await pg.locator("#cpTa").count()) === 0, dT);
// E) 상세에서도 같은 버튼 · 같은 문구
await o.ctx.close(); o = await openList(); pg = o.pg; await pg.evaluate(() => loadVc && loadVc());
await pg.evaluate(() => openBooking("b30")); await pg.waitForTimeout(500);
R("E 상세에 방문 확인 상자 + 같은 버튼", (await pg.locator("#vcBox [data-vccp]").count()) === 1);
await pg.click('#vcBox [data-vccp]'); await pg.waitForTimeout(500);
clip = await pg.evaluate(() => navigator.clipboard.readText().catch(e => "ERR " + e.message));
R("E 상세: 같은 문구 복사", clip === "[테스트] 방문 확인 문구 b30", clip);
await pg.screenshot({ path: "작업물/캡처/vcbox-detail-1440.png" });
// F) 🧪 테스트 보관함 안의 예약도 같은 버튼이 눌림 (예전엔 BOOKINGS 에서만 찾아 아무 일도 안 일어났어요)
await pg.evaluate(() => document.querySelectorAll(".overlay").forEach(x => x.remove()));
await pg.evaluate(() => { const i = BOOKINGS.findIndex(x => x.id === "b30"); TEST_BK.push(BOOKINGS.splice(i, 1)[0]); bkF.chip = "test"; drawBookings(); }); await pg.waitForTimeout(400);
R("F 테스트 보관함에 방문 확인 문구 버튼", (await pg.locator('[data-vccp="b30"]').count()) === 1);
await pg.evaluate(() => navigator.clipboard.writeText("-")); await pg.click('[data-vccp="b30"]'); await pg.waitForTimeout(500);
R("F 테스트 보관함에서도 문구 복사", (await pg.evaluate(() => navigator.clipboard.readText())) === "[테스트] 방문 확인 문구 b30");
R("화면 오류 없음", o.errs.length === 0, o.errs.join("|").slice(0, 200));
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

// 예약 상세 '손님에게 안내' 칸 정돈 시험 — 진짜 admin.html + 가짜 Supabase 응답(테스트 데이터)
// 사용: PW_DIR=<playwright-core 폴더> SHOPS_JSON=<업체 JSON> node tools/resv-toolbar-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path"; import http from "http";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const ROOT = process.cwd(), capDir = path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const window_calls = [];
const SU = "https://miftvdayembakwtvckxk.supabase.co";
const live = JSON.parse(fs.readFileSync(process.env.SHOPS_JSON, "utf8")).map(r => r.data || r).slice(0, 12);
const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const add = n => new Date(Date.parse(today + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const mk = (i, o) => ({ id: "b" + i, code: "UD" + String(1000 + i), customer_id: "c" + i, customer_name: o.n, contact: "010-0000-0000 (테스트)", status: o.s || "confirmed", visit_date: o.d, visit_time: o.t || "14:00", people: o.p || 2, shop_id: live[o.sh || 0].id, shop_name: live[o.sh || 0].name.ko, menu_name: "테스트 메뉴", unit_price: 300000, list_price: 600000, created_at: new Date(Date.now() - i * 36e5).toISOString(), customer_token: "tok" + i, source: "kakao", lang: "ko", commission_rate: 10, ...(o.x || {}) });
const its = n => Array.from({ length: n }, (_, i) => ({ menu: "테스트 메뉴 " + (i + 1), nm: { ko: "테스트 메뉴 " + (i + 1), en: "Test menu " + (i + 1), vi: "Menu thử " + (i + 1) }, min: 60, price: 300000, qty: 1 }));
const bookings0 = [mk(1, { n: "오늘 손님A", d: today, t: "10:00", sh: 0 }), mk(2, { n: "오늘 손님B", d: today, t: "15:30", p: 3, sh: 1 }), mk(3, { n: "내일 손님C", d: add(1), t: "11:00", sh: 2 }), mk(4, { n: "내일 손님D", d: add(1), t: "18:00", sh: 0 }),
  mk(5, { n: "모레 손님E", d: add(2), sh: 1 }), mk(6, { n: "취소 손님", d: today, s: "cancelled" }), mk(7, { n: "요청 손님", d: add(3), s: "requested" }), mk(8, { n: "취소요청 손님", d: add(4), x: { cancel_req_at: new Date().toISOString() } })];
bookings0.push(mk(20, { n: "짧은 문구 손님", d: add(2), t: "09:00", p: 1 }), mk(21, { n: "긴 문구 손님", d: add(2), t: "10:00", p: 6, x: { items: its(6), menu_name: "테스트 메뉴 1 외 5종", loc: { name: "테스트 2호점", address: "테스트시 테스트구 테스트로 123 (긴 주소를 넣어 줄바꿈을 확인해요)", map: "https://maps.example.com/x" } } }), mk(22, { n: "아주 긴 손님", d: add(2), t: "11:00", p: 12, x: { items: its(12), menu_name: "테스트 메뉴 1 외 11종" } }));
const bookings = bookings0;
const custs = [1, 2, 3].map(i => ({ id: "q" + i, key: "chat:q" + i, name: "문의 손님" + i, contact: "테스트-" + i, lang: "ko", last_at: new Date().toISOString(), created_at: new Date().toISOString() }));
const logs = [1, 2, 3].map(i => ({ id: i, customer_id: "q" + i, kind: "crm", status: "inquiry", at: new Date(Date.now() - i * 36e5).toISOString(), thread_id: null, inquiry_id: null, booking_id: null, body: "CRM 반영 · 문의 중", reason: null }));
const N = 1598;
const big = Array.from({ length: N }, (_, i) => { const b0 = live[i % live.length]; const id = "t" + String(i).padStart(4, "0"); return { id, data: { ...b0, id }, published: i % 3 !== 0, sort: Math.floor(i / 7) }; });
const tabs = { shops: big, shop_private: big.map(x => ({ shop_id: x.id, notes: {}, commission_rate: 10, contract: {} })), shop_sources: big.slice(0, 1500).map(x => ({ shop_id: x.id, web: null, fb: null, other: {}, review: "none" })), bookings, customers: custs, customer_logs: logs };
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
    if (p.startsWith("/rest/v1/")) { const t = p.split("/").pop(); let rows = tabs[t] || []; const lim = +u.searchParams.get("limit") || 1000, off = +u.searchParams.get("offset") || 0; const ord = (u.searchParams.get("order") || "").split(","); if (ord.length) rows = [...rows].sort((a, b) => { for (const o of ord) { const [k, d] = o.split("."); if (!k) continue; const x = a[k] ?? a.id ?? a.shop_id, y = b[k] ?? b.id ?? b.shop_id; if (x !== y) return (x < y ? -1 : 1) * (d === "desc" ? -1 : 1); } return 0; }); window_calls.push(t + ":" + off + "+" + lim); rows = rows.slice(off, off + Math.min(lim, 1000)); const one = /object/.test(rt.request().headers()["accept"] || ""); return rt.fulfill({ headers: hdr, body: JSON.stringify(one ? rows[0] || null : rows) }); }
    return rt.fulfill({ headers: hdr, body: "{}" }); });
  await ctx.route(/(googletagmanager|google-analytics|fonts\.g|cdn\.jsdelivr)/, rt => rt.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.goto(base + "/admin.html#bk"); await pg.waitForSelector("#tab-bk .rv-tools", { timeout: 20000 }).catch(() => { });
  await pg.waitForTimeout(800); return { pg, ctx, errs };
}

const { pg, ctx, errs } = await open(1440, 900, false);
await pg.evaluate(() => loadShops());
const m = await pg.evaluate(() => ({ n: shops.length, uniq: new Set(shops.map(s => s.id)).size, priv: Object.keys(PRIV).length, first: shops[0].id, last: shops[shops.length - 1].id }));
R("업체 1,598곳 전부 불러옴", m.n === 1598 && m.uniq === 1598, JSON.stringify(m));
R("업체 수수료 정보(shop_private)도 전부", m.priv === 1598);
await pg.addScriptTag({ url: base + "/admin-verify.js" }).catch(() => {}); await pg.evaluate(() => { try { return vfLoad(); } catch (e) { return String(e); } });
R("검수용 shop_sources 1,500곳 전부", (await pg.evaluate(() => VF.src.length)) === 1500);
const calls = window_calls.filter(c => c.startsWith("shops:")); R("업체는 1,000줄 + 598줄로 이어 받음", calls.slice(-2).join() === "shops:0+1000,shops:1000+1000", calls.join());
const e2 = errs.filter(x => !/already been declared/.test(x)); R("화면 오류 없음", e2.length === 0, e2.join("|").slice(0, 200));
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

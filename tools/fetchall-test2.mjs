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
const gen = (n, f) => Array.from({ length: n }, (_, i) => f(i));
const iso = i => new Date(Date.UTC(2026, 0, 1) + i * 6e4).toISOString();
const bigBk = gen(2200, i => ({ ...bookings0[0], id: "bk" + String(i).padStart(5, "0"), code: "T" + i, created_at: new Date(Date.UTC(2026, 11, 5) + i * 6e4).toISOString() }));
const tabs = { shops: big, shop_private: big.map(x => ({ shop_id: x.id, notes: {}, commission_rate: 10, contract: {} })), shop_sources: big.slice(0, 1500).map(x => ({ shop_id: x.id, web: null, fb: null, other: {}, review: "none" })), bookings: bigBk, customers: gen(1500, i => ({ id: "c" + String(i).padStart(5, "0"), key: "k" + i, name: "테스트" + i, contact: "t" + i, lang: "ko", last_at: iso(i), created_at: iso(i) })),
  coupons: gen(1100, i => ({ id: "cp" + String(i).padStart(5, "0"), code: "C" + i, created_at: iso(i) })), customer_logs: gen(2500, i => ({ id: i + 1, customer_id: "c00001", kind: "crm", status: "inquiry", at: iso(i), body: "테스트" })),
  shop_media: gen(2300, i => ({ id: "m" + String(i).padStart(5, "0"), shop_id: "t0001", verdict: i % 3 ? "none" : "pass", created_at: iso(i), source: "field", work_url: "w" + i, orig_url: "o" + i })),
  chat_threads: gen(1300, i => ({ id: "th" + String(i).padStart(5, "0"), name: "손님", contact: "", lang: "ko", page: "", created_at: iso(i), last_at: iso(i), status: "open" })), inquiries: gen(1200, i => ({ id: "iq" + String(i).padStart(5, "0"), name: "손님", contact: "t", asked_at: iso(i), body: "테스트" })),
  tasks: gen(1100, i => ({ id: "tk" + String(i).padStart(5, "0"), title: "테스트", created_at: iso(i) })), leads: gen(1050, i => ({ id: "ld" + String(i).padStart(5, "0"), name: "테스트", updated_at: iso(i) })), notes: gen(1020, i => ({ id: "nt" + String(i).padStart(5, "0"), title: "t", updated_at: iso(i) })), comments: gen(1300, i => ({ id: "cm" + String(i).padStart(5, "0"), target_id: "tk00001" })) };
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
for (const f of ["admin-verify.js", "admin-work.js"]) await pg.addScriptTag({ url: base + "/" + f }).catch(() => {});
const rs = await pg.evaluate(async () => { const o = {};
  try { await loadBookings(); o.bk = new Set(BOOKINGS.concat(TEST_BK).map(b => b.id)).size; } catch (e) { o.bkErr = String(e); }
  try { await loadCrm(); o.cust = CUSTOMERS.length; o.cp = COUPONS.length; } catch (e) { o.crmErr = String(e); }
  try { VF.src = VF.src || []; await mqLoad(); o.media = MQ.list.length; o.mediaErr = MQ.err; } catch (e) { o.mqErr = String(e); }
  try { await loadWork(); o.tasks = TASKS.length; o.leads = LEADS.length; o.notes = (NOTES || []).length; o.cmt = Object.values(CMT_N).reduce((a, b) => a + b, 0); } catch (e) { o.workErr = String(e); }
  try { o.logs = (await resvLogs()).length; } catch (e) { o.logErr = String(e); }
  try { INQ.rows = null; INQ.days = 0; await loadInq(); o.inqRows = (INQ.rows || []).length; o.inqErr = INQ.err || ""; } catch (e) { o.inqE = String(e); }
  return o; });
console.log(JSON.stringify(rs));
R("예약 2,200건 전부", rs.bk === 2200, rs.bk + (rs.bkErr || ""));
R("손님 1,500 · 쿠폰 1,100", rs.cust === 1500 && rs.cp === 1100, rs.cust + "/" + rs.cp + (rs.crmErr || ""));
R("사진(shop_media) 2,300장 전부", rs.media === 2300, rs.media + (rs.mqErr || rs.mediaErr || ""));
R("낙서장 할 일 · 리드 · 메모 · 댓글 전부", rs.tasks === 1100 && rs.leads === 1050 && rs.notes === 1020 && rs.cmt === 1300, JSON.stringify([rs.tasks, rs.leads, rs.notes, rs.cmt, rs.workErr]));
R("고객 기록 2,500줄 전부", rs.logs === 2500, rs.logs + (rs.logErr || ""));
R("문의기록: 직접 입력 1,200건 전부", rs.inqRows === 1200, rs.inqRows + (rs.inqE || rs.inqErr));
const c = window_calls; R("이어 받기 호출(예: shop_media 0+1000, 1000+1000, 2000+1000)", c.filter(x => x.startsWith("shop_media:")).join() === "shop_media:0+1000,shop_media:1000+1000,shop_media:2000+1000", c.filter(x => x.startsWith("shop_media:")).join());
R("문의 대화(chat_threads)도 1,000줄씩 이어 받음", c.includes("chat_threads:0+1000") && c.includes("chat_threads:1000+1000"), c.filter(x => x.startsWith("chat_threads:")).join());
R("예약도 1,000줄씩 이어 받음(2,200건 = 3번)", ["bookings:0+1000", "bookings:1000+1000", "bookings:2000+1000"].every(x => c.includes(x)), c.filter(x => x.startsWith("bookings:")).join());
const e2 = errs.filter(x => !/already been declared/.test(x)); R("화면 오류 없음", e2.length === 0, e2.join("|").slice(0, 300));
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

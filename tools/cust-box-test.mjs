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
    if (p.startsWith("/rest/v1/rpc/")) { const fn = p.split("/").pop(); const v = fn === "claim_admin" ? true : fn === "my_role" ? "full" : fn === "is_admin" ? true : null; return rt.fulfill({ headers: hdr, body: JSON.stringify(v) }); }
    if (p.startsWith("/rest/v1/")) { const t = p.split("/").pop(); const rows = tabs[t] || []; const one = /object/.test(rt.request().headers()["accept"] || ""); return rt.fulfill({ headers: hdr, body: JSON.stringify(one ? rows[0] || null : rows) }); }
    return rt.fulfill({ headers: hdr, body: "{}" }); });
  await ctx.route(/(googletagmanager|google-analytics|fonts\.g|cdn\.jsdelivr)/, rt => rt.abort());
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.goto(base + "/admin.html#bk"); await pg.waitForSelector("#tab-bk .rv-tools", { timeout: 20000 }).catch(() => { });
  await pg.waitForTimeout(800); return { pg, ctx, errs };
}

const { pg, ctx, errs } = await open(1440, 900, false);
for (const [w, h, mob] of [[1440, 900, false], [390, 844, true]]) {
  const c = w === 1440 ? { pg, ctx } : await open(w, h, mob); const P = c.pg;
  for (const [code, tag] of [["UD1020", "short"], ["UD1021", "long"], ["UD1022", "huge"]]) {
    await P.evaluate(() => document.querySelectorAll(".overlay").forEach(o => o.remove()));
    await P.evaluate(c2 => { const r = [...document.querySelectorAll("#tab-bk tbody tr[data-open]")].find(x => x.innerText.includes(c2)); r && r.click(); }, code);
    await P.waitForSelector("#custBox", { timeout: 8000 }).catch(() => {}); await P.waitForTimeout(400);
    const has = await P.$("#custBox"); R(w + " " + tag + " 칸이 그려짐", !!has); if (!has) continue;
    await P.evaluate(() => { const d = document.createElement("div"); d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;top:0;right:0;background:#d00;color:#fff;padding:2px 8px;z-index:99999;font:700 12px sans-serif"; document.body.appendChild(d); });
    const m = await P.evaluate(() => { const bx = document.querySelector("#custBox"), q = s => bx.querySelector(s), r = e => e.getBoundingClientRect(), pre = q("#custMsg"), ct = q(".cb-ct"), bt = q(".cb-btns"), h3 = q("h3");
      const btns = [...bt.children].map(e => ({ h: Math.round(r(e).height), w: Math.round(r(e).width), y: Math.round(r(e).y), col: getComputedStyle(e).color, bg: getComputedStyle(e).backgroundColor }));
      return { g1: Math.round(r(ct).top - r(h3).bottom), g2: Math.round(r(pre).top - r(ct).bottom), g3: Math.round(r(bt).top - r(pre).bottom), under: Math.round(r(bx).bottom - r(bt).bottom), preH: Math.round(r(pre).height), scroll: pre.scrollHeight > pre.clientHeight + 1, lines: Math.round(pre.scrollHeight / parseFloat(getComputedStyle(pre).lineHeight)), lh: getComputedStyle(pre).lineHeight, fs: getComputedStyle(pre).fontSize, txt: pre.textContent, ctTxt: ct.innerText.replace(/\s+/g, " "), btns, card: !!q("#toCust"), sw: document.documentElement.scrollWidth <= innerWidth + 1 }; });
    if (process.env.DBG) console.log(await P.evaluate(() => [...document.querySelector("#custBox").children].map(e => e.tagName + "." + e.className + "#" + e.id + " " + Math.round(e.getBoundingClientRect().top) + "-" + Math.round(e.getBoundingClientRect().bottom) + " mt" + getComputedStyle(e).marginTop + " mb" + getComputedStyle(e).marginBottom).join("\n")));
    console.log(w, tag, JSON.stringify({ ...m, txt: m.txt.length + "자", btns: m.btns.length }));
    R(w + " " + tag + " 간격 8~12px", [m.g1, m.g2, m.g3].every(x => x >= 8 && x <= 12) && m.under >= 8 && m.under <= 18, JSON.stringify([m.g1, m.g2, m.g3, m.under]));
    R(w + " " + tag + " 마지막 줄(엉클데이)이 문구에 있고 잘리지 않음", /엉클데이/.test(m.txt) && (m.lines > 22 ? m.scroll : m.lines <= 20 ? !m.scroll : true), JSON.stringify([m.scroll, m.lines]));
    R(w + " " + tag + " 줄 간격 1.5 · 글자 12.5px", m.lh === "18.75px" && m.fs === "12.5px", m.lh + " " + m.fs);
    R(w + " " + tag + " 버튼 44px 이상", m.btns.every(b => b.h >= 44), JSON.stringify(m.btns.map(b => b.h)));
    R(w + " " + tag + " 2순위 두 버튼 같은 폭 · 같은 줄 · 남색 글자 · 흰 바탕", m.btns[1].w === m.btns[2].w && m.btns[1].y === m.btns[2].y && m.btns[1].col === "rgb(15, 42, 68)" && m.btns[2].col === "rgb(15, 42, 68)" && m.btns[1].bg === "rgb(255, 255, 255)", JSON.stringify([m.btns[1], m.btns[2]]));
    R(w + " " + tag + " 1순위 초록 전체 폭", m.btns[0].w >= m.btns[1].w * 2 && /rgb\(1[0-9], ?9\d, ?6\d\)|rgb\(\d+, ?\d+, ?\d+\)/.test(m.btns[0].bg), m.btns[0].bg);
    R(w + " " + tag + " 연락처 줄 · 손님 카드 칩", /010-0000-0000/.test(m.ctTxt) && m.card, m.ctTxt);
    R(w + " " + tag + " 옆으로 안 밀림", m.sw);
    if (tag !== "huge") { await P.evaluate(() => document.querySelector("#custBox").scrollIntoView({ block: "center" })); await P.waitForTimeout(150); const el = await P.$("#custBox"); await el.screenshot({ path: path.join(capDir, `cust-box-${w}-${tag}.png`) }); }
  }
  await c.ctx.close();
}
R("화면 오류 없음", !errs.length, errs.join("|"));
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

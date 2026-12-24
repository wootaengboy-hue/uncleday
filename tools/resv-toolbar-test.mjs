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
const bookings = [mk(1, { n: "오늘 손님A", d: today, t: "10:00", sh: 0 }), mk(2, { n: "오늘 손님B", d: today, t: "15:30", p: 3, sh: 1 }), mk(3, { n: "내일 손님C", d: add(1), t: "11:00", sh: 2 }), mk(4, { n: "내일 손님D", d: add(1), t: "18:00", sh: 0 }),
  mk(5, { n: "모레 손님E", d: add(2), sh: 1 }), mk(6, { n: "취소 손님", d: today, s: "cancelled" }), mk(7, { n: "요청 손님", d: add(3), s: "requested" }), mk(8, { n: "취소요청 손님", d: add(4), x: { cancel_req_at: new Date().toISOString() } })];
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
for (const [w, h, mob] of [[1920, 1000, false], [1440, 900, false], [390, 844, true], [360, 800, true], [320, 700, true]]) {
  const { pg, ctx, errs } = await open(w, h, mob);
  const has = await pg.$("#tab-bk .rv-tools"); R(w + " 도구 줄이 그려짐", !!has); if (!has) { console.log(await pg.evaluate(() => document.body.innerText.slice(0, 300))); await ctx.close(); continue; }
  await label(pg);
  R(w + " 옆으로 안 밀림", await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), await pg.evaluate(() => document.documentElement.scrollWidth + "/" + innerWidth));
  const m = await pg.evaluate(() => { const r = s => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(), c = getComputedStyle(e); return { w: Math.round(b.width), h: Math.round(b.height), fs: parseFloat(c.fontSize), fw: c.fontWeight, x: Math.round(b.x), y: Math.round(b.y) }; };
    return { from: r("#bkFrom"), to: r("#bkTo"), dl: r(".rv-dl"), incl: r(".rv-inclx"), def: r("#bkSortDef"), nw: r("#bkNew"), ex: r("#bkExp"), q: r("#bkQ"), cards: [...document.querySelectorAll(".kpi-trio>.kpi")].map(e => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) }; }) }; });
  console.log(w, JSON.stringify(m));
  if (!mob) {
    R(w + " 날짜 칸 44px · 16px · 170px", m.from.h === 44 && m.from.fs === 16 && m.from.w === 170 && m.to.w === 170, JSON.stringify(m.from));
    R(w + " 방문일 글자 16px 굵게", m.dl.fs === 16 && +m.dl.fw >= 700);
    R(w + " 취소 · 종료 칩 16px 굵게 · 높이 44", m.incl.fs === 16 && +m.incl.fw >= 800 && m.incl.h === 44, JSON.stringify(m.incl));
    R(w + " 버튼 높이 44 (날짜 칸과 같음)", [m.def, m.nw, m.ex].every(x => x.h === 44));
    R(w + " 카드 3개 한 줄 · 같은 높이", m.cards.length === 3 && new Set(m.cards.map(c => c.y)).size === 1 && new Set(m.cards.map(c => c.h)).size === 1, JSON.stringify(m.cards));
  } else {
    R(w + " 검색 칸 전체 폭 · 44", m.q.h >= 44 && m.q.w >= w - 36, JSON.stringify(m.q));
    R(w + " 날짜 두 칸 반반 · 44 · 16px", m.from.h === 44 && m.from.fs >= 16 && Math.abs(m.from.w - m.to.w) <= 1, JSON.stringify([m.from, m.to]));
    R(w + " 취소 칩 + 기본 정렬 한 줄", Math.abs(m.incl.y - m.def.y) <= 2 && m.incl.h >= 44 && m.def.h >= 44);
    R(w + " 등록 · 엑셀 같은 폭 · 같은 높이", Math.abs(m.nw.w - m.ex.w) <= 1 && m.nw.h === m.ex.h && m.nw.h >= 44 && Math.abs(m.nw.y - m.ex.y) <= 1);
    const tg = await pg.evaluate(() => { const g = document.querySelector("#rvSelTg"), body = document.querySelector(".rv-selbody"); return { vis: !!g && g.offsetHeight >= 44, bodyHidden: !body || getComputedStyle(body).display === "none" }; });
    R(w + " 선택 도구는 접혀 있음", tg.vis && tg.bodyHidden, JSON.stringify(tg));
    await pg.click("#rvSelTg"); R(w + " 눌러야 펼쳐짐", await pg.evaluate(() => getComputedStyle(document.querySelector(".rv-selbody")).display !== "none")); await pg.click("#rvSelTg");
    await pg.evaluate(() => document.querySelector("[data-rsel]")?.click()); await pg.waitForTimeout(150);
    R(w + " 고른 건이 있으면 자동 펼침", await pg.evaluate(() => getComputedStyle(document.querySelector(".rv-selbody")).display !== "none")); await pg.evaluate(() => { const c = document.querySelector("[data-rsel]"); if (c && c.checked) c.click(); });
    const th = await pg.evaluate(() => [...document.querySelectorAll("thead th")].filter(t => getComputedStyle(t).display !== "none" && t.querySelector(".fn-btn")).map(t => { const b = t.getBoundingClientRect(), f = t.querySelector(".fn-btn").getBoundingClientRect(), s = t.querySelector(".rv-sortb"); return { w: Math.round(b.width), h: Math.round(b.height), fs: parseFloat(getComputedStyle(t).fontSize), fnRight: Math.round(b.right - f.right), sort: !!s }; }));
    R(w + " 필터 칩: 높이 44 · 14px · 필터 아이콘 오른쪽 같은 자리", th.length >= 4 && th.every(x => x.h === 44 && x.fs === 14 && x.fnRight === th[0].fnRight) && new Set(th.map(x => x.w)).size <= 2, JSON.stringify(th));
  }
  R(w + " 화면 오류 없음", !errs.length, errs.join("|"));
  await pg.evaluate(() => document.querySelector(".rv-tools")?.scrollIntoView({ block: "start" })); await pg.evaluate(() => window.scrollBy(0, -60));
  await pg.screenshot({ path: path.join(capDir, `resv-toolbar-${w}.png`) });
  if (!mob) { await pg.evaluate(() => document.querySelector(".kpi-trio")?.scrollIntoView({ block: "center" })); await pg.screenshot({ path: path.join(capDir, `resv-trio-${w}.png`) }); }
  if (w === 1440) {
    const g = async sel => { await pg.click(sel); await pg.waitForTimeout(300); return pg.evaluate(() => ({ rows: [...document.querySelectorAll("#tab-bk tbody tr")].length, txt: document.querySelector("#tab-bk tbody")?.innerText.slice(0, 300) || "", from: document.querySelector("#bkFrom")?.value, to: document.querySelector("#bkTo")?.value })); };
    const t = await pg.evaluate(() => [...document.querySelectorAll(".kpi-vis .kt")].map(e => e.innerText.replace(/\s+/g, " ")));
    R("오늘 · 내일 방문 예정 4건 시간순", t.length === 4 && /오늘 10:00/.test(t[0]) && /오늘 15:30/.test(t[1]) && /내일 11:00/.test(t[2]), JSON.stringify(t));
    R("취소 · 모레 · 요청 건은 방문 예정에 없음", !t.join().match(/취소|모레/));
    const v = await g(".kpi-vis .kt-btn"); R("방문 예정 줄 → 표가 그 날짜로", v.from === today && v.to === today && v.rows >= 1 && v.rows <= 3 && !/내일/.test(v.txt), JSON.stringify(v).slice(0, 200));
    const n = await pg.evaluate(() => [...document.querySelectorAll(".kpi-need .kt")].map(e => e.innerText.replace(/\s+/g, " ")));
    const nAsk = +(n[0].match(/(\d+)건/) || [])[1]; R("처리 필요: 문의중 · 예약 보류 0 · 취소 요청 1", nAsk >= 1 && /예약 보류 0건/.test(n[1]) && /취소 요청 1건/.test(n[2]), JSON.stringify(n));
    const a = await g('[data-rvgo="ask"]'); R("문의중 숫자 → 표가 문의중으로 (숫자와 같은 줄 수)", a.rows === nAsk && /문의중/.test(a.txt) && !a.from, JSON.stringify(a).slice(0, 160));
  }
  await ctx.close();
}
await b.close(); srv.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

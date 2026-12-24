// '진행 중인 혜택' 시험 — ① 실제 SQL(PGlite): 읽기 · 쓰기 규칙  ② 진짜 크롬: 업체 상세 상자 (390 · 320 · 1440 · 13개 언어)  ③ 관리자 칸(가짜 DB)
//   사용: PW_DIR=<pglite · playwright-core 폴더> node tools/benefits-test.mjs   (가짜 업체 · 가짜 혜택만 써요)
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
import { b, base, R, ROOT, capDir, finish } from "./hsj-test-lib.mjs";
const req = createRequire(path.join(process.env.PW_DIR, "x.js")); const { PGlite } = req("@electric-sql/pglite");
const vn = off => new Date(Date.now() + 7 * 36e5 + off * 864e5).toISOString().slice(0, 10);

// ───────────── ① SQL ─────────────
const db = new PGlite();
await db.exec(`
create role anon; create role authenticated; create role service_role;
create table shops (id text primary key, published boolean not null default true);
create function public.is_admin() returns boolean language sql stable as $$ select coalesce(current_setting('test.admin', true), '') = '1' $$;
grant select on shops to anon, authenticated;
insert into shops values ('pub', true), ('hid', false);
`);
await db.exec(fs.readFileSync(path.join(ROOT, "supabase/universe135.sql"), "utf8"));
await db.exec(fs.readFileSync(path.join(ROOT, "supabase/universe135.sql"), "utf8"));   // 두 번 실행해도 같아요
R("s0", "SQL 을 두 번 실행해도 오류 없음", true);
const ins = (shop, o = {}) => db.query(`insert into shop_benefits (shop_id, kind, title, summary, conditions, start_date, end_date, confirmed_on, hidden)
  values ($1, 'service', $2::jsonb, '{}', '{}', $3, $4, $5, $6) returning id`, [shop, JSON.stringify({ ko: o.t || "테스트 혜택" }), o.s || vn(-1), o.e || vn(5), o.c || vn(-1), !!o.h]);
const ids = {};
ids.ok = (await ins("pub")).rows[0].id; ids.today = (await ins("pub", { s: vn(0), e: vn(0), t: "오늘 끝" })).rows[0].id;
ids.past = (await ins("pub", { s: vn(-9), e: vn(-1), t: "어제 끝" })).rows[0].id; ids.fut = (await ins("pub", { s: vn(1), e: vn(9), t: "내일 시작" })).rows[0].id;
ids.hid = (await ins("pub", { h: true, t: "숨김" })).rows[0].id; ids.unp = (await ins("hid", { t: "비공개 업체" })).rows[0].id;
await db.query(`insert into shop_benefit_private values ($1, '근거 메모(관리자만)')`, [ids.ok]);
const as = async (role, admin, sql, p) => { await db.exec(`reset role; set test.admin = '${admin ? 1 : 0}'; set role ${role}`); try { return await db.query(sql, p); } finally { await db.exec("reset role"); } };
const seen = async (role, admin = false) => (await as(role, admin, "select title ->> 'ko' t from shop_benefits order by id")).rows.map(r => r.t);
const an = await seen("anon");
R("s1", "손님: 진행 중 + 오늘 끝나는 것만 읽혀요", an.join() === "테스트 혜택,오늘 끝", an.join());
R("s2", "손님: 지난 것 · 예정 · 숨김 · 비공개 업체는 안 읽혀요", !an.some(t => ["어제 끝", "내일 시작", "숨김", "비공개 업체"].includes(t)));
const au = await seen("authenticated");
R("s3", "로그인했지만 관리자가 아닌 사람도 같은 것만 읽어요", au.join() === an.join());
const ad = await seen("authenticated", true);
R("s4", "관리자는 전부 읽어요 (6개)", ad.length === 6, String(ad.length));
let e = null; try { await as("anon", false, "insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','event','{\"ko\":\"x\"}', current_date, current_date, current_date)"); } catch (x) { e = x; }
R("s5", "손님은 쓸 수 없어요 (권한 없음)", !!e, e && e.message);
e = null; let rr; try { rr = await as("authenticated", false, "insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','event','{\"ko\":\"x\"}', current_date, current_date, current_date)"); } catch (x) { e = x; }
R("s6", "관리자 아닌 로그인(현장 영업 포함)도 쓸 수 없어요 (행 규칙)", !!e, e && e.message);
rr = await as("authenticated", true, "insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','event','{\"ko\":\"관리자\"}', current_date, current_date, current_date) returning id");
R("s7", "관리자는 쓸 수 있어요", rr.rows.length === 1);
rr = await as("authenticated", false, "update shop_benefits set hidden = true where id = $1 returning id", [ids.ok]);
R("s8", "관리자 아니면 고칠 수 없어요 (0행)", rr.rows.length === 0);
rr = await as("anon", false, "select 1 from shop_benefit_private").catch(x => ({ err: x }));
R("s9", "근거 메모 표는 손님이 못 읽어요", !!rr.err);
rr = await as("authenticated", false, "select * from shop_benefit_private");
R("s10", "근거 메모 표는 관리자 아닌 로그인도 못 읽어요 (0행)", rr.rows.length === 0);
rr = await as("authenticated", true, "select evidence from shop_benefit_private");
R("s11", "관리자는 근거 메모를 읽어요", rr.rows.length === 1 && /근거/.test(rr.rows[0].evidence));
let chk = [];
for (const [name, q] of [["종료일이 시작일보다 빠름", `insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','event','{"ko":"a"}','2026-12-10','2026-12-09','2026-12-01')`],
  ["종료일 없음", `insert into shop_benefits (shop_id,kind,title,start_date,confirmed_on) values ('pub','event','{"ko":"a"}','2026-12-10','2026-12-01')`],
  ["확인일 없음", `insert into shop_benefits (shop_id,kind,title,start_date,end_date) values ('pub','event','{"ko":"a"}','2026-12-10','2026-12-11')`],
  ["종류가 이상함", `insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','x','{"ko":"a"}','2026-12-10','2026-12-11','2026-12-01')`],
  ["한국어 이름 없음", `insert into shop_benefits (shop_id,kind,title,start_date,end_date,confirmed_on) values ('pub','event','{"en":"a"}','2026-12-10','2026-12-11','2026-12-01')`]]) {
  let bad = false; try { await db.exec(q); } catch (x) { bad = true; } chk.push([name, bad]);
}
R("s12", "DB 가 잘못된 값을 막아요 (기간 거꾸로 · 종료일 · 확인일 · 종류 · 한국어 이름)", chk.every(c => c[1]), JSON.stringify(chk.filter(c => !c[1])));
// 베트남 날짜 경계: 어제(베트남) 종료는 안 보이고 오늘(베트남) 종료는 보여요 → s1 이 이미 확인. UTC 와 하루 다를 수 있는 시각에도 같은 계산.
const dbToday = (await db.query("select (now() at time zone 'Asia/Ho_Chi_Minh')::date::text d")).rows[0].d;
R("s13", "DB 의 베트남 오늘 날짜 = 화면 계산과 같아요", dbToday === vn(0), dbToday + " / " + vn(0));
await db.exec("delete from shops where id = 'pub'"); const left = (await db.query("select count(*)::int c from shop_benefits where shop_id = 'pub'")).rows[0].c;
R("s14", "업체를 지우면 혜택도 같이 지워져요", left === 0);

// ───────────── ② 업체 상세 화면 ─────────────
const BN = (t, k, s, c, d0, d1, conf) => ({ id: Math.floor(Math.random() * 1e6), kind: k, title: { ko: t, en: t + " (EN)", vi: t + " (VI)" }, summary: s ? { ko: s } : {}, conditions: c ? { ko: c } : {}, start_date: vn(d0), end_date: vn(d1), confirmed_on: vn(conf), sort: 0 });
const LIST = [BN("헤드 스파 10분 추가", "service", "마사지 90분 이상이면 헤드 스파를 10분 더해 드려요", "2명 이상 · 평일만", -2, 7, -1),
  BN("커플 패키지", "package", "마사지 + 발 관리를 묶은 구성", "", -1, 20, -1),
  BN("지난 쿠폰", "coupon", "이미 끝난 것", "", -30, -1, -30),
  BN("신규 손님 쿠폰", "coupon", "첫 방문 손님", "첫 방문", 0, 30, -2)];
const SHOT = ["", "uncleday-"].length; // (미사용)
async function open(w, h, lang, list, token) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: w < 500 }); const pg = await ctx.newPage(); const errs = [], reqs = [];
  pg.on("pageerror", x => errs.push(String(x))); pg.on("console", m => m.type() === "error" && !/Failed to load|net::|CORS/.test(m.text()) && errs.push(m.text()));
  await pg.route(/supabase\.co/, r => { const u = r.request().url();
    if (/shop_benefits/.test(u)) { reqs.push(u); return list === null ? r.fulfill({ status: 404, body: "{}" }) : r.fulfill({ contentType: "application/json", body: JSON.stringify(list) }); }
    return r.abort(); });
  await pg.route(/googleapis|gstatic|google\.com/, r => r.abort());
  if (token) await pg.addInitScript(t => { window.UD_TOKEN = t; }, token);
  await pg.addInitScript(l => { try { localStorage.setItem("uncleday-lang", l); localStorage.setItem("lang", l); } catch (e) {} }, lang);
  await pg.goto(base + "/?lang=" + lang + "#/shop/dahan-spa", { waitUntil: "load" });
  await pg.waitForSelector("#detail h2", { timeout: 8000 }); await pg.waitForTimeout(700);
  return { ctx, pg, errs, reqs };
}
const label = pg => pg.evaluate(() => { const d = document.createElement("div"); d.textContent = "테스트 데이터"; d.style.cssText = "position:fixed;top:0;left:0;z-index:99999;background:#d00;color:#fff;font:700 13px sans-serif;padding:2px 8px"; document.body.appendChild(d); });
const shot = async (pg, name) => { await label(pg); await pg.locator("#shopBenefits").scrollIntoViewIfNeeded().catch(() => {}); await pg.evaluate(() => window.scrollBy(0, -90)); await pg.waitForTimeout(150); await pg.screenshot({ path: path.join(capDir, name) }); };
{ const { ctx, pg, errs, reqs } = await open(390, 844, "ko", LIST);
  const info = await pg.evaluate(() => { const w = document.getElementById("shopBenefits"), c = [...w.querySelectorAll(".bn-card")], d = document.querySelector("#detail"), desc = [...d.querySelectorAll("h2")].find(h => h.nextElementSibling && h.nextElementSibling.tagName === "P");
    return { hidden: w.hidden, n: c.length, shown: c.filter(x => x.offsetParent).length, count: w.querySelector(".bn-count").textContent, title: w.querySelector(".bn-title").textContent, more: (w.querySelector(".bn-more") || {}).textContent,
      after: w.previousElementSibling && w.previousElementSibling.tagName, foot: w.querySelector(".bn-foot").textContent, note: (document.getElementById("bnNote") || {}).textContent, noteHidden: (document.getElementById("bnNote") || {}).hidden,
      txt: w.innerText, bg: getComputedStyle(w).backgroundColor, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, nameFs: getComputedStyle(w.querySelector(".bn-name")).fontSize, sumFs: getComputedStyle(w.querySelector(".bn-sum")).fontSize, condFs: getComputedStyle(w.querySelector(".bn-cond")).fontSize, footFs: getComputedStyle(w.querySelector(".bn-foot")).fontSize }; });
  R("u1", "상자가 보이고 제목 · 개수 배지(3)가 맞아요 (지난 것은 빠짐)", !info.hidden && /진행 중인 혜택/.test(info.title) && info.count === "3", info.count);
  R("u2", "처음에는 2장만 보이고 나머지는 '혜택 1개 더 보기'로 접혀 있어요", info.n === 3 && info.shown === 2 && /혜택 1개 더 보기/.test(info.more || ""), `${info.shown}/${info.n} ${info.more}`);
  R("u3", "지난 쿠폰은 화면에 없어요", !/지난 쿠폰/.test(info.txt));
  R("u4", "소개 바로 아래에 있어요 (앞 칸 = 소개 문단)", info.after === "P", info.after);
  R("u5", "글자 크기: 이름 16 · 설명 14 · 조건 13 · 아래 안내 12", info.nameFs === "16px" && info.sumFs === "14px" && info.condFs === "13px" && info.footFs === "12px", [info.nameFs, info.sumFs, info.condFs, info.footFs].join("/"));
  R("u6", "종류 · 기간 · 조건 · 업체 확인일 문구", /서비스 추가/.test(info.txt) && /까지/.test(info.txt) && /조건 · 2명 이상 · 평일만/.test(info.txt) && /업체 확인 .*예약 상담 때 한 번 더 확인해 드려요/.test(info.foot));
  R("u7", "가격표 아래 안내 문구가 보여요", /가격은 매장 가격 그대로예요/.test(info.note || "") && !info.noteHidden);
  R("u8", "배경이 연한 주황(#FFF0DC)", info.bg === "rgb(255, 240, 220)", info.bg);
  R("u9", "옆으로 넘치지 않아요", info.sw <= info.cw, `${info.sw}/${info.cw}`);
  R("u10", "혜택 요청은 '숨김 아닌 것'만 달라고 해요", reqs.length >= 1 && /hidden=eq\.false/.test(reqs[0]), reqs[0]);
  await shot(pg, "benefits-390-folded.png");
  await pg.click(".bn-more"); await pg.waitForTimeout(100);
  const op = await pg.evaluate(() => ({ shown: [...document.querySelectorAll("#shopBenefits .bn-card")].filter(x => x.offsetParent).length, btn: document.querySelector(".bn-more").textContent, ex: document.querySelector(".bn-more").getAttribute("aria-expanded") }));
  R("u11", "'더 보기'를 누르면 3장이 다 보이고 버튼이 '접기'로 바뀌어요", op.shown === 3 && op.btn === "접기" && op.ex === "true", JSON.stringify(op));
  await shot(pg, "benefits-390-open.png");
  // 가격 계산은 그대로: 카드 최저가 · 메뉴 가격이 혜택 때문에 안 바뀜
  const menu = await pg.evaluate(() => [...document.querySelectorAll("#menuList .price")].map(x => x.textContent.replace(/\s+/g, " ").trim()).slice(0, 3).join("|"));
  const ctx2 = await open(390, 844, "ko", []); const menu2 = await ctx2.pg.evaluate(() => [...document.querySelectorAll("#menuList .price")].map(x => x.textContent.replace(/\s+/g, " ").trim()).slice(0, 3).join("|"));
  R("u12", "혜택이 있어도 없어도 가격표 숫자가 똑같아요", menu && menu === menu2, menu + " / " + menu2);
  const none = await ctx2.pg.evaluate(() => ({ hid: document.getElementById("shopBenefits").hidden, note: document.getElementById("bnNote").hidden }));
  R("u13", "혜택이 없으면 상자도 가격 안내도 숨겨져요", none.hid && none.note);
  R("u14", "스크립트 오류 없음", errs.length === 0 && ctx2.errs.length === 0, errs.concat(ctx2.errs).join(" | "));
  await ctx2.ctx.close(); await ctx.close(); }
{ const { ctx, pg } = await open(390, 844, "ko", null); const h = await pg.evaluate(() => document.getElementById("shopBenefits").hidden);
  R("u15", "표가 아직 없어도(404) 상자만 안 보이고 화면은 정상", h); await ctx.close(); }
{ const { ctx, pg } = await open(390, 844, "ko", [BN("한 장만", "event", "", "", 0, 3, -1)]);
  const o = await pg.evaluate(() => ({ more: !!document.querySelector(".bn-more"), n: document.querySelectorAll("#shopBenefits .bn-card").length, c: document.querySelector(".bn-count").textContent }));
  R("u16", "혜택이 1~2개면 '더 보기' 버튼이 없어요", !o.more && o.n === 1 && o.c === "1"); await ctx.close(); }
{ const { ctx, pg } = await open(1440, 900, "ko", LIST);
  const o = await pg.evaluate(() => { const w = document.getElementById("shopBenefits").getBoundingClientRect(), d = document.querySelector("#detail").getBoundingClientRect(); return { w: Math.round(w.width), dw: Math.round(d.width), x: Math.round(w.left - d.left), sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
  R("u17", "PC(1440)에서 본문 폭 안에 있고 옆으로 안 넘쳐요", o.w <= o.dw + 1 && o.sw <= o.cw, JSON.stringify(o));
  await shot(pg, "benefits-1440.png"); await ctx.close(); }
// 13개 언어 × 320 · 390 : 넘침 · 글자 겹침 없음 · 각 언어 문구가 나옴
const LGS = ["ko", "en", "vi", "ja", "zh", "zh-TW", "ru", "fr", "de", "es", "hi", "th", "id"], bad = [];
for (const w of [320, 390]) for (const l of LGS) {
  const { ctx, pg, errs } = await open(w, 800, l, LIST);
  const o = await pg.evaluate(() => { const wr = document.getElementById("shopBenefits"); const els = [...wr.querySelectorAll("*")]; const over = els.filter(e => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflow !== "visible").length; const wb = wr.getBoundingClientRect();
    const out = els.filter(e => { const r = e.getBoundingClientRect(); return r.width && (r.right > wb.right + 1 || r.left < wb.left - 1); }).length;
    return { vis: !wr.hidden, over, out, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, t: wr.querySelector(".bn-title").textContent, more: (wr.querySelector(".bn-more") || {}).textContent, note: document.getElementById("bnNote").textContent, minH: Math.min(...[...wr.querySelectorAll(".bn-more")].map(e => e.getBoundingClientRect().height)) }; });
  if (!o.vis || o.over || o.out || o.sw > o.cw || errs.length || (l !== "ko" && /진행 중인 혜택/.test(o.t)) || o.minH < 44) bad.push(`${l}@${w} ${JSON.stringify(o)} ${errs.join()}`);
  if (w === 320 && ["th", "ru", "de", "hi"].includes(l)) await shot(pg, `benefits-320-${l}.png`);
  await ctx.close();
}
R("u18", "13개 언어 × 320 · 390: 넘침 없음 · 번역 문구 나옴 · 더 보기 버튼 44px 이상", bad.length === 0, bad.slice(0, 3).join("\n"));
// 날짜 경계: 화면은 베트남 날짜로 거름 (서버가 지난 것을 실수로 보내도 안 보여요 — u3) · 시작 전(예정)도 안 보여요
{ const { ctx, pg } = await open(390, 844, "ko", [BN("예정", "event", "", "", 1, 9, 0), BN("오늘 끝", "event", "", "", -3, 0, -1)]);
  const t = await pg.evaluate(() => document.getElementById("shopBenefits").innerText);
  R("u19", "예정(내일 시작)은 안 보이고 오늘 끝나는 것은 보여요", !/예정/.test(t) && /오늘 끝/.test(t)); await ctx.close(); }

// ───────────── ③ 관리자 칸 (가짜 DB) ─────────────
{ const ctx = await b.newContext({ viewport: { width: 390, height: 900 } }); const pg = await ctx.newPage(); const errs = [];
  pg.on("pageerror", x => errs.push(String(x)));
  await pg.setContent(`<!doctype html><html><body><div id="bnBox"></div><div id="tt"></div></body></html>`);
  await pg.evaluate(() => {
    window.__db = { shop_benefits: [{ id: 1, shop_id: "t", kind: "discount", title: { ko: "진행 혜택", en: "Active" }, summary: {}, conditions: {}, start_date: "2020-01-01", end_date: "2099-01-01", confirmed_on: "2026-12-20", hidden: false },
      { id: 2, shop_id: "t", kind: "event", title: { ko: "곧 끝나는 혜택", en: "E", vi: "V" }, summary: {}, conditions: {}, start_date: "2020-01-01", end_date: new Date(Date.now() + 7 * 36e5 + 3 * 864e5).toISOString().slice(0, 10), confirmed_on: "2026-12-20", hidden: false },
      { id: 3, shop_id: "t", kind: "coupon", title: { ko: "지난 혜택" }, summary: {}, conditions: {}, start_date: "2020-01-01", end_date: "2021-01-01", confirmed_on: "2020-12-20", hidden: false }], shop_benefit_private: [{ benefit_id: 1, evidence: "대표님이 업체 담당자와 통화" }] };
    window.__w = []; window.toast = t => { document.getElementById("tt").textContent = t; window.__lastToast = t; }; window.IS_FIELD = () => window.__field;
    const q = (t) => { const s = { f: [], o: null, one: false }; const api = { select() { return api; }, eq(c, v) { s.f.push([c, v]); return api; }, order() { return api; }, maybeSingle() { s.one = true; return api; },
      insert(r) { s.ins = r; return api; }, update(r) { s.upd = r; return api; }, upsert(r) { s.ups = r; return api; },
      then(res) { const T = window.__db[t]; let out;
        if (s.ins) { const r = { ...s.ins, id: 10 + T.length }; window.__w.push([t, "insert", r]); T.push(r); out = { data: r }; }
        else if (s.upd) { const r = T.find(x => s.f.every(([c, v]) => String(x[c]) === String(v))); Object.assign(r, s.upd); window.__w.push([t, "update", s.upd]); out = { data: r }; }
        else if (s.ups) { window.__w.push([t, "upsert", s.ups]); out = { data: s.ups }; }
        else { const rows = T.filter(x => s.f.every(([c, v]) => String(x[c]) === String(v))); out = s.one ? { data: rows[0] || null } : { data: rows }; }
        return Promise.resolve(out).then(res); } }; return api; };
    window.sb = { from: q };
  });
  await pg.addScriptTag({ path: path.join(ROOT, "admin-benefits.js") });
  await pg.evaluate(() => drawBenefitsBox("t", false)); await pg.waitForSelector(".bn-ad");
  const a = await pg.evaluate(() => ({ rows: [...document.querySelectorAll(".bn-ad")].map(e => e.innerText.replace(/\s+/g, " ")), sw: document.documentElement.scrollWidth }));
  R("a1", "진행 중 · 종료가 라벨로 구분돼요", /진행 중/.test(a.rows[0]) && /종료/.test(a.rows[a.rows.length - 1]) && a.rows.length === 3, a.rows.join(" || "));
  R("a2", "3일 뒤 끝나는 혜택에 '3일 뒤 끝나요' 경고", a.rows.some(r => /3일 뒤 끝나요/.test(r)));
  R("a3", "영어/베트남어가 비어 있으면 '번역 필요'", /번역 필요/.test(a.rows[0] || "") || a.rows.some(r => /번역 필요 \(베트남어\)/.test(r)), a.rows.join(" || "));
  await pg.click("#bnAdd"); await pg.waitForSelector("#bnSave");
  await pg.fill('[data-f="title.ko"]', "새 혜택");
  await pg.fill('[data-f="end_date"]', ""); await pg.fill('[data-f="confirmed_on"]', "2026-12-24"); await pg.click("#bnSave");
  const m1 = await pg.evaluate(() => ({ t: window.__lastToast, w: window.__w.length }));
  R("a4", "종료일이 비면 저장이 막히고 이유를 말해 줘요", /종료일/.test(m1.t) && m1.w === 0, m1.t);
  await pg.fill('[data-f="end_date"]', "2099-12-31"); await pg.fill('[data-f="confirmed_on"]', ""); await pg.click("#bnSave");
  const m2 = await pg.evaluate(() => ({ t: window.__lastToast, w: window.__w.length }));
  R("a5", "업체 확인일이 비면 저장이 막혀요", /업체 확인일/.test(m2.t) && m2.w === 0, m2.t);
  await pg.fill('[data-f="confirmed_on"]', "2026-12-24"); await pg.fill('[data-f="evidence"]', "카톡으로 확인(가짜 메모)"); await pg.click("#bnSave"); await pg.waitForTimeout(300);
  const w = await pg.evaluate(() => window.__w);
  R("a6", "저장하면 혜택 표와 근거 메모 표에 따로 들어가요", w.some(x => x[0] === "shop_benefits" && x[1] === "insert" && x[2].title.ko === "새 혜택" && !("evidence" in x[2])) && w.some(x => x[0] === "shop_benefit_private" && x[2].evidence === "카톡으로 확인(가짜 메모)"), JSON.stringify(w).slice(0, 200));
  await pg.click('.bn-ad[data-id="1"] [data-bn="edit"]'); await pg.waitForSelector("#bnSave");
  const ev = await pg.inputValue('[data-f="evidence"]'); R("a7", "수정 창에 근거 메모가 불러와져요", /통화/.test(ev), ev);
  await pg.click("#bnCancel");
  await pg.screenshot({ path: path.join(capDir, "benefits-admin-390.png") });
  await pg.click('[data-bn="hide"]'); await pg.waitForTimeout(300);
  R("a8", "숨기기를 누르면 hidden 이 켜져요", (await pg.evaluate(() => window.__db.shop_benefits.some(x => x.hidden))));
  await pg.evaluate(() => { window.__field = true; }); await pg.evaluate(() => drawBenefitsBox("t", false)); await pg.waitForTimeout(100);
  R("a9", "현장 영업 계정에는 칸이 비어요", (await pg.evaluate(() => document.getElementById("bnBox").innerHTML)) === "");
  R("a10", "옆으로 넘치지 않고 오류 없음", a.sw <= 390 && errs.length === 0, errs.join());
  await ctx.close(); }
await finish();

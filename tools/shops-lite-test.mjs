// 업체 가벼운 불러오기 시험 (가짜 DB · 테스트 데이터): 가벼운 → 전체 채우기 · 같은 객체 유지 · 가벼운 동안 쓰기 막힘
import fs from "fs"; import vm from "vm";
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const full = [{ id: "a", sort: 1, published: true, data: { id: "a", name: { ko: "가" }, cat: "spa", city: "danang", menu: [{ n: 1 }], desc: { ko: "긴 소개" }, tags: ["x"], verified: true, review: { r: 1 } } },
  { id: "b", sort: 2, published: false, data: { id: "b", name: { ko: "나" }, cat: "nail", city: "hoian", menu: [], desc: {} } }];
const q = (rows) => ({ select(c) { this.c = c; return this; }, order() { return this; }, eq() { return this; }, range() { return Promise.resolve({ data: rows(this.c), error: null }); }, then(f) { return Promise.resolve({ data: rows(this.c), error: null }).then(f); }, upsert() { return Promise.resolve({ ok: 1 }); } });
const lite = (c) => full.map(x => { const o = { id: x.id, sort: x.sort, published: x.published }; (c.match(/(\w+):data->/g) || []).forEach(m => { const k = m.split(":")[0]; if (x.data[k] !== undefined) o[k] = x.data[k]; else o[k] = null; }); return o; });
const sb = { from: t => t === "shops" ? q(c => /data->/.test(c) ? lite(c) : full) : q(() => []) };
const src = fs.readFileSync("admin-shops.js", "utf8"); const a = src.indexOf("let SHOPS_LITE"); const b = src.indexOf("// 사진은 고르는 즉시");
const ctx = { sb, shops: [], META: {}, PRIV: {}, SHOP_BASE: {}, canonJ: x => JSON.stringify(x), catImgs: {}, console, fetchAll: async mk => { const r = await mk().range(0, 999); return r; } };
vm.createContext(ctx); vm.runInContext("var shops = [], META = {}, PRIV = {}, SHOP_BASE = {}, catImgs = {};\n" + src.slice(a, b).replace(/^let SHOPS_LITE/m, "var SHOPS_LITE").replace(/^const LITE_KEYS/m, "var LITE_KEYS") + "\nglobalThis.__f = { loadShopsLite, loadShopsFull, get lite() { return SHOPS_LITE }, get shops() { return shops } };", ctx);
const F = ctx.__f; const sel = []; const orig = sb.from; sb.from = t => { const x = orig(t); const s = x.select.bind(x); x.select = c => { sel.push(t + ":" + c); return s(c); }; return x; };
await F.loadShopsLite();
R("가벼운 상태 · 업체 2곳", F.lite === true && F.shops.length === 2);
R("무거운 칸 없음 · 이름 · 분야는 있음", F.shops[0].menu === undefined && F.shops[0].desc === undefined && F.shops[0].name.ko === "가" && F.shops[0].cat === "spa" && F.shops[0].verified === true);
R("없는 칸은 비워 둠(null 아님)", F.shops[1].verified === undefined && F.shops[1].closed === undefined);
R("요청에 menu · desc 안 들어감", !sel.some(s => /menu|desc/.test(s)) && sel.length === 1, sel.join("|"));
const ref0 = F.shops[0];
await F.loadShopsFull();
R("전체 뒤 가벼운 상태 끝", F.lite === false && F.shops.length === 2);
R("같은 객체 그대로(참조 유지) · 칸이 채워짐", F.shops[0] === ref0 && ref0.menu.length === 1 && ref0.desc.ko === "긴 소개" && ref0.review.r === 1 && ref0.tags[0] === "x");
R("순서 유지", F.shops.map(s => s.id).join() === "a,b");
srvDone();
function srvDone() { console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0); }

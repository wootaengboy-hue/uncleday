// 업체 가벼운 불러오기 + 업체별 채우기 시험 (가짜 DB · 테스트 데이터)
import fs from "fs"; import vm from "vm";
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const N = 80;
const full = Array.from({ length: N }, (_, i) => ({ id: "s" + i, sort: i, published: i !== 1, data: { id: "s" + i, name: { ko: "업체" + i }, cat: "spa", city: "danang", menu: [{ n: i }], desc: { ko: "소개" + i }, tags: ["t" + i], verified: i !== 2, review: i === 3 ? ["확인"] : [], checks: { address: true } } }));
const priv = full.map(x => ({ shop_id: x.id, notes: { memo: "m" + x.id }, commission_rate: 10, contract: { c: x.id } }));
const log = [];
const mk = (t) => {
  const st = { t, c: "", ids: null, col: null };
  const rows = () => {
    if (t === "shops") { const base = st.c.includes("data->") ? full.map(x => { const o = { id: x.id, sort: x.sort, published: x.published }; (st.c.match(/(\w+):data->/g) || []).forEach(m => { const k = m.split(":")[0]; o[k] = x.data[k] !== undefined ? x.data[k] : null; }); return o; }) : full; return st.ids ? base.filter(x => st.ids.includes(x.id)) : base; }
    if (t === "shop_private") { const base = st.c.includes("notes") ? priv : priv.map(x => ({ shop_id: x.shop_id, commission_rate: x.commission_rate })); return st.ids ? base.filter(x => st.ids.includes(x.shop_id)) : base; }
    return [];
  };
  const q = { select(c) { st.c = c; log.push(t + ":" + c.slice(0, 40) + (st.ids ? "" : "")); return q; }, order() { return q; }, in(col, ids) { st.ids = ids; log[log.length - 1] += " in" + ids.length; return q; }, eq() { return q; },
    range() { return Promise.resolve({ data: rows(), error: null }); }, then(f, g) { return Promise.resolve({ data: rows(), error: null }).then(f, g); }, upsert() { return Promise.resolve({ ok: 1 }); } };
  return q;
};
const sb = { from: mk };
const src = fs.readFileSync("admin-shops.js", "utf8"); const a = src.indexOf("let SHOPS_LITE"); const b = src.indexOf("async function loadShops()");
const ctx = { sb, canonJ: x => JSON.stringify(x), console, setTimeout, clearTimeout, fetchAll: async m => m().range(0, 999), window: {} };
vm.createContext(ctx);
vm.runInContext("var shops = [], META = {}, PRIV = {}, SHOP_BASE = {};\n" + src.slice(a, b).replace(/^let SHOPS_LITE/m, "var SHOPS_LITE") + "\nglobalThis.__f = { loadShopsLite, hydrateShop, hydrateMany, ensureShopsFull, isLiteShop, get lite() { return SHOPS_LITE }, get shops() { return shops } };", ctx);
const F = ctx.__f; const sleep = ms => new Promise(r => setTimeout(r, ms));
let hy = 0; ctx.window.onShopsHydrated = () => hy++;
await F.loadShopsLite();
R("가벼운 상태 · 업체 80곳", F.lite === true && F.shops.length === N);
R("요청: shops 한 번 · shop_private 한 번(수수료만)", log.length === 2 && !log.some(s => /menu|desc/.test(s)) && !log.some(s => /notes|contract/.test(s)), log.join(" | "));
const s0 = F.shops[0];
R("목록 칸은 있음", s0.name.ko === "업체0" && s0.cat === "spa" && s0.verified === true);
R("JSON · 펼치기에는 무거운 칸이 안 나와요", !("menu" in JSON.parse(JSON.stringify(s0))) && !("menu" in { ...s0 }));
log.length = 0;
R("읽으면 기본값(빈 목록) · 업체 1곳 요청 예약", Array.isArray(s0.menu) && s0.menu.length === 0);
await sleep(300);
R("그 업체 1곳만 받아 채움", s0.menu.length === 1 && s0.desc.ko === "소개0" && s0.tags[0] === "t0" && !F.isLiteShop("s0") && F.isLiteShop("s5"), log.join(" | "));
R("요청 1쌍(in 1)", log.length === 2 && log.every(s => / in1$/.test(s)));
R("같은 객체 · id 유지", F.shops[0] === s0 && s0.id === "s0");
R("확인 메모 · 연락 정보도 채움", ctx.PRIV.s0.contract.c === "s0" && s0.memo === "ms0" && ctx.PRIV.s0.commission_rate === 10);
R("채움 알림 호출", hy >= 1);
R("수수료는 처음부터 있음", ctx.PRIV.s5.commission_rate === 10);
// 여러 곳 → 30곳 넘으면 전체
log.length = 0;
for (let i = 10; i < 50; i++) void F.shops[i].menu;
await sleep(400);
R("한 번에 30곳 넘게 읽으면 전체를 받음", !F.lite && F.shops.every(s => s.menu.length === 1) && log.some(s => !/ in\d+$/.test(s) && /data/.test(s)), log.join(" | "));
// 다시 가벼운 상태에서 ensureShopsFull
await F.loadShopsLite(); log.length = 0;
await F.ensureShopsFull();
R("ensureShopsFull 뒤 전부 채워짐 · 순서 유지", !F.lite && F.shops.length === N && F.shops[7].tags[0] === "t7" && F.shops.map(s => s.id).join() === full.map(s => s.id).join());
log.length = 0; await F.ensureShopsFull();
R("이미 다 받았으면 요청 없음", log.length === 0);
// 같은 요청 합치기
await F.loadShopsLite(); log.length = 0;
await Promise.all([F.hydrateShop("s9"), F.hydrateShop("s9")]);
R("같은 업체를 동시에 두 번 불러도 요청 1쌍", log.length === 2, log.join(" | "));
console.log(fail ? "FAILED " + fail : "ALL PASS"); await sleep(50); process.exit(fail ? 1 : 0);

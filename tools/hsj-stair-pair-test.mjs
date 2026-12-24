// 한시장 계단 짝(1층 ↔ 2층) 시험 · 사용: node tools/hsj-stair-pair-test.mjs
//   ① 2층 계단 5곳마다 1층 짝 표 (같은 이름 · 모양 · 1층은 올라감 · 2층은 내려감)  ② 새 1층 계단이 가게 · 벽 · 시설 · 다른 계단과 겹치는 수 = 0
//   ③ 지도를 0 · 90 · 180 · 270도 돌려도 계단 · 이름표가 그려지는지  ④ 1층 ↔ 2층 길 안내가 짝 계단을 지나는지 (막힌 짝은 '짝 없음'으로 표시)
//   화면은 실제 업체 자료 · 캡처에는 "테스트 데이터" 표시가 붙어요 · 자료 점검은 python tools/hsj-stair-shape-check.py
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const errs = [], O = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 });
const { ctx, pg } = await open(O(1440, 900), PAGE, errs);
const info = await pg.evaluate(() => {
  const U = HSJUI, D1 = U.data[1], D2 = U.data[2], names = D2.stairShapes.map(s => s.name), out = [];
  const ov = (a, b, m) => a[0] < b[0] + b[2] - m && b[0] < a[0] + a[2] - m && a[1] < b[1] + b[3] - m && b[1] < a[1] + a[3] - m;
  names.forEach(n => {
    const s2 = D2.stairShapes.find(s => s.name === n), s1 = (D1.stairShapes || []).find(s => s.name === n), i1 = D1.stairsNames.map((x, i) => x === n && x.indexOf("난간") < 0 ? i : -1).filter(i => i >= 0);
    let hits = 0;
    if (s1) { const rs = s1.idx.map(i => D1.stairs[i]); D1.booths.forEach(b => rs.forEach(r => { if (ov([b[2], b[3], b[4], b[5]], r, 1.5)) hits++; })); D1.walls.forEach(w => rs.forEach(r => { if (ov(w, r, 1.5)) hits++; })); D1.facilities.forEach(f => f[0] !== "gate" && rs.forEach(r => { if (ov([f[2] - 15, f[3] - 15, 30, 30], r, 0)) hits++; })); D1.stairs.forEach((w, i) => { if (s1.idx.indexOf(i) < 0 && D1.stairsNames[i].indexOf("난간") < 0) rs.forEach(r => { if (ov(w, r, 1.5)) hits++; }); }); }
    out.push({ n, shape2: s2.shape, shape1: s1 ? s1.shape : (i1.length ? "I" : "-"), has1: i1.length > 0, shaped1: !!s1, hits, kind1: HSJ.stairKind(U.data, 1, s1 ? s1.idx[0] : (i1[0] || 0)), kind2: HSJ.stairKind(U.data, 2, s2.idx[0]) });
  });
  return out;
});
console.log("층별 계단 짝 표"); for (const r of info) console.log(" ", r.n, "· 2층", r.shape2, "· 1층", r.shape1, r.shaped1 ? "(2층과 같은 모양)" : r.has1 ? "(1자 그대로 · 2층 모양 자리가 막힘)" : "(1층에 없음 · 자리가 막힘)", "· 겹침", r.hits, "· 1층", r.kind1, "· 2층", r.kind2);
R("p1", "2층 계단 5곳이 모두 '내려감', 1층에 있는 계단은 모두 '올라감'", info.length === 5 && info.every(r => r.kind2 === "down" && (!r.has1 && !r.shaped1 || r.kind1 === "up")), info.map(r => r.n + ":" + r.kind1 + "/" + r.kind2).join(" "));
R("p2", "새로 만든 1층 모양 계단: 2층과 같은 모양(L · T) · 겹침 0", info.filter(r => r.shaped1).length >= 1 && info.filter(r => r.shaped1).every(r => r.shape1 === r.shape2 && r.hits === 0), info.filter(r => r.shaped1).map(r => r.n + " " + r.shape1 + " 겹침" + r.hits).join(" "));
// 지도 회전
for (const rot of [0, 90, 180, 270]) {
  const res = await pg.evaluate(async rot => {
    const U = HSJUI, out = {}; HSJ.setRot(rot); U.redraw(true);
    for (const f of [1, 2]) { U.setFloor(f, true); await new Promise(r => setTimeout(r, 120)); const root = document.querySelector("#hsFrame"); const sh = root.querySelectorAll(".hs-shape,.hs-stair.hs-land").length, up = root.querySelectorAll('[data-k="up"]').length, down = root.querySelectorAll('[data-k="down"]').length, tags = [...root.querySelectorAll(".hs-stl")].map(t => t.textContent.trim()); out[f] = { shape: sh, up, down, tags }; }
    return out;
  }, rot);
  R("r" + rot, `지도 ${rot}도: 1층 올라가는 계단 · 2층 내려가는 구멍 · 이름표(▲ 2층 / ▼ 1층)`, res[1].up > 0 && res[1].down === 0 && res[2].down > 0 && res[1].tags.some(t => /▲/.test(t)) && res[2].tags.some(t => /▼/.test(t)), `1층 up ${res[1].up} · 2층 down ${res[2].down} · 이름표 ${res[1].tags.length}/${res[2].tags.length}`);
}
await pg.evaluate(() => { HSJ.setRot(0); HSJUI.redraw(true); HSJUI.setFloor(1, true); });
// 길 안내: 1층 점 → 2층 가게 (짝 계단 가까이)
const near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
const CASES = [["계단 (왼쪽 위)", [122, 128], [60, 100]], ["계단 (왼쪽 아래)", [33, 716], [32, 722]], ["계단 (오른쪽 위)", [850, 80], [820, 120]], ["계단 (오른쪽 아래)", [850, 690], [820, 660]], ["중앙 계단", [420, 375], [520, 230]]];
const routes = await pg.evaluate(cases => {
  const U = HSJUI, Rt = U.nav.router(), near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
  return cases.map(([n, p1, p2]) => { const b2 = near(U.data[2], p2), up = Rt.route({ f: 1, x: p1[0], y: p1[1] }, { f: 2, booth: b2 }), dn = Rt.route({ f: 2, x: p2[0], y: p2[1] }, { f: 1, x: p1[0], y: p1[1] }); return { n, upOk: !!up && up.ok !== false, up: up && up.stairs, dnOk: !!dn && dn.ok !== false, dn: dn && dn.stairs, steps: up && up.steps && up.steps.map(s => s.f).join(">") }; });
}, CASES);
for (const r of routes) console.log(" 길 안내", r.n, JSON.stringify(r));
for (const r of routes) {
  const pair = info.find(i => i.n === r.n), want = pair.shaped1 || pair.has1;
  R("g-" + r.n, `${r.n}: 1층 ↔ 2층 길 안내가 이 계단을 지나요${want ? "" : " (짝 없음 · 막힘 → 다른 계단으로 돌아가도 돼요)"}`, want ? (r.up && r.up[0] === r.n && r.dn && r.dn[0] === r.n) : (r.upOk && r.dnOk), `올라감 ${JSON.stringify(r.up)} · 내려감 ${JSON.stringify(r.dn)}`);
}
if (errs.length) { console.log(errs.join("\n")); R("e0", "화면 오류 없음", false, errs[0]); } else R("e0", "화면 오류 없음", true);
await ctx.close();
await finish();

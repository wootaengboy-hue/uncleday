// 한시장 L · T 계단 길 안내 시험 · 사용: node tools/hsj-stair-shape-test.mjs <route|walk|cap|all>
//   route: L 은 참에서 꺾이고 T 는 목적지에 가까운 가지로 · walk: 걷는 동안 층 바뀜 · 높이 · 안내 문장 · cap: 확대 · 길 안내 캡처
//   화면은 실제 업체 자료 · 캡처에는 "테스트 데이터" 표시가 붙어요 · 계단 자료 점검은 python tools/hsj-stair-shape-check.py
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const which = process.argv[2] || "all", errs = [], want = k => which === "all" || which === k;
const O = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 });
const near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
if (want("route")) {
  const { ctx, pg } = await open(O(390, 844), PAGE, errs);
  const out = await pg.evaluate(() => {
    const U = HSJUI, N = U.nav, res = [], near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
    const ang = (a, b) => Math.atan2(b[1] - a[1], b[0] - a[0]) * 180 / Math.PI, dd = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };
    function go(f1, c1, f2, c2) {
      N.setFrom(N.place.booth(f1, near(U.data[f1], c1))); N.setTo(N.place.booth(f2, near(U.data[f2], c2)));
      const r = N.state.res, b = U.walk.build(r), name = r.stairs[0], seg = b.segs.filter(s => s.type === "walk" && s.z)[0];
      if (!seg) return { name, noZ: true };
      const zi = seg.z.map((z, i) => z !== 0 ? i : -1).filter(i => i >= 0), p = seg.pts, a = zi[0], e = zi[zi.length - 1];
      let bends = 0; for (let i = a + 1; i < e; i++) if (dd(ang(p[i - 1], p[i]), ang(p[i], p[i + 1])) > 45) bends++;
      const sh = U.data[2].stairShapes.find(s => s.name === name);
      return { name, shape: sh && sh.shape, f: seg.f, zmin: Math.min(...seg.z), zmax: Math.max(...seg.z), bends, first: p[0], ymin: Math.min(...p.slice(Math.max(0, a - 1), e + 2).map(q => q[1])), ymax: Math.max(...p.slice(Math.max(0, a - 1), e + 2).map(q => q[1])), last: p[p.length - 1], arrive: seg.z[0] !== 0, endsOnStair: seg.z[seg.z.length - 1] !== 0, steps: r.steps.map(s => s.f).join(">") };
    }
    const L = [];
    L.push(["TL 올라가기(1→2)", go(1, [35, 95], 2, [40, 120])]);        // 1층 왼쪽 위 계단 → 2층 왼쪽 위 가게
    L.push(["BL 올라가기(1→2)", go(1, [30, 670], 2, [40, 695])]);
    L.push(["TL 내려가기(2→1)", go(2, [40, 120], 1, [35, 95])]);
    L.push(["BL 내려가기(2→1)", go(2, [40, 695], 1, [30, 670])]);
    L.push(["중앙 북쪽 가게(1→2)", go(1, [520, 372], 2, [520, 230])]);
    L.push(["중앙 남쪽 가게(1→2)", go(1, [520, 372], 2, [520, 600])]);
    L.push(["중앙 북쪽 가게(2→1)", go(2, [520, 230], 1, [520, 372])]);
    L.push(["중앙 남쪽 가게(2→1)", go(2, [520, 600], 1, [520, 372])]);
    return L;
  });
  for (const [n, r] of out) console.log(" ", n, JSON.stringify(r));
  const byName = Object.fromEntries(out);
  const L = ["TL 올라가기(1→2)", "BL 올라가기(1→2)", "TL 내려가기(2→1)", "BL 내려가기(2→1)"].filter(k => byName[k] && byName[k].shape === "L");
  R("n1", "L자 계단: 참에서 한 번 꺾이는 길 (꺾임 ≥1)", L.length >= 2 && L.every(k => byName[k].bends >= 1), L.map(k => k + ":" + byName[k].bends).join(" "));
  R("n2", "계단 길에 높이가 붙음 (2층 바닥 0 → 아래 끝 −9)", out.filter(([, r]) => r.shape).every(([, r]) => r.zmax === 0 && r.zmin <= -8.9), out.map(([k, r]) => k + ":" + r.zmin).join(" "));
  const tn = byName["중앙 북쪽 가게(1→2)"], ts = byName["중앙 남쪽 가게(1→2)"];
  R("n3", "T자 계단: 목적지가 북쪽이면 북쪽 가지로, 남쪽이면 남쪽 가지로 올라와요 (한쪽 가지만)", tn && ts && tn.shape === "T" && ts.shape === "T" && tn.ymin < 300 && tn.ymax < 530 && ts.ymax > 530 && ts.ymin > 260, `북 y ${tn && tn.ymin}~${tn && tn.ymax} · 남 y ${ts && ts.ymin}~${ts && ts.ymax}`);
  const dn = byName["중앙 북쪽 가게(2→1)"], ds = byName["중앙 남쪽 가게(2→1)"];
  R("n4", "T자 계단 내려갈 때도 목적지 쪽 가지에서 시작해 줄기로 합쳐져요", dn && ds && dn.ymin < 300 && dn.ymax < 530 && ds.ymax > 530 && ds.ymin > 260 && Math.abs(dn.last[0] - 410) < 5 && Math.abs(ds.last[0] - 410) < 5, `북 y ${dn && dn.ymin}~${dn && dn.ymax} · 남 y ${ds && ds.ymin}~${ds && ds.ymax}`);
  R("n5", "올라가는 길 2층 첫 점이 계단 아래쪽 끝(−9) · 내려가는 길은 마지막 점이 아래 끝", out.filter(([k]) => k.includes("1→2")).every(([, r]) => r.arrive) && out.filter(([k]) => k.includes("2→1")).every(([, r]) => r.endsOnStair), "");
  await ctx.close();
}
if (want("walk")) {
  for (const [dir, f1, f2, c1, c2] of [["내려가기", 2, 1, [40, 120], [35, 95]], ["올라가기", 1, 2, [35, 95], [40, 120]], ["T 올라가기", 1, 2, [520, 372], [520, 230]]]) {
    const { ctx, pg } = await open(O(390, 844), PAGE, errs);
    const r = await pg.evaluate(async ([f1, f2, c1, c2]) => {
      const U = HSJUI, N = U.nav, wait = ms => new Promise(r => setTimeout(r, ms));
      const near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
      U.rotateTo(0, 0); U.setFloor(f1); U.cam.home(0);
      N.setFrom(N.place.booth(f1, near(U.data[f1], c1))); N.setTo(N.place.booth(f2, near(U.data[f2], c2)));
      U.walk.cfg.speedPerSec = 260; const msgs = []; const _t = U.toast; U.toast = (m, ms) => { msgs.push(m); return _t.call(U, m, ms); };
      document.getElementById("hsGo").click();
      const ay = [], fl = []; for (let k = 0; k < 600; k++) { await wait(40); const st = U.walk.state(); if (!st) break; const c = document.querySelector("#hsDyn .hs-char"); if (c && c.style.display !== "none") { ay.push(+c.getAttribute("data-ay")); fl.push(U.floor); } if (st.phase === "arrive" || st.phase === "done") break; }
      return { msgs, ay, fl, end: U.floor };
    }, [f1, f2, c1, c2]);
    const bend = r.msgs.filter(m => /꺾어/.test(m));
    R(`w1-${dir}`, `${dir}: 길 안내 문장에 '중간에서 꺾어져요'`, bend.length >= 1, r.msgs.filter(m => /계단/.test(m)).join(" | "));
    R(`w2-${dir}`, `${dir}: 끝나면 ${f2}층 화면`, r.end === f2 && r.fl.includes(f1) && r.fl.includes(f2), `층 ${[...new Set(r.fl)]} · 끝 ${r.end}`);
    const dz = Math.max(...r.ay) - Math.min(...r.ay);
    R(`w3-${dir}`, `${dir}: 캐릭터 높이가 계단 따라 바뀜 (화면 위아래 폭 ≥ 8)`, dz >= 8, `폭 ${dz.toFixed(1)}`);
    await ctx.close();
  }
}
/* 확대 캡처: 5개 계단 × (1층 올라가는 예시 | 2층 내려가는 실제) 나란히 · 회전 · 길 안내 */
const home = (pg, f, rot = 0) => pg.evaluate(([f, r]) => { HSJUI.rotateTo(r, 0); HSJUI.setFloor(f); HSJUI.cam.home(0); HSJUI.frame.scrollIntoView({ block: "center" }); }, [f, rot]);
const zoomShape = (pg, f, name, z) => pg.evaluate(([f, name, z]) => { const D = HSJUI.data[f], sh = D.stairShapes.find(s => s.name === name), r = sh.idx.map(i => D.stairs[i]), x0 = Math.min(...r.map(q => q[0])), x1 = Math.max(...r.map(q => q[0] + q[2])), y0 = Math.min(...r.map(q => q[1])), y1 = Math.max(...r.map(q => q[1] + q[3])), c = HSJ.P(D, (x0 + x1) / 2, (y0 + y1) / 2, 2); HSJUI.cam.set(z, c[0], c[1]); HSJUI.drawText(true); HSJUI.redraw(); }, [f, name, z]);
// 1층에는 L · T 자료가 없어서, 시험 화면에서만 2층 모양 자료를 1층에 복사해 '올라가는 모양' 예시를 만들어요 (사이트 자료는 그대로 · 가게와 겹쳐도 예시)
const inject1 = pg => pg.evaluate(() => { const U = HSJUI, D1 = U.data[1], D2 = U.data[2], off = D1.stairs.length; D2.stairs.forEach((r, i) => { D1.stairs.push(r.slice()); D1.stairsNames.push(D2.stairsNames[i]); }); D1.stairShapes = JSON.parse(JSON.stringify(D2.stairShapes)).map(s => { s.idx = s.idx.map(i => i + off); return s; }); D1.booths = []; D1.walls = []; });
if (which === "cap" || which === "all") {
  const { b: BR } = await import("./hsj-test-lib.mjs"), fs = await import("node:fs"), path = await import("node:path"), { capDir } = await import("./hsj-test-lib.mjs");
  const names = ["계단 (왼쪽 위)", "계단 (왼쪽 아래)", "계단 (오른쪽 위)", "계단 (오른쪽 아래)", "중앙 계단"], tag = ["tl", "bl", "tr", "br", "ct"];
  const { ctx, pg } = await open(O(1000, 700), PAGE, errs); await pg.addStyleTag({ content: "#hsToast{display:none!important}" });
  for (const rot of [0, 90, 180, 270]) for (let k = 0; k < 5; k++) {
    await home(pg, 2, rot); await zoomShape(pg, 2, names[k], rot === 0 ? 3.6 : 3.2); await pg.waitForTimeout(350); await cap(pg, `hsj-shape-2f-${tag[k]}-r${rot}`, "frame");
  }
  const { ctx: c1, pg: p1 } = await open(O(1000, 700), PAGE, errs); await p1.addStyleTag({ content: "#hsToast{display:none!important}" }); await inject1(p1);
  for (let k = 0; k < 5; k++) { await home(p1, 1, 0); await zoomShape(p1, 1, names[k], 3.6); await p1.waitForTimeout(350); await cap(p1, `hsj-shape-1f-example-${tag[k]}-r0`, "frame"); }
  await c1.close(); await ctx.close();
  // 나란히
  const cx = await BR.newContext({ viewport: { width: 2000, height: 760 } }), pp = await cx.newPage(), url = n => "data:image/png;base64," + fs.readFileSync(path.join(capDir, n + ".png")).toString("base64");
  for (let k = 0; k < 5; k++) {
    await pp.setContent(`<body style="margin:0;background:#fff;font:700 20px sans-serif"><div style="display:flex;gap:16px;padding:8px"><div><div style="margin:4px 0">1층에서 본 ${names[k]} · 올라가는 모양 (예시 · 사이트 자료 아님) · 테스트 데이터</div><img src="${url("hsj-shape-1f-example-" + tag[k] + "-r0")}" style="width:980px"></div><div><div style="margin:4px 0">2층에서 본 ${names[k]} · 내려가는 구멍 · 테스트 데이터</div><img src="${url("hsj-shape-2f-" + tag[k] + "-r0")}" style="width:980px"></div></div>`);
    await pp.waitForTimeout(200); await pp.screenshot({ path: path.join(capDir, `hsj-shape-side-${tag[k]}.png`) });
  }
  await cx.close(); R("c1", "5개 계단 확대 캡처 (2층 4방향 × 5 · 1층 올라가는 예시 5 · 나란히 5)", true);
}
/* 길 안내 캡처: L자 (2층 → 1층 내려가기) · T자 (1층 → 2층 올라가기) · 계단 앞 · 중간 참 · 도착 */
if (which === "routecap" || which === "all") {
  for (const [w, h, size] of [[390, 844, "390"], [1440, 900, "1440"]]) for (const [tag, f1, f2, c1, c2] of [["L", 2, 1, [40, 120], [35, 95]], ["T", 1, 2, [520, 372], [520, 230]]]) {
    const { ctx, pg } = await open(O(w, h), PAGE, errs);
    const info = await pg.evaluate(([f1, f2, c1, c2]) => {
      const U = HSJUI, N = U.nav, near = (D, c) => D.booths.map((b, i) => [i, Math.hypot(b[2] + b[4] / 2 - c[0], b[3] + b[5] / 2 - c[1])]).filter(x => D.booths[x[0]][0] !== "?" && D.booths[x[0]][0] !== "공실").sort((a, b) => a[1] - b[1])[0][0];
      U.rotateTo(0, 0); U.setFloor(f1); U.cam.home(0); N.setFrom(N.place.booth(f1, near(U.data[f1], c1))); N.setTo(N.place.booth(f2, near(U.data[f2], c2)));
      const b = U.walk.build(N.state.res), k = b.segs.findIndex(s => s.type === "walk" && s.z), seg = b.segs[k], li = seg.z.findIndex(z => z <= -4.4 && z >= -4.6);
      U.walk.cfg.speedPerSec = 70; document.getElementById("hsGo").click();
      return { k, stairAt: seg.stairAt, land: seg.cum[li], len: seg.len, f: seg.f, asc: seg.z[0] !== 0 };
    }, [f1, f2, c1, c2]);
    await pg.addStyleTag({ content: "#hsToast{display:none!important}" });
    const shot = {}; const want = [["front", info.asc ? 0 : Math.max(0, info.stairAt - 25)], ["mid", info.land], ["end", info.len - 4]];
    for (let i = 0; i < 1500 && Object.keys(shot).length < 3; i++) {
      await pg.waitForTimeout(30); const st = await pg.evaluate(() => { const s = HSJUI.walk.state(); return s && { phase: s.phase, d: s.d, i: s.i, f: HSJUI.floor }; }); if (!st) break;
      const onSeg = st.phase === "walk" && st.i === info.k;
      for (const [n, d] of want) if (!shot[n] && onSeg && st.d >= d) { await cap(pg, `hsj-shape-route-${tag}-${size}-${n}`, "frame"); shot[n] = Math.round(st.d); }
    }
    R(`rc-${tag}-${size}`, `${tag}자 계단 길 안내 캡처 (${size}px · 앞 · 중간 참 · 도착 직전)`, Object.keys(shot).length === 3, JSON.stringify(shot) + " " + JSON.stringify(info)); await ctx.close();
  }
}
await finish();

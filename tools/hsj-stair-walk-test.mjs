// 한시장 길 안내: 계단 오르내리기 시험 (1층 계단 경사를 따라 · 맨 위에서 서 있는 채로 층 바꾸기)
//  사용: PW_DIR=<playwright-core 폴더> node tools/hsj-stair-walk-test.mjs [up|down|cap|all]   (화면은 실제 업체 자료 · 캡처에는 "테스트 데이터" 표시)
//  계단 5곳(L 4 · T 1) × 올라가기 · 내려가기, 출발 · 도착을 바꿔 가며: 높이 z 가 계단 경사대로 올랐다 내려가는지 · 참에서 방향이 바뀌는지 · 층 바꿈 1번 · 작아지지 않는지 · 점프 · 화살표
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const which = process.argv[2] || "all", errs = [];
const want = k => which === "all" || which === k;
const O = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 });
const noToast = pg => pg.addStyleTag({ content: "#hsToast{display:none!important}" });

// 한 번 걷기: 출발 칸(층 · 번호) → 도착 칸을 걷게 하고, 매 프레임 기록
async function walk(pg, from, to, speed, snap) {
  return pg.evaluate(async ([from, to, speed, snap]) => {
    const U = HSJUI, N = U.nav, wait = ms => new Promise(r => setTimeout(r, ms));
    U.walk.stop(true); N.clear && N.clear(); U.rotateTo(0, 0); U.setFloor(from[0]); U.cam.home(0);
    N.setFrom(N.place.booth(from[0], from[1])); N.setTo(N.place.booth(to[0], to[1]));
    const res = N.state.res; if (!res || !res.ok) return { err: "no route" };
    U.walk.cfg.speedPerSec = speed; document.getElementById("hsGo").click();
    const fr = [], shots = []; let lastFloor = U.floor, floorChanges = 0, prev = null;
    for (let k = 0; k < 3000; k++) {
      await wait(25); const st = U.walk.state(); if (!st) break;
      const ch = document.querySelector("#hsDyn .hs-char"), vis = !!(ch && ch.style.display !== "none"), ax = vis ? +ch.getAttribute("data-ax") : null, ay = vis ? +ch.getAttribute("data-ay") : null;
      if (U.floor !== lastFloor) { floorChanges++; lastFloor = U.floor; }
      const arrows = document.querySelectorAll("#hsFlow .hs-fa, #hsFlow g[class*=arrow], #hsFlow > *").length;
      const row = { ph: st.phase, z: +st.z.toFixed(2), sc: +st.scale.toFixed(2), fl: st.fl, ufl: U.floor, vis, ax, ay, i: st.i, d: +st.d.toFixed(1), arrows };
      fr.push(row);
      if (snap && snap.on && !shots.length) { /* placeholder */ }
      if (st.phase === "arrive" || st.phase === "done") break;
    }
    return { fr, floorChanges, stairs: res.stairs, steps: res.steps.map(s => s.f), segs: U.walk.build(res).segs.map(s => ({ t: s.type, f: s.f, keep: !!s.keep, bend: !!s.bend, n: s.pts ? s.pts.length : 0, zmax: s.z ? Math.max(...s.z) : 0 })) };
  }, [from, to, speed, snap]);
}

// 계단마다 가까운 칸 고르기: 1층은 in1 (계단 아래 입구) 근처 · 2층은 in2 근처
async function pickCases(pg) {
  return pg.evaluate(() => {
    const U = HSJUI, out = [];
    const near = (f, p) => { let bi = -1, bd = 1e9; U.data[f].booths.forEach((b, i) => { const d = Math.hypot(b[2] + b[4] / 2 - p[0], b[3] + b[5] / 2 - p[1]); if (d < bd) { bd = d; bi = i; } }); return bi; };
    U.data[2].stairShapes.forEach((s2, k) => {
      const s1 = U.data[1].stairShapes.filter(x => x.name === s2.name)[0]; if (!s1) return;
      s2.in2.forEach((p2, w) => out.push({ name: s2.name, shape: s2.shape, arm: w, b1: near(1, s1.in1[0]), b2: near(2, p2), b1t: near(1, s1.flights[0].a), }));
    });
    return out;
  });
}

const checkRun = (id, label, r, dir) => {
  if (r.err) { R(id, label + " 길 찾기", false, r.err); return; }
  const fr = r.fr, onFl = (f) => fr.filter(x => x.fl === f);
  const stairF = fr.filter(x => x.ph === "stair");
  R(id + "a", label + ": 층 바꿈이 한 번만", r.floorChanges === 1, "바뀐 횟수 " + r.floorChanges);
  R(id + "b", label + ": 걷는 내내 캐릭터가 보임 (사라지는 프레임 0)", fr.filter(x => !x.vis).length === 0, "안 보이는 프레임 " + fr.filter(x => !x.vis).length);
  R(id + "c", label + ": 층 바꿀 때 작아지지 않음 (크기 1)", stairF.length > 0 && stairF.every(x => x.sc === 1), "층 바꿈 프레임 " + stairF.length + " · 최소 크기 " + Math.min(...stairF.map(x => x.sc)));
  const f1 = fr.filter(x => x.fl === 1 && (x.ph === "walk" || x.ph === "stair"));
  const zs = f1.map(x => x.z);
  if (dir === "up") {
    // 1층 끝부분: z 가 0 에서 STH(5)까지 올라가고 줄어들지 않아야 해요 (처음 올라가기 시작한 뒤부터)
    const i0 = zs.findIndex(z => z > 0.05), tail = zs.slice(i0), mono = tail.every((z, i) => i === 0 || z >= tail[i - 1] - 0.02);
    R(id + "d", label + ": 1층에서 계단 경사를 따라 서서히 올라감 (z 0 → 5 · 줄지 않음)", i0 >= 0 && Math.max(...zs) >= 4.9 && mono, "최대 z " + Math.max(...zs).toFixed(2) + " · 올라가는 프레임 " + tail.length);
    const last = f1[f1.length - 1]; R(id + "e", label + ": 층 바꿀 때 계단 맨 위에 서 있음 (z 5)", last && last.z >= 4.9, "마지막 1층 프레임 z " + (last ? last.z : "-"));
    const first2 = fr.find(x => x.fl === 2 && x.ph === "walk"); R(id + "f", label + ": 2층에서는 바닥 높이(z 0)에서 이어서 걸음", first2 && first2.z === 0, "첫 2층 z " + (first2 ? first2.z : "-"));
  } else {
    const first1 = f1[0], i0 = zs.length - 1 - [...zs].reverse().findIndex(z => z > 0.05), head = zs.slice(0, i0 + 1), mono = head.every((z, i) => i === 0 || z <= head[i - 1] + 0.02);
    R(id + "d", label + ": 1층에서 계단 맨 위(z 5)에서 시작해 경사를 따라 내려감 (줄기만 함)", first1 && first1.z >= 4.5 && mono, "첫 1층 z " + (first1 ? first1.z : "-") + " · 마지막 z " + zs[zs.length - 1]);
    const last2 = [...fr].reverse().find(x => x.fl === 2 && x.ph === "walk"); R(id + "e", label + ": 2층 끝에서는 바닥 높이(z 0)에 서 있음", last2 && last2.z === 0, "z " + (last2 ? last2.z : "-"));
  }
  // 참(꺾이는 평평한 곳): 높이 2.5 근처에 머물면서 가는 방향이 바뀜
  const plateau = zs.filter(z => Math.abs(z - 2.5) < 0.12).length;
  R(id + "g", label + ": 참(중간 평평한 곳 · 높이 2.5)을 지남", plateau >= 1, "참 프레임 " + plateau);
  // 한 프레임 점프: 같은 층 안에서 화면 위치가 갑자기 멀리 뛰지 않음 (층 바꿈 프레임 제외)
  let mj = 0; for (let i = 1; i < fr.length; i++) { const a = fr[i - 1], b = fr[i]; if (a.vis && b.vis && a.fl === b.fl && a.ph !== "stair" && b.ph !== "stair" && a.ph === b.ph) mj = Math.max(mj, Math.hypot(b.ax - a.ax, b.ay - a.ay)); }
  R(id + "h", label + ": 같은 층 안에서 한 프레임에 튀는 거리 작음", mj < 60, "최대 " + mj.toFixed(1) + "px");
  const ar = fr.filter(x => x.fl === 1 && x.ph === "walk" && x.z > 0.1); R(id + "i", label + ": 계단 구간에서도 길 화살표가 이어짐", ar.length > 0 && ar.every(x => x.arrows > 0), "계단 프레임 " + ar.length + " · 화살표 없는 프레임 " + ar.filter(x => !x.arrows).length);
};

for (const [w, h, nm] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  if (!(want("up") || want("down") || want("all"))) break;
  if (nm === "1440" && which !== "all" && which !== "cap" && !process.env.W1440) continue;
  if (nm === "390" && process.env.W1440) continue;
  const { ctx, pg } = await open(O(w, h), PAGE, errs); await noToast(pg);
  const cases = await pickCases(pg);
  R("n0-" + nm, `${nm}px 계단 입구 가까운 칸 ${cases.length}쌍 (5곳 · T 는 2개 줄)`, cases.length === 6, JSON.stringify(cases.map(c => c.name.slice(0, 0) + c.shape + c.arm)));
  let n = 0;
  for (const c of cases) {
    n++;
    if (want("up") || which === "all") { const r = await walk(pg, [1, c.b1], [2, c.b2], 260); checkRun(`u${n}-${nm}`, `${nm}px 올라가기 ${c.shape}${c.shape === "T" ? c.arm : ""} (1층 ${c.b1}번 → 2층 ${c.b2}번 · 계단 ${r.stairs ? r.stairs.join(",") : "-"})`, r, "up"); }
    if (want("down") || which === "all") { const r = await walk(pg, [2, c.b2], [1, c.b1], 260); checkRun(`d${n}-${nm}`, `${nm}px 내려가기 ${c.shape}${c.shape === "T" ? c.arm : ""} (2층 ${c.b2}번 → 1층 ${c.b1}번 · 계단 ${r.stairs ? r.stairs.join(",") : "-"})`, r, "down"); }
  }
  // 출발 · 도착을 바꿔 한 번 더: 1층 먼 칸 → 2층 먼 칸
  const far = await pg.evaluate(() => { const U = HSJUI, a = U.data[1].booths.length, b = U.data[2].booths.length; return [[1, 3], [2, b - 4]].concat([[1, a - 5], [2, 7]]); });
  for (const [x, y] of [[far[0], far[1]], [far[2], far[3]]]) { const r = await walk(pg, x, y, 330); checkRun(`x${x[1]}-${nm}`, `${nm}px 먼 칸 ${x[0]}층 ${x[1]}번 → ${y[0]}층 ${y[1]}번`, r, x[0] === 1 ? "up" : "down"); }
  await ctx.close();
}

/* ── 캡처: 올라가는 중 (경사 중간 · 참 · 맨 위) · 내려가는 중 ── */
if (want("cap") || which === "all") {
  for (const [w, h, nm] of [[390, 844, "390"], [1440, 900, "1440"]]) {
    const { ctx, pg } = await open(O(w, h), PAGE, errs); await noToast(pg);
    const cases = await pickCases(pg); const c = cases[2];   // 왼쪽 위 L 자
    for (const dir of ["up", "down"]) {
      await pg.evaluate(([c, dir]) => { const U = HSJUI, N = U.nav; U.walk.stop(true); U.rotateTo(0, 0); const f1 = dir === "up" ? 1 : 2, f2 = dir === "up" ? 2 : 1; U.setFloor(f1); U.cam.home(0); N.setFrom(N.place.booth(f1, dir === "up" ? c.b1 : c.b2)); N.setTo(N.place.booth(f2, dir === "up" ? c.b2 : c.b1)); U.walk.cfg.speedPerSec = 120; document.getElementById("hsGo").click(); }, [c, dir]);
      const want_ = dir === "up" ? [["slope", z => z > 0.8 && z < 1.8], ["landing", z => Math.abs(z - 2.5) < 0.08], ["top", z => z >= 4.9]] : [["top", z => z >= 4.9], ["landing", z => Math.abs(z - 2.5) < 0.08], ["slope", z => z > 0.8 && z < 1.8]];
      const got = {};
      for (let k = 0; k < 600 && Object.keys(got).length < 3; k++) {
        await pg.waitForTimeout(40); const st = await pg.evaluate(() => { const s = HSJUI.walk.state(); return s && { z: s.z, fl: s.fl, ph: s.phase }; }); if (!st) break;
        for (const [nmk, fn] of want_) if (!got[nmk] && st.fl === 1 && st.ph === "walk" && fn(st.z)) { got[nmk] = 1; await cap(pg, `hsj-stairwalk-${dir}-${nmk}-${nm}`, "frame"); }
      }
      R(`c-${dir}-${nm}`, `${nm}px ${dir === "up" ? "올라가는" : "내려가는"} 중 캡처 3장 (경사 · 참 · 맨 위)`, Object.keys(got).length === 3, JSON.stringify(got));
      await pg.evaluate(() => HSJUI.walk.stop(true));
    }
    await ctx.close();
  }
}
R("e0", "화면 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
await finish();

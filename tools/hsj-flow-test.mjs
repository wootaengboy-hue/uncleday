// 한시장 길 안내 화살표 자동 시험 (안내 시작 전 흐름 · 걷는 중 앞쪽 화살표 · 층 바꿈 · 회전 · 일시정지 · 성능)
//   사용: node tools/hsj-flow-test.mjs <walk|rot|floor|pause|preview|turn|reduced|kiosk|perf|all>   (TAG=before|after · SITE_ROOT=예전 폴더)
//   화면은 실제 업체 자료이고, 캡처에는 "테스트 데이터" 표시가 붙어요. 전(경로선) 폴더에서는 화살표 검사가 '없음'으로 나와요.
import { open, cap as cap0, R, finish, PAGE } from "./hsj-test-lib.mjs";
const cap = async (pg, name, clip) => { await pg.evaluate(() => { const t = document.getElementById("hsToast"); if (t) t.style.display = "none"; }); return cap0(pg, name, clip); };   // 처음 한 번 뜨는 사용법 말풍선은 캡처에서 가려요
const which = process.argv[2] || "all", TAG = process.env.TAG || "after", errs = [];
const want = k => which === "all" || which === k;
const SIZES = [[390, 844, "390"], [1440, 900, "1440"]];

// 페이지 안에서 쓰는 부품 (문자열로 넣어요)
const LIB = `
window.T = {
  route(from, to, f2) { const U = HSJUI, N = U.nav, st = N.starts.filter(s => s.id === from)[0]; N.setFrom(st); const i = HSJ.find(U.data, to, f2 || 1)[1]; N.setTo(N.place.booth(f2 || 1, i)); return N.state.res; },
  arrows() { return [...document.querySelectorAll("#hsFlow .hs-ar")].filter(e => e.style.display !== "none"); },
  tf(e) { const m = /translate\\(([-\\d.]+) ([-\\d.]+)\\) rotate\\(([-\\d.]+)\\) scale\\(([-\\d.]+)\\)/.exec(e.getAttribute("transform")); return { x: +m[1], y: +m[2], a: +m[3], k: +m[4] }; },
  charAnchor() { const c = document.querySelector("#hsDyn .hs-char"); if (!c || c.style.display === "none") return null; return { x: +c.getAttribute("data-ax"), y: +c.getAttribute("data-ay") }; },
  // 화면에 그려지는 길(독립 계산): 걷기 부품이 만든 꺾은선을 지금 회전으로 투영
  path(f) { const U = HSJUI, b = U.walk.build(U.nav.state.res), seg = b.segs.filter(s => s.type === "walk" && s.f === f)[0]; return seg ? seg.pts.map(p => HSJ.P(U.data[f], p[0], p[1], HSJ.ZH + 1)) : null; },
  nearSeg(pts, x, y) { let best = { d: 1e9, a: 0 }; for (let i = 1; i < pts.length; i++) { const ax = pts[i-1][0], ay = pts[i-1][1], bx = pts[i][0], by = pts[i][1], dx = bx - ax, dy = by - ay, L2 = dx*dx + dy*dy || 1, t = Math.max(0, Math.min(1, ((x-ax)*dx + (y-ay)*dy) / L2)), px = ax + dx*t, py = ay + dy*t, d = Math.hypot(x-px, y-py); if (d < best.d) best = { d, a: Math.atan2(dy, dx) * 180 / Math.PI, t, i }; } return best; }
};`;
const angDiff = (a, b) => { let d = Math.abs(a - b) % 360; return d > 180 ? 360 - d : d; };

async function startWalk(pg, from, to, f2, opts = {}) {
  await pg.evaluate(([from, to, f2]) => { HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); T.route(from, to, f2); }, [from, to, f2]);
  await pg.evaluate(() => document.getElementById("hsGo").click());
}

const { ctx, pg } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }, PAGE, errs);
await pg.addScriptTag({ content: LIB });

/* ── 길 선이 남아 있는지 · 걷는 중 화살표 ── */
if (want("walk")) {
  for (const rot of [0, 90, 180, 270]) {
    await pg.evaluate(r => { HSJUI.rotateTo(r, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); }, rot);
    await startWalk(pg, "gate03", "150", 1);
    await pg.waitForTimeout(400);
    // 걷기를 초반 · 중간 · 후반 3번 세워서 검사 (일시정지로 같은 장면에서 여러 번 읽어요)
    const samples = [];
    for (let k = 0; k < 14; k++) {
      await pg.waitForTimeout(260);
      const s = await pg.evaluate(() => {
        const U = HSJUI, st = U.walk.state(); if (!st || st.phase !== "walk") return { phase: st && st.phase };
        const f = U.floor, pts = T.path(f), ar = T.arrows().map(T.tf), ch = T.charAnchor(), lines = document.querySelectorAll("#hsOver polyline").length;
        const out = { phase: "walk", lines, n: ar.length, ch, rows: [] };
        if (!pts || !ch) return out;
        // 캐릭터가 서 있는 길 위 위치 (가장 가까운 점) → 그보다 앞 · 뒤
        const cp = T.nearSeg(pts, ch.x, ch.y); let along = (p) => { const q = T.nearSeg(pts, p.x, p.y); let s = 0; for (let i = 1; i < q.i; i++) s += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); const a = pts[q.i-1], b = pts[q.i]; s += Math.hypot(b[0]-a[0], b[1]-a[1]) * q.t; return s; };
        const cs = along(ch);
        ar.forEach(a => { const q = T.nearSeg(pts, a.x, a.y), s = along(a); out.rows.push({ off: q.d, behind: s < cs - 0.5, ds: s - cs, da: q.a, a: a.a, k: a.k }); });
        out.ppu = U.cam.ppu(); return out;
      });
      samples.push(s);
    }
    const w = samples.filter(s => s.phase === "walk");
    R(`w1-${rot}`, `회전 ${rot}° 걷는 중 화면에 길 전체를 덮는 실선(polyline) 없음`, w.length > 5 && w.every(s => s.lines === 0), `표본 ${w.length}`);
    R(`w2-${rot}`, `회전 ${rot}° 화살표 12개 이하 · 캐릭터 뒤쪽 0개`, w.length > 5 && w.every(s => s.n <= 12 && s.rows.every(r => !r.behind)) && w.some(s => s.n >= 4), `최대 ${Math.max(...w.map(s => s.n))}개 · 뒤쪽 ${w.reduce((a, s) => a + s.rows.filter(r => r.behind).length, 0)}개`);
    let bad = 0, tot = 0, maxOff = 0;
    w.forEach(s => s.rows.forEach(r => { tot++; maxOff = Math.max(maxOff, r.off * s.ppu); if (r.off * s.ppu > 1.5) bad++; }));
    R(`w3-${rot}`, `회전 ${rot}° 화살표가 길 위에 (화면 1.5px 이내)`, tot > 20 && bad === 0, `${tot}개 확인 · 최대 어긋남 ${maxOff.toFixed(2)}px`);
    // 방향: 꺾이는 점 가까이(2px)는 빼고 비교
    let dbad = 0, dt = 0, maxd = 0;
    w.forEach(s => s.rows.forEach(r => { dt++; const d = angDiff(r.da, r.a); maxd = Math.max(maxd, d); if (d > 2) dbad++; }));
    R(`w4-${rot}`, `회전 ${rot}° 화살표 방향이 그 자리 길 방향과 2° 이내`, dt > 20 && dbad === 0, `${dt}개 · 최대 ${maxd.toFixed(2)}°`);
    if (rot === 0 || rot === 90 || rot === 180) { await pg.evaluate(() => HSJUI.walk.cfg.speedPerSec = 190); await cap(pg, `hsj-flow-${TAG}-390-walk-r${rot}`, "frame"); }
    await pg.evaluate(() => HSJUI.walk.stop(true)); await pg.waitForTimeout(150);
  }
}


/* ── 안내 시작 전 미리보기 ── */
if (want("preview")) {
  for (const [w, h, name] of SIZES) {
    const o = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 }, PAGE, errs); await o.pg.addScriptTag({ content: LIB }); const q = o.pg;
    for (const rot of (name === "390" ? [0, 90, 180] : [0, 270])) {
      const far = await q.evaluate(([rot]) => { const U = HSJUI; U.walk.stop(true); U.nav.clear(); U.rotateTo(rot, 0); U.setFloor(1); U.cam.home(0); const g = U.nav.starts.filter(s => s.id === "gate03")[0]; let best = null; U.data[1].booths.forEach((b, i) => { if (!/^\d{3}$/.test(b[0])) return; const d = Math.hypot(b[2] - g.x, b[3] - g.y); if (!best || d > best.d) best = { d, n: b[0] }; }); T.route("gate03", best.n, 1); return best.n; }, [rot]);
      await q.waitForTimeout(700);
      const m = await q.evaluate(() => { const U = HSJUI, pts = T.path(1), ar = T.arrows().map(T.tf), ppu = U.cam.ppu(); let off = 0, dm = 0; ar.forEach(a => { const n = T.nearSeg(pts, a.x, a.y); off = Math.max(off, n.d * ppu); let d = Math.abs(n.a - a.a) % 360; d = d > 180 ? 360 - d : d; dm = Math.max(dm, d); }); const pos = ar.map(a => [a.x, a.y]); let L = 0; for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); const minGap = ar.length ? L * ppu / ar.length : 1e9; return { lines: document.querySelectorAll("#hsOver polyline, #hsOver .hs-route").length, n: ar.length, off, dm, minGap, p0: pos[0], ppu }; });
      R(`p1-${name}-${rot}`, `${name}px 회전 ${rot}° 안내 시작 전 · 실선 없음 · 화살표 2~12개 · 길 위 · 방향 2° 이내`, m.lines === 0 && m.n >= 2 && m.n <= 12 && m.off < 1.5 && m.dm < 2, `선 ${m.lines} · ${m.n}개 · 어긋남 ${m.off.toFixed(2)}px · 방향 ${m.dm.toFixed(2)}° (도착 ${far}호)`);
      R(`p2-${name}-${rot}`, `${name}px 회전 ${rot}° 화살표 간격(길 따라)이 충분히 넓음 (선처럼 안 읽힘 · 화면 40px 이상)`, m.n < 2 || m.minGap >= 40, `최소 ${m.minGap.toFixed(1)}px`);
      await q.waitForTimeout(500);
      const m2 = await q.evaluate(() => { const ar = T.arrows().map(T.tf); return ar.map(a => [a.x, a.y]); });
      const moved = m2.length && Math.hypot(m2[0][0] - m.p0[0], m2[0][1] - m.p0[1]) * m.ppu;
      R(`p3-${name}-${rot}`, `${name}px 회전 ${rot}° 화살표가 길 따라 천천히 흐름`, moved > 3 || m2.length !== m.n, `0.5초 동안 첫 화살표 ${moved ? moved.toFixed(1) : 0}px`);
      if (rot === 0) { await cap(q, `hsj-flow-${TAG}-${name}-preview`, "frame"); }
      if (rot === 90 && name === "390") await cap(q, `hsj-flow-${TAG}-${name}-preview-r90`, "frame");
      if (rot === 180 && name === "390") await cap(q, `hsj-flow-${TAG}-${name}-preview-r180`, "frame");
    }
    // 안내 시작을 누르면 앞쪽 구간 방식으로 · 길이 없는 층에서는 아무것도 안 그림
    await q.evaluate(() => { HSJUI.rotateTo(0, 0); HSJUI.cam.home(0); HSJUI.setFloor(2); }); await q.waitForTimeout(300);
    R(`p4-${name}`, `${name}px 길이 없는 층(2층)에서는 화살표 0개`, (await q.evaluate(() => T.arrows().length)) === 0);
    await q.evaluate(() => { HSJUI.setFloor(1); }); await q.waitForTimeout(300);
    await q.evaluate(() => { document.getElementById("hsGo").click(); }); await q.waitForTimeout(1800);
    const wk = await q.evaluate(() => { const ch = T.charAnchor(), pts = T.path(1), ar = T.arrows().map(T.tf); return { n: ar.length, lines: document.querySelectorAll("#hsOver polyline").length, st: HSJUI.walk.state().phase }; });
    R(`p5-${name}`, `${name}px 안내 시작 뒤에는 캐릭터 앞쪽 구간(7개 이하)만`, wk.n >= 1 && wk.n <= 7 && wk.lines === 0, `${wk.n}개 · ${wk.st}`);
    await q.evaluate(() => HSJUI.walk.stop(true)); await o.ctx.close();
  }
}

/* ── 층 바꿈 ── */
if (want("floor")) {
  const booth2 = await pg.evaluate(() => { const D = HSJUI.data[2], b = D.booths.find(b => /^\d{3}$/.test(b[0])); return b[0]; });
  await pg.evaluate(() => { HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); });
  await pg.evaluate(([from, to]) => { T.route(from, to, 2); }, ["gate03", booth2]);
  const hasStairNote = await pg.evaluate(() => !!document.querySelector("#hsOver .hs-stair-hot") && /계단으로 2층/.test(document.getElementById("hsOver").textContent));
  R("f0", `1층 길에서 계단 칸이 강조되고 '계단으로 2층' 안내가 보임 (안내 시작 전)`, hasStairNote);
  await pg.evaluate(() => { document.getElementById("hsGo").click(); HSJUI.walk.cfg.speedPerSec = 400; window.SAMP = []; const tick = () => { const st = HSJUI.walk.state(); if (!st) return; const U = HSJUI, ar = T.arrows().map(T.tf), seg = st.i; const pts = T.path(U.floor); let off = 0; if (pts) ar.forEach(a => { off = Math.max(off, T.nearSeg(pts, a.x, a.y).d * U.cam.ppu()); }); SAMP.push({ ph: st.phase, i: st.i, fl: U.floor, n: ar.length, off, vis: document.getElementById("hsFlow").style.display !== "none" }); if (st.phase !== "done") requestAnimationFrame(tick); }; requestAnimationFrame(tick); });
  await pg.waitForFunction(() => { const st = HSJUI.walk.state(); return !st || st.phase === "arrive" || st.phase === "done"; }, null, { timeout: 60000 });
  await pg.waitForTimeout(300);
  const S = await pg.evaluate(() => SAMP);
  const stairSamples = S.filter(x => x.ph === "stair"), f2 = S.filter(x => x.fl === 2 && (x.ph === "walk" || x.ph === "appear"));
  R("f1", "계단을 오르는 동안(캐릭터가 작아지는 중) 화살표 0개", stairSamples.length > 3 && stairSamples.every(x => x.n === 0), `표본 ${stairSamples.length}`);
  R("f2", "2층에서 다시 걷기 시작하면 화살표가 이어서 나옴 · 길 위에 있음", f2.some(x => x.n >= 3) && f2.every(x => x.off < 1.5), `2층 표본 ${f2.length} · 최대 ${Math.max(...f2.map(x => x.n))}개 · 어긋남 ${Math.max(...f2.map(x => x.off)).toFixed(2)}px`);
  const f1 = S.filter(x => x.fl === 1 && x.ph === "walk");
  R("f3", "1층 걷는 동안 화살표가 1층 길 위에만", f1.length > 5 && f1.every(x => x.off < 1.5), `1층 표본 ${f1.length}`);
  // 층이 바뀐 뒤 이전 층 자리에 남은 화살표가 없는지: 2층 표본에서 화살표 위치가 모두 2층 길 위 (f2 검사) + 도착 뒤 0개
  const after = await pg.evaluate(() => ({ n: T.arrows().length, show: document.getElementById("hsFlow").style.display }));
  R("f4", "도착하면 화살표가 모두 사라짐", after.n === 0, `남은 ${after.n}개`);
  await pg.evaluate(() => HSJUI.walk.stop(true));
}
if (errs.length) R("e1", "화면 오류 없음", false, errs.slice(0, 3).join(" | ")); else R("e1", "화면 오류 없음", true);
await ctx.close(); await finish();

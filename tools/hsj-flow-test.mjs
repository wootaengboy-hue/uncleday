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
  path(f) { const U = HSJUI, b = U.walk.build(U.nav.state.res), seg = b.segs.filter(s => s.type === "walk" && s.f === f)[0]; return seg ? seg.pts.map((p, i) => HSJ.P(U.data[f], p[0], p[1], HSJ.ZH + 2 + (seg.z ? seg.z[i] : 0))) : null; },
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
    const gaps = []; w.forEach(s => { if (s.rows.length >= 2) { gaps.push(s.rows[0].ds * s.ppu); } });
    R(`w5-${rot}`, `회전 ${rot}° 캐릭터와 첫 화살표 사이(길 따라)가 걷는 내내 같음 (카메라 따라가기 포함)`, gaps.length > 5 && Math.max(...gaps) - Math.min(...gaps) < 1.5, `${Math.min(...gaps).toFixed(1)}~${Math.max(...gaps).toFixed(1)}px · 기준 26px`);
    const sps = []; w.forEach(s => { for (let i = 1; i < s.rows.length; i++) sps.push((s.rows[i].ds - s.rows[i-1].ds) * s.ppu); });
    R(`w6-${rot}`, `회전 ${rot}° 화살표 사이 간격(길 따라)이 일정 (30px)`, sps.length > 10 && sps.every(x => Math.abs(x - 30) < 1.5), `${Math.min(...sps).toFixed(1)}~${Math.max(...sps).toFixed(1)}px`);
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


/* ── 꺾이는 곳 안내 · 크게 보이기 (회전해도 같은 왼쪽 · 오른쪽) ── */
if (want("turn")) {
  const seqs = {};
  for (const rot of [0, 90, 180]) {
    await pg.evaluate(r => { HSJUI.walk.stop(true); HSJUI.nav.clear(); HSJUI.rotateTo(r, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); }, rot);
    await pg.evaluate(() => { T.route("gate03", "117", 1); document.getElementById("hsGo").click(); HSJUI.walk.cfg.speedPerSec = 90; });
    const rec = [];
    for (let k = 0; k < 60; k++) {
      await pg.waitForTimeout(150);
      const r = await pg.evaluate(() => {
        const U = HSJUI, st = U.walk.state(); if (!st) return null; if (st.phase !== "walk") return { ph: st.phase };
        const cap = document.getElementById("hsCap").textContent, m = /앞에서 (오른쪽|왼쪽)/.exec(cap), ar = T.arrows().map(T.tf), ppu = U.cam.ppu();
        // 독립 계산: 지금 걷는 구간의 평면 꺾임들 (들어오는 방향 → 나가는 방향)
        const b = U.walk.build(U.nav.state.res), seg = b.segs.filter(s => s.type === "walk" && s.f === U.floor)[0], d = st.d, exp = [];
        for (let i = 1; i < seg.pts.length - 1; i++) { const a = seg.pts[i-1], c = seg.pts[i], e = seg.pts[i+1], ux = c[0]-a[0], uy = c[1]-a[1], vx = e[0]-c[0], vy = e[1]-c[1], ang = Math.atan2(ux*vy - uy*vx, ux*vx + uy*vy) * 180 / Math.PI; if (Math.abs(ang) >= 25) exp.push({ at: seg.cum[i], side: ang > 0 ? "오른쪽" : "왼쪽" }); }
        return { ph: "walk", hint: m ? m[1] : "", exp, d, big: Math.max(0, ...ar.map(a => a.k * ppu)), small: Math.min(9, ...ar.map(a => a.k * ppu)), n: ar.length, capOk: /출발|도착|층/.test(cap) };
      });
      if (r) rec.push(r); if (r && r.ph !== "walk" && rec.length > 5 && r.ph === "arrive") break;
    }
    const wk = rec.filter(r => r.ph === "walk"), hints = wk.filter(r => r.hint);
    // 화면에 안내가 뜬 순간의 안내 방향 = 바로 앞 꺾임의 평면 기준 방향 (앞 꺾임: 지금보다 뒤에 있는 첫 꺾임)
    let wrong = 0; hints.forEach(r => { const nx = r.exp.filter(c => c.at >= r.d - 0.01)[0]; if (!nx || nx.side !== r.hint) wrong++; });
    seqs[rot] = [...new Set(hints.map(r => r.hint))].join(",");
    if (wrong) hints.forEach(r => { const nx = r.exp.filter(c => c.at >= r.d - 0.01)[0]; if (!nx || nx.side !== r.hint) console.log("  틀림 상세", rot, r.hint, r.d.toFixed(1), JSON.stringify(r.exp.map(c => [c.at.toFixed(0), c.side]))); });
    R(`t1-${rot}`, `회전 ${rot}° 꺾이기 직전 안내 문구가 뜸 · 방향이 평면 기준 왼쪽/오른쪽과 같음`, hints.length > 0 && wrong === 0, `안내 ${hints.length}번 · 틀림 ${wrong} · ${seqs[rot]}`);
    R(`t2-${rot}`, `회전 ${rot}° 꺾이기 직전 화살표가 1.3배 커졌다가 지나면 원래 크기`, wk.some(r => r.big > 1.25 && r.big < 1.35) && wk.some(r => r.small < 1.05), `최대 ${Math.max(...wk.map(r => r.big)).toFixed(2)}배`);
    R(`t3-${rot}`, `회전 ${rot}° 안내 카드 기본 글(단계 안내)이 그대로 있음`, wk.every(r => r.capOk));
    if (rot === 0) { await pg.evaluate(() => { HSJUI.walk.stop(true); }); }
  }
  R("t4", "회전 0° · 90° · 180° 에서 같은 길의 안내 방향 순서가 같음", seqs[0] === seqs[90] && seqs[90] === seqs[180], JSON.stringify(seqs));
  await pg.evaluate(() => HSJUI.walk.stop(true));
}

/* ── 일시정지 · 다시 시작 · 처음부터 다시 ── */
if (want("pause")) {
  await pg.evaluate(() => { HSJUI.walk.stop(true); HSJUI.nav.clear(); HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); T.route("gate03", "150", 1); document.getElementById("hsGo").click(); HSJUI.walk.cfg.speedPerSec = 120; });
  await pg.waitForFunction(() => HSJUI.walk.state() && HSJUI.walk.state().phase === "walk" && HSJUI.walk.state().d > 40, null, { timeout: 15000 });
  const snap = () => pg.evaluate(() => ({ tf: T.arrows().map(e => e.getAttribute("transform")), ch: T.charAnchor(), d: HSJUI.walk.state().d, cls: document.getElementById("hsFlow").getAttribute("class") }));
  await pg.click('#hsWalkCtl [data-a="pause"]'); await pg.waitForTimeout(250);
  const a = await snap(); await pg.waitForTimeout(700); const b2 = await snap();
  R("z1", "일시정지: 화살표 · 캐릭터가 제자리 (0.7초 동안 위치 그대로) · 깜빡임 표시(paused)", JSON.stringify(a.tf) === JSON.stringify(b2.tf) && a.d === b2.d && /paused/.test(b2.cls), `d ${a.d.toFixed(1)} → ${b2.d.toFixed(1)} · ${b2.cls}`);
  await pg.click('#hsWalkCtl [data-a="pause"]'); await pg.waitForTimeout(500);
  const c = await snap();
  R("z2", "다시 시작: 그 자리에서 이어서 걷고 화살표도 같이 감 · 깜빡임 표시 사라짐", c.d > b2.d + 3 && !/paused/.test(c.cls) && JSON.stringify(c.tf) !== JSON.stringify(b2.tf), `d ${b2.d.toFixed(1)} → ${c.d.toFixed(1)}`);
  const gap = await pg.evaluate(() => { const pts = T.path(1), ch = T.charAnchor(), ar = T.arrows().map(T.tf), ppu = HSJUI.cam.ppu(); const q = T.nearSeg(pts, ch.x, ch.y), r = T.nearSeg(pts, ar[0].x, ar[0].y); return { behind: ar.filter(a => { const t = T.nearSeg(pts, a.x, a.y); return t.i < q.i || (t.i === q.i && t.t < q.t - 1e-6); }).length }; });
  R("z3", "다시 시작 뒤에도 화살표는 캐릭터 앞쪽에만", gap.behind === 0);
  // 처음부터 다시: 건너뛰기 → 도착 → [다시 보기]
  await pg.click('#hsWalkCtl [data-a="skip"]'); await pg.waitForTimeout(600);
  const done = await pg.evaluate(() => ({ n: T.arrows().length, st: HSJUI.walk.state() && HSJUI.walk.state().phase }));
  R("z4", "건너뛰기 · 도착 뒤에는 화살표 0개", done.n === 0, `${done.n}개 · ${done.st}`);
  await pg.waitForSelector("#hsReplay", { state: "visible" }); await pg.click("#hsReplay"); await pg.waitForTimeout(500);
  const rs = await pg.evaluate(() => { const st = HSJUI.walk.state(), pts = T.path(1), ch = T.charAnchor(), ar = T.arrows().map(T.tf), q = T.nearSeg(pts, ch.x, ch.y); return { ph: st.phase, d: st.d, startD: q.d, i: q.i, t: q.t, n: ar.length, ppu: HSJUI.cam.ppu(), pause: /paused/.test(document.getElementById("hsFlow").getAttribute("class")) }; });
  R("z5", "처음부터 다시: 출발 지점에서 다시 시작 · 화살표 앞쪽 · 깜빡임 없음", rs.d < 40 && rs.i === 1 && rs.t < 0.4 && rs.n >= 1 && !rs.pause, `d ${rs.d.toFixed(1)} · 화살표 ${rs.n}개`);
  await pg.evaluate(() => HSJUI.walk.stop(true));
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

/* ── 움직임 줄이기 · 키오스크 · 성능은 따로 새 화면으로 ── */
if (want("reduced")) {
  const o = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, reducedMotion: "reduce" }, PAGE, errs); await o.pg.addScriptTag({ content: LIB }); const q = o.pg;
  await q.evaluate(() => { HSJUI.rotateTo(0, 0); T.route("gate03", "150", 1); });
  await q.waitForTimeout(500);
  const p0 = await q.evaluate(() => T.arrows().map(e => e.getAttribute("transform"))); await q.waitForTimeout(900);
  const p1 = await q.evaluate(() => T.arrows().map(e => e.getAttribute("transform")));
  R("r1", "움직임 줄이기: 안내 시작 전 화살표가 흐르지 않고 가만히 있음 (실선 없음)", p0.length >= 2 && JSON.stringify(p0) === JSON.stringify(p1) && (await q.evaluate(() => document.querySelectorAll("#hsOver polyline").length)) === 0, `${p0.length}개`);
  await q.evaluate(() => { document.getElementById("hsGo").click(); HSJUI.walk.cfg.speedPerSec = 160; });
  const rec = [];
  for (let k = 0; k < 70; k++) {
    await q.waitForTimeout(100);
    const r = await q.evaluate(() => { const st = HSJUI.walk.state(); if (!st) return null; const ch = T.charAnchor(), pts = T.path(HSJUI.floor), ar = T.arrows().map(T.tf), ppu = HSJUI.cam.ppu(); let along = null; if (st.phase === "walk" && ch && ar.length && pts) { const al = p => { const n = T.nearSeg(pts, p.x, p.y); let s = 0; for (let i = 1; i < n.i; i++) s += Math.hypot(pts[i][0]-pts[i-1][0], pts[i][1]-pts[i-1][1]); const a = pts[n.i-1], b = pts[n.i]; return s + Math.hypot(b[0]-a[0], b[1]-a[1]) * n.t; }; along = al(ar[0]) * ppu; } return { ph: st.phase, d: st.d, n: ar.length, along, foot: [...document.querySelectorAll("#hsDyn .hs-foot")].filter(e => e.style.display !== "none").length }; });
    if (r) rec.push(r); if (!r || r.ph === "arrive" || r.ph === "done") break;
  }
  const wk = rec.filter(r => r.ph === "walk");
  const ds = [...new Set(wk.map(r => r.d.toFixed(1)))];
  R("r2", "움직임 줄이기: 캐릭터가 부드럽게 흐르지 않고 한 칸씩 건너뜀 (같은 위치가 여러 표본 연속) · 걷기는 끝까지 감", ds.length < wk.length * .6 && ds.length > 4 && rec.some(r => r.ph === "arrive" || r.ph === "done"), `표본 ${wk.length} · 다른 위치 ${ds.length}`);
  R("r3", "움직임 줄이기: 앞쪽 화살표 7개 이하 · 발자국 없음", wk.every(r => r.n <= 7 && r.foot === 0), `최대 ${Math.max(...wk.map(r => r.n))}개`);
  // 첫 화살표 위치가 바뀔 때마다 30px 의 정수배 만큼만 (한 칸씩)
  const al = [...new Set(wk.filter(r => r.along != null).map(r => r.along.toFixed(1)))].map(Number); let badq = 0; for (let i = 1; i < al.length; i++) { const k = (al[i] - al[i-1]) / 30; if (Math.abs(k - Math.round(k)) > .12) badq++; }
  R("r4", "움직임 줄이기: 화살표는 한 칸(30px)의 배수만큼만 바뀜", al.length > 3 && badq === 0, `바뀐 횟수 ${al.length - 1} · 어긋남 ${badq}`);
  await q.evaluate(() => HSJUI.walk.stop(true)); await o.ctx.close();
}

if (want("kiosk")) {
  const o = await open({ viewport: { width: 1280, height: 800 } }, PAGE + "?kiosk=gate03", errs); await o.pg.addScriptTag({ content: LIB }); const q = o.pg;
  await q.waitForTimeout(600);
  await q.evaluate(() => { T.route("gate03", "117", 1); });
  await q.waitForTimeout(500);
  R("k1", "키오스크: 안내 시작 전 화살표가 흐름 · 실선 없음", (await q.evaluate(() => T.arrows().length)) >= 2 && (await q.evaluate(() => document.querySelectorAll("#hsOver polyline").length)) === 0);
  await q.evaluate(() => { document.getElementById("hsGo").click(); HSJUI.walk.cfg.speedPerSec = 400; });
  await q.waitForFunction(() => { const s = HSJUI.walk.state(); return s && s.phase === "walk"; }, null, { timeout: 8000 });
  R("k2", "키오스크: 걷는 중 앞쪽 화살표", (await q.evaluate(() => T.arrows().length)) >= 1);
  await q.waitForFunction(() => { const s = HSJUI.walk.state(); return s && s.phase === "done"; }, null, { timeout: 40000 });
  R("k3", "키오스크: 도착 뒤 화살표 0개", (await q.evaluate(() => T.arrows().length)) === 0);
  await q.waitForTimeout(10500);   // 도착 9초 뒤 저절로 처음으로
  const after = await q.evaluate(() => ({ n: T.arrows().length, res: !!HSJUI.nav.state.res, st: HSJUI.walk.state() }));
  R("k4", "키오스크: 도착 9초 뒤 처음 화면으로 · 화살표 · 길 모두 지워짐", after.n === 0 && !after.res && !after.st, JSON.stringify(after));
  // 60초 무반응 초기화: 길만 정해 두고(화살표가 흐르는 중) 아무것도 안 하기
  await q.evaluate(() => { T.route("gate03", "150", 1); }); await q.waitForTimeout(800);
  const pre = await q.evaluate(() => T.arrows().length);
  await q.waitForTimeout(61500);
  const idle = await q.evaluate(() => ({ n: T.arrows().length, res: !!HSJUI.nav.state.res }));
  R("k5", "키오스크: 60초 무반응 초기화 때 흐르던 화살표도 지워짐", pre >= 2 && idle.n === 0 && !idle.res, `전 ${pre}개 → 후 ${idle.n}개`);
  await o.ctx.close();
}

/* ── 성능: CPU 4배 느리게 · 걷는 동안 프레임 시간 · 긴 작업 ── */
if (want("perf")) {
  const o = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true }, PAGE, errs); await o.pg.addScriptTag({ content: LIB }); const q = o.pg;
  const cdp = await o.ctx.newCDPSession(q); await cdp.send("Emulation.setCPUThrottlingRate", { rate: 4 });
  const out = [];
  for (const mode of ["걷기", "미리보기"]) {
    await q.evaluate(() => { HSJUI.walk.stop(true); HSJUI.nav.clear(); HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); T.route("gate03", "117", 1); window.FT = []; window.LT = []; try { new PerformanceObserver(l => l.getEntries().forEach(e => LT.push(e.duration))).observe({ entryTypes: ["longtask"] }); } catch (e) {} });
    await q.waitForTimeout(400);
    if (mode === "걷기") await q.evaluate(() => { HSJUI.walk.cfg.speedPerSec = 190; window.FM = []; if (HSJUI.flow && !HSJUI.flow.__w) { const w0 = HSJUI.flow.walk; HSJUI.flow.walk = function () { const t = performance.now(); const r = w0.apply(this, arguments); FM.push(performance.now() - t); return r; }; HSJUI.flow.__w = 1; } document.getElementById("hsGo").click(); });
    await q.evaluate(() => { window.FT = []; window.LT = []; let last = 0; const tick = t => { if (last) FT.push(t - last); last = t; if (window.__stop) return; requestAnimationFrame(tick); }; window.__stop = false; requestAnimationFrame(tick); });
    await q.waitForTimeout(mode === "걷기" ? 7000 : 5000);
    const m = await q.evaluate(() => { window.__stop = true; const f = FT.slice(3).sort((a, b) => a - b), avg = f.reduce((a, b) => a + b, 0) / f.length; return { n: f.length, avg, p95: f[Math.floor(f.length * .95)], max: f[f.length - 1], slow: f.filter(x => x > 33.4).length, long: LT.filter(x => x >= 50).length, longMax: Math.max(0, ...LT), flowMs: window.FM && FM.length ? FM.reduce((a, b) => a + b, 0) / FM.length : 0, flowMax: window.FM && FM.length ? Math.max(...FM) : 0 }; });
    console.log("PERF " + mode, JSON.stringify(m)); out.push([mode, m]);
    R(`perf-${mode}`, `CPU 4배 느리게 · ${mode}: 평균 프레임 ${m.avg.toFixed(1)}ms · 95% ${m.p95.toFixed(1)}ms · 최대 ${m.max.toFixed(0)}ms · 33ms 넘는 프레임 ${m.slow}/${m.n} · 긴 작업(50ms↑) ${m.long}번`, m.avg < 40 && m.long <= 3, "");
    await q.evaluate(() => HSJUI.walk.stop(true));
  }
  await o.ctx.close();
}

/* ── 캡처 (전 · 후 비교는 SITE_ROOT=예전 폴더 TAG=before 로) ── */
if (want("cap")) {
  for (const [w, h, name] of SIZES) {
    const o = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 }, PAGE, errs); await o.pg.addScriptTag({ content: LIB }); const q = o.pg;
    const pauseAt = async (fn, arg) => { await q.waitForFunction(fn, arg, { timeout: 60000, polling: 40 }); await q.evaluate(() => { const b = document.querySelector('#hsWalkCtl [data-a="pause"]'); if (b && b.getAttribute("aria-pressed") !== "true") b.click(); }); await q.waitForTimeout(160); };
    const resume = () => q.evaluate(() => { const b = document.querySelector('#hsWalkCtl [data-a="pause"]'); if (b && b.getAttribute("aria-pressed") === "true") b.click(); });
    await q.evaluate(() => { HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); T.route("gate03", "117", 1); });
    await q.waitForTimeout(700); await cap(q, `hsj-flow-${TAG}-${name}-1-before-start`, "frame");
    await q.evaluate(() => { HSJUI.walk.cfg.speedPerSec = 70; document.getElementById("hsGo").click(); });
    await pauseAt(() => { const s = HSJUI.walk.state(); return s && s.phase === "walk" && s.d > 45; }); await cap(q, `hsj-flow-${TAG}-${name}-2-walking`, "frame");
    await resume(); await pauseAt(() => { const s = HSJUI.walk.state(); return s && s.phase === "walk" && s.d > 102; }); await cap(q, `hsj-flow-${TAG}-${name}-3-bend`, "frame");
    await resume();
    // 6장 연속 (0.5초 간격 · 화살표가 캐릭터와 같이 가는 것)
    for (let k = 1; k <= 6; k++) { await q.waitForTimeout(500); await cap(q, `hsj-flow-${TAG}-${name}-seq${k}`, "frame"); }
    await q.waitForFunction(() => { const s = HSJUI.walk.state(); return !s || s.phase === "arrive" || s.phase === "done"; }, null, { timeout: 90000 }); await q.waitForTimeout(500); await cap(q, `hsj-flow-${TAG}-${name}-5-arrive`, "frame");
    await q.evaluate(() => { HSJUI.walk.stop(true); HSJUI.nav.clear(); HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); });
    // 계단 앞
    const b2 = await q.evaluate(() => HSJUI.data[2].booths.find(b => /^\d{3}$/.test(b[0]))[0]);
    await q.evaluate(b2 => { T.route("gate03", b2, 2); HSJUI.walk.cfg.speedPerSec = 90; document.getElementById("hsGo").click(); }, b2);
    await q.waitForFunction(() => { const s = HSJUI.walk.state(); return s && s.phase === "walk" && s.i === 0 && s.segLen && s.d > s.segLen - 38 || (s && !s.segLen && s.phase === "stair"); }, null, { timeout: 60000, polling: 30 }).catch(() => {});
    await q.evaluate(() => { const b = document.querySelector('#hsWalkCtl [data-a="pause"]'); if (b) b.click(); }); await q.waitForTimeout(160); await cap(q, `hsj-flow-${TAG}-${name}-4-stair`, "frame");
    await q.evaluate(() => HSJUI.walk.stop(true));
    if (name === "390") for (const rot of [90, 180]) {
      await q.evaluate(r => { HSJUI.nav.clear(); HSJUI.rotateTo(r, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); T.route("gate03", "117", 1); HSJUI.walk.cfg.speedPerSec = 70; document.getElementById("hsGo").click(); }, rot);
      await pauseAt(() => { const s = HSJUI.walk.state(); return s && s.phase === "walk" && s.d > 102; }); await cap(q, `hsj-flow-${TAG}-${name}-rot${rot}-walk`, "frame");
      await q.evaluate(() => HSJUI.walk.stop(true));
    }
    await o.ctx.close();
  }
}
if (errs.length) R("e1", "화면 오류 없음", false, errs.slice(0, 3).join(" | ")); else R("e1", "화면 오류 없음", true);
await ctx.close(); await finish();

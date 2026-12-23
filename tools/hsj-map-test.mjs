// 한시장 지도 자동 시험 · 계단 그림 / 회전 / 휴대폰 버튼 / 두 손가락 비틀기 / 키오스크 입구별 회전
//   사용: node tools/hsj-map-test.mjs <stairs|rot|phone|twist|kiosk|all>   (TAG=before|after 로 캡처 이름 · SITE_ROOT 로 예전 폴더 시험)
//   화면은 가짜 데이터 없이 실제 업체 자료이고, 캡처에는 "테스트 데이터" 표시가 붙어요.
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const which = process.argv[2] || "all", TAG = process.env.TAG || "after", errs = [];
const want = k => which === "all" || which === k;
const SIZES = [[390, 844, "390"], [1440, 900, "1440"]];

/* ── 1. 계단 ── */
if (want("stairs")) {
  for (const [w, h, name] of SIZES) {
    const { ctx, pg } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 }, PAGE, errs);
    for (const f of [1, 2]) {
      await pg.evaluate(f => { HSJUI.setFloor(f); HSJUI.cam.home(0); HSJUI.frame.scrollIntoView({ block: "center" }); }, f); await pg.waitForTimeout(400);
      await cap(pg, `hsj-stairs-${TAG}-${name}-f${f}`, "frame");
      if (TAG !== "after" || !(await pg.evaluate(() => !!HSJ.stairInfo))) continue;
      const info = await pg.evaluate(f => {
        const D = HSJUI.data[f], out = [];
        D.stairs.forEach((w, i) => { if (HSJ.isRim(D, i)) return; const I = HSJ.stairInfo(D, i); out.push({ i, name: D.stairsNames[i], n: I.n, dir: I.dir, def: I.def, dom: document.querySelectorAll('#hsBase .hs-stair[data-s="' + i + '"]').length }); });
        return out;
      }, f);
      R(`s1-${name}-f${f}`, `${f}층 계단 ${info.length}개 · 단 수 5~8 · 그린 단 = 정한 단`, info.length > 0 && info.every(x => x.n >= 5 && x.n <= 8 && x.dom === x.n), info.map(x => x.name + ":" + x.n + x.dir).join(" "));
      if (name === "1440") console.log("STAIRS f" + f, JSON.stringify(info));
      // 이름표가 호수 번호 · 시설 표시를 가리는지 (배율 3가지)
      for (const z of [1, 2.4, 4.5]) {
        const bad = await pg.evaluate(async z => {
          HSJUI.cam.set(z, HSJUI.cam.b.x + HSJUI.cam.b.w * .3, HSJUI.cam.b.y + HSJUI.cam.b.h * .4); HSJUI.drawText(true); HSJUI.redraw(); await new Promise(r => setTimeout(r, 350));
          const L = [...document.querySelectorAll("#hsOver .hs-stl")].filter(e => e.style.visibility !== "hidden" && !e.classList.contains("hs-stl-hot")), T = [...document.querySelectorAll("#hsText .hs-bn,#hsOver .hs-f")].map(e => e.getBoundingClientRect()); let n = 0;
          const LR = L.map(l => l.getBoundingClientRect()); LR.forEach((r, a) => LR.forEach((q, c) => { if (c > a && r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) n++; }));
          L.forEach(l => { const r = l.getBoundingClientRect(); if (T.some(t => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top)) n++; }); return { n, shown: L.length };
        }, z);
        R(`s2-${name}-f${f}-z${z}`, `${f}층 배율 ${z} 보이는 계단 이름표(${bad.shown}개)가 번호 · 시설을 가린 수 · 이름표끼리 겹친 수 = 0`, bad.n === 0, "가림 " + bad.n);
      }
    }
    await ctx.close();
  }
}

/* ── 2. 회전 0 / 90 / 180 / 270 ── */
if (want("rot")) {
  const { ctx, pg } = await open({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 }, PAGE, errs);
  await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "start" })); await pg.waitForTimeout(200);
  const base = {};   // 0° 일 때 겹친 글자 수 (층 · 배율별)
  let seed = 12345; const rnd = () => (seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff;
  for (const rot of [0, 90, 180, 270]) {
    await pg.evaluate(r => HSJUI.rotateTo(r, 0), rot); await pg.waitForTimeout(150);
    const cur = await pg.evaluate(() => HSJ.rot()); R(`r0-${rot}`, `회전 ${rot}° 로 바뀜`, Math.abs(cur - rot) < 0.01, "지금 " + cur);
    if (rot === 90 || rot === 180) { for (const f of [1, 2]) { await pg.evaluate(f => { HSJUI.setFloor(f); HSJUI.cam.home(0); }, f); await pg.waitForTimeout(250); await cap(pg, `hsj-rot-${TAG}-1440-f${f}-r${rot}`, "frame"); } }
    for (const f of [1, 2]) {
      await pg.evaluate(f => { HSJUI.setFloor(f); HSJUI.cam.home(0); }, f); await pg.waitForTimeout(250);
      // 가림 · 잘림: 지도 전체가 틀 안에 있는지
      const clip = await pg.evaluate(() => { const fr = HSJUI.frame.getBoundingClientRect(), bb = document.getElementById("hsBase").getBoundingClientRect(); return { l: bb.left - fr.left, t: bb.top - fr.top, r: fr.right - bb.right, b: fr.bottom - bb.bottom }; });
      R(`r1-${rot}-f${f}`, `${f}층 회전 ${rot}° 처음 화면에서 지도가 틀 밖으로 잘리지 않음`, clip.l >= -1.5 && clip.t >= -1.5 && clip.r >= -1.5 && clip.b >= -1.5, JSON.stringify(Object.fromEntries(Object.entries(clip).map(([k, v]) => [k, Math.round(v)]))));
      for (const z of [1, 2.6]) {
        await pg.evaluate(z => { const c = HSJUI.cam; c.set(z, c.b.x + c.b.w / 2, c.b.y + c.b.h / 2); HSJUI.drawText(true); }, z); await pg.waitForTimeout(200);
        const st = await pg.evaluate(() => {
          const T = [...document.querySelectorAll("#hsText .hs-bn")]; let skew = 0, up = 0; const rs = [];
          T.forEach(t => { const m = t.getScreenCTM(); if (Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6 || m.a <= 0 || m.d <= 0) skew++; else up++; rs.push(t.getBoundingClientRect()); });
          let ov = 0; for (let i = 0; i < rs.length; i++) for (let j = i + 1; j < rs.length; j++) { const a = rs[i], b = rs[j]; if (a.left < b.right - .5 && a.right > b.left + .5 && a.top < b.bottom - .5 && a.bottom > b.top + .5) ov++; }
          return { n: T.length, skew, up, ov };
        });
        const key = f + "/" + z; if (rot === 0) base[key] = st;
        R(`r2-${rot}-f${f}-z${z}`, `${f}층 회전 ${rot}° 배율 ${z} 호수 글자 ${st.n}개 모두 똑바로(기울기 0)`, st.n > 0 && st.skew === 0, "기울어진 글자 " + st.skew);
        R(`r3-${rot}-f${f}-z${z}`, `${f}층 회전 ${rot}° 배율 ${z} 겹친 글자 수가 0° 보다 늘지 않음`, st.ov <= base[key].ov, `겹침 ${st.ov} (0°: ${base[key].ov}) · 보이는 글자 ${st.n} (0°: ${base[key].n})`);
      }
    }
    // 눌러서 고르기 (층마다 무작위 20칸): 화면 좌표 → 평면 좌표로 되돌렸을 때 그 칸 안 + 실제로 그 칸이 선택됨
    for (const f of [1, 2]) {
      await pg.evaluate(f => { HSJUI.setFloor(f); HSJUI.cam.home(0); }, f); await pg.waitForTimeout(200);
      const nb = await pg.evaluate(f => HSJUI.data[f].booths.length, f); let okSel = 0, okInv = 0, skipped = 0; const bad = [];
      for (let n = 0; n < 20; n++) {
        const i = Math.floor(rnd() * nb), ox = (rnd() - .5) * .5, oy = (rnd() - .5) * .5;
        const pos = await pg.evaluate(([f, i, ox, oy]) => {
          const U = HSJUI, D = U.data[f], b = D.booths[i], c = HSJ.P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, HSJ.ZH), cam = U.cam, ppu = cam.ppu(2.8);
          cam.set(2.8, c[0] - ox * cam.W / ppu, c[1] - oy * cam.H / ppu); U.sel = null;
          const s = cam.toScreen(c[0], c[1]), svgp = cam.toSvg(s[0], s[1]), pl = HSJ.unP(D, svgp[0], svgp[1], HSJ.ZH), fr = U.frame.getBoundingClientRect();
          const top = document.elementFromPoint(s[0], s[1]), cov = !!(top && top.closest && top.closest("g[data-f],g[data-s]"));   // 시설 아이콘 · 계단이 칸 윗면 한가운데를 덮으면 그 칸은 건너뜀(진짜 겹침)
          return { cov, x: s[0], y: s[1], inFrame: s[0] > fr.left + 6 && s[0] < fr.right - 6 && s[1] > fr.top + 6 && s[1] < fr.bottom - 6, inv: pl[0] >= b[2] - .5 && pl[0] <= b[2] + b[4] + .5 && pl[1] >= b[3] - .5 && pl[1] <= b[3] + b[5] + .5 };
        }, [f, i, ox, oy]);
        if (!pos.inFrame || pos.cov) { n--; skipped++; continue; }
        await pg.mouse.click(pos.x, pos.y); await pg.waitForTimeout(60);
        const sel = await pg.evaluate(() => HSJUI.sel && JSON.stringify([HSJUI.sel.f, HSJUI.sel.i]));
        if (sel === JSON.stringify([f, i])) okSel++; else bad.push(i + "→" + sel); if (pos.inv) okInv++;
      }
      R(`r4-${rot}-f${f}`, `${f}층 회전 ${rot}° 무작위 20칸 누르기 → 그 칸이 골라짐`, okSel === 20, okSel + "/20 · 아이콘이 덮어 건너뛴 칸 " + skipped + (bad.length ? " 틀린 칸 " + bad.slice(0, 4).join(",") : ""));
      R(`r5-${rot}-f${f}`, `${f}층 회전 ${rot}° 화면 → 평면 되돌리기가 그 칸 안`, okInv === 20, okInv + "/20");
    }
    // 호수 찾기 → 이동 · 확대
    for (const q of ["120", "27"]) {
      await pg.evaluate(() => { HSJUI.setFloor(1); HSJUI.cam.home(0); }); await pg.waitForTimeout(150);
      await pg.fill("#hsQ", q); await pg.press("#hsQ", "Enter"); await pg.waitForTimeout(900);
      const r = await pg.evaluate(q => {
        const U = HSJUI, r = HSJ.find(U.data, q, 1), D = U.data[r[0]], b = D.booths[r[1]], c = HSJ.P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, HSJ.ZH), s = U.cam.toScreen(c[0], c[1]), fr = U.frame.getBoundingClientRect();
        return { z: U.cam.z, dx: (s[0] - (fr.left + fr.width / 2)) / fr.width, dy: (s[1] - (fr.top + fr.height / 2)) / fr.height, sel: JSON.stringify(U.sel) === JSON.stringify({ f: r[0], i: r[1] }) };
      }, q);
      R(`r6-${rot}-${q}`, `회전 ${rot}° '${q}' 찾기 → 선택 · 가운데로 이동 · 확대`, r.sel && r.z >= 1.59 && Math.abs(r.dx) < .12 && Math.abs(r.dy) < .15, `z ${r.z.toFixed(2)} 가운데에서 ${r.dx.toFixed(2)}, ${r.dy.toFixed(2)}`);
    }
    // 내 위치 · 길 · 도착 표시가 같은 칸 위에
    const mk = await pg.evaluate(() => {
      const U = HSJUI, D = U.data[1], i = HSJ.find(U.data, "120", 1)[1], b = D.booths[i], cx = b[2] + b[4] / 2, cy = b[3] + b[5] / 2;
      U.setFloor(1); U.sel = null; U.cam.home(0); U.o.youAt = { f: 1, x: cx, y: cy }; U.o.routeSteps = [{ f: 1, pts: [[cx - 60, cy], [cx, cy]] }]; U.redraw();
      const you = document.querySelector("#hsOver .hs-you"), rr = you.getBoundingClientRect(), sc = [rr.left + rr.width / 2, rr.top + rr.height / 2], sp = U.cam.toSvg(sc[0], sc[1]), pl = HSJ.unP(D, sp[0], sp[1], HSJ.ZH + 2);
      const pts = document.querySelector("#hsOver polyline.hs-route").getAttribute("points").split(" ").map(t => t.split(",").map(Number)), want = HSJ.P(D, cx - 60, cy, HSJ.ZH + 1);
      U.o.youAt = null; U.o.routeSteps = null; U.redraw();
      return { d: Math.hypot(pl[0] - cx, pl[1] - cy), rd: Math.hypot(pts[0][0] - want[0], pts[0][1] - want[1]) };
    });
    R(`r7-${rot}`, `회전 ${rot}° 내 위치 표시 · 길 시작점이 그 칸의 정확한 자리`, mk.d < 1.5 && mk.rd < 0.1, `내 위치 어긋남 ${mk.d.toFixed(2)} · 길 ${mk.rd.toFixed(2)}`);
  }
  // 걷는 캐릭터: 걷는 도중에 돌려도 같은 평면 자리
  await pg.evaluate(() => { HSJUI.rotateTo(0, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); });
  const started = await pg.evaluate(() => {
    const U = HSJUI, N = U.nav; N.setFrom(N.starts.filter(s => s.id === "gate03")[0]); const i = HSJ.find(U.data, "150", 1)[1]; N.setTo(N.place.booth(1, i));
    if (!N.state.res) return false; U.walk.start(N.state.res, N.state.from, N.state.to); return true;
  });
  await pg.waitForTimeout(2200);
  const pauseBtn = pg.locator('#hsWalkCtl [data-a="pause"]'); if (await pauseBtn.count()) await pauseBtn.first().click({ timeout: 2000 }).catch(() => {}); await pg.waitForTimeout(150);
  const where = () => pg.evaluate(() => { const c = document.querySelector("#hsDyn .hs-char"); if (!c || c.style.display === "none") return null; const D = HSJUI.data[HSJUI.floor], p = HSJ.unP(D, +c.getAttribute("data-ax"), +c.getAttribute("data-ay"), HSJ.ZH + 2); return { x: p[0], y: p[1], ax: +c.getAttribute("data-ax") }; });
  const w0 = await where(); let worst = 0, shown = !!w0;
  for (const r of [90, 180, 270, 45, 0]) { await pg.evaluate(r => HSJUI.rotateTo(r, 0), r); await pg.waitForTimeout(120); const w = await where(); if (!w || !w0) { shown = false; break; } worst = Math.max(worst, Math.hypot(w.x - w0.x, w.y - w0.y)); }
  R("r8", "걷는 도중 90 · 180 · 270 · 45 · 0° 로 돌려도 캐릭터가 같은 평면 자리", started && shown && worst < 1, "캐릭터 " + (shown ? "보임" : "안 보임") + " · 어긋남 최대 " + worst.toFixed(2));
  await cap(pg, `hsj-rot-${TAG}-1440-walk`, "frame");
  await ctx.close();
}

/* ── 3. 두 손가락 비틀기 (터치 이벤트 흉내 · 실제 손가락은 못 써서 크롬 개발 도구 터치로) ── */
if (want("twist")) {
  const { ctx, pg } = await open({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true }, PAGE, errs);
  const cdp = await ctx.newCDPSession(pg);
  await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await pg.waitForTimeout(300);
  const fr = await pg.evaluate(() => { const r = HSJUI.frame.getBoundingClientRect(); return { cx: r.left + r.width / 2, cy: r.top + r.height / 2, w: r.width, h: r.height }; });
  const pt = (c, rad, deg) => [{ x: c.cx - rad * Math.cos(deg * Math.PI / 180), y: c.cy - rad * Math.sin(deg * Math.PI / 180), id: 1 }, { x: c.cx + rad * Math.cos(deg * Math.PI / 180), y: c.cy + rad * Math.sin(deg * Math.PI / 180), id: 2 }];
  const send = (type, pts) => cdp.send("Input.dispatchTouchEvent", { type, touchPoints: pts });
  // deg0 → deg1 로 비틀고(반지름 r0 → r1) 손을 뗌 · mid 에서 한 번 값을 읽음
  async function gesture(r0, r1, d1, steps = 14) {
    await send("touchStart", pt(fr, r0, 0)); let mid = null;
    for (let k = 1; k <= steps; k++) { const t = k / steps; await send("touchMove", pt(fr, r0 + (r1 - r0) * t, d1 * t)); await pg.waitForTimeout(25); if (k === Math.floor(steps / 2)) mid = await pg.evaluate(() => ({ rot: HSJUI.rotUnwrapped(), z: HSJUI.cam.z })); }
    const end = await pg.evaluate(() => ({ rot: HSJUI.rotUnwrapped(), z: HSJUI.cam.z, live: HSJUI.live }));
    await send("touchEnd", []); await pg.waitForTimeout(520);
    const fin = await pg.evaluate(() => ({ rot: HSJ.rot(), z: HSJUI.cam.z, live: HSJUI.live }));
    return { mid, end, fin };
  }
  const reset = async () => { await pg.evaluate(() => { HSJUI.rotateTo(0, 0); HSJUI.cam.home(0); }); await pg.waitForTimeout(200); };
  await reset();
  let g = await gesture(60, 60, 60);
  R("t1", "두 손가락 60° 비틀기 → 도는 중 값이 따라가고 손을 떼면 45° 로 맞춰짐", g.mid.rot > 8 && g.end.rot > 40 && g.end.live === true && Math.abs(g.fin.rot - 45) < .6 && g.fin.live === false, `중간 ${g.mid.rot.toFixed(0)}° · 끝 ${g.end.rot.toFixed(0)}° · 뗀 뒤 ${g.fin.rot.toFixed(1)}° · 배율 ${g.fin.z.toFixed(2)}`);
  await cap(pg, `hsj-twist-${TAG}-390-45`, "frame");
  await reset(); g = await gesture(60, 60, 80);
  R("t2", "두 손가락 80° 비틀기 → 90° 로 맞춰짐", Math.abs(g.fin.rot - 90) < .6, `뗀 뒤 ${g.fin.rot.toFixed(1)}°`);
  await reset(); g = await gesture(60, 60, -70);
  R("t3", "반대 방향(왼쪽으로) 70° 비틀기 → 가까운 45° 배수인 -90°(= 270°)로 맞춰짐", Math.abs(g.fin.rot - 270) < .6, `뗀 뒤 ${g.fin.rot.toFixed(1)}°`);
  await reset(); const z0 = (await pg.evaluate(() => HSJUI.cam.z));
  g = await gesture(40, 100, 4);
  R("t4", "벌리기(거리 2.5배 · 각도 4° 흔들림) → 확대만 되고 돌지 않음", g.fin.z > z0 * 1.6 && Math.abs(g.fin.rot) < .6 && g.end.live !== true, `배율 ${z0.toFixed(2)} → ${g.fin.z.toFixed(2)} · 회전 ${g.fin.rot.toFixed(1)}°`);
  await reset(); g = await gesture(60, 62, 70);
  R("t5", "비틀기(거리 3% 변화) → 돌기만 하고 확대는 안 됨", Math.abs(g.fin.z - 1) < .05 && g.fin.rot > 40, `배율 ${g.fin.z.toFixed(2)} · 회전 ${g.fin.rot.toFixed(1)}°`);
  // 비튼 뒤 호수 글자도 똑바로
  const up = await pg.evaluate(() => { const T = [...document.querySelectorAll("#hsText .hs-bn")]; return { n: T.length, skew: T.filter(t => { const m = t.getScreenCTM(); return Math.abs(m.b) > 1e-6 || Math.abs(m.c) > 1e-6; }).length }; });
  R("t6", "비튼 뒤 호수 글자가 다시 그려지고 똑바로 서 있음", up.n > 0 && up.skew === 0, `글자 ${up.n}개 · 기울어진 ${up.skew}`);
  // 사이트 채팅 · 페이지 스크롤은 그대로: 한 손가락 위아래 쓸기는 페이지가 스크롤됨(확대 전)
  await reset(); const y0 = await pg.evaluate(() => scrollY);
  await send("touchStart", [{ x: fr.cx, y: fr.cy, id: 1 }]); for (let k = 1; k <= 8; k++) { await send("touchMove", [{ x: fr.cx, y: fr.cy - k * 22, id: 1 }]); await pg.waitForTimeout(20); } await send("touchEnd", []); await pg.waitForTimeout(400);
  const y1 = await pg.evaluate(() => scrollY); R("t7", "확대 전 한 손가락 위아래 쓸기는 그대로 페이지 스크롤", y1 > y0 + 20, `스크롤 ${y0} → ${y1}`);
  await ctx.close();
}

/* ── 4. 키오스크 · ?from= 입구별 처음 방향 + 60초 되돌리기 ── */
if (want("kiosk")) {
  const IDS = { gate03: 135, gate04: 135, gate05: 135, gate12: 315, gate11: 315, gate10: 315, gate09: 315, main: 45, rear: 225 };
  for (const [id, want] of Object.entries(IDS)) {
    const { ctx, pg } = await open({ viewport: { width: 1080, height: 1500 } }, PAGE + "?kiosk=" + id, errs);
    const r = await pg.evaluate(id => {
      const U = HSJUI, s = U.nav.starts.filter(x => x.id === id)[0], D = U.data[s.f], W = D.size[0], H = D.size[1];
      const e = [s.y, H - s.y, s.x, W - s.x], m = Math.min.apply(null, e), k = e.indexOf(m), inw = [[0, 1], [0, -1], [1, 0], [-1, 0]][k];   // 가장 가까운 가장자리 → 안쪽 방향
      const a = HSJ.P(D, s.x, s.y, 0), b = HSJ.P(D, s.x + inw[0] * 150, s.y + inw[1] * 150, 0);
      return { rot: HSJ.rot(), dx: b[0] - a[0], dy: b[1] - a[1], floor: U.floor };
    }, id);
    R(`k-${id}`, `키오스크 ${id}: 처음 방향 ${want}° · 안쪽이 위쪽`, Math.abs(r.rot - want) < .6 && r.dy < 0 && Math.abs(r.dx) < Math.abs(r.dy) * .02, `회전 ${r.rot.toFixed(0)}° · 안쪽 방향 화면 (${r.dx.toFixed(1)}, ${r.dy.toFixed(1)})`);
    if (id === "gate03" || id === "main") await cap(pg, `hsj-kiosk-${TAG}-${id}`);
    if (id === "gate12") {   // 돌려 놓은 뒤 60초 가만두면 입구 방향으로 돌아옴
      await pg.evaluate(() => HSJUI.rotateTo(180, 0)); const r1 = await pg.evaluate(() => HSJ.rot()); await pg.waitForTimeout(61500);
      const r2 = await pg.evaluate(() => HSJ.rot()); R("k-idle", "키오스크: 돌려 놓고 60초 가만두면 입구 방향으로 돌아옴", Math.abs(r1 - 180) < .6 && Math.abs(r2 - want) < .6, `돌린 값 ${r1.toFixed(0)}° → 60초 뒤 ${r2.toFixed(0)}°`);
    }
    await ctx.close();
  }
  { const { ctx, pg } = await open({ viewport: { width: 390, height: 844 }, hasTouch: true }, PAGE + "?from=main", errs); const r = await pg.evaluate(() => HSJ.rot()); R("k-from", "?from=main (QR) 처음 방향 45°", Math.abs(r - 45) < .6, r + "°"); await ctx.close(); }
  { const { ctx, pg } = await open({ viewport: { width: 1280, height: 900 } }, PAGE, errs);
    await pg.evaluate(() => { HSJUI.rotateTo(90, 0); }); await pg.reload({ waitUntil: "load" }); await pg.waitForFunction(() => window.HSJUI && HSJUI.cam); await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => ({ rot: HSJ.rot(), ss: sessionStorage.getItem("hsj_rot"), ls: localStorage.getItem("hsj_rot") })); R("k-keep", "일반 화면: 돌려 둔 방향을 새로고침해도 이 탭에서만 기억(sessionStorage) · localStorage 에는 없음", Math.abs(r.rot - 90) < .6 && r.ss === "90" && r.ls == null, JSON.stringify(r)); await ctx.close(); }
}

R("err", "화면 오류 없음", errs.length === 0, errs.slice(0, 3).join(" | "));
await finish();

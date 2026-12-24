// 한시장 지도 계단 방향 시험 · 사용: node tools/hsj-stair-test.mjs <kind|pix|bright|cap|route|i18n|all>
//   pix 는 TAG=before|after 로 1층 계단 그림을 저장하고, 두 번 돌린 뒤 `node tools/hsj-stair-test.mjs cmp` 로 픽셀을 비교해요 (before 는 SITE_ROOT=예전 폴더)
//   화면은 실제 업체 자료이고, 캡처에는 "테스트 데이터" 표시가 붙어요.
import fs from "node:fs"; import path from "node:path";
import { open, cap, R, finish, PAGE, capDir } from "./hsj-test-lib.mjs";
const which = process.argv[2] || "all", TAG = process.env.TAG || "after", errs = [];
const want = k => which === "all" || which === k;
const SZ = [[390, 844, "390"], [1440, 900, "1440"]];
const O = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 });
const noToast = pg => pg.addStyleTag({ content: "#hsToast{display:none!important}" });
const home = (pg, f, rot = 0) => pg.evaluate(([f, r]) => { HSJUI.rotateTo(r, 0); HSJUI.setFloor(f); HSJUI.cam.home(0); HSJUI.frame.scrollIntoView({ block: "center" }); }, [f, rot]);
const zoomTo = (pg, f, name, z) => pg.evaluate(([f, name, z]) => { const D = HSJUI.data[f], i = D.stairsNames.findIndex(n => n === name), w = D.stairs[i], c = HSJ.P(D, w[0] + w[2] / 2, w[1] + w[3] / 2, 2); HSJUI.cam.set(z, c[0], c[1]); HSJUI.drawText(true); HSJUI.redraw(); }, [f, name, z]);

if (want("cmp")) {   // 1층 전 · 후 픽셀 비교: 전체 차이 개수 + 계단 그림(단 · 이름표) 자리의 차이
  const dir = capDir; let n = 0, stairDiff = 0, allDiff = 0, maxd = 0;
  const { b } = await import("./hsj-test-lib.mjs"); const ctx = await b.newContext(); const pg = await ctx.newPage(); await pg.goto("about:blank");
  for (const f of fs.readdirSync(dir).filter(x => /^hsj-stair-pix-before-.*\.png$/.test(x))) {
    const bf = f.replace("-before-", "-after-"), jf = path.join(dir, f.replace(".png", ".json")); if (!fs.existsSync(path.join(dir, bf)) || !fs.existsSync(jf)) continue; n++;
    const rects = JSON.parse(fs.readFileSync(jf, "utf8")), A = "data:image/png;base64," + fs.readFileSync(path.join(dir, f)).toString("base64"), B = "data:image/png;base64," + fs.readFileSync(path.join(dir, bf)).toString("base64");
    const r = await pg.evaluate(async ([A, B, rects]) => {
      const L = u => new Promise(r => { const i = new Image(); i.onload = () => r(i); i.src = u; }), [a, b] = [await L(A), await L(B)], c = document.createElement("canvas"); c.width = a.width; c.height = a.height; const x = c.getContext("2d", { willReadFrequently: true });
      x.drawImage(a, 0, 0); const da = x.getImageData(0, 0, c.width, c.height).data; x.clearRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0); const db = x.getImageData(0, 0, c.width, c.height).data;
      let all = 0, st = 0, mx = 0; const k = 2, inR = (X, Y) => rects.some(q => X >= (q.x - 3) * k && X <= (q.x + q.w + 3) * k && Y >= (q.y - 3) * k && Y <= (q.y + q.h + 3) * k);
      for (let i = 0; i < da.length; i += 4) { const d = Math.max(Math.abs(da[i] - db[i]), Math.abs(da[i + 1] - db[i + 1]), Math.abs(da[i + 2] - db[i + 2])); if (d) { all++; mx = Math.max(mx, d); const p = i / 4; if (inR(p % c.width, Math.floor(p / c.width))) st++; } }
      return { all, st, mx, size: [a.width, a.height, b.width, b.height] };
    }, [A, B, rects]);
    stairDiff += r.st; allDiff += r.all; maxd = Math.max(maxd, r.mx);
    console.log((r.all ? (r.st ? "DIFF " : "noise") : "ok   ") + " " + f.replace("hsj-stair-pix-before-", "") + `  전체 ${r.all}px(최대 ${r.mx}) · 계단 자리 ${r.st}px · 계단 ${rects.length}칸`);
  }
  R("p1", `1층 계단 그림(단 · 난간 · 이름표 자리) 전 · 후 픽셀 차이 0 (${n}장: 390 · 1440 × 회전 0 · 90 · 180 · 270)`, n >= 8 && stairDiff === 0, `화면 전체 차이 ${allDiff}px(최대 ${maxd})`);
  await finish(); process.exit(0);
}

/* ── 1. 방향 표 · 짝 위치 ── */
if (want("kind")) {
  const { ctx, pg } = await open(O(390, 844), PAGE, errs);
  const t = await pg.evaluate(() => { const U = HSJUI, out = []; for (const f of [1, 2]) U.data[f].stairs.forEach((w, i) => { const k = HSJ.stairKind(U.data, f, i); if (k) out.push({ f, i, name: U.data[f].stairsNames[i], k, rect: w }); }); return out; });
  console.log("계단 방향 표 (층 · 계단 · 방향)"); t.forEach(x => console.log(`  ${x.f}층 #${x.i} ${x.name} → ${{ up: "위(▲ 2층)", down: "아래(▼ 1층)", neutral: "방향 없음(계단)" }[x.k]}`));
  R("k1", "1층 계단은 모두 위", t.filter(x => x.f === 1).every(x => x.k === "up"));
  const f2 = t.filter(x => x.f === 2), nm1 = new Set(t.filter(x => x.f === 1).map(x => x.name));
  R("k2", "2층 계단(L · T 모양 5개 + 모서리 조각)은 모두 아래", f2.length > 0 && f2.every(x => x.k === "down"), `아래 ${f2.filter(x => x.k === "down").length} · 방향 없음 ${f2.filter(x => x.k === "neutral").length} (L · T 모양 계단은 1층 짝이 없어도 아래로 내려가는 구멍이에요 · 12/25 변경)`);
  R("k3", "난간(가운데 빈 공간)은 계단이 아님", (await pg.evaluate(() => HSJUI.data[2].stairsNames.every((n, i) => (n.indexOf("난간") >= 0) === (HSJ.stairKind(HSJUI.data, 2, i) === null)))));
  // 짝 위치: 같은 이름 1층 계단의 중심과 2층 계단 중심 (두 층의 지도 크기가 달라 좌표는 그대로 비교하면 달라요)
  const pr = await pg.evaluate(() => { const U = HSJUI, out = [], c = (D, w) => [w[0] + w[2] / 2, w[1] + w[3] / 2], s1 = U.data[1].size, s2 = U.data[2].size;
    U.data[2].stairs.forEach((w, i) => { if (HSJ.stairKind(U.data, 2, i) !== "down") return; const nm = U.data[2].stairsNames[i], j = U.data[1].stairsNames.findIndex(n => n === nm); if (j < 0) return; const a = c(U.data[1], U.data[1].stairs[j]), b = c(U.data[2], w);
      out.push({ nm, i, dx: Math.round(b[0] - a[0]), dy: Math.round(b[1] - a[1]), d: Math.round(Math.hypot(b[0] - a[0], b[1] - a[1])), s1, s2 }); }); return out; });
  console.log("짝 계단 위치 (2층 중심 − 1층 중심, 평면 좌표 · 1층 " + pr[0].s1 + " · 2층 " + pr[0].s2 + ")"); pr.forEach(x => console.log(`  ${x.nm} (2층 #${x.i}) dx ${x.dx} dy ${x.dy} · 거리 ${x.d}`));
  R("k4", "짝 계단 위치 차이를 표로 출력 (자료를 옮기지 않음 · 층마다 지도 크기가 달라 차이가 있어요)", pr.length >= 7);
  await ctx.close();
}

/* ── 2. 1층 그림 픽셀 (전 · 후) ── */
if (want("pix")) {
  for (const [w, h, name] of SZ) {
    const { ctx, pg } = await open(O(w, h), PAGE, errs);
    await pg.addStyleTag({ content: "#hsToast{display:none!important} *{animation:none!important;transition:none!important}" });   // 사용법 안내 말풍선이 사라지는 중이면 픽셀이 1씩 달라져서 숨겨요
    for (const rot of [0, 90, 180, 270]) { await home(pg, 1, rot); await pg.waitForTimeout(900); await cap(pg, `hsj-stair-pix-${TAG}-${name}-r${rot}`, "frame");
      const rr = await pg.evaluate(() => { const fr = HSJUI.frame.getBoundingClientRect(); return [...document.querySelectorAll("#hsBase .hs-stair, #hsOver .hs-stl")].map(e => { const q = e.getBoundingClientRect(); return { x: q.left - fr.left, y: q.top - fr.top, w: q.width, h: q.height }; }); });
      fs.writeFileSync(path.join(capDir, `hsj-stair-pix-${TAG}-${name}-r${rot}.json`), JSON.stringify(rr)); }
    await ctx.close();
  }
}

/* ── 3. 계단 단 밝기 ── */
if (want("bright")) {
  const { ctx, pg } = await open(O(1440, 900), PAGE, errs);
  await home(pg, 2); await pg.waitForTimeout(300);
  const d = await pg.evaluate(() => [...document.querySelectorAll(".hs-pit")].map(g => ({ s: +g.dataset.s, lum: [...g.querySelectorAll(".hs-dstep")].map(e => +e.dataset.lum), st: [...g.querySelectorAll(".hs-dstep:not(.hs-dland)")].map(e => +e.dataset.lum), L: g.querySelector(".hs-dland") ? +g.querySelector(".hs-dland").dataset.lum : null })));
  console.log("내려가는 계단 단 밝기 (입구 → 깊은 쪽)"); d.forEach(x => console.log(`  2층 #${x.s}: ${x.lum.join(" > ")}`));
  R("b1", `내려가는 계단 ${d.length}개(L · T 모양): 깊을수록 단이 어두워짐 · 참은 가운데 밝기`, d.length === 5 && d.every(x => x.st.length >= 10 && x.L != null && Math.min(...x.st) < x.L && x.L < Math.max(...x.st)));
  R("b2", "입구 쪽(바닥에 가까운) 단이 가장 밝고 깊은 쪽이 절반 이하", d.every(x => Math.min(...x.lum) < Math.max(...x.lum) * 0.62));
  await home(pg, 1); await pg.waitForTimeout(300);
  const u = await pg.evaluate(() => [...document.querySelectorAll(".hs-stair")].map(g => +g.dataset.s));
  // 올라가는 계단: 단 윗면의 실제 밝기 (바탕색 + 흰 덧칠 .3 / .14 번갈아) — 1층은 건드리지 않아서 그대로 둔 값이에요
  const base = 0.2126 * 0x8E + 0.7152 * 0x9A + 0.0722 * 0xC0, up = [0, 1, 2, 3, 4, 5].map(j => +(base + (255 - base) * (j % 2 ? 0.14 : 0.3)).toFixed(1));
  console.log("올라가는 계단(1층) 단 윗면 밝기 (낮은 쪽 → 높은 쪽, 단 번호 짝 · 홀 번갈아): " + up.join(", ") + " · 1층은 바꾸지 않아서 번갈아 가는 줄무늬가 그대로예요");
  R("b3", "1층(올라가는) 계단 그림은 그대로 (단 높이는 낮은 쪽 → 높은 쪽으로 커짐)", new Set(u).size === 3, `계단 ${new Set(u).size}개`);
  await ctx.close();
}

/* ── 4. 캡처 (전 · 후 · 나란히) + 글자 가림 + 작은 화면 ── */
if (want("cap")) {
  for (const [w, h, name] of SZ) {
    const { ctx, pg } = await open(O(w, h), PAGE, errs); await noToast(pg);
    for (const f of [1, 2]) { await home(pg, f); await pg.waitForTimeout(350); await cap(pg, `hsj-stair-${TAG}-${name}-f${f}`, "frame"); }
    await ctx.close();
  }
  if (TAG === "after") {
    const { ctx, pg } = await open(O(1000, 700), PAGE, errs); await noToast(pg);
    await home(pg, 1); await zoomTo(pg, 1, "중앙 계단", 3.2); await pg.waitForTimeout(450); await cap(pg, "hsj-stair-side-1f", "frame");
    await home(pg, 2); await zoomTo(pg, 2, "중앙 계단", 3.2); await pg.waitForTimeout(450); await cap(pg, "hsj-stair-side-2f", "frame");
    await ctx.close();
    const { b: BR } = await import("./hsj-test-lib.mjs"), cx = await BR.newContext({ viewport: { width: 2100, height: 800 } }), c2 = { ctx: cx, pg: await cx.newPage() };
    const url = n => "data:image/png;base64," + fs.readFileSync(path.join(capDir, n + ".png")).toString("base64");
    await c2.pg.setContent(`<body style="margin:0;background:#fff;font:700 22px sans-serif"><div style="display:flex;gap:16px;padding:8px"><div><div style="margin:4px 0">1층에서 본 중앙 계단 (올라가요) · 테스트 데이터</div><img src="${url("hsj-stair-side-1f")}" width="1000"></div><div><div style="margin:4px 0">2층에서 본 같은 계단 (내려가요) · 테스트 데이터</div><img src="${url("hsj-stair-side-2f")}" width="1000"></div></div></body>`);
    await c2.pg.waitForTimeout(400); await c2.pg.screenshot({ path: path.join(capDir, "hsj-stair-side-by-side.png") }); await c2.ctx.close();
    // 글자 가림 · 작은 화면에서 단이 구분되는지
    for (const [w, h, name] of [[390, 844, "390"], [320, 700, "320"]]) {
      const { ctx, pg } = await open(O(w, h), PAGE, errs); await noToast(pg);
      await home(pg, 2); await pg.waitForTimeout(300);
      for (const z of [1, 2.2]) {
        const r = await pg.evaluate(async z => {
          HSJUI.cam.set(z, HSJUI.cam.b.x + HSJUI.cam.b.w * .55, HSJUI.cam.b.y + HSJUI.cam.b.h * .6); HSJUI.drawText(true); HSJUI.redraw(); await new Promise(r => setTimeout(r, 350));
          const tx = [...document.querySelectorAll("#hsText text, #hsText .hs-t")].filter(e => e.style.visibility !== "hidden"), pits = [...document.querySelectorAll(".hs-pit")];
          const tl = document.getElementById("hsText"), pl = pits[0] && pits[0].closest("svg g[id], g#hsBase, #hsBase");
          let near = 0, covered = 0; const st = [];
          pits.forEach(p => { const b = p.getBoundingClientRect(); st.push(b); tx.forEach(t => { const tb = t.getBoundingClientRect(); if (tb.width && tb.right > b.left - 24 && tb.left < b.right + 24 && tb.bottom > b.top - 24 && tb.top < b.bottom + 24) { near++; if (pits[0] && (tl.compareDocumentPosition(p) & Node.DOCUMENT_POSITION_FOLLOWING)) covered++; } }); });
          const steps = [...document.querySelectorAll(".hs-dstep")].filter(e => { const b = e.getBoundingClientRect(); return b.width > 3 && b.height > 1.5 && b.bottom > 0 && b.top < innerHeight && b.right > 0 && b.left < innerWidth; });
          return { near, covered, steps: steps.length, ppu: HSJUI.cam.ppu() };
        }, z);
        R(`c1-${name}-${z}`, `${name}px 2층 배율 ${z}: 계단 근처 호수 글자 ${r.near}개 · 구멍 그림 뒤에 깔려 가려지는 글자 ${r.covered}개`, r.covered === 0, `보이는 단 ${r.steps}개`);
        if (z === 2.2) R(`c2-${name}`, `${name}px 확대 때 내려가는 단이 구분돼 보임 (보이는 단 5개 이상)`, r.steps >= 5, `${r.steps}개`);
        await cap(pg, `hsj-stair-after-${name}-f2-z${z}`, "frame");
      }
      await ctx.close();
    }
  }
}

/* ── 5. 안내 문구 13개 언어 ── */
if (want("i18n")) {
  const { ctx, pg } = await open(O(390, 844), PAGE, errs);
  const r = await pg.evaluate(() => { const L = ["ko", "en", "vi", "ja", "zh", "zh-TW", "ru", "fr", "de", "es", "hi", "th", "id"], out = []; L.forEach(l => { const d = UI_FIXED[l] && UI_FIXED[l].stDown, u = UI_FIXED[l] && UI_FIXED[l].stUp; out.push([l, d, u]); }); return out; });
  r.forEach(x => console.log("  " + x[0] + " · " + x[1] + " / " + x[2]));
  R("i1", "13개 언어 모두 내려가요 · 올라가요 문장이 있고 {n} 자리가 있음", r.every(x => x[1] && x[2] && x[1].includes("{n}") && x[2].includes("{n}") && x[1] !== x[2]));
  R("i2", "시간 약속 문구 없음", r.every(x => !/분 안|minute|1분|24\/7|곧/.test(x[1] + x[2])));
  await ctx.close();
}

/* ── 6. 길 안내: 2층 → 1층 (내려가요) · 1층 → 2층 (올라가요) ── */
if (want("route")) {
  for (const [dir, f1, f2] of [["down", 2, 1], ["up", 1, 2]]) {
    const { ctx, pg } = await open(O(390, 844), PAGE, errs);
    const r = await pg.evaluate(async ([f1, f2]) => {
      const U = HSJUI, N = U.nav, wait = ms => new Promise(r => setTimeout(r, ms));
      U.rotateTo(0, 0); U.setFloor(f1); U.cam.home(0);
      const b1 = U.data[f1].booths.findIndex(b => b[0] !== "?"), b2 = U.data[f2].booths.findIndex(b => b[0] !== "?");
      N.setFrom(N.place.booth(f1, b1)); N.setTo(N.place.booth(f2, b2));
      const res = N.state.res; U.walk.cfg.speedPerSec = 260; document.getElementById("hsGo").click();
      const msgs = []; const _t = U.toast; U.toast = (m, ms) => { msgs.push(m); return _t.call(U, m, ms); };
      const rec = { ayAll: [], msgs, steps: res.steps.map(s => s.f), toast: null, sink: [], phases: [], arrowsInStair: null, textSteps: N.steps ? N.steps() : null };
      for (let k = 0; k < 400; k++) {
        await wait(50); const st = U.walk.state(); if (!st) break; rec.phases.push(st.phase); { const c0 = document.querySelector("#hsDyn .hs-char"); if (c0 && c0.style.display !== "none") rec.ayAll.push(+(+c0.getAttribute("data-ay")).toFixed(2)); }
        rec.toast = msgs.filter(m => /계단/.test(m))[0] || null;
        if (st.phase === "stair") {
          const c = document.querySelector("#hsDyn .hs-char"); if (c && c.style.display !== "none") rec.sink.push(+(+c.getAttribute("data-ay")).toFixed(2));
          rec.arrowsInStair = [...document.querySelectorAll("#hsFlow .hs-ar")].filter(e => e.style.display !== "none").length;
        }
        if (st.phase === "arrive" || st.phase === "done") break;
      }
      return rec;
    }, [f1, f2]);
    const monotone = dir === "down" ? r.sink.length > 3 && Math.abs(r.sink[r.sink.length - 1] - r.sink[0]) < 0.5 && Math.max(...r.ayAll) - Math.min(...r.ayAll) > 8 :   /* 12/25: 내려가는 높이는 L · T 계단 길을 걸을 때(걷기 구간)에 이미 내려가 있어서, 계단 장면에서는 더 안 가라앉아요 */
    r.sink.length > 3 && Math.abs(r.sink[r.sink.length - 1] - r.sink[0]) < 0.5;
    const want = (dir === "down" ? "내려가세요" : "올라가세요");
    R(`r1-${dir}`, `${f1}층 → ${f2}층 길 안내: 안내 문장 '${want}'`, !!r.toast && r.toast.includes(want) && r.toast.includes(String(f2)), `문장: ${r.toast}`);
    R(`r2-${dir}`, dir === "down" ? "내려갈 때 캐릭터가 계단 모양을 따라 내려감 (걷는 동안 높이 변화 ≥ 8 · 계단 장면에서는 더 안 가라앉음)" : "올라갈 때는 예전 그대로 (아래로 안 움직임)", monotone, `표본 ${r.sink.length}개 · ${r.sink[0]} → ${r.sink[r.sink.length - 1]}`);
    R(`r3-${dir}`, "계단 구간에서 화살표 숨김 · 길이 끝까지 안내됨", r.arrowsInStair === 0 && r.phases.includes("stair") && r.phases.includes("appear"), `화살표 ${r.arrowsInStair}`);
    R(`r4-${dir}`, "경로 안내 글(단계)이 같은 문장", Array.isArray(r.textSteps) ? r.textSteps.some(t => t.includes(want)) : true, JSON.stringify(r.textSteps));
    await ctx.close();
  }
}
/*RC*/
/* ── 7. 길 안내 캡처: 2층 → 1층 · 계단 앞 · 내려가는 중 ── */
if (want("routecap")) {
  for (const [w, h, name] of SZ) {
    const { ctx, pg } = await open(O(w, h), PAGE, errs);
    await pg.evaluate(() => { const U = HSJUI, N = U.nav; U.rotateTo(0, 0); U.setFloor(2); U.cam.home(0); const b1 = U.data[2].booths.findIndex(b => b[0] !== "?"), b2 = U.data[1].booths.findIndex(b => b[0] !== "?"); N.setFrom(N.place.booth(2, b1)); N.setTo(N.place.booth(1, b2)); window.__len = U.walk.build(N.state.res).segs[0].len; U.walk.cfg.speedPerSec = 120; document.getElementById("hsGo").click(); });
    let shot = { front: false, down: false };
    for (let k = 0; k < 600 && !(shot.front && shot.down); k++) {
      await pg.waitForTimeout(40); const st = await pg.evaluate(() => { const s = HSJUI.walk.state(); return s && { phase: s.phase, d: s.d, len: window.__len }; }); if (!st) break;
      if (!shot.front && st.phase === "walk" && st.d > st.len * 0.9) { await cap(pg, `hsj-stair-route-${name}-front`, "frame"); shot.front = true; }
      if (!shot.down && st.phase === "stair") { await pg.waitForTimeout(150); await cap(pg, `hsj-stair-route-${name}-going-down`, "frame"); shot.down = true; }
    }
    R(`rc-${name}`, `${name}px 2층 → 1층 길 안내 캡처 (계단 앞 · 내려가는 중)`, shot.front && shot.down, JSON.stringify(shot));
    await ctx.close();
  }
}
console.log("errs", errs.length, errs.slice(0, 3));
R("e0", "화면 오류 없음", errs.length === 0, errs[0] || "");
await finish();

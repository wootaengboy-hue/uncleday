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
R("err", "화면 오류 없음", errs.length === 0, errs.slice(0, 3).join(" | "));
await finish();

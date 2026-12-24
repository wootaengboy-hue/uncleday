// 한시장 지도 1층 · 2층 전체 캡처 · 사용: node tools/hsj-floor-cap.mjs <before|after> [rot=0,90,180,270]
//   캡처는 작업물/캡처/ 에 저장 · "테스트 데이터" 표시가 붙어요
import { open, cap, finish, PAGE } from "./hsj-test-lib.mjs";
const tag = process.argv[2] || "after", rots = (process.argv[3] || "0").split(",").map(Number), errs = [];
for (const [w, h] of [[390, 844], [1440, 900]]) {
  const { ctx, pg } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 }, PAGE, errs);
  for (const rot of rots) for (const f of [1, 2]) {
    await pg.evaluate(([f, rot]) => { HSJUI.setFloor ? HSJUI.setFloor(f, true) : document.querySelector('[data-fl="' + f + '"]').click(); if (window.HSJ && HSJ.setRot) { HSJ.setRot(rot); HSJUI.redraw && HSJUI.redraw(true); } }, [f, rot]);
    await pg.waitForTimeout(500);
    await cap(pg, `hsj-stair-${tag}-f${f}-r${rot}-${w}`, "frame");
  }
  await ctx.close();
}
if (errs.length) console.log(errs.join("\n"));
await finish();

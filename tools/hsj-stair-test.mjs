// 계단 방향 시험 (1단계~3단계) · 사용: node tools/hsj-stair-test.mjs [section]
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const errs = [], TAG = process.env.TAG || "after";
for (const [w, h, name] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  const { pg } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 }, PAGE, errs);
  for (const f of [1, 2]) {
    await pg.evaluate(f => { HSJUI.setFloor(f); HSJUI.cam.home(0); HSJUI.frame.scrollIntoView({ block: "center" }); }, f); await pg.waitForTimeout(400);
    await cap(pg, `hsj-stair-${TAG}-${name}-f${f}`, "frame");
  }
}
console.log("errs", errs.length, errs.slice(0, 3));
await finish();

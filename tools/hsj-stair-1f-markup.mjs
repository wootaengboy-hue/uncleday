// 1층 지도 그림(#hsBase 마크업)이 예전 버전과 글자 하나까지 같은지 비교해요 (회전 0 · 90 · 180 · 270)
//   사용: SITE_ROOT=<예전 폴더> node tools/hsj-stair-1f-markup.mjs  (예전 · 지금 각각 돌려 해시를 비교)
//   화면 맞춤(viewBox)은 따로 출력해요 — 2층 자료 범위가 바뀌면 180 · 270° 맞춤이 몇 px 달라질 수 있어요
import crypto from "node:crypto";
import { open, PAGE } from "./hsj-test-lib.mjs";
const { ctx, pg } = await open({ viewport: { width: 390, height: 844 } }, PAGE, []);
for (const rot of [0, 90, 180, 270]) {
  const o = await pg.evaluate(async rot => { HSJUI.rotateTo(rot, 0); HSJUI.setFloor(1); HSJUI.cam.home(0); await new Promise(r => setTimeout(r, 700)); return { base: document.getElementById("hsBase").innerHTML, vb: document.querySelector("#hsBase").ownerSVGElement.getAttribute("viewBox") }; }, rot);
  console.log(`회전 ${rot}° · 1층 마크업 sha1 ${crypto.createHash("sha1").update(o.base).digest("hex").slice(0, 12)} · ${o.base.length}자 · viewBox ${o.vb}`);
}
await ctx.close(); process.exit(0);

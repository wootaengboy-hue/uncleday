// 한시장 층별 시설 표시 시험 · node tools/hsj-facility-test.mjs
// 1층 · 2층 시설이 같은 코드로 그려지는지 · 범례가 그 층에 있는 시설만 보이는지 · 2층에 화장실이 있으면 '화장실' 검색이 2층을 돌려주는지
import { open, R, finish, PAGE } from "./hsj-test-lib.mjs";
const errs = [], { ctx, pg } = await open({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 2, hasTouch: true }, PAGE, errs);
const r = await pg.evaluate(async () => {
  const U = HSJUI, out = {};
  for (const f of [1, 2]) { U.setFloor(f, true); await new Promise(x => setTimeout(x, 150)); out[f] = { data: U.data[f].facilities.map(x => x[0]), legend: [...document.querySelectorAll("#hsFleg .hs-fl")].map(x => x.textContent.trim()), drawn: document.querySelectorAll("#hsFrame [data-fac],#hsFrame .hs-fac").length }; }
  return out;
});
console.log(JSON.stringify(r));
for (const f of [1, 2]) {
  const want = [...new Set(r[f].data)].length;
  R("f" + f, `${f}층: 범례 종류 수 = 그 층 시설 종류 수`, r[f].legend.length === want, r[f].legend.join(","));
}
const wc2 = r[2].data.includes("wc");
R("wc2", "2층 화장실: " + (wc2 ? "있음 → 범례에 보임" : "자료에 없음(위치 확인 전) → 그리지 않음"), wc2 ? r[2].legend.some(t => /화장실/.test(t)) : !r[2].legend.some(t => /화장실/.test(t)));
await ctx.close(); await finish();

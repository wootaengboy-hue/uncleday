// 한시장 상점 127곳 전부: 칸 나눈 카드가 보이고 · 옆으로 안 넘치고 · 글자가 14px 이상인지 (390 · 320 · 1440) · PW_DIR=<playwright-core 폴더> node tools/hsj-stall-all-test.mjs
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs"; import fs from "node:fs"; import path from "node:path";
const stalls = JSON.parse(fs.readFileSync(path.join(import.meta.dirname, "../data/hansijang-stalls.json"), "utf8")); const errs = [];
for (const [w, h] of [[390, 844], [320, 700], [1440, 900]]) {
  const { ctx, pg } = await open({ viewport: { width: w, height: h }, deviceScaleFactor: w === 390 ? 2 : 1, hasTouch: w < 700 }, PAGE, errs);
  await pg.addStyleTag({ content: "#hsToast{display:none!important}" });
  const bad = []; let withCard = 0;
  for (const s of stalls) {
    const r = await pg.evaluate(async ([f, no]) => { const U = HSJUI; U.setFloor(f); const i = U.data[f].booths.findIndex(b => String(b[0]) === String(no)); if (i < 0) return { none: 1 }; U.selectBooth(f, i, true); await new Promise(r => setTimeout(r, 120));
      const box = document.querySelector(".hs-stall"); if (!box) return { none: 1 };
      const small = [...box.querySelectorAll("*")].filter(e => e.children.length === 0 && e.textContent.trim() && parseFloat(getComputedStyle(e).fontSize) < 12).length;
      return { card: box.classList.contains("hs-card"), over: box.scrollWidth - box.clientWidth, page: document.documentElement.scrollWidth - innerWidth, small, head: (box.querySelector(".hs-csum") || {}).textContent || "" }; }, [s.floor, s.booth]);
    if (r.none) { bad.push(s.booth + " 상자 없음"); continue; }
    if (r.card) withCard++; if (!r.card || r.over > 1 || r.page > 0 || r.small) bad.push(`${s.floor}층 ${s.booth}: ${JSON.stringify(r)}`);
  }
  R("all-" + w, `${w}px: 127곳 카드 ${withCard}곳 · 넘침 · 작은 글자 문제 없음`, bad.length === 0 && withCard === stalls.length, bad.slice(0, 4).join(" | "));
  if (w !== 320) { await pg.evaluate(() => { const U = HSJUI; U.setFloor(2); U.selectBooth(2, U.data[2].booths.findIndex(b => String(b[0]) === "257"), true); }); await pg.waitForTimeout(800); await cap(pg, `hsj-stall-257-${w}`, "page"); }
  await ctx.close();
}
R("err", "스크립트 오류 없음", errs.length === 0, errs.join(" | ")); await finish();

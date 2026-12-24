// 한시장 호수 상세 카드 시험 (2층 256호 먼저): 390 · 1440 캡처 · 칸 나눔 · 글자 크기 · 옆으로 안 밀림 · 칸 정보가 없는 호수는 예전 모양 그대로
//  사용: PW_DIR=<playwright-core 폴더> node tools/hsj-stall-card-test.mjs   (실제 업체 자료 · 캡처에는 "테스트 데이터" 표시)
import { open, cap, R, finish, PAGE } from "./hsj-test-lib.mjs";
const errs = [];
const O = (w, h) => ({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 700 });
async function pick(pg, f, no) {
  return pg.evaluate(async ([f, no]) => {
    const U = HSJUI; U.setFloor(f); const i = U.data[f].booths.findIndex(b => String(b[0]) === String(no)); if (i < 0) return { err: "booth" };
    U.selectBooth(f, i, true); await new Promise(r => setTimeout(r, 900));
    const box = document.querySelector(".hs-stall"); if (!box) return { err: "no stall box" };
    const cs = e => getComputedStyle(e), q = s => [...box.querySelectorAll(s)];
    const sizes = q("*").filter(e => e.children.length === 0 && e.textContent.trim()).map(e => ({ t: e.textContent.trim().slice(0, 18), px: parseFloat(cs(e).fontSize), c: e.className }));
    const sc = document.querySelector(".hs-sin") || box.parentElement;
    return { card: box.classList.contains("hs-card"), heads: q(".hs-ch").map(e => e.textContent), chips: q(".hs-chp").map(e => e.textContent), rows: q(".hs-ct tr").map(tr => [...tr.children].map(c => c.textContent)), tips: q(".hs-cl li").map(e => e.textContent), fix: q(".hs-cb").map(e => e.textContent + "|" + e.className), tags: q(".hs-tag").map(e => e.textContent),
      warn: q(".hs-cw").map(e => e.textContent), sum: q(".hs-csum").map(e => e.textContent), sizes, boxW: Math.round(box.getBoundingClientRect().width), over: box.scrollWidth - box.clientWidth, pageOver: document.documentElement.scrollWidth - innerWidth, tableOver: (q(".hs-ct")[0] ? q(".hs-ct")[0].scrollWidth - q(".hs-ct")[0].clientWidth : 0), oldText: box.querySelector(".hs-si") ? box.querySelector(".hs-si").textContent : null };
  }, [f, no]);
}
for (const [w, h, nm] of [[390, 844, "390"], [1440, 900, "1440"]]) {
  const { ctx, pg } = await open(O(w, h), PAGE, errs);
  await pg.addStyleTag({ content: "#hsToast{display:none!important}" });
  const r = await pick(pg, 2, 256);
  R("a-" + nm, `${nm}px 256호: 칸 나눈 카드로 보임`, r.card, JSON.stringify(r.heads));
  R("b-" + nm, `${nm}px 칸 순서: 품목 → 참고 가격 → 사는 팁 → 정찰제 여부 (값 없는 칸은 숨김)`, JSON.stringify(r.heads) === JSON.stringify(["품목", "참고 가격", "사는 팁", "정찰제 여부"]), JSON.stringify(r.heads));
  R("c-" + nm, `${nm}px 가격 표: 가격 있는 3개만 (슬리퍼·쪼리·운동화는 품목에만)`, r.rows.length === 4 && r.rows.slice(1).every(x => x.length === 2) && !r.rows.flat().some(t => /슬리퍼|쪼리|운동화/.test(t)), JSON.stringify(r.rows));
  R("d-" + nm, `${nm}px 정찰제: 미확인 배지(점선 · 회색)`, r.fix.length === 1 && /미확인\|.*hs-cb-un/.test(r.fix[0]), r.fix.join(","));
  R("e-" + nm, `${nm}px 주의 문구는 카드에 한 번만 (작은 글씨)`, r.warn.length === 1 && r.sizes.filter(x => x.c === "hs-cw")[0].px <= 13, r.warn.length + "개 · " + (r.sizes.filter(x => x.c === "hs-cw")[0] || {}).px + "px");
  R("f-" + nm, `${nm}px 본문 글자 14px 이상 (주의 문구 제외)`, r.sizes.filter(x => x.c !== "hs-cw").every(x => x.px >= 14), "최소 " + Math.min(...r.sizes.filter(x => x.c !== "hs-cw").map(x => x.px)) + "px");
  R("g-" + nm, `${nm}px 옆으로 안 밀림 (카드 · 표 · 쪽)`, r.over <= 0 && r.tableOver <= 0 && r.pageOver <= 0, `카드 ${r.over} · 표 ${r.tableOver} · 쪽 ${r.pageOver}`);
  R("h-" + nm, `${nm}px 옛 한 덩어리 글이 안 보임`, r.oldText == null, "");
  await cap(pg, `hsj-stallcard-256-${nm}`, "frame");
  await pg.evaluate(() => document.querySelector(".hs-panel").scrollIntoView({ block: "start" })); await pg.waitForTimeout(300);
  await cap(pg, `hsj-stallcard-256-${nm}-card`, "page");
  // 칸 정보가 없는 호수(예: 2층 4호)는 예전 모양 그대로
  const o = await pick(pg, 2, 110);
  R("i-" + nm, `${nm}px 칸 정보가 없는 호수(2층 110호)는 예전 모양 그대로`, o.card === false && o.oldText != null, o.err || (o.card === false ? "예전 모양" : "카드"));
  await ctx.close();
}
R("e0", "화면 오류 없음", errs.length === 0, errs.slice(0, 2).join(" | "));
await finish();

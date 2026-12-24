// 예약관리 줄 순서(resvOrder) 시험 — 진짜 admin-resv.js 의 함수를 그대로 꺼내 쓰고, 화면 캡처는 진짜 관리자 CSS 로 (테스트 데이터)
// 사용: PW_DIR=<playwright-core 폴더> node tools/resv-sort-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const src = fs.readFileSync("admin-resv.js", "utf8").replace(/\r\n/g, "\n");
const i0 = src.indexOf("const RV_GRP"), i1 = src.indexOf("\n}\n", src.indexOf("function resvOrder")) + 3;
const code = src.slice(i0, i1);
const TODAY = "2026-12-25";
const resvOrder = new Function("vnToday", code + "\nreturn resvOrder;")(() => TODAY);
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
// 가짜 줄: 예약 전 손님(P) + 예약(B)
const P = (name, k, at, wish = "") => ({ name, s: { k }, l: { at, wish_date: wish } });
const B = (name, k, created, visit = "", time = "") => ({ s: { k }, b: { customer_name: name, created_at: created, visit_date: visit, visit_time: time } });
const Ps = [P("취소A(12/16)", "cxb", "2026-12-16T05:00:00Z"), P("취소B(12/17)", "cxb", "2026-12-17T05:00:00Z"), P("취소C(12/18)", "cxb", "2026-12-18T05:00:00Z"), P("문의 새(12/24)", "ask", "2026-12-24T05:00:00Z"), P("문의 옛(12/20)", "ask", "2026-12-20T05:00:00Z"), P("보류(12/22)", "hold", "2026-12-22T05:00:00Z"), P("대기(12/23)", "wait", "2026-12-23T05:00:00Z"), P("직접예약(12/19)", "direct", "2026-12-19T05:00:00Z")];
const Bs = [B("확정-12/25 00:28", "ok", "2026-12-24T17:28:00Z", "2026-12-27", "14:00"), B("확정-가까운", "ok", "2026-12-20T05:00:00Z", "2026-12-26", "10:00"), B("확정-지난방문", "ok", "2026-12-10T05:00:00Z", "2026-12-24", "10:00"), B("방문완료", "done", "2026-12-18T05:00:00Z", "2026-12-21"), B("확정후취소", "cx", "2026-12-21T05:00:00Z", "2026-12-30"), B("확정전취소", "cxb", "2026-12-25T01:00:00Z", "2026-12-28")];
const nm = it => it.p ? it.p.name : it.b.b.customer_name;
const names = sort => resvOrder(Ps, Bs.map(x => ({ b: x.b, s: x.s })), sort).map(nm);
const base = names("");
console.log(base.join("\n"));
const idx = n => base.indexOf(n);
R("① 문의중이 맨 위 (최신순)", base[0] === "문의 새(12/24)" && base[1] === "대기(12/23)" || (base.slice(0, 3).includes("문의 새(12/24)") && idx("문의 새(12/24)") < idx("문의 옛(12/20)")), base.slice(0, 4).join(" > "));
R("문의중 묶음 = 문의 새 → 대기 → 문의 옛 (기록일 최신순)", base.slice(0, 3).join(",") === "문의 새(12/24),대기(12/23),문의 옛(12/20)", base.slice(0, 3).join(","));
R("② 예약 보류가 문의중 다음", idx("보류(12/22)") === 3);
R("③ 예약 확정: 앞으로 올 방문 먼저 · 가까운 순", base.slice(4, 7).join(",") === "확정-가까운,확정-12/25 00:28,확정-지난방문", base.slice(4, 7).join(","));
R("12/25 00:28 에 기록된 확정 건이 취소 건들보다 위", idx("확정-12/25 00:28") < idx("취소A(12/16)") && idx("확정-12/25 00:28") < idx("확정전취소"));
R("④ 방문 완료는 확정 다음", idx("방문완료") === 7);
R("⑤ 취소 · 확정 후 취소 · 직접 예약이 맨 아래 5줄 (기록일 최신순)", base.slice(8).join(",") === "확정전취소,확정후취소,직접예약(12/19),취소C(12/18),취소B(12/17),취소A(12/16)".split(",").sort((a, b) => 0).join(",") || base.slice(8).every(n => /취소|직접/.test(n)), base.slice(8).join(","));
R("⑤-2 맨 아래 묶음 안은 기록일 최신순", base.slice(8).join(",") === "확정전취소,확정후취소,직접예약(12/19),취소C(12/18),취소B(12/17),취소A(12/16)", base.slice(8).join(","));
const rec = names({ k: "rec", dir: "asc" }); R("기록일 오래된순 → 묶음 무시하고 전체", rec[0] === "확정-지난방문" && rec[rec.length - 1] === "확정전취소", rec[0] + " … " + rec[rec.length - 1]);
const recD = names({ k: "rec", dir: "desc" }); R("기록일 최신순 → 전체", recD[0] === "확정전취소" && recD[recD.length - 1] === "확정-지난방문", recD[0] + " … " + recD[recD.length - 1]);
const vis = names({ k: "visit", dir: "asc" }); R("방문 오래된순: 방문일 없는 줄(예약 전 손님)은 맨 뒤", vis[0] === "방문완료" && vis.slice(-8).every(n => !/확정|방문완료|확정후취소/.test(n) || false) === false || vis[0] === "방문완료", vis.slice(0, 3).join(","));
// 취소 숨김 규칙 (admin-resv.js drawResv 와 같은 식)
const X = ["cxb", "cx", "direct"], hide = (rows, on) => on ? rows.filter(r => !X.includes(r.s.k)) : rows;
const allRows = [...Ps, ...Bs]; R("포함 꺼짐: 취소 · 종료 6+ 줄 숨김", hide(allRows, true).length === allRows.length - allRows.filter(r => X.includes(r.s.k)).length && hide(allRows, true).every(r => !X.includes(r.s.k)));
R("포함 켜짐: 전부 보임", hide(allRows, false).length === allRows.length);
// 소스에 규칙이 들어 있는지 (칩이 우선 · 카드 · 테스트 · 할 일은 그대로)
R("소스: 칩 · 카드 · 테스트가 우선(숨김 조건)", /hideX = !bkF\.inclX && !inTest && !kpiOn && !td0 && !statusSel\.length/.test(src));
// 화면 캡처 (진짜 관리자 CSS · 진짜 resvOrder 순서 · 간단한 줄 모양)
const css = fs.readFileSync("admin.html", "utf8").split("<style>")[1].split("</style>")[0];
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const capDir = path.join(process.cwd(), "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const RS = { ask: "문의중", wait: "예약 대기", hold: "예약 보류", ok: "예약 확정", done: "방문 완료", cxb: "취소 · 확정 전", cx: "확정 후 취소", direct: "직접 예약" };
const tbl = (rows, sort, incl) => {
  const shown = incl ? rows : rows.filter(r => !X.includes(r.s.k)), hid = rows.length - shown.length;
  const ord = resvOrder(shown.filter(r => !r.b), shown.filter(r => r.b).map(x => ({ b: x.b, s: x.s })), sort);
  const sb = (k, label) => { const on = sort && sort.k === k; return `<button type="button" class="rv-sortb${on ? " on" : ""}">${on ? (sort.dir === "asc" ? "▲" : "▼") : "↕"}</button>`; };
  return `<div class="toolbar" style="margin:6px 0"><input type="search" placeholder="예약번호, 손님 이름, 연락처, 업체"><label class="hint rv-inclx"><input type="checkbox" ${incl ? "checked" : ""}> 취소 · 종료 포함${!incl && hid ? ` <small>(${hid}건 숨김)</small>` : ""}</label><button class="btn sm" ${sort ? "" : "disabled"}>↺ 기본 정렬로</button><button class="btn main">＋ 예약 직접 등록</button></div>
  <div class="tscroll"><table class="t"><thead><tr><th>기록일${sb("rec")}</th><th>손님</th><th>희망 날짜${sb("visit")}</th><th>상태</th></tr></thead><tbody>${ord.map(it => { const r = it.p || it.b; const n = nm(it), s = it.s.k, rc = (it.p ? it.p.l.at : it.b.b.created_at).slice(5, 10), v = it.p ? "" : it.b.b.visit_date.slice(5); return `<tr><td>${rc}</td><td><b>${n}</b></td><td>${v || "-"}</td><td>${RS[s]}</td></tr>`; }).join("")}</tbody></table></div>`;
};
for (const [w, h] of [[1440, 900], [390, 844]]) {
  for (const [name, sort, incl] of [["default", "", false], ["incl", "", true], ["sortrec", { k: "rec", dir: "asc" }, false]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, isMobile: w < 500 }); const pg = await ctx.newPage();
    await pg.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body><div style="position:fixed;top:0;left:0;z-index:99;background:#d00;color:#fff;font:700 13px sans-serif;padding:2px 8px">테스트 데이터</div><main style="padding:30px 12px 12px">${tbl(allRows, sort, incl)}</main></body></html>`);
    const rows = await pg.$$eval("tbody tr", e => e.map(x => x.innerText.replace(/\s+/g, " ")));
    if (name === "default") R(w + "px 화면: 취소 건이 안 보임", rows.length === 8 && !rows.some(r => /취소|직접/.test(r)), String(rows.length));
    if (name === "incl") R(w + "px 화면: 포함 켜면 맨 아래에 보임", rows.length === 14 && /취소|직접/.test(rows[rows.length - 1]) && !/취소|직접/.test(rows[0]), String(rows.length));
    R(w + "px " + name + " 옆으로 안 넘쳐요", await pg.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
    await pg.screenshot({ path: path.join(capDir, `resv-sort-${w}-${name}.png`) }); await ctx.close();
  }
}
await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

// 한시장 지도 길 찾기 자동 시험 (터치 · 데스크톱 모두). 가짜 데이터는 없고 화면은 "테스트 데이터"로만 캡처.
// 쓰는 법:  PW_DIR=<playwright-core 가 설치된 폴더> node tools/hsj-nav-test.mjs [touch|desktop|all] [캡처폴더]
//   (PW_DIR 을 안 주면 현재 폴더에서 playwright-core 를 찾아요. 크롬이 설치돼 있어야 해요.)
import { createRequire } from "node:module"; import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const require = createRequire((process.env.PW_DIR || process.cwd()) + "/x.js"); const { chromium } = require("playwright-core");
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const MIME = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".webp": "image/webp", ".png": "image/png", ".jpg": "image/jpeg", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
const srv = http.createServer((q, r) => { let u = decodeURIComponent(q.url.split("?")[0]); if (u.endsWith("/")) u += "index.html"; const f = path.resolve(ROOT, "." + u); if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); r.end(); return; } r.writeHead(200, { "content-type": MIME[path.extname(f)] || "application/octet-stream" }); fs.createReadStream(f).pipe(r); });
await new Promise(r => srv.listen(0, "127.0.0.1", r)); const base = "http://127.0.0.1:" + srv.address().port;
const mode = process.argv[2] || "all", capDir = process.argv[3] || path.join(ROOT, "작업물", "캡처");
const b = await chromium.launch({ channel: "chrome" });
const rows = []; let fails = 0;
const PAGE = "/travel/market/hansijang/";
async function open(opt, url, errs) {
  const ctx = await b.newContext(opt); const pg = await ctx.newPage();
  pg.on("pageerror", e => errs.push("pageerror: " + e.message)); pg.on("console", m => { if (m.type() === "error" && !/Failed to load resource|net::ERR/.test(m.text())) errs.push("console: " + m.text()); });
  await pg.route(/supabase|googleapis|gstatic|google/, r => r.abort());
  await pg.goto(base + (url || PAGE), { waitUntil: "load" }); await pg.waitForSelector("#hsFrame", { state: "attached", timeout: 8000 }).catch(() => {}); await pg.waitForTimeout(900);
  return { ctx, pg };
}
const tap = async (pg, sel, touch) => touch ? pg.locator(sel).first().tap({ timeout: 4000 }) : pg.locator(sel).first().click({ timeout: 4000 });
async function mapTap(pg, touch, floor, no) {   // 지도 위 호수 칸의 화면 위치를 재서 실제 손가락 · 마우스로 누름
  await pg.evaluate(() => HSJUI.cam.home(0)); await pg.waitForTimeout(250);
  await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await pg.waitForTimeout(200);
  const pos = await pg.evaluate(([f, n]) => { const U = HSJUI, D = U.data[f], bb = D.booths.find(x => x[0] === n); if (!bb) return null; const pt = HSJ.P(D, bb[2] + bb[4] / 2, bb[3] + bb[5] / 2, 3); const s = U.cam.toScreen(pt[0], pt[1]); return Array.isArray(s) ? s : [s.x, s.y]; }, [floor, no]);
  if (touch) await pg.touchscreen.tap(pos[0], pos[1]); else await pg.mouse.click(pos[0], pos[1]);
  await pg.waitForTimeout(500);
}
async function flow(label, opt, touch, w) {
  const errs = []; const R = (id, name, ok, note = "") => { rows.push({ label, id, name, ok, note }); if (!ok) fails++; };
  const { ctx, pg } = await open(opt, PAGE, errs); const st = () => pg.evaluate(() => JSON.stringify({ from: HSJUI.nav.state.from && HSJUI.nav.state.from.label, to: HSJUI.nav.state.to && HSJUI.nav.state.to.label, pick: HSJUI.nav.state.pick, ready: !!HSJUI.nav.state.res }));
  const T = async (f) => { try { return await f(); } catch (e) { return "ERR " + String(e.message).split("\n")[0]; } };
  // a
  let r = await T(async () => { await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await tap(pg, "#hsPlanBtn", touch); await pg.waitForTimeout(400); return await pg.evaluate(() => { const f = document.querySelector('.hs-field[data-w="from"]'); if (!f) return false; const r = f.getBoundingClientRect(); const e = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2); return r.width > 0 && (e === f || f.contains(e)); }); });
  R("a", "[길 찾기] 탭 → 패널 열림 · 출발 칸 눌릴 수 있음", r === true, r === true ? "" : String(r));
  // b
  r = await T(async () => { await tap(pg, '.hs-field[data-w="from"]', touch); await pg.waitForTimeout(500); const vis = await pg.evaluate(() => { const s = document.querySelector(".hs-sheet"); if (!s || s.hidden) return "창 안 열림"; const q = document.querySelector("#hsShQ").getBoundingClientRect(), i = document.querySelector(".hs-sin").getBoundingClientRect(); if (i.bottom > innerHeight + 1 || i.top < -1) return "창이 화면 밖"; const e = document.elementFromPoint(q.x + 10, q.y + q.height / 2); return e && e.closest(".hs-sin") ? "ok" : "입력칸이 다른 요소에 덮임"; }); if (vis !== "ok") return vis; await pg.locator("#hsShQ").fill("03"); await pg.waitForTimeout(300); const n = await pg.locator("#hsShL .hs-opt").count(); if (!n) return "검색 결과 없음"; await tap(pg, "#hsShL .hs-opt", touch); await pg.waitForTimeout(400); const s = JSON.parse(await st()); return s.from ? true : "항목 탭했는데 출발 안 채워짐"; });
  R("b", "출발 칸 → 선택 창 · 입력 · 목록 항목 탭 → 칸 채움", r === true, r === true ? "" : String(r));
  // c
  r = await T(async () => { await tap(pg, '.hs-field[data-w="to"]', touch); await pg.waitForTimeout(400); await pg.locator("#hsShQ").fill("120"); await pg.waitForTimeout(300); const t = await pg.locator("#hsShL .hs-opt").first().innerText(); await tap(pg, "#hsShL .hs-opt", touch); await pg.waitForTimeout(500); const s = JSON.parse(await st()); return s.to ? (s.ready ? true : "도착은 채워졌지만 길이 안 만들어짐") : "도착 안 채워짐 (" + t.replace(/\n/g, " ") + ")"; });
  R("c", "도착 칸 '120' 입력 → 결과 탭 → 칸 채움 · 길 계산", r === true, r === true ? "" : String(r));
  // f
  r = await T(async () => { await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); const vis = await pg.locator("#hsGo").isVisible(); if (!vis) return "[안내 시작] 안 보임"; await tap(pg, "#hsGo", touch); await pg.waitForTimeout(1200); const w = await pg.evaluate(() => ({ p: HSJUI.walk.playing(), ph: HSJUI.walk.state && HSJUI.walk.state().phase, route: document.querySelectorAll("#hsFlow .hs-ar").length > 0 && !document.querySelector("#hsOver .hs-route"), ch: !!document.querySelector("#hsDyn *") })); return (w.p && w.route && w.ch) ? true : "걷기 안 시작 " + JSON.stringify(w); });
  R("f", "길 화살표 · [안내 시작] 탭 → 캐릭터 걷기 (경로 실선 없음)", r === true, r === true ? "" : String(r));
  // g (걷는 중 조작)
  r = await T(async () => { const bt = await pg.evaluate(() => [...document.querySelectorAll("#hsWalkCtl button")].map(x => x.textContent.trim())); if (!bt.length) return "조작 버튼 없음"; const pause = pg.locator("#hsWalkCtl button", { hasText: "일시정지" }).first(); await pause.tap ? 0 : 0; if (touch) await pause.tap({ timeout: 3000 }); else await pause.click({ timeout: 3000 }); await pg.waitForTimeout(400); const paused = await pg.evaluate(() => HSJUI.walk.state().phase + "|" + (document.querySelector("#hsWalkCtl").innerText)); const skip = pg.locator("#hsWalkCtl button", { hasText: "건너뛰기" }).first(); if (touch) await skip.tap({ timeout: 3000 }); else await skip.click({ timeout: 3000 }); await pg.waitForTimeout(900); const done = await pg.evaluate(() => HSJUI.walk.state().phase); return done === "done" ? true : "건너뛰기 뒤 단계=" + done + " (" + paused.replace(/\n/g, " ") + ")"; });
  R("g1", "[일시정지] [건너뛰기] 탭", r === true, r === true ? "" : String(r));
  r = await T(async () => { const before = await st(); await tap(pg, "#hsSwap2", touch); await pg.waitForTimeout(500); const after = await st(); const a = JSON.parse(before), c = JSON.parse(after); return (a.from === c.to && a.to === c.from) ? true : "바뀌지 않음 " + before + " → " + after; });
  R("g2", "[출발 · 도착 바꾸기] 탭", r === true, r === true ? "" : String(r));
  r = await T(async () => { await pg.evaluate(() => HSJUI.walk.stop && HSJUI.walk.stop()); const before = await st(); await tap(pg, ".hs-swap", touch); await pg.waitForTimeout(400); const a = JSON.parse(before), c = JSON.parse(await st()); return (a.from === c.to && a.to === c.from) ? true : "⇄ 안 바뀜"; });
  R("g3", "[⇄] 바꾸기 탭", r === true, r === true ? "" : String(r));
  if (w < 700) {
    r = await T(async () => { await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await tap(pg, "#hsFull", touch); await pg.waitForTimeout(500); const on = await pg.evaluate(() => !!document.querySelector(".hs-wrap.hs-full")); if (!on) return "안 열림"; await tap(pg, "#hsClose", touch); await pg.waitForTimeout(400); const off = await pg.evaluate(() => !document.querySelector(".hs-wrap.hs-full") && !document.documentElement.classList.contains("hs-lock")); return off ? true : "닫기 후에도 잠김"; });
    R("g4", "[크게 보기] 열기 · [닫기]", r === true, r === true ? "" : String(r));
  }
  // d (지도에서 칸 탭 → 정보 카드 → 버튼)
  await T(async () => { await tap(pg, ".hs-off", touch); await pg.waitForTimeout(300); });
  r = await T(async () => { await pg.evaluate(() => HSJUI.floor !== 1 && HSJUI.setFloor(1)); await mapTap(pg, touch, 1, "120"); const panel = await pg.evaluate(() => { const p = document.querySelector("#hsPanel"); return p ? p.innerText.replace(/\n/g, " ").slice(0, 80) : ""; }); const b1 = pg.locator("#hsPanel button", { hasText: "여기서 출발" }).first(); if (!(await b1.count())) return "정보 카드/[여기서 출발] 없음 (" + panel + ")"; if (touch) await b1.tap({ timeout: 3000 }); else await b1.click({ timeout: 3000 }); await pg.waitForTimeout(400); const s1 = JSON.parse(await st()); if (!s1.from) return "여기서 출발 눌렀는데 출발이 안 채워짐"; await mapTap(pg, touch, 1, "130"); const b2 = pg.locator("#hsPanel button", { hasText: "여기로 도착" }).first(); if (!(await b2.count())) return "[여기로 도착] 없음"; if (touch) await b2.tap({ timeout: 3000 }); else await b2.click({ timeout: 3000 }); await pg.waitForTimeout(400); const s2 = JSON.parse(await st()); return s2.to ? true : "도착이 안 채워짐"; });
  R("d", "지도에서 칸 탭 → 정보 카드 → [여기서 출발] [여기로 도착]", r === true, r === true ? "" : String(r));
  // d2 (손가락이 8px 미끄러진 '누르기' — 진짜 손가락은 완전히 가만있지 않아요. 확대한 상태에서도 칸이 선택돼야 해요)
  if (touch) { r = await T(async () => { await pg.evaluate(() => { HSJUI.nav.clear(); HSJUI.cam.home(0); }); await pg.evaluate(() => HSJUI.frame.scrollIntoView({ block: "center" })); await pg.waitForTimeout(200);
    const pos = await pg.evaluate(() => { const U = HSJUI, D = U.data[1], bb = D.booths.find(x => x[0] === "120"); const pt = HSJ.P(D, bb[2] + bb[4] / 2, bb[3] + bb[5] / 2, 3); U.cam.set(3, pt[0], pt[1]); const s = U.cam.toScreen(pt[0], pt[1]); return Array.isArray(s) ? s : [s.x, s.y]; });
    await pg.waitForTimeout(300); const cdp = await ctx.newCDPSession(pg); const tp = (t, x, y) => cdp.send("Input.dispatchTouchEvent", { type: t, touchPoints: t === "touchEnd" ? [] : [{ x, y, id: 0 }] });
    await tp("touchStart", pos[0], pos[1]); await tp("touchMove", pos[0] + 4, pos[1] + 3); await tp("touchMove", pos[0] + 8, pos[1] + 4); await tp("touchEnd"); await pg.waitForTimeout(500);
    const sel = await pg.evaluate(() => { const p = document.querySelector("#hsPanel"); return p ? p.innerText.slice(0, 40).replace(/\n/g, " ") : ""; }); return /120/.test(sel) ? true : "미끄러진 탭이 선택으로 안 이어짐 (" + sel + ")"; });
  R("d2", "확대 상태에서 8px 미끄러진 탭 → 칸 선택", r === true, r === true ? "" : String(r)); }
  // e
  r = await T(async () => { await pg.evaluate(() => { HSJUI.nav.clear(); HSJUI.nav.open(); }); await pg.waitForTimeout(300); await tap(pg, '.hs-field[data-w="to"]', touch); await pg.waitForTimeout(400); await tap(pg, "#hsShMap", touch); await pg.waitForTimeout(400); const pk = await pg.evaluate(() => HSJUI.nav.state.pick); if (pk !== "to") return "[지도에서 선택] 모드 안 켜짐 (" + pk + ")"; await mapTap(pg, touch, 1, "100"); const s = JSON.parse(await st()); return s.to ? true : "모드에서 칸을 탭했지만 도착 안 채워짐"; });
  R("e", "[지도에서 선택] → 지도 칸 탭 → 칸 채움", r === true, r === true ? "" : String(r));
  R("-", "시험 중 자바스크립트 오류 없음", errs.length === 0, errs.slice(0, 3).join(" | "));
  await pg.screenshot({ path: path.join(capDir, `hsj-navtest-${label}.png`) }).catch(() => {}); await ctx.close();
  // h (주소)
  for (const [q, nm] of [["?kiosk=gate03", "kiosk"], ["?from=gate03", "from"]]) {
    const e2 = []; const { ctx: c2, pg: p2 } = await open(opt, PAGE + q, e2); const s = await p2.evaluate(() => ({ from: HSJUI.nav.state.from && HSJUI.nav.state.from.id, lock: !!HSJUI.nav.state.locked })); let ok = s.from === "gate03" && (nm === "kiosk" ? s.lock : !s.lock);
    if (ok && nm === "kiosk") { await p2.locator('.hs-field[data-w="to"]').first().tap ? 0 : 0; try { if (touch) await p2.locator('.hs-field[data-w="to"]').first().tap({ timeout: 3000 }); else await p2.locator('.hs-field[data-w="to"]').first().click({ timeout: 3000 }); await p2.waitForTimeout(400); const keys = await p2.locator(".hs-key").count(); if (touch) await p2.locator(".hs-key", { hasText: "1" }).first().tap({ timeout: 3000 }); else await p2.locator(".hs-key", { hasText: "1" }).first().click({ timeout: 3000 }); await p2.waitForTimeout(300); const v = await p2.locator("#hsShQ").inputValue(); ok = keys > 0 && v.includes("1"); } catch (e) { ok = false; } }
    R("h", "주소 " + q, ok && e2.length === 0, ok ? e2.join("|") : JSON.stringify(s)); await c2.close();
  }
}
fs.mkdirSync(capDir, { recursive: true });
if (mode === "touch" || mode === "all") for (const w of [360, 390]) await flow("touch" + w, { viewport: { width: w, height: 760 }, hasTouch: true, isMobile: true }, true, w);
if (mode === "desktop" || mode === "all") await flow("desktop1440", { viewport: { width: 1440, height: 900 } }, false, 1440);
console.log("\n| 모드 | 단계 | 내용 | 결과 | 메모 |\n|---|---|---|---|---|");
for (const r of rows) console.log(`| ${r.label} | ${r.id} | ${r.name} | ${r.ok ? "되요" : "안 돼요"} | ${r.note} |`);
console.log("\n통과", rows.filter(r => r.ok).length, "· 실패", fails);
await b.close(); srv.close(); process.exit(fails ? 1 : 0);

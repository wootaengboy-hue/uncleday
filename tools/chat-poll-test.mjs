// 열린 대화 새로 보기 시험 — 가짜 sb · 테스트 데이터: 가벼운 확인만 · 바뀌면 전체 · 탭 숨김이면 멈춤
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const src = fs.readFileSync("admin-chat.js", "utf8"); const a = src.indexOf("async function openThread(id) {"), b = src.indexOf("// 마무리 인사 기본 문구");
const code = src.slice(a, b);
const br = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const pg = await br.newPage(); await pg.route("http://t.test/", r => r.fulfill({ contentType: "text/html", body: "<!doctype html><body>" })); await pg.goto("http://t.test/");
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
await pg.clock.install();
await pg.evaluate(code0 => {
  window.log = []; window.last = "a"; window.hid = false;
  Object.defineProperty(document, "hidden", { get: () => window.hid });
  window.TAB = "chat"; window.THREADS = [{ id: "T", last_at: "a", last_from: "guest", guest_seen_at: null, status: "open", admin_seen_at: "x" }]; window.CHAT_CUR = null; window.CHAT_MSGS = []; window.CHAT_TIMER = null; window.NAV_QUIET = false;
  window.chatUnread = () => false; window.chatCount = () => {}; window.drawChat = () => {}; window.navSync = () => {}; window.drawThread = () => log.push("draw");
  window.sb = { from: t => ({ select: cols => ({ eq: () => ({ order: async () => { log.push("msgs"); return { data: [{ id: 1 }] }; }, maybeSingle: async () => { log.push(cols === "*" ? "thread*" : "light"); return { data: { id: "T", last_at: window.last, last_from: "guest", guest_seen_at: null, status: "open", admin_seen_at: "x" } }; } }) }), update: () => ({ eq: () => ({ then: f => f() }) }) }) };
  (0, eval)(code0 + ";window.openThread=openThread;");
}, code);
await pg.evaluate(() => openThread("T")); await pg.clock.runFor(100);
await pg.evaluate(() => (window.log.length = 0));
await pg.clock.runFor(5100); await pg.clock.runFor(5100);
let L = await pg.evaluate(() => window.log); R("바뀐 게 없으면 가벼운 확인만", L.length >= 2 && L.every(x => x === "light"), L.join());
await pg.evaluate(() => { window.log.length = 0; window.last = "b"; }); await pg.clock.runFor(5100);
L = await pg.evaluate(() => window.log); R("시각이 바뀌면 전체 글 받기", L.includes("msgs"), L.join());
await pg.evaluate(() => { window.log.length = 0; window.hid = true; }); await pg.clock.runFor(20000);
L = await pg.evaluate(() => window.log); R("탭이 숨겨지면 요청 0", L.length === 0, L.join());
await pg.evaluate(() => { window.hid = false; document.dispatchEvent(new Event("visibilitychange")); }); await pg.clock.runFor(5100);
L = await pg.evaluate(() => window.log); R("다시 보이면 한 번 전체 새로고침", L.includes("msgs"), L.join());
await br.close(); console.log(fail ? "FAILED" : "ALL PASS"); await new Promise(r => setTimeout(r, 80)); process.exit(fail ? 1 : 0);

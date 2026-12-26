// 관리자 채팅 이메일 등록 창 시험 — 가짜 sb · 테스트 데이터 · 가짜 주소만
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const src = fs.readFileSync("admin-chat.js", "utf8"); const a = src.indexOf("const CHAT_EM = {};"), b = src.indexOf("function drawThread() {");
const code = src.slice(a, b);
const b0 = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
for (const [w, field] of [[390, false], [1440, false], [390, true]]) {
  const pg = await b0.newPage({ viewport: { width: w, height: 800 } });
  await pg.route("http://t.test/", r => r.fulfill({ contentType: "text/html", body: "<!doctype html><meta charset=utf-8><style>.overlay{position:fixed;inset:0;background:#0006;display:flex;align-items:center;justify-content:center}.modal{background:#fff;padding:16px;max-height:90vh;overflow:auto}</style><div class='chat-main'><div class='cm-trbar'>bar</div></div>" }));
  await pg.goto("http://t.test/");
  await pg.evaluate(([code, field]) => {
    window.calls = []; window.state = null; window.CHAT_CUR = "T1";
    window.esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
    window.toast = m => window.calls.push("toast:" + m); window.IS_FIELD = () => field;
    window.sb = { rpc: async (n, a) => { window.calls.push(n + ":" + JSON.stringify(a)); if (n === "chat_email_admin") return { data: window.state }; if (n === "chat_email_backlog") return { data: 2 }; if (n === "chat_email_admin_set") { window.state = { email: a.em, lang: a.lg, src: "admin", added_by: "관리자(시험)", added_at: new Date().toISOString(), sent_count: 0, log: [], hist: [{ at: new Date().toISOString(), actor: "관리자(시험)", action: "register" }] }; return { data: { ok: true } }; } if (n === "chat_email_admin_clear") { window.state = null; return { data: { ok: true } }; } return { data: null }; },
      from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { contact: "연락처 kim.test@example.test 입니다" } }) }) }) }) };
    (0, eval)(code + ";window.chatEmailLine=chatEmailLine;");
  }, [code, field]);
  const th = { id: "T1", contact: "", lang: "ko" };
  await pg.evaluate(t => chatEmailLine(document.querySelector(".chat-main"), t), th); await pg.waitForTimeout(150);
  const tag = `${w}${field ? " 현장" : ""}`;
  if (field) { R(tag + " 현장 영업은 등록 버튼 없음", await pg.locator("[data-emreg]").count() === 0 && await pg.locator("[data-emsug]").count() === 0); await pg.close(); continue; }
  R(tag + " 이메일 없음 + 등록 버튼", await pg.locator("[data-emreg]").count() === 1);
  R(tag + " 문의기록 연락처는 제안 버튼만 (칸은 비어 있음)", await pg.locator("[data-emsug]").count() === 1);
  await pg.click("[data-emreg]"); await pg.waitForSelector("#emA");
  R(tag + " 제안 없이 열면 칸이 비어 있음", (await pg.inputValue("#emA")) === "" && (await pg.inputValue("#emB")) === "");
  R(tag + " 읽지 않은 답변 N개 표시", /2개/.test(await pg.textContent("#emBkN")) || await pg.waitForFunction(() => /2개/.test(document.querySelector("#emBkN").textContent)).then(() => true));
  await pg.fill("#emA", "kim@gamil.com"); R(tag + " 오타 도메인 경고", /gmail\.com/.test(await pg.textContent("#emWarn")));
  await pg.fill("#emA", "kim.test@example.test"); await pg.fill("#emB", "kim.tset@example.test"); await pg.click("#emOk");
  R(tag + " 두 주소 다르면 막힘", /달라요/.test(await pg.textContent("#emMsg")));
  await pg.fill("#emB", "kim.test@example.test"); await pg.click("#emOk");
  R(tag + " 체크 없으면 막힘 · 서버 호출 없음", /확인 체크/.test(await pg.textContent("#emMsg")) && !(await pg.evaluate(() => window.calls)).some(c => c.startsWith("chat_email_admin_set")));
  const ov = await pg.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1); R(tag + " 옆 넘침 없음", !ov);
  if (w === 390) await pg.screenshot({ path: "작업물/캡처/chat-email-dlg-390.png" });
  await pg.check("#emC"); await pg.click("#emOk"); await pg.waitForFunction(() => window.calls.some(c => c.startsWith("chat_email_admin_set"))); await pg.waitForTimeout(300);
  const call = (await pg.evaluate(() => window.calls)).find(c => c.startsWith("chat_email_admin_set"));
  R(tag + " 등록 호출 (확인 · 읽지 않은 답변 보내기 기본 켜짐)", /"consent":true/.test(call) && /"send_backlog":true/.test(call));
  R(tag + " 등록 뒤 '관리자 등록' 표시 · 변경 · 해지 버튼", /관리자 등록/.test(await pg.textContent(".cm-em")) && await pg.locator("[data-emchg]").count() === 1 && await pg.locator("[data-emclr]").count() === 1);
  await pg.click("[data-emclr]"); await pg.waitForSelector("#emO");
  R(tag + " 해지 창: 수신 거부 체크 기본 꺼짐", !(await pg.isChecked("#emO")));
  await pg.check("#emO"); await pg.click("#emOk"); await pg.waitForFunction(() => window.calls.some(c => c.startsWith("chat_email_admin_clear")));
  R(tag + " 해지 호출 optout true", (await pg.evaluate(() => window.calls)).some(c => /chat_email_admin_clear/.test(c) && /"optout":true/.test(c)));
  await pg.close();
}
await b0.close(); console.log(fail ? `FAILED ${fail}` : "ALL PASS"); await new Promise(r => setTimeout(r, 80)); process.exit(fail ? 1 : 0);

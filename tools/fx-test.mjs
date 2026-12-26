// 환율 표시 시험 — 가짜 fx.json · 테스트 데이터
import { createRequire } from "module"; import fs from "fs";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const br = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const files = ["config.js", "cities.js", "data.js", "i18n.js", "common.js"].map(f => [f, fs.existsSync(f) ? fs.readFileSync(f, "utf8") : ""]);
async function run(lng, fx, cache) {
  const ctx = await br.newContext({ locale: lng }); const pg = await ctx.newPage();
  await pg.route("http://t.test/", r => r.fulfill({ contentType: "text/html", body: "<!doctype html><html><body><div id='langs'></div><div id='cities'></div></body></html>" }));
  await pg.route("http://t.test/data/fx.json", r => fx ? r.fulfill({ contentType: "application/json", body: JSON.stringify(fx) }) : r.fulfill({ status: 404, body: "" }));
  await pg.goto("http://t.test/");
  if (cache) await pg.evaluate(c => localStorage.setItem("ud_fx", JSON.stringify(c)), cache);
  await pg.evaluate(l => localStorage.setItem("lang", l), lng === "zh-TW" ? "zh-TW" : lng.slice(0, 2));
  const errs = []; pg.on("pageerror", e => errs.push(e.message));
  for (const [n, c] of files) if (c) await pg.addScriptTag({ content: c.replace(/^const /gm, "var ").replace(/^let /gm, "var ") });
  await pg.waitForTimeout(400);
  const out = await pg.evaluate(() => ({ m: typeof money === "function" ? money(450000) : "", n: typeof fxNote === "function" ? fxNote() : "", d: typeof FX !== "undefined" ? FX.d : "" }));
  await ctx.close(); return { ...out, errs };
}
const today = new Date().toISOString().slice(0, 10);
const fx = { date: today, source: "exchangerate-api", vnd: { KRW: 0.05, USD: 0.00004, JPY: 0.006, EUR: 0.000035, IDR: 0.7 } };
let o = await run("ko-KR", fx); R("한국어: 새 환율(0.05)로 ₩22,500", /₩22,500/.test(o.m), o.m + o.errs.join());
R("기준일 · 참고용 · 매장 가격 문구 · 출처 표시", o.n.includes(today) && /참고용/.test(o.n) && /₫/.test(o.n) && /Exchange Rate API/.test(o.n), o.n);
o = await run("en-US", fx); R("영어: US$18", /US\$18/.test(o.m), o.m); R("영어 문구", /Converted amounts are a guide/.test(o.n), o.n);
o = await run("ko-KR", null); R("fx.json 없으면 고정값(0.055 → ₩24,800)", /₩24,800/.test(o.m) && !/\d{4}-\d\d-\d\d/.test(o.n), o.m + "|" + o.n);
const old = new Date(Date.now() - 40 * 864e5).toISOString().slice(0, 10);
o = await run("ko-KR", { ...fx, date: old }); R("40일 지난 값은 안 씀(고정값)", /₩24,800/.test(o.m), o.m);
const d10 = new Date(Date.now() - 10 * 864e5).toISOString().slice(0, 10);
o = await run("ko-KR", { ...fx, date: d10 }); R("10일 지난 값은 쓰되 '오래됐어요' 표시", /₩22,500/.test(o.m) && /오래됐어요/.test(o.n), o.m + o.n);
o = await run("ko-KR", null, fx); R("저장해 둔 값(이 브라우저)을 먼저 씀", /₩22,500/.test(o.m), o.m);
o = await run("ko-KR", { date: today, source: "x", vnd: { KRW: 9 } }); R("이상한 값(5 이상)은 무시", /₩24,800/.test(o.m), o.m);
o = await run("vi-VN", fx); R("베트남어는 환산 없음 · 안내도 없음", !/약|≈/.test(o.m) && o.n === "", o.m + "|" + o.n);
for (const l of ["ja-JP", "zh-CN", "zh-TW", "ru-RU", "fr-FR", "de-DE", "es-ES", "hi-IN", "th-TH", "id-ID"]) { o = await run(l, fx); R(l + " 문구 있음", o.n.includes(today) && !o.n.includes("fxNote"), o.m); }
await br.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); await new Promise(r => setTimeout(r, 80)); process.exit(fail ? 1 : 0);

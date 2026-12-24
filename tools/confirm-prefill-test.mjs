// 예약 확정 창 미리 채우기 시험 — 진짜 newBooking 함수(admin.js)를 꺼내서 가짜 업체 · 가짜 값(테스트 데이터)으로 실행
// 사용: PW_DIR=<playwright-core 폴더> node tools/confirm-prefill-test.mjs
import { createRequire } from "module"; import fs from "fs"; import path from "path";
const require = createRequire(process.env.PW_DIR + "/"); const { chromium } = require("playwright-core");
const ROOT = process.cwd(), capDir = path.join(ROOT, "작업물", "캡처"); fs.mkdirSync(capDir, { recursive: true });
const src = fs.readFileSync("admin.js", "utf8");
const i0 = src.indexOf("function newBooking(pre = {})"), m = src.slice(i0).search(/\r?\n\}\r?\n/);
const fn = src.slice(i0, i0 + m + 3);
const css = fs.readFileSync("admin.html", "utf8").match(/<style>([\s\S]*?)<\/style>/)[1];
const M = (ko, en, min, price) => ({ name: { ko, en, vi: en }, min, price });
const shops = [
  { id: "a-spa", city: "danang", name: { ko: "에이 스파", en: "A Spa" }, menu: [M("전신 마사지", "Body massage", 60, 400000), M("발 마사지", "Foot massage", 60, 300000)] },
  { id: "b-spa", city: "danang", name: { ko: "비 스파", en: "B Spa" }, menu: [M("아로마 마사지", "Aroma massage", 90, 600000)] },
  { id: "c-nail", city: "hoian", name: { ko: "씨 네일", en: "C Nail" }, menu: [M("젤 네일", "Gel nail", 60, 250000)] }];
const html = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>
<script>
const shops=${JSON.stringify(shops)}; const isPub=s=>true; const shopById=id=>shops.find(s=>s.id===id);
const esc=s=>String(s==null?"":s).replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
const cityName=c=>({danang:"다낭",hoian:"호이안"}[c]||c); const vnToday=()=>"2026-12-25"; const vnd=n=>"₫"+n; const num=x=>+String(x).replace(/\\D/g,"")||null;
const LANG_KO={ko:"한국어",en:"영어",vi:"베트남어"}; const rateOf=()=>10; const BKI={merge:x=>x,sum:()=>({}),store:x=>x};
const ctFields=()=>'<input id="nPh"><input id="nId"><input id="nEm">'; const ctSplit=v=>({phone:[],id:[],email:[]}); const ctRead=()=>"";
${fn}
window.open1=pre=>newBooking(pre);
</script></body></html>`;
const b = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
for (const [w, h] of [[1440, 900], [390, 844]]) {
  const pg = await b.newPage({ viewport: { width: w, height: h } }); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.setContent(html); await pg.waitForTimeout(200); if (errs.length) console.log("PAGEERR", errs);
  const st = () => pg.evaluate(() => ({ shop: nShop.value, menu: nMenu.value, menuTxt: nMenu.selectedOptions[0] && nMenu.selectedOptions[0].textContent, date: nDate.value, time: nTime.value, ppl: nPpl.value, lang: nLang.value,
    note: (document.querySelector("#nWishNote") || {}).hidden === false ? document.querySelector("#nWishNote").textContent : "", chips: [...document.querySelectorAll("#nShopChips [data-sc]")].map(x => x.dataset.sc) }));
  // 1) 마지막 기록 업체(b-spa) + 메뉴 + 인원 + 날짜 + 다른 업체 칩
  await pg.evaluate(() => open1({ title: "예약 확정", name: "테스트 손님", contact: "", lang: "en", shop: "b-spa", src: "kakao", wish: { date: "2026-12-30", time: "14:30", people: 2, menu: "Aroma massage" }, shops: ["b-spa", "a-spa", "c-nail"], save: async () => { } }));
  let s = await st(); R(w + " 업체=마지막", s.shop === "b-spa", s.shop); R(w + " 메뉴 맞춤", s.menu === "0" && /아로마/.test(s.menuTxt), s.menuTxt);
  R(w + " 날짜 · 인원 · 언어", s.date === "2026-12-30" && s.time === "14:30" && s.ppl === "2" && s.lang === "en", JSON.stringify([s.date, s.time, s.ppl, s.lang])); R(w + " 다른 업체 칩 2개", s.chips.join() === "a-spa,c-nail", s.chips.join());
  await pg.screenshot({ path: path.join(capDir, `confirm-prefill-${w}-1.png`) });
  // 2) 칩으로 업체를 바꾸면 메뉴 목록이 따라가고, 맞는 메뉴가 없으면 비우고 안내
  await pg.click('[data-sc="a-spa"]'); s = await st(); R(w + " 칩 → 업체 바뀜", s.shop === "a-spa", s.shop);
  R(w + " 메뉴 없음 → 안내", /메뉴판에 없어/.test(s.note), s.note); R(w + " 메뉴는 비어 있음(직접 고르기)", s.menu === "" && /골라/.test(s.menuTxt), s.menuTxt);
  await pg.screenshot({ path: path.join(capDir, `confirm-prefill-${w}-2.png`) });
  await pg.evaluate(() => document.querySelector(".overlay").remove());
  // 3) 기록이 비어 있으면 그대로 비움
  await pg.evaluate(() => open1({ title: "예약 확정", name: "손님", lang: "ko", shop: "a-spa", wish: { date: null, people: null, menu: null }, shops: ["a-spa"], save: async () => { } }));
  s = await st(); R(w + " 빈 기록: 날짜 비움 · 인원 1 · 안내 없음 · 칩 없음", s.date === "" && s.time === "" && s.ppl === "1" && !s.note && !s.chips.length, JSON.stringify(s));
  await pg.evaluate(() => document.querySelector(".overlay").remove());
  // 4) 지난 날짜는 채우지 않아요
  await pg.evaluate(() => open1({ title: "예약 확정", name: "손님", lang: "ko", shop: "a-spa", wish: { date: "2026-12-01", people: 3, menu: "전신" }, shops: ["a-spa"], save: async () => { } }));
  s = await st(); R(w + " 지난 날짜 비움 · 메뉴 한글 일치", s.date === "" && s.ppl === "3" && /전신/.test(s.menuTxt), JSON.stringify([s.date, s.ppl, s.menuTxt]));
  R(w + " 옆 넘침 없음", await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)); R(w + " 오류 없음", !errs.length, errs.join("|"));
  await pg.close();
}
await b.close(); console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

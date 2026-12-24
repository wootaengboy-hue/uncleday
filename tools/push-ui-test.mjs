// 사장님 화면 휴대폰 알림 카드 시험 (진짜 크롬 · 가짜 서비스 워커 · 가짜 DB 함수) · PW_DIR=<playwright-core 폴더> node tools/push-ui-test.mjs
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module";
const ROOT = path.resolve(import.meta.dirname, ".."); const { chromium } = createRequire(path.join(process.env.PW_DIR, "x.js"))("playwright-core");
const rows = []; const R = (id, name, ok, note = "") => { rows.push(ok); console.log(`${ok ? "ok  " : "FAIL"} ${id} ${name}${note ? " · " + note : ""}`); };
const src = fs.readFileSync(path.join(ROOT, "owner-push.js"), "utf8");
const KEY = "BEl62iUYgUivxIkv69yViEuiBIa-Ib9-SkvMeAtA3LBrBrAWTCs8-OYyXFVIXXM_lc4WbPMtV7CNaQmzDLy6Vf8";   // 시험용 아무 공개 키(비공개 키 아님)
const withKey = s => s.replace('const VAPID_PUBLIC = "";', `const VAPID_PUBLIC = "${KEY}";`);
const browser = await chromium.launch({ executablePath: "C:/Program Files/Google/Chrome/Application/chrome.exe", headless: true });
const AND = "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 Chrome/126 Mobile Safari/537.36";
const IOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1";

async function page(ua, standalone) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, userAgent: ua, hasTouch: true });
  const pg = await ctx.newPage(); const errs = []; pg.on("pageerror", e => errs.push(e.message));
  await pg.route("https://t.example/**", r => r.fulfill({ contentType: "text/html", body: "<!doctype html><html><body><main id='main'></main></body></html>" }));
  await pg.addInitScript(sa => {
    window.__calls = []; let subbed = null, perm = "default";
    const sub = { endpoint: "https://push.example/e1", toJSON() { return { endpoint: this.endpoint, keys: { p256dh: "P", auth: "A" } }; }, unsubscribe: async () => { subbed = null; return true; } };
    const reg = { pushManager: { getSubscription: async () => subbed, subscribe: async o => { window.__calls.push(["subscribe", !!o.applicationServerKey, o.userVisibleOnly]); subbed = sub; return sub; } } };
    Object.defineProperty(navigator, "serviceWorker", { value: { ready: Promise.resolve(reg), getRegistration: async () => reg }, configurable: true });
    window.PushManager = function () {};
    window.Notification = { get permission() { return perm; }, requestPermission: async () => { window.__calls.push(["ask"]); perm = "granted"; return "granted"; } };
    if (sa) Object.defineProperty(navigator, "standalone", { value: true });
  }, standalone);
  await pg.goto("https://t.example/o");
  return { ctx, pg, errs };
}
const mount = pg => pg.evaluate(() => {
  window.__rpc = []; const on = { v: false };
  const rpc = async (fn, a) => {
    window.__rpc.push([fn, a]);
    if (fn === "owner_push_status") return { this_device: on.v, shop_on: true, enabled: true, devices: on.v ? 1 : 0 };
    if (fn === "owner_push_subscribe") { on.v = true; return { ok: true }; }
    if (fn === "owner_push_unsubscribe") { on.v = false; return null; }
    if (fn === "owner_push_test") return { ok: true, req: 7 };
    if (fn === "push_test_result") return { done: true, status: 200, body: '{"sent":1,"failed":0}' };
  };
  OwnerPush.mount(document.getElementById("main"), { rpc, shopId: "s1", getLang: () => window.__lang || "vi" });
});

{ const { ctx, pg, errs } = await page(AND, false); await pg.addScriptTag({ content: withKey(src) });
  await mount(pg); await pg.waitForSelector("[data-pp=on]");
  R("u0", "화면을 열자마자 권한을 묻지 않아요", (await pg.evaluate(() => window.__calls.filter(c => c[0] === "ask").length)) === 0);
  R("u1", "베트남어가 기본이에요", /Bật thông báo/.test(await pg.textContent("#ownerPush")));
  await pg.click("[data-pp=on]"); await pg.waitForSelector("[data-pp=test]");
  const calls = await pg.evaluate(() => ({ c: window.__calls, r: window.__rpc }));
  R("u2", "누를 때만 권한을 묻고 구독해요", calls.c.some(c => c[0] === "ask") && calls.c.some(c => c[0] === "subscribe" && c[1] && c[2]));
  const sv = calls.r.find(x => x[0] === "owner_push_subscribe")[1];
  R("u3", "저장 함수에 업체 · 주소 · 키 · 언어가 가요", sv.shop === "s1" && sv.p_endpoint === "https://push.example/e1" && sv.p_p256dh === "P" && sv.p_auth === "A" && sv.p_lang === "vi");
  await pg.click("[data-pp=test]"); await pg.waitForFunction(() => /Đã gửi/.test(document.getElementById("ppMsg").textContent));
  R("u4", "테스트 알림 결과가 화면에 바로 보여요", true);
  await pg.screenshot({ path: path.join(ROOT, "작업물/캡처/push-owner-card-390.png") });
  await pg.click("[data-pp=off]"); await pg.waitForSelector("[data-pp=on]");
  R("u5", "끄면 구독 정보가 지워져요", await pg.evaluate(() => window.__rpc.some(x => x[0] === "owner_push_unsubscribe")));
  R("u6", "화면 오류 없음 · 옆으로 안 밀려요", errs.length === 0 && (await pg.evaluate(() => document.documentElement.scrollWidth <= innerWidth)), errs[0] || "");
  await ctx.close(); }
{ const { ctx, pg } = await page(AND, false); await pg.addScriptTag({ content: src }); await mount(pg); await pg.waitForSelector("[data-pp=on]"); await pg.click("[data-pp=on]");
  R("u7", "공개 키가 아직 없으면 '준비 중' 안내만 보이고 권한은 안 물어요", /chuẩn bị/.test(await pg.textContent("#ppMsg")) && (await pg.evaluate(() => window.__calls.filter(c => c[0] === "ask").length)) === 0);
  await ctx.close(); }
{ const { ctx, pg } = await page(IOS, false); await pg.addScriptTag({ content: withKey(src) }); await mount(pg);
  const t = await pg.textContent("#ownerPush"); R("u8", "아이폰 홈 화면 추가 전에는 설치 안내만 보여요", /Màn hình chính/.test(t) && (await pg.$$("[data-pp]")).length === 0);
  await pg.evaluate(() => { window.__lang = "ko"; }); await mount(pg); R("u9", "한국어 안내", /홈 화면에 추가/.test(await pg.textContent("#ownerPush")));
  await pg.screenshot({ path: path.join(ROOT, "작업물/캡처/push-owner-ios-390.png") }); await ctx.close(); }
{ const { ctx, pg } = await page(IOS, true); await pg.addScriptTag({ content: withKey(src) }); await mount(pg); await pg.waitForSelector("[data-pp=on]");
  R("u10", "아이폰도 홈 화면 앱에서는 켜기 버튼이 보여요", true); await ctx.close(); }
await browser.close();
const bad = rows.filter(x => !x).length; console.log(`\n${rows.length - bad} / ${rows.length} 통과${bad ? " · 실패 " + bad : ""}`); process.exit(bad ? 1 : 0);

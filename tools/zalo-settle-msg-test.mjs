// zalo-notify 의 'settle' 글 · 흐름 시험 (가짜 값만 · deno 없이 Node 로 · 테스트 데이터)
import fs from "fs"; import path from "path";
const tmp = process.env.TMP_DIR || "작업물/시험파일";
let src = fs.readFileSync("supabase/functions/zalo-notify/index.ts", "utf8");
src = src.replace(/^import \{ createClient \}.*$/m, "const createClient = () => null;").replace(/if \(import\.meta\.main\) \{[\s\S]*$/, "");
const f = path.resolve(tmp, "zalo-notify-copy.mts"); fs.writeFileSync(f, src);
const { handle, buildSettleMsg, buildPayMsg, buildSettleRemindMsg } = await import("file:///" + f.replace(/\\/g, "/"));
let fail = 0; const R = (n, ok, x = "") => { console.log(ok ? "OK  " : "FAIL", n, x); if (!ok) fail++; };
const B = { code: "UD-TEST-1", status: "visited", shop_token: "x".repeat(30), visit_date: "2026-12-20", visit_time: "15:00", people: 2,
  customer_name: "Kim 010-1234-5678 a@b.com", menu_name: "발 마사지", menu_min: 60, items: null, shop_menu: [{ name: { ko: "발 마사지", vi: "Massage chân" } }] };
const TK = "a".repeat(64);
const m = buildSettleMsg(B, { token: TK, expected: 300000, expected_src: "menu" });
R("링크가 settle.html#열쇠", m.includes("/settle.html#" + TK));
R("손님 연락처 · 메일 없음", !/010|@|1234/.test(m));
R("가격표 금액(고정 가격 분야만)", m.includes("300,000 ₫") && !buildSettleMsg(B, { token: TK, expected: 300000, expected_src: "ref" }).includes("300,000"));
R("시간을 약속하는 말 없음", !/(1분|24\/7|선착순|곧|몇 분|phút nữa|ngay lập tức)/i.test(m), m.split("\n")[0]);
R("베트남어 메뉴 이름", m.includes("Massage chân (60 phút)"));
const calls = [];
const mk = (over = {}) => ({
  rpc: async (fn, a) => { calls.push(fn); if (fn === "zalo_claim_send") return { data: { recipients: [{ log_id: 1, chat_id: "c", slot: 1 }], booking: B } };
    if (fn === "settle_mint_token") return { data: over.mint ?? { token: TK, expected: 1, expected_src: "menu" } }; return { data: null, error: null }; },
  send: async (_s, _c, t) => { over.sent = t; return { ok: over.ok !== false }; }, secret: "s" });
const req = () => new Request("https://x", { method: "POST", headers: { "x-zalo-notify-secret": "s" }, body: JSON.stringify({ event_type: "settle", booking_id: "b", event_id: 1 }) });
let o = {}; let r = await (await handle(req(), mk(o))).json();
R("보내기 → 열쇠 받기 → 결과 기록", r.sent === 1 && calls.join() === "zalo_claim_send,settle_mint_token,zalo_finish_send,settle_notify_done" && o.sent.includes(TK), calls.join());
calls.length = 0; o = { mint: { skip: "closed" } }; r = await (await handle(req(), mk(o))).json();
R("이미 닫힌 요청이면 안 보냄", r.skip === "closed" && o.sent === undefined);
calls.length = 0; o = { ok: false }; await handle(req(), mk(o));
R("실패해도 결과를 적음", calls.includes("settle_notify_done"));
const un = await handle(new Request("https://x", { method: "POST", body: "{}" }), mk());
R("비밀값 없으면 401", un.status === 401);
const pm = buildPayMsg(B, { token: TK, paid: 160000, commission: 32000 }, false), pr = buildPayMsg(B, { token: TK, paid: 160000, commission: 32000 }, true);
R("입금 안내: 금액 · 수수료 · 링크 · 연락처 · 계좌 · 수수료율 없음", pm.includes("32,000 ₫") && pm.includes("160,000 ₫") && pm.includes("/settle.html#" + TK) && !/010|@|%|STK|bank/i.test(pm));
R("다시 알림 글은 제목만 다름 · 시간 약속 없음", pr.includes("⏰ Nhắc") && !pm.includes("⏰") && !/(1분|24\/7|선착순|ngay lập tức)/.test(pm + pr));
calls.length = 0; o = {}; const rq = (id) => new Request("https://x", { method: "POST", headers: { "x-zalo-notify-secret": "s" }, body: JSON.stringify({ event_type: "settle_pay", booking_id: "b", event_id: id }) });
r = await (await handle(rq(2), mk(o))).json();
R("입금 안내 흐름: 열쇠(p_pay) → 보냄 → 결과 기록", r.sent === 1 && calls.join() === "zalo_claim_send,settle_mint_token,zalo_finish_send,settle_pay_notify_done" && o.sent.includes("⏰"), calls.join());
// ── 금액 입력 재알림 (universe155)
const r1 = buildSettleRemindMsg(B, { token: TK, expected: 300000, expected_src: "menu" }, 1), r2 = buildSettleRemindMsg(B, { token: TK, expected: 300000, expected_src: "menu" }, 2);
R("재알림: 링크 · 예약번호 · 베트남어 메뉴", r1.includes("/settle.html#" + TK) && r1.includes("UD-TEST-1") && r1.includes("Massage chân (60 phút)"));
R("재알림: 손님 연락처 · 메일 없음", !/010|@|1234/.test(r1 + r2));
R("재알림: 1단계와 2단계 제목이 달라요", r1.split("\n")[0] !== r2.split("\n")[0] && r2.includes("Nhắc lại"));
R("재알림: 압박 · 시간 약속 표현 없음", !/(1분|24\/7|선착순|곧|ngay|lập tức|hạn chót|khẩn|gấp|phút nữa|hôm nay|trong vòng)/i.test(r1 + r2));
calls.length = 0; o = {}; const rr = (st) => new Request("https://x", { method: "POST", headers: { "x-zalo-notify-secret": "s" }, body: JSON.stringify({ event_type: "settle_remind", booking_id: "b", event_id: st, stage: st }) });
r = await (await handle(rr(2), mk(o))).json();
R("재알림 흐름: 열쇠 → 보냄 → 결과(settle_remind_done) · 2단계 문구", r.sent === 1 && calls.join() === "zalo_claim_send,settle_mint_token,zalo_finish_send,settle_remind_done" && o.sent.includes("Nhắc lại"), calls.join());
calls.length = 0; o = { mint: { skip: "closed" } }; r = await (await handle(rr(1), mk(o))).json();
R("재알림: 이미 닫힌 요청이면 안 보냄", r.skip === "closed" && o.sent === undefined);
console.log(fail ? "FAILED " + fail : "ALL PASS"); process.exit(fail ? 1 : 0);

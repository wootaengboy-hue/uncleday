// 📨 zalo-notify: 입점 업체에게 Zalo 로 예약 알림(새 예약 · 시간 변경 · 확정 · 취소 · 답 없을 때 다시 알림)을 보내요
//  · 부르는 곳: DB 트리거 zalo_booking_ev (booking_events 에 새 줄이 생길 때) · 5분 점검 zalo_unanswered_tick · 관리자 [테스트 알림]
//    모두 DB 의 net.http_post 로 부르고, 공유 비밀값 헤더 x-zalo-notify-secret 을 확인해요 (손님 · 브라우저에서는 못 불러요)
//  · 이 함수 설정: Verify JWT 끄기 (DB 가 로그인 표 없이 부르기 때문)
//  · 비밀값(Supabase → Edge Functions → Secrets): ZALO_NOTIFY_SECRET (직접 정한 긴 글자 · DB settings.zalo_fn.secret 과 같은 값)
//      ZALO_BOT_TOKEN_1~3 (봇 토큰 · 앞뒤 공백 · 줄바꿈은 자동으로 지워요)
//  · 보낼지 말지(꺼짐 · 테스트 예약 · 중복 · 한도)는 전부 DB 함수 zalo_claim_send 가 정해요. 이 함수는 글을 만들어 보내고 결과만 알려요.
//  · settle_remind(금액 입력 재알림 · universe155)는 settle 과 같이 새 열쇠를 받아 글에 넣고, 결과를 settle_remind_done 으로 적어요
//  · settle(방문 뒤 금액 확인 안내)는 일회용 링크 열쇠를 DB(settle_mint_token)에서 받아 글에 넣고, 보낸 결과를 settle_notify_done 으로 적어요
//  · 글에는 손님 연락처 · 요청사항 · 메모 · 가격이 없고, 예약 답하기 링크(partner.html)만 있어요. 로그에도 글 · 링크 · 토큰을 남기지 않아요.
//  ⚠ 아래 buildMsg 는 관리자 화면의 shopMsg(admin.js) · shopConfirmMsg(admin-resv.js) 베트남어 글과 같은 모양으로 맞춰 두었어요.
//    한쪽을 고치면 다른 쪽도 같은 모양으로 고쳐 주세요.
import { createClient } from "jsr:@supabase/supabase-js@2";

const BOT_API = "https://bot-api.zaloplatforms.com";
const SITE = "https://www.uncleday.com";

function clean(v: string | undefined | null): string { return (v || "").replace(/[\s\u200b\ufeff]+/g, ""); }

export function safeEq(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

// 메뉴판 JSON 어디에 있든 한국어 이름이 같은 항목을 찾아 베트남어 이름을 돌려줘요
function findViName(menu: unknown, ko: string): string {
  let hit = "";
  const walk = (v: any) => {
    if (hit || !v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v.name && typeof v.name === "object" && v.name.ko === ko) { hit = v.name.vi || v.name.en || ""; return; }
    Object.values(v).forEach(walk);
  };
  walk(menu);
  return hit;
}

type B = {
  code: string; status: string; shop_token: string; visit_date: string | null; visit_time: string | null; people: number;
  customer_name: string | null; menu_name: string | null; menu_min: number | null; items: any[] | null; shop_menu?: unknown;
};

function menuLines(b: B): string[] {
  if (Array.isArray(b.items) && b.items.length > 1) {
    return b.items.map((x: any) => {
      const nm = (x.nm && (x.nm.vi || x.nm.en)) || findViName(b.shop_menu, x.menu) || x.menu || "-";
      return `${nm}${x.min ? ` (${x.min} phút)` : ""} × ${x.qty} người`;
    });
  }
  const ko = b.menu_name || "";
  const nm = (ko && findViName(b.shop_menu, ko)) || ko || "-";
  return [`${nm}${b.menu_min ? ` (${b.menu_min} phút)` : ""}`];
}

export function buildMsg(type: string, b: B): string {
  const nm = String(b.customer_name || "").replace(/\S+@\S+/g, "").replace(/\+?\d[\d\s().-]{5,}\d/g, "").trim() || "-";
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", t = b.visit_time || "-";
  const link = `${SITE}/partner.html?v=2#${b.shop_token}`;
  const head: Record<string, string> = {
    new: `[Uncle Day] Đặt lịch mới · ${b.code}`,
    time: b.status === "confirmed" ? `[Uncle Day] 🔁 Lịch đã THAY ĐỔI · ${b.code}` : `[Uncle Day] 🔁 ĐỔI GIỜ – vui lòng xác nhận giờ MỚI · ${b.code}`,
    confirmed: `[Uncle Day] ✅ Lịch đã XÁC NHẬN · ${b.code}`,
    cancelled: `[Uncle Day] ❌ Lịch đã HỦY · ${b.code}`,
    remind15: `[Uncle Day] ⏰ Nhắc: lịch chưa được trả lời · ${b.code}`,
  };
  const lines = [head[type] || head.new, `📅 ${d} lúc ${t}`];
  if (type === "cancelled") return [...lines, `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`].join("\n").slice(0, 2000);
  const ml = menuLines(b);
  const askReply = type === "new" || type === "remind15" || (type === "time" && b.status !== "confirmed");
  const out = [...lines, ...ml.map((x) => "💆 " + x), `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`];
  if (askReply) out.push("👉 Vui lòng bấm link để NHẬN hoặc TỪ CHỐI lịch:", link);
  else out.push("Xem lịch và nhập số tiền sau khi khách đến:", link);
  return out.join("\n").slice(0, 2000);
}

// 방문 뒤 금액 확인 안내 (손님 연락처 · 요청사항 없음 · 일회용 링크 settle.html#열쇠 · 시간을 약속하는 말 없음)
export function buildSettleMsg(b: B, m: { token: string; expected?: number | null; expected_src?: string | null }, again = false): string {   // again: 관리자가 [다시 확인 요청]을 눌렀을 때 (처음 요청과 구별되는 문구)
  const nm = String(b.customer_name || "").replace(/\S+@\S+/g, "").replace(/\+?\d[\d\s().-]{5,}\d/g, "").trim() || "-";
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", t = b.visit_time || "-";
  const head = again ? `[Uncle Day] 🔁 Vui lòng kiểm tra lại số tiền (bản trước có thể bị nhập nhầm) · ${b.code}` : `[Uncle Day] 💰 Xác nhận số tiền · ${b.code}`;
  const out = [head, `📅 ${d} lúc ${t}`, ...menuLines(b).map((x) => "💆 " + x), `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`];
  if (m.expected && m.expected_src === "menu") out.push(`💵 Giá theo bảng giá: ${Number(m.expected).toLocaleString("en-US")} ₫`);
  out.push(again ? "👉 Vui lòng bấm link MỚI để nhập lại số tiền khách đã thanh toán (hoặc báo khách không đến). Link cũ không còn dùng được:" : "👉 Vui lòng bấm link để xác nhận số tiền khách đã thanh toán (hoặc báo khách không đến):", `${SITE}/settle.html#${m.token}`);
  return out.join("\n").slice(0, 2000);
}

// 금액 입력 재알림 (1단계 = 첫 알림 1일 뒤 · 2단계 = 3일 뒤 · 손님 연락처 · 요청사항 없음 · 압박 · 시간 약속 없는 부드러운 문구 · 새 일회용 링크)
export function buildSettleRemindMsg(b: B, m: { token: string; expected?: number | null; expected_src?: string | null }, stage: number): string {
  const nm = String(b.customer_name || "").replace(/\S+@\S+/g, "").replace(/\+?\d[\d\s().-]{5,}\d/g, "").trim() || "-";
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", t = b.visit_time || "-";
  const head = stage >= 2 ? `[Uncle Day] 🔔 Nhắc lại: số tiền khách thanh toán chưa được nhập · ${b.code}` : `[Uncle Day] 🔔 Nhắc nhẹ: xác nhận số tiền khách thanh toán · ${b.code}`;
  const out = [head, `📅 ${d} lúc ${t}`, ...menuLines(b).map((x) => "💆 " + x), `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`];
  if (m.expected && m.expected_src === "menu") out.push(`💵 Giá theo bảng giá: ${Number(m.expected).toLocaleString("en-US")} ₫`);
  out.push("👉 Khi thuận tiện, vui lòng bấm link để nhập số tiền khách đã thanh toán (hoặc báo khách không đến). Link này thay cho link trước:", `${SITE}/settle.html#${m.token}`);
  return out.join("\n").slice(0, 2000);
}

// 수수료 입금 안내 (금액 · 수수료만 · 계좌는 링크 화면에서 · 계약 조건 · 손님 연락처 없음 · 시간을 약속하는 말 없음)
export function buildPayMsg(b: B, m: { token: string; paid?: number | null; commission?: number | null }, remind: boolean): string {
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-";
  const f = (n: number | null | undefined) => Number(n || 0).toLocaleString("en-US") + " ₫";
  const out = [remind ? `[Uncle Day] ⏰ Nhắc: hoa hồng chưa được xác nhận · ${b.code}` : `[Uncle Day] 💳 Hoa hồng cần chuyển khoản · ${b.code}`, `📅 ${d}`];
  if (m.paid) out.push(`💵 Số tiền khách thanh toán: ${f(m.paid)}`);
  out.push(`🧾 Hoa hồng: ${f(m.commission)}`, "👉 Vui lòng bấm link để xem thông tin chuyển khoản, sau khi chuyển hãy bấm \"Đã chuyển khoản\":", `${SITE}/settle.html#${m.token}`);
  return out.join("\n").slice(0, 2000);
}

export const TEST_MSG = "[Uncle Day] 🔔 TEST – Tin nhắn thử nghiệm (không phải đặt lịch thật)\nNếu bạn thấy tin này, kết nối thông báo đặt lịch đã hoạt động.\n(테스트입니다)";

// ── 관리자 화면 '나가는 문구 미리보기'용 (읽기 전용 · 아무에게도 보내지 않고 DB 도 읽지 않아요 · 값은 전부 가짜 예시)
//    한국어 뜻은 참고용이에요 — 업체에는 베트남어만 나가요. 위 buildMsg · buildSettleMsg · buildPayMsg 를 고치면 아래 한국어 뜻도 같이 고쳐 주세요.
const FAKE: B = {
  code: "UD-0000", status: "pending", shop_token: "<열쇠>", visit_date: "2026-12-28", visit_time: "14:00", people: 2,
  customer_name: "예시 손님", menu_name: "예시 마사지", menu_min: 90, items: null,
  shop_menu: [{ name: { ko: "예시 마사지", vi: "Massage mẫu" } }],
};
function koBook(head: string, o: { cancel?: boolean; ask?: boolean }): string {
  const a = ["[Uncle Day] " + head, "📅 28/12/2026 · 14:00"];
  if (o.cancel) return [...a, "👤 손님: 예시 손님", "👥 인원: 2명"].join("\n");
  a.push("💆 예시 마사지 (90분)", "👤 손님: 예시 손님", "👥 인원: 2명");
  a.push(o.ask ? "👉 링크를 눌러 이 예약을 수락하거나 거절해 주세요:\n" + SITE + "/partner.html?v=2#<열쇠>" : "예약을 보고, 손님이 다녀간 뒤 금액을 입력해 주세요:\n" + SITE + "/partner.html?v=2#<열쇠>");
  return a.join("\n");
}
export function buildPreview() {
  const v = (label: string, vi: string, ko: string) => ({ label, vi, ko });
  const mk = (type: string, status = "pending") => buildMsg(type, { ...FAKE, status });
  const pay = (remind: boolean) => buildPayMsg(FAKE, { token: "<열쇠>", paid: 1000000, commission: 150000 }, remind);
  return [
    { kind: "test", name: "테스트", variants: [v("테스트 알림", TEST_MSG, "[Uncle Day] 🔔 테스트예요 – 실제 예약이 아니에요.\n이 글이 보이면 예약 알림 연결이 된 거예요.\n(테스트입니다)")] },
    { kind: "new", name: "새 예약", variants: [v("새 예약", mk("new"), koBook("새 예약 · UD-0000", { ask: true }))] },
    { kind: "time", name: "시간 변경", variants: [
      v("확정 전 (새 시간 확인 요청)", mk("time", "pending"), koBook("🔁 시간 변경 – 새 시간을 확인해 주세요 · UD-0000", { ask: true })),
      v("확정 뒤 (변경 안내)", mk("time", "confirmed"), koBook("🔁 예약이 변경됐어요 · UD-0000", {})),
    ] },
    { kind: "confirmed", name: "확정", variants: [v("예약 확정", mk("confirmed", "confirmed"), koBook("✅ 예약이 확정됐어요 · UD-0000", {}))] },
    { kind: "cancelled", name: "취소", variants: [v("예약 취소", mk("cancelled", "cancelled"), koBook("❌ 예약이 취소됐어요 · UD-0000", { cancel: true }))] },
    { kind: "remind15", name: "재알림", variants: [v("답 없음 재알림", mk("remind15"), koBook("⏰ 아직 답이 없는 예약이에요 · UD-0000", { ask: true }))] },
    { kind: "settle", name: "정산", variants: [v("방문 뒤 금액 확인", buildSettleMsg(FAKE, { token: "<열쇠>", expected: 1000000, expected_src: "menu" }),
      "[Uncle Day] 💰 금액 확인 · UD-0000\n📅 28/12/2026 · 14:00\n💆 예시 마사지 (90분)\n👤 손님: 예시 손님\n👥 인원: 2명\n💵 가격표 기준: 1,000,000 ₫ (메뉴 가격표가 있을 때만)\n👉 링크를 눌러 손님이 낸 금액을 확인해 주세요 (손님이 안 왔으면 그렇게 알려 주세요):\n" + SITE + "/settle.html#<열쇠>"),
      v("금액 다시 확인 요청 (관리자가 [다시 확인 요청]을 누를 때)", buildSettleMsg(FAKE, { token: "<열쇠>", expected: 1000000, expected_src: "menu" }, true),
      "[Uncle Day] 🔁 금액을 다시 확인해 주세요 (먼저 입력하신 금액이 잘못됐을 수 있어요) · UD-0000\n📅 28/12/2026 · 14:00\n💆 예시 마사지 (90분)\n👤 손님: 예시 손님\n👥 인원: 2명\n💵 가격표 기준: 1,000,000 ₫ (메뉴 가격표가 있을 때만)\n👉 아래 새 링크에서 손님이 낸 금액을 다시 입력해 주세요 (손님이 안 왔으면 그렇게 알려 주세요). 예전 링크는 더 이상 쓸 수 없어요:\n" + SITE + "/settle.html#<열쇠>")] },
    { kind: "settle_remind", name: "금액 재알림", variants: [
      v("금액 입력 재알림 · 1단계 (첫 알림 1일 뒤)", buildSettleRemindMsg(FAKE, { token: "<열쇠>", expected: 1000000, expected_src: "menu" }, 1),
      "[Uncle Day] 🔔 부드러운 알림: 손님이 낸 금액 확인 · UD-0000\n📅 28/12/2026 · 14:00\n💆 예시 마사지 (90분)\n👤 손님: 예시 손님\n👥 인원: 2명\n💵 가격표 기준: 1,000,000 ₫ (메뉴 가격표가 있을 때만)\n👉 편하실 때 링크를 눌러 손님이 낸 금액을 입력해 주세요 (손님이 안 왔으면 그렇게 알려 주세요). 이 링크가 앞의 링크를 대신해요:\n" + SITE + "/settle.html#<열쇠>"),
      v("금액 입력 재알림 · 2단계 (3일 뒤 · 마지막)", buildSettleRemindMsg(FAKE, { token: "<열쇠>", expected: 1000000, expected_src: "menu" }, 2),
      "[Uncle Day] 🔔 다시 알림: 손님이 낸 금액이 아직 입력되지 않았어요 · UD-0000\n📅 28/12/2026 · 14:00\n💆 예시 마사지 (90분)\n👤 손님: 예시 손님\n👥 인원: 2명\n💵 가격표 기준: 1,000,000 ₫ (메뉴 가격표가 있을 때만)\n👉 편하실 때 링크를 눌러 손님이 낸 금액을 입력해 주세요 (손님이 안 왔으면 그렇게 알려 주세요). 이 링크가 앞의 링크를 대신해요:\n" + SITE + "/settle.html#<열쇠>")] },
    { kind: "settle_pay", name: "수수료", variants: [
      v("수수료 입금 안내", pay(false), "[Uncle Day] 💳 수수료 입금이 필요해요 · UD-0000\n📅 28/12/2026\n💵 손님이 낸 금액: 1,000,000 ₫\n🧾 수수료: 150,000 ₫\n👉 링크를 눌러 입금 정보를 보고, 입금한 뒤 \"입금했어요\"를 눌러 주세요:\n" + SITE + "/settle.html#<열쇠>"),
      v("수수료 재알림", pay(true), "[Uncle Day] ⏰ 수수료 확인이 아직이에요 · UD-0000\n📅 28/12/2026\n💵 손님이 낸 금액: 1,000,000 ₫\n🧾 수수료: 150,000 ₫\n👉 링크를 눌러 입금 정보를 보고, 입금한 뒤 \"입금했어요\"를 눌러 주세요:\n" + SITE + "/settle.html#<열쇠>"),
    ] },
  ];
}

async function sendMessage(token: string, chatId: string, text: string): Promise<{ ok: boolean; err?: string }> {
  try {
    const r = await fetch(`${BOT_API}/bot${clean(token)}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 2000) }),
    });
    const j: any = await r.json().catch(() => ({}));
    if (j && j.ok) return { ok: true };
    return { ok: false, err: `http ${r.status} code ${j?.error_code ?? "?"}` };   // 글 · 토큰은 오류에 넣지 않아요
  } catch { return { ok: false, err: "network" }; }
}

export async function handle(req: Request, deps: {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>;
  send: (slot: number, chatId: string, text: string) => Promise<{ ok: boolean; err?: string }>;
  secret: string;
}): Promise<Response> {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const got = clean(req.headers.get("x-zalo-notify-secret"));
  const want = clean(deps.secret);
  if (!want || !safeEq(got, want)) return json({ error: "unauthorized" }, 401);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const type = String(body.event_type || "");
  if (!["new", "time", "confirmed", "cancelled", "remind15", "settle", "settle_remind", "settle_pay", "test", "preview"].includes(type)) return json({ skip: "type" });
  if (type === "preview") return json({ preview: buildPreview() });   // 읽기 전용 · 아무에게도 안 보내요 · DB 도 안 읽어요
  const claim = await deps.rpc("zalo_claim_send", {
    p_type: type, p_booking: body.booking_id ?? null, p_event: body.event_id ?? null, p_shop: body.shop_id ?? null,
  });
  if (claim.error) return json({ error: "claim" }, 500);
  const c = claim.data || {};
  if (c.skip) return json({ skip: c.skip });
  let text: string;
  if (type === "test") text = TEST_MSG;
  else if (type === "settle") {
    // 열쇠 원문은 이 순간 한 번만 만들어져요 (DB 에는 해시만 남아요 · 로그에도 안 남겨요)
    const mint = await deps.rpc("settle_mint_token", { p_booking: body.booking_id ?? null });
    if (mint.error) return json({ error: "mint" }, 500);
    if (!mint.data || mint.data.skip || !mint.data.token) return json({ skip: "closed" });
    text = buildSettleMsg(c.booking as B, mint.data, body.again === true);
  } else if (type === "settle_remind") {
    const mint = await deps.rpc("settle_mint_token", { p_booking: body.booking_id ?? null });
    if (mint.error) return json({ error: "mint" }, 500);
    if (!mint.data || mint.data.skip || !mint.data.token) return json({ skip: "closed" });
    text = buildSettleRemindMsg(c.booking as B, mint.data, Number(body.stage) === 2 ? 2 : 1);
  } else if (type === "settle_pay") {
    const mint = await deps.rpc("settle_mint_token", { p_booking: body.booking_id ?? null, p_pay: true });
    if (mint.error) return json({ error: "mint" }, 500);
    if (!mint.data || mint.data.skip || !mint.data.token) return json({ skip: "closed" });
    text = buildPayMsg(c.booking as B, mint.data, Number(body.event_id) === 2);
  } else text = buildMsg(type, c.booking as B);
  let sent = 0, failed = 0;
  for (const r of c.recipients || []) {
    const res = await deps.send(Number(r.slot), String(r.chat_id), text);
    await deps.rpc("zalo_finish_send", { p_log: r.log_id, p_ok: res.ok, p_err: res.err ?? null });
    if (res.ok) sent++; else failed++;
  }
  if (type === "settle") await deps.rpc("settle_notify_done", { p_booking: body.booking_id ?? null, p_ok: sent > 0 });
  if (type === "settle_remind") await deps.rpc("settle_remind_done", { p_booking: body.booking_id ?? null, p_ok: sent > 0, p_stage: Number(body.stage) === 2 ? 2 : 1 });
  if (type === "settle_pay") await deps.rpc("settle_pay_notify_done", { p_booking: body.booking_id ?? null, p_ok: sent > 0 });
  return json({ sent, failed });
}

if (import.meta.main) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  Deno.serve((req) => handle(req, {
    rpc: (fn, args) => sb.rpc(fn, args) as unknown as Promise<{ data: any; error: any }>,
    send: (slot, chatId, text) => sendMessage(Deno.env.get(`ZALO_BOT_TOKEN_${slot}`) || "", chatId, text),
    secret: Deno.env.get("ZALO_NOTIFY_SECRET") || "",
  }));
}

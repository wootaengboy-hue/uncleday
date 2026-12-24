// 📲 push-notify: 입점 업체 사장님 휴대폰(Web Push)으로 예약 알림(새 예약 · 시간 변경 · 확정 · 취소 · 답 없을 때 다시 알림 · 시험)을 보내요
//  · 부르는 곳: DB 트리거 push_booking_ev (booking_events 에 새 줄) · 5분 점검 push_unanswered_tick · 사장님/관리자 [테스트 알림]
//    모두 DB 의 net.http_post 로 부르고, 공유 비밀값 헤더 x-push-notify-secret 을 확인해요 (손님 · 브라우저에서는 못 불러요)
//  · 이 함수 설정: Verify JWT 끄기 (DB 가 로그인 표 없이 부르기 때문)
//  · 비밀값(Supabase → Edge Functions → Secrets): PUSH_NOTIFY_SECRET (직접 정한 긴 글자 · DB settings.push_fn.secret 과 같은 값)
//      VAPID_PUBLIC_KEY · VAPID_PRIVATE_KEY · VAPID_SUBJECT (mailto:… 또는 https://…) — 키는 대표님이 만든 것, 코드 · 저장소에는 없어요
//  · 보낼지 말지(꺼짐 · 테스트 예약 · 업체 스위치 · 중복)는 전부 DB 함수 push_claim_send 가 정해요. 이 함수는 글을 만들어 보내고 결과만 알려요.
//  · 알림 글에는 업체 이름 · 예약 종류 · 날짜 · 시간 · 인원 · 메뉴만 있어요. 손님 이름 · 연락처 · 요청사항은 DB 가 아예 안 줘요.
//  · 로그(DB · 함수)에는 글 · 구독 주소 · 키를 남기지 않아요 (업체 · 성공/실패 · 상태 번호만).
//  ⚠ 아래 글은 사장님 화면 언어(vi · ko · en)별로 만들어요. zalo-notify 의 베트남어 글과 같은 뜻으로 맞춰 두었어요.
import { createClient } from "jsr:@supabase/supabase-js@2";
import webpush from "npm:web-push@3.6.7";

const SITE = "https://www.uncleday.com";

function clean(v: string | undefined | null): string { return (v || "").replace(/[\s\u200b\ufeff]+/g, ""); }

export function safeEq(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

function findName(menu: unknown, ko: string, lang: string): string {
  let hit = "";
  const walk = (v: any) => {
    if (hit || !v || typeof v !== "object") return;
    if (Array.isArray(v)) { v.forEach(walk); return; }
    if (v.name && typeof v.name === "object" && v.name.ko === ko) { hit = v.name[lang] || v.name.vi || v.name.en || ""; return; }
    Object.values(v).forEach(walk);
  };
  walk(menu);
  return hit;
}

type B = {
  code: string; status: string; shop_name: string; shop_token: string; visit_date: string | null; visit_time: string | null; people: number;
  menu_name: string | null; menu_min: number | null; items: any[] | null; shop_menu?: unknown;
};
type Lang = "vi" | "ko" | "en";
const L = (l: string): Lang => (l === "ko" || l === "en" ? l : "vi");

const T: Record<Lang, any> = {
  vi: {
    new: "Đặt lịch mới", time: "Lịch đã thay đổi", timeAsk: "Đổi giờ – vui lòng xác nhận", confirmed: "Lịch đã xác nhận", cancelled: "Lịch đã hủy",
    remind15: "Nhắc: lịch chưa được trả lời", at: "lúc", ppl: "người", min: "phút", ask: "Bấm để nhận hoặc từ chối", test: "Thông báo thử nghiệm",
    testBody: "Nếu bạn thấy thông báo này, thông báo đặt lịch trên điện thoại đã hoạt động.",
  },
  ko: {
    new: "새 예약", time: "예약 변경", timeAsk: "시간 변경 – 확인해 주세요", confirmed: "예약 확정", cancelled: "예약 취소",
    remind15: "다시 알림: 아직 답하지 않은 예약", at: "", ppl: "명", min: "분", ask: "눌러서 수락 또는 거절", test: "테스트 알림",
    testBody: "이 알림이 보이면 휴대폰 예약 알림이 켜진 거예요.",
  },
  en: {
    new: "New booking", time: "Booking changed", timeAsk: "Time changed – please confirm", confirmed: "Booking confirmed", cancelled: "Booking cancelled",
    remind15: "Reminder: booking not answered yet", at: "at", ppl: "guests", min: "min", ask: "Tap to accept or decline", test: "Test notification",
    testBody: "If you see this, phone booking alerts are working.",
  },
};

function menuText(b: B, lang: Lang): string {
  const t = T[lang];
  if (Array.isArray(b.items) && b.items.length > 1) {
    return b.items.map((x: any) => `${(x.nm && (x.nm[lang] || x.nm.vi || x.nm.en)) || findName(b.shop_menu, x.menu, lang) || x.menu || "-"} × ${x.qty}`).join(", ");
  }
  const ko = b.menu_name || "";
  const nm = (ko && findName(b.shop_menu, ko, lang)) || ko || "-";
  return `${nm}${b.menu_min ? ` (${b.menu_min} ${t.min})` : ""}`;
}

export type Payload = { title: string; body: string; tag: string; url: string };

export function buildPayload(type: string, b: B | null, lang: string, shopName = ""): Payload {
  const l = L(lang), t = T[l];
  if (type === "test") return { title: `Uncle Day · ${t.test}`, body: t.testBody, tag: "ud-test", url: `${SITE}/owner.html?app=1` };
  const bk = b as B;
  const kind = type === "time" ? (bk.status === "confirmed" ? t.time : t.timeAsk) : (t as any)[type] || t.new;
  const d = bk.visit_date ? bk.visit_date.split("-").reverse().join("/") : "-", tm = bk.visit_time || "-";
  const when = l === "ko" ? `${d} ${tm}` : `${d} ${t.at} ${tm}`;
  const askReply = type === "new" || type === "remind15" || (type === "time" && bk.status !== "confirmed");
  const lines = [`${bk.shop_name} · ${when} · ${bk.people} ${t.ppl}`];
  if (type !== "cancelled") lines.push(menuText(bk, l));
  if (askReply) lines.push(t.ask);
  return {
    title: `${kind} · ${bk.code}`, body: lines.join("\n").slice(0, 300), tag: `${bk.code}:${type}`,
    url: `${SITE}/partner.html?v=2#${bk.shop_token}`,
  };
}

type Sub = { log_id: number; sub_id: number; endpoint: string; p256dh: string; auth: string; lang: string };
export type SendResult = { ok: boolean; status?: number; err?: string };

async function realSend(sub: Sub, p: Payload): Promise<SendResult> {
  try {
    const pub = clean(Deno.env.get("VAPID_PUBLIC_KEY")), priv = clean(Deno.env.get("VAPID_PRIVATE_KEY")), subj = (Deno.env.get("VAPID_SUBJECT") || "").trim();
    if (!pub || !priv || !subj) return { ok: false, err: "no_vapid" };
    webpush.setVapidDetails(subj, pub, priv);
    const r = await webpush.sendNotification({ endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } }, JSON.stringify(p), { TTL: 3600, urgency: "high" });
    return { ok: true, status: r.statusCode };
  } catch (e: any) {
    return { ok: false, status: typeof e?.statusCode === "number" ? e.statusCode : undefined, err: `http ${e?.statusCode ?? "?"}` };   // 글 · 구독 주소 · 키는 오류에 넣지 않아요
  }
}

export async function handle(req: Request, deps: {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: any; error: any }>;
  send: (sub: Sub, p: Payload) => Promise<SendResult>;
  secret: string;
}): Promise<Response> {
  const json = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method" }, 405);
  const got = clean(req.headers.get("x-push-notify-secret"));
  const want = clean(deps.secret);
  if (!want || !safeEq(got, want)) return json({ error: "unauthorized" }, 401);
  let body: any = {};
  try { body = await req.json(); } catch { return json({ error: "bad json" }, 400); }
  const type = String(body.event_type || "");
  if (!["new", "time", "confirmed", "cancelled", "remind15", "test"].includes(type)) return json({ skip: "type" });
  const claim = await deps.rpc("push_claim_send", {
    p_type: type, p_booking: body.booking_id ?? null, p_event: body.event_id ?? null, p_shop: body.shop_id ?? null,
  });
  if (claim.error) return json({ error: "claim" }, 500);
  const c = claim.data || {};
  if (c.skip) return json({ skip: c.skip });
  let sent = 0, failed = 0;
  for (const r of (c.recipients || []) as Sub[]) {
    const payload = buildPayload(type, (c.booking || null) as B | null, r.lang, c.shop_name || "");
    const res = await deps.send(r, payload);
    await deps.rpc("push_finish_send", { p_log: r.log_id, p_ok: res.ok, p_status: res.status ?? null, p_err: res.err ?? null });
    if (res.ok) sent++; else failed++;
  }
  return json({ sent, failed });
}

if (import.meta.main) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  Deno.serve((req) => handle(req, {
    rpc: (fn, args) => sb.rpc(fn, args) as unknown as Promise<{ data: any; error: any }>,
    send: realSend,
    secret: Deno.env.get("PUSH_NOTIFY_SECRET") || "",
  }));
}

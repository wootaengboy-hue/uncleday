// 🔗 zalo-webhook: 업체가 Zalo 봇에게 보낸 글을 받아 '연결 코드'로 업체를 연결해요
//  · 봇마다 웹훅 주소 끝에 ?slot=1 · 2 · 3 을 붙여 Zalo 에 등록해요 (setWebhook · README 참고)
//  · 이 함수 설정: Verify JWT 끄기 (Zalo 가 로그인 표 없이 부르기 때문 · 대신 X-Bot-Api-Secret-Token 헤더를 확인해요)
//  · 비밀값(Supabase → Edge Functions → Secrets): ZALO_BOT_TOKEN_1~3 · ZALO_WEBHOOK_SECRET_1~3 (setWebhook 의 secret_token 과 같은 글자)
//  · SUPABASE_URL · SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 자동으로 넣어 줘요
//  · 코드 · 토큰 · chat_id · 업체 연락처는 이 파일에 없고, 로그에도 남기지 않아요
import { createClient } from "jsr:@supabase/supabase-js@2";

const BOT_API = "https://bot-api.zaloplatforms.com";

function clean(v: string | undefined | null): string { return (v || "").replace(/[\s\u200b\ufeff]+/g, ""); }

// 같은 길이로 맞춰 끝까지 비교해요 (글자가 어디서 달라지는지 시간으로 알 수 없게)
export function safeEq(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a), y = new TextEncoder().encode(b);
  let d = x.length ^ y.length;
  const n = Math.max(x.length, y.length);
  for (let i = 0; i < n; i++) d |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return d === 0;
}

export const MSG = {
  linked: (shop: string) => `✅ Đã kết nối thông báo đặt lịch Uncle Day thành công! (${shop})`,
  bad: "Mã kết nối không đúng hoặc đã hết hạn. Vui lòng kiểm tra lại mã (ví dụ: UD-XXXXXXXX) hoặc liên hệ Uncle Day.",
  unlinked: "Đã ngừng nhận thông báo đặt lịch từ Uncle Day. Cảm ơn bạn!",
};

async function sendMessage(token: string, chatId: string, text: string): Promise<boolean> {
  try {
    const r = await fetch(`${BOT_API}/bot${clean(token)}/sendMessage`, {
      method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ chat_id: chatId, text: text.slice(0, 2000) }),
    });
    const j = await r.json().catch(() => ({}));
    return !!(j && (j as { ok?: boolean }).ok);
  } catch { return false; }
}

export async function handle(req: Request, deps: {
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: unknown }>;
  send: (slot: number, chatId: string, text: string) => Promise<boolean>;
  secretFor: (slot: number) => string;
}): Promise<Response> {
  const ok = () => new Response("ok", { status: 200 });
  const slot = parseInt(new URL(req.url).searchParams.get("slot") || "", 10);
  if (!(slot >= 1 && slot <= 3)) return new Response("bad request", { status: 400 });
  const want = clean(deps.secretFor(slot));
  const got = clean(req.headers.get("x-bot-api-secret-token"));
  if (!want || !safeEq(got, want)) return new Response("unauthorized", { status: 401 });
  let body: any = null;
  try { body = await req.json(); } catch { return ok(); }
  const ev = String(body?.event_name || "");
  const m = body?.message;
  const chatId = String(m?.chat?.id ?? "");
  if (!chatId || m?.from?.is_bot) return ok();
  if (ev !== "message.text.received") return ok();   // 글자 메시지만 처리 (그림 · 스티커 · 파일에는 답하지 않아요)
  const text = String(m?.text ?? "");
  const mid = String(m?.message_id ?? "");
  // HUY / STOP: 연결 해제 (글 전체가 이 낱말일 때만)
  if (/^\s*(huy|stop)\s*[.!]?\s*$/i.test(text)) {
    const seen = await deps.rpc("zalo_link_by_code", { p_slot: slot, p_chat: chatId, p_text: "", p_msg: mid });
    if ((seen.data as any)?.r === "dup") return ok();
    const n = await deps.rpc("zalo_unlink_chat", { p_slot: slot, p_chat: chatId });
    if (Number(n.data) > 0) {
      const sent = await deps.send(slot, chatId, MSG.unlinked);
      await deps.rpc("zalo_log_reply", { p_slot: slot, p_ok: sent });
    }
    return ok();
  }
  const res = await deps.rpc("zalo_link_by_code", { p_slot: slot, p_chat: chatId, p_text: text, p_msg: mid });
  const r = (res.data as any)?.r;
  if (r === "linked") {
    const sent = await deps.send(slot, chatId, MSG.linked(String((res.data as any).shop || "")));
    await deps.rpc("zalo_log_reply", { p_slot: slot, p_ok: sent });
  } else if (r === "bad") {
    const sent = await deps.send(slot, chatId, MSG.bad);   // 어떤 코드가 왜 틀렸는지는 알려 주지 않아요
    await deps.rpc("zalo_log_reply", { p_slot: slot, p_ok: sent });
  }
  // dup · blocked(틀린 시도가 많음) · none(코드 모양이 아님) → 답하지 않아요
  return ok();
}

if (import.meta.main) {
  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
  Deno.serve((req) => handle(req, {
    rpc: (fn, args) => sb.rpc(fn, args) as unknown as Promise<{ data: unknown; error: unknown }>,
    send: (slot, chatId, text) => sendMessage(Deno.env.get(`ZALO_BOT_TOKEN_${slot}`) || "", chatId, text),
    secretFor: (slot) => Deno.env.get(`ZALO_WEBHOOK_SECRET_${slot}`) || "",
  }));
}

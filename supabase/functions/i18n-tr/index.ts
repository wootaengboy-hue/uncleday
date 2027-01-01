// 🌐 손님 사이트 다국어 번역 (Claude) — 관리자만
//  관리자 → 포털 → 🌐 다국어 번역이 '번역할 글 묶음'을 보내면, 한 언어로 번역해서 돌려줘요. (저장은 관리자 화면이 i18n_tr 표에 해요)
//  요청: { lang: "ja", kind: "ui" | "site" | "shop", items: { "경로": { "en": "...", "ko": "..." } } }   (한 번에 120개까지)
//  답:   { items: { "경로": "번역" }, model }
//  필요한 비밀값: ANTHROPIC_API_KEY (blog-ai · chat-tr 와 같은 키). 키는 채팅 · 코드에 적지 않아요.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL_UI = Deno.env.get("I18N_MODEL_UI") || "claude-sonnet-5-5";     // 화면 문구 · 사이트 글: 품질 우선
const MODEL_SHOP = Deno.env.get("I18N_MODEL_SHOP") || "claude-haiku-5-5";  // 업체 내용: 양이 많아서 빠르고 저렴하게
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});
const LANGS: Record<string, string> = { ja: "Japanese", zh: "Simplified Chinese (Mainland China)", "zh-TW": "Traditional Chinese (Taiwan)", ru: "Russian", fr: "French",
  de: "German", es: "Spanish", hi: "Hindi", th: "Thai", id: "Indonesian", ko: "Korean", en: "English", vi: "Vietnamese" };

const system = (lang: string, kind: string) => `You are the localization editor of "Uncle Day" (엉클데이), a website where international travelers book massages, spas, skincare, nails and other beauty services in Vietnam (Da Nang, Nha Trang, Ho Chi Minh City, Hanoi).
Translate each item into ${LANGS[lang]}. Each item gives the English text ("en") and the original Korean ("ko") for context; translate the meaning naturally for travelers from that country.
Rules:
- ${kind === "ui" ? "These are website UI strings (buttons, labels, short notices). Keep them short and natural like a modern booking app. Use the polite/standard register." : kind === "shop" ? "These are a shop's name, description, menu items and notes. Keep proper names of shops, brands, streets and districts in their original Latin form (you may add a common local transliteration in parentheses only for Japanese/Chinese/Thai/Hindi shop names if natural, otherwise keep as is). Translate service names (e.g. 'Full-body oil massage 90 min')." : "These are site texts: city names, service categories, banners, how-it-works steps and FAQ. Use the commonly used local names for Vietnamese cities."}
- Keep placeholders exactly as they are: {n}, {p}, {c}, {shop}, {city}, {cat} and any HTML tags like <b>…</b>. Keep line breaks (\\n).
- Keep emojis, numbers, prices (₫, VND), times, booking codes (UD-1106-1234), URLs and the brand name "Uncle Day" unchanged.
- KakaoTalk, Zalo, WhatsApp, Grab, Google Maps stay as brand names.
- Do not add explanations. Do not skip any item.
Input format: each item starts with a line "@@<number>", then "EN: …" and "KO: …" (either may be empty).
Output format (plain text, no JSON, no code block): for EVERY item write a line "@@<same number>" and on the following line(s) only the ${LANGS[lang]} translation. Nothing else before, between or after.`;

// 💳 AI 사용량 기록 (universe52 ai_usage · 포털 '💳 AI 사용량'에서 대략 잔액 계산) — 실패해도 본 기능엔 영향 없어요
//  SUPABASE_SERVICE_ROLE_KEY 는 Supabase 가 자동으로 넣어 줘요 (따로 만들거나 채팅에 적지 않아요)
async function logUse(fn: string, model: string, u: any, ref = "") {
  try {
    const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", base = Deno.env.get("SUPABASE_URL") || "";
    if (!k || !base || !u) return;
    const h: Record<string, string> = { apikey: k, "Content-Type": "application/json", Prefer: "return=minimal" };
    if (k.startsWith("eyJ")) h.Authorization = "Bearer " + k;
    await fetch(base + "/rest/v1/ai_usage", { method: "POST", headers: h, body: JSON.stringify({ fn, model: String(model || ""),
      input_tokens: +u.input_tokens || 0, output_tokens: +u.output_tokens || 0, cache_read: +u.cache_read_input_tokens || 0, cache_write: +u.cache_creation_input_tokens || 0, ref: String(ref || "").slice(0, 80) }) });
  } catch (_) { /* 기록 실패는 무시 */ }
}

// ═══ AI 오류 분류 · 기록 — chat-tr · i18n-tr · blog-ai · shop-extract 네 파일이 같은 블록이에요 (고치면 네 곳 모두) ═══
//  Anthropic 원문 메시지는 화면으로 보내지 않고 서버 로그(console.error)에만 남겨요 · 화면에는 code + 쉬운 한국어 한 줄만
type AiCode = "api_limit" | "api_key" | "rate" | "busy" | "other";
const AI_MSG: Record<AiCode, string> = {
  api_limit: "AI 사용 한도에 도달해서 멈춰 있어요. 한도나 잔액을 확인해 주세요",
  api_key: "AI 연결 키에 문제가 있어요. 키 설정을 확인해 주세요",
  rate: "AI 요청이 한꺼번에 몰려 잠시 막혔어요. 잠시 뒤 다시 눌러 주세요",
  busy: "AI 서버가 붐벼서 답을 받지 못했어요. 잠시 뒤 다시 눌러 주세요",
  other: "AI 호출이 잘 안 됐어요. 다시 눌러 주세요",
};
// 한도 · 잔액 부족은 400 · 402 · 429 로 올 수 있어서 상태 번호만 보지 않고 종류 · 세부 코드 · 메시지를 먼저 봐요 (docs: errors · rate-limits)
function aiClassify(status: number, j: any): AiCode {
  const e = (j && j.error) || {}, type = String(e.type || ""), msg = String(e.message || ""), det = JSON.stringify((j && j.details) || e.details || "");
  if (status === 402 || type === "billing_error" || /spend_limit|usage_limit/i.test(det) ||
      /credit balance|usage limits?|spend(ing)? limit|billing|insufficient|out of credits|quota/i.test(msg)) return "api_limit";
  if (status === 401 || status === 403 || type === "authentication_error" || type === "permission_error") return "api_key";
  if (status === 429 || type === "rate_limit_error") return "rate";
  if (status === 0 || status === 529 || status === 500 || status === 502 || status === 503 || status === 504 || type === "overloaded_error" || type === "api_error" || type === "timeout_error") return "busy";
  return "other";
}
// 실패 한 줄 기록 (ai_fail · universe203) + 한도 · 키 문제는 DB 가 6시간에 한 번 슬랙으로 알려요 — 기록이 안 돼도 본 기능엔 영향 없어요
async function aiFailLog(fn: string, code: AiCode, calls = 1) {
  try {
    const k = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "", base = Deno.env.get("SUPABASE_URL") || "";
    if (!k || !base) return;
    const h: Record<string, string> = { apikey: k, "Content-Type": "application/json" };
    if (k.startsWith("eyJ")) h.Authorization = "Bearer " + k;
    await fetch(base + "/rest/v1/rpc/ai_fail_log", { method: "POST", headers: h, body: JSON.stringify({ p_fn: fn, p_code: code, p_msg: AI_MSG[code], p_calls: calls }) });
  } catch (_) { /* 무시 */ }
}
// Anthropic 호출 (네트워크 오류도 status 0 으로 돌려줘요)
async function aiCall(body: unknown): Promise<{ r: { ok: boolean; status: number }; j: any }> {
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST", headers: { "x-api-key": KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" }, body: JSON.stringify(body) });
    return { r: { ok: r.ok, status: r.status }, j: await r.json().catch(() => ({})) };
  } catch (_) { return { r: { ok: false, status: 0 }, j: {} }; }
}
// 실패 응답: { ok:false, code, message_ko } (+ 예전 화면을 위해 error 에도 같은 한국어) · 원문은 로그에만
async function aiFailRes(fn: string, status: number, j: any, out: (b: unknown, s?: number) => Response, calls = 1) {
  const code = aiClassify(status, j);
  console.error(`[ai-fail] ${fn} status=${status} type=${String(j?.error?.type || "")} msg=${String(j?.error?.message || "").slice(0, 300)}`);
  await aiFailLog(fn, code, calls);
  return out({ ok: false, code, message_ko: AI_MSG[code], error: AI_MSG[code] }, 502);
}
// ═══ /AI 오류 분류 · 기록 ═══

Deno.serve(async (req) => {
  const h = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out({ error: "POST only" }, 405);
  const caller = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: isAdmin, error: e1 } = await caller.rpc("is_admin");
  if (e1 || isAdmin !== true) return out({ error: "Admins only" }, 403);
  if (!KEY) return out({ error: "ANTHROPIC_API_KEY 비밀값이 아직 없어요 (Supabase → Edge Functions → Secrets)" }, 400);

  const b = await req.json().catch(() => ({}));
  const lang = String(b.lang || ""), kind = ["ui", "site", "shop"].includes(b.kind) ? b.kind : "ui";
  if (!LANGS[lang] || ["ko", "en", "vi"].includes(lang)) return out({ error: "언어 코드가 이상해요" }, 400);
  const src: Record<string, { en?: string; ko?: string }> = {};
  for (const [k, v] of Object.entries(b.items || {}).slice(0, 120)) {
    const x = v as any; const en = String(x?.en || "").slice(0, 1500), ko = String(x?.ko || "").slice(0, 1500);
    if (en || ko) src[String(k).slice(0, 120)] = { en, ko };
  }
  if (!Object.keys(src).length) return out({ items: {} });
  const model = kind === "shop" ? MODEL_SHOP : MODEL_UI;

  // 번호(@@1, @@2 …)로 주고받아요 — JSON 은 따옴표 · 줄바꿈 때문에 깨지기 쉬워서요
  const keys = Object.keys(src);
  const user = keys.map((k, i) => `@@${i + 1}\nEN: ${src[k].en || ""}\nKO: ${src[k].ko || ""}`).join("\n\n");
  const { r, j } = await aiCall({ model, max_tokens: 16000, system: system(lang, kind), messages: [{ role: "user", content: user }] });
  if (r.ok) await logUse("i18n-tr", model, j.usage, `${lang} · ${kind} · ${keys.length}개`);   // 읽기에 실패한 답도 토큰은 여기 이미 기록돼요
  if (!r.ok) return await aiFailRes("i18n-tr", r.status, j, out);
  const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").replace(/```[a-z]*\n?/gi, "").trim();
  const items: Record<string, string> = {};
  const parts = text.split(/^\s*@@\s*(\d+)\s*[:.)]?[ \t]*/m);   // ["앞", "1", "번역…", "2", "번역…"]
  for (let i = 1; i < parts.length; i += 2) {
    const k = keys[+parts[i] - 1], v = (parts[i + 1] || "").replace(/^\s*(?:[A-Z]{2}(?:-[A-Z]{2})?|JA|ZH|RU)\s*:\s*/, "").trim();
    if (k && v) items[k] = v.slice(0, 3000);
  }
  const missing = keys.filter(k => !items[k]).length;
  if (!Object.keys(items).length) {   // 답은 왔는데 읽지 못함 (토큰은 위에서 기록됨) — 원문은 서버 로그에만
    console.error(`[ai-fail] i18n-tr unreadable stop=${j.stop_reason || ""} head=${text.slice(0, 160).replace(/\s+/g, " ")}`);
    await aiFailLog("i18n-tr", "other", 1);
    return out({ ok: false, code: "other", message_ko: "번역 결과를 읽지 못했어요. 다시 눌러 주세요", error: "번역 결과를 읽지 못했어요. 다시 눌러 주세요" }, 502);
  }
  return out({ ok: true, items, model, missing });
});

// 🌐 채팅 자동 번역 (Claude) — 엉클데이 직원만 (관리자 + 현장 영업)
//  손님이 어떤 나라 말로 써도 담당자가 고른 말(한국어 · 베트남어 · 영어)로 보여 주고,
//  담당자가 쓴 답장은 손님 말로 바꿔서 보내요 (채널톡처럼).
//  요청: { items: [{ id?: any, text: string, to: "ko" | "vi" | "ru" | ... }] }  (한 번에 20개까지)
//  📒 { visit: "예약확인증 열쇠", to: "ko" } — 가게가 쓴 시술 기록(손님용 메모)을 손님 말로 번역해 저장 (universe42)
//  📋 { survey: "예약확인증 열쇠" } — 방문 전 질문에 손님이 쓴 글을 베트남어 · 한국어로 번역해 저장 (로그인 필요 없음 · DB 에 있는 글만)
//  답:   { items: [{ id, src: "ru", text: "번역" }] }  — src 가 to 와 같으면 text 는 원문 그대로
//  필요한 비밀값: ANTHROPIC_API_KEY (blog-ai 와 같은 키 · Supabase → Edge Functions → Secrets). 키는 채팅 · 코드에 적지 않아요.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL = Deno.env.get("CHAT_TR_MODEL") || "claude-haiku-5-5";
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});
const LANGS: Record<string, string> = { ko: "Korean", vi: "Vietnamese", en: "English", ja: "Japanese", zh: "Simplified Chinese", "zh-TW": "Traditional Chinese",
  ru: "Russian", fr: "French", de: "German", es: "Spanish", hi: "Hindi", th: "Thai", id: "Indonesian" };

const SYSTEM = `You translate chat messages between a customer and the support staff of "Uncle Day", a booking site for spas, massages and beauty shops in Vietnam.
For each item: detect the language of "text" (answer with an ISO code: ko, vi, en, ja, zh, zh-TW, ru, fr, de, es, hi, th, id, or another ISO 639-1 code), then translate it into the target language "to".
Rules:
- Translate faithfully and naturally, in a polite, friendly customer-service tone. Do not add or remove information, do not answer the message.
- Keep emojis, numbers, prices, dates, times, booking codes (like UD-1113-9662), URLs, phone numbers, shop names and people's names exactly as they are.
- If the text is already in the target language, return it unchanged.
- Korean output: polite 해요체. Vietnamese output: polite (anh/chị/bạn as natural).
Input format: each item starts with a line "@@<number> -> <target code>", followed by the text.
Output format (plain text, no JSON, no code block): for EVERY item write a line "@@<same number> <detected source code>" and on the following line(s) only the translation. Nothing else.`;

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
// 로그인 없는 손님 쪽(방문 전 질문 · 시술 기록) — 예전처럼 200 으로 { ok:false } 를 주되 code 를 함께 줘요
async function aiFailGuest(fn: string, status: number, j: any, out: (b: unknown, s?: number) => Response) {
  const code = aiClassify(status, j);
  console.error(`[ai-fail] ${fn} status=${status} type=${String(j?.error?.type || "")} msg=${String(j?.error?.message || "").slice(0, 300)}`);
  await aiFailLog(fn, code, 1);
  return out({ ok: false, code });
}
// ═══ /AI 오류 분류 · 기록 ═══

Deno.serve(async (req) => {
  const h = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out({ error: "POST only" }, 405);
  const b = await req.json().catch(() => ({}));
  // 📋 방문 전 질문: 손님이 쓴 글을 가게(베트남어) · 엉클데이(한국어)가 읽을 수 있게 번역 (universe38)
  //    예약확인증 열쇠로 DB 에 저장된 손님 글만 번역해요 — 아무 글이나 번역해 주지 않아요
  if (typeof b.survey === "string" && b.survey.length >= 16 && b.survey.length <= 64) {
    if (!KEY) return out({ ok: false });
    const anon = createClient(URL, ANON);
    const { data: sv } = await anon.rpc("survey_get", { t: b.survey });
    if (!sv || !sv.answers) return out({ ok: false });
    const src = String(sv.lang || "");
    const want = ["vi", "ko"].filter(l => l !== src);
    const its: { id: string; text: string; to: string }[] = [];
    for (const [id, a] of Object.entries(sv.answers as Record<string, any>).slice(0, 20)) {
      if (!a || a.tr) continue;
      const text = String(a.d || (typeof a.v === "string" && !["y", "n"].includes(a.v) ? a.v : "")).trim().slice(0, 600);
      if (text) want.forEach(to => its.push({ id, text, to }));
    }
    if (!its.length) return out({ ok: true, n: 0 });
    const ub = its.slice(0, 20).map((x, n) => `@@${n + 1} -> ${x.to} (${LANGS[x.to]})\n${x.text}`).join("\n\n");
    const { r: r2, j: j2 } = await aiCall({ model: MODEL, max_tokens: 3000, system: SYSTEM, messages: [{ role: "user", content: ub }] });
    if (r2.ok) await logUse("chat-tr", MODEL, j2.usage, "방문 전 질문");
    if (!r2.ok) return await aiFailGuest("chat-tr", r2.status, j2, out);
    const txt = (j2.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").replace(/```[a-z]*\n?/gi, "").trim();
    const parts = txt.split(/^\s*@@\s*(\d+)[ \t]*([A-Za-z]{2}(?:-[A-Za-z]{2})?)?[^\S\n]*(?:\([^)\n]*\))?[ \t]*$/m);
    const tr: Record<string, Record<string, string>> = {};
    for (let k = 1; k < parts.length; k += 3) { const x = its[+parts[k] - 1], t2 = (parts[k + 2] || "").trim(); if (x && t2) (tr[x.id] = tr[x.id] || {})[x.to] = t2.slice(0, 600); }
    if (Object.keys(tr).length) await anon.rpc("survey_tr_save", { t: b.survey, tr });
    return out({ ok: true, n: Object.keys(tr).length });
  }
  // 📒 시술 기록 (universe42): { visit: 예약확인증 열쇠, to: 손님 말 } — 가게가 쓴 '손님용 메모' 를 손님 말로 번역해 저장 (DB 에 있는 글만)
  if (typeof b.visit === "string" && b.visit.length >= 16 && b.visit.length <= 64 && LANGS[b.to]) {
    if (!KEY) return out({ ok: false });
    const anon = createClient(URL, ANON);
    const { data: src } = await anon.rpc("visit_tr_src", { t: b.visit, lg: b.to });
    const its = (Array.isArray(src) ? src : []).slice(0, 15).map((x: any) => ({ id: x.id, text: String(x.text || "").slice(0, 1000) })).filter((x: any) => x.text);
    if (!its.length) return out({ ok: true, n: 0 });
    const ub = its.map((x: any, n: number) => `@@${n + 1} -> ${b.to} (${LANGS[b.to]})\n${x.text}`).join("\n\n");
    const { r: r3, j: j3 } = await aiCall({ model: MODEL, max_tokens: 3000, system: SYSTEM, messages: [{ role: "user", content: ub }] });
    if (r3.ok) await logUse("chat-tr", MODEL, j3.usage, "시술 기록");
    if (!r3.ok) return await aiFailGuest("chat-tr", r3.status, j3, out);
    const txt = (j3.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").replace(/```[a-z]*\n?/gi, "").trim();
    const parts = txt.split(/^\s*@@\s*(\d+)[ \t]*([A-Za-z]{2}(?:-[A-Za-z]{2})?)?[^\S\n]*(?:\([^)\n]*\))?[ \t]*$/m);
    let n = 0;
    for (let k = 1; k < parts.length; k += 3) { const x = its[+parts[k] - 1], t2 = (parts[k + 2] || "").trim(); if (x && t2) { await anon.rpc("visit_tr_save", { t: b.visit, bid: x.id, lg: b.to, txt: t2.slice(0, 1500) }); n++; } }
    return out({ ok: true, n });
  }
  const caller = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: isStaff, error: e1 } = await caller.rpc("is_staff");
  if (e1 || isStaff !== true) return out({ error: "Staff only" }, 403);
  if (!KEY) return out({ error: "ANTHROPIC_API_KEY 비밀값이 아직 없어요 (Supabase → Edge Functions → Secrets)" }, 400);

  const items = (Array.isArray(b.items) ? b.items : []).slice(0, 20)
    .map((x: any, i: number) => ({ i, id: x.id ?? i, text: String(x.text || "").slice(0, 2000), to: LANGS[x.to] ? x.to : "ko" }))
    .filter((x: any) => x.text.trim());
  if (!items.length) return out({ items: [] });
  // 번호(@@1, @@2 …)로 주고받아요 — JSON 은 따옴표 · 줄바꿈 때문에 깨지기 쉬워서요
  const user = items.map((x: any, n: number) => `@@${n + 1} -> ${x.to} (${LANGS[x.to]})\n${x.text}`).join("\n\n");
  const { r, j } = await aiCall({ model: MODEL, max_tokens: 4000, system: SYSTEM, messages: [{ role: "user", content: user }] });
  if (r.ok) await logUse("chat-tr", MODEL, j.usage, `채팅 ${items.length}개`);
  if (!r.ok) return await aiFailRes("chat-tr", r.status, j, out);
  const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").replace(/```[a-z]*\n?/gi, "").trim();
  const got: Record<number, { src: string | null; text: string }> = {};
  const parts = text.split(/^\s*@@\s*(\d+)[ \t]*([A-Za-z]{2}(?:-[A-Za-z]{2})?)?[^\S\n]*(?:\([^)\n]*\))?[ \t]*$/m);   // ["앞", "1", "ru", "번역…", …]
  for (let k = 1; k < parts.length; k += 3) { const n = +parts[k] - 1, t = (parts[k + 2] || "").trim(); if (t) got[n] = { src: parts[k + 1] ? (/^zh-tw$/i.test(parts[k + 1]) ? "zh-TW" : parts[k + 1].toLowerCase()) : null, text: t }; }
  if (!Object.keys(got).length) {   // 읽지 못함 (토큰은 위에서 기록됨) — 원문은 서버 로그에만
    console.error(`[ai-fail] chat-tr unreadable head=${text.slice(0, 160).replace(/\s+/g, " ")}`);
    await aiFailLog("chat-tr", "other", 1);
    return out({ ok: false, code: "other", message_ko: AI_MSG.other, error: AI_MSG.other }, 502);
  }
  return out({ ok: true, model: MODEL, items: items.map((x: any, n: number) => ({ id: x.id, src: got[n] ? got[n].src : null, to: x.to, text: String(got[n] ? got[n].text : x.text).slice(0, 2000) })) });
});

// ✍️ 블로그 본문 초안 (Claude) — 관리자만
//  포털 📝 블로그에서 [✍️ 본문 초안 만들기]를 누르면, 검색어에 맞는 '정보 본문 · 자주 묻는 질문'을 써서 돌려줘요.
//  저장 · 게시는 사람이 확인한 뒤에 해요 (자동 게시 없음).
//  필요한 비밀값: ANTHROPIC_API_KEY (Supabase → Edge Functions → Secrets). 키는 채팅 · 코드에 적지 않아요.
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL = Deno.env.get("BLOG_AI_MODEL") || "claude-sonnet-5-5";
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

const SYSTEM = `당신은 베트남 여행 중인 한국인을 위한 뷰티 · 마사지 예약 사이트 '엉클데이'의 블로그 에디터예요.
검색어를 받으면, 그 검색어를 찾은 사람이 정말 궁금해하는 '정보'를 담은 본문을 한국어 해요체로 써요.
규칙:
- 업체 홍보 글이 아니에요. 본문의 80% 이상은 검색어 주제 자체에 대한 실용적인 정보예요 (왜 중요한지, 방법, 주의할 점, 여행 중 팁).
- 업체 목록은 사이트가 본문 아래에 따로 붙여요. 본문에 특정 업체 이름 · 가격을 쓰지 마세요. 마지막 문단에서만 "아래에서 ○○ 근처 업체를 비교해 보세요" 정도로 자연스럽게 연결해요.
- 지어낸 통계 · 연구 · 수치 · 인용을 쓰지 마세요. 확실하지 않은 사실은 쓰지 않아요.
- 의학적 진단 · 치료 효과를 약속하지 마세요. 피부 질환 · 통증 · 임신 · 시술 부작용 같은 내용은 "전문의와 상담하세요"로 안내해요.
- 다른 사이트 · 경쟁사 · 특정 제품 브랜드 이름을 쓰지 마세요.
- 짧은 문장, 쉬운 말. 소제목(## ) 3~5개, 필요하면 목록(- ). 본문 1,200~1,800자.
- 자주 묻는 질문 3개 (짧은 답).
반드시 아래 JSON 하나만 출력해요 (설명 · 코드블록 없이):
{"title": "검색어가 들어간 자연스러운 제목 (40자 안)", "intro": "첫 문단 1~2문장", "body": "## 소제목\\n본문…", "faq": [{"q": "질문", "a": "답"}]}`;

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
  const kw = String(b.kw || "").slice(0, 120).trim();
  if (!kw) return out({ error: "검색어가 비어 있어요" }, 400);
  const ctx = [`검색어: ${kw}`, b.city ? `도시: ${String(b.city).slice(0, 30)}` : "", b.place ? `장소: ${String(b.place).slice(0, 40)}` : "", b.what ? `연결할 업종: ${String(b.what).slice(0, 40)}` : ""].filter(Boolean).join("\n");

  const { r, j } = await aiCall({ model: MODEL, max_tokens: 4000, system: SYSTEM, messages: [{ role: "user", content: ctx }] });
  if (r.ok) await logUse("blog-ai", MODEL, j.usage, kw);
  if (!r.ok) return await aiFailRes("blog-ai", r.status, j, out);
  const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
  const m = text.match(/\{[\s\S]*\}/);
  try {
    const d = JSON.parse(m ? m[0] : text);
    const clip = (s: unknown, n: number) => String(s || "").slice(0, n);
    return out({ ok: true, title: clip(d.title, 80), intro: clip(d.intro, 400), body: clip(d.body, 6000),
      faq: (Array.isArray(d.faq) ? d.faq : []).slice(0, 5).map((x: any) => ({ q: clip(x.q, 160), a: clip(x.a, 600) })), model: MODEL });
  } catch (_) {   // 읽지 못함 (토큰은 위에서 기록됨) — 원문은 서버 로그에만
    console.error(`[ai-fail] blog-ai unreadable head=${text.slice(0, 160).replace(/\s+/g, " ")}`);
    await aiFailLog("blog-ai", "other", 1);
    return out({ ok: false, code: "other", message_ko: AI_MSG.other, error: AI_MSG.other }, 502);
  }
});

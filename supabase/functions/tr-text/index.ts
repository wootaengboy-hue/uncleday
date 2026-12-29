// 🌐 관리자 번역기 (구글 번역 Basic v2) — 엉클데이 관리자(full)만
//  관리자 화면 머리글의 번역기 창에서 부르는 번역 전용 함수예요 (채팅 자동 번역 chat-tr 과는 별개 · Claude 를 쓰지 않아요)
//  요청: { text: string(3,000자까지), to: "ko"|"vi"|"en"|"zh-CN"|"ja"…, from?: "ko"|"vi"|… (비우면 자동 감지) }
//  답:   { text: "번역", detected: "ko" | null, usage: { day: 오늘 쓴 글자, month: 이번 달 전체 글자 } }
//  오류: { error: "…", code: "nokey" | "limit" | "upstream" | "bad" } — code 'limit' 이면 화면은 '구글 번역으로 열기' 링크만 보여요
//  필요한 비밀값: GOOGLE_TRANSLATE_KEY (Supabase → Edge Functions → Secrets · 대표님이 직접 넣어요 · 채팅 · 코드에 적지 않아요)
//  Verify JWT 는 켜 둬요 (로그인한 관리자만). 함수 안에서도 is_admin() 으로 한 번 더 확인해요.
//  한도: 한 번에 3,000자 · 관리자 1인 하루 50,000자 · 전체 한 달 400,000자 (universe173 의 tr_quota_use 가 지켜요)
//  ⚠ 번역할 글은 저장하지도 로그에 남기지도 않아요 (글자 수만 tr_usage 에 기록)
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const KEY = Deno.env.get("GOOGLE_TRANSLATE_KEY") || "";
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});
const LANG = /^[a-z]{2,3}(-[A-Za-z]{2,4})?$/;

Deno.serve(async (req) => {
  const h = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out({ error: "POST only", code: "bad" }, 405);
  const b = await req.json().catch(() => ({}));
  const text = typeof b.text === "string" ? b.text : "", to = String(b.to || ""), from = b.from ? String(b.from) : "";
  if (!text.trim() || text.length > 3000 || !LANG.test(to) || (from && !LANG.test(from))) return out({ error: "글자 수(3,000자 이하) · 언어를 확인해 주세요", code: "bad" }, 400);

  const caller = createClient(URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: isAdmin, error: e1 } = await caller.rpc("is_admin");
  if (e1 || isAdmin !== true) return out({ error: "관리자만 쓸 수 있어요", code: "bad" }, 403);
  if (!KEY) return out({ error: "GOOGLE_TRANSLATE_KEY 비밀값이 아직 없어요 (Supabase → Edge Functions → Secrets)", code: "nokey" }, 400);

  // 글자 수 한도 확인 + 기록 (글은 안 보내요 · 숫자만)
  const q = await caller.rpc("tr_quota_use", { p_chars: text.length });
  if (q.error) return out({ error: /does not exist|function/i.test(q.error.message || "") ? "먼저 Supabase 에서 universe173.sql 을 실행해 주세요" : "한도를 확인하지 못했어요", code: "bad" }, 500);
  if (!q.data || q.data.ok !== true) return out({ error: q.data && q.data.reason === "month" ? "이번 달 번역 한도를 다 썼어요" : "오늘 번역 한도를 다 썼어요", code: "limit", usage: q.data || null }, 429);

  const body: Record<string, unknown> = { q: [text], target: to, format: "text" };
  if (from) body.source = from;
  let r: Response;
  try {
    r = await fetch("https://translation.googleapis.com/language/translate/v2", {
      method: "POST", headers: { "X-goog-api-key": KEY, "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
  } catch (_) { return out({ error: "번역 서버에 연결하지 못했어요", code: "upstream" }, 502); }
  const j = await r.json().catch(() => ({}));
  if (!r.ok) return out({ error: "번역 실패 (" + r.status + ")", code: "upstream" }, 502);   // 오류 내용에 글이 섞일 수 있어 상태 번호만 돌려줘요
  const t = j && j.data && j.data.translations && j.data.translations[0];
  if (!t || typeof t.translatedText !== "string") return out({ error: "번역 결과가 비어 있어요", code: "upstream" }, 502);
  // 구글은 HTML 글자(&#39; 등)로 돌려줄 수 있어 풀어 줘요
  const dec = t.translatedText.replace(/&#(\d+);/g, (_: string, n: string) => String.fromCharCode(+n)).replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">");
  return out({ text: dec, detected: t.detectedSourceLanguage || null, usage: { day: q.data.day, month: q.data.month } });
});

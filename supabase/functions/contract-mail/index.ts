// ✉️ contract-mail: 관리자가 만든 전자서명 계약 링크를 업체 이메일로 보내요 (Resend · chat-mail 과 같은 비밀값)
//  · 부르는 곳: 관리자 → 업체 → 📄 계약서 → 링크 만들기 뒤 창의 [✉️ 이메일로 보내기] (관리자 화면에서만)
//  · 부른 사람이 관리자(is_admin)인지 먼저 확인해요 (현장 영업 · 손님 · 로그인 안 한 사람은 403)
//  · 이 함수 설정: Verify JWT 는 꺼도 돼요 (아래에서 로그인 정보로 직접 확인해요 · owner-admin 과 같은 방식)
//  · 비밀값(Supabase → Edge Functions → Secrets): RESEND_API_KEY · CHAT_MAIL_FROM (chat-mail 과 같은 값 · 둘 중 하나라도 없으면 보내지 않고 안내만)
//      선택: CHAT_MAIL_SITE (기본 https://www.uncleday.com) · CONTRACT_MAIL_REPLY_TO (업체가 답장하면 가는 주소)
//  · 링크 열쇠 · 이메일 주소는 저장하지 않아요 · 로그에는 받는 사람 도메인만 남겨요
//  · 보낼 수 있는 링크는 SITE/contract.html#열쇠 모양만 (다른 주소는 거절) · 한 번에 최대 3명
import { createClient } from "jsr:@supabase/supabase-js@2";

const URL_ = Deno.env.get("SUPABASE_URL") || "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
const FROM = Deno.env.get("CHAT_MAIL_FROM") || "";
const REPLY = Deno.env.get("CONTRACT_MAIL_REPLY_TO") || "";
const SITE = (Deno.env.get("CHAT_MAIL_SITE") || "https://www.uncleday.com").replace(/\/$/, "");
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];

const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

// 제목 · 버튼 문구 (시간을 약속하는 말은 없어요)
const T: Record<string, { subj: string; subjRv: string; btn: string; btnRv: string; raw: string }> = {
  ko: { subj: "[엉클데이] {n} 입점 계약서", subjRv: "[엉클데이] {n} 계약서 검토용 초안", btn: "계약서 열고 서명하기", btnRv: "계약서 확인하기", raw: "버튼이 안 열리면 이 주소를 브라우저에 붙여 넣어 주세요" },
  vi: { subj: "[Uncle Day] Hợp đồng hợp tác — {n}", subjRv: "[Uncle Day] Bản nháp hợp đồng — {n}", btn: "Mở hợp đồng và ký", btnRv: "Xem bản nháp hợp đồng", raw: "Nếu nút không mở được, hãy dán địa chỉ này vào trình duyệt" },
  en: { subj: "[Uncle Day] Partnership agreement — {n}", subjRv: "[Uncle Day] Draft agreement — {n}", btn: "Open and sign the agreement", btnRv: "Review the draft", raw: "If the button does not open, paste this address into your browser" },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const EMAIL = /^[^\s@<>",;]{1,64}@[^\s@<>",;]{1,200}\.[A-Za-z]{2,24}$/;

export function build(lang: string, review: boolean, name: string, text: string, link: string) {
  const t = T[lang] || T.en, n = name.replace(/[\r\n]+/g, " ").trim().slice(0, 80) || "Uncle Day";
  const subject = (review ? t.subjRv : t.subj).replace("{n}", n), btn = review ? t.btnRv : t.btn;
  const paras = text.split(/\n{2,}/).map((p) => `<p style="margin:0 0 12px;font-size:16px;line-height:1.6;color:#0E2843;white-space:pre-wrap">${esc(p)}</p>`).join("");
  const html = `<!doctype html><html lang="${esc(lang)}"><body style="margin:0;background:#FAF3E0;font-family:-apple-system,'Segoe UI','Noto Sans KR',Arial,sans-serif"><div style="max-width:560px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 10px;font-size:13px;font-weight:800;color:#B04700">Uncle Day</p>
<div style="background:#fff;border:1px solid #EADFC6;border-radius:14px;padding:16px 16px 6px">${paras}</div>
<p style="margin:20px 0"><a href="${esc(link)}" style="display:block;text-align:center;background:#F06000;color:#fff;font-size:19px;font-weight:800;text-decoration:none;padding:16px 18px;border-radius:14px">${esc(btn)}</a></p>
<p style="margin:0;font-size:12px;color:#4A5568;word-break:break-all">${esc(t.raw)}:<br>${esc(link)}</p></div></body></html>`;
  return { subject, html, text: `${text}\n\n${btn}: ${link}` };
}

Deno.serve(async (req) => {
  const h = { ...cors(req.headers.get("origin")), "Content-Type": "application/json" };
  const out = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: h });
  if (req.method === "OPTIONS") return new Response("ok", { headers: h });
  if (req.method !== "POST") return out({ error: "POST only" }, 405);

  // 1) 부른 사람이 관리자인지 확인
  const caller = createClient(URL_, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: isAdmin, error: e1 } = await caller.rpc("is_admin");
  if (e1 || isAdmin !== true) return out({ error: "Admins only" }, 403);

  // 2) 입력 확인
  const b = await req.json().catch(() => ({}));
  const link = String(b.link || ""), text = String(b.text || "").trim();
  const linkRe = new RegExp("^" + SITE.replace(/[.*+?^${}()|[\]\\\/]/g, "\\$&") + "/contract\\.html#[A-Za-z0-9_-]{16,200}$");
  if (!linkRe.test(link)) return out({ error: "계약 링크 모양이 아니에요" }, 400);
  if (!text || text.length > 3000 || !text.includes(link)) return out({ error: "안내 문구에 링크가 들어 있어야 해요" }, 400);
  const to: string[] = Array.isArray(b.to) ? [...new Set(b.to.map((x: unknown) => String(x).trim()).filter(Boolean))] : [];
  if (!to.length || to.length > 3 || to.some((x) => !EMAIL.test(x))) return out({ error: "받는 이메일을 확인해 주세요 (최대 3명)" }, 400);

  const lang = T[b.lang] ? String(b.lang) : "en", mail = build(lang, !!b.review, String(b.name || ""), text, link);
  const domains = to.map((x) => x.split("@")[1]).join(",");
  if (!RESEND || !FROM) { console.log(`[contract-mail dry-run] to=*@${domains} lang=${lang}`); return out({ ok: false, dry: true }); }

  let sent = 0, failed = 0;
  for (const addr of to) {
    try {
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: "Bearer " + RESEND, "content-type": "application/json" },
        body: JSON.stringify({ from: FROM, to: [addr], subject: mail.subject, html: mail.html, text: mail.text, ...(REPLY ? { reply_to: REPLY } : {}) }),
      });
      if (r.ok) sent++; else { failed++; console.log(`[contract-mail] resend ${r.status} to=*@${addr.split("@")[1]}`); }
    } catch (e) { failed++; console.log("[contract-mail] error", String((e as Error).message || e).slice(0, 120)); }
  }
  return out({ ok: sent > 0, sent, failed });
});

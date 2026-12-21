// 📧 chat-mail: 손님이 남긴 이메일로 '답변이 도착했어요' 메일을 보내요 (Resend)
//  · 부르는 곳: DB 의 chat_mail_tick() (pg_cron ud-chatmail 1분마다 → pg_net) · 손님 · 브라우저에서는 못 불러요 (공유 비밀값 헤더 확인)
//  · 이 함수 설정: Verify JWT 끄기 (DB 가 로그인 표 없이 부르기 때문 · 대신 x-chat-mail-secret 헤더를 확인해요)
//  · 비밀값(Supabase → Edge Functions → Secrets): CHAT_MAIL_SECRET (직접 정한 긴 글자 · DB 의 chat_mail_cfg.secret 과 같은 값)
//      RESEND_API_KEY · CHAT_MAIL_FROM (예: 엉클데이 <noreply@도메인>) — 둘 중 하나라도 없으면 보내지 않고 로그만 남겨요 (dry-run)
//      선택: CHAT_MAIL_SITE (기본 https://www.uncleday.com) · ANTHROPIC_API_KEY · CHAT_TR_MODEL (번역이 필요한 답변만)
//  · 키 · 주소 · 이메일 내용은 코드에 없어요 · 로그에는 이메일 주소를 남기지 않아요 (도메인만)
const SECRET = Deno.env.get("CHAT_MAIL_SECRET") || "";
const RESEND = Deno.env.get("RESEND_API_KEY") || "";
const FROM = Deno.env.get("CHAT_MAIL_FROM") || "";
const SITE = (Deno.env.get("CHAT_MAIL_SITE") || "https://www.uncleday.com").replace(/\/$/, "");
const AKEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL = Deno.env.get("CHAT_TR_MODEL") || "claude-haiku-5-5";

const LANG_NAME: Record<string, string> = { ko: "Korean", en: "English", vi: "Vietnamese", ja: "Japanese", zh: "Simplified Chinese", "zh-TW": "Traditional Chinese (Taiwan)", ru: "Russian", fr: "French", de: "German", es: "Spanish", hi: "Hindi", th: "Thai", id: "Indonesian" };
// 제목 · 버튼 · 수신 거부 문구 (13개 언어 · 시간을 약속하는 말은 없어요)
const TXT: Record<string, { subj: string; btn: string; off: string; sub: string }> = {
  ko: { subj: "엉클데이에서 답변이 도착했어요", btn: "채팅 이어서 하기", off: "이 메일을 받고 싶지 않으면 수신 거부", sub: "아래 답변이 도착했어요." },
  en: { subj: "You have a reply from Uncle Day", btn: "Continue the chat", off: "Don't want these emails? Unsubscribe", sub: "Here is the reply we sent you." },
  vi: { subj: "Uncle Day đã trả lời bạn", btn: "Tiếp tục trò chuyện", off: "Không muốn nhận email này? Hủy nhận", sub: "Đây là câu trả lời dành cho bạn." },
  ja: { subj: "Uncle Dayから返信が届きました", btn: "チャットを続ける", off: "このメールが不要な方は配信停止", sub: "以下の返信が届いています。" },
  zh: { subj: "Uncle Day 给您回复了", btn: "继续聊天", off: "不想再收到此邮件？取消接收", sub: "以下是给您的回复。" },
  "zh-TW": { subj: "Uncle Day 回覆您了", btn: "繼續聊天", off: "不想再收到此郵件？取消接收", sub: "以下是給您的回覆。" },
  ru: { subj: "Вам ответили в Uncle Day", btn: "Продолжить чат", off: "Не хотите получать эти письма? Отписаться", sub: "Вот наш ответ." },
  fr: { subj: "Uncle Day vous a répondu", btn: "Reprendre le chat", off: "Vous ne voulez plus ces e-mails ? Se désabonner", sub: "Voici notre réponse." },
  de: { subj: "Sie haben eine Antwort von Uncle Day", btn: "Chat fortsetzen", off: "Keine E-Mails mehr? Abbestellen", sub: "Hier ist unsere Antwort." },
  es: { subj: "Uncle Day le ha respondido", btn: "Continuar el chat", off: "¿No quiere recibir estos correos? Darse de baja", sub: "Esta es nuestra respuesta." },
  hi: { subj: "Uncle Day से आपको जवाब मिला है", btn: "चैट जारी रखें", off: "ये ईमेल नहीं चाहिए? सदस्यता रद्द करें", sub: "आपके लिए हमारा जवाब यह है।" },
  th: { subj: "Uncle Day ตอบกลับคุณแล้ว", btn: "แชตต่อ", off: "ไม่ต้องการรับอีเมลนี้? ยกเลิกการรับ", sub: "นี่คือข้อความตอบกลับของเรา" },
  id: { subj: "Uncle Day sudah membalas Anda", btn: "Lanjutkan chat", off: "Tidak ingin menerima email ini? Berhenti berlangganan", sub: "Ini balasan untuk Anda." },
};
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]!));
const same = (a: string, b: string) => { if (a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; };

// 답변 글: 손님이 보는 글(body) 그대로 · 저장된 번역(tr)이 있으면 그것 · 직원이 그냥 쓴 글(번역 안 거친 것)만 손님 말로 번역 (같은 말이면 그대로 돌려줘요)
async function textFor(m: { body: string; tr?: Record<string, string>; pre?: boolean }, lang: string): Promise<string> {
  const saved = m.tr && typeof m.tr === "object" ? m.tr[lang] : "";
  if (saved) return String(saved);
  if (m.pre || !AKEY || !LANG_NAME[lang]) return m.body;
  try {
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST", headers: { "x-api-key": AKEY, "anthropic-version": "2023-06-01", "content-type": "application/json" },
      body: JSON.stringify({ model: MODEL, max_tokens: 1500, system: `Translate the customer-support message into ${LANG_NAME[lang]}. If it is already in ${LANG_NAME[lang]}, return it unchanged. Keep names, numbers, links and line breaks. Output only the translated text.`, messages: [{ role: "user", content: m.body }] }),
    });
    const j = await r.json(); const t = j?.content?.[0]?.text; return typeof t === "string" && t.trim() ? t.trim() : m.body;
  } catch { return m.body; }
}

function build(lang: string, texts: string[], resume: string, unsub: string) {
  const T = TXT[lang] || TXT.en; const go = `${SITE}/?cm=r.${resume}`, off = `${SITE}/?cm=u.${unsub}`;
  const bubbles = texts.map((t) => `<div style="background:#fff;border:1px solid #EADFC6;border-radius:14px;padding:12px 14px;margin:0 0 10px;font-size:16px;line-height:1.55;color:#0E2843;white-space:pre-wrap">${esc(t)}</div>`).join("");
  const html = `<!doctype html><html lang="${esc(lang)}"><body style="margin:0;background:#FAF3E0;font-family:-apple-system,'Segoe UI','Noto Sans KR',Arial,sans-serif"><div style="max-width:520px;margin:0 auto;padding:24px 16px">
<p style="margin:0 0 4px;font-size:13px;font-weight:800;color:#B04700">Uncle Day</p>
<h1 style="margin:0 0 6px;font-size:22px;line-height:1.3;color:#0E2843">${esc(T.subj)}</h1>
<p style="margin:0 0 16px;font-size:15px;color:#4A5568">${esc(T.sub)}</p>${bubbles}
<p style="margin:20px 0"><a href="${esc(go)}" style="display:block;text-align:center;background:#F06000;color:#fff;font-size:19px;font-weight:800;text-decoration:none;padding:16px 18px;border-radius:14px">${esc(T.btn)}</a></p>
<p style="margin:24px 0 0;font-size:12px;color:#4A5568;text-align:center"><a href="${esc(off)}" style="color:#4A5568">${esc(T.off)}</a></p></div></body></html>`;
  const text = `${T.subj}\n\n${texts.join("\n\n")}\n\n${T.btn}: ${go}\n\n${T.off}: ${off}`;
  return { subject: T.subj, html, text, off };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") return new Response("method", { status: 405 });
  const got = req.headers.get("x-chat-mail-secret") || "";
  if (!SECRET || !same(got, SECRET)) return new Response("forbidden", { status: 403 });   // 공유 비밀값이 없거나 틀리면 아무것도 안 해요
  let mails: any[] = [];
  try { mails = (await req.json()).mails || []; } catch { return new Response("bad json", { status: 400 }); }
  const dry = !RESEND || !FROM;
  let sent = 0, failed = 0;
  for (const g of mails.slice(0, 50)) {
    try {
      const lang = TXT[g.lang] ? g.lang : "en";
      const texts: string[] = [];
      for (const m of g.msgs || []) texts.push(await textFor(m, lang));
      if (!/^[0-9a-f]{64}$/.test(g.resume || "") || !/^[0-9a-f]{64}$/.test(g.unsub || "") || !texts.length) { failed++; continue; }
      const mail = build(lang, texts, g.resume, g.unsub);
      const domain = String(g.to || "").split("@")[1] || "?";
      if (dry) { console.log(`[chat-mail dry-run] to=*@${domain} lang=${lang} msgs=${texts.length} subject="${mail.subject}"`); sent++; continue; }
      const r = await fetch("https://api.resend.com/emails", {
        method: "POST", headers: { Authorization: "Bearer " + RESEND, "content-type": "application/json" },
        body: JSON.stringify({ from: FROM, to: [g.to], subject: mail.subject, html: mail.html, text: mail.text, headers: { "List-Unsubscribe": `<${mail.off}>` } }),
      });
      if (r.ok) sent++; else { failed++; console.log(`[chat-mail] resend ${r.status} to=*@${domain}`); }
    } catch (e) { failed++; console.log("[chat-mail] error", String((e as Error).message || e).slice(0, 120)); }
  }
  return new Response(JSON.stringify({ sent, failed, dry }), { headers: { "content-type": "application/json" } });
});

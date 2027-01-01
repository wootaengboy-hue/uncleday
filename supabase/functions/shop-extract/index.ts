// 📥 업체 정보 가져오기 (Claude) — 엉클데이 직원만
//  포털 🔍 업체 정보 검수에서 업체 홈페이지 · 메뉴(가격표) 페이지 · 가격표 사진 주소를 넣고 [가져오기]를 누르면
//  그 페이지(또는 사진)에서 영업시간 · 주소 · 전화 · 메뉴와 가격을 뽑아 돌려줘요.
//  결과는 '모아 온 정보'(초안)로만 저장돼요. 손님 화면에 넣는 건 사람이 [넣기] · 직접 고치기로 해요.
//  페이스북은 로그인 벽 때문에 대부분 못 읽어요 → 사람이 보고 넣거나, 가격표를 캡처해서 붙여 넣어요.
//  필요한 비밀값: ANTHROPIC_API_KEY (블로그 AI 와 같은 값)
//  배포: Supabase → Edge Functions → Deploy a new function → 이름 shop-extract → 이 코드 (Verify JWT 는 media-check 와 같게)
import { createClient } from "jsr:@supabase/supabase-js@2";

const SB_URL = Deno.env.get("SUPABASE_URL")!;
const ANON = Deno.env.get("SUPABASE_ANON_KEY")!;
const KEY = Deno.env.get("ANTHROPIC_API_KEY") || "";
const MODEL = Deno.env.get("EXTRACT_AI_MODEL") || "claude-sonnet-5-5";
const ALLOW = ["https://www.uncleday.com", "https://uncleday.com"];
const cors = (origin: string | null) => ({
  "Access-Control-Allow-Origin": origin && (ALLOW.includes(origin) || origin.startsWith("http://localhost")) ? origin : ALLOW[0],
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
});

const SYSTEM = `당신은 베트남 마사지 · 스파 · 뷰티 · 클리닉 예약 사이트 '엉클데이'의 정보 정리 담당이에요.
업체 홈페이지 글(또는 가격표 사진)을 받으면, 그 안에 실제로 적힌 사실만 뽑아요.
규칙:
- 적혀 있지 않은 것은 null. 가격 · 시간을 추측하거나 계산해서 만들지 마세요.
- 가격은 원문 그대로 (예: "552.000đ", "từ 630.000đ", "$25", "1,257,000++ VND").
- 같은 코스가 시간별로 가격이 다르면 시간마다 한 줄씩.
- name 은 원문 그대로. name_ko 는 업체가 직접 쓴 한국어 메뉴 이름이 있으면 글자 · 띄어쓰기까지 그대로 (예: "태교 마사지"를 "임산부 마사지"로 바꾸지 않아요 · 손님 상담 때 가게와 이름이 같아야 해요). 한국어 이름이 없을 때만 원문 뜻대로 짧게 옮겨요 (새 이름을 짓거나 더 좋게 바꾸지 않아요).
- 가격표가 분류로 나뉘어 있으면 section 에 원문 분류, section_ko 에 한국어 분류 (업체가 쓴 한국어 분류가 있으면 그대로). 분류 안에 또 분류가 있으면 "대분류 > 소분류" (예: section "Nails > Men", section_ko "네일 > 남성"). 마사지 · 스파 코스는 "스파", 네일은 "네일 > 여성"처럼 같은 가게 안에서 이름을 똑같이 맞춰요. 한 가게에 분류가 하나뿐이면 null.
- 메뉴 설명이 적혀 있으면 desc 에 원문 설명을 짧게 (120자 안쪽), desc_ko 에 한국어 설명 한 줄. 한국어 설명이 원문에 있으면 그대로 써요. 없으면 null.
- "851.000 / 70.000" 처럼 가격 옆에 관리사 팁 · 추가 요금이 따로 적혀 있으면 price 는 앞 가격만, tip 에 뒤 금액 (원문 그대로).
- 인원 · 시간대 · 재방문 · 첫 방문 · 리뷰 같은 조건 할인이 적혀 있으면 deals 에 한국어 한 줄씩 (예: "2인 방문 20% 할인", "11:00-13:00 2인 이상 40% 할인"). 5개까지.
- 메뉴는 대표적인 것 위주로 40개까지.
- features 는 사실만 한국어 짧은 문장 (예: "무료 픽업", "한국어 응대") 3개까지. 광고 문구는 빼요.
- about 은 업체 소개글에서 '사실'만 뽑아 엉클데이가 새로 쓰는 소개예요. 원문 문장을 그대로 옮기거나 살짝 바꿔 베끼지 말고, 광고 표현(최고 · 완벽한 · 예술 등)은 빼요.
  facts: 사실 한국어 짧게 6개까지 (예: "임산부 마사지 있음", "유기농 오일 사용", "네일 서비스 함께 운영", "짐 보관 · 샤워실")
  desc_ko: 엉클데이 말투(~예요 · ~해요)로 2~3문장, 여행객이 고를 때 도움이 되는 사실 위주 (120자 안쪽)
  desc_en · desc_vi: desc_ko 와 같은 뜻의 영어 · 베트남어
  reco_ko: "이런 분께 좋아요" 한 줄 (예: "임신 중이거나 아이와 함께 가는 가족"), reco_en · reco_vi 도
  소개글이 없으면 about 은 null.
- 반영구 화장 · 문신(phun xăm) 시술이 있으면 note 에 꼭 적어요.
반드시 아래 JSON 하나만 출력해요:
{"name": "업체 이름 (원문 · 간판에 쓰는 이름)" 또는 null, "name_ko": "한국어로 읽는 이름" 또는 null, "hours": "09:00 - 22:00" 또는 null, "address": 문자열 또는 null, "phone": 문자열 또는 null,
 "menu": [{"name": "...", "name_ko": "...", "minutes": 숫자 또는 null, "price": "..." 또는 null, "tip": "..." 또는 null, "section": "..." 또는 null, "section_ko": "..." 또는 null, "desc": "..." 또는 null, "desc_ko": "..." 또는 null}],
 "features": ["..."], "deals": ["..."], "about": {"facts": ["..."], "desc_ko": "...", "desc_en": "...", "desc_vi": "...", "reco_ko": "...", "reco_en": "...", "reco_vi": "..."} 또는 null, "note": "확인이 필요한 점 한두 줄 (없으면 빈 문자열)"}`;

const BLOCK = /^https?:\/\/(localhost|127\.|10\.|192\.168\.|169\.254\.|0\.|\[)/i;
// 베트남어 글자가 &#7845; 같은 숫자 표기로 들어 있는 사이트가 많아요 → 진짜 글자로 바꿔요 (안 바꾸면 "Võ Nguyên" 이 "V Nguy n" 처럼 깨져요)
const NAMED: Record<string, string> = { nbsp: " ", amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", ndash: "–", mdash: "—", hellip: "…", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", middot: "·", times: "×", deg: "°",
  agrave: "à", aacute: "á", acirc: "â", atilde: "ã", egrave: "è", eacute: "é", ecirc: "ê", igrave: "ì", iacute: "í", ograve: "ò", oacute: "ó", ocirc: "ô", otilde: "õ", ugrave: "ù", uacute: "ú", yacute: "ý",
  Agrave: "À", Aacute: "Á", Acirc: "Â", Atilde: "Ã", Egrave: "È", Eacute: "É", Ecirc: "Ê", Igrave: "Ì", Iacute: "Í", Ograve: "Ò", Oacute: "Ó", Ocirc: "Ô", Otilde: "Õ", Ugrave: "Ù", Uacute: "Ú", Yacute: "Ý" };
function decode(t: string) {
  return t.replace(/&#x([0-9a-f]+);/gi, (_, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (_e) { return " "; } })
    .replace(/&#(\d+);/g, (_, d) => { try { return String.fromCodePoint(+d); } catch (_e) { return " "; } })
    .replace(/&([a-z]+);/gi, (m, n) => NAMED[n] ?? " ");
}
const PRICEY = /menu|price|pricing|bang-?gia|banggia|gia-|pricelist|brochure|service|program|treatment|lieu-trinh|dich-vu|spa-menu|massage|goi|package|combo/;
function pageText(html: string, base: string) {
  // 가격표 그림일 수 있는 사진 (이름 · 설명에 menu · price · bảng giá 등)
  const imgs: string[] = [];
  for (const m of html.matchAll(/<img[^>]+(?:data-src|data-lazy-src|src)=["']([^"']+)["'][^>]*>/gi)) {
    const tag = m[0].toLowerCase(), src = m[1];
    if (/\.svg|logo|icon|avatar|flag/.test(src.toLowerCase())) continue;
    if (PRICEY.test(decodeURIComponent(src).toLowerCase() + tag)) imgs.push(src);
  }
  // 같은 사이트 안의 메뉴 · 가격 · 연락처 페이지 링크
  const links: string[] = []; let host = ""; try { host = new URL(base).host; } catch (_) {}
  for (const m of html.matchAll(/<a[^>]+href=["']([^"'#]+)["'][^>]*>([\s\S]*?)<\/a>/gi)) {
    let u = ""; try { u = new URL(m[1], base).toString(); } catch (_) { continue; }
    if (!u.startsWith("http") || new URL(u).host !== host) continue;
    const label = decode(m[2].replace(/<[^>]+>/g, " ")).toLowerCase(), path = decodeURIComponent(u).toLowerCase();
    if (/\.(jpg|jpeg|png|webp|pdf|zip)(\?|$)/.test(path)) continue;
    let sc = 0;
    if (/menu|price|pricing|bang-?gia|banggia|gia|program|treatment|lieu-trinh|dich-vu|service|spa-menu|massage|goi|package|combo/.test(path)) sc += 2;
    if (/menu|price|가격|메뉴|프로그램|bảng giá|giá|dịch vụ|liệu trình|treatment|service|program|massage/.test(label)) sc += 2;
    if (/contact|lien-he|about|gioi-thieu|location|chi-nhanh|branch/.test(path) || /contact|liên hệ|연락|오시는|location/.test(label)) sc += 1;
    if (sc) links.push(sc + "|" + u.replace(/#.*$/, ""));
  }
  const top = [...new Set(links.sort((a, b) => +b.split("|")[0] - +a.split("|")[0]).map(x => x.slice(x.indexOf("|") + 1)))].filter(u => u.replace(/\/$/, "") !== base.replace(/\/$/, ""));
  const t = decode(html.replace(/<script[\s\S]*?<\/script>/gi, " ").replace(/<style[\s\S]*?<\/style>/gi, " ").replace(/<noscript[\s\S]*?<\/noscript>/gi, " ")
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h\d|\/td)[^>]*>/gi, "\n").replace(/<[^>]+>/g, " "))
    .replace(/[ \t]+/g, " ").replace(/\n\s*\n+/g, "\n").trim();
  return { text: t, imgs: [...new Set(imgs)], links: top };
}
async function getPage(u: string, ms = 15000) {
  const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(u, { signal: ctl.signal, redirect: "follow", headers: { "User-Agent": "Mozilla/5.0 (UncleDay shop info review)", "Accept-Language": "vi,en;q=0.8,ko;q=0.6" } }); return r; }
  finally { clearTimeout(tm); }
}

// 🔎 사이트 안 페이지 찾기 — 같은 사이트만, 사이트맵 → 없으면 흔한 가격표 주소를 직접 확인
const SKIP = /\/(tag|category|author|feed|wp-json|wp-content|kien-thuc|tin-tuc|blog|news|bai-viet|cam-nhan|review|tuyen-dung|career|cart|checkout|my-account|login)\b|\?|\.(jpg|jpeg|png|webp|gif|pdf|zip|xml)$/i;
function pageScore(u: string) {
  let p = ""; try { p = decodeURIComponent(new URL(u).pathname).toLowerCase(); } catch (_) { return 0; }
  if (p === "/" || SKIP.test(p)) return 0;
  let sc = 0;
  if (/bang-?gia|banggia|price|pricing|gia-dich-vu|menu|bao-gia|chi-phi/.test(p)) sc += 6;
  if (/lien-he|contact|gioi-thieu|about|chi-nhanh|location|dia-chi/.test(p)) sc += 3;
  if (/dich-vu|service|massage|spa|goi|package|combo|lieu-trinh|treatment|nail|goi-dau|cham-soc/.test(p)) sc += 2;
  sc -= Math.max(0, p.split("/").filter(Boolean).length - 2);   // 너무 깊은 글 페이지는 덜
  return sc;
}
async function sitemapUrls(origin: string) {
  const locs = (x: string) => [...x.matchAll(/<loc>\s*(?:<!\[CDATA\[)?([^<\]]+)/gi)].map(m => m[1].trim());
  const get = async (u: string) => { try { const r = await getPage(u, 6000); if (!r.ok) return ""; const t = (await r.text()).slice(0, 1_000_000); return /<(urlset|sitemapindex)/i.test(t) ? t : ""; } catch (_) { return ""; } };
  let maps: string[] = [];
  try { const r = await getPage(origin + "/robots.txt", 5000); if (r.ok) maps = [...(await r.text()).matchAll(/^\s*sitemap:\s*(\S+)/gim)].map(m => m[1]); } catch (_) {}
  maps = [...new Set([...maps, origin + "/sitemap.xml", origin + "/sitemap_index.xml", origin + "/wp-sitemap.xml"])].slice(0, 4);
  const out: string[] = [];
  for (const m of maps) {
    const x = await get(m); if (!x) continue;
    if (/<sitemapindex/i.test(x)) {   // 묶음 사이트맵이면 '페이지' 사이트맵부터 3개까지
      const ks = (u: string) => (/page/i.test(u) ? 3 : 0) + (/dich.?vu|service|menu|price|bang.?gia/i.test(u) ? 2 : 0) - (/post|product|tag|categ|author|danh.?muc|kien.?thuc|tuyen.?dung|khach.?hang|news|blog/i.test(u) ? 3 : 0);
      const kids = locs(x).sort((a, b) => ks(b) - ks(a)).slice(0, 3);
      for (const k of kids) { const y = await get(k); if (y) out.push(...locs(y)); }
    } else out.push(...locs(x));
    if (out.length) break;
  }
  return out.slice(0, 3000);
}
async function findPages(base: string, homeLinks: string[]) {
  let origin = "", host = ""; try { const b = new URL(base); origin = b.origin; host = b.host.replace(/^www\./, ""); } catch (_) { return homeLinks.slice(0, 4); }
  const same = (u: string) => { try { return new URL(u).host.replace(/^www\./, "") === host; } catch (_) { return false; } };
  let cand = [...homeLinks, ...(await sitemapUrls(origin))].filter(same).map(u => u.replace(/#.*$/, ""));
  if (!cand.some(u => pageScore(u) >= 6)) {   // 사이트맵에도 가격표가 없으면 흔한 주소를 직접 확인
    const guess = ["/bang-gia/", "/bang-gia-dich-vu/", "/price/", "/menu/", "/pricing/"].map(x => origin + x);
    const hit = await Promise.all(guess.map(async u => { try { const x = await getPage(u, 6000); return x.ok && /html/i.test(x.headers.get("content-type") || "") && new URL(x.url || u).pathname !== "/" ? (x.url || u) : null; } catch (_) { return null; } }));
    cand = [...hit.filter(Boolean) as string[], ...cand];
  }
  const norm = (u: string) => u.replace(/\/$/, "");
  const uniq = [...new Map(cand.filter(u => norm(u) !== norm(base)).map(u => [norm(u), u])).values()];
  const ranked = uniq.map((u, i) => ({ u, sc: pageScore(u), i })).filter(x => x.sc > 0).sort((a, b) => b.sc - a.sc || a.i - b.i);
  // 가격표 최대 2 · 연락처 1 · 나머지 서비스 — 모두 4개 (AI 토큰을 너무 쓰지 않게)
  const price = ranked.filter(x => x.sc >= 6).slice(0, 2), contact = ranked.filter(x => x.sc >= 3 && x.sc < 6).slice(0, 1);
  const pick = [...price, ...contact]; for (const x of ranked) { if (pick.length >= 4) break; if (!pick.includes(x)) pick.push(x); }
  return pick.slice(0, 4).map(x => x.u);
}

// ✂️ 잘린 JSON 살리기 — 뒤에서부터 완전한 항목이 끝나는 곳(}, ])을 찾아 열린 괄호를 닫아 봐요
function jsonRepair(t: string): any {
  const a = t.indexOf("{"); if (a < 0) return null; t = t.slice(a);
  let tries = 0;
  for (let end = t.length; end > 0 && tries < 400; end = Math.max(t.lastIndexOf("}", end - 2), t.lastIndexOf("]", end - 2)) + 1, tries++) {
    const cut = t.slice(0, end); const st: string[] = []; let inS = false, esc = false;
    for (const ch of cut) { if (inS) { if (esc) esc = false; else if (ch === "\\") esc = true; else if (ch === '"') inS = false; continue; }
      if (ch === '"') inS = true; else if (ch === "{" || ch === "[") st.push(ch); else if (ch === "}" || ch === "]") st.pop(); }
    if (inS) continue;
    const fix = cut.replace(/,\s*$/, "") + st.reverse().map(c => (c === "{" ? "}" : "]")).join("");
    try { const d = JSON.parse(fix); if (d && typeof d === "object") return d; } catch (_) {}
    if (end <= 1) break;
  }
  return null;
}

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
  const caller = createClient(SB_URL, ANON, { global: { headers: { Authorization: req.headers.get("Authorization") || "" } } });
  const { data: staff, error: e1 } = await caller.rpc("is_staff");
  if (e1 || staff !== true) return out({ error: "엉클데이 직원만 쓸 수 있어요" }, 403);
  if (!KEY) return out({ error: "ANTHROPIC_API_KEY 비밀값이 아직 없어요 (Supabase → Edge Functions → Secrets)" }, 400);

  const b = await req.json().catch(() => ({}));
  const url = String(b.url || "").trim();
  if (!/^https?:\/\/\S+$/.test(url) || BLOCK.test(url)) return out({ error: "주소가 올바르지 않아요 (https://… )" }, 400);
  if (/facebook\.com|fb\.com|instagram\.com/i.test(url)) return out({ error: "페이스북 · 인스타그램은 로그인 벽 때문에 자동으로 못 읽어요. 직접 보고 넣거나, 가격표를 캡처해서 붙여 넣어 주세요" }, 400);

  // 1) 주소 열기
  let r: Response;
  try { r = await getPage(url, 20000); } catch (_) { return out({ error: "페이지를 열지 못했어요 (시간 초과 · 주소 확인)" }, 502); }
  if (!r.ok) return out({ error: `사이트가 페이지를 주지 않았어요 (${r.status})` }, 502);
  const ct = r.headers.get("content-type") || "";

  // 2) Claude 에게 보낼 내용
  //    사진이면 사진 그대로
  //    페이지면: 첫 페이지 + 같은 사이트의 메뉴 · 가격 · 연락처 페이지 최대 4개를 더 읽고, 가격표로 보이는 사진 최대 4장
  const content: unknown[] = [];
  let imgsUsed: string[] = [], pagesRead: string[] = [];
  if (/^image\//i.test(ct)) {
    content.push({ type: "image", source: { type: "url", url } }, { type: "text", text: `이 사진은 업체 가격표예요. 업체: ${String(b.shop || "").slice(0, 80)}` });
  } else {
    const base = r.url || url;
    const first = pageText((await r.text()).slice(0, 2_000_000), base);
    // 크롤링처럼 사이트 안을 더 찾아봐요: 첫 화면 링크 + 사이트맵(sitemap.xml)에 있는 모든 페이지 주소 중에서
    // 가격표 · 연락처 · 서비스 페이지를 골라 읽어요 (첫 화면 메뉴에 가격표 링크가 없는 사이트가 많아서)
    const picks = await findPages(base, first.links);
    const more = await Promise.all(picks.map(async u => {
      try { const x = await getPage(u, 12000); if (!x.ok || !/html/i.test(x.headers.get("content-type") || "")) return null;
        return { u, ...pageText((await x.text()).slice(0, 1_500_000), x.url || u) }; } catch (_) { return null; } }));
    const pages = [{ u: base, ...first }, ...more.filter(Boolean) as { u: string; text: string; imgs: string[] }[]];
    pagesRead = pages.map(p => p.u);
    let budget = 70000; const parts: string[] = [];
    for (const p of pages) { const piece = p.text.slice(0, Math.max(0, Math.min(budget, p === pages[0] ? 30000 : 20000))); budget -= piece.length; parts.push(`--- 페이지: ${p.u} ---\n${piece || "(글이 거의 없어요)"}`); if (budget <= 0) break; }
    const allImgs = pages.flatMap(p => p.imgs.map(s => { try { return new URL(s, p.u).toString(); } catch (_) { return ""; } })).filter(s => /^https:\/\//.test(s) && !BLOCK.test(s));
    imgsUsed = [...new Set(allImgs)].slice(0, 4);
    for (const s of imgsUsed) content.push({ type: "image", source: { type: "url", url: s } });
    content.push({ type: "text", text: `업체: ${String(b.shop || "").slice(0, 80)}\n처음 주소: ${url}\n읽은 페이지 ${pages.length}개${imgsUsed.length ? ` · 위 사진 ${imgsUsed.length}장은 페이지 안의 메뉴 · 가격표로 보이는 사진이에요 (사진 속 가격도 읽어 주세요)` : ""}\n\n${parts.join("\n\n")}` });
  }

  const ask = (c: unknown[]) => aiCall({ model: MODEL, max_tokens: 16000, system: SYSTEM, messages: [{ role: "user", content: c }] });
  let { r: ai, j } = await ask(content);
  let calls = 1; const hadImgs = imgsUsed.length > 0;
  // 사진 하나라도 못 읽으면 (사이트가 막음 · 너무 큼) 글만으로 한 번 더 — 한도 · 키 · 혼잡 오류는 다시 보내도 같으니 재시도하지 않아요
  if (!ai.ok && hadImgs && aiClassify(ai.status, j) === "other" && content.some((x: any) => x.type === "text")) {
    imgsUsed = []; calls = 2; ({ r: ai, j } = await ask(content.filter((x: any) => x.type === "text")));
  }
  if (ai.ok) await logUse("shop-extract", MODEL, j.usage, `${String(b.shop || "").slice(0, 30)} ${url}`);
  if (!ai.ok) {
    const res = await aiFailRes("shop-extract", ai.status, j, out, calls);
    if (!hadImgs || aiClassify(ai.status, j) !== "other") return res;
    const m2 = AI_MSG.other + " · 가격표 사진 주소를 따로 넣어 보세요";   // 사진을 넣었다가 실패한 경우만 안내를 덧붙여요
    return out({ ok: false, code: "other", message_ko: m2, error: m2 }, 502);
  }
  const text = (j.content || []).filter((c: any) => c.type === "text").map((c: any) => c.text).join("").trim();
  const m = text.match(/\{[\s\S]*\}/);
  try {
    // 답이 길어서 중간에 잘렸으면 (stop_reason = max_tokens) 끝까지 온 메뉴까지만 살려서 읽어요
    let d: any; try { d = JSON.parse(m ? m[0] : text); } catch (e) { d = jsonRepair(text); if (!d) throw e; d.note = [d.note, `답이 길어서 일부만 읽었어요 (메뉴 ${(d.menu || []).length}개까지)`].filter(Boolean).join(" · "); }
    const s = (v: unknown, n: number) => (v == null || v === "" ? null : String(v).slice(0, n));
    return out({
      ok: true, name: s(d.name, 100), name_ko: s(d.name_ko, 60), hours: s(d.hours, 120), address: s(d.address, 240), phone: s(d.phone, 60),
      menu: (Array.isArray(d.menu) ? d.menu : []).slice(0, 40).map((x: any) => ({ name: String(x.name || "").slice(0, 120), name_ko: s(x.name_ko, 80), minutes: +x.minutes || null, price: s(x.price, 60),
        tip: s(x.tip, 40), section: s(x.section, 40), section_ko: s(x.section_ko, 30), desc: s(x.desc, 200), desc_ko: s(x.desc_ko, 160) })).filter((x: any) => x.name),
      deals: (Array.isArray(d.deals) ? d.deals : []).slice(0, 5).map((x: unknown) => String(x).slice(0, 80)),
      features: (Array.isArray(d.features) ? d.features : []).slice(0, 3).map((x: unknown) => String(x).slice(0, 80)),
      about: d.about && typeof d.about === "object" ? { facts: (Array.isArray(d.about.facts) ? d.about.facts : []).slice(0, 6).map((x: unknown) => String(x).slice(0, 60)),
        desc_ko: s(d.about.desc_ko, 240), desc_en: s(d.about.desc_en, 400), desc_vi: s(d.about.desc_vi, 400), reco_ko: s(d.about.reco_ko, 80), reco_en: s(d.about.reco_en, 140), reco_vi: s(d.about.reco_vi, 140) } : null,
      note: s(d.note, 300) || "", src: [...new Set([url, ...pagesRead, ...imgsUsed])].slice(0, 10), model: MODEL,
    });
  } catch (_) {   // 읽지 못함 (토큰은 위에서 기록됨) — 원문은 서버 로그에만
    console.error(`[ai-fail] shop-extract unreadable head=${text.slice(0, 160).replace(/\s+/g, " ")}`);
    await aiFailLog("shop-extract", "other", 1);
    return out({ ok: false, code: "other", message_ko: AI_MSG.other, error: AI_MSG.other }, 502);
  }
});

/* 💬 사이트 채팅 (관리자) — 손님이 사이트·예약확인증에서 보낸 대화에 답해요 */
let CM_INFO_OPEN = false;   // 📱 [정보 ▾] 를 펼쳐 두었는지 (대화를 바꿔도 유지)
let CHAT_SIG = "", CHAT_FULL_AT = 0;
let THREADS = [], CHAT_CUR = null, CHAT_MSGS = [], CHAT_TIMER = null, CHAT_READY = true;
const chatUnread = th => th.last_from === "guest" && (!th.admin_seen_at || th.admin_seen_at < th.last_at);
// ===== 손님 읽음 표시 (universe178 chat_messages.read_at · chat_threads.guest_seen_at) =====
// 읽음 = 손님이 채팅창을 열어 화면에 보고 있을 때 (휴대폰 · 카톡 알림만 보면 안 잡혀요) · 자동 메시지(인사 · 예약 안내 · 시스템)에는 줄을 안 붙여요
const CHAT_AUTO_BODY = /^(📥|✅|📋|❌|🔁)/;
const isAutoMsg = m => m.sender === "admin" && (/자동|🤖/.test(m.author || "") || (m.author || "") === "엉클데이" || CHAT_AUTO_BODY.test(m.body || ""));
const chatRead = (th, m) => !!(m.read_at || (th.guest_seen_at && th.guest_seen_at >= m.created_at));
function chatReadInfo(th, rows) {   // rows = chatRows() 묶음 목록 → {mark: 읽음 줄을 붙일 묶음 번호 집합, div: '여기까지 읽음' 선 자리(없으면 -1)}
  const mark = new Set(); let div = -1;
  const last = i => rows[i][rows[i].length - 1], adm = i => rows[i][0].sender === "admin" && !rows[i][0].deleted_at;
  const fu = rows.findIndex((g, i) => adm(i) && !chatRead(th, last(i)));   // 처음으로 안 읽은 우리 메시지 — 그 앞에 선을 그어요 (앞에 읽은 메시지가 있을 때만)
  if (fu > 0 && rows.some((g, i) => i < fu && adm(i))) div = fu;
  rows.forEach((g, i) => {
    if (!adm(i) || isAutoMsg(g[0])) return;
    let j = i + 1; while (j < rows.length && (rows[j][0].deleted_at || isAutoMsg(rows[j][0]))) j++;
    if (j >= rows.length || rows[j][0].sender !== "admin") mark.add(i);   // 연속으로 보낸 글은 마지막 한 줄에만
  });
  return { mark, div };
}
const chatRdHtml = (th, m) => `<div class="cm-rd">${chatRead(th, m) ? "읽음" + (m.read_at ? " " + esc(dt(m.read_at)) : "") : "안 읽음"}</div>`;
const chatPhone = c => { c = String(c || ""); if (/[a-z]/i.test(c)) return ""; const n = c.replace(/[^\d+]/g, ""); return n.replace("+", "").length >= 9 ? n : ""; };
/* 채팅에 보이는 이름 (관리자 화면에만 · chat_threads 는 손님에게 돌아가는 표라 건드리지 않아요)
   상담 기록에 적은 이름 → 예약관련고객으로 반영한 손님 이름 → 예약자 이름 → 손님이 적은 이름 */
let CHAT_NAMES = {};
async function loadChatNames() {
  const ids = THREADS.map(t => t.id), map = {};
  try {
    const lg = await sb.from("customer_logs").select("thread_id,customer_id").eq("kind", "crm").order("id", { ascending: false }).limit(1000);
    const own = {}; (lg.data || []).forEach(l => { if (l.thread_id && l.customer_id && !own[l.thread_id] && ids.includes(l.thread_id)) own[l.thread_id] = l.customer_id; });
    const cids = [...new Set(Object.values(own))];
    if (cids.length) { const cu = await sb.from("customers").select("id,name").in("id", cids); const by = {}; (cu.data || []).forEach(x => by[x.id] = x.name); Object.entries(own).forEach(([t, id]) => { if (by[id]) map[t] = by[id]; }); }
    for (let i = 0; i < ids.length; i += 150) {
      const r = await sb.from("chat_notes").select("thread_id,name").in("thread_id", ids.slice(i, i + 150));
      if (r.error) break;
      r.data.forEach(n => { if (n.name) map[n.thread_id] = n.name; });
    }
    CHAT_NAMES = map;
  } catch (e) { console.warn(e); }
}
function chatTag(th) {   // 같은 이름 손님 번호표 · 구분 표시 (관리자 화면 · 상담 기록으로 손님을 알 때만)
  if (typeof custTag !== "function") return "";
  const bk = th.booking_id && (BOOKINGS.find(x => x.id === th.booking_id) || TEST_BK.find(x => x.id === th.booking_id));
  return custTag((bk && bk.customer_id) || (typeof TH_CUST !== "undefined" && TH_CUST[th.id]) || "");
}
function chatName(th) {
  const bk = th.booking_id && (BOOKINGS.find(x => x.id === th.booking_id) || TEST_BK.find(x => x.id === th.booking_id));
  return CHAT_NAMES[th.id] || (bk && bk.customer_name) || th.name || "손님";
}
async function loadThreads() {
  const r = await sb.from("chat_threads").select("*").order("last_at", { ascending: false }).limit(300);
  if (r.error) { CHAT_READY = false; THREADS = []; return; }
  CHAT_READY = true; THREADS = r.data;
  await loadChatNames();
}
const chatMarkedTest = th => typeof TEST_REF !== "undefined" && (TEST_REF.th.has(th.id) || TEST_REF.inq.has(th.id) || TEST_IDS.has(th.booking_id));   // 🧪 표시한 대화는 안 읽음 숫자에서 빼요
function chatCount() { const n = THREADS.filter(th => chatUnread(th) && !chatMarkedTest(th)).length; const el = $("cntChat"); if (el) el.textContent = n || ""; return n; }
async function chatLink(th) {
  if (th.booking_id) {
    const b = BOOKINGS.find(x => x.id === th.booking_id);
    if (b && b.customer_token) return typeof bkUrl === "function" ? bkUrl(b) : siteUrl("booking.html?v=2#" + b.customer_token);
  }
  return siteUrl("./?chat=" + th.token);
}
function chatPingMsg(th, link) {
  const l = ["ko", "en", "vi"].includes(th.lang) ? th.lang : "ko";
  if (l === "en") return `[Uncle Day] You have a new reply in your chat 💬\nTap to read and continue: ${link}`;
  if (l === "vi") return `[Uncle Day] Bạn có tin nhắn trả lời mới 💬\nBấm để xem và tiếp tục: ${link}`;
  return `[엉클데이] 상담 채팅에 답장이 왔어요 💬\n여기서 확인하고 이어서 대화하세요: ${link}`;
}

async function drawChat() {
  const el = $("tab-chat");
  if (!CHAT_READY) { el.innerHTML = `<div class="box"><h3>💬 사이트 채팅</h3><p class="hint">채팅을 쓰려면 Supabase에서 <b>supabase/chat.sql</b>을 한 번 실행해 주세요. (📘 사용 안내 → 채팅)</p></div>`; return; }
  const f = el.dataset.f || "open";
  // 진행 중 = 열린 대화 · 종료 = '✓ 대화 끝내기' 한 대화 (손님이 다시 보내면 DB에서 자동으로 진행 중으로 돌아와요)
  const list = THREADS.filter(th => f === "all" ? true : f === "unread" ? chatUnread(th) : f === "closed" ? th.status === "closed" : th.status === "open");
  const cnt = { unread: THREADS.filter(chatUnread).length, open: THREADS.filter(th => th.status === "open").length, closed: THREADS.filter(th => th.status === "closed").length };
  el.innerHTML = `<div class="chat-wrap ${CHAT_CUR ? "has-cur" : ""}">
    <div class="chat-side"><div class="chat-flt">${[["unread", "안 읽음"], ["open", "진행 중"], ["all", "전체"], ["closed", "종료"]].map(([k, n]) => `<button class="pill ${f === k ? "on" : ""}" data-cf="${k}">${n}${cnt[k] ? ` ${cnt[k]}` : ""}</button>`).join("")}</div>
      <div class="chat-btnrow"><button class="btn sm chat-greet-btn" id="chatGreetBtn" type="button">🤖 자동 인사 설정</button><button class="btn sm chat-greet-btn" id="chatMacroBtn" type="button">⚡ 단축 답변 관리</button></div><div class="chat-threads">${list.map(th => { const b = th.booking_id && BOOKINGS.find(x => x.id === th.booking_id);
        return `<button class="ct-row ${CHAT_CUR === th.id ? "on" : ""} ${chatUnread(th) ? "new" : ""}" data-th="${th.id}">
          <span class="ct-n">${th.status === "closed" && f !== "closed" ? `<small class="badge hid" style="margin:0 4px 0 0">종료</small>` : ""}${esc(chatName(th))}${chatTag(th)}${b ? ` <small class="badge">${esc(b.code)}</small>` : ""}${th.user_id ? ` <small title="로그인한 손님">👤</small>` : ""}</span>
          <span class="ct-t">${esc(rel(th.last_at))}</span>
          <span class="ct-b">${th.last_from === "admin" ? "↪ " : ""}${th.last_from === "admin" && th.status === "open" && !CHAT_AUTO_BODY.test(th.last_body || "") && !(th.guest_seen_at && th.guest_seen_at >= th.last_at) ? `<small class="ct-rd">손님 안 읽음</small> ` : ""}${esc(th.last_body || "")}</span></button>`; }).join("") || `<p class="hint" style="padding:14px">${f === "closed" ? "끝낸 대화가 없어요." : "대화가 없어요."}</p>`}</div></div>
    <div class="chat-main" id="chatMain">${CHAT_CUR ? "" : `<div class="hint chat-empty">왼쪽에서 대화를 고르세요.<br>손님이 사이트나 예약확인증에서 💬로 보낸 메시지가 여기 모여요.</div>`}</div></div>`;
  el.querySelectorAll("[data-cf]").forEach(b => b.onclick = () => { el.dataset.f = b.dataset.cf; drawChat(); });
  el.querySelectorAll("[data-th]").forEach(b => b.onclick = () => openThread(b.dataset.th));
  if ($("chatGreetBtn")) $("chatGreetBtn").onclick = openGreet;
  if ($("chatMacroBtn")) $("chatMacroBtn").onclick = () => { if (typeof openMacroMgr === "function") openMacroMgr(); };
  if (CHAT_CUR) drawThread();
}
const rel = d => { const s = (Date.now() - Date.parse(d)) / 1000; return s < 60 ? "방금" : s < 3600 ? `${Math.floor(s / 60)}분 전` : s < 86400 ? `${Math.floor(s / 3600)}시간 전` : dt(d); };

async function openThread(id) {
  CHAT_CUR = id; CHAT_MSGS = [];
  const th = THREADS.find(x => x.id === id);
  if (th && chatUnread(th)) { th.admin_seen_at = new Date().toISOString(); sb.from("chat_threads").update({ admin_seen_at: th.admin_seen_at }).eq("id", id).then(() => {}); chatCount(); }
  await loadMsgs(); drawChat(); if (TAB === "chat") { NAV_QUIET = true; navSync(); NAV_QUIET = false; }
  // 열린 대화 새로 보기: 5초마다 '가벼운 확인'(대화 한 줄의 시각 칸 4개)만 · 바뀐 게 있을 때 + 30초마다 한 번만 전체 글을 받아요 · 탭이 안 보이면 멈춤 (사용량 줄이기)
  clearInterval(CHAT_TIMER); let sigT = "", lastFull = Date.now();
  CHAT_TIMER = setInterval(async () => {
    if (TAB !== "chat" || CHAT_CUR !== id) { clearInterval(CHAT_TIMER); return; }
    if (document.hidden) return;
    const sig = () => CHAT_MSGS.length + "|" + CHAT_MSGS.filter(m => m.deleted_at).length;
    let changed = Date.now() - lastFull > 30000;
    if (!changed) { try { const r = await sb.from("chat_threads").select("last_at,last_from,guest_seen_at,status").eq("id", id).maybeSingle(); const t = r.data ? [r.data.last_at, r.data.last_from, r.data.guest_seen_at, r.data.status].join("|") : ""; if (r.error || !r.data) changed = true; else { if (sigT && t !== sigT) changed = true; sigT = t; } } catch (e) { changed = true; } }
    if (!changed || CHAT_CUR !== id) return;
    lastFull = Date.now(); const n = sig(); await loadMsgs(); if (CHAT_CUR === id && sig() !== n) drawThread(); const tt = THREADS.find(x => x.id === id); sigT = tt ? [tt.last_at, tt.last_from, tt.guest_seen_at, tt.status].join("|") : "";
  }, 5000);
  document.addEventListener("visibilitychange", () => { if (!document.hidden && CHAT_CUR === id) lastFull = 0; });
}
async function loadMsgs() {
  if (!CHAT_CUR) return;
  const r = await sb.from("chat_messages").select("*").eq("thread_id", CHAT_CUR).order("id");
  if (!r.error) CHAT_MSGS = r.data;
  const t = await sb.from("chat_threads").select("*").eq("id", CHAT_CUR).maybeSingle();
  if (t.data) { const i = THREADS.findIndex(x => x.id === CHAT_CUR); if (i >= 0) THREADS[i] = t.data; else THREADS.unshift(t.data);
    if (chatUnread(t.data)) { THREADS[i >= 0 ? i : 0].admin_seen_at = new Date().toISOString(); sb.from("chat_threads").update({ admin_seen_at: new Date().toISOString() }).eq("id", CHAT_CUR).then(() => {}); } }
  chatCount();
}
// 마무리 인사 기본 문구 (이 브라우저에 저장한 문구가 있으면 그걸 써요)
const CHAT_BYE = {
  ko: "문의해 주셔서 감사합니다 😊\n상담은 여기서 마무리할게요.\n더 궁금한 점이 있으면 언제든 이 창에 다시 남겨 주세요.\n즐거운 베트남 여행 되세요! — 엉클데이",
  en: "Thank you for contacting Uncle Day 😊\nWe'll close this chat for now.\nIf you have any other questions, just send a message here anytime.\nEnjoy your trip in Vietnam!",
  vi: "Cảm ơn bạn đã liên hệ Uncle Day 😊\nCuộc trò chuyện xin tạm kết thúc tại đây.\nNếu còn thắc mắc, bạn cứ nhắn lại vào khung chat này bất cứ lúc nào nhé.\nChúc bạn một ngày tốt lành!" };
function chatByeText(l) { try { const v = localStorage.getItem("ud-chat-bye-" + l); if (v) return v; } catch (e) {} return CHAT_BYE[l] || CHAT_BYE.ko; }
/* ===== 🌐 자동 번역 (채널톡처럼) — Edge Function 'chat-tr' · SQL universe32 =====
   손님 글 → 내가 고른 말로 보여 주기 (한 번 번역하면 저장) · 내 답장 → 손님 말로 바꿔서 보내기 */
const CTR_NAMES = { ko: "한국어", vi: "베트남어", en: "영어", ja: "일본어", zh: "중국어", "zh-TW": "중국어(번체)", ru: "러시아어", fr: "프랑스어", de: "독일어", es: "스페인어", hi: "힌디어", th: "태국어", id: "인도네시아어" };
const CTR = (() => { let v = {}; try { v = JSON.parse(localStorage.getItem("ud-chat-tr") || "{}"); } catch (e) {} return { on: v.on !== false, me: v.me || "", busy: false, fail: "", failCode: "", halt: null }; })();
// 번역 실패 기억: 대화를 다시 받아 와도(30초마다) 지워지지 않아요 — { "글번호|내 말": true } · 실패한 글은 [다시]를 누를 때까지 다시 보내지 않아요 (같은 실패가 30초마다 되풀이돼 돈이 나가는 것 방지)
const CTR_FAIL = new Map();
const ctrFailKey = m => m.id + "|" + CTR.me;
const ctrSave = () => { try { localStorage.setItem("ud-chat-tr", JSON.stringify({ on: CTR.on, me: CTR.me })); } catch (e) {} };
const ctrName = l => CTR_NAMES[l] || (l || "").toUpperCase();
// 손님이 쓰는 말: 마지막 손님 글에서 감지한 말 → 없으면 손님이 보던 사이트 언어
const ctrGuestLang = th => { const g = [...CHAT_MSGS].reverse().find(m => m.sender === "guest" && m.src_lang); return (g && g.src_lang) || th.lang || "ko"; };
async function ctrCall(items) {
  const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SUPA.url}/functions/v1/chat-tr`, { method: "POST", headers: { "Content-Type": "application/json", apikey: SUPA.key, Authorization: "Bearer " + (session ? session.access_token : SUPA.key) }, body: JSON.stringify({ items }) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error || j.ok === false) throw aiErr(j, r.status, "번역 실패 " + r.status);
  return j.items || [];
}
// 아직 내 말로 번역 안 된 손님 글을 모아서 번역 → 저장 → 다시 그리기
async function ctrFill() {
  if (!CTR.on || CTR.busy || CTR.halt || !CHAT_CUR || !CTR.me) return;   // halt = 한도 · 키 오류: 새 글이 와도 [다시]를 누르기 전에는 보내지 않아요
  const need = CHAT_MSGS.filter(m => m.sender === "guest" && !m.deleted_at && !chatAttPh(m) && !(m.tr && m.tr[CTR.me]) && m.src_lang !== CTR.me && !CTR_FAIL.has(ctrFailKey(m))).slice(-20);
  if (!need.length) return;
  CTR.busy = true; const cur = CHAT_CUR;
  try {
    const out = await ctrCall(need.map(m => ({ id: m.id, text: m.body, to: CTR.me })));
    for (const x of out) {
      const m = CHAT_MSGS.find(y => y.id === x.id); if (!m) continue;
      m.src_lang = x.src || m.src_lang; m.tr = { ...(m.tr || {}), [CTR.me]: x.text };
      sb.rpc("admin_chat_tr_save", { mid: m.id, src: x.src || null, lang: CTR.me, txt: x.text }).then(() => {});
    }
    CTR.fail = "";
  } catch (e) {
    CTR.fail = e.message; CTR.failCode = e.code || "";
    need.forEach(m => CTR_FAIL.set(ctrFailKey(m), true));
    if (aiStopCode(e.code)) CTR.halt = { code: e.code, msg: e.message, at: Date.now() };
  }
  CTR.busy = false;
  if (CHAT_CUR === cur) drawThread();
}
// 📎 첨부 (universe40): 비공개 저장소 'chat' → 1시간짜리 주소를 모아서 받아 둬요
let CGAL = [];   // 사진 보기 묶음 (그릴 때마다 새로)
// 한꺼번에 보낸 사진(att.g 같음 · 같은 사람 · 연달아)은 한 칸에 모아요 (카톡처럼)
function chatRows() {   // 사이에 자동 인사 같은 메시지가 끼어도 같은 묶음은 첫 사진 자리에 모아요
  const isImg = m => m.att && m.att.g && (m.deleted_at || /^image\//.test(m.att.m)), key = m => m.sender + "|" + m.att.g + (m.deleted_at ? "|d" : ""), by = {}, out = [];
  CHAT_MSGS.forEach(m => { if (isImg(m)) (by[key(m)] = by[key(m)] || []).push(m); });
  CHAT_MSGS.forEach(m => { if (!isImg(m)) out.push([m]); else if (by[key(m)][0] === m) out.push(by[key(m)]); });
  return out;
}
function chatGridHtml(grp) {
  const us = grp.map(x => CATT[x.att.p] && CATT[x.att.p].u);
  if (us.some(u => !u)) return `<span class="hint">📷 사진 ${grp.length}장 …</span>`;
  const gi = CGAL.push(us) - 1, n = grp.length, cols = n === 2 || n === 4 ? 2 : 3;
  return `<div class="cm-grid" style="--c:${cols}">${us.map((u, k) => `<a href="${esc(u)}" target="_blank" rel="noopener" data-gal="${gi}" data-k="${k}"><img src="${esc(u)}" alt="" loading="lazy"></a>`).join("")}</div>`;
}
// 🖼️ 사진 보기: ‹ › · 키보드 ← → · Esc
function chatGallery(urls, k) {
  let i = k || 0; const z = document.createElement("div"); z.className = "cm-zoom";
  const show = () => { z.innerHTML = `<img src="${esc(urls[i])}" alt="">${urls.length > 1 ? `<button type="button" class="zp">‹</button><button type="button" class="zn">›</button><span class="zc">${i + 1} / ${urls.length}</span>` : ""}<a class="zd" href="${esc(urls[i])}" target="_blank" rel="noopener">원본 새 창</a><button type="button" class="zx">✕</button>`; };
  const go = d => { i = (i + d + urls.length) % urls.length; show(); };
  const close = () => { z.remove(); document.removeEventListener("keydown", key); };
  const key = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
  z.onclick = e => { if (e.target.closest(".zd")) return; if (e.target.closest(".zp")) go(-1); else if (e.target.closest(".zn")) go(1); else if (!e.target.closest("img") || e.target.closest(".zx")) close(); };
  document.addEventListener("keydown", key); show(); document.body.appendChild(z);
}
let CHAT_UP = () => {}, CHAT_STOP = false;   // 지금 열린 대화에 파일 보내기 (drawThread 가 채워요)
const CATT = {};   // 경로 → { u: 주소, x: 만료 시각 }
async function chatAttSign() {
  const need = [...new Set(CHAT_MSGS.filter(m => m.att && m.att.p && !(CATT[m.att.p] && CATT[m.att.p].x > Date.now() + 60000)).map(m => m.att.p))];
  if (!need.length) return false;
  const r = await sb.storage.from("chat").createSignedUrls(need, 3600);
  (r.data || []).forEach(x => { if (x.signedUrl) CATT[x.path] = { u: x.signedUrl, x: Date.now() + 3600e3 }; });
  return true;
}
const chatAttPh = m => m.att && (m.body === "📷" || m.body === "📄 " + m.att.n);
function chatAttHtml(m) {
  const a = m.att; if (!a) return ""; const u = CATT[a.p] && CATT[a.p].u;
  if (!u) return `<span class="hint">📎 ${esc(a.n)} …</span>`;
  if (/^image\//.test(a.m)) return `<a class="cm-img" href="${esc(u)}" target="_blank" rel="noopener" data-gal="${CGAL.push([u]) - 1}" data-k="0"><img src="${esc(u)}" alt="" loading="lazy"${a.w && a.h ? ` width="${a.w}" height="${a.h}"` : ""}></a>`;
  return `<a class="cm-file" href="${esc(u)}" target="_blank" rel="noopener">📄 <b>${esc(a.n)}</b>${a.s ? ` <small>${a.s > 1048576 ? (a.s / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(a.s / 1024)) + "KB"}</small>` : ""} <small>· 열기</small></a>`;
}
// 사진은 올리기 전에 줄이고(긴 쪽 1600px) 위치 정보를 지워요 · GIF · PDF 는 그대로
async function chatShrink(file) {
  if (!/^image\//.test(file.type) || file.type === "image/gif") return { blob: file, name: file.name, type: file.type };
  try {
    const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
    const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), w = Math.round(bm.width * k), h = Math.round(bm.height * k);
    const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(bm, 0, 0, w, h);
    const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
    if (blob) return { blob, w, h, name: (file.name || "photo").replace(/\.[^.]*$/, "") + ".jpg", type: "image/jpeg" };
  } catch (e) {}
  return { blob: file, name: file.name, type: file.type };
}
// 📱 키보드가 올라오면 대화창 높이를 보이는 화면에 맞춰요 (입력창이 가려지지 않게 · 한 번만 연결)
let CHAT_VV = false;
function chatVV() {
  if (CHAT_VV || !window.visualViewport) return; CHAT_VV = true;
  const set = () => { const v = visualViewport, r = document.documentElement.style; r.setProperty("--vvh", Math.round(v.height) + "px"); r.setProperty("--vvt", Math.round(v.offsetTop) + "px"); };
  visualViewport.addEventListener("resize", set); visualViewport.addEventListener("scroll", set); set();
  // 크롬 주소창이 다시 나타나거나 키보드 줄(제안 막대)이 바뀔 때 visualViewport 이벤트가 빠지는 기기가 있어서 (입력줄 아래에 빈 띠가 남음)
  // 창 크기 변경 · 입력 중 0.3초마다도 다시 재요
  window.addEventListener("resize", set); window.addEventListener("orientationchange", () => setTimeout(set, 300));
  setInterval(() => { const m = document.getElementById("chatMain"); if (m && m.classList.contains("kb")) set(); }, 300);
}
// 📱 입력창에 글을 쓰는 동안(키보드가 올라온 동안)은 대화 영역을 가장 넓게: #chatMain 에 .kb 를 붙여 이메일 줄 · 답장 알림 줄을 숨겨요 (CSS · 900px 이하)
//   입력줄의 다른 버튼(⚡ 😊 📎 보내기)으로 포커스가 옮겨 가도 form 안이면 그대로 두고, form 밖으로 나갈 때만 풀어요
(() => {
  const kb = on => { const m = document.getElementById("chatMain"); if (m) m.classList.toggle("kb", on); };
  document.addEventListener("focusin", e => { const t = e.target; if (t && t.classList && t.classList.contains("cm-ta") && matchMedia("(max-width:900px)").matches) { kb(true); if (window.visualViewport) [100, 400, 900].forEach(ms => setTimeout(() => visualViewport.dispatchEvent(new Event("resize")), ms)); } });
  document.addEventListener("focusout", e => { const t = e.target; if (!t || !t.closest || !t.closest(".cm-form")) return; setTimeout(() => { const a = document.activeElement; if (!a || !a.closest || !a.closest(".cm-form")) kb(false); }, 200); });
})();
// 메시지 한 개를 그리기: 손님 글은 번역문(원문 보기), 내 글은 내가 쓴 원문(보낸 번역 보기)
function ctrMsgHtml(m) {
  // 글 안의 https 주소는 눌러서 새 창으로 열려요 (예약확인증 링크 등) · 끝의 문장부호는 주소에서 뺌
  const br = t => esc(t).replace(/(https?:\/\/[^\s<]+)/g, (u) => { const m = u.match(/[.,)!?;:·」』]+$/), tail = m ? m[0] : ""; const h = tail ? u.slice(0, -tail.length) : u; return `<a href="${h}" target="_blank" rel="noopener noreferrer">${h}</a>${tail}`; }).replace(/\n/g, "<br>");
  if (m.sender === "guest") {
    const t = CTR.on && m.tr && m.tr[CTR.me] && m.src_lang !== CTR.me ? m.tr[CTR.me] : null;
    if (!t) return `<span>${br(m.body)}</span>${CTR.on && !m.tr?.[CTR.me] && m.src_lang !== CTR.me && !m._trFail && CTR.busy ? `<small class="cm-tr">🌐 번역 중…</small>` : ""}`;
    return `<span>${br(t)}</span><details class="cm-tr"><summary>🌐 ${esc(ctrName(m.src_lang))} 원문</summary>${br(m.body)}</details>`;
  }
  if (m.orig) return `<span>${br(m.orig)}</span><details class="cm-tr"><summary>🌐 ${esc(ctrName(m.src_lang))}로 보냄</summary>${br(m.body)}</details>`;
  return `<span>${br(m.body)}</span>`;
}
// 답장 칸 안내 문구 (입력칸은 화면 번역이 안 닿아서 여기서 바로 · 현장 영업 베트남어 화면)
function chatPh(th) {
  const vi = typeof IS_FIELD === "function" && IS_FIELD() && typeof ALANG !== "undefined" && ALANG === "vi", g = ctrGuestLang(th);
  if (vi) { const N = l => (typeof ADMIN_VI !== "undefined" && ADMIN_VI[ctrName(l)]) || ctrName(l); return CTR.on && g !== CTR.me ? `Viết bằng ${N(CTR.me)} → tự dịch sang ${N(g)} · Enter để gửi` : "Nhập trả lời · Enter để gửi, Shift+Enter xuống dòng"; }
  return CTR.on && ctrGuestLang(th) !== CTR.me ? `${esc(ctrName(CTR.me))}로 쓰면 ${esc(ctrName(ctrGuestLang(th)))}로 바꿔서 보내요 · Enter 보내기` : "답장 입력 · Enter 보내기, Shift+Enter 줄바꿈";
}
// 답변 안내 이메일: 주소 · 보낸 기록은 관리자 화면에서만 (chat_email_admin 은 직원만 · 손님 화면 · 슬랙에는 주소가 안 가요)
// 등록 · 해지는 관리자(full)만 (universe142) · 손님이 대화에서 직접 알려 준 주소만 · 주소 두 번 · 확인 체크 · 문의기록 연락처는 제안만
const CHAT_EM = {};
const EM_RE = /[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]+/;
const EM_TYPO = { "gamil.com": "gmail.com", "gmial.com": "gmail.com", "gmai.com": "gmail.com", "gmail.co": "gmail.com", "naver.co": "naver.com", "naver.con": "naver.com", "nave.com": "naver.com", "hotmial.com": "hotmail.com", "yaho.com": "yahoo.com", "yahoo.co": "yahoo.com", "daum.com": "daum.net" };
function emFull() { return !(typeof IS_FIELD === "function" && IS_FIELD()); }
async function emSuggest(th) {   // 문의기록 · 대화에 적힌 연락처 중 이메일 모양만 (제안용 · 자동 입력 안 함)
  const list = [];
  const add = v => { const m = EM_RE.exec(String(v || "")); if (m && !list.includes(m[0].toLowerCase())) list.push(m[0].toLowerCase()); };
  add(th.contact);
  try { const r = await sb.from("chat_notes").select("contact").eq("thread_id", th.id).maybeSingle(); if (r.data) add(r.data.contact); } catch (e) {}
  return list.slice(0, 2);
}
function emDialog(th, cur, pre) {
  if (document.querySelector(".em-dlg")) return;
  const d = document.createElement("div"); d.className = "overlay center em-dlg"; d.style.zIndex = 200;
  const lg0 = (cur && cur.lang) || th.lang || "ko";
  d.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 32px))"><h2>📧 ${cur ? "이메일 변경" : "이메일 등록"}</h2>
    <p class="hint" style="margin:0 0 10px">손님이 <b>대화에서 직접 알려 준 주소</b>만 등록해 주세요. 이 대화에 내가 쓴 답변이 손님이 읽지 않았을 때 <b>그대로</b> 메일로 가요 (3분 뒤 · 하루 5통까지 · 메일마다 수신 거부 링크).</p>
    <label class="fld">이메일<input type="email" id="emA" autocomplete="off" inputmode="email" style="width:100%"></label>
    <label class="fld">이메일 한 번 더<input type="email" id="emB" autocomplete="off" inputmode="email" style="width:100%"></label>
    <div class="hint" id="emWarn" style="color:#b3261e;min-height:18px"></div>
    <label class="fld">메일 언어<select id="emL" style="width:100%"><option value="ko">한국어</option><option value="en">English</option><option value="vi">Tiếng Việt</option><option value="ja">日本語</option><option value="zh">中文</option><option value="zh-TW">繁體中文</option><option value="ru">Русский</option><option value="fr">Français</option><option value="de">Deutsch</option><option value="es">Español</option><option value="th">ไทย</option><option value="id">Indonesia</option><option value="hi">हिन्दी</option></select></label>
    <label style="display:flex;gap:8px;align-items:flex-start;margin:10px 0 6px;font-size:14px;line-height:1.5"><input type="checkbox" id="emC" style="margin-top:4px;width:20px;height:20px;flex:none"><span>손님이 대화에서 직접 알려 준 주소이고, 답변 안내 메일을 받기로 확인했어요</span></label>
    <label style="display:flex;gap:8px;align-items:flex-start;margin:0 0 6px;font-size:13.5px;line-height:1.5"><input type="checkbox" id="emBk" checked style="margin-top:3px;width:18px;height:18px;flex:none"><span id="emBkT">등록하고 읽지 않은 답변도 한 번 보내기 <b id="emBkN" class="hint"></b></span></label>
    <div class="hint" id="emMsg" style="min-height:18px"></div>
    <div class="btns"><button class="btn main" id="emOk" type="button">등록</button><button class="btn" data-no type="button">닫기</button></div></div>`;
  document.body.appendChild(d);
  const q = x => d.querySelector(x), close = () => d.remove();
  q("#emL").value = [...q("#emL").options].some(o => o.value === lg0) ? lg0 : "ko";
  if (pre) q("#emA").value = pre;
  d.addEventListener("click", e => { if (e.target === d || e.target.hasAttribute("data-no")) close(); });
  d.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  setTimeout(() => (pre ? q("#emB") : q("#emA")).focus(), 30);
  sb.rpc("chat_email_backlog", { thread: th.id }).then(r => {
    const n = typeof r.data === "number" ? r.data : 0;
    q("#emBkN").textContent = r.error ? "" : `(읽지 않은 답변 ${n}개 · 3일 안)`;
    if (!r.error && n === 0) q("#emBkT").parentElement.style.display = "none";
  }).catch(() => {});
  const chk = () => {
    const a = q("#emA").value.trim().toLowerCase(), dom = a.split("@")[1] || "";
    q("#emWarn").textContent = EM_TYPO[dom] ? `혹시 ${a.split("@")[0]}@${EM_TYPO[dom]} 아닌가요? 주소를 다시 확인해 주세요.` : "";
  };
  q("#emA").addEventListener("input", chk);
  q("#emOk").onclick = async () => {
    const a = q("#emA").value.trim(), b = q("#emB").value.trim(), m = q("#emMsg");
    m.style.color = "#b3261e";
    if (!EM_RE.test(a) || a.length > 254) { m.textContent = "이메일 주소를 확인해 주세요."; return; }
    if (a.toLowerCase() !== b.toLowerCase()) { m.textContent = "두 번 입력한 주소가 달라요."; return; }
    if (!q("#emC").checked) { m.textContent = "손님이 직접 알려 준 주소인지 확인 체크가 필요해요."; return; }
    q("#emOk").disabled = true; m.style.color = ""; m.textContent = "등록하는 중…";
    const r = await sb.rpc("chat_email_admin_set", { thread: th.id, em: a, em2: b, lg: q("#emL").value, consent: true, send_backlog: q("#emBk").checked });
    if (r.error) { q("#emOk").disabled = false; m.style.color = "#b3261e"; m.textContent = /function|schema cache/i.test(r.error.message || "") ? "universe142 SQL 실행이 필요해요." : (r.error.message || "등록하지 못했어요"); return; }
    delete CHAT_EM[th.id]; close(); toast("이메일을 등록했어요"); chatEmailLine(document.querySelector(".chat-main") || document.body, th, true);
  };
}
function emClearDialog(th) {
  if (document.querySelector(".em-dlg")) return;
  const d = document.createElement("div"); d.className = "overlay center em-dlg"; d.style.zIndex = 200;
  d.innerHTML = `<div class="modal" style="width:min(480px,calc(100% - 32px))"><h2>📧 이메일 해지</h2>
    <p class="hint" style="margin:0 0 10px">이 대화로는 더 이상 답변 안내 메일이 가지 않아요.</p>
    <label style="display:flex;gap:8px;align-items:flex-start;margin:6px 0;font-size:14px;line-height:1.5"><input type="checkbox" id="emO" style="margin-top:4px;width:20px;height:20px;flex:none"><span>손님이 더 받지 않겠다고 했어요 <span class="hint">(같은 주소는 다시 등록할 수 없어요 · 주소 원문은 남기지 않아요)</span></span></label>
    <div class="hint" id="emMsg" style="min-height:18px"></div>
    <div class="btns"><button class="btn main" id="emOk" type="button">해지</button><button class="btn" data-no type="button">닫기</button></div></div>`;
  document.body.appendChild(d);
  const close = () => d.remove();
  d.addEventListener("click", e => { if (e.target === d || e.target.hasAttribute("data-no")) close(); });
  d.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  d.querySelector("#emOk").onclick = async () => {
    const btn = d.querySelector("#emOk"), m = d.querySelector("#emMsg"); btn.disabled = true;
    const r = await sb.rpc("chat_email_admin_clear", { thread: th.id, optout: d.querySelector("#emO").checked });
    if (r.error) { btn.disabled = false; m.style.color = "#b3261e"; m.textContent = r.error.message || "해지하지 못했어요"; return; }
    delete CHAT_EM[th.id]; close(); toast("이메일을 해지했어요"); chatEmailLine(document.querySelector(".chat-main") || document.body, th, true);
  };
}
async function chatEmailLine(box, th, force) {
  const bar = box.querySelector(".cm-trbar"); if (!bar) return;
  const full = emFull();
  const paint = (d, sug) => {
    const old = box.querySelector(".cm-em"); if (old) old.remove();
    const fm = x => x ? new Date(x).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "";
    const el = document.createElement("div"); el.className = "cm-em";
    if (!d) {
      if (!full) return;
      const sg = (sug || []).map(a => `<button type="button" class="btn sm" data-emsug="${esc(a)}">💡 문의기록의 ${esc(a)} · 이 주소로 등록</button>`).join(" ");
      el.innerHTML = `📧 <b>이메일 없음</b> <button type="button" class="btn sm" data-emreg>＋ 이메일 등록</button> ${sg}`;
    } else {
      const lg = (d.log || []).map(l => `${fm(l.at)} · ${l.n}건 · ${esc(l.status)}`).join("<br>");
      const hs = (d.hist || []).map(h => `${fm(h.at)} · ${esc(h.actor)} · ${({ register: "등록", change: "변경", clear: "해지", unsub: "수신 거부" })[h.action] || esc(h.action)}${h.note ? " · " + esc(h.note) : ""}`).join("<br>");
      const adm = d.src === "admin" ? ` <span class="hint" style="background:#fff0d6;border-radius:6px;padding:1px 6px">관리자 등록${d.added_by ? " · " + esc(d.added_by) : ""}${d.added_at ? " · " + esc(fm(d.added_at)) : ""}</span>` : "";
      el.innerHTML = `📧 <b>이메일 있음</b>${adm} <span class="hint">${esc(d.email)} · 보낸 안내 ${d.sent_count || 0}번${d.last_sent_at ? " (마지막 " + esc(fm(d.last_sent_at)) + ")" : ""}</span>${full ? ` <button type="button" class="btn sm" data-emchg>변경</button> <button type="button" class="btn sm" data-emclr>해지</button>` : ""}${lg ? `<details><summary>보낸 기록</summary><div class="hint">${lg}</div></details>` : ""}${hs ? `<details><summary>등록 이력</summary><div class="hint">${hs}</div></details>` : ""}`;
    }
    bar.after(el);
    const rg = el.querySelector("[data-emreg]"); if (rg) rg.onclick = () => emDialog(th, null, "");
    el.querySelectorAll("[data-emsug]").forEach(b => b.onclick = () => emDialog(th, null, b.getAttribute("data-emsug")));
    const ch = el.querySelector("[data-emchg]"); if (ch) ch.onclick = () => emDialog(th, d, "");
    const cl = el.querySelector("[data-emclr]"); if (cl) cl.onclick = () => emClearDialog(th);
  };
  if (th.id in CHAT_EM && !force) paint(CHAT_EM[th.id], CHAT_EM[th.id + ":sug"]);
  try {
    const r = await sb.rpc("chat_email_admin", { thread: th.id });
    if (r.error) return;   // universe119 실행 전에는 조용히 건너뛰어요
    CHAT_EM[th.id] = r.data || null;
    CHAT_EM[th.id + ":sug"] = !r.data && full ? await emSuggest(th) : [];
    if (CHAT_CUR === th.id) paint(CHAT_EM[th.id], CHAT_EM[th.id + ":sug"]);
  } catch (e) {}
}
function drawThread() {
  // 내가 볼 말: 고른 적 없으면 현장 영업(베트남어 화면)은 베트남어, 나머지는 한국어
  if (!CTR.me) CTR.me = typeof IS_FIELD === "function" && IS_FIELD() && typeof ALANG !== "undefined" && ALANG === "vi" ? "vi" : "ko";
  const box = $("chatMain"), th = THREADS.find(x => x.id === CHAT_CUR); if (!box || !th) return;
  const b = th.booking_id && BOOKINGS.find(x => x.id === th.booking_id), phone = chatPhone(th.contact || (b && b.contact));
  const lastAdmin = [...CHAT_MSGS].reverse().find(m => m.sender === "admin");
  const read = lastAdmin && th.guest_seen_at && th.guest_seen_at >= lastAdmin.created_at;
  const rrows = (CGAL = [], chatRows()), rdi = chatReadInfo(th, rrows);
  const typed = box.querySelector("textarea") ? box.querySelector("textarea").value : "";
  box.innerHTML = `<div class="cm-head"><button class="btn sm cm-back" type="button">‹ 목록</button>
      <div><b>${esc(chatName(th))}</b>${chatTag(th)} <span class="hint">${esc(th.contact || "")}${th.lang ? ` · ${{ ko: "한국어", en: "영어", vi: "베트남어" }[th.lang] || th.lang}` : ""}</span><span class="m-only cm-mini"><i class="cm-chip ${th.status === "open" ? "on" : ""}">${th.status === "open" ? "진행 중" : "종료"}</i>${th.shop_id && th.shop_id !== "-" && shopById(th.shop_id) ? " 🏪 " + esc(shopById(th.shop_id).name.ko || shopById(th.shop_id).name.en) : ""}</span></div>
      <button type="button" class="tgl m-only cm-trm ${CTR.on ? "on" : ""}" data-ctr="on" title="자동 번역 켜기 · 끄기">🌐 번역 ${CTR.on ? "✓" : "✕"}</button><button type="button" class="btn sm m-only cm-infotg" data-info aria-expanded="false">정보 ▾</button>
      <div class="cm-info"><div class="m-only cm-ct">📞 ${esc(th.contact || "연락처 없음")}${th.lang ? ` · ${{ ko: "한국어", en: "영어", vi: "베트남어" }[th.lang] || th.lang}` : ""}</div>${chatSrcHtml(th.page, th)}
      <label class="m-only cm-me"><span>내가 볼 말</span><select data-ctr="me">${["ko", "vi", "en"].map(l => `<option value="${l}" ${CTR.me === l ? "selected" : ""}>${ctrName(l)}</option>`).join("")}</select></label>
      <div class="cm-acts">${(() => { const au = (b && b.shop_id) || (typeof inqShops === "function" ? inqShops(th.page)[0] : ""), nm = id => { const x = shopById(id); return x ? (x.name.ko || x.name.en) : id; };
        const k = th.kind && typeof INQ_KIND !== "undefined" ? INQ_KIND[th.kind] + " · " : "";
        return `<button type="button" class="cm-shop${th.shop_id || th.kind ? " set" : ""}" data-cshop title="문의 종류 · 업체 · 나라 정리 (문의 기록에 쌓여요)">${esc(k)}${th.shop_id === "-" ? "📝 일반 문의" : th.shop_id ? "🏪 " + esc(nm(th.shop_id)) : au ? "🏪 자동: " + esc(nm(au)) : "🏪 문의 업체 고르기"} ▾</button>`; })()}
        ${b ? `<button class="btn sm" data-bk="${b.id}">📅 ${esc(b.code)}</button>` : ""}
        ${typeof IS_FIELD === "function" && IS_FIELD() ? "" : `<button type="button" class="btn sm" data-crm>👤 예약관련고객으로 반영</button><button type="button" class="btn sm" data-bklink title="직원이 따로 만든 예약을 예약 번호로 이 채팅 손님과 묶어요">🔗 예약 번호로 연결</button>`}
        <button class="btn sm" data-st>${th.status === "open" ? "✓ 대화 끝내기" : "다시 열기"}</button></div></div></div>
    <div class="cm-trbar">🌐 <b>자동 번역</b> <button type="button" class="tgl ${CTR.on ? "on" : ""}" data-ctr="on">${CTR.on ? "켜짐" : "꺼짐"}</button>
      <span>내가 볼 말</span><select data-ctr="me">${["ko", "vi", "en"].map(l => `<option value="${l}" ${CTR.me === l ? "selected" : ""}>${ctrName(l)}</option>`).join("")}</select>
      <span class="hint">손님 말: <b>${esc(ctrName(ctrGuestLang(th)))}</b>${CTR.on && ctrGuestLang(th) !== CTR.me ? ` · 내 답장은 ${esc(ctrName(ctrGuestLang(th)))}로 바꿔서 보내요` : ""}</span>
      ${CTR.halt ? `<span class="cm-trerr">번역이 멈춰 있어요: ${esc(CTR.halt.msg)} <button type="button" class="btn sm" data-ctr="retry">다시</button></span>` : CTR.fail ? `<span class="cm-trerr">번역이 안 돼요: ${esc(CTR.fail)} <button type="button" class="btn sm" data-ctr="retry">다시</button></span>` : ""}</div>
    <div class="cm-list">${rrows.map((grp, ri) => { const m = grp[0], z = grp[grp.length - 1], pre = rdi.div === ri ? `<div class="cm-rdline"><span>여기까지 읽음</span></div>` : "";
      if (m.deleted_at) return pre + `<div class="cm ${m.sender === "admin" ? "us" : "them"}"><span class="cm-del">🚫 ${m.sender === "admin" ? "보내기 취소한 메시지" : "손님이 보내기 취소한 메시지"}</span><time>${m.sender === "admin" ? esc(m.author || "") + " · " : ""}${esc(dt(m.created_at))}</time></div>`;
      const un = m.sender === "admin" && Date.now() - Date.parse(z.created_at) < 24 * 3600e3 ? `<button type="button" class="cm-un" data-un="${m.id}">보내기 취소</button> · ` : "";
      return pre + `<div class="cm ${m.sender === "admin" ? "us" : "them"}">${grp.length > 1 ? chatGridHtml(grp) : chatAttHtml(m)}${chatAttPh(m) ? "" : ctrMsgHtml(m)}<time>${un}${m.sender === "admin" ? esc(m.author || "") + " · " : ""}${grp.length > 1 ? "📷 " + grp.length + "장 · " : ""}${esc(dt(z.created_at))}</time></div>${rdi.mark.has(ri) ? chatRdHtml(th, z) : ""}`; }).join("")}
      ${lastAdmin ? `<div class="cm-rdhelp">읽음은 손님이 채팅창을 열어 본 기준이에요. 휴대폰이나 카톡 알림만 보고 창을 열지 않으면 '안 읽음'으로 남아요.</div>` : ""}</div>
    <form class="cm-form"><button type="button" class="btn cm-att" title="사진 · PDF 보내기 (10MB까지)">📎</button><input type="file" class="cm-fi" accept="image/*,application/pdf" multiple hidden><textarea rows="2" class="cm-ta" placeholder="${chatPh(th)}">${esc(typed)}</textarea><button class="btn main">보내기</button></form>
    ${lastAdmin && !read ? `<div class="cm-ping"><button type="button" class="btn sm m-only cm-pingtg" data-pingtg>📨 답장 알림 ▾</button><span>손님이 사이트를 닫았으면 답장을 못 봐요 →</span>
      ${phone ? `<button class="btn sm" data-ping="sms">📱 답장 알림 문자 (${esc(phone)})</button>` : ""}<button class="btn sm" data-ping="copy">📋 알림 메시지 복사 (카톡 등)</button></div>` : ""}`;
  const list = box.querySelector(".cm-list"); list.scrollTop = list.scrollHeight;
  if (matchMedia("(max-width:900px)").matches) { const pg = box.querySelector(".cm-ping"), inf = box.querySelector(".cm-info"); if (pg && inf) inf.appendChild(pg); }   // 📱 답장 알림 줄은 입력줄 아래가 아니라 [정보 ▾] 안으로
  chatEmailLine(box, th);
  { const d = box.querySelector("details.ch-src"); if (d) d.ontoggle = () => { CH_SRC_OPEN = d.open; }; }
  { const cr = box.querySelector("[data-crm]"); if (cr) cr.onclick = () => crmReflect({ threadId: th.id }); }
  { const bl = box.querySelector("[data-bklink]"); if (bl) bl.onclick = () => bkLinkBox(th); }
  { const cs = box.querySelector("[data-cshop]"); if (cs) cs.onclick = () => { const g0 = CHAT_MSGS.find(m => m.sender === "guest"); inqSetChat(th, g0 ? g0.body : th.last_body, b); }; }
  box.querySelector(".cm-back").onclick = () => { CHAT_CUR = null; clearInterval(CHAT_TIMER); drawChat(); NAV_QUIET = true; navSync(); NAV_QUIET = false; };
  const bk = box.querySelector("[data-bk]"); if (bk) bk.onclick = () => openBooking(bk.dataset.bk);
  const setSt = async st => { const r = await sb.from("chat_threads").update({ status: st }).eq("id", th.id); if (r.error) { dbErr(r.error, "상태 변경"); return false; } th.status = st; return true; };
  box.querySelector("[data-st]").onclick = async () => {
    if (th.status !== "open") { if (await setSt("open")) { toast("대화를 다시 열었어요 · 진행 중으로 옮겼어요"); drawChat(); } return; }
    // ✓ 대화 끝내기 → 손님 언어로 된 마무리 인사를 보여 주고, 고쳐서 보내고 끝내거나 그냥 끝내요
    if (box.querySelector(".cm-bye")) return;
    const L = ["ko", "en", "vi"].includes(th.lang) ? th.lang : "ko";
    const bye = document.createElement("div"); bye.className = "cm-bye";
    bye.innerHTML = `<b>👋 마무리 인사 <span class="hint">${{ ko: "한국어", en: "영어", vi: "베트남어" }[L]} · 손님이 다시 메시지를 보내면 대화가 자동으로 다시 열려요</span></b>
      <div class="cm-bye-l">${["ko", "en", "vi"].map(k => `<button type="button" class="${k === L ? "on" : ""}" data-bl="${k}">${{ ko: "한국어", en: "English", vi: "Tiếng Việt" }[k]}</button>`).join("")}</div>
      <textarea rows="5">${esc(chatByeText(L))}</textarea>
      <label class="cm-bye-k"><input type="checkbox"> 이 문구를 이 언어 기본 인사로 저장 (이 브라우저)</label>
      <div class="cm-bye-a"><button class="btn sm main" data-bye="send">보내고 끝내기</button><button class="btn sm" data-bye="close">인사 없이 끝내기</button><button class="btn sm" data-bye="cancel">취소</button></div>`;
    box.querySelector(".cm-head").after(bye);
    const ta2 = bye.querySelector("textarea"); let cur = L; ta2.focus();
    bye.querySelectorAll("[data-bl]").forEach(x => x.onclick = () => { cur = x.dataset.bl; ta2.value = chatByeText(cur); bye.querySelectorAll("[data-bl]").forEach(y => y.classList.toggle("on", y === x)); });
    bye.querySelector("[data-bye=cancel]").onclick = () => bye.remove();
    bye.querySelector("[data-bye=close]").onclick = async () => { if (await setSt("closed")) { toast("대화를 끝냈어요 · 종료로 옮겼어요"); drawChat(); } };
    bye.querySelector("[data-bye=send]").onclick = async e => {
      const v = ta2.value.trim(); if (!v) { toast("인사 문구를 적어 주세요"); return; }
      e.target.disabled = true;
      if (bye.querySelector(".cm-bye-k input").checked) { try { localStorage.setItem("ud-chat-bye-" + cur, v); } catch (er) {} }
      const r = await sb.rpc("chat_reply", { thread: th.id, body: v });   // 답장을 보내면 대화가 열린 상태가 되니, 보낸 뒤에 끝내요
      if (r.error) { e.target.disabled = false; dbErr(r.error, "마무리 인사"); return; }
      await setSt("closed"); toast("👋 인사를 보내고 대화를 끝냈어요 · 종료로 옮겼어요"); await loadMsgs(); drawChat();
    };
  };
  const f = box.querySelector(".cm-form"), ta = f.querySelector("textarea");
  if (typeof udMacroAttach === "function") udMacroAttach(box, th, ta, f);   // ⚡ 단축 답변 · 😊 이모티콘 (admin-macro.js)
  ta.onkeydown = e => { if (typeof udMacroKey === "function" && udMacroKey(e)) return; if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
  // 📎 사진 · PDF 보내기 → 저장소 chat/a/… 에 올리고 chat_reply_att
  const fi = f.querySelector(".cm-fi"); f.querySelector(".cm-att").onclick = () => { if (f.dataset.busy) { CHAT_STOP = true; toast("남은 파일은 보내지 않을게요"); } else fi.click(); };   // 보내는 중에 누르면 취소
  fi.onchange = () => { const fl = [...(fi.files || [])]; fi.value = ""; if (fl.length) CHAT_UP(fl); };
  ta.addEventListener("paste", e => { const fl = [...((e.clipboardData && e.clipboardData.files) || [])]; if (fl.length) { e.preventDefault(); CHAT_UP(fl); } });   // 붙여넣기(Ctrl+V)
  // 끌어다 놓기: 대화 화면 위에 사진 · PDF 를 놓으면 바로 보내요 (한 번만 연결)
  if (!box.dataset.drop) { box.dataset.drop = "1";
    box.addEventListener("dragover", e => { if ([...((e.dataTransfer && e.dataTransfer.types) || [])].includes("Files")) { e.preventDefault(); box.classList.add("cm-drop"); } });
    box.addEventListener("dragleave", e => { if (!box.contains(e.relatedTarget)) box.classList.remove("cm-drop"); });
    box.addEventListener("drop", e => { const fl = [...((e.dataTransfer && e.dataTransfer.files) || [])]; box.classList.remove("cm-drop"); if (fl.length && CHAT_CUR) { e.preventDefault(); CHAT_UP(fl); } }); }
  // 여러 장 한꺼번에 (최대 10개) · 사진 2장 이상이면 한 묶음(g) → 손님 화면에서도 카톡처럼 모아서 보여요
  CHAT_UP = async list => {
    if (f.dataset.busy) return;
    let files = list.filter(x => /^image\//.test(x.type) || x.type === "application/pdf");
    if (!files.length) { toast("사진이나 PDF만 보낼 수 있어요"); return; }
    if (files.length > 10) { toast("한 번에 10개까지 보낼 수 있어요. 앞의 10개만 보낼게요.", 3500); files = files.slice(0, 10); }
    const imgs = files.filter(x => /^image\//.test(x.type)).length;
    const grp = imgs > 1 ? [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, "0")).join("") : null;
    f.dataset.busy = "1"; const ab = f.querySelector(".cm-att"); ab.title = "누르면 보내기 취소"; let ok = 0; CHAT_STOP = false;
    for (let k = 0; k < files.length; k++) {
      if (CHAT_STOP) break;
      const file = files[k]; ab.textContent = files.length > 1 ? `${k + 1}/${files.length} ✕` : "⏳ ✕";
      try {
        const x = await chatShrink(file);
        if (x.blob.size > 10 * 1048576) throw new Error("파일이 너무 커요 (10MB까지)");
        const ext = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif", "application/pdf": "pdf" }[x.type];
        if (!ext) throw new Error("사진(jpg · png · webp · gif)이나 PDF만 보낼 수 있어요");
        const rnd = [...crypto.getRandomValues(new Uint8Array(16))].map(b => b.toString(16).padStart(2, "0")).join("");
        const base = (x.name || "file").replace(/\.[^.]*$/, "").normalize("NFKD").replace(/[^A-Za-z0-9_-]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 60) || "file";
        const path = `a/${rnd}/${base}.${ext}`;
        const up = await sb.storage.from("chat").upload(path, x.blob, { contentType: x.type, upsert: false });
        if (up.error) throw new Error(up.error.message);
        const r = await sb.rpc("chat_reply_att", { thread: th.id, att: { p: path, n: (x.name || file.name || "file").slice(0, 120), m: x.type, s: x.blob.size, w: x.w || null, h: x.h || null, g: grp && /^image\//.test(x.type) ? grp : null }, body: null });
        if (r.error) { await sb.storage.from("chat").remove([path]); throw new Error(r.error.message); }
        ok++;
      } catch (er) { toast(`${file.name}: 보내지 못했어요 — ${er.message}`, 4000); }
    }
    delete f.dataset.busy; if (ok) { await loadMsgs(); drawChat(); }
    const ab2 = $("chatMain") && $("chatMain").querySelector(".cm-att"); if (ab2) { ab2.disabled = false; ab2.textContent = "📎"; }
  };
  box.querySelectorAll("[data-gal]").forEach(x => x.onclick = e => { e.preventDefault(); chatGallery(CGAL[+x.dataset.gal], +x.dataset.k); });
  // 🚫 보내기 취소 (내가 보낸 지 24시간 안 · universe41): 손님 화면에서도 '삭제된 메시지' 로 바뀌고 파일도 지워요
  box.querySelectorAll("[data-un]").forEach(x => x.onclick = () => confirmBox("이 메시지를 지울까요?", async () => {
    const r = await sb.rpc("chat_unsend_admin", { mid: +x.dataset.un });
    if (r.error) return dbErr(r.error, "보내기 취소");
    if ((r.data || []).length) await sb.storage.from("chat").remove(r.data);
    toast("지웠어요"); await loadMsgs(); drawChat();
  }, "손님 화면에서도 '삭제된 메시지'로 바뀌고, 사진 · 파일도 지워져요. 이미 간 슬랙 알림은 그대로예요.", "지우기"));
  f.onsubmit = async e => {
    // 번역 · 보내는 중에 Enter 를 여러 번 눌러도 한 번만 보내요
    e.preventDefault(); if (f.dataset.busy) return; const v = ta.value.trim(); if (!v) return;
    f.dataset.busy = "1"; ta.readOnly = true; f.querySelector("button.main").disabled = true;
    try { await chatSendNow(v); } finally { delete f.dataset.busy; ta.readOnly = false; const b2 = f.querySelector("button.main"); if (b2) b2.disabled = false; }
  };
  const chatSendNow = async v => {
    const to = ctrGuestLang(th); let r;
    if (CTR.on && to && to !== CTR.me) {
      // 내 말 → 손님 말로 바꿔서 보내요 (실패하면 원문으로 보낼지 물어봐요)
      f.querySelector("button.main").textContent = "번역 중…";
      let t = null;
      if (CTR.halt) { CTR.fail = CTR.halt.msg; CTR.failCode = CTR.halt.code; }   // 한도 · 키 오류로 멈춰 있으면 번역을 보내지 않고 바로 안내해요 (돈이 나가는 호출 없음)
      else try { const o = await ctrCall([{ text: v, to }]); t = o[0] && o[0].text; CTR.failCode = ""; } catch (er) { CTR.fail = er.message; CTR.failCode = er.code || ""; if (aiStopCode(er.code)) CTR.halt = { code: er.code, msg: er.message, at: Date.now() }; }
      f.querySelector("button.main").textContent = "보내기";
      if (!t) {
        f.querySelector("button.main").disabled = false;
        const sendRaw = async () => { const r2 = await sb.rpc("chat_reply", { thread: th.id, body: v }); if (r2.error) return dbErr(r2.error, "답장"); ta.value = ""; await loadMsgs(); drawChat(); };
        // 번역 서비스가 막힌 경우(한도 · 키 · 혼잡 · 속도 제한)는 쓴 그대로 나가면 손님이 읽지 못해요 → 더 강한 안내 + [취소]가 먼저
        if (["api_limit", "api_key", "rate", "busy"].includes(CTR.failCode) && to !== CTR.me) {
          confirmBox("번역 없이 보내면 손님이 읽지 못하는 말로 갈 수 있어요", sendRaw, `${CTR.fail || "번역 서비스에 문제가 있어요"} · 손님은 ${ctrName(to)}를 쓰는데, 지금 쓴 글이 그대로 나가요. 그래도 보낼까요?`, "그대로 보내기", true, true);
        } else confirmBox(`번역이 안 됐어요 (${CTR.fail || "?"}). 쓴 그대로 보낼까요?`, sendRaw, "", "그대로 보내기");
        return;
      }
      r = await sb.rpc("chat_reply_tr", { thread: th.id, body: t, orig: v, orig_lang: CTR.me, to_lang: to });
    } else r = await sb.rpc("chat_reply", { thread: th.id, body: v });
    f.querySelector("button.main").disabled = false;
    if (r.error) { dbErr(r.error, "답장"); return; }
    ta.value = ""; await loadMsgs(); drawChat(); const nt = $("chatMain") && $("chatMain").querySelector("textarea"); if (nt) nt.focus();
  };
  box.querySelectorAll("[data-ping]").forEach(x => x.onclick = async () => {
    const msg = chatPingMsg(th, await chatLink(th));
    await copy(msg, x.dataset.ping === "sms" ? "알림 메시지를 복사했어요. 문자 앱이 열리면 보내세요." : "알림 메시지를 복사했어요. 손님 카톡·잘로 등에 붙여넣어 보내세요.");
    if (x.dataset.ping === "sms") location.href = `sms:${phone}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(msg)}`;
  });
  box.querySelectorAll('[data-ctr="on"]').forEach(x => x.onclick = () => { CTR.on = !CTR.on; CTR.fail = ""; ctrSave(); drawThread(); });   // 끄고 켜도 한도 · 키 멈춤(halt)은 풀리지 않아요
  box.querySelectorAll('[data-ctr="me"]').forEach(x => x.onchange = e => { CTR.me = e.target.value; CTR.fail = ""; ctrSave(); drawThread(); });
  const rt = box.querySelector('[data-ctr="retry"]'); if (rt) rt.onclick = () => { CTR.fail = ""; CTR.failCode = ""; CTR.halt = null; CTR_FAIL.clear(); drawThread(); };
  // 📱 휴대폰(900px 이하): [정보 ▾] 로 위쪽 정보 · 버튼 펼치기 · 답장 알림 줄 펼치기 · 입력창은 한 줄에서 4줄까지
  { const hd = box.querySelector(".cm-head"), it = box.querySelector("[data-info]"), setInfo = o => { CM_INFO_OPEN = o; hd.classList.toggle("info-open", o); it.textContent = o ? "정보 ▴" : "정보 ▾"; it.setAttribute("aria-expanded", String(o)); };
    setInfo(CM_INFO_OPEN); it.onclick = () => setInfo(!CM_INFO_OPEN);
    const pt = box.querySelector("[data-pingtg]"); if (pt) pt.onclick = () => { const o = pt.parentNode.classList.toggle("open"); pt.textContent = o ? "📨 답장 알림 ▴" : "📨 답장 알림 ▾"; };
    const grow = () => { if (innerWidth > 900) { ta.rows = 2; ta.style.height = ""; return; } ta.rows = 1; ta.style.height = "auto"; const lh = parseFloat(getComputedStyle(ta).lineHeight) || 22, one = lh + 16; ta.style.height = (ta.value ? Math.min(Math.max(ta.scrollHeight, one), lh * 4 + 16) : one) + "px"; };   // 비었을 때는 안내 글(placeholder)이 길어도 한 줄
    ta.addEventListener("input", grow); grow(); chatVV(); }
  if (innerWidth > 900 && !typed) ta.focus();
  ctrFill();
  chatAttSign().then(ch => { if (ch && CHAT_CUR === th.id) drawThread(); }).catch(() => {});
}
// 15초마다 새 채팅 확인 (탭이 아니어도 숫자·알림)
setInterval(async () => {
  if (typeof sb === "undefined" || document.hidden || !ME || !ME.id) return;
  const before = new Set(THREADS.filter(chatUnread).map(x => x.id + x.last_at));
  // 가벼운 확인: 대화 번호 · 마지막 시각 · 읽은 시각만 받아 달라졌을 때만 전체를 다시 받아요 (15초마다 300줄 전체 + 이름 조회를 받던 것)
  try {
    const sg = await sb.from("chat_threads").select("id,last_at,last_from,guest_seen_at,admin_seen_at,status").order("last_at", { ascending: false }).limit(300);
    if (!sg.error && sg.data) { const k = JSON.stringify(sg.data); if (k === CHAT_SIG && Date.now() - CHAT_FULL_AT < 300000) return; CHAT_SIG = k; }
    CHAT_FULL_AT = Date.now(); await loadThreads();
  } catch (e) { return; }
  const fresh = THREADS.filter(chatUnread).filter(x => !before.has(x.id + x.last_at));
  chatCount();
  if (fresh.length && before.size + fresh.length > 0) toast(`💬 새 채팅: ${chatName(fresh[0])} — ${String(fresh[0].last_body || "").slice(0, 30)}`, 5000);
  if (TAB === "chat" && !CHAT_CUR) drawChat();
}, 15000);

// 🤖 손님이 채팅을 걸면 바로 나가는 자동 인사 (universe35 · settings 'chat_greet') — 손님 언어로 나가요
const GREET_LANGS = [["ko", "한국어"], ["en", "English"], ["vi", "Tiếng Việt"], ["ja", "日本語"], ["zh", "简体中文"], ["zh-TW", "繁體中文"], ["ru", "Русский"], ["fr", "Français"], ["de", "Deutsch"], ["es", "Español"], ["hi", "हिन्दी"], ["th", "ไทย"], ["id", "Indonesia"]];
async function openGreet() {
  const r = await sb.from("settings").select("value").eq("key", "chat_greet").maybeSingle();
  if (r.error || !r.data) { toast("자동 인사를 쓰려면 Supabase에서 supabase/universe35.sql을 먼저 실행해 주세요"); return; }
  const G = JSON.parse(JSON.stringify(r.data.value)); G.day = G.day || {}; G.night = G.night || {};
  let cur = "ko";
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(720px,calc(100% - 24px))"><h2>🤖 채팅 자동 인사</h2>
    <p class="hint">손님이 채팅을 걸면 (최근 12시간 안에 우리 쪽 메시지가 없을 때) 손님 언어로 바로 나가요. 밤(한국 시간 23시 ~ 아침 8시)에는 '밤 인사' 한 줄이 더 붙어요. 자동 인사가 나가도 <b>답장 대기</b>는 그대로라, 담당자가 직접 답해 주세요.</p>
    <label class="gr-on"><input type="checkbox" id="grOn" ${G.on === false ? "" : "checked"}> 자동 인사 켜기</label>
    <div class="gr-langs">${GREET_LANGS.map(([k, n]) => `<button type="button" class="pill ${k === cur ? "on" : ""}" data-gl="${k}">${n}</button>`).join("")}</div>
    <label class="f"><span>인사 문구</span><textarea id="grDay" rows="4"></textarea></label>
    <label class="f"><span>밤에 덧붙이는 문구 <small class="hint">— 비우면 안 붙어요</small></span><textarea id="grNight" rows="2"></textarea></label>
    <p class="hint">한국어 · 영어 · 베트남어 말고 다른 언어 문구를 고쳤다면, 번역기로 한 번 확인해 주세요. 손님 언어 문구가 비어 있으면 영어로 나가요.</p>
    <div class="btns"><button class="btn" type="button" id="grClose">닫기</button><button class="btn main" type="button" id="grSave">저장</button></div></div>`;
  document.body.appendChild(d);
  const keep = () => { G.day[cur] = d.querySelector("#grDay").value.trim(); G.night[cur] = d.querySelector("#grNight").value.trim(); };
  const show = () => { d.querySelector("#grDay").value = G.day[cur] || ""; d.querySelector("#grNight").value = G.night[cur] || ""; d.querySelectorAll("[data-gl]").forEach(x => x.classList.toggle("on", x.dataset.gl === cur)); };
  show();
  d.querySelectorAll("[data-gl]").forEach(x => x.onclick = () => { keep(); cur = x.dataset.gl; show(); });
  d.querySelector("#grClose").onclick = () => d.remove();
  d.onclick = e => { if (e.target === d) d.remove(); };
  d.querySelector("#grSave").onclick = async () => {
    keep(); G.on = d.querySelector("#grOn").checked;
    if (!(G.day.ko || "").trim()) { toast("한국어 인사 문구는 비울 수 없어요"); return; }
    const w = await sb.from("settings").upsert({ key: "chat_greet", value: G });
    if (w.error) { toast("저장하지 못했어요: " + w.error.message); return; }
    toast(G.on ? "자동 인사를 저장했어요 ✅" : "자동 인사를 껐어요"); d.remove();
  };
}

// 🚪 이 손님이 어디서 와서 어떤 화면을 보다가 문의했는지 (universe55 · 손님 화면이 보낸 '지금|처음|들어온 곳|최근' )
function chatPageName(p) {
  p = String(p || ""); if (!p) return "";
  const shopNm = id => { const s = typeof shopById === "function" && shopById(id); return s ? `🏪 ${s.name.ko || s.name.en} 업체 화면` : `🏪 업체 화면 (${id})`; };
  let m;
  if ((m = p.match(/#\/shop\/([^/?|]+)/)) || (m = p.match(/^\/(?:(?:en|vi|ja|zh)\/)?s\/([^/]+)/)) || (m = p.match(/shop\.html#([^/?|&]+)/))) return shopNm(decodeURIComponent(m[1]));
  if (/^[a-z0-9-]+$/.test(p) && p !== "home" && p !== "voucher") return shopNm(p);   // 예전 기록 (업체 id 만)
  if ((m = p.match(/^\/(?:(?:en|vi)\/)?p\/([a-z]+)\/([^/]+)/))) return `📍 입점 전 가게 안내 (${decodeURIComponent(m[2]).replace(/-[nw]\d+$/, "").replace(/-/g, " ")})`;
  if ((m = p.match(/^\/(?:(?:en|vi|ja|zh)\/)?c\/([a-z]+)\/?(more)?/))) return `🗺️ ${(((typeof CITIES !== "undefined" ? CITIES : []).find(c => c.id === m[1]) || { name: {} }).name.ko || m[1])} 가게 목록`;
  if (/^\/blog\//.test(p)) return `📝 블로그 글 (${decodeURIComponent(p.replace(/^\/blog\//, "").replace(/\/$/, "")) || "목록"})`;
  if (/booking\.html|^voucher$/.test(p)) return "🧾 예약 확인증";
  if (/^(home|\/|\/(en|vi|ja|zh)\/?|\/index\.html)?(#.*)?$/.test(p)) return "🏠 첫 화면 (업체 목록)";
  return "📄 " + p;
}
// 🌍 손님 나라 추정 — ① 연락처 국가번호 ② 브라우저 언어의 나라 ③ 기기 시간대 (지금 있는 곳)
const CC_TZ = { "Europe/London": "GB", "Europe/Dublin": "IE", "Europe/Paris": "FR", "Europe/Berlin": "DE", "Europe/Madrid": "ES", "Europe/Rome": "IT", "Europe/Amsterdam": "NL", "Europe/Brussels": "BE", "Europe/Luxembourg": "LU", "Europe/Zurich": "CH", "Europe/Vienna": "AT", "Europe/Stockholm": "SE", "Europe/Oslo": "NO", "Europe/Copenhagen": "DK", "Europe/Helsinki": "FI", "Europe/Warsaw": "PL", "Europe/Prague": "CZ", "Europe/Bratislava": "SK", "Europe/Budapest": "HU", "Europe/Lisbon": "PT", "Europe/Athens": "GR", "Europe/Moscow": "RU", "Europe/Kiev": "UA", "Europe/Kyiv": "UA", "Europe/Bucharest": "RO", "Europe/Sofia": "BG", "Europe/Zagreb": "HR", "Europe/Ljubljana": "SI", "Europe/Istanbul": "TR", "Asia/Seoul": "KR", "Asia/Tokyo": "JP", "Asia/Shanghai": "CN", "Asia/Hong_Kong": "HK", "Asia/Taipei": "TW", "Asia/Singapore": "SG", "Asia/Bangkok": "TH", "Asia/Ho_Chi_Minh": "VN", "Asia/Saigon": "VN", "Asia/Kuala_Lumpur": "MY", "Asia/Manila": "PH", "Asia/Jakarta": "ID", "Asia/Kolkata": "IN", "Asia/Calcutta": "IN", "Asia/Dubai": "AE", "Asia/Jerusalem": "IL", "Australia/Sydney": "AU", "Australia/Melbourne": "AU", "Australia/Brisbane": "AU", "Australia/Perth": "AU", "Australia/Adelaide": "AU", "Pacific/Auckland": "NZ", "America/New_York": "US", "America/Chicago": "US", "America/Denver": "US", "America/Los_Angeles": "US", "America/Phoenix": "US", "Pacific/Honolulu": "US", "America/Anchorage": "US", "America/Toronto": "CA", "America/Vancouver": "CA", "America/Edmonton": "CA", "America/Mexico_City": "MX", "America/Sao_Paulo": "BR" };
const CC_TEL = [["420", "CZ"], ["421", "SK"], ["353", "IE"], ["358", "FI"], ["351", "PT"], ["352", "LU"], ["380", "UA"], ["852", "HK"], ["886", "TW"], ["971", "AE"], ["972", "IL"], ["44", "GB"], ["33", "FR"], ["49", "DE"], ["34", "ES"], ["39", "IT"], ["31", "NL"], ["32", "BE"], ["41", "CH"], ["43", "AT"], ["46", "SE"], ["47", "NO"], ["45", "DK"], ["48", "PL"], ["36", "HU"], ["30", "GR"], ["40", "RO"], ["90", "TR"], ["82", "KR"], ["81", "JP"], ["86", "CN"], ["65", "SG"], ["66", "TH"], ["84", "VN"], ["60", "MY"], ["63", "PH"], ["62", "ID"], ["91", "IN"], ["61", "AU"], ["64", "NZ"], ["55", "BR"], ["52", "MX"], ["7", "RU"], ["1", "US"]];
const CC_LANG = { ko: "KR", ja: "JP", vi: "VN", zh: "CN", de: "DE", fr: "FR", it: "IT", es: "ES", nl: "NL", sv: "SE", da: "DK", nb: "NO", no: "NO", fi: "FI", pl: "PL", cs: "CZ", sk: "SK", hu: "HU", ro: "RO", ru: "RU", uk: "UA", pt: "PT", el: "GR", tr: "TR", th: "TH" };
const CC_EU = "GB IE FR DE ES IT NL BE LU CH AT SE NO DK FI PL CZ SK HU PT GR RU UA RO BG HR SI TR".split(" "), CC_AS = "KR JP CN HK TW SG TH VN MY PH ID IN AE IL".split(" "), CC_AM = "US CA MX BR".split(" "), CC_OC = "AU NZ".split(" ");
function ccName(c) { if (!c) return "알 수 없음"; if (c === "ZZ") return "테스트"; if (c === "?") return "나라 모름"; let n = c; try { n = new Intl.DisplayNames(["ko"], { type: "region" }).of(c) || c; } catch (e) {} return n; }
// 윈도우는 국기 이모지가 'RU' 글자로 보여서 작은 국기 그림으로
function ccFlag(c) { if (c === "ZZ") return "🧪"; if (c === "?" || !c) return "❔"; return /^[A-Z]{2}$/.test(c) ? `<img class="cc-flag" src="https://flagcdn.com/w40/${c.toLowerCase()}.png" alt="" width="20" height="15" loading="lazy" onerror="this.outerHTML='🏳️'">` : "🏳️"; }
const CC_PICK = ["GB", "IE", "FR", "DE", "NL", "BE", "CH", "AT", "IT", "ES", "PT", "SE", "NO", "DK", "FI", "PL", "CZ", "RU", "KR", "JP", "CN", "TW", "HK", "SG", "MY", "TH", "PH", "IN", "VN", "US", "CA", "AU", "NZ"];
// 🌍 이름 옆 작은 표시: 접속 국가(깃발 + 코드) · 손님이 말한 국적(🗣 + 코드) — IP 는 쓰지 않아요 · 값이 없으면 빈 글자
function ccBadge(access, nat, note) {
  const a = /^[A-Z]{2}$/.test(access || "") ? access : "", n = /^[A-Z]{2}$/.test(nat || "") ? nat : "";
  if (!a && !n) return "";
  return `<small class="cc-b" style="white-space:nowrap;color:var(--muted,#6b625a)">${a ? `<span title="접속 국가 ${a}${note ? " (" + note + ")" : ""}">${ccFlag(a)} ${a}${note ? " <i style='font-style:normal'>" + note + "</i>" : ""}</span>` : ""}${a && n ? " · " : ""}${n ? `<span title="손님이 말한 국적 ${n}">🗣 ${n}</span>` : ""}</small>`;
}
function ccArea(c) { return !c ? "알 수 없음" : CC_EU.includes(c) ? "유럽" : CC_AS.includes(c) ? "아시아" : CC_AM.includes(c) ? "미주" : CC_OC.includes(c) ? "오세아니아" : "기타"; }
// 🧪 테스트 채팅 — 이름·연락처에 test / 테스트 / example.com, 또는 관리자가 '테스트'로 지정 (country = ZZ)
function chatIsTest(th) { return (typeof TEST_REF !== "undefined" && (TEST_REF.th.has(th.id) || TEST_REF.inq.has(th.id) || TEST_IDS.has(th.booking_id))) || th.country === "ZZ" || /test|테스트|テスト|测试|тест|example\.(com|org)/i.test((th.name || "") + " " + (th.contact || "")); }
function chatGeo(th) {
  const parts = String(th.page || "").split("|"); const g = parts.length >= 5 ? parts[parts.length - 1] : ""; const [tz, bl, dv] = g.split("~");
  const here = CC_TZ[tz] || (tz && /^Europe\//.test(tz) ? "EU" : "");
  let home = "", how = "";
  if (th.country) return { home: th.country, how: "관리자 지정", here, tz: tz || "", bl: bl || "", dv: dv || "" };
  const c = String(th.contact || "").replace(/[\s().\-\/]/g, ""); let m;
  if ((m = c.match(/(?:\+|^00)(\d{6,})/))) { const d = m[1]; const hit = CC_TEL.find(([p]) => d.startsWith(p)); if (hit) { home = hit[1]; how = "연락처 국가번호"; } }
  else if (/(^|\D)010\d{7,8}$/.test(c)) { home = "KR"; how = "연락처 (010)"; }
  else if (/(^|\D)07\d{9}$/.test(c)) { home = "GB"; how = "연락처 (영국 07 번호)"; }
  else if (/(^|\D)0[35789]\d{8}$/.test(c)) { home = "VN"; how = "연락처 (베트남 번호)"; }
  else if (/(^|\D)44(7\d{9})$/.test(c)) { home = "GB"; how = "연락처 (44 국가번호)"; }
  if (!home && bl) { const m = bl.match(/^([a-z]{2,3})(?:-([A-Z]{2}))?/i); if (m) { const r = m[2] && m[2].toUpperCase(); const l = m[1].toLowerCase(); home = r && !(l === "en" && r === "US" && here && here !== "US") ? r : CC_LANG[l] || ""; if (home) how = "브라우저 언어 " + bl; } }
  if (!home && here && here !== "EU") { home = here; how = "기기 시간대"; }
  return { home, how, here, tz: tz || "", bl: bl || "", dv: dv || "" };
}
function chatGeoHtml(th) {
  if (chatIsTest(th)) return `<br>🧪 <b>테스트 채팅</b> <small>· 나라별 통계에서 빠져요</small>`;
  const g = chatGeo(th); if (!g.home && !g.tz) return "";
  const where = g.here === "VN" ? "지금 베트남에 있어요 (현지 문의)" : g.here ? `지금 ${g.here === "EU" ? "유럽" : ccName(g.here)} 시간대 (여행 전 문의)` : "";
  return `<br>🌍 손님 나라 (추정): <b>${ccFlag(g.home)} ${esc(ccName(g.home))}</b>${g.how ? ` <small>· ${esc(g.how)}</small>` : ""}${where ? `<br><small>🕒 ${esc(where)}</small>` : ""}`;
}
// 접어 둔 한 줄 요약 (눌러야 자세히) — 채팅 칸이 좁아지지 않게
let CH_SRC_OPEN = false;
function chatSrcWrap(html, page, th) {
  if (!html) return "";
  const p = String(page || "").split("|"), src = p.length >= 3 ? p[2] : "";
  const SRCS = { google: "🔎 구글", naver: "🟢 네이버", direct: "⌨️ 직접 입력", internal: "엉클데이 안", kakao: "💬 카톡", facebook: "페이스북", instagram: "인스타", chatgpt: "🤖 ChatGPT", gbp: "📍 구글 지도", qr: "📱 QR", zalo: "잘로" };
  const g = th ? (chatIsTest(th) ? { test: 1 } : chatGeo(th)) : {};
  const bits = [g.test ? "🧪 테스트" : g.home ? `${ccFlag(g.home)} ${esc(ccName(g.home))}` : "", src ? esc(SRCS[src] || src) : "", p[0] && p[0] !== "home" ? esc(chatPageName(p[0]).replace(/ 업체 화면$| \(업체 목록\)$/, "")) : ""].filter(Boolean);
  return html.replace(/^<div class="ch-src">/, `<details class="ch-src"${CH_SRC_OPEN ? " open" : ""}><summary>${bits.join(" · ") || "🚪 들어온 경로"} <span class="ch-more">자세히</span></summary><div class="ch-src-in">`).replace(/<\/div>$/, "</div></details>");
}
function chatSrcHtml(page, th) { return chatSrcWrap(chatSrcHtml0(page, th), page, th); }
function chatSrcHtml0(page, th) {
  if (!page) return th ? (h => h ? `<div class="ch-src">${h.replace(/^<br>/, "")}</div>` : "")(chatGeoHtml(th)) : "";
  const _p = String(page).split("|"); if (_p.length >= 5) _p.pop();
  const [cur, land, src, pages] = _p;
  if (land === undefined) { const gh = th ? chatGeoHtml(th) : ""; return page === "home" ? (gh ? `<div class="ch-src">${gh.replace(/^<br>/, "")}</div>` : "") : `<div class="ch-src">👀 보고 있던 화면: <b>${esc(chatPageName(cur))}</b>${gh}</div>`; }   // 예전 기록
  const SRC = { google: "🔎 구글 검색", naver: "🟢 네이버", naverblog: "🟢 네이버 블로그", daum: "다음", bing: "빙", direct: "⌨️ 주소 직접 입력 · 즐겨찾기", internal: "엉클데이 안", kakao: "💬 카카오톡", facebook: "페이스북", instagram: "인스타그램", youtube: "유튜브", zalo: "잘로", tiktok: "틱톡", chatgpt: "🤖 ChatGPT", perplexity: "🤖 Perplexity", claude: "🤖 Claude", gemini: "🤖 Gemini", gbp: "📍 구글 지도 업체 프로필", qr: "📱 QR 코드", fb: "페이스북", ig: "인스타그램" };
  const url = p => /^\//.test(p) ? "https://www.uncleday.com" + p : null;
  const a = p => { const u = url(p); return u ? `<a href="${esc(u)}" target="_blank" rel="noopener">${esc(chatPageName(p))}</a>` : esc(chatPageName(p)); };
  const trail = (pages || "").split(",").filter(x => x && x !== cur);
  return `<div class="ch-src">👀 문의할 때 보던 화면: <b>${a(cur)}</b><br>🚪 처음 들어온 곳: <b>${esc(SRC[src] || src || "알 수 없음")}</b> → ${a(land)}${trail.length ? `<br><small>최근 본 화면: ${trail.map(a).join(" · ")}</small>` : ""}${th ? chatGeoHtml(th) : ""}</div>`;
}

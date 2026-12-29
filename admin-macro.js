/* ⚡ 관리자 채팅 단축 답변(매크로) · 😊 이모티콘 (universe171 · chat_macros)
   - 입력창 맨 앞에 '/' 를 치면 목록이 뜨고, 이어서 치면 걸러져요 (예: /예약)
   - ↑ ↓ 로 고르고 Enter · Tab 으로 넣어요 → 입력창에 문구만 들어가고 바로 보내지는 않아요
   - 휴대폰은 입력창 옆 ⚡ 버튼으로 같은 목록 · 😊 버튼으로 이모티콘
   - 본문 {손님이름} {업체} 는 대화 상대 기준으로 채워요 (값이 없으면 자리표시가 남지 않게 정리)
   - 문구 관리(추가 · 수정 · 삭제 · 순서)는 관리자(full)만 · 현장 영업은 목록만 써요 */
let MACROS = [], MACRO_ERR = "", MACRO_AT = 0;
const MC = { open: false, mode: "macro", src: "slash", q: "", idx: 0 };
const MC_EMOJI = "😊 😄 😁 😉 🙂 😍 🥰 😘 🤗 😎 🤩 😅 😂 🙏 👍 👌 👏 🙌 💪 ✌️ 🤝 ❤️ 💛 💚 💙 🧡 ✨ 🌟 🎉 🎁 💐 🌸 🌺 🌴 🌞 ☀️ 🌈 🌊 🏖️ ⛱️ 🍹 🍜 🍲 ☕ 🥥 🍍 🥭 🍉 🛵 🚕 ✈️ 🧳 🏨 🛏️ 💆 💆‍♀️ 💆‍♂️ 💅 💇 🧖 🧖‍♀️ 🦶 💧 🧴 🕯️ 🌿 🌼 📍 🗺️ 📅 ⏰ 🕑 📌 ✅ ☑️ ⭕ ❗ ❓ ℹ️ 💬 📝 📷 📎 🔔 🙇 🙇‍♀️ 🤔 😢 😥 😮 😴 🥲 👋 🫶".split(" ");

async function udMacroLoad(force) {
  if (!force && MACRO_AT && Date.now() - MACRO_AT < 60000) return;
  const r = await sb.from("chat_macros").select("*").eq("is_active", true).order("sort").order("id");
  MACRO_AT = Date.now();
  if (r.error) { MACRO_ERR = /chat_macros|relation|schema cache|42P01/i.test(r.error.message || r.error.code || "") ? "nosql" : (r.error.message || "error"); MACROS = []; return; }
  MACRO_ERR = ""; MACROS = r.data || [];
}

/* 자리표시 채우기: 값이 없으면 자리표시와 붙은 호칭 · 쉼표를 같이 지워요 */
function udMacroFill(body, th) {
  let name = "", shop = "";
  try { name = (typeof chatName === "function" && chatName(th)) || ""; } catch (e) {}
  if (!name || name === "손님") name = "";
  try {
    let sid = th && th.shop_id;
    if (!sid || sid === "-") { const b = th && th.booking_id && (BOOKINGS.find(x => x.id === th.booking_id) || (typeof TEST_BK !== "undefined" && TEST_BK.find(x => x.id === th.booking_id))); sid = b && b.shop_id; }
    if (sid && sid !== "-" && typeof nm === "function") shop = nm(sid) || "";
  } catch (e) {}
  let s = String(body || "");
  const NAME = "\\{(?:손님이름|손님|name)\\}", SHOP = "\\{(?:업체|업체이름|shop)\\}";
  if (name) s = s.replace(new RegExp(NAME, "g"), name);
  else s = s.replace(new RegExp(NAME + "님?\\s*[,，]?\\s*", "g"), "");
  s = s.replace(new RegExp(SHOP, "g"), shop || "예약하신 업체");
  s = s.replace(/\{[^{}\n]{1,20}\}/g, "");                       // 모르는 자리표시도 남기지 않아요
  s = s.replace(/[,，]\s*([.!?。])/g, "$1").replace(/^[ \t]*[,，.]\s*/gm, "").replace(/[ \t]{2,}/g, " ").replace(/ +\n/g, "\n").trim();
  return s;
}

const mcEsc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const mcList = () => {
  const q = MC.q.trim().toLowerCase();
  return q ? MACROS.filter(m => (m.title + " " + m.body).toLowerCase().includes(q)) : MACROS;
};

function mcClose() { MC.open = false; document.querySelectorAll(".mc-pop").forEach(e => e.remove()); document.querySelectorAll(".cm-form .mc-btn.on").forEach(b => b.classList.remove("on")); }

function mcRender(f, ta, th) {
  f.querySelectorAll(".mc-pop").forEach(e => e.remove());
  f.querySelectorAll(".mc-btn.on").forEach(b => b.classList.remove("on"));
  if (!MC.open) return;
  const pop = document.createElement("div"); pop.className = "mc-pop " + MC.mode;
  const btn = f.querySelector(MC.mode === "emoji" ? ".mc-emo" : ".mc-mac"); if (btn) btn.classList.add("on");
  if (MC.mode === "emoji") {
    pop.innerHTML = MC_EMOJI.map(e => `<button type="button" class="mc-e" data-e="${e}">${e}</button>`).join("");
  } else {
    const L = mcList(); if (MC.idx >= L.length) MC.idx = Math.max(0, L.length - 1);
    pop.innerHTML = MACRO_ERR === "nosql" ? `<p class="mc-empty">단축 답변을 쓰려면 Supabase에서 supabase/universe171.sql을 먼저 실행해 주세요</p>`
      : MACRO_ERR ? `<p class="mc-empty">불러오지 못했어요 (${mcEsc(MACRO_ERR)})</p>`
      : L.length ? L.map((m, i) => `<button type="button" class="mc-it${i === MC.idx ? " on" : ""}" data-i="${i}"><b>${mcEsc(m.title)}</b><span>${mcEsc(udMacroFill(m.body, th).replace(/\s+/g, " "))}</span></button>`).join("")
      : `<p class="mc-empty">${MACROS.length ? "맞는 단축 답변이 없어요" : "아직 단축 답변이 없어요"}</p>`;
  }
  pop.onmousedown = e => e.preventDefault();                   // 입력창이 포커스를 잃지 않게
  pop.onclick = e => {
    const em = e.target.closest(".mc-e"), it = e.target.closest(".mc-it");
    if (em) mcInsert(ta, em.dataset.e, false);
    else if (it) mcPick(f, ta, th, +it.dataset.i);
  };
  f.appendChild(pop);
  const on = pop.querySelector(".mc-it.on"); if (on) on.scrollIntoView({ block: "nearest" });
}

/* 입력창 커서 자리에 넣기 (slash 로 열었으면 입력창 전체를 바꿔요) */
function mcInsert(ta, text, replaceAll) {
  if (replaceAll) { ta.value = text; }
  else {
    const a = ta.selectionStart == null ? ta.value.length : ta.selectionStart, b = ta.selectionEnd == null ? a : ta.selectionEnd;
    ta.value = ta.value.slice(0, a) + text + ta.value.slice(b);
    const p = a + text.length; ta.setSelectionRange(p, p);
  }
  if (replaceAll) ta.setSelectionRange(ta.value.length, ta.value.length);
  ta.focus();
  ta.dispatchEvent(new Event("input", { bubbles: true }));
}
function mcPick(f, ta, th, i) {
  const m = mcList()[i]; if (!m) return;
  const slash = MC.src === "slash";
  const txt = udMacroFill(m.body, th);
  MC.open = false; mcRender(f, ta, th);
  mcInsert(ta, txt, slash);                                    // 넣기만 · 보내지 않아요
}

/* 입력이 바뀔 때: 맨 앞 '/' 한 줄이면 목록을 열고, 아니면 slash 로 연 목록만 닫아요 */
function mcSync(f, ta, th) {
  const v = ta.value;
  if (/^\/[^\n]*$/.test(v)) {
    const wasQ = MC.q; MC.mode = "macro"; MC.src = "slash"; MC.q = v.slice(1);
    if (!MC.open || wasQ !== MC.q) MC.idx = 0;
    if (!MC.open) { MC.open = true; udMacroLoad().then(() => mcRender(f, ta, th)); }
    mcRender(f, ta, th);
  } else if (MC.open && MC.src === "slash") { MC.open = false; mcRender(f, ta, th); }
}

/* admin-chat.js 의 ta.onkeydown 맨 앞에서 불러요 · true 면 그 키는 여기서 처리했어요 */
let MC_CUR = null;
function udMacroKey(e) {
  if (!MC.open || !MC_CUR || e.isComposing || e.keyCode === 229) return false;
  const { f, ta, th } = MC_CUR;
  if (e.key === "Escape") { e.preventDefault(); MC.open = false; mcRender(f, ta, th); return true; }
  if (MC.mode !== "macro") return false;
  const L = mcList();
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!L.length) return true; e.preventDefault(); MC.idx = (MC.idx + (e.key === "ArrowDown" ? 1 : L.length - 1)) % L.length; mcRender(f, ta, th); return true; }
  if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") { e.preventDefault(); if (L.length) mcPick(f, ta, th, MC.idx); else { MC.open = false; mcRender(f, ta, th); } return true; }
  return false;
}

/* drawChat 이 입력창을 다시 그릴 때마다 불러요 */
function udMacroAttach(box, th, ta, f) {
  MC_CUR = { f, ta, th };
  f.classList.add("mc-form");
  const att = f.querySelector(".cm-att");
  const mk = (cls, txt, title) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn mc-btn " + cls; b.textContent = txt; b.title = title; b.setAttribute("aria-label", title); return b; };
  const bm = mk("mc-mac", "⚡", "단축 답변 (입력창에 / 를 쳐도 돼요)"), be = mk("mc-emo", "😊", "이모티콘");
  if (att) att.after(bm, be); else f.prepend(bm, be);
  const toggle = mode => { const same = MC.open && MC.mode === mode; MC.mode = mode; MC.src = "btn"; MC.q = ""; MC.idx = 0; MC.open = !same; if (MC.open && mode === "macro") udMacroLoad().then(() => MC.open && mcRender(f, ta, th)); mcRender(f, ta, th); if (!matchMedia("(max-width:900px)").matches) ta.focus(); };
  bm.onclick = () => toggle("macro"); be.onclick = () => toggle("emoji");
  ta.addEventListener("input", () => mcSync(f, ta, th));
  ta.addEventListener("compositionend", () => mcSync(f, ta, th));
  f.addEventListener("submit", () => { MC.open = false; mcRender(f, ta, th); });
  if (!window.__mcOut) { window.__mcOut = 1; document.addEventListener("mousedown", e => { if (MC.open && !e.target.closest(".mc-pop,.mc-btn")) mcClose(); }, true); }
  udMacroLoad();
  if (MC.open) { if (MC.src === "slash" && !/^\/[^\n]*$/.test(ta.value)) MC.open = false; mcRender(f, ta, th); }   // 자동 새로고침 뒤에도 열린 목록 유지
}

/* ⚙️ 단축 답변 관리 (관리자 full 만) */
async function openMacroMgr() {
  await udMacroLoad(true);
  if (MACRO_ERR === "nosql") { toast("단축 답변을 쓰려면 Supabase에서 supabase/universe171.sql을 먼저 실행해 주세요"); return; }
  let rows = MACROS.map(m => ({ id: m.id, title: m.title, body: m.body })); const del = [];
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal mc-mgr" style="width:min(720px,calc(100% - 24px))"><h2>⚡ 단축 답변 관리</h2>
    <p class="hint">입력창에 <b>/</b> 를 치면 이 목록이 떠요. 본문에 <b>{손님이름}</b> · <b>{업체}</b> 를 쓰면 대화 상대에 맞게 채워지고, 값이 없으면 알아서 빼요. 시간을 약속하는 말('곧' · '바로' · '24시간')과 연락처는 적지 않아요.</p>
    <div class="mc-rows"></div>
    <div class="row-btns"><button type="button" class="btn sm" id="mcAdd">＋ 문구 추가</button><span style="flex:1"></span><button type="button" class="btn" id="mcX">닫기</button><button type="button" class="btn main" id="mcSave">저장</button></div></div>`;
  document.body.appendChild(d);
  const wrap = d.querySelector(".mc-rows");
  const draw = () => {
    wrap.innerHTML = rows.length ? rows.map((r, i) => `<div class="mc-row" data-i="${i}"><div class="mc-rt"><input class="mc-ti" maxlength="60" placeholder="제목 (예: 예약 접수 확인)" value="${mcEsc(r.title)}"><button type="button" class="btn sm" data-up title="위로">▲</button><button type="button" class="btn sm" data-dn title="아래로">▼</button><button type="button" class="btn sm" data-rm title="삭제">🗑</button></div><textarea class="mc-bo" rows="3" maxlength="1500" placeholder="본문 (예: {손님이름}님, 예약 요청을 잘 받았어요.)">${mcEsc(r.body)}</textarea></div>`).join("") : `<p class="hint">단축 답변이 없어요. [＋ 문구 추가]를 눌러 보세요.</p>`;
  };
  const grab = () => wrap.querySelectorAll(".mc-row").forEach(el => { const r = rows[+el.dataset.i]; if (r) { r.title = el.querySelector(".mc-ti").value; r.body = el.querySelector(".mc-bo").value; } });
  draw();
  const close = () => d.remove();
  d.querySelector("#mcX").onclick = close;
  d.querySelector("#mcAdd").onclick = () => { grab(); rows.push({ id: null, title: "", body: "" }); draw(); const l = wrap.querySelector(".mc-row:last-child .mc-ti"); if (l) l.focus(); };
  wrap.onclick = e => {
    const b = e.target.closest("button"); if (!b) return; grab();
    const i = +b.closest(".mc-row").dataset.i;
    if (b.hasAttribute("data-up") && i > 0) [rows[i - 1], rows[i]] = [rows[i], rows[i - 1]];
    else if (b.hasAttribute("data-dn") && i < rows.length - 1) [rows[i + 1], rows[i]] = [rows[i], rows[i + 1]];
    else if (b.hasAttribute("data-rm")) { const [x] = rows.splice(i, 1); if (x.id) del.push(x.id); }
    draw();
  };
  d.querySelector("#mcSave").onclick = async () => {
    grab();
    const bad = rows.findIndex(r => !r.title.trim() || !r.body.trim());
    if (bad >= 0) { toast(`${bad + 1}번째 문구의 제목과 본문을 모두 적어 주세요`); return; }
    const btn = d.querySelector("#mcSave"); btn.disabled = true; btn.textContent = "저장 중…";
    try {
      if (del.length) { const r = await sb.from("chat_macros").delete().in("id", del); if (r.error) throw r.error; }
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i], v = { title: r.title.trim(), body: r.body.trim(), sort: (i + 1) * 10, updated_at: new Date().toISOString() };
        const x = r.id ? await sb.from("chat_macros").update(v).eq("id", r.id) : await sb.from("chat_macros").insert(v);
        if (x.error) throw x.error;
      }
      await udMacroLoad(true); toast("단축 답변을 저장했어요 ✓"); close();
    } catch (er) { dbErr(er, "단축 답변 저장"); btn.disabled = false; btn.textContent = "저장"; }
  };
}

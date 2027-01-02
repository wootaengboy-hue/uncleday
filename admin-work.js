/* 엉클데이 관리자 — 업무: 할 일 보드, 업체 영업 진행 */
let TASKS = [], LEADS = [], ADMINS = [], CMT_N = {}, NOTES = null;
const TASK_COLS = [["todo", "할 일"], ["doing", "진행 중"], ["done", "완료"]];
// 6칸 ↔ DB 단계 (universe205): 화면 칸이 여러 단계를 묶어요 · 기존 카드는 단계를 그대로 두고 칸만 묶여 보여요
const LEAD_COLS = [["found", "후보군", "확정 1건 · 자동 등록", ["found"]], ["target", "컨택 대상", "확정 2건 이상", ["target"]], ["contacted", "연락함", "업체에 연락함", ["contacted"]],
  ["negotiating", "답변·협의 중", "답변 받음 · 조건 조율", ["meeting", "positive", "negotiating"]], ["signed", "계약", "계약 서명 · 입점", ["signed", "live"]], ["hold", "보류·거절", "나중에 다시", ["hold"]]];
let VC_LAST = {}, OWN = {};   // shop_id → 마지막 업체 연락 기록 시각 · 엉클데이 연락 담당 (연락처는 받지 않아요)
let leadShowTest = (() => { try { return localStorage.getItem("ud_lead_test") === "1"; } catch (e) { return false; } })() && !(typeof IS_FIELD === "function" && IS_FIELD());
const vnDay = ts => ts ? new Date(new Date(ts).getTime() + 7 * 36e5).toISOString().slice(0, 10) : "";
const leadCol = l => (CT_ST[l.shop_id] && CT_ST[l.shop_id].s === "signed") ? "signed" : (LEAD_COLS.find(c => c[3].includes(l.stage)) || LEAD_COLS[0])[0];
// 계약서가 서명된 업체의 카드는 단계와 상관없이 '계약' 칸에만 보여요 → 다른 칸으로 옮기려 하면 저장하지 않고 이유를 알려 줘요 (조용히 저장만 되고 안 옮겨진 것처럼 보이던 것)
const leadLocked = (l, col) => (col !== "signed" && CT_ST[l.shop_id] && CT_ST[l.shop_id].s === "signed") ? salesT("mv.locked") : "";
// 보드에서 숨기는 카드: 테스트 업체(스위치를 켜면 보임) · 확정 0건이고 사람이 안 만진 자동 카드
const leadHidden = l => (l.is_test && !leadShowTest) || (l.auto && l.stage === "found" && (l.stage_src || "") !== "manual" && !(+l.bk_count) && !l.next_action);
let CT_ST = {};     // shop_id → 전자서명 계약 상태 (관리자만 · 테스트 제외 · 가장 앞선 단계)
window.salesCt = id => CT_ST[id] || null;
function ctChip(shop) {
  const c = CT_ST[shop]; if (!c) return "";
  const d = x => x ? " " + salesDm(x) : "", T = salesT;
  return c.s === "signed" ? `<span class="chip" style="background:#d3f0dd;color:#116241" title="${T("ct.signedT")}">${T("ct.signed")}${d(c.at)}</span>`
    : c.s === "opened" ? `<span class="chip" style="background:#fdf0c8;color:#9a6700" title="${T("ct.openedT")}">${T("ct.opened")}</span>`
    : c.s === "sent" ? `<span class="chip" title="${T("ct.sentT")}">${T("ct.sent")}${d(c.at)}</span>`
    : `<span class="chip" title="${T("ct.expT")}">${T("ct.exp")}</span>`;
}
let LAST_CT = {};   // lead_id → 마지막 연락 기록 날짜 (통화·메시지·방문·메모)
const PRI = [["0", "낮음"], ["1", "보통"], ["2", "높음"]];
const LOGK = { call: "📞 통화", msg: "💬 메시지", visit: "🚶 방문", memo: "📝 메모" };
let workView = "tasks", workWho = "all", showAllDone = false;

async function loadWork() {
  const [t, l, a] = await Promise.all([
    fetchAll(() => sb.from("tasks").select("*").order("created_at", { ascending: false }).order("id")),   // 1,000줄씩 이어 받기
    fetchAll(() => sb.from("leads").select("*").order("updated_at", { ascending: false }).order("id")),
    sb.from("admins").select("email,name").order("created_at")]);
  TASKS = t.error ? [] : t.data; LEADS = l.error ? [] : l.data; ADMINS = a.error ? [] : a.data;
  const nt = await fetchAll(() => sb.from("notes").select("*").order("updated_at", { ascending: false }).order("id"));
  NOTES = nt.error ? null : nt.data;
  try {
    const lg = await fetchAll(() => sb.from("lead_logs").select("lead_id,at,kind").in("kind", ["call", "msg", "visit", "memo"]).order("at", { ascending: false }).order("id"));
    LAST_CT = {}; (lg.error ? [] : lg.data).forEach(x => { if (!LAST_CT[x.lead_id]) LAST_CT[x.lead_id] = x.at; });
  } catch (e) { LAST_CT = {}; }
  try {   // 마지막 업체 연락일 · 연락 담당 (연락처는 읽지 않아요)
    const vc = await fetchAll(() => sb.from("vendor_contacts").select("shop_id,at").order("at", { ascending: false }).order("id"));
    VC_LAST = {}; (vc.error ? [] : vc.data).forEach(x => { if (!VC_LAST[x.shop_id]) VC_LAST[x.shop_id] = x.at; });
    const ow = await sb.from("shop_contact_owner").select("shop_id,owner_name");
    OWN = {}; (ow.error ? [] : ow.data).forEach(x => { OWN[x.shop_id] = x.owner_name; });
  } catch (e) { VC_LAST = {}; OWN = {}; }
  CT_ST = {};
  if (!(typeof IS_FIELD === "function" && IS_FIELD())) {   // 계약서 표는 관리자만 읽어요 (현장 영업은 요청도 안 보냄)
    try {
      const cr = await fetchAll(() => sb.from("contracts").select("shop_id,status,sent_at,expires_at,signed_at,is_test").eq("is_test", false).in("status", ["sent", "opened", "signed", "expired"]).order("created_at", { ascending: false }).order("id"));
      const rank = { signed: 4, opened: 3, sent: 2, expired: 1 }, now = Date.now();
      (cr.error ? [] : cr.data).forEach(c => {
        const exp = (c.status === "sent" || c.status === "opened") && c.expires_at && new Date(c.expires_at).getTime() < now;
        const s = exp ? "expired" : c.status, at = s === "signed" ? c.signed_at : c.sent_at;
        if (!CT_ST[c.shop_id] || rank[s] > rank[CT_ST[c.shop_id].s]) CT_ST[c.shop_id] = { s, at };
      });
    } catch (e) { CT_ST = {}; }
  }
  const c = await fetchAll(() => sb.from("comments").select("target_id").order("id"));
  CMT_N = {}; (c.error ? [] : c.data).forEach(x => CMT_N[x.target_id] = (CMT_N[x.target_id] || 0) + 1);
  return !t.error && !l.error;
}
// 사람 이름: 닉네임이 있으면 닉네임, 없으면 이메일 앞부분
const who = e => { if (!e) return TAB === "sales" ? salesT("c.unset") : "미지정"; const a = ADMINS.find(x => x.email.toLowerCase() === String(e).toLowerCase()); return (a && a.name) || String(e).split("@")[0]; };
const NICK_RE = /^[A-Za-z0-9._\-가-힣]{1,12}$/;
// @ 자동완성: 입력칸에서 @를 치면 사람 목록이 떠요
function atPicker(input, onPick, opts = {}) {
  const box = document.createElement("div"); box.className = "at-pop"; box.hidden = true; input.parentNode.style.position = "relative"; input.parentNode.appendChild(box);
  let list = [], sel = 0, q = null;
  const close = () => { box.hidden = true; q = null; };
  const draw = () => {
    if (!list.length) return close();
    box.innerHTML = list.map((a, i) => `<button type="button" class="${i === sel ? "on" : ""}" data-i="${i}"><span class="av">${esc(who(a.email).slice(0, 1).toUpperCase())}</span><b>${esc(who(a.email))}</b><small>${esc(a.email)}</small></button>`).join("");
    box.hidden = false; box.querySelectorAll("[data-i]").forEach(b => b.onmousedown = e => { e.preventDefault(); pick(list[+b.dataset.i]); });
  };
  const pick = a => { const r = onPick(a, q); close(); return r; };
  input.addEventListener("input", () => {
    const v = input.value.slice(0, input.selectionStart ?? input.value.length);
    const m = opts.whole ? v.match(/^@?([\w.\-가-힣]*)$/) : v.match(/(?:^|\s)@([\w.\-가-힣]*)$/);
    if (!m) return close();
    q = m[1].toLowerCase();
    list = ADMINS.filter(a => (!opts.skip || !opts.skip(a)) && (who(a.email).toLowerCase().includes(q) || a.email.toLowerCase().includes(q))).slice(0, 8); sel = 0; draw();
  });
  input.addEventListener("keydown", e => {
    if (box.hidden || e.isComposing) return;
    if (e.key === "ArrowDown") { e.preventDefault(); sel = (sel + 1) % list.length; draw(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); sel = (sel - 1 + list.length) % list.length; draw(); }
    else if (e.key === "Enter" || e.key === "Tab") { e.preventDefault(); e.stopImmediatePropagation(); pick(list[sel]); }
    else if (e.key === "Escape") { e.preventDefault(); close(); }
  }, true);
  input.addEventListener("blur", () => setTimeout(close, 150));
}
const dueTag = d => { if (!d) return ""; const t = vnToday(); const cls = d < t ? "late" : d === t ? "today" : ""; return `<span class="chip ${cls}">📅 ${dayKo(d)}${d < t ? " 지남" : d === t ? " 오늘" : ""}</span>`; };
const watching = (x, e) => Array.isArray(x.watchers) && x.watchers.includes(e);
// 🤝 업체 영업 전용 담당 필터 (할 일 보드와 따로 · 이 브라우저에 기억 · 현장 영업은 처음부터 '내 담당')
let leadWho = (() => { try { const v = localStorage.getItem("ud_lead_who"); if (v) return v; } catch (e) {} return typeof IS_FIELD === "function" && IS_FIELD() ? "me" : "all"; })();
const leadOk = l => leadWho === "all" || (leadWho === "me" ? (l.assignee || "").toLowerCase() === (ME.email || "").toLowerCase() : leadWho === "none" ? !l.assignee : l.assignee === leadWho);
const salesWho = () => `<div class="seg" id="lwSeg"><button data-lw="all" class="${leadWho === "all" ? "on" : ""}">${salesT("h.all")}</button><button data-lw="me" class="${leadWho === "me" ? "on" : ""}">${salesT("h.me")}</button></div>
  <select id="lwSel" aria-label="${salesT("h.pick")}" style="padding:7px;border:1px solid var(--line);border-radius:9px"><option value="">${salesT("h.other")}</option><option value="none" ${leadWho === "none" ? "selected" : ""}>${salesT("h.none")}</option>${ADMINS.filter(a => a.email !== ME.email).map(a => `<option value="${esc(a.email)}" ${leadWho === a.email ? "selected" : ""}>${esc(who(a.email))}</option>`).join("")}</select>`;
const whoOk = x => workWho === "all" || (workWho === "me" ? x.assignee === ME.email || watching(x, ME.email) : workWho === "ref" ? watching(x, ME.email) : workWho === "none" ? !x.assignee : x.assignee === workWho || watching(x, workWho));
const adminOpts = (sel, blank = "미지정", me = " (나)") => `<option value="">${blank}</option>` + ADMINS.map(a => `<option value="${esc(a.email)}" ${a.email === sel ? "selected" : ""}>${esc(who(a.email))}${a.email === ME.email ? me : ""}</option>`).join("");
// 고르기 칸을 노션처럼 색깔 버튼으로 (원래 칸은 숨겨 두고 값만 맞춰요)
function pills(sel, colors) {
  if (!sel) return;
  const box = document.createElement("div"); box.className = "pills";
  const draw = () => { box.innerHTML = [...sel.options].map(o => `<button type="button" class="pill ${colors[o.value] || "gray"} ${o.value === sel.value ? "on" : ""}" data-v="${esc(o.value)}">${esc(o.textContent)}</button>`).join("");
    box.querySelectorAll("[data-v]").forEach(b => b.onclick = e => { e.preventDefault(); sel.value = b.dataset.v; sel.dispatchEvent(new Event("change")); draw(); }); };
  sel.hidden = true; sel.after(box); draw();
}
const leadById = id => LEADS.find(l => l.id === id);

// 대시보드 '할 일'에 쓰는 숫자
// 🔕 알림 · 숫자에서 뺄 종류 (target_type) — 한 곳에서 관리해요. 업체 영업 'lead' 는 종 알림 · 낙서장 숫자 · 포털 할 일에 안 올려요
//    (DB 의 settings.notify_hidden_types 와 같은 목록 · 업체 영업을 다른 메뉴로 옮겨도 그대로 적용돼요 · 이미 쌓인 알림은 지우지 않고 화면에서만 숨겨요)
const NOTI_HIDE_TYPES = ["lead"];
function workTodos() {
  const t = vnToday();
  return [
    ["myTask", "✅", "오늘까지 해야 할 내 일", TASKS.filter(x => x.status !== "done" && x.assignee === ME.email && x.due && x.due <= t).length, () => { workView = "tasks"; workWho = "me"; showTab("work"); }],
    ["refMe", "👥", "나를 참조한 진행 중인 일", TASKS.filter(x => x.status !== "done" && watching(x, ME.email)).length, () => { workView = "tasks"; workWho = "ref"; showTab("work"); }],
    ...(NOTI_HIDE_TYPES.includes("lead") ? [] : [["leadLate", "🤝", "다음 연락일이 지난 영업 업체", LEADS.filter(l => !["live", "hold"].includes(l.stage) && l.next_date && l.next_date < t).length, () => { workView = "leads"; workWho = "all"; showTab("work"); }]])
  ];
}

function drawWork() {
  const sales = TAB === "sales";   // 🤝 업체 영업은 독립 탭 (낙서장에서 꺼냄 · 같은 leads 표)
  if (sales || (typeof IS_FIELD === "function" && IS_FIELD())) workView = "leads";   // 현장 영업 직원: 업체 영업 보드만
  else if (workView === "leads") workView = "tasks";
  { const other = $(sales ? "tab-work" : "tab-sales"); if (other) other.innerHTML = ""; }   // 두 탭이 같은 칸 id(kb · wWho …)를 쓰므로 안 보이는 쪽은 비워요
  const t = vnToday();
  if (workView === "guide") { workView = "tasks"; if (typeof PORTAL !== "undefined") PORTAL.guide = true; showTab("home"); return; }
  if (workView === "notes") return drawNotes();
  $(sales ? "tab-sales" : "tab-work").innerHTML = `
    <div class="work-top">
      ${sales ? `<h2 class="sec" style="margin:0">${salesT("h.title")}</h2>` : `<div class="seg"><button data-v="tasks" class="${workView === "tasks" ? "on" : ""}">✅ 할 일 보드</button><button data-v="notes">📓 노트</button></div>`}
      ${sales ? salesWho() + (typeof IS_FIELD === "function" && IS_FIELD() ? "" : `<label class="ltest"><input type="checkbox" id="lTestSw" ${leadShowTest ? "checked" : ""}> ${salesT("h.test")}</label>`) : ""}<select id="wWho" ${sales ? "hidden" : ""}><option value="all">담당자 전체</option><option value="me" ${workWho === "me" ? "selected" : ""}>내 것 (담당+참조)</option><option value="ref" ${workWho === "ref" ? "selected" : ""}>나를 참조한 것</option><option value="none" ${workWho === "none" ? "selected" : ""}>미지정</option>${ADMINS.filter(a => a.email !== ME.email).map(a => `<option value="${esc(a.email)}" ${workWho === a.email ? "selected" : ""}>${esc(who(a.email))}</option>`).join("")}</select>
      ${workView === "leads" ? salesLangSeg() : ""}<span class="grow"></span>
      ${workView === "leads" ? `<button class="btn main" id="leadNew">${salesT("h.add")}</button>` : `<button class="btn main" id="taskNew">＋ 할 일</button>`}
    </div>
    ${(ADMINS.find(a => a.email === ME.email) || {}).name ? "" : `<div class="nick-nudge">${(workView === "leads" ? salesT : salesT.ko)("h.nick")}<button class="btn sm main" id="nickGo">${(workView === "leads" ? salesT : salesT.ko)("h.nickBtn")}</button></div>`}
    <div class="kanban ${workView}" id="kb"></div>
    <p class="hint" style="margin:10px 0 40px">${workView === "tasks" ? "카드는 <b>작성한 순서</b>로 놓여요. 끌어서 <b>위아래 순서</b>를 바꾸거나 다른 칸에 놓을 수 있고, <b>이동 ▸</b>으로 바로 옮길 수도 있어요 (옮긴 칸의 맨 아래로). 완료는 최근 30일만 보여요." : salesT("h.hint")}</p>`;
  $("tab-work").querySelectorAll("[data-v]").forEach(b => b.onclick = () => { workView = b.dataset.v; drawWork(); });
  if ($("nickGo")) $("nickGo").onclick = () => showTab("acc");
  $("wWho").onchange = e => { workWho = e.target.value; drawWork(); };
  const setLw = v => { leadWho = v; try { localStorage.setItem("ud_lead_who", v); } catch (e) {} drawWork(); };
  if ($("lwSeg")) $("lwSeg").querySelectorAll("[data-lw]").forEach(b => b.onclick = () => setLw(b.dataset.lw));
  if ($("slLangSeg")) $("slLangSeg").querySelectorAll("[data-sl]").forEach(b => b.onclick = () => { salesSetLang(b.dataset.sl); drawWork(); });
  if ($("lTestSw")) $("lTestSw").onchange = e => { leadShowTest = e.target.checked; try { localStorage.setItem("ud_lead_test", leadShowTest ? "1" : ""); } catch (err) {} drawWork(); };
  if ($("lwSel")) $("lwSel").onchange = e => { if (e.target.value) setLw(e.target.value); };
  if ($("taskNew")) $("taskNew").onclick = () => editTask(null, { assignee: ME.email });
  if ($("leadNew")) $("leadNew").onclick = () => newLead();
  workView === "tasks" ? drawTasks() : drawLeads();
}

/* ---------- 할 일 보드 ---------- */
function drawTasks() {
  const t = vnToday(), cut = new Date(Date.now() - 30 * 864e5).toISOString();
  const sortT = (a, b) => ordKey(a) - ordKey(b);
  $("kb").innerHTML = TASK_COLS.map(([k, n]) => {
    let list = TASKS.filter(x => x.status === k && whoOk(x));
    const hidden = k === "done" && !showAllDone ? list.filter(x => (x.done_at || x.updated_at) < cut).length : 0;
    if (k === "done") list = list.filter(x => showAllDone || (x.done_at || x.updated_at) >= cut);
    list.sort(sortT);
    return `<div class="kcol" data-col="${k}"><div class="khead"><b>${n}</b><span class="kn">${list.length}</span></div>
      ${k !== "done" ? `<input class="kadd" data-add="${k}" placeholder="＋ 입력하고 Enter">` : ""}
      <div class="kcards">${list.map(x => taskCard(x)).join("") || `<div class="kempty">비어 있어요</div>`}</div>
      ${hidden ? `<button class="btn sm" id="moreDone">완료 ${hidden}개 더 보기</button>` : ""}</div>`;
  }).join("");
  $("kb").querySelectorAll("[data-add]").forEach(inp => inp.onkeydown = async e => {
    if (e.key !== "Enter" || e.isComposing || !inp.value.trim()) return;
    const row = { title: inp.value.trim(), status: inp.dataset.add, assignee: workWho !== "all" && workWho !== "none" ? (workWho === "me" ? ME.email : workWho) : ME.email };
    inp.disabled = true;
    try { TASKS.unshift(await q(sb.from("tasks").insert(row).select().single(), "할 일 추가")); drawTasks(); $("kb").querySelector(`[data-add="${row.status}"]`).focus(); } catch (err) { inp.disabled = false; }
  });
  if ($("moreDone")) $("moreDone").onclick = () => { showAllDone = true; drawTasks(); };
  bindKanban("task", async (id, col, pos) => {
    const x = TASKS.find(y => y.id === id); if (!x) return;
    const patch = { pos }; if (x.status !== col) patch.status = col;
    const r = await movePatch("tasks", id, patch); if (r) { TASKS[TASKS.indexOf(x)] = r; drawTasks(); drawCounts(); }
  }, id => editTask(id));
}
function taskCard(x) {
  const sh = x.shop_id && shopById(x.shop_id), ld = x.lead_id && leadById(x.lead_id);
  return `<div class="kcard pri${x.priority} ${x.status === "done" ? "done" : ""}" draggable="true" data-id="${x.id}" data-k="${ordKey(x)}" title="중요도: ${(PRI.find(p => +p[0] === x.priority) || [, ""])[1]}">
    <div class="kt">${esc(x.title)}</div>
    ${x.memo ? (() => { const t = richText(x.memo); const ck = (x.memo.match(/<li[^>]*>/g) || []).length && /class="check"/.test(x.memo) ? [((x.memo.match(/<ul class="check">[\s\S]*?<\/ul>/g) || []).join("").match(/<li data-done/g) || []).length, ((x.memo.match(/<ul class="check">[\s\S]*?<\/ul>/g) || []).join("").match(/<li/g) || []).length] : null;
      return `${t ? `<div class="km">${esc(t.length > 70 ? t.slice(0, 70) + "…" : t)}</div>` : ""}${ck && ck[1] ? `<div class="km ckp"><span style="width:${Math.round(ck[0] / ck[1] * 100)}%"></span><em>☑ ${ck[0]}/${ck[1]}</em></div>` : ""}`; })() : ""}
    <div class="kchips">${x.status !== "done" ? dueTag(x.due) : ""}<span class="chip">👤 ${esc(who(x.assignee))}</span>${(x.watchers || []).length ? `<span class="chip ref" title="참조: ${esc(x.watchers.join(", "))}">👥 ${esc(x.watchers.map(who).join(", "))}</span>` : ""}${sh ? `<span class="chip">🏪 ${esc(sh.name.ko)}</span>` : ""}${ld ? `<span class="chip">🤝 ${esc(ld.name)}</span>` : ""}${CMT_N[x.id] ? `<span class="chip">💬 ${CMT_N[x.id]}</span>` : ""}</div></div>`;
}
function editTask(id, preset = {}) {
  const x = id ? TASKS.find(y => y.id === id) : { title: "", memo: "", status: "todo", assignee: "", due: null, priority: 1, shop_id: null, lead_id: null, watchers: [], ...preset };
  let refs = [...(x.watchers || [])];
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal task-modal" style="width:min(1040px,calc(100% - 24px))"><h2>${id ? "할 일" : "새 할 일"}</h2>
    <div style="display:grid;gap:10px;margin-top:8px">
      <label class="f"><span>제목 <em>*</em></span><input id="tTitle" value="${esc(x.title)}" placeholder="예: 다한스파 계약서 받기"></label>
      <div class="f"><span>내용</span><div id="tMemo" class="re"></div></div>
      <div class="three">
        <label class="f"><span>상태</span><select id="tSt">${TASK_COLS.map(([k, n]) => `<option value="${k}" ${x.status === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
        <label class="f"><span>마감일</span><input type="date" id="tDue" value="${esc(x.due || "")}"></label>
        <label class="f"><span>중요도</span><select id="tPri">${PRI.map(([k, n]) => `<option value="${k}" ${+k === x.priority ? "selected" : ""}>${n}</option>`).join("")}</select></label>
      </div>
      <div class="three">
        <label class="f"><span>담당자</span><select id="tWho">${adminOpts(x.assignee)}</select></label>
        <label class="f"><span>관련 업체</span><select id="tShop" data-ss><option value="">없음</option>${shops.map(s => `<option value="${esc(s.id)}" ${s.id === x.shop_id ? "selected" : ""}>${esc(s.name.ko)}</option>`).join("")}</select></label>
        <label class="f"><span>관련 영업</span><select id="tLead"><option value="">없음</option>${LEADS.map(l => `<option value="${l.id}" ${l.id === x.lead_id ? "selected" : ""}>${esc(l.name)}</option>`).join("")}</select></label>
      </div>
      <div class="f"><span>참조 <small class="hint">— 함께 알아야 하는 사람 (여러 명). 눌러서 고르거나 <b>@이름</b>을 입력하세요</small></span><div class="people" id="tRefs"></div>
        <div class="at-wrap"><input id="tRefAt" class="at-in" placeholder="@이름 입력 → Enter" autocomplete="off"></div></div>
      ${id ? `<div class="f"><span>📎 첨부파일</span><div id="tFiles"></div></div><div class="f"><span>💬 댓글</span><div id="tCmt"></div></div>` : `<div class="hint">📎 파일과 💬 댓글은 저장한 뒤에 올릴 수 있어요.</div>`}
      ${id ? `<div class="hint">만든 사람: ${esc(x.created_by || "")} · ${dt(x.created_at)}${x.done_at ? ` · 완료 ${dt(x.done_at)}` : ""}</div>` : ""}
    </div>
    <div class="btns">${id ? `<button class="btn danger" data-del style="margin-right:auto">삭제</button>` : ""}<button class="btn" data-no>닫기</button><button class="btn main" data-yes title="Ctrl+S">저장</button></div></div>`;
  document.body.appendChild(d);
  pills(d.querySelector("#tSt"), { todo: "gray", doing: "blue", done: "green" });
  pills(d.querySelector("#tPri"), { 0: "gray", 1: "amber", 2: "red" });
  const ed = richEditor(d.querySelector("#tMemo"), x.memo || "", { onTemplate: t => { const ti = d.querySelector("#tTitle"); if (!ti.value.trim()) ti.value = t.name.replace(/^[^\s가-힣A-Za-z0-9]+\s*/, ""); } });
  d.querySelector("#tTitle").focus();
  const cmtHost = id ? d.querySelector("#tCmt") : null;
  if (id) commentBox(cmtHost, "task", id, { editor: ed, onAnchor: () => save(true) });
  if (id) fileBox(d.querySelector("#tFiles"), "task", id);
  // 메모에서 글자를 고르면 💬 댓글 버튼이 떠요 (노션처럼)
  const fb = document.createElement("button"); fb.type = "button"; fb.className = "sel-cmt"; fb.textContent = "💬 댓글"; fb.hidden = true; d.appendChild(fb);
  const selIn = () => { const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return null; const r = s.getRangeAt(0); return ed.el.contains(r.commonAncestorContainer) && s.toString().trim() ? r : null; };
  const showFb = () => setTimeout(() => { const r = selIn(); if (!r) { fb.hidden = true; return; } const b = r.getBoundingClientRect(); fb.hidden = false;
    fb.style.left = Math.min(innerWidth - 90, Math.max(8, b.left + b.width / 2 - 40)) + "px"; fb.style.top = Math.max(8, b.top - 40) + "px"; }, 0);
  ed.el.addEventListener("mouseup", showFb); ed.el.addEventListener("keyup", e => { if (e.shiftKey) showFb(); });
  d.addEventListener("scroll", () => { fb.hidden = true; }, true);
  document.addEventListener("selectionchange", () => { if (!selIn()) fb.hidden = true; });
  fb.onmousedown = e => e.preventDefault();
  fb.onclick = () => {
    const r = selIn(); fb.hidden = true; if (!r) return;
    if (!id) { toast("먼저 저장하면 문구에 댓글을 달 수 있어요"); return; }
    const qid = "c" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), text = r.toString();
    const m = document.createElement("mark"); m.className = "cmark"; m.dataset.c = qid;
    try { r.surroundContents(m); } catch (e) { m.appendChild(r.extractContents()); r.insertNode(m); }
    getSelection().removeAllRanges(); cmtHost._quote(qid, text); cmtHost.scrollIntoView({ block: "nearest", behavior: "smooth" });
  };
  ed.el.addEventListener("click", e => { const m = e.target.closest("mark.cmark"); if (!m || !cmtHost) return; const c = cmtHost.querySelector(`.cmt[data-q="${m.dataset.c}"]`); if (c) { c.scrollIntoView({ block: "center", behavior: "smooth" }); c.classList.add("flash"); setTimeout(() => c.classList.remove("flash"), 1400); } });
  const drawRefs = () => {
    const box = d.querySelector("#tRefs"), owner = d.querySelector("#tWho").value;
    box.innerHTML = ADMINS.map(a => { const on = refs.includes(a.email), me = a.email === owner;
      return `<button type="button" class="person ${on ? "on" : ""}" data-p="${esc(a.email)}" ${me ? `disabled title="담당자예요"` : ""}><span class="av">${esc(who(a.email).slice(0, 1).toUpperCase())}</span>${esc(who(a.email))}${a.email === ME.email ? " (나)" : ""}${on ? " ✓" : ""}</button>`; }).join("") || `<span class="hint">관리자가 한 명뿐이에요. 계정 탭에서 관리자를 추가하면 참조할 수 있어요.</span>`;
    box.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { const e = b.dataset.p; refs = refs.includes(e) ? refs.filter(v => v !== e) : [...refs, e]; drawRefs(); });
  };
  drawRefs();
  const refIn = d.querySelector("#tRefAt");
  atPicker(refIn, a => { if (!refs.includes(a.email) && a.email !== d.querySelector("#tWho").value) refs = [...refs, a.email]; refIn.value = ""; drawRefs(); refIn.focus(); },
    { whole: true, skip: a => refs.includes(a.email) || a.email === d.querySelector("#tWho").value });
  d.querySelector("#tWho").onchange = () => { refs = refs.filter(v => v !== d.querySelector("#tWho").value); drawRefs(); };
  d.querySelector("[data-no]").onclick = () => { d.remove(); if (TAB === "work" || TAB === "sales") drawWork(); if (preset._after) preset._after(); };
  // 동시 작성 대비: 연 시점의 내용(base)과 저장 직전 최신본을 비교해서 '내가 바꾼 칸'만 저장
  let base = id ? { ...x } : null;
  const FIELDS = ["title", "memo", "status", "due", "priority", "assignee", "shop_id", "lead_id", "watchers"];
  const nv = (k, v) => { if (k === "memo") return richClean(richFrom(v || "")); if (k === "watchers") return JSON.stringify([...(v || [])].sort()); if (k === "priority") return +v; return v === "" || v === undefined ? null : v; };
  const same = (k, a, b) => nv(k, a) === nv(k, b);
  const memoClash = name => new Promise(res => {
    const m = document.createElement("div"); m.className = "overlay center";
    m.innerHTML = `<div class="modal" style="width:min(460px,calc(100% - 24px))"><h2>⚠️ 메모를 동시에 고쳤어요</h2>
      <p class="hint" style="margin:8px 0 14px">내가 이 카드를 열어 둔 사이에 다른 분이 메모를 먼저 저장했어요. 어떻게 할까요?</p>
      <div style="display:grid;gap:8px"><button class="btn main" data-k="both">둘 다 남기기 (추천) — 상대 내용 아래에 내 내용을 붙여요</button>
      <button class="btn" data-k="mine">내 것으로 저장 — 상대가 쓴 메모는 지워져요</button>
      <button class="btn" data-k="theirs">상대 것 유지 — 내 메모 수정은 버려요</button>
      <button class="btn" data-k="">취소</button></div></div>`;
    document.body.appendChild(m); m.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { m.remove(); res(b.dataset.k); });
  });
  if (id) {   // 열어 둔 동안 다른 분이 저장하면 알려 줘요
    const tick = setInterval(async () => {
      if (!d.isConnected) { clearInterval(tick); return; }
      const r = await sb.from("tasks").select("updated_at").eq("id", id).maybeSingle();
      if (r.data && r.data.updated_at !== base.updated_at && !d.querySelector(".clash")) {
        const n = document.createElement("div"); n.className = "clash";
        n.innerHTML = "⚠️ 다른 분이 방금 이 카드를 저장했어요. 그대로 <b>저장</b>하면 서로 고친 부분이 합쳐져요.";
        d.querySelector(".modal h2").after(n);
      }
    }, 15000);
  }
  async function save(silent) {
    const row = { title: d.querySelector("#tTitle").value.trim(), memo: ed.get(), status: d.querySelector("#tSt").value, due: d.querySelector("#tDue").value || null,
      priority: +d.querySelector("#tPri").value, assignee: d.querySelector("#tWho").value || null, shop_id: d.querySelector("#tShop").value || null, lead_id: d.querySelector("#tLead").value || null, watchers: refs.filter(v => v !== (d.querySelector("#tWho").value || "")) };
    if (!row.title) { toast("제목을 적어 주세요"); return false; }
    try {
      if (id) {
        const cur = await q(sb.from("tasks").select("*").eq("id", id).single(), "최신 내용 확인");
        const theirs = cur.updated_at !== base.updated_at ? FIELDS.filter(k => !same(k, cur[k], base[k])) : [];
        const mine = FIELDS.filter(k => !same(k, row[k], base[k]));
        const patch = {}; mine.forEach(k => patch[k] = row[k]);
        let merged = theirs.length > 0;
        if (mine.includes("memo") && theirs.includes("memo") && !same("memo", row.memo, cur.memo)) {
          const how = await memoClash(); if (!how) return false;
          if (how === "both") patch.memo = nv("memo", cur.memo) + `<hr><p><b>✏️ ${esc(who(ME.email))} 님이 동시에 고친 내용</b></p>` + row.memo;
          else if (how === "theirs") delete patch.memo;
        }
        let r = cur;
        if (Object.keys(patch).length) {
          const u = await sb.from("tasks").update(patch).eq("id", id).lt("updated_at", new Date(Date.parse(cur.updated_at) + 1).toISOString()).select();   // 확인한 뒤에 누가 또 저장했으면 0건
          if (u.error) { dbErr(u.error, "저장"); return false; }
          if (!u.data.length) { toast("방금 다른 분도 저장했어요. 저장을 한 번 더 눌러 주세요", 4000); return false; }
          r = u.data[0];
        }
        const i = TASKS.findIndex(y => y.id === id); if (i >= 0) TASKS[i] = r; base = { ...r };
        if (merged) {   // 상대가 바꾼 내용을 화면에 반영하려고 다시 열어요
          d.remove(); if (TAB === "work" || TAB === "sales") drawWork(); drawCounts(); editTask(id, { _after: preset._after });
          toast(Object.keys(patch).length ? "다른 분이 고친 내용과 합쳐서 저장했어요 ✅" : "다른 분이 고친 최신 내용으로 새로 불러왔어요", 4000); return true;
        }
        if (!Object.keys(patch).length) { if (!silent) toast("바뀐 내용이 없어요"); if (window.overlaySnap) d._snap = overlaySnap(d); return true; }
      }
      else {
        const r = await q(sb.from("tasks").insert(row).select().single()); TASKS.unshift(r);
        d.remove(); if (TAB === "work" || TAB === "sales") drawWork(); drawCounts(); editTask(r.id, { _after: preset._after }); toast("저장했어요 · 이제 댓글을 달 수 있어요"); return true;
      }
      if (TAB === "work" || TAB === "sales") drawWork(); drawCounts();
      if (window.overlaySnap) d._snap = overlaySnap(d);   // 저장한 상태를 기준으로 (닫을 때 다시 묻지 않게)
      if (!silent) toast("저장했어요 ✅");
      return true;
    } catch (e) { return false; }
  }
  d.querySelector("[data-yes]").onclick = () => save(false);
  d.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); save(false); } });
  if (id) d.querySelector("[data-del]").onclick = () => confirmBox("이 할 일을 지울까요?", async () => {
    const r = await sb.from("tasks").delete().eq("id", id); if (r.error) { dbErr(r.error, "삭제"); return; }
    TASKS = TASKS.filter(y => y.id !== id); d.remove(); drawWork();
  }, "완료로 옮기면 기록이 남아요. 잘못 만든 할 일만 지우세요.");
}

/* ---------- 업체 영업 ---------- */
function drawLeads() {
  const t = vnToday();
  const shopIdsInLeads = new Set(LEADS.map(l => l.shop_id).filter(Boolean));
  const notIn = shops.filter(s => !shopIdsInLeads.has(s.id));
  $("kb").innerHTML = (LEADS.length ? "" : `<div class="notice info" style="grid-column:1/-1;margin:0"><span class="grow">${salesT("seed.msg", { n: notIn.length })}</span><button class="btn main sm" id="leadSeed">${salesT("seed.btn")}</button></div>`) +
    LEAD_COLS.map(([k]) => {
      const n = salesT("col." + k), sub = salesT("sub." + k);
      const list = LEADS.filter(l => leadCol(l) === k && leadOk(l) && !leadHidden(l)).sort((a, b) => ordKey(a) - ordKey(b));
      return `<div class="kcol" data-col="${k}"><div class="khead"><b>${n}</b><span class="kn">${list.filter(l => !l.is_test).length}</span><small>${sub}</small></div>
        <div class="kcards">${list.map(l => {
          const late = !["live", "hold", "signed"].includes(l.stage) && leadCol(l) !== "signed" && l.next_date && l.next_date < t;
          const open = TASKS.filter(x => x.lead_id === l.id && x.status !== "done").length;
          const wn = who(l.assignee), hue = [...String(l.assignee || "?")].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
          const srcTx = l.assignee && l.assignee_src && l.assignee_src !== "manual" ? salesT("card.src." + ({ inquiry: 1, history: 1, booking: 1 }[l.assignee_src] ? l.assignee_src : "auto")) : "";
          const lc = LAST_CT[l.id] ? salesDate(new Date(new Date(LAST_CT[l.id]).getTime() + 7 * 36e5).toISOString().slice(0, 10)) : "";
          return `<div class="kcard lead ${late ? "late" : ""} ${l.is_test ? "test" : ""}" draggable="true" data-id="${l.id}" data-k="${ordKey(l)}">
            <div class="kt">${l.is_test ? `<span class="tg-test" title="${salesT("card.test")}">🧪</span> ` : ""}${esc(l.name)}</div>
            <div class="ktags">${cityName(l.city) && cityName(l.city) !== "-" ? `<span class="tg tg-c">${esc(cityName(l.city))}</span>` : ""}${l.cat && catName(l.cat) !== "-" ? `<span class="tg tg-k">${esc(catName(l.cat))}</span>` : ""}${l.shop_id ? ctChip(l.shop_id) : ""}${l.rate ? `<span class="tg tg-r">💯 ${+l.rate}%</span>` : ""}${l.shop_id ? `<span class="tg">${salesT("card.reg")}</span>` : ""}${l.auto ? `<span class="tg" title="${salesT("card.autoT")}">${salesT("card.auto")}</span>` : ""}${srcTx ? `<span class="tg" title="${salesT("card.srcT")}">${srcTx}</span>` : ""}${open ? `<span class="tg">✅ ${open}</span>` : ""}${CMT_N[l.id] ? `<span class="tg">💬 ${CMT_N[l.id]}</span>` : ""}</div>
            ${l.shop_id || l.bk_count ? `<div class="kbk" title="${salesT("card.bkT")}">${salesT("card.bk", { n: +l.bk_count || 0 })}${+l.bk_people ? salesT("card.bkP", { n: +l.bk_people }) : ""}${l.last_confirm ? salesT("card.bkLast", { d: salesDate(vnDay(l.last_confirm)) }) : ""}</div>` : ""}
            ${l.shop_id ? `<div class="km vc" title="${salesT("card.vcT")}">${salesT("card.vc", { d: VC_LAST[l.shop_id] ? salesDate(vnDay(VC_LAST[l.shop_id])) : salesT("card.vcNone") })}${OWN[l.shop_id] ? salesT("card.own", { x: esc(OWN[l.shop_id]) }) : ""}</div>` : ""}
            ${l.board_note ? `<div class="km note">📝 ${esc(l.board_note)}</div>` : ""}
            ${l.next_action || l.next_date ? `<div class="km next">➡ ${esc(l.next_action || salesT("card.nextDef"))} ${l.next_date ? `<b class="${late ? "lt" : ""}">${salesDate(l.next_date)}</b>` : ""}</div>` : ""}
            <select class="kmvsel" aria-label="${salesT("card.mvAria")}" data-mv="${l.id}"><option value="">${salesT("card.mvOpt")}</option>${LEAD_COLS.filter(c => c[0] !== leadCol(l)).map(c => `<option value="${c[0]}">→ ${salesT("col." + c[0])}</option>`).join("")}</select>
            <div class="kfoot"><span class="kav" style="--h:${hue}" aria-hidden="true">${esc(String(wn).trim().charAt(0) || "?")}</span><span class="kwho">${esc(wn)}</span><span class="grow"></span>${lc ? `<span class="kdate" title="${salesT("card.lastT")}">📞 ${lc}</span>` : ""}</div></div>`;
        }).join("") || `<div class="kempty">-</div>`}</div></div>`;
    }).join("");
  if ($("leadSeed")) $("leadSeed").onclick = async () => {
    $("leadSeed").disabled = true;
    const rows = notIn.map(s => ({ name: s.name.ko, city: s.city, cat: s.cat, map: s.map || null, shop_id: s.id, rate: rateOf(s.id) || null,
      person: ((PRIV[s.id] || {}).contract || {}).person || null, contact: (c => c.phone || c.zalo || c.kakao || null)((PRIV[s.id] || {}).contract || {}),
      stage: isOk(s) && rateOf(s.id) ? "live" : "found", assignee: ME.email }));
    try { await q(sb.from("leads").insert(rows), salesT("db.seed")); await loadWork(); drawWork(); toast(salesT("seed.done", { n: rows.length })); } catch (e) { $("leadSeed").disabled = false; }
  };
  bindKanban("lead", (id, col, pos) => leadMove(id, col, pos), id => openLead(id));
  $("kb").querySelectorAll(".kmvsel").forEach(sel => {
    sel.onclick = e => e.stopPropagation();
    sel.onchange = () => { const v = sel.value; sel.value = ""; if (v) leadMove(sel.dataset.mv, v, null); };
  });
}
// 카드를 다른 칸으로: 같은 칸이면 순서만 · 칸이 바뀌면 메모 한 줄을 물어본 뒤 옮겨요 (칸이 여러 단계를 묶으면 지금 단계가 그 칸 안이면 그대로 둬요)
// 계약 고정이 '테스트 카드'이거나 업체가 목록에 없는 카드 때문이면, 서명된 계약 기록을 테스트로 표시하고 옮길 수 있게 물어요
// 반환: true = 풀림(다시 옮기기) · false = 물어볼 수 없음(안내만) · null = 물어봤지만 취소/실패
async function leadUnlockAsk(l) {
  if (!l.shop_id || (typeof IS_FIELD === "function" && IS_FIELD())) return false;
  const noShop = !(typeof shopById === "function" && shopById(l.shop_id));
  if (!l.is_test && !noShop) return false;
  const q = await sb.from("contracts").select("id").eq("shop_id", l.shop_id).eq("status", "signed").eq("is_test", false);
  const ids = q.error ? [] : (q.data || []).map(x => x.id); if (!ids.length) return false;
  return await new Promise(res => {
    const d = document.createElement("div"); d.className = "overlay center notranslate";
    d.innerHTML = `<div class="modal" style="width:min(460px,calc(100% - 32px))"><h2>🧪 ${esc(l.name)}</h2>
      <p style="margin:6px 0 10px">${salesT("mv.unBody", { n: ids.length, why: salesT(l.is_test ? "mv.unWhyTest" : "mv.unWhyNoShop") })}</p>
      <div class="btns"><button class="btn" data-no>${salesT("c.close")}</button><button class="btn main" data-yes>${salesT("mv.unGo")}</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector("[data-no]").onclick = () => { d.remove(); res(null); };
    d.querySelector("[data-yes]").onclick = async () => {
      const yes = d.querySelector("[data-yes]"); yes.disabled = true;
      for (const id of ids) { const r = await sb.rpc("contract_set_test", { p_id: id, p_on: true }); if (r.error) { console.error(r.error); toast(moveWhy(r.error), 7000); yes.disabled = false; return; } }
      delete CT_ST[l.shop_id]; d.remove(); toast(salesT("mv.unDone"), 4000); res(true);
    };
  });
}
async function leadMove(id, col, pos) {
  const l = leadById(id); if (!l) return;
  const def = LEAD_COLS.find(c => c[0] === col); if (!def) return;
  { const lk = leadCol(l) !== col ? leadLocked(l, col) : ""; if (lk) { const u = await leadUnlockAsk(l); if (u) return leadMove(id, col, pos); if (u === false) toast(lk, 7000); return; } }
  if (leadCol(l) === col) { if (pos == null) return; const r = await movePatch("leads", id, { pos }); if (!r) return; LEADS[LEADS.indexOf(l)] = r; drawLeads(); return; }
  const d = document.createElement("div"); d.className = "overlay center notranslate";
  d.innerHTML = `<div class="modal" style="width:min(460px,calc(100% - 32px))"><h2>🤝 ${esc(l.name)}</h2>
    <p style="margin:6px 0 10px">${salesT("mv.text", { col: esc(salesT("col." + col)) })}</p>
    <label class="f"><span>${salesT("mv.memo")} <small class="hint">${salesT("mv.memoHint")}</small></span><input id="mvNote" maxlength="120" value="${esc(l.board_note || "")}" placeholder="${salesT("mv.ph")}"></label>
    <div class="btns"><button class="btn" data-no>${salesT("c.close")}</button><button class="btn main" data-yes>${salesT("mv.go")}</button></div></div>`;
  document.body.appendChild(d); const inp = d.querySelector("#mvNote"); inp.focus();
  const go = async () => {
    const yes = d.querySelector("[data-yes]"); yes.disabled = true;
    const patch = { stage: def[3].includes(l.stage) ? l.stage : col, board_note: inp.value.trim() || null }; if (pos != null) patch.pos = pos;
    const r = await movePatch("leads", id, patch);
    if (!r) { yes.disabled = false; return; }
    d.remove(); LEADS[LEADS.indexOf(l)] = r; drawLeads(); drawCounts();
    if (leadCol(r) !== col) toast(salesT("mv.signed"), 4000);
    else if (col === "signed" && !r.shop_id) toast(salesT("mv.done"), 4500);
  };
  d.querySelector("[data-no]").onclick = () => d.remove(); d.querySelector("[data-yes]").onclick = go;
  inp.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) go(); else if (e.key === "Escape") d.remove(); };
}
function newLead() {
  const d = document.createElement("div"); d.className = "overlay center notranslate";
  d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 32px))"><h2>${salesT("new.title")}</h2>
    <div style="display:grid;gap:10px;margin-top:8px">
      <label class="f"><span>${salesT("f.name")} <em>*</em></span><input id="lName"></label>
      <div class="two"><label class="f"><span>${salesT("f.city")}</span><select id="lCity">${CITIES.map(c => `<option value="${c.id}">${esc(c.name.ko)}</option>`).join("")}</select></label>
        <label class="f"><span>${salesT("f.cat")}</span><select id="lCat">${CATEGORY_DETAIL.map(c => `<option value="${c.id}">${esc(c.name.ko)}</option>`).join("")}</select></label></div>
      <label class="f"><span>${salesT("f.map")}</span><input id="lMap" placeholder="https://maps.app.goo.gl/…"></label>
      <div class="two"><label class="f"><span>${salesT("f.next")}</span><input id="lNext" placeholder="${salesT("new.nextPh")}"></label><label class="f"><span>${salesT("f.date")}</span><input type="date" id="lDate" value="${vnToday()}"></label></div>
    </div><div class="btns"><button class="btn" data-no>${salesT("c.close")}</button><button class="btn main" data-yes>${salesT("new.add")}</button></div></div>`;
  document.body.appendChild(d); d.querySelector("#lName").focus();
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const name = d.querySelector("#lName").value.trim(); if (!name) { toast(salesT("new.need")); return; }
    try {
      const r = await q(sb.from("leads").insert({ name, city: d.querySelector("#lCity").value, cat: d.querySelector("#lCat").value, map: d.querySelector("#lMap").value.trim() || null,
        next_action: d.querySelector("#lNext").value.trim() || null, next_date: d.querySelector("#lDate").value || null, assignee: ME.email, stage: "found" }).select().single(), salesT("db.add"));
      LEADS.unshift(r); d.remove(); drawWork(); openLead(r.id);
    } catch (e) {}
  };
}
async function openLead(id) {
  let l = leadById(id); if (!l) return;
  const LOGN = { created: salesT("log.created"), stage: salesT("log.stage"), assignee: salesT("log.assignee"), shop: salesT("log.shop") };
  const stName = k => { const c = LEAD_COLS.find(c => c[3].includes(k)); return c ? salesT("col." + c[0]) : k; };
  $("layer").innerHTML = `<div class="overlay" id="ov"><div class="panel notranslate" role="dialog" aria-label="${salesT("lead.aria")}">
    <div class="panel-head"><h2>🤝 ${esc(l.name)}</h2><span class="st requested" id="lSt"></span><button class="btn" id="pCancel">${salesT("c.close")}</button></div>
    <div class="panel-body">
      <div class="box"><h3>${salesT("lead.stages")}</h3><div class="btn-row" id="lStages"></div></div>
      <div class="box"><h3>${salesT("f.next")}</h3>
        <div class="two"><label class="f"><span>${salesT("lead.what")}</span><input id="lNext" value="${esc(l.next_action || "")}" placeholder="${salesT("lead.nextPh")}"></label>
          <label class="f"><span>${salesT("lead.when")}</span><input type="date" id="lDate" value="${esc(l.next_date || "")}"></label></div></div>
      <div class="box"><h3>${salesT("lead.info")}</h3>
        <div class="three"><label class="f"><span>${salesT("f.name")}</span><input id="lName" value="${esc(l.name)}"></label>
          <label class="f"><span>${salesT("f.city")}</span><select id="lCity"><option value="">-</option>${CITIES.map(c => `<option value="${c.id}" ${c.id === l.city ? "selected" : ""}>${esc(c.name.ko)}</option>`).join("")}</select></label>
          <label class="f"><span>${salesT("f.cat")}</span><select id="lCat"><option value="">-</option>${CATEGORY_DETAIL.map(c => `<option value="${c.id}" ${c.id === l.cat ? "selected" : ""}>${esc(c.name.ko)}</option>`).join("")}</select></label></div>
        <div class="three"><label class="f"><span>${salesT("f.person")}</span><input id="lPerson" value="${esc(l.person || "")}" placeholder="${salesT("lead.personPh")}"></label>
          <label class="f"><span>${salesT("f.contact")}</span><input id="lContact" value="${esc(l.contact || "")}"></label>
          <label class="f"><span>${salesT("f.rate")}</span><input type="number" id="lRate" min="0" max="100" step="0.5" value="${l.rate ?? ""}" placeholder="${salesT("lead.ratePh")}"></label></div>
        <div class="two"><label class="f"><span>${salesT("f.ours")}</span><select id="lWho">${adminOpts(l.assignee, salesT("c.unset"), salesT("c.me"))}</select></label>
          <label class="f"><span>${salesT("f.map")}</span><input id="lMap" value="${esc(l.map || "")}"></label></div>
        <div class="f"><span>${salesT("lead.memo")} <small class="hint">${salesT("lead.memoHint")}</small></span><div id="lMemo" class="re"></div></div>
        <div class="la"><div class="la-row"><button class="btn main" id="lSave">${salesT("c.save")}</button><span class="la-grp" id="lShopBox"></span></div>
          <div class="la-link" id="lLinkBox"></div>
          <div class="la-row la-del"><button class="btn danger" id="lDel">${salesT("c.del")}</button></div></div>
      </div>
      <div class="box" id="lSales" hidden></div>
      <div class="box"><h3>${salesT("lead.tasks")} <small>${salesT("lead.tasksSub")}</small></h3><div id="lTasks"></div><div class="btn-row"><button class="btn sm" id="lTaskAdd">${salesT("lead.taskAdd")}</button></div></div>
      <div class="box"><h3>${salesT("lead.files")} <small>${salesT("lead.filesSub")}</small></h3><div id="lFiles"></div></div>
      <div class="box"><h3>${salesT("lead.cmt")} <small>${salesT("lead.cmtSub")}</small></h3><div id="lCmt"></div></div>
      <div class="box"><h3>${salesT("lead.log")} <small>${salesT("lead.logSub")}</small></h3>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><select id="logK" style="padding:8px;border:1px solid var(--line);border-radius:9px">${Object.keys(LOGK).map(k => `<option value="${k}">${salesT("log." + k)}</option>`).join("")}</select>
          <input id="logIn" placeholder="${salesT("lead.logPh")}" style="flex:1;min-width:0;padding:9px 11px;border:1px solid var(--line);border-radius:9px"><button class="btn" id="logAdd">${salesT("lead.logAdd")}</button></div>
        <ul class="tl" id="lLog"><li>${salesT("c.loading")}</li></ul></div>
    </div></div></div>`;
  const close = () => { $("layer").innerHTML = ""; if (TAB === "work" || TAB === "sales") drawWork(); };
  $("pCancel").onclick = close; $("ov").onclick = e => { if (e.target.id === "ov") close(); };
  const led = richEditor($("lMemo"), l.memo || "");
  if (!(typeof IS_FIELD === "function" && IS_FIELD())) { commentBox($("lCmt"), "lead", l.id); fileBox($("lFiles"), "lead", l.id); }
  const save = async (patch, msg = salesT("c.saved")) => {
    try { const r = await q(sb.from("leads").update(patch).eq("id", l.id).select().single()); LEADS[LEADS.indexOf(l)] = r; l = r; toast(msg); drawHead(); loadLog(); } catch (e) {}
  };
  function drawHead() {
    $("lSt").textContent = (LEAD_COLS.find(c => c[0] === leadCol(l)) ? salesT("col." + leadCol(l)) : stName(l.stage)) + (l.is_test ? salesT("lead.testTag") : "");
    if (window.salesMount) { try { window.salesMount($("lSales"), l, { save, log: loadLog }); } catch (e) { console.error(e); } }
    $("lStages").innerHTML = LEAD_COLS.map(([k]) => `<button class="btn st-btn ${leadCol(l) === k ? "cur" : ""}" data-s="${k}">${salesT("col." + k)}</button>`).join("");
    $("lStages").querySelectorAll("[data-s]").forEach(b => b.onclick = () => { { const def = LEAD_COLS.find(c => c[0] === b.dataset.s); if (leadCol(l) !== b.dataset.s) { const lk = leadLocked(l, b.dataset.s); if (lk) { toast(lk, 7000); return; } save({ stage: def[3].includes(l.stage) ? l.stage : b.dataset.s }, salesT("lead.moved", { col: salesT("col." + def[0]) })); } } });
    const sh = l.shop_id && shopById(l.shop_id);
    $("lShopBox").innerHTML = sh ? `<button class="btn" id="lShopOpen">${salesT("lead.shopOpen", { name: esc(sh.name.ko) })}</button>${typeof IS_FIELD === "function" && IS_FIELD() ? "" : `<button class="btn" id="lTestBtn" title="${salesT("lead.testBtnT")}">${l.is_test ? salesT("lead.testOff") : salesT("lead.testOn")}</button>`}` : `<button class="btn la-reg" id="lShopNew">${salesT("lead.shopNew")}</button>`;
    $("lLinkBox").innerHTML = sh ? "" : `<select id="lShopLink" data-ss aria-label="${esc(salesT("lead.linkOpt"))}"><option value="">${salesT("lead.linkOpt")}</option>${shops.map(s => `<option value="${esc(s.id)}">${esc(s.name.ko)}</option>`).join("")}</select>`;
    if ($("lTestBtn")) $("lTestBtn").onclick = async () => {
      const r = await sb.from("shop_private").upsert({ shop_id: l.shop_id, is_test: !l.is_test }, { onConflict: "shop_id" });
      if (r.error) { dbErr(r.error, salesT("c.save")); return; }
      const g = await sb.from("leads").select("*").eq("id", l.id).single();
      if (!g.error) { LEADS[LEADS.indexOf(l)] = g.data; l = g.data; }
      toast(l.is_test ? salesT("lead.testedOn") : salesT("lead.testedOff")); drawHead();
    };
    if ($("lShopOpen")) $("lShopOpen").onclick = () => { $("layer").innerHTML = ""; showTab("shops"); openEditor(sh.id); };
    if ($("lShopLink")) $("lShopLink").onchange = e => { if (e.target.value) save({ shop_id: e.target.value }, salesT("lead.linked")); };
    if ($("lShopNew")) $("lShopNew").onclick = () => {
      const lid = l.id, pre = { ...blankShop(), id: slug(l.name), name: { ko: l.name, en: "", vi: "" }, city: l.city || CITIES[0].id, cat: l.cat || CATEGORY_DETAIL[0].id, map: l.map || "" };
      $("layer").innerHTML = "";
      openEditor(null, pre, { rate: l.rate, contract: { person: l.person || "", phone: l.contact || "" }, onSaved: async s => {
        const cur = leadById(lid);
        const r = await sb.from("leads").update({ shop_id: s.id, stage: cur && ["found", "target", "contacted", "meeting", "positive", "negotiating"].includes(cur.stage) ? "negotiating" : cur.stage }).eq("id", lid).select().single();
        if (!r.error) LEADS[LEADS.indexOf(cur)] = r.data;
        toast(salesT("lead.registered"), 5000);
      } });
    };
    const ts = TASKS.filter(x => x.lead_id === l.id).sort((a, b) => (a.status === "done") - (b.status === "done"));
    $("lTasks").innerHTML = ts.map(x => `<div class="lt-row ${x.status === "done" ? "done" : ""}" data-t="${x.id}"><span>${x.status === "done" ? "☑" : "☐"}</span><b>${esc(x.title)}</b>${x.due ? `<span class="hint">${salesDate(x.due)}</span>` : ""}<span class="hint">${esc(who(x.assignee))}</span></div>`).join("") || `<div class="hint">${salesT("lead.noTask")}</div>`;
    $("lTasks").querySelectorAll("[data-t]").forEach(r => r.onclick = () => editTask(r.dataset.t, { _after: drawHead }));
  }
  $("lTaskAdd").onclick = () => editTask(null, { lead_id: l.id, shop_id: l.shop_id, assignee: ME.email, _after: drawHead });
  $("lSave").onclick = () => save({ name: $("lName").value.trim() || l.name, city: $("lCity").value || null, cat: $("lCat").value || null, person: $("lPerson").value.trim() || null,
    contact: $("lContact").value.trim() || null, rate: $("lRate").value === "" ? null : +$("lRate").value, assignee: $("lWho").value || null, map: $("lMap").value.trim() || null,
    memo: led.get(), next_action: $("lNext").value.trim() || null, next_date: $("lDate").value || null });
  $("lNext").onchange = $("lDate").onchange = () => save({ next_action: $("lNext").value.trim() || null, next_date: $("lDate").value || null }, salesT("lead.nextSaved"));
  $("lDel").onclick = () => { confirmBox(salesT("lead.delQ", { name: l.name }), async () => {
    const r = await sb.from("leads").delete().eq("id", l.id); if (r.error) { dbErr(r.error, salesT("db.del")); return; }
    LEADS = LEADS.filter(x => x.id !== l.id); close();
  }, salesT("lead.delDesc"), salesT("c.del")); const ov = document.body.lastElementChild; if (ov && ov.querySelector("[data-no]")) { ov.classList.add("notranslate"); ov.querySelector("[data-no]").textContent = salesT("c.cancel"); } };
  const addLog = async () => {
    const v = $("logIn").value.trim(); if (!v) return;
    const r = await sb.from("lead_logs").insert({ lead_id: l.id, kind: $("logK").value, body: v });
    if (r.error) { dbErr(r.error); return; }
    $("logIn").value = ""; await sb.from("leads").update({ memo: l.memo }).eq("id", l.id); loadLog();
  };
  $("logAdd").onclick = addLog; $("logIn").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) addLog(); };
  async function loadLog() {
    const r = await sb.from("lead_logs").select("*").eq("lead_id", l.id).order("at", { ascending: false });
    $("lLog").innerHTML = (r.data || []).map(g => {
      let txt = (LOGK[g.kind] ? salesT("log." + g.kind) : "") || LOGN[g.kind] || g.kind;
      if (g.kind === "stage") txt += `: ${stName(g.detail.from)} → <b>${stName(g.detail.to)}</b>`;
      else if (g.kind === "assignee") txt += `: ${esc(who(g.detail.from))} → <b>${esc(who(g.detail.to))}</b>`;
      else if (g.kind === "shop") { const s = shopById(g.detail.shop_id); txt += `: ${esc(s ? s.name.ko : g.detail.shop_id)}`; }
      return `<li><time>${salesDt(g.at)}</time><div><span class="who adm">${esc(g.actor)}</span> · ${txt}${g.body ? `<br>${esc(g.body)}` : ""}</div></li>`;
    }).join("") || `<li>${salesT("c.none")}</li>`;
  }
  drawHead(); loadLog();
}

/* ---------- 끌어서 옮기기 ---------- */
// 카드 순서: 사용자가 옮긴 자리(pos)가 있으면 그것, 없으면 작성한 시간 순서
const ordKey = x => x.pos != null ? +x.pos : Date.parse(x.created_at || 0);
let POS_OK = true;
// 옮기기가 실패하면 조용히 넘기지 않고 이유를 보여 줘요
function moveWhy(e) {
  const m = String((e && e.message) || ""), c = String((e && e.code) || "");
  const why = /check constraint|violates|23514/i.test(m + c) ? "단계 값을 DB 가 받아 주지 않아요 (SQL 실행 필요)" : /row-level|permission|policy|42501|not allowed|jwt/i.test(m + c) ? "권한이 없거나 로그인이 끝났어요 (다시 로그인해 주세요)" : /fetch|network|failed to fetch/i.test(m) ? "인터넷 연결을 확인해 주세요" : m || "알 수 없는 오류";
  return "옮기지 못했어요 · " + why;
}
async function movePatch(table, id, patch) {
  if (!POS_OK) delete patch.pos;
  if (!Object.keys(patch).length) return null;
  let r = await sb.from(table).update(patch).eq("id", id).select().single();
  if (r.error && /pos/.test(r.error.message || "") && "pos" in patch) {   // 아직 DB에 순서 칸이 없을 때
    POS_OK = false; toast("순서 저장 칸이 아직 없어요. 사장님이 order.sql을 실행하면 순서가 저장돼요", 4500);
    delete patch.pos; if (!Object.keys(patch).length) return null;
    r = await sb.from(table).update(patch).eq("id", id).select().single();
  }
  if (r.error) { console.error(r.error); toast(moveWhy(r.error), 7000); return null; }
  return r.data;
}
// 놓은 자리의 앞뒤 카드 사이 값으로 순서를 정해요
function dropPos(col, y, dragId) {
  const cards = [...col.querySelectorAll(".kcard")].filter(c => c.dataset.id !== dragId);
  const i = cards.findIndex(c => { const r = c.getBoundingClientRect(); return y < r.top + r.height / 2; });
  const k = c => +c.dataset.k;
  if (!cards.length) return { pos: Date.now(), before: null };
  if (i === -1) return { pos: k(cards[cards.length - 1]) + 60000, before: null };
  if (i === 0) return { pos: k(cards[0]) - 60000, before: cards[0] };
  return { pos: (k(cards[i - 1]) + k(cards[i])) / 2, before: cards[i] };
}
function bindKanban(kind, onMove, onOpen) {
  let dragId = null;
  const cols = [...$("kb").querySelectorAll(".kcol")].map(k => [k.dataset.col, (k.querySelector(".khead b") || {}).textContent || k.dataset.col]);
  $("kb").querySelectorAll(".kcard").forEach(c => {
    // ▸ 버튼: 끌지 않고 바로 다른 칸으로 옮기기
    const here = c.closest(".kcol").dataset.col, mv = document.createElement("button");
    mv.type = "button"; mv.className = "kmove"; mv.title = "다른 칸으로 옮기기"; mv.textContent = "이동 ▸"; c.appendChild(mv);
    mv.onclick = e => {
      e.stopPropagation(); document.querySelectorAll(".kmove-menu").forEach(m => m.remove());
      const m = document.createElement("div"); m.className = "kmove-menu";
      m.innerHTML = cols.filter(([k]) => k !== here).map(([k, n]) => `<button type="button" data-to="${esc(k)}">→ ${esc(n)}</button>`).join("");
      document.body.appendChild(m);   // 칸 밖으로 잘리지 않게 화면 위에 띄워요
      const r = mv.getBoundingClientRect(), h = m.offsetHeight;
      m.style.left = Math.max(8, r.right - m.offsetWidth) + "px";
      m.style.top = (r.bottom + 4 + h > innerHeight ? r.top - 4 - h : r.bottom + 4) + "px";
      addEventListener("scroll", () => m.remove(), { once: true, capture: true });
      m.querySelectorAll("[data-to]").forEach(b => b.onclick = ev => { ev.stopPropagation(); m.remove();
        const tc = $("kb").querySelector(`.kcol[data-col="${CSS.escape(b.dataset.to)}"]`), ks = tc ? [...tc.querySelectorAll(".kcard")].map(x => +x.dataset.k) : [];
        onMove(c.dataset.id, b.dataset.to, ks.length ? Math.max(...ks) + 60000 : Date.now()); });
      setTimeout(() => document.addEventListener("click", () => m.remove(), { once: true }), 0);
    };
    c.onclick = () => onOpen(c.dataset.id);
    c.ondragstart = e => { dragId = c.dataset.id; c.classList.add("drag"); e.dataTransfer.effectAllowed = "move"; try { e.dataTransfer.setData("text/plain", dragId); } catch (err) {} };
    c.ondragend = () => { c.classList.remove("drag"); clearMarks(); };
  });
  const clearMarks = () => $("kb").querySelectorAll(".kcol").forEach(x => { x.classList.remove("over", "drop-end"); x.querySelectorAll(".drop-before").forEach(y => y.classList.remove("drop-before")); });
  $("kb").querySelectorAll(".kcol").forEach(col => {
    col.ondragover = e => {
      e.preventDefault(); const p = dropPos(col, e.clientY, dragId);
      $("kb").querySelectorAll(".drop-before").forEach(y => { if (y !== p.before) y.classList.remove("drop-before"); });
      $("kb").querySelectorAll(".kcol").forEach(x => { if (x !== col) x.classList.remove("over", "drop-end"); });
      col.classList.add("over"); col.classList.toggle("drop-end", !p.before); if (p.before) p.before.classList.add("drop-before");
    };
    col.ondragleave = e => { if (!col.contains(e.relatedTarget)) { col.classList.remove("over", "drop-end"); col.querySelectorAll(".drop-before").forEach(y => y.classList.remove("drop-before")); } };
    col.ondrop = e => { e.preventDefault(); const id = dragId || e.dataTransfer.getData("text/plain"); const p = dropPos(col, e.clientY, id); clearMarks(); if (id) onMove(id, col.dataset.col, p.pos); };
  });
}

/* ---------- 댓글 ---------- */
// 본문 문구에 단 댓글: 본문에는 <mark class="cmark" data-c="ID">, 댓글 맨 앞에는 ⟦q:ID|인용문⟧
const QRE = /^⟦q:([a-z0-9-]+)\|([^⟧]*)⟧\s*/i;
const cmtQuote = t => { const m = String(t || "").match(QRE); return m ? { id: m[1], quote: m[2], rest: t.slice(m[0].length) } : null; };
const cmtPlain = t => String(t || "").replace(QRE, (m, id, q) => `“${q}” `);
const cmtHtml = t => esc(t).replace(/@([\w.\-가-힣]+)/g, '<b class="mention">@$1</b>').replace(/\n/g, "<br>");
// 📎 첨부파일 (비공개 저장소 'files'): 관리자만, 누를 때마다 5분짜리 임시 링크
const FILE_TYPES = { pdf: "application/pdf", doc: "application/msword", docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xls: "application/vnd.ms-excel", xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  ppt: "application/vnd.ms-powerpoint", pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  hwp: "application/x-hwp", hwpx: "application/vnd.hancom.hwpx", txt: "text/plain", csv: "text/csv",
  jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", heic: "image/heic" };
const FILE_MAX = 10 * 1024 * 1024;
const fileIcon = n => { const e = (n.split(".").pop() || "").toLowerCase(); return e === "pdf" ? "📕" : /docx?|hwpx?|txt/.test(e) ? "📄" : /xlsx?|csv/.test(e) ? "📊" : /pptx?/.test(e) ? "📽️" : /jpe?g|png|webp|heic/.test(e) ? "🖼️" : "📎"; };
const fileSize = b => b >= 1048576 ? (b / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(b / 1024)) + "KB";
async function fileBox(host, type, id) {
  host.innerHTML = `<div class="files"><div class="file-list"><div class="hint">불러오는 중…</div></div>
    <label class="btn sm file-add">📎 파일 올리기<input type="file" multiple hidden accept="${Object.keys(FILE_TYPES).map(e => "." + e).join(",")}"></label>
    <span class="hint">PDF·워드·엑셀·한글·사진, 한 파일 10MB까지 · 관리자만 열 수 있어요</span></div>`;
  const list = host.querySelector(".file-list"), inp = host.querySelector("input[type=file]");
  const load = async () => {
    const r = await sb.from("attachments").select("*").eq("target_type", type).eq("target_id", id).order("created_at");
    if (r.error) { list.innerHTML = /attachments|PGRST205|42P01/.test(r.error.message + r.error.code) ? `<div class="hint">⚠️ 파일 기능을 쓰려면 Supabase에서 <b>supabase/files.sql</b>을 한 번 실행해 주세요.</div>` : `<div class="hint">불러오지 못했어요</div>`; inp.disabled = true; return; }
    list.innerHTML = r.data.map(f => { const mine = f.uploaded_by === (ME.email || "").toLowerCase();
      return `<div class="file" data-f="${f.id}"><button type="button" class="file-open" title="열기 (5분짜리 임시 링크)">${fileIcon(f.name)} <b>${esc(f.name)}</b></button>
        <span class="hint">${fileSize(f.size)} · ${esc(who(f.uploaded_by || ""))} · ${dt(f.created_at)}</span>${mine ? `<button type="button" class="file-del" title="지우기">✕</button>` : ""}</div>`; }).join("");
    r.data.forEach(f => { const el = list.querySelector(`[data-f="${f.id}"]`);
      el.querySelector(".file-open").onclick = async () => {
        const w = window.open("", "_blank");   // 팝업 차단을 피하려고 먼저 창을 열어요
        const u = await sb.storage.from("files").createSignedUrl(f.path, 300, /^image\/|pdf/.test(f.mime || "") ? undefined : { download: f.name });
        if (u.error) { if (w) w.close(); dbErr(u.error, "파일 열기"); return; }
        if (w) w.location = u.data.signedUrl; else location.href = u.data.signedUrl;
      };
      const del = el.querySelector(".file-del");
      if (del) del.onclick = () => confirmBox(`"${f.name}" 파일을 지울까요?`, async () => {
        const a = await sb.from("attachments").delete().eq("id", f.id); if (a.error) { dbErr(a.error, "삭제"); return; }
        await sb.storage.from("files").remove([f.path]); toast("파일을 지웠어요"); load();
      }, "지운 파일은 되살릴 수 없어요.");
    });
  };
  inp.onchange = async () => {
    const files = [...inp.files]; inp.value = ""; if (!files.length) return;
    const bad = [], done = [];
    list.insertAdjacentHTML("beforeend", `<div class="hint up-ing">⏳ 올리는 중… (${files.length}개)</div>`);
    for (const file of files) {
      const ext = (file.name.split(".").pop() || "").toLowerCase(), mime = FILE_TYPES[ext];
      if (!mime) { bad.push(`${file.name} (올릴 수 없는 종류)`); continue; }
      if (file.size > FILE_MAX) { bad.push(`${file.name} (10MB 초과: ${fileSize(file.size)})`); continue; }
      // 저장소 주소에는 한글을 못 써서 영문 이름으로 저장하고, 원래 이름은 표에 따로 적어요
      const path = `${type}/${id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await sb.storage.from("files").upload(path, file, { contentType: mime, upsert: false });
      if (up.error) { dbErr(up.error, "파일 올리기"); continue; }
      const a = await sb.from("attachments").insert({ target_type: type, target_id: id, path, name: file.name.slice(0, 200), size: file.size, mime });
      if (a.error) { await sb.storage.from("files").remove([path]); dbErr(a.error, "파일 올리기"); continue; }
      done.push(file.name);
    }
    if (bad.length) toast(`못 올린 파일: ${bad.join(", ")}`, 5000); else if (done.length) toast(`📎 ${done.length}개 올렸어요`);
    load();
  };
  // 파일을 끌어다 놓아도 올라가요
  host.addEventListener("dragover", e => { if (e.dataTransfer && [...e.dataTransfer.types].includes("Files")) { e.preventDefault(); host.classList.add("drop"); } });
  host.addEventListener("dragleave", () => host.classList.remove("drop"));
  host.addEventListener("drop", e => { if (!e.dataTransfer || !e.dataTransfer.files.length) return; e.preventDefault(); host.classList.remove("drop"); const dt2 = new DataTransfer(); [...e.dataTransfer.files].forEach(f => dt2.items.add(f)); inp.files = dt2.files; inp.onchange(); });
  load();
}

async function commentBox(host, type, id, opts = {}) {
  host.innerHTML = `<div class="cmts"><div class="cmt-list"><div class="hint">불러오는 중…</div></div>
    <div class="cmt-quote" hidden></div>
    <div class="cmt-new"><span class="av me">${esc(who(ME.email).slice(0, 1).toUpperCase())}</span>
      <div class="at-wrap"><textarea rows="1" placeholder="댓글 달기… (@를 치면 사람 목록이 떠요, Ctrl+Enter로 등록)"></textarea></div><button type="button" class="btn sm main">등록</button></div>
    ${ADMINS.length > 1 ? `<div class="hint">언급하기: ${ADMINS.filter(a => a.email !== ME.email).map(a => `<button type="button" class="mention-pick" data-m="${esc(who(a.email))}">@${esc(who(a.email))}</button>`).join(" ")}</div>` : ""}</div>`;
  const list = host.querySelector(".cmt-list"), ta = host.querySelector("textarea"), btn = host.querySelector(".cmt-new .btn");
  ta.oninput = () => { ta.style.height = "auto"; ta.style.height = Math.min(ta.scrollHeight, 160) + "px"; };
  async function load() {
    const r = await sb.from("comments").select("*").eq("target_type", type).eq("target_id", id).order("created_at");
    if (r.error) { list.innerHTML = `<div class="hint">댓글을 불러오지 못했어요. (SQL을 다시 실행했는지 확인해 주세요)</div>`; return; }
    CMT_N[id] = r.data.length;
    const ed = opts.editor && opts.editor.el;
    list.innerHTML = r.data.map(c => {
      const mine = c.author_email === (ME.email || "").toLowerCase(), name = who(c.author_email || (c.author || "").replace(/^관리자 /, ""));
      const qd = cmtQuote(c.body), live = qd && ed && ed.querySelector(`mark.cmark[data-c="${qd.id}"]`);
      return `<div class="cmt" data-c="${c.id}" ${qd ? `data-q="${esc(qd.id)}"` : ""}><span class="av">${esc(name.slice(0, 1).toUpperCase())}</span><div class="cmt-b">
        <div class="cmt-h"><b>${esc(name)}</b><time>${dt(c.created_at)}${c.edited_at ? " · 수정됨" : ""}</time><span class="cmt-act">${live ? `<button type="button" data-res title="본문 형광 표시를 지워요">✓ 해결</button>` : ""}${mine ? `<button type="button" data-e>수정</button><button type="button" data-d>삭제</button>` : ""}</span></div>
        ${qd ? `<div class="cmt-q ${live ? "" : "gone"}" data-goto="${esc(qd.id)}">“${esc(qd.quote)}”${live ? "" : ` <small>(해결됨)</small>`}</div>` : ""}
        <div class="cmt-t">${cmtHtml(qd ? qd.rest : c.body)}</div></div></div>`;
    }).join("") || `<div class="hint">아직 댓글이 없어요. 메모에서 글자를 드래그하면 그 문구에 댓글을 달 수 있어요.</div>`;
    list.querySelectorAll("[data-goto]").forEach(q => q.onclick = () => { const m = ed && ed.querySelector(`mark.cmark[data-c="${q.dataset.goto}"]`); if (!m) return; m.scrollIntoView({ block: "center", behavior: "smooth" }); m.classList.add("flash"); setTimeout(() => m.classList.remove("flash"), 1400); });
    list.querySelectorAll("[data-res]").forEach(b => b.onclick = () => { const qid = b.closest("[data-q]").dataset.q; ed.querySelectorAll(`mark.cmark[data-c="${qid}"]`).forEach(m => m.replaceWith(...m.childNodes)); opts.onAnchor && opts.onAnchor(); load(); });
    list.querySelectorAll("[data-c]").forEach(el => {
      const c = r.data.find(x => x.id === el.dataset.c);
      const e = el.querySelector("[data-e]"), dl = el.querySelector("[data-d]"), qd = cmtQuote(c.body);
      if (e) e.onclick = () => {
        const t = el.querySelector(".cmt-t"); t.innerHTML = `<textarea rows="2" style="width:100%">${esc(qd ? qd.rest : c.body)}</textarea><div class="btn-row"><button type="button" class="btn sm main" data-s>저장</button><button type="button" class="btn sm" data-x>취소</button></div>`;
        t.querySelector("[data-x]").onclick = load;
        t.querySelector("[data-s]").onclick = async () => { const v = t.querySelector("textarea").value.trim(); if (!v) return;
          const u = await sb.from("comments").update({ body: (qd ? `⟦q:${qd.id}|${qd.quote}⟧ ` : "") + v }).eq("id", c.id); if (u.error) { dbErr(u.error); return; } load(); };
      };
      if (dl) dl.onclick = () => confirmBox("이 댓글을 지울까요?", async () => { const u = await sb.from("comments").delete().eq("id", c.id); if (u.error) { dbErr(u.error, "삭제"); return; } load(); });
    });
  }
  // 본문 문구 인용 (메모에서 글자를 드래그 → 💬 댓글)
  const qbox = host.querySelector(".cmt-quote"); let pend = null;
  const setQuote = (qid, text) => { pend = qid ? { id: qid, quote: text.replace(/[|⟦⟧]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80) } : null;
    qbox.hidden = !pend; if (pend) { qbox.innerHTML = `<span>💬 “${esc(pend.quote)}” 에 댓글</span><button type="button" title="취소">✕</button>`;
      qbox.querySelector("button").onclick = () => { const ed = opts.editor && opts.editor.el; if (ed) ed.querySelectorAll(`mark.cmark[data-c="${pend.id}"]`).forEach(m => m.replaceWith(...m.childNodes)); setQuote(null); }; ta.focus(); } };
  const send = async () => {
    const v = ta.value.trim(); if (!v) return; btn.disabled = true;
    const body = (pend ? `⟦q:${pend.id}|${pend.quote}⟧ ` : "") + v;
    const r = await sb.from("comments").insert({ target_type: type, target_id: id, body });
    btn.disabled = false; if (r.error) { dbErr(r.error, "댓글 등록"); return; }
    const anchored = !!pend; ta.value = ""; ta.style.height = "auto"; setQuote(null);
    if (anchored && opts.onAnchor) await opts.onAnchor();   // 본문 형광 표시를 바로 저장
    load();
  };
  host._quote = setQuote; host._reload = load;
  host.querySelectorAll(".mention-pick").forEach(m => m.onclick = () => { ta.value = (ta.value && !/\s$/.test(ta.value) ? ta.value + " " : ta.value) + "@" + m.dataset.m + " "; ta.focus(); ta.oninput(); });
  atPicker(ta, (a, q) => { const pos = ta.selectionStart, head = ta.value.slice(0, pos), at = head.lastIndexOf("@");
    const before = head.slice(0, at) + "@" + who(a.email) + " "; ta.value = before + ta.value.slice(pos); ta.selectionStart = ta.selectionEnd = before.length; ta.focus(); ta.oninput(); }, { skip: a => a.email === ME.email });
  btn.onclick = send;
  ta.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && !e.isComposing) { e.preventDefault(); send(); } };
  load();
}

/* ---------- 알림 ---------- */
let NOTIS = [], NOTIS_DONE = null, notiSeen = null, NOTI_DONE_OK = true;   // NOTI_DONE_OK: universe196(done_at 칸) 실행 전에는 false
const NK = { mention: ["📣", "나를 언급했어요"], assign: ["👤", "담당자로 지정했어요"], ref: ["👥", "참조로 넣었어요"], comment: ["💬", "댓글을 달았어요"], done: ["✅", "완료했어요"] };
const notiHide = () => `(${NOTI_HIDE_TYPES.join(",")})`;
async function loadNotis(firstTime) {
  let q = sb.from("notifications").select("*").not("target_type", "in", notiHide());
  if (NOTI_DONE_OK) q = q.is("done_at", null);   // 완료된 알림은 기본 목록 · 숫자에서 빠져요 (읽음과는 따로예요)
  let r = await q.order("created_at", { ascending: false }).limit(60);
  if (r.error && NOTI_DONE_OK) { NOTI_DONE_OK = false; r = await sb.from("notifications").select("*").not("target_type", "in", notiHide()).order("created_at", { ascending: false }).limit(60); }
  if (r.error) return;
  const before = new Set(NOTIS.map(n => n.id));
  NOTIS = r.data.filter(n => !NOTI_HIDE_TYPES.includes(n.target_type)); $("bell").hidden = false;
  const unread = NOTIS.filter(n => !n.read_at);
  $("cntBell").textContent = unread.length || "";
  if (!firstTime) unread.filter(n => !before.has(n.id)).slice(0, 3).forEach(n => toast(`${NK[n.kind] ? NK[n.kind][0] : "🔔"} ${who((n.actor || "").replace(/^관리자 /, ""))}님이 ${NK[n.kind] ? NK[n.kind][1] : "알림"}: ${n.title || ""}`, 5000));
  if (!$("noti").hidden) drawNotis();
}
const niHtml = (n, done) => {
  const [ic, txt] = NK[n.kind] || ["🔔", ""];
  return `<div class="ni ${n.read_at || done ? "" : "unread"}" data-n="${n.id}"><span class="ic">${ic}</span><div class="tx">
      <b>${esc(n.title || (n.target_type === "lead" ? "영업 업체" : "할 일"))}</b>
      <div>${esc(who((n.actor || "").replace(/^관리자 /, "")))}님이 ${txt}</div>${n.body && (n.kind === "mention" || n.kind === "comment") ? `<p>${esc(cmtPlain(n.body))}</p>` : ""}<time>${dt(n.created_at)}</time></div>${done || !NOTI_DONE_OK ? "" : `<button class="ni-done" data-nd="${n.id}" title="완료 처리 (목록에서 빼요)">✓ 완료</button>`}<span class="dot"></span></div>`;
};
async function loadNotisDone() {
  const since = new Date(Date.now() - 7 * 864e5).toISOString();
  const r = await sb.from("notifications").select("*").not("target_type", "in", notiHide()).not("done_at", "is", null).gte("done_at", since).order("done_at", { ascending: false }).limit(40);
  NOTIS_DONE = r.error ? [] : r.data.filter(n => !NOTI_HIDE_TYPES.includes(n.target_type));
  const host = $("notiDoneBody"); if (host) { host.innerHTML = NOTIS_DONE.map(n => niHtml(n, true)).join("") || `<div class="empty" style="padding:14px">최근 7일 안에 완료된 알림이 없어요</div>`; bindNotis(host); }
}
async function notiDone(ids) {   // 완료 = 보기에서만 빼요 (삭제 아님)
  if (!ids.length) return;
  const r = await sb.from("notifications").update({ done_at: new Date().toISOString(), done_src: "manual" }).in("id", ids);
  if (r.error) { toast("완료 처리에 실패했어요"); return; }
  NOTIS_DONE = null; await loadNotis(true); drawNotis();
}
function bindNotis(box) {
  box.querySelectorAll("[data-nd]").forEach(bt => bt.onclick = e => { e.stopPropagation(); notiDone([bt.dataset.nd]); });
  box.querySelectorAll("[data-n]").forEach(el => el.onclick = async () => {
    const n = NOTIS.find(x => x.id === el.dataset.n) || (NOTIS_DONE || []).find(x => x.id === el.dataset.n); if (!n) return;
    $("noti").hidden = true;
    if (!n.read_at) { await sb.from("notifications").update({ read_at: new Date().toISOString() }).eq("id", n.id); n.read_at = new Date().toISOString(); $("cntBell").textContent = NOTIS.filter(x => !x.read_at).length || ""; }
    await loadWork();
    if (n.target_type === "task") { if (!TASKS.find(t => t.id === n.target_id)) { toast("지워진 할 일이에요"); return; } workView = "tasks"; showTab("work"); editTask(n.target_id); }
    else { if (!leadById(n.target_id)) { toast("지워진 영업 카드예요"); return; } showTab("sales"); openLead(n.target_id); }
  });
}
function drawNotis() {
  const box = $("noti");
  const wasOpen = !!(box.querySelector("#notiDone") || {}).open;
  box.innerHTML = `<div class="noti-h"><b>알림</b><span><button id="notiAll">모두 읽음</button>${NOTI_DONE_OK ? `<button id="notiAllDone" title="지금 목록의 알림을 모두 완료 처리 (삭제 아님)">모두 완료</button>` : ""}</span></div>` + (NOTIS.map(n => niHtml(n, false)).join("") || `<div class="empty" style="padding:24px">알림이 없어요</div>`)
    + (NOTI_DONE_OK ? `<details id="notiDone" class="noti-dn"${wasOpen ? " open" : ""}><summary>완료된 알림 보기 <small>최근 7일</small></summary><div id="notiDoneBody"></div></details>` : "");
  $("notiAll").onclick = async e => { e.stopPropagation(); await sb.from("notifications").update({ read_at: new Date().toISOString() }).is("read_at", null).not("target_type", "in", notiHide()); await loadNotis(true); drawNotis(); };
  const ad = $("notiAllDone"); if (ad) ad.onclick = e => { e.stopPropagation(); notiDone(NOTIS.map(n => n.id)); };
  const dn = $("notiDone"); if (dn) { dn.ontoggle = () => { if (dn.open) loadNotisDone(); }; if (dn.open) loadNotisDone(); }
  bindNotis(box);
}
function initNotis() {
  $("bell").onclick = e => { e.stopPropagation(); const b = $("noti"); b.hidden = !b.hidden; if (!b.hidden) drawNotis(); };
  document.addEventListener("click", e => { if (!$("noti").hidden && !e.target.closest(".bell-wrap")) $("noti").hidden = true; });
  loadNotis(true);
  setInterval(() => { if (!document.hidden) loadNotis(false); }, 30000);
}


/* ---------- 📓 노트: 칸반 말고 자유롭게 쓰는 문서 (편집 도구는 할 일과 같아요) ---------- */
let noteSel = null, noteQ = "", noteF = "all", noteEd = null, noteBase = null, noteDirty = false, noteTimer = 0, noteSaving = false;
const noteFolders = () => [...new Set((NOTES || []).map(n => n.folder).filter(Boolean))].sort();
const noteMine = n => String(n.owner || "").toLowerCase() === String(ME.email || "").toLowerCase();
function drawNotes() {
  const host = $("tab-work");
  const seg = `<div class="seg"><button data-v="tasks">✅ 할 일 보드</button><button data-v="notes" class="on">📓 노트</button></div>`;
  if (NOTES == null) {
    host.innerHTML = `<div class="work-top">${seg}</div><div class="uni-err" style="margin-top:12px">노트를 쓰려면 Supabase 에서 <b>supabase/universe12.sql</b> 을 한 번 실행해 주세요.</div>`;
    host.querySelectorAll("[data-v]").forEach(b => b.onclick = () => noteLeave(() => { workView = b.dataset.v; drawWork(); })); return;
  }
  const q = noteQ.trim().toLowerCase(), F = noteFolders();
  const list = NOTES.filter(n => (noteF === "all" || (noteF === "pin" ? n.pinned : noteF === "me" ? n.private : n.folder === noteF)) &&
      (!q || ((n.title || "") + " " + richText(n.body || "") + " " + (n.folder || "")).toLowerCase().includes(q)))
    .sort((a, b) => (b.pinned - a.pinned) || String(b.updated_at).localeCompare(String(a.updated_at)));
  const cur = noteSel === "new" ? noteBase : NOTES.find(n => n.id === noteSel);
  host.innerHTML = `<div class="work-top">${seg}<span class="grow"></span><button class="btn main" id="noteNew">＋ 새 노트</button></div>
    <div class="notes ${cur ? "has" : ""}">
      <aside class="notes-side"><input type="search" id="noteQ" placeholder="🔎 노트 검색" value="${esc(noteQ)}">
        <div class="notes-f">${[["all", "전체"], ["pin", "📌 고정"], ["me", "🔒 나만 보기"]].concat(F.map(f => [f, "📁 " + f])).map(([k, l]) => `<button class="chip ${noteF === k ? "on" : ""}" data-nf="${esc(k)}">${esc(l)}</button>`).join("")}</div>
        <div class="notes-list">${list.length ? list.map(n => `<button class="note-it ${n.id === noteSel ? "on" : ""}" data-note="${n.id}"><b>${n.pinned ? "📌 " : ""}${n.private ? "🔒 " : ""}${esc(n.title || "제목 없음")}</b>
          <small>${esc(richText(n.body || "").slice(0, 80))}</small><em>${n.folder ? "📁 " + esc(n.folder) + " · " : ""}${esc(n.updated_by || "")} · ${dt(n.updated_at)}</em></button>`).join("") : `<p class="hint" style="padding:12px">${q || noteF !== "all" ? "조건에 맞는 노트가 없어요." : "아직 노트가 없어요. ＋ 새 노트로 시작해요."}</p>`}</div></aside>
      <section class="notes-main">${cur ? `
        <div class="note-head"><button class="btn sm note-back" id="noteBack">← 목록</button>
          <input id="noteTitle" class="note-title" placeholder="제목" value="${esc(cur.title || "")}">
        </div>
        <div class="note-meta"><label>📁 <input id="noteFolder" list="noteFolders" placeholder="폴더 (예: 회의록)" value="${esc(cur.folder || "")}"><datalist id="noteFolders">${F.map(f => `<option value="${esc(f)}">`).join("")}</datalist></label>
          <label class="tg2"><input type="checkbox" id="notePin" ${cur.pinned ? "checked" : ""}> 📌 고정</label>
          <label class="tg2" title="${cur.id && !noteMine(cur) ? "만든 사람만 바꿀 수 있어요" : "나만 볼 수 있어요"}"><input type="checkbox" id="notePriv" ${cur.private ? "checked" : ""} ${cur.id && !noteMine(cur) ? "disabled" : ""}> 🔒 나만 보기</label>
          <span class="grow"></span><span class="hint" id="noteState">${cur.id ? `${esc(cur.updated_by || "")} · ${dt(cur.updated_at)}` : "새 노트"}</span></div>
        <div id="noteBody" class="re note-re"></div>
        <div class="note-foot">${cur.id ? `<button class="btn danger sm" id="noteDel">삭제</button>` : ""}<span class="grow"></span><span class="hint">입력을 멈추면 자동으로 저장돼요 · Ctrl+S</span><button class="btn main" id="noteSave">저장</button></div>`
      : `<div class="notes-empty"><b>📓 노트</b><p>회의록, 업체 미팅 메모, 아이디어, 매뉴얼 초안처럼 칸반 카드로 나누기 어려운 글을 자유롭게 써요.<br>'/'를 누르면 제목 · 체크리스트 · 토글 · 강조 상자 메뉴가 나와요. 사진은 붙여넣기나 끌어 놓기로 넣어요.</p><button class="btn main" id="noteNew2">＋ 새 노트</button></div>`}</section></div>`;
  host.querySelectorAll("[data-v]").forEach(b => b.onclick = () => noteLeave(() => { workView = b.dataset.v; drawWork(); }));
  const nn = () => noteLeave(() => { noteSel = "new"; noteBase = { title: "", body: "", folder: ["all", "pin", "me"].includes(noteF) ? "" : noteF, pinned: false, private: noteF === "me" }; noteDirty = false; drawNotes(); setTimeout(() => $("noteTitle") && $("noteTitle").focus(), 0); });
  $("noteNew").onclick = nn; if ($("noteNew2")) $("noteNew2").onclick = nn;
  const qi = $("noteQ"); qi.oninput = () => { noteQ = qi.value; const pos = qi.selectionStart; const keep = noteEd ? noteEd.get() : null; drawNotesKeep(keep); const q2 = $("noteQ"); q2.focus(); q2.setSelectionRange(pos, pos); };
  host.querySelectorAll("[data-nf]").forEach(b => b.onclick = () => { noteF = b.dataset.nf; drawNotesKeep(noteEd ? noteEd.get() : null); });
  host.querySelectorAll("[data-note]").forEach(b => b.onclick = () => { if (b.dataset.note === noteSel) return; noteLeave(() => { noteSel = b.dataset.note; noteDirty = false; drawNotes(); }); });
  if (!cur) { noteEd = null; return; }
  noteEd = richEditor($("noteBody"), cur._draft != null ? cur._draft : (cur.body || ""), { placeholder: "자유롭게 적어요. '/'를 누르면 제목 · 체크리스트 · 토글 메뉴가 나와요" });
  delete cur._draft;
  if (cur.id) noteBase = { ...cur };
  const dirty = () => { noteDirty = true; $("noteState").textContent = "고치는 중…"; clearTimeout(noteTimer); noteTimer = setTimeout(() => noteSave(true), 1800); };
  noteEd.el.addEventListener("input", dirty);
  ["noteTitle", "noteFolder"].forEach(i => $(i).addEventListener("input", dirty));
  ["notePin", "notePriv"].forEach(i => $(i).addEventListener("change", dirty));
  $("noteSave").onclick = () => noteSave(false);
  $("noteBack").onclick = () => noteLeave(() => { noteSel = null; drawNotes(); });
  if ($("noteDel")) $("noteDel").onclick = async () => {
    if (!confirm(`'${cur.title || "제목 없음"}' 노트를 지울까요? 되돌릴 수 없어요.`)) return;
    const r = await sb.from("notes").delete().eq("id", cur.id); if (r.error) return dbErr(r.error, "노트 삭제");
    NOTES = NOTES.filter(n => n.id !== cur.id); noteSel = null; noteDirty = false; toast("노트를 지웠어요"); drawNotes(); };
}
// 검색 · 폴더를 바꿔도 쓰던 내용은 그대로
function drawNotesKeep(draft) { const cur = noteSel === "new" ? noteBase : (NOTES || []).find(n => n.id === noteSel); if (cur && draft != null) { cur._draft = draft; if (noteSel === "new") noteBase.title = ($("noteTitle") || {}).value || noteBase.title; } drawNotes(); }
async function noteSave(auto) {
  if (!noteEd || noteSaving || (auto && !noteDirty)) return;
  clearTimeout(noteTimer);
  const row = { title: $("noteTitle").value.trim(), body: noteEd.get(), folder: $("noteFolder").value.trim() || null, pinned: $("notePin").checked, private: $("notePriv").checked };
  if (!row.title && !richText(row.body).trim()) { if (!auto) toast("제목이나 내용을 적어 주세요"); return; }
  if (!row.title) row.title = richText(row.body).trim().slice(0, 40);
  noteSaving = true; $("noteState").textContent = "저장 중…";
  let r;
  if (noteSel === "new") r = await sb.from("notes").insert(row).select().single();
  else {
    // 동시 작성 대비: 내가 연 뒤로 다른 분이 고쳤으면 덮어쓰지 않아요
    r = await sb.from("notes").update(row).eq("id", noteSel).eq("updated_at", noteBase.updated_at).select();
    if (!r.error && (!r.data || !r.data.length)) {
      noteSaving = false; $("noteState").textContent = "⚠️ 다른 분이 먼저 고쳤어요";
      if (confirm("다른 분이 이 노트를 먼저 고쳤어요.\n\n확인: 내 내용으로 덮어쓰기\n취소: 다른 분 내용 불러오기 (내 내용은 복사해 두세요)")) {
        r = await sb.from("notes").update(row).eq("id", noteSel).select();
      } else { const f = await sb.from("notes").select("*").eq("id", noteSel).single(); if (!f.error) { NOTES = NOTES.map(n => n.id === noteSel ? f.data : n); noteDirty = false; drawNotes(); } return; }
    }
    if (!r.error) r = { data: r.data[0] };
  }
  noteSaving = false;
  if (r.error) { $("noteState").textContent = "⚠️ 저장 못 했어요"; return dbErr(r.error, "노트 저장"); }
  const saved = r.data, wasNew = noteSel === "new";
  NOTES = [saved].concat(NOTES.filter(n => n.id !== saved.id)); noteBase = { ...saved }; noteDirty = false;
  if (wasNew) { noteSel = saved.id; drawNotesKeep(null); }
  else {
    const st = $("noteState"); if (st) st.textContent = `저장됨 ✓ ${dt(saved.updated_at)}`;
    const it = document.querySelector(`[data-note="${saved.id}"] b`); if (it) it.textContent = (saved.pinned ? "📌 " : "") + (saved.private ? "🔒 " : "") + (saved.title || "제목 없음");
  }
  if (!auto) toast("저장했어요 ✅");
}
function noteLeave(go) { if (noteDirty && noteEd) { noteSave(true).then(go); } else go(); }
document.addEventListener("keydown", e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s" && TAB === "work" && workView === "notes" && noteEd && !document.querySelector(".overlay")) { e.preventDefault(); noteSave(false); } });
window.addEventListener("beforeunload", e => { if (noteDirty) { e.preventDefault(); e.returnValue = ""; } });

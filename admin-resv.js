/* =========================================================
   📅 예약관리(확정 전 손님 + 예약 한 표 · 변경 · 취소 · 월별 보기) · 업체 알림 (universe97 · 98)
   - 예약관리 (#bk): 상담에서 반영한 손님 + 모든 예약을 한 표로 (12/17 에 고객 탭의 예약관련고객을 합쳤어요)
   - 예약관리 (bk 탭): 확정된 적이 있는 예약. 변경 · 취소 · 업체에 알리기
   - 관리자 화면 전용 (현장 영업 계정은 예약 · 고객 탭에 들어올 수 없어요)
   - 업체에 자동으로 보내지 않아요. 문구를 복사하고 연락 수단을 열기만 해요
   ========================================================= */
let V97 = null;                       // universe97 실행 여부
let SHOPTOLD = {};                    // 예약 id → '업체 알림 완료' 시각
let bkView = "list", calMonth = null, calDay = null;
let SHF = {};                      // 업체가 '금액이나 메뉴가 달라졌어요'를 누른 예약 {예약 id: 시각} (shop_change_flag)
let CHN = {};                      // 확정 뒤 변경 횟수 {예약 id: N}
let V98 = false, FLAGS = {};          // universe98 · 확정된 적 있는 예약 {id: {ch: 변경 시각, cx: 취소 시각}}
const inqNo = id => String(id || "").replace(/-/g, "").slice(0, 8).toUpperCase();
const cancelReqs = () => BOOKINGS.filter(b => b.cancel_req_at && b.status !== "cancelled");
const RESV_NEED = "supabase/universe97.sql 을 한 번 실행해 주세요";
const NEED98 = "supabase/universe98.sql 을 한 번 실행해 주세요";
const DONE_BK = ["confirmed", "visited", "settled", "noshow"];
const PRE_ST = ["requested", "shop_ok", "reschedule", "rejected"];
const PRE_TODO = ["notSent", "shopOk", "noReply", "rejected", "resWait"];   // 확정 전 할 일 (숨긴 손님 제외 · 확정 전 손님 줄 없이)

// 변경 횟수: booking_flags 와 같은 규칙 (처음 확정한 뒤 날짜 · 시간 · 인원이 바뀐 기록)
async function loadChN() {
  const ids = Object.keys(FLAGS).filter(id => FLAGS[id].ch), rows = [];
  const parts = []; for (let i = 0; i < ids.length; i += 50) parts.push(ids.slice(i, i + 50));
  const got = await Promise.all(parts.map(c => sb.from("booking_events").select("id,booking_id,action,detail").in("booking_id", c).in("action", ["created", "edit", "status"]).order("id", { ascending: true }).limit(1000)));   // 묶음을 한꺼번에 요청해요 (예전엔 하나씩 차례로)
  for (const r of got) { if (r.error) { console.error(r.error); return; } rows.push(...r.data); }
  const first = {}, n = {};
  rows.sort((a, b) => a.id - b.id).forEach(e => {
    const d = e.detail || {}, k = e.booking_id;
    if (first[k]) { if (e.action !== "created" && ("visit_date" in d || "visit_time" in d || "people" in d)) n[k] = (n[k] || 0) + 1; return; }
    if ((e.action === "created" && ["confirmed", "visited"].includes(d.status)) || (e.action === "status" && Array.isArray(d.status) && d.status.includes("confirmed"))) first[k] = 1;
  });
  CHN = n;
}
/* 🌐 예약 경로 (사이트 직접 예약 / 상담으로 만든 예약 / 직원 직접 입력) — DB 변경 없이 기존 기록으로 계산해요
   · 접수 기록(booking_events created)의 행위자가 '관리자 …' 인가 · 상담 기록(customer_logs crm)에 예약이 묶였는가 · bookings.source
   · source 만으로는 못 믿어요 (예전 '상담 → 예약 확정'이 web 으로 넣은 예약이 있었어요) */
let ROUTE = {}, ROUTE_OK = false, ROUTE_BYCODE = {};
async function loadRoute() {
  const a = await fetchAll(() => sb.from("booking_events").select("booking_id,actor").eq("action", "created").order("id", { ascending: true }));
  const l = await fetchAll(() => sb.from("customer_logs").select("booking_id,thread_id,inquiry_id").eq("kind", "crm").not("booking_id", "is", null).order("id", { ascending: true }));
  if (a.error || l.error) { ROUTE_OK = false; return; }
  // 문의가 들어온 경로 (inquiries.channel: 카톡 · 전화 · 잘로 …) — 읽지 못하면(권한 · 표 없음) 예전처럼 '상담'으로 보여요
  let iq = { data: [] }; try { iq = await fetchAll(() => sb.from("inquiries").select("id,channel,booking_code").order("id", { ascending: true })); } catch (e) { iq = { data: [] }; }
  const CHQ = {}; ROUTE_BYCODE = {}; if (!iq.error) (iq.data || []).forEach(q => { CHQ[q.id] = q.channel; if (q.booking_code) ROUTE_BYCODE[q.booking_code] = q.channel; });
  ROUTE = {};
  a.data.forEach(e => { const r = ROUTE[e.booking_id] || (ROUTE[e.booking_id] = {}); if (r.adm === undefined) r.adm = /^관리자/.test(e.actor || ""); });
  l.data.forEach(e => { const r = ROUTE[e.booking_id] || (ROUTE[e.booking_id] = {}); r.crm = true; if (!r.ch) r.ch = e.inquiry_id ? (CHQ[e.inquiry_id] || "") : e.thread_id ? "chat" : ""; });   // 예약 → 상담 기록 → 문의(번호)의 경로 · 처음 반영한 기록이 기준
  ROUTE_OK = true;
}
// site 사이트 직접 · chat 상담으로 만듦 · staff 직원 직접 입력 · "" 모름(기록을 못 받았을 때)
const routeOf = b => {
  if (!ROUTE_OK || !b) return "";
  const r = ROUTE[b.id] || {}, web = b.source === "web";
  if (web && !r.adm) return "site";
  return r.crm ? "chat" : "staff";
};
const ROUTE_LABEL = { site: "🌐 사이트 직접 예약", chat: "💬 상담으로 만든 예약", staff: "✍️ 직원 직접 입력" };
const ROUTE_SHORT = { site: "🌐 사이트", chat: "💬 상담", staff: "✍️ 직접 입력" };
/* 🏷 경로 배지 — 예약관리 · 문의기록이 같은 함수 · 같은 이름 · 같은 색 (admin-inq.js 도 routeBadge 를 불러 써요)
   키 = 문의 경로(inquiries.channel: kakao zalo whatsapp line instagram facebook phone email visit other) + chat(사이트 채팅) + site(사이트 직접 예약) + staff(직원 직접 입력) + talk(경로를 모르는 상담) */
const RT_NAME = { site: "사이트", chat: "채팅", kakao: "카톡", phone: "전화", zalo: "잘로", whatsapp: "왓츠앱", line: "라인", instagram: "인스타", facebook: "페북", email: "이메일", visit: "매장", other: "기타", staff: "직접 입력", talk: "상담" };
const routeName = k => RT_NAME[k] || String(k || "");
const routeBadge = (k, extra = "") => k ? `<small class="src rt rt-${RT_NAME[k] ? k : "other"}" title="경로: ${esc(routeName(k))}">${esc(routeName(k))}${extra}</small>` : "";
// 예약의 경로 키: 사이트 직접 → site · 상담으로 만든 예약 → 연결된 문의의 경로(상담 기록 · 문의 번호 · 예약번호) · 없으면 예약의 접수 경로(카톡 · 전화) · 그래도 없으면 talk · 직원이 직접 입력 → 접수 경로가 카톡 · 전화면 그것, 아니면 staff
const routeKey = b => { const k = routeOf(b); if (!k) return ""; if (k === "site") return "site"; const r = ROUTE[b.id] || {}, bc = ROUTE_BYCODE[b.code] || "", src = b.source === "kakao" || b.source === "phone" ? b.source : ""; return k === "chat" ? r.ch || bc || src || "talk" : bc || src || "staff"; };
// 확정 전 줄(상담 기록): 직접 입력 문의는 inquiries.channel · 사이트 채팅은 chat · 둘 다 모르면 talk
const pendRoute = (l, q) => l.inquiry_id ? ((q && q.channel) || "talk") : l.thread_id ? "chat" : "talk";
const routeTag = b => { const r = routeOf(b); if (!r) return ""; const crm = r === "site" && (ROUTE[b.id] || {}).crm; return routeBadge(routeKey(b), crm ? " · 상담 반영" : ""); };
async function loadShf() {
  const r = await sb.from("booking_events").select("booking_id,at").eq("action", "shop_change_flag");
  SHF = {}; (r.data || []).forEach(e => { SHF[e.booking_id] = e.at; });
}
async function loadFlags() {
  const r = await sb.rpc("booking_flags");
  V98 = !r.error; FLAGS = (!r.error && r.data) || {};
  if (!window.ALT_ENGINE && typeof UD_LAZY !== "undefined") { try { await UD_LAZY.ensure("alt"); } catch (e) {} }   // 영업시간 확인용 (실패해도 표시만 빠져요)
  await loadChN();
  await loadShf();
  await loadRem();
  await loadVc();
  await loadRoute();
}
/* ⏰ 방문 2시간 전 알림 (universe103 · 106 · booking_reminders) — 예약마다 예정 · 지연 · 보냄 · 건너뜀 · 실패를 한 줄로 */
let REM = {}, REM_OK = false, REM106 = false;
async function loadRem() {
  let r = await fetchAll(() => sb.from("booking_reminders").select("booking_id,remind_at,sent_at,skipped_reason,failed_at,manual_at").eq("kind", "visit_2h").order("id"));
  REM106 = !r.error;
  if (r.error) r = await fetchAll(() => sb.from("booking_reminders").select("booking_id,remind_at,sent_at,skipped_reason").eq("kind", "visit_2h").order("id"));
  REM_OK = !r.error; REM = {};
  (r.data || []).forEach(x => { REM[x.booking_id] = x; });
}
const remAt = ts => { const p = Object.fromEntries(new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Ho_Chi_Minh", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(ts)).map(x => [x.type, x.value])); return `${p.month}/${p.day} ${p.hour}:${p.minute}`; };
// [글자, 빨강인지, 보냈는지]  · 예정(회색) · 지연(빨강 굵게) · 보냄(초록) · 건너뜀(회색) · 발송 실패(빨강)
function remInfo(b) {
  if (!REM_OK || b.status !== "confirmed") return null;
  const r = REM[b.id]; if (!r) return null;
  const w = r.skipped_reason;
  if (r.manual_at) return [`보냄 ${remAt(r.manual_at)} · 카톡으로 직접`, false, true];
  if (w === "bad_time") return ["방문 시간을 읽을 수 없어 알림을 못 보내요 (시간을 고쳐 주세요)", true, false];
  if (w === "error") return [`발송 실패${r.failed_at ? " · " + remAt(r.failed_at) : ""} (슬랙에서 확인하고 문구를 복사해 보내 주세요)`, true, false];
  if (w === "no_chat") return [`보냄 ${remAt(r.sent_at)} · 슬랙만 (채팅방 없음 — 카톡으로 문구를 보내 주세요)`, true, true];
  if (w === "visit_passed" || w === "passed") return ["건너뜀 (이미 방문 시간이 지났어요)", false, false, "skip"];
  if (w === "too_late") return ["건너뜀 (방문 2시간 안에 확정돼서 · universe106 을 실행하면 바로 보내요)", false, false, "skip"];
  if (r.sent_at) return [`보냄 ${remAt(r.sent_at)}`, false, true];
  if (r.remind_at && Date.parse(r.remind_at) < Date.now() - 120000) return [`지연 · 예정 ${remAt(r.remind_at)}이 지났는데 아직 안 보냈어요`, true, false, "late"];
  return [`예정 ${remAt(r.remind_at)} (베트남 시간)`, false, false];
}
const remLine = b => {
  const i = remInfo(b); if (!i) return "";
  const cls = i[1] ? "rem-bad" : i[2] ? "ok-t" : "hint";
  const btn = b.status === "confirmed" && REM106 ? `<span class="btn-row rem-btns"><button type="button" class="btn sm" data-remcp="${b.id}">📋 손님 문구 복사</button>${REM[b.id] && REM[b.id].manual_at ? "" : `<button type="button" class="btn sm" data-remmk="${b.id}">📨 카톡으로 보냄 표시</button>`}</span>` : "";
  return `<div class="bk-sec"><small class="${cls}" ${i[1] ? 'style="color:var(--danger);font-weight:700"' : ""}>⏰ 2시간 전 알림: ${esc(i[0])}</small>${btn}</div>`;
};
async function remCopy(b) {
  const p = (async () => { const r = await sb.rpc("reminder_guest_text", { bid: b.id }); if (r.error || !r.data) throw new Error("none"); return r.data; })(); p.catch(() => {});
  try { await copy(p, "손님 문구를 복사했어요 · 카톡에 붙여 넣어 보내 주세요"); }
  catch (e) { toast("손님 문구를 못 가져왔어요 · supabase/universe106.sql 을 한 번 실행해 주세요"); }
}
function remMark(b, redraw) {
  confirmBox("카톡으로 직접 보냈다고 표시할까요?", async () => {
    const r = await sb.rpc("reminder_mark_manual", { bid: b.id });
    if (r.error) { toast("표시하지 못했어요 · supabase/universe106.sql 을 한 번 실행해 주세요"); return; }
    await loadRem(); toast("카톡으로 보냈다고 표시했어요 (자동 알림은 다시 안 나가요)"); if (redraw) redraw();
  }, "표시하면 이 예약의 자동 알림은 더 나가지 않고, 이력에 기록돼요.");
}
/* 🙋 방문 확인 질문 (universe108) — 방문 시각 + 30분이 지난 확정 예약: 손님 응답이 없으면 '방문 확인 필요', 손님이 누르면 초록/빨강 · 예약 상태는 자동으로 안 바뀌어요 */
let VC = {}, VC_OK = false;
async function loadVc() {
  const r = await sb.rpc("booking_visit_check");
  VC_OK = !r.error; VC = (!r.error && r.data) || {};
}
const vcStart = b => b.visit_date && /^\d{1,2}:\d{2}$/.test(b.visit_time || "") ? Date.parse(`${b.visit_date}T${b.visit_time.padStart(5, "0")}:00+07:00`) : null;
// [글자, 종류(need 노랑 · ok 초록 · no 빨강)]
function vcInfo(b) {
  if (b.status !== "confirmed") return null;
  const stale = typeof staleVisit === "function" && staleVisit(b);
  if (stale) { const s0 = vcStart(b); if (!s0 || Date.now() < s0 + 30 * 60000) return [`옛 일정에서의 방문 확인 · ${remAt(b.customer_visit_at)}\n(새 일정은 아직 확인 전)`, "old"]; }
  if (b.customer_visit_at && !stale) {
    const e = typeof visitEnd === "function" ? visitEnd(b) : vcStart(b);
    return e && Date.now() > e ? ["방문 완료 처리 필요\n손님이 방문 확인", "ok"] : ["손님이 방문 확인", "ok"];
  }
  const s = vcStart(b); if (!s || Date.now() < s + 30 * 60000) return null;
  const v = VC[b.id];
  if (v && v.state === "not_visited") return [`손님: 못 갔어요${v.at ? " · " + remAt(v.at) : ""} (확인하고 처리해 주세요)`, "no"];
  return ["방문 확인 필요" + (v && v.sent_at ? ` · 문구 보냄 ${remAt(v.sent_at)}` : ""), "need"];
}
const vcLine = b => {
  const i = vcInfo(b); if (!i) return "";
  const v = VC[b.id] || {};
  const btns = i[1] === "need" && VC_OK ? `<span class="btn-row rem-btns vc-btns"><button type="button" class="btn sm" data-vccp="${b.id}">📋 방문 확인 문구 복사</button>${v.sent_at ? "" : `<button type="button" class="btn sm" data-vcmk="${b.id}">📨 보냄 표시</button>`}${v.has_chat ? `<button type="button" class="btn sm" data-vcch="${b.id}">💬 채팅으로 보내기</button>` : ""}</span>` : "";
  return `<div class="bk-sec"><span class="vc-chip vc-${i[1]}">${i[1] === "ok" ? "🙋" : i[1] === "old" ? "🕘" : "❓"} ${esc(i[0])}</span>${btns}</div>`;
};
async function vcCopy(b) {
  // 누른 순간을 유지한 채 문구를 받아 와요 (copy 가 약속을 받으면 ClipboardItem 으로 · 안 되는 브라우저는 창에 띄워 직접 복사)
  const need = []; if (!b.customer_token) need.push("손님 확인증 열쇠"); if (!b.visit_date) need.push("방문 날짜"); if (!b.visit_time) need.push("방문 시간");
  const getTxt = async () => {
    const r = await sb.rpc("visit_check_text", { bid: b.id });
    if (r.error) { const e = new Error("rpc"); e.kind = "rpc"; e.detail = r.error.message || ""; throw e; }
    if (!r.data) { const e = new Error("empty"); e.kind = "empty"; throw e; }
    return r.data;
  };
  const p = getTxt(); p.catch(() => {});
  try { await copy(p, "방문 확인 문구를 복사했어요 · 카톡에 붙여 넣어 보내 주세요"); }
  catch (e) {
    if (e.kind === "empty") toast("문구를 만들지 못했어요" + (need.length ? " · 예약에 " + need.join(" · ") + "가 비어 있어요" : " · 예약 정보를 확인해 주세요"), 5000);
    else toast(/admin only|permission|JWT/i.test(e.detail || "") ? "관리자 로그인이 풀렸어요 · 새로고침 후 다시 눌러 주세요" : "문구를 못 가져왔어요 · supabase/universe108.sql 을 한 번 실행했는지 확인해 주세요", 5000);
  }
}
function vcMark(b, redraw) {
  confirmBox("방문 확인 문구를 보냈다고 표시할까요?", async () => {
    const r = await sb.rpc("visit_check_mark", { bid: b.id, via: "manual" });
    if (r.error) { toast("표시하지 못했어요 · supabase/universe108.sql 을 한 번 실행해 주세요"); return; }
    await loadVc(); toast("보냄으로 표시했어요"); if (redraw) redraw();
  }, "표시만 해요. 실제 발송은 카톡으로 직접 보내 주세요.");
}
function vcChat(b, redraw) {
  const sent = VC[b.id] && VC[b.id].sent_at;
  confirmBox(sent ? "이미 문구를 보냈다고 표시돼 있어요. 채팅으로 한 번 더 보낼까요?" : "손님 사이트 채팅방에 방문 확인 문구를 보낼까요?", async () => {
    const r = await sb.rpc("visit_check_chat", { bid: b.id });
    if (r.error) { toast(/no_chat/.test(r.error.message || "") ? "이 예약은 채팅방이 없어요 · 문구를 복사해 카톡으로 보내 주세요" : "보내지 못했어요 · supabase/universe108.sql 을 한 번 실행해 주세요"); return; }
    await loadVc(); toast("채팅으로 보냈어요"); if (redraw) redraw();
  }, "누를 때만 보내요. 자동으로 보내지 않아요.");
}
// 예약관리에 보이는 예약: 확정 · 방문 · 정산 · 노쇼 + 확정한 뒤에 취소한 것 (98 전에는 취소 전부)
const managed = b => DONE_BK.includes(b.status) || (b.status === "cancelled" && (!V98 || !!FLAGS[b.id]));
const cxAfter = b => b.status === "cancelled" && !!FLAGS[b.id];
const wasChanged = b => !!(FLAGS[b.id] && FLAGS[b.id].ch);
// 확정 뒤 일정이 바뀌었는데 손님 방문 확인이 그 변경보다 앞서 있으면 옛 일정의 것이에요
const staleVisit = b => !!(b.customer_visit_at && FLAGS[b.id] && FLAGS[b.id].ch && Date.parse(b.customer_visit_at) < Date.parse(FLAGS[b.id].ch));
const needTell = b => b.status === "confirmed" || cxAfter(b);
// 방문 완료 · 정산 · 노쇼는 업체에 다시 알릴 일이 없어요 (버튼도 없음) · toldOld = 알린 뒤에 바뀜
const toldStale = b => needTell(b) && toldOld(b);
const toldOld = b => { const f = FLAGS[b.id]; if (!f) return false; const c = b.status === "cancelled" ? f.cx : f.ch; return !!c && (!SHOPTOLD[b.id] || Date.parse(SHOPTOLD[b.id]) < Date.parse(c)); };
// '확정 후 변경'은 상태가 아니라 표시예요
// ⚠ 방문 날짜 · 시간이 그 업체의 쉬는 날 · 영업시간 밖이면 표시만 해요 (막지 않아요 · 영업시간 정보가 없는 업체는 표시 없음 · 휴무 · 자리 정보는 여기서 못 봐요)
const twBadge = b => {
  try {
    if (!["requested", "shop_ok", "confirmed", "reschedule"].includes(b.status) || !b.visit_date || !b.visit_time || !b.shop_id) return "";
    const E = window.ALT_ENGINE, sh = typeof shopById === "function" ? shopById(b.shop_id) : null;
    if (!E || !sh) return "";
    const o = E.openAt(sh, b.visit_date, b.visit_time, b.menu_min || 60);
    { // ⏳ 업체의 '마지막 예약 시간' 이후면 경고만 (막지 않아요)
      const wd = new Date(b.visit_date + "T00:00:00").getDay(), pick = v => typeof v === "string" && /^\d{1,2}:\d{2}$/.test(v) ? v.padStart(5, "0") : "";
      const lb = pick((sh.lastBookWd || {})[wd]) || pick(sh.lastBook), vt = String(b.visit_time).slice(0, 5).padStart(5, "0");
      if (lb && /^\d{2}:\d{2}$/.test(vt) && vt > lb) return ` <span class="chip late" title="업체 마지막 예약 시간 ${esc(lb)}">시간 확인 필요 · 마지막 예약 ${esc(lb)} 이후</span>`;
    }
    if (o.st === "closed") return ` <span class="chip late" title="영업시간 ${esc(o.text)}">시간 확인 필요 · ${o.text === "쉬는 날" ? "쉬는 날" : "영업시간 밖"}</span>`;
    if (o.st === "late") return ` <span class="chip late" title="영업시간 ${esc(o.text)}">시간 확인 필요 · ${esc(o.closeAt)} 마감</span>`;
  } catch (e) {}
  return "";
};
const shfBadge = b => SHF[b.id] && ["shop_ok", "confirmed"].includes(b.status) ? ` <span class="chip late" title="업체 링크에서 알림 · 금액이나 메뉴를 확인해 주세요">⚠ 업체: 금액/메뉴 달라짐</span>` : "";
const chgBadge = b => wasChanged(b) ? ` <span class="chip chg">${CHN[b.id] ? `변경 ${CHN[b.id]}회` : "변경 있음"}</span>` : "";
const resvBadge = b => {
  return (cxAfter(b) ? `<span class="st cancelled">확정 후 취소</span>` : stBadge(b.status))
  + chgBadge(b) + shfBadge(b) + twBadge(b)
  + (b.cancel_req_at && b.status !== "cancelled" ? ` <span class="chip late">취소 요청 중</span>` : "");
}
function goTodo(k) {
  bkF = { ...BKF0, todo: k }; bkView = "list"; showTab("bk");
}

async function loadV97() {
  V97 = !(await sb.from("bookings").select("cancel_req_at").limit(1)).error;
  const r = await fetchAll(() => sb.from("booking_events").select("booking_id,at,detail->>kind").eq("action", "sent_to_shop").order("at", { ascending: true }).order("id"));
  SHOPTOLD = {};
  (r.data || []).forEach(e => { if (e.kind === "confirmed") SHOPTOLD[e.booking_id] = e.at; });
  await loadFlags();
}
const toldTxt = id => {
  const b = BOOKINGS.find(x => x.id === id);
  if (b && toldStale(b)) return `⚠ ${b.status === "cancelled" ? "취소를" : "변경을"} 업체에 다시 알려 주세요`;
  return SHOPTOLD[id] && !(b && toldOld(b)) ? `업체 알림 완료 · ${dt(SHOPTOLD[id])}` : "";
};

/* ----- 업체에 보내는 '확정 · 변경 · 취소 안내' 문구 (손님 연락처 · 요청사항은 넣지 않아요) ----- */
function shopConfirmMsg(b, l) {
  const s = shopById(b.shop_id), m = s && (s.menu || []).find(x => x.name.ko === b.menu_name);
  const mn = (m ? (m.name[l] || m.name.en || m.name.ko) : b.menu_name) || "-";
  const mnB = L => BKI.multi(b) ? "\n" + BKI.lines(b, s, L).map(x => "   • " + x).join("\n") : " " + mn;   // 메뉴가 2종 이상이면 줄마다
  const nm = String(b.customer_name || "").replace(/\S+@\S+/g, "").replace(/\+?\d[\d\s().-]{5,}\d/g, "").trim() || "-";
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", t = b.visit_time || "-";
  const link = shUrl(b, l);
  const T = {
    vi: [`[Uncle Day] ✅ Lịch đã XÁC NHẬN · ${b.code}`, `📅 ${d} lúc ${t}`, `👤 Khách: ${nm}`, `👥 Số người: ${b.people}`, `💆 Dịch vụ:${mnB("vi")}`, `Xem lịch và nhập số tiền sau khi khách đến:`],
    en: [`[Uncle Day] ✅ Booking CONFIRMED · ${b.code}`, `📅 ${d} at ${t}`, `👤 Guest: ${nm}`, `👥 People: ${b.people}`, `💆 Menu:${mnB("en")}`, `View the booking and enter the amount paid after the visit:`],
    ko: [`[엉클데이] ✅ 예약 확정 · ${b.code}`, `📅 ${d} ${t}`, `👤 손님: ${nm}`, `👥 인원: ${b.people}명`, `💆 메뉴:${mnB("ko")}`, `예약 확인 · 방문 뒤 결제 금액 입력:`]
  };
  const out = (T[l] || T.vi).slice();
  const head = b.status === "cancelled" ? { vi: "❌ Lịch đã HỦY", en: "❌ Booking CANCELLED", ko: "❌ 예약 취소" }
    : wasChanged(b) ? { vi: "🔁 Lịch đã THAY ĐỔI", en: "🔁 Booking CHANGED", ko: "🔁 예약 변경" } : null;
  if (head) out[0] = `${l === "ko" ? "[엉클데이]" : "[Uncle Day]"} ${head[l] || head.vi} · ${b.code}`;
  if (b.status === "cancelled") return out.slice(0, 5).join("\n");
  return out.join("\n") + "\n" + link;
}
// 카톡 칸에 채널 · 오픈채팅 주소가 있으면 바로 여는 주소로 (없으면 "")
function kakaoLink(v) {
  const s = String(v || ""), ch = s.match(/pf\.kakao\.com\/(_[A-Za-z0-9]+)/), op = s.match(/open\.kakao\.com\/o\/[A-Za-z0-9]+/);
  return ch ? "https://pf.kakao.com/" + ch[1] + "/chat" : op ? "https://" + op[0] : "";
}
// 계약 정보의 연락 수단을 여는 버튼 (관리자 전용 값) · 카톡 / 기타 메신저 칸은 staff-contact.js 가 읽어서 이름표별 버튼으로
//   예약 상세에서 열 때는 만들어 둔 업체 알림 문구(#shopMsg)가 클립보드에 복사돼요 (자동으로 보내지 않아요)
function shopOpenBtns(ct) {
  const a = (href, label) => `<a class="btn sm" href="${esc(href)}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer">${label}</a>`;
  const ph = String(ct.phone || "").split(/[,/·]/)[0].replace(/[^\d+]/g, "");
  const its = typeof UDCT !== "undefined" ? UDCT.channels(ct, null, { phone: true }) : [];   // 업체 편집 · 업체 페이지 직원 줄과 같은 함수 · 순서도 같아요 (전화 · 이메일은 연락 채널이 아니라 앞에 따로)
  return (ph ? a("tel:" + ph, "📞 전화") : "")
    + (ct.email ? a("mailto:" + String(ct.email).split(/[,\s]+/)[0], "✉️ 이메일") : "")
    + (typeof UDCT !== "undefined" ? UDCT.html(its, { cls: "btn sm", msgSrc: "shopMsg" }) : (ct.kakao ? `<span class="hint">카톡 · 기타: ${esc(ct.kakao)}</span>` : ""));
}
// 예약 상세에 희망 날짜 한 줄
async function loadBkWish(b) {
  const get = (col, v) => sb.from("customer_logs").select("*").eq("kind", "crm").eq(col, v).order("id", { ascending: false }).limit(50);
  const r = await Promise.all([get("booking_id", b.id), b.customer_id ? get("customer_id", b.customer_id) : Promise.resolve({ data: [] })]);
  const w = wishForBooking([...(r[0].data || []), ...(r[1].data || [])], b), el = document.getElementById("bkWish");
  if (el && w) { el.innerHTML = wishLine(w); el.hidden = false; }
}
// 예약 상세를 열고 '업체에 알리기' 칸으로
async function openShopTell(id) {
  await openBooking(id);
  const el = $("shopBox"); if (el) el.scrollIntoView({ block: "start" });
}

/* ----- 취소 확정 / 거절 ----- */
function askCancel(title, note, done) {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal cx-ask" style="width:min(440px,calc(100% - 32px))" role="alertdialog"><h2>${title}</h2><p class="hint">${note}</p>
    <label class="f"><span>취소 사유 <small class="hint">(안 적어도 돼요)</small></span><textarea rows="2" maxlength="500" placeholder="예: 일정 변경"></textarea></label>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn danger" data-yes>취소 확정</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = () => { const v = d.querySelector("textarea").value.trim() || null; d.remove(); done(v); };
}
async function cancelDecide(id, ok, reason, after) {
  const r = await sb.rpc("booking_cancel_decide", { p_booking: id, p_ok: ok, p_reason: reason || null });
  if (r.error) return dbErr(r.error, /booking_cancel_decide/.test(r.error.message || "") ? "취소 처리 (" + RESV_NEED + ")" : "취소 처리");
  const row = Array.isArray(r.data) ? r.data[0] : r.data, i = BOOKINGS.findIndex(x => x.id === id);
  if (i >= 0 && row) Object.assign(BOOKINGS[i], row);
  await loadFlags();
  toast(ok ? "취소를 확정했어요 · 손님 사이트 채팅에 안내가 들어갔어요" : "취소 요청을 거절했어요 · 예약은 그대로예요");
  drawCounts(); after && after();
}
// 확정한 적이 있으면(예약 기록) '확정 후 취소'
const wasConfirmed = b => b.status === "confirmed" || !!FLAGS[b.id];
// 취소 되돌리기: 예약 기록에서 취소 직전 상태를 찾아 그 상태로
async function uncancel(b, after) {
  const r = await sb.from("booking_events").select("detail").eq("booking_id", b.id).eq("action", "status").order("id", { ascending: false }).limit(30);
  if (r.error) return dbErr(r.error, "되돌리기");
  const hit = (r.data || []).map(e => e.detail && e.detail.status).find(v => v && v[1] === "cancelled");
  const prev = (hit && hit[0]) || "requested";
  confirmBox("취소를 되돌릴까요?", async () => { try { await updBooking(b.id, { status: prev, cancel_reason: null }, "취소 되돌리기"); } catch (e) { return; } toast("취소를 되돌렸어요"); drawCounts(); after && after(); },
    `예약 ${b.code} 가 취소 전 상태 '${ST[prev] || prev}'(으)로 돌아가요. ` + (prev === "confirmed" ? "손님 사이트 채팅에 '예약 확정' 안내가 다시 가요."
      : prev === "reschedule" ? "손님 사이트 채팅에 '시간 변경 안내'(업체 사정으로 어렵다는 글)가 다시 가요." : "손님에게는 아무것도 가지 않아요."), "되돌리기", false);
}
const custTagSafe = id => (typeof custTag === "function" ? custTag(id) : "");
const cancelOk = (b, after) => askCancel(`예약 ${esc(b.code)} ${wasConfirmed(b) ? "확정 후 취소" : "확정 전 취소"}`, `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>확정하면 예약이 '취소'가 되고 손님 사이트 채팅에 안내가 들어가요.`, why => cancelDecide(b.id, true, why, after));
const cancelNo = (b, after) => confirmBox("취소 요청을 거절할까요?", () => cancelDecide(b.id, false, null, after), "예약은 그대로 남아요. 손님에게는 '내 예약 내역'에서 거절로 보여요. 이유는 상담 채팅으로 알려 주세요.", "거절", false);

/* ----- 예약 탭: 취소 요청 목록 + 보기 전환 ----- */
/* ----- 예약관리 맨 위 숫자 요약 (KPI) · 방문일 기준 ----- */
let KPI_P = "month";
let RV_CNT = null, RV_SELOPEN = false;   // 처리 필요 카드의 상태별 개수 · 휴대폰 '선택 · 테스트 도구' 펼침
let KPI_OPEN = false; try { KPI_OPEN = localStorage.getItem("ud_kpi_open") === "1"; } catch (e) {}
const KPI_PER = [["today", "오늘"], ["week", "이번 주"], ["month", "이번 달"], ["lastm", "지난달"], ["all", "전체"]];
function kpiRange(p) {
  const t = vnToday(), d = new Date(t + "T00:00:00Z"), f = x => x.toISOString().slice(0, 10);
  if (p === "today") return [t, t];
  if (p === "week") { const k = (d.getUTCDay() + 6) % 7, s = new Date(d), e = new Date(d); s.setUTCDate(d.getUTCDate() - k); e.setUTCDate(s.getUTCDate() + 6); return [f(s), f(e)]; }
  if (p === "month") { const m = t.slice(0, 7); return [m + "-01", m + "-31"]; }
  if (p === "lastm") { const e = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 0)); const m = f(e).slice(0, 7); return [m + "-01", m + "-31"]; }
  return ["", "9999-12-31"];
}
// 숫자 요약 계산 한 곳 · 카드 숫자와 카드를 눌렀을 때의 목록이 같은 이 함수를 써요
function kpiData(p) {
  const [from, to] = kpiRange(p), today = vnToday();
  const L = BOOKINGS.filter(b => managed(b) && (b.visit_date || "") >= from && (b.visit_date || "") <= to);
  const dead = b => ["cancelled", "noshow", "rejected"].includes(b.status);
  const A = L.filter(b => !dead(b));
  const up = A.filter(b => b.status === "confirmed" && (b.visit_date || "") >= today);
  const done = A.filter(b => b.status === "visited" || b.status === "settled");
  const cx = L.filter(b => b.status === "cancelled"), ns = L.filter(b => b.status === "noshow");
  const need = A.filter(b => VC_OK && VC[b.id] && VC[b.id].state === "need");
  return { L, A, up, done, cx, ns, need };
}
const KPI_NAME = { cnt: "예약 건수", ppl: "총 예약 인원 (인원 많은 순)", up: "앞으로 올 예약", done: "방문 완료", bad: "취소 · 노쇼", need: "방문 확인 필요" };
// 카드 하나의 예약들 · key: cnt ppl up done bad need shop
function kpiSet(key, shop) {
  const d = kpiData(KPI_P);
  const r = key === "cnt" || key === "ppl" ? d.A : key === "up" ? d.up : key === "done" ? d.done : key === "bad" ? [...d.cx, ...d.ns] : key === "need" ? d.need : key === "shop" ? d.A.filter(b => shopName(b) === shop) : [];
  return key === "ppl" ? [...r].sort((a, b) => (+b.people || 0) - (+a.people || 0)) : r;
}
const kpiName = (key, shop) => key === "shop" ? `${shop} 예약` : KPI_NAME[key] || "";
// 카드에 적힌 숫자(건수) · 목록 건수와 맞는지 확인할 때 써요
function kpiCardN(key, shop) {
  const d = kpiData(KPI_P);
  return key === "cnt" || key === "ppl" ? d.A.length : key === "up" ? d.up.length : key === "done" ? d.done.length : key === "bad" ? d.cx.length + d.ns.length : key === "need" ? d.need.length : key === "shop" ? d.A.filter(b => shopName(b) === shop).length : 0;
}
// 위쪽에 붙어 있는 머리글 · 탭 높이 (목록으로 이동할 때 그 아래에 맞춰요)
function kpiStickyBottom() {
  let y = 2;
  for (let i = 0; i < 4; i++) { let el = document.elementFromPoint(Math.min(200, innerWidth / 2), y), hit = null; while (el && el !== document.body) { const p = getComputedStyle(el).position; if (p === "fixed" || p === "sticky") { hit = el; break; } el = el.parentElement; } if (!hit) break; y = Math.ceil(hit.getBoundingClientRect().bottom) + 1; }
  return y > 2 ? y : 0;
}
let KPI_SCROLL = false, KPI_FOCUS = null;   // 키보드로 눌렀으면 다시 그린 뒤 같은 카드에 포커스를 돌려줘요
function kpiHtml(clickable) {
  const D = kpiData(KPI_P), { L, A, up, done, cx, ns } = D, need = D.need.length, ppl = r => r.reduce((t, b) => t + (+b.people || 0), 0);
  const bad = cx.length + ns.length, rate = L.length ? Math.round(bad / L.length * 100) : 0;
  const by = {}; A.forEach(b => { const k = shopName(b); (by[k] = by[k] || { n: 0, p: 0 }); by[k].n++; by[k].p += +b.people || 0; });
  const top = Object.entries(by).sort((x, y) => y[1].n - x[1].n || y[1].p - x[1].p).slice(0, 3);
  const on = key => !!bkF.kpi && bkF.kpi === key && !bkF.kpiShop;
  const k = (t, b, e, c, key) => clickable ? `<button type="button" class="kpi kpi-btn ${on(key) ? "on" : ""} ${c || ""}" data-kpic="${key}" aria-pressed="${on(key)}"><small>${t}</small><b>${b}</b><em>${e}</em>${on(key) ? `<i class="kpi-ck" aria-hidden="true">✓</i>` : ""}</button>`
    : `<div class="kpi ${c || ""}"><small>${t}</small><b>${b}</b><em>${e}</em></div>`;
  const per = (KPI_PER.find(x => x[0] === KPI_P) || [])[1] || "";
  const head = `<button type="button" class="kpi-tg ${KPI_OPEN ? "on" : ""}" id="kpiTg" aria-expanded="${KPI_OPEN}"><span>📊 예약 숫자 요약 <small>${per} · 예약 ${A.length}건 · ${ppl(A)}명${bad ? ` · 취소·노쇼 ${bad}건 ${ppl(cx) + ppl(ns)}명` : ""}${need ? ` · 방문 확인 ${need}` : ""}</small></span><i>${KPI_OPEN ? "접기 ▴" : "펼치기 ▾"}</i></button>`;
  const topCard = `<div class="kpi kpi-top"><small>예약 많은 업체</small>${top.length ? top.map(([n, v], i) => { const o = clickable && bkF.kpi === "shop" && bkF.kpiShop === n; return clickable ? `<button type="button" class="kt kt-btn ${o ? "on" : ""}" data-kpic="shop" data-kshop="${esc(n)}" aria-pressed="${o}"><span>${i + 1}. ${esc(n)}</span><b>${v.n}건 · ${v.p}명</b></button>` : `<div class="kt"><span>${i + 1}. ${esc(n)}</span><b>${v.n}건 · ${v.p}명</b></div>`; }).join("") : `<em>-</em>`}</div>`;
  // 방문 예정(오늘 · 내일 확정) · 처리 필요: 화면에 있는 BOOKINGS 로만 계산 (🧪 테스트 · 취소 · 종료 건은 빠져요)
  const tdy = vnToday(), tmr = new Date(Date.parse(tdy + "T00:00:00Z") + 864e5).toISOString().slice(0, 10);
  const vis = BOOKINGS.filter(b => managed(b) && b.status === "confirmed" && (b.visit_date === tdy || b.visit_date === tmr)).sort((a, b) => (a.visit_date + (a.visit_time || "99")).localeCompare(b.visit_date + (b.visit_time || "99")));
  const rvB = (go, label, n) => { const z = n === 0; return clickable && !z ? `<button type="button" class="kt kt-btn" data-rvgo="${go}"><span>${label}</span><b>${n}건</b></button>` : `<div class="kt"><span>${label}</span><b>${n}건</b></div>`; };
  const visCard = `<div class="kpi kpi-vis"><small>오늘 · 내일 방문 예정 <em>${vis.length}건</em></small>${vis.length ? vis.slice(0, 5).map(b => { const d = b.visit_date === tdy ? "오늘" : "내일", tx = `${d} ${esc(b.visit_time || "시간 미정")} · ${esc(shopName(b))} · ${esc(b.customer_name || "")}`;
    return clickable ? `<button type="button" class="kt kt-btn" data-kvd="${esc(b.visit_date)}"><span>${tx}</span><b>${+b.people || 0}명</b></button>` : `<div class="kt"><span>${tx}</span><b>${+b.people || 0}명</b></div>`; }).join("") + (vis.length > 5 ? `<em class="hint">외 ${vis.length - 5}건 · 아래 표에서 날짜를 눌러 보세요</em>` : "") : `<em>예정된 방문이 없어요</em>`}</div>`;
  const cnt = RV_CNT || {}, needCard = `<div class="kpi kpi-need"><small>처리 필요</small>${rvB("reply", "답변 필요", cnt.reply || 0)}${rvB("shok", "확정 대기", cnt.shok || 0)}${rvB("ask", "문의중", cnt.ask || 0)}${rvB("creq", "손님 취소 요청", cancelReqs().length)}</div>`;
  if (!KPI_OPEN) return `<div class="kpi-wrap">${head}</div>`;
  return `<div class="kpi-wrap">${head}<div class="kpi-body"><div class="kpi-bar"><div class="bk-views kpi-per">${KPI_PER.map(([v, n]) => `<button type="button" class="chip ${KPI_P === v ? "on" : ""}" data-kpip="${v}">${n}</button>`).join("")}</div><span class="hint">방문일 기준 · 🧪 테스트 제외 · 취소 · 노쇼 · 업체 불가는 건수에서 뺐어요</span></div>
    <div class="kpis kpi-row">
      ${k("예약 건수", A.length + "건", `전체 ${L.length}건 중 취소 · 노쇼 · 불가 빼고`, "", "cnt")}
      ${k("총 예약 인원", ppl(A) + "명", A.length ? `건당 평균 ${(ppl(A) / A.length).toFixed(1)}명` : "-", "", "ppl")}
      ${k("앞으로 올 예약", up.length + "건", `${ppl(up)}명`, "", "up")}
      ${k("방문 완료", done.length + "건", `${ppl(done)}명 · ${A.length ? Math.round(done.length / A.length * 100) : 0}%`, "", "done")}
      ${k("취소 · 노쇼", `${bad}건 · ${ppl(cx) + ppl(ns)}명`, `취소 ${cx.length}건 ${ppl(cx)}명 · 노쇼 ${ns.length}건 ${ppl(ns)}명 · ${rate}%`, bad ? "alert" : "", "bad")}
      ${k("방문 확인 필요", need + "건", "손님에게 '다녀왔어요'를 물어볼 예약", need ? "alert" : "", "need")}
    </div><div class="kpi-trio">${topCard}${visCard}${needCard}</div></div></div>`;
}
document.addEventListener("click", e => { const g = e.target.closest && e.target.closest("#kpiTg"); if (g) { KPI_OPEN = !KPI_OPEN; try { localStorage.setItem("ud_kpi_open", KPI_OPEN ? "1" : "0"); } catch (x) {} if (typeof drawBookings === "function" && TAB === "bk") drawBookings(); return; } const kv = e.target.closest && e.target.closest("[data-kvd]"); if (kv && typeof bkF !== "undefined") { bkF.from = bkF.to = kv.dataset.kvd; bkF.kpi = ""; bkF.kpiShop = ""; bkF.chip = ""; if (bkF.col) delete bkF.col.status; if (typeof drawBookings === "function" && TAB === "bk") drawBookings(); setTimeout(() => { const t = document.querySelector("#tab-bk .tscroll"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); return; } const rg = e.target.closest && e.target.closest("[data-rvgo]"); if (rg && typeof bkF !== "undefined") { const g = rg.dataset.rvgo; if (g === "creq") { const c = document.querySelector("#tab-bk .cx-box"); if (c) c.scrollIntoView({ behavior: "smooth", block: "start" }); return; } bkF.chip = g; bkF.from = ""; bkF.to = ""; bkF.q = ""; bkF.kpi = ""; bkF.kpiShop = ""; if (bkF.col) delete bkF.col.status; if (typeof drawBookings === "function" && TAB === "bk") drawBookings(); setTimeout(() => { const t = document.querySelector("#tab-bk .tscroll"); if (t) t.scrollIntoView({ behavior: "smooth", block: "start" }); }, 60); return; } const kc = e.target.closest && e.target.closest("[data-kpic]"); if (kc && typeof bkF !== "undefined") { const key = kc.dataset.kpic, sh = kc.dataset.kshop || ""; if (bkF.kpi === key && (bkF.kpiShop || "") === sh) { bkF.kpi = ""; bkF.kpiShop = ""; } else { bkF.kpi = key; bkF.kpiShop = sh; KPI_SCROLL = true; } KPI_FOCUS = e.detail === 0 ? { key, sh } : null; bkF.kpiChk = false; bkF.kpiMsg = ""; if (typeof drawBookings === "function" && TAB === "bk") drawBookings(); return; } const c = e.target.closest && e.target.closest("[data-kpip]"); if (c) { KPI_P = c.dataset.kpip; if (typeof drawBookings === "function" && TAB === "bk") drawBookings(); } });
function resvBkHead() {
  const list = cancelReqs();
  return `<div class="bk-views" role="tablist">${[["list", "📋 목록"], ["month", "📅 월별 보기"], ["region", "📍 방문 완료 업체 · 지역별"]].map(([k, n]) => `<button class="chip ${bkView === k ? "on" : ""}" data-bkv="${k}">${n}</button>`).join("")}</div>
    ${bkView === "list" && bkF.chip === "test" ? "" : kpiHtml(bkView === "list" && !bkF.todo)}
    ${list.length ? `<div class="box cx-box"><h3>🙏 취소 요청 ${list.length}건 <small>확정 또는 거절을 눌러 주세요</small></h3>${list.map(b => `<div class="cx-row">
      <div><b>${dayKo(b.visit_date)} ${esc(b.visit_time || "")}</b> · ${esc(shopName(b))}<br><span class="hint">${esc(b.code)} · ${esc(b.customer_name || "")} · 요청 ${dt(b.cancel_req_at)}</span></div>
      <div class="btn-row"><button class="btn sm" data-cxopen="${b.id}">예약 열기</button><button class="btn sm" data-cxno="${b.id}">취소 거절</button><button class="btn sm danger" data-cxok="${b.id}">취소 확정</button></div></div>`).join("")}</div>` : ""}`;
}
function resvBkBind(el) {
  const by = id => BOOKINGS.find(b => b.id === id);
  el.querySelectorAll("[data-bkv]").forEach(x => x.onclick = () => { bkView = x.dataset.bkv; drawBookings(); });
  el.querySelectorAll("[data-cxopen]").forEach(x => x.onclick = () => openBooking(x.dataset.cxopen));
  el.querySelectorAll("[data-cxok]").forEach(x => x.onclick = () => cancelOk(by(x.dataset.cxok), drawBookings));
  el.querySelectorAll("[data-cxno]").forEach(x => x.onclick = () => cancelNo(by(x.dataset.cxno), drawBookings));
}


/* ----- 월별 예약 보기 (달력) ----- */
const byTime = (a, b) => String(a.visit_time || "99").localeCompare(String(b.visit_time || "99"));
function drawMonth(el) {
  calMonth = calMonth || vnMonth();
  const [y, m] = calMonth.split("-").map(Number), first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(), days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const inM = BOOKINGS.filter(b => (b.visit_date || "").startsWith(calMonth) && managed(b));
  if (!calDay || !calDay.startsWith(calMonth)) calDay = vnToday().startsWith(calMonth) ? vnToday() : (inM.map(b => b.visit_date).sort()[0] || calMonth + "-01");
  const on = d => inM.filter(b => b.visit_date === d).sort(byTime);
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(`<div class="cal-cell off"></div>`);
  for (let d = 1; d <= days; d++) {
    const iso = `${calMonth}-${String(d).padStart(2, "0")}`, l = on(iso), ok = l.filter(b => b.status !== "cancelled"), no = l.filter(b => b.status === "cancelled");
    const shown = [...ok, ...no].slice(0, 3);
    cells.push(`<button type="button" class="cal-cell${iso === calDay ? " sel" : ""}${iso === vnToday() ? " today" : ""}" data-day="${iso}" aria-label="${m}월 ${d}일 · 확정 ${ok.length}건 · 취소 ${no.length}건">
      <span class="cal-n">${d}</span>
      <span class="cal-ev">${shown.map(b => `<span class="ev${b.status === "cancelled" ? " cx" : wasChanged(b) ? " chg" : ""}">${b.status === "cancelled" ? "<b>취소</b> " : wasChanged(b) ? "<b>변경</b> " : ""}${routeOf(b) === "site" ? "🌐 " : ""}${esc(b.visit_time || "")} ${esc(b.customer_name || "")} · ${esc(shopName(b))}</span>`).join("")}${l.length > 3 ? `<span class="more">+${l.length - 3}건</span>` : ""}</span>
      <span class="cal-ct">${ok.length ? `<i class="ok">${ok.length}</i>` : ""}${no.length ? `<i class="cx">취${no.length}</i>` : ""}</span></button>`);
  }
  const day = on(calDay), ok = day.filter(b => b.status !== "cancelled"), no = day.filter(b => b.status === "cancelled");
  const row = b => `<button type="button" class="cal-row${b.status === "cancelled" ? " cx" : wasChanged(b) ? " chg" : ""}" data-cb="${b.id}"><b>${esc(b.visit_time || "시간 미정")}</b>
    <span><b>${esc(b.customer_name || "(이름 없음)")}</b>${custTagSafe(b.customer_id)} · ${b.people}명<br><small class="hint">${esc(shopName(b))} · ${esc(b.menu_name || "-")}${b.cancel_reason ? ` · 사유: ${esc(b.cancel_reason)}` : ""}${toldTxt(b.id) ? ` · ${toldTxt(b.id)}` : ""}</small></span>
    <span>${resvBadge(b)}</span></button>`;
  el.innerHTML = resvBkHead() + `
    <div class="cal-top"><button class="btn sm" data-mv="-1" aria-label="이전 달">‹</button><h3>${monthKo(calMonth)}</h3><button class="btn sm" data-mv="1" aria-label="다음 달">›</button><button class="btn sm" data-mv="0">이번 달</button>
      <span class="hint">확정 ${inM.filter(b => b.status !== "cancelled").length}건 · 취소 ${inM.filter(b => b.status === "cancelled").length}건</span></div>
    <div class="cal">${["일", "월", "화", "수", "목", "금", "토"].map(x => `<div class="cal-w">${x}</div>`).join("")}${cells.join("")}</div>
    <div class="box cal-day"><h3>${dayKo(calDay)} 예약</h3>
      ${ok.map(row).join("") || `<p class="hint">확정된 예약이 없어요</p>`}
      ${no.length ? `<h4>취소</h4>${no.map(row).join("")}` : ""}</div>
    <p class="hint" style="margin:10px 0 40px">달력에는 확정된 예약이 보여요. <b>초록</b> 확정 · <b>주황</b> 확정(변경 있음) · <b>빨강</b> 확정 후 취소예요. 날짜를 누르면 아래에 그날 목록이 나와요.</p>`;
  resvBkBind(el);
  el.querySelectorAll("[data-day]").forEach(x => x.onclick = () => { calDay = x.dataset.day; drawMonth(el); });
  el.querySelectorAll("[data-mv]").forEach(x => x.onclick = () => { const v = +x.dataset.mv; calMonth = v ? addMonth(calMonth, v) : vnMonth(); calDay = null; drawMonth(el); });
  el.querySelectorAll("[data-cb]").forEach(x => x.onclick = () => openBooking(x.dataset.cb));
}

/* ----- 예약관리: 변경 창 (날짜 · 시간 · 인원) ----- */
function resvEdit(b, after) {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal rv-edit" style="width:min(440px,calc(100% - 32px))"><h2>🔁 예약 ${esc(b.code)} 변경</h2>
    <p class="hint">${esc(b.customer_name || "")} · ${esc(shopName(b))}</p>
    <label class="f"><span>날짜</span><input type="date" data-f="date" value="${esc(b.visit_date || "")}"></label>
    <label class="f"><span>시간</span><input type="time" data-f="time" value="${esc(b.visit_time || "")}"></label>
    <label class="f"><span>인원</span><input type="number" min="1" max="30" data-f="ppl" value="${b.people}"></label>
    <p class="hint">${b.status === "confirmed" && V98 ? "저장하면 손님 사이트 채팅에 변경 안내가 가요. " : ""}업체에는 자동으로 가지 않으니 '업체에 알리기'를 눌러 주세요.</p>
    ${V98 ? "" : `<p class="notice warn">손님 채팅 안내 · 변경 표시를 쓰려면 <code>${NEED98}</code></p>`}
    <p class="err-text"></p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes>변경 저장</button></div></div>`;
  document.body.appendChild(d);
  const f = k => d.querySelector(`[data-f="${k}"]`), err = d.querySelector(".err-text"), yes = d.querySelector("[data-yes]");
  d.querySelector("[data-no]").onclick = () => d.remove();
  yes.onclick = async () => {
    const date = f("date").value, time = f("time").value || null, ppl = Math.floor(+f("ppl").value);
    if (!date) { err.textContent = "날짜를 골라 주세요."; return; }
    if (!(ppl >= 1 && ppl <= 30)) { err.textContent = "인원은 1~30명으로 적어 주세요."; return; }
    if (BKI.multi(b) && ppl !== b.people) { err.textContent = "사람마다 메뉴가 다른 예약이라 인원은 여기서 못 바꿔요. 예약 상세의 '메뉴별 인원'에서 메뉴와 인원을 함께 고쳐 주세요."; return; }
    if (date === b.visit_date && (time || "") === (b.visit_time || "") && ppl === b.people) { err.textContent = "바뀐 내용이 없어요."; return; }
    const patch = { visit_date: date, visit_time: time, people: ppl };
    if (b.unit_price && ppl !== b.people) patch.list_price = b.unit_price * ppl;
    yes.disabled = true;
    try { await updBooking(b.id, patch, "예약 변경"); } catch (e) { yes.disabled = false; return; }
    d.remove(); toast("변경했어요 · 업체에도 알려 주세요"); drawCounts(); after && after();
  };
}

/* ----- 예약관리 상태 (목록과 문의 기록 배지가 같은 함수를 써요) ----- */
/* 확정 전 상태는 '누구 차례'로 나눠요 (12/29): 우리 차례(주황) 답변 필요 · 확정 대기 · 조율 중 / 업체 차례(파랑) 업체 확인 중 / 손님 차례(회색) 손님 답 대기
   문의중(ask)은 채팅이 없는 카톡 · 전화 직접 입력 문의에만 남아요 (전처럼 직원이 입력할 때 정해요) · 예약 보류는 더 안 써요 */
const RS = { reply: "답변 필요", await: "손님 답 대기", shop: "업체 확인 중", shok: "확정 대기", adj: "조율 중", ask: "문의중", ok: "예약 확정", cxb: "취소 · 확정 전", cx: "취소 · 확정 후", end: "예약 안 함", done: "방문 완료", direct: "직접 예약" };
const PRE_K = ["reply", "await", "shop", "shok", "adj", "ask"];   // 확정 전 · 아직 진행 중인 상태
let FLAG = {};   // 문의 · 예약마다 직원이 남긴 표시 (universe175 resv_flag): { shop: 확인 요청 시각 | 없음, rc: 다시 확인일 | null(지움) | 없음 } · 키 = 채팅 · 문의 번호, 예약은 "b:예약번호"
async function loadTurnFlags() {
  const r = await fetchAll(() => sb.from("customer_history").select("action,body,at,thread_id,inquiry_id,booking_id").in("action", ["업체 확인 중", "업체 확인됨", "다시 확인일", "문의 종료", "문의 다시 열기"]).order("id", { ascending: false }));
  FLAG = {}; if (r.error) return;
  (r.data || []).forEach(h => {
    const k = h.thread_id || h.inquiry_id || (h.booking_id ? "b:" + h.booking_id : ""); if (!k) return;
    const F = FLAG[k] = FLAG[k] || {};
    if (h.action === "문의 종료" || h.action === "문의 다시 열기") { if (!("endSeen" in F)) { F.endSeen = 1; if (h.action === "문의 종료") F.end = h.at; } }   // 카톡 · 전화 직접 입력 문의의 종료 (가장 나중 줄)
    else if (h.action === "다시 확인일") { if (!("rc" in F)) F.rc = /^\d{4}-\d\d-\d\d$/.test(h.body || "") ? h.body : null; }
    else if (!("shopSeen" in F)) { F.shopSeen = 1; if (h.action === "업체 확인 중") F.shop = h.at; }
  });
}
let TURN = {}, TURN_OK = null, TURN_AT = 0;   // 채팅방마다 사람이 쓴 마지막 글 (universe174 chat_turns · 읽기 전용)
async function loadTurns() {
  if (TURN_OK && Date.now() - TURN_AT < 15000) return;
  const r = await fetchAll(() => sb.rpc("chat_turns").order("thread_id"));
  if (r.error) { TURN = {}; TURN_OK = false; return; }
  TURN = {}; (r.data || []).forEach(t => { TURN[t.thread_id] = t; }); TURN_OK = true; TURN_AT = Date.now();
}
let MARK = {};   // MARK: 버튼으로 마지막에 지정한 상태 (손님 이력)
/* 표 첫 줄(제목 줄) 필터: 방문 날짜 · 기록 날짜 · 업체 (고른 값은 bkF.col · 상태 칩은 bkF.chip) */
const ymdLocal = ts => { if (!ts) return ""; const d = new Date(ts); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const dayShift = (ymd, n) => new Date(Date.parse(ymd + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);

/* ===== 표 첫 줄 깔때기 필터 (엑셀처럼: 검색 · 건수 · 여러 개 고르기) =====
   defs = { 칸: { label, opts: [{ v, label, match(줄) }] } } · sel = { 칸: [고른 v] }
   한 칸에서 고른 것끼리는 '또는', 칸끼리는 '그리고' */
const fnDayLabel = d => `${d.slice(2, 4)}/${+d.slice(5, 7)}/${+d.slice(8)}`;
function fnDateDef(label, rows, get, quick) {
  const today = vnToday(), now = ymdLocal(Date.now());
  const Q = { today: ["오늘", d => d === today], tmr: ["내일", d => d === dayShift(today, 1)], next: ["오늘 이후", d => !!d && d >= today], past: ["지난 날짜", d => !!d && d < today],
    none: ["날짜 입력 전", d => !d], d7: ["최근 7일", d => !!d && d >= dayShift(now, -6)], d30: ["최근 30일", d => !!d && d >= dayShift(now, -29)] };
  const days = [...new Set(rows.map(get).filter(Boolean))].sort().reverse();
  return { label, opts: [...quick.map(k => ({ v: k, label: Q[k][0], match: r => Q[k][1](get(r) || "") })), ...days.map(d => ({ v: d, label: fnDayLabel(d), match: r => get(r) === d }))] };
}
function fnValueDef(label, rows, key, text) {
  const m = new Map(); rows.forEach(r => { const k = key(r); if (!m.has(k)) m.set(k, text(r)); });
  return { label, opts: [...m].sort((a, b) => a[1].localeCompare(b[1], "ko")).map(([v, n]) => ({ v, label: n, match: r => key(r) === v })) };
}
const fnOn = (sel, k) => !!(sel[k] && sel[k].length);
const fnAny = sel => Object.keys(sel).some(k => fnOn(sel, k));
const fnPass = (defs, sel, row) => Object.keys(sel).every(k => !fnOn(sel, k) || !defs[k] || defs[k].opts.some(o => sel[k].includes(o.v) && o.match(row)));
const FN_ICON = `<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path fill="currentColor" d="M.5 1h11L7.5 6v5l-3-1.6V6z"/></svg>`;
const fnHead = (k, label, sel) => `<span class="fn-h">${label}<button type="button" class="fn-btn ${fnOn(sel, k) ? "on" : ""}" data-fn="${k}" aria-label="${label} 필터" aria-haspopup="dialog">${FN_ICON}</button></span>`;
/* 필터 창 자리: 일반 표는 문서 기준(스크롤과 같이 움직임) · 창(모달) 안의 표는 화면 기준으로 띄워 창 위에 보이고 화면 밖으로 안 나가요 */
function fnPlace(p, btn) {
  const r = btn.getBoundingClientRect(), w = p.offsetWidth, h = p.offsetHeight, vw = document.documentElement.clientWidth, vh = innerHeight;
  if (btn.closest(".overlay")) {
    p.style.position = "fixed";
    p.style.left = Math.max(8, Math.min(r.left - 12, vw - w - 8)) + "px";
    p.style.top = Math.max(8, Math.min(r.bottom + 6, vh - h - 8)) + "px";
  } else {
    p.style.left = Math.max(8, Math.min(r.left + scrollX - 12, scrollX + vw - w - 8)) + "px";
    p.style.top = r.bottom + scrollY + 6 + "px";
  }
}
function fnClose() { const p = document.querySelector(".fn-pop"); if (p) p.remove(); }
function fnOpen(btn, def, rows, cur, onChange) {
  const k = btn.dataset.fn, again = document.querySelector(".fn-pop");
  if (again && again.dataset.k === k) return fnClose();
  fnClose();
  const sel = new Set(cur), p = document.createElement("div"); p.className = "fn-pop"; p.dataset.k = k; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", def.label + " 필터");
  const opts = def.opts.map(o => ({ ...o, n: rows.filter(o.match).length }));
  p.innerHTML = `<div class="fn-q"><input type="search" placeholder="검색..." aria-label="${esc(def.label)} 검색"></div>
    <button type="button" class="fn-row fn-all"><span>전체</span><em>${rows.length}</em></button>
    <div class="fn-list">${opts.map((o, i) => `<label class="fn-row"><input type="checkbox" data-i="${i}" ${sel.has(o.v) ? "checked" : ""}><span>${esc(o.label)}</span><em>${o.n}</em></label>`).join("") || `<p class="hint" style="padding:8px 14px">고를 값이 없어요</p>`}</div>`;
  document.body.appendChild(p);
  fnPlace(p, btn);
  const q = p.querySelector("input[type=search]");
  q.oninput = () => { const t = q.value.trim().toLowerCase(); p.querySelectorAll(".fn-list .fn-row").forEach(x => { x.hidden = !!t && !x.querySelector("span").textContent.toLowerCase().includes(t); }); };
  p.querySelector(".fn-all").onclick = () => { sel.clear(); p.querySelectorAll("[data-i]").forEach(x => { x.checked = false; }); onChange([]); };
  p.querySelectorAll("[data-i]").forEach(x => x.onchange = () => { const v = opts[+x.dataset.i].v; x.checked ? sel.add(v) : sel.delete(v); onChange([...sel]); });
  if (matchMedia("(pointer:fine)").matches) q.focus({ preventScroll: true });
}
document.addEventListener("pointerdown", e => { if (!e.target.closest(".fn-pop,.fn-btn")) fnClose(); });
document.addEventListener("keydown", e => { if (e.key === "Escape") fnClose(); });
addEventListener("popstate", fnClose);
const holdKey = (cust, book) => book ? "b:" + book : "c:" + cust;
/* 직접 예약(종료): 손님이 엉클데이를 거치지 않고 업체에 바로 예약한 경우
   손님 기록(customer_logs · note)에 정해진 한 줄을 남기고, 가장 나중 줄로 켜짐/꺼짐을 정해요. 예약 상태는 안 바꿔요. */
const DIRECT_ON = "[직접 예약] 업체에 직접 예약 · 대기 손님에서 뺌", DIRECT_OFF = "[직접 예약 되돌림] 대기 손님으로 다시";
let DIRECT = {};   // "b:예약" 또는 "c:손님" → 표시한 시각
async function loadDirect() {
  const r = await sb.from("customer_logs").select("customer_id,booking_id,body,at").eq("kind", "note").in("body", [DIRECT_ON, DIRECT_OFF]).order("id", { ascending: false }).limit(1000);
  if (r.error) return console.error(r.error);
  const seen = {}, on = {};
  r.data.forEach(l => { const k = holdKey(l.customer_id, l.booking_id); if (seen[k]) return; seen[k] = 1; if (l.body === DIRECT_ON) on[k] = l.at; });
  DIRECT = on;
}
// 확정한 적 없는 예약에만 적용해요 (확정하면 원래 상태가 보여요)
const isDirectBk = b => !!DIRECT["b:" + b.id] && (PRE_ST.includes(b.status) || b.status === "cancelled") && !cxAfter(b);
async function setDirect(customer, booking, on) {
  const r = await sb.from("customer_logs").insert({ customer_id: customer, booking_id: booking || null, kind: "note", body: on ? DIRECT_ON : DIRECT_OFF });
  if (r.error) { dbErr(r.error, "직접 예약 표시"); return false; }
  await loadDirect(); if (typeof INQ !== "undefined") INQ.rows = null;
  drawCounts(); toast(on ? "직접 예약으로 정리했어요" : "대기 손님으로 되돌렸어요");
  return true;
}
async function loadHolds() {
  await Promise.all([loadDirect(), loadTurns(), loadTurnFlags()]);
  const r = await fetchAll(() => sb.from("customer_history").select("action,body,customer_id,booking_id").in("action", ["문의중", "예약함", "예약 대기", "예약 보류", "예약 취소"]).order("id", { ascending: false }));
  MARK = {};
  (r.data || []).forEach(h => {
    if (h.action === "예약 대기" && String(h.body || "").startsWith("(오픈")) return;   // 예전 자동 계산 줄은 상태로 보지 않아요
    const k = holdKey(h.customer_id, h.booking_id); if (!MARK[k]) MARK[k] = h.action;
  });
}
// 예약이 있는 줄
function bkState(b) {
  if (cxAfter(b)) return { k: "cx" };
  if (b.status === "noshow") return { k: "cx", note: "노쇼" };
  if (isDirectBk(b)) return { k: "direct" };
  if (b.status === "visited" || b.status === "settled") return { k: "done" };
  if (b.status === "confirmed") return { k: "ok" };
  if (b.status === "cancelled") return { k: "cxb" };                          // 확정한 적 없는 취소 (확정 후 취소는 위에서)
  const m = MARK[holdKey(null, b.id)];
  if (b.status === "rejected") return { k: "adj", note: "업체 불가" };           // 업체 일정 문제
  if (b.status === "reschedule") return { k: "adj", note: "시간 변경 안내" };
  if (m === "예약 대기") return { k: "adj" };                                    // 직원이 '조율 중으로' 지정
  if (b.status === "shop_ok") return { k: "shok" };                              // 업체가 OK · 우리가 확정할 차례
  if (b.status === "requested") return { k: "shop" };                            // 업체에 확인하는 중
  return { k: "ask" };
}
// 예약이 아직 없는 손님 줄 (상담 반영 기록)
function logState(l) {
  if (l.status === "visited") return { k: "done" };
  const d = DIRECT[holdKey(l.customer_id, null)];
  if (d && Date.parse(d) >= Date.parse(l.at)) return { k: "direct" };   // 그 뒤에 새 상담을 반영하면 다시 대기 손님
  const m = MARK[holdKey(l.customer_id, null)];
  if (m === "예약 취소" || (!m && l.status === "cancelled")) return { k: "cxb" };
  const F0 = FLAG[l.thread_id || l.inquiry_id] || {};
  if (!l.thread_id && F0.end && Date.parse(F0.end) >= Date.parse(l.at)) return { k: "end", note: "문의 종료" };   // 직접 입력 문의: 종료한 뒤 새로 반영하면 다시 대기 손님
  if (m === "예약 대기") return { k: "adj" };
  // 채팅이 있는 문의는 사람이 쓴 마지막 글로 정해요 (자동 안내 제외) · SQL 전이거나 글이 없으면 전처럼 '문의중'
  const t = l.thread_id && TURN_OK ? TURN[l.thread_id] : null, F = FLAG[l.thread_id || l.inquiry_id] || {};
  if (t && t.last_from && t.status === "closed" && l.status !== "booked") return { k: "end", note: "문의 종료" };
  // 직원이 [문의 종료]를 누른 채팅 문의 (문의 종료 이력): '예약함'으로 반영한 문의는 채팅방이 닫혀도 위 줄이 종료로 안 보므로 이력으로 정해요 · 채팅 정보(chat_turns)가 없을 때도 같아요 · 손님이 그 뒤에 새 글을 쓰면 다시 대기 손님
  if (l.thread_id && F.end && Date.parse(F.end) >= Date.parse(l.at) && !(t && t.last_from === "guest" && Date.parse(t.last_at) > Date.parse(F.end)) && (l.status === "booked" || !t)) return { k: "end", note: "문의 종료" };
  // '업체에 확인 중'으로 표시한 뒤 손님이 새로 글을 쓰면 다시 답변 필요
  if (F.shop && !(t && t.last_from === "guest" && Date.parse(t.last_at) > Date.parse(F.shop))) return { k: "shop", note: "업체에 확인 중" };
  if (t && t.last_from) return { k: t.last_from === "guest" ? "reply" : "await" };
  return { k: m === "예약 보류" ? "await" : "ask" };   // 카톡 · 전화 직접 입력 문의는 전처럼 직원이 정해요 (예전 '보류' 표시는 손님 답 대기로 봐요)
}
/* ⏰ 다시 확인일: 손님 답 대기 · 업체 확인 중 · 조율 중에서만 · 직원이 정한 날짜가 먼저, 없으면 손님 답 대기는 직원이 마지막으로 답한 날 + 1일 · 업체 확인 중(표시한 건)은 표시한 날 + 1일 · 조율 중은 정할 때만 */
const vnYmd = iso => new Date(Date.parse(iso) + 7 * 36e5).toISOString().slice(0, 10);
function rcOf(k, key, thread) {
  if (!["await", "adj", "shop"].includes(k)) return null;
  const F = FLAG[key] || {}; let d = F.rc, dflt = false;
  if (d === undefined) {
    const t = thread && TURN_OK ? TURN[thread] : null;
    if (k === "await" && t && t.last_staff_at) { d = dayShift(vnYmd(t.last_staff_at), 1); dflt = true; }
    else if (k === "shop" && F.shop) { d = dayShift(vnYmd(F.shop), 1); dflt = true; }
  }
  return d ? { d, dflt, due: d <= vnToday() } : null;
}
// ⌛ 직원이 마지막으로 답한 지 24시간이 넘었고 아직 열려 있으면 '문의 종료할까요?' 제안 (표시만 · 자동으로 닫지 않아요)
const endHint = (k, thread, r) => { const t = thread && TURN_OK ? TURN[thread] : null; return k === "await" && !!t && t.status === "open" && t.last_from === "admin" && !!t.last_staff_at && Date.now() - Date.parse(t.last_staff_at) > 864e5 && !(r && !r.dflt && !r.due); };
const rsBadge = (k, label) => `<span class="rs rs-${k}">${label || RS[k]}</span>`;

/* ----- 📅 예약관리 목록 (확정 전 손님 + 모든 예약) ----- */
// 🔀 줄 순서: 처리할 일이 위로 — ① 우리 차례(답변 필요 · 확정 대기 · 조율 중 · 문의중) ② 업체 · 손님 차례 ③ 예약 확정(방문이 가까운 순) ④ 방문 완료 ⑤ 취소 · 확정 후 취소 · 직접 예약으로 종료 (맨 아래)
//   묶음 안에서는 기록일 최신순 · 기록일/방문 머리의 ↕ 로 직접 고르면 묶음 순서 대신 그 값으로 전체를 정렬해요 (화면 순서만 · DB · 예약 상태는 안 바뀜)
const RV_GRP = { reply: 1, ask: 1, shok: 1, adj: 1, shop: 2, await: 2, ok: 3, done: 4, cxb: 5, cx: 5, end: 5, direct: 5 };   // 우리 차례가 맨 위 → 업체 · 손님 차례
function resvOrder(P, B, sort) {
  const today = vnToday(), items = [...P.map((p, i) => ({ p, i, s: p.s, rec: p.l.at || "", vis: p.l.wish_date || "" })), ...B.map(x => ({ b: x, s: x.s, rec: x.b.created_at || "", vis: x.b.visit_date ? x.b.visit_date + (x.b.visit_time || "") : "" }))];
  // (B 줄의 b 는 { b, s } 모양 그대로예요 — rowB 가 그대로 받아요)
  const cmpStr = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  if (sort && sort.k) {
    const key = it => sort.k === "visit" ? it.vis : it.rec, dir = sort.dir === "asc" ? 1 : -1;
    return items.sort((a, b) => { const ka = key(a), kb = key(b); if (!ka && !kb) return cmpStr(b.rec, a.rec); if (!ka) return 1; if (!kb) return -1; return dir * cmpStr(ka, kb) || cmpStr(b.rec, a.rec); });
  }
  const up = it => (it.vis || "9999").slice(0, 10) >= today;
  return items.sort((a, b) => {
    const ga = RV_GRP[a.s.k] || 1, gb = RV_GRP[b.s.k] || 1; if (ga !== gb) return ga - gb;
    if (ga === 3) { const ua = up(a), ub = up(b); if (ua !== ub) return ua ? -1 : 1; const c = ua ? cmpStr(a.vis, b.vis) : cmpStr(b.vis, a.vis); if (c) return c; }
    return cmpStr(b.rec, a.rec);
  });
}
// 상담에서 반영(문의중 · 예약)했지만 아직 예약이 없는 손님 + 모든 예약 (확정 · 취소해도 줄이 남아요)
async function resvLogs() {
  const r = await fetchAll(() => sb.from("customer_logs").select("*").eq("kind", "crm").order("id", { ascending: false }));
  return r.data || [];
}
const RV_PER = () => { let v = 0; try { v = +localStorage.getItem("ud_resv_per"); } catch (e) {} return [20, 50, 100].includes(v) ? v : 20; };
function rvPager(g) {
  const pg = bkF.page, n = g.pages, from = g.total ? (pg - 1) * g.per + 1 : 0, to = Math.min(g.total, pg * g.per);
  const nb = (l, p, label, dis) => `<button type="button" class="pg-n" data-rvpg="${p}" aria-label="${label}" ${dis ? "disabled" : ""}>${l}</button>`;
  return `<div class="pager"><span class="pg-info${g.on ? " on" : ""}">조건에 맞는 ${g.total}건 중 ${from}-${to}</span><span class="pg-nav">${nb("«", 1, "첫 쪽", pg <= 1)}${nb("‹", pg - 1, "이전 쪽", pg <= 1)}<span class="pg-info">${pg} / ${n}쪽</span>${nb("›", pg + 1, "다음 쪽", pg >= n)}${nb("»", n, "마지막 쪽", pg >= n)}</span><label class="pg-per">한 쪽에 <select class="rv-per" aria-label="한 쪽에 보이는 개수">${[20, 50, 100].map(v => `<option value="${v}" ${v === g.per ? "selected" : ""}>${v}개</option>`).join("")}</select></label></div>`;
}
const RESV_SEL = new Set();   // 예약관리에서 고른 줄 (p:손님id = 예약 전 손님 · b:예약id)
const OK_SUB = ["ok", "okY", "okN"];   // 예약 확정 칩의 하위 필터
let RESV_DRAW = 0;
/* ===== 🔗 채팅 손님과 따로 만든 예약을 예약번호로 연결 (universe186 · 관리자만) =====
   예약의 손님을 채팅 손님으로 옮기고 문의 기록 결과를 '예약함'으로 · 예약 상태 · 날짜는 안 바꿔요 · 해제하면 원래대로 */
const BKL_NEED = "먼저 supabase/universe186.sql 을 실행해 주세요";
async function bkLinkBox(th, preset) {
  if (!th || document.querySelector(".bkl-modal")) return;
  const stName = s => (typeof ST_SHORT !== "undefined" && ST_SHORT[s]) || s || "";
  const bkOf = code => { const c = String(code || "").trim().toUpperCase(); return c ? ([...(typeof BOOKINGS !== "undefined" ? BOOKINGS : []), ...(typeof TEST_BK !== "undefined" ? TEST_BK : [])].find(x => String(x.code || "").toUpperCase() === c) || null) : null; };
  let guest = th.lang || "ko", cur = null, needSql = false;
  try { const g = await sb.rpc("chat_guest_langs", { p_threads: [th.id] }); if (g && g.data && g.data[th.id]) guest = g.data[th.id]; } catch (e) {}
  try { const r = await sb.from("booking_chat_links").select("*").eq("thread_id", th.id).eq("active", true).limit(1); if (r.error) needSql = true; else cur = (r.data || [])[0] || null; } catch (e) { needSql = true; }
  const d = document.createElement("div"); d.className = "overlay center";
  const lgN = l => (typeof LANG_KO !== "undefined" && LANG_KO[l]) || l;
  const row = b => `<div class="bkl-pv"><b>${esc(b.code)}</b> · ${esc(shopName(b))} · ${esc(typeof dayKo === "function" ? dayKo(b.visit_date) : b.visit_date || "")} ${esc(b.visit_time || "")} · ${b.people || "-"}명 · <span class="chip">${esc(stName(b.status))}</span> · 안내 언어 ${esc(lgN(b.lang || "ko"))}</div>`;
  d.innerHTML = `<div class="modal bkl-modal" style="width:min(520px,calc(100% - 32px))"><h2>🔗 예약 번호로 연결</h2>
    <p class="hint">이 채팅 손님이 직원이 따로 만든 예약을 한 사람으로 묶어요. 예약 상태 · 날짜 · 시간은 바뀌지 않고, 해제하면 원래대로 돌아와요.<br>채팅 언어: <b>${esc(lgN(guest))}</b></p>
    ${needSql ? `<p class="warn">${BKL_NEED}</p>` : ""}
    <div id="blCur">${cur && bkOf((BOOKINGS.find(x => x.id === cur.booking_id) || {}).code) ? `<div class="box"><b>지금 연결된 예약</b>${row(BOOKINGS.find(x => x.id === cur.booking_id))}<button class="btn sm" data-unl>연결 해제</button></div>` : ""}</div>
    <div class="two"><label class="f"><span>예약 번호</span><input id="blCode" maxlength="40" placeholder="UD-1230-0000" value="${esc(preset || "")}"></label><div style="align-self:end"><button class="btn" data-find>찾기</button></div></div>
    <div id="blPv" class="hint"></div><div id="blMsg" role="status" class="hint"></div>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-go disabled>연결하기</button></div></div>`;
  document.body.appendChild(d);
  const $q = s => d.querySelector(s), pv = $q("#blPv"), msg = $q("#blMsg"), go = $q("[data-go]"); let found = null;
  d.querySelector("[data-no]").onclick = () => d.remove();
  const find = () => { found = bkOf($q("#blCode").value); go.disabled = !found || needSql; pv.innerHTML = found ? row(found) : ($q("#blCode").value.trim() ? "그 번호의 예약을 찾지 못했어요" : ""); };
  $q("[data-find]").onclick = find; $q("#blCode").oninput = find; $q("#blCode").onkeydown = e => { if (e.key === "Enter") find(); };
  if (preset) find();
  const finish = async (r, b) => {
    await (typeof loadCrm === "function" ? loadCrm() : 0); if (typeof INQ !== "undefined") INQ.rows = null;
    if (typeof loadBookings === "function") { try { await loadBookings(); } catch (e) {} }
    const diff = guest && (b.lang || "ko") !== guest && (typeof LANG_KO === "undefined" || LANG_KO[guest]);
    msg.innerHTML = `✅ 연결했어요 · 이 예약은 이제 이 채팅 손님의 예약이에요.${diff ? `<br>예약 안내 언어는 <b>${esc(lgN(b.lang || "ko"))}</b>, 채팅은 <b>${esc(lgN(guest))}</b>예요. <button class="btn sm" data-lang>안내 언어를 ${esc(lgN(guest))}로 바꾸기</button>` : ""}`;
    const lb = msg.querySelector("[data-lang]"); if (lb) lb.onclick = async () => { lb.disabled = true; try { await updBooking(b.id, { lang: guest }, "안내 언어"); lb.textContent = "✅ 바꿨어요"; } catch (e) { lb.disabled = false; } };
    go.disabled = true; if (typeof crmRefresh === "function") crmRefresh();
  };
  const doLink = async force => {
    go.disabled = true;
    const r = await sb.rpc("booking_link_chat", { p_booking: found.id, p_thread: th.id, p_force: !!force });
    if (r.error) { go.disabled = false; return dbErr(r.error, /booking_link_chat/.test(r.error.message || "") ? BKL_NEED : "연결"); }
    const o = r.data || {};
    if (o.conflict) {
      go.disabled = false;
      const why = [o.was_linked || o.other_thread ? "이미 다른 채팅 손님에 연결돼 있어요" : "", o.prev_name || o.prev_bookings || o.prev_logs ? `지금은 '${o.prev_name || "이름 없는 손님"}' 손님의 예약이에요 (그 손님의 다른 예약 ${o.prev_bookings || 0}건 · 기록 ${o.prev_logs || 0}건은 그대로 남아요)` : ""].filter(Boolean).join("<br>");
      return confirmBox("이 예약을 이 채팅 손님으로 옮길까요?", () => doLink(true), why + "<br>옮긴 뒤에도 [연결 해제]로 되돌릴 수 있어요.", "옮기기", false);
    }
    if (o.already) { msg.textContent = "이미 이 채팅 손님과 연결돼 있어요"; return; }
    toast("연결했어요"); finish(o, found);
  };
  go.onclick = () => { if (found) doLink(false); };
  const un = $q("[data-unl]"); if (un) un.onclick = () => {
    const bkx = BOOKINGS.find(x => x.id === cur.booking_id);
    confirmBox("연결을 해제할까요?", async () => {
      const r = await sb.rpc("booking_unlink_chat", { p_booking: cur.booking_id });
      if (r.error) return dbErr(r.error, "연결 해제");
      toast("연결을 해제했어요 · 원래 손님으로 돌아갔어요"); if (typeof loadBookings === "function") { try { await loadBookings(); } catch (e) {} } await (typeof loadCrm === "function" ? loadCrm() : 0); if (typeof INQ !== "undefined") INQ.rows = null; if (typeof crmRefresh === "function") crmRefresh(); d.remove();
    }, `예약 ${esc(bkx ? bkx.code : "")} 이(가) 연결 전 손님과 채팅 · 문의 기록 상태로 돌아가요.`, "해제", false);
  };
}
// 연결 없이 예약관련고객으로 반영하려 할 때: 같은 손님이거나 연락처 없이 만든 최근 예약이 있으면 먼저 물어봐요 → 'link' | 'go' | 'no'
async function bkDupAsk(threadId, inquiryId) {
  let list = [];
  try { const r = await sb.rpc("booking_dup_check", { p_thread: threadId || null, p_inquiry: inquiryId || null }); if (r && !r.error && Array.isArray(r.data)) list = r.data; } catch (e) {}
  if (!list.length) return { a: "go" };
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "overlay center";
    const li = list.map(x => `<li><b>${esc(x.code)}</b> · ${esc(x.shop_name || (shopById(x.shop_id) ? shopById(x.shop_id).name.ko : x.shop_id || ""))} · ${esc(x.visit_date || "날짜 없음")} ${esc(x.visit_time || "")} · ${esc((typeof ST_SHORT !== "undefined" && ST_SHORT[x.status]) || x.status)}${x.same ? ` <span class="chip">같은 손님</span>` : ` <span class="chip">연락처 없이 만든 예약</span>`}${threadId ? ` <button class="btn sm" data-lk="${esc(x.code)}">이 예약과 연결</button>` : ""}</li>`).join("");
    d.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 32px))"><h2>⚠ 이미 있는 예약일 수 있어요</h2>
      <p class="hint">같은 손님이거나 직원이 따로 만든 최근 예약이에요. 그대로 반영하면 같은 손님의 예약이 두 번 잡힐 수 있어요.</p><ul class="bkl-dup">${li}</ul>
      <div class="btns"><button class="btn" data-no>취소</button><button class="btn" data-go>그래도 반영</button></div></div>`;
    document.body.appendChild(d);
    const end = v => { d.remove(); res(v); };
    d.querySelector("[data-no]").onclick = () => end({ a: "no" }); d.querySelector("[data-go]").onclick = () => end({ a: "go" });
    d.querySelectorAll("[data-lk]").forEach(b => b.onclick = () => end({ a: "link", code: b.dataset.lk }));
  });
}
// 확정 전 줄에서 바로 '문의 정리' (상담 기록 · 문의 고치기 창을 그대로 써요) · 예약 상태는 안 바꿔요
async function resvTidy(p, done) {
  const l = p.l; let ok = false;
  try {
    if (l.inquiry_id && typeof inqEdit === "function") {
      const r = await sb.from("inquiries").select("*").eq("id", l.inquiry_id).maybeSingle();
      if (r.data) { inqEdit(r.data); ok = true; }
    } else if (l.thread_id && typeof inqSetChat === "function") {
      const [t, m] = await Promise.all([sb.from("chat_threads").select("*").eq("id", l.thread_id).maybeSingle(),
        sb.from("chat_messages").select("body").eq("thread_id", l.thread_id).eq("sender", "guest").order("id", { ascending: true }).limit(1)]);
      if (t.data) { await inqSetChat(t.data, (m.data && m.data[0] && m.data[0].body) || "", null); ok = true; }
    }
  } catch (e) { console.warn(e); }
  const md = [...document.querySelectorAll(".inq-modal")].pop(), ov = md && md.closest(".overlay");
  if (!ok || !md || !ov) return openCustomer(l.customer_id);   // 원본이 없는 줄은 예전처럼 고객 기록
  let saved = false;
  const yes = md.querySelector("[data-yes]"); if (yes) yes.addEventListener("click", () => { saved = true; }, true);
  // 아래 버튼 줄: 고객 기록 열기 + 예약 확정은 업체 · 날짜 · 인원이 있어야 켜져요
  const btns = md.querySelector(".btns"), bk = md.querySelector("[data-book]");
  if (btns) { const a = document.createElement("button"); a.type = "button"; a.className = "btn"; a.textContent = "👤 고객 기록 열기"; a.onclick = () => { ov.remove(); openCustomer(l.customer_id); }; btns.insertBefore(a, btns.firstChild); }
  const spV = md.querySelector(".sp-v"), q = s => md.querySelector(s);
  const need = () => {
    if (!bk) return;
    const sh = (spV && spV.value && spV.value !== "-") ? spV.value : (spV && spV.value === "-" ? "" : (p.winShop || p.shop || ""));
    const date = (q('[data-wish="date"]') || {}).value, ppl = (q('[data-wish="people"]') || {}).value, pp = q('[data-wish="pp"]');
    const miss = [!sh && "업체", !date && "희망 날짜", !(ppl || (pp && pp.checked)) && "인원"].filter(Boolean);
    bk.disabled = miss.length > 0; bk.style.opacity = miss.length ? ".5" : ""; bk.title = miss.length ? miss.join(" · ") + "을(를) 채우면 켜져요" : "";
  };
  need(); md.addEventListener("input", need); md.addEventListener("change", need); md.addEventListener("click", () => setTimeout(need, 0));
  const mo = new MutationObserver(async () => {
    if (document.body.contains(ov)) return; mo.disconnect();
    if (saved) {
      const sn = id => { const s = shopById(id); return s ? s.name.ko : id; };
      try { await refreshTidyNote(l.id, sn); } catch (e) {}
    }
    if (saved && done) done();
  });
  mo.observe(document.body, { childList: true });
}
// 저장한 뒤 줄의 값(업체 · 메뉴 · 날짜 · 인원)을 읽어 이력 한 줄 (이름 · 연락처 없음 · SQL(universe185) 전에는 건너뜀)
async function refreshTidyNote(logId, sn) {
  const r = await sb.from("customer_logs").select("wish_date,wish_time,wish_people,wish_menu,thread_id,inquiry_id").eq("id", logId).maybeSingle(), w = r.data || {};
  let shop = "";
  if (w.inquiry_id) { const x = await sb.from("inquiries").select("shop_id").eq("id", w.inquiry_id).maybeSingle(); shop = (x.data || {}).shop_id || ""; }
  else if (w.thread_id) { const x = await sb.from("chat_threads").select("shop_id").eq("id", w.thread_id).maybeSingle(); shop = (x.data || {}).shop_id || ""; }
  const txt = [shop && shop !== "-" ? sn(shop) : "", w.wish_menu || "", w.wish_date ? w.wish_date.slice(5).replace("-", "/") + (w.wish_time ? " " + w.wish_time : "") : "", w.wish_people ? w.wish_people + "명" : ""].filter(Boolean).join(" · ");
  const h = await sb.rpc("inq_tidy_note", { p_log: logId, p_body: txt });
  if (h && h.error) console.warn("inq_tidy_note", h.error.message);
}
// 예약관련고객 줄에 희망 날짜 한 줄 (예약번호 없는 줄 · universe183 wish_set) · 상태는 안 바뀌고 이력에 한 줄
function wishInBox(p, done) {
  if (document.querySelector(".wish-in-box")) return;
  const l = p.l, sh = shopById(p.winShop || p.shop), hrs = sh && sh.open && sh.close ? { o: String(sh.open), c: String(sh.close) } : null;
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal wish-in-box" role="dialog" aria-label="희망 날짜 입력" style="width:min(420px,calc(100% - 32px))"><h2>📅 희망 날짜 입력</h2>
    <p class="hint"><b>${esc(p.name || "(이름 없음)")}</b>${p.shop && sh ? " · " + esc(sh.name.ko) : ""} · 상태는 그대로예요</p>
    <div class="three"><label class="f"><span>날짜 <em>*</em></span><input type="date" id="wiDate" value="${esc(l.wish_date || "")}"></label>
    <label class="f"><span>시간 <small class="hint">(비워도 돼요)</small></span><input type="time" id="wiTime" value="${esc(l.wish_time || "")}"></label>
    <label class="f"><span>인원 <small class="hint">(비워도 돼요)</small></span><input type="number" id="wiPpl" min="1" max="30" inputmode="numeric" value="${esc(String(l.wish_people || ""))}"></label></div>
    <p class="hint" id="wiWarn" style="color:#B04700;min-height:1.2em" aria-live="polite"></p><p class="err" id="wiErr" role="alert"></p>
    <div class="btn-row"><button type="button" class="btn" id="wiNo">닫기</button><button type="button" class="btn main" id="wiOk">저장</button></div></div>`;
  document.body.appendChild(d);
  const q = id => d.querySelector("#" + id), close = () => d.remove();
  const mins = t => { const m = /^(\d{1,2}):(\d\d)/.exec(t || ""); return m ? +m[1] * 60 + +m[2] : null; };
  const warn = () => {   // 경고만 (막지 않아요)
    const w = []; const dv = q("wiDate").value, tv = q("wiTime").value;
    if (dv && dv < vnToday()) w.push("오늘 이전 날짜예요");
    if (hrs && tv) { const t = mins(tv), o = mins(hrs.o), c0 = mins(hrs.c), c = c0 === 0 ? 1440 : c0; if (t != null && o != null && c != null && (t < o || t > c)) w.push(`영업시간(${hrs.o}~${hrs.c})을 벗어나요`); }
    q("wiWarn").textContent = w.length ? "⚠ " + w.join(" · ") + " (저장은 돼요)" : "";
  };
  ["wiDate", "wiTime"].forEach(k => q(k).oninput = warn); warn();
  q("wiNo").onclick = close; d.addEventListener("click", e => { if (e.target === d) close(); }); d.addEventListener("keydown", e => { if (e.key === "Escape") close(); });
  q("wiDate").focus();
  q("wiOk").onclick = async () => {
    const dv = q("wiDate").value, tv = q("wiTime").value, pv = q("wiPpl").value.trim();
    if (!dv) { q("wiErr").textContent = "날짜를 골라 주세요."; return; }
    if (pv && !(/^\d+$/.test(pv) && +pv >= 1 && +pv <= 30)) { q("wiErr").textContent = "인원은 1~30명으로 적어 주세요."; return; }
    q("wiOk").disabled = true;
    const r = await sb.rpc("wish_set", { p_log: l.id, p_date: dv, p_time: tv || null, p_people: pv ? +pv : null });
    if (r.error) { q("wiOk").disabled = false; q("wiErr").textContent = /wish_set|schema cache|function/i.test(r.error.message || "") ? "저장하려면 supabase/universe183.sql 을 먼저 실행해 주세요." : (r.error.message || "저장하지 못했어요"); return; }
    l.wish_date = dv; l.wish_time = tv || null; l.wish_people = pv ? +pv : null;
    close(); toast("희망 날짜를 저장했어요 · " + wishDay(dv) + (tv ? " " + tv : "") + (pv ? " · " + pv + "명" : "")); if (done) await done();
  };
}
async function drawResv(el) {
  const no = ++RESV_DRAW, stale = () => no !== RESV_DRAW || TAB !== "bk" || bkView !== "list";
  if (!el.querySelector(".rv-flt")) el.innerHTML = `<div class="empty">불러오는 중…</div>`;
  if (CRM_READY === null) await loadCrm();
  if (V97 === null) await loadV97();
  const logs = await resvLogs(); await loadHolds(); await loadTestRefs();
  const hidden = new Set(CUSTOMERS.filter(c => c.hidden_at).map(c => c.id));
  const seen = new Set(), who = new Set(), pending = [], tested = [], whoT = new Set(), noOf = {}, saidBook = {};
  logs.forEach(l => {
    if (l.thread_id && l.customer_id && typeof TH_CUST !== "undefined") TH_CUST[l.thread_id] = l.customer_id;
    const k = l.thread_id || l.inquiry_id || (l.booking_id ? "b:" + l.booking_id : "c:" + l.customer_id);
    if (l.booking_id && !noOf[l.booking_id] && (l.thread_id || l.inquiry_id)) noOf[l.booking_id] = inqNo(l.thread_id || l.inquiry_id);
    if (l.booking_id && !(l.booking_id in saidBook)) saidBook[l.booking_id] = l.status === "booked";
    if (seen.has(k)) return; seen.add(k);
    if (l.booking_id || hidden.has(l.customer_id)) return;
    if (refTest(l.thread_id, l.inquiry_id, l.customer_id)) {   // 🧪 테스트 손님 줄은 '🧪 테스트'에서만
      if (!whoT.has(l.customer_id) && !TEST_BK.some(b => b.customer_id === l.customer_id)) { whoT.add(l.customer_id); tested.push(l); }
      return;
    }
    if (who.has(l.customer_id) || TEST_BK.some(b => b.customer_id === l.customer_id && b.created_at >= l.at)) return;
    // 같은 손님의 확정 전 예약이 이미 있으면 한 줄만 · 반영한 뒤에 잡힌 예약이 있어도 마찬가지
    if (BOOKINGS.some(b => b.customer_id === l.customer_id && (PRE_ST.includes(b.status) || b.created_at >= l.at))) return;
    who.add(l.customer_id); pending.push(l);
  });
  const ids = a => [...new Set(a.filter(Boolean))];
  const both = [...pending, ...tested], tids = ids(both.map(l => l.thread_id)), qids = ids(both.map(l => l.inquiry_id));
  const [th, qs, gl] = await Promise.all([
    tids.length ? sb.from("chat_threads").select("id,name,contact,lang,page,shop_id").in("id", tids) : { data: [] },
    qids.length ? sb.from("inquiries").select("*").in("id", qids) : { data: [] },
    tids.length ? sb.rpc("chat_guest_langs", { p_threads: tids }) : { data: {} }]);   // 손님이 실제로 쓴 말 (universe184 전에는 비어요)
  if (stale()) return;
  const TH = {}, Q = {}; (th.data || []).forEach(x => TH[x.id] = x); (qs.data || []).forEach(x => Q[x.id] = x); const GL = (gl && gl.data && typeof gl.data === "object") ? gl.data : {};   // 예약 언어 = 손님이 채팅에서 쓰는 말 → 손님이 연 사이트 언어 → 고객 기록 → 한국어
  const when = b => (b.visit_date || "9999") + (b.visit_time || "");
  const live = BOOKINGS.filter(b => !hidden.has(b.customer_id));
  const pre = live.filter(b => PRE_ST.includes(b.status)).sort((a, b) => when(a).localeCompare(when(b)));
  const up = b => b.status === "confirmed" && (b.visit_date || "9999") >= vnToday();
  const rest = live.filter(b => !PRE_ST.includes(b.status)).sort((a, b) => up(a) !== up(b) ? (up(a) ? -1 : 1) : up(a) ? when(a).localeCompare(when(b)) : when(b).localeCompare(when(a)));
  const td0 = bkF.todo ? TODO.find(t => t[0] === bkF.todo) : null;
  // 확정 전 할 일은 숨긴 손님을 빼고, 나머지 할 일은 예전처럼 숫자와 같은 예약 전부
  const todoRows = () => (PRE_TODO.includes(td0[0]) ? live : BOOKINGS).filter(td0[3]);
  const cust = id => CUSTOMERS.find(c => c.id === id) || {};
  const pend = l => {
    const c = cust(l.customer_id), t = TH[l.thread_id] || {}, q = Q[l.inquiry_id] || {};
    const shop = q.shop_id || (shops.find(s => String(t.page || "").includes(s.id)) || {}).id || "";
    return { l, c, s: logState(l), winShop: t.shop_id || shop, name: c.name || q.name || t.name || "", contact: c.contact || q.contact || t.contact || "", lang: (GL[l.thread_id] || t.lang || c.lang || "ko"), shop,
      src: q.channel === "phone" ? "phone" : q.channel === "kakao" ? "kakao" : l.thread_id ? "web" : "etc", rk: pendRoute(l, q) };
  };
  const allP = td0 ? [] : pending.map(pend);
  const allB = (td0 ? todoRows() : [...pre, ...rest]).map(b => ({ b, s: bkState(b) }));
  const testP = td0 ? [] : tested.map(pend), testB = td0 ? [] : TEST_BK.filter(b => !hidden.has(b.customer_id)).map(b => ({ b, s: bkState(b) }));
  const inTest = !td0 && bkF.chip === "test";
  // 숫자 요약 카드를 눌러 둔 상태 (월별 보기 · 테스트 보관함 · 할 일 보기에서는 적용 안 함)
  const kpiOn = !!bkF.kpi && !td0 && !inTest && bkView === "list";
  const kBk = kpiOn ? kpiSet(bkF.kpi, bkF.kpiShop).map(b => ({ b, s: bkState(b), visit: b.visit_date || "", rec: ymdLocal(b.created_at), shopKey: b.shop_id || b.shop_name || "none", route: routeKey(b) })) : null;
  // 줄마다 필터에 쓸 값 (방문 날짜 · 기록 날짜 · 업체)
  [...allP, ...testP].forEach(x => { x.visit = x.l.wish_date || ""; x.rec = ymdLocal(x.l.at); x.shopKey = x.shop || "none"; x.route = x.rk; x.rcI = rcOf(x.s.k, x.l.thread_id || x.l.inquiry_id, x.l.thread_id); x.hint24 = endHint(x.s.k, x.l.thread_id, x.rcI); });
  [...allB, ...testB].forEach(x => { x.visit = x.b.visit_date || ""; x.rec = ymdLocal(x.b.created_at); x.shopKey = x.b.shop_id || x.b.shop_name || "none"; x.route = routeKey(x.b); x.rcI = rcOf(x.s.k, "b:" + x.b.id, null); });
  const viewP = inTest ? testP : kpiOn ? [] : allP, viewB = inTest ? testB : kpiOn ? kBk : allB, every = [...viewP, ...viewB];
  const custName = x => x.b ? (x.b.customer_name || "") : (x.name || "");
  const shopNames = {}; every.forEach(x => shopNames[x.shopKey] = x.shopKey === "none" ? "아직 안 정함" : x.b ? shopName(x.b) : (shopById(x.shop) ? shopById(x.shop).name.ko : x.shop));
  const defs = {
    visit: fnDateDef("희망 날짜", every, x => x.visit, ["today", "tmr", "next", "past", "none"]),
    rec: fnDateDef("기록일", every, x => x.rec, ["today", "d7", "d30"]),
    cust: fnValueDef("손님", every, custName, x => custName(x) || "(이름 없음)"),
    shop: fnValueDef("업체", every, x => x.shopKey, x => shopNames[x.shopKey]),
    route: { label: "경로", opts: [...new Set([...Object.keys(RT_NAME).filter(k => every.some(x => x.route === k)), ...every.map(x => x.route).filter(Boolean)])].map(v => ({ v, label: routeName(v), match: x => x.route === v })) },   // 실제로 있는 경로만 · 배지와 같은 이름
    status: { label: "상태", opts: Object.entries(RS).map(([v, label]) => ({ v, label, match: x => x.s.k === v })) },
  };
  // 검색 · 방문일 · 정산에서 넘어온 조건 (테스트 보관함에는 걸지 않아요)
  const qq = bkF.q.trim().toLowerCase().replace(/\s/g, "");
  const stG = bkF.st !== "all" ? ST_GROUPS.find(g => g[0] === bkF.st) : null;
  const text = x => x.b ? [x.b.code, x.b.customer_name, x.b.contact, shopName(x.b), x.b.menu_name] : [x.name, x.contact, shopNames[x.shopKey], x.l.wish_menu];
  // 📆 기본은 최근 30일 기록 + 아직 진행 중인 줄(문의중 · 대기 · 보류 · 확정) · 검색 · 방문일 · 기록일 고르기 · 숫자 카드 · 테스트 · 할 일 보기에서는 기간을 안 걸어요 · '전체 기간 보기'로 풀어요
  const recOn = !bkF.all && !inTest && !kpiOn && !td0 && !qq && !bkF.from && !bkF.to && !fnOn(bkF.col, "rec"), recCut = ymdLocal(new Date(Date.now() - 30 * 864e5));
  const rcOk = x => !recOn || [...PRE_K, "ok"].includes(x.s.k) || (x.rec || "") >= recCut;
  const extra = x => inTest || (rcOk(x) && (!qq || text(x).join(" ").toLowerCase().replace(/\s/g, "").includes(qq))
    && (!bkF.from || (!!x.b && x.visit >= bkF.from)) && (!bkF.to || (!!x.b && !!x.visit && x.visit <= bkF.to)) && (!stG || (!!x.b && stG[2](x.b))));
  const colOk = x => fnPass(defs, { ...bkF.col, status: [] }, x) && extra(x);
  const count = {}; every.filter(colOk).forEach(x => count[x.s.k] = (count[x.s.k] || 0) + 1);
  const nRc = [...allP, ...allB].filter(x => colOk(x) && x.rcI && x.rcI.due).length;   // ⏰ 오늘 다시 확인
  const f = td0 ? "" : bkF.chip;
  const statusSel = td0 ? [] : fnOn(bkF.col, "status") ? bkF.col.status : OK_SUB.includes(f) ? ["ok"] : f === "cancel" ? ["cxb", "cx", "end"] : f && f !== "test" && f !== "rc" ? [f] : [];
  const changed = x => !!x.b && wasChanged(x.b);
  const ok = x => colOk(x) && (!statusSel.length || statusSel.includes(x.s.k)) && (f !== "rc" || (x.rcI && x.rcI.due)) && (f !== "okY" || changed(x)) && (f !== "okN" || !changed(x));
  let P = viewP.filter(ok), B = viewB.filter(ok);
  // 🧹 '취소 · 종료 포함'이 꺼져 있으면 취소(확정 전 · 후) · 직접 예약으로 종료 줄은 숨겨요 — 위 상태 칩 · 상태 깔때기 · 숫자 카드로 고른 때는 그 줄이 보여요(칩이 우선) · 테스트 보관함 · 할 일 보기는 그대로
  const X_ST = ["cxb", "cx", "end", "direct"], hideX = !bkF.inclX && !inTest && !kpiOn && !td0 && !statusSel.length;
  const nHidX = hideX ? P.filter(x => X_ST.includes(x.s.k)).length + B.filter(x => X_ST.includes(x.s.k)).length : 0;
  if (hideX) { P = P.filter(x => !X_ST.includes(x.s.k)); B = B.filter(x => !X_ST.includes(x.s.k)); }
  // 상태 칩 · 상태 깔때기를 바꿨는데 고른 카드와 겹치는 예약이 하나도 없으면 카드 선택을 풀어요
  if (kpiOn && bkF.kpiChk) {
    bkF.kpiChk = false;
    if (statusSel.length && !kBk.some(x => statusSel.includes(x.s.k))) { bkF.kpiMsg = `‘${kpiName(bkF.kpi, bkF.kpiShop)}’ 카드 선택을 풀었어요 · 고른 상태와 겹치는 예약이 없어요`; bkF.kpi = ""; bkF.kpiShop = ""; return drawBookings(); }
  }
  if (kpiOn && bkF.kpi === "ppl") B.sort((a, b) => (+b.b.people || 0) - (+a.b.people || 0));
  // 카드 숫자와 목록 건수 확인 (다른 조건이 없을 때)
  const kpiBad = kpiOn && !fnAny(bkF.col) && !qq && !bkF.from && !bkF.to && !stG && !statusSel.length && f !== "okY" && f !== "okN" && B.length !== kpiCardN(bkF.kpi, bkF.kpiShop);
  if (kpiBad) console.error("숫자 요약 카드와 목록 건수가 달라요", bkF.kpi, B.length, kpiCardN(bkF.kpi, bkF.kpiShop));
  const kmsg = bkF.kpiMsg || ""; bkF.kpiMsg = "";
  const filtered = !!(fnAny(bkF.col) || (!inTest && (qq || bkF.from || bkF.to || stG)));
  const sel = { ...bkF.col, status: statusSel };
  // ↕ 기록일 · 방문 정렬 (직접 고르면 묶음 순서 대신 그 값으로 전체를 정렬 · '기본 정렬로'로 되돌려요)
  const sortBtn = k => { const on = bkF.sort && bkF.sort.k === k; return `<button type="button" class="rv-sortb${on ? " on" : ""}" data-rvsort="${k}" title="${k === "rec" ? "기록일" : "방문일"} 정렬 (누를 때마다 방향이 바뀌어요)" aria-label="${k === "rec" ? "기록일" : "방문일"} 정렬${on ? (bkF.sort.dir === "asc" ? " · 오래된순" : " · 최신순") : ""}">${on ? (bkF.sort.dir === "asc" ? "▲" : "▼") : "↕"}</button>`; };
  const heads = ["", fnHead("rec", "기록일", sel) + sortBtn("rec"), fnHead("route", "경로", sel), fnHead("cust", "손님", sel), fnHead("shop", "업체", sel), "메뉴", fnHead("visit", "희망 날짜", sel) + sortBtn("visit"), td0 ? "상태" : fnHead("status", "상태", sel), ""];
  const td = (label, html) => `<td data-l="${label}"><div>${html}</div></td>`;
  const WD_PEN = `<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.376 3.622a1 1 0 0 1 3.002 3.002L7.368 18.635a2 2 0 0 1-.855.506l-2.872.838a.5.5 0 0 1-.62-.62l.838-2.872a2 2 0 0 1 .506-.854z"/><path d="m15 5 3 3"/></svg>`;
  const wdTag = h => h ? `<div class="wd-tag">${h}</div>` : "";   // 희망 날짜 글 아래 줄 · 같은 시작선
  const cardBtn = attr => `<button class="btn sm" ${attr}>👤 고객 기록 열기</button>`;
  // 상태별 버튼 · cust/book 은 누가 어떤 줄인지 (book 이 비면 예약이 아직 없는 손님 · ok 는 그 줄의 확정 버튼)
  const btns = (s, ok, card, cx = "", cust = "", book = "") => {
    if (s.k === "ok") return cx ? `<div class="btn-row">${cx}</div>` : "";
    const who = `data-cust="${esc(cust)}" data-bk="${book}"`;
    const mark = (m, label) => cust || book ? `<button class="btn sm" data-mark="${m}" ${who}>${label}</button>` : "";
    const adj = mark("wait", "🔁 조율 중으로");
    const no = cust || book ? `<button class="btn sm danger" data-no="" ${who}>취소</button>` : "";
    const back = cust || book ? `<button class="btn sm" data-back="" ${who}>↩ 되돌리기</button>` : "";
    const dbtn = on => cust ? `<button class="btn sm" data-direct="${on ? 1 : 0}" ${who}>${on ? "직접 예약으로 종료" : "↩ 되돌리기"}</button>` : "";
    const h = s.k === "adj" ? ok + mark("ask", "↩ 조율 풀기") + no + dbtn(true)
      : PRE_K.includes(s.k) ? ok + adj + no + dbtn(true)
      : s.k === "cxb" || (s.k === "cx" && !s.note) ? back
      : s.k === "direct" ? dbtn(false) : card;
    return h ? `<div class="btn-row">${h}</div>` : "";
  };
  // 화면에 안 보이는 줄은 고른 것에서 빼요 (필터를 바꾼 뒤 몰래 같이 옮겨지지 않게)
  const rowKey = x => x.b ? "b:" + x.b.id : "p:" + x.l.customer_id, shown = new Set([...P, ...B].map(rowKey));
  RESV_SEL.forEach(k => { if (!shown.has(k)) RESV_SEL.delete(k); });
  const pick = (k, name) => `<label class="bk-pick"><input type="checkbox" data-rsel="${esc(k)}" aria-label="${esc(name || "손님")} 고르기" ${RESV_SEL.has(k) ? "checked" : ""}></label>`;
  const goText = () => inTest ? `↩ 고른 <b>${RESV_SEL.size}</b>건 테스트 해제` : `🧪 고른 <b>${RESV_SEL.size}</b>건 테스트로 옮기기`;
  const small = (...a) => `<br><small class="hint">${a.filter(Boolean).join(" · ")}</small>`;
  // 가상(미입점 시기) / 실제(입점 시기) 작은 표시 — 방문 완료 · 정산 완료 예약만 (같은 분류를 정산 요약 · 대시보드가 써요)
  const vrTag = b => {
    if (!(b.status === "visited" || b.status === "settled") || !b.shop_id || typeof window.lightOf !== "function") return "";
    const v = window.lightOf(b.shop_id, b.visit_date, b.visit_time || ""); if (v === null) return "";
    const fi = typeof window.feeStartInfo === "function" ? window.feeStartInfo(b.shop_id) : null;
    const tip = fi ? `수수료 적용 시작 ${window.vnStampOf(fi.ms)} (${fi.src}) ${v ? "전" : "뒤"} 방문 · 서명한 당일이면 서명 시각 기준이에요` : "수수료 적용 시작 일시가 없어요 · 가상 수수료로만 잡혀요";
    return v ? ` <span class="est-tag vtag" title="${tip} · 가상 수수료로만 잡혀요">가상</span>` : ` <span class="est-tag rtag" title="${tip} · 실제 정산 흐름이에요">실제</span>`;
  };
  const money = b => b.paid_amount != null ? `<br><small>결제 ${vnd(b.paid_amount)} · <b style="color:var(--main)">수수료 ${vnd(b.commission)}</b></small>${b.amount_basis === "est" ? ' <span class="est-tag" title="업체 확인 전 추정 금액">추정</span>' : ""}${vrTag(b)}` : b.list_price ? `<br><small class="hint">예상 ${vnd(b.list_price)}</small>` : "";
  // 연락처 칸이 길어 표 밖으로 밀리지 않게: 비어 있는 조각(None · null)은 빼고 / 뒤에서 줄바꿈
  const ctShow = t => String(t || "").split("/").map(x => x.trim()).filter(x => x && !/^(none|null|undefined)$/i.test(x)).join(" / ");
  const mdd = d => `${+d.slice(5, 7)}/${+d.slice(8)}`;
  const rcTxt = r => r ? (r.due ? `<b class="rc-due">⏰ 오늘 다시 확인</b>` : `⏰ 다시 확인 ${mdd(r.d)}`) + (r.dflt ? " (기본)" : "") : "";
  // 표시 버튼: 업체에 확인 중 · 확인됨 · 다시 확인일 · 문의 종료 (universe175) — 직원이 누를 때만 · 손님에게는 아무것도 안 가요
  const flBtns = x => {
    if (inTest) return "";
    const p = !x.b, k = x.s.k, thr = p ? x.l.thread_id || "" : "", iq = p ? x.l.inquiry_id || "" : "", bk = p ? "" : x.b.id, cu = p ? x.l.customer_id || "" : x.b.customer_id || "";
    const at = `data-th="${esc(thr)}" data-iq="${esc(iq)}" data-bk="${esc(bk)}" data-cu="${esc(cu)}"`, B = (kind, label, extra = "") => `<button type="button" class="btn sm" data-fl="${kind}" ${at} ${extra}>${label}</button>`;
    const rc = B("rc", "⏰ 다시 확인일", `data-rc="${esc(x.rcI ? x.rcI.d : dayShift(vnToday(), 1))}"`);
    let h = "";
    if (p && ["reply", "await", "ask"].includes(k)) h += B("shop_on", "🏪 업체에 확인 중");
    if (p && k === "shop") h += B("shop_off", "✓ 업체 확인됨");
    if (["await", "adj", "shop"].includes(k) && (p || k === "adj")) h += rc;
    if (p && (thr || iq) && PRE_K.includes(k)) h += B("end", "문의 종료");
    if (p && !thr && iq && k === "end") h += B("reopen", "↩ 다시 열기");
    return h;
  };
  const injectBtns = (h, extra) => !extra ? h : h ? h.replace(/<\/div>$/, extra + "</div>") : `<div class="btn-row">${extra}</div>`;
  const rowP = (p, i) => `<tr class="click rv-pend" data-pi="${i}" data-pcard="${esc(p.l.customer_id)}" title="누르면 문의 정리 · 손님 이름을 누르면 고객 기록">${td("", pick("p:" + p.l.customer_id, p.name))}${td("기록일", `${esc(dt(p.l.at))}<br><small class="hint bk-none">예약번호 없음</small>`)}${td("경로", ROUTE_OK ? routeBadge(p.rk) : `<span class="hint">-</span>`)}${td("손님", `<b class="pn-link" role="link" tabindex="0" data-pname="${esc(p.l.customer_id)}" title="고객 기록 열기">${esc(p.name || "(이름 없음)")}</b>${custTagSafe(p.l.customer_id)}${small(esc(maskContact(p.contact) || "연락처 없음"))}`)}
    ${td("업체", p.shop ? esc(shopById(p.shop) ? shopById(p.shop).name.ko : p.shop) : `<span class="hint">아직 안 정함</span>`)}
    ${td("메뉴", p.l.wish_menu ? `<span${wishItems(p.l).length ? ` title="${esc("👥 " + wishItemsTxt(p.l))}"` : ""}>${esc(p.l.wish_menu)}${wishItems(p.l).length > 1 ? " 👥" : ""}</span>` : `<span class="hint">-</span>`)}
    ${td("희망 날짜", `<div class="wd-c">${p.l.wish_date ? `<div class="wd-t">${wishLine(p.l)}<button type="button" class="wd-pen" data-wishin="${i}" aria-label="희망 날짜 수정" title="희망 날짜 수정">${WD_PEN}</button></div>` : `${wishLine(p.l) ? `<div class="wd-t">${wishLine(p.l)}</div>` : ""}<div class="wd-t"><button type="button" class="chip today wish-in" data-wishin="${i}">날짜 입력 전 · 입력</button></div>${wishLine(p.l) ? "" : `<div class="wd-tag"><small class="hint">눌러서 날짜 · 시간 · 인원</small></div>`}`}${wdTag(PRE_K.includes(p.s.k) && !wishBooked(p.l.customer_id, p.l.wish_date) ? wishOpenChip(p.l, p.winShop) : "")}</div>`)}
    ${td("상태", `${rsBadge(p.s.k)}${small(p.l.status === "booked" && ["ask", "reply", "await", "adj"].includes(p.s.k) ? "<b>예약함</b>" : "", p.s.note, rcTxt(p.rcI), p.l.thread_id || p.l.inquiry_id ? "문의 #" + inqNo(p.l.thread_id || p.l.inquiry_id) : "")}${p.hint24 ? `<br><small class="rc-end">⌛ 24시간 넘게 답이 없어요 · 문의 종료할까요?</small>` : ""}`)}
    ${td("", inTest ? "" : injectBtns(btns(p.s, `<button class="btn sm main" data-pok="${i}">✅ 예약 확정</button>`, cardBtn(`data-card="${esc(p.l.customer_id)}"`), "", p.l.customer_id), flBtns(p)))}</tr>`;
  const rowB = ({ b, s, rcI }) => {
    const wl = wishForBooking(logs, b), m = managed(b);
    const own = s.k === "ok" ? `<button type="button" class="btn sm" data-chg="${b.id}">변경</button><button type="button" class="btn sm danger" data-cxbk="${b.id}">확정 후 취소</button>` : "";
    const tell = needTell(b) ? `<button type="button" class="btn sm" data-tell="${b.id}">업체에 알리기</button>` : "";
    let h = inTest ? `<div class="btn-row"><button type="button" class="btn sm" data-unt="${b.id}">↩ 되돌리기</button></div>`
      : btns(s, `<button class="btn sm main" data-ok="${b.id}">✅ 예약 확정</button>`, b.customer_id ? cardBtn(`data-card="${esc(b.customer_id)}"`) : "", own, b.customer_id || "", b.id);
    if (!inTest && tell) h = h ? h.replace(/<\/div>$/, tell + "</div>") : `<div class="btn-row">${tell}</div>`;
    h = injectBtns(h, flBtns({ b, s, rcI }));
    if (!inTest && ["done", "cx", "cxb"].includes(s.k) && againOk(b)) { const ag = `<button type="button" class="btn sm" data-again="${b.id}">↻ 새 예약</button>`; h = h ? h.replace(/<\/div>$/, ag + "</div>") : `<div class="btn-row">${ag}</div>`; }
    return `<tr class="click" data-open="${b.id}">${td("", pick("b:" + b.id, b.customer_name))}${td("기록일", `${esc(dt(b.created_at))}<br><span class="bk-code">${esc(b.code)}</span>${b.handler && typeof who === "function" ? `<br><small class="hint" title="예약을 처리한 직원 (예약 상세에서 바꿀 수 있어요)">담당 ${esc(who(b.handler))}</small>` : ""} `)}${td("경로", routeTag(b) || `<small class="src">${esc(SRC[b.source] || b.source || "")}</small>`)}${td("손님", `<b>${esc(b.customer_name || "")}</b>${custTagSafe(b.customer_id)}${small(`<span class="bk-ct">${ctHtml(b.contact) || "연락처 없음"}</span>`, b.people + "명")}`)}
    ${td("업체", esc(shopName(b)))}
    ${td("메뉴", `${esc(b.menu_name || "-")} × ${b.people}${m ? money(b) : ""}${BKI.multi(b) ? `<br><small class="hint">${BKI.rows(b).map(x => esc(x.name) + " ×" + x.qty).join(" · ")}</small>` : ""}`)}
    ${td("희망 날짜", `<b>${dayKo(b.visit_date)}</b> ${esc(b.visit_time || "")}${wl ? `<div class="wd-t">${wishLine(wl)}</div>${wdTag([...PRE_K, "ok"].includes(s.k) ? wishOpenChip(wl, b.shop_id) : "")}` : ""}`)}
    ${td("상태", `${rsBadge(s.k)}${s.k === "ok" ? chgBadge(b) : ""}${shfBadge(b)}${twBadge(b)}${b.cancel_req_at && b.status !== "cancelled" ? ` <span class="chip late">취소 요청 중</span>` : ""}${small(saidBook[b.id] && s.k === "ask" ? "<b>예약함</b>" : "", s.note, rcTxt(rcI), noOf[b.id] ? "문의 #" + noOf[b.id] : "")}${m && toldTxt(b.id) ? `<br><small class="${toldStale(b) ? "stale-t" : "ok-t"}">${toldTxt(b.id)}</small>` : ""}${typeof vcLine === "function" ? vcLine(b) : ""}${typeof remLine === "function" ? remLine(b) : ""}${m ? `<br>${marks(b)}` : ""}`)}
    ${td("", h)}</tr>`;
  };
  // 📄 쪽 나누기 (20 · 50 · 100개 · 이 브라우저에 기억) · 조건이 바뀌면 1쪽으로
  const per = RV_PER(), sigP = JSON.stringify([bkF.chip, bkF.col, bkF.q, bkF.from, bkF.to, bkF.st, bkF.kpi, bkF.kpiShop, bkF.inclX, bkF.sort, bkF.all, bkF.todo, per]);
  if (bkF.sigP !== sigP) { bkF.sigP = sigP; bkF.page = 1; }
  const ordered = resvOrder(P, B, bkF.sort), pages = Math.max(1, Math.ceil(ordered.length / per));
  bkF.page = Math.min(Math.max(1, bkF.page || 1), pages);
  const PG = { rows: ordered.slice((bkF.page - 1) * per, bkF.page * per), pages, total: ordered.length, per, on: !!(filtered || kpiOn || statusSel.length || stG) };
  const pageKeys = PG.rows.map(it => it.p ? "p:" + it.p.l.customer_id : "b:" + it.b.b.id);
  const oldN = recOn ? every.filter(x => !rcOk(x) && fnPass(defs, { ...bkF.col, status: [] }, x)).length : 0;
  if (stale()) return;
  const CX = ["cancel", "cxb", "cx", "end"];
  const chip = (k, text, n, on = bkF.chip === k) => `<button class="chip ${on ? "on" : ""}" data-rvf="${k}">${text} <small>${n}</small></button>`;
  // 상태 칩 숫자는 '🧪 테스트'를 보는 중에도 실제 손님 기준
  if (inTest) { Object.keys(count).forEach(k => delete count[k]); [...allP, ...allB].forEach(x => count[x.s.k] = (count[x.s.k] || 0) + 1); }
  const nChg = (inTest ? allB : viewB).filter(x => x.s.k === "ok" && changed(x) && (inTest || colOk(x))).length;
  const nTest = testP.length + testB.length, nCx = (count.cxb || 0) + (count.cx || 0) + (count.end || 0), label = { ...RS, cancel: "취소", okY: "변경 있는 확정", okN: "변경 없는 확정", rc: "오늘 다시 확인할", test: "🧪 테스트 보관함" };
  const act = document.activeElement, keep = act && act.id === "bkQ" ? [act.selectionStart, act.selectionEnd] : null;
  const oldBar = el.querySelector(".rv-filter"), barX = oldBar ? oldBar.scrollLeft : 0;
  const chips = td0 ? `<div class="notice warn" style="margin:12px 0 8px"><span class="grow">${td0[1]} <b>${td0[2]}</b> 만 보는 중</span><button class="btn sm" id="rvTodoOff">전체 보기</button></div>`
    : `<div class="crm-segs rv-filter">${chip("", "전체", allP.length + allB.length)}${Object.entries(RS).map(([k, v]) => k === "cx" || k === "end" ? "" : k === "cxb" ? chip("cancel", "취소", nCx, CX.includes(bkF.chip)) : k === "ok" ? chip("ok", v, count.ok || 0, OK_SUB.includes(bkF.chip)) : chip(k, v, count[k] || 0)).join("")}${chip("rc", "⏰ 오늘 다시 확인", nRc)}${chip("test", "🧪 테스트 보관함", nTest)}${ROUTE_OK ? (() => { const on = fnOn(bkF.col, "route") && bkF.col.route.length === 1 && bkF.col.route[0] === "site" && bkF.kpi === "cnt" && !bkF.kpiShop, per = (KPI_PER.find(p => p[0] === KPI_P) || [, ""])[1], n = kpiData(KPI_P).A.filter(b => routeOf(b) === "site").length; return `<button class="chip ${on ? "on" : ""}" data-rvroute="site" title="숫자 요약의 '예약 건수'와 같은 기준이에요 (${per} · 방문일 기준 · 테스트 · 취소 · 노쇼 · 업체 불가 제외)">🌐 사이트 예약 · ${per} <small>${n}</small></button>`; })() : ""}</div>${CX.includes(bkF.chip) ? `<div class="crm-segs rv-filter rv-sub">${chip("cancel", "전체 취소", nCx)}${chip("cxb", RS.cxb, count.cxb || 0)}${chip("cx", RS.cx, count.cx || 0)}${chip("end", RS.end + " (문의 종료)", count.end || 0)}</div>` : ""}${OK_SUB.includes(bkF.chip) ? `<div class="crm-segs rv-filter rv-sub">${chip("ok", "전체", count.ok || 0)}${chip("okY", "변경 있음", nChg)}${chip("okN", "변경 없음", (count.ok || 0) - nChg)}</div>` : ""}`;
  RV_CNT = {}; [...allP, ...allB].forEach(x => RV_CNT[x.s.k] = (RV_CNT[x.s.k] || 0) + 1);
  el.innerHTML = chips + resvBkHead() + `
    ${stG ? `<div class="notice warn" style="margin:0 0 8px"><span class="grow"><b>${stG[1]}</b> 만 보는 중</span><button class="btn sm" id="stOff">전체 보기</button></div>` : ""}
    ${inTest ? `<p class="hint" style="margin:12px 0">테스트로 옮긴 손님 · 예약이에요. 대시보드 · 정산 · 목록 · 할 일에 들어가지 않아요. 지운 게 아니라서 언제든 되돌릴 수 있어요.</p>${testB.length ? `<div class="btn-row" style="margin:0 0 8px"><button type="button" class="btn sm" id="testBackAll">예약 ${testB.length}건 전부 되돌리기</button></div>` : ""}`
    : `<div class="toolbar rv-tools" style="margin-top:6px">
      <input type="search" id="bkQ" placeholder="예약번호, 손님 이름, 연락처, 업체" value="${esc(bkF.q)}">
      <div class="rv-dates"><span class="rv-dl">방문일</span><div class="rv-d2"><input type="date" id="bkFrom" value="${bkF.from}" aria-label="방문일 시작"><i>~</i><input type="date" id="bkTo" value="${bkF.to}" aria-label="방문일 끝"></div></div>
      <div class="rv-r3"><label class="rv-inclx"><input type="checkbox" id="bkInclX" ${bkF.inclX ? "checked" : ""}><span>취소 · 종료 포함${!bkF.inclX && nHidX ? ` <small>(${nHidX}건 숨김)</small>` : ""}</span></label>
      <button class="btn sm" id="bkSortDef" ${bkF.sort ? "" : "disabled"} title="묶음 순서(처리할 일이 위로)로 되돌려요">↺ 기본 정렬로</button></div>
      <div class="rv-r4"><button class="btn main" id="bkNew">＋ 예약 직접 등록</button>
      <button class="btn" id="bkExp">⬇ 엑셀(CSV)</button></div>
    </div>`}
    ${recOn && oldN ? `<p class="hint" style="margin:0 0 8px">📆 최근 30일 기록과 진행 중인 건만 보는 중 · 오래된 기록 <b>${oldN}건</b> 숨김 <button type="button" class="btn sm" id="rvAllOn">전체 기간 보기</button></p>` : bkF.all && !inTest && !kpiOn && !td0 ? `<p class="hint" style="margin:0 0 8px">📆 전체 기간을 보는 중 <button type="button" class="btn sm" id="rvAllOff">최근 30일로</button></p>` : ""}
    ${V97 ? "" : `<p class="notice warn">예약 확정을 쓰려면 <code>${RESV_NEED}</code></p>`}
    ${TURN_OK === false ? `<p class="notice warn">'답변 필요 · 손님 답 대기'를 자동으로 나누려면 <code>supabase/universe174.sql</code> 을 한 번 실행해 주세요 · 그 전에는 채팅 문의가 '문의중'으로 보여요</p>` : ""}
    ${kmsg ? `<p class="hint" style="margin:8px 0">ℹ️ ${esc(kmsg)}</p>` : ""}
    ${kpiOn ? `<p class="hint kpi-note" id="kpiInfo" style="margin:8px 0">📊 <b>${esc(kpiName(bkF.kpi, bkF.kpiShop))}</b> ${P.length + B.length}건만 보는 중 <button type="button" class="btn sm" id="kpiOff">필터 지우기</button>${kpiBad ? ` <b style="color:var(--danger)">⚠ 카드 숫자와 달라요 (${kpiCardN(bkF.kpi, bkF.kpiShop)}건)</b>` : ""}</p>` : ""}
    ${filtered ? `<p class="hint" style="margin:0 0 8px">조건에 맞는 <b>${P.length + B.length}건</b>만 보는 중 <button type="button" class="btn sm" id="rvColOff">필터 지우기</button></p>` : ""}
    <div class="bk-selbar ${RV_SELOPEN || RESV_SEL.size ? "open" : ""}"><button type="button" class="btn rv-seltg" id="rvSelTg" aria-expanded="${RV_SELOPEN || RESV_SEL.size ? "true" : "false"}">선택 · 테스트 도구 <i>▾</i></button><div class="rv-selbody"><span class="hint">${inTest ? "테스트를 풀 줄은 왼쪽 네모를 골라요" : "테스트한 손님 · 예약은 왼쪽 네모를 골라 옮겨요"}</span><button type="button" class="btn sm" id="rvSelAll">이 쪽 전부 고르기</button><button type="button" class="btn sm main" id="rvToTest" ${RESV_SEL.size ? "" : "disabled"}><span>${goText()}</span></button></div></div>
    ${rvPager(PG)}
    <div class="tscroll"><table class="t rv-tbl fn-tbl rv-flt bk-tbl"><thead><tr>${heads.map(h => `<th>${h}</th>`).join("")}</tr></thead>
    <tbody>${PG.rows.map(it => it.p ? rowP(it.p, it.i) : rowB(it.b)).join("") || `<tr><td colspan="9" data-l="" class="hint" style="padding:24px;text-align:center">${filtered || kpiOn ? "조건에 맞는 손님이 없어요" : bkF.chip ? label[bkF.chip] + " 손님이 없어요" : "예약이 없어요"}</td></tr>`}</tbody></table></div>
    ${rvPager(PG)}
    <p class="hint" style="margin:12px 0 40px">상담에서 반영한 손님과 모든 예약이에요. <b>✅ 예약 확정</b>을 누르면 손님 사이트 채팅에 확정 안내가 가요. 업체에 직접 예약한 손님은 <b>직접 예약으로 종료</b>를 눌러 주세요. 흔적: 📨 업체에 알림 · 🏪 업체가 링크로 답함 · 📣 손님에게 안내 · 🙋 손님이 방문 확인 · ⭐ 후기.</p>`;
  resvBkBind(el);
  el.querySelectorAll("[data-rvpg]").forEach(x => x.onclick = () => { bkF.page = +x.dataset.rvpg; drawBookings(); scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 120), behavior: "smooth" }); });
  el.querySelectorAll(".rv-per").forEach(x => x.onchange = () => { try { localStorage.setItem("ud_resv_per", x.value); } catch (e) {} drawBookings(); });
  if ($("rvAllOn")) $("rvAllOn").onclick = () => { bkF.all = true; drawBookings(); };
  if ($("rvAllOff")) $("rvAllOff").onclick = () => { bkF.all = false; drawBookings(); };
  const cx = $("bkInclX"); if (cx) cx.onchange = () => { bkF.inclX = cx.checked; drawBookings(); };
  const sd = $("bkSortDef"); if (sd) sd.onclick = () => { bkF.sort = ""; drawBookings(); };
  el.querySelectorAll("[data-rvsort]").forEach(x => x.onclick = e => { e.stopPropagation(); const k = x.dataset.rvsort, cur = bkF.sort; bkF.sort = cur && cur.k === k ? { k, dir: cur.dir === "desc" ? "asc" : "desc" } : { k, dir: k === "visit" ? "asc" : "desc" }; drawBookings(); });
  const bar = el.querySelector(".rv-filter");
  if (bar) { bar.scrollLeft = barX; const on = bar.querySelector(".on"); if (on) { const a = on.getBoundingClientRect(), c = bar.getBoundingClientRect(); if (a.left < c.left || a.right > c.right) bar.scrollLeft += a.left - c.left - 8; } }
  const by = id => BOOKINGS.find(b => b.id === id) || (typeof TEST_BK !== "undefined" ? TEST_BK : []).find(b => b.id === id), again = () => drawBookings();   // 🧪 테스트 보관함의 예약도 같은 버튼이 눌려요
  const off = $("rvTodoOff"); if (off) off.onclick = () => { bkF.todo = ""; drawBookings(); };
  if ($("stOff")) $("stOff").onclick = () => { bkF.st = "all"; drawBookings(); };
  el.querySelectorAll("[data-rvroute]").forEach(x => x.onclick = () => {   // 숫자 요약 '예약 건수' 카드 + 경로 필터를 함께 걸어서, 칩 숫자 = 목록 건수
    const on = fnOn(bkF.col, "route") && bkF.col.route.length === 1 && bkF.col.route[0] === x.dataset.rvroute && bkF.kpi === "cnt";
    if (on) { bkF.col = { ...bkF.col, route: [] }; bkF.kpi = ""; bkF.kpiShop = ""; }
    else { bkF.col = { ...bkF.col, route: [x.dataset.rvroute] }; bkF.kpi = "cnt"; bkF.kpiShop = ""; if (bkF.chip === "test") bkF.chip = ""; }
    drawBookings();
  });
  el.querySelectorAll("[data-rvf]").forEach(x => x.onclick = () => { bkF.chip = x.dataset.rvf; bkF.col = { ...bkF.col, status: [] }; if (bkF.chip === "test") { bkF.kpi = ""; bkF.kpiShop = ""; } else if (bkF.chip) bkF.kpiChk = true; drawBookings(); });
  if ($("kpiOff")) $("kpiOff").onclick = () => { bkF.kpi = ""; bkF.kpiShop = ""; drawBookings(); };
  if (KPI_FOCUS) { const t = [...el.querySelectorAll("[data-kpic]")].find(x => x.dataset.kpic === KPI_FOCUS.key && (x.dataset.kshop || "") === KPI_FOCUS.sh); KPI_FOCUS = null; if (t) t.focus({ preventScroll: true }); }
  if (KPI_SCROLL) { KPI_SCROLL = false; const ki = $("kpiInfo"); if (ki) { const r = ki.getBoundingClientRect(), top = kpiStickyBottom() + 10; if (r.top > innerHeight * 0.6 || r.top < top) scrollTo({ top: Math.max(0, scrollY + r.top - top), behavior: "smooth" }); } }
  el.querySelectorAll("[data-fn]").forEach(x => x.onclick = () => { const k = x.dataset.fn; fnOpen(x, defs[k], every, k === "status" ? statusSel : bkF.col[k] || [], v => { bkF.col = { ...bkF.col, [k]: v }; if (k === "status") { bkF.chip = ""; bkF.kpiChk = true; } drawBookings(); }); });
  const colOff = $("rvColOff"); if (colOff) colOff.onclick = () => { fnClose(); bkF = { ...BKF0, chip: inTest ? "test" : "" }; drawBookings(); };
  if ($("bkQ")) {
    let t; $("bkQ").oninput = e => { bkF.q = e.target.value; clearTimeout(t); t = setTimeout(drawBookings, 250); };
    if (keep) { $("bkQ").focus(); $("bkQ").setSelectionRange(keep[0], keep[1]); }
    $("bkFrom").onchange = e => { bkF.from = e.target.value; drawBookings(); };
    $("bkTo").onchange = e => { bkF.to = e.target.value; drawBookings(); };
    $("bkNew").onclick = () => newBooking();
    $("bkExp").onclick = () => exportBookings(B.map(x => x.b));
  }
  const act2 = (sel, k, fn) => el.querySelectorAll(sel).forEach(x => x.onclick = e => { e.stopPropagation(); fn(by(x.dataset[k])); });
  act2("[data-chg]", "chg", b => resvEdit(b, drawBookings));
  act2("[data-tell]", "tell", b => openShopTell(b.id));
  act2("[data-again]", "again", b => newBookingAgain(b.customer_id, b));
  act2("[data-remcp]", "remcp", b => remCopy(b));
  act2("[data-remmk]", "remmk", b => remMark(b, drawBookings));
  act2("[data-vccp]", "vccp", b => vcCopy(b));
  act2("[data-vcmk]", "vcmk", b => vcMark(b, drawBookings));
  act2("[data-vcch]", "vcch", b => vcChat(b, drawBookings));
  el.querySelectorAll("[data-card]").forEach(x => x.onclick = () => openCustomer(x.dataset.card));
  el.querySelectorAll("[data-cxbk]").forEach(x => x.onclick = () => { const b = by(x.dataset.cxbk); if (b) cancelOk(b, () => { if (typeof INQ !== "undefined") INQ.rows = null; again(); }); });
  const after = () => { if (typeof INQ !== "undefined") INQ.rows = null; again(); };
  const mark = async (x, m, reason) => {
    x.disabled = true;
    const r = await sb.rpc("resv_mark", { p_customer: x.dataset.cust || null, p_booking: x.dataset.bk || null, p_mark: m, p_reason: reason || null });
    if (r.error) { x.disabled = false; return dbErr(r.error, /resv_mark/.test(r.error.message || "") ? "상태 바꾸기 (supabase/universe111.sql 실행 필요)" : "상태 바꾸기"); }
    toast({ wait: "조율 중으로 바꿨어요", ask: "되돌렸어요 · 상태는 채팅 · 예약 기준으로 다시 정해져요", cancel: "확정 전 취소로 정리했어요" }[m]); after();
  };
  el.querySelectorAll("[data-mark]").forEach(x => x.onclick = () => mark(x, x.dataset.mark));
  // 🏪 업체에 확인 중 · ✓ 확인됨 · ⏰ 다시 확인일 · 문의 종료 (universe175 resv_flag)
  const FL_OK = { shop_on: "업체에 확인 중으로 표시했어요", shop_off: "업체 확인됨으로 표시했어요", recheck: "다시 확인일을 저장했어요", end: "문의를 종료했어요 · 기본 목록에서는 숨겨져요 (위 '취소' 칩 안 '예약 안 함'에서 볼 수 있어요)", reopen: "문의를 다시 열었어요" };
  const flWhy = m => /resv_flag|schema cache|PGRST202|function .* does not exist/i.test(m) ? "표시 남기기 (supabase/universe175.sql · universe176.sql 실행 필요)" : /JWT|permission|401|403|row-level/i.test(m) ? "표시 남기기 (로그인이 끝났을 수 있어요 · 새로고침 뒤 다시 눌러 주세요)" : "표시 남기기";
  const flDo = async (x, kind, date) => {
    const lbl = x.textContent; x.disabled = true; x.textContent = "처리 중…";   // 누르는 즉시 눌린 걸 보여 줘요
    const back = () => { x.disabled = false; x.textContent = lbl; };
    let r; try { r = await sb.rpc("resv_flag", { p_customer: x.dataset.cu || null, p_thread: x.dataset.th || null, p_inquiry: x.dataset.iq || null, p_booking: x.dataset.bk || null, p_kind: kind, p_date: date || null }); } catch (e) { r = { error: e || { message: "연결 실패" } }; }
    if (!r || r.error) { back(); const m = String((r && r.error && r.error.message) || ""); dbErr(r && r.error ? r.error : { message: "응답이 없어요" }, flWhy(m)); return false; }
    toast(kind === "recheck" && !date ? "다시 확인일을 지웠어요" : FL_OK[kind] || "처리했어요", kind === "end" ? 6000 : 2600); TURN_AT = 0; after(); return true;
  };
  const rcAsk = x => {
    const d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = `<div class="modal" style="width:min(380px,calc(100% - 32px))" role="dialog" aria-label="다시 확인일"><h2>⏰ 다시 확인할 날</h2><p class="hint">이 날이 되면 위쪽 '오늘 다시 확인' 칩에 나와요. 손님에게는 아무것도 안 가요.</p><label class="f"><span>날짜</span><input type="date" value="${esc(x.dataset.rc || "")}"></label><div class="btns"><button class="btn" data-no>닫기</button><button class="btn" data-clr>날짜 지우기</button><button class="btn main" data-yes>저장</button></div></div>`;
    document.body.appendChild(d);
    const close = () => d.remove(); d.querySelector("[data-no]").onclick = close;
    d.querySelector("[data-yes]").onclick = async () => { const v = d.querySelector("input").value; if (!v) return; if (await flDo(x, "recheck", v)) close(); };
    d.querySelector("[data-clr]").onclick = async () => { if (await flDo(x, "recheck", null)) close(); };
  };
  el.querySelectorAll("[data-fl]").forEach(x => x.onclick = () => {
    const k = x.dataset.fl;
    if (k === "rc") return rcAsk(x);
    if (k === "end") return confirmBox("문의를 종료할까요?", () => flDo(x, "end"), x.dataset.th ? "채팅을 '종료'로 옮기고 예약 안 함으로 정리해요. 손님에게는 아무것도 안 가요. 손님이 다시 글을 쓰면 자동으로 다시 열려요." : "예약 안 함으로 정리해요(기본 화면에서는 숨겨져요). 손님에게는 아무것도 안 가요. 언제든 '다시 열기'로 되돌릴 수 있어요.", "문의 종료", false);
    flDo(x, k);
  });
  const selBar = () => { const bar = document.querySelector(".bk-selbar"); if (bar) { const o = RV_SELOPEN || RESV_SEL.size > 0; bar.classList.toggle("open", o); const g = $("rvSelTg"); if (g) g.setAttribute("aria-expanded", String(o)); } };
  const selTg = $("rvSelTg"); if (selTg) selTg.onclick = () => { RV_SELOPEN = !(RV_SELOPEN || RESV_SEL.size > 0); selBar(); };
  const selBtn = () => { selBar(); $("rvToTest").disabled = !RESV_SEL.size; $("rvToTest").querySelector("span").innerHTML = goText(); };
  el.querySelectorAll(".rv-tbl .bk-pick").forEach(x => x.onclick = e => e.stopPropagation());
  el.querySelectorAll("[data-rsel]").forEach(x => x.onchange = () => { x.checked ? RESV_SEL.add(x.dataset.rsel) : RESV_SEL.delete(x.dataset.rsel); selBtn(); });
  $("rvSelAll").onclick = () => { const all = pageKeys.length && pageKeys.every(k => RESV_SEL.has(k)); pageKeys.forEach(k => all ? RESV_SEL.delete(k) : RESV_SEL.add(k)); el.querySelectorAll("[data-rsel]").forEach(x => x.checked = RESV_SEL.has(x.dataset.rsel)); selBtn(); };
  const moveTest = async (ps, bs, on, fail) => {
    const src = { threads: [], inquiries: [], customers: [], bookings: [] }, ofBk = [];
    ps.forEach(p => {   // 예약이 아직 없는 손님 줄: 손님과 그 문의 · (있던) 예약까지
      const cid = p.l.customer_id;
      src.threads.push(p.l.thread_id); src.inquiries.push(p.l.inquiry_id); src.customers.push(cid); src.bookings.push(...custBookingIds([cid])); });
    bs.forEach(x => {   // 예약 줄: 그 예약만 (예약 상세의 🧪 와 같아요)
      const ls = logs.filter(l => l.booking_id === x.b.id);
      src.threads.push(...ls.map(l => l.thread_id)); src.inquiries.push(...ls.map(l => l.inquiry_id)); src.bookings.push(x.b.id); ofBk.push(x.b.customer_id); });
    Object.keys(src).forEach(k => src[k] = uniqIds(src[k]));
    const go = async () => {
      // 예약 줄의 손님은 다른 실제 기록이 없을 때만 손님 표시까지
      const extra = on ? await soloTestCustomers({ ...src, customers: ofBk }) : uniqIds(ofBk).filter(c => TEST_REF.cust.has(c));
      if (await markTest({ ...src, customers: uniqIds([...src.customers, ...extra]) }, on)) { RESV_SEL.clear(); after(); } else fail(); };
    return { src, go };
  };
  $("rvToTest").onclick = async () => {
    const on = !inTest, n = RESV_SEL.size, sel = x => RESV_SEL.has(rowKey(x));
    const { src, go } = await moveTest(P.filter(sel), B.filter(sel), on, selBtn), run = () => { $("rvToTest").disabled = true; return go(); };
    if (!on) return run();
    confirmBox(`고른 ${n}건을 테스트로 옮길까요?`, run, `지우는 게 아니에요. 숫자와 목록에서만 빠지고, '🧪 테스트' 에서 언제든 되돌릴 수 있어요.${src.bookings.length ? ` 예약 ${src.bookings.length}건은 📅 예약관리의 🧪 테스트 보관함으로 가요.` : ""}`, "옮기기", false);
  };
  // 보관함의 되돌리기 버튼도 같은 길
  const back = async (btn, bs) => { btn.disabled = true; const { go } = await moveTest([], bs, false, () => { btn.disabled = false; }); await go(); };
  if ($("testBackAll")) $("testBackAll").onclick = e => back(e.currentTarget, testB);
  el.querySelectorAll("[data-unt]").forEach(x => x.onclick = () => back(x, testB.filter(t => t.b.id === x.dataset.unt)));
  el.querySelectorAll("button[data-no]").forEach(x => x.onclick = () => {
    if (x.dataset.bk) { const b = by(x.dataset.bk); if (b) cancelOk(b, after); return; }
    askCancel("확정 전 취소", "아직 예약이 없는 손님이에요. 취소로 표시만 하고, 손님에게는 아무것도 보내지 않아요.", why => mark(x, "cancel", why));
  });
  el.querySelectorAll("[data-back]").forEach(x => x.onclick = () => {
    if (!x.dataset.bk) return mark(x, "ask");
    const b = by(x.dataset.bk); if (b) uncancel(b, after);
  });
  el.querySelectorAll("[data-direct]").forEach(x => x.onclick = () => {
    const on = x.dataset.direct === "1", go = async () => { x.disabled = true; if (await setDirect(x.dataset.cust, x.dataset.bk, on)) again(); else x.disabled = false; };
    if (!on) return go();
    confirmBox("직접 예약으로 종료할까요?", go, "엉클데이를 거치지 않고 업체에 직접 예약한 손님이에요. 대기 손님에서 빠지고, 손님 안내 · 매출 · 정산에는 들어가지 않아요. 언제든 되돌릴 수 있어요.", "직접 예약으로 종료", false);
  });
  el.querySelectorAll("tr[data-open]").forEach(x => x.onclick = e => { if (!e.target.closest("button")) openBooking(x.dataset.open); });
  // 확정 전 줄: 이름은 고객 기록 · 그 밖은 문의 정리 창 (버튼 · 입력칸 · 링크를 누를 때는 안 열려요)
  el.querySelectorAll("[data-pname]").forEach(x => { x.onclick = e => { e.stopPropagation(); openCustomer(x.dataset.pname); }; x.onkeydown = e => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); e.stopPropagation(); openCustomer(x.dataset.pname); } }; });
  el.querySelectorAll("tr[data-pcard]").forEach(x => x.onclick = e => {
    if (e.target.closest("button, a, input, select, label, textarea, [data-pname], .fn-pop")) return;
    const p = P[+x.dataset.pi];
    if (p) resvTidy(p, async () => { await loadCrm(); again(); }); else openCustomer(x.dataset.pcard);
  });
  el.querySelectorAll("[data-ok]").forEach(x => x.onclick = () => {
    const b = by(x.dataset.ok);
    confirmBox("예약을 확정할까요?", async () => { try { await updBooking(b.id, { status: "confirmed" }, "예약 확정"); } catch (e) { return; } toast("예약을 확정했어요 · 📅 예약관리에서 업체에 알려 주세요"); drawCounts(); again(); },
      `${esc(b.customer_name || "")} · ${esc(shopName(b))} · ${dayKo(b.visit_date)} ${esc(b.visit_time || "")}<br>손님 사이트 채팅에 확정 안내가 바로 들어가요.`, "예약 확정", false);
  });
  el.querySelectorAll("[data-wishin]").forEach(x => x.onclick = e => { e.stopPropagation(); const p = P[+x.dataset.wishin]; if (p) wishInBox(p, async () => { await loadCrm(); again(); }); });
  el.querySelectorAll("[data-pok]").forEach(x => x.onclick = () => {
    const p = P[+x.dataset.pok];
    if (!V97) return toast(RESV_NEED);
    const mine = P.filter(z => z.l.customer_id && z.l.customer_id === p.l.customer_id).sort((x, y) => String(y.l.at || "").localeCompare(String(x.l.at || "")));   // 같은 손님이 기록한 업체들 (최근 순)
    newBooking({ title: "예약 확정", name: p.name, contact: p.contact, lang: p.lang, shop: p.winShop || p.shop, src: p.src,
      wish: { date: p.l.wish_date, time: p.l.wish_time, people: p.l.wish_people, menu: p.l.wish_menu, items: wishItems(p.l) }, shops: [...new Set([p.winShop || p.shop, ...mine.map(z => z.winShop || z.shop)].filter(Boolean))],
      save: async row => {
        const r = await sb.rpc("crm_confirm_new", { p_log: p.l.id, p: row });
        if (r.error) { dbErr(r.error, "예약 확정"); throw r.error; }
        const o = r.data; let b = await q(sb.from("bookings").select("*").eq("id", o.id).single(), "예약 불러오기");
        if (row.items) b = await updBooking(o.id, { items: row.items, menu_name: row.menu_name, menu_min: row.menu_min, unit_price: row.unit_price, people: row.people, list_price: row.list_price }, "메뉴별 인원");   // 👥 사람마다 다른 메뉴
        const i = BOOKINGS.findIndex(z => z.id === b.id); if (i >= 0) BOOKINGS[i] = b; else BOOKINGS.unshift(b);
        await loadCrm(); toast(o.created ? (row.status === "requested" ? `${o.code} 접수했어요 · 예약 상세의 [업체에 확인 요청 보내기]를 눌러 주세요` : `${o.code} 예약을 확정했어요`) : `이미 있는 예약 ${o.code} 에 이어 붙였어요 (새로 만들지 않았어요)`);
        drawCounts(); again(); return b;
      } });
  });
}

/* ----- 📍 방문 완료 업체 · 지역별 (화면에서만 계산 · DB 변경 없음) -----
   방문 완료 = 상태가 방문(visited) 또는 정산(settled) · 취소 · 🧪 테스트 예약(BOOKINGS 밖) · 테스트 업체 제외
   업체 전화 · 카톡 · 잘로 · 이메일은 읽지도 보여 주지도 않아요 (계약 여부만 lightOf 로) */
let regCity = "all"; const regOpen = new Set();
const REG_CITIES = [["danang", "다낭"], ["hanoi", "하노이"], ["nhatrang", "나트랑"], ["hcm", "호치민"], ["other", "그 외"]];
function regBucket(shopId) { const s = shopById(shopId), c = s && s.city; return REG_CITIES.some(x => x[0] === c && c !== "other") ? c : "other"; }
function regData() {
  const by = new Map();
  for (const b of BOOKINGS) {
    if (b.status !== "visited" && b.status !== "settled") continue;
    const sh = b.shop_id ? shopById(b.shop_id) : null;
    if (b.shop_id && typeof PRIV !== "undefined" && PRIV[b.shop_id] && PRIV[b.shop_id].is_test) continue;
    const key = b.shop_id || ("n:" + (b.shop_name || "")), r = by.get(key) || { key, id: b.shop_id || null, name: shopName(b), city: b.shop_id && sh ? regBucket(b.shop_id) : "other", list: [], last: "" };
    r.list.push(b); if ((b.visit_date || "") > r.last) r.last = b.visit_date || ""; by.set(key, r);
  }
  const rv = id => id ? RVS.filter(x => x.shop_id === id && x.status !== "pending" && x.status !== "rejected").length : 0;
  const rows = [...by.values()].map(r => ({ ...r, n: r.list.length, rv: rv(r.id), light: r.id && typeof lightOf === "function" ? lightOf(r.id) : null }));
  return rows.sort((a, b) => b.n - a.n || (b.last || "").localeCompare(a.last || "") || a.name.localeCompare(b.name));
}
function drawRegion(el) {
  const all = regData(), rows = all.filter(r => regCity === "all" || r.city === regCity);
  const cnt = k => { const l = all.filter(r => k === "all" || r.city === k); return `${l.length}곳 · ${l.reduce((t, r) => t + r.n, 0)}건`; };
  const lead = id => id && typeof LEADS !== "undefined" ? LEADS.find(l => l.shop_id === id) : null;
  const md = d => d ? d.slice(5).replace("-", "/") : "-";
  const card = r => {
    const open = regOpen.has(r.key), ld = r.light === true ? lead(r.id) : null;
    const ct = !r.id ? "" : r.light === null ? `<span class="rg-tag">계약 확인 중</span>` : r.light ? `<span class="rg-tag rg-no">미계약</span><span class="rg-tag rg-sales" title="영업 대상">영업 대상</span>` : `<span class="rg-tag rg-ok">계약</span>`;
    return `<div class="rg-card${open ? " open" : ""}">
      <button type="button" class="rg-head" data-rgk="${esc(r.key)}" aria-expanded="${open}"><span class="rg-name">${esc(r.name)}</span>
        <span class="rg-meta"><b>방문 완료 ${r.n}건</b> · 마지막 ${esc(md(r.last))} · 후기 ${r.rv}${r.id ? "" : " · 업체 미등록"}</span><span class="rg-tags">${ct}</span></button>
      ${ld ? `<button type="button" class="btn sm rg-lead" data-rglead="${esc(ld.id)}">영업 카드 ›</button>` : ""}
      ${open ? `<div class="rg-list">${r.list.slice().sort((a, b) => (b.visit_date || "").localeCompare(a.visit_date || "")).map(b => `<div class="rg-bk"><span><b>${esc(md(b.visit_date))}${b.visit_time ? " " + esc(b.visit_time) : ""}</b> · ${esc(b.menu_name || "메뉴 없음")} · ${esc(b.people || 1)}명${b.customer_name ? ` · ${esc(b.customer_name)}` : ""}</span><button type="button" class="btn sm" data-rgbk="${esc(b.id)}">예약 열기</button></div>`).join("")}</div>` : ""}</div>`;
  };
  el.innerHTML = resvBkHead() + `
    <div class="rg-chips">${[["all", "전체"], ...REG_CITIES].map(([k, n]) => `<button type="button" class="chip ${regCity === k ? "on" : ""}" data-rgc="${k}">${n} <small>${cnt(k)}</small></button>`).join("")}</div>
    <p class="hint">방문 완료 기준: 상태가 방문 · 정산인 예약 (취소 · 🧪 테스트 · 테스트 업체 제외) · 건수 많은 순, 같으면 마지막 방문이 최근인 순${BK_HIST ? "" : " · ⏳ 지난 예약을 아직 불러오는 중이라 숫자가 더 늘 수 있어요"}${RVS.length >= 500 ? " · 후기 수는 최근 후기 500개 기준" : ""}</p>
    <div class="rg-list-wrap">${rows.map(card).join("") || `<div class="empty">조건에 맞는 방문 완료 업체가 없어요.</div>`}</div>`;
  resvBkBind(el);
  el.querySelectorAll("[data-rgc]").forEach(x => x.onclick = () => { regCity = x.dataset.rgc; drawRegion(el); });
  el.querySelectorAll("[data-rgk]").forEach(x => x.onclick = () => { const k = x.dataset.rgk; regOpen.has(k) ? regOpen.delete(k) : regOpen.add(k); drawRegion(el); });
  el.querySelectorAll("[data-rgbk]").forEach(x => x.onclick = () => openBooking(x.dataset.rgbk));
  el.querySelectorAll("[data-rglead]").forEach(x => x.onclick = () => { const id = x.dataset.rglead; showTab("work"); setTimeout(() => { if (typeof openLead === "function") openLead(id); }, 400); });
}

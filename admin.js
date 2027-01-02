/* 엉클데이 관리자 — 로그인, 대시보드, 예약, 정산, 후기, 계정 */
const RECOVERY = /type=recovery/.test(location.hash);   // 비밀번호 재설정 메일의 링크로 들어왔는지 (주소가 지워지기 전에 확인)
const ON = typeof SUPA !== "undefined" && SUPA.url && SUPA.key;
const sb = ON ? supabase.createClient(SUPA.url, SUPA.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }) : null;
// 업체 표 쓰기 안전장치: 아직 다 못 받은 가벼운 업체(isLiteShop)는 저장을 막아요 (빠진 칸이 지워지는 것 방지)
if (sb) { const _from = sb.from.bind(sb); const liteRow = p => (Array.isArray(p) ? p : [p]).some(x => x && x.id && typeof isLiteShop === "function" && isLiteShop(x.id)); const dead = new Proxy(function () {}, { get: (t, k) => k === "then" ? (f, r) => Promise.resolve({ data: null, error: { message: "업체 정보를 아직 다 불러오지 못했어요 · 잠시 뒤 다시 눌러 주세요" } }).then(f, r) : dead, apply: () => dead });
  sb.from = t => { const q = _from(t); if (t !== "shops") return q; for (const m of ["insert", "upsert", "update", "delete"]) { const f = q[m].bind(q); q[m] = (...a) => (m !== "delete" && liteRow(a[0]) ? dead : f(...a)); } return q; }; }
let ME = { email: "", id: "" };
// 👷 권한: full = 관리자 전부 · field = 현장 영업 직원 (업체 정보 · 가격 · 사진 · 영업 보드 · 링크 · 매뉴얼만) — universe27
let ROLE = "full";
const IS_FIELD = () => ROLE === "field";
const FIELD_TABS = ["home", "shops", "sales", "chat"];   // 11/20: 현장 영업도 💬 채팅 (universe36)
let BOOKINGS = []; window.BOOKINGS = BOOKINGS;
let SETTLES = [], RVS = [];
const ST = {
  requested: "접수 (업체 확인 전)", shop_ok: "업체 가능 (확정 대기)", confirmed: "예약 확정", rejected: "업체 불가", reschedule: "시간 변경 안내 (손님 답 대기)", visited: "방문 완료",
  settled: "정산 완료", cancelled: "취소", noshow: "노쇼"
};
const ST_SHORT = { requested: "접수", shop_ok: "업체가능", confirmed: "확정", rejected: "불가", reschedule: "변경안내", visited: "방문완료", settled: "정산완료", cancelled: "취소", noshow: "노쇼" };
const SRC = { web: "사이트", kakao: "카톡", phone: "전화", etc: "기타" };
const LANG_KO = { ko: "한국어", en: "영어", vi: "베트남어", ja: "일본어", zh: "중국어", "zh-TW": "중국어(번체)", ru: "러시아어", fr: "프랑스어", de: "독일어", es: "스페인어", hi: "힌디어", th: "태국어", id: "인도네시아어" };
const GUIDE_LANGS = ["ko", "en", "vi"];   // 안내 문구가 직접 있는 언어 · 나머지는 영어로 안내돼요

/* ===== 작은 도구 ===== */
const vnToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date());
const vnMonth = () => vnToday().slice(0, 7);
const addMonth = (m, d) => { const [y, mo] = m.split("-").map(Number); const x = new Date(Date.UTC(y, mo - 1 + d, 1)); return x.toISOString().slice(0, 7); };
const monthKo = m => m ? `${m.slice(0, 4)}년 ${+m.slice(5, 7)}월` : "";
const vnd = n => n == null || n === "" ? "-" : "₫" + Math.round(+n).toLocaleString("en-US");
const krw = n => { const r = SITE.rates && SITE.rates.ko; return r && n ? `약 ₩${(Math.round(n * r.rate / 100) * 100).toLocaleString("en-US")}` : ""; };
const num = v => { const x = String(v ?? "").replace(/[^\d.]/g, ""); return x === "" ? null : +x; };
const dt = ts => { if (!ts) return ""; const d = new Date(ts); return `${d.getMonth() + 1}/${d.getDate()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`; };
const dayKo = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}(${DAYS[new Date(d + "T00:00:00").getDay()]})` : "-";
const shopById = id => shops.find(s => s.id === id);
const shopName = b => { const s = shopById(b.shop_id); return s ? s.name.ko : (b.shop_name || "(업체 없음)"); };
const siteUrl = path => new URL(path, location.href).href;
// 📋 복사: ① 클립보드 → ② 숨은 입력칸 복사(execCommand) → ③ 둘 다 안 되면 문구를 창에 띄워 직접 복사 (예전엔 prompt() 하나라 막히면 아무 일도 안 일어났어요)
// text 에 약속(Promise)을 줘도 돼요 (DB 에서 문구를 받아 오는 동안에도 '누른 순간'이 이어지게 ClipboardItem 으로 · 약속이 실패하면 그 오류를 그대로 던져요)
function copyShowBox(text) {
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 200;
  d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 32px))"><h2>📋 직접 복사해 주세요</h2><p class="hint" style="margin:0 0 8px">이 브라우저에서는 자동 복사가 막혀 있어요. 아래 글을 전체 선택(Ctrl+A) 후 복사(Ctrl+C) 해 주세요.</p>
    <textarea readonly id="cpTa" style="width:100%;min-height:180px;padding:10px;border:1px solid var(--line);border-radius:9px;font:inherit;font-size:14px;line-height:1.5"></textarea>
    <div class="btns"><button class="btn main" id="cpAgain" type="button">📋 복사</button><button class="btn" data-no type="button">닫기</button></div></div>`;
  document.body.appendChild(d);
  const ta = d.querySelector("#cpTa"); ta.value = text; setTimeout(() => { ta.focus(); ta.select(); }, 30);
  d.querySelector("#cpAgain").onclick = () => { ta.focus(); ta.select(); let ok = false; try { ok = document.execCommand("copy"); } catch (e) {} toast(ok ? "복사했어요" : "글을 선택했어요 · Ctrl+C 를 눌러 주세요"); };
  d.querySelector("[data-no]").onclick = () => d.remove(); d.addEventListener("click", e => { if (e.target === d) d.remove(); });
}
function copyHidden(text) {
  try { const ta = document.createElement("textarea"); ta.value = text; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;top:0;left:0;opacity:0;font-size:16px"; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, text.length); const ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; }
}
const copy = async (text, msg = "복사했어요") => {
  if (text && typeof text.then === "function") {
    if (window.ClipboardItem && navigator.clipboard && navigator.clipboard.write) {
      try { await navigator.clipboard.write([new ClipboardItem({ "text/plain": text.then(t => new Blob([String(t)], { type: "text/plain" })) })]); toast(msg); return true; } catch (e) {}
    }
    text = await text;   // 약속이 실패했으면 여기서 그대로 던져져요
  }
  text = String(text == null ? "" : text);
  try { await navigator.clipboard.writeText(text); toast(msg); return true; } catch (e) {}
  if (copyHidden(text)) { toast(msg); return true; }
  copyShowBox(text); return false;
};
const stBadge = s => `<span class="st ${s}">${ST_SHORT[s] || s}</span>`;
const isOpenSt = s => ["requested", "shop_ok", "confirmed", "reschedule"].includes(s);
const KAKAO_CENTER = "https://center-pf.kakao.com/";
const hoursSince = ts => ts ? (Date.now() - new Date(ts).getTime()) / 36e5 : 0;

async function q(promise, what = "저장") {
  const r = await promise;
  if (r.error) { dbErr(r.error, what); throw r.error; }
  return r.data;
}
async function logEvent(id, action, detail = {}) {
  const r = await sb.from("booking_events").insert({ booking_id: id, action, detail });
  if (r.error) console.error(r.error);
}
async function updBooking(id, patch, what) {
  const row = await q(sb.from("bookings").update(patch).eq("id", id).select().single(), what);
  const list = TEST_IDS.has(id) ? TEST_BK : BOOKINGS;
  const i = list.findIndex(b => b.id === id); if (i >= 0) list[i] = row; else list.unshift(row);
  if (typeof loadFlags === "function" && ["status", "visit_date", "visit_time", "people"].some(k => k in patch)) await loadFlags();
  return row;
}

/* ===== 불러오기 ===== */
/* 예약은 두 번에 나눠 받아요: ① 지난달 1일부터 (첫 화면에 필요 · 먼저) ② 그 전 예약 (뒤에서 · loadHistory).
   둘을 합치면 예전과 똑같이 전부예요. 1분 새로고침은 ①과, ②중 아직 처리 중인 것(BK_OPEN)만 다시 받아요. */
const BK_OPEN = ["requested", "shop_ok", "reschedule", "rejected", "confirmed", "visited"];   // 아직 바뀔 수 있는 상태
let BK_HIST = false;   // 지난달 이전 예약을 불러왔는지
const bkCut = () => { const d = new Date(Date.now() + 7 * 36e5); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() - 1); return d.toISOString().slice(0, 10); };
// 서버는 한 번에 1,000줄까지만 줘서(.limit(5000)도 1,000줄에서 잘려요) 1,000줄씩 이어 받아요 (정렬은 고유 값까지)
const bkAll = mk => fetchAll(() => mk().order("created_at", { ascending: false }).order("id", { ascending: false }));
/* 🧪 테스트 예약: 지우지 않고 따로 담아요. booking_events 의 test_on / test_off 중 가장 나중 것이 지금 상태예요.
   BOOKINGS 에서 빠지니 대시보드 · 정산 · 할 일 · 고객 · 월별 보기에 섞이지 않아요. */
const TEST_IDS = new Set();
let TEST_BK = [];
/* 🧪 테스트 문의 · 손님 (universe112 · 손님은 universe96) — 하나라도 걸리면 테스트로 봐요: 문의의 표시 · 손님의 표시 · 테스트 예약 */
const TEST_REF = { th: new Set(), inq: new Set(), cust: new Set() };
let TEST_V112 = false;
const NEED112 = "supabase/universe112.sql 실행 필요";
async function loadTestRefs() {
  const [n, i, c] = await Promise.all([sb.from("chat_notes").select("thread_id").eq("is_test", true), sb.from("inquiries").select("id").eq("is_test", true), sb.from("customers").select("id").eq("is_test", true)]);
  TEST_V112 = !n.error && !i.error;
  const fill = (set, r, k) => { if (r.error) return; set.clear(); (r.data || []).forEach(x => set.add(x[k])); };
  fill(TEST_REF.th, n, "thread_id"); fill(TEST_REF.inq, i, "id"); fill(TEST_REF.cust, c, "id");
}
const refTest = (th, inq, cust) => !!(th && TEST_REF.th.has(th)) || !!(inq && TEST_REF.inq.has(inq)) || !!(cust && TEST_REF.cust.has(cust));
const uniqIds = a => [...new Set(a.filter(Boolean))];
// 문의(대화 · 직접 입력) · 손님의 표시를 저장. 해제는 표시돼 있던 것만 건드려요
async function writeTestRefs({ threads = [], inquiries = [], customers = [] }, on) {
  const th = uniqIds(threads).filter(x => on || TEST_REF.th.has(x)), inq = uniqIds(inquiries).filter(x => on || TEST_REF.inq.has(x)), cu = uniqIds(customers).filter(x => on || TEST_REF.cust.has(x));
  const jobs = [];
  if (th.length) jobs.push(["th", th, await sb.from("chat_notes").upsert(th.map(t => ({ thread_id: t, is_test: on, updated_at: new Date().toISOString() })), { onConflict: "thread_id" })]);
  if (inq.length) jobs.push(["inq", inq, await sb.from("inquiries").update({ is_test: on }).in("id", inq)]);
  if (cu.length) jobs.push(["cust", cu, await sb.from("customers").update({ is_test: on }).in("id", cu)]);
  let ok = true;
  jobs.forEach(([k, ids, r]) => {
    if (r.error) { ok = false; return dbErr(r.error, k === "cust" ? "테스트 표시" : "테스트 표시 (" + NEED112 + ")"); }
    ids.forEach(id => on ? TEST_REF[k].add(id) : TEST_REF[k].delete(id));
    if (k === "cust" && typeof CUSTOMERS !== "undefined") CUSTOMERS.forEach(c => { if (ids.includes(c.id)) c.is_test = on; });
  });
  return ok;
}
// 테스트 예약을 옮기거나 되돌리면 그 예약의 문의 표시도 같이 맞춰요 (해제는 손님 표시까지)
async function syncTestRefs(bids, on) {
  const [l, t] = await Promise.all([sb.from("customer_logs").select("thread_id,inquiry_id,customer_id").eq("kind", "crm").in("booking_id", bids), sb.from("chat_threads").select("id").in("booking_id", bids)]);
  const logs = l.data || [];
  return writeTestRefs({ threads: TEST_V112 ? [...logs.map(x => x.thread_id), ...(t.data || []).map(x => x.id)] : [], inquiries: TEST_V112 ? logs.map(x => x.inquiry_id) : [], customers: on ? [] : logs.map(x => x.customer_id) }, on);
}
// 문의 · 예약 한 건을 표시할 때, 다른 실제 기록이 없는 손님은 손님 표시도 같이 (실제 손님은 남겨요)
async function soloTestCustomers(src) {
  const ids = uniqIds(src.customers || []); if (!ids.length) return [];
  const l = await sb.from("customer_logs").select("thread_id,inquiry_id,booking_id,customer_id").eq("kind", "crm").in("customer_id", ids);
  if (l.error) return [];
  const isT = x => src.threads.includes(x.thread_id) || src.inquiries.includes(x.inquiry_id) || src.bookings.includes(x.booking_id) || TEST_REF.th.has(x.thread_id) || TEST_REF.inq.has(x.inquiry_id) || TEST_IDS.has(x.booking_id);
  return ids.filter(c => (l.data || []).filter(x => x.customer_id === c).every(isT) && !BOOKINGS.some(b => b.customer_id === c && !src.bookings.includes(b.id)));
}
// 문의 줄 · 손님 줄의 [🧪 테스트로 표시] · [해제]
async function markTest({ threads = [], inquiries = [], customers = [], bookings = [] }, on) {
  if (!TEST_V112 && (threads.length || inquiries.length)) { toast("테스트 표시를 쓰려면 " + NEED112, 6000); return false; }
  if (!on && customers.length) {   // 손님을 해제하면 그 손님의 문의 표시도 풀어요
    const l = await sb.from("customer_logs").select("thread_id,inquiry_id").eq("kind", "crm").in("customer_id", uniqIds(customers));
    threads = [...threads, ...(l.data || []).map(x => x.thread_id)]; inquiries = [...inquiries, ...(l.data || []).map(x => x.inquiry_id)];
  }
  const have = BOOKINGS.concat(TEST_BK), bids = uniqIds(bookings).filter(id => have.some(x => x.id === id) && TEST_IDS.has(id) !== on);
  if (bids.length && !await setTest(bids, on)) return false;   // 하나도 못 옮겼으면 "옮겼어요" 라고 하지 않아요
  if (!await writeTestRefs({ threads, inquiries, customers }, on)) return false;
  drawCounts(); toast(on ? "🧪 테스트로 표시했어요 · 숫자에서 뺐어요" : "테스트 표시를 풀었어요 · 다시 세어요");
  return true;
}
async function loadTests() {
  await loadTestRefs();
  const r = await sb.from("booking_events").select("booking_id,action").in("action", ["test_on", "test_off"]).order("id", { ascending: false }).limit(1000);
  if (r.error) return console.error(r.error);
  const seen = new Set(); TEST_IDS.clear();
  r.data.forEach(x => { if (seen.has(x.booking_id)) return; seen.add(x.booking_id); if (x.action === "test_on") TEST_IDS.add(x.booking_id); });
}
function splitTests(all) {
  BOOKINGS = all.filter(b => !TEST_IDS.has(b.id)); TEST_BK = all.filter(b => TEST_IDS.has(b.id));
  window.BOOKINGS = BOOKINGS;
}
async function setTest(ids, on) {
  const all = BOOKINGS.concat(TEST_BK);
  const ok = ids.filter(id => all.some(x => x.id === id));
  const inSet = on ? ok.filter(id => { const b = all.find(x => x.id === id); return b.status === "settled" || b.settlement_id; }) : [];
  if (!ok.length) return false;
  const r = await sb.from("booking_events").insert(ok.map(id => ({ booking_id: id, action: on ? "test_on" : "test_off", detail: {} })));
  if (r.error) { dbErr(r.error, "테스트 표시"); return false; }
  ok.forEach(id => on ? TEST_IDS.add(id) : TEST_IDS.delete(id));
  splitTests(all);
  await syncTestRefs(ok, on);
  if (typeof loadFlags === "function") await loadFlags();
  drawCounts();
  toast(on ? `${ok.length}건을 🧪 테스트 보관함으로 옮겼어요${inSet.length ? ` (정산에 들어갔던 ${inSet.length}건 포함 · 이미 만든 정산서 숫자는 그대로예요)` : ""}` : `${ok.length}건을 예약 목록으로 되돌렸어요`);
  return true;
}
async function loadBookings() {
  const cut = bkCut();
  await Promise.all([loadTests(), loadDirect()]);
  const recent = await q(bkAll(() => sb.from("bookings").select("*").gte("created_at", cut)), "예약 불러오기");
  let old = BK_HIST ? BOOKINGS.concat(TEST_BK).filter(b => (b.created_at || "") < cut) : [];
  if (BK_HIST) {
    const openOld = await q(bkAll(() => sb.from("bookings").select("*").lt("created_at", cut).in("status", BK_OPEN)), "예약 불러오기");
    const got = new Set(openOld.map(b => b.id));
    const stale = old.filter(b => BK_OPEN.includes(b.status) && !got.has(b.id)).map(b => b.id);   // 그 사이 다른 상태로 바뀐 것
    const fresh = stale.length ? await q(sb.from("bookings").select("*").in("id", stale), "예약 불러오기") : [];
    const upd = new Map(openOld.concat(fresh).map(b => [b.id, b]));
    old = old.map(b => upd.get(b.id) || b);
    openOld.forEach(b => { if (!old.some(o => o.id === b.id)) old.push(b); });
  }
  splitTests(recent.concat(old));
  if (typeof loadFlags === "function") await loadFlags();
}
async function loadHistory() {
  const cut = bkCut();
  const old = await q(bkAll(() => sb.from("bookings").select("*").lt("created_at", cut)), "지난 예약 불러오기");
  const all = BOOKINGS.concat(TEST_BK), have = new Set(all.map(b => b.id));
  splitTests(all.concat(old.filter(b => !have.has(b.id)))); BK_HIST = true;
  if (typeof loadFlags === "function") await loadFlags();
}
async function loadSettles() { SETTLES = await q(fetchAll(() => sb.from("settlements").select("*").order("billed_at", { ascending: false }).order("id")), "정산 불러오기"); }
async function loadReviews() { RVS = await q(sb.from("reviews").select("*").order("created_at", { ascending: false }).limit(500), "후기 불러오기"); }
// 방문 통계 (월별로 불러와 둬요)
const STATS = {};
async function loadStats(m, force) {
  if (STATS[m] && !force) return STATS[m];
  // 서버는 한 번에 1,000줄까지만 줘서 .limit(50000)도 1,000줄에서 잘려요 → 최근에 고쳐진 줄(오늘 · 어제)부터 빠져 방문이 0으로 보였어요 (12/29~). 1,000줄씩 이어 받아요 (정렬은 기본 키까지)
  const r = await fetchAll(() => sb.from("stats_daily").select("day,shop_id,kind,n").gte("day", m + "-01").lt("day", addMonth(m, 1) + "-01").order("day").order("shop_id").order("kind"));
  if (r.error) console.error("방문 통계를 못 불러왔어요", r.error);
  STATS[m] = r.error ? [] : r.data;
  return STATS[m];
}
// 방문자 분석 (유입경로·기기·언어·나라)
const DIMS = {};
async function loadDims(m, force) {
  if (DIMS[m] && !force) return DIMS[m];
  const r = await fetchAll(() => sb.from("stats_dim").select("day,dim,val,n").gte("day", m + "-01").lt("day", addMonth(m, 1) + "-01").order("day").order("dim").order("val"));
  DIMS[m] = r.error ? [] : r.data;
  return DIMS[m];
}
const DIM_NAMES = {
  src: { kakao: "💬 카카오톡", naver: "🟢 네이버", google: "🔍 구글", instagram: "📸 인스타그램", facebook: "📘 페이스북", youtube: "▶️ 유튜브", tiktok: "🎵 틱톡", threads: "🧵 스레드", x: "✖️ X(트위터)", bing: "🔎 빙", line: "💚 라인", zalo: "🔵 잘로", ai: "🤖 AI 검색(챗GPT 등)", share: "🔗 공유 링크", direct: "⌨️ 직접 방문", etc: "🌐 기타 사이트", unknown: "❔ 알 수 없음" },
  dev: { mobile: "📱 휴대폰", pc: "💻 PC", tablet: "📲 태블릿", unknown: "❔ 알 수 없음" },
  lang: { ko: "🇰🇷 한국어", vi: "🇻🇳 베트남어", en: "🇺🇸 영어", ja: "🇯🇵 일본어", zh: "🇨🇳 중국어", "zh-TW": "🇹🇼 중국어(번체)", ru: "🇷🇺 러시아어", th: "🇹🇭 태국어", nl: "🇳🇱 네덜란드어", fr: "🇫🇷 프랑스어", de: "🇩🇪 독일어", es: "🇪🇸 스페인어", it: "🇮🇹 이탈리아어", pt: "🇵🇹 포르투갈어", id: "🇮🇩 인도네시아어", ms: "🇲🇾 말레이어", hi: "🇮🇳 힌디어", tl: "🇵🇭 필리핀어", km: "🇰🇭 크메르어", lo: "🇱🇦 라오스어", mn: "🇲🇳 몽골어", uz: "🇺🇿 우즈베크어", kk: "🇰🇿 카자흐어", uk: "🇺🇦 우크라이나어", pl: "🇵🇱 폴란드어", tr: "🇹🇷 튀르키예어", ar: "🇸🇦 아랍어", he: "🇮🇱 히브리어", sv: "🇸🇪 스웨덴어", da: "🇩🇰 덴마크어", no: "🇳🇴 노르웨이어", nb: "🇳🇴 노르웨이어", fi: "🇫🇮 핀란드어", cs: "🇨🇿 체코어", hu: "🇭🇺 헝가리어", ro: "🇷🇴 루마니아어", el: "🇬🇷 그리스어", unknown: "❔ 알 수 없음" },
  tz: { kr: "🇰🇷 한국", vn: "🇻🇳 베트남·동남아", etc: "🌏 그 밖의 나라", unknown: "❔ 알 수 없음" }
};
// 목록에 없는 언어 코드도 브라우저가 아는 한국어 이름으로 (예: "sw" → "스와힐리어 (sw)")
const langKo = v => { try { const n = new Intl.DisplayNames(["ko"], { type: "language" }).of(v); return n && n !== v ? "🌐 " + n + " (" + v + ")" : v; } catch (e) { return v; } };
const dimName = (d, v) => (DIM_NAMES[d] || {})[v] || (v.startsWith("utm:") ? "🏷️ 광고 링크: " + v.slice(4) : d === "lang" ? langKo(v) : v);
// 시간대 이름 → 나라 (휴대폰·PC 시계 기준, IP 아님)
const ZONE_CC = { "Asia/Seoul": "🇰🇷 한국", "Asia/Ho_Chi_Minh": "🇻🇳 베트남", "Asia/Saigon": "🇻🇳 베트남", "Asia/Bangkok": "🇹🇭 태국·베트남 북부·라오스·캄보디아(같은 시간대)",
  "Asia/Tokyo": "🇯🇵 일본", "Asia/Shanghai": "🇨🇳 중국", "Asia/Hong_Kong": "🇭🇰 홍콩", "Asia/Taipei": "🇹🇼 대만", "Asia/Singapore": "🇸🇬 싱가포르", "Asia/Kuala_Lumpur": "🇲🇾 말레이시아",
  "Asia/Manila": "🇵🇭 필리핀", "Asia/Jakarta": "🇮🇩 인도네시아(자카르타)", "Asia/Makassar": "🇮🇩 인도네시아(발리 등)", "Asia/Phnom_Penh": "🇰🇭 캄보디아", "Asia/Vientiane": "🇱🇦 라오스", "Asia/Yangon": "🇲🇲 미얀마",
  "Asia/Kolkata": "🇮🇳 인도", "Asia/Calcutta": "🇮🇳 인도", "Asia/Dubai": "🇦🇪 아랍에미리트", "Asia/Tashkent": "🇺🇿 우즈베키스탄", "Asia/Almaty": "🇰🇿 카자흐스탄", "Asia/Ulaanbaatar": "🇲🇳 몽골", "Asia/Pyongyang": "🇰🇵 북한",
  "Australia/Sydney": "🇦🇺 호주(시드니)", "Australia/Melbourne": "🇦🇺 호주(멜버른)", "Australia/Brisbane": "🇦🇺 호주(브리즈번)", "Australia/Perth": "🇦🇺 호주(퍼스)", "Pacific/Auckland": "🇳🇿 뉴질랜드", "Pacific/Guam": "🇬🇺 괌",
  "America/New_York": "🇺🇸 미국 동부", "America/Chicago": "🇺🇸 미국 중부", "America/Denver": "🇺🇸 미국 산악", "America/Los_Angeles": "🇺🇸 미국 서부", "America/Anchorage": "🇺🇸 알래스카", "Pacific/Honolulu": "🇺🇸 하와이",
  "America/Toronto": "🇨🇦 캐나다 동부", "America/Vancouver": "🇨🇦 캐나다 서부", "America/Mexico_City": "🇲🇽 멕시코", "America/Sao_Paulo": "🇧🇷 브라질",
  "Europe/London": "🇬🇧 영국", "Europe/Paris": "🇫🇷 프랑스", "Europe/Berlin": "🇩🇪 독일", "Europe/Madrid": "🇪🇸 스페인", "Europe/Rome": "🇮🇹 이탈리아", "Europe/Amsterdam": "🇳🇱 네덜란드",
  "Europe/Moscow": "🇷🇺 러시아(모스크바)", "Europe/Istanbul": "🇹🇷 튀르키예", "Europe/Kyiv": "🇺🇦 우크라이나", "Europe/Warsaw": "🇵🇱 폴란드", "Europe/Prague": "🇨🇿 체코", "Europe/Zurich": "🇨🇭 스위스", "Europe/Stockholm": "🇸🇪 스웨덴",
  "Africa/Cairo": "🇪🇬 이집트", "Africa/Johannesburg": "🇿🇦 남아공", "Etc/UTC": "🌐 UTC(시계 설정 없음)", "UTC": "🌐 UTC(시계 설정 없음)" };
const zoneName = z => ZONE_CC[z] ? `${ZONE_CC[z]} · ${z}` : z === "unknown" ? "❔ 알 수 없음" : `🌏 ${z}`;
function dimCard(m, d, title, hint) {
  const sum = {}; (DIMS[m] || []).filter(r => r.dim === d).forEach(r => sum[r.val] = (sum[r.val] || 0) + r.n);
  const rows = Object.entries(sum).sort((a, b) => b[1] - a[1]); const tot = rows.reduce((t, r) => t + r[1], 0);
  return `<div class="dim-card"><h3>${title}</h3>${hint ? `<p class="hint">${hint}</p>` : ""}${rows.length ? rows.map(([v, n]) => {
    const p = Math.round(n / tot * 100);
    return `<div class="dim-row"><span class="dim-l">${esc(d === "zone" ? zoneName(v) : dimName(d, v))}</span><span class="dim-bar"><i style="width:${Math.max(2, p)}%"></i></span><span class="dim-n">${n.toLocaleString()}<small>${p}%</small></span></div>`;
  }).join("") : `<p class="empty">아직 기록이 없어요</p>`}</div>`;
}
function dailyChart(m) {
  const days = new Date(+m.slice(0, 4), +m.slice(5, 7), 0).getDate(); const v = [], h = [];
  for (let i = 1; i <= days; i++) { const d = `${m}-${String(i).padStart(2, "0")}`; v.push(statSum(m, "visit", undefined, d)); h.push(statSum(m, "view", undefined, d)); }
  const max = Math.max(1, ...v);
  return `<div class="dim-card wide"><h3>날짜별 방문자 <small>막대에 마우스를 올리거나 손가락으로 누르면 숫자가 보여요</small></h3><div class="day-chart"><div class="day-tip" hidden></div>${v.map((n, i) => `<div class="day-col" data-tip="${+m.slice(5)}월 ${i + 1}일|방문자 ${n.toLocaleString()}명|업체 조회 ${h[i].toLocaleString()}회" aria-label="${+m.slice(5)}월 ${i + 1}일 방문자 ${n}명 업체 조회 ${h[i]}회" tabindex="0"><i style="height:calc((100% - 16px) * ${n ? Math.max(3, n / max * 100) / 100 : 0})"></i><small>${(i + 1) % 5 === 0 || i === 0 ? i + 1 : ""}</small></div>`).join("")}</div></div>`;
}
// 날짜별 방문자 막대: 마우스 올리기 · 손가락 탭 · 키보드 포커스로 숫자 말풍선 표시
// (브라우저 기본 title 말풍선은 늦게 뜨고, 대시보드가 다시 그려지면 사라지고, 휴대폰에선 안 떠서 직접 그려요)
function dayTipShow(col) {
  const chart = col.closest(".day-chart"), tip = chart && chart.querySelector(".day-tip"); if (!tip) return;
  chart.querySelectorAll(".day-col.on").forEach(c => c !== col && c.classList.remove("on")); col.classList.add("on");
  const [d, a, b] = col.dataset.tip.split("|"); tip.innerHTML = `<b>${esc(d)}</b><span>${esc(a)}</span><span>${esc(b)}</span>`; tip.hidden = false;
  const cw = chart.clientWidth, tw = tip.offsetWidth, x = col.offsetLeft + col.offsetWidth / 2;
  tip.style.left = Math.max(0, Math.min(cw - tw, x - tw / 2)) + "px";
}
function dayTipHide(chart) { const tip = chart && chart.querySelector(".day-tip"); if (tip) tip.hidden = true; chart && chart.querySelectorAll(".day-col.on").forEach(c => c.classList.remove("on")); }
document.addEventListener("mouseover", e => { const c = e.target.closest && e.target.closest(".day-col"); if (c) dayTipShow(c); });
document.addEventListener("pointerout", e => { if (e.pointerType !== "mouse") return; const ch = e.target.closest && e.target.closest(".day-chart"); if (ch && !(e.relatedTarget && ch.contains(e.relatedTarget))) dayTipHide(ch); });
document.addEventListener("focusin", e => { const c = e.target.closest && e.target.closest(".day-col"); if (c) dayTipShow(c); });
document.addEventListener("click", e => { const c = e.target.closest && e.target.closest(".day-col"); if (c) dayTipShow(c); else document.querySelectorAll(".day-chart").forEach(dayTipHide); });
const statSum = (m, kind, shop, day) => (STATS[m] || []).filter(r => r.kind === kind && (shop === undefined || r.shop_id === shop) && (!day || r.day === day)).reduce((t, r) => t + r.n, 0);
// AI 함수(i18n-tr · chat-tr · shop-extract · blog-ai)의 실패 답을 쉬운 한국어 오류로: { ok:false, code, message_ko } · code = api_limit | api_key | rate | busy | other
// 아직 예전 함수가 올라가 있으면 { error } 만 와요 → 그대로 쓰되 code 는 비어 있어요
function aiErr(j, status, fb) {
  const e = new Error((j && (j.message_ko || j.error)) || fb || ("실패 " + status)); e.code = (j && j.code) || "";
  // 아직 옛 함수가 올라가 있으면 code 가 없어요 → 옛 오류 글로 한도 · 키 오류만 알아봐서 멈출 수 있게 (화면에는 옛 글 그대로)
  if (!e.code && !(j && j.message_ko)) { if (/credit balance|usage limit|spend(ing)? limit|billing/i.test(e.message)) e.code = "api_limit"; else if (/invalid x-api-key|authentication_error|permission_error/i.test(e.message)) e.code = "api_key"; }
  return e;
}
// 🚨 위쪽 안내: 24시간 안에 AI 한도 · 키 오류가 있었고 그 뒤로 성공한 호출이 없으면 보여요 (ai_fail · universe203 — 표가 없으면 아무것도 안 해요)
let aiBanOff = false;
async function aiBanner() {
  if (aiBanOff) return;
  const since = new Date(Date.now() - 864e5).toISOString();
  const f = await sb.from("ai_fail").select("at,code,fn").in("code", ["api_limit", "api_key"]).gte("at", since).order("at", { ascending: false }).limit(1);
  if (f.error) { aiBanOff = true; return; }
  const old = document.getElementById("aiFailBanner"), row = (f.data || [])[0];
  if (!row) { if (old) old.remove(); return; }
  const u = await sb.from("ai_usage").select("at").gt("at", row.at).limit(1);   // 그 뒤에 한 번이라도 성공했으면 풀린 거예요
  if (!u.error && (u.data || []).length) { if (old) old.remove(); return; }
  const when = new Date(row.at).toLocaleString("ko-KR", { timeZone: "Asia/Seoul", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" });
  notice("warn", `<span class="grow">⚠️ <b>${row.code === "api_key" ? "AI 키 문제로" : "AI 한도 문제로"} 번역 · 정보 가져오기가 멈춰 있어요</b> · 마지막 실패 ${esc(when)} (한국 시간) · 💳 AI 사용량에서 잔액 · 한도를 확인해 주세요</span>`, "aiFailBanner");
}
const aiStopCode = c => c === "api_limit" || c === "api_key";   // 다시 보내도 똑같이 실패하는 종류 — 바로 멈춰요
// Supabase 는 한 번에 1,000줄까지만 줘요 → 1,000줄씩 이어 받아 전체를 가져와요 (정렬 기준은 꼭 고유 값으로: 줄이 겹치거나 빠지지 않게)
async function fetchAll(mk, size = 1000) {
  const out = [];
  for (let off = 0, n = 0; n < 200; off += size, n++) {
    const r = await mk().range(off, off + size - 1);
    if (r.error) return { data: null, error: r.error };
    const d = r.data || []; for (const x of d) out.push(x);
    if (d.length < size) break;
  }
  return { data: out, error: null };
}
async function loadAll() { BK_HIST = false;   /* 전체 다시 불러오기: 지난 예약도 새로 받아요 */ await Promise.all([loadShops(), loadBookings(), loadSettles(), loadReviews(), loadWork(), loadThreads().catch(() => {})]); if (!BK_HIST) await loadHistory(); }
/* 첫 화면에는 업체 + 최근 예약만 기다려요. 나머지(정산 · 후기 · 할 일 · 채팅 · 지난 예약)는 화면이 뜬 뒤 뒤에서 받아요.
   그 데이터가 필요한 탭은 다 올 때까지 '불러오는 중…'을 보이다가 그려요 (BG_TABS). */
let BG_BUSY = false, BG = Promise.resolve();
// 홈 · 업무 탭에 들어올 때, 할 일 목록이 1분 넘게 안 새로고쳐졌으면 뒤에서 한 번 다시 받아요 (1분 새로고침은 이 탭들에서만 할 일을 받아서)
let WORK_AT = Date.now();
function staleWork() {
  if (BG_BUSY || IS_FIELD() || Date.now() - WORK_AT < 300000) return;
  WORK_AT = Date.now();
  loadWork().then(() => { const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#app input, #app textarea, #app select"); if ((TAB === "work" || TAB === "sales") && !typing && !document.querySelector(".overlay")) drawWork(); else drawCounts(); }).catch(() => {});
}
const BG_TABS = ["dash", "work", "sales", "bk", "chat", "crm", "settle", "rv", "atm"];
function loadRest() {
  BG_BUSY = true;
  BG = (async () => {
    try { await Promise.all([loadSettles(), loadReviews(), loadWork(), loadThreads().catch(() => {}), loadHistory()]); await loadTold(); }
    catch (e) { toast("일부 데이터를 못 불러왔어요 · 새로고침해 주세요", 5000); }
    BG_BUSY = false;
    if (typeof chatCount === "function") chatCount();
    if (TAB === "home" && typeof drawPortal === "function") { const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#app input, #app textarea, #app select"); if (!typing) drawPortal(true); } else drawCounts();
  })();
}

/* ===== 할 일 (놓치면 안 되는 것) ===== */
const TODO = [
  ["notSent", "📨", "업체에 아직 안 알린 예약 (새 예약·변경된 시간)", b => b.status === "requested" && !b.sent_to_shop_at],
  ["shopOk", "👍", "업체가 가능 — 예약 확정 버튼을 눌러 주세요", b => b.status === "shop_ok"],
  ["noReply", "⏳", "업체 답이 3시간 넘게 없음", b => b.status === "requested" && b.sent_to_shop_at && hoursSince(b.sent_to_shop_at) > 3],
  ["tellCust", "📣", "확정됐는데 손님에게 안내 안 함", b => b.status === "confirmed" && !b._custTold],
  ["custSaid", "🙋", "손님은 '다녀왔어요'를 눌렀는데 방문 완료 처리가 안 됨", b => b.customer_visit_at && isOpenSt(b.status)],
  ["pastOpen", "📆", "방문일이 지났는데 결과(방문·노쇼)가 없음", b => isOpenSt(b.status) && b.visit_date && b.visit_date < vnToday()],
  ["noAmount", "💸", "방문 완료인데 결제 금액이 비어 있음", b => b.status === "visited" && b.paid_amount == null],
  ["rejected", "🔁", "업체가 불가 — 손님에게 시간 변경 안내 필요", b => b.status === "rejected"],
  ["resWait", "⏳", "시간 변경 안내 후 손님 답 기다리는 중", b => b.status === "reschedule"],
  ["follow", "💌", "방문 시간이 지난 손님 · 안부(별점) 메시지 보내기", b => needFollow(b)],
  ["cancelReq", "🙏", "손님이 취소를 요청한 예약 · 확정 또는 거절", b => b.cancel_req_at && b.status !== "cancelled"]
];
// 직접 예약으로 끝낸 손님은 할 일에서 빼요
TODO.forEach(t => { const f = t[3]; t[3] = b => !isDirectBk(b) && f(b); });

/* ===== 탭 ===== */
let TAB = "home";
// 브라우저 '뒤로 가기'가 관리자 페이지 안에서 움직이게: 탭 · 포털 앱마다 주소(#bk, #home/price …)를 남겨요
let NAV_QUIET = true;   // 처음 열 때 · 뒤로 가기로 움직일 때는 기록을 새로 쌓지 않아요
// 옛 주소(고객 탭 · 예약관련고객)는 예약관리로
function oldResvHash(h) { if (h !== "crm/resv") return false; history.replaceState(null, "", "#bk"); bkView = "list"; return true; }
function navHash() { if (TAB === "chat" && typeof CHAT_CUR !== "undefined" && CHAT_CUR) return "chat/" + CHAT_CUR; if (TAB === "crm" && typeof crmView !== "undefined" && crmView !== "inq") return "crm/" + crmView; return TAB === "home" && typeof PORTAL !== "undefined" && PORTAL.view && PORTAL.view !== "home" ? "home/" + PORTAL.view : TAB; }
function navSync() { const h = navHash(); if (location.hash.slice(1) === h) return; if (NAV_QUIET) history.replaceState(null, "", "#" + h); else history.pushState(null, "", "#" + h); }
window.addEventListener("popstate", () => {
  if (typeof TAB === "undefined" || $("app").hidden) return;
  oldResvHash(location.hash.slice(1));
  const [t, v] = location.hash.slice(1).split("/"); if (!t || /=/.test(t)) return;
  NAV_QUIET = true;
  try { if (t === "home") { PORTAL.view = v || "home"; if (TAB !== "home") showTab("home"); else portalGo(PORTAL.view, true); } else if (t === "chat" && v) { showTab("chat"); if (CHAT_CUR !== v) openThread(v).then(() => $("tab-chat").scrollIntoView({ block: "start" })); } else if (TABS_ALL.includes(t)) { if (t === "chat") CHAT_CUR = null; if (t === "crm" && typeof crmView !== "undefined") crmView = ["cust", "trash"].includes(v) ? v : "inq"; showTab(t); } }
  finally { NAV_QUIET = false; }
});
const TABS_ALL = ["home", "dash", "work", "sales", "bk", "chat", "crm", "settle", "esign", "atm", "shops", "exch", "syn", "rv", "uni", "acc"];
/* ===== 탭 · 앱 스크립트 처음 열 때 불러오기 (admin.html 의 UD_V 에 파일별 버전) =====
   - 파일은 한 번만 붙여요 (같은 파일을 두 번 붙이면 'already declared' 오류가 나요)
   - 한 묶음 안의 파일은 적힌 순서대로 실행돼요 (예전 admin.html 순서와 같게)
   - 새 파일을 이 묶음에 넣으면 admin.html 의 UD_V 에도 버전을 적기 */
const UD_LAZY = (() => {
  const G = {
    seo: ["admin-seo"], payback: ["admin-payback"], i18n: ["admin-i18n"], price: ["admin-price"],
    fill: ["admin-price", "admin-fill"], verify: ["admin-verify", "admin-imgshrink"],
    tr: ["admin-translator"], guide: ["admin-seo", "admin-guide"], brand: ["admin-brand"], udlib: ["admin-udlib"],
    con: ["admin-seo", "admin-console"], crawl: ["admin-crawl", "admin-blog"], blog: ["admin-crawl", "admin-blog"],
    field: ["admin-field"], links: ["vendor/qrcode-generator-1.4.4", "admin-links"], syn: ["admin-syn"],
    uni: ["owner-board", "admin-universe"], esign: ["sigpad", "admin-cgroup", "admin-esign"], cgroup: ["admin-cgroup"], atm: ["admin-atm"], exch: ["admin-exch"], chmig: ["admin-chmig"], featfill: ["admin-featfill"], alt: ["admin-alt"], proposal: ["vendor/qrcode-generator-1.4.4", "admin-proposal"],
    shopsx: ["admin-price", "admin-fill", "admin-verify", "admin-imgshrink", "admin-contract-default", "admin-contract-intro", "admin-cgroup", "admin-contract", "sigpad", "admin-esign", "admin-owner", "admin-zalo", "admin-push", "admin-benefits"]
  };
  const F = {}, D = new Set();   // 파일 → Promise (한 번만) · 다 불러온 파일
  const file = f => F[f] || (F[f] = new Promise((ok, no) => {
    const s = document.createElement("script"); s.async = false;   // 붙인 순서대로 실행
    const v = (window.UD_V || {})[f]; s.src = f + ".js" + (v ? "?v=" + v : "");
    s.onload = () => { D.add(f); ok(); }; s.onerror = () => { delete F[f]; s.remove(); no(new Error(f)); };
    document.head.appendChild(s);
  }));
  const ensure = name => { const l = G[name]; if (!l) return Promise.resolve(); return Promise.all(l.map(file)).then(() => {}); };
  const ready = name => (G[name] || []).every(f => D.has(f));
  return { ensure, ready, G, F };
})();
// 포털 홈의 숫자(검색 유입 · 페이백 · 번역 · 가게 정보 · 검수)를 만드는 스크립트는, 첫 화면이 뜬 뒤 쉴 때 미리 받아 둬요
function udIdlePrefetch() {
  const go = async () => {
    for (const g of ["seo", "payback", "i18n", "fill", "verify"]) { try { await udEnsure(g); } catch (e) { return; } await new Promise(r => setTimeout(r, 50)); }
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#app input, #app textarea, #app select");
    if (TAB === "home" && PORTAL.view === "home" && !typing && !$("layer").innerHTML && !document.querySelector(".overlay")) drawPortal(true);
  };
  setTimeout(() => (window.requestIdleCallback || (f => setTimeout(f, 0)))(go, { timeout: 4000 }), 1500);
}
const udEnsure = n => UD_LAZY.ensure(n).catch(e => { toast("기능을 불러오지 못했어요 · 새로고침해 주세요"); throw e; });
// 업체 편집 화면은 계약서 · 사장님 계정 · 검수 · 가격 기능이 필요해서, 처음 열 때 그것들을 먼저 불러와요
{ const _oe = openEditor; openEditor = function (...a) { if (UD_LAZY.ready("shopsx")) return _oe.apply(this, a); udEnsure("shopsx").then(() => _oe.apply(this, a)).catch(() => {}); }; }
function showTab(t) {
  if (IS_FIELD() && t === "work") t = "sales";   // 현장 영업은 업체 영업만
  if (IS_FIELD() && !FIELD_TABS.includes(t)) t = "home";
  TAB = t;
  document.querySelectorAll("#tabs button, #accBtn").forEach(b => b.classList.toggle("on", b.dataset.tab === (t === "atm" ? "rv" : t)));   // ATM 제보는 후기 탭 안
  document.querySelectorAll("[data-pane]").forEach(p => p.hidden = p.dataset.pane !== t);
  navSync();
  const lazyDraw = (g, fn) => () => { const box = $("tab-" + t); if (box && !box.innerHTML.trim()) box.innerHTML = `<div class="empty">불러오는 중…</div>`; udEnsure(g).then(() => { if (TAB === t) fn(); }).catch(() => {}); };
  if (t === "home" || t === "work" || t === "sales") staleWork();
  if (BG_BUSY && BG_TABS.includes(t)) { const box = $("tab-" + t); if (box && !box.innerHTML.trim()) box.innerHTML = `<div class="empty">불러오는 중…</div>`; BG.then(() => { if (TAB === t) showTab(t); }); drawCounts(); return; }
  ({ home: drawPortal, dash: drawDash, work: drawWork, sales: drawWork, bk: drawBookings, chat: drawChat, crm: drawCrm, settle: drawSettle, shops: drawList, syn: lazyDraw("syn", () => drawSyn()), atm: lazyDraw("atm", () => drawAtm()), esign: lazyDraw("esign", () => drawEsign()), exch: lazyDraw("exch", () => drawExch()), rv: drawReviews, uni: lazyDraw("uni", () => drawUniverse()), acc: drawAccount })[t]();
  drawCounts();
}
// 🏧 ATM 제보 대기 숫자 (탭 숫자 · 파일은 탭을 열 때 불러오고, 숫자만 먼저 가볍게 물어봐요 · 현장 영업 계정 제외 · 표가 없으면 조용히 멈춰요)
async function atmBadge() {
  if (IS_FIELD()) return;
  try { const r = await sb.from("atm_reports").select("id", { count: "exact", head: true }).eq("status", "pending"); window.ATM_N = !r.error && r.count ? r.count : 0; } catch (e) { return; }
  drawCounts(); document.querySelectorAll(".rvseg-atm-n").forEach(x => { x.textContent = window.ATM_N || ""; });
}
// 예약 처리 담당 (universe189 · 칸이 없으면 안 보여요 · 관리자만)
function handlerRow(b) {
  if (IS_FIELD() || !("handler" in b) || typeof ADMINS === "undefined" || !ADMINS.length || typeof who !== "function") return "";
  return `<label class="f"><span>처리 담당</span><select id="eHandler"><option value="">미지정</option>${ADMINS.map(a => `<option value="${esc(a.email)}" ${a.email === b.handler ? "selected" : ""}>${esc(who(a.email))}</option>`).join("")}</select><small class="hint">예약을 처리한 직원</small></label>`;
}
function drawCounts() {
  const n = BOOKINGS.filter(b => b.status === "requested" && !isDirectBk(b)).length;
  $("cntCrm").textContent = "";
  $("cntBk").textContent = n + (typeof cancelReqs === "function" ? cancelReqs().length : 0) || "";   // 확정 전 새 예약 + 취소 요청 → 예약관리
  const r = RVS.filter(x => x.status === "pending").length;
  $("cntRv").textContent = (r + (window.ATM_N || 0)) || "";   // 후기 대기 + ATM 제보 대기
  document.title = (n ? `(${n}) ` : "") + "[관리자] 엉클데이";
  const w = workTodos().reduce((t, x) => t + x[3], 0); $("cntWork").textContent = w || "";
  const c = typeof chatCount === "function" ? chatCount() : 0;
  if (c && !n) document.title = `(💬${c}) [관리자] 엉클데이`;
  if (TAB === "home" && typeof drawPortal === "function" && !document.querySelector(".uni-ov")) { const sig = [n, r, w, c, BOOKINGS.length].join(","); if (sig !== drawCounts._sig) { drawCounts._sig = sig; drawPortal(true); } }
}
window.onShopsChanged = () => { if (TAB !== "shops") showTab(TAB); };

/* ===== 대시보드 ===== */
let dashMonth = null;
// 추정(업체 확인 전) 금액: amount_basis === 'est' (미입점 간편 정산 · universe170) · 입금 확인(정산 완료)이 되면 자동으로 일반 금액
const isEst = b => b.amount_basis === "est";
let VS_ASKED = false;
function monthStats(m, shopId) {
  const inM = BOOKINGS.filter(b => (b.visit_date || "").startsWith(m) && (!shopId || b.shop_id === shopId));
  const done = inM.filter(b => b.status === "visited" || b.status === "settled");
  return {
    all: inM.length,
    active: inM.filter(b => !["cancelled", "rejected"].includes(b.status)).length,
    done: done.length,
    paid: done.reduce((t, b) => t + (+b.paid_amount || 0), 0),
    comm: done.reduce((t, b) => t + (+b.commission || 0), 0),
    unsettled: done.filter(b => b.status === "visited" && !isEst(b)).reduce((t, b) => t + (+b.commission || 0), 0),
    estN: done.filter(isEst).length,
    estPaid: done.filter(isEst).reduce((t, b) => t + (+b.paid_amount || 0), 0),
    estComm: done.filter(isEst).reduce((t, b) => t + (+b.commission || 0), 0),
    noshow: inM.filter(b => b.status === "noshow").length,
    cancel: inM.filter(b => b.status === "cancelled").length
  };
}
function drawDash() {
  dashMonth = dashMonth || vnMonth();
  const need = [dashMonth, vnMonth()].filter(m => !STATS[m]);
  if (need.length) { Promise.all(need.map(m => loadStats(m))).then(() => { if (TAB === "dash") drawDash(); }); }
  if (!DIMS[dashMonth]) loadDims(dashMonth).then(() => { if (TAB === "dash") drawDash(); });
  const today = vnToday();
  const todays = BOOKINGS.filter(b => b.visit_date === today && !["cancelled", "rejected"].includes(b.status));
  const st = monthStats(dashMonth);
  const owed = BOOKINGS.filter(b => b.status === "visited" && !isEst(b)).reduce((t, b) => t + (+b.commission || 0), 0);
  // 가상 수수료(미입점 · 분석용)는 정산 요약과 같은 기준 한 곳(admin-lsettle.js virtData)에서 가져와요 — 실제 · 정산 숫자와 무관해요
  const vsOn = !(typeof IS_FIELD === "function" && IS_FIELD()) && typeof window.lsVirtStat === "function";
  if (vsOn && !VS_ASKED) { VS_ASKED = true; window.lsVirtEnsure().then(() => { if (TAB === "dash") drawDash(); }).catch(() => {}); }
  const vsAll = vsOn ? window.lsVirtStat("") : null, vsM = vsOn ? window.lsVirtStat(dashMonth) : null;
  const vsTxt = v => `${vnd(v.lo)}${v.hi > v.lo ? " ~ " + vnd(v.hi) : ""}`;
  const billed = SETTLES.filter(s => s.status === "billed").reduce((t, s) => t + (+s.total_commission || 0), 0);
  const months = [...new Set([vnMonth(), ...BOOKINGS.map(b => (b.visit_date || "").slice(0, 7)).filter(Boolean)])].sort().reverse();
  const todos = TODO.map(([k, ic, label, f]) => [k, ic, label, BOOKINGS.filter(f).length]);
  const pendRv = RVS.filter(r => r.status === "pending").length;
  // 업체별 이번 달
  const byShop = {};
  BOOKINGS.filter(b => (b.visit_date || "").startsWith(dashMonth)).forEach(b => { (byShop[b.shop_id || "-"] = byShop[b.shop_id || "-"] || []).push(b); });
  (STATS[dashMonth] || []).forEach(r => { if (r.shop_id && r.kind !== "visit" && !byShop[r.shop_id]) byShop[r.shop_id] = []; });
  const rows = Object.entries(byShop).map(([id, arr]) => ({ id, name: arr[0] ? shopName(arr[0]) : shopName({ shop_id: id, shop_name: id }), ...monthStats(dashMonth, id === "-" ? null : id), rate: rateOf(id),
      views: statSum(dashMonth, "view", id), consult: statSum(dashMonth, "consult", id) }))
    .sort((a, b) => b.comm - a.comm || b.active - a.active || b.views - a.views);
  const hasSt = !!STATS[dashMonth];
  const sv = k => hasSt ? statSum(dashMonth, k).toLocaleString() : "…";
  const consultAll = statSum(dashMonth, "consult");
  $("tab-dash").innerHTML = `
    <h2 class="sec">오늘 <small>${dayKo(today)} · 베트남 시간 기준</small></h2>
    <div class="kpis">
      <div class="kpi click ${BOOKINGS.filter(b => b.status === "requested" && !isDirectBk(b)).length ? "alert" : ""}" data-go="requested"><small>새 예약 (업체 확인 전)</small><b>${BOOKINGS.filter(b => b.status === "requested" && !isDirectBk(b)).length}</b><em>눌러서 보기</em></div>
      <div class="kpi"><small>오늘 사이트 방문</small><b>${STATS[vnMonth()] ? statSum(vnMonth(), "hit", undefined, today).toLocaleString() : "…"}회</b><em>방문자 ${STATS[vnMonth()] ? statSum(vnMonth(), "visit", undefined, today).toLocaleString() : "…"}명 · 업체 조회 ${STATS[vnMonth()] ? statSum(vnMonth(), "view", undefined, today).toLocaleString() : "…"}회</em></div>
      <div class="kpi click" data-go="today"><small>오늘 방문 예정</small><b>${todays.length}</b><em>${todays.reduce((t, b) => t + b.people, 0)}명</em></div>
      <div class="kpi money"><small>받을 수수료 (정산서 전)</small><b>${vnd(owed)}</b><em>${krw(owed)}${vsAll && vsAll.n ? ` · 가상 수수료(미입점 · 분석용) ${vsTxt(vsAll)} 별도` : ""}</em></div>
      <div class="kpi money"><small>청구했는데 입금 전</small><b>${vnd(billed)}</b><em>${krw(billed)}</em></div>
      ${(() => { const T = typeof portalTodos === "function" ? portalTodos().flatMap(g => g[1]).filter(x => +x[2] > 0) : [], n = T.reduce((a, x) => a + +x[2], 0);
        return `<div class="kpi click todo-kpi ${n ? "alert" : ""}" data-tab-go-home="1"><small>✅ 오늘 할 일</small><b>${n}건</b><em>${T.length ? `${T.length}가지 일 · ` : "모두 처리했어요 🎉 · "}포털에서 보기 →</em></div>`; })()}
    </div>

    <h2 class="sec">월별 실적 <select class="month-pick" id="dashMonth">${months.map(m => `<option value="${m}" ${m === dashMonth ? "selected" : ""}>${monthKo(m)}</option>`).join("")}</select> <small>방문일 기준</small></h2>
    <div class="kpis">
      <div class="kpi"><small>예약</small><b>${st.active}</b><em>취소 ${st.cancel} · 노쇼 ${st.noshow}</em></div>
      <div class="kpi"><small>방문 완료</small><b>${st.done}</b><em>${st.active ? Math.round(st.done / st.active * 100) : 0}% 방문</em></div>
      <div class="kpi"><small>손님 결제액 합계</small><b>${vnd(st.paid)}</b><em>${krw(st.paid)}${st.estPaid ? ` · 이 중 추정 ${vnd(st.estPaid)}` : ""}</em></div>
      <div class="kpi money"><small>수수료 (확정)</small><b>${vnd(st.comm - st.estComm)}</b><em>${krw(st.comm - st.estComm)}${st.unsettled ? ` · 미정산 ${vnd(st.unsettled)}` : ""}</em></div>
      ${vsM && vsM.n ? `<div class="kpi money" style="opacity:.85"><small>가상 수수료 (미입점 · 분석용)</small><b>${vnd(vsM.lo)}</b><em>${vsM.n}건${vsM.hi > vsM.lo ? ` · 가정 포함 ~ ${vnd(vsM.hi)}` : ""}${vsM.none ? ` · 금액 없음 ${vsM.none}건` : ""} · 정산 · 입금과 무관</em></div>` : vsOn && !vsM && st.estN ? `<div class="kpi money" style="opacity:.6"><small>가상 수수료 (미입점 · 분석용)</small><b>…</b><em>불러오는 중</em></div>` : ""}
    </div>
    <h2 class="sec">사이트 반응 <small>${monthKo(dashMonth)} · 자동 집계 (로봇 제외, 개인정보 없이 숫자만)</small></h2>
    <div class="kpis">
      <div class="kpi"><small>총 방문 수</small><b>${sv("hit")}</b><em>페이지를 연 횟수 (새로고침·재방문 포함)</em></div>
      <div class="kpi"><small>방문자</small><b>${sv("visit")}</b><em>같은 사람은 하루 1명으로 센 합계</em></div>
      <div class="kpi"><small>업체 상세 조회</small><b>${sv("view")}</b><em>업체 페이지를 연 횟수</em></div>
      <div class="kpi"><small>상담하기 클릭</small><b>${sv("consult")}</b><em>카톡 상담 버튼</em></div>
      <div class="kpi"><small>상담 → 예약</small><b>${hasSt && consultAll ? Math.round(st.active / consultAll * 100) + "%" : "-"}</b><em>예약 ${st.active}건 ÷ 상담 클릭</em></div>
    </div>
    <h2 class="sec">방문자 분석 <small>${monthKo(dashMonth)} · 방문자 1명당 하루 1번 · 이름·IP 없이 분류만 저장</small></h2>
    ${DIMS[dashMonth] ? `<div class="dims">
      ${dailyChart(dashMonth)}
      ${dimCard(dashMonth, "src", "어디서 들어왔나요", "링크를 누른 곳이에요. '직접 방문'은 주소를 직접 쳤거나 즐겨찾기·일부 앱에서 열린 경우예요.")}
      ${dimCard(dashMonth, "tz", "지금 어디에 있나요", "휴대폰·PC의 시간대로 봐요. 여행 준비 중(한국)인지, 이미 현지(베트남)인지 알 수 있어요.")}
      ${dimCard(dashMonth, "zone", "나라 · 시간대 자세히", "'그 밖의 나라'를 나라별로 나눠 봐요. 휴대폰·PC 시계의 시간대 기준이라 VPN과 상관없고, IP나 개인 정보는 저장하지 않아요. 11월 12일 이후 방문부터 쌓여요.")}
      ${dimCard(dashMonth, "dev", "어떤 기기로 봤나요")}
      ${dimCard(dashMonth, "lang", "어떤 언어를 쓰나요", "휴대폰·브라우저 기본 언어예요.")}
    </div>` : `<p class="hint">불러오는 중…</p>`}
    <div id="ctyBox"></div>
    <h2 class="sec">업체별 <small>${monthKo(dashMonth)}</small></h2>
    ${rows.length ? `<div class="tscroll"><table class="t"><thead><tr><th>업체</th><th class="num">수수료율</th><th class="num">조회</th><th class="num">상담</th><th class="num">예약</th><th class="num">방문</th><th class="num">결제액</th><th class="num">수수료</th><th class="num">미정산</th><th></th></tr></thead><tbody>
      ${rows.map(r => `<tr class="click" data-shop="${esc(r.id)}"><td><b>${esc(r.name)}</b></td><td class="num">${r.rate ? r.rate + "%" : `<span style="color:var(--danger)">미정</span>`}</td><td class="num">${r.views}</td><td class="num">${r.consult}</td><td class="num">${r.active}</td><td class="num">${r.done}</td><td class="num">${vnd(r.paid)}</td><td class="num"><b>${vnd(r.comm)}</b></td><td class="num">${r.unsettled ? vnd(r.unsettled) : "-"}</td><td class="num">${r.id !== "-" ? `<button class="btn sm" data-rep="${esc(r.id)}">리포트</button>` : ""}</td></tr>`).join("")}
      </tbody><tfoot><tr><td>합계</td><td></td><td class="num">${sv("view")}</td><td class="num">${sv("consult")}</td><td class="num">${st.active}</td><td class="num">${st.done}</td><td class="num">${vnd(st.paid)}</td><td class="num">${vnd(st.comm)}</td><td class="num">${vnd(st.unsettled)}</td><td></td></tr></tfoot></table></div>`
      : `<div class="todo"><div class="empty">이 달에는 예약이 없어요.</div></div>`}
    <p class="hint" style="margin:14px 0 40px">수수료 = 손님이 업체에 낸 금액 × 업체 수수료율. 방문 완료 처리할 때 결제 금액을 넣으면 자동으로 계산돼요.<br>'리포트'는 업체에 보내는 월간 성과 보고서예요 (조회·상담·예약·방문·수수료, 베트남어·영어·한국어).</p>`;
  $("dashMonth").onchange = e => { dashMonth = e.target.value; drawDash(); };
  // ⚡ 답장 · 예약 확정 속도 (universe35 · 실제 기록으로만) — 느린 가게부터
  { const tab = $("tab-dash"); let box = document.getElementById("spdBox");
    if (!box) { box = document.createElement("div"); box.id = "spdBox"; tab.appendChild(box); }
    Promise.all([sb.rpc("chat_speed"), sb.rpc("shop_speed")]).then(([c, s]) => {
      if (c.error || s.error) { box.innerHTML = `<p class="hint" style="margin:0 0 40px">⚡ 답장 · 확정 속도를 보려면 supabase/universe35.sql 을 실행해 주세요.</p>`; return; }
      const mm = m => m == null ? "-" : m < 1 ? "1분 미만" : m < 60 ? `${m}분` : m < 1440 ? `${(m / 60).toFixed(1)}시간` : `${(m / 1440).toFixed(1)}일`;
      const rows = Object.entries(s.data || {}).map(([id, v]) => ({ id, v, n: (shops.find(x => x.id === id) || {}).name })).sort((a, b) => b.v.min - a.v.min);
      const cd = c.data || {};
      box.innerHTML = `<h2 class="sec">⚡ 답장 · 예약 확정 속도 <small>실제 기록 · 가운데 값</small></h2>
        <p class="hint">💬 채팅 첫 답장 (최근 30일): <b>${mm(cd.min)}</b> · ${cd.n || 0}건 ${cd.n >= 10 ? "— 손님 채팅창에 이 숫자가 보여요" : "— 10건이 넘으면 손님 채팅창에 보여요"} (자동 인사는 빼고 셌어요)</p>
        ${rows.length ? `<div class="tscroll"><table class="t"><thead><tr><th>업체</th><th class="num">요청 → 확정</th><th class="num">건수</th><th></th></tr></thead><tbody>
          ${rows.map(r => `<tr><td><b>${esc(r.n ? (r.n.ko || r.n.en) : r.id)}</b></td><td class="num">${mm(+r.v.min)}</td><td class="num">${r.v.n}</td><td>${r.v.min > 180 ? `<span class="err-text">느려요 — 사장님께 알림 확인 부탁</span>` : r.v.min <= 60 ? "손님 화면에 '⚡ 보통 N분 안에 확정' 표시" : r.v.min <= 720 ? "손님 화면에 '⚡ 보통 N시간 안에 확정' 표시" : ""}</td></tr>`).join("")}
        </tbody></table></div>` : `<div class="todo"><div class="empty">아직 확정 기록이 3건 넘는 업체가 없어요 (최근 120일).</div></div>`}
        <p class="hint" style="margin:10px 0 40px">12시간보다 오래 걸리는 업체는 손님 화면에 숫자를 보여 주지 않아요.</p>`;
    }).catch(() => {});
  }

  // 🌍 채팅 문의 나라별 (연락처 국가번호 → 브라우저 언어 → 기기 시간대 순으로 추정)
  { const tab = $("tab-dash"); let box = document.getElementById("ctyBox");
    if (!box) { box = document.createElement("div"); box.id = "ctyBox"; tab.appendChild(box); }
    drawCty(box);
  }

  $("tab-dash").querySelectorAll("[data-todo]").forEach(r => r.onclick = () => { if (r.classList.contains("zero")) return; goTodo(r.dataset.todo); });
  $("tab-dash").querySelectorAll("[data-wtodo]").forEach(r => r.onclick = () => { if (r.classList.contains("zero")) return; const t = workTodos().find(x => x[0] === r.dataset.wtodo); if (t) t[4](); });
  $("tab-dash").querySelectorAll("[data-tab-go-home]").forEach(r => r.onclick = () => { PORTAL.view = "home"; try { sessionStorage.setItem("ptView", "home"); } catch (e) {} PORTAL.todoUntil = Date.now() + 5000; showTab("home"); portalTodoScroll(); });   // 마지막에 보던 앱이 아니라 포털 첫 화면의 오늘 할 일로
  $("tab-dash").querySelectorAll("[data-tab-go]").forEach(r => r.onclick = () => { if (!r.classList.contains("zero")) showTab(r.dataset.tabGo); });
  $("tab-dash").querySelectorAll("[data-go]").forEach(r => r.onclick = () => {
    if (r.dataset.go !== "today") { bkF = { ...BKF0 }; bkView = "list"; return showTab("bk"); }
    bkF = { ...BKF0, from: today, to: today }; bkView = "list"; showTab("bk"); });
  $("tab-dash").querySelectorAll("[data-rep]").forEach(b => b.onclick = e => { e.stopPropagation(); shopReport(b.dataset.rep, dashMonth); });
  $("tab-dash").querySelectorAll("[data-shop]").forEach(r => r.onclick = () => { bkF = { ...BKF0, st: "all", col: r.dataset.shop === "-" ? {} : { shop: [r.dataset.shop] }, from: dashMonth + "-01", to: dashMonth + "-31" }; showTab("bk"); });
}

/* ===== 예약 목록 ===== */
const BKF0 = { st: "all", q: "", from: "", to: "", todo: "", col: {}, chip: "", sort: "", inclX: false };   // chip: 위 상태 칩 · col: 표 첫 줄에서 고른 값 (바꿀 때는 새 객체로)
let bkF = { ...BKF0 };
// 정산 화면에서 넘어올 때 쓰는 조건 (bkF.st)
const ST_GROUPS = [["all", "전체", () => true], ["confirmed", "확정", b => b.status === "confirmed"],
  ["visited", "방문완료·정산 전", b => b.status === "visited"], ["settled", "정산완료", b => b.status === "settled"],
  ["closed", "확정 후 취소", b => b.status === "cancelled"], ["noshow", "노쇼", b => b.status === "noshow"]];
// 목록은 admin-resv.js 의 drawResv (확정 전 손님 + 모든 예약 한 표)
function drawBookings() {
  if (typeof drawMonth === "function" && bkView === "month") return drawMonth($("tab-bk"));
  if (typeof drawRegion === "function" && bkView === "region") return drawRegion($("tab-bk"));
  return drawResv($("tab-bk"));
}
const TOLD = new Set();   // 손님 안내 기록이 있는 예약 (이벤트에서)
const TOLD_AT = {};       // 예약 id → 가장 나중에 확정 안내를 보낸 시각 (확정 뒤에 바뀐 예약인지 가릴 때)
// 확정 안내를 보낸 뒤에 날짜 · 시간 · 인원이 바뀌었으면 아직 안 알린 것으로 봐요 (변경 확정 안내를 다시 보내야 해요)
const toldNow = b => (b._custTold || TOLD.has(b.id)) && !(typeof wasChanged === "function" && wasChanged(b) && typeof FLAGS === "object" && Date.parse(FLAGS[b.id].ch) > (TOLD_AT[b.id] || 0));
const FOLLOWED = new Set();   // 방문 뒤 안부(별점) 메시지를 보낸 예약
const KAKAO = new Set();      // 손님이 '카톡으로 확정 받기'를 누른 예약 (채널 채팅방이 있을 가능성)
const phoneOf = b => { const c = String(b.contact || ""); if (/[a-z]/i.test(c.replace(/^(tel|phone|전화)[:：]?/i, ""))) return ""; const n = c.replace(/[^\d+]/g, ""); return n.replace("+", "").length >= 9 ? n : ""; };
// 방문 시간이 지났는데(3일 안) 손님 방문 확인이나 후기가 없고, 안부 메시지도 아직 안 보낸 예약
// 일정이 바뀐 뒤 손님 방문 확인(옛 일정의 것)은 쓰지 않아요 (staleVisit · admin-resv.js)
const cva = b => b.customer_visit_at && !(typeof staleVisit === "function" && staleVisit(b)) ? b.customer_visit_at : null;
const visitEnd = b => b.visit_date && b.visit_time ? Date.parse(`${b.visit_date}T${b.visit_time}:00+07:00`) + (b.menu_min || 60) * 60000 : null;
const needFollow = b => { const e = visitEnd(b); return !!e && ["confirmed", "visited"].includes(b.status) && Date.now() > e && Date.now() - e < 3 * 86400e3
  && !FOLLOWED.has(b.id) && !(b.customer_visit_at && RVS.some(r => r.booking_id === b.id)); };
function marks(b) {
  const rv = RVS.some(r => r.booking_id === b.id);
  const m = [["📨", b.sent_to_shop_at, "업체에 알림"], ["🏪", b.shop_replied_at, "업체가 링크로 답함"], ["📣", TOLD.has(b.id), "손님에게 안내"], ["🙋", cva(b), "손님 방문 확인"], ["⭐", rv, "후기"], ["💬", KAKAO.has(b.id), "손님이 '카톡으로 확정 받기' 누름"]];
  return `<span class="marks">${m.map(([i, on, t]) => `<i class="${on ? "on" : ""}" title="${t}${on && typeof on === "string" ? " " + dt(on) : ""}">${i}</i>`).join("")}</span>`;
}
async function loadTold() {
  // "확정 안내"를 보낸 예약만 (시간 변경 안내는 확정 안내가 아니에요)
  // 필요한 칸만 (안내 문구 본문은 안 받음) · 기간은 지금 화면에 있는 예약 중 가장 오래된 접수일부터 (그 전에는 흔적이 없어요)
  const made = BOOKINGS.concat(TEST_BK).map(b => Date.parse(b.created_at)).filter(Boolean);
  let q = sb.from("booking_events").select("booking_id,at,action,detail->>status").in("action", ["sent_to_customer", "sent_followup", "customer_kakao"]);
  if (made.length) q = q.gte("at", new Date(made.reduce((m, t) => Math.min(m, t)) - 86400e3).toISOString());
  const r = await q;
  if (!r.error) { TOLD.clear(); FOLLOWED.clear(); KAKAO.clear(); Object.keys(TOLD_AT).forEach(k => delete TOLD_AT[k]); r.data.forEach(x => { if (x.action === "sent_followup") { FOLLOWED.add(x.booking_id); return; } if (x.action === "customer_kakao") { KAKAO.add(x.booking_id); return; } if (!x.status || x.status === "confirmed") { TOLD.add(x.booking_id); const t = Date.parse(x.at); if (t && t > (TOLD_AT[x.booking_id] || 0)) TOLD_AT[x.booking_id] = t; } }); }
  BOOKINGS.forEach(b => b._custTold = TOLD.has(b.id));
}
function exportBookings(list) {
  const H = [["code", "예약번호"], ["created_at", "접수시각"], ["source", "경로"], ["status", "상태"], ["visit_date", "방문일"], ["visit_time", "시간"], ["shop", "업체"], ["menu_name", "메뉴"], ["people", "인원"],
    ["customer_name", "손님"], ["contact", "연락처"], ["list_price", "예상금액"], ["paid_amount", "결제금액"], ["commission_rate", "수수료율"], ["commission", "수수료"],
    ["sent_to_shop_at", "업체알림"], ["shop_replied_at", "업체답변"], ["customer_visit_at", "손님방문확인"], ["admin_memo", "메모"]];
  const rows = list.map(b => H.map(([k]) => k === "shop" ? shopName(b) : k === "status" ? ST_SHORT[b.status] : k === "source" ? SRC[b.source] || b.source : b[k] ?? "").map(csvCell).join(","));
  saveFile(`엉클데이_예약_${vnToday()}.csv`, "﻿" + H.map(h => h[1]).join(",") + "\r\n" + rows.join("\r\n") + "\r\n");
}

/* ===== 업체·손님에게 보낼 메시지 ===== */
function shopMsg(b, l) {
  if (typeof shopConfirmMsg === "function" && needTell(b)) return shopConfirmMsg(b, l);
  const s = shopById(b.shop_id);
  const m = s && (s.menu || []).find(x => x.name.ko === b.menu_name);
  const mn = m ? (m.name[l] || m.name.en || m.name.ko) : b.menu_name;
  const link = shUrl(b, l);
  const d = b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-";
  const nat = { ko: { ko: "한국", en: "Korea", vi: "Hàn Quốc" }, en: { ko: "영어권", en: "English", vi: "nói tiếng Anh" }, vi: { ko: "베트남", en: "Vietnam", vi: "Việt Nam" } }[b.lang] || {};
  const ch = b.change_count && b.status === "requested";
  if (l === "vi") return `[Uncle Day] ${ch ? `🔁 ĐỔI GIỜ (lần ${b.change_count}) – vui lòng xác nhận giờ MỚI` : "Đặt lịch mới"} · ${b.code}
📅 ${d} lúc ${b.visit_time || "-"}
${BKI.lines(b, s, "vi").map(x => "💆 " + x).join("\n")}
👤 Khách: ${b.customer_name}${nat.vi ? ` (${nat.vi})` : ""}${b.note ? `\n📝 Ghi chú: ${b.note}` : ""}${b.list_price ? `\n💰 Giá dự kiến: ${vnd(b.list_price)}` : ""}${b.promo ? `\n🎁 Ưu đãi: ${pmTxt(b.promo, "vi")}` : ""}

👉 Vui lòng bấm link để NHẬN hoặc TỪ CHỐI lịch:
${link}
Sau khi khách đến, mở lại link này và nhập số tiền khách đã thanh toán. Cảm ơn!`;
  if (l === "en") return `[Uncle Day] ${ch ? `🔁 TIME CHANGED (#${b.change_count}) – please confirm the NEW time` : "New booking"} · ${b.code}
📅 ${d} at ${b.visit_time || "-"}
${BKI.lines(b, s, "en").map(x => "💆 " + x).join("\n")}
👤 Guest: ${b.customer_name}${nat.en ? ` (${nat.en})` : ""}${b.note ? `\n📝 Notes: ${b.note}` : ""}${b.list_price ? `\n💰 Estimated: ${vnd(b.list_price)}` : ""}${b.promo ? `\n🎁 Deal: ${pmTxt(b.promo, "en")}` : ""}

👉 Please tap to ACCEPT or DECLINE:
${link}
After the guest visits, open the link again and enter the amount paid. Thank you!`;
  return `[엉클데이] ${ch ? `🔁 시간 변경 (${b.change_count}번째) – 새 시간 확인 부탁드려요` : "새 예약"} · ${b.code}
📅 ${dayKo(b.visit_date)} ${b.visit_time || ""}
${BKI.lines(b, s, "ko").map(x => "💆 " + x).join("\n")}
👤 손님: ${b.customer_name}${b.note ? `\n📝 요청: ${b.note}` : ""}${b.list_price ? `\n💰 예상 금액: ${vnd(b.list_price)}` : ""}${b.promo ? `\n🎁 할인 이벤트: ${pmTxt(b.promo, "ko")}` : ""}

👉 아래 링크에서 수락/불가를 눌러 주세요:
${link}
손님이 다녀간 뒤 같은 링크에서 결제 금액을 넣어 주세요. 감사합니다!`;
}
function followMsg(b) {
  const l = ["ko", "en", "vi"].includes(b.lang) ? b.lang : "ko", link = bkLink(b, "review", l), nm = b.customer_name || "", sn = shopName(b);
  if (l === "en") return `[Uncle Day] Hi ${nm}, how was ${sn}? 😊\nCould you tap a star on your voucher? Even one tap really helps the next guests.\n⭐ ${link}\nIf anything was uncomfortable, just tell us here.`;
  if (l === "vi") return `[Uncle Day] Chào ${nm}, buổi hôm nay ở ${sn} thế nào? 😊\nBạn bấm giúp một ngôi sao trong phiếu đặt lịch nhé. Chỉ một lần bấm cũng giúp ích cho khách sau.\n⭐ ${link}\nNếu có gì chưa hài lòng, cứ nhắn cho chúng tôi tại đây.`;
  return `[엉클데이] ${nm}님, ${sn} 잘 다녀오셨나요? 😊\n오늘 어떠셨는지 예약확인증에서 별 한 번만 눌러 주세요. 다음 손님들께 큰 도움이 돼요.\n⭐ ${link}\n불편했던 점이 있으면 이 채팅으로 편하게 말씀해 주세요.`;
}
// 링크 미리보기 이미지가 상황마다 다르게 보이는 입구 주소 (한국어 안내만 · 열쇠는 # 뒤라 서버로 안 가요 · 영어 · 베트남어는 기본 이미지)
function bkLink(b, kind, l) {
  return kind && (l || "ko") === "ko" ? siteUrl("booking-" + kind + ".html#" + b.customer_token) : bkUrl(b, l);
}
// 예약확인증 주소: 안내 언어를 ?lang= 으로 붙여요 (# 뒤 열쇠는 그대로 · 한국어는 기본이라 안 붙임 · 손님이 확인증에서 직접 고른 언어가 있으면 그게 우선)
function bkUrl(b, l) {
  const g = b.lang && b.lang !== "ko" ? b.lang : l && l !== "ko" ? l : "";
  return siteUrl("booking.html?v=2" + (g && /^[A-Za-z-]+$/.test(g) ? "&lang=" + g : "") + "#" + b.customer_token);
}
// 업체 화면 주소: 업체에 보내는 문구 언어를 ?lang= 으로 (업체가 직접 고른 언어가 있으면 그게 우선)
function shUrl(b, l) { return siteUrl("partner.html?v=2" + (["ko", "en", "vi"].includes(l) ? "&lang=" + l : "") + "#" + b.shop_token); }
function custMsg(b) {
  let link = bkUrl(b);
  const s = shopById(b.shop_id);
  const l = ["ko", "en", "vi"].includes(b.lang) ? b.lang : b.lang ? "en" : "ko";   // 언어가 비어 있으면 한국어 (DB 변경 안내와 같게)
  const LC = b.loc && typeof b.loc === "object" ? b.loc : {};   // 📍 이 예약만 바꾼 방문 장소
  const sn = LC.name || (s ? (s.name[l] || s.name.en || s.name.ko) : b.shop_name);
  const ad = LC.address || (s && s.address ? (s.address[l] || s.address.en || s.address.ko || "") : "");
  const d = b.visit_date ? (l === "ko" ? dayKo(b.visit_date) : b.visit_date.split("-").reverse().join("/")) : "-";
  const T = {
    ko: { ok: "예약이 확정됐어요 ✅", req: "예약 요청을 받았어요. 업체에 확인하고 다시 연락드릴게요.", no: "요청하신 시간은 업체 사정으로 예약이 어려워요 🙏 다른 시간이나 비슷한 업체를 안내해 드릴게요.",
      code: "예약번호", shop: "업체", at: "일시", menu: "메뉴", later: "현장 상담 후 정해요", ppl: n => n + "명", vo: "예약확인증", tail: "도착하면 예약확인증을 업체에 보여 주고 📍 체크인을 눌러 주세요. 결제는 업체에서 직접 하시면 돼요.",
      res: "요청하신 시간은 업체 사정으로 어려워요 🙏 아래 시간 중 괜찮은 시간이 있을까요?", resTail: "예약확인증 링크에서 원하는 시간을 누르시거나, 이 채팅으로 답해 주세요. 다른 시간이 좋으면 편하게 말씀해 주세요.", was: "요청하신 시간",
      say: "방문하셔서 직원에게 예약자명 '엉클데이'라고 말씀해 주시면 됩니다.", chg: "예약 변경이 확정됐어요 ✅", chgLine: "변경된 시간으로 확정됐어요.", chgAt: "변경된 일시" },
    en: { ok: "Your booking is confirmed ✅", req: "We received your request and are checking with the shop.", no: "Sorry, the shop can't take that time 🙏 We'll suggest another time or a similar shop.",
      code: "Booking no.", shop: "Shop", at: "Date", menu: "Service", later: "To be decided at the shop", ppl: n => n + (n > 1 ? " guests" : " guest"), vo: "Voucher", tail: "When you arrive, show the voucher and tap 📍 Check in. You pay the shop directly.",
      res: "Sorry, the shop can't take the time you asked for 🙏 Would one of these times work?", resTail: "Tap the time you want on your voucher link, or reply here. If another time suits you better, just let us know.", was: "Your requested time",
      say: "When you arrive, please tell the staff the booking name is “엉클데이”.", chg: "Your booking change is confirmed ✅", chgLine: "Your booking is now confirmed with the new details below.", chgAt: "New date" },
    vi: { ok: "Lịch hẹn đã được xác nhận ✅", req: "Chúng tôi đã nhận yêu cầu và đang kiểm tra với cơ sở.", no: "Xin lỗi, cơ sở không nhận được khung giờ này 🙏 Chúng tôi sẽ đề xuất giờ khác.",
      code: "Mã đặt lịch", shop: "Cơ sở", at: "Thời gian", menu: "Dịch vụ", later: "Quyết định khi đến cơ sở", ppl: n => n + " người", vo: "Phiếu đặt lịch", tail: "Khi đến, đưa phiếu cho cơ sở và bấm 📍 Check-in. Thanh toán trực tiếp tại cơ sở.",
      res: "Xin lỗi, cơ sở không nhận được giờ bạn chọn 🙏 Bạn có thể đến vào một trong các giờ sau không?", resTail: "Bấm chọn giờ trong phiếu đặt lịch hoặc trả lời tại đây. Nếu muốn giờ khác, cứ nhắn cho chúng tôi.", was: "Giờ bạn đã chọn",
      say: "Khi đến, vui lòng nói với nhân viên tên đặt lịch là “엉클데이”.", chg: "Lịch hẹn mới đã được xác nhận ✅", chgLine: "Lịch của bạn đã được xác nhận theo thông tin mới dưới đây.", chgAt: "Thời gian mới" }
  }[l];
  const changed = b.status === "confirmed" && typeof wasChanged === "function" && wasChanged(b);   // 확정한 뒤에 날짜 · 시간 · 인원을 바꾼 예약
  // 상황별 미리보기 이미지 (한국어 안내만 · 영어 · 베트남어는 기본 이미지): 변경 확정 · 시간 변경 안내 · 예약 확정 · 예약 접수
  const kindOf = changed ? "changed" : b.status === "reschedule" ? "offer" : b.status === "confirmed" ? "confirmed" : ["requested", "shop_ok"].includes(b.status) ? "requested" : "";
  if (kindOf) link = bkLink(b, kindOf, l);
  const head = changed ? `${T.chg}\n${T.chgLine}` : b.status === "confirmed" ? T.ok : b.status === "rejected" ? T.no : T.req;
  const fd = x => x ? (l === "ko" ? dayKo(x) : x.split("-").reverse().join("/")) : "-";
  if (b.status === "reschedule") return `[Uncle Day] ${T.res}
${T.code}: ${b.code} · ${sn}
${T.was}: ${d} ${b.visit_time || ""}

${(b.offer_times || []).map((o, i) => `${i + 1}) ${fd(o.date)} ${o.time}`).join("\n")}

${T.vo}: ${link}
${T.resTail}`;
  return `[Uncle Day] ${head}
${T.code}: ${b.code}
${T.shop}: ${sn}${ad ? `\n📍 ${ad}` : ""}${/^https:\/\//i.test(LC.map || "") ? `\n🗺 ${LC.map}` : ""}
${changed ? T.chgAt : T.at}: ${d} ${b.visit_time || ""}
${T.menu}: ${BKI.multi(b) ? "\n" + BKI.rows(b).map(x => `• ${BKI.nm(x.name, s, l, x.names)} · ${T.ppl(x.qty)}`).join("\n") : `${b.menu_name ? BKI.nm(b.menu_name, s, l) : T.later} · ${T.ppl(b.people)}`}
${T.vo}: ${link}
${b.status === "confirmed" ? T.say + "\n" : ""}${b.status === "confirmed" ? T.tail : ""}`.trim();
}
const zaloLink = v => { const d = String(v || "").replace(/[^\d]/g, ""); return /^https?:/.test(v || "") ? v : d ? `https://zalo.me/${d.startsWith("84") ? "0" + d.slice(2) : d}` : ""; };

/* ===== 예약 상세 ===== */
async function openBooking(id) {
  let b = BOOKINGS.find(x => x.id === id) || TEST_BK.find(x => x.id === id); if (!b) return;
  if (b.shop_id) { try { await hydrateShop(b.shop_id); } catch (e) { console.warn(e); } }   // 이 업체의 메뉴 · 연락 정보만 먼저 받아요
  let evs = [];
  const pv = PRIV[b.shop_id] || { contract: {} };
  const ct = pv.contract || {};
  let msgLang = ct.msgLang || "vi";
  const shop = shopById(b.shop_id);
  $("layer").innerHTML = `<div class="overlay" id="ov"><div class="panel" role="dialog" aria-label="예약 상세">
    <div class="panel-head"><h2><span class="bk-code">${esc(b.code)}</span> · ${esc(b.customer_name || "")}${typeof custTag === "function" ? custTag(b.customer_id) : ""}</h2><span id="pSt"></span><button class="btn" id="pCancel">닫기</button></div>
    <div class="panel-body">
      <div class="box next-box" id="nextBox"></div>
      <div class="box" id="bkWish" hidden></div>
      <div class="box"><h3>진행 상태</h3>
        <div class="btn-row" id="stBtns"></div>
        <div class="btn-row" style="margin-top:8px"><button type="button" class="btn sm" id="testBtn"></button> <button type="button" class="btn sm" id="againBtn" hidden>↻ 이 손님으로 새 예약</button></div>
        <div class="calc">
          <label class="f"><span>손님이 업체에 낸 금액 (₫)</span><input id="paid" inputmode="numeric" placeholder="${b.list_price ? Number(b.list_price).toLocaleString("en-US") : "0"}"></label>
          <label class="f"><span>수수료율 (%) <em id="rateSrc" class="rate-src" hidden></em></span><input id="rate" type="number" min="0" max="100" step="0.5"></label>
          <div class="f"><span>수수료</span><div class="out" id="commOut"></div></div>
        </div>
        <div class="btn-row"><button class="btn sm" id="saveAmt">금액 저장</button><span class="hint" id="amtHint"></span></div>
      </div>

      <div class="box"><h3>🔗 연결 흔적 <small>엉클데이가 연결한 손님이라는 근거</small></h3><div class="trace" id="trace"></div></div>
      <div class="box" id="bkVn" hidden><h3>📒 시술 기록 <small>가게가 남긴 메모 · 손님용은 손님 예약확인증에 보여요</small></h3><div id="bkVnIn"></div></div>
      <div class="box" id="bkSv" hidden><h3>📋 방문 전 질문 <small>건강 정보 — 이 시술에만 · 방문 30일 뒤 자동 삭제</small></h3><div id="bkSvIn"></div></div>

      <div class="two">
        <div class="box" id="shopBox"><h3>🏪 업체에 알리기</h3>
          <div class="hint">${esc(shop ? shop.name.ko : b.shop_name || "")}${ct.person ? " · " + esc(ct.person) : ""}${ct.phone ? " · " + esc(ct.phone) : ""}${!(typeof UDCT !== "undefined" ? UDCT.hasAny(ct) : (ct.phone || ct.zalo || ct.kakao)) ? ` · <span style="color:var(--danger)">업체 연락처가 없어요 (업체 수정 → 계약·정산)</span>` : ""}</div>
          <div class="btn-row">${[["vi", "베트남어"], ["en", "영어"], ["ko", "한국어"]].map(([k, n]) => `<button class="btn sm ${k === msgLang ? "main" : ""}" data-ml="${k}">${n}</button>`).join("")}</div>
          <pre class="msg-prev" id="shopMsg"></pre>
          <div class="btn-row">
            <button class="btn main" id="copyShop">📋 메시지 복사</button>
            ${typeof shopOpenBtns === "function" ? shopOpenBtns(ct) : ""}
            <a class="btn sm" href="partner.html#${esc(b.shop_token)}" target="_blank" rel="noopener">업체 화면 미리보기</a>
          </div>
          <div class="btn-row" id="toldRow" hidden><button class="btn sm" id="toldShop">✔ 업체 알림 완료로 기록</button><span class="hint" id="toldAt"></span></div>
          <div class="hint">업체는 링크에서 로그인 없이 <b>수락 / 불가 / 방문 완료(+금액)</b>만 눌러요. 누르면 시간과 함께 아래 기록에 남아요.</div>
        </div>
        <div class="box cust-box" id="custBox"><h3>🙋 손님에게 안내</h3>
          <div class="cb-ct"><span class="cb-ctx">${b.contact ? (typeof ctHtml === "function" && ctHtml(b.contact)) || `📞 ${esc(b.contact)}` : "📞 연락처 없음"}${b.marketing_ok ? " · ✅ 안내 동의" : ""}</span><label class="gl-inl" title="안내 언어 · 손님 안내 문구와 예약확인증 언어">🌐 <select id="glSel" aria-label="안내 언어">${Object.entries(LANG_KO).map(([k, v]) => `<option value="${k}" ${k === (b.lang || "ko") ? "selected" : ""}>${v}</option>`).join("")}</select></label>${b.customer_id && typeof openCustomer === "function" ? `<button type="button" class="btn sm cb-card" id="toCust">👤 손님 카드 보기</button>` : ""}</div>
          ${b.coupon_code ? `<div class="warn" style="margin:6px 0">🎟 손님이 쿠폰 코드 <b>${esc(b.coupon_code)}</b>를 적었어요 → 고객 탭 쿠폰 목록에서 확인하고 <b>사용 처리</b>해 주세요</div>` : ""}
          <div class="gl-row" id="glRow"><span class="hint" id="glNote" aria-live="polite"></span><button type="button" class="btn sm" id="glUse" hidden></button></div>
          <div class="warn" id="custWarn" role="status" hidden style="margin:0">⚠️ 메뉴가 비어 있어요 · 안내 글에 '현장 상담 후 정해요'로 나가요. 메뉴를 먼저 채우면 더 정확해요.</div>
          <pre class="msg-prev" id="custMsg"></pre>
          <div class="cb-btns">
            <button class="btn main" id="copyCust">📋 안내 메시지 복사 (보낸 걸로 기록)</button>
            <button class="btn sm" id="copyVo">예약확인증 링크만 복사</button>
            <a class="btn sm" id="viewVo" href="${esc(bkUrl(b))}" target="_blank" rel="noopener">예약확인증 보기</a>
          </div>
        </div>
        ${typeof vcLine === "function" && vcLine(b) ? `<div class="box" id="vcBox"><h3>🙋 방문 확인</h3>${vcLine(b)}</div>` : ""}
      </div>

      <div class="box"><h3>예약 정보</h3>
        <div class="three bk-info">
          ${handlerRow(b)}
          <label class="f"><span>업체</span><select id="eShop" data-ss>${shops.map(s => `<option value="${esc(s.id)}" ${s.id === b.shop_id ? "selected" : ""}>${esc(s.name.ko)}</option>`).join("")}${!shop ? `<option value="" selected>${esc(b.shop_name || "(없음)")}</option>` : ""}</select></label>
          <label class="f"><span>인원</span><input id="ePeople" type="number" min="1" max="30" value="${b.people}"></label>
        </div>
        <div class="bk-info1"><label class="f" id="eMenuTypedL"><span>예약 때 입력한 메뉴</span><input id="eMenu" list="eMenuList" value="${esc(b.menu_name || "")}"><datalist id="eMenuList"></datalist><small class="hint">고객 기록에서 온 글 · 직접 고칠 수 있어요</small></label></div>
        <div class="bk-info1"><label class="f" id="eMenuPickL"><span>사이트 메뉴에서 고르기</span><select id="eMenuPick" aria-label="사이트 메뉴 목록에서 고르기"></select><small class="hint">고르면 위 메뉴 · 시간 · 금액이 바뀌어요</small><small id="eMenuHint" class="hint" style="display:block"></small></label></div>
        <div id="eItems"></div>
        <details class="loc-box" ${b.loc && (b.loc.address || b.loc.map || b.loc.name) ? "open" : ""}><summary>📍 실제 방문 장소 바꾸기 <small>(이 예약만 · 예약확인증에 이 주소와 지도가 나가요)</small></summary>
          <div class="three"><label class="f"><span>장소 이름 (선택)</span><input id="eLocName" maxlength="80" value="${esc((b.loc || {}).name || "")}" placeholder="예: 웰 스파 2호점"></label>
            <label class="f"><span>주소</span><input id="eLocAddr" maxlength="200" value="${esc((b.loc || {}).address || "")}"></label>
            <label class="f"><span>구글 지도 링크 (https://…)</span><input id="eLocMap" maxlength="500" inputmode="url" value="${esc((b.loc || {}).map || "")}"></label></div>
          <p class="hint">비우고 저장하면 업체에 등록된 주소 · 지도로 돌아가요. 저장한 뒤 [안내 메시지 복사]로 손님에게 새 장소를 알려 주세요 (자동으로 가지 않아요).</p></details>
        <div class="three">
          <label class="f"><span>방문일</span><input id="eDate" type="date" value="${esc(b.visit_date || "")}"></label>
          <label class="f"><span>시간</span><input id="eTime" type="time" value="${esc(b.visit_time || "")}"></label>
          <label class="f"><span>예상 금액 (₫)</span><input id="eList" inputmode="numeric" value="${b.list_price ?? ""}"></label>
        </div>
        ${ctFields("e", b.contact)}
        <div class="three">
          <label class="f"><span>손님 이름</span><input id="eName" value="${esc(b.customer_name || "")}"></label>
          <label class="f"><span>손님 언어 · 경로</span><div style="display:flex;gap:6px"><select id="eLang">${Object.entries(LANG_KO).map(([k, n]) => `<option value="${k}" ${k === b.lang ? "selected" : ""}>${n}</option>`).join("")}</select><select id="eSrc">${Object.entries(SRC).map(([k, n]) => `<option value="${k}" ${k === b.source ? "selected" : ""}>${n}</option>`).join("")}</select></div></label>
        </div>
        <label class="f"><span>손님 요청사항 (업체에도 보여요)</span><textarea id="eNote">${esc(b.note || "")}</textarea></label>
        <label class="f"><span>관리자 메모 (우리만 봐요)</span><textarea id="eMemo">${esc(b.admin_memo || "")}</textarea></label>
        <div class="btn-row"><button class="btn main" id="saveInfo">정보 저장</button></div>
      </div>

      <div class="box"><h3>기록 <small>누가 언제 무엇을 했는지 — 지울 수 없어요</small></h3>
        <div style="display:flex;gap:8px"><input id="memoIn" placeholder="통화·메시지 내용 등을 남겨요 (예: 업체 매니저와 통화, 14시 확정)" style="flex:1;min-width:0;padding:9px 11px;border:1px solid var(--line);border-radius:9px"><button class="btn" id="memoAdd">남기기</button></div>
        <ul class="tl" id="tl"><li>불러오는 중…</li></ul>
      </div>
    </div></div></div>`;
  const behind = () => { if (TAB === "bk") drawBookings(); else if (TAB === "dash") drawDash(); else if (TAB === "crm") drawCrm(); drawCounts(); };
  const close = () => { $("layer").innerHTML = ""; behind(); };
  $("pCancel").onclick = close;
  $("ov").onclick = e => { if (e.target.id === "ov") close(); };

  let PICKED = null;   // 목록에서 고른 메뉴 (같은 이름에 시간 · 가격이 다른 메뉴가 있어서 객체째 기억해요)
  const fillMenus = () => { PICKED = null; const sid = $("eShop").value; if (isLiteShop(sid)) { hydrateShop(sid).then(fillMenus).catch(() => {}); return; } const s = shopById(sid); $("eMenuList").innerHTML = s ? s.menu.map(m => `<option value="${esc(m.name.ko)}">`).join("") : ""; const pk = $("eMenuPick"); pk.hidden = !s || !s.menu.length; pk.innerHTML = `<option value="">목록에서 메뉴 고르기</option>` + (s ? s.menu.map((m, i) => `<option value="${i}">${esc(m.name.ko)}${+m.min > 0 ? " · " + (+m.min) + "분" : ""} · ${m.price ? vnd(m.price) : "가격 상담"}</option>`).join("") : ""); const cur0 = s ? s.menu.findIndex(m => m.name.ko === (b.menu_name || "") && (+m.min || 0) === (+b.menu_min || 0) && (m.price || null) === (b.unit_price || null)) : -1; if (cur0 >= 0) pk.value = String(cur0);   // 지금 예약의 메뉴(시간 · 가격까지 같은 것)를 골라 둔 채로 보여 줘요
  const hint = () => { const m = s && pk.value !== "" ? s.menu[+pk.value] : null; $("eMenuHint").textContent = m ? `선택됨: ${m.name.ko}${+m.min > 0 ? " · " + (+m.min) + "분" : ""} · ${m.price ? vnd(m.price) : "가격 상담"} → [정보 저장]을 누르면 시간 · 금액이 바뀌어요` : ""; };
  pk.onchange = () => { const m = s && s.menu[+pk.value]; if (m) { $("eMenu").value = m.name.ko; PICKED = m; } hint(); }; $("eMenu").oninput = () => { if (PICKED && PICKED.name.ko !== $("eMenu").value.trim()) { PICKED = null; pk.value = ""; hint(); } }; if (cur0 < 0) hint(); };
  fillMenus(); $("eShop").onchange = fillMenus;
  if ($("eHandler")) $("eHandler").onchange = async e => {   // 예약 처리 담당 바로 저장 (이력 남김)
    const sel = e.target, prev = b.handler || "";
    const r = await sb.rpc("booking_set_handler", { p_booking: b.id, p_email: sel.value || null });
    if (r.error || !(r.data && r.data.ok)) { sel.value = prev; dbErr(r.error || { message: "저장하지 못했어요" }, "예약 담당 바꾸기"); return; }
    b.handler = sel.value || null; toast("예약 담당을 바꿨어요 ✅");
  };

  function drawTop() {
    $("pSt").innerHTML = stBadge(b.status) + (typeof chgBadge === "function" ? chgBadge(b) : "");
    const locked = b.status === "settled";
    const btns = [["requested", "접수로"], ["shop_ok", "업체 가능"], ["confirmed", "✅ 예약 확정"], ["rejected", "업체 불가"], ["visited", "🙌 방문 완료"], ["noshow", "노쇼"], ["cancelled", "취소"]];
    $("stBtns").innerHTML = locked ? `<span class="hint">정산이 끝난 예약이라 상태와 금액을 바꿀 수 없어요. (정산 탭에서 입금 확인을 취소하면 바꿀 수 있어요)</span>`
      : btns.map(([k, n]) => `<button class="btn st-btn ${b.status === k ? "cur" : ""}" data-st="${k}">${n}</button>`).join("") + `<button class="btn" id="altFromBk" type="button" title="이 날짜 · 시간에 영업하는 비슷한 업체 찾기 (빈 자리는 업체에 확인)">🔁 대체 업체 찾기</button>`;
    if ($("altFromBk")) $("altFromBk").onclick = () => udEnsure("alt").then(() => window.openAltShops({ booking: b })).catch(() => {});
    $("paid").value = b.paid_amount != null ? Number(b.paid_amount).toLocaleString("en-US") : "";
    // 예약 율이 0 · 비어 있으면 업체 계약 율을 보여 주고(저장할 때 이 값이 들어가요) · 업체에도 없으면 비워 둬요 (0% 로 보여 주지 않아요)
    { const own = +b.commission_rate || 0, fb = own ? 0 : (+rateOf(b.shop_id) || 0), src = $("rateSrc");
      $("rate").value = own || fb || ""; $("rate").placeholder = own || fb ? "" : "미정";
      if (src) { src.hidden = !(fb || (!own && !fb)); src.textContent = fb ? "업체 계약 율" : "수수료율 미정"; src.className = "rate-src" + (fb ? "" : " none"); } }
    $("paid").disabled = $("rate").disabled = $("saveAmt").disabled = locked;
    calc();
    $("amtHint").textContent = b.settlement_id ? "정산서에 들어간 예약이에요." : "";
    $("testBtn").hidden = locked || !!b.settlement_id;
    { const ab = $("againBtn"); if (ab) { ab.hidden = !(["visited", "settled", "cancelled", "noshow"].includes(b.status) && againOk(b) && !TEST_IDS.has(b.id)); ab.onclick = () => newBookingAgain(b.customer_id, b); } }
    $("testBtn").textContent = TEST_IDS.has(b.id) ? "↩ 테스트에서 꺼내기" : "🧪 테스트 예약으로 옮기기";
    $("testBtn").onclick = async () => { $("testBtn").disabled = true; if (await setTest([b.id], !TEST_IDS.has(b.id))) behind(); $("testBtn").disabled = false; drawTop(); };
    $("stBtns").querySelectorAll("[data-st]").forEach(x => x.onclick = () => setStatus(x.dataset.st));
    $("shopMsg").textContent = shopMsg(b, msgLang);
    $("custMsg").textContent = custMsg(b);
    $("custWarn").hidden = !!(b.menu_name || (typeof BKI !== "undefined" && BKI.multi(b)));
    if ($("viewVo")) $("viewVo").href = bkUrl(b);
    if ($("glSel")) { $("glSel").value = b.lang || "ko"; $("glNote").textContent = GUIDE_LANGS.includes(b.lang || "ko") ? "" : "영어로 안내됨 (이 언어 문구는 아직 없어요)"; }
    $("toldRow").hidden = !(typeof needTell === "function" && needTell(b));
    $("toldAt").textContent = typeof toldTxt === "function" ? toldTxt(b.id) || "문구를 보낸 뒤 눌러 주세요 (자동으로 보내지 않아요)" : "";
    drawTrace(); drawNext();
  }
  // 👉 지금 할 일: 단계마다 버튼 하나로 (메시지 복사 + 잘로·카톡 열기 + 기록)
  const shopZalo = zaloLink(ct.zalo || ct.phone);
  const fdk = x => x ? dayKo(x) : "-";
  async function sendShop() {
    await copy(shopMsg(b, msgLang), shopZalo ? "업체 메시지를 복사했어요. 잘로 대화창에 붙여넣기만 하세요." : "업체 메시지를 복사했어요. 잘로·카톡에 붙여 넣어 보내 주세요.");
    if (shopZalo) window.open(shopZalo, "_blank", "noopener,noreferrer");
    b = await updBooking(b.id, { sent_to_shop_at: new Date().toISOString() }).catch(() => b);
    await logEvent(b.id, "sent_to_shop", { lang: msgLang, change: b.change_count || 0 }); drawTop(); loadEvents();
  }
  // 손님 안내는 기본으로 사이트 채팅에 들어가요 (확정·시간 변경은 상태가 바뀌는 순간 자동). 카톡·문자는 '같이 보내기'로 골라요
  let via = "site", bkThread = null, guestChat = null;   // guestChat: 손님이 사이트 채팅에 직접 글을 쓴 적이 있나 (null = 확인 중)
  // 카톡 · 전화로 받은 예약 + 손님이 사이트 채팅에 글을 쓴 적 없음 → 사이트 채팅에는 아무것도 남기지 않고 복사해서 카톡으로 보내요 (universe194 와 같은 규칙)
  const kakaoOnly = () => !!b.source && b.source !== "web" && guestChat !== true;
  if (kakaoOnly()) via = "kakao";
  sb.from("chat_threads").select("id,guest_seen_at,last_at,last_from").eq("booking_id", b.id).maybeSingle().then(async r => {
    if (!r.error) { bkThread = r.data; guestChat = false;
      if (r.data) { const g = await sb.from("chat_messages").select("id").eq("thread_id", r.data.id).eq("sender", "guest").limit(1); guestChat = !g.error && !!(g.data && g.data.length); }
      if (!kakaoOnly() && via === "kakao" && b.source !== "web") { /* 손님이 채팅에 글을 쓴 적 있음 → 사이트 채팅 안내 가능 */ via = "site"; }
      if ($("nextBox")) drawNext(); } });
  const seenTxt = () => !bkThread ? "<small>(아직 채팅 기록 없음)</small>" : bkThread.guest_seen_at && bkThread.guest_seen_at >= bkThread.last_at ? "<small class='ok'>✓ 손님이 최신 안내를 봤어요</small>" : `<small>(손님이 아직 안 봤어요${bkThread.guest_seen_at ? ` · 마지막으로 본 때 ${esc(dt(bkThread.guest_seen_at))}` : ""})</small>`;
  const viaHtml = () => `<div class="via"><span>손님 안내</span>
      ${kakaoOnly() ? "" : `<label><input type="radio" name="via" value="site" ${via === "site" ? "checked" : ""}> 💬 사이트 채팅만 ${seenTxt()}</label>`}
      <label><input type="radio" name="via" value="kakao" ${via === "kakao" ? "checked" : ""}> + 카톡 채널</label>
      <label><input type="radio" name="via" value="sms" ${via === "sms" ? "checked" : ""} ${phoneOf(b) ? "" : "disabled"}> + 📱 문자 ${phoneOf(b) ? `<small>${esc(phoneOf(b))}</small>` : "<small>(전화번호 없음)</small>"}</label></div>
      <p class="hint" style="margin:4px 0 0">${kakaoOnly() ? "카톡 · 전화로 받은 예약이라 사이트 채팅에는 남기지 않아요. 문구를 복사해서 카톡으로 보내 주세요." : "사이트 채팅에는 항상 남아요. 손님이 한동안 안 보면 카톡이나 문자로 한 번 더 알려 주세요."}</p>`;
  // auto = 상태가 바뀌면서 채팅에 이미 자동 안내가 들어간 경우 (확정·시간 변경)
  async function sendTo(text, label, auto) {
    if (kakaoOnly() && via === "site") via = "kakao";
    if (!auto && !kakaoOnly()) await sb.rpc("chat_booking_reply", { bid: b.id, body: text }).then(r => r.error && console.warn(r.error));
    if (via === "site") { toast(`💬 ${label}를 사이트 채팅에 남겼어요`); return; }
    if (via === "sms" && phoneOf(b)) {
      await copy(text, `${label}를 복사했어요. 문자 앱이 열리면 내용을 확인하고 보내세요.`);
      location.href = `sms:${phoneOf(b)}${/iPhone|iPad|Mac/.test(navigator.userAgent) ? "&" : "?"}body=${encodeURIComponent(text)}`;
    } else { await copy(text, `${label}를 복사했어요. 카카오톡 채널 채팅창에 붙여넣기만 하세요.`); window.open(KAKAO_CENTER, "_blank"); }
  }
  async function sendCust(what) {
    await sendTo(custMsg(b), "손님 안내", what === "confirm" || what === "reschedule" || what === "tell");   // 확정은 상태가 바뀔 때 채팅에 이미 자동으로 들어가요
    await logEvent(b.id, "sent_to_customer", { status: b.status, what, via }); if (b.status === "confirmed") { TOLD.add(b.id); TOLD_AT[b.id] = Date.now(); b._custTold = true; } drawTop(); loadEvents();
  }
  let editRows = null;   // 손님에게 안내할 시간을 고치는 중
  function drawNext() {
    const nb = $("nextBox"), st = b.status, ago = h => h < 1 ? `${Math.max(1, Math.round(h * 60))}분` : `${Math.round(h)}시간`;
    let h = "";
    if (st === "requested") {
      h = `<h3>👉 지금 할 일 · 업체에 확인 요청</h3>${b.change_count ? `<p class="warn">🔁 손님이 바꾼 시간이에요 (${b.change_count}번째 변경) · <b>${fdk(b.visit_date)} ${esc(b.visit_time || "")}</b></p>` : ""}
        ${b.sent_to_shop_at ? `<p>⏳ 업체 답 기다리는 중 · ${ago(hoursSince(b.sent_to_shop_at))} 전에 보냄. 업체가 링크에서 가능/불가를 누르면 여기 바로 바뀌어요.</p><div class="btn-row"><button class="btn" data-nx="shop">📨 업체에 다시 보내기</button></div>`
          : `<p>업체에 예약 가능한지 물어봐요. 누르면 ${msgLang === "vi" ? "베트남어" : msgLang === "en" ? "영어" : "한국어"} 메시지가 복사되고${shopZalo ? " 업체 잘로 대화창이 열려요" : "요 (업체 잘로 번호가 없어요 — 업체 수정 → 계약·정산)"}.</p><div class="btn-row"><button class="btn main" data-nx="shop">📨 업체에 확인 요청 보내기</button></div>`}`;
    } else if (st === "shop_ok") {
      h = `<h3>👉 지금 할 일 · 예약 확정</h3><p>👍 업체가 <b>${fdk(b.visit_date)} ${esc(b.visit_time || "")}</b> 가능하다고 답했어요.</p>
        <div class="btn-row"><button class="btn main" data-nx="confirm">✅ 예약 확정하고 손님에게 안내</button></div><p class="hint">누르면 예약 확정으로 바뀌고, 손님 사이트 채팅에 확정 안내가 바로 들어가요. 아래에서 카톡·문자를 고르면 그 메시지도 복사돼요.</p>`;
    } else if (st === "rejected" || st === "reschedule") {
      const prop = b.proposed_times || [], editing = st === "rejected" || !!editRows;
      const offer = editRows || (st === "reschedule" ? (b.offer_times || []) : (prop.length ? prop : [{ date: b.visit_date || "", time: "" }]));
      h = editing ? `<h3>👉 지금 할 일 · 손님에게 시간 변경 안내</h3>
        <p>${st === "reschedule" ? "🔁 손님에게 다시 안내할 시간을 고쳐요." : "❌"} 업체가 <b>${fdk(b.visit_date)} ${esc(b.visit_time || "")}</b>은 불가라고 했어요.${prop.length ? ` 업체가 제안한 시간: <b>${prop.map(p => fdk(p.date) + " " + esc(p.time)).join(" · ")}</b>` : " 제안한 시간이 없어요 — 업체와 이야기한 가능한 시간을 적어 주세요."}</p>
        <div id="offRows">${offer.map((o, i) => `<div class="off-row"><input type="date" data-od="${i}" value="${esc(o.date || "")}"><input type="time" step="1800" data-ot="${i}" value="${esc(o.time || "")}"><button class="btn sm" data-odel="${i}" title="빼기">✕</button></div>`).join("")}</div>
        <div class="btn-row"><button class="btn sm" data-nx="addOff">+ 시간 추가 (최대 3개)</button><button class="btn main" data-nx="offer">🔁 손님에게 시간 변경 안내</button></div>
        <p class="hint">누르면 "시간 변경 안내"로 바뀌고, 손님 예약확인증에 이 시간들이 버튼으로 떠요. 손님 사이트 채팅에 가능한 시간 목록이 바로 들어가요. 아래에서 카톡·문자를 고르면 그 메시지도 복사돼요.</p>`
        : `<h3>⏳ 손님 답 기다리는 중 · 시간 변경 안내함</h3><p>손님이 예약확인증에서 시간을 누르면 자동으로 <b>업체 확인 요청</b> 단계로 돌아가요. 카톡으로 답이 오면 아래에서 대신 골라 주세요.</p>
        <div class="off-list">${offer.map((o, i) => `<div class="off-row"><b>${fdk(o.date)} ${esc(o.time)}</b><button class="btn sm main" data-pick="${i}">손님이 이 시간 골랐어요</button></div>`).join("")}</div>
        <div class="btn-row"><button class="btn sm" data-nx="resend">🔁 안내 다시 보내기</button><button class="btn sm" data-nx="reoffer">시간 다시 고르기</button></div>`;
    }
    // ⭐ 후기 안내: 방문한 뒤에는 언제든 채팅에 보내거나 문구만 복사할 수 있어요
    const after = st === "visited" || st === "settled" || (st === "confirmed" && visitEnd(b) && Date.now() > visitEnd(b));
    const rvTools = () => `<pre class="msg-prev">${esc(followMsg(b))}</pre><div class="btn-row"><button class="btn main" data-nx="follow">${kakaoOnly() ? "💌 복사하고 카톡 열기" : "💌 채팅에 보내고 복사"}</button><button class="btn" data-nx="followCopy">📋 문구만 복사</button></div>`;
    const vdone = st === "confirmed" && cva(b) && visitEnd(b) && Date.now() > visitEnd(b);   // 손님이 방문을 확인했고 방문 시간이 지난 확정 예약
    const lightBk = !!b.shop_id && typeof lightOf === "function" && lightOf(b.shop_id, b.visit_date, b.visit_time || "") === true;
    if (vdone) {
      h = `<h3>👉 지금 할 일 · 방문 완료 처리</h3><p>🙋 손님이 방문을 확인했어요. 업체에 다녀간 것을 확인했다면 방문 완료로 바꿔 주세요.</p>
        <div class="btn-row"><button class="btn main" data-nx="done">✅ 방문 완료로 바꾸기</button></div>
        <p class="hint">${!b.shop_id ? "누르기 전에 아래 '결제 금액' 칸에 손님이 낸 금액을 넣어 주세요. " : ""}${lightBk ? "누르면 정산 탭 '미입점 정산'으로 넘어가요. " : b.shop_id ? "누르면 정산 요청이 시작돼요. " : ""}자동으로 바뀌지 않아요. 누를 때만 바뀌어요.</p>
        ${RVS.some(r => r.booking_id === b.id) ? "" : `<details><summary>⭐ 후기 안내 문구 보내기</summary>${rvTools()}</details>`}`;
    } else if (needFollow(b)) {
      h = `<h3>👉 지금 할 일 · 안부(별점) 메시지</h3><p>방문 시간이 지났어요. ${cva(b) ? "손님이 체크인했지만 아직 별점·후기가 없어요." : "손님이 아직 체크인·방문 확인을 안 했어요. <b>업체에 방문 여부를 먼저 확인해 주세요.</b>"} 별 한 번만 눌러 달라고 부탁해요. 별을 누르면 방문 확인도 같이 기록돼요.</p>
        ${rvTools()}`;
    } else if (after) {
      h = `<h3>⭐ 후기 안내</h3><p class="hint">${RVS.some(r => r.booking_id === b.id) ? "이 예약은 손님 후기가 이미 있어요." : FOLLOWED.has(b.id) ? "후기 안내를 보냈거나 복사한 예약이에요. 필요하면 다시 보낼 수 있어요." : "다녀간 손님에게 별점·후기를 부탁하는 문구예요."}</p>
        ${rvTools()}`;
    } else if (st === "confirmed") {
      h = toldNow(b) ? `<h3>✅ 확정 · 손님 안내 완료</h3><p class="hint">손님이 다녀가면 업체가 링크에서 결제 금액을 넣어요. (안 넣으면 아래에서 직접 방문 완료 처리)</p>`
        : `<h3>👉 지금 할 일 · 손님에게 ${typeof wasChanged === "function" && wasChanged(b) ? "변경 " : ""}확정 안내</h3><div class="btn-row"><button class="btn main" data-nx="tell">📣 손님에게 ${typeof wasChanged === "function" && wasChanged(b) ? "변경 " : ""}확정 메시지 보내기</button></div>`;
    }
    const toCust = /data-nx="(confirm|offer|tell|follow|resend)"/.test(h);
    nb.innerHTML = h + (toCust ? viaHtml() : ""); nb.hidden = !h;
    nb.querySelectorAll('[name="via"]').forEach(r => r.onchange = () => { via = r.value; });
    const rows = () => [...nb.querySelectorAll("[data-od]")].map(i => ({ date: i.value, time: (nb.querySelector(`[data-ot="${i.dataset.od}"]`) || {}).value || "" }));
    nb.querySelectorAll("[data-odel]").forEach(x => x.onclick = () => { const r = rows(); r.splice(+x.dataset.odel, 1); editRows = r.length ? r : [{ date: b.visit_date || "", time: "" }]; drawNext(); });
    nb.querySelectorAll("[data-pick]").forEach(x => x.onclick = () => confirmBox("손님이 이 시간을 골랐다고 처리할까요?", async () => {
      const o = (b.offer_times || [])[+x.dataset.pick]; if (!o) return;
      try { b = await updBooking(b.id, { visit_date: o.date, visit_time: o.time, status: "requested", sent_to_shop_at: null, shop_replied_at: null, change_count: (b.change_count || 0) + 1, offer_times: [], proposed_times: [] }, "시간 변경"); toast("변경된 시간으로 업체 확인 요청 단계로 돌아갔어요"); drawTop(); loadEvents(); } catch (e) {}
    }, "업체 확인 요청 단계로 돌아가요. 그다음 업체에 변경된 시간을 보내 주세요.", "네, 바꿀게요", false));
    nb.querySelectorAll("[data-nx]").forEach(x => x.onclick = async () => {
      const a = x.dataset.nx;
      if (a === "shop") return sendShop();
      if (a === "tell" || a === "resend") return sendCust(a);
      if (a === "follow" || a === "followCopy") {
        const msg = followMsg(b), chat = a === "follow", only = chat && via === "site";
        if (!chat || only) await copy(msg, "후기 안내 문구를 복사했어요.");   // 누른 순간에 먼저 복사 (카톡 · 문자를 고르면 아래 sendTo 가 복사해요)
        if (chat) await sendTo(msg, "안부 메시지", false);
        if (only) toast("💬 사이트 채팅에 남기고 문구도 복사했어요", 3500);
        await logEvent(b.id, "sent_followup", { lang: b.lang, via: chat ? via : "copy" }); FOLLOWED.add(b.id); drawTop(); loadEvents(); return;
      }
      if (a === "done") return setStatus("visited");
      if (a === "confirm") { try { b = await updBooking(b.id, { status: "confirmed" }, "예약 확정"); } catch (e) { return; } return sendCust("confirm"); }
      if (a === "addOff") { const r = rows(); if (r.length >= 3) { toast("최대 3개까지예요"); return; } r.push({ date: (r[r.length - 1] || {}).date || b.visit_date || "", time: "" }); editRows = r; drawNext(); return; }
      if (a === "reoffer") { editRows = (b.offer_times || []).map(o => ({ ...o })); drawNext(); return; }
      if (a === "offer") {
        const r = rows().filter(o => o.date && o.time);
        if (!r.length) { toast("손님에게 안내할 시간을 1개 이상 적어 주세요"); return; }
        try { b = await updBooking(b.id, { status: "reschedule", offer_times: r }, "시간 변경 안내"); } catch (e) { return; }
        editRows = null;
        return sendCust("reschedule");
      }
    });
  }
  function calc() {
    const p = num($("paid").value), r = +$("rate").value || 0;
    $("commOut").textContent = p == null ? "금액을 넣어 주세요" : `${vnd(Math.round(p * r / 100))} ${krw(Math.round(p * r / 100))}`;
  }
  $("paid").oninput = () => { const v = num($("paid").value); $("paid").value = v == null ? "" : v.toLocaleString("en-US"); calc(); };
  $("rate").oninput = calc;
  let saving = false;   // 상태 저장 중 (두 번 눌러도 한 번만)
  async function setStatus(st) {
    if (saving || st === b.status) return;
    const patch = { status: st };
    if (st === "visited") {
      const p = num($("paid").value);
      // 업체가 정해진 예약은 금액을 비워 둬도 돼요 → 업체에 금액 확인 안내가 가고 정산 탭 '업체 금액 확인'에서 확정해요 (금액을 넣으면 그 금액이 예상 금액이 돼요)
      if (p == null && !b.shop_id) { toast("손님이 낸 금액을 먼저 넣어 주세요. (모르면 0)", 3500); $("paid").focus(); return; }
      if (p != null) { patch.paid_amount = p; patch.commission_rate = +$("rate").value || 0; }
    }
    // 누른 순간에 먼저 보여 주고, 저장에 실패하면 원래대로 돌려요
    saving = true;
    $("pSt").innerHTML = stBadge(st) + (typeof chgBadge === "function" ? chgBadge(b) : "");
    $("stBtns").querySelectorAll("[data-st]").forEach(x => { x.classList.toggle("cur", x.dataset.st === st); x.disabled = true; if (x.dataset.st === st) x.textContent = "저장 중…"; });
    try {
      b = await updBooking(b.id, patch, "상태 변경");
      toast(managed(b) || TEST_IDS.has(b.id) ? `${ST[st]}(으)로 바꿨어요` : `${ST[st]}(으)로 바꿨어요 · 확정 전 예약도 📅 예약관리에 보여요`, 3500);
    } catch (e) {}
    saving = false; drawTop(); behind(); loadEvents();
  }
  // 🌐 안내 언어: 손님 안내 문구 · 예약확인증이 읽는 예약 언어(bookings.lang)를 바로 바꿔요 (직원 화면 언어와 따로)
  { const sel = $("glSel"), use = $("glUse");
    if (sel) {
      sel.onchange = async () => {
        const v = sel.value, was = b.lang || "ko"; if (v === was) return;
        sel.disabled = true;
        try { b = await updBooking(b.id, { lang: v }, "안내 언어"); toast(`안내 언어를 ${LANG_KO[v] || v}로 바꿨어요${GUIDE_LANGS.includes(v) ? "" : " · 이 언어 문구는 없어서 영어로 안내돼요"}`); drawTop(); loadEvents(); } catch (e) { sel.value = was; }
        sel.disabled = false;
      };
      // 손님이 채팅에서 실제로 쓰는 말이 예약 언어와 다르면 한 번에 맞추는 버튼 (universe184 전에는 안 보여요)
      sb.rpc("booking_guest_lang", { p_booking: b.id }).then(r => {
        const g = r && !r.error && r.data;
        if (!g || g === (b.lang || "ko") || !LANG_KO[g] || !use) return;
        use.hidden = false; use.textContent = `채팅에서는 ${LANG_KO[g]}를 써요 · ${LANG_KO[g]}로 바꾸기`;
        use.onclick = () => { sel.value = g; sel.onchange(); use.hidden = true; };
      }).catch(() => {});
    } }
  $("saveAmt").onclick = async () => {
    const patch = { paid_amount: num($("paid").value), commission_rate: +$("rate").value || 0 };
    // 추정(업체 확인 전) 금액을 직접 고쳐 저장하면 확정 금액이 돼요 — 한 번 물어보고 추정 표시를 지워요 (예전 추정 금액은 기록에 남아요)
    if (b.amount_basis === "est") { if (!confirm("업체가 확인한 금액으로 저장할까요?\n저장하면 '추정' 표시가 없어져요. 예전 추정 금액은 기록에 남아요.")) return; patch.amount_basis = null; }
    try { b = await updBooking(b.id, patch, "금액 저장"); toast("금액을 저장했어요"); drawTop(); loadEvents(); } catch (e) {}
  };
  document.querySelectorAll("[data-ml]").forEach(x => x.onclick = () => {
    msgLang = x.dataset.ml; document.querySelectorAll("[data-ml]").forEach(y => y.classList.toggle("main", y === x)); $("shopMsg").textContent = shopMsg(b, msgLang); });
  $("copyShop").onclick = async () => {
    await copy(shopMsg(b, msgLang), "업체 메시지를 복사했어요. 잘로·카톡에 붙여 넣어 보내 주세요.");
    if (typeof needTell === "function" && needTell(b)) return;   // 확정 · 변경 · 취소 안내는 '알림 완료로 기록'을 눌러야 남아요
    if (!b.sent_to_shop_at) b = await updBooking(b.id, { sent_to_shop_at: new Date().toISOString() }).catch(() => b);
    await logEvent(b.id, "sent_to_shop", { lang: msgLang }); drawTop(); loadEvents();
  };
  $("toldShop").onclick = async () => {
    const at = new Date().toISOString();
    if (!b.sent_to_shop_at) b = await updBooking(b.id, { sent_to_shop_at: at }).catch(() => b);   // 처음 알린 시각은 그대로
    await logEvent(b.id, "sent_to_shop", { lang: msgLang, kind: "confirmed" }); SHOPTOLD[b.id] = at; toast("업체 알림 완료로 기록했어요"); drawTop(); loadEvents();
  };
  $("copyCust").onclick = async () => {
    await copy(custMsg(b), "손님 안내 메시지를 복사했어요.");
    await logEvent(b.id, "sent_to_customer", { status: b.status }); if (b.status === "confirmed") { TOLD.add(b.id); TOLD_AT[b.id] = Date.now(); b._custTold = true; } loadEvents(); drawTrace(); drawNext();
  };
  { const vb = $("vcBox"); if (vb && typeof vcCopy === "function") {   // 목록의 같은 버튼과 같은 동작 (같은 함수)
    const again = () => openBooking(b.id), on = (sel, fn) => { const x = vb.querySelector(sel); if (x) x.onclick = e => { e.stopPropagation(); fn(); }; };
    on("[data-vccp]", () => vcCopy(b)); on("[data-vcmk]", () => vcMark(b, again)); on("[data-vcch]", () => vcChat(b, again)); } }
  $("copyVo").onclick = () => copy(bkUrl(b), "예약확인증 링크를 복사했어요");
  // 👥 사람마다 다른 메뉴 편집 (메뉴가 2종 이상인 예약은 처음부터 · 1종이면 버튼을 눌러 바꿔요)
  let EI = BKI.multi(b) ? BKI.rows(b).map(x => ({ ...x })) : null;
  let eiBusy = false;   // 다시 그리는 중에 blur → change 가 또 그리지 않게
  function eiDraw() {
    if (eiBusy) return; eiBusy = true; try { eiDraw1(); } finally { eiBusy = false; }
  }
  function eiDraw1() {
    const w = $("eItems"), sid0 = $("eShop").value;
    // 업체 메뉴판은 그 업체를 열 때 받아요(가벼운 불러오기) — 아직이면 받은 뒤 한 번 더 그려요 ([＋ 메뉴 추가]가 눌리게)
    if (sid0 && typeof isLiteShop === "function" && isLiteShop(sid0)) hydrateShop(sid0).then(() => { if ($("eShop") && $("eShop").value === sid0) eiDraw(); }).catch(() => {});
    const s = shopById(sid0), mm = s ? s.menu || [] : [];
    $("eMenuTypedL").hidden = $("eMenuPickL").hidden = !!EI; $("ePeople").disabled = !!EI;
    if (!EI) { w.innerHTML = mm.length && b.status !== "settled" ? `<button type="button" class="btn sm" id="eiOn">👥 사람마다 다른 메뉴로 바꾸기</button>` : ""; if (w.firstChild) $("eiOn").onclick = () => { const r = BKI.rows(b)[0], m0 = ((shopById($("eShop").value) || {}).menu || []).find(y => y.name.ko === r.name); EI = [{ name: r.name, names: m0 ? m0.name : null, min: r.min, price: r.price, qty: Math.max(1, +$("ePeople").value || r.qty) }]; eiDraw(); }; return; }
    const tot = EI.reduce((a, x) => a + x.qty, 0); $("ePeople").value = tot;
    const sameM = (y, x) => y.name.ko === x.name && (+y.min || 0) === (+x.min || 0) && (y.price || null) === (x.price || null);
    const opt = x => { let i = mm.findIndex(y => sameM(y, x)); if (i < 0) i = mm.findIndex(y => y.name.ko === x.name && (+y.min || 0) === (+x.min || 0)); if (i < 0 && !(x.min > 0)) i = mm.findIndex(y => y.name.ko === x.name); return mm.map((m, k) => `<option value="${k}" ${k === i ? "selected" : ""}>${esc(m.name.ko)}${+m.min > 0 ? " · " + (+m.min) + "분" : ""} · ${m.price ? vnd(m.price) : "가격 상담"}</option>`).join("") + (i < 0 ? `<option value="keep" selected>${esc(x.name)} (저장된 메뉴) · ${x.price != null ? vnd(x.price) : "가격 상담"}</option>` : ""); };
    w.innerHTML = `<div class="ei-box"><b>👥 메뉴별 인원</b>${EI.map((x, i) => `<div class="ei-r"><select data-ei="${i}">${opt(x)}</select><input type="number" min="1" max="30" value="${x.qty}" data-eq="${i}" aria-label="인원"><button type="button" class="btn sm" data-ex="${i}" ${EI.length < 2 ? "disabled" : ""} aria-label="빼기">✕</button></div>`).join("")}
      <div class="ei-f"><button type="button" class="btn sm" id="eiAdd" ${EI.length >= 12 || !mm.length ? "disabled" : ""}>＋ 메뉴 추가</button><span class="hint">총 ${tot}명${tot > 30 ? " · 30명을 넘을 수 없어요" : ""}</span></div></div>`;
    w.querySelectorAll("[data-ei]").forEach(sel => sel.onchange = () => { const x = EI[+sel.dataset.ei]; if (sel.value === "keep") return; const m = mm[+sel.value]; x.name = m.name.ko; x.names = m.name; x.min = +m.min || 0; x.price = m.price || null; eiDraw(); });
    w.querySelectorAll("[data-eq]").forEach(inp => inp.onchange = () => { EI[+inp.dataset.eq].qty = Math.max(1, Math.min(30, Math.floor(+inp.value) || 1)); eiDraw(); });
    w.querySelectorAll("[data-ex]").forEach(bt => bt.onclick = () => { EI.splice(+bt.dataset.ex, 1); eiDraw(); });
    $("eiAdd").onclick = () => { const m = mm[0]; EI.push({ name: m.name.ko, names: m.name, min: +m.min || 0, price: m.price || null, qty: 1 }); eiDraw(); };
  }
  eiDraw(); $("eShop").addEventListener("change", () => eiDraw());
  $("saveInfo").onclick = async () => {
    const sid = $("eShop").value;
    if (sid && typeof isLiteShop === "function" && isLiteShop(sid)) { try { await hydrateShop(sid); } catch (e) { return dbErr(e, "업체 불러오기"); } }   // 메뉴판이 아직이면 받은 뒤에 저장 (메뉴 시간 · 가격이 빠지지 않게)
    const s = shopById(sid);
    const locN = $("eLocName").value.trim(), locA = $("eLocAddr").value.trim(), locM = $("eLocMap").value.trim();
    if (locM && !/^https:\/\//i.test(locM)) { toast("지도 링크는 https:// 로 시작해야 해요"); return; }
    const locV = locN || locA || locM ? { ...(locN ? { name: locN } : {}), ...(locA ? { address: locA } : {}), ...(locM ? { map: locM } : {}) } : null;
    if (EI && EI.reduce((a, x) => a + x.qty, 0) > 30) { toast("인원은 30명까지예요"); return; }
    const m = PICKED && PICKED.name.ko === $("eMenu").value.trim() ? PICKED : s && s.menu.find(x => x.name.ko === $("eMenu").value.trim());
    const ppl = Math.max(1, EI ? EI.reduce((a, x) => a + x.qty, 0) : +$("ePeople").value || 1);
    const patch = { menu_name: $("eMenu").value.trim(), people: ppl, visit_date: $("eDate").value || null, visit_time: $("eTime").value || null,
      customer_name: $("eName").value.trim(), contact: ctRead("e"), lang: $("eLang").value, source: $("eSrc").value,
      note: $("eNote").value, admin_memo: $("eMemo").value, list_price: num($("eList").value) };
    if (EI) {   // 👥 사람마다 다른 메뉴: 요약 칸을 메뉴 줄에서 다시 계산 (예상 금액을 손으로 고쳤으면 그 값을 써요)
      const its = BKI.merge(EI.map(x => ({ name: x.name, names: x.names || null, min: x.min, price: x.price, qty: x.qty }))), sm = BKI.sum(its), handList = $("eList").value !== String(b.list_price ?? "");
      Object.assign(patch, sm, { items: BKI.store(its) }); if (handList) patch.list_price = num($("eList").value);
    } else if (m) { patch.menu_min = m.min; patch.unit_price = m.price; if (patch.menu_name !== b.menu_name || ppl !== b.people || (PICKED && m === PICKED)) patch.list_price = m.price * ppl; }
    if (JSON.stringify(locV) !== JSON.stringify(b.loc || null)) patch.loc = locV;   // 바뀐 때만 (SQL universe128 전에도 다른 저장은 돼요)
    if (sid && (sid !== b.shop_id || (s && s.name.ko !== b.shop_name))) { patch.shop_id = sid; patch.shop_name = s.name.ko; if (sid !== b.shop_id && b.status !== "settled") patch.commission_rate = rateOf(sid); }   // 업체가 같아도 이름 복사본이 다르면 맞춰 저장 (슬랙 알림이 이 칸을 읽어요)
    try { b = await updBooking(b.id, patch, "정보 저장"); toast("저장했어요"); $("eList").value = b.list_price ?? ""; drawTop(); loadEvents(); } catch (e) {}
  };
  $("memoAdd").onclick = async () => { const v = $("memoIn").value.trim(); if (!v) return; await logEvent(b.id, "memo", { memo: v }); $("memoIn").value = ""; loadEvents(); };
  $("memoIn").onkeydown = e => { if (e.key === "Enter") $("memoAdd").onclick(); };

  function drawTrace() {
    const rv = RVS.find(r => r.booking_id === b.id);
    const told = evs.find(e => e.action === "sent_to_customer");
    const st = SETTLES.find(s => s.id === b.settlement_id);
    const rows = [
      [true, `예약 접수 — ${SRC[b.source] || b.source} · ${dt(b.created_at)}`],
      ...(b.promo ? [[true, `🎁 할인 이벤트 적용 — ${pmTxt(b.promo, "ko")}`]] : []),
      [!!b.sent_to_shop_at, b.sent_to_shop_at ? `업체에 예약 알림 · ${dt(b.sent_to_shop_at)}` : "업체에 예약 알림 (아직)"],
      [!!b.shop_replied_at, b.shop_replied_at ? `업체가 링크로 직접 답함 · ${dt(b.shop_replied_at)}` : "업체가 링크로 직접 답함 (아직 — 관리자가 대신 처리해도 돼요)"],
      [!!told, told ? `손님에게 안내 · ${dt(told.at)}` : "손님에게 안내 (아직)"],
      [!!cva(b), cva(b) ? `손님이 직접 '다녀왔어요' · ${dt(cva(b))}` : (b.customer_visit_at ? `옛 일정에서의 방문 확인 · ${dt(b.customer_visit_at)}` : "손님이 직접 방문 확인 (선택)")],
      [!!rv, rv ? `손님 후기 ${"★".repeat(rv.stars)}` : "손님 후기 (선택)"],
      ...(typeof remInfo === "function" && remInfo(b) ? [[remInfo(b)[2], `⏰ 2시간 전 알림 — ${remInfo(b)[0]}`]] : []),
      [!!st, st ? `정산서 ${monthKo(st.month)} · ${st.status === "paid" ? "입금 완료" : "청구됨"}` : "정산 (방문 완료 후)"]
    ];
    bkSurvey(b, shop); bkVisitNote(b);
    $("trace").innerHTML = rows.map(([ok, t]) => `<div><span class="${ok ? "y" : "n"}">${ok ? "✓" : "○"}</span><span>${esc(t)}</span></div>`).join("");
  }
  const EVN = { customer_not_visited: "손님이 '가지 못했어요'를 누름", visit_check_sent: "방문 확인 문구를 보냄", created: "예약 접수", status: "상태 변경", edit: "정보 수정", sent_to_shop: "업체에 메시지 보냄", sent_to_customer: "손님에게 안내 보냄", customer_visited: "손님이 체크인·방문 확인", sent_followup: "안부(별점) 메시지 보냄", customer_kakao: "손님이 '카톡으로 확정 받기' 누름", cancel_requested: "손님이 취소 요청", cancel_denied: "취소 요청 거절", shop_memo: "업체 메모", shop_change_flag: "업체가 금액/메뉴가 달라졌다고 알림", memo: "메모" };
  const FN = { survey: "방문 전 질문", status: "상태", paid_amount: "결제 금액", commission_rate: "수수료율", visit_date: "방문일", visit_time: "시간", people: "인원", menu_name: "메뉴", shop_id: "업체", customer_name: "이름", contact: "연락처", settlement_id: "정산서", source: "경로" };
  const fv = (k, v) => v == null ? "없음" : k === "status" ? ST_SHORT[v] || v : k === "paid_amount" ? vnd(v) : k === "commission_rate" ? v + "%" : k === "settlement_id" ? "연결됨" : k === "source" ? SRC[v] || v : String(v);
  async function loadEvents() {
    const r = await sb.from("booking_events").select("*").eq("booking_id", b.id).order("at", { ascending: false });
    evs = r.data || [];
    $("tl").innerHTML = evs.map(e => {
      const who = e.actor === "업체" ? "shop" : e.actor === "손님" ? "cust" : e.actor.startsWith("관리자") ? "adm" : "";
      let d = "";
      if (e.action === "status" || e.action === "edit") d = Object.entries(e.detail || {}).map(([k, [a, c]]) => `${FN[k] || k}: ${esc(fv(k, a))} → <b>${esc(fv(k, c))}</b>`).join("<br>");
      else if (e.detail && e.detail.memo) d = esc(e.detail.memo);
      else if (e.action === "sent_to_shop") d = `${e.detail.kind === "confirmed" ? "업체 알림 완료 · 확정 안내 · " : ""}${{ vi: "베트남어", en: "영어", ko: "한국어" }[e.detail.lang] || ""} 메시지`;
      else if (e.action === "created") d = `${SRC[e.detail.source] || e.detail.source || ""}`;
      return `<li><time>${dt(e.at)}</time><div><span class="who ${who}">${esc(e.actor)}</span> · ${EVN[e.action] || e.action}${d ? `<br>${d}` : ""}</div></li>`;
    }).join("") || `<li>기록이 없어요</li>`;
    drawTrace();
    // 추정이 아닌 금액인데 예전에 추정으로 기록한 적이 있으면 '이전 추정 금액'을 보여 줘요 (기록에서 읽어요)
    const pe = evs.find(e => e.action === "light_confirm" && e.detail && e.detail.amount != null);
    if ($("amtHint") && !b.settlement_id) $("amtHint").textContent = pe && b.amount_basis !== "est" ? `이전 추정 금액 ${vnd(pe.detail.amount)} (${dt(pe.at)})` : b.amount_basis === "est" ? "업체 확인 전 추정 금액이에요." : "";
  }
  drawTop(); loadEvents(); if (typeof loadBkWish === "function") loadBkWish(b);
  const tc = document.getElementById("toCust"); if (tc) tc.onclick = async e => { e.preventDefault(); if (CRM_READY === null) await loadCrm(); if (CRM_READY) openCustomer(b.customer_id); else toast("고객 관리 준비(crm.sql)가 아직이에요"); };
}

/* ===== 예약 직접 등록 (카톡·전화로 받은 예약) ===== */
function newBooking(pre = {}) {
  const d = document.createElement("div"); d.className = "overlay center";
  const live = shops.filter(isPub).concat(shops.filter(s => !isPub(s)));
  d.innerHTML = `<div class="modal" style="width:min(720px,calc(100% - 32px))"><h2>${pre.title || "예약 직접 등록"}</h2><p class="hint">${pre.again ? "지난 예약에서 손님 정보만 이어받았어요. 업체 · 메뉴 · 날짜 · 시간은 새로 골라 주세요. 연락처가 같아서 같은 손님 기록에 이어져요." : pre.save ? "날짜 · 업체 · 메뉴를 확인하고 '예약 확정'을 누르면 📅 예약관리에 등록돼요. 손님 사이트 채팅에도 확정 안내가 가요." : "카카오톡·전화로 받은 예약도 여기에 넣어야 수수료 기록이 남아요."}</p>
    <div style="display:grid;gap:10px;margin-top:10px">
      <div class="two"><label class="f"><span>업체 <em>*</em></span><select id="nShop" data-ss>${live.map(s => `<option value="${esc(s.id)}">${esc(s.name.ko)} · ${esc(cityName(s.city))}</option>`).join("")}<option value="__other">＋ 목록에 없는 업체 (이름 직접 입력)</option></select></label>
        <label class="f"><span>메뉴 <em>*</em></span><select id="nMenu"></select></label></div>
      <div id="nOtherWrap" class="two" hidden><label class="f"><span>업체 이름 <em>*</em></span><input id="nOtherName" maxlength="80" placeholder="예: 손님이 찾은 마사지 가게"></label><label class="f"><span>수수료율 (%) <small class="hint">비우면 0 · 예약 상세에서 고칠 수 있어요</small></span><input id="nOtherRate" inputmode="decimal" placeholder="0"></label><p class="hint" style="grid-column:1/-1;margin:0">등록하지 않은 업체는 예약만 기록해요. 업체 알림 · 업체별 정산 목록에는 이름으로만 보여요.</p></div>
      <div id="nCustomWrap" class="two" hidden><label class="f"><span>메뉴 이름</span><input id="nMenuName"></label><label class="f"><span>1인 가격 (₫)</span><input id="nPrice" inputmode="numeric"></label></div>
      <div class="three"><label class="f"><span>방문일 <em>*</em></span><input type="date" id="nDate" value="${vnToday()}"></label>
        <label class="f"><span>시간</span><input type="time" id="nTime"></label>
        <label class="f"><span>인원</span><input type="number" id="nPpl" value="1" min="1" max="30"></label></div>
      <div id="nExWrap" hidden><button type="button" class="btn ei-per" id="nPerTg" hidden></button><div id="nExRows"></div><button type="button" class="btn sm" id="nExAdd">👥 다른 메뉴 추가 (사람마다 다르게)</button> <span class="hint" id="nExHint"></span></div>
      ${ctFields("n", "")}
      <div class="three"><label class="f"><span>손님 이름 <em>*</em></span><input id="nName"></label>
        <label class="f"><span>경로 · 언어</span><div style="display:flex;gap:6px"><select id="nSrc"><option value="kakao">카톡</option><option value="phone">전화</option><option value="etc">기타</option><option value="web">사이트</option></select><select id="nLang">${Object.entries(LANG_KO).map(([k, n]) => `<option value="${k}">${n}</option>`).join("")}</select></div></label></div>
      <label class="f"><span>요청사항</span><textarea id="nNote"></textarea></label>
      <label class="sl-ck"><input type="checkbox" id="nMk"><span><b>손님이 쿠폰·이벤트 안내 받기에 동의함</b><small>카톡·전화에서 손님이 직접 "받을게요"라고 했을 때만 체크</small></span></label>
      <label class="f"><span>상태</span><select id="nSt"><option value="requested">접수 (업체 확인 전)</option><option value="confirmed">업체 확정</option><option value="visited">이미 방문 완료</option></select></label>
      <div class="err-text" id="nErr"></div>
    </div>
    <div class="btns"><button class="btn" data-no>취소</button><button class="btn main" data-yes>${pre.save ? "예약 확정" : "등록"}</button></div></div>`;
  document.body.appendChild(d);
  const $$ = id => d.querySelector("#" + id);
  if (pre.save) {
    if (pre.shop && shopById(pre.shop)) $$("nShop").value = pre.shop;
    else $$("nShop").insertAdjacentHTML("afterbegin", `<option value="" selected>업체를 골라 주세요</option>`);
    $$("nName").value = pre.name || ""; { const o = ctSplit(pre.contact); $$("nPh").value = o.phone.join(" / "); $$("nId").value = o.id.join(" / "); $$("nEm").value = o.email.join(" / "); } $$("nSrc").value = pre.src || "etc";
    if (LANG_KO[pre.lang]) $$("nLang").value = pre.lang;
    $$("nDate").value = (pre.wish && /^\d{4}-\d\d-\d\d$/.test(pre.wish.date || "") && pre.wish.date >= vnToday()) ? pre.wish.date : ""; $$("nSt").innerHTML = `<option value="confirmed">업체 확인 끝 — 예약 확정</option><option value="requested">🏪 먼저 업체에 확인하기 (접수)</option>`; $$("nSt").value = "confirmed"; $$("nSt").closest("label").firstChild.textContent = "처리 방법"; $$("nSt").onchange = () => { const bt = d.querySelector("[data-yes]"); if (bt) bt.textContent = $$("nSt").value === "requested" ? "접수하고 업체 확인 문구 보기" : "예약 확정"; bt.classList.toggle("wide", $$("nSt").value === "requested"); }; $$("nMk").closest("label").hidden = true;
  }
  if (pre.again) {   // ↻ 같은 손님의 새 예약: 손님 정보만 · 업체 · 메뉴 · 날짜 · 시간은 비움
    const a = pre.again;
    $$("nShop").insertAdjacentHTML("afterbegin", `<option value="" selected>업체를 골라 주세요</option>`);
    $$("nName").value = a.name || ""; { const o = ctSplit(a.contact); $$("nPh").value = o.phone.join(" / "); $$("nId").value = o.id.join(" / "); $$("nEm").value = o.email.join(" / "); }
    $$("nSrc").value = "etc"; if (LANG_KO[a.lang]) $$("nLang").value = a.lang;
    $$("nPpl").value = Math.min(30, Math.max(1, +a.people || 1)); $$("nDate").value = ""; $$("nTime").value = "";
    if (a.note) { $$("nNote").value = a.note; $$("nNote").insertAdjacentHTML("afterend", `<small class="hint">지난 예약(${esc(a.noteCode || "")})에서 가져왔어요. 이번에도 맞는지 확인해 주세요.</small>`); }
  }
  const fill = () => { const sid0 = $$("nShop").value; if (sid0 && isLiteShop(sid0)) { hydrateShop(sid0).then(() => { fill(); exShow(); if (pre.save) wishApply(); }).catch(() => {}); return; } const other = $$("nShop").value === "__other"; $$("nOtherWrap").hidden = !other; const s = shopById($$("nShop").value); $$("nMenu").innerHTML = (s ? s.menu.map((m, i) => `<option value="${i}">${esc(m.name.ko)}${+m.min > 0 ? " · " + (+m.min) + "분" : ""} · ${m.price ? vnd(m.price) : "가격 상담"}</option>`).join("") : "") + `<option value="custom">직접 입력</option>`; $$("nCustomWrap").hidden = $$("nMenu").value !== "custom"; };
  // 👥 사람마다 다른 메뉴: 위 메뉴 = 첫 메뉴 (인원은 '총 인원 − 아래 추가 메뉴 인원'), 아래 줄 = 추가 메뉴와 인원
  const exOpts = () => { const s = shopById($$("nShop").value); return s ? s.menu.map((m, i) => `<option value="${i}">${esc(m.name.ko)}${+m.min > 0 ? " · " + (+m.min) + "분" : ""} · ${m.price ? vnd(m.price) : "가격 상담"}</option>`).join("") : ""; };
  const exRows = () => [...d.querySelectorAll("#nExRows .ei-r")].map(r => ({ i: +r.querySelector("select").value, q: Math.max(1, Math.floor(+r.querySelector("input").value) || 1) }));
  let per = false;
  const perCnt = () => Math.max(1, Math.floor(+$$("nPpl").value) || 1);
  const numberPer = () => d.querySelectorAll("#nExRows .ei-r.per .ei-n").forEach((e, k) => { e.textContent = (k + 2) + "번 손님"; });
  const addEx = (i, q, pp) => { const r = document.createElement("div"); r.className = "ei-r" + (pp ? " per" : "");
    r.innerHTML = pp ? `<span class="ei-n"></span><select aria-label="메뉴">${exOpts()}</select><input type="hidden" value="1">`
      : `<select>${exOpts()}</select><input type="number" min="1" max="30" value="${q || 1}" aria-label="인원"><button type="button" class="btn sm" aria-label="빼기">✕</button>`;
    if (i != null) r.querySelector("select").value = String(i);
    r.querySelector("select").onchange = exHint;
    if (!pp) { r.querySelector("input").oninput = exHint; r.querySelector("button").onclick = () => { r.remove(); exHint(); }; }
    $$("nExRows").appendChild(r); if (pp) numberPer(); exHint(); };
  const dfMenu = () => /^\d+$/.test($$("nMenu").value) ? +$$("nMenu").value : 0;
  const syncPer = () => { if (!per) return; const want = Math.max(0, perCnt() - 1), rows = d.querySelectorAll("#nExRows .ei-r");
    for (let k = rows.length; k > want; k--) rows[k - 1].remove();
    for (let k = rows.length; k < want; k++) addEx(dfMenu(), 1, true);
    numberPer(); };
  const exHint = () => { const ex = exRows(), tot = perCnt(), sx = ex.reduce((a, x) => a + x.q, 0), s = shopById($$("nShop").value), el = $$("nExHint");
    if (!ex.length) { el.textContent = ""; return; }
    const mi = /^\d+$/.test($$("nMenu").value) ? +$$("nMenu").value : -1, fm = s && s.menu[mi];
    let sum = 0, miss = !fm; if (fm) { if (fm.price) sum += fm.price * Math.max(0, tot - sx); else miss = true; }
    ex.forEach(x => { const y = s && s.menu[x.i]; if (y && y.price) sum += y.price * x.q; else miss = true; });
    const base = per ? `1번 손님은 위 메뉴 · 총 ${tot}명` : `첫 메뉴 ${tot - sx}명 + 추가 ${sx}명 = 총 ${tot}명${tot - sx < 1 ? " · 총 인원을 늘려 주세요" : ""}`;
    el.textContent = base + (sum ? ` · 예상 합계 ${vnd(sum)}${miss ? " (가격 상담 메뉴는 빼고)" : ""}` : miss ? " · 가격 상담 메뉴 포함" : ""); };
  const perUi = () => { const t = $$("nPerTg"), vis = !$$("nExWrap").hidden && perCnt() >= 2;
    if (!vis && per) { per = false; $$("nExRows").innerHTML = ""; }
    t.hidden = !vis; t.textContent = per ? "👥 모두 같은 메뉴로 하기" : "👥 사람마다 다른 메뉴로 고르기"; t.setAttribute("aria-pressed", String(per)); $$("nExAdd").hidden = per; };
  const exShow = () => { const s = shopById($$("nShop").value), ok = !!s && s.menu.length && $$("nMenu").value !== "custom"; $$("nExWrap").hidden = !ok; if (!ok) $$("nExRows").innerHTML = ""; syncPer(); perUi(); exHint(); };
  $$("nExAdd").onclick = () => addEx();
  $$("nPerTg").onclick = () => { const cur = exRows(); per = !per; $$("nExRows").innerHTML = "";
    if (per) { const list = []; cur.forEach(x => { for (let k = 0; k < x.q; k++) list.push(x.i); }); const want = Math.max(0, perCnt() - 1); for (let k = 0; k < want; k++) addEx(k < list.length ? list[k] : dfMenu(), 1, true); }
    else { const agg = new Map(); cur.forEach(x => agg.set(x.i, (agg.get(x.i) || 0) + x.q)); agg.forEach((q, i) => addEx(i, q)); }
    perUi(); exHint(); };
  $$("nPpl").oninput = () => { syncPer(); perUi(); exHint(); };
  $$("nMenu").addEventListener("change", exHint);
  // 📝 문의기록에서 가져온 희망 메뉴 · 인원 · 다른 업체 칩 (비어 있으면 그대로 두고, 값은 고칠 수 있어요)
  const wishNote = $$("nErr").insertAdjacentElement("beforebegin", Object.assign(document.createElement("div"), { className: "hint", id: "nWishNote", hidden: true }));
  const wItems = (pre.wish && Array.isArray(pre.wish.items)) ? pre.wish.items : [];
  const findIdx = (s, t) => { const w = String(t || "").trim().toLowerCase(); return !w ? -1 : s.menu.findIndex(m => [m.name.ko, m.name.en, m.name.vi].some(n => n && (String(n).toLowerCase() === w || w.includes(String(n).toLowerCase()) || String(n).toLowerCase().includes(w)))); };
  // 👥 문의기록의 사람별 메뉴 → 첫 손님은 위 메뉴, 나머지는 '다른 메뉴 추가' 줄로 (메뉴판에 없는 이름은 비워 두고 안내)
  const wishPeople = () => { const s = shopById($$("nShop").value); if (!s || wItems.length < 2) return "";
    const idx = wItems.map(x => findIdx(s, x.menu)), i0 = idx[0], miss = wItems.map((x, k) => idx[k] < 0 ? (x.menu || "메뉴 미정") : "").filter(Boolean), cnt = {};
    $$("nPpl").value = wItems.length; $$("nExRows").innerHTML = "";
    if (i0 >= 0) { $$("nMenu").value = String(i0); $$("nCustomWrap").hidden = true; }
    idx.forEach(k => { if (k >= 0 && k !== i0) cnt[k] = (cnt[k] || 0) + 1; }); exShow();
    Object.entries(cnt).forEach(([k, q]) => addEx(+k, q));
    const lines = wItems.map((x, k) => `${k + 1}. ${esc(x.menu || "메뉴 미정")}${x.time ? " · " + esc(x.time) : ""}${idx[k] < 0 ? " <b>(메뉴판에 없음)</b>" : ""}`).join("<br>");
    if (i0 < 0) { $$("nMenu").insertAdjacentHTML("afterbegin", `<option value="" selected>— 메뉴를 골라 주세요 —</option>`); $$("nMenu").value = ""; }
    exHint(); return `👥 문의기록의 사람별 희망 (직접 확인하고 고쳐 주세요)<br>${lines}${miss.length ? "<br>메뉴판에 없는 이름은 비워 두었어요. 위 메뉴나 '다른 메뉴 추가'에서 골라 주세요." : ""}`; };
  const wishMenu = () => { const w = String((pre.wish && pre.wish.menu) || "").trim().toLowerCase(), s = shopById($$("nShop").value); if (!w || !s) return "";
    const i = s.menu.findIndex(m => [m.name.ko, m.name.en, m.name.vi].some(n => n && (String(n).toLowerCase() === w || w.includes(String(n).toLowerCase()) || String(n).toLowerCase().includes(w))));
    if (i >= 0) { $$("nMenu").value = String(i); $$("nCustomWrap").hidden = true; return ""; }
    $$("nMenu").insertAdjacentHTML("afterbegin", `<option value="" selected>— 메뉴를 골라 주세요 —</option>`); $$("nMenu").value = ""; exShow();
    return `문의기록의 희망 메뉴 '${esc(pre.wish.menu)}' 는 이 업체 메뉴판에 없어서 비워 뒀어요. 메뉴를 골라 주세요.`; };
  const wishApply = () => { wishNote.hidden = true; const pm = wishPeople(), m = pm || wishMenu(); if (m) { wishNote.innerHTML = m; wishNote.hidden = false; } };
  if (pre.save && pre.wish) { const n = +pre.wish.people; if (n >= 1 && n <= 30) $$("nPpl").value = n; if (/^([01]\d|2[0-3]):[0-5]\d$/.test(pre.wish.time || "")) $$("nTime").value = pre.wish.time; }
  if (pre.save && pre.shops && pre.shops.length > 1) {
    const row = document.createElement("div"); row.className = "hint"; row.id = "nShopChips";
    row.innerHTML = "이 손님이 기록한 다른 업체: " + pre.shops.filter(id => id !== $$("nShop").value && shopById(id)).map(id => `<button type="button" class="btn sm" data-sc="${esc(id)}">${esc(shopById(id).name.ko)}</button>`).join(" ");
    $$("nShop").closest("label").insertAdjacentElement("afterend", row);
    row.querySelectorAll("[data-sc]").forEach(x => x.onclick = () => { $$("nShop").value = x.dataset.sc; $$("nShop").dispatchEvent(new Event("change")); });
  }
  fill(); $$("nShop").onchange = () => { $$("nExRows").innerHTML = ""; fill(); exShow(); wishApply(); }; $$("nMenu").onchange = () => { $$("nCustomWrap").hidden = $$("nMenu").value !== "custom"; exShow(); }; exShow(); if (pre.save) wishApply();
  if (pre.again) { $$("nMenu").insertAdjacentHTML("afterbegin", `<option value="" selected>— 메뉴를 골라 주세요 —</option>`); $$("nMenu").value = ""; $$("nCustomWrap").hidden = true; }
  // ⚠ 영업시간 · 쉬는 날 · 마지막 예약 시간 경고 (막지 않고 알려만 줘요)
  const twWarn = $$("nErr").insertAdjacentElement("beforebegin", Object.assign(document.createElement("div"), { className: "hint", id: "nTwWarn", hidden: true }));
  const twCheck = () => { let h = ""; try { if (typeof twBadge === "function" && $$("nDate").value && $$("nTime").value) { const s = shopById($$("nShop").value), m = s && s.menu[+$$("nMenu").value]; h = twBadge({ status: "requested", visit_date: $$("nDate").value, visit_time: $$("nTime").value, shop_id: $$("nShop").value, menu_min: (m && +m.min) || 60 }); } } catch (e) {}
    twWarn.hidden = !h; twWarn.innerHTML = h ? `⚠ 업체 영업시간을 확인해 주세요 ${h} <small>· 막지 않아요. 손님과 확인하고 그대로 등록해도 돼요.</small>` : ""; };
  ["nShop", "nMenu", "nDate", "nTime"].forEach(k => { $$(k).addEventListener("change", twCheck); $$(k).addEventListener("input", twCheck); }); twCheck();
  d.querySelector("[data-no]").onclick = () => d.remove();
  let noShopOk = false; $$("nShop").addEventListener("change", () => { noShopOk = false; });
  d.querySelector("[data-yes]").onclick = async () => {
    const s = shopById($$("nShop").value);
    const mi = $$("nMenu").value, other = $$("nShop").value === "__other", oName = $$("nOtherName").value.trim();
    const m = !s && !other ? null : mi === "custom" || other ? { name: { ko: $$("nMenuName").value.trim() }, min: null, price: num($$("nPrice").value) } : s.menu[+mi];
    if (!s && !other) { $$("nErr").textContent = "업체를 골라 주세요."; return; }
    if (other && !oName) { $$("nErr").textContent = "업체 이름을 적어 주세요."; return; }
    // 등록하지 않은 업체(업체 ID 없음)는 수수료율 · 정산 · 업체 알림이 붙지 않아요 → 저장 전에 경고하고, '업체 없이 저장'을 직접 한 번 더 눌러야 저장해요
    if (other && !noShopOk) { noShopOk = true; $$("nErr").textContent = "업체가 등록돼 있지 않아요. 업체 목록에서 고른 뒤 저장해 주세요. (없는 업체라면 '업체 없이 저장'을 눌러 주세요 · 수수료율은 직접 넣어야 해요)"; d.querySelector("[data-yes]").textContent = "업체 없이 저장"; return; }
    if ((pre.save || pre.again) && !$$("nDate").value) { $$("nErr").textContent = "방문일을 골라 주세요."; return; }
    if (!$$("nName").value.trim()) { $$("nErr").textContent = "손님 이름을 적어 주세요."; return; }
    if (mi === "" || !m || !m.name.ko) { $$("nErr").textContent = "메뉴를 골라 주세요."; return; }
    const ppl = Math.max(1, +$$("nPpl").value || 1);
    const row = { shop_id: other ? null : s.id, shop_name: other ? oName : s.name.ko, menu_name: m.name.ko, menu_min: m.min || null, unit_price: m.price || null, people: ppl,
      list_price: m.price ? m.price * ppl : null, visit_date: $$("nDate").value || null, visit_time: $$("nTime").value || null,
      customer_name: $$("nName").value.trim(), contact: ctRead("n"), note: $$("nNote").value, lang: $$("nLang").value,
      source: $$("nSrc").value, status: $$("nSt").value, commission_rate: other ? (parseFloat($$("nOtherRate").value) || 0) : rateOf(s.id), marketing_ok: $$("nMk").checked };
    if (pre.customerId) row.customer_id = pre.customerId;   // ↻ 이 손님으로 새 예약: 연락처가 없어도 같은 손님에 묶어요 (연락처가 있으면 DB 가 연락처로 묶어요)
    const ex = $$("nExWrap").hidden ? [] : exRows();
    if (ex.length) {   // 👥 사람마다 다른 메뉴
      const first = ppl - ex.reduce((a, x) => a + x.q, 0); if (first < 1) { $$("nErr").textContent = "추가 메뉴 인원이 총 인원보다 많아요. 총 인원을 늘려 주세요."; return; }
      const its = BKI.merge([{ name: m.name.ko, names: m.name.en || m.name.vi ? m.name : null, min: +m.min || 0, price: m.price || null, qty: first }, ...ex.map(x => { const y = s.menu[x.i]; return { name: y.name.ko, names: y.name, min: +y.min || 0, price: y.price || null, qty: x.q }; })]);
      if (its.length > 1) Object.assign(row, BKI.sum(its), { items: BKI.store(its) });
    }
    if (!pre.customerId && !String(row.contact || "").trim() && typeof dupOthers === "function") {   // 같은 이름의 손님이 있으면 이름만 보고 묶지 않고 직접 고르게 해요
      const same = dupOthers(row.customer_name, false);
      if (same.length) { const pick = await askSameName(row.customer_name, same); if (pick === false) return; if (pick) row.customer_id = pick; }
    }
    const yes = d.querySelector("[data-yes]"); yes.disabled = true;   // 두 번 눌러도 한 번만
    try {
      if (pre.save) { const b = await pre.save(row); d.remove(); openBooking(b.id); return; }
      const b = await q(sb.from("bookings").insert(row).select().single(), "예약 등록");
      BOOKINGS.unshift(b); d.remove(); toast(`${b.code} 예약을 등록했어요${String(row.contact || "").trim() ? "" : " · 연락처가 없어요. 나중에라도 받아 두세요"}`); openBooking(b.id);
    } catch (e) { yes.disabled = false; }
  };
}

/* ===== 같은 이름의 손님 고르기: 연락처 없이 같은 이름으로 예약을 만들 때 (이름만으로는 자동으로 묶지 않아요) ===== */
function askSameName(name, list) {
  return new Promise(res => {
    const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 400;
    const nBk = c => BOOKINGS.filter(b => b.customer_id === c.id).length;
    d.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 32px))"><h2>같은 이름의 손님이 ${list.length}명 있어요</h2>
      <p class="hint"><b>${esc(name)}</b> 님 예약이에요. 맞는 분을 골라 주세요. 이름만 보고 자동으로 묶지 않아요.</p>
      <div id="snList">${list.map(c => `<button type="button" class="btn" data-sn="${esc(c.id)}" style="display:flex;width:100%;justify-content:space-between;gap:8px;margin-bottom:6px;text-align:left"><span style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap"><b>${esc(c.name || "")}</b>${typeof custTag === "function" ? custTag(c.id) : ""}</span><small class="hint nw">${c.contact ? "연락처 있음" : "연락처 없음"} · 예약 ${nBk(c)}건</small></button>`).join("")}</div>
      <button type="button" class="btn main" data-sn="new" style="width:100%">＋ 이 중 아무도 아니에요 (새 손님으로)</button>
      <div class="btns"><button class="btn" data-sn="cancel">닫기</button></div></div>`;
    d.onclick = e => { const b = e.target.closest("[data-sn]"); if (!b && e.target !== d) return; const v = b ? b.dataset.sn : "cancel"; d.remove(); res(v === "cancel" ? false : v === "new" ? null : v); };
    document.body.appendChild(d);
  });
}
/* ===== ↻ 이 손님으로 새 예약 (손님 정보만 이어받고 업체 · 메뉴 · 날짜 · 시간은 새로) ===== */
// 같은 손님은 연락처로 묶여요 (DB 트리거 bookings_crm) → 연락처를 그대로 넣으면 같은 손님 기록에 이어져요
const againOk = b => !IS_FIELD() && !!b && !!b.customer_id;   // 연락처가 없어도 손님 번호(customer_id)로 같은 손님에 묶여요
function againPre(cid, b0) {
  const c = typeof CUSTOMERS !== "undefined" ? CUSTOMERS.find(x => x.id === cid) : null;
  const bs = BOOKINGS.filter(b => b.customer_id === cid).sort((x, y) => String(y.created_at || "").localeCompare(String(x.created_at || "")));
  const last = b0 || bs[0] || null, withNote = (last && last.note ? last : bs.find(b => b.note && String(b.note).trim())) || null;
  return { name: (c && c.name) || (last && last.customer_name) || "", contact: (c && c.contact) || (last && last.contact) || "", lang: (c && c.lang) || (last && last.lang) || "",
    people: last ? last.people : 1, note: withNote ? String(withNote.note).trim() : "", noteCode: withNote ? withNote.code : "" };
}
function newBookingAgain(cid, b0) {
  if (IS_FIELD()) return;
  const a = againPre(cid, b0);
  newBooking({ title: "↻ 새 예약 · " + (a.name || "손님"), again: a, customerId: cid });
}

/* ===== 정산 ===== */
let setMonth = null;
// 정산서 옆 '같은 그룹' 표시 (그룹 계약 업체 · 정산은 업체 단위 그대로) · 그룹 정보를 처음 한 번만 불러와요
function cgTagS(id) { return (typeof cgTag === "function" ? cgTag(id) : "") + ctTagS(id); }
// 계약을 마친 업체 표시 (정산 화면) — 전자서명 완료(🧪 테스트 제외 · 그룹 계약은 적용 업체까지) 또는 '서명 받음으로 표시'한 업체 · 관리자만 읽어요
let CT_OK = null, CT_DATE = {}, CT_AT = {};   // CT_AT: 업체별 가장 이른 서명 시각(ms)
async function ctLoad() {
  try {
    const [c, cs] = await Promise.all([
      fetchAll(() => sb.from("contracts").select("id,shop_id,signed_at,is_test").not("signed_at", "is", null).eq("is_test", false).order("id")),
      fetchAll(() => sb.from("contract_shops").select("contract_id,shop_id").order("contract_id").order("shop_id"))]);
    const set = new Set(), ok = new Map(), dates = {}, ats = {};
    const vnDay = t => { const d = new Date(new Date(t).getTime() + 7 * 36e5); return isNaN(d) ? null : d.toISOString().slice(0, 10); };
    const put = (sid, t) => { const d = vnDay(t); if (sid && d && (!dates[sid] || d < dates[sid])) dates[sid] = d; const ms = new Date(t).getTime(); if (sid && isFinite(ms) && (ats[sid] == null || ms < ats[sid])) ats[sid] = ms; };
    if (!c.error) (c.data || []).forEach(r => { ok.set(r.id, r.signed_at); if (r.shop_id) { set.add(r.shop_id); put(r.shop_id, r.signed_at); } });
    if (!cs.error) (cs.data || []).forEach(r => { if (ok.has(r.contract_id)) { set.add(r.shop_id); put(r.shop_id, ok.get(r.contract_id)); } });
    CT_DATE = dates; CT_AT = ats; CT_OK = set;
  } catch (e) { CT_OK = new Set(); }
}
// ===== 가상 / 실제 분류: 한 기준 — 방문 일시(베트남 시간) < 업체의 '수수료 적용 시작 일시' 이면 가상 수수료 · 같거나 뒤면 실제 (서버 fee_start_at · booking_virtual 과 같은 규칙 · universe209) =====
//  시작 일시 = ① 계약 정보 '수수료 적용 시작 일시'(feeStart) → ② 서명 시각(없으면 '서명 받음' 표시 날짜 00:00)과 계약일 칸 00:00 중 더 늦은 쪽 → ③ 없으면 시작 일시 없음(=가상)
//  안전 장치: 서명 기록이 없고 수수료율이 비어 있거나 0 이면 ②는 만들지 않아요 (계약일 칸이 있어도 가상) · 방문 시각을 읽을 수 없으면 가상 · 정산 방식 '간편 고정'은 항상 가상, '일반 고정'은 항상 실제
const VN_MS = 7 * 36e5;
function vnMs(date, time) {   // 'YYYY-MM-DD' (+ 'HH:MM') → epoch ms (베트남 시간) · 읽을 수 없으면 null · time 이 undefined 면 00:00
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date || ""); if (!m) return null;
  let h = 0, mi = 0;
  if (time !== undefined) { const t = /^\s*(\d{1,2}):(\d{2})/.exec(time || ""); if (!t) return null; h = +t[1]; mi = +t[2]; if (h > 23 || mi > 59) return null; }
  return Date.UTC(+m[1], +m[2] - 1, +m[3], h, mi) - VN_MS;
}
const vnDateOf = ms => new Date(ms + VN_MS).toISOString().slice(0, 10);
const vnStampOf = ms => { const d = new Date(ms + VN_MS).toISOString(); return d.slice(0, 10) + " " + d.slice(11, 16); };
function parseFee(v) {   // 직접 입력한 일시 (2026-12-31T09:00 · 시간대가 없으면 베트남 시간 · 날짜만이면 00:00)
  const t = String(v || "").trim(); if (!t) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) return vnMs(t);
  const m = /^(\d{4}-\d{2}-\d{2})[T ](\d{2}:\d{2})(:\d{2})?$/.exec(t); if (m) return vnMs(m[1], m[2]);
  if (/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2})?(Z|[+-]\d{2}(:?\d{2})?)$/.test(t)) { const ms = Date.parse(t.replace(" ", "T")); return isFinite(ms) ? ms : null; }
  return null;
}
function feeStartInfo(id) {   // { ms, src } 또는 null (시작 일시 없음)
  if (!id) return null;
  const c = typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract || {};
  const fs = parseFee(c.feeStart); if (fs != null) return { ms: fs, src: "직접 입력" };
  let sg = CT_AT[id] != null ? CT_AT[id] : null, sgSrc = "서명 시각";
  if (sg == null && /^\d{4}-\d{2}-\d{2}/.test(String(c.signedAt || ""))) { sg = vnMs(String(c.signedAt).slice(0, 10)); sgSrc = "서명 받음 표시 날짜"; }
  const rate = typeof rateOf === "function" ? +rateOf(id) || 0 : 0;
  if (sg == null && !(rate > 0)) return null;   // 안전 장치
  const dm = /^\d{4}-\d{2}-\d{2}$/.test(c.date || "") ? vnMs(c.date) : null;
  const cand = [sg, dm].filter(x => x != null); if (!cand.length) return null;
  const ms = Math.max(...cand); return { ms, src: ms === sg ? sgSrc : "계약일 00:00" };
}
// 날짜만 보는 표시용 (YYYY-MM-DD) — 수수료 적용 시작 일시의 날짜
function startDateOf(id) { const i = feeStartInfo(id); return i ? vnDateOf(i.ms) : null; }
// 방문이 시작 일시 전인가 (시작 일시가 없으면 false · 방문 시각을 읽을 수 없으면 true)
function preStart(b) {
  const i = b && b.shop_id ? feeStartInfo(b.shop_id) : null; if (!i || !b.visit_date) return false;
  const v = vnMs(b.visit_date, b.visit_time || ""); return v == null ? true : v < i.ms;
}
window.startDateOf = startDateOf; window.preStart = preStart; window.feeStartInfo = feeStartInfo; window.vnStampOf = vnStampOf;
// 가상(미입점 시기)인가 — true 가상 · false 실제 · null 계약 정보를 아직 못 읽음 (time 을 안 주면 날짜만 비교: 시작일의 날짜보다 앞이면 가상)
function lightOf(id, date, time) {
  if (!id) return true;
  const c = typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract;
  const mode = c && c.settleMode;
  if (mode === "light") return true;
  if (mode === "full") return false;
  if (CT_OK === null) return null;
  const i = feeStartInfo(id); if (!i) return true;
  if (!date) return false;
  if (time === undefined) return date < vnDateOf(i.ms);
  const v = vnMs(date, time || ""); return v == null ? true : v < i.ms;
}
window.lightOf = lightOf;
// 계약 상태 (정산서 업체 이름 옆): ok 계약됨(입점일 + 수수료율) · pre 계약 전 · check ⚠ 확인 필요('계약됨' 서명은 있는데 수수료율 미정 또는 입점일 없음) · null 아직 못 읽음
function ctState(id) {
  if (!id || CT_OK === null) return null;
  const c = typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract;
  const signed = CT_OK.has(id) || !!(c && c.signedAt), start = startDateOf(id), rate = typeof rateOf === "function" ? +rateOf(id) || 0 : 0;
  if (signed && (!rate || !start)) return { k: "check", start, rate, why: [!rate ? "수수료율 미정" : "", !start ? "입점일 없음" : ""].filter(Boolean).join(" · ") };
  if (start && rate) return { k: "ok", start, rate };
  return { k: "pre", start, rate };
}
window.ctState = ctState;
function ctTagS(id) {
  const st = ctState(id); if (!st) return "";
  return st.k === "ok" ? ` <span class="ct-chip ok" title="입점일과 수수료율이 있어요">✅ 계약됨</span>`
    : st.k === "check" ? ` <span class="ct-chip chk" title="${esc(st.why)}">⚠ 확인 필요</span>`
    : ` <span class="ct-chip pre" title="입점일 또는 수수료율이 없어요">계약 전</span>`;
}
// 예전 '0원 입금 완료' 줄 분류 (화면에서만 · 정산서 줄은 그대로): 입점일 전 방문이거나 입점일 없음 → 미입점 · 가상 / 입점일 이후 방문이 있음 → 입점 시기 · 금액 안 적음
function zeroInfo(s) {
  if (!s || s.status !== "paid" || +s.total_paid || +s.total_commission) return null;
  const bks = BOOKINGS.filter(b => b.settlement_id === s.id), start = startDateOf(s.shop_id);
  const post = bks.filter(b => start && b.visit_date && b.visit_date >= start);
  return { k: post.length ? "post" : "pre", n: bks.length || +s.booking_count || 0, post: post.length, bks: post };
}
const zeroSt = s => { const z = zeroInfo(s); return !z && preNoFee(s) ? `<span class="ct-chip virt" title="계약 전 업체라 실제 수수료는 ₫0이에요 · 아래 가상 수수료는 화면 예상이에요">미입점(가상) · 수수료 예상</span>` : !z ? `<span class="st settled">입금 완료</span>` : z.k === "post" ? `<span class="ct-chip chk" title="입점일 이후 방문인데 금액을 안 적은 0원 줄이에요 · 실제 입금이 아니에요">⚠ 0원 · 입점 시기 금액 안 적음</span>` : `<span class="ct-chip virt" title="실제 입금이 아니라 예전에 0원으로 한꺼번에 처리한 줄이에요">예전 0원 처리 · 미입점(가상)</span>`; };
// ₫0 줄 아래 '예상' 표시 (화면 전용 · 실제 결제액 · 수수료 · DB 는 그대로 · 가상 합계에만 들어가요)
const zx = s => {
  if (!zeroInfo(s) || typeof window.lsZeroEst !== "function") return "";
  const e = window.lsZeroEst(s); if (!e) return "";
  const warn = e.cur ? ` <span title="예약에 저장된 가격이 없어 지금 가격표로 계산했어요 · 예약 당시 가격과 다를 수 있어요">※</span>` : "";
  return e.kind === "sure" ? `<div class="zx sure" title="화면에서만 보여요 · 정산 · 매출에는 안 들어가요">예상 ${vnd(e.amt)} · ${esc(e.src)}${warn}</div>`
    : e.kind === "assume" ? `<div class="zx assume" title="화면에서만 보여요 · 정산 · 매출에는 안 들어가요">가정 ${vnd(e.amt)} · ${esc(e.src)}</div>`
    : `<div class="zx none">금액 없음</div>`;
};
// 0원 정정으로 취소된 줄의 확정 금액 · 수수료 (예약에 저장된 값 · 결제액 · 수수료 칸에 보여 줘요)
const corrOf = s => {
  if (s.status !== "void" || s.kind !== "each" || !/0원 처리 정정/.test(s.memo || "")) return null;
  const bb = BOOKINGS.find(y => y.id === s.booking_id); if (!bb || !(+bb.paid_amount > 0)) return null;
  return { bb, amt: +bb.paid_amount, fee: +bb.commission || 0, virt: typeof window.lsIsVirt === "function" ? window.lsIsVirt(bb) : preStart(bb) };
};
const corrPaid = s => { const c = corrOf(s); return c ? `<div class="zx ${c.virt ? "sure" : ""}">확정 ${vnd(c.amt)}</div>` : ""; };
const corrFee = s => { const c = corrOf(s); if (!c || !c.fee) return ""; const rt = Math.round(c.fee / c.amt * 1000) / 10; return `<div class="zx ${c.virt ? "sure" : ""}">${c.virt ? "가상" : "확정"} ${vnd(c.fee)} · ${rt}%</div>`; };
// 취소됨 줄 옆 설명 (화면 전용) · 되살릴 수 있는지와 같은 기준
const voidWhy = s => {
  if (s.status !== "void" || s.kind !== "each") return "";
  const chip = (cls, tx, tt) => `<br><span class="ct-chip ${cls}" title="${esc(tt)}">${tx}</span>`;
  if (/0원 처리 정정/.test(s.memo || "")) {
    const c = corrOf(s), st = !c ? "" : c.virt ? (c.bb.status === "settled" ? "계약 전 방문 → 가상 수익 (위 줄이 입금 완료로 기록돼 있어요)" : "계약 전 방문 → 가상 수익으로 반영 (건별 정산 아님)") : c.bb.status === "settled" ? "입금 완료" : c.bb.status === "visited" ? "입금 대기 (건별 정산)" : esc(c.bb.status);
    return chip("pre", "금액 확정으로 정정됨", "예전 0원 줄을 실제 금액으로 확정하면서 취소된 기록이에요 · 확정한 금액은 예약에 저장돼 있어요") + (st ? `<div class="zx ${c.virt ? "sure" : ""}" style="text-align:left;white-space:normal">${st}</div>` : "");
  }
  const b = BOOKINGS.find(y => y.id === s.booking_id); if (!b) return chip("pre", "예약 확인 불가", "예약이 화면에 불러와지지 않았어요");
  if (SETTLES.some(x => x.id !== s.id && x.booking_id === s.booking_id && x.status !== "void") || (b.settlement_id && b.settlement_id !== s.id)) return chip("ok", "✅ 이미 반영됨", "같은 예약이 다른 정산 줄로 이미 반영돼 있어요");
  if (b.status === "cancelled") return chip("pre", "예약 취소됨", "예약 자체가 취소돼서 정산할 것이 없어요");
  return canRestore(s) ? chip("chk", "되살릴 수 있어요", "버튼을 누르면 입금 완료로 되돌려요") : chip("pre", "예약이 바뀜", "예약의 결제액 · 수수료가 줄과 달라졌어요");
};
// 미입점(계약 전) 업체 줄의 가상 수수료 (수수료 ₫0 · 결제액 있음 · 화면 전용 · 정산 · 매출에는 안 들어가요)
// 지금은 계약된 업체인데 이 줄은 입점일 전에 방문한 건 → 가상 처리 대상이라는 구분 태그 (화면 전용)
const preVisitOf = s => {   // 계약한 업체인데 이 줄은 입점일 전에 방문한 건이면 입점일(YYYY-MM-DD), 아니면 ""
  if (s.status === "void" || typeof ctState !== "function" || (ctState(s.shop_id) || {}).k !== "ok") return "";
  const st = startDateOf(s.shop_id); if (!st) return "";
  const bks = BOOKINGS.filter(b => b.settlement_id === s.id || (s.booking_id && b.id === s.booking_id));
  const pre = bks.length ? bks.some(b => b.visit_date && b.visit_date < st) : (s.month && s.month < st.slice(0, 7));
  return pre ? st : "";
};
const preVisitTag = s => {
  const st = preVisitOf(s);
  return st ? ` <span class="ct-chip virt" title="입점일(${esc(st)}) 전에 방문한 건이라 가상 정산으로 넘어가요">계약 전 방문</span>` : "";
};
// 입금 완료로 기록돼 있지만 입점일 전 방문이라 실제 수수료로 보면 안 되는 줄 (상태 칸 표시 · 화면 전용)
const preVisitSt = s => { const st = s.status === "paid" ? preVisitOf(s) : ""; return st ? `<br><span class="ct-chip virt" title="입금 완료로 기록돼 있지만 입점일(${esc(st)}) 전에 방문한 건이에요 · 실제 수수료가 아니라 가상 수익으로 봐야 해요 · [입금 취소]를 누르면 가상 쪽으로 돌아가요">가상 처리 대상 · 계약 전 방문</span>` : ""; };
// 계약 전 업체인데 결제액만 있고 수수료는 ₫0인 입금 완료 줄 (실제 수수료가 아니라 예상으로 봐요)
const preNoFee = s => s.status === "paid" && +s.total_paid > 0 && !+s.total_commission && typeof ctState === "function" && (ctState(s.shop_id) || {}).k === "pre";
const zv = s => {
  if (s.status === "void" || !(+s.total_paid > 0) || +s.total_commission || typeof window.lsVirtOf !== "function" || typeof window.lsIsVirt !== "function") return "";
  const bks = BOOKINGS.filter(b => b.settlement_id === s.id || (s.booking_id && b.id === s.booking_id)); let v, rt = typeof window.lsRateOf === "function" ? window.lsRateOf(bks[0] || { shop_id: s.shop_id }) : 0;
  if (bks.length && bks.every(b => window.lsIsVirt(b))) { v = window.lsVirtOf(bks); if (!v.n) return ""; }
  else if (!bks.length && preNoFee(s)) v = { virt: Math.round(+s.total_paid * rt / 100) };   // 예약이 연결 안 된 줄은 줄의 결제액으로 계산
  else return "";
  return `<div class="zx sure" title="화면에서만 보여요 · 정산 · 매출에는 안 들어가요 · 미입점·가상 탭 숫자에 들어가요">가상 ${vnd(v.virt)}${rt ? ` · ${rt}% 가정` : ""}</div>`;
};
// ₫0 줄의 예상 수수료 (화면 전용 · 예상 금액 × 수수료율 · 실제 수수료 · DB 는 그대로)
const zf = s => {
  if (!zeroInfo(s) || typeof window.lsZeroEst !== "function") return "";
  const e = window.lsZeroEst(s); if (!e || e.amt == null || e.fee == null) return "";
  return `<div class="zx ${e.kind === "assume" ? "assume" : "sure"}" title="화면에서만 보여요 · 정산 · 매출에는 안 들어가요 · 수수료율은 예약 → 업체 → 기본 순서예요">${e.kind === "assume" ? "가정" : "예상"} ${vnd(e.fee)}${e.rate ? ` · ${e.rate}%` : ""}</div>`;
};
const code4 = b => String(b.code || "").slice(-4);
const bkInfo = s => { if (s.kind !== "each") return ""; const b = BOOKINGS.find(x => x.settlement_id === s.id) || (s.booking_id ? BOOKINGS.find(x => x.id === s.booking_id) : null); return b ? `<br><span class="hint zbk" data-zbk="${b.id}" role="link" tabindex="0" title="예약 상세 열기">${esc(b.visit_date || "")} · ${esc(b.customer_name || "-")} · ${+b.people || 1}명 · ${esc(b.menu_name || "-")} · #${esc(code4(b))}</span>` : ""; };
// 취소된 건별 줄을 되살릴 수 있나 (서버 settle_one_restore 와 같은 조건 · 예약을 못 찾으면 확인할 수 없으니 버튼을 숨김)
const canRestore = s => {
  if (s.kind !== "each" || s.status !== "void" || /0원 처리 정정/.test(s.memo || "")) return false;
  const b = BOOKINGS.find(y => y.id === s.booking_id); if (!b) return false;
  return b.status === "visited" && !b.settlement_id && Number(b.paid_amount || 0) === Number(s.total_paid || 0) && Number(b.commission || 0) === Number(s.total_commission || 0)
    && !SETTLES.some(x => x.id !== s.id && x.booking_id === s.booking_id && x.status !== "void");
};
const undoLbl = s => zeroInfo(s) ? "0원 처리 되돌리기" : "입금 취소";
let SETT_VOID = false;   // 정산서 표: 취소된 줄 함께 보기
// 정산서 표에 안 넣는 줄 = 계약 전(가상) · 옛 0원 처리 줄 (건별 · 입금 완료) — 기록은 그대로 두고 '미입점 · 가상' 탭의 '옛 0원 처리 기록'에서 봐요
const rowVirt = s => {
  if (s.status !== "paid" || s.kind !== "each") return false;
  if (zeroInfo(s) || preNoFee(s)) return true;
  const bks = BOOKINGS.filter(b => b.settlement_id === s.id || (s.booking_id && b.id === s.booking_id));
  return bks.length > 0 && bks.every(b => !!b.shop_id && lightOf(b.shop_id, b.visit_date, b.visit_time || "") === true);
};
window.settleOldRows = () => SETTLES.filter(rowVirt);
async function rpcSettle(fn, args, msg) { const r = await sb.rpc(fn, args); if (r.error) { dbErr(r.error); return; } await Promise.all([loadSettles(), loadBookings()]); drawSettle(); toast(msg); }
function settleUndo(id) {   // 건별 입금 확인 취소 · 옛 0원 처리 되돌리기 (같은 동작)
  const st = SETTLES.find(y => y.id === id), zr = st && zeroInfo(st);
  confirmBox(zr ? "예전 0원 처리를 되돌릴까요?" : "건별 입금 확인을 취소할까요?", () => rpcSettle("settle_one_undo", { p_id: id }, "입금 전으로 되돌렸어요. 예약은 다시 '방문 완료'예요."),
    zr ? "실제 입금이 아니라 예전에 0원으로 처리해 둔 기록이에요. 되돌리면 예약이 '방문 완료'로 돌아가고, 이 줄은 '취소됨'으로 남아요. 계약 전 방문이면 가상 수수료로만 잡혀요." : "기록은 '취소됨'으로 남아요.", zr ? "0원 처리 되돌리기" : "되돌리기");
}
window.settleUndo = settleUndo;
// 취소된 줄에 마우스를 올렸을 때 보이는 설명 (줄에는 안 적어요)
const voidTip = s => {
  if (s.status !== "void") return "";
  if (/0원 처리 정정/.test(s.memo || "")) return "예전 0원 줄을 실제 금액으로 확정하면서 취소된 기록이에요 · 확정한 금액은 예약에 저장돼 있어요";
  if (s.kind !== "each") return "취소된 정산서예요 · 기록은 남아 있어요";
  const b = BOOKINGS.find(y => y.id === s.booking_id); if (!b) return "예약이 화면에 불러와지지 않았어요";
  if (SETTLES.some(x => x.id !== s.id && x.booking_id === s.booking_id && x.status !== "void") || (b.settlement_id && b.settlement_id !== s.id)) return "같은 예약이 다른 정산 줄로 이미 반영돼 있어요";
  if (b.status === "cancelled") return "예약 자체가 취소돼서 정산할 것이 없어요";
  return canRestore(s) ? "[되살리기]를 누르면 입금 완료로 되돌려요" : "예약의 결제액 · 수수료가 줄과 달라져서 되살릴 수 없어요";
};
let CG_SETTLE_ASKED = false;
function drawSettle() {
  if (!CG_SETTLE_ASKED && !(typeof IS_FIELD === "function" && IS_FIELD())) { CG_SETTLE_ASKED = true; UD_LAZY.ensure("cgroup").then(() => cgLoad()).then(() => ctLoad()).then(() => { if (TAB === "settle") drawSettle(); }).catch(() => {}); }
  const months = [...new Set([vnMonth(), addMonth(vnMonth(), -1), ...BOOKINGS.map(b => (b.visit_date || "").slice(0, 7)).filter(Boolean)])].sort().reverse();
  setMonth = setMonth || addMonth(vnMonth(), -1);
  const pend = BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id && (b.visit_date || "").startsWith(setMonth) && lightOf(b.shop_id, b.visit_date, b.visit_time || "") !== true);   // 계약 전 방문은 미입점 정산 · 가상 수수료 쪽
  const groups = {};
  pend.forEach(b => (groups[b.shop_id || "-"] = groups[b.shop_id || "-"] || []).push(b));
  const older = BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id && (b.visit_date || "") < setMonth + "-01" && lightOf(b.shop_id, b.visit_date, b.visit_time || "") !== true);
  const openInM = BOOKINGS.filter(b => isOpenSt(b.status) && (b.visit_date || "").startsWith(setMonth) && (b.visit_date || "") < vnToday());
  // 업체별 받을 돈
  const owe = {};
  BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id).forEach(b => { const k = b.shop_id || "-"; owe[k] = owe[k] || { unb: 0, bil: 0 }; owe[k].unb += +b.commission || 0; });
  SETTLES.filter(s => s.status === "billed").forEach(s => { const k = s.shop_id || "-"; owe[k] = owe[k] || { unb: 0, bil: 0 }; owe[k].bil += +s.total_commission || 0; });
  // 💰 건별 정산: 방문 완료 1건마다 입금 확인 (계약서 제5조 — 처음에는 건별)
  const each = BOOKINGS.filter(b => b.status === "visited" && !b.settlement_id && lightOf(b.shop_id, b.visit_date, b.visit_time || "") !== true).sort((x, y) => (x.visit_date || "").localeCompare(y.visit_date || ""));
  const eachDone = SETTLES.filter(s => s.kind === "each" && s.status === "paid" && !rowVirt(s)).slice(0, 8);
  // '입점일 ○○ · 이 달 예약 중 입점 시기 N건 / 미입점 시기 M건'
  const stSplit = id => { const sd = id !== "-" ? startDateOf(id) : null; if (!sd) return ""; const m = BOOKINGS.filter(b => b.shop_id === id && b.status === "visited" && (b.visit_date || "").startsWith(setMonth)); const n1 = m.filter(b => b.visit_date >= sd).length; return `<br><span class="hint">입점일 ${esc(sd)} · 이 달 입점 시기 ${n1}건 / 미입점 시기 ${m.length - n1}건</span>`; };
  const ago = d => d ? Math.max(0, Math.round((new Date(vnToday()) - new Date(d)) / 864e5)) : 0;
  $("tab-settle").innerHTML = `
    <h2 class="sec">💰 건별 정산 <small>손님 1건마다 수수료 입금 확인 · 처음 시작한 가게는 이렇게 해요</small></h2>
    ${each.length ? `<div class="each-list">
      ${each.map(b => { const d = ago(b.visit_date), late = d > 7;
        return `<div class="each-row${late ? " late" : ""}"><div class="each-main"><b>${esc(shopName(b))}</b>${cgTagS(b.shop_id)} <span class="hint">${esc(b.code || "")}</span>
            <small>${esc(b.visit_date || "")} 방문 · <span class="${late ? "err-text" : ""}">${d ? d + "일 지남" : "오늘"}${late ? " (7일 넘음)" : ""}</span>${b.menu_name ? " · " + esc(b.menu_name) : ""}</small></div>
          <div class="each-amt">${b.paid_amount == null ? `<span class="err-text">금액 미입력</span>` : `<small>${vnd(b.paid_amount)} × ${+b.commission_rate ? +b.commission_rate + "%" : +rateOf(b.shop_id) ? +rateOf(b.shop_id) + "% <span class=\"rate-src\">업체 계약 율</span>" : `<span class="err-text">수수료율 미정</span>`}</small><b>${b.commission == null ? "-" : (+b.commission_rate || !+rateOf(b.shop_id)) ? vnd(b.commission) : vnd(Math.round(b.paid_amount * rateOf(b.shop_id) / 100))}</b>`}</div>
          <div class="each-act">${b.paid_amount == null ? `<button class="btn sm" data-ebk="${b.id}">금액 넣기</button>` : `<button class="btn sm" data-ecopy="${b.id}">📋 잘로 알림 복사</button><button class="btn sm main" data-eok="${b.id}">✅ 입금 확인</button>`}</div></div>`; }).join("")}
      </div>` : `<div class="todo"><div class="empty">입금을 기다리는 방문 완료 예약이 없어요.</div></div>`}
    ${eachDone.length ? `<details class="each-done"><summary>최근 건별 입금 확인 ${eachDone.length}건</summary><div class="tscroll"><table class="t"><tbody>
      ${eachDone.map(s => { const bk = BOOKINGS.find(b => b.settlement_id === s.id);
        return `<tr><td>${dt(s.paid_at)}</td><td><b>${esc(s.shop_name || "")}</b>${cgTagS(s.shop_id)}<br><span class="hint">${esc(bk ? bk.code : s.memo || "")}</span></td><td class="num"><b>${vnd(s.total_commission)}</b></td><td><span class="st settled">입금 완료</span></td><td class="num"><button class="btn sm" data-eundo="${s.id}">입금 취소</button></td></tr>`; }).join("")}
      </tbody></table></div></details>` : ""}
    <p class="hint" style="margin:8px 0 22px">순서: 방문 완료(금액 입력) → <b>📋 잘로 알림 복사</b>해서 가게에 보내기 → 수수료가 들어오면 <b>✅ 입금 확인</b>. 예약이 많아져 월말 정산으로 바꾼 가게는 아래 '정산할 내역'에서 한 달 치를 묶어요.</p>

    <h2 class="sec">정산할 내역 <select class="month-pick" id="setMonth">${months.map(m => `<option value="${m}" ${m === setMonth ? "selected" : ""}>${monthKo(m)}</option>`).join("")}</select> <small>방문 완료 · 아직 정산서에 안 들어간 예약</small></h2>
    ${openInM.length ? `<div class="notice warn" style="margin:0 0 10px"><span class="grow">이 달에 방문일이 지났는데 결과가 없는 예약이 <b>${openInM.length}건</b> 있어요. 방문 완료나 노쇼로 정리해야 정산에 들어가요.</span><button class="btn sm" id="goOpen">보기</button></div>` : ""}
    ${older.length ? `<div class="notice warn" style="margin:0 0 10px"><span class="grow">이전 달에 정산 안 된 방문 완료가 <b>${older.length}건</b> 있어요.</span><button class="btn sm" id="goOlder">그 달로</button></div>` : ""}
    ${Object.keys(groups).length ? `<div class="tscroll"><table class="t"><thead><tr><th>업체</th><th class="num">건수</th><th class="num">결제액 합계</th><th class="num">수수료</th><th></th></tr></thead><tbody>
      ${Object.entries(groups).map(([id, arr]) => {
        const miss = arr.filter(b => b.paid_amount == null).length, estN = arr.filter(isEst).length;
        return `<tr><td><b>${esc(shopName(arr[0]))}</b>${cgTagS(id === "-" ? null : id)}${rateOf(id) ? ` <span class="hint">${rateOf(id)}%</span>` : ""}${stSplit(id)}${miss ? `<br><span class="err-text">금액 미입력 ${miss}건 — 먼저 넣어 주세요</span>` : ""}</td>
          <td class="num">${arr.length}</td><td class="num">${vnd(arr.reduce((t, b) => t + (+b.paid_amount || 0), 0))}</td>
          <td class="num"><b>${vnd(arr.filter(b => !isEst(b)).reduce((t, b) => t + (+b.commission || 0), 0))}</b>${arr.some(isEst) ? `<br><span class="hint">추정 ${vnd(arr.filter(isEst).reduce((t, b) => t + (+b.commission || 0), 0))} (${arr.filter(isEst).length}건)</span>` : ""}</td>
          <td class="num"><button class="btn sm" data-list="${esc(id)}">내역</button> <button class="btn sm main" data-mk="${esc(id)}" ${miss || estN || id === "-" ? "disabled" : ""}>정산서 만들기</button>${estN ? `<br><span class="err-text">추정 금액 ${estN}건이 들어 있어요 · 업체 확인 후 발행하세요</span>` : ""}</td></tr>`; }).join("")}
      </tbody></table></div>` : `<div class="todo"><div class="empty">${monthKo(setMonth)}에 정산할 방문 완료 예약이 없어요.</div></div>`}

    <details class="owe-det"><summary><b>업체별 받을 수수료</b> <small class="hint">지금까지 전체 · 펼쳐서 보기</small></summary>
    ${Object.keys(owe).length ? `<div class="tscroll"><table class="t"><thead><tr><th>업체</th><th class="num">정산서 만들기 전</th><th class="num">청구함 · 입금 전</th><th class="num">합계</th></tr></thead><tbody>
      ${Object.entries(owe).map(([id, o]) => `<tr><td>${esc(shopName({ shop_id: id === "-" ? null : id, shop_name: "(업체 없음)" }))}</td><td class="num">${vnd(o.unb)}</td><td class="num">${vnd(o.bil)}</td><td class="num"><b>${vnd(o.unb + o.bil)}</b></td></tr>`).join("")}
      </tbody></table></div>` : `<div class="todo"><div class="empty">받을 수수료가 없어요.</div></div>`}
    </details>

    <h2 class="sec">정산서 <small>계약 후 실제 수수료만 · 만든 순서</small></h2>
    ${(() => {
      const real = SETTLES.filter(x => !rowVirt(x)), nVoid = real.filter(x => x.status === "void").length, shown = SETT_VOID ? real : real.filter(x => x.status !== "void");
      const tog = nVoid ? `<label class="st-void-tog"><input type="checkbox" id="stVoid" ${SETT_VOID ? "checked" : ""}> 취소 포함 보기 <small class="hint">(${nVoid}건)</small></label>` : "";
      return tog + (shown.length ? `<div class="tscroll"><table class="t st-tbl"><thead><tr><th>정산 월</th><th>업체</th><th class="num">건수</th><th class="num">결제액</th><th class="num">수수료</th><th>상태</th><th></th></tr></thead><tbody>
      ${shown.map(s => `<tr${s.status === "void" ? ` style="opacity:.55" title="${esc(voidTip(s))}"` : ""}><td>${monthKo(s.month)}${s.kind === "each" ? `<br><span class="hint">건별</span>` : ""}</td><td><b>${esc(s.shop_name || s.shop_id || "")}</b>${typeof cgTag === "function" ? cgTag(s.shop_id) : ""}<br><span class="hint">${dt(s.billed_at)} 청구</span>${bkInfo(s)}</td>
        <td class="num">${s.booking_count}</td><td class="num">${vnd(s.total_paid)}</td><td class="num"><b>${vnd(s.total_commission)}</b></td>
        <td>${s.status === "paid" ? `<span class="st settled">입금 완료</span><br><span class="hint">${dt(s.paid_at)}</span>` : s.status === "void" ? `<span class="st cancelled">취소됨</span>` : `<span class="st requested">입금 대기</span>`}</td>
        <td class="num">${s.status !== "void" ? `<button class="btn sm" data-view="${s.id}">정산서</button> ${s.status === "billed" ? `<button class="btn sm main" data-paid="${s.id}">입금 확인</button> <button class="btn sm danger" data-void="${s.id}">취소</button>` : s.kind === "each" ? `<button class="btn sm" data-eundo="${s.id}">입금 취소</button>` : `<button class="btn sm" data-unpaid="${s.id}">입금 취소</button>`}` : (canRestore(s) ? `<button class="btn sm" data-erest="${s.id}">↩ 되살리기</button>` : "")}</td></tr>`).join("")}
      </tbody></table></div>` : `<div class="todo"><div class="empty">${SETTLES.length ? "계약 후 실제 정산서가 아직 없어요." : "아직 만든 정산서가 없어요."}</div></div>`);
    })()}
    <p class="hint" style="margin:14px 0 40px">순서: 방문 완료(금액 입력) → 월말에 <b>정산서 만들기</b> → 업체에 정산서 보내기 → 수수료가 들어오면 <b>입금 확인</b>. 정산서에 들어간 예약은 금액을 바꿀 수 없어요.</p>`;
  $("setMonth").onchange = e => { setMonth = e.target.value; drawSettle(); };
  if ($("goOlder")) $("goOlder").onclick = () => { setMonth = older.map(b => b.visit_date.slice(0, 7)).sort()[0]; drawSettle(); };
  if ($("goOpen")) $("goOpen").onclick = () => { bkF = { ...BKF0, st: "all", todo: "pastOpen" }; showTab("bk"); };
  $("tab-settle").querySelectorAll("[data-list]").forEach(x => x.onclick = () => { bkF = { ...BKF0, st: "visited", shop: x.dataset.list === "-" ? "" : x.dataset.list, from: setMonth + "-01", to: setMonth + "-31" }; showTab("bk"); });
  $("tab-settle").querySelectorAll("[data-mk]").forEach(x => x.onclick = () => confirmBox(`${shopName({ shop_id: x.dataset.mk })} ${monthKo(setMonth)} 정산서를 만들까요?`, async () => {
    const r = await sb.rpc("create_settlement", { p_shop: x.dataset.mk, p_month: setMonth });
    if (r.error) { dbErr(r.error, "정산서 만들기"); return; }
    await Promise.all([loadSettles(), loadBookings()]); drawSettle(); viewStatement(r.data);
  }, "들어간 예약은 금액을 바꿀 수 없게 잠겨요. 잘못 만들면 '취소'로 풀 수 있어요.", "만들기", false));
  $("tab-settle").querySelectorAll("[data-view]").forEach(x => x.onclick = () => viewStatement(x.dataset.view));
  const rpcThen = rpcSettle;
  $("tab-settle").querySelectorAll("[data-paid]").forEach(x => x.onclick = () => confirmBox("수수료 입금을 확인했나요?", () => rpcThen("settlement_paid", { p_id: x.dataset.paid, p_paid: true }, "입금 완료로 바꿨어요 ✅"), "들어간 예약이 모두 '정산 완료'로 바뀌어요.", "입금 확인", false));
  $("tab-settle").querySelectorAll("[data-unpaid]").forEach(x => x.onclick = () => confirmBox("입금 확인을 취소할까요?", () => rpcThen("settlement_paid", { p_id: x.dataset.unpaid, p_paid: false }, "입금 전으로 되돌렸어요"), "", "되돌리기"));
  // 건별 정산 버튼
  $("tab-settle").querySelectorAll("[data-ebk]").forEach(x => x.onclick = () => openBooking(x.dataset.ebk));
  $("tab-settle").querySelectorAll("[data-ecopy]").forEach(x => x.onclick = () => { const b = BOOKINGS.find(y => y.id === x.dataset.ecopy); if (b) copy(eachMsg(b)); });
  $("tab-settle").querySelectorAll("[data-eok]").forEach(x => x.onclick = () => { const b = BOOKINGS.find(y => y.id === x.dataset.eok); if (!b) return;
    confirmBox(`${shopName(b)} · ${b.code} 수수료 ${vnd(b.commission)} 입금을 확인했나요?`, () => rpcThen("settle_one", { p_booking: b.id }, "입금 완료로 바꿨어요 ✅"), "예약이 '정산 완료'로 바뀌고 금액이 잠겨요. 잘못 눌렀으면 '입금 취소'로 되돌릴 수 있어요.", "입금 확인", false); });
  $("tab-settle").querySelectorAll("[data-eundo]").forEach(x => x.onclick = () => settleUndo(x.dataset.eundo));
  if ($("stVoid")) $("stVoid").onchange = e => { SETT_VOID = e.target.checked; drawSettle(); };
  $("tab-settle").querySelectorAll("[data-erest]").forEach(x => x.onclick = () => confirmBox("취소된 정산 줄을 되살릴까요?", async () => {
    const r = await sb.rpc("settle_one_restore", { p_id: x.dataset.erest });
    if (r.error) { dbErr(r.error, "0원 줄 되살리기"); return; }
    if (!r.data || !r.data.ok) { toast("되살리지 못했어요 (" + ({ corrected: "금액 확정으로 정정한 줄", booking_changed: "예약이 이미 바뀜", not_zero: "금액이 있는 줄", forbidden: "권한 없음" }[r.data && r.data.reason] || (r.data && r.data.reason) || "알 수 없음") + ")"); return; }
    await Promise.all([loadSettles(), loadBookings()]); drawSettle(); toast("되살렸어요 ✅ 예약은 '정산 완료'예요.");
  }, "이 줄이 다시 '입금 완료'(취소 전 금액 그대로)로 돌아가고 예약이 정산서에 연결돼요. 0원 줄에 금액을 넣으려면 되살린 뒤 '확인 필요' 탭에서 [금액 확정]을 쓰세요.", "되살리기", false));
  $("tab-settle").querySelectorAll("[data-void]").forEach(x => x.onclick = () => confirmBox("이 정산서를 취소할까요?", () => rpcThen("settlement_void", { p_id: x.dataset.void }, "정산서를 취소했어요. 예약은 다시 '정산할 내역'으로 돌아가요."), "취소 기록은 남아요.", "정산서 취소"));
  $("tab-settle").querySelectorAll("[data-zbk]").forEach(x => x.onclick = () => openBooking(x.dataset.zbk));
  if (window.sreqMount) sreqMount();   // 📝 업체 금액 확인 (admin-sreq.js)
  if (window.lsMount) lsMount();       // 🧾 미입점 간편 정산 (admin-lsettle.js · universe160)
}
// 건별 정산 잘로 알림 (베트남어 + 한국어)
function eachMsg(b) {
  // 예약 율이 0 이면 업체 계약 율로 대신하고 수수료도 그 율로 계산해 보여요 (저장된 값은 안 바꿔요) · 둘 다 없으면 '수수료율 미정'
  const own = +b.commission_rate || 0, fb = own ? 0 : (+rateOf(b.shop_id) || 0), r = own || fb;
  if (fb && b.paid_amount != null) b = { ...b, commission: Math.round(b.paid_amount * fb / 100) };
  if (!r) return `[Uncle Day] Hoa hồng lượt khách ${b.code}\nNgày đến: ${b.visit_date}\nSố tiền thanh toán: ${vnd(b.paid_amount)} × (tỷ lệ chưa xác định)\n—\n[엉클데이] ${b.code} 수수료율 미정 (결제 ${vnd(b.paid_amount)}) · 율을 확인한 뒤 안내드릴게요.`;
  return `[Uncle Day] Hoa hồng lượt khách ${b.code}\nNgày đến: ${b.visit_date}${b.menu_name ? " · " + b.menu_name : ""}\nSố tiền thanh toán: ${vnd(b.paid_amount)} × ${r}% = ${vnd(b.commission)}\nVui lòng chuyển khoản trong vòng 7 ngày. Cảm ơn anh/chị!\n—\n[엉클데이] ${b.code} 수수료 ${vnd(b.commission)} (결제 ${vnd(b.paid_amount)} × ${r}%) · 7일 안에 입금 부탁드려요.`;
}
async function viewStatement(id) {
  const s = SETTLES.find(x => x.id === id); if (!s) return;
  await loadStats(s.month);
  const list = BOOKINGS.filter(b => b.settlement_id === id).sort((a, b) => (a.visit_date || "").localeCompare(b.visit_date || ""));
  const ct = (PRIV[s.shop_id] || {}).contract || {};
  let L = ct.msgLang === "ko" ? "ko" : ct.msgLang === "en" ? "en" : "vi";
  const T = {
    vi: { t: "BẢNG QUYẾT TOÁN HOA HỒNG", shop: "Cơ sở", per: "Kỳ", date: "Ngày lập", code: "Mã", day: "Ngày", svc: "Dịch vụ", ppl: "Khách", paid: "Khách trả", rate: "%", comm: "Hoa hồng", tot: "Tổng", due: "Số tiền hoa hồng cần thanh toán", st: "Trạng thái", paidSt: "Đã thanh toán", billed: "Chờ thanh toán", note: "Vui lòng kiểm tra và thanh toán. Mọi thắc mắc xin liên hệ Uncle Day.", ...REP_T.vi },
    en: { t: "COMMISSION STATEMENT", shop: "Shop", per: "Period", date: "Issued", code: "No.", day: "Date", svc: "Service", ppl: "Guests", paid: "Paid", rate: "%", comm: "Commission", tot: "Total", due: "Commission due", st: "Status", paidSt: "Paid", billed: "Awaiting payment", note: "Please review and transfer the commission. Contact Uncle Day with any questions.", ...REP_T.en },
    ko: { t: "수수료 정산서", shop: "업체", per: "정산 기간", date: "발행일", code: "예약번호", day: "방문일", svc: "메뉴", ppl: "인원", paid: "결제액", rate: "%", comm: "수수료", tot: "합계", due: "정산 수수료", st: "상태", paidSt: "입금 완료", billed: "입금 대기", note: "확인 후 입금 부탁드려요. 문의는 엉클데이로 주세요.", ...REP_T.ko }
  };
  const draw = () => {
    const t = T[L];
    const shop = shopById(s.shop_id);
    const sn = shop ? (shop.name[L] || shop.name.en || shop.name.ko) : s.shop_name;
    const html = `<div class="stmt">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><img src="images/logo-full.webp" alt="Uncle Day" style="height:46px"><h1>${t.t}</h1></div>
      <div class="meta"><div><b>${t.shop}:</b> ${esc(sn)}<br><b>${t.per}:</b> ${esc(s.month)}</div><div><b>${t.date}:</b> ${new Date(s.billed_at).toLocaleDateString("en-CA")}<br><b>${t.st}:</b> ${s.status === "paid" ? t.paidSt : t.billed}</div></div>
      <table><thead><tr><th>${t.code}</th><th>${t.day}</th><th>${t.svc}</th><th class="num">${t.ppl}</th><th class="num">${t.paid}</th><th class="num">${t.rate}</th><th class="num">${t.comm}</th></tr></thead>
      <tbody>${list.map(b => { const m = shop && shop.menu.find(x => x.name.ko === b.menu_name); return `<tr><td>${esc(b.code)}</td><td>${esc(b.visit_date || "")}</td><td>${BKI.multi(b) ? BKI.rows(b).map(x => esc(BKI.nm(x.name, shop, L, x.names)) + " × " + x.qty).join("<br>") : esc(m ? (m.name[L] || m.name.en || m.name.ko) : b.menu_name || "")}</td><td class="num">${b.people}</td><td class="num">${vnd(b.paid_amount)}</td><td class="num">${+b.commission_rate}</td><td class="num">${vnd(b.commission)}</td></tr>`; }).join("")}</tbody>
      <tfoot><tr><td colspan="3">${t.tot}</td><td class="num">${list.reduce((a, b) => a + b.people, 0)}</td><td class="num">${vnd(s.total_paid)}</td><td></td><td class="num">${vnd(s.total_commission)}</td></tr></tfoot></table>
      <p class="sum"><b>${t.due}: ${vnd(s.total_commission)}</b></p>
      <p style="color:#555">${t.note}</p>
      ${perfBlock(s.shop_id, s.month, t)}</div>`;
    $("stmtBody").innerHTML = html; $("printArea").innerHTML = html;
    d.querySelectorAll("[data-l]").forEach(x => x.classList.toggle("main", x.dataset.l === L));
  };
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(820px,calc(100% - 32px))">
    <div class="btns" style="justify-content:space-between;margin:0 0 12px"><div class="btn-row">${[["vi", "베트남어"], ["en", "영어"], ["ko", "한국어"]].map(([k, n]) => `<button class="btn sm" data-l="${k}">${n}</button>`).join("")}</div>
    <div class="btn-row"><button class="btn" data-copy>메시지로 복사</button><button class="btn main" data-print>인쇄 · PDF 저장</button><button class="btn" data-x>닫기</button></div></div>
    <div id="stmtBody"></div></div>`;
  document.body.appendChild(d);
  d.querySelectorAll("[data-l]").forEach(x => x.onclick = () => { L = x.dataset.l; draw(); });
  d.querySelector("[data-x]").onclick = () => { d.remove(); $("printArea").innerHTML = ""; };
  d.querySelector("[data-print]").onclick = () => window.print();
  d.querySelector("[data-copy]").onclick = () => {
    const t = T[L];
    copy(`[Uncle Day] ${t.t} · ${s.month}\n${list.map(b => `${b.code} ${b.visit_date} · ${vnd(b.paid_amount)} × ${+b.commission_rate}% = ${vnd(b.commission)}`).join("\n")}\n—\n${t.due}: ${vnd(s.total_commission)}`, "정산 내용을 복사했어요");
  };
  draw();
}

/* ===== 업체 월간 성과 리포트 ===== */
const REP_T = {
  vi: { rt: "BÁO CÁO HIỆU QUẢ THÁNG", perf: "Hiệu quả trên Uncle Day", views: "Lượt xem trang cơ sở", consult: "Lượt bấm tư vấn (KakaoTalk)", map: "Lượt bấm bản đồ",
    bk: "Lịch hẹn qua Uncle Day", visit: "Khách đã đến", guests: "Tổng số khách", paidT: "Tổng tiền khách thanh toán", commT: "Hoa hồng",
    src: "Số liệu được đếm tự động trên www.uncleday.com (không tính bot).", thanks: "Cảm ơn bạn đã đồng hành cùng Uncle Day!", month: "Tháng", shopL: "Cơ sở" },
  en: { rt: "MONTHLY PERFORMANCE REPORT", perf: "Your results on Uncle Day", views: "Shop page views", consult: "Consultation clicks (KakaoTalk)", map: "Map clicks",
    bk: "Bookings via Uncle Day", visit: "Guests visited", guests: "Total guests", paidT: "Total paid by guests", commT: "Commission",
    src: "Counted automatically on www.uncleday.com (bots excluded).", thanks: "Thank you for partnering with Uncle Day!", month: "Month", shopL: "Shop" },
  ko: { rt: "월간 성과 리포트", perf: "엉클데이 성과", views: "업체 페이지 조회", consult: "상담하기 클릭 (카카오톡)", map: "지도 클릭",
    bk: "엉클데이 예약", visit: "방문 손님 (건)", guests: "방문 인원", paidT: "손님 결제액 합계", commT: "수수료",
    src: "www.uncleday.com에서 자동으로 센 숫자예요 (로봇 제외).", thanks: "엉클데이와 함께해 주셔서 감사합니다!", month: "기간", shopL: "업체" }
};
function perfNums(shopId, m) {
  const inM = BOOKINGS.filter(b => b.shop_id === shopId && (b.visit_date || "").startsWith(m));
  const done = inM.filter(b => b.status === "visited" || b.status === "settled");
  return { views: statSum(m, "view", shopId), consult: statSum(m, "consult", shopId), map: statSum(m, "map", shopId),
    bk: inM.filter(b => !["cancelled", "rejected"].includes(b.status)).length, visit: done.length, guests: done.reduce((t, b) => t + b.people, 0),
    paid: done.reduce((t, b) => t + (+b.paid_amount || 0), 0), comm: done.reduce((t, b) => t + (+b.commission || 0), 0) };
}
function perfBlock(shopId, m, t) {
  const p = perfNums(shopId, m);
  return `<h3 style="margin:22px 0 6px;font-size:15px">${t.perf} · ${esc(m)}</h3>
    <table><tbody>${[[t.views, p.views], [t.consult, p.consult], [t.bk, p.bk], [t.visit, p.visit]].map(([a, b]) => `<tr><td>${a}</td><td class="num"><b>${Number(b).toLocaleString("en-US")}</b></td></tr>`).join("")}</tbody></table>
    <p style="color:#777;font-size:11.5px;margin-top:6px">${t.src}</p>`;
}
async function shopReport(shopId, m) {
  await loadStats(m);
  const shop = shopById(shopId);
  let L = ((PRIV[shopId] || {}).contract || {}).msgLang || "vi";
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(720px,calc(100% - 32px))">
    <div class="btns" style="justify-content:space-between;margin:0 0 12px"><div class="btn-row">${[["vi", "베트남어"], ["en", "영어"], ["ko", "한국어"]].map(([k, n]) => `<button class="btn sm" data-l="${k}">${n}</button>`).join("")}</div>
    <div class="btn-row"><button class="btn" data-copy>메시지로 복사</button><button class="btn main" data-print>인쇄 · PDF 저장</button><button class="btn" data-x>닫기</button></div></div>
    <div id="repBody"></div></div>`;
  document.body.appendChild(d);
  const draw = () => {
    const t = REP_T[L], p = perfNums(shopId, m);
    const sn = shop ? (shop.name[L] || shop.name.en || shop.name.ko) : shopId;
    const rows = [[t.views, p.views], [t.consult, p.consult], [t.map, p.map], [t.bk, p.bk], [t.visit, p.visit], [t.guests, p.guests]];
    const html = `<div class="stmt">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px"><img src="images/logo-full.webp" alt="Uncle Day" style="height:46px"><h1>${t.rt}</h1></div>
      <div class="meta"><div><b>${t.shopL}:</b> ${esc(sn)}</div><div><b>${t.month}:</b> ${esc(m)}</div></div>
      <table><tbody>${rows.map(([a, b]) => `<tr><td>${a}</td><td class="num"><b style="font-size:16px">${Number(b).toLocaleString("en-US")}</b></td></tr>`).join("")}
        <tr><td>${t.paidT}</td><td class="num"><b>${vnd(p.paid)}</b></td></tr><tr><td>${t.commT}</td><td class="num">${vnd(p.comm)}</td></tr></tbody></table>
      <p style="color:#777;font-size:12px;margin-top:10px">${t.src}</p><p class="sum">${t.thanks}</p></div>`;
    d.querySelector("#repBody").innerHTML = html; $("printArea").innerHTML = html;
    d.querySelectorAll("[data-l]").forEach(x => x.classList.toggle("main", x.dataset.l === L));
    d._text = `[Uncle Day] ${t.rt} · ${m}\n${sn}\n` + rows.map(([a, b]) => `• ${a}: ${Number(b).toLocaleString("en-US")}`).join("\n") + `\n• ${t.paidT}: ${vnd(p.paid)}\n\n${t.thanks}`;
  };
  d.querySelectorAll("[data-l]").forEach(x => x.onclick = () => { L = x.dataset.l; draw(); });
  d.querySelector("[data-x]").onclick = () => { d.remove(); $("printArea").innerHTML = ""; };
  d.querySelector("[data-print]").onclick = () => window.print();
  d.querySelector("[data-copy]").onclick = () => copy(d._text, "리포트 내용을 복사했어요. 잘로로 보내 주세요.");
  draw();
}

/* ===== 후기 ===== */
// ⭐ 후기 · 🏧 ATM 제보 (ATM 제보는 후기 탭 안의 하위 칸 · 옛 주소 #atm 도 그대로 열려요)
function rvSeg(on) {
  if (IS_FIELD()) return "";
  return `<div class="seg rv-seg" style="margin-bottom:10px"><button type="button" data-rvv="rv" class="${on === "rv" ? "on" : ""}">⭐ 후기</button><button type="button" data-rvv="atm" class="${on === "atm" ? "on" : ""}">🏧 ATM 제보 <span class="cnt rvseg-atm-n">${window.ATM_N || ""}</span></button></div>`;
}
document.addEventListener("click", e => { const b = e.target.closest && e.target.closest(".rv-seg [data-rvv]"); if (b) showTab(b.dataset.rvv); });
function drawReviews() {
  const pend = RVS.filter(r => r.status === "pending"), done = RVS.filter(r => r.status !== "pending").slice(0, 30);
  const card = r => { const b = r.booking_id && BOOKINGS.find(x => x.id === r.booking_id); const s = shopById(r.shop_id);
    return `<div class="rv-card"><div class="top"><span class="stars">${"★".repeat(r.stars)}${"☆".repeat(5 - r.stars)}</span><b>${esc(s ? s.name.ko : r.shop_id)}</b>
      ${b ? `<span class="badge vis">✓ 예약 손님 ${esc(b.code)}</span>` : `<span class="badge wait">예약 확인 안 됨</span>`}<span class="hint">${esc(r.name || "")} · ${dt(r.created_at)} · ${LANG_KO[r.lang] || r.lang}${r.contact ? " · " + esc(r.contact) : ""}</span></div>
      ${r.menu ? `<div class="hint">메뉴: ${esc(r.menu)}${r.visit_month ? " · " + esc(r.visit_month) + " 방문" : ""}</div>` : ""}
      <p>${esc(r.body)}</p>
      ${r.status === "pending" ? `<div class="btn-row"><button class="btn sm main" data-ok="${r.id}">게시</button><button class="btn sm danger" data-no="${r.id}">반려</button></div>`
        : `<div class="hint">${r.status === "approved" ? "✅ 게시됨" : "반려됨"} · ${dt(r.decided_at)}</div>${r.status === "rejected" ? `<div class="btn-row" style="margin-top:6px"><button class="btn sm main" data-ok="${r.id}">게시</button><button class="btn sm" data-back="${r.id}">대기로 되돌리기</button></div>` : ""}`}
      ${r.booking_id ? "" : `<div style="margin-top:6px"><button class="btn sm" data-rvlink="${r.id}">🔗 예약 연결</button></div>`}</div>`; };
  $("tab-rv").innerHTML = `${rvSeg("rv")}<h2 class="sec">게시 대기 <small>${pend.length}개</small></h2>
    <div style="display:grid;gap:10px">${pend.map(card).join("") || `<div class="todo"><div class="empty">새로 들어온 후기가 없어요.</div></div>`}</div>
    <h2 class="sec">처리한 후기 <small>최근 30개</small></h2><div style="display:grid;gap:10px;margin-bottom:40px">${done.map(card).join("") || `<div class="todo"><div class="empty">아직 없어요.</div></div>`}</div>`;
  $("tab-rv").querySelectorAll("[data-ok]").forEach(x => x.onclick = async () => {
    const r = RVS.find(y => y.id === x.dataset.ok);
    x.disabled = true;
    // 가벼운 업체는 저장이 막혀 있어요(빠진 칸이 지워지는 것 방지) → 먼저 그 업체를 다 받아 와요 (clone 은 JSON 이라 저절로는 안 받아졌어요)
    try { if (typeof isLiteShop === "function" && isLiteShop(r.shop_id)) await hydrateShop(r.shop_id); } catch (e) { x.disabled = false; dbErr(e, "업체 불러오기"); return; }
    const s = shopById(r.shop_id);
    if (!s) { x.disabled = false; toast("업체를 찾을 수 없어요"); return; }
    if (typeof isLiteShop === "function" && isLiteShop(r.shop_id)) { x.disabled = false; toast("업체 정보를 아직 다 불러오지 못했어요 · 잠시 뒤 다시 눌러 주세요"); return; }
    const ns = clone(s);
    const dupRv = (ns.userReviews || []).some(v => v.text === r.body.trim() && v.stars === r.stars);   // 지난번에 업체에는 들어갔는데 상태 저장만 실패한 경우 두 번 넣지 않아요
    ns.userReviews = dupRv ? (ns.userReviews || []) : [{ stars: r.stars, name: (r.name || "").trim() || "손님", date: r.visit_month || r.created_at.slice(0, 7), menu: r.menu || "", text: r.body.trim(), ...(r.booking_id ? { verified: true } : {}) }, ...(ns.userReviews || [])];
    // 구글 평점 · 후기 수(rating · reviews)는 그대로 두어요 — 엉클데이 후기는 userReviews 에서 따로 계산해 보여요
    try {
      if (!dupRv) { await dbSaveShop(ns); shops[shops.indexOf(s)] = ns; }
      const up = await q(sb.from("reviews").update({ status: "approved", decided_at: new Date().toISOString() }).eq("id", r.id).select("id"));
      if (!up || !up.length) throw new Error("후기 상태가 저장되지 않았어요 (관리자 권한 확인)");
      r.status = "approved"; r.decided_at = new Date().toISOString(); drawReviews(); drawCounts(); toast("게시했어요 ✅ 사이트에 바로 보여요.");
    } catch (e) { x.disabled = false; dbErr(e, "게시"); }
  });
  $("tab-rv").querySelectorAll("[data-no]").forEach(x => x.onclick = () => confirmBox("이 후기를 반려할까요?", async () => {
    const r = RVS.find(y => y.id === x.dataset.no);
    try {
      const up = await q(sb.from("reviews").update({ status: "rejected", decided_at: new Date().toISOString() }).eq("id", r.id).select("id"));
      if (!up || !up.length) throw new Error("후기 상태가 저장되지 않았어요 (관리자 권한 확인)");
      r.status = "rejected"; r.decided_at = new Date().toISOString(); drawReviews(); drawCounts();
    } catch (e) { if (!e || !e.code) dbErr(e, "반려"); }
  }, "손님 화면에 나오지 않아요.", "반려"));
  $("tab-rv").querySelectorAll("[data-rvlink]").forEach(x => x.onclick = () => rvLink(RVS.find(y => y.id === x.dataset.rvlink)));
  $("tab-rv").querySelectorAll("[data-back]").forEach(x => x.onclick = async () => {
    const r = RVS.find(y => y.id === x.dataset.back); x.disabled = true;
    try {
      const up = await q(sb.from("reviews").update({ status: "pending", decided_at: null }).eq("id", r.id).select("id"));
      if (!up || !up.length) throw new Error("후기 상태가 저장되지 않았어요 (관리자 권한 확인)");
      r.status = "pending"; r.decided_at = null; drawReviews(); drawCounts(); toast("게시 대기로 되돌렸어요");
    } catch (e) { x.disabled = false; if (!e || !e.code) dbErr(e, "되돌리기"); }
  });
}

// 후기에 예약 연결: 업체 페이지에서 쓴 후기(예약 번호 없음)를 그 업체의 예약과 이어요 → '✓ 예약 손님' + 이미 게시된 후기는 손님 화면의 확인 표시(verified)
function rvLink(r) {
  if (!r) return;
  const used = new Set(RVS.filter(y => y.booking_id).map(y => y.booking_id));
  const list = BOOKINGS.filter(b => b.shop_id === r.shop_id && !used.has(b.id) && !["cancelled", "rejected", "noshow"].includes(b.status))
    .sort((a, b) => (b.visit_date || "").localeCompare(a.visit_date || "")).slice(0, 30);
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 70;
  d.innerHTML = `<div class="modal"><h2>🔗 예약 연결</h2><p class="hint" style="font-size:13.5px">후기 쓴 때 ${dt(r.created_at)}${r.menu ? " · " + esc(r.menu) : ""}${r.visit_month ? " · " + esc(r.visit_month) + " 방문" : ""} — 맞는 예약을 골라 주세요. (같은 업체의 아직 후기가 안 붙은 예약만 보여요)</p>
    <div style="display:grid;gap:6px;max-height:50vh;overflow:auto;margin:10px 0">${list.map(b => `<label style="display:flex;gap:8px;align-items:center;padding:8px;border:1px solid var(--line,#ddd);border-radius:10px"><input type="radio" name="rvb" value="${b.id}"><span><b>${esc(b.code)}</b> · ${esc(b.visit_date || "")} · ${b.people}명${b.menu_name ? " · " + esc(b.menu_name) : ""} · ${esc(ST_SHORT[b.status] || b.status)}</span></label>`).join("") || `<div class="empty">연결할 수 있는 예약이 없어요.</div>`}</div>
    <div class="btns"><button class="btn" data-x>닫기</button><button class="btn main" data-go ${list.length ? "" : "disabled"}>연결</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-x]").onclick = () => d.remove();
  d.querySelector("[data-go]").onclick = async () => {
    const pick = d.querySelector("input[name=rvb]:checked"); if (!pick) { toast("예약을 골라 주세요"); return; }
    const bid = pick.value, btn = d.querySelector("[data-go]"); btn.disabled = true;
    try {
      if (r.status === "approved") {   // 이미 게시된 후기는 업체 데이터의 같은 후기에 verified 표시
        if (typeof isLiteShop === "function" && isLiteShop(r.shop_id)) await hydrateShop(r.shop_id);
        const s = shopById(r.shop_id), i = s ? (s.userReviews || []).findIndex(v => v.text === r.body.trim() && v.stars === r.stars) : -1;
        if (i >= 0 && !s.userReviews[i].verified) { const ns = clone(s); ns.userReviews[i].verified = true; await dbSaveShop(ns); shops[shops.indexOf(s)] = ns; }
      }
      const up = await q(sb.from("reviews").update({ booking_id: bid }).eq("id", r.id).select("id"));
      if (!up || !up.length) throw new Error("저장되지 않았어요 (관리자 권한 확인)");
      r.booking_id = bid; d.remove(); drawReviews(); toast("예약을 연결했어요 ✅");
    } catch (e) { btn.disabled = false; if (!e || !e.code) dbErr(e, "예약 연결"); }
  };
}

/* ===== 계정 ===== */
const SLACK_EVS = [["booking", "📅 새 예약", "사이트·카톡으로 들어온 예약"], ["shop", "🏪 업체 답", "업체가 링크로 확정·불가·방문 완료(금액)를 눌렀을 때"],
  ["customer", "🙋 손님 행동", "손님이 '다녀왔어요'·취소를 눌렀을 때"], ["review", "⭐ 새 후기", "게시를 기다리는 후기"],
  ["team", "💬 팀 알림", "낙서장 @언급·담당 지정·참조·댓글 (🔔와 같은 내용)"], ["lead", "🤝 영업 단계", "영업 업체 추가·단계 변경"],
  ["chat", "💬 사이트 채팅", "손님이 사이트·예약확인증 채팅으로 보낸 메시지 — 하나도 빠짐없이 · 그 손님 대화로 바로 가는 링크 포함 (universe29)"],
  ["seo", "📨 검색 문의 · 입점 신청", "미입점 가게 페이지에서 손님 예약 문의 · 사장님 입점 신청 (연락처는 포털에서만)"],
  ["contract", "✍️ 계약 서명", "업체가 계약서 링크를 열거나 서명했을 때 알려 줘요 (업체 이름 · 계약 내용 없이 알림만) · 채널을 따로 만들면 여기에 주소를 넣어요"],
  ["ai_error", "⚠️ AI 오류", "AI 사용 한도 · 키 문제로 번역 · 정보 가져오기가 멈췄을 때 (같은 종류는 6시간에 한 번만) · 채널을 따로 만들면 여기에 주소를 넣어요 (universe203)"],
  ["reminder", "⏰ 예약 알림", "확정된 예약의 방문 2시간 전 알림(고객 안내용) + 업체별 예약 오픈 알림(관리자 예약용)을 보내요 · 채널을 따로 만들면 여기에 주소를 넣어요"],
  ["settle", "💰 정산 알림", "업체 금액 확인 요청 · 금액 확인 필요 · 수수료 입금 안내 · 업체 입금 알림 등 정산 관련 알림만 따로 받아요 · 채널을 따로 만들면 여기에 주소를 넣어요 (비우면 기본 채널)"],
  ["zalo", "📨 잘로 발송", "업체에 Zalo 로 자동 발송이 실패했을 때(@channel) · 예약 확정 발송 · Zalo 연결이 꺼졌을 때 · 하루 한 번 발송 요약 · 채널을 따로 만들면 여기에 주소를 넣어요 (비우면 예약 알림 칸 또는 기본 채널) · 정산 안내 발송은 정산 알림으로 가요"]];
async function drawSlack() {
  const box = $("slackBox"); if (!box) return;
  const r = await sb.from("slack_cfg").select("*").eq("id", 1).maybeSingle();
  if (r.error) { box.innerHTML = `<h3>💬 슬랙 알림</h3><div class="hint">아직 DB 준비가 안 됐어요. 사장님이 Supabase에서 schema.sql을 한 번 실행해 주세요. (📘 사용 안내 → DB 업데이트)</div>`; return; }
  const c = r.data || { enabled: true, events: SLACK_EVS.map(e => e[0]) };
  const on = !!c.webhook;
  box.innerHTML = `<h3>💬 슬랙 알림 ${on ? (c.enabled ? `<span class="sl-pill ok">연결됨</span>` : `<span class="sl-pill">꺼짐</span>`) : ""}</h3>
    <div class="hint">예약·업체 답·후기 같은 일이 생기면 슬랙 채널로 바로 알려 줘요. 관리자가 직접 바꾼 건 보내지 않아요 (본인이 한 일이라서).</div>
    <label class="f"><span>기본 채널 웹후크 주소 (https://hooks.slack.com/… )</span>
      <input id="slHook" type="password" autocomplete="off" placeholder="${on ? "저장돼 있어요 · 바꾸려면 새 주소를 붙여넣기" : "https://hooks.slack.com/services/…"}" style="padding:9px 11px;border:1px solid var(--line);border-radius:9px"></label>
    <div class="hint" style="margin-top:12px"><b>알림 종류별로 다른 채널</b>에 받고 싶으면 아래 칸마다 그 채널의 웹후크 주소를 넣어요. 비워 두면 위 <b>기본 채널</b>로 가요.</div>
    <div class="sl-evs">${SLACK_EVS.map(([k, n, d]) => { const own = !!(c.hooks || {})[k]; return `<div class="sl-ev"><label class="sl-ck"><input type="checkbox" value="${k}" ${(c.events || []).includes(k) ? "checked" : ""}><span><b>${n}</b><small>${d}</small></span></label>
      <div class="sl-ch">${own ? `<span class="sl-pill ok">📢 따로 채널</span><button type="button" class="linkish" data-hk-clear="${k}">기본 채널로</button>` : `<span class="sl-pill">기본 채널</span>`}
      <input type="password" autocomplete="off" data-hook="${k}" placeholder="${own ? "바꾸려면 새 주소 붙여넣기" : "다른 채널 웹후크 (선택)"}"></div></div>`; }).join("")}</div>
    <div class="sl-ev" style="margin-top:6px"><label class="sl-ck"><input type="checkbox" id="slOn" ${c.enabled ? "checked" : ""}><span><b>알림 켜기</b><small>잠깐 끄고 싶을 때 체크를 풀어요</small></span></label></div>
    ${"ping_events" in c ? `<div class="sl-ev"><label class="sl-ck"><input type="checkbox" id="slPing" ${(c.ping_events || []).includes("chat") ? "checked" : ""}><span><b>📣 손님 문의는 휴대폰까지 울리기</b><small>사이트 채팅 · 검색 문의 알림 앞에 @channel 을 붙여요. 슬랙 채널 알림이 '멘션만'이어도 휴대폰이 울려요</small></span></label></div>` : ""}
    <div class="btn-row"><button class="btn main" id="slSave">저장</button><button class="btn" id="slTest" ${on ? "" : "disabled"}>테스트 메시지 보내기</button>${on ? `<button class="btn" id="slDel">연결 끊기</button>` : ""}</div>
    ${c.updated_by ? `<div class="hint">마지막 변경: ${esc(c.updated_by)} · ${dt(c.updated_at)}</div>` : ""}
    <div id="slLog" class="sl-log"></div>`;
  drawSlackLog();
  $("slSave").onclick = async () => {
    const hook = $("slHook").value.trim();
    if (hook && !/^https:\/\/hooks\.slack\.com\/services\//.test(hook)) { toast("슬랙 웹후크 주소가 아니에요. https://hooks.slack.com/services/ 로 시작해야 해요"); return; }
    const hooks = { ...(c.hooks || {}) }; let bad = false;
    box.querySelectorAll("[data-hook]").forEach(i => { const v = i.value.trim(); if (!v) return; if (!/^https:\/\/hooks\.slack\.com\/services\//.test(v)) bad = true; else hooks[i.dataset.hook] = v; });
    if (bad) { toast("종류별 칸에 슬랙 웹후크 주소가 아닌 게 있어요. https://hooks.slack.com/services/ 로 시작해야 해요"); return; }
    const upd = { id: 1, enabled: $("slOn").checked, events: [...box.querySelectorAll(".sl-evs input[type=checkbox]:checked")].map(x => x.value), hooks, updated_at: new Date().toISOString(), updated_by: ME.email };
    if ($("slPing")) upd.ping_events = $("slPing").checked ? ["chat", "seo"] : [];
    if (hook) upd.webhook = hook;
    const w = await sb.from("slack_cfg").upsert(upd); if (w.error) return dbErr(w.error);
    toast(hook ? "저장했어요. '테스트 메시지 보내기'로 확인해 보세요" : "저장했어요"); drawSlack();
  };
  box.querySelectorAll("[data-hk-clear]").forEach(x => x.onclick = async () => { const h = { ...(c.hooks || {}) }; delete h[x.dataset.hkClear]; const w = await sb.from("slack_cfg").update({ hooks: h, updated_at: new Date().toISOString(), updated_by: ME.email }).eq("id", 1); if (w.error) return dbErr(w.error); toast("기본 채널로 돌렸어요"); drawSlack(); });
  if ($("slTest")) $("slTest").onclick = async () => { const t = await sb.rpc("slack_test"); if (t.error) return dbErr(t.error); toast("연결된 채널마다 테스트 메시지를 보냈어요 (몇 초 걸려요)"); setTimeout(drawSlackLog, 4000); };
  if ($("slDel")) $("slDel").onclick = async () => { if (!confirm("슬랙 연결을 끊을까요?")) return; const w = await sb.from("slack_cfg").update({ webhook: null, updated_at: new Date().toISOString(), updated_by: ME.email }).eq("id", 1); if (w.error) return dbErr(w.error); drawSlack(); };
}
/* 슬랙에 실제로 갔는지: 최근 보낸 기록 + 슬랙의 대답 (universe86) */
function slackWhy(l) {
  if (l.err) return ["❌", /net/.test(l.err) ? "보내는 기능(pg_net)이 꺼져 있어요 · universe86 을 다시 실행해 주세요" : esc(l.err)];
  if (l.no_reply) return ["⏳", "대답 기록 없음 (아직 보내는 중이거나 6시간 지나 지워졌어요)"];
  if (l.timed_out || l.net_err) return ["❌", "슬랙에 닿지 못했어요 (시간 초과 · 네트워크) " + esc(l.net_err || "")];
  if (l.code === 200) return ["✅", "슬랙이 받았어요"];
  const b = String(l.body || "");
  const why = /no_service|no_team|team_disabled/.test(b) ? "웹후크 주소가 끊겼어요 → 슬랙에서 새 웹후크를 만들어 위 칸에 다시 붙여 넣어 주세요"
    : /channel_not_found|channel_is_archived/.test(b) ? "채널이 지워졌거나 보관됐어요 → 새 채널로 웹후크를 다시 만들어 주세요"
    : /invalid_token|action_prohibited|posting_to_general_channel_denied/.test(b) ? "슬랙이 막았어요 (권한) → 웹후크를 다시 만들어 주세요"
    : "슬랙이 거절했어요";
  return ["❌", why + ` (${l.code || "?"} ${esc(b.slice(0, 40))})`];
}
async function drawSlackLog() {
  const el = $("slLog"); if (!el) return;
  const r = await sb.rpc("slack_status");
  if (r.error) { el.innerHTML = `<div class="hint">📋 <b>보낸 기록 보기</b>는 Supabase 에서 <b>universe86</b> 을 한 번 실행하면 나와요.</div>`; return; }
  const s = r.data || {}, log = s.log || [];
  const warn = [!s.pg_net && "보내는 기능(pg_net)이 꺼져 있어요", !s.webhook && "기본 채널 웹후크가 없어요", !s.enabled && "알림이 꺼져 있어요", !s.chat_on && "💬 사이트 채팅 알림 체크가 꺼져 있어요"].filter(Boolean);
  el.innerHTML = `<h4 style="margin:14px 0 6px">📋 최근 보낸 알림 (슬랙의 대답)</h4>
    ${warn.length ? `<div class="hint" style="color:#c0392b">⚠ ${warn.join(" · ")}</div>` : ""}
    ${log.length ? `<div class="sl-logs">${log.map(l => { const [ic, why] = slackWhy(l); return `<div class="sl-lg"><span>${ic}</span><span><b>${esc(l.note || l.ev || "")}</b><small>${dt(l.at)} · ${why}</small></span></div>`; }).join("")}</div>`
      : `<div class="hint">아직 기록이 없어요. '테스트 메시지 보내기'를 눌러 보세요.</div>`}
    <div class="btn-row"><button class="btn" id="slLogRe">기록 새로고침</button></div>`;
  $("slLogRe").onclick = drawSlackLog;
}
/* ===== 자동 백업: 열쇠 만들기 · 백업에서 되돌리기 ===== */
const REPO_URL = "https://github.com/wootaengboy-hue/uncleday";
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, "0")).join("");
async function drawBackup() {
  const box = $("backupBox"); if (!box) return;
  const r = await sb.from("backup_keys").select("*").eq("id", 1).maybeSingle();
  if (r.error) { box.innerHTML = `<h3>🛟 자동 백업</h3><div class="hint">아직 DB 준비가 안 됐어요. 사장님이 Supabase에서 <a href="https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/supabase/backup.sql" target="_blank">backup.sql</a>을 한 번 실행해 주세요.</div>`; return; }
  const k = r.data || {}, has = !!k.token_hash;
  const late = k.last_run && (Date.now() - new Date(k.last_run)) > 2 * 864e5;
  box.innerHTML = `<h3>🛟 자동 백업 ${has ? (k.last_run ? `<span class="sl-pill ${late ? "" : "ok"}">${late ? "⚠️ 2일 넘게 안 됨" : "작동 중"}</span>` : `<span class="sl-pill">첫 백업 기다림</span>`) : `<span class="sl-pill">꺼짐</span>`}</h3>
    <div class="hint">매일 새벽 4시쯤 DB 전체(업체·예약·정산·후기·할 일·영업)를 받아서 <b>사장님 비밀번호로 잠근 파일</b>로 30일 보관해요. 해킹·실수로 내용이 바뀌면 아래 <b>되돌리기</b>로 복구해요.</div>
    ${has ? `<div style="margin:8px 0">🔑 열쇠 만든 날: ${dt(k.created_at)} · ${esc(who ? who(k.created_by || "") : k.created_by || "")}<br>🕓 마지막 자동 백업: ${k.last_run ? `<b>${dt(k.last_run)}</b> (${Math.round((k.last_size || 0) / 1024)}KB${k.last_tables ? ` · 표 ${k.last_tables}개` : ""})${k.last_note ? `<br><span style="color:var(--danger)">⚠ ${esc(k.last_note)}</span>` : ""}` : "아직 없음"}</div>` : ""}
    <div class="btn-row"><button class="btn ${has ? "" : "main"}" id="bkKey">🔑 백업 열쇠 ${has ? "다시 " : ""}만들기</button><a class="btn" href="${REPO_URL}/actions/workflows/db-backup.yml" target="_blank">📦 백업 파일 목록 (GitHub)</a><button class="btn main" id="bkRestore">↩️ 백업에서 되돌리기</button></div>`;
  $("bkKey").onclick = () => confirmBox(has ? "열쇠를 다시 만들까요?" : "백업 열쇠를 만들까요?", async () => {
    const tok = hex(crypto.getRandomValues(new Uint8Array(32)));
    const h = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(tok)));
    const w = await sb.from("backup_keys").upsert({ id: 1, token_hash: h, created_at: new Date().toISOString(), created_by: ME.email }); if (w.error) return dbErr(w.error);
    showBackupKey(tok); drawBackup();
  }, has ? "예전 열쇠는 바로 못 쓰게 돼요. GitHub의 BACKUP_TOKEN도 새 열쇠로 바꿔야 해요." : "", "만들기", false);
  $("bkRestore").onclick = openRestore;
}
function showBackupKey(tok) {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(680px,calc(100% - 32px))"><h2>🔑 백업 열쇠</h2>
    <p class="warn" style="margin:6px 0">이 열쇠는 <b>지금 한 번만</b> 보여요. 아래 순서대로 GitHub에 넣고 창을 닫으세요. 메신저·낙서장·Claude에게 보내지 마세요.</p>
    <div style="display:flex;gap:8px;margin:10px 0"><input readonly value="${tok}" id="bkTok" style="flex:1;font-family:monospace;padding:9px;border:1px solid var(--line);border-radius:9px"><button class="btn main" id="bkCopy">복사</button></div>
    <ol style="line-height:1.8;padding-left:20px;margin:6px 0">
      <li><a href="${REPO_URL}/settings/secrets/actions/new" target="_blank"><b>GitHub 비밀 값 추가 화면</b></a>을 열어요 (GitHub 로그인 필요)</li>
      <li><b>Name</b>: <code>BACKUP_TOKEN</code> · <b>Secret</b>: 위 열쇠 붙여넣기 → <b>Add secret</b></li>
      <li>한 번 더 새로 만들기: <b>Name</b>: <code>BACKUP_PASSWORD</code> · <b>Secret</b>: 사장님이 정한 <b>백업 비밀번호</b> (12자 이상) → <b>Add secret</b></li>
      <li><a href="${REPO_URL}/actions/workflows/db-backup.yml" target="_blank"><b>db-backup</b></a> → <b>Run workflow</b>로 첫 백업 (1분 뒤 이 화면에 '마지막 자동 백업'이 떠요)</li></ol>
    <p class="warn">⚠️ 백업 비밀번호는 <b>종이나 비밀번호 관리 앱에 따로 적어 두세요.</b> 잃어버리면 백업 파일을 열 수 없어요 (저도 열 수 없어요).</p>
    <div class="btns"><button class="btn main" data-no>다 넣었어요, 닫기</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("#bkCopy").onclick = async () => { const i = d.querySelector("#bkTok"); i.select(); try { await navigator.clipboard.writeText(tok); } catch (e) { document.execCommand("copy"); } toast("복사했어요"); };
  d.querySelector("[data-no]").onclick = () => d.remove();
}
// GitHub에서 받은 zip(또는 안의 .enc)을 브라우저 안에서 풀어요 — 파일은 어디에도 올라가지 않아요
async function unzipFirst(buf) {
  const v = new DataView(buf); let e = buf.byteLength - 22;
  while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
  if (e < 0) throw new Error("zip 아님");
  const cd = v.getUint32(e + 16, true), method = v.getUint16(cd + 10, true), csize = v.getUint32(cd + 20, true), lho = v.getUint32(cd + 42, true);
  const start = lho + 30 + v.getUint16(lho + 26, true) + v.getUint16(lho + 28, true), data = buf.slice(start, start + csize);
  if (method === 0) return data;
  if (method !== 8) throw new Error("압축 방식 모름");
  return await new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))).arrayBuffer();
}
async function openBackupFile(buf, pw) {
  let u = new Uint8Array(buf);
  if (u[0] === 0x50 && u[1] === 0x4b) { buf = await unzipFirst(buf); u = new Uint8Array(buf); }
  if (new TextDecoder().decode(u.slice(0, 8)) !== "Salted__") {   // 잠기지 않은 json
    try { return JSON.parse(new TextDecoder().decode(u)); } catch (e) { throw new Error("백업 파일이 아니에요"); }
  }
  const salt = u.slice(8, 16), body = u.slice(16);
  const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pw), "PBKDF2", false, ["deriveBits"]);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 200000, hash: "SHA-256" }, base, 384));
  const key = await crypto.subtle.importKey("raw", bits.slice(0, 32), "AES-CBC", false, ["decrypt"]);
  let plain; try { plain = await crypto.subtle.decrypt({ name: "AES-CBC", iv: bits.slice(32, 48) }, key, body); } catch (e) { throw new Error("비밀번호가 틀렸어요"); }
  const txt = await new Response(new Blob([plain]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
  return JSON.parse(txt);
}
function openRestore() {
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(720px,calc(100% - 32px))"><h2>↩️ 백업에서 되돌리기</h2>
    <ol style="line-height:1.8;padding-left:20px;margin:6px 0 10px"><li><a href="${REPO_URL}/actions/workflows/db-backup.yml" target="_blank">백업 목록</a>에서 되돌릴 날짜를 눌러 맨 아래 <b>Artifacts</b>의 파일을 내려받아요</li>
      <li>받은 파일(zip 그대로 괜찮아요)을 고르고 백업 비밀번호를 넣어요</li></ol>
    <div style="display:grid;gap:8px"><input type="file" id="rsFile" accept=".zip,.enc,.json"><input type="password" id="rsPw" placeholder="백업 비밀번호" autocomplete="off" style="padding:9px;border:1px solid var(--line);border-radius:9px">
      <button class="btn main" id="rsOpen">열어 보기</button></div>
    <div id="rsBody" style="margin-top:12px"></div>
    <div class="btns"><button class="btn" data-no>닫기</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("#rsOpen").onclick = async () => {
    const f = d.querySelector("#rsFile").files[0]; if (!f) return toast("백업 파일을 골라 주세요");
    const btn = d.querySelector("#rsOpen"); btn.disabled = true; btn.textContent = "여는 중…";
    try { await ensureShopsFull(); showRestorePlan(d, await openBackupFile(await f.arrayBuffer(), d.querySelector("#rsPw").value)); }
    catch (e) { toast("열지 못했어요: " + e.message); }
    btn.disabled = false; btn.textContent = "열어 보기";
  };
}
function showRestorePlan(d, B) {
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const cur = new Map(shops.map(s => [s.id, s]));
  const shopDiff = (B.shops || []).filter(x => !cur.has(x.id) || !same(splitShop(cur.get(x.id))[0], x.data)).length;
  const missing = (B.shops || []).filter(x => !cur.has(x.id)).length;
  const curTasks = new Set(TASKS.map(t => t.id)), curLeads = new Set(LEADS.map(l => l.id));
  const items = [
    ["shops", `🏪 업체 정보 ${(B.shops || []).length}곳`, `지금과 다른 곳 ${shopDiff}곳 (그중 지금 없는 곳 ${missing}곳) · 비공개 메모·수수료율 포함`, shopDiff > 0],
    ["tasks", `✅ 할 일 ${(B.tasks || []).length}개`, `지금 없는 것 ${(B.tasks || []).filter(t => !curTasks.has(t.id)).length}개`, false],
    ["leads", `🤝 영업 업체 ${(B.leads || []).length}곳`, `지금 없는 곳 ${(B.leads || []).filter(l => !curLeads.has(l.id)).length}곳 · 연락 기록 포함`, false],
    ["templates", `📄 템플릿 ${(B.templates || []).length}개`, "", false],
    ["crm", `👥 손님 카드 ${(B.customers || []).length}명 · 쿠폰 ${(B.coupons || []).length}장`, "메모·태그·안내 동의·연락 기록 포함", false],
    ["catimg", "🖼️ 카테고리 사진 설정", "", false]];
  d.querySelector("#rsBody").innerHTML = `<div class="box" style="background:#f7f4ec"><b>📅 ${dt(B.at)} 백업</b> · 예약 ${(B.bookings || []).length}건 · 정산 ${(B.settlements || []).length}건 · 후기 ${(B.reviews || []).length}개
    <p class="hint" style="margin:6px 0 10px">체크한 것만 <b>백업 때 내용으로 덮어써요</b>. 백업 뒤에 새로 만든 것은 지우지 않아요. 예약·정산은 원래 지울 수 없게 막혀 있어서 되돌리기에서 빠져 있어요 (필요하면 아래 파일로 확인).</p>
    ${items.map(([k, n, s, on]) => `<label style="display:flex;gap:10px;padding:6px 0;align-items:flex-start"><input type="checkbox" data-rs="${k}" ${on ? "checked" : ""} style="margin-top:4px"><span><b>${n}</b>${s ? `<br><small class="hint">${s}</small>` : ""}</span></label>`).join("")}
    <div class="btn-row"><button class="btn main" id="rsGo">선택한 것 되돌리기</button><button class="btn" id="rsDl">⬇ 풀린 파일 받기 (JSON)</button></div></div>`;
  d.querySelector("#rsDl").onclick = () => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([JSON.stringify(B, null, 1)], { type: "application/json" })); a.download = `엉클데이_백업_${String(B.at).slice(0, 10)}.json`; a.click(); };
  d.querySelector("#rsGo").onclick = () => {
    const pick = new Set([...d.querySelectorAll("[data-rs]:checked")].map(x => x.dataset.rs)); if (!pick.size) return toast("고른 것이 없어요");
    confirmBox("정말 되돌릴까요?", async () => {
      try {
        if (pick.has("shops")) {
          await q(sb.from("shops").upsert((B.shops || []).map(x => ({ id: x.id, data: x.data, sort: x.sort, published: x.published, updated_by: ME.email }))), "업체 되돌리기");
          if ((B.shop_private || []).length) await q(sb.from("shop_private").upsert(B.shop_private.map(x => ({ shop_id: x.shop_id, notes: x.notes, commission_rate: x.commission_rate, contract: x.contract }))), "비공개 메모 되돌리기");
        }
        if (pick.has("tasks") && (B.tasks || []).length) await q(sb.from("tasks").upsert(B.tasks), "할 일 되돌리기");
        if (pick.has("leads") && (B.leads || []).length) {
          await q(sb.from("leads").upsert(B.leads), "영업 되돌리기");
          if ((B.lead_logs || []).length) await q(sb.from("lead_logs").upsert(B.lead_logs, { onConflict: "id", ignoreDuplicates: true }), "영업 기록 되돌리기");
        }
        if (pick.has("crm") && (B.customers || []).length) {
          await q(sb.from("customers").upsert(B.customers), "손님 카드 되돌리기");
          if ((B.coupons || []).length) await q(sb.from("coupons").upsert(B.coupons), "쿠폰 되돌리기");
          if ((B.customer_logs || []).length) await q(sb.from("customer_logs").upsert(B.customer_logs, { onConflict: "id", ignoreDuplicates: true }), "손님 기록 되돌리기");
          CRM_READY = null;
        }
        if (pick.has("templates") && (B.templates || []).length) await q(sb.from("templates").upsert(B.templates), "템플릿 되돌리기");
        if (pick.has("catimg")) { const c = (B.settings || []).find(x => x.key === "cat_imgs"); if (c) await q(sb.from("settings").upsert({ key: "cat_imgs", value: c.value }), "카테고리 사진 되돌리기"); }
        d.remove(); toast("되돌렸어요 ✅ 사이트 공유 미리보기는 3시간 안에 따라 바뀌어요"); await loadAll(); showTab(TAB);
      } catch (e) { /* q가 오류를 보여 줘요 */ }
    }, "체크한 항목이 백업 때 내용으로 바뀌어요.", "되돌리기", true);
  };
}
async function drawAccount() {
  $("tab-acc").innerHTML = `<div class="two" style="margin-top:16px;align-items:start">
    <div class="box"><h3>내 계정</h3><div>${esc(ME.email)}</div>
      <form id="pwForm" style="display:grid;gap:10px">
        <label class="f"><span>새 비밀번호 (8자 이상)</span><input type="password" id="pw1" minlength="8" autocomplete="new-password" required></label>
        <label class="f"><span>한 번 더</span><input type="password" id="pw2" minlength="8" autocomplete="new-password" required></label>
        <div class="err-text" id="pwErr"></div>
        <div class="btn-row"><button class="btn main">비밀번호 바꾸기</button><button class="btn" type="button" id="logout">로그아웃</button></div></form></div>
    <div class="box"><h3>관리자</h3><div id="adminList" class="hint">불러오는 중…</div>
      <form id="addAdm" style="display:flex;gap:8px"><input type="email" id="admEmail" placeholder="직원 이메일" required style="flex:1;padding:9px 11px;border:1px solid var(--line);border-radius:9px"><select id="admRole" style="padding:9px;border:1px solid var(--line);border-radius:9px"><option value="full">관리자 (전부)</option><option value="field">👷 현장 영업 직원</option></select><button class="btn">추가</button></form><div class="hint" style="margin-top:6px">👷 <b>현장 영업 직원</b>: 업체 정보 · 가격 · 사진 입력, 업체 영업 보드, 링크 · QR, 영업 매뉴얼만 보여요 (베트남어 화면). 예약 · 손님 · 채팅 · 정산 · 후기 · 계약서 · 설정은 잠겨요. 업체 게시는 관리자만 해요.</div>
      <div class="hint">직원 추가 순서: ① 여기에 이메일 추가 → ② Supabase → <b>Authentication → Users → Add user → Create new user</b>에서 같은 이메일과 임시 비밀번호로 계정 만들기 (Auto Confirm 켜기) → ③ 직원이 로그인한 뒤 '비밀번호 바꾸기'.</div></div>
  </div>
  <div class="box" style="margin:14px 0 0" id="backupBox"><h3>🛟 자동 백업</h3><div class="hint">불러오는 중…</div></div>
  <div class="box" style="margin:14px 0 0" id="partyABox"><h3>👤 계약서 갑(Bên A) 정보</h3><div class="hint">'소개 용역형' 계약서에 들어가는 갑의 성명 · 국적 · 연락처예요. 이 화면과 데이터베이스에만 저장되고 코드 · 저장소에는 없어요. 여권번호는 받지 않아요.</div><div class="btn-row"><button class="btn sm" id="partyABtn">갑 정보 입력 · 수정</button></div></div>
  <div class="box" style="margin:14px 0 0" id="slackBox"><h3>💬 슬랙 알림</h3><div class="hint">불러오는 중…</div></div>
  <div class="box" style="margin:14px 0 40px"><h3>백업</h3>
    <div class="hint">업체·예약·정산·후기 전체를 파일로 내려받아요. 한 달에 한 번 정도 받아 두면 안전해요.</div>
    <div class="btn-row"><button class="btn" id="bkAll">⬇ 전체 백업 (JSON)</button><button class="btn" id="bkShopsJs">⬇ 사이트 기본 파일 (shops.js)</button></div></div>`;
  { const pb = $("partyABtn"); if (pb) pb.onclick = () => udEnsure("shopsx").then(() => openPartyA()).catch(() => {}); }
  $("pwForm").onsubmit = async e => {
    e.preventDefault();
    if ($("pw1").value !== $("pw2").value) { $("pwErr").textContent = "두 비밀번호가 달라요."; return; }
    const r = await sb.auth.updateUser({ password: $("pw1").value });
    if (r.error) { $("pwErr").textContent = "바꾸지 못했어요: " + r.error.message; return; }
    $("pwErr").textContent = ""; e.target.reset(); toast("비밀번호를 바꿨어요 ✅");
  };
  $("logout").onclick = async () => { await sb.auth.signOut(); location.reload(); };
  const drawAdmins = async () => {
    const [a, e] = await Promise.all([sb.from("admins").select("*").order("created_at"), sb.from("admin_emails").select("*").order("created_at")]);
    const active = new Set((a.data || []).map(x => x.email.toLowerCase()));
    $("adminList").innerHTML = `<div class="hint" style="margin:0 0 6px">닉네임: 할 일·댓글·알림에 이메일 대신 보여요. <b>@닉네임</b>으로 부를 수 있어요 (띄어쓰기 없이 12자까지).</div>` + (a.data || []).map(x => `<div class="adm-row">✅ <input class="nick-in" data-nick="${esc(x.user_id)}" value="${esc(x.name || "")}" placeholder="닉네임" maxlength="12"><small>${esc(x.email)}${x.user_id === ME.id ? " (나)" : ""}</small><select class="role-sel" data-role="${esc(x.email)}" ${x.user_id === ME.id ? "disabled" : ""}><option value="full" ${x.role !== "field" ? "selected" : ""}>관리자</option><option value="field" ${x.role === "field" ? "selected" : ""}>👷 현장 영업</option></select></div>`).join("") +
      (e.data || []).filter(x => !active.has(x.email.toLowerCase())).map(x => `<div>⏳ ${esc(x.email)} <span class="hint">— 아직 로그인 안 함 · ${x.role === "field" ? "👷 현장 영업" : "관리자"}</span> <button class="btn sm danger" data-rm="${esc(x.email)}">빼기</button></div>`).join("");
    $("adminList").querySelectorAll("[data-nick]").forEach(inp => inp.onchange = async () => {
      const v = inp.value.trim();
      if (v && !NICK_RE.test(v)) { toast("닉네임은 띄어쓰기 없이 한글·영문·숫자로 12자까지예요"); inp.value = ""; return; }
      if (v && (a.data || []).some(x => x.user_id !== inp.dataset.nick && ((x.name || "").toLowerCase() === v.toLowerCase() || x.email.split("@")[0].toLowerCase() === v.toLowerCase()))) { toast("다른 사람이 쓰는 이름이에요"); return; }
      const r = await sb.from("admins").update({ name: v || null }).eq("user_id", inp.dataset.nick); if (r.error) return dbErr(r.error);
      const em = (a.data.find(y => y.user_id === inp.dataset.nick) || {}).email, m = ADMINS.find(x => x.email === em); if (m) m.name = v || null;
      toast(v ? `닉네임을 '${v}'(으)로 정했어요` : "닉네임을 지웠어요");
    });
    $("adminList").querySelectorAll("[data-role]").forEach(sel => sel.onchange = async () => { const r = await sb.rpc("admin_set_role", { em: sel.dataset.role, r: sel.value }); if (r.error) { dbErr(r.error); drawAdmins(); return; } toast(sel.value === "field" ? "👷 현장 영업 직원으로 바꿨어요 (다음 로그인부터)" : "관리자로 바꿨어요 (다음 로그인부터)"); });
    $("adminList").querySelectorAll("[data-rm]").forEach(b => b.onclick = async () => { await sb.from("admin_emails").delete().eq("email", b.dataset.rm); drawAdmins(); });
  };
  drawAdmins(); drawSlack(); drawBackup();
  $("addAdm").onsubmit = async e => { e.preventDefault(); const r = await sb.from("admin_emails").insert({ email: $("admEmail").value.trim().toLowerCase(), added_by: ME.email, role: $("admRole").value }); if (r.error) dbErr(r.error); else { $("admEmail").value = ""; drawAdmins(); toast("추가했어요"); } };
  const dl = (name, text, type) => { const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000); };
  $("bkAll").onclick = async () => {
    try { await ensureShopsFull(); } catch (e) { return dbErr(e, "업체 불러오기"); }
    const ev = await fetchAll(() => sb.from("booking_events").select("*").order("id"));
    dl(`엉클데이_백업_${vnToday()}.json`, JSON.stringify({ at: new Date().toISOString(), shops: shops.map(s => ({ ...s, _meta: META[s.id], _private: PRIV[s.id] })), catImgs, bookings: BOOKINGS, events: ev.data || [], settlements: SETTLES, reviews: RVS }, null, 1), "application/json");
  };
  $("bkShopsJs").onclick = async () => { try { await ensureShopsFull(); } catch (e) { return dbErr(e, "업체 불러오기"); } dl("shops.js", "/* 업체 목록 (데이터베이스에 연결되지 않을 때 쓰는 기본 파일) */\nconst SHOPS = " + JSON.stringify(shops.filter(isPub).map(s => splitShop(s)[0])) + ";\n", "text/javascript"); };
}

/* ===== 처음 한 번: 기존 업체를 데이터베이스로 옮기기 ===== */
async function offerMigration() {
  // 기존 사이트 업체가 하나도 옮겨지지 않았을 때만 (엑셀로 새 업체를 먼저 올렸어도 물어봐요)
  if (typeof SHOPS === "undefined" || !SHOPS.length || SHOPS.some(s => shops.some(x => x.id === s.id))) return;
  const n = notice("warn", `<span class="grow"><b>기존 업체가 아직 데이터베이스에 없어요.</b> 지금 사이트에 있는 업체 ${SHOPS.length}곳(사진, 메뉴, 확인 메모 포함)과 카테고리 사진을 옮길까요?</span><button class="btn main sm" id="migBtn">옮기기</button>`, "nMig");
  $("migBtn").onclick = async () => {
    $("migBtn").disabled = true; $("migBtn").textContent = "옮기는 중…";
    const notes = typeof ADMIN_NOTES !== "undefined" ? ADMIN_NOTES : {};
    try {
      await q(sb.from("shops").upsert(SHOPS.map((s, i) => { const d = clone(s); delete d.review; delete d.checks; return { id: s.id, data: d, sort: i, published: true, updated_by: ME.email }; })), "업체 옮기기");
      await q(sb.from("shop_private").upsert(SHOPS.map(s => ({ shop_id: s.id, notes: notes[s.id] || {}, commission_rate: 0, contract: {} }))), "업체 메모 옮기기");
      if (typeof CAT_IMGS !== "undefined" && Object.keys(CAT_IMGS).length) await q(sb.from("settings").upsert({ key: "cat_imgs", value: CAT_IMGS }), "카테고리 사진 옮기기");
      await loadShops(); n.remove(); showTab("shops"); toast(`업체 ${shops.length}곳을 옮겼어요 ✅ 이제 각 업체에 수수료율을 넣어 주세요.`, 5000);
    } catch (e) { $("migBtn").disabled = false; $("migBtn").textContent = "다시 시도"; }
  };
}

/* ===== 조사한 업체 가져오기 (Claude가 imports/ 폴더에 올려 둔 파일) ===== */
const filled = v => v != null && v !== "" && !(Array.isArray(v) && !v.length) && !(typeof v === "object" && !Array.isArray(v) && !Object.values(v).some(filled));
// 가져온 값이 있는 칸만 바꾸고, 사진·가격표·후기·계약 정보처럼 파일에 없는 건 그대로 둬요
function mergeShop(o, n) {
  const r = clone(o);
  Object.entries(n).forEach(([k, v]) => {
    if (!filled(v)) return;
    if (v && typeof v === "object" && !Array.isArray(v) && r[k] && typeof r[k] === "object" && !Array.isArray(r[k])) {
      r[k] = { ...r[k] }; Object.entries(v).forEach(([kk, vv]) => { if (filled(vv)) r[k][kk] = vv; });
    } else r[k] = clone(v);
  });
  return r;
}
// Claude가 정리한 할 일 목록을 할 일 보드에 한 번에 넣기
function openTaskImport(f, data, note) {
  const PRI_N = { 0: "낮음", 1: "보통", 2: "높음" };
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(760px,calc(100% - 32px))"><h2>📋 ${esc(f.title)}</h2>
    <p class="hint">넣을 것만 체크하세요. 담당자는 나(${esc(typeof who === "function" ? who(ME.email) : ME.email)})로 들어가요. 넣은 뒤에 보드에서 담당자·마감일을 바꿀 수 있어요.</p>
    <div style="max-height:52vh;overflow:auto;border:1px solid var(--line);border-radius:10px">
    ${data.tasks.map((t, i) => `<label style="display:flex;gap:10px;padding:10px 12px;border-bottom:1px solid var(--line);cursor:pointer;align-items:flex-start">
      <input type="checkbox" data-ti="${i}" checked style="margin-top:4px"><span>${t.status === "done" ? "✅ " : ""}<b>${esc(t.title)}</b> <small class="hint">· ${PRI_N[t.priority ?? 1]}${t.due ? " · 마감 " + esc(t.due) : ""}${t.group ? " · " + esc(t.group) : ""}</small>
      ${t.note ? `<br><small class="hint">${esc(t.note)}</small>` : ""}</span></label>`).join("")}</div>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes>${data.tasks.every(t => t.status === "done") ? "완료 칸에 넣기" : "할 일 보드에 넣기"}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const pick = [...d.querySelectorAll("[data-ti]:checked")].map(x => data.tasks[+x.dataset.ti]);
    if (!pick.length) { toast("고른 할 일이 없어요"); return; }
    const rows = pick.map(t => ({ title: t.title, memo: t.memo || (t.note ? `<p>${esc(t.note)}</p>` : ""), status: ["todo", "doing", "done"].includes(t.status) ? t.status : "todo", priority: t.priority ?? 1, due: t.due || null, assignee: ME.email, watchers: [] }));
    const r = await sb.from("tasks").insert(rows); if (r.error) return dbErr(r.error, "할 일 넣기");
    await markImport(f.id); d.remove(); if (note) note.remove();
    toast(`할 일 ${rows.length}개를 넣었어요 ✅`);
    if (typeof loadWork === "function") { await loadWork(); if (TAB === "work" || TAB === "sales") drawWork(); else if (TAB === "dash") drawDash(); }
  };
}
async function importsDone() {
  const r = await sb.from("settings").select("value").eq("key", "imports_done");
  return (r.data && r.data[0] && r.data[0].value) || [];
}
async function markImport(id) {
  const done = await importsDone();
  if (!done.includes(id)) await sb.from("settings").upsert({ key: "imports_done", value: [...done, id] });
}
// imports/ 는 www.uncleday.com 에 올리지 않아서(_config.yml) GitHub 에서 읽어요
const IMPORTS = "https://raw.githubusercontent.com/wootaengboy-hue/uncleday/main/imports/";
async function checkImports() {
  let idx;
  try { const r = await fetch(IMPORTS + "index.json?t=" + Date.now(), { cache: "no-store" }); if (!r.ok) return; idx = await r.json(); } catch (e) { return; }
  const done = await importsDone();
  (idx.files || []).filter(f => !done.includes(f.id)).forEach(f => {
    const n = notice("info", `<span class="grow">${f.kind === "tasks" ? (f.done ? `✅ <b>${esc(f.title)}</b> — 작업 ${f.count}개를 낙서장 '완료' 칸에 넣을 수 있어요.` : `📋 <b>${esc(f.title)}</b> — 할 일 ${f.count}개를 보드에 넣을 수 있어요.`) : `🔎 <b>${esc(f.title)}</b> — 조사한 업체 ${f.count}곳 정보가 준비됐어요.`}</span><button class="btn main sm" data-imp>미리보기·가져오기</button><button class="btn sm" data-skip>안 가져오기</button>`, "imp-" + f.id);
    n.querySelector("[data-imp]").onclick = () => openImport(f, n);
    n.querySelector("[data-skip]").onclick = () => confirmBox("이 자료를 가져오지 않을까요?", async () => { await markImport(f.id); n.remove(); toast("알림을 지웠어요"); }, "나중에 다시 보이지 않아요.", "안 가져오기", false);
  });
}
async function openImport(f, note) {
  let data;
  try { data = await (await fetch(IMPORTS + f.file + "?t=" + Date.now(), { cache: "no-store" })).json(); } catch (e) { toast("파일을 읽지 못했어요"); return; }
  if (data.tasks) return openTaskImport(f, data, note);
  const list = (data.shops || []).filter(s => s.id && s.name && catOf(s.cat) && cityOf(s.city));
  const add = list.filter(s => !shops.some(x => x.id === s.id)), upd = list.filter(s => shops.some(x => x.id === s.id));
  const info = s => [s.address && filled(s.address) ? "주소" : "", s.open ? "영업시간" : "", (s.menu || []).length ? `메뉴 ${s.menu.length}개` : "", (s.tags || []).length ? "태그" : "", s.desc && filled(s.desc) ? "소개" : ""].filter(Boolean).join(" · ") || "이름만";
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal" style="width:min(760px,calc(100% - 32px))"><h2>${esc(f.title)}</h2>
    <p>새 업체 <b>${add.length}</b>곳 · 기존 업체 정보 보강 <b>${upd.length}</b>곳</p>
    <p class="hint">기존 업체는 <b>파일에 내용이 있는 칸만</b> 바뀌어요. 사진·가격표·후기·수수료·계약 정보와 사이트 공개 여부는 그대로예요. 확인 필요 메모는 새 내용으로 바뀌어요.</p>
    <div style="max-height:46vh;overflow:auto;border:1px solid var(--line);border-radius:10px">
    <table class="t"><thead><tr><th>업체</th><th>카테고리</th><th>들어가는 정보</th><th class="num">확인 필요</th></tr></thead><tbody>
    ${list.map(s => `<tr><td><b>${esc(s.name.ko)}</b> ${add.includes(s) ? `<span class="badge new">새로</span>` : ""}</td><td>${esc(catName(s.cat))}</td><td class="hint">${esc(info(s))}</td><td class="num">${(s.review || []).length}</td></tr>`).join("")}
    </tbody></table></div>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes ${list.length ? "" : "disabled"}>${list.length}곳 가져오기</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const btn = d.querySelector("[data-yes]"); btn.disabled = true; btn.textContent = "저장 중…";
    let sort = Math.max(0, ...Object.values(META).map(m => m.sort || 0)), ok = 0;
    for (const n of list) {
      const o = shops.find(x => x.id === n.id);
      const s = o ? mergeShop(o, n) : mergeShop(blankShop(), n);
      if (!o) META[s.id] = { published: true, sort: ++sort };
      if (n.review) s.review = n.review;
      if (n.contract) {             // 업체 전화 등은 손님 화면이 아니라 관리자용 계약 정보로
        delete s.contract; const pv = PRIV[s.id] || { commission_rate: 0, contract: {} };
        PRIV[s.id] = { ...pv, contract: { ...(pv.contract || {}), ...Object.fromEntries(Object.entries(n.contract).filter(([k, v]) => filled(v) && !filled((pv.contract || {})[k]))) } };
      }
      try { await dbSaveShop(s); ok++; if (o) shops[shops.indexOf(o)] = s; else shops.push(s); } catch (e) { console.error(e); }
    }
    if (ok === list.length) { await markImport(f.id); note.remove(); }
    d.remove(); drawList(); showTab("shops");
    toast(ok === list.length ? `${ok}곳을 가져왔어요 ✅` : `${ok}곳 저장, ${list.length - ok}곳 실패했어요. 다시 눌러 주세요.`, 4500);
  };
}

/* ===== 로그인 ===== */
function gate(html) { $("gate").hidden = false; $("app").hidden = true; $("tabs").hidden = true; $("gate").innerHTML = html; }
function loginForm(msg = "") {
  gate(`<h1>엉클데이 관리자</h1><p class="hint" style="text-align:center">이메일과 비밀번호로 로그인해요</p>
    <form id="lf"><label class="f"><span>이메일</span><input type="email" id="lEmail" autocomplete="username" required></label>
      <label class="f"><span>비밀번호</span><input type="password" id="lPw" autocomplete="current-password" required></label>
      <div class="err-text" id="lErr">${msg}</div>
      <button class="btn main" style="justify-content:center;padding:11px">로그인</button>
      <button type="button" class="lnk" id="forgot">비밀번호를 잊었어요</button></form>
    <p style="text-align:center;margin:16px 0 0"><a href="./" style="color:var(--sub);font-size:13px">사이트로 돌아가기</a></p>`);
  $("lEmail").focus();
  $("lf").onsubmit = async e => {
    e.preventDefault(); $("lErr").textContent = "확인 중…";
    const r = await sb.auth.signInWithPassword({ email: $("lEmail").value.trim(), password: $("lPw").value });
    if (r.error) { $("lErr").textContent = /invalid/i.test(r.error.message) ? "이메일이나 비밀번호가 맞지 않아요." : "로그인하지 못했어요: " + r.error.message; return; }
    afterLogin(r.data.session);
  };
  $("forgot").onclick = async () => {
    const em = $("lEmail").value.trim();
    if (!em) { $("lErr").textContent = "위에 이메일을 먼저 적어 주세요."; return; }
    const r = await sb.auth.resetPasswordForEmail(em, { redirectTo: location.origin + location.pathname });
    $("lErr").textContent = r.error ? "메일을 보내지 못했어요: " + r.error.message : "비밀번호 재설정 메일을 보냈어요. 메일의 링크를 눌러 주세요. (스팸함도 확인)";
  };
}
// first: 현장 영업 직원 첫 로그인 (임시 비밀번호 → 내 비밀번호) · 화면이 베트남어 전환 전이라 두 언어로 써요
function newPasswordForm(first) {
  gate(`<h1>${first ? "Đổi mật khẩu · 비밀번호 바꾸기" : "새 비밀번호 정하기"}</h1>${first ? `<p class="hint" style="text-align:center">Lần đầu đăng nhập: hãy đổi mật khẩu tạm thành mật khẩu của riêng bạn (ít nhất 8 ký tự).<br>첫 로그인이에요. 임시 비밀번호를 내 비밀번호(8자 이상)로 바꿔 주세요.</p>` : ""}<form id="nf"><label class="f"><span>${first ? "Mật khẩu mới · 새 비밀번호 (8+)" : "새 비밀번호 (8자 이상)"}</span><input type="password" id="n1" minlength="8" autocomplete="new-password" required></label>
    <label class="f"><span>${first ? "Nhập lại · 한 번 더" : "한 번 더"}</span><input type="password" id="n2" minlength="8" autocomplete="new-password" required></label><div class="err-text" id="nErr"></div>
    <button class="btn main" style="justify-content:center;padding:11px">${first ? "Lưu · 저장하기" : "저장하고 들어가기"}</button></form>`);
  $("nf").onsubmit = async e => {
    e.preventDefault();
    if ($("n1").value !== $("n2").value) { $("nErr").textContent = "두 비밀번호가 달라요 · Hai mật khẩu không giống nhau"; return; }
    const btn = $("nf").querySelector("button"); btn.disabled = true;
    const r = await sb.auth.updateUser({ password: $("n1").value });
    if (r.error) {
      btn.disabled = false;
      $("nErr").textContent = /different from the old|same_password|same/i.test(r.error.message + (r.error.code || "")) ? "임시 비밀번호와 다른 비밀번호로 정해 주세요 · Hãy chọn mật khẩu khác mật khẩu tạm"
        : /weak|at least|characters/i.test(r.error.message) ? "비밀번호가 너무 쉬워요. 8자 이상, 영어+숫자로 · Mật khẩu quá yếu, hãy dùng ít nhất 8 ký tự gồm chữ và số"
        : "비밀번호를 바꾸지 못했어요 · Không đổi được mật khẩu: " + r.error.message;
      return;
    }
    // '바꿨음' 표시는 따로 저장해요 (계정 정보 + 이 브라우저 둘 다 — 하나가 늦게 반영돼도 다시 묻지 않게)
    try { await sb.auth.updateUser({ data: { pw_set: true } }); } catch (er) {}
    try { localStorage.setItem("ud-pwset-" + (r.data && r.data.user ? r.data.user.id : ""), "1"); } catch (er) {}
    try { await sb.auth.refreshSession(); } catch (er) {}
    toast("비밀번호를 바꿨어요 ✅");
    if (started) { $("gate").hidden = true; $("app").hidden = false; $("tabs").hidden = false; return; }   // 들어와 있는 중에 바꾼 경우
    const s = await sb.auth.getSession(); afterLogin(s.data.session);
  };
}
let started = false, recovering = false;
async function afterLogin(session) {
  if (!session || started) return;
  ME = { email: session.user.email, id: session.user.id };
  const ok = await sb.rpc("claim_admin");
  if (ok.error || !ok.data) { gate(`<h1>관리자 권한이 없어요</h1><p class="hint" style="text-align:center">${esc(ME.email)} 계정은 관리자로 등록되지 않았어요. 기존 관리자에게 '계정 → 관리자 추가'를 부탁하세요.</p><p style="text-align:center"><button class="btn" id="lo">다른 계정으로 로그인</button></p>`); $("lo").onclick = async () => { await sb.auth.signOut(); location.reload(); }; return; }
  try { const rr = await sb.rpc("my_role"); if (!rr.error && rr.data) ROLE = rr.data; } catch (e) {}
  // 👷 현장 영업 직원: 첫 로그인이면 임시 비밀번호부터 바꾸게 해요 (⚙️ 계정 화면을 못 보니까)
  const um = (await sb.auth.getUser()).data?.user?.user_metadata || session.user.user_metadata || {};
  let pwLocal = false; try { pwLocal = localStorage.getItem("ud-pwset-" + session.user.id) === "1"; } catch (e) {}
  if (IS_FIELD() && !um.pw_set && !pwLocal) { newPasswordForm(true); return; }
  started = true;
  document.body.classList.toggle("role-field", IS_FIELD());
  { const tb = $("trBtn"); if (tb) { tb.hidden = IS_FIELD(); if (!IS_FIELD()) tb.onclick = () => udEnsure("tr").then(() => trToggle()).catch(() => {}); } }   // 🌐 번역기: 관리자(full)만
  if (IS_FIELD() && typeof adminLangInit === "function") adminLangInit();
  if (IS_FIELD() && !$("myPw")) { const b = document.createElement("button"); b.id = "myPw"; b.className = "btn sm"; b.type = "button"; b.textContent = "🔑 비밀번호"; b.title = "비밀번호 바꾸기"; b.onclick = () => newPasswordForm(true); $("me").after(b);
    // 👷 현장 직원은 ⚙️ 계정 화면을 못 보니 로그아웃 버튼도 위에 둬요
    const o = document.createElement("button"); o.id = "myOut"; o.className = "btn sm"; o.type = "button"; o.textContent = "로그아웃"; o.onclick = async () => { await sb.auth.signOut(); location.reload(); }; b.after(o); }
  gate(`<h1>불러오는 중…</h1>`);
  try { if (IS_FIELD()) { await Promise.all([loadShops(), loadWork(), loadThreads().catch(() => {})]); } else { await Promise.all([loadShopsLite(), loadBookings()]); await loadTold(); loadRest(); } }
  catch (e) { gate(`<h1>불러오지 못했어요</h1><p class="hint" style="text-align:center">${esc(e.message || "")}<br>데이터베이스 설정(schema.sql)을 실행했는지 확인해 주세요.</p>`); started = false; return; }
  $("gate").hidden = true; $("app").hidden = false; $("tabs").hidden = false;
  $("me").textContent = ME.email;
  initShops();
  document.querySelectorAll("#tabs button, #accBtn").forEach(b => b.onclick = () => showTab(b.dataset.tab));
  // 왼쪽 위 로고 · '관리자' → 관리자 첫 화면(포털 홈). 손님 사이트는 오른쪽 '사이트 보기'
  $("logoHome").onclick = e => { e.preventDefault(); PORTAL.view = "home"; try { sessionStorage.setItem("ptView", "home"); } catch (er) {} showTab("home"); window.scrollTo(0, 0); };
  oldResvHash(location.hash.slice(1));
  const [h, hv] = location.hash.slice(1).split("/");
  if (h === "home" && hv) PORTAL.view = hv;
  if (h === "crm" && ["inq", "cust", "trash"].includes(hv) && typeof crmView !== "undefined") crmView = hv;
  atmBadge(); setInterval(atmBadge, 300000);
  NAV_QUIET = true; showTab(TABS_ALL.includes(h) ? h : "home"); NAV_QUIET = false;
  // 슬랙 알림의 링크(#chat/대화번호)로 들어오면 그 손님 대화를 바로 열어요
  if (h === "chat" && hv) BG.then(() => { if (TAB === "chat") openThread(hv).then(() => setTimeout(() => $("tab-chat").scrollIntoView({ block: "start" }), 300)); });
  if (!IS_FIELD()) { offerMigration(); checkImports(); initNotis(); }
  udIdlePrefetch();
  // 1분마다 새 예약·후기 확인 (창이 숨겨져 있으면 쉬고, 다시 보이면 한 번 바로 확인해요)
  // 지금 탭에 필요한 것만 다시 받아요: 예약 · 후기는 항상(숫자 배지) · 할 일은 홈 · 업무 탭만 · 방문 통계는 대시보드만
  let lastLive = Date.now(), liveBusy = false, LIVE_SIG = null;
  const refreshLive = async () => {
    if (document.hidden || $("layer").innerHTML || BG_BUSY || liveBusy) return;
    liveBusy = true; lastLive = Date.now();
    try {
      const before = BOOKINGS.length, rvBefore = RVS.length;
      if (IS_FIELD()) { try { await Promise.all([loadWork(), loadThreads().catch(() => {})]); } catch (e) {} if (typeof chatCount === "function") chatCount(); if (TAB === "work" && !document.querySelector(".overlay")) showTab(TAB); else if (TAB === "chat" && !CHAT_CUR && !document.querySelector(".overlay")) drawChat(); return; }
      // 가벼운 확인 먼저: 예약 기록(booking_events)의 마지막 번호 · 후기 개수가 그대로면 예약 · 후기 전체를 다시 받지 않아요 (5분에 한 번은 안전하게 전부 받아요)
      let same = false, evId = null, rvN = null;
      try {
        const [e, v] = await Promise.all([sb.from("booking_events").select("id").order("id", { ascending: false }).limit(1), sb.from("reviews").select("id", { count: "exact", head: true })]);
        if (!e.error && !v.error) { evId = e.data && e.data[0] ? e.data[0].id : 0; rvN = v.count; same = !!LIVE_SIG && LIVE_SIG.ev === evId && LIVE_SIG.rv === rvN && Date.now() - LIVE_SIG.at < 300000; }
      } catch (x) { same = false; }
      const jobs = [];
      if (!same) { jobs.push(loadBookings(), loadReviews()); if (evId != null) LIVE_SIG = { ev: evId, rv: rvN, at: Date.now() }; }
      if (TAB === "dash") jobs.push(loadStats(vnMonth(), true));
      if ((TAB === "home" || TAB === "work" || TAB === "sales") && Date.now() - WORK_AT > 300000) { jobs.push(loadWork()); WORK_AT = Date.now(); }   // 할 일 · 리드 · 메모 전체는 5분에 한 번
      try { await Promise.all(jobs); if (!same) await loadTold(); } catch (e) { return; }
      if (!jobs.length) return;
      if (BOOKINGS.length > before) toast(`🔔 새 예약 ${BOOKINGS.length - before}건이 들어왔어요`, 5000);
      if (RVS.length > rvBefore) toast(`⭐ 새 후기가 들어왔어요`, 4000);
      const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#app input, #app textarea, #app select");
      if (["dash", "bk", "rv", "work", "sales"].includes(TAB) && !typing && !document.querySelector(".overlay")) showTab(TAB); else drawCounts();
    } finally { liveBusy = false; }
  };
  setInterval(refreshLive, 60000);
  // 업체 자세한 칸이 뒤에서 채워지면 지금 보는 화면을 한 번 다시 그려요 (입력 중 · 열린 창이 있으면 건드리지 않아요)
  window.onShopsHydrated = () => {
    const typing = document.activeElement && document.activeElement.closest && document.activeElement.closest("#app input, #app textarea, #app select");
    if (typing || $("layer").innerHTML || document.querySelector(".overlay")) return;
    if (TAB === "home") { if (typeof drawPortal === "function") drawPortal(true); } else if (TAB !== "shops" && TAB !== "chat" && TAB !== "crm") showTab(TAB);
  };
  // ⏰ 보조 장치: pg_cron 이 안 돌아도 관리자 화면이 열려 있으면 1분마다 '보낼 때가 된 2시간 전 알림'을 보내요 (관리자만 · 같은 예약은 두 번 안 나가요 · universe106)
  let remOff = false;
  const remTick = async () => {
    if (remOff || document.hidden || IS_FIELD()) return;
    const r = await sb.rpc("reminder_tick");
    if (r.error) { remOff = true; return; }
    if (r.data > 0 && typeof loadRem === "function") { await loadRem(); if (TAB === "bk" && !document.querySelector(".overlay")) showTab(TAB); }
  };
  if (!IS_FIELD()) { setTimeout(remTick, 4000); setInterval(remTick, 60000); setTimeout(aiBanner, 7000); setInterval(aiBanner, 300000); }
  document.addEventListener("visibilitychange", () => {
    if (document.hidden || Date.now() - lastLive <= 30000) return;
    refreshLive();
    if (!IS_FIELD() && typeof loadNotis === "function") loadNotis(false);   // 알림 · 채팅 숫자도 한 번 바로
    if (!BG_BUSY && !IS_FIELD()) loadThreads().then(() => { if (typeof chatCount === "function") chatCount(); }).catch(() => {});
  });
}

(async () => {
  if (!ON) {
    gate(`<h1>데이터베이스 연결이 필요해요</h1><p class="hint">config.js에 Supabase 주소(url)와 공개 키(key)를 넣으면 이 화면이 로그인 화면으로 바뀌어요.</p>`);
    return;
  }
  sb.auth.onAuthStateChange((ev, session) => {
    if (ev === "PASSWORD_RECOVERY") { recovering = true; newPasswordForm(); }
  });
  const { data } = await sb.auth.getSession();
  if (RECOVERY || recovering) { recovering = true; newPasswordForm(); return; }
  if (data.session) afterLogin(data.session); else loginForm();
})();

/* ===== 창 닫기: Esc 키나 창 바깥(어두운 곳)을 누르면 닫혀요. 고친 내용이 있으면 한 번 물어봐요 ===== */
(() => {
  const snap = window.overlaySnap = d => [...d.querySelectorAll("input, select, textarea")].map(i => i.type === "checkbox" || i.type === "radio" ? i.checked : i.value).join("\u0001")
    + "\u0002" + [...d.querySelectorAll("[contenteditable=true]")].map(e => e.innerHTML).join("\u0001");
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => {
    if (n.nodeType === 1 && n.classList.contains("overlay")) setTimeout(() => { n._snap = snap(n); }, 300);   // 내용이 다 그려진 뒤의 모습을 기억
  }))).observe(document.body, { childList: true });
  const top = () => [...document.querySelectorAll("body > .overlay")].filter(o => !o.hidden && o.querySelector("[data-no]")).pop();
  function tryClose(o) {
    const no = o.querySelector("[data-no]"); if (!no) return;
    const dirty = o._snap !== undefined && snap(o) !== o._snap && !/취소|아니/.test(no.textContent);
    if (!dirty) { no.click(); return; }
    confirmBox("저장하지 않고 닫을까요?", () => no.click(), "고친 내용이 사라져요.", "닫기", true);
  }
  document.addEventListener("keydown", e => {
    if (e.key !== "Escape" || e.defaultPrevented || e.isComposing) return;
    const o = top(); if (!o) return;
    if (document.querySelector(".re-big")) return;   // 크게 보기 중이면 먼저 그것만 닫혀요
    e.preventDefault(); tryClose(o);
  });
  let downOn = null;
  document.addEventListener("mousedown", e => { downOn = e.target; }, true);
  document.addEventListener("click", e => {
    const o = e.target;
    if (!o.classList || !o.classList.contains("overlay") || downOn !== o || o !== top()) return;   // 안에서 끌다가 바깥에서 놓은 건 무시
    if (e.offsetX > o.clientWidth || e.offsetY > o.clientHeight) return;   // 스크롤 막대를 누른 건 무시
    tryClose(o);
  });
})();

// 📋 예약 상세: 방문 전 질문 답 (universe37 · 관리자만 읽기)
// 🎁 예약에 적용된 할인 이벤트 (universe39 bookings.promo) → "개업 3주년 · 20% 할인 (₫450,000 → ₫360,000)"
function pmTxt(p, l) {
  if (!p) return "";
  const t = p.t || {}, nm = t[l] || t.vi || t.ko || t.en || "";
  const off = p.kind === "pct" ? { vi: `Giảm ${p.v}%`, en: `${p.v}% off`, ko: `${p.v}% 할인` }[l] : p.kind === "amt" ? { vi: `Giảm ${vnd(p.v)}`, en: `${vnd(p.v)} off`, ko: `${vnd(p.v)} 할인` }[l] : "";
  return [nm, off].filter(Boolean).join(" · ") + (p.orig && p.price != null && p.price < p.orig ? ` (${vnd(p.orig)} → ${vnd(p.price)})` : "");
}
// 📒 시술 기록 (universe42): 관리자도 보고 고칠 수 있어요 (사장님이 못 쓸 때)
async function bkVisitNote(b) {
  const box = $("bkVn"); if (!box || !["confirmed", "shop_ok", "visited", "settled"].includes(b.status)) return;
  const r = await sb.from("visit_notes").select("*").eq("booking_id", b.id).maybeSingle();
  if (r.error) return;   // universe42 실행 전
  const v = r.data || {};
  box.hidden = false;
  $("bkVnIn").innerHTML = `<label class="f"><span>손님용 (받은 시술 · 다음 추천) <small class="hint">손님 말로 자동 번역돼요</small></span><textarea id="vnPub" rows="2" maxlength="1000">${esc(v.pub || "")}</textarea></label>
    ${v.pub_tr && v.pub_tr.ko && v.lang !== "ko" ? `<p class="hint">🌐 ${esc(v.pub_tr.ko)}</p>` : ""}
    <label class="f"><span>🔒 가게 전용</span><textarea id="vnPriv" rows="2" maxlength="1000">${esc(v.priv || "")}</textarea></label>
    <div style="display:flex;gap:8px;align-items:center"><button class="btn sm main" id="vnSave">기록 저장</button><span class="hint">${v.author ? `작성 ${esc(v.author)} · ${dt(v.updated_at)}` : "아직 기록이 없어요"}</span></div>`;
  $("vnSave").onclick = async () => {
    const x = await sb.rpc("owner_note_save", { bid: b.id, pub: $("vnPub").value, priv: $("vnPriv").value, lg: "ko" });
    if (x.error) return dbErr(x.error, "시술 기록"); toast("시술 기록을 저장했어요"); bkVisitNote(b);
  };
}
const SV_BARE_CATS = [["massage", "마사지"], ["spa", "스파"], ["body", "바디케어"], ["skin", "피부관리"], ["derma", "피부과"], ["surgery", "성형외과"], ["dental", "치과"], ["nail", "네일"], ["hair", "헤어"], ["barber", "이발관"], ["package", "기타 (기본 질문)"]];
// 등록하지 않은 업체 예약: 📋 방문 전 질문을 예약마다 켜고 끔 (bookings.survey · universe124)
async function bkSurvey(b, shop) {
  const bare = !shop;
  if (bare) { const c = b.survey || {}; shop = { cat: c.cat || "package", survey: { on: c.on === true, req: c.req === true } }; const m = $("bkSvIn"); if (m) m.innerHTML = ""; }
  await bkSurvey0(b, shop);
  if (bare) svBareMount(b);
}
function svBareMount(b) {
  const box = $("bkSv"); if (!box) return; box.hidden = false;
  let cfg = $("svCfg"); if (!cfg) { cfg = document.createElement("div"); cfg.id = "svCfg"; cfg.style.cssText = "margin:0 0 10px"; box.insertBefore(cfg, $("bkSvIn")); }
  const c = b.survey || {}, on = c.on === true, hasCol = "survey" in b;
  cfg.innerHTML = `<div class="notice" style="margin:0 0 8px"><span class="grow">등록하지 않은 업체라 업체 설정이 없어요. 이 예약에 방문 전 질문을 보낼지 여기서 정해요 <b>(기본은 꺼짐)</b>.</span></div>
    <div class="two"><label class="f"><span>방문 전 질문</span><select id="svBareCat"><option value="">꺼짐 (질문 안 함)</option>${SV_BARE_CATS.map(([k, n]) => `<option value="${k}" ${on && c.cat === k ? "selected" : ""}>${n} 질문 켜기</option>`).join("")}</select></label>
      <label class="sl-ck" style="align-self:end"><input type="checkbox" id="svBareReq" ${c.req === true ? "checked" : ""}><span><b>방문 전에 꼭 작성</b><small>손님 화면에 '꼭 작성'이라고 표시돼요</small></span></label></div>
    <div class="btns" style="justify-content:flex-start"><button class="btn sm main" id="svBareSave">저장</button><span class="hint" id="svBareMsg">${hasCol ? "" : "먼저 supabase/universe124.sql 을 한 번 실행해 주세요"}</span></div>`;
  $("svBareSave").onclick = async () => {
    const cat = $("svBareCat").value, nv = cat ? { on: true, cat, req: $("svBareReq").checked } : null;
    try { b = await updBooking(b.id, { survey: nv }, "방문 전 질문 설정"); } catch (e) { return; }
    toast(cat ? "방문 전 질문을 켰어요 (손님 확인증에 바로 나와요)" : "방문 전 질문을 껐어요");
    bkSurvey(b, null);
  };
}
async function bkSurvey0(b, shop) {
  const box = $("bkSv"); if (!box || typeof svRows !== "function") return;
  const r = await sb.from("booking_surveys").select("answers,updated_at").eq("booking_id", b.id).maybeSingle();
  const qs = shop ? surveyQs(shop) : [];
  if (r.error) { if (!/booking_surveys|42P01|PGRST20/.test((r.error.message || "") + (r.error.code || ""))) { box.hidden = false; $("bkSvIn").innerHTML = `<p class="hint">${esc(r.error.message)}</p>`; } return; }
  if (!r.data) {
    if (qs.length && ["confirmed", "shop_ok", "reschedule"].includes(b.status)) {
      box.hidden = false;
      $("bkSvIn").innerHTML = `<p class="hint">아직 손님이 답하지 않았어요${shop.survey && shop.survey.req ? " — <b class='err-text'>이 가게는 '꼭 작성'이에요</b>" : ""}.
        ${b.survey_reminded_at ? `방문 전날 채팅 안내를 보냈어요 (${dt(b.survey_reminded_at)}).` : "방문 전날 낮에 채팅으로 자동 안내가 한 번 나가요."}</p>
        <button class="btn sm" type="button" id="svCopy">📋 작성 부탁 문구 복사 (카톡 · 잘로 등)</button>`;
      $("svCopy").onclick = () => {
        const l = ["ko", "vi"].includes(b.lang) ? b.lang : b.lang ? "en" : "ko", link = bkUrl(b);
        copy({ ko: `[엉클데이] ${b.code} 예약 전에 가게가 미리 알고 싶어 하는 질문(알레르기 등)이 있어요. 짧게 답해 주시면 돼요 🙏\n${link}`,
               en: `[Uncle Day] Before your booking ${b.code}, the shop would like you to answer a few short questions (allergies, etc.). It only takes a few short answers 🙏\n${link}`,
               vi: `[Uncle Day] Trước lịch hẹn ${b.code}, cơ sở muốn bạn trả lời vài câu hỏi ngắn (dị ứng…). Chỉ cần trả lời vài câu ngắn 🙏\n${link}` }[l]);
      };
    }
    return;
  }
  box.hidden = false;
  $("bkSvIn").innerHTML = `<dl class="sv-adm">${svRows(r.data.answers, shop || {}, "ko").map(x => `<dt>${esc(x.q)}</dt><dd class="${x.flag ? "err-text" : ""}">${x.flag ? "⚠️ " : ""}${esc(x.a)}</dd>`).join("")}</dl><p class="hint">작성: ${dt(r.data.updated_at)}</p>`;
}

let CTY_DAYS = 30, CTY_OPEN = null;
async function drawCty(box) {
  if (typeof chatGeo !== "function") return;
  const get = cols => fetchAll(() => { let q = sb.from("chat_threads").select(cols).order("created_at", { ascending: false }).order("id");
    if (CTY_DAYS) q = q.gte("created_at", new Date(Date.now() - CTY_DAYS * 864e5).toISOString()); return q; });
  let r = await get("id,name,created_at,page,contact,lang,last_body,country"); const hasCol = !r.error;
  if (r.error) r = await get("id,name,created_at,page,contact,lang,last_body");
  if (r.error) { box.innerHTML = ""; return; }
  const all = r.data || [], real = all.filter(t => !chatIsTest(t)), nTest = all.length - real.length;
  // 손님이 쓴 글이 하나도 없는 대화(예약 확정 자동 안내 등 시스템이 먼저 만든 방)는 나라 집계에서 빼고 따로 센다
  let gset = null;
  try {
    gset = new Set(); const since = CTY_DAYS ? new Date(Date.now() - CTY_DAYS * 864e5).toISOString() : null;
    for (let pg = 0; pg < 20; pg++) {
      let q = sb.from("chat_messages").select("thread_id").eq("sender", "guest").order("created_at", { ascending: false }).range(pg * 1000, pg * 1000 + 999);
      if (since) q = q.gte("created_at", since);
      const m = await q; if (m.error) { gset = null; break; }
      (m.data || []).forEach(x => gset.add(x.thread_id)); if ((m.data || []).length < 1000) break;
    }
  } catch (e) { gset = null; }
  const rows = gset ? real.filter(t => gset.has(t.id)) : real, autoRows = gset ? real.filter(t => !gset.has(t.id)) : [];
  const by = {}, area = {}; let local = 0, before = 0;
  rows.forEach(t => { const g = chatGeo(t); const k = g.home || ""; by[k] = (by[k] || 0) + 1; const a = ccArea(g.home); area[a] = (area[a] || 0) + 1; if (g.here === "VN") local++; else if (g.here) before++; });
  const list = Object.entries(by).sort((a, b) => (a[0] === "") - (b[0] === "") || b[1] - a[1]);
  const max = Math.max(1, ...list.map(x => x[1])), tot = rows.length;
  const chip = d => `<button class="btn sm${CTY_DAYS === d ? " main" : ""}" data-ctyd="${d}">${d ? d + "일" : "전체"}</button>`;
  const pct = n => tot ? Math.round(n / tot * 100) + "%" : "";
  box.innerHTML = `<h2 class="sec">🌍 채팅 문의 나라별 <small>추정 · 연락처 국가번호 → 브라우저 언어 → 기기 시간대</small></h2>
    <div style="display:flex;gap:6px;flex-wrap:wrap;margin:0 0 10px">${[7, 30, 90, 0].map(chip).join("")}</div>
    ${nTest ? `<p class="hint cty-tline" data-ctyk="__test" style="margin:0 0 4px">🧪 테스트 채팅 <b>${nTest}</b>건은 빼고 셌어요 <span class="ch-more">목록</span></p>` : ""}${autoRows.length ? `<p class="hint cty-tline" data-ctyk="__auto" style="margin:0 0 4px">🤖 손님 글 없이 자동 안내만 있는 대화 <b>${autoRows.length}</b>건은 빼고 셌어요 <span class="ch-more">목록</span></p>` : ""}${tot ? `<p class="hint" style="margin:0 0 8px">총 <b>${tot}</b>건 · ${["유럽", "아시아", "미주", "오세아니아", "기타", "알 수 없음"].filter(a => area[a]).map(a => `${a} <b>${area[a]}</b>`).join(" · ")}${local + before ? `<br>🕒 문의할 때 위치: 베트남 현지 <b>${local}</b> · 여행 전 (자기 나라) <b>${before}</b>` : ""}</p>
    <div class="cty-list">${list.map(([c, n]) => `<div class="cty-row click${CTY_OPEN === c ? " on" : ""}" data-ctyk="${c}" title="눌러서 채팅 목록 보기 · 나라 바꾸기 · 테스트로 빼기"><span class="cty-nm">${c ? ccFlag(c) + " " + esc(ccName(c)) : "❔ 알 수 없음"} <span class="ch-more">목록</span></span><span class="cty-bar"><i style="width:${Math.max(3, n / max * 100)}%${c && ccArea(c) === "유럽" ? ";background:#6366f1" : ""}"></i></span><b class="cty-n">${n}</b><small class="cty-p">${pct(n)}</small></div>`).join("")}</div>`
      : `<div class="todo"><div class="empty">이 기간에는 채팅 문의가 없어요.</div></div>`}
    <div id="ctyUnk"></div>
    <p class="hint" style="margin:10px 0 24px">11/27 이후 들어온 채팅부터 기기 시간대 · 언어가 함께 기록돼요. 그 전 채팅은 연락처에 국가번호(+44 등)나 영국 07 · 한국 010 · 베트남 0 번호가 있을 때만 자동으로 나와요. 나라 줄을 누르면 채팅 목록이 나와서 나라를 바꾸거나 테스트로 뺄 수 있어요. 보라색 막대 = 유럽.</p>`;
  box.querySelectorAll("[data-ctyd]").forEach(b => b.onclick = () => { CTY_DAYS = +b.dataset.ctyd; drawCty(box); });
  const ub = box.querySelector("#ctyUnk");
  const openList = k => {
    CTY_OPEN = k; box.querySelectorAll("[data-ctyk]").forEach(r => r.classList.toggle("on", r.dataset.ctyk === k));
    if (k == null) { ub.innerHTML = ""; return; }
    if (!hasCol) { ub.innerHTML = `<p class="hint err-text">나라 바꾸기 · 테스트로 빼기는 supabase/universe56.sql 을 먼저 실행해 주세요.</p>`; return; }
    const isT = k === "__test", isA = k === "__auto", these = isT ? all.filter(chatIsTest) : isA ? autoRows : rows.filter(t => (chatGeo(t).home || "") === k);
    const opt = CC_PICK.map(c => `<option value="${c}">${esc(ccName(c))}</option>`).join("");
    ub.innerHTML = `<div class="cty-unk"><div class="cty-uh"><b>${isT ? "🧪 테스트 채팅" : isA ? "🤖 자동 안내만 있는 대화" : k ? ccFlag(k) + " " + esc(ccName(k)) : "❔ 알 수 없음"} ${these.length}건</b>
      ${isT ? `<small class="hint">이름·연락처에 test·테스트가 들어간 건 자동이라 여기서 못 바꿔요</small>` : isA ? `<small class="hint">예약 확정 안내 등 시스템이 먼저 만든 대화예요 · 손님이 글을 쓰면 나라 집계에 들어가요</small>` : `<button class="btn sm" data-ctyall>🧪 이 목록 전부 테스트로</button>`}</div>
      ${these.map(t => { const auto = isT && t.country !== "ZZ"; return `<div class="cty-u"><div><b>${esc(t.name || "손님")}</b> <small>${esc(String(t.created_at).slice(5, 10).replace("-", "/"))}${t.lang ? " · " + esc(t.lang) : ""}${!isT && t.country ? " · 관리자 지정" : ""}</small><br><small class="hint">${esc((t.contact || "연락처 없음").slice(0, 40))} · ${esc((t.last_body || "").slice(0, 40))}</small></div>
      ${auto ? `<small class="hint">자동 테스트</small>` : `<select data-ctyset="${esc(t.id)}"><option value="">${isT ? "테스트 아님으로 되돌리기" : "나라 바꾸기"}</option>${isT ? `<option value="-">↩ 자동 추정으로</option>` : `<option value="ZZ">🧪 테스트 (통계에서 빼기)</option>`}${opt}</select>`} <a class="btn sm" href="#chat/${esc(t.id)}" onclick="event.preventDefault();goChat('${esc(t.id)}')">채팅 보기</a></div>`; }).join("")}</div>`;
    const save = async (ids, v) => { const x = await sb.from("chat_threads").update({ country: v }).in("id", ids); if (x.error) { dbErr(x.error, "나라 지정"); return; }
      toast(v === "ZZ" ? `${ids.length}건을 테스트로 뺐어요` : v ? `${ccName(v)}(으)로 지정했어요` : "자동 추정으로 되돌렸어요"); await drawCty(box); };
    ub.querySelectorAll("[data-ctyset]").forEach(sel => sel.onchange = () => { if (sel.value) save([sel.dataset.ctyset], sel.value === "-" ? null : sel.value); });
    const all1 = ub.querySelector("[data-ctyall]"); if (all1) all1.onclick = () => {
      if (!all1.dataset.sure) { all1.dataset.sure = 1; all1.textContent = `정말 ${these.length}건 모두 테스트로? 한 번 더 누르세요`; all1.classList.add("danger"); return; }
      save(these.map(t => t.id), "ZZ"); };
  };
  box.querySelectorAll("[data-ctyk]").forEach(r => r.onclick = () => openList(CTY_OPEN === r.dataset.ctyk ? null : r.dataset.ctyk));
  if (CTY_OPEN != null && box.querySelector(`[data-ctyk="${CTY_OPEN}"]`)) openList(CTY_OPEN); else CTY_OPEN = null;
}

// 다른 화면(문의 기록 · 대시보드)에서 채팅 하나 열기 — 브라우저 '뒤로'를 누르면 보던 화면으로 돌아와요
function goChat(id) { if (!id) return; CHAT_CUR = id; NAV_QUIET = false; showTab("chat"); NAV_QUIET = true; openThread(id).then(() => { const t = $("tab-chat"); if (t) t.scrollIntoView({ block: "start" }); }); NAV_QUIET = false; }

/* 모바일 모달의 입력칸은 글 길이에 맞춰 늘어나요 (칸 안 스크롤 없이 손가락으로 밀면 모달이 움직이게 · CSS field-sizing 을 못 쓰는 브라우저용) */
(function () {
  if (window.CSS && CSS.supports && CSS.supports("field-sizing", "content")) return;
  const grow = t => { if (!t.closest(".overlay .modal") || !window.matchMedia("(max-width:700px)").matches) return; t.style.height = "auto"; t.style.height = Math.max(96, t.scrollHeight + 2) + "px"; };
  document.addEventListener("input", e => { if (e.target && e.target.tagName === "TEXTAREA") grow(e.target); }, true);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType === 1) n.querySelectorAll && n.querySelectorAll(".modal textarea").forEach(grow); }))).observe(document.body, { childList: true });
})();

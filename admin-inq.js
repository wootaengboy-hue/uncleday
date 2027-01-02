/* =========================================================
   💬 문의 기록 (고객 관리 안) — 채팅만 하고 간 손님까지 자동으로 쌓여요
   - 언제 · 누구 · 어느 나라 · 어느 업체 · 무엇을 · 어디서 왔나 · 결과(예약했나)
   - 따로 적을 필요 없음: 채팅 기록(chat_threads · chat_messages)에서 매번 새로 계산
   ========================================================= */
const INQ = { wish: "",  days: 30, q: "", cty: "", shop: "", topic: "", res: "", ch: "", kind: "", test: false, hid: false, rows: null, key: "" };
const AUTO_AUTHORS = ["🤖 자동 인사", "엉클데이 (자동 안내)"];   // 사람이 답한 것이 아니에요
// 문의 종류 (universe58) — 손님 문의가 아닌 입점 · 사업 협의 등도 따로 기록
const INQ_KIND = { guest: "🙋 손님 문의", partner: "🏪 입점·제휴", biz: "🤝 사업 협의", job: "👔 채용·구직", other: "📝 기타" };
// 사이트 밖 문의 경로 (universe57 inquiries.channel)
const INQ_CH = { kakao: "💛 카톡", zalo: "🔵 잘로", whatsapp: "🟢 왓츠앱", line: "🟩 라인", instagram: "📸 인스타 DM", facebook: "📘 페북 메신저", phone: "📞 전화", email: "✉️ 이메일", visit: "🚶 매장·현장", other: "📝 기타" };
const INQ_TOPICS = [
  ["price", "💰 가격", /가격|얼마|요금|비용|price|cost|how much|rate|giá|bao nhiêu|цен|сколько|стоим|料金|値段|いくら|价格|多少钱/i],
  ["time", "🕒 예약·시간", /예약|가능|내일|오늘|모레|몇 ?시|시간 ?돼|book|reserv|availab|tomorrow|today|tonight|slot|đặt|lịch|ngày mai|hôm nay|запис|брон|завтра|сегодня|予約|空き|明日|今日|预约|预订|明天|今天/i],
  ["menu", "💆 메뉴·코스", /메뉴|코스|마사지|스파|샴푸|네일|피부|왁싱|menu|course|massage|spa|facial|nail|treatment|package|wax|dịch vụ|gói|массаж|спа|маникюр|マッサージ|スパ|メニュー|コース|按摩|水疗|套餐/i],
  ["loc", "📍 위치·길", /위치|어디|주소|가는 ?길|location|where|address|direction|map|near|địa chỉ|ở đâu|где|адрес|場所|どこ|住所|地址|在哪/i],
  ["pickup", "🚕 픽업·이동", /픽업|택시|그랩|pick ?up|taxi|grab|transfer|shuttle|đón|такси|трансфер|送迎|タクシー|接送|出租车/i],
  ["pay", "💳 결제·환불", /결제|카드|현금|환불|송금|pay|card|cash|refund|deposit|thanh toán|tiền mặt|оплат|карт|налич|支払|カード|現金|付款|现金/i],
  ["deal", "🎟 할인·쿠폰", /할인|쿠폰|이벤트|프로모|바우처|discount|coupon|promo|voucher|deal|offer|giảm|khuyến mãi|скидк|купон|акци|割引|クーポン|优惠|折扣/i],
  ["group", "👥 인원·단체", /\d ?명|인원|단체|가족|커플|people|persons?|pax|group|family|couple|friends|người|человек|групп|\d ?人|名様|家族|カップル/i],
  ["hours", "🏪 영업시간", /영업|몇 ?시까지|문 ?(열|닫)|open|close|hours|giờ mở|mở cửa|часы|открыт|закрыт|営業|何時まで|营业/i],
  ["kids", "👶 아이·임산부", /아이|아기|임산부|kid|child|baby|pregnan|trẻ em|bầu|ребен|беремен|子供|妊娠|孩子|孕妇/i],
  ["lang", "🗣 언어·소통", /한국어|영어|통역|korean|english|speak|language|tiếng|русск|язык|日本語|英語|中文|韩语/i]];
const INQ_SRC = { google: "🔎 구글", naver: "🟢 네이버", naverblog: "🟢 네이버 블로그", daum: "다음", bing: "빙", direct: "⌨️ 직접 입력", internal: "엉클데이 안", kakao: "💬 카톡", facebook: "페이스북", fb: "페이스북", instagram: "인스타", ig: "인스타", youtube: "유튜브", zalo: "잘로", tiktok: "틱톡", chatgpt: "🤖 ChatGPT", perplexity: "🤖 Perplexity", claude: "🤖 Claude", gemini: "🤖 Gemini", gbp: "📍 구글 지도", qr: "📱 QR" };
const INQ_DEV = { m: "📱 휴대폰", t: "📟 태블릿", d: "💻 PC" };
const INQ_RES = { book: "📅 예약함", later: "📅 나중에 예약", only: "💬 문의만", wait: "⏳ 답장 안 함" };

// 채팅이 남긴 '보던 화면' 기록에서 업체 찾기 (문의할 때 보던 업체가 맨 앞)
function inqShops(page) {
  const p = String(page || ""), out = [];
  const add = id => { id = decodeURIComponent(id || "").trim(); if (id && !out.includes(id)) out.push(id); };
  if (/^[a-z0-9-]+$/.test(p) && p !== "home" && p !== "voucher") add(p);
  p.split("|").slice(0, 4).join(",").split(",").forEach(x => { let m;
    if ((m = x.match(/#\/shop\/([^/?&]+)/)) || (m = x.match(/^\/(?:(?:en|vi|ja|zh)\/)?s\/([^/]+)/)) || (m = x.match(/shop\.html#([^/?&]+)/))) add(m[1]); });
  return out;
}
const inqDigits = c => { const d = String(c || "").replace(/\D/g, ""); return d.length >= 8 ? d.slice(-8) : ""; };
function inqTime(iso, tz) { try { const p = {}; new Intl.DateTimeFormat("en-GB", { timeZone: tz || "Asia/Ho_Chi_Minh", month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false }).formatToParts(new Date(iso)).forEach(x => p[x.type] = x.value);
  return `${p.month}/${p.day} ${p.hour}:${p.minute}`; } catch (e) { return String(iso).slice(5, 16).replace("T", " "); } }
// 연락처 가리기: 이메일은 앞 2글자만, 번호는 앞 3 · 뒤 4 숫자만
function inqMask(c) { c = String(c || "").trim(); if (!c) return ""; if (c.includes("@")) return c.replace(/^(.{2})[^@]*/, "$1•••");
  const n = (c.match(/\d/g) || []).length; if (n < 8) return c; let i = 0; return c.replace(/\d/g, d => (i++ < 3 || i > n - 4) ? d : "•"); }

async function loadInq() {
  const key = INQ.days + ""; if (INQ.rows && INQ.key === key) return;
  await loadTestRefs();
  const get = cols => fetchAll(() => { let q = sb.from("chat_threads").select(cols).order("created_at", { ascending: false }).order("id");   // 1,000줄씩 이어 받기
    if (INQ.days) q = q.gte("created_at", new Date(Date.now() - INQ.days * 864e5).toISOString()); return q; });
  let t = await get("id,name,contact,lang,page,created_at,last_at,status,booking_id,country,shop_id,kind");
  if (t.error) t = await get("id,name,contact,lang,page,created_at,last_at,status,booking_id,country,shop_id");
  if (t.error) t = await get("id,name,contact,lang,page,created_at,last_at,status,booking_id,country");
  if (t.error) t = await get("id,name,contact,lang,page,created_at,last_at,status,booking_id");
  if (t.error) { INQ.rows = []; INQ.err = t.error.message; return; }
  const ths = t.data || [], ids = ths.map(x => x.id), msgs = {};
  // 서버가 한 번에 1000줄까지만 주니, 가득 차면 대화 묶음을 반으로 나눠 다시 읽어요
  const noMsg = new Set();
  const getMsgs = async part => {
    const r = await sb.from("chat_messages").select("thread_id,sender,author,body,created_at").in("thread_id", part).order("created_at", { ascending: true }).limit(1000);
    if (r.error) return part.forEach(id => noMsg.add(id));
    if ((r.data || []).length >= 1000 && part.length > 1) { const h = Math.ceil(part.length / 2); await getMsgs(part.slice(0, h)); return getMsgs(part.slice(h)); }
    (r.data || []).forEach(m => (msgs[m.thread_id] = msgs[m.thread_id] || []).push(m));
  };
  for (let i = 0; i < ids.length; i += 60) await getMsgs(ids.slice(i, i + 60));
  const bkBy = {}; (BOOKINGS || []).forEach(b => { const d = inqDigits(b.contact) || String(b.contact || "").trim().toLowerCase(); if (d) (bkBy[d] = bkBy[d] || []).push(b); });
  // 손님이 한 번도 말하지 않은 대화 = 엉클데이가 안내를 보내려고 연 것 → 문의 기록에서 빼요 (채팅 화면에는 그대로)
  INQ.rows = ths.filter(th => noMsg.has(th.id) || (msgs[th.id] || []).some(m => m.sender === "guest")).map(th => {
    const ms = msgs[th.id] || [], guest = ms.filter(m => m.sender === "guest"), real = ms.filter(m => m.sender === "admin" && !AUTO_AUTHORS.includes(m.author) && !/^(📥|✅|📋|❌|🔁)/.test(m.body || ""));
    // 안내로 열린 대화에 손님이 나중에 말을 걸었으면, 문의 시각은 손님이 처음 말한 때
    if (ms[0] && ms[0].sender === "admin" && ms[0].author === "엉클데이 (자동 안내)" && guest[0]) th = { ...th, created_at: guest[0].created_at };
    const g0 = guest[0], rep = g0 && real.find(m => m.created_at > g0.created_at);
    const text = guest.map(m => m.body || "").join(" \n ");
    const topics = INQ_TOPICS.filter(x => x[2].test(text)).map(x => x[0]);
    const geo = typeof chatGeo === "function" ? chatGeo(th) : {};
    const pp = String(th.page || "").split("|");
    const bk = th.booking_id && BOOKINGS.find(b => b.id === th.booking_id);
    let shopsSeen = inqShops(th.page); if (bk && !shopsSeen.includes(bk.shop_id)) shopsSeen.unshift(bk.shop_id);
    if (th.shop_id === "-") shopsSeen = []; else if (th.shop_id) shopsSeen = [th.shop_id, ...shopsSeen.filter(x => x !== th.shop_id)];
    const key = inqDigits(th.contact) || String(th.contact || "").trim().toLowerCase();
    const later = !bk && key && (bkBy[key] || []).filter(b => b.created_at >= new Date(Date.parse(th.created_at) - 864e5).toISOString()).sort((a, b) => a.created_at < b.created_at ? -1 : 1)[0];
    const res = bk ? "book" : later ? "later" : !rep && guest.length ? "wait" : "only";
    const cust = (bk || later) && (bk || later).customer_id;
    return { th, geo, test: typeof chatIsTest === "function" && chatIsTest(th), shops: shopsSeen, topics, first: g0 ? g0.body : th.last_body || "",
      nG: guest.length, nA: real.length, repMin: rep ? Math.round((Date.parse(rep.created_at) - Date.parse(g0.created_at)) / 6e4) : null,
      src: pp.length >= 3 ? pp[2] : "", land: pp.length >= 3 ? pp[1] : "", res, bk: bk || later || null, cust, ch: "site", pick: th.shop_id || "", kind: th.kind || "guest" };
  });
  // 📝 사이트 채팅에 덧붙인 상담 기록 (universe89 chat_notes)
  const notes = {}; INQ.notesOk = true;
  for (let i = 0; i < ids.length; i += 150) {
    const r = await sb.from("chat_notes").select("*").in("thread_id", ids.slice(i, i + 150));
    if (r.error) { INQ.notesOk = false; break; }
    (r.data || []).forEach(n => notes[n.thread_id] = n);
  }
  INQ.rows.forEach(r => inqApplyNote(r, notes[r.th.id], bkBy));
  // ✍️ 직접 입력한 문의 (카톡 · 잘로 · 전화 …)
  const mr = await fetchAll(() => { let mq = sb.from("inquiries").select("*").order("asked_at", { ascending: false }).order("id");
    if (INQ.days) mq = mq.gte("asked_at", new Date(Date.now() - INQ.days * 864e5).toISOString()); return mq; }); INQ.manualOk = !mr.error;
  (mr.data || []).forEach(q => {
    const bk = q.booking_code && BOOKINGS.find(b => (b.code || "").toUpperCase() === q.booking_code.trim().toUpperCase());
    const key = inqDigits(q.contact) || String(q.contact || "").trim().toLowerCase();
    const later = !bk && key && (bkBy[key] || []).filter(b => b.created_at >= new Date(Date.parse(q.asked_at) - 864e5).toISOString())[0];
    const th = { id: q.id, name: q.name, contact: q.contact, created_at: q.asked_at, page: "" };
    INQ.rows.push({ th, manual: q, geo: { home: q.country || (q.channel === "kakao" ? "KR" : ""), how: q.country ? "직접 입력" : (q.channel === "kakao" ? "카톡 기본값" : "직접 입력") }, test: typeof chatIsTest === "function" && chatIsTest({ name: q.name, contact: q.contact }),
      shops: q.shop_id ? [q.shop_id] : [], topics: q.topics || [], first: q.body || q.memo || "", nG: null, nA: null, repMin: null, src: "", land: "",
      res: bk ? "book" : (later && q.result !== "book" ? "later" : q.result), bk: bk || later || null, cust: (bk || later) && (bk || later).customer_id, ch: q.channel, pick: "", kind: q.kind || "guest" });
  });
  // 📌 반영 기록 (문의중 · 예약) — '예약'이면 아직 예약 번호가 없어도 '예약함'
  const lg = await fetchAll(() => sb.from("customer_logs").select("*").eq("kind", "crm").order("id", { ascending: false }));
  const mark = {}, linked = {}; (lg.data || []).forEach(l => [l.thread_id, l.inquiry_id].forEach(k => { if (k && !mark[k]) mark[k] = l; if (k && l.booking_id && !linked[k]) linked[k] = l.booking_id; }));
  await loadHolds();
  // 🧪 테스트: 문의 · 손님 표시나 테스트 예약이 하나라도 걸리면 (marked = 해제할 수 있는 것 · test 에는 이름으로 알아본 것도)
  INQ.rows.forEach(r => {
    const id = r.th.id, ls = (lg.data || []).filter(l => l.thread_id === id || l.inquiry_id === id);
    const code = String((r.note && r.note.booking_code) || (r.manual && r.manual.booking_code) || "").trim().toUpperCase();
    const byCode = code && BOOKINGS.concat(TEST_BK).find(b => (b.code || "").toUpperCase() === code);
    r.tl = { threads: r.manual ? [] : [id], inquiries: r.manual ? [id] : [], customers: uniqIds(ls.map(l => l.customer_id)), bookings: uniqIds([r.th.booking_id, ...ls.map(l => l.booking_id), byCode && byCode.id]) };
    r.marked = refTest(r.tl.threads[0], r.tl.inquiries[0]) || r.tl.customers.some(c => TEST_REF.cust.has(c)) || r.tl.bookings.some(b => TEST_IDS.has(b));
    r.test = r.marked || r.test;
  });
  INQ.rows.forEach(r => { r.log = mark[r.th.id] || null; r.mark = r.log ? r.log.status : ""; r.linked = linked[r.th.id] || ""; if (r.mark === "booked" && !["book", "later"].includes(r.res) && !(r.note && r.note.result)) r.res = "book"; });
  // 🙈 숨긴 문의 (universe98)
  const hd = await sb.from("inq_hidden").select("*").limit(1000); INQ.hideOk = !hd.error;
  const hid = new Set((hd.data || []).map(x => x.ref));
  INQ.rows.forEach(r => r.hidden = hid.has(r.th.id));
  INQ.rows.sort((a, b) => a.th.created_at < b.th.created_at ? 1 : -1);
  INQ.key = key;
}

// 덧붙인 상담 기록을 문의 한 줄에 반영 — 비워 둔 칸은 자동 값 그대로
function inqApplyNote(r, n, bkBy) {
  if (!n) return;
  r.note = n;
  r.th = { ...r.th, name: n.name || r.th.name, contact: n.contact || r.th.contact };
  if ((n.topics || []).length) r.topics = n.topics;
  const code = (n.booking_code || "").trim().toUpperCase();
  const byCode = code && (BOOKINGS || []).find(b => (b.code || "").toUpperCase() === code);
  const key = inqDigits(n.contact) || String(n.contact || "").trim().toLowerCase();
  const byKey = !r.bk && !byCode && key && (bkBy[key] || []).filter(b => b.created_at >= new Date(Date.parse(r.th.created_at) - 864e5).toISOString())[0];
  if (byCode || byKey) { r.bk = byCode || byKey; r.cust = r.bk.customer_id; r.res = byCode ? "book" : "later"; }
  if (n.result) r.res = n.result;
}

// 평소에는 테스트를 빼고, '🧪 테스트 문의' 를 누르면 테스트만
const inqInView = r => INQ.test ? !!r.test : !r.test && !!r.hidden === INQ.hid;
// 📄 쪽 나누기 (20 · 50 · 100개 · 이 브라우저에 기억) · 조건이 바뀌면 1쪽으로 · 기간은 위의 '최근 30일 · 전체' 칩 그대로
const INQ_PER = () => { let v = 0; try { v = +localStorage.getItem("ud_inq_per"); } catch (e) {} return [20, 50, 100].includes(v) ? v : 20; };
function inqPager(total) {
  const per = INQ_PER(), n = Math.max(1, Math.ceil(total / per)), pg = Math.min(Math.max(1, INQ.page || 1), n);
  const from = total ? (pg - 1) * per + 1 : 0, to = Math.min(total, pg * per);
  const nb = (l, p, label, dis) => `<button type="button" class="pg-n" data-inqpg="${p}" aria-label="${label}" ${dis ? "disabled" : ""}>${l}</button>`;
  return `<div class="pager"><span class="pg-info">조건에 맞는 ${total}건 중 ${from}-${to}</span><span class="pg-nav">${nb("«", 1, "첫 쪽", pg <= 1)}${nb("‹", pg - 1, "이전 쪽", pg <= 1)}<span class="pg-info">${pg} / ${n}쪽</span>${nb("›", pg + 1, "다음 쪽", pg >= n)}${nb("»", n, "마지막 쪽", pg >= n)}</span><label class="pg-per">한 쪽에 <select class="inq-per" aria-label="한 쪽에 보이는 개수">${[20, 50, 100].map(v => `<option value="${v}" ${v === per ? "selected" : ""}>${v}개</option>`).join("")}</select></label></div>`;
}
function inqFilter() {
  const q = INQ.q.trim().toLowerCase();
  return INQ.rows.filter(r => inqInView(r) && (!INQ.cty || (r.geo.home || "?") === INQ.cty) && (!INQ.shop || r.shops.includes(INQ.shop))
    && (!INQ.topic || r.topics.includes(INQ.topic)) && (!INQ.res || r.res === INQ.res) && (!INQ.wish || (INQ.wish === "y") === !!(inqWish(r) || {}).wish_date) && (!INQ.kind || r.kind === INQ.kind) && (!INQ.ch || (INQ.ch === "site" ? r.ch === "site" : INQ.ch === "out" ? r.ch !== "site" : r.ch === INQ.ch))
    && (!q || [r.th.name, r.th.contact, r.first, r.note && r.note.note, r.manual && r.manual.memo, ...r.shops.map(id => (shopById(id) || { name: {} }).name.ko || id)].join(" ").toLowerCase().includes(q)));
}
// 문의 한 줄의 희망 날짜: 카톡 · 전화는 문의 줄, 채팅은 상담 기록
const inqWish = r => r.manual || r.note || null;
const inqWishHtml = r => { const w = inqWish(r) || {}, st = inqCur(r).s;
  const chip = (text, cls = "", tip = "") => `<button type="button" class="wchip${cls}" data-inqwish="${esc(r.th.id)}"${tip ? ` title="${esc(tip)}"` : ""}>${esc(text)}</button>`;
  const off = r.hidden || r.test || (st && ["ok", "cx", "cxb", "done", "direct"].includes(st.k)) || wishBooked(r.cust || (r.bk && r.bk.customer_id) || (r.log && r.log.customer_id), w.wish_date);
  return `<div class="inq-wish">${w.wish_date ? chip("📅 " + wishDay(w.wish_date) + (w.wish_time ? " " + w.wish_time : "")) : chip("📅 희망 날짜 추가", " add")}${w.wish_people ? chip(`👥 ${w.wish_people}명`) : ""}${w.wish_menu ? chip("🍽 " + w.wish_menu + (wishItems(w).length > 1 ? " 👥" : ""), "", wishItems(w).length ? "👥 " + wishItemsTxt(w) : w.wish_menu) : ""}${off ? "" : wishOpenChip(w, r.shops[0])}</div>`; };
// 행 옆 최신 상태 배지 하나 (예약관리와 같은 함수) + '나중에 예약' · '답장 안 함'
function inqCur(r) {
  let b = r.bk || (r.linked && BOOKINGS.find(x => x.id === r.linked)) || null, s = null;
  // 지난 예약이 끝난 뒤 같은 대화에서 새로 반영했으면 새 기록이 최신이에요
  if (b && r.log && !r.log.booking_id && ["inquiry", "booked"].includes(r.mark) && ["cancelled", "noshow", "visited", "settled", "rejected"].includes(b.status) && r.log.at > (b.created_at || "")) b = null;
  if (b) s = bkState(b); else if (r.log) s = logState(r.log);
  return { b, s };
}
function inqState(r) {
  const { s } = inqCur(r);
  const badge = s ? rsBadge(s.k, s.k === "ask" && r.mark === "booked" ? "예약함" : "") + (r.mark === "booked" && ["reply", "await", "adj"].includes(s.k) ? ` <span class="rs rs-ask">예약함</span>` : "") : "";
  const res = !s || r.res === "later" || r.res === "wait" ? `<span class="inq-r ${r.res}">${INQ_RES[r.res]}</span>` : "";
  return badge + res;
}
const inqShopNm = id => { const s = shopById(id); return s ? (s.name.ko || s.name.en) : id; };
const inqTop = (rows, f, n = 3) => { const c = {}; rows.forEach(r => [].concat(f(r)).filter(Boolean).forEach(k => c[k] = (c[k] || 0) + 1)); return Object.entries(c).sort((a, b) => b[1] - a[1]).slice(0, n); };

// 방문 완료로 이어졌는지: 문의에 이어진 예약(또는 같은 손님의 그 뒤 예약) 가운데 방문 완료 · 정산 완료가 하나라도 있으면 문의 1건으로 한 번만 (노쇼 · 취소 · 확정만은 제외)
function inqVisited(r) {
  const ok = b => b && ["visited", "settled"].includes(b.status);
  if (ok(r.bk)) return true;
  const c = r.cust || (r.bk && r.bk.customer_id);
  if (!c || !r.th || !r.th.created_at) return false;
  const since = new Date(Date.parse(r.th.created_at) - 864e5).toISOString();
  return (typeof BOOKINGS !== "undefined" ? BOOKINGS : []).some(b => b.customer_id === c && b.created_at >= since && ok(b));
}
async function drawInq(el) {
  if (!INQ.rows || INQ.key !== INQ.days + "") { el.innerHTML = `<p class="hint" style="padding:20px">문의 기록 불러오는 중…</p>`; await loadInq(); }
  const nHid = INQ.rows.filter(r => r.hidden && !r.test).length, nTest = INQ.rows.filter(r => r.test).length;
  if (!nHid) INQ.hid = false;
  const base = INQ.rows.filter(inqInView), list = inqFilter();
  const perN = INQ_PER(), sigI = JSON.stringify([INQ.wish, INQ.days, INQ.q, INQ.cty, INQ.shop, INQ.topic, INQ.res, INQ.ch, INQ.kind, INQ.test, INQ.hid, perN]);
  if (INQ.sigI !== sigI) { INQ.sigI = sigI; INQ.page = 1; }
  INQ.page = Math.min(Math.max(1, INQ.page || 1), Math.max(1, Math.ceil(list.length / perN)));
  const PGL = list.slice((INQ.page - 1) * perN, INQ.page * perN);
  const gb = base.filter(r => r.kind === "guest"), n = base.length, ng = gb.length, conv = gb.filter(r => r.res === "book" || r.res === "later").length, visN = gb.filter(r => (r.res === "book" || r.res === "later") && inqVisited(r)).length, wait = base.filter(r => r.res === "wait").length;
  const reps = base.map(r => r.repMin).filter(x => x != null).sort((a, b) => a - b), med = reps.length ? reps[Math.floor(reps.length / 2)] : null;
  const mm = m => m == null ? "-" : m < 1 ? "1분 미만" : m < 60 ? `${m}분` : m < 1440 ? `${(m / 60).toFixed(1)}시간` : `${(m / 1440).toFixed(1)}일`;
  const tTop = inqTop(base, r => r.topics), sTop = inqTop(base, r => r.shops[0]), cTop = inqTop(base, r => r.geo.home);
  const tName = k => (INQ_TOPICS.find(x => x[0] === k) || [, k])[1];
  const ctys = inqTop(base, r => r.geo.home || "?", 50), shopsAll = inqTop(base, r => r.shops, 80);
  const chip = (k, v, label) => `<button class="chip ${INQ[k] === v ? "on" : ""}" data-inq="${k}" data-v="${esc(String(v))}">${label}</button>`;
  el.innerHTML = `
    <div class="kpis" style="margin-top:12px">
      <div class="kpi"><small>문의</small><b>${n}건</b><span class="hint">${INQ.days ? `최근 ${INQ.days}일` : "전체"} · ${INQ.test ? "테스트만" : "테스트 뺌"}${n - ng ? `<br>손님 ${ng} · 입점·협의 등 ${n - ng}` : ""}</span></div>
      <div class="kpi"><small>예약으로 이어짐</small><b>${ng ? Math.round(conv / ng * 100) : 0}%</b><span class="hint">손님 문의 ${ng}건 중 ${conv}건 (같은 연락처 예약 포함)</span><span class="hint inq-vis">방문 완료로 이어짐 ${ng ? Math.round(visN / ng * 100) : 0}% (손님 문의 ${ng}건 중 ${visN}건)${INQ.days === 7 ? "<br>최근 문의는 아직 방문 전일 수 있어요" : ""}</span></div>
      <div class="kpi ${wait ? "alert" : ""}"><small>답장 안 한 문의</small><b>${wait}건</b><span class="hint">첫 답장 가운데 값 ${mm(med)}</span></div>
      <div class="kpi"><small>많이 물은 것</small><b style="font-size:15px">${tTop.map(([k, c]) => `${tName(k)} ${c}`).join("<br>") || "-"}</b></div>
      <div class="kpi"><small>문의 많은 업체</small><b style="font-size:15px">${sTop.map(([k, c]) => `${esc(inqShopNm(k))} ${c}`).join("<br>") || "-"}</b></div>
      <div class="kpi"><small>나라</small><b style="font-size:15px">${cTop.map(([k, c]) => `${ccFlag(k)} ${esc(ccName(k))} ${c}`).join("<br>") || "-"}</b></div>
    </div>
    <div class="crm-bar">
      <div class="inq-fr"><span class="inq-lb">기간</span><div class="crm-segs">${[7, 30, 90, 0].map(d => chip("days", d, d ? d + "일" : "전체")).join("")}</div></div>
      <div class="inq-fr"><span class="inq-lb">종류</span><div class="crm-segs"><button class="chip ${!INQ.kind ? "on" : ""}" data-inq="kind" data-v="">전부</button>${Object.entries(INQ_KIND).map(([k, v]) => { const c = base.filter(r => r.kind === k).length; return c || k === "guest" ? `<button class="chip ${INQ.kind === k ? "on" : ""}" data-inq="kind" data-v="${INQ.kind === k ? "" : k}">${v} <small>${c}</small></button>` : ""; }).join("")}</div></div>
      <div class="inq-fr"><span class="inq-lb">경로</span><div class="crm-segs"><button class="chip ${!INQ.ch ? "on" : ""}" data-inq="ch" data-v="">전부</button><button class="chip ${INQ.ch === "site" ? "on" : ""}" data-inq="ch" data-v="${INQ.ch === "site" ? "" : "site"}">${typeof routeName === "function" ? routeName("chat") : "채팅"} <small>${base.filter(r => r.ch === "site").length}</small></button>${Object.entries(INQ_CH).map(([k, v]) => { const c = base.filter(r => r.ch === k).length; return c ? `<button class="chip ${INQ.ch === k ? "on" : ""}" data-inq="ch" data-v="${INQ.ch === k ? "" : k}">${typeof routeName === "function" ? routeName(k) : v} <small>${c}</small></button>` : ""; }).join("")}
        <button class="btn main sm inq-add" id="inqAdd">＋ 카톡 · 전화 문의 입력</button></div></div>
      <div class="inq-fr"><span class="inq-lb">결과</span><div class="crm-segs"><button class="chip ${!INQ.res ? "on" : ""}" data-inq="res" data-v="">전부</button>${Object.entries(INQ_RES).map(([k, v]) => `<button class="chip ${INQ.res === k ? "on" : ""}" data-inq="res" data-v="${INQ.res === k ? "" : k}">${v} <small>${base.filter(r => r.res === k).length}</small></button>`).join("")}</div></div>
      <div class="inq-fr"><span class="inq-lb">희망 날짜</span><div class="crm-segs">${[["", "전부"], ["y", "있음"], ["n", "없음"]].map(([v, l]) => `<button class="chip ${INQ.wish === v ? "on" : ""}" data-inq="wish" data-v="${v}">${l}${v ? ` <small>${base.filter(r => (v === "y") === !!(inqWish(r) || {}).wish_date).length}</small>` : ""}</button>`).join("")}</div></div>
      <div class="inq-fr"><span class="inq-lb">물어본 것</span><div class="crm-segs"><button class="chip ${!INQ.topic ? "on" : ""}" data-inq="topic" data-v="">전부</button>${INQ_TOPICS.map(([k, v]) => { const c = base.filter(r => r.topics.includes(k)).length; return c ? `<button class="chip ${INQ.topic === k ? "on" : ""}" data-inq="topic" data-v="${INQ.topic === k ? "" : k}">${v} <small>${c}</small></button>` : ""; }).join("")}</div></div>
      <div class="crm-filters"><input id="inqQ" placeholder="🔎 이름 · 연락처 · 문의 내용 · 업체 검색" value="${esc(INQ.q)}">
        <select id="inqCty"><option value="">나라 전체</option>${ctys.map(([k, c]) => `<option value="${k}" ${INQ.cty === k ? "selected" : ""}>${k === "?" ? "알 수 없음" : esc(ccName(k))} (${c})</option>`).join("")}</select>
        <select id="inqShop" data-ss><option value="">업체 전체</option>${shopsAll.map(([k, c]) => `<option value="${esc(k)}" ${INQ.shop === k ? "selected" : ""}>${esc(inqShopNm(k))} (${c})</option>`).join("")}</select>
        ${nTest || INQ.test ? `<button class="chip ${INQ.test ? "on" : ""}" id="inqTest">🧪 테스트 문의 <small>${nTest}</small></button>` : ""}
        ${nHid ? `<button class="chip ${INQ.hid ? "on" : ""}" id="inqHid">🙈 숨긴 문의 <small>${nHid}</small></button>` : ""}
        <button class="btn sm" id="inqCsv">⬇️ 엑셀(CSV)</button><button class="btn sm" id="inqReload">↻ 새로고침</button></div>
    </div>
    ${(() => { const on = [INQ.res && ["res", INQ_RES[INQ.res]], INQ.topic && ["topic", tName(INQ.topic)], INQ.kind && ["kind", INQ_KIND[INQ.kind]], INQ.ch && ["ch", typeof routeName === "function" ? routeName(INQ.ch === "site" ? "chat" : INQ.ch) : INQ.ch === "site" ? "🌐 사이트 채팅" : INQ_CH[INQ.ch]], INQ.cty && ["cty", INQ.cty === "?" ? "나라 모름" : ccName(INQ.cty)], INQ.shop && ["shop", inqShopNm(INQ.shop)], INQ.q && ["q", `"${INQ.q}"`], INQ.wish && ["wish", INQ.wish === "y" ? "희망 날짜 있음" : "희망 날짜 없음"]].filter(Boolean);
      return `<div class="inq-on"><b>${INQ.days ? `최근 ${INQ.days}일` : "전체 기간"} · ${list.length}건</b>${on.length ? ` 보는 중: ${on.map(([k, v]) => `<button class="inq-x" data-inqx="${k}">${esc(v)} ✕</button>`).join("")}<button class="inq-x all" data-inqx="all">모두 풀기</button>` : ` <span class="hint">· 필터 없이 전부 보는 중</span>`}</div>`; })()}
    ${INQ.err ? `<p class="err-text">불러오기 실패: ${esc(INQ.err)}</p>` : ""}
    ${inqPager(list.length)}
    <div class="inq-list">${PGL.map(r => { const th = r.th, g = r.geo;
      return `<a class="inq-row${r.test ? " is-test" : ""}${r.manual ? " manual" : ""}" ${r.manual ? `href="javascript:void 0" data-inqedit="${esc(th.id)}"` : `href="#chat/${esc(th.id)}" onclick="event.preventDefault();goChat('${esc(th.id)}')"`}>
        <div class="inq-when"><b>${esc(inqTime(th.created_at))}</b><small>베트남 시각${g.tz && g.tz !== "Asia/Ho_Chi_Minh" && g.tz !== "Asia/Saigon" ? `<br>손님 쪽 ${esc(inqTime(th.created_at, g.tz).split(" ").pop())}` : ""}</small></div>
        <div class="inq-who"><b>${esc(th.name || "손님")}</b> ${typeof ccBadge === "function" ? ccBadge(g.home, r.manual && r.manual.nationality, g.how === "카톡 기본값" ? "카톡 기본값" : "") : ""}${r.test ? ` <span class="ctag">🧪 테스트</span>` : ""}<br><small class="hint">${esc(inqMask(th.contact) || "연락처 없음")}</small>
          <div class="inq-meta">${typeof routeBadge === "function" ? routeBadge(r.ch === "site" ? "chat" : r.ch) : `<span class="inq-ch">${r.ch === "site" ? "채팅" : INQ_CH[r.ch] || r.ch}</span>`} ${g.home ? `${ccFlag(g.home)} ${esc(ccName(g.home))}` : "❔ 나라 모름"}${g.here ? ` · ${g.here === "VN" ? "베트남 현지" : "여행 전"}` : ""}${g.dv ? ` · ${INQ_DEV[g.dv] || ""}` : ""}${r.src ? ` · ${esc(INQ_SRC[r.src] || r.src)}` : ""}</div></div>
        <div class="inq-what">${r.kind !== "guest" ? `<div class="inq-kind k-${r.kind}">${INQ_KIND[r.kind] || r.kind}</div>` : ""}${r.shops.length ? `<div class="inq-shops">${r.shops.slice(0, 3).map((id, i) => `<span class="${i ? "inq-s2" : "inq-s1"}">🏪 ${esc(inqShopNm(id))}${!i && (r.pick || r.manual) ? ` <small class="inq-pick">✍️ 지정</small>` : ""}</span>`).join("")}${r.shops.length > 3 ? ` <small class="hint">+${r.shops.length - 3}</small>` : ""}</div>` : r.pick === "-" ? `<div class="hint"><small>✍️ 업체 없는 일반 문의</small></div>` : r.manual ? `<div class="hint"><small>업체 안 정함</small></div>` : `<div class="hint"><small>업체 화면 없이 문의 (${esc(typeof chatPageName === "function" && r.land ? chatPageName(r.land) : "첫 화면")})</small></div>`}
          ${inqWishHtml(r)}
          <div class="inq-topics">${r.topics.map(k => `<span class="chip">${tName(k)}</span>`).join("")}</div>
          ${String(r.first || "").trim() ? `<div class="inq-first">“${esc(String(r.first).slice(0, 110))}${String(r.first).length > 110 ? "…" : ""}”</div>` : `<div class="hint"><small>(사진 · 예약 알림만 있음)</small></div>`}${r.note && r.note.note ? `<div class="inq-note">📝 ${esc(r.note.note.slice(0, 140))}${r.note.note.length > 140 ? "…" : ""}</div>` : ""}</div>
        <div class="inq-res">${inqState(r)}${r.bk ? `<small>${esc(r.bk.code || "")}${r.bk.visit_date ? ` · ${esc(r.bk.visit_date.slice(5).replace("-", "/"))} 방문` : ""}</small>` : ""}
          ${r.manual ? `<small class="hint">✍️ 직접 입력${r.manual.memo ? " · 메모 있음" : ""} · 눌러서 고치기</small>` : `<small class="hint">손님 ${r.nG} · 답장 ${r.nA}${r.repMin != null ? ` · ${mm(r.repMin)} 만에` : ""}</small>`}<span class="inq-btns">${CRM_V96 ? `<button type="button" class="btn sm" data-inqref="${esc(r.th.id)}">👤 예약관련고객으로 반영</button>` : ""}${INQ.hideOk ? `<button type="button" class="btn sm" data-inqhide="${esc(r.th.id)}">${r.hidden ? "👁 다시 보이기" : "숨김"}</button>` : ""}${r.manual ? "" : `<button type="button" class="btn sm" data-inqset="${esc(r.th.id)}">📝 ${r.note ? "상담 기록 고치기" : "상담 기록 추가"}</button>`}<button type="button" class="btn sm" data-inqtest="${esc(r.th.id)}">${r.marked ? "해제" : "🧪 테스트로 표시"}</button>${r.cust ? `<button type="button" class="btn sm" data-inqcust="${esc(r.cust)}">👤 손님 카드</button>` : ""}</span></div>
      </a>`; }).join("") || `<div class="todo"><div class="empty">조건에 맞는 문의가 없어요.</div></div>`}</div>
    ${inqPager(list.length)}
    <p class="hint" style="margin:12px 0 30px">💡 따로 적지 않아도 채팅이 들어오면 자동으로 쌓여요. <b>언제 · 누구 · 나라 · 기기 · 들어온 곳 · 보던 업체 · 물어본 것(자동 분류) · 예약했는지 · 답장 속도</b>까지.
      나라 · 기기는 11/27 이후 채팅부터 정확해요. '나중에 예약' = 문의 뒤에 같은 연락처로 들어온 예약이에요. 줄을 누르면 그 채팅이 열려요. <b>📝 상담 기록 추가</b>를 누르면 상담 내용 · 연락처 · 결과를 덧붙이고, 종류 · 업체 · 나라도 고칠 수 있어요.<br>
      카톡 · 잘로 · 전화로 온 문의는 <b>＋ 카톡 · 전화 문의 입력</b>으로 넣으면 같은 목록 · 숫자에 함께 들어가요. 사이트 채팅의 업체는 채팅 화면 위 <b>🏪 문의 업체</b>에서 직접 고를 수 있어요.</p>`;
  el.querySelectorAll("[data-inqpg]").forEach(b => b.onclick = () => { INQ.page = +b.dataset.inqpg; drawCrm().then(() => scrollTo({ top: Math.max(0, el.getBoundingClientRect().top + scrollY - 120), behavior: "smooth" })); });
  el.querySelectorAll(".inq-per").forEach(x => x.onchange = () => { try { localStorage.setItem("ud_inq_per", x.value); } catch (e) {} drawCrm(); });
  el.querySelectorAll("[data-inq]").forEach(b => b.onclick = () => { const k = b.dataset.inq, v = b.dataset.v; INQ[k] = k === "days" ? +v : v; drawCrm(); });
  const qi = $("inqQ"); qi.oninput = () => { INQ.q = qi.value; clearTimeout(qi._t); qi._t = setTimeout(() => { drawCrm().then(() => { const x = $("inqQ"); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }); }, 250); };
  el.querySelectorAll("[data-inqx]").forEach(b => b.onclick = () => { const k = b.dataset.inqx; if (k === "all") Object.assign(INQ, { wish: "", res: "", topic: "", cty: "", shop: "", q: "", ch: "", kind: "" }); else INQ[k] = ""; drawCrm(); });
  $("inqAdd").onclick = () => inqEdit(null);
  el.querySelectorAll("[data-inqset]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); { const r = INQ.rows.find(r => !r.manual && r.th.id === b.dataset.inqset); if (r) inqSetChat(r.th, r.first, r.bk); } });
  el.querySelectorAll("[data-inqedit]").forEach(a => a.onclick = e => { if (e.target.closest("[data-inqcust],[data-inqref],[data-inqhide],[data-inqwish],[data-inqtest]")) return; e.preventDefault(); inqEdit((INQ.rows.find(r => r.manual && r.manual.id === a.dataset.inqedit) || {}).manual); });
  $("inqCty").onchange = e => { INQ.cty = e.target.value; drawCrm(); };
  $("inqShop").onchange = e => { INQ.shop = e.target.value; drawCrm(); };
  if ($("inqTest")) $("inqTest").onclick = () => { INQ.test = !INQ.test; INQ.hid = false; drawCrm(); };
  el.querySelectorAll("[data-inqtest]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); const r = INQ.rows.find(x => x.th.id === b.dataset.inqtest); if (!r) return;
    const on = !r.marked, go = async () => { b.disabled = true; if (await markTest({ ...r.tl, customers: on ? await soloTestCustomers(r.tl) : r.tl.customers.filter(c => TEST_REF.cust.has(c)) }, on)) { INQ.rows = null; drawCrm(); } else b.disabled = false; };
    if (!on) return go();
    confirmBox("이 문의를 테스트로 표시할까요?", go, `숫자와 목록에서 빠지고 '🧪 테스트 문의'에서만 보여요.${r.tl.bookings.length ? ` 연결된 예약 ${r.tl.bookings.length}건도 🧪 테스트 보관함으로 가요.` : ""} 언제든 해제할 수 있어요.`, "테스트로 표시", false);
  });
  $("inqReload").onclick = () => { INQ.rows = null; drawCrm(); };
  if ($("inqHid")) $("inqHid").onclick = () => { INQ.hid = !INQ.hid; drawCrm(); };
  el.querySelectorAll("[data-inqhide]").forEach(b => b.onclick = async e => { e.preventDefault(); e.stopPropagation(); const r = INQ.rows.find(x => x.th.id === b.dataset.inqhide); if (!r) return;
    b.disabled = true;
    const res = r.hidden ? await sb.from("inq_hidden").delete().eq("ref", r.th.id) : await sb.from("inq_hidden").insert({ ref: r.th.id });
    if (res.error) { b.disabled = false; return dbErr(res.error, r.hidden ? "다시 보이기" : "숨기기"); }
    r.hidden = !r.hidden; toast(r.hidden ? "문의를 숨겼어요 · '숨긴 문의'에서 다시 볼 수 있어요" : "다시 보이게 했어요"); drawCrm();
  });
  el.querySelectorAll("[data-inqref]").forEach(b => b.onclick = async e => { e.preventDefault(); e.stopPropagation(); const r = INQ.rows.find(x => x.th.id === b.dataset.inqref); if (!r) return;
    if (r.manual) return crmReflect({ inquiryId: r.manual.id, name: r.manual.name || "", after: () => { INQ.rows = null; } });
    if (!THREADS.some(t => t.id === r.th.id)) THREADS.push(r.th);
    crmReflect({ threadId: r.th.id }); });
  el.querySelectorAll("[data-inqwish]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); const r = INQ.rows.find(x => x.th.id === b.dataset.inqwish); if (!r) return;
    if (r.manual) inqEdit(r.manual, "wish"); else inqSetChat(r.th, r.first, r.bk, "wish"); });
  el.querySelectorAll("[data-inqcust]").forEach(b => b.onclick = e => { e.preventDefault(); e.stopPropagation(); openCustomer(b.dataset.inqcust); });
  $("inqCsv").onclick = () => {
    const H = ["문의 시각(베트남)", "종류", "경로", "이름", "연락처(가림)", "나라", "나라 근거", "위치", "기기", "브라우저 언어", "들어온 곳", "문의 업체", "함께 본 업체", "주제", "첫 문의", "손님 메시지 수", "답장 수", "첫 답장(분)", "결과", "예약 번호", "상담 기록 · 메모"];
    const L = list.map(r => [inqTime(r.th.created_at), (INQ_KIND[r.kind] || "").replace(/^\S+ /, ""), typeof routeName === "function" ? routeName(r.ch === "site" ? "chat" : r.ch) : r.ch === "site" ? "사이트 채팅" : (INQ_CH[r.ch] || r.ch).replace(/^\S+ /, ""), r.th.name || "", inqMask(r.th.contact), r.geo.home ? ccName(r.geo.home) : "", r.geo.how || "", r.geo.here === "VN" ? "베트남 현지" : r.geo.here ? "여행 전" : "", (INQ_DEV[r.geo.dv] || "").replace(/^\S+ /, ""), r.geo.bl || "",
      (INQ_SRC[r.src] || r.src || "").replace(/^\S+ /, ""), r.shops[0] ? inqShopNm(r.shops[0]) : "", r.shops.slice(1).map(inqShopNm).join(" / "), r.topics.map(k => tName(k).replace(/^\S+ /, "")).join(" / "), r.first || "", r.nG ?? "", r.nA ?? "", r.repMin ?? "", INQ_RES[r.res].replace(/^\S+ /, ""), r.bk ? r.bk.code || "" : "", (r.note && r.note.note) || (r.manual && r.manual.memo) || ""]);
    const csv = "﻿" + [H, ...L].map(row => row.map(v => `"${String(v).replace(/"/g, '""').replace(/\n/g, " ")}"`).join(",")).join("\r\n");
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" })); a.download = `엉클데이_문의기록_${vnToday()}.csv`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 3000);
  };
}

// ⚠ 같은 손님의 문의가 이미 있는지 (새 문의를 저장하기 전 · 같은 이름이나 같은 연락처 · 최근 3일) — 저장이 안 된 줄 알고 다시 입력해서 두 건이 생기는 것을 막아요
async function inqDupFind(row) {
  try {
    const name = String(row.name || "").trim(), ct = String(row.contact || "").trim();
    if (!name && !ct) return [];
    const since = new Date(Date.now() - 3 * 864e5).toISOString(), out = new Map();
    for (const [k, v] of [["name", name], ["contact", ct]]) {
      if (!v) continue;
      const r = await sb.from("inquiries").select("id,asked_at,created_at,name,contact,shop_id,body,result,booking_code,channel,topics,memo,country,kind,wish_date,wish_people,wish_menu").eq(k, v).gte("created_at", since).order("created_at", { ascending: false }).limit(5);
      if (!r.error) (r.data || []).forEach(x => out.set(x.id, x));
    }
    return [...out.values()].sort((a, b) => String(b.created_at).localeCompare(String(a.created_at))).slice(0, 4);
  } catch (e) { return []; }
}
function inqDupAsk(list, host) {
  return new Promise(res => {
    const ov = document.createElement("div"); ov.className = "overlay center"; ov.style.zIndex = 80;
    const one = x => `<li style="margin:6px 0"><b>${esc(typeof dt === "function" ? dt(x.created_at) : x.created_at)}</b> · ${esc(x.shop_id ? inqShopNm(x.shop_id) : "업체 없음")} · ${esc(INQ_RES[x.result] || "")}${x.booking_code ? " · " + esc(x.booking_code) : ""}<br><small class="hint">${esc(String(x.body || x.memo || "(내용 없음)").replace(/\s+/g, " ").slice(0, 60))}</small> <button type="button" class="btn sm" data-open="${esc(x.id)}">이 문의 고치기</button></li>`;
    ov.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 24px))"><h2>같은 손님의 문의가 이미 있어요</h2><p class="hint">저장이 안 된 줄 알고 다시 입력하면 같은 문의가 두 건이 돼요. 먼저 아래 문의를 확인해 주세요.</p><ul style="padding-left:18px;margin:8px 0">${list.map(one).join("")}</ul>
      <div class="btns"><button class="btn" data-no>돌아가기</button><button class="btn main" data-yes>그래도 새로 저장</button></div></div>`;
    document.body.appendChild(ov);
    const end = v => { ov.remove(); res(v); };
    ov.querySelector("[data-no]").onclick = () => end(false);
    ov.querySelector("[data-yes]").onclick = () => end(true);
    ov.querySelectorAll("[data-open]").forEach(bt => bt.onclick = () => { const x = list.find(z => z.id === bt.dataset.open); end(false); if (host) host.remove(); if (x) inqEdit(x); });
  });
}

// ✍️ 카톡 · 전화 등 사이트 밖 문의 입력 / 고치기
function inqEdit(q, focus) {
  if (INQ.manualOk === false) return toast("먼저 supabase/universe57.sql 을 실행해 주세요", 5000);
  q = q || {}; let isNew = !q.id;
  const pad = n => String(n).padStart(2, "0"), dt = new Date(q.asked_at || Date.now());
  const local = `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal inq-modal" style="width:min(680px,calc(100% - 32px))"><h2>${isNew ? "＋ 사이트 밖 문의 입력" : "✍️ 문의 고치기"}</h2>
    <p class="hint">카톡 · 잘로 · 전화 등으로 온 문의를 적어 두면 '문의 기록' 목록과 숫자에 함께 들어가요. 관리자 · 직원만 봐요.</p>
    <div class="inq-chs">${Object.entries(INQ_CH).map(([k, v]) => `<label><input type="radio" name="iqCh" value="${k}" ${(q.channel || "kakao") === k ? "checked" : ""}><span>${v}</span></label>`).join("")}</div>
    <div class="two"><label class="f"><span>문의 받은 시각 <small class="hint">(이 컴퓨터 시각)</small></span><input type="datetime-local" id="iqAt" value="${local}"></label>
      <label class="f"><span>손님 이름 · 닉네임</span><input id="iqName" value="${esc(q.name || "")}" placeholder="예: 김민지 / Emily"></label></div>
    ${ctFields("iq", q.contact)}
    <div class="two"><label class="f"><span>나라</span><select id="iqCty"><option value="">모름</option>${CC_PICK.map(c => `<option value="${c}" ${q.country === c ? "selected" : ""}>${esc(ccName(c))}</option>`).join("")}</select></label></div>
    <div class="f"><span>무슨 문의?</span><div class="inq-chs">${Object.entries(INQ_KIND).map(([k, v]) => `<label><input type="radio" name="iqKind" value="${k}" ${(q.kind || "guest") === k ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></div>
    <div class="f"><span>어느 업체 문의?</span>${spHtml(q.shop_id || "", "업체 안 정함")}</div>
    ${wishFields(q)}
    <label class="f"><span>문의 내용 <small class="hint">— 카톡 대화를 그대로 붙여 넣어도 돼요. 물어본 것은 자동으로 체크돼요</small></span><textarea id="iqBody" rows="4" placeholder="예: 내일 오후 3시 2명 90분 마사지 가능한가요? 가격은요?">${esc(q.body || "")}</textarea></label>
    <div class="f"><span>물어본 것</span><div class="inq-tps">${INQ_TOPICS.map(([k, v]) => `<label><input type="checkbox" value="${k}" ${(q.topics || []).includes(k) ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></div>
    <div class="two"><label class="f"><span>결과</span><select id="iqRes">${Object.entries(INQ_RES).map(([k, v]) => `<option value="${k}" ${(q.result || "only") === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="f"><span>예약 번호 <small class="hint">(예약했으면)</small></span><input id="iqCode" value="${esc(q.booking_code || "")}" placeholder="UD-1127-1234"></label></div>
    <label class="f"><span>메모 (팀만 봐요)</span><input id="iqMemo" value="${esc(q.memo || "")}" placeholder="예: 가격 비싸다고 고민 중 · 다음 주에 다시 연락"></label>
    <div class="inq-bkerr err-text" id="iqBkErr" role="alert" hidden></div>
    <div class="btns"><button class="btn" data-no>취소</button>${inqBookBtn(inqBkOf(q.booking_code, null))}<button class="btn main" data-yes>${isNew ? "저장" : "고친 것 저장"}</button></div></div>`;
  document.body.appendChild(d);
  if (focus === "wish") d.querySelector('[data-wish="date"]').focus();
  const getShop = spBind(d);
  const touched = new Set(), body = d.querySelector("#iqBody"); let dupOk = false, dupBusy = false;
  d.querySelectorAll(".inq-tps input").forEach(x => x.onchange = () => touched.add(x.value));
  const auto = () => { const t = body.value; d.querySelectorAll(".inq-tps input").forEach(x => { if (touched.has(x.value)) return; const re = (INQ_TOPICS.find(z => z[0] === x.value) || [])[2]; if (re) x.checked = re.test(t); }); };
  body.oninput = auto; if (isNew) auto();
  d.querySelector("#iqCode").oninput = e => { if (e.target.value.trim()) d.querySelector("#iqRes").value = "book"; };
  d.querySelector("[data-no]").onclick = () => d.remove();
  const nsg = { ok: false };
  const doSave = async book => {
    const v = id => d.querySelector(id).value.trim();
    { const k0 = (d.querySelector('[name="iqKind"]:checked') || {}).value || "guest"; if (k0 === "guest" && inqNoShopGuard(d, getShop(), v("#iqRes") === "book" || !!v("#iqCode"), nsg)) return; }
    const row = { channel: (d.querySelector('[name="iqCh"]:checked') || {}).value || "kakao", asked_at: v("#iqAt") ? new Date(v("#iqAt")).toISOString() : new Date().toISOString(),
      name: v("#iqName") || null, contact: ctRead("iq") || null, country: v("#iqCty") || null, shop_id: (s0 => s0 && s0 !== "-" ? s0 : null)(getShop()), kind: (d.querySelector('[name="iqKind"]:checked') || {}).value || "guest", body: v("#iqBody") || null,
      topics: [...d.querySelectorAll(".inq-tps input:checked")].map(x => x.value), result: v("#iqRes"), booking_code: v("#iqCode") || null, memo: v("#iqMemo") || null, updated_at: new Date().toISOString() };
    if (isNew && !row.name && !row.contact && !row.body) return toast("이름 · 연락처 · 문의 내용 중 하나는 적어 주세요");   // 이미 있는 문의(예약관련고객 줄에서 연 것 포함)는 이름이 비어도 날짜 · 업체를 고칠 수 있어요
    const wish = wishRead(d); if (!wish) return toast("인원은 1~30 사이로 적어 주세요");
    Object.assign(row, wish);
    const wasNew = isNew;
    if (isNew && !dupOk) {   // 같은 손님 문의가 최근에 있으면 한 번 물어봐요 (한 번 "그래도 저장"을 고르면 다시 안 물어요)
      if (dupBusy) return; dupBusy = true;
      try { const ds = await inqDupFind(row); if (ds.length && !await inqDupAsk(ds, d)) return; dupOk = true; } finally { dupBusy = false; }
    }
    const send = x => isNew ? sb.from("inquiries").insert(x).select("id").single() : sb.from("inquiries").update(x).eq("id", q.id);
    let r = await wishSave(row, send);
    if (r.error && /kind/.test(r.error.message || "")) { if (row.kind !== "guest") return dbErr(r.error, "문의 종류 저장 (supabase/universe58.sql 실행 필요)"); delete row.kind; r = await wishSave(row, send); }
    if (r.error) return dbErr(r.error, "문의 저장");
    if (isNew && r.data && r.data.id) { q.id = r.data.id; isNew = false; }   // 한 번 저장했으면 다시 눌러도 새 문의를 또 만들지 않아요
    if (book) return { inquiryId: q.id, row, wish };
    d.remove(); toast(r.wishSkipped ? NEED109 : r.timeSkipped ? "저장했어요 · " + NEED137 : r.itemsSkipped ? "저장했어요 · " + NEED147 : r.notifySkipped ? "저장했어요 · 오픈 알림 체크는 " + NEED112 : wasNew ? "문의를 기록했어요" : "고쳤어요", r.wishSkipped || r.timeSkipped || r.itemsSkipped || r.notifySkipped ? 6000 : undefined); INQ.rows = null; drawCrm();
  };
  d.querySelector("[data-yes]").onclick = () => doSave(false);
  const bkBtn = d.querySelector("[data-book]");
  if (bkBtn) bkBtn.onclick = () => inqBookGo({ d, btn: bkBtn, errBox: d.querySelector("#iqBkErr"),
    collect: () => { const v = id => d.querySelector(id).value.trim(), ch = (d.querySelector('[name="iqCh"]:checked') || {}).value || "kakao", s0 = getShop();
      return { shopId: s0 && s0 !== "-" ? s0 : null, wish: wishRead(d), name: v("#iqName"), contact: ctRead("iq"), lang: "ko", src: ({ kakao: "kakao", phone: "phone" })[ch] || "etc", code: v("#iqCode"), bk: inqBkOf(v("#iqCode"), null), threadId: null }; },
    save: () => doSave(true), after: () => { INQ.rows = null; drawCrm(); } });
  const bo = d.querySelector("[data-bookopen]"); if (bo) bo.onclick = () => { d.remove(); openBooking(bo.dataset.bookopen); };
}

// 🔎 업체 고르기 — 스크롤 대신 검색 · 채팅에서 복사한 업체 이름이나 주소(/s/업체id)를 붙여 넣어도 찾아요
const spFold = t => String(t || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/gi, "d").toLowerCase().replace(/[\s·.,'’\-_()]/g, "");
function spFind(q) {
  const raw = String(q || "").trim(); if (!raw) return [];
  const m = raw.match(/\/s\/([a-z0-9-]+)/i) || raw.match(/#\/?shop\/([a-z0-9-]+)/i) || raw.match(/shop\.html#([a-z0-9-]+)/i);
  if (m && shopById(m[1])) return [shopById(m[1])];
  const f = spFold(raw);
  return shops.map(x => { const names = [x.name.ko, x.name.en, x.name.vi, x.id].filter(Boolean).map(spFold); const sc = names.some(n => n === f) ? 3 : names.some(n => n.startsWith(f)) ? 2 : names.some(n => n.includes(f) || (f.length >= 4 && f.includes(n) && n.length >= 4)) ? 1 : 0; return { x, sc }; })
    .filter(o => o.sc).sort((a, b) => b.sc - a.sc).slice(0, 8).map(o => o.x);
}
function spHtml(cur, autoLabel) {
  const nm = cur === "-" ? "업체 없는 일반 문의" : cur ? inqShopNm(cur) : "";
  return `<div class="sp" data-sp><input type="hidden" class="sp-v" value="${esc(cur || "")}">
    <div class="sp-now">${cur ? `<b>${cur === "-" ? "📝" : "🏪"} ${esc(nm)}</b> <button type="button" class="sp-clr">✕ 자동으로</button>` : `<span class="hint">${esc(autoLabel || "자동")}</span>`}</div>
    <input class="sp-q" placeholder="🔎 업체 이름 검색 · 채팅에서 복사해 붙여 넣기 (주소도 돼요)" autocomplete="off">
    <div class="sp-list"></div><button type="button" class="sp-none">📝 업체 없는 일반 문의</button></div>`;
}
function spBind(root) {
  const w = root.querySelector("[data-sp]"), v = w.querySelector(".sp-v"), q = w.querySelector(".sp-q"), L = w.querySelector(".sp-list"), now = w.querySelector(".sp-now");
  const auto = now.textContent;
  const set = (id) => { v.value = id; now.innerHTML = id ? `<b>${id === "-" ? "📝" : "🏪"} ${esc(id === "-" ? "업체 없는 일반 문의" : inqShopNm(id))}</b> <button type="button" class="sp-clr">✕ 자동으로</button>` : `<span class="hint">${esc(auto)}</span>`; q.value = ""; L.innerHTML = ""; bindClr(); };
  const bindClr = () => { const c = now.querySelector(".sp-clr"); if (c) c.onclick = () => set(""); };
  const draw = () => { const r = spFind(q.value); L.innerHTML = q.value.trim() ? (r.length ? r.map(x => `<button type="button" data-spid="${esc(x.id)}">🏪 <b>${esc(x.name.ko || x.name.en || x.id)}</b> <small>${esc([x.name.en, x.name.vi].filter(n => n && n !== x.name.ko).join(" · "))}</small></button>`).join("") : `<div class="hint" style="padding:6px 8px">'${esc(q.value)}' 에 맞는 업체가 없어요</div>`) : "";
    L.querySelectorAll("[data-spid]").forEach(b => b.onclick = () => set(b.dataset.spid));
    const one = r.length === 1 && /\/s\/|shop/.test(q.value) ? r[0] : null; if (one) set(one.id); };
  q.oninput = draw; q.onpaste = () => setTimeout(draw, 0);
  q.onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); const b = L.querySelector("[data-spid]"); if (b) b.click(); } };
  w.querySelector(".sp-none").onclick = () => set("-"); bindClr();
  return () => v.value;
}

// ✏️ 사이트 채팅 문의를 정리 (종류 · 문의 업체 · 나라) — 문의 기록과 채팅창 둘 다에서 열려요
async function inqSetChat(th, first, bk, focus) {
  if (!th || document.querySelector(".inq-chatset")) return;
  const nr = await sb.from("chat_notes").select("*").eq("thread_id", th.id).maybeSingle();
  const noteOk = !nr.error, n = nr.data || {};
  if (document.querySelector(".inq-chatset")) return;
  const auto = inqShops(th.page)[0] || (bk && bk.shop_id) || "";
  const g = typeof chatGeo === "function" ? chatGeo({ ...th, country: null }) : {};
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal inq-modal inq-chatset" style="width:min(640px,calc(100% - 32px))"><h2>📝 상담 기록 · 문의 정리</h2>
    <p class="hint"><b>${esc(th.name || "손님")}</b> · ${esc(inqTime(th.created_at))}${first ? `<br>“${esc(String(first).slice(0, 140))}”` : ""}</p>
    ${noteOk ? `${wishFields(n)}<label class="f"><span>상담 내용 <small class="hint">— 통화 · 카톡으로 더 나눈 이야기, 다음에 할 일 (팀만 봐요)</small></span><textarea id="isNote" rows="5" placeholder="예: 내일 3시 2명 희망 · 가격 안내함 · 저녁에 다시 연락">${esc(n.note || "")}</textarea></label>
    <button type="button" class="btn sm" data-stamp>＋ 오늘 날짜로 한 줄 더 적기</button>
    <div class="two"><label class="f"><span>손님 이름 · 닉네임</span><input id="isName" maxlength="100" value="${esc(n.name || "")}" placeholder="${esc(th.name || "채팅에 적힌 이름 없음")}"></label></div>
      ${ctFields("is", n.contact || "", ctPh(th.contact))}
    <div class="two"><label class="f"><span>결과</span><select id="isRes"><option value="">자동 (채팅 · 예약 기준)</option>${Object.entries(INQ_RES).map(([k, v]) => `<option value="${k}" ${n.result === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
      <label class="f"><span>예약 번호 <small class="hint">(예약했으면)</small> <button type="button" class="btn sm" data-bkl title="직원이 따로 만든 예약을 이 번호로 이 채팅 손님과 묶어요">🔗 연결</button></span><input id="isCode" maxlength="40" value="${esc(n.booking_code || "")}" placeholder="UD-1127-1234"></label></div>
    <div class="f"><span>물어본 것 <small class="hint">— 아무것도 안 고르면 채팅에서 자동 분류</small></span><div class="inq-tps">${INQ_TOPICS.map(([k, v]) => `<label><input type="checkbox" value="${k}" ${(n.topics || []).includes(k) ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></div>` : `<p class="err-text">상담 내용을 적으려면 먼저 supabase/universe89.sql 을 실행해 주세요.</p>`}
    <div class="f"><span>무슨 문의?</span><div class="inq-chs">${Object.entries(INQ_KIND).map(([k, v]) => `<label><input type="radio" name="isKind" value="${k}" ${(th.kind || "guest") === k ? "checked" : ""}><span>${v}</span></label>`).join("")}</div></div>
    <div class="f"><span>어느 업체 문의?</span>${spHtml(th.shop_id || "", auto ? "자동: " + inqShopNm(auto) + " (보던 화면 기준)" : "자동 (보던 화면 기준 · 지금은 모름)")}</div>
    <label class="f"><span>나라</span><select id="isCty"><option value="">${g.home ? "자동: " + esc(ccName(g.home)) + (g.how ? ` (${esc(g.how)})` : "") : "자동 (지금은 모름)"}</option><option value="ZZ" ${th.country === "ZZ" ? "selected" : ""}>🧪 테스트 (통계에서 빼기)</option>
      ${CC_PICK.map(c => `<option value="${c}" ${th.country === c ? "selected" : ""}>${esc(ccName(c))}</option>`).join("")}</select></label>
    <div class="btns">${TAB === "chat" ? "" : `<button class="btn" data-open>💬 채팅 열기</button>`}<span style="flex:1"></span><button class="btn" data-no>취소</button>${noteOk ? inqBookBtn(inqBkOf(null, th.booking_id)) : ""}<button class="btn main" data-yes>저장</button></div>
    <div class="inq-bkerr err-text" id="isBkErr" role="alert" hidden></div></div>`;
  document.body.appendChild(d);
  if (focus === "wish" && noteOk) d.querySelector('[data-wish="date"]').focus();
  const getShop = spBind(d);
  const stamp = d.querySelector("[data-stamp]"); if (stamp) stamp.onclick = () => { const t = d.querySelector("#isNote"), now = new Date();
    t.value = (t.value.trim() ? t.value.replace(/\s+$/, "") + "\n" : "") + `[${now.getMonth() + 1}/${now.getDate()}] `; t.focus(); t.setSelectionRange(t.value.length, t.value.length); t.scrollTop = t.scrollHeight; };
  d.querySelector("[data-no]").onclick = () => d.remove();
  const op = d.querySelector("[data-open]"); if (op) op.onclick = () => { d.remove(); goChat(th.id); };
  const nsg = { ok: false };
  const doSave = async book => {
    const kind = (d.querySelector('[name="isKind"]:checked') || {}).value || "guest";
    if (noteOk && kind === "guest" && inqNoShopGuard(d, getShop(), (d.querySelector("#isRes") || {}).value === "book" || !!((d.querySelector("#isCode") || {}).value || "").trim(), nsg)) return;
    const row = { shop_id: getShop() || null, country: d.querySelector("#isCty").value || null, kind: kind === "guest" ? null : kind };
    const wish = noteOk ? wishRead(d) : null; if (noteOk && !wish) return toast("인원은 1~30 사이로 적어 주세요");
    let skipped = false, noNotify = false, noTime = false, noItems = false;
    let x = await sb.from("chat_threads").update(row).eq("id", th.id);
    if (x.error && /kind/.test(x.error.message || "")) { if (row.kind) return dbErr(x.error, "문의 종류 저장 (supabase/universe58.sql 실행 필요)"); delete row.kind; x = await sb.from("chat_threads").update(row).eq("id", th.id); }
    if (x.error) return dbErr(x.error, /shop_id|country/.test(x.error.message || "") ? "저장 (supabase/universe56 · 57.sql 실행 필요)" : "저장");
    if (noteOk) {
      const v = id => d.querySelector(id).value.trim(), tp = [...d.querySelectorAll(".inq-tps input:checked")].map(i => i.value);
      const note = { name: v("#isName") || null, contact: ctRead("is") || null, note: v("#isNote") || null, topics: tp.length ? tp : null, result: v("#isRes") || null, booking_code: v("#isCode") || null };
      Object.assign(note, wish);
      const send = z => { const { thread_id, updated_at, ...body } = z;
        return Object.values(body).some(Boolean) || n.is_test ? sb.from("chat_notes").upsert(z, { onConflict: "thread_id" })
          : n.thread_id ? sb.from("chat_notes").delete().eq("thread_id", th.id) : Promise.resolve({}); };
      const w = await wishSave({ thread_id: th.id, ...note, updated_at: new Date().toISOString() }, send);
      if (w.error) return dbErr(w.error, "상담 기록 저장");
      skipped = !!w.wishSkipped; noNotify = !!w.notifySkipped; noTime = !!w.timeSkipped; noItems = !!w.itemsSkipped;
    }
    Object.assign(th, row); const T = (typeof THREADS !== "undefined" ? THREADS : []).find(t => t.id === th.id); if (T) Object.assign(T, row);
    if (book) return { threadId: th.id, row, wish };
    d.remove(); toast(skipped ? NEED109 : noTime ? "저장했어요 · " + NEED137 : noItems ? "저장했어요 · " + NEED147 : noNotify ? "저장했어요 · 오픈 알림 체크는 " + NEED112 : "저장했어요", skipped || noTime || noItems || noNotify ? 6000 : undefined); INQ.rows = null;
    if (typeof loadChatNames === "function") await loadChatNames();
    if (TAB === "chat" && typeof drawChat === "function") drawChat(); else crmRefresh();
  };
  d.querySelector("[data-yes]").onclick = () => doSave(false);
  { const bl = d.querySelector("[data-bkl]"); if (bl) bl.onclick = () => { if (typeof bkLinkBox === "function") bkLinkBox(th, d.querySelector("#isCode").value.trim()); }; }
  const bkBtn = d.querySelector("[data-book]");
  if (bkBtn) bkBtn.onclick = () => inqBookGo({ d, btn: bkBtn, errBox: d.querySelector("#isBkErr"),
    collect: () => { const v = id => d.querySelector(id).value.trim(), s0 = getShop();
      return { shopId: s0 && s0 !== "-" ? s0 : (s0 === "-" ? null : auto || null), wish: wishRead(d), name: v("#isName") || th.name || "", contact: ctRead("is") || th.contact || "", lang: th.lang || "ko", src: "web", code: v("#isCode"), bk: inqBkOf(null, th.booking_id), threadId: th.id }; },
    save: () => doSave(true),
    after: async () => { if (typeof loadChatNames === "function") await loadChatNames(); if (TAB === "chat" && typeof drawChat === "function") drawChat(); else crmRefresh(); } });
  const bo = d.querySelector("[data-bookopen]"); if (bo) bo.onclick = () => { d.remove(); openBooking(bo.dataset.bookopen); };
}

/* ===== ⚡ 저장하고 예약 확정 (문의 기록 창 → 예약관리에 확정 예약) =====
   기존 [예약 확정]과 같은 길: 문의 저장 → crm_reflect('booked') → crm_confirm_new → (사람마다 다른 메뉴면) items 저장.
   예약관련고객 탭을 거치지 않아요. 같은 손님 · 업체 · 날짜 · 시간 예약은 crm_confirm_new 가 새로 만들지 않고 이어 붙여요. */
const BK_LIVE = ["requested", "shop_ok", "reschedule", "confirmed", "visited", "settled"];
// 이 문의에 이미 이어진 예약 (예약 번호를 적어 뒀거나, 채팅에 예약이 붙어 있을 때) · 취소 · 거절 · 노쇼는 없는 것으로 봐요
function inqBkOf(code, bookingId) {
  const c = String(code || "").trim().toUpperCase();
  const b = (typeof BOOKINGS !== "undefined" ? BOOKINGS : []).find(x => (bookingId && x.id === bookingId) || (c && String(x.code || "").toUpperCase() === c));
  return b && BK_LIVE.includes(b.status) ? b : null;
}
function inqBookBtn(bk) {
  if (bk) return `<button type="button" class="btn" data-bookopen="${esc(bk.id)}" title="이 문의에는 이미 예약이 있어서 새로 만들지 않아요">${["confirmed", "visited", "settled"].includes(bk.status) ? "✅ 이미 확정됨" : "📥 이미 예약 있음"} · ${esc(bk.code || "")} 열기</button>`;
  return `<button type="button" class="btn" data-book style="border-color:#F06000;color:#C45100;font-weight:800">⚡ 저장하고 예약 확정</button>`;
}
// 메뉴판에서 이름으로 찾기 (예약 확정 창 newBooking 과 같은 규칙)
const inqMenuIdx = (s, t) => { const w = String(t || "").trim().toLowerCase(); return !w ? -1 : s.menu.findIndex(m => [m.name.ko, m.name.en, m.name.vi].some(n => n && (String(n).toLowerCase() === w || w.includes(String(n).toLowerCase()) || String(n).toLowerCase().includes(w)))); };
// 필수값 검사 + 예약 행 만들기 (아무것도 저장하지 않아요)
// 업체 없이 예약으로 이어지는 기록을 막는 안전 장치: 손님 문의가 '예약'인데 업체가 비어 있으면 저장 전에 경고하고 저장하지 않아요 (율 · 정산이 업체에 묶여 있어서) ·
// 관리자가 버튼(라벨이 '업체 없이 저장'으로 바뀜)을 직접 한 번 더 눌러야 저장해요 · 입점 · 협의 같은 손님 아닌 문의는 대상이 아니에요
function inqNoShopGuard(d, shop, need, st) {
  if (!need || (shop && shop !== "-") || st.ok) return false;
  st.ok = true;
  toast("업체가 비어 있어요. 업체를 고른 뒤 저장해 주세요 · 업체 없이 두려면 '업체 없이 저장'을 눌러 주세요", 7000);
  d.querySelectorAll("[data-yes]").forEach(b => { b.textContent = "업체 없이 저장"; b.style.background = "#B04700"; b.style.color = "#fff"; });
  return true;
}
async function inqBookPlan(c) {
  const err = [], miss = [];
  const w = c.wish;
  if (w === false) return { err: ["인원은 1~30 사이로 적어 주세요"] };
  const s = c.shopId ? shopById(c.shopId) : null;
  if (!s) miss.push("업체 (어느 업체 문의인지 골라 주세요)"); else if (typeof isLiteShop === "function" && isLiteShop(s.id)) { try { await hydrateShop(s.id); } catch (e) {} }
  const date = (w && w.wish_date) || "";
  if (!/^\d{4}-\d\d-\d\d$/.test(date)) miss.push("정확한 날짜 (희망 날짜 칸에 날짜를 골라 주세요 · '1월 중순' 같은 대략은 안 돼요)");
  else if (date < vnToday()) miss.push(`날짜 (${date} 은 지난 날짜예요)`);
  const its = (w && Array.isArray(w.wish_items)) ? w.wish_items : [];
  const times = its.map(x => x.time).filter(Boolean);
  const time = (w && w.wish_time) || [...times].sort()[0] || "";
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) miss.push("시간 (희망 시간 칸)");
  const people = its.length || (w && +w.wish_people) || 0;
  if (!(people >= 1)) miss.push("인원 (희망 인원 칸)");
  if (!String(c.name || "").trim()) miss.push("손님 이름");
  if (miss.length) return { err: miss };
  // 메뉴: 사람별이면 사람마다, 아니면 희망 메뉴 한 줄 (비어 있으면 '메뉴 미정'으로 확정 · 예약 상세에서 고칠 수 있어요)
  const menus = its.length ? its.map(x => String(x.menu || "").trim()) : [String((w && w.wish_menu) || "").trim()];
  let lines = [], rowMenu = {}, itemsArr = null;
  if (s && s.menu && s.menu.length) {
    const idx = menus.map(m => m ? inqMenuIdx(s, m) : -2);
    const bad = menus.map((m, k) => idx[k] === -1 ? `${its.length ? (k + 1) + "번째 손님 · " : ""}'${m}' 는 ${s.name.ko} 메뉴판에 없어요` : (idx[k] === -2 && its.length ? `${k + 1}번째 손님 메뉴가 비었어요` : "")).filter(Boolean);
    if (bad.length) return { err: bad.concat(["메뉴를 메뉴판 이름대로 고치거나, 사람별 메뉴를 비우고 확정한 뒤 예약 상세에서 고쳐 주세요"]) };
    if (idx.every(k => k >= 0)) {
      const mk = k => { const m = s.menu[k]; return { name: m.name.ko, names: m.name.en || m.name.vi ? m.name : null, min: +m.min || 0, price: m.price || null, qty: 1 }; };
      const merged = BKI.merge(idx.map(mk));
      Object.assign(rowMenu, BKI.sum(merged)); itemsArr = BKI.store(merged);
      lines = merged.map(x => `${x.name}${x.min && !/분|min/i.test(x.name) ? ` · ${x.min}분` : ""} × ${x.qty}명${x.price ? " · " + vnd(x.price) : " · 가격 상담"}`);
      if (merged.length === 1) { const m = merged[0]; rowMenu.unit_price = m.price || null; }
    } else { lines = [`메뉴 미정 (${people}명)`]; rowMenu = { menu_name: null, menu_min: null, unit_price: null, people, list_price: null }; }
  } else { lines = [menus[0] ? `${menus[0]} (메뉴판 없음 · 직접 입력)` : `메뉴 미정 (${people}명)`]; rowMenu = { menu_name: menus[0] || null, menu_min: null, unit_price: null, people, list_price: null }; }
  rowMenu.people = people;
  const diffT = its.length > 1 && new Set(its.map(x => x.time || "")).size > 1;
  const note = diffT ? "사람별 희망 시간: " + its.map((x, k) => `${k + 1}) ${x.time || "미정"}`).join(" · ") : "";
  const row = { shop_id: s.id, shop_name: s.name.ko, ...rowMenu, visit_date: date, visit_time: time, customer_name: String(c.name).trim(), contact: c.contact || "", note, lang: c.lang || "ko", source: c.src || "etc", commission_rate: typeof rateOf === "function" ? rateOf(s.id) : 0 };
  return { err: [], row, itemsArr, lines, diffT, times, shop: s, time, menuMiss: lines.some(x => /^메뉴 미정/.test(x)) };
}
async function inqBookGo(o) {
  const c = o.collect(), say = a => { if (o.errBox) { o.errBox.hidden = !a.length; o.errBox.innerHTML = a.length ? `<b>예약을 확정하지 않았어요 · 아래를 채워 주세요</b><ul>${a.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""; } if (a.length) toast("예약을 확정하지 않았어요 · 빈 칸을 확인해 주세요", 4500); };
  say([]);
  if (c.bk) return openBooking(c.bk.id);
  if (c.code) return say(["예약 번호가 이미 적혀 있어요. 새로 만들지 않아요 · 예약관리에서 그 예약을 확인해 주세요"]);
  if (typeof V97 !== "undefined" && V97 === false) return toast("먼저 supabase/universe97.sql 을 실행해 주세요", 5000);
  const plan = await inqBookPlan(c);
  if (plan.err.length) return say(plan.err);
  const r = plan.row, dw = (typeof wishDay === "function" ? wishDay(r.visit_date) : r.visit_date);
  const ov = document.createElement("div"); ov.className = "overlay center";
  ov.innerHTML = `<div class="modal" style="width:min(480px,calc(100% - 32px))"><h2>예약 확정할까요?</h2>
    <div class="inq-bkbox">
      <div><b>🏪 업체</b> ${esc(r.shop_name)}</div>
      <div><b>📅 일시</b> ${esc(dw)} ${esc(r.visit_time)}</div>
      <div><b>👥 인원</b> ${r.people}명</div>
      <div><b>💆 메뉴</b> ${plan.lines.map(x => `<div class="inq-bkln">${esc(x)}</div>`).join("")}</div>
      <div><b>🙋 손님</b> ${esc(r.customer_name)}${r.contact ? "" : ' <small class="hint">(연락처 없음)</small>'}</div>
      ${plan.diffT ? `<div class="warn">⚠ 사람별 시간이 달라요 (${esc(plan.times.join(" · "))}). 예약에는 시간이 하나만 들어가서 가장 이른 ${esc(plan.time)} 로 확정하고, 사람별 시간은 요청사항에 적어요.</div>` : ""}
      ${plan.menuMiss ? `<div class="warn">⚠ 메뉴가 정해지지 않았어요. 예약 상세에서 메뉴를 골라 주세요.</div>` : ""}
    </div>
    <p class="hint">문의 기록을 저장하고 📅 예약관리에 <b>확정 예약</b>을 만들어요.<br>${c.threadId ? "이 손님의 사이트 채팅에 확정 안내가 남아요." : "사이트 채팅이 없는 손님이라 채팅방을 새로 만들어 확정 안내를 남겨 둬요. 카톡 · 문자 · 메일로는 아무것도 나가지 않아요. 확인증 링크는 직접 붙여 넣어 보내 주세요."}<br>잘못 만들었으면 예약 상세의 <b>확정 후 취소</b>로 정리해요.</p>
    <div class="btns"><button class="btn" data-no>아니요</button><button class="btn main" data-yes>예약 확정</button></div></div>`;
  document.body.appendChild(ov);
  ov.querySelector("[data-no]").onclick = () => ov.remove();
  ov.querySelector("[data-yes]").onclick = async e => {
    const yb = e.currentTarget; yb.disabled = true; o.btn.disabled = true;   // 두 번 눌러도 한 번만
    const done = () => { yb.disabled = false; o.btn.disabled = false; };
    try {
      const sv = await o.save(); if (!sv) { ov.remove(); return done(); }
      const ref = sv.threadId ? { p_thread: sv.threadId } : { p_inquiry: sv.inquiryId };
      const rf = await sb.rpc("crm_reflect", { p_status: "booked", p_booking: null, p_reason: null, p_thread: null, ...ref });
      if (rf.error) { ov.remove(); done(); return dbErr(rf.error, "문의는 저장했어요 · 예약관리 반영 (supabase/universe96 · 97.sql 실행 필요)"); }
      const lg = await sb.from("customer_logs").select("id,booking_id").eq("kind", "crm").eq("status", "booked").eq(sv.threadId ? "thread_id" : "inquiry_id", sv.threadId || sv.inquiryId).order("id", { ascending: false }).limit(1);
      const log = lg.data && lg.data[0]; if (!log) { ov.remove(); done(); return toast("문의는 저장했어요 · 반영 기록을 찾지 못했어요. 문의 기록에서 [예약관련고객으로 반영]을 눌러 주세요", 6000); }
      const cf = await sb.rpc("crm_confirm_new", { p_log: log.id, p: r });
      if (cf.error) { ov.remove(); done(); return dbErr(cf.error, "문의는 저장했어요 · 예약 확정"); }
      const bo = cf.data;
      let b = await q(sb.from("bookings").select("*").eq("id", bo.id).single(), "예약 불러오기");
      if (bo.created && plan.itemsArr) b = await updBooking(bo.id, { items: plan.itemsArr, menu_name: r.menu_name, menu_min: r.menu_min, unit_price: r.unit_price, people: r.people, list_price: r.list_price }, "메뉴별 인원");
      const i = BOOKINGS.findIndex(z => z.id === b.id); if (i >= 0) BOOKINGS[i] = b; else BOOKINGS.unshift(b);
      await loadCrm(); if (typeof drawCounts === "function") drawCounts();
      ov.remove(); inqBookDone(b, bo.created, o); o.after && o.after();
    } catch (x) { ov.remove(); done(); if (x && x.message) dbErr(x, "예약 확정"); }
  };
}
// 확정이 끝난 창: 예약번호 · 확인증 링크 복사 · 예약 상세 (업체에 알리기는 예약 상세에서 직접)
function inqBookDone(b, created, o) {
  if (o.d) o.d.remove();
  const link = siteUrl("booking.html?v=2#" + b.customer_token);
  const ov = document.createElement("div"); ov.className = "overlay center";
  ov.innerHTML = `<div class="modal" style="width:min(460px,calc(100% - 32px))"><h2>${created ? "✅ 예약을 확정했어요" : "ℹ️ 이미 있던 예약에 이어 붙였어요"}</h2>
    <p class="inq-bkcode"><b>${esc(b.code || "")}</b> · ${esc(shopName(b))} · ${esc(b.visit_date || "")} ${esc(b.visit_time || "")} · ${b.people}명</p>
    ${created ? "" : `<p class="hint">같은 손님 · 업체 · 날짜 · 시간 예약이 이미 있어서 새로 만들지 않았어요.</p>`}
    <div class="btns" style="flex-direction:column;align-items:stretch;gap:8px">
      <button class="btn main" data-cp>🔗 손님에게 보낼 확인증 링크 복사 (카톡에 붙여 넣기)</button>
      <button class="btn" data-open>📅 예약관리에서 예약 상세 열기</button>
      <button class="btn" data-no>닫기</button></div>
    <p class="hint">업체에 알리는 건 예약 상세의 <b>업체에 알리기</b>에서 직접 해 주세요 (자동으로 보내지 않아요).</p></div>`;
  document.body.appendChild(ov);
  ov.querySelector("[data-cp]").onclick = () => copy(link, "예약확인증 링크를 복사했어요");
  ov.querySelector("[data-open]").onclick = () => { ov.remove(); openBooking(b.id); };
  ov.querySelector("[data-no]").onclick = () => ov.remove();
}

/* ── Claude 제안 승인 상자 (universe200) — 문의 기록 위쪽 · 사람이 [승인]해야 고객 기록에 반영돼요 ── */
const MCP_ACT = { confirm_booking: "예약 확정", hold_booking: "예약 보류", send_site_chat: "사이트 채팅 보내기", update_shop: "업체 정보 수정", reflect: "고객 기록 반영" };
async function mcpBox(el) {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;
  const r = await sb.rpc("mcp_proposals_open");
  if (r.error || !r.data || !r.data.length) return;   // 함수가 없거나 대기 제안이 없으면 안 보여요
  const ST = { inquiry: "문의중", booked: "예약", cancelled: "예약 취소", visited: "방문 완료" };
  const box = document.createElement("div"); box.className = "box mcp-box"; box.style.marginTop = "12px";
  box.innerHTML = `<h3>🤖 Claude 제안 ${r.data.length}건 <small class="hint">승인해야 고객 기록에 반영돼요</small></h3>` + r.data.map(p => `
    <div class="mcp-row" data-id="${esc(p.id)}"><div class="mcp-t">${!p.action || p.action === "reflect" ? `<b>${esc(ST[p.status_to] || p.status_to)}</b>으로 반영 제안${p.note ? ` · ${esc(p.note)}` : ""}
      <div class="hint">${esc(p.inq_body || p.chat_note || "(내용 없음)")}</div>` : `<b>${esc(MCP_ACT[p.action] || p.action)}</b> 제안
      ${((p.summary && p.summary.lines) || []).map(l => `<div class="hint">${esc(l)}</div>`).join("")}${((p.summary && p.summary.warnings) || []).map(l => `<div class="hint" style="color:#B00020">⚠️ ${esc(l)}</div>`).join("")}`}</div>
      <div class="mcp-b"><button class="btn sm" data-no>거절</button><button class="btn sm pri" data-ok>승인</button></div></div>`).join("");
  el.insertAdjacentElement("afterbegin", box);
  box.querySelectorAll(".mcp-row").forEach(row => {
    const go = async ok => {
      row.querySelectorAll("button").forEach(b => b.disabled = true);
      const d = await sb.rpc("mcp_proposal_decide", { p_id: row.dataset.id, p_approve: ok });
      if (d.error) { row.querySelectorAll("button").forEach(b => b.disabled = false); return dbErr(d.error, "제안 처리"); }
      toast(ok ? "승인해서 고객 기록에 반영했어요" : "거절했어요"); row.remove();
      if (!box.querySelector(".mcp-row")) box.remove();
      if (ok) { if (typeof loadCrm === "function") await loadCrm(); if (typeof INQ !== "undefined") INQ.rows = null; }
    };
    row.querySelector("[data-ok]").onclick = () => go(true); row.querySelector("[data-no]").onclick = () => go(false);
  });
}

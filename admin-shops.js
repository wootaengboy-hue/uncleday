/* 엉클데이 관리자 — 업체 관리 (목록, 편집, 사진, CSV) */
/* ===== 상태 ===== */
const $ = id => document.getElementById(id);
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const clone = o => JSON.parse(JSON.stringify(o));
const DAYS = ["일","월","화","수","목","금","토"];
const STAFF = [["ko","한국어"],["en","영어"],["vi","베트남어"],["ja","일본어"],["zh","중국어"]];

let shops = [];                  // 업체 (손님 화면 정보 + 관리자 메모 review/checks)
const PRIV = {};                 // 업체별 관리자 전용: 수수료율, 계약 정보
const META = {};                 // 업체별: 사이트 공개 여부, 순서
let catImgs = {};

const catOf = id => CATEGORY_DETAIL.find(c => c.id === id);
const cityOf = id => CITIES.find(c => c.id === id);
const catName = id => catOf(id) ? catOf(id).name.ko : id || "-";
const cityName = id => cityOf(id) ? cityOf(id).name.ko : id || "-";
const imgSrc = p => p || "";
/* 목록 썸네일: 지도 핀용 작은 사진(images/pins/ · 96px · tools/pin-thumbs.py 가 매시간 만듦 · 이름 규칙은 map.js pinFile 과 같음).
   방금 올린 사진은 다음 자동 갱신 전까지 파일이 없어서 원본을 받아요 (drawList 의 onerror). */
function thumbSrc(s) {
  if (!s.img || s.img.startsWith("data:")) return s.img || "";
  const t = s.img + "|" + (s.imgPos || ""); let h = 0;
  for (let i = 0; i < t.length; i++) h = (Math.imul(h, 31) + t.charCodeAt(i)) >>> 0;
  return `images/pins/${String(s.id).toLowerCase().replace(/[^a-z0-9-]/g, "")}-${("0000000" + h.toString(16)).slice(-8)}.webp`;
}
const isOk = s => s.verified !== false;
const isPub = s => !META[s.id] || META[s.id].published !== false;
const rateOf = id => +((PRIV[id] || {}).commission_rate || 0);
const needsReview = s => Array.isArray(s.review) && s.review.length > 0;
// 정보 확인 체크 항목 (마지막 '입점 동의'는 위의 '입점 확인 완료' 스위치와 같아요)
const CHK = [["address", "주소"], ["hours", "영업시간·휴무"], ["price", "가격"], ["langs", "응대 언어"]];
const chkCount = s => [CHK.filter(([k]) => (s.checks || {})[k]).length + (isOk(s) ? 1 : 0), CHK.length + 1];

function toast(msg, ms = 2600) {
  const t = document.createElement("div"); t.className = "toast"; t.textContent = msg;
  document.body.appendChild(t); setTimeout(() => t.remove(), ms);
}
function notice(kind, html, id, where = "notices") {
  if (id && document.getElementById(id)) document.getElementById(id).remove();
  const d = document.createElement("div"); d.className = "notice " + kind; if (id) d.id = id;
  d.innerHTML = html; $(where).appendChild(d); return d;
}

/* ===== 데이터베이스 저장 ===== */
// 🛡️ 덮어쓰기 막기: 이 화면이 불러온 뒤 다른 곳(다른 관리자 · SQL)에서 업체 정보가 바뀌었으면 저장하지 않아요
//    (예: SQL로 메뉴를 바꿨는데, 그 전에 열어 둔 관리자 화면에서 저장하면 예전 메뉴로 되돌아가던 문제)
const SHOP_BASE = {};
const canonJ = v => JSON.stringify(v, (k, x) => x && typeof x === "object" && !Array.isArray(x) ? Object.keys(x).sort().reduce((o, kk) => (o[kk] = x[kk], o), {}) : x);
const splitShop = s => { const o = clone(s); const notes = {}; ["review", "checks"].forEach(k => { if (o[k] !== undefined) { notes[k] = o[k]; delete o[k]; } }); return [o, notes]; };
async function dbSaveShop(s, oldId) {
  const [data, notes] = splitShop(s);
  if (oldId && oldId !== s.id) {
    const r = await sb.from("shops").update({ id: s.id }).eq("id", oldId); if (r.error) throw r.error;
    META[s.id] = META[oldId]; PRIV[s.id] = PRIV[oldId]; delete META[oldId]; delete PRIV[oldId];
  }
  const m = META[s.id] || { published: true, sort: 0 };
  if (SHOP_BASE[s.id] && !oldId) { const cur = await sb.from("shops").select("data").eq("id", s.id).maybeSingle();
    if (!cur.error && cur.data && canonJ(cur.data.data) !== SHOP_BASE[s.id]) { const e = new Error("이 업체 정보가 다른 곳(다른 관리자 · SQL)에서 바뀌었어요. 지금 저장하면 그 내용이 지워져요 — 새로고침(F5) 후 다시 해 주세요"); e.stale = true; throw e; } }
  let r = await sb.from("shops").upsert({ id: s.id, data, published: m.published !== false, sort: m.sort || 0, updated_by: ME.email }).select("data").maybeSingle(); if (r.error) throw r.error;
  SHOP_BASE[s.id] = canonJ(r.data ? r.data.data : data);
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;   // 현장 영업 직원은 계약 · 비공개 메모를 못 봐요 (그대로 둬요)
  const pv = PRIV[s.id] || { commission_rate: 0, contract: {} };
  r = await sb.from("shop_private").upsert({ shop_id: s.id, notes, commission_rate: +pv.commission_rate || 0, contract: pv.contract || {} }); if (r.error) throw r.error;
}
// 지원 항목(feat): 예 = true · 아니요 = false · 모름 = 키 없음 (모름을 아니요로 취급하지 않아요)
const FEATS = [["pickup", "픽업 · 송영"], ["card", "카드 결제"], ["couple", "커플 룸"], ["shower", "샤워"], ["kids", "어린이"], ["pregnant", "임산부"]];
// 대표 메뉴(메뉴 한 줄의 rep=true) → 업체의 rep {min, price}. 하나만 · 가격이 있어야 해요
function syncRep(s) {
  const m = Array.isArray(s.menu) ? s.menu : [], i = m.findIndex(x => x && x.rep);
  m.forEach((x, k) => { if (x && x.rep && k !== i) delete x.rep; });
  if (i >= 0 && +m[i].price > 0) s.rep = { min: +m[i].min || 0, price: +m[i].price }; else { if (i >= 0) delete m[i].rep; delete s.rep; }
}
// ===== 업체 가벼운 불러오기 (1단계) =====
// 첫 화면에는 목록용 17칸만 받아요(LITE_KEYS). 무거운 칸(메뉴 · 소개 · 추천 · 태그 · 주소 · 안내 · 사진 모음 · 확인 메모 …)은
// 그 업체를 열거나 화면이 그 칸을 처음 읽을 때 그 업체 것만 받아 채워요(touchShop → hydrateMany). 한꺼번에 30곳이 넘게 읽으면 전체를 받아요(ensureShopsFull).
// 가벼운 업체는 저장이 막혀요(admin.js 맨 위 안전장치) — 빠진 칸이 지워지지 않게요.
let SHOPS_LITE = false;   // 아직 채우지 않은 업체가 하나라도 있으면 true
const LITE_SET = new Set();   // 아직 채우지 않은 업체 id
const isLiteShop = id => LITE_SET.has(id);
const LITE_KEYS = ["best", "cat", "city", "close", "closed", "geo", "gplace", "hours", "img", "imgPos", "name", "open", "rating", "reviews", "secOrder", "staffLangs", "verified", "bookOff", "feat", "rep", "pick", "rank", "contracted", "lastBook", "lastBookWd"];
const HEAVY = { menu: () => [], tags: () => [], desc: () => ({}), recommend: () => ({}), address: () => ({}), notice: () => ({}), map: () => "", menuImgs: () => [], extras: () => undefined, survey: () => undefined, promos: () => undefined, aliases: () => undefined, review: () => undefined, checks: () => undefined, geoApprox: () => undefined };
function markLite(o) {
  LITE_SET.add(o.id);
  Object.keys(HEAVY).forEach(k => Object.defineProperty(o, k, { configurable: true, enumerable: false,
    get() { touchShop(this.id); return HEAVY[k](); },
    set(v) { Object.defineProperty(this, k, { value: v, writable: true, configurable: true, enumerable: true }); } }));
}
function unmarkLite(o) { Object.keys(HEAVY).forEach(k => { const d = Object.getOwnPropertyDescriptor(o, k); if (d && d.get) delete o[k]; }); LITE_SET.delete(o.id); SHOPS_LITE = LITE_SET.size > 0; }
async function loadShopsLite() {
  const [a, pv] = await Promise.all([
    fetchAll(() => sb.from("shops").select("id,sort,published," + LITE_KEYS.map(k => `${k}:data->${k}`).join(",")).order("sort").order("id")),
    fetchAll(() => sb.from("shop_private").select("shop_id,commission_rate").order("shop_id"))]);   // 수수료율만(작아요) · 계약 정보는 그 업체를 열 때
  if (a.error) throw a.error;
  const rate = {}; (pv.data || []).forEach(x => rate[x.shop_id] = +x.commission_rate || 0);
  LITE_SET.clear();
  shops = a.data.map(x => { META[x.id] = { published: x.published, sort: x.sort }; const o = { id: x.id }; LITE_KEYS.forEach(k => { if (x[k] != null) o[k] = x[k]; }); markLite(o);
    const pr = { commission_rate: rate[x.id] || 0 }; Object.defineProperty(pr, "contract", { configurable: true, enumerable: false, get() { touchShop(x.id); return {}; } }); PRIV[x.id] = pr; return o; });
  SHOPS_LITE = shops.length > 0;
}
// 한 업체(들)만 채우기
const HYD = new Map(); let TOUCH = new Set(), TOUCH_T = 0, FULL_P = null;
function touchShop(id) { if (!LITE_SET.has(id) || TOUCH.has(id)) return; TOUCH.add(id); clearTimeout(TOUCH_T); TOUCH_T = setTimeout(flushTouch, 40); }
function flushTouch() { const ids = [...TOUCH]; TOUCH = new Set(); if (!ids.length) return; (ids.length > 30 ? ensureShopsFull() : hydrateMany(ids)).catch(e => console.warn("업체 채우기", e)); }
function hydrateShop(id) { return LITE_SET.has(id) ? hydrateMany([id]) : Promise.resolve(); }
async function hydrateMany(ids) {
  ids = ids.filter(id => LITE_SET.has(id)); if (!ids.length) return;
  const need = ids.filter(id => !HYD.has(id));
  if (need.length) {
    const pm = (async () => {
      const [a, b] = await Promise.all([sb.from("shops").select("id,data,sort,published").in("id", need), sb.from("shop_private").select("shop_id,notes,commission_rate,contract").in("shop_id", need)]);
      if (a.error) throw a.error;
      const pv = Object.fromEntries((b.data || []).map(x => [x.shop_id, x]));
      a.data.forEach(x => { const o = shops.find(s => s.id === x.id); if (!o) return; fillShop(o, x, pv[x.id]); });
    })();
    need.forEach(id => HYD.set(id, pm)); pm.finally(() => need.forEach(id => HYD.delete(id)));
  }
  await Promise.all(ids.map(id => HYD.get(id)).filter(Boolean)); hydratedSoon();
}
function fillShop(o, x, p) {
  unmarkLite(o); Object.keys(o).forEach(k => delete o[k]); SHOP_BASE[x.id] = canonJ(x.data); META[x.id] = { published: x.published, sort: x.sort }; p = p || {};
  PRIV[x.id] = { commission_rate: +p.commission_rate || 0, contract: p.contract || {} };
  Object.assign(o, x.data, p.notes || {}); o.id = x.id;
}
let HYD_T = 0;
function hydratedSoon() { clearTimeout(HYD_T); HYD_T = setTimeout(() => { if (typeof window.onShopsHydrated === "function") window.onShopsHydrated(); }, 150); }
// 전체 채우기 (내보내기 · 백업 · 한꺼번에 하는 도구 · 한 번에 30곳이 넘게 읽는 화면)
function ensureShopsFull() {
  if (!LITE_SET.size) return Promise.resolve();
  if (!FULL_P) FULL_P = (async () => {
    const [a, b] = await Promise.all([fetchAll(() => sb.from("shops").select("id,data,sort,published").order("sort").order("id")), fetchAll(() => sb.from("shop_private").select("shop_id,notes,commission_rate,contract").order("shop_id"))]);
    if (a.error) throw a.error; if (b.error) throw b.error;
    const pv = Object.fromEntries(b.data.map(x => [x.shop_id, x])), have = new Map(shops.map(s => [s.id, s]));
    a.data.forEach(x => { const o = have.get(x.id); if (o && LITE_SET.has(x.id)) fillShop(o, x, pv[x.id]); else if (!o) { const n = {}; shops.push(n); fillShop(n, x, pv[x.id]); } });
    LITE_SET.clear(); SHOPS_LITE = false; hydratedSoon();
  })().finally(() => { FULL_P = null; });
  return FULL_P;
}
async function loadShops() {
  SHOPS_LITE = false; LITE_SET.clear();
  const [a, b, c] = await Promise.all([
    fetchAll(() => sb.from("shops").select("id,data,sort,published").order("sort").order("id")),
    fetchAll(() => sb.from("shop_private").select("shop_id,notes,commission_rate,contract").order("shop_id")),
    sb.from("settings").select("key,value").eq("key", "cat_imgs")]);
  if (a.error) throw a.error; if (b.error) throw b.error;
  const pv = Object.fromEntries(b.data.map(x => [x.shop_id, x]));
  shops = a.data.map(x => { SHOP_BASE[x.id] = canonJ(x.data); META[x.id] = { published: x.published, sort: x.sort }; const p = pv[x.id] || {};
    PRIV[x.id] = { commission_rate: +p.commission_rate || 0, contract: p.contract || {} }; return Object.assign(x.data, p.notes || {}); });
  catImgs = (c.data && c.data[0] && c.data[0].value) || {};
}
// 사진은 고르는 즉시 저장소에 올리고 주소를 돌려줘요
async function uploadImg(file, name, max = 1400, q = 0.82) {
  const blob = await shrink(file, max, q);
  const path = `${name}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}.jpg`;
  const r = await sb.storage.from("images").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
  if (r.error) throw r.error;
  return sb.storage.from("images").getPublicUrl(path).data.publicUrl;
}
// 🔗 바깥 사이트 사진 주소인가요? (엉클데이 저장소 · 우리 도메인 · images/… 상대 주소는 우리 것)
const isExtImg = u => /^https?:\/\//i.test(String(u || "")) && !String(u).startsWith(SUPA.url) && !/^https?:\/\/([a-z0-9-]+\.)*uncleday\.com\//i.test(String(u));
// 바깥 사진 → 받아서 엉클데이 저장소에 올리고 새 주소를 돌려줘요 (원래 주소는 쓰지 않아요)
async function toOurImg(u, name, max, q) {
  if (!isExtImg(u)) return u;
  if (typeof mqFetch !== "function") throw new Error("이미지 기능이 아직 안 불러와졌어요");
  return uploadImg(await mqFetch(u), name, max, q);
}
const dbErr = (e, what = "저장") => { console.error(e); toast(`${what}에 실패했어요. ${e && e.message ? "(" + e.message + ")" : "인터넷 연결을 확인해 주세요."}`, 5000); };

/* ===== 목록 ===== */
function fillFilters() {
  $("fCity").innerHTML = `<option value="">지역 전체</option>` + CITIES.map(c => `<option value="${c.id}">${esc(c.name.ko)}</option>`).join("");
  $("fCat").innerHTML = `<option value="">카테고리 전체</option>` + CATEGORY_DETAIL.map(c => `<option value="${c.id}">${c.icon} ${esc(c.name.ko)}</option>`).join("");
  if ($("fSort")) $("fSort").value = SPG.sort;
  // 검색어는 250ms 쉬었다가 서버에 물어요 · 필터를 바꾸면 1쪽으로
  $("q").oninput = () => { clearTimeout(SPG_T); SPG_T = setTimeout(() => { SPG.page = 1; drawList(); }, 250); };
  ["fCity", "fCat", "fSt", "fSort"].forEach(k => { if ($(k)) $(k).oninput = () => { SPG.page = 1; if (k === "fSort") SPG.sort = $(k).value; drawList(); }; });
}
/* ===== 목록: 페이지 나눠 보기 (universe141 의 shops_page · 없으면 예전 방식) ===== */
const SPG = { gaps: [], page: 1, per: [20, 50, 100].includes(+localStorage.getItem("ud_shop_per")) ? +localStorage.getItem("ud_shop_per") : 20, sort: "sort", seq: 0, rpcOk: true };
let SPG_T = 0;
/* ===== 정보 없음 모아 보기 (universe153 의 shop_gaps 와 같은 규칙 · SQL 이 없을 때 · 칩 숫자 · 업체 줄 표시에 써요) ===== */
const GAP_KEYS = [["hours", "영업시간"], ["langs", "응대 언어"], ["geo", "위치"], ["menu", "메뉴"], ["price", "가격"], ["addr", "주소"], ["feat", "지원 항목"]];
const GAP_NAME = Object.fromEntries(GAP_KEYS);
function shopGaps(s) {
  const o = x => x && typeof x === "object" && !Array.isArray(x), out = [], m = Array.isArray(s.menu) ? s.menu : null;
  if (!((String(s.open ?? "").trim() && String(s.close ?? "").trim()) || (o(s.hours) && Object.keys(s.hours).length))) out.push("hours");
  if (!(Array.isArray(s.staffLangs) && s.staffLangs.length)) out.push("langs");
  if (s.geo == null) out.push("geo");
  if (!(m && m.length)) out.push("menu");
  if (!(m && m.some(x => x && /^[0-9]+(\.[0-9]+)?$/.test(String(x.price ?? "")) && Number(x.price) > 0))) out.push("price");
  if (!(o(s.address) && Object.values(s.address).some(v => String(v ?? "").trim()))) out.push("addr");
  if (!(o(s.feat) && Object.keys(s.feat).length)) out.push("feat");
  return out;
}
function drawGapBar(cnt) {
  const b = $("gapBar"); if (!b) return;
  const on = SPG.gaps;
  b.innerHTML = `<span class="gb-t">📋 정보 없음 모아 보기</span>` + GAP_KEYS.map(([k, n]) =>
    `<button type="button" class="gb-chip${on.includes(k) ? " on" : ""}" data-gap="${k}" aria-pressed="${on.includes(k)}">${esc(k === "feat" ? "지원 항목 모름" : n + " 없음")}${cnt && cnt[k] != null ? ` <b>${cnt[k]}</b>` : ""}</button>`).join("")
    + (on.length ? `<button type="button" class="gb-clear" id="gapClear">필터 지우기</button>` : "");
  b.querySelectorAll("[data-gap]").forEach(x => x.onclick = () => { const k = x.dataset.gap; SPG.gaps = SPG.gaps.includes(k) ? SPG.gaps.filter(y => y !== k) : [...SPG.gaps, k]; SPG.page = 1; drawList(); });
  if ($("gapClear")) $("gapClear").onclick = () => { SPG.gaps = []; SPG.page = 1; drawList(); };
}
function drawStats(st) {
  if (!st) { const ok = shops.filter(isOk).length; st = { all: shops.length, ok, review: shops.filter(needsReview).length }; }
  $("shopCount") && ($("shopCount").textContent = st.all);
  $("stats").innerHTML = [
    ["전체 업체", st.all], ["입점 확인됨", st.ok], ["정보 확인 중", st.all - st.ok], ["⚠ 확인 필요", st.review]
  ].map(([k, v], i) => `<div class="stat ${i === 3 ? "click" : ""}" ${i === 3 ? 'id="statReview" title="눌러서 확인 필요 업체만 보기"' : ""}><small>${k}</small><b>${v}</b></div>`).join("");
  if ($("statReview")) $("statReview").onclick = () => { $("fSt").value = "review"; SPG.page = 1; drawList(); };
}
// 예전 방식(업체 전체를 받은 뒤 화면에서 거르기) — 서버 함수가 아직 없을 때만
function clientPage(f) {
  const q = f.q.toLowerCase(), by = {
    name: (a, b) => String(adminNm(a.name)).localeCompare(String(adminNm(b.name)), "ko"), city: (a, b) => String(a.city).localeCompare(String(b.city)) || (META[a.id]?.sort || 0) - (META[b.id]?.sort || 0),
    cat: (a, b) => String(a.cat).localeCompare(String(b.cat)), rate: (a, b) => (rateOf(b.id) || 0) - (rateOf(a.id) || 0)
  };
  const list = shops.filter(s =>
    (!f.city || s.city === f.city) && (!f.cat || s.cat === f.cat) &&
    (!f.st || (f.st === "bookoff" ? s.bookOff === true : f.st === "review" ? needsReview(s) : f.st === "hidden" ? !isPub(s) : f.st === "norate" ? !rateOf(s.id) : (f.st === "ok") === isOk(s))) &&
    (!q || (s.id + JSON.stringify(s.name) + JSON.stringify(s.tags)).toLowerCase().includes(q)));
  if (f.gaps && f.gaps.length) { const keep = list.filter(s => { const g = shopGaps(s); return f.gaps.every(k => g.includes(k)); }); list.length = 0; list.push(...keep); }
  const gc = Object.fromEntries(GAP_KEYS.map(([k]) => [k, 0])); list.forEach(s => shopGaps(s).forEach(k => gc[k]++));   // 칩 숫자: 지금 보이는 목록 안에서 센 값
  if (by[f.sort]) list.sort(by[f.sort]);
  const ok = shops.filter(isOk).length;
  const rows = list.slice(f.offset, f.offset + f.limit).map(s => ({
    id: s.id, published: isPub(s), rate: rateOf(s.id) || 0, name: s.name, cat: s.cat, city: s.city, img: s.img, imgPos: s.imgPos, best: !!s.best, pick: !!s.pick, contracted: !!s.contracted, verified: s.verified, bookOff: s.bookOff === true,
    hasGeo: !!s.geo, geoApprox: !!s.geoApprox, review: s.review || [], checks: s.checks || {}, gaps: shopGaps(s),
    low: (s.menu || []).filter(m => m.price > 0 && m.price < 10000).map(m => ({ n: (m.name && (m.name.ko || m.name.en)) || "", p: m.price }))
  }));
  return { total: list.length, rows, stats: { all: shops.length, ok, review: shops.filter(needsReview).length, gaps: gc } };
}
function shopRowHtml(r) {
  const c = catOf(r.cat), ok = r.verified !== false, pub = r.published !== false, rv = r.review || [], low = r.low || [], ck = chkCount(r);
  return `<div class="row">
      <div class="thumb">${r.img ? `<img src="${esc(thumbSrc(r))}" data-full="${esc(imgSrc(r.img))}" data-pos="${esc(r.imgPos || "50% 50%")}" alt="" width="52" height="40" loading="lazy" decoding="async">` : (c ? c.icon : "✨")}</div>
      <div class="nm"><b>${esc((typeof adminNm === "function" ? adminNm(r.name) : r.name.ko || r.name.en) || "(이름 없음)")}${r.best ? `<span class="badge best">✦ 엉클 인증</span>` : ""}${r.pick ? `<span class="badge best" style="background:#1F2A44;color:#F2D27A">⭐ 엉클 강추</span>` : ""}${rv.length ? `<span class="badge chk">⚠ 확인 필요</span>` : ""}${low.length ? `<span class="badge chk" title="${esc(low.map(m => m.n + " " + m.p).join(" · "))}">⚠ 가격 10,000동 미만 ${low.length}개</span>` : ""}${!pub ? `<span class="badge hid">사이트에서 숨김</span>` : ""}${r.bookOff ? `<span class="badge chk" title="손님이 사이트에서 바로 예약할 수 없고 상담으로 안내돼요">💬 사이트 예약 꺼짐</span>` : ""}</b><small>${esc((r.name && r.name.en) || "")} · ${esc(r.id)}</small>${(() => { const g = (r.gaps || []).filter(k => k !== "feat" && GAP_NAME[k]); return g.length ? `<small class="gap-line" title="비어 있는 정보">없음 · ${g.map(k => esc(GAP_NAME[k])).join(" · ")}</small>` : ""; })()}${rv.length ? `<ul class="rv-list">${rv.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>
      <span class="c-cat">${c ? c.icon + " " : ""}${esc(catName(r.cat))}</span>
      <span class="c-city">${esc(cityName(r.city))}</span>
      <span class="c-st">${ok ? `<span class="badge ok">입점 확인됨</span>` : `<span class="badge wait">정보 확인 중</span>`}${r.hasGeo && r.geoApprox ? `<br><small class="geo-apx">📍 대략 위치</small>` : !r.hasGeo ? `<br><small class="geo-apx">📍 좌표 없음</small>` : ""}<br><small class="chk-prog ${ck[0] === ck[1] ? "full" : ""}">확인 ${ck[0]}/${ck[1]}</small><br><small class="rate-tag ${r.rate ? "" : "none"}">수수료 ${r.rate ? r.rate + "%" : "미정"}</small></span>
      <span class="c-act"><button class="btn sm" data-edit="${esc(r.id)}">수정</button></span>
    </div>`;
}
function pagerHtml(total) {
  const per = SPG.per, pages = Math.max(1, Math.ceil(total / per)), pg = Math.min(SPG.page, pages);
  const from = total ? (pg - 1) * per + 1 : 0, to = Math.min(total, pg * per);
  const nums = [...new Set([1, pages, pg - 2, pg - 1, pg, pg + 1, pg + 2].filter(n => n >= 1 && n <= pages))].sort((a, b) => a - b);
  let last = 0, mid = "";
  nums.forEach(n => { if (n - last > 1) mid += `<span class="pg-gap">…</span>`; mid += `<button type="button" class="pg-n${n === pg ? " on" : ""}" data-pg="${n}" ${n === pg ? 'aria-current="page"' : ""}>${n}</button>`; last = n; });
  const nb = (l, n, label, dis) => `<button type="button" class="pg-n" data-pg="${n}" aria-label="${label}" ${dis ? "disabled" : ""}>${l}</button>`;
  return `<div class="pager"><span class="pg-info">전체 ${total}개 중 ${from}-${to}</span>
    <span class="pg-nav">${nb("«", 1, "첫 쪽", pg <= 1)}${nb("‹", pg - 1, "이전 쪽", pg <= 1)}${mid}${nb("›", pg + 1, "다음 쪽", pg >= pages)}${nb("»", pages, "마지막 쪽", pg >= pages)}</span>
    <label class="pg-per">페이지당 <select id="pgPer">${[20, 50, 100].map(n => `<option value="${n}" ${n === per ? "selected" : ""}>${n}개</option>`).join("")}</select></label></div>`;
}
async function drawList() {
  const my = ++SPG.seq;
  const f = { q: $("q").value.trim(), city: $("fCity").value, cat: $("fCat").value, st: $("fSt").value, sort: SPG.sort, limit: SPG.per, offset: (SPG.page - 1) * SPG.per, gaps: SPG.gaps.slice() };
  let res = null;
  if (SPG.rpcOk && typeof sb !== "undefined" && sb) {
    try {
      const { data, error } = await sb.rpc("shops_page", { p_q: f.q, p_city: f.city, p_cat: f.cat, p_status: f.st, p_sort: f.sort, p_limit: f.limit, p_offset: f.offset, ...(f.gaps.length ? { p_gaps: f.gaps.join(",") } : {}) });
      if (error) throw error;
      res = data;
    } catch (e) {
      console.warn("shops_page 를 못 불러서 예전 방식으로 보여요", e);
      if (e && (e.code === "PGRST202" || /could not find|does not exist/i.test(e.message || ""))) SPG.rpcOk = false;
    }
  }
  if (my !== SPG.seq) return;
  if (!res) { try { await ensureShopsFull(); } catch (e) { dbErr(e, "업체 불러오기"); return; } if (my !== SPG.seq) return; res = clientPage(f); }
  const pages = Math.max(1, Math.ceil(res.total / SPG.per));
  if (SPG.page > pages) { SPG.page = pages; return drawList(); }   // 지운 뒤 · 필터 뒤에 쪽 번호가 넘치면 마지막 쪽으로
  drawStats(res.stats); drawGapBar(res.stats && res.stats.gaps);
  $("shopListCount") && ($("shopListCount").textContent = res.total === (res.stats && res.stats.all) ? `${res.total}곳` : `${res.total} / ${res.stats ? res.stats.all : res.total}곳`);
  const head = `<div class="row head"><span></span><span>업체</span><span class="c-cat">카테고리</span><span class="c-city">지역</span><span class="c-st">상태</span><span></span></div>`;
  $("list").innerHTML = head + (res.rows.length ? res.rows.map(shopRowHtml).join("") : `<div class="empty">조건에 맞는 업체가 없어요.</div>`);
  $("list").querySelectorAll("[data-edit]").forEach(b => b.onclick = () => openEditor(b.dataset.edit));
  /* 작은 사진이 아직 없으면 원본으로 (핀은 이미 imgPos 에 맞춰 잘려 있고, 원본은 여기서 위치를 맞춰요) */
  $("list").querySelectorAll(".thumb img").forEach(i => i.onerror = () => { i.onerror = null; i.style.objectPosition = i.dataset.pos; i.src = i.dataset.full; });
  const pg = $("shopPager");
  if (pg) {
    pg.innerHTML = res.total ? pagerHtml(res.total) : "";
    pg.querySelectorAll("[data-pg]").forEach(b => b.onclick = () => { SPG.page = +b.dataset.pg; drawList(); $("tab-shops").scrollIntoView({ block: "start" }); });
    const sel = $("pgPer"); if (sel) sel.onchange = () => { SPG.per = +sel.value; SPG.page = 1; try { localStorage.setItem("ud_shop_per", SPG.per); } catch {} drawList(); };
  }
}

/* ===== 편집 창 ===== */
const blankShop = () => ({
  id: "", cat: CATEGORY_DETAIL[0].id, city: CITIES[0].id, verified: false,
  name: { ko: "", en: "", vi: "" }, rating: 0, reviews: 0, img: "",
  tags: [], desc: { ko: "", en: "" }, recommend: { ko: "", en: "" },
  address: { ko: "", en: "" }, map: "", open: "", close: "", closed: [], staffLangs: [], menu: []
});
const slug = s => String(s || "").toLowerCase().normalize("NFKD").replace(/[̀-ͯ]/g, "")
  .replace(/đ/g, "d").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40);

// 🎨 업체 편집 화면 정리: 섹션마다 색 · 위쪽 섹션 바로가기 · 글 칸은 내용만큼 늘어나요
const ED_SEC = [[/기본 정보/, "basic", "📋 기본 정보"], [/위치|영업/, "where", "📍 위치 · 영업"], [/소개/, "intro", "✍️ 소개"], [/메뉴|가격표 사진/, "menu", "💰 메뉴 · 가격"], [/대표 사진/, "photo", "🖼️ 사진"], [/후기/, "review", "⭐ 후기"], [/계약|정산/, "deal", "💼 계약 · 정산"], [/기타/, "etc", "⚙️ 기타"]];
function edDecorate() {
  const body = document.querySelector("#layer .panel-body"), head = document.querySelector("#layer .panel-head"); if (!body || !head) return;
  const secs = [...body.querySelectorAll(":scope > .box, :scope .box")].filter(b => b.querySelector(":scope > h3"));
  const nav = [];
  secs.forEach((b, i) => { const t = b.querySelector(":scope > h3").textContent.trim(), m = ED_SEC.find(([re]) => re.test(t));
    if (!m) return; b.classList.add("ed-sec", "ed-" + m[1]); b.id = "edSec" + i;
    if (!nav.some(n => n[1] === m[1])) nav.push(["edSec" + i, m[1], m[2]]); });
  if (nav.length > 1 && !head.nextElementSibling?.classList.contains("ed-nav")) {
    head.insertAdjacentHTML("afterend", `<div class="ed-nav" style="top:${head.offsetHeight}px">${nav.map(([id, k, l]) => `<button type="button" class="ed-${k}" data-go="${id}">${esc(l)}</button>`).join("")}</div>`);
    document.querySelectorAll("#layer .ed-nav [data-go]").forEach(b => b.onclick = () => { const el = document.getElementById(b.dataset.go); const pn = document.querySelector("#layer .panel");
      if (el && pn) pn.scrollTo({ top: el.offsetTop - (head.offsetHeight + 52), behavior: "smooth" }); });
  }
  // 글 칸: 내용 길이만큼 자동으로 늘어나요 (입력할 때도)
  const fit = t => { t.style.height = "auto"; t.style.height = Math.min(Math.max(t.scrollHeight + 2, 64), 520) + "px"; };
  body.querySelectorAll("textarea").forEach(t => { t.classList.add("ed-ta"); fit(t); t.addEventListener("input", () => fit(t)); t.addEventListener("focus", () => fit(t)); });
}
const MDE_TOOLS = [["h2", "제목", "큰 제목 (## )"], ["h3", "소제목", "작은 제목 (### )"], ["b", "<b>B</b>", "굵게 (**글자**)"], ["i", "<i>I</i>", "기울임 (*글자*)"], ["s", "<s>S</s>", "취소선 (~~글자~~)"], ["q", "❝", "인용 (> )"], ["ul", "• 목록", "점 목록 (- )"], ["ol", "1. 목록", "번호 목록 (1. )"], ["a", "🔗 링크", "링크 ([글자](주소))"], ["hr", "―", "구분선 (---)"]];
// 방문 전 참고사항 마크다운 편집기 — 도구 버튼 · 미리보기 · 업체 연락처 경고
function mdeWire(root) {
  const draw = box => {
    const ta = box.querySelector("textarea"), v = ta.value;
    box.querySelector(".md").innerHTML = v.trim() ? (window.mdLooks && mdLooks(v) ? mdLite(v) : `<ul>${v.split("\n").map(x => x.trim()).filter(Boolean).map(x => `<li>${esc(x)}</li>`).join("")}</ul>`) : `<span class="hint">비어 있으면 손님 화면에 안 나와요</span>`;
    const w = box.querySelector(".mde-warn"), bad = [];
    if (/pf\.kakao\.com|open\.kakao|kakao\s*(talk|id)|카카오\s*(채널|톡|아이디)|카톡/i.test(v)) bad.push("업체 카카오 채널 · 카톡");
    if (/(\+?84|0)[\s.-]?\d{2,3}[\s.-]?\d{3}[\s.-]?\d{3,4}/.test(v)) bad.push("업체 전화번호");
    if (/zalo|whatsapp|wa\.me/i.test(v)) bad.push("잘로 · 왓츠앱");
    if (/직접\s*(예약|문의|연락)/.test(v)) bad.push("'직접 예약 · 문의' 안내");
    w.hidden = !bad.length;
    w.innerHTML = bad.length ? `⚠️ <b>${bad.join(" · ")}</b>이(가) 들어 있어요 — 손님이 업체로 바로 연락하면 엉클데이 예약 · 수수료가 빠져요. 문의는 <b>엉클데이 채팅</b>으로 안내해 주세요` : "";
  };
  const wrapSel = (ta, a) => {
    const s = ta.selectionStart, e = ta.selectionEnd, v = ta.value, sel = v.slice(s, e);
    const ls = v.lastIndexOf("\n", s - 1) + 1;
    const pre = { h2: "## ", h3: "### ", q: "> ", ul: "- ", ol: "1. " }[a];
    let ins, cs, ce;
    if (pre) {
      const le = v.indexOf("\n", e); const end = le < 0 ? v.length : le;
      const block = v.slice(ls, end).split("\n").map((x, i) => (a === "ol" ? `${i + 1}. ` : pre) + x.replace(/^(#{1,4}\s|>\s?|[-*]\s|\d+[.)]\s)/, "")).join("\n");
      ta.setRangeText(block, ls, end, "end"); ta.focus(); return;
    }
    if (a === "hr") { ins = (s && v[s - 1] !== "\n" ? "\n" : "") + "---\n"; ta.setRangeText(ins, s, e, "end"); ta.focus(); return; }
    if (a === "a") { const txt = sel || "링크 글자"; ins = `[${txt}](https://)`; ta.setRangeText(ins, s, e, "start"); cs = s + txt.length + 3; ce = cs + 8; ta.setSelectionRange(cs, ce); ta.focus(); return; }
    const m = { b: "**", i: "*", s: "~~" }[a]; const txt = sel || "글자";
    ta.setRangeText(m + txt + m, s, e, "start"); ta.setSelectionRange(s + m.length, s + m.length + txt.length); ta.focus();
  };
  root.querySelectorAll(".mde").forEach(box => {
    const ta = box.querySelector("textarea");
    ta.addEventListener("input", () => draw(box));
    box.querySelectorAll("[data-md]").forEach(b => b.onclick = () => { wrapSel(ta, b.dataset.md); draw(box); });
    ta.addEventListener("keydown", ev => { if ((ev.ctrlKey || ev.metaKey) && /^[bi]$/i.test(ev.key)) { ev.preventDefault(); wrapSel(ta, ev.key.toLowerCase()); draw(box); } });
    draw(box);
  });
  root.querySelectorAll(".mde-tab").forEach(b => b.onclick = () => {
    root.querySelectorAll(".mde-tab").forEach(x => x.classList.toggle("on", x === b));
    root.querySelectorAll(".mde").forEach(x => x.hidden = x.dataset.mde !== b.dataset.mdl);
  });
}
function openEditor(id, preset, opts = {}) {
  if (id && typeof isLiteShop === "function" && isLiteShop(id)) { hydrateShop(id).then(() => openEditor(id, preset, opts)).catch(e => dbErr(e, "업체 불러오기")); return; }
  const isNew = !id;
  const orig = isNew ? null : shops.find(s => s.id === id);
  const s = isNew ? (preset ? clone(preset) : blankShop()) : clone(orig);
  const pv = clone(PRIV[preset ? preset.id : id] || { commission_rate: 0, contract: {} }); pv.contract = pv.contract || {};
  let pub = isNew ? true : isPub(orig);
  if (preset) { pub = false; }
  if (opts.rate != null) pv.commission_rate = +opts.rate || 0;
  if (opts.contract) Object.assign(pv.contract, opts.contract);
  ["name","desc","recommend","address","notice"].forEach(k => s[k] = s[k] || { ko: "", en: "", vi: "" });
  s.tags = s.tags || []; s.menu = s.menu || []; s.closed = s.closed || []; s.staffLangs = s.staffLangs || [];
  let idTouched = !isNew;

  const LN = [["ko", "한국어"], ["en", "영어"], ["vi", "베트남어"]];
  const pair = (key, label, area, req) => `<div class="three">${LN.map(([l, n], j) => `
    <label class="f"><span>${label} (${n})${req && !j ? " <em>*</em>" : ""}</span>${area
      ? `<textarea data-k="${key}.${l}">${esc(s[key][l] || "")}</textarea>` : `<input data-k="${key}.${l}" value="${esc(s[key][l] || "")}">`}</label>`).join("")}</div>`;

  $("layer").innerHTML = `<div class="overlay" id="ov"><div class="panel" role="dialog" aria-label="업체 편집">
    <div class="panel-head"><h2 id="pTitle"></h2>
      <button class="btn" id="pCancel">닫기</button><button class="btn main" id="pOk">저장</button></div>
    <div class="panel-body">
      <div id="revBox"></div>
      <div class="box">
        <label class="switch best-sw ${s.best ? "on" : ""}" id="bSw"><input type="checkbox" id="bChk" ${s.best ? "checked" : ""}>
          <div><b>✦ 엉클 인증업체 배지 달기</b><div class="hint">켜면 손님 화면의 업체 사진과 이름 옆에 반짝이는 '엉클 인증업체' 배지가 붙고, 목록에서 맨 앞에 보여요.</div></div></label>
        <label class="switch best-sw ${s.pick ? "on" : ""}" id="pkSw"><input type="checkbox" id="pkChk" ${s.pick ? "checked" : ""}>
          <div><b>⭐ 엉클 강추 업체로 올리기</b><div class="hint">켜면 손님 화면의 목록 · 지도 카드가 금빛 테두리와 '엉클 강추' 배지로 보이고, 각 분야 맨 앞(강추 → 인증업체 → 나머지)에 나와요. 강추 업체끼리는 하루마다 순서가 바뀌어요. 켜고 끄기만 저장하고 계약 내용은 저장하지 않아요.</div></div></label>
        <label class="switch best-sw ${s.contracted ? "on" : ""}" id="ctrSw"><input type="checkbox" id="ctrChk" ${s.contracted ? "checked" : ""}>
          <div><b>👑 계약 완료 표시</b><div class="hint">계약서를 주고받은 업체에 켜요. 첫 화면 '엉클데이와 함께하는 곳' 띠에서 사진 왼쪽 위에 금색 왕관이 붙어요. 계약 내용은 공개되지 않고 '계약했다'는 표시만 저장해요.</div></div></label>
        <label class="f" style="max-width:260px"><span>🏅 노출 순서 <small class="hint">작은 숫자가 위 · 비우면 뒤 · 같은 도시 · 같은 분야 안에서만</small></span><input type="number" id="rankIn" min="1" max="999" step="1" value="${s.rank != null && s.rank !== "" ? esc(String(s.rank)) : ""}" placeholder="비움"></label>
        <div class="sv-edit" id="pmEdit"></div>
        <div class="sv-edit" id="exEdit"></div>
        <div class="sv-edit" id="svEdit"></div>
        <label class="switch ${s.outcall ? "on" : ""}" id="ocSw"><input type="checkbox" id="ocChk" ${s.outcall ? "checked" : ""}>
          <div><b>🏨 호텔 출장 가능</b><div class="hint">사장님께 <b>직접 확인한 경우에만</b> 켜요. 켜면 손님 화면에 '호텔 출장 가능' 표시가 붙고, '🏨 호텔 출장' 필터에 나와요. 출장 가격 · 지역은 메뉴나 소개 글에 적어 주세요.</div></div></label>
        <label class="switch ${isOk(s) ? "on" : ""}" id="vSw"><input type="checkbox" id="vChk" ${isOk(s) ? "checked" : ""}>
          <div><b>입점 확인 완료</b><div class="hint">켜면 손님 화면에서 "정보 확인 중" 표시가 사라지고, 영업시간과 메뉴가 있으면 예약 폼이 열려요.</div></div></label>
        <label class="switch ${s.bookOff === true ? "" : "on"}" id="bkSw"><input type="checkbox" id="bkChk" ${s.bookOff === true ? "" : "checked"}>
          <div><b>사이트 예약 받기</b><div class="hint">끄면 손님이 사이트에서 바로 예약할 수 없고 '상담 후 예약이 확정돼요'로 안내돼요. 메뉴 · 가격은 그대로 보여요. 관리자가 직접 만드는 예약 · 이미 있는 예약은 그대로예요.</div></div></label>
        <div class="f"><span>정보 확인 체크 <small style="font-weight:400;color:var(--sub)">업체에 직접 확인한 항목에 체크해요. 손님에게는 안 보여요.</small></span>
          <div class="checks" id="chkList">${CHK.map(([k, n]) => `<label><input type="checkbox" data-chk="${k}" ${(s.checks || {})[k] ? "checked" : ""}>${n}</label>`).join("")}</div>
          <div class="hint" id="chkSum"></div></div>
        <div class="field-only hint" style="margin-top:8px">🔒 게시(사이트에 보이기)는 관리자가 확인한 뒤에 해요. 새 업체는 숨김 상태로 저장돼요.</div>
        <label class="switch pub-sw ${pub ? "on" : ""}" id="pSw"><input type="checkbox" id="pChk" ${pub ? "checked" : ""}>
          <div><b>사이트에 보이기</b><div class="hint">끄면 손님 화면에서 이 업체가 사라져요. 예약·정산 기록은 그대로 남아요. (업체 삭제 대신 이걸 쓰세요)</div></div></label>
      </div>

      <div class="box contract"><h3>💼 계약·정산 <small>관리자만 봐요. 손님 화면에는 안 나와요</small></h3>
        <div class="three">
          <label class="f"><span>수수료율 (%) <em>*</em></span><input type="number" id="cRate" min="0" max="100" step="0.5" value="${pv.commission_rate || ""}" placeholder="예: 15"></label>
          <label class="f"><span>계약일 <small class="hint">이 날짜부터 수수료를 받아요 · 전 방문은 미입점 정산</small></span><input type="date" data-c="date" value="${esc(pv.contract.date || "")}"></label>
          <label class="f"><span>수수료 적용 시작 일시 <small class="hint">비우면 자동(서명 시각과 계약일 중 늦은 쪽) · 이 시각 전 방문은 가상 수수료 · 베트남 시간 · 예: 내일부터면 내일 00:00</small></span><input type="datetime-local" data-c="feeStart" value="${esc(String(pv.contract.feeStart || "").slice(0, 16))}"></label>
          <label class="f"><span>가상 수수료 기준 메뉴 <small class="hint">비우면 자동(전신 마사지 60분 → 60분 메뉴 중 가장 싼 것) · 마사지 · 스파 업체만</small></span><input data-c="baseMenu" list="bmList" value="${esc(pv.contract.baseMenu || "")}" placeholder="메뉴 이름 (한국어)"><datalist id="bmList">${(s.menu || []).filter(m => +m.price > 0 && m.name && m.name.ko).map(m => `<option value="${esc(m.name.ko)}">`).join("")}</datalist></label>
          <label class="f"><span>정산 방식</span><select data-c="settleMode"><option value="">자동 (계약 없으면 간편 정산)</option><option value="light"${pv.contract.settleMode === "light" ? " selected" : ""}>간편 정산으로 고정</option><option value="full"${pv.contract.settleMode === "full" ? " selected" : ""}>업체 금액 확인(일반)으로 고정</option></select></label>
          <label class="f"><span>담당자 이름</span><input data-c="person" value="${esc(pv.contract.person || "")}" placeholder="예: Ms. Linh (매니저)"></label>
        </div>
        <div class="three">
          <label class="f"><span>전화</span><input data-c="phone" value="${esc(pv.contract.phone || "")}" placeholder="+84 …"></label>
          <label class="f"><span>잘로(Zalo)</span><input data-c="zalo" value="${esc(pv.contract.zalo || "")}" placeholder="전화번호 또는 링크"></label>
          <label class="f"><span>카카오톡 / 기타 메신저</span><input data-c="kakao" value="${esc(pv.contract.kakao || "")}" placeholder="카톡 https://open.kakao.com/…  왓츠앱 +84 90 000 0000  잘로 https://zalo.me/…"></label>
        </div>
        <div class="two">
          <label class="f"><span>인스타그램</span><input data-c="instagram" value="${esc(pv.contract.instagram || "")}" placeholder="@아이디 또는 https://www.instagram.com/…"></label>
          <label class="f"><span>틱톡</span><input data-c="tiktok" value="${esc(pv.contract.tiktok || "")}" placeholder="@아이디 또는 https://www.tiktok.com/@…"></label>
        </div>
        <div class="three">
          <label class="f"><span>왓츠앱</span><input data-c="whatsapp" value="${esc(pv.contract.whatsapp || "")}" placeholder="+84 … 번호"></label>
          <label class="f"><span>라인</span><input data-c="line" value="${esc(pv.contract.line || "")}" placeholder="@계정 · 아이디 · line.me 주소"></label>
          <label class="f"><span>위챗 아이디</span><input data-c="wechat" value="${esc(pv.contract.wechat || "")}" placeholder="아이디 (복사만 돼요)"></label>
        </div>
        <div class="three">
          <label class="f"><span>페이스북</span><input data-c="facebook" value="${esc(pv.contract.facebook || "")}" placeholder="페이지 주소 또는 @이름"></label>
          <label class="f"><span>홈페이지</span><input data-c="web" value="${esc(pv.contract.web || "")}" placeholder="https://…"></label>
          <label class="f"><span>카카오톡 아이디</span><input data-c="kakao_id" value="${esc(pv.contract.kakao_id || "")}" placeholder="아이디 (복사만 돼요)"></label>
        </div>
        <div class="hint" style="margin:-4px 0 4px">칸마다 알맞은 곳에 적으면 열기 버튼이 만들어져요 · 주소나 @아이디, 번호 모두 돼요 · '카카오톡 / 기타 메신저' 칸은 예전처럼 이름표(카톡 · 왓츠앱 …)와 주소를 적어도 돼요 · 여러 개는 쉼표나 줄바꿈으로 나눠 적어요</div>
        <div class="btn-row" id="ctOpenRow" aria-live="polite"></div>
        <div id="ctWarn" class="hint" style="color:#b45309;font-weight:700" aria-live="polite"></div>
        <div class="two">
          <label class="f"><span>업체 예약 알림 언어</span><select data-c="msgLang">${[["vi", "베트남어"], ["en", "영어"], ["ko", "한국어"]].map(([k, n]) => `<option value="${k}" ${(pv.contract.msgLang || "vi") === k ? "selected" : ""}>${n}</option>`).join("")}</select></label>
          <label class="f"><span>정산 방법 (계좌·주기 등)</span><input data-c="settle" value="${esc(pv.contract.settle || "")}" placeholder="예: 매월 5일 계좌이체, Vietcombank …"></label>
        </div>
        <div class="two">
          <label class="f"><span>이메일</span><input data-c="email" value="${esc(pv.contract.email || "")}" placeholder="계약서·정산서 받을 주소"></label>
          <div class="f"><span>계약서 ${pv.contract.signedAt ? `<span class="badge new">✅ 서명 완료 ${esc(pv.contract.signedAt)}</span>` : (pv.contract.sends || []).length ? `<small class="hint">마지막 발송 ${esc(dt(pv.contract.sends[pv.contract.sends.length - 1].at))}</small>` : ""}</span>
            <button type="button" class="btn" id="ctSendBtn">📄 계약서 만들기·보내기 (PDF · 잘로 · 메일)</button> <button type="button" class="btn" id="prSendBtn">📄 제안서</button></div>
        </div>
        ${ctOK() ? `<div class="f"><span>🏢 운영 회사(그룹) <small class="hint">같은 회사가 운영하는 업체는 그룹으로 묶어 계약서를 한 번만 보내요</small></span><div id="cgBox"><span class="hint">불러오는 중…</span></div></div>` : ""}
        <label class="f"><span>계약 메모</span><textarea data-c="memo" placeholder="예: 계약서 사진 위치, 특이 조건, 프로모션 합의 내용">${esc(pv.contract.memo || "")}</textarea></label>
        <div class="hint">수수료율은 <b>새로 들어오는 예약</b>에 적용돼요. 이미 들어온 예약의 수수료율은 예약 화면에서 따로 고칠 수 있어요.</div>
        <div class="f" style="margin-top:12px"><span>👤 사장님 페이지 계정 <small class="hint">업체가 직접 예약에 답하고 휴무·시간을 막는 페이지</small></span><div id="ownBox"><p class="hint">불러오는 중…</p></div></div>
        ${ctOK() ? `        <div class="f" style="margin-top:12px"><span>💬 Zalo 예약 알림 <small class="hint">업체가 Zalo 로 새 예약 · 변경 · 확정 · 취소 알림을 받아요 (관리자만 보여요)</small></span><div id="zaloBox"><p class="hint">불러오는 중…</p></div></div>
        <div class="f" style="margin-top:12px"><span>📲 휴대폰(Web Push) 알림 <small class="hint">사장님 휴대폰 · PC 에 화면을 닫아도 새 예약 · 변경 · 확정 · 취소 알림이 떠요 (관리자만 보여요)</small></span><div id="pushBox"><p class="hint">불러오는 중…</p></div></div>
        <div class="f" style="margin-top:12px"><span>🎁 진행 중인 혜택 <small class="hint">손님 업체 페이지 소개 아래에 보여요 · 가격 계산과 따로예요 (관리자만 보여요)</small></span><div id="bnBox"><p class="hint">불러오는 중…</p></div></div>` : ""}
      </div>

      <div class="box"><h3>기본 정보</h3>
        ${pair("name", "업체명", false, true)}
        <div class="three">
          <label class="f"><span>세부 카테고리 <em>*</em> <small class="hint">사이트엔 ${esc(catGroup(s.cat).name.ko)}로 보여요</small></span><select data-k="cat">${CATEGORY_DETAIL.map(c => `<option value="${c.id}" ${c.id === s.cat ? "selected" : ""}>${c.icon} ${esc(c.name.ko)}</option>`).join("")}</select></label>
          <label class="f"><span>지역 <em>*</em></span><select data-k="city">${CITIES.map(c => `<option value="${c.id}" ${c.id === s.city ? "selected" : ""}>${esc(c.name.ko)}</option>`).join("")}</select></label>
          <div class="f"><span>실제 지역 이름 <small class="hint">‘그 외 지역’을 고를 때만 · 손님 카드와 상세에 도시 이름 대신 보여요 (예: 붕따우 / Vung Tau / Vũng Tàu) · 영어 · 베트남어를 비우면 한국어가 보여요</small></span>
            <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:6px"><input data-k="region.ko" placeholder="한국어" value="${esc((s.region || {}).ko || "")}"><input data-k="region.en" placeholder="English" value="${esc((s.region || {}).en || "")}"><input data-k="region.vi" placeholder="Tiếng Việt" value="${esc((s.region || {}).vi || "")}"></div></div>
          <label class="f"><span>아이디 (주소용) <em>*</em></span><input id="idIn" value="${esc(s.id)}" placeholder="예: dahan-spa"></label>
        </div>
        <div class="hint">아이디는 영어 소문자·숫자·- 만 써요. 업체 상세 주소에 쓰여서, 한 번 정하면 되도록 바꾸지 마세요.</div>
        <div class="err-text" id="idErr"></div>
      </div>

      <div class="box"><h3>대표 사진<small>가로 사진이 가장 잘 어울려요</small></h3>
        <div class="img-box">
          <div class="img-prev" id="imgPrev"></div>
          <div style="display:grid;gap:8px">
            <label class="btn" style="justify-content:center">📷 사진 올리기<input type="file" id="imgIn" accept="image/*" hidden></label>
            <div class="url-in"><input id="imgUrl" placeholder="🔗 이미지 링크 붙여넣기 (https://…)"><button class="btn sm" id="imgUrlGo" type="button">링크로 넣기</button></div>
            <button class="btn sm danger" id="imgDel" type="button">사진 빼기</button>
          </div>
        </div>
        <div class="focus-wrap" id="focusWrap" hidden>
          <div class="hint"><b>사진에서 꼭 보여야 하는 곳</b>(간판, 얼굴 등)을 눌러 주세요. 그곳을 중심으로 잘려요.</div>
          <div class="focus-src" id="focusSrc"><img id="focusImg" alt=""><i class="focus-dot" id="focusDot"></i></div>
          <div class="focus-prevs">
            <div><small>목록 카드에서는</small><div class="fp card"><img id="fpCard" alt=""></div></div>
            <div><small>상세 화면에서는</small><div class="fp hero"><img id="fpHero" alt=""></div></div>
            <button class="btn sm" id="focusReset" type="button">가운데로 되돌리기</button>
          </div>
          <div class="fit-row"><b>칸에 맞추기</b>${[["", "자동 (많이 잘리면 전체 보이기)"], ["contain", "🖼️ 항상 전체 보이기"], ["cover", "✂️ 항상 꽉 채우기 (잘림)"]].map(([k, t]) => `<label><input type="radio" name="imgFit" value="${k}" ${(s.imgFit || "") === k ? "checked" : ""}> ${t}</label>`).join("")}</div>
          <small class="hint" id="fitInfo"></small>
        </div>
        <label class="f"><span>또는 사진 주소 직접 입력</span><input data-k="img" id="imgPath" value="${esc(s.img)}" placeholder="https://… 또는 images/파일명.jpg"></label>
      </div>

      <div class="box"><h3>소개</h3>
        ${pair("desc", "소개글", true)}
        ${pair("recommend", "이런 분께 추천", false)}
        <div class="mde-wrap"><span class="f"><span>📌 방문 전 참고사항 <small class="hint">마크다운으로 꾸밀 수 있어요 · 오른쪽(모바일은 아래)에 손님 화면 미리보기</small></span></span>
          <div class="mde-tabs">${LN.map(([l, n], j) => `<button type="button" class="mde-tab ${j ? "" : "on"}" data-mdl="${l}">${n}${(s.notice[l] || "").trim() ? " ✓" : ""}</button>`).join("")}</div>
          ${LN.map(([l], j) => `<div class="mde" data-mde="${l}" ${j ? "hidden" : ""}>
            <div class="mde-bar">${MDE_TOOLS.map(([a, lab, tip]) => `<button type="button" data-md="${a}" title="${tip}">${lab}</button>`).join("")}</div>
            <div class="mde-body"><textarea data-k="notice.${l}" spellcheck="false" placeholder="예)&#10;## 🧳 짐 보관&#10;캐리어는 무료로 맡아 드려요&#10;&#10;## 🔥 당일 예약&#10;**엉클데이 채팅**으로 문의해 주세요">${esc(s.notice[l] || "")}</textarea>
            <div class="mde-prev vn-box"><b>📌 방문 전 참고사항</b><div class="md"></div></div></div>
            <div class="mde-warn" hidden></div></div>`).join("")}
        </div>
        <small class="hint">📌 손님 화면 영업시간 · 지도 바로 아래 파란 칸으로 나와요 · 비우면 안 나와요 · 마크다운 없이 한 줄씩 쓰면 예전처럼 줄마다 점(•)으로 보여요</small>
        <div><span class="f"><span>태그</span></span><div id="tagList" style="display:grid;gap:8px;margin-top:4px"></div>
          <button class="btn sm" id="tagAdd" type="button" style="margin-top:8px">＋ 태그 추가</button></div>
      </div>

      <div class="box"><h3>위치·영업</h3>
        ${pair("address", "주소", false)}
        <label class="f"><span>지도 링크 (구글맵 공유 주소)</span><input data-k="map" value="${esc(s.map)}" placeholder="https://maps.app.goo.gl/…"></label>
        <div class="f"><span>지도 좌표 (위도, 경도) <small style="font-weight:400;color:var(--sub)">'가까운 순' 정렬에 써요</small></span>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input id="geoIn" style="flex:1;min-width:200px;padding:9px 11px;border:1px solid var(--line);border-radius:9px" placeholder="예: 16.06812, 108.22441" value="${s.geo ? s.geo.join(", ") : ""}">
            <a class="btn sm" id="geoView" target="_blank" ${s.geo ? `href="https://www.google.com/maps?q=${s.geo.join(",")}"` : "hidden"}>지도에서 확인</a>
            <span class="badge wait" id="geoApx" ${s.geo && s.geoApprox ? "" : "hidden"}>📍 대략 위치</span>
          </div>
          <div class="hint">구글 지도에서 업체 건물을 <b>마우스 오른쪽 클릭</b>(휴대폰은 길게 누르기)하면 맨 위에 숫자 두 개가 나와요. 그걸 복사해서 붙여 넣으면 정확한 위치가 돼요.</div>
          <div class="err-text" id="geoErr"></div></div>
        ${typeof GMAPS !== "undefined" && GMAPS.key ? `<div class="f"><span>구글 지도 연결 <small style="font-weight:400;color:var(--sub)">상세페이지에 구글 영업시간·평점·사진·지도가 자동으로 나와요</small></span>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
            <input id="gpIn" style="flex:1;min-width:200px;padding:9px 11px;border:1px solid var(--line);border-radius:9px" placeholder="찾을 이름을 적거나(예: City International Hospital) 비워 두고 찾기" value="${esc(s.gplace || "")}">
            <button type="button" class="btn sm main" id="gpFind">🔎 구글에서 찾기</button>
            <button type="button" class="btn sm" id="gpClear" ${s.gplace ? "" : "hidden"}>연결 끊기</button>
          </div><div id="gpRes"></div></div>` : ""}
        <div class="two">
          <label class="f"><span>여는 시간</span><input type="time" data-k="open" value="${esc(s.open)}"></label>
          <label class="f"><span>닫는 시간</span><input type="time" data-k="close" value="${esc(s.close)}"></label>
        </div>
        <div class="f"><span>쉬는 요일</span><div class="checks">${DAYS.map((d, i) => `<label><input type="checkbox" data-day="${i}" ${s.closed.includes(i) ? "checked" : ""}>${d}</label>`).join("")}</div></div>
        <div class="f"><span>⏳ 마지막 예약 시간 <small class="hint">영업 종료와 따로 · 이 시간 이후 시작은 사이트에서 못 골라요 · 비우면 닫는 시간 − 시술 시간 · 직원 입력은 경고만</small></span>
          <input type="time" data-k="lastBook" value="${esc(s.lastBook || "")}" style="max-width:130px">
          <details style="margin-top:6px"><summary style="cursor:pointer;font-size:12.5px">요일별 예외</summary>
            <div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(112px,1fr));gap:6px;margin-top:6px">${["일","월","화","수","목","금","토"].map((d, i) => `<label style="font-size:12px">${d}<input type="time" data-k="lastBookWd.${i}" value="${esc((s.lastBookWd || {})[i] || "")}"></label>`).join("")}</div></details></div>
        <label class="f"><span>예약 가능 기간(일) <small class="hint">업체가 방문 며칠 전부터 예약을 받는지 · 비우면 7일 · 오픈일에 관리자 슬랙으로 알려요</small></span><input type="number" min="1" max="365" inputmode="numeric" data-k="booking_window_days" value="${esc(s.booking_window_days || "")}" placeholder="7"></label>
        <div class="f"><label class="hw-on"><input type="checkbox" id="hwOn" ${s.hours ? "checked" : ""}> 🕒 요일마다 시간이 다르거나 점심시간(쉬는 시간)이 있어요 <small class="hint">병원처럼 · 켜면 위 여는 · 닫는 시간 · 쉬는 요일 대신 아래 표를 써요</small></label>
          <div id="hwBox" ${s.hours ? "" : "hidden"}></div></div>
        <div class="f"><span>응대 가능 언어</span><div class="checks">${STAFF.map(([k, v]) => `<label><input type="checkbox" data-lang="${k}" ${s.staffLangs.includes(k) ? "checked" : ""}>${v}</label>`).join("")}</div></div>
        <div class="f"><span>지원 항목 <small class="hint">모름은 그대로 두세요 · 확인된 것만 '있음' · '없음'으로 · 손님 화면에는 아직 안 보여요</small></span><div class="checks feat-row">${FEATS.map(([k, v]) => `<label>${v} <select data-feat="${k}"><option value="">모름</option><option value="1" ${(s.feat || {})[k] === true ? "selected" : ""}>있음</option><option value="0" ${(s.feat || {})[k] === false ? "selected" : ""}>없음</option></select></label>`).join("")}</div></div>
        <div class="two">
          <label class="f"><span>구글 평점 (0~5, 없으면 0)</span><input type="number" step="0.1" min="0" max="5" data-k="rating" value="${s.rating || 0}"></label>
          <label class="f"><span>구글 후기 수</span><input type="number" min="0" data-k="reviews" value="${s.reviews || 0}"></label>
        </div>
      </div>

      <div class="box"><h3>메뉴·가격<small>가격은 베트남 동(₫), 숫자만. 0이면 "상담 후 안내"</small></h3>
        <div class="m-bulk" id="mBulk"></div>
        <div id="menuList" style="display:grid;gap:10px"></div>
        <div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm" id="menuAdd" type="button">＋ 메뉴 추가</button><button class="btn sm" id="menuGrid" type="button" title="종류 × 시간으로 가격이 정해진 가격표를 한 번에 메뉴로 만들어요">⏱ 시간별 가격표로 만들기</button><button class="btn sm" id="menuTime" type="button" title="'… 90분' · '… 120분' 처럼 이름에만 시간이 있는 메뉴를 시간 버튼으로 묶어요">🔗 이름 속 시간으로 묶기</button></div>
        <small class="hint">이름이 같은 메뉴는 손님 화면에서 하나로 묶이고 시간(60분 · 90분 …)을 골라요</small>
      </div>

      <div class="box"><h3>가격표 사진<small>업체에서 받은 코스별 가격표를 올려요. 여러 장 한 번에 올릴 수 있어요</small></h3>
        <div class="mb-grid" id="mbList"></div>
        <div class="url-row"><label class="btn" style="display:inline-flex">📄 가격표 사진 올리기<input type="file" id="mbIn" accept="image/*" multiple hidden></label>
          <div class="url-in"><input id="mbUrl" placeholder="🔗 가격표 이미지 링크 (여러 개면 띄어쓰기로)"><button class="btn sm" id="mbUrlGo" type="button">링크로 넣기</button></div></div>
        <div class="hint">글씨가 잘 보이도록 크게 저장해요. 손님은 상세 화면에서 눌러서 크게 볼 수 있어요. 사진마다 이름(예: 마사지 코스, 패키지)을 달아 두면 찾기 쉬워요.</div>
      </div>

      <div class="box rv-box"><h3>이용후기<small>손님이 보낸 후기를 확인하고 붙여 넣어요</small></h3>
        <div id="rvList" style="display:grid;gap:10px"></div>
        <button class="btn sm" id="rvAdd" type="button">＋ 후기 추가</button>
        <div class="hint">손님이 사이트에서 보낸 후기는 <b>후기</b> 탭에서 '게시'를 누르면 여기에 자동으로 들어가요. 카카오톡 등으로 받은 후기는 여기에 직접 넣어요. 후기가 있으면 위의 평점·후기 수는 자동으로 계산돼요. 직접 지어낸 후기는 넣지 마세요.</div>
      </div>

      ${isNew ? "" : `<div class="box"><h3>기타</h3>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button class="btn sm" id="dupBtn" type="button">이 업체 복제</button>
          <button class="btn sm danger" id="delBtn" type="button">업체 삭제</button></div></div>`}
    </div></div></div>`;
  mdeWire($("layer"));

  const title = () => $("pTitle").textContent = (isNew ? "새 업체 · " : "") + (s.name.ko || s.name.en || "이름 없음");
  title();

  // 일반 칸
  $("layer").querySelectorAll("[data-k]").forEach(el => el.oninput = () => {
    const [a, b] = el.dataset.k.split(".");
    let v = el.value;
    if (a === "rating" || a === "reviews") v = +v || 0;
    if (a === "booking_window_days") { const n = parseInt(v, 10); if (n >= 1) s[a] = Math.min(365, n); else delete s[a]; return; }
    if (b) { if (!s[a]) s[a] = {}; if (v) s[a][b] = v; else delete s[a][b]; } else s[a] = v;
    if (a === "name") {
      title();
      if (!idTouched && (s.name.en || s.name.ko)) { $("idIn").value = slug(s.name.en) || ""; }
    }
    if (a === "img") drawImg();
  });
  $("idIn").oninput = () => { idTouched = true; };
  $("cRate").oninput = () => { pv.commission_rate = Math.min(100, Math.max(0, +$("cRate").value || 0)); };
  // 적은 글자가 제대로 읽혔는지 바로 눌러 볼 수 있게 (열기만 해요 · 보내지 않아요)
  const ctOpen = () => { const row = $("ctOpenRow"); if (!row) return; const its = typeof UDCT !== "undefined" ? UDCT.channels(pv.contract, null, { phone: true }) : [];
    row.innerHTML = its.length ? UDCT.html(its, { cls: "btn sm" }) : `<span class="hint">${CT_KEYS.some(k => pv.contract[k]) ? "읽을 수 있는 이름표 · 주소가 없어요" : ""}</span>`;
    const w = typeof UDCT !== "undefined" ? ["whatsapp", "zalo", "line", "instagram", "tiktok", "facebook", "web"].map(k => UDCT.check(k, pv.contract[k])).filter(Boolean) : [];   // 열 수 없는 형식 안내 (저장은 막지 않아요)
    const wb = $("ctWarn"); if (wb) wb.innerHTML = w.length ? w.map(x => `<div>⚠ ${esc(x)}</div>`).join("") : ""; };
  $("layer").querySelectorAll("[data-c]").forEach(el => el.oninput = () => { pv.contract[el.dataset.c] = el.value; if (CT_KEYS.includes(el.dataset.c) || el.dataset.c === "phone") ctOpen(); });
  ctOpen();
  if (typeof drawZaloBox === "function") drawZaloBox(s.id, isNew || !shops.some(x => x.id === s.id));
  if (typeof drawPushBox === "function") drawPushBox(s.id, isNew || !shops.some(x => x.id === s.id));
  if (typeof drawBenefitsBox === "function") drawBenefitsBox(s.id, isNew || !shops.some(x => x.id === s.id));
  if (typeof drawOwnerBox === "function") drawOwnerBox(s.id, isNew || !shops.some(x => x.id === s.id), (s.name && (s.name.vi || s.name.en || s.name.ko)) || s.id);
  if ($("prSendBtn")) $("prSendBtn").onclick = () => { if (isNew || !shops.some(x => x.id === s.id)) { toast("업체를 먼저 저장한 뒤에 제안서를 만들 수 있어요"); return; } udEnsure("proposal").then(() => openProposal(s.id)).catch(() => {}); };
  $("ctSendBtn").onclick = async () => {
    if (isNew || !shops.some(x => x.id === s.id)) { toast("업체를 먼저 저장한 뒤에 계약서를 보낼 수 있어요"); return; }
    if (typeof cgLoad === "function") { await cgLoad(); const gg = cgOf(s.id); if (gg) { toast("이 업체는 운영 회사(그룹)에 속해 있어요 · 그룹 계약서 창을 열어요", 4000); openCgroupSend(gg.id); return; } }
    openContractSend(s.id, pv);
  };
  if ($("cgBox") && typeof cgShopBox === "function") cgShopBox(s.id, isNew || !shops.some(x => x.id === s.id));
  $("pChk").onchange = () => { pub = $("pChk").checked; $("pSw").classList.toggle("on", pub); };
  if ($("gpIn")) {
    const showMap = id => `<iframe style="width:100%;height:200px;border:0;border-radius:10px" loading="lazy" src="https://www.google.com/maps/embed/v1/place?key=${encodeURIComponent(GMAPS.key)}&q=place_id:${encodeURIComponent(id)}&language=ko"></iframe>`;
    if (s.gplace) $("gpRes").innerHTML = showMap(s.gplace);
    $("gpIn").oninput = () => { const v = $("gpIn").value.trim();   // 장소 ID 모양일 때만 연결로 저장 · 이름 · 링크는 '찾기'에 쓰는 검색어
      if (/^[A-Za-z0-9_-]{20,}$/.test(v)) s.gplace = v; else if (!v) delete s.gplace; };
    $("gpClear").onclick = () => { delete s.gplace; $("gpIn").value = ""; $("gpRes").innerHTML = ""; $("gpClear").hidden = true; };
    $("gpFind").onclick = async () => {
      // 찾는 순서: ① 칸에 직접 쓴 이름 · 구글 지도 링크 → ② 업체 이름 + 주소 → ③ 업체 이름만 → ④ 주소만
      const typed = $("gpIn").value.trim(), isId = /^[A-Za-z0-9_-]{20,}$/.test(typed) && !/\s/.test(typed);
      const fromUrl = (() => { const m = typed.match(/\/maps\/place\/([^/@?]+)/); return m ? decodeURIComponent(m[1].replace(/\+/g, " ")) : ""; })();
      const nm = s.name.vi || s.name.en || s.name.ko, ad = (s.address && (s.address.vi || s.address.en)) || "", city = cityOf(s.city) ? cityOf(s.city).name.en : "";
      const tries = [...new Set([fromUrl || (!isId && !/^https?:/i.test(typed) ? typed : ""), [nm, ad || city].filter(Boolean).join(", "), [nm, city].filter(Boolean).join(", "), ad].filter(Boolean))];
      let ids = [], q = "";
      for (q of tries) { $("gpRes").innerHTML = `<div class="hint">"${esc(q)}" 찾는 중…</div>`; ids = await gplaceSearch(q); if (ids.length) break; }
      if (!ids.length) { $("gpRes").innerHTML = `<div class="err-text">못 찾았어요. 위 칸에 구글 지도에 나오는 이름을 그대로 적고(예: City International Hospital) 다시 눌러 주세요. 구글 지도 공유 링크(전체 주소)를 붙여 넣어도 돼요.</div>`; return; }
      $("gpRes").innerHTML = `<div class="hint">"${esc(q)}"(으)로 찾았어요 · 맞는 업체의 <b>[이 업체예요]</b>를 눌러 주세요.</div>` + ids.slice(0, 3).map((id, i) => `<div style="margin-top:8px">${showMap(id)}<button type="button" class="btn sm main" data-gp="${esc(id)}" style="margin-top:4px">✅ ${i + 1}번, 이 업체예요</button></div>`).join("");
      $("gpRes").querySelectorAll("[data-gp]").forEach(b => b.onclick = () => { s.gplace = b.dataset.gp; $("gpIn").value = s.gplace; $("gpRes").innerHTML = showMap(s.gplace); $("gpClear").hidden = false; toast("연결했어요. '저장'을 눌러 주세요."); });
    };
  }
  $("geoIn").oninput = () => {
    const v = $("geoIn").value.trim();
    const m = v.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (!v) { delete s.geo; delete s.geoApprox; $("geoErr").textContent = ""; }
    else if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) {
      s.geo = [+(+m[1]).toFixed(6), +(+m[2]).toFixed(6)]; delete s.geoApprox; $("geoErr").textContent = "";
    } else { $("geoErr").textContent = "숫자 두 개를 쉼표로 적어 주세요. 예: 16.06812, 108.22441"; return; }
    $("geoApx").hidden = !(s.geo && s.geoApprox);
    $("geoView").hidden = !s.geo; if (s.geo) $("geoView").href = `https://www.google.com/maps?q=${s.geo.join(",")}`;
  };
  // ⚠ 확인 필요: 메모가 있으면 노란 상자 (한 줄씩 지우기 · 모두 지우기) · 없으면 '다시 확인 필요로 표시' 한 줄 — 둘 다 '저장'을 눌러야 저장돼요
  const revDraw = () => { const box = $("revBox"); if (!box) return; const R = Array.isArray(s.review) ? s.review : [];
    box.className = R.length ? "review" : "rev-add";
    box.innerHTML = (R.length ? `<h3>⚠ 확인이 필요해요</h3><ul>${R.map((r, i) => `<li>${esc(r)} <button type="button" class="btn sm" data-revx="${i}" title="이 줄만 지우기" aria-label="이 줄 지우기">✕</button></li>`).join("")}</ul>` : "")
      + `<div class="rev-row"><input id="revIn" placeholder="${R.length ? "확인할 것 더 적기" : "⚠ 다시 확인이 필요하면 적어 두세요 (예: 2호점 영업 중인지 · 가격표 받기)"}"><button class="btn sm ${R.length ? "" : "main"}" id="revAdd" type="button">${R.length ? "＋ 추가" : "⚠ 확인 필요로 표시"}</button>${R.length ? `<button class="btn sm" id="revDone" type="button">확인 끝 · 모두 지우기</button>` : ""}</div>
      <span class="hint">누른 뒤 '저장'을 눌러야 저장돼요 · 업체 목록의 '⚠ 확인 필요' 숫자에 들어가요 (손님에게는 안 보여요)</span>`;
    const add = () => { const v = $("revIn").value.trim(); if (!v) { $("revIn").focus(); return toast("무엇을 확인해야 하는지 적어 주세요"); }
      s.review = [...R, v]; revDraw(); toast("⚠ 확인 필요로 표시했어요 · '저장'을 눌러 주세요"); };
    $("revAdd").onclick = add; $("revIn").onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); add(); } };
    box.querySelectorAll("[data-revx]").forEach(b => b.onclick = () => { const n = R.filter((_, i) => i !== +b.dataset.revx); if (n.length) s.review = n; else delete s.review; revDraw(); toast("지웠어요 · '저장'을 눌러 주세요"); });
    if ($("revDone")) $("revDone").onclick = () => { delete s.review; revDraw(); toast("확인 메모를 모두 지웠어요 · '저장'을 눌러 주세요"); }; };
  revDraw();
  const drawChk = () => { const [n, t] = chkCount(s); $("chkSum").textContent = `확인 ${n} / ${t}` + (n === t ? " · 모두 확인됐어요" : ""); };
  $("rankIn").oninput = () => { const v = Math.round(Number($("rankIn").value)); if ($("rankIn").value !== "" && v >= 1 && v <= 999) s.rank = v; else delete s.rank; };
  $("ctrChk").onchange = () => { if ($("ctrChk").checked) s.contracted = true; else delete s.contracted; $("ctrSw").classList.toggle("on", !!s.contracted); };
  $("pkChk").onchange = () => { if ($("pkChk").checked) s.pick = true; else delete s.pick; $("pkSw").classList.toggle("on", !!s.pick); };
  $("bChk").onchange = () => { if ($("bChk").checked) s.best = true; else delete s.best; $("bSw").classList.toggle("on", !!s.best); };
  shopSvDraw(s); shopPmDraw(s); shopExDraw(s);
  $("ocChk").onchange = () => { if ($("ocChk").checked) s.outcall = true; else delete s.outcall; $("ocSw").classList.toggle("on", !!s.outcall); };
  $("bkChk").onchange = () => { if ($("bkChk").checked) delete s.bookOff; else s.bookOff = true; $("bkSw").classList.toggle("on", $("bkChk").checked); };
  $("vChk").onchange = () => { s.verified = $("vChk").checked; $("vSw").classList.toggle("on", s.verified); drawChk(); };
  $("chkList").querySelectorAll("[data-chk]").forEach(el => el.onchange = () => {
    s.checks = s.checks || {}; s.checks[el.dataset.chk] = el.checked; drawChk(); });
  drawChk();
  $("layer").querySelectorAll("[data-day]").forEach(el => el.onchange = () => {
    s.closed = [...$("layer").querySelectorAll("[data-day]:checked")].map(x => +x.dataset.day);
  });
  // 🕒 요일별 영업시간 (shop.hours) — 요일마다 오전 · 오후 두 칸 (점심시간은 두 칸 사이) · 비운 요일 = 휴무
  //   저장할 때 여는 시간 = 가장 이른 시간 · 닫는 시간 = 가장 늦은 시간 · 쉬는 요일 = 시간 없는 요일로 맞춰요 (목록 · 정렬용)
  const HW_ORDER = [1, 2, 3, 4, 5, 6, 0];
  const hwSync = () => { if (!s.hours) return; const all = Object.values(s.hours).flat();
    if (all.length) { s.open = all.map(r => r[0]).sort()[0]; s.close = all.map(r => r[1]).sort().slice(-1)[0]; }
    s.closed = [0, 1, 2, 3, 4, 5, 6].filter(d => !(s.hours[d] || []).length);
    const oi = $("layer").querySelector('[data-k="open"]'), ci = $("layer").querySelector('[data-k="close"]'); if (oi) oi.value = s.open || ""; if (ci) ci.value = s.close || "";
    $("layer").querySelectorAll("[data-day]").forEach(x => x.checked = s.closed.includes(+x.dataset.day)); };
  const hwDraw = () => { const b = $("hwBox"); if (!b || !s.hours) return;
    const v = (d, k) => ((s.hours[d] || [])[k] || []);
    b.innerHTML = `<table class="hw-t"><tr><th></th><th>오전 (또는 하루)</th><th>오후 <small>(점심시간 뒤 · 없으면 비워요)</small></th></tr>${HW_ORDER.map(d => `<tr><th>${DAYS[d]}</th>
      ${[0, 1].map(k => `<td><input type="time" data-hw="${d}.${k}.0" value="${esc(v(d, k)[0] || "")}"> ~ <input type="time" data-hw="${d}.${k}.1" value="${esc(v(d, k)[1] || "")}"></td>`).join("")}</tr>`).join("")}</table>
      <div class="hw-act"><button type="button" class="btn sm" data-hwcopy>월요일 시간을 화 ~ 금에 복사</button><small class="hint">시간을 비운 요일은 휴무로 나와요</small></div>`;
    b.querySelectorAll("[data-hw]").forEach(el => el.onchange = () => {
      const [d, k, e] = el.dataset.hw.split(".").map(Number), cur = [0, 1].map(kk => [...v(d, kk)]); cur[k][e] = el.value;
      const rows = cur.filter(r => r[0] && r[1]); if (rows.length) s.hours[d] = rows; else delete s.hours[d]; hwSync(); });
    b.querySelector("[data-hwcopy]").onclick = () => { [2, 3, 4, 5].forEach(d => { if ((s.hours[1] || []).length) s.hours[d] = JSON.parse(JSON.stringify(s.hours[1])); else delete s.hours[d]; }); hwSync(); hwDraw(); }; };
  if ($("hwOn")) $("hwOn").onchange = () => {
    if ($("hwOn").checked) { s.hours = {}; [0, 1, 2, 3, 4, 5, 6].forEach(d => { if (s.open && s.close && !(s.closed || []).includes(d)) s.hours[d] = [[s.open, s.close]]; }); $("hwBox").hidden = false; hwDraw(); }
    else { delete s.hours; $("hwBox").hidden = true; } };
  hwDraw();
  $("layer").querySelectorAll("[data-feat]").forEach(el => el.onchange = () => {
    s.feat = s.feat || {}; if (el.value === "") delete s.feat[el.dataset.feat]; else s.feat[el.dataset.feat] = el.value === "1";
    if (!Object.keys(s.feat).length) delete s.feat; });
  $("layer").querySelectorAll("[data-lang]").forEach(el => el.onchange = () => {
    s.staffLangs = [...$("layer").querySelectorAll("[data-lang]:checked")].map(x => x.dataset.lang);
  });

  // 사진
  function drawImg() {
    const c = catOf(s.cat);
    const pos = s.imgPos || "50% 50%";
    $("imgPrev").innerHTML = s.img ? `<img src="${esc(imgSrc(s.img))}" alt="" style="object-position:${pos}">` : (c ? c.icon : "✨");
    $("focusWrap").hidden = !s.img;
    if (!s.img) return;
    const src = imgSrc(s.img);
    if ($("focusImg").getAttribute("src") !== src) { $("focusImg").src = src; $("fpCard").src = src; $("fpHero").src = src; }
    $("fpCard").style.objectPosition = pos; $("fpHero").style.objectPosition = pos;
    // 칸에 맞추기 미리 보기 (손님 화면과 같은 규칙)
    [$("fpCard"), $("fpHero")].forEach(im => { im.dataset.fit = s.imgFit || ""; im.style.objectFit = ""; im.style.background = ""; const go = () => { if (typeof udFitImg === "function") udFitImg(im); }; if (im.complete) go(); else im.onload = go; });
    { const im = $("focusImg"), f = () => { if (!im.naturalWidth) return; const r = im.naturalWidth / im.naturalHeight, loss = Math.round((1 - Math.min(r / (16 / 9), (16 / 9) / r)) * 100);
        $("fitInfo").textContent = `사진 ${im.naturalWidth}×${im.naturalHeight} · 상세 화면(16:9)에 꽉 채우면 ${loss}% 잘려요${loss >= 22 && !s.imgFit ? " → 자동: 사진이면 꽉 채우고, 로고 · 그래픽이면 전체 보이기" : ""}`; }; if (im.complete) f(); else im.addEventListener("load", f, { once: true }); }
    const [x, y] = pos.split(" ");
    $("focusDot").style.left = x; $("focusDot").style.top = y;
  }
  $("focusSrc").onclick = e => {
    const r = $("focusImg").getBoundingClientRect();
    const x = Math.round(Math.min(100, Math.max(0, (e.clientX - r.left) / r.width * 100)));
    const y = Math.round(Math.min(100, Math.max(0, (e.clientY - r.top) / r.height * 100)));
    s.imgPos = `${x}% ${y}%`; drawImg();
  };
  $("focusReset").onclick = () => { delete s.imgPos; drawImg(); };
  document.querySelectorAll('input[name="imgFit"]').forEach(r => r.onchange = () => { if (r.value) s.imgFit = r.value; else delete s.imgFit; drawImg(); });
  drawImg();
  $("imgIn").onchange = async () => {
    const file = $("imgIn").files[0]; if (!file) return;
    toast("사진을 올리는 중…");
    try {
      const url = await uploadImg(file, "shops/" + (slug($("idIn").value) || "shop"));
      s.img = url; delete s.imgPos; $("imgPath").value = url; drawImg();
      toast("사진을 올렸어요. '저장'을 눌러 주세요.");
    } catch (e) { dbErr(e, "사진 올리기"); }
    $("imgIn").value = "";
  };
  // 🔗 이미지 링크로 넣기: 사진을 엉클데이 저장소로 복사해 와요 (다른 사이트가 막으면 media-check 가 대신 가져와요)
  //    출처 기록은 🖼️ 이미지 검수의 '출처 확인 필요'에 모여요 → 거기서 현장 · 업체 제공으로 표시
  const fromUrl = async u => { if (typeof mqFetch !== "function") throw new Error("이미지 검수 기능이 아직 안 불러와졌어요"); return mqFetch(u); };
  $("imgPath").onchange = async () => { const u = $("imgPath").value.trim(); if (!isExtImg(u)) return;
    toast("바깥 사이트 사진이라 엉클데이 저장소로 옮기는 중…");
    try { const url = await toOurImg(u, "shops/" + (slug($("idIn").value) || "shop")); s.img = url; delete s.imgPos; $("imgPath").value = url; drawImg(); toast("엉클데이 주소로 바꿨어요 · '저장'을 눌러 주세요", 4000); }
    catch (e) { toast("이 링크에서 사진을 못 가져왔어요 (" + e.message + ") · 사진을 저장해서 파일로 올려 주세요", 6000); } };
  $("imgUrlGo").onclick = async () => {
    const u = $("imgUrl").value.trim(); if (!/^https?:\/\/\S+$/.test(u)) return toast("이미지 링크(https://…)를 넣어 주세요");
    toast("링크에서 사진을 가져오는 중…");
    try { const url = await uploadImg(await fromUrl(u), "shops/" + (slug($("idIn").value) || "shop")); s.img = url; delete s.imgPos; $("imgPath").value = url; $("imgUrl").value = ""; drawImg(); toast("사진을 넣었어요. '저장'을 눌러 주세요 · 이미지 검수에서 출처를 표시해 주세요", 4500); }
    catch (e) { toast("가져오지 못했어요: " + e.message, 5000); }
  };
  $("imgDel").onclick = () => { s.img = ""; delete s.imgPos; $("imgPath").value = ""; drawImg(); };

  // 태그
  function drawTags() {
    $("tagList").innerHTML = s.tags.map((t, i) => `<div class="tag-edit">
      <input placeholder="한국어 (예: 한국어 매니저)" data-t="${i}.ko" value="${esc(t.ko)}">
      <input placeholder="영어 (예: Korean-speaking)" data-t="${i}.en" value="${esc(t.en)}">
      <input placeholder="베트남어 (예: Nói tiếng Hàn)" data-t="${i}.vi" value="${esc(t.vi || "")}">
      <button class="btn sm danger" data-tdel="${i}" type="button">삭제</button></div>`).join("") || `<span class="hint">태그가 없어요.</span>`;
    $("tagList").querySelectorAll("[data-t]").forEach(el => el.oninput = () => {
      const [i, l] = el.dataset.t.split("."); s.tags[i][l] = el.value; });
    $("tagList").querySelectorAll("[data-tdel]").forEach(el => el.onclick = () => { s.tags.splice(+el.dataset.tdel, 1); drawTags(); });
  }
  drawTags();
  $("tagAdd").onclick = () => { s.tags.push({ ko: "", en: "", vi: "" }); drawTags(); };

  // 메뉴
  function drawMenu() {
    // 손님 화면 묶음: 이름 · 분류가 같으면 시간 버튼 하나로 (shop.js 와 같은 규칙)
    const gkey = m => ((m.name && m.name.ko) || "") + "|" + ((m.sec && m.sec.ko) || ""), gmap = {};
    s.menu.forEach((m, i) => (gmap[gkey(m)] = gmap[gkey(m)] || []).push(i));
    const gtag = i => { const g = gmap[gkey(s.menu[i])]; if (!g || g.length < 2) return ""; const mins = g.map(k => s.menu[k].min ? s.menu[k].min + "분" : "시간 없음");
      return `<span class="m-grptag" title="손님 화면에서 메뉴 ${g.map(k => k + 1).join(" · ")} 이 하나로 묶여 시간 버튼으로 보여요">🔗 묶음 ${g.indexOf(i) + 1}/${g.length} · ${mins.join(" · ")}</span>`; };
    const prev = () => { const order = [], seen = new Set(); s.menu.forEach(m => { const k = gkey(m); if (!seen.has(k)) { seen.add(k); order.push(k); } });
      const top = x => String(x || "").split(/\s*>\s*/)[0].trim(), ord = s.secOrder || [];
      order.sort((a, b) => { const x = ord.indexOf(top(a.split("|")[1])), y = ord.indexOf(top(b.split("|")[1])); return (x < 0 ? 999 : x) - (y < 0 ? 999 : y); });
      let last = null; return order.map(k => { const g = gmap[k], m = s.menu[g[0]], sc = (m.sec && m.sec.ko) || "";
        const h = secs.length && sc !== last ? `<div class="mp-sec">${esc(sc || "기타 (분류 없음)")}</div>` : ""; last = sc;
        return h + `<div class="mp-row"><b>${esc((m.name && m.name.ko) || "(이름 없음)")}</b>${g.map(i => `<span>${s.menu[i].min ? s.menu[i].min + "분 " : ""}₫${(+s.menu[i].price || 0).toLocaleString("en-US")}</span>`).join("")}</div>`; }).join(""); };
    SHOP_SECM = new Map(); s.menu.forEach(m => shopSecStyle(m.sec && m.sec.ko));   // 분류 색: 메뉴 순서대로 정해요
    const secs = [...new Set(s.menu.map(m => m.sec && m.sec.ko).filter(Boolean))], top = x => String(x).split(/\s*>\s*/)[0].trim();
    const tops0 = [...new Set(secs.map(top))], ord = (s.secOrder || []).filter(t => tops0.includes(t)), tops = ord.concat(tops0.filter(t => !ord.includes(t)));
    $("mBulk").innerHTML = s.menu.length ? `<label class="m-ck"><input type="checkbox" id="mAll"> 전체</label><b>📂 고른 메뉴 분류</b>
      <input id="mSecIn" list="mSecList" placeholder="예: 스파 · 네일 > 여성 · 네일 > 남성"><datalist id="mSecList">${secs.map(x => `<option value="${esc(x)}">`).join("")}</datalist>
      <button class="btn sm" type="button" id="mSecGo">적용</button><button class="btn sm" type="button" id="mSecX">분류 지우기</button>
      <small class="hint">'대분류 > 소분류'로 쓰면 손님 화면에 큰 제목(네일) 아래 작은 제목(여성)으로 나뉘고, 대분류가 2개 이상이면 위에 [전체 · 스파 · 네일] 탭이 생겨요. 영어 · 베트남어는 자주 쓰는 낱말이면 자동으로 채워요.</small>
      ${tops.length > 1 ? `<span class="m-ord"><b>손님 화면 순서</b> ${tops.map((t, k) => `<span>${k ? `<button type="button" class="lnk" data-mord="${k}" title="앞으로">◀</button>` : ""}${esc(t)}</span>`).join(" ")}</span>` : ""}
      ${secs.length ? `<span class="m-secs">${secs.map(x => `<button type="button" data-msel="${esc(x)}" style="${shopSecStyle(x)}" title="이 분류 메뉴를 모두 체크">${esc(x)} <i>${s.menu.filter(m => m.sec && m.sec.ko === x).length}</i></button>`).join("")}<button type="button" class="none" data-msel="" title="분류 없는 메뉴를 모두 체크">분류 없음 <i>${s.menu.filter(m => !(m.sec && m.sec.ko)).length}</i></button><small class="hint" style="flex-basis:auto">← 누르면 그 메뉴들이 체크돼요</small></span>` : ""}` : "";
    if (s.menu.length) $("mBulk").insertAdjacentHTML("beforeend", `<details class="m-prev" ${s._mprev ? "open" : ""}><summary>👁 손님 화면에서 이렇게 보여요 <span class="hint">메뉴 ${s.menu.length}줄 → ${Object.keys(gmap).length}칸 · 같은 이름 · 같은 분류는 한 칸에 시간 버튼</span></summary><div class="m-prevb">${prev()}</div></details>`);
    const mpv = $("mBulk").querySelector(".m-prev"); if (mpv) mpv.ontoggle = () => { s._mprev = mpv.open; };
    $("menuList").innerHTML = s.menu.map((m, i) => `<div class="menu-item" style="${shopSecStyle(m.sec && m.sec.ko)}"><div class="m-head"><label class="m-ck"><input type="checkbox" data-mck="${i}"><span class="m-sectag ${m.sec && m.sec.ko ? "" : "none"}">${m.sec && m.sec.ko ? "📂 " + esc(m.sec.ko) : "📂 분류 없음"}</span></label><span class="m-hr">${gtag(i)}<label class="m-ck m-rep" title="가격 요약 · 조건 찾기에 쓰는 대표 메뉴 (업체에 하나만)"><input type="checkbox" data-mrep="${i}" ${m.rep ? "checked" : ""}> ⭐ 대표 메뉴</label><span class="hint">메뉴 ${i + 1}</span></span></div>
      <div class="three"><input placeholder="메뉴명 (한국어)" data-m="${i}.ko" value="${esc(m.name.ko)}">
        <input placeholder="메뉴명 (영어)" data-m="${i}.en" value="${esc(m.name.en)}">
        <input placeholder="메뉴명 (베트남어)" data-m="${i}.vi" value="${esc(m.name.vi || "")}">
        <button class="btn sm danger" data-mdel="${i}" type="button">삭제</button></div>
      <div class="nums"><label class="f"><span>소요 시간 (분)</span><input type="number" min="0" step="5" data-m="${i}.min" value="${m.min || 0}"></label>
        <label class="f"><span>가격 (₫)</span><input type="number" min="0" step="1000" data-m="${i}.price" value="${m.price || 0}"></label>
        <label class="f"><span>관리사 팁 (₫ · 없으면 0)</span><input type="number" min="0" step="1000" data-m="${i}.tip" value="${m.tip || 0}"></label></div>
      <details class="m-more" ${(m.sec && (m.sec.ko || m.sec.en)) || (m.desc && (m.desc.ko || m.desc.en)) || (m.more && m.more.ko) ? "open" : ""}><summary>분류 · 설명 · 자세히 보기 <span class="hint">${esc((m.sec && m.sec.ko) || "")}${m.desc && m.desc.ko ? " · " + esc(m.desc.ko.slice(0, 30)) : ""}${m.more && m.more.ko ? " · 📖" : ""}</span></summary>
        <div class="three"><input placeholder="분류 (한국어 · 예: 스파 · 네일 > 여성)" data-ms="${i}.ko" value="${esc((m.sec && m.sec.ko) || "")}"><input placeholder="분류 (영어 · Spa / Nails)" data-ms="${i}.en" value="${esc((m.sec && m.sec.en) || "")}"><input placeholder="분류 (베트남어)" data-ms="${i}.vi" value="${esc((m.sec && m.sec.vi) || "")}"></div>
        <div class="three"><textarea rows="2" placeholder="설명 (한국어 · 손님 화면 메뉴 이름 밑에 작게)" data-md="${i}.ko">${esc((m.desc && m.desc.ko) || "")}</textarea><textarea rows="2" placeholder="설명 (영어)" data-md="${i}.en">${esc((m.desc && m.desc.en) || "")}</textarea><textarea rows="2" placeholder="설명 (베트남어)" data-md="${i}.vi">${esc((m.desc && m.desc.vi) || "")}</textarea></div>
        <b class="m-mx-h">📖 자세히 보기 <span class="hint">손님이 [자세히 보기 ▾]를 누르면 펼쳐져요 · 한 문장씩 줄을 바꿔 써 주세요 (휴대폰에서 읽기 쉽게) · 시간만 다른 메뉴는 하나에만 적어도 돼요</span></b>
        <div class="three"><textarea rows="4" placeholder="자세히 보기 (한국어)&#10;예) 3살 이상 아이를 위한 마사지예요.&#10;코코넛 오일을 써요." data-mx="${i}.ko">${esc((m.more && m.more.ko) || "")}</textarea><textarea rows="4" placeholder="자세히 보기 (영어)" data-mx="${i}.en">${esc((m.more && m.more.en) || "")}</textarea><textarea rows="4" placeholder="자세히 보기 (베트남어)" data-mx="${i}.vi">${esc((m.more && m.more.vi) || "")}</textarea></div>
        <small class="hint">같은 분류끼리 손님 화면에서 제목 아래로 모여요. 이름 · 분류가 같고 시간만 다르면 시간 버튼으로 묶여요.</small></details>
    </div>`).join("") || `<span class="hint">메뉴가 없어요. 메뉴가 없으면 손님 화면에 예약 폼 대신 상담 버튼이 나와요.</span>`;
    $("menuList").querySelectorAll("[data-m]").forEach(el => el.oninput = () => {
      const [i, k] = el.dataset.m.split(".");
      if (k === "ko" || k === "en" || k === "vi") s.menu[i].name[k] = el.value; else s.menu[i][k] = +el.value || 0;
    });
    $("menuList").querySelectorAll("[data-ms],[data-md],[data-mx]").forEach(el => el.oninput = () => {
      const k = el.dataset.ms ? "sec" : el.dataset.md ? "desc" : "more", [i, l] = (el.dataset.ms || el.dataset.md || el.dataset.mx).split("."), m = s.menu[+i];
      m[k] = { ...(m[k] || {}), [l]: el.value }; if (!Object.values(m[k]).some(v => String(v).trim())) delete m[k];
    });
    const picked = () => [...$("menuList").querySelectorAll("[data-mck]")].filter(x => x.checked).map(x => +x.dataset.mck);
    if ($("mAll")) $("mAll").onchange = () => $("menuList").querySelectorAll("[data-mck]").forEach(x => { x.checked = $("mAll").checked; x.closest(".menu-item").classList.toggle("ck", x.checked); });
    if ($("mSecGo")) $("mSecGo").onclick = () => { const v = $("mSecIn").value.trim(), ks = picked(); if (!ks.length) return toast("분류를 정할 메뉴를 체크해 주세요"); if (!v) return toast("분류 이름을 넣어 주세요");
      const sec = typeof secI18n === "function" ? secI18n(v) : { ko: v }; ks.forEach(k => { s.menu[k].sec = { ...sec }; }); drawMenu(); toast(`메뉴 ${ks.length}개를 ‘${v}’ 로 정했어요 · [저장]을 눌러야 반영돼요`); };
    $("mBulk").querySelectorAll("[data-msel]").forEach(b => b.onclick = () => { const v = b.dataset.msel, cks = [...$("menuList").querySelectorAll("[data-mck]")].filter(x => { const m = s.menu[+x.dataset.mck]; return v ? m.sec && m.sec.ko === v : !(m.sec && m.sec.ko); });
      const all = cks.every(x => x.checked); cks.forEach(x => { x.checked = !all; x.closest(".menu-item").classList.toggle("ck", !all); });
      $("menuList").querySelectorAll("[data-mck]").forEach(x => x.closest(".menu-item").classList.toggle("ck", x.checked));
      toast(all ? "체크를 풀었어요" : `${cks.length}개를 체크했어요 · 위에서 분류를 넣고 [적용]`); });
    $("menuList").querySelectorAll("[data-mck]").forEach(x => x.onchange = () => x.closest(".menu-item").classList.toggle("ck", x.checked));
    $("mBulk").querySelectorAll("[data-mord]").forEach(b => b.onclick = () => { const k = +b.dataset.mord, t = tops.slice(); [t[k - 1], t[k]] = [t[k], t[k - 1]]; s.secOrder = t; drawMenu(); });
    if ($("mSecX")) $("mSecX").onclick = () => { const ks = picked(); if (!ks.length) return toast("메뉴를 체크해 주세요"); ks.forEach(k => delete s.menu[k].sec); drawMenu(); };
    $("menuList").querySelectorAll("[data-mrep]").forEach(el => el.onchange = () => { const on = el.checked; s.menu.forEach(x => delete x.rep); if (on) s.menu[+el.dataset.mrep].rep = true; syncRep(s); drawMenu(); });
    $("menuList").querySelectorAll("[data-mdel]").forEach(el => el.onclick = () => { s.menu.splice(+el.dataset.mdel, 1); drawMenu(); });
  }
  drawMenu();
  $("menuAdd").onclick = () => { s.menu.push({ name: { ko: "", en: "", vi: "" }, min: 60, price: 0 }); drawMenu(); };
  $("menuTime").onclick = () => { const r = vfTimeMerge(s.menu);
    if (!r.groups.length) return toast("묶을 메뉴가 없어요 · 이름에 '90분' · '120분'처럼 시간이 들어간 같은 메뉴가 2개 이상이어야 해요", 5000);
    confirmBox(`메뉴 ${r.groups.length}종류를 시간 버튼으로 묶을까요?`, () => { s.menu = r.menu; drawMenu(); toast(`${r.groups.length}종류를 묶었어요 · 이름에서 시간 글자를 빼고 시간 칸에 넣었어요 · [저장]을 눌러야 반영돼요`, 5000); },
      r.groups.map(g => `${g.name} → ${g.mins.join(" · ")}분`).join(" / "), "묶기", false); };
  $("menuGrid").onclick = () => vfGrid(s.menu, {}, (out, n) => { const pm = (s.promos || []).concat(s.extras || []).some(p => (p.menus || []).length);
    s.menu = out.map(m => ({ ...m, name: { ko: m.name.ko || "", en: m.name.en || "", vi: m.name.vi || "" } })); drawMenu();
    toast(`메뉴 ${n}줄을 만들었어요 · 영어 · 베트남어 이름을 확인하고 [저장]을 눌러 주세요${pm ? " · 일부 메뉴 할인 이벤트 · 추가 요금의 적용 메뉴도 다시 확인해 주세요" : ""}`, 6000); });

  // 이용후기
  s.userReviews = s.userReviews || [];
  function drawRevs() {
    $("rvList").innerHTML = s.userReviews.map((r, i) => `<div class="rv-item">
      <div class="rv-row">
        <select data-rv="${i}.stars">${[5, 4, 3, 2, 1].map(n => `<option value="${n}" ${n === r.stars ? "selected" : ""}>${"★".repeat(n)}</option>`).join("")}</select>
        <input data-rv="${i}.name" placeholder="이름(닉네임)" value="${esc(r.name || "")}">
        <input type="month" data-rv="${i}.date" value="${esc(r.date || "")}">
        <button class="btn sm danger" data-rvd="${i}" type="button">삭제</button>
      </div>
      <input data-rv="${i}.menu" placeholder="이용한 메뉴 (선택)" value="${esc(r.menu || "")}">
      <textarea data-rv="${i}.text" placeholder="후기 내용">${esc(r.text || "")}</textarea>
    </div>`).join("") || `<span class="hint">아직 게시된 후기가 없어요.</span>`;
    $("rvList").querySelectorAll("[data-rv]").forEach(el => el.oninput = () => {
      const [i, k] = el.dataset.rv.split("."); s.userReviews[i][k] = k === "stars" ? +el.value : el.value; });
    $("rvList").querySelectorAll("[data-rvd]").forEach(el => el.onclick = () => { s.userReviews.splice(+el.dataset.rvd, 1); drawRevs(); });
  }
  drawRevs();
  $("rvAdd").onclick = () => { s.userReviews.unshift({ stars: 5, name: "", date: new Date().toISOString().slice(0, 7), menu: "", text: "" }); drawRevs(); };

  // 가격표 사진
  s.menuImgs = s.menuImgs || [];
  function drawBoards() {
    $("mbList").innerHTML = s.menuImgs.map((m, i) => `<div class="mb-item">
      <div class="mb-img"><img src="${esc(imgSrc(m.src))}" alt="" loading="lazy" decoding="async"></div>
      <input placeholder="이름 (예: 마사지 코스)" data-mb="${i}" value="${esc(m.cap || "")}">
      <div class="mb-btns">
        <button class="btn sm" data-mbl="${i}" type="button" ${i === 0 ? "disabled" : ""}>◀</button>
        <button class="btn sm" data-mbr="${i}" type="button" ${i === s.menuImgs.length - 1 ? "disabled" : ""}>▶</button>
        <button class="btn sm danger" data-mbd="${i}" type="button">삭제</button></div>
    </div>`).join("") || `<span class="hint">아직 가격표 사진이 없어요.</span>`;
    $("mbList").querySelectorAll("[data-mb]").forEach(el => el.oninput = () => { s.menuImgs[+el.dataset.mb].cap = el.value; });
    const mv = (i, d) => { const a = s.menuImgs; [a[i], a[i + d]] = [a[i + d], a[i]]; drawBoards(); };
    $("mbList").querySelectorAll("[data-mbl]").forEach(el => el.onclick = () => mv(+el.dataset.mbl, -1));
    $("mbList").querySelectorAll("[data-mbr]").forEach(el => el.onclick = () => mv(+el.dataset.mbr, 1));
    $("mbList").querySelectorAll("[data-mbd]").forEach(el => el.onclick = () => { s.menuImgs.splice(+el.dataset.mbd, 1); drawBoards(); });
  }
  drawBoards();
  $("mbIn").onchange = async () => {
    const files = [...$("mbIn").files]; $("mbIn").value = "";
    const base = slug($("idIn").value) || "shop";
    let n = 0;
    if (files.length) toast("가격표를 올리는 중…");
    for (const f of files) {
      try {
        const url = await uploadImg(f, `shops/${base}-menu`, 2000, 0.85);
        s.menuImgs.push({ src: url, cap: "" }); n++;
      } catch (e) { dbErr(e, `${f.name} 올리기`); }
    }
    drawBoards(); if (n) toast(`가격표 ${n}장을 올렸어요. 이름을 달고 '저장'을 눌러 주세요.`);
  };

  $("mbUrlGo").onclick = async () => {
    const urls = $("mbUrl").value.split(/\s+/).map(x => x.trim()).filter(Boolean);
    if (!urls.length || urls.some(u => !/^https?:\/\/\S+$/.test(u))) return toast("가격표 이미지 링크(https://…)를 넣어 주세요");
    const base = slug($("idIn").value) || "shop"; let n = 0; toast("링크에서 가격표를 가져오는 중…");
    for (const u of urls.slice(0, 10)) { try { const url = await uploadImg(await fromUrl(u), `shops/${base}-menu`, 2000, 0.85); s.menuImgs.push({ src: url, cap: "" }); n++; } catch (e) { toast(`가져오지 못했어요: ${u.slice(0, 50)} (${e.message})`, 5000); } }
    if (n) { $("mbUrl").value = ""; drawBoards(); toast(`가격표 ${n}장을 넣었어요. 이름을 달고 '저장'을 눌러 주세요.`); }
  };

  // 닫기·적용
  edDecorate();
  const close = () => { $("layer").innerHTML = ""; };
  $("pCancel").onclick = close;
  $("ov").onclick = e => { if (e.target.id === "ov") close(); };
  $("pOk").onclick = async () => {
    // 저장 전에 바깥 사이트 사진(대표 · 가격표)을 엉클데이 저장소로 옮겨요 — 손님 화면에는 우리 주소만 나가요
    const extM = (s.menuImgs || []).filter(m => isExtImg(m.src));
    if (isExtImg(s.img) || extM.length) {
      const btn = $("pOk"); btn.disabled = true; toast(`바깥 링크 사진 ${(isExtImg(s.img) ? 1 : 0) + extM.length}장을 엉클데이 저장소로 옮기는 중…`);
      const base = slug($("idIn").value) || "shop"; let bad = 0;
      if (isExtImg(s.img)) { try { s.img = await toOurImg(s.img, "shops/" + base); $("imgPath").value = s.img; drawImg(); } catch (e) { bad++; } }
      for (const m of extM) { try { m.src = await toOurImg(m.src, `shops/${base}-menu`, 2000, 0.85); } catch (e) { bad++; } }
      btn.disabled = false; drawBoards();
      if (bad) return toast(`사진 ${bad}장은 링크에서 못 가져왔어요 · 저장하지 않았어요. 그 사진을 파일로 올리거나 지운 뒤 다시 저장해 주세요`, 7000);
    }
    const newId = slug($("idIn").value);
    $("idIn").value = newId;
    if (!s.name.ko.trim() && !s.name.en.trim()) { $("idErr").textContent = "업체명을 적어 주세요."; return; }
    if (!newId) { $("idErr").textContent = "아이디를 적어 주세요. (영어 소문자, 숫자, -)"; return; }
    if (shops.some(x => x.id === newId && x !== orig)) { $("idErr").textContent = `"${newId}" 아이디는 이미 있어요. 다른 아이디를 써 주세요.`; return; }
    s.id = newId;
    s.tags = s.tags.filter(t => t.ko.trim() || t.en.trim() || (t.vi || "").trim());
    s.menu = s.menu.filter(m => m.name.ko.trim() || m.name.en.trim());
    syncRep(s);
    delete s._mprev;
    if (!s.menuImgs.length) delete s.menuImgs;
    if (s.extras) {   // ➕ 추가 요금 정리: 이름 · 금액 없는 건 빼요
      s.extras = s.extras.filter(e => (e.t && (e.t.ko || e.t.en || e.t.vi)) && (+e.amt > 0 || Object.values(e.mins || {}).some(v => +v > 0)))
        .map(({ _pick, ...e }) => ({ ...e, menus: (e.menus || []).filter(k => k < s.menu.length) }));
      if (!s.extras.length) delete s.extras;
    }
    if (s.promos) {   // 🎁 할인 크기를 안 넣은 이벤트는 몰래 빼지 않고 저장을 멈춰요 (예전엔 빼고 저장해서 '20%가 안 걸렸다'가 생겼어요)
      const k = s.promos.findIndex(p => p.kind !== "text" && !(p.v > 0) && ((p.t && (p.t.vi || p.t.ko || p.t.en)) || (p.menus || []).length));
      if (k >= 0) { const p = s.promos[k]; shopPmDraw(s); const d = $("pmEdit").querySelector("details"); if (d) d.open = true;
        const inp = $("pmEdit").querySelector(`[data-pv="${k}"]`); if (inp) { inp.scrollIntoView({ block: "center" }); inp.focus(); }
        return toast(`🎁 ‘${(p.t && (p.t.ko || p.t.vi || p.t.en)) || k + 1 + "번째"}’ 이벤트의 할인 ${p.kind === "amt" ? "금액" : "%"}가 비어 있어요 · 숫자를 넣거나 ✕ 삭제한 뒤 저장해 주세요`, 6000); }
      // 재방문 · 첫 방문 · 리뷰처럼 예약 때 확인할 수 없는 조건인데 '% · 금액 할인'으로 걸면 모든 예약에 할인이 붙어요 → 문구 이벤트로 바꿀지 물어요
      const risky = s.promos.filter(pmRisky);
      if (risky.length) {
        const nm = p => (p.t && (p.t.ko || p.t.vi || p.t.en)) || "이벤트";
        confirmBox(`${risky.map(p => `‘${nm(p)}’`).join(" · ")} 는 예약할 때 확인할 수 없는 조건이에요. 문구 이벤트로 바꿔서 저장할까요?`, () => {
          risky.forEach(pmToText);
          s.menuImgs = s.menuImgs || []; shopPmDraw(s); $("pOk").click();   // 위에서 지운 빈 칸을 되돌리고 다시 저장
        }, "지금처럼 '% 할인 · 조건 없음'이면 혼자 · 처음 오는 손님까지 모든 예약에 할인이 붙어요. 문구 이벤트는 할인 안내에만 보이고 예약 금액은 그대로예요 (가게에서 확인 후 할인). 그대로 두려면 [취소] 후 이름에서 재방문 · 리뷰를 빼 주세요.", "문구로 바꾸고 저장", false);
        return;
      }
      const tw = s.promos.find(p => (p.tf && !p.tt) || (!p.tf && p.tt) || (p.tf && p.tt && p.tt <= p.tf));
      if (tw) { shopPmDraw(s); const d = $("pmEdit").querySelector("details"); if (d) d.open = true; return toast(`🎁 ‘${(tw.t && (tw.t.ko || tw.t.vi || tw.t.en)) || "이벤트"}’ 시간대는 시작 · 끝을 모두 넣고, 끝이 시작보다 늦어야 해요 (예: 11:00 ~ 13:00)`, 6000); }
      const bad = s.promos.filter(p => p.kind === "text" ? !(p.t && (p.t.vi || p.t.ko || p.t.en)) : !(p.v > 0));
      if (bad.length) toast(`할인 크기나 이름이 빈 이벤트 ${bad.length}개는 빼고 저장했어요`, 3500);
      s.promos = s.promos.filter(p => !bad.includes(p)).map(({ _pick, ...p }) => ({ ...p, menus: (p.menus || []).filter(k => k < s.menu.length) }));
      if (!s.promos.length) delete s.promos;
    }
    s.userReviews = s.userReviews.filter(r => (r.text || "").trim()).map(r => ({ ...r, name: (r.name || "").trim() || "손님", text: r.text.trim() }));
    if (!s.userReviews.length) delete s.userReviews;   // 구글 평점 · 후기 수는 엉클 후기로 덮어쓰지 않아요
    if (!s.name.en) s.name.en = s.name.ko; if (!s.name.ko) s.name.ko = s.name.en;
    if (!(pv.commission_rate > 0) && !isNew && !rateOf(orig.id)) toast("수수료율이 비어 있어요. 정해지면 꼭 넣어 주세요.", 3500);
    const oldId = orig ? orig.id : null;
    if (isNew) META[s.id] = { published: pub, sort: Math.min(0, ...Object.values(META).map(m => m.sort || 0)) - 1 };
    else { META[oldId] = { ...(META[oldId] || {}), published: pub }; }
    PRIV[oldId || s.id] = pv;
    const btn = $("pOk"); btn.disabled = true; btn.textContent = "저장 중…";
    try { await dbSaveShop(s, oldId); }
    catch (e) { btn.disabled = false; btn.textContent = "저장"; if (isNew) delete META[s.id]; dbErr(e); return; }
    if (isNew) shops.unshift(s); else shops[shops.indexOf(orig)] = s;
    // 저장해도 편집 화면은 닫지 않아요 — 이어서 다른 칸도 고칠 수 있게. 닫으려면 [닫기]
    const pn = $("ov") && $("ov").querySelector(".panel"), sc = pn ? pn.scrollTop : 0;
    drawList(); if (window.onShopsChanged) onShopsChanged(); if (opts.onSaved) opts.onSaved(s);
    openEditor(s.id);   // 방금 저장한 업체로 다시 열어요 → 새 업체도 이제 '수정'이라 한 번 더 저장해도 중복으로 안 생겨요
    const pn2 = $("ov") && $("ov").querySelector(".panel"); if (pn2) pn2.scrollTop = sc;
    const ok = $("pOk"); if (ok) { ok.textContent = "저장됐어요 ✓"; ok.classList.add("saved"); setTimeout(() => { if (ok.isConnected) { ok.textContent = "저장"; ok.classList.remove("saved"); } }, 2500); }
    if (!opts.onSaved) toast(!pub ? "저장됐어요 ✅ 계속 고칠 수 있어요 (사이트에는 아직 숨김 — '사이트에 보이기'를 켜면 나와요)" : isNew ? "새 업체를 저장했어요 ✅ 사이트에 바로 반영돼요 · 계속 고칠 수 있어요" : "저장됐어요 ✅ 사이트에 바로 반영돼요 · 계속 고칠 수 있어요", 3500);

    // 새 업체는 이어서 바로 '👤 사장님 페이지 계정'을 만들 수 있게 그 칸으로 내려가요 (현장 입점 때 한 번에)
    if (isNew) setTimeout(() => {
      const o = $("ownBox"); if (o) o.scrollIntoView({ behavior: "smooth", block: "center" });
      const ph = $("ownPhone"), c = (PRIV[s.id] || {}).contract || {};
      if (ph && !ph.value && c.phone) ph.value = c.phone; if ($("ownName") && !$("ownName").value && c.person) $("ownName").value = c.person;
      toast("이어서 👤 사장님 페이지 계정을 만들어 주세요", 4500);
    }, 700);
  };
  if (!isNew) {
    $("delBtn").onclick = () => {
      const nb = (window.BOOKINGS || []).filter(b => b.shop_id === orig.id).length;
      confirmBox(`'${s.name.ko || s.id}' 업체를 삭제할까요?`, async () => {
        const r = await sb.from("shops").delete().eq("id", orig.id);
        if (r.error) { dbErr(r.error, "삭제"); return; }
        shops.splice(shops.indexOf(orig), 1); delete META[orig.id]; delete PRIV[orig.id];
        close(); drawList(); toast("삭제했어요.");
      }, nb ? `이 업체에는 예약 ${nb}건이 있어요. 삭제해도 예약 기록은 남지만 업체 연결이 끊겨요. 보통은 삭제 대신 '사이트에 보이기'를 끄는 걸 권해요.` : "삭제하면 되돌릴 수 없어요. 잠시 내리려면 '사이트에 보이기'를 끄세요.");
    };
    $("dupBtn").onclick = () => {
      const c = clone(s); let n = 2; while (shops.some(x => x.id === `${s.id}-${n}`)) n++;
      c.id = `${s.id}-${n}`; c.name.ko += " (복사본)"; c.verified = false; delete c.userReviews; c.rating = 0; c.reviews = 0;
      close(); openEditor(null, c);
    };
  }
}

/* ===== 카테고리 사진 ===== */
function openCatImgs() {
  $("layer").innerHTML = `<div class="overlay" id="ov"><div class="panel" role="dialog" aria-label="카테고리 사진">
    <div class="panel-head"><h2>카테고리 사진</h2><button class="btn main" id="cClose">완료</button></div>
    <div class="panel-body">
      <div class="box"><div class="hint">사진을 고르면 바로 저장돼요. 메인 화면의 카테고리 칸에 들어가는 사진이에요. 가로 4:3 비율로 잘려 보여요. 업체 사진과는 따로 관리돼요. 업체 사진은 각 업체의 '수정'에서 올려요.<br>사진이 없는 카테고리는 지금처럼 이모지로 보여요.</div></div>
      <div class="box" id="catRows" style="gap:0;padding:6px 16px"></div>
    </div></div></div>`;
  const draw = () => {
    $("catRows").innerHTML = `<p class="hint" style="margin:8px 0">⭐ 메인 화면 카테고리 (지금 사이트에 보이는 묶음)</p>` + CATEGORIES.map(c => ({ ...c, name: { ko: `${c.name.ko} · ${c.desc.ko}` } })).concat([{ _sep: 1 }], CATEGORY_DETAIL).map(c => c._sep ? `<p class="hint" style="margin:14px 0 4px">세부 카테고리 (사진 없는 업체 카드 배경에 쓰여요)</p>` : `<div style="display:flex;gap:12px;align-items:center;padding:10px 0;border-top:1px solid var(--line)">
      <div class="img-prev" style="width:96px;height:72px;font-size:28px;flex:none">${catImgs[c.id] ? `<img src="${esc(imgSrc(catImgs[c.id]))}" alt="">` : c.icon}</div>
      <b style="flex:1">${esc(c.name.ko)}</b>
      <label class="btn sm">${catImgs[c.id] ? "바꾸기" : "📷 올리기"}<input type="file" accept="image/*" data-cup="${c.id}" hidden></label>
      ${catImgs[c.id] ? `<button class="btn sm danger" data-cdel="${c.id}">빼기</button>` : ""}
    </div>`).join("");
    $("catRows").querySelectorAll("[data-cup]").forEach(inp => inp.onchange = async () => {
      const f = inp.files[0]; if (!f) return; const id = inp.dataset.cup;
      toast("사진을 올리는 중…");
      try {
        const url = await uploadImg(f, "categories/" + id, 1000);
        const next = { ...catImgs, [id]: url };
        const r = await sb.from("settings").upsert({ key: "cat_imgs", value: next }); if (r.error) throw r.error;
        catImgs = next; draw(); toast("저장했어요 ✅");
      } catch (e) { dbErr(e); }
    });
    $("catRows").querySelectorAll("[data-cdel]").forEach(b => b.onclick = async () => {
      const next = { ...catImgs }; delete next[b.dataset.cdel];
      const r = await sb.from("settings").upsert({ key: "cat_imgs", value: next });
      if (r.error) { dbErr(r.error); return; } catImgs = next; draw(); toast("뺐어요 ✅");
    });
  };
  draw();
  $("cClose").onclick = () => { $("layer").innerHTML = ""; };
  $("ov").onclick = e => { if (e.target.id === "ov") $("cClose").onclick(); };
}

// 확인 창 (브라우저 기본 알림창 대신)
function confirmBox(msg, onYes, desc = "", yes = "삭제", danger = true, focusNo = false) {
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 70;
  d.innerHTML = `<div class="modal"><h2>${esc(msg)}</h2>${desc ? `<p class="hint" style="font-size:13.5px">${esc(desc)}</p>` : ""}<div class="btns"><button class="btn" data-no>취소</button><button class="btn main" ${danger ? 'style="background:var(--danger);border-color:var(--danger)"' : ""} data-yes>${esc(yes)}</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = () => { d.remove(); onYes(); };
  if (focusNo) d.querySelector("[data-no]").focus();   // 실수로 Enter 를 눌러도 [취소]가 눌리게
  return true;
}

// 사진 줄이기: 긴 변 1400px, JPEG
function shrink(file, max = 1400, q = 0.82) {
  return new Promise((ok, fail) => {
    const img = new Image(); const u = URL.createObjectURL(file);
    img.onload = () => {
      const r = Math.min(1, max / Math.max(img.width, img.height));
      const c = document.createElement("canvas"); c.width = Math.round(img.width * r); c.height = Math.round(img.height * r);
      const x = c.getContext("2d"); x.fillStyle = "#fff"; x.fillRect(0, 0, c.width, c.height); x.drawImage(img, 0, 0, c.width, c.height);
      URL.revokeObjectURL(u);
      c.toBlob(b => b ? ok(b) : fail(), "image/jpeg", q);
    };
    img.onerror = () => { URL.revokeObjectURL(u); fail(); };
    img.src = u;
  });
}

/* ===== CSV 일괄 등록 (캐시바이 상품 업로드 방식) =====
 *  맨 앞 'action' 칸: C = 새로 만들기 · U = 고치기 · D = 숨기기 · 비우면 그 줄은 건너뛰어요
 *  U(고치기)는 '바뀐 칸만' 바꿔요 — 빈칸은 그대로 두고, 지우려면 칸에 - (빼기) 하나만 적어요
 *  D는 지우지 않고 손님 화면에서 숨겨요 (예약 · 후기 기록이 남아야 해서) · 완전 삭제는 업체 '수정'에서
 *  예전 양식(action 칸 없음)도 그대로 받아요: 아이디가 있으면 고치기, 없으면 새로 만들기 */
const COLS = [
  ["action", "action(C/U/D)"], ["id", "아이디"], ["published", "공개(Y/N)"], ["cat", "카테고리"], ["city", "지역"],
  ["name.ko", "업체명(한국어)"], ["name.en", "업체명(영어)"], ["name.vi", "업체명(베트남어)"],
  ["web", "홈페이지·참고링크"], ["fb", "페이스북"], ["img", "썸네일(사진주소)"],
  ["verified", "입점확인(Y/N)"], ["bookOn", "사이트예약받기(Y/N)"], ["tags.ko", "태그(한국어)"], ["tags.en", "태그(영어)"], ["tags.vi", "태그(베트남어)"],
  ["desc.ko", "소개(한국어)"], ["desc.en", "소개(영어)"], ["desc.vi", "소개(베트남어)"], ["recommend.ko", "추천대상(한국어)"], ["recommend.en", "추천대상(영어)"], ["recommend.vi", "추천대상(베트남어)"],
  ["notice.ko", "방문전참고(한국어)"], ["notice.en", "방문전참고(영어)"], ["notice.vi", "방문전참고(베트남어)"],
  ["region.ko", "지역이름(한국어)"], ["region.en", "지역이름(영어)"], ["region.vi", "지역이름(베트남어)"], ["address.ko", "주소(한국어)"], ["address.en", "주소(영어)"], ["address.vi", "주소(베트남어)"], ["map", "지도링크"], ["geo", "좌표(위도,경도)"],
  ["open", "여는시간"], ["close", "닫는시간"], ["lastBook", "마지막예약시간"], ["closed", "휴무요일"], ["staffLangs", "응대언어"],
  ["rating", "평점"], ["reviews", "후기수"], ["menu", "메뉴"], ["review", "확인필요(;로 구분)"],
  ["feat.pickup", "픽업·송영(Y/N)"], ["feat.card", "카드결제(Y/N)"], ["feat.couple", "커플룸(Y/N)"], ["feat.shower", "샤워(Y/N)"], ["feat.kids", "어린이(Y/N)"], ["feat.pregnant", "임산부(Y/N)"],
  // 🔒 업체 연락처 — 계약 정보(shop_private)에만 저장돼요. 손님 화면 · 업체 공개 정보에는 절대 안 들어가요
  ["ct.date", "입점일 YYYY-MM-DD(관리자만)"], ["ct.person", "담당자(관리자만)"], ["ct.phone", "전화·왓츠앱(관리자만)"], ["ct.zalo", "잘로(관리자만)"], ["ct.kakao", "카톡·기타메신저(관리자만)"], ["ct.instagram", "인스타그램(관리자만)"], ["ct.tiktok", "틱톡(관리자만)"], ["ct.whatsapp", "왓츠앱(관리자만)"], ["ct.line", "라인(관리자만)"], ["ct.wechat", "위챗(관리자만)"], ["ct.facebook", "페이스북(관리자만)"], ["ct.web", "홈페이지(관리자만)"], ["ct.kakao_id", "카톡아이디(관리자만)"], ["ct.email", "이메일(관리자만)"]
];
const isCt = k => /^ct\./.test(k);
const CT_KEYS = ["kakao", "kakao_id", "whatsapp", "zalo", "line", "wechat", "instagram", "tiktok", "facebook", "web"];   // 열기 버튼이 만들어지는 연락 칸
const ctOK = () => !(typeof IS_FIELD === "function" && IS_FIELD());   // 현장 영업 직원은 연락처 칸을 못 보고 못 바꿔요
const COL_ALIAS = { "사진주소": "img", "thumbnail": "img", "썸네일": "img", "action": "action", "productUrl": "web", "홈페이지": "web", "참고링크": "web" };
// 한 칸이 바뀌면 업체 정보의 어느 부분을 바꾸나요 (U 고치기)
const COL_FIELD = k => ({ verified: "verified", bookOn: "bookOff", geo: "geo", open: "open", close: "close", closed: "closed", staffLangs: "staffLangs", rating: "rating", reviews: "reviews", menu: "menu", img: "img", review: "review", map: "map", cat: "cat", city: "city" }[k] || k.split(".")[0]);
const BULK_SRC = {};   // 내보낼 때 홈페이지 · 페이스북 링크 (shop_sources)
const csvCell = v => { v = String(v ?? ""); return /[",\n\r]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v; };
// 메뉴 한 칸: 카테고리 | 한국어 | 영어 | 베트남어 | 분 | 가격 | 설명  (메뉴끼리는 ;) — 예전 5칸 · 4칸 양식도 받아요
const menuCell = m => [(m.sec && (m.sec.ko || "")) || "", m.name.ko, m.name.en, m.name.vi || "", m.min, m.price, ((m.desc && m.desc.ko) || "").replace(/[|;\n]/g, " ")].join(" | ");
function rowVals(s) {
  const langName = Object.fromEntries(STAFF), src = BULK_SRC[s.id] || {};
  return Object.fromEntries(COLS.map(([k]) => [k, (() => { switch (k) {
    case "action": return "";
    case "published": return isPub(s) ? "Y" : "N";
    case "web": return src.web || "";
    case "fb": return src.fb || "";
    case "cat": return catName(s.cat);
    case "city": return cityName(s.city);
    case "verified": return isOk(s) ? "Y" : "N";
    case "bookOn": return s.bookOff === true ? "N" : "Y";
    case "tags.ko": return (s.tags || []).map(t => t.ko).join(", ");
    case "tags.en": return (s.tags || []).map(t => t.en).join(", ");
    case "tags.vi": return (s.tags || []).map(t => t.vi || "").join(", ");
    case "geo": return s.geo ? s.geo.join(", ") : "";
    case "closed": return (s.closed || []).map(d => DAYS[d]).join(",");
    case "staffLangs": return (s.staffLangs || []).map(l => langName[l] || l).join(",");
    case "review": return (s.review || []).join(" ; ");
    case "feat.pickup": case "feat.card": case "feat.couple": case "feat.shower": case "feat.kids": case "feat.pregnant": { const v = (s.feat || {})[k.slice(5)]; return v === true ? "Y" : v === false ? "N" : ""; }
    case "menu": return (s.menu || []).map(menuCell).join(" ; ");
    case "ct.date": case "ct.person": case "ct.phone": case "ct.zalo": case "ct.kakao": case "ct.instagram": case "ct.tiktok": case "ct.whatsapp": case "ct.line": case "ct.wechat": case "ct.facebook": case "ct.web": case "ct.kakao_id": case "ct.email":
      return ctOK() ? String((((PRIV[s.id] || {}).contract) || {})[k.slice(3)] || "") : "";
    default: { const [a, b] = k.split("."); const v = b ? (s[a] || {})[b] : s[a]; return v == null ? "" : String(v); }
  } })()]));
}
const toRow = s => { const v = rowVals(s); return COLS.map(([k]) => csvCell(v[k])).join(","); };
const csvText = rows => "﻿" + COLS.map(c => csvCell(c[1])).join(",") + "\r\n" + rows.join("\r\n") + "\r\n";

function parseCSV(text) {
  const rows = []; let row = [], cell = "", q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; }
      else cell += ch;
    } else if (ch === '"') q = true;
    else if (ch === ",") { row.push(cell); cell = ""; }
    else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell); rows.push(row); row = []; cell = "";
    } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter(r => r.some(c => c.trim()));
}
function decode(buf) {
  try { return new TextDecoder("utf-8", { fatal: true }).decode(buf); }
  catch (e) { return new TextDecoder("euc-kr").decode(buf); }   // 엑셀 기본 CSV(한글 깨짐 방지)
}
const findCat = v => { v = v.trim(); return (CATEGORY_DETAIL.find(c => c.id === v || c.name.ko === v || c.name.en.toLowerCase() === v.toLowerCase()) || {}).id; };
const findCity = v => { v = v.trim(); return (CITIES.find(c => c.id === v || c.name.ko === v || c.name.en.toLowerCase() === v.toLowerCase()) || {}).id; };
const split = (v, re = /[,，]/) => String(v || "").split(re).map(x => x.trim()).filter(Boolean);
// 구글 지도 · 구글 후기 사진은 저장하면 안 돼요 (구글 약관) → 썸네일로 못 써요
const isGoogleImg = u => /(googleusercontent|ggpht|gstatic|maps\.google|google\.[a-z.]+\/maps|lh\d\.google)/i.test(String(u || ""));

function rowToShop(obj, line, errs) {
  const s = blankShop();
  const g = k => (obj[k] ?? "").trim();
  s.name = { ko: g("name.ko"), en: g("name.en") };
  if (!s.name.ko && !s.name.en) { errs.push(`${line}번째 줄: 업체명이 없어서 건너뛰었어요.`); return null; }
  if (!s.name.ko) s.name.ko = s.name.en; if (!s.name.en) s.name.en = s.name.ko;
  s.id = slug(g("id")) || slug(s.name.en) || "shop-" + Date.now().toString(36) + line;
  s.cat = findCat(g("cat")); s.city = findCity(g("city"));
  if (!s.cat) { errs.push(`${line}번째 줄 (${s.name.ko}): 카테고리 "${g("cat")}"를 못 찾았어요.`); return null; }
  if (!s.city) { errs.push(`${line}번째 줄 (${s.name.ko}): 지역 "${g("city")}"를 못 찾았어요.`); return null; }
  s.verified = /^(y|yes|o|확인|true|1)$/i.test(g("verified"));
  if (/^(n|no|x|꺼짐|끔|false|0)$/i.test(String(g("bookOn") || "").trim())) s.bookOff = true;   // 비어 있거나 Y 면 켜짐(키 없음)
  const tk = split(g("tags.ko")), te = split(g("tags.en")), tv = split(g("tags.vi"));
  s.tags = Array.from({ length: Math.max(tk.length, te.length) }, (_, i) => ({ ko: tk[i] || te[i] || "", en: te[i] || tk[i] || "", vi: tv[i] || "" }));
  ["desc", "recommend", "address", "notice"].forEach(k => s[k] = { ko: g(k + ".ko"), en: g(k + ".en"), vi: g(k + ".vi") });
  if (!s.notice.ko && !s.notice.en && !s.notice.vi) delete s.notice;
  s.name.vi = g("name.vi");
  s.map = g("map"); s.img = g("img");
  { const r = { ko: g("region.ko"), en: g("region.en"), vi: g("region.vi") }; if (r.ko || r.en || r.vi) s.region = r; else delete s.region; }   // 그 외 지역의 실제 지역 이름
  if (s.img && isGoogleImg(s.img)) { errs.push(`${line}번째 줄 (${s.name.ko}): 구글 사진은 썸네일로 쓸 수 없어서 비웠어요 (구글 약관).`); s.img = ""; }
  { const m = g("geo").match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/); if (m) s.geo = [+m[1], +m[2]]; }
  const tm = v => { const m = v.match(/^(\d{1,2}):?(\d{2})$/); return m ? m[1].padStart(2, "0") + ":" + m[2] : ""; };
  s.open = tm(g("open")); s.close = tm(g("close")); { const lb = tm(g("lastBook")); if (lb) s.lastBook = lb; else delete s.lastBook; }
  s.closed = split(g("closed")).map(d => /^\d$/.test(d) ? +d : DAYS.indexOf(d.slice(0, 1))).filter(d => d >= 0 && d <= 6);
  const lmap = { 한국어: "ko", 영어: "en", 베트남어: "vi", 일본어: "ja", 중국어: "zh" };
  s.staffLangs = split(g("staffLangs")).map(l => lmap[l] || l.toLowerCase()).filter(l => STAFF.some(x => x[0] === l));
  s.rating = +g("rating") || 0; s.reviews = parseInt(g("reviews")) || 0;
  s.menu = split(g("menu"), /[;；]/).map(m => {
    const parts = m.split("|").map(x => (x || "").trim());
    // 7칸: 카테고리 | 한국어 | 영어 | 베트남어 | 분 | 가격 | 설명 · 6칸: 카테고리 | 한국어 | 영어 | 베트남어 | 분 | 가격
    // 5칸(예전): 한국어 | 영어 | 베트남어 | 분 | 가격 · 4칸(더 예전): 한국어 | 영어 | 분 | 가격
    const [sec, ko, en, vi, min, price, desc] = parts.length >= 6 ? parts : parts.length === 5 ? ["", ...parts] : ["", parts[0], parts[1], "", parts[2], parts[3]];
    const it = { name: { ko: ko || en || "", en: en || ko || "", vi: vi || "" }, min: parseInt(min) || 0, price: parseInt(String(price || "").replace(/[^\d]/g, "")) || 0 };
    if (sec) it.sec = { ko: sec, en: sec, vi: sec };
    if (desc) it.desc = { ko: desc, en: desc, vi: desc };
    return it;
  }).filter(m => m.name.ko);
  { const rv = split(g("review"), /[;；]/); if (rv.length) s.review = rv; }
  FEATS.forEach(([k]) => { const v = g("feat." + k); if (/^(y|yes|o|true|1|있음|예)$/i.test(v)) (s.feat = s.feat || {})[k] = true; else if (/^(n|no|x|false|0|없음|아니요)$/i.test(v)) (s.feat = s.feat || {})[k] = false; });
  return s;
}
// U(고치기)에서 메뉴 칸이 바뀌면: 이름 · 분이 같은 메뉴는 영어 · 베트남어 카테고리 · 설명 · 원문 · 팁 등을 이어받아요
function bulkMenuMerge(oldM, newM) {
  return newM.map(m => { const o = (oldM || []).find(x => x.name && x.name.ko === m.name.ko && +x.min === +m.min); if (!o) return m;
    const r = { ...o, name: { ...o.name, ...Object.fromEntries(Object.entries(m.name).filter(([, v]) => v)) }, min: m.min, price: m.price };
    if (m.sec && (!o.sec || o.sec.ko !== m.sec.ko)) r.sec = m.sec; if (!m.sec) delete r.sec;
    if (m.desc && (!o.desc || o.desc.ko !== m.desc.ko)) r.desc = m.desc; if (!m.desc) delete r.desc;
    return r; });
}

async function importCSV(file) {
  try { await ensureShopsFull(); } catch (e) { return dbErr(e, "업체 불러오기"); }   // 빠진 칸 없이 비교하려면 전체가 필요해요
  const buf = await file.arrayBuffer(); let utf8 = true; try { new TextDecoder("utf-8", { fatal: true }).decode(buf); } catch (e) { utf8 = false; }
  const rows = parseCSV(decode(buf));
  if (rows.length < 2) { toast("CSV에 내용이 없어요."); return; }
  const header = rows[0].map(h => h.replace(/^﻿/, "").trim());
  const keyOf = h => (COLS.find(c => c[1] === h || c[0] === h) || [])[0] || COL_ALIAS[h] || (/^action/i.test(h) ? "action" : undefined);
  const keys = header.map(keyOf);
  if (!keys.includes("name.ko") && !keys.includes("name.en") && !keys.includes("id")) { toast("양식이 달라요. '업로드 양식 받기'로 받은 파일을 써 주세요.", 4000); return; }
  const hasAction = keys.includes("action");
  try { const r = await fetchAll(() => sb.from("shop_sources").select("shop_id,web,fb").order("shop_id")); (r.data || []).forEach(x => BULK_SRC[x.shop_id] = x); } catch (e) {}
  const errs = [], jobs = { C: [], U: [], D: [] }; let skip = 0;
  const warns = [];   // 연락 칸이 열 수 없는 형식이면 알려 줘요 (올리는 것은 막지 않아요 · 복사만 되는 값으로 저장)
  const ctWarn = (ct, name, line) => { if (typeof UDCT === "undefined" || !ct) return; ["whatsapp", "zalo", "line", "instagram", "tiktok", "facebook", "web"].forEach(k => { const w = UDCT.check(k, ct[k]); if (w) warns.push(`${line}번째 줄 (${name}): ${w}`); }); };
  const seen = new Set();
  rows.slice(1).forEach((r, i) => {
    const line = i + 2, obj = {}; keys.forEach((k, j) => { if (k && (!isCt(k) || ctOK())) obj[k] = (r[j] ?? "").replace(/\r/g, ""); });
    const ctOf = o => Object.fromEntries(Object.keys(o).filter(isCt).map(k => [k.slice(3), String(o[k]).trim() === "-" ? "" : String(o[k]).trim()]).filter(([k, v]) => { if (k === "date" && v && !/^\d{4}-\d{2}-\d{2}$/.test(v)) { errs.push(`${line}번째 줄: 입점일 "${v}" 은(는) YYYY-MM-DD 모양이어야 해요 (예: 2026-12-20) — 이 칸은 건너뛰어요.`); return false; } return true; }));
    let act = String(obj.action || "").trim().toUpperCase().slice(0, 1);
    const id = slug(obj.id || ""), orig = id && shops.find(x => x.id === id);
    if (!hasAction) act = orig ? "U" : "C";   // 예전 양식
    if (!act) { skip++; return; }
    if (!"CUD".includes(act)) { errs.push(`${line}번째 줄: action "${obj.action}"은(는) C · U · D 중 하나여야 해요.`); return; }
    if (id && seen.has(id)) { errs.push(`${line}번째 줄: 아이디 "${id}"가 파일 안에서 겹쳐요.`); return; }
    if (act === "C") {
      if (orig) { errs.push(`${line}번째 줄: 아이디 "${id}"는 이미 있는 업체예요 — 고치려면 action을 U로 적어 주세요.`); return; }
      if (!utf8) Object.keys(obj).forEach(k => { if (/\.vi$/.test(k)) obj[k] = ""; });
      const s = rowToShop(obj, line, errs); if (!s) return;
      if (shops.some(x => x.id === s.id) || seen.has(s.id)) { errs.push(`${line}번째 줄 (${s.name.ko}): 자동으로 만든 아이디 "${s.id}"가 이미 있어요 — 아이디 칸에 다른 이름을 적어 주세요.`); return; }
      seen.add(s.id);
      const ct = Object.fromEntries(Object.entries(ctOf(obj)).filter(([, v]) => v));
      ctWarn(ct, s.name.ko, line);
      jobs.C.push({ s, pub: !/^(n|no|x|0|false|비공개)$/i.test((obj.published || "").trim()), web: (obj.web || "").trim(), fb: (obj.fb || "").trim(), ct, line });
      return;
    }
    if (!orig) { errs.push(`${line}번째 줄: 아이디 "${obj.id || ""}" 업체를 찾지 못했어요 (${act === "U" ? "고치기" : "숨기기"}는 아이디가 꼭 있어야 해요).`); return; }
    seen.add(id);
    if (act === "D") { jobs.D.push({ s: orig, line }); return; }
    // U: 지금 값과 다른 칸만 골라요 (빈칸 = 그대로 · '-' = 지우기)
    const cur = rowVals(orig), changed = [];
    const merged = { ...cur };
    Object.keys(obj).forEach(k => { if (["action", "id"].includes(k) || (!utf8 && /\.vi$/.test(k))) return; const v = String(obj[k]).trim(); if (!v || v === String(cur[k] ?? "").trim()) return;
      merged[k] = v === "-" ? "" : obj[k]; changed.push(k); });
    if (!changed.length) { skip++; return; }
    const tmp = rowToShop(merged, line, errs); if (!tmp) return;
    const n = clone(orig), fields = new Set();
    changed.forEach(k => { if (["published", "web", "fb"].includes(k) || isCt(k)) return; const f = COL_FIELD(k); fields.add(f); });
    fields.forEach(f => { if (f === "menu") { n.menu = bulkMenuMerge(orig.menu, tmp.menu); syncRep(n); } else if (tmp[f] === undefined || tmp[f] === "" && f !== "img" && f !== "map") delete n[f]; else n[f] = clone(tmp[f]); });
    if (fields.has("name")) n.name = { ...orig.name, ...tmp.name };
    ctWarn(Object.fromEntries(changed.filter(isCt).map(k => [k.slice(3), String(merged[k]).trim()])), orig.name.ko, line);
    jobs.U.push({ s: n, orig, changed, pub: changed.includes("published") ? !/^(n|no|x|0|false|비공개)?$/i.test(String(merged.published).trim()) : null,
      web: changed.includes("web") ? String(merged.web).trim() : null, fb: changed.includes("fb") ? String(merged.fb).trim() : null,
      ct: Object.fromEntries(changed.filter(isCt).map(k => [k.slice(3), String(merged[k]).trim()])), line });
  });
  const lab = k => ((COLS.find(c => c[0] === k) || [])[1] || k).replace(/\(.*\)$/, "");
  const ext = [...jobs.C, ...jobs.U].filter(j => j.s.img && isExtImg(j.s.img) && (!j.orig || j.orig.img !== j.s.img)).length;
  const li = (arr, f) => `<ul>${arr.slice(0, 15).map(f).join("")}${arr.length > 15 ? `<li>외 ${arr.length - 15}곳</li>` : ""}</ul>`;
  const total = jobs.C.length + jobs.U.length + jobs.D.length;
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal bulk-modal"><h2>업로드 미리보기 <small class="hint">${esc(file.name)}</small></h2>
    <div class="bulk-sum"><span class="c">생성 <b>${jobs.C.length}</b></span><span class="u">수정 <b>${jobs.U.length}</b></span><span class="d">숨김 <b>${jobs.D.length}</b></span><span>건너뜀 <b>${skip}</b></span><span class="e">오류 <b>${errs.length}</b></span></div>
    ${jobs.C.length ? `<b>C · 새로 만들기</b>${li(jobs.C, j => `<li>${esc(j.s.name.ko)} <small>(${esc(j.s.id)} · ${esc(cityName(j.s.city))} · ${esc(catName(j.s.cat))}${j.pub ? "" : " · 비공개"})</small></li>`)}` : ""}
    ${jobs.U.length ? `<b>U · 고치기</b> <span class="hint">바뀐 칸만 바꿔요 · 사진 · 가격표 · 후기 · 수수료는 그대로 · 🔒 연락처 칸은 관리자용 계약 정보에만</span>${li(jobs.U, j => `<li>${esc(j.orig.name.ko)} <small>— ${esc(j.changed.map(lab).join(", "))}</small></li>`)}` : ""}
    ${jobs.D.length ? `<b>D · 숨기기</b> <span class="hint">손님 화면에서만 안 보여요 (지우지 않아요 · 다시 보이게 하려면 U + 공개 Y)</span>${li(jobs.D, j => `<li>${esc(j.s.name.ko)} <small>(${esc(j.s.id)})</small></li>`)}` : ""}
    ${utf8 ? "" : `<p class="err-text">⚠️ 이 파일은 'CSV UTF-8'로 저장되지 않아 베트남어 글자가 깨졌을 수 있어요 → 베트남어 칸은 바꾸지 않았어요. 엑셀에서 <b>다른 이름으로 저장 → CSV UTF-8(쉼표로 분리)</b>로 저장해 주세요.</p>`}
    ${ext ? `<p class="hint">🖼 바깥 사이트 썸네일 <b>${ext}</b>장은 엉클데이 저장소로 옮겨 담아요 — <b>업체가 사진 사용을 허락한 것만</b> 올려 주세요.</p>` : ""}
    ${warns.length ? `<b style="color:#b45309">⚠ 열 수 없는 연락 칸 ${warns.length}곳</b> <span class="hint">올리는 것은 막지 않아요 · 값은 복사만 되는 상태로 저장돼요</span>${li(warns, w => `<li>${esc(w)}</li>`)}` : ""}
    ${errs.length ? `<b style="color:var(--danger)">확인이 필요한 줄</b><ul class="err-text">${errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul>` : ""}
    <div class="btns"><button class="btn" data-no>취소</button><button class="btn main" data-yes ${total ? "" : "disabled"}>${total}곳 적용</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const btn = d.querySelector("[data-yes]"); btn.disabled = true;
    const res = { C: 0, U: 0, D: 0, fail: [] }; let k = 0;
    const srcSave = async (id, web, fb) => { if (web == null && fb == null) return; const row = { shop_id: id, updated_at: new Date().toISOString() };
      if (web != null) row.web = web || null; if (fb != null) row.fb = fb || null; if (web) row.review = "todo";
      const r = await sb.from("shop_sources").upsert(row); if (r.error) throw r.error; };
    // 연락처는 계약 정보에만 (dbSaveShop 이 shop_private 로 저장해요)
    const ctSet = (id, ct) => { if (!ct || !Object.keys(ct).length) return; const pv = PRIV[id] || { commission_rate: 0, contract: {} };
      PRIV[id] = { ...pv, contract: { ...(pv.contract || {}), ...ct } }; };
    const img = async s => { if (s.img && isExtImg(s.img)) { try { s.img = await toOurImg(s.img, `shops/${s.id}`); } catch (e) { s.review = [...(s.review || []), "썸네일 주소에서 사진을 못 받아 비웠어요 — 업체 수정에서 다시 올려 주세요"]; s.img = ""; } } };
    let sort = Math.max(0, ...Object.values(META).map(m => m.sort || 0));
    for (const j of jobs.C) { btn.textContent = `저장 중… ${++k}/${total}`;
      try { await img(j.s); META[j.s.id] = { published: j.pub, sort: ++sort }; ctSet(j.s.id, j.ct); await dbSaveShop(j.s); shops.push(j.s); await srcSave(j.s.id, j.web || null, j.fb || null); res.C++; }
      catch (e) { delete META[j.s.id]; if (j.ct && Object.keys(j.ct).length) delete PRIV[j.s.id]; res.fail.push(`${j.line}번째 줄 ${j.s.name.ko}: ${e.message || e}`); } }
    for (const j of jobs.U) { btn.textContent = `저장 중… ${++k}/${total}`;
      try { if (j.s.img !== j.orig.img) await img(j.s); if (j.pub != null) META[j.s.id] = { ...(META[j.s.id] || {}), published: j.pub };
        const before = clone(PRIV[j.s.id] || null); ctSet(j.s.id, j.ct);
        try { await dbSaveShop(j.s); } catch (e) { if (before) PRIV[j.s.id] = before; else delete PRIV[j.s.id]; throw e; } shops[shops.findIndex(x => x.id === j.s.id)] = j.s; await srcSave(j.s.id, j.web, j.fb); res.U++; }
      catch (e) { res.fail.push(`${j.line}번째 줄 ${j.orig.name.ko}: ${e.message || e}`); } }
    for (const j of jobs.D) { btn.textContent = `저장 중… ${++k}/${total}`;
      try { META[j.s.id] = { ...(META[j.s.id] || {}), published: false }; await dbSaveShop(j.s); res.D++; }
      catch (e) { res.fail.push(`${j.line}번째 줄 ${j.s.name.ko}: ${e.message || e}`); } }
    await bulkLog({ at: new Date().toISOString(), by: (typeof ME !== "undefined" && ME.email) || "", file: file.name, c: res.C, u: res.U, d: res.D, skip, err: errs.length + res.fail.length, errs: errs.concat(res.fail).slice(0, 30) });
    d.remove(); drawList();
    toast(`생성 ${res.C} · 수정 ${res.U} · 숨김 ${res.D}${res.fail.length ? ` · 실패 ${res.fail.length} ('업로드 기록'에서 확인)` : ""} ✅`, 6000);
  };
}
// 📋 업로드 기록 (캐시바이 '작업 상태'처럼) — 최근 30번
async function bulkLog(job) {
  try { const r = await sb.from("settings").select("value").eq("key", "shop_bulk_jobs").maybeSingle();
    const list = [job].concat((r.data && r.data.value) || []).slice(0, 30);
    await sb.from("settings").upsert({ key: "shop_bulk_jobs", value: list }); } catch (e) { console.warn(e); }
}
async function bulkHistory() {
  let list = []; try { const r = await sb.from("settings").select("value").eq("key", "shop_bulk_jobs").maybeSingle(); list = (r.data && r.data.value) || []; } catch (e) {}
  const d = document.createElement("div"); d.className = "overlay center";
  d.innerHTML = `<div class="modal bulk-modal"><h2>🗂 업로드 기록 <small class="hint">최근 30번</small></h2>
    ${list.length ? `<div class="bulk-hist">${list.map(j => `<div class="bh-row"><div><b>${esc(new Date(j.at).toLocaleString("ko-KR"))}</b><small>${esc(j.file || "")} · ${esc(j.by || "")}</small></div>
      <div class="bulk-sum sm"><span class="c">생성 <b>${j.c}</b></span><span class="u">수정 <b>${j.u}</b></span><span class="d">숨김 <b>${j.d}</b></span><span>건너뜀 <b>${j.skip}</b></span><span class="e">오류 <b>${j.err}</b></span></div>
      ${(j.errs || []).length ? `<details><summary>오류 내용</summary><ul class="err-text">${j.errs.map(e => `<li>${esc(e)}</li>`).join("")}</ul></details>` : ""}</div>`).join("")}</div>` : `<p class="hint">아직 업로드한 기록이 없어요.</p>`}
    <div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
  document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove();
}

async function saveFile(name, text) {
  try {
    const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob([text], { type: "text/csv" }));
    a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  } catch (e) { toast("이 화면에서는 파일을 받을 수 없어요."); }
}

/* ===== 업체 탭 시작 ===== */
function initShops() {
  fillFilters(); drawList();
  $("addBtn").onclick = () => openEditor(null);
  $("catImgBtn").onclick = openCatImgs;
  $("ctTplBtn").onclick = () => udEnsure("shopsx").then(() => openContractTpl()).catch(() => {});
  $("csvBtn").onclick = () => $("csvFile").click();
  $("csvFile").onchange = () => { const f = $("csvFile").files[0]; if (f) importCSV(f); $("csvFile").value = ""; };
  $("tplBtn").onclick = () => { const ex = { ...blankShop(), id: "sample-spa", name: { ko: "샘플 스파", en: "Sample Spa", vi: "Sample Spa" }, tags: [{ ko: "한국어 가능", en: "Korean OK" }, { ko: "픽업", en: "Pickup" }],
      desc: { ko: "소개글을 적어요", en: "Description" }, address: { ko: "다낭 ○○거리 12", en: "12 ○○ St, Da Nang" }, img: "https://업체가-허락한-사진-주소.jpg",
      open: "10:00", close: "22:00", closed: [0], staffLangs: ["ko", "en"], cat: "massage", city: "danang",
      menu: [{ sec: { ko: "마사지" }, name: { ko: "전신 마사지", en: "Full body massage", vi: "Massage toàn thân" }, min: 60, price: 450000 }, { sec: { ko: "마사지" }, name: { ko: "발 마사지", en: "Foot massage", vi: "Massage chân" }, min: 45, price: 300000, desc: { ko: "족욕 포함" } }] };
    const v = rowVals(ex); v.action = "C"; v.web = "https://업체-홈페이지-또는-참고-페이지"; v.published = "Y";
    const u = Object.fromEntries(COLS.map(([k]) => [k, ""])); u.action = "U"; u.id = "sample-spa"; u.open = "09:00"; u["desc.ko"] = "← 바꿀 칸만 적어요 · 지우려면 - 하나";
    const dd = Object.fromEntries(COLS.map(([k]) => [k, ""])); dd.action = "D"; dd.id = "sample-spa";
    saveFile("엉클데이_업체등록양식.csv", csvText([v, u, dd].map(x => COLS.map(([k]) => csvCell(x[k])).join(",")))); };
  if (typeof GMAPS !== "undefined" && GMAPS.key) { $("gpBulk").hidden = false; $("gpBulk").onclick = gplaceBulk; }
  $("expBtn").onclick = async () => { try { await ensureShopsFull(); } catch (e) { return dbErr(e, "업체 불러오기"); } try { const r = await fetchAll(() => sb.from("shop_sources").select("shop_id,web,fb").order("shop_id")); (r.data || []).forEach(x => BULK_SRC[x.shop_id] = x); } catch (e) {}
    saveFile(`엉클데이_업체목록_${new Date().toISOString().slice(0, 10)}.csv`, csvText(shops.map(toRow))); };
  $("bulkLogBtn").onclick = bulkHistory;
  $("altBtn").onclick = () => udEnsure("alt").then(() => window.openAltShops()).catch(() => {});
  if (ctOK()) { $("ffBtn").hidden = false; $("ffBtn").onclick = () => udEnsure("featfill").then(() => window.openFeatFill()).catch(() => {});
    $("chmigBtn").hidden = false; $("chmigBtn").onclick = () => udEnsure("chmig").then(() => window.openChmig()).catch(() => {}); }
  notice("info", `<details class="grow"><summary style="cursor:pointer"><b>엑셀(CSV) 일괄 등록 쓰는 법 — 캐시바이 상품 업로드와 같은 방식</b></summary><ul style="margin:8px 0 0;padding-left:18px">
    <li>맨 앞 <b>action</b> 칸: <code>C</code> 새로 만들기 · <code>U</code> 고치기 · <code>D</code> 숨기기 · <b>비우면 그 줄은 건너뛰어요</b></li>
    <li><b>아이디</b>: U · D는 꼭 필요해요 · C는 비우면 영어 이름으로 자동으로 만들어요</li>
    <li><b>U(고치기)는 바뀐 칸만</b> 바꿔요 — 빈칸은 그대로 두고, 지우려면 칸에 <code>-</code> 하나만 적어요 (캐시바이처럼 빈칸이 지워지지 않아요)</li>
    <li><b>D(숨기기)</b>는 지우지 않고 손님 화면에서만 숨겨요 — 예약 · 후기 기록이 남아야 해서요 · 다시 보이게 하려면 U + 공개 <code>Y</code></li>
    <li>편한 순서: <b>⬇ 전체 목록 내보내기</b> → 고칠 줄에만 action 적기 → 엑셀에서 <b>다른 이름으로 저장 → CSV UTF-8(쉼표로 분리)</b> → 📤 업로드 (그냥 CSV로 저장하면 베트남어가 깨져요)</li>
    <li><b>홈페이지·참고링크</b>를 적으면 검수 목록에 올라가서 '정보 가져오기'로 메뉴 · 시간을 모을 수 있어요</li>
    <li><b>썸네일</b>은 바깥 사진 주소를 적으면 엉클데이 저장소로 옮겨 담아요 — 업체가 허락한 사진만 · 구글 지도 사진은 못 써요</li>
    <li>메뉴: <code>마사지 | 전신 마사지 | Full body | Massage toàn thân | 60 | 450000 | 설명</code> (카테고리 | 한국어 | 영어 | 베트남어 | 분 | 가격 | 설명, 메뉴끼리는 <code>;</code>) · 카테고리는 <code>이발관 > 귀청소 서비스</code>처럼 상위 > 하위</li>
    <li>카테고리·지역은 한국어 이름 그대로 (예: <code>마사지</code>, <code>다낭</code>) · 태그는 쉼표 · 휴무요일 <code>일,토</code> · 응대언어 <code>한국어,영어</code></li>
    <li>🔒 <b>(관리자만) 연락처 칸</b>(담당자 · 전화·왓츠앱 · 잘로 · 카톡·기타메신저 · 이메일)은 계약 정보에만 저장돼요 — 손님 화면과 업체 공개 정보에는 안 나가요 · 현장 영업 계정에서는 비어 보이고 바뀌지 않아요</li>
    <li>가격표 사진 · 상세 사진 · 수수료율은 업로드 후 각 업체 '수정'에서 넣어요 · 결과는 🗂 업로드 기록에 남아요</li></ul></details>`, "nHelp", "shopNotices");
}

/* ===== 구글 장소 찾기 (ID만 받는 검색 — 구글 무료·무제한) ===== */
async function gplaceSearch(q) {
  try {
    const r = await fetch("https://places.googleapis.com/v1/places:searchText", { method: "POST",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": GMAPS.key, "X-Goog-FieldMask": "places.id" },
      body: JSON.stringify({ textQuery: q, languageCode: "vi" }) });
    if (!r.ok) { const e = await r.json().catch(() => ({})); toast("구글 검색 오류: " + ((e.error && e.error.message) || r.status), 6000); return []; }
    const j = await r.json(); return (j.places || []).map(p => p.id);
  } catch (e) { toast("구글에 연결하지 못했어요"); return []; }
}
async function gplaceBulk() {
  const list = shops.filter(s => !s.gplace);
  if (!list.length) { toast("모든 업체가 이미 연결돼 있어요"); return; }
  confirmBox(`구글 지도 연결이 안 된 업체 ${list.length}곳을 자동으로 찾아 연결할까요?`, async () => {
    let ok = 0, miss = [];
    toast(`${list.length}곳 찾는 중… 잠시만요`, 4000);
    for (const s of list) {
      const city = cityOf(s.city) ? cityOf(s.city).name.en : "";
      const q = [s.name.vi || s.name.en || s.name.ko, (s.address && (s.address.vi || s.address.en)) || city].filter(Boolean).join(", ");
      const ids = await gplaceSearch(q);
      if (!ids.length) { miss.push(s.name.ko); continue; }
      const n = clone(s); n.gplace = ids[0];
      n.review = [...(n.review || []).filter(x => !/구글 지도 연결/.test(x)), "구글 지도 자동 연결 — 맞는 업체인지 '위치·영업'에서 지도로 확인해 주세요."];
      try { await dbSaveShop(n); shops[shops.indexOf(s)] = n; ok++; } catch (e) { miss.push(s.name.ko); }
    }
    drawList();
    toast(`${ok}곳 연결했어요${miss.length ? ` · 못 찾은 곳 ${miss.length}곳: ${miss.slice(0, 5).join(", ")}${miss.length > 5 ? " …" : ""}` : ""}`, 8000);
  }, "이름과 주소로 검색해서 첫 번째 결과를 연결해요. 이 검색은 구글 무료(무제한)예요. 잘못 연결된 곳이 있을 수 있으니 업체마다 '확인 필요' 메모를 남겨 둘게요.", "자동 연결", false);
}

// 🎁 업체 편집: 할인 이벤트 (universe39) — 사장님 페이지에서도 바꿀 수 있어요. 저장하면 바로 손님 화면에 보여요
//  { id, on, kind: pct|amt|text, v, menus: [메뉴 번호…] (비면 전 메뉴), from, to, t: {vi, ko, en} }
function shopPmDraw(s) {
  const el = $("pmEdit"); if (!el) return;
  const list = s.promos = (s.promos || []).slice(0, 10), menu = s.menu || [], today = vnToday();
  const live = p => p.on !== false && (!p.from || today >= p.from) && (!p.to || today <= p.to);
  const need = list.some(p => !(p.t && p.t.ko && p.t.en) && (p.t && (p.t.vi || p.t.ko || p.t.en)));
  const rk = list.filter(pmRisky).length;
  el.innerHTML = `<details ${list.length && (need || rk) ? "open" : ""}><summary><b>🎁 할인 이벤트</b> <span class="hint">${list.length ? `${list.length}개 · 진행 중 ${list.filter(live).length}개` : "없음"}${rk ? ` · <b class='err-text'>⚠ 확인 필요 ${rk}개</b>` : ""}${need ? " · <b class='err-text'>번역 필요</b>" : ""}</span></summary>
    <p class="hint">시술별 할인 · 개업 기념 할인처럼 가게마다 다른 이벤트를 넣어요. <b>저장하면 바로</b> 손님 화면 (목록 배지 · 가게 메뉴 할인가)에 보이고, 예약하면 그 날짜 · 메뉴에 맞는 가장 큰 할인이 예약에 기록돼요. 사장님이 사장님 페이지에서 직접 바꿀 수도 있어요.</p>
    ${list.map((p, i) => { const all = !(p.menus && p.menus.length) && !p._pick; return `<div class="sv-c pm-a" style="display:block;border:1px solid var(--line);border-radius:10px;padding:8px;margin:6px 0">
      <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><label class="sv-r" style="margin:0"><input type="checkbox" data-pon="${i}" ${p.on === false ? "" : "checked"}> 켜기</label>
        <span class="hint">${live(p) ? "🟢 지금 보여요" : p.on === false ? "꺼짐" : p.to && p.to < today ? "기간 끝남" : "시작 전"}</span><span style="flex:1"></span><button class="btn sm" type="button" data-px="${i}">✕ 삭제</button></div>
      ${pmRisky(p) ? `<div class="pm-warn">⚠️ <b>재방문 · 첫 방문 · 리뷰</b>는 예약할 때 확인할 수 없어서, 지금처럼 '% 할인 · 조건 없음'이면 <b>모든 예약에 ${p.kind === "pct" ? p.v + "%" : "할인"}가 붙어요.</b> <button class="btn sm main" type="button" data-ptext="${i}">문구 이벤트로 바꾸기</button></div>` : ""}
      <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:4px;margin:6px 0">${["vi", "ko", "en"].map(l => `<input data-pt="${i}" data-l="${l}" placeholder="이름 ${l.toUpperCase()}${l === "vi" ? " (예: Khai trương 3 năm)" : l === "ko" ? " (예: 개업 3주년)" : ""}" value="${esc((p.t || {})[l] || "")}" maxlength="80">`).join("")}</div>
      <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
        <select data-pk="${i}"><option value="pct" ${p.kind !== "amt" && p.kind !== "text" ? "selected" : ""}>% 할인</option><option value="amt" ${p.kind === "amt" ? "selected" : ""}>금액 할인 (₫)</option><option value="text" ${p.kind === "text" ? "selected" : ""}>문구만 (예: 서비스 증정)</option></select>
        ${p.kind === "text" ? "" : `<input data-pv="${i}" inputmode="numeric" style="width:110px" placeholder="${p.kind === "amt" ? "금액 입력" : "% 입력"}" value="${p.v || ""}" class="${p.v > 0 ? "" : "pv-empty"}">${p.kind === "amt" ? "₫" : "%"}`}
        <span class="hint">조건</span><select data-ppl="${i}" title="최소 인원"><option value="">인원 상관없음</option>${[2, 3, 4, 5, 6, 7, 8, 10].map(n => `<option value="${n}" ${+p.ppl === n ? "selected" : ""}>${n}인 이상</option>`).join("")}</select>
        <input type="time" data-ptf="${i}" value="${esc(p.tf || "")}" title="예약 시작 시간대 (부터)" style="width:110px"><span>~</span><input type="time" data-ptt="${i}" value="${esc(p.tt || "")}" title="예약 시작 시간대 (까지 · 이 시간 전)" style="width:110px"><span class="hint">(시간대 · 비우면 하루 종일)</span>
        <span style="flex-basis:100%;height:0"></span>
        <span class="hint">기간</span><input type="date" data-pf="${i}" value="${esc(p.from || "")}"><span>~</span><input type="date" data-pe="${i}" value="${esc(p.to || "")}"><span class="hint">(비우면 제한 없음)</span></div>
      <label class="sv-r"><input type="checkbox" data-pall="${i}" ${all ? "checked" : ""}> 전 메뉴</label>
      ${all ? "" : shopSecChips(menu, p.menus || [], "data-psec", i)}
      ${all ? "" : shopMenuGroups(menu).map(g => `<label class="sv-r" style="padding-left:18px"><input type="checkbox" data-pm="${i}" data-k="${g.ks.join(",")}" ${g.ks.every(k => (p.menus || []).includes(k)) ? "checked" : ""}> ${esc(g.n || "메뉴 " + (g.ks[0] + 1))}${g.ks.length > 1 ? ` · ${g.ks.map(k => (menu[k].min || "?") + "분").join(" · ")}` : menu[g.ks[0]].price ? " · ₫" + menu[g.ks[0]].price.toLocaleString("en-US") : ""}</label>`).join("")}
    </div>`; }).join("")}
    ${list.length < 10 ? `<button class="btn sm" type="button" data-padd>+ 이벤트 더하기</button>` : ""}
    <p class="hint">이름은 베트남어 · 한국어 · 영어를 채워 주세요 (손님 언어에 맞춰 보여요 — 비어 있으면 '전 메뉴 20% 할인'처럼 자동 문구가 나와요). 바꾼 뒤 위쪽 <b>저장</b>을 눌러야 반영돼요.</p></details>`;
  const redraw = () => { shopPmDraw(s); el.querySelector("details").open = true; };
  const num = v => +String(v).replace(/[^0-9.]/g, "") || 0;
  el.querySelectorAll("[data-pon]").forEach(x => x.onchange = () => { list[+x.dataset.pon].on = x.checked; });
  el.querySelectorAll("[data-pt]").forEach(x => x.oninput = () => { const p = list[+x.dataset.pt]; p.t = { ...(p.t || {}), [x.dataset.l]: x.value.trim() }; if (!p.t[x.dataset.l]) delete p.t[x.dataset.l]; });
  el.querySelectorAll("[data-pk]").forEach(x => x.onchange = () => { const p = list[+x.dataset.pk]; p.kind = x.value; if (p.kind === "text") delete p.v; else if (p.kind === "pct" && p.v > 90) p.v = 0; redraw(); });
  el.querySelectorAll("[data-pv]").forEach(x => x.oninput = () => { const p = list[+x.dataset.pv]; p.v = p.kind === "pct" ? Math.min(90, num(x.value)) : num(x.value); x.classList.toggle("pv-empty", !(p.v > 0)); });
  el.querySelectorAll("[data-ppl]").forEach(x => x.onchange = () => { const p = list[+x.dataset.ppl]; if (+x.value > 1) p.ppl = +x.value; else delete p.ppl; });
  el.querySelectorAll("[data-ptf],[data-ptt]").forEach(x => x.onchange = () => { const p = list[+(x.dataset.ptf ?? x.dataset.ptt)], k = x.dataset.ptf !== undefined ? "tf" : "tt"; if (x.value) p[k] = x.value; else delete p[k]; });
  el.querySelectorAll("[data-pf]").forEach(x => x.onchange = () => { const p = list[+x.dataset.pf]; if (x.value) p.from = x.value; else delete p.from; });
  el.querySelectorAll("[data-pe]").forEach(x => x.onchange = () => { const p = list[+x.dataset.pe]; if (x.value) p.to = x.value; else delete p.to; });
  el.querySelectorAll("[data-pall]").forEach(x => x.onchange = () => { const p = list[+x.dataset.pall]; if (x.checked) { p.menus = []; delete p._pick; } else p._pick = true; redraw(); });
  el.querySelectorAll("[data-pm]").forEach(x => x.onchange = () => { const p = list[+x.dataset.pm], ks = x.dataset.k.split(",").map(Number), ms = new Set(p.menus || []); ks.forEach(k => x.checked ? ms.add(k) : ms.delete(k)); p.menus = [...ms].sort((a, b) => a - b); redraw(); });
  el.querySelectorAll("[data-psec]").forEach(b => b.onclick = () => { const p = list[+b.dataset.psec], ks = b.dataset.ks.split(",").map(Number), ms = new Set(p.menus || []), on = ks.every(k => ms.has(k));
    ks.forEach(k => on ? ms.delete(k) : ms.add(k)); p.menus = [...ms].sort((a, b) => a - b); redraw(); });
  el.querySelectorAll("[data-ptext]").forEach(b => b.onclick = () => { pmToText(list[+b.dataset.ptext]); redraw(); toast("문구 이벤트로 바꿨어요 · 위쪽 [저장]을 눌러야 반영돼요", 4000); });
  el.querySelectorAll("[data-px]").forEach(x => x.onclick = () => { list.splice(+x.dataset.px, 1); redraw(); });
  const add = el.querySelector("[data-padd]"); if (add) add.onclick = () => { list.push({ id: "p" + Date.now().toString(36), on: true, kind: "pct", v: 0, menus: [], t: {} }); redraw(); };
}

// 📋 업체 편집: 방문 전 질문 (손님이 예약 확정 후 답해요) — 사장님 페이지에서도 바꿀 수 있어요. 가게가 더한 질문은 여기서 한국어 · 영어를 채워 주세요
function shopSvDraw(s) {
  const el = $("svEdit"); if (!el || typeof SURVEY_TPL === "undefined") return;
  const sv = s.survey || {}, off = sv.off || [], cu = sv.custom || [];
  if (sv.req === undefined && ["derma", "surgery", "skin"].includes(s.cat)) sv.req = true;   // 피부 · 의료 가게는 기본으로 꼭 작성 (universe45)
  const base = (SURVEY_TPL[s.cat] || SURVEY_TPL.package).concat(["note"]).filter((x, i, a) => a.indexOf(x) === i);
  el.innerHTML = `<details ${cu.some(c => !(c.q && c.q.ko && c.q.en)) ? "open" : ""}><summary><b>📋 방문 전 질문</b> <span class="hint">${sv.on === false ? "꺼짐" : "켜짐"}${sv.req ? " · 꼭 작성" : ""} · 질문 ${surveyQs(s).length}개${cu.some(c => !(c.q && c.q.ko && c.q.en)) ? " · <b class='err-text'>번역 필요</b>" : ""}</span></summary>
    <p class="hint">예약이 확정되면 손님이 예약확인증에서 답해요 (건강 정보라 동의 필수 · 방문 30일 뒤 자동 삭제). 답은 이 가게 사장님 페이지와 관리자 예약 상세에서만 보여요.</p>
    <label class="sv-r"><input type="checkbox" data-svk="on" ${sv.on === false ? "" : "checked"}> 질문 받기</label>
    <label class="sv-r"><input type="checkbox" data-svk="req" ${sv.req ? "checked" : ""}> 방문 전에 꼭 작성 (가게 요청)</label>
    <p class="hint" style="margin:8px 0 2px">기본 질문 (업종: ${esc(s.cat || "-")})</p>
    ${base.map(id => `<label class="sv-r"><input type="checkbox" data-svb="${id}" ${off.includes(id) ? "" : "checked"}> ${esc(SURVEY_Q[id].q.ko)}</label>`).join("")}
    <p class="hint" style="margin:8px 0 2px">가게가 더한 질문 — 베트남어 · 한국어 · 영어</p>
    ${cu.map((c, i) => `<div class="sv-c">${["vi", "ko", "en"].map(l => `<input data-svc="${i}" data-l="${l}" placeholder="${l.toUpperCase()}" value="${esc((c.q || {})[l] || "")}" maxlength="300">`).join("")}
      <select data-svt="${i}"><option value="yn" ${c.type === "yn" ? "selected" : ""}>예/아니요</option><option value="text" ${c.type !== "yn" ? "selected" : ""}>직접 쓰기</option></select><button class="btn sm" type="button" data-svx="${i}">✕</button></div>`).join("")}
    ${cu.length < 10 ? `<button class="btn sm" type="button" data-svadd>+ 질문 더하기</button>` : ""}
    <p class="hint">바꾼 뒤 위쪽 <b>저장</b>을 눌러야 반영돼요.</p></details>`;
  const set = () => { s.survey = { on: sv.on !== false, req: !!sv.req, off, custom: cu }; };
  el.querySelectorAll("[data-svk]").forEach(x => x.onchange = () => { sv[x.dataset.svk] = x.checked; set(); });
  el.querySelectorAll("[data-svb]").forEach(x => x.onchange = () => { const i = off.indexOf(x.dataset.svb); if (x.checked && i >= 0) off.splice(i, 1); if (!x.checked && i < 0) off.push(x.dataset.svb); set(); });
  el.querySelectorAll("[data-svc]").forEach(x => x.oninput = () => { const c = cu[+x.dataset.svc]; c.q = { ...(c.q || {}), [x.dataset.l]: x.value.trim() }; set(); });
  el.querySelectorAll("[data-svt]").forEach(x => x.onchange = () => { cu[+x.dataset.svt].type = x.value; set(); });
  el.querySelectorAll("[data-svx]").forEach(x => x.onclick = () => { cu.splice(+x.dataset.svx, 1); set(); shopSvDraw(s); });
  const add = el.querySelector("[data-svadd]"); if (add) add.onclick = () => { cu.push({ id: "c" + Date.now().toString(36), type: "yn", q: {} }); set(); shopSvDraw(s); el.querySelector("details").open = true; };
}

// 이름이 같은 메뉴(시간만 다른 것)를 묶어요 → [{ n, ks: [메뉴 번호…] }]
function shopMenuGroups(menu) {
  const out = []; (menu || []).forEach((m, k) => { const n = (m.name && (m.name.ko || m.name.vi || m.name.en)) || ""; let g = out.find(x => x.n === n && n); if (!g) out.push(g = { n, ks: [] }); g.ks.push(k); }); return out;
}
// ➕ 업체 편집: 추가 요금 (관리사 팁 등) — 할인 없이 가게에서 함께 내는 돈. 손님 화면 메뉴 · 예약 폼에 '+ 관리사 팁 ₫50,000'으로 보여요 (엉클데이 정산 금액에는 안 들어가요)
//  { id, t: {vi, ko, en}, amt, mins: { "60": 50000 … }, menus: [메뉴 번호…] (비면 전 메뉴) }
function shopExDraw(s) {
  const el = $("exEdit"); if (!el) return;
  const list = s.extras = (s.extras || []).slice(0, 5), menu = s.menu || [], groups = shopMenuGroups(menu);
  const durs = [...new Set(menu.map(m => +m.min || 0).filter(Boolean))].sort((a, b) => a - b);
  el.innerHTML = `<details ${list.length ? "open" : ""}><summary><b>➕ 추가 요금 (관리사 팁 등)</b> <span class="hint">${list.length ? list.map(e => esc((e.t && e.t.ko) || "이름 없음")).join(" · ") : "없음"}</span></summary>
    <p class="hint">할인이 <b>적용되지 않고</b> 손님이 가게에서 함께 내는 돈이에요. 손님 화면 메뉴 가격 밑에 '+ 관리사 팁 ₫50,000'으로 나오고, 예약 폼에 '가게에서 낼 금액 = 할인가 + 팁'이 보여요. 엉클데이 정산(수수료) 금액에는 들어가지 않아요.</p>
    ${list.map((e, i) => { const all = !(e.menus && e.menus.length) && !e._pick, byMin = !!e.mins; return `<div class="sv-c" style="display:block;border:1px solid var(--line);border-radius:10px;padding:8px;margin:6px 0">
      <div style="display:grid;grid-template-columns:repeat(3,1fr) auto;gap:4px;margin-bottom:6px">${["ko", "en", "vi"].map(l => `<input data-xt="${i}" data-l="${l}" placeholder="이름 ${l.toUpperCase()}${l === "ko" ? " (예: 관리사 팁)" : l === "en" ? " (Therapist tip)" : " (Tiền tip KTV)"}" value="${esc((e.t && e.t[l]) || "")}">`).join("")}<button class="btn sm" type="button" data-xx="${i}">✕ 삭제</button></div>
      <div style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;margin-bottom:6px"><label class="sv-r" style="margin:0"><input type="radio" name="xm${i}" data-xm="${i}" value="all" ${byMin ? "" : "checked"}> 모든 메뉴 같은 금액</label><label class="sv-r" style="margin:0"><input type="radio" name="xm${i}" data-xm="${i}" value="min" ${byMin ? "checked" : ""}> 시간별 금액</label></div>
      ${byMin ? `<div style="display:flex;gap:10px;flex-wrap:wrap">${(durs.length ? durs : [60, 90, 120]).map(d => `<label class="sv-r" style="margin:0">${d}분 <input data-xd="${i}" data-m="${d}" inputmode="numeric" style="width:100px" placeholder="0" value="${(e.mins && e.mins[d]) || ""}">₫</label>`).join("")}</div>`
        : `<label class="sv-r" style="margin:0">금액 <input data-xa="${i}" inputmode="numeric" style="width:110px" placeholder="50000" value="${e.amt || ""}">₫</label>`}
      <label class="sv-r"><input type="checkbox" data-xall="${i}" ${all ? "checked" : ""}> 전 메뉴</label>
      ${all ? "" : shopSecChips(menu, e.menus || [], "data-xsec", i)}
      ${all ? "" : groups.map(g => `<label class="sv-r" style="padding-left:18px"><input type="checkbox" data-xk="${i}" data-k="${g.ks.join(",")}" ${g.ks.every(k => (e.menus || []).includes(k)) ? "checked" : ""}> ${esc(g.n || "메뉴 " + (g.ks[0] + 1))}${g.ks.length > 1 ? ` · ${g.ks.length}개 시간` : ""}</label>`).join("")}
    </div>`; }).join("")}
    ${list.length < 5 ? `<button class="btn sm" type="button" data-xtip>+ 관리사 팁 (시간별)</button> <button class="btn sm" type="button" data-xadd>+ 다른 추가 요금</button>` : ""}
    <p class="hint">바꾼 뒤 위쪽 <b>저장</b>을 눌러야 반영돼요.</p></details>`;
  const redraw = () => { shopExDraw(s); el.querySelector("details").open = true; };
  const num = v => +String(v).replace(/[^0-9]/g, "") || 0;
  el.querySelectorAll("[data-xt]").forEach(x => x.oninput = () => { const e = list[+x.dataset.xt]; e.t = { ...(e.t || {}), [x.dataset.l]: x.value.trim() }; });
  el.querySelectorAll("[data-xm]").forEach(x => x.onchange = () => { const e = list[+x.dataset.xm]; if (x.value === "min") { e.mins = e.mins || {}; delete e.amt; } else { delete e.mins; } redraw(); });
  el.querySelectorAll("[data-xd]").forEach(x => x.oninput = () => { const e = list[+x.dataset.xd]; e.mins = { ...(e.mins || {}), [x.dataset.m]: num(x.value) }; });
  el.querySelectorAll("[data-xa]").forEach(x => x.oninput = () => { list[+x.dataset.xa].amt = num(x.value); });
  el.querySelectorAll("[data-xall]").forEach(x => x.onchange = () => { const e = list[+x.dataset.xall]; if (x.checked) { e.menus = []; delete e._pick; } else e._pick = true; redraw(); });
  el.querySelectorAll("[data-xk]").forEach(x => x.onchange = () => { const e = list[+x.dataset.xk], ks = x.dataset.k.split(",").map(Number), ms = new Set(e.menus || []); ks.forEach(k => x.checked ? ms.add(k) : ms.delete(k)); e.menus = [...ms].sort((a, b) => a - b); });
  el.querySelectorAll("[data-xsec]").forEach(b => b.onclick = () => { const e = list[+b.dataset.xsec], ks = b.dataset.ks.split(",").map(Number), ms = new Set(e.menus || []), on = ks.every(k => ms.has(k));
    ks.forEach(k => on ? ms.delete(k) : ms.add(k)); e.menus = [...ms].sort((a, b) => a - b); redraw(); });
  el.querySelectorAll("[data-xx]").forEach(x => x.onclick = () => { list.splice(+x.dataset.xx, 1); redraw(); });
  const tip = el.querySelector("[data-xtip]"); if (tip) tip.onclick = () => { list.push({ id: "x" + Date.now().toString(36), t: { ko: "관리사 팁", en: "Therapist tip", vi: "Tiền tip KTV" }, mins: {}, menus: [] }); redraw(); };
  const add = el.querySelector("[data-xadd]"); if (add) add.onclick = () => { list.push({ id: "x" + Date.now().toString(36), t: {}, amt: 0, menus: [] }); redraw(); };
}

// 📂 할인 이벤트 · 추가 요금의 적용 메뉴를 분류로 한 번에 고르기 (대분류 '네일' · 소분류 '네일 > 여성')
function shopSecPick(menu) {
  const top = x => String(x).split(/\s*>\s*/)[0].trim(), out = [], seen = {};
  menu.forEach((m, k) => { const sc = m.sec && m.sec.ko ? String(m.sec.ko).replace(/\s*>\s*/g, " > ").trim() : ""; if (!sc) return;
    [top(sc), sc].forEach(key => { if (!seen[key]) out.push(seen[key] = { key, ks: [] }); if (!seen[key].ks.includes(k)) seen[key].ks.push(k); }); });
  return out;
}
const shopSecChips = (menu, sel, attr, i) => { const ps = shopSecPick(menu); if (!ps.length) return "";
  return `<div class="pm-secs"><span class="hint">📂 분류로 고르기</span>${ps.map(p => { const on = p.ks.every(k => sel.includes(k)); return `<button type="button" class="${on ? "on" : ""} ${p.key.includes(">") ? "sub" : ""}" ${attr}="${i}" data-ks="${p.ks.join(",")}">${on ? "✓ " : ""}${esc(p.key)} <i>${p.ks.length}</i></button>`; }).join("")}</div>`; };

// 재방문 · 첫 방문 · 리뷰처럼 예약할 때 확인할 수 없는 조건인데 '% · 금액 할인 · 조건 없음'인 이벤트
const PM_CHK = /재방문|다시\s*방문|첫\s*방문|처음\s*방문|신규|리뷰|후기|review|revisit|return|first[\s-]*(time|visit)|2nd|second\s*visit|quay lại|lần đầu|đánh giá/i;
const pmRisky = p => p.kind !== "text" && p.on !== false && !(+p.ppl > 1) && !p.tf && PM_CHK.test(Object.values(p.t || {}).join(" "));
function pmToText(p) {   // 문구 이벤트로: 이름 뒤에 할인율을 붙이고 예약 금액엔 안 들어가게
  const tag = p.kind === "pct" ? `${p.v}%` : `₫${Number(p.v || 0).toLocaleString("en-US")}`;
  p.t = Object.fromEntries(Object.entries(p.t || {}).map(([l, v]) => [l, String(v).includes(tag) || /\d+\s*%/.test(v) ? v : `${v} ${tag}`]));
  p.kind = "text"; delete p.v;
}

// 🎨 메뉴 분류마다 색 (업체 정보 검수와 같은 색 순서) — 분류 칩 · 메뉴 칸 왼쪽 띠
const SHOP_SECPAL = ["#0ea5e9", "#f97316", "#16a34a", "#a855f7", "#e11d48", "#ca8a04", "#0d9488", "#6366f1"];
let SHOP_SECM = new Map();
function shopSecStyle(sec) {
  sec = String(sec || "").trim(); if (!sec) return "";
  if (!SHOP_SECM.has(sec)) SHOP_SECM.set(sec, SHOP_SECPAL[SHOP_SECM.size % SHOP_SECPAL.length]);
  const c = SHOP_SECM.get(sec); return `--sc:${c};--sb:color-mix(in srgb, ${c} 16%, #fff);--sf:color-mix(in srgb, ${c} 70%, #000)`;
}

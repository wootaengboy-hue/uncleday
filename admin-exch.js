/* 💱 환전소 (관리자 전용 · universe212)
   - 여행자 정보 › 환전소 화면의 자료를 관리해요: 목록(공개 · 숨김 토글 · 수정) + 시세 입력
   - 표 exchange_shops(손님에게 보여도 되는 칸) · exchange_private(연락처 · 조사 원문 · 관리자만) · exchange_rates(시세)
   - 손님에게는 exchange_public() 함수로 '공개된 곳 + 48시간 안의 시세'만 나가요 (이 화면의 수정이 바로 반영돼요)
   - 현장 영업 계정에는 안 보여요 (탭도 없고 DB 권한도 관리자(full)만) */
const EX = { shops: [], priv: {}, rates: {}, loaded: false, err: "", f: { city: "", st: "", lv: "", q: "" }, view: "list", page: 0 };
const EX_KIND = { bank: "은행", gold: "금은방", mart: "마트", airport: "공항", hotel: "호텔", other: "기타" };
const EX_LV = { review: "후기 기준", uncle: "엉클 확인", rate: "시세 확인" };
const EX_CUR = ["USD", "KRW", "JPY", "EUR", "CNY", "TWD", "AUD", "GBP", "THB", "MYR", "SGD", "PHP", "IDR", "CAD", "RUB", "HKD"];
const EX_PAGE = 40;
(function css() {
  if (document.getElementById("exCss")) return;
  const s = document.createElement("style"); s.id = "exCss";
  s.textContent = `.ex-bar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;align-items:center}.ex-bar select,.ex-bar input{height:40px;padding:0 10px;border:1px solid var(--line,#e5e7eb);border-radius:10px;background:#fff;font-size:14px}
  .ex-tb{width:100%;border-collapse:collapse;font-size:13.5px}.ex-tb th,.ex-tb td{padding:8px;border-bottom:1px solid var(--line,#e5e7eb);text-align:left;vertical-align:top}
  .ex-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:700;background:#eef0f3;white-space:nowrap}.ex-chip.on{background:#e3f6ea;color:#14663b}.ex-chip.off{background:#eceff2;color:#4b5663}
  .ex-warn{color:#b42318;font-weight:700}.ex-note{font-size:12.5px;color:#6b7280}.ex-late{color:#b42318;font-weight:700}
  .ex-form{display:grid;gap:10px;grid-template-columns:repeat(2,minmax(0,1fr))}.ex-form label{display:grid;gap:4px;font-size:13px;font-weight:700}.ex-form .wide{grid-column:1/-1}
  .ex-form input,.ex-form select,.ex-form textarea{padding:8px 10px;border:1px solid var(--line,#e5e7eb);border-radius:10px;font-size:14px;font-weight:400;background:#fff}
  .ex-cur{display:flex;gap:6px;flex-wrap:wrap}.ex-cur label{font-weight:400;display:inline-flex;gap:4px;align-items:center;font-size:13px}
  @media (max-width:760px){.ex-tb thead{display:none}.ex-tb,.ex-tb tbody,.ex-tb tr,.ex-tb td{display:block;width:100%}.ex-tb tr{border:1px solid var(--line,#e5e7eb);border-radius:12px;margin:0 0 10px;padding:6px 8px}.ex-tb td{border:0;padding:4px 2px}.ex-form{grid-template-columns:1fr}}`;
  document.head.appendChild(s);
})();
const exCityName = id => { const c = (typeof CITY_DB !== "undefined" ? CITY_DB : []).find(x => x.id === id); return c ? (c.name.ko || c.name.en) : id; };
const exFmt = d => { if (!d) return ""; const t = new Date(d), p = n => String(n).padStart(2, "0"); return `${t.getMonth() + 1}/${t.getDate()} ${p(t.getHours())}:${p(t.getMinutes())}`; };
const exLocal = d => { const t = d ? new Date(d) : new Date(), p = n => String(n).padStart(2, "0"); return `${t.getFullYear()}-${p(t.getMonth() + 1)}-${p(t.getDate())}T${p(t.getHours())}:${p(t.getMinutes())}`; };
const exErr = e => /relation|does not exist|schema cache/i.test((e && e.message) || "") ? "아직 DB 준비가 안 됐어요 · Supabase에서 universe212 를 실행해 주세요" : /permission|policy|jwt/i.test((e && e.message) || "") ? "권한이 없거나 로그인이 끝났어요 · 다시 로그인해 주세요" : ((e && e.message) || "불러오지 못했어요");

async function exLoad() {
  const a = await sb.from("exchange_shops").select("*").order("sort", { ascending: true }).limit(2000);
  if (a.error) { EX.err = exErr(a.error); EX.shops = []; EX.loaded = true; return; }
  EX.err = ""; EX.shops = a.data || [];
  const p = await sb.from("exchange_private").select("*").limit(2000);
  EX.priv = {}; (p.data || []).forEach(x => EX.priv[x.shop_id] = x);
  const r = await sb.from("exchange_rates").select("id,shop_id,usd100_vnd,krw50000_vnd,rate_at,source,created_at").order("rate_at", { ascending: false }).limit(1500);
  EX.rates = {}; (r.data || []).forEach(x => { if (!EX.rates[x.shop_id]) EX.rates[x.shop_id] = x; });   // 업체별 마지막 입력
  EX.loaded = true;
}
const exSeg = () => `<div class="seg" style="margin-bottom:10px"><button type="button" data-exv="list" class="${EX.view === "list" ? "on" : ""}">📋 환전소 목록</button><button type="button" data-exv="rate" class="${EX.view === "rate" ? "on" : ""}">💱 시세 입력</button></div>`;

async function drawExch() {
  const box = $("tab-exch"); if (!box) return;
  if (IS_FIELD && IS_FIELD()) { box.innerHTML = ""; return; }
  if (!EX.loaded) { box.innerHTML = `<div class="empty">불러오는 중…</div>`; await exLoad(); if (typeof TAB !== "undefined" && TAB !== "exch") return; }
  box.innerHTML = `<div class="box"><h3>💱 환전소 <small class="hint">여행자 정보 › 환전소 화면의 자료 · 공개로 바꾸면 손님 화면에 바로 나와요 · 연락처는 이 화면에서만 보여요</small></h3>${EX.err ? `<p class="ex-warn">${esc(EX.err)}</p>` : ""}${exSeg()}<div id="exBody"></div></div>`;
  box.querySelectorAll("[data-exv]").forEach(b => b.onclick = () => { EX.view = b.dataset.exv; exBody(); box.querySelectorAll("[data-exv]").forEach(x => x.classList.toggle("on", x.dataset.exv === EX.view)); });
  exBody();
}
function exBody() { const b = $("exBody"); if (!b) return; if (EX.view === "rate") exRateView(b); else exListView(b); }

/* ───── A. 환전소 목록 ───── */
function exFiltered() {
  const f = EX.f, q = f.q.trim().toLowerCase();
  return EX.shops.filter(s => (!f.city || s.city === f.city) && (!f.st || s.status === f.st) && (!f.lv || s.verify_level === f.lv) &&
    (!q || (s.name + " " + (s.name_local || "") + " " + (s.address || "") + " " + (s.area || "")).toLowerCase().includes(q)));
}
function exListView(b) {
  const cities = [...new Set(EX.shops.map(s => s.city))];
  const list = exFiltered(), n = (st) => EX.shops.filter(s => s.status === st).length;
  const pages = Math.max(1, Math.ceil(list.length / EX_PAGE)); EX.page = Math.min(EX.page, pages - 1);
  const cut = list.slice(EX.page * EX_PAGE, EX.page * EX_PAGE + EX_PAGE);
  b.innerHTML = `<div class="ex-bar"><select id="exCity"><option value="">도시 전체</option>${cities.map(c => `<option value="${esc(c)}"${EX.f.city === c ? " selected" : ""}>${esc(exCityName(c))}</option>`).join("")}</select>
    <select id="exSt"><option value="">상태 전체</option><option value="published"${EX.f.st === "published" ? " selected" : ""}>공개</option><option value="hidden"${EX.f.st === "hidden" ? " selected" : ""}>숨김</option></select>
    <select id="exLv"><option value="">확인 단계 전체</option>${Object.keys(EX_LV).map(k => `<option value="${k}"${EX.f.lv === k ? " selected" : ""}>${EX_LV[k]}</option>`).join("")}</select>
    <input id="exQ" type="search" placeholder="이름 · 주소 검색" value="${esc(EX.f.q)}"><span class="ex-note">공개 ${n("published")} · 숨김 ${n("hidden")} · 보이는 ${list.length}곳</span></div>
    <table class="ex-tb"><thead><tr><th>도시 · 생활권</th><th>이름</th><th>종류</th><th>주소 · 영업시간</th><th>확인</th><th>상태</th><th></th></tr></thead><tbody>${cut.map(s => `<tr>
      <td>${esc(exCityName(s.city))}${s.area ? `<br><small>${esc(s.area)}</small>` : ""}</td>
      <td><b>${esc(s.name)}</b>${s.name_local ? `<br><small>${esc(s.name_local)}</small>` : ""}</td><td>${esc(EX_KIND[s.kind] || s.kind)}</td>
      <td>${s.address ? esc(s.address) : `<span class="ex-warn">주소 없음</span>`}<br><small>${s.hours_text ? esc(s.hours_text) : "영업시간 방문 전 확인"}</small></td>
      <td>${esc(EX_LV[s.verify_level] || "")}${s.warn_note && (s.warn_note.ko || s.warn_note.en || s.warn_note.vi) ? `<br><span class="ex-late">⚠ 주의 문구</span>` : ""}</td>
      <td><span class="ex-chip ${s.status === "published" ? "on" : "off"}">${s.status === "published" ? "공개" : "숨김"}</span></td>
      <td style="white-space:nowrap"><button class="btn sm" data-xt="${esc(s.id)}">${s.status === "published" ? "숨기기" : "공개하기"}</button> <button class="btn sm" data-xe="${esc(s.id)}">수정</button></td></tr>`).join("") || `<tr><td colspan="7" class="empty">조건에 맞는 곳이 없어요</td></tr>`}</tbody></table>
    ${pages > 1 ? `<div class="ex-bar"><button class="btn sm" id="exPrev"${EX.page ? "" : " disabled"}>‹ 이전</button><span class="ex-note">${EX.page + 1} / ${pages}</span><button class="btn sm" id="exNext"${EX.page < pages - 1 ? "" : " disabled"}>다음 ›</button></div>` : ""}
    <p class="ex-note">숨김에서 공개로 바꾸기 전에 주소 · 영업시간 · 받는 통화를 확인해 주세요. 주소가 비어 있으면 손님 화면에서 '기사님께 보여주기'가 동작하지 않아요.</p>`;
  const re = () => exListView(b);
  $("exCity").onchange = e => { EX.f.city = e.target.value; EX.page = 0; re(); };
  $("exSt").onchange = e => { EX.f.st = e.target.value; EX.page = 0; re(); };
  $("exLv").onchange = e => { EX.f.lv = e.target.value; EX.page = 0; re(); };
  $("exQ").onchange = e => { EX.f.q = e.target.value; EX.page = 0; re(); };
  if ($("exPrev")) { $("exPrev").onclick = () => { EX.page--; re(); }; $("exNext").onclick = () => { EX.page++; re(); }; }
  b.querySelectorAll("[data-xt]").forEach(x => x.onclick = () => exToggle(x.dataset.xt));
  b.querySelectorAll("[data-xe]").forEach(x => x.onclick = () => exEdit(x.dataset.xe));
}
async function exToggle(id) {
  const s = EX.shops.find(x => x.id === id); if (!s) return; const to = s.status === "published" ? "hidden" : "published";
  if (to === "published" && (!s.address || !s.address.trim()) && !confirm("주소가 비어 있어요. 그래도 공개할까요?\n(손님 화면에서 '기사님께 보여주기'가 동작하지 않아요)")) return;
  const r = await sb.from("exchange_shops").update({ status: to }).eq("id", id);
  if (r.error) { toast("바꾸지 못했어요 · " + exErr(r.error)); return; }
  s.status = to; toast(to === "published" ? "공개했어요" : "숨겼어요"); exBody();
}

/* ───── 수정 ───── */
function exEdit(id) {
  const s = EX.shops.find(x => x.id === id); if (!s) return; const p = EX.priv[id] || {}, w = s.warn_note || {};
  const cur = new Set(s.currencies || []), cities = [...new Set([...(typeof CITY_DB !== "undefined" ? CITY_DB.map(c => c.id) : []), s.city])];
  const layer = $("layer"); if (!layer) return;
  layer.innerHTML = `<div class="overlay center"><div class="modal" style="max-width:720px;width:96vw;max-height:92vh;overflow:auto"><h3>💱 ${esc(s.name)} <small class="hint">${esc(s.id)}</small></h3>
    <div class="ex-form">
      <label>이름<input id="exfName" value="${esc(s.name)}"></label><label>현지 이름(선택)<input id="exfLocal" value="${esc(s.name_local || "")}"></label>
      <label>도시<select id="exfCity">${cities.map(c => `<option value="${esc(c)}"${c === s.city ? " selected" : ""}>${esc(exCityName(c))}</option>`).join("")}</select></label>
      <label>생활권(없으면 비우기)<input id="exfArea" value="${esc(s.area || "")}" placeholder="한시장 · 미케비치 · 벤탄시장…"></label>
      <label>종류<select id="exfKind">${Object.keys(EX_KIND).map(k => `<option value="${k}"${k === s.kind ? " selected" : ""}>${EX_KIND[k]}</option>`).join("")}</select></label>
      <label>확인 단계<select id="exfLv">${Object.keys(EX_LV).map(k => `<option value="${k}"${k === s.verify_level ? " selected" : ""}>${EX_LV[k]}</option>`).join("")}</select></label>
      <label class="wide">주소(베트남어 원문 · 도시 이름 포함)<input id="exfAddr" value="${esc(s.address || "")}"></label>
      <label class="wide">영업시간(확인되지 않으면 비우기)<input id="exfHours" value="${esc(s.hours_text || "")}" placeholder="매일 08:00–19:00"></label>
      <div class="wide"><b style="font-size:13px">받는 통화</b><div class="ex-cur">${EX_CUR.map(c => `<label><input type="checkbox" data-exc="${c}"${cur.has(c) ? " checked" : ""}>${c}</label>`).join("")}</div></div>
      <label>주의 문구 · 한국어<textarea id="exfWk" rows="2">${esc(w.ko || "")}</textarea></label><label>주의 문구 · 영어<textarea id="exfWe" rows="2">${esc(w.en || "")}</textarea></label>
      <label class="wide">주의 문구 · 베트남어<textarea id="exfWv" rows="2">${esc(w.vi || "")}</textarea></label>
      <label>구글 place_id(선택)<input id="exfPid" value="${esc(s.place_id || "")}"></label><label>정렬(작을수록 위)<input id="exfSort" type="number" value="${s.sort || 0}"></label>
      <label>위도(선택)<input id="exfLat" type="number" step="any" value="${s.lat ?? ""}"></label><label>경도(선택)<input id="exfLng" type="number" step="any" value="${s.lng ?? ""}"></label>
    </div>
    <div class="box" style="margin-top:12px;background:#fff8e6"><b style="font-size:13px">🔒 관리자 전용 (손님 화면에는 나오지 않아요)</b>
      <div class="ex-form" style="margin-top:8px"><label>전화<input id="exfPh" value="${esc(p.phone || "")}"></label><label>잘로<input id="exfZa" value="${esc(p.zalo || "")}"></label>
      <label>왓츠앱<input id="exfWa" value="${esc(p.whatsapp || "")}"></label><label>카카오톡<input id="exfKa" value="${esc(p.kakao || "")}"></label>
      <label class="wide">조사 메모(원문 · 합친 줄 ${esc(p.dup_of || "없음")})<textarea id="exfNote" rows="3">${esc(p.source_note || "")}</textarea></label></div></div>
    <p class="ex-note" id="exfSt" role="status"></p>
    <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:12px"><button class="btn" id="exfClose">닫기</button><button class="btn main" id="exfSave">저장</button></div></div></div>`;
  $("exfClose").onclick = () => { layer.innerHTML = ""; };
  $("exfSave").onclick = async () => {
    const nv = k => ($(k).value || "").trim() || null, num = k => { const v = $(k).value; return v === "" ? null : Number(v); };
    const name = $("exfName").value.trim(); if (!name) { $("exfSt").textContent = "이름을 적어 주세요"; return; }
    const lat = num("exfLat"), lng = num("exfLng");
    if ((lat != null && (!isFinite(lat) || Math.abs(lat) > 90)) || (lng != null && (!isFinite(lng) || Math.abs(lng) > 180))) { $("exfSt").textContent = "위도 · 경도 값을 확인해 주세요"; return; }
    const wn = { ko: $("exfWk").value.trim(), en: $("exfWe").value.trim(), vi: $("exfWv").value.trim() }; Object.keys(wn).forEach(k => { if (!wn[k]) delete wn[k]; });
    const row = { name, name_local: nv("exfLocal"), city: $("exfCity").value, area: nv("exfArea"), kind: $("exfKind").value, verify_level: $("exfLv").value, address: nv("exfAddr"), hours_text: nv("exfHours"),
      currencies: [...document.querySelectorAll("[data-exc]:checked")].map(x => x.dataset.exc), warn_note: wn, place_id: nv("exfPid"), sort: Number($("exfSort").value) || 0, lat, lng };
    $("exfSave").disabled = true; $("exfSt").textContent = "저장 중…";
    const a = await sb.from("exchange_shops").update(row).eq("id", id);
    const pr = { shop_id: id, phone: nv("exfPh"), zalo: nv("exfZa"), whatsapp: nv("exfWa"), kakao: nv("exfKa"), source_note: nv("exfNote") };
    const b = a.error ? { error: null } : await sb.from("exchange_private").upsert(pr, { onConflict: "shop_id" });
    $("exfSave").disabled = false;
    if (a.error || b.error) { $("exfSt").textContent = "저장하지 못했어요 · " + exErr(a.error || b.error); return; }
    Object.assign(s, row); EX.priv[id] = Object.assign(EX.priv[id] || {}, pr);
    $("exfSt").textContent = "저장됐어요 ✓"; exBody();
  };
}

/* ───── B. 시세 입력 ───── */
const EX_MAX = 10000000;   // DB 제약과 같은 상한(동)
function exRateView(b) {
  const pub = EX.shops.filter(s => s.status === "published");
  const rows = pub.map(s => { const r = EX.rates[s.id]; const h = r ? (Date.now() - new Date(r.rate_at)) / 36e5 : null; return { s, r, h }; });
  b.innerHTML = `<div class="ex-form" style="max-width:640px"><label class="wide">환전소(공개된 곳)<select id="exrShop"><option value="">고르기</option>${pub.map(s => `<option value="${esc(s.id)}">${esc(exCityName(s.city))} · ${esc(s.name)}</option>`).join("")}</select></label>
    <label>미화 100달러 = ___동<input id="exrUsd" type="number" inputmode="numeric" min="1" step="1" placeholder="예: 2600000"></label>
    <label>원화 5만 원 = ___동<input id="exrKrw" type="number" inputmode="numeric" min="1" step="1" placeholder="예: 880000"></label>
    <label>기준 시각<input id="exrAt" type="datetime-local" value="${exLocal()}"></label>
    <label>출처<select id="exrSrc"><option value="vendor">업체가 알려 줌</option><option value="staff">직원이 현장 확인</option></select></label>
    <div class="wide"><button class="btn main" id="exrSave">저장</button> <span class="ex-note" id="exrSt" role="status"></span></div></div>
    <p class="ex-note" style="margin-top:8px">숫자는 동(VND)만 받아요. 둘 중 하나만 적어도 돼요. 손님 화면에는 48시간 안의 최신 시세만 나가고, 24시간이 지나면 '어제 시세'로 흐리게 보여요.</p>
    <table class="ex-tb" style="margin-top:10px"><thead><tr><th>환전소</th><th>마지막 입력</th><th>100달러</th><th>5만원</th><th>출처</th></tr></thead><tbody>${rows.map(({ s, r, h }) => `<tr>
      <td>${esc(exCityName(s.city))} · <b>${esc(s.name)}</b></td><td>${r ? (h > 24 ? `<span class="ex-late">${exFmt(r.rate_at)} · ${h >= 48 ? "손님에게 숨김" : "24시간 지남"}</span>` : exFmt(r.rate_at)) : `<span class="ex-note">입력 없음</span>`}</td>
      <td>${r && r.usd100_vnd ? Number(r.usd100_vnd).toLocaleString("en-US") + "동" : "–"}</td><td>${r && r.krw50000_vnd ? Number(r.krw50000_vnd).toLocaleString("en-US") + "동" : "–"}</td><td>${r ? (r.source === "vendor" ? "업체 제공" : "직원 확인") : ""}</td></tr>`).join("") || `<tr><td colspan="5" class="empty">공개된 환전소가 없어요</td></tr>`}</tbody></table>`;
  $("exrSave").onclick = async () => {
    const st = $("exrSt"), id = $("exrShop").value; if (!id) { st.textContent = "환전소를 골라 주세요"; return; }
    const read = k => { const v = $(k).value.trim(); if (v === "") return null; const n = Number(v); return n; };
    const usd = read("exrUsd"), krw = read("exrKrw");
    const okN = n => n === null || (Number.isInteger(n) && n > 0 && n < EX_MAX);
    if (usd === null && krw === null) { st.textContent = "100달러 또는 5만원 시세를 적어 주세요"; return; }
    if (!okN(usd) || !okN(krw)) { st.textContent = "숫자를 확인해 주세요 (1 이상 1천만 미만 · 동 단위 정수)"; return; }
    const at = new Date($("exrAt").value); if (isNaN(at) || at.getTime() > Date.now() + 10 * 60000) { st.textContent = "기준 시각을 확인해 주세요 (미래는 안 돼요)"; return; }
    $("exrSave").disabled = true; st.textContent = "저장 중…";
    const r = await sb.from("exchange_rates").insert({ shop_id: id, usd100_vnd: usd, krw50000_vnd: krw, rate_at: at.toISOString(), source: $("exrSrc").value });
    $("exrSave").disabled = false;
    if (r.error) { st.textContent = "저장하지 못했어요 · " + exErr(r.error); return; }
    const l = await sb.from("exchange_rates").select("id,shop_id,usd100_vnd,krw50000_vnd,rate_at,source,created_at").eq("shop_id", id).order("rate_at", { ascending: false }).limit(1);
    if (l.data && l.data[0]) EX.rates[id] = l.data[0];
    toast("시세를 저장했어요"); exRateView(b);
  };
}
window.drawExch = drawExch;

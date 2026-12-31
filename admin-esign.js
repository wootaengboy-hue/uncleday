/* ✍️ 계약 전자서명 (관리자 · universe120)
   - 업체 → 편집 → 📄 계약서 → [✍️ 전자서명 링크 만들기] 로 링크를 만들고, 위쪽 '✍️ 계약' 탭에서 상태를 봐요
   - 링크는 만들 때 한 번만 보여요 (서버에는 해시만 남아요) · 잃어버리면 '링크 다시 만들기' (예전 링크는 바로 무효)
   - 자동 발송은 하지 않아요 (예약 상세의 '업체에 알리기'처럼 복사 · 잘로 열기 · 왓츠앱 열기)
   - 서명본 PDF = 계약서 + 양쪽 서명 + 서명 확인서 한 장 (브라우저 인쇄 → PDF로 저장)
   - 표는 관리자만 읽을 수 있고 쓰기는 DB 함수로만 해요 (현장 영업 계정에는 탭도 안 보여요) */
const ES = { rows: [], test: false, loaded: false, err: "", shopMap: null, cover: {} };   // cover: 계약 id → 적용 업체 id 목록 (그룹 계약)
const ES_BASE = /^(localhost|127\.0\.0\.1)$/.test(location.hostname) ? location.origin : "https://www.uncleday.com";
const ES_ST = { sent: ["📨 보냄", "info"], opened: ["👀 열람", "warn"], signed: ["✅ 서명 완료", "ok"], expired: ["⌛ 만료", "off"], cancelled: ["🚫 취소", "off"], draft: ["📝 초안", "off"] };
const esShopName = id => { const s = (typeof shops !== "undefined" ? shops : []).find(x => x.id === id); return s ? (s.name.ko || s.name.vi || s.name.en || id) : id; };
// 계약 한 줄의 이름: 업체 계약은 업체 이름 · 그룹 계약은 '🏢 그룹 이름'
const esGroupName = gid => { const g = (typeof CG !== "undefined" ? CG.groups : []).find(x => x.id === gid); return g ? ((g.info && g.info.legalName) || g.name) : "그룹"; };
const esName = r => r.group_id ? `🏢 ${esGroupName(r.group_id)}` : esShopName(r.shop_id);
const esCover = r => r.group_id ? (ES.cover[r.id] || []) : [];
const esDays = ts => ts ? Math.ceil((new Date(ts).getTime() - Date.now()) / 86400000) : null;
const esFull = ts => ts ? new Date(ts).toLocaleString("ko-KR", { timeZone: "Asia/Ho_Chi_Minh", hour12: false }) + " (베트남 시간)" : "";
// 화면에 보이는 상태 (만료는 저장된 값이 아니라 만료일로 계산해요)
function esState(r) {
  if (r.status === "signed" || r.status === "cancelled") return r.status;
  if (r.expires_at && new Date(r.expires_at) < new Date()) return "expired";
  return r.status;
}
(function css() {
  if (document.getElementById("esCss")) return;
  const s = document.createElement("style"); s.id = "esCss";
  s.textContent = `.es-tb{width:100%;border-collapse:collapse;font-size:13.5px}.es-tb th,.es-tb td{padding:8px 8px;border-bottom:1px solid var(--line,#e5e7eb);text-align:left;vertical-align:top}.es-tb th{font-size:12px;color:#6b7280;white-space:nowrap}
  .es-tb tr.need td{background:#fff4e5}.es-tb tr.test td{opacity:.7}.es-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:700;background:#eef0f3;white-space:nowrap}.es-chip.ok{background:#e1f4e8;color:#14683d}.es-chip.warn{background:#ffe9cc;color:#8a4b00}.es-chip.info{background:#e5efff;color:#1f4fa8}.es-chip.off{background:#eceff3;color:#6b7280}
  .es-acts{display:flex;gap:6px;flex-wrap:wrap}.es-note{font-size:12.5px;color:#6b7280}.es-warnb{color:#b42318;font-weight:700}.es-box{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:12px;margin:10px 0}
  .es-link{width:100%;font:13px/1.4 ui-monospace,Consolas,monospace;padding:9px;border:1px solid #cfd4da;border-radius:8px;background:#f8fafc}.es-msg{width:100%;min-height:150px;font:inherit;font-size:13.5px;padding:9px;border:1px solid #cfd4da;border-radius:8px;resize:vertical}
  .es-sig{height:70px;max-width:260px;object-fit:contain;background:#fff;border:1px solid #e5e7eb;border-radius:8px;padding:4px}.es-pad{width:100%;height:170px;border:1.5px dashed #b9c0c8;border-radius:10px;background:#fff;display:block;touch-action:none}
  @media (max-width:760px){.es-tb thead{display:none}.es-tb,.es-tb tbody,.es-tb tr,.es-tb td{display:block;width:100%}.es-tb tr{border:1px solid var(--line,#e5e7eb);border-radius:12px;margin:0 0 10px;padding:6px 4px}.es-tb td{border:0;padding:3px 8px}}`;
  document.head.appendChild(s);
})();

/* ---------- 계약 탭 ---------- */
async function esLoad() {
  const COLS = "id,shop_id,version,lang,status,expires_at,sent_at,first_opened_at,open_count,signed_at,signer_name,signer_title,sign_method,sign_lang,is_test,commission_rate,created_at,ud_signed_at";
  let r = await sb.from("contracts").select(COLS + ",group_id,cancelled_at,cancel_note,ctype,review,hl").order("created_at", { ascending: false }).limit(500);
  if (r.error) r = await sb.from("contracts").select(COLS + ",group_id,cancelled_at,cancel_note").order("created_at", { ascending: false }).limit(500);   // universe156 전이면 유형 · 검토용 칸 없이
  const grp = !r.error;   // universe148 전이면 예전 칸만 읽어요
  if (!grp) r = await sb.from("contracts").select(COLS).order("created_at", { ascending: false }).limit(500);
  ES.cover = {};
  if (grp && typeof cgLoad === "function") {
    await cgLoad(true);
    const cs = await fetchAll(() => sb.from("contract_shops").select("contract_id,shop_id").order("contract_id").order("shop_id"));
    (cs.data || []).forEach(x => { (ES.cover[x.contract_id] = ES.cover[x.contract_id] || []).push(x.shop_id); });
  }
  if (r.error) { ES.err = /relation|does not exist|schema cache|permission/i.test(r.error.message || "") ? "아직 DB 준비가 안 됐어요 · Supabase에서 universe120 을 실행해 주세요" : (r.error.message || "불러오지 못했어요"); ES.rows = []; }
  else { ES.err = ""; ES.rows = r.data || []; }
  ES.loaded = true;
}
async function drawEsign() {
  const box = $("tab-esign"); if (!box) return;
  if (IS_FIELD && IS_FIELD()) { box.innerHTML = ""; return; }
  if (!ES.loaded) { box.innerHTML = `<div class="empty">불러오는 중…</div>`; await esLoad(); if (typeof TAB !== "undefined" && TAB !== "esign") return; }
  const rows = ES.rows.filter(r => ES.test ? true : !r.is_test);
  const nTest = ES.rows.filter(r => r.is_test).length;
  const need = rows.filter(r => esState(r) === "opened").length;
  box.innerHTML = `<div class="box"><h3>✍️ 계약 전자서명 <small class="hint">업체가 받은 링크로 계약서를 읽고 서명해요 (가입 · 로그인 없음)</small></h3>
    <p class="es-note">만드는 곳: <b>업체 → 편집 → 📄 계약서 → ✍️ 전자서명 링크 만들기</b> · 링크는 만들 때 한 번만 보여요. 잃어버렸으면 '링크 다시 만들기'(예전 링크는 바로 무효)를 눌러요. 자동으로 보내지 않아요.</p>
    <div class="es-acts" style="margin:8px 0"><button class="btn sm" id="esSig">🖊 엉클데이 서명 설정</button><button class="btn sm" id="esRef">↻ 새로고침</button>
      <label class="es-note" style="display:inline-flex;gap:5px;align-items:center"><input type="checkbox" id="esTest" ${ES.test ? "checked" : ""}> 🧪 테스트 계약도 보기 (${nTest})</label></div>
    ${need ? `<p class="es-warnb">👀 열어 봤지만 아직 서명하지 않은 계약이 ${need}건 있어요 · 재안내가 필요할 수 있어요</p>` : ""}
    ${ES.err ? `<p class="es-warnb">${esc(ES.err)}</p>` : ""}
    ${esGroupPanel()}
    ${rows.length ? `<table class="es-tb"><thead><tr><th>업체 · 그룹</th><th>버전</th><th>상태</th><th>보냄</th><th>처음 열람</th><th>만료 · 서명</th><th></th></tr></thead><tbody>${rows.map(esRow).join("")}</tbody></table>` : (ES.err ? "" : `<div class="empty">아직 만든 전자서명 계약이 없어요</div>`)}</div>`;
  $("esSig").onclick = () => esSigSetup();
  $("esRef").onclick = async () => { ES.loaded = false; await drawEsign(); toast("새로고침했어요"); };
  $("esTest").onchange = e => { ES.test = e.target.checked; drawEsign(); };
  box.querySelectorAll("[data-esa]").forEach(b => b.onclick = () => esAct(b.dataset.esa, b.dataset.id));
  box.querySelectorAll("[data-esg]").forEach(b => b.onclick = () => openCgroups(b.dataset.esg, () => { ES.loaded = false; drawEsign(); }));
}
// 그룹별 업체 계약 현황: 그룹 계약이 서명되면 적용 업체 전부에 '계약됨'이 떠요
function esGroupPanel() {
  if (typeof CG === "undefined" || !CG.groups.length) return "";
  const gs = CG.groups.filter(g => cgShopsOf(g.id).length);
  if (!gs.length) return "";
  return `<details class="es-box" open><summary><b>🏢 그룹별 업체 계약 현황</b> <small class="es-note">그룹 계약이 서명되면 적용 업체 전부가 '계약됨'으로 보여요</small></summary>${gs.map(g => `<div style="margin:8px 0"><b>${esc(g.name)}</b> <button class="btn sm" data-esg="${esc(g.id)}">🏢 관리</button><div class="es-acts" style="margin-top:4px">${cgShopsOf(g.id).map(m => `<span>${esc(esShopName(m.shop_id))} ${cgStateChip(cgShopState(m.shop_id).k)}</span>`).join(" · ")}</div></div>`).join("")}</details>`;
}
function esRow(r) {
  const st = esState(r), [lb, cls] = ES_ST[st] || [st, "off"], d = esDays(r.expires_at);
  const need = st === "opened";
  const last = st === "signed" ? `<b>${esc(r.signer_name || "")}</b>${r.signer_title ? " · " + esc(r.signer_title) : ""}<br><span class="es-note">${esc(esFull(r.signed_at))}</span>`
    : st === "expired" || st === "cancelled" ? `<span class="es-note">${st === "expired" ? "만료 " + esc(dt(r.expires_at)) : "취소됨" + (r.cancelled_at ? " " + esc(dt(r.cancelled_at)) : "")}</span>`
    : `${esc(dt(r.expires_at))} 까지${d != null && d <= 3 ? ` <span class="es-warnb">· ${d <= 0 ? "오늘 만료" : d + "일 남음"}</span>` : ""}`;
  const acts = st === "signed" ? [["pdf", "📄 서명본 PDF"], ["ev", "🔍 증거"], ["view", "👁 내용"]] : st === "sent" || st === "opened" ? [["re", "🔗 링크 다시 만들기"], ["cancel", "취소"], ["view", "👁 내용"]] : st === "expired" ? [["re", "🔗 링크 다시 만들기"], ["view", "👁 내용"]] : [["view", "👁 내용"]];
  if (r.ctype === "intro" && (st === "sent" || st === "opened")) acts.unshift(r.review ? ["sign", "✍ 서명 요청으로 전환"] : ["review", "📝 검토용으로 되돌리기"], [r.hl === false ? "hlon" : "hloff", r.hl === false ? "🖍 형광펜 켜기" : "🖍 형광펜 끄기"]);
  acts.push([r.is_test ? "untest" : "test", r.is_test ? "🧪 해제" : "🧪 테스트로"]);
  return `<tr class="${need ? "need" : ""} ${r.is_test ? "test" : ""}"><td><b>${esc(esName(r))}</b>${r.is_test ? ` <span class="es-chip off">🧪 테스트</span>` : ""}${r.ctype === "intro" ? ` <span class="es-chip info">📑 소개 용역형</span>${st === "signed" ? "" : r.review ? ` <span class="es-chip warn">📝 검토용 초안 · 서명 막힘</span>` : ` <span class="es-chip ok">✍ 서명 요청 중</span>`}` : ""}${r.group_id ? `<br><span class="es-note">적용 업체 ${esCover(r).length}곳: ${esc(esCover(r).map(esShopName).join(", ") || "-")}</span>` : ""}${r.cancel_note ? `<br><span class="es-note">${esc(r.cancel_note)}</span>` : ""}<br><span class="es-note">${esc(r.lang || "")}${r.commission_rate != null ? " · " + +r.commission_rate + "%" : ""}</span></td>
    <td>v${r.version}</td><td><span class="es-chip ${cls}">${lb}</span>${need ? `<br><span class="es-warnb">재안내 필요</span>` : ""}</td>
    <td>${esc(dt(r.sent_at))}</td><td>${r.first_opened_at ? esc(dt(r.first_opened_at)) + (r.open_count > 1 ? ` <span class="es-note">(${r.open_count}번)</span>` : "") : `<span class="es-note">아직 안 열었어요</span>`}</td>
    <td>${last}</td><td><div class="es-acts">${acts.map(([a, n]) => `<button class="btn sm" data-esa="${a}" data-id="${r.id}">${n}</button>`).join("")}</div></td></tr>`;
}
async function esAct(a, id) {
  const r = ES.rows.find(x => x.id === id); if (!r) return;
  try {
    if (a === "re") {
      if (!confirm("새 링크를 만들까요?\n예전 링크는 바로 쓸 수 없게 돼요.")) return;
      const x = await sb.rpc("contract_reissue", { p_id: id, p_days: 14 }); if (x.error) throw x.error;
      ES.loaded = false; drawEsign(); esLinkShow({ shopId: r.shop_id, group: r.group_id, key: x.data.key, expires: x.data.expires_at, version: r.version, test: r.is_test });
    } else if (a === "cancel") {
      if (!confirm(`이 계약을 취소할까요?\n\n· 이미 보낸 서명 링크는 바로 열리지 않아요\n· 보낸 날짜 · 열람 기록은 지우지 않고 '취소'로 남아요\n· 이 ${r.group_id ? "그룹" : "업체"}로 보낸 PDF 임시 링크도 함께 끊어요\n· 이미 서명한 계약은 취소할 수 없어요`)) return;
      const x = await sb.rpc("contract_cancel", { p_id: id, p_note: "관리자가 화면에서 취소" }); if (x.error) throw x.error;
      let n = 0; if (typeof cgRevokePdfs === "function") n = await cgRevokePdfs(r.group_id ? "group" : "shop", r.group_id || r.shop_id);
      toast(n > 0 ? `취소했어요 · PDF 링크 ${n}개도 끊었어요` : "취소했어요"); ES.loaded = false; drawEsign();
      esMsgBox("🚫 취소한 계약 · 업체에 보낼 안내 문구", ES_VOID);
    } else if (a === "test" || a === "untest") {
      const x = await sb.rpc("contract_set_test", { p_id: id, p_on: a === "test" }); if (x.error) throw x.error; ES.loaded = false; drawEsign(); toast(a === "test" ? "🧪 테스트로 표시했어요 (정산 · 대시보드에 안 섞여요)" : "테스트 표시를 풀었어요");
    } else if (a === "sign" || a === "review") {
      if (a === "sign" && !confirm("서명 요청 상태로 바꿀까요?\n\n· 업체가 같은 링크에서 바로 서명할 수 있어요\n· 계약 내용은 그대로예요 (해시가 같아요)\n· 변호사 확인이 끝난 뒤에 바꿔 주세요")) return;
      const x = await sb.rpc("contract_set_state", { p_id: id, p_review: a === "review", p_hl: null }); if (x.error) throw x.error;
      ES.loaded = false; drawEsign(); toast(a === "sign" ? "서명 요청 상태로 바꿨어요 ✅" : "검토용 초안으로 되돌렸어요");
      if (a === "sign") esMsgBox("✍ 서명 요청 안내 문구 (같은 링크로 보내세요)", ES_SIGNREQ);
    } else if (a === "hlon" || a === "hloff") {
      const x = await sb.rpc("contract_set_state", { p_id: id, p_review: null, p_hl: a === "hlon" }); if (x.error) throw x.error;
      ES.loaded = false; drawEsign(); toast(a === "hlon" ? "업체 화면에 형광펜을 처음부터 켜 둬요" : "업체 화면에 형광펜을 처음에는 꺼 둬요 (업체가 직접 켤 수 있어요)");
    } else if (a === "view") esView(id);
    else if (a === "ev") esEvidence(id);
    else if (a === "pdf") esPdf(id);
  } catch (e) { dbErr(e, "계약 전자서명"); }
}
async function esView(id) {
  const x = await sb.from("contracts").select("body_html,shop_id,group_id,version,body_hash,ctype,review,hl,signed_at").eq("id", id).maybeSingle(); if (x.error || !x.data) { dbErr(x.error || { message: "없어요" }, "내용 보기"); return; }
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 90;
  d.innerHTML = `<div class="modal" style="width:min(880px,calc(100% - 24px))"><h2>${esc(esName(x.data))} · v${x.data.version} <small class="hint">보낸 그대로의 내용이에요 (고칠 수 없어요)</small></h2><div class="ct-sheet"><div class="ct-paper${x.data.ctype === "intro" && !x.data.signed_at ? ` hl${x.data.review ? "" : " sg"}` : ""}">${esClean(x.data.body_html)}</div></div><p class="es-note">내용 해시(SHA-256): ${esc(x.data.body_hash)}</p><div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
  document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove();
}

/* ---------- 본문 정리 (인쇄 · 미리보기 창에 넣기 전에 코드가 될 만한 것을 지워요) ---------- */
function esClean(html) {
  const d = new DOMParser().parseFromString("<div>" + String(html || "") + "</div>", "text/html").body.firstChild;
  d.querySelectorAll("script,style,iframe,object,embed,link,meta,form,input,button,textarea,select,base,template,noscript").forEach(n => n.remove());
  d.querySelectorAll("*").forEach(n => Array.from(n.attributes).forEach(a => { if (/^on/i.test(a.name) || (/^(href|src|xlink:href|formaction)$/i.test(a.name) && /^\s*(javascript|data):/i.test(a.value))) n.removeAttribute(a.name); }));
  return d.innerHTML;
}

/* ---------- 엉클데이 서명 설정 ---------- */
async function esSigLoad() {
  const r = await sb.from("settings").select("value").eq("key", "contract_sig").maybeSingle();
  return (r.data && r.data.value) || null;
}
async function esSigSetup(after) {
  const cur = await esSigLoad().catch(() => null);
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 95;
  d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 24px))"><h2>🖊 엉클데이 서명 <small class="hint">한 번만 해 두면 링크를 만들 때 계약서에 붙어요</small></h2>
    ${cur && cur.image ? `<div class="es-box"><div class="es-note">지금 저장된 서명 (${esc(cur.signer || "")}${cur.title ? " · " + esc(cur.title) : ""})</div><img class="es-sig" alt="" src="${esc(cur.image)}"></div>` : `<p class="es-warnb">아직 서명이 없어요</p>`}
    <div class="ct-grid"><label class="f"><span>서명자 이름</span><input id="esN" value="${esc((cur && cur.signer) || "")}" autocomplete="off" placeholder="대표자 이름"></label><label class="f"><span>직함</span><input id="esT" value="${esc((cur && cur.title) || "")}" autocomplete="off" placeholder="예: 대표 / CEO"></label></div>
    <canvas class="es-pad" id="esP"></canvas>
    <div class="es-acts" style="margin-top:6px"><button class="btn sm" id="esClr">지우기</button><button class="btn sm" id="esTyped">Aa 이름으로 서명 만들기</button><button class="btn sm" id="esUp">📁 PNG 올리기</button><input type="file" id="esFile" accept="image/png" hidden></div>
    <div class="es-note">투명 배경 PNG 를 올리면 그 서명을 써요. 올린 서명은 저장소가 아니라 관리자 전용 설정 표에만 저장돼요.</div>
    <div id="esTv" class="es-note" style="margin-top:6px"></div>
    <p class="es-note">서명 그림은 관리자만 볼 수 있는 곳(설정)에 저장돼요. 이미 만든 계약에는 영향이 없고, 앞으로 만드는 계약부터 새 서명이 붙어요.</p>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes>저장</button></div></div>`;
  document.body.appendChild(d);
  const pad = UDPad.draw(d.querySelector("#esP"), { onChange: () => { typed = null; d.querySelector("#esTv").innerHTML = ""; } });
  let typed = null;
  d.querySelector("#esUp").onclick = () => d.querySelector("#esFile").click();
  d.querySelector("#esFile").onchange = async (ev) => {
    const f = ev.target.files && ev.target.files[0]; ev.target.value = "";
    if (!f) return;
    if (f.type !== "image/png") { toast("PNG 파일만 올릴 수 있어요"); return; }
    if (f.size > 3 * 1024 * 1024) { toast("파일이 너무 커요 (3MB 이하)"); return; }
    try {
      const url = URL.createObjectURL(f);
      const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error("png")); i.src = url; });
      URL.revokeObjectURL(url);
      const w0 = img.naturalWidth, h0 = img.naturalHeight;
      if (!w0 || !h0 || w0 < 40 || h0 < 20) { toast("그림이 너무 작아요"); return; }
      const k = Math.min(1, 640 / w0), cv = document.createElement("canvas");
      cv.width = Math.round(w0 * k); cv.height = Math.round(h0 * k);
      const cx = cv.getContext("2d"); cx.drawImage(img, 0, 0, cv.width, cv.height);
      const px = cx.getImageData(0, 0, cv.width, cv.height).data; let clear = 0;
      for (let i = 3; i < px.length; i += 4) if (px[i] < 250) clear++;
      if (clear < px.length / 4 * 0.02 && !confirm("배경이 투명하지 않은 것 같아요.\n흰 네모가 계약서에 그대로 보일 수 있어요. 그래도 쓸까요?")) return;
      pad.clear(); typed = cv.toDataURL("image/png");
      d.querySelector("#esTv").innerHTML = `올린 서명 (투명 배경 확인용 회색 바탕): <img class="es-sig" alt="" style="background:#d8d8d8" src="${typed}">`;
    } catch (e) { toast("PNG 를 읽지 못했어요"); }
  };
  d.querySelector("#esClr").onclick = () => { pad.clear(); typed = null; d.querySelector("#esTv").innerHTML = ""; };
  d.querySelector("#esTyped").onclick = () => { const n = d.querySelector("#esN").value.trim(); if (!n) { toast("이름을 먼저 적어 주세요"); return; } typed = UDPad.typed(n); d.querySelector("#esTv").innerHTML = typed ? `이름으로 만든 서명: <img class="es-sig" alt="" src="${typed}">` : ""; };
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-yes]").onclick = async () => {
    const name = d.querySelector("#esN").value.trim(), title = d.querySelector("#esT").value.trim(), image = typed || pad.png();
    if (!name || !title) { toast("이름과 직함을 적어 주세요"); return; }
    if (!image) { if (cur && cur.image && confirm("새 서명을 그리지 않았어요.\n지금 저장된 서명 그림은 그대로 두고 이름 · 직함만 바꿀까요?")) { /* 그림 유지 */ } else { if (!(cur && cur.image)) toast("서명을 그리거나 '이름으로 서명 만들기'를 눌러 주세요"); return; } }
    const value = { image: image || cur.image, signer: name, title, updated_at: new Date().toISOString(), by: (ME.email || "").toLowerCase() };
    try { await q(sb.from("settings").upsert({ key: "contract_sig", value }), "엉클데이 서명 저장"); } catch (e) { return; }
    d.remove(); toast("엉클데이 서명을 저장했어요 ✅"); if (after) after(value);
  };
}

/* 전자서명으로 보내는 계약서: 서명 · 도장 빈칸을 '전자서명으로 갈음'으로 바꾸고 안내 문장을 붙여요 (링크를 만들 때 얼려지는 본문에만 · 수동 PDF 양식은 그대로) */
function esSignify(html) {
  let h = String(html || "");
  const E_KO = "전자서명으로 갈음 (뒤쪽 서명 쪽 · 서명 확인서 참고)", E_VI = "Ký điện tử thay thế (xem trang chữ ký và giấy xác nhận ở cuối)";
  const GAP = "(?:\\s|&nbsp;|<[^>]*>)*", UL = "(?:_|＿|\\\\_|&#95;|&lowbar;)(?:_|＿|\\\\_|&#95;|&lowbar;|<[^>]*>|\\s|&nbsp;){2,}";
  h = h.replace(new RegExp("(서명\\s*(?:또는|혹은)\\s*(?:도장|인)\\s*(?::|：)" + GAP + ")" + UL, "g"), "$1" + E_KO).replace(new RegExp("(Ký tên hoặc đóng dấu\\s*(?::|：)" + GAP + ")" + UL, "g"), "$1" + E_VI);
  h = h.replace(/(<p>\s*계약일\s*:[^<]*<\/p>)(?!<p class="es-note-sign">)/, '$1<p class="es-note-sign">※ 이 계약은 전자서명으로 체결해요. 아래 서명 · 도장란은 전자서명(서명 쪽과 서명 확인서)으로 갈음해요.</p>');
  h = h.replace(/(<p>\s*Ngày ký\s*:[^<]*<\/p>)(?!<p class="es-note-sign">)/, '$1<p class="es-note-sign">※ Hợp đồng này được ký bằng chữ ký điện tử. Phần chữ ký/đóng dấu bên dưới được thay thế bằng chữ ký điện tử (trang chữ ký và giấy xác nhận).</p>');
  return h;
}

/* ---------- 안내 문구 상자 (복사만 · 자동으로 보내지 않아요) ---------- */
const ES_VOID = [
  "Xin chào, đây là Uncle Day.\nHợp đồng riêng cho từng cửa hàng mà chúng tôi đã gửi trước đây đã được hủy. Liên kết cũ không còn dùng để ký được nữa. Xin vui lòng không ký bằng liên kết cũ; chúng tôi sẽ gửi một hợp đồng mới riêng. Xin lỗi vì sự bất tiện.",
  "안녕하세요, 엉클데이입니다.\n이전에 보내 드린 업체별 개별 계약서는 취소됐어요. 예전 링크로는 더 이상 서명할 수 없어요. 예전 링크에는 서명하지 마시고, 새 계약서를 따로 보내 드릴게요. 불편을 드려 죄송해요.",
  "Hello, this is Uncle Day.\nThe separate agreements we sent earlier to each shop have been cancelled, and the old links can no longer be used to sign. Please do not sign with the old links; we will send you a new agreement separately. Sorry for the inconvenience."
].join("\n\n— — —\n\n");
const ES_SIGNREQ = [
  "Xin chào, đây là Uncle Day.\nBản hợp đồng bạn đã đọc giờ đã sẵn sàng để ký. Vui lòng mở lại cùng liên kết đã gửi trước đó, kiểm tra nội dung rồi ký ở phía dưới. Nếu có câu hỏi, xin cứ liên hệ với chúng tôi.",
  "안녕하세요, 엉클데이입니다.\n검토해 주신 계약서를 이제 서명할 수 있어요. 앞서 보내 드린 같은 링크를 다시 열어 내용을 확인하고 아래에서 서명해 주세요. 궁금한 점은 편하게 말씀해 주세요.",
  "Hello, this is Uncle Day.\nThe agreement you reviewed is now ready to sign. Please open the same link we sent earlier, check the content and sign at the bottom. Feel free to reach out with any questions."
].join("\n\n— — —\n\n");
function esMsgBox(title, text) {
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 92;
  d.innerHTML = `<div class="modal" style="width:min(620px,calc(100% - 24px))"><h2>${esc(title)}</h2><textarea class="es-msg" readonly style="min-height:260px">${esc(text)}</textarea><p class="es-note">복사해서 업체에 직접 보내 주세요 (자동으로 보내지 않아요 · 베트남어 / 한국어 / 영어 중 필요한 것만 쓰면 돼요)</p><div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-cp>📋 문구 복사</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  d.querySelector("[data-cp]").onclick = async () => { try { await navigator.clipboard.writeText(text); toast("복사했어요 📋"); } catch (e) { toast("복사하지 못했어요 · 직접 선택해서 복사해 주세요"); } };
}

/* ---------- 링크 만들기 (업체 → 📄 계약서 창에서 불러요) ---------- */
async function esCreate(ctx) {
  // ctx: { shopId, name, lang, html, rate, miss, brackets, c, group: { id, shopIds, sup } | null }  (그룹 계약이면 shopId 는 null)
  if (IS_FIELD && IS_FIELD()) return;
  if (ctx.miss) { toast(`입력 필요 칸이 ${ctx.miss}개 남아 있어요. 계약서를 다 채운 뒤에 링크를 만들 수 있어요`, 5000); return; }
  const sig = await esSigLoad().catch(() => null);
  const GR = ctx.group || null;
  const act = (await sb.from("contracts").select("id,version,status,expires_at,signed_at").eq(GR ? "group_id" : "shop_id", GR ? GR.id : ctx.shopId).is("signed_at", null).in("status", ["sent", "opened"]).order("created_at", { ascending: false }).limit(1)).data || [];
  const old = act[0] && (!act[0].expires_at || new Date(act[0].expires_at) > new Date()) ? act[0] : null;
  const signedBefore = ((await sb.from("contracts").select("id").eq(GR ? "group_id" : "shop_id", GR ? GR.id : ctx.shopId).eq("status", "signed").eq("is_test", false).limit(1)).data || []).length;
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 80;
  d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 24px))"><h2>✍️ 전자서명 링크 만들기 · ${GR ? "🏢 " : ""}${esc(ctx.name)}</h2>
    <div class="es-box"><div>계약서 언어: <b>${esc(ctx.lang)}</b> · 수수료율 <b>${ctx.rate ? +ctx.rate + "%" : "미입력"}</b></div>
      ${GR ? `<div>적용 업체 <b>${GR.shopIds.length}곳</b>: ${esc(GR.shopIds.map(esShopName).join(", "))}${GR.sup ? ` · 이전 계약서 무효 안내 포함` : ""}</div>` : ""}<div class="es-note">지금 미리보기에 보이는 내용 그대로 얼려서 보내요. 만든 뒤에는 내용을 고칠 수 없어요 (바꾸려면 새 계약을 만들어요).</div></div>
    ${ctx.ctype === "intro" ? `<div class="es-box"><div>📑 <b>소개 용역형</b> · ${ctx.review ? `<b>📝 검토용 초안</b>으로 만들어요 (업체는 읽기만 하고 서명은 막혀요 · 나중에 계약 탭에서 '서명 요청으로 전환')` : `<b>✍ 서명 요청</b>으로 만들어요 (업체가 바로 서명할 수 있어요)`}</div><div class="es-note">형광펜 기본값: ${ctx.hl === false ? "꺼짐" : "켜짐"} · 이 계약은 '검토용 초안 (변호사 확인 전)' 문구와 함께 보여요</div></div>` : ""}
    ${ctx.repEmpty ? `<p class="es-note">ℹ️ 대표자 이름이 비어 있어요. 서명하는 분이 서명할 때 직접 적어요.</p>` : ""}
    ${ctx.brackets ? `<p class="es-warnb">⚠ 아직 정하지 않은 [대괄호]가 ${ctx.brackets}개 있어요. 그대로 서명받게 돼요.</p>` : ""}
    ${sig && sig.image ? `<div class="es-box"><div class="es-note">엉클데이 서명 (${esc(sig.signer)}${sig.title ? " · " + esc(sig.title) : ""})</div><img class="es-sig" alt="" src="${esc(sig.image)}"> <button class="btn sm" id="esSg2">바꾸기</button></div>`
      : `<div class="es-box"><p class="es-warnb">엉클데이 서명이 아직 없어요. 먼저 한 번 서명을 만들어 주세요.</p><button class="btn main sm" id="esSg2">🖊 엉클데이 서명 만들기</button></div>`}
    ${old ? `<p class="es-note">⚠ 이 업체에 아직 서명 안 된 계약(v${old.version})이 있어요. 새로 만들면 <b>예전 링크는 취소</b>돼요.</p>` : ""}
    ${signedBefore ? `<p class="es-note">이 업체는 이미 서명한 계약이 있어요. 새 계약은 새 버전으로 따로 쌓여요.</p>` : ""}
    <div class="ct-grid"><label class="f"><span>링크 사용 기간</span><select id="esD"><option value="7">7일</option><option value="14" selected>14일</option><option value="30">30일</option></select></label></div>
    <p class="es-note">✉️ 이메일 · 💬 잘로 · 🟢 왓츠앱으로 보내는 버튼은 [링크 만들기]를 누른 <b>다음 창</b>에 나와요 (링크는 만든 직후 그 창에서만 보여서요).</p>
    <label class="ck-row"><input type="checkbox" id="esTs"><span>🧪 테스트 계약 (정산 · 알림에 안 섞여요)</span></label>
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-yes ${sig && sig.image ? "" : "disabled"}>링크 만들기</button></div></div>`;
  document.body.appendChild(d);
  d.querySelector("[data-no]").onclick = () => d.remove();
  const sg = d.querySelector("#esSg2"); if (sg) sg.onclick = () => esSigSetup(() => { d.remove(); esCreate(ctx); });
  d.querySelector("[data-yes]").onclick = async () => {
    if (ctx.brackets && !confirm(`[대괄호] ${ctx.brackets}개가 남아 있어요.\n그대로 만들까요?`)) return;
    const b = d.querySelector("[data-yes]"); b.disabled = true; b.textContent = "만드는 중…";
    try {
      const x = GR
        ? await sb.rpc("contract_issue_group", { p_group: GR.id, p_shops: GR.shopIds, p_lang: ctx.lang, p_html: esSignify(ctx.html), p_rate: ctx.rate ? +ctx.rate : null, p_days: +d.querySelector("#esD").value, p_test: d.querySelector("#esTs").checked, p_replace: old ? old.id : null, ...(ctx.ctype === "intro" ? { p_ctype: "intro", p_review: !!ctx.review, p_hl: ctx.hl !== false } : {}) })
        : await sb.rpc("contract_issue", { p_shop_id: ctx.shopId, p_lang: ctx.lang, p_html: esSignify(ctx.html), p_rate: ctx.rate ? +ctx.rate : null, p_days: +d.querySelector("#esD").value, p_test: d.querySelector("#esTs").checked, p_replace: old ? old.id : null });
      if (x.error && ctx.ctype === "intro" && /contract_issue_group|schema cache|Could not find/i.test(x.error.message || "")) { alert("소개 용역형 계약서를 만들려면 먼저 Supabase 에서 universe156 을 실행해야 해요."); b.disabled = false; b.textContent = "링크 만들기"; return; }
      if (x.error) { if (/서명 대기 중|이미 서명|속해 있어요/.test(x.error.message || "")) { alert("링크를 만들지 못했어요.\n\n" + x.error.message); b.disabled = false; b.textContent = "링크 만들기"; return; } throw x.error; }
      d.remove(); ES.loaded = false;
      esLinkShow({ shopId: ctx.shopId, group: GR ? GR.id : null, sup: GR ? GR.sup : false, review: !!(ctx.ctype === "intro" && ctx.review), name: ctx.name, key: x.data.key, expires: x.data.expires_at, version: x.data.version, c: ctx.c });
    } catch (e) { dbErr(e, "전자서명 링크 만들기"); b.disabled = false; b.textContent = "링크 만들기"; }
  };
}
const ES_MSG = {
  vi: (p, n, link, ex) => `Xin chào${p ? " " + p : ""}, đây là Uncle Day.\nVui lòng đọc và ký hợp đồng hợp tác của ${n} tại liên kết dưới đây (có hiệu lực đến ${ex}). Không cần đăng ký hay đăng nhập.\n${link}\nNếu có câu hỏi, xin cứ liên hệ với chúng tôi. Cảm ơn!`,
  ko: (p, n, link, ex) => `안녕하세요${p ? " " + p + "님" : ""}, 엉클데이입니다.\n${n} 입점 계약서예요. 아래 링크에서 내용을 읽고 서명해 주세요 (${ex}까지 쓸 수 있어요). 가입이나 로그인은 필요 없어요.\n${link}\n궁금한 점은 편하게 말씀해 주세요. 감사합니다.`,
  en: (p, n, link, ex) => `Hello${p ? " " + p : ""}, this is Uncle Day.\nPlease read and sign the partnership agreement for ${n} at the link below (valid until ${ex}). No sign-up or login is needed.\n${link}\nFeel free to reach out with any questions. Thank you!`
};
const ES_MSG_RV = {
  vi: (p, n, link, ex) => `Xin chào${p ? " " + p : ""}, đây là Uncle Day.\nĐây là bản nháp hợp đồng của ${n} để bạn xem xét (có hiệu lực đến ${ex}). Bản này chưa cần ký; khi hai bên đã thống nhất, chúng tôi sẽ báo để bạn ký trên cùng liên kết. Không cần đăng ký hay đăng nhập.\n${link}\nNếu có câu hỏi, xin cứ liên hệ với chúng tôi. Cảm ơn!`,
  ko: (p, n, link, ex) => `안녕하세요${p ? " " + p + "님" : ""}, 엉클데이입니다.\n${n} 계약서 검토용 초안이에요 (${ex}까지 쓸 수 있어요). 아직 서명하지 않아도 돼요. 내용이 정해지면 같은 링크로 서명 요청을 따로 알려 드릴게요. 가입이나 로그인은 필요 없어요.\n${link}\n궁금한 점은 편하게 말씀해 주세요. 감사합니다.`,
  en: (p, n, link, ex) => `Hello${p ? " " + p : ""}, this is Uncle Day.\nThis is a draft of the agreement for ${n}, for your review (valid until ${ex}). You do not need to sign yet; once the content is settled we will let you know to sign on the same link. No sign-up or login is needed.\n${link}\nFeel free to reach out with any questions. Thank you!`
};
const esZalo = z => { z = String(z || "").trim(); if (/^https?:\/\//i.test(z)) return z; const n = z.replace(/[^\d]/g, ""); return n ? `https://zalo.me/${n}` : ""; };
async function esLinkShow(o) {
  let c = o.c;
  if (!c && o.group) { if (typeof cgLoad === "function") await cgLoad(); const g = (typeof CG !== "undefined" ? CG.groups : []).find(x => x.id === o.group); c = (g && g.info) || {}; if (!o.name) o.name = (g && ((g.info && g.info.legalName) || g.name)) || "그룹"; }
  if (!c) { const r = await sb.from("shop_private").select("contract").eq("shop_id", o.shopId).maybeSingle(); c = (r.data && r.data.contract) || {}; }
  const name = o.name || c.legalName || esShopName(o.shopId), link = `${ES_BASE}/contract.html#${o.key}`;
  const ex = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(o.expires));
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 85;
  d.innerHTML = `<div class="modal" style="width:min(620px,calc(100% - 24px))"><h2>🔗 서명 링크 · ${esc(name)} <small class="hint">v${o.version}</small></h2>
    <p class="es-warnb">이 링크는 지금 한 번만 보여요. 닫기 전에 복사해 주세요 (잃어버리면 '링크 다시 만들기').</p>
    <input class="es-link" id="esL" readonly value="${esc(link)}"><div class="es-acts" style="margin-top:6px"><button class="btn sm" id="esCL">📋 링크 복사</button><span class="es-note">${esc(ex)} 까지 · 자동으로 보내지 않아요</span></div>
    ${o.group ? `<label class="ck-row top" style="margin:8px 0 10px"><input type="checkbox" id="esSup" ${o.sup ? "checked" : ""}><span>이전에 업체별로 각각 보낸 계약서는 무효라는 안내를 메시지에 넣기</span></label>` : ""}
    <label class="f"><span>안내 문구 언어</span><select id="esLg"><option value="vi">베트남어</option><option value="ko">한국어</option><option value="en">영어</option></select></label>
    <textarea class="es-msg" id="esM"></textarea>
    <div class="es-acts" style="margin-top:8px"><button class="btn main" id="esCM">📋 문구 복사 (링크 포함)</button><button class="btn" id="esZ">💬 잘로 열기</button><button class="btn" id="esW">🟢 왓츠앱 열기</button></div>
    <div class="es-box" style="margin-top:10px"><label class="f"><span>✉️ 이메일로 보내기 (최대 3명 · 쉼표로 구분)</span><input id="esMl" type="text" inputmode="email" autocomplete="off" placeholder="name@example.com"></label><div class="es-acts" style="margin-top:6px"><button class="btn main" id="esMs">✉️ 이메일 보내기</button><span class="es-note" id="esMst">위 문구와 링크가 그대로 가요 · 누를 때만 보내요</span></div></div>
    <p class="es-note">잘로는 문구를 복사해 대화창을 열어요 (붙여넣기만 하면 돼요). 왓츠앱은 문구가 채워진 채로 열려요. 업체 연락처는 업체 정보의 계약 칸에 있는 것을 써요.</p>
    <div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
  document.body.appendChild(d);
  const lg = d.querySelector("#esLg"), ta = d.querySelector("#esM"); lg.value = c.msgLang && ES_MSG[c.msgLang] ? c.msgLang : "vi";
  const sp = d.querySelector("#esSup");
  const fill = () => { ta.value = (o.review ? ES_MSG_RV : ES_MSG)[lg.value](c.person || "", name, link, ex) + (sp ? cgNoteTxt(lg.value, sp.checked) : ""); }; fill(); lg.onchange = fill; if (sp) sp.onchange = fill;
  const copy = async (txt, ok) => { try { await navigator.clipboard.writeText(txt); toast(ok || "복사했어요 📋"); } catch (e) { toast("복사하지 못했어요 · 직접 선택해서 복사해 주세요"); } };
  const open = url => { window.open(url, "_blank", "noopener,noreferrer"); };   // 엉클데이 주소가 업체 쪽에 따라가지 않게 (Referer 없음)
  d.querySelector("#esCL").onclick = () => copy(link, "링크를 복사했어요 📋");
  d.querySelector("#esCM").onclick = () => copy(ta.value, "문구를 복사했어요 📋");
  d.querySelector("#esZ").onclick = () => { const u = esZalo(c.zalo); if (!u) { toast("잘로 번호가 없어요 · 업체 정보의 계약 칸에 적어 주세요"); return; } copy(ta.value, "문구를 복사했어요 📋 잘로 대화창에 붙여넣기만 하세요"); open(u); };
  d.querySelector("#esW").onclick = () => { const n = String(c.phone || "").replace(/[^\d]/g, ""); if (!n) { toast("왓츠앱 번호(전화)가 없어요 · 업체 정보의 계약 칸에 적어 주세요"); return; } open(`https://wa.me/${n}?text=${encodeURIComponent(ta.value)}`); };
  const ml = d.querySelector("#esMl"), ms = d.querySelector("#esMs"), mst = d.querySelector("#esMst");
  ml.value = String(c.email || "").split(/[,;\s]+/).filter(x => /@/.test(x)).slice(0, 3).join(", ");   // 계약 칸의 이메일 (화면에서만 읽어요)
  ms.onclick = async () => {
    const to = ml.value.split(/[,;\s]+/).map(x => x.trim()).filter(Boolean);
    if (!to.length || to.length > 3 || to.some(x => !/^[^\s@]+@[^\s@]+\.[A-Za-z]{2,}$/.test(x))) { toast("받는 이메일을 확인해 주세요 (최대 3명)"); return; }
    if (!confirm(`${to.length}명에게 이메일로 보낼까요?\n(${to.map(x => x.replace(/^(.).*(@.*)$/, "$1***$2")).join(", ")})`)) return;
    ms.disabled = true; ms.textContent = "보내는 중…";
    try {
      const r = await sb.functions.invoke("contract-mail", { body: { to, lang: lg.value, name, text: ta.value, link, review: !!o.review } });
      let j = r.data || {}, code = 0;
      if (r.error) { const cx = r.error.context; code = cx && cx.status || 0; if (cx && typeof cx.json === "function") { try { j = await cx.json(); } catch (e) { /* 본문 없음 */ } } }
      if (r.error || j.error) throw new Error(j.error || (code === 404 ? "contract-mail 함수가 아직 배포되지 않았어요 (Supabase → Edge Functions)" : code === 401 ? "로그인이 만료됐어요 · 관리자 페이지를 새로고침해 주세요" : code === 403 ? "관리자 계정만 보낼 수 있어요" : code >= 500 ? "서버 오류예요 (Supabase → Edge Functions → contract-mail → Logs 를 확인해 주세요)" : "함수를 못 불렀어요 · " + (r.error.message || "contract-mail 배포를 확인해 주세요")));
      if (j.dry) { mst.textContent = "메일 키가 아직 없어서 보내지 않았어요 (Supabase 비밀값 확인)"; toast("메일 설정이 없어서 보내지 않았어요"); }
      else if (j.sent) { mst.textContent = `✅ ${j.sent}명에게 보냈어요${j.failed ? ` · ${j.failed}명 실패` : ""}`; toast("이메일을 보냈어요 ✉️"); }
      else throw new Error("보내지 못했어요");
    } catch (e) { mst.textContent = "⚠ " + (e.message || e); toast("이메일을 보내지 못했어요"); }
    ms.disabled = false; ms.textContent = "✉️ 이메일 다시 보내기";
  };
  d.querySelector("[data-no]").onclick = () => { d.remove(); if (typeof TAB !== "undefined" && TAB === "esign") drawEsign(); };
}
// 계약서 창에서 보여 줄 상태 한 줄 (이 업체의 가장 최근 전자서명 계약)
async function esBadge(shopId) {
  try {
    let r = await sb.from("contracts").select("version,status,expires_at,signed_at,signer_name,first_opened_at,is_test,group_id").eq("shop_id", shopId).order("created_at", { ascending: false }).limit(1);
    let x = r.data && r.data[0];
    if (!x) {   // 그룹 계약으로 적용된 업체인지도 살펴요
      const cv = await sb.from("contract_shops").select("contract_id").eq("shop_id", shopId).limit(50);
      const ids = (cv.data || []).map(v => v.contract_id);
      if (ids.length) { r = await sb.from("contracts").select("version,status,expires_at,signed_at,signer_name,first_opened_at,is_test,group_id").in("id", ids).order("created_at", { ascending: false }).limit(1); x = r.data && r.data[0]; }
    }
    if (!x) return "";
    const st = esState(x), [lb] = ES_ST[st] || [st];
    return `✍️ ${x.group_id ? "🏢 그룹 계약 " : "전자서명 "}v${x.version}${x.is_test ? " (🧪 테스트)" : ""}: <b>${lb}</b>${st === "signed" ? " · " + esc(x.signer_name || "") + " · " + esc(dt(x.signed_at)) : st === "opened" ? " · 아직 서명 전이에요" : ""} · <a href="#esign" data-es-go>계약 탭에서 보기</a>`;
  } catch (e) { return ""; }
}

/* ---------- 서명 증거 · 서명본 PDF ---------- */
async function esEvidence(id) {
  const x = await sb.from("contracts").select("id,shop_id,group_id,version,lang,signed_at,signer_name,signer_title,sign_method,sign_lang,sign_ip,sign_ua,sign_hdr,sign_hash,body_hash,ud_signer,ud_signed_at,sign_image").eq("id", id).maybeSingle();
  if (x.error || !x.data) { dbErr(x.error || { message: "없어요" }, "증거 보기"); return; }
  const v = await sb.rpc("contract_verify", { p_id: id }); const m = v.data || {}; const r = x.data;
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 90;
  d.innerHTML = `<div class="modal" style="width:min(640px,calc(100% - 24px))"><h2>🔍 서명 증거 · ${esc(esName(r))} v${r.version}</h2>
    <table class="es-tb"><tbody>${[["서명자", `${esc(r.signer_name)} · ${esc(r.signer_title)}`], ["서명 시각", esc(esFull(r.signed_at)) + `<br><span class="es-note">${esc(r.signed_at)}</span>`], ["서명 방식 · 화면 언어", `${r.sign_method === "type" ? "이름 입력" : "손으로 그림"} · ${esc(r.sign_lang || "-")}`], ["IP", esc(r.sign_ip || "")], ["원본 헤더", esc(JSON.stringify(r.sign_hdr || {}))], ["기기", esc(r.sign_ua || "")], ["계약서 해시", `<code style="word-break:break-all">${esc(r.body_hash)}</code>`], ["서명 당시 해시", `<code style="word-break:break-all">${esc(r.sign_hash || "")}</code>`], ["내용 일치", m.match === true ? `<b style="color:#14683d">✅ 내용 일치</b> <span class="es-note">(저장된 값 · 지금 다시 계산한 값 · 서명 당시 값이 모두 같아요)</span>` : `<b class="es-warnb">❌ 내용이 달라졌어요</b>`], ["엉클데이 서명", esc(r.ud_signer || "(없음)") + (r.ud_signed_at ? " · " + esc(esFull(r.ud_signed_at)) : "")]].map(([a, b]) => `<tr><th>${a}</th><td>${b}</td></tr>`).join("")}</tbody></table>
    <img class="es-sig" alt="" src="${esc(r.sign_image)}">
    <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-pdf>📄 서명본 PDF</button></div></div>`;
  document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove(); d.querySelector("[data-pdf]").onclick = () => esPdf(id);
}
const ES_CERT = { // 서명 확인서 라벨 (한국어 · 베트남어 · 영어를 한 줄에)
  title: "전자서명 확인서 · Giấy xác nhận chữ ký điện tử · Electronic Signature Certificate",
  rows: [["계약서 · Hợp đồng · Agreement", "agr"], ["업체 · Đối tác · Partner", "shop"], ["서명자 · Người ký · Signer", "who"], ["서명 시각 · Thời gian ký · Signed at", "at"], ["서명 방식 · Cách ký · Method", "how"], ["IP · IP · IP", "ip"], ["기기 · Thiết bị · Device", "ua"], ["계약서 해시 (SHA-256) · Mã băm · Contract hash", "hash"], ["서명 당시 해시 · Mã băm lúc ký · Hash at signing", "shash"], ["내용 일치 · Nội dung khớp · Content match", "match"], ["엉클데이 서명 · Chữ ký Uncle Day · Uncle Day signature", "ud"]],
  note: "이 확인서는 서명하는 순간 서버가 직접 기록한 정보예요. · Thông tin trên giấy này do máy chủ ghi lại tại thời điểm ký. · The details above were recorded by the server at the moment of signing."
};
// 소개 용역형 서명본: 본문 서명 칸에 서명 그림 · 이름 · 직함 · 서명일을 채워요 (표시용 · 계약 내용 해시와 무관 · 형광펜은 CSS 로 없어요)
function esFillSigCells(html, r, shopName) {
  if (r.ctype !== "intro") return html;
  const d = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html").body.firstChild;
  const day = ts => ts ? new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(ts)) : "";
  const img = s => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s || "") ? `<img src="${s}" alt="">` : "";
  const put = (sel, h) => d.querySelectorAll(sel).forEach(e => { e.innerHTML = h; });
  put(".ct-s-sig", img(r.sign_image)); put(".ct-s-name", esc(r.signer_name || "")); put(".ct-s-title", esc(r.signer_title || "")); put(".ct-s-date", esc(day(r.signed_at))); put(".ct-s-seal", "");
  put(".ct-a-sig", img(r.ud_sign_image)); put(".ct-a-date", esc(day(r.ud_signed_at)));
  return d.innerHTML;
}
async function esPdf(id) {
  const w = window.open("", "_blank"); if (!w) { toast("팝업이 막혔어요 · 팝업을 허용해 주세요"); return; }
  w.document.write("<p style='font:16px system-ui;padding:24px'>서명본을 만드는 중…</p>");
  try {
    const x = await sb.from("contracts").select("*").eq("id", id).maybeSingle(); if (x.error || !x.data) throw x.error || new Error("없어요");
    const r = x.data; if (!r.signed_at) throw new Error("아직 서명 전이에요");
    if (r.group_id) { if (typeof cgLoad === "function") await cgLoad(); if (!ES.cover[r.id]) { const cs = await sb.from("contract_shops").select("shop_id").eq("contract_id", r.id); ES.cover[r.id] = (cs.data || []).map(v => v.shop_id); } }
    const v = (await sb.rpc("contract_verify", { p_id: id })).data || {};
    const name = esName(r), appl = esCover(r).map(esShopName), pic = s => /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(s || "") ? `<img src="${s}" alt="">` : `<span class="blank">&nbsp;</span>`;
    const vals = { agr: `Uncle Day Partner Agreement · v${r.version} · ${esc(r.lang)} · ${esc(String(r.id).slice(0, 8))}`, shop: esc(name) + (appl.length ? `<br><small>적용 업체 · Cửa hàng áp dụng · Applied shops (${appl.length}): ${esc(appl.join(", "))}</small>` : ""), who: `${esc(r.signer_name)} · ${esc(r.signer_title)}`,
      at: `${esc(esFull(r.signed_at))}<br><small>${esc(r.signed_at)}</small>`, how: `${r.sign_method === "type" ? "이름 입력 · Gõ tên · Typed name" : "직접 그림 · Vẽ tay · Drawn"} (${esc(r.sign_lang || "-")})`,
      ip: esc(r.sign_ip || ""), ua: esc(r.sign_ua || ""), hash: `<code>${esc(r.body_hash)}</code>`, shash: `<code>${esc(r.sign_hash || "")}</code>`,
      match: v.match === true ? "✔ 일치 · Khớp · Match" : "✘ 불일치 · Không khớp · MISMATCH", ud: `${esc(r.ud_signer || "-")}${r.ud_signed_at ? " · " + esc(esFull(r.ud_signed_at)) : ""}` };
    const fname = `UncleDay_${name.replace(/[\\/:*?"<>|]+/g, " ").trim()}_v${r.version}_signed`;
    w.document.open();
    w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(fname)}</title><style>
      @page{size:A4;margin:16mm 16mm 18mm;@bottom-center{content:"Uncle Day Partner Agreement  -  " counter(page) " / " counter(pages);font-size:8pt;color:#999}}
      *{box-sizing:border-box}body{margin:0;font:12.5px/1.7 "Noto Sans KR","Malgun Gothic","Be Vietnam Pro",Arial,sans-serif;color:#1f2328;-webkit-print-color-adjust:exact;print-color-adjust:exact}
      h2{text-align:center;font-size:19px;margin:0 0 2px}h2+p{text-align:center;color:#6b7280;margin:0 0 16px;font-size:11.5px;letter-spacing:.04em}
      h3{font-size:13.5px;margin:16px 0 4px;padding-top:4px;border-top:1px solid #eceff3;break-after:avoid}p{margin:4px 0}ol,ul{margin:3px 0;padding-left:20px}li{margin:2px 0}
      blockquote{margin:4px 0 6px;padding:5px 10px;background:#f6f7f9;border-left:3px solid #1f7a4d;color:#4b5563;font-size:12px}table{border-collapse:collapse;width:100%}td,th{border:1px solid #d9dde2;padding:4px 7px;vertical-align:top;text-align:left}
      .ct-chg{background:none;text-decoration:none}.ct-del{display:none}.ct-sign{display:inline;color:inherit}.ct-sigtb th{background:#f6f7f9;white-space:nowrap}.ct-sigtb img{height:52px;max-width:100%;object-fit:contain;display:block}
      li,blockquote,tr{break-inside:avoid}.html2pdf__page-break{break-after:page;height:0;border:0;margin:0}
      .sigs{break-before:page;break-inside:avoid}.sigs h2{margin-bottom:14px}.cols{display:flex;gap:18px}.col{flex:1;border:1px solid #d9dde2;border-radius:8px;padding:14px;break-inside:avoid}.col h4{margin:0 0 8px;font-size:13px}
      .col img{height:72px;max-width:100%;object-fit:contain;display:block;border-bottom:1px solid #aaa;margin:6px 0}.blank{display:block;height:72px;border-bottom:1px solid #aaa;margin:6px 0}.col small{color:#6b7280}
      .cert{break-before:page;break-inside:avoid}.cert table td:first-child{width:34%;background:#f6f7f9;font-weight:700;font-size:11.5px}.cert td{font-size:11.5px;word-break:break-all}.cert code{font:10.5px/1.4 Consolas,monospace}.cert .sg img{height:56px}.note{margin-top:12px;color:#6b7280;font-size:11px}
    </style></head><body>
    <div class="body">${esFillSigCells(esClean(r.body_html), r, name)}</div>
    <section class="sigs"><h2>전자서명 · Chữ ký điện tử · Electronic Signatures</h2><div class="cols">
      <div class="col"><h4>Uncle Day (엉클데이)</h4>${pic(r.ud_sign_image)}<div><b>${esc(r.ud_signer || "")}</b>${r.ud_title ? " · " + esc(r.ud_title) : ""}</div><small>${esc(r.ud_signed_at ? esFull(r.ud_signed_at) : "")}</small></div>
      <div class="col"><h4>${esc(name)}</h4>${pic(r.sign_image)}<div><b>${esc(r.signer_name)}</b> · ${esc(r.signer_title)}</div><small>${esc(esFull(r.signed_at))}</small></div></div></section>
    <section class="cert"><h2>${esc(ES_CERT.title.split(" · ")[0])}</h2><p>${esc(ES_CERT.title.split(" · ").slice(1).join(" · "))}</p>
      <table><tbody>${ES_CERT.rows.map(([l, k]) => `<tr><td>${esc(l)}</td><td>${vals[k]}</td></tr>`).join("")}</tbody></table>
      <div class="col sg" style="margin-top:12px;border:0;padding:0">${pic(r.sign_image)}</div><p class="note">${esc(ES_CERT.note)}</p></section>
    <script>addEventListener("load",function(){setTimeout(function(){focus();print()},500)})<\/script></body></html>`);
    w.document.close();
  } catch (e) { try { w.close(); } catch (_) {} dbErr(e, "서명본 PDF"); }
}

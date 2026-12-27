/* 🏢 운영 회사(그룹) 계약 (관리자 · universe148)
   - 한 회사가 운영하는 업체 여러 곳(예: 같은 회사의 지점들)을 계약서 한 장으로 맺어요
   - 그룹의 회사 정보 · 연락처는 DB 표 contract_groups(관리자(full)만 읽어요)에만 저장돼요 · 이 파일 · 저장소에는 값이 없어요
   - 업체 한 곳은 그룹 하나에만 속해요 (contract_group_shops.shop_id 가 기본키)
   - 서명 끝난 계약이 있는 업체는 그룹에 못 넣어요 · 서명 대기 중인 계약은 '취소하고 넣기'를 눌러야 취소돼요 (이중 계약 방지)
   - 정산은 업체 단위 그대로예요 (정산서에 '같은 그룹' 표시만 붙여요)
   - 현장 영업 계정에는 보이지 않아요 */
const CG = { groups: [], mem: [], loaded: false, err: "", busy: null };
(function css() {
  if (document.getElementById("cgCss")) return;
  const s = document.createElement("style"); s.id = "cgCss";
  s.textContent = `.cg-wrap{display:grid;grid-template-columns:minmax(0,230px) minmax(0,1fr);gap:16px;align-items:start}@media (max-width:760px){.cg-wrap{grid-template-columns:1fr}}
  .cg-list{display:flex;flex-direction:column;gap:6px}.cg-list button{text-align:left;border:1px solid var(--line,#e5e7eb);background:#fff;border-radius:10px;padding:9px 11px;font:inherit;font-size:14px;cursor:pointer;min-height:44px}.cg-list button.on{border-color:#C45100;background:#fff4e8;font-weight:800}
  .cg-tb{width:100%;border-collapse:collapse;font-size:13.5px}.cg-tb th,.cg-tb td{padding:7px 6px;border-bottom:1px solid var(--line,#e5e7eb);text-align:left;vertical-align:middle}.cg-tb th{font-size:12px;color:#6b7280;white-space:nowrap}.cg-tb input{width:90px;font:inherit;padding:6px 8px;border:1px solid #cfd4da;border-radius:8px}
  .cg-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:700;background:#eef0f3;white-space:nowrap}.cg-chip.ok{background:#e1f4e8;color:#14683d}.cg-chip.info{background:#e5efff;color:#1f4fa8}.cg-chip.off{background:#eceff3;color:#6b7280}.cg-chip.grp{background:#fff0dd;color:#8a4b00}
  .cg-box{border:1px solid var(--line,#e5e7eb);border-radius:12px;padding:12px;margin:10px 0}.cg-note{font-size:12.5px;color:#6b7280}.cg-warn{color:#b42318;font-weight:700}
  .cg-acts{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.cg-shops{display:flex;flex-direction:column;gap:6px;margin:6px 0}.cg-shops label{display:flex;gap:8px;align-items:center;font-size:14px;min-height:36px}
  .ct-paper table.cg-appx{border-collapse:collapse;width:100%;font-size:12.5px;margin:6px 0}.ct-paper table.cg-appx th,.ct-paper table.cg-appx td{border:1px solid #d9dde2;padding:4px 8px;text-align:left;vertical-align:top}.ct-paper table.cg-appx th{background:#f6f7f9}.ct-paper .cg-intro{background:#f6f7f9;border-left:3px solid #1f7a4d;padding:6px 10px}
  @media (max-width:640px){.cg-tb thead{display:none}.cg-tb,.cg-tb tbody,.cg-tb tr,.cg-tb td{display:block;width:100%}.cg-tb tr{border:1px solid var(--line,#e5e7eb);border-radius:10px;margin:0 0 8px;padding:6px 4px}.cg-tb td{border:0;padding:3px 8px}}`;
  document.head.appendChild(s);
})();

/* ---------- 불러오기 · 찾기 ---------- */
async function cgLoad(force) {
  if (CG.loaded && !force) return CG;
  if (CG.busy && !force) return CG.busy;
  CG.busy = (async () => {
    try {
      const [a, b] = await Promise.all([
        sb.from("contract_groups").select("id,name,commission_rate,info,created_at").order("created_at"),
        sb.from("contract_group_shops").select("shop_id,group_id,rate_override").order("shop_id")]);
      const er = a.error || b.error;
      if (er) { CG.err = /relation|does not exist|schema cache|permission/i.test(er.message || "") ? "아직 DB 준비가 안 됐어요 · Supabase에서 universe148 을 실행해 주세요" : (er.message || "불러오지 못했어요"); CG.groups = []; CG.mem = []; }
      else { CG.err = ""; CG.groups = a.data || []; CG.mem = b.data || []; }
    } catch (e) { CG.err = "불러오지 못했어요"; CG.groups = []; CG.mem = []; }
    CG.loaded = true; CG.busy = null; return CG;
  })();
  return CG.busy;
}
const cgShopName = id => { const s = (typeof shops !== "undefined" ? shops : []).find(x => x.id === id); return s ? (s.name.ko || s.name.vi || s.name.en || id) : id; };
const cgMemOf = id => CG.mem.find(m => m.shop_id === id) || null;
const cgOf = id => { const m = cgMemOf(id); return m ? CG.groups.find(g => g.id === m.group_id) || null : null; };
const cgShopsOf = gid => CG.mem.filter(m => m.group_id === gid);
const cgRate = (g, m) => (m && m.rate_override != null ? +m.rate_override : g && g.commission_rate != null ? +g.commission_rate : null);
// 정산서 · 목록 옆에 붙이는 '같은 그룹' 표시 (그룹을 아직 못 불러왔으면 빈 글자)
function cgTag(shopId) {
  if (!CG.loaded || !shopId) return "";
  const g = cgOf(shopId); return g ? ` <span class="cg-chip grp" title="같은 운영 회사(그룹)">🏢 ${esc(g.name)}</span>` : "";
}
// 그룹 계약서가 적용 업체에 어떻게 보이는지: 서명 완료 > 서명 대기 > 없음 (🧪 테스트 계약은 빼요)
function cgShopState(shopId) {
  const rows = (typeof ES !== "undefined" && ES.rows ? ES.rows : []).filter(r => !r.is_test && ((r.shop_id === shopId) || (ES.cover && ES.cover[r.id] && ES.cover[r.id].includes(shopId))));
  const st = r => (typeof esState === "function" ? esState(r) : r.status);
  const s = rows.find(r => st(r) === "signed"); if (s) return { k: "signed", r: s };
  const o = rows.find(r => ["sent", "opened"].includes(st(r))); if (o) return { k: "open", r: o };
  return { k: "none", r: null };
}
const cgStateChip = k => k === "signed" ? `<span class="cg-chip ok">✅ 계약됨</span>` : k === "open" ? `<span class="cg-chip info">📨 서명 대기</span>` : `<span class="cg-chip off">계약 없음</span>`;

/* ---------- PDF 임시 링크 끊기 (보낸 기록은 남기고 저장소 파일만 지워요) ---------- */
async function cgRevokePdfs(kind, id) {
  try {
    let obj, g = null;
    if (kind === "group") { g = CG.groups.find(x => x.id === id); obj = g ? { ...(g.info || {}) } : null; }
    else { const r = await sb.from("shop_private").select("contract").eq("shop_id", id).maybeSingle(); obj = (r.data && r.data.contract) || null; }
    if (!obj) return 0;
    const sends = Array.isArray(obj.sends) ? obj.sends : [];
    const paths = sends.filter(x => x && x.path && !x.revoked).map(x => x.path);
    if (!paths.length) return 0;
    const rm = await sb.storage.from("files").remove(paths); if (rm.error) throw rm.error;
    const now = new Date().toISOString();
    obj.sends = sends.map(x => x && x.path && !x.revoked ? { ...x, revoked: now } : x);
    if (kind === "group") { const r = await sb.rpc("cgroup_save", { p_id: g.id, p_name: g.name, p_rate: g.commission_rate, p_info: obj }); if (r.error) throw r.error; g.info = obj; }
    else {
      const r = await sb.from("shop_private").upsert({ shop_id: id, contract: obj }, { onConflict: "shop_id" }); if (r.error) throw r.error;
      if (typeof PRIV !== "undefined" && PRIV[id] && PRIV[id].contract) PRIV[id].contract.sends = obj.sends;
    }
    return paths.length;
  } catch (e) { console.error(e); toast("PDF 링크를 끊지 못했어요 (" + ((e && e.message) || "오류") + ")", 5000); return -1; }
}

/* ---------- 업체를 그룹에 넣기 · 빼기 (규칙은 DB 가 지켜요 · 여기는 안내) ---------- */
async function cgJoin(shopId, gid, rateOv) {
  let r = await sb.rpc("cgroup_set_shop", { p_shop: shopId, p_group: gid, p_rate_override: rateOv == null || rateOv === "" ? null : +rateOv, p_cancel_open: false });
  const m = r.error && /서명 대기 중인 계약서가 (\d+) 건/.exec(r.error.message || "");
  if (m) {
    if (!confirm(`「${cgShopName(shopId)}」에 서명 전인 계약서가 ${m[1]}건 있어요.\n\n이 업체를 그룹에 넣으려면 그 계약서를 취소해야 해요.\n· 취소해도 보낸 날짜 · 열람 기록은 그대로 남아요\n· 이미 보낸 서명 링크는 열리지 않게 돼요\n· PDF 임시 링크도 함께 끊어요\n\n취소하고 그룹에 넣을까요?`)) return false;
    r = await sb.rpc("cgroup_set_shop", { p_shop: shopId, p_group: gid, p_rate_override: rateOv == null || rateOv === "" ? null : +rateOv, p_cancel_open: true });
    if (!r.error) await cgRevokePdfs("shop", shopId);
  }
  if (r.error) { alert("그룹에 넣지 못했어요.\n\n" + (r.error.message || "")); return false; }
  CG.loaded = false; await cgLoad(true); if (typeof ES !== "undefined") ES.loaded = false;
  return true;
}
async function cgLeave(shopId) {
  const r = await sb.rpc("cgroup_set_shop", { p_shop: shopId, p_group: null, p_rate_override: null, p_cancel_open: false });
  if (r.error) { alert("그룹에서 빼지 못했어요.\n\n" + (r.error.message || "")); return false; }
  CG.loaded = false; await cgLoad(true); return true;
}

/* ---------- 계약서 본문: 그룹 계약 문구와 별지 A (적용 업체 목록) ---------- */
const CG_T = {
  ko: {
    intro: n => `<p class="cg-intro">※ 이 계약은 ${n}가 운영하는 <b>별지 A (적용 업체 목록)</b>의 모든 업체에 함께 적용됩니다. 이 계약에서 &quot;파트너&quot;는 ${n}를 뜻하고, 파트너의 매장 · 서비스 · 가격 · 예약은 별지 A의 각 업체의 것을 뜻합니다. 예약 · 수수료 · 정산은 예약이 이루어진 업체별로 구분해 알립니다. 수수료율은 별지 A에 적은 업체별 수수료율을 따릅니다. 적용 업체를 더하거나 빼려면 양쪽이 서면(메시지 포함)으로 합의합니다.</p>`,
    h: "별지 A. 적용 업체 목록", cols: ["번호", "업체", "주소", "수수료율"], base: r => `수수료율 기본 ${r}%`,
    sup: "※ 이 계약서를 보내기 전에 업체별로 각각 보낸 계약서는 이 그룹 계약서로 대체되며, 서명되지 않았으므로 효력이 없습니다."
  },
  vi: {
    intro: n => `<p class="cg-intro">※ Hợp đồng này áp dụng chung cho tất cả các cửa hàng do ${n} vận hành trong <b>Phụ lục A (Danh sách cửa hàng áp dụng)</b>. Trong hợp đồng này, &quot;Đối tác&quot; là ${n}; cửa hàng, dịch vụ, giá và lượt đặt của Đối tác là của từng cửa hàng trong Phụ lục A. Lượt đặt, hoa hồng và đối soát được thông báo riêng theo từng cửa hàng nơi lượt đặt phát sinh. Tỷ lệ hoa hồng theo từng cửa hàng ghi trong Phụ lục A. Muốn thêm hoặc bớt cửa hàng áp dụng, hai bên thỏa thuận bằng văn bản (bao gồm tin nhắn).</p>`,
    h: "Phụ lục A. Danh sách cửa hàng áp dụng", cols: ["STT", "Cửa hàng", "Địa chỉ", "Tỷ lệ hoa hồng"], base: r => `Tỷ lệ hoa hồng mặc định ${r}%`,
    sup: "※ Các hợp đồng đã gửi riêng cho từng cửa hàng trước hợp đồng này được thay thế bằng hợp đồng nhóm này; vì chưa được ký nên không có hiệu lực."
  },
  en: {
    intro: n => `<p class="cg-intro">※ This agreement applies to all of the shops operated by ${n} that are listed in <b>Schedule A (Applicable Shops)</b>. In this agreement, "Partner" means ${n}, and the Partner's shops, services, prices and bookings mean those of each shop in Schedule A. Bookings, commissions and settlements are reported separately for the shop where the booking was made. The commission rate for each shop is the rate shown in Schedule A. To add or remove a shop, both parties agree in writing (messages included).</p>`,
    h: "Schedule A. Applicable Shops", cols: ["No.", "Shop", "Address", "Commission rate"], base: r => `Default commission rate ${r}%`,
    sup: "※ Agreements previously sent separately to each shop are replaced by this group agreement. They were not signed and have no effect."
  }
};
// 안내 문구 (업체에 함께 보내는 메시지) — '이전에 각각 보낸 계약서는 무효'
const CG_NOTE = {
  ko: "※ 이전에 업체별로 각각 보내 드린 계약서는 이번 그룹 계약서로 대체되며, 서명 전이라 무효예요. 이번 계약서 한 장으로 진행해 주세요.",
  vi: "※ Các hợp đồng đã gửi riêng cho từng cửa hàng trước đây được thay bằng hợp đồng nhóm này và không còn hiệu lực. Xin vui lòng chỉ ký hợp đồng mới này.",
  en: "※ The agreements we sent separately to each shop earlier are replaced by this group agreement and are no longer valid. Please sign this one only."
};
const cgNoteTxt = (lang, on) => on ? "\n\n" + (CG_NOTE[lang] || CG_NOTE.ko) : "";
// html: ctFill 로 채운 계약서 한 언어분 · rows: [{id, name, addr, rate}] · base: 그룹 기본 수수료율 · sup: 이전 계약서 무효 문구를 넣을지
function ctGroupify(html, lang, g, rows, base, sup) {
  const T = CG_T[lang] || CG_T.ko, nm = esc(g.nameShow || g.name);
  const intro = T.intro(nm);
  let h = String(html || "");
  // 첫 인사 문단('이하 …' / 'sau đây gọi là' / 'hereinafter') 바로 뒤에 넣어요 · 못 찾으면 제목 뒤
  const re = lang === "vi" ? /<p>[^<]*sau đây gọi là[\s\S]*?<\/p>/ : lang === "en" ? /<p>[^<]*(?:hereinafter|referred to as)[\s\S]*?<\/p>/i : /<p>[^<]*이하[\s\S]*?<\/p>/;
  const m = re.exec(h);
  h = m ? h.slice(0, m.index + m[0].length) + intro + h.slice(m.index + m[0].length) : intro + h;
  const rate = r => r == null ? "-" : r + "%";
  const tb = `<table class="cg-appx"><thead><tr>${T.cols.map(c => `<th>${esc(c)}</th>`).join("")}</tr></thead><tbody>${rows.map((r, i) => `<tr><td>${i + 1}</td><td>${esc(r.name)}</td><td>${esc(r.addr || "")}</td><td>${rate(r.rate)}</td></tr>`).join("")}</tbody></table>`;
  h += `<div class="cg-appx-box"><h3>${esc(T.h)}</h3>${base != null ? `<p>${esc(T.base(+base))}</p>` : ""}${tb}${sup ? `<p>${esc(T.sup)}</p>` : ""}</div>`;
  return h;
}
// 별지에 들어가는 업체 한 줄: 이름 · 주소는 그 언어 (없으면 다른 언어)
function cgApxRows(shopIds, g, lang) {
  return shopIds.map(id => {
    const s = (typeof shops !== "undefined" ? shops : []).find(x => x.id === id) || { name: {}, address: {} };
    const pick = o => (o && (o[lang] || o.vi || o.en || o.ko)) || "";
    return { id, name: pick(s.name) || id, addr: pick(s.address), rate: cgRate(g, cgMemOf(id)) };
  });
}

/* ---------- 업체 편집의 '운영 회사(그룹)' 칸 ---------- */
async function cgShopBox(shopId, isNew) {
  const box = document.getElementById("cgBox"); if (!box) return;
  if (isNew) { box.innerHTML = `<span class="cg-note">업체를 먼저 저장한 뒤에 그룹을 고를 수 있어요</span>`; return; }
  await cgLoad(); if (typeof esLoad === "function" && typeof ES !== "undefined" && !ES.loaded) { try { await esLoad(); } catch (e) {} }
  if (CG.err) { box.innerHTML = `<span class="cg-warn">${esc(CG.err)}</span>`; return; }
  const g = cgOf(shopId), st = g ? cgShopState(shopId) : null;
  box.innerHTML = g
    ? `<div class="cg-acts"><span class="cg-chip grp">🏢 ${esc(g.name)}</span>${cgStateChip(st.k)}
        <button type="button" class="btn sm" data-cg="send">📄 그룹 계약서 보내기</button><button type="button" class="btn sm" data-cg="manage">그룹 관리</button><button type="button" class="btn sm" data-cg="leave">그룹에서 빼기</button></div>
       <div class="cg-note">이 업체의 계약은 그룹 계약서 한 장으로 맺어요. 개별 계약서는 만들 수 없어요 (이중 계약 방지) · 정산은 업체 단위 그대로예요.</div>`
    : `<div class="cg-acts"><select id="cgPick"><option value="">그룹에 속하지 않음</option>${CG.groups.map(x => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>
        <button type="button" class="btn sm" data-cg="join">그룹에 넣기</button><button type="button" class="btn sm" data-cg="manage">🏢 그룹 관리 · 새 그룹</button></div>
       <div class="cg-note">같은 회사가 운영하는 업체는 그룹으로 묶으면 계약서를 한 번만 보내요. 바로 저장돼요 (아래 [저장]을 누르지 않아도 돼요).</div>`;
  box.querySelectorAll("[data-cg]").forEach(b => b.onclick = async () => {
    const a = b.dataset.cg;
    if (a === "manage") openCgroups(g ? g.id : null, () => cgShopBox(shopId, false));
    else if (a === "send") openCgroupSend(g.id);
    else if (a === "join") { const v = box.querySelector("#cgPick").value; if (!v) { toast("그룹을 먼저 골라 주세요"); return; } b.disabled = true; if (await cgJoin(shopId, v)) toast("그룹에 넣었어요 ✅"); cgShopBox(shopId, false); }
    else if (a === "leave") { if (!confirm("이 업체를 그룹에서 뺄까요?")) return; b.disabled = true; if (await cgLeave(shopId)) toast("그룹에서 뺐어요"); cgShopBox(shopId, false); }
  });
}
async function openCgroupSend(gid) {
  await cgLoad(true); if (typeof esLoad === "function") { try { await esLoad(); } catch (e) {} }
  const g = CG.groups.find(x => x.id === gid); if (!g) { toast("그룹을 찾을 수 없어요"); return; }
  if (!cgShopsOf(gid).length) { toast("그룹에 속한 업체가 없어요 · 먼저 업체를 넣어 주세요"); return; }
  if (typeof openContractSend !== "function") { toast("계약서 기능을 불러오는 중이에요 · 잠시 뒤 다시 눌러 주세요"); return; }
  openContractSend(null, null, { group: g });
}

/* ---------- 그룹 관리 창 ---------- */
const CG_FIELDS = [["legalName", "회사 정식 상호", ""], ["taxId", "세금번호 (MST)", ""], ["rep", "대표자 (선택 · 비우면 서명할 때 직접 적어요)", ""], ["legalAddr", "사업장 주소", ""], ["person", "담당자", ""], ["phone", "전화", "+84 …"], ["zalo", "잘로", "전화번호 또는 링크"], ["email", "이메일", ""], ["kakao", "카카오톡 / 기타 메신저", ""]];
async function openCgroups(focus, onClose) {
  if (typeof IS_FIELD === "function" && IS_FIELD()) return;
  await cgLoad(true); if (typeof esLoad === "function") { try { await esLoad(); } catch (e) {} }
  let cur = focus || null;   // 'new' 면 새 그룹
  const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 75;
  document.body.appendChild(d);
  const close = () => { d.remove(); if (onClose) onClose(); };
  const draw = () => {
    if (CG.err) { d.innerHTML = `<div class="modal" style="width:min(520px,calc(100% - 24px))"><h2>🏢 운영 회사 관리</h2><p class="cg-warn">${esc(CG.err)}</p><div class="btns"><button class="btn main" data-no>닫기</button></div></div>`; d.querySelector("[data-no]").onclick = close; return; }
    const g = cur && cur !== "new" ? CG.groups.find(x => x.id === cur) : null;
    if (cur && cur !== "new" && !g) cur = null;
    const info = (g && g.info) || {};
    const mems = g ? cgShopsOf(g.id) : [];
    const free = (typeof shops !== "undefined" ? shops : []).filter(s => !cgMemOf(s.id));
    d.innerHTML = `<div class="modal" style="width:min(980px,calc(100% - 24px));max-height:calc(100vh - 24px);overflow:auto"><h2>🏢 운영 회사(그룹) 관리 <small class="hint">같은 회사가 운영하는 업체를 묶어 계약서를 한 번만 보내요 · 관리자만 봐요</small></h2>
      <div class="cg-wrap"><div class="cg-list">${CG.groups.map(x => `<button type="button" data-g="${esc(x.id)}" class="${g && g.id === x.id ? "on" : ""}">🏢 ${esc(x.name)}<br><span class="cg-note">업체 ${cgShopsOf(x.id).length}곳</span></button>`).join("")}
        <button type="button" data-g="new" class="${cur === "new" ? "on" : ""}">＋ 새 그룹 만들기</button></div>
      <div>${cur ? `
        <div class="ct-grid"><label class="f"><span>그룹 이름 <em>*</em></span><input id="cgN" value="${esc(g ? g.name : "")}" maxlength="120" placeholder="예: 운영 회사 이름"></label>
          <label class="f"><span>기본 수수료율 (%)</span><input type="number" id="cgR" min="0" max="100" step="0.5" value="${g && g.commission_rate != null ? esc(g.commission_rate) : ""}" placeholder="예: 15"></label></div>
        <div class="cg-box"><div class="cg-note" style="margin-bottom:6px">회사 정보 · 계약서에 들어가요 (관리자만 읽는 표에 저장돼요 · 비워도 되는 칸은 계약서에서 숨겨져요)</div>
          <div class="ct-grid">${CG_FIELDS.map(([k, n, ph]) => `<label class="f"><span>${esc(n)}</span><input data-i="${k}" value="${esc(info[k] || "")}" placeholder="${esc(ph)}" autocomplete="off"></label>`).join("")}</div></div>
        <div class="cg-acts"><button type="button" class="btn main" data-a="save">${g ? "저장" : "그룹 만들기"}</button>
          ${g ? `<button type="button" class="btn" data-a="send">📄 그룹 계약서 만들기 · 보내기</button><button type="button" class="btn" data-a="del">그룹 지우기</button>` : ""}</div>
        ${g ? `<div class="cg-box"><h3 style="margin:0 0 6px">적용 업체 ${mems.length}곳</h3>
          ${mems.length ? `<table class="cg-tb"><thead><tr><th>업체</th><th>계약</th><th>수수료율 예외 (%)</th><th></th></tr></thead><tbody>${mems.map(m => `<tr><td><b>${esc(cgShopName(m.shop_id))}</b></td><td>${cgStateChip(cgShopState(m.shop_id).k)}</td>
            <td><input type="number" min="0" max="100" step="0.5" data-ov="${esc(m.shop_id)}" value="${m.rate_override != null ? esc(m.rate_override) : ""}" placeholder="기본 ${g.commission_rate != null ? esc(+g.commission_rate) : "-"}"></td>
            <td><button type="button" class="btn sm" data-out="${esc(m.shop_id)}">빼기</button></td></tr>`).join("")}</tbody></table><div class="cg-note">수수료율 예외는 비워 두면 그룹 기본값을 써요 · 이미 만든 계약서에는 영향이 없어요</div>` : `<div class="cg-note">아직 업체가 없어요</div>`}
          <div class="cg-acts" style="margin-top:8px"><input id="cgQ" placeholder="업체 이름 검색" style="min-width:160px;font:inherit;padding:8px 10px;border:1px solid #cfd4da;border-radius:8px"><select id="cgS" style="max-width:100%"></select><button type="button" class="btn sm" data-a="add">＋ 업체 넣기</button></div>
          <div class="cg-note">서명 끝난 계약서가 있는 업체는 넣을 수 없어요 · 서명 전인 계약서는 확인 뒤 취소하고 넣어요</div></div>` : `<div class="cg-note">새 그룹을 만들고 저장하면 업체를 넣을 수 있어요</div>`}
      ` : `<div class="empty">왼쪽에서 그룹을 고르거나 새 그룹을 만들어 주세요</div>`}</div></div>
      <div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
    d.querySelector("[data-no]").onclick = close;
    d.querySelectorAll("[data-g]").forEach(b => b.onclick = () => { cur = b.dataset.g; draw(); });
    const fillS = () => { const sel = d.querySelector("#cgS"); if (!sel) return; const t = (d.querySelector("#cgQ").value || "").trim().toLowerCase();
      sel.innerHTML = free.filter(s => !t || [s.name.ko, s.name.vi, s.name.en, s.id].some(v => String(v || "").toLowerCase().includes(t))).slice(0, 200).map(s => `<option value="${esc(s.id)}">${esc(s.name.ko || s.name.vi || s.name.en || s.id)}</option>`).join("") || `<option value="">(해당 없음)</option>`; };
    if (d.querySelector("#cgQ")) { d.querySelector("#cgQ").oninput = fillS; fillS(); }
    const bind = (a, f) => { const b = d.querySelector(`[data-a="${a}"]`); if (b) b.onclick = async () => { b.disabled = true; try { await f(); } finally { if (b.isConnected) b.disabled = false; } }; };
    bind("save", async () => {
      const name = d.querySelector("#cgN").value.trim(); if (!name) { toast("그룹 이름을 적어 주세요"); return; }
      const rv = d.querySelector("#cgR").value.trim(); if (rv !== "" && (+rv < 0 || +rv > 100)) { toast("수수료율은 0~100 사이예요"); return; }
      const ni = { ...info }; d.querySelectorAll("[data-i]").forEach(i => { const v = i.value.trim(); if (v) ni[i.dataset.i] = v; else delete ni[i.dataset.i]; });
      const r = await sb.rpc("cgroup_save", { p_id: g ? g.id : null, p_name: name, p_rate: rv === "" ? null : +rv, p_info: ni });
      if (r.error) { dbErr(r.error, "그룹 저장"); return; }
      await cgLoad(true); cur = r.data; toast("저장했어요 ✅"); draw();
    });
    bind("del", async () => { if (!confirm(`그룹 「${g.name}」을 지울까요?`)) return; const r = await sb.rpc("cgroup_delete", { p_id: g.id }); if (r.error) { alert("지우지 못했어요.\n\n" + (r.error.message || "")); return; } await cgLoad(true); cur = null; toast("지웠어요"); draw(); });
    bind("send", async () => { d.remove(); await openCgroupSend(g.id); });
    bind("add", async () => { const sid = d.querySelector("#cgS").value; if (!sid) { toast("넣을 업체를 골라 주세요"); return; } if (await cgJoin(sid, g.id)) { toast("그룹에 넣었어요 ✅"); draw(); } });
    d.querySelectorAll("[data-out]").forEach(b => b.onclick = async () => { if (!confirm(`「${cgShopName(b.dataset.out)}」을 그룹에서 뺄까요?`)) return; if (await cgLeave(b.dataset.out)) { toast("뺐어요"); draw(); } });
    d.querySelectorAll("[data-ov]").forEach(i => i.onchange = async () => {
      const v = i.value.trim(); if (v !== "" && (+v < 0 || +v > 100)) { toast("0~100 사이예요"); return; }
      const r = await sb.rpc("cgroup_set_rate", { p_shop: i.dataset.ov, p_rate: v === "" ? null : +v }); if (r.error) { dbErr(r.error, "수수료율 예외 저장"); return; }
      const m = cgMemOf(i.dataset.ov); if (m) m.rate_override = v === "" ? null : +v; toast("수수료율 예외를 저장했어요");
    });
  };
  draw();
}

/* 🏧 ATM 제보 (관리자 · universe129)
   - 손님이 /travel/atm/ 에서 남긴 '이 ATM에서 써 봤어요' 제보를 승인 · 거절해요 (승인된 것만 손님 화면에 숫자로 보여요)
   - 표의 판정(엉클데이 조사 · data/atm-matrix.json)은 제보가 덮어쓰지 않아요 → 어긋나면 이 화면에서만 '표와 어긋남'으로 알려 줘요
     (같은 카드 × 같은 ATM 에서 승인된 제보가 표와 반대인 것이 3건 이상이고, 표와 같은 제보보다 많을 때)
   - 이름 · 연락처는 받지 않아요 (제보에는 카드 · 결과 · 수수료 금액 · 기기 해시만) */
const AT = { rows: [], loaded: false, err: "", st: "pending", view: "list", sel: new Set(), M: null, D: null, byAtm: null };
(function css() {
  if (document.getElementById("atCss")) return;
  const s = document.createElement("style"); s.id = "atCss";
  s.textContent = `.at-tb{width:100%;border-collapse:collapse;font-size:13.5px}.at-tb th,.at-tb td{padding:8px;border-bottom:1px solid var(--line,#e5e7eb);text-align:left;vertical-align:top}
  .at-tb tr.mis td{background:#fff4e5}.at-chip{display:inline-block;padding:2px 9px;border-radius:999px;font-size:12.5px;font-weight:700;background:#eef0f3;white-space:nowrap}
  .at-chip.free{background:#e3f6ea;color:#14663b}.at-chip.fee{background:#fde8e6;color:#9b2c20}.at-chip.unk{background:#eceff2;color:#4b5663}
  .at-bar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0;align-items:center}.at-warn{color:#b42318;font-weight:700}.at-note{font-size:12.5px;color:#6b7280}
  @media (max-width:760px){.at-tb thead{display:none}.at-tb,.at-tb tbody,.at-tb tr,.at-tb td{display:block;width:100%}.at-tb tr{border:1px solid var(--line,#e5e7eb);border-radius:12px;margin:0 0 10px;padding:6px}.at-tb td{border:0;padding:3px 6px}}`;
  document.head.appendChild(s);
})();
// v3 표: card.v[은행] = free | cond | fee (cond 는 무료 쪽으로 봐요) · 표가 서로 다른 칸(conflicts)은 resolved 전까지 확인 필요
const atVerdict = (card, bank) => {
  if (!card || !bank) return "unk";
  const x = ((AT.M && AT.M.conflicts) || []).find(c => c.kind === "verdict" && c.card === card.id && c.bank === bank);
  const v = x ? x.resolved : (card.v || {})[bank];
  return v === "free" || v === "cond" ? "free" : v === "fee" ? "fee" : "unk";
};
const atCard = id => AT.M && AT.M.cards.find(c => c.id === id);
const atBankName = k => (AT.M && AT.M.banks[k] && AT.M.banks[k].ko) || k || "은행 미확인";
async function atLoad() {
  const r = await sb.from("atm_reports").select("id,atm_id,card_id,result,fee_vnd,bank,expect,status,created_at,decided_at").order("created_at", { ascending: false }).limit(1000);
  if (r.error) { AT.err = /relation|does not exist|schema cache|permission/i.test(r.error.message || "") ? "아직 DB 준비가 안 됐어요 · Supabase에서 universe129 를 실행해 주세요" : (r.error.message || "불러오지 못했어요"); AT.rows = []; }
  else { AT.err = ""; AT.rows = r.data || []; }
  try { if (!AT.M) AT.M = await (await fetch("/data/atm-matrix.json")).json(); if (!AT.D) { AT.D = await (await fetch("/data/atm-vn.json")).json(); AT.byAtm = {}; AT.D.atms.forEach(x => AT.byAtm[x[0]] = x); } } catch (e) {}
  AT.loaded = true;
}
// 표와 어긋난 (카드 × ATM): 승인된 제보 중 표와 반대인 것이 3건 이상이고 표와 같은 것보다 많음 (표 판정이 확인 필요면 어긋남이 아님)
function atMismatch() {
  const g = {};
  AT.rows.filter(r => r.status === "approved").forEach(r => { const k = r.atm_id + "|" + r.card_id; (g[k] = g[k] || { atm: r.atm_id, card: r.card_id, free: 0, fee: 0 })[r.result]++; });
  const out = [];
  Object.values(g).forEach(x => {
    const a = AT.byAtm && AT.byAtm[x.atm]; const v = atVerdict(atCard(x.card), a ? a[3] : "");
    if (v === "unk") return;
    const opp = v === "free" ? x.fee : x.free, same = v === "free" ? x.free : x.fee;
    if (opp >= 3 && opp > same) out.push({ ...x, v, bank: a ? a[3] : "" });
  });
  return out;
}
async function drawAtm() {
  const box = $("tab-atm"); if (!box) return;
  if (IS_FIELD && IS_FIELD()) { box.innerHTML = ""; return; }
  if (!AT.loaded) { box.innerHTML = `<div class="empty">불러오는 중…</div>`; await atLoad(); if (typeof TAB !== "undefined" && TAB !== "atm") return; }
  const cnt = s => AT.rows.filter(r => r.status === s).length, mis = atMismatch();
  const list = AT.rows.filter(r => r.status === AT.st);
  const misKey = new Set(mis.map(m => m.atm + "|" + m.card));
  box.innerHTML = `${typeof rvSeg === "function" ? rvSeg("atm") : ""}<div class="box"><h3>🏧 ATM 제보 <small class="hint">손님이 '이 ATM에서 써 봤어요'로 남긴 제보 · 승인된 것만 손님 화면에 숫자로 보여요</small></h3>
    <p class="at-note">표의 판정(엉클데이 조사)은 제보로 바뀌지 않아요. 제보는 참고 숫자이고, 표와 어긋나면 아래에 알려 드려요. 이름 · 연락처는 받지 않아요.</p>
    ${AT.err ? `<p class="at-warn">${esc(AT.err)}</p>` : ""}
    ${mis.length ? `<div class="box" style="background:#fff4e5"><b class="at-warn">⚠ 표와 어긋난 제보 ${mis.length}건</b> · 승인된 제보 3건 이상이 표와 반대예요. 표를 다시 확인해 보세요.
      <table class="at-tb"><thead><tr><th>카드</th><th>ATM · 은행</th><th>표</th><th>승인 제보</th></tr></thead><tbody>${mis.map(m => `<tr class="mis"><td>${esc((atCard(m.card) || {}).name || m.card)}</td><td>${esc(m.atm)} · ${esc(atBankName(m.bank))}</td><td><span class="at-chip ${m.v}">${m.v === "free" ? "수수료 없음" : "수수료 발생"}</span></td><td>없었다 ${m.free} · 있었다 ${m.fee}</td></tr>`).join("")}</tbody></table></div>` : ""}
    <div class="at-bar">${[["pending", "대기"], ["approved", "승인"], ["rejected", "거절"]].map(([k, l]) => `<button class="btn sm ${AT.st === k ? "on" : ""}" data-st="${k}">${l} ${cnt(k)}</button>`).join("")}
      <span class="at-note">|</span>${[["list", "제보 목록"], ["card", "카드별"], ["bank", "은행별"]].map(([k, l]) => `<button class="btn sm ${AT.view === k ? "on" : ""}" data-v="${k}">${l}</button>`).join("")}
      <button class="btn sm" id="atRef">↻ 새로고침</button></div>
    ${AT.view === "list" ? atListHtml(list, misKey) : atGroupHtml(AT.view)}</div>`;
  box.querySelectorAll("[data-st]").forEach(b => b.onclick = () => { AT.st = b.dataset.st; AT.sel.clear(); drawAtm(); });
  box.querySelectorAll("[data-v]").forEach(b => b.onclick = () => { AT.view = b.dataset.v; drawAtm(); });
  $("atRef").onclick = async () => { AT.loaded = false; await drawAtm(); atmBadge(); toast("새로고침했어요"); };
  box.querySelectorAll(".atSel").forEach(c => c.onchange = () => { c.checked ? AT.sel.add(+c.dataset.id) : AT.sel.delete(+c.dataset.id); });
  const all = $("atAll"); if (all) all.onchange = () => { box.querySelectorAll(".atSel").forEach(c => { c.checked = all.checked; all.checked ? AT.sel.add(+c.dataset.id) : AT.sel.delete(+c.dataset.id); }); };
  box.querySelectorAll("[data-dec]").forEach(b => b.onclick = () => atDecide(b.dataset.dec));
}
function atListHtml(list, misKey) {
  if (!list.length) return `<div class="empty">${AT.st === "pending" ? "대기 중인 제보가 없어요" : "제보가 없어요"}</div>`;
  const dt = ts => new Date(ts).toLocaleString("ko-KR", { timeZone: "Asia/Ho_Chi_Minh", hour12: false });
  return `<div class="at-bar"><button class="btn sm" data-dec="approved">✅ 고른 것 승인</button><button class="btn sm" data-dec="rejected">🚫 고른 것 거절</button><span class="at-note">${AT.st === "pending" ? "" : "이미 처리한 제보도 다시 바꿀 수 있어요"}</span></div>
    <table class="at-tb"><thead><tr><th><input type="checkbox" id="atAll"></th><th>접수</th><th>카드</th><th>ATM · 운영은행</th><th>표 판정</th><th>제보</th></tr></thead><tbody>${list.map(r => {
    const a = AT.byAtm && AT.byAtm[r.atm_id], bank = a ? a[3] : (r.bank || ""), v = atVerdict(atCard(r.card_id), bank);
    return `<tr class="${misKey.has(r.atm_id + "|" + r.card_id) ? "mis" : ""}"><td><input type="checkbox" class="atSel" data-id="${r.id}" ${AT.sel.has(r.id) ? "checked" : ""}></td><td>${esc(dt(r.created_at))}</td><td>${esc((atCard(r.card_id) || {}).name || r.card_id)}</td>
      <td>${esc(r.atm_id)} · ${esc(atBankName(bank))}${a && a[5] ? " · " + esc(a[5]) : ""}${a ? ` <a href="https://www.google.com/maps/search/?api=1&query=${a[1]},${a[2]}" target="_blank" rel="noopener noreferrer">지도</a>` : ""}</td>
      <td><span class="at-chip ${v}">${v === "free" ? "수수료 없음" : v === "fee" ? "수수료 발생" : "확인 필요"}</span></td>
      <td><span class="at-chip ${r.result}">${r.result === "free" ? "수수료 없었어요" : "수수료 있었어요"}</span>${r.fee_vnd ? ` ₫${r.fee_vnd.toLocaleString("en-US")}` : ""}</td></tr>`;
  }).join("")}</tbody></table>`;
}
// 카드별 · 은행별 요약 (승인된 제보만): 은행별은 표 판정과 같이 보여 줘요
function atGroupHtml(by) {
  const ap = AT.rows.filter(r => r.status === "approved"), g = {};
  ap.forEach(r => { const a = AT.byAtm && AT.byAtm[r.atm_id], bank = a ? a[3] : (r.bank || ""); const k = by === "card" ? r.card_id : bank + "|" + r.card_id; (g[k] = g[k] || { card: r.card_id, bank, free: 0, fee: 0 })[r.result]++; });
  const rows = Object.values(g).sort((a, b) => (b.free + b.fee) - (a.free + a.fee));
  if (!rows.length) return `<div class="empty">승인된 제보가 아직 없어요</div>`;
  return `<table class="at-tb"><thead><tr><th>카드</th>${by === "bank" ? "<th>운영은행</th><th>표 판정</th>" : ""}<th>없었다</th><th>있었다</th></tr></thead><tbody>${rows.map(x => {
    const v = atVerdict(atCard(x.card), x.bank), bad = (v === "free" && x.fee > x.free) || (v === "fee" && x.free > x.fee);
    return `<tr class="${by === "bank" && bad ? "mis" : ""}"><td>${esc((atCard(x.card) || {}).name || x.card)}</td>${by === "bank" ? `<td>${esc(atBankName(x.bank))}</td><td><span class="at-chip ${v}">${v === "free" ? "수수료 없음" : v === "fee" ? "수수료 발생" : "확인 필요"}</span></td>` : ""}<td>${x.free}</td><td>${x.fee}</td></tr>`;
  }).join("")}</tbody></table>`;
}
async function atDecide(status) {
  const ids = [...AT.sel]; if (!ids.length) { toast("먼저 제보를 골라 주세요"); return; }
  const r = await sb.rpc("atm_report_decide", { p_ids: ids, p_status: status });
  if (r.error) { toast("처리하지 못했어요 · " + (r.error.message || "")); return; }
  AT.sel.clear(); AT.loaded = false; await drawAtm(); atmBadge(); toast((status === "approved" ? "승인" : "거절") + "했어요");
}
// (위쪽 탭의 대기 숫자 atmBadge 는 admin.js 에 있어요 — 이 파일을 열기 전에도 보여야 해서)
window.drawAtm = drawAtm;

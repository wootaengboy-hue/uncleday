/* 🎁 진행 중인 혜택 (관리자 → 업체 편집 → 계약 칸 아래) — universe135
   · 관리자(full)만 보여요 (현장 영업 계정에는 칸 자체가 없고, DB 도 관리자만 쓰게 막아 둬요)
   · 손님 업체 페이지의 '진행 중인 혜택' 상자에 나와요 — 보여 주기만 하고 가격 · 최저가 · 가격표 · 🎁 할인 이벤트와는 따로예요
   · 기간(시작 · 종료)과 '업체에 확인한 날'은 꼭 있어야 저장돼요 (종료일이 없으면 계속 보이게 되어서 막아 둬요)
   · 근거 메모는 관리자만 읽는 표(shop_benefit_private)에 따로 저장해요 (손님 표에는 없음)
   · 제목 · 설명 · 조건은 한국어 · 영어 · 베트남어 세 칸 (비어 있으면 '번역 필요' 표시 · 13개 언어 자동 번역은 업체 글에는 아직 없어요) */
(() => {
  const KIND = { service: "서비스 추가", discount: "할인", package: "패키지", coupon: "쿠폰", event: "이벤트" };
  const LG = [["ko", "한국어"], ["en", "영어"], ["vi", "베트남어"]];
  const vnToday = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  const dayDiff = (a, b) => Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 864e5);
  const md = d => d ? `${+d.slice(5, 7)}/${+d.slice(8, 10)}` : "";
  const E = s => (typeof esc === "function" ? esc(s) : String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c])));
  const state = b => b.hidden ? "hidden" : b.end_date < vnToday() ? "ended" : b.start_date > vnToday() ? "soon" : "on";
  const LBL = { on: ["진행 중", "#116241", "#E5F0EA"], soon: ["예정", "#B04700", "#FFF0DC"], ended: ["종료", "#5b6676", "#EEF0F3"], hidden: ["숨김", "#5b6676", "#EEF0F3"] };

  window.drawBenefitsBox = async function (shopId, isNew) {
    const el = document.getElementById("bnBox"); if (!el) return;
    if (typeof IS_FIELD === "function" && IS_FIELD()) { el.innerHTML = ""; return; }
    if (isNew) { el.innerHTML = `<p class="hint">업체를 먼저 저장하면 혜택을 넣을 수 있어요.</p>`; return; }
    const r = await sb.from("shop_benefits").select("*").eq("shop_id", shopId).order("end_date", { ascending: false }).order("id", { ascending: false });
    if (r.error) { el.innerHTML = `<p class="hint">혜택을 쓰려면 Supabase SQL 편집기에서 <b>supabase/universe135.sql</b> 을 한 번 실행해 주세요.</p>`; return; }
    const rows = r.data || [];
    const order = { on: 0, soon: 1, ended: 2, hidden: 3 };
    rows.sort((a, b) => order[state(a)] - order[state(b)] || (a.end_date < b.end_date ? -1 : 1));
    const need = b => ["title", "summary"].filter(k => b[k] && b[k].ko && (!b[k].en || !b[k].vi)).length ? ["en", "vi"].filter(l => !(b.title || {})[l] || (b.summary && b.summary.ko && !b.summary[l])) : [];
    el.innerHTML = `<div class="hint" style="margin-bottom:6px">손님 업체 페이지 소개 아래에 '진행 중인 혜택'으로 보여요 · 가격 계산에는 안 들어가요 · 기간이 지나면 저절로 사라져요 (진행 중 ${rows.filter(b => state(b) === "on").length}개)</div>
      <div id="bnList">${rows.length ? rows.map(b => {
        const s = state(b), L = LBL[s], left = dayDiff(vnToday(), b.end_date), soonEnd = s === "on" && left <= 7, nt = need(b);
        return `<div class="bn-ad" data-id="${b.id}" style="border:1px solid ${soonEnd ? "#E5A04A" : "#E2E5EA"};border-radius:10px;padding:8px 10px;margin:6px 0;background:#fff${s === "ended" || s === "hidden" ? ";opacity:.75" : ""}">
          <div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap"><span style="font-size:12px;font-weight:800;color:${L[1]};background:${L[2]};border-radius:999px;padding:2px 9px">${L[0]}</span>
          <span style="font-size:12px;color:#5b6676">${KIND[b.kind] || b.kind}</span><b style="font-size:14px">${E((b.title || {}).ko || "")}</b></div>
          <div class="hint" style="margin-top:3px">${md(b.start_date)} ~ ${md(b.end_date)} · 업체 확인 ${md(b.confirmed_on)}${soonEnd ? ` · <b style="color:#B04700">${left <= 0 ? "오늘 끝나요" : left + "일 뒤 끝나요"}</b>` : ""}${nt.length ? ` · <b style="color:#B04700">번역 필요 (${nt.map(l => l === "en" ? "영어" : "베트남어").join(" · ")})</b>` : ""}</div>
          <div style="margin-top:6px;display:flex;gap:6px"><button type="button" class="btn sm" data-bn="edit">수정</button><button type="button" class="btn sm" data-bn="hide">${b.hidden ? "다시 보이기" : "숨기기"}</button></div></div>`; }).join("") : `<p class="hint">등록된 혜택이 없어요. 혜택이 없으면 손님 화면에는 상자가 안 보여요.</p>`}</div>
      <div id="bnForm"></div>
      <button type="button" class="btn sm" id="bnAdd" style="margin-top:6px">＋ 혜택 추가</button>`;
    const byId = id => rows.find(x => String(x.id) === String(id));
    el.querySelectorAll("[data-bn]").forEach(btn => btn.onclick = async () => {
      const id = btn.closest(".bn-ad").dataset.id, b = byId(id);
      if (btn.dataset.bn === "edit") form(b);
      else {
        const x = await sb.from("shop_benefits").update({ hidden: !b.hidden, updated_at: new Date().toISOString() }).eq("id", b.id);
        if (x.error) { toast("저장하지 못했어요"); return; }
        toast(b.hidden ? "다시 보이게 했어요" : "숨겼어요"); drawBenefitsBox(shopId, false);
      }
    });
    el.querySelector("#bnAdd").onclick = () => form(null);

    async function form(b) {
      const f = el.querySelector("#bnForm"), v = (o, l) => E(((o || {})[l]) || "");
      let ev = "";
      if (b) { const p = await sb.from("shop_benefit_private").select("evidence").eq("benefit_id", b.id).maybeSingle(); ev = (p.data && p.data.evidence) || ""; }
      const trio = (k, label, ph) => `<div class="f"><span>${label}</span>${LG.map(([l, n]) => `<input data-f="${k}.${l}" placeholder="${n}${l === "ko" ? "" : " (없으면 비워 두세요)"} ${ph}" maxlength="120" style="width:100%;margin:2px 0" value="${v(b && b[k], l)}">`).join("")}</div>`;
      f.innerHTML = `<div style="border:2px solid #E5A04A;border-radius:12px;padding:10px;margin:8px 0;background:#FFFAF0">
        <b>${b ? "혜택 수정" : "새 혜택"}</b>
        <label class="f"><span>종류</span><select data-f="kind">${Object.entries(KIND).map(([k, n]) => `<option value="${k}"${b && b.kind === k ? " selected" : ""}>${n}</option>`).join("")}</select></label>
        ${trio("title", "이름 <small class=hint>(한국어 필수 · 16px 큰 글씨로 보여요)</small>", "예: 헤드 스파 10분 추가")}
        ${trio("summary", "한 줄 설명 <small class=hint>(선택)</small>", "")}
        ${trio("conditions", "조건 <small class=hint>(선택 · 예: 2명 이상 · 평일만)</small>", "")}
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <label class="f" style="flex:1;min-width:130px"><span>시작일</span><input type="date" data-f="start_date" value="${b ? b.start_date : vnToday()}"></label>
          <label class="f" style="flex:1;min-width:130px"><span>종료일 <b style="color:#B23A1E">*</b></span><input type="date" data-f="end_date" value="${b ? b.end_date : ""}"></label>
          <label class="f" style="flex:1;min-width:130px"><span>업체 확인일 <b style="color:#B23A1E">*</b></span><input type="date" data-f="confirmed_on" value="${b ? b.confirmed_on : ""}"></label></div>
        <label class="f"><span>🔒 근거 메모 <small class="hint">(관리자만 봐요 · 누구에게 어떻게 확인했는지)</small></span><textarea data-f="evidence" rows="2" style="width:100%">${E(ev)}</textarea></label>
        <div style="display:flex;gap:8px;align-items:center;margin-top:6px"><button type="button" class="btn" id="bnSave">저장</button><button type="button" class="btn sm" id="bnCancel">취소</button><span class="hint" id="bnMsg"></span></div></div>`;
      const get = k => (f.querySelector(`[data-f="${k}"]`) || {}).value || "";
      f.querySelector("#bnCancel").onclick = () => { f.innerHTML = ""; };
      f.querySelector("#bnSave").onclick = async () => {
        const msg = t => { f.querySelector("#bnMsg").textContent = t; toast(t); };
        const obj = k => { const o = {}; LG.forEach(([l]) => { const t = get(k + "." + l).trim(); if (t) o[l] = t; }); return o; };
        const row = { shop_id: shopId, kind: get("kind"), title: obj("title"), summary: obj("summary"), conditions: obj("conditions"), start_date: get("start_date"), end_date: get("end_date"), confirmed_on: get("confirmed_on"), updated_at: new Date().toISOString() };
        if (!row.title.ko) return msg("이름(한국어)을 적어 주세요");
        if (!row.start_date) return msg("시작일을 넣어 주세요");
        if (!row.end_date) return msg("종료일을 넣어 주세요 — 종료일이 없으면 혜택이 끝나도 계속 보이게 돼서 저장할 수 없어요");
        if (!row.confirmed_on) return msg("업체 확인일을 넣어 주세요 — 손님에게 '업체 확인 ○월 ○일'로 보이는 날짜예요");
        if (row.end_date < row.start_date) return msg("종료일이 시작일보다 빨라요");
        const btn = f.querySelector("#bnSave"); btn.disabled = true;
        let x = b ? await sb.from("shop_benefits").update(row).eq("id", b.id).select("id").maybeSingle() : await sb.from("shop_benefits").insert(row).select("id").maybeSingle();
        if (x.error || !x.data) { btn.disabled = false; return msg("저장하지 못했어요 (관리자 로그인이 필요해요)"); }
        const ev2 = get("evidence").trim();
        if (ev2 || ev) { const p = await sb.from("shop_benefit_private").upsert({ benefit_id: x.data.id, evidence: ev2, updated_at: new Date().toISOString() }); if (p.error) toast("근거 메모는 저장하지 못했어요"); }
        toast("저장됐어요 ✓"); drawBenefitsBox(shopId, false);
      };
    }
  };
})();

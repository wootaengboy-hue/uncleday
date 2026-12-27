// 🏅 노출 순서 — 같은 도시 · 같은 분야의 인증업체 · 강추 업체 순서를 정해요 (shops.data.rank · 작은 숫자가 위 · DB 변경 없음)
// 손님 화면: 첫 화면 목록 · 도시 · 분야 페이지(자동 갱신 때) 에 적용 · 지도 · 가까운 순은 거리 기준이라 그대로예요
(function () {
  "use strict";
  const ST = { city: "", cat: "", order: [], dirty: new Set(), busy: false };
  const nm = s => (typeof adminNm === "function" ? adminNm(s.name) : (s.name && (s.name.ko || s.name.en))) || s.id;
  const cname = id => { const c = (typeof CITIES !== "undefined" ? CITIES : []).find(x => x.id === id); return c ? (c.name && (c.name.ko || c.name.en)) || id : id; };
  const pool = () => shops.filter(s => isPub(s) && (s.best || s.pick));
  // 손님 화면과 같은 순서: 강추(숫자 있는 곳 먼저) → 인증 → 노출 순서 → 사진 → DB 순서
  const rankOf = s => { const n = s && s.rank != null && s.rank !== "" ? Number(s.rank) : NaN; return isFinite(n) ? n : Infinity; };   // 손님 화면(common.js)과 같은 규칙 · 관리자 화면에는 common.js 가 없어서 여기에도 둬요
  const rankCmp = (a, b) => { const x = rankOf(a), y = rankOf(b); return x === y ? 0 : x < y ? -1 : 1; };
  const pickRankCmp = (a, b) => (b.pick ? 1 : 0) - (a.pick ? 1 : 0) || (a.pick && b.pick ? rankCmp(a, b) : 0);   // 숫자 없는 강추는 손님 화면에서 하루마다 섞여요 (여기서는 DB 순서)
  const cmp = (a, b) => pickRankCmp(a, b) || (b.best ? 1 : 0) - (a.best ? 1 : 0) || rankCmp(a, b) || (b.img ? 1 : 0) - (a.img ? 1 : 0);
  function load() {
    ST.order = pool().filter(s => s.city === ST.city && s.cat === ST.cat).sort(cmp); ST.dirty = new Set();
  }
  const tierOf = s => s.pick ? "pick" : "best";
  function move(id, d) {
    const i = ST.order.findIndex(s => s.id === id), t = tierOf(ST.order[i]); let j = i + d;
    while (j >= 0 && j < ST.order.length && tierOf(ST.order[j]) !== t) j += d;
    if (j < 0 || j >= ST.order.length) return;
    const [x] = ST.order.splice(i, 1); ST.order.splice(j, 0, x); ST.dirty.add(t);
  }
  function top(id) { const i = ST.order.findIndex(s => s.id === id), t = tierOf(ST.order[i]); const first = ST.order.findIndex(s => tierOf(s) === t); if (first === i) return; const [x] = ST.order.splice(i, 1); ST.order.splice(first, 0, x); ST.dirty.add(t); }

  function draw(ov) {
    const p = pool(), cities = [...new Set(p.map(s => s.city))].filter(Boolean);
    if (!ST.city || !cities.includes(ST.city)) ST.city = cities[0] || "";
    const cats = [...new Set(p.filter(s => s.city === ST.city).map(s => s.cat))];
    if (!ST.cat || !cats.includes(ST.cat)) ST.cat = cats[0] || "";
    if (!ST._loaded || ST._k !== ST.city + "|" + ST.cat) { load(); ST._k = ST.city + "|" + ST.cat; ST._loaded = true; }
    let n = 0;
    const row = (s, i) => { const t = tierOf(s), idx = ST.order.filter(x => tierOf(x) === t).indexOf(s) + 1, last = ST.order.filter(x => tierOf(x) === t).length;
      return `<div class="rk-row${s.pick ? " pick" : ""}"><b class="rk-n">${i + 1}</b><div class="rk-nm"><b>${esc(nm(s))}</b> ${s.pick ? `<span class="badge">⭐ 강추</span>` : `<span class="badge best">✦ 인증</span>`}<small>${s.rank != null && s.rank !== "" ? `저장된 순서 ${esc(String(s.rank))}` : "순서 없음 (뒤)"}${s.img ? "" : " · 사진 없음"}</small></div>
        <div class="rk-act"><button class="btn sm" data-up="${s.id}" ${idx === 1 ? "disabled" : ""} aria-label="위로">▲</button><button class="btn sm" data-dn="${s.id}" ${idx === last ? "disabled" : ""} aria-label="아래로">▼</button><button class="btn sm" data-top="${s.id}" ${idx === 1 ? "disabled" : ""}>맨 위</button></div></div>`; };
    ov.querySelector(".modal").innerHTML = `<h2>🏅 노출 순서 <small class="hint">같은 도시 · 같은 분야 안에서 위에 보이는 순서예요</small></h2>
      <div class="rk-sel"><label>도시 <select id="rkCity">${cities.map(c => `<option value="${esc(c)}" ${c === ST.city ? "selected" : ""}>${esc(cname(c))}</option>`).join("")}</select></label>
      <label>분야 <select id="rkCat">${cats.map(c => `<option value="${esc(c)}" ${c === ST.cat ? "selected" : ""}>${esc(catName(c))}</option>`).join("")}</select></label></div>
      <p class="hint">손님 화면 순서와 같아요. 강추는 항상 인증보다 위고, 숫자를 안 정한 강추는 하루마다 섞여요. 지도 · '가까운 순'은 거리 기준이라 바뀌지 않아요. 저장하면 사이트에는 바로, /s/ · /c/ 정적 페이지에는 자동 갱신(최대 약 1시간) 뒤에 반영돼요.</p>
      ${ST.order.length ? `<div class="rk-list">${ST.order.map(row).join("")}</div>` : `<div class="todo"><div class="empty">이 도시 · 분야에 인증업체나 강추 업체가 없어요.</div></div>`}
      <div class="btns"><button class="btn" data-x>닫기</button><button class="btn" id="rkClear" ${ST.order.length ? "" : "disabled"}>순서 모두 지우기</button><button class="btn main" id="rkSave" ${ST.dirty.size ? "" : "disabled"}>저장${ST.dirty.size ? " ●" : ""}</button></div>`;
  }

  async function save(ov, clear) {
    if (ST.busy) return; ST.busy = true;
    try {
      const want = new Map();
      if (clear) ST.order.forEach(s => { if (s.rank != null && s.rank !== "") want.set(s.id, null); });
      else {
        const picks = ST.order.filter(s => tierOf(s) === "pick"), bests = ST.order.filter(s => tierOf(s) === "best"); let n = 0;
        if (ST.dirty.has("pick")) picks.forEach(s => want.set(s.id, ++n)); else n = Math.max(0, ...picks.map(s => +s.rank || 0));   // 인증 줄만 바꿨으면 강추의 숫자 뒤에서 이어 붙여요 (숫자가 겹치지 않게)
        if (ST.dirty.has("best")) bests.forEach(s => want.set(s.id, ++n));
      }
      const ids = [...want.keys()]; if (!ids.length) { toast("바꿀 것이 없어요"); return; }
      const r = await sb.from("shops").select("id,data").in("id", ids); if (r.error) throw r.error;
      let done = 0;
      for (const row of r.data || []) {
        const v = want.get(row.id), d = { ...(row.data || {}) };
        if (v == null) delete d.rank; else d.rank = v;
        const u = await sb.from("shops").update({ data: d, updated_by: ME.email }).eq("id", row.id); if (u.error) throw u.error;
        const s = shops.find(x => x.id === row.id); if (s) { if (v == null) delete s.rank; else s.rank = v; }
        done++;
      }
      toast(`노출 순서를 저장했어요 (${done}곳)`); load(); draw(ov);
    } catch (e) { dbErr(e, "노출 순서 저장"); } finally { ST.busy = false; }
  }

  function open() {
    if (typeof IS_FIELD === "function" && IS_FIELD()) { toast("관리자만 쓸 수 있어요"); return; }
    if (typeof shops === "undefined" || !shops.length) { toast("업체 목록을 아직 불러오는 중이에요"); return; }
    ST._loaded = false; ST.city = ""; ST.cat = "";
    const ov = document.createElement("div"); ov.className = "overlay center"; ov.style.zIndex = 60; ov.innerHTML = `<div class="modal bulk-modal"></div>`; document.body.appendChild(ov);
    draw(ov);
    ov.onclick = e => { const t = e.target; if (t === ov || t.closest("[data-x]")) { ov.remove(); return; }
      const b = t.closest("button"); if (!b) return;
      if (b.dataset.up) { move(b.dataset.up, -1); draw(ov); } else if (b.dataset.dn) { move(b.dataset.dn, 1); draw(ov); } else if (b.dataset.top) { top(b.dataset.top); draw(ov); }
      else if (b.id === "rkSave") save(ov, false);
      else if (b.id === "rkClear") confirmBox("이 도시 · 분야의 노출 순서를 모두 지울까요?", () => save(ov, true), "숫자만 지워지고 업체는 그대로예요. 지우면 예전 기준(사진 있는 곳 → 업체 ID 순)으로 돌아가요.", "지우기", true); };
    ov.onchange = e => { if (e.target.id === "rkCity") { ST.city = e.target.value; ST.cat = ""; draw(ov); } else if (e.target.id === "rkCat") { ST.cat = e.target.value; draw(ov); } };
  }
  document.addEventListener("click", e => { const b = e.target.closest && e.target.closest("#rankBtn"); if (b) open(); });
})();

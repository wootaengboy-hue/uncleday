/* 엉클데이 관리자 — 업체 영업 카드 안의 '영업 자료' 상자 (예약 요약 · 문의 이력 · 소개 링크 · 업체용 문구 · 가상 수수료 · 업체 연락)
   admin-work.js 의 openLead → drawHead 가 window.salesMount(상자, 카드) 를 불러요.
   손님 이름 · 연락처는 화면에 안 적어요 (업체용 문구에도 숫자만). 업체 연락 버튼은 관리자(full)만 · 값은 shop_private.contract 에서 그때 읽어요. */
(() => {
  const LINKS = [["s.l1", "https://www.uncleday.com/gioi-thieu.html"], ["s.l2", "https://www.uncleday.com/demo.html?role=owner&lang=vi"], ["s.l3", "https://www.uncleday.com/zalo-guide.html"]];
  const OFF = new Set(["cancelled", "rejected", "noshow"]);
  const isAdmin = () => typeof IS_FIELD === "function" ? !IS_FIELD() : true;
  const num = x => salesNum(x);
  const T = (k, v) => salesT(k, v);
  let SEQ = 0;
  const salesYmd = d => (salesLang() === "vi" ? salesDate(d) : d);

  const bkOf = id => (typeof BOOKINGS !== "undefined" && id ? BOOKINGS : []).filter(b => b.shop_id === id);
  function summary(l, bks) {
    const live = bks.filter(b => !OFF.has(b.status));
    if (bks.length || !isAdmin()) {
      const ds = live.map(b => b.visit_date).filter(Boolean).sort();
      return { n: live.length, p: live.reduce((t, b) => t + (+b.people || 0), 0), first: ds[0] || null, last: ds[ds.length - 1] || null };
    }
    return { n: +l.bk_count || 0, p: +l.bk_people || 0, first: l.first_bk || null, last: l.last_bk || null };
  }
  const pitch = (lang, name, s) => {
    const rng = s.first && s.last ? (s.first === s.last ? s.first : s.first + " ~ " + s.last) : "";
    if (lang === "vi") return `Chào ${name}, thông qua Uncle Day đã có ${s.n} lượt đặt lịch (tổng ${s.p} khách)${rng ? ", thời gian " + rng : ""}. Nếu quý cửa hàng muốn nhận đặt lịch trực tiếp và xem số liệu, Uncle Day xin gửi bản giới thiệu.`;
    if (lang === "en") return `Hi ${name}, ${s.n} booking${s.n === 1 ? "" : "s"} (${s.p} guests in total) have come through Uncle Day${rng ? ", " + rng : ""}. If you would like to receive bookings directly and see the numbers, we would be glad to send you our introduction.`;
    return `${name} 사장님, 엉클데이를 통해 ${s.n}건(손님 ${s.p}명)의 예약이 있었어요${rng ? " · " + rng : ""}. 예약을 바로 받고 숫자를 함께 보실 수 있도록 소개 자료를 보내 드리고 싶어요.`;
  };

  async function inqRows(shop) {
    try { const r = await sb.from("inquiries").select("created_at,result,topics").eq("shop_id", shop).order("created_at", { ascending: false }).limit(15); return r.error ? null : r.data; } catch (e) { return null; }
  }
  async function contactHtml(shop) {
    if (!isAdmin() || !shop || typeof UDCT === "undefined") return "";
    try {
      const r = await sb.from("shop_private").select("contract").eq("shop_id", shop).maybeSingle();
      const ct = (r.data && r.data.contract) || {}; const its = UDCT.channels(ct, null, { phone: true });
      return its.length ? `<div class="btn-row">${UDCT.html(its, { cls: "btn sm", msgSrc: "shopMsg" })}</div><small class="hint">${T("s.ctcHint")}</small>` : `<small class="hint">${T("s.ctcNone")}</small>`;
    } catch (e) { return ""; }
  }
  function virtHtml(l, bks) {
    if (!isAdmin() || !bks.length || !window.lsVirtOf) return "";
    const pre = bks.filter(b => (b.status === "visited" || b.status === "settled") && (window.lsIsVirt ? window.lsIsVirt(b) : (typeof preStart !== "function" || preStart(b))));
    if (!pre.length) return "";
    const rate = l.rate != null && l.rate !== "" ? +l.rate : null, v = window.lsVirtOf(pre, rate);
    return `<div class="vr-box"><b>${T("s.vTitle")} <span class="vr-tag">${T("s.vTag")}</span></b>
      <div class="vr-sum"><b>${v.nA ? num(v.sure) + "₫ ~ " + num(v.virt) + "₫" : num(v.virt) + "₫"}</b><span>${T("s.vN", { n: v.n })}${v.nA ? T("s.vAssume", { nA: v.nA }) : ""} · ${rate != null ? T("s.vRateA", { r: rate }) : T("s.vRateB")}${v.unk ? T("s.vUnk", { n: v.unk }) : ""}</span></div>
      <small class="hint">${T("s.vNote")}</small></div>`;
  }

  // ───────── ✉️ 파트너십 제안 문구 (컨택 대상 ① · 연락함 ② · 답변·협의 중 ③) — 영어 · 자동 발송 없음 · 수수료 · 계약 조건 · 손님 정보 없음 ─────────
  const PT_STEP = { target: 1, contacted: 2, negotiating: 3 };
  const ptDay = ymd => { try { return new Date(ymd + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); } catch (e) { return ""; } };
  const vnToday = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  // 확정 · 방문 · 정산만 (취소 · 불가 · 노쇼 · 접수 · 🧪 테스트 제외) — 예약 표가 없으면(현장 영업) 카드에 저장된 숫자를 써요. 모르면 null (지어내지 않아요)
  function ptFacts(l) {
    if (!l.shop_id) return { n: null, last: null, why: "pt.why1" };
    const all = typeof BOOKINGS !== "undefined" && Array.isArray(BOOKINGS) && BOOKINGS.length ? BOOKINGS : null;
    if (all && isAdmin()) {
      const ok = all.filter(b => b.shop_id === l.shop_id && ["confirmed", "visited", "settled"].includes(b.status));
      const past = ok.map(b => b.visit_date).filter(d => d && d <= vnToday()).sort();
      return { n: ok.length, last: past.length ? past[past.length - 1] : null };
    }
    return { n: +l.bk_count > 0 ? +l.bk_count : null, last: l.last_bk && l.last_bk <= vnToday() ? l.last_bk : null, why: "pt.why2" };
  }
  const PH = "{shop name}";
  // 영어 문구의 업체명: ① 영문 이름 칸(name.en · MCP 초안과 같은 값) ② 업체가 쓰는 현지 표기(name.vi) ③ 없으면 null (한국어 이름은 쓰지 않아요)
  function enName(l) {
    const sh = l && l.shop_id && typeof shopById === "function" ? shopById(l.shop_id) : null, n = sh && sh.name || {};
    return String(n.en || "").trim() || String(n.vi || "").trim() || null;
  }
  function ptText(step, name0, f, link) {
    const name = name0 || PH;
    if (step === 1) {
      const mid = f.n ? `So far we have arranged ${f.n} booking${f.n === 1 ? "" : "s"} at your shop for our guests (booked under the name "Uncle Day")${f.last ? `, the most recent on ${ptDay(f.last)}` : ""}. We hope the visits went well.\n\n` : "";
      return `Hello ${name},\n\nThis is Uncle Day. We are a platform that introduces and books beauty and massage services in Vietnam for international travelers.\n\n${mid}We would like to work with you more actively and build a proper partnership, so that we can introduce more guests to your shop.\n\nMay we send you a short partnership proposal? If you prefer, please let us know the best way to share it with you.\n\nThank you for your time!`;
    }
    if (step === 2) return `Hello ${name}, this is Uncle Day again.\nWe are following up on our previous message about a partnership. If you are open to it, we would be glad to send you a short proposal. Thank you!`;
    return `Thank you for your reply, ${name}!\nHere is our partnership proposal: ${link || T("pt.linkEn")}.\nPlease let us know if you have any questions or would like to adjust anything.`;
  }
  const PT_NAME = k => T("pt.n" + k);
  function ptMount(el, l, api) {
    if (!el) return;
    const col = typeof leadCol === "function" ? leadCol(l) : l.stage, step = PT_STEP[col];
    if (!isAdmin() || l.is_test || !step || col === "signed") { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    const f = ptFacts(l), nmEn = enName(l);
    el.innerHTML = `<h4>${T("pt.title")} <small>${T("pt.sub", { step: PT_NAME(step) })}</small></h4>
      ${step === 3 ? `<label class="f" style="margin:0"><span>${T("pt.link")}</span><input id="ptLink" maxlength="300" placeholder="${T("pt.linkPh")}" style="padding:8px 10px;border:1px solid #eadfc9;border-radius:10px;width:100%;box-sizing:border-box"></label>` : ""}
      ${!nmEn ? `<small class="hint" style="color:#b42318;font-weight:700">${T("pt.noName", { ph: PH })}</small>` : ""}
      ${step === 1 && f.n == null ? `<small class="hint">${T("pt.noN")}${f.why ? " · " + esc(T(f.why)) : ""}</small>` : ""}
      ${step === 1 && f.n && !f.last ? `<small class="hint">${T("pt.noLast")}</small>` : ""}
      <textarea id="ptTxt" rows="${step === 1 ? 11 : 5}" readonly style="width:100%;box-sizing:border-box"></textarea>
      <details class="sl-det"><summary>${T("pt.mean")}</summary><p class="hint" style="margin:6px 0 0">${esc(T("pt.m" + step, { n: f.n ? f.n : T("pt.need"), date: f.last ? ptDay(f.last) : T("pt.need") }))}</p></details>
      <div class="sl-pr"><button class="btn sm" id="ptCopy" type="button">${T("pt.copy")}</button><input id="ptMemo" maxlength="80" placeholder="${step === 1 ? T("pt.memo1") : T("pt.memo")}" style="flex:1 1 140px;min-width:0;padding:8px 10px;border:1px solid #eadfc9;border-radius:10px"><button class="btn sm main" id="ptSent" type="button">${T("pt.sent")}</button></div>
      <small class="hint">${T("pt.hint", { mv: step === 1 ? T("pt.mv1") : T("pt.mv2") })}</small>`;
    const txt = el.querySelector("#ptTxt"), link = el.querySelector("#ptLink");
    const val = () => (link ? link.value.trim() : "");
    const fill = () => { txt.value = ptText(step, nmEn, f, val()); const off = step === 3 && !val(); el.querySelector("#ptCopy").disabled = off; el.querySelector("#ptSent").disabled = off; };
    fill(); if (link) link.oninput = fill;
    el.querySelector("#ptCopy").onclick = () => { if (!nmEn && !confirm(T("pt.noNameQ"))) return; copy(txt.value, T("pt.copied")); };
    el.querySelector("#ptSent").onclick = async ev => {
      const b = ev.currentTarget; if (b.disabled) return; b.disabled = true;
      const memo = el.querySelector("#ptMemo").value.trim().slice(0, 80), tag = `[파트너십 제안 ${"①②③"[step - 1]}]`;
      try {
        if (l.shop_id) {
          const r = await sb.rpc("mcp_log_vendor_contact", { p_shop: l.shop_id, p_inquiry: null, p_channel: null, p_summary: `${tag} 영문 제안 문구를 보냈어요${memo ? " · " + memo : ""}`, p_force: true });
          if (r.error) throw r.error;
          if (typeof VC_LAST !== "undefined") VC_LAST[l.shop_id] = new Date().toISOString();
        }
        const lg = await sb.from("lead_logs").insert({ lead_id: l.id, kind: "msg", body: `✉️ ${tag} 보냄${memo ? " · " + memo : ""}` });
        if (lg.error) throw lg.error;
        if (step === 1 && api && api.save) await api.save({ stage: "contacted" }, T("pt.movedLogged"));
        else { toast(T("pt.logged")); if (api && api.log) api.log(); }
      } catch (e) { if (typeof dbErr === "function") dbErr(e, T("pt.errLbl")); else toast(T("pt.errNo")); }
      b.disabled = false;
    };
  }

  async function mount(box, l, api) {
    if (!box) return; const my = ++SEQ; box.hidden = false;
    if (isAdmin() && window.lsLoadRate) { try { await window.lsLoadRate(); } catch (e) { /* 기본값 */ } }
    if (my !== SEQ) return;
    const bks = bkOf(l.shop_id), s = summary(l, bks), adm = isAdmin();
    const vi = salesLang() === "vi", stName = typeof ST_SHORT !== "undefined" ? ST_SHORT : {}, stN = k => (vi ? T("bk." + k) : stName[k]) || k;
    const est = b => { try { const e = window.lsEstAmt && window.lsEstAmt(b); return e && e.amt != null ? num(e.amt) + "₫" : "-"; } catch (x) { return "-"; } };
    const rng = s.first ? `${esc(salesYmd(s.first))}${s.last && s.last !== s.first ? " ~ " + esc(salesYmd(s.last)) : ""}` : "";
    const list = adm && bks.length ? `<details class="sl-det"><summary>${T("s.bkList", { n: bks.length })}</summary><div class="sl-tw"><table class="sl-tbl"><thead><tr><th>${T("s.thDate")}</th><th>${T("s.thPpl")}</th><th>${T("s.thMenu")}</th><th>${T("s.thSt")}</th><th>${T("s.thAmt")}</th></tr></thead><tbody>${bks.slice().sort((a, b) => (b.visit_date || "").localeCompare(a.visit_date || "")).map(b => `<tr><td>${esc(salesYmd(b.visit_date || ""))}</td><td>${+b.people ? T("s.ppl", { n: +b.people }) : "-"}</td><td>${esc(b.menu_name || "-")}</td><td><span class="sl-pill">${esc(stN(b.status))}</span></td><td class="r">${est(b)}</td></tr>`).join("")}</tbody></table></div></details>` : "";
    const ctLine = adm && l.shop_id && window.salesCt && window.salesCt(l.shop_id) ? (c => `<div class="sl-ct"><b>${T("s.ctTitle")}</b><span class="sl-pill ${c.s === "signed" ? "ok" : c.s === "expired" ? "bad" : ""}">${T("s.ct." + c.s)}</span>${c.at ? `<span class="sl-mut">${esc(salesYmd(String(c.at).slice(0, 10)))}</span>` : ""}${c.s === "signed" && l.stage !== "live" ? `<small class="hint">${T("s.ctHint")}</small>` : ""}</div>`)(window.salesCt(l.shop_id)) : "";
    box.classList.add("notranslate"); box.innerHTML = `<div class="sl-head"><h3>${T("s.title")}</h3><span class="sl-badge">${adm ? T("s.badgeAdm") : T("s.badge")}</span></div>
      <div class="sl-card sl-top"><div class="sl-sum"><b>${T("s.bk", { n: s.n, p: s.p })}</b>${rng ? `<span class="sl-range">${rng}</span>` : ""}</div>${!l.shop_id ? `<div class="hint">${T("s.needShop")}</div>` : ""}${list}${ctLine}<div id="slInq"></div></div>
      <div class="sl-card"><h4>${T("s.links")}</h4>${LINKS.map(([k, u], i) => { const n = T(k); return `<div class="sl-link"><span class="sl-ic">${esc(n.split(" ")[0])}</span><span class="sl-ln">${esc(n.slice(n.indexOf(" ") + 1))}</span><a class="btn sm" href="${u}" target="_blank" rel="noopener noreferrer">${T("c.open")}</a><button class="btn sm" data-slc="${i}">${T("c.copy")}</button></div>`; }).join("")}</div>
      <div class="sl-card" id="slPt" hidden></div>
      <div class="sl-card"><h4>${T("s.sum")} <small>${T("s.sumSub")}</small></h4>
        <div class="sl-pr"><select id="slLang" data-ss><option value="vi">${T("s.langVi")}</option><option value="en">${T("s.langEn")}</option><option value="ko">${T("s.langKo")}</option></select><button class="btn sm main" id="slCopy">${T("s.copyTxt")}</button></div>
        <textarea id="slTxt" rows="4" readonly></textarea></div>
      ${virtHtml(l, bks) ? `<div class="sl-card">${virtHtml(l, bks)}</div>` : ""}
      <div id="slCt" class="sl-ctc"></div>`;
    const fill = () => { box.querySelector("#slTxt").value = (lg => pitch(lg, lg === "ko" ? l.name : (enName(l) || PH), s))(box.querySelector("#slLang").value); };
    fill(); box.querySelector("#slLang").onchange = fill;
    try { ptMount(box.querySelector("#slPt"), l, api); } catch (e) { console.error(e); }
    box.querySelector("#slCopy").onclick = () => { if (box.querySelector("#slTxt").value.includes(PH) && !confirm(T("pt.noNameQ"))) return; copy(box.querySelector("#slTxt").value, T("s.copied")); }
    box.querySelectorAll("[data-slc]").forEach(b => b.onclick = () => copy(LINKS[+b.dataset.slc][1], T("s.linkCopied")));
    if (adm && l.shop_id) {
      const [ir, ch] = await Promise.all([inqRows(l.shop_id), contactHtml(l.shop_id)]); if (my !== SEQ) return;
      if (ir) box.querySelector("#slInq").innerHTML = `<details class="sl-det"><summary>${T("s.inq", { n: ir.length })}</summary><ul class="sl-tl">${ir.map(x => `<li><b>${esc(salesYmd(String(x.created_at || "").slice(0, 10)))}</b><span>${esc(x.result || "")}${Array.isArray(x.topics) && x.topics.length ? " · " + esc(x.topics.join(", ")) : ""}</span></li>`).join("") || "<li>-</li>"}</ul></details>`;
      box.querySelector("#slCt").innerHTML = ch;
    }
  }
  window.salesMount = mount; window.salesPitch = pitch; window.salesSummary = summary;
})();

/* 엉클데이 관리자 — 업체 영업 카드 안의 '영업 자료' 상자 (예약 요약 · 문의 이력 · 소개 링크 · 업체용 문구 · 가상 수수료 · 업체 연락)
   admin-work.js 의 openLead → drawHead 가 window.salesMount(상자, 카드) 를 불러요.
   손님 이름 · 연락처는 화면에 안 적어요 (업체용 문구에도 숫자만). 업체 연락 버튼은 관리자(full)만 · 값은 shop_private.contract 에서 그때 읽어요. */
(() => {
  const LINKS = [
    ["📘 사장님 소개 페이지", "https://www.uncleday.com/gioi-thieu.html"],
    ["🎬 시뮬레이션 (데모)", "https://www.uncleday.com/demo.html?role=owner&lang=vi"],
    ["💬 잘로 알림 설정 안내", "https://www.uncleday.com/zalo-guide.html"]];
  const OFF = new Set(["cancelled", "rejected", "noshow"]);
  const isAdmin = () => typeof IS_FIELD === "function" ? !IS_FIELD() : true;
  const num = x => (+x || 0).toLocaleString("ko-KR");
  let SEQ = 0;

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
      return its.length ? `<div class="btn-row">${UDCT.html(its, { cls: "btn sm", msgSrc: "shopMsg" })}</div><small class="hint">직원만 보여요 · 열기만 하고 아무것도 보내지 않아요</small>` : `<small class="hint">등록된 업체 연락처가 없어요 (업체 편집 → 계약)</small>`;
    } catch (e) { return ""; }
  }
  function virtHtml(l, bks) {
    if (!isAdmin() || !bks.length || !window.lsVirtOf) return "";
    const pre = bks.filter(b => (b.status === "visited" || b.status === "settled") && (window.lsIsVirt ? window.lsIsVirt(b) : (typeof preStart !== "function" || preStart(b))));
    if (!pre.length) return "";
    const rate = l.rate != null && l.rate !== "" ? +l.rate : null, v = window.lsVirtOf(pre, rate);
    return `<div class="vr-box"><b>📊 계약했다면 벌었을 수수료 <span class="vr-tag">가상(분석용)</span></b>
      <div class="vr-sum"><b>${v.nA ? num(v.sure) + "₫ ~ " + num(v.virt) + "₫" : num(v.virt) + "₫"}</b><span>${v.n}건${v.nA ? ` (가정 ${v.nA}건 포함 · 확실한 것만 ~ 가정 포함)` : ""} · 수수료율 ${rate != null ? rate + "% (이 카드)" : "예약 · 업체 · 기본 순서"}${v.unk ? ` · 금액 없음 ${v.unk}건 제외` : ""}</span></div>
      <small class="hint">실제 정산 · 매출에는 안 섞이는 참고 숫자예요.</small></div>`;
  }

  // ───────── ✉️ 파트너십 제안 문구 (컨택 대상 ① · 연락함 ② · 답변·협의 중 ③) — 영어 · 자동 발송 없음 · 수수료 · 계약 조건 · 손님 정보 없음 ─────────
  const PT_STEP = { target: 1, contacted: 2, negotiating: 3 };
  const PT_KO = {
    1: "엉클데이 소개 → 지금까지 '엉클데이' 이름으로 {n}건을 연결했고 가장 최근은 {날짜} → 더 적극적으로 협력하고 정식 파트너십을 맺고 싶다 → 짧은 제안서를 보내도 될지, 편한 전달 방법은 무엇인지 → 감사",
    2: "엉클데이예요. 앞서 보낸 파트너십 메시지의 후속이에요. 관심이 있으시면 짧은 제안서를 보내 드릴게요. 감사합니다.",
    3: "답변 감사합니다. 파트너십 제안서를 보내 드려요. 궁금한 점이나 조정하고 싶은 부분이 있으면 알려 주세요." };
  const ptDay = ymd => { try { return new Date(ymd + "T00:00:00Z").toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" }); } catch (e) { return ""; } };
  const vnToday = () => new Date(Date.now() + 7 * 36e5).toISOString().slice(0, 10);
  // 확정 · 방문 · 정산만 (취소 · 불가 · 노쇼 · 접수 · 🧪 테스트 제외) — 예약 표가 없으면(현장 영업) 카드에 저장된 숫자를 써요. 모르면 null (지어내지 않아요)
  function ptFacts(l) {
    if (!l.shop_id) return { n: null, last: null, why: "사이트 업체와 연결되면 확정 건수가 채워져요" };
    const all = typeof BOOKINGS !== "undefined" && Array.isArray(BOOKINGS) && BOOKINGS.length ? BOOKINGS : null;
    if (all && isAdmin()) {
      const ok = all.filter(b => b.shop_id === l.shop_id && ["confirmed", "visited", "settled"].includes(b.status));
      const past = ok.map(b => b.visit_date).filter(d => d && d <= vnToday()).sort();
      return { n: ok.length, last: past.length ? past[past.length - 1] : null };
    }
    return { n: +l.bk_count > 0 ? +l.bk_count : null, last: l.last_bk && l.last_bk <= vnToday() ? l.last_bk : null, why: "예약 표를 아직 못 불러와 카드에 저장된 숫자를 썼어요" };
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
    return `Thank you for your reply, ${name}!\nHere is our partnership proposal: ${link || "[제안서 링크를 넣어 주세요]"}.\nPlease let us know if you have any questions or would like to adjust anything.`;
  }
  const PT_NAME = { 1: "① 첫 제안", 2: "② 확인", 3: "③ 제안서 전달" };
  function ptMount(el, l, api) {
    if (!el) return;
    const col = typeof leadCol === "function" ? leadCol(l) : l.stage, step = PT_STEP[col];
    if (!isAdmin() || l.is_test || !step || col === "signed") { el.hidden = true; el.innerHTML = ""; return; }
    el.hidden = false;
    const f = ptFacts(l), nmEn = enName(l);
    el.innerHTML = `<h4>✉️ 파트너십 제안 문구 <small>${PT_NAME[step]} · 영어 · 자동으로 보내지 않아요</small></h4>
      ${step === 3 ? `<label class="f" style="margin:0"><span>제안서 링크 또는 파일 이름</span><input id="ptLink" maxlength="300" placeholder="제안서 링크를 넣어 주세요" style="padding:8px 10px;border:1px solid #eadfc9;border-radius:10px;width:100%;box-sizing:border-box"></label>` : ""}
      ${!nmEn ? `<small class="hint" style="color:#b42318;font-weight:700">⚠ 영문 업체명 확인 필요 · 한국어 이름은 영어 문구에 쓰지 않아요 · 문구의 ${PH} 자리를 채워서 보내 주세요</small>` : ""}
      ${step === 1 && f.n == null ? `<small class="hint">⚠ 확정 건수를 확인하지 못해 건수 문장을 뺐어요${f.why ? " · " + esc(f.why) : ""}</small>` : ""}
      ${step === 1 && f.n && !f.last ? `<small class="hint">지난 확정 방문일이 없어 '가장 최근' 날짜 문장은 뺐어요</small>` : ""}
      <textarea id="ptTxt" rows="${step === 1 ? 11 : 5}" readonly style="width:100%;box-sizing:border-box"></textarea>
      <details class="sl-det"><summary>한국어 뜻 보기</summary><p class="hint" style="margin:6px 0 0">${esc(PT_KO[step].replace("{n}", f.n ? f.n : "확인 필요").replace("{날짜}", f.last ? ptDay(f.last) : "확인 필요"))}</p></details>
      <div class="sl-pr"><button class="btn sm" id="ptCopy" type="button">📋 복사</button><input id="ptMemo" maxlength="80" placeholder="${step === 1 ? "옮길 때 남길 메모 한 줄 (선택)" : "메모 한 줄 (선택)"}" style="flex:1 1 140px;min-width:0;padding:8px 10px;border:1px solid #eadfc9;border-radius:10px"><button class="btn sm main" id="ptSent" type="button">✅ 보냈어요</button></div>
      <small class="hint">[보냈어요]를 누르면 업체 연락 기록을 남겨요${step === 1 ? " · 카드는 '연락함'으로 옮겨져요" : " · 카드 칸은 그대로예요"} · 실제 전송은 직접 해 주세요</small>`;
    const txt = el.querySelector("#ptTxt"), link = el.querySelector("#ptLink");
    const val = () => (link ? link.value.trim() : "");
    const fill = () => { txt.value = ptText(step, nmEn, f, val()); const off = step === 3 && !val(); el.querySelector("#ptCopy").disabled = off; el.querySelector("#ptSent").disabled = off; };
    fill(); if (link) link.oninput = fill;
    el.querySelector("#ptCopy").onclick = () => { if (!nmEn && !confirm("영문 업체명이 비어 있어요. 그래도 복사할까요?")) return; copy(txt.value, "제안 문구를 복사했어요"); };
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
        if (step === 1 && api && api.save) await api.save({ stage: "contacted" }, "연락함으로 옮기고 업체 연락 기록을 남겼어요");
        else { toast("업체 연락 기록을 남겼어요"); if (api && api.log) api.log(); }
      } catch (e) { if (typeof dbErr === "function") dbErr(e, "연락 기록"); else toast("기록하지 못했어요"); }
      b.disabled = false;
    };
  }

  async function mount(box, l, api) {
    if (!box) return; const my = ++SEQ; box.hidden = false;
    if (isAdmin() && window.lsLoadRate) { try { await window.lsLoadRate(); } catch (e) { /* 기본값 */ } }
    if (my !== SEQ) return;
    const bks = bkOf(l.shop_id), s = summary(l, bks), adm = isAdmin();
    const stName = typeof ST_SHORT !== "undefined" ? ST_SHORT : {};
    const est = b => { try { const e = window.lsEstAmt && window.lsEstAmt(b); return e && e.amt != null ? num(e.amt) + "₫" : "-"; } catch (x) { return "-"; } };
    const rng = s.first ? `${esc(s.first)}${s.last && s.last !== s.first ? " ~ " + esc(s.last) : ""}` : "";
    const list = adm && bks.length ? `<details class="sl-det"><summary>예약 ${bks.length}건 보기</summary><div class="sl-tw"><table class="sl-tbl"><thead><tr><th>방문일</th><th>인원</th><th>메뉴</th><th>상태</th><th>예상 금액</th></tr></thead><tbody>${bks.slice().sort((a, b) => (b.visit_date || "").localeCompare(a.visit_date || "")).map(b => `<tr><td>${esc(b.visit_date || "")}</td><td>${+b.people || "-"}명</td><td>${esc(b.menu_name || "-")}</td><td><span class="sl-pill">${esc(stName[b.status] || b.status)}</span></td><td class="r">${est(b)}</td></tr>`).join("")}</tbody></table></div></details>` : "";
    const ctLine = adm && l.shop_id && window.salesCt && window.salesCt(l.shop_id) ? (c => `<div class="sl-ct"><b>✍️ 전자서명 계약</b><span class="sl-pill ${c.s === "signed" ? "ok" : c.s === "expired" ? "bad" : ""}">${{ signed: "서명 완료", opened: "업체가 열었지만 서명 전", sent: "링크 보냄 (서명 전)", expired: "링크 만료" }[c.s]}</span>${c.at ? `<span class="sl-mut">${esc(String(c.at).slice(0, 10))}</span>` : ""}${c.s === "signed" && l.stage !== "live" ? `<small class="hint">서명되면 카드가 입점으로 옮겨져요 · 이 카드는 서명 전에 이미 있던 거라면 직접 옮겨 주세요</small>` : ""}</div>`)(window.salesCt(l.shop_id)) : "";
    box.innerHTML = `<div class="sl-head"><h3>🗂 영업 자료</h3><span class="sl-badge">${adm ? "관리자 · 영업" : "영업"}</span></div>
      <div class="sl-card sl-top"><div class="sl-sum"><b>📅 예약 ${s.n}건 · ${s.p}명</b>${rng ? `<span class="sl-range">${rng}</span>` : ""}</div>${!l.shop_id ? `<div class="hint">사이트 업체와 연결되면 예약이 보여요</div>` : ""}${list}${ctLine}<div id="slInq"></div></div>
      <div class="sl-card"><h4>🔗 소개 자료 링크</h4>${LINKS.map(([n, u], i) => `<div class="sl-link"><span class="sl-ic">${esc(n.split(" ")[0])}</span><span class="sl-ln">${esc(n.slice(n.indexOf(" ") + 1))}</span><a class="btn sm" href="${u}" target="_blank" rel="noopener noreferrer">열기</a><button class="btn sm" data-slc="${i}">복사</button></div>`).join("")}</div>
      <div class="sl-card" id="slPt" hidden></div>
      <div class="sl-card"><h4>✉️ 업체에 보낼 요약 문구 <small>숫자만 · 손님 이름 · 연락처 없음</small></h4>
        <div class="sl-pr"><select id="slLang" data-ss><option value="vi">베트남어</option><option value="en">영어</option><option value="ko">한국어</option></select><button class="btn sm main" id="slCopy">📋 문구 복사</button></div>
        <textarea id="slTxt" rows="4" readonly></textarea></div>
      ${virtHtml(l, bks) ? `<div class="sl-card">${virtHtml(l, bks)}</div>` : ""}
      <div id="slCt" class="sl-ctc"></div>`;
    const fill = () => { box.querySelector("#slTxt").value = (lg => pitch(lg, lg === "ko" ? l.name : (enName(l) || PH), s))(box.querySelector("#slLang").value); };
    fill(); box.querySelector("#slLang").onchange = fill;
    try { ptMount(box.querySelector("#slPt"), l, api); } catch (e) { console.error(e); }
    box.querySelector("#slCopy").onclick = () => { if (box.querySelector("#slTxt").value.includes(PH) && !confirm("영문 업체명이 비어 있어요. 그래도 복사할까요?")) return; copy(box.querySelector("#slTxt").value, "문구를 복사했어요"); }
    box.querySelectorAll("[data-slc]").forEach(b => b.onclick = () => copy(LINKS[+b.dataset.slc][1], "링크를 복사했어요"));
    if (adm && l.shop_id) {
      const [ir, ch] = await Promise.all([inqRows(l.shop_id), contactHtml(l.shop_id)]); if (my !== SEQ) return;
      if (ir) box.querySelector("#slInq").innerHTML = `<details class="sl-det"><summary>💬 문의 이력 ${ir.length}건</summary><ul class="sl-tl">${ir.map(x => `<li><b>${esc(String(x.created_at || "").slice(0, 10))}</b><span>${esc(x.result || "")}${Array.isArray(x.topics) && x.topics.length ? " · " + esc(x.topics.join(", ")) : ""}</span></li>`).join("") || "<li>-</li>"}</ul></details>`;
      box.querySelector("#slCt").innerHTML = ch;
    }
  }
  window.salesMount = mount; window.salesPitch = pitch; window.salesSummary = summary;
})();

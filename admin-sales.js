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

  async function mount(box, l) {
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
      <div class="sl-card"><h4>✉️ 업체에 보낼 요약 문구 <small>숫자만 · 손님 이름 · 연락처 없음</small></h4>
        <div class="sl-pr"><select id="slLang" data-ss><option value="vi">베트남어</option><option value="en">영어</option><option value="ko">한국어</option></select><button class="btn sm main" id="slCopy">📋 문구 복사</button></div>
        <textarea id="slTxt" rows="4" readonly></textarea></div>
      ${virtHtml(l, bks) ? `<div class="sl-card">${virtHtml(l, bks)}</div>` : ""}
      <div id="slCt" class="sl-ctc"></div>`;
    const fill = () => { box.querySelector("#slTxt").value = pitch(box.querySelector("#slLang").value, l.name, s); };
    fill(); box.querySelector("#slLang").onchange = fill;
    box.querySelector("#slCopy").onclick = () => copy(box.querySelector("#slTxt").value, "문구를 복사했어요");
    box.querySelectorAll("[data-slc]").forEach(b => b.onclick = () => copy(LINKS[+b.dataset.slc][1], "링크를 복사했어요"));
    if (adm && l.shop_id) {
      const [ir, ch] = await Promise.all([inqRows(l.shop_id), contactHtml(l.shop_id)]); if (my !== SEQ) return;
      if (ir) box.querySelector("#slInq").innerHTML = `<details class="sl-det"><summary>💬 문의 이력 ${ir.length}건</summary><ul class="sl-tl">${ir.map(x => `<li><b>${esc(String(x.created_at || "").slice(0, 10))}</b><span>${esc(x.result || "")}${Array.isArray(x.topics) && x.topics.length ? " · " + esc(x.topics.join(", ")) : ""}</span></li>`).join("") || "<li>-</li>"}</ul></details>`;
      box.querySelector("#slCt").innerHTML = ch;
    }
  }
  window.salesMount = mount; window.salesPitch = pitch; window.salesSummary = summary;
})();

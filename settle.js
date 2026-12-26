// 업체용 금액 확인 화면 (일회용 링크 settle.html#열쇠) — 로그인 없음 · 공개 키로 DB 함수 3개만 불러요
// 보이는 것: 예약 번호 · 업체 이름 · 날짜 · 시간 · 메뉴 · 인원 · 손님 이름 첫 글자 · 예상 금액 / 안 보이는 것: 손님 연락처 · 요청사항 · 채팅 · 다른 예약 · 수수료 조건
// 시간을 약속하는 말은 쓰지 않아요.
(function () {
  "use strict";
  const T = {
    vi: {
      payT: "Chuyển khoản hoa hồng cho Uncle Day", payC: "Hoa hồng cần chuyển", payBank: "Thông tin chuyển khoản", bName: "Ngân hàng", bBranch: "Chi nhánh", bHolder: "Chủ tài khoản", bNo: "Số tài khoản", bCur: "Tiền tệ", payMemo: "Nội dung chuyển khoản: mã đặt lịch {c}",
      payBtn: "Đã chuyển khoản", payBtnSending: "Đang gửi…", payNone: "Thông tin tài khoản chưa có. Vui lòng liên hệ Uncle Day.", payReported: "Đã báo chuyển khoản. Uncle Day sẽ kiểm tra.", payDone: "Uncle Day đã nhận hoa hồng. Cảm ơn bạn!", payErr: "Không gửi được. Vui lòng thử lại.", copy: "Sao chép", copied: "Đã chép",
      bad: "Không thể mở liên kết", badP: "Liên kết không đúng, đã hết hạn hoặc đã được đóng. Vui lòng liên hệ Uncle Day.",
      title: "Xác nhận số tiền khách thanh toán", sub: "Vui lòng xác nhận để Uncle Day tính hoa hồng chính xác.",
      code: "Mã đặt lịch", shop: "Cơ sở", when: "Ngày giờ", menu: "Dịch vụ", people: "Số người", guest: "Khách",
      q: "Khách đã đến chưa?", qHint: "Chọn một trong các lựa chọn bên dưới.",
      same: "Đúng, số tiền là {a}", sameRef: "Đúng, số tiền là {a}", other: "Số tiền khác", noVisit: "Khách không đến",
      ref: "Giá tham khảo", refHint: "Giá tham khảo theo bảng giá. Số tiền thực tế có thể khác.", menuHint: "Giá theo bảng giá của cơ sở.",
      amount: "Số tiền khách đã thanh toán (₫)", reason: "Lý do khác với giá dự kiến", reasonPick: "— Chọn lý do —",
      r_discount: "Giảm giá / khuyến mãi", r_menu_changed: "Khách đổi dịch vụ", r_extra: "Khách dùng thêm dịch vụ", r_other: "Lý do khác",
      note: "Ghi chú (không bắt buộc)", send: "Gửi", sending: "Đang gửi…", cancel: "Quay lại",
      confirmNo: "Xác nhận khách không đến?", confirmNoP: "Uncle Day sẽ kiểm tra lại trường hợp này.", yesNo: "Xác nhận: khách không đến",
      sure: "Số tiền {a} có đúng không?\nVui lòng kiểm tra xem có thừa hoặc thiếu số 0 không.", eAmount: "Vui lòng nhập số tiền hợp lệ.", eReason: "Số tiền thấp hơn giá dự kiến. Vui lòng chọn lý do.", eFail: "Không gửi được. Vui lòng kiểm tra kết nối và thử lại.", eClosed: "Đã được xác nhận nên không thể sửa nữa.",
      doneT: "Đã gửi, cảm ơn bạn", doneP: "Số tiền bạn gửi: {a}. Uncle Day sẽ kiểm tra lại.", doneNo: "Bạn đã báo khách không đến. Uncle Day sẽ kiểm tra lại.",
      edit: "Sửa lại", closedT: "Đã xác nhận", closedP: "Số tiền đã được xác nhận: {a}.",
    },
    ko: {
      payT: "엉클데이에 수수료 입금", payC: "입금할 수수료", payBank: "입금 계좌", bName: "은행", bBranch: "지점", bHolder: "예금주", bNo: "계좌번호", bCur: "통화", payMemo: "입금자명 또는 메모: 예약 번호 {c}",
      payBtn: "입금했어요", payBtnSending: "보내는 중…", payNone: "계좌 정보가 아직 없어요. 엉클데이로 문의해 주세요.", payReported: "입금했다고 알려 주셨어요. 엉클데이가 확인해요.", payDone: "엉클데이가 수수료를 받았어요. 감사합니다!", payErr: "보내지 못했어요. 다시 눌러 주세요.", copy: "복사", copied: "복사됨",
      bad: "링크를 열 수 없어요", badP: "링크가 맞지 않거나 기간이 지났거나 이미 닫혔어요. 엉클데이로 문의해 주세요.",
      title: "손님이 결제한 금액을 확인해 주세요", sub: "수수료를 정확히 계산하기 위해 확인이 필요해요.",
      code: "예약 번호", shop: "업체", when: "날짜 · 시간", menu: "메뉴", people: "인원", guest: "손님",
      q: "손님이 방문했나요?", qHint: "아래에서 하나를 골라 주세요.",
      same: "맞아요, 금액은 {a}", sameRef: "맞아요, 금액은 {a}", other: "금액이 달라요", noVisit: "방문하지 않았어요",
      ref: "참고 가격", refHint: "가격표 기준 참고 가격이에요. 실제 금액은 다를 수 있어요.", menuHint: "업체 가격표 기준 금액이에요.",
      amount: "손님이 결제한 금액 (₫)", reason: "예상 금액과 다른 이유", reasonPick: "— 이유 선택 —",
      r_discount: "할인 · 이벤트", r_menu_changed: "손님이 메뉴를 바꿈", r_extra: "추가 서비스 이용", r_other: "그 밖의 이유",
      note: "메모 (선택)", send: "보내기", sending: "보내는 중…", cancel: "돌아가기",
      confirmNo: "방문하지 않은 게 맞나요?", confirmNoP: "엉클데이가 이 건을 다시 확인해요.", yesNo: "확인: 방문하지 않았어요",
      sure: "{a} 이 맞나요?\n0이 많거나 적게 들어가지 않았는지 확인해 주세요.", eAmount: "올바른 금액을 입력해 주세요.", eReason: "예상 금액보다 낮아요. 이유를 골라 주세요.", eFail: "보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.", eClosed: "이미 확인이 끝나 고칠 수 없어요.",
      doneT: "보냈어요, 감사합니다", doneP: "보낸 금액: {a}. 엉클데이가 확인해요.", doneNo: "방문하지 않았다고 알려 주셨어요. 엉클데이가 확인해요.",
      edit: "다시 고치기", closedT: "확인이 끝났어요", closedP: "확인된 금액: {a}.",
    },
    en: {
      payT: "Pay the commission to Uncle Day", payC: "Commission to pay", payBank: "Bank details", bName: "Bank", bBranch: "Branch", bHolder: "Account holder", bNo: "Account number", bCur: "Currency", payMemo: "Transfer note: booking code {c}",
      payBtn: "I have transferred", payBtnSending: "Sending…", payNone: "Bank details are not available yet. Please contact Uncle Day.", payReported: "You reported the transfer. Uncle Day will check it.", payDone: "Uncle Day has received the commission. Thank you!", payErr: "Could not send. Please try again.", copy: "Copy", copied: "Copied",
      bad: "This link can't be opened", badP: "The link is incorrect, has expired or has been closed. Please contact Uncle Day.",
      title: "Please confirm the amount the guest paid", sub: "We need this to calculate the commission correctly.",
      code: "Booking code", shop: "Shop", when: "Date & time", menu: "Service", people: "Guests", guest: "Guest",
      q: "Did the guest visit?", qHint: "Choose one option below.",
      same: "Correct, the amount is {a}", sameRef: "Correct, the amount is {a}", other: "Different amount", noVisit: "The guest did not come",
      ref: "Reference price", refHint: "Reference price from the price list. The actual amount may differ.", menuHint: "Price from the shop's price list.",
      amount: "Amount the guest paid (₫)", reason: "Why it differs from the expected price", reasonPick: "— Select a reason —",
      r_discount: "Discount / promotion", r_menu_changed: "Guest changed the service", r_extra: "Extra service used", r_other: "Other reason",
      note: "Note (optional)", send: "Send", sending: "Sending…", cancel: "Back",
      confirmNo: "Confirm the guest did not come?", confirmNoP: "Uncle Day will review this booking.", yesNo: "Confirm: guest did not come",
      sure: "Is {a} correct?\nPlease check that no zero is missing or added by mistake.", eAmount: "Please enter a valid amount.", eReason: "The amount is lower than expected. Please choose a reason.", eFail: "Could not send. Please check your connection and try again.", eClosed: "Already confirmed, so it can no longer be changed.",
      doneT: "Sent, thank you", doneP: "Amount you sent: {a}. Uncle Day will review it.", doneNo: "You reported that the guest did not come. Uncle Day will review it.",
      edit: "Edit", closedT: "Confirmed", closedP: "Confirmed amount: {a}.",
    },
  };
  const KEY = (location.hash || "").replace(/^#/, "").trim().toLowerCase();
  let L = "vi", V = null, MODE = "ask", sentAmt = null, sentNo = false;
  try { const q = (navigator.language || "").slice(0, 2); if (q === "ko") L = "ko"; else if (q === "en") L = "en"; } catch (e) { /* 기본 베트남어 */ }
  const root = document.getElementById("root");
  const t = k => (T[L] && T[L][k]) || T.vi[k] || k;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const vnd = n => Number(n).toLocaleString("en-US") + " ₫";
  const pick = o => (o && typeof o === "object" ? (o[L] || o.vi || o.en || o.ko || "") : o || "");
  async function rpc(fn, args) {
    const h = { apikey: SUPA.key, "Content-Type": "application/json" }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args), cache: "no-store", referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  }
  function menuLines(v) {
    if (Array.isArray(v.items) && v.items.length > 1) return v.items.map(x => `${esc(pick(x.nm) || x.menu || "-")}${x.min ? ` (${x.min}′)` : ""} × ${+x.qty || 1}`);
    const nm = (v.menu && v.menu.name && pick(v.menu.name)) || v.menu_name || "-";
    return [`${esc(nm)}${v.menu_min ? ` (${+v.menu_min}′)` : ""}`];
  }
  function info() {
    const d = V.visit_date ? String(V.visit_date).split("-").reverse().join("/") : "-";
    return `<div class="card"><h1>${t("title")}</h1><p class="sub">${t("sub")}</p>
      <div class="row"><span>${t("code")}</span><b>${esc(V.code)}</b></div>
      <div class="row"><span>${t("shop")}</span><b>${esc(pick(V.shop_name))}</b></div>
      <div class="row"><span>${t("when")}</span><b>${esc(d)} · ${esc(V.visit_time || "-")}</b></div>
      <div class="row"><span>${t("menu")}</span><b>${menuLines(V).join("<br>")}</b></div>
      <div class="row"><span>${t("people")}</span><b>${+V.people || 1}</b></div>
      ${V.guest ? `<div class="row"><span>${t("guest")}</span><b>${esc(V.guest)}</b></div>` : ""}</div>`;
  }
  function payBox() {
    const p = V.pay; if (!p || !p.commission) return "";
    if (p.state === "received") return `<div class="ok"><b>${t("payDone")}</b></div>`;
    const b = p.bank || {}, row = (k, v) => v ? `<div class="row"><span>${t(k)}</span><b>${esc(v)}</b></div>` : "";
    const rows = row("bName", b.name) + row("bBranch", b.branch) + row("bHolder", b.holder) + (b.no ? `<div class="row"><span>${t("bNo")}</span><b id="bkNo">${esc(b.no)}</b></div>` : "") + row("bCur", b.cur);
    return `<div class="card"><h1>${t("payT")}</h1><div class="hint">${t("payC")}</div><div class="big">${vnd(p.commission)}</div>
      ${rows ? `<p class="hint" style="margin-top:12px">${t("payBank")}</p>${rows}${b.no ? `<button type="button" class="alt" id="bCp">${t("copy")}</button>` : ""}<p class="hint">${t("payMemo").replace("{c}", esc(V.code))}</p>` : `<p class="hint">${t("payNone")}</p>`}
      ${p.state === "shop_paid" ? `<div class="ok"><b>${t("payReported")}</b></div>` : `<div class="err" id="perr" role="alert"></div><button type="button" class="go" id="bPaid">${t("payBtn")}</button>`}</div>`;
  }
  function bindPay() {
    const cp = root.querySelector("#bCp"); if (cp) cp.onclick = () => { try { navigator.clipboard.writeText(root.querySelector("#bkNo").textContent); cp.textContent = t("copied"); } catch (e) { /* 복사 못 해도 숫자는 보여요 */ } };
    const pb = root.querySelector("#bPaid"); if (!pb) return;
    pb.onclick = async () => {
      pb.disabled = true; pb.textContent = t("payBtnSending"); const e = root.querySelector("#perr");
      try { const r = await rpc("settle_paid_report", { p_key: KEY, p_note: null });
        if (r && r.ok) { V.pay.state = "shop_paid"; draw(); return; }
        e.textContent = t("payErr");
      } catch (x) { e.textContent = t("payErr"); }
      pb.disabled = false; pb.textContent = t("payBtn");
    };
  }
  function bad() { root.innerHTML = `<div class="center"><h1>${t("bad")}</h1><p>${t("badP")}</p></div>`; }
  function draw() {
    if (!V) return bad();
    const exp = V.expected_amount != null ? Number(V.expected_amount) : null;
    let h = info();
    if (!V.editable) {
      h += `<div class="ok"><b>${t("closedT")}</b><p style="margin:6px 0 0">${t("closedP").replace("{a}", V.final_amount != null ? vnd(V.final_amount) : "-")}</p></div>`;
      h += payBox();
      root.innerHTML = h; bindPay(); return;
    }
    if (MODE === "done") {
      h += `<div class="ok"><b>${t("doneT")}</b><p style="margin:6px 0 0">${sentNo ? t("doneNo") : t("doneP").replace("{a}", vnd(sentAmt))}</p></div><button type="button" class="alt" id="bEdit">${t("edit")}</button>`;
      root.innerHTML = h; root.querySelector("#bEdit").onclick = () => { MODE = "ask"; draw(); }; return;
    }
    if (MODE === "no") {
      h += `<div class="card"><p class="q">${t("confirmNo")}</p><p class="hint">${t("confirmNoP")}</p>
        <label class="f">${t("note")}<textarea id="fNote" maxlength="200"></textarea></label><div class="err" id="err" role="alert"></div>
        <button type="button" class="go" id="bNo">${t("yesNo")}</button><button type="button" class="alt" id="bBack">${t("cancel")}</button></div>`;
      root.innerHTML = h;
      root.querySelector("#bBack").onclick = () => { MODE = "ask"; draw(); };
      root.querySelector("#bNo").onclick = async ev => {
        const b = ev.currentTarget, e = root.querySelector("#err"); b.disabled = true; b.textContent = t("sending"); e.textContent = "";
        try { const r = await rpc("settle_no_visit", { p_key: KEY, p_note: root.querySelector("#fNote").value || null });
          if (r && r.ok) { sentNo = true; MODE = "done"; V.state = r.state; draw(); return; }
          e.textContent = r && r.err === "closed" ? t("eClosed") : t("eFail");
        } catch (x) { e.textContent = t("eFail"); }
        b.disabled = false; b.textContent = t("yesNo");
      }; return;
    }
    const hintTxt = exp != null ? (V.expected_src === "ref" ? t("refHint") : t("menuHint")) : "";
    h += `<div class="card"><p class="q">${t("q")}</p><p class="hint">${t("qHint")}</p>`;
    if (exp != null) h += `<div class="hint">${V.expected_src === "ref" ? t("ref") : ""}</div><div class="big">${vnd(exp)}</div><p class="hint">${hintTxt}</p>
      <button type="button" class="go" id="bSame">${t("same").replace("{a}", vnd(exp))}</button>`;
    h += `<button type="button" class="alt" id="bOther">${t("other")}</button><button type="button" class="alt no" id="bNoV">${t("noVisit")}</button>
      <div id="box" ${exp != null ? "hidden" : ""}>
        <label class="f">${t("amount")}<input id="fAmt" type="text" inputmode="numeric" autocomplete="off"></label>
        <label class="f" id="wReason" hidden>${t("reason")}<select id="fReason"><option value="">${t("reasonPick")}</option>
          ${["discount", "menu_changed", "extra", "other"].map(k => `<option value="${k}">${t("r_" + k)}</option>`).join("")}</select></label>
        <label class="f">${t("note")}<textarea id="fNote" maxlength="200"></textarea></label>
        <div class="err" id="err" role="alert"></div><button type="button" class="go" id="bSend">${t("send")}</button></div></div>`;
    root.innerHTML = h;
    const $ = s => root.querySelector(s);
    const amt = () => { const d = $("#fAmt").value.replace(/[^0-9]/g, ""); return d === "" ? null : Number(d); };
    const syncReason = () => { const a = amt(); $("#wReason").hidden = !(exp != null && a != null && a < exp); };
    $("#fAmt").oninput = () => { const a = amt(); $("#fAmt").value = a == null ? "" : a.toLocaleString("en-US"); syncReason(); };
    $("#bOther").onclick = () => { $("#box").hidden = false; $("#fAmt").focus(); };
    $("#bNoV").onclick = () => { MODE = "no"; draw(); };
    async function send(a, reason, note, btn, label) {
      const e = $("#err"); if (e) e.textContent = ""; btn.disabled = true; btn.textContent = t("sending");
      try {
        const r = await rpc("settle_submit", { p_key: KEY, p_amount: a, p_reason: reason || null, p_note: note || null });
        if (r && r.ok) { sentAmt = a; sentNo = false; MODE = "done"; V.state = r.state; draw(); return; }
        const m = r && r.err === "reason" ? t("eReason") : r && r.err === "amount" ? t("eAmount") : r && r.err === "closed" ? t("eClosed") : t("eFail");
        if (e) e.textContent = m; else alert(m);
      } catch (x) { if (e) e.textContent = t("eFail"); else alert(t("eFail")); }
      btn.disabled = false; btn.textContent = label;
    }
    if ($("#bSame")) $("#bSame").onclick = ev => send(exp, null, null, ev.currentTarget, t("same").replace("{a}", vnd(exp)));
    $("#bSend").onclick = ev => {
      const a = amt(), e = $("#err");
      if (a == null || a < 0) { e.textContent = t("eAmount"); return; }
      if (exp != null && a < exp && !$("#fReason").value) { e.textContent = t("eReason"); return; }
      if (exp != null && exp > 0 && (a >= exp * 3 || a * 3 <= exp) && !confirm(t("sure").replace("{a}", vnd(a)))) return;   // 예상 금액의 3배 이상 · 1/3 이하면 0 을 잘못 넣었는지 한 번 더 물어요
      send(a, $("#fReason").value, $("#fNote").value, ev.currentTarget, t("send"));
    };
  }
  function setLang(l) { L = l; document.documentElement.lang = l; document.querySelectorAll("#lg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.l === l))); draw(); }
  document.getElementById("lg").onclick = e => { const b = e.target.closest("button[data-l]"); if (b) setLang(b.dataset.l); };
  (async function init() {
    document.querySelectorAll("#lg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.l === L)));
    document.documentElement.lang = L;
    if (!/^[0-9a-f]{64}$/.test(KEY) || typeof SUPA === "undefined" || !SUPA.url) return bad();
    try { const v = await rpc("settle_view", { p_key: KEY }); V = v && v.ok ? v : null; } catch (e) { V = null; }
    if (V && (V.state === "agreed" || V.state === "amended") && V.shop_amount != null) { sentAmt = Number(V.shop_amount); MODE = "done"; }
    else if (V && (V.state === "no_visit" || V.state === "disputed") && V.shop_amount == null) { sentNo = true; MODE = "done"; }
    draw();
  })();
})();

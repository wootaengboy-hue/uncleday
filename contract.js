/* ✍️ 업체 계약서 전자서명 화면 (contract.html)
   - 주소: /contract.html#<열쇠>  (열쇠는 # 뒤에 있어서 서버 로그 · Referer 에 남지 않아요)
   - 로그인 없이 DB 함수 2개만 써요: contract_view(열쇠) · contract_sign(열쇠 …) — 시각 · IP · 기기 · 해시는 서버가 적어요
   - 열쇠가 틀렸거나 · 만료 · 이미 서명 · 취소여도 같은 '서명할 수 없어요' 화면만 보여요 (이유를 알려 주지 않아요)
   - 이 화면은 다른 사이트 파일(common.js · chat.js · 방문 통계)을 불러오지 않아요 */
(() => {
  "use strict";
  const KEY = (location.hash || "").replace(/^#/, "").trim().toLowerCase();
  const T = {
    vi: {
      title: "Hợp đồng hợp tác", sub: "Vui lòng đọc kỹ hợp đồng, sau đó ký ở phía dưới.", load: "Đang tải hợp đồng…",
      badT: "Không thể ký hợp đồng này", badP: "Liên kết không hợp lệ hoặc không còn hiệu lực. Vui lòng liên hệ Uncle Day để nhận liên kết mới.",
      ud: "Chữ ký của Uncle Day", signT: "Ký hợp đồng", name: "Họ tên người đại diện", ttl: "Chức vụ", phName: "Ví dụ: Nguyễn Văn A", phTtl: "Ví dụ: Giám đốc",
      mDraw: "Vẽ chữ ký", mType: "Gõ tên", hDraw: "Dùng ngón tay hoặc chuột để ký tại đây", clear: "Xóa", hType: "Nhập họ tên ở trên, chữ ký sẽ hiện ở đây",
      notice: "Chữ ký này được ghi nhận là sự đồng ý giao kết hợp đồng. Thời gian, địa chỉ IP và thiết bị của bạn sẽ được lưu lại làm bằng chứng.",
      agree: "Tôi đã đọc và đồng ý với nội dung hợp đồng ở trên.", go: "Ký hợp đồng", going: "Đang ký…",
      eName: "Vui lòng nhập họ tên.", eTtl: "Vui lòng nhập chức vụ.", eSig: "Vui lòng ký tên.", eAgree: "Vui lòng đánh dấu đồng ý.", eFail: "Chưa ký được. Vui lòng kiểm tra kết nối và thử lại.", eHash: "Nội dung hợp đồng không khớp. Vui lòng liên hệ Uncle Day.",
      okT: "Đã ký xong", okP: "Cảm ơn bạn. Hợp đồng đã được ký lúc {t}.", okH: "Mã xác nhận nội dung: {h}", exp: "Liên kết có hiệu lực đến {d}.", match: "Nội dung khớp", ver: "Phiên bản {v}",
      rvBanner: "Bản nháp để xem xét (chưa qua luật sư kiểm tra)", rvNote: "Đây là bản nháp để xem xét nên chưa thể ký. Khi Uncle Day gửi yêu cầu ký, bạn ký ngay trên cùng liên kết này.", eReview: "Bản nháp này chưa thể ký.",
      lgChg: "Màu vàng = nội dung mới thay đổi", lgDel: "gạch ngang = nội dung đã xóa", lgSign: "màu cam = chỗ Bên B tự ký / điền", hlOn: "Hiện đánh dấu", hlOff: "Ẩn đánh dấu", goSign: "Ký tên ✍", padLbl: "Ký tên ✍"
    },
    ko: {
      title: "파트너 계약서", sub: "계약 내용을 끝까지 읽은 뒤 아래에서 서명해 주세요.", load: "계약서를 불러오는 중…",
      badT: "서명할 수 없어요", badP: "링크가 올바르지 않거나 더 이상 사용할 수 없어요. 엉클데이에 새 링크를 요청해 주세요.",
      ud: "엉클데이 서명", signT: "계약서에 서명하기", name: "대표자 이름", ttl: "직함", phName: "예: Nguyễn Văn A", phTtl: "예: 대표 (Giám đốc)",
      mDraw: "직접 그리기", mType: "이름으로 서명", hDraw: "손가락이나 마우스로 여기에 서명해 주세요", clear: "지우기", hType: "위에 이름을 입력하면 서명이 여기에 표시돼요",
      notice: "이 서명은 계약 체결에 동의한 것으로 기록돼요. 서명한 시각 · IP 주소 · 기기 정보가 증거로 함께 저장돼요.",
      agree: "위 계약 내용을 읽었고 이에 동의합니다.", go: "서명하기", going: "서명하는 중…",
      eName: "이름을 입력해 주세요.", eTtl: "직함을 입력해 주세요.", eSig: "서명을 해 주세요.", eAgree: "동의에 체크해 주세요.", eFail: "서명하지 못했어요. 연결을 확인하고 다시 시도해 주세요.", eHash: "계약 내용이 맞지 않아요. 엉클데이에 알려 주세요.",
      okT: "서명이 완료됐어요", okP: "감사합니다. {t}에 계약서에 서명했어요.", okH: "내용 확인 코드: {h}", exp: "이 링크는 {d}까지 사용할 수 있어요.", match: "내용 일치", ver: "버전 {v}",
      rvBanner: "검토용 초안 (변호사 확인 전)", rvNote: "검토용 초안이라 아직 서명할 수 없어요. 엉클데이가 서명을 요청하면 이 링크에서 그대로 서명하시면 돼요.", eReview: "이 계약서는 아직 서명할 수 없어요.",
      lgChg: "노란색 = 새로 바뀐 내용", lgDel: "취소선 = 삭제된 내용", lgSign: "주황 = 업체가 직접 서명·입력할 곳", hlOn: "형광펜 보기", hlOff: "형광펜 끄기", goSign: "서명하기 ✍", padLbl: "서명 ✍ Ký tên"
    },
    en: {
      title: "Partnership Agreement", sub: "Please read the agreement carefully, then sign below.", load: "Loading the agreement…",
      badT: "This agreement cannot be signed", badP: "The link is not valid or is no longer available. Please ask Uncle Day for a new link.",
      ud: "Uncle Day signature", signT: "Sign the agreement", name: "Representative's full name", ttl: "Job title", phName: "e.g. Nguyễn Văn A", phTtl: "e.g. Director",
      mDraw: "Draw", mType: "Type name", hDraw: "Sign here with your finger or mouse", clear: "Clear", hType: "Type your name above and your signature will appear here",
      notice: "This signature is recorded as your consent to enter into the agreement. The time, IP address and device you used are stored as evidence.",
      agree: "I have read and agree to the agreement above.", go: "Sign the agreement", going: "Signing…",
      eName: "Please enter your name.", eTtl: "Please enter your job title.", eSig: "Please add your signature.", eAgree: "Please tick the agreement box.", eFail: "Could not sign. Please check your connection and try again.", eHash: "The agreement text does not match. Please contact Uncle Day.",
      okT: "Signed", okP: "Thank you. The agreement was signed on {t}.", okH: "Content check code: {h}", exp: "This link is valid until {d}.", match: "Content verified", ver: "Version {v}",
      rvBanner: "Draft for review (before a lawyer's check)", rvNote: "This is a draft for review, so it cannot be signed yet. When Uncle Day asks you to sign, you can sign on this same link.", eReview: "This agreement cannot be signed yet.",
      lgChg: "Yellow = newly changed text", lgDel: "strikethrough = deleted text", lgSign: "orange = where you sign or fill in", hlOn: "Show highlights", hlOff: "Hide highlights", goSign: "Sign ✍", padLbl: "Sign ✍ Ký tên"
    }
  };
  let L = "vi", VIEW = null, METHOD = "draw", pad = null, PADCV = null, done = false, HL = null, IOB = null;
  const isIntro = () => !!(VIEW && VIEW !== "bad" && VIEW.ctype === "intro");
  const root = document.getElementById("root");
  const $ = s => root.querySelector(s);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const t = k => T[L][k];

  // ---- DB 함수 호출 (로그인 없이 · 공개 키만)
  async function rpc(fn, args) {
    const h = { apikey: SUPA.key, "Content-Type": "application/json" }; if (/^eyJ/.test(SUPA.key)) h.Authorization = "Bearer " + SUPA.key;
    const r = await fetch(`${SUPA.url}/rest/v1/rpc/${fn}`, { method: "POST", headers: h, body: JSON.stringify(args), cache: "no-store", referrerPolicy: "no-referrer" });
    if (!r.ok) throw new Error("http " + r.status);
    return r.json();
  }
  async function sha256(text) {
    if (!(window.crypto && crypto.subtle)) return null;
    const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
    return Array.from(new Uint8Array(d)).map(b => b.toString(16).padStart(2, "0")).join("");
  }
  // ---- 본문 정리: 허용한 태그 · 속성만 남겨요 (서버도 script 등을 막지만 한 번 더)
  const OK_TAG = new Set("H1 H2 H3 H4 H5 H6 P OL UL LI B STRONG I EM U BR HR TABLE THEAD TBODY TR TD TH BLOCKQUOTE SECTION DIV SPAN A SMALL SUP SUB MARK DEL INS".split(" "));
  const DROP = new Set("SCRIPT STYLE IFRAME OBJECT EMBED LINK META FORM INPUT BUTTON TEXTAREA SELECT SVG MATH IMG VIDEO AUDIO CANVAS BASE TEMPLATE NOSCRIPT".split(" "));
  function clean(node) {
    for (const ch of Array.from(node.childNodes)) {
      if (ch.nodeType === 8) { ch.remove(); continue; }
      if (ch.nodeType !== 1) continue;
      if (DROP.has(ch.tagName)) { ch.remove(); continue; }
      clean(ch);
      if (!OK_TAG.has(ch.tagName)) { while (ch.firstChild) node.insertBefore(ch.firstChild, ch); ch.remove(); continue; }
      for (const a of Array.from(ch.attributes)) {
        const n = a.name.toLowerCase();
        const keep = n === "lang" || n === "colspan" || n === "rowspan" || (n === "class" && /^[\w\- ]+$/.test(a.value));
        if (!keep) ch.removeAttribute(a.name);
      }
    }
  }
  const safeHtml = html => { const d = new DOMParser().parseFromString("<div>" + html + "</div>", "text/html").body.firstChild; clean(d); return d.innerHTML; };
  const fmtDT = iso => { try { return new Intl.DateTimeFormat(L === "ko" ? "ko-KR" : L === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso)) + " (UTC+7)"; } catch (e) { return iso; } };
  const fmtD = iso => { try { return new Intl.DateTimeFormat(L === "ko" ? "ko-KR" : L === "vi" ? "vi-VN" : "en-GB", { dateStyle: "medium", timeZone: "Asia/Ho_Chi_Minh" }).format(new Date(iso)); } catch (e) { return iso; } };

  // ---- 화면
  function setLang(l) {
    L = l; document.documentElement.lang = l;
    document.querySelectorAll("#lg button").forEach(b => b.setAttribute("aria-pressed", String(b.dataset.l === l)));
    render();
  }
  function render() {
    if (done) return renderDone();
    if (!VIEW) return;
    if (VIEW === "bad") return renderBad();
    const keep = { name: ($("#nm") || {}).value || "", ttl: ($("#tt") || {}).value || "", agree: !!($("#ag") || {}).checked };
    const parts = VIEW.parts, want = [L, "vi", "ko", "en"].find(l => parts[l]) || Object.keys(parts)[0];
    document.title = "Uncle Day · " + t("title");
    if (IOB) { IOB.disconnect(); IOB = null; }
    const rv = !!VIEW.review, intro = isIntro(), sgOn = intro && !rv, hlOn = intro && (HL == null ? VIEW.hl !== false : HL);
    const bar = intro ? `<div class="rvbar">${rv ? `<div class="rvban">${esc(t("rvBanner"))}</div>` : ""}<div class="lgd">${hlOn ? `<span class="lg-y">${esc(t("lgChg"))}</span> <span class="lg-d">${esc(t("lgDel"))}</span>` : ""}${sgOn ? ` <span class="lg-o">${esc(t("lgSign"))}</span>` : ""}<button type="button" class="hlb" id="hlb" aria-pressed="${hlOn}">${esc(t(hlOn ? "hlOff" : "hlOn"))}</button></div></div>` : "";
    root.innerHTML = `<h1>${esc(t("title"))}</h1><p class="sub">${esc(t("sub"))}</p>${bar}
      <div class="ct-paper${hlOn ? " hl" : ""}${sgOn ? " sg" : ""}" id="paper">${VIEW.html}</div>
      <p class="hashline">${VIEW.match ? `<b>✓ ${esc(t("match"))}</b> · ` : ""}${esc(t("ver").replace("{v}", VIEW.version || 1))} · ${esc(VIEW.hash.slice(0, 12))}</p>
      ${rv ? `<div class="card rvnote" id="rvNote">${esc(t("rvNote"))}</div>` : `<div class="card${intro ? " sgcard" : ""}" id="signCard">
        ${VIEW.ud_image ? `<div class="udsig"><img alt="" src="${esc(VIEW.ud_image)}"><div><b>${esc(t("ud"))}</b><small>${esc(VIEW.ud_signer || "")}${VIEW.ud_title ? " · " + esc(VIEW.ud_title) : ""}</small></div></div>` : ""}
        <h1 style="margin-top:${VIEW.ud_image ? 18 : 0}px">${esc(t("signT"))}</h1>
        <label class="f">${esc(t("name"))}<input type="text" id="nm" autocomplete="name" maxlength="80" placeholder="${esc(t("phName"))}" value="${esc(keep.name)}"></label>
        <label class="f">${esc(t("ttl"))}<input type="text" id="tt" autocomplete="organization-title" maxlength="80" placeholder="${esc(t("phTtl"))}" value="${esc(keep.ttl)}"></label>
        <div class="tabs" role="group"><button type="button" data-m="draw" aria-pressed="${METHOD === "draw"}">✍️ ${esc(t("mDraw"))}</button><button type="button" data-m="type" aria-pressed="${METHOD === "type"}">Aa ${esc(t("mType"))}</button></div>
        ${intro ? `<div class="padlbl">${esc(t("padLbl"))}</div>` : ""}
        <div id="drawBox" ${METHOD === "draw" ? "" : "hidden"}><div class="padbox" id="pbx"><div class="hint">${esc(t("hDraw"))}</div></div><div class="padbtn"><button type="button" id="clr">${esc(t("clear"))}</button></div></div>
        <div id="typeBox" ${METHOD === "type" ? "" : "hidden"}><div class="typed" id="typed"><span>${esc(t("hType"))}</span></div></div>
        <p class="note">${esc(t("notice"))}</p>
        <label class="ck"><input type="checkbox" id="ag" ${keep.agree ? "checked" : ""}><span>${esc(t("agree"))}</span></label>
        <div class="err" id="er" role="alert"></div>
        <button type="button" class="go" id="go" disabled>${esc(t("go"))}</button>
        ${VIEW.expires ? `<p class="exp">${esc(t("exp").replace("{d}", fmtD(VIEW.expires)))}</p>` : ""}
      </div>${sgOn ? `<button type="button" class="gosign" id="goSign">${esc(t("goSign"))}</button>` : ""}`}`;
    root.querySelectorAll(".ct-part").forEach(p => { p.hidden = p.getAttribute("lang") !== want && Object.keys(parts).length > 1; });
    if (intro) {
      // 갑(엉클데이 쪽) 서명 · 날짜 칸은 보여 주기만 해요 (계약 내용 · 해시는 그대로)
      root.querySelectorAll(".ct-a-sig").forEach(e => { if (VIEW.ud_image) e.innerHTML = `<img class="a-sig" alt="" src="${esc(VIEW.ud_image)}">`; });
      root.querySelectorAll(".ct-a-date").forEach(e => { if (VIEW.ud_signed_at) e.textContent = fmtD(VIEW.ud_signed_at); });
      const hb = $("#hlb"); if (hb) hb.onclick = () => { HL = !hlOn; render(); };
      const sc = $("#signCard");
      root.querySelectorAll(".ct-sign").forEach(e => { e.setAttribute("role", "button"); e.tabIndex = 0; const go = () => { if (sc) sc.scrollIntoView({ block: "center", behavior: "smooth" }); }; e.onclick = go; e.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); go(); } }; });
      const gs = $("#goSign"); if (gs && sc) {
        gs.onclick = () => sc.scrollIntoView({ block: "center", behavior: "smooth" });
        if (window.IntersectionObserver) { IOB = new IntersectionObserver(es => { gs.hidden = es.some(x => x.isIntersecting); }, { threshold: 0.35 }); IOB.observe(sc); }
      }
    }
    if (rv) return;
    // 서명 칸(캔버스)은 한 번만 만들어 옮겨 붙여요 → 언어를 바꿔도 그린 서명이 그대로 남아요
    if (!PADCV) { PADCV = document.createElement("canvas"); PADCV.id = "pad"; pad = UDPad.draw(PADCV, { onChange: () => { const x = $("#pbx"); if (x) x.classList.toggle("has", !pad.isEmpty()); upd(); } }); }
    $("#pbx").insertBefore(PADCV, $("#pbx").firstChild); $("#pbx").classList.toggle("has", !pad.isEmpty()); pad.size();
    root.querySelectorAll("[data-m]").forEach(b => b.onclick = () => { METHOD = b.dataset.m; root.querySelectorAll("[data-m]").forEach(x => x.setAttribute("aria-pressed", String(x.dataset.m === METHOD))); $("#drawBox").hidden = METHOD !== "draw"; $("#typeBox").hidden = METHOD !== "type"; if (METHOD === "draw") pad.size(); typedPrev(); upd(); });
    $("#clr").onclick = () => pad.clear();
    $("#nm").addEventListener("input", () => { typedPrev(); upd(); }); $("#tt").addEventListener("input", upd); $("#ag").addEventListener("change", upd);
    $("#go").onclick = submit;
    typedPrev(); upd();
  }
  function typedPrev() {
    const box = $("#typed"); if (!box) return; const v = ($("#nm").value || "").trim();
    const img = v ? UDPad.typed(v) : null; box.innerHTML = img ? `<img alt="" src="${img}">` : `<span>${esc(t("hType"))}</span>`;
  }
  const sigNow = () => METHOD === "draw" ? (pad ? pad.png() : null) : UDPad.typed(($("#nm").value || "").trim());
  function upd() { const b = $("#go"); if (b) b.disabled = !$("#ag").checked; if ($("#er")) $("#er").textContent = ""; }
  async function submit() {
    const er = $("#er"), nm = $("#nm").value.trim(), tt = $("#tt").value.trim();
    if (!nm) { er.textContent = t("eName"); $("#nm").focus(); return; }
    if (!tt) { er.textContent = t("eTtl"); $("#tt").focus(); return; }
    const img = sigNow(); if (!img) { er.textContent = t("eSig"); return; }
    if (!$("#ag").checked) { er.textContent = t("eAgree"); return; }
    if (VIEW.match === false) { er.textContent = t("eHash"); return; }
    const b = $("#go"); b.disabled = true; b.textContent = t("going");
    try {
      const r = await rpc("contract_sign", { p_key: KEY, p_name: nm, p_title: tt, p_image: img, p_method: METHOD, p_agree: true, p_lang: L });
      if (r && r.ok) { done = { at: r.signed_at, hash: r.hash }; renderDone(); window.scrollTo(0, 0); return; }
      if (r && r.err === "unavailable") { VIEW = "bad"; renderBad(); return; }
      er.textContent = r && r.err === "review" ? t("eReview") : r && r.err === "name" ? t("eName") : r && r.err === "title" ? t("eTtl") : r && r.err === "agree" ? t("eAgree") : r && r.err === "image" ? t("eSig") : t("eFail");
    } catch (e) { er.textContent = t("eFail"); }
    b.disabled = !$("#ag").checked; b.textContent = t("go");
  }
  function renderDone() {
    document.title = "Uncle Day · " + t("okT");
    root.innerHTML = `<div class="card center"><div style="font-size:48px">✅</div><h1>${esc(t("okT"))}</h1><p>${esc(t("okP").replace("{t}", fmtDT(done.at)))}</p><p class="hashline">${esc(t("okH").replace("{h}", done.hash))}</p></div>`;
  }
  function renderBad() {
    document.title = "Uncle Day · " + t("badT");
    root.innerHTML = `<div class="card center"><div style="font-size:44px">🔒</div><h1>${esc(t("badT"))}</h1><p>${esc(t("badP"))}</p></div>`;
  }

  // ---- 시작
  document.querySelectorAll("#lg button").forEach(b => b.onclick = () => setLang(b.dataset.l));
  (async () => {
    root.innerHTML = `<div class="center"><p>${esc(t("load"))}</p></div>`;
    if (!/^[0-9a-f]{64}$/.test(KEY) || typeof SUPA === "undefined" || !SUPA.url) { VIEW = "bad"; return renderBad(); }
    try {
      const r = await rpc("contract_view", { p_key: KEY });
      if (!r || !r.ok) { VIEW = "bad"; return renderBad(); }
      const html = safeHtml(r.body_html || ""), tmp = document.createElement("div"); tmp.innerHTML = html;
      const parts = {}; tmp.querySelectorAll(".ct-part").forEach(p => { const l = p.getAttribute("lang"); if (l && !parts[l]) parts[l] = true; });
      const calc = await sha256(r.body_html || "");
      VIEW = { html, parts, hash: r.body_hash || "", match: calc ? calc === r.body_hash : null, expires: r.expires_at, version: r.version, ud_image: /^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(r.ud_sign_image || "") ? r.ud_sign_image : "", ud_signer: r.ud_signer, ud_title: r.ud_title, ud_signed_at: r.ud_signed_at || null, ctype: r.ctype === "intro" ? "intro" : "platform", review: r.review === true, hl: r.hl !== false };
      if (VIEW.match === false) VIEW.match = false;
      render();
    } catch (e) { VIEW = "bad"; renderBad(); }
  })();
})();

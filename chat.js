/* 💬 엉클데이 사이트 채팅
   - 대화방 열쇠: 예약확인증이면 그 예약, 로그인했으면 그 계정, 아니면 이 브라우저에 저장한 열쇠
   - 창을 열어 두면 4초마다, 닫혀 있으면 1분마다 새 답장이 왔는지 봐요 */
const CHAT = (() => {
  if (typeof LIVE === "undefined" || !LIVE.on) return null;
  const KEY = "ud-chat";
  // 문구는 i18n.js 의 cb_… (13개 언어 · 번역 안 된 문구는 영어)
  const L = () => (typeof lang !== "undefined" ? lang : "ko");
  const t = (k, v) => ui("cb_" + k, v || {});

  // 🏪 입점 문의 (첫 화면 맨 아래 '입점 문의하기'): 업체 사장님용 인사 · 칸 안내 · 첫 글 양식
  // 베트남 사장님이 한국어 화면에서 눌러도 알아보게, 베트남어가 아닌 화면에는 베트남어를 같이 보여요 (카카오톡 링크는 빼요)
  const PT = {
    vi: { hello: "Xin chào! Đây là Uncle Day 😊\nCảm ơn bạn đã quan tâm đến việc đăng cơ sở trên Uncle Day.\nHãy gửi cho chúng tôi tên cơ sở, thành phố và số Zalo. Bạn cứ nhắn bằng tiếng Việt nhé.", name: "Tên cơ sở / người liên hệ", contact: "Zalo / số điện thoại", draft: "[Đăng ký hợp tác]\nTên cơ sở: " },
    ko: { hello: "안녕하세요, 엉클데이예요 😊\n입점에 관심 가져 주셔서 감사해요.\n업체 이름, 도시, 연락받을 잘로·전화번호를 남겨 주세요.", name: "업체 이름 / 담당자", contact: "잘로 · 전화번호", draft: "[입점 문의]\n업체 이름: " },
    en: { hello: "Hi! This is Uncle Day 😊\nThank you for your interest in listing your shop.\nPlease send us your shop name, city and Zalo or phone number.", name: "Shop name / contact person", contact: "Zalo / phone number", draft: "[Partner inquiry]\nShop name: " }
  };
  const pt = () => PT[L()] || PT.en;
  let partner = false, partnerAfter = null;   // partnerAfter: 업체 인사를 어느 메시지 뒤에 둘지 (보내기 전에는 맨 아래)
  const partnerHello = () => `<div class="cb-m us"><span>${(L() === "vi" ? [pt().hello] : [PT.vi.hello, pt().hello]).map(x => esc(x).replace(/\n/g, "<br>")).join("<br><br>")}</span></div>`;
  const pinPartner = () => { if (partner && partnerAfter == null) partnerAfter = msgs.length ? msgs[msgs.length - 1].id : 0; };

  // 메시지 속 엉클데이 주소는 짧은 버튼 모양 링크로
  const linkify = h => h.replace(/https:\/\/(?:www\.)?uncleday\.com\/[^\s<]*/g, u => `<a class="cb-a" href="${u}">${/booking\.html/.test(u) ? t("voucher") : u}</a>`);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const get = () => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } };
  // 📎 첨부 (universe40 · Edge Function chat-file): 사진은 대화 안에 바로, PDF 는 눌러서 화면에서 바로 열어요
  const attUrl = m => `${SUPA.url}/functions/v1/chat-file?id=${m.id}&${bt() ? "bt=" + encodeURIComponent(bt()) : "t=" + encodeURIComponent(get())}`;
  const kb = n => n > 1048576 ? (n / 1048576).toFixed(1) + "MB" : Math.max(1, Math.round(n / 1024)) + "KB";
  const isPh = (m) => m.att && (m.body === "📷" || m.body === "📄 " + m.att.n);
  function attHtml(m) {
    const a = m.att; if (!a) return "";
    if (/^image\//.test(a.m)) return `<button type="button" class="cb-img" data-gal="${GAL.push([attUrl(m)]) - 1}" data-k="0"><img src="${esc(attUrl(m))}" alt="" loading="lazy"${a.w && a.h ? ` width="${a.w}" height="${a.h}"` : ""}></button>`;
    return `<a class="cb-file" href="${esc(attUrl(m))}" target="_blank" rel="noopener"><b>📄 ${esc(a.n)}</b><small>${a.s ? kb(a.s) + " · " : ""}${t("open")}</small></a>`;
  }
  // 사진은 보내기 전에 줄이고(긴 쪽 1600px) 위치 정보를 지워요 (다시 그리면 EXIF 가 빠져요) · GIF 는 그대로
  async function shrink(file) {
    if (!/^image\//.test(file.type) || file.type === "image/gif") return { blob: file, name: file.name };
    try {
      const bm = await createImageBitmap(file, { imageOrientation: "from-image" });
      const k = Math.min(1, 1600 / Math.max(bm.width, bm.height)), w = Math.round(bm.width * k), h = Math.round(bm.height * k);
      const c = document.createElement("canvas"); c.width = w; c.height = h; c.getContext("2d").drawImage(bm, 0, 0, w, h);
      const blob = await new Promise(r => c.toBlob(r, "image/jpeg", 0.85));
      if (blob) return { blob, w, h, name: (file.name || "photo").replace(/\.[^.]*$/, "") + ".jpg" };
    } catch (e) {}
    return { blob: file, name: file.name };
  }
  // 🖼️ 사진 보기 (카톡처럼): 묶음 안에서 ‹ › · 키보드 ← → · 휴대폰은 옆으로 밀기
  let GAL = [];
  function gallery(urls, k) {
    let i = k || 0; const z = document.createElement("div"); z.className = "cb-zoom";
    const show = () => { z.innerHTML = `<img src="${esc(urls[i])}" alt="">${urls.length > 1 ? `<button type="button" class="zp" aria-label="prev">‹</button><button type="button" class="zn" aria-label="next">›</button><span class="zc">${i + 1} / ${urls.length}</span>` : ""}<button type="button" class="zx" aria-label="close">✕</button>`; };
    const go = d => { i = (i + d + urls.length) % urls.length; show(); };
    const close = () => { z.remove(); document.removeEventListener("keydown", key); };
    const key = e => { if (e.key === "Escape") close(); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
    z.onclick = e => { if (e.target.closest(".zp")) go(-1); else if (e.target.closest(".zn")) go(1); else if (!e.target.closest("img") || e.target.closest(".zx")) close(); };
    let sx = null; z.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
    z.addEventListener("touchend", e => { if (sx == null) return; const dx = e.changedTouches[0].clientX - sx; sx = null; if (Math.abs(dx) > 40 && urls.length > 1) go(dx < 0 ? 1 : -1); });
    document.addEventListener("keydown", key); show(); document.body.appendChild(z);
  }
  // 메시지 묶기: 한꺼번에 보낸 사진(att.g 같음 · 같은 사람 · 연달아)은 한 칸에 모아서 보여요
  function rows() {   // 사이에 자동 인사 같은 메시지가 끼어도 같은 묶음은 첫 사진 자리에 모아요
    const isImg = m => m.att && m.att.g && (m.del || /^image\//.test(m.att.m)), key = m => m.from + "|" + m.att.g + (m.del ? "|d" : ""), by = {}, out = [];
    msgs.forEach(m => { if (isImg(m)) (by[key(m)] = by[key(m)] || []).push(m); });
    msgs.forEach(m => { if (!isImg(m)) out.push([m]); else if (by[key(m)][0] === m) out.push(by[key(m)]); });
    return out;
  }
  function gridHtml(grp) {
    const gi = GAL.push(grp.map(attUrl)) - 1, n = grp.length, cols = n === 2 || n === 4 ? 2 : 3;
    return `<div class="cb-grid" style="--c:${cols}">${grp.map((x, k) => `<button type="button" class="cb-gi" data-gal="${gi}" data-k="${k}"><img src="${esc(attUrl(x))}" alt="" loading="lazy"></button>`).join("")}</div>`;
  }
  const put = v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} };
  // 문자로 받은 "?chat=열쇠" 링크로 들어오면 그 대화를 이어가요
  const q = new URLSearchParams(location.search).get("chat");
  if (q && q.length >= 32) { put(q); history.replaceState(null, "", location.pathname + location.hash); }
  const onVoucher = /booking\.html$/.test(location.pathname);
  // 📧 답변 안내 이메일: 메일 속 일회성 링크(?cm=r.열쇠 = 채팅 이어서 하기 · ?cm=u.열쇠 = 수신 거부) · 대화 열쇠(chat_threads.token)는 주소에 안 들어가요
  const cmQ = new URLSearchParams(location.search).get("cm");
  if (cmQ) { try { const u = new URL(location.href); u.searchParams.delete("cm"); history.replaceState(null, "", u.pathname + u.search + u.hash); } catch (e) {} }
  let emHas = null, emReq = false, emDone = false;
  const emKey = () => get() || bt() || "";
  const emLater = () => { try { return !!emKey() && localStorage.getItem("ud-chat-em") === emKey(); } catch (e) { return false; } };
  const bt = () => onVoucher ? decodeURIComponent(location.hash.slice(1)) : null;

  let open = false, last = 0, msgs = [], timer = null, booking = null, known = false, sending = false;
  const fab = document.createElement("button"); fab.className = "chat-fab"; fab.type = "button"; fab.setAttribute("aria-label", t("title"));
  fab.innerHTML = `<span class="cf-ic">💬</span><span class="cf-dot" hidden></span>`;
  const box = document.createElement("div"); box.className = "chat-box"; box.hidden = true;
  const mount = () => { document.body.appendChild(fab); document.body.appendChild(box); place(); };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount); else mount();

  // 아래쪽 고정 버튼(예약하기 바)이 있으면 그 위로
  // 아래 고정 바에 이미 "상담" 버튼이 있으면 💬 동그라미는 숨겨요 (같은 기능 버튼이 두 개 보이지 않게)
  function place() { const bar = [...document.querySelectorAll(".cta-bar")].find(x => !x.classList.contains("away") && x.getBoundingClientRect().height > 0 && getComputedStyle(x).display !== "none" && getComputedStyle(x).visibility !== "hidden"); const up = bar ? bar.offsetHeight + 12 : 0; fab.style.bottom = (18 + up) + "px"; box.style.bottom = (84 + up) + "px"; fab.classList.toggle("by-bar", !!(bar && bar.querySelector("[data-chat]")) && !open); }
  window.addEventListener("resize", place); window.addEventListener("hashchange", () => setTimeout(place, 300)); setInterval(place, 2000);

  // ⚡ 답장 속도: 최근 30일 실제 기록이 10건 이상일 때만 숫자로 (universe35 chat_speed)
  let speed = null;
  try { speed = JSON.parse(sessionStorage.getItem("ud-chat-speed") || "null"); } catch (e) {}
  if (!speed) LIVE.rpc("chat_speed", {}).then(j => { if (j && j.n != null) { speed = j; try { sessionStorage.setItem("ud-chat-speed", JSON.stringify(speed)); } catch (e) {} if (open) draw(); } }).catch(() => {});
  // 시간을 약속하는 말은 쓰지 않아요: 기록이 있으면 '지난 30일 중간값' 사실만, 없으면 확인 뒤 답한다는 안내만
  function subText() {
    if (!speed || !(speed.n >= 10) || speed.min == null) return t("sub2");
    const m = Math.max(1, +speed.min);
    return m <= 60 ? t("subS", { n: m }) : m <= 24 * 60 ? t("subSH", { n: Math.ceil(m / 60) }) : t("sub2");
  }
  // 📝 칸 없이 글로 적는 문의: 빠른 선택 칩 · 양식 글 (보내는 건 그냥 일반 글)
  const exDate = () => { const d = new Date(Date.now() + 3 * 864e5), M = d.getMonth() + 1, D = d.getDate(), l = L(); return l === "en" ? d.toLocaleDateString("en", { month: "short", day: "numeric" }) : ["ko", "ja", "zh", "zh-TW", "th"].includes(l) ? M + "/" + D : D + "/" + M; };
  const shopNow = () => { const m = (window.SHOP_ID && [0, window.SHOP_ID]) || location.hash.match(/^#\/shop\/([^/?]+)/) || (/shop\.html$/.test(location.pathname) && [0, location.hash.slice(1)]); const sh = m && typeof SHOPS !== "undefined" && SHOPS.find(x => x.id === decodeURIComponent(m[1])); return sh ? tx(sh.name) : ""; };
  const blank = x => String(x == null ? "" : x).replace(/\s+/g, "");
  const tplOf = k => t("f" + k, { shop: shopNow() });
  const isTpl = body => { const b = blank(body); return [1, 2, 3].some(k => b === blank(t("f" + k, { shop: "" })) || b === blank(tplOf(k))); };
  function withPartner(html, grps) {
    if (partner && msgs.length) { let k = partnerAfter == null ? html.length : grps.findIndex(g => g[0].id > partnerAfter); html.splice(k < 0 ? html.length : k, 0, partnerHello()); }
    return html.join("");
  }
  const emailCard = () => {
    if (emDone) return `<div class="cb-em done"><p>✅ ${esc(t("emDone"))}</p></div>`;
    if (partner || emHas !== false || emLater() || !msgs.some(m => m.from !== "admin")) return "";
    return `<div class="cb-em"><p>${esc(t("emBody"))}</p><input type="email" class="cb-em-in" placeholder="${esc(t("emPh"))}" maxlength="254" autocomplete="email" inputmode="email" aria-label="${esc(t("emPh"))}"><label class="cb-em-pr"><input type="checkbox" class="cb-em-promo"><span>${esc(t("emPromo"))}</span></label><small class="cb-em-err" hidden></small><div class="cb-em-row"><button type="button" class="cb-em-ok">${esc(t("emSave"))}</button><button type="button" class="cb-em-later">${esc(t("emLater"))}</button></div></div>`;
  };
  function draw() {
    GAL = [];
    if (emHas === null && !emReq && msgs.length && emKey()) { emReq = true; LIVE.rpc("chat_email_state", { t: get() || null, bt: bt() }).then(v => { emHas = !!(v && v.has); if (open) draw(); }).catch(() => { emReq = false; }); }
    const oldEm = box.querySelector(".cb-em-in"), emVal = oldEm ? oldEm.value : "", emFocus = !!oldEm && document.activeElement === oldEm;
    const old = box.querySelector(".cb-form"), kept = {};   // 새 답장이 와서 다시 그려도 쓰던 글은 그대로
    if (old) ["name", "contact", "body"].forEach(n => { if (old[n]) kept[n] = old[n].value; });
    const focused = old && document.activeElement === old.body;
    const fmt = d => { try { return new Date(d).toLocaleTimeString(L(), { hour: "numeric", minute: "2-digit" }); } catch (e) { return ""; } };
    const showForm = !known && !(typeof ACCT !== "undefined" && ACCT.user()) && !onVoucher;
    box.innerHTML = `<div class="cb-head"><div><b>${t("title")}</b><small>${subText()}</small></div><button type="button" class="cb-x" aria-label="close">✕</button></div>
      <div class="cb-list">
        ${partner ? (msgs.length ? "" : partnerHello()) : `<div class="cb-m us"><span>${booking ? `<b>${esc(t("bk", { c: booking }))}</b><br>` : ""}${esc(t("hello")).replace(/\n/g, "<br>")}<br><small class="cb-ex">${esc(t("ex", { d: exDate() }))}</small></span></div>`}
        ${withPartner(rows().map(grp => { const m = grp[0], z = grp[grp.length - 1];
          if (m.del) return `<div class="cb-m ${m.from === "admin" ? "us" : "me"}"><span class="cb-del">🚫 ${esc(t("deleted"))}</span><time>${fmt(m.at)}</time></div>`;
          const un = m.from !== "admin" && Date.now() - Date.parse(z.at) < 5 * 60e3 ? `<button type="button" class="cb-un" data-un="${m.id}">${esc(t("unsend"))}</button> · ` : "";
          return `<div class="cb-m ${m.from === "admin" ? "us" : "me"}">${grp.length > 1 ? gridHtml(grp) : attHtml(m)}${isPh(m) ? "" : `<span>${linkify(esc(m.body)).replace(/\n/g, "<br>")}</span>`}<time>${un}${m.auto ? "🌐 " + ({ ko: "자동 번역", vi: "Tự động dịch" }[document.documentElement.lang] || "Auto-translated") + " · " : ""}${grp.length > 1 ? "📷 " + grp.length + " · " : ""}${fmt(z.at)}</time></div>`; }), rows())}
        ${emailCard()}
      </div>
      <form class="cb-form">
        ${showForm ? `<div class="cb-who"><input name="name" placeholder="${partner ? pt().name : t("name")}" maxlength="60" autocomplete="name"><input name="contact" placeholder="${partner ? pt().contact : t("contact")}" maxlength="100" autocomplete="tel"></div>` : ""}
        ${!partner && !msgs.some(m => m.from !== "admin") ? `<div class="cb-quick">${[1, 2, 3].map(k => `<button type="button" class="cb-qk" data-q="${k}">${esc(t("q" + k))}</button>`).join("")}</div>` : ""}
        <div class="cb-row"><button type="button" class="cb-att" aria-label="${esc(t("attach"))}" title="${esc(t("attach"))}">📎</button><input type="file" class="cb-fi" accept="image/*,application/pdf" multiple hidden><textarea name="body" rows="1" placeholder="${partner ? t("ph") : t(matchMedia("(max-width:600px)").matches ? "ph2s" : "ph2")}" maxlength="2000"></textarea><button class="cb-send" type="submit">${t("send")}</button></div>
        <div class="cb-up" hidden></div>
        <div class="cb-foot">${msgs.length ? `<span>${t("keep")}</span>` : ""}
          ${typeof ACCT !== "undefined" && ACCT.on && !ACCT.user() ? `<button type="button" class="cb-link" data-login>${t("login")}</button>` : ""}
          ${!partner && typeof SITE !== "undefined" && SITE.kakao ? `<a class="cb-link" href="${SITE.kakao}" target="_blank" rel="noopener">${t("kakao")}</a>` : ""}</div>
      </form>`;
    const list = box.querySelector(".cb-list"); list.scrollTop = partner && !msgs.length ? 0 : list.scrollHeight;   // 업체 인사는 베트남어(첫 줄)부터 보이게
    box.querySelector(".cb-x").onclick = () => toggle(false);
    const ec = box.querySelector(".cb-em");
    if (ec && !emDone) {
      const ein = ec.querySelector(".cb-em-in"), eerr = ec.querySelector(".cb-em-err"), eok = ec.querySelector(".cb-em-ok");
      ein.value = emVal; if (emFocus) ein.focus();
      const bad = m => { eerr.textContent = m; eerr.hidden = false; };
      eok.onclick = async () => {
        const v = ein.value.trim();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v)) return bad(t("emBad"));
        eok.disabled = true;
        try { await LIVE.rpc("chat_set_email", { t: get() || null, bt: bt(), em: v, lg: L(), pr: !!(ec.querySelector(".cb-em-promo") || {}).checked }); emHas = true; emDone = true; draw(); }
        catch (er) { eok.disabled = false; bad(er.server ? er.message : t("err")); }
      };
      ein.onkeydown = e => { if (e.key === "Enter" && !e.isComposing) { e.preventDefault(); eok.click(); } };
      ec.querySelector(".cb-em-later").onclick = () => { try { localStorage.setItem("ud-chat-em", emKey()); } catch (e) {} draw(); };
    }
    const lg = box.querySelector("[data-login]"); if (lg) lg.onclick = () => ACCT.openLogin();
    const f = box.querySelector(".cb-form"), ta = f.body;
    box.querySelectorAll("[data-gal]").forEach(x => x.onclick = () => gallery(GAL[+x.dataset.gal], +x.dataset.k));
    // 🚫 보내기 취소 (보낸 지 5분 안 · universe41): 글은 바로, 사진 · 파일은 chat-file 이 저장소에서도 지워요
    box.querySelectorAll("[data-un]").forEach(x => x.onclick = async () => {
      const m = msgs.find(y => y.id === +x.dataset.un); if (!m || !confirm(t("unsendQ"))) return;
      x.disabled = true;
      try {
        let v;
        if (m.att) {
          const r = await fetch(`${SUPA.url}/functions/v1/chat-file`, { method: "POST", headers: { apikey: SUPA.key, Authorization: "Bearer " + (window.UD_TOKEN || SUPA.key), "Content-Type": "application/json" }, body: JSON.stringify({ unsend: m.id, t: get() || null, bt: bt() }) });
          v = await r.json().catch(() => ({})); if (!r.ok || v.error) throw new Error(v.error || t("err"));
        } else v = (await LIVE.rpc("chat_unsend", { t: get() || null, bt: bt(), mid: m.id })).view;
        take(v, true); draw();
      } catch (er) { alert(/5 minutes/.test(er.message) ? t("unsendLate") : er.message || t("err")); x.disabled = false; }
    });
    const fi = box.querySelector(".cb-fi"); box.querySelector(".cb-att").onclick = () => fi.click();
    fi.onchange = () => { const fl = [...(fi.files || [])]; fi.value = ""; if (fl.length) sendFiles(fl); };
    ta.onpaste = e => { const fl = [...((e.clipboardData && e.clipboardData.files) || [])]; if (fl.length) { e.preventDefault(); sendFiles(fl); } };   // 붙여넣기(Ctrl+V)로도 보내요
    ta.oninput = () => { ta.style.height = "auto"; ta.style.height = Math.min(120, ta.scrollHeight) + "px"; };
    ["name", "contact", "body"].forEach(n => { if (kept[n] && f[n]) f[n].value = kept[n]; });
    if (kept.body) { ta.oninput(); if (focused) ta.focus(); }
    ta.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); f.requestSubmit(); } };
    box.querySelectorAll("[data-q]").forEach(b => b.onclick = () => {
      const v = tplOf(+b.dataset.q), cur = ta.value, sq = t("shopQ", { shop: shopNow() }).trim();
      ta.value = !cur.trim() || cur.trim() === sq || isTpl(cur) ? v : cur.replace(/\s+$/, "") + "\n\n" + v;
      ta.oninput && ta.oninput(); ta.focus(); const i = ta.value.indexOf("\n", ta.value.length - v.length); ta.setSelectionRange(i < 0 ? ta.value.length : i, i < 0 ? ta.value.length : i);
    });
    f.onsubmit = async e => {
      e.preventDefault(); const body = ta.value.trim(); if (!body || sending) return; if (!partner && isTpl(body)) { alert(t("fill")); return; } pinPartner(); sending = true; f.querySelector(".cb-send").disabled = true;
      try {
        const r = await LIVE.rpc("chat_send", { body, t: get() || null, bt: bt(), name: f.name ? f.name.value.trim() || null : null, contact: f.contact ? f.contact.value.trim() || null : null, lang: L(), page: typeof UD_TRAIL !== "undefined" ? UD_TRAIL.pack() : ((location.hash.match(/#\/shop\/([^/?]+)/) || [])[1] || (onVoucher ? "voucher" : "home")) });   // 어떤 화면을 보다가 문의했는지 · 어디서 왔는지
        if (r && r.token && !bt()) put(r.token);
        known = true; take(r, true); box.querySelector(".cb-form textarea").value = ""; ta.value = ""; draw(); box.querySelector(".cb-form textarea").focus();
        if (typeof LIVE.track === "function") LIVE.track("chat");
      } catch (err) { alert(err.server ? err.message : t("err")); }
      sending = false; const sb = box.querySelector(".cb-send"); if (sb) sb.disabled = false;
    };
  }
  // 여러 장을 한꺼번에 (최대 10개): 사진이 2장 이상이면 한 묶음(g)으로 보내서 카톡처럼 모아 보여요
  async function sendFiles(list) {
    const f = box.querySelector(".cb-form"), ta = f && f.body; if (!f || sending) return; pinPartner();
    let files = list.filter(x => /^image\//.test(x.type) || x.type === "application/pdf");
    if (!files.length) { alert(t("type")); return; }
    if (files.length > 10) { alert(t("max")); files = files.slice(0, 10); }
    const imgs = files.filter(x => /^image\//.test(x.type)).length;
    const grp = imgs > 1 ? [...crypto.getRandomValues(new Uint8Array(8))].map(b => b.toString(16).padStart(2, "0")).join("") : "";
    const up = box.querySelector(".cb-up"); sending = true; up.hidden = false;
    let last = null, cap = ta.value.trim(), fail = 0, stopUp = false, ac = null;   // 보내는 중 '취소' → 남은 파일은 안 보내요
    for (let k = 0; k < files.length; k++) {
      if (stopUp) break;
      const file = files[k]; up.innerHTML = `📎 ${esc(t("upl"))}${files.length > 1 ? ` ${k + 1}/${files.length}` : ""} <button type="button" class="cb-un" data-stop>${esc(t("cancel"))}</button>`;
      up.querySelector("[data-stop]").onclick = () => { stopUp = true; if (ac) ac.abort(); };
      try {
        const s1 = await shrink(file);
        if (s1.blob.size > 10 * 1048576) throw new Error(t("big"));
        const fd = new FormData(); fd.append("file", s1.blob, s1.name);
        const add = (k2, v) => { if (v) fd.append(k2, v); };
        add("t", get()); add("bt", bt()); add("lang", L()); add("page", typeof UD_TRAIL !== "undefined" ? UD_TRAIL.pack() : ((location.hash.match(/#\/shop\/([^/?]+)/) || [])[1] || (onVoucher ? "voucher" : "home")));
        add("name", f.name ? f.name.value.trim() : ""); add("contact", f.contact ? f.contact.value.trim() : ""); if (k === 0) add("body", cap);
        if (s1.w) { add("w", String(s1.w)); add("h", String(s1.h)); }
        if (grp && /^image\//.test(file.type)) { add("grp", grp); add("gn", String(imgs)); }
        const hd = { apikey: SUPA.key, Authorization: "Bearer " + (window.UD_TOKEN || SUPA.key) };
        ac = new AbortController();
        const r = await fetch(`${SUPA.url}/functions/v1/chat-file`, { method: "POST", headers: hd, body: fd, signal: ac.signal });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || j.error) throw new Error(j.error || t("err"));
        if (j.token && !bt()) put(j.token);
        last = j; known = true; if (k === 0) ta.value = "";
      } catch (err) { if (stopUp) break; fail++; if (files.length === 1) alert(err.message || t("err")); else if (fail === 1) alert(file.name + ": " + (err.message || t("err"))); }
    }
    if (last) { take(last, true); const nt = box.querySelector(".cb-form textarea"); if (nt) nt.value = ta.value; draw(); if (typeof LIVE.track === "function") LIVE.track("chat"); }
    sending = false; const u2 = box.querySelector(".cb-up"); if (u2) u2.hidden = true;
  }
  let changed = false;   // 상대가 보내기 취소한 메시지가 생기면 다시 그려요
  function take(r, reset) {
    if (!r) return;
    if (r.booking) booking = r.booking;
    if (r.token) known = true;
    if (reset) { msgs = r.messages || []; } else (r.messages || []).forEach(m => { const i = msgs.findIndex(x => x.id === m.id); if (i < 0) msgs.push(m); else if (m.del && !msgs[i].del) { msgs[i] = m; changed = true; } });
    last = msgs.length ? msgs[msgs.length - 1].id : 0;
    fab.querySelector(".cf-dot").hidden = open || !(r.unread > 0);
  }
  async function poll(full) {
    if (!get() && !bt() && !(typeof ACCT !== "undefined" && ACCT.user())) return;
    try {
      const r = await LIVE.rpc("chat_get", { t: get() || null, bt: bt(), since: full ? 0 : last, seen: open && !document.hidden });
      if (r && r.token && !bt() && !get()) put(r.token);
      const before = msgs.length; take(r, full);
      if (open && (full || msgs.length !== before || changed)) draw(); changed = false;
    } catch (e) {}
  }
  document.addEventListener("visibilitychange", () => { if (open && !document.hidden) poll(false); });   // 화면이 다시 보이면 바로 읽음 확인 (숨은 탭은 읽음으로 안 쳐요)
  function toggle(v) {
    open = v; box.hidden = !open; fab.classList.toggle("on", open); place();
    clearInterval(timer);
    if (open) { fab.querySelector(".cf-dot").hidden = true; draw(); poll(true); timer = setInterval(() => poll(false), 4000); setTimeout(() => { const ta = box.querySelector("textarea"); if (ta && innerWidth > 600) ta.focus(); }, 50); }
    else timer = setInterval(() => poll(false), 60000);
  }
  // 끌어다 놓기: 채팅 창 위에 사진 · PDF 를 놓으면 바로 보내요
  box.addEventListener("dragover", e => { if ([...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files")) { e.preventDefault(); box.classList.add("cb-drop"); } });
  box.addEventListener("dragleave", e => { if (!box.contains(e.relatedTarget)) box.classList.remove("cb-drop"); });
  box.addEventListener("drop", e => { const fl = [...((e.dataTransfer && e.dataTransfer.files) || [])]; box.classList.remove("cb-drop"); if (fl.length) { e.preventDefault(); sendFiles(fl); } });
  fab.onclick = () => toggle(!open);
  // 상단 "상담하기"·업체 화면 아래 "상담" 버튼 → 사이트 채팅 열기
  document.addEventListener("click", e => {
    const a = e.target.closest("[data-chat]"); if (!a) return;
    e.preventDefault(); e.stopPropagation();
    const wantPartner = a.dataset.chat === "partner";
    if (wantPartner !== partner) { partner = wantPartner; box.innerHTML = ""; }   // 안내가 바뀌면 이전 양식 글은 비워요
    partnerAfter = null; toggle(true);
    if (partner) { setTimeout(() => { const ta = box.querySelector("textarea[name=body]"); if (ta && !ta.value) { ta.value = pt().draft; ta.oninput && ta.oninput(); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); } }, 80); return; }
    const m = (window.SHOP_ID && [0, window.SHOP_ID]) || location.hash.match(/^#\/shop\/([^/?]+)/) || (/shop\.html$/.test(location.pathname) && [0, location.hash.slice(1)]);
    const shop = m && typeof SHOPS !== "undefined" && SHOPS.find(s => s.id === decodeURIComponent(m[1]));
    if (shop && !msgs.length) setTimeout(() => { const ta = box.querySelector("textarea[name=body]"); if (ta && !ta.value) { ta.value = t("shopQ", { shop: tx(shop.name) }); ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length); ta.oninput && ta.oninput(); } }, 80);
  }, true);
  // 처음: 예전 대화가 있으면 안 읽은 답장이 있는지 확인
  setTimeout(() => poll(true), 1500); timer = setInterval(() => poll(false), 60000);
  // 로그아웃하면 이 브라우저의 대화도 지워요 (같은 기기를 다른 사람이 쓸 때 예전 대화가 보이지 않게)
  let wasUser = false;
  if (typeof ACCT !== "undefined") ACCT.onUser(u => {
    if (u) { wasUser = true; if (!open) poll(true); return; }
    if (!wasUser) return; wasUser = false;
    put(""); msgs = []; last = 0; known = false; emHas = null; emReq = false; emDone = false; fab.querySelector(".cf-dot").hidden = true; if (open) toggle(false);
  });
  // 📧 메일 링크로 들어왔을 때: 이어서 하기(일회성 열쇠 → 대화 열기) · 수신 거부(이메일 삭제)
  if (cmQ && /^[ru]\.[0-9a-f]{64}$/.test(cmQ) && LIVE.on) setTimeout(async () => {
    const k = cmQ.slice(2);
    try {
      if (cmQ[0] === "r") { const v = await LIVE.rpc("chat_resume", { k }); if (v && v.token) { put(v.token); emHas = null; emReq = false; emDone = false; toggle(true); } }
      else { const ok = await LIVE.rpc("chat_unsub", { k }); alert(t(ok ? "emOff" : "emExpired")); }
    } catch (e) { alert(t("emExpired")); }
  }, 900);
  return { open: () => toggle(true), poll, place };
})();

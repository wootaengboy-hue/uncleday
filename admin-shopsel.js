/* 🔎 관리자 업체 고르기 — 글자를 쳐서 바로 걸러 찾는 공용 부품 (관리자 화면 전용 · 새 라이브러리 없음)
 *  쓰는 법: 업체를 고르는 <select> 에 data-ss 를 붙이면 자동으로 바뀌어요 (UDSS.enhance(select) 로 직접 불러도 돼요)
 *  - 진짜 <select> 는 숨겨서 그대로 두고 값 · change 이벤트 · 옵션 다시 그리기가 예전과 똑같이 동작해요 (읽는 코드 · 저장 코드를 안 고쳐도 돼요)
 *  - 찾는 말: 한글 · 영어 · 베트남어 이름(성조 무시) · 도시(여러 언어) · 업체 ID · 한글 초성(ㅇㅅㅍ) · 대소문자 · 띄어쓰기 무시
 *  - 목록 내용은 select 의 옵션 그대로예요 (숨긴 · 비공개 업체가 보이는 방식은 안 바꿔요)
 *  - 최근에 고른 업체 5개: 이 브라우저(localStorage)에 업체 ID 만 저장해요 (이름 · 연락처 등은 저장하지 않아요) */
(() => {
  if (window.UDSS) return;
  const KEY = "ud_ss_recent", MAXR = 5, MAXROWS = 150;
  const $e = (t, c, h) => { const e = document.createElement(t); if (c) e.className = c; if (h != null) e.innerHTML = h; return e; };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  // 글자 정리: 소문자 · 성조 제거 · đ→d · 띄어쓰기 · 기호 제거 (정리한 글자가 원래 몇 번째 글자인지도 함께 기억해요)
  const strip = ch => /[\uac00-\ud7a3]/.test(ch) ? ch : ch.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[đĐ]/g, "d").toLowerCase();
  function norm(str) {
    const n = [], idx = []; const s = String(str || "");
    for (let i = 0; i < s.length; i++) { const x = strip(s[i]).replace(/[^0-9a-z\u3131-\u318e\uac00-\ud7a3]/g, ""); for (const c of x) { n.push(c); idx.push(i); } }
    return { n: n.join(""), idx };
  }
  const CHO = "ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ";
  const cho = str => { let o = ""; for (const ch of String(str || "")) { const c = ch.charCodeAt(0); if (c >= 0xac00 && c <= 0xd7a3) o += CHO[Math.floor((c - 0xac00) / 588)]; else if (/[ㄱ-ㅎ]/.test(ch)) o += ch; else if (/[0-9a-z]/i.test(ch)) o += ch.toLowerCase(); } return o; };
  const isJamo = q => /^[ㄱ-ㅎ]+$/.test(q);
  const recent = () => { try { const a = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(a) ? a.filter(x => typeof x === "string").slice(0, MAXR) : []; } catch (e) { return []; } };
  const remember = v => { if (!v || v === "__other") return; try { localStorage.setItem(KEY, JSON.stringify([v, ...recent().filter(x => x !== v)].slice(0, MAXR))); } catch (e) {} };
  // 업체 정보(영어 · 베트남어 이름 · 도시)는 관리자 화면의 업체 목록에서 가져와요 (없으면 옵션 글자 · ID 만으로 찾아요)
  const shopOf = id => { try { return typeof shops !== "undefined" ? shops.find(s => s.id === id) : null; } catch (e) { return null; } };
  const cityNames = id => { try { const c = (typeof CITIES !== "undefined" ? CITIES : []).find(x => x.id === id); return c && c.name ? Object.values(c.name).join(" ") + " " + id : id || ""; } catch (e) { return id || ""; } };
  function itemsOf(sel) {
    return [...sel.options].map(o => {
      const s = shopOf(o.value), nm = (s && s.name) || {};
      const fields = [["", o.text], ["영어", nm.en], ["베트남어", nm.vi], ["도시", s ? cityNames(s.city) : ""], ["ID", o.value]].filter(f => f[1]);
      return { v: o.value, t: o.text, dis: o.disabled, ko: nm.ko || o.text, f: fields.map(([k, x]) => ({ k, x, nn: norm(x) })), ch: cho(nm.ko || o.text) };
    });
  }
  // 찾기: 돌려주는 값 = 맞은 줄 + 어느 칸의 어디가 맞았는지 (굵게 표시용)
  function match(it, q, qn) {
    if (!q) return { ok: true };
    if (isJamo(q) && it.ch.includes(q)) return { ok: true };
    for (const f of it.f) { const p = qn ? f.nn.n.indexOf(qn) : -1; if (p >= 0) return { ok: true, f, from: f.nn.idx[p], to: f.nn.idx[p + qn.length - 1] + 1 }; }
    return { ok: false };
  }
  const mark = (txt, m, f0) => {
    if (m && m.f === f0 && m.to > m.from) return esc(txt.slice(0, m.from)) + "<b>" + esc(txt.slice(m.from, m.to)) + "</b>" + esc(txt.slice(m.to));
    return esc(txt);
  };
  let open = null;   // 지금 열려 있는 목록
  function enhance(sel) {
    if (!sel || sel._ss) return; sel._ss = 1;
    const wrap = $e("div", "ss-wrap"), btn = $e("button", "ss-btn"); btn.type = "button"; btn.setAttribute("aria-haspopup", "listbox"); btn.setAttribute("aria-expanded", "false");
    const lab = $e("span", "ss-lab"); btn.append(lab, $e("span", "ss-car", "▾")); wrap.append(btn);
    sel.classList.add("ss-native"); sel.tabIndex = -1; sel.setAttribute("aria-hidden", "true"); sel.parentNode.insertBefore(wrap, sel);
    const paint = () => { const o = sel.options[sel.selectedIndex]; lab.textContent = o ? o.text : ""; lab.classList.toggle("ph", !sel.value); btn.disabled = sel.disabled; };
    // 코드가 select.value = … 로 값을 바꿔도 보이는 글자가 따라가게
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, "value");
    Object.defineProperty(sel, "value", { configurable: true, get() { return d.get.call(this); }, set(v) { d.set.call(this, v); paint(); } });
    sel.addEventListener("change", paint);
    new MutationObserver(paint).observe(sel, { childList: true, subtree: true, attributes: true, attributeFilter: ["disabled"] });
    paint();
    btn.addEventListener("click", () => (open && open.sel === sel ? close() : show(sel, btn, paint)));
    btn.addEventListener("keydown", e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); show(sel, btn, paint); } });
  }
  function close(focus) {
    if (!open) return; const o = open; open = null;
    o.pop.remove(); o.btn.setAttribute("aria-expanded", "false");
    removeEventListener("resize", o.place); removeEventListener("scroll", o.place, true); document.removeEventListener("pointerdown", o.away, true);
    if (focus) o.btn.focus();
  }
  function show(sel, btn, paint) {
    close();
    const items = itemsOf(sel), pop = $e("div", "ss-pop"), inp = $e("input", "ss-in"), list = $e("div", "ss-list");
    inp.type = "text"; inp.placeholder = "업체 이름 · 도시 · 초성 (예: ㅇㅅㅍ) 으로 찾기"; inp.autocomplete = "off"; inp.spellcheck = false; inp.setAttribute("role", "combobox"); inp.setAttribute("aria-autocomplete", "list");
    inp.setAttribute("enterkeyhint", "done"); list.setAttribute("role", "listbox");
    pop.append(inp, list); document.body.append(pop); btn.setAttribute("aria-expanded", "true");
    let rows = [], cur = 0, composing = false;
    const place = () => {   // 버튼 바로 아래 (아래가 모자라면 위로) · 휴대폰은 화면 폭 안으로
      const r = btn.getBoundingClientRect(), vw = innerWidth, vh = innerHeight, w = Math.min(Math.max(r.width, 280), vw - 16);
      let left = Math.min(Math.max(8, r.left), vw - w - 8); pop.style.width = w + "px"; pop.style.left = left + "px";
      const below = vh - r.bottom - 8, above = r.top - 8, up = below < 220 && above > below, room = Math.max(160, up ? above : below);
      list.style.maxHeight = Math.min(360, room - 56) + "px";
      if (up) { pop.style.top = ""; pop.style.bottom = (vh - r.top + 4) + "px"; } else { pop.style.bottom = ""; pop.style.top = (r.bottom + 4) + "px"; }
    };
    const away = e => { if (!pop.contains(e.target) && !btn.contains(e.target)) close(); };
    open = { sel, btn, pop, place, away }; place(); addEventListener("resize", place); addEventListener("scroll", place, true); document.addEventListener("pointerdown", away, true);
    const pick = v => { remember(v); close(true); if (sel.value !== v) { sel.value = v; sel.dispatchEvent(new Event("change", { bubbles: true })); } else paint(); };
    const draw = () => {
      const q = inp.value.trim(), qn = norm(q).n, cur0 = sel.value;
      let shown = [];
      if (!q) {
        const rc = recent().map(v => items.find(x => x.v === v && !x.dis && x.v)).filter(Boolean);
        if (rc.length) shown.push({ head: "최근에 고른 업체" }, ...rc.map(it => ({ it, m: { ok: true }, rc: 1 })), { head: "전체" });
        shown.push(...items.map(it => ({ it, m: { ok: true } })));
      } else shown = items.map(it => ({ it, m: match(it, q, qn) })).filter(x => x.m.ok);
      const sel_ = shown.filter(x => x.it); let cut = false;
      if (sel_.length > MAXROWS + 5) { const keep = new Set(sel_.slice(0, MAXROWS + 5)); shown = shown.filter(x => !x.it || keep.has(x)); cut = true; }
      rows = shown.filter(x => x.it && !x.it.dis);
      if (!rows.length) { list.innerHTML = `<div class="ss-none">찾는 업체가 없어요</div>`; cur = -1; inp.removeAttribute("aria-activedescendant"); return; }
      let ri = -1;
      list.innerHTML = shown.map(x => {
        if (x.head) return `<div class="ss-head">${x.head}</div>`;
        const it = x.it, m = x.m, on = it.v === cur0 ? " sel" : "", dis = it.dis ? " dis" : ""; if (!it.dis) ri++;
        const sub = m.f && m.f.k ? `<small class="ss-sub">${m.f.k} · ${mark(m.f.x, m, m.f)}</small>` : "";
        return `<div class="ss-row${on}${dis}" role="option" id="ssr${ri}" data-i="${it.dis ? "" : ri}" data-v="${esc(it.v)}"${it.dis ? ' aria-disabled="true"' : ""}><span class="ss-t">${mark(it.t, m, it.f[0])}</span>${sub}${x.rc ? '<em class="ss-rc">최근</em>' : ""}</div>`;
      }).join("") + (cut ? `<div class="ss-more">더 있어요 · 글자를 더 쳐 보세요</div>` : "");
      cur = Math.max(0, rows.findIndex(x => x.it.v === cur0 && !x.rc)); if (q) cur = 0;
      mark_();
    };
    const mark_ = (scroll = true) => {
      list.querySelectorAll(".ss-row.cur").forEach(e => e.classList.remove("cur"));
      const e = list.querySelector(`.ss-row[data-i="${cur}"]`); if (e) { e.classList.add("cur"); inp.setAttribute("aria-activedescendant", e.id); if (scroll) e.scrollIntoView({ block: "nearest" }); }
    };
    // 한글 조합 중에도 입력칸은 건드리지 않고 목록만 바로 걸러요 (조합 중 Enter 는 글자 확정으로만 쓰여요)
    inp.addEventListener("compositionstart", () => { composing = true; });
    inp.addEventListener("compositionend", () => { composing = false; draw(); });
    inp.addEventListener("input", draw);
    inp.addEventListener("keydown", e => {
      if (e.isComposing || composing || e.keyCode === 229) return;
      if (e.key === "ArrowDown") { e.preventDefault(); if (rows.length) { cur = (cur + 1) % rows.length; mark_(); } }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (rows.length) { cur = (cur - 1 + rows.length) % rows.length; mark_(); } }
      else if (e.key === "Enter") { e.preventDefault(); const x = rows[cur]; if (x) pick(x.it.v); }
      else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); close(true); }
      else if (e.key === "Tab") close();
    });
    list.addEventListener("pointermove", e => { const r = e.target.closest(".ss-row"); if (r && r.dataset.i !== "" && +r.dataset.i !== cur) { cur = +r.dataset.i; mark_(false); } });
    list.addEventListener("click", e => { const r = e.target.closest(".ss-row"); if (r && r.dataset.i !== "") pick(r.dataset.v); });
    draw(); inp.focus({ preventScroll: true });
    const sr = list.querySelector(".ss-row.sel"); if (sr) sr.scrollIntoView({ block: "nearest" });
  }
  const scan = root => (root.querySelectorAll ? root.querySelectorAll("select[data-ss]") : []).forEach(enhance);
  new MutationObserver(ms => ms.forEach(m => m.addedNodes.forEach(n => { if (n.nodeType !== 1) return; if (n.matches && n.matches("select[data-ss]")) enhance(n); scan(n); }))).observe(document.documentElement, { childList: true, subtree: true });
  document.addEventListener("DOMContentLoaded", () => scan(document));
  if (document.readyState !== "loading") scan(document);
  window.UDSS = { enhance, close };
})();

/* 은행별 ATM 사용법 카드뉴스 (/travel/atm/bank/<id>/)
   - 은행마다 단계 목록(data/atm-matrix.json banks.<id>.steps)만 다르고, 화면 그림은 kind 별 부품 하나를 같이 써요
   - ATM 화면은 직접 그린 그림(HTML/CSS)이에요. 은행 로고 · ATM 사진 · 카드사 이미지는 안 써요
   - 비밀번호 · 카드번호 입력창은 없어요 (그림만) */
(function () {
  "use strict";
  const $ = id => document.getElementById(id);
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  if (typeof drawCommon === "function") drawCommon();   // 머리글 · 꼬리글 (로고 · 언어 · 상담 버튼)
  const bank = document.body.dataset.bank;
  const q = new URLSearchParams(location.search);
  let M = null, steps = [], cur = 0;

  const HAND = '<span class="atm-hand" aria-hidden="true">👆</span>';
  const opt = (label, hit) => `<span class="atm-opt${label === hit ? " hit" : ""}">${esc(label)}${label === hit ? HAND : ""}</span>`;
  const btn = (label, hit, cls) => `<span class="atm-btn ${cls || ""}${label === hit ? " hit" : ""}">${esc(label)}${label === hit ? HAND : ""}</span>`;

  // 화면 안쪽 부품
  function body(s) {
    const hit = s.hit || "";
    if (s.k === "idle") return `<div class="atm-idle"><div class="atm-cardico" aria-hidden="true"></div><p>${esc(s.scr)}</p></div>`;
    if (s.k === "pin") {
      const dots = '<span class="atm-dots" aria-hidden="true">● ● ● ●</span>';
      const f = s.fmt === "4+00" ? `<div class="atm-pin00"><span>1 2 3 4</span><i>+</i><span class="z">0 0</span><i>=</i><span class="six">1 2 3 4 <b>0 0</b></span></div><small>예시 숫자예요. 내 비밀번호 4자리 뒤에 00</small>`
        : s.fmt === "both" ? `<div class="atm-pin00"><span>1 2 3 4</span><i>또는</i><span class="six">1 2 3 4 <b>0 0</b></span></div>` : dots;
      return `<div class="atm-pin">${f}${s.auto ? '<small>ENTER 없이 자동으로 넘어가요</small>' : btn(hit || "ENTER", hit || "ENTER", "green")}</div>`;
    }
    if (s.k === "amount") {
      if (s.keypad) return `<div class="atm-keyamt"><span class="atm-num">${esc(s.keypad)}</span><div class="atm-keys" aria-hidden="true">${"1 2 3 4 5 6 7 8 9 0".split(" ").map(x => `<i>${x}</i>`).join("")}</div>${btn(hit, hit)}</div>`;
      return `<div class="atm-grid">${(s.opts || []).map(o => opt(o, hit)).join("")}</div>${hit && !(s.opts || []).includes(hit) ? `<div class="atm-ok">${btn(hit, hit, "green")}</div>` : ""}`;
    }
    if (s.k === "yesno") return `<p class="atm-q">${esc(s.scr)}</p><div class="atm-yn">${(s.opts || []).map(o => btn(o, hit, o === hit ? "" : "ghost")).join("")}</div>`;
    if (s.k === "info") return `<div class="atm-lines">${(s.lines || []).map(l => `<p>${esc(l)}</p>`).join("")}</div>${s.hit ? `<div class="atm-ok">${btn(s.hit, s.hit, "green")}</div>` : ""}`;
    if (s.k === "take") return `<div class="atm-take"><p>${esc(s.scr)}</p></div>`;
    // menu
    return `<div class="atm-list">${(s.opts || []).map(o => opt(o, hit)).join("")}</div>`;
  }
  const SLOT = { "카드": "card", "현금": "cash", "영수증": "rcpt" }, SLOTN = { card: "카드 투입구", cash: "현금 나오는 곳", rcpt: "영수증" };
  function deck(s) {
    const on = {}, num = {};
    if (s.slot === "card") on.card = 1;
    if (s.k === "take") (s.order || []).forEach((o, i) => { const k = SLOT[o]; if (k) { on[k] = 1; num[k] = i + 1; } });
    return `<div class="atm-deck">${["card", "cash", "rcpt"].map(k => `<div class="atm-slot ${k}${on[k] ? " on" : ""}"><i class="slotbar"></i>${num[k] ? `<em>${num[k]}</em>` : ""}<small>${SLOTN[k]}</small></div>`).join("")}</div>`;
  }
  function atm(s) { return `<div class="atm" role="img" aria-label="${esc(s.scr)} 화면 그림"><div class="atm-scr"><div class="atm-hd">${esc(s.scr)}</div><div class="atm-bd">${body(s)}</div></div>${deck(s)}</div>`; }

  function slide(s, i) {
    return `<article class="tb-slide${s.warn ? " warn" : ""}" id="tbS${i}" data-i="${i}" role="group" aria-roledescription="단계" aria-label="${i + 1} / ${steps.length}" ${i ? 'aria-hidden="true"' : ""}>
      <p class="tb-no">${i + 1} / ${steps.length}</p><h2>${esc(s.t)}</h2><p class="tb-d">${esc(s.d)}</p>${atm(s)}</article>`;
  }
  function build() {
    const st = $("tbStage");
    st.innerHTML = `<div class="tb-rail" id="tbRail" tabindex="0" aria-label="사용 순서 · 좌우로 넘겨요">${steps.map(slide).join("")}</div>
      <div class="tb-nav"><button type="button" class="tb-prev" id="tbPrev">‹ 이전</button><span class="tb-dots" id="tbDots">${steps.map((_, i) => `<i data-i="${i}"></i>`).join("")}</span><button type="button" class="tb-next" id="tbNext">다음 ›</button></div>`;
    const r = $("tbRail");
    let lock = 0;
    const go = i => { lock = Date.now() + 600; cur = Math.max(0, Math.min(steps.length - 1, i)); r.scrollTo({ left: r.clientWidth * cur, behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" }); mark(); };
    const mark = () => {
      document.querySelectorAll(".tb-slide").forEach((e, i) => e.setAttribute("aria-hidden", i === cur ? "false" : "true"));
      document.querySelectorAll("#tbDots i").forEach((e, i) => e.classList.toggle("on", i === cur));
      $("tbPrev").disabled = cur === 0; $("tbNext").disabled = cur === steps.length - 1;
      $("tbNext").textContent = cur === steps.length - 1 ? "끝났어요 ✓" : "다음 ›";
    };
    $("tbPrev").onclick = () => go(cur - 1); $("tbNext").onclick = () => go(cur + 1);
    $("tbDots").onclick = e => { const d = e.target.closest("i"); if (d) go(+d.dataset.i); };
    let t = 0; r.addEventListener("scroll", () => { clearTimeout(t); t = setTimeout(() => { if (Date.now() < lock) return; const i = Math.round(r.scrollLeft / r.clientWidth); if (i !== cur) { cur = i; mark(); } }, 60); }, { passive: true });
    r.addEventListener("keydown", e => { if (e.key === "ArrowRight") { e.preventDefault(); go(cur + 1); } else if (e.key === "ArrowLeft") { e.preventDefault(); go(cur - 1); } });
    addEventListener("resize", () => { r.scrollLeft = r.clientWidth * cur; });
    // PC: 마우스로 끌어서 넘기기
    let dr = null;
    r.addEventListener("pointerdown", e => { if (e.pointerType === "mouse" && e.button === 0) dr = { x: e.clientX, s: r.scrollLeft, m: false }; });
    addEventListener("pointermove", e => { if (!dr) return; const dx = e.clientX - dr.x; if (Math.abs(dx) > 5) { dr.m = true; r.style.scrollSnapType = "none"; r.scrollLeft = dr.s - dx; } });
    addEventListener("pointerup", () => { if (!dr) return; const m = dr.m; dr = null; r.style.scrollSnapType = ""; if (m) { const i = Math.round(r.scrollLeft / r.clientWidth); go(i); } });
    r.addEventListener("dragstart", e => e.preventDefault());
    mark();
    window.UDBANK = { go, state: () => ({ cur, n: steps.length }) };
  }

  // 판정 (travel-atm.js 와 같은 표를 읽어요)
  function verdict(c) {
    const x = (M.conflicts || []).find(z => z.kind === "verdict" && z.card === c.id && z.bank === bank);
    if (x) return x.resolved === "free" || x.resolved === "cond" || x.resolved === "fee" ? x.resolved : "unk";
    return (c.v && c.v[bank]) || "unk";
  }
  function badge() {
    const id = q.get("card"), c = id && (M.cards || []).find(z => z.id === id); if (!c) return;
    const v = verdict(c), T = { free: "🟢 수수료 없음", cond: "🟡 조건부 무료", fee: "🔴 수수료 발생", unk: "⚪ 확인 필요" };
    const nm = c.name || c.ko || c.id;
    $("tbBadge").innerHTML = `<span class="tb-bd ${v}">${T[v]}</span> <small>${esc(nm)} 카드 기준 · <a href="/travel/atm/?card=${encodeURIComponent(c.id)}">카드 바꾸기</a></small>`;
    $("tbBack").href = "/travel/atm/?card=" + encodeURIComponent(c.id);
    $("tbFind").href = "/travel/atm/?card=" + encodeURIComponent(c.id) + "&bank=" + bank;
    if (c.cond && c.cond.text) { $("tbCardLim").hidden = false; $("tbCardLim").innerHTML = "이 카드 조건: <b>" + esc(c.cond.text) + "</b>"; }
  }
  async function init() {
    try { M = await (await fetch("/data/atm-matrix.json")).json(); } catch (e) { return; }
    const b = M.banks[bank]; steps = (b && b.steps) || [];
    badge();
    if (steps.length) build();
  }
  init();
})();

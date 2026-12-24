/* 한시장 길 찾기 (출발 · 도착 두 칸)
   [길 찾기] → 출발 / 도착 칸 → 칸을 누르면 아래에서 올라오는 검색 창(호수 번호 · 시설 · 파는 것 · 구역) → 둘 다 채우면 바로 길을 그리고 [안내 시작]
   경로 계산은 hsj-route.js (격자) · 걷는 연출은 hsj-walk.js · 내 위치는 hsj-gps.js (U.gps) · 여기는 화면만.
   거리 · 시간 숫자는 안 보여 줘요 (실측 자료가 없어서). 최근 고른 곳은 이 방문(sessionStorage)에만 있어요. 위치는 저장 · 전송하지 않아요. */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, R = null, N = { from: null, to: null, res: null, pick: null, open: false, locked: false, msg: "", step: 0, state: "idle", turn: "" };
    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
    function router() { return R || (R = HSJR.build(U.data)); }
    function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
    var bar = document.getElementById("hsNav"), planBtn = document.getElementById("hsPlanBtn");
    var ICON_SWAP = '<svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4v15M8 4L4.5 7.5M8 4l3.5 3.5M16 20V5M16 20l-3.5-3.5M16 20l3.5-3.5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>';

    /* ── 장소 ── */
    function boothPlace(f, i) {
      var b = U.data[f].booths[i], nm = HSJ.label(b[0]) + (b[0] === "?" ? "" : "호"), st = U.stalls && U.stalls.get(f + ":" + b[0]);
      return { k: "booth", f: f, i: i, x: b[2] + b[4] / 2, y: b[3] + b[5] / 2, label: f + "층 " + nm, short: nm, num: b[0], sub: U.data[f].cats[b[1]] + (st && st.name ? " · " + st.name : "") };
    }
    function facPlace(f, i) {
      var m = U.data[f].facilities[i];
      return { k: "fac", f: f, i: i, id: HSJ.facId(f, m, i), x: m[2], y: m[3], label: f + "층 " + m[1], short: m[1], type: m[0], sub: HSJ.FNAME[m[0]] };
    }
    var STARTS = [];
    [1, 2].forEach(function (f) { U.data[f].facilities.forEach(function (m, i) { STARTS.push(facPlace(f, i)); }); });
    function byId(id) { return STARTS.filter(function (s) { return s.id === id; })[0] || null; }
    var GATE_ORDER = ["03", "04", "05", "12", "11", "10", "09"];
    function entrances() {
      var gates = STARTS.filter(function (s) { return s.type === "gate"; }).sort(function (a, b) { var ia = GATE_ORDER.indexOf(a.short.replace(/\D/g, "")), ib = GATE_ORDER.indexOf(b.short.replace(/\D/g, "")); return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib); });
      var doors = STARTS.filter(function (s) { return s.type === "door"; }).sort(function (a, b) { return (a.id === "main" ? 0 : a.id === "rear" ? 1 : 2) - (b.id === "main" ? 0 : b.id === "rear" ? 1 : 2); });
      return gates.concat(doors);
    }
    function others() { return STARTS.filter(function (s) { return s.type !== "gate" && s.type !== "door"; }); }
    function zones() {
      var out = []; [1, 2].forEach(function (f) { var D = U.data[f], c = {}; D.booths.forEach(function (b) { c[b[1]] = (c[b[1]] || 0) + 1; }); D.cats.forEach(function (name, ci) { out.push({ k: "zone", f: f, ci: ci, label: f + "층 · " + name, sub: (c[ci] || 0) + "곳", n: norm(name) }); }); });
      return out;
    }
    function same(a, b) { return a && b && a.f === b.f && a.k === b.k && ((a.k === "booth" && a.i === b.i) || (a.k === "fac" && a.i === b.i) || (a.k === "me" && a.x === b.x && a.y === b.y)); }

    /* ── 최근 (이 방문 동안만) ── */
    function recents() { try { return JSON.parse(sessionStorage.getItem("hsj_recent") || "[]").map(function (d) { return d.k === "booth" ? boothPlace(d.f, d.i) : d.k === "fac" ? facPlace(d.f, d.i) : null; }).filter(Boolean); } catch (e) { return []; } }
    function remember(p) {
      if (p.k !== "booth" && p.k !== "fac") return;
      try { var a = JSON.parse(sessionStorage.getItem("hsj_recent") || "[]").filter(function (d) { return !(d.k === p.k && d.f === p.f && d.i === p.i); }); a.unshift({ k: p.k, f: p.f, i: p.i }); sessionStorage.setItem("hsj_recent", JSON.stringify(a.slice(0, 6))); } catch (e) {}
    }

    /* ── 길 계산 ── */
    function clearRoute() { N.turn = ""; N.res = null; U.o.routeSteps = null; U.o.marks = null; if (U.walk) U.walk.stop(true); }
    function compute() {
      clearRoute(); N.msg = ""; N.state = "idle";
      if (N.from && N.to) {
        if (same(N.from, N.to)) N.msg = "출발지와 도착지가 같아요";
        else {
          var to = N.to.k === "booth" ? { f: N.to.f, booth: N.to.i } : { f: N.to.f, x: N.to.x, y: N.to.y };
          var res = router().route({ f: N.from.f, x: N.from.x, y: N.from.y }, to);
          if (!res.ok) N.msg = "통로를 확인 중이에요";
          else {
            N.res = res; U.o.routeSteps = res.steps; if (N.to.k === "booth") U.o.marks = [{ f: N.to.f, i: N.to.i, cls: "hs-dest" }];
            if (U.floor !== res.steps[0].f) U.setFloor(res.steps[0].f, true);
            fitRoute(res.steps[0].f, res.steps.length === 1 && N.to.k === "booth" ? N.to : null);
          }
        }
      }
      U.redraw(); render();
    }
    function fitRoute(f, dest) {
      var D = U.data[f], st = N.res.steps.filter(function (s) { return s.f === f; })[0], pts = st.pts.map(function (p) { return HSJ.P(D, p[0], p[1], 3); });
      if (dest) pts.push(HSJ.P(D, dest.x, dest.y, 3));
      U.cam.user(); U.cam.flyTo(U.cam.fitTo(pts, 34, 6), 450);
    }
    function setField(which, p) {
      N[which] = p; remember(p); N.open = true; closeSheet(); compute();
      var other = which === "from" ? "to" : "from";
      if (!(N.from && N.to)) { var nb = bar.querySelector('[data-w="' + other + '"]'); if (nb && !nb.disabled) nb.focus({ preventScroll: true }); }
    }
    function swap() { if (N.locked) return; var t = N.from; N.from = N.to; N.to = t; compute(); }
    function clearField(which) { if (which === "from" && N.locked) return; N[which] = null; compute(); }
    function clearAll() { N.from = N.locked ? N.from : null; N.to = null; N.pick = null; N.open = N.locked; compute(); syncOpen(); }

    /* ── 화면: 길 찾기 상자 ── */
    var plan = null;
    function buildPlan() {
      plan = el("div", "hs-plan"); plan.setAttribute("role", "group"); plan.setAttribute("aria-label", "길 찾기");
      plan.innerHTML =
        '<div class="hs-pf"><div class="hs-pfs">' +
        '<div class="hs-fw"><button type="button" class="hs-field" data-w="from"><span class="hs-fk">출발</span><span class="hs-fv"></span></button><button type="button" class="hs-fx" data-x="from" aria-label="출발 지우기">×</button></div>' +
        '<div class="hs-fw"><button type="button" class="hs-field" data-w="to"><span class="hs-fk">도착</span><span class="hs-fv"></span></button><button type="button" class="hs-fx" data-x="to" aria-label="도착 지우기">×</button></div>' +
        '</div><button type="button" class="hs-swap" aria-label="출발과 도착 바꾸기">' + ICON_SWAP + '</button></div>' +
        '<div class="hs-pick" hidden><span></span><button type="button" class="hs-btn">취소</button></div>' +
        '<div class="hs-pmsg" role="status" aria-live="polite"></div>' +
        '<div class="hs-sum" hidden></div><ol class="hs-steps" aria-live="polite" hidden></ol>' +
        '<div class="hs-pact"><button type="button" class="hs-btn hs-go hs-big" id="hsGo" hidden>안내 시작</button><div id="hsAfter" class="hs-after" hidden><button type="button" class="hs-btn" id="hsReplay">다시 보기</button><button type="button" class="hs-btn" id="hsSwap2">출발 · 도착 바꾸기</button></div></div>' +
        '<button type="button" class="hs-btn hs-off">길 안내 끄기</button>';
      bar.appendChild(plan);
      plan.addEventListener("click", function (e) {
        var f = e.target.closest(".hs-field"); if (f && !f.disabled) { openSheet(f.getAttribute("data-w")); return; }
        var x = e.target.closest(".hs-fx"); if (x) { clearField(x.getAttribute("data-x")); return; }
        if (e.target.closest(".hs-swap")) { swap(); return; }
      });
      plan.querySelector(".hs-pick button").onclick = function () { N.pick = null; render(); };
      plan.querySelector(".hs-off").onclick = function () { N.from = N.locked ? N.from : null; N.to = null; N.pick = null; N.open = N.locked; compute(); syncOpen(); };
      function go() { if (N.res && U.walk) { N.state = "playing"; N.step = 0; render(); U.frame.scrollIntoView({ block: "center", behavior: HSJCAM.reduced() ? "auto" : "smooth" }); U.walk.start(N.res, N.from, N.to); } }
      plan.querySelector("#hsGo").onclick = go; plan.querySelector("#hsReplay").onclick = go;
      plan.querySelector("#hsSwap2").onclick = swap;
    }
    function steps() {
      if (!N.res) return [];
      var st = N.res.steps, nm = N.res.stairs, out = [N.from.label + "에서 출발해요"];
      st.forEach(function (s, k) { if (k < st.length - 1) out.push(s.f + "층 '" + nm[k] + "' → " + (window.HSJUI ? HSJUI.stairText(s.f, st[k + 1].f, nm[k]) : "")); });
      out.push(N.to.label + " 도착");
      return out;
    }
    function summary() {
      if (!N.res) return ""; var p = [N.from.short + (N.from.k === "booth" ? "" : "")], st = N.res.steps;
      for (var k = 1; k < st.length; k++) p.push(st[k].f + "층"); p.push(N.to.short); return p.join(" → ");
    }
    function render() {
      if (!plan) buildPlan();
      bar.hidden = !N.open; planBtn.setAttribute("aria-expanded", N.open ? "true" : "false");
      ["from", "to"].forEach(function (w) {
        var b = plan.querySelector('[data-w="' + w + '"]'), v = b.querySelector(".hs-fv"), p = N[w], lab = w === "from" ? "출발" : "도착";
        var txt = p ? (N.locked && w === "from" ? "현재 위치 · " + p.short : p.label) : lab + "지 입력";
        v.textContent = txt; v.classList.toggle("hs-ph", !p); b.disabled = N.locked && w === "from";
        b.setAttribute("aria-label", lab + "지 고르기: " + (p ? txt : "비어 있음"));
        plan.querySelector('[data-x="' + w + '"]').hidden = !p || (N.locked && w === "from");
      });
      plan.querySelector(".hs-swap").hidden = N.locked;
      var pk = plan.querySelector(".hs-pick"); pk.hidden = !N.pick; if (N.pick) pk.firstChild.textContent = "지도에서 " + (N.pick === "from" ? "출발" : "도착") + " 지점을 눌러 주세요";
      plan.querySelector(".hs-pmsg").textContent = N.msg;
      var sum = plan.querySelector(".hs-sum"), ol = plan.querySelector(".hs-steps"), L = steps();
      sum.hidden = ol.hidden = !L.length; sum.textContent = summary(); ol.textContent = "";
      L.forEach(function (t, k) { var li = el("li", k === N.step && N.state !== "idle" ? "on" : "", t); if (k === N.step && N.state !== "idle") li.setAttribute("aria-current", "step"); ol.appendChild(li); });
      var ready = !!N.res;
      plan.querySelector("#hsGo").hidden = !(ready && N.state === "idle");
      plan.querySelector("#hsAfter").hidden = !(ready && N.state === "done");
      plan.querySelector("#hsSwap2").hidden = N.locked;
      plan.querySelector(".hs-off").hidden = N.locked && !N.to;
      document.getElementById("hsWalkCtl").hidden = N.state !== "playing";
      var cap = document.getElementById("hsCap"); cap.hidden = N.state !== "playing"; if (!cap.hidden) cap.textContent = capTxt(L[N.step] || "");
      U.frame.classList.toggle("hs-walking", N.state === "playing");
    }
    function syncOpen() { bar.hidden = !N.open; planBtn.setAttribute("aria-expanded", N.open ? "true" : "false"); }
    planBtn.addEventListener("click", function () {
      N.open = !N.open; render();
      if (N.open) { var f = bar.querySelector('[data-w="' + (N.from ? "to" : "from") + '"]'); if (f && !f.disabled) f.focus({ preventScroll: true }); }
    });

    /* ── 아래에서 올라오는 검색 창 ── */
    var sheet = null, which = null, keypad = false, inputEl, listEl, keysEl, titleEl, liveEl;
    function buildSheet() {
      sheet = el("div", "hs-sheet"); sheet.hidden = true;
      sheet.innerHTML = '<div class="hs-sbg"></div><div class="hs-sin" role="dialog" aria-modal="true" aria-labelledby="hsShT"><div class="hs-sh"><strong id="hsShT"></strong><button type="button" class="hs-btn hs-ic" id="hsShX" aria-label="닫기">×</button></div>' +
        '<div class="hs-sq"><label for="hsShQ" class="hs-sr">호수 · 이름 · 파는 것 검색</label><input id="hsShQ" type="search" inputmode="search" autocomplete="off" placeholder="호수나 이름으로 찾기" aria-controls="hsShL"><button type="button" class="hs-btn" id="hsShNum" aria-pressed="false">숫자</button></div>' +
        '<div class="hs-ehint" id="hsHint">예: 120, 화장실, 과일</div><div class="hs-keys" id="hsKeys" hidden></div><div class="hs-sl" id="hsShL" role="listbox" aria-label="검색 결과"></div><div class="hs-live hs-sr" id="hsShLive" aria-live="polite"></div>' +
        '<div class="hs-sf"><button type="button" class="hs-btn" id="hsShMap">지도에서 선택</button></div></div>';
      document.body.appendChild(sheet);
      inputEl = sheet.querySelector("#hsShQ"); listEl = sheet.querySelector("#hsShL"); keysEl = sheet.querySelector("#hsKeys"); titleEl = sheet.querySelector("#hsShT"); liveEl = sheet.querySelector("#hsShLive");
      sheet.querySelector(".hs-sbg").onclick = function () { closeSheet(true); };
      sheet.querySelector("#hsShX").onclick = function () { closeSheet(true); };
      sheet.querySelector("#hsShMap").onclick = function () { var w = which; closeSheet(false); N.pick = w; N.open = true; render(); U.toast("지도에서 " + (w === "from" ? "출발" : "도착") + " 지점을 눌러 주세요", 3000); };
      sheet.querySelector("#hsShNum").onclick = function () { if (kioskTo()) { setKeypad(!keypad); return; } setNumeric(!numeric); };
      inputEl.addEventListener("input", function () { renderResults(); });
      // 목록을 손가락으로 쓸면 글자판을 내려서 목록이 보이게
      var sy = 0; listEl.addEventListener("touchstart", function (e) { sy = e.touches[0].clientY; }, { passive: true });
      listEl.addEventListener("touchmove", function (e) { if (document.activeElement === inputEl && Math.abs(e.touches[0].clientY - sy) > 8) inputEl.blur(); }, { passive: true });
      inputEl.addEventListener("focus", function () { setTimeout(fit, 120); }); inputEl.addEventListener("blur", function () { setTimeout(fit, 120); });
      inputEl.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); var f = listEl.querySelector(".hs-opt"); if (f) f.click(); } });
      sheet.addEventListener("keydown", function (e) { if (e.key === "Escape") { e.stopPropagation(); closeSheet(true); } });
      "123456789-0".split("").concat(["⌫"]).forEach(function (k) {
        var b = el("button", "hs-btn hs-key", k); b.type = "button"; b.setAttribute("aria-label", k === "⌫" ? "한 글자 지우기" : k);
        b.onclick = function () { inputEl.value = k === "⌫" ? inputEl.value.slice(0, -1) : inputEl.value + k; renderResults(); };
        keysEl.appendChild(b);
      });
      // 창 위치 · 크기는 '실제로 보이는 영역'(visualViewport) 기준. 글자판이 올라오면 그 위까지 꽉 채움. 지원이 약한 브라우저는 innerHeight
      var vv = g.visualViewport, base = 0, baseW = 0;
      function fit() {
        var h = vv ? vv.height : g.innerHeight, t = vv ? vv.offsetTop : 0, w = vv ? vv.width : g.innerWidth;
        if (Math.abs(w - baseW) > 40) { base = 0; baseW = w; }   // 가로 · 세로 전환 · 분할 화면이면 기준을 다시
        if (!sheet.classList.contains("on")) base = 0;
        base = Math.max(base, h);
        var kb = (base - h) > Math.max(120, base * 0.15), mobile = g.matchMedia ? g.matchMedia("(max-width: 700px)").matches : true;
        sheet.style.top = t + "px"; sheet.style.height = h + "px"; sheet.style.bottom = "auto";
        sheet.classList.toggle("kbopen", kb);
        var sin = sheet.querySelector(".hs-sin");
        if (mobile) sin.style.height = Math.round(kb ? h - 8 : Math.max(h * 0.7, Math.min(h - 8, 380))) + "px"; else sin.style.height = "";
      }
      sheet._fit = fit; if (vv) { vv.addEventListener("resize", fit); vv.addEventListener("scroll", fit); } g.addEventListener("resize", fit); g.addEventListener("orientationchange", function () { setTimeout(fit, 250); });
      g.addEventListener("popstate", function () { if (sheet && !sheet.hidden && !sheet._closing) { sheet._closing = true; closeSheet(false, true); sheet._closing = false; } });
    }
    var numeric = false;
    function kioskTo() { return !!U.kiosk && which === "to"; }
    function setNumeric(on) {   // 숫자 자판 ↔ 일반 자판 (다시 포커스를 줘야 폰 키보드가 바뀌어요)
      numeric = on; sheet.querySelector("#hsShNum").setAttribute("aria-pressed", on ? "true" : "false");
      inputEl.setAttribute("inputmode", on ? "numeric" : "search"); inputEl.readOnly = false; inputEl.blur(); setTimeout(function () { inputEl.focus(); }, 30);
    }
    function setKeypad(on, quiet) {   // 키오스크 도착 입력: 화면 안 숫자판 (소프트 키보드 없음)
      keypad = on; keysEl.hidden = !on; sheet.querySelector("#hsShNum").setAttribute("aria-pressed", on ? "true" : "false");
      inputEl.setAttribute("inputmode", on ? "none" : "search"); inputEl.readOnly = !!on;
      if (!on && !quiet) inputEl.focus({ preventScroll: true });
    }
    var lockY = 0;
    function openSheet(w) {
      if (!sheet) buildSheet(); which = w; lockY = g.pageYOffset; sheet.hidden = false; sheet.classList.add("on");
      titleEl.textContent = (w === "from" ? "출발지" : "도착지") + " 고르기"; inputEl.value = ""; numeric = false; inputEl.setAttribute("inputmode", "search");
      sheet.querySelector("#hsShMap").hidden = !!(U.kiosk);
      try { history.pushState({ hsSheet: 1 }, ""); sheet._pushed = true; } catch (e) {}
      document.documentElement.classList.add("hs-sheetopen"); if (sheet._fit) sheet._fit();
      var kk = kioskTo(); setKeypad(kk, true); sheet.querySelector("#hsShNum").setAttribute("aria-pressed", "false"); renderResults();
      var touch = g.matchMedia && g.matchMedia("(pointer: coarse)").matches;   // 폰은 목록이 먼저 · 입력칸을 누르면 그때 글자판
      if (!kk && !touch) setTimeout(function () { inputEl.focus(); }, 30);
    }
    function closeSheet(back, fromPop) {
      if (!sheet || sheet.hidden) return; try { inputEl.blur(); } catch (e) {} sheet.hidden = true; sheet.classList.remove("on", "kbopen"); document.documentElement.classList.remove("hs-sheetopen");
      if (g.pageYOffset !== lockY) g.scrollTo(0, lockY);
      if (sheet._pushed) { sheet._pushed = false; if (back && !fromPop && history.state && history.state.hsSheet) { try { history.back(); } catch (e) {} } }
      var b = bar.querySelector('[data-w="' + which + '"]'); if (back && b) b.focus({ preventScroll: true });
    }
    function opt(p, onclick) {
      var b = el("button", "hs-opt"); b.type = "button"; b.setAttribute("role", "option"); b.appendChild(el("b", null, p.label)); if (p.sub) b.appendChild(el("small", null, p.sub));
      b.onclick = onclick || function () { pick(p); }; return b;
    }
    function head(t) { return el("div", "hs-gh", t); }
    function show(groups, msg) {
      listEl.textContent = ""; var n = 0;
      groups.forEach(function (gr) { if (!gr.items.length) return; if (gr.title) listEl.appendChild(head(gr.title)); gr.items.forEach(function (p) { listEl.appendChild(opt(p)); n++; }); });
      if (msg) listEl.appendChild(el("div", "hs-nores", msg));
      liveEl.textContent = n ? n + "곳을 찾았어요" : (msg || "");
    }
    function defaults() {
      var G = [], rc = recents().filter(function (p) { return !(which === "to" && N.from && same(p, N.from)) && !(which === "from" && N.to && same(p, N.to)); });
      var me = (which === "from" && U.gps && U.gps.ready && U.gps.ready()) ? [{ k: "me", label: "내 위치", sub: "위치는 이 기기 안에서만 써요" }] : [];
      var ent = entrances(), oth = others();
      if (which === "from") G = [{ title: "", items: me }, { title: "최근", items: rc }, { title: "출입구", items: ent }, { title: "시설", items: oth }];
      else G = [{ title: "최근", items: rc }, { title: "시설", items: oth }, { title: "출입구", items: ent }, { title: "구역", items: zones() }];
      return G;
    }
    var ALIAS = { gate: ["출입구", "게이트", "입구"], door: ["출입문", "정문", "후문", "문", "입구"], wc: ["화장실", "토일렛"], cafe: ["카페", "커피"], repair: ["수선", "수선부스"] };
    function renderResults() {
      var q = inputEl.value.trim(); if (!q) { show(defaults()); return; }
      var n = norm(q), isNum = /^[\d\-]+$/.test(q), booths = [], facs = [], zs = [], seen = {};
      [1, 2].forEach(function (f) {
        U.data[f].booths.forEach(function (b, i) {
          if (!/^\d/.test(b[0])) return; var nm = b[0], rank = -1;
          if (isNum) { if (nm === q || HSJ.match(nm, q)) rank = 0; else if (nm.indexOf(q) === 0) rank = 1; else if (q.length >= 2 && nm.indexOf(q) >= 0) rank = 2; }
          if (rank >= 0) { var p = boothPlace(f, i); p.rank = rank; booths.push(p); seen[f + ":" + i] = 1; }
        });
      });
      booths.sort(function (a, b) { return a.rank - b.rank || a.f - b.f; });
      STARTS.forEach(function (s) { var hit = norm(s.short).indexOf(n) >= 0 || norm(s.label).indexOf(n) >= 0 || (ALIAS[s.type] || []).some(function (a) { return norm(a).indexOf(n) >= 0 || n.indexOf(norm(a)) >= 0; }); if (hit) facs.push(s); });
      zones().forEach(function (z) { if (z.n.indexOf(n) >= 0) zs.push(z); });
      var st = [];
      if (U.stalls && U.stalls.search) U.stalls.search(q).forEach(function (r) { var i = U.data[r.floor].booths.findIndex(function (x) { return x[0] === r.booth; }); if (i >= 0 && !seen[r.floor + ":" + i]) { var p = boothPlace(r.floor, i); p.sub = (r.name || "") + (r.items ? " · " + r.items : ""); st.push(p); } });
      var all = booths.length + facs.length + zs.length + st.length;
      show([{ title: booths.length ? "호수" : "", items: booths.slice(0, 20) }, { title: "시설 · 출입구", items: facs }, { title: "구역", items: zs }, { title: "파는 것", items: st.slice(0, 12) }], all ? "" : "찾지 못했어요. 호수나 이름을 다시 확인해 주세요.");
    }
    function pick(p) {
      if (p.k === "me") { doMe(); return; }
      if (p.k === "zone") {
        var items = []; U.data[p.f].booths.forEach(function (b, i) { if (b[1] === p.ci && /^\d/.test(b[0])) items.push(boothPlace(p.f, i)); });
        listEl.textContent = ""; var back = el("button", "hs-btn hs-back", "‹ 구역 목록"); back.type = "button"; back.onclick = function () { renderResults(); }; listEl.appendChild(back);
        listEl.appendChild(head(p.label + " · " + items.length + "곳")); items.forEach(function (x) { listEl.appendChild(opt(x)); }); liveEl.textContent = items.length + "곳"; return;
      }
      setField(which, p);
    }
    // 내 위치: 위치를 읽고 → 층을 물어보고 → 출발지에 넣어요. 위치가 불확실하면 목록으로 돌아가요.
    function doMe() {
      if (!(U.gps && U.gps.locateXY)) return;
      listEl.textContent = ""; listEl.appendChild(el("div", "hs-nores", "위치를 확인하는 중이에요…"));
      U.gps.locateXY(function (xy, err, acc) {
        if (err || (acc && acc > 90)) {
          show(defaults(), err === 1 ? "위치 사용이 꺼져 있어요. 아래 목록에서 골라 주세요." : err === "out" ? "시장 안이 아닌 것 같아요. 아래 목록에서 골라 주세요." : "위치를 정확히 찾지 못했어요. 아래 목록에서 골라 주세요."); return;
        }
        listEl.textContent = ""; listEl.appendChild(el("div", "hs-nores", "지금 몇 층이에요?"));
        var row = el("div", "hs-fl2"); [1, 2].forEach(function (f) { var b = el("button", "hs-btn hs-flchip", f + "층"); b.type = "button"; b.onclick = function () { pickMe(xy, f); }; row.appendChild(b); }); listEl.appendChild(row);
        var back = el("button", "hs-btn hs-back", "‹ 목록으로"); back.type = "button"; back.onclick = function () { renderResults(); }; listEl.appendChild(back);
      });
    }
    function pickMe(xy, f) { setField("from", { k: "me", f: f, x: xy[0], y: xy[1], label: "내 위치 (" + f + "층)", short: "내 위치" }); }

    /* ── 지도에서 고르기 · 정보 칸 버튼 ── */
    U.on("select", function (s) {
      var p = s.type === "booth" ? boothPlace(s.f, s.i) : facPlace(s.f, s.i);
      if (N.pick) { var w = N.pick; N.pick = null; setField(w, p); return; }
      if (!U.panelBox) return;
      var row = el("div", "hs-row");
      var b1 = el("button", "hs-btn", "여기서 출발"), b2 = el("button", "hs-btn hs-go", "여기로 도착");
      b1.type = b2.type = "button"; b1.disabled = N.locked;
      b1.onclick = function () { N.open = true; setField("from", p); };
      b2.onclick = function () { N.open = true; setField("to", p); };
      row.appendChild(b1); row.appendChild(b2); U.panelBox.appendChild(row);
    });

    /* ── 다른 모듈이 쓰는 입구 ── */
    function setFrom(p) { N.open = true; N.from = p; compute(); syncOpen(); }
    function setTo(p) { N.open = true; N.to = p; compute(); syncOpen(); }
    function lockFrom(p) { N.locked = true; N.from = p; N.open = true; compute(); syncOpen(); }
    function unlock() { N.locked = false; }
    function capTxt(base) { return N.turn ? base + " · " + N.turn : base; }   // 꺾이는 곳 직전에는 '앞에서 오른쪽' 같은 안내를 단계 글 뒤에
    function setTurn(t) { N.turn = t || ""; var cap = document.getElementById("hsCap"); if (cap && !cap.hidden) cap.textContent = capTxt(steps()[N.step] || ""); }
    function walkState(s, step) { if (s !== "playing") N.turn = ""; N.state = s; if (step != null) N.step = step; if (s === "done") N.step = steps().length - 1; render(); }
    function setStep(k) { N.step = k; var L = plan && plan.querySelectorAll(".hs-steps li"); if (!L) return; var cap = document.getElementById("hsCap"); if (cap && !cap.hidden && L[k]) cap.textContent = capTxt(L[k].textContent); L.forEach(function (li, i) { li.classList.toggle("on", i === k); if (i === k) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current"); }); }
    U.nav = {
      setFrom: setFrom, setTo: setTo, clear: function () { N.from = N.locked ? N.from : null; N.to = null; N.pick = null; N.open = N.locked; compute(); syncOpen(); }, starts: STARTS, state: N, lockFrom: lockFrom, unlock: unlock, pickMe: pickMe,
      open: function () { N.open = true; render(); }, walkState: walkState, setStep: setStep, setTurn: setTurn, place: { booth: boothPlace, fac: facPlace }, openSheet: openSheet, router: router, steps: steps,
      stats: function () { var r = router(); return r.stats(STARTS.filter(function (s) { return s.type === "gate" || s.type === "door"; }).map(function (s) { return { f: s.f, x: s.x, y: s.y }; })); }
    };
    render(); syncOpen();
  });
})(window);

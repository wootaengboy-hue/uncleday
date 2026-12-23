/* 한시장 호수 지도 · 화면 (엔진은 hsj-map.js · 길 찾기는 hsj-route.js · 따로 붙는 기능은 HSJUI 에 걸어요)
   이 파일에는 업체 · 손님 연락처, 현장 확인 내용이 없어요. 관리자 전용 기능은 hsj-admin.js (관리자 로그인 때만 불러옴) */
(function (g) {
  "use strict";
  var root = document.getElementById("hsjMap"); if (!root) return;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var U = g.HSJUI = {
    data: null, floor: 1, vz: 1, vcx: 190, vcy: 130, sel: null, hm: -1, fcat: -1, o: {}, mount: root,
    blocks: [], textHandler: null, hooks: { select: [], redraw: [], floor: [] }
  };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function on(ev, f) { U.hooks[ev].push(f); }
  U.on = on;
  function fire(ev, a) { U.hooks[ev].forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }

  function skeleton() {
    var h2 = root.querySelector("h2"), cred = root.querySelector(".mk-credit");
    root.textContent = ""; if (h2) root.appendChild(h2);
    var w = el("div", "hs-wrap");
    w.innerHTML =
      '<div class="hs-floors" role="group" aria-label="층 고르기"><button type="button" class="hs-btn" data-fl="1" aria-pressed="true">1층</button><button type="button" class="hs-btn" data-fl="2" aria-pressed="false">2층</button></div>' +
      '<form class="hs-search" role="search"><label for="hsQ" class="hs-sr">호수 찾기</label><input id="hsQ" type="search" inputmode="search" autocomplete="off" placeholder="호수 번호로 찾기 (예: 120)"><button type="submit" class="hs-btn hs-go">찾기</button></form>' +
      '<div class="hs-err" id="hsErr" aria-live="polite"></div>' +
      '<div class="hs-nav" id="hsNav"></div>' +
      '<div class="hs-mapbox"><svg id="hsSvg" width="100%" viewBox="0 0 380 260" role="img"><title>한시장 호수 지도</title><desc>호수별 칸이 구역 색으로 표시된 쿼터뷰 지도</desc></svg><div class="hs-tools"><button type="button" class="hs-btn hs-ic" id="hsZi" aria-label="확대">＋</button><button type="button" class="hs-btn hs-ic" id="hsZo" aria-label="축소">－</button><button type="button" class="hs-btn hs-ic" id="hsZr" aria-label="처음 화면">⟲</button></div></div>' +
      '<div class="hs-pan" role="group" aria-label="지도 옮기기"><button type="button" class="hs-btn" data-pan="-1,0" aria-label="왼쪽">←</button><button type="button" class="hs-btn" data-pan="0,-1" aria-label="위">↑</button><button type="button" class="hs-btn" data-pan="0,1" aria-label="아래">↓</button><button type="button" class="hs-btn" data-pan="1,0" aria-label="오른쪽">→</button></div>' +
      '<div class="hs-fleg" id="hsFleg"></div><div class="hs-leg" id="hsLeg"></div>' +
      '<div class="hs-panel" id="hsPanel" aria-live="polite" aria-atomic="true">칸이나 심볼을 누르거나 호수를 찾아 보세요.</div>' +
      '<div class="hs-ext" id="hsExt"></div>';
    root.appendChild(w); if (cred) root.appendChild(cred);
  }
  function count(D) { var c = {}; D.booths.forEach(function (b) { c[b[1]] = (c[b[1]] || 0) + 1; }); return c; }
  function legend() {
    var D = U.data[U.floor], leg = $("#hsLeg"), cnt = count(D); leg.textContent = "";
    D.cats.forEach(function (c, i) {
      var b = el("button", "hs-chip"); b.type = "button"; b.setAttribute("aria-pressed", U.fcat === i ? "true" : "false");
      var sp = el("span", "hs-sw"); sp.style.background = HSJ.COL[U.floor][i][0]; sp.style.borderColor = HSJ.COL[U.floor][i][1]; sp.setAttribute("aria-hidden", "true");
      b.appendChild(sp); b.appendChild(document.createTextNode(c + " " + (cnt[i] || 0)));
      b.onclick = function () { U.fcat = U.fcat === i ? -1 : i; legend(); redraw(); };
      leg.appendChild(b);
    });
    var types = U.floor === 1 ? ["wc", "gate", "door", "cafe"] : ["repair"], f = $("#hsFleg"); f.textContent = "";
    types.forEach(function (t) { var s = el("span", "hs-fl"); s.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">' + (function () { var tmp = ""; return tmp; })() + "</svg>"; s.querySelector("svg").innerHTML = badgeSvg(t); s.appendChild(document.createTextNode(HSJ.FNAME[t])); f.appendChild(s); });
  }
  function badgeSvg(t) { // 범례용 작은 심볼 (엔진의 시설 모양과 같음)
    var tmp = HSJ.svg({ 1: { size: [10, 10], booths: [], walls: [], stairs: [], stairsNames: [], cats: [], facilities: [[t, "03", 5, 5]] } }, 1, { vz: 1 });
    var m = /<g data-f="0"[^>]*>(.*)<\/g>/.exec(tmp); return m ? m[1] : "";
  }
  function redraw() {
    var svg = $("#hsSvg"), title = svg.querySelector("title").outerHTML + svg.querySelector("desc").outerHTML;
    var marks = [], o = { vz: U.vz, hm: U.hm, fcat: U.fcat, marks: [] };
    if (U.sel && U.sel.f === U.floor) o.marks.push({ i: U.sel.i, cls: "hs-hl" });
    for (var k in U.o) o[k] = U.o[k];
    if (U.o.marks) o.marks = o.marks.concat(U.o.marks.filter(function (m) { return m.f == null || m.f === U.floor; }));
    if (U.o.routeSteps) { var st = U.o.routeSteps.filter(function (s) { return s.f === U.floor; })[0]; o.route = st ? st.pts : null; }
    if (U.o.youAt && U.o.youAt.f === U.floor) o.you = [U.o.youAt.x, U.o.youAt.y]; else o.you = null;
    svg.innerHTML = title + HSJ.svg(U.data, U.floor, o);
    svg.setAttribute("viewBox", HSJ.viewBox(U.vz, U.vcx, U.vcy));
    fire("redraw", U);
  }
  U.redraw = redraw; U.legend = legend;
  function panel(title, lines) {
    var p = $("#hsPanel"); p.textContent = "";
    p.appendChild(el("div", "hs-pt", title));
    (lines || []).forEach(function (l) { if (l) p.appendChild(el("div", "hs-pl", l)); });
    return p;
  }
  U.panel = panel;
  function setFloor(f, keep) {
    U.floor = f;
    if (!keep) { U.sel = null; U.hm = -1; U.fcat = -1; U.vz = 1; U.vcx = 190; U.vcy = 130; $("#hsPanel").textContent = "칸이나 심볼을 누르거나 호수를 찾아 보세요."; }
    [1, 2].forEach(function (i) { $('[data-fl="' + i + '"]').setAttribute("aria-pressed", i === f ? "true" : "false"); });
    legend(); redraw(); fire("floor", f);
  }
  U.setFloor = setFloor;
  function focusBooth(f, i, zoom) {
    var b = U.data[f].booths[i], c = HSJ.P(U.data[f], b[2] + b[4] / 2, b[3] + b[5] / 2, 3);
    if (f !== U.floor) setFloor(f, true);
    U.vz = zoom || 4; U.vcx = c[0]; U.vcy = c[1]; U.fcat = -1; legend();
  }
  function selectBooth(f, i, zoom) {
    if (zoom !== false) focusBooth(f, i, zoom); else if (f !== U.floor) setFloor(f, true);
    U.sel = { f: f, i: i }; U.hm = -1;
    var D = U.data[f], b = D.booths[i];
    var p = panel(f + "층 " + HSJ.label(b[0]) + (b[0] === "?" ? "" : "호"), ["구역: " + D.cats[b[1]]]);
    var box = el("div", "hs-pb"); p.appendChild(box); U.panelBox = box;
    redraw(); fire("select", { type: "booth", f: f, i: i, key: f + ":" + b[0] });
  }
  U.selectBooth = selectBooth;
  function selectFac(f, i) {
    U.sel = null; U.hm = i; var m = U.data[f].facilities[i];
    var p = panel(f + "층 " + m[1], [HSJ.FNAME[m[0]]]); var box = el("div", "hs-pb"); p.appendChild(box); U.panelBox = box;
    redraw(); fire("select", { type: "fac", f: f, i: i, id: HSJ.facId(f, m, i) });
  }
  U.selectFac = selectFac;
  function search() {
    var e = $("#hsErr"), q = $("#hsQ").value.trim(); e.textContent = "";
    if (!q) { e.textContent = "호수를 먼저 입력해 주세요."; return; }
    var r = HSJ.find(U.data, q, U.floor);
    if (r) { selectBooth(r[0], r[1]); return; }
    if (U.textHandler && U.textHandler(q)) return;
    e.textContent = /^[\d\-]+[a-z]?$/i.test(q) ? q + "호를 찾지 못했어요. 번호를 다시 확인해 주세요." : "'" + q + "'에 맞는 곳을 찾지 못했어요.";
  }
  function bind() {
    $(".hs-search").addEventListener("submit", function (ev) { ev.preventDefault(); search(); });
    $("#hsQ").addEventListener("input", function () { $("#hsErr").textContent = ""; });
    root.querySelectorAll("[data-fl]").forEach(function (b) { b.onclick = function () { setFloor(+b.getAttribute("data-fl")); }; });
    $("#hsZi").onclick = function () { U.vz = Math.min(8, U.vz * 1.6); redraw(); };
    $("#hsZo").onclick = function () { U.vz = Math.max(1, U.vz / 1.6); if (U.vz < 1.05) { U.vz = 1; U.vcx = 190; U.vcy = 130; } redraw(); };
    $("#hsZr").onclick = function () { U.vz = 1; U.vcx = 190; U.vcy = 130; U.sel = null; U.hm = -1; redraw(); };
    root.querySelectorAll("[data-pan]").forEach(function (b) { b.onclick = function () { var d = b.getAttribute("data-pan").split(","); U.vcx += d[0] * 60 / U.vz; U.vcy += d[1] * 40 / U.vz; redraw(); }; });
    var svg = $("#hsSvg"), drag = null, moved = false;
    svg.addEventListener("pointerdown", function (ev) { drag = { x: ev.clientX, y: ev.clientY, cx: U.vcx, cy: U.vcy }; moved = false; });
    svg.addEventListener("pointermove", function (ev) {
      if (!drag) return; var dx = ev.clientX - drag.x, dy = ev.clientY - drag.y;
      if (!moved && Math.abs(dx) + Math.abs(dy) < 6) return; moved = true;
      var k = (HSJ.VW / U.vz) / svg.clientWidth; U.vcx = drag.cx - dx * k; U.vcy = drag.cy - dy * k;
      svg.setAttribute("viewBox", HSJ.viewBox(U.vz, U.vcx, U.vcy));
    });
    function end() { drag = null; }
    svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end); svg.addEventListener("pointerleave", end);
    svg.addEventListener("click", function (ev) {
      if (moved) { moved = false; return; }
      var gg = ev.target.closest("g[data-i]"); if (gg) { selectBooth(U.floor, +gg.getAttribute("data-i"), false); return; }
      gg = ev.target.closest("g[data-f]"); if (gg) { selectFac(U.floor, +gg.getAttribute("data-f")); return; }
      gg = ev.target.closest("g[data-s]"); if (gg) { U.sel = null; U.hm = -1; panel(U.floor + "층 " + U.data[U.floor].stairsNames[+gg.getAttribute("data-s")], []); redraw(); }
    });
  }
  function start(data) {
    U.data = data; skeleton(); bind(); setFloor(1);
    document.dispatchEvent(new CustomEvent("hsj-ready", { detail: U }));
  }
  fetch("/data/hansijang.json?v=20261224a").then(function (r) { return r.json(); }).then(start).catch(function () { var n = root.querySelector(".mk-note"); if (n) n.textContent = "지도를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."; });
})(window);

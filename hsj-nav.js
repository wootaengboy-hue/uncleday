/* 한시장 길 안내 (stage 4): 출발(출입구 · 정문 · 후문 · 시설 · 내 위치) → 도착(호수 · 시설) 길을 지도에 그려요.
   경로 계산은 hsj-route.js (격자) · 여기는 화면만. 거리 · 시간 숫자는 안 보여 줘요 (실측 자료가 없어서). */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, R = null, N = { from: null, to: null, res: null };
    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
    function router() { return R || (R = HSJR.build(U.data)); }
    var bar = document.getElementById("hsNav");
    // 출발 후보: 시설 전부 (출입구 · 문 · 화장실 · 카페 · 수선부스)
    var STARTS = [];
    [1, 2].forEach(function (f) { U.data[f].facilities.forEach(function (m, i) { STARTS.push({ id: HSJ.facId(f, m, i), f: f, x: m[2], y: m[3], label: m[1] + " (" + f + "층)", short: m[1], type: m[0] }); }); });
    function startById(id) { return STARTS.filter(function (s) { return s.id === id; })[0] || null; }
    function destLabel(t) { return t.booth != null ? t.f + "층 " + HSJ.label(U.data[t.f].booths[t.booth][0]) + (U.data[t.f].booths[t.booth][0] === "?" ? "" : "호") : t.label; }
    function compute() {
      N.res = null; U.o.routeSteps = null;
      if (N.from && N.to) {
        var to = N.to.booth != null ? { f: N.to.f, booth: N.to.booth } : { f: N.to.f, x: N.to.x, y: N.to.y };
        N.res = router().route({ f: N.from.f, x: N.from.x, y: N.from.y }, to);
        if (N.res.ok) U.o.routeSteps = N.res.steps;
      }
      draw(); U.redraw();
    }
    function draw() {
      bar.textContent = ""; if (!N.from && !N.to) return;
      var box = el("div", "hs-navbox"); box.appendChild(el("div", "hs-nt", "길 안내"));
      var row = el("div", "hs-nrow"), lab = el("label", null, "출발"); lab.setAttribute("for", "hsFrom");
      var sel = el("select"); sel.id = "hsFrom"; sel.appendChild(new Option("출발지를 골라 주세요", ""));
      STARTS.forEach(function (s) { sel.appendChild(new Option(s.label, s.id)); });
      if (N.from && N.from.custom) sel.appendChild(new Option(N.from.label, "_c", false, true));
      if (N.from && !N.from.custom) sel.value = N.from.id;
      sel.onchange = function () { var s = startById(sel.value); if (s) setFrom(s); };
      row.appendChild(lab); row.appendChild(sel); box.appendChild(row);
      var to = el("div", "hs-nrow"); to.appendChild(el("span", "hs-nl", "도착")); to.appendChild(el("strong", null, N.to ? destLabel(N.to) : "지도에서 호수를 눌러 고르세요")); box.appendChild(to);
      if (N.from && N.to) {
        if (!N.res || !N.res.ok) box.appendChild(el("div", "hs-nerr", "길을 찾지 못했어요. 현장 표지판을 따라 주세요."));
        else {
          var ol = el("ol", "hs-steps"), st = N.res.steps, nm = N.res.stairs;
          function add(txt, f) { var li = el("li"); if (f && f !== U.floor) { var b = el("button", "hs-lk", txt); b.type = "button"; b.onclick = function () { U.setFloor(f, true); }; li.appendChild(b); } else li.textContent = txt; ol.appendChild(li); }
          add(N.from.short + "(" + N.from.f + "층)에서 출발해요.", N.from.f);
          st.forEach(function (s, k) { if (k < st.length - 1) add(s.f + "층 복도를 따라 '" + nm[k] + "'으로 가서 " + st[k + 1].f + "층으로 " + (st[k + 1].f > s.f ? "올라가요" : "내려가요") + ".", s.f); });
          add(destLabel(N.to) + "에 도착해요. 지도의 주황 선을 따라가면 돼요.", st[st.length - 1].f);
          box.appendChild(ol);
          var fl = st.map(function (s) { return s.f; }); if (fl.indexOf(U.floor) < 0) { var b2 = el("button", "hs-btn", fl[0] + "층 길 보기"); b2.type = "button"; b2.onclick = function () { U.setFloor(fl[0], true); }; box.appendChild(b2); }
        }
      }
      var x = el("button", "hs-btn", "길 안내 끄기"); x.type = "button"; x.onclick = clear; box.appendChild(x);
      bar.appendChild(box);
    }
    function setFrom(s) { N.from = s; compute(); }
    function setTo(t) { N.to = t; if (!N.from) N.from = startById("main") || STARTS[0]; compute(); }
    function clear() { N.from = N.to = N.res = null; U.o.routeSteps = null; draw(); U.redraw(); }
    U.nav = { setFrom: setFrom, setTo: setTo, clear: clear, starts: STARTS, state: N, stats: function () { var r = router(); return r.stats(STARTS.filter(function (s) { return s.type === "gate" || s.type === "door"; }).map(function (s) { return { f: s.f, x: s.x, y: s.y }; })); } };
    // 호수 · 시설을 고르면 [여기로 길 안내] [여기서 출발]
    U.on("select", function (s) {
      if (!U.panelBox) return;
      var w = el("div", "hs-row");
      var b1 = el("button", "hs-btn hs-go", "여기로 길 안내"); b1.type = "button";
      var b2 = el("button", "hs-btn", "여기서 출발"); b2.type = "button";
      if (s.type === "booth") {
        var bt = U.data[s.f].booths[s.i];
        b1.onclick = function () { setTo({ f: s.f, booth: s.i }); bar.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
        b2.onclick = function () { setFrom({ id: "_b", custom: true, f: s.f, x: bt[2] + bt[4] / 2, y: bt[3] + bt[5] / 2, label: s.f + "층 " + HSJ.label(bt[0]) + "호", short: HSJ.label(bt[0]) + "호" }); };
      } else {
        var m = U.data[s.f].facilities[s.i];
        b1.onclick = function () { setTo({ f: s.f, x: m[2], y: m[3], label: s.f + "층 " + m[1] }); bar.scrollIntoView({ block: "nearest", behavior: "smooth" }); };
        b2.onclick = function () { var st = startById(s.id); if (st) setFrom(st); };
      }
      w.appendChild(b1); w.appendChild(b2); U.panelBox.appendChild(w);
    });
  });
})(window);

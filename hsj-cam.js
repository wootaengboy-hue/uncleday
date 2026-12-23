/* 한시장 지도 카메라 · viewBox 하나만 바꿔요 (다시 그리지 않음)
   z = 확대 (1 = 지도 전체가 틀에 꼭 맞음 · 최대 10) · cx, cy = 보이는 가운데 (지도 좌표)
   틀 크기가 바뀌면(휴대폰 크게 보기 · 화면 돌리기) 같은 가운데 · 같은 확대로 다시 맞춰요.
   모든 움직임은 rAF + 시간 기준이라 기기가 느려도 길이가 같아요. */
(function (g) {
  "use strict";
  var ZMIN = 1, ZMAX = 10;
  function reduced() { return !!(g.matchMedia && g.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function ease(t) { return t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2; }
  function create(svg, frame, bounds) {
    var C = { z: 1, cx: 0, cy: 0, W: 1, H: 1, b: bounds, anim: null, L: { change: [], settle: [], user: [] }, st: null, fixed: false };
    function fire(k, a) { C.L[k].forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }
    C.on = function (k, f) { C.L[k].push(f); };
    function measure() { var r = frame.getBoundingClientRect(); C.W = Math.max(1, svg.clientWidth || r.width); C.H = Math.max(1, svg.clientHeight || r.height * 0.9); }
    // 지도 전체가 틀에 꼭 맞는 폭 (z=1)
    function bw0() { var asp = C.W / C.H; return Math.max(C.b.w, C.b.h * asp); }
    C.vbw = function (z) { return bw0() / (z == null ? C.z : z); };
    C.vbh = function (z) { return C.vbw(z) * C.H / C.W; };
    C.ppu = function (z) { return C.W / C.vbw(z); };
    function clampXY(z, cx, cy) {
      var w = C.vbw(z), h = C.vbh(z), b = C.b;
      cx = w >= b.w ? b.x + b.w / 2 : Math.max(b.x + w / 2, Math.min(b.x + b.w - w / 2, cx));
      cy = h >= b.h ? b.y + b.h / 2 : Math.max(b.y + h / 2, Math.min(b.y + b.h - h / 2, cy));
      return [cx, cy];
    }
    function apply(z, cx, cy, quiet) {
      z = Math.max(ZMIN, Math.min(ZMAX, z)); var c = clampXY(z, cx, cy);
      C.z = z; C.cx = c[0]; C.cy = c[1];
      var w = C.vbw(), h = C.vbh();
      svg.setAttribute("viewBox", (C.cx - w / 2).toFixed(2) + " " + (C.cy - h / 2).toFixed(2) + " " + w.toFixed(2) + " " + h.toFixed(2));
      if (!quiet) { fire("change", C); settleSoon(); }
    }
    var tm = null;
    function settleSoon() { clearTimeout(tm); tm = setTimeout(function () { if (!C.anim) fire("settle", C); else settleSoon(); }, 140); }
    C.set = function (z, cx, cy) { C.stop(); apply(z, cx, cy); };
    C.stop = function () { if (C.anim) { cancelAnimationFrame(C.anim.raf); C.anim = null; } };
    C.home = function (ms) { C.flyTo({ z: 1, cx: C.b.x + C.b.w / 2, cy: C.b.y + C.b.h / 2 }, ms); };
    // 부드럽게 이동 (확대는 로그 비율로 섞어요)
    C.flyTo = function (t, ms, done) {
      C.stop(); var z1 = Math.max(ZMIN, Math.min(ZMAX, t.z == null ? C.z : t.z)), c1 = clampXY(z1, t.cx == null ? C.cx : t.cx, t.cy == null ? C.cy : t.cy);
      if (ms == null) ms = 450;
      if (!ms || reduced()) { apply(z1, c1[0], c1[1]); if (done) done(); return; }
      var z0 = C.z, x0 = C.cx, y0 = C.cy, t0 = null, a = C.anim = { raf: 0 };
      function step(now) {
        if (C.anim !== a) return; if (t0 == null) t0 = now;
        var k = Math.min(1, (now - t0) / ms), e = ease(k);
        // 확대가 달라지면 가운데도 같은 비율로 가요 (화면 한가운데가 목표에 닿도록)
        var z = Math.exp(Math.log(z0) + (Math.log(z1) - Math.log(z0)) * e);
        apply(z, x0 + (c1[0] - x0) * e, y0 + (c1[1] - y0) * e);
        if (k < 1) a.raf = requestAnimationFrame(step); else { C.anim = null; if (done) done(); settleSoon(); }
      }
      a.raf = requestAnimationFrame(step);
    };
    // 점 (px 좌표) 아래의 지도 좌표를 그대로 두고 확대
    C.toSvg = function (clientX, clientY) {
      var m = svg.getScreenCTM(); if (!m) return [C.cx, C.cy];
      var p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse()); return [p.x, p.y];
    };
    C.toScreen = function (x, y) {
      var m = svg.getScreenCTM(); if (!m) return [0, 0];
      var p = new DOMPoint(x, y).matrixTransform(m); return [p.x, p.y];
    };
    C.zoomAt = function (z, clientX, clientY, quiet) {
      z = Math.max(ZMIN, Math.min(ZMAX, z)); var p = C.toSvg(clientX, clientY), r = svg.getBoundingClientRect();
      var ppu1 = C.ppu(z), cx = p[0] - (clientX - r.left - r.width / 2) / ppu1, cy = p[1] - (clientY - r.top - r.height / 2) / ppu1;
      apply(z, cx, cy, quiet);
    };
    C.panBy = function (dxPx, dyPx) { var p = C.ppu(); apply(C.z, C.cx - dxPx / p, C.cy - dyPx / p); };
    // 점들이 모두 들어오게 (여백 pad px)
    C.fitTo = function (pts, pad, maxZ) {
      pad = pad == null ? 28 : pad;
      var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
      var w = Math.max(1, x1 - x0), h = Math.max(1, y1 - y0), asp = C.W / C.H;
      var need = Math.max(w / Math.max(.2, 1 - 2 * pad / C.W), h * asp / Math.max(.2, 1 - 2 * pad / C.H));
      return { z: Math.max(ZMIN, Math.min(maxZ || ZMAX, bw0() / need)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 };
    };
    C.setBounds = function (b) { C.b = b; C.resize(); };
    C.resize = function () { var keep = { z: C.z, cx: C.cx, cy: C.cy }; measure(); apply(keep.z, keep.cx, keep.cy); };
    measure(); apply(1, C.b.x + C.b.w / 2, C.b.y + C.b.h / 2, true);
    if (g.ResizeObserver) { var ro = new ResizeObserver(function () { C.resize(); }); ro.observe(svg); }
    else g.addEventListener("resize", C.resize);
    C.user = function () { C.stop(); fire("user", C); };
    return C;
  }
  g.HSJCAM = { create: create, reduced: reduced, ZMIN: ZMIN, ZMAX: ZMAX };
})(window);

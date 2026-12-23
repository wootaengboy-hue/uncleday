/* 한시장 지도 손동작 (Pointer Events · 카메라 U.cam 만 움직여요)
   휴대폰: 두 손가락 벌리기 = 확대(손가락 가운데 점이 그대로) · 확대한 뒤 한 손가락 끌기 = 이동 · 두 번 톡 = 한 단계 확대(이미 확대돼 있으면 처음으로)
          확대 전 한 손가락 위아래 쓸기는 그대로 페이지 스크롤 (touch-action: pan-y · 확대한 뒤에는 none)
          두 손가락 비틀기 = 지도 돌리기(자유 회전 · 손을 떼면 가까운 45° 로 맞춰요) · 벌리기와 비틀기는 먼저 시작된 쪽 하나만 (섞이지 않아요)
   PC: 끌기 = 이동 · Ctrl(⌘)+스크롤 · 터치패드 두 손가락 벌리기 = 확대 · 그냥 스크롤 = 페이지 스크롤(안내 글) · 두 번 클릭 = 확대
   키보드: 지도에 포커스가 있을 때 + − 확대 · 방향키 이동 · 0 처음으로 · Q E 90° 돌리기
   페이지 확대(핀치)는 막지 않아요 — 지도 틀 안에서만 지도가 움직여요. */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, cam = U.cam, frame = U.frame, svg = U.svg;
    var P = new Map(), pinch = null, drag = false, start = null, lastX = 0, lastY = 0, tap = { t: 0, x: 0, y: 0 }, wheelHintAt = 0;
    function skip(t) { return !!(t.closest && t.closest(".hs-tools,.hs-fullbtn,.hs-edge,button,a,input")); }
    function refresh() { frame.style.touchAction = (U.full || cam.z > 1.03) ? "none" : "pan-y"; }
    function zoomTo(z, cx, cy, ms) {   // (cx, cy) 화면 좌표 아래의 지도 점을 그대로 두고 확대 · 애니메이션
      z = Math.max(HSJCAM.ZMIN, Math.min(HSJCAM.ZMAX, z)); var p = cam.toSvg(cx, cy), r = svg.getBoundingClientRect(), ppu1 = cam.ppu(z);
      cam.flyTo({ z: z, cx: p[0] - (cx - r.left - r.width / 2) / ppu1, cy: p[1] - (cy - r.top - r.height / 2) / ppu1 }, ms == null ? 300 : ms);
    }
    function two() { var a = []; P.forEach(function (v) { if (a.length < 2) a.push(v); }); return a; }
    function beginPinch() {
      var a = two(), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
      var an = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x) * 180 / Math.PI;
      pinch = { d0: Math.max(8, Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y)), z0: cam.z, anchor: cam.toSvg(mx, my), last: an, acc: 0, mode: "", rot0: U.rotUnwrapped ? U.rotUnwrapped() : 0 };
      cam.user(); drag = true;
    }
    frame.addEventListener("pointerdown", function (e) {
      if (skip(e.target)) return; if (e.pointerType === "mouse" && e.button !== 0) return;
      cam.stop(); P.set(e.pointerId, { x: e.clientX, y: e.clientY }); start = { x: e.clientX, y: e.clientY }; lastX = e.clientX; lastY = e.clientY;
      if (P.size === 2) beginPinch();
    });
    frame.addEventListener("pointermove", function (e) {
      var q = P.get(e.pointerId); if (!q) return; q.x = e.clientX; q.y = e.clientY;
      if (pinch && P.size >= 2) {
        var a = two(), d = Math.hypot(a[0].x - a[1].x, a[0].y - a[1].y), mx = (a[0].x + a[1].x) / 2, my = (a[0].y + a[1].y) / 2;
        // 두 손가락 사이 각도의 변화(한 바퀴 넘어가도 이어서 더해요) · 벌리기 / 비틀기 중 먼저 기준을 넘은 쪽 하나로 정해요
        var ang = Math.atan2(a[1].y - a[0].y, a[1].x - a[0].x) * 180 / Math.PI, dd = ang - pinch.last; dd = ((dd + 540) % 360) - 180; pinch.acc += dd; pinch.last = ang;
        if (!pinch.mode && U.rotLive) {
          var zr = Math.abs(Math.log(d / pinch.d0)) / 0.07, tr = Math.abs(pinch.acc) / 10;
          if (zr >= 1 || tr >= 1) pinch.mode = tr > zr ? "twist" : "zoom";
        }
        if (pinch.mode === "twist") { U.rotLive(pinch.rot0 + pinch.acc); e.preventDefault(); return; }
        if (U.rotLive && !pinch.mode) { e.preventDefault(); return; }
        var z = Math.max(HSJCAM.ZMIN, Math.min(HSJCAM.ZMAX, pinch.z0 * d / pinch.d0)), r = svg.getBoundingClientRect(), ppu1 = cam.ppu(z);
        cam.set(z, pinch.anchor[0] - (mx - r.left - r.width / 2) / ppu1, pinch.anchor[1] - (my - r.top - r.height / 2) / ppu1); refresh();
        e.preventDefault(); return;
      }
      if (P.size !== 1) return;
      if (!drag) {
        if (Math.hypot(e.clientX - start.x, e.clientY - start.y) < (e.pointerType === "mouse" ? 6 : 12)) return;   // 손가락은 누를 때 조금 미끄러져서 12px 까지는 '누르기'
        if (e.pointerType === "touch" && cam.z <= 1.03 && !U.full) return;   // 확대 전 한 손가락은 페이지 스크롤에 맡겨요
        drag = true; cam.user(); try { frame.setPointerCapture(e.pointerId); } catch (x) {}
        lastX = e.clientX; lastY = e.clientY; return;
      }
      cam.panBy(e.clientX - lastX, e.clientY - lastY); lastX = e.clientX; lastY = e.clientY; e.preventDefault();
    });
    function up(e) {
      var had = P.delete(e.pointerId); if (!had) return;
      if (pinch && P.size < 2) { if (pinch.mode === "twist" && U.rotSnap) U.rotSnap(); pinch = null; if (P.size === 1) { var r = P.values().next().value; lastX = r.x; lastY = r.y; start = { x: r.x, y: r.y }; drag = true; } }
      if (P.size === 0) {
        var was = drag; drag = false; pinch = null; refresh();
        if (was) { U.suppress = Date.now() + 320; return; }
        if (e.type === "pointercancel") return;
        var now = Date.now();
        if (now - tap.t < 330 && Math.hypot(e.clientX - tap.x, e.clientY - tap.y) < 32) { tap.t = 0; cam.user(); if (cam.z > 1.5) cam.home(320); else zoomTo(cam.z * 2.6, e.clientX, e.clientY); }
        else tap = { t: now, x: e.clientX, y: e.clientY };
      }
    }
    frame.addEventListener("pointerup", up); frame.addEventListener("pointercancel", up);
    frame.addEventListener("lostpointercapture", function (e) { if (P.has(e.pointerId) && !pinch) { /* 포인터를 놓친 경우 끝난 것으로 */ } });
    frame.addEventListener("wheel", function (e) {
      var dy = e.deltaY; if (e.deltaMode === 1) dy *= 16; else if (e.deltaMode === 2) dy *= 300;
      if (e.ctrlKey || e.metaKey || U.full) {   // Ctrl · ⌘ + 스크롤 · 터치패드 벌리기(브라우저가 ctrlKey 로 보냄)
        e.preventDefault(); cam.user(); dy = Math.max(-60, Math.min(60, dy));
        cam.zoomAt(cam.z * Math.exp(-dy * 0.012), e.clientX, e.clientY); refresh();
      } else if (dy && Date.now() - wheelHintAt > 4500) { wheelHintAt = Date.now(); U.toast("Ctrl 을 누르고 스크롤하면 확대돼요", 2600); }
    }, { passive: false });
    frame.addEventListener("keydown", function (e) {
      if ((e.key === "q" || e.key === "Q" || e.key === "e" || e.key === "E") && !e.ctrlKey && !e.metaKey && !e.altKey && !/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) { e.preventDefault(); U.rotateBy(/q/i.test(e.key) ? -90 : 90); return; }
      if (e.target !== frame) return; var k = e.key, w = cam.W, h = cam.H, used = true;
      if (k === "+" || k === "=") { cam.user(); cam.flyTo({ z: cam.z * 1.5 }, 220); }
      else if (k === "-" || k === "_") { cam.user(); cam.flyTo({ z: cam.z / 1.5 }, 220); }
      else if (k === "0" || k === "Home") { cam.user(); cam.home(300); }
      else if (k === "ArrowLeft") { cam.user(); cam.panBy(w * .15, 0); } else if (k === "ArrowRight") { cam.user(); cam.panBy(-w * .15, 0); }
      else if (k === "ArrowUp") { cam.user(); cam.panBy(0, h * .15); } else if (k === "ArrowDown") { cam.user(); cam.panBy(0, -h * .15); }
      else used = false;
      if (used) { e.preventDefault(); refresh(); }
    });
    cam.on("change", refresh); refresh();
    U.gest = { refresh: refresh, zoomTo: zoomTo };
    document.addEventListener("visibilitychange", function () { if (document.hidden && pinch && pinch.mode === "twist" && U.rotSnap) { U.rotSnap(); pinch = null; P.clear(); } });
    // 처음 한 번만 (이 방문 동안) 쓰는 법 안내
    try {
      if (!U.kiosk && !sessionStorage.getItem("hsj_hint")) {
        sessionStorage.setItem("hsj_hint", "1");
        var coarse = g.matchMedia && g.matchMedia("(pointer: coarse)").matches;
        setTimeout(function () { U.toast(coarse ? "두 손가락으로 벌려서 확대하고, 한 손가락으로 끌어서 옮겨요" : "Ctrl + 스크롤로 확대하고, 끌어서 옮겨요", 4800); }, 900);
      }
    } catch (e) {}
  });
})(window);

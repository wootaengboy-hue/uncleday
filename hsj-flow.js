/* 한시장 길 안내 화살표 (선 대신 › 화살표가 캐릭터 앞쪽 길을 따라 같이 가요)
   - 기준값은 하나: 캐릭터가 길을 따라간 거리(hsj-walk.js 의 A.d). 화살표는 그 값에서 계산만 해요 (따로 타이머 없음).
   - 화살표 12개를 처음에 한 번만 만들어 두고, 움직일 때는 transform · opacity 만 바꿔요 (새 DOM 없음).
   - 화살표 위치 · 방향은 '화면에 그려지는 길(투영한 꺾은선)' 기준이라 지도를 돌려도 맞아요 (회전이 바뀌면 다시 계산).
   - 크기 · 간격은 화면 픽셀 기준이라 확대해도 비슷해요. 색은 지금 길 안내 주황(#C45100)에 흰 테두리.
   - 숫자는 아래 FLOW 한 곳에 모았어요. */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, cam = U.cam, NS = "http://www.w3.org/2000/svg";
    /* ── 조절 숫자 (화면 픽셀 기준) ── */
    var FLOW = {
      maxArrows: 12,         // 한 번에 보이는 화살표 최대 개수
      walkCount: 7,          // 걷는 중: 캐릭터 앞쪽 화살표 개수
      walkGapPx: 26,         // 걷는 중: 캐릭터 → 첫 화살표 거리
      walkStepPx: 30,        // 걷는 중: 화살표 사이 간격 (앞쪽 구간 길이 = gap + (count-1) x step ≈ 206px)
      arrowPx: 11,           // 화살표 세로 크기 (테두리 포함하면 약 16px)
      pvStepPx: 64,          // 안내 시작 전: 화살표 사이 간격 (선처럼 안 읽히게 넓게)
      pvSpeedPx: 34,         // 안내 시작 전: 흐르는 속도 (px / 초)
      pvFadePx: 26,          // 안내 시작 전: 길 양 끝에서 옅어지는 구간
      turnNearPx: 80,        // 꺾이는 곳 이만큼 앞부터 화살표를 크게 · 방향 안내
      turnScale: 1.3,        // 꺾이기 직전 화살표 크기 배율
      turnMinDeg: 25,        // 이 각도 넘게 꺾여야 '꺾이는 곳'
      wave: 0.22             // 걸을 때 화살표가 흐르는 듯한 옅어짐 폭 (0 이면 끔)
    };
    // 꺾이는 곳 직전 안내 문구 (13개 언어 · 오른쪽 R · 왼쪽 L) · 언어는 페이지 lang (한시장 지도 화면은 한국어)
    var TURN_T = {
      ko: { R: "앞에서 오른쪽", L: "앞에서 왼쪽" }, en: { R: "Turn right ahead", L: "Turn left ahead" }, vi: { R: "Phía trước rẽ phải", L: "Phía trước rẽ trái" },
      ja: { R: "この先を右へ", L: "この先を左へ" }, zh: { R: "前方右转", L: "前方左转" }, "zh-TW": { R: "前方右轉", L: "前方左轉" },
      ru: { R: "Впереди направо", L: "Впереди налево" }, fr: { R: "Plus loin, à droite", L: "Plus loin, à gauche" }, de: { R: "Voraus rechts abbiegen", L: "Voraus links abbiegen" },
      es: { R: "Más adelante, a la derecha", L: "Más adelante, a la izquierda" }, hi: { R: "आगे दाएँ मुड़ें", L: "आगे बाएँ मुड़ें" },
      th: { R: "ข้างหน้าเลี้ยวขวา", L: "ข้างหน้าเลี้ยวซ้าย" }, id: { R: "Di depan belok kanan", L: "Di depan belok kiri" }
    };
    function turnText(side) {
      var l = String(document.documentElement.lang || "ko"), k = /^zh-(tw|hk|hant)/i.test(l) ? "zh-TW" : l.slice(0, 2).toLowerCase();
      return (TURN_T[k] || TURN_T.ko)[side];
    }
    var lastTurn = "";
    function setTurn(t) { if (t === lastTurn) return; lastTurn = t; if (U.nav && U.nav.setTurn) U.nav.setTurn(t); }
    function reduced() { return HSJCAM.reduced(); }
    function svgEl(t, a) { var n = document.createElementNS(NS, t); for (var k in a) n.setAttribute(k, a[k]); return n; }

    /* ── 화살표 12개 (처음 한 번) ── */
    var grp = svgEl("g", { id: "hsFlow", "class": "hs-flow", "aria-hidden": "true", style: "display:none" }), arrows = [], i;
    var H = FLOW.arrowPx / 2;
    for (i = 0; i < FLOW.maxArrows; i++) {
      var a = svgEl("g", { "class": "hs-ar", style: "display:none" });
      var d = "M" + (-H * .62).toFixed(2) + " " + (-H).toFixed(2) + "L" + (H * .62).toFixed(2) + " 0L" + (-H * .62).toFixed(2) + " " + H.toFixed(2);
      a.appendChild(svgEl("path", { d: d, "class": "hs-ar-c" })); a.appendChild(svgEl("path", { d: d, "class": "hs-ar-o" }));
      grp.appendChild(a); arrows.push({ e: a, on: false });
    }
    U.dyn.insertBefore(grp, U.dyn.firstChild);

    /* ── 길 모양 (화면 좌표) · 회전이 바뀌면 다시 계산 ── */
    var cache = null;
    function proj(seg) {
      var rk = HSJ.rot();
      if (cache && cache.seg === seg && cache.rk === rk) return cache;
      var D = U.data[seg.f], pts = seg.pts.map(function (p, ix) { return HSJ.P(D, p[0], p[1], HSJ.ZH + 2 + (seg.z ? seg.z[ix] : 0)); }), pcum = [0], len = 0, k;
      for (k = 1; k < pts.length; k++) { len += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); pcum.push(len); }
      // 꺾이는 곳: 평면 좌표에서 들어오는 방향 → 나가는 방향 (회전과 상관없이 같은 왼쪽 · 오른쪽)
      var corn = [];
      for (k = 1; k < seg.pts.length - 1; k++) {
        var a = seg.pts[k - 1], b = seg.pts[k], c = seg.pts[k + 1], ux = b[0] - a[0], uy = b[1] - a[1], vx = c[0] - b[0], vy = c[1] - b[1];
        if (!(Math.hypot(ux, uy) > .01 && Math.hypot(vx, vy) > .01)) continue;
        var ang = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180 / Math.PI;   // 평면(y 아래쪽) 기준 + = 오른쪽
        if (Math.abs(ang) >= FLOW.turnMinDeg) corn.push({ s: pcum[k], side: ang > 0 ? "R" : "L", deg: ang });
      }
      cache = { seg: seg, rk: rk, pts: pts, pcum: pcum, len: len, corn: corn };
      return cache;
    }
    // 걸은 평면 거리 d → 화면 길이 s
    function sOf(pr, d) {
      var c = pr.seg.cum, k = 1; if (c.length < 2) return 0;
      while (k < c.length - 1 && c[k] < d) k++;
      var span = (c[k] - c[k - 1]) || 1, t = Math.max(0, Math.min(1, (d - c[k - 1]) / span));
      return pr.pcum[k - 1] + (pr.pcum[k] - pr.pcum[k - 1]) * t;
    }
    var _cur = 1;
    function pos(pr, s, out) {   // 화면 길이 s 의 위치 · 방향(도)
      var pc = pr.pcum, k = Math.min(Math.max(_cur, 1), pc.length - 1);
      if (s < pc[k - 1]) k = 1;
      while (k < pc.length - 1 && pc[k] < s) k++;
      _cur = k;
      var p0 = pr.pts[k - 1], p1 = pr.pts[k], span = (pc[k] - pc[k - 1]) || 1, t = Math.max(0, Math.min(1, (s - pc[k - 1]) / span));
      out.x = p0[0] + (p1[0] - p0[0]) * t; out.y = p0[1] + (p1[1] - p0[1]) * t; out.a = Math.atan2(p1[1] - p0[1], p1[0] - p0[0]) * 180 / Math.PI;
      return out;
    }
    var tmp = { x: 0, y: 0, a: 0 };
    function place(k, x, y, ang, scale, op) {
      var q = arrows[k], ppu = cam.ppu();
      if (!q.on) { q.on = true; q.e.style.display = ""; }
      q.e.setAttribute("transform", "translate(" + x.toFixed(2) + " " + y.toFixed(2) + ") rotate(" + ang.toFixed(1) + ") scale(" + (scale / ppu).toFixed(5) + ")");
      q.e.setAttribute("opacity", op.toFixed(2));
    }
    function hideFrom(k) { for (; k < arrows.length; k++) if (arrows[k].on) { arrows[k].on = false; arrows[k].e.style.display = "none"; } }
    function show(on) { grp.style.display = on ? "" : "none"; }

    /* ── 걷는 중: 캐릭터 앞쪽 구간만 ── */
    var W = { seg: null, d: 0, on: false };
    function nearCorner(pr, s, ppu) {   // s 보다 앞 · 화면 turnNearPx 안쪽의 첫 꺾임
      var lim = FLOW.turnNearPx / ppu;
      for (var k = 0; k < pr.corn.length; k++) { var c = pr.corn[k]; if (c.s >= s - 0.001 && c.s - s <= lim) return c; if (c.s > s + lim) break; }
      return null;
    }
    function walk(seg, d, now) {
      W.seg = seg; W.d = d; W.on = true;
      if (!seg || seg.f !== U.floor || !(seg.len > 0)) { hide(); return; }
      var pr = proj(seg), ppu = cam.ppu(), s0 = sOf(pr, d), stepU = FLOW.walkStepPx / ppu, gapU = FLOW.walkGapPx / ppu, n = Math.min(FLOW.walkCount, FLOW.maxArrows), k, cnt = 0;
      show(true);
      if (reduced()) s0 = Math.floor(s0 / stepU) * stepU;   // 움직임 줄이기: 한 칸씩 바뀌어요
      var tt = (now || 0) / 1000, tc = nearCorner(pr, s0, ppu);
      setTurn(tc ? turnText(tc.side) : "");
      for (k = 0; k < n; k++) {
        var s = s0 + gapU + k * stepU; if (s > pr.len) break;
        pos(pr, s, tmp);
        var op = Math.max(0, 1 - k / (n - .5)), sc = 1;
        if (!reduced() && FLOW.wave) op *= 1 - FLOW.wave + FLOW.wave * (.5 + .5 * Math.sin(tt * 5 - k * .9));
        if (nearCorner(pr, s, ppu)) sc = FLOW.turnScale;   // 꺾이기 직전 화살표는 조금 크게
        place(k, tmp.x, tmp.y, tmp.a, sc, op); cnt++;
      }
      hideFrom(cnt);
    }
    function hide() { W.on = false; stopPv(); hideFrom(0); show(false); setTurn(""); grp.classList.remove("paused"); }
    function pause(on) { grp.classList.toggle("paused", !!on); }   // 일시정지 중에는 제자리에서 은은하게 깜빡 (CSS)

    /* ── 안내 시작 전: 길 전체를 화살표가 천천히 흘러가요 (선은 안 그려요) ── */
    var PV = { res: null, segs: null, raf: 0, seg: null };
    function wantPv() { return !!(U.o.routeSteps && U.nav && U.nav.state.res && U.nav.state.state === "idle" && !(U.walk && U.walk.playing())); }
    function pvSeg() {
      var res = U.nav.state.res; if (PV.res !== res) { PV.res = res; PV.segs = U.walk && U.walk.build ? U.walk.build(res).segs : []; }
      return PV.segs.filter(function (q) { return q.type === "walk" && q.f === U.floor && q.len > 0; })[0] || null;
    }
    function pvDraw(now) {
      var seg = pvSeg(); PV.seg = seg;
      if (!seg) { hideFrom(0); show(false); return; }
      var pr = proj(seg), ppu = cam.ppu(), L = pr.len * ppu;
      if (L < 12) { hideFrom(0); show(false); return; }
      var n = Math.max(1, Math.min(FLOW.maxArrows, Math.round(L / FLOW.pvStepPx))), stepU = pr.len / n, fadeU = FLOW.pvFadePx / ppu, k, ph;
      ph = reduced() ? stepU * .5 : (((now || 0) / 1000) * FLOW.pvSpeedPx / ppu) % stepU;
      show(true);
      for (k = 0; k < n; k++) {
        var sx = ph + k * stepU, op = Math.max(0, Math.min(1, sx / fadeU, (pr.len - sx) / fadeU));
        if (reduced()) op = Math.max(op, .85);
        pos(pr, sx, tmp); place(k, tmp.x, tmp.y, tmp.a, 1, op);
      }
      hideFrom(n);
    }
    function pvLoop(now) { if (!wantPv()) { stopPv(); return; } pvDraw(now); PV.raf = reduced() ? 0 : requestAnimationFrame(pvLoop); }
    function startPv() { if (PV.raf) return; if (reduced()) { pvDraw(0); return; } PV.raf = requestAnimationFrame(pvLoop); }
    function stopPv() { if (PV.raf) cancelAnimationFrame(PV.raf); PV.raf = 0; }
    function sync() {
      if (W.on) return;
      if (wantPv()) { stopPv(); if (reduced()) pvDraw(0); else startPv(); }
      else { stopPv(); hideFrom(0); show(false); }
    }
    U.on("redraw", sync); U.on("rotate", sync);
    cam.on("change", function () { if (!W.on && reduced() && wantPv()) pvDraw(0); });   // 움직임 줄이기: 돌리기 · 확대할 때만 다시 놓아요

    // 층이 바뀌면(계단을 오른 뒤 · 손님이 층 버튼을 눌렀을 때) 다른 층의 화살표는 바로 지워요
    U.on("floor", function () { if (W.on && W.seg && W.seg.f !== U.floor) hide(); });

    U.flow = {
      cfg: FLOW, walk: walk, hide: hide, sync: sync, pause: pause, turnText: turnText,
      state: function () { var r = []; arrows.forEach(function (q) { if (q.on) { r.push(q.e.getAttribute("transform")); } }); return { shown: r.length, tf: r }; }
    };
  });
})(window);

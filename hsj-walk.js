/* 한시장 길 안내 걷기 연출 (엉클데이 아저씨가 길을 걸어요)
   - 경로 계산은 hsj-route.js 가 한 것을 그대로 받아서, 호수 칸을 안 지나는 곧은 선으로 펴요(HSJR.clear).
   - 움직임은 rAF + 시간 기준 · 한 프레임에 바꾸는 것은 viewBox · 캐릭터 · 발자국뿐 (새 DOM 을 만들지 않아요).
   - 전체 길이는 4~12초 안쪽으로 맞춰요 (화면에 시간을 적지 않아요).
   - '움직임 줄이기' 설정이면 걷지 않고 길 · 도착 표시 · 단계 글만 보여 줘요. 탭이 가려지면 멈췄다가 이어가요.
   - 카메라 · 크기 숫자는 아래 CFG 한 곳에 모았어요. */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, cam = U.cam, NS = "http://www.w3.org/2000/svg", A = null, dynBuilt = false, D = {};
    var CFG = {
      speedPerSec: 190,      // 평면도 px / 초 (길이에 따라 minDur ~ maxDur 로 맞춰요)
      minDur: 4, maxDur: 12,
      overviewHold: 0.9,     // 출발 전 전체 보기 (초)
      followPpu: 3.4,        // 따라갈 때 화면 배율 (px / 지도 단위) · 호수 번호가 읽히는 크기
      followLerp: 6,         // 카메라가 캐릭터를 따라오는 빠르기
      arrivePpu: 4.6,        // 도착 때 목적지 확대 배율
      charScale: 0.8,        // 캐릭터 크기 (1 = 키 55px)
      stride: 26,            // 걸음 한 번의 길이 (평면도 px)
      shrink: 0.45, appear: 0.4,   // 계단(계단을 못 걷는 예외): 작아지기 · 나타나기 (초)
      stairHold: 0.12, stairSwap: 0.3,   // 계단 위에 서서 층 바꾸기: 서 있는 시간 · 바뀌는 시간 (초)
      bubbleMs: 2600, confetti: 12, foot: 10,
      redTick: 0.4           // 움직임 줄이기: 이 간격(초)마다 한 칸씩 건너뛰며 걸어요 (다리 움직임 · 발자국 · 부드러운 카메라 없음)
    };
    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
    function svgEl(t, attrs) { var n = document.createElementNS(NS, t); for (var k in attrs) n.setAttribute(k, attrs[k]); return n; }
    function P3(f, x, y, z) { return HSJ.P(U.data[f], x, y, z == null ? HSJ.ZH + 2 : z); }
    function reduced() { return HSJCAM.reduced(); }

    /* ── 길 펴기: 모서리를 돌아가는 계단식 길 → 호수 칸을 안 지나는 곧은 선 ── */
    function smooth(f, pts) {
      if (pts.length < 3) return pts.slice(); var R = U.nav.router(), out = [pts[0]], i = 0;
      while (i < pts.length - 1) { var j = pts.length - 1; while (j > i + 1 && !R.clear(f, pts[i][0], pts[i][1], pts[j][0], pts[j][1])) j--; out.push(pts[j]); i = j; }
      return out;
    }
    // L · T 모양 계단을 걷는 길 (1층 그림 · 올라가는 계단): 올라갈 때 = 아래 끝 → 맨 위 · 내려갈 때 = 맨 위 → 아래 끝
    //   z = 올라간 높이 ρ × STH (계단 경사를 따라 서서히) · 참(꺾이는 평평한 곳)까지 올라가 방향을 바꾼 뒤 이어서 올라가요
    //   refPt = 반대층(2층) 쪽 길의 점 → T 계단은 그 점에 가까운 쪽 줄로 이어져요
    function stairWalk(name, refPt, down) {
      var D = U.data[1], S = D && D.stairShapes, S2 = U.data[2] && U.data[2].stairShapes, k, best = null;
      if (!S || !name) return null;
      for (k = 0; k < S.length; k++) if (S[k].name === name) {
        var w = 0, bd = 1e9, s2 = S2 && S2.filter(function (x) { return x.name === name; })[0];
        if (s2 && refPt) s2.in2.forEach(function (p, q) { var d = Math.hypot(p[0] - refPt[0], p[1] - refPt[1]); if (d < bd) { bd = d; w = q; } });
        var sp = HSJ.stairPath(D, k, w), pts = sp.pts, z = sp.rho.map(function (r) { return r * HSJ.STH; });
        if (down) { pts = pts.slice().reverse(); z = z.slice().reverse(); }
        best = { pts: pts, z: z, bend: S[k].shape === "L" || S[k].shape === "T", shape: S[k].shape };
      }
      return best;
    }
    function build(res) {
      var segs = [], total = 0;
      res.steps.forEach(function (st, k) {
        var pts = smooth(st.f, st.pts), cum = [0], len = 0, zs = null, stairAt = 0, dirS = null, bend = false, atStart = false, atEnd = false;
        if (pts.length === 1) pts.push(pts[0].slice());
        var nxtName = k < res.steps.length - 1 ? res.stairs[k] : null, prvName = k > 0 ? res.stairs[k - 1] : null, nxtF = k < res.steps.length - 1 ? res.steps[k + 1].f : 0, prvF = k > 0 ? res.steps[k - 1].f : 0;
        var prvPts = k > 0 ? res.steps[k - 1].pts : null, nxtPts = k < res.steps.length - 1 ? res.steps[k + 1].pts : null;
        // 1층에서만 계단을 걸어요: 2층에서 내려왔으면 계단 맨 위에서 아래로(arr) · 2층으로 올라가면 이 길 끝에서 맨 위까지(dep)
        var arr = prvName && st.f === 1 ? stairWalk(prvName, prvPts && prvPts[prvPts.length - 1], true) : null, dep = nxtName && st.f === 1 ? stairWalk(nxtName, nxtPts && nxtPts[0], false) : null;
        var base = pts.length;
        if (arr) { zs = arr.z.concat(pts.map(function () { return 0; })); pts = arr.pts.concat(pts); dirS = { from: prvF, to: st.f, name: prvName }; bend = arr.bend; atStart = true; }
        else if (dep) { zs = pts.map(function () { return 0; }).concat(dep.z); for (var i0 = 1; i0 < pts.length; i0++) stairAt += Math.hypot(pts[i0][0] - pts[i0 - 1][0], pts[i0][1] - pts[i0 - 1][1]); pts = pts.concat(dep.pts); dirS = { from: st.f, to: nxtF, name: nxtName }; bend = dep.bend; atEnd = true; }
        for (var i = 1; i < pts.length; i++) { len += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]); cum.push(len); }
        segs.push({ type: "walk", f: st.f, pts: pts, cum: cum, len: len, step: k, z: zs, bend: bend, stairAt: stairAt, sDir: dirS, stairStart: atStart, stairEnd: atEnd }); total += len;
        if (k < res.steps.length - 1) segs.push({ type: "stair", from: st.f, to: res.steps[k + 1].f, name: res.stairs[k], step: k + 1, keep: false });
      });
      // 계단을 걸은 쪽이 있는 층 바꿈은 '서 있는 채로' 짧게 바꿔요 (작아지거나 가라앉지 않음)
      segs.forEach(function (sg, q) { if (sg.type === "stair") { var pv = segs[q - 1], nx = segs[q + 1]; sg.keep = !!((pv && pv.stairEnd) || (nx && nx.stairStart)); } });
      return { segs: segs, total: total };
    }
    // 지도에 그려 둔 길(점선)도 계단을 따라 이어지게: 한 층 길 앞 · 뒤에 붙일 계단 점들 [{pre:[[x,y]..], preZ:[..], post:[..], postZ:[..]}]
    function routeExtra(res, k) {
      var st = res.steps[k], o = { pre: [], preZ: [], post: [], postZ: [] };
      if (!st || st.f !== 1) return o;
      var nm = k < res.steps.length - 1 ? res.stairs[k] : null, pm = k > 0 ? res.stairs[k - 1] : null;
      var a = pm ? stairWalk(pm, res.steps[k - 1].pts[res.steps[k - 1].pts.length - 1], true) : null, d = nm ? stairWalk(nm, res.steps[k + 1].pts[0], false) : null;
      if (a) { o.pre = a.pts; o.preZ = a.z; } if (d) { o.post = d.pts; o.postZ = d.z; }
      return o;
    }
    function at(seg, d) {
      var c = seg.cum, i = 1; while (i < c.length - 1 && c[i] < d) i++;
      var a = seg.pts[i - 1], b = seg.pts[i], span = (c[i] - c[i - 1]) || 1, t = Math.max(0, Math.min(1, (d - c[i - 1]) / span));
      return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, b[0] - a[0], b[1] - a[1], seg.z ? seg.z[i - 1] + (seg.z[i] - seg.z[i - 1]) * t : 0];
    }

    /* ── 캐릭터 · 연출 부품 (처음 쓸 때 한 번만 만들어요) ── */
    function put(e, ax, ay, s) {   // 화면 크기가 고정인 묶음 놓기 (확대해도 같은 크기)
      e.setAttribute("data-ax", ax.toFixed(1)); e.setAttribute("data-ay", ay.toFixed(1)); e.setAttribute("data-s", s.toFixed(3));
      e.setAttribute("transform", "translate(" + ax.toFixed(1) + " " + ay.toFixed(1) + ") scale(" + (s / cam.ppu()).toFixed(4) + ")");
    }
    function buildDyn() {
      if (dynBuilt) return; dynBuilt = true; var dyn = U.dyn;
      D.foot = []; for (var i = 0; i < CFG.foot; i++) { var f = svgEl("g", { "class": "hs-px hs-foot", "data-ax": 0, "data-ay": 0, "data-s": 1, "data-c": 0, style: "display:none" }); f.innerHTML = '<ellipse rx="4.2" ry="2.1" fill="#0E2843" opacity=".28"/>'; dyn.appendChild(f); D.foot.push({ e: f, t: -9 }); }
      D.destb = svgEl("polygon", { "class": "hs-destb", style: "display:none" }); dyn.appendChild(D.destb);
      var c = svgEl("g", { "class": "hs-px hs-char", "data-ax": 0, "data-ay": 0, "data-s": CFG.charScale, "data-c": 0, style: "display:none", "aria-hidden": "true" });
      c.innerHTML = '<ellipse cx="0" cy="0" rx="11" ry="4" fill="#0E2843" opacity=".25"/>' +
        '<g class="cb"><g class="lgL"><line x1="-4" y1="-15" x2="-4" y2="-2" stroke="#0E2843" stroke-width="5" stroke-linecap="round"/></g><g class="lgR"><line x1="4" y1="-15" x2="4" y2="-2" stroke="#0E2843" stroke-width="5" stroke-linecap="round"/></g>' +
        '<g class="bob"><g class="arL"><line x1="-9" y1="-29" x2="-12" y2="-17" stroke="#D95700" stroke-width="4.6" stroke-linecap="round"/></g><g class="arR"><line x1="9" y1="-29" x2="12" y2="-17" stroke="#D95700" stroke-width="4.6" stroke-linecap="round"/></g>' +
        '<rect x="-9.5" y="-34" width="19" height="21" rx="7.5" fill="var(--orange-btn, #F06000)" stroke="#fff" stroke-width="1.6"/></g></g>' +
        '<g class="hd"><clipPath id="hsHeadClip"><circle cx="0" cy="-44" r="12"/></clipPath><circle cx="0" cy="-44" r="13.6" fill="#fff"/><circle cx="0" cy="-44" r="12" fill="#FFF8E8"/><image href="/images/story-faces.webp" x="-36.5" y="-57.6" width="115.8" height="46.96" clip-path="url(#hsHeadClip)"/></g>';
      dyn.appendChild(c); D.ch = c; D.cb = c.querySelector(".cb"); D.bob = c.querySelector(".bob"); D.hd = c.querySelector(".hd");
      D.lgL = c.querySelector(".lgL"); D.lgR = c.querySelector(".lgR"); D.arL = c.querySelector(".arL"); D.arR = c.querySelector(".arR");
      D.bub = svgEl("g", { "class": "hs-px hs-bub", "data-ax": 0, "data-ay": 0, "data-s": 1, "data-c": 0, style: "display:none" }); dyn.appendChild(D.bub);
      D.cf = svgEl("g", { "class": "hs-px hs-cf", "data-ax": 0, "data-ay": 0, "data-s": 1, "data-c": 0, style: "display:none" });
      D.conf = []; var cols = ["#F06000", "#116241", "#0E2843", "#E6B230", "#E5533D"];
      for (var k = 0; k < CFG.confetti; k++) { var p = svgEl("circle", { r: 3, fill: cols[k % cols.length] }); D.cf.appendChild(p); D.conf.push({ e: p, vx: 0, vy: 0 }); }
      dyn.appendChild(D.cf);
      D.edge = document.getElementById("hsEdge");
    }
    function rot(e, a, px, py) { e.setAttribute("transform", "rotate(" + a.toFixed(1) + " " + px + " " + py + ")"); }
    function pose(dist, dir, moving, scale) {
      var ph = dist / CFG.stride * Math.PI, sn = moving ? Math.sin(ph) : 0;
      rot(D.lgL, sn * 30, -4, -15); rot(D.lgR, -sn * 30, 4, -15); rot(D.arL, -sn * 24, -9, -29); rot(D.arR, sn * 24, 9, -29);
      D.bob.setAttribute("transform", "translate(0 " + (-Math.abs(sn) * 2.2).toFixed(2) + ")");
      D.hd.setAttribute("transform", "translate(0 " + (-Math.abs(sn) * 2.2).toFixed(2) + ")");
      D.cb.setAttribute("transform", "scale(" + dir + " 1)");
    }

    /* ── 진행 ── */
    function ppuNow() { return cam.ppu(); }
    function followZ() { return Math.max(1.4, Math.min(8, CFG.followPpu / cam.ppu(1))); }
    function setStep(k) { if (A.stepIdx !== k) { A.stepIdx = k; U.nav.setStep(k); } }
    function showChar(f, x, y, dir, scale, zo) {
      var p = P3(f, x, y, HSJ.ZH + 2 + (zo || 0)); D.ch.style.display = ""; put(D.ch, p[0], p[1], CFG.charScale * scale); A.pos = [f, x, y, p[0], p[1]]; A.scale = scale; A.z = zo || 0;
      if (dir) A.dir = dir;
    }
    function dropFoot(f, x, y, now, zo) {
      var q = D.foot[A.fi = ((A.fi || 0) + 1) % D.foot.length], p = P3(f, x, y, HSJ.ZH + 1 + (zo || 0));
      q.t = now; q.e.style.display = ""; put(q.e, p[0], p[1], 1);
    }
    function fitView(f, dest) {
      var seg = A.segs.filter(function (s) { return s.type === "walk" && s.f === f; })[0]; if (!seg) return;
      var pts = seg.pts.map(function (p) { return P3(f, p[0], p[1], 3); }); if (dest) pts.push(P3(dest.f, dest.x, dest.y, 3));
      cam.flyTo(cam.fitTo(pts, 34, 6), 500);
    }
    function destPlace() { return A.to; }
    // 도착 말풍선 · 도착 칸 표시를 지금 회전에 맞게 놓아요 (도착할 때 · 지도를 돌렸을 때)
    function placeDest() {
      var t = A.to, f = t.f, bpos = P3(f, t.x, t.y, 3);
      if (t.k === "booth") { var b = U.data[f].booths[t.i]; bpos = HSJ.P(U.data[f], b[2] + b[4] / 2, b[3] + b[5] / 2, HSJ.ZH + 2); }
      put(D.bub, bpos[0], bpos[1], 1.05); A.bpos = bpos;
      if (t.k === "booth") {
        var b2 = U.data[f].booths[t.i], pp = [HSJ.P(U.data[f], b2[2], b2[3], HSJ.ZH + 1.5), HSJ.P(U.data[f], b2[2] + b2[4], b2[3], HSJ.ZH + 1.5), HSJ.P(U.data[f], b2[2] + b2[4], b2[3] + b2[5], HSJ.ZH + 1.5), HSJ.P(U.data[f], b2[2], b2[3] + b2[5], HSJ.ZH + 1.5)];
        D.destb.setAttribute("points", pp.map(function (q) { return q[0].toFixed(1) + "," + q[1].toFixed(1); }).join(" "));
      }
    }
    function arrive() {
      A.phase = "arrive"; A.at = 0; setStep(A.stepCount - 1); if (U.flow) U.flow.hide();
      var t = A.to, f = t.f, c = P3(f, t.x, t.y, 3);
      D.bub.innerHTML = HSJ.bubble(t.short + " 도착!"); D.bub.style.display = ""; if (t.k === "booth") D.destb.style.display = "";
      placeDest(); var bpos = A.bpos;
      var z = Math.min(HSJCAM.ZMAX, Math.max(2, CFG.arrivePpu / cam.ppu(1)));
      cam.flyTo({ z: z, cx: c[0], cy: c[1] }, 650);
      if (!reduced() && !A.instant) {
        D.cf.style.display = ""; put(D.cf, bpos[0], bpos[1], 1);
        D.conf.forEach(function (p, k) { var a = -Math.PI / 2 + (k / D.conf.length - .5) * 2.6 + (Math.random() - .5) * .3, v = 70 + Math.random() * 60; p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v - 30; p.e.setAttribute("cx", 0); p.e.setAttribute("cy", -24); p.x = 0; p.y = -24; });
      }
    }
    function done() {
      A.phase = "done"; if (U.nav) U.nav.walkState("done");
      if (U.kiosk && U.kioskReset) A.kt = setTimeout(function () { if (A && A.phase === "done") U.kioskReset(); }, 9000);
    }
    function edgeArrow() {
      if (!D.edge || !A || !A.follow || A.phase === "overview" || A.phase === "done" || A.to.f !== U.floor) { if (D.edge) D.edge.hidden = true; return; }
      var f = U.frame.getBoundingClientRect(), t = A.to, c = P3(t.f, t.x, t.y, 3), s = cam.toScreen(c[0], c[1]), x = s[0] - f.left, y = s[1] - f.top, mx = 26, mt = 54, mb = 66;   // 위 안내 글 · 아래 조작 줄을 피해서
      if (x >= mx && x <= f.width - mx && y >= mt && y <= f.height - mb) { D.edge.hidden = true; return; }
      var cx = f.width / 2, cy = (mt + f.height - mb) / 2, hx = f.width / 2 - mx, hy = (f.height - mb - mt) / 2, dx = x - cx, dy = y - cy, k = Math.min(hx / (Math.abs(dx) || 1), hy / (Math.abs(dy) || 1));
      D.edge.hidden = false; D.edge.style.transform = "translate(" + (cx + dx * k).toFixed(0) + "px," + (cy + dy * k).toFixed(0) + "px) rotate(" + (Math.atan2(dy, dx) * 180 / Math.PI).toFixed(0) + "deg)";
    }
    function update(dt, now) {
      A.t += dt;
      var real = A.realDt;
      if (A.phase === "overview") { if (U.flow) U.flow.walk(A.segs[0], 0, now); if (A.t >= CFG.overviewHold) { A.phase = "walk"; A.t = 0; cam.stop(); } return; }
      if (A.phase === "walk") {
        var seg = A.segs[A.i], stepped = true, adv = A.speed * A.mult * dt;
        if (reduced()) { A.rt = (A.rt || 0) + dt; stepped = false; adv = 0; if (A.rt >= CFG.redTick) { A.rt = 0; stepped = true; adv = A.speed * A.mult * CFG.redTick; } }
        A.d += adv;
        if (A.d >= seg.len) A.d = seg.len;
        var p = at(seg, A.d), sh = p[2] - p[3], dirx = Math.abs(sh) < 0.01 ? A.dir : (sh >= 0 ? 1 : -1);   // 화면 가로 방향 = (dx - dy)
        showChar(seg.f, p[0], p[1], dirx, 1, p[4]); A.walked += adv;
        if (seg.bend && !seg.bt && A.d >= seg.stairAt) { seg.bt = 1; U.toast(U.stairText(seg.sDir.from, seg.sDir.to, seg.sDir.name), 2800); }   // L · T 계단: 계단에 들어서면 '중간에서 꺾어져요'까지 알려요
        if (!reduced()) {
          pose(A.walked, A.dir, true, 1);
          if (A.walked - A.lastFoot > CFG.stride * .55) { A.lastFoot = A.walked; dropFoot(seg.f, p[0], p[1], now, p[4]); }
        }
        if (A.follow && reduced()) { if (stepped) { var c0 = P3(seg.f, p[0], p[1], 3); cam.set(followZ(), c0[0], c0[1]); } }
        else if (A.follow) {
          var c = P3(seg.f, p[0], p[1], 3), k = 1 - Math.exp(-CFG.followLerp * dt), zt = followZ();
          cam.set(cam.z + (zt - cam.z) * k * .7, cam.cx + (c[0] - cam.cx) * k, cam.cy + (c[1] - cam.cy) * k);
        }
        if (U.flow) { U.flow.pause(A.paused); U.flow.walk(seg, A.d, now); }   // 화살표는 걸은 거리 A.d 하나로만 움직여요
        if (A.d >= seg.len) {
          if (U.flow) U.flow.hide();
          if (A.i < A.segs.length - 1) { A.i++; A.phase = "stair"; A.st = 0; A.sw = false; A.jumped = false; var s2 = A.segs[A.i]; setStep(s2.step); var pw = A.segs[A.i - 1], nw = A.segs[A.i + 1]; if (!(pw && pw.bend && pw.stairEnd) && !(nw && nw.bend && nw.stairStart)) U.toast(U.stairText(s2.from, s2.to, s2.name), 2200); pose(0, A.dir, false, 1); }
          else { pose(0, A.dir, false, 1); arrive(); }
        }
        return;
      }
      if (A.phase === "stair" || A.phase === "appear") {
        A.st += real;   // 계단은 배속과 상관없이 같은 시간 (층 바뀌는 깜빡임 시간이 고정이라서)
        var s = A.segs[A.i];
        if (A.phase === "stair" && s.keep) {   // 계단 맨 위(또는 아래)에 서 있는 채로 짧게 층 바꾸기
          if (!A.sw && A.st >= CFG.stairHold) { A.sw = true; D.foot.forEach(function (q) { q.t = -9; q.e.style.display = "none"; }); U.fadeFloor(s.to, true); }
          if (A.st >= CFG.stairHold + CFG.stairSwap) {
            A.i++; var nk = A.segs[A.i]; A.d = 0; A.phase = "walk"; A.t = 0; var qk = nk.pts[0], ck = P3(nk.f, qk[0], qk[1], 3);
            cam.set(A.follow ? followZ() : cam.z, ck[0], ck[1]); showChar(nk.f, qk[0], qk[1], A.dir, 1, nk.z ? nk.z[0] : 0); pose(0, A.dir, false, 1);
          }
          return;
        }
        if (A.phase === "stair") {
          var sc = Math.max(0, 1 - A.st / CFG.shrink), pwk = A.segs[A.i - 1], sk = s.to < s.from && !(pwk && pwk.z) ? 9 * Math.min(1, A.st / CFG.shrink) : 0; put(D.ch, A.pos[3], A.pos[4] + sk, CFG.charScale * sc);   // 내려갈 때는 구멍 깊이(9)만큼 가라앉으면서 작아져요
          if (!A.sw && A.st >= CFG.shrink) { A.sw = true; D.foot.forEach(function (q) { q.t = -9; q.e.style.display = "none"; }); U.fadeFloor(s.to, true); }
          if (A.st >= CFG.shrink + .3) {
            A.i++; var nx = A.segs[A.i]; A.d = 0; A.phase = "appear"; A.st = 0; var q = nx.pts[0], c2 = P3(nx.f, q[0], q[1], 3);
            cam.set(A.follow ? followZ() : cam.z, c2[0], c2[1]); showChar(nx.f, q[0], q[1], A.dir, 0.01, nx.z ? nx.z[0] : 0);
          }
        } else {
          var gs = Math.min(1, A.st / CFG.appear), nx2 = A.segs[A.i], q2 = nx2.pts[0]; showChar(nx2.f, q2[0], q2[1], A.dir, gs, nx2.z ? nx2.z[0] : 0);
          if (U.flow) U.flow.walk(nx2, 0, now);
          if (gs >= 1) { A.phase = "walk"; A.t = 0; }
        }
        return;
      }
      if (A.phase === "arrive") {
        A.at += real; var t = A.at;
        if (!D.destb.style.display) { var bo = t < .9 ? -Math.abs(Math.sin(t * Math.PI * 3)) * 4 * (1 - t / .9) : 0; D.destb.setAttribute("transform", "translate(0 " + (bo * 1.8 / cam.ppu()).toFixed(3) + ")"); }
        if (D.cf.style.display === "") {
          var pp = A.at; D.conf.forEach(function (p) { p.x += p.vx * real; p.vy += 160 * real; p.y += p.vy * real; p.vx *= .985; p.e.setAttribute("cx", p.x.toFixed(1)); p.e.setAttribute("cy", p.y.toFixed(1)); p.e.setAttribute("opacity", Math.max(0, 1 - pp / 1.1).toFixed(2)); });
          if (pp > 1.15) D.cf.style.display = "none";
        }
        if (t > CFG.bubbleMs / 1000 && D.cf.style.display === "none") done();
      }
    }
    function loop(now) {
      if (!A) return;
      var raw = A.last ? (now - A.last) / 1000 : 0; A.last = now; var dt = Math.min(.05, raw), live = !A.paused ? dt : 0;
      A.realDt = live;
      if (A.phase !== "done") {
        update(live, now);
        D.foot.forEach(function (q) { if (q.t > -5) { var age = (now - q.t) / 2200; if (age >= 1) { q.t = -9; q.e.style.display = "none"; } else q.e.setAttribute("opacity", (1 - age).toFixed(2)); } });
        edgeArrow(); A.raf = requestAnimationFrame(loop);
      } else { if (D.edge) D.edge.hidden = true; A.raf = 0; }
    }

    /* ── 조작 ── */
    function ctl() {
      var c = document.getElementById("hsWalkCtl"); if (!c) return; c.textContent = "";
      function mk(a, t) { var b = el("button", "hs-btn", t); b.type = "button"; b.setAttribute("data-a", a); c.appendChild(b); return b; }
      var pb = mk("pause", "일시정지"); pb.setAttribute("aria-pressed", "false");
      pb.onclick = function () { if (!A) return; A.paused = !A.paused; pb.textContent = A.paused ? "계속" : "일시정지"; pb.setAttribute("aria-pressed", A.paused ? "true" : "false"); };
      var sk = mk("skip", "건너뛰기"); sk.onclick = function () { if (!A || A.phase === "done") return; cancelAnimationFrame(A.raf); finishSkip(); };
      var sp = mk("speed", "속도 1×"); sp.setAttribute("aria-pressed", "false"); sp.onclick = function () { if (!A) return; A.mult = A.mult === 1 ? 2 : 1; sp.textContent = "속도 " + A.mult + "×"; sp.setAttribute("aria-pressed", A.mult === 2 ? "true" : "false"); };
      var fl = mk("follow", "캐릭터 따라가기"); fl.hidden = true; fl.onclick = function () { if (A) { A.follow = true; fl.hidden = true; } };
      D.follow = fl;
    }
    function finishSkip() {
      var last = A.segs[A.segs.length - 1]; if (U.floor !== last.f) U.setFloor(last.f, true);
      D.ch.style.display = "none"; D.foot.forEach(function (q) { q.t = -9; q.e.style.display = "none"; }); A.paused = false; A.instant = true; A.follow = true; if (D.follow) D.follow.hidden = true;
      arrive(); A.phase = "done"; if (D.edge) D.edge.hidden = true; done();
    }
    function hideAll() {
      if (U.flow) U.flow.hide();
      if (!dynBuilt) return; D.ch.style.display = "none"; D.bub.style.display = "none"; D.cf.style.display = "none"; D.destb.style.display = "none"; if (D.edge) D.edge.hidden = true;
      D.foot.forEach(function (q) { q.t = -9; q.e.style.display = "none"; });
    }
    function stop(silent) {
      if (A) { cancelAnimationFrame(A.raf); clearTimeout(A.kt); A = null; } hideAll();
    }
    function start(res, from, to) {
      buildDyn(); stop(); if (!res || !res.ok) return;
      var b = build(res); ctl();
      A = { res: res, from: from, to: to, segs: b.segs, total: b.total, i: 0, d: 0, st: 0, t: 0, at: 0, phase: "overview", paused: false, mult: 1, follow: true, last: 0, walked: 0, lastFoot: 0, dir: 1, scale: 1, stepIdx: -1, stepCount: 0 };
      A.stepCount = U.nav.steps().length;
      var dur = Math.max(CFG.minDur, Math.min(CFG.maxDur, b.total / CFG.speedPerSec)); A.speed = b.total / dur;
      hideAll();
      var first = A.segs[0]; if (U.floor !== first.f) U.setFloor(first.f, true);
      setStep(0); if (U.nav) U.nav.walkState("playing", 0);
      var p0 = first.pts[0]; showChar(first.f, p0[0], p0[1], 1, 1); pose(0, 1, false, 1);
      fitView(first.f, A.segs.length === 1 ? to : null);
      A.raf = requestAnimationFrame(loop);
    }
    // 지도를 직접 움직이면 따라가기를 멈추고 [캐릭터 따라가기] 를 보여 줘요
    // 지도를 돌리면: 캐릭터 · 도착 표시를 새 방향에 맞게 다시 놓고 발자국은 지워요 (걷는 중에도 방향은 그대로 이어서)
    U.on("rotate", function () {
      if (!A || !dynBuilt) return;
      if (D.ch.style.display !== "none" && A.pos && A.pos[0] === U.floor) showChar(A.pos[0], A.pos[1], A.pos[2], null, A.scale == null ? 1 : A.scale);
      D.foot.forEach(function (q) { q.t = -9; q.e.style.display = "none"; });
      if ((A.phase === "arrive" || A.phase === "done") && D.bub.style.display !== "none") placeDest();
    });
    cam.on("user", function () { if (A && A.phase !== "done" && A.phase !== "overview") { A.follow = false; if (D.follow) D.follow.hidden = false; } });
    document.addEventListener("visibilitychange", function () { if (A) A.last = 0; });
    cam.on("change", function () { if (A && D.ch && D.ch.style.display !== "none" && A.pos) { put(D.ch, A.pos[3], A.pos[4], CFG.charScale * (A.scale == null ? 1 : A.scale)); } });
    U.walk = { start: start, stop: stop, build: build, extra: routeExtra, playing: function () { return !!(A && A.phase !== "done"); }, cfg: CFG, state: function () { return A ? { z: A.z || 0, scale: A.scale == null ? 1 : A.scale, fl: A.pos ? A.pos[0] : 0, phase: A.phase, i: A.i, d: A.d, follow: A.follow, total: A.total, speed: A.speed, segLen: A.segs[A.i] ? A.segs[A.i].len : 0 } : null; } };
  });
})(window);

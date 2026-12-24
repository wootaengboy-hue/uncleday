/* 한시장 호수 지도 · 그리기 엔진 (화면 · 네트워크 코드 없음 · 문자열만 만들어요)
   등각투영(쿼터뷰) · 뒤에서 앞으로 그리기 · 호수 검색 · 시설 심볼.
   쓰는 곳: hsj-ui.js (화면) · hsj-route.js (길 찾기는 같은 좌표를 읽어요)
   좌표는 평면도 px (data/hansijang.json).
   회전: 평면 좌표(x,y)를 층 가운데 기준으로 돌린 뒤 투영해요(setRot) — 그림 전체를 돌리지 않아서 글자 · 아이콘은 늘 바로 서 있어요.

   층(레이어) 3개로 나눠 그려요:
     base    바닥 · 벽 · 호수 칸 · 계단   → 층 탭 · 구역 거름이 바뀔 때만 다시 그림
     text    호수 번호 · 통로 번호 범위   → 확대 단계가 바뀔 때만 다시 그림
     overlay 시설 아이콘 · 현장 확인 점 · 길 · 도착 표시 · 내 위치 → 상태가 바뀔 때만 다시 그림
   확대 · 이동은 viewBox 만 바꿔요 (화면 크기가 고정인 것은 hs-px 묶음의 transform 만 고침 · hsj-ui.js fitPx) */
(function (g) {
  "use strict";
  // 구역 색은 자료 뜻(구역 구분)이라 고정 · 나머지 색은 CSS 변수(market.css)에서 읽어요
  var COL = {
    1: [["#F8DFC4", "#D9A06A"], ["#E5533D", "#A83A28"], ["#E6B230", "#A87A10"], ["#8DB48A", "#5A8557"], ["#FD8A2E", "#C45100"], ["#5C7FB5", "#2F4C80"], ["#A98BC4", "#6F5190"]],
    2: [["#F8DFC4", "#D9A06A"], ["#5C7FB5", "#2F4C80"], ["#E6B230", "#A87A10"], ["#8DB48A", "#5A8557"], ["#E5533D", "#A83A28"], ["#E8A0AE", "#B8667A"], ["#FD8A2E", "#C45100"]]
  };
  var FNAME = { gate: "출입구", door: "출입문", wc: "화장실", cafe: "카페", repair: "수선부스" };
  var FCOL = { wc: "#2F4C80", gate: "#C45100", door: "#4A5578", cafe: "#8A5A2B", repair: "#6F5190" };
  var VW = 380, VH = 260, ZH = 3, STH = 5;   // STH = 계단 맨 위 높이
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
  function f1(n) { return n.toFixed(1); }

  function glyph(t, txt) {
    if (t === "wc") return '<circle cx="7" cy="6" r="2" fill="#fff"/><rect x="4.8" y="9" width="4.4" height="6.5" rx="1" fill="#fff"/><rect x="5.2" y="15.5" width="1.6" height="5.5" fill="#fff"/><rect x="7.2" y="15.5" width="1.6" height="5.5" fill="#fff"/><line x1="12" y1="4" x2="12" y2="21" stroke="#fff" stroke-width="1"/><circle cx="17" cy="6" r="2" fill="#fff"/><polygon points="17,9 13.6,16 20.4,16" fill="#fff"/><rect x="15.2" y="16" width="1.6" height="5" fill="#fff"/><rect x="17.2" y="16" width="1.6" height="5" fill="#fff"/>';
    if (t === "gate") return '<text x="12" y="16.8" text-anchor="middle" font-size="12.5" font-weight="700" fill="#fff">' + esc(txt) + "</text>";
    if (t === "door") return '<path d="M5 12h11M12 7l5 5-5 5" stroke="#fff" stroke-width="2.2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    if (t === "cafe") return '<path d="M6 9h9v5a4 4 0 0 1-4 4h-1a4 4 0 0 1-4-4z" fill="#fff"/><path d="M15 10.5h1.5a2 2 0 0 1 0 4H15" stroke="#fff" stroke-width="1.6" fill="none"/><path d="M9 3.8v3M12 3.8v3" stroke="#fff" stroke-width="1.4" stroke-linecap="round"/>';
    return '<circle cx="7" cy="18" r="2.8" stroke="#fff" stroke-width="1.8" fill="none"/><circle cx="17" cy="18" r="2.8" stroke="#fff" stroke-width="1.8" fill="none"/><path d="M8.5 15.5L17 4M15.5 15.5L7 4" stroke="#fff" stroke-width="1.8" stroke-linecap="round" fill="none"/>';
  }
  function badge(t, txt, sel) {
    return '<rect x="0" y="0" width="24" height="24" rx="6" fill="' + FCOL[t] + '" stroke="' + (sel ? "#0E2843" : "#fff") + '" stroke-width="' + (sel ? 2.4 : 1.6) + '"/>' + glyph(t, txt);
  }
  // 평면도 → 화면 (z = 높이) · 회전은 평면 좌표를 층 가운데 기준으로 돌린 뒤 투영해요
  var ROT = 0, CS = 1, SN = 0;
  function setRot(deg) { ROT = ((deg % 360) + 360) % 360; var r = ROT * Math.PI / 180; CS = Math.cos(r); SN = Math.sin(r); if (ROT === 0) { CS = 1; SN = 0; } }
  function getRot() { return ROT; }
  function K(D) { return 340 / (D.size[0] + D.size[1]); }
  function R(D, x, y) { if (!ROT) return [x, y]; var cx = D.size[0] / 2, cy = D.size[1] / 2, dx = x - cx, dy = y - cy; return [cx + dx * CS - dy * SN, cy + dx * SN + dy * CS]; }
  function P(D, x, y, z) { var k = K(D); if (ROT) { var r = R(D, x, y); x = r[0]; y = r[1]; } return [(x - y) * k + D.size[1] * k + 20, (x + y) * k / 2 + 30 - (z || 0)]; }
  // 화면 → 평면도 (높이 z 의 면 위에서) · 회전을 되돌려요 (시험 · 눌러서 위치 찾기용)
  function unP(D, sx, sy, z) {
    var k = K(D), a = (sx - D.size[1] * k - 20) / k, b = 2 * (sy - 30 + (z || 0)) / k, X = (a + b) / 2, Y = (b - a) / 2;
    if (!ROT) return [X, Y];
    var cx = D.size[0] / 2, cy = D.size[1] / 2, dx = X - cx, dy = Y - cy; return [cx + dx * CS + dy * SN, cy - dx * SN + dy * CS];
  }
  function S(a) { return a.map(function (p) { return f1(p[0]) + "," + f1(p[1]); }).join(" "); }
  // 상자 (z0~z1) · 눈에 보이는 옆면만 그려요 (바깥 방향 (nx,ny) 가 nx+ny>0 인 면 · 회전해도 같은 규칙) · 윗면에 밝기 얹기(lit)는 흰색 · 옆면은 검정 투명도로 명암만 바꿔요
  function boxParts(D, x, y, w, h, z0, z1, fill, st, lit) {
    var c = [[x, y], [x + w, y], [x + w, y + h], [x, y + h]], T = c.map(function (q) { return P(D, q[0], q[1], z1); }), B = c.map(function (q) { return P(D, q[0], q[1], z0); });
    var N = [[0, -1], [1, 0], [0, 1], [-1, 0]], sty = 'style="fill:' + fill + ";stroke:" + st + ';stroke-width:0.4"', faces = [], out = "";
    for (var i = 0; i < 4; i++) {
      var nx = N[i][0] * CS - N[i][1] * SN, ny = N[i][0] * SN + N[i][1] * CS; if (nx + ny <= 0.01) continue;
      faces.push({ d: nx + ny, i: i, sh: 0.15 + 0.05 * (nx - ny) });
    }
    faces.sort(function (p, q) { return p.d - q.d; });
    faces.forEach(function (f) { var j = (f.i + 1) % 4, pts = S([T[f.i], T[j], B[j], B[f.i]]); out += '<polygon points="' + pts + '" ' + sty + '/><polygon points="' + pts + '" style="fill:#000;fill-opacity:' + (f.sh + (lit && lit.face || 0)).toFixed(3) + ';stroke:none"/>'; });
    out += '<polygon points="' + S(T) + '" ' + sty + "/>"; if (lit && lit.top) out += '<polygon points="' + S(T) + '" style="fill:#fff;fill-opacity:' + lit.top + ';stroke:none"/>';
    return out;
  }
  function blk(D, x, y, w, h, z, fill, st, extra, attr) { return "<g" + (attr || "") + (extra || "") + ">" + boxParts(D, x, y, w, h, 0, z, fill, st) + "</g>"; }
  // 회전했을 때의 앞뒤 순서 (클수록 앞 = 나중에 그려요)
  function depth(D, x, y) { var r = R(D, x, y); return r[0] + r[1]; }
  function label(n) { return n === "?" ? "번호 확인 중" : n; }
  // 호수 맞추기: 같은 글자 · "100-108" 같은 범위에 들어가는 숫자
  function match(n, q) {
    if (n === q) return true;
    var m = /^(\d+)-(\d+)$/.exec(n);
    if (m && /^\d+$/.test(q)) { var v = +q; return v >= +m[1] && v <= +m[2]; }
    return false;
  }
  function find(DATA, q, startFloor) {
    var order = startFloor === 2 ? [2, 1] : [1, 2];
    for (var a = 0; a < order.length; a++) {
      var B = DATA[order[a]].booths;
      for (var i = 0; i < B.length; i++) if (B[i][0] !== "?" && match(B[i][0], q)) return [order[a], i];
    }
    return null;
  }

  /* ── 화면에 보이는 범위 (지도 내용이 차지하는 사각형 · 층마다 한 번만 계산) ── */
  function bounds(D) {
    if (D._bb && D._bbR === ROT) return D._bb;
    var W = D.size[0], H = D.size[1], pts = [P(D, 0, 0, 0), P(D, W, 0, 0), P(D, W, H, 0), P(D, 0, H, 0)];
    D.booths.forEach(function (b) { pts.push(P(D, b[2], b[3], ZH), P(D, b[2] + b[4], b[3] + b[5], 0), P(D, b[2], b[3] + b[5], 0), P(D, b[2] + b[4], b[3], ZH)); });
    D.facilities.forEach(function (m) { pts.push(P(D, m[2], m[3], 10)); });
    D.stairs.forEach(function (w) { pts.push(P(D, w[0], w[1], STH + 3), P(D, w[0] + w[2], w[1], STH + 3), P(D, w[0] + w[2], w[1] + w[3], STH + 3), P(D, w[0], w[1] + w[3], STH + 3)); });
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    var mx = 12, my = 12;   // 작은 여백 (시설 아이콘이 가장자리에 걸치지 않게)
    D._bbR = ROT; D._bb = { x: x0 - mx, y: y0 - my - 4, w: x1 - x0 + 2 * mx, h: y1 - y0 + 2 * my + 4 };
    return D._bb;
  }
  // 두 층의 범위를 합쳐서 (층을 바꿔도 지도 크기가 안 변하게)
  function bounds2(DATA) {
    var a = bounds(DATA[1]), b = bounds(DATA[2]), x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* ── 계단 ──
     계단 칸 하나 = 긴 쪽으로 단(5~8개)을 쌓은 등각 계단 · 낮은 쪽 → 높은 쪽 · 단마다 밝은 윗면 + 어두운 앞면 · 긴 두 변에 난간
     올라가는 방향: 자료 칸 D.stairsDir[i] ("x+" "x-" "y+" "y-" = 높아지는 쪽 · 비어 있으면 평면 가장자리(벽)에 더 가까운 끝이 높고 통로 쪽이 낮아요) */
  function isRim(D, i) { return D.stairsNames[i].indexOf("난간") >= 0; }
  function stairInfo(D, i) {
    var w = D.stairs[i], W = D.size[0], H = D.size[1], dir = D.stairsDir && D.stairsDir[i], ax = w[2] >= w[3] ? "x" : "y", sgn = 1, def = true;
    if (/^[xy][+-]$/.test(dir || "")) { ax = dir.charAt(0); sgn = dir.charAt(1) === "-" ? -1 : 1; def = false; }
    else {
      var a = ax === "x" ? [w[0], w[1] + w[3] / 2] : [w[0] + w[2] / 2, w[1]], b = ax === "x" ? [w[0] + w[2], w[1] + w[3] / 2] : [w[0] + w[2] / 2, w[1] + w[3]];
      function ed(q) { return Math.min(q[0], W - q[0], q[1], H - q[1]); }
      sgn = ed(b) < ed(a) - 1e-6 ? 1 : ed(a) < ed(b) - 1e-6 ? -1 : 1;
    }
    var L = ax === "x" ? w[2] : w[3], n = Math.max(5, Math.min(8, Math.round(L / 14)));
    var hi = ax === "x" ? [sgn > 0 ? w[0] + w[2] : w[0], w[1] + w[3] / 2] : [w[0] + w[2] / 2, sgn > 0 ? w[1] + w[3] : w[1]];
    return { ax: ax, sgn: sgn, n: n, L: L, def: def, hi: hi, dir: ax + (sgn > 0 ? "+" : "-") };
  }
  function stairSteps(D, i, flat) {
    var w = D.stairs[i], I = stairInfo(D, i), out = [], n = I.n, short = I.ax === "x" ? w[3] : w[2], rw = Math.min(3, short / 8), fill = "#8E9AC0", st = "#4A5578";
    for (var j = 0; j < n; j++) {
      var a0 = I.sgn > 0 ? I.L * j / n : I.L - I.L * (j + 1) / n, len = I.L / n, z = flat ? 1.4 : STH * (j + 1) / n, r, r1, r2;
      if (I.ax === "x") { r = [w[0] + a0, w[1], len, w[3]]; r1 = [r[0], w[1], len, rw]; r2 = [r[0], w[1] + w[3] - rw, len, rw]; }
      else { r = [w[0], w[1] + a0, w[2], len]; r1 = [w[0], r[1], rw, len]; r2 = [w[0] + w[2] - rw, r[1], rw, len]; }
      var html = '<g class="hs-stair" data-s="' + i + '"' + (flat ? ' data-k="neutral"' : "") + ">" + boxParts(D, r[0], r[1], r[2], r[3], 0, z, fill, st, { top: j % 2 ? 0.14 : 0.3, face: 0.06 }) +
        boxParts(D, r1[0], r1[1], r1[2], r1[3], 0, z + 1.6, fill, st, { top: 0.4 }) + boxParts(D, r2[0], r2[1], r2[2], r2[3], 0, z + 1.6, fill, st, { top: 0.4 }) + "</g>";
      out.push({ d: depth(D, r[0] + r[2] / 2, r[1] + r[3] / 2), h: html });
    }
    return out;
  }
  /* 계단 방향 (지금 보는 층 기준): 1층 = 위(up) · 2층 = 같은 이름의 1층 계단이 있으면 아래(down) · 짝이 없으면 단정하지 않음(neutral) · 난간은 계단이 아니라 null */
  function stairKind(DATA, floor, i) {
    var D = DATA[floor]; if (isRim(D, i)) return null;
    if (floor === 1) return "up";
    if (shapeOf(D, i) >= 0) return "down";   // 모양(L · T)이 있는 계단은 2층에서 바닥 구멍으로 내려가요 (1층 짝이 있는지는 stairPair 로)
    var nm = D.stairsNames[i], o = DATA[1], k;
    for (k = 0; o && k < o.stairsNames.length; k++) if (!isRim(o, k) && o.stairsNames[k] === nm) return "down";
    return "neutral";
  }
  // 1층에 같은 이름 계단(짝)이 있는지
  function stairPair(DATA, floor, i) { var nm = DATA[floor].stairsNames[i], o = DATA[floor === 1 ? 2 : 1]; for (var k = 0; o && k < o.stairsNames.length; k++) if (!isRim(o, k) && o.stairsNames[k] === nm) return true; return false; }
  // 같은 색의 밝기만 바꿔요 (검정과 섞기)
  function shade(hex, f) { var n = parseInt(hex.slice(1), 16), c = [n >> 16 & 255, n >> 8 & 255, n & 255].map(function (v) { return Math.max(0, Math.min(255, Math.round(v * f))); }); return "#" + c.map(function (v) { return (v < 16 ? "0" : "") + v.toString(16); }).join(""); }
  function lum(hex) { var n = parseInt(hex.slice(1), 16); return +(0.2126 * (n >> 16 & 255) + 0.7152 * (n >> 8 & 255) + 0.0722 * (n & 255)).toFixed(1); }
  var PIT = 9, LW = 2, CID = 0;
  // 아래로 내려가는 계단 = 바닥에 뚫린 구멍: 구멍 안(어두운 벽 · 내려가는 단)은 구멍 모양으로 잘라 그리고, 난간 · 가장자리 턱은 바닥 위에 세워 부스와 같이 앞뒤를 가려요
  function stairPit(D, i) {
    var w = D.stairs[i], I = stairInfo(D, i), lw = Math.min(LW, Math.min(w[2], w[3]) / 8), n = I.n, fill = "#8E9AC0", st = "#4A5578", x0 = w[0], y0 = w[1], x1 = w[0] + w[2], y1 = w[1] + w[3], entFace, items = [];
    if (I.ax === "x") { y0 += lw; y1 -= lw; if (I.sgn > 0) { x0 += lw; entFace = 1; } else { x1 -= lw; entFace = 3; } }
    else { x0 += lw; x1 -= lw; if (I.sgn > 0) { y0 += lw; entFace = 2; } else { y1 -= lw; entFace = 0; } }
    var c = [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], id = "hsc" + (++CID), Lo = I.ax === "x" ? x1 - x0 : y1 - y0, len = Lo / n;
    var g = '<g class="hs-pit" data-s="' + i + '" data-k="down"><clipPath id="' + id + '"><polygon points="' + S(c.map(function (q) { return P(D, q[0], q[1], 0); })) + '"/></clipPath><g clip-path="url(#' + id + ')">';
    g += '<polygon points="' + S(c.map(function (q) { return P(D, q[0], q[1], 0); })) + '" style="fill:' + shade(st, 0.4) + ';stroke:none"/>';
    var N = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    for (var f = 0; f < 4; f++) {   // 안쪽 벽: 등을 돌린 면(안에서 보이는 먼 벽) · 들어가는 쪽은 열려 있어요
      var nx = N[f][0] * CS - N[f][1] * SN, ny = N[f][0] * SN + N[f][1] * CS; if (nx + ny >= -0.01 || f === entFace) continue;
      var a = c[f], b = c[(f + 1) % 4], m = -PIT * 0.45;
      g += '<polygon points="' + S([P(D, a[0], a[1], 0), P(D, b[0], b[1], 0), P(D, b[0], b[1], m), P(D, a[0], a[1], m)]) + '" style="fill:' + shade(st, 0.62) + ';stroke:none"/>' +
        '<polygon points="' + S([P(D, a[0], a[1], m), P(D, b[0], b[1], m), P(D, b[0], b[1], -PIT), P(D, a[0], a[1], -PIT)]) + '" style="fill:' + shade(st, 0.36) + ';stroke:none"/>';
    }
    var steps = [];
    for (var j = 0; j < n; j++) {
      var sx = I.ax === "x" ? (I.sgn > 0 ? x1 - (j + 1) * len : x0 + j * len) : x0, sy = I.ax === "x" ? y0 : (I.sgn > 0 ? y1 - (j + 1) * len : y0 + j * len),
        sw = I.ax === "x" ? len : x1 - x0, sh = I.ax === "x" ? y1 - y0 : len, zt = -PIT * (j + 1) / n, fc = n > 1 ? 0.95 - 0.55 * j / (n - 1) : 0.8, fl = shade(fill, fc), sk = shade(st, fc);
      steps.push({ d: depth(D, sx + sw / 2, sy + sh / 2), h: '<g class="hs-dstep" data-j="' + j + '" data-lum="' + lum(fl) + '">' + boxParts(D, sx, sy, sw, sh, -PIT, zt, fl, sk, { top: 0.08 }) + "</g>" });
    }
    steps.sort(function (p, q) { return p.d - q.d; });
    steps.forEach(function (t) { g += t.h; });
    g += "</g></g>";
    // 바닥 위: 긴 두 변 난간 + 안쪽 끝 턱
    var rw = lw, ax = I.ax, rails = [], lip;
    if (ax === "x") { rails = [[w[0], w[1], w[2], rw], [w[0], w[1] + w[3] - rw, w[2], rw]]; lip = I.sgn > 0 ? [w[0], w[1] + rw, rw, w[3] - 2 * rw] : [w[0] + w[2] - rw, w[1] + rw, rw, w[3] - 2 * rw]; }
    else { rails = [[w[0], w[1], rw, w[3]], [w[0] + w[2] - rw, w[1], rw, w[3]]]; lip = I.sgn > 0 ? [w[0] + rw, w[1], w[2] - 2 * rw, rw] : [w[0] + rw, w[1] + w[3] - rw, w[2] - 2 * rw, rw]; }
    rails.forEach(function (r) { items.push({ d: depth(D, r[0] + r[2] / 2, r[1] + r[3] / 2), h: '<g class="hs-rail" data-s="' + i + '">' + boxParts(D, r[0], r[1], r[2], r[3], 0, 1.8, fill, st, { top: 0.4 }) + "</g>" }); });
    items.push({ d: depth(D, lip[0] + lip[2] / 2, lip[1] + lip[3] / 2), h: '<g class="hs-lip" data-s="' + i + '">' + boxParts(D, lip[0], lip[1], lip[2], lip[3], 0, 0.9, shade(fill, 1.0), st, { top: 0.3 }) + "</g>" });
    return { pit: g, items: items };
  }
  /* ── 계단 모양 (I · L · T) · data[층].stairShapes ──
     한 계단 = 줄(flights: a 아래끝 → b 위끝 · 폭 w · 단 수 n) + 참(landing) + (맨 위 평평한 판 pad) · idx = 이 모양이 쓰는 계단 칸 번호들(줄들 · 참 · 판 순서)
     올라가는 높이 비율 ρ: 첫 줄 0 → .5 · 참 .5 · 둘째 줄(T 는 양쪽 줄) .5 → 1 · 판 1
     1층에서 본 모습(위로) z = ρ × STH · 2층에서 본 모습(아래로, 바닥 구멍) z = (ρ − 1) × PIT */
  function shapeOf(D, i) { var S = D.stairShapes; if (!S) return -1; for (var k = 0; k < S.length; k++) if (S[k].idx.indexOf(i) >= 0) return k; return -1; }
  function legsOf(D, sh) {
    var out = [], nf = sh.flights.length;
    sh.flights.forEach(function (f, j) { out.push({ t: "f", r: D.stairs[sh.idx[j]], a: f.a, b: f.b, n: f.n, lo: j === 0 ? 0 : 0.5, hi: j === 0 ? 0.5 : 1 }); });
    out.push({ t: "l", r: D.stairs[sh.idx[nf]], lo: 0.5, hi: 0.5 });
    if (sh.pad) out.push({ t: "p", r: D.stairs[sh.idx[nf + 1]], lo: 1, hi: 1 });
    return out;
  }
  function rpts(D, r, z) { return [P(D, r[0], r[1], z), P(D, r[0] + r[2], r[1], z), P(D, r[0] + r[2], r[1] + r[3], z), P(D, r[0], r[1] + r[3], z)]; }
  function inR(r, x, y) { return x >= r[0] && x < r[0] + r[2] && y >= r[1] && y < r[1] + r[3]; }
  // 줄의 단 하나 (j 번째 · a 쪽부터) 의 칸
  function stepRect(L, j) {
    var r = L.r, n = L.n, horiz = L.a[1] === L.b[1], sg = horiz ? (L.b[0] > L.a[0] ? 1 : -1) : (L.b[1] > L.a[1] ? 1 : -1), len = horiz ? r[2] : r[3], k = len / n, o = sg > 0 ? k * j : len - k * (j + 1);
    return horiz ? [r[0] + o, r[1], k, r[3]] : [r[0], r[1] + o, r[2], k];
  }
  // 다른 칸과 맞닿은 변은 벽 · 난간을 안 만들어요: 변 위 점 (x,y) 에서 바깥으로 1.5px 나간 점이 다른 칸 안이면 맞닿은 것
  function touching(legs, me, x, y, nx, ny) { for (var q = 0; q < legs.length; q++) if (q !== me && legs[q].t !== "p" && inR(legs[q].r, x + nx * 1.5, y + ny * 1.5)) return true; return false; }
  var NRM = [[0, -1], [1, 0], [0, 1], [-1, 0]];
  // 변 위를 10px 조각으로 쪼개서 열려 있는(다른 칸과 안 맞닿은) 조각만 이어 붙인 구간들 → [[x0,y0,x1,y1]..]
  function openSides(legs, me, face) {
    var r = legs[me].r, c = [[r[0], r[1]], [r[0] + r[2], r[1]], [r[0] + r[2], r[1] + r[3]], [r[0], r[1] + r[3]]], p = c[face], q = c[(face + 1) % 4], nx = NRM[face][0], ny = NRM[face][1], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.round(L / 10)), runs = [], cur = null;
    for (var s = 0; s < n; s++) {
      var t0 = s / n, t1 = (s + 1) / n, mx = p[0] + (q[0] - p[0]) * (t0 + t1) / 2, my = p[1] + (q[1] - p[1]) * (t0 + t1) / 2, open = !touching(legs, me, mx, my, nx, ny);
      if (open) { var a0 = [p[0] + (q[0] - p[0]) * t0, p[1] + (q[1] - p[1]) * t0], a1 = [p[0] + (q[0] - p[0]) * t1, p[1] + (q[1] - p[1]) * t1]; if (cur) cur[1] = a1; else { cur = [a0, a1]; runs.push(cur); } } else cur = null;
    }
    return runs;
  }
  // 줄의 위쪽 끝(2층 쪽)에 있는 열린 면 번호 (바닥 구멍 쪽에서 벽을 안 세우는 곳)
  function endFace(L, top) { var e = top ? L.b : L.a, o = top ? L.a : L.b; if (L.a[1] === L.b[1]) return e[0] > o[0] ? 1 : 3; return e[1] > o[1] ? 2 : 0; }
  function stripRect(face, a0, a1, wd) {   // 변 조각 (안쪽으로 wd 두께) → [x,y,w,h]
    var x0 = Math.min(a0[0], a1[0]), x1 = Math.max(a0[0], a1[0]), y0 = Math.min(a0[1], a1[1]), y1 = Math.max(a0[1], a1[1]);
    if (face === 0) return [x0, y0, x1 - x0, wd]; if (face === 2) return [x0, y1 - wd, x1 - x0, wd]; if (face === 3) return [x0, y0, wd, y1 - y0]; return [x1 - wd, y0, wd, y1 - y0];
  }
  // 2층에서 본 모양: 바닥에 뚫린 L · T 구멍 + 안으로 내려가는 단 + 참
  function shapeDown(D, sh, k) {
    var legs = legsOf(D, sh), id = "hsc" + (++CID), fill = "#8E9AC0", st = "#4A5578", items = [], solid = legs.filter(function (l) { return l.t !== "p"; }), tcol = function (rho) { return 0.4 + 0.55 * rho; };
    var g = '<g class="hs-pit hs-shape" data-s="' + sh.idx[0] + '" data-k="down" data-shape="' + sh.shape + '" data-n="' + k + '"><clipPath id="' + id + '">' + solid.map(function (l) { return '<polygon points="' + S(rpts(D, l.r, 0)) + '"/>'; }).join("") + '</clipPath><g clip-path="url(#' + id + ')">';
    solid.forEach(function (l) { g += '<polygon points="' + S(rpts(D, l.r, 0)) + '" style="fill:' + shade(st, 0.4) + ';stroke:none"/>'; });
    legs.forEach(function (l, me) {   // 안쪽 벽 (등을 돌린 면 · 다른 칸과 맞닿은 곳 · 줄의 위쪽 열린 끝은 빼고)
      if (l.t === "p") return;
      for (var f = 0; f < 4; f++) {
        var nx = NRM[f][0] * CS - NRM[f][1] * SN, ny = NRM[f][0] * SN + NRM[f][1] * CS; if (nx + ny >= -0.01) continue;
        if (l.t === "f" && l.hi === 1 && f === endFace(l, true)) continue;
        openSides(legs, me, f).forEach(function (rn) {
          var a = rn[0], b = rn[1], m = -PIT * 0.45;
          g += '<polygon points="' + S([P(D, a[0], a[1], 0), P(D, b[0], b[1], 0), P(D, b[0], b[1], m), P(D, a[0], a[1], m)]) + '" style="fill:' + shade(st, 0.62) + ';stroke:none"/><polygon points="' + S([P(D, a[0], a[1], m), P(D, b[0], b[1], m), P(D, b[0], b[1], -PIT), P(D, a[0], a[1], -PIT)]) + '" style="fill:' + shade(st, 0.36) + ';stroke:none"/>';
        });
      }
    });
    var tops = [];
    legs.forEach(function (l) {
      if (l.t === "p") return;
      if (l.t === "l") { var rho = l.lo, fl = shade(fill, Math.min(1, tcol(rho) + 0.12)); tops.push({ d: depth(D, l.r[0] + l.r[2] / 2, l.r[1] + l.r[3] / 2), h: '<g class="hs-dstep hs-dland" data-j="L" data-lum="' + lum(fl) + '">' + boxParts(D, l.r[0], l.r[1], l.r[2], l.r[3], -PIT, (rho - 1) * PIT, fl, shade(st, 0.7), { top: 0.1 }) + "</g>" }); return; }
      for (var j = 0; j < l.n; j++) {
        var rr = stepRect(l, j), rho2 = l.lo + (l.hi - l.lo) * (j + 0.5) / l.n, fl2 = shade(fill, tcol(rho2)), sk = shade(st, tcol(rho2));
        tops.push({ d: depth(D, rr[0] + rr[2] / 2, rr[1] + rr[3] / 2), h: '<g class="hs-dstep" data-j="' + j + '" data-lum="' + lum(fl2) + '" data-rho="' + rho2.toFixed(3) + '">' + boxParts(D, rr[0], rr[1], rr[2], rr[3], -PIT, (rho2 - 1) * PIT, fl2, sk, { top: 0.08 }) + "</g>" });
      }
    });
    tops.sort(function (p, q) { return p.d - q.d; }); tops.forEach(function (t) { g += t.h; });
    g += "</g></g>";
    // 바닥 위: 열린 변에 난간 · 맨 위 평평한 판
    legs.forEach(function (l, me) {
      if (l.t === "p") { items.push({ d: depth(D, l.r[0] + l.r[2] / 2, l.r[1] + l.r[3] / 2), h: '<g class="hs-pad">' + boxParts(D, l.r[0], l.r[1], l.r[2], l.r[3], 0, 0.7, shade(fill, 1.0), st, { top: 0.3 }) + "</g>" }); return; }
      for (var f = 0; f < 4; f++) {
        if (l.t === "f" && l.hi === 1 && f === endFace(l, true)) continue;
        openSides(legs, me, f).forEach(function (rn) { var sr = stripRect(f, rn[0], rn[1], 2); items.push({ d: depth(D, sr[0] + sr[2] / 2, sr[1] + sr[3] / 2), h: '<g class="hs-rail" data-s="' + sh.idx[0] + '">' + boxParts(D, sr[0], sr[1], sr[2], sr[3], 0, 1.8, fill, st, { top: 0.4 }) + "</g>" }); });
      }
    });
    return { pit: g, items: items };
  }
  // 1층에서 본 모양: 올라가는 L · T (줄은 단이 올라가고 · 참은 평평하고 밝게 · 바깥 난간은 두껍고 안쪽은 얇게)
  function shapeUp(D, sh, k) {
    var legs = legsOf(D, sh), fill = "#8E9AC0", st = "#4A5578", items = [], lr = D.stairs[sh.idx[sh.flights.length]], lc = [lr[0] + lr[2] / 2, lr[1] + lr[3] / 2];
    function push(r, z0, z1, f, s2, lit, cls, extra) { items.push({ d: depth(D, r[0] + r[2] / 2, r[1] + r[3] / 2), h: '<g class="' + cls + '"' + (extra || "") + ">" + boxParts(D, r[0], r[1], r[2], r[3], z0, z1, f, s2, lit) + "</g>" }); }
    legs.forEach(function (l, me) {
      var tag = ' data-s="' + sh.idx[0] + '" data-n="' + k + '"';
      if (l.t === "l") { push(l.r, 0, STH * l.lo, shade(fill, 1.1), st, { top: 0.5, face: 0.04 }, "hs-stair hs-land", tag + ' data-k="up"'); }
      else if (l.t === "p") { push(l.r, 0, STH, shade(fill, 1.1), st, { top: 0.5 }, "hs-stair hs-pad", tag + ' data-k="up"'); return; }
      else for (var j = 0; j < l.n; j++) {
        var rr = stepRect(l, j), z = STH * (l.lo + (l.hi - l.lo) * (j + 1) / l.n);
        push(rr, 0, z, fill, st, { top: j % 2 ? 0.14 : 0.3, face: 0.06 }, "hs-stair", tag + ' data-k="up"');
        for (var side = 0; side < 2; side++) {   // 줄 양옆 옆판: 참에서 먼 쪽(바깥)은 두껍게 · 가까운 쪽(안)은 얇게
          var horiz = l.a[1] === l.b[1], cx = horiz ? rr[0] + rr[2] / 2 : (side ? rr[0] + rr[2] : rr[0]), cy = horiz ? (side ? rr[1] + rr[3] : rr[1]) : rr[1] + rr[3] / 2, outer = Math.hypot(cx - lc[0], cy - lc[1]) > Math.hypot((horiz ? rr[0] + rr[2] / 2 : (side ? rr[0] : rr[0] + rr[2])) - lc[0], (horiz ? (side ? rr[1] : rr[1] + rr[3]) : rr[1] + rr[3] / 2) - lc[1]), wd = outer ? 3.2 : 1.3;
          var rl = horiz ? [rr[0], side ? rr[1] + rr[3] - wd : rr[1], rr[2], wd] : [side ? rr[0] + rr[2] - wd : rr[0], rr[1], wd, rr[3]];
          push(rl, 0, z + (outer ? 2.2 : 1.4), fill, st, { top: 0.4 }, "hs-rail", ' data-s="' + sh.idx[0] + '"');
        }
      }
      if (l.t === "l" || l.t === "p") for (var f = 0; f < 4; f++) openSides(legs, me, f).forEach(function (rn) { var sr = stripRect(f, rn[0], rn[1], 3); push(sr, 0, STH * l.lo + 2.2, fill, st, { top: 0.4 }, "hs-rail", ' data-s="' + sh.idx[0] + '"'); });
    });
    return { pit: "", items: items };
  }
  // 계단 걷는 길 (오름차순 = 1층 쪽 → 2층 쪽): 줄 가운데 선 → 참 가운데 → 다음 줄 · 점마다 올라간 높이 비율 ρ (z 는 층에 맞게 바깥에서 계산)
  //   which = 2층 입구(in2) 번호 (T 는 어느 쪽 줄로 이어지는지 · L 은 0)
  function stairPath(D, k, which) {
    var sh = D.stairShapes[k], fl = sh.flights, lr = D.stairs[sh.idx[fl.length]], C = [lr[0] + lr[2] / 2, lr[1] + lr[3] / 2], pts = [], rho = [];
    function add(p, r) { pts.push([p[0], p[1]]); rho.push(r); }
    var last = sh.shape === "T" ? fl[1 + (which || 0)] : fl[1];
    add(fl[0].a, 0); add(fl[0].b, 0.5); add(C, 0.5); add(last.a, 0.5); add(last.b, 1);
    if (sh.pad) { var pr = D.stairs[sh.idx[fl.length + 1]]; add([pr[0] + pr[2] / 2, pr[1] + pr[3] / 2], 1); }
    return { pts: pts, rho: rho };
  }
  // 점 (x,y) 에서 가장 가까운 계단(난간 빼고) 번호
  function stairNear(D, x, y) {
    var best = -1, bd = 1e9;
    D.stairs.forEach(function (w, i) { if (isRim(D, i)) return; var dx = Math.max(w[0] - x, 0, x - (w[0] + w[2])), dy = Math.max(w[1] - y, 0, y - (w[1] + w[3])), d = Math.hypot(dx, dy); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  /* ── base: 바닥 · 벽 · 호수 칸 · 계단 ── */
  function base(DATA, floor, o) {
    o = o || {};
    var D = DATA[floor], s = "", W = D.size[0], H = D.size[1], fcat = o.fcat == null ? -1 : o.fcat, items = [], pits = "";
    s += '<polygon points="' + S([P(D, 0, 0), P(D, W, 0), P(D, W, H), P(D, 0, H)]) + '" class="hs-floor"/>';
    D.walls.forEach(function (w) { s += blk(D, w[0], w[1], w[2], w[3], 2, "#D9C7AC", "#BFA982", "", ""); });
    if (floor === 2) s += blk(D, 822, 150, 28, 495, 2, "#C9D0E3", "#7A86A8", "", "");
    D.stairs.forEach(function (w, i) {
      if (isRim(D, i)) s += blk(D, w[0], w[1], w[2], w[3], 1, "#8E9AC0", "#4A5578", ' style="opacity:.45"', ' data-s="' + i + '"');
      else if (shapeOf(D, i) >= 0) { /* L · T 모양은 아래에서 모양 하나로 그려요 */ }
      else {
        var kd = stairKind(DATA, floor, i);
        if (kd === "down") { var pt = stairPit(D, i); pits += pt.pit; pt.items.forEach(function (it) { items.push(it); }); }
        else stairSteps(D, i, kd === "neutral").forEach(function (it) { items.push(it); });
      }
    });
    (D.stairShapes || []).forEach(function (sh, k) { var r = floor === 1 ? shapeUp(D, sh, k) : shapeDown(D, sh, k); pits += r.pit; r.items.forEach(function (it) { items.push(it); }); });
    s += pits;
    D.booths.forEach(function (b, i) {
      var c = COL[floor][b[1]], dim = fcat >= 0 && b[1] !== fcat;
      items.push({ d: depth(D, b[2] + b[4] / 2, b[3] + b[5] / 2), h: blk(D, b[2] + 1, b[3] + 1, b[4] - 2, b[5] - 2, ZH, c[0], c[1], dim ? ' style="opacity:.18"' : "", ' class="hs-b" data-i="' + i + '"') });
    });
    items.sort(function (p, q) { return p.d - q.d; });
    items.forEach(function (it) { s += it.h; });
    return s;
  }

  /* ── text: 호수 번호 ──
     칸 윗면(마름모) 안에 글자가 들어가는 가장 큰 크기(12→8px)를 골라요. 8px 에도 안 들어가면 그 칸은 비워요.
     너무 많은 칸이 비면(멀리서 볼 때) 통로(줄)마다 번호 범위 하나씩만 보여요. */
  function meta(D) {
    if (D._meta && D._metaR === ROT) return D._meta;
    D._metaR = ROT;
    D._meta = D.booths.map(function (b) {
      var c = P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, ZH);
      var poly = [[b[2] + 1, b[3] + 1], [b[2] + b[4] - 1, b[3] + 1], [b[2] + b[4] - 1, b[3] + b[5] - 1], [b[2] + 1, b[3] + b[5] - 1]].map(function (q) { var p = P(D, q[0], q[1], ZH); return [p[0] - c[0], p[1] - c[1]]; });
      return { cx: c[0], cy: c[1], poly: poly };
    });
    return D._meta;
  }
  function tw(t, fs) { var w = 0; for (var i = 0; i < t.length; i++) { var ch = t.charCodeAt(i); w += (ch >= 48 && ch <= 57) ? 0.6 : (ch === 45 || ch === 126) ? 0.42 : 1; } return w * fs; }
  // 글자 칸(가로 tw · 세로 0.72·글자크기)의 네 모서리가 칸 윗면(볼록 다각형) 안에 들어가는 가장 큰 크기(12→8px) · 0° 에서는 예전 마름모 식과 같아요
  function inPoly(poly, px, py) {
    var sg = 0;
    for (var i = 0; i < poly.length; i++) {
      var a = poly[i], b = poly[(i + 1) % poly.length], cr = (b[0] - a[0]) * (py - a[1]) - (b[1] - a[1]) * (px - a[0]);
      if (Math.abs(cr) < 1e-9) continue; var q = cr > 0 ? 1 : -1; if (sg && q !== sg) return false; sg = q;
    }
    return true;
  }
  function fitFont(txt, m, ppu) {
    var poly = m.poly.map(function (q) { return [q[0] * ppu, q[1] * ppu]; });
    for (var fs = 12; fs >= 8; fs--) {
      var hw = tw(txt, fs) / 2, hh = 0.72 * fs / 2;
      if (inPoly(poly, -hw, -hh) && inPoly(poly, hw, -hh) && inPoly(poly, hw, hh) && inPoly(poly, -hw, hh)) return fs;
    }
    return 0;
  }
  function nums(name) { var r = []; String(name).replace(/\d+/g, function (d) { r.push(+d); }); return r; }
  // 줄(통로) 묶음: 가로로 긴 칸은 같은 가로줄끼리, 세로로 긴 칸은 같은 세로줄끼리 · 80 이상 떨어지면 다른 줄
  function lanes(D) {
    if (D._lanes) return D._lanes;
    var rows = {}, out = [];
    D.booths.forEach(function (b, i) {
      if (!/^\d/.test(b[0])) return;
      var horiz = b[4] >= b[5], key = (horiz ? "h" : "v") + Math.round((horiz ? b[3] + b[5] / 2 : b[2] + b[4] / 2) / 30);
      (rows[key] = rows[key] || { horiz: horiz, list: [] }).list.push(i);
    });
    Object.keys(rows).forEach(function (key) {
      var r = rows[key], B = D.booths;
      r.list.sort(function (a, b) { return r.horiz ? B[a][2] - B[b][2] : B[a][3] - B[b][3]; });
      var run = [];
      function flush() { if (run.length >= 4) out.push(run.slice()); run = []; }
      r.list.forEach(function (i) {
        if (run.length) { var p = B[run[run.length - 1]], e = r.horiz ? B[i][2] - (p[2] + p[4]) : B[i][3] - (p[3] + p[5]); if (e > 80) flush(); }
        run.push(i);
      });
      flush();
    });
    D._lanes = out.map(function (run) {
      var all = []; run.forEach(function (i) { all = all.concat(nums(D.booths[i][0])); });
      var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), mid = run[run.length >> 1];
      return { txt: lo === hi ? String(lo) : lo + "~" + hi, i: mid, n: run.length };
    });
    return D._lanes;
  }
  function textLayer(DATA, floor, o) {
    var D = DATA[floor], ppu = o.ppu || 1, fcat = o.fcat == null ? -1 : o.fcat, M = meta(D), L = [], total = 0, fit = 0, i;
    for (i = 0; i < D.booths.length; i++) {
      var b = D.booths[i]; if (!/^\d/.test(b[0])) continue; if (fcat >= 0 && b[1] !== fcat) continue; total++;
      var txt = b[0], fs = fitFont(txt, M[i], ppu);
      if (!fs && txt.indexOf("-") > 0) { txt = txt.split("-")[0]; fs = fitFont(txt, M[i], ppu); }   // 합친 칸(128-129)은 첫 번호만
      if (fs) { fit++; L.push({ i: i, txt: txt, fs: fs, w: tw(txt, fs), x: M[i].cx * ppu, y: M[i].cy * ppu }); }
    }
    var far = total > 0 && fit / total < 0.2, items = [];
    if (far) {
      lanes(D).forEach(function (ln) {
        var b = D.booths[ln.i]; if (fcat >= 0 && b[1] !== fcat) return;
        var m = M[ln.i], fs = 10; items.push({ i: ln.i, txt: ln.txt, fs: fs, w: tw(ln.txt, fs), x: m.cx * ppu, y: m.cy * ppu, lane: 1 });
      });
    } else items = L;
    // 겹치면 글자를 한 단계씩 줄여 보고(8px 까지) 그래도 겹치면 그 칸은 비워요 (통로 번호 범위는 줄이지 않고 간격을 더 둬요)
    items.sort(function (a, b) { return b.fs - a.fs; });
    var kept = [];
    items.forEach(function (t) {
      var pad = t.lane ? 4 : 0.5;
      for (var fs = t.fs; fs >= (t.lane ? t.fs : 8); fs--) {
        var w = tw(t.txt, fs), x0 = t.x - w / 2 - pad, x1 = t.x + w / 2 + pad, y0 = t.y - fs * .46 - pad / 2, y1 = t.y + fs * .46 + pad / 2, ok = true;
        for (var j = 0; j < kept.length; j++) { var k = kept[j]; if (x0 < k.x1 && x1 > k.x0 && y0 < k.y1 && y1 > k.y0) { ok = false; break; } }
        if (ok) { t.fs = fs; t.x0 = x0; t.x1 = x1; t.y0 = y0; t.y1 = y1; kept.push(t); return; }
      }
    });
    var s = "";
    kept.forEach(function (t) {
      var fu = t.fs / ppu;
      s += '<text class="hs-bn' + (t.lane ? " hs-lane" : "") + '" x="' + f1(M[t.i].cx) + '" y="' + f1(M[t.i].cy) + '" style="font-size:' + fu.toFixed(2) + "px;stroke-width:" + (t.fs * .24 / ppu).toFixed(2) + 'px">' + esc(t.txt) + "</text>";
    });
    return { svg: s, shown: kept.length, fit: fit, total: total, far: far };
  }

  /* ── overlay ── */
  // 화면 크기가 고정인 묶음: 안쪽 좌표는 px · 바깥에서 translate+scale 로 놓아요 (hsj-ui.js fitPx 가 확대할 때 고쳐요)
  function pxg(ax, ay, inner, cls, s, off, extra) {
    return '<g class="hs-px ' + (cls || "") + '" data-ax="' + f1(ax) + '" data-ay="' + f1(ay) + '" data-s="' + (s || 1) + '" data-c="' + (off || 0) + '"' + (extra || "") + ">" + inner + "</g>";
  }
  // 한 점 · 확대해도 같은 크기의 점 (길이 0 선 + 둥근 끝)
  function dot(x, y, px, cls) { return '<path d="M' + f1(x) + " " + f1(y) + 'h0" class="hs-dt ' + cls + '" style="stroke-width:' + px + 'px"/>'; }
  function bubble(txt) {
    var w = Math.max(44, tw(String(txt), 13) + 22);
    return '<g class="hs-bubble"><rect x="' + f1(-w / 2) + '" y="-40" width="' + f1(w) + '" height="26" rx="13"/><path d="M-6 -14.5 L0 -7 L6 -14.5z"/><text x="0" y="-21.5" text-anchor="middle" dominant-baseline="central">' + esc(txt) + "</text></g>";
  }
  function stairTag(txt, hotTag) {
    var w = Math.max(40, tw(String(txt), 10.5) + 14);
    return '<rect x="' + f1(-w / 2) + '" y="-9" width="' + f1(w) + '" height="18" rx="9"/><text x="0" y="0" text-anchor="middle" dominant-baseline="central">' + esc(txt) + "</text>";
  }
  function overlay(DATA, floor, o) {
    o = o || {};
    var D = DATA[floor], s = "", I;
    // 현장 확인 필요(관리자 전용) · 상점 정보 있는 칸 점 — 호수 글자를 가리지 않게 칸 모서리에
    if (o.fc) D.booths.forEach(function (b) { if (o.fc[floor + ":" + b[0]]) { var c = P(D, b[2] + 3, b[3] + 3, ZH + 1); s += dot(c[0], c[1], 6, "hs-fcdot"); } });
    if (o.stallSet) D.booths.forEach(function (b) { if (o.stallSet[floor + ":" + b[0]]) { var c = P(D, b[2] + b[4] - 3, b[3] + 3, ZH + 1); s += dot(c[0], c[1], 4, "hs-sdot"); } });
    (o.marks || []).forEach(function (m) {
      var b = D.booths[m.i]; if (!b) return;
      var a = P(D, b[2], b[3], ZH + 1), c = P(D, b[2] + b[4], b[3], ZH + 1), d = P(D, b[2] + b[4], b[3] + b[5], ZH + 1), e = P(D, b[2], b[3] + b[5], ZH + 1);
      s += '<polygon points="' + S([a, c, d, e]) + '" class="' + m.cls + '"/>';
    });
    if (o.route && o.route.length > 1) {
      var pts = o.route.map(function (p, ix) { return P(D, p[0], p[1], ZH + 1 + (o.routeZ ? o.routeZ[ix] || 0 : 0)); });
      // 길은 선으로 안 그려요: 화살표가 대신해요 (hsj-flow.js) · 출발 · 도착 점만 여기서
      if (o.routeStart) s += dot(pts[0][0], pts[0][1], 16, "hs-rs-c") + dot(pts[0][0], pts[0][1], 11, "hs-rs");
      if (o.routeEnd) { var e1 = pts[pts.length - 1]; s += dot(e1[0], e1[1], 16, "hs-re-c") + dot(e1[0], e1[1], 11, "hs-re"); }
    }
    // 계단 이름표 ('▲ 2층' · '▼ 1층') · 길이 이 계단을 지날 때는 '계단으로 N층' 안내가 대신해요
    var note = o.stairNote, hot = note ? stairNear(D, note.x, note.y) : -1;
    D.stairs.forEach(function (w, i) {
      if (isRim(D, i) || i === hot || o.stairLabels === false || shapeOf(D, i) >= 0) return;
      var I = stairInfo(D, i), q = P(D, I.hi[0], I.hi[1], STH + 2);
      var kd = stairKind(DATA, floor, i);
      s += pxg(q[0], q[1] - 9, stairTag(kd === "up" ? "▲ 2층" : kd === "down" ? "▼ 1층" : "계단"), "hs-stl", 1, 0, ' style="pointer-events:none"');
    });
    // L · T 모양 이름표: 1층 = 줄기(1층 입구) 끝에 '▲ 2층' 하나 + (T) 양쪽 줄 위쪽 끝에 작은 표시 · 2층 = 2층 입구 끝마다 '▼ 1층'
    var hotShape = hot >= 0 ? shapeOf(D, hot) : -1;
    (D.stairShapes || []).forEach(function (sh, k) {
      if (o.stairLabels === false || k === hotShape) return;
      (floor === 1 ? sh.in1 : sh.in2).forEach(function (pt) { var q = P(D, pt[0], pt[1], STH + 2); s += pxg(q[0], q[1] - 9, stairTag(floor === 1 ? "▲ 2층" : "▼ 1층"), "hs-stl", 1, 0, ' style="pointer-events:none"'); });
      if (floor === 1 && sh.shape === "T") sh.in2.forEach(function (pt) { var q = P(D, pt[0], pt[1], STH + 1); s += pxg(q[0], q[1], '<circle r="5"/><path d="M0 -3 L3.2 1.8 L-3.2 1.8z"/>', "hs-stend", 1, 0, ' style="pointer-events:none"'); });
    });
    if (hot >= 0) {
      var hw = D.stairs[hot], hp = [[hw[0], hw[1]], [hw[0] + hw[2], hw[1]], [hw[0] + hw[2], hw[1] + hw[3]], [hw[0], hw[1] + hw[3]]].map(function (q) { return P(D, q[0], q[1], STH + 0.6); });
      if (hotShape >= 0) D.stairShapes[hotShape].idx.forEach(function (ix) { var r = D.stairs[ix]; s += '<polygon points="' + S(rpts(D, r, STH + 0.6)) + '" class="hs-stair-hot"/>'; });
      else s += '<polygon points="' + S(hp) + '" class="hs-stair-hot"/>';
      var hi = hotShape >= 0 ? (floor === 1 ? D.stairShapes[hotShape].in1[0] : D.stairShapes[hotShape].in2[0]) : stairInfo(D, hot).hi, hq = P(D, hi[0], hi[1], STH + 2);
      s += pxg(hq[0], hq[1] - 11, stairTag(note.txt, 1), "hs-stl hs-stl-hot", 1, 0, ' style="pointer-events:none"');
    }
    D.facilities.forEach(function (m, i) {
      var c = P(D, m[2], m[3], 10), txt = m[0] === "gate" ? m[1].replace(/\D/g, "") : "";
      s += pxg(c[0], c[1], '<rect x="-6" y="-6" width="36" height="36" fill="transparent"/>' + badge(m[0], txt, o.hm === i), "hs-f", 1, 12, ' data-f="' + i + '"');
    });
    if (o.you) { var yp = P(D, o.you[0], o.you[1], ZH + 2); s += dot(yp[0], yp[1], 22, "hs-you-c") + dot(yp[0], yp[1], 15, "hs-you"); }
    if (o.bubble) { var bb = D.booths[o.bubble.i]; if (bb) { var bp = P(D, bb[2] + bb[4] / 2, bb[3] + bb[5] / 2, ZH + 2); s += pxg(bp[0], bp[1], bubble(o.bubble.txt), "hs-bub", 1, 0); } }
    return s;
  }
  // 한 번에 (범례의 작은 심볼 · 시험용): 세 층을 이어 붙여요
  function svg(DATA, floor, o) {
    o = o || {};
    return base(DATA, floor, o) + textLayer(DATA, floor, o).svg + overlay(DATA, floor, o);
  }
  function viewBox(vz, cx, cy) { var w = VW / vz, h = VH / vz; return (cx - w / 2).toFixed(1) + " " + (cy - h / 2).toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1); }
  // 시설 id (QR · 주소 ?from= 에 써요): 출입구 03 → gate03 · 정문 → main · 후문 → rear · 그 밖은 종류+번호
  function facId(floor, f, i) {
    if (f[0] === "gate") return "gate" + f[1].replace(/\D/g, "");
    if (f[0] === "door") return f[1].indexOf("정문") >= 0 ? "main" : f[1].indexOf("후문") >= 0 ? "rear" : "door" + i;
    return f[0] + (floor === 1 && f[0] === "cafe" ? "" : i);
  }
  g.HSJ = { setRot: setRot, rot: getRot, unP: unP, stairInfo: stairInfo, stairPath: stairPath, PIT: PIT, stairKind: stairKind, stairPair: stairPair, shapeOf: shapeOf, legsOf: legsOf, stairNear: stairNear, isRim: isRim, STH: STH, COL: COL, FNAME: FNAME, VW: VW, VH: VH, ZH: ZH, P: P, K: K, svg: svg, base: base, text: textLayer, overlay: overlay, bounds: bounds, bounds2: bounds2, meta: meta, lanes: lanes, bubble: bubble, pxg: pxg, badge: badge, viewBox: viewBox, match: match, find: find, label: label, facId: facId, esc: esc, tw: tw };
})(window);

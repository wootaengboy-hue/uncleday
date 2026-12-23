/* 한시장 호수 지도 · 그리기 엔진 (화면 · 네트워크 코드 없음 · 문자열만 만들어요)
   등각투영(쿼터뷰) · 뒤에서 앞으로 그리기 · 호수 검색 · 시설 심볼.
   쓰는 곳: hsj-ui.js (화면) · hsj-route.js (길 찾기는 같은 좌표를 읽어요)
   좌표는 평면도 px (data/hansijang.json).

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
  var VW = 380, VH = 260, ZH = 3;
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
  // 평면도 → 화면 (z = 높이)
  function K(D) { return 340 / (D.size[0] + D.size[1]); }
  function P(D, x, y, z) { var k = K(D); return [(x - y) * k + D.size[1] * k + 20, (x + y) * k / 2 + 30 - (z || 0)]; }
  function S(a) { return a.map(function (p) { return f1(p[0]) + "," + f1(p[1]); }).join(" "); }
  function blk(D, x, y, w, h, z, fill, st, extra, attr) {
    var a = P(D, x, y, z), b = P(D, x + w, y, z), c = P(D, x + w, y + h, z), d = P(D, x, y + h, z), e = P(D, x, y + h, 0), f = P(D, x + w, y + h, 0), gg = P(D, x + w, y, 0);
    var sty = 'style="fill:' + fill + ";stroke:" + st + ';stroke-width:0.4"';
    return "<g" + (attr || "") + (extra || "") + '><polygon points="' + S([a, b, c, d]) + '" ' + sty + '/><polygon points="' + S([d, c, f, e]) + '" ' + sty + '/><polygon points="' + S([b, c, f, gg]) + '" ' + sty + '/><polygon points="' + S([d, c, f, e]) + '" style="fill:#000;fill-opacity:.1;stroke:none"/><polygon points="' + S([b, c, f, gg]) + '" style="fill:#000;fill-opacity:.2;stroke:none"/></g>';
  }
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
    if (D._bb) return D._bb;
    var W = D.size[0], H = D.size[1], pts = [P(D, 0, 0, 0), P(D, W, 0, 0), P(D, W, H, 0), P(D, 0, H, 0)];
    D.booths.forEach(function (b) { pts.push(P(D, b[2], b[3], ZH), P(D, b[2] + b[4], b[3] + b[5], 0), P(D, b[2], b[3] + b[5], 0), P(D, b[2] + b[4], b[3], ZH)); });
    D.facilities.forEach(function (m) { pts.push(P(D, m[2], m[3], 10)); });
    var x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    pts.forEach(function (p) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); });
    var mx = 12, my = 12;   // 작은 여백 (시설 아이콘이 가장자리에 걸치지 않게)
    D._bb = { x: x0 - mx, y: y0 - my - 4, w: x1 - x0 + 2 * mx, h: y1 - y0 + 2 * my + 4 };
    return D._bb;
  }
  // 두 층의 범위를 합쳐서 (층을 바꿔도 지도 크기가 안 변하게)
  function bounds2(DATA) {
    var a = bounds(DATA[1]), b = bounds(DATA[2]), x0 = Math.min(a.x, b.x), y0 = Math.min(a.y, b.y), x1 = Math.max(a.x + a.w, b.x + b.w), y1 = Math.max(a.y + a.h, b.y + b.h);
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }

  /* ── base: 바닥 · 벽 · 호수 칸 · 계단 ── */
  function base(DATA, floor, o) {
    o = o || {};
    var D = DATA[floor], s = "", W = D.size[0], H = D.size[1], fcat = o.fcat == null ? -1 : o.fcat;
    s += '<polygon points="' + S([P(D, 0, 0), P(D, W, 0), P(D, W, H), P(D, 0, H)]) + '" class="hs-floor"/>';
    D.walls.forEach(function (w) { s += blk(D, w[0], w[1], w[2], w[3], 2, "#D9C7AC", "#BFA982", "", ""); });
    if (floor === 2) s += blk(D, 822, 150, 28, 495, 2, "#C9D0E3", "#7A86A8", "", "");
    D.stairs.forEach(function (w, i) { var rim = D.stairsNames[i].indexOf("난간") >= 0; s += blk(D, w[0], w[1], w[2], w[3], rim ? 1 : 2, "#8E9AC0", "#4A5578", rim ? ' style="opacity:.45"' : "", ' data-s="' + i + '"'); });
    var L = D.booths.map(function (b, i) { return { b: b, i: i }; }).sort(function (p, q) { return (p.b[2] + p.b[3] + (p.b[4] + p.b[5]) / 2) - (q.b[2] + q.b[3] + (q.b[4] + q.b[5]) / 2); });
    L.forEach(function (ob) {
      var b = ob.b, c = COL[floor][b[1]], dim = fcat >= 0 && b[1] !== fcat;
      s += blk(D, b[2] + 1, b[3] + 1, b[4] - 2, b[5] - 2, ZH, c[0], c[1], dim ? ' style="opacity:.18"' : "", ' class="hs-b" data-i="' + ob.i + '"');
    });
    return s;
  }

  /* ── text: 호수 번호 ──
     칸 윗면(마름모) 안에 글자가 들어가는 가장 큰 크기(12→8px)를 골라요. 8px 에도 안 들어가면 그 칸은 비워요.
     너무 많은 칸이 비면(멀리서 볼 때) 통로(줄)마다 번호 범위 하나씩만 보여요. */
  function meta(D) {
    if (D._meta) return D._meta;
    var k = K(D);
    D._meta = D.booths.map(function (b) {
      var c = P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, ZH), dW = (b[4] + b[5] - 4) * k;
      return { cx: c[0], cy: c[1], dW: dW, dH: dW / 2 };
    });
    return D._meta;
  }
  function tw(t, fs) { var w = 0; for (var i = 0; i < t.length; i++) { var ch = t.charCodeAt(i); w += (ch >= 48 && ch <= 57) ? 0.6 : (ch === 45 || ch === 126) ? 0.42 : 1; } return w * fs; }
  function fitFont(txt, m, ppu) {
    var dW = m.dW * ppu, dH = m.dH * ppu;
    for (var fs = 12; fs >= 8; fs--) if (tw(txt, fs) / dW + 0.72 * fs / dH <= 1) return fs;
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
      var pts = o.route.map(function (p) { return P(D, p[0], p[1], ZH + 1); });
      s += '<polyline points="' + S(pts) + '" class="hs-route-c"/><polyline points="' + S(pts) + '" class="hs-route"/>';
      if (o.routeStart) s += dot(pts[0][0], pts[0][1], 16, "hs-rs-c") + dot(pts[0][0], pts[0][1], 11, "hs-rs");
      if (o.routeEnd) { var e1 = pts[pts.length - 1]; s += dot(e1[0], e1[1], 16, "hs-re-c") + dot(e1[0], e1[1], 11, "hs-re"); }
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
  g.HSJ = { COL: COL, FNAME: FNAME, VW: VW, VH: VH, ZH: ZH, P: P, K: K, svg: svg, base: base, text: textLayer, overlay: overlay, bounds: bounds, bounds2: bounds2, meta: meta, lanes: lanes, bubble: bubble, pxg: pxg, badge: badge, viewBox: viewBox, match: match, find: find, label: label, facId: facId, esc: esc, tw: tw };
})(window);

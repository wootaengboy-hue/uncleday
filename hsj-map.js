/* 한시장 호수 지도 · 그리기 엔진 (화면 · 네트워크 코드 없음 · 문자열만 만들어요)
   등각투영(쿼터뷰) · 뒤에서 앞으로 그리기 · 호수 검색 · 시설 심볼.
   쓰는 곳: hsj-ui.js (화면) · hsj-route.js (길 찾기는 같은 좌표를 읽어요)
   좌표는 평면도 px (data/hansijang.json) · 위쪽 화면 비율은 viewBox 380x260 */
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
  function S(a) { return a.map(function (p) { return p[0].toFixed(1) + "," + p[1].toFixed(1); }).join(" "); }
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
  /* 한 층을 그려요.
     o = {hl: 선택한 호수 번호(index), hm: 선택한 시설 index, fcat: 구역 거름(-1 없음), vz: 확대, marks:[{i, cls}] 호수 표시, route:[[x,y],...] 평면도 점들, you:[x,y], fc:{호수키:'open'} (관리자 전용 표시), stallSet:{호수키:1} 상점 정보 있는 칸 } */
  function svg(DATA, floor, o) {
    o = o || {};
    var D = DATA[floor], s = "", W = D.size[0], H = D.size[1], vz = o.vz || 1, fcat = o.fcat == null ? -1 : o.fcat;
    s += '<polygon points="' + S([P(D, 0, 0), P(D, W, 0), P(D, W, H), P(D, 0, H)]) + '" class="hs-floor"/>';
    D.walls.forEach(function (w) { s += blk(D, w[0], w[1], w[2], w[3], 2, "#D9C7AC", "#BFA982", "", ""); });
    if (floor === 2) s += blk(D, 822, 150, 28, 495, 2, "#C9D0E3", "#7A86A8", "", "");
    D.stairs.forEach(function (w, i) { var rim = D.stairsNames[i].indexOf("난간") >= 0; s += blk(D, w[0], w[1], w[2], w[3], rim ? 1 : 2, "#8E9AC0", "#4A5578", rim ? ' style="opacity:.45"' : "", ' data-s="' + i + '"'); });
    var L = D.booths.map(function (b, i) { return { b: b, i: i }; }).sort(function (p, q) { return (p.b[2] + p.b[3] + (p.b[4] + p.b[5]) / 2) - (q.b[2] + q.b[3] + (q.b[4] + q.b[5]) / 2); });
    L.forEach(function (ob) {
      var b = ob.b, c = COL[floor][b[1]], dim = fcat >= 0 && b[1] !== fcat, key = floor + ":" + b[0];
      var st = (dim ? "opacity:.18;" : "");
      s += blk(D, b[2] + 1, b[3] + 1, b[4] - 2, b[5] - 2, ZH, c[0], c[1], ' style="' + st + '"', ' class="hs-b' + (o.fc && o.fc[key] ? " hs-fc" : "") + '" data-i="' + ob.i + '"');
    });
    // 관리자 전용 표시(현장 확인 필요)와 상점 정보 있는 칸 점
    if (o.fc) D.booths.forEach(function (b) { if (o.fc[floor + ":" + b[0]]) { var c = P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, ZH + 1); s += '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + (2.6 / Math.pow(vz, .4)).toFixed(2) + '" class="hs-fcdot"/>'; } });
    if (o.stallSet) D.booths.forEach(function (b) { if (o.stallSet[floor + ":" + b[0]]) { var c = P(D, b[2] + b[4] - 4, b[3] + 4, ZH + 1); s += '<circle cx="' + c[0].toFixed(1) + '" cy="' + c[1].toFixed(1) + '" r="' + (1.6 / Math.pow(vz, .4)).toFixed(2) + '" class="hs-sdot"/>'; } });
    (o.marks || []).forEach(function (m) {
      var b = D.booths[m.i]; if (!b) return;
      var a = P(D, b[2], b[3], ZH + 1), c = P(D, b[2] + b[4], b[3], ZH + 1), d = P(D, b[2] + b[4], b[3] + b[5], ZH + 1), e = P(D, b[2], b[3] + b[5], ZH + 1);
      s += '<polygon points="' + S([a, c, d, e]) + '" class="' + m.cls + '" style="stroke-width:' + (2 / vz).toFixed(2) + '"/>';
    });
    if (o.route && o.route.length > 1) {
      var pts = o.route.map(function (p) { return P(D, p[0], p[1], ZH + 1); });
      s += '<polyline points="' + S(pts) + '" class="hs-route" style="stroke-width:' + (3 / Math.pow(vz, .6)).toFixed(2) + '"/>';
      var e0 = pts[0], e1 = pts[pts.length - 1], rr = (3.6 / Math.pow(vz, .6)).toFixed(2);
      s += '<circle cx="' + e0[0].toFixed(1) + '" cy="' + e0[1].toFixed(1) + '" r="' + rr + '" class="hs-rs"/><circle cx="' + e1[0].toFixed(1) + '" cy="' + e1[1].toFixed(1) + '" r="' + rr + '" class="hs-re"/>';
    }
    var sz = 11 / Math.pow(vz, 0.55);
    D.facilities.forEach(function (m, i) {
      var c = P(D, m[2], m[3], 10), txt = m[0] === "gate" ? m[1].replace(/\D/g, "") : "";
      s += '<g data-f="' + i + '" class="hs-f" transform="translate(' + (c[0] - sz / 2).toFixed(2) + " " + (c[1] - sz / 2).toFixed(2) + ") scale(" + (sz / 24).toFixed(4) + ')">' + badge(m[0], txt, o.hm === i) + "</g>";
      if (vz >= 2.5 && m[0] !== "gate") s += '<text class="hs-t" style="font-size:' + (11 / vz).toFixed(2) + 'px" x="' + c[0].toFixed(1) + '" y="' + (c[1] - sz / 2 - 3 / vz).toFixed(1) + '" text-anchor="middle">' + esc(m[1]) + "</text>";
    });
    if (vz >= 3.5) { var fs = (11 / vz).toFixed(2); D.booths.forEach(function (b) { if (fcat >= 0 && b[1] !== fcat) return; var c = P(D, b[2] + b[4] / 2, b[3] + b[5] / 2, ZH); s += '<text class="hs-t" style="font-size:' + fs + 'px" x="' + c[0].toFixed(1) + '" y="' + c[1].toFixed(1) + '" text-anchor="middle" dominant-baseline="central">' + esc(b[0]) + "</text>"; }); }
    if (o.you) { var yp = P(D, o.you[0], o.you[1], ZH + 2); s += '<circle cx="' + yp[0].toFixed(1) + '" cy="' + yp[1].toFixed(1) + '" r="' + (4.5 / Math.pow(vz, .6)).toFixed(2) + '" class="hs-you"/>'; }
    return s;
  }
  function viewBox(vz, cx, cy) { var w = VW / vz, h = VH / vz; return (cx - w / 2).toFixed(1) + " " + (cy - h / 2).toFixed(1) + " " + w.toFixed(1) + " " + h.toFixed(1); }
  // 시설 id (QR · 주소 ?from= 에 써요): 출입구 03 → gate03 · 정문 → main · 후문 → rear · 그 밖은 종류+번호
  function facId(floor, f, i) {
    if (f[0] === "gate") return "gate" + f[1].replace(/\D/g, "");
    if (f[0] === "door") return f[1].indexOf("정문") >= 0 ? "main" : f[1].indexOf("후문") >= 0 ? "rear" : "door" + i;
    return f[0] + (floor === 1 && f[0] === "cafe" ? "" : i);
  }
  g.HSJ = { COL: COL, FNAME: FNAME, VW: VW, VH: VH, ZH: ZH, P: P, K: K, svg: svg, viewBox: viewBox, match: match, find: find, label: label, facId: facId, esc: esc };
})(window);

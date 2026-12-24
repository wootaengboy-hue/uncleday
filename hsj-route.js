/* 한시장 길 찾기 · 격자 위 최단 경로 (화면 코드 없음 · 지도 그리기와 따로)
   호수 칸 · 벽 · 난간은 막힌 칸, 복도 · 계단은 지나는 칸. 같은 이름 계단이 1층 · 2층을 이어요.
   쓰는 법: var R = HSJR.build(DATA); R.route({f:1,x,y}, {f:2,booth:idx})  → {ok, steps:[{f,pts:[[x,y]..]}], stairs:[이름..]}
   거리를 m · 시간으로 바꾸지 않아요 (실측 자료가 없음) */
(function (g) {
  "use strict";
  var C = 5; // 격자 한 칸 px
  function Heap() { this.a = []; }
  Heap.prototype.push = function (k, v) { var a = this.a, i = a.length; a.push([k, v]); while (i > 0) { var p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; var t = a[p]; a[p] = a[i]; a[i] = t; i = p; } };
  Heap.prototype.pop = function () { var a = this.a, top = a[0], last = a.pop(); if (a.length) { a[0] = last; var i = 0, n = a.length; for (;;) { var l = 2 * i + 1, r = l + 1, m = i; if (l < n && a[l][0] < a[m][0]) m = l; if (r < n && a[r][0] < a[m][0]) m = r; if (m === i) break; var t = a[m]; a[m] = a[i]; a[i] = t; i = m; } } return top; };
  Heap.prototype.size = function () { return this.a.length; };

  function build(DATA) {
    var F = {}, off = {}, total = 0;
    [1, 2].forEach(function (f) {
      var D = DATA[f], w = Math.ceil(D.size[0] / C), h = Math.ceil(D.size[1] / C), blk = new Uint8Array(w * h), stairId = new Int16Array(w * h).fill(-1);
      function fill(r, val, id) {
        var x0 = Math.max(0, Math.floor(r[0] / C)), x1 = Math.min(w - 1, Math.ceil((r[0] + r[2]) / C) - 1), y0 = Math.max(0, Math.floor(r[1] / C)), y1 = Math.min(h - 1, Math.ceil((r[1] + r[3]) / C) - 1);
        for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) { var cx = x * C + C / 2, cy = y * C + C / 2; if (cx >= r[0] && cx < r[0] + r[2] && cy >= r[1] && cy < r[1] + r[3]) { blk[y * w + x] = val; if (id != null) stairId[y * w + x] = id; } }
      }
      D.walls.forEach(function (r) { fill(r, 1); });
      if (f === 2) fill([822, 150, 28, 495], 1); // 수선부스 띠(추정 위치)
      D.booths.forEach(function (b) { fill([b[2], b[3], b[4], b[5]], 1); });
      var inShape = {}; (D.stairShapes || []).forEach(function (sh) { sh.idx.forEach(function (ix) { inShape[ix] = 1; }); });
      D.stairs.forEach(function (r, i) { var rail = D.stairsNames[i].indexOf("난간") >= 0; fill(r, rail || inShape[i] ? 1 : 0, rail || inShape[i] ? null : i); });
      // L · T 모양 계단: 계단 칸 전체는 막고, 2층 입구(in2) 쪽 끝만 열어요 (직선으로 가로질러 계단 한가운데로 들어가지 않고 입구로만 · 그 안은 걷기 연출이 모양을 따라가요)
      (D.stairShapes || []).forEach(function (sh) {
        (f === 1 ? sh.in1 : sh.in2).forEach(function (p) {
          sh.flights.forEach(function (fl, j) {
            var lo = f === 1 ? fl.a : fl.b, up = f === 1 ? fl.b : fl.a;   // lo = 이 층에서 계단에 들어서는 끝 · up = 반대쪽 끝
            if (Math.hypot(lo[0] - p[0], lo[1] - p[1]) > 1) return;
            var r = D.stairs[sh.idx[j]], e = 10, horiz = fl.a[1] === fl.b[1];
            if (horiz) fill([lo[0] > up[0] ? r[0] + r[2] - e : r[0], r[1], e, r[3]], 0); else fill([r[0], lo[1] > up[1] ? r[1] + r[3] - e : r[1], r[2], e], 0);
            // 입구 바깥 10px: 마당 테두리(난간)에 계단이 닿는 곳은 거기가 2층 바닥으로 나가는 문이라 난간 칸만 열어요 (가게 · 벽은 다시 막음)
            if (horiz) fill([lo[0] > up[0] ? r[0] + r[2] : r[0] - e, r[1], e, r[3]], 0); else fill([r[0], lo[1] > up[1] ? r[1] + r[3] : r[1] - e, r[2], e], 0);
          });
          if (sh.pad && f === 2) { var pr = D.stairs[sh.idx[sh.flights.length + 1]]; if (p[0] >= pr[0] && p[0] <= pr[0] + pr[2] && p[1] >= pr[1] && p[1] <= pr[1] + pr[3]) fill(pr, 0); }
        });
      });
      D.walls.forEach(function (r) { fill(r, 1); }); if (f === 2) fill([822, 150, 28, 495], 1); D.booths.forEach(function (b) { fill([b[2], b[3], b[4], b[5]], 1); });   // 입구 바깥을 연 자리에 가게 · 벽이 있으면 다시 막음
      F[f] = { w: w, h: h, blk: blk, stairId: stairId, D: D }; off[f] = total; total += w * h;
    });
    function idx(f, x, y) { return off[f] + y * F[f].w + x; }
    function cellOf(f, px, py) { return [Math.min(F[f].w - 1, Math.max(0, Math.floor(px / C))), Math.min(F[f].h - 1, Math.max(0, Math.floor(py / C)))]; }
    // 가장 가까운 지나는 칸 (바깥 점은 가장자리에서 시작)
    function snap(f, px, py) {
      var c = cellOf(f, px, py), Ff = F[f], best = null, bd = 1e9;
      for (var r = 0; r < 40 && !best; r++) for (var dy = -r; dy <= r; dy++) for (var dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        var x = c[0] + dx, y = c[1] + dy; if (x < 0 || y < 0 || x >= Ff.w || y >= Ff.h || Ff.blk[y * Ff.w + x]) continue;
        var d = dx * dx + dy * dy; if (d < bd) { bd = d; best = [x, y]; }
      }
      return best;
    }
    // 같은 이름 계단 = 층 이동 길
    var links = {}; // node → [[node, cost]]
    function addLink(a, b, cost) { (links[a] = links[a] || []).push([b, cost]); (links[b] = links[b] || []).push([a, cost]); }
    var names1 = F[1].D.stairsNames, names2 = F[2].D.stairsNames, stairPairs = [];
    var shapedIdx2 = {}; (F[2].D.stairShapes || []).forEach(function (sh) { sh.idx.forEach(function (ix) { shapedIdx2[ix] = 1; }); });
    var shaped1 = {}; (F[1].D.stairShapes || []).forEach(function (sh) { sh.idx.forEach(function (ix) { shaped1[ix] = 1; }); });
    names1.forEach(function (n1, i) {
      if (shaped1[i]) return;
      var r1 = F[1].D.stairs[i], s1 = snap(1, r1[0] + r1[2] / 2, r1[1] + r1[3] / 2);
      names2.forEach(function (n2, j) {
        if (n2 !== n1 || n2.indexOf("난간") >= 0 || shapedIdx2[j]) return;
        var r2 = F[2].D.stairs[j], s2 = snap(2, r2[0] + r2[2] / 2, r2[1] + r2[3] / 2);
        if (s1 && s2) { addLink(idx(1, s1[0], s1[1]), idx(2, s2[0], s2[1]), 14); stairPairs.push({ name: n1, a: idx(1, s1[0], s1[1]), b: idx(2, s2[0], s2[1]) }); }
      });
    });
    // L · T 모양 2층 계단: 1층 같은 이름 계단과 이어요 · 2층 쪽은 입구(in2)마다 하나 (T 는 두 곳 → 목적지에 가까운 쪽 줄로)
    (F[2].D.stairShapes || []).forEach(function (sh) {
      var sh1 = (F[1].D.stairShapes || []).filter(function (q) { return q.name === sh.name; })[0];
      if (sh1) {   // 1층에도 같은 모양이 있어요 → 1층 입구(in1)에서 2층 입구(in2)로
        var q1 = sh1.in1[0], c1 = snap(1, q1[0], q1[1]); if (!c1) return;
        sh.in2.forEach(function (p) { var s2 = snap(2, p[0], p[1]); if (s2) { addLink(idx(1, c1[0], c1[1]), idx(2, s2[0], s2[1]), 14); stairPairs.push({ name: sh.name, a: idx(1, c1[0], c1[1]), b: idx(2, s2[0], s2[1]), in2: p }); } });
        return;
      }
      names1.forEach(function (n1, i) {
        if (n1 !== sh.name) return;
        var r1 = F[1].D.stairs[i], s1 = snap(1, r1[0] + r1[2] / 2, r1[1] + r1[3] / 2); if (!s1) return;
        sh.in2.forEach(function (p) { var s2 = snap(2, p[0], p[1]); if (s2) { addLink(idx(1, s1[0], s1[1]), idx(2, s2[0], s2[1]), 14); stairPairs.push({ name: n1, a: idx(1, s1[0], s1[1]), b: idx(2, s2[0], s2[1]), in2: p }); } });
      });
    });
    function fOf(n) { return n >= off[2] ? 2 : 1; }
    function xy(n) { var f = fOf(n), l = n - off[f]; return [f, l % F[f].w, (l / F[f].w) | 0]; }
    var DIRS = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, 1.414], [1, -1, 1.414], [-1, 1, 1.414], [-1, -1, 1.414]];
    // 다익스트라: 시작 칸 → 목표 칸 집합 (끝나면 경로) · all=true 면 도달 가능한 칸 전부
    function search(start, goalSet, all) {
      var dist = new Float64Array(total).fill(Infinity), prev = new Int32Array(total).fill(-1), H = new Heap();
      dist[start] = 0; H.push(0, start);
      var found = -1;
      while (H.size()) {
        var t = H.pop(), d = t[0], n = t[1]; if (d > dist[n]) continue;
        if (!all && goalSet && goalSet[n]) { found = n; break; }
        var q = xy(n), f = q[0], x = q[1], y = q[2], Ff = F[f];
        for (var k = 0; k < 8; k++) {
          var nx = x + DIRS[k][0], ny = y + DIRS[k][1]; if (nx < 0 || ny < 0 || nx >= Ff.w || ny >= Ff.h) continue;
          if (Ff.blk[ny * Ff.w + nx]) continue;
          if (DIRS[k][2] > 1 && (Ff.blk[y * Ff.w + nx] || Ff.blk[ny * Ff.w + x])) continue; // 모서리 가로지르기 금지
          var m = off[f] + ny * Ff.w + nx, nd = d + DIRS[k][2]; if (nd < dist[m]) { dist[m] = nd; prev[m] = n; H.push(nd, m); }
        }
        var L = links[n]; if (L) for (var j = 0; j < L.length; j++) { var nd2 = d + L[j][1]; if (nd2 < dist[L[j][0]]) { dist[L[j][0]] = nd2; prev[L[j][0]] = n; H.push(nd2, L[j][0]); } }
      }
      return { dist: dist, prev: prev, found: found };
    }
    // 호수 칸 둘레의 지나는 칸 (입구 후보)
    function ring(f, bi) {
      var b = F[f].D.booths[bi], Ff = F[f], out = {}, n = 0;
      var x0 = Math.floor(b[2] / C) - 1, x1 = Math.ceil((b[2] + b[4]) / C), y0 = Math.floor(b[3] / C) - 1, y1 = Math.ceil((b[3] + b[5]) / C);
      for (var y = y0; y <= y1; y++) for (var x = x0; x <= x1; x++) {
        if (x < 0 || y < 0 || x >= Ff.w || y >= Ff.h || Ff.blk[y * Ff.w + x]) continue;
        var inX = x >= x0 + 1 && x <= x1 - 1, inY = y >= y0 + 1 && y <= y1 - 1; if (inX && inY) continue; // 안쪽(호수 칸) 제외
        var cx = x * C + C / 2, cy = y * C + C / 2; if (cx >= b[2] && cx < b[2] + b[4] && cy >= b[3] && cy < b[3] + b[5]) continue;
        out[off[f] + y * Ff.w + x] = 1; n++;
      }
      return n ? out : null;
    }
    function pointsOf(path) { // 노드열 → 층마다 점열
      var steps = [], cur = null, stairs = [];
      path.forEach(function (n, i) {
        var q = xy(n), px = q[1] * C + C / 2, py = q[2] * C + C / 2;
        if (!cur || cur.f !== q[0]) { if (cur) { var pn = xy(path[i - 1]); stairs.push(stairName(path[i - 1], n)); } cur = { f: q[0], pts: [] }; steps.push(cur); }
        cur.pts.push([px, py]);
      });
      steps.forEach(function (s) { s.pts = simplify(s.pts); });
      return { steps: steps, stairs: stairs };
    }
    function stairName(a, b) { for (var i = 0; i < stairPairs.length; i++) { var p = stairPairs[i]; if ((p.a === a && p.b === b) || (p.a === b && p.b === a)) return p.name; } return "계단"; }
    function simplify(pts) {
      if (pts.length < 3) return pts; var o = [pts[0]];
      for (var i = 1; i < pts.length - 1; i++) { var a = o[o.length - 1], b = pts[i], c = pts[i + 1]; if ((b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) !== 0) o.push(b); }
      o.push(pts[pts.length - 1]); return o;
    }
    // from {f,x,y} → to {f,booth} 또는 {f,x,y}
    function route(from, to) {
      var s = snap(from.f, from.x, from.y); if (!s) return { ok: false, why: "start" };
      var goal = null;
      if (to.booth != null) goal = ring(to.f, to.booth);
      else { var t = snap(to.f, to.x, to.y); if (t) { goal = {}; goal[idx(to.f, t[0], t[1])] = 1; } }
      if (!goal) return { ok: false, why: "goal" };
      var r = search(idx(from.f, s[0], s[1]), goal, false);
      if (r.found < 0) return { ok: false, why: "unreachable" };
      var path = [], n = r.found; while (n >= 0) { path.push(n); n = r.prev[n]; } path.reverse();
      var o = pointsOf(path); o.ok = true; o.cells = path.length; return o;
    }
    // 연결 점검: 시작점들에서 닿는 호수 칸 수
    function stats(starts) {
      var reach = new Uint8Array(total);
      starts.forEach(function (st) { var s = snap(st.f, st.x, st.y); if (!s) return; var r = search(idx(st.f, s[0], s[1]), null, true); for (var i = 0; i < total; i++) if (r.dist[i] < Infinity) reach[i] = 1; });
      var res = { 1: { n: 0, bad: [] }, 2: { n: 0, bad: [] } };
      [1, 2].forEach(function (f) { F[f].D.booths.forEach(function (b, bi) { res[f].n++; var rg = ring(f, bi), ok = false; if (rg) for (var k in rg) if (reach[k]) { ok = true; break; } if (!ok) res[f].bad.push(b[0]); }); });
      return res;
    }
    // 두 점 사이 직선이 막힌 칸(호수 · 벽 · 난간)을 안 지나는지 (걷기 연출에서 길을 곧게 펼 때만 써요 · 길 계산에는 영향 없음)
    function clear(f, ax, ay, bx, by) {
      var Ff = F[f], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, n = Math.max(1, Math.ceil(L / (C / 3))), nx = -dy / L * 1.6, ny = dx / L * 1.6;
      for (var i = 0; i <= n; i++) {
        var t = i / n, px = ax + dx * t, py = ay + dy * t;
        for (var o = -1; o <= 1; o++) { var c = cellOf(f, px + nx * o, py + ny * o); if (Ff.blk[c[1] * Ff.w + c[0]]) return false; }
      }
      return true;
    }
    return { route: route, snap: snap, stats: stats, clear: clear, links: stairPairs };
  }
  g.HSJR = { build: build, CELL: C };
})(window);

/* 한시장 내 위치 (stage 5): 위치 기준점(지도의 점 ↔ 위도 · 경도) 3개 이상이 있을 때만 [📍 내 위치] 버튼이 나타나요.
   버튼을 눌렀을 때만 위치를 한 번 읽고, 기기 안에서 계산해 지도 위 점으로만 보여 줘요 (저장 · 전송 없음).
   층은 위치만으로 알 수 없어서 보고 있는 층에 표시해요. 시장 밖이면 점을 찍지 않아요. */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, M = null;
    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
    // 최소제곱 아핀: (lng·cos(lat0), lat) → (x, y)
    function fit(refs) {
      var lat0 = refs.reduce(function (a, r) { return a + r.lat; }, 0) / refs.length, kx = Math.cos(lat0 * Math.PI / 180);
      var P = refs.map(function (r) { return [r.lng * kx, r.lat, r.x, r.y]; });
      function solve(ti) { // [u v 1]·[a b c] = t  의 정규방정식
        var A = [[0, 0, 0], [0, 0, 0], [0, 0, 0]], B = [0, 0, 0];
        P.forEach(function (p) { var v = [p[0], p[1], 1]; for (var i = 0; i < 3; i++) { for (var j = 0; j < 3; j++) A[i][j] += v[i] * v[j]; B[i] += v[i] * p[ti]; } });
        for (var i = 0; i < 3; i++) { // 가우스 소거
          var m = i; for (var k = i + 1; k < 3; k++) if (Math.abs(A[k][i]) > Math.abs(A[m][i])) m = k;
          var t = A[i]; A[i] = A[m]; A[m] = t; var tb = B[i]; B[i] = B[m]; B[m] = tb;
          if (Math.abs(A[i][i]) < 1e-18) return null;
          for (var k2 = i + 1; k2 < 3; k2++) { var f = A[k2][i] / A[i][i]; for (var j = i; j < 3; j++) A[k2][j] -= f * A[i][j]; B[k2] -= f * B[i]; }
        }
        var x = [0, 0, 0]; for (var i2 = 2; i2 >= 0; i2--) { var s = B[i2]; for (var j2 = i2 + 1; j2 < 3; j2++) s -= A[i2][j2] * x[j2]; x[i2] = s / A[i2][i2]; } return x;
      }
      var cx = solve(2), cy = solve(3); if (!cx || !cy) return null; // 점이 한 줄에 놓이면 계산 못 함
      return function (lat, lng) { var u = lng * kx, v = lat; return [cx[0] * u + cx[1] * v + cx[2], cy[0] * u + cy[1] * v + cy[2]]; };
    }
    U.gps = { fit: fit, model: function () { return M; } };
    function msg(t) { var e = document.getElementById("hsErr"); if (e) e.textContent = t; }
    // 위치를 한 번 읽어 지도 좌표로 (cb(xy, err) · xy 는 시장 안일 때만 · err: 'none' 기능 없음 · 1 거부 · 'out' 시장 밖 · 'noref' 기준점 없음 · 그 밖 오류) · 저장 · 전송 없음
    function locateXY(cb) {
      if (!navigator.geolocation) { cb(null, "none"); return; }
      if (!M) { cb(null, "noref"); return; }
      navigator.geolocation.getCurrentPosition(function (p) {
        var xy = M(p.coords.latitude, p.coords.longitude), W = U.data[1].size[0], H = U.data[1].size[1], mg = 60;
        if (!(xy[0] > -mg && xy[1] > -mg && xy[0] < W + mg && xy[1] < H + mg)) { cb(null, "out"); return; }
        xy[0] = Math.max(0, Math.min(W, xy[0])); xy[1] = Math.max(0, Math.min(H, xy[1]));
        cb(xy, null, p.coords.accuracy);
      }, function (e) { cb(null, e && e.code === 1 ? 1 : "fail"); }, { enableHighAccuracy: true, timeout: 12000, maximumAge: 5000 });
    }
    U.gps.locateXY = locateXY;
    U.gps.ready = function () { return !!M; };
    function locate() {
      if (!navigator.geolocation) { msg("이 브라우저에서는 위치를 쓸 수 없어요."); return; }
      msg("위치를 확인하는 중이에요…");
      locateXY(function (xy, err) {
        if (err) { U.o.youAt = null; U.redraw(); msg(err === "out" ? "시장 안이 아닌 것 같아요. 시장 안에서 다시 눌러 보세요." : err === 1 ? "위치 사용이 꺼져 있어요. 브라우저 설정에서 허용하면 쓸 수 있어요." : "위치를 찾지 못했어요. 잠시 뒤 다시 눌러 보세요."); return; }
        msg(""); U.o.youAt = { f: U.floor, x: xy[0], y: xy[1] }; U.youXY = xy;
        var c = HSJ.P(U.data[U.floor], xy[0], xy[1], 3); U.cam.user(); U.cam.flyTo({ z: Math.max(U.cam.z, 2.5), cx: c[0], cy: c[1] }, 420); U.redraw();
        var box = el("div", "hs-pb"); U.panel("📍 내 위치", ["지도의 파란 점이에요. 층은 위치로 알 수 없어서 보고 있는 층에 표시했어요.", "위치는 저장하거나 보내지 않아요."]).appendChild(box);
        if (U.nav && U.nav.pickMe) { var b = el("button", "hs-btn", "여기서 출발"); b.type = "button"; b.onclick = function () { U.nav.pickMe(xy, U.floor); }; box.appendChild(b); }
      });
    }
    function load() {
      if (typeof SUPA === "undefined" || !SUPA.url) return;
      fetch(SUPA.url + "/rest/v1/market_geo_ref?market=eq.hansijang&select=label,lat,lng,x,y", { headers: { apikey: SUPA.key } })
        .then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
          var old = document.getElementById("hsMe"); if (old) old.remove(); M = null; U.gps.refs = rows;
          if (!Array.isArray(rows) || rows.length < 3) return;   // 기준점이 3개 미만이면 버튼을 안 보여요
          M = fit(rows); if (!M) return;
          var b = el("button", "hs-btn hs-ic hs-me", "📍"); b.id = "hsMe"; b.type = "button"; b.setAttribute("aria-label", "내 위치"); b.onclick = locate;
          document.querySelector(".hs-tools").appendChild(b);
        }).catch(function () {});
    }
    U.gps.reload = load; load();
  });
})(window);

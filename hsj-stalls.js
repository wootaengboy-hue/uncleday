/* 한시장 상점 정보 (stage 2): 호수마다 가게 이름 · 파는 것 · 태그 → 호수를 누르면 보이고, 검색창에 "과일" "아오자이" 같은 말로도 찾아요.
   자료는 market_stalls 표(공개된 것만 읽음 · 연락처 칸 없음). 표가 아직 없으면 조용히 건너뛰어요.
   관리자(full)로 로그인한 브라우저에서만 hsj-admin.js 를 불러와요 (CSV 불러오기 · 현장 확인 표시) */
(function (g) {
  "use strict";
  document.addEventListener("hsj-ready", function (ev) {
    var U = ev.detail, STALL = {}, LIST = [];
    function norm(s) { return String(s || "").toLowerCase().replace(/\s+/g, ""); }
    function key(r) { return r.floor + ":" + r.booth; }
    function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
    function paint() { var set = {}; LIST.forEach(function (r) { set[key(r)] = 1; }); U.o.stallSet = set; U.redraw(); }
    // 저장소의 기본 자료(data/hansijang-stalls.json · 연락처 칸 없음) 위에, 관리자가 표(market_stalls)에 넣은 값이 덮어써요
    var BASE = [];
    function apply(rows) { var m = {}; BASE.concat(rows || []).forEach(function (r) { m[key(r)] = r; }); LIST = Object.keys(m).map(function (k) { return m[k]; }); STALL = m; paint(); }
    function load() {
      fetch("/data/hansijang-stalls.json?v=20261225b").then(function (r) { return r.ok ? r.json() : []; }).then(function (b) { if (Array.isArray(b)) { BASE = b; apply([]); } }).catch(function () {}).then(loadDb);
    }
    function loadDb() {
      if (typeof SUPA === "undefined" || !SUPA.url) return;
      fetch(SUPA.url + "/rest/v1/market_stalls?market=eq.hansijang&published=eq.true&select=floor,booth,name,items,tags&order=floor.asc", { headers: { apikey: SUPA.key } })
        .then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) {
          if (!Array.isArray(rows)) return; apply(rows);
        }).catch(function () {});
    }
    // 검색 창에서 쓰는 글자 검색 (이름 · 파는 것 · 태그) → [{floor, booth, name, items}]
    function search(q) { var n = norm(q); return n ? LIST.filter(function (r) { return norm(r.name + " " + r.items + " " + (r.tags || []).join(" ")).indexOf(n) >= 0; }).slice(0, 30) : []; }
    U.stalls = { reload: load, get: function (k) { return STALL[k]; }, search: search };
    U.on("select", function (s) {
      if (s.type !== "booth" || !U.panelBox) return;
      var r = STALL[s.key]; if (!r) return;
      var box = el("div", "hs-stall");
      if (r.name) box.appendChild(el("div", "hs-sn", r.name));
      if (r.items) box.appendChild(el("div", "hs-si", r.items));
      if (r.items && /동/.test(r.items)) box.appendChild(el("div", "hs-sn2", "가격은 방문 후기에서 모은 참고값이라 달라질 수 있어요. 흥정이 필요할 수 있어요."));
      if (r.tags && r.tags.length) { var t = el("div", "hs-tags"); r.tags.forEach(function (x) { t.appendChild(el("span", "hs-tag", "#" + x)); }); box.appendChild(t); }
      U.panelBox.insertBefore(box, U.panelBox.firstChild);
    });
    // "과일" 같은 구역 이름 · 상점 정보 글자 검색
    U.textHandler = function (q) {
      var n = norm(q), ext = document.getElementById("hsExt"), err = document.getElementById("hsErr");
      ext.textContent = "";
      for (var f = U.floor, c = 0; c < 2; c++, f = f === 1 ? 2 : 1) {
        var ci = U.data[f].cats.findIndex(function (x) { return norm(x) === n; });
        if (ci >= 0) { if (f !== U.floor) U.setFloor(f); U.fcat = ci; U.legend(); U.redraw(); err.textContent = ""; U.panel(f + "층 · " + U.data[f].cats[ci], ["지도에서 같은 구역만 진하게 보여요. 다시 누르면 풀려요."]); return true; }
      }
      var hits = LIST.filter(function (r) { return norm(r.name + " " + r.items + " " + (r.tags || []).join(" ")).indexOf(n) >= 0; }).slice(0, 20);
      if (!hits.length) return false;
      err.textContent = ""; ext.appendChild(el("div", "hs-rt", "'" + q + "' 찾은 곳 " + hits.length + "곳"));
      var ul = el("div", "hs-rl");
      hits.forEach(function (r) {
        var b = el("button", "hs-res"); b.type = "button"; b.appendChild(el("strong", null, r.floor + "층 " + r.booth + "호")); b.appendChild(document.createTextNode(" " + (r.name || "") + (r.items ? " · " + r.items : "")));
        b.onclick = function () { var i = U.data[r.floor].booths.findIndex(function (x) { return x[0] === r.booth; }); if (i >= 0) U.selectBooth(r.floor, i); };
        ul.appendChild(b);
      });
      ext.appendChild(ul); return true;
    };
    var qin = document.getElementById("hsQ"); if (qin) qin.placeholder = "호수 · 파는 것으로 찾기 (예: 120, 과일)";
    load();
    // 관리자(full) 로그인 브라우저에서만 관리 도구를 불러와요 (손님 화면에는 안 보임)
    function gate() {
      var tok = g.UD_TOKEN; if (!tok || typeof SUPA === "undefined" || U.adminLoaded || U.kiosk) return;   // 안내판(키오스크)에서는 관리 도구를 안 불러요
      fetch(SUPA.url + "/rest/v1/rpc/my_role", { method: "POST", headers: { apikey: SUPA.key, Authorization: "Bearer " + tok, "Content-Type": "application/json" }, body: "{}" })
        .then(function (r) { return r.json(); }).then(function (role) {
          if (role !== "full" || U.adminLoaded) return; U.adminLoaded = true;
          var s = document.createElement("script"); s.src = "/hsj-admin.js?v=20261224a"; document.body.appendChild(s);
        }).catch(function () {});
    }
    if (typeof ACCT !== "undefined" && ACCT.onUser) ACCT.onUser(gate);
    gate(); setTimeout(gate, 1500);   // 로그인 표를 이미 복원했거나 조금 늦게 복원되는 경우
  });
})(window);

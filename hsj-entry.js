/* 한시장 입구 · 키오스크 (stage 6)
   ?from=<출발 id>  QR 에서 열면 그 자리를 출발지로 정해요. 예: gate03 · gate04 · gate05 · gate12 · gate11 · gate10 · gate09 · main(정문) · rear(후문)
   ?kiosk=1         안내판용 큰 화면: 머리글 · 아래 글 · 상담 버튼을 숨기고, 60초 동안 손대지 않으면 처음 화면으로 돌아가요
   주소에 ?가 붙은 화면은 검색에 안 잡히게(noindex) 하고, 사이트맵에는 ?가 없는 주소만 있어요. */
(function (g) {
  "use strict";
  var U = g.HSJUI; if (!U) return;
  var q = new URLSearchParams(location.search), FROM = (q.get("from") || "").trim(), KIOSK = q.get("kiosk") === "1";
  if (FROM || KIOSK) {
    var m = document.createElement("meta"); m.name = "robots"; m.content = "noindex,follow"; document.head.appendChild(m);
  }
  if (KIOSK) { U.kiosk = true; document.documentElement.classList.add("hs-kiosk"); }
  document.addEventListener("hsj-ready", function () {
    setTimeout(function () {
      var start = null;
      function begin() {
        if (U.nav) U.nav.clear();
        var s = FROM && U.nav ? U.nav.starts.filter(function (x) { return x.id === FROM; })[0] : null; start = s || null;
        U.setFloor(s ? s.f : 1);
        U.o.youAt = null; var qi = document.getElementById("hsQ"); if (qi) qi.value = "";
        var e = document.getElementById("hsErr"); if (e) e.textContent = "";
        document.getElementById("hsExt").textContent = "";
        if (s) {
          U.nav.setFrom(s); var c = HSJ.P(U.data[s.f], s.x, s.y, 3); U.vz = 2.5; U.vcx = c[0]; U.vcy = c[1];
          U.panel("📍 지금 여기: " + s.short, ["가려는 호수를 아래 칸에 적거나 지도에서 눌러 주세요. 길을 그려 드려요."]); U.redraw();
        }
      }
      if (FROM || KIOSK) begin();
      if (FROM && !start) { var e2 = document.getElementById("hsErr"); if (e2) e2.textContent = "주소의 출발 위치(" + FROM + ")를 찾지 못했어요. 정문에서 출발하는 것으로 안내해요."; }
      if (!KIOSK) return;
      var bar = document.createElement("div"); bar.className = "hs-kbar";
      var h = document.createElement("div"); h.className = "hs-kt"; h.textContent = "한시장 호수 지도"; bar.appendChild(h);
      var b = document.createElement("button"); b.type = "button"; b.className = "hs-btn hs-go hs-kr"; b.textContent = "처음으로"; b.onclick = begin; bar.appendChild(b);
      U.mount.insertBefore(bar, U.mount.firstChild);
      var t = null; function arm() { clearTimeout(t); t = setTimeout(function () { begin(); arm(); }, 60000); }
      ["pointerdown", "keydown", "touchstart"].forEach(function (ev) { document.addEventListener(ev, arm, { passive: true }); }); arm();
      U.kioskReset = begin;
    }, 0);
  });
})(window);

/* 한시장 입구 · 키오스크
   ?from=gate03        QR 에서 열면 출발 칸에 그 자리가 미리 들어가요 (바꿀 수 있어요). 예: gate03 · gate04 · gate05 · gate12 · gate11 · gate10 · gate09 · main(정문) · rear(후문)
   ?kiosk=gate03       안내판용 큰 화면: 출발은 "현재 위치 · 게이트 03" 으로 잠그고 도착만 입력 → 고르면 바로 길을 그리고 [안내 시작] · 끝나면 처음 화면으로
   ?kiosk=1 (예전 주소) 출발 잠금 없이 같은 안내판 화면
   머리글 · 아래 글 · 상담 버튼은 숨기고, 60초 동안 손대지 않으면(걷는 중에는 멈춤) 처음 화면으로 돌아가요.
   주소에 ?가 붙은 화면은 검색에 안 잡히게(noindex) 하고, 사이트맵에는 ?가 없는 주소만 있어요. 도착 위치를 주소로 받는 ?to= 는 만들지 않았어요. */
(function (g) {
  "use strict";
  var U = g.HSJUI; if (!U) return;
  var q = new URLSearchParams(location.search), FROM = (q.get("from") || "").trim(), KV = (q.get("kiosk") || "").trim(), KIOSK = !!KV;
  var LOCK = KIOSK && KV !== "1" ? KV : "";
  /* 입구별 처음 지도 방향 (도) · 그 입구에서 시장 안쪽을 바라본 모습이 위쪽이 되게 · 45 씩 · 현장에서 보고 고치려면 이 숫자만 바꾸세요
     (처음 방향 0 = 평면도 왼쪽 위 모서리가 위 · 시계 방향이 +) · 1층 위쪽 줄(03 04 05)은 안쪽이 아래쪽 · 아래쪽 줄(12 11 10 09)은 안쪽이 위쪽 · 정문(한강 쪽)은 안쪽이 왼쪽 · 후문은 안쪽이 오른쪽 */
  var ENTRY_ROT = { gate03: 135, gate04: 135, gate05: 135, gate12: 315, gate11: 315, gate10: 315, gate09: 315, main: 45, rear: 225 };
  g.HSJ_ENTRY_ROT = ENTRY_ROT;
  if (FROM || KIOSK) { var m = document.createElement("meta"); m.name = "robots"; m.content = "noindex,follow"; document.head.appendChild(m); }
  if (KIOSK) { U.kiosk = true; document.documentElement.classList.add("hs-kiosk"); }
  document.addEventListener("hsj-ready", function () {
    setTimeout(function () {
      var start = null;
      function begin() {
        if (U.walk) U.walk.stop(true);
        if (U.nav) { U.nav.unlock(); U.nav.clear(); }
        U.o.youAt = null; U.sel = null; U.hm = -1; U.fcat = -1;
        var id = LOCK || FROM, s = id && U.nav ? U.nav.starts.filter(function (x) { return x.id === id; })[0] : null; start = s || null;
        U.setFloor(s ? s.f : 1);
        if (U.rotateTo) U.rotateTo(s && ENTRY_ROT[s.id] != null ? ENTRY_ROT[s.id] : 0, 0);   // 입구마다 처음 방향 · 60초 뒤 처음으로 돌아갈 때도 같아요
        var qi = document.getElementById("hsQ"); if (qi) qi.value = "";
        var e = document.getElementById("hsErr"); if (e) e.textContent = "";
        document.getElementById("hsExt").textContent = "";
        U.cam.home(0);
        if (s) {
          if (LOCK) U.nav.lockFrom(s); else U.nav.setFrom(s);
          var c = HSJ.P(U.data[s.f], s.x, s.y, 3); U.cam.set(2.2, c[0], c[1]);
          U.panel("📍 지금 여기: " + s.short, ["가려는 곳을 도착 칸에 적거나 지도에서 눌러 주세요. 길을 그려 드려요."]);
        } else if (KIOSK && U.nav) { U.nav.open(); }
        U.redraw();
      }
      if (FROM || KIOSK) begin();
      var id0 = LOCK || FROM;
      if (id0 && !start) { var e2 = document.getElementById("hsErr"); if (e2) e2.textContent = "주소의 출발 위치(" + id0 + ")를 찾지 못했어요. 출발 칸에서 직접 골라 주세요."; }
      if (!KIOSK) return;
      var bar = document.createElement("div"); bar.className = "hs-kbar";
      var h = document.createElement("div"); h.className = "hs-kt"; h.textContent = "한시장 호수 지도"; bar.appendChild(h);
      var b = document.createElement("button"); b.type = "button"; b.className = "hs-btn hs-go hs-kr"; b.textContent = "처음으로"; b.onclick = function () { begin(); }; bar.appendChild(b);
      U.mount.insertBefore(bar, U.mount.firstChild);
      var t = null;
      function arm() { clearTimeout(t); t = setTimeout(function () { if (U.walk && U.walk.playing()) { arm(); return; } begin(); arm(); }, 60000); }   // 걷는 동안은 처음으로 안 돌아가요
      ["pointerdown", "keydown", "touchstart"].forEach(function (ev) { document.addEventListener(ev, arm, { passive: true }); }); arm();
      U.kioskReset = begin;
    }, 0);
  });
})(window);

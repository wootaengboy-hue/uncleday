/* 한시장 호수 지도 · 화면 (엔진은 hsj-map.js · 카메라는 hsj-cam.js · 손동작은 hsj-gest.js · 길 찾기는 hsj-route.js · hsj-nav.js · 걷기는 hsj-walk.js)
   이 파일에는 업체 · 손님 연락처, 현장 확인 내용이 없어요. 관리자 전용 기능은 hsj-admin.js (관리자 로그인 때만 불러옴)

   층(레이어): #hsBase 호수 칸(층 · 구역 거름이 바뀔 때만) · #hsText 호수 번호(확대 단계가 바뀔 때만) · #hsOver 시설 · 길 · 표시(상태가 바뀔 때만) · #hsDyn 걷는 캐릭터(걷기 모듈이 직접 움직임)
   확대 · 이동 = U.cam (viewBox 만 바꿈) · 화면 크기가 고정인 것(.hs-px)은 transform 만 고쳐요 */
(function (g) {
  "use strict";
  var root = document.getElementById("hsjMap"); if (!root) return;
  var $ = function (s, r) { return (r || root).querySelector(s); };
  var U = g.HSJUI = {
    data: null, floor: 1, sel: null, hm: -1, fcat: -1, o: {}, mount: root, cam: null, full: false, textInfo: null,
    blocks: [], textHandler: null, hooks: { select: [], redraw: [], floor: [], full: [], rotate: [] }, live: false
  };
  function el(tag, cls, txt) { var n = document.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = txt; return n; }
  function on(ev, f) { U.hooks[ev].push(f); }
  U.on = on;
  function fire(ev, a) { U.hooks[ev].forEach(function (f) { try { f(a); } catch (e) { console.error(e); } }); }
  var IC = {
    plus: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    minus: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" fill="none"/></svg>',
    reset: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    home: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.2 12 4.5l8 6.7M6.2 9.8V19h4.1v-5h3.4v5h4.1V9.8" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    expand: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    search: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6" stroke="currentColor" stroke-width="2.2" fill="none"/><path d="M15 15l5 5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    rotL: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 12a8.5 8.5 0 1 0 2.8-6.3M3.5 4v5h5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    rotR: '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 12a8.5 8.5 0 1 1-2.8-6.3M20.5 4v5h-5" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" fill="none"/></svg>',
    compass: '<svg width="30" height="30" viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="15.5" fill="#fff" stroke="#E8CDAA" stroke-width="1.4"/><g id="hsCmpN"><path d="M18 4.5 L23 18 H13Z" fill="#C45100"/><path d="M18 31.5 L13 18 H23Z" fill="#8A93AD"/><circle cx="18" cy="18" r="2" fill="#0E2843"/></g></svg>',
    route: '<svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true"><circle cx="6" cy="18" r="2.6" stroke="currentColor" stroke-width="2" fill="none"/><circle cx="18" cy="6" r="2.6" stroke="currentColor" stroke-width="2" fill="none"/><path d="M8.6 18H14a3.5 3.5 0 0 0 0-7h-4a3.5 3.5 0 0 1 0-7h5.4" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>'
  };
  U.icons = IC;

  function skeleton() {
    var h2 = root.querySelector("h2"), cred = root.querySelector(".mk-credit");
    root.textContent = ""; if (h2) root.appendChild(h2);
    var w = el("div", "hs-wrap"); U.wrap = w;
    w.innerHTML =
      '<div class="hs-fbar"><strong>한시장 호수 지도</strong><button type="button" class="hs-btn" id="hsClose">닫기</button></div>' +
      '<div class="hs-top"><div class="hs-floors" role="group" aria-label="층 고르기"><button type="button" class="hs-btn" data-fl="1" aria-pressed="true">1층</button><button type="button" class="hs-btn" data-fl="2" aria-pressed="false">2층</button></div><button type="button" class="hs-btn hs-planbtn" id="hsPlanBtn" aria-expanded="false" aria-controls="hsNav">' + IC.route + '<span>길 찾기</span></button></div>' +
      '<form class="hs-search" role="search"><label for="hsQ" class="hs-sr">호수 찾기</label><input id="hsQ" type="search" inputmode="search" autocomplete="off" placeholder="호수 번호로 찾기 (예: 120)"><button type="submit" class="hs-btn hs-go" aria-label="찾기">' + IC.search + '<span>찾기</span></button></form>' +
      '<div class="hs-err" id="hsErr" aria-live="polite"></div>' +
      '<div class="hs-nav" id="hsNav"></div>' +
      '<div class="hs-mapbox" id="hsFrame" tabindex="0" role="group" aria-label="한시장 호수 지도. 방향키로 옮기고 더하기 빼기 키로 확대하고 Q E 키로 돌려요"><svg id="hsSvg" role="img" preserveAspectRatio="xMidYMid meet"><title>한시장 호수 지도</title><desc>호수별 칸이 구역 색으로 표시된 쿼터뷰 지도</desc><g id="hsBase"></g><g id="hsText"></g><g id="hsOver"></g><g id="hsDyn"></g></svg>' +
      '<div class="hs-cluster"><button type="button" class="hs-btn hs-fullbtn" id="hsFull" aria-label="지도 크게 보기">' + IC.expand + '<span>크게 보기</span></button>' +
      '<button type="button" class="hs-btn hs-icb hs-cmp" id="hsCmp" aria-label="지도 방향 · 누르면 처음 방향으로"><span class="hs-ico">' + IC.compass + '</span></button>' +
      '<button type="button" class="hs-btn hs-icb hs-zr" id="hsZr" aria-label="처음 화면으로"><span class="hs-ico">' + IC.home + '</span></button></div>' +
      '<div class="hs-tools"><button type="button" class="hs-btn hs-ic hs-zbtn" id="hsZi" aria-label="확대">' + IC.plus + '</button><button type="button" class="hs-btn hs-ic hs-zbtn" id="hsZo" aria-label="축소">' + IC.minus + '</button><button type="button" class="hs-btn hs-icb" id="hsRl" aria-label="지도 왼쪽으로 돌리기 (Q)"><span class="hs-ico">' + IC.rotL + '</span></button><button type="button" class="hs-btn hs-icb" id="hsRr" aria-label="지도 오른쪽으로 돌리기 (E)"><span class="hs-ico">' + IC.rotR + '</span></button></div>' +
      '<div class="hs-cap" id="hsCap" role="status" aria-live="polite" hidden></div><div class="hs-wbar" id="hsWalkCtl" role="group" aria-label="걷기 안내 조작" hidden></div><div class="hs-toast" id="hsToast" role="status" aria-live="polite"></div><div class="hs-edge" id="hsEdge" hidden aria-hidden="true"></div></div>' +
      '<div class="hs-fleg" id="hsFleg"></div><div class="hs-leg" id="hsLeg"></div>' +
      '<div class="hs-panel" id="hsPanel" aria-live="polite" aria-atomic="true">칸이나 심볼을 누르거나 호수를 찾아 보세요.</div>' +
      '<div class="hs-ext" id="hsExt"></div>';
    root.appendChild(w); if (cred) root.appendChild(cred);
  }
  function count(D) { var c = {}; D.booths.forEach(function (b) { c[b[1]] = (c[b[1]] || 0) + 1; }); return c; }
  function legend() {
    var D = U.data[U.floor], leg = $("#hsLeg"), cnt = count(D); leg.textContent = "";
    D.cats.forEach(function (c, i) {
      var b = el("button", "hs-chip"); b.type = "button"; b.setAttribute("aria-pressed", U.fcat === i ? "true" : "false");
      var sp = el("span", "hs-sw"); sp.style.background = HSJ.COL[U.floor][i][0]; sp.style.borderColor = HSJ.COL[U.floor][i][1]; sp.setAttribute("aria-hidden", "true");
      b.appendChild(sp); b.appendChild(document.createTextNode(c + " " + (cnt[i] || 0)));
      b.onclick = function () { U.fcat = U.fcat === i ? -1 : i; legend(); redraw(); };
      leg.appendChild(b);
    });
    var ORD = ["wc", "gate", "door", "cafe", "repair"], have = {}; ((U.data[U.floor] || {}).facilities || []).forEach(function (x) { have[x[0]] = 1; }); var types = ORD.filter(function (t) { return have[t]; }), f = $("#hsFleg"); f.textContent = "";
    types.forEach(function (t) { var s = el("span", "hs-fl"); s.innerHTML = '<svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">' + HSJ.badge(t, "03", false) + "</svg>"; s.appendChild(document.createTextNode(HSJ.FNAME[t])); f.appendChild(s); });
  }

  /* ── 그리기: 층별로 필요할 때만 ── */
  var gBase, gText, gOver, gDyn, baseKey = "", textKey = "";
  function overOpts() {
    var o = { hm: U.hm, marks: [], fc: U.o.fc, stallSet: U.o.stallSet };
    if (U.sel && U.sel.f === U.floor) { o.marks.push({ i: U.sel.i, cls: "hs-hl" }); var b = U.data[U.floor].booths[U.sel.i]; o.bubble = { i: U.sel.i, txt: HSJ.label(b[0]) + (b[0] === "?" ? "" : "호") }; }
    if (U.o.marks) o.marks = o.marks.concat(U.o.marks.filter(function (m) { return m.f == null || m.f === U.floor; }));
    if (U.o.routeSteps) {
      var st = U.o.routeSteps, cur = st.filter(function (s) { return s.f === U.floor; })[0];
      if (cur) {
        o.route = cur.pts; o.routeZ = null;
        var ex = U.walk && U.walk.extra && U.nav && U.nav.state && U.nav.state.res ? U.walk.extra(U.nav.state.res, st.indexOf(cur)) : null;   // 1층 길은 계단을 따라 이어서 (끊기지 않게 · 높이도 경사대로)
        if (ex && (ex.pre.length || ex.post.length)) { o.route = ex.pre.concat(cur.pts, ex.post); o.routeZ = ex.preZ.concat(cur.pts.map(function () { return 0; }), ex.postZ); }
        o.routeStart = st[0] === cur; o.routeEnd = st[st.length - 1] === cur;
        var nx = st[st.indexOf(cur) + 1];   // 다른 층으로 이어지는 길이면 끝 점이 계단 · 거기에 '계단으로 N층' 안내
        if (nx && cur.pts.length) { var lp = cur.pts[cur.pts.length - 1]; o.stairNote = { x: lp[0], y: lp[1], txt: (nx.f < cur.f ? "▼ " : "▲ ") + "계단으로 " + nx.f + "층" }; }
      }
    }
    o.you = U.o.youAt && U.o.youAt.f === U.floor ? [U.o.youAt.x, U.o.youAt.y] : null;
    return o;
  }
  function drawText(force) {
    if (U.live) return;
    var ppu = U.cam ? U.cam.ppu() : 1, key = U.floor + "|" + U.fcat + "|" + Math.round(Math.log(ppu) / Math.LN2 * 4);
    if (!force && key === textKey) return; textKey = key;
    var r = HSJ.text(U.data, U.floor, { ppu: ppu, fcat: U.fcat }); gText.innerHTML = r.svg; U.textInfo = r;
  }
  function facPx(ppu) { return Math.min(22, 13 + ppu * 3.6); }
  // 화면 크기가 고정인 묶음의 transform (확대할 때마다 · 개수가 적어요)
  function fitPx() {
    var ppu = U.cam ? U.cam.ppu() : 1;
    [gOver, gDyn].forEach(function (gr) {
      var L = gr.getElementsByClassName("hs-px");
      for (var i = 0; i < L.length; i++) {
        var e = L[i], s = +e.getAttribute("data-s"), c = +e.getAttribute("data-c");
        if (e.classList.contains("hs-f")) s = facPx(ppu) / 24;
        e.setAttribute("transform", "translate(" + e.getAttribute("data-ax") + " " + e.getAttribute("data-ay") + ") scale(" + (s / ppu).toFixed(4) + ")" + (c ? " translate(-" + c + " -" + c + ")" : ""));
      }
    });
  }
  // 계단 이름표가 호수 번호 글자를 가리면 그 이름표만 숨겨요 (호수 번호 · 시설 표시가 먼저)
  function fitStairTags() {
    var L = gOver.getElementsByClassName("hs-stl"), N = gText.getElementsByClassName("hs-bn"), F = gOver.getElementsByClassName("hs-f"), i, j;
    if (!L.length) return;
    var rs = []; for (j = 0; j < N.length; j++) rs.push(N[j].getBoundingClientRect()); for (j = 0; j < F.length; j++) rs.push(F[j].getBoundingClientRect());
    for (i = 0; i < L.length; i++) {
      var r = L[i].getBoundingClientRect(), hit = false; L[i].style.visibility = "";
      for (j = 0; j < rs.length && !hit; j++) { var t = rs[j]; if (r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top) hit = true; }
      if (hit && !L[i].classList.contains("hs-stl-hot")) L[i].style.visibility = "hidden";
    }
    // 이름표끼리도 겹치면 하나만 (길 안내용 주황 표시가 먼저)
    var keep = []; for (i = 0; i < L.length; i++) if (L[i].classList.contains("hs-stl-hot") && L[i].style.visibility !== "hidden") keep.push(L[i].getBoundingClientRect());
    for (i = 0; i < L.length; i++) {
      if (L[i].classList.contains("hs-stl-hot") || L[i].style.visibility === "hidden") continue;
      var q = L[i].getBoundingClientRect(), ov = keep.some(function (t) { return q.left < t.right + 2 && q.right > t.left - 2 && q.top < t.bottom + 2 && q.bottom > t.top - 2; });
      if (ov) L[i].style.visibility = "hidden"; else keep.push(q);
    }
  }
  U.fitStairTags = fitStairTags;
  function redraw(force) {
    var key = U.floor + "|" + U.fcat;
    if (force || key !== baseKey) { gBase.innerHTML = HSJ.base(U.data, U.floor, { fcat: U.fcat }); baseKey = key; textKey = ""; }
    if (U.live) { gText.textContent = ""; textKey = ""; } else drawText();
    gOver.innerHTML = HSJ.overlay(U.data, U.floor, overOpts()); fitPx(); fitStairTags();
    fire("redraw", U);
  }
  U.redraw = redraw; U.legend = legend; U.fitPx = fitPx; U.drawText = drawText;
  /* ── 회전 ──
     평면 좌표를 돌린 뒤 투영해요(hsj-map.js setRot) · 그림을 통째로 돌리지 않아서 호수 번호 · 아이콘 · 캐릭터 · 내 위치는 늘 바로 서 있어요.
     버튼은 90°씩 약 0.3초 · 두 손가락 비틀기는 자유 회전 뒤 45° 로 맞춰요(hsj-gest.js) · 돌리는 동안은 호수 번호를 잠시 숨기고 끝나면 다시 그려요
     보고 있는 가운데 지점은 그대로 · 확대한 정도(화면 배율)도 그대로 · 길 · 선택 · 걷기는 평면 좌표라 그대로 이어져요 · 값은 이 탭에만 기억해요(sessionStorage · 서버로 안 보내요) */
  var rotCur = 0, rotAnim = 0, rotPend = null;
  function applyRot(deg, live) {
    var cam = U.cam, D = U.data[U.floor], home = cam.z <= 1.03, ppu0 = cam.ppu(), c0 = HSJ.unP(D, cam.cx, cam.cy, HSJ.ZH);
    HSJ.setRot(deg); cam.b = HSJ.bounds2(U.data);
    var z = home ? 1 : Math.max(1, Math.min(HSJCAM.ZMAX, ppu0 / cam.ppu(1))), cx, cy;
    if (home) { cx = cam.b.x + cam.b.w / 2; cy = cam.b.y + cam.b.h / 2; } else { var p = HSJ.P(D, c0[0], c0[1], HSJ.ZH); cx = p[0]; cy = p[1]; }
    U.live = !!live; cam.set(z, cx, cy);
    baseKey = ""; textKey = ""; redraw(true);
    var n = document.getElementById("hsCmpN"); if (n) n.setAttribute("transform", "rotate(" + HSJ.rot().toFixed(1) + " 18 18)");
    if (!live) { try { if (!U.kiosk) sessionStorage.setItem("hsj_rot", String(Math.round(HSJ.rot()))); } catch (e) {} }
    fire("rotate", HSJ.rot());
  }
  function rotStop() { if (rotAnim) { cancelAnimationFrame(rotAnim); rotAnim = 0; } }
  // 목표 각도(절대값)까지 가장 짧은 쪽으로 · ms 0 이면 바로
  U.rotateTo = function (target, ms, exact) {
    rotStop(); if (U.cam) U.cam.stop();
    var from = rotCur, to = exact ? target : from + (((target - from) % 360 + 540) % 360 - 180);
    if (ms == null) ms = 300;
    if (!ms || HSJCAM.reduced() || Math.abs(to - from) < 0.01) { rotCur = to; applyRot(to, false); return; }
    var t0 = null;
    function step(now) {
      if (t0 == null) t0 = now; var k = Math.min(1, (now - t0) / ms), e = k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      rotCur = from + (to - from) * e;
      if (k < 1) { applyRot(rotCur, true); rotAnim = requestAnimationFrame(step); } else { rotAnim = 0; rotCur = to; applyRot(to, false); }
    }
    rotAnim = requestAnimationFrame(step);
  };
  U.rotateBy = function (d, ms) { rotStop(); var base = Math.round(rotCur / 45) * 45; U.rotateTo(base + d, ms, true); };
  // 두 손가락 비틀기 · 자유 회전(프레임마다 한 번만 그려요)
  U.rotLive = function (deg) {
    rotCur = deg; rotPend = deg; rotStop();
    rotAnim = requestAnimationFrame(function () { rotAnim = 0; if (rotPend != null) { var d = rotPend; rotPend = null; applyRot(d, true); } });
  };
  U.rotSnap = function () { rotStop(); rotPend = null; var to = Math.round(rotCur / 45) * 45; U.rotateTo(to, 200, true); };
  U.rotNow = function () { return HSJ.rot(); };
  U.rotUnwrapped = function () { return rotCur; };
  U.rotInit = function (deg) { rotCur = deg; HSJ.setRot(deg); };
  function panel(title, lines) {
    var p = $("#hsPanel"); p.textContent = "";
    p.appendChild(el("div", "hs-pt", title));
    (lines || []).forEach(function (l) { if (l) p.appendChild(el("div", "hs-pl", l)); });
    return p;
  }
  U.panel = panel;
  // 계단 안내 문장 (13개 언어 · i18n.js stDown / stUp) · 내려갈 때 '아래(1층)로' · 올라갈 때 '위(2층)로'
  U.stairBends = function (name) { var S = U.data && U.data[2] && U.data[2].stairShapes; return !!(S && name && S.some(function (x) { return x.name === name && (x.shape === "L" || x.shape === "T"); })); };
  U.stairText = function (from, to, name) { var k = to < from ? "stDown" : "stUp", t = typeof ui === "function" ? ui(k, { n: to }) : "계단으로 " + to + "층으로 " + (to < from ? "내려가세요" : "올라가세요"); return U.stairBends(name) ? t + " " + (typeof ui === "function" ? ui("stBend") : "(중간에서 꺾어져요)") : t; };
  U.toast = function (msg, ms) {
    var t = $("#hsToast"); t.textContent = msg; t.classList.add("on"); clearTimeout(t._t);
    t._t = setTimeout(function () { t.classList.remove("on"); }, ms || 3400);
  };
  function home(ms) { U.cam.home(ms); }
  function setFloor(f, keep) {
    U.floor = f;
    if (!keep) { U.sel = null; U.hm = -1; U.fcat = -1; U.cam.set(1, U.cam.b.x + U.cam.b.w / 2, U.cam.b.y + U.cam.b.h / 2); $("#hsPanel").textContent = "칸이나 심볼을 누르거나 호수를 찾아 보세요."; }
    [1, 2].forEach(function (i) { $('[data-fl="' + i + '"]').setAttribute("aria-pressed", i === f ? "true" : "false"); });
    legend(); redraw(); fire("floor", f);
  }
  U.setFloor = setFloor;
  // 층 바뀔 때 깜빡이지 않게 부드럽게 (걷기 · 계단)
  U.fadeFloor = function (f, keep) {
    var s = $("#hsSvg"); if (HSJCAM.reduced()) { setFloor(f, keep); return; }
    s.style.transition = "opacity .22s"; s.style.opacity = ".25";
    setTimeout(function () { setFloor(f, keep); s.style.opacity = "1"; }, 230);
  };
  U.boothZ = function (b, ppuTarget) { return Math.min(HSJCAM.ZMAX, Math.max(1.6, (ppuTarget || 4.2) / U.cam.ppu(1))); };
  function focusBooth(f, i, zoom) {
    var b = U.data[f].booths[i], c = HSJ.P(U.data[f], b[2] + b[4] / 2, b[3] + b[5] / 2, 3);
    if (f !== U.floor) setFloor(f, true);
    U.fcat = -1; legend(); U.cam.flyTo({ z: U.boothZ(b), cx: c[0], cy: c[1] }, 420);
  }
  function selectBooth(f, i, zoom) {
    if (zoom !== false) focusBooth(f, i, zoom); else if (f !== U.floor) setFloor(f, true);
    U.sel = { f: f, i: i }; U.hm = -1;
    var D = U.data[f], b = D.booths[i];
    var p = panel(f + "층 " + HSJ.label(b[0]) + (b[0] === "?" ? "" : "호"), ["구역: " + D.cats[b[1]]]);
    var box = el("div", "hs-pb"); p.appendChild(box); U.panelBox = box;
    redraw(); fire("select", { type: "booth", f: f, i: i, key: f + ":" + b[0] });
  }
  U.selectBooth = selectBooth;
  function selectFac(f, i) {
    U.sel = null; U.hm = i; var m = U.data[f].facilities[i];
    var p = panel(f + "층 " + m[1], [HSJ.FNAME[m[0]]]); var box = el("div", "hs-pb"); p.appendChild(box); U.panelBox = box;
    redraw(); fire("select", { type: "fac", f: f, i: i, id: HSJ.facId(f, m, i) });
  }
  U.selectFac = selectFac;
  function search() {
    var e = $("#hsErr"), q = $("#hsQ").value.trim(); e.textContent = "";
    if (!q) { e.textContent = "호수를 먼저 입력해 주세요."; return; }
    var r = HSJ.find(U.data, q, U.floor);
    if (r) { selectBooth(r[0], r[1]); return; }
    if (U.textHandler && U.textHandler(q)) return;
    e.textContent = /^[\d\-]+[a-z]?$/i.test(q) ? q + "호를 찾지 못했어요. 번호를 다시 확인해 주세요." : "'" + q + "'에 맞는 곳을 찾지 못했어요.";
  }
  /* 휴대폰 크게 보기: 지도가 화면 전체 · 위에 닫기 · 뒤로 가기로도 닫혀요 · 확대 위치는 그대로 */
  function openFull() {
    if (U.full) return; U.full = true; U.wrap.classList.add("hs-full"); document.documentElement.classList.add("hs-lock");
    try { history.pushState({ hsFull: 1 }, ""); } catch (e) {}
    $("#hsFrame").style.touchAction = "none"; if (U.gest) U.gest.refresh();
    var c = $("#hsClose"); if (c) c.focus({ preventScroll: true }); fire("full", true);
  }
  function closeFull(fromPop) {
    if (!U.full) return; U.full = false; U.wrap.classList.remove("hs-full"); document.documentElement.classList.remove("hs-lock");
    if (!fromPop && history.state && history.state.hsFull) { try { history.back(); } catch (e) {} }
    if (U.gest) U.gest.refresh(); var b = $("#hsFull"); if (b) b.focus({ preventScroll: true }); fire("full", false);
  }
  U.openFull = openFull; U.closeFull = closeFull;
  function bind() {
    $(".hs-search").addEventListener("submit", function (ev) { ev.preventDefault(); search(); });
    $("#hsQ").addEventListener("input", function () { $("#hsErr").textContent = ""; });
    root.querySelectorAll("[data-fl]").forEach(function (b) { b.onclick = function () { setFloor(+b.getAttribute("data-fl")); }; });
    var cam = U.cam, r = function () { var f = $("#hsFrame").getBoundingClientRect(); return [f.left + f.width / 2, f.top + f.height / 2]; };
    $("#hsZi").onclick = function () { cam.user(); cam.flyTo({ z: cam.z * 1.7 }, 260); };
    $("#hsZo").onclick = function () { cam.user(); cam.flyTo({ z: cam.z / 1.7 }, 260); };
    $("#hsRl").onclick = function () { U.rotateBy(-90); }; $("#hsRr").onclick = function () { U.rotateBy(90); }; $("#hsCmp").onclick = function () { U.rotateTo(0, 300); };
    $("#hsZr").onclick = function () { U.sel = null; U.hm = -1; cam.user(); home(380); redraw(); };
    $("#hsFull").onclick = openFull; $("#hsClose").onclick = function () { closeFull(false); };
    g.addEventListener("popstate", function () { if (U.full) closeFull(true); });
    document.addEventListener("keydown", function (ev) { if (ev.key === "Escape" && U.full && !document.querySelector(".hs-sheet.on")) closeFull(false); });
    var svg = $("#hsSvg");
    svg.addEventListener("click", function (ev) {
      if (U.suppress && Date.now() < U.suppress) return;
      var gg = ev.target.closest("g[data-i]"); if (gg) { selectBooth(U.floor, +gg.getAttribute("data-i"), false); return; }
      gg = ev.target.closest("g[data-f]"); if (gg) { selectFac(U.floor, +gg.getAttribute("data-f")); return; }
      gg = ev.target.closest("g[data-s]"); if (gg) { U.sel = null; U.hm = -1; panel(U.floor + "층 " + U.data[U.floor].stairsNames[+gg.getAttribute("data-s")], []); redraw(); }
    });
    cam.on("change", fitPx);
    cam.on("settle", function () { drawText(); fitStairTags(); });
  }
  function start(data) {
    U.data = data; skeleton();
    gBase = $("#hsBase"); gText = $("#hsText"); gOver = $("#hsOver"); gDyn = $("#hsDyn"); U.svg = $("#hsSvg"); U.dyn = gDyn; U.frame = $("#hsFrame");
    var r0 = 0; try { if (!/[?&](kiosk|from)=/.test(location.search)) r0 = +sessionStorage.getItem("hsj_rot") || 0; } catch (e) {}
    U.rotInit(r0);
    U.cam = HSJCAM.create(U.svg, U.frame, HSJ.bounds2(data));
    bind(); setFloor(1);
    var cn = document.getElementById("hsCmpN"); if (cn) cn.setAttribute("transform", "rotate(" + HSJ.rot().toFixed(1) + " 18 18)");
    document.dispatchEvent(new CustomEvent("hsj-ready", { detail: U }));
  }
  fetch("/data/hansijang.json?v=20261226d").then(function (r) { return r.json(); }).then(start).catch(function (e) { console.error(e); var n = root.querySelector(".mk-note"); if (n) n.textContent = "지도를 불러오지 못했어요. 잠시 뒤 다시 열어 주세요."; });
})(window);

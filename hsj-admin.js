/* 한시장 지도 · 관리자 전용 도구 (관리자 full 로그인 때만 hsj-stalls.js 가 불러와요 · 손님 화면에는 안 나와요)
   · 상점 정보 CSV 불러오기 (action C 만들기/덮어쓰기 · U 적힌 칸만 고치기('-' 는 지우기) · D 숨기기 · 빈 칸 건너뜀)
   이 파일에는 자료가 없어요. 읽고 쓰는 곳은 Supabase 표 (관리자만 쓰기 가능) */
(function (g) {
  "use strict";
  var U = g.HSJUI; if (!U || U.adminTools) return; U.adminTools = {};
  var H = function () { return { apikey: SUPA.key, Authorization: "Bearer " + g.UD_TOKEN, "Content-Type": "application/json" }; };
  function el(t, c, x) { var n = document.createElement(t); if (c) n.className = c; if (x != null) n.textContent = x; return n; }
  var host = el("section", "hs-adm"); host.setAttribute("aria-label", "관리자 전용 도구");
  host.appendChild(el("h3", null, "🔒 관리자 전용"));
  U.mount.parentNode.insertBefore(host, U.mount.nextSibling);
  U.admin = host;

  // ── CSV ──
  function parseCSV(t) {
    var rows = [], row = [], cur = "", q = false;
    t = t.replace(/^\uFEFF/, "");
    for (var i = 0; i < t.length; i++) {
      var c = t[i];
      if (q) { if (c === '"') { if (t[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
      else if (c === '"') q = true; else if (c === ",") { row.push(cur); cur = ""; }
      else if (c === "\n" || c === "\r") { if (c === "\r" && t[i + 1] === "\n") i++; row.push(cur); cur = ""; if (row.some(function (x) { return x.trim(); })) rows.push(row); row = []; }
      else cur += c;
    }
    row.push(cur); if (row.some(function (x) { return x.trim(); })) rows.push(row);
    return rows;
  }
  var COLS = ["action", "floor", "booth", "name", "items", "tags", "published"];
  var box = el("details", "hs-csv"); box.appendChild(el("summary", null, "상점 정보 CSV 불러오기"));
  box.innerHTML += '<p class="hs-hint">열: action(C · U · D) · floor(1 또는 2) · booth(지도에 보이는 호수 글자 그대로) · name(가게 이름) · items(파는 것) · tags(쉼표 대신 / 로 구분) · published(1 또는 0). 연락처 열은 없어요.</p>' +
    '<p><a class="hs-link" id="hsTpl" href="#" download="한시장-상점정보-양식.csv">양식 내려받기</a></p>' +
    '<label class="hs-sr" for="hsCsvT">CSV 붙여넣기</label><textarea id="hsCsvT" rows="6" placeholder="CSV 를 붙여넣거나 아래에서 파일을 고르세요"></textarea>' +
    '<input type="file" id="hsCsvF" accept=".csv,text/csv"><div class="hs-row"><button type="button" class="hs-btn" id="hsCsvP">미리보기</button><button type="button" class="hs-btn hs-go" id="hsCsvG" disabled>반영하기</button></div><div id="hsCsvO" class="hs-out" aria-live="polite"></div>';
  host.appendChild(box);
  var TPL = COLS.join(",") + "\nC,1,120,예시 가게,과일 · 말린 망고,과일/간식,1\nU,1,121,,-,,\nD,2,200,,,,\n";
  box.querySelector("#hsTpl").href = "data:text/csv;charset=utf-8," + encodeURIComponent("\uFEFF" + TPL);
  var plan = null, $ = function (s) { return box.querySelector(s); };
  $("#hsCsvF").onchange = function (e) { var f = e.target.files[0]; if (!f) return; var r = new FileReader(); r.onload = function () { $("#hsCsvT").value = r.result; }; r.readAsText(f, "utf-8"); };
  function booths(f) { var s = {}; U.data[f].booths.forEach(function (b) { s[b[0]] = 1; }); return s; }
  $("#hsCsvP").onclick = async function () {
    var out = $("#hsCsvO"); out.textContent = "확인하는 중…"; plan = null; $("#hsCsvG").disabled = true;
    var rows = parseCSV($("#hsCsvT").value); if (rows.length < 2) { out.textContent = "내용이 없어요."; return; }
    var head = rows[0].map(function (x) { return x.trim().toLowerCase(); }), idx = {}; COLS.forEach(function (c) { idx[c] = head.indexOf(c); });
    if (idx.action < 0 || idx.floor < 0 || idx.booth < 0) { out.textContent = "첫 줄에 action · floor · booth 열이 있어야 해요."; return; }
    var ex = {}; try { var r = await fetch(SUPA.url + "/rest/v1/market_stalls?market=eq.hansijang&select=*", { headers: H() }); (await r.json()).forEach(function (x) { ex[x.floor + ":" + x.booth] = x; }); } catch (e) { out.textContent = "기존 자료를 읽지 못했어요 (표가 아직 없을 수 있어요)."; return; }
    var errs = [], ops = [], bs = { 1: booths(1), 2: booths(2) }, seen = {};
    rows.slice(1).forEach(function (c, n) {
      var g2 = function (k) { return idx[k] >= 0 ? (c[idx[k]] || "").trim() : ""; }, line = n + 2;
      var act = g2("action").toUpperCase(), f = +g2("floor"), b = g2("booth"); if (!act && !b) return;
      if (["C", "U", "D"].indexOf(act) < 0) { errs.push(line + "줄: action 은 C · U · D 중 하나"); return; }
      if (f !== 1 && f !== 2) { errs.push(line + "줄: floor 는 1 또는 2"); return; }
      if (!bs[f][b]) { errs.push(line + "줄: " + f + "층에 '" + b + "' 호수가 지도에 없어요"); return; }
      var k = f + ":" + b; if (seen[k]) { errs.push(line + "줄: " + k + " 가 두 번 나와요"); return; } seen[k] = 1;
      var old = ex[k], tags = g2("tags"), pub = g2("published");
      if (act === "C") ops.push({ act: "C", k: k, row: { market: "hansijang", floor: f, booth: b, name: g2("name") === "-" ? "" : g2("name"), items: g2("items") === "-" ? "" : g2("items"), tags: tags && tags !== "-" ? tags.split("/").map(function (x) { return x.trim(); }).filter(Boolean) : [], published: pub === "0" ? false : true, updated_at: new Date().toISOString() }, old: !!old });
      else if (!old) errs.push(line + "줄: " + k + " 는 아직 없어서 " + (act === "U" ? "고칠" : "숨길") + " 수 없어요");
      else if (act === "D") ops.push({ act: "D", k: k, row: { market: "hansijang", floor: f, booth: b, published: false, updated_at: new Date().toISOString() }, old: true });
      else {
        var p = { market: "hansijang", floor: f, booth: b, updated_at: new Date().toISOString() };
        if (g2("name")) p.name = g2("name") === "-" ? "" : g2("name"); if (g2("items")) p.items = g2("items") === "-" ? "" : g2("items");
        if (tags) p.tags = tags === "-" ? [] : tags.split("/").map(function (x) { return x.trim(); }).filter(Boolean); if (pub) p.published = pub !== "0";
        ops.push({ act: "U", k: k, row: p, old: true });
      }
    });
    var cnt = { C: 0, U: 0, D: 0 }; ops.forEach(function (o) { cnt[o.act]++; });
    out.textContent = ""; out.appendChild(el("div", null, "만들기/덮어쓰기 " + cnt.C + " · 고치기 " + cnt.U + " · 숨기기 " + cnt.D + (errs.length ? " · 오류 " + errs.length : "")));
    if (errs.length) { var ul = el("ul", "hs-errs"); errs.slice(0, 30).forEach(function (m) { ul.appendChild(el("li", null, m)); }); out.appendChild(ul); }
    if (ops.length && !errs.length) { plan = ops; $("#hsCsvG").disabled = false; } else if (errs.length) out.appendChild(el("div", null, "오류를 고친 뒤 다시 미리보기를 눌러 주세요. (오류가 있으면 아무것도 반영하지 않아요)"));
  };
  $("#hsCsvG").onclick = async function () {
    if (!plan) return; var out = $("#hsCsvO"), btn = this; btn.disabled = true; out.textContent = "반영하는 중…";
    try {
      var rows = plan.map(function (o) { return o.row; }), keys = {}; rows.forEach(function (r) { Object.keys(r).forEach(function (k) { keys[k] = 1; }); });
      // 같은 열 구성끼리 묶어 한 번에 (PostgREST 는 한 요청의 열이 같아야 해요)
      var groups = {}; rows.forEach(function (r) { var sig = Object.keys(r).sort().join("|"); (groups[sig] = groups[sig] || []).push(r); });
      for (var sig in groups) {
        var r = await fetch(SUPA.url + "/rest/v1/market_stalls?on_conflict=market,floor,booth", { method: "POST", headers: Object.assign(H(), { Prefer: "resolution=merge-duplicates,return=minimal" }), body: JSON.stringify(groups[sig]) });
        if (!r.ok) throw new Error((await r.text()).slice(0, 200));
      }
      out.textContent = "반영했어요 (" + plan.length + "곳). 손님 화면에는 '공개'로 된 곳만 보여요."; plan = null; if (U.stalls) U.stalls.reload();
    } catch (e) { out.textContent = "반영하지 못했어요: " + e.message + " (SQL universe131 을 먼저 실행했는지 확인해 주세요)"; btn.disabled = false; }
  };
  // ── 현장 확인 표시 (market_fieldcheck · 관리자만 읽음) ──
  var FC = [], fsec = el("details", "hs-fcl"); fsec.open = true; fsec.appendChild(el("summary", null, "현장 확인 목록"));
  var fbody = el("div", "hs-fcb"); fsec.appendChild(fbody); host.insertBefore(fsec, host.children[1]);
  function fcMap() { var m = {}; FC.forEach(function (r) { if (r.status === "open" && r.floor) r.keys.forEach(function (k) { m[r.floor + ":" + k] = 1; }); }); return m; }
  function fcFor(key) { return FC.filter(function (r) { return r.floor && r.keys.some(function (k) { return r.floor + ":" + k === key; }); }); }
  function setStatus(r, st) {
    fetch(SUPA.url + "/rest/v1/market_fieldcheck?id=eq." + r.id, { method: "PATCH", headers: Object.assign(H(), { Prefer: "return=minimal" }), body: JSON.stringify({ status: st, checked_at: st === "open" ? null : new Date().toISOString() }) })
      .then(function (x) { if (!x.ok) throw 0; r.status = st; drawFC(); showPanel(); }).catch(function () { fbody.insertBefore(el("div", "hs-errs", "저장하지 못했어요. 다시 시도해 주세요."), fbody.firstChild); });
  }
  function acts(r) {
    var w = el("div", "hs-row"); [["done", "확인 완료"], ["skip", "건너뜀"], ["open", "다시 열기"]].forEach(function (a) { if (a[0] === r.status) return; var b = el("button", "hs-btn", a[1]); b.type = "button"; b.onclick = function () { setStatus(r, a[0]); }; w.appendChild(b); }); return w;
  }
  function drawFC() {
    fbody.textContent = ""; var open = FC.filter(function (r) { return r.status === "open"; });
    fsec.querySelector("summary").textContent = "현장 확인 목록 · 남은 " + open.length + "건 / 전체 " + FC.length + "건";
    FC.forEach(function (r) {
      var row = el("div", "hs-fci" + (r.status !== "open" ? " hs-done" : ""));
      var label = (r.floor ? r.floor + "층 " + r.keys.join(", ") + "호" : "공통") + (r.status !== "open" ? " · " + (r.status === "done" ? "확인함" : "건너뜀") : "");
      var b = el("button", "hs-fcgo", label); b.type = "button"; b.disabled = !r.floor;
      b.onclick = function () { var i = U.data[r.floor].booths.findIndex(function (x) { return x[0] === r.keys[0]; }); if (i >= 0) U.selectBooth(r.floor, i); };
      row.appendChild(b); row.appendChild(el("div", "hs-fcn", r.note)); if (!r.floor || true) row.appendChild(acts(r)); fbody.appendChild(row);
    });
    U.o.fc = fcMap(); U.redraw();
  }
  function showPanel() {
    var sel = U.sel; if (!sel || !U.panelBox) return; var key = sel.f + ":" + U.data[sel.f].booths[sel.i][0], rs = fcFor(key); if (!rs.length) return;
    var old = U.panelBox.querySelector(".hs-fcp"); if (old) old.remove();
    var box = el("div", "hs-fcp"); box.appendChild(el("div", "hs-fct", "🔒 현장 확인 (관리자만 보여요)"));
    rs.forEach(function (r) { box.appendChild(el("div", null, r.note + (r.status !== "open" ? " · " + (r.status === "done" ? "확인함" : "건너뜀") : ""))); box.appendChild(acts(r)); });
    U.panelBox.insertBefore(box, U.panelBox.firstChild);
  }
  U.on("select", function (s) { if (s.type === "booth") showPanel(); });
  fetch(SUPA.url + "/rest/v1/market_fieldcheck?market=eq.hansijang&select=*&order=id.asc", { headers: H() })
    .then(function (r) { return r.ok ? r.json() : null; }).then(function (rows) { if (!rows) { fbody.textContent = "현장 확인 표를 읽지 못했어요 (SQL universe131 실행 전일 수 있어요)."; return; } FC = rows; drawFC(); }).catch(function () {});
  // ── 위치 기준점 (market_geo_ref): 지도의 한 칸 ↔ 그 자리 위도 · 경도 · 3개 이상이면 손님 화면에 '내 위치' 버튼 ──
  var gsec = el("details", "hs-geo"); gsec.appendChild(el("summary", null, "위치 기준점 (내 위치 버튼용)")); host.appendChild(gsec);
  var gb = el("div", "hs-gb"); gsec.appendChild(gb); var GR = [], pick = null;
  function drawGeo() {
    gsec.querySelector("summary").textContent = "위치 기준점 · " + GR.length + "개 " + (GR.length >= 3 ? "(손님 화면에 내 위치 버튼이 보여요)" : "(3개 이상이면 내 위치 버튼이 생겨요)");
    gb.textContent = "";
    GR.forEach(function (r) { var row = el("div", "hs-fci"); row.appendChild(el("div", "hs-fcn", (r.label || "기준점") + " · 지도 " + Math.round(r.x) + "," + Math.round(r.y) + " · " + r.lat.toFixed(6) + ", " + r.lng.toFixed(6))); var d = el("button", "hs-btn", "삭제"); d.type = "button"; d.onclick = function () { fetch(SUPA.url + "/rest/v1/market_geo_ref?id=eq." + r.id, { method: "DELETE", headers: H() }).then(function () { loadGeo(); }); }; row.appendChild(d); gb.appendChild(row); });
    var f = el("div", "hs-gf");
    f.innerHTML = '<p class="hs-hint">1) 지도에서 기준으로 삼을 칸이나 시설을 눌러요. 2) 그 자리에 서서 [지금 GPS로 채우기]를 누르거나 위도 · 경도를 직접 적어요. 3) 저장. 서로 멀리 떨어진 곳 3개 이상이 좋아요.</p><div class="hs-pickd" id="hsPickD">고른 곳: 없음</div><label class="hs-sr" for="hsGl">이름</label><input id="hsGl" placeholder="이름 (예: 게이트 03 앞)"><label class="hs-sr" for="hsGa">위도</label><input id="hsGa" inputmode="decimal" placeholder="위도 (예: 16.0678)"><label class="hs-sr" for="hsGo">경도</label><input id="hsGo" inputmode="decimal" placeholder="경도 (예: 108.2247)"><div class="hs-row"><button type="button" class="hs-btn" id="hsGg">지금 GPS로 채우기</button><button type="button" class="hs-btn hs-go" id="hsGs">저장</button></div><div class="hs-out" id="hsGm" aria-live="polite"></div>';
    gb.appendChild(f);
    f.querySelector("#hsGg").onclick = function () { var m = f.querySelector("#hsGm"); if (!navigator.geolocation) { m.textContent = "이 브라우저에서는 위치를 쓸 수 없어요."; return; } m.textContent = "위치 확인 중…"; navigator.geolocation.getCurrentPosition(function (p) { f.querySelector("#hsGa").value = p.coords.latitude.toFixed(6); f.querySelector("#hsGo").value = p.coords.longitude.toFixed(6); m.textContent = "채웠어요 (오차 약 " + Math.round(p.coords.accuracy) + "m). 오차가 크면 밖에서 다시 눌러 보세요."; }, function () { m.textContent = "위치를 읽지 못했어요."; }, { enableHighAccuracy: true, timeout: 15000 }); };
    f.querySelector("#hsGs").onclick = function () {
      var m = f.querySelector("#hsGm"), lat = parseFloat(f.querySelector("#hsGa").value), lng = parseFloat(f.querySelector("#hsGo").value);
      if (!pick) { m.textContent = "먼저 지도에서 칸이나 시설을 눌러 주세요."; return; } if (!isFinite(lat) || !isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) { m.textContent = "위도 · 경도를 숫자로 적어 주세요."; return; }
      fetch(SUPA.url + "/rest/v1/market_geo_ref", { method: "POST", headers: Object.assign(H(), { Prefer: "return=minimal" }), body: JSON.stringify({ market: "hansijang", floor: pick.f, label: f.querySelector("#hsGl").value.trim() || pick.label, lat: lat, lng: lng, x: pick.x, y: pick.y }) })
        .then(function (r) { if (!r.ok) throw 0; loadGeo(); if (U.gps) U.gps.reload(); }).catch(function () { m.textContent = "저장하지 못했어요 (SQL universe131 실행 전일 수 있어요)."; });
    };
    if (pick) f.querySelector("#hsPickD").textContent = "고른 곳: " + pick.label + " (지도 " + Math.round(pick.x) + "," + Math.round(pick.y) + ")";
  }
  function loadGeo() { fetch(SUPA.url + "/rest/v1/market_geo_ref?market=eq.hansijang&select=*&order=id.asc", { headers: H() }).then(function (r) { return r.ok ? r.json() : []; }).then(function (rows) { GR = Array.isArray(rows) ? rows : []; drawGeo(); }).catch(function () {}); }
  U.on("select", function (s) {
    if (s.type === "booth") { var b = U.data[s.f].booths[s.i]; pick = { f: s.f, x: b[2] + b[4] / 2, y: b[3] + b[5] / 2, label: s.f + "층 " + b[0] + "호" }; }
    else { var m = U.data[s.f].facilities[s.i]; pick = { f: s.f, x: m[2], y: m[3], label: s.f + "층 " + m[1] }; }
    var d = document.getElementById("hsPickD"); if (d) d.textContent = "고른 곳: " + pick.label + " (지도 " + Math.round(pick.x) + "," + Math.round(pick.y) + ")";
  });
  loadGeo();
  document.dispatchEvent(new CustomEvent("hsj-admin-ready", { detail: U }));
})(window);

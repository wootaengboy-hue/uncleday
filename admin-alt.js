/* 🔁 대체 업체 찾기 (조건 필터 5단계 · 직원용 · 지연 불러오기)
   - 예약한 업체가 못 받을 때, 같은 날짜 · 시간에 영업하는 비슷한 업체를 찾아요 (화면에서만 계산 · DB 변경 없음).
   - 영업시간(hours 또는 open/close/closed)만 봐요. **빈 자리(예약 현황)는 몰라요** → 꼭 업체에 확인해야 해요.
   - 영업시간 정보가 없는 업체는 '모름'으로 따로 모아요 (영업 중이라고 말하지 않아요).
   - 업체 연락처는 쓰지 않아요 (이름 · 거리 · 영업시간 · 가격 · 지원 항목만). */
(function () {
  "use strict";
  var FEATS = [["pickup", "픽업"], ["card", "카드"], ["couple", "커플룸"], ["shower", "샤워"], ["kids", "어린이"], ["pregnant", "임산부"]];
  var HH = function (t) { var m = /^(\d{1,2}):(\d{2})$/.exec(String(t || "").trim()); return m ? (+m[1]) * 60 + (+m[2]) : null; };
  var fmt = function (m) { m = ((m % 1440) + 1440) % 1440; return String(Math.floor(m / 60)).padStart(2, "0") + ":" + String(m % 60).padStart(2, "0"); };

  // 요일(0=일 … 6=토)의 영업 구간 목록 [[시작분, 끝분], …] · 정보가 없으면 null · 쉬는 날은 []
  function dayRanges(s, wd) {
    var raw;
    if (s.hours && typeof s.hours === "object" && !Array.isArray(s.hours)) raw = s.hours[wd] || [];
    else if (s.open && s.close) raw = (s.closed || []).indexOf(wd) >= 0 ? [] : [[s.open, s.close]];
    else return null;
    var out = [];
    raw.forEach(function (r) {
      var a = HH(r[0]), b = r[1] === "24:00" ? 1440 : HH(r[1]);
      if (a == null || b == null) return;
      if (b <= a) b += 1440;   // 자정을 넘기는 영업 · 시작 = 끝이면 24시간
      out.push([a, b]);
    });
    return out;
  }
  // 그 날짜 · 시간에 duration 분 동안 열려 있는지: ok(끝까지) · late(시작은 하지만 중간에 닫음) · closed · unknown
  function openAt(s, dateStr, timeStr, dur) {
    var d = new Date(dateStr + "T00:00:00Z"), start = HH(timeStr);
    if (isNaN(d.getTime()) || start == null) return { st: "unknown", text: "" };
    var wd = d.getUTCDay(), cur = dayRanges(s, wd), prev = dayRanges(s, (wd + 6) % 7);
    if (cur === null && prev === null) return { st: "unknown", text: "" };
    var end = start + (+dur > 0 ? +dur : 60);
    var pv = (prev || []).map(function (r) { return [r[0] - 1440, r[1] - 1440]; }).filter(function (r) { return r[1] > 0; });
    var all = (cur || []).concat(pv), text = (cur || []).map(function (r) { return fmt(r[0]) + "–" + fmt(r[1]); }).join(", ") || "쉬는 날";
    for (var i = 0; i < all.length; i++) if (all[i][0] <= start && end <= all[i][1]) return { st: "ok", text: text };
    for (var j = 0; j < all.length; j++) if (all[j][0] <= start && start < all[j][1]) return { st: "late", text: text, closeAt: fmt(all[j][1]) };
    return { st: "closed", text: text };
  }
  function km(a, b) {
    var R = 6371, r = function (x) { return x * Math.PI / 180; }, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // 후보 찾기: f = {city, grp, grpOf, date, time, dur, ko, feat[], max, from:[lat,lng]|null, excludeId}
  function find(list, f, isPub) {
    var out = { ok: [], late: [], unknown: [], closedN: 0, total: 0 };
    list.forEach(function (s) {
      if (!s || s.id === f.excludeId || (isPub && !isPub(s))) return;
      if (f.city && s.city !== f.city) return;
      if (f.grp && f.grpOf(s) !== f.grp) return;
      if (f.ko && (s.staffLangs || []).indexOf("ko") < 0) return;
      for (var i = 0; i < (f.feat || []).length; i++) if (!(s.feat && s.feat[f.feat[i]] === true)) return;
      if (f.max > 0 && !(s.rep && +s.rep.price > 0 && +s.rep.price <= f.max)) return;
      out.total++;
      var o = openAt(s, f.date, f.time, f.dur), row = { s: s, o: o, d: f.from && s.geo ? km(f.from, s.geo) : null };
      if (o.st === "closed") out.closedN++; else out[o.st].push(row);
    });
    var cmp = function (a, b) {
      return (b.s.verified ? 1 : 0) - (a.s.verified ? 1 : 0) || (b.s.best ? 1 : 0) - (a.s.best ? 1 : 0)
        || ((a.d == null ? 1e9 : a.d) - (b.d == null ? 1e9 : b.d)) || (+b.s.rating || 0) - (+a.s.rating || 0);
    };
    ["ok", "late", "unknown"].forEach(function (k) { out[k].sort(cmp); });
    return out;
  }
  window.ALT_ENGINE = { dayRanges: dayRanges, openAt: openAt, find: find, km: km };

  /* ===== 화면 ===== */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var nm = function (s) { return (s.name && (s.name.ko || s.name.en)) || s.id; };
  var link = function (id) { return "https://www.uncleday.com/#/shop/" + encodeURIComponent(id); };
  var money = function (n) { n = +n; return n >= 1e6 ? "₫" + (n / 1e6).toFixed(n % 1e6 ? 1 : 0).replace(/\.0$/, "") + "M" : "₫" + Math.round(n / 1000) + "K"; };
  var today = function () { return typeof vnToday === "function" ? vnToday() : new Date().toISOString().slice(0, 10); };

  window.openAltShops = function openAltShops(opt) {
    opt = opt || {};
    var all = (typeof shops !== "undefined" ? shops : []), META_ = typeof META !== "undefined" ? META : {};
    var isPub = function (s) { return !META_[s.id] || META_[s.id].published !== false; };
    var b = opt.booking || null, origin = b ? all.find(function (s) { return s.id === b.shop_id; }) : null;
    var grpOf = function (s) { return typeof catGroup === "function" ? catGroup(s.cat).id : s.cat; };
    var st = { city: origin ? origin.city : "", grp: origin ? grpOf(origin) : "", date: (b && b.visit_date) || today(), time: (b && b.visit_time) || "14:00", dur: (b && +b.menu_min) || 60, ko: false, feat: [], max: 0, more: 40 };
    var d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = '<div class="modal bulk-modal" style="max-width:920px;width:96vw"><h2>🔁 대체 업체 찾기' + (origin ? ' <small class="hint">원래 업체: ' + esc(nm(origin)) + "</small>" : "") + '</h2><div id="altBody"></div></div>';
    document.body.appendChild(d);
    var body = d.querySelector("#altBody"), cities = (typeof CITIES !== "undefined" ? CITIES : []), cats = (typeof CATEGORIES !== "undefined" ? CATEGORIES : []);
    var cityN = function (c) { return (c.name && (c.name.ko || c.name.en)) || c.id; };
    var from = origin && origin.geo ? origin.geo : null;

    var rowHtml = function (r, kind) {
      var s = r.s, yes = FEATS.filter(function (f) { return s.feat && s.feat[f[0]] === true; }).map(function (f) { return f[1]; });
      var warn = kind === "late" ? '<span style="color:#b45309;font-weight:700">⚠ ' + esc(r.o.closeAt) + '에 닫아서 서비스가 끝나기 전에 마감</span>' : kind === "unknown" ? '<span style="color:#6b6b6b">영업시간 정보 없음</span>' : "";
      return '<div class="alt-row" style="border:1px solid #e5e0d4;border-radius:10px;padding:10px;margin:6px 0;background:#fff;display:flex;gap:10px;justify-content:space-between;flex-wrap:wrap">'
        + '<div style="min-width:200px;flex:1"><b>' + esc(nm(s)) + "</b>" + (s.verified ? ' <span style="background:#e3f4ea;color:#116241;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">입점 확인</span>' : "") + (s.best ? ' <span style="background:#fff6d6;color:#8a6200;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">✦ 인증</span>' : "")
        + '<div style="font-size:13px;color:#444;margin-top:3px">' + (r.d != null ? "📍 " + (r.d < 1 ? Math.round(r.d * 1000) + "m" : r.d.toFixed(1) + "km") + " · " : "") + (kind === "unknown" ? "" : "🕒 " + esc(r.o.text) + " · ") + (s.rep && +s.rep.price > 0 ? "대표 " + (s.rep.min ? s.rep.min + "분 " : "") + money(s.rep.price) : "가격 모름") + ((s.staffLangs || []).indexOf("ko") >= 0 ? " · 🇰🇷 한국어" : "") + "</div>"
        + (yes.length ? '<div style="font-size:12px;color:#116241;margin-top:3px">확인된 항목: ' + esc(yes.join(" · ")) + "</div>" : "") + (warn ? '<div style="font-size:12.5px;margin-top:3px">' + warn + "</div>" : "") + "</div>"
        + '<div style="display:flex;gap:6px;align-items:center"><a class="btn sm" href="' + esc(link(s.id)) + '" target="_blank" rel="noopener noreferrer">업체 페이지</a><button class="btn sm" data-copy="' + esc(s.id) + '" type="button">📋 복사</button></div></div>';
    };
    var draw = function () {
      var res = find(all, { city: st.city, grp: st.grp, grpOf: grpOf, date: st.date, time: st.time, dur: st.dur, ko: st.ko, feat: st.feat, max: st.max, from: from, excludeId: b && b.shop_id }, isPub);
      var sel = function (id, opts, cur) { return '<select id="' + id + '" style="width:auto;max-width:100%">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; };
      var lab = function (t, inner) { return '<label class="f" style="display:flex;flex-direction:column;gap:2px;font-size:12.5px;font-weight:700">' + t + inner + "</label>"; };
      body.innerHTML = '<p class="hint" style="margin:0 0 8px;background:#fff7e6;border:1px solid #f1d9a8;border-radius:8px;padding:8px">영업시간만 보고 골라요. <b>빈 자리는 몰라요</b> → 손님께 안내하기 전에 꼭 업체에 확인해 주세요. 영업시간 정보가 없는 업체는 따로 모아 두었어요.</p>'
        + (b ? '<p class="hint" style="margin:0 0 6px">예약 ' + esc(b.visit_date || "") + " " + esc(b.visit_time || "") + " · " + esc(b.people || "") + "명 · 메뉴 " + esc(b.menu_min || "?") + "분 기준으로 채웠어요</p>" : "")
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:8px">'
        + lab("도시", sel("aCity", [["", "전체"]].concat(cities.map(function (c) { return [c.id, cityN(c)]; })), st.city))
        + lab("분야", sel("aGrp", [["", "전체"]].concat(cats.map(function (c) { return [c.id, (c.name && (c.name.ko || c.name.en)) || c.id]; })), st.grp))
        + lab("날짜", '<input type="date" id="aDate" value="' + esc(st.date) + '">') + lab("시작 시간", '<input type="time" id="aTime" value="' + esc(st.time) + '">')
        + lab("서비스 시간(분)", '<input type="number" id="aDur" min="15" step="15" value="' + st.dur + '" style="width:90px">')
        + lab("대표 가격 상한(₫ · 비우면 없음)", '<input type="number" id="aMax" min="0" step="50000" value="' + (st.max || "") + '" style="width:130px">') + "</div>"
        + '<div class="checks" style="display:flex;gap:10px;flex-wrap:wrap;margin-bottom:8px;font-size:13px"><label><input type="checkbox" id="aKo" ' + (st.ko ? "checked" : "") + "> 🇰🇷 한국어 응대</label>"
        + FEATS.map(function (f) { return '<label><input type="checkbox" data-af="' + f[0] + '" ' + (st.feat.indexOf(f[0]) >= 0 ? "checked" : "") + "> " + f[1] + "</label>"; }).join("") + '<small class="hint">체크한 항목은 \'있음\'으로 확인된 업체만 나와요 (모름은 빠져요)</small></div>'
        + '<div style="overflow:auto;max-height:52vh">'
        + '<h3 style="margin:8px 0 2px;font-size:15px">✅ 그 시간에 영업해요 <small>' + res.ok.length + "곳</small></h3>" + (res.ok.length ? res.ok.slice(0, st.more).map(function (r) { return rowHtml(r, "ok"); }).join("") : '<p class="hint">조건에 맞는 곳이 없어요 · 도시 · 분야 · 항목 조건을 줄여 보세요</p>')
        + (res.ok.length > st.more ? '<p style="text-align:center"><button class="btn sm" id="aMore" type="button">더 보기 (' + (res.ok.length - st.more) + "곳 남음)</button></p>" : "")
        + (res.late.length ? '<h3 style="margin:12px 0 2px;font-size:15px">⚠ 시작은 되지만 서비스 도중에 마감 <small>' + res.late.length + "곳</small></h3>" + res.late.slice(0, 15).map(function (r) { return rowHtml(r, "late"); }).join("") : "")
        + (res.unknown.length ? '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">❔ 영업시간 정보가 없는 곳 ' + res.unknown.length + "곳 (영업 여부 모름)</summary>" + res.unknown.slice(0, 30).map(function (r) { return rowHtml(r, "unknown"); }).join("") + "</details>" : "")
        + '<p class="hint" style="margin-top:10px">그 시간에 문을 닫는 곳 ' + res.closedN + "곳은 뺐어요 · 조건에 맞는 업체 전체 " + res.total + "곳</p></div>"
        + '<div class="btns" style="margin-top:10px"><button class="btn" id="aCopy" type="button" ' + (res.ok.length ? "" : "disabled") + '>📋 위 5곳 이름 · 링크 복사</button><button class="btn" data-no>닫기</button></div>';
      var re = function () { draw(); };
      body.querySelector("#aCity").onchange = function (e) { st.city = e.target.value; st.more = 40; re(); };
      body.querySelector("#aGrp").onchange = function (e) { st.grp = e.target.value; st.more = 40; re(); };
      body.querySelector("#aDate").onchange = function (e) { if (e.target.value) { st.date = e.target.value; re(); } };
      body.querySelector("#aTime").onchange = function (e) { if (e.target.value) { st.time = e.target.value; re(); } };
      body.querySelector("#aDur").onchange = function (e) { st.dur = Math.max(15, +e.target.value || 60); re(); };
      body.querySelector("#aMax").onchange = function (e) { st.max = Math.max(0, +e.target.value || 0); st.more = 40; re(); };
      body.querySelector("#aKo").onchange = function (e) { st.ko = e.target.checked; re(); };
      body.querySelectorAll("[data-af]").forEach(function (x) { x.onchange = function () { var k = x.getAttribute("data-af"); st.feat = x.checked ? st.feat.concat([k]) : st.feat.filter(function (y) { return y !== k; }); re(); }; });
      if (body.querySelector("#aMore")) body.querySelector("#aMore").onclick = function () { st.more += 40; re(); };
      var copy = function (t) { try { navigator.clipboard.writeText(t).then(function () { toast("복사했어요"); }, function () { toast("복사하지 못했어요"); }); } catch (e) { toast("복사하지 못했어요"); } };
      body.querySelectorAll("[data-copy]").forEach(function (x) { x.onclick = function () { var s = all.find(function (y) { return y.id === x.getAttribute("data-copy"); }); if (s) copy(nm(s) + "\n" + link(s.id)); }; });
      body.querySelector("#aCopy").onclick = function () { copy(res.ok.slice(0, 5).map(function (r) { return nm(r.s) + "\n" + link(r.s.id); }).join("\n\n")); };
      body.querySelector("[data-no]").onclick = function () { d.remove(); };
    };
    draw();
  };
})();

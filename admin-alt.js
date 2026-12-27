/* 🔁 대체 업체 찾기 (조건 필터 5단계 · 직원용 · 지연 불러오기)
   - 예약한 업체가 못 받을 때, 같은 날짜 · 시간에 영업하는 비슷한 업체를 찾아요 (화면에서만 계산 · DB 변경 없음).
   - 영업시간(hours 또는 open/close/closed)만 봐요. **빈 자리(예약 현황)는 몰라요** → 꼭 업체에 확인해야 해요.
   - 영업시간 정보가 없는 업체는 '모름'으로 따로 모아요 (영업 중이라고 말하지 않아요). 날짜 · 시간을 비우면 영업시간은 안 보고 조건만 걸러요.
   - 고른 조건(픽업 · 카드 …)의 정보가 없는 업체는 빼지 않고 '확인 필요'에 따로 모아요 (모름 ≠ 없음 · 없음으로 확인된 곳만 빼요).
   - 기본은 입점 확인 + 공개 업체만 · '미입점 포함'을 체크하면 준비 중 업체도 봐요.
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
  // 어제 · 오늘 · 내일 구간을 한 줄로 이어 붙여요 (끝과 시작이 맞닿으면 하나로 · 24시간 업체는 날짜가 넘어가도 계속 영업)
  function merged(s, wd) {
    var cur = dayRanges(s, wd), prev = dayRanges(s, (wd + 6) % 7), next = dayRanges(s, (wd + 1) % 7);
    if (cur === null && prev === null && next === null) return null;
    var all = (prev || []).map(function (r) { return [r[0] - 1440, r[1] - 1440]; }).concat(cur || [], (next || []).map(function (r) { return [r[0] + 1440, r[1] + 1440]; }));
    all.sort(function (x, y) { return x[0] - y[0]; });
    var out = [];
    all.forEach(function (r) { var l = out[out.length - 1]; if (l && r[0] <= l[1]) l[1] = Math.max(l[1], r[1]); else out.push([r[0], r[1]]); });
    return { all: out, cur: cur };
  }
  // 그 날짜 · 시간에 duration 분 동안 열려 있는지: ok(끝까지) · late(시작은 하지만 중간에 닫음) · closed · unknown
  function openAt(s, dateStr, timeStr, dur) {
    var d = new Date(dateStr + "T00:00:00Z"), start = HH(timeStr);
    if (isNaN(d.getTime()) || start == null) return { st: "unknown", text: "" };
    var m = merged(s, d.getUTCDay());
    if (!m) return { st: "unknown", text: "" };
    var end = start + (+dur > 0 ? +dur : 60), all = m.all;
    var text = (m.cur || []).map(function (r) { return fmt(r[0]) + "–" + fmt(r[1]); }).join(", ") || "쉬는 날";
    for (var i = 0; i < all.length; i++) if (all[i][0] <= start && end <= all[i][1]) return { st: "ok", text: text };
    for (var j = 0; j < all.length; j++) if (all[j][0] <= start && start < all[j][1]) return { st: "late", text: text, closeAt: fmt(all[j][1]) };
    return { st: "closed", text: text };
  }
  function km(a, b) {
    var R = 6371, r = function (x) { return x * Math.PI / 180; }, dLa = r(b[0] - a[0]), dLo = r(b[1] - a[1]);
    var h = Math.sin(dLa / 2) * Math.sin(dLa / 2) + Math.cos(r(a[0])) * Math.cos(r(b[0])) * Math.sin(dLo / 2) * Math.sin(dLo / 2);
    return 2 * R * Math.asin(Math.sqrt(h));
  }
  // 조건 하나의 상태: 1 있음 · 0 없음 · -1 모름 (모름은 '없음'이 아니에요) · ko 는 응대 언어 목록으로 (목록이 비어 있으면 모름)
  function tri(s, k) {
    if (k === "ko") { var l = s.staffLangs || []; return l.indexOf("ko") >= 0 ? 1 : (l.length ? 0 : -1); }
    var v = s.feat && s.feat[k]; return v === true ? 1 : v === false ? 0 : -1;
  }
  // 범위: 공개 업체 · (기본) 입점 확인 업체만 · 도시 · 분야
  function inScope(s, f, isPub) {
    if (!s || s.id === f.excludeId || (isPub && !isPub(s))) return false;
    if (!f.inc && s.verified === false) return false;
    if (f.city && s.city !== f.city) return false;
    if (f.grp && f.grpOf(s) !== f.grp) return false;
    return true;
  }
  // 칩 옆 숫자: 범위 안에서 확인(있음) · 정보 없음(모름) · 없음 곳 수
  function chipStats(list, f, isPub) {
    var out = {}; ["ko"].concat(FEATS.map(function (x) { return x[0]; })).forEach(function (k) { out[k] = { yes: 0, unk: 0, no: 0 }; });
    list.forEach(function (s) {
      if (!inScope(s, f, isPub)) return;
      Object.keys(out).forEach(function (k) { var t = tri(s, k); out[k][t === 1 ? "yes" : t === 0 ? "no" : "unk"]++; });
    });
    return out;
  }
  // 후보 찾기: f = {city, grp, grpOf, date, time, dur, ko, feat[], max, from:[lat,lng]|null, excludeId, inc}
  //  · 날짜 · 시간 중 하나라도 비었으면 영업시간은 보지 않아요 (조건만 걸러요)
  //  · 고른 조건이 '없음'이면 빼고, '모름'이면 빼지 않고 '확인 필요'(need)에 따로 모아요
  function find(list, f, isPub) {
    var out = { ok: [], late: [], unknown: [], need: [], closedN: 0, total: 0, noN: 0, priced: 0, priceOut: 0, useTime: false };
    var want = (f.ko ? ["ko"] : []).concat(f.feat || []);
    var useTime = !!f.date && !isNaN(new Date(f.date + "T00:00:00Z").getTime()) && HH(f.time) != null;
    out.useTime = useTime;
    list.forEach(function (s) {
      if (!inScope(s, f, isPub)) return;
      var miss = [], bad = false;
      want.forEach(function (k) { var t = tri(s, k); if (t === 0) bad = true; else if (t === -1) miss.push(k); });
      if (bad) { out.noN++; return; }
      if (f.max > 0) {
        if (!(s.rep && +s.rep.price > 0)) return;   // 대표 가격이 없는 업체는 대상에서 빼요 (메뉴 가격으로 대신하지 않아요)
        out.priced++;
        if (+s.rep.price > f.max) { out.priceOut++; return; }
      }
      out.total++;
      var o = useTime ? openAt(s, f.date, f.time, f.dur) : { st: "ok", text: "", skip: true };
      var row = { s: s, o: o, miss: miss, d: f.from && s.geo ? km(f.from, s.geo) : null };
      if (o.st === "closed") { out.closedN++; return; }
      if (miss.length) out.need.push(row); else out[o.st].push(row);
    });
    var cmp = function (a, b) {
      return (b.s.verified ? 1 : 0) - (a.s.verified ? 1 : 0) || (b.s.best ? 1 : 0) - (a.s.best ? 1 : 0)
        || ((a.d == null ? 1e9 : a.d) - (b.d == null ? 1e9 : b.d)) || (+b.s.rating || 0) - (+a.s.rating || 0);
    };
    ["ok", "late", "unknown", "need"].forEach(function (k) { out[k].sort(cmp); });
    return out;
  }
  window.ALT_ENGINE = { dayRanges: dayRanges, openAt: openAt, find: find, km: km, chipStats: chipStats, tri: tri };


  /* ===== 화면 ===== */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var nm = function (s) { return (s.name && (s.name.ko || s.name.en)) || s.id; };
  /* 카톡 · 메신저가 미리보기(사진 · 이름)를 읽으려면 og 태그가 있는 업체 전용 페이지 /s/<아이디>/ 여야 해요 (# 주소는 첫 화면 미리보기로 나와요) · 입점 확인 · 준비 중 업체 모두 자동 생성 · 관리자는 한국어 화면이라 한국어 주소 (지도 카드 pageUrl 의 ko 규칙과 같음) */
  var link = function (id) { return "https://www.uncleday.com/s/" + encodeURIComponent(id) + "/"; };
  var money = function (n) { n = +n; return n >= 1e6 ? "₫" + (n / 1e6).toFixed(n % 1e6 ? 1 : 0).replace(/\.0$/, "") + "M" : "₫" + Math.round(n / 1000) + "K"; };
  var today = function () { return typeof vnToday === "function" ? vnToday() : new Date().toISOString().slice(0, 10); };

  window.openAltShops = function openAltShops(opt) {
    opt = opt || {};
    var all = (typeof shops !== "undefined" ? shops : []), META_ = typeof META !== "undefined" ? META : {};
    var isPub = function (s) { return !META_[s.id] || META_[s.id].published !== false; };
    var b = opt.booking || null, origin = b ? all.find(function (s) { return s.id === b.shop_id; }) : null;
    var grpOf = function (s) { return typeof catGroup === "function" ? catGroup(s.cat).id : s.cat; };
    var st = { city: origin ? origin.city : "", grp: origin ? grpOf(origin) : "", date: (b && b.visit_date) || today(), time: (b && b.visit_time) || "14:00", dur: (b && +b.menu_min) || 60, ko: false, feat: [], max: 0, more: 40, inc: false, sel: [] };
    var d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = '<div class="modal bulk-modal" style="max-width:920px;width:96vw"><h2>🔁 대체 업체 찾기' + (origin ? ' <small class="hint">원래 업체: ' + esc(nm(origin)) + "</small>" : "") + '</h2><div id="altBody"></div></div>';
    document.body.appendChild(d);
    var body = d.querySelector("#altBody"), cities = (typeof CITIES !== "undefined" ? CITIES : []), cats = (typeof CATEGORIES !== "undefined" ? CATEGORIES : []);
    var cityN = function (c) { return (c.name && (c.name.ko || c.name.en)) || c.id; };
    var from = origin && origin.geo ? origin.geo : null;

    var LAB = { ko: "🇰🇷 한국어 응대" }; FEATS.forEach(function (f) { LAB[f[0]] = f[1]; });
    var CLR = { ko: ["날짜 지우기", "시간 지우기"], en: ["Clear date", "Clear time"], vi: ["Xóa ngày", "Xóa giờ"], ja: ["日付を消す", "時刻を消す"], zh: ["清除日期", "清除时间"], "zh-tw": ["清除日期", "清除時間"], ru: ["Очистить дату", "Очистить время"], fr: ["Effacer la date", "Effacer l'heure"], de: ["Datum löschen", "Uhrzeit löschen"], es: ["Borrar fecha", "Borrar hora"], hi: ["तारीख़ हटाएँ", "समय हटाएँ"], th: ["ล้างวันที่", "ล้างเวลา"], id: ["Hapus tanggal", "Hapus waktu"] };
    var clrText = function (k) { var l = String(document.documentElement.lang || "ko").toLowerCase(), a = CLR[l] || CLR[l.slice(0, 2)] || CLR.ko; return a[k === "date" ? 0 : 1]; };
    // 입력칸 안쪽 오른쪽 ✕ (값이 있을 때만 · 터치 44px · 오른쪽 40px 는 비워 두어 브라우저 달력/시계 아이콘과 안 겹쳐요)
    var clrWrap = function (k, id, type, w) {
      return '<span style="position:relative;display:inline-block;width:' + w + 'px;max-width:100%"><input type="' + type + '" id="' + id + '" value="' + esc(st[k]) + '" style="width:100%;box-sizing:border-box;' + (st[k] ? "padding-right:44px" : "") + '">'
        + (st[k] ? '<button type="button" data-clr="' + k + '" aria-label="' + esc(clrText(k)) + '" title="' + esc(clrText(k)) + '" style="position:absolute;right:0;top:50%;transform:translateY(-50%);width:44px;height:44px;border:0;background:none;padding:0;cursor:pointer;font-size:15px;line-height:1;color:#6b6b6b;display:flex;align-items:center;justify-content:center">✕</button>' : "") + "</span>";
    };
    var rowHtml = function (r, kind) {
      var s = r.s, yes = FEATS.filter(function (f) { return s.feat && s.feat[f[0]] === true; }).map(function (f) { return f[1]; });
      var warn = kind === "late" ? '<span style="color:#b45309;font-weight:700">⚠ ' + esc(r.o.closeAt) + '에 닫아서 서비스가 끝나기 전에 마감</span>' : kind === "unknown" ? '<span style="color:#6b6b6b">영업시간 정보 없음</span>' : "";
      if (kind === "need") {
        warn = '<span style="color:#b45309;font-weight:700">확인 필요: ' + esc(r.miss.map(function (k) { return LAB[k].replace("🇰🇷 ", ""); }).join(" · ")) + " 정보 없음 → 업체에 물어봐 주세요</span>"
          + (r.o.skip ? "" : r.o.st === "late" ? '<br><span style="color:#b45309">⚠ ' + esc(r.o.closeAt) + "에 마감 (서비스 도중)</span>" : r.o.st === "unknown" ? '<br><span style="color:#6b6b6b">영업시간 정보 없음</span>' : "");
      }
      var showTime = r.o && !r.o.skip && r.o.text && kind !== "unknown";
      var need = kind === "need", on = st.sel.indexOf(s.id) >= 0;
      return '<div class="alt-row" style="border:1px solid #e5e0d4;' + (need ? "border-left:4px solid #b45309;" : "") + 'border-radius:10px;padding:10px;margin:6px 0;background:#fff;display:flex;gap:6px 10px;justify-content:space-between;flex-wrap:wrap;align-items:flex-start">'
        + '<label class="alt-sel" style="flex:none;width:44px;height:44px;margin:-8px 0 -8px -10px;display:flex;align-items:center;justify-content:center;cursor:pointer"><input type="checkbox" data-sel="' + esc(s.id) + '" ' + (on ? "checked" : "") + ' style="width:22px;height:22px;margin:0;accent-color:' + (need ? "#b45309" : "#116241") + '" aria-label="복사할 업체로 선택: ' + esc(nm(s)) + (need ? " (확인 필요)" : "") + '"></label>'
        + '<div style="min-width:140px;flex:1"><b>' + esc(nm(s)) + "</b>" + (s.verified ? ' <span style="background:#e3f4ea;color:#116241;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">입점 확인</span>' : ' <span style="background:#eee;color:#555;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">준비 중</span>') + (s.best ? ' <span style="background:#fff6d6;color:#8a6200;border-radius:999px;padding:1px 8px;font-size:12px;font-weight:700">✦ 인증</span>' : "")
        + '<div style="font-size:13px;color:#444;margin-top:3px">' + (r.d != null ? "📍 " + (r.d < 1 ? Math.round(r.d * 1000) + "m" : r.d.toFixed(1) + "km") + " · " : "") + (showTime ? "🕒 " + esc(r.o.text) + " · " : "") + (s.rep && +s.rep.price > 0 ? "대표 " + (s.rep.min ? s.rep.min + "분 " : "") + money(s.rep.price) : "가격 모름") + ((s.staffLangs || []).indexOf("ko") >= 0 ? " · 🇰🇷 한국어" : "") + "</div>"
        + (yes.length ? '<div style="font-size:12px;color:#116241;margin-top:3px">확인된 항목: ' + esc(yes.join(" · ")) + "</div>" : "") + (warn ? '<div style="font-size:12.5px;margin-top:3px">' + warn + "</div>" : "") + "</div>"
        + '<div style="display:flex;gap:6px;align-items:center;flex-wrap:wrap;margin-left:auto"><a class="btn sm" style="min-height:44px;display:inline-flex;align-items:center" href="' + esc(link(s.id)) + '" target="_blank" rel="noopener noreferrer">업체 페이지</a><button class="btn sm" style="min-height:44px" data-copy="' + esc(s.id) + '" type="button" title="이 업체 하나의 이름 · 링크만 복사해요">📋 이 업체만 복사</button></div></div>';
    };
    var draw = function () {
      var F = { city: st.city, grp: st.grp, grpOf: grpOf, date: st.date, time: st.time, dur: st.dur, ko: st.ko, feat: st.feat, max: st.max, from: from, excludeId: b && b.shop_id, inc: st.inc };
      var res = find(all, F, isPub), cs = chipStats(all, F, isPub);
      var vis = [].concat(res.ok.slice(0, st.more), res.late.slice(0, 15), res.need.slice(0, 40), res.unknown.slice(0, 30)).map(function (r) { return r.s.id; });   // 화면에 나온 순서 = 복사 순서
      var nAll = all.filter(function (s) { return inScope(s, { city: st.city, grp: st.grp, grpOf: grpOf, excludeId: b && b.shop_id, inc: true }, isPub); }).length;
      var nVer = all.filter(function (s) { return inScope(s, { city: st.city, grp: st.grp, grpOf: grpOf, excludeId: b && b.shop_id, inc: false }, isPub); }).length;
      var sel = function (id, opts, cur) { return '<select id="' + id + '" style="width:auto;max-width:100%">' + opts.map(function (o) { return '<option value="' + esc(o[0]) + '"' + (o[0] === cur ? " selected" : "") + ">" + esc(o[1]) + "</option>"; }).join("") + "</select>"; };
      var lab = function (t, inner) { return '<label class="f" style="display:flex;flex-direction:column;gap:2px;font-size:12.5px;font-weight:700">' + t + inner + "</label>"; };
      var chip = function (k, on, attr) { var c = cs[k]; return '<label style="display:inline-flex;gap:4px;align-items:center"><input type="checkbox" ' + attr + " " + (on ? "checked" : "") + "> " + LAB[k] + ' <small class="hint" style="margin:0">확인 ' + c.yes + "곳 / 정보 없음 " + c.unk + "곳</small></label>"; };
      var chosen = st.feat.length || st.ko;
      body.innerHTML = '<p class="hint" style="margin:0 0 8px;background:#fff7e6;border:1px solid #f1d9a8;border-radius:8px;padding:8px">영업시간과 체크한 조건만 보고 골라요. <b>빈 자리는 몰라요</b> → 손님께 안내하기 전에 꼭 업체에 확인해 주세요. 조건 정보가 없는 업체는 빼지 않고 \'확인 필요\'에 따로 모아 두었어요.</p>'
        + (b ? '<p class="hint" style="margin:0 0 6px">예약 ' + esc(b.visit_date || "") + " " + esc(b.visit_time || "") + " · " + esc(b.people || "") + "명 · 메뉴 " + esc(b.menu_min || "?") + "분 기준으로 채웠어요</p>" : "")
        + '<div style="display:flex;gap:10px;flex-wrap:wrap;align-items:flex-end;margin-bottom:8px">'
        + lab("도시", sel("aCity", [["", "전체"]].concat(cities.map(function (c) { return [c.id, cityN(c)]; })), st.city))
        + lab("분야", sel("aGrp", [["", "전체"]].concat(cats.map(function (c) { return [c.id, (c.name && (c.name.ko || c.name.en)) || c.id]; })), st.grp))
        + lab("날짜", clrWrap("date", "aDate", "date", 190)) + lab("시작 시간", clrWrap("time", "aTime", "time", 176))
        + lab("서비스 시간(분)", '<input type="number" id="aDur" min="15" step="15" value="' + st.dur + '" style="width:90px">')
        + lab("대표 가격 상한(₫ · 비우면 없음)", '<input type="number" id="aMax" min="0" step="50000" value="' + (st.max || "") + '" style="width:130px">')
        + "</div>"
        + (res.useTime ? "" : '<p class="hint" style="margin:0 0 6px"><b>날짜와 시간을 둘 다 넣어야 영업시간을 봐요.</b> 지금은 영업시간은 보지 않고 아래 조건만 걸러요.</p>')
        + (st.max > 0 ? '<p class="hint" style="margin:0 0 6px;color:#b45309">가격 정보(대표 가격)가 있는 업체 <b>' + res.priced + "곳</b>만 대상이에요. 대표 가격이 없는 업체는 빠져요 (메뉴 가격으로 대신하지 않아요).</p>" : "")
        + '<div class="checks" style="display:flex;gap:10px 14px;flex-wrap:wrap;margin-bottom:6px;font-size:13px">' + chip("ko", st.ko, 'id="aKo"')
        + FEATS.map(function (f) { return chip(f[0], st.feat.indexOf(f[0]) >= 0, 'data-af="' + f[0] + '"'); }).join("") + "</div>"
        + '<div style="margin-bottom:8px;font-size:13px"><label><input type="checkbox" id="aInc" ' + (st.inc ? "checked" : "") + "> 미입점(준비 중) 업체도 포함</label> <small class=\"hint\">입점 확인 " + nVer + "곳 / 전체 " + nAll + "곳 · 체크한 조건이 \'없음\'으로 확인된 곳은 빠져요</small></div>"
        + '<div style="overflow:auto;max-height:52vh">'
        + '<h3 style="margin:8px 0 2px;font-size:15px">✅ ' + (res.useTime ? (chosen ? "조건이 확인됐고 그 시간에 영업해요" : "그 시간에 영업해요") : "조건이 확인된 업체") + " <small>" + res.ok.length + "곳</small></h3>" + (res.ok.length ? res.ok.slice(0, st.more).map(function (r) { return rowHtml(r, "ok"); }).join("") : '<p class="hint">' + (chosen ? "조건이 확인된 곳이 아직 없어요 · 아래 \'확인 필요\'를 보거나 조건을 줄여 보세요" : "조건에 맞는 곳이 없어요 · 도시 · 분야 조건을 줄여 보세요") + "</p>")
        + (res.ok.length > st.more ? '<p style="text-align:center"><button class="btn sm" id="aMore" type="button">더 보기 (' + (res.ok.length - st.more) + "곳 남음)</button></p>" : "")
        + (res.late.length ? '<h3 style="margin:12px 0 2px;font-size:15px">⚠ 시작은 되지만 서비스 도중에 마감 <small>' + res.late.length + "곳</small></h3>" + res.late.slice(0, 15).map(function (r) { return rowHtml(r, "late"); }).join("") : "")
        + (res.need.length ? '<details style="margin-top:12px"' + (res.ok.length ? "" : " open") + '><summary style="cursor:pointer;font-weight:700">📋 확인 필요 · 고른 조건의 정보가 없는 곳 ' + res.need.length + "곳 (업체에 물어봐야 알 수 있어요)</summary>" + res.need.slice(0, 40).map(function (r) { return rowHtml(r, "need"); }).join("") + (res.need.length > 40 ? '<p class="hint">위 40곳만 보여요 · 도시 · 분야로 좁혀 보세요</p>' : "") + "</details>" : "")
        + (res.unknown.length ? '<details style="margin-top:12px"><summary style="cursor:pointer;font-weight:700">❔ 영업시간 정보가 없는 곳 ' + res.unknown.length + "곳 (영업 여부 모름)</summary>" + res.unknown.slice(0, 30).map(function (r) { return rowHtml(r, "unknown"); }).join("") + "</details>" : "")
        + '<p class="hint" style="margin-top:10px">' + (res.useTime ? "그 시간에 문을 닫는 곳 " + res.closedN + "곳은 뺐어요 · " : "") + "조건에 맞는 업체 전체 " + res.total + "곳" + (res.noN ? " · 고른 조건이 '없음'으로 확인된 곳 " + res.noN + "곳은 뺐어요" : "") + "</p></div>"
        + '<div id="aCopyBox"></div>'
        + '<p id="aSelLine" style="margin:10px 0 4px;font-size:13px"></p>'
        + '<div class="btns" style="margin-top:2px;flex-wrap:wrap;align-items:center;gap:6px 12px"><button class="btn" id="aCopy" type="button" style="min-height:44px"></button>'
        + '<button type="button" id="aTop5" style="min-height:44px;border:0;background:none;color:#116241;text-decoration:underline;font-weight:700;cursor:pointer;padding:0 6px">위 5곳 선택</button>'
        + '<button type="button" id="aClr" style="min-height:44px;border:0;background:none;color:#6b6b6b;text-decoration:underline;cursor:pointer;padding:0 6px">선택 해제</button>'
        + '<button class="btn" data-no style="min-height:44px;margin-left:auto">닫기</button></div>';
      var re = function () { draw(); };
      body.querySelector("#aCity").onchange = function (e) { st.city = e.target.value; st.more = 40; re(); };
      body.querySelector("#aGrp").onchange = function (e) { st.grp = e.target.value; st.more = 40; re(); };
      body.querySelector("#aDate").onchange = function (e) { st.date = e.target.value || ""; re(); };
      body.querySelector("#aTime").onchange = function (e) { st.time = e.target.value || ""; re(); };
      body.querySelectorAll("[data-clr]").forEach(function (x) { x.onclick = function () { st[x.getAttribute("data-clr")] = ""; re(); }; });
      body.querySelector("#aDur").onchange = function (e) { st.dur = Math.max(15, +e.target.value || 60); re(); };
      body.querySelector("#aMax").onchange = function (e) { st.max = Math.max(0, +e.target.value || 0); st.more = 40; re(); };
      body.querySelector("#aInc").onchange = function (e) { st.inc = e.target.checked; st.more = 40; re(); };
      body.querySelector("#aKo").onchange = function (e) { st.ko = e.target.checked; re(); };
      body.querySelectorAll("[data-af]").forEach(function (x) { x.onchange = function () { var k = x.getAttribute("data-af"); st.feat = x.checked ? st.feat.concat([k]) : st.feat.filter(function (y) { return y !== k; }); re(); }; });
      if (body.querySelector("#aMore")) body.querySelector("#aMore").onclick = function () { st.more += 40; re(); };
      var showBox = function (t) { var bx = body.querySelector("#aCopyBox"); bx.innerHTML = '<textarea readonly rows="4" style="width:100%;box-sizing:border-box;margin-top:8px;font-size:16px" aria-label="복사할 글 (직접 선택해 복사)"></textarea>'; var ta = bx.querySelector("textarea"); ta.value = t; ta.focus(); ta.select(); };
      var legacy = function (t) { try { var ta = document.createElement("textarea"); ta.value = t; ta.setAttribute("readonly", ""); ta.style.cssText = "position:fixed;left:-9999px;top:0;font-size:16px"; document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length); var ok = document.execCommand("copy"); ta.remove(); return ok; } catch (e) { return false; } };
      var copy = function (t, okMsg) {
        var fail = function () { showBox(t); toast("복사하지 못했어요, 직접 선택해 복사해 주세요", 6000); }, good = function () { toast(okMsg); };
        if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(t).then(good, function () { legacy(t) ? good() : fail(); });
        else legacy(t) ? good() : fail();
      };
      body.querySelectorAll("[data-copy]").forEach(function (x) { x.onclick = function () { var s = all.find(function (y) { return y.id === x.getAttribute("data-copy"); }); if (s) copy(nm(s) + "\n" + link(s.id), "이 업체를 복사했어요"); }; });
      // 복사할 업체 = 화면에 나온 순서대로, 필터 밖으로 밀린 선택은 뒤에 (필터를 바꿔도 선택은 유지)
      var picked = function () { var a = vis.filter(function (id) { return st.sel.indexOf(id) >= 0; }); st.sel.forEach(function (id) { if (a.indexOf(id) < 0) a.push(id); }); return a.map(function (id) { return all.find(function (y) { return y.id === id; }); }).filter(Boolean); };
      var upd = function () {
        var n = st.sel.length, out = st.sel.filter(function (id) { return vis.indexOf(id) < 0; }).length, bt = body.querySelector("#aCopy");
        bt.textContent = "📋 선택한 " + n + "곳 이름 · 링크 복사"; bt.disabled = !n; bt.style.opacity = n ? "" : ".5";
        body.querySelector("#aSelLine").innerHTML = n ? "체크한 업체가 복사돼요 · <b>" + n + "곳 선택</b>" + (out ? " <span class=\"hint\" style=\"margin:0\">(지금 목록 밖 " + out + "곳 포함)</span>" : "") : '<span style="color:#b45309;font-weight:700">복사할 업체를 선택해 주세요</span>';
      };
      body.querySelectorAll("[data-sel]").forEach(function (x) { x.onchange = function () { var id = x.getAttribute("data-sel"); st.sel = x.checked ? (st.sel.indexOf(id) < 0 ? st.sel.concat([id]) : st.sel) : st.sel.filter(function (y) { return y !== id; }); upd(); }; });
      body.querySelector("#aTop5").onclick = function () { st.sel = vis.slice(0, 5); body.querySelectorAll("[data-sel]").forEach(function (x) { x.checked = st.sel.indexOf(x.getAttribute("data-sel")) >= 0; }); upd(); };
      body.querySelector("#aClr").onclick = function () { st.sel = []; body.querySelectorAll("[data-sel]").forEach(function (x) { x.checked = false; }); upd(); };
      body.querySelector("#aCopy").onclick = function () { var pick = picked(); if (!pick.length) return; copy(pick.map(function (x) { return nm(x) + "\n" + link(x.id); }).join("\n\n"), pick.length + "곳 복사했어요"); };
      upd();
      body.querySelector("[data-no]").onclick = function () { d.remove(); };
    };
    draw();
  };
})();

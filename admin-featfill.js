/* 🧩 지원 항목 · 대표 메뉴 후보 채우기 (조건 필터 3단계 · 관리자 전용 · 지연 불러오기)
   - 업체 글(소개 · 방문 전 참고 · 추천 · 태그 · 메뉴 이름/설명)에서 낱말로 '후보'만 뽑아요. 바로 저장하지 않고 관리자가 근거를 보고 고른 것만 적용해요.
   - 이미 값이 있는 칸은 건드리지 않아요 (모름 칸만 채워요). 적용 전 백업(settings.backup_feat_<날짜>) · [되돌리기]는 우리가 넣은 값만 지워요.
   - 연락처 · 개인정보는 다루지 않아요 (소개 · 메뉴 글만 읽어요). */
(function () {
  "use strict";
  var FEAT_LABEL = { pickup: "픽업 · 송영", card: "카드 결제", couple: "커플 룸", shower: "샤워", kids: "어린이", pregnant: "임산부" };
  // 있음 낱말: S = 확실한 표현 · W = 약한 표현 (낱말만으로는 틀릴 수 있어요)
  var POS = {
    pickup: { S: /(픽업|송영|무료\s*이동|호텔\s*이동|pick-?\s?up|shuttle|hotel\s*transfer|free\s*transfer|đưa\s*đón|xe\s*đưa\s*đón)/i, W: /(차량\s*지원|car\s*service)/i },
    card: { S: /(카드\s*결제|카드결제|신용\s*카드|credit\s*card|card\s*payment|accepts?\s*cards?|cards?\s*accepted|visa|master\s?card|thẻ\s*tín\s*dụng|quẹt\s*thẻ)/i, W: /(카드\s*가능)/i },
    couple: { S: /(커플\s*룸|커플룸|couple'?s?\s*room|phòng\s*đôi|phòng\s*couple)/i, W: /(커플\s*마사지|커플\s*케어|couple'?s?\s*massage)/i },
    shower: { S: /(샤워\s*실|샤워\s*시설|샤워\s*가능|샤워\s*룸|showers?\s*(room|facilit|available)|phòng\s*tắm)/i, W: /(샤워|shower)/i },
    kids: { S: /(어린이\s*(마사지|동반|가능|케어)|키즈\s*(마사지|케어)|아이\s*동반|kids?\s*massage|children'?s?\s*massage|kids?\s*(welcome|friendly)|trẻ\s*em)/i, W: /(어린이|키즈|아동|\bkids?\b|\bchildren\b)/i },
    pregnant: { S: /(임산부|산모|산전|pregnan|prenatal|maternity|bà\s*bầu|mang\s*thai)/i, W: null }
  };
  // 없음이라고 분명히 적은 표현
  var NEG = {
    pickup: /(픽업\s*(은\s*|이\s*)?(불가|없)|송영\s*(은\s*|이\s*)?(불가|없)|no\s*(pick-?\s?up|shuttle)|không\s*(có\s*)?đưa\s*đón)/i,
    card: /(카드\s*(결제\s*)?(는\s*|가\s*)?(불가|안\s*됩|안됩|안\s*돼)|현금\s*(결제\s*)?(만|only)|cash\s*only|chỉ\s*nhận\s*tiền\s*mặt|không\s*nhận\s*thẻ)/i,
    couple: /(커플\s*룸\s*(은\s*|이\s*)?(없|불가)|no\s*couple\s*room)/i,
    shower: /(샤워\s*(시설\s*|실\s*)?(은\s*|이\s*)?(없|불가)|no\s*showers?|không\s*có\s*phòng\s*tắm)/i,
    kids: /(어린이\s*(는\s*)?(불가|이용\s*불가|입장\s*불가|제한)|no\s*(kids|children)|không\s*nhận\s*trẻ\s*em)/i,
    pregnant: /(임산부\s*(는\s*|도\s*)?(불가|이용\s*불가|제한|받지)|no\s*pregnan|không\s*nhận\s*bà\s*bầu)/i
  };
  var NEGW = /(없|않|불가|못|안\s?[되해돼]|\bno\b|\bnot\b|without|n't|không|chưa)/i;

  function lines(s) {   // [출처, 글] 목록 — 소개 · 방문 전 참고 · 추천 · 태그 · 메뉴 이름 · 설명 · 자세히
    var out = [], push = function (src, t) { if (t && typeof t === "string" && t.trim()) out.push([src, t]); };
    ["desc", "notice", "recommend"].forEach(function (k) { var o = s[k] || {}; ["ko", "en", "vi"].forEach(function (l) { push(({ desc: "소개", notice: "방문 전 참고", recommend: "추천" })[k], o[l]); }); });
    (s.tags || []).forEach(function (t) { ["ko", "en", "vi"].forEach(function (l) { push("태그", t && t[l]); }); });
    (s.menu || []).forEach(function (m) {
      if (!m) return; ["name", "desc", "more"].forEach(function (k) { var o = m[k] || {}; ["ko", "en", "vi"].forEach(function (l) { push("메뉴", o[l]); }); });
    });
    return out;
  }
  function snip(t, m) { var a = Math.max(0, m.index - 22), b = Math.min(t.length, m.index + m[0].length + 22); return (a ? "…" : "") + t.slice(a, b).replace(/\s+/g, " ") + (b < t.length ? "…" : ""); }
  function negNear(t, m) { var a = Math.max(0, m.index - 26), b = Math.min(t.length, m.index + m[0].length + 14); return NEGW.test(t.slice(a, b)); }

  // 한 업체의 지원 항목 후보 — 이미 값이 있는 항목은 건너뛰어요
  function featCands(s) {
    var have = (s.feat && typeof s.feat === "object") ? s.feat : {}, L = lines(s), out = [];
    Object.keys(FEAT_LABEL).forEach(function (k) {
      if (have[k] === true || have[k] === false) return;
      var yes = [], weak = [], no = [];
      L.forEach(function (x) {
        var t = x[1], m;
        if ((m = NEG[k].exec(t))) no.push({ src: x[0], snip: snip(t, m) });
        if ((m = POS[k].S.exec(t))) { if (negNear(t, m) || NEG[k].test(t)) { /* 부정 낱말 근처 · 없음 문장 → 있음 후보 아님 */ } else yes.push({ src: x[0], snip: snip(t, m) }); }
        else if (POS[k].W && (m = POS[k].W.exec(t)) && !negNear(t, m)) weak.push({ src: x[0], snip: snip(t, m) });
      });
      if (yes.length && no.length) out.push({ kind: "feat", key: k, val: null, strength: "conflict", ev: yes.concat(no).slice(0, 3), note: "있음 · 없음 글이 같이 있어요 — 직접 확인" });
      else if (no.length) out.push({ kind: "feat", key: k, val: false, strength: "strong", ev: no.slice(0, 2) });
      else if (yes.length) out.push({ kind: "feat", key: k, val: true, strength: "strong", ev: yes.slice(0, 2) });
      else if (weak.length) out.push({ kind: "feat", key: k, val: true, strength: "weak", ev: weak.slice(0, 2) });
    });
    return out;
  }

  // 대표 메뉴 후보 — 마사지 · 스파 업체의 '60분 전신/바디' 계열 (사람이 확인해요)
  var EXCL = /(발|풋|foot|두피|head|hair|neck|목|어깨|shoulder|back|커플|couple|패키지|package|facial|피부|네일|nail|얼굴|face|세트|combo|kids|키즈|임산부|pregnan|추가|add-?on|extra|upgrade|vip)/i;
  var PREF = /(전신|바디|body|full|오일|oil|아로마|aroma|타이|thai|전통|traditional|swedish|스웨디시|마사지|massage|deep|딥)/i;
  function nm(m) { var n = m.name || {}; return [n.ko, n.en, n.vi].filter(Boolean).join(" ").trim(); }
  function repCand(s) {
    if (s.rep && +s.rep.price > 0) return null;
    if ((s.menu || []).some(function (m) { return m && m.rep; })) return null;
    if (s.cat !== "massage" && s.cat !== "spa") return null;
    var items = (s.menu || []).filter(function (m) { return m && +m.price >= 10000 && +m.min === 60; });
    var pool = items.filter(function (m) { return !EXCL.test(nm(m)); });
    var pref = pool.filter(function (m) { return PREF.test(nm(m)); }), use = pref.length ? pref : pool;
    if (!use.length) return null;
    use = use.slice().sort(function (a, b) { return a.price - b.price; });
    var m = use[0], one = use.length === 1;
    return { kind: "rep", key: "rep", strength: one ? "strong" : "weak", name: (m.name && (m.name.ko || m.name.en || m.name.vi)) || "", min: +m.min, price: +m.price,
      ev: [{ src: "메뉴", snip: nm(m) + " · 60분 · ₫" + (+m.price).toLocaleString("en-US") }], note: one ? "" : "60분 메뉴 " + use.length + "개 중 가장 싼 것 — 맞는지 확인" };
  }
  function scanShop(s) { var c = featCands(s), r = repCand(s); if (r) c.push(r); return c; }

  window.FEATFILL_ENGINE = { featCands: featCands, repCand: repCand, scanShop: scanShop, FEAT_LABEL: FEAT_LABEL };

  /* ===== 화면 ===== */
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var clone = function (o) { return JSON.parse(JSON.stringify(o)); };
  var label = function (k) { return k === "rep" ? "대표 메뉴" : FEAT_LABEL[k]; };
  var valText = function (c) { return c.kind === "rep" ? c.name + " · ₫" + c.price.toLocaleString("en-US") : c.val === true ? "있음" : c.val === false ? "없음" : "확인 필요"; };

  // 적용할 때 최신 업체 자료에서 다시 확인해 모름 칸만 채워요
  function applyTo(data, picks) {
    var next = clone(data), set = { feat: {}, rep: null };
    picks.forEach(function (c) {
      if (c.kind === "feat") {
        if (c.val !== true && c.val !== false) return;
        if (next.feat && (next.feat[c.key] === true || next.feat[c.key] === false)) return;
        next.feat = next.feat || {}; next.feat[c.key] = c.val; set.feat[c.key] = c.val;
      } else if (c.kind === "rep") {
        if (next.rep && +next.rep.price > 0) return;
        var i = (next.menu || []).findIndex(function (m) { return m && (m.name && (m.name.ko || m.name.en || m.name.vi)) === c.name && +m.min === c.min && +m.price === c.price; });
        if (i < 0 || (next.menu || []).some(function (m) { return m && m.rep; })) return;
        next.menu[i].rep = true; next.rep = { min: c.min, price: c.price }; set.rep = { min: c.min, price: c.price, name: c.name };
      }
    });
    return { next: next, set: set };
  }
  function undoTo(data, set) {
    var next = clone(data), n = 0;
    Object.keys(set.feat || {}).forEach(function (k) { if (next.feat && next.feat[k] === set.feat[k]) { delete next.feat[k]; n++; } });
    if (next.feat && !Object.keys(next.feat).length) delete next.feat;
    if (set.rep && next.rep && +next.rep.price === set.rep.price && +next.rep.min === set.rep.min) {
      (next.menu || []).forEach(function (m) { if (m && m.rep && (m.name && (m.name.ko || m.name.en || m.name.vi)) === set.rep.name && +m.price === set.rep.price) delete m.rep; });
      delete next.rep; n++;
    }
    return { next: next, n: n };
  }
  window.FEATFILL_ENGINE.applyTo = applyTo; window.FEATFILL_ENGINE.undoTo = undoTo;

  window.openFeatFill = async function openFeatFill() {
    var d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = '<div class="modal bulk-modal" style="max-width:1000px;width:96vw"><h2>🧩 지원 항목 · 대표 메뉴 후보 채우기</h2><div id="ffBody"><p class="hint">업체 글을 읽는 중…</p></div></div>';
    document.body.appendChild(d);
    var body = d.querySelector("#ffBody"), close = function () { d.remove(); };
    try {
      var fr0 = await fetchAll(function () { return sb.from("shops").select("id,published,data").order("id"); });
      if (fr0.error) throw fr0.error;
      var rows = fr0.data || [];
      var list = [], total = rows.length;
      rows.forEach(function (r) { var s = r.data || {}; scanShop(s).forEach(function (c) { c.shop = r.id; c.pub = r.published !== false; c.shopName = (s.name && (s.name.ko || s.name.en)) || r.id; c.ver = s.verified === true; c.city = s.city || ""; c.on = false; list.push(c); }); });
      list.sort(function (a, b) { return (b.ver ? 1 : 0) - (a.ver ? 1 : 0); });   // 입점 확인 업체가 먼저 (나머지 순서는 그대로)
      var shopsWith = new Set(list.map(function (c) { return c.shop; })).size;
      var cityLbl = function (id) { try { return typeof cityName === "function" ? cityName(id) : id; } catch (e) { return id; } };
      var defs = (function () {
        var cs = {}, ss = {}; list.forEach(function (c) { if (c.city) cs[c.city] = 1; ss[c.shop] = c.shopName; });
        var shopOpts = Object.keys(ss).map(function (id) { return { v: "s:" + id, label: ss[id], match: function (c) { return c.shop === id; } }; }).sort(function (a, b) { return a.label.localeCompare(b.label, "ko"); });
        return {
          shop: { label: "업체", opts: [{ v: "v:1", label: "입점 확인", match: function (c) { return c.ver; } }, { v: "v:0", label: "미입점", match: function (c) { return !c.ver; } }]
            .concat(Object.keys(cs).map(function (id) { return { v: "c:" + id, label: "도시 · " + cityLbl(id), match: function (c) { return c.city === id; } }; })).concat(shopOpts) },
          key: { label: "항목", opts: Object.keys(FEAT_LABEL).concat(["rep"]).map(function (k) { return { v: k, label: label(k), match: function (c) { return c.key === k; } }; }) },
          val: { label: "후보", opts: [{ v: "yes", label: "있음", match: function (c) { return c.kind === "feat" && c.val === true; } }, { v: "no", label: "없음", match: function (c) { return c.kind === "feat" && c.val === false; } },
            { v: "rep", label: "대표 메뉴 후보", match: function (c) { return c.kind === "rep"; } }, { v: "unk", label: "확인 필요 (충돌)", match: function (c) { return c.kind === "feat" && c.val === null; } }] }
        };
      })();
      var st = { col: {}, ev: "", str: "", page: 1 }, PER = 150;
      var evHit = function (c, t) { return c.ev.some(function (e) { return (e.src + " " + e.snip).toLowerCase().indexOf(t) >= 0; }); };
      var visible = function () { var t = st.ev.toLowerCase(); return list.filter(function (c) { return fnPass(defs, st.col, c) && (!st.str || c.strength === st.str) && (!t || evHit(c, t)); }); };
      var nFilters = function () { return Object.keys(st.col).filter(function (k) { return fnOn(st.col, k); }).length + (st.ev ? 1 : 0) + (st.str ? 1 : 0); };
      var pickable = function (c) { return !(c.kind === "feat" && c.val === null) && !(c.kind === "feat" && c.val === false); };
      var evPop = function (btn) {
        if (document.querySelector('.fn-pop[data-k="ev"]')) return fnClose(); fnClose();
        var p = document.createElement("div"); p.className = "fn-pop"; p.dataset.k = "ev"; p.setAttribute("role", "dialog"); p.setAttribute("aria-label", "근거 글자 검색");
        p.innerHTML = '<div class="fn-q"><input type="search" placeholder="예: pickup · 픽업 · 카드" aria-label="근거 글자 검색" value="' + esc(st.ev) + '"></div><button type="button" class="fn-row fn-all"><span>전체 (검색 지우기)</span><em>' + list.length + "</em></button>";
        document.body.appendChild(p);
        var r = btn.getBoundingClientRect(), w = p.offsetWidth;
        p.style.left = Math.max(8, Math.min(r.left + scrollX - 12, scrollX + document.documentElement.clientWidth - w - 8)) + "px"; p.style.top = r.bottom + scrollY + 6 + "px";
        var q = p.querySelector("input"); q.oninput = function () { st.ev = q.value.trim(); st.page = 1; draw(); };
        p.querySelector(".fn-all").onclick = function () { q.value = ""; st.ev = ""; st.page = 1; draw(); };
        if (matchMedia("(pointer:fine)").matches) q.focus({ preventScroll: true });
      };
      var draw = function () {
        var v = visible(), page = v.slice(0, st.page * PER), nF = nFilters();
        var selAll = list.filter(function (c) { return c.on; }), vset = new Set(v), outside = selAll.filter(function (c) { return !vset.has(c); }).length;
        var selSum = function () { var a = list.filter(function (c) { return c.on; }), sh = new Set(a.map(function (c) { return c.shop; })).size, o = a.filter(function (c) { return !vset.has(c); }).length;
          return "선택 <b>" + a.length + "개</b> · <b>" + sh + "곳</b> 선택됨" + (o ? " (지금 필터 밖 " + o + "개 포함)" : "") + " · 필터를 바꿔도 선택은 유지돼요"; };
        var sel = function (id, opts, cur) { return '<select id="' + id + '" style="width:auto">' + opts.map(function (o) { return '<option value="' + o[0] + '"' + (o[0] === cur ? " selected" : "") + ">" + o[1] + "</option>"; }).join("") + "</select>"; };
        var evBtn = '<span class="fn-h">근거 (글에서 찾은 곳)<button type="button" class="fn-btn ' + (st.ev ? "on" : "") + '" data-ev="1" aria-label="근거 글자 검색" aria-haspopup="dialog">' + FN_ICON + "</button></span>";
        body.innerHTML = '<style>.ff-t .fn-btn{min-width:44px;min-height:44px;padding:0;margin:-14px 0;display:inline-flex;align-items:center;justify-content:center}.ff-t th{vertical-align:middle}.ff-t #ffAll{width:20px;height:20px}.ff-t .ffcb{display:inline-flex;align-items:center;justify-content:center;min-width:44px;min-height:44px;margin:-12px -8px}.ff-t td .ffcb{margin:-8px -8px}.ff-t input[data-i]{width:20px;height:20px}</style>'
          + '<p class="hint" style="margin:0 0 8px">업체 ' + total + '곳 중 <b>' + shopsWith + '곳</b>에서 후보 <b>' + list.length + '개</b>를 찾았어요 · 글에서 낱말로 뽑은 <b>후보</b>예요 → 근거를 보고 맞는 것만 체크해 주세요 · 이미 값이 있는 칸은 건드리지 않아요 · 손님 화면에는 아직 안 보여요<br><b>글에 안 적혀 있다고 \'없음\'으로 넣지 마세요</b> (모름은 비워 두기) · \'없음\' 후보는 글에 \'불가\' 같은 분명한 표현이 있을 때만 나오고, 맨 위 체크박스 · 일괄 선택에는 들어가지 않아요 · 입점 확인 업체가 맨 위에 나와요 · 표 머리글의 깔때기로 걸러요</p>'
          + '<div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:6px"><b id="ffCnt">' + list.length + "건 중 " + v.length + "건</b>"
          + (nF ? ' <span style="color:#2563eb;font-weight:700">필터 ' + nF + '개 적용 중</span> <button class="btn sm" id="ffClr" type="button">전체 해제</button>' : "")
          + sel("ffStr", [["", "근거 강도 전체"], ["strong", "확실한 표현"], ["weak", "약한 표현"], ["conflict", "충돌"]], st.str)
          + '<button class="btn sm" id="ffStrong" type="button">걸러진 것 중 확실한 \'있음\'만 선택 (' + v.filter(function (c) { return c.strength === "strong" && pickable(c); }).length + ')</button><button class="btn sm" id="ffNone" type="button">선택 모두 해제</button></div>'
          + '<p class="hint" id="ffSelN" style="margin:0 0 8px">' + selSum() + "</p>"
          + '<div style="overflow:auto;max-height:52vh"><table class="ff-t" style="width:100%;min-width:680px;border-collapse:collapse;font-size:13px"><thead><tr style="text-align:left;position:sticky;top:0;background:#fff"><th style="width:44px"><label class="ffcb"><input type="checkbox" id="ffAll" aria-label="걸러진 후보 전체 선택"></label></th><th>' + fnHead("shop", "업체", st.col) + '</th><th style="white-space:nowrap">' + fnHead("key", "항목", st.col) + "</th><th>" + fnHead("val", "후보", st.col) + "</th><th>" + evBtn + "</th></tr></thead><tbody>"
          + page.map(function (c) { var i = list.indexOf(c), dis = c.val === null && c.kind === "feat";
            return '<tr style="border-top:1px solid #eee;vertical-align:top"><td><label class="ffcb"><input type="checkbox" data-i="' + i + '" ' + (c.on ? "checked" : "") + (dis ? " disabled" : "") + ' aria-label="이 후보 선택"></label></td><td><b>' + esc(c.shopName) + '</b>' + (c.ver ? ' <small style="background:#e3f4ea;color:#116241;border-radius:999px;padding:0 6px;font-weight:700">입점 확인</small>' : "") + (c.pub ? "" : ' <small style="color:#b45309">비공개</small>') + '</td><td style="white-space:nowrap">' + label(c.key) + '</td>'
              + '<td><b style="color:' + (c.val === false ? "#b91c1c" : c.strength === "weak" || c.strength === "conflict" ? "#92400e" : "#15803d") + '">' + esc(valText(c)) + '</b>' + (c.strength === "weak" ? ' <small style="color:#92400e">약함</small>' : "") + (c.note ? '<br><small style="color:#92400e">' + esc(c.note) + "</small>" : "") + '</td>'
              + '<td>' + c.ev.map(function (e) { return '<small><b>' + esc(e.src) + '</b> ' + esc(e.snip) + "</small>"; }).join("<br>") + "</td></tr>"; }).join("")
          + "</tbody></table></div>" + (v.length ? "" : '<p class="hint" style="text-align:center;padding:12px">조건에 맞는 후보가 없어요</p>') + (v.length > page.length ? '<p style="text-align:center"><button class="btn sm" id="ffMore">더 보기 (' + (v.length - page.length) + '개 남음)</button></p>' : "")
          + '<div class="btns" style="margin-top:10px"><button class="btn" id="ffUndo" title="가장 최근에 적용한 것에서 우리가 넣은 값만 지워요">↩ 마지막 적용 되돌리기</button><button class="btn" data-no>닫기</button><button class="btn main" id="ffGo" ' + (selAll.length ? "" : "disabled") + ">" + selAll.length + "개 적용</button></div>";
        var pk = v.filter(pickable), all = body.querySelector("#ffAll");
        var upd = function () { var n2 = pk.filter(function (c) { return c.on; }).length, a = list.filter(function (c) { return c.on; }).length;
          all.checked = pk.length > 0 && n2 === pk.length; all.indeterminate = n2 > 0 && n2 < pk.length;
          body.querySelector("#ffSelN").innerHTML = selSum(); var go = body.querySelector("#ffGo"); go.disabled = !a; go.textContent = a + "개 적용"; };
        all.title = "지금 걸러진 " + pk.length + "개 중 '있음' · 대표 메뉴만 선택/해제 ('없음' 후보 · 필터 밖 줄은 건드리지 않아요)"; all.disabled = !pk.length; upd();
        all.onchange = function () { pk.forEach(function (c) { c.on = all.checked; }); draw(); };
        body.querySelector("#ffStr").onchange = function (e) { st.str = e.target.value; st.page = 1; draw(); };
        if (body.querySelector("#ffClr")) body.querySelector("#ffClr").onclick = function () { st.col = {}; st.ev = ""; st.str = ""; st.page = 1; fnClose(); draw(); };
        body.querySelectorAll("[data-fn]").forEach(function (x) { x.onclick = function () { var k = x.dataset.fn; fnOpen(x, defs[k], list, st.col[k] || [], function (val) { st.col = Object.assign({}, st.col, (function (o) { o[k] = val; return o; })({})); st.page = 1; draw(); }); }; });
        body.querySelector("[data-ev]").onclick = function () { evPop(this); };
        body.querySelector("#ffStrong").onclick = function () { v.forEach(function (c) { if (c.strength === "strong" && pickable(c)) c.on = true; }); draw(); };
        body.querySelector("#ffNone").onclick = function () { list.forEach(function (c) { c.on = false; }); draw(); };
        if (body.querySelector("#ffMore")) body.querySelector("#ffMore").onclick = function () { st.page++; draw(); };
        body.querySelectorAll("input[data-i]").forEach(function (b) { b.onchange = function () { list[+b.getAttribute("data-i")].on = b.checked; upd(); }; });
        body.querySelector("[data-no]").onclick = close;
        body.querySelector("#ffGo").onclick = go; body.querySelector("#ffUndo").onclick = undo;
      };
      var byShop = function (picks) { var g = {}; picks.forEach(function (c) { (g[c.shop] = g[c.shop] || []).push(c); }); return g; };
      var go = async function () {
        var picks = list.filter(function (c) { return c.on; }); if (!picks.length) return;
        var g = byShop(picks), ids = Object.keys(g), btn = body.querySelector("#ffGo");
        var negs = picks.filter(function (c) { return c.kind === "feat" && c.val === false; });
        var msg = ids.length + "곳 · " + picks.length + "건을 반영해요. 되돌릴 수 있어요.\n(적용 전 백업을 남기고, [마지막 적용 되돌리기]로 우리가 넣은 값만 지워요)";
        if (negs.length) msg += "\n\n⚠ '없음'으로 넣는 줄 " + negs.length + "건이 섞여 있어요:\n" + negs.slice(0, 10).map(function (c) { return " · " + c.shopName + " · " + label(c.key); }).join("\n") + (negs.length > 10 ? "\n …외 " + (negs.length - 10) + "건" : "") + "\n글에 '불가' 같은 분명한 표현이 있는 것만 후보로 나오지만, 근거를 한 번 더 확인해 주세요.";
        if (!confirm(msg)) return;
        btn.disabled = true; btn.textContent = "적용 중…";
        try {
          var fresh = []; for (var i = 0; i < ids.length; i += 50) { var r = await sb.from("shops").select("id,data").in("id", ids.slice(i, i + 50)); if (r.error) throw r.error; fresh = fresh.concat(r.data || []); }
          var plans = {}; fresh.forEach(function (x) { var a = applyTo(x.data || {}, g[x.id]); if (Object.keys(a.set.feat).length || a.set.rep) plans[x.id] = { next: a.next, set: a.set }; });
          var pids = Object.keys(plans); if (!pids.length) { toast("이미 값이 채워져 있어서 바꿀 게 없어요"); return draw(); }
          var key = "backup_feat_" + new Date().toISOString().replace(/\D/g, "").slice(0, 14), bk = {}; pids.forEach(function (id) { bk[id] = plans[id].set; });
          var b = await sb.from("settings").upsert({ key: key, value: { at: new Date().toISOString(), shops: bk } }); if (b.error) throw b.error;
          var ok = 0, bad = [];
          for (var j = 0; j < pids.length; j++) {
            btn.textContent = "적용 중… " + (j + 1) + "/" + pids.length;
            var u = await sb.from("shops").update({ data: plans[pids[j]].next, updated_by: (typeof ME !== "undefined" && ME.email) || null }).eq("id", pids[j]);
            if (u.error) bad.push(pids[j] + ": " + (u.error.message || u.error)); else {
              ok++; try { var sh = (typeof shops !== "undefined" ? shops : []).find(function (x) { return x.id === pids[j]; }); var n = plans[pids[j]].next; if (sh) { if (n.feat) sh.feat = n.feat; if (n.rep) sh.rep = n.rep; }
                if (typeof SHOP_BASE !== "undefined" && SHOP_BASE[pids[j]] && typeof canonJ === "function") SHOP_BASE[pids[j]] = canonJ(n); } catch (e) {} }
          }
          list.forEach(function (c) { if (c.on && plans[c.shop]) { c.done = true; } }); list = list.filter(function (c) { return !(c.on && plans[c.shop]); });
          toast("적용했어요: " + ok + "곳" + (bad.length ? " · 실패 " + bad.length + "곳" : "") + " ✅", 6000); if (bad.length) alert("실패한 업체:\n" + bad.slice(0, 10).join("\n"));
          if (typeof drawList === "function") drawList(); draw();
        } catch (e) { toast("적용하지 못했어요: " + (e.message || e), 6000); draw(); }
      };
      var undo = async function () {
        try {
          var l = await sb.from("settings").select("key,value").like("key", "backup_feat_%").order("key", { ascending: false }).limit(1);
          var last = l.data && l.data[0]; if (!last) return toast("되돌릴 기록이 없어요");
          var ids = Object.keys(last.value.shops || {}); if (!confirm("마지막 적용(" + new Date(last.value.at).toLocaleString("ko-KR") + ") " + ids.length + "곳에서 우리가 넣은 값만 지울까요?\n(그 뒤에 직접 바꾼 값은 그대로 둬요)")) return;
          var fr = []; for (var i = 0; i < ids.length; i += 50) { var r = await sb.from("shops").select("id,data").in("id", ids.slice(i, i + 50)); if (r.error) throw r.error; fr = fr.concat(r.data || []); }
          var n = 0;
          for (var j = 0; j < fr.length; j++) { var x = fr[j], u = undoTo(x.data || {}, last.value.shops[x.id]); if (!u.n) continue;
            var w = await sb.from("shops").update({ data: u.next, updated_by: (typeof ME !== "undefined" && ME.email) || null }).eq("id", x.id); if (w.error) throw w.error; n++;
            try { var sh = (typeof shops !== "undefined" ? shops : []).find(function (y) { return y.id === x.id; }); if (sh) { if (u.next.feat) sh.feat = u.next.feat; else delete sh.feat; if (u.next.rep) sh.rep = u.next.rep; else delete sh.rep; }
              if (typeof SHOP_BASE !== "undefined" && SHOP_BASE[x.id] && typeof canonJ === "function") SHOP_BASE[x.id] = canonJ(u.next); } catch (e) {} }
          await sb.from("settings").upsert({ key: last.key.replace("backup_feat_", "undone_feat_"), value: last.value }); await sb.from("settings").delete().eq("key", last.key);
          toast("되돌렸어요: " + n + "곳 ✅", 6000); if (typeof drawList === "function") drawList();
        } catch (e) { toast("되돌리지 못했어요: " + (e.message || e), 6000); }
      };
      draw();
    } catch (e) { body.innerHTML = '<p class="err-text">불러오지 못했어요: ' + esc(e.message || e) + '</p><div class="btns"><button class="btn" data-no>닫기</button></div>'; body.querySelector("[data-no]").onclick = close; }
  };
})();

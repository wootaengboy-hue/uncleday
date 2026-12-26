/* 업체 연락 채널 옮기기 (관리자 full 전용 · 값은 이 파일에 없고 DB 에서 그때 읽어요)
   예전 '카카오톡 / 기타 메신저' 칸(contract.kakao)에 섞여 적힌 왓츠앱 · 잘로 · 라인 · 인스타 · 틱톡 · 페이스북 ·
   위챗 · 카톡 아이디를 새 전용 칸으로 옮겨요. 미리보기 → 고른 것만 → 백업 → 되돌리기.
   - 비어 있는 칸에만 채워요 (이미 값이 있으면 건너뜀)
   - 예전 카톡 칸의 글자는 지우지 않아요
   - 이 파일에는 연락처 · 번호 · 주소가 없어요 */
(function () {
  "use strict";
  var FIELDS = ["whatsapp", "zalo", "line", "instagram", "tiktok", "facebook", "wechat", "kakao_id"];
  var NAME = { whatsapp: "왓츠앱", zalo: "잘로", line: "라인", instagram: "인스타", tiktok: "틱톡", facebook: "페이스북", wechat: "위챗", kakao_id: "카톡 아이디", telegram: "텔레그램", kakao: "카톡 채널", web: "홈페이지", etc: "알 수 없음" };
  var FB_RE = /(?:^|[^a-z0-9.-])(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|fb\.me)\//i;
  var WECHAT_RE = /^\s*(?:위챗|웨이챗|wechat|weixin)\s*(?:id|아이디|계정)?\s*[:：]?\s*([A-Za-z][\w.-]{4,29})\s*$/i;
  var KID_RE = /^\s*(?:카톡|카카오톡?|kakao(?:talk)?)\s*(?:id|아이디)\s*[:：]?\s*([A-Za-z0-9][\w.-]{2,29})\s*$/i;

  function digits(s) { return String(s || "").replace(/[^\d+]/g, ""); }

  // 칸에 넣을 깨끗한 값 · 전용 칸으로 다시 읽어 같은 열기 주소가 나오는지(roundtrip)까지 확인
  function cleanValue(kind, it) {
    var h = it.href || "", m;
    if (kind === "whatsapp") { m = h.match(/wa\.me\/(\d+)/); return m ? "+" + m[1] : ""; }
    if (kind === "zalo") { m = h.match(/zalo\.me\/(\d+)/); return m ? m[1] : ""; }
    if (kind === "line" || kind === "instagram" || kind === "tiktok" || kind === "facebook") return h;
    return "";
  }

  function plan(contract) {
    contract = contract || {};
    var raw = String(contract.kakao || "");
    var out = [];
    if (!raw.trim() || !window.UDCT) return out;
    var seenKind = {};
    var items = window.UDCT.parse(raw);
    items.forEach(function (it) {
      var row = { text: it.text, kind: it.kind, to: "", value: "", state: "", note: "" };
      var kind = it.kind, v;
      if (it.href && kind === "kakao") { row.state = "keep"; row.note = "카톡 채널은 지금 칸이 맞아요"; return out.push(row); }
      if (it.href && (kind === "web")) { row.state = "check"; row.note = "홈페이지는 '홈페이지' 칸에 직접 넣어 주세요"; return out.push(row); }
      if (it.href && kind === "telegram") { row.state = "check"; row.note = "텔레그램은 전용 칸이 없어요 · 그대로 둬요"; return out.push(row); }
      if (it.href && FIELDS.indexOf(kind) >= 0) {
        v = cleanValue(kind, it);
        row.to = kind;
        if (!v) { row.state = "check"; row.note = "값을 깨끗하게 뽑지 못했어요"; return out.push(row); }
        var back = window.UDCT.parse(v, { bare: kind });
        if (!back.length || back[0].href !== it.href) { row.state = "check"; row.note = "옮긴 뒤 열기 주소가 달라져서 직접 확인이 필요해요"; return out.push(row); }
        row.value = v;
      } else if (!it.href) {
        var t = it.text || "", mm;
        if (FB_RE.test(t) && /^\s*(?:https?:\/\/)?(?:www\.|m\.|web\.)?(?:facebook\.com|fb\.com|fb\.me)\/\S+\s*$/i.test(t)) {
          var fb = window.UDCT.parse(t.trim(), { bare: "facebook" });
          if (fb.length && fb[0].href) { kind = "facebook"; row.kind = "facebook"; row.to = "facebook"; row.value = fb[0].href; }
        }
        if (!row.to && (mm = t.match(WECHAT_RE))) { row.kind = "wechat"; row.to = "wechat"; row.value = mm[1]; }
        if (!row.to && (mm = t.match(KID_RE))) { row.kind = "kakao_id"; row.to = "kakao_id"; row.value = mm[1]; }
        if (!row.to) { row.state = "check"; row.note = "어떤 앱인지 확실하지 않아요 · 직접 확인"; return out.push(row); }
      } else { row.state = "check"; row.note = "알아보지 못한 형식"; return out.push(row); }

      if (seenKind[row.to]) { row.state = "check"; row.note = NAME[row.to] + " 이 칸에 이미 옮길 값이 하나 있어요 · 직접 확인"; return out.push(row); }
      seenKind[row.to] = 1;
      if (String(contract[row.to] || "").trim()) { row.state = "skip"; row.note = "이미 값이 있어서 건너뜀"; return out.push(row); }
      row.state = "move"; out.push(row);
    });
    return out;
  }

  // 옮기기: rows 선택 → {필드: 값} (같은 업체 한 번에)
  function applySet(contract, picks) {
    var next = Object.assign({}, contract || {}), set = {}, prev = {};
    picks.forEach(function (r) {
      if (String(next[r.to] || "").trim()) return;   // 그 사이 채워졌으면 건드리지 않아요
      prev[r.to] = next[r.to] == null ? "" : next[r.to];
      next[r.to] = r.value; set[r.to] = r.value;
    });
    return { next: next, set: set, prev: prev };
  }
  // 되돌리기: 우리가 넣은 칸만 · 지금 값이 우리가 넣은 값 그대로일 때만
  function undoSet(contract, entry) {
    var next = Object.assign({}, contract || {}), done = [], skipped = [];
    Object.keys(entry.set || {}).forEach(function (k) {
      if (String(next[k] == null ? "" : next[k]) === String(entry.set[k])) {
        if (entry.prev && entry.prev[k] !== "" && entry.prev[k] != null) next[k] = entry.prev[k]; else delete next[k];
        done.push(k);
      } else skipped.push(k);
    });
    return { next: next, done: done, skipped: skipped };
  }

  window.CHMIG = { plan: plan, applySet: applySet, undoSet: undoSet, NAME: NAME };

  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var STATE = { move: "옮길 수 있어요", skip: "건너뜀", check: "확인 필요", keep: "그대로" };

  function shopLabel(id) {
    try { var s = (window.shops || (typeof shops !== "undefined" ? shops : [])).find(function (x) { return x.id === id; }); if (s) return (s.name && (s.name.ko || s.name.en)) || id; } catch (e) {}
    return id;
  }

  window.openChmig = async function openChmig() {
    if (typeof sb === "undefined") return;
    if (typeof IS_FIELD === "function" && IS_FIELD()) return;
    var d = document.createElement("div"); d.className = "overlay center";
    d.innerHTML = '<div class="modal bulk-modal" style="max-width:980px;width:96vw"><h2>🔀 업체 연락 채널 옮기기</h2><p class="hint" id="cmBody">불러오는 중…</p><div class="btns"><button class="btn main" data-no>닫기</button></div></div>';
    document.body.appendChild(d);
    d.querySelector("[data-no]").onclick = function () { d.remove(); };
    var body = d.querySelector("#cmBody");
    var rows;
    try {
      if (typeof ensureShopsFull === "function") await ensureShopsFull();
      var r = await fetchAll(function () { return sb.from("shop_private").select("shop_id,contract").order("shop_id"); });
      if (r.error) throw r.error;
      rows = r.data || [];
    } catch (e) { body.textContent = "불러오지 못했어요 · 새로고침 뒤 다시 해 주세요"; return; }

    var list = [];
    rows.forEach(function (x) { plan(x.contract).forEach(function (p, i) { p.shop = x.shop_id; p.i = i; list.push(p); }); });
    var byShop = {}; rows.forEach(function (x) { byShop[x.shop_id] = x.contract || {}; });
    var cnt = { move: 0, skip: 0, check: 0, keep: 0 };
    list.forEach(function (p) { cnt[p.state]++; });

    var TD = "padding:6px 8px;vertical-align:top;border-bottom:1px solid #e5e7eb;text-align:left";
    var rowHtml = function (p, n) {
      return '<tr><td style="' + TD + ';width:32px">' + (p.state === "move" ? '<input type="checkbox" data-n="' + n + '" aria-label="이 줄 옮기기">' : "") + '</td><td style="' + TD + ';min-width:110px">' + esc(shopLabel(p.shop)) + '</td><td style="' + TD + ';word-break:break-all;min-width:160px">' + esc(p.text) + '</td><td style="' + TD + ';white-space:nowrap">' + esc(NAME[p.kind] || p.kind) + '</td><td style="' + TD + ';white-space:nowrap">' + (p.to ? esc(NAME[p.to]) : "-") + '</td><td style="' + TD + ';min-width:120px">' + esc(STATE[p.state]) + (p.note ? '<br><small class="hint">' + esc(p.note) + '</small>' : "") + '</td></tr>';
    };
    var TH = function (st) { return '<thead><tr>' + [st === "move" ? '<input type="checkbox" id="cmHead" aria-label="옮길 수 있는 것 전체 선택">' : "", "업체", "예전 칸 글자", "읽은 종류", "옮길 곳", "상태"].map(function (h) { return '<th style="padding:6px 8px;text-align:left;white-space:nowrap;border-bottom:2px solid #cbd5e1">' + h + "</th>"; }).join("") + "</tr></thead>"; };
    var mk = function (st) { return list.map(function (p, n) { return p.state === st ? rowHtml(p, n) : ""; }).join(""); };
    var tb = function (st) { return '<div style="overflow:auto;max-height:50vh"><table style="width:100%;border-collapse:collapse;table-layout:auto;font-size:13px">' + TH(st) + "<tbody>" + mk(st) + "</tbody></table></div>"; };
    var tbl = (cnt.move ? '<h3 style="margin:10px 0 4px">옮길 수 있는 것 ' + cnt.move + "개</h3>" + tb("move") : '<p class="hint">옮길 수 있는 것이 없어요.</p>')
      + (cnt.skip ? '<details style="margin-top:8px"><summary>건너뜀 ' + cnt.skip + "개 (이미 값이 있어요)</summary>" + tb("skip") + "</details>" : "")
      + (cnt.check ? '<details style="margin-top:8px"><summary>확인 필요 ' + cnt.check + "개 (직접 봐야 해요 · 옮기지 않아요)</summary>" + tb("check") + "</details>" : "")
      + (cnt.keep ? '<p class="hint" style="margin-top:8px">그대로 ' + cnt.keep + "개(카톡 채널 등 지금 칸이 맞는 것)는 표에서 뺐어요.</p>" : "");
    body.innerHTML = '<span>옮길 수 있음 <b>' + cnt.move + '</b> · 건너뜀 <b>' + cnt.skip + '</b> · 확인 필요 <b>' + cnt.check + '</b> · 그대로 <b>' + cnt.keep + '</b></span>'
      + '<p class="hint">체크한 줄만 옮겨요 · 이미 값이 있는 칸은 건드리지 않아요 · 예전 카톡 칸의 글자는 지우지 않아요 · 옮기기 전에 백업을 남겨요.</p>' + tbl
      + '<div class="btns" style="margin-top:10px;flex-wrap:wrap"><button class="btn" id="cmAll">옮길 수 있는 것 모두 체크</button><button class="btn" id="cmNone">모두 해제</button><button class="btn main" id="cmGo" disabled>체크한 것 옮기기</button><button class="btn" id="cmUndo">↩ 마지막 옮기기 되돌리기</button></div><p class="hint" id="cmMsg" role="status"></p>';
    var msg = body.querySelector("#cmMsg"), go = body.querySelector("#cmGo");
    var boxes = function () { return Array.prototype.slice.call(body.querySelectorAll("input[data-n]")); };
    var sync = function () { var n = boxes().filter(function (b) { return b.checked; }).length;
      var h = body.querySelector("#cmHead"); if (h) { h.checked = n > 0 && n === boxes().length; h.indeterminate = n > 0 && n < boxes().length; } go.disabled = !n; go.textContent = n ? "체크한 " + n + "건 옮기기" : "체크한 것 옮기기"; };
    body.addEventListener("change", function (e) {
      if (e.target && e.target.id === "cmHead") boxes().forEach(function (b) { b.checked = e.target.checked; });
      sync();
    });
    body.querySelector("#cmNone").onclick = function () { boxes().forEach(function (b) { b.checked = false; }); sync(); };
    body.querySelector("#cmAll").onclick = function () { boxes().forEach(function (b) { b.checked = true; }); sync(); };

    go.onclick = async function () {
      var picks = boxes().filter(function (b) { return b.checked; }).map(function (b) { return list[+b.getAttribute("data-n")]; });
      if (!picks.length) return;
      if (!window.confirm(picks.length + "건을 새 칸으로 옮길까요?\n백업을 먼저 남기고, 예전 칸의 글자는 지우지 않아요.")) return;
      go.disabled = true; msg.textContent = "옮기는 중…";
      var groups = {}; picks.forEach(function (p) { (groups[p.shop] = groups[p.shop] || []).push(p); });
      var plans = {}, ok = 0, fail = [];
      try {
        // 지금 값을 다시 읽어서(그 사이 바뀐 것 반영) 바뀔 것만 백업에 담아요
        var ids = Object.keys(groups);
        var fresh = await sb.from("shop_private").select("shop_id,contract").in("shop_id", ids);
        if (fresh.error) throw fresh.error;
        (fresh.data || []).forEach(function (x) { var a = applySet(x.contract, groups[x.shop_id]); if (Object.keys(a.set).length) plans[x.shop_id] = { next: a.next, set: a.set, prev: a.prev }; });
        var stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
        var bk = {}; Object.keys(plans).forEach(function (id) { bk[id] = { set: plans[id].set, prev: plans[id].prev }; });
        var bkey = "backup_chan_" + stamp;
        var b = await sb.from("settings").upsert({ key: bkey, value: { at: new Date().toISOString(), shops: bk } });
        if (b.error) throw b.error;
        for (var id in plans) {
          var u = await sb.from("shop_private").update({ contract: plans[id].next }).eq("shop_id", id);
          if (u.error) fail.push(shopLabel(id)); else { ok++; try { if (typeof PRIV !== "undefined" && PRIV[id]) PRIV[id].contract = plans[id].next; } catch (e) {} }
        }
        msg.textContent = ok + "곳 옮겼어요" + (fail.length ? " · 실패 " + fail.length + "곳: " + fail.join(", ") : "") + " · 백업: " + bkey;
      } catch (e) { msg.textContent = "옮기지 못했어요 · " + ((e && e.message) || "오류"); }
    };

    body.querySelector("#cmUndo").onclick = async function () {
      try {
        var l = await sb.from("settings").select("key,value").like("key", "backup_chan_%").order("key", { ascending: false }).limit(1);
        if (l.error) throw l.error;
        var last = (l.data || [])[0];
        if (!last) { msg.textContent = "되돌릴 기록이 없어요"; return; }
        var shopsB = (last.value && last.value.shops) || {}, ids = Object.keys(shopsB);
        if (!window.confirm("마지막 옮기기(" + last.key.replace("backup_chan_", "") + ", " + ids.length + "곳)를 되돌릴까요?\n옮긴 뒤에 직접 바꾼 칸은 그대로 둬요.")) return;
        var fr = await sb.from("shop_private").select("shop_id,contract").in("shop_id", ids);
        if (fr.error) throw fr.error;
        var n = 0, sk = 0;
        for (var i = 0; i < (fr.data || []).length; i++) {
          var x = fr.data[i], r2 = undoSet(x.contract, shopsB[x.shop_id]);
          sk += r2.skipped.length;
          if (!r2.done.length) continue;
          var u2 = await sb.from("shop_private").update({ contract: r2.next }).eq("shop_id", x.shop_id);
          if (!u2.error) { n++; try { if (typeof PRIV !== "undefined" && PRIV[x.shop_id]) PRIV[x.shop_id].contract = r2.next; } catch (e) {} }
        }
        // 한 번 되돌린 백업은 다시 되돌리지 않게 이름을 바꿔 둬요
        await sb.from("settings").upsert({ key: last.key.replace("backup_chan_", "undone_chan_"), value: last.value });
        await sb.from("settings").delete().eq("key", last.key);
        msg.textContent = n + "곳 되돌렸어요" + (sk ? " · 그 뒤에 바뀐 칸 " + sk + "개는 그대로 뒀어요" : "");
      } catch (e) { msg.textContent = "되돌리지 못했어요 · " + ((e && e.message) || "오류"); }
    };
  };
})();

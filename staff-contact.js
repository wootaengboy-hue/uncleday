/* 업체 연락 수단 읽기 (엉클데이 직원 · 관리자 전용 화면에서만 써요)
   업체 계약 정보 '카카오톡 / 기타 메신저' 칸에 적힌 글자 → [열기] 버튼 목록
   - 이 파일은 읽는 규칙만 있고 업체 연락처 · 번호를 담지 않아요. 값은 관리자(full)가 shop_private 에서 읽어 와서 이 함수에 넘겨요
   - 열기만 하고 메시지를 보내지 않아요 · 모든 링크는 noopener noreferrer (엉클데이 주소가 업체에 안 넘어가요)
   - 알아보지 못한 글자는 그대로 보여 주고 [복사] 버튼만 (잘못된 곳을 열지 않기) */
(function () {
  "use strict";
  var ORDER = ["kakao", "whatsapp", "zalo", "line", "telegram", "etc"];
  var NAME = { kakao: "카톡", whatsapp: "왓츠앱", zalo: "잘로", line: "라인", telegram: "텔레그램", wechat: "위챗", instagram: "인스타", etc: "기타" };
  var BTN = { kakao: "💬 카톡 열기", whatsapp: "🟢 왓츠앱 열기", zalo: "💙 잘로 열기", line: "🟩 라인 열기", telegram: "✈ 텔레그램 열기", wechat: "위챗 열기", instagram: "인스타 열기" };
  var LABEL = [
    ["kakao", /카톡|카카오|kakao/i], ["whatsapp", /왓츠앱|왓스앱|와츠앱|whats\s*app|(^|[^a-z])wa([^a-z]|$)/i],
    ["zalo", /잘로|zalo/i], ["line", /라인|(^|[^a-z])line([^a-z]|$)/i], ["telegram", /텔레그램|telegram/i],
    ["wechat", /위챗|wechat|weixin/i], ["instagram", /인스타|instagram/i]
  ];
  var HOST = [
    ["kakao", /(?:open|pf)\.kakao\.com/i], ["whatsapp", /(?:wa\.me|api\.whatsapp\.com|whatsapp\.com)/i], ["zalo", /zalo\.me/i],
    ["line", /line\.me/i], ["telegram", /(?:^|\/\/|\.)t\.me\/|telegram\.me/i], ["instagram", /instagram\.com/i], ["wechat", /weixin\.qq\.com|wechat\.com/i]
  ];
  var URL_RE = /(?:https?:\/\/)?(?:[a-z0-9-]+\.)*(?:open\.kakao\.com|pf\.kakao\.com|wa\.me|api\.whatsapp\.com|whatsapp\.com|zalo\.me|line\.me|t\.me|telegram\.me|instagram\.com|weixin\.qq\.com|wechat\.com)\/[^\s,;|·]*/i;
  var SAFE = /^[A-Za-z0-9._~:\/?#@!$&'()*+=%-]+$/;
  var SPLIT = /[\n\r,;|·]+|\s\/\s|\s+(?=(?:카톡|카카오|kakao|왓츠앱|왓스앱|와츠앱|whatsapp|잘로|zalo|라인|텔레그램|telegram|위챗|wechat|인스타|instagram)\s*[:：]?\s*[\s+0-9h@])/i;

  function intl(num) {            // 번호 → 국제번호 숫자만 (애매하면 "")
    var s = String(num || "").replace(/\(0\)/g, "");
    var plus = /^\s*\+/.test(s), d = s.replace(/\D/g, "");
    if (!d) return "";
    if (plus) { if (d.indexOf("840") === 0 && d.length === 12) d = "84" + d.slice(3); }   // +84 090… 처럼 0 이 한 번 더 들어간 경우
    else if (d.indexOf("00") === 0) d = d.slice(2);
    else if (d.charAt(0) === "0") d = "84" + d.slice(1);
    else if (d.indexOf("84") === 0) { /* 이미 국제번호 */ }
    else return "";
    return d.length >= 10 && d.length <= 15 ? d : "";
  }
  function local(d) { return d.indexOf("84") === 0 ? "0" + d.slice(2) : d; }   // 잘로는 베트남 번호를 0 으로 시작하는 형태로

  function fixUrl(u) {
    u = String(u || "").replace(/[)\].,;]+$/, "");
    if (!/^https?:\/\//i.test(u)) u = "https://" + u;
    u = u.replace(/^http:/i, "https:");
    return SAFE.test(u) ? u : "";
  }
  function kakaoUrl(u) {
    var ch = u.match(/pf\.kakao\.com\/(_[A-Za-z0-9]+)/i), op = u.match(/open\.kakao\.com\/o\/[A-Za-z0-9]+/i);
    return ch ? "https://pf.kakao.com/" + ch[1] + "/chat" : op ? "https://" + op[0] : "";
  }

  // raw: 칸에 적힌 글자 · opts.bare: 이름표 없이 번호만 있을 때 어떤 수단으로 볼지 ("zalo" 처럼 · 없으면 복사만)
  function parse(raw, opts) {
    opts = opts || {};
    var out = [], seen = {};
    String(raw || "").split(SPLIT).forEach(function (seg) {
      seg = (seg || "").trim(); if (!seg) return;
      var kind = "", href = "", m = seg.match(URL_RE);
      if (m) {
        for (var i = 0; i < HOST.length; i++) if (HOST[i][1].test(m[0])) { kind = HOST[i][0]; break; }
        href = kind === "kakao" ? kakaoUrl(m[0]) : fixUrl(m[0]);
      } else {
        for (var j = 0; j < LABEL.length; j++) if (LABEL[j][1].test(seg)) { kind = LABEL[j][0]; break; }
        var nm = seg.match(/\+?\d[\d\s().-]{7,}\d/);
        var num = nm ? intl(nm[0]) : "";
        if (!kind && num && opts.bare) kind = opts.bare;
        if (kind === "whatsapp" && num) href = "https://wa.me/" + num;
        else if (kind === "zalo" && num) href = "https://zalo.me/" + local(num);
      }
      if (!kind || !href) { kind = kind || "etc"; href = ""; }
      var key = href || ("c:" + seg);
      if (seen[key]) return; seen[key] = 1;
      out.push({ kind: href ? kind : "etc", href: href, text: seg, label: href ? BTN[kind] : "📋 복사" });
    });
    out.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
    return out;
  }

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  // 버튼 HTML: cls 는 버튼 모양 클래스 · msgSrc 가 있으면 열 때 그 요소의 글(업체 알림 문구)을 클립보드에 복사
  function html(items, o) {
    o = o || {};
    return items.map(function (it) {
      var c = (o.cls || "") + " udct udct-" + it.kind;
      if (it.href) return '<a class="' + c + '" href="' + esc(it.href) + '" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer"' + (o.msgSrc ? ' data-udct-msg="' + esc(o.msgSrc) + '"' : "") + ' title="' + esc(it.text) + '">' + it.label + "</a>";
      return '<button type="button" class="' + c + '" data-udct-copy="' + esc(it.text) + '" title="' + esc(it.text) + '">📋 복사 · ' + esc(it.text.length > 24 ? it.text.slice(0, 23) + "…" : it.text) + "</button>";
    }).join("");
  }

  function say(t) {
    if (typeof window.toast === "function") { window.toast(t); return; }
    var d = document.createElement("div");
    d.textContent = t; d.setAttribute("role", "status");
    d.style.cssText = "position:fixed;left:50%;bottom:90px;transform:translateX(-50%);background:#0e2843;color:#fff;padding:10px 16px;border-radius:12px;font:600 14px/1.4 sans-serif;z-index:99999;max-width:90vw;text-align:center";
    document.body.appendChild(d); setTimeout(function () { d.remove(); }, 2600);
  }
  function copyText(t) {
    if (navigator.clipboard && navigator.clipboard.writeText) return navigator.clipboard.writeText(t);
    return new Promise(function (ok, no) {
      try { var a = document.createElement("textarea"); a.value = t; a.style.cssText = "position:fixed;opacity:0"; document.body.appendChild(a); a.select(); document.execCommand("copy"); a.remove(); ok(); } catch (e) { no(e); }
    });
  }
  document.addEventListener("click", function (e) {
    var cp = e.target.closest && e.target.closest("[data-udct-copy]");
    if (cp) { e.preventDefault(); copyText(cp.getAttribute("data-udct-copy")).then(function () { say("복사했어요"); }, function () { window.prompt("복사해서 쓰세요", cp.getAttribute("data-udct-copy")); }); return; }
    var a = e.target.closest && e.target.closest("a[data-udct-msg]");
    if (a) {   // 열 때 업체 알림 문구를 복사만 해요 (채팅창에 붙여 넣으세요 · 자동으로 보내지 않아요)
      var src = document.getElementById(a.getAttribute("data-udct-msg")), t = src ? src.textContent : "";
      if (t) copyText(t).then(function () { say("문구가 복사됐어요. 채팅창에 붙여 넣으세요"); }, function () {});
    }
  });

  // 여러 칸(카톡 / 기타 칸 + 잘로 칸)을 한 목록으로: 같은 주소는 한 번만 · 순서는 카톡 → 왓츠앱 → 잘로 → 라인 → 텔레그램 → 기타
  function all(list) {
    var seen = {}, out = [];
    list.forEach(function (p) { parse(p[0], p[1]).forEach(function (it) { var k = it.href || ("c:" + it.text); if (!seen[k]) { seen[k] = 1; out.push(it); } }); });
    return out.sort(function (a, b) { return ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind); });
  }
  window.UDCT = { parse: parse, all: all, html: html, intl: intl, NAME: NAME };
})();

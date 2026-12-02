/* md-lite.js — 방문 전 참고사항용 작은 마크다운 (안전하게: 글자를 먼저 이스케이프한 뒤 허용한 모양만 HTML 로 바꿔요)
   지원: # ~ #### 제목 · **굵게** · *기울임* · ~~취소선~~ · `코드` · > 인용 · - 목록 · 1. 목록 · [글자](https://링크) · --- 구분선
   마크다운 기호가 하나도 없는 예전 글은 mdLooks() 가 false → 예전처럼 줄마다 목록으로 보여 줘요 */
(function () {
  const E = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const safeUrl = u => /^(https?:\/\/|mailto:|tel:|\/|#)/i.test(u) ? u : "";
  function inline(s) {
    s = E(s);
    const codes = [];
    s = s.replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, u) => {
      const href = safeUrl(u.replace(/&amp;/g, "&"));
      return href ? `<a href="${E(href)}" target="_blank" rel="noopener nofollow">${t}</a>` : t;
    });
    s = s.replace(/\*\*([^*]+)\*\*/g, "<b>$1</b>")
         .replace(/~~([^~]+)~~/g, "<s>$1</s>")
         .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<i>$2</i>");
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
  }
  function mdLite(src) {
    const lines = String(src ?? "").replace(/\r/g, "").split("\n");
    const out = []; let list = null, para = [], quote = [];
    const flushP = () => { if (para.length) { out.push(`<p>${para.map(inline).join("<br>")}</p>`); para = []; } };
    const flushL = () => { if (list) { out.push(`<${list.t}${list.start > 1 ? ` start="${list.start}"` : ""}>${list.items.map(x => `<li>${inline(x)}</li>`).join("")}</${list.t}>`); list = null; } };
    const flushQ = () => { if (quote.length) { out.push(`<blockquote>${quote.map(inline).join("<br>")}</blockquote>`); quote = []; } };
    const flush = () => { flushP(); flushL(); flushQ(); };
    for (const raw of lines) {
      const l = raw.trim();
      let m;
      if (!l) { flush(); continue; }
      if ((m = l.match(/^(#{1,4})\s+(.*)$/))) { flush(); const n = m[1].length; out.push(`<h${n + 2} class="md-h md-h${n}">${inline(m[2])}</h${n + 2}>`); continue; }
      if (/^(-{3,}|\*{3,})$/.test(l)) { flush(); out.push("<hr>"); continue; }
      if ((m = l.match(/^>\s?(.*)$/))) { flushP(); flushL(); quote.push(m[1]); continue; }
      if ((m = l.match(/^[-*•]\s+(.*)$/)) || (m = l.match(/^(\d+)[.)]\s+(.*)$/))) {
        const t = /^\d/.test(l) ? "ol" : "ul"; const txt = m[2] ?? m[1];
        flushP(); flushQ();
        if (!list || list.t !== t) { flushL(); list = { t, items: [], start: t === "ol" ? +m[1] : 1 }; }
        list.items.push(txt); continue;
      }
      flushL(); flushQ(); para.push(l);
    }
    flush();
    return out.join("");
  }
  const mdLooks = s => /(^|\n)\s*(#{1,4}\s|>\s?|[-*]\s|\d+[.)]\s|-{3,})|\*\*[^*]+\*\*|~~[^~]+~~|\[[^\]]+\]\([^)]+\)/.test(String(s ?? ""));
  window.mdLite = mdLite; window.mdLooks = mdLooks;
})();

// 🧳 /travel/ 허브: 항목은 data/travel-items.json 한 곳에서 관리 (status: active · soon · hidden)
(function () {
  const box = document.getElementById("trvGrid"); if (!box) return;
  const esc = s => String(s == null ? "" : s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  fetch("/data/travel-items.json?v=20261223a").then(r => r.ok ? r.json() : Promise.reject()).then(j => {
    const items = (j.items || []).filter(x => x.status === "active" || x.status === "soon");
    if (!items.length) return;
    box.innerHTML = items.map(x => x.status === "active" && x.url
      ? `<a class="tg-card" href="${esc(x.url)}" data-trv="${esc(x.id)}"><span class="tg-ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${esc(x.desc)}</small></a>`
      : `<div class="tg-card soon" aria-disabled="true"><span class="tg-ic" aria-hidden="true">${esc(x.icon)}</span><b>${esc(x.title)}</b><small>${esc(x.desc)}</small><em>준비 중</em></div>`).join("");
  }).catch(() => {});   // 못 불러오면 HTML 에 적어 둔 기본 카드가 그대로 보여요
  box.addEventListener("click", e => { if (e.target.closest("a.tg-card") && typeof LIVE !== "undefined" && LIVE.track) { try { LIVE.track("travel"); } catch (x) {} } });
})();

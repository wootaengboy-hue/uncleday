/* 🔒 업체 상세 페이지의 관리자 전용 '업체 연락' 버튼 (카톡 · 잘로)
 *  · 관리자로 로그인해 둔 브라우저에서만 불러와요 (common.js)
 *  · 연락처는 shop_private.contract 에서 그때그때 읽어요 · 관리자(full)가 아니면 서버가 빈 목록을 줘서 아무것도 안 보여요
 *  · 페이지에 저장하지 않고, 메시지를 보내지도 않아요 (채널 · 잘로를 열기만)
 */
(function () {
  if (window.udShopCt || typeof SUPA === "undefined") return;
  const token = () => {
    try { const ref = new URL(SUPA.url).hostname.split(".")[0], j = JSON.parse(localStorage.getItem(`sb-${ref}-auth-token`) || "null");
      return !j || (j.expires_at && j.expires_at * 1000 < Date.now()) ? "" : j.access_token || ""; } catch (e) { return ""; }
  };
  // 카톡 칸의 채널 주소 → 그 채널의 채팅창 (열기만 하고 아무것도 보내지 않아요) · 오픈채팅 주소는 그대로
  const kakao = v => { const s = String(v || ""), ch = s.match(/pf\.kakao\.com\/(_[A-Za-z0-9]+)/), op = s.match(/open\.kakao\.com\/o\/[A-Za-z0-9]+/); return ch ? "https://pf.kakao.com/" + ch[1] + "/chat" : op ? "https://" + op[0] : ""; };
  const zalo = v => { const s = String(v || ""), u = s.match(/zalo\.me\/[A-Za-z0-9/_-]+/); if (u) return "https://" + u[0];
    const d = s.split(/[,/·]/)[0].replace(/\D/g, "").replace(/^84/, "0"); return d.length >= 9 ? "https://zalo.me/" + d : ""; };
  window.udShopCt = async function (id) {
    document.querySelectorAll(".ud-shopct").forEach(x => x.remove());
    const tk = token(); if (!tk || !id) return;
    let ct;
    try { const r = await fetch(`${SUPA.url}/rest/v1/shop_private?shop_id=eq.${encodeURIComponent(id)}&select=contract`, { headers: { apikey: SUPA.key, Authorization: "Bearer " + tk } });
      if (!r.ok) return; const rows = await r.json(); if (!rows.length) return; ct = rows[0].contract || {}; } catch (e) { return; }
    const h = document.querySelector("h1"); if (!h || window.UD_CUR_SHOP !== id) return;   // 그사이 다른 업체로 넘어갔으면 그리지 않아요
    document.querySelectorAll(".ud-shopct").forEach(x => x.remove());
    const k = kakao(ct.kakao), z = zalo(ct.zalo);
    const a = (href, label, bg, fg) => `<a href="${href.replace(/"/g, "%22")}" target="_blank" rel="noopener noreferrer" referrerpolicy="no-referrer" style="display:inline-flex;align-items:center;min-height:40px;padding:0 14px;border-radius:999px;font-weight:800;font-size:14px;text-decoration:none;background:${bg};color:${fg}">${label}</a>`;
    const box = document.createElement("div"); box.className = "ud-shopct"; box.lang = "ko";
    box.style.cssText = "display:flex;flex-wrap:wrap;gap:8px;align-items:center;margin:8px 0 12px;padding:10px 12px;border:1.5px dashed #0E2843;border-radius:14px;background:#fff;color:#0E2843;font-size:13px";
    box.innerHTML = `<b style="width:100%">🔒 관리자만 보여요 · 업체 연락</b>`
      + (k ? a(k, "💬 업체 카톡 채팅", "#FEE500", "#191600") : "") + (z ? a(z, "잘로 열기", "#0068FF", "#fff") : "")
      + (k ? "" : `<span>카톡 채널 주소가 없어요 · 업체 수정 → 계약·정산</span>`);
    h.insertAdjacentElement("afterend", box);
  };
  if (window.UD_CUR_SHOP) udShopCt(window.UD_CUR_SHOP);
})();

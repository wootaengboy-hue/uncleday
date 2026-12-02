/* ✨ 업체 페이지를 덜 심심하게 — ① 이 가게의 좋은 점 (태그 → 그림 카드) ② 📸 사진 모음 (검수 통과한 사진만) ③ 엉클데이로 예약하면 (안심 포인트)
 *  · 가게 사진은 허락받은 것만: 현장 직원 · 사장님 사진 중 이미지 검수 '통과' (supabase/universe61.sql)
 *  · 다른 사이트 사진 · 구글 사진은 저장하지 않아요
 */
const RICH_ICONS = [
  [/짐|luggage|hành lý/i, "🧳"], [/샤워|shower|tắm/i, "🚿"], [/픽업|샌딩|pickup|airport|sân bay|đón/i, "🚐"], [/욕조|bathtub|bồn/i, "🛁"],
  [/사우나|스팀|찜질|sauna|steam|xông/i, "♨️"], [/자쿠지|jacuzzi/i, "🫧"], [/커플|couple/i, "💑"], [/개별 ?룸|private room|phòng riêng/i, "🚪"],
  [/키즈|아이|kids|trẻ/i, "🧸"], [/임산부|pregnan|bầu/i, "🤰"], [/팁|tip/i, "💵"], [/비치|해변|beach|biển/i, "🏖️"], [/전망|view/i, "🌅"],
  [/시장|market|chợ|마트|mart|롯데|lotte/i, "📍"], [/한국인|korean owner|chủ người hàn|사장/i, "🙋"], [/한국어|korean|tiếng hàn|통역|interpreter|영어|english/i, "🗣️"],
  [/헤드스파|head spa|gội/i, "💆"], [/네일|nail|móng/i, "💅"], [/무료 ?(첫 )?상담|free (first |online )?consult|tư vấn/i, "💬"], [/무료|free|miễn phí/i, "🎁"],
  [/할인|discount|giảm|해피아워|happy hour/i, "🏷️"], [/년|years|since|năm/i, "🏅"], [/원장|의사|doctor|bác sĩ|surgeon/i, "🩺"], [/병원|hospital|bệnh viện/i, "🏥"],
  [/천연|natural|thiên nhiên/i, "🌿"], [/허브|herbal|thảo dược|쑥|mugwort/i, "🌿"], [/대나무|bamboo|tre/i, "🎋"], [/식사|meal|bữa/i, "🍽️"],
  [/리조트|resort|발리|bali/i, "🌴"], [/포핸|four.?hand|bốn tay/i, "👐"], [/족욕|foot|chân/i, "🦶"], [/피부|skin|da|facial|페이셜/i, "✨"],
  [/여드름|acne|mụn|기미|melasma|nám/i, "🧴"], [/필러|보톡스|filler|botox|하이푸|hifu|리프팅|lift/i, "💉"], [/성형|rhinoplasty|eyelid|쌍꺼풀|v-?line|안면거상|facelift/i, "🩺"],
  [/왁싱|wax/i, "🪒"], [/커트|컷|염색|펌|매직|cut|color|perm|hair|tóc/i, "💇"], [/밤|until|đến 2/i, "🌙"], [/후기|reviews|đánh giá/i, "⭐"], [/새|신축|new/i, "🆕"],
  [/시내|center|trung tâm|올드쿼터|old quarter|phố cổ|군|district|quận|서호|west lake|타오디엔|thao dien|탄케|thanh khe|떤빈|tan binh/i, "📍"]];
const richIcon = t => (RICH_ICONS.find(([re]) => re.test(t)) || [, "✨"])[1];

function shopRich(shop) {
  // ① 이 가게의 좋은 점
  const hi = document.getElementById("shopHi");
  if (hi && shop.tags && shop.tags.length) {
    hi.innerHTML = `<h2>${ui("richHi")}</h2><div class="rh-grid">${shop.tags.slice(0, 6).map(t => { const s = tx(t); return `<div class="rh-c"><span class="rh-ic">${richIcon(s + " " + (t.ko || "") + " " + (t.en || ""))}</span><b>${esc(s)}</b></div>`; }).join("")}</div>`;
  }
  // ③ 엉클데이로 예약하면 (안심 포인트)
  const tr = document.getElementById("shopTrust");
  if (tr) tr.innerHTML = `<div class="rt"><h3>${ui("richTrustH")}</h3><div class="rt-grid">${[["💸", "richT1", "richT1d"], ["💬", "richT2", "richT2d"], shop.verified !== false && shop.open ? ["✅", "richT3", "richT3d"] : null, ["💳", "richT4", "richT4d"]].filter(Boolean)
    .map(([i, a, b]) => `<div class="rt-c"><span>${i}</span><div><b>${ui(a)}</b><small>${ui(b)}</small></div></div>`).join("")}</div></div>`;
  // ② 사진 모음 (검수 통과한 가게 사진 2장 이상일 때만)
  const ga = document.getElementById("shopGal");
  if (!ga || typeof LIVE === "undefined" || !LIVE.on) return;
  LIVE.rpc("shop_photos", { p_shop: shop.id }).then(rows => { rows = Array.isArray(rows) ? rows : [];
    const seen = new Set(), urls = [];
    (rows || []).forEach(r => { const k = String(r.url || "").replace(/-[ow]\.(jpg|webp)$/, ""); if (r.url && !seen.has(k)) { seen.add(k); urls.push(r.url); } });
    { const mk = String(shop.img || "").replace(/-[ow]\.(jpg|webp)$/, ""); if (shop.img && !seen.has(mk)) urls.unshift(shop.img); }
    if (urls.length < 2) return;
    const more = urls.length > 5 ? urls.length - 5 : 0;
    ga.innerHTML = `<div aria-label="${esc(ui("richGal"))}" class="rg ${urls.length >= 3 ? "big" : ""}">${urls.slice(0, 5).map((u, i) => `<button type="button" class="rg-i" data-gi="${i}" aria-label="photo ${i + 1}"><img src="${esc(u)}" alt="" loading="lazy" decoding="async" onerror="this.parentNode.style.display='none'">${i === 4 && more ? `<span class="rg-more">+${more}</span>` : ""}</button>`).join("")}</div>`;
    ga.querySelectorAll("[data-gi]").forEach(b => b.onclick = () => richLightbox(urls, +b.dataset.gi));
    // 📐 사진마다 원래 비율(세로 · 가로) 그대로 — 자르지 않고 줄마다 높이를 맞춰 빈틈없이 채워요 (justified)
    //  사진 크기를 알기 전에는 위의 기본 칸으로 보여 주고, 다 알면 비율대로 다시 놓아요 · 화면 폭이 바뀌면 다시 계산
    const shown = urls.slice(0, 5);
    Promise.all(shown.map(u => new Promise(ok => { const im = new Image(); im.onload = () => ok(im.naturalWidth && im.naturalHeight ? im.naturalWidth / im.naturalHeight : 0); im.onerror = () => ok(0); im.src = u; })))
      .then(rs => { const items = shown.map((u, i) => ({ u, i, r: rs[i] })).filter(x => x.r); if (items.length < 2) return; rgJustify(ga, items, urls, more); });
  }).catch(() => {});
}
function rgJustify(ga, items, urls, more) {
  const draw = () => {
    const W = ga.clientWidth; if (!W) return;
    const mob = W < 600, G = 6, T = mob ? 190 : 300, MAX = mob ? 460 : 520;
    const hOf = row => (W - G * (row.length - 1)) / row.reduce((a, y) => a + y.r, 0);
    // 🧩 줄마다 꽉 차게 자동 배열: 첫 사진(대표)은 그대로 두고 나머지 순서 · 줄 나눔을 모두 따져
    //  모든 줄 높이가 목표(T)에 가장 가까운 배열을 골라요 → 마지막 줄만 덩그러니 남는 일이 없어요
    const perms = a => a.length < 2 ? [a] : a.flatMap((x, i) => perms(a.slice(0, i).concat(a.slice(i + 1))).map(p => [x].concat(p)));
    const splits = a => { const out = []; const go = (i, acc) => { if (i === a.length) { out.push(acc); return; } for (let j = i + 1; j <= a.length; j++) go(j, acc.concat([a.slice(i, j)])); }; go(0, []); return out; };
    let rows = [items], best = Infinity;
    for (const p of perms(items.slice(1))) for (const rs of splits([items[0]].concat(p))) {
      let sc = 0; for (const r of rs) { const h = hOf(r); if (h > MAX || h < T * 0.65 || (mob && r.length > 3)) { sc = Infinity; break; } sc += (h - T) ** 2 * r.length; }
      sc += rs.length * T * T * 0.02;
      if (sc < best) { best = sc; rows = rs; } }
    const lastTile = rows[rows.length - 1][rows[rows.length - 1].length - 1];
    ga.innerHTML = `<div aria-label="${esc(ui("richGal"))}" class="rg jg">${rows.map(row => { const sum = row.reduce((a, y) => a + y.r, 0), h = (W - G * (row.length - 1)) / sum;
      const cap = h > MAX ? ` style="max-width:${Math.round(MAX * sum + G * (row.length - 1))}px"` : "";
      return `<div class="jg-row"${cap}>${row.map(x => `<button type="button" class="rg-i" data-gi="${x.i}" aria-label="photo ${x.i + 1}" style="flex:${x.r.toFixed(4)} 1 0;aspect-ratio:${x.r.toFixed(4)}"><img src="${esc(x.u)}" alt="" decoding="async">${x === lastTile && more ? `<span class="rg-more">+${more}</span>` : ""}</button>`).join("")}</div>`; }).join("")}</div>`;
    ga.querySelectorAll("[data-gi]").forEach(b => b.onclick = () => richLightbox(urls, +b.dataset.gi));
  };
  draw();
  let lastW = ga.clientWidth, tm; if (window.ResizeObserver) new ResizeObserver(() => { if (Math.abs(ga.clientWidth - lastW) < 8) return; lastW = ga.clientWidth; clearTimeout(tm); tm = setTimeout(draw, 120); }).observe(ga);
}
function richLightbox(urls, i) {
  const lb = document.createElement("div"); lb.className = "lightbox";
  const show = () => {
    lb.innerHTML = `<button class="lb-x" aria-label="close">✕</button>${urls.length > 1 ? `<button class="lb-nav lb-prev" aria-label="prev">‹</button><button class="lb-nav lb-next" aria-label="next">›</button>` : ""}
      <div class="lb-body"><img src="${esc(urls[i])}" alt=""></div><div class="lb-cap"><small>${i + 1} / ${urls.length}</small></div>`;
    lb.querySelector(".lb-x").onclick = () => { lb.remove(); removeEventListener("keydown", key); };
    if (urls.length > 1) { lb.querySelector(".lb-prev").onclick = e => { e.stopPropagation(); i = (i - 1 + urls.length) % urls.length; show(); }; lb.querySelector(".lb-next").onclick = e => { e.stopPropagation(); i = (i + 1) % urls.length; show(); }; }
  };
  const key = e => { if (e.key === "Escape") { lb.remove(); removeEventListener("keydown", key); } else if (e.key === "ArrowRight" && urls.length > 1) { i = (i + 1) % urls.length; show(); } else if (e.key === "ArrowLeft" && urls.length > 1) { i = (i - 1 + urls.length) % urls.length; show(); } };
  let sx = null; lb.addEventListener("touchstart", e => { sx = e.touches[0].clientX; }, { passive: true });
  lb.addEventListener("touchend", e => { if (sx == null || urls.length < 2) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 40) { i = (i + (dx < 0 ? 1 : -1) + urls.length) % urls.length; show(); } sx = null; });
  addEventListener("keydown", key); show(); document.body.appendChild(lb);
}

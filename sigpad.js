/* ✍️ 서명 칸 · 손으로 그리기 / 이름을 서명 글꼴로 — 업체 서명 화면(contract.html)과 관리자 '엉클데이 서명'이 같이 써요
   - 그린 서명은 투명 배경 PNG(data:image/png;base64,…)로 돌려줘요 (여백은 잘라 내고 너비 640px 안으로 줄여요)
   - 캔버스에서만 터치 스크롤을 막아요 (touch-action:none) · 나머지 화면은 평소처럼 스크롤돼요 */
const UDPad = (() => {
  const INK = "#111827", W_MAX = 640;
  function trim(src, pad) {
    const w = src.width, h = src.height, d = src.getContext("2d").getImageData(0, 0, w, h).data;
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 8) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    if (x1 < 0) return null;
    x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(w - 1, x1 + pad); y1 = Math.min(h - 1, y1 + pad);
    const cw = x1 - x0 + 1, ch = y1 - y0 + 1, k = Math.min(1, W_MAX / cw), out = document.createElement("canvas");
    out.width = Math.max(1, Math.round(cw * k)); out.height = Math.max(1, Math.round(ch * k));
    const o = out.getContext("2d"); o.imageSmoothingQuality = "high"; o.drawImage(src, x0, y0, cw, ch, 0, 0, out.width, out.height);
    return out;
  }
  // 손으로 그리기
  function draw(canvas, opt) {
    opt = opt || {};
    const ctx = canvas.getContext("2d"); let strokes = [], cur = null, cw = 0, ch = 0, dpr = 1;
    canvas.style.touchAction = "none";
    const size = () => {
      const r = canvas.getBoundingClientRect(); if (!r.width) return;
      dpr = Math.min(3, window.devicePixelRatio || 1); const nw = Math.round(r.width), nh = Math.round(r.height);
      if (nw === cw && nh === ch) return; cw = nw; ch = nh; canvas.width = Math.round(nw * dpr); canvas.height = Math.round(nh * dpr); paint();
    };
    const pt = e => { const r = canvas.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };   // 0~1 로 저장해서 크기가 바뀌어도 그대로
    const paint = () => {
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.strokeStyle = INK; ctx.fillStyle = INK; ctx.lineWidth = 2.8;
      for (const s of strokes) {
        const p = s.map(([x, y]) => [x * cw, y * ch]);
        if (p.length === 1) { ctx.beginPath(); ctx.arc(p[0][0], p[0][1], 1.5, 0, 7); ctx.fill(); continue; }
        ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]);
        for (let i = 1; i < p.length - 1; i++) ctx.quadraticCurveTo(p[i][0], p[i][1], (p[i][0] + p[i + 1][0]) / 2, (p[i][1] + p[i + 1][1]) / 2);
        const l = p[p.length - 1]; ctx.lineTo(l[0], l[1]); ctx.stroke();
      }
    };
    const down = e => { if (e.pointerType === "mouse" && e.button !== 0) return; e.preventDefault(); try { canvas.setPointerCapture(e.pointerId); } catch (_) {} cur = [pt(e)]; strokes.push(cur); paint(); opt.onChange && opt.onChange(); };
    const move = e => { if (!cur) return; e.preventDefault(); const ev = e.getCoalescedEvents ? e.getCoalescedEvents() : [e]; for (const x of (ev.length ? ev : [e])) cur.push(pt(x)); paint(); };
    const up = e => { if (!cur) return; cur = null; opt.onChange && opt.onChange(); };
    canvas.addEventListener("pointerdown", down); canvas.addEventListener("pointermove", move);
    canvas.addEventListener("pointerup", up); canvas.addEventListener("pointercancel", up); canvas.addEventListener("pointerleave", up);
    canvas.addEventListener("contextmenu", e => e.preventDefault());
    if (window.ResizeObserver) new ResizeObserver(size).observe(canvas); else window.addEventListener("resize", size);
    size();
    return {
      size, clear() { strokes = []; cur = null; paint(); opt.onChange && opt.onChange(); },
      isEmpty() { return !strokes.some(s => s.length > 2) && strokes.length < 2; },
      png() { if (this.isEmpty()) return null; const t = trim(canvas, Math.round(10 * dpr)); return t ? t.toDataURL("image/png") : null; }
    };
  }
  // 이름을 서명 글꼴로 (그림으로 저장해서 보는 기기와 상관없이 같아요)
  function typed(text) {
    text = String(text || "").trim(); if (!text) return null;
    const c = document.createElement("canvas"); c.width = 1400; c.height = 360; const x = c.getContext("2d");
    const fam = '"Segoe Script","Lucida Handwriting","Bradley Hand","Snell Roundhand","Brush Script MT","Apple Chancery","Noto Sans KR",cursive,serif';
    let px = 120; x.textBaseline = "alphabetic"; x.fillStyle = INK;
    for (; px > 28; px -= 4) { x.font = `italic ${px}px ${fam}`; if (x.measureText(text).width <= c.width - 120) break; }
    x.font = `italic ${px}px ${fam}`; x.fillText(text, 60, c.height * 0.62);
    const t = trim(c, 12); return t ? t.toDataURL("image/png") : null;
  }
  return { draw, typed };
})();

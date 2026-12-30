/* 예약 한 건의 메뉴 목록 (사람마다 다른 메뉴) — 손님 · 관리자 · 사장님 화면이 함께 써요
   bookings.items = [{menu(한국어 이름), min, price(적용 단가), qty}] · 메뉴가 2종 이상일 때만 저장 (1종이면 null = 예전 방식 그대로)
   요약 칸(menu_name · menu_min · unit_price · people · list_price)은 계속 채워서 정산 · 목록 · 알림이 그대로 돌아가요 */
const BKI = (() => {
  const num = v => (v == null || v === "" || isNaN(+v)) ? null : +v;
  const multi = b => !!b && Array.isArray(b.items) && b.items.length > 1;
  // 한 줄씩 (예전 예약 = 1줄)
  function rows(b) {
    if (b && Array.isArray(b.items) && b.items.length) return b.items.map(x => ({ name: x.menu || "", names: x.nm || null, min: +x.min || 0, price: num(x.price), qty: Math.max(1, +x.qty || 1) }));
    const q = Math.max(1, +(b && b.people) || 1), up = num(b && b.unit_price), lp = num(b && b.list_price);
    return [{ name: (b && b.menu_name) || "", min: +(b && b.menu_min) || 0, price: up != null ? up : lp != null ? Math.round(lp / q) : null, qty: q }];
  }
  // 줄 목록 → 요약 칸 (SQL create_booking 과 같은 규칙)
  function sum(its) {
    const q = its.reduce((a, x) => a + (+x.qty || 0), 0), n = its.length;
    const priced = its.every(x => x.price != null);
    return { menu_name: n === 1 ? its[0].name : `${its[0].name} 외 ${n - 1}종`, menu_min: its.reduce((m, x) => Math.max(m, +x.min || 0), 0) || null,
      unit_price: n === 1 ? its[0].price : null, people: q, list_price: priced ? its.reduce((a, x) => a + x.price * x.qty, 0) : null };
  }
  // 저장용 (2종 이상일 때만 배열, 아니면 null)
  const store = its => its.length > 1 ? its.map(x => ({ menu: x.name, ...(x.names ? { nm: x.names } : {}), min: x.min || 0, price: x.price, qty: x.qty })) : null;
  // 같은 메뉴는 합치기
  function merge(its) { const o = []; its.forEach(x => { const f = o.find(y => y.name === x.name && y.price === x.price && y.min === x.min); if (f) f.qty += x.qty; else o.push({ ...x }); }); return o; }
  // 메뉴 이름을 언어에 맞게 (업체 메뉴표에서 한국어 이름으로 찾아요)
  // 메뉴를 아직 안 정한 예약에 직원이 적는 자리표시 말 (한국어로 적혀 있으면 안내 언어로 보여요)
  const PH = [[/^(상담\s*후\s*(결정|선택|안내)|메뉴\s*미정|미정|현장\s*(결정|선택))$/, { en: "To be decided after consultation", vi: "Quyết định sau khi tư vấn" }]];
  function nm(name, shop, l, names) { if (names) return names[l] || names.en || names.ko || name;
    const m = shop && (shop.menu || []).find(x => x.name && x.name.ko === name); if (m) return m.name[l] || m.name.en || m.name.ko;
    if (l !== "ko") { const t = String(name || "").trim(), h = PH.find(x => x[0].test(t)); if (h) return h[1][l] || h[1].en; }
    return name; }
  const unit = { ko: (m, q) => `${m ? ` (${m}분)` : ""} × ${q}명`, en: (m, q) => `${m ? ` (${m} min)` : ""} × ${q}`, vi: (m, q) => `${m ? ` (${m} phút)` : ""} × ${q} người` };
  // 알림 문구용: "이름 (60분) × 2명" 한 줄씩
  function lines(b, shop, l) { const f = unit[l] || unit.en; return rows(b).map(x => `${nm(x.name, shop, l, x.names)}${f(x.min, x.qty)}`); }
  // 목록 · 표용 짧은 글: 1종 = 메뉴 이름 · 2종 이상 = "첫 메뉴 외 N종"
  const label = b => b && b.menu_name ? b.menu_name : "-";
  // 가격 줄 (관리자 상세): "이름 · 60분 · ₫300,000 × 2 = ₫600,000"
  const money = v => v == null ? "-" : "₫" + Math.round(v).toLocaleString("en-US");
  function priceLines(b) { return rows(b).map(x => ({ name: x.name, min: x.min, qty: x.qty, price: x.price, text: `${x.name}${x.min ? ` · ${x.min}분` : ""} · ${x.price != null ? money(x.price) + (x.qty > 1 ? ` × ${x.qty} = ${money(x.price * x.qty)}` : "") : "상담 후 안내"} (${x.qty}명)` })); }
  return { rows, multi, sum, store, merge, nm, lines, label, priceLines, money };
})();

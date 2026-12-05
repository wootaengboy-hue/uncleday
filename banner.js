/* 첫 화면 배너: 배경 그림 4장 위에 지금 언어의 글과 단추를 얹어 넘겨 보는 띠
 *  · 글의 자리는 style.css 의 .bnr-box 에 그림 크기 대비 % 로 적어요 (그림을 바꾸면 자리도 다시 맞추기)
 *  · 배너 어디를 눌러도 상담이 열려요 (사이트 채팅 · 채팅이 안 켜지면 카카오톡 채널)
 *  · 4초마다 넘어가고 손가락 · 마우스로 밀 수 있어요. '움직임 줄이기' 설정이면 손으로만 넘겨요
 */
const HERO_SECS = 4;
// 문구 (키는 사이트 언어 코드 · 중국어 간체는 zh)
const HERO_TEXT = {
  ko: [["전 세계 어디서든 모국어로 예약", "현지 언어 걱정 없는 글로벌 컨시어지", "무료 상담 시작 >"],
       ["내일 2시, 2명 마사지 예약될까요?", "네! 내 모국어로 바로 예약 확정 😊", "언어 장벽 ZERO! 실시간 상담·예약", "전 세계 어떤 언어로도 1분 만에 예약 끝", "1:1 글로벌 상담 >"],
       ["내 언어로 1분 예약 끝!", "베트남어 몰라도 OK! 글로벌 예약", "바로 예약하기 >"],
       ["GLOBAL VIP PASS", "전 세계 여행자 1:1 맞춤 예약", "다국어 실시간 컨시어지 서비스", "ALL OK"]],
  en: [["Book in Your Native Language", "Global concierge with zero language barriers", "Free Consultation >"],
       ["Can I book a massage for 2 tomorrow?", "Confirmed! Booked in your language 😊", "Zero Language Barriers!", "1-minute live booking in any language", "1:1 Live Chat >"],
       ["Booked in 1 Min!", "No Vietnamese? No Problem!", "Book Now >"],
       ["GLOBAL VIP PASS", "1:1 Custom Booking Worldwide", "Real-time multilingual concierge service", "ALL OK"]],
  vi: [["Đặt lịch bằng ngôn ngữ của bạn", "Trợ lý toàn cầu không rào cản ngôn ngữ", "Tư vấn miễn phí >"],
       ["Đặt massage cho 2 người ngày mai nhé?", "Đã xác nhận! Đặt bằng ngôn ngữ của bạn 😊", "Xóa bỏ rào cản ngôn ngữ!", "Đặt lịch trực tiếp trong 1 phút mọi ngôn ngữ", "Chat 1:1 ngay >"],
       ["Đặt xong trong 1 phút!", "Không rành tiếng địa phương? Không sao!", "Đặt ngay >"],
       ["GLOBAL VIP PASS", "Đặt lịch riêng 1:1 cho du khách toàn cầu", "Dịch vụ trợ lý đa ngôn ngữ trực tuyến", "ALL OK"]],
  ja: [["世界中どこからでも母国語で予約", "現地の言葉が不要なグローバルコンシェルジュ", "無料相談を始める >"],
       ["明日2時に2名でマッサージ予約できますか？", "はい！母国語で即予約確定しました 😊", "言語の壁ゼロ！リアルタイム相談・予約", "どんな言語でも1分で予約完了", "1:1 グローバル相談 >"],
       ["自分の言葉で1分予約！", "ベトナム語が分からなくてもOK！", "今すぐ予約 >"],
       ["GLOBAL VIP PASS", "世界中の旅行者へ1:1オーダーメイド予約", "多言語リアルタイムコンシェルジュ", "ALL OK"]],
  zh: [["随时随地使用母语轻松预订", "零语言障碍的全球专属礼宾服务", "开始免费咨询 >"],
       ["明天下午2点可以预订2人按摩吗？", "好的！已用您的母语确认预订 😊", "零语言障碍！实时咨询与预订", "任何语言1分钟内轻松完成预订", "1对1全球咨询 >"],
       ["母语1分钟搞定预订！", "不懂越南语也没关系！全球轻松订", "立即预订 >"],
       ["GLOBAL VIP PASS", "全球旅客1对1专属定制预订", "多语言实时在线礼宾服务", "ALL OK"]],
  "zh-TW": [["隨時隨地使用母語輕鬆預訂", "零語言障礙的全球專屬禮賓服務", "開始免費諮詢 >"],
       ["明天下午2點可以預訂2人按摩嗎？", "好的！已用您的母語確認預訂 😊", "零語言障礙！即時諮詢與預訂", "任何語言1分鐘內輕鬆完成預訂", "1對1全球諮詢 >"],
       ["母語1分鐘搞定預訂！", "不懂越南語也沒關係！全球輕鬆訂", "立即預訂 >"],
       ["GLOBAL VIP PASS", "全球旅客1對1專屬客製預訂", "多語言即時線上禮賓服務", "ALL OK"]],
  ru: [["Бронируйте на родном языке", "Глобальный консьерж без языкового барьера", "Бесплатный чат >"],
       ["Можно записать двоих на массаж завтра?", "Готово! Бронь на вашем языке 😊", "Ноль языковых барьеров!", "Бронирование за 1 минуту на любом языке", "Чат 1 на 1 >"],
       ["Бронь за 1 минуту!", "Не знаете вьетнамский? Не проблема!", "Забронировать >"],
       ["GLOBAL VIP PASS", "Индивидуальная бронь 1 на 1", "Мультиязычный консьерж-сервис 24/7", "ALL OK"]],
  fr: [["Réservez dans votre langue", "Conciergerie mondiale sans barrière linguistique", "Consultation gratuite >"],
       ["Un massage pour 2 demain à 14h ?", "Confirmé ! Réservé dans votre langue 😊", "Zéro barrière linguistique !", "Réservation en direct en 1 minute", "Chat en direct >"],
       ["Réservé en 1 min !", "Pas de vietnamien ? Aucun problème !", "Réserver >"],
       ["GLOBAL VIP PASS", "Réservation sur mesure 1:1", "Service de conciergerie multilingue", "ALL OK"]],
  de: [["Buchen in Ihrer Muttersprache", "Globaler Concierge ohne Sprachbarrieren", "Kostenlose Beratung >"],
       ["Massage für 2 Personen morgen um 14 Uhr?", "Bestätigt! In Ihrer Sprache gebucht 😊", "Null Sprachbarrieren!", "Live-Buchung in 1 Minute in jeder Sprache", "1:1 Live-Chat >"],
       ["In 1 Min. gebucht!", "Kein Vietnamesisch? Kein Problem!", "Jetzt buchen >"],
       ["GLOBAL VIP PASS", "1:1 Wunschbuchung weltweit", "Mehrsprachiger Live-Concierge-Service", "ALL OK"]],
  es: [["Reserva en tu idioma nativo", "Conserjería global sin barreras de idioma", "Consulta gratis >"],
       ["¿Reservar masaje para 2 mañana a las 2?", "¡Confirmado! Reservado en tu idioma 😊", "¡Cero barreras de idioma!", "Reserva en vivo en 1 minuto en cualquier idioma", "Chat 1:1 en vivo >"],
       ["¡Reservado en 1 min!", "¿No hablas vietnamita? ¡Sin problema!", "Reservar ahora >"],
       ["GLOBAL VIP PASS", "Reserva personalizada 1:1 global", "Servicio de conserjería multilingüe", "ALL OK"]],
  hi: [["अपनी मातृभाषा में बुक करें", "बिना भाषा बाधा के ग्लोबल कंसीयज सेवा", "निःशुल्क परामर्श >"],
       ["क्या कल 2 लोगों के लिए मसाज बुक हो सकती है?", "पक्का! आपकी भाषा में बुकिंग हो गई 😊", "भाषा की कोई बाधा नहीं!", "किसी भी भाषा में 1 मिनट में लाइव बुकिंग", "1:1 लाइव चैट >"],
       ["1 मिनट में बुकिंग पूरी!", "वियतनामी नहीं आती? कोई बात नहीं!", "अभी बुक करें >"],
       ["GLOBAL VIP PASS", "वैश्विक यात्रियों के लिए 1:1 कस्टम बुकिंग", "रीयल-टाइम बहुभाषी कंसीयज सेवा", "ALL OK"]],
  th: [["จองด้วยภาษาของคุณได้ทุกที่", "บริการผู้ช่วยส่วนตัว ไร้กำแพงภาษา", "ปรึกษาฟรี >"],
       ["พรุ่งนี้บ่าย 2 จองนวด 2 ท่านได้ไหมคะ?", "เรียบร้อย! จองด้วยภาษาของคุณแล้ว 😊", "ไร้กำแพงภาษา! ปรึกษาและจองทันที", "จองเสร็จใน 1 นาที รองรับทุกภาษา", "แชทสด 1:1 >"],
       ["จองเสร็จใน 1 นาที!", "ไม่รู้ภาษาเวียดนามก็ไม่ใช่ปัญหา!", "จองเลย >"],
       ["GLOBAL VIP PASS", "จองแบบส่วนตัว 1:1 สำหรับนักเดินทางทั่วโลก", "บริการผู้ช่วยส่วนตัวหลายภาษาแบบเรียลไทม์", "ALL OK"]],
  id: [["Pesan dengan Bahasa Anda", "Layanan pramutamu global tanpa kendala bahasa", "Konsultasi Gratis >"],
       ["Bisa pesan pijat untuk 2 orang besok?", "Terkonfirmasi! Dipesan dalam bahasa Anda 😊", "Tanpa Kendala Bahasa!", "Booking langsung 1 menit dalam bahasa apa pun", "Chat Langsung 1:1 >"],
       ["Selesai dalam 1 Menit!", "Tidak Bisa Bahasa Vietnam? Tak Masalah!", "Pesan Sekarang >"],
       ["GLOBAL VIP PASS", "Pemesanan Khusus 1:1 Seluruh Dunia", "Layanan pramutamu multibahasa langsung", "ALL OK"]]
};

function initHero(root) {
  if (!root) return;
  // 태국어는 띄어 쓴 마디를 한 덩어리로 묶어요 (낱말 중간에서 줄이 바뀌지 않게)
  const glue = s => s.replace(/ >$/, " >");
  const phr = s => (s = glue(s), lang !== "th" || !s.includes(" ") || s === "ALL OK" || s === "GLOBAL VIP PASS") ? s : s.split(" ").map(w => `<span class="bnr-ph">${w}</span>`).join(" ");
  const keep = s => lang === "th" ? s.replace("นักเดินทาง", '<span class="bnr-ph">นักเดินทาง</span>') : s;   // 한 낱말은 한 줄에
  const T = (HERO_TEXT[lang] || HERO_TEXT.en).map(s => s.map(x => keep(phr(x))));
  // 글 한 칸: 칸 크기는 CSS · 넘치면 아래 fit() 이 글씨를 줄여요
  const box = (cls, inner) => `<span class="bnr-box ${cls}" data-fit><span class="bnr-in">${inner}</span></span>`;
  const cta = t => `<span class="bnr-cta">${t}</span>`;
  const [a, b, c, d] = T;
  const SLIDES = [
    box("s1-text", `<span class="bnr-main">${a[0]}</span><span class="bnr-sub">${a[1]}</span>${cta(a[2])}`),
    box("s2-ask", `<span>${b[0]}</span>`) + box("s2-reply", `<span>${b[1]}</span>`) +
      box("s2-text", `<span class="bnr-main">${b[2]}</span><span class="bnr-sub">${b[3]}</span>`) + box("s2-btn", cta(b[4])),
    `<span class="bnr-bubble" aria-hidden="true"></span>` + box("s3-bubble", `<span>${c[0]}</span>`) +
      box("s3-text", `<span class="bnr-main">${c[1]}</span>`) + box("s3-btn", cta(c[2])),
    box("s4-badge", `<span>${d[0]}</span>`) + box("s4-text", `<span class="bnr-main">${d[1]}</span><span class="bnr-sub">${d[2]}</span>`) +
      box("s4-stamp", `<span>${d[3].replace(" ", "<br>")}</span>`)
  ];
  const N = SLIDES.length;
  const href = (typeof SITE !== "undefined" && SITE.kakao) || "#";
  const img = i => `images/banners/banner-slide-${i + 1}.webp?v=1`;
  root.innerHTML = `<div class="bnr-view">${SLIDES.map((h, i) =>
    `<a class="bnr-slide bnr-s${i + 1}" href="${href}" target="_blank" rel="noopener" data-chat draggable="false">
      <img alt="" width="1200" height="896" draggable="false" ${i ? `data-src="${img(i)}"` : `src="${img(i)}" fetchpriority="high"`}>${h}</a>`).join("")}</div>
    <div class="bnr-dots">${SLIDES.map((_, i) => `<button type="button" aria-label="${i + 1} / ${N}"></button>`).join("")}</div>`;

  const view = root.firstElementChild, slides = [...view.children], dots = [...root.querySelectorAll(".bnr-dots button")];
  const load = () => slides.forEach(s => { const m = s.querySelector("img[data-src]"); if (m) { m.src = m.dataset.src; m.removeAttribute("data-src"); } });
  if (document.readyState === "complete") load(); else addEventListener("load", load, { once: true });

  // ---------- 자리 잡기: 지금 장에서 몇 칸 떨어졌는지 (-1 · 0 · 1 · 2) 로 놓아서 끝없이 돌아요
  let cur = 0, rel = [];
  const relOf = i => ((i - cur + N + 1) % N) - 1;
  function place(dx = 0, move = true) {
    slides.forEach((s, i) => {
      const r = relOf(i);
      s.style.transition = move && !dx && Math.abs(r - (rel[i] ?? r)) <= 1 ? "" : "none";   // 반대편으로 건너가는 장은 소리 없이
      s.style.transform = `translateX(calc(${r * 100}% + ${dx}px))`;
      rel[i] = r;
      const on = r === 0; s.tabIndex = on ? 0 : -1; s.setAttribute("aria-hidden", !on); s.classList.toggle("on", on);
    });
    dots.forEach((d, i) => { d.classList.toggle("on", i === cur); d.setAttribute("aria-current", i === cur); });
  }
  function go(n) { load(); cur = (n + N) % N; place(); }

  // ---------- 4초 자동 넘김
  const still = matchMedia("(prefers-reduced-motion: reduce)");
  let timer = 0, hover = false, focus = false, drag = null, dragged = false;
  function arm() {
    clearTimeout(timer);
    if (still.matches || hover || focus || drag || document.hidden) return;
    timer = setTimeout(() => { if (root.clientWidth) go(cur + 1); arm(); }, HERO_SECS * 1000);
  }
  document.addEventListener("visibilitychange", arm);
  still.addEventListener && still.addEventListener("change", arm);
  root.addEventListener("pointerenter", e => { if (e.pointerType === "mouse") { hover = true; arm(); } });
  root.addEventListener("pointerleave", e => { if (e.pointerType === "mouse") { hover = false; arm(); } });
  root.addEventListener("focusin", e => { focus = e.target.matches(":focus-visible"); arm(); });
  root.addEventListener("focusout", () => { focus = false; arm(); });
  dots.forEach((d, i) => d.onclick = () => { go(i); arm(); });
  root.addEventListener("keydown", e => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (!step) return;
    e.preventDefault(); const onSlide = e.target.classList.contains("bnr-slide"); go(cur + step); if (onSlide) slides[cur].focus({ preventScroll: true }); arm();
  });

  // ---------- 밀어서 넘기기 (위아래 스크롤은 그대로: CSS touch-action: pan-y)
  view.addEventListener("pointerdown", e => {
    if (e.button || !e.isPrimary) return;
    load(); dragged = false; drag = { x: e.clientX, y: e.clientY, dx: 0, on: false, t: e.timeStamp }; arm();
  });
  view.addEventListener("pointermove", e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (!drag.on) { if (Math.abs(dx) < 8 || Math.abs(dx) < Math.abs(dy)) return; drag.on = true; dragged = true; view.setPointerCapture(e.pointerId); root.classList.add("drag"); }
    drag.dx = dx; place(dx);
  });
  const up = e => {
    if (!drag) return;
    const d = drag; drag = null; root.classList.remove("drag");
    if (d.on) {
      const far = Math.abs(d.dx) > view.clientWidth * .18 || (Math.abs(d.dx) > 30 && e.timeStamp - d.t < 300);
      if (far && e.type === "pointerup") go(cur + (d.dx < 0 ? 1 : -1)); else place();
      setTimeout(() => { dragged = false; }, 50);
    }
    arm();
  };
  view.addEventListener("pointerup", up);
  view.addEventListener("pointercancel", up);
  view.addEventListener("dragstart", e => e.preventDefault());
  // 밀고 난 뒤의 클릭은 상담을 열지 않아요 (chat.js 가 document 에서 먼저 받으므로 window 에서 막아요)
  addEventListener("click", e => { if (dragged && root.contains(e.target)) { dragged = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);

  // ---------- 글이 칸보다 크면 글씨를 조금씩 줄여요
  const boxes = [...root.querySelectorAll("[data-fit]")];
  const over = (el, inner) => inner.offsetHeight > el.clientHeight + .5 || [inner, ...inner.querySelectorAll("*")].some(n => n.clientWidth && n.scrollWidth > n.clientWidth);
  function fit() {
    if (!root.clientWidth) return;
    boxes.forEach(el => {
      const inner = el.firstElementChild;
      let k = 1; el.style.setProperty("--k", k);
      while (k > .5 && over(el, inner)) { k = Math.round((k - .04) * 100) / 100; el.style.setProperty("--k", k); }
    });
  }
  if (window.ResizeObserver) { let w = 0; new ResizeObserver(() => { if (root.clientWidth !== w) { w = root.clientWidth; fit(); } }).observe(root); }
  else addEventListener("resize", fit);
  if (document.fonts) { document.fonts.ready.then(fit); document.fonts.addEventListener && document.fonts.addEventListener("loadingdone", fit); }

  place(0, false); fit(); arm();
}

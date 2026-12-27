// 💰 정산 탭 · '업체 금액 확인' (universe139) — 방문 완료 뒤 업체가 확인한 금액을 보고 확정해요
// 요청은 DB 트리거가 만들어요(관리자 '방문 완료' · 손님 '다녀왔어요'). 여기서는 목록 · 확정 · 안내 문구 · 이력만 해요.
// 업체 연락처는 화면에 안 써요. 안내 링크는 만들 때 한 번만 보이고(원문은 DB 에 없어요) 이전 링크는 바로 못 써요.
(function () {
  "use strict";
  let SREQ = [], loadedAt = 0, NOTABLE = false, loading = null, ZST = null;   // ZST: Zalo 전체 켜짐 · 업체별 연결 상태 (universe157 버튼용 · 못 읽으면 null)
  const ST = { requested: ["업체 답 기다림", "requested"], agreed: ["맞아요 · 입력됨", "shop_ok"], amended: ["금액 입력됨", "shop_ok"], no_visit: ["업체: 방문 안 함", "cancelled"], disputed: ["의견이 달라요", "cancelled"], confirmed: ["확정", "settled"], void: ["접음", "cancelled"] };
  const FL = { zero: "0원", far: "예상 금액과 크게 달라요", lower_fixed: "가격표보다 낮아요", cust_not_visited: "손님: 가지 못했어요", shop_no_visit: "업체: 방문 안 함", cust_visited: "손님: 다녀왔어요", cust_diff: "손님이 다른 금액이라고 답했어요" };
  const SRC = { menu: "가격표", admin: "관리자 확인", ref: "참고 가격" };
  const NT = { pending: "안내 보내는 중", sent: "Zalo 로 보냄", no_zalo: "직접 안내 필요", failed: "Zalo 실패 · 직접 안내 필요", manual: "직접 안내" };
  const SITE = "https://www.uncleday.com";
  const PAYST = { asked: "입금 안내함", shop_paid: "업체가 입금했다고 알렸어요" };
  const payOpen = r => r.state === "confirmed" && (r.pay_state === "asked" || r.pay_state === "shop_paid") && (!bk(r.booking_id) || bk(r.booking_id).status !== "settled");
  const days = t => t ? Math.max(0, Math.floor((Date.now() - new Date(t).getTime()) / 864e5)) : 0;
  const custChip = r => r.cust_state === "ok" ? `<span class="st settled" style="margin-right:4px">손님: 맞아요</span>` : r.cust_state === "diff" ? `<span class="st cancelled" style="margin-right:4px">손님: ${r.cust_amount != null ? vnd(r.cust_amount) : "다른 금액"} 라고 답함</span>` : r.cust_state === "pending" ? `<span class="st requested" style="margin-right:4px">손님 확인 중</span>` : "";
  const open = r => r.state !== "confirmed" && r.state !== "void";
  const bk = id => (typeof BOOKINGS !== "undefined" && BOOKINGS.find(b => b.id === id)) || (typeof TEST_BK !== "undefined" && TEST_BK.find(b => b.id === id)) || null;
  window.sreqLoad = () => load();
  window.sreqPayList = () => SREQ.filter(payOpen);
  window.sreqOpenList = () => SREQ.filter(open);   // admin-lsettle.js: 열려 있는 금액 요청 (universe160)
  window.sreqPend = id => SREQ.find(r => r.booking_id === id && open(r)) || null;

  async function load(force) {
    if (!force && Date.now() - loadedAt < 15000) return;
    if (loading) return loading;
    loading = (async () => {
      const r = await sb.from("booking_settle_req").select("*").order("requested_at", { ascending: false }).limit(800);
      if (r.error) { NOTABLE = /42P01|PGRST205|does not exist|schema cache/i.test((r.error.code || "") + (r.error.message || "")); SREQ = []; }
      else { NOTABLE = false; SREQ = r.data || []; }
      try {   // 업체 Zalo 연결 상태 (읽기만 · 연락처 칸은 안 읽어요)
        const [cf, zr] = await Promise.all([sb.from("settings").select("value").eq("key", "zalo_cfg").maybeSingle(), sb.from("shop_zalo").select("shop_id,notify_on,active")]);
        ZST = cf.error || zr.error ? null : { on: !!(cf.data && cf.data.value && cf.data.value.enabled), rows: zr.data || [] };
      } catch (e) { ZST = null; }
      loadedAt = Date.now();
    })();
    try { await loading; } finally { loading = null; }
  }

  // 금액 · 메모 입력 창 (확정 · 고쳐서 확정)
  function ask(title, desc, amount, withNote) {
    return new Promise(res => {
      const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 75;
      d.innerHTML = `<div class="modal"><h2>${esc(title)}</h2>${desc ? `<p class="hint" style="font-size:13.5px">${desc}</p>` : ""}
        <label class="hint" style="display:block;margin-top:8px">확정할 금액 (₫)<input id="sqAmt" inputmode="numeric" autocomplete="off" style="width:100%;font-size:18px;padding:10px;margin-top:4px" value="${amount != null ? Number(amount).toLocaleString("en-US") : ""}"></label>
        ${withNote ? `<label class="hint" style="display:block;margin-top:8px">메모 (선택)<textarea id="sqNote" maxlength="300" style="width:100%;margin-top:4px;min-height:56px"></textarea></label>` : ""}
        <div class="btns"><button class="btn" data-no>취소</button><button class="btn main" data-yes>확정</button></div></div>`;
      document.body.appendChild(d);
      const a = d.querySelector("#sqAmt"); a.oninput = () => { const n = a.value.replace(/[^0-9]/g, ""); a.value = n === "" ? "" : Number(n).toLocaleString("en-US"); };
      const done = v => { d.remove(); res(v); };
      d.querySelector("[data-no]").onclick = () => done(null);
      d.querySelector("[data-yes]").onclick = () => { const n = a.value.replace(/[^0-9]/g, ""); if (n === "") { toast("금액을 입력해 주세요"); return; } done({ amount: Number(n), note: d.querySelector("#sqNote") ? d.querySelector("#sqNote").value : "" }); };
      setTimeout(() => a.focus(), 30);
    });
  }

  // 업체에 직접 보낼 안내 문구 (베트남어 + 한국어 · 손님 연락처 없음 · 시간 약속 없음)
  function msg(r, b, token, again) {
    const d = b && b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-";
    const link = `${SITE}/settle.html#${token}`;
    const nm = b ? (b.menu_name || "-") : "-";
    const exp = r.expected_amount && r.expected_src === "menu" ? `\n💵 Giá theo bảng giá: ${Number(r.expected_amount).toLocaleString("en-US")} ₫` : "";
    return `[Uncle Day] ${again ? "🔁 Vui lòng kiểm tra lại số tiền (bản trước có thể bị nhập nhầm) · " : "💰 Xác nhận số tiền · "}${b ? b.code : ""}\n📅 ${d} lúc ${b && b.visit_time || "-"}\n💆 ${nm}\n👥 Số người: ${b ? b.people : "-"}${exp}\n👉 Vui lòng bấm link để xác nhận số tiền khách đã thanh toán (hoặc báo khách không đến):\n${link}\n—\n[엉클데이] ${again ? "먼저 입력하신 금액을 한 번 더 확인해 주세요. 위 새 링크에서 다시 입력해 주세요." : "방문하신 손님의 결제 금액을 위 링크에서 확인해 주세요."}`;
  }
  // 금액 미입력 재알림 문구 (업체에 직접 보낼 때 · 베트남어 + 한국어 · 손님 연락처 없음 · 압박 · 시간 약속 없음)
  function remindMsg(r, b, token) {
    const d = b && b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-";
    const exp = r.expected_amount && r.expected_src === "menu" ? `\n💵 Giá theo bảng giá: ${Number(r.expected_amount).toLocaleString("en-US")} ₫` : "";
    return `[Uncle Day] 🔔 Nhắc nhẹ: xác nhận số tiền khách thanh toán · ${b ? b.code : ""}\n📅 ${d} lúc ${b && b.visit_time || "-"}\n💆 ${b ? (b.menu_name || "-") : "-"}\n👥 Số người: ${b ? b.people : "-"}${exp}\n👉 Khi thuận tiện, vui lòng bấm link để nhập số tiền khách đã thanh toán (hoặc báo khách không đến). Link này thay cho link trước:\n${SITE}/settle.html#${token}\n—\n[엉클데이] 편하실 때 위 링크에서 손님이 낸 금액을 입력해 주세요. 이 링크가 앞의 링크를 대신해요.`;
  }
  // 금액 미입력 줄: 방문 완료 뒤 업체가 아직 금액을 안 넣은 요청 (universe155 · 칸이 없으면 횟수는 0 으로 봐요)
  const unfilled = r => r.state === "requested" && r.shop_amount == null && (!bk(r.booking_id) || bk(r.booking_id).status === "visited");
  // 'N일째'는 요청이 만들어진 날(방문 완료)부터 세요. 직접 안내 문구를 만들어도(notified_at 이 안 바뀌어요 · universe158) 구역에서 안 사라져요.
  const baseAt = r => r.requested_at || r.notified_at;
  const unfRows = () => SREQ.filter(r => unfilled(r) && (days(baseAt(r)) >= 1 || (r.sr_count || 0) > 0 || r.sr_manual || r.sr_link_at)).sort((a, b) => (baseAt(a) || "").localeCompare(baseAt(b) || ""));
  // 방금 다른 관리자가 링크를 만들었으면 알려 줘요 (새로 만들면 앞 링크는 못 쓰게 돼요)
  const linkWarn = r => { const t = r && r.sr_link_at ? Date.now() - new Date(r.sr_link_at).getTime() : null; return t != null && t >= 0 && t < 30 * 60000 ? `⚠ ${Math.max(1, Math.round(t / 60000))}분 전에 ${r.sr_link_by ? r.sr_link_by + " 님이" : "다른 관리자가"} 링크를 만들었어요. 새로 만들면 앞 링크는 못 써요. ` : ""; };
  const isTestBk = id => typeof TEST_BK !== "undefined" && TEST_BK.some(b => b.id === id);
  // 이 건을 Zalo 로 바로 보낼 수 있는지 (안 되면 왜 안 되는지 한 줄 · 서버가 한 번 더 확인해요)
  function zalo(r) {
    if (isTestBk(r.booking_id)) return { can: false, why: "테스트 예약이라 Zalo 로 보내지 않아요" };
    if (!ZST) return { can: false, why: "Zalo 연결 상태를 읽지 못했어요" };
    if (!ZST.on) return { can: false, why: "Zalo 기능이 전체 꺼져 있어요" };
    const rows = ZST.rows.filter(z => z.shop_id === r.shop_id && z.active);
    if (!rows.length) return { can: false, why: "이 업체는 Zalo가 연결되지 않았어요" };
    if (!rows.some(z => z.notify_on)) return { can: false, why: "이 업체는 Zalo 알림이 꺼져 있어요" };
    return { can: true };
  }
  const vnHour = () => Number(new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", hour12: false })) % 24;
  function unfRow(r) {
    const b = bk(r.booking_id), nm = b ? shopName(b) : (typeof shopById === "function" && shopById(r.shop_id) ? shopById(r.shop_id).name.ko : r.shop_id || "-");
    const n = days(baseAt(r)), c = r.sr_count || 0, last = r.sr_last_at || r.notified_at, zl = zalo(r);
    const nowAt = Math.max(r.sr_now_at ? new Date(r.sr_now_at).getTime() : 0, r.sr_link_at ? new Date(r.sr_link_at).getTime() : 0), nowN = r.sr_now_n || 0, calm = nowAt && Date.now() < nowAt + 864e5;
    return `<div class="each-row" style="grid-template-columns:1fr"><div class="each-main"><b>${esc(nm)}</b>${typeof cgTagS === "function" ? cgTagS(r.shop_id) : ""} <span class="hint">${esc(b ? b.code || "" : "")}</span> <span class="st requested">금액 미입력 ${n}일째</span>${r.sr_manual ? ` <span class="st cancelled">직접 연락 필요</span>` : ""}
      <small style="display:block">${b ? esc(b.visit_date || "") + " 방문 · " : ""}업체 재알림 ${c}/2번 · 마지막 알림 ${last ? esc(dt(last)) : "-"}${r.sr_final_at ? " · 업체 재알림 끝 (슬랙으로 알림)" : ""}</small>
      ${nowN || r.sr_link_at ? `<small style="display:block">${nowN ? `📨 Zalo 직접 보냄 ${esc(dt(r.sr_now_at))} · 총 ${nowN}번` : ""}${nowN && r.sr_link_at ? " · " : ""}${r.sr_link_at ? `📋 직접 안내 문구 ${esc(dt(r.sr_link_at))}${r.sr_link_by ? " · " + esc(r.sr_link_by) : ""}` : ""}${calm ? " · 24시간 동안은 자동 재알림이 쉬어요" : ""}</small>` : ""}
      ${zl.can ? "" : `<small class="hint" style="display:block">${esc(zl.why)} · 문구를 복사해 직접 보내 주세요</small>`}</div>
      <div class="each-act" style="flex-wrap:wrap">${zl.can ? `<button class="btn sm main" data-sq-znow="${r.id}">📨 Zalo로 지금 보내기</button><button class="btn sm" data-sq-rmd="${r.id}">📋 문구 복사</button>` : `<button class="btn sm main" data-sq-rmd="${r.id}">📋 업체에 직접 알리기</button>`}${b ? `<button class="btn sm" data-sq-open="${r.booking_id}">예약 보기</button>` : ""}<button class="btn sm" data-sq-hist="${r.id}">🕘 이력</button></div></div>`;
  }
  async function makeRemind(r) {
    const x = await sb.rpc("settle_link", { p_booking: r.booking_id });
    if (x.error) { toast("링크를 만들지 못했어요 (" + x.error.message + ")", 5000); return; }
    await load(true); showMsg(remindMsg(r, bk(r.booking_id), x.data.token), x.data.token); mount();
  }

  // 수수료 입금 안내 문구 (베트남어 + 한국어 · 계좌는 링크 화면에서 · 손님 연락처 없음 · 시간 약속 없음)
  function payMsg(r, b, token) {
    const d = b && b.visit_date ? b.visit_date.split("-").reverse().join("/") : "-", f = n => Number(n || 0).toLocaleString("en-US") + " ₫";
    const com = b && b.commission != null ? b.commission : null;
    return `[Uncle Day] 💳 Hoa hồng cần chuyển khoản · ${b ? b.code : ""}\n📅 ${d}${r.final_amount != null ? `\n💵 Số tiền khách thanh toán: ${f(r.final_amount)}` : ""}${com != null ? `\n🧾 Hoa hồng: ${f(com)}` : ""}\n👉 Vui lòng bấm link để xem thông tin chuyển khoản, sau khi chuyển hãy bấm "Đã chuyển khoản":\n${SITE}/settle.html#${token}\n—\n[엉클데이] 위 링크에서 입금 계좌를 확인하고, 입금한 뒤 '입금했어요'를 눌러 주세요.`;
  }
  function showMsg(text, token) {
    const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 75;
    d.innerHTML = `<div class="modal" style="width:min(560px,calc(100% - 32px))"><h2>📋 정산 금액 안내 문구</h2>
      <p class="hint" style="font-size:13.5px">링크는 지금 한 번만 보여요. 이전에 보낸 링크는 이제 못 써요. 복사해서 업체에 보내 주세요 (자동 발송 아님).</p>
      <pre style="white-space:pre-wrap;word-break:break-word;background:#faf6ee;border:1px solid #eadfcb;border-radius:10px;padding:10px;font-size:13.5px;max-height:46vh;overflow:auto">${esc(text)}</pre>
      <div class="btns"><button class="btn" data-no>닫기</button><button class="btn main" data-cp>📋 문구 복사</button></div></div>`;
    document.body.appendChild(d);
    d.querySelector("[data-no]").onclick = () => d.remove();
    d.querySelector("[data-cp]").onclick = () => copy(text, "복사했어요 · 업체에 붙여넣어 보내 주세요");
    copy(text, "복사했어요 · 업체에 붙여넣어 보내 주세요");
  }
  async function makeLink(r) {
    const x = await sb.rpc("settle_link", { p_booking: r.booking_id });
    if (x.error) { toast("링크를 만들지 못했어요 (" + x.error.message + ")", 5000); return; }
    await load(true); showMsg(r.state === "confirmed" ? payMsg(r, bk(r.booking_id), x.data.token) : msg(r, bk(r.booking_id), x.data.token), x.data.token); mount();
  }
  // 업체가 입력한 금액이 이상할 때: 입력을 비우고 다시 확인 요청 (Zalo 연결 업체는 Zalo 로 바로 · 아니면 새 링크 문구를 복사해 직접)
  async function reask(r) {
    const x = await sb.rpc("settle_reask", { p_booking: r.booking_id, p_note: null });
    if (x.error) { toast(/settle_reask/.test(x.error.message) ? "DB 에 universe149 를 아직 실행하지 않았어요" : "다시 확인 요청을 하지 못했어요 (" + x.error.message + ")", 6000); return; }
    if (x.data && x.data.zalo) { await load(true); mount(); toast("업체에 Zalo 로 다시 확인을 보냈어요 · 줄의 안내 상태에서 결과를 볼 수 있어요", 6000); return; }
    const l = await sb.rpc("settle_link", { p_booking: r.booking_id });
    if (l.error) { await load(true); mount(); toast("요청은 비웠지만 링크를 만들지 못했어요 · '안내 문구 · 링크 다시 만들기'를 눌러 주세요 (" + l.error.message + ")", 7000); return; }
    await load(true); const r2 = SREQ.find(q => q.id === r.id) || r; showMsg(msg(r2, bk(r2.booking_id), l.data.token, true), l.data.token); mount();
  }
  async function payOk(r) {
    const x = await sb.rpc("settle_one", { p_booking: r.booking_id, p_memo: null });
    if (x.error) { toast("입금 확인을 하지 못했어요 (" + x.error.message + ")", 5000); return; }
    toast("입금 확인했어요 ✅ 정산 완료로 바뀌었어요");
    await Promise.all([load(true), typeof loadBookings === "function" ? loadBookings() : 0]);
    if (typeof drawSettle === "function") drawSettle(); else mount();
  }
  function payRow(r) {
    const b = bk(r.booking_id), nm = b ? shopName(b) : (typeof shopById === "function" && shopById(r.shop_id) ? shopById(r.shop_id).name.ko : r.shop_id || "-");
    const com = b && b.commission != null ? vnd(b.commission) : "-", n = days(r.pay_asked_at), late = r.pay_state === "asked" && n >= 7;
    return `<div class="each-row" style="grid-template-columns:1fr"><div class="each-main"><b>${esc(nm)}</b>${typeof cgTagS === "function" ? cgTagS(r.shop_id) : ""} <span class="hint">${esc(b ? b.code || "" : "")}</span> <span class="st ${r.pay_state === "shop_paid" ? "shop_ok" : "requested"}">${PAYST[r.pay_state]}</span>
      <small style="display:block">수수료 <b>${com}</b> · 손님 결제 ${r.final_amount != null ? vnd(r.final_amount) : "-"} · ${r.pay_state === "shop_paid" ? "업체가 알린 날 " + esc(dt(r.shop_paid_at)) : "안내한 지 " + n + "일"}${late ? ` · <span class="err-text">아직 입금 확인이 없어요</span>` : ""}</small></div>
      <div class="each-act" style="flex-wrap:wrap"><button class="btn sm main" data-sq-paid="${r.id}">💳 입금 확인</button><button class="btn sm" data-sq-plink="${r.id}">📋 입금 안내 문구</button>${b ? `<button class="btn sm" data-sq-open="${r.booking_id}">예약 보기</button>` : ""}</div></div>`;
  }
  async function confirmReq(r, amount, note) {
    const x = await sb.rpc("settle_confirm", { p_req: r.id, p_amount: amount, p_note: note || null });
    if (x.error) { toast("확정하지 못했어요 (" + x.error.message + ")", 5000); return; }
    toast("금액을 확정했어요 ✅ 정산에 들어갈 수 있어요");
    await Promise.all([load(true), typeof loadBookings === "function" ? loadBookings() : 0]);
    if (typeof drawSettle === "function") drawSettle(); else mount();
  }
  async function history(r) {
    const h = await sb.from("booking_settle_hist").select("*").eq("req_id", r.id).order("id");
    const A = { created: "요청 만듦", shop_amount: "업체 금액", no_visit: "업체: 방문 안 함", confirmed: "관리자 확정", void: "접음", link_made: "안내 링크 만듦", reask: "업체에 다시 확인 요청", notified: "Zalo 보냄", notify_failed: "Zalo 실패", expected: "예상 금액 바뀜", remind_sent: "금액 재알림 Zalo 보냄", remind_failed: "금액 재알림 Zalo 실패", remind_manual: "Zalo 없음 · 직접 연락 필요", remind_zalo_now: "관리자가 Zalo 로 직접 보냄", remind_final: "재알림 끝 · 직접 연락 필요" };
    const rows = (h.data || []).map(x => `<tr><td>${esc(dt(x.at))}</td><td>${esc(x.actor)}</td><td>${esc(A[x.action] || x.action)}</td><td class="num">${x.old_amount != null ? vnd(x.old_amount) : ""}${x.old_amount != null && x.new_amount != null ? " → " : ""}${x.new_amount != null ? vnd(x.new_amount) : ""}</td></tr>`).join("");
    const d = document.createElement("div"); d.className = "overlay center"; d.style.zIndex = 75;
    d.innerHTML = `<div class="modal" style="width:min(640px,calc(100% - 32px))"><h2>🕘 금액 이력 · ${esc((bk(r.booking_id) || {}).code || "")}</h2>
      <div class="tscroll"><table class="t"><thead><tr><th>시각</th><th>누가</th><th>내용</th><th class="num">금액</th></tr></thead><tbody>${rows || `<tr><td colspan="4" class="hint">기록이 없어요</td></tr>`}</tbody></table></div>
      ${r.shop_reason ? `<p class="hint">업체가 고른 이유: ${esc({ discount: "할인 · 이벤트", menu_changed: "메뉴 바뀜", extra: "추가 서비스", other: "그 밖" }[r.shop_reason] || r.shop_reason)}${r.shop_note ? " · " + esc(r.shop_note) : ""}</p>` : ""}
      <div class="btns"><button class="btn main" data-no>닫기</button></div></div>`;
    document.body.appendChild(d); d.querySelector("[data-no]").onclick = () => d.remove();
  }

  const prio = r => ({ disputed: 0, no_visit: 1, amended: 2, agreed: 3, requested: 4 }[r.state] ?? 9) - (r.flags && r.flags.length ? 0.5 : 0);
  function rowHtml(r) {
    const b = bk(r.booking_id), s = ST[r.state] || [r.state, "requested"];
    const flags = (r.flags || []).map(f => `<span class="st cancelled" style="margin-right:4px">${esc(FL[f] || f)}</span>`).join("");
    const nm = b ? shopName(b) : (typeof shopById === "function" && shopById(r.shop_id) ? shopById(r.shop_id).name.ko : r.shop_id || "-");
    const exp = r.expected_amount != null ? `${vnd(r.expected_amount)} <small class="hint">${SRC[r.expected_src] || ""}</small>` : `<span class="hint">예상 금액 없음</span>`;
    const got = r.shop_amount != null ? `<b>${vnd(r.shop_amount)}</b>` : r.state === "requested" ? `<span class="hint">답 기다림</span>` : `<span class="hint">-</span>`;
    const canOk = r.state === "agreed" || r.state === "amended";
    const btns = [
      canOk ? `<button class="btn sm main" data-sq-ok="${r.id}">✅ ${vnd(r.shop_amount)} 확정</button><button class="btn sm" data-sq-fix="${r.id}">고쳐서 확정</button>` : `<button class="btn sm" data-sq-fix="${r.id}">금액 직접 넣어 확정</button>`,
      (r.shop_amount != null && r.state !== "confirmed") ? `<button class="btn sm" data-sq-reask="${r.id}">🔁 업체에 다시 확인 요청</button>` : "",
      `<button class="btn sm" data-sq-link="${r.id}">📋 안내 문구 · 링크 다시 만들기</button>`,
      b ? `<button class="btn sm" data-sq-open="${r.booking_id}">예약 보기</button>` : "",
      `<button class="btn sm" data-sq-hist="${r.id}">🕘 이력</button>`,
      (r.state === "no_visit" || r.state === "disputed" || r.state === "requested") ? `<button class="btn sm danger" data-sq-void="${r.id}">접기</button>` : "",
    ].join(" ");
    return `<div class="each-row" style="grid-template-columns:1fr"><div class="each-main"><b>${esc(nm)}</b>${typeof cgTagS === "function" ? cgTagS(r.shop_id) : ""} <span class="hint">${esc(b ? b.code || "" : "")}</span> <span class="st ${s[1]}">${s[0]}</span>
      <small style="display:block">${b ? esc(b.visit_date || "") + " 방문 · " + esc(b.menu_name || "") + " · " + (+b.people || 1) + "명 · " : ""}예상 ${exp} · 업체 입력 ${got} · <span class="${r.notify_state === "no_zalo" || r.notify_state === "failed" ? "err-text" : "hint"}">${NT[r.notify_state] || ""}</span></small>
      ${flags || custChip(r) ? `<div style="margin-top:4px">${custChip(r)}${flags}</div>` : ""}</div><div class="each-act" style="flex-wrap:wrap">${btns}</div></div>`;
  }

  async function mount() {
    const tab = document.getElementById("tab-settle"); if (!tab) return;
    let box = document.getElementById("sreqBox");
    if (!box) { box = document.createElement("div"); box.id = "sreqBox"; tab.insertBefore(box, tab.firstChild); }
    box.innerHTML = `<h2 class="sec">📝 업체 금액 확인 <small>방문 완료 뒤 업체가 확인한 금액을 확정해야 정산에 들어가요</small></h2><p class="hint">불러오는 중…</p>`;
    try { await load(); } catch (e) { SREQ = []; }
    if (!document.body.contains(box)) return;
    if (NOTABLE) { box.innerHTML = `<h2 class="sec">📝 업체 금액 확인</h2><p class="hint">DB 에 universe139 를 아직 실행하지 않았어요. 실행하면 이 자리에 확인할 건이 보여요.</p>`; return; }
    const openR = SREQ.filter(r => open(r) && !(bk(r.booking_id) === null && false)).sort((a, b) => prio(a) - prio(b) || (a.requested_at || "").localeCompare(b.requested_at || ""));
    const payR = SREQ.filter(payOpen).sort((a, b) => (a.pay_asked_at || "").localeCompare(b.pay_asked_at || ""));
    const doneN = SREQ.filter(r => r.state === "confirmed").length, unf = unfRows();
    box.innerHTML = `${unf.length ? `<h2 class="sec">⏰ 금액 미입력 <small>${unf.length}건 · 업체가 손님이 낸 금액을 아직 입력하지 않았어요 (Zalo 재알림은 1일 · 3일 뒤 · 최대 2번)</small></h2><div class="each-list">${unf.map(unfRow).join("")}</div>` : ""}
      <h2 class="sec"${unf.length ? ` style="margin-top:18px"` : ""}>📝 업체 금액 확인 <small>${openR.length ? `확인할 건 ${openR.length}건` : "확인할 건이 없어요"}${doneN ? ` · 확정 ${doneN}건` : ""}</small></h2>
      ${openR.length ? `<div class="each-list">${openR.map(rowHtml).join("")}</div>` : `<div class="todo"><div class="empty">방문 완료 뒤 금액을 기다리는 건이 없어요.</div></div>`}
      ${payR.length ? `<h2 class="sec" style="margin-top:18px">💳 수수료 입금 대기 <small>${payR.length}건 · 은행에서 입금을 확인한 뒤 [입금 확인]을 눌러요</small></h2><div class="each-list">${payR.map(payRow).join("")}</div>` : ""}
      <p class="hint" style="margin:8px 0 18px">관리자가 '방문 완료'를 누르거나 손님이 '다녀왔어요'를 누르면 요청이 만들어져요. Zalo 가 연결된 업체에는 자동으로 안내가 가고, 아닌 업체는 [📋 안내 문구]를 복사해 직접 보내 주세요. 확정하지 않은 건은 정산서 · 건별 정산에 들어가지 않아요.</p>`;
    const by = id => SREQ.find(r => r.id === id);
    const on = (sel, fn) => box.querySelectorAll(sel).forEach(x => x.onclick = () => fn(x));
    on("[data-sq-ok]", x => { const r = by(x.dataset.sqOk); if (!r) return; const hi = (r.flags || []).length;
      const go = () => confirmReq(r, null, ""); hi ? confirmBox(`이상 신호가 있어요 (${(r.flags || []).map(f => FL[f] || f).join(" · ")}). 그래도 ${vnd(r.shop_amount)} 로 확정할까요?`, go, "업체와 통화로 확인한 뒤 확정하세요. 고치려면 '고쳐서 확정'을 눌러요.", "확정", false) : go(); });
    on("[data-sq-fix]", async x => { const r = by(x.dataset.sqFix); if (!r) return; const v = await ask("금액을 확정해요", "업체와 확인한 실제 결제 금액을 넣어 주세요. 이 금액이 정산에 들어가요.", r.shop_amount != null ? r.shop_amount : r.expected_amount, true); if (v) confirmReq(r, v.amount, v.note); });
    on("[data-sq-reask]", x => { const r = by(x.dataset.sqReask); if (r) confirmBox("업체에 다시 확인을 요청할까요?", () => reask(r), "업체가 입력한 금액을 비우고 새 링크로 다시 받아요 (이전 금액은 이력에 남아요 · 이전 링크는 못 쓰게 돼요). Zalo 가 연결된 업체는 Zalo 로 바로 가고, 아니면 복사할 문구가 나와요.", "다시 확인 요청", false); });
    on("[data-sq-link]", x => { const r = by(x.dataset.sqLink); if (r) confirmBox("안내 링크를 새로 만들까요?", () => makeLink(r), linkWarn(r) + "이전에 보낸 링크는 바로 못 쓰게 돼요. 새 링크가 들어간 문구가 복사돼요.", "만들기", false); });
    on("[data-sq-paid]", x => { const r = by(x.dataset.sqPaid); if (r) confirmBox("입금을 확인했나요?", () => payOk(r), "은행 거래 내역에서 수수료가 들어온 것을 확인한 뒤 눌러요. 이 예약이 '정산 완료'로 바뀌어요.", "입금 확인", false); });
    on("[data-sq-plink]", x => { const r = by(x.dataset.sqPlink); if (r) confirmBox("입금 안내 링크를 새로 만들까요?", () => makeLink(r), "이전에 보낸 링크는 바로 못 쓰게 돼요. 새 링크가 들어간 문구가 복사돼요.", "만들기", false); });
    on("[data-sq-rmd]", x => { const r = by(x.dataset.sqRmd); if (r) confirmBox("업체에 보낼 안내 문구를 만들까요?", () => makeRemind(r), linkWarn(r) + "새 링크가 들어간 문구가 복사돼요 (자동 발송 아님 · 이전에 보낸 링크는 바로 못 쓰게 돼요). 재알림 횟수와 일정은 그대로예요. 만든 뒤 24시간은 자동 재알림이 쉬어요.", "만들기", false); });
    on("[data-sq-znow]", x => { const r = by(x.dataset.sqZnow); if (!r) return; const night = vnHour() >= 21 || vnHour() < 8;
      confirmBox(night ? "지금은 베트남 밤 시간이에요. 그래도 보낼까요?" : "업체 Zalo 로 지금 보낼까요?", async () => {
        x.disabled = true;
        const e = await sb.rpc("settle_remind_now", { p_booking: r.booking_id });
        const RS = { no_req: "금액 확인 요청이 없어요", closed: "이미 입력됐거나 닫힌 건이에요", test: "테스트 예약이라 보내지 않았어요", disabled: "Zalo 기능이 전체 꺼져 있어요", no_zalo: "이 업체는 Zalo가 연결되지 않았어요", notify_off: "이 업체는 Zalo 알림이 꺼져 있어요", no_fn: "Zalo 발송 설정이 비어 있어요", recent: "방금 보냈어요. 잠시 뒤에 다시 눌러 주세요" };
        if (e.error) { toast(/settle_remind_now|schema cache|PGRST202|42883/.test((e.error.code || "") + (e.error.message || "")) ? "DB 에 universe157 을 아직 실행하지 않았어요" : "보내지 못했어요 (" + e.error.message + ")", 5000); x.disabled = false; return; }
        if (!e.data || !e.data.ok) { toast(RS[e.data && e.data.reason] || "보내지 못했어요", 5000); x.disabled = false; return; }
        toast("Zalo 로 보냈어요 · 결과는 🕘 이력에서 확인해요", 4500);
        await load(true); mount();
      }, night ? "업체가 늦게 볼 수 있어요. 새 링크가 들어간 문구가 가고 이전 링크는 못 쓰게 돼요. 자동 재알림은 24시간 쉬어요." : "새 링크가 들어간 문구가 가고 이전 링크는 못 쓰게 돼요. 자동 재알림 횟수는 그대로이고 24시간은 쉬어요.", "보내기", false); });
    on("[data-sq-open]", x => openBooking(x.dataset.sqOpen));
    on("[data-sq-hist]", x => { const r = by(x.dataset.sqHist); if (r) history(r); });
    on("[data-sq-void]", x => { const r = by(x.dataset.sqVoid); if (r) confirmBox("이 요청을 접을까요?", async () => { const e = await sb.rpc("settle_void", { p_req: r.id, p_note: null }); if (e.error) { toast("접지 못했어요 (" + e.error.message + ")", 5000); return; } await load(true); mount(); toast("접었어요 · 예약 상태는 예약관리에서 따로 바꿔 주세요"); }, "방문하지 않은 건 등을 정산 확인에서 빼요. 예약 상태(노쇼 · 취소)는 바뀌지 않아요.", "접기", false); });
    // 건별 정산 줄: 확인이 안 끝난 예약은 입금 확인 대신 상태를 보여 줘요
    tab.querySelectorAll(".each-row").forEach(row => {
      const btn = row.querySelector("[data-ebk],[data-eok],[data-ecopy]"); if (!btn) return;
      const id = btn.dataset.ebk || btn.dataset.eok || btn.dataset.ecopy, r = window.sreqPend(id); if (!r) return;
      const act = row.querySelector(".each-act"); if (act) act.innerHTML = `<span class="st requested">금액 확인 대기</span> <small class="hint">위 '업체 금액 확인'에서 확정해 주세요</small>`;
    });
  }
  window.sreqMount = mount;
  window.sreqLoad = load;
})();

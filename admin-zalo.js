/* 💬 업체 Zalo 예약 알림 (관리자 → 업체 편집 → 계약 칸 아래)
   · 관리자(full)만 보여요 (현장 영업 계정에는 칸 자체가 없고, DB 함수도 관리자만 받아 줘요)
   · 업체가 Zalo 봇에 연결 코드를 보내면 연결 → '알림 보내기'를 켠 업체만 새 예약 · 변경 · 확정 · 취소 알림을 받아요 (기본 꺼짐)
   · 연락처 · 토큰 · 코드는 이 파일에 없고, 연결 코드는 만들 때 한 번만 화면에 보여요 (DB 에는 해시만)
   · 전체 켜고 끄기는 settings.zalo_cfg.enabled (SQL) · 설명은 supabase/functions/zalo-webhook/README.md */
(() => {
  const TYPE = { new: "새 예약", time: "시간 변경", confirmed: "확정", cancelled: "취소", remind15: "다시 알림", test: "테스트" };
  const fdt = ts => new Date(ts).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const copy = async (txt, label) => { try { await navigator.clipboard.writeText(txt); toast(label + " 복사했어요"); } catch (e) { toast("복사하지 못했어요"); } };
  const guide = (code, link) => `Xin chào! Để nhận thông báo đặt lịch từ Uncle Day qua Zalo, vui lòng gửi mã này cho bot Uncle Day${link ? " (" + link + ")" : ""}:\n${code}\n(Mã dùng 1 lần, hết hạn sau 7 ngày. Muốn ngừng nhận thông báo, nhắn HUY.)`;

  window.drawZaloBox = async function (shopId, isNew) {
    const el = document.getElementById("zaloBox"); if (!el) return;
    if (typeof IS_FIELD === "function" && IS_FIELD()) { el.innerHTML = ""; return; }
    if (isNew) { el.innerHTML = `<p class="hint">업체를 먼저 저장하면 Zalo 알림을 연결할 수 있어요.</p>`; return; }
    const st = await sb.rpc("zalo_status", { p_shop: shopId });
    if (st.error) { el.innerHTML = `<p class="hint">Zalo 알림을 쓰려면 Supabase SQL 편집기에서 <b>supabase/universe132.sql</b> 을 한 번 실행해 주세요.</p>`; return; }
    const S = st.data || {}, links = S.links || [], on = links.some(l => l.notify_on && l.active), linked = links.length > 0;
    const rec = await sb.rpc("zalo_recent", { p_shop: shopId, p_n: 5 });
    const logs = rec.error ? [] : rec.data || [];
    const bots = (S.bots || []).map(b => `봇 ${b.slot} · 연결 ${b.users}/${S.bot_user_limit} · 이번 달 ${b.month_sent}/${S.monthly_limit}통${b.has_link ? "" : " · 봇 링크 없음"}`).join("<br>");
    el.innerHTML = `
      <div class="zl-row">${S.enabled ? `<span class="badge ok">전체 기능 켜짐</span>` : `<span class="badge">전체 기능 꺼짐</span> <small class="hint">(꺼져 있는 동안은 아무것도 보내지 않아요)</small>`}</div>
      <div class="zl-row" id="zlState">${linked ? links.map(l => `✅ 연결됨 · 봇 ${l.bot_slot} · ${fdt(l.linked_at)}${l.active ? "" : ` <span class="badge" style="background:#fee;color:#b00">연속 실패로 꺼짐</span>`}`).join("<br>") : `<span class="hint">아직 연결되지 않았어요</span>`}</div>
      <label style="display:flex;gap:10px;align-items:flex-start;margin:8px 0;min-height:44px;font-weight:700;cursor:pointer"><input type="checkbox" id="zlOn" style="width:22px;height:22px;flex:none;margin:2px 0 0" ${on ? "checked" : ""} ${linked ? "" : "disabled"}><span>이 업체에 Zalo 알림 보내기 <small class="hint">(기본 꺼짐 · 새 예약 · 시간 변경 · 확정 · 취소)</small></span></label>
      <div class="btn-row">
        <button type="button" class="btn sm" id="zlCode">🔗 연결 코드 만들기</button>
        <button type="button" class="btn sm" id="zlTest" ${linked ? "" : "disabled"}>📨 테스트 알림 보내기</button>
        <button type="button" class="btn sm danger" id="zlUnlink" ${linked ? "" : "disabled"}>연결 해제</button>
      </div>
      <div id="zlOut"></div>
      ${logs.length ? `<div class="hint" style="margin-top:6px">최근: ${logs.map(l => `${fdt(l.at)} ${TYPE[l.type] || l.type} ${l.ok ? "✓" : "✗"}`).join(" · ")}</div>` : ""}
      <div class="hint" style="margin-top:6px">${bots}</div>
      <div class="hint">테스트 알림도 이번 달 보낸 수에 들어가요 · 보내는 글에는 손님 연락처가 없어요</div>`;
    const out = document.getElementById("zlOut");
    document.getElementById("zlOn").onchange = async e => {
      const r = await sb.rpc("zalo_set_notify", { p_shop: shopId, p_on: e.target.checked });
      if (r.error) { toast("저장하지 못했어요"); e.target.checked = !e.target.checked; return; }
      toast(e.target.checked ? "이 업체에 Zalo 알림을 보내요" : "Zalo 알림을 껐어요");
    };
    document.getElementById("zlCode").onclick = async () => {
      const r = await sb.rpc("zalo_make_code", { p_shop: shopId });
      if (r.error) { out.innerHTML = `<p class="hint" style="color:#b00">${/full/.test(r.error.message) ? "모든 봇이 가득 찼어요 (봇당 연결 한도)." : "코드를 만들지 못했어요."}</p>`; return; }
      const c = r.data, g = guide(c.code, c.link);
      out.innerHTML = `<div class="own-out"><b>코드: <code>${esc(c.code)}</code></b> · 봇 ${c.slot} · ${fdt(c.expires_at)} 까지 · 한 번만 써요
        <p class="hint">이 코드는 지금만 보여요. 아래 안내를 업체에 잘로로 보내 주세요${c.link ? "" : " (⚠ 봇 " + c.slot + " 링크가 설정에 없어요)"}.</p>
        <textarea readonly rows="5">${esc(g)}</textarea>
        <div class="btn-row"><button type="button" class="btn sm" id="zlCpCode">코드 복사</button> <button type="button" class="btn sm" id="zlCpGuide">안내 문구 복사</button></div></div>`;
      document.getElementById("zlCpCode").onclick = () => copy(c.code, "코드를");
      document.getElementById("zlCpGuide").onclick = () => copy(g, "안내 문구를");
    };
    document.getElementById("zlTest").onclick = async e => {
      e.target.disabled = true;
      const r = await sb.rpc("zalo_test", { p_shop: shopId });
      e.target.disabled = false;
      const why = r.data && r.data.why;
      out.innerHTML = `<p class="hint">${r.error ? "보내지 못했어요" : r.data && r.data.ok ? "테스트 알림을 요청했어요. 업체 Zalo 에 도착했는지 확인해 주세요 (이 화면의 '최근' 줄은 다시 열면 갱신돼요)." : why === "no_fn" ? "함수 주소 · 비밀값이 설정에 없어요 (README 참고)." : "연결된 업체가 없어요."}</p>`;
    };
    document.getElementById("zlUnlink").onclick = async () => {
      if (!confirm("이 업체의 Zalo 연결을 해제할까요? 알림이 더 이상 가지 않아요.")) return;
      const r = await sb.rpc("zalo_unlink", { p_shop: shopId });
      if (r.error) { toast("해제하지 못했어요"); return; }
      toast("연결을 해제했어요"); window.drawZaloBox(shopId, false);
    };
  };
})();

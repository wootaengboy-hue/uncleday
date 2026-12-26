/* 💬 업체 Zalo 예약 알림 (관리자 → 업체 편집 → 계약 칸 아래)
   · 관리자(full)만 보여요 (현장 영업 계정에는 칸 자체가 없고, DB 함수도 관리자만 받아 줘요)
   · 업체가 Zalo 봇에 연결 코드를 보내면 연결 → '알림 보내기'를 켠 업체만 새 예약 · 변경 · 확정 · 취소 알림을 받아요 (기본 꺼짐)
   · 연락처 · 토큰 · 코드는 이 파일에 없고, 연결 코드는 만들 때 한 번만 화면에 보여요 (DB 에는 해시만)
   · 전체 켜고 끄기는 settings.zalo_cfg.enabled (SQL) · 설명은 supabase/functions/zalo-webhook/README.md */
(() => {
  const TYPE = { new: "새 예약", time: "시간 변경", confirmed: "확정", cancelled: "취소", remind15: "다시 알림", test: "테스트" };
  const fdt = ts => new Date(ts).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const copy = async (txt, label) => { try { await navigator.clipboard.writeText(txt); toast(label + " 복사했어요"); } catch (e) { toast("복사하지 못했어요"); } };
  const guide = (code, link) => `Xin chào! Để nhận thông báo đặt lịch từ Uncle Day qua Zalo, vui lòng bấm vào liên kết dưới đây rồi gửi mã này cho bot Uncle Day.${link ? "\n" + link : ""}\n\nMã của bạn:\n${code}\n\n(Mã dùng 1 lần, hết hạn sau 7 ngày. Muốn ngừng nhận thông báo, nhắn HUY.)`;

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
      const btn = e.currentTarget, show = (msg, ok) => { out.innerHTML = `<p class="hint" role="status" style="font-weight:700;color:${ok === true ? "#0a7a3b" : ok === false ? "#b00" : "inherit"}">${msg}</p>`; };
      btn.disabled = true; show("테스트 알림을 보내는 중…");
      try {
        const r = await sb.rpc("zalo_test", { p_shop: shopId });
        if (r.error) { show(/function .*zalo_test|does not exist|Could not find/i.test(r.error.message || "") ? "DB 함수가 없어요 · supabase/universe133.sql 을 실행해 주세요." : "보내지 못했어요 (" + esc(String(r.error.message || r.error.code || "").slice(0, 80)) + ")", false); return; }
        const d = r.data || {};
        if (!d.ok) { show(d.why === "no_fn" ? "함수 주소 · 비밀값이 DB 설정(zalo_fn)에 없어요." : "연결 안 됨 · 이 업체가 봇에 연결돼 있지 않거나 연결이 꺼져 있어요.", false); return; }
        const note = (d.enabled ? "" : " (전체 스위치는 꺼져 있지만 테스트는 보내요)");
        if (d.req == null) { show("요청을 보냈어요. 결과는 확인할 수 없어요 (universe133.sql 실행 필요)." + note); return; }
        let res = null;
        for (let i = 0; i < 15 && !res; i++) { await new Promise(s => setTimeout(s, 1000)); const q = await sb.rpc("zalo_test_result", { p_req: d.req }); if (q.data && q.data.done) res = q.data; }
        if (!res) { show("함수에서 대답이 없어요 (15초). 함수 주소가 맞는지, zalo-notify 가 올라가 있는지 확인해 주세요.", false); return; }
        let body = {}; try { body = JSON.parse(res.body || "{}"); } catch (x) {}
        if (res.timed_out || res.err) show("함수에 닿지 못했어요: " + esc(res.err || "시간 초과") + " · 함수 주소를 확인해 주세요.", false);
        else if (res.status === 401) show("비밀값 오류 · Secrets 의 ZALO_NOTIFY_SECRET 과 DB zalo_fn.secret 이 달라요.", false);
        else if (res.status === 404) show("함수를 찾지 못했어요 (404) · 함수 주소와 배포를 확인해 주세요.", false);
        else if (res.status >= 500) show("함수 오류 (" + res.status + ") · Supabase 함수 로그를 확인해 주세요.", false);
        else if (body.sent > 0 && !body.failed) show("보냈어요 ✓ (봇 " + d.slot + ")" + note, true);
        else if (body.failed > 0) show("Zalo 가 받아 주지 않았어요 · 봇 토큰(ZALO_BOT_TOKEN_" + d.slot + ")과 연결을 확인해 주세요. 자세한 내용은 아래 '최근' 줄에 남아요.", false);
        else if (body.skip === "no_recipient") show("건너뜀 · 받을 사람이 없어요 (연결이 꺼졌거나 이번 달 한도에 닿았어요).", false);
        else show("건너뜀 (" + esc(String(body.skip || body.error || res.status)) + ")", false);
      } catch (x) { show("보내지 못했어요 (화면 오류)", false); }
      finally { btn.disabled = false; }
    };
    document.getElementById("zlUnlink").onclick = async () => {
      if (!confirm("이 업체의 Zalo 연결을 해제할까요? 알림이 더 이상 가지 않아요.")) return;
      const r = await sb.rpc("zalo_unlink", { p_shop: shopId });
      if (r.error) { toast("해제하지 못했어요"); return; }
      toast("연결을 해제했어요"); window.drawZaloBox(shopId, false);
    };
  };
})();

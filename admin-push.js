/* 📲 업체 휴대폰(Web Push) 예약 알림 (관리자 → 업체 편집 → 계약 칸 아래, Zalo 알림 옆)
   · 관리자(full)만 보여요 (현장 영업 계정에는 칸 자체가 없고, DB 함수도 관리자만 받아 줘요)
   · 사장님이 사장님 화면에서 기기를 켜면 '기기 수'가 올라가고, 여기서 '알림 보내기'를 켠 업체만 새 예약 · 변경 · 확정 · 취소 알림을 받아요 (기본 꺼짐)
   · 구독 주소 · 키는 이 화면에 안 보여요 (기기 수 · 마지막 성공 시각 · 보낸 기록의 성공/실패만)
   · 전체 켜고 끄기는 settings.push_cfg.enabled (SQL) · 함수 설명은 supabase/functions/push-notify/index.ts 맨 위 */
(() => {
  const TYPE = { new: "새 예약", time: "시간 변경", confirmed: "확정", cancelled: "취소", remind15: "다시 알림", test: "테스트" };
  const fdt = ts => new Date(ts).toLocaleString("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", hour12: false });
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  window.drawPushBox = async function (shopId, isNew) {
    const el = document.getElementById("pushBox"); if (!el) return;
    if (typeof IS_FIELD === "function" && IS_FIELD()) { el.innerHTML = ""; return; }
    if (isNew) { el.innerHTML = `<p class="hint">업체를 먼저 저장하면 휴대폰 알림을 쓸 수 있어요.</p>`; return; }
    const st = await sb.rpc("push_status", { p_shop: shopId });
    if (st.error) { el.innerHTML = `<p class="hint">휴대폰 알림을 쓰려면 Supabase SQL 편집기에서 <b>supabase/universe134.sql</b> 을 한 번 실행해 주세요.</p>`; return; }
    const S = st.data || {}, rec = await sb.rpc("push_recent", { p_shop: shopId, p_n: 5 }), logs = rec.error ? [] : rec.data || [];
    const dev = Number(S.devices || 0), on = !!S.notify_on;
    el.innerHTML = `
      <div class="zl-row">${S.enabled ? `<span class="badge ok">전체 기능 켜짐</span>` : `<span class="badge">전체 기능 꺼짐</span> <small class="hint">(꺼져 있는 동안은 아무것도 보내지 않아요)</small>`}</div>
      <div class="zl-row">${dev ? `✅ 켜 둔 기기 ${dev}대${S.last_ok_at ? ` · 마지막 성공 ${fdt(S.last_ok_at)}` : " · 아직 보낸 적 없어요"}` : `<span class="hint">켜 둔 기기가 없어요 — 사장님이 사장님 화면 첫 화면에서 '휴대폰 알림 켜기'를 눌러야 해요</span>`}</div>
      <label style="display:flex;gap:10px;align-items:flex-start;margin:8px 0;min-height:44px;font-weight:700;cursor:pointer"><input type="checkbox" id="pushOn" style="width:22px;height:22px;flex:none;margin:2px 0 0" ${on ? "checked" : ""}><span>이 업체에 휴대폰 알림 보내기</span></label>
      <div class="btn-row"><button type="button" class="btn sm" id="pushTest" ${dev ? "" : "disabled"}>📲 테스트 알림 보내기</button></div>
      <div id="pushOut" role="status"></div>
      ${logs.length ? `<div class="hint" style="margin-top:6px">최근: ${logs.map(l => `${esc(TYPE[l.type] || l.type)} ${l.ok ? "✅" : "❌" + (l.status ? " " + l.status : "")} ${fdt(l.at)}`).join(" · ")}</div>` : ""}
      <div class="hint">보내는 글에는 업체 이름 · 예약 종류 · 날짜 · 시간 · 인원 · 메뉴만 있고 손님 연락처 · 요청사항은 없어요 · Zalo 알림과 따로 켜고 꺼요</div>`;
    const out = el.querySelector("#pushOut"), show = (m, ok) => { out.innerHTML = `<p class="hint" style="color:${ok ? "#116241" : "#b00"};font-weight:700">${esc(m)}</p>`; };
    el.querySelector("#pushOn").onchange = async e => {
      const r = await sb.rpc("push_set_notify", { p_shop: shopId, p_on: e.target.checked });
      if (r.error) { e.target.checked = !e.target.checked; toast("저장하지 못했어요"); } else toast(e.target.checked ? "휴대폰 알림을 켰어요" : "휴대폰 알림을 껐어요");
    };
    el.querySelector("#pushTest").onclick = async e => {
      const b = e.currentTarget; b.disabled = true; show("보내는 중…", true);
      const r = await sb.rpc("push_test", { p_shop: shopId });
      if (r.error) { show("테스트를 시작하지 못했어요 (universe134 를 실행했는지 확인해 주세요)", false); b.disabled = false; return; }
      const d = r.data || {};
      if (!d.ok) { show(d.why === "no_fn" ? "함수 주소 · 비밀값이 아직 설정되지 않았어요 (대화로 받은 SQL)" : "켜 둔 기기가 없어요", false); b.disabled = false; return; }
      let res = null;
      for (let i = 0; i < 15 && !res; i++) { await new Promise(s => setTimeout(s, 1000)); const q = await sb.rpc("push_test_result", { p_req: d.req }); if (q.data && q.data.done) res = q.data; }
      b.disabled = false;
      if (!res) { show("15초 안에 결과를 받지 못했어요. 잠시 뒤 '최근' 기록을 확인해 주세요", false); return; }
      let j = null; try { j = JSON.parse(res.body); } catch (x) {}
      if (res.status === 200 && j && j.sent > 0) show(`보냈어요 (기기 ${j.sent}대${j.failed ? ` · 실패 ${j.failed}대` : ""}) — 휴대폰을 확인해 주세요`, true);
      else if (res.status === 200 && j && j.failed) show(`기기 ${j.failed}대에 보내지 못했어요 (구독이 만료됐으면 자동으로 지워져요)`, false);
      else if (res.status === 401) show("함수가 비밀값을 거절했어요 — DB settings.push_fn.secret 과 Secrets PUSH_NOTIFY_SECRET 이 같은 글자인지 확인해 주세요", false);
      else if (res.status === 404) show("push-notify 함수가 아직 배포되지 않았어요", false);
      else show(`보내지 못했어요 (상태 ${res.status || "?"}${j && j.skip ? " · " + j.skip : ""})`, false);
      window.drawPushBox(shopId, false);
    };
  };
})();

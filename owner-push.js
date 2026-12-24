/* 📲 사장님 화면: 휴대폰(Web Push) 예약 알림 켜기 · 끄기 · 테스트
   · 사장님이 [켜기]를 누를 때만 브라우저 알림 권한을 물어요 (화면을 열자마자 묻지 않아요)
   · 저장은 로그인한 사장님만 부를 수 있는 DB 함수(owner_push_subscribe)로만 해요 (표 직접 쓰기 없음)
   · 아이폰은 홈 화면에 추가한 앱에서만 알림이 와서, 그 전에는 설치 방법을 보여 줘요
   · 알림을 받아 보여 주는 일은 owner-sw.js (push · notificationclick)가 해요
   · 여기에는 공개 키만 있어요. 비공개 키 · 비밀값은 Supabase Secrets 에만 있어요 */
(() => {
  // 공개 키(VAPID public key): 대표님이 만든 키의 공개 부분을 여기에 넣어요. 비어 있으면 [켜기]가 '준비 중'으로 보여요.
  const VAPID_PUBLIC = "BGVhlSz4G7SER2VLr22pJ3Kly60FXQeXM_QNKfBrjhR52r7XmPnF2vZ7qIr3aPHv-9jUjcOy-WhGb09hKVywR_M";
  const LANGS = ["vi", "ko", "en"];
  const S = {
    title: ["Thông báo trên điện thoại", "휴대폰 알림", "Phone notifications"],
    sub: ["Nhận thông báo đặt lịch mới ngay cả khi đã đóng màn hình này.", "이 화면을 닫아 두어도 새 예약 알림을 받아요.", "Get new booking alerts even when this screen is closed."],
    on: ["Đã bật trên thiết bị này", "이 기기에서 켜져 있어요", "On for this device"],
    off: ["Chưa bật", "꺼져 있어요", "Off"],
    enable: ["Bật thông báo trên điện thoại", "휴대폰 알림 켜기", "Turn on phone notifications"],
    disable: ["Tắt", "끄기", "Turn off"],
    test: ["Gửi thông báo thử", "테스트 알림 보내기", "Send a test notification"],
    waitTest: ["Đang gửi…", "보내는 중…", "Sending…"],
    testOk: ["Đã gửi. Hãy kiểm tra điện thoại.", "보냈어요. 휴대폰을 확인해 주세요.", "Sent. Please check your phone."],
    testFail: ["Chưa gửi được. Hãy thử lại sau.", "보내지 못했어요. 잠시 뒤 다시 눌러 주세요.", "Could not send. Please try again later."],
    testWait: ["Vui lòng đợi một chút rồi thử lại.", "잠시 뒤에 다시 눌러 주세요.", "Please wait a bit and try again."],
    noDevice: ["Hãy bật thông báo trên thiết bị này trước.", "먼저 이 기기에서 알림을 켜 주세요.", "Turn on notifications on this device first."],
    notReady: ["Tính năng này đang được chuẩn bị.", "이 기능은 아직 준비 중이에요.", "This feature is not ready yet."],
    denied: ["Thông báo đang bị chặn. Hãy cho phép thông báo cho trang này trong cài đặt trình duyệt, rồi bật lại.", "이 사이트의 알림이 막혀 있어요. 브라우저 설정에서 알림을 허용한 뒤 다시 켜 주세요.", "Notifications are blocked. Allow notifications for this site in your browser settings, then try again."],
    unsupported: ["Trình duyệt này không hỗ trợ thông báo đẩy. Hãy thử Chrome hoặc Safari mới nhất.", "이 브라우저는 푸시 알림을 지원하지 않아요. 최신 크롬이나 사파리를 써 주세요.", "This browser does not support push notifications. Try the latest Chrome or Safari."],
    shopOff: ["Uncle Day chưa bật thông báo điện thoại cho cửa hàng của bạn. Bạn vẫn có thể bật trên thiết bị này trước.", "엉클데이에서 아직 이 업체의 휴대폰 알림을 켜 두지 않았어요. 이 기기에서 먼저 켜 둘 수는 있어요.", "Uncle Day has not switched on phone alerts for your shop yet. You can still set up this device now."],
    iosTitle: ["Trên iPhone, hãy thêm vào Màn hình chính trước", "아이폰은 먼저 홈 화면에 추가해 주세요", "On iPhone, add this page to your Home Screen first"],
    iosSteps: [
      ["1. Mở trang này bằng Safari.", "2. Bấm nút Chia sẻ (hình vuông có mũi tên lên).", "3. Chọn “Thêm vào Màn hình chính”, rồi bấm Thêm.", "4. Mở ứng dụng Uncle Day từ Màn hình chính và bật thông báo ở đây."],
      ["1. 사파리로 이 페이지를 열어요.", "2. 공유 버튼(네모에 위쪽 화살표)을 눌러요.", "3. '홈 화면에 추가'를 고르고 [추가]를 눌러요.", "4. 홈 화면의 엉클데이 앱을 열고 여기서 알림을 켜요."],
      ["1. Open this page in Safari.", "2. Tap the Share button (a square with an up arrow).", "3. Choose “Add to Home Screen”, then tap Add.", "4. Open the Uncle Day app from your Home Screen and turn notifications on here."],
    ],
    err: ["Có lỗi xảy ra. Hãy thử lại.", "문제가 생겼어요. 다시 시도해 주세요.", "Something went wrong. Please try again."],
  };
  const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const b64u = s => { const p = "=".repeat((4 - s.length % 4) % 4), r = atob((s + p).replace(/-/g, "+").replace(/_/g, "/")); return Uint8Array.from(r, c => c.charCodeAt(0)); };
  const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const standalone = () => (window.matchMedia && matchMedia("(display-mode: standalone)").matches) || navigator.standalone === true;
  const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

  let ctx = null, root = null, st = { busy: false, msg: "", device: false, shopOn: null, ready: true };
  const T = k => { const i = Math.max(0, LANGS.indexOf(ctx.getLang())); const v = S[k]; return Array.isArray(v) && typeof v[0] === "string" ? v[i] : v; };

  async function curSub() {
    try { const reg = await navigator.serviceWorker.getRegistration("./owner") || await navigator.serviceWorker.ready; return reg ? await reg.pushManager.getSubscription() : null; } catch (e) { return null; }
  }
  async function refresh() {
    st.device = false; st.shopOn = null;
    if (!supported()) return;
    const sub = await curSub();
    try { const r = await ctx.rpc("owner_push_status", { shop: ctx.shopId, p_endpoint: sub ? sub.endpoint : null }); st.device = !!r.this_device; st.shopOn = !!r.shop_on; }
    catch (e) { st.ready = false; }
  }
  function html() {
    const i = Math.max(0, LANGS.indexOf(ctx.getLang()));
    if (isIOS() && !standalone()) return `<div class="card" style="margin-bottom:12px"><b>${esc(T("iosTitle"))}</b><ol style="margin:8px 0 0;padding-left:0;list-style:none;line-height:1.7">${S.iosSteps[i].map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>`;
    if (!supported()) return `<div class="card" style="margin-bottom:12px"><b>${esc(T("title"))}</b><p class="muted" style="margin:6px 0 0">${esc(T("unsupported"))}</p></div>`;
    const perm = Notification.permission;
    return `<div class="card" style="margin-bottom:12px">
      <b>📲 ${esc(T("title"))}</b>
      <p class="muted" style="margin:4px 0 8px">${esc(T("sub"))}</p>
      <p style="margin:0 0 8px;font-weight:700">${st.device ? "✅ " + esc(T("on")) : esc(T("off"))}</p>
      ${perm === "denied" ? `<p class="muted" style="margin:0 0 8px">${esc(T("denied"))}</p>` : ""}
      ${st.shopOn === false ? `<p class="muted" style="margin:0 0 8px">${esc(T("shopOff"))}</p>` : ""}
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        ${st.device ? `<button type="button" class="btn" data-pp="test" ${st.busy ? "disabled" : ""}>${esc(T("test"))}</button><button type="button" class="btn" data-pp="off" ${st.busy ? "disabled" : ""}>${esc(T("disable"))}</button>`
          : `<button type="button" class="btn main" data-pp="on" ${st.busy ? "disabled" : ""}>${esc(T("enable"))}</button>`}
      </div>
      <p class="muted" id="ppMsg" style="margin:8px 0 0;min-height:1.2em" role="status">${esc(st.msg)}</p>
    </div>`;
  }
  function draw() { if (root && root.isConnected) { root.innerHTML = html(); bind(); } }
  const say = m => { st.msg = m; const e = root && root.querySelector("#ppMsg"); if (e) e.textContent = m; };

  async function turnOn() {
    if (!VAPID_PUBLIC) { say(T("notReady")); return; }
    st.busy = true; draw();
    try {
      const perm = await Notification.requestPermission();          // 사장님이 버튼을 눌렀을 때만 물어요
      if (perm !== "granted") { st.busy = false; st.msg = perm === "denied" ? T("denied") : ""; draw(); return; }
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64u(VAPID_PUBLIC) });
      const j = sub.toJSON();
      await ctx.rpc("owner_push_subscribe", { shop: ctx.shopId, p_endpoint: j.endpoint, p_p256dh: j.keys.p256dh, p_auth: j.keys.auth, p_ua: navigator.userAgent.slice(0, 200), p_lang: ctx.getLang() });
      st.device = true; st.msg = "";
    } catch (e) { st.msg = T("err"); }
    st.busy = false; draw();
  }
  async function turnOff() {
    st.busy = true; draw();
    try {
      const sub = await curSub();
      if (sub) { try { await ctx.rpc("owner_push_unsubscribe", { shop: ctx.shopId, p_endpoint: sub.endpoint }); } catch (e) {} await sub.unsubscribe(); }
      st.device = false; st.msg = "";
    } catch (e) { st.msg = T("err"); }
    st.busy = false; draw();
  }
  async function sendTest() {
    st.busy = true; st.msg = T("waitTest"); draw();
    try {
      const r = await ctx.rpc("owner_push_test", { shop: ctx.shopId });
      if (!r.ok) { st.msg = r.why === "wait" ? T("testWait") : r.why === "no_device" ? T("noDevice") : T("notReady"); }
      else {
        let res = null;
        for (let i = 0; i < 15 && !res; i++) { await new Promise(s => setTimeout(s, 1000)); const q = await ctx.rpc("push_test_result", { p_req: r.req }); if (q && q.done) res = q; }
        let ok = false; try { ok = res && res.status === 200 && JSON.parse(res.body).sent > 0; } catch (e) {}
        st.msg = ok ? T("testOk") : T("testFail");
      }
    } catch (e) { st.msg = T("err"); }
    st.busy = false; draw();
  }
  function bind() {
    root.querySelectorAll("[data-pp]").forEach(b => b.onclick = () => ({ on: turnOn, off: turnOff, test: sendTest }[b.dataset.pp])());
  }

  // owner.js 가 홈 화면을 그린 뒤 부르는 입구
  window.OwnerPush = {
    mount(main, c) {
      ctx = c;
      const old = main.querySelector("#ownerPush"); if (old) old.remove();
      root = document.createElement("div"); root.id = "ownerPush"; main.prepend(root);
      root.innerHTML = html(); bind();
      if (Date.now() - (st.at || 0) > 60000 || st.shop !== c.shopId) { st.shop = c.shopId; st.at = Date.now(); refresh().then(draw); }   // 30초마다 화면을 다시 그려도 상태 확인은 1분에 한 번만
    },
  };
})();

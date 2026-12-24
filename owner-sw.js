/* 사장님 페이지 홈 화면 설치용 서비스 워커
   - 설치(홈 화면에 추가)를 가능하게 하는 최소한의 역할만 해요.
   - 화면·데이터는 저장해 두지 않고 항상 인터넷에서 새로 받아요 (예약이 늘 최신이도록). */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

/* 📲 휴대폰(Web Push) 예약 알림 — 화면을 닫아 두어도 와요
   · push: 서버(push-notify)가 보낸 짧은 글(제목 · 내용 · 태그 · 주소)을 알림으로 보여 줘요. 태그는 예약번호:종류라 같은 알림은 한 줄로 합쳐져요.
   · notificationclick: 알림을 누르면 그 예약 답하기 화면으로 가요. 이미 열린 창이 있으면 그 창을 앞으로 가져와 이동해요. */
self.addEventListener("push", e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (x) { d = { title: "Uncle Day", body: e.data ? e.data.text() : "" }; }
  const url = /^https:\/\/www\.uncleday\.com\//.test(d.url || "") ? d.url : "/owner.html?app=1";
  e.waitUntil(self.registration.showNotification(d.title || "Uncle Day", {
    body: d.body || "", tag: d.tag || undefined, renotify: !!d.tag, icon: "/images/owner-192.png", badge: "/images/owner-192.png",
    data: { url }, requireInteraction: false,
  }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = (e.notification.data && e.notification.data.url) || "/owner.html?app=1";
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const w of wins) {
      if (new URL(w.url).origin !== self.location.origin) continue;
      try { await w.focus(); if ("navigate" in w) { await w.navigate(url); } return; } catch (x) {}
    }
    await self.clients.openWindow(url);
  })());
});

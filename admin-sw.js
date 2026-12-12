// Shows booking alerts from the server while no admin tab is open. Served at /admin-sw.js with
// scope /admin, so it controls nothing on the guest pages. It does not cache anything.
"use strict";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

function adminPath(value) {
  // Only open pages of this site's booking desk, whatever the payload says.
  return typeof value === "string" && /^\/admin(?:\/[a-z]+)?$/.test(value) ? value : "/admin/bookings";
}

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = {}; }
  const title = typeof data.title === "string" ? data.title.slice(0, 80) : "New booking request";
  const body = typeof data.body === "string" ? data.body.slice(0, 200) : "Open the booking desk to review it.";
  const tag = typeof data.tag === "string" ? data.tag.slice(0, 64) : "booking";
  event.waitUntil(self.registration.showNotification(title, {
    body, tag,
    icon: "/assets/black-swallow.png",
    data: { url: adminPath(data.url) },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(adminPath(event.notification.data?.url), self.location.origin).href;
  event.waitUntil((async () => {
    const tabs = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = tabs.find((tab) => new URL(tab.url).pathname.startsWith("/admin"));
    if (open) {
      await open.focus();
      if ("navigate" in open) await open.navigate(target).catch(() => {});
      return;
    }
    await self.clients.openWindow(target);
  })());
});

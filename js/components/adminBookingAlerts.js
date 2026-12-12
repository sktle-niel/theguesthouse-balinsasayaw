/**
 * "Booking alerts" in Account information: turns Web Push on or off for this browser. The server
 * sends one notification per new booking request; the service worker shows it even when no
 * admin tab is open. Nothing about the guest is stored in the browser.
 */
const supported = "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function base64UrlToBytes(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (value.length % 4)) % 4);
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

export function initAdminBookingAlerts({ request }) {
  const status = document.getElementById("booking-alerts-status");
  const toggle = document.getElementById("booking-alerts-toggle");
  let publicKey = null;
  let subscribed = false;
  let busy = false;

  function render(message) {
    status.textContent = message;
    toggle.hidden = !supported || !publicKey || Notification.permission === "denied";
    toggle.textContent = subscribed ? "Turn off on this device" : "Turn on for this device";
    toggle.disabled = busy;
  }

  async function registration() {
    return navigator.serviceWorker.register("/admin-sw.js", { scope: "/admin" });
  }

  async function currentSubscription() {
    const existing = await navigator.serviceWorker.getRegistration("/admin");
    return existing ? existing.pushManager.getSubscription() : null;
  }

  function describe() {
    if (!supported) return "This browser cannot show booking alerts. New requests still arrive by email.";
    if (!publicKey) return "Device alerts are not set up on the server yet. New requests arrive by email.";
    if (Notification.permission === "denied") {
      return "Notifications are blocked for this site. Allow them in the browser’s site settings to get alerts here.";
    }
    return subscribed
      ? "On. This device shows a notification for each new booking request, even when this page is closed."
      : "Off. New booking requests arrive by email. Turn this on to also get a notification on this device.";
  }

  async function refresh() {
    try {
      ({ publicKey } = await request("/api/admin/push/config"));
      const subscription = supported && publicKey ? await currentSubscription() : null;
      // The browser may still hold a subscription the server has since removed, such as after a password change.
      subscribed = subscription
        ? (await request("/api/admin/push/status", { method: "POST", body: { endpoint: subscription.endpoint } })).subscribed
        : false;
      render(describe());
    } catch {
      render("Could not check booking alerts. Try again later.");
    }
  }

  async function turnOn() {
    if (await Notification.requestPermission() !== "granted") return;
    const worker = await registration();
    await navigator.serviceWorker.ready;
    let subscription = await worker.pushManager.getSubscription();
    if (!subscription) {
      subscription = await worker.pushManager.subscribe({
        userVisibleOnly: true, applicationServerKey: base64UrlToBytes(publicKey),
      });
    }
    const { endpoint, keys } = subscription.toJSON();
    await request("/api/admin/push/subscriptions", { method: "POST", body: { endpoint, keys } });
    subscribed = true;
  }

  async function turnOff() {
    const subscription = await currentSubscription();
    if (subscription) {
      await request("/api/admin/push/subscriptions", { method: "DELETE", body: { endpoint: subscription.endpoint } });
      await subscription.unsubscribe();
    }
    subscribed = false;
  }

  toggle.addEventListener("click", async () => {
    if (busy) return;
    busy = true;
    render(subscribed ? "Turning off…" : "Turning on…");
    try {
      await (subscribed ? turnOff() : turnOn());
      busy = false;
      render(describe());
    } catch (error) {
      busy = false;
      render(error?.status === 429 ? "Too many attempts. Wait a minute and try again." : "Could not change booking alerts. Try again.");
    }
  });

  return { refresh };
}

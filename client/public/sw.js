// Ediechatt service worker.
//
// Two jobs:
//  1. Installability: Chrome offers "Install app" / "Add to home
//     screen" with the Ediechatt icon. No caching — every request
//     goes to the network, so the app is never stale.
//  2. Push upozornenia (Web Push): when somebody calls, the server
//     sends an encrypted push and this worker wakes up — even with
//     Ediechatt fully closed or the phone locked — and shows a system
//     notification with the caller's name, vibration and the phone's
//     notification sound. Tapping it opens Ediechatt, where the
//     full-screen Prijať / Odmietnuť overlay is already ringing with
//     the person's chosen ringtone.
//
// The payload the server sends is JSON: { title, body, tag, kind }
// with kind "incoming-call", "call-invite" or "test".

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("fetch", () => {});

function iconUrl() {
  // The installed app's icons live next to this worker on the real
  // server (/icons/icon-192.png). Resolved against the worker scope
  // so it also works when Ediechatt runs under a sub-path.
  try {
    return new URL("icons/icon-192.png", self.registration.scope).href;
  } catch (e) {
    return undefined;
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch (e) {
    data = {};
  }
  const kind = data.kind || "incoming-call";
  const isCall = kind === "incoming-call" || kind === "call-invite";
  const title = data.title || "Ediechatt";
  const options = {
    body:
      data.body ||
      (kind === "call-invite"
        ? "Pozýva ťa do hovoru — ťukni a pridaj sa"
        : "Hovor — ťukni a prijmi hovor"),
    tag: data.tag || "ediechatt-call",
    icon: iconUrl(),
    badge: iconUrl(),
    // Ring like a call: repeated vibration, stays on screen until
    // the person taps or dismisses it, and re-alerts if the same
    // call notifies again.
    vibrate: isCall ? [450, 250, 450, 250, 450, 250, 450] : [200],
    // Never silent: the phone's notification sound is the ring
    // until the person taps and Ediechatt's own ringtone starts.
    silent: false,
    requireInteraction: isCall,
    renotify: true,
    timestamp: Date.now(),
    data: { kind: kind, url: self.registration.scope },
    actions: isCall
      ? [{ action: "open", title: "Otvoriť Ediechatt" }]
      : [],
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) ||
    self.registration.scope;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of windows) {
        // Ediechatt is already open (maybe in the background): bring
        // it to the front and tell it to check for the ringing call
        // at once, instead of waiting for its next poll.
        try {
          client.postMessage({ type: "ediechatt-push-click" });
        } catch (e) {}
        if ("focus" in client) {
          await client.focus();
          return;
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});

// The push service rotated this phone's subscription (rare). Re-
// subscribe with the same key so pushes keep arriving; the app
// re-saves the (possibly new) endpoint to the server the next time
// it is opened signed in.
self.addEventListener("pushsubscriptionchange", (event) => {
  const key =
    event.oldSubscription &&
    event.oldSubscription.options &&
    event.oldSubscription.options.applicationServerKey;
  if (!key) return;
  event.waitUntil(
    self.registration.pushManager
      .subscribe({ userVisibleOnly: true, applicationServerKey: key })
      .catch(() => {}),
  );
});

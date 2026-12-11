// Minimal service worker so Chrome offers "Install app" /
// "Add to home screen" with the Ediechatt icon. No caching:
// every request goes to the network, so the app is never stale.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});

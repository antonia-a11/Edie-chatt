// Push upozornenia (Web Push) on the phone: so an incoming call
// rings as a system notification even when Ediechatt is closed or
// the phone is locked — the piece that was missing, because without
// push the app only learned about a call while it was open.
//
// How it fits together:
//  - The service worker (client/public/sw.js) is registered at
//    startup. It shows the notification when a push arrives and
//    opens/focuses Ediechatt when the person taps it.
//  - Once the person allows notifications (the banner on Domov
//    explains why first and its button asks; the same switch is in
//    Settings → Upozornenia na hovory), this module subscribes the
//    phone through its PushManager with the server's VAPID public
//    key and saves the subscription on the server
//    (savePushSubscription). From then on startCall / inviteToCall
//    push straight to this phone.
//  - Signing out removes this phone's subscription from the server,
//    so it stops ringing for that account. Signing in again (same or
//    another account) re-saves it for whoever is signed in.
//
// Honest limits, all handled by silently doing nothing:
//  - Inside Muse's sandboxed frame there is no service worker /
//    push for Ediechatt — push works in the installed app and in
//    the phone's browser, which is where people actually take calls.
//  - iPhones only support web push for apps added to the home
//    screen (iOS 16.4+); in Safari alone the Settings section says
//    so instead of promising a ring that cannot happen.
//  - The notification uses the phone's system sound + vibration;
//    the chosen Ediechatt ringtone starts when the person taps and
//    the app opens on the ringing overlay.

import { api } from "./api";

const TOKEN_KEY = "messenger-aplikacia-token";

export type PushStatus =
  | "unsupported"
  | "denied"
  | "default"
  | "subscribed"
  | "error";

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function loadToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}

let registrationPromise: Promise<ServiceWorkerRegistration | null> | null =
  null;

/** Registers the service worker (idempotent). Safe at startup and
 *  inside shells where it cannot register — then it just resolves
 *  null and push stays off. */
export function registerPushServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) {
    return Promise.resolve(null);
  }
  if (!registrationPromise) {
    registrationPromise = (async () => {
      try {
        // Next to the page: "/" on the real server, the app's own
        // path inside other shells.
        const swUrl = new URL("sw.js", document.baseURI);
        // updateViaCache "none" + an explicit update() on every
        // start: a phone that still runs an older service worker
        // (from before push existed, so with no push handler at
        // all) must pick up the current sw.js at once, not whenever
        // the browser's own throttled update check gets to it —
        // otherwise pushes arrive and nothing is shown.
        const registration = await navigator.serviceWorker.register(
          swUrl.href,
          { updateViaCache: "none" },
        );
        void registration.update().catch(() => undefined);
        return registration;
      } catch {
        return null;
      }
    })();
  }
  return registrationPromise;
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

function bytesToBase64Url(buffer: ArrayBuffer | null): string {
  if (!buffer) return "";
  const bytes = new Uint8Array(buffer);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

/**
 * The registration once its service worker is ACTIVE. Subscribing
 * through a registration whose worker is still installing (first
 * visit, or right after an update) is refused by Chrome — one of
 * the ways "zapnúť upozornenia" could fail silently on a phone that
 * had just received the new version. `serviceWorker.ready` resolves
 * with the active registration; the timeout keeps a broken worker
 * from hanging the settings screen forever.
 */
async function activeRegistration(): Promise<ServiceWorkerRegistration | null> {
  const registration = await registerPushServiceWorker();
  if (!registration) return null;
  if (registration.active) return registration;
  try {
    const ready = await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) =>
        window.setTimeout(() => resolve(null), 5_000),
      ),
    ]);
    return ready ?? registration;
  } catch {
    return registration;
  }
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await activeRegistration();
  if (!registration) return null;
  try {
    return await registration.pushManager.getSubscription();
  } catch {
    return null;
  }
}

/** What Settings shows: can this phone do push, did the person allow
 *  notifications, and is this phone subscribed right now? */
export async function getPushState(): Promise<{
  supported: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
}> {
  if (!isPushSupported()) {
    return { supported: false, permission: "unsupported", subscribed: false };
  }
  // The APIs existing is not enough: inside Muse's sandboxed frame
  // they exist but the service worker cannot register, so push can
  // never work there — report unsupported, or the Domov banner
  // would promise a ring this shell cannot deliver.
  const registration = await activeRegistration();
  if (!registration) {
    return { supported: false, permission: "unsupported", subscribed: false };
  }
  const sub = await currentSubscription();
  return {
    supported: true,
    permission: Notification.permission,
    subscribed: sub != null,
  };
}

/**
 * Makes sure this phone is subscribed for push and the subscription
 * is saved on the server for the signed-in user. With
 * `requestPermission` (a real tap in Settings) it asks for the
 * notification permission first; without it, it only subscribes when
 * permission was already granted — browsers ignore permission
 * requests that do not come from a tap.
 */
export async function ensurePushSubscription(
  token: string,
  options: { requestPermission: boolean },
): Promise<PushStatus> {
  if (!token) return "error";
  if (!isPushSupported()) return "unsupported";
  try {
    let permission = Notification.permission;
    if (permission === "default" && options.requestPermission) {
      permission = await Notification.requestPermission();
    }
    if (permission === "denied") return "denied";
    if (permission !== "granted") return "default";

    const registration = await activeRegistration();
    if (!registration) return "unsupported";
    const { publicKey } = await api.getPushConfig({ token });
    const applicationServerKey = base64UrlToBytes(publicKey);

    let subscription = await registration.pushManager.getSubscription();
    if (subscription) {
      // A subscription made with a different server key can never
      // receive our pushes — replace it.
      const existingKey = subscription.options.applicationServerKey;
      const sameKey =
        existingKey != null &&
        bytesToBase64Url(existingKey) === publicKey;
      if (!sameKey) {
        await subscription.unsubscribe().catch(() => false);
        subscription = null;
      }
    }
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey,
      });
    }
    await api.savePushSubscription({
      token,
      endpoint: subscription.endpoint,
      p256dh: bytesToBase64Url(subscription.getKey("p256dh")),
      auth: bytesToBase64Url(subscription.getKey("auth")),
    });
    return "subscribed";
  } catch {
    return "error";
  }
}

/**
 * Turns push off on this phone for the signed-in user: removes the
 * server row (so calls stop ringing here) and unsubscribes the
 * browser. Used by the Settings button.
 */
export async function disablePush(token: string): Promise<void> {
  const subscription = await currentSubscription();
  if (subscription && token) {
    await api
      .removePushSubscription({ token, endpoint: subscription.endpoint })
      .catch(() => undefined);
  }
  if (subscription) {
    await subscription.unsubscribe().catch(() => false);
  }
}

/**
 * Signing out: only the server row goes, the browser subscription
 * stays — signing back in re-saves the same endpoint at once, and
 * meanwhile the phone does not ring for the signed-out account.
 */
export async function removePushFromServer(token: string): Promise<void> {
  if (!token || !isPushSupported()) return;
  const subscription = await currentSubscription();
  if (!subscription) return;
  await api
    .removePushSubscription({ token, endpoint: subscription.endpoint })
    .catch(() => undefined);
}

/** Settings "Vyskúšať": a test push to this user's own phones.
 *  `failures` carries the push service's answer per phone that
 *  refused (HTTP status, 0 = never reached it), so a failed test
 *  says why instead of just "nefunguje". */
export async function sendTestPush(): Promise<{
  sent: number;
  subscriptions: number;
  failures: number[];
}> {
  const token = loadToken();
  if (!token) return { sent: 0, subscriptions: 0, failures: [] };
  // Make sure this phone is among the recipients before testing.
  await ensurePushSubscription(token, { requestPermission: false });
  return api.sendTestPush({ token });
}

/** The token the Settings panel needs (it lives outside App's state). */
export function pushToken(): string {
  return loadToken();
}

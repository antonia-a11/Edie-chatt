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

/**
 * No step of turning push on may hang forever. On the owner's phone
 * tapping "Zapnúť upozornenia na hovory" looked dead ("Nereaguje"):
 * the button only dimmed while it waited — for the push service,
 * for a sleeping server to wake, for a service worker that never
 * finished installing — with no label change and no end. Every
 * await below now has a deadline; past it the tap ends with a
 * visible error the person can retry, never with silence.
 */
function withTimeout<T>(
  promise: Promise<T>,
  ms: number,
  label: string,
): Promise<T> {
  return Promise.race([
    promise,
    new Promise<T>((_resolve, reject) =>
      window.setTimeout(
        () => reject(new Error(`timeout:${label}`)),
        ms,
      ),
    ),
  ]);
}

/** Why the last ensurePushSubscription failed, in short form the UI
 *  can show next to the error ("… (timeout:subscribe)") so a
 *  screenshot of the failure says where it stopped. */
let lastErrorDetail = "";
export function lastPushErrorDetail(): string {
  return lastErrorDetail;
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
        const registration = await withTimeout(
          navigator.serviceWorker.register(swUrl.href, {
            updateViaCache: "none",
          }),
          10_000,
          "register",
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
    return await withTimeout(
      registration.pushManager.getSubscription(),
      8_000,
      "getSubscription",
    );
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
  lastErrorDetail = "";
  try {
    let permission = Notification.permission;
    if (permission === "default" && options.requestPermission) {
      // Older browsers resolve undefined; the live permission is
      // the truth either way.
      permission =
        (await Notification.requestPermission()) ?? Notification.permission;
    }
    if (permission === "denied") return "denied";
    if (permission !== "granted") return "default";

    const registration = await activeRegistration();
    if (!registration) return "unsupported";
    // The server may be waking from sleep (free hosting): give it
    // real time, but not forever.
    const { publicKey } = await withTimeout(
      api.getPushConfig({ token }),
      25_000,
      "getPushConfig",
    );
    const applicationServerKey = base64UrlToBytes(publicKey);

    let subscription = await withTimeout(
      registration.pushManager.getSubscription(),
      8_000,
      "getSubscription",
    );
    if (subscription) {
      // A subscription made with a different server key can never
      // receive our pushes — replace it.
      const existingKey = subscription.options.applicationServerKey;
      const sameKey =
        existingKey != null &&
        bytesToBase64Url(existingKey) === publicKey;
      if (!sameKey) {
        await withTimeout(subscription.unsubscribe(), 8_000, "unsubscribe")
          .catch(() => false);
        subscription = null;
      }
    }
    if (!subscription) {
      subscription = await withTimeout(
        registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey,
        }),
        25_000,
        "subscribe",
      );
    }
    await withTimeout(
      api.savePushSubscription({
        token,
        endpoint: subscription.endpoint,
        p256dh: bytesToBase64Url(subscription.getKey("p256dh")),
        auth: bytesToBase64Url(subscription.getKey("auth")),
      }),
      25_000,
      "savePushSubscription",
    );
    return "subscribed";
  } catch (e) {
    lastErrorDetail =
      e instanceof Error ? `${e.name}:${e.message}`.slice(0, 80) : "error";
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
    await withTimeout(
      api.removePushSubscription({
        token,
        endpoint: subscription.endpoint,
      }),
      8_000,
      "removePushSubscription",
    ).catch(() => undefined);
  }
  if (subscription) {
    await withTimeout(subscription.unsubscribe(), 8_000, "unsubscribe")
      .catch(() => false);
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
  await withTimeout(
    api.removePushSubscription({ token, endpoint: subscription.endpoint }),
    8_000,
    "removePushSubscription",
  ).catch(() => undefined);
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
  return withTimeout(api.sendTestPush({ token }), 25_000, "sendTestPush");
}

/** The notification permission right now, read synchronously. */
export function notificationPermission():
  | NotificationPermission
  | "unsupported" {
  if (!isPushSupported()) return "unsupported";
  try {
    return Notification.permission;
  } catch {
    return "unsupported";
  }
}

/**
 * Calls back when the notification permission changes — above all
 * when the person goes to the phone settings, allows notifications
 * there (the only way back once they were blocked: the browser
 * never asks again) and returns. The banner/settings then notice
 * on their own and finish turning push on, instead of the button
 * sitting there doing nothing visible. Returns an unsubscribe.
 */
export function watchNotificationPermission(
  onChange: () => void,
): () => void {
  if (
    typeof navigator === "undefined" ||
    !navigator.permissions?.query
  ) {
    return () => undefined;
  }
  let status: PermissionStatus | null = null;
  let cancelled = false;
  navigator.permissions
    .query({ name: "notifications" as PermissionName })
    .then((s) => {
      if (cancelled) return;
      status = s;
      s.onchange = onChange;
    })
    .catch(() => undefined);
  return () => {
    cancelled = true;
    if (status) status.onchange = null;
  };
}

/** The token the Settings panel needs (it lives outside App's state). */
export function pushToken(): string {
  return loadToken();
}

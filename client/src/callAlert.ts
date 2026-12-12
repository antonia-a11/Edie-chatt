// Incoming-call alerting beyond the in-app overlay: everything the
// phone allows a web app to do so a call is noticed immediately,
// Messenger-style, even when Ediechatt is not the app in front.
//
// The full-screen ringing overlay (IncomingCallOverlay /
// GroupCallInviteOverlay in CallScreen.tsx) is what the person sees
// once Ediechatt is in front. This module covers the moments before
// that, while a call rings:
//
//  - Polling that keeps running in the background is switched on in
//    App.tsx (`refetchIntervalInBackground`), so the app LEARNS about
//    the call even when it is not focused — without that, nothing
//    below could ever fire.
//  - The ringtone (sound.ts) keeps playing in a background tab, and
//    the vibration below repeats for the whole ring instead of
//    buzzing once.
//  - A screen wake lock is held while the call rings, so a lit
//    screen does not go dark mid-ring (browsers only grant it while
//    the page is visible — it is re-acquired when the person comes
//    back to the app).
//  - While the app is hidden (another app in front, Ediechatt
//    minimised), a system notification with the caller's name is
//    shown; it vibrates on phones that support it and tapping it
//    brings Ediechatt to the front, where the full-screen overlay
//    with Prijať / Odmietnuť is already waiting. It closes itself the
//    moment the app is in front again or the ring ends.
//
// When Ediechatt is fully CLOSED, none of this can run — that case
// is covered by Web Push (push.ts + client/public/sw.js): the server
// pushes the ringing call to the phone, whose service worker shows
// the system notification. The permission push needs is asked for
// by the banner on Domov (and the switch in Settings → Upozornenia
// na hovory), where the person first reads WHY — an unexplained
// system prompt on the first random tap gets dismissed or blocked,
// and a blocked permission then silently stops every ring.
//
// Honest limits of a web app (the owner's request says "pokiaľ to
// telefón dovolí" — as far as the phone allows): there is no web API
// that rings over a locked phone the way a native app does, and
// notifications need the person's permission. Everything here
// silently does nothing when the phone or browser refuses.

import icon192 from "./assets/icon-192.png";

interface WakeLockSentinelLike {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: "screen") => Promise<WakeLockSentinelLike>;
  };
}

// ---------------------------------------------------------------------
// Notification permission: never asked for out of the blue. The
// banner on Domov (PushBanner in settings.tsx) explains in plain
// words that the phone will not ring while Ediechatt is closed and
// its button asks for the permission; Settings has the same switch.
// All this hook does now: when permission was ALREADY granted on
// this phone, make sure the push subscription is saved for whoever
// just signed in (onGranted), so a phone shared by two accounts
// rings for the one signed in.
// ---------------------------------------------------------------------

export function armCallNotificationPermission(
  onGranted?: () => void,
): void {
  if (typeof window === "undefined") return;
  if (!("Notification" in window)) return;
  try {
    if (Notification.permission === "granted") {
      onGranted?.();
    }
  } catch {
    // permission unreadable in this shell — the banner stays in
    // charge of asking, alerting stays in-app only until then
  }
}

// ---------------------------------------------------------------------
// The ringing alert itself: repeating vibration + wake lock + the
// background system notification, for as long as the call rings.
// ---------------------------------------------------------------------

const VIBRATE_PATTERN: number[] = [450, 250, 450, 250, 450];
const VIBRATE_REPEAT_MS = 2600;

export interface RingingAlert {
  stop: () => void;
}

export function startRingingAlert(options: {
  title: string;
  body: string;
  tag: string;
}): RingingAlert {
  let stopped = false;

  // --- Repeating vibration for the whole ring -----------------------
  const buzz = () => {
    try {
      navigator.vibrate?.(VIBRATE_PATTERN);
    } catch {
      // vibration is best-effort
    }
  };
  buzz();
  const buzzTimer = window.setInterval(buzz, VIBRATE_REPEAT_MS);

  // --- System notification while the app is not in front ------------
  let notification: Notification | null = null;
  const closeNotification = () => {
    try {
      notification?.close();
    } catch {
      // ignore
    }
    notification = null;
  };
  const syncNotification = () => {
    if (stopped) return;
    const hidden = typeof document !== "undefined" && document.hidden;
    if (hidden && !notification) {
      try {
        if (
          "Notification" in window &&
          Notification.permission === "granted"
        ) {
          notification = new Notification(
            options.title,
            {
              body: options.body,
              tag: options.tag,
              icon: icon192,
              badge: icon192,
              vibrate: VIBRATE_PATTERN,
              requireInteraction: true,
            } as NotificationOptions,
          );
          notification.onclick = () => {
            try {
              window.focus();
            } catch {
              // ignore
            }
            closeNotification();
          };
        }
      } catch {
        // notifications refused by this browser — the ringtone and
        // vibration above still run
      }
    } else if (!hidden) {
      // The app is in front: the full-screen overlay takes over.
      closeNotification();
    }
  };

  // --- Screen wake lock while ringing -------------------------------
  let wakeLock: WakeLockSentinelLike | null = null;
  let wakeWanted = true;
  const acquireWakeLock = async () => {
    if (!wakeWanted || stopped) return;
    if (typeof document !== "undefined" && document.hidden) return;
    try {
      const nav = navigator as Navigator & NavigatorWithWakeLock;
      if (!nav.wakeLock) return;
      wakeLock = await nav.wakeLock.request("screen");
      wakeLock.addEventListener?.("release", () => {
        wakeLock = null;
      });
    } catch {
      // the phone refused to keep the screen on — nothing else to do
    }
  };
  void acquireWakeLock();

  const onVisibilityChange = () => {
    syncNotification();
    if (document.visibilityState === "visible") void acquireWakeLock();
  };
  syncNotification();
  document.addEventListener("visibilitychange", onVisibilityChange);

  return {
    stop: () => {
      stopped = true;
      wakeWanted = false;
      window.clearInterval(buzzTimer);
      try {
        navigator.vibrate?.(0);
      } catch {
        // ignore
      }
      document.removeEventListener("visibilitychange", onVisibilityChange);
      closeNotification();
      if (wakeLock) {
        const lock = wakeLock;
        wakeLock = null;
        void lock.release().catch(() => {});
      }
    },
  };
}

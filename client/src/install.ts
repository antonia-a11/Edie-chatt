// "Add to home screen" (installable web app) support.
//
// What this gives Ediechatt, exactly like a store app such as TikTok:
//  - a standard-size icon on the phone's home screen (the phone itself
//    decides the launcher size; the app only has to ship proper icons —
//    192 px, 512 px and a maskable 512 px: a real-looking phone with
//    a gold frame, a neon-pink display and the name "Ediechat" right
//    in the centre of the display, as the owner asked — not grey), and
//  - tapping that icon opens Ediechatt on the WHOLE screen, with no
//    browser address bar or browser buttons (the web app manifest asks
//    for fullscreen, falling back to standalone).
//
// How it is wired: the manifest cannot be a static file here, because
// the bundler renames every asset with a content hash, so a static
// manifest could never name its icon files. Instead the manifest is
// built at startup from the real bundled icon URLs and handed to the
// browser as a Blob URL — the standard way to ship a manifest whose
// icon paths are only known after bundling. iPhones do not read web
// manifests at all; for them index.html carries the apple-touch-icon
// and the apple-mobile-web-app-* meta tags, which do the same job
// (full-screen launch from the home-screen icon).
//
// Honest limits of this shell: Ediechatt runs inside Muse's sandboxed
// frame, and a page inside a frame cannot be installed — the install
// works when Ediechatt is opened directly in the phone's browser
// (Chrome / Safari), which is also how it will run once it lives on
// its own server. The settings panel therefore shows the manual steps
// as a fallback when the browser offers no install button.
//
// One icon only: the panel used to show the install button AND the
// manual browser-menu steps at the same time, and doing both put
// Ediechatt on the home screen TWICE (the installed app plus a plain
// browser shortcut) — the owner reported exactly that. Three things
// now keep it to a single icon:
//  - the manifest carries a stable `id` (its start URL), so the
//    browser recognises a repeated install as the same app instead
//    of registering a second one;
//  - the settings panel shows ONE way at a time (button when the
//    browser offers it, manual steps only when it does not);
//  - a successful install is remembered on this phone (localStorage),
//    so the panel afterwards says "already added" — with a way back
//    if the icon was deleted — instead of inviting another add.
// iPhones additionally got apple-touch-startup-image links in
// index.html: with a matching launch image, Safari's "Add to Home
// Screen" creates the real app entry rather than a separate web-page
// shortcut next to it.

import { useEffect, useState } from "react";
import icon192 from "./assets/icon-192.png";
import icon512 from "./assets/icon-512.png";
import iconMaskable512 from "./assets/icon-maskable-512.png";
import splash750x1334 from "./assets/splash-750x1334.png";
import splash828x1792 from "./assets/splash-828x1792.png";
import splash1170x2532 from "./assets/splash-1170x2532.png";
import splash1179x2556 from "./assets/splash-1179x2556.png";
import splash1290x2796 from "./assets/splash-1290x2796.png";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferredPrompt: BeforeInstallPromptEvent | null = null;

// "Ediechatt was added from this browser" memory. The browser only
// tells us about an install that happens in THIS session (the
// `appinstalled` event / the prompt's answer); without remembering it,
// the next visit would offer the install all over again and a second
// tap would add a second icon. Stored per browser on the phone; the
// settings panel offers "add again" to clear it when the icon really
// is gone.
const INSTALLED_HINT_KEY = "ediechatt:added-to-home-screen";

function loadInstalledHint(): boolean {
  try {
    return localStorage.getItem(INSTALLED_HINT_KEY) === "1";
  } catch {
    return false;
  }
}

function saveInstalledHint() {
  try {
    localStorage.setItem(INSTALLED_HINT_KEY, "1");
  } catch {
    // storage unavailable — the in-memory flag still covers this session
  }
}

function dropInstalledHint() {
  try {
    localStorage.removeItem(INSTALLED_HINT_KEY);
  } catch {
    // storage unavailable — nothing to clear
  }
}

let installedFlag = loadInstalledHint();
const listeners = new Set<() => void>();

function notify() {
  for (const fn of listeners) fn();
}

/** True when Ediechatt is already running as the installed home-screen
 *  app (opened from its icon, full-screen, no browser chrome). */
export function isRunningInstalled(): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (
      window.matchMedia("(display-mode: fullscreen)").matches ||
      window.matchMedia("(display-mode: standalone)").matches
    ) {
      return true;
    }
  } catch {
    // matchMedia unavailable — fall through to the iOS flag
  }
  return (
    (window.navigator as Navigator & { standalone?: boolean }).standalone ===
    true
  );
}

function absoluteUrl(path: string): string {
  try {
    return new URL(path, document.baseURI).href;
  } catch {
    return path;
  }
}

let manifestUrl: string | null = null;

function buildManifestUrl(): string {
  if (manifestUrl) return manifestUrl;
  const startUrl = absoluteUrl("./");
  const manifest = {
    // The app's stable identity: without an explicit `id` the browser
    // falls back to the start URL, and a start URL that differs even
    // slightly between visits (e.g. opened through a different link)
    // registers as a DIFFERENT app — a second Ediechatt icon on the
    // home screen. Pinning `id` to the start URL keeps every install
    // recognised as this one app.
    id: startUrl,
    name: "Ediechatt",
    short_name: "Ediechatt",
    description:
      "Ediechatt — chaty, videohovory a darčeky. Otvorí sa na celú obrazovku ako bežná aplikácia.",
    lang: "sk",
    start_url: startUrl,
    scope: startUrl,
    display: "fullscreen",
    display_override: ["fullscreen", "standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#eef2fd",
    theme_color: "#0084ff",
    icons: [
      {
        src: absoluteUrl(icon192),
        sizes: "192x192",
        type: "image/png",
        purpose: "any",
      },
      {
        src: absoluteUrl(icon512),
        sizes: "512x512",
        type: "image/png",
        purpose: "any",
      },
      {
        src: absoluteUrl(iconMaskable512),
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
  };
  const blob = new Blob([JSON.stringify(manifest)], {
    type: "application/manifest+json",
  });
  manifestUrl = URL.createObjectURL(blob);
  return manifestUrl;
}

// iOS launch images: [bundled file, media query of the phone size it
// matches]. Injected at startup like the manifest, because the
// bundler renames every asset — a static <link> in index.html could
// never name the real files.
const STARTUP_IMAGES: Array<{ src: string; media: string }> = [
  {
    src: splash750x1334,
    media:
      "(device-width: 375px) and (device-height: 667px) and (-webkit-device-pixel-ratio: 2)",
  },
  {
    src: splash828x1792,
    media:
      "(device-width: 414px) and (device-height: 896px) and (-webkit-device-pixel-ratio: 2)",
  },
  {
    src: splash1170x2532,
    media:
      "(device-width: 390px) and (device-height: 844px) and (-webkit-device-pixel-ratio: 3)",
  },
  {
    src: splash1179x2556,
    media:
      "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)",
  },
  {
    src: splash1290x2796,
    media:
      "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)",
  },
];

function injectStartupImages() {
  if (document.querySelector('link[rel="apple-touch-startup-image"]')) {
    return;
  }
  for (const image of STARTUP_IMAGES) {
    const link = document.createElement("link");
    link.rel = "apple-touch-startup-image";
    link.media = image.media;
    link.href = absoluteUrl(image.src);
    document.head.appendChild(link);
  }
}

/**
 * Injects the web app manifest link and remembers the browser's
 * install offer, so the settings panel can show a real install button.
 * Safe to call once at startup; does nothing outside a browser.
 */
export function setupInstallableApp() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return;
  }
  try {
    if (!document.querySelector('link[rel="manifest"]')) {
      const link = document.createElement("link");
      link.rel = "manifest";
      link.href = buildManifestUrl();
      document.head.appendChild(link);
    }
  } catch {
    // No manifest — the apple-touch-icon in index.html still covers iOS.
  }
  try {
    injectStartupImages();
  } catch {
    // No launch images — iOS still adds the icon, just without the
    // branded launch screen.
  }
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep the browser's own mini-banner away; the app shows its own
    // install button in the settings panel instead.
    event.preventDefault();
    deferredPrompt = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    installedFlag = true;
    saveInstalledHint();
    deferredPrompt = null;
    notify();
  });
}

export interface InstallState {
  /** Already added to the home screen / installed. */
  installed: boolean;
  /** The browser offered a one-tap install prompt (Android Chrome). */
  canPrompt: boolean;
  /** Opens the browser's install prompt; false when none is available. */
  promptInstall: () => Promise<boolean>;
  /** Forgets the remembered "already added" state, so the install
   *  button / steps come back — for when the icon was deleted from
   *  the home screen and the person wants to add Ediechatt again. */
  clearInstalledHint: () => void;
}

export function useInstallState(): InstallState {
  const [, setTick] = useState(0);
  useEffect(() => {
    const fn = () => setTick((n) => n + 1);
    listeners.add(fn);
    return () => {
      listeners.delete(fn);
    };
  }, []);

  return {
    installed: installedFlag || isRunningInstalled(),
    canPrompt: deferredPrompt != null,
    promptInstall: async () => {
      const prompt = deferredPrompt;
      if (!prompt) return false;
      deferredPrompt = null;
      notify();
      try {
        await prompt.prompt();
        const choice = await prompt.userChoice;
        if (choice.outcome === "accepted") {
          installedFlag = true;
          saveInstalledHint();
          notify();
        }
        return true;
      } catch {
        return false;
      }
    },
    clearInstalledHint: () => {
      installedFlag = false;
      dropInstalledHint();
      notify();
    },
  };
}

import { useEffect, useState } from "react";
import logoUrl from "../assets/ediechatt-logo.webp";

// Opening splash: when Ediechatt opens, the whole app first appears
// under the logo — the COMPLETE logo as one picture (the owner's
// chosen logo image: white "Ediechatt" wordmark on a blue background,
// text only, no kitten), shown whole at half size. The app loads
// underneath and the splash fades away on its own; it never needs a
// tap and never comes back during the visit.
//
// One exception: the LOGIN screen. It carries its own "Ediechatt"
// wordmark (the blue pill above "Welcome back"), and the splash logo
// — the same wordmark, centred on the screen — landed right on top
// of it on phones, so the name showed twice, one above the other,
// and stayed doubled while the splash lingered. So when nobody is
// signed in (no stored session token — the same key App.tsx keeps
// the token under) the splash is skipped entirely and the login
// screen shows its wordmark exactly once. Signed-in opens keep the
// splash exactly as before.
const TOKEN_KEY = "messenger-aplikacia-token";

function hasStoredSession(): boolean {
  try {
    return (localStorage.getItem(TOKEN_KEY) ?? "").length > 0;
  } catch {
    return false;
  }
}

export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">(() =>
    hasStoredSession() ? "show" : "gone",
  );

  useEffect(() => {
    let reduced = false;
    try {
      reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch {
      reduced = false;
    }
    const holdMs = reduced ? 500 : 1700;
    const t1 = window.setTimeout(() => setPhase("leaving"), holdMs);
    const t2 = window.setTimeout(() => setPhase("gone"), holdMs + 550);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
    };
  }, []);

  if (phase === "gone") return null;

  return (
    <div
      className={`splash-screen${phase === "leaving" ? " splash-screen-leaving" : ""}`}
      aria-hidden="true"
    >
      <img className="splash-logo" src={logoUrl} alt="" draggable={false} />
    </div>
  );
}

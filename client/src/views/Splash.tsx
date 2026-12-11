import { useEffect, useState } from "react";
import logoUrl from "../assets/ediechatt-logo.webp";

// Opening splash: when Ediechatt opens, the whole app first appears
// under the logo — the COMPLETE logo as one picture (the owner's
// chosen logo image: white "Ediechatt" wordmark on a blue background,
// text only, no kitten), shown whole at half size. The app loads
// underneath and the splash fades away on its own; it never needs a
// tap and never comes back during the visit.
export function SplashScreen() {
  const [phase, setPhase] = useState<"show" | "leaving" | "gone">("show");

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

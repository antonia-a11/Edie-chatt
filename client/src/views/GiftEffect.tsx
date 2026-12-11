import { useEffect, useRef, type CSSProperties } from "react";
import { Heart, Sparkles, Star } from "lucide-react";
import {
GIFT_ICONS,
banknoteImage,
formatEur,
type GiftDef,
} from "../lib";
import { playGiftSound } from "../sound";
import { giftNameFor, localeOf } from "../i18n-ui";
import { useSettings } from "../settings";

// Deterministic particle layouts so every gift celebration looks composed.
const PARTICLES: {
  left: number;
  delay: number;
  size: number;
  drift: number;
  kind: "heart" | "star" | "sparkle";
}[] = [
  { left: 10, delay: 0.0, size: 20, drift: 26, kind: "heart" },
  { left: 20, delay: 0.25, size: 15, drift: -18, kind: "star" },
  { left: 32, delay: 0.1, size: 22, drift: 14, kind: "sparkle" },
  { left: 44, delay: 0.35, size: 16, drift: -26, kind: "heart" },
  { left: 55, delay: 0.05, size: 19, drift: 20, kind: "star" },
  { left: 66, delay: 0.3, size: 15, drift: -12, kind: "sparkle" },
  { left: 76, delay: 0.15, size: 21, drift: 24, kind: "heart" },
  { left: 87, delay: 0.4, size: 16, drift: -22, kind: "star" },
  { left: 26, delay: 0.5, size: 14, drift: 10, kind: "sparkle" },
  { left: 60, delay: 0.55, size: 14, drift: -16, kind: "heart" },
  { left: 82, delay: 0.6, size: 13, drift: 12, kind: "sparkle" },
  { left: 15, delay: 0.65, size: 13, drift: -10, kind: "star" },
];

const CONFETTI: {
  left: number;
  delay: number;
  w: number;
  h: number;
  color: string;
}[] = [
  { left: 6, delay: 0.05, w: 8, h: 13, color: "#F43F8E" },
  { left: 16, delay: 0.3, w: 7, h: 11, color: "#0084FF" },
  { left: 28, delay: 0.15, w: 9, h: 12, color: "#FFB020" },
  { left: 40, delay: 0.45, w: 7, h: 10, color: "#7B61FF" },
  { left: 52, delay: 0.1, w: 8, h: 13, color: "#2FBF71" },
  { left: 63, delay: 0.35, w: 7, h: 11, color: "#F43F8E" },
  { left: 74, delay: 0.2, w: 9, h: 12, color: "#0084FF" },
  { left: 85, delay: 0.5, w: 7, h: 10, color: "#FFB020" },
  { left: 93, delay: 0.25, w: 8, h: 12, color: "#7B61FF" },
  { left: 47, delay: 0.6, w: 6, h: 10, color: "#F43F8E" },
];

const PARTICLE_ICONS = { heart: Heart, star: Star, sparkle: Sparkles };

function Particles({ color }: { color: string }) {
  return (
    <>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {CONFETTI.map((c, i) => (
          <span
            key={i}
            className="fx-confetti absolute rounded-[2px]"
            style={{
              left: `${c.left}%`,
              top: "-4%",
              width: c.w,
              height: c.h,
              background: c.color,
              animationDelay: `${c.delay}s`,
            }}
          />
        ))}
      </div>
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        {PARTICLES.map((p, i) => {
          const PIcon = PARTICLE_ICONS[p.kind];
          return (
            <span
              key={i}
              className="fx-particle absolute"
              style={
                {
                  left: `${p.left}%`,
                  bottom: "20%",
                  color,
                  animationDelay: `${p.delay}s`,
                  "--drift": `${p.drift}px`,
                } as CSSProperties
              }
            >
              <PIcon size={p.size} fill="currentColor" strokeWidth={0} />
            </span>
          );
        })}
      </div>
    </>
  );
}

/**
 * Full-screen gift celebration with the modern-music jingle. Banknote
 * gifts — the only gifts in the catalog — flip in full-screen in 3D.
 * Any other gift card (a gift sent before the other gifts were
 * removed) pops into the centre with radiating rings. Tap anywhere
 * to skip.
 */
export function GiftEffect({
  gift,
  onDone,
}: {
  gift: GiftDef;
  onDone: () => void;
}) {
  const { tu, lang } = useSettings();
  const giftName = giftNameFor(lang, gift.id, gift.name);
  const image = banknoteImage(gift.id);
  const isBanknote = image != null;

  // The celebration runs exactly once per gift and always ends on
  // its own. onDone is read through a ref, never an effect
  // dependency: every parent passes a fresh inline callback and the
  // chat/hotel/room screens re-render on their 3-second message
  // poll — with onDone in the dependencies each poll restarted the
  // jingle and reset the closing timer before it could fire, so
  // the banknote stuck on screen, the picture jumped and the sound
  // never stopped. Finishing (timer or tap) also silences the
  // jingle at once.
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  const stopSoundRef = useRef<(() => void) | null>(null);
  const finishedRef = useRef(false);
  const finish = () => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    stopSoundRef.current?.();
    stopSoundRef.current = null;
    onDoneRef.current();
  };

  useEffect(() => {
    finishedRef.current = false;
    stopSoundRef.current = playGiftSound(isBanknote ? "banknote" : "classic");
    const t = setTimeout(finish, isBanknote ? 3050 : 2450);
    return () => {
      clearTimeout(t);
      stopSoundRef.current?.();
      stopSoundRef.current = null;
    };
    // One run per gift shown; finish/onDone stay stable via refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gift.id, isBanknote]);

  if (isBanknote) {
    return (
      <div
        className="fx-overlay-banknote fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-black/70 backdrop-blur-[3px]"
        role="status"
        aria-label={tu("banknoteSentAria", { name: giftName })}
        onClick={finish}
      >
        <Particles color={gift.color} />
        <div className="relative flex w-full flex-col items-center px-5">
          <div className="banknote-stage w-full max-w-xl">
            <img
              src={image}
              alt={tu("banknoteAlt", { name: giftName })}
              className="fx-banknote w-full"
              draggable={false}
            />
          </div>
          <p className="fx-pop mt-8 text-center text-3xl font-black text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.6)]">
            {tu("banknoteSentFx", { name: giftName })}
          </p>
          <p className="fx-pop text-center text-lg font-bold text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.6)]">
            {gift.eurCents != null ? `${formatEur(gift.eurCents)} · ` : ""}
            {gift.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")}
          </p>
        </div>
      </div>
    );
  }

  const Icon = GIFT_ICONS[gift.icon] ?? Sparkles;
  return (
    <div
      className="fx-overlay fixed inset-0 z-[60] flex items-center justify-center overflow-hidden bg-black/35"
      role="status"
      aria-label={tu("giftSentAria", { name: giftName })}
      onClick={finish}
    >
      <Particles color={gift.color} />
      <div className="relative flex flex-col items-center px-6">
        <div className="relative flex items-center justify-center">
          <span
            className="fx-ring absolute h-36 w-36 rounded-full border-4"
            style={{ borderColor: gift.color }}
            aria-hidden="true"
          />
          <span
            className="fx-ring absolute h-36 w-36 rounded-full border-4"
            style={{ borderColor: gift.color, animationDelay: "0.5s" }}
            aria-hidden="true"
          />
          <span
            className="fx-ring absolute h-36 w-36 rounded-full border-4"
            style={{ borderColor: gift.color, animationDelay: "1s" }}
            aria-hidden="true"
          />
          <div
            className="fx-pop flex h-36 w-36 items-center justify-center rounded-full shadow-2xl"
            style={{ background: gift.bg, color: gift.color }}
          >
            <Icon size={78} strokeWidth={1.5} />
          </div>
        </div>
        <p className="fx-pop mt-6 text-center text-2xl font-black text-white drop-shadow-[0_2px_10px_rgba(0,0,0,0.45)]">
          {tu("giftSentFx")}
        </p>
        <p className="fx-pop text-center text-lg font-bold text-white/90 drop-shadow-[0_2px_8px_rgba(0,0,0,0.45)]">
          {giftName} · {gift.coins} {tu("coinsWord")}
        </p>
      </div>
    </div>
  );
}

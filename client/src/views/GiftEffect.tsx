import {
useCallback,
useEffect,
useRef,
useState,
type CSSProperties,
} from "react";
import { Coins, Diamond, Heart, Sparkles, Star } from "lucide-react";
import {
GIFT_ICONS,
banknoteImage,
formatBrilianty,
formatEur,
type GiftDef,
type LiveGiftEvent,
} from "../lib";
import { playGiftSound, playLionRoar } from "../sound";
import lionRunImage from "../assets/edie-lev-beh.webp";
import lionRoarImage from "../assets/edie-lev-rev.webp";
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
    // Our lion roars wherever he is sent, chat included. The jingle
    // stops as the roar begins so nothing masks it — the roar is
    // the sound of this gift.
    const roar =
      gift.id === "lev-ediechatt"
        ? window.setTimeout(() => {
            stopSoundRef.current?.();
            stopSoundRef.current = playLionRoar();
          }, 650)
        : null;
    const t = setTimeout(
      finish,
      gift.id === "lev-ediechatt" ? 3400 : isBanknote ? 3050 : 2450,
    );
    return () => {
      clearTimeout(t);
      if (roar != null) window.clearTimeout(roar);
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

/**
 * How long a live gift fills the screen, by the banknote's face
 * value — like the big gifts in a TikTok live (the lion): the
 * bigger the gift, the longer and grander the effect. Every
 * Ediechatt gift is a banknote of 10–500 €, so every live gift
 * gets the full-screen treatment.
 */
export function liveGiftDurationMs(coins: number): number {
  if (coins >= 40000) return 7200; // 400–500 € — the lion moment
  if (coins >= 20000) return 5800; // 200–350 €
  if (coins >= 6000) return 4600; // 60–150 €
  return 3600; // 10–50 €
}

/**
 * The queue of live gifts waiting for their full-screen moment.
 * Gifts play one after another, never on top of each other and
 * never dropped just because two arrived in the same poll. Each
 * gift plays exactly once per screen (the sender's own copy from
 * the send response and the same gift arriving again through the
 * poll are one), and a gift from before this screen joined the
 * broadcast never replays — joining a live must not unleash the
 * whole gift history over the picture.
 */
export function useLiveGiftQueue() {
  const [queue, setQueue] = useState<LiveGiftEvent[]>([]);
  const seenRef = useRef(new Set<number>());
  const enqueue = useCallback((events: LiveGiftEvent[]) => {
    const now = Date.now();
    const fresh = events.filter((e) => {
      if (seenRef.current.has(e.id)) return false;
      seenRef.current.add(e.id);
      const sentAt = Date.parse(e.createdAt);
      return Number.isNaN(sentAt) || now - sentAt < 25000;
    });
    if (fresh.length > 0) setQueue((q) => [...q, ...fresh]);
  }, []);
  const done = useCallback(() => setQueue((q) => q.slice(1)), []);
  return { current: queue[0] ?? null, enqueue, done };
}

// Mini banknotes raining around the big one, denser for bigger
// gifts. Deterministic layout, like the particles above.
const LIVE_GIFT_RAIN: { left: number; delay: number; width: number }[] = [
  { left: 4, delay: 0.1, width: 74 },
  { left: 16, delay: 0.7, width: 56 },
  { left: 27, delay: 0.3, width: 88 },
  { left: 39, delay: 1.0, width: 60 },
  { left: 50, delay: 0.5, width: 80 },
  { left: 61, delay: 0.15, width: 58 },
  { left: 72, delay: 0.85, width: 86 },
  { left: 83, delay: 0.4, width: 62 },
  { left: 92, delay: 0.65, width: 76 },
  { left: 10, delay: 1.5, width: 64 },
  { left: 33, delay: 1.8, width: 70 },
  { left: 56, delay: 1.35, width: 66 },
  { left: 78, delay: 1.65, width: 72 },
  { left: 45, delay: 2.1, width: 58 },
  { left: 21, delay: 2.4, width: 80 },
  { left: 67, delay: 2.25, width: 64 },
  { left: 88, delay: 2.55, width: 68 },
  { left: 2, delay: 2.8, width: 60 },
];

/**
 * A gift sent during a live broadcast fills the whole screen —
 * and it shows THE GIFT THAT WAS SENT, never another one: a
 * banknote gift shows that banknote big in the middle with
 * banknotes raining around it, and only the lion gift shows our
 * own Ediechatt lion (a crown on his head and a golden cape on
 * his back) running across the screen in 3D while the jungle
 * animals approach behind him, then alone, filling the whole
 * screen, roaring with expanding sound rings. The lion's roar
 * sounds only for the lion; a banknote plays the banknote jingle
 * alone. The caption says who sent the gift to whom, how many
 * coins it adds and how many brilianty it brought.
 * Everyone in the live sees the same effect — the sender, both
 * broadcasters and every viewer — and when it ends the clean
 * live screen (only the broadcasters, chat and Menu) is back.
 * It never intercepts taps, so the chat and the Menu stay usable
 * underneath while it plays.
 */
export function LiveGiftEffect({
  event,
  onDone,
}: {
  event: LiveGiftEvent;
  onDone: () => void;
}) {
  const { tu, lang } = useSettings();
  const giftName = giftNameFor(lang, event.giftId, event.giftName);
  const image = banknoteImage(event.giftId);
  // The lion appears ONLY when the lion gift itself was sent. A
  // banknote gift shows the banknote — before this, every live
  // gift played the lion, banknotes included.
  const isLion = event.giftId === "lev-ediechatt";
  const durationMs = liveGiftDurationMs(event.coins);
  const rainCount =
    event.coins >= 40000
      ? 18
      : event.coins >= 20000
        ? 14
        : event.coins >= 6000
          ? 10
          : 6;

  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  useEffect(() => {
    const stops: (() => void)[] = [playGiftSound("banknote")];
    const timers: number[] = [];
    if (isLion) {
      // The lion appears alone halfway through — that is when he
      // roars. He stays on screen long enough for a second roar
      // before he leaves. A banknote gift never roars.
      timers.push(
        window.setTimeout(() => {
          // Silence the jingle first so the roar stands alone.
          stops[0]?.();
          stops.push(playLionRoar());
        }, Math.round(durationMs * 0.5)),
      );
      if (durationMs >= 5800) {
        timers.push(
          window.setTimeout(
            () => stops.push(playLionRoar()),
            durationMs - 2300,
          ),
        );
      }
    }
    const t = window.setTimeout(() => onDoneRef.current(), durationMs);
    return () => {
      window.clearTimeout(t);
      for (const timer of timers) window.clearTimeout(timer);
      for (const stop of stops) stop();
    };
    // One run per gift shown (the parent keys by gift id).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [event.id]);

  return (
    <div
      className="live-gift-overlay pointer-events-none fixed inset-0 z-[90] overflow-hidden"
      style={{ animationDuration: `${durationMs}ms` }}
      role="status"
      aria-label={tu("liveGiftSent", {
        sender: event.senderName,
        gift: giftName,
        recipient: event.recipientName,
      })}
    >
      <div className="live-gift-3d absolute inset-0" aria-hidden="true">
        {isLion ? (
          <>
            {/* First the run: our lion with his crown and golden cape
                races across the screen in 3D while the jungle animals
                approach behind him — the camera sweeps from the lion
                to the animals and pushes in as they come closer. */}
            <img
              src={lionRunImage}
              alt=""
              draggable={false}
              className="live-gift-lion-run absolute inset-0 h-full w-full object-cover"
              style={{ animationDuration: `${durationMs}ms` }}
            />
            {/* Then the lion alone, filling the whole screen, roaring. */}
            <img
              src={lionRoarImage}
              alt=""
              draggable={false}
              className="live-gift-lion-roar absolute inset-0 h-full w-full object-cover"
              style={{ animationDuration: `${durationMs}ms` }}
            />
          </>
        ) : (
          image && (
            /* A banknote gift shows THE BANKNOTE that was sent,
               big in the middle of the screen, flipping in 3D —
               never the lion. */
            <div className="absolute inset-0 flex items-center justify-center px-5 pb-36">
              <div className="banknote-stage w-full max-w-xl">
                <img
                  src={image}
                  alt=""
                  draggable={false}
                  className="fx-banknote w-full drop-shadow-[0_18px_40px_rgba(0,0,0,0.65)]"
                />
              </div>
            </div>
          )
        )}
        <div
          className="live-gift-glow absolute left-1/2 top-1/2 h-[130vmin] w-[130vmin] -translate-x-1/2 -translate-y-1/2 rounded-full"
          style={{ animationDuration: `${durationMs}ms` }}
        />
        {/* Sound rings bursting from the roaring mouth — lion only. */}
        {isLion &&
          [0, 0.45, 0.9].map((delay) => (
            <span
              key={delay}
              className="live-gift-roar-ring absolute left-1/2 top-[60%] h-40 w-40 rounded-full border-4 border-amber-300/80"
              style={{
                animationDelay: `${Math.round(durationMs * 0.52) + delay * 1000}ms`,
              }}
            />
          ))}
        {image &&
          LIVE_GIFT_RAIN.slice(0, rainCount).map((r, i) => (
            <img
              key={i}
              src={image}
              alt=""
              draggable={false}
              className="live-gift-rain absolute top-0 rounded-md shadow-2xl"
              style={{
                left: `${r.left}%`,
                width: r.width,
                animationDelay: `${Math.round(durationMs * 0.45) + r.delay * 700}ms`,
                animationDuration: `${Math.max(durationMs * 0.55 - r.delay * 700, 1400)}ms`,
              }}
            />
          ))}
        <Particles color="#ffd23f" />
      </div>
      <div
        className="live-gift-caption absolute inset-x-0 bottom-32 flex justify-center px-4"
        style={{ animationDuration: `${durationMs}ms` }}
      >
        <p className="flex max-w-full items-center gap-3 rounded-3xl bg-black/70 py-2.5 pl-3 pr-5 text-center text-base font-extrabold leading-tight text-white shadow-2xl">
          {image && (
            <img
              src={image}
              alt=""
              aria-hidden="true"
              draggable={false}
              className="h-10 w-auto shrink-0 rounded-md shadow"
            />
          )}
          <span>
          {tu("liveGiftSent", {
            sender: event.senderName,
            gift: giftName,
            recipient: event.recipientName,
          })}
          <span className="mt-0.5 flex items-center justify-center gap-1 text-amber-300">
            <Coins size={16} className="shrink-0" />
            +{formatBrilianty(event.coins)} {tu("coinsWord")}
          </span>
          <span className="mt-0.5 flex items-center justify-center gap-1 text-cyan-300">
            <Diamond size={16} className="shrink-0" />
            {tu("liveGiftBrilianty", {
              count: formatBrilianty(event.brilianty),
            })}
          </span>
          </span>
        </p>
      </div>
    </div>
  );
}

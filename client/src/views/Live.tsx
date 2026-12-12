import {
useCallback,
useEffect,
useRef,
useState,
type CSSProperties,
type TouchEvent as ReactTouchEvent,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
Coins,
Crown,
Diamond,
Eye,
Gift,
Heart,
Menu as MenuIcon,
Radio,
Send,
Swords,
Trophy,
Video,
VideoOff,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
banknoteImage,
formatCallTimer,
formatBrilianty,
formatEur,
type CurrentUser,
type LiveBroadcast,
type LiveComment,
type LiveDuel,
type LiveLike,
type LiveParticipant,
} from "../lib";
import { LivePeerManager } from "../livePeer";
import {
playDuelCountdownTick,
playDuelLeadChangeSound,
playDuelStartSound,
playFireworksSound,
playGiftSound,
} from "../sound";
import { profileSummary } from "../profileInfo";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { LiveGiftEffect, useLiveGiftQueue } from "./GiftEffect";

const FIELDS = actionFields<typeof Actions>();

export function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-red-600 px-1.5 py-0.5 text-[11px] font-black uppercase tracking-wide text-white">
      <Radio size={12} />
      Live
    </span>
  );
}

/**
 * The duel countdown, ticking locally between polls and anchored
 * to the server's remaining seconds so every phone counts the
 * same. Fractional, so the two-sided timer bar below can move
 * smoothly toward the middle instead of jumping once a second.
 */
function useDuelRemaining(duel: LiveDuel): number {
  const [remaining, setRemaining] = useState(duel.remainingSec);
  useEffect(() => {
    setRemaining(duel.remainingSec);
    if (duel.status !== "active" && duel.status !== "pending") return;
    const startRemaining = duel.remainingSec;
    const startAt = Date.now();
    const id = window.setInterval(() => {
      setRemaining(
        Math.max(0, startRemaining - (Date.now() - startAt) / 1000),
      );
    }, 100);
    return () => window.clearInterval(id);
  }, [duel.id, duel.status, duel.remainingSec]);
  return remaining;
}

/**
 * The duel timer (časomiera) runs from BOTH sides at once, as the
 * owner asked: the left person's bar grows from the left edge and
 * the right person's bar grows from the right edge, the two tips
 * approach each other the whole duel and meet exactly in the
 * middle when the agreed time runs out.
 */
function DuelTimerBar({
  duel,
  remaining,
}: {
  duel: LiveDuel;
  remaining: number;
}) {
  const totalSec = Math.max(duel.durationMinutes * 60, 1);
  const progress =
    duel.status === "finished"
      ? 1
      : Math.min(1, Math.max(0, 1 - remaining / totalSec));
  const half = `${progress * 50}%`;
  const finalSeconds = duel.status === "active" && remaining <= 10;
  return (
    <div
      className={`relative mt-1 h-2.5 w-full overflow-hidden rounded-full bg-white/15 ${
        finalSeconds ? "duel-timer-final" : ""
      }`}
      aria-hidden="true"
    >
      <div
        className="absolute inset-y-0 left-0 rounded-r-full bg-gradient-to-r from-rose-700 via-rose-500 to-amber-300 shadow-[0_0_10px_rgba(244,63,94,0.9)] transition-[width] duration-150 ease-linear"
        style={{ width: half }}
      />
      <div
        className="absolute inset-y-0 right-0 rounded-l-full bg-gradient-to-l from-sky-700 via-sky-500 to-amber-300 shadow-[0_0_10px_rgba(14,165,233,0.9)] transition-[width] duration-150 ease-linear"
        style={{ width: half }}
      />
      <div className="absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 bg-white/80" />
      {duel.status === "active" && remaining <= 1 && (
        <div className="absolute left-1/2 top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-amber-200 shadow-[0_0_14px_6px_rgba(255,210,63,0.95)]" />
      )}
    </div>
  );
}

/**
 * Which side gets the WIN mark right now: in the last second of
 * the duel (and after it ends) the person with more coins — the
 * winner — is marked WIN on their side of the screen. A draw
 * marks nobody.
 */
function duelWinSide(
  duel: LiveDuel,
  remaining: number,
): "challenger" | "opponent" | null {
  if (duel.status === "finished") {
    if (duel.winnerUserId == null) return null;
    return duel.winnerUserId === duel.challengerUserId
      ? "challenger"
      : "opponent";
  }
  if (duel.status !== "active" || remaining > 1) return null;
  if (duel.challengerScoreCoins > duel.opponentScoreCoins)
    return "challenger";
  if (duel.opponentScoreCoins > duel.challengerScoreCoins) return "opponent";
  return null;
}

function DuelWinBadge() {
  const { tu } = useSettings();
  return (
    <span
      className="duel-win-badge inline-flex items-center gap-1.5 rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-1 text-2xl font-black uppercase leading-none tracking-widest text-black shadow-[0_0_24px_rgba(251,191,36,0.95)]"
      role="status"
      aria-label={tu("duelWin")}
    >
      <Trophy size={22} className="shrink-0" />
      {tu("duelWin")}
    </span>
  );
}

/**
 * The beautiful fireworks for the duel winner, exploding directly
 * in the winner's own window (okienko): in the duel's last second,
 * as the two timer lines approach each other and meet in the
 * middle, the first burst explodes over the winner's picture and
 * more rockets follow for a few seconds — peonies, golden willows,
 * rings and a heart — with the boom and crackle of a real firework
 * show. A draw explodes for nobody. It fires once per duel, only
 * on a screen that saw the duel running (opening a broadcast whose
 * duel already ended does not replay it), and `sideForWinner` says
 * which half of the top picture is the winner's window on this
 * screen, so the fireworks always stand in his window, never over
 * the whole display.
 */
export function DuelWinnerFireworks({
  duel,
  sideForWinner,
}: {
  duel: LiveDuel;
  sideForWinner: (winnerUserId: number) => "left" | "right";
}) {
  const { tu } = useSettings();
  const remaining = useDuelRemaining(duel);
  const winSide = duelWinSide(duel, remaining);
  const winnerUserId =
    winSide === "challenger"
      ? duel.challengerUserId
      : winSide === "opponent"
        ? duel.opponentUserId
        : null;
  const [burst, setBurst] = useState<{
    duelId: number;
    winnerUserId: number;
    winnerName: string;
  } | null>(null);
  const seenActiveRef = useRef<number | null>(null);
  const firedRef = useRef<number | null>(null);
  useEffect(() => {
    if (duel.status === "active") seenActiveRef.current = duel.id;
    if (
      winnerUserId != null &&
      seenActiveRef.current === duel.id &&
      firedRef.current !== duel.id
    ) {
      firedRef.current = duel.id;
      setBurst({
        duelId: duel.id,
        winnerUserId,
        winnerName:
          winSide === "challenger" ? duel.challengerName : duel.opponentName,
      });
      playFireworksSound();
    }
  }, [duel, winSide, winnerUserId]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const burstKey = burst ? `${burst.duelId}:${burst.winnerUserId}` : null;
  useEffect(() => {
    if (!burstKey) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let w = 0;
    let h = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      w = Math.max(1, rect.width);
      h = Math.max(1, rect.height);
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();

    interface Spark {
      x: number;
      y: number;
      px: number;
      py: number;
      vx: number;
      vy: number;
      life: number;
      maxLife: number;
      hue: number;
      size: number;
      gravity: number;
      drag: number;
      twinkle: number;
      crackle: boolean;
    }
    interface Rocket {
      x: number;
      y: number;
      vy: number;
      targetY: number;
      hue: number;
      kind: number;
    }
    interface Flash {
      x: number;
      y: number;
      r: number;
      life: number;
      hue: number;
    }
    const sparks: Spark[] = [];
    const rockets: Rocket[] = [];
    const flashes: Flash[] = [];
    // Gold, rose, cyan, violet, emerald, orange, pink, blue.
    const HUES = [45, 345, 190, 265, 150, 25, 320, 215];
    let hueIdx = Math.floor(Math.random() * HUES.length);
    const nextHue = () => HUES[hueIdx++ % HUES.length] ?? 45;
    const unit = () => Math.min(w, h) / 220;

    const explode = (x: number, y: number, kind: number, hue: number) => {
      const u = unit();
      flashes.push({ x, y, r: 34 * u, life: 1, hue });
      const add = (
        vx: number,
        vy: number,
        life: number,
        sparkHue: number,
        size: number,
        gravity: number,
        drag: number,
        crackle: boolean,
      ) => {
        sparks.push({
          x,
          y,
          px: x,
          py: y,
          vx,
          vy,
          life,
          maxLife: life,
          hue: sparkHue,
          size,
          gravity,
          drag,
          twinkle: Math.random() * Math.PI * 2,
          crackle,
        });
      };
      if (kind === 1) {
        // Golden willow: slow, long-lived trails raining down.
        for (let i = 0; i < 110; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = (0.35 + Math.random() * 0.85) * 2.5 * u;
          add(
            Math.cos(a) * sp,
            Math.sin(a) * sp - 0.5 * u,
            2.4 + Math.random() * 1.1,
            42 + Math.random() * 10,
            1.7,
            0.032 * u,
            0.012,
            false,
          );
        }
      } else if (kind === 2) {
        // A clean ring, then a second smaller ring inside it.
        for (const [count, sp, life] of [
          [72, 3.1, 1.5],
          [44, 1.9, 1.3],
        ] as const) {
          for (let i = 0; i < count; i++) {
            const a = (i / count) * Math.PI * 2;
            add(
              Math.cos(a) * sp * u,
              Math.sin(a) * sp * u,
              life + Math.random() * 0.25,
              hue + (Math.random() * 24 - 12),
              1.9,
              0.02 * u,
              0.016,
              true,
            );
          }
        }
      } else if (kind === 3) {
        // A heart of sparks for the winner.
        for (let i = 0; i < 90; i++) {
          const t = (i / 90) * Math.PI * 2;
          const hx = 16 * Math.pow(Math.sin(t), 3);
          const hy =
            13 * Math.cos(t) -
            5 * Math.cos(2 * t) -
            2 * Math.cos(3 * t) -
            Math.cos(4 * t);
          add(
            hx * 0.16 * u,
            -hy * 0.16 * u,
            1.7 + Math.random() * 0.4,
            340 + Math.random() * 18,
            2,
            0.014 * u,
            0.02,
            true,
          );
        }
      } else {
        // Peony: a full round burst, white-hot core sparks mixed in.
        for (let i = 0; i < 150; i++) {
          const a = Math.random() * Math.PI * 2;
          const sp = Math.sqrt(Math.random()) * 3.4 * u;
          const core = Math.random() < 0.16;
          add(
            Math.cos(a) * sp,
            Math.sin(a) * sp,
            1.3 + Math.random() * 0.9,
            core ? 48 : hue + (Math.random() * 36 - 18),
            core ? 2.2 : 1.8,
            0.026 * u,
            0.018,
            true,
          );
        }
      }
    };
    const launch = (kind: number) => {
      rockets.push({
        x: w * (0.22 + Math.random() * 0.56),
        y: h + 4,
        vy: -(h * 0.016 + Math.random() * h * 0.004),
        targetY: h * (0.16 + Math.random() * 0.34),
        hue: nextHue(),
        kind,
      });
    };

    // The show: the first burst explodes at once — that is the
    // duel's last second — then rockets whistle up from the bottom
    // of the winner's window, and a grand finale closes it.
    const schedule: { at: number; run: () => void }[] = [
      { at: 0, run: () => explode(w * 0.5, h * 0.34, 0, nextHue()) },
      { at: 0.12, run: () => explode(w * 0.26, h * 0.2, 2, nextHue()) },
      { at: 0.3, run: () => launch(1) },
      { at: 0.75, run: () => launch(0) },
      { at: 1.2, run: () => launch(3) },
      { at: 1.7, run: () => launch(2) },
      { at: 2.2, run: () => launch(0) },
      { at: 2.65, run: () => launch(1) },
      { at: 3.1, run: () => launch(0) },
      { at: 3.35, run: () => launch(3) },
      {
        at: 3.95,
        run: () => {
          explode(w * 0.5, h * 0.3, 0, nextHue());
          explode(w * 0.24, h * 0.46, 2, nextHue());
          explode(w * 0.76, h * 0.46, 0, nextHue());
        },
      },
    ];
    const DURATION = 5.6;
    let raf = 0;
    let last = performance.now();
    const start = last;
    let firedCount = 0;
    const frame = (now: number) => {
      const elapsed = (now - start) / 1000;
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      if (canvas.getBoundingClientRect().width !== w) resize();
      while (
        firedCount < schedule.length &&
        (schedule[firedCount]?.at ?? Infinity) <= elapsed
      ) {
        schedule[firedCount]?.run();
        firedCount++;
      }
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.clearRect(0, 0, w, h);
      ctx2d.globalCompositeOperation = "lighter";
      ctx2d.lineCap = "round";
      // Golden sparkles twinkling over the winner's whole window
      // for as long as the fireworks show lasts.
      for (let i = 0; i < 42; i++) {
        const sx = ((i * 73.7) % 100) / 100 * w;
        const sy = ((i * 41.3) % 100) / 100 * h;
        const tw = 0.25 + 0.75 * Math.abs(Math.sin(now / 380 + i * 1.7));
        ctx2d.fillStyle = `hsla(46, 100%, 80%, ${0.55 * tw})`;
        ctx2d.beginPath();
        ctx2d.arc(sx, sy, 1 + tw * 1.3, 0, Math.PI * 2);
        ctx2d.fill();
      }
      // Explosion flashes.
      for (let i = flashes.length - 1; i >= 0; i--) {
        const f = flashes[i];
        if (!f) continue;
        f.life -= dt * 3.2;
        if (f.life <= 0) {
          flashes.splice(i, 1);
          continue;
        }
        const grad = ctx2d.createRadialGradient(f.x, f.y, 0, f.x, f.y, f.r);
        grad.addColorStop(
          0,
          `hsla(${f.hue}, 100%, 88%, ${0.75 * f.life})`,
        );
        grad.addColorStop(1, `hsla(${f.hue}, 100%, 60%, 0)`);
        ctx2d.fillStyle = grad;
        ctx2d.beginPath();
        ctx2d.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx2d.fill();
      }
      // Rockets climbing with a sparkling tail.
      for (let i = rockets.length - 1; i >= 0; i--) {
        const r = rockets[i];
        if (!r) continue;
        r.y += r.vy * dt * 60;
        r.vy *= 0.985;
        for (let s = 0; s < 3; s++) {
          sparks.push({
            x: r.x + (Math.random() * 4 - 2),
            y: r.y + Math.random() * 8,
            px: r.x,
            py: r.y + 10,
            vx: Math.random() * 0.5 - 0.25,
            vy: 1 + Math.random(),
            life: 0.35 + Math.random() * 0.3,
            maxLife: 0.6,
            hue: 45,
            size: 1.4,
            gravity: 0.01,
            drag: 0.02,
            twinkle: Math.random() * Math.PI * 2,
            crackle: false,
          });
        }
        ctx2d.fillStyle = `hsl(${r.hue}, 100%, 82%)`;
        ctx2d.beginPath();
        ctx2d.arc(r.x, r.y, 2.4, 0, Math.PI * 2);
        ctx2d.fill();
        if (r.y <= r.targetY || r.vy > -1.2) {
          rockets.splice(i, 1);
          explode(r.x, Math.max(r.y, h * 0.08), r.kind, r.hue);
        }
      }
      // Sparks: glowing trails, gravity, twinkle, crackle at death.
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        if (!s) continue;
        s.life -= dt;
        if (s.life <= 0) {
          sparks.splice(i, 1);
          if (s.crackle && Math.random() < 0.3 && elapsed < DURATION - 0.6) {
            for (let c = 0; c < 4; c++) {
              const a = Math.random() * Math.PI * 2;
              const sp = (0.4 + Math.random() * 0.8) * unit();
              sparks.push({
                x: s.x,
                y: s.y,
                px: s.x,
                py: s.y,
                vx: Math.cos(a) * sp,
                vy: Math.sin(a) * sp,
                life: 0.3 + Math.random() * 0.25,
                maxLife: 0.5,
                hue: 48,
                size: 1.1,
                gravity: 0.02 * unit(),
                drag: 0.03,
                twinkle: Math.random() * Math.PI * 2,
                crackle: false,
              });
            }
          }
          continue;
        }
        s.px = s.x;
        s.py = s.y;
        const dragF = Math.pow(1 - s.drag, dt * 60);
        s.vx *= dragF;
        s.vy = s.vy * dragF + s.gravity * dt * 60;
        s.x += s.vx * dt * 60;
        s.y += s.vy * dt * 60;
        const fade = Math.min(1, s.life / (s.maxLife * 0.55));
        const tw =
          s.life < s.maxLife * 0.45
            ? 0.55 + 0.45 * Math.sin(now / 45 + s.twinkle)
            : 1;
        const alpha = Math.max(0, fade * tw);
        ctx2d.strokeStyle = `hsla(${s.hue}, 100%, ${62 + 26 * fade}%, ${alpha})`;
        ctx2d.lineWidth = s.size * (0.5 + 0.5 * fade);
        ctx2d.beginPath();
        ctx2d.moveTo(s.px - s.vx * 2.2, s.py - s.vy * 2.2);
        ctx2d.lineTo(s.x, s.y);
        ctx2d.stroke();
        ctx2d.fillStyle = `hsla(${s.hue}, 100%, 90%, ${alpha})`;
        ctx2d.beginPath();
        ctx2d.arc(s.x, s.y, s.size * 0.55, 0, Math.PI * 2);
        ctx2d.fill();
      }
      if (elapsed < DURATION || sparks.length > 0 || rockets.length > 0) {
        raf = window.requestAnimationFrame(frame);
      } else {
        setBurst(null);
      }
    };
    if (reduced) {
      // No motion: one still burst over the winner's picture.
      explode(w * 0.5, h * 0.34, 0, nextHue());
      ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx2d.globalCompositeOperation = "lighter";
      for (const s of sparks) {
        ctx2d.fillStyle = `hsla(${s.hue}, 100%, 78%, 0.9)`;
        ctx2d.beginPath();
        ctx2d.arc(s.x + s.vx * 26, s.y + s.vy * 26, 1.8, 0, Math.PI * 2);
        ctx2d.fill();
      }
      const id = window.setTimeout(() => setBurst(null), 2600);
      return () => window.clearTimeout(id);
    }
    raf = window.requestAnimationFrame(frame);
    return () => window.cancelAnimationFrame(raf);
  }, [burstKey]);

  if (!burst || burst.duelId !== duel.id) return null;
  const side = sideForWinner(burst.winnerUserId);
  return (
    <>
      {/* The loser's window dims respectfully while the winner's
          fireworks explode, so all eyes stand on the winner. */}
      <div
        className={`pointer-events-none absolute top-0 z-30 h-1/2 w-1/2 bg-black/50 ${
          side === "left" ? "right-0" : "left-0"
        }`}
        style={{ backdropFilter: "saturate(0.35)" }}
        aria-hidden="true"
      />
      <div
        className={`pointer-events-none absolute top-0 z-40 h-1/2 w-1/2 overflow-hidden ${
          side === "left" ? "left-0" : "right-0"
        }`}
        role="status"
        aria-label={tu("duelFireworks")}
      >
        <div className="duel-winner-frame pointer-events-none absolute inset-0 z-10" aria-hidden="true" />
        <canvas ref={canvasRef} className="h-full w-full" aria-hidden="true" />
        <div className="pointer-events-none absolute inset-x-1 bottom-[16%] z-20 flex flex-col items-center text-center">
          <Crown
            size={34}
            className="duel-winner-name text-amber-300 drop-shadow-[0_0_14px_rgba(255,210,63,1)]"
            aria-hidden="true"
          />
          <span className="duel-winner-name max-w-full truncate text-3xl font-black uppercase tracking-wide text-transparent [background:linear-gradient(180deg,#fff7cc,#ffd23f_55%,#f5a623)] [-webkit-background-clip:text] [background-clip:text] drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
            {burst.winnerName}
          </span>
          <span className="duel-winner-name text-lg font-black uppercase tracking-[0.35em] text-amber-200 drop-shadow-[0_2px_8px_rgba(0,0,0,0.9)]">
            {tu("duelWin")}
          </span>
        </div>
      </div>
    </>
  );
}

/**
 * Better than TikTok: the duel opens with a VS clash over the top
 * half — both names rush in from their own sides and meet in a
 * golden flash with the clash of swords — then the clean duel
 * screen stands as before. It plays once, when this screen sees
 * the duel switch on.
 */
export function DuelStartIntro({ duel }: { duel: LiveDuel }) {
  const { tu } = useSettings();
  const [show, setShow] = useState(false);
  const seenRef = useRef<number | null>(null);
  useEffect(() => {
    if (duel.status !== "active" || seenRef.current === duel.id) return;
    // Only at the true start: a screen joining mid-duel (the agreed
    // time already well run) does not replay the clash.
    if (duel.remainingSec < duel.durationMinutes * 60 - 6) {
      seenRef.current = duel.id;
      return;
    }
    seenRef.current = duel.id;
    setShow(true);
    playDuelStartSound();
    const id = window.setTimeout(() => setShow(false), 2050);
    return () => window.clearTimeout(id);
  }, [duel.id, duel.status, duel.remainingSec, duel.durationMinutes]);
  if (!show) return null;
  return (
    <div
      className="pointer-events-none absolute inset-x-0 top-0 z-40 flex h-1/2 items-center justify-center overflow-hidden"
      role="status"
      aria-label={`${tu("duelBtn")}: ${duel.challengerName} VS ${duel.opponentName}`}
    >
      <div className="absolute inset-0 bg-black/35" aria-hidden="true" />
      <span className="duel-vs-left relative min-w-0 flex-1 truncate pr-2 text-right text-2xl font-black uppercase text-rose-300 drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
        {duel.challengerName}
      </span>
      <span className="duel-vs-clash relative flex shrink-0 flex-col items-center">
        <Swords
          size={44}
          className="text-amber-300 drop-shadow-[0_0_18px_rgba(255,210,63,1)]"
          aria-hidden="true"
        />
        <span className="text-4xl font-black italic tracking-tight text-transparent [background:linear-gradient(180deg,#fff7cc,#ffd23f_55%,#f5a623)] [-webkit-background-clip:text] [background-clip:text] drop-shadow-[0_2px_12px_rgba(0,0,0,0.9)]">
          VS
        </span>
        <span className="text-xs font-black uppercase tracking-[0.3em] text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.95)]">
          {tu("duelBtn")} · {tu("duelMinutes", { minutes: duel.durationMinutes })}
        </span>
      </span>
      <span className="duel-vs-right relative min-w-0 flex-1 truncate pl-2 text-left text-2xl font-black uppercase text-sky-300 drop-shadow-[0_2px_12px_rgba(0,0,0,0.95)]">
        {duel.opponentName}
      </span>
    </div>
  );
}

/**
 * The duel inside a live broadcast, as everyone sees it: while the
 * proposal waits, who challenged whom and for how many minutes;
 * while the duel runs, both names, the gift score of each, the
 * score bar and the countdown of the agreed limit (5, 10, 15 or
 * 20 minutes — the choice the two people made between themselves);
 * when it ends, the winner. Declined, withdrawn and expired
 * proposals show nothing here — the two people in the call get
 * their own note on the call screen.
 */
export function LiveDuelBar({ duel }: { duel: LiveDuel }) {
  const { tu } = useSettings();
  const remaining = useDuelRemaining(duel);
  // The winner fanfare, once, at the moment a running duel finishes
  // in front of this screen — not when opening a broadcast whose
  // duel already ended.
  const prevStatusRef = useRef(duel.status);
  useEffect(() => {
    if (prevStatusRef.current === "active" && duel.status === "finished") {
      playGiftSound("banknote");
    }
    prevStatusRef.current = duel.status;
  }, [duel.status]);

  if (
    duel.status === "declined" ||
    duel.status === "cancelled" ||
    duel.status === "expired"
  ) {
    return null;
  }

  if (duel.status === "pending") {
    return (
      <div
        className="flex w-full max-w-md items-center gap-2 rounded-3xl bg-black/60 px-3.5 py-2.5 text-white shadow-xl"
        role="status"
        aria-label={tu("duelTitle")}
      >
        <Swords size={20} className="shrink-0 text-amber-300" />
        <span className="min-w-0 flex-1 text-sm font-extrabold leading-snug">
          {duel.challengerName} — {duel.opponentName}
          <span className="block font-bold text-white/75">
            {tu("duelPendingNote", { minutes: duel.durationMinutes })}
          </span>
        </span>
        <span className="shrink-0 font-mono text-base font-black tabular-nums">
          {formatCallTimer(Math.ceil(remaining))}
        </span>
      </div>
    );
  }

  const total = duel.challengerScoreCoins + duel.opponentScoreCoins;
  const challengerPct =
    total > 0 ? (duel.challengerScoreCoins / total) * 100 : 50;
  const finished = duel.status === "finished";
  const winSide = duelWinSide(duel, remaining);
  const coinsMoved =
    finished &&
    (duel.challengerCreditedCoins > 0 || duel.opponentCreditedCoins > 0);
  return (
    <div
      className="w-full max-w-md rounded-3xl bg-black/60 px-3.5 py-2.5 text-white shadow-xl"
      role="status"
      aria-label={tu("duelTitle")}
    >
      <div className="flex items-center justify-center gap-2 text-center">
        {finished ? (
          <>
            <Trophy size={20} className="shrink-0 text-amber-300" />
            <span className="text-base font-black leading-tight">
              {duel.winnerName
                ? tu("duelWinner", { name: duel.winnerName })
                : tu("duelDraw")}
            </span>
          </>
        ) : (
          <>
            <Swords size={18} className="shrink-0 text-amber-300" />
            <span className="font-mono text-xl font-black tabular-nums leading-none">
              {formatCallTimer(Math.ceil(remaining))}
            </span>
            <span className="text-sm font-extrabold text-white/75">
              / {tu("duelMinutes", { minutes: duel.durationMinutes })}
            </span>
          </>
        )}
      </div>
      <DuelTimerBar duel={duel} remaining={remaining} />
      <div className="mt-1.5 flex items-end gap-2">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm font-extrabold leading-tight">
            {duel.challengerName}
          </span>
          <span className="flex items-center gap-1 text-base font-black leading-tight text-rose-300">
            <Coins size={16} className="shrink-0 text-amber-300" />
            {formatBrilianty(duel.challengerScoreCoins)} {tu("coinsWord")}
          </span>
          {winSide === "challenger" && (
            <span className="mt-1 block">
              <DuelWinBadge />
            </span>
          )}
        </span>
        <span className="min-w-0 flex-1 text-right">
          <span className="block truncate text-sm font-extrabold leading-tight">
            {duel.opponentName}
          </span>
          <span className="flex items-center justify-end gap-1 text-base font-black leading-tight text-sky-300">
            <Coins size={16} className="shrink-0 text-amber-300" />
            {formatBrilianty(duel.opponentScoreCoins)} {tu("coinsWord")}
          </span>
          {winSide === "opponent" && (
            <span className="mt-1 block">
              <DuelWinBadge />
            </span>
          )}
        </span>
      </div>
      <div
        className="mt-1 flex h-3 w-full overflow-hidden rounded-full bg-sky-600"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-500"
          style={{ width: `${challengerPct}%` }}
        />
      </div>
      {coinsMoved && (
        <div className="mt-1 flex items-start gap-2 text-xs font-extrabold leading-tight">
          <span className="min-w-0 flex-1 text-rose-200">
            {tu("duelCoinsToAtm", {
              coins: formatBrilianty(duel.challengerCreditedCoins),
            })}
          </span>
          <span className="min-w-0 flex-1 text-right text-sky-200">
            {tu("duelCoinsToAtm", {
              coins: formatBrilianty(duel.opponentCreditedCoins),
            })}
          </span>
        </div>
      )}
      {!finished && (
        <p className="mt-1 text-center text-xs font-bold text-white/70">
          {tu("duelScoreNote")}
        </p>
      )}
    </div>
  );
}

/**
 * The duel at the VERY TOP of the screen, as everyone sees it —
 * both broadcasters and every viewer: challenger and their coins
 * on the left, the countdown of the agreed time running in the
 * middle, opponent and their coins on the right, and the
 * red/blue score bar under them. The timer itself runs from both
 * sides at once: the two bars grow from the left and right edges
 * toward each other and meet in the middle when the time is up.
 * Every gift sent during the duel is added to the recipient's
 * coins here at once (the poll brings the new score within a
 * second or so), the number pops and a "+N mincí" badge shows
 * what just landed, so nobody can miss it. In the last second
 * the person with more coins is marked WIN on their side, and
 * when the duel ends the strip shows the winner and what coins
 * moved into each person's Bankomat account. The strip stands
 * above even the full-screen gift effect, so the countdown and
 * the coins stay visible while the lion plays.
 */
export function LiveDuelStrip({
  duel,
  topClass = "top-safe mt-1.5",
}: {
  duel: LiveDuel;
  topClass?: string;
}) {
  const { tu } = useSettings();
  const remaining = useDuelRemaining(duel);
  // What the last gift just added, shown as a "+N mincí" badge by
  // that person's name for a few seconds. The first score this
  // screen sees is the starting point — only increases after that
  // are announced, never the score that was already there.
  const prevScoresRef = useRef<{
    duelId: number;
    challenger: number;
    opponent: number;
  } | null>(null);
  const [added, setAdded] = useState<{
    side: "challenger" | "opponent";
    amount: number;
    seq: number;
  } | null>(null);
  useEffect(() => {
    const prev = prevScoresRef.current;
    prevScoresRef.current = {
      duelId: duel.id,
      challenger: duel.challengerScoreCoins,
      opponent: duel.opponentScoreCoins,
    };
    if (!prev || prev.duelId !== duel.id) return;
    const challengerGain = duel.challengerScoreCoins - prev.challenger;
    const opponentGain = duel.opponentScoreCoins - prev.opponent;
    if (challengerGain <= 0 && opponentGain <= 0) return;
    setAdded((cur) => ({
      side: challengerGain >= opponentGain ? "challenger" : "opponent",
      amount: Math.max(challengerGain, opponentGain),
      seq: (cur?.seq ?? 0) + 1,
    }));
    const id = window.setTimeout(() => setAdded(null), 4000);
    return () => window.clearTimeout(id);
  }, [duel.id, duel.challengerScoreCoins, duel.opponentScoreCoins]);
  // The last five seconds tick out loud — the final second higher
  // and longer — as the two timer lines meet in the middle and the
  // winner's fireworks are about to explode in his window.
  const ceilRemaining = Math.ceil(remaining);
  const prevCeilRef = useRef<number | null>(null);
  useEffect(() => {
    if (duel.status !== "active") {
      prevCeilRef.current = null;
      return;
    }
    if (
      ceilRemaining >= 1 &&
      ceilRemaining <= 5 &&
      prevCeilRef.current !== ceilRemaining
    ) {
      playDuelCountdownTick(ceilRemaining === 1);
    }
    prevCeilRef.current = ceilRemaining;
  }, [duel.status, ceilRemaining]);
  // When the lead changes hands, a golden banner announces the new
  // leader and the crown arpeggio sounds — the first lead of the
  // duel and a plain tie announce nothing.
  const leader =
    duel.challengerScoreCoins > duel.opponentScoreCoins
      ? "challenger"
      : duel.opponentScoreCoins > duel.challengerScoreCoins
        ? "opponent"
        : null;
  const prevLeaderRef = useRef<{ duelId: number; leader: typeof leader } | null>(null);
  const [leadBanner, setLeadBanner] = useState<{ name: string; seq: number } | null>(null);
  useEffect(() => {
    const prev = prevLeaderRef.current;
    prevLeaderRef.current = { duelId: duel.id, leader };
    if (
      duel.status !== "active" ||
      !prev ||
      prev.duelId !== duel.id ||
      !prev.leader ||
      !leader ||
      prev.leader === leader
    ) {
      return;
    }
    setLeadBanner((cur) => ({
      name: leader === "challenger" ? duel.challengerName : duel.opponentName,
      seq: (cur?.seq ?? 0) + 1,
    }));
    playDuelLeadChangeSound();
    const id = window.setTimeout(() => setLeadBanner(null), 2600);
    return () => window.clearTimeout(id);
  }, [duel.id, duel.status, duel.challengerName, duel.opponentName, leader]);
  if (duel.status !== "active" && duel.status !== "finished") return null;
  const finished = duel.status === "finished";
  const total = duel.challengerScoreCoins + duel.opponentScoreCoins;
  const challengerPct =
    total > 0 ? (duel.challengerScoreCoins / total) * 100 : 50;
  const winSide = duelWinSide(duel, remaining);
  const coinsMoved =
    finished &&
    (duel.challengerCreditedCoins > 0 || duel.opponentCreditedCoins > 0);
  const coinLine = (
    side: "challenger" | "opponent",
    score: number,
    alignRight: boolean,
  ) => (
    <span
      className={`relative flex items-center gap-1 text-base font-black leading-tight ${
        alignRight ? "justify-end text-sky-300" : "text-rose-300"
      }`}
    >
      <Coins size={16} className="shrink-0 text-amber-300" />
      <span key={score} className="duel-score-pop tabular-nums">
        {formatBrilianty(score)}
      </span>
      <span className="text-xs font-extrabold text-white/80">
        {tu("coinsWord")}
      </span>
      {added?.side === side && (
        <span
          key={added.seq}
          className={`duel-added-badge absolute top-full z-10 mt-1 whitespace-nowrap rounded-full bg-amber-400 px-2.5 py-0.5 text-sm font-black text-black shadow-lg ${
            alignRight ? "right-0" : "left-0"
          }`}
          role="status"
        >
          +{formatBrilianty(added.amount)} {tu("coinsWord")}
        </span>
      )}
    </span>
  );
  return (
    <div
      className={`pointer-events-none absolute inset-x-3 z-[95] rounded-2xl bg-black/55 px-3 py-1.5 text-white shadow-xl ${topClass}`}
      role="status"
      aria-label={tu("duelTitle")}
    >
      <div className="flex items-start gap-2">
        <span className="min-w-0 flex-1">
          <span className="flex items-center gap-1 text-xs font-extrabold leading-tight">
            {duel.challengerScoreCoins > duel.opponentScoreCoins && (
              <Crown size={14} className="shrink-0 text-amber-300 drop-shadow-[0_0_6px_rgba(255,210,63,0.95)]" aria-hidden="true" />
            )}
            <span className="truncate">{duel.challengerName}</span>
          </span>
          {coinLine("challenger", duel.challengerScoreCoins, false)}
        </span>
        {finished ? (
          <span className="flex min-w-0 shrink items-center gap-1 pt-1 text-center text-sm font-black leading-tight">
            <Trophy size={15} className="shrink-0 text-amber-300" />
            <span className="min-w-0">
              {duel.winnerName
                ? tu("duelWinner", { name: duel.winnerName })
                : tu("duelDraw")}
            </span>
          </span>
        ) : (
          <span className="flex shrink-0 flex-col items-center">
            <span className="flex items-center gap-1 font-mono text-2xl font-black tabular-nums leading-none">
              <Swords size={16} className="text-amber-300" />
              <span
                key={ceilRemaining}
                className={ceilRemaining <= 5 ? "duel-countdown-beat" : undefined}
              >
                {formatCallTimer(ceilRemaining)}
              </span>
            </span>
            <span className="mt-0.5 text-[11px] font-extrabold leading-none text-white/75">
              / {tu("duelMinutes", { minutes: duel.durationMinutes })}
            </span>
          </span>
        )}
        <span className="min-w-0 flex-1 text-right">
          <span className="flex items-center justify-end gap-1 text-xs font-extrabold leading-tight">
            <span className="truncate">{duel.opponentName}</span>
            {duel.opponentScoreCoins > duel.challengerScoreCoins && (
              <Crown size={14} className="shrink-0 text-amber-300 drop-shadow-[0_0_6px_rgba(255,210,63,0.95)]" aria-hidden="true" />
            )}
          </span>
          {coinLine("opponent", duel.opponentScoreCoins, true)}
        </span>
      </div>
      <DuelTimerBar duel={duel} remaining={remaining} />
      <div
        className="mt-1 flex h-2 w-full overflow-hidden rounded-full bg-sky-600"
        aria-hidden="true"
      >
        <div
          className="h-full bg-gradient-to-r from-rose-600 to-rose-400 transition-[width] duration-500"
          style={{ width: `${challengerPct}%` }}
        />
      </div>
      {coinsMoved && (
        <div className="mt-1 flex items-start gap-2 text-[11px] font-extrabold leading-tight">
          <span className="min-w-0 flex-1 text-rose-200">
            {tu("duelCoinsToAtm", {
              coins: formatBrilianty(duel.challengerCreditedCoins),
            })}
          </span>
          <span className="min-w-0 flex-1 text-right text-sky-200">
            {tu("duelCoinsToAtm", {
              coins: formatBrilianty(duel.opponentCreditedCoins),
            })}
          </span>
        </div>
      )}
      {leadBanner && !winSide && (
        <span
          key={leadBanner.seq}
          className="duel-lead-banner absolute left-1/2 top-full z-10 mt-2 flex items-center gap-1.5 whitespace-nowrap rounded-full border-2 border-amber-200 bg-gradient-to-b from-amber-300 to-amber-500 px-4 py-1 text-base font-black text-black shadow-[0_0_24px_rgba(251,191,36,0.95)]"
          role="status"
        >
          <Crown size={18} className="shrink-0" aria-hidden="true" />
          {tu("duelLeading", { name: leadBanner.name })}
        </span>
      )}
      {winSide && (
        <span
          className={`absolute top-full z-10 mt-2 ${
            winSide === "challenger" ? "left-1" : "right-1"
          }`}
        >
          <DuelWinBadge />
        </span>
      )}
    </div>
  );
}

export interface LiveHeart {
  id: number;
  drift: number;
  size: number;
  delay: number;
  color: string;
}

const LIVE_HEART_COLORS = ["#ff2a4d", "#ff5fb0", "#ffd23f", "#ff7a3c", "#c084fc"];

/**
 * Likes (lajky) in the bottom half of the live screen, shared by
 * the two broadcasters and everyone watching: tapping the heart
 * floats a heart up at once and raises the count right away;
 * rapid taps are batched into one sendLiveLike call. Likes other
 * people send arrive with the poll — their hearts float up here
 * too, and the total count is the server's, the same for all.
 */
export function useLiveLikes({
  token,
  ownUserId,
  onError,
}: {
  token: string;
  ownUserId: number | null;
  onError?: (message: string) => void;
}) {
  const [serverCount, setServerCount] = useState(0);
  const [pendingCount, setPendingCount] = useState(0);
  const [hearts, setHearts] = useState<LiveHeart[]>([]);
  const afterLikeIdRef = useRef(0);
  const initializedRef = useRef(false);
  const pendingRef = useRef(0);
  const inFlightRef = useRef(0);
  const timerRef = useRef<number | null>(null);
  const heartSeqRef = useRef(0);
  const seenLikeIdsRef = useRef(new Set<number>());
  const liveIdRef = useRef<number | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const ownUserIdRef = useRef(ownUserId);
  ownUserIdRef.current = ownUserId;

  const spawnHearts = useCallback((count: number) => {
    const n = Math.min(Math.max(count, 0), 6);
    if (n === 0) return;
    const fresh: LiveHeart[] = Array.from({ length: n }, () => {
      const seq = ++heartSeqRef.current;
      return {
        id: seq,
        drift: ((seq * 37) % 41) - 20,
        size: 22 + ((seq * 13) % 14),
        delay: (seq % 5) * 0.07,
        color: LIVE_HEART_COLORS[seq % LIVE_HEART_COLORS.length] ?? "#ff2a4d",
      };
    });
    setHearts((prev) => [...prev.slice(-17), ...fresh]);
    window.setTimeout(() => {
      const ids = new Set(fresh.map((h) => h.id));
      setHearts((prev) => prev.filter((h) => !ids.has(h.id)));
    }, 2600);
  }, []);

  const syncPending = useCallback(() => {
    setPendingCount(pendingRef.current + inFlightRef.current);
  }, []);

  const reset = useCallback(
    (liveId: number | null) => {
      liveIdRef.current = liveId;
      afterLikeIdRef.current = 0;
      initializedRef.current = false;
      pendingRef.current = 0;
      inFlightRef.current = 0;
      seenLikeIdsRef.current.clear();
      if (timerRef.current != null) {
        window.clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setServerCount(0);
      setPendingCount(0);
      setHearts([]);
    },
    [],
  );

  // New likes from the poll: the server total is the count, and
  // other people's hearts float up. The very first poll only
  // learns the count — likes sent before I arrived do not all
  // float up at once.
  const receive = useCallback(
    (likes: LiveLike[], total: number) => {
      setServerCount(total);
      let ownConfirmed = 0;
      let newHearts = 0;
      for (const like of likes) {
        afterLikeIdRef.current = Math.max(afterLikeIdRef.current, like.id);
        if (seenLikeIdsRef.current.has(like.id)) continue;
        seenLikeIdsRef.current.add(like.id);
        if (like.userId === ownUserIdRef.current) {
          ownConfirmed += like.amount;
        } else if (initializedRef.current) {
          newHearts += like.amount;
        }
      }
      if (ownConfirmed > 0) {
        inFlightRef.current = Math.max(0, inFlightRef.current - ownConfirmed);
        syncPending();
      }
      initializedRef.current = true;
      if (newHearts > 0) spawnHearts(newHearts);
    },
    [spawnHearts, syncPending],
  );

  const flush = useCallback(async () => {
    timerRef.current = null;
    const liveId = liveIdRef.current;
    const amount = pendingRef.current;
    if (!liveId || amount <= 0) return;
    pendingRef.current = 0;
    inFlightRef.current += amount;
    syncPending();
    try {
      const res = await api.sendLiveLike({ token, liveId, amount });
      if (liveIdRef.current !== liveId) return;
      if (!seenLikeIdsRef.current.has(res.like.id)) {
        seenLikeIdsRef.current.add(res.like.id);
        afterLikeIdRef.current = Math.max(afterLikeIdRef.current, res.like.id);
        inFlightRef.current = Math.max(0, inFlightRef.current - amount);
        syncPending();
      }
      setServerCount(res.likeCount);
    } catch (e) {
      if (liveIdRef.current !== liveId) return;
      inFlightRef.current = Math.max(0, inFlightRef.current - amount);
      syncPending();
      onErrorRef.current?.(e instanceof Error ? e.message : "");
    }
  }, [syncPending, token]);

  const sendLike = useCallback(
    (liveId: number) => {
      if (liveIdRef.current !== liveId) reset(liveId);
      pendingRef.current += 1;
      syncPending();
      spawnHearts(1);
      if (timerRef.current == null) {
        timerRef.current = window.setTimeout(() => void flush(), 450);
      }
    },
    [flush, reset, spawnHearts, syncPending],
  );

  // Leaving the live screen with taps still batched: send them
  // anyway, so no like is lost.
  useEffect(
    () => () => {
      if (timerRef.current != null) window.clearTimeout(timerRef.current);
      const liveId = liveIdRef.current;
      const amount = pendingRef.current;
      if (liveId && amount > 0) {
        void api.sendLiveLike({ token, liveId, amount }).catch(() => {});
      }
    },
    [token],
  );

  return {
    likeCount: serverCount + pendingCount,
    hearts,
    afterLikeId: () => afterLikeIdRef.current,
    receive,
    reset,
    sendLike,
  };
}

/**
 * The bottom half of the live screen, under the two
 * broadcasters' pictures: people write comments here and send
 * likes with the big heart — the comments scroll on the left,
 * the heart with the total like count stands on the right and
 * hearts float up from it. The write-a-comment row and the one
 * Menu button stay under this half, at the very bottom.
 */
export function LiveCommentsAndLikes({
  comments,
  likeCount,
  hearts,
  onLike,
  topClass = "top-1/2",
}: {
  comments: LiveComment[];
  likeCount: number;
  hearts: LiveHeart[];
  onLike: () => void;
  topClass?: string;
}) {
  const { tu } = useSettings();
  const listRef = useRef<HTMLDivElement>(null);
  const lastCommentId = comments[comments.length - 1]?.id;
  // The comments move by themselves, like in a TikTok live: when
  // a new comment arrives the list glides up on its own so the
  // newest one stands at the bottom and the older ones shift up
  // and away — nobody has to scroll with a finger. Only while
  // the person is holding the list themselves (reading older
  // comments) does the automatic glide pause for a few seconds,
  // then it takes over again.
  const holdUntilRef = useRef(0);
  const glideToBottom = useCallback(() => {
    const el = listRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" });
  }, []);
  useEffect(() => {
    if (Date.now() < holdUntilRef.current) return;
    glideToBottom();
    // The glide can land short while the new comment is still
    // laying out; a second nudge right after settles it.
    const id = window.setTimeout(glideToBottom, 350);
    return () => window.clearTimeout(id);
  }, [lastCommentId, comments.length, glideToBottom]);
  // Even between new comments the list keeps drifting up by
  // itself whenever it is not already at the bottom (for example
  // after the keyboard closed), unless a finger is holding it.
  useEffect(() => {
    const id = window.setInterval(() => {
      const el = listRef.current;
      if (!el || Date.now() < holdUntilRef.current) return;
      if (el.scrollHeight - el.scrollTop - el.clientHeight > 24) {
        glideToBottom();
      }
    }, 2000);
    return () => window.clearInterval(id);
  }, [glideToBottom]);
  const holdComments = () => {
    holdUntilRef.current = Date.now() + 6000;
  };
  return (
    <div
      className={`absolute inset-x-0 bottom-28 z-20 flex gap-2 px-3 pb-1 pt-3 ${topClass}`}
    >
      <div
        ref={listRef}
        data-live-comments="true"
        onTouchStart={holdComments}
        onWheel={holdComments}
        className="min-w-0 flex-1 overflow-y-auto pr-1"
        aria-label={tu("liveCommentPh")}
      >
        {comments.length === 0 ? (
          <p className="w-fit max-w-full rounded-2xl bg-black/45 px-3 py-2 text-sm font-semibold leading-snug text-white/85">
            {tu("liveCommentsEmpty")}
          </p>
        ) : (
          comments.map((c) => (
            <p
              key={c.id}
              className="live-comment-in mt-1.5 w-fit max-w-full break-words rounded-2xl bg-black/50 px-3 py-1.5 text-sm leading-snug text-white first:mt-0"
            >
              <span className="font-extrabold text-amber-300">
                {c.userName}:{" "}
              </span>
              <span className="font-semibold">{c.body}</span>
            </p>
          ))
        )}
      </div>
      <div className="relative flex w-16 shrink-0 flex-col items-center justify-end pb-1">
        {hearts.map((h) => (
          <span
            key={h.id}
            aria-hidden="true"
            className="live-like-heart pointer-events-none absolute bottom-28"
            style={
              {
                right: 10 + (h.id % 3) * 12,
                color: h.color,
                animationDelay: `${h.delay}s`,
                "--like-drift": `${h.drift}px`,
              } as CSSProperties
            }
          >
            <Heart size={h.size} fill="currentColor" />
          </span>
        ))}
        <button
          type="button"
          onClick={onLike}
          aria-label={`${tu("liveLikeBtn")} · ${likeCount} ${tu("liveLikesWord")}`}
          className="live-like-btn flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-white"
          style={{
            background:
              "linear-gradient(135deg,#ff5fb0,#ff2a4d 55%,#d6002b)",
            border: "2px solid rgba(255,255,255,0.75)",
            boxShadow:
              "inset 0 1px 0 rgba(255,255,255,0.55), 0 10px 24px rgba(120,0,20,0.5), 0 0 20px rgba(255,0,51,0.65)",
          }}
        >
          <Heart size={30} fill="currentColor" />
        </button>
        <p className="mt-1 text-center text-base font-black leading-none tabular-nums text-white [text-shadow:0_1px_4px_rgba(0,0,0,0.8)]">
          {likeCount.toLocaleString()}
        </p>
        <p className="mt-0.5 text-center text-[11px] font-bold leading-none text-white/75">
          {tu("liveLikesWord")}
        </p>
      </div>
    </div>
  );
}

/**
 * "Naživo teraz" in the friends room — the one room of Ediechatt.
 * Video calls switched to live stand here; anyone can tap Sledovať
 * and watch both people, write comments, send banknote gifts and
 * join the window (okienko) as a guest. Hidden while nobody is live.
 */
export function LiveNowSection({
  token,
  user,
}: {
  token: string;
  user: CurrentUser;
}) {
  const { tu } = useSettings();
  const [watching, setWatching] = useState<LiveBroadcast | null>(null);
  const liveQuery = useQuery({
    queryKey: ["liveBroadcasts", token],
    queryFn: () => api.listLiveBroadcasts({ token }),
    refetchInterval: 5000,
  });
  const broadcasts = liveQuery.data?.broadcasts ?? [];
  if (broadcasts.length === 0 && !watching) return null;
  const watchingIndex = watching
    ? broadcasts.findIndex((b) => b.id === watching.id)
    : -1;
  const swipeTo = (dir: 1 | -1) => {
    if (broadcasts.length < 2 || watchingIndex < 0) return;
    const next =
      broadcasts[
        (watchingIndex + dir + broadcasts.length) % broadcasts.length
      ];
    if (next) setWatching(next);
  };
  return (
    <section>
      <h2 className="mb-1.5 flex items-center gap-2 px-1 text-sm font-black text-[var(--text)]">
        <LiveBadge />
        {tu("liveNowTitle")} ({broadcasts.length})
      </h2>
      <ul className="flex flex-col gap-2">
        {broadcasts.map((b) => (
          <li
            key={b.id}
            className="glass lux-tile rounded-3xl px-3.5 py-3"
            style={{ border: "2px solid rgba(220,38,38,0.65)" }}
          >
            <div className="flex items-center gap-3">
              <span className="flex shrink-0 -space-x-3">
                <Avatar
                  name={b.hostName}
                  color={b.hostColor}
                  size={52}
                  photoUrl={b.hostPhotoUrl}
                  online
                />
                <Avatar
                  name={b.partnerName}
                  color={b.partnerColor}
                  size={52}
                  photoUrl={b.partnerPhotoUrl}
                  online
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex items-center gap-2">
                  <LiveBadge />
                  <span className="flex items-center gap-1 text-xs font-extrabold text-[var(--dim)]">
                    <Eye size={14} />
                    {tu("liveViewers", { count: b.viewerCount })}
                  </span>
                </span>
                <span className="mt-0.5 block truncate text-lg font-black leading-tight text-[var(--text)]">
                  {b.hostName} + {b.partnerName}
                </span>
                {/* The whole profiles transferred into the live
                    broadcast with both people. */}
                {profileSummary(tu, b.hostProfile) && (
                  <span className="block text-xs font-semibold leading-snug text-[var(--dim)]">
                    {b.hostName}: {profileSummary(tu, b.hostProfile)}
                  </span>
                )}
                {profileSummary(tu, b.partnerProfile) && (
                  <span className="block text-xs font-semibold leading-snug text-[var(--dim)]">
                    {b.partnerName}: {profileSummary(tu, b.partnerProfile)}
                  </span>
                )}
              </span>
            </div>
            {b.duel &&
              (b.duel.status === "active" || b.duel.status === "pending") && (
                <p className="mt-2 flex items-center gap-1.5 rounded-full bg-black/70 px-3 py-1.5 text-sm font-extrabold text-white">
                  <Swords size={16} className="shrink-0 text-amber-300" />
                  {tu("duelBtn")} ·{" "}
                  {tu("duelMinutes", { minutes: b.duel.durationMinutes })}
                  {b.duel.status === "active" && (
                    <span className="ml-auto shrink-0 tabular-nums">
                      <Coins size={14} className="text-amber-300" />
                      {formatBrilianty(b.duel.challengerScoreCoins)} :{" "}
                      {formatBrilianty(b.duel.opponentScoreCoins)}{" "}
                      {tu("coinsWord")}
                    </span>
                  )}
                </p>
              )}
            <button
              type="button"
              onClick={() => setWatching(b)}
              aria-label={`${tu("liveWatch")}: ${b.hostName} + ${b.partnerName}`}
              className="mt-2.5 flex w-full items-center justify-center gap-1.5 rounded-full bg-red-600 px-4 py-2.5 font-extrabold text-white shadow disabled:opacity-60"
            >
              <Eye size={17} />
              {tu("liveWatch")}
            </button>
          </li>
        ))}
      </ul>
      {watching && (
        <LiveViewer
          key={watching.id}
          token={token}
          user={user}
          broadcast={watching}
          position={
            watchingIndex >= 0
              ? { index: watchingIndex, total: broadcasts.length }
              : null
          }
          onSwipe={swipeTo}
          onClose={() => setWatching(null)}
        />
      )}
    </section>
  );
}

function LiveTile({
  participant,
  stream,
  muted,
}: {
  participant: LiveParticipant;
  stream: MediaStream | null;
  muted?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const el = videoRef.current;
    if (el && stream && el.srcObject !== stream) {
      el.srcObject = stream;
      void el.play().catch(() => {});
    }
  }, [stream]);
  // Just the broadcaster filling their half of the screen — no
  // profile card over the picture. With the camera off, only the
  // avatar and name stand in the middle of their half.
  return (
    <div className="relative min-h-0 overflow-hidden bg-black">
      {stream ? (
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted={muted}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/35 px-3 text-center">
          <Avatar
            name={participant.name ?? ""}
            color={participant.color}
            size={72}
            photoUrl={participant.photoUrl}
          />
          <p className="max-w-full truncate font-extrabold text-white">
            {participant.name}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Watching a live broadcast full-screen: both people in the call
 * (and guests in the window) as picture tiles, comments under the
 * picture, banknote gifts to either person, and the button to join
 * the window (okienko) with one's own camera.
 */
function LiveViewer({
  token,
  user,
  broadcast,
  position,
  onSwipe,
  onClose,
}: {
  token: string;
  user: CurrentUser;
  broadcast: LiveBroadcast;
  // Where this broadcast stands in the live list, for swiping
  // through who is broadcasting live.
  position: { index: number; total: number } | null;
  onSwipe: (dir: 1 | -1) => void;
  onClose: () => void;
}) {
  const { t, tu } = useSettings();
  const queryClient = useQueryClient();
  const [participants, setParticipants] = useState<LiveParticipant[]>([]);
  const [viewerCount, setViewerCount] = useState(broadcast.viewerCount);
  const [duel, setDuel] = useState<LiveDuel | null>(broadcast.duel);
  const [comments, setComments] = useState<LiveComment[]>([]);
  const [commentDraft, setCommentDraft] = useState("");
  // Live gifts waiting for their full-screen moment (see
  // LiveGiftEffect): every gift sent in this broadcast fills the
  // whole screen for a few seconds, one after another, like the
  // lion in a TikTok live — for viewers and guests alike.
  const liveGifts = useLiveGiftQueue();
  const [giftPickerOpen, setGiftPickerOpen] = useState(false);
  const [liveMenuOpen, setLiveMenuOpen] = useState(false);
  const [giftRecipientId, setGiftRecipientId] = useState(broadcast.hostUserId);
  const [error, setError] = useState("");
  const [ended, setEnded] = useState(false);
  const [isGuest, setIsGuest] = useState(false);
  const [guestBusy, setGuestBusy] = useState(false);
  // Likes in the bottom half, under the broadcasters' pictures.
  const liveLikes = useLiveLikes({
    token,
    ownUserId: user.id,
    onError: setError,
  });
  const [, setStreamTick] = useState(0);

  const streamsRef = useRef(new Map<number, MediaStream>());
  const localStreamRef = useRef<MediaStream | null>(null);
  const isGuestRef = useRef(false);
  isGuestRef.current = isGuest;
  const participantsRef = useRef<LiveParticipant[]>([]);
  participantsRef.current = participants;
  const afterSignalIdRef = useRef(0);
  const afterCommentIdRef = useRef(0);
  const afterGiftIdRef = useRef(0);

  const peersRef = useRef<LivePeerManager | null>(null);
  if (!peersRef.current) {
    peersRef.current = new LivePeerManager({
      sendSignal: (toUserId, kind, payload) => {
        void api
          .sendLiveSignal({ token, liveId: broadcast.id, toUserId, kind, payload })
          .catch(() => {});
      },
      onStream: (userId, stream) => {
        if (stream) streamsRef.current.set(userId, stream);
        else streamsRef.current.delete(userId);
        setStreamTick((n) => n + 1);
      },
      getLocalStream: () => localStreamRef.current,
      shouldPublish: () => isGuestRef.current,
    });
  }

  // Join, then poll the broadcast feed: participants, signals,
  // comments and gifts. Polling is the viewer heartbeat.
  useEffect(() => {
    let stopped = false;
    liveLikes.reset(broadcast.id);
    const peers = peersRef.current;
    const tick = async () => {
      if (stopped) return;
      try {
        const res = await api.pollLiveBroadcast({
          token,
          liveId: broadcast.id,
          afterSignalId: afterSignalIdRef.current,
          afterCommentId: afterCommentIdRef.current,
          afterLikeId: liveLikes.afterLikeId(),
          afterGiftId: afterGiftIdRef.current,
        });
        if (stopped) return;
        if (res.status === "ended") {
          liveLikes.receive(res.likes, res.likeCount);
          setDuel(res.duel);
          setEnded(true);
          peers?.closeAll();
          return;
        }
        setParticipants(res.participants);
        setViewerCount(res.viewerCount);
        setDuel(res.duel);
        liveLikes.receive(res.likes, res.likeCount);
        if (res.comments.length > 0) {
          afterCommentIdRef.current = Math.max(
            afterCommentIdRef.current,
            ...res.comments.map((c) => c.id),
          );
          setComments((prev) => {
            const seen = new Set(prev.map((c) => c.id));
            return [...prev, ...res.comments.filter((c) => !seen.has(c.id))].slice(-50);
          });
        }
        if (res.gifts.length > 0) {
          afterGiftIdRef.current = Math.max(
            afterGiftIdRef.current,
            ...res.gifts.map((g) => g.id),
          );
          // Every gift gets its full-screen effect, in order.
          liveGifts.enqueue(res.gifts);
        }
        const roleOf = new Map(res.participants.map((p) => [p.userId, p.role]));
        for (const sig of res.signals) {
          afterSignalIdRef.current = Math.max(afterSignalIdRef.current, sig.id);
          // Offers only ever come from publishers and guests; a plain
          // viewer's offer is never legitimate.
          if (sig.kind === "offer" && roleOf.get(sig.fromUserId) === "viewer") {
            continue;
          }
          await peers?.handleSignal(sig);
        }
        // Keep connections only to people who publish to us (and,
        // while we are a guest in the window, to everyone — we
        // publish to all of them).
        const keep = new Set<number>();
        for (const p of res.participants) {
          if (p.userId === user.id) continue;
          if (isGuestRef.current || p.role !== "viewer") keep.add(p.userId);
        }
        peers?.retainOnly(keep);
        if (isGuestRef.current) {
          for (const p of res.participants) {
            if (p.userId !== user.id) void peers?.connectTo(p.userId);
          }
        }
      } catch {
        // transient — the next tick retries
      }
    };
    const start = async () => {
      try {
        const res = await api.joinLiveBroadcast({ token, liveId: broadcast.id });
        if (stopped) return;
        setParticipants(res.participants);
        setViewerCount(res.live.viewerCount);
        setDuel(res.live.duel);
      } catch (e) {
        if (!stopped) {
          setError(e instanceof Error ? e.message : tu("liveEnded"));
          setEnded(true);
        }
        return;
      }
      void tick();
    };
    void start();
    const id = window.setInterval(() => void tick(), 1000);
    return () => {
      stopped = true;
      window.clearInterval(id);
      peers?.closeAll();
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      void api.leaveLiveBroadcast({ token, liveId: broadcast.id }).catch(() => {});
      queryClient.invalidateQueries({ queryKey: ["liveBroadcasts"] });
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [broadcast.id]);

  const sendComment = useMutation({
    mutationFn: async (body: string) =>
      await api.sendLiveComment({ token, liveId: broadcast.id, body }),
    onSuccess: (res) => {
      setCommentDraft("");
      setError("");
      afterCommentIdRef.current = Math.max(
        afterCommentIdRef.current,
        res.comment.id,
      );
      setComments((prev) =>
        prev.some((c) => c.id === res.comment.id)
          ? prev
          : [...prev, res.comment].slice(-50),
      );
    },
    onError: (e) => setError(e.message),
  });

  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const sendGift = useMutation({
    mutationFn: async (giftId: string) =>
      await api.sendLiveGift({
        token,
        liveId: broadcast.id,
        recipientUserId: giftRecipientId,
        giftId,
      }),
    onSuccess: (res) => {
      setError("");
      setGiftPickerOpen(false);
      afterGiftIdRef.current = Math.max(afterGiftIdRef.current, res.gift.id);
      // My own gift plays the same full-screen effect on my
      // screen as on everyone else's; the queue drops the copy
      // the poll brings back.
      liveGifts.enqueue([res.gift]);
      queryClient.invalidateQueries({ queryKey: ["shop"] });
    },
    onError: (e) => setError(e.message),
  });

  const joinWindow = async () => {
    setGuestBusy(true);
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: true,
      });
      localStreamRef.current = stream;
      await api.joinLiveWindow({ token, liveId: broadcast.id });
      isGuestRef.current = true;
      setIsGuest(true);
      // Publish to everyone already in the broadcast: renegotiate
      // the connections to the publishers and earlier guests, offer
      // fresh ones to the plain viewers.
      for (const p of participantsRef.current) {
        if (p.userId !== user.id) {
          void peersRef.current?.connectTo(p.userId);
        }
      }
    } catch (e) {
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      setError(
        e instanceof Error && e.message && !(e instanceof DOMException)
          ? e.message
          : tu("liveCameraError"),
      );
    } finally {
      setGuestBusy(false);
    }
  };

  const leaveWindow = async () => {
    setGuestBusy(true);
    try {
      await peersRef.current?.stopPublishing();
      localStreamRef.current?.getTracks().forEach((tr) => tr.stop());
      localStreamRef.current = null;
      isGuestRef.current = false;
      setIsGuest(false);
      await api.leaveLiveWindow({ token, liveId: broadcast.id });
    } catch {
      // the heartbeat expiry cleans the guest seat up anyway
    } finally {
      setGuestBusy(false);
    }
  };

  const publishers = participants.filter(
    (p) => p.role === "host" || p.role === "partner",
  );
  const guests = participants.filter((p) => p.role === "guest");
  // Swipe with a finger over the picture to browse who is
  // broadcasting live: up = next broadcast, down = previous one,
  // like TikTok. Swipes starting on a button, the comment field or
  // the gift picker do not switch broadcasts.
  const touchStartYRef = useRef<number | null>(null);
  const onTouchStart = (e: ReactTouchEvent) => {
    const target = e.target as HTMLElement;
    if (
      giftPickerOpen ||
      liveMenuOpen ||
      target.closest("button, input, textarea, a, [data-live-comments]")
    ) {
      touchStartYRef.current = null;
      return;
    }
    touchStartYRef.current = e.touches[0]?.clientY ?? null;
  };
  const onTouchEnd = (e: ReactTouchEvent) => {
    const startY = touchStartYRef.current;
    touchStartYRef.current = null;
    if (startY == null || !position || position.total < 2) return;
    const endY = e.changedTouches[0]?.clientY;
    if (endY == null) return;
    const dy = endY - startY;
    if (dy <= -60) onSwipe(1);
    else if (dy >= 60) onSwipe(-1);
  };

  // In a duel the challenger stands on the left and the opponent
  // on the right, matching the score strip over the picture.
  const orderedPublishers =
    duel && (duel.status === "active" || duel.status === "finished")
      ? [...publishers].sort((a, b) =>
          a.userId === duel.challengerUserId
            ? -1
            : b.userId === duel.challengerUserId
              ? 1
              : 0,
        )
      : publishers;
  const tiles = [...orderedPublishers, ...guests];
  const balance = shopQuery.data?.balanceCoins;

  return (
    <div
      className="fixed inset-0 z-[75] touch-pan-x bg-black text-white"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      role="dialog"
      aria-modal="true"
      aria-label={`${tu("liveNowTitle")}: ${broadcast.hostName} + ${broadcast.partnerName}`}
    >
      {ended ? (
        <div className="flex h-full flex-col items-center justify-center gap-3 px-6 text-center">
          {duel?.status === "finished" && <LiveDuelBar duel={duel} />}
          <p className="text-lg font-extrabold">{tu("liveEnded")}</p>
          {error && <p className="font-semibold text-white/70">{error}</p>}
          <button
            type="button"
            onClick={onClose}
            className="rounded-full bg-white px-6 py-2.5 font-extrabold text-black"
          >
            {t("close")}
          </button>
        </div>
      ) : (
        <>
          {/* The broadcasters stand side by side in the TOP HALF
              of the screen only, like a TikTok battle — in a duel
              and in a plain live alike, never divided over the
              whole display. The bottom half belongs to the chat;
              no header, profiles or buttons stand over the
              picture, only the chat row and the one Menu button
              sit at the bottom. */}
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-1/2"
            style={{
              background:
                "radial-gradient(560px 320px at 50% 0%, rgba(255,0,80,0.16), rgba(255,0,80,0) 62%), linear-gradient(180deg, #141a33 0%, #0a0c22 100%)",
            }}
            aria-hidden="true"
          />
          <div
            className={`absolute inset-x-0 top-0 grid h-1/2 gap-px ${
              tiles.length <= 1 ? "grid-cols-1" : "grid-cols-2"
            }`}
            style={
              tiles.length > 2
                ? {
                    gridTemplateRows: `repeat(${Math.ceil(tiles.length / 2)}, minmax(0,1fr))`,
                  }
                : undefined
            }
          >
            {tiles.length === 0 ? (
              <p className="flex items-center justify-center font-bold text-white/70">
                {tu("liveConnecting")}
              </p>
            ) : (
              tiles.map((p) => (
                <LiveTile
                  key={p.userId}
                  participant={p}
                  stream={
                    p.userId === user.id
                      ? localStreamRef.current
                      : (streamsRef.current.get(p.userId) ?? null)
                  }
                  muted={p.userId === user.id}
                />
              ))
            )}
          </div>

          <div
            className="pointer-events-none absolute inset-x-0 top-1/2 z-[5] h-px bg-white/25"
            aria-hidden="true"
          />

          {/* While a duel runs, its countdown and both people's
              coins stand at the VERY TOP of the screen; the tiny
              LIVE + viewers pill and the close button step below
              them. Without a duel they stand at the top corners
              as before. */}
          <div
            className={`absolute inset-x-3 top-safe z-30 flex items-start justify-between ${
              duel &&
              (duel.status === "active" || duel.status === "finished")
                ? "mt-[4.9rem]"
                : "mt-2"
            }`}
          >
            <span className="flex items-center gap-2 rounded-full bg-black/45 py-1 pl-1.5 pr-3">
              <LiveBadge />
              <span className="flex items-center gap-1 text-sm font-extrabold text-white/90">
                <Eye size={15} />
                {viewerCount}
              </span>
            </span>
            <button
              type="button"
              onClick={onClose}
              aria-label={t("close")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-black/45 text-white"
            >
              <X size={19} />
            </button>
          </div>
          {duel && (duel.status === "active" || duel.status === "finished") && (
            <LiveDuelStrip duel={duel} />
          )}
          {/* In the duel's last second the beautiful fireworks
              explode directly in the winner's window — the
              challenger stands on the left, the opponent on the
              right, matching the strip and the pictures. */}
          {duel && duel.status === "active" && <DuelStartIntro duel={duel} />}
          {duel && (duel.status === "active" || duel.status === "finished") && (
            <DuelWinnerFireworks
              duel={duel}
              sideForWinner={(winnerUserId) =>
                winnerUserId === duel.challengerUserId ? "left" : "right"
              }
            />
          )}

          {/* A gift sent in this live fills the whole screen for
              a few seconds, then the clean live screen is back.
              It never blocks taps underneath. */}
          {liveGifts.current && (
            <LiveGiftEffect
              key={liveGifts.current.id}
              event={liveGifts.current}
              onDone={liveGifts.done}
            />
          )}

          {/* The second half of the screen, under the two
              broadcasters' pictures: people write comments here
              and send likes with the heart. */}
          <LiveCommentsAndLikes
            comments={comments}
            likeCount={liveLikes.likeCount}
            hearts={liveLikes.hearts}
            onLike={() => liveLikes.sendLike(broadcast.id)}
          />

          {error && (
            <div className="absolute inset-x-3 top-[calc(50%+0.75rem)] z-30 flex justify-center">
              <p className="max-w-md rounded-full bg-black/65 px-4 py-2 text-center text-sm font-semibold text-red-200">
                {error}
              </p>
            </div>
          )}

          {/* The one Menu of the live screen: Darčeky and joining
              the window live in here, opened by the single Menu
              button in the bottom row. */}
          {liveMenuOpen && !giftPickerOpen && (
            <div
              className="absolute inset-x-3 bottom-28 z-30 rounded-[28px] p-3 shadow-2xl"
              style={{
                background:
                  "linear-gradient(160deg, rgba(22,56,107,0.97) 0%, rgba(15,42,82,0.97) 55%, rgba(10,28,58,0.97) 100%)",
                border: "1px solid rgba(255,210,63,0.65)",
                boxShadow:
                  "inset 0 1px 0 rgba(255,255,255,0.35), 0 24px 60px rgba(0,0,0,0.55), 0 0 32px rgba(255,190,0,0.28)",
              }}
              role="dialog"
              aria-modal="true"
              aria-label="Menu"
            >
              <div className="mb-2 flex items-center gap-2">
                <span
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[#4a3200]"
                  style={{
                    background:
                      "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                  }}
                >
                  <MenuIcon size={18} />
                </span>
                <h2 className="min-w-0 flex-1 text-lg font-black text-white">
                  Menu
                </h2>
                <button
                  type="button"
                  onClick={() => setLiveMenuOpen(false)}
                  aria-label={t("close")}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                >
                  <X size={19} />
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div className="col-span-2 flex h-12 items-center gap-2 rounded-2xl bg-cyan-400/15 px-3 text-sm font-extrabold text-white">
                  <Diamond size={19} className="shrink-0 text-cyan-300" />
                  <span className="min-w-0 flex-1 leading-tight">
                    {tu("liveBriliantyMenu")}
                  </span>
                  {balance != null && (
                    <span className="shrink-0 tabular-nums text-cyan-200">
                      {tu("duelBrilianty", {
                        count: formatBrilianty(balance),
                      })}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setLiveMenuOpen(false);
                    setGiftPickerOpen(true);
                  }}
                  aria-label={tu("sendGiftBtn")}
                  className="flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-sm font-extrabold text-white"
                  style={{ background: "var(--gift)" }}
                >
                  <Gift size={19} className="shrink-0" />
                  {tu("hGiftsWord")}
                </button>
                <button
                  type="button"
                  disabled={guestBusy}
                  onClick={() => {
                    setLiveMenuOpen(false);
                    void (isGuest ? leaveWindow() : joinWindow());
                  }}
                  aria-label={isGuest ? tu("leaveWindow") : tu("joinWindow")}
                  className={`flex h-12 items-center gap-2 rounded-2xl px-3 text-left text-sm font-extrabold disabled:opacity-50 ${
                    isGuest ? "bg-white text-black" : "bg-white/12 text-white"
                  }`}
                >
                  {isGuest ? (
                    <VideoOff size={19} className="shrink-0" />
                  ) : (
                    <Video size={19} className="shrink-0" />
                  )}
                  {isGuest ? tu("leaveWindow") : tu("joinWindow")}
                </button>
              </div>
              {isGuest && (
                <p className="px-1 pt-2 text-center text-sm font-extrabold text-green-300">
                  {tu("inWindowNote")}
                </p>
              )}
            </div>
          )}

          {giftPickerOpen && (
            <div className="absolute inset-x-0 bottom-0 z-30 max-h-[72%] overflow-y-auto rounded-t-3xl bg-black/90 p-3 pb-host-safe backdrop-blur">
              <div className="flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-sm font-black">
                  <Diamond size={16} className="shrink-0 text-cyan-300" />
                  {tu("liveGiftFor")}
                </p>
                <button
                  type="button"
                  onClick={() => setGiftPickerOpen(false)}
                  aria-label={t("close")}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/15 text-white"
                >
                  <X size={19} />
                </button>
              </div>
              <p className="mt-0.5 text-xs font-semibold text-white/70">
                {tu("liveBriliantyNote")}
              </p>
              <div className="mt-1.5 flex gap-2">
                {[
                  {
                    id: broadcast.hostUserId,
                    name: broadcast.hostName,
                  },
                  {
                    id: broadcast.partnerUserId,
                    name: broadcast.partnerName,
                  },
                ].map((r) => (
                  <button
                    key={r.id}
                    type="button"
                    aria-pressed={giftRecipientId === r.id}
                    onClick={() => setGiftRecipientId(r.id)}
                    className={`flex-1 rounded-full px-3 py-2 font-extrabold ${
                      giftRecipientId === r.id
                        ? "bg-amber-400 text-black"
                        : "bg-white/15 text-white"
                    }`}
                  >
                    {r.name}
                  </button>
                ))}
              </div>
              {balance != null && (
                <p className="mt-2 text-sm font-bold text-white/80">
                  {formatEur(balance)} · {balance} {tu("coinsWord")}
                </p>
              )}
              <div className="mt-2 grid grid-cols-5 gap-1.5">
                {(shopQuery.data?.gifts ?? []).map((g) => {
                  const img = banknoteImage(g.id);
                  const afford = balance == null || balance >= g.coins;
                  return (
                    <button
                      key={g.id}
                      type="button"
                      disabled={sendGift.isPending}
                      onClick={() => sendGift.mutate(g.id)}
                      aria-label={tu("sendGiftAria", {
                        name: g.name,
                        coins: g.coins,
                      })}
                      className="flex flex-col items-center gap-0.5 rounded-2xl bg-white/10 p-1 disabled:opacity-50"
                    >
                      {img ? (
                        <img src={img} alt="" className="w-full rounded-lg" />
                      ) : (
                        <Gift size={22} />
                      )}
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-black ${
                          afford ? "bg-amber-400 text-black" : "bg-red-600 text-white"
                        }`}
                      >
                        {formatEur(g.coins)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                onClick={() => {
                  window.dispatchEvent(
                    new CustomEvent("ediechatt-open-atm", {
                      detail: { section: "buy" },
                    }),
                  );
                }}
                className="mt-2.5 w-full rounded-full bg-white/15 py-2.5 font-extrabold text-white"
              >
                {tu("atmHomeBtn")}
              </button>
            </div>
          )}

          {/* Chat and the one Menu button at the bottom. The Menu
              button is a centimetre longer and bigger than a plain
              button, so it is easy to hit with a thumb. */}
          <div
            className="absolute inset-x-0 bottom-0 z-20 flex items-center gap-2 px-3 pt-6 pb-host-safe"
            style={{
              background:
                "linear-gradient(180deg, rgba(0,0,0,0), rgba(0,0,0,0.55))",
            }}
          >
            <input
              {...FIELDS.sendLiveComment.body}
              value={commentDraft}
              onChange={(e) => setCommentDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && commentDraft.trim()) {
                  sendComment.mutate(commentDraft.trim());
                }
              }}
              placeholder={tu("liveCommentPh")}
              aria-label={tu("liveCommentPh")}
              className="min-w-0 flex-1 rounded-full bg-black/45 px-4 py-2 font-semibold text-white outline-none placeholder:text-white/70"
            />
            <button
              type="button"
              disabled={!commentDraft.trim() || sendComment.isPending}
              onClick={() => sendComment.mutate(commentDraft.trim())}
              aria-label={tu("send")}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-600 text-white disabled:opacity-50"
            >
              <Send size={18} />
            </button>
            <button
              type="button"
              onClick={() => setLiveMenuOpen((v) => !v)}
              aria-label="Menu"
              aria-expanded={liveMenuOpen}
              className="flex h-14 min-w-[8.5rem] shrink-0 items-center justify-center gap-2 rounded-full px-5 text-base font-black text-white"
              style={{
                background:
                  "linear-gradient(135deg,#ff2a4d,#ff0033 45%,#d6002b)",
                border: "2px solid #ffd700",
                boxShadow:
                  "inset 0 1px 0 rgba(255,255,255,0.55), 0 10px 24px rgba(120,0,20,0.45), 0 0 18px rgba(255,0,51,0.75), 0 0 22px rgba(255,215,0,0.85)",
              }}
            >
              <MenuIcon size={20} className="shrink-0" />
              <span className="leading-none">Menu</span>
            </button>
          </div>
        </>
      )}
    </div>
  );
}

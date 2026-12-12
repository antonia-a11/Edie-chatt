import {
useEffect,
useRef,
useState,
type KeyboardEvent as ReactKeyboardEvent,
type PointerEvent as ReactPointerEvent,
type ReactNode,
} from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowDownLeft,
ArrowLeftRight,
Camera,
Banknote,
Building2,
Check,
Coins,
CreditCard,
Delete,
Gift,
KeyRound,
Landmark,
Lock,
MessageCircle,
Receipt,
RotateCcw,
ShieldCheck,
Upload,
Wallet,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import { materializePickedFile } from "../pickedFile";
import logoUrl from "../assets/ediechatt-logo.webp";
import banknoteUrl from "../assets/edie-bankovka-50.png";
import {
PAYMENT_METHODS,
SEND_GIFT_STYLE,
formatClock,
formatEur,
formatFullDate,
type AtmAccount,
type AtmReceipt,
type Contact,
type PaymentMethodId,
} from "../lib";
import { localeOf, packLabelFor, paymentMethodHint, paymentMethodLabel } from "../i18n-ui";
import { useSettings } from "../settings";
import { playAtmBeep, playAtmPrintSound } from "../sound";
import { ReceiptPaper } from "./AtmReceipts";
import { Avatar } from "./ChatList";
import { AgeBadge } from "./Terms";

const FIELDS = actionFields<typeof Actions>();

const COINS_PER_EUR = 100;

// ---------------------------------------------------------------------------
// Virtuálny bankomat Ediechatt — the machine itself.
//
// The wallet is gone: every payment, withdrawal, purchase and coin
// conversion in Edie chatt happens in this ATM. Tapping the ATM tile
// opens the machine full-screen, and it looks and behaves like a real
// ATM standing in front of you: a glowing Ediechatt sign with the
// ATM's own logo on top, a brushed-metal fascia with screws, a
// recessed screen, a card slot with a blinking green light, a cash
// dispenser slot, a receipt slot and a chunky metal keypad with the
// classic red Cancel / yellow Clear / green Enter keys.
//
// Using the ATM is voluntary (terms section 18): the first screen
// asks whether the registered user wants to use it at all. Only an
// express "yes" records the consent on the server, and without that
// consent the server refuses every ATM operation. The founder
// reserves the ownership right to the virtual ATM Ediechatt — nobody
// may copy, imitate or otherwise use it without his consent.
// ---------------------------------------------------------------------------

export type AtmOpenSection = "menu" | "buy";

/** A hotel room waiting to be paid in the ATM: the machine was opened
 * from the room's rent dialog, so after the PIN (and after buying
 * coins first, when the balance is short) it goes straight to paying
 * this room, and when the payment is done it hands the person back
 * to the hotel with the room code. */
export interface AtmHotelIntent {
  roomNumber: number;
  priceCoins: number;
}

// Every press of an ATM button beeps, like on a real ATM. The beep
// fires on the press itself (pointer down / key down), not on
// release, and it fires for every button of the machine — keypad,
// menu, forms, footer — through the capture handlers on AtmMachine
// below, so no button can be added later without its beep.
function beepIfButton(target: EventTarget | null) {
  if (target instanceof Element && target.closest("button")) {
    playAtmBeep();
  }
}

function atmBeepOnPointerDown(e: ReactPointerEvent<HTMLElement>) {
  if (e.button === 0) beepIfButton(e.target);
}

function atmBeepOnKeyDown(e: ReactKeyboardEvent<HTMLElement>) {
  if ((e.key === "Enter" || e.key === " ") && !e.repeat) {
    beepIfButton(e.target);
  }
}

export function openAtmMachine(
  section: AtmOpenSection = "buy",
  hotel?: AtmHotelIntent,
) {
  // Only ever called from a Bankomat button press (next to a gift,
  // at a payment), so the press beeps here too.
  playAtmBeep();
  window.dispatchEvent(
    new CustomEvent("ediechatt-open-atm", { detail: { section, hotel } }),
  );
}

/** The Bankomat button that stands next to every gift and at every
 * payment in Ediechatt: one tap opens the full-screen machine on
 * Nákup, where the coins for the gift are bought first. */
export function AtmBuyButton({
  ariaLabel,
  small = false,
}: {
  ariaLabel?: string;
  small?: boolean;
}) {
  const { tu } = useSettings();
  if (small) {
    return (
      <button
        type="button"
        onClick={() => openAtmMachine("buy")}
        aria-label={ariaLabel ?? tu("atmBuyCoinsBtn")}
        className="col-span-2 flex min-h-[15px] w-full items-center justify-center gap-0.5 whitespace-nowrap rounded-full px-0 py-0 text-[8px] font-extrabold leading-none text-[#ffd23f]"
        style={{ background: "#0f2a52" }}
      >
        <Landmark size={9} className="shrink-0" />
        {tu("atmHomeBtn")}
      </button>
    );
  }
  return (
    <button
      type="button"
      onClick={() => openAtmMachine("buy")}
      aria-label={ariaLabel ?? tu("atmBuyCoinsBtn")}
      className="flex w-full items-center justify-center gap-2 rounded-full py-3 text-base font-black text-[#ffd23f] shadow-[0_0_14px_rgba(15,42,82,0.45)]"
      style={{ background: "linear-gradient(135deg,#16386b,#0f2a52)" }}
    >
      <Landmark size={19} />
      {tu("atmBuyCoinsBtn")}
    </button>
  );
}

function AtmSign({ compact = false }: { compact?: boolean }) {
  const { tu } = useSettings();
  return (
    <div
      className={`atm-sign flex items-center gap-3 rounded-2xl ${
        compact ? "px-3 py-1.5" : "px-4 py-2.5"
      }`}
    >
      <img
        src={logoUrl}
        alt="Ediechatt"
        className={`${compact ? "h-8 w-8" : "h-11 w-11"} shrink-0 rounded-xl shadow`}
        draggable={false}
      />
      <span className="min-w-0 flex-1 leading-tight">
        <span
          className={`block truncate font-black text-white ${
            compact ? "text-base" : "text-[22px]"
          }`}
        >
          Ediechatt
        </span>
        <span className="block truncate text-[11px] font-black tracking-[0.22em] text-[#ffd23f]">
          {tu("atmMachineSign")}
        </span>
      </span>
      <AgeBadge />
    </div>
  );
}

function Screws() {
  return (
    <>
      <span className="atm-screw absolute left-2.5 top-2.5" aria-hidden />
      <span className="atm-screw absolute right-2.5 top-2.5" aria-hidden />
      <span className="atm-screw absolute bottom-2.5 left-2.5" aria-hidden />
      <span className="atm-screw absolute bottom-2.5 right-2.5" aria-hidden />
    </>
  );
}

/** A cartoon hand reaching in from the right, fingers curled to grab.
 * It takes the dispensed cash and the printed statement, then carries
 * them back out the way it came. */
function AtmHand({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 240 150"
      className={className}
      aria-hidden
      focusable="false"
    >
      {/* sleeve with a gold cuff, coming in from the right edge */}
      <path
        d="M240 38 L196 38 C188 38 184 44 184 52 L184 98 C184 106 188 112 196 112 L240 112 Z"
        fill="#0a6cff"
      />
      <rect x="184" y="38" width="10" height="74" fill="#ffd23f" />
      {/* forearm */}
      <path
        d="M188 50 C162 47 142 52 124 60 L124 96 C142 104 164 106 188 103 Z"
        fill="#f0bd8f"
        stroke="#c98a5a"
        strokeWidth="2.5"
      />
      {/* palm */}
      <path
        d="M132 56 C108 49 84 55 75 72 C66 89 74 109 95 114 C114 118 130 110 132 94 Z"
        fill="#f4c79c"
        stroke="#c98a5a"
        strokeWidth="2.5"
      />
      {/* four fingers reaching left, curled to grip */}
      {[
        { y: 56, len: 52, rot: -14 },
        { y: 74, len: 60, rot: -5 },
        { y: 92, len: 56, rot: 4 },
        { y: 108, len: 44, rot: 13 },
      ].map((f, i) => (
        <g key={i} transform={`rotate(${f.rot} 84 ${f.y})`}>
          <rect
            x={84 - f.len}
            y={f.y - 8}
            width={f.len}
            height="17"
            rx="8.5"
            fill="#f4c79c"
            stroke="#c98a5a"
            strokeWidth="2.5"
          />
          <ellipse
            cx={84 - f.len + 9}
            cy={f.y}
            rx="5.5"
            ry="4.5"
            fill="#f9e6d4"
          />
        </g>
      ))}
      {/* thumb underneath */}
      <g transform="rotate(38 96 112)">
        <rect
          x="58"
          y="104"
          width="42"
          height="17"
          rx="8.5"
          fill="#f0bd8f"
          stroke="#c98a5a"
          strokeWidth="2.5"
        />
        <ellipse cx="67" cy="112.5" rx="5.5" ry="4.5" fill="#f9e6d4" />
      </g>
    </svg>
  );
}

/** The face of the owner's own Ediechatt ATM card: every registered
 * person's card carries their own name, big and readable, with the
 * Ediechatt logo and the gold chip — like a real bank card. */
function AtmCardFace({
  userName,
  blocked = false,
  compact = false,
}: {
  userName: string;
  blocked?: boolean;
  compact?: boolean;
}) {
  const { tu } = useSettings();
  return (
    <span
      className={`atm-virtual-card relative flex w-full flex-col justify-between overflow-hidden text-left ${
        compact ? "h-full rounded-xl p-2.5" : "aspect-[1.586] rounded-2xl p-4"
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex min-w-0 items-center gap-2">
          <img
            src={logoUrl}
            alt=""
            draggable={false}
            className={`${compact ? "h-6 w-6" : "h-9 w-9"} shrink-0 rounded-md shadow`}
          />
          <span
            className={`truncate font-black leading-none text-white ${
              compact ? "text-[13px]" : "text-xl"
            }`}
          >
            Ediechatt
          </span>
        </span>
        <span className="atm-card-chip shrink-0" aria-hidden />
      </span>
      <span className="block min-w-0">
        <span
          className={`block font-extrabold tracking-[0.18em] text-white/90 ${
            compact ? "text-[11px]" : "text-base"
          }`}
        >
          •••• •••• •••• 18+
        </span>
        <span
          className={`mt-1 block font-black tracking-[0.22em] text-[#ffd23f] ${
            compact ? "text-[8px]" : "text-[10px]"
          }`}
        >
          {tu("atmCardHolder")}
        </span>
        <span
          className={`block truncate font-black uppercase leading-tight text-white ${
            compact ? "text-[12px]" : "text-[22px]"
          }`}
        >
          {userName}
        </span>
        <span
          className={`mt-0.5 block font-black tracking-[0.22em] text-[#ffd23f] ${
            compact ? "text-[8px]" : "text-[11px]"
          }`}
        >
          VIRTUAL ATM
        </span>
      </span>
      {blocked && (
        <span className="absolute inset-0 flex items-center justify-center" aria-hidden>
          <span className="-rotate-12 rounded-lg border-4 border-red-500 bg-black/35 px-4 py-1.5 text-2xl font-black tracking-[0.14em] text-red-400 shadow-[0_0_18px_rgba(239,68,68,0.65)]">
            {tu("atmCardBlockedStamp")}
          </span>
        </span>
      )}
    </span>
  );
}

/** The card coming back out of the slot when the person finishes:
 * it returns the way it came and disappears. The wrapper clips it
 * at the slot line, so it really vanishes into the machine. */
function AtmVirtualCard({
  ejecting,
  userName,
}: {
  ejecting: boolean;
  userName: string;
}) {
  if (!ejecting) return null;
  return (
    <div
      className="pointer-events-none absolute left-1/2 top-[calc(100%-13px)] z-30 h-[118px] w-[min(158px,92%)] -translate-x-1/2 overflow-hidden"
      aria-hidden
    >
      <div className="atm-card-eject absolute left-0 top-0 h-[104px] w-full">
        <AtmCardFace userName={userName} compact />
      </div>
    </div>
  );
}

/** The owner's named card standing in the middle of the phone
 * screen, on a visible place, waiting for a finger tap. One tap and
 * the card slowly slides up into the ATM; the moment it is inside,
 * the machine asks for the PIN by itself. */
function AtmWaitingCard({
  userName,
  inserting,
  notice,
  onTap,
}: {
  userName: string;
  inserting: boolean;
  notice?: string;
  onTap: () => void;
}) {
  const { tu } = useSettings();
  return (
    <div className="flex min-h-full flex-col items-center justify-center py-2 text-center">
      <h1 className="flex items-center gap-2.5 text-[26px] font-black leading-tight">
        <CreditCard size={27} className="shrink-0 text-[#ffd23f]" />
        {tu("atmCardTapTitle")}
      </h1>
      <p className="mt-2.5 max-w-[340px] text-base font-semibold leading-relaxed text-white/85">
        {tu("atmCardTapText")}
      </p>
      {notice && (
        <p
          role="status"
          className="mt-3 max-w-[340px] rounded-2xl bg-green-400/20 px-4 py-2.5 text-sm font-extrabold text-green-200"
        >
          {notice}
        </p>
      )}
      <button
        type="button"
        onClick={onTap}
        disabled={inserting}
        aria-label={tu("atmCardAria", { name: userName })}
        className={`mt-7 block w-full max-w-[350px] rounded-2xl ${
          inserting ? "atm-card-center-insert" : "atm-card-waiting"
        }`}
      >
        <AtmCardFace userName={userName} />
      </button>
      <p className="mt-6 min-h-6 text-base font-black text-[#ffd23f]" aria-live="polite">
        {inserting ? tu("atmCardInserting") : ""}
      </p>
    </div>
  );
}

/** The card slot with its blinking green light, the receipt slot and
 * the cash dispenser — one compact row under the screen, so the
 * display itself gets nearly the whole phone screen. */
function AtmSlots({
  cardEjecting = false,
  cardCycle = 0,
  userName = "",
}: {
  compact?: boolean;
  cardEjecting?: boolean;
  cardCycle?: number;
  userName?: string;
}) {
  const { tu } = useSettings();
  const labelCls =
    "flex items-center gap-1 text-[10px] font-black tracking-[0.08em] text-white/85";
  return (
    <div className="mt-1.5 grid grid-cols-3 gap-1.5">
      <div className="atm-panel relative z-20 rounded-xl px-2 py-1.5">
        <p className={labelCls}>
          <CreditCard size={12} className="shrink-0 text-[#ffd23f]" />
          <span className="min-w-0 flex-1 truncate">{tu("atmCardSlot")}</span>
          <span className="atm-card-light h-2 w-2 shrink-0 rounded-full" aria-hidden />
        </p>
        <div className="atm-slot mt-1 h-2 rounded-full" aria-hidden />
        <AtmVirtualCard key={cardCycle} ejecting={cardEjecting} userName={userName} />
      </div>
      <div className="atm-panel rounded-xl px-2 py-1.5">
        <p className={labelCls}>
          <Receipt size={12} className="shrink-0 text-[#ffd23f]" />
          <span className="min-w-0 flex-1 truncate">{tu("atmReceiptSlot")}</span>
          <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400/80" aria-hidden />
        </p>
        <div className="atm-slot mt-1 h-2 rounded-full" aria-hidden />
      </div>
      <div className="atm-panel rounded-xl px-2 py-1.5">
        <p className={labelCls}>
          <Banknote size={13} className="shrink-0 text-[#ffd23f]" />
          <span className="min-w-0 flex-1 truncate">{tu("atmCashSlot")}</span>
        </p>
        <div className="atm-slot relative mt-1 h-2 overflow-hidden rounded-full" aria-hidden>
          <div
            className="absolute left-1/2 top-1/2 h-1.5 w-3/5 -translate-x-1/2 -translate-y-1/2 rounded-sm"
            style={{
              background:
                "linear-gradient(90deg,#1d7a43,#37b24d 45%,#8ce8a8 55%,#37b24d)",
              boxShadow: "0 0 10px rgba(55,178,77,0.55)",
            }}
          />
        </div>
      </div>
    </div>
  );
}

/** Finishing at the machine: the virtual card first comes back out
 * of the slot, returns the way it came and disappears — only then
 * does the machine close (or lock, and a fresh card slides in). */
function useCardEject() {
  const [ejecting, setEjecting] = useState(false);
  const [cycle, setCycle] = useState(0);
  const timer = useRef<number | null>(null);
  useEffect(
    () => () => {
      if (timer.current != null) window.clearTimeout(timer.current);
    },
    [],
  );
  const finish = (action: () => void, reinsert = false) => {
    if (ejecting) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    if (reduced) {
      action();
      if (reinsert) setCycle((c) => c + 1);
      return;
    }
    setEjecting(true);
    timer.current = window.setTimeout(() => {
      setEjecting(false);
      if (reinsert) setCycle((c) => c + 1);
      action();
    }, 1900);
  };
  return { ejecting, cycle, finish };
}

/** The full-screen machine: sign, fascia, screen, slots and — while a
 * PIN is being typed — the physical keypad under the screen. */
function AtmMachine({
  children,
  keypad,
  footer,
  pinMode = false,
  receipt,
  receiptUserName,
  onOpenReceiptChat,
  receiptChatButton = false,
  cash = null,
  cardEjecting = false,
  cardCycle = 0,
  userName = "",
  zoomOut = false,
}: {
  children: ReactNode;
  keypad?: ReactNode;
  footer?: ReactNode;
  // The machine's screen is deliberately big — a wider fascia, a
  // larger screen and compact chrome around it — so the person sees
  // everything on the main screen (and while typing their PIN)
  // without scrolling.
  pinMode?: boolean;
  // The statement the machine just issued: the paper feeds out of
  // the cash-withdrawal slot (VÝBER PEŇAZÍ) right under it, so the
  // person sees it come out before it lands in their chat. A hand
  // then slowly takes the slip and carries it away.
  receipt?: AtmReceipt | null;
  receiptUserName?: string;
  onOpenReceiptChat?: () => void;
  // Keeps the "open the chat" button standing after the hand has
  // taken the paper away.
  receiptChatButton?: boolean;
  // Cash the machine just dispensed for a withdrawal: banknotes come
  // out of the VÝBER PEŇAZÍ slot, a hand slowly reaches in, grabs
  // them and carries them back out.
  cash?: { id: number; eurCents: number } | null;
  // The virtual card is on its way out (the person is finishing).
  cardEjecting?: boolean;
  cardCycle?: number;
  // The registered owner's name, printed on their ATM card.
  userName?: string;
  // The person finished: the whole machine shrinks back into the
  // small ATM button standing in the section.
  zoomOut?: boolean;
}) {
  const { tu } = useSettings();
  return (
    <div
      className="atm-room fixed inset-0 z-[80] flex flex-col"
      onPointerDownCapture={atmBeepOnPointerDown}
      onKeyDownCapture={atmBeepOnKeyDown}
    >
      <div
        className={`mx-auto flex min-h-0 w-full flex-1 flex-col px-1.5 pb-host-safe pt-safe sm:px-3 ${
          pinMode ? "max-w-xl" : "max-w-md"
        } ${zoomOut ? "atm-zoom-out" : "atm-zoom-in"}`}
      >
        <div className={pinMode ? "pt-1.5" : "pt-3"}>
          <AtmSign compact={pinMode} />
        </div>
        <div
          className={`atm-machine relative mb-1.5 flex min-h-0 flex-1 flex-col rounded-[28px] ${
            pinMode ? "mt-1.5 p-2" : "mt-3 p-3.5"
          }`}
        >
          <Screws />
          <div className="atm-screen-bezel flex min-h-0 flex-1 flex-col rounded-2xl p-1.5">
            <div
              className={`atm-screen min-h-0 flex-1 overflow-y-auto rounded-xl text-white ${
                pinMode ? "px-3.5 py-3.5 sm:p-5" : "p-4"
              }`}
            >
              {children}
            </div>
          </div>
          <AtmSlots
            compact={pinMode}
            cardEjecting={cardEjecting}
            cardCycle={cardCycle}
            userName={userName}
          />
          {cash && (
            <div
              key={cash.id}
              className="atm-cash-tray relative mt-1 h-[148px] shrink-0 overflow-hidden"
              aria-hidden
            >
              <div className="atm-cash-take absolute inset-x-0 top-0 flex justify-center">
                <div className="atm-cash-out relative flex pt-2">
                  {[-9, 0, 9].map((rot, i) => (
                    <img
                      key={i}
                      src={banknoteUrl}
                      alt=""
                      draggable={false}
                      className="w-[196px] shrink-0 rounded-md shadow-[0_12px_20px_rgba(0,0,0,0.5)]"
                      style={{
                        transform: `rotate(${rot}deg) translateY(${i === 1 ? 0 : 7}px)`,
                        marginLeft: i === 0 ? 0 : -150,
                        position: "relative",
                        zIndex: i,
                      }}
                    />
                  ))}
                  <span className="absolute bottom-1 left-1/2 z-10 -translate-x-1/2 whitespace-nowrap rounded-full bg-[#ffd23f] px-3 py-1 text-sm font-black text-[#4a3200] shadow">
                    {formatEur(cash.eurCents)}
                  </span>
                </div>
              </div>
              <AtmHand className="atm-hand-cash pointer-events-none absolute right-0 top-1 z-20 w-[190px] max-w-[58vw]" />
            </div>
          )}
          {(receipt || receiptChatButton) && (
            <div className="atm-receipt-tray relative mt-2 shrink-0 px-1 pb-1">
              {receipt && (
                <div key={receipt.id} className="atm-receipt-take relative">
                  <div className="atm-receipt-print mx-auto w-full max-w-[330px] overflow-hidden rounded-b-md">
                    <ReceiptPaper
                      receipt={receipt}
                      userName={receiptUserName ?? ""}
                      compact
                    />
                  </div>
                  <AtmHand className="atm-hand-receipt pointer-events-none absolute right-0 top-6 z-20 w-[185px] max-w-[56vw]" />
                </div>
              )}
              {onOpenReceiptChat && (
                <button
                  type="button"
                  onClick={onOpenReceiptChat}
                  className="mx-auto mt-2.5 flex w-full max-w-[330px] items-center justify-center gap-2 rounded-xl bg-[#ffd23f] px-4 py-3 font-black text-[#4a3200] shadow-[0_0_14px_rgba(255,190,0,0.45)]"
                >
                  <MessageCircle size={19} />
                  {tu("atmReceiptOpenChat")}
                </button>
              )}
            </div>
          )}
          {keypad}
          {footer}
        </div>
      </div>
    </div>
  );
}

/** The ATM as it stands on Domov and in the gift gallery, where the
 * wallet used to be: a miniature of the machine. One tap and the real
 * machine opens full-screen. */
export function AtmTile({ onOpen }: { onOpen: () => void }) {
  const { tu } = useSettings();
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerDown={atmBeepOnPointerDown}
      onKeyDown={atmBeepOnKeyDown}
      aria-label={tu("atmTileTitle")}
      className="atm-machine relative block w-full rounded-[26px] p-3 text-left"
    >
      <Screws />
      <AtmSign compact />
      <div className="atm-screen-bezel mt-3 rounded-2xl p-1.5">
        <div className="atm-screen rounded-xl px-4 py-3.5 text-white">
          <p className="text-lg font-black leading-tight">{tu("atmTileTitle")}</p>
          <p className="mt-1 text-sm font-semibold text-white/80">
            {tu("atmTileText")}
          </p>
          <span
            className="mt-3 inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-black text-[#4a3200] shadow-[0_0_14px_rgba(255,190,0,0.55)]"
            style={{
              background: "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
            }}
          >
            <Landmark size={16} />
            {tu("atmTileTap")}
          </span>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3 px-1" aria-hidden>
        <span className="atm-card-light h-2.5 w-2.5 shrink-0 rounded-full" />
        <span className="atm-slot h-2.5 flex-1 rounded-full" />
        <span className="grid shrink-0 grid-cols-3 gap-1">
          {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
            <span
              key={d}
              className="atm-key flex h-5 w-7 items-center justify-center rounded text-[10px] font-black"
            >
              {d}
            </span>
          ))}
        </span>
      </div>
    </button>
  );
}

/** The ATM as a small button standing in every section, in its own
 * row above the tab bar so it never covers a chat or any other
 * content: a miniature machine with its screen, card slot and name.
 * One tap and the ATM grows from this button to the whole phone
 * screen; when the person finishes, it shrinks back into this same
 * place (see the zoom classes on AtmMachine). */
export function AtmFloatingButton({ onOpen }: { onOpen: () => void }) {
  const { tu } = useSettings();
  return (
    <button
      type="button"
      onClick={onOpen}
      onPointerDown={atmBeepOnPointerDown}
      onKeyDown={atmBeepOnKeyDown}
      aria-label={tu("atmTileTitle")}
      className="atm-fab flex h-11 shrink-0 items-center gap-2 rounded-full py-1 pl-3 pr-1.5 text-[#ffd23f]"
    >
      <Landmark size={16} className="shrink-0" />
      <span className="whitespace-nowrap text-[13px] font-black leading-none">
        {tu("atmHomeBtn")}
      </span>
      <span
        className="flex h-8 w-11 shrink-0 items-center justify-center rounded-full text-[15px] font-black text-white"
        style={{
          background:
            "linear-gradient(160deg,#0a4fd6 0%,#083a8f 55%,#062a66 100%)",
          boxShadow: "inset 0 0 0 1.5px rgba(255,255,255,0.35)",
        }}
        aria-hidden
      >
        €
      </span>
      <span className="atm-card-light h-1.5 w-1.5 shrink-0 rounded-full" aria-hidden />
    </button>
  );
}

// ---------------------------------------------------------------------------
// The physical keypad: chunky metal digit keys and the classic ATM
// function column — red Cancel, yellow Clear, green Enter. The PIN
// itself lives only in the parent component's state and is sent to
// the server with every ATM operation; the server verifies it every
// time.
// ---------------------------------------------------------------------------

function PinDots({
  value,
  large = false,
}: {
  value: string;
  large?: boolean;
}) {
  return (
    <div
      className={`flex items-center justify-center ${large ? "gap-4" : "gap-3"}`}
      aria-label={`PIN: ${value.length}/4`}
    >
      {[0, 1, 2, 3].map((i) => (
        <span
          key={i}
          className={`${large ? "h-7 w-7 border-[3px]" : "h-4 w-4 border-2"} rounded-full ${
            value.length > i
              ? "border-[#ffd23f] bg-[#ffd23f] shadow-[0_0_10px_rgba(255,210,63,0.8)]"
              : "border-white/50 bg-transparent"
          }`}
        />
      ))}
    </div>
  );
}

function AtmKeypad({
  value,
  onChange,
  onCancel,
  onEnter,
  disabled,
  large = false,
}: {
  value: string;
  onChange: (v: string) => void;
  onCancel: () => void;
  onEnter?: () => void;
  disabled?: boolean;
  // The PIN keypad is bigger than a normal one — tall chunky keys
  // with large digits, so everything is easy to see and tap.
  large?: boolean;
}) {
  const { tu } = useSettings();
  const press = (d: string) => {
    if (disabled) return;
    if (value.length < 4) onChange(value + d);
  };
  const digit = (d: string) => (
    <button
      key={d}
      type="button"
      disabled={disabled}
      onClick={() => press(d)}
      aria-label={`Číslica ${d}`}
      className={`atm-key rounded-lg font-black ${
        large
          ? "h-[clamp(3.3rem,8dvh,4.3rem)] text-3xl"
          : "h-12 text-xl"
      }`}
    >
      {d}
    </button>
  );
  const fnCls = large
    ? "h-[clamp(3.3rem,8dvh,4.3rem)] text-sm"
    : "h-12 text-xs";
  return (
    <div className={`atm-panel rounded-2xl ${large ? "mt-2 p-3" : "mt-3 p-3"}`}>
      <div className={`grid grid-cols-4 ${large ? "gap-2.5" : "gap-2"}`}>
        {digit("1")}
        {digit("2")}
        {digit("3")}
        <button
          type="button"
          onClick={onCancel}
          aria-label={tu("atmKeyCancel")}
          className={`atm-key atm-key-cancel flex items-center justify-center gap-0.5 rounded-lg px-0.5 font-black ${fnCls}`}
        >
          <X size={16} className="shrink-0" />
          <span className="truncate">{tu("atmKeyCancel")}</span>
        </button>
        {digit("4")}
        {digit("5")}
        {digit("6")}
        <button
          type="button"
          disabled={disabled || value.length === 0}
          onClick={() => onChange(value.slice(0, -1))}
          aria-label={tu("atmKeyClear")}
          className={`atm-key atm-key-clear flex items-center justify-center gap-0.5 rounded-lg px-0.5 font-black ${fnCls}`}
        >
          <Delete size={16} className="shrink-0" />
          <span className="truncate">{tu("atmKeyClear")}</span>
        </button>
        {digit("7")}
        {digit("8")}
        {digit("9")}
        <button
          type="button"
          disabled={disabled || value.length < 4}
          onClick={() => onEnter?.()}
          aria-label={tu("atmKeyEnter")}
          className={`atm-key atm-key-enter row-span-2 flex items-center justify-center gap-0.5 rounded-lg px-0.5 font-black ${large ? "text-sm" : "text-xs"}`}
        >
          <Check size={16} className="shrink-0" />
          <span className="truncate">{tu("atmKeyEnter")}</span>
        </button>
        <span aria-hidden />
        {digit("0")}
        <span aria-hidden />
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The voluntary consent screen (terms section 18): every registered
// user decides freely whether to use the ATM. "Yes" records the
// consent on the server; "No" simply closes the machine — the rest of
// Edie chatt keeps working, only payments, withdrawals, purchases and
// conversions need the ATM.
// ---------------------------------------------------------------------------

function AtmConsent({
  token,
  onConsented,
  onDecline,
}: {
  token: string;
  onConsented: () => void;
  onDecline: () => void;
}) {
  const { tu, setTermsOpen } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const accept = useMutation({
    mutationFn: async () => await api.acceptAtmTerms({ token }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
      onConsented();
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div>
      <h1 className="flex items-start gap-2 text-xl font-black leading-tight">
        <Landmark size={24} className="mt-0.5 shrink-0 text-[#ffd23f]" />
        {tu("atmConsentTitle")}
      </h1>
      <p className="mt-3 text-[15px] font-semibold leading-relaxed text-white/90">
        {tu("atmConsentText")}
      </p>
      <p className="atm-screen-panel mt-3 rounded-2xl p-3.5 text-sm font-bold leading-relaxed text-[#ffe9a8]">
        {tu("atmConsentOwner")}
      </p>
      <button
        type="button"
        onClick={() => setTermsOpen(true)}
        className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-4 py-2 text-sm font-extrabold text-white"
      >
        <ShieldCheck size={16} />
        {tu("atmConsentReadTerms")}
      </button>
      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={() => accept.mutate()}
        disabled={accept.isPending}
        className="atm-key atm-key-enter mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-black disabled:opacity-60"
      >
        <Check size={20} />
        {tu("atmConsentYes")}
      </button>
      <button
        type="button"
        onClick={onDecline}
        disabled={accept.isPending}
        className="atm-screen-btn mt-3 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-base font-extrabold disabled:opacity-60"
      >
        <X size={19} />
        {tu("atmConsentNo")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// The bank-account form (holder name, real IBAN, bank) on the ATM
// screen. Shared by the ATM setup and by "change account" inside the
// ATM — it saves through the same saveBankDetails action the payout
// rules use.
// ---------------------------------------------------------------------------

function formatIbanInput(v: string): string {
  const clean = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 34);
  return clean.replace(/(.{4})/g, "$1 ").trim();
}

function BankForm({
  token,
  onSaved,
}: {
  token: string;
  onSaved: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [holder, setHolder] = useState("");
  const [iban, setIban] = useState("");
  const [bankName, setBankName] = useState("");
  const [error, setError] = useState("");

  const save = useMutation({
    mutationFn: async () =>
      await api.saveBankDetails({
        token,
        holderName: holder.trim(),
        iban,
        bankName: bankName.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bank-details"] });
      queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      setError("");
      onSaved();
    },
    onError: (e) => setError(e.message),
  });

  const submit = () => {
    setError("");
    if (!holder.trim()) {
      setError(tu("errHolder"));
      return;
    }
    if (iban.replace(/\s/g, "").length < 15) {
      setError(tu("errIban"));
      return;
    }
    save.mutate();
  };

  const inputCls =
    "w-full rounded-xl border border-white/40 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#ffd23f]";

  return (
    <div className="flex flex-col gap-3">
      <div>
        <label htmlFor="atm-holder" className="text-sm font-extrabold text-white">
          {tu("holderLabel")}
        </label>
        <input
          id="atm-holder"
          {...FIELDS.saveBankDetails.holderName}
          type="text"
          value={holder}
          onChange={(e) => setHolder(e.target.value)}
          autoComplete="name"
          placeholder={tu("holderPh")}
          className={`mt-1.5 ${inputCls}`}
        />
      </div>
      <div>
        <label htmlFor="atm-iban" className="text-sm font-extrabold text-white">
          {tu("atmIbanLabel")}
        </label>
        <input
          id="atm-iban"
          {...FIELDS.saveBankDetails.iban}
          type="text"
          value={iban}
          onChange={(e) => setIban(formatIbanInput(e.target.value))}
          autoComplete="off"
          inputMode="text"
          placeholder={tu("atmIbanPh")}
          className={`mt-1.5 ${inputCls}`}
        />
      </div>
      <div>
        <label htmlFor="atm-bank" className="text-sm font-extrabold text-white">
          {tu("bankNameLabel")}
        </label>
        <input
          id="atm-bank"
          {...FIELDS.saveBankDetails.bankName}
          type="text"
          value={bankName}
          onChange={(e) => setBankName(e.target.value)}
          autoComplete="off"
          placeholder={tu("bankNamePh")}
          className={`mt-1.5 ${inputCls}`}
        />
      </div>
      {error && (
        <p role="alert" className="text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={save.isPending}
        className="atm-key atm-key-enter mt-1 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-black disabled:opacity-60"
      >
        <Landmark size={18} />
        {save.isPending ? tu("sending") : tu("atmSaveBank")}
      </button>
    </div>
  );
}

// ---------------------------------------------------------------------------
// ATM setup: shown full-screen right after registration (and whenever
// the ATM is opened before it is set up). First the voluntary consent
// (terms section 18) — declining simply enters the app without the
// ATM. Then the real bank account (IBAN, holder, bank), then the
// user's own 4-digit PIN, typed twice on the machine's keypad.
// ---------------------------------------------------------------------------

export function AtmSetupScreen({
  token,
  userName = "",
  onDone,
  onSkip,
}: {
  token: string;
  // The registered person's name, printed on their ATM card.
  userName?: string;
  onDone: () => void;
  onSkip: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [pinStage, setPinStage] = useState<"first" | "again">("first");
  const [pin, setPin] = useState("");
  const [firstPin, setFirstPin] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const card = useCardEject();
  const [closing, setClosing] = useState(false);
  const shrinkTo = (fn: () => void) => {
    setClosing(true);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    window.setTimeout(fn, reduced ? 60 : 500);
  };
  const finishDone = () => card.finish(() => shrinkTo(onDone));
  const finishSkip = () => card.finish(() => shrinkTo(onSkip));

  const setup = useQuery({
    queryKey: ["atm-setup", token],
    queryFn: () => api.getAtmSetup({ token }),
  });

  const createPin = useMutation({
    mutationFn: async (p: string) => await api.createAtmPin({ token, pin: p }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
      setDone(true);
    },
    onError: (e) => {
      setError(e.message);
      setPin("");
      setFirstPin("");
      setPinStage("first");
    },
  });

  const onPinChange = (v: string) => {
    setError("");
    setPin(v);
    if (v.length < 4) return;
    if (pinStage === "first") {
      setFirstPin(v);
      setPin("");
      setPinStage("again");
    } else if (v === firstPin) {
      createPin.mutate(v);
    } else {
      setError(tu("atmPinMismatch"));
      setPin("");
      setFirstPin("");
      setPinStage("first");
    }
  };

  const consented = setup.data?.consented ?? false;
  const bankSaved = setup.data?.bankSaved ?? false;
  const pinStep = !done && consented && bankSaved && !setup.isPending;

  return (
    <AtmMachine
      pinMode
      userName={userName}
      zoomOut={closing}
      cardEjecting={card.ejecting}
      cardCycle={card.cycle}
      keypad={
        pinStep ? (
          <AtmKeypad
            value={pin}
            onChange={onPinChange}
            onCancel={finishSkip}
            disabled={createPin.isPending}
            large
          />
        ) : undefined
      }
    >
      {done ? (
        <div className="text-center">
          <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-400/20 text-green-300">
            <Check size={32} />
          </span>
          <h1 className="mt-4 text-2xl font-black">{tu("atmSetupDoneTitle")}</h1>
          <p className="mt-2 font-semibold text-white/80">
            {tu("atmSetupDoneText")}
          </p>
          {userName && (
            <div className="mx-auto mt-5 w-full max-w-[330px]">
              <AtmCardFace userName={userName} />
            </div>
          )}
          <button
            type="button"
            onClick={finishDone}
            className="atm-key atm-key-enter mt-6 w-full rounded-xl py-3.5 font-black"
          >
            {tu("atmEnterApp")}
          </button>
        </div>
      ) : setup.isPending ? (
        <p className="py-10 text-center font-extrabold text-white/80">
          {tu("loadingGifts")}
        </p>
      ) : !consented ? (
        <AtmConsent
          token={token}
          onConsented={() =>
            queryClient.invalidateQueries({ queryKey: ["atm-setup"] })
          }
          onDecline={finishSkip}
        />
      ) : !bankSaved ? (
        <div>
          <h1 className="text-xl font-black leading-tight">
            {tu("atmSetupWelcome")}
          </h1>
          <h2 className="mt-4 flex items-center gap-2 text-lg font-black text-[#ffd23f]">
            <Landmark size={20} /> {tu("atmSetupBankTitle")}
          </h2>
          <p className="mb-4 mt-1 text-sm font-semibold text-white/80">
            {tu("atmSetupBankText")}
          </p>
          <BankForm
            token={token}
            onSaved={() =>
              queryClient.invalidateQueries({ queryKey: ["atm-setup"] })
            }
          />
          <button
            type="button"
            onClick={finishSkip}
            className="mx-auto mt-4 block px-4 py-2 text-sm font-extrabold text-white/75 underline"
          >
            {tu("atmLater")}
          </button>
        </div>
      ) : (
        <div className="flex min-h-full flex-col justify-center py-2">
          <h1 className="flex items-center gap-2.5 text-[28px] font-black leading-tight">
            <Lock size={28} className="shrink-0 text-[#ffd23f]" />
            {tu("atmSetupPinTitle")}
          </h1>
          <p className="mt-2.5 text-base font-semibold leading-relaxed text-white/85">
            {tu("atmSetupPinText")}
          </p>
          <p className="mt-5 text-center text-lg font-black text-[#ffd23f]">
            {pinStage === "first" ? tu("atmEnterPin") : tu("atmPinAgainLabel")}
          </p>
          <div className="mt-4">
            <PinDots value={pin} large />
          </div>
          {error && (
            <p role="alert" className="mt-5 text-center text-base font-bold text-red-300">
              {error}
            </p>
          )}
        </div>
      )}
    </AtmMachine>
  );
}

// ---------------------------------------------------------------------------
// The ATM itself: the full-screen machine. Without the voluntary
// consent it shows the consent screen; without a PIN it runs the
// setup; then it opens locked — the user types their own 4-digit PIN
// on the machine's keypad, the server verifies it, and only then does
// the screen show the account: Zostatok (balance), Výber (withdraw),
// Nákup (buy), Prevod (transfer), Príjem (received). The PIN stays in
// this component's state and is re-verified by the server on every
// single operation.
// ---------------------------------------------------------------------------

type AtmSection =
  | "menu"
  | "balance"
  | "withdraw"
  | "buy"
  | "transfer"
  | "income"
  | "changepin"
  | "statement"
  | "hotel";

export function AtmScreen({
  token,
  userName,
  onClose,
  onOpenGifts,
  onOpenReceiptChat,
  initialSection = "menu",
  hotelIntent = null,
  onHotelPaid,
}: {
  token: string;
  userName: string;
  onClose: () => void;
  onOpenGifts: () => void;
  onOpenReceiptChat?: () => void;
  // Where the machine lands after the PIN: the Bankomat button next
  // to a gift opens it on Nákup, the tile on Domov on the menu.
  initialSection?: AtmSection;
  // A hotel room opened from its rent dialog: after the PIN the
  // machine goes to paying that room (buying coins first when the
  // balance is short), and a finished payment hands the person back
  // to the hotel with the room code via onHotelPaid.
  hotelIntent?: AtmHotelIntent | null;
  onHotelPaid?: (roomNumber: number, code: string, endsAt: string) => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [pin, setPin] = useState("");
  const [pinEntry, setPinEntry] = useState("");
  const [unlocked, setUnlocked] = useState(false);
  // The owner's named card first stands in the middle of the screen;
  // a finger tap slides it slowly into the machine, and only once it
  // is inside does the ATM ask for the PIN by itself.
  const [cardStage, setCardStage] = useState<"waiting" | "inserting" | "pin">(
    "waiting",
  );
  const [unblockNotice, setUnblockNotice] = useState(false);
  // Finishing shrinks the whole machine back into the small ATM
  // button in the section before it actually closes.
  const [closing, setClosing] = useState(false);
  const [pinError, setPinError] = useState("");
  const [section, setSection] = useState<AtmSection>(initialSection);
  // The statement issued by the last transaction: its paper feeds
  // out of the cash-withdrawal slot, a hand slowly takes it away —
  // the same statement is already in the user's chat, and the button
  // to open that chat stays standing. On a withdrawal the cash comes
  // first: banknotes out of the slot, a hand grabs them, and only
  // then does the statement print.
  const [printedReceipt, setPrintedReceipt] = useState<AtmReceipt | null>(
    null,
  );
  const [receiptChatButton, setReceiptChatButton] = useState(false);
  const [cash, setCash] = useState<{ id: number; eurCents: number } | null>(
    null,
  );
  const card = useCardEject();
  const timers = useRef<number[]>([]);
  const clearTimers = () => {
    timers.current.forEach((t) => window.clearTimeout(t));
    timers.current = [];
  };
  useEffect(() => clearTimers, []);
  const later = (ms: number, fn: () => void) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearPrinted = () => {
    clearTimers();
    setCash(null);
    setPrintedReceipt(null);
    setReceiptChatButton(false);
  };
  const onReceipt = (
    receipt: AtmReceipt,
    cashEurCents?: number,
    balanceCoins?: number,
  ) => {
    clearTimers();
    setReceiptChatButton(false);
    queryClient.invalidateQueries({ queryKey: ["atm-receipts"] });
    queryClient.invalidateQueries({ queryKey: ["atm-receipts-preview"] });
    const printReceipt = () => {
      setCash(null);
      setPrintedReceipt(receipt);
      playAtmPrintSound();
      // The hand takes the slip away after it has printed and the
      // person has had a moment to see it; the chat button remains.
      later(7300, () => {
        setPrintedReceipt(null);
        setReceiptChatButton(true);
      });
    };
    if (cashEurCents != null) {
      setPrintedReceipt(null);
      setCash({ id: receipt.id, eurCents: cashEurCents });
      playAtmPrintSound();
      later(4600, printReceipt);
    } else {
      printReceipt();
    }
    // Coins were just bought for a waiting hotel room and the balance
    // now covers it: once the person has seen the statement come
    // out, the machine moves them to the room payment by itself —
    // nobody is left standing in the ATM wondering where the room
    // (and its code) went. The statement is already in their chat.
    if (
      hotelIntent &&
      balanceCoins != null &&
      balanceCoins >= hotelIntent.priceCoins
    ) {
      later(2800, () => {
        clearPrinted();
        setSection("hotel");
      });
    }
  };

  const setup = useQuery({
    queryKey: ["atm-setup", token],
    queryFn: () => api.getAtmSetup({ token }),
  });

  const account = useQuery({
    queryKey: ["atm-account", token],
    queryFn: () => api.getAtmAccount({ token, pin }),
    enabled: unlocked && pin.length === 4,
  });

  const verify = useMutation({
    mutationFn: async (p: string) => await api.verifyAtmPin({ token, pin: p }),
    onSuccess: (_res, p) => {
      setPin(p);
      setUnlocked(true);
      setPinError("");
      setPinEntry("");
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
    },
    onError: (e) => {
      setPinError(e.message);
      setPinEntry("");
      // The third wrong PIN blocks the card server-side; refetching
      // the setup state swaps the PIN screen for the unblock
      // verification (IBAN + selfie with the real card).
      queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
    },
  });

  const onPinChange = (v: string) => {
    setPinError("");
    setPinEntry(v);
    if (v.length === 4) verify.mutate(v);
  };

  const lock = () => {
    setUnlocked(false);
    setPin("");
    setPinEntry("");
    setSection("menu");
    setCardStage("waiting");
    hotelRoutedRef.current = false;
    clearPrinted();
  };

  const exitTo = (fn: () => void) => {
    if (closing) return;
    setClosing(true);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    later(reduced ? 60 : 500, fn);
  };

  const insertCard = () => {
    if (cardStage !== "waiting") return;
    setUnblockNotice(false);
    setPinError("");
    setCardStage("inserting");
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    // The card slides slowly into the machine; the moment it is
    // inside, the ATM asks for the PIN by itself.
    later(reduced ? 350 : 2450, () => setCardStage("pin"));
  };

  // Opened from a hotel room's rent dialog: the moment the account
  // is on screen after the PIN, go straight to paying that room —
  // or to Nákup first when the balance does not cover it yet.
  const hotelRoutedRef = useRef(false);
  useEffect(() => {
    if (!hotelIntent || !unlocked || !account.data) return;
    if (hotelRoutedRef.current) return;
    hotelRoutedRef.current = true;
    setSection(
      account.data.balanceCoins >= hotelIntent.priceCoins ? "hotel" : "buy",
    );
  }, [hotelIntent, unlocked, account.data]);

  // The card was blocked (3 wrong PIN entries, e.g. while changing
  // the PIN): drop straight to the blocked-card verification.
  const setupCardBlocked = setup.data?.cardBlocked ?? false;
  useEffect(() => {
    if (setupCardBlocked && unlocked) {
      setUnlocked(false);
      setPin("");
      setPinEntry("");
      setCardStage("waiting");
      clearPrinted();
    }
    // clearPrinted is stable enough for this one-way transition.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setupCardBlocked, unlocked]);

  // No voluntary consent yet, or the ATM is not set up (no PIN): the
  // setup machine runs first — consent, bank account, PIN. Declining
  // the consent closes the machine; using the ATM is voluntary.
  if (setup.data && (!setup.data.consented || !setup.data.pinSet)) {
    return (
      <AtmSetupScreen
        token={token}
        userName={userName}
        onDone={() =>
          queryClient.invalidateQueries({ queryKey: ["atm-setup"] })
        }
        onSkip={onClose}
      />
    );
  }

  const data = account.data;
  const cardBlocked = setup.data?.cardBlocked ?? false;

  return (
    <AtmMachine
      pinMode
      userName={userName}
      zoomOut={closing}
      receipt={unlocked ? printedReceipt : null}
      receiptUserName={userName}
      receiptChatButton={unlocked && receiptChatButton}
      cash={unlocked ? cash : null}
      cardEjecting={card.ejecting}
      cardCycle={card.cycle}
      onOpenReceiptChat={
        onOpenReceiptChat
          ? () => card.finish(() => exitTo(onOpenReceiptChat))
          : undefined
      }
      keypad={
        !unlocked && !cardBlocked && cardStage === "pin" ? (
          <AtmKeypad
            value={pinEntry}
            onChange={onPinChange}
            onCancel={() => card.finish(() => exitTo(onClose))}
            onEnter={() => {
              if (pinEntry.length === 4) verify.mutate(pinEntry);
            }}
            disabled={verify.isPending || setup.isPending}
            large
          />
        ) : undefined
      }
      footer={
        unlocked ? (
          <div className="mt-2 grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => card.finish(lock, true)}
              aria-label={tu("atmLock")}
              className="atm-key atm-key-clear flex h-12 items-center justify-center gap-1.5 rounded-lg px-2 text-base font-black"
            >
              <Lock size={17} />
              <span className="truncate">{tu("atmLock")}</span>
            </button>
            <button
              type="button"
              onClick={() => card.finish(() => exitTo(onClose))}
              aria-label={tu("atmClose")}
              className="atm-key atm-key-cancel flex h-12 items-center justify-center gap-1.5 rounded-lg px-2 text-base font-black"
            >
              <X size={17} />
              <span className="truncate">{tu("atmExit")}</span>
            </button>
          </div>
        ) : cardStage !== "pin" || cardBlocked ? (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => exitTo(onClose)}
              aria-label={tu("atmClose")}
              className="atm-key atm-key-cancel flex h-12 w-full items-center justify-center gap-1.5 rounded-lg px-2 text-base font-black"
            >
              <X size={17} />
              <span className="truncate">{tu("atmExit")}</span>
            </button>
          </div>
        ) : undefined
      }
    >
      {!unlocked && cardBlocked ? (
        <AtmUnblockCard
          token={token}
          userName={userName}
          onUnblocked={() => {
            queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
            setPinError("");
            setPinEntry("");
            setCardStage("waiting");
            setUnblockNotice(true);
          }}
        />
      ) : !unlocked && cardStage !== "pin" ? (
        <AtmWaitingCard
          userName={userName}
          inserting={cardStage === "inserting"}
          notice={unblockNotice ? tu("atmUnblockDone") : undefined}
          onTap={insertCard}
        />
      ) : !unlocked ? (
        <div className="flex min-h-full flex-col justify-center py-2">
          <h1 className="flex items-center gap-2.5 text-[28px] font-black leading-tight">
            <Lock size={28} className="shrink-0 text-[#ffd23f]" />{" "}
            {tu("atmEnterPin")}
          </h1>
          <p className="mt-2.5 text-base font-semibold leading-relaxed text-white/85">
            {tu("atmEnterPinText")}
          </p>
          <div className="mt-6">
            <PinDots value={pinEntry} large />
          </div>
          {pinError && (
            <p role="alert" className="mt-6 text-center text-base font-bold text-red-300">
              {pinError}
            </p>
          )}
        </div>
      ) : account.isPending || !data ? (
        <p className="py-10 text-center font-extrabold text-white/80">
          {tu("loadingGifts")}
        </p>
      ) : (
        <>
          {section !== "menu" && (
            <button
              type="button"
              onClick={() => {
                setSection("menu");
                clearPrinted();
              }}
              className="atm-screen-btn mb-3 flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-extrabold"
            >
              ← {tu("atmBackToMenu")}
            </button>
          )}

          {section === "menu" && (
            <AtmMenu
              data={data}
              hotelIntent={hotelIntent}
              onPick={(next) => {
                clearPrinted();
                setSection(next);
              }}
            />
          )}
          {section === "balance" && (
            <AtmBalance
              token={token}
              data={data}
              onRequestStatement={() => {
                clearPrinted();
                setSection("statement");
              }}
            />
          )}
          {section === "withdraw" && (
            <AtmWithdraw
              token={token}
              pin={pin}
              data={data}
              onOpenGifts={() => card.finish(() => exitTo(onOpenGifts))}
              onReceipt={onReceipt}
            />
          )}
          {section === "buy" && (
            <AtmBuy
              token={token}
              pin={pin}
              data={data}
              hotelIntent={hotelIntent}
              onReceipt={onReceipt}
            />
          )}
          {section === "hotel" && hotelIntent && (
            <AtmHotelPay
              token={token}
              data={data}
              hotelIntent={hotelIntent}
              onBuyCoins={() => {
                clearPrinted();
                setSection("buy");
              }}
              onPaid={(code, endsAt) => {
                clearPrinted();
                later(1600, () =>
                  card.finish(() =>
                    exitTo(() =>
                      onHotelPaid?.(hotelIntent.roomNumber, code, endsAt),
                    ),
                  ),
                );
              }}
            />
          )}
          {section === "transfer" && (
            <AtmTransfer
              token={token}
              pin={pin}
              data={data}
              onReceipt={onReceipt}
              onBuyCoins={() => {
                clearPrinted();
                setSection("buy");
              }}
            />
          )}
          {section === "income" && <AtmIncome data={data} />}
          {section === "statement" && (
            <AtmStatement
              token={token}
              pin={pin}
              data={data}
              onReceipt={onReceipt}
            />
          )}
          {section === "changepin" && (
            <AtmChangePin
              token={token}
              onChanged={(newPin) => setPin(newPin)}
              onBack={() => setSection("menu")}
            />
          )}

          <p className="mt-4 text-center text-[13px] font-semibold text-white/60">
            {tu("atmSimNote")}
          </p>
        </>
      )}
    </AtmMachine>
  );
}

// Zmeniť PIN kód inside the ATM: the person types their current
// PIN, then the new PIN twice, on the machine's own keypad. The
// server verifies the current PIN (a wrong one counts toward the
// 3-attempt card block) and stores only a hash of the new one.
function AtmChangePin({
  token,
  onChanged,
  onBack,
}: {
  token: string;
  onChanged: (newPin: string) => void;
  onBack: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState<"current" | "new" | "again">("current");
  const [entry, setEntry] = useState("");
  const [currentPin, setCurrentPin] = useState("");
  const [newPin, setNewPin] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const change = useMutation({
    mutationFn: async (input: { currentPin: string; newPin: string }) =>
      await api.changeAtmPin({ token, ...input }),
    onSuccess: (_res, input) => {
      onChanged(input.newPin);
      setDone(true);
      setError("");
    },
    onError: (e) => {
      setError(e.message);
      setEntry("");
      setCurrentPin("");
      setNewPin("");
      setStage("current");
      // A wrong current PIN can block the card on the third try.
      queryClient.invalidateQueries({ queryKey: ["atm-setup"] });
    },
  });

  const onEntry = (v: string) => {
    setError("");
    setEntry(v);
    if (v.length < 4) return;
    if (stage === "current") {
      setCurrentPin(v);
      setEntry("");
      setStage("new");
    } else if (stage === "new") {
      setNewPin(v);
      setEntry("");
      setStage("again");
    } else if (v === newPin) {
      change.mutate({ currentPin, newPin: v });
    } else {
      setError(tu("atmPinMismatch"));
      setEntry("");
      setNewPin("");
      setStage("new");
    }
  };

  if (done) {
    return (
      <div className="text-center">
        <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-400/20 text-green-300">
          <Check size={32} />
        </span>
        <h2 className="mt-4 text-2xl font-black">{tu("atmChangePinTitle")}</h2>
        <p className="mt-2 font-semibold text-white/85">
          {tu("atmChangePinDone")}
        </p>
        <button
          type="button"
          onClick={onBack}
          className="atm-key atm-key-enter mt-6 w-full rounded-xl py-3.5 font-black"
        >
          {tu("atmBackToMenu")}
        </button>
      </div>
    );
  }

  return (
    <div>
      <h2 className="flex items-center gap-2.5 text-[24px] font-black leading-tight">
        <KeyRound size={25} className="shrink-0 text-[#ffd23f]" />
        {tu("atmChangePinTitle")}
      </h2>
      <p className="mt-4 text-center text-lg font-black text-[#ffd23f]">
        {stage === "current"
          ? tu("atmChangePinCurrent")
          : stage === "new"
            ? tu("atmChangePinNew")
            : tu("atmChangePinAgain")}
      </p>
      <div className="mt-4">
        <PinDots value={entry} large />
      </div>
      {error && (
        <p role="alert" className="mt-4 text-center text-base font-bold text-red-300">
          {error}
        </p>
      )}
      <AtmKeypad
        value={entry}
        onChange={onEntry}
        onCancel={onBack}
        disabled={change.isPending}
        large
      />
    </div>
  );
}

// A blocked card (3 wrong PIN entries): the ATM system itself
// unblocks it after the owner verifies the IBAN they entered when
// creating the ATM account and a selfie showing their real bank
// card to the phone camera. The selfie is checked on the server and
// discarded, never stored.
function AtmUnblockCard({
  token,
  userName,
  onUnblocked,
}: {
  token: string;
  userName: string;
  onUnblocked: () => void;
}) {
  const { tu } = useSettings();
  const [iban, setIban] = useState("");
  const [selfie, setSelfie] = useState<{
    dataBase64: string;
    previewUrl: string;
  } | null>(null);
  const [cameraOn, setCameraOn] = useState(false);
  const [error, setError] = useState("");
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const stopCamera = () => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    setCameraOn(false);
  };
  useEffect(
    () => () => {
      streamRef.current?.getTracks().forEach((t) => t.stop());
    },
    [],
  );

  const startCamera = async () => {
    setError("");
    try {
      if (!navigator.mediaDevices?.getUserMedia) {
        throw new Error("no camera");
      }
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "user" },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);
      // The video element mounts with cameraOn; attach next frame.
      requestAnimationFrame(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play().catch(() => undefined);
        }
      });
    } catch {
      setError(tu("atmUnblockCameraError"));
    }
  };

  const toSelfie = (source: HTMLVideoElement | HTMLImageElement) => {
    const w =
      source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const h =
      source instanceof HTMLVideoElement
        ? source.videoHeight
        : source.naturalHeight;
    if (!w || !h) return;
    const scale = Math.min(1, 1024 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(w * scale);
    canvas.height = Math.round(h * scale);
    const ctx2d = canvas.getContext("2d");
    if (!ctx2d) return;
    ctx2d.drawImage(source, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    setSelfie({
      dataBase64: dataUrl.split(",")[1] ?? "",
      previewUrl: dataUrl,
    });
    setError("");
  };

  const takePhoto = () => {
    if (videoRef.current) toSelfie(videoRef.current);
    stopCamera();
  };

  const onFile = (file: File | undefined) => {
    if (!file) return;
    // Copy the gallery pick into memory first (see pickedFile.ts):
    // on Android its permission grant can be revoked before the
    // image loads, and the selfie would never appear.
    void (async () => {
      let safeFile: File;
      try {
        safeFile = await materializePickedFile(file);
      } catch {
        setError(tu("atmUnblockCameraError"));
        return;
      }
      const url = URL.createObjectURL(safeFile);
      const img = new Image();
      img.onload = () => {
        toSelfie(img);
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        setError(tu("atmUnblockCameraError"));
      };
      img.src = url;
    })();
  };

  const unblock = useMutation({
    mutationFn: async () =>
      await api.unblockAtmCard({
        token,
        iban,
        selfie: {
          dataBase64: selfie?.dataBase64 ?? "",
          mimeType: "image/jpeg",
        },
      }),
    onSuccess: () => {
      stopCamera();
      onUnblocked();
    },
    onError: (e) => setError(e.message),
  });

  const submit = () => {
    setError("");
    if (iban.replace(/\s/g, "").length < 15) {
      setError(tu("atmUnblockNeedIban"));
      return;
    }
    if (!selfie) {
      setError(tu("atmUnblockNeedSelfie"));
      return;
    }
    unblock.mutate();
  };

  const inputCls =
    "w-full rounded-xl border border-white/40 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none placeholder:text-slate-400 focus:border-[#ffd23f]";

  return (
    <div>
      <h1 className="flex items-center gap-2.5 text-[24px] font-black leading-tight">
        <Lock size={25} className="shrink-0 text-red-400" />
        {tu("atmCardBlockedTitle")}
      </h1>
      <div className="mx-auto mt-4 w-full max-w-[320px]">
        <AtmCardFace userName={userName} blocked />
      </div>
      <p className="mt-4 text-[15px] font-semibold leading-relaxed text-white/90">
        {tu("atmCardBlockedText")}
      </p>

      <div className="mt-4">
        <label htmlFor="atm-unblock-iban" className="text-sm font-extrabold text-white">
          {tu("atmIbanLabel")}
        </label>
        <p className="mt-0.5 text-[13px] font-semibold text-white/70">
          {tu("atmUnblockIbanText")}
        </p>
        <input
          id="atm-unblock-iban"
          {...FIELDS.unblockAtmCard.iban}
          type="text"
          value={iban}
          onChange={(e) => setIban(formatIbanInput(e.target.value))}
          autoComplete="off"
          inputMode="text"
          placeholder={tu("atmIbanPh")}
          className={`mt-1.5 ${inputCls}`}
        />
      </div>

      <h2 className="mt-5 flex items-center gap-2 text-lg font-black text-[#ffd23f]">
        <Camera size={20} /> {tu("atmUnblockSelfieTitle")}
      </h2>
      <p className="mt-1 text-sm font-semibold leading-relaxed text-white/80">
        {tu("atmUnblockSelfieText")}
      </p>

      {cameraOn ? (
        <div className="mt-3">
          <video
            ref={videoRef}
            playsInline
            muted
            aria-label={tu("yourCameraAria")}
            className="aspect-[4/3] w-full -scale-x-100 rounded-2xl bg-black object-cover"
          />
          <button
            type="button"
            onClick={takePhoto}
            className="atm-key atm-key-enter mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 font-black"
          >
            <Camera size={19} />
            {tu("atmUnblockTakePhoto")}
          </button>
        </div>
      ) : selfie ? (
        <div className="mt-3">
          <img
            src={selfie.previewUrl}
            alt={tu("atmUnblockSelfieAlt")}
            className="aspect-[4/3] w-full rounded-2xl bg-black object-cover"
          />
          <button
            type="button"
            onClick={() => {
              setSelfie(null);
              void startCamera();
            }}
            className="atm-screen-btn mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-extrabold"
          >
            <RotateCcw size={18} />
            {tu("atmUnblockRetake")}
          </button>
        </div>
      ) : (
        <div className="mt-3 grid gap-2.5">
          <button
            type="button"
            onClick={() => void startCamera()}
            className="atm-key atm-key-enter flex w-full items-center justify-center gap-2 rounded-xl py-3.5 font-black"
          >
            <Camera size={19} />
            {tu("atmUnblockStartCamera")}
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="atm-screen-btn flex w-full items-center justify-center gap-2 rounded-xl py-3 font-extrabold"
          >
            <Upload size={18} />
            {tu("atmUnblockUpload")}
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            capture="user"
            aria-label={tu("atmUnblockUpload")}
            className="hidden"
            onChange={(e) => onFile(e.target.files?.[0])}
          />
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      <button
        type="button"
        onClick={submit}
        disabled={unblock.isPending}
        className="atm-key atm-key-enter mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black disabled:opacity-60"
      >
        <ShieldCheck size={20} />
        {unblock.isPending ? tu("atmUnblockChecking") : tu("atmUnblockSubmit")}
      </button>
    </div>
  );
}

function AtmMenu({
  data,
  hotelIntent = null,
  onPick,
}: {
  data: AtmAccount;
  hotelIntent?: AtmHotelIntent | null;
  onPick: (s: AtmSection) => void;
}) {
  const { tu } = useSettings();
  // The main screen is big: the balance in large type and every
  // service as a tall button in two columns, so the whole menu is
  // visible at once on a phone — nothing hides below the fold.
  const items: {
    section: AtmSection;
    icon: ReactNode;
    label: string;
    wide?: boolean;
  }[] = [
    ...(hotelIntent
      ? [
          {
            section: "hotel" as AtmSection,
            icon: <Building2 size={26} />,
            label: tu("atmHotelPayTitle", { n: hotelIntent.roomNumber }),
            wide: true,
          },
        ]
      : []),
    { section: "balance", icon: <Wallet size={26} />, label: tu("atmMenuBalance") },
    { section: "withdraw", icon: <Banknote size={26} />, label: tu("atmMenuWithdraw") },
    { section: "buy", icon: <Coins size={26} />, label: tu("atmMenuBuy") },
    { section: "transfer", icon: <ArrowLeftRight size={26} />, label: tu("atmMenuTransfer") },
    { section: "income", icon: <ArrowDownLeft size={26} />, label: tu("atmMenuIncome") },
    {
      section: "changepin",
      icon: <KeyRound size={26} />,
      label: tu("atmMenuChangePin"),
    },
    {
      section: "statement",
      icon: <Receipt size={26} />,
      label: tu("atmMenuStatement"),
      wide: !hotelIntent,
    },
  ];
  return (
    <div>
      <div className="atm-screen-panel rounded-2xl p-3.5">
        <p className="flex items-center gap-2 text-base font-extrabold text-white/75">
          <Coins size={19} className="text-[#ffd23f]" /> {tu("atmCoinsLabel")}
        </p>
        <p className="mt-0.5 text-[36px] font-black leading-tight">
          {data.balanceCoins.toLocaleString()}{" "}
          <span className="text-xl font-extrabold text-white/75">
            {tu("coinsWord")}
          </span>
        </p>
        <p className="mt-1 text-xl font-black text-[#ffd23f]">
          = {formatEur(data.balanceEurCents)}
        </p>
        {data.bank && (
          <p className="mt-2 flex items-center gap-1.5 text-base font-semibold text-white/75">
            <Landmark size={17} /> {data.bank.ibanMasked}
            {data.bank.bankName ? ` · ${data.bank.bankName}` : ""}
          </p>
        )}
      </div>
      <h2 className="mt-3 text-[22px] font-black">{tu("atmMenuPick")}</h2>
      <div className="mt-2 grid grid-cols-2 gap-2">
        {items.map((it) => (
          <button
            key={it.section}
            type="button"
            onClick={() => onPick(it.section)}
            aria-label={it.label}
            className={`atm-screen-btn flex min-h-[76px] w-full flex-col items-start justify-center gap-1 rounded-2xl px-4 py-2.5 text-left ${
              it.wide ? "col-span-2" : ""
            }`}
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#ffd23f] text-[#4a3200]">
              {it.icon}
            </span>
            <span className="w-full min-w-0 text-[18px] font-black leading-tight">
              {it.label}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

// Platba hotelovej izby inside the ATM: the room was chosen in the
// hotel, its terms agreed there, and the machine was opened for this
// payment. One big button pays the room from the ATM balance; the
// moment the payment is done, the machine hands the person back to
// the hotel, where the room code is shown.
function AtmHotelPay({
  token,
  data,
  hotelIntent,
  onBuyCoins,
  onPaid,
}: {
  token: string;
  data: AtmAccount;
  hotelIntent: AtmHotelIntent;
  onBuyCoins: () => void;
  onPaid: (code: string, endsAt: string) => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [paid, setPaid] = useState(false);
  const enough = data.balanceCoins >= hotelIntent.priceCoins;

  const pay = useMutation({
    mutationFn: async () =>
      await api.rentHotelRoom({ token, roomNumber: hotelIntent.roomNumber }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["hotel"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      setError("");
      setPaid(true);
      onPaid(res.code, res.endsAt);
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div>
      <h2 className="flex items-center gap-2.5 text-[26px] font-black leading-tight">
        <Building2 size={28} className="shrink-0 text-[#ffd23f]" />
        {tu("atmHotelPayTitle", { n: hotelIntent.roomNumber })}
      </h2>
      <div className="atm-screen-panel mt-4 rounded-2xl p-5">
        <p className="text-lg font-bold leading-relaxed">
          {tu("atmHotelPayText", {
            n: hotelIntent.roomNumber,
            price: hotelIntent.priceCoins.toLocaleString(),
            balance: data.balanceCoins.toLocaleString(),
          })}
        </p>
        {!enough && !paid && (
          <p className="mt-3 text-base font-bold leading-relaxed text-[#ffe9a8]">
            {tu("atmHotelNeedCoins", {
              n: hotelIntent.roomNumber,
              missing: (
                hotelIntent.priceCoins -
                data.balanceCoins +
                data.fees.receiptFeeCoins
              ).toLocaleString(),
            })}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-3 text-base font-bold text-red-300">
          {error}
        </p>
      )}
      {paid ? (
        <p className="mt-5 flex items-start gap-2 text-lg font-black leading-relaxed text-green-300">
          <Check size={24} className="mt-0.5 shrink-0" />
          {tu("atmHotelPaidText", { n: hotelIntent.roomNumber })}
        </p>
      ) : enough ? (
        <button
          type="button"
          onClick={() => pay.mutate()}
          disabled={pay.isPending}
          className="atm-key atm-key-enter mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-4 text-lg font-black disabled:opacity-60"
        >
          <Building2 size={22} />
          {pay.isPending
            ? tu("paying")
            : tu("atmHotelPayBtn", {
                n: hotelIntent.roomNumber,
                price: hotelIntent.priceCoins.toLocaleString(),
              })}
        </button>
      ) : (
        <button
          type="button"
          onClick={onBuyCoins}
          className="atm-key atm-key-enter mt-5 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-4 text-lg font-black"
        >
          <Coins size={22} />
          {tu("atmBuyCoinsBtn")}
        </button>
      )}
    </div>
  );
}

// Zostatok: the coin balance, its EUR value, its value in every
// currency of the app's table (the currency of the user's country
// included), and the bank account the ATM pays out to.
// Výpis účtu: checking the balance on screen is free; only when
// the person voluntarily requests a printed account statement does
// the machine print it — for 100 virtual coins to the founder. The
// paper comes out of the cash slot and lands in the Bankomat chat.
function AtmStatement({
  token,
  pin,
  data,
  onReceipt,
}: {
  token: string;
  pin: string;
  data: AtmAccount;
  onReceipt: (receipt: AtmReceipt) => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const request = useMutation({
    mutationFn: async () => await api.atmRequestStatement({ token, pin }),
    onSuccess: (res) => {
      setError("");
      setDone(true);
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      onReceipt(res.receipt);
    },
    onError: (e) => setError(e.message),
  });
  return (
    <div>
      <h2 className="flex items-center gap-2.5 text-[24px] font-black leading-tight">
        <Receipt size={25} className="shrink-0 text-[#ffd23f]" />
        {tu("atmStatementTitle")}
      </h2>
      <div className="atm-screen-panel mt-3 rounded-2xl p-4">
        <p className="text-sm font-extrabold text-white/75">
          {tu("atmCoinsLabel")}
        </p>
        <p className="mt-0.5 text-3xl font-black">
          {data.balanceCoins.toLocaleString()} {tu("coinsWord")}
        </p>
        <p className="mt-1 font-black text-[#ffd23f]">
          = {formatEur(data.balanceEurCents)}
        </p>
        <p className="mt-2 text-sm font-extrabold text-green-300">
          {tu("atmBalanceFree")}
        </p>
      </div>
      <p className="mt-4 text-[15px] font-semibold leading-relaxed text-white/90">
        {tu("atmStatementText")}
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      {done && (
        <p className="mt-3 flex items-start gap-1.5 text-sm font-bold text-green-300">
          <Check size={16} className="mt-0.5 shrink-0" />
          {tu("atmStatementDone")}
        </p>
      )}
      <button
        type="button"
        onClick={() => request.mutate()}
        disabled={request.isPending}
        className="atm-key atm-key-enter mt-5 flex w-full items-center justify-center gap-2 rounded-xl py-3.5 text-base font-black disabled:opacity-60"
      >
        <Receipt size={19} />
        {request.isPending ? tu("sending") : tu("atmStatementBtn")}
      </button>
    </div>
  );
}

function AtmBalance({
  token,
  data,
  onRequestStatement,
}: {
  token: string;
  data: AtmAccount;
  onRequestStatement: () => void;
}) {
  const { tu, lang } = useSettings();
  const [editingBank, setEditingBank] = useState(false);
  const fmt = (code: string, exponent: number, amountMinor: number) => {
    try {
      return new Intl.NumberFormat(localeOf(lang), {
        style: "currency",
        currency: code,
      }).format(amountMinor / 10 ** exponent);
    } catch {
      return `${(amountMinor / 10 ** exponent).toFixed(exponent)} ${code}`;
    }
  };
  return (
    <div>
      <h2 className="text-xl font-black">{tu("atmBalanceTitle")}</h2>
      <div className="atm-screen-panel mt-3 rounded-2xl p-4">
        <p className="text-sm font-extrabold text-white/75">{tu("atmCoinsLabel")}</p>
        <p className="mt-0.5 text-3xl font-black">
          {data.balanceCoins.toLocaleString()} {tu("coinsWord")}
        </p>
        <p className="mt-1 font-black text-[#ffd23f]">
          {tu("atmCoinValueLabel")}: {formatEur(data.balanceEurCents)}
        </p>
        <p className="mt-2 text-sm font-extrabold text-green-300">
          {tu("atmBalanceFree")}
        </p>
        <button
          type="button"
          onClick={onRequestStatement}
          className="atm-screen-btn mt-3 flex items-center gap-2 rounded-full px-4 py-2.5 text-sm font-extrabold"
        >
          <Receipt size={16} />
          {tu("atmStatementBtn")}
        </button>
      </div>

      <h3 className="mt-5 font-black">{tu("atmValuesTitle")}</h3>
      <ul className="atm-screen-panel mt-2 divide-y divide-white/15 rounded-2xl px-4">
        {data.values.map((v) => (
          <li
            key={v.code}
            className="flex items-center justify-between gap-3 py-2.5"
          >
            <span className="font-black">{v.code}</span>
            <span className="font-bold text-white/80">
              {fmt(v.code, v.exponent, v.amountMinor)}
            </span>
          </li>
        ))}
      </ul>

      <h3 className="mt-5 font-black">{tu("atmAccountLabel")}</h3>
      <div className="atm-screen-panel mt-2 rounded-2xl p-4">
        {data.bank ? (
          <>
            <p className="flex items-center gap-1.5 font-extrabold">
              <Landmark size={16} /> {data.bank.ibanMasked}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-white/75">
              {data.bank.holderName}
              {data.bank.bankName ? ` · ${data.bank.bankName}` : ""}
            </p>
          </>
        ) : (
          <p className="text-sm font-semibold text-white/80">{tu("atmNoBank")}</p>
        )}
        {editingBank ? (
          <div className="mt-3">
            <BankForm token={token} onSaved={() => setEditingBank(false)} />
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setEditingBank(true)}
            className="atm-screen-btn mt-3 rounded-full px-4 py-2 text-sm font-extrabold"
          >
            {tu("atmChangeBank")}
          </button>
        )}
      </div>
    </div>
  );
}

// Výber: convert coins to money and send the transfer to the saved
// bank account (the payout), plus the coins-for-gifts shortcut — the
// ATM coins are spent on gifts right in the gallery.
function AtmWithdraw({
  token,
  pin,
  data,
  onOpenGifts,
  onReceipt,
}: {
  token: string;
  pin: string;
  data: AtmAccount;
  onOpenGifts: () => void;
  onReceipt: (receipt: AtmReceipt, cashEurCents?: number) => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [eurInput, setEurInput] = useState("10");
  const [confirming, setConfirming] = useState(false);
  const [error, setError] = useState("");
  const [doneText, setDoneText] = useState("");

  const fees = data.fees;
  const minEur = fees.minPayoutCoins / COINS_PER_EUR;
  const eurValue = Number(eurInput.replace(",", ".")) || 0;
  const coinsNeeded = Math.round(eurValue * COINS_PER_EUR);
  const netCents = Math.max(0, coinsNeeded - fees.payoutFeeEurCents);

  const payout = useMutation({
    mutationFn: async () => await api.atmRequestPayout({ token, pin, coins: coinsNeeded }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["payouts"] });
      // The cash comes out of the slot first and a hand takes it;
      // the statement prints after that.
      onReceipt(res.receipt, res.eurCents);
      setDoneText(
        `${tu("atmWithdrawDone", {
          amount: formatEur(res.eurCents),
          iban: data.bank ? `•••• ${data.bank.ibanLast4}` : "",
          sms: data.fees.payoutSmsText,
        })} ${tu("atmReceiptPrinted", { number: res.receipt.number })}`,
      );
      setConfirming(false);
      setError("");
    },
    onError: (e) => {
      setError(e.message);
      setConfirming(false);
    },
  });

  const submit = () => {
    setError("");
    if (!data.bank) {
      setError(tu("atmNoBank"));
      return;
    }
    if (eurValue < minEur) {
      setError(tu("errMinPayout", { min: minEur }));
      return;
    }
    if (coinsNeeded + fees.receiptFeeCoins > data.balanceCoins) {
      setError(
        tu("errNotEnoughCoins", {
          need: coinsNeeded + fees.receiptFeeCoins,
          balance: data.balanceCoins,
        }),
      );
      return;
    }
    if (!confirming) {
      setConfirming(true);
      return;
    }
    payout.mutate();
  };

  return (
    <div>
      <h2 className="text-xl font-black">{tu("atmWithdrawTitle")}</h2>

      <div className="atm-screen-panel mt-3 rounded-2xl p-4">
        <h3 className="flex items-center gap-2 font-black">
          <Banknote size={18} className="text-[#ffd23f]" /> {tu("atmConvertTitle")}
        </h3>
        <p className="mt-1 text-sm font-semibold text-white/80">
          {tu("atmConvertText", {
            transfer: formatEur(fees.payoutTransferFeeEurCents),
            sms: formatEur(fees.payoutSmsFeeEurCents),
            total: formatEur(fees.payoutFeeEurCents),
            min: minEur,
          })}
        </p>
        {data.bank ? (
          <p className="mt-2 flex items-center gap-1.5 text-sm font-extrabold">
            <Landmark size={15} /> {data.bank.ibanMasked}
          </p>
        ) : (
          <p className="mt-2 text-sm font-bold text-red-300">{tu("atmNoBank")}</p>
        )}
        <label
          htmlFor="atm-eur"
          className="mt-3 block text-sm font-extrabold"
        >
          {tu("atmAmountEurLabel")}
        </label>
        <input
          id="atm-eur"
          type="text"
          inputMode="decimal"
          value={eurInput}
          onChange={(e) => {
            setEurInput(e.target.value);
            setConfirming(false);
            setDoneText("");
          }}
          className="mt-1.5 w-full rounded-xl border border-white/40 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none focus:border-[#ffd23f]"
        />
        <p className="mt-2 font-extrabold">
          {coinsNeeded.toLocaleString()} {tu("coinsWord")} → {formatEur(netCents)}
        </p>
        <p className="mt-2 flex items-start gap-1.5 text-sm font-bold text-[#ffe9a8]">
          <Receipt size={16} className="mt-0.5 shrink-0" />
          {tu("atmReceiptFeeNote", {
            fee: formatEur(fees.receiptFeeEurCents),
            coins: fees.receiptFeeCoins,
          })}
        </p>
        {error && (
          <p role="alert" className="mt-2 text-sm font-bold text-red-300">
            {error}
          </p>
        )}
        {doneText && (
          <p className="mt-2 flex items-start gap-1.5 text-sm font-bold text-green-300">
            <Check size={16} className="mt-0.5 shrink-0" /> {doneText}
          </p>
        )}
        <button
          type="button"
          onClick={submit}
          disabled={payout.isPending}
          className="atm-key atm-key-enter mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-black disabled:opacity-60"
        >
          <Banknote size={18} />
          {payout.isPending
            ? tu("sending")
            : confirming
              ? tu("confirmWithdraw")
              : tu("atmWithdrawBtn")}
        </button>
      </div>

      <div className="atm-screen-panel mt-4 rounded-2xl p-4">
        <h3 className="flex items-center gap-2 font-black">
          <Gift size={18} className="text-[#ff8fbe]" /> {tu("atmGiftCoinsTitle")}
        </h3>
        <p className="mt-1 text-sm font-semibold text-white/80">
          {tu("atmGiftCoinsText", { coins: data.balanceCoins.toLocaleString() })}
        </p>
        <button
          type="button"
          onClick={onOpenGifts}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-black text-white"
          style={{ background: "var(--gift)" }}
        >
          <Gift size={18} /> {tu("atmOpenGifts")}
        </button>
      </div>
    </div>
  );
}

// Nákup: buy coin packs into the ATM with a payment method — the same
// packs and simulated payment as everywhere in Edie chatt.
function AtmBuy({
  token,
  pin,
  data,
  hotelIntent = null,
  onReceipt,
}: {
  token: string;
  pin: string;
  data: AtmAccount;
  hotelIntent?: AtmHotelIntent | null;
  onReceipt: (
    receipt: AtmReceipt,
    cashEurCents?: number,
    balanceCoins?: number,
  ) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  // Opened for a hotel room: pre-pick the smallest pack that actually
  // covers the room after the 10-coin statement fee, so one purchase
  // is enough and the machine can move on to the room payment.
  const [packId, setPackId] = useState<string>(() => {
    if (hotelIntent) {
      const covering = data.packs.find(
        (pk) =>
          data.balanceCoins + pk.coins - data.fees.receiptFeeCoins >=
          hotelIntent.priceCoins,
      );
      if (covering) return covering.id;
      return data.packs[data.packs.length - 1]?.id ?? "";
    }
    return data.packs[0]?.id ?? "";
  });
  // After a purchase that still leaves the room short (the statement
  // fee is deducted from the balance), pre-pick the smallest pack
  // that covers what is missing, so the next purchase finishes it.
  const lastBalanceRef = useRef(data.balanceCoins);
  useEffect(() => {
    if (!hotelIntent) return;
    if (lastBalanceRef.current === data.balanceCoins) return;
    lastBalanceRef.current = data.balanceCoins;
    if (data.balanceCoins >= hotelIntent.priceCoins) return;
    const covering = data.packs.find(
      (pk) =>
        data.balanceCoins + pk.coins - data.fees.receiptFeeCoins >=
        hotelIntent.priceCoins,
    );
    if (covering) setPackId(covering.id);
  }, [hotelIntent, data.balanceCoins, data.packs, data.fees.receiptFeeCoins]);
  const [method, setMethod] = useState<PaymentMethodId>("card");
  const [error, setError] = useState("");
  const [doneText, setDoneText] = useState("");

  const buy = useMutation({
    mutationFn: async () =>
      await api.atmBuyCoins({ token, pin, packId, paymentMethod: method }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onReceipt(res.receipt, undefined, res.balanceCoins);
      setDoneText(
        `${tu("atmBuyDone", { coins: res.balanceCoins.toLocaleString() })} ${tu("atmReceiptPrinted", { number: res.receipt.number })}`,
      );
      setError("");
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div>
      <h2 className="text-2xl font-black">{tu("atmBuyTitle")}</h2>
      {hotelIntent && data.balanceCoins < hotelIntent.priceCoins && (
        <p className="atm-screen-panel mt-3 flex items-start gap-2 rounded-2xl p-4 text-base font-bold leading-relaxed text-[#ffe9a8]">
          <Building2 size={20} className="mt-0.5 shrink-0" />
          {tu("atmHotelNeedCoins", {
            n: hotelIntent.roomNumber,
            missing: (
              hotelIntent.priceCoins -
              data.balanceCoins +
              data.fees.receiptFeeCoins
            ).toLocaleString(),
          })}
        </p>
      )}
      <p className="mt-1 text-sm font-semibold text-white/80">{tu("atmBuyText")}</p>
      <p className="mt-2 flex items-start gap-1.5 text-sm font-bold text-[#ffe9a8]">
        <Receipt size={16} className="mt-0.5 shrink-0" />
        {tu("atmReceiptFeeNote", {
          fee: formatEur(data.fees.receiptFeeEurCents),
          coins: data.fees.receiptFeeCoins,
        })}
      </p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {data.packs.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPackId(p.id)}
            aria-pressed={packId === p.id}
            className={`rounded-2xl p-4 text-left ${
              packId === p.id
                ? "bg-[#ffd23f] text-[#4a3200] shadow-[0_0_16px_rgba(255,210,63,0.55)]"
                : "atm-screen-btn"
            }`}
          >
            <span className="flex items-center gap-1.5 text-xl font-black">
              <Coins size={19} className={packId === p.id ? "" : "text-[#ffd23f]"} />
              {p.coins.toLocaleString()}
            </span>
            <span
              className={`mt-0.5 block text-sm font-bold ${
                packId === p.id ? "text-[#4a3200]/75" : "text-white/75"
              }`}
            >
              {packLabelFor(lang, p.id, p.label)} · {formatEur(p.eurCents)}
            </span>
          </button>
        ))}
      </div>

      <div
        className="atm-screen-panel mt-4 rounded-2xl p-2"
        role="radiogroup"
        aria-label={tu("paymentMethodAria")}
      >
        {PAYMENT_METHODS.map((m) => (
          <button
            key={m.id}
            type="button"
            role="radio"
            aria-checked={method === m.id}
            onClick={() => setMethod(m.id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left ${
              method === m.id ? "bg-white/20" : ""
            }`}
          >
            <span
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                method === m.id ? "border-[#ffd23f]" : "border-white/40"
              }`}
            >
              {method === m.id && (
                <span className="h-2.5 w-2.5 rounded-full bg-[#ffd23f]" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block font-extrabold">
                {paymentMethodLabel(lang, m.id)}
              </span>
              <span className="block text-xs font-semibold text-white/70">
                {paymentMethodHint(lang, m.id)}
              </span>
            </span>
          </button>
        ))}
      </div>

      {error && (
        <p role="alert" className="mt-3 text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      {doneText && (
        <p className="mt-3 flex items-start gap-1.5 text-sm font-bold text-green-300">
          <Check size={16} className="mt-0.5 shrink-0" /> {doneText}
        </p>
      )}
      <button
        type="button"
        onClick={() => buy.mutate()}
        disabled={buy.isPending || !packId}
        className="atm-key atm-key-enter mt-4 flex w-full items-center justify-center gap-2 rounded-xl py-3 font-black disabled:opacity-60"
      >
        <Coins size={18} />
        {buy.isPending ? tu("paying") : tu("buyWord")}
      </button>
    </div>
  );
}

// The six darčekové balíčky, each a small beautifully decorated
// box in its own colours with a gold ribbon and bow. The box is
// drawn, not a photograph: crisp at tile size and the number badge
// stays readable on every phone.
const PACKAGE_COLORS: Record<number, { from: string; to: string; ribbon: string }> = {
  1: { from: "#ff7aa8", to: "#d81b60", ribbon: "#ffe066" },
  2: { from: "#b388ff", to: "#6a1b9a", ribbon: "#ffd23f" },
  3: { from: "#64b5f6", to: "#1565c0", ribbon: "#ffe066" },
  4: { from: "#4db6ac", to: "#00695c", ribbon: "#ffd23f" },
  5: { from: "#ffb74d", to: "#e65100", ribbon: "#fff3e0" },
  6: { from: "#9575cd", to: "#311b92", ribbon: "#ffd23f" },
};

function GiftPackageBox({ number }: { number: number }) {
  const colors = PACKAGE_COLORS[number] ?? {
    from: "#ff7aa8",
    to: "#d81b60",
    ribbon: "#ffe066",
  };
  const gradId = `atm-pkg-grad-${number}`;
  const lidId = `atm-pkg-lid-${number}`;
  return (
    <svg
      viewBox="0 0 120 98"
      className="h-20 w-24 shrink-0 drop-shadow-[0_6px_10px_rgba(0,0,0,0.45)]"
      role="img"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors.from} />
          <stop offset="100%" stopColor={colors.to} />
        </linearGradient>
        <linearGradient id={lidId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={colors.to} />
          <stop offset="100%" stopColor={colors.from} />
        </linearGradient>
      </defs>
      <ellipse cx="60" cy="92" rx="42" ry="5" fill="rgba(0,0,0,0.35)" />
      {/* sparkles around the box */}
      <path d="M14 22l1.8 4.2L20 28l-4.2 1.8L14 34l-1.8-4.2L8 28l4.2-1.8z" fill="#ffe066" />
      <path d="M104 14l1.5 3.5L109 19l-3.5 1.5L104 24l-1.5-3.5L99 19l3.5-1.5z" fill="#ffe066" />
      <path d="M108 52l1.2 2.8 2.8 1.2-2.8 1.2L108 60l-1.2-2.8L104 56l2.8-1.2z" fill="#fff3c4" />
      <circle cx="18" cy="56" r="2.2" fill="#ffe066" />
      <circle cx="98" cy="36" r="1.8" fill="#fff3c4" />
      {/* box body */}
      <rect x="24" y="44" width="72" height="46" rx="5" fill={`url(#${gradId})`} />
      {/* dots pattern on the body */}
      <circle cx="36" cy="58" r="2.4" fill="rgba(255,255,255,0.35)" />
      <circle cx="84" cy="58" r="2.4" fill="rgba(255,255,255,0.35)" />
      <circle cx="36" cy="78" r="2.4" fill="rgba(255,255,255,0.35)" />
      <circle cx="84" cy="78" r="2.4" fill="rgba(255,255,255,0.35)" />
      {/* vertical ribbon */}
      <rect x="53" y="44" width="14" height="46" fill={colors.ribbon} />
      <rect x="53" y="44" width="4" height="46" fill="rgba(255,255,255,0.45)" />
      {/* lid */}
      <rect x="18" y="32" width="84" height="15" rx="5" fill={`url(#${lidId})`} />
      <rect x="18" y="32" width="84" height="5" rx="2.5" fill="rgba(255,255,255,0.35)" />
      <rect x="53" y="32" width="14" height="15" fill={colors.ribbon} />
      <rect x="53" y="32" width="4" height="15" fill="rgba(255,255,255,0.45)" />
      {/* bow */}
      <ellipse cx="45" cy="24" rx="14" ry="8" transform="rotate(-24 45 24)" fill={colors.ribbon} />
      <ellipse cx="75" cy="24" rx="14" ry="8" transform="rotate(24 75 24)" fill={colors.ribbon} />
      <ellipse cx="45" cy="24" rx="8" ry="4.4" transform="rotate(-24 45 24)" fill="rgba(0,0,0,0.14)" />
      <ellipse cx="75" cy="24" rx="8" ry="4.4" transform="rotate(24 75 24)" fill="rgba(0,0,0,0.14)" />
      <circle cx="60" cy="27" r="6" fill={colors.ribbon} stroke="rgba(0,0,0,0.18)" strokeWidth="1.4" />
      <circle cx="58" cy="25" r="2" fill="rgba(255,255,255,0.65)" />
    </svg>
  );
}

// Prevod: coins go to another person's ATM account ONLY as a
// darčekový balíček — one of six beautifully wrapped little boxes.
// The sender pays the box's price; the recipient is credited the
// box's contents and sees it in their Príjem. No free amount.
function AtmTransfer({
  token,
  pin,
  data,
  onReceipt,
  onBuyCoins,
}: {
  token: string;
  pin: string;
  data: AtmAccount;
  onReceipt: (receipt: AtmReceipt) => void;
  onBuyCoins: () => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [contactId, setContactId] = useState<number | null>(null);
  const [packageId, setPackageId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [doneText, setDoneText] = useState("");

  const contacts = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
  });
  const list: Contact[] = contacts.data?.contacts ?? [];
  const selected = list.find((c) => c.id === contactId) ?? null;
  const selectedPackage =
    data.giftPackages.find((p) => p.id === packageId) ?? null;

  const transfer = useMutation({
    mutationFn: async () =>
      await api.atmTransferCoins({
        token,
        pin,
        contactId: contactId ?? 0,
        packageId: packageId ?? "",
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["atm-account"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onReceipt(res.receipt);
      setDoneText(
        `${tu("atmTransferDone", {
          number: selectedPackage?.number ?? 0,
          coins: (selectedPackage?.coins ?? 0).toLocaleString(),
          name: selected?.name ?? "",
        })} ${tu("atmReceiptPrinted", { number: res.receipt.number })}`,
      );
      setPackageId(null);
      setError("");
    },
    onError: (e) => setError(e.message),
  });

  const submit = () => {
    setError("");
    setDoneText("");
    if (!selected) {
      setError(tu("atmTransferWho"));
      return;
    }
    if (!selectedPackage) {
      setError(tu("atmPackagePick"));
      return;
    }
    if (
      selectedPackage.priceCoins + data.fees.receiptFeeCoins >
      data.balanceCoins
    ) {
      setError(
        tu("errNotEnoughCoins", {
          need: selectedPackage.priceCoins + data.fees.receiptFeeCoins,
          balance: data.balanceCoins,
        }),
      );
      return;
    }
    transfer.mutate();
  };

  return (
    <div>
      <h2 className="text-xl font-black">{tu("atmTransferTitle")}</h2>
      <p className="mt-1 text-sm font-semibold text-white/80">
        {tu("atmTransferText")}
      </p>
      <p className="mt-2 flex items-start gap-1.5 text-sm font-bold text-[#ffe9a8]">
        <Receipt size={16} className="mt-0.5 shrink-0" />
        {tu("atmReceiptFeeNote", {
          fee: formatEur(data.fees.receiptFeeEurCents),
          coins: data.fees.receiptFeeCoins,
        })}
      </p>

      <h3 className="mt-4 font-black">{tu("atmTransferWho")}</h3>
      {contacts.isPending ? (
        <p className="mt-2 text-center font-extrabold text-white/80">
          {tu("loadingGifts")}
        </p>
      ) : list.length === 0 ? (
        <p className="atm-screen-panel mt-2 rounded-2xl p-4 text-sm font-semibold text-white/80">
          {tu("atmTransferNoContacts")}
        </p>
      ) : (
        <ul className="mt-2">
          {list.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                disabled={c.blocked}
                onClick={() => setContactId(c.id)}
                aria-pressed={contactId === c.id}
                className={`mb-2 flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left disabled:opacity-50 ${
                  contactId === c.id
                    ? "bg-[#ffd23f] text-[#4a3200]"
                    : "atm-screen-btn"
                }`}
              >
                <Avatar
                  name={c.name}
                  color={c.color}
                  size={40}
                  photoUrl={c.photoUrl}
                  online={c.online}
                />
                <span className="min-w-0 flex-1 truncate font-extrabold">{c.name}</span>
                {contactId === c.id && <Check size={19} />}
              </button>
            </li>
          ))}
        </ul>
      )}

      <h3 className="mt-4 font-black">{tu("atmTransferAmount")}</h3>
      <div className="mt-2 grid grid-cols-2 gap-2.5">
        {data.giftPackages.map((pack) => {
          const affordable =
            pack.priceCoins + data.fees.receiptFeeCoins <= data.balanceCoins;
          const isSelected = packageId === pack.id;
          return (
            <button
              key={pack.id}
              type="button"
              onClick={() => {
                setPackageId(pack.id);
                setDoneText("");
                setError(
                  affordable
                    ? ""
                    : tu("errNotEnoughCoins", {
                        need: (
                          pack.priceCoins + data.fees.receiptFeeCoins
                        ).toLocaleString(),
                        balance: data.balanceCoins.toLocaleString(),
                      }),
                );
              }}
              aria-pressed={isSelected}
              aria-label={tu("atmPackageAria", {
                number: pack.number,
                coins: pack.coins.toLocaleString(),
                price: pack.priceCoins.toLocaleString(),
              })}
              className={`relative flex flex-col items-center rounded-3xl px-2 pb-3 pt-2.5 text-center transition ${
                isSelected
                  ? "bg-[#ffd23f]/25 shadow-[0_0_0_2.5px_#ffd23f,0_0_18px_rgba(255,210,63,0.55)]"
                  : "atm-screen-panel"
              }`}
            >
              {isSelected && (
                <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#ffd23f] text-[#4a3200]">
                  <Check size={15} strokeWidth={3.2} />
                </span>
              )}
              <span className="text-base font-black text-white">
                {tu("atmPackageName", { number: pack.number })}
              </span>
              <GiftPackageBox number={pack.number} />
              <span className="mt-1 flex items-center gap-1 text-sm font-extrabold text-white">
                <Coins size={15} className="shrink-0 text-[#ffd23f]" />
                {tu("atmPackageContains", {
                  coins: pack.coins.toLocaleString(),
                })}
              </span>
              <span
                className={`mt-1.5 rounded-full px-3 py-1 text-sm font-black ${
                  affordable
                    ? "bg-gradient-to-b from-[#ffe066] to-[#f5a623] text-[#4a3200]"
                    : "bg-red-600 text-white"
                }`}
              >
                {tu("atmPackagePrice", {
                  coins: pack.priceCoins.toLocaleString(),
                })}
              </span>
            </button>
          );
        })}
      </div>
      {selectedPackage && (
        <p className="mt-2.5 text-sm font-bold text-[#ffe9a8]">
          {tu("atmReceiptTotalDeduct", {
            total: (
              selectedPackage.priceCoins + data.fees.receiptFeeCoins
            ).toLocaleString(),
            amount: selectedPackage.priceCoins.toLocaleString(),
            feeCoins: data.fees.receiptFeeCoins,
          })}
        </p>
      )}
      {error && (
        <p role="alert" className="mt-2 text-sm font-bold text-red-300">
          {error}
        </p>
      )}
      {selectedPackage &&
        selectedPackage.priceCoins + data.fees.receiptFeeCoins >
          data.balanceCoins && (
          <button
            type="button"
            onClick={onBuyCoins}
            className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-full py-2.5 text-base font-black text-[#ffd23f]"
            style={{ background: "linear-gradient(135deg,#16386b,#0f2a52)" }}
          >
            <Coins size={18} />
            {tu("atmBuyCoinsBtn")}
          </button>
        )}
      {doneText && (
        <p className="mt-2 flex items-start gap-1.5 text-sm font-bold text-green-300">
          <Check size={16} className="mt-0.5 shrink-0" /> {doneText}
        </p>
      )}
      {/* Poslať balíček — smaller, in the Menu button's neon red
          with a neon-gold frame, like every Poslať darček button. */}
      <button
        type="button"
        onClick={submit}
        disabled={transfer.isPending}
        className="mx-auto mt-4 flex w-fit items-center justify-center gap-2 rounded-full px-7 py-2.5 text-base font-black text-white disabled:opacity-60"
        style={SEND_GIFT_STYLE}
      >
        <Gift size={18} />
        {transfer.isPending ? tu("sending") : tu("atmTransferBtn")}
      </button>
    </div>
  );
}

// Príjem: everything that landed in my ATM — gifts people sent me
// (credited automatically the moment they were sent) and coin
// transfers — with the all-time total.
function AtmIncome({ data }: { data: AtmAccount }) {
  const { tu } = useSettings();
  return (
    <div>
      <h2 className="text-xl font-black">{tu("atmIncomeTitle")}</h2>
      <p className="mt-1 text-sm font-semibold text-white/80">
        {tu("atmIncomeText")}
      </p>
      <div className="atm-screen-panel mt-3 rounded-2xl p-4">
        <p className="font-extrabold">
          {tu("atmIncomeTotal", {
            coins: data.incomeTotalCoins.toLocaleString(),
            amount: formatEur(data.incomeTotalCoins),
          })}
        </p>
      </div>
      {data.income.length === 0 ? (
        <p className="py-6 text-center text-sm font-semibold text-white/75">
          {tu("atmIncomeEmpty")}
        </p>
      ) : (
        <ul className="mt-3">
          {data.income.map((t) => (
            <li
              key={t.id}
              className="atm-screen-panel mb-2 flex items-center gap-3 rounded-2xl px-4 py-3"
            >
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
                style={{
                  background:
                    t.kind === "gift_received"
                      ? "rgba(244,63,142,0.3)"
                      : "rgba(55,178,77,0.3)",
                  color: t.kind === "gift_received" ? "#ffb3d1" : "#9be8ae",
                }}
              >
                {t.kind === "gift_received" ? (
                  <Gift size={19} />
                ) : (
                  <ArrowDownLeft size={19} />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-extrabold">{t.label}</span>
                <span className="block text-xs font-semibold text-white/70">
                  {formatFullDate(t.createdAt)} · {formatClock(t.createdAt)} ·{" "}
                  {formatEur(t.coinsDelta)}
                </span>
              </span>
              <span className="shrink-0 font-black text-green-300">
                +{t.coinsDelta.toLocaleString()}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

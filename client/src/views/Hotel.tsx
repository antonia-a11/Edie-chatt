import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
BedDouble,
Bell,
Building2,
Check,
ChevronDown,
Clock,
Gift,
KeyRound,
Landmark,
Lock,
LockOpen,
Mic,
MicOff,
PhoneOff,
RefreshCcw,
ScrollText,
SendHorizontal,
Trash2,
Video,
VideoOff,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
GiftTileVisual,
banknoteDims,
banknoteImage,
formatCallTimer,
formatClock,
formatEur,
formatFullDate,
type CurrentUser,
type GiftDef,
type HotelCallParticipant,
type HotelRoomTile,
} from "../lib";
import {
giftNameFor,
localeOf,
translateUi,
} from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { GiftMessageCard } from "./Conversation";
import { MessageDeleteButton } from "./DeleteMessage";
import { GiftActionRow, GiftPayStep } from "./Gifts";
import { GiftEffect } from "./GiftEffect";
import { openAtmMachine } from "./Atm";

const FIELDS = actionFields<typeof Actions>();


function formatEndsAt(iso: string, lang: string): string {
  return `${formatFullDate(iso)} ${translateUi(lang, "hEndsAtLine", {
    time: formatClock(iso),
  })}`;
}

// Short "reserved until" label for a room tile, e.g. "do 11. 12. 6:47".
function formatTileEndsAt(iso: string, lang: string): string {
  const d = new Date(iso);
  const date = d.toLocaleDateString(localeOf(lang), {
    day: "numeric",
    month: "numeric",
  });
  const time = d.toLocaleTimeString(localeOf(lang), {
    hour: "numeric",
    minute: "2-digit",
  });
  return translateUi(lang, "hTileUntil", { date, time });
}

/**
 * The Hotel: 30 numbered rooms behind one Hotel button. Tapping the
 * tab shows every room as a small numbered square — free rooms can be
 * rented for 30 € / 48 hours, and paying reveals the room's secret
 * opening code. Inside a rented room people chat, video-call and send
 * gifts; everything in the room deletes itself after 24 hours.
 */
export function HotelView({
  token,
  onOpenRoom,
  paidRoom = null,
  onPaidRoomClear,
}: {
  token: string;
  onOpenRoom: (roomNumber: number) => void;
  // A room just paid in the ATM: the machine hands the person back
  // here with the code, and the code dialog opens by itself.
  paidRoom?: { roomNumber: number; code: string; endsAt: string } | null;
  onPaidRoomClear?: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [rentRoom, setRentRoom] = useState<number | null>(null);
  const [rentError, setRentError] = useState("");
  const [rented, setRented] = useState<{ code: string; endsAt: string } | null>(
    null,
  );
  // The owner's safety rule: the freshly paid room's code stays on
  // screen for 10 minutes only, then it disappears and the tenant
  // uses the code they remembered (valid for the whole 48-hour
  // rental; a forgotten code is never re-issued).
  const [rentedCodeHidden, setRentedCodeHidden] = useState(false);
  useEffect(() => {
    if (!rented) {
      setRentedCodeHidden(false);
      return;
    }
    setRentedCodeHidden(false);
    const timer = setTimeout(() => setRentedCodeHidden(true), 10 * 60 * 1000);
    return () => clearTimeout(timer);
  }, [rented]);
  // The tenant must agree to the rental terms and hotel rules (shown
  // in the card under the room grid) before the pay button unlocks.
  const [termsAccepted, setTermsAccepted] = useState(false);
  // And separately, every tenant must read the room-code warning
  // (code shown for 10 minutes only; a forgotten code is never
  // re-issued and the room must be paid again) and expressly agree
  // to it before paying.
  const [codeWarningAccepted, setCodeWarningAccepted] = useState(false);

  const hotel = useQuery({
    queryKey: ["hotel", token],
    queryFn: () => api.getHotel({ token }),
    refetchInterval: 5000,
  });
  const rooms = hotel.data?.rooms ?? [];
  const balance = hotel.data?.balanceCoins;

  // The room is paid inside the ATM (see the pay button in the rent
  // dialog): when that payment finishes, the machine moves the
  // person back here and this dialog opens with the room code.
  useEffect(() => {
    if (!paidRoom) return;
    setRentRoom(paidRoom.roomNumber);
    setRented({ code: paidRoom.code, endsAt: paidRoom.endsAt });
    setRentError("");
    queryClient.invalidateQueries({ queryKey: ["hotel"] });
  }, [paidRoom, queryClient]);

  const closeRent = () => {
    setRentRoom(null);
    setRented(null);
    onPaidRoomClear?.();
  };

  const openRent = (roomNumber: number) => {
    setRentRoom(roomNumber);
    setRentError("");
    setRented(null);
    setTermsAccepted(false);
    setCodeWarningAccepted(false);
  };

  const tileTap = (room: HotelRoomTile) => {
    if (room.status === "free") {
      openRent(room.number);
    } else {
      onOpenRoom(room.number);
    }
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-3 pt-2">
      <section className="glass lux-tile rounded-3xl px-3.5 py-3">
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <Building2 size={26} />
          </span>
          <div className="min-w-0">
            <h2 className="text-lg font-black leading-tight text-[var(--text)]">
              {tu("hTitle")}
            </h2>
            <p className="mt-1.5 flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
              <Landmark size={16} className="text-[var(--accent)]" />
              {tu("hWalletLine", {
                balance: balance ?? "…",
                price: hotel.data?.priceCoins.toLocaleString(localeOf(lang)) ?? "3 000",
              })}
            </p>
          </div>
        </div>
      </section>

      {hotel.isPending && (
        <p className="py-10 text-center font-bold text-[var(--dim)]">
          {tu("hLoading")}
        </p>
      )}
      {hotel.isError && (
        <p className="py-10 text-center font-bold text-red-500">
          {tu("hLoadError")}
        </p>
      )}

      <div className="mt-2.5 grid grid-cols-5 gap-1.5">
        {rooms.map((room) => (
          <button
            key={room.number}
            type="button"
            onClick={() => tileTap(room)}
            aria-label={
              room.status === "free"
                ? tu("hTileFreeAria", { n: room.number })
                : room.status === "mine"
                  ? room.pendingRequests > 0
                    ? tu("hTileMineRequestsAria", {
                        n: room.number,
                        count: room.pendingRequests,
                      })
                    : tu("hTileMineAria", { n: room.number })
                  : room.status === "invited"
                    ? tu("hTileInvitedAria", { n: room.number })
                    : room.endsAt
                      ? tu("hTileReservedUntilAria", {
                          n: room.number,
                          date: formatEndsAt(room.endsAt, lang),
                        })
                      : tu("hTileReservedAria", { n: room.number })
            }
            className={`relative flex h-[58px] flex-col items-center justify-center gap-0 rounded-2xl border p-1 text-center shadow-sm ${
              room.status === "mine"
                ? "border-transparent text-white"
                : room.status === "invited"
                  ? "border-amber-300 bg-amber-50 dark:bg-amber-950/40"
                  : "border-[var(--border)] bg-[var(--surface)]"
            }`}
            style={
              room.status === "mine"
                ? {
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }
                : undefined
            }
          >
            <BedDouble
              size={20}
              className={
                room.status === "mine"
                  ? "text-white"
                  : room.status === "free"
                    ? "text-green-600"
                    : room.status === "invited"
                      ? "text-amber-500"
                      : "text-[var(--dim)]"
              }
            />
            <span
              className={`text-lg font-black leading-none ${
                room.status === "mine"
                  ? "text-white"
                  : "text-[var(--text)]"
              }`}
            >
              {room.number}
            </span>
            <span
              className={`text-[10px] font-extrabold leading-tight ${
                room.status === "mine"
                  ? "text-white/85"
                  : room.status === "free"
                    ? "text-green-600"
                    : room.status === "invited"
                      ? "text-amber-600 dark:text-amber-400"
                      : "text-[var(--dim)]"
              }`}
            >
              {room.status === "free"
                ? tu("hStatusFree")
                : room.status === "mine"
                  ? tu("hStatusMine")
                  : room.status === "invited"
                    ? tu("hStatusInvited")
                    : tu("hStatusReserved")}
            </span>
            {room.status !== "free" && room.endsAt && (
              <span
                className={`text-[9px] font-bold leading-tight ${
                  room.status === "mine"
                    ? "text-white/85"
                    : "text-[var(--dim)]"
                }`}
              >
                {formatTileEndsAt(room.endsAt, lang)}
              </span>
            )}
            {room.status === "mine" && room.pendingRequests > 0 && (
              <span className="absolute -right-1.5 -top-1.5 flex h-6 min-w-6 items-center justify-center gap-0.5 rounded-full bg-red-500 px-1.5 text-[11px] font-black text-white shadow-md">
                <Bell size={11} />
                {room.pendingRequests}
              </span>
            )}
          </button>
        ))}
      </div>

      <div
        className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-[var(--dim)]"
        aria-label={tu("hLegendAria")}
      >
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-green-500" />
          {tu("hLegendFree")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-[var(--accent)]" />
          {tu("hLegendMine")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-amber-400" />
          {tu("hLegendInvited")}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-gray-400" />
          {tu("hLegendReserved")}
        </span>
      </div>

      <p className="mt-2 flex items-center gap-1.5 text-xs font-semibold text-[var(--dim)]">
        <Clock size={13} />
        {tu("hFreeNote")}
      </p>

      <p className="mt-2.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
              {tu("hIntroA")}
              <strong>{tu("hIntroBold")}</strong>
              {tu("hIntroB")}
            </p>

      <section
        aria-label={tu("hTermsTitle")}
        className="glass lux-tile mt-2.5 rounded-3xl px-3.5 py-3"
      >
        <h3 className="flex items-center gap-2 font-black text-[var(--text)]">
          <ScrollText size={19} className="shrink-0 text-[var(--accent)]" />
          {tu("hTermsTitle")}
        </h3>
        <ul className="mt-1.5 list-disc space-y-1 pl-5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
          <li>{tu("hTerm1")}</li>
          <li>
            <strong className="text-[var(--text)]">{tu("hTerm2Bold")}</strong>
            {tu("hTerm2")}
          </li>
          <li>{tu("hTerm3")}</li>
          <li>{tu("hTerm4")}</li>
          <li>{tu("hTerm5")}</li>
          <li>{tu("hTerm6")}</li>
        </ul>
      </section>

      {rentRoom != null && (
        <div
          className="fixed inset-0 z-[70] flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tu("hRentAria", { n: rentRoom })}
          onClick={closeRent}
        >
          <div
            className="glass max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-t-3xl p-5 pb-safe shadow-xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-lg font-black text-[var(--text)]">
                  {tu("hRentTitle", { n: rentRoom })}
                </p>
                <p className="text-sm font-semibold text-[var(--dim)]">
                  {rented ? tu("hRentSubRented") : tu("hRentSubPick")}
                </p>
              </div>
              <button
                type="button"
                aria-label={tu("hCloseRentAria")}
                onClick={closeRent}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>

            {rented ? (
              <div className="mt-4">
                <div className="rounded-3xl border-2 border-dashed border-[var(--accent)] bg-[var(--surface-alt)] px-4 py-5 text-center">
                  <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-[var(--dim)]">
                    <KeyRound size={16} /> {tu("hSecretCodeOf", { n: rentRoom })}
                  </p>
                  <p className="mt-1 text-4xl font-black tracking-[0.3em] text-[var(--text)]">
                    {rentedCodeHidden ? "••••" : rented.code}
                  </p>
                  <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
                    {tu("hRentedText", {
                      endsAt: formatEndsAt(rented.endsAt, lang),
                    })}
                  </p>
                  <p className="mt-2 flex items-start justify-center gap-1.5 text-xs font-bold text-amber-700 dark:text-amber-300">
                    <Clock size={13} className="mt-0.5 shrink-0" />
                    {tu("hCodeRememberNote")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const n = rentRoom;
                    closeRent();
                    onOpenRoom(n);
                  }}
                  className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-full font-extrabold text-white shadow-md"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  <BedDouble size={20} /> {tu("hEnterRoom")}
                </button>
              </div>
            ) : (
              <>
                <p className="mt-4 text-sm font-semibold text-[var(--dim)]">
                  {tu("atmPayFirstText")}
                </p>
                <p className="mt-2 text-sm font-bold text-[var(--text)]">
                  {tu("hAtmReturnNote")}
                </p>
                <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
                  {tu("hRentDeduct", {
                    price:
                      hotel.data?.priceCoins.toLocaleString(localeOf(lang)) ??
                      "3 000",
                    balance: balance ?? "…",
                  })}
                </p>
                {rentError && (
                  <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                    {rentError}
                  </p>
                )}
                <label className="mt-4 flex cursor-pointer items-start gap-2.5 text-sm font-semibold leading-snug text-[var(--text)]">
                  <input
                    type="checkbox"
                    checked={termsAccepted}
                    onChange={(e) => setTermsAccepted(e.target.checked)}
                    aria-label={tu("hAgreeAria")}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-[var(--accent)]"
                  />
                  <span>
                    {tu("hAgreeA")}
                    <strong>{tu("hAgreeBold")}</strong>
                    {tu("hAgreeB")}
                  </span>
                </label>
                <div className="mt-4 rounded-3xl border-2 border-amber-500 bg-amber-50 px-4 py-3 dark:bg-amber-950/40">
                  <p className="flex items-center gap-1.5 font-black text-amber-800 dark:text-amber-200">
                    <Clock size={16} className="shrink-0" />
                    {tu("hCodeWarnTitle")}
                  </p>
                  <p className="mt-1 text-sm font-semibold leading-snug text-amber-900 dark:text-amber-100">
                    {tu("hCodeWarnText")}
                  </p>
                  <label className="mt-3 flex cursor-pointer items-start gap-2.5 text-sm font-bold leading-snug text-[var(--text)]">
                    <input
                      type="checkbox"
                      checked={codeWarningAccepted}
                      onChange={(e) =>
                        setCodeWarningAccepted(e.target.checked)
                      }
                      aria-label={tu("hCodeAgreeAria")}
                      className="mt-0.5 h-5 w-5 shrink-0 accent-amber-600"
                    />
                    <span>{tu("hCodeAgree")}</span>
                  </label>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    if (!termsAccepted) {
                      setRentError(tu("hAgreeFirst"));
                      return;
                    }
                    if (!codeWarningAccepted) {
                      setRentError(tu("hCodeAgreeFirst"));
                      return;
                    }
                    setRentError("");
                    // The whole payment happens in the ATM: PIN, buy
                    // coins first when the balance is short, pay the
                    // room there — and the machine then moves the
                    // person back to the hotel with the room code.
                    openAtmMachine("buy", {
                      roomNumber: rentRoom,
                      priceCoins: hotel.data?.priceCoins ?? 3000,
                    });
                  }}
                  className="mt-4 flex min-h-14 w-full items-center justify-center gap-2 rounded-full px-4 font-extrabold text-[#ffd23f] shadow-md"
                  style={{
                    background: "linear-gradient(135deg,#16386b,#0f2a52)",
                  }}
                >
                  <Landmark size={20} /> {tu("hPayBtn")}
                </button>
                {!termsAccepted ? (
                  <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
                    {tu("hAgreeFirst")}
                  </p>
                ) : !codeWarningAccepted ? (
                  <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
                    {tu("hCodeAgreeFirst")}
                  </p>
                ) : null}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * The gift gallery inside a hotel room: the same catalog and prices as
 * everywhere else in Edie chatt — only the Ediechatt banknotes, each
 * at its face value. One tap buys the
 * gift with coins and sends it into the room's chat, where everyone in
 * the room sees it with the usual full-screen effect.
 */
function HotelGiftCatalog({
  token,
  roomNumber,
  onSent,
}: {
  token: string;
  roomNumber: number;
  onSent?: (gift: GiftDef) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [sentName, setSentName] = useState("");
  // The gift opened in its sheet: price breakdown and the big Poslať
  // button, always visible — like the gallery.
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  const sendGift = useMutation({
    mutationFn: async (gift: GiftDef) =>
      await api.sendHotelGift({ token, roomNumber, giftId: gift.id }),
    onSuccess: (_data, gift) => {
      queryClient.invalidateQueries({ queryKey: ["hotelMessages"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setError("");
      setChosenGift(null);
      setSentName(giftNameFor(lang, gift.id, gift.name));
      onSent?.(gift);
    },
    onError: (e) => {
      setSentName("");
      setError(e.message);
    },
  });

  // "Poslať" on a gift card sends at once when the ATM balance covers
  // the gift; otherwise it opens the sheet with the Bankomat purchase.
  const sendOrBuy = (g: GiftDef) => {
    if ((shop.data?.balanceCoins ?? 0) >= g.coins) {
      sendGift.mutate(g);
    } else {
      setChosenGift(g);
    }
  };

  return (
    <div>
      <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
        {tu("hGiftWalletText", { balance: shop.data?.balanceCoins ?? "…" })}
      </p>
      {error && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      {sentName && (
        <p className="mt-3 flex items-center gap-1.5 rounded-2xl bg-green-50 px-3 py-2 text-sm font-bold text-green-700 dark:bg-green-950 dark:text-green-300">
          <Check size={16} /> {tu("hGiftSentRoom", { name: sentName })}
        </p>
      )}
      {chosenGift ? (
        <div className="mt-4">
          <button
            type="button"
            onClick={() => setChosenGift(null)}
            aria-label={tu("back")}
            className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
          >
            <ArrowLeft size={18} /> {tu("back")}
          </button>
          <div className="mt-3 flex flex-col items-center text-center">
            {banknoteImage(chosenGift.id) ? (
              <img
                src={banknoteImage(chosenGift.id) ?? ""}
                alt={tu("banknoteAlt", {
                  name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                })}
                className="h-20 w-40 rounded-xl object-cover shadow"
                loading="lazy"
                draggable={false}
              />
            ) : (
              <span
                className="flex h-20 w-20 items-center justify-center rounded-3xl"
                style={{ background: chosenGift.bg, color: chosenGift.color }}
              >
                <GiftTileVisual giftId={chosenGift.id} icon={chosenGift.icon} size={44} />
              </span>
            )}
            <p className="mt-2 text-lg font-black text-[var(--text)]">
              {giftNameFor(lang, chosenGift.id, chosenGift.name)}
            </p>
          </div>
          <div className="mt-3">
            <GiftPayStep
              gift={chosenGift}
              fees={shop.data?.fees}
              balance={shop.data?.balanceCoins}
              onSend={() => sendGift.mutate(chosenGift)}
              sendPending={sendGift.isPending}
              sendAria={tu("sendGiftAria", {
                name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                coins: chosenGift.coins,
              })}
            />
          </div>
        </div>
      ) : (
      <>
      {/* All gifts in TikTok-style compact tiles, five in a row —
          only the Ediechatt banknotes — each tile with the
          picture, price in euros, coin count and the small
          Kúpiť / Poslať / Bankomat row. */}
      <div className="mt-4 grid grid-cols-5 gap-2">
        {(shop.data?.gifts ?? [])
          .filter((g) => g.eurCents != null)
          .map((g, i) => {
            const img = banknoteImage(g.id);
            const gName = giftNameFor(lang, g.id, g.name);
            return (
              <div
                key={g.id}
                className="gift-card-fx gift-neon-gold gift-tile-move flex flex-col items-center rounded-xl p-0.5 text-center"
                style={{
                  background: g.bg,
                  color: g.color,
                  animationDelay: `${(i % 5) * 0.35}s`,
                }}
              >
                <button
                  type="button"
                  onClick={() => setChosenGift(g)}
                  aria-label={tu("banknoteCardAria", {
                    name: gName,
                    value: g.eurCents != null ? formatEur(g.eurCents) : "",
                    price: formatEur(g.coins),
                    coins: g.coins.toLocaleString(localeOf(lang)),
                  })}
                  className="block w-full"
                >
                  <span className="gift-icon-bob flex items-center justify-center py-0">
                    {img && (
                      <img
                        src={img}
                        alt={tu("banknoteAlt", { name: gName })}
                        width={banknoteDims(g.id)?.w}
                        height={banknoteDims(g.id)?.h}
                        className="mx-auto h-auto w-full rounded-md shadow"
                        loading="lazy"
                        draggable={false}
                      />
                    )}
                  </span>
                  <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                    {gName}
                  </span>
                  <span className="mt-0.5 inline-block rounded-full px-1.5 py-px text-[11px] font-black leading-tight text-[#4a3200] shadow-[0_0_8px_rgba(255,190,0,0.7)]" style={{ background: "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)" }}>
                    {formatEur(g.coins)}
                  </span>
                  <span className="block text-[8px] font-bold leading-tight text-[var(--dim)]">
                    {g.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")}
                  </span>
                </button>
                <div className="mt-0.5 w-full">
                  <GiftActionRow
                    gift={g}
                    small
                    onSelect={() => setChosenGift(g)}
                    onBuy={() => setChosenGift(g)}
                    onSend={() => sendOrBuy(g)}
                  />
                </div>
              </div>
            );
          })}
      </div>
      {shop.isPending && (
        <p className="py-8 text-center text-[var(--dim)]">
          {tu("loadingGifts")}
        </p>
      )}
      </>
      )}
    </div>
  );
}

/**
 * The gift section that lives directly inside every hotel room, under
 * the room header — the full gift gallery is right there in the room,
 * and the same catalog is one tap away during the room's video call.
 * Starts open; the header button collapses it.
 */
function HotelGiftSection({
  token,
  roomNumber,
}: {
  token: string;
  roomNumber: number;
}) {
  const { tu } = useSettings();
  const [open, setOpen] = useState(true);
  return (
    <section
      aria-label={tu("hGiftSectionAria", { n: roomNumber })}
      className="glass mx-4 mt-3 rounded-3xl p-3 shadow-sm"
    >
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label={
          open ? tu("hideGiftSection") : tu("showGiftSection")
        }
        className="flex w-full items-center gap-2.5 text-left"
      >
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: "var(--gift)" }}
        >
          <Gift size={20} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-extrabold leading-tight text-[var(--text)]">
            {tu("hGiftsWord")}
          </span>
          <span className="block text-xs font-semibold leading-tight text-[var(--dim)]">
            {tu("hGiftSectionSub")}
          </span>
        </span>
        <ChevronDown
          size={20}
          className={`shrink-0 text-[var(--dim)] transition-transform ${
            open ? "rotate-180" : ""
          }`}
        />
      </button>
      {open && (
        <div className="mt-2 max-h-[38vh] overflow-y-auto">
          <HotelGiftCatalog token={token} roomNumber={roomNumber} />
        </div>
      )}
    </section>
  );
}

/**
 * The secret-code entry of a rented hotel room: the field where the
 * room's 4-digit code is typed and the "Otvoriť izbu" button that
 * opens the room with it. It is shown both when the room is occupied
 * (the normal way in for the tenant's guests) and when the tenant has
 * the room closed — the closed screen used to be a dead end with no
 * field at all, so a person holding the code had nowhere to type it
 * and nothing to press.
 */
function HotelCodeForm({
  codeInput,
  onCodeChange,
  codeError,
  codeInfo,
  pending,
  onSubmit,
}: {
  codeInput: string;
  onCodeChange: (value: string) => void;
  codeError: string;
  codeInfo: string;
  pending: boolean;
  onSubmit: () => void;
}) {
  const { tu } = useSettings();
  return (
    <form
      className="mt-5"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <label
        htmlFor="hotel-code"
        className="text-sm font-bold text-[var(--text)]"
      >
        {tu("hCodeLabel")}
      </label>
      <input
        id="hotel-code"
        {...FIELDS.enterHotelRoom.code}
        value={codeInput}
        onChange={(e) => onCodeChange(e.target.value)}
        inputMode="numeric"
        autoComplete="off"
        placeholder={tu("hCodePh")}
        className="mt-2 h-12 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-4 text-center text-xl font-black tracking-[0.3em] text-[var(--text)]"
      />
      {codeError && (
        <p className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {codeError}
        </p>
      )}
      {codeInfo && (
        <p className="mt-2 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
          {codeInfo}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-3 flex h-12 w-full items-center justify-center gap-2 rounded-full font-extrabold text-white shadow-md disabled:opacity-60"
        style={{
          background:
            "linear-gradient(135deg,var(--accent),var(--accent-deep))",
        }}
      >
        <KeyRound size={19} />
        {pending ? tu("hVerifyingCode") : tu("hOpenRoomBtn")}
      </button>
      <p className="mt-2 text-center text-xs font-semibold text-[var(--dim)]">
        {tu("hCodeGuestNote")}
      </p>
    </form>
  );
}

/**
 * One hotel room from the inside. Who gets in is decided by the
 * server: the tenant always, invited guests while the room is open,
 * and anyone else only with the room's secret code. Inside there is
 * the room chat (auto-deleted after 24 hours), the gift gallery, a
 * group video call, and — for the tenant — the room key, the guest
 * list, the close-room button and ending the rental early.
 */
export function HotelRoomView({
  token,
  user,
  roomNumber,
  onBack,
}: {
  token: string;
  user: CurrentUser;
  roomNumber: number;
  onBack: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [codeInput, setCodeInput] = useState("");
  const [codeError, setCodeError] = useState("");
  const [codeInfo, setCodeInfo] = useState("");
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [callOpen, setCallOpen] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [panelError, setPanelError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // The owner's rule: when the tenant walks into their room, the
  // room locks itself with the tenant inside. Only the FIRST access
  // call after opening the room view says so (enteredNow) — the
  // polling calls that follow must not re-lock a room the tenant
  // deliberately opened for guests.
  const enteredRef = useRef(false);
  useEffect(() => {
    enteredRef.current = false;
  }, [roomNumber]);

  const accessQuery = useQuery({
    queryKey: ["hotelAccess", token, roomNumber],
    queryFn: () => {
      const first = !enteredRef.current;
      enteredRef.current = true;
      return api.enterHotelRoom({
        token,
        roomNumber,
        enteredNow: first || undefined,
      });
    },
    refetchInterval: 5000,
  });
  const access = accessQuery.data;
  const inside =
    access != null &&
    (access.status === "tenant" || access.status === "guest");
  const isTenant = access?.status === "tenant";

  const messagesQuery = useQuery({
    queryKey: ["hotelMessages", token, roomNumber],
    queryFn: () =>
      api.listHotelMessages({ token, roomNumber, limit: 200 }),
    refetchInterval: 3000,
    enabled: inside,
  });
  const messages = messagesQuery.data?.messages ?? [];

  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
    enabled: inside,
  });

  // Play the full-screen gift effect whenever a new gift lands in the
  // room — sent by me or by anyone else inside.
  const [fxGift, setFxGift] = useState<GiftDef | null>(null);
  const prevMaxIdRef = useRef<number | null>(null);
  useEffect(() => {
    prevMaxIdRef.current = null;
  }, [roomNumber]);
  useEffect(() => {
    if (!messagesQuery.data) return;
    const msgs = messagesQuery.data.messages;
    const maxId = msgs.length ? (msgs[msgs.length - 1]?.id ?? 0) : 0;
    if (prevMaxIdRef.current === null) {
      prevMaxIdRef.current = maxId;
      return;
    }
    if (maxId > prevMaxIdRef.current) {
      const fresh = msgs.filter(
        (m) => m.id > (prevMaxIdRef.current ?? 0) && m.kind === "gift",
      );
      prevMaxIdRef.current = maxId;
      const last = fresh[fresh.length - 1];
      if (last) {
        const def = shopQuery.data?.gifts.find((g) => g.id === last.giftId);
        setFxGift(
          def ?? {
            id: last.giftId ?? "darcek",
            name: last.giftName ?? tu("giftWord"),
            icon: last.giftIcon ?? "gift",
            coins: last.giftCoins ?? 0,
            eurCents: null,
            ownerShareEurCents: null,
            color: "#F43F8E",
            bg: "#FDE7F0",
          },
        );
      }
    }
  }, [messagesQuery.data, shopQuery.data]);

  // The room's middle column (tenant panel, gift section and the
  // messages) scrolls as ONE column between the fixed header and the
  // fixed composer — before, the panel and the gift gallery were
  // fixed-height siblings of the message list, so on a phone they
  // pushed the messages and the composer off the bottom of the
  // screen with no way to scroll them back into reach. On entering,
  // the top of the column is what shows first — for the tenant that
  // is the room controls with the code and the Otvoriť/Zatvoriť
  // button; when a new message arrives while inside, the column
  // scrolls to the newest message at the bottom.
  const positionedRef = useRef(false);
  useEffect(() => {
    positionedRef.current = false;
  }, [roomNumber]);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !inside) return;
    if (!positionedRef.current) {
      positionedRef.current = true;
      return;
    }
    el.scrollTop = el.scrollHeight;
  }, [messages.length, roomNumber, inside]);

  const enterWithCode = useMutation({
    mutationFn: async (code: string) =>
      await api.enterHotelRoom({ token, roomNumber, code }),
    onSuccess: (data) => {
      queryClient.setQueryData(["hotelAccess", token, roomNumber], data);
      queryClient.invalidateQueries({ queryKey: ["hotel"] });
      setCodeError("");
      setCodeInput("");
      // The code was right: it knocked on the door. The tenant now
      // decides with "Prijať" — say plainly that the request is on
      // its way instead of silently showing the same screen again.
      // (A guest already on the list who knocks on a closed room
      // gets the closed explanation instead.)
      setCodeInfo(
        data.myRequest === "pending"
          ? tu("hEntryRequestSent")
          : data.status === "closed"
            ? tu("hCodeCorrectClosed")
            : "",
      );
    },
    onError: (e) => setCodeError(e.message),
  });

  const send = useMutation({
    mutationFn: async (body: string) =>
      await api.sendHotelMessage({ token, roomNumber, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotelMessages"] });
      setDraft("");
      setDraftError("");
    },
    onError: (e) => setDraftError(e.message),
  });

  const toggleClosed = useMutation({
    mutationFn: async (closed: boolean) =>
      await api.setHotelRoomClosed({ token, roomNumber, closed }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotelAccess"] });
      queryClient.invalidateQueries({ queryKey: ["hotel"] });
      setPanelError("");
    },
    onError: (e) => setPanelError(e.message),
  });

  const removeGuest = useMutation({
    mutationFn: async (userId: number) =>
      await api.removeHotelGuest({ token, roomNumber, userId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotelAccess"] });
      setPanelError("");
    },
    onError: (e) => setPanelError(e.message),
  });

  // The tenant's doorbell answer: "Prijať" puts the knocking person
  // on the guest list and opens the room for them; declining refuses
  // the request.
  const respondEntry = useMutation({
    mutationFn: async (args: { requestId: number; accept: boolean }) =>
      await api.respondHotelEntryRequest({
        token,
        roomNumber,
        requestId: args.requestId,
        accept: args.accept,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotelAccess"] });
      queryClient.invalidateQueries({ queryKey: ["hotel"] });
      setPanelError("");
    },
    onError: (e) => setPanelError(e.message),
  });

  const endRental = useMutation({
    mutationFn: async () => await api.endHotelRental({ token, roomNumber }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["hotel"] });
      onBack();
    },
    onError: (e) => setPanelError(e.message),
  });

  const submit = () => {
    if (!draft.trim()) {
      setDraftError(tu("writeMessageFirst"));
      return;
    }
    send.mutate(draft.trim());
  };

  const submitCode = () => {
    if (!codeInput.trim()) {
      setCodeError(tu("hCodeFirst"));
      return;
    }
    setCodeInfo("");
    enterWithCode.mutate(codeInput.trim());
  };

  if (accessQuery.isPending) {
    return (
      <div className="flex h-full items-center justify-center">
        <p className="font-bold text-[var(--dim)]">{tu("hOpeningRoom")}</p>
      </div>
    );
  }

  if (!access || access.status === "free") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
        >
          <ArrowLeft size={20} /> {tu("hBackToHotel")}
        </button>
        <div className="glass mt-6 rounded-3xl p-6 text-center shadow-sm">
          <BedDouble size={40} className="mx-auto text-green-600" />
          <p className="mt-3 text-lg font-black text-[var(--text)]">
            {tu("hRoomFreeTitle", { n: roomNumber })}
          </p>
          <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
            {tu("hRoomFreeText")}
          </p>
        </div>
      </div>
    );
  }

  if (access.status === "occupied") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
        >
          <ArrowLeft size={20} /> {tu("hBackToHotel")}
        </button>
        <div className="glass mt-6 rounded-3xl p-6 shadow-sm">
          <div className="text-center">
            <Lock size={40} className="mx-auto text-[var(--accent)]" />
            <p className="mt-3 text-lg font-black text-[var(--text)]">
              {tu("hRoomOccupiedTitle", { n: roomNumber })}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
              {tu("hRoomOccupiedText")}
              {access.endsAt &&
                ` ${tu("hOccupiedUntil", {
                  date: formatEndsAt(access.endsAt, lang),
                })}`}
            </p>
          </div>
          {access.myRequest === "pending" ? (
            <p className="mt-5 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              {tu("hEntryRequestSent")}
            </p>
          ) : (
            <>
              {access.myRequest === "declined" && (
                <p className="mt-5 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                  {tu("hEntryRequestDeclined")}
                </p>
              )}
              <HotelCodeForm
                codeInput={codeInput}
                onCodeChange={(v) => {
                  setCodeInput(v);
                  setCodeInfo("");
                }}
                codeError={codeError}
                codeInfo={codeInfo}
                pending={enterWithCode.isPending}
                onSubmit={submitCode}
              />
            </>
          )}
        </div>
      </div>
    );
  }

  if (access.status === "closed") {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 pt-6">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
        >
          <ArrowLeft size={20} /> {tu("hBackToHotel")}
        </button>
        <div className="glass mt-6 rounded-3xl p-6 shadow-sm">
          <div className="text-center">
            <Lock size={40} className="mx-auto text-red-500" />
            <p className="mt-3 text-lg font-black text-[var(--text)]">
              {tu("hClosedTitle", { n: roomNumber })}
            </p>
            <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
              {tu("hClosedText")}
              {access.endsAt &&
                ` ${tu("hClosedUntil", {
                  date: formatEndsAt(access.endsAt, lang),
                })}`}
            </p>
          </div>
          {access.myRequest === "pending" ? (
            <p className="mt-5 rounded-2xl bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-700 dark:bg-amber-950 dark:text-amber-300">
              {tu("hEntryRequestSent")}
            </p>
          ) : (
            <>
              {access.myRequest === "declined" && (
                <p className="mt-5 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                  {tu("hEntryRequestDeclined")}
                </p>
              )}
              <HotelCodeForm
                codeInput={codeInput}
                onCodeChange={(v) => {
                  setCodeInput(v);
                  setCodeInfo("");
                }}
                codeError={codeError}
                codeInfo={codeInfo}
                pending={enterWithCode.isPending}
                onSubmit={submitCode}
              />
            </>
          )}
        </div>
      </div>
    );
  }

  let lastDay = "";

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
      <header className="glass flex items-center gap-1 px-2 py-2 shadow-sm">
        <button
          type="button"
          aria-label={tu("hBackToRoomListAria")}
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent)]"
        >
          <ArrowLeft size={24} />
        </button>
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-white"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          <BedDouble size={20} />
        </span>
        <div className="min-w-0 flex-1 pl-2">
          <p className="truncate font-extrabold leading-tight text-[var(--text)]">
            {tu("hRoomTitle", { n: roomNumber })}
            {access.closed && (
              <span className="ml-2 rounded-full bg-red-500 px-2 py-0.5 align-middle text-[11px] font-black text-white">
                {tu("hClosedBadge")}
              </span>
            )}
          </p>
          <p className="truncate text-xs font-semibold leading-tight text-[var(--dim)]">
            {access.endsAt
              ? tu("hTenantLineUntil", {
                  name: access.tenantName ?? tu("userFallback"),
                  date: formatEndsAt(access.endsAt, lang),
                })
              : tu("hTenantLine", {
                  name: access.tenantName ?? tu("userFallback"),
                })}
          </p>
        </div>
        <button
          type="button"
          aria-label={tu("hVideoCallRoomAria", { n: roomNumber })}
          onClick={() => setCallOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          <Video size={22} />
        </button>
      </header>

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto">
      {isTenant && (
        <section
          aria-label={tu("hTenantPanelAria")}
          className="glass mx-4 mt-3 rounded-3xl p-4 shadow-sm"
        >
          <p className="flex items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
            <KeyRound size={16} /> {tu("hSecretCodeLabel")}
          </p>
          {access.code ? (
            <p className="mt-0.5 text-3xl font-black tracking-[0.3em] text-[var(--text)]">
              {access.code}
            </p>
          ) : (
            <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
              {tu("hCodeHiddenNote")}
            </p>
          )}
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            {tu("hCodeShareNote")}
          </p>

          <p className="mt-3 text-sm font-bold text-[var(--text)]">
            {tu("hGuestsInRoom", { count: access.guests.length })}
          </p>
          {access.guests.length === 0 ? (
            <p className="text-sm font-semibold text-[var(--dim)]">
              {tu("hNoGuests")}
            </p>
          ) : (
            <ul className="mt-1 flex flex-col gap-1.5">
              {access.guests.map((g) => (
                <li
                  key={g.userId}
                  className="flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2"
                >
                  <Avatar name={g.userName} color="blue" size={30} />
                  <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                    {g.userName}
                  </span>
                  <button
                    type="button"
                    disabled={removeGuest.isPending}
                    onClick={() => removeGuest.mutate(g.userId)}
                    aria-label={tu("hRemoveGuestAria", { name: g.userName })}
                    className="flex h-9 items-center gap-1 rounded-full bg-red-50 px-3 text-sm font-extrabold text-red-600 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
                  >
                    <Trash2 size={15} /> {tu("hRemoveVerb")}
                  </button>
                </li>
              ))}
            </ul>
          )}

          {access.pendingRequests.length > 0 && (
            <>
              <p className="mt-3 flex items-center gap-1.5 text-sm font-bold text-[var(--text)]">
                <Bell size={16} className="text-red-500" />
                {tu("hEntryRequestsTitle", {
                  count: access.pendingRequests.length,
                })}
              </p>
              <ul className="mt-1 flex flex-col gap-1.5">
                {access.pendingRequests.map((r) => (
                  <li
                    key={r.id}
                    className="flex items-center gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2"
                  >
                    <Avatar name={r.userName} color="blue" size={30} />
                    <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                      {r.userName}
                    </span>
                    <button
                      type="button"
                      disabled={respondEntry.isPending}
                      onClick={() =>
                        respondEntry.mutate({
                          requestId: r.id,
                          accept: true,
                        })
                      }
                      aria-label={tu("hAcceptEntryAria", { name: r.userName })}
                      className="flex h-9 items-center gap-1 rounded-full bg-green-600 px-3 text-sm font-extrabold text-white disabled:opacity-60"
                    >
                      <Check size={15} /> {tu("hAcceptBtn")}
                    </button>
                    <button
                      type="button"
                      disabled={respondEntry.isPending}
                      onClick={() =>
                        respondEntry.mutate({
                          requestId: r.id,
                          accept: false,
                        })
                      }
                      aria-label={tu("hDeclineEntryAria", {
                        name: r.userName,
                      })}
                      className="flex h-9 items-center gap-1 rounded-full bg-red-50 px-3 text-sm font-extrabold text-red-600 disabled:opacity-60 dark:bg-red-950 dark:text-red-300"
                    >
                      <X size={15} /> {tu("hDeclineBtn")}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}

          {panelError && (
            <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {panelError}
            </p>
          )}

          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={toggleClosed.isPending}
              onClick={() => toggleClosed.mutate(!access.closed)}
              aria-label={
                access.closed
                  ? tu("hOpenRoomGuestsAria")
                  : tu("hCloseRoomGuestsAria")
              }
              className={`flex h-11 items-center gap-1.5 rounded-full px-4 font-extrabold text-white shadow-sm disabled:opacity-60 ${
                access.closed ? "bg-green-600" : "bg-red-500"
              }`}
            >
              {access.closed ? <LockOpen size={18} /> : <Lock size={18} />}
              {access.closed ? tu("hOpenRoomBtn2") : tu("hCloseRoomBtn")}
            </button>
            {confirmEnd ? (
              <>
                <button
                  type="button"
                  disabled={endRental.isPending}
                  onClick={() => endRental.mutate()}
                  className="flex h-11 items-center gap-1.5 rounded-full bg-red-600 px-4 font-extrabold text-white shadow-sm disabled:opacity-60"
                >
                  <Trash2 size={18} /> {tu("hConfirmEndBtn")}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmEnd(false)}
                  className="flex h-11 items-center rounded-full bg-[var(--surface-alt)] px-4 font-extrabold text-[var(--text)]"
                >
                  {tu("cancel")}
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmEnd(true)}
                className="flex h-11 items-center gap-1.5 rounded-full border-2 border-red-300 px-4 font-extrabold text-red-600 dark:border-red-800 dark:text-red-300"
              >
                <Trash2 size={18} /> {tu("hEndRentalBtn")}
              </button>
            )}
          </div>
          <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
            {tu("hClosedNote")}
          </p>
          <p className="mt-2 flex items-start gap-1.5 text-xs font-bold text-[var(--text)]">
            <ScrollText size={14} className="mt-0.5 shrink-0 text-[var(--accent)]" />
            {tu("hTenantResponsible")}
          </p>
        </section>
      )}

      {!isTenant && access.guests.length > 0 && (
        <p className="mx-4 mt-3 text-xs font-semibold text-[var(--dim)]">
          {tu("hGuestsLine", {
            names: access.guests.map((g) => g.userName).join(", "),
          })}
        </p>
      )}

      <HotelGiftSection token={token} roomNumber={roomNumber} />

      {/* No permanent 24-hour-deletion note in the room either: that
          notice appears only once, with a read-confirmation button,
          and disappears for good once confirmed (see App.tsx). */}

      <div className="px-4 py-3">
        {messagesQuery.isPending && (
          <p className="py-6 text-center font-bold text-[var(--dim)]">
            {tu("loadingMessages")}
          </p>
        )}
        {messages.length === 0 && !messagesQuery.isPending && (
          <p className="py-6 text-center text-sm font-semibold text-[var(--dim)]">
            {tu("hNoMessages")}
          </p>
        )}
        <div className="flex flex-col gap-1.5">
          {messages.map((m) => {
            const day = new Date(m.createdAt).toDateString();
            const showDay = day !== lastDay;
            lastDay = day;
            const mine = m.senderUserId != null && m.senderUserId === user.id;
            const senderName = m.senderName ?? tu("userFallback");
            return (
              <div key={m.id}>
                {showDay && (
                  <p className="py-2 text-center text-xs font-bold text-[var(--dim)]">
                    {formatFullDate(m.createdAt)}
                  </p>
                )}
                {!mine && (
                  <p className="pl-9 text-[11px] font-bold text-[var(--dim)]">
                    {senderName}
                  </p>
                )}
                <div
                  className={`flex items-end gap-2 ${
                    mine ? "justify-end" : "justify-start"
                  }`}
                >
                  {!mine && (
                    <Avatar name={senderName} color="blue" size={28} />
                  )}
                  {mine && (
                    <MessageDeleteButton
                      mine
                      isGift={m.kind === "gift"}
                      onDelete={async () => {
                        await api.deleteHotelMessage({
                          token,
                          roomNumber,
                          messageId: m.id,
                        });
                        queryClient.invalidateQueries({
                          queryKey: ["hotelMessages"],
                        });
                      }}
                    />
                  )}
                  {m.kind === "gift" ? (
                    <div>
                      <GiftMessageCard
                        token={token}
                        message={{
                          id: m.id,
                          sender: "contact",
                          senderUserId: m.senderUserId,
                          senderName: m.senderName,
                          kind: m.kind,
                          body: m.body,
                          giftId: m.giftId,
                          giftName: m.giftName,
                          giftIcon: m.giftIcon,
                          giftCoins: m.giftCoins,
                          mediaUrl: null,
                          mediaType: null,
                          mediaMime: null,
                          mediaExpiresAt: null,
                          createdAt: m.createdAt,
                        }}
                      />
                      <p
                        className={`mt-1 text-[11px] font-semibold text-[var(--dim)] ${
                          mine ? "text-right" : ""
                        }`}
                      >
                        {formatClock(m.createdAt)}
                      </p>
                    </div>
                  ) : (
                    <div
                      className={`max-w-[78%] px-3.5 py-2 text-base leading-snug shadow-sm ${
                        mine
                          ? "rounded-3xl rounded-br-md text-white"
                          : "rounded-3xl rounded-bl-md bg-[var(--surface)] text-[var(--text)]"
                      }`}
                      style={
                        mine
                          ? {
                              background:
                                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                            }
                          : undefined
                      }
                    >
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p
                        className={`mt-0.5 text-right text-[11px] font-semibold ${
                          mine ? "text-white/75" : "text-[var(--dim)]"
                        }`}
                      >
                        {formatClock(m.createdAt)}
                      </p>
                    </div>
                  )}
                  {!mine && (
                    <MessageDeleteButton
                      mine={false}
                      isGift={m.kind === "gift"}
                      onDelete={async () => {
                        await api.deleteHotelMessage({
                          token,
                          roomNumber,
                          messageId: m.id,
                        });
                        queryClient.invalidateQueries({
                          queryKey: ["hotelMessages"],
                        });
                      }}
                    />
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
      </div>

      <div className="glass px-3 pt-2 pb-safe shadow-[0_-2px_12px_rgba(20,24,60,0.06)]">
        {draftError && (
          <p className="pb-1 text-sm font-semibold text-red-500">
            {draftError}
          </p>
        )}
        <form
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label className="min-w-0 flex-1">
            <span className="sr-only">{tu("hMsgToRoomLabel")}</span>
            <textarea
              {...FIELDS.sendHotelMessage.body}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              rows={1}
              placeholder={tu("hMsgToRoomPh")}
              aria-label={tu("hMsgToRoomLabel")}
              className="max-h-28 w-full resize-none rounded-3xl border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--text)]"
            />
          </label>
          <button
            type="submit"
            disabled={send.isPending}
            aria-label={tu("hSendMsgRoomAria")}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <SendHorizontal size={20} />
          </button>
        </form>
      </div>

      {callOpen && (
        <HotelVideoCall
          token={token}
          user={user}
          roomNumber={roomNumber}
          onClose={() => setCallOpen(false)}
        />
      )}
      {fxGift && (
        <GiftEffect gift={fxGift} onDone={() => setFxGift(null)} />
      )}
    </div>
  );
}

const HOTEL_ICE_SERVERS: RTCIceServer[] = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
    ],
  },
];

interface HotelPeerConn {
  pc: RTCPeerConnection;
  pendingIce: string[];
  remoteSet: boolean;
}

function HotelPeerVideo({
  stream,
  tick,
  label,
}: {
  stream: MediaStream | null;
  tick: number;
  label: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current && stream) ref.current.srcObject = stream;
  }, [stream, tick]);
  return (
    <video
      ref={ref}
      autoPlay
      playsInline
      aria-label={label}
      className="absolute inset-0 h-full w-full object-cover"
    />
  );
}

/**
 * Group video call inside a hotel room — Messenger-style, NOT a
 * broadcast: everyone in the room who taps the video button joins the
 * same call at once as an equal participant, all see and hear each
 * other in a grid, nobody goes live alone and nobody waits. Media
 * flows peer-to-peer over WebRTC in a mesh; signaling goes through
 * the app's server by polling. Calls are never recorded — nothing of
 * a hotel call is kept. The gift panel works during the call.
 */
function HotelVideoCall({
  token,
  user,
  roomNumber,
  onClose,
}: {
  token: string;
  user: CurrentUser;
  roomNumber: number;
  onClose: () => void;
}) {
  const { tu, lang } = useSettings();
  const [callGiftOpen, setCallGiftOpen] = useState(false);
  const [callSentName, setCallSentName] = useState("");
  const [callError, setCallError] = useState("");
  const [seconds, setSeconds] = useState(0);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const [facing, setFacing] = useState<"user" | "environment">("user");
  const [mediaError, setMediaError] = useState("");
  const [mediaNote, setMediaNote] = useState("");
  const [hasVideo, setHasVideo] = useState(false);
  const [retryNonce, setRetryNonce] = useState(0);
  const [joined, setJoined] = useState(false);
  const [participants, setParticipants] = useState<HotelCallParticipant[]>([]);
  const [remoteTick, setRemoteTick] = useState(0);
  const [localTick, setLocalTick] = useState(0);

  const localVideoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const myIdRef = useRef<number | null>(null);
  const peersRef = useRef(new Map<number, HotelPeerConn>());
  const remoteStreamsRef = useRef(new Map<number, MediaStream>());
  const participantsRef = useRef<HotelCallParticipant[]>([]);
  const lastSignalIdRef = useRef(0);
  const mutedRef = useRef(false);
  mutedRef.current = muted;
  const facingRef = useRef(facing);
  facingRef.current = facing;
  const closedRef = useRef(false);

  const others = participants.filter((p) => p.userId !== user.id);
  const tileCount = 1 + others.length;
  const stageVideo = hasVideo && !cameraOff;

  const sendSignal = (
    toUserId: number,
    kind: "offer" | "answer" | "ice",
    payload: string,
  ) => {
    void api
      .sendHotelCallSignal({ token, roomNumber, toUserId, kind, payload })
      .catch(() => {});
  };

  const closePeer = (userId: number) => {
    const entry = peersRef.current.get(userId);
    if (entry) {
      try {
        entry.pc.close();
      } catch {
        // already closed
      }
      peersRef.current.delete(userId);
    }
    remoteStreamsRef.current.delete(userId);
    setRemoteTick((n) => n + 1);
  };

  const createPeer = (peer: HotelCallParticipant): HotelPeerConn => {
    const existing = peersRef.current.get(peer.userId);
    if (existing) return existing;
    const pc = new RTCPeerConnection({ iceServers: HOTEL_ICE_SERVERS });
    const entry: HotelPeerConn = { pc, pendingIce: [], remoteSet: false };
    peersRef.current.set(peer.userId, entry);
    const stream = streamRef.current;
    if (stream && stream.getTracks().length > 0) {
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));
    } else {
      pc.addTransceiver("audio", { direction: "recvonly" });
      pc.addTransceiver("video", { direction: "recvonly" });
    }
    pc.ontrack = (ev) => {
      const rs =
        remoteStreamsRef.current.get(peer.userId) ?? new MediaStream();
      remoteStreamsRef.current.set(peer.userId, rs);
      if (!rs.getTracks().includes(ev.track)) rs.addTrack(ev.track);
      setRemoteTick((n) => n + 1);
    };
    pc.onicecandidate = (ev) => {
      if (ev.candidate) {
        sendSignal(peer.userId, "ice", JSON.stringify(ev.candidate.toJSON()));
      }
    };
    pc.onconnectionstatechange = () => {
      if (pc.connectionState === "failed") {
        setMediaNote(tu("hvConnFail"));
      }
      if (
        pc.connectionState === "closed" ||
        pc.connectionState === "disconnected"
      ) {
        setRemoteTick((n) => n + 1);
      }
    };
    return entry;
  };

  const flushIce = async (entry: HotelPeerConn) => {
    const queued = entry.pendingIce;
    entry.pendingIce = [];
    for (const payload of queued) {
      try {
        await entry.pc.addIceCandidate(
          JSON.parse(payload) as RTCIceCandidateInit,
        );
      } catch {
        // a stale candidate is harmless
      }
    }
  };

  const startOffer = async (peer: HotelCallParticipant, force = false) => {
    const entry = createPeer(peer);
    if (entry.pc.signalingState !== "stable") return;
    if (entry.remoteSet && !force) return;
    try {
      const offer = await entry.pc.createOffer();
      await entry.pc.setLocalDescription(offer);
      entry.remoteSet = false;
      sendSignal(peer.userId, "offer", offer.sdp ?? "");
    } catch {
      // the poll keeps running; a later tick retries while stable
    }
  };

  const handleSignal = async (sig: {
    fromUserId: number;
    kind: "offer" | "answer" | "ice";
    payload: string;
  }) => {
    if (closedRef.current) return;
    const peerInfo =
      participantsRef.current.find((p) => p.userId === sig.fromUserId) ??
      ({
        userId: sig.fromUserId,
        userName: tu("participantFallback"),
        color: "blue",
        photoUrl: null,
      } satisfies HotelCallParticipant);
    if (sig.kind === "ice") {
      const entry = peersRef.current.get(sig.fromUserId);
      if (entry && entry.remoteSet) {
        try {
          await entry.pc.addIceCandidate(
            JSON.parse(sig.payload) as RTCIceCandidateInit,
          );
        } catch {
          // ignore a stale candidate
        }
      } else if (entry) {
        entry.pendingIce.push(sig.payload);
      }
      return;
    }
    if (sig.kind === "offer") {
      if (peersRef.current.has(sig.fromUserId)) closePeer(sig.fromUserId);
      const entry = createPeer(peerInfo);
      try {
        await entry.pc.setRemoteDescription({
          type: "offer",
          sdp: sig.payload,
        });
        entry.remoteSet = true;
        await flushIce(entry);
        const answer = await entry.pc.createAnswer();
        await entry.pc.setLocalDescription(answer);
        sendSignal(sig.fromUserId, "answer", answer.sdp ?? "");
      } catch {
        // transient — the other side re-offers on their next retry
      }
      return;
    }
    const entry = peersRef.current.get(sig.fromUserId);
    if (!entry || entry.remoteSet) return;
    try {
      await entry.pc.setRemoteDescription({
        type: "answer",
        sdp: sig.payload,
      });
      entry.remoteSet = true;
      await flushIce(entry);
    } catch {
      // ignore — a duplicate or stale answer
    }
  };

  useEffect(() => {
    closedRef.current = false;
    let cancelled = false;
    let pollId: ReturnType<typeof setInterval> | null = null;

    const tick = async () => {
      if (cancelled || closedRef.current) return;
      try {
        const res = await api.pollHotelCall({
          token,
          roomNumber,
          afterSignalId: lastSignalIdRef.current,
        });
        if (cancelled || closedRef.current) return;
        participantsRef.current = res.participants;
        setParticipants(res.participants);
        for (const sig of res.signals) {
          lastSignalIdRef.current = Math.max(lastSignalIdRef.current, sig.id);
          await handleSignal(sig);
        }
        const myId = myIdRef.current;
        if (myId == null) return;
        const presentIds = new Set(res.participants.map((p) => p.userId));
        for (const userId of Array.from(peersRef.current.keys())) {
          if (!presentIds.has(userId)) closePeer(userId);
        }
        for (const p of res.participants) {
          if (p.userId === myId) continue;
          if (!peersRef.current.has(p.userId) && myId < p.userId) {
            void startOffer(p);
          }
        }
      } catch (e) {
        if (
          e instanceof Error &&
          e.message.includes("V tomto hovore už nie si")
        ) {
          try {
            const res = await api.joinHotelCall({ token, roomNumber });
            if (!cancelled && !closedRef.current) {
              myIdRef.current = res.myUserId;
              participantsRef.current = res.participants;
              setParticipants(res.participants);
            }
          } catch {
            // still transient — the next tick retries
          }
        }
      }
    };

    const start = async () => {
      try {
        const res = await api.joinHotelCall({ token, roomNumber });
        if (cancelled) return;
        myIdRef.current = res.myUserId;
        participantsRef.current = res.participants;
        setParticipants(res.participants);
        setJoined(true);
        pollId = setInterval(() => void tick(), 1000);
        void tick();
      } catch (e) {
        if (!cancelled) {
          setCallError(
            e instanceof Error ? e.message : tu("hvJoinFail"),
          );
        }
      }
    };
    void start();
    const timerId = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => {
      cancelled = true;
      closedRef.current = true;
      clearInterval(timerId);
      if (pollId) clearInterval(pollId);
      for (const userId of Array.from(peersRef.current.keys())) {
        closePeer(userId);
      }
      void api.leaveHotelCall({ token, roomNumber }).catch(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomNumber, token]);

  useEffect(() => {
    let cancelled = false;
    const applyStream = async (stream: MediaStream) => {
      const old = streamRef.current;
      streamRef.current = stream;
      stream.getAudioTracks().forEach((tr) => {
        tr.enabled = !mutedRef.current;
      });
      if (localVideoRef.current) localVideoRef.current.srcObject = stream;
      setHasVideo(stream.getVideoTracks().length > 0);
      setLocalTick((n) => n + 1);
      for (const entry of peersRef.current.values()) {
        for (const track of stream.getTracks()) {
          const sender = entry.pc
            .getSenders()
            .find((s) => s.track?.kind === track.kind);
          if (sender) {
            try {
              await sender.replaceTrack(track);
            } catch {
              // keep the old track on this connection
            }
          } else {
            try {
              entry.pc.addTrack(track, stream);
            } catch {
              // connection already closed
            }
          }
        }
        const myId = myIdRef.current;
        if (myId != null && entry.pc.signalingState === "stable") {
          const peerId = Array.from(peersRef.current.entries()).find(
            ([, e]) => e === entry,
          )?.[0];
          if (peerId != null && myId < peerId) {
            const peerInfo = participantsRef.current.find(
              (p) => p.userId === peerId,
            );
            if (peerInfo) void startOffer(peerInfo, true);
          }
        }
      }
      if (old && old !== stream) {
        old.getTracks().forEach((tr) => tr.stop());
      }
    };
    const start = async () => {
      setMediaError("");
      setMediaNote("");
      if (!navigator.mediaDevices?.getUserMedia) {
        setMediaError(tu("hvNoSupport"));
        return;
      }
      if (typeof RTCPeerConnection === "undefined") {
        setMediaError(tu("hvNoWebRTC"));
        return;
      }
      const attempts: MediaStreamConstraints[] = [
        { video: { facingMode: facing }, audio: true },
        { video: { facingMode: facing }, audio: false },
        { video: false, audio: true },
      ];
      let lastError: unknown = null;
      for (const constraints of attempts) {
        try {
          const stream = await navigator.mediaDevices.getUserMedia(
            constraints,
          );
          if (cancelled) {
            stream.getTracks().forEach((tr) => tr.stop());
            return;
          }
          await applyStream(stream);
          if (stream.getVideoTracks().length === 0) {
            setMediaNote(tu("hvCameraNote"));
          } else if (stream.getAudioTracks().length === 0) {
            setMediaNote(tu("hvMicNote"));
          }
          return;
        } catch (e) {
          lastError = e;
          if (cancelled) return;
        }
      }
      if (cancelled) return;
      const denied =
        lastError instanceof DOMException &&
        (lastError.name === "NotAllowedError" ||
          lastError.name === "SecurityError");
      setMediaError(denied ? tu("hvBlocked") : tu("hvUnavail"));
    };
    void start();
    return () => {
      cancelled = true;
    };
  }, [facing, retryNonce]);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((tr) => tr.stop());
      streamRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (localVideoRef.current && streamRef.current) {
      localVideoRef.current.srcObject = streamRef.current;
    }
  }, [localTick, stageVideo, tileCount]);

  useEffect(() => {
    if (!callSentName) return;
    const id = setTimeout(() => setCallSentName(""), 4000);
    return () => clearTimeout(id);
  }, [callSentName]);

  const toggleMute = () => {
    const next = !muted;
    setMuted(next);
    streamRef.current?.getAudioTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };
  const toggleCamera = () => {
    const next = !cameraOff;
    setCameraOff(next);
    streamRef.current?.getVideoTracks().forEach((tr) => {
      tr.enabled = !next;
    });
  };

  const gridClass =
    tileCount <= 1
      ? "grid-cols-1"
      : tileCount === 2
        ? "grid-cols-1 grid-rows-2 sm:grid-cols-2 sm:grid-rows-1"
        : tileCount <= 4
          ? "grid-cols-2"
          : "grid-cols-2 sm:grid-cols-3";

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-white"
      style={{
        background:
          "linear-gradient(160deg,#141A33 0%,#1D1440 55%,#33102E 100%)",
      }}
      role="dialog"
      aria-modal="true"
      aria-label={tu("hvCallAria", { n: roomNumber })}
    >
      <div className="flex items-center justify-center px-4 pt-safe">
        <div className="mt-3 flex max-w-full items-center gap-2.5 rounded-full bg-black/35 py-1.5 pl-1.5 pr-4">
          <span
            className="flex h-[34px] w-[34px] items-center justify-center rounded-full text-white"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <BedDouble size={18} />
          </span>
          <span className="max-w-40 truncate font-extrabold">
            {tu("hRoomTitle", { n: roomNumber })}
          </span>
          <span className="whitespace-nowrap font-semibold text-white/75">
            {participants.length > 0
              ? tu("inCallCount", { count: participants.length })
              : tu("connectingWord")}{" "}
            · {formatCallTimer(seconds)}
          </span>
        </div>
      </div>

      <div className={`grid min-h-0 flex-1 gap-2 p-3 ${gridClass}`}>
        <div className="relative min-h-0 overflow-hidden rounded-3xl bg-black/40">
          {stageVideo ? (
            <video
              ref={localVideoRef}
              autoPlay
              playsInline
              muted
              aria-label={tu("yourCameraAria")}
              className="absolute inset-0 h-full w-full object-cover"
              style={facing === "user" ? { transform: "scaleX(-1)" } : undefined}
            />
          ) : (
            <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
              <Avatar
                name={user.name}
                color={user.color}
                size={72}
                photoUrl={user.photoUrl}
              />
              {!hasVideo && !mediaError && (
                <p className="mt-3 font-semibold text-white/60">
                  {tu("startingCamera")}
                </p>
              )}
              {cameraOff && (
                <p className="mt-3 flex items-center gap-1.5 font-semibold text-white/60">
                  <VideoOff size={18} /> {tu("cameraOffLabel")}
                </p>
              )}
            </div>
          )}
          {stageVideo && (
            <div className="live-video-frame" aria-hidden="true" />
          )}
          <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
            {tu("youLabel")}{muted ? tu("micOffSuffix") : ""}
          </span>
        </div>

        {others.map((p) => {
          const stream = remoteStreamsRef.current.get(p.userId) ?? null;
          const hasRemoteVideo =
            stream != null && stream.getVideoTracks().length > 0;
          return (
            <div
              key={p.userId}
              className="relative min-h-0 overflow-hidden rounded-3xl bg-black/40"
            >
              {stream ? (
                <HotelPeerVideo
                  stream={stream}
                  tick={remoteTick}
                  label={tu("peerCameraAria", { name: p.userName })}
                />
              ) : null}
              {!hasRemoteVideo && (
                <div className="absolute inset-0 flex flex-col items-center justify-center px-4 text-center">
                  <Avatar
                    name={p.userName}
                    color={p.color}
                    size={72}
                    photoUrl={p.photoUrl}
                  />
                  <p className="mt-3 font-semibold text-white/60">
                    {stream ? tu("cameraOffWord") : tu("connectingWord")}
                  </p>
                </div>
              )}
              {hasRemoteVideo && (
                <div className="live-video-frame" aria-hidden="true" />
              )}
              <span className="absolute bottom-2 left-2 max-w-[85%] truncate rounded-full bg-black/50 px-2.5 py-1 text-xs font-extrabold">
                {p.userName}
              </span>
            </div>
          );
        })}
      </div>

      <div className="flex flex-col items-center gap-3 px-6 pt-1 pb-safe">
        {!joined && !callError && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2 text-center text-sm font-semibold text-white/85">
            {tu("hvJoining")}
          </p>
        )}
        {joined && others.length === 0 && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2 text-center text-sm font-semibold text-white/85">
            {tu("hvFirstNote")}
          </p>
        )}
        {mediaNote && !mediaError && (
          <p className="max-w-sm rounded-2xl bg-black/45 px-4 py-2.5 text-center text-sm font-semibold text-amber-200">
            {mediaNote}
          </p>
        )}
        {mediaError && (
          <div className="max-w-sm rounded-2xl bg-black/55 px-4 py-3 text-center">
            <p className="text-sm font-semibold text-amber-200">
              {mediaError}
            </p>
            <button
              type="button"
              onClick={() => setRetryNonce((n) => n + 1)}
              className="mt-2.5 rounded-full bg-white px-5 py-2 font-extrabold text-black"
            >
              {tu("tryAgain")}
            </button>
          </div>
        )}
        {callError && (
          <p className="max-w-sm rounded-2xl bg-black/55 px-4 py-2 text-center text-sm font-semibold text-amber-200">
            {callError}
          </p>
        )}
        {callSentName && (
          <p className="flex max-w-sm items-center gap-1.5 rounded-full bg-black/55 px-4 py-2 text-center text-sm font-bold text-white">
            <Check size={16} /> {tu("hGiftSentRoom", { name: callSentName })}
          </p>
        )}
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={() => setCallGiftOpen(true)}
            aria-label={tu("hvOpenGiftsAria")}
            className="flex h-11 items-center gap-1.5 rounded-full px-4 font-extrabold text-white shadow-md"
            style={{ background: "var(--gift)" }}
          >
            <Gift size={19} /> {tu("hGiftsWord")}
          </button>
        </div>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? tu("muteOnAria") : tu("muteOffAria")}
            aria-pressed={muted}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              muted ? "bg-white text-black" : "bg-white/15 text-white"
            }`}
          >
            {muted ? <MicOff size={24} /> : <Mic size={24} />}
          </button>
          <button
            type="button"
            onClick={toggleCamera}
            aria-label={cameraOff ? tu("cameraOnAria") : tu("cameraOffAria")}
            aria-pressed={cameraOff}
            className={`flex h-14 w-14 items-center justify-center rounded-full ${
              cameraOff ? "bg-white text-black" : "bg-white/15 text-white"
            }`}
          >
            {cameraOff ? <VideoOff size={24} /> : <Video size={24} />}
          </button>
          <button
            type="button"
            onClick={() =>
              setFacing((f) => (f === "user" ? "environment" : "user"))
            }
            aria-label={tu("flipCameraAria")}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-white/15 text-white"
          >
            <RefreshCcw size={24} />
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={tu("endVideoCallAria")}
            className="flex h-14 w-14 items-center justify-center rounded-full bg-red-500 text-white shadow-lg"
          >
            <PhoneOff size={26} />
          </button>
        </div>
      </div>

      {callGiftOpen && (
        <div
          className="absolute inset-x-0 bottom-0 z-20 flex max-h-[78%] flex-col rounded-t-3xl bg-[var(--surface)] p-4 pb-safe text-[var(--text)] shadow-2xl"
          role="dialog"
          aria-modal="true"
          aria-label={tu("hvGiftsSheetAria")}
        >
          <div className="flex items-center justify-between gap-2">
            <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold">
              <Gift size={20} style={{ color: "var(--gift)" }} />
              <span className="truncate">
                {tu("hvGiftsSheetTitle", { n: roomNumber })}
              </span>
            </p>
            <button
              type="button"
              aria-label={tu("hvCloseGiftsAria")}
              onClick={() => setCallGiftOpen(false)}
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
            >
              <X size={20} />
            </button>
          </div>
          <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
            {tu("hvGiftsSheetSub")}
          </p>
          <div className="mt-2 min-h-0 overflow-y-auto">
            <HotelGiftCatalog
              token={token}
              roomNumber={roomNumber}
              onSent={(gift) => {
                setCallGiftOpen(false);
                setCallSentName(giftNameFor(lang, gift.id, gift.name));
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

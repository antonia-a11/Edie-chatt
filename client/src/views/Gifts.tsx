import { useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowDownLeft,
ArrowLeftRight,
BadgePercent,
Building2, Check, Coins, Diamond,
Gift,
History,
Landmark,
Receipt,
Send,
TrendingUp,
X
} from "lucide-react";
import { api } from "../api";
import {
SEND_GIFT_STYLE,
banknoteDims,
banknoteImage,
formatBrilianty,
formatClock,
formatEur,
formatFullDate,
type GiftDef,
} from "../lib";
import {
giftNameFor,
localeOf,
} from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { GiftEffect } from "./GiftEffect";
import { AdBanner } from "./Ads";
import { AtmBuyButton, AtmTile, openAtmMachine } from "./Atm";

export type ShopFees = {
  buyerFeeCoins: number;
  recipientFeeCoins: number;
  totalFeeCoins: number;
  payoutTransferFeeEurCents: number;
  payoutSmsFeeEurCents: number;
  payoutFeeEurCents: number;
  payoutSmsText: string;
};

/**
 * The actions every gift offers, as one button row: Vybrať (select —
 * opens the gift sheet with the price breakdown), Kúpiť (buy — opens
 * the sheet), Poslať (send — sends at once when the ATM balance
 * covers the gift, otherwise opens the sheet where the big Poslať
 * button waits under the Bankomat coin purchase) and Bankomat, right
 * next to every gift: everything in Ediechatt is paid through the
 * ATM, so the coins for the gift are bought in the machine first and
 * only then spent on it.
 */
export function GiftActionRow({
  gift,
  small = false,
  onSelect,
  onBuy,
  onSend,
}: {
  gift: GiftDef;
  small?: boolean;
  onSelect: () => void;
  onBuy: () => void;
  onSend: () => void;
}) {
  const { tu, lang } = useSettings();
  const gName = giftNameFor(lang, gift.id, gift.name);
  // The small variant sits inside the compact 5-per-row tiles: its
  // buttons are deliberately shorter than the global 2rem tap-target
  // default (min-h wins over the base layer) so a tile stays short.
  // Kúpiť and Poslať share the first row, Bankomat sits in the row
  // under them, so the whole action row is about half as tall as
  // stacked buttons. Poslať must stay readable at tile size — it is
  // the button people look for after buying.
  const cls = small
    ? "min-h-[18px] w-full whitespace-nowrap rounded-full px-0 py-0 text-[8px] font-black leading-none tracking-[-0.02em]"
    : "rounded-full py-2.5 text-sm font-extrabold";
  return (
    <div
      className={
        small ? "grid w-full grid-cols-2 gap-px" : "grid grid-cols-4 gap-2"
      }
    >
      {!small && (
        <button
          type="button"
          onClick={onSelect}
          aria-label={`${tu("selectGiftBtn")}: ${gName}`}
          className={`${cls} bg-white/70 text-[var(--text)] dark:bg-black/25`}
        >
          {tu("selectGiftBtn")}
        </button>
      )}
      <button
        type="button"
        onClick={onBuy}
        aria-label={`${tu("buyWord")}: ${gName}`}
        className={`${cls} text-white`}
        style={{
          background: "linear-gradient(135deg,var(--accent),var(--accent-deep))",
        }}
      >
        {tu("buyWord")}
      </button>
      <button
        type="button"
        onClick={onSend}
        aria-label={tu("sendGiftAria", { name: gName, coins: gift.coins })}
        className={`${cls} text-white`}
        style={SEND_GIFT_STYLE}
      >
        {tu("sendGiftWord")}
      </button>
      {small ? (
        <AtmBuyButton small ariaLabel={tu("atmNextToGiftAria", { name: gName })} />
      ) : (
        <button
          type="button"
          onClick={() => openAtmMachine("buy")}
          aria-label={tu("atmNextToGiftAria", { name: gName })}
          className={`${cls} flex items-center justify-center gap-1.5 text-[#ffd23f]`}
          style={{ background: "#0f2a52" }}
        >
          <Landmark size={16} />
          {tu("atmHomeBtn")}
        </button>
      )}
    </div>
  );
}

/**
 * The gift sheet body every gift uses, everywhere (gallery, chat,
 * rooms, hotel). One clear flow with the big Poslať button ALWAYS
 * visible — buying used to hide the send behind a separate payment
 * step, so people could buy but could not find how to send. Now:
 * price breakdown, ATM balance, the recipient picker (gallery passes
 * it as children), then the big "Poslať darček" button — sticky at
 * the sheet's bottom edge, so it is visible without scrolling. Tapping it
 * pays from the ATM balance and sends in one go (the server debits
 * the price, credits the recipient minus the founder's 3.50 EUR and
 * records the share). Poslať NEVER switches to the ATM — tapping it
 * either sends the gift or, when the balance does not cover it,
 * shows right there how many coins are missing; buying coins is
 * the separate Bankomat button's job, tapped only when the person
 * chooses it. After buying and closing the ATM the balance
 * refreshes and Poslať sends right away. The button is never
 * greyed out — a dead button reads as "sending is broken".
 */
export function GiftPayStep({
  gift,
  fees,
  balance,
  onSend,
  sendPending = false,
  sendDisabled = false,
  onSendBlocked,
  sendLabel,
  sendAria,
  children,
}: {
  gift: GiftDef;
  fees?: ShopFees;
  balance?: number;
  onSend?: () => void;
  sendPending?: boolean;
  // Extra block on sending (the gallery: no recipient picked yet).
  // The button stays tappable and reports the block through
  // onSendBlocked, so a tap always answers — a grey dead button is
  // what made people say "the gift cannot be sent anywhere".
  sendDisabled?: boolean;
  onSendBlocked?: () => void;
  // Button text override (the gallery names the recipient).
  sendLabel?: string;
  sendAria?: string;
  children?: ReactNode;
}) {
  const { tu, lang } = useSettings();
  // Set when Poslať is tapped without enough coins: the answer
  // appears right under the button instead of switching screens.
  const [missingTapped, setMissingTapped] = useState(false);
  // Every gift costs its price alone — nothing is added on top (the
  // founder's flat 3.50 EUR share comes out of the price, it is not
  // charged extra; totalFeeCoins is 0).
  const total =
    gift.eurCents != null || gift.ownerShareEurCents != null || !fees
      ? gift.coins
      : gift.coins + fees.totalFeeCoins;
  const affordable = balance != null && balance >= total;
  return (
    <>
      {fees && <FeeBreakdown gift={gift} fees={fees} />}
      <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
        {tu("inWalletYouHave", { balance: balance ?? "…" })}
      </p>
      {/* Not enough coins: the system warns FIRST, right under the
          balance and above the recipient list, so the warning is
          seen without scrolling. The Bankomat button stands with
          it — the person chooses it themselves, buys coins and
          then taps Poslať. */}
      {balance != null && !affordable && (
        <>
          <p
            role="alert"
            className="mt-3 rounded-2xl bg-red-50 px-3.5 py-2.5 text-sm font-bold text-red-700 dark:bg-red-950 dark:text-red-200"
          >
            {tu("needMoreCoins", {
              missing: (total - balance).toLocaleString(localeOf(lang)),
            })}
          </p>
          <div className="mt-2.5">
            <AtmBuyButton
              ariaLabel={tu("atmNextToGiftAria", {
                name: giftNameFor(lang, gift.id, gift.name),
              })}
            />
          </div>
        </>
      )}
      {children}
      {!children && (
        <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
          {tu("giftPaidNoteGeneric")}
        </p>
      )}
      {/* Poslať darček — smaller than before, in the Menu button's
          neon red with a neon-gold frame, and ALWAYS tappable:
          with enough coins it sends at once. It NEVER switches to
          the ATM: when coins are missing the tap only shows, right
          under the button, how many coins are missing — the
          Bankomat button above is there for buying them when the
          person chooses it. With no recipient picked it says so
          instead of sitting grey. */}
      {/* Poslať and, after a tap without enough coins, the warning
          stick together at the sheet's bottom edge, so the answer
          to the tap is always on screen — never hidden below the
          recipient list and never a switch to the ATM. */}
      <div className="sticky bottom-2 z-10 mt-4 flex flex-col items-center gap-2">
        {missingTapped && balance != null && !affordable && (
          <div className="w-full max-w-md rounded-3xl bg-[var(--surface)] p-2 shadow-xl ring-1 ring-red-300 dark:ring-red-800">
            <p
              role="alert"
              className="rounded-2xl bg-red-50 px-3.5 py-2.5 text-center text-sm font-bold text-red-700 dark:bg-red-950 dark:text-red-200"
            >
              {tu("needMoreCoins", {
                missing: (total - balance).toLocaleString(localeOf(lang)),
              })}
            </p>
            {/* The person chooses the ATM themselves — Poslať never
                switches them there. After buying coins and closing
                the machine this sheet is still here and Poslať sends. */}
            <div className="mt-2">
              <AtmBuyButton
                ariaLabel={tu("atmNextToGiftAria", {
                  name: giftNameFor(lang, gift.id, gift.name),
                })}
              />
            </div>
          </div>
        )}
        <button
          type="button"
          disabled={sendPending}
          onClick={() => {
            if (sendDisabled) {
              onSendBlocked?.();
              return;
            }
            if (balance != null && !affordable) {
              setMissingTapped(true);
              return;
            }
            setMissingTapped(false);
            onSend?.();
          }}
          aria-label={sendAria ?? sendLabel ?? tu("sendGiftNowBtn")}
          className="flex w-fit items-center justify-center gap-2 rounded-full px-7 py-2.5 text-base font-black text-white disabled:opacity-60"
          style={SEND_GIFT_STYLE}
        >
          <Send size={18} />
          {sendPending ? tu("sending") : (sendLabel ?? tu("sendGiftNowBtn"))}
        </button>
      </div>
    </>
  );
}

export function FeeBreakdown({ gift, fees }: { gift: GiftDef; fees: ShopFees }) {
  const { tu, lang } = useSettings();
  // Every gift follows the same rule set by the owner: the buyer
  // pays exactly the gift's price (a banknote's face value), the
  // founder gets a flat 3.50 EUR out of that price — no percentages —
  // and the recipient is credited the rest in coins. The cash-out
  // fees apply only when a user cashes out coins from their OWN
  // wallet (terms sections 6–8).
  const shareCoins = gift.ownerShareEurCents ?? 350;
  const creditedCoins = gift.coins - shareCoins;
  const isBanknote = gift.eurCents != null;
  return (
    <div className="rounded-3xl bg-[var(--surface-alt)] p-4">
      <p className="flex items-center gap-1.5 font-extrabold text-[var(--text)]">
        <BadgePercent size={17} /> {tu("priceBreakdown")}
      </p>
      <div className="mt-2 flex flex-col gap-1 text-sm">
        <span className="flex justify-between gap-3">
          <span className="font-semibold text-[var(--dim)]">
            {isBanknote ? tu("banknoteValue") : tu("giftPriceLabel")}
          </span>
          <span className="font-bold text-[var(--text)]">
            {formatEur(gift.coins)}
          </span>
        </span>
        <span className="flex justify-between gap-3">
          <span className="font-semibold text-[var(--dim)]">
            {tu("founderShareLabel")}
          </span>
          <span className="font-bold text-[var(--text)]">
            − {formatEur(shareCoins)}
          </span>
        </span>
        <span className="flex justify-between gap-3">
          <span className="font-semibold text-[var(--dim)]">
            {tu("recipientGetsLabel")}
          </span>
          <span className="font-bold text-[var(--text)]">
            {creditedCoins.toLocaleString(localeOf(lang))} {tu("coinsWord")}{" "}
            ({formatEur(creditedCoins)})
          </span>
        </span>
        <span className="mt-1 flex justify-between gap-3 border-t border-[var(--border)] pt-2">
          <span className="font-extrabold text-[var(--text)]">
            {tu("buyerPays")}
          </span>
          <span className="font-black text-[var(--text)]">
            {gift.coins.toLocaleString(localeOf(lang))} {tu("coinsWord")} (
            {formatEur(gift.coins)})
          </span>
        </span>
      </div>
      <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
        {tu(isBanknote ? "banknoteFeeNote" : "shareFeeNote", {
          credited: `${creditedCoins.toLocaleString(localeOf(lang))} ${tu("coinsWord")} (${formatEur(creditedCoins)})`,
          transfer: formatEur(fees.payoutTransferFeeEurCents),
          sms: formatEur(fees.payoutSmsFeeEurCents),
          total: formatEur(fees.payoutFeeEurCents),
        })}
      </p>
    </div>
  );
}

export function GiftsView({
  token,
  onSendToChat,
  onOpenAtm,
}: {
  token: string;
  onSendToChat: (contactId: number) => void;
  onOpenAtm: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const [giftError, setGiftError] = useState("");
  // Who the chosen gift goes to. The first contact is pre-picked when
  // the sheet opens (the big Poslať button names them, so there is no
  // doubt who receives it) and tapping another name switches.
  const [recipientId, setRecipientId] = useState<number | null>(null);
  const [fx, setFx] = useState<{ gift: GiftDef; contactId: number } | null>(
    null,
  );

  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const transactions = useQuery({
    queryKey: ["transactions", token],
    queryFn: () => api.listTransactions({ token, limit: 50 }),
  });
  const contacts = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
  });
  const revenue = useQuery({
    queryKey: ["owner-revenue", token],
    queryFn: () => api.getOwnerRevenue({ token, limit: 50 }),
    // Founder only on the server: for everyone else the query fails
    // and the revenue section below simply never renders.
    retry: false,
  });

  const sendGift = useMutation({
    mutationFn: async (args: { contactId: number; gift: GiftDef }) =>
      await api.sendGift({
        token,
        contactId: args.contactId,
        giftId: args.gift.id,
      }),
    onSuccess: (_res, args) => {
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["owner-revenue"] });
      setChosenGift(null);
      setRecipientId(null);
      // Play the gift celebration first, then jump into the chat.
      setFx({ gift: args.gift, contactId: args.contactId });
    },
    onError: (e) => setGiftError(e.message),
  });

  const balance = shop.data?.balanceCoins;
  const fees = shop.data?.fees;
  const banknotes = (shop.data?.gifts ?? []).filter((g) => g.eurCents != null);
  const recipient =
    (contacts.data?.contacts ?? []).find((c) => c.id === recipientId) ?? null;

  // Kúpiť, Poslať and tapping the tile all open the same sheet, where
  // the big Poslať button is always visible; the first contact is
  // pre-picked as the recipient so Poslať works right away.
  const pickGift = (g: GiftDef) => {
    setGiftError("");
    setRecipientId(contacts.data?.contacts[0]?.id ?? null);
    setChosenGift(g);
  };

  const closeChosenGift = () => {
    setChosenGift(null);
    setRecipientId(null);
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-2 pt-2">
      {/* The gift panel opens first, filling the screen: the
          banknotes are the main gifts, seen at once on tapping
          Darčeky. The ATM tile and ad space follow below. */}
      <h2 className="text-[22px] font-black leading-tight text-[var(--text)]">
        {tu("banknotesTitle")}
      </h2>
      <span
        className="mt-1 block h-1 w-12 rounded-full"
        style={{
          background: "linear-gradient(90deg,#ffd23f,var(--gift))",
        }}
      />
      {/* Brilianty — Ediechatt's own virtual coins: what a
          broadcaster receives for gifts in a live broadcast. */}
      <div className="mt-2 flex items-center gap-2 rounded-2xl bg-cyan-400/15 px-3 py-2 text-[var(--text)]">
        <Diamond size={20} className="shrink-0 text-cyan-500" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-black leading-tight">
            {tu("liveBriliantyMenu")}
          </span>
          <span className="block text-xs font-semibold leading-tight text-[var(--dim)]">
            {tu("liveBriliantyNote")}
          </span>
        </span>
        {balance != null && (
          <span className="shrink-0 text-sm font-black tabular-nums">
            {tu("duelBrilianty", { count: formatBrilianty(balance) })}
          </span>
        )}
      </div>
            {/* Banknotes in a TikTok-style window: compact tiles, five in
          a row, each with the
          note's picture, its price in euros and its coin count. The
          picture keeps its width/height attributes, so its box is
          reserved before it loads and the grid never jumps. Tapping a
          tile (or Kúpiť / Poslať under it) opens the same gift sheet
          as before, with the big 3D banknote presentation. */}
      <div className="glass lux-tile mt-2 rounded-[26px] p-1.5 ring-1 ring-black/5">
        <div className="grid grid-cols-5 gap-1.5">
          {banknotes.map((g, i) => {
            const img = banknoteImage(g.id);
            const gName = giftNameFor(lang, g.id, g.name);
            const affordable = balance != null && balance >= g.coins;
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
                  onClick={() => pickGift(g)}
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
                  <span className="mt-px block break-words text-[8px] font-extrabold leading-[1.1] text-[var(--text)]">
                    {gName}
                  </span>
                  <span
                    className="mt-0.5 inline-block rounded-full px-1.5 py-px text-[11px] font-black leading-tight shadow-[0_0_8px_rgba(255,190,0,0.7)]"
                    style={
                      affordable
                        ? {
                            background:
                              "linear-gradient(135deg,#ffe066,#ffd23f 45%,#f5a623)",
                            color: "#4a3200",
                          }
                        : { background: "#ef4444", color: "#ffffff" }
                    }
                  >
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
                    onSelect={() => pickGift(g)}
                    onBuy={() => pickGift(g)}
                    onSend={() => pickGift(g)}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Virtuálny bankomat — replaces the wallet: coin purchases,
          withdrawals and every other payment happen in the ATM,
          which opens full-screen on tap. */}
      <p className="mt-3 text-[13px] leading-snug text-[var(--dim)]">{tu("banknotesText")}</p>

      <div className="mt-3">
        <AtmTile onOpen={onOpenAtm} />
      </div>

      {/* Ad space — banner in the gifts tab, next to the ATM */}
      <div className="mt-2.5">
        <AdBanner />
      </div>

      {/* ATM history: purchases, gifts sent and received, payouts */}
      <h2 className="mt-4 flex items-center gap-2 text-lg font-black text-[var(--text)]">
        <History size={20} /> {tu("walletHistory")}
      </h2>
      {transactions.data && transactions.data.transactions.length === 0 && (
        <p className="py-6 text-center text-sm text-[var(--dim)]">
          {tu("noTransactions")}
        </p>
      )}
      <ul className="mt-2">
        {(transactions.data?.transactions ?? []).map((t) => (
          <li
            key={t.id}
            className="glass mb-2 flex items-center gap-3 rounded-3xl px-4 py-3 shadow-sm"
          >
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
              style={{
                background:
                  t.kind === "topup"
                    ? "rgba(43,138,62,0.14)"
                    : t.kind === "payout"
                      ? "rgba(25,113,194,0.14)"
                      : t.kind === "hotel"
                        ? "rgba(232,161,0,0.16)"
                        : t.kind === "transfer_received"
                          ? "rgba(43,138,62,0.14)"
                          : t.kind === "transfer"
                            ? "rgba(25,113,194,0.14)"
                            : t.kind === "receipt_fee"
                              ? "rgba(245,166,35,0.16)"
                              : "rgba(244,63,142,0.14)",
                color:
                  t.kind === "topup"
                    ? "#2B8A3E"
                    : t.kind === "payout"
                      ? "#1971C2"
                      : t.kind === "hotel"
                        ? "#B8860B"
                        : t.kind === "transfer_received"
                          ? "#2B8A3E"
                          : t.kind === "transfer"
                            ? "#1971C2"
                            : t.kind === "receipt_fee"
                              ? "#B8860B"
                              : "var(--gift)",
              }}
            >
              {t.kind === "topup" ? (
                <Coins size={19} />
              ) : t.kind === "payout" ? (
                <Landmark size={19} />
              ) : t.kind === "hotel" ? (
                <Building2 size={19} />
              ) : t.kind === "transfer" ? (
                <ArrowLeftRight size={19} />
              ) : t.kind === "transfer_received" ? (
                <ArrowDownLeft size={19} />
              ) : t.kind === "receipt_fee" ? (
                <Receipt size={19} />
              ) : (
                <Gift size={19} />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-[var(--text)]">
                {t.label}
              </span>
              <span className="block text-xs font-semibold text-[var(--dim)]">
                {formatFullDate(t.createdAt)} · {formatClock(t.createdAt)}
                {t.eurCents != null ? ` · ${formatEur(t.eurCents)}` : ""}
              </span>
            </span>
            <span
              className={`shrink-0 font-black ${
                t.coinsDelta >= 0 ? "text-green-600" : "text-[var(--text)]"
              }`}
            >
              {t.coinsDelta >= 0 ? "+" : ""}
              {t.coinsDelta}
            </span>
          </li>
        ))}
      </ul>

      {/* Owner revenue — founder only: the server refuses everyone
          else, so the section renders only when the query succeeds. */}
      {revenue.isSuccess && (
        <>
      <h2 className="mt-6 flex items-center gap-2 text-xl font-black text-[var(--text)]">
        <TrendingUp size={20} /> {tu("ownerRevenue")}
      </h2>
      <p className="text-sm text-[var(--dim)]">{tu("ownerRevenueText")}</p>
      <div className="mt-3 grid grid-cols-3 gap-3">
        <div className="glass rounded-3xl p-3.5 text-center shadow-sm">
          <p className="text-xl font-black text-[var(--text)]">
            {revenue.data ? formatEur(revenue.data.totalEurCents) : "…"}
          </p>
          <p className="text-[11px] font-bold text-[var(--dim)]">
            {tu("totalRevenue")}
          </p>
        </div>
        <div className="glass rounded-3xl p-3.5 text-center shadow-sm">
          <p className="text-xl font-black text-[var(--text)]">
            {revenue.data ? formatEur(revenue.data.buyerFeesEurCents) : "…"}
          </p>
          <p className="text-[11px] font-bold text-[var(--dim)]">
            {tu("fromBuyers")}
          </p>
        </div>
        <div className="glass rounded-3xl p-3.5 text-center shadow-sm">
          <p className="text-xl font-black text-[var(--text)]">
            {revenue.data
              ? formatEur(revenue.data.recipientFeesEurCents)
              : "…"}
          </p>
          <p className="text-[11px] font-bold text-[var(--dim)]">
            {tu("fromRecipients")}
          </p>
        </div>
      </div>
      {revenue.data && revenue.data.entries.length === 0 && (
        <p className="py-5 text-center text-sm text-[var(--dim)]">
          {tu("noCommissions")}
        </p>
      )}
      <ul className="mt-2 pb-4">
        {(revenue.data?.entries ?? []).map((e) => (
          <li
            key={e.id}
            className="glass mb-2 flex items-center gap-3 rounded-3xl px-4 py-3 shadow-sm"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-violet-600/15 text-violet-600 dark:text-violet-300">
              <BadgePercent size={19} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold text-[var(--text)]">
                {e.giftName} · {e.buyerName}
                {e.contactName ? ` → ${e.contactName}` : ""}
              </span>
              <span className="block text-xs font-semibold text-[var(--dim)]">
                {formatFullDate(e.createdAt)} · {formatClock(e.createdAt)} ·
                {e.giftId.startsWith("balicek-")
                  ? tu("revenuePackageShare", {
                      total: formatEur(e.totalEurCents),
                    })
                  : e.giftId.startsWith("obchod-")
                  ? tu("revenueShopShare", {
                      total: formatEur(e.totalEurCents),
                    })
                  : e.giftId.startsWith("vyplata-")
                    ? tu("revenuePayoutFees", {
                        transfer: formatEur(e.buyerFeeEurCents),
                        sms: formatEur(e.recipientFeeEurCents),
                        total: formatEur(e.totalEurCents),
                      })
                    : e.recipientFeeEurCents > 0
                    ? tu("revenueBuyerRecipient", {
                        buyer: formatEur(e.buyerFeeEurCents),
                        recipient: formatEur(e.recipientFeeEurCents),
                      })
                    : e.totalEurCents === 200
                      ? tu("revenueFounderShare", {
                          total: formatEur(e.totalEurCents),
                        })
                      : tu("revenueBuyerPrice", {
                          buyer: formatEur(e.buyerFeeEurCents),
                        })}
              </span>
            </span>
            <span className="shrink-0 font-black text-green-600">
              +{formatEur(e.totalEurCents)}
            </span>
          </li>
        ))}
      </ul>
        </>
      )}

      {/* Choose recipient + price breakdown */}
      {chosenGift && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label={tu("chooseRecipient")}
          onClick={closeChosenGift}
        >
          <div
            className="max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-lg font-extrabold text-[var(--text)]">
                {tu("whoSendGift", {
                  name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                })}
              </p>
              <button
                type="button"
                aria-label={tu("closeRecipientAria")}
                onClick={closeChosenGift}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>
            {banknoteImage(chosenGift.id) && (
              <div className="banknote-stage mt-3 px-6">
                <img
                  src={banknoteImage(chosenGift.id) ?? ""}
                  alt={tu("banknoteAlt", {
                    name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                  })}
                  width={banknoteDims(chosenGift.id)?.w}
                  height={banknoteDims(chosenGift.id)?.h}
                  className="banknote-3d mx-auto h-auto w-full max-w-[210px]"
                  draggable={false}
                />
              </div>
            )}
            {giftError && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {giftError}
              </p>
            )}
            <div className="mt-3">
              <GiftPayStep
                gift={chosenGift}
                fees={fees}
                balance={balance}
                onSend={() => {
                  if (recipient) {
                    sendGift.mutate({
                      contactId: recipient.id,
                      gift: chosenGift,
                    });
                  }
                }}
                sendPending={sendGift.isPending}
                sendDisabled={recipient == null}
                onSendBlocked={() =>
                  setGiftError(
                    contacts.data && contacts.data.contacts.length === 0
                      ? tu("noContactsGifts")
                      : tu("pickRecipientFirst"),
                  )
                }
                sendLabel={
                  recipient
                    ? tu("sendGiftToNameBtn", { name: recipient.name })
                    : tu("sendGiftNowBtn")
                }
                sendAria={
                  recipient
                    ? tu("sendGiftToAria", {
                        gift: giftNameFor(lang, chosenGift.id, chosenGift.name),
                        name: recipient.name,
                      })
                    : tu("sendGiftNowBtn")
                }
              >
                <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
                  {tu("giftPaidNoteGallery")}
                </p>
                <ul className="mt-2">
                  {(contacts.data?.contacts ?? []).map((c) => {
                    const picked = c.id === recipientId;
                    return (
                      <li key={c.id}>
                        <button
                          type="button"
                          disabled={sendGift.isPending}
                          onClick={() => setRecipientId(c.id)}
                          aria-pressed={picked}
                          aria-label={tu("sendGiftToAria", {
                            gift: giftNameFor(lang, chosenGift.id, chosenGift.name),
                            name: c.name,
                          })}
                          className={`flex w-full items-center gap-3 rounded-2xl px-2.5 py-2.5 text-left disabled:opacity-60 ${
                            picked
                              ? "bg-[var(--surface-alt)] ring-2 ring-[var(--gift)]"
                              : ""
                          }`}
                        >
                          <Avatar name={c.name} color={c.color} size={44} photoUrl={c.photoUrl} />
                          <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                            {c.name}
                          </span>
                          {picked && (
                            <span
                              className="flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black text-white"
                              style={{ background: "var(--gift)" }}
                            >
                              <Check size={14} />
                              {tu("recipientSelectedWord")}
                            </span>
                          )}
                        </button>
                      </li>
                    );
                  })}
                  {contacts.data && contacts.data.contacts.length === 0 && (
                    <li className="py-6 text-center text-sm text-[var(--dim)]">
                      {tu("noContactsGifts")}
                    </li>
                  )}
                </ul>
                {contacts.data &&
                  contacts.data.contacts.length > 0 &&
                  recipient == null && (
                    <p className="mt-2 text-sm font-bold text-[var(--text)]">
                      {tu("pickRecipientFirst")}
                    </p>
                  )}
              </GiftPayStep>
            </div>
          </div>
        </div>
      )}

      {/* Gift celebration overlay */}
      {fx && (
        <GiftEffect
          gift={fx.gift}
          onDone={() => {
            const contactId = fx.contactId;
            setFx(null);
            onSendToChat(contactId);
          }}
        />
      )}
    </div>
  );
}

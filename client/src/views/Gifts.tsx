import { useRef, useState, type ChangeEvent, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
BadgePercent,
Building2,
Check,
Coins,
CreditCard,
Crown,
Gift,
History,
Image as ImageIcon,
Landmark,
Smartphone,
Sparkles,
TrendingUp,
Video,
Wallet,
X,
} from "lucide-react";
import { api } from "../api";
import {
GiftTileVisual,
PAYMENT_METHODS,
banknoteDims,
banknoteImage,
formatClock,
formatEur,
formatFullDate,
giftImage,
giftVideo,
type GiftDef,
type PackDef,
type PaymentMethodId,
} from "../lib";
import {
  giftNameFor,
  localeOf,
  packLabelFor,
  paymentMethodHint,
  paymentMethodLabel,
} from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { PayoutSection } from "./Payouts";
import { AgeBadge } from "./Terms";
import { GiftEffect } from "./GiftEffect";
import { BuyCoinsSheet } from "./BuyCoins";
import { AdBanner } from "./Ads";
import {
VideoGiftPlayer,
prepareMediaGift,
type MediaGiftKind,
type PreparedMedia,
} from "./MediaGift";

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
 * The three actions every gift in the gallery offers, as one button
 * row: Vybrať (select — opens the gift sheet with the price
 * breakdown), Kúpiť (buy — opens the sheet at its payment step) and
 * Odoslať (send — opens the sheet at the send step when the wallet
 * covers the gift, otherwise at the payment step, because a gift is
 * always paid before it is sent).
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
  // Vybrať and Kúpiť share the first row and Odoslať spans the row
  // under them, so the whole action row is about half as tall as the
  // three stacked buttons it replaces.
  const cls = small
    ? "min-h-[15px] w-full truncate rounded-full px-0 py-0 text-[8px] font-extrabold leading-none"
    : "rounded-full py-2.5 text-sm font-extrabold";
  return (
    <div
      className={
        small ? "grid w-full grid-cols-2 gap-px" : "grid grid-cols-3 gap-2"
      }
    >
      <button
        type="button"
        onClick={onSelect}
        aria-label={`${tu("selectGiftBtn")}: ${gName}`}
        className={`${cls} bg-white/70 text-[var(--text)] dark:bg-black/25`}
      >
        {tu("selectGiftBtn")}
      </button>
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
        className={`${cls} ${small ? "col-span-2" : ""} text-white`}
        style={{ background: "var(--gift)" }}
      >
        {tu("sendGiftWord")}
      </button>
    </div>
  );
}

const METHOD_ICONS: Record<PaymentMethodId, typeof CreditCard> = {
  card: CreditCard,
  transfer: Landmark,
  paypal: Wallet,
  apple_pay: Smartphone,
  google_pay: Smartphone,
};

/**
 * Every payment method, ALWAYS visible at a gift's buy step — payment
 * card, bank transfer, PayPal, Apple Pay and Google Pay — with the
 * coin packs under it. Picking a method and then a pack opens the
 * payment sheet with that method preselected; the bought coins top
 * the wallet up. Shared by the gallery's gift sheet, the own-media
 * gift sheet and the chat / room / hotel gift catalogs, so buying
 * works the same way at every gift.
 */
export function PayMethodsAndPacks({
  token,
  packs,
  onBought,
}: {
  token: string;
  packs: PackDef[];
  onBought: (pack: PackDef) => void;
}) {
  const { tu, lang } = useSettings();
  const [payMethod, setPayMethod] = useState<PaymentMethodId>("card");
  const [buyingPack, setBuyingPack] = useState<PackDef | null>(null);
  return (
    <>
      <p className="mt-4 font-extrabold text-[var(--text)]">
        {tu("payWithMethodHeading")}
      </p>
      <div
        className="mt-2 flex flex-col gap-2"
        role="radiogroup"
        aria-label={tu("paymentMethodAria")}
      >
        {PAYMENT_METHODS.map((pm) => {
          const MIcon = METHOD_ICONS[pm.id];
          const active = payMethod === pm.id;
          return (
            <button
              key={pm.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => setPayMethod(pm.id)}
              className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left ${
                active
                  ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                  : "border-[var(--border)]"
              }`}
            >
              <MIcon size={22} className="shrink-0 text-[var(--accent)]" />
              <span className="min-w-0 flex-1">
                <span className="block font-extrabold text-[var(--text)]">
                  {paymentMethodLabel(lang, pm.id)}
                </span>
                <span className="block text-xs font-semibold text-[var(--dim)]">
                  {paymentMethodHint(lang, pm.id)}
                </span>
              </span>
              <span
                className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${
                  active
                    ? "border-[var(--accent)] bg-[var(--accent)] text-white"
                    : "border-[var(--border)] text-transparent"
                }`}
              >
                <Check size={14} />
              </span>
            </button>
          );
        })}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {packs.map((p) => (
          <div
            key={p.id}
            className="rounded-3xl border border-[var(--border)] bg-[var(--surface-alt)] p-3 text-center"
          >
            <Coins className="mx-auto text-amber-500" size={26} />
            <p className="mt-1 text-xl font-black text-[var(--text)]">
              {p.coins.toLocaleString(localeOf(lang))}
            </p>
            <p className="text-xs font-bold text-[var(--dim)]">
              {tu("coinsPerPack", {
                label: packLabelFor(lang, p.id, p.label),
              })}
            </p>
            <button
              type="button"
              onClick={() => setBuyingPack(p)}
              aria-label={tu("buyPackAria", {
                coins: p.coins,
                price: formatEur(p.eurCents),
              })}
              className="mt-2 w-full rounded-full py-2 font-extrabold text-white"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {formatEur(p.eurCents)}
            </button>
          </div>
        ))}
      </div>
      {buyingPack && (
        <BuyCoinsSheet
          token={token}
          pack={buyingPack}
          initialMethod={payMethod}
          onClose={() => setBuyingPack(null)}
          onBought={(pack) => {
            setBuyingPack(null);
            onBought(pack);
          }}
        />
      )}
    </>
  );
}

/**
 * The two-step purchase flow every gift uses, everywhere (gallery,
 * chat, rooms, hotel): step 1 is the payment — pay from the wallet
 * when it covers the gift, and ALWAYS every payment method (card,
 * bank transfer, PayPal, Apple Pay, Google Pay) with the coin packs,
 * whether the wallet covers the gift or not. Step 2 — the send —
 * unlocks only once the gift is paid. The gallery passes its own
 * step-2 content (the recipient list) as children; everywhere else
 * the default "Odoslať darček" button calls onSend.
 */
export function GiftPayStep({
  token,
  gift,
  fees,
  balance,
  packs,
  initialPaid = false,
  onSend,
  sendPending = false,
  sendAria,
  children,
}: {
  token: string;
  gift: GiftDef;
  fees?: ShopFees;
  balance?: number;
  packs: PackDef[];
  initialPaid?: boolean;
  onSend?: () => void;
  sendPending?: boolean;
  sendAria?: string;
  children?: ReactNode;
}) {
  const { tu, lang } = useSettings();
  const [paidFromWallet, setPaidFromWallet] = useState(false);
  const [boughtForGift, setBoughtForGift] = useState(false);
  const [boughtPack, setBoughtPack] = useState<PackDef | null>(null);
  // Every gift costs its price alone — nothing is added on top (the
  // founder's flat 3.50 EUR share comes out of the price, it is not
  // charged extra; totalFeeCoins is 0).
  const total =
    gift.eurCents != null || gift.ownerShareEurCents != null || !fees
      ? gift.coins
      : gift.coins + fees.totalFeeCoins;
  const paid =
    initialPaid ||
    paidFromWallet ||
    (boughtForGift && balance != null && balance >= total);
  return (
    <>
      {fees && <FeeBreakdown gift={gift} fees={fees} />}
      <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
        {tu("inWalletYouHave", { balance: balance ?? "…" })}
      </p>
      {boughtPack && (
        <p className="mt-3 flex items-center gap-1.5 rounded-2xl bg-green-50 px-3 py-2 text-sm font-bold text-green-700 dark:bg-green-950 dark:text-green-300">
          <Check size={16} /> {tu("creditedToast", { coins: boughtPack.coins })}
        </p>
      )}
      {!paid ? (
        <>
          <p className="mt-4 font-extrabold text-[var(--text)]">
            {tu("callGiftStep1")}
          </p>
          {balance != null && balance >= total ? (
            <button
              type="button"
              onClick={() => setPaidFromWallet(true)}
              aria-label={tu("payFromWallet", {
                total: total.toLocaleString(localeOf(lang)),
              })}
              className="mt-3 w-full rounded-full py-3 text-lg font-black text-white"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {tu("payFromWallet", {
                total: total.toLocaleString(localeOf(lang)),
              })}
            </button>
          ) : (
            <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
              {tu("needMoreCoins", {
                missing: (total - (balance ?? 0)).toLocaleString(
                  localeOf(lang),
                ),
              })}
            </p>
          )}
          <PayMethodsAndPacks
            token={token}
            packs={packs}
            onBought={(pack) => {
              setBoughtPack(pack);
              setBoughtForGift(true);
            }}
          />
        </>
      ) : (
        <>
          <p className="mt-4 font-extrabold text-[var(--text)]">
            {tu("callGiftStep2")}
          </p>
          {children ?? (
            <>
              <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                {tu("giftPaidNoteGeneric")}
              </p>
              <button
                type="button"
                disabled={sendPending}
                onClick={onSend}
                aria-label={sendAria}
                className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-3 text-lg font-black text-white disabled:opacity-60"
                style={{ background: "var(--gift)" }}
              >
                <Gift size={20} />
                {sendPending ? tu("sending") : tu("sendGiftNowBtn")}
              </button>
            </>
          )}
        </>
      )}
    </>
  );
}

export function FeeBreakdown({ gift, fees }: { gift: GiftDef; fees: ShopFees }) {
  const { tu, lang } = useSettings();
  // Every gift — banknote or not — follows the same rule set by the
  // owner: the buyer pays exactly the gift's price (a banknote's face
  // value, any other gift's uniform 25 EUR = 2 500 coins), the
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
}: {
  token: string;
  onSendToChat: (contactId: number) => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [buyingPack, setBuyingPack] = useState<PackDef | null>(null);
  const [boughtPack, setBoughtPack] = useState<PackDef | null>(null);
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const [giftError, setGiftError] = useState("");
  // The chosen gift's purchase step (same two-step flow as in a call):
  // the recipient list — the send step — unlocks only once the gift
  // is paid, from the wallet or by buying a coin pack.
  const [giftPaidFromWallet, setGiftPaidFromWallet] = useState(false);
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
      setGiftPaidFromWallet(false);
      // Play the gift celebration first, then jump into the chat.
      setFx({ gift: args.gift, contactId: args.contactId });
    },
    onError: (e) => setGiftError(e.message),
  });

  // Exclusive section — own-media gifts. Pay FIRST, send SECOND: the
  // recipient list in the media sheet stays locked until the payment
  // (payMediaGift) succeeds and returns a purchase id.
  const videoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [mediaPending, setMediaPending] = useState<{
    kind: MediaGiftKind;
    prepared: PreparedMedia;
    previewUrl: string;
    // True when this is a purchase paid earlier (resumed from the
    // paid-but-unsent list): no new payment step, send directly.
    existing?: boolean;
  } | null>(null);
  const paidMedia = useQuery({
    queryKey: ["paidMediaGifts", token],
    queryFn: () => api.listPaidMediaGifts({ token }),
  });
  const [mediaPurchaseId, setMediaPurchaseId] = useState<number | null>(null);
  const [mediaError, setMediaError] = useState("");

  const payMedia = useMutation({
    mutationFn: async () => {
      if (!mediaPending) throw new Error(tu("mediaErrPickFirst"));
      return await api.payMediaGift({
        token,
        mediaType: mediaPending.kind,
        dataBase64: mediaPending.prepared.dataBase64,
        mimeType: mediaPending.prepared.mimeType,
      });
    },
    onSuccess: (res) => {
      setMediaPurchaseId(res.purchaseId);
      setMediaError("");
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["owner-revenue"] });
      queryClient.invalidateQueries({ queryKey: ["paidMediaGifts"] });
    },
    onError: (e) => setMediaError(e.message),
  });

  const sendMedia = useMutation({
    mutationFn: async (contactId: number) => {
      if (mediaPurchaseId == null)
        throw new Error(tu("mediaErrPayFirst"));
      return await api.sendPaidMediaGift({
        token,
        purchaseId: mediaPurchaseId,
        contactId,
      });
    },
    onSuccess: (_res, contactId) => {
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["paidMediaGifts"] });
      clearMedia();
      // Straight into the chat, where the photo/video card is waiting.
      onSendToChat(contactId);
    },
    onError: (e) => setMediaError(e.message),
  });

  const clearMedia = () => {
    setMediaPending((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setMediaPurchaseId(null);
    setMediaError("");
  };

  const onPickMedia = async (
    e: ChangeEvent<HTMLInputElement>,
    kind: MediaGiftKind,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMediaError("");
    setMediaPurchaseId(null);
    if (kind === "video" && !file.type.startsWith("video/")) {
      setMediaError(tu("mediaErrPickVideo"));
      return;
    }
    if (kind === "photo" && !file.type.startsWith("image/")) {
      setMediaError(tu("mediaErrPickPhoto"));
      return;
    }
    if (kind === "video" && file.size > 15_000_000) {
      setMediaError(tu("mediaErrVideoBig"));
      return;
    }
    try {
      const prepared = await prepareMediaGift(file, kind);
      setMediaPending((prev) => {
        if (prev) URL.revokeObjectURL(prev.previewUrl);
        return { kind, prepared, previewUrl: URL.createObjectURL(file) };
      });
    } catch {
      setMediaError(
        kind === "video" ? tu("mediaErrVideoRead") : tu("mediaErrPhotoRead"),
      );
    }
  };

  const mediaInfo = shop.data?.mediaGifts;
  const mediaPriceCoins = mediaPending
    ? mediaPending.kind === "video"
      ? (mediaInfo?.videoCoins ?? 2500)
      : (mediaInfo?.photoCoins ?? 2500)
    : 0;

  const balance = shop.data?.balanceCoins;
  const fees = shop.data?.fees;
  const banknotes = (shop.data?.gifts ?? []).filter((g) => g.eurCents != null);
  // The luxury series (ids "lux-…") gets its own three windows below
  // and stays out of the classic gallery grid.
  const luxuryGifts = (shop.data?.gifts ?? []).filter((g) =>
    g.id.startsWith("lux-"),
  );
  const luxuryWindows: { titleKey: "luxWindow1" | "luxWindow2" | "luxWindow3"; gifts: GiftDef[] }[] = [
    { titleKey: "luxWindow1", gifts: luxuryGifts.slice(0, 10) },
    { titleKey: "luxWindow2", gifts: luxuryGifts.slice(10, 20) },
    { titleKey: "luxWindow3", gifts: luxuryGifts.slice(20, 30) },
  ];
  const classics = (shop.data?.gifts ?? []).filter(
    (g) => g.eurCents == null && !g.id.startsWith("lux-"),
  );
  // The catalog video gift ("Tancujúce myšky") gets a big featured
  // card above the classic grid; it also stays in the grid itself.
  const videoGift = classics.find((g) => giftVideo(g.id) != null) ?? null;
  // The catalog picture gift ("Zlatý klavír", the demo gift from the
  // picture the owner sent) gets the same big featured card; it also
  // stays in the grid itself.
  const imageGift = classics.find((g) => giftImage(g.id) != null) ?? null;

  const openBuy = (pack: PackDef) => {
    setBuyingPack(pack);
  };

  // The full price of a gift in coins: the buyer pays the gift's
  // price alone — a banknote's face value, any other gift's uniform
  // price — with nothing added on top (the founder's flat 3.50 EUR
  // share comes out of the price; totalFeeCoins is 0).
  const giftTotal = (g: GiftDef): number =>
    g.eurCents != null || g.ownerShareEurCents != null || !fees
      ? g.coins
      : g.coins + fees.totalFeeCoins;

  const pickGift = (g: GiftDef, mode: "select" | "buy" | "send" = "select") => {
    setGiftError("");
    // "Odoslať" jumps straight to the send step when the wallet
    // already covers the gift; otherwise the payment step comes first.
    setGiftPaidFromWallet(
      mode === "send" && balance != null && balance >= giftTotal(g),
    );
    setChosenGift(g);
  };

  const closeChosenGift = () => {
    setChosenGift(null);
    setGiftPaidFromWallet(false);
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pt-4">
      {/* Wallet */}
      <section
        className="rounded-[28px] p-5 text-white shadow-lg"
        style={{
          background: "linear-gradient(135deg,#5B2BE0,#8B3DFF 45%,#F43F8E)",
        }}
        aria-label={tu("walletAria")}
      >
        <p className="flex items-center gap-1.5 text-sm font-bold text-white/85">
          <Coins size={16} /> {tu("yourWallet")}
        </p>
        <p className="mt-1 text-4xl font-black">
          {balance ?? "…"}{" "}
          <span className="text-xl font-extrabold text-white/85">{tu("coinsWord")}</span>
        </p>
        <p className="mt-1 text-sm text-white/80">{tu("walletText")}</p>
        <p className="mt-2 flex items-center gap-2 text-sm font-bold text-white">
          <AgeBadge />
          {tu("wallet18Note")}
        </p>
      </section>

      {/* Ad space — banner in the gifts tab, next to the wallet */}
      <div className="mt-4">
        <AdBanner />
      </div>

      {/* Coin packs */}
      <h2 className="mt-6 text-xl font-black text-[var(--text)]">
        {tu("buyCoinsTitle")}
      </h2>
      <p className="text-sm text-[var(--dim)]">{tu("buyCoinsText")}</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {(shop.data?.packs ?? []).map((p) => (
          <div
            key={p.id}
            className="glass rounded-3xl p-4 text-center shadow-sm"
          >
            <Coins className="mx-auto text-amber-500" size={30} />
            <p className="mt-1 text-2xl font-black text-[var(--text)]">
              {p.coins}
            </p>
            <p className="text-xs font-bold text-[var(--dim)]">
              {tu("coinsPerPack", {
                label: packLabelFor(lang, p.id, p.label),
              })}
            </p>
            <button
              type="button"
              onClick={() => openBuy(p)}
              aria-label={tu("buyPackAria", {
                coins: p.coins,
                price: formatEur(p.eurCents),
              })}
              className="mt-3 w-full rounded-full py-2 font-extrabold text-white"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {formatEur(p.eurCents)}
            </button>
          </div>
        ))}
      </div>
      {shop.isPending && (
        <p className="py-6 text-center text-[var(--dim)]">{tu("loadingShop")}</p>
      )}
      {shop.error && (
        <p className="py-6 text-center font-semibold text-red-500">
          {tu("shopLoadError")}
        </p>
      )}

      {/* Banknotes — the main gifts */}
      <h2 className="mt-7 text-xl font-black text-[var(--text)]">
        {tu("banknotesTitle")}
      </h2>
      <span
        className="mt-1.5 block h-1 w-12 rounded-full"
        style={{
          background: "linear-gradient(90deg,#ffd23f,var(--gift))",
        }}
      />
      <p className="text-sm text-[var(--dim)]">{tu("banknotesText")}</p>
      {/* Banknotes in the same TikTok-style window as the classic
          gifts below: compact tiles, five in a row, each with the
          note's picture, its price in euros and its coin count. The
          picture keeps its width/height attributes, so its box is
          reserved before it loads and the grid never jumps. Tapping a
          tile (or Kúpiť / Odoslať under it) opens the same gift sheet
          as before, with the big 3D banknote presentation. */}
      <div className="glass mt-3 rounded-[26px] p-2 shadow-sm ring-1 ring-black/5">
        <div className="grid grid-cols-5 gap-2">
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
                  onClick={() => pickGift(g, "select")}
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
                        className="mx-auto h-auto max-h-[18px] w-full rounded-md object-contain shadow"
                        loading="lazy"
                        draggable={false}
                      />
                    )}
                  </span>
                  <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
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
                    onSelect={() => pickGift(g, "select")}
                    onBuy={() => pickGift(g, "buy")}
                    onSend={() => pickGift(g, "send")}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Luxury series — three luxury windows with 30 gifts, ten per
          window, five in a row. Like every gift in the gallery, each
          luxury gift costs the uniform 25 € (2 500 coins), and the
          recipient is credited the price minus the founder's flat
          3.50 € share (2 150 coins) when it is bought and sent. */}
      <h2 className="mt-8 text-xl font-black text-[var(--text)]">
        {tu("luxTitle")}
      </h2>
      <span
        className="mt-1.5 block h-1 w-12 rounded-full"
        style={{
          background: "linear-gradient(90deg,#ffd23f,var(--gift))",
        }}
      />
      <p className="mt-2 text-sm text-[var(--dim)]">{tu("luxSub")}</p>
      <div className="mt-3 flex flex-col gap-4">
        {luxuryWindows.map((win) => (
          <section
            key={win.titleKey}
            aria-label={tu(win.titleKey)}
            className="rounded-[26px] border border-amber-300/80 bg-gradient-to-b from-amber-50/90 via-[var(--surface)] to-[var(--surface)] p-3 shadow-sm dark:border-amber-500/50 dark:from-amber-950/40"
          >
            <p className="flex items-center gap-2 px-1">
              <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gradient-to-br from-amber-300 to-yellow-500 text-amber-950 shadow">
                <Crown size={17} />
              </span>
              <span className="text-base font-black text-[var(--text)]">
                {tu(win.titleKey)}
              </span>
              <span className="ml-auto text-sm font-black text-amber-600 dark:text-amber-400">
                {formatEur(win.gifts[0]?.coins ?? 2500)}
              </span>
            </p>
            <div className="mt-3 grid grid-cols-5 gap-2">
              {win.gifts.map((g, i) => {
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
                      onClick={() => pickGift(g, "select")}
                      aria-label={tu("giftWithFeesAria", {
                        name: gName,
                        coins: g.coins,
                        total: g.coins,
                      })}
                      className="block w-full"
                    >
                      <span className="gift-icon-bob flex items-center justify-center py-0">
                        <GiftTileVisual giftId={g.id} icon={g.icon} size={14} />
                      </span>
                      <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                        {gName}
                      </span>
                      <span
                        className={`block text-[10px] font-black leading-tight ${
                          affordable ? "text-[var(--text)]" : "text-red-500"
                        }`}
                      >
                        {formatEur(g.coins)}
                      </span>
                      <span className="block text-[8px] font-bold leading-tight text-[var(--dim)]">
                        {g.coins.toLocaleString(localeOf(lang))}{" "}
                        {tu("coinsWord")}
                      </span>
                    </button>
                    <div className="mt-0.5 w-full">
                      <GiftActionRow
                        gift={g}
                        small
                        onSelect={() => pickGift(g, "select")}
                        onBuy={() => pickGift(g, "buy")}
                        onSend={() => pickGift(g, "send")}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        ))}
      </div>

      {/* Featured video gift — the clip the owner sent for the gallery */}
      {videoGift && giftVideo(videoGift.id) && (
        <section aria-label={tu("videoGiftWord")} className="mt-7">
          <div className="glass gift-neon-gold overflow-hidden rounded-[26px] shadow-sm">
            <video
              src={giftVideo(videoGift.id)?.src}
              poster={giftVideo(videoGift.id)?.poster}
              className="aspect-square max-h-40 w-full object-cover"
              autoPlay
              muted
              loop
              playsInline
              preload="metadata"
              aria-label={tu("videoGiftAria", {
                name: giftNameFor(lang, videoGift.id, videoGift.name),
              })}
            />
            <div className="p-4">
              <p>
                <span className="rounded-full bg-gradient-to-r from-pink-500 to-violet-500 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-white">
                  {tu("newVideoBadge")}
                </span>
              </p>
              <h3 className="mt-2 text-lg font-black text-[var(--text)]">
                {giftNameFor(lang, videoGift.id, videoGift.name)}
              </h3>
              <p className="text-sm text-[var(--dim)]">
                {tu("videoGiftDesc")}
              </p>
              <p className="mt-1.5 text-lg font-black text-[var(--text)]">
                {formatEur(videoGift.coins)}{" "}
                <span className="text-sm font-extrabold text-[var(--dim)]">
                  · {videoGift.coins.toLocaleString(localeOf(lang))}{" "}
                  {tu("coinsWord")}
                </span>
              </p>
              <div className="mt-3">
                <GiftActionRow
                  gift={videoGift}
                  onSelect={() => pickGift(videoGift, "select")}
                  onBuy={() => pickGift(videoGift, "buy")}
                  onSend={() => pickGift(videoGift, "send")}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Featured picture gift — the demo gift from the owner's picture */}
      {imageGift && giftImage(imageGift.id) && (
        <section aria-label={tu("imageGiftWord")} className="mt-7">
          <div className="glass gift-neon-gold overflow-hidden rounded-[26px] shadow-sm">
            <img
              src={giftImage(imageGift.id) ?? ""}
              alt={tu("imageGiftAria", {
                name: giftNameFor(lang, imageGift.id, imageGift.name),
              })}
              className="aspect-[4/3] w-full object-cover"
              loading="lazy"
              draggable={false}
            />
            <div className="p-4">
              <p>
                <span className="rounded-full bg-gradient-to-r from-amber-500 to-yellow-500 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-white">
                  {tu("newImageBadge")}
                </span>
              </p>
              <h3 className="mt-2 text-lg font-black text-[var(--text)]">
                {giftNameFor(lang, imageGift.id, imageGift.name)}
              </h3>
              <p className="text-sm text-[var(--dim)]">
                {tu("imageGiftDesc")}
              </p>
              <p className="mt-1.5 text-lg font-black text-[var(--text)]">
                {formatEur(imageGift.coins)}{" "}
                <span className="text-sm font-extrabold text-[var(--dim)]">
                  · {imageGift.coins.toLocaleString(localeOf(lang))}{" "}
                  {tu("coinsWord")}
                </span>
              </p>
              <div className="mt-3">
                <GiftActionRow
                  gift={imageGift}
                  onSelect={() => pickGift(imageGift, "select")}
                  onBuy={() => pickGift(imageGift, "buy")}
                  onSend={() => pickGift(imageGift, "send")}
                />
              </div>
            </div>
          </div>
        </section>
      )}

      {/* Classic gift gallery */}
      <h2 className="mt-7 text-xl font-black text-[var(--text)]">
        {tu("galleryTitle")}
      </h2>
      <span
        className="mt-1.5 block h-1 w-12 rounded-full"
        style={{
          background: "linear-gradient(90deg,#ffd23f,var(--gift))",
        }}
      />
      <p className="text-sm text-[var(--dim)]">{tu("gallerySub")}</p>
      {/* The gallery window: all classic gifts side by side in neat
          rows of five, like the hotel rooms — every tile shows the
          price in euros and the number of coins. */}
      <div className="glass mt-3 rounded-[26px] p-2 shadow-sm ring-1 ring-black/5">
        <div className="grid grid-cols-5 gap-2">
          {classics.map((g, i) => {
            const total = fees
              ? g.coins + (g.ownerShareEurCents != null ? 0 : fees.totalFeeCoins)
              : g.coins;
            const affordable = balance != null && balance >= total;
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
                  onClick={() => pickGift(g, "select")}
                  aria-label={tu("giftWithFeesAria", {
                    name: gName,
                    coins: g.coins,
                    total,
                  })}
                  className="block w-full"
                >
                  <span className="gift-icon-bob flex items-center justify-center py-0">
                    <GiftTileVisual giftId={g.id} icon={g.icon} size={14} />
                  </span>
                  <span className="mt-px block truncate text-[9px] font-extrabold leading-tight text-[var(--text)]">
                    {gName}
                  </span>
                  <span
                    className={`block text-[10px] font-black leading-tight ${
                      affordable ? "text-[var(--text)]" : "text-red-500"
                    }`}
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
                    onSelect={() => pickGift(g, "select")}
                    onBuy={() => pickGift(g, "buy")}
                    onSend={() => pickGift(g, "send")}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* EXCLUSIVE section: empty slots for your own photo / video gift */}
      <div className="mt-8 rounded-[26px] border-2 border-amber-400 bg-gradient-to-br from-amber-50 via-[var(--surface)] to-pink-50 p-4 shadow-sm dark:border-amber-500/60 dark:from-amber-950/40 dark:to-pink-950/20">
        <p className="flex items-center gap-2">
          <span className="flex items-center gap-1 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 px-2.5 py-1 text-[11px] font-black uppercase tracking-wide text-amber-950">
            <Sparkles size={13} /> {tu("exclusiveBadge")}
          </span>
        </p>
        <h2 className="mt-2 text-xl font-black text-[var(--text)]">
          {tu("ownGiftTitle")}
        </h2>
        <p className="text-sm text-[var(--dim)]">
          {tu("ownGiftText", {
            videoPrice: formatEur(mediaInfo?.videoEurCents ?? 2500),
            videoCoins: (mediaInfo?.videoCoins ?? 2500).toLocaleString(
              localeOf(lang),
            ),
            photoPrice: formatEur(mediaInfo?.photoEurCents ?? 2500),
            photoCoins: (mediaInfo?.photoCoins ?? 2500).toLocaleString(
              localeOf(lang),
            ),
          })}
        </p>
        <div className="mt-3 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => videoInputRef.current?.click()}
            aria-label={tu("pickVideoGiftSlotAria", {
              price: formatEur(mediaInfo?.videoEurCents ?? 2500),
            })}
            className="flex flex-col items-center gap-1.5 rounded-3xl border-2 border-dashed border-violet-400 bg-[var(--surface)] px-3 py-6 text-center dark:border-violet-500/60"
          >
            <Video size={40} strokeWidth={1.5} className="text-violet-500" />
            <span className="font-extrabold text-[var(--text)]">
              {tu("emptySlot")}
            </span>
            <span className="text-sm font-black text-violet-500">
              {tu("videoGiftWord")}
            </span>
            <span className="text-xs font-bold text-[var(--dim)]">
              {tu("videoSlotPriceLine", {
                price: formatEur(mediaInfo?.videoEurCents ?? 2500),
              })}
            </span>
          </button>
          <button
            type="button"
            onClick={() => photoInputRef.current?.click()}
            aria-label={tu("pickPhotoGiftSlotAria", {
              price: formatEur(mediaInfo?.photoEurCents ?? 2500),
            })}
            className="flex flex-col items-center gap-1.5 rounded-3xl border-2 border-dashed border-pink-400 bg-[var(--surface)] px-3 py-6 text-center dark:border-pink-500/60"
          >
            <ImageIcon size={40} strokeWidth={1.5} className="text-pink-500" />
            <span className="font-extrabold text-[var(--text)]">
              {tu("emptySlot")}
            </span>
            <span className="text-sm font-black text-pink-500">
              {tu("photoGiftWord")}
            </span>
            <span className="text-xs font-bold text-[var(--dim)]">
              {formatEur(mediaInfo?.photoEurCents ?? 2500)}
            </span>
          </button>
        </div>
        {mediaError && !mediaPending && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {mediaError}
          </p>
        )}
        {paidMedia.data && paidMedia.data.purchases.length > 0 && (
          <div className="mt-3 rounded-2xl bg-[var(--surface)] p-3">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-green-600 dark:text-green-400">
              <Check size={16} /> {tu("paidUnsentTitle")}
            </p>
            <p className="mt-0.5 text-xs font-semibold text-[var(--dim)]">
              {tu("paidUnsentText")}
            </p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {paidMedia.data.purchases.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setMediaError("");
                      setMediaPending({
                        kind: p.mediaType,
                        prepared: { dataBase64: "", mimeType: "" },
                        previewUrl: p.mediaUrl ?? "",
                        existing: true,
                      });
                      setMediaPurchaseId(p.id);
                    }}
                    aria-label={tu("finishSendAria", {
                      kind:
                        p.mediaType === "video"
                          ? tu("kindVideo")
                          : tu("kindPhoto"),
                    })}
                    className="flex w-full items-center gap-3 rounded-2xl bg-[var(--surface-alt)] px-3 py-2 text-left"
                  >
                    {p.mediaType === "video" ? (
                      <Video size={20} className="shrink-0 text-violet-500" />
                    ) : (
                      <ImageIcon size={20} className="shrink-0 text-pink-500" />
                    )}
                    <span className="min-w-0 flex-1 text-sm font-bold text-[var(--text)]">
                      {p.mediaType === "video"
                        ? tu("videoGiftWord")
                        : tu("photoGiftWord")}{" "}
                      · {p.coinsPaid.toLocaleString(localeOf(lang))}{" "}
                      {tu("coinsWord")}
                    </span>
                    <span className="shrink-0 text-sm font-extrabold text-[var(--accent)]">
                      {tu("finishSending")}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <input
          ref={videoInputRef}
          type="file"
          accept="video/*"
          className="hidden"
          aria-label={tu("pickVideoAria")}
          onChange={(e) => onPickMedia(e, "video")}
        />
        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          className="hidden"
          aria-label={tu("pickPhotoAria")}
          onChange={(e) => onPickMedia(e, "photo")}
        />
      </div>

      {/* Cash out */}
      <PayoutSection token={token} />

      {/* Wallet history */}
      <h2 className="mt-6 flex items-center gap-2 text-xl font-black text-[var(--text)]">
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
                        : "rgba(244,63,142,0.14)",
                color:
                  t.kind === "topup"
                    ? "#2B8A3E"
                    : t.kind === "payout"
                      ? "#1971C2"
                      : t.kind === "hotel"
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
                {e.giftId.startsWith("obchod-")
                  ? tu("revenueShopShare", {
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

      {/* Payment sheet — shared with the in-call gift panel */}
      {buyingPack && (
        <BuyCoinsSheet
          token={token}
          pack={buyingPack}
          onClose={() => setBuyingPack(null)}
          onBought={(pack) => {
            setBuyingPack(null);
            setBoughtPack(pack);
          }}
        />
      )}

      {/* Purchase done toast */}
      {boughtPack && (
        <div className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
          <div className="flex items-center gap-2 rounded-full bg-green-600 px-4 py-2.5 font-bold text-white shadow-lg">
            <Check size={18} />
            {tu("creditedToast", { coins: boughtPack.coins })}
            <button
              type="button"
              aria-label={tu("closeToastAria")}
              onClick={() => setBoughtPack(null)}
              className="ml-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/20"
            >
              <X size={15} />
            </button>
          </div>
        </div>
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
                  className="banknote-3d mx-auto h-auto w-full max-w-sm"
                  draggable={false}
                />
              </div>
            )}
            {giftVideo(chosenGift.id) && (
              <div className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)]">
                <video
                  src={giftVideo(chosenGift.id)?.src}
                  poster={giftVideo(chosenGift.id)?.poster}
                  className="aspect-square max-h-72 w-full object-cover"
                  controls
                  playsInline
                  preload="metadata"
                  aria-label={tu("videoGiftAria", {
                    name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                  })}
                />
              </div>
            )}
            {giftImage(chosenGift.id) && (
              <div className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)]">
                <img
                  src={giftImage(chosenGift.id) ?? ""}
                  alt={tu("imageGiftAria", {
                    name: giftNameFor(lang, chosenGift.id, chosenGift.name),
                  })}
                  className="aspect-[4/3] w-full object-cover"
                  loading="lazy"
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
                key={`${chosenGift.id}-${giftPaidFromWallet ? "send" : "pay"}`}
                token={token}
                gift={chosenGift}
                fees={fees}
                balance={balance}
                packs={shop.data?.packs ?? []}
                initialPaid={giftPaidFromWallet}
              >
                <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                  {tu("giftPaidNoteGallery")}
                </p>
                <ul className="mt-3">
                  {(contacts.data?.contacts ?? []).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={sendGift.isPending}
                        onClick={() =>
                          sendGift.mutate({ contactId: c.id, gift: chosenGift })
                        }
                        aria-label={tu("sendGiftToAria", {
                          gift: giftNameFor(lang, chosenGift.id, chosenGift.name),
                          name: c.name,
                        })}
                        className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left disabled:opacity-60"
                      >
                        <Avatar name={c.name} color={c.color} size={44} photoUrl={c.photoUrl} />
                        <span className="font-bold text-[var(--text)]">
                          {c.name}
                        </span>
                      </button>
                    </li>
                  ))}
                  {contacts.data && contacts.data.contacts.length === 0 && (
                    <li className="py-6 text-center text-sm text-[var(--dim)]">
                      {tu("noContactsGifts")}
                    </li>
                  )}
                </ul>
              </GiftPayStep>
            </div>
          </div>
        </div>
      )}

      {/* Media gift sheet: step 1 pay, step 2 choose recipient + send */}
      {mediaPending && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label={tu("ownGiftSheetAria")}
          onClick={clearMedia}
        >
          <div
            className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <p className="flex min-w-0 items-center gap-2 text-lg font-extrabold text-[var(--text)]">
                <span className="shrink-0 rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-950">
                  {tu("exclusiveShort")}
                </span>
                <span className="truncate">
                  {mediaPending.kind === "video"
                    ? tu("videoGiftWord")
                    : tu("photoGiftWord")}
                </span>
              </p>
              <button
                type="button"
                aria-label={tu("closeOwnGift")}
                onClick={clearMedia}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="mt-3 overflow-hidden rounded-3xl border border-[var(--border)]">
              {mediaPending.kind === "photo" ? (
                <img
                  src={mediaPending.previewUrl}
                  alt={tu("photoPreviewAlt2")}
                  className="max-h-72 w-full object-contain bg-black/5"
                />
              ) : (
                <VideoGiftPlayer src={mediaPending.previewUrl} />
              )}
            </div>
            {mediaPending.kind === "video" && (
              <p className="mt-2 text-xs font-semibold text-[var(--dim)]">
                {tu("videoPlays5Note")}
              </p>
            )}

            <div className="mt-3 rounded-3xl bg-[var(--surface-alt)] p-4 text-sm">
              <span className="flex justify-between gap-3">
                <span className="font-semibold text-[var(--dim)]">
                  {tu("priceMediaLine", {
                    kind:
                      mediaPending.kind === "video"
                        ? tu("kindVideo")
                        : tu("kindPhoto"),
                  })}
                </span>
                <span className="font-bold text-[var(--text)]">
                  {mediaPriceCoins.toLocaleString(localeOf(lang))}{" "}
                  {tu("coinsWord")} ({formatEur(mediaPriceCoins)})
                </span>
              </span>
              <span className="mt-1 flex justify-between gap-3">
                <span className="font-semibold text-[var(--dim)]">
                  {tu("yourWallet")}
                </span>
                <span className="font-bold text-[var(--text)]">
                  {tu("inWalletShort", { balance: balance ?? "…" })}
                </span>
              </span>
            </div>

            {mediaError && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {mediaError}
              </p>
            )}

            {mediaPurchaseId == null ? (
              <>
                <p className="mt-3 text-sm font-bold text-[var(--text)]">
                  {tu("step1Text")}
                </p>
                <button
                  type="button"
                  disabled={payMedia.isPending}
                  onClick={() => payMedia.mutate()}
                  aria-label={tu("payMediaAria", {
                    kind:
                      mediaPending.kind === "video"
                        ? tu("kindVideo")
                        : tu("kindPhoto"),
                    price: formatEur(mediaPriceCoins),
                  })}
                  className="mt-2 w-full rounded-full py-3 text-lg font-black text-white disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {payMedia.isPending
                    ? tu("processingPayment")
                    : tu("payVerb", { price: formatEur(mediaPriceCoins) })}
                </button>
                <p className="mt-2 flex items-center gap-2 text-xs font-bold text-[var(--dim)]">
                  <AgeBadge />
                  {tu("paidFeature18")}
                </p>
                {/* Every payment method is shown at this gift too:
                    when the wallet is short, a pack bought by card,
                    bank transfer, PayPal, Apple Pay or Google Pay tops
                    it up without leaving the sheet. */}
                <PayMethodsAndPacks
                  token={token}
                  packs={shop.data?.packs ?? []}
                  onBought={(pack) => setBoughtPack(pack)}
                />
              </>
            ) : (
              <>
                <p className="mt-3 flex items-center gap-1.5 font-extrabold text-green-600 dark:text-green-400">
                  <Check size={18} /> {tu("step2Text")}
                </p>
                <ul className="mt-2">
                  {(contacts.data?.contacts ?? []).map((c) => (
                    <li key={c.id}>
                      <button
                        type="button"
                        disabled={sendMedia.isPending || c.blocked}
                        onClick={() => sendMedia.mutate(c.id)}
                        aria-label={tu("sendPaidMediaAria", {
                          kind:
                            mediaPending.kind === "video"
                              ? tu("kindVideo")
                              : tu("kindPhoto"),
                          name: c.name,
                        })}
                        className="flex w-full items-center gap-3 rounded-2xl px-2 py-2.5 text-left disabled:opacity-60"
                      >
                        <Avatar
                          name={c.name}
                          color={c.color}
                          size={44}
                          photoUrl={c.photoUrl}
                        />
                        <span className="font-bold text-[var(--text)]">
                          {c.name}
                        </span>
                      </button>
                    </li>
                  ))}
                  {contacts.data && contacts.data.contacts.length === 0 && (
                    <li className="py-6 text-center text-sm text-[var(--dim)]">
                      {tu("noContactsPaidNote")}
                    </li>
                  )}
                </ul>
              </>
            )}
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

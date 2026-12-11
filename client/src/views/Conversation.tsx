import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
Ban,
Check,
CheckCircle2,
Flag,
Gift,
Image as ImageIcon,
MoreVertical,
Phone,
SendHorizontal,
Video,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
GIFT_ICONS,
GiftTileVisual,
banknoteDims,
banknoteImage,
formatClock,
formatEur,
formatFullDate,
giftImage,
giftVideo,
type Contact,
type CurrentUser,
type GiftDef,
type Message,
} from "../lib";
import { giftNameFor, localeOf } from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar } from "./ChatList";
import { GiftActionRow, GiftPayStep, PayMethodsAndPacks } from "./Gifts";
import { GiftEffect } from "./GiftEffect";
import {
VideoGiftPlayer,
prepareMediaGift,
type MediaGiftKind,
type PreparedMedia,
} from "./MediaGift";

const FIELDS = actionFields<typeof Actions>();

export function GiftIcon({ icon, size = 40 }: { icon: string | null; size?: number }) {
  const Icon = (icon && GIFT_ICONS[icon]) || Gift;
  return <Icon size={size} strokeWidth={1.6} />;
}

export function GiftMessageCard({ token, message }: { token: string; message: Message }) {
  const { tu, lang } = useSettings();
  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const gift = shop.data?.gifts.find((g) => g.id === message.giftId);
  const giftDisplayName = giftNameFor(lang, message.giftId, message.giftName ?? "");
  const fromPart = message.senderName
    ? `${tu("fromName", { name: message.senderName })} · `
    : "";
  // Own-media gift: the sender's own photo or video from their gallery.
  if (message.mediaUrl && message.mediaType) {
    return (
      <div className="w-64 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        {message.mediaType === "photo" ? (
          <img
            src={message.mediaUrl}
            alt={
              message.senderName
                ? tu("photoGiftFromAlt", { name: message.senderName })
                : tu("photoGiftAlt")
            }
            className="max-h-80 w-full object-cover"
            loading="lazy"
            draggable={false}
          />
        ) : (
          <VideoGiftPlayer src={message.mediaUrl} />
        )}
        <div className="px-3 py-2.5 text-center">
          <p className="font-extrabold text-[var(--text)]">
            {giftDisplayName}
          </p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {fromPart}
            {message.giftCoins} {tu("coinsWord")}
            {message.mediaType === "video" ? tu("plays5sSuffix") : ""}
          </p>
        </div>
      </div>
    );
  }
  // Catalog video gift (e.g. "Tancujúce myšky", the clip the owner
  // sent for the gift gallery): the card plays the whole video with
  // sound — it is a fixed catalog clip, not an own-media gift, so the
  // 5-second own-media limit does not apply to it.
  const catalogVideo = giftVideo(message.giftId);
  if (catalogVideo) {
    return (
      <div className="w-64 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <video
          src={catalogVideo.src}
          poster={catalogVideo.poster}
          className="max-h-80 w-full object-cover"
          controls
          playsInline
          preload="metadata"
          aria-label={
            message.senderName
              ? tu("videoGiftFromAria", {
                  name: giftDisplayName,
                  from: message.senderName,
                })
              : tu("videoGiftAriaPlain", { name: giftDisplayName })
          }
        />
        <div className="px-3 py-2.5 text-center">
          <p className="font-extrabold text-[var(--text)]">
            {giftDisplayName}
          </p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {fromPart}
            {message.giftCoins} {tu("coinsWord")}{tu("videoGiftSuffix")}
          </p>
        </div>
      </div>
    );
  }
  // Catalog picture gift (e.g. "Zlatý klavír", the demo gift from the
  // picture the owner sent): the card shows the whole picture.
  const catalogImage = giftImage(message.giftId);
  if (catalogImage) {
    return (
      <div className="w-64 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <img
          src={catalogImage}
          alt={giftDisplayName}
          className="w-full object-cover"
          loading="lazy"
          draggable={false}
        />
        <div className="px-3 py-2.5 text-center">
          <p className="font-extrabold text-[var(--text)]">
            {giftDisplayName}
          </p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {fromPart}
            {message.giftCoins} {tu("coinsWord")}
          </p>
        </div>
      </div>
    );
  }
  const image = banknoteImage(message.giftId);
  if (image) {
    return (
      <div className="w-60 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
        <div
          className="banknote-stage px-4 pb-1 pt-4"
          style={{ background: gift?.bg ?? "var(--surface-alt)" }}
        >
          <img
            src={image}
            alt={tu("banknoteAlt", { name: giftDisplayName })}
            className="banknote-3d w-full"
            loading="lazy"
            draggable={false}
          />
        </div>
        <div className="px-3 py-2.5 text-center">
          <p className="font-extrabold text-[var(--text)]">{giftDisplayName}</p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {fromPart}
            {gift?.eurCents != null ? `${formatEur(gift.eurCents)} · ` : ""}
            {message.giftCoins} {tu("coinsWord")}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div
      className="gift-card-fx w-44 overflow-hidden rounded-3xl border text-center shadow-sm"
      style={{
        background: gift?.bg ?? "var(--surface)",
        borderColor: "var(--border)",
        color: gift?.color ?? "var(--gift)",
      }}
    >
      <div className="gift-icon-bob flex items-center justify-center py-5">
        <GiftIcon icon={message.giftIcon} size={52} />
      </div>
      <div className="bg-[var(--surface)] px-3 py-2.5">
        <p className="font-extrabold text-[var(--text)]">{giftDisplayName}</p>
        <p className="text-xs font-bold text-[var(--dim)]">
          {fromPart}
          {message.giftCoins} {tu("coinsWord")}
        </p>
      </div>
    </div>
  );
}

function GiftSheet({
  token,
  contact,
  onClose,
}: {
  token: string;
  contact: Contact;
  onClose: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  // The gift opened in the purchase step (Vybrať / Kúpiť on a gift
  // card): payment first — every payment method always shown — and
  // the send unlocks only once the gift is paid, like in the gallery.
  const [chosenGift, setChosenGift] = useState<GiftDef | null>(null);
  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  const sendGift = useMutation({
    mutationFn: async (gift: GiftDef) =>
      await api.sendGift({ token, contactId: contact.id, giftId: gift.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setChosenGift(null);
      onClose();
    },
    onError: (e) => setError(e.message),
  });

  // "Odoslať" on a gift card sends at once when the wallet covers the
  // gift; otherwise it opens the purchase step, because a gift is
  // always paid before it is sent.
  const sendOrBuy = (g: GiftDef) => {
    if ((shop.data?.balanceCoins ?? 0) >= g.coins) {
      sendGift.mutate(g);
    } else {
      setChosenGift(g);
    }
  };

  // Exclusive section — own-media gifts: pay FIRST, send SECOND. The
  // send button stays locked until payMediaGift succeeds.
  const videoInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const [mediaPending, setMediaPending] = useState<{
    kind: MediaGiftKind;
    prepared: PreparedMedia;
    previewUrl: string;
  } | null>(null);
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
    },
    onError: (e) => setMediaError(e.message),
  });

  const sendMedia = useMutation({
    mutationFn: async () => {
      if (mediaPurchaseId == null)
        throw new Error(tu("mediaErrPayFirst"));
      return await api.sendPaidMediaGift({
        token,
        purchaseId: mediaPurchaseId,
        contactId: contact.id,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      onClose();
    },
    onError: (e) => setMediaError(e.message),
  });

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

  const clearMedia = () => {
    setMediaPending((prev) => {
      if (prev) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
    setMediaPurchaseId(null);
    setMediaError("");
  };

  const mediaInfo = shop.data?.mediaGifts;
  const mediaPriceCoins = mediaPending
    ? mediaPending.kind === "video"
      ? (mediaInfo?.videoCoins ?? 2500)
      : (mediaInfo?.photoCoins ?? 2500)
    : 0;

  // Purchase step for the chosen gift: the price breakdown, then
  // step 1 (payment — wallet, or every payment method with the coin
  // packs, always shown) and step 2 (the send button), exactly like
  // the gift gallery.
  if (chosenGift) {
    const gName = giftNameFor(lang, chosenGift.id, chosenGift.name);
    const img = banknoteImage(chosenGift.id);
    return (
      <div
        className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
        role="dialog"
        aria-modal="true"
        aria-label={tu("chooseRecipient")}
        onClick={onClose}
      >
        <div
          className="max-h-[82vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setChosenGift(null)}
            aria-label={tu("back")}
            className="flex items-center gap-1.5 font-extrabold text-[var(--accent)]"
          >
            <ArrowLeft size={18} /> {tu("back")}
          </button>
          <div className="mt-3 flex flex-col items-center text-center">
            {img ? (
              <img
                src={img}
                alt={tu("banknoteAlt", { name: gName })}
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
            <p className="mt-2 text-lg font-black text-[var(--text)]">{gName}</p>
          </div>
          {error && (
            <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {error}
            </p>
          )}
          <div className="mt-3">
            <GiftPayStep
              token={token}
              gift={chosenGift}
              fees={shop.data?.fees}
              balance={shop.data?.balanceCoins}
              packs={shop.data?.packs ?? []}
              onSend={() => sendGift.mutate(chosenGift)}
              sendPending={sendGift.isPending}
              sendAria={tu("sendGiftAria", {
                name: gName,
                coins: chosenGift.coins,
              })}
            />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label={tu("sendGiftBtn")}
      onClick={onClose}
    >
      <div
        className="max-h-[80vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-4 pb-safe shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p className="text-lg font-extrabold text-[var(--text)]">
            {tu("giftForTitle", { name: contact.name })}
          </p>
          <button
            type="button"
            aria-label={tu("closeGiftGallery")}
            onClick={onClose}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>
        <p className="mt-0.5 text-sm font-semibold text-[var(--dim)]">
          {tu("giftFeeNoteChat", { balance: shop.data?.balanceCoins ?? "…" })}
        </p>
        {error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {error}
          </p>
        )}

        {/* EXCLUSIVE section: own photo / video gift — pay first, then send */}
        <div className="mt-4 rounded-3xl border-2 border-dashed border-amber-400 bg-amber-50 p-3 dark:border-amber-500/60 dark:bg-amber-950/30">
          <p className="flex items-center gap-2 font-black text-[var(--text)]">
            <span className="rounded-full bg-gradient-to-r from-amber-500 to-yellow-400 px-2 py-0.5 text-[10px] font-black uppercase tracking-wide text-amber-950">
              {tu("exclusiveBadge")}
            </span>
            {tu("ownPhotoVideo")}
          </p>
          <p className="mt-1 text-xs font-semibold text-[var(--dim)]">
            {tu("exclusiveTextSheet", {
              videoPrice: formatEur(mediaInfo?.videoEurCents ?? 2500),
              photoPrice: formatEur(mediaInfo?.photoEurCents ?? 2500),
            })}
          </p>
          {!mediaPending ? (
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => videoInputRef.current?.click()}
                aria-label={tu("pickVideoGiftAria", {
                  name: contact.name,
                  price: formatEur(mediaInfo?.videoEurCents ?? 2500),
                })}
                className="flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-2 py-4 text-center"
              >
                <Video size={26} className="text-violet-500" />
                <span className="text-sm font-extrabold text-[var(--text)]">
                  {tu("emptySlotVideo")}
                </span>
                <span className="text-xs font-bold text-[var(--dim)]">
                  {formatEur(mediaInfo?.videoEurCents ?? 2500)} {tu("only5sShort")}
                </span>
              </button>
              <button
                type="button"
                onClick={() => photoInputRef.current?.click()}
                aria-label={tu("pickPhotoGiftAria", {
                  name: contact.name,
                  price: formatEur(mediaInfo?.photoEurCents ?? 2500),
                })}
                className="flex flex-col items-center gap-1 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] px-2 py-4 text-center"
              >
                <ImageIcon size={26} className="text-pink-500" />
                <span className="text-sm font-extrabold text-[var(--text)]">
                  {tu("emptySlotPhoto")}
                </span>
                <span className="text-xs font-bold text-[var(--dim)]">
                  {formatEur(mediaInfo?.photoEurCents ?? 2500)}
                </span>
              </button>
            </div>
          ) : (
            <div className="mt-2.5 overflow-hidden rounded-2xl bg-[var(--surface)]">
              {mediaPending.kind === "photo" ? (
                <img
                  src={mediaPending.previewUrl}
                  alt={tu("photoPreviewAlt")}
                  className="max-h-56 w-full object-contain"
                />
              ) : (
                <VideoGiftPlayer src={mediaPending.previewUrl} />
              )}
              <div className="p-3">
                {mediaPurchaseId == null ? (
                  <>
                    <p className="text-sm font-bold text-[var(--text)]">
                      {tu("step1Pay", {
                        coins: mediaPriceCoins.toLocaleString(localeOf(lang)),
                        price: formatEur(mediaPriceCoins),
                      })}
                    </p>
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={clearMedia}
                        className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
                      >
                        {tu("cancel")}
                      </button>
                      <button
                        type="button"
                        disabled={payMedia.isPending}
                        onClick={() => payMedia.mutate()}
                        aria-label={tu("payMediaAria", {
                          kind:
                            mediaPending.kind === "video"
                              ? tu("kindVideoWord")
                              : tu("kindPhotoWord"),
                          price: formatEur(mediaPriceCoins),
                        })}
                        className="flex-1 rounded-full py-2.5 font-extrabold text-white disabled:opacity-60"
                        style={{
                          background:
                            "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                        }}
                      >
                        {payMedia.isPending
                          ? tu("paying")
                          : tu("payVerb", { price: formatEur(mediaPriceCoins) })}
                      </button>
                    </div>
                    {/* Every payment method at this gift too: a pack
                        bought by card, bank transfer, PayPal, Apple
                        Pay or Google Pay tops the wallet up here. */}
                    <PayMethodsAndPacks
                      token={token}
                      packs={shop.data?.packs ?? []}
                      onBought={() => {}}
                    />
                  </>
                ) : (
                  <>
                    <p className="flex items-center gap-1.5 text-sm font-extrabold text-green-600 dark:text-green-400">
                      <Check size={17} /> {tu("paidNowSend")}
                    </p>
                    <button
                      type="button"
                      disabled={sendMedia.isPending}
                      onClick={() => sendMedia.mutate()}
                      aria-label={tu("sendPaidMediaAria", {
                        kind:
                          mediaPending.kind === "video"
                            ? tu("kindVideoWord")
                            : tu("kindPhotoWord"),
                        name: contact.name,
                      })}
                      className="mt-2 w-full rounded-full py-2.5 font-extrabold text-white disabled:opacity-60"
                      style={{
                        background:
                          "linear-gradient(135deg,#F43F8E,#8B3DFF)",
                      }}
                    >
                      {sendMedia.isPending
                        ? tu("sending")
                        : tu("step2Send", { name: contact.name })}
                    </button>
                  </>
                )}
              </div>
            </div>
          )}
          {mediaError && (
            <p className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {mediaError}
            </p>
          )}
          <input
            ref={videoInputRef}
            type="file"
            accept="video/*"
            className="hidden"
            aria-label={tu("pickVideoLabel")}
            onChange={(e) => onPickMedia(e, "video")}
          />
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            aria-label={tu("pickPhotoLabel")}
            onChange={(e) => onPickMedia(e, "photo")}
          />
        </div>

        {/* All gifts in TikTok-style compact tiles, five in a row —
            banknotes first, then the classic gifts — each tile with
            the picture, price in euros, coin count and the small
            Vybrať / Kúpiť / Odoslať row. */}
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
                          className="mx-auto h-auto max-h-[18px] w-full rounded-md object-contain shadow"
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
        <div className="mt-3 grid grid-cols-5 gap-2">
          {(shop.data?.gifts ?? [])
            .filter((g) => g.eurCents == null)
            .map((g, i) => {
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
                  <span className="block text-[10px] font-black leading-tight text-[var(--text)]">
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
      </div>
    </div>
  );
}

type ReportReason = "spam" | "harassment" | "scam" | "inappropriate" | "other";

const REPORT_REASON_IDS: ReportReason[] = [
  "spam",
  "harassment",
  "scam",
  "inappropriate",
  "other",
];

function ReportDialog({
  token,
  contact,
  onClose,
}: {
  token: string;
  contact: Contact;
  onClose: () => void;
}) {
  const { tu } = useSettings();
  const reasonLabel = (id: ReportReason): string =>
    tu(
      id === "spam"
        ? "reasonSpam"
        : id === "harassment"
          ? "reasonHarassment"
          : id === "scam"
            ? "reasonScam"
            : id === "inappropriate"
              ? "reasonInappropriate"
              : "reasonOther",
    );
  const queryClient = useQueryClient();
  const [reason, setReason] = useState<ReportReason>("spam");
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);

  const report = useMutation({
    mutationFn: async () =>
      await api.reportContact({
        token,
        contactId: contact.id,
        reason,
        details: details.trim() ? details.trim() : undefined,
      }),
    onSuccess: () => setDone(true),
    onError: (e) => setError(e.message),
  });

  const block = useMutation({
    mutationFn: async () => await api.blockContact({ token, contactId: contact.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["blocked"] });
      onClose();
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label={tu("reportAria", { name: contact.name })}
      onClick={onClose}
    >
      <div
        className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {done ? (
          <>
            <div className="flex justify-center text-green-500">
              <CheckCircle2 size={44} strokeWidth={1.6} />
            </div>
            <p className="mt-2 text-center font-extrabold text-[var(--text)]">
              {tu("reportThanks")}
            </p>
            <p className="mt-1 text-center text-sm text-[var(--dim)]">
              {tu("reportDoneText", { name: contact.name })}
            </p>
            {error && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            <div className="mt-4 flex flex-col gap-2">
              <button
                type="button"
                disabled={block.isPending}
                onClick={() => block.mutate()}
                className="w-full rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("blockContactName", { name: contact.name })}
              </button>
              <button
                type="button"
                onClick={onClose}
                className="w-full rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("doneVerb")}
              </button>
            </div>
          </>
        ) : (
          <>
            <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-[var(--text)]">
                  {tu("reportTitle", { name: contact.name })}
                </p>
                <p className="mt-0.5 text-sm text-[var(--dim)]">
                  {tu("reportText")}
                </p>
              </div>
              <button
                type="button"
                aria-label={tu("closeReport")}
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={19} />
              </button>
            </div>
            <div className="mt-3 flex flex-col gap-1.5" role="radiogroup" aria-label={tu("reportReasonAria")}>
              {REPORT_REASON_IDS.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="radio"
                  aria-checked={reason === id}
                  onClick={() => setReason(id)}
                  className={`rounded-2xl border-2 px-3.5 py-2.5 text-left font-bold text-[var(--text)] ${
                    reason === id
                      ? "border-[var(--accent)] bg-[var(--surface-alt)]"
                      : "border-[var(--border)]"
                  }`}
                >
                  {reasonLabel(id)}
                </button>
              ))}
            </div>
            <label className="mt-3 block">
              <span className="text-sm font-bold text-[var(--text)]">
                {tu("detailsOptional")}
              </span>
              <textarea
                {...FIELDS.reportContact.details}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                rows={3}
                placeholder={tu("detailsPh")}
                className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
            </label>
            {error && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={report.isPending}
                onClick={() => report.mutate()}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("sendReport")}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

export function Conversation({
  token,
  user,
  contact,
  onBack,
  onCall,
}: {
  token: string;
  user: CurrentUser;
  contact: Contact;
  onBack: () => void;
  onCall: (type: "video" | "voice") => void;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState("");
  const [draftError, setDraftError] = useState("");
  const [giftOpen, setGiftOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [confirmBlock, setConfirmBlock] = useState(false);
  const [safetyError, setSafetyError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  // Fresh blocked state for this contact (the prop is a snapshot from
  // when the chat was opened).
  const contactsQuery = useQuery({
    queryKey: ["contacts", token],
    queryFn: () => api.listContacts({ token }),
  });
  const blocked =
    contactsQuery.data?.contacts.find((c) => c.id === contact.id)?.blocked ??
    contact.blocked;

  const blockContact = useMutation({
    mutationFn: async () => await api.blockContact({ token, contactId: contact.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["blocked"] });
      setConfirmBlock(false);
      setMenuOpen(false);
      setSafetyError("");
    },
    onError: (e) => setSafetyError(e.message),
  });

  const unblockContact = useMutation({
    mutationFn: async () =>
      await api.unblockContact({ token, contactId: contact.id }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      queryClient.invalidateQueries({ queryKey: ["blocked"] });
      setMenuOpen(false);
      setSafetyError("");
    },
    onError: (e) => setSafetyError(e.message),
  });

  const messagesQuery = useQuery({
    queryKey: ["messages", token, contact.id],
    queryFn: () =>
      api.listMessages({ token, contactId: contact.id, limit: 200 }),
    refetchInterval: 3000,
  });
  const messages = messagesQuery.data?.messages ?? [];
  const shopQuery = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });

  // Gift celebration: when a new gift message lands in this conversation
  // (sent here or by someone else in the shared space), play the effect.
  const [fxGift, setFxGift] = useState<GiftDef | null>(null);
  const prevMaxIdRef = useRef<number | null>(null);
  useEffect(() => {
    prevMaxIdRef.current = null;
  }, [contact.id]);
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
        (m) =>
          m.id > (prevMaxIdRef.current ?? 0) &&
          m.kind === "gift" &&
          // Media gifts show their own photo/video card — no overlay
          // effect on top of them.
          !m.mediaUrl,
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

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages.length, contact.id]);

  const send = useMutation({
    mutationFn: async (body: string) =>
      await api.sendMessage({ token, contactId: contact.id, body }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
      setDraft("");
      setDraftError("");
    },
    onError: (e) => setDraftError(e.message),
  });

  const submit = () => {
    if (!draft.trim()) {
      setDraftError(tu("writeMessageFirst"));
      return;
    }
    send.mutate(draft.trim());
  };

  let lastDay = "";

  return (
    <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
      <header className="glass flex items-center gap-1 px-2 py-2 shadow-sm">
        <button
          type="button"
          aria-label={tu("backToChats")}
          onClick={onBack}
          className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--accent)]"
        >
          <ArrowLeft size={24} />
        </button>
        <Avatar name={contact.name} color={contact.color} size={40} photoUrl={contact.photoUrl} />
        <p className="min-w-0 flex-1 truncate pl-2 font-extrabold text-[var(--text)]">
          {contact.name}
        </p>
        <button
          type="button"
          aria-label={tu("voiceCallAria", { name: contact.name })}
          onClick={() => onCall("voice")}
          disabled={blocked}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--accent)] disabled:opacity-40"
        >
          <Phone size={22} />
        </button>
        <button
          type="button"
          aria-label={tu("videoCallAria", { name: contact.name })}
          onClick={() => onCall("video")}
          disabled={blocked}
          className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--accent)] disabled:opacity-40"
        >
          <Video size={24} />
        </button>
        <div className="relative">
          <button
            type="button"
            aria-label={tu("moreOptions")}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
            className="flex h-11 w-11 items-center justify-center rounded-full text-[var(--accent)]"
          >
            <MoreVertical size={22} />
          </button>
          {menuOpen && (
            <>
              <button
                type="button"
                aria-label={tu("closeMenu")}
                onClick={() => setMenuOpen(false)}
                className="fixed inset-0 z-30 cursor-default"
              />
              <div className="absolute right-0 top-full z-40 mt-1 w-60 overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] py-1.5 shadow-xl">
                <button
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    setReportOpen(true);
                  }}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left font-bold text-[var(--text)]"
                >
                  <Flag size={19} className="shrink-0 text-[var(--dim)]" />
                  {tu("reportContact")}
                </button>
                {blocked ? (
                  <button
                    type="button"
                    disabled={unblockContact.isPending}
                    onClick={() => unblockContact.mutate()}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left font-bold text-[var(--text)] disabled:opacity-60"
                  >
                    <Ban size={19} className="shrink-0 text-[var(--dim)]" />
                    {tu("unblockContact")}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuOpen(false);
                      setSafetyError("");
                      setConfirmBlock(true);
                    }}
                    className="flex w-full items-center gap-3 px-4 py-3 text-left font-bold text-red-500"
                  >
                    <Ban size={19} className="shrink-0" />
                    {tu("blockContact")}
                  </button>
                )}
              </div>
            </>
          )}
        </div>
      </header>
      {safetyError && (
        <p className="mx-4 mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {safetyError}
        </p>
      )}

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {messagesQuery.isPending && (
          <p className="py-12 text-center text-[var(--dim)]">
            {tu("loadingMessages")}
          </p>
        )}
        {messagesQuery.data && messages.length === 0 && (
          <div className="py-12 text-center">
            <div className="flex justify-center">
              <Avatar name={contact.name} color={contact.color} size={72} photoUrl={contact.photoUrl} />
            </div>
            <p className="mt-3 font-extrabold text-[var(--text)]">
              {contact.name}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
              {tu("convStart")}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-1.5">
          {messages.map((m) => {
            const day = new Date(m.createdAt).toDateString();
            const showDay = day !== lastDay;
            lastDay = day;
            const mine =
              m.senderUserId != null
                ? m.senderUserId === user.id
                : m.sender === "me";
            return (
              <div key={m.id}>
                {showDay && (
                  <p className="py-2 text-center text-xs font-bold text-[var(--dim)]">
                    {formatFullDate(m.createdAt)}
                  </p>
                )}
                {!mine && m.senderName && (
                  <p className="pl-9 text-[11px] font-bold text-[var(--dim)]">
                    {m.senderName}
                  </p>
                )}
                <div
                  className={`flex items-end gap-2 ${
                    mine ? "justify-end" : "justify-start"
                  }`}
                >
                  {!mine && (
                    <Avatar name={contact.name} color={contact.color} size={28} photoUrl={contact.photoUrl} />
                  )}
                  {m.kind === "gift" ? (
                    <div>
                      <GiftMessageCard token={token} message={m} />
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
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="glass px-3 pt-2 pb-safe shadow-[0_-2px_12px_rgba(20,24,60,0.06)]">
        {blocked ? (
          <div className="flex items-center gap-2.5 py-1">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-100 text-red-500 dark:bg-red-950">
              <Ban size={19} />
            </span>
            <p className="min-w-0 flex-1 text-sm font-semibold text-[var(--text)]">
              {tu("blockedNotice")}
            </p>
            <button
              type="button"
              disabled={unblockContact.isPending}
              onClick={() => unblockContact.mutate()}
              className="shrink-0 rounded-full border-2 border-[var(--accent)] px-3.5 py-1.5 text-sm font-extrabold text-[var(--accent)] disabled:opacity-60"
            >
              {tu("unblockVerb")}
            </button>
          </div>
        ) : (
          <>
        {draftError && (
          <p className="pb-1 text-sm font-semibold text-red-500">{draftError}</p>
        )}
        <form
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <button
            type="button"
            aria-label={tu("sendGiftBtn")}
            onClick={() => setGiftOpen(true)}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
            style={{ color: "var(--gift)" }}
          >
            <Gift size={24} />
          </button>
          <label className="min-w-0 flex-1">
            <span className="sr-only">{tu("messageFor", { name: contact.name })}</span>
            <input
              {...FIELDS.sendMessage.body}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Aa"
              autoComplete="off"
              className="w-full rounded-full border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
            />
          </label>
          <button
            type="submit"
            aria-label={tu("sendMessageAria")}
            disabled={send.isPending}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-white shadow-md disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            <SendHorizontal size={20} />
          </button>
        </form>
          </>
        )}
      </div>

      {reportOpen && (
        <ReportDialog
          token={token}
          contact={contact}
          onClose={() => setReportOpen(false)}
        />
      )}

      {confirmBlock && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 p-4 sm:items-center"
          role="dialog"
          aria-modal="true"
          aria-label={tu("blockAria", { name: contact.name })}
        >
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("blockQ", { name: contact.name })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("blockText")}
            </p>
            {safetyError && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {safetyError}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmBlock(false)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={blockContact.isPending}
                onClick={() => blockContact.mutate()}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("blockVerb")}
              </button>
            </div>
          </div>
        </div>
      )}

      {giftOpen && (
        <GiftSheet
          token={token}
          contact={contact}
          onClose={() => setGiftOpen(false)}
        />
      )}

      {fxGift && (
        <GiftEffect gift={fxGift} onDone={() => setFxGift(null)} />
      )}
    </div>
  );
}

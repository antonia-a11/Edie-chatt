import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
Ban,
CheckCircle2,
Flag,
Download,
Gift,
ImagePlus,
MoreVertical,
Phone,
Play,
SendHorizontal,
Trash2,
Video,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import {
blobToBase64,
isUnreadableFileError,
materializePickedFile,
} from "../pickedFile";
import {
GIFT_ICONS,
GiftTileVisual,
banknoteDims,
banknoteImage,
formatClock,
formatEur,
formatFullDate,
type Contact,
type CurrentUser,
type GiftDef,
type Message,
} from "../lib";
import { giftNameFor, localeOf } from "../i18n-ui";
import { useSettings } from "../settings";
import { Avatar, PresenceBadge } from "./ChatList";
import { GiftActionRow, GiftPayStep } from "./Gifts";
import { GiftEffect } from "./GiftEffect";
import { VideoGiftPlayer } from "./MediaGift";
import { LongPressTrash, TrashPanel } from "./DeleteMessage";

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
  // The gift opened in its sheet (Vybrať / Kúpiť / Poslať on a gift
  // card): price breakdown and the big Poslať button, always visible,
  // like in the gallery.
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

  // "Poslať" on a gift card sends at once when the ATM balance covers
  // the gift; otherwise it opens the sheet with the Bankomat purchase
  // and the big Poslať button waiting under it.
  const sendOrBuy = (g: GiftDef) => {
    if ((shop.data?.balanceCoins ?? 0) >= g.coins) {
      sendGift.mutate(g);
    } else {
      setChosenGift(g);
    }
  };

  // Sheet for the chosen gift: the price breakdown, the ATM balance
  // and the big Poslať button — always visible, exactly like the
  // gift gallery.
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
              gift={chosenGift}
              fees={shop.data?.fees}
              balance={shop.data?.balanceCoins}
              onSend={() => sendGift.mutate(chosenGift)}
              sendPending={sendGift.isPending}
              sendLabel={tu("sendGiftToNameBtn", { name: contact.name })}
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

/**
 * A video sent from the gallery into the chat. The video itself is
 * NOT loaded when the chat opens or when the message arrives — only
 * a still placeholder with a play button stands there. Loading and
 * decoding a phone video (often 4K / HEVC) straight into the chat
 * froze the whole screen on the phone: no button reacted any more.
 * The file is fetched and decoded only after the person taps play,
 * and the address captured at that tap stays fixed, so the chat's
 * regular refresh can never restart the video mid-playback.
 */
function ChatVideoPlayer({ src }: { src: string }) {
  const { tu } = useSettings();
  const [playingSrc, setPlayingSrc] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  if (playingSrc && !failed) {
    return (
      <video
        src={playingSrc}
        controls
        autoPlay
        playsInline
        preload="auto"
        aria-label={tu("playVideoAria")}
        className="max-h-80 w-full bg-black object-contain"
        onError={() => setFailed(true)}
      />
    );
  }
  return (
    <div className="bg-black">
      <button
        type="button"
        aria-label={tu("playVideoAria")}
        onClick={() => {
          setFailed(false);
          setPlayingSrc(src);
        }}
        className="flex h-52 w-full flex-col items-center justify-center gap-3"
      >
        <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/90 text-black shadow-lg">
          <Play size={30} />
        </span>
        <span className="px-4 text-center text-sm font-extrabold text-white">
          {tu("playVideoAria")}
        </span>
      </button>
      {failed && (
        <p className="px-3 pb-3 text-center text-xs font-bold text-red-300">
          {tu("videoPlayFailed")}
        </p>
      )}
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
  const [trashOpen, setTrashOpen] = useState(false);
  const [movedNotice, setMovedNotice] = useState(false);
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

  const mediaFileRef = useRef<HTMLInputElement>(null);
  const [mediaSending, setMediaSending] = useState(false);
  const onMediaFile = async (file: File | undefined) => {
    if (!file || mediaSending) {
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      return;
    }
    // Some galleries hand over a file with no type at all; the
    // extension then says what it is. The accepted types are checked
    // HERE, before the file is read: reading and encoding a big
    // video the server would refuse anyway froze the whole screen.
    const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
    const mimeByExt: Record<string, string> = {
      mp4: "video/mp4",
      mov: "video/quicktime",
      webm: "video/webm",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      png: "image/png",
      webp: "image/webp",
    };
    const mimeType = file.type || (mimeByExt[ext] ?? "");
    const isVideo = ["video/mp4", "video/webm", "video/quicktime"].includes(
      mimeType,
    );
    const isPhoto = ["image/jpeg", "image/png", "image/webp"].includes(
      mimeType,
    );
    if (!isPhoto && !isVideo) {
      setDraftError(tu("mediaBadType"));
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      return;
    }
    if (isPhoto && file.size > 4_000_000) {
      setDraftError(tu("mediaTooBigPhoto"));
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      return;
    }
    if (isVideo && file.size > 15_000_000) {
      setDraftError(tu("mediaTooBigVideo"));
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      return;
    }
    // Validation passed (synchronous metadata checks only, no await
    // so far). Start reading the file into memory NOW, still inside
    // the change handler and before any state update: on Android a
    // gallery pick is only a temporary permission grant, and waiting
    // or clearing the input first revokes it — the "file could not
    // be read, typically due to permission problems" error. The
    // input is cleared only once the in-memory copy exists.
    const materialized = materializePickedFile(file);
    setDraftError("");
    setMediaSending(true);
    try {
      const safeFile = await materialized;
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      // Let the "Odosielam fotku/video…" note paint BEFORE the file
      // is encoded — that work blocks the screen for a moment on a
      // big video, and without the note first it looked like the
      // whole app had frozen and no button worked.
      await new Promise((resolve) => setTimeout(resolve, 60));
      const dataBase64 = await blobToBase64(safeFile);
      await api.sendChatMedia({
        token,
        contactId: contact.id,
        mediaType: isVideo ? "video" : "photo",
        mimeType,
        dataBase64,
      });
      queryClient.invalidateQueries({ queryKey: ["messages"] });
      queryClient.invalidateQueries({ queryKey: ["contacts"] });
    } catch (e) {
      // Never show the browser's raw permission error — tell the
      // person in their language to pick the file again.
      setDraftError(
        isUnreadableFileError(e)
          ? tu("mediaReadError")
          : e instanceof Error
            ? e.message
            : tu("mediaBadType"),
      );
    } finally {
      if (mediaFileRef.current) mediaFileRef.current.value = "";
      setMediaSending(false);
    }
  };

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
        <Avatar name={contact.name} color={contact.color} size={40} photoUrl={contact.photoUrl} online={contact.online} />
        <div className="min-w-0 flex-1 pl-2">
          <p className="truncate font-extrabold leading-tight text-[var(--text)]">
            {contact.name}
          </p>
          <PresenceBadge online={contact.online} />
        </div>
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
        <button
          type="button"
          aria-label={tu("trashTitle")}
          onClick={() => setTrashOpen(true)}
          className="flex h-11 w-11 items-center justify-center rounded-full text-red-500"
        >
          <Trash2 size={22} />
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
      {/* Owner's warning (11 Dec 2026): everything people write and
          send each other — messages, photos and videos — is deleted
          by the system automatically after 24 hours, so a photo or
          video worth keeping must be downloaded into one's own
          gallery in time. */}
      <p className="mx-4 mt-2 rounded-2xl bg-amber-50 px-3 py-2 text-[13px] font-semibold leading-snug text-amber-900 dark:bg-amber-950 dark:text-amber-200">
        {tu("chatAutoDeleteNote")}
      </p>
      {safetyError && (
        <p className="mx-4 mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {safetyError}
        </p>
      )}
      {movedNotice && (
        <button
          type="button"
          onClick={() => {
            setMovedNotice(false);
            setTrashOpen(true);
          }}
          className="mx-4 mt-2 rounded-2xl bg-[var(--surface)] px-3 py-2 text-left text-sm font-bold text-[var(--text)] shadow-sm"
        >
          {tu("movedToTrash")}
        </button>
      )}
      {trashOpen && (
        <TrashPanel token={token} onClose={() => setTrashOpen(false)} />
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
            // Long-press a message or photo: a trash bin appears
            // beside it; tapping the bin moves it into the trash
            // bin (my own for both sides, the other person's only
            // from my chat). The bin empties itself after 24 hours.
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
                  <LongPressTrash
                    ariaLabel={
                      m.mediaType === "photo"
                        ? tu("deletePhotoAria")
                        : m.mediaType === "video"
                          ? tu("deleteVideoAria")
                          : m.kind === "gift"
                            ? tu("deleteGiftAria")
                            : tu("deleteMessageAria")
                    }
                    onDelete={async () => {
                      await api.deleteMessage({ token, messageId: m.id });
                      queryClient.invalidateQueries({
                        queryKey: ["messages"],
                      });
                      queryClient.invalidateQueries({
                        queryKey: ["contacts"],
                      });
                      queryClient.invalidateQueries({
                        queryKey: ["trash", token],
                      });
                    }}
                    onDeleted={() => setMovedNotice(true)}
                  >
                  {m.kind === "media" && m.mediaUrl ? (
                    <div className="w-64 max-w-[78vw] overflow-hidden rounded-3xl border border-[var(--border)] bg-[var(--surface)] shadow-sm">
                      {m.mediaType === "video" ? (
                        <ChatVideoPlayer src={m.mediaUrl} />
                      ) : (
                        <img
                          src={m.mediaUrl}
                          alt={tu("sendMediaBtn")}
                          className="max-h-80 w-full object-cover"
                          loading="lazy"
                          draggable={false}
                        />
                      )}
                      <div className="px-3 py-2.5">
                        <a
                          href={m.mediaUrl}
                          download={
                            m.mediaType === "video"
                              ? "ediechatt-video"
                              : "ediechatt-fotka"
                          }
                          aria-label={tu("downloadToGallery")}
                          className="flex items-center justify-center gap-1.5 rounded-full py-2 font-extrabold text-white"
                          style={{
                            background:
                              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                          }}
                        >
                          <Download size={17} />
                          {tu("downloadToGallery")}
                        </a>
                        {m.mediaExpiresAt && (
                          <p className="mt-1.5 text-center text-[11px] font-semibold text-[var(--dim)]">
                            {tu("mediaExpiresNote", {
                              when: formatFullDate(m.mediaExpiresAt),
                            })}
                          </p>
                        )}
                        <p
                          className={`mt-0.5 text-[11px] font-semibold text-[var(--dim)] ${
                            mine ? "text-right" : ""
                          }`}
                        >
                          {formatClock(m.createdAt)}
                        </p>
                      </div>
                    </div>
                  ) : m.kind === "gift" ? (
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
                      className={`max-w-[78vw] px-3.5 py-2 text-base leading-snug shadow-sm sm:max-w-md ${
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
                  </LongPressTrash>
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
        {mediaSending && (
          <p className="pb-1 text-sm font-semibold text-[var(--dim)]">
            {tu("mediaSending")}
          </p>
        )}
        <form
          className="flex items-end gap-1.5"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <input
            ref={mediaFileRef}
            type="file"
            accept="image/*,video/*"
            aria-label={tu("sendMediaBtn")}
            className="hidden"
            onChange={(e) => {
              // Do NOT clear the input here: on Android that revokes
              // the gallery permission before the file is read.
              // onMediaFile reads it into memory first and clears
              // the input afterwards.
              const file = e.target.files?.[0];
              void onMediaFile(file);
            }}
          />
          <button
            type="button"
            aria-label={tu("sendMediaBtn")}
            disabled={mediaSending}
            onClick={() => mediaFileRef.current?.click()}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--accent)] disabled:opacity-50"
          >
            <ImagePlus size={24} />
          </button>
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

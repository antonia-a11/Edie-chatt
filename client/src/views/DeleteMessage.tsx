import { useEffect, useRef, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Play, Trash2, X } from "lucide-react";
import { api } from "../api";
import { localeOf } from "../i18n-ui";
import { useSettings } from "../settings";

/**
 * The trash button standing beside EVERY message, photo/video and
 * banknote gift card in every chat (1:1 chat, room, hotel room).
 * One tap opens a confirmation in the middle of the screen — never
 * a bottom sheet, whose buttons sat under the shell's bottom bar
 * on phones and could not be tapped.
 *
 * Deleting one's own message removes it for everybody; deleting
 * somebody else's removes it only from my own chat. The dialog
 * says which of the two will happen before the person confirms.
 */
export function MessageDeleteButton({
  mine,
  mediaType,
  isGift,
  onDelete,
}: {
  /** True when the signed-in user sent this message. */
  mine: boolean;
  mediaType?: "photo" | "video" | null;
  isGift?: boolean;
  /** Performs the delete (server action + query invalidation). */
  onDelete: () => Promise<void>;
}) {
  const { tu } = useSettings();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");

  const title =
    mediaType === "photo"
      ? tu("deletePhotoQ")
      : mediaType === "video"
        ? tu("deleteVideoQ")
        : isGift
          ? tu("deleteGiftQ")
          : tu("deleteMessageQ");
  const ariaLabel =
    mediaType === "photo"
      ? tu("deletePhotoAria")
      : mediaType === "video"
        ? tu("deleteVideoAria")
        : isGift
          ? tu("deleteGiftAria")
          : tu("deleteMessageAria");
  const text = !mine
    ? tu("deleteForMeText")
    : isGift && !mediaType
      ? tu("deleteGiftText")
      : tu("deleteMessageText");

  const del = useMutation({
    mutationFn: async () => await onDelete(),
    onSuccess: () => {
      setOpen(false);
      setError("");
    },
    onError: (e) => setError(e.message),
  });

  return (
    <>
      <button
        type="button"
        aria-label={ariaLabel}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-red-50 text-red-500 shadow-sm dark:bg-red-950 dark:text-red-300"
      >
        <Trash2 size={18} />
      </button>
      {open && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={title}
          onClick={() => setOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="font-extrabold text-[var(--text)]">{title}</p>
            <p className="mt-1 text-sm text-[var(--dim)]">{text}</p>
            {error && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={del.isPending}
                onClick={() => del.mutate()}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}

/**
 * Long-press delete for the 1:1 chat, exactly as the owner asked:
 * the person presses a finger on a message or photo and holds it —
 * a trash bin appears by itself beside the message; tapping the bin
 * removes the message and moves it into the trash bin, which
 * empties itself after 24 hours.
 */
export function LongPressTrash({
  children,
  ariaLabel,
  onDelete,
  onDeleted,
}: {
  children: ReactNode;
  ariaLabel: string;
  onDelete: () => Promise<void>;
  onDeleted?: () => void;
}) {
  const { tu } = useSettings();
  const [showBin, setShowBin] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<number | null>(null);
  const startPos = useRef<{ x: number; y: number } | null>(null);

  const clearTimer = () => {
    if (timer.current != null) {
      window.clearTimeout(timer.current);
      timer.current = null;
    }
  };
  useEffect(() => clearTimer, []);

  const del = useMutation({
    mutationFn: async () => await onDelete(),
    onSuccess: () => {
      setShowBin(false);
      setError("");
      onDeleted?.();
    },
    onError: (e) => setError(e.message),
  });

  return (
    <div
      className="relative select-none"
      style={{ WebkitTouchCallout: "none" }}
      onPointerDown={(e) => {
        startPos.current = { x: e.clientX, y: e.clientY };
        clearTimer();
        timer.current = window.setTimeout(() => {
          setShowBin(true);
          try {
            navigator.vibrate?.(30);
          } catch {
            // no vibration on this device
          }
        }, 500);
      }}
      onPointerMove={(e) => {
        // Scrolling the chat must never reveal the bin.
        const s = startPos.current;
        if (s && Math.hypot(e.clientX - s.x, e.clientY - s.y) > 12) {
          clearTimer();
        }
      }}
      onPointerUp={clearTimer}
      onPointerLeave={clearTimer}
      onPointerCancel={clearTimer}
      onContextMenu={(e) => {
        e.preventDefault();
        setShowBin(true);
      }}
      onClick={() => {
        // A plain tap on the message puts the bin away again.
        if (showBin) setShowBin(false);
      }}
    >
      {children}
      {showBin && (
        <button
          type="button"
          aria-label={ariaLabel}
          disabled={del.isPending}
          onClick={(e) => {
            e.stopPropagation();
            del.mutate();
          }}
          className="absolute -right-2 -top-3 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-red-500 text-white shadow-lg ring-2 ring-white disabled:opacity-60"
        >
          <Trash2 size={20} />
        </button>
      )}
      {error && (
        <p className="mt-1 max-w-64 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}
      <span className="sr-only">{tu("trashHint")}</span>
    </div>
  );
}

/**
 * The trash bin panel: everything deleted from chats, newest first.
 * The bin empties itself — each item is erased for good 24 hours
 * after deletion (server purge); the person can also empty it now.
 */
export function TrashPanel({
  token,
  onClose,
}: {
  token: string;
  onClose: () => void;
}) {
  const { tu, t, lang } = useSettings();
  const queryClient = useQueryClient();
  const trash = useQuery({
    queryKey: ["trash", token],
    queryFn: () => api.listTrash({ token }),
  });
  const empty = useMutation({
    mutationFn: async () => await api.emptyTrash({ token }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["trash", token] }),
  });
  const when = (iso: string) =>
    new Intl.DateTimeFormat(localeOf(lang), {
      day: "numeric",
      month: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(iso));

  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/50 p-4"
      role="dialog"
      aria-modal="true"
      aria-label={tu("trashTitle")}
      onClick={onClose}
    >
      <div
        className="flex max-h-[86dvh] w-full max-w-md flex-col overflow-hidden rounded-3xl bg-[var(--surface)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 border-b border-[var(--border)] px-5 py-4">
          <Trash2 size={20} className="text-red-500" />
          <h2 className="flex-1 text-lg font-black text-[var(--text)]">
            {tu("trashTitle")}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={t("close")}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={19} />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4 pb-safe">
          <p className="text-sm font-semibold text-[var(--dim)]">
            {tu("trashAutoNote")}
          </p>
          <p className="mt-1 text-sm text-[var(--dim)]">{tu("trashHint")}</p>
          {trash.isPending && (
            <p className="py-8 text-center font-bold text-[var(--dim)]">
              {tu("loadingMessages")}
            </p>
          )}
          {trash.isError && (
            <div className="py-6 text-center">
              <p className="font-semibold text-red-500">
                {trash.error.message}
              </p>
              <button
                type="button"
                onClick={() => void trash.refetch()}
                className="mt-3 rounded-full border-2 border-[var(--accent)] px-4 py-2 font-extrabold text-[var(--accent)]"
              >
                {tu("tryAgain")}
              </button>
            </div>
          )}
          {trash.data && trash.data.items.length === 0 && (
            <p className="py-10 text-center font-bold text-[var(--dim)]">
              {tu("trashEmpty")}
            </p>
          )}
          <ul className="mt-3 flex flex-col gap-2">
            {(trash.data?.items ?? []).map((item) => (
              <li
                key={item.id}
                className="flex gap-3 rounded-3xl bg-[var(--surface-alt)] p-3"
              >
                {item.mediaUrl && item.mediaType === "photo" ? (
                  <img
                    src={item.mediaUrl}
                    alt={item.giftName ?? tu("trashTitle")}
                    className="h-16 w-16 shrink-0 rounded-2xl object-cover"
                    loading="lazy"
                  />
                ) : item.mediaType === "video" ? (
                  <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-black/70 text-white">
                    <Play size={22} />
                  </span>
                ) : null}
                <span className="min-w-0 flex-1">
                  <span className="block break-words font-bold text-[var(--text)]">
                    {item.body || item.giftName || tu("trashTitle")}
                  </span>
                  <span className="mt-0.5 block text-xs font-semibold text-[var(--dim)]">
                    {tu("trashFromChat", { name: item.contactName ?? "" })}
                    {item.senderName ? ` · ${item.senderName}` : ""}
                  </span>
                  <span className="block text-xs font-semibold text-[var(--dim)]">
                    {tu("trashExpires", { when: when(item.expiresAt) })}
                  </span>
                </span>
              </li>
            ))}
          </ul>
          {trash.data && trash.data.items.length > 0 && (
            <button
              type="button"
              disabled={empty.isPending}
              onClick={() => empty.mutate()}
              className="mt-4 w-full rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
            >
              {tu("trashEmptyNow")}
            </button>
          )}
          {empty.isError && (
            <p className="mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {empty.error.message}
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowLeft,
Check,
Download,
Landmark,
Receipt,
Trash2,
} from "lucide-react";
import { api } from "../api";
import {
formatClock,
formatEur,
type AtmReceipt,
type CurrentUser,
} from "../lib";
import { localeOf } from "../i18n-ui";
import { useSettings } from "../settings";

// ---------------------------------------------------------------------------
// Výpis z bankomatu (the printed ATM statement) and its chat.
//
// After every completed ATM transaction the machine issues this
// statement as paper from its cash-withdrawal slot, and the same statement lands here
// as a message in the user's private "Ediechatt Bankomat" chat —
// like somebody wrote them a message. The user can download/save
// the statement as a text file, or delete it from the chat. The
// founder's flat 0.10 EUR fee for issuing it (10 coins) is shown on
// the paper itself.
// ---------------------------------------------------------------------------

function signedCoins(coins: number): string {
  return `${coins > 0 ? "+" : ""}${coins.toLocaleString()}`;
}

/** The statement itself, as a slip of thermal paper. Every line is
 * one tidy row: the words on the left, a dotted leader, and the
 * value on the right — all lines nicely next to each other in two
 * straight columns, easy to read, nothing scattered. */
export function ReceiptPaper({
  receipt,
  userName,
  compact = false,
}: {
  receipt: AtmReceipt;
  userName: string;
  compact?: boolean;
}) {
  const { tu, lang } = useSettings();
  const when = new Date(receipt.createdAt);
  const dateText = when.toLocaleDateString(localeOf(lang), {
    day: "numeric",
    month: "numeric",
    year: "numeric",
  });
  // One row of the slip: label left, dotted leader, value right.
  const row = (label: string, value: string, strong = false) => (
    <div
      className={`flex items-baseline gap-2 leading-snug ${
        strong ? "font-black" : "font-semibold"
      }`}
    >
      <span className="min-w-0">{label}</span>
      <span
        className="min-w-2 flex-1 -translate-y-[3px] border-b border-dotted border-slate-400"
        aria-hidden
      />
      <span className="shrink-0 text-right tabular-nums">{value}</span>
    </div>
  );
  // Detail lines arrive as "Label: value" — split them into the same
  // two tidy columns; a line without a label stands on its own.
  const detailRow = (line: string, i: number) => {
    const at = line.indexOf(": ");
    if (at > 0 && at <= 42) {
      return (
        <div key={i}>{row(line.slice(0, at), line.slice(at + 2))}</div>
      );
    }
    return (
      <p key={i} className="font-semibold leading-snug">
        {line}
      </p>
    );
  };
  const divider = (
    <div className="my-2.5 border-t border-dashed border-slate-400" aria-hidden />
  );
  return (
    <div
      className={`atm-receipt-paper font-mono text-slate-900 ${
        compact ? "px-4 py-3.5 text-[13px]" : "px-5 py-4 text-sm"
      }`}
      role="article"
      aria-label={`${tu("atmReceiptTitle")} ${receipt.number}`}
    >
      <p className="text-center text-lg font-black leading-tight tracking-wide">
        Ediechatt
      </p>
      <p className="text-center text-[11px] font-bold tracking-[0.22em] text-slate-600">
        {tu("atmMachineSign")}
      </p>
      <p className="mt-2 text-center font-black tracking-wide">
        {tu("atmReceiptTitle")}
      </p>
      {divider}
      <div className="space-y-1.5">
        {row(tu("atmReceiptNumber", { number: "" }).trim(), receipt.number)}
        {row(dateText, formatClock(receipt.createdAt))}
        {row(tu("atmReceiptUser"), userName)}
        {row(tu("atmReceiptTransaction"), receipt.title, true)}
      </div>
      {divider}
      <div className="space-y-1.5">
        {receipt.detail.split("\n").map(detailRow)}
      </div>
      {divider}
      <div className="space-y-1.5">
        {row(
          tu("atmReceiptAmount"),
          `${signedCoins(receipt.coinsDelta)} ${tu("coinsWord")} (${formatEur(receipt.coinsDelta)})`,
          true,
        )}
        {row(
          receipt.kind === "statement"
            ? tu("atmReceiptFee")
            : tu("atmTransactionFee"),
          `−${receipt.feeCoins} ${tu("coinsWord")} (${formatEur(-receipt.feeEurCents)})`,
        )}
        <p className="-mt-0.5 text-right text-[11px] font-semibold text-slate-500">
          {tu("atmReceiptFounder")}
        </p>
        {row(
          tu("atmReceiptBalanceAfter"),
          `${receipt.balanceAfterCoins.toLocaleString()} ${tu("coinsWord")} (${formatEur(receipt.balanceAfterCoins)})`,
          true,
        )}
      </div>
      {divider}
      <p className="text-center text-[11px] font-semibold leading-snug text-slate-500">
        {tu("atmReceiptSimNote")}
      </p>
    </div>
  );
}

/** Downloads the statement as a plain-text file the user can save. */
function downloadReceiptFile(
  receipt: AtmReceipt,
  userName: string,
  tu: ReturnType<typeof useSettings>["tu"],
  lang: string,
) {
  const when = new Date(receipt.createdAt);
  const lines = [
    "Ediechatt — " + tu("atmMachineSign"),
    tu("atmReceiptTitle"),
    "----------------------------------------",
    tu("atmReceiptNumber", { number: receipt.number }),
    when.toLocaleString(localeOf(lang)),
    `${tu("atmReceiptUser")}: ${userName}`,
    `${tu("atmReceiptTransaction")}: ${receipt.title}`,
    "----------------------------------------",
    receipt.detail,
    "----------------------------------------",
    `${tu("atmReceiptAmount")}:`.padEnd(30) +
      `${signedCoins(receipt.coinsDelta)} ${tu("coinsWord")} (${formatEur(receipt.coinsDelta)})`,
    `${receipt.kind === "statement" ? tu("atmReceiptFee") : tu("atmTransactionFee")} (${tu("atmReceiptFounder")}):`.padEnd(30) +
      `−${receipt.feeCoins} ${tu("coinsWord")} (${formatEur(-receipt.feeEurCents)})`,
    `${tu("atmReceiptBalanceAfter")}:`.padEnd(30) +
      `${receipt.balanceAfterCoins.toLocaleString()} ${tu("coinsWord")} (${formatEur(receipt.balanceAfterCoins)})`,
    "----------------------------------------",
    tu("atmReceiptSimNote"),
    "",
  ];
  const blob = new Blob([lines.join("\n")], {
    type: "text/plain;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `ediechatt-vypis-${receipt.number}.txt`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** The private chat the ATM sends its statements into. */
export function AtmReceiptChat({
  token,
  user,
  onBack,
}: {
  token: string;
  user: CurrentUser;
  onBack: () => void;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [confirmDelete, setConfirmDelete] = useState<AtmReceipt | null>(null);
  const [downloadedId, setDownloadedId] = useState<number | null>(null);
  const [error, setError] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);

  const receiptsQuery = useQuery({
    queryKey: ["atm-receipts", token],
    queryFn: () => api.listAtmReceipts({ token, limit: 200 }),
    refetchInterval: 5000,
  });
  const receipts = receiptsQuery.data?.receipts ?? [];

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [receipts.length]);

  const deleteReceipt = useMutation({
    mutationFn: async (receiptId: number) =>
      await api.deleteAtmReceipt({ token, receiptId }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["atm-receipts"] });
      setConfirmDelete(null);
      setError("");
    },
    onError: (e) => setError(e.message),
  });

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
        <span
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[#ffd23f] shadow-sm"
          style={{ background: "linear-gradient(135deg,#16386b,#0f2a52)" }}
          aria-hidden
        >
          <Landmark size={20} />
        </span>
        <div className="min-w-0 flex-1 pl-2">
          <p className="truncate font-extrabold leading-tight text-[var(--text)]">
            {tu("atmReceiptChatName")}
          </p>
          <p className="truncate text-xs font-bold text-[var(--dim)]">
            {tu("atmReceiptChatSub")}
          </p>
        </div>
      </header>

      {error && (
        <p className="mx-4 mt-2 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {error}
        </p>
      )}

      <div ref={scrollRef} className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {receiptsQuery.isPending && (
          <p className="py-12 text-center text-[var(--dim)]">
            {tu("loadingMessages")}
          </p>
        )}
        {receiptsQuery.isError && (
          <div className="py-12 text-center">
            <p className="font-semibold text-red-500">{tu("searchError")}</p>
            <button
              type="button"
              onClick={() => receiptsQuery.refetch()}
              className="mt-3 rounded-full px-5 py-2.5 font-extrabold text-white shadow"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {tu("tryAgain")}
            </button>
          </div>
        )}
        {receiptsQuery.data && receipts.length === 0 && (
          <div className="py-12 text-center">
            <span
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full text-[#ffd23f] shadow"
              style={{ background: "linear-gradient(135deg,#16386b,#0f2a52)" }}
              aria-hidden
            >
              <Receipt size={30} />
            </span>
            <p className="mt-3 font-extrabold text-[var(--text)]">
              {tu("atmReceiptChatName")}
            </p>
            <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
              {tu("atmReceiptChatEmpty")}
            </p>
          </div>
        )}
        <div className="flex flex-col gap-4">
          {receipts.map((r) => (
            <div key={r.id} className="flex items-end gap-2">
              <span
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[#ffd23f]"
                style={{
                  background: "linear-gradient(135deg,#16386b,#0f2a52)",
                }}
                aria-hidden
              >
                <Landmark size={14} />
              </span>
              <div className="min-w-0 max-w-[86%] flex-1 sm:max-w-sm">
                <p className="pl-1 text-[11px] font-bold text-[var(--dim)]">
                  {tu("atmReceiptChatName")} · {formatClock(r.createdAt)}
                </p>
                <div className="mt-1 overflow-hidden rounded-2xl rounded-bl-md shadow-md">
                  <ReceiptPaper receipt={r} userName={user.name} />
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  <button
                    type="button"
                    aria-label={`${tu("atmReceiptDownload")}: ${r.number}`}
                    onClick={() => {
                      downloadReceiptFile(r, user.name, tu, lang);
                      setDownloadedId(r.id);
                    }}
                    className="flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-extrabold text-white shadow-sm"
                    style={{
                      background:
                        "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                    }}
                  >
                    {downloadedId === r.id ? (
                      <Check size={16} />
                    ) : (
                      <Download size={16} />
                    )}
                    {downloadedId === r.id
                      ? tu("atmReceiptDownloading")
                      : tu("atmReceiptDownload")}
                  </button>
                  <button
                    type="button"
                    aria-label={`${tu("atmReceiptDelete")}: ${r.number}`}
                    onClick={() => setConfirmDelete(r)}
                    className="flex items-center gap-1.5 rounded-full border-2 border-red-300 px-3.5 py-1.5 text-sm font-extrabold text-red-500 dark:border-red-800"
                  >
                    <Trash2 size={16} />
                    {tu("atmReceiptDelete")}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="glass px-4 py-3 pb-safe shadow-[0_-2px_12px_rgba(20,24,60,0.06)]">
        <p className="text-center text-sm font-semibold text-[var(--dim)]">
          {tu("atmReceiptChatEmptyPreview")}
        </p>
      </div>

      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label={tu("atmReceiptDeleteQ", { number: confirmDelete.number })}
        >
          {/* Centered, not a bottom sheet: pinned to the bottom, the
              Cancel/Delete buttons sat under the Muse shell's tab
              bar on phones (pb-safe alone does not clear it) and
              could not be tapped — deleting a statement looked
              broken. In the middle of the screen both buttons are
              always reachable. */}
          <div className="w-full max-w-sm rounded-3xl bg-[var(--surface)] p-5 shadow-xl">
            <p className="font-extrabold text-[var(--text)]">
              {tu("atmReceiptDeleteQ", { number: confirmDelete.number })}
            </p>
            <p className="mt-1 text-sm text-[var(--dim)]">
              {tu("atmReceiptDeleteText")}
            </p>
            {error && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="flex-1 rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {tu("cancel")}
              </button>
              <button
                type="button"
                disabled={deleteReceipt.isPending}
                onClick={() => deleteReceipt.mutate(confirmDelete.id)}
                className="flex-1 rounded-full bg-red-500 py-2.5 font-extrabold text-white disabled:opacity-60"
              >
                {tu("delete")}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

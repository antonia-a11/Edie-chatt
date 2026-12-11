import { useState } from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
ArrowRight,
BadgeCheck,
Banknote,
Check,
Clock,
Landmark,
Loader,
MessageSquare,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import { formatClock, formatEur, formatFullDate } from "../lib";
import { localeOf } from "../i18n-ui";
import { useSettings } from "../settings";
import { AgeBadge } from "./Terms";

const FIELDS = actionFields<typeof Actions>();

const MIN_EUR = 5;
const COINS_PER_EUR = 100;

function formatIbanInput(v: string): string {
  const clean = v.replace(/[^A-Za-z0-9]/g, "").toUpperCase().slice(0, 34);
  return clean.replace(/(.{4})/g, "$1 ").trim();
}

type Step = "amount" | "details" | "confirm" | "done";

export function PayoutSection({ token }: { token: string }) {
  const { tu, t, lang } = useSettings();
  const queryClient = useQueryClient();
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState<Step>("amount");
  const [eurInput, setEurInput] = useState("10");
  const [error, setError] = useState("");
  // 18+ confirmation required before a payout can be sent.
  const [adultOk, setAdultOk] = useState(false);

  // Bank form state
  const [holder, setHolder] = useState("");
  const [iban, setIban] = useState("");
  const [bankName, setBankName] = useState("");

  const shop = useQuery({
    queryKey: ["shop", token],
    queryFn: () => api.getShop({ token }),
  });
  const bank = useQuery({
    queryKey: ["bank-details", token],
    queryFn: () => api.getBankDetails({ token }),
  });
  const payouts = useQuery({
    queryKey: ["payouts", token],
    queryFn: () => api.listPayouts({ token, limit: 50 }),
    refetchInterval: 20000,
  });

  const balance = shop.data?.balanceCoins ?? 0;
  const details = bank.data?.details ?? null;
  // Cash-out fees paid by the person cashing out (server-set, via shop).
  const transferFeeCents = shop.data?.fees.payoutTransferFeeEurCents ?? 150;
  const smsFeeCents = shop.data?.fees.payoutSmsFeeEurCents ?? 49;
  const payoutFeeCents = transferFeeCents + smsFeeCents;
  const smsText = shop.data?.fees.payoutSmsText ?? "Váš prevod bol odoslaný.";

  const saveBank = useMutation({
    mutationFn: async () =>
      await api.saveBankDetails({
        token,
        holderName: holder.trim(),
        iban,
        bankName: bankName.trim() || undefined,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["bank-details"] });
      setError("");
      setStep("amount");
    },
    onError: (e) => setError(e.message),
  });

  const requestPayout = useMutation({
    mutationFn: async (coins: number) =>
      await api.requestPayout({ token, coins }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payouts"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setStep("done");
    },
    onError: (e) => {
      setError(e.message);
      setStep("amount");
    },
  });

  const eurValue = Number(eurInput.replace(",", ".")) || 0;
  const coinsNeeded = Math.round(eurValue * COINS_PER_EUR);
  // Coins equal euro cents at this rate, so the net payout is the gross
  // amount minus the transfer + SMS fees.
  const grossCents = coinsNeeded;
  const netCents = Math.max(0, grossCents - payoutFeeCents);

  const openFlow = () => {
    setError("");
    setAdultOk(false);
    setStep(details ? "amount" : "details");
    setOpen(true);
  };

  const submitBank = () => {
    if (!holder.trim()) {
      setError(tu("errHolder"));
      return;
    }
    if (iban.replace(/\s/g, "").length < 15) {
      setError(tu("errIban"));
      return;
    }
    saveBank.mutate();
  };

  const submitAmount = () => {
    if (!details) {
      setStep("details");
      return;
    }
    if (eurValue < MIN_EUR) {
      setError(tu("errMinPayout", { min: MIN_EUR }));
      return;
    }
    if (coinsNeeded > balance) {
      setError(
        tu("errNotEnoughCoins", { need: coinsNeeded, balance }),
      );
      return;
    }
    setError("");
    setStep("confirm");
  };

  return (
    <section aria-label={tu("convertAria")}>
      <h2 className="mt-6 flex items-center gap-2 text-xl font-black text-[var(--text)]">
        <Banknote size={21} /> {tu("convertTitle")}
      </h2>
      <div className="glass mt-3 rounded-3xl p-4 shadow-sm">
        <p className="text-sm text-[var(--dim)]">
          {tu("convertText", {
            min: MIN_EUR,
            transfer: formatEur(transferFeeCents),
            sms: formatEur(smsFeeCents),
            total: formatEur(payoutFeeCents),
          })}
        </p>
        <p className="mt-2 flex items-center gap-2 text-sm font-bold text-[var(--text)]">
          <AgeBadge />
          {tu("payout18Note")}
        </p>
        <p className="mt-2 font-extrabold text-[var(--text)]">
          {tu("youHaveForPayout", {
            amount: formatEur(Math.round(balance)),
            coins: balance,
          })}
        </p>
        {details ? (
          <p className="mt-1 flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
            <Landmark size={15} /> {tu("accountLine", { iban: details.ibanMasked })}
            {details.bankName ? ` · ${details.bankName}` : ""}
          </p>
        ) : (
          <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
            {tu("noBankYet")}
          </p>
        )}
        <button
          type="button"
          onClick={openFlow}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-2.5 font-extrabold text-white"
          style={{
            background: "linear-gradient(135deg,#2B8A3E,#37B24D)",
          }}
        >
          {tu("withdrawBtn")} <ArrowRight size={18} />
        </button>
      </div>

      {/* Payout history with statuses */}
      {payouts.data && payouts.data.payouts.length > 0 && (
        <>
          <h3 className="mt-5 font-extrabold text-[var(--text)]">
            {tu("myPayouts")}
          </h3>
          <ul className="mt-2">
            {payouts.data.payouts.map((p) => (
              <li
                key={p.id}
                className="glass mb-2 flex items-center gap-3 rounded-3xl px-4 py-3 shadow-sm"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-green-600/15 text-green-700 dark:text-green-400">
                  <Landmark size={19} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-bold text-[var(--text)]">
                    {tu("toAccountLine", {
                      amount: formatEur(p.eurCents),
                      last4: p.ibanLast4,
                    })}
                  </span>
                  <span className="block text-xs font-semibold text-[var(--dim)]">
                    {p.coinsAmount.toLocaleString(localeOf(lang))}{" "}
                    {tu("coinsWord")} ·{" "}
                    {formatFullDate(p.createdAt)} · {formatClock(p.createdAt)}
                  </span>
                </span>
                {p.status === "processing" ? (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                    <Loader size={13} className="animate-spin" />
                    {tu("processingWord")}
                  </span>
                ) : (
                  <span className="flex shrink-0 items-center gap-1 rounded-full bg-green-600/15 px-2.5 py-1 text-xs font-extrabold text-green-700 dark:text-green-400">
                    <BadgeCheck size={13} />
                    {tu("paidWord")}
                  </span>
                )}
              </li>
            ))}
          </ul>
        </>
      )}

      {/* Flow sheet, rendered through a portal at the top level of
          the document. It used to be nested deep inside the scrolling
          Gifts tab with a dvh-sized panel and a script that scrolled
          each field into view on focus; in the phone webview that
          combination left the bank fields impossible to tap and type
          into (the keyboard opening fought the focus scroll and the
          nested fixed panel). At the top level the panel is a plain
          fixed full-screen layer, the fields sit at the top in normal
          flow, and the browser's own focus scrolling handles the
          keyboard — no script touches focus or scrolling. On larger
          screens it stays a centred dialog. */}
      {open &&
        createPortal(
          <div
            className="fixed inset-0 z-40 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-label={tu("payoutSheetAria")}
            onClick={() => setOpen(false)}
          >
          <div
            className="flex h-full w-full flex-col bg-[var(--surface)] shadow-xl sm:h-auto sm:max-h-[85vh] sm:max-w-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex flex-none items-center justify-between px-5 pt-5">
              <p className="text-lg font-extrabold text-[var(--text)]">
                {step === "details" && tu("stepDetails")}
                {step === "amount" && tu("stepAmount")}
                {step === "confirm" && tu("stepConfirm")}
                {step === "done" && tu("stepDone")}
              </p>
              <button
                type="button"
                aria-label={tu("closePayoutAria")}
                onClick={() => setOpen(false)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 pb-5 pb-safe">
            {error && step !== "done" && (
              <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                {error}
              </p>
            )}

            {step === "details" && (
              <div className="mt-4 flex flex-col gap-4">
                <div>
                  <label
                    htmlFor="bank-holder"
                    className="text-sm font-bold text-[var(--text)]"
                  >
                    {tu("holderLabel")}
                  </label>
                  <input
                    id="bank-holder"
                    {...FIELDS.saveBankDetails.holderName}
                    value={holder}
                    onChange={(e) => setHolder(e.target.value)}
                    placeholder={tu("holderPh")}
                    autoComplete="name"
                    enterKeyHint="next"
                    className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bank-iban"
                    className="text-sm font-bold text-[var(--text)]"
                  >
                    IBAN
                  </label>
                  <input
                    id="bank-iban"
                    {...FIELDS.saveBankDetails.iban}
                    value={iban}
                    onChange={(e) => setIban(formatIbanInput(e.target.value))}
                    placeholder="SK68 1200 0000 0019 8742 6371"
                    autoComplete="off"
                    autoCapitalize="characters"
                    autoCorrect="off"
                    spellCheck={false}
                    enterKeyHint="next"
                    inputMode="text"
                    className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 font-mono text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bank-name"
                    className="text-sm font-bold text-[var(--text)]"
                  >
                    {tu("bankNameLabel")}
                  </label>
                  <input
                    id="bank-name"
                    {...FIELDS.saveBankDetails.bankName}
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder={tu("bankNamePh")}
                    enterKeyHint="done"
                    className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                  />
                </div>
                <button
                  type="button"
                  disabled={saveBank.isPending}
                  onClick={submitBank}
                  className="mt-1 w-full rounded-full py-3 font-extrabold text-white disabled:opacity-60"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {saveBank.isPending ? tu("savingVerb") : tu("saveAccountBtn")}
                </button>
              </div>
            )}

            {step === "amount" && (
              <div className="mt-4">
                <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--dim)]">
                  <Landmark size={15} /> {tu("payoutToAccount")}{" "}
                  {details?.ibanMasked}
                  <button
                    type="button"
                    onClick={() => {
                      setHolder(details?.holderName ?? "");
                      setBankName(details?.bankName ?? "");
                      setIban("");
                      setError("");
                      setStep("details");
                    }}
                    className="font-extrabold text-[var(--accent)]"
                  >
                    {tu("changeVerb")}
                  </button>
                </p>
                <label
                  htmlFor="payout-eur"
                  className="mt-4 block text-sm font-bold text-[var(--text)]"
                >
                  {tu("amountEurLabel")}
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="payout-eur"
                    type="number"
                    min={MIN_EUR}
                    step="1"
                    value={eurInput}
                    onChange={(e) => setEurInput(e.target.value)}
                    enterKeyHint="done"
                    className="w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 pr-12 text-2xl font-black text-[var(--text)] outline-none focus:border-[var(--accent)]"
                  />
                  <span className="absolute right-4 top-1/2 -translate-y-1/2 text-xl font-black text-[var(--dim)]">
                    €
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {[5, 10, 25, 50].map((v) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setEurInput(String(v))}
                      className="rounded-full bg-[var(--surface-alt)] px-4 py-2 font-extrabold text-[var(--text)]"
                    >
                      {v} €
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() =>
                      setEurInput(String(Math.floor(balance / COINS_PER_EUR)))
                    }
                    className="rounded-full bg-[var(--surface-alt)] px-4 py-2 font-extrabold text-[var(--text)]"
                  >
                    {tu("allWord")}
                  </button>
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
                  {tu("coinsInWalletLine", {
                    coins: coinsNeeded.toLocaleString(localeOf(lang)),
                    balance: balance.toLocaleString(localeOf(lang)),
                  })}
                </p>
                <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
                  {tu("feesNetLine", {
                    fees: formatEur(payoutFeeCents),
                    transfer: formatEur(transferFeeCents),
                    sms: formatEur(smsFeeCents),
                    net: formatEur(netCents),
                  })}
                </p>
                <button
                  type="button"
                  onClick={submitAmount}
                  className="mt-4 w-full rounded-full py-3 font-extrabold text-white"
                  style={{
                    background: "linear-gradient(135deg,#2B8A3E,#37B24D)",
                  }}
                >
                  {tu("continueBtn")}
                </button>
              </div>
            )}

            {step === "confirm" && (
              <div className="mt-4">
                <div className="rounded-3xl bg-[var(--surface-alt)] p-4">
                  <Row label={tu("rowPayoutAmount")} value={formatEur(grossCents)} />
                  <Row
                    label={tu("rowFromCoins")}
                    value={`${coinsNeeded.toLocaleString(localeOf(lang))} ${tu("coinsWord")}`}
                  />
                  <Row
                    label={tu("rowTransferFee")}
                    value={`− ${formatEur(transferFeeCents)}`}
                  />
                  <Row
                    label={tu("rowSmsFee")}
                    value={`− ${formatEur(smsFeeCents)}`}
                  />
                  <Row label={tu("rowNetAmount")} value={formatEur(netCents)} bold />
                  <Row label={tu("rowToAccount")} value={details?.ibanMasked ?? ""} />
                  <Row label={tu("rowHolder")} value={details?.holderName ?? ""} />
                  <Row label={tu("rowMethod")} value={tu("methodValue")} />
                </div>
                <p className="mt-3 flex items-start gap-1.5 text-sm font-semibold text-[var(--dim)]">
                  <Clock size={16} className="mt-0.5 shrink-0" />
                  {tu("confirmNote", {
                    smsText,
                    smsFee: formatEur(smsFeeCents),
                  })}
                </p>
                <label
                  htmlFor="payout-adult-confirm"
                  className="mt-3 flex cursor-pointer items-start gap-3 rounded-2xl bg-[var(--surface-alt)] px-3.5 py-3"
                >
                  <input
                    id="payout-adult-confirm"
                    type="checkbox"
                    checked={adultOk}
                    onChange={(e) => setAdultOk(e.target.checked)}
                    className="mt-0.5 h-5 w-5 shrink-0 accent-red-600"
                  />
                  <span className="text-sm font-bold text-[var(--text)]">
                    {tu("adultConfirmPayout")}
                  </span>
                </label>
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setStep("amount")}
                    className="flex-1 rounded-full border border-[var(--border)] py-3 font-bold text-[var(--text)]"
                  >
                    {tu("back")}
                  </button>
                  <button
                    type="button"
                    disabled={requestPayout.isPending || !adultOk}
                    onClick={() => requestPayout.mutate(coinsNeeded)}
                    className="flex-1 rounded-full py-3 font-extrabold text-white disabled:opacity-60"
                    style={{
                      background: "linear-gradient(135deg,#2B8A3E,#37B24D)",
                    }}
                  >
                    {requestPayout.isPending
                      ? tu("sendingVerb")
                      : tu("confirmWithdraw")}
                  </button>
                </div>
              </div>
            )}

            {step === "done" && (
              <div className="mt-4 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-600/15 text-green-600 dark:text-green-400">
                  <Check size={32} />
                </span>
                <p className="mt-3 text-lg font-extrabold text-[var(--text)]">
                  {tu("doneTitle")}
                </p>
                <p className="mx-auto mt-1 max-w-xs text-sm text-[var(--dim)]">
                  {tu("doneText", {
                    net: formatEur(netCents),
                    iban: details?.ibanMasked ?? "",
                    fees: formatEur(payoutFeeCents),
                  })}
                </p>
                <div className="mx-auto mt-4 flex max-w-xs items-start gap-2 rounded-2xl bg-[var(--surface-alt)] px-3 py-2.5 text-left">
                  <MessageSquare
                    size={17}
                    className="mt-0.5 shrink-0 text-[var(--accent)]"
                  />
                  <p className="text-sm font-semibold text-[var(--dim)]">
                    {tu("smsNoteLabel", { fee: formatEur(smsFeeCents) })}{" "}
                    <span className="font-extrabold text-[var(--text)]">
                      „{smsText}“
                    </span>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="mt-4 w-full rounded-full py-3 font-extrabold text-white"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {t("close")}
                </button>
              </div>
            )}
            </div>
          </div>
          </div>,
          document.body,
        )}
    </section>
  );
}

function Row({
  label,
  value,
  bold = false,
}: {
  label: string;
  value: string;
  bold?: boolean;
}) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-1">
      <span className="text-sm font-semibold text-[var(--dim)]">{label}</span>
      <span
        className={`text-right text-[var(--text)] ${
          bold ? "text-lg font-black" : "font-bold"
        }`}
      >
        {value}
      </span>
    </div>
  );
}

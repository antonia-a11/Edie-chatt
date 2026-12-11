import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Check,
  CreditCard,
  Landmark,
  Smartphone,
  Wallet,
  X,
} from "lucide-react";
import { api } from "../api";
import {
  PAYMENT_METHODS,
  formatEur,
  type PackDef,
  type PaymentMethodId,
} from "../lib";
import {
  packLabelFor,
  paymentMethodHint,
  paymentMethodLabel,
} from "../i18n-ui";
import { useSettings } from "../settings";
import { AgeBadge } from "./Terms";

const METHOD_ICONS: Record<PaymentMethodId, typeof CreditCard> = {
  card: CreditCard,
  transfer: Landmark,
  paypal: Wallet,
  apple_pay: Smartphone,
  google_pay: Smartphone,
};

/**
 * The coin-pack payment sheet, shared by the gift gallery and the
 * in-call gift panel: the buyer picks a payment method — card, bank
 * transfer, PayPal, Apple Pay or Google Pay — and pays through the
 * existing buyCoins action (in the trial run the payment is only
 * simulated in the app, which the sheet states openly). On success
 * the shop and wallet history refresh and onBought fires, so the
 * caller can confirm the credited coins.
 */
export function BuyCoinsSheet({
  token,
  pack,
  onClose,
  onBought,
  initialMethod,
}: {
  token: string;
  pack: PackDef;
  onClose: () => void;
  onBought: (pack: PackDef) => void;
  /** Payment method preselected when the sheet opens — set when the
   *  buyer already picked the method at the gift itself. */
  initialMethod?: PaymentMethodId;
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [method, setMethod] = useState<PaymentMethodId>(
    initialMethod ?? "card",
  );
  const [cardNumber, setCardNumber] = useState("");
  const [cardExpiry, setCardExpiry] = useState("");
  const [cardCvc, setCardCvc] = useState("");
  const [cardName, setCardName] = useState("");
  const [payError, setPayError] = useState("");

  const buy = useMutation({
    mutationFn: async (args: { pack: PackDef; method: PaymentMethodId }) =>
      await api.buyCoins({
        token,
        packId: args.pack.id,
        paymentMethod: args.method,
      }),
    onSuccess: (_res, args) => {
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      onBought(args.pack);
    },
    onError: (e) => setPayError(e.message),
  });

  const submitPayment = () => {
    if (method === "card") {
      const digits = cardNumber.replace(/\D/g, "");
      if (digits.length < 15 || digits.length > 19) {
        setPayError(tu("cardErrNumber"));
        return;
      }
      const m = cardExpiry.match(/^(\d{2})\/(\d{2})$/);
      if (!m) {
        setPayError(tu("cardErrExpiry"));
        return;
      }
      const month = Number(m[1]);
      const year = 2000 + Number(m[2]);
      const now = new Date();
      if (
        month < 1 ||
        month > 12 ||
        year < now.getFullYear() ||
        (year === now.getFullYear() && month < now.getMonth() + 1)
      ) {
        setPayError(tu("cardErrExpired"));
        return;
      }
      if (!/^\d{3,4}$/.test(cardCvc)) {
        setPayError(tu("cardErrCvc"));
        return;
      }
      if (!cardName.trim()) {
        setPayError(tu("cardErrName"));
        return;
      }
    }
    setPayError("");
    buy.mutate({ pack, method });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
      role="dialog"
      aria-modal="true"
      aria-label={tu("paymentForCoins")}
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe text-[var(--text)] shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between">
          <div>
            <p className="text-lg font-black text-[var(--text)]">
              {tu("packLine", {
                coins: pack.coins,
                price: formatEur(pack.eurCents),
              })}
            </p>
            <p className="text-sm font-semibold text-[var(--dim)]">
              {tu("packSub", {
                label: packLabelFor(lang, pack.id, pack.label),
              })}
            </p>
          </div>
          <button
            type="button"
            aria-label={tu("closePayment")}
            onClick={onClose}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
          >
            <X size={20} />
          </button>
        </div>

        <div
          className="mt-4 flex flex-col gap-2"
          role="radiogroup"
          aria-label={tu("paymentMethodAria")}
        >
          {PAYMENT_METHODS.map((pm) => {
            const MIcon = METHOD_ICONS[pm.id];
            const active = method === pm.id;
            return (
              <button
                key={pm.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMethod(pm.id)}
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

        {method === "card" && (
          <div className="mt-4 flex flex-col gap-3">
            <div>
              <label
                htmlFor="buy-card-number"
                className="text-sm font-bold text-[var(--text)]"
              >
                {tu("cardNumberLabel")}
              </label>
              <input
                id="buy-card-number"
                value={cardNumber}
                onChange={(e) =>
                  setCardNumber(
                    e.target.value
                      .replace(/\D/g, "")
                      .slice(0, 19)
                      .replace(/(.{4})/g, "$1 ")
                      .trim(),
                  )
                }
                placeholder="1234 5678 9012 3456"
                inputMode="numeric"
                autoComplete="cc-number"
                className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="buy-card-expiry"
                  className="text-sm font-bold text-[var(--text)]"
                >
                  {tu("cardExpiryLabel")}
                </label>
                <input
                  id="buy-card-expiry"
                  value={cardExpiry}
                  onChange={(e) => {
                    const d = e.target.value.replace(/\D/g, "").slice(0, 4);
                    setCardExpiry(
                      d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d,
                    );
                  }}
                  placeholder="MM/RR"
                  inputMode="numeric"
                  autoComplete="cc-exp"
                  className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                />
              </div>
              <div>
                <label
                  htmlFor="buy-card-cvc"
                  className="text-sm font-bold text-[var(--text)]"
                >
                  CVC
                </label>
                <input
                  id="buy-card-cvc"
                  value={cardCvc}
                  onChange={(e) =>
                    setCardCvc(e.target.value.replace(/\D/g, "").slice(0, 4))
                  }
                  placeholder="123"
                  inputMode="numeric"
                  autoComplete="cc-csc"
                  className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
                />
              </div>
            </div>
            <div>
              <label
                htmlFor="buy-card-name"
                className="text-sm font-bold text-[var(--text)]"
              >
                {tu("cardNameLabel")}
              </label>
              <input
                id="buy-card-name"
                value={cardName}
                onChange={(e) => setCardName(e.target.value)}
                placeholder={tu("cardNamePh")}
                autoComplete="cc-name"
                className="mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]"
              />
            </div>
            <p className="text-xs font-semibold text-[var(--dim)]">
              {tu("cardSimNote")}
            </p>
          </div>
        )}
        {method === "transfer" && (
          <p className="mt-4 rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--dim)]">
            {tu("transferSimNote")}
          </p>
        )}
        {method === "paypal" && (
          <p className="mt-4 rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--dim)]">
            {tu("paypalSimNote")}
          </p>
        )}
        {(method === "apple_pay" || method === "google_pay") && (
          <p className="mt-4 rounded-2xl bg-[var(--surface-alt)] px-4 py-3 text-sm font-semibold text-[var(--dim)]">
            {tu("walletPaySimNote")}
          </p>
        )}

        {payError && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {payError}
          </p>
        )}
        {buy.error && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {buy.error.message}
          </p>
        )}
        <p className="mt-3 flex items-center gap-2 text-xs font-bold text-[var(--dim)]">
          <AgeBadge />
          {tu("pay18Note")}
        </p>
        <button
          type="button"
          disabled={buy.isPending}
          onClick={submitPayment}
          className="mt-4 w-full rounded-full py-3 text-lg font-black text-white disabled:opacity-60"
          style={{
            background:
              "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          {buy.isPending
            ? tu("processingPayment")
            : tu("payBtn", { price: formatEur(pack.eurCents) })}
        </button>
      </div>
    </div>
  );
}

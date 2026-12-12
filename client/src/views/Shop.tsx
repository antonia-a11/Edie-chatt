import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
BadgeCheck,
Building2,
Check,
Coins,
Dumbbell,
HandCoins,
Home,
Loader,
Package,
Plus,
Shirt,
ShoppingBag,
Store,
Trash2,
Truck,
Tv,
Wallet,
X,
} from "lucide-react";
import { actionFields } from "../fields";
import type { Actions } from "../../../server/src/actions";
import { api } from "../api";
import { materializePickedFile } from "../pickedFile";
import { COUNTRIES } from "../i18n";
import {
formatClock,
formatEur,
formatFullDate,
getUiLang,
type ShopCurrency,
type ShopPartner,
type ShopProduct,
} from "../lib";
import { categoryLabel, localeOf } from "../i18n-ui";
import { useSettings } from "../settings";
import { AgeBadge } from "./Terms";
import { AtmBuyButton } from "./Atm";

const FIELDS = actionFields<typeof Actions>();

const MIN_CONVERT_COINS = 100;

// Localized name of a currency (ISO code) in the current UI language.
function currencyName(code: string): string {
  try {
    return (
      new Intl.DisplayNames(localeOf(getUiLang()), { type: "currency" }).of(
        code,
      ) ?? code
    );
  } catch {
    return code;
  }
}

// Localized name of a country (ISO code) in the current UI language.
function countryName(code: string, fallback: string): string {
  try {
    return (
      new Intl.DisplayNames(localeOf(getUiLang()), { type: "region" }).of(
        code,
      ) ?? fallback
    );
  } catch {
    return fallback;
  }
}

function CategoryIcon({ category, size = 30 }: { category: string; size?: number }) {
  switch (category) {
    case "elektronika":
      return <Tv size={size} />;
    case "oblecenie":
      return <Shirt size={size} />;
    case "domacnost":
      return <Home size={size} />;
    case "sport":
      return <Dumbbell size={size} />;
    default:
      return <Package size={size} />;
  }
}

/** Formats minor units of a currency in the current UI locale, e.g. 850 GBP -> "£8.50". */
export function formatMoney(amountMinor: number, def: ShopCurrency): string {
  const value = amountMinor / 10 ** def.exponent;
  const loc = localeOf(getUiLang());
  try {
    return new Intl.NumberFormat(loc, {
      style: "currency",
      currency: def.code,
      minimumFractionDigits: def.exponent,
      maximumFractionDigits: def.exponent,
    }).format(value);
  } catch {
    return `${value.toLocaleString(loc)} ${def.code}`;
  }
}

/** The price of a product in a currency's minor units at the in-app rate. */
function priceInCurrency(priceEurCents: number, def: ShopCurrency): number {
  return Math.round((priceEurCents / 100) * def.ratePerEur * 10 ** def.exponent);
}

/** Downscales a picked product photo to at most 1024 px JPEG. */
async function prepareProductImage(
  file: File,
): Promise<{ dataBase64: string; mimeType: "image/jpeg" }> {
  // Copy the gallery pick into memory before anything else: on
  // Android its permission grant can be revoked (see pickedFile.ts).
  const safeFile = await materializePickedFile(file);
  const url = URL.createObjectURL(safeFile);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("bad image"));
      el.src = url;
    });
    const max = 1024;
    const scale = Math.min(
      1,
      max / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const c2d = canvas.getContext("2d");
    if (!c2d) throw new Error("no canvas");
    c2d.drawImage(img, 0, 0, canvas.width, canvas.height);
    const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
    return { dataBase64: dataUrl.split(",")[1] ?? "", mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(url);
  }
}

interface BuyTarget {
  partner: ShopPartner;
  product: ShopProduct;
}

export function ShopView({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const { detected, tu, t, lang } = useSettings();
  const [countryCode, setCountryCode] = useState<string>(
    () => detected.countryDef?.code ?? "SK",
  );
  const [coinsInput, setCoinsInput] = useState("1000");
  const [convertError, setConvertError] = useState("");
  const [convertDone, setConvertDone] = useState("");
  const [buyTarget, setBuyTarget] = useState<BuyTarget | null>(null);
  const [orderError, setOrderError] = useState("");
  const [orderDone, setOrderDone] = useState(false);

  const market = useQuery({
    queryKey: ["marketplace", token],
    queryFn: () => api.getMarketplace({ token }),
  });
  const data = market.data;

  const currencyDef = useMemo<ShopCurrency | null>(() => {
    if (!data) return null;
    return (
      data.currencies.find((c) => c.countries.includes(countryCode)) ??
      data.currencies[0] ??
      null
    );
  }, [data, countryCode]);

  const balanceOf = (code: string): number =>
    data?.balances.find((b) => b.currency === code)?.amountMinor ?? 0;

  const coinsValue = Math.max(
    0,
    Math.floor(Number(coinsInput.replace(",", ".")) || 0),
  );
  const convertedPreview =
    currencyDef != null ? priceInCurrency(coinsValue, currencyDef) : 0;

  const convert = useMutation({
    mutationFn: async () => {
      if (!currencyDef) throw new Error(tu("sErrPickCountry"));
      return await api.convertCoinsForShopping({
        token,
        currency: currencyDef.code,
        coins: coinsValue,
      });
    },
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["marketplace"] });
      queryClient.invalidateQueries({ queryKey: ["shop"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      setConvertError("");
      setConvertDone(
        tu("sConvertDone", {
          coins: coinsValue.toLocaleString(localeOf(lang)),
          amount: currencyDef ? formatMoney(res.convertedMinor, currencyDef) : "",
        }),
      );
    },
    onError: (e) => {
      setConvertDone("");
      setConvertError(e.message);
    },
  });

  const submitConvert = () => {
    setConvertDone("");
    if (coinsValue < MIN_CONVERT_COINS) {
      setConvertError(tu("sErrMinConvert", { min: MIN_CONVERT_COINS }));
      return;
    }
    if (data && coinsValue > data.coinBalance) {
      setConvertError(
        tu("sErrNotEnough", { want: coinsValue, have: data.coinBalance }),
      );
      return;
    }
    setConvertError("");
    convert.mutate();
  };

  const placeOrder = useMutation({
    mutationFn: async (target: BuyTarget) => {
      if (!currencyDef) throw new Error(tu("sErrPickCountry"));
      return await api.placeShopOrder({
        token,
        productId: target.product.id,
        currency: currencyDef.code,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["marketplace"] });
      queryClient.invalidateQueries({ queryKey: ["transactions"] });
      queryClient.invalidateQueries({ queryKey: ["owner-revenue"] });
      setOrderError("");
      setOrderDone(true);
    },
    onError: (e) => setOrderError(e.message),
  });

  const confirmDelivery = useMutation({
    mutationFn: async (orderId: number) =>
      await api.confirmShopDelivery({ token, orderId }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["marketplace"] }),
    onError: (e) => setOrderError(e.message),
  });

  const openBuy = (partner: ShopPartner, product: ShopProduct) => {
    setOrderError("");
    setOrderDone(false);
    setBuyTarget({ partner, product });
  };

  if (market.isPending) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
        <p className="font-bold text-[var(--dim)]">{tu("sLoading")}</p>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="mx-auto w-full max-w-2xl px-4 py-10 text-center">
        <p className="font-bold text-[var(--text)]">{tu("sLoadError")}</p>
        <button
          type="button"
          onClick={() => market.refetch()}
          className="mt-3 rounded-full px-6 py-2.5 font-extrabold text-white"
          style={{
            background: "linear-gradient(135deg,var(--accent),var(--accent-deep))",
          }}
        >
          {tu("tryAgain")}
        </button>
      </div>
    );
  }

  const buyPriceMinor =
    buyTarget && currencyDef
      ? priceInCurrency(buyTarget.product.priceEurCents, currencyDef)
      : 0;
  const buyBalance = currencyDef ? balanceOf(currencyDef.code) : 0;
  const buyEnough = buyBalance >= buyPriceMinor;
  const buyCommission = buyTarget
    ? Math.round(
        (buyTarget.product.priceEurCents * buyTarget.partner.commissionPercent) /
          100,
      )
    : 0;

  return (
    <div className="mx-auto w-full max-w-2xl px-3 pb-3 pt-2">
      <h1 className="flex items-center gap-2 text-[22px] font-black leading-tight text-[var(--text)]">
        <Store size={24} /> {t("shop")}
      </h1>
      <p className="mt-0.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
        {tu("sIntro")}
      </p>

      {/* Convert coins */}
      <h2 className="mt-3 flex items-center gap-2 text-lg font-black text-[var(--text)]">
        <Coins size={21} /> {tu("sConvertTitle")}
      </h2>
      <div className="glass lux-tile mt-2 rounded-3xl px-3.5 py-3">
        <p className="text-sm font-semibold text-[var(--dim)]">
          {tu("sWalletA")}
          <strong className="text-[var(--text)]">
            {data.coinBalance.toLocaleString(localeOf(lang))}
          </strong>
          {tu("sWalletB", { eur: formatEur(data.coinBalance) })}
        </p>
        <label
          htmlFor="shop-country"
          className="mt-2.5 block text-sm font-bold text-[var(--text)]"
        >
          {tu("sCountryLabel")}
        </label>
        <select
          id="shop-country"
          value={countryCode}
          onChange={(e) => setCountryCode(e.target.value)}
          className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2.5 text-base font-semibold text-[var(--text)] outline-none focus:border-[var(--accent)]"
        >
          {COUNTRIES.map((c) => (
            <option key={c.code} value={c.code}>
              {countryName(c.code, c.nameSk)}
            </option>
          ))}
        </select>
        {currencyDef && (
          <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
            {tu("sCurrencyLine", {
              name: currencyName(currencyDef.code),
              code: currencyDef.code,
              rate: currencyDef.ratePerEur.toLocaleString(localeOf(lang), {
                maximumFractionDigits: 4,
              }),
            })}
          </p>
        )}
        <label
          htmlFor="shop-coins"
          className="mt-2.5 block text-sm font-bold text-[var(--text)]"
        >
          {tu("sCoinsAsk")}
        </label>
        <input
          id="shop-coins"
          {...FIELDS.convertCoinsForShopping.coins}
          type="number"
          value={coinsInput}
          onChange={(e) => setCoinsInput(e.target.value)}
          className="mt-1 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-2 text-xl font-black text-[var(--text)] outline-none focus:border-[var(--accent)]"
        />
        <div className="mt-3 flex flex-wrap gap-2">
          {[500, 1000, 2500, 5000].map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setCoinsInput(String(v))}
              className="rounded-full bg-[var(--surface-alt)] px-4 py-2 font-extrabold text-[var(--text)]"
            >
              {v.toLocaleString(localeOf(lang))}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCoinsInput(String(data.coinBalance))}
            className="rounded-full bg-[var(--surface-alt)] px-4 py-2 font-extrabold text-[var(--text)]"
          >
            {tu("sAll")}
          </button>
        </div>
        {currencyDef && (
          <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
            {tu("sYouGetA")}
            <strong className="text-[var(--text)]">
              {formatMoney(convertedPreview, currencyDef)}
            </strong>
            {tu("sYouGetB")}
          </p>
        )}
        {convertError && (
          <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
            {convertError}
          </p>
        )}
        {convertDone && (
          <p className="mt-3 rounded-2xl bg-green-600/10 px-3 py-2 text-sm font-semibold text-green-700 dark:text-green-400">
            {convertDone}
          </p>
        )}
        <p className="mt-2.5 text-sm font-semibold text-[var(--dim)]">
          {tu("atmPayFirstText")}
        </p>
        <div className="mt-2.5">
          <AtmBuyButton />
        </div>
        <button
          type="button"
          disabled={convert.isPending}
          onClick={submitConvert}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-full py-2.5 font-extrabold text-white disabled:opacity-60"
          style={{ background: "linear-gradient(135deg,#2B8A3E,#37B24D)" }}
        >
          {convert.isPending ? (
            <>
              <Loader size={18} className="animate-spin" /> {tu("sConverting")}
            </>
          ) : (
            tu("sConvertBtn")
          )}
        </button>

        {/* Shopping balances */}
        {data.balances.length > 0 && (
          <div className="mt-4 border-t border-[var(--border)] pt-3">
            <p className="flex items-center gap-1.5 text-sm font-extrabold text-[var(--text)]">
              <Wallet size={16} /> {tu("sMyBalance")}
            </p>
            <ul className="mt-2 flex flex-col gap-1.5">
              {data.balances.map((b) => {
                const def = data.currencies.find(
                  (c) => c.code === b.currency,
                );
                return (
                  <li
                    key={b.currency}
                    className="flex items-baseline justify-between text-sm"
                  >
                    <span className="font-semibold text-[var(--dim)]">
                      {currencyName(b.currency)} ({b.currency})
                    </span>
                    <span className="font-black text-[var(--text)]">
                      {def ? formatMoney(b.amountMinor, def) : b.amountMinor}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* How it works */}
      <div className="glass lux-tile mt-2.5 rounded-3xl px-3.5 py-3">
        <h2 className="font-extrabold text-[var(--text)]">{tu("sHowTitle")}</h2>
        <ol className="mt-1.5 flex flex-col gap-1.5 text-[13px] font-semibold leading-snug text-[var(--dim)]">
          <li className="flex gap-2">
            <HandCoins size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
            <span>
              <strong className="text-[var(--text)]">{tu("sHow1Bold")}</strong>{" "}
              {tu("sHow1")}
            </span>
          </li>
          <li className="flex gap-2">
            <ShoppingBag size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
            <span>
              <strong className="text-[var(--text)]">{tu("sHow2Bold")}</strong>{" "}
              {tu("sHow2")}
            </span>
          </li>
          <li className="flex gap-2">
            <Truck size={18} className="mt-0.5 shrink-0 text-[var(--accent)]" />
            <span>
              <strong className="text-[var(--text)]">{tu("sHow3Bold")}</strong>{" "}
              {tu("sHow3")}
            </span>
          </li>
        </ol>
        <p className="mt-3 rounded-2xl bg-amber-500/10 px-3 py-2 text-sm font-semibold text-[var(--dim)]">
          {tu("sSimNoteA")}
          <strong className="text-[var(--text)]">{tu("sSimNoteBold")}</strong>
          {tu("sSimNoteB")}
        </p>
        <p className="mt-2 flex items-center gap-2 text-sm font-bold text-[var(--text)]">
          <AgeBadge /> {tu("sAdultNote")}
        </p>
      </div>

      {/* Partners + products */}
      <h2 className="mt-6 flex items-center gap-2 text-xl font-black text-[var(--text)]">
        <Building2 size={21} /> {tu("sPartnersTitle")}
      </h2>
      {currencyDef && (
        <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
          {tu("sPricesNote", { code: currencyDef.code })}
        </p>
      )}
      {data.partners.length === 0 && (
        <div className="glass mt-3 rounded-3xl p-5 text-center shadow-sm">
          <Store size={30} className="mx-auto text-[var(--dim)]" />
          <p className="mt-2 font-extrabold text-[var(--text)]">
            {tu("sNoPartnersTitle")}
          </p>
          <p className="mx-auto mt-1 max-w-sm text-sm font-semibold text-[var(--dim)]">
            {tu("sNoPartnersText")}
          </p>
        </div>
      )}
      {data.partners.map((partner) => (
        <section key={partner.id} aria-label={partner.name} className="mt-5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-lg font-black text-[var(--text)]">
              {partner.name}
            </h3>
            <span className="rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-extrabold text-[var(--dim)]">
              {partner.country}
            </span>
            <span className="rounded-full bg-violet-600/15 px-2.5 py-1 text-xs font-extrabold text-violet-700 dark:text-violet-300">
              {tu("sCommissionBadge", { pct: partner.commissionPercent })}
            </span>
          </div>
          {partner.products.length === 0 ? (
            <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
              {tu("sNoProducts")}
            </p>
          ) : (
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {partner.products.map((product) => (
                <article
                  key={product.id}
                  className="glass flex flex-col overflow-hidden rounded-3xl shadow-sm"
                >
                  {product.imageUrl ? (
                    <img
                      src={product.imageUrl}
                      alt={product.name}
                      className="h-28 w-full object-cover"
                    />
                  ) : (
                    <span className="flex h-28 w-full items-center justify-center bg-[var(--surface-alt)] text-[var(--accent)]">
                      <CategoryIcon category={product.category} size={38} />
                    </span>
                  )}
                  <div className="flex flex-1 flex-col p-3">
                    <p className="text-[11px] font-extrabold uppercase tracking-wide text-[var(--dim)]">
                      {categoryLabel(lang, product.category)}
                    </p>
                    <h4 className="mt-0.5 font-extrabold leading-tight text-[var(--text)]">
                      {product.name}
                    </h4>
                    {product.description && (
                      <p className="mt-1 line-clamp-3 text-xs font-semibold text-[var(--dim)]">
                        {product.description}
                      </p>
                    )}
                    <p className="mt-auto pt-2 font-black text-[var(--text)]">
                      {formatEur(product.priceEurCents)}
                      {currencyDef && currencyDef.code !== "EUR" && (
                        <span className="block text-xs font-extrabold text-[var(--dim)]">
                          ≈{" "}
                          {formatMoney(
                            priceInCurrency(product.priceEurCents, currencyDef),
                            currencyDef,
                          )}
                        </span>
                      )}
                    </p>
                    <button
                      type="button"
                      onClick={() => openBuy(partner, product)}
                      className="mt-2 flex w-full items-center justify-center gap-1.5 rounded-full py-2 font-extrabold text-white"
                      style={{
                        background:
                          "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                      }}
                    >
                      <ShoppingBag size={16} /> {tu("sBuyBtn")}
                    </button>
                    {data.isFounder && (
                      <DeleteProductButton token={token} product={product} />
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ))}

      {/* My orders */}
      {data.orders.length > 0 && (
        <>
          <h2 className="mt-6 flex items-center gap-2 text-xl font-black text-[var(--text)]">
            <Truck size={21} /> {tu("sMyOrders")}
          </h2>
          {orderError && (
            <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
              {orderError}
            </p>
          )}
          <ul className="mt-3">
            {data.orders.map((o) => {
              const def = data.currencies.find((c) => c.code === o.currency);
              return (
                <li
                  key={o.id}
                  className="glass mb-2 flex items-center gap-3 rounded-3xl px-4 py-3 shadow-sm"
                >
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[var(--accent)]/15 text-[var(--accent)]">
                    <Package size={19} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-bold text-[var(--text)]">
                      {o.productName}
                    </span>
                    <span className="block text-xs font-semibold text-[var(--dim)]">
                      {tu("sOrderLine", {
                        partner: o.partnerName,
                        date: formatFullDate(o.createdAt),
                        time: formatClock(o.createdAt),
                        amount: def
                          ? formatMoney(o.amountMinor, def)
                          : o.amountMinor,
                        eur: formatEur(o.priceEurCents),
                      })}
                    </span>
                    {o.status === "paid" && (
                      <button
                        type="button"
                        disabled={confirmDelivery.isPending}
                        onClick={() => confirmDelivery.mutate(o.id)}
                        className="mt-1.5 rounded-full bg-green-600/15 px-3 py-1.5 text-xs font-extrabold text-green-700 disabled:opacity-60 dark:text-green-400"
                      >
                        {tu("sConfirmDelivery")}
                      </button>
                    )}
                  </span>
                  {o.status === "paid" ? (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-1 text-xs font-extrabold text-amber-600 dark:text-amber-400">
                      <Truck size={13} /> {tu("sStatusPaidFirm")}
                    </span>
                  ) : (
                    <span className="flex shrink-0 items-center gap-1 rounded-full bg-green-600/15 px-2.5 py-1 text-xs font-extrabold text-green-700 dark:text-green-400">
                      <BadgeCheck size={13} /> {tu("sStatusDelivered")}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* Founder administration */}
      {data.isFounder && (
        <FounderAdmin token={token} partners={data.partners} />
      )}

      {/* Buy sheet */}
      {buyTarget && currencyDef && (
        <div
          className="fixed inset-0 z-40 flex items-end justify-center bg-black/50"
          role="dialog"
          aria-modal="true"
          aria-label={tu("sBuySheetAria")}
          onClick={() => setBuyTarget(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-2xl overflow-y-auto rounded-t-3xl bg-[var(--surface)] p-5 pb-safe shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-lg font-extrabold text-[var(--text)]">
                {orderDone ? tu("sOrderPaidTitle") : tu("sBuyConfirmTitle")}
              </p>
              <button
                type="button"
                aria-label={tu("sCloseBuyAria")}
                onClick={() => setBuyTarget(null)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--text)]"
              >
                <X size={20} />
              </button>
            </div>

            {orderDone ? (
              <div className="mt-4 text-center">
                <span className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-600/15 text-green-600 dark:text-green-400">
                  <Check size={32} />
                </span>
                <p className="mt-3 text-lg font-extrabold text-[var(--text)]">
                  {tu("sOrderDoneTitle")}
                </p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-[var(--dim)]">
                  {tu("sOrderDoneText", {
                    amount: formatMoney(buyPriceMinor, currencyDef),
                    firm: buyTarget.partner.name,
                  })}
                </p>
                <button
                  type="button"
                  onClick={() => setBuyTarget(null)}
                  className="mt-4 w-full rounded-full py-3 font-extrabold text-white"
                  style={{
                    background:
                      "linear-gradient(135deg,var(--accent),var(--accent-deep))",
                  }}
                >
                  {t("close")}
                </button>
              </div>
            ) : (
              <div className="mt-4">
                <div className="rounded-3xl bg-[var(--surface-alt)] p-4">
                  <Row label={tu("sRowProduct")} value={buyTarget.product.name} />
                  <Row label={tu("sRowFirm")} value={buyTarget.partner.name} />
                  <Row
                    label={tu("sRowPrice")}
                    value={formatEur(buyTarget.product.priceEurCents)}
                  />
                  <Row
                    label={tu("sRowPayFrom", { code: currencyDef.code })}
                    value={formatMoney(buyPriceMinor, currencyDef)}
                    bold
                  />
                  <Row
                    label={tu("sRowBalanceAfter")}
                    value={
                      buyEnough
                        ? formatMoney(buyBalance - buyPriceMinor, currencyDef)
                        : formatMoney(buyBalance, currencyDef)
                    }
                  />
                  <Row
                    label={tu("sRowFirmGets")}
                    value={formatEur(
                      buyTarget.product.priceEurCents - buyCommission,
                    )}
                  />
                  <Row
                    label={tu("sRowFounderKeeps", {
                      pct: buyTarget.partner.commissionPercent,
                    })}
                    value={formatEur(buyCommission)}
                  />
                </div>
                <p className="mt-3 text-sm font-semibold text-[var(--dim)]">
                  {tu("sBuyNote", { firm: buyTarget.partner.name })}
                </p>
                {orderError && (
                  <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
                    {orderError}
                  </p>
                )}
                {!buyEnough && (
                  <p className="mt-3 rounded-2xl bg-amber-500/10 px-3 py-2 text-sm font-semibold text-[var(--dim)]">
                    {tu("sNotEnoughNote", {
                      balance: formatMoney(buyBalance, currencyDef),
                      need: formatMoney(buyPriceMinor, currencyDef),
                    })}
                  </p>
                )}
                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => setBuyTarget(null)}
                    className="flex-1 rounded-full border border-[var(--border)] py-3 font-bold text-[var(--text)]"
                  >
                    {tu("cancel")}
                  </button>
                  <button
                    type="button"
                    disabled={placeOrder.isPending || !buyEnough}
                    onClick={() => placeOrder.mutate(buyTarget)}
                    className="flex-1 rounded-full py-3 font-extrabold text-white disabled:opacity-60"
                    style={{
                      background: "linear-gradient(135deg,#2B8A3E,#37B24D)",
                    }}
                  >
                    {placeOrder.isPending ? tu("sPayingBtn") : tu("sPayFirmBtn")}
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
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

function DeleteProductButton({
  token,
  product,
}: {
  token: string;
  product: ShopProduct;
}) {
  const { tu } = useSettings();
  const queryClient = useQueryClient();
  const [confirming, setConfirming] = useState(false);
  const del = useMutation({
    mutationFn: async () =>
      await api.deleteShopProduct({ token, productId: product.id }),
    onSuccess: () =>
      queryClient.invalidateQueries({ queryKey: ["marketplace"] }),
  });
  if (!confirming) {
    return (
      <button
        type="button"
        onClick={() => setConfirming(true)}
        className="mt-2 flex w-full items-center justify-center gap-1 rounded-full py-1.5 text-xs font-extrabold text-red-500"
      >
        <Trash2 size={13} /> {tu("sDeleteProduct")}
      </button>
    );
  }
  return (
    <button
      type="button"
      disabled={del.isPending}
      onClick={() => del.mutate()}
      className="mt-2 w-full rounded-full bg-red-500 py-1.5 text-xs font-extrabold text-white disabled:opacity-60"
    >
      {del.isPending ? tu("sDeleting") : tu("sReallyDelete")}
    </button>
  );
}

/** Founder-only administration: partner companies and their products. */
function FounderAdmin({
  token,
  partners,
}: {
  token: string;
  partners: ShopPartner[];
}) {
  const { tu, lang } = useSettings();
  const queryClient = useQueryClient();
  const [partnerName, setPartnerName] = useState("");
  const [partnerCountry, setPartnerCountry] = useState("Slovensko");
  const [commission, setCommission] = useState("10");
  const [adminError, setAdminError] = useState("");
  const [confirmDeletePartner, setConfirmDeletePartner] = useState<
    number | null
  >(null);

  const [productPartnerId, setProductPartnerId] = useState<number>(0);
  const [productName, setProductName] = useState("");
  const [productDesc, setProductDesc] = useState("");
  const [productCategory, setProductCategory] = useState("elektronika");
  const [productPrice, setProductPrice] = useState("");
  const [productImage, setProductImage] = useState<{
    dataBase64: string;
    mimeType: "image/jpeg";
  } | null>(null);
  const [imageError, setImageError] = useState("");
  const imageInputRef = useRef<HTMLInputElement>(null);

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["marketplace"] });

  const addPartner = useMutation({
    mutationFn: async () =>
      await api.addShopPartner({
        token,
        name: partnerName.trim(),
        country: partnerCountry,
        commissionPercent: Math.floor(Number(commission) || 0),
      }),
    onSuccess: () => {
      invalidate();
      setPartnerName("");
      setAdminError("");
    },
    onError: (e) => setAdminError(e.message),
  });

  const deletePartner = useMutation({
    mutationFn: async (partnerId: number) =>
      await api.deleteShopPartner({ token, partnerId }),
    onSuccess: () => {
      invalidate();
      setConfirmDeletePartner(null);
    },
    onError: (e) => setAdminError(e.message),
  });

  const addProduct = useMutation({
    mutationFn: async () =>
      await api.addShopProduct({
        token,
        partnerId: productPartnerId,
        name: productName.trim(),
        description: productDesc.trim() || undefined,
        category: productCategory as
          | "elektronika"
          | "oblecenie"
          | "domacnost"
          | "sport"
          | "ine",
        priceEurCents: Math.round(
          (Number(productPrice.replace(",", ".")) || 0) * 100,
        ),
        image: productImage ?? undefined,
      }),
    onSuccess: () => {
      invalidate();
      setProductName("");
      setProductDesc("");
      setProductPrice("");
      setProductImage(null);
      setAdminError("");
    },
    onError: (e) => setAdminError(e.message),
  });

  const submitPartner = () => {
    if (!partnerName.trim()) {
      setAdminError(tu("sErrPartnerName"));
      return;
    }
    const pct = Math.floor(Number(commission) || 0);
    if (pct < 0 || pct > 90) {
      setAdminError(tu("sErrCommissionRange"));
      return;
    }
    setAdminError("");
    addPartner.mutate();
  };

  const submitProduct = () => {
    if (!productPartnerId) {
      setAdminError(tu("sErrPickPartnerFirst"));
      return;
    }
    if (!productName.trim()) {
      setAdminError(tu("sErrProductName"));
      return;
    }
    const eur = Number(productPrice.replace(",", ".")) || 0;
    if (eur <= 0) {
      setAdminError(tu("sErrProductPrice"));
      return;
    }
    setAdminError("");
    addProduct.mutate();
  };

  const onPickImage = async (e: ChangeEvent<HTMLInputElement>) => {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    try {
      // Clear the input only after the photo is read into memory:
      // clearing it first revokes the gallery permission on Android.
      setProductImage(await prepareProductImage(file));
      setImageError("");
    } catch {
      setImageError(tu("sPhotoError"));
    } finally {
      input.value = "";
    }
  };

  const inputCls =
    "mt-1.5 w-full rounded-2xl border border-[var(--border)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--text)] outline-none placeholder:text-[var(--dim)] focus:border-[var(--accent)]";
  const labelCls = "text-sm font-bold text-[var(--text)]";

  return (
    <section aria-label={tu("sAdminAria")} className="mt-8">
      <h2 className="flex items-center gap-2 text-xl font-black text-[var(--text)]">
        <Building2 size={21} /> {tu("sAdminTitle")}
      </h2>
      <p className="mt-1 text-sm font-semibold text-[var(--dim)]">
        {tu("sAdminText")}
      </p>
      {adminError && (
        <p className="mt-3 rounded-2xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-600 dark:bg-red-950 dark:text-red-300">
          {adminError}
        </p>
      )}

      {/* Add partner */}
      <div className="glass mt-3 rounded-3xl p-4 shadow-sm">
        <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
          <Plus size={17} /> {tu("sAddPartnerTitle")}
        </h3>
        <div className="mt-3 flex flex-col gap-3">
          <div>
            <label htmlFor="partner-name" className={labelCls}>
              {tu("sPartnerNameLabel")}
            </label>
            <input
              id="partner-name"
              {...FIELDS.addShopPartner.name}
              value={partnerName}
              onChange={(e) => setPartnerName(e.target.value)}
              placeholder={tu("sPartnerNamePh")}
              className={inputCls}
            />
          </div>
          <div>
            <label htmlFor="partner-country" className={labelCls}>
              {tu("sPartnerCountryLabel")}
            </label>
            <select
              id="partner-country"
              value={partnerCountry}
              onChange={(e) => setPartnerCountry(e.target.value)}
              className={inputCls}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.nameSk}>
                  {countryName(c.code, c.nameSk)}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="partner-commission" className={labelCls}>
              {tu("sCommissionLabel")}
            </label>
            <input
              id="partner-commission"
              {...FIELDS.addShopPartner.commissionPercent}
              type="number"
              value={commission}
              onChange={(e) => setCommission(e.target.value)}
              className={inputCls}
            />
          </div>
          <button
            type="button"
            disabled={addPartner.isPending}
            onClick={submitPartner}
            className="w-full rounded-full py-3 font-extrabold text-white disabled:opacity-60"
            style={{
              background:
                "linear-gradient(135deg,var(--accent),var(--accent-deep))",
            }}
          >
            {addPartner.isPending ? tu("sAddingVerb") : tu("sAddPartnerBtn")}
          </button>
        </div>
        {partners.length > 0 && (
          <ul className="mt-4 flex flex-col gap-2 border-t border-[var(--border)] pt-3">
            {partners.map((p) => (
              <li
                key={p.id}
                className="flex items-center gap-2 text-sm"
              >
                <span className="min-w-0 flex-1 truncate font-bold text-[var(--text)]">
                  {p.name}{" "}
                  <span className="font-semibold text-[var(--dim)]">
                    {tu("sPartnerMeta", {
                      country: p.country,
                      pct: p.commissionPercent,
                      count: p.products.length,
                    })}
                  </span>
                </span>
                {confirmDeletePartner === p.id ? (
                  <button
                    type="button"
                    disabled={deletePartner.isPending}
                    onClick={() => deletePartner.mutate(p.id)}
                    className="shrink-0 rounded-full bg-red-500 px-3 py-1.5 text-xs font-extrabold text-white disabled:opacity-60"
                  >
                    {tu("sDeletePartnerConfirm")}
                  </button>
                ) : (
                  <button
                    type="button"
                    aria-label={tu("sDeletePartnerAria", { name: p.name })}
                    onClick={() => setConfirmDeletePartner(p.id)}
                    className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--surface-alt)] text-red-500"
                  >
                    <Trash2 size={16} />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Add product */}
      <div className="glass mt-3 rounded-3xl p-4 shadow-sm">
        <h3 className="flex items-center gap-2 font-extrabold text-[var(--text)]">
          <Plus size={17} /> {tu("sAddProductTitle")}
        </h3>
        {partners.length === 0 ? (
          <p className="mt-2 text-sm font-semibold text-[var(--dim)]">
            {tu("sAddPartnerFirst")}
          </p>
        ) : (
          <div className="mt-3 flex flex-col gap-3">
            <div>
              <label htmlFor="product-partner" className={labelCls}>
                {tu("sFirmLabel")}
              </label>
              <select
                id="product-partner"
                value={productPartnerId}
                onChange={(e) => setProductPartnerId(Number(e.target.value))}
                className={inputCls}
              >
                <option value={0}>{tu("sPickFirm")}</option>
                {partners.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="product-name" className={labelCls}>
                {tu("sProductNameLabel")}
              </label>
              <input
                id="product-name"
                {...FIELDS.addShopProduct.name}
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                placeholder={tu("sProductNamePh")}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="product-desc" className={labelCls}>
                {tu("sDescOptionalLabel")}
              </label>
              <input
                id="product-desc"
                {...FIELDS.addShopProduct.description}
                value={productDesc}
                onChange={(e) => setProductDesc(e.target.value)}
                placeholder={tu("sProductDescPh")}
                className={inputCls}
              />
            </div>
            <div>
              <label htmlFor="product-category" className={labelCls}>
                {tu("sCategoryLabel")}
              </label>
              <select
                id="product-category"
                value={productCategory}
                onChange={(e) => setProductCategory(e.target.value)}
                className={inputCls}
              >
                {["elektronika", "oblecenie", "domacnost", "sport", "ine"].map(
                  (value) => (
                    <option key={value} value={value}>
                      {categoryLabel(lang, value)}
                    </option>
                  ),
                )}
              </select>
            </div>
            <div>
              <label htmlFor="product-price" className={labelCls}>
                {tu("sPriceEurLabel")}
              </label>
              <input
                id="product-price"
                type="number"
                min={0}
                step="0.01"
                value={productPrice}
                onChange={(e) => setProductPrice(e.target.value)}
                placeholder={tu("sPricePh")}
                className={inputCls}
              />
            </div>
            <div>
              <span className={labelCls}>{tu("sPhotoOptional")}</span>
              <input
                ref={imageInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={onPickImage}
              />
              <button
                type="button"
                onClick={() => imageInputRef.current?.click()}
                className="mt-1.5 w-full rounded-full border border-[var(--border)] py-2.5 font-bold text-[var(--text)]"
              >
                {productImage ? tu("sPhotoPicked") : tu("sPickPhoto")}
              </button>
              {imageError && (
                <p className="mt-2 text-sm font-semibold text-red-500">
                  {imageError}
                </p>
              )}
            </div>
            <button
              type="button"
              disabled={addProduct.isPending}
              onClick={submitProduct}
              className="w-full rounded-full py-3 font-extrabold text-white disabled:opacity-60"
              style={{
                background:
                  "linear-gradient(135deg,var(--accent),var(--accent-deep))",
              }}
            >
              {addProduct.isPending ? tu("sAddingVerb") : tu("sAddProductBtn")}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

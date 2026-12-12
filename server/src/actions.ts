// Actions for Messenger aplikácia — a Messenger-like chat with video
// calls and a paid gift gallery.
//
// Accounts: users register with name, e-mail and password (PBKDF2-hashed
// with a per-user salt, never stored in plain text) and sign in to get an
// opaque session token kept server-side. Conversations and the contact
// list are shared by everyone signed in; each message records which user
// sent it. The coin wallet, transactions and call history are per-user.
//
// The gift and coin-pack catalogs below are the app's own shop content:
// gift names, coin prices and EUR pack prices defined here, server-side,
// so a purchase can never be priced by the client.

import {
defineAction,
z,
type ActionsModule,
type Ctx,
} from "./sdk-server";
import {
and,
asc,
desc,
eq,
gte,
inArray,
isNull,
lt,
ne,
or,
sql,
} from "drizzle-orm";
// Standalone: BatchItem<"sqlite"> does not type Postgres queries; the
// ctx batch shim runs statements in order (see src/ctx.ts).
type BatchItem<_Dialect extends string = string> = unknown;
import * as schema from "./schema";

// ---------------------------------------------------------------------------
// Shop catalog
// ---------------------------------------------------------------------------

export interface GiftDef {
  id: string;
  name: string;
  icon: string;
  // What the buyer pays, in coins (100 coins = 1 EUR, so the coin price
  // numerically equals the price in euro cents). Every gift in the
  // gallery is a BANKNOTE gift and costs exactly its face value: the
  // number on the note IS the price (a 30 EUR note costs 30 EUR =
  // 3 000 coins), and the recipient is credited that value in coins
  // minus the founder's flat 3.50 EUR share, taken from EVERY gift
  // (no percentages).
  coins: number;
  // Face value in euro cents — set for every gift, because every gift
  // in the catalog is a banknote.
  eurCents: number | null;
  color: string;
  bg: string;
}

export interface PackDef {
  id: string;
  coins: number;
  eurCents: number;
  label: string;
}

// The main gifts: Edie chatt's own play banknotes — original wavy,
// distorted artwork drawn for the app (kitten mascot, EDIECHATT brand,
// "HRACIA BANKOVKA — NIE JE PLATIDLO" baked in), deliberately nothing
// like a real euro banknote and in denominations that do not exist in
// the real world (30, 40, 60, 70, 80, 150, 250, 300, 350, 400, 450).
// Per the owner's pricing, a banknote's price IS its face value: the
// buyer pays the amount printed on the note (in coins, 100 coins =
// 1 EUR), the recipient is credited that value in coins minus the
// founder's flat 3.50 EUR share, and the founder's 3.50 EUR from
// every purchased gift is recorded in the owner revenue ledger.
// These banknotes are the ONLY gifts in the gallery: every other
// gift that used to be offered — the classic gifts, the luxury
// series, the "Tancujúce myšky" video gift, the "Zlatý klavír"
// picture gift and the sender's own photo/video gifts — was removed
// at the owner's request, so nothing but banknotes can be bought or
// sent anywhere in the app (gallery, chat, rooms, hotel, calls).
const BANKNOTES: GiftDef[] = [
  { id: "banka-10", name: "Bankovka Ediechatt 10 €", icon: "banknote", coins: 1000, eurCents: 1000, color: "#C2255C", bg: "#FDEBF3" },
  { id: "banka-20", name: "Bankovka Ediechatt 20 €", icon: "banknote", coins: 2000, eurCents: 2000, color: "#1971C2", bg: "#E3F0FC" },
  { id: "banka-30", name: "Bankovka Ediechatt 30 €", icon: "banknote", coins: 3000, eurCents: 3000, color: "#0B7285", bg: "#D9F2F5" },
  { id: "banka-40", name: "Bankovka Ediechatt 40 €", icon: "banknote", coins: 4000, eurCents: 4000, color: "#3B5BDB", bg: "#E7EBFB" },
  { id: "banka-50", name: "Bankovka Ediechatt 50 €", icon: "banknote", coins: 5000, eurCents: 5000, color: "#E8590C", bg: "#FDEBDD" },
  { id: "banka-60", name: "Bankovka Ediechatt 60 €", icon: "banknote", coins: 6000, eurCents: 6000, color: "#5C940D", bg: "#EDF5DC" },
  { id: "banka-70", name: "Bankovka Ediechatt 70 €", icon: "banknote", coins: 7000, eurCents: 7000, color: "#8A5A2B", bg: "#F7EBDD" },
  { id: "banka-80", name: "Bankovka Ediechatt 80 €", icon: "banknote", coins: 8000, eurCents: 8000, color: "#5C636A", bg: "#EEF1F3" },
  { id: "banka-100", name: "Bankovka Ediechatt 100 €", icon: "banknote", coins: 10000, eurCents: 10000, color: "#2B8A3E", bg: "#E2F2E5" },
  { id: "banka-150", name: "Bankovka Ediechatt 150 €", icon: "banknote", coins: 15000, eurCents: 15000, color: "#087F5B", bg: "#D9F2E8" },
  { id: "banka-200", name: "Bankovka Ediechatt 200 €", icon: "banknote", coins: 20000, eurCents: 20000, color: "#96700A", bg: "#FBF3D3" },
  { id: "banka-250", name: "Bankovka Ediechatt 250 €", icon: "banknote", coins: 25000, eurCents: 25000, color: "#1C3FAA", bg: "#E1E8F8" },
  { id: "banka-300", name: "Bankovka Ediechatt 300 €", icon: "banknote", coins: 30000, eurCents: 30000, color: "#C2255C", bg: "#FDEBF3" },
  { id: "banka-350", name: "Bankovka Ediechatt 350 €", icon: "banknote", coins: 35000, eurCents: 35000, color: "#B35C00", bg: "#FBEEDD" },
  { id: "banka-400", name: "Bankovka Ediechatt 400 €", icon: "banknote", coins: 40000, eurCents: 40000, color: "#5F3DC4", bg: "#ECE7FB" },
  { id: "banka-450", name: "Bankovka Ediechatt 450 €", icon: "banknote", coins: 45000, eurCents: 45000, color: "#495057", bg: "#E9ECEF" },
  { id: "banka-500", name: "Bankovka Ediechatt 500 €", icon: "banknote", coins: 50000, eurCents: 50000, color: "#862E9C", bg: "#F3E5F9" },
];

// Our own Ediechatt lion, added to the gallery at the owner's
// request ("A hned ho pridáš do našej galérie"): the lion with a
// crown on his head and a golden cape, the grand gift of the live
// broadcast — he runs in with the jungle animals and then roars
// alone full-screen. He stands first in the gallery and costs
// 300 EUR = 30 000 coins, at exactly the banknote terms: the
// recipient is credited the value minus the founder's flat
// 3.50 EUR share (in a live broadcast as brilianty).
const LION_GIFT: GiftDef = {
  id: "lev-ediechatt",
  name: "Lev Ediechatt",
  icon: "crown",
  coins: 30000,
  eurCents: 30000,
  color: "#96700A",
  bg: "#FBF3D3",
};

// The gift catalog is the lion above and the banknotes — nothing
// else. Every other gift (the classic gifts, the luxury series,
// the video gift, the picture gift and the sender's own
// photo/video gifts) was removed at the owner's request.
const GIFTS: GiftDef[] = [LION_GIFT, ...BANKNOTES];

const PACKS: PackDef[] = [
  { id: "pack-100", coins: 100, eurCents: 99, label: "Na skúšku" },
  { id: "pack-550", coins: 550, eurCents: 499, label: "Obľúbený" },
  { id: "pack-1200", coins: 1200, eurCents: 999, label: "Pre štedrých" },
  { id: "pack-3000", coins: 3000, eurCents: 1999, label: "Veľký balík" },
];

const AVATAR_COLORS = [
  "blue",
  "violet",
  "pink",
  "orange",
  "teal",
  "green",
  "red",
  "indigo",
];

// Pricing model (set by the owner):
// - From EVERY gift the founder gets a flat 3.50 EUR — no
//   percentages, ever. The share is taken out of the gift's price
//   (never added on top): the recipient is credited the price
//   minus 3.50 EUR in coins, and the 3.50 EUR is recorded in the
//   owner revenue ledger (the commissions table).
// - BANKNOTE gifts — the only gifts there are — cost exactly their
//   face value: the buyer pays the amount printed on the note (in
//   coins), so a banknote's recipient is credited the face value
//   minus 3.50 EUR in coins. (The ledger also carries the founder's
//   agreed share of partner-company sales in the Obchod section.)
// - Cashing out (converting coins to money sent to a bank account) is
//   paid by the person cashing out: a 1.58 EUR transfer fee plus a
//   0.49 EUR SMS notification ("Ediechatt: váš prevod prebehol
//   úspešne na váš účet.") — 2.07 EUR in total, deducted from the
//   payout (see requestPayout). Both fees are credited to the
//   founder's company account (the owner revenue ledger) at the same
//   moment, exactly like the 3.50 EUR gift share.
const COINS_PER_EUR = 100;
// No fee is ever added ON TOP of a gift's price: the buyer pays the
// price alone. The founder's flat 3.50 EUR share of every gift comes
// out of its price (see giftOwnerShareEurCents below), not on top.
const BUYER_FEE_EUR_CENTS = 0;
const RECIPIENT_FEE_EUR_CENTS = 0;
const BUYER_FEE_COINS = (BUYER_FEE_EUR_CENTS / 100) * COINS_PER_EUR;
const RECIPIENT_FEE_COINS = (RECIPIENT_FEE_EUR_CENTS / 100) * COINS_PER_EUR;
const TOTAL_FEE_COINS = 0;
// The founder's share of every purchased banknote, in euro cents
// (numerically also coins: 100 coins = 1 EUR).
const GIFT_FOUNDER_EUR_CENTS = 350;

// Own-media gifts (the sender's own photo/video gifts) were removed
// together with every other non-banknote gift at the owner's
// request: payMediaGift now refuses new purchases, so no new media
// gift can be created or sent. The constants below stay only because
// getShop still reports the (now unreachable) media-gift pricing
// fields its response schema has always carried, and because a media
// gift paid for before the removal can still be finished through
// sendPaidMediaGift. A video gift plays for at most 5 seconds — a
// longer video is cut off at 5 s when it is played in the chat.
const MEDIA_VIDEO_COINS = 2500;
const MEDIA_PHOTO_COINS = 2500;
const MEDIA_VIDEO_EUR_CENTS = 2500;
const MEDIA_PHOTO_EUR_CENTS = 2500;
const MEDIA_OWNER_FEE_EUR_CENTS = 350;
const MEDIA_VIDEO_MAX_SECONDS = 5;
// Upload limits for media gifts (decoded byte size).
const MEDIA_PHOTO_MAX_BYTES = 4_000_000;
const MEDIA_VIDEO_MAX_BYTES = 15_000_000;
const MEDIA_PHOTO_MIMES = ["image/jpeg", "image/png", "image/webp"] as const;
const MEDIA_VIDEO_MIMES = [
  "video/mp4",
  "video/webm",
  "video/quicktime",
] as const;

// Cash-out fees, in euro cents: the ATM charges a flat 1.58 EUR for
// the transfer to the user's bank account and 0.49 EUR for the SMS
// notification that follows it (sent after the transfer completes
// in real operation; in the trial operation the SMS text is shown
// in-app only, terms section 5). Both fees land in the founder's
// company account (the commissions ledger) with every payout.
const PAYOUT_TRANSFER_FEE_EUR_CENTS = 158;
const PAYOUT_SMS_FEE_EUR_CENTS = 49;
const PAYOUT_FEE_EUR_CENTS =
  PAYOUT_TRANSFER_FEE_EUR_CENTS + PAYOUT_SMS_FEE_EUR_CENTS;
const PAYOUT_SMS_TEXT =
  "Ediechatt: váš prevod prebehol úspešne na váš účet.";

// ATM fees, as the founder set them:
// - At EVERY ATM transaction the machine automatically deducts
//   10 coins (0.10 EUR at 100 coins = 1 EUR) and credits them to
//   the founder's company account (the commissions ledger) at the
//   same moment. The transaction's paper statement comes out of
//   the cash-withdrawal slot and lands as a message in the user's
//   private "Ediechatt Bankomat" chat.
// - A printed account statement (výpis účtu / stav účtu) is only
//   on request: when the person voluntarily asks the ATM to print
//   it, they pay 100 virtual coins to the founder.
// - Checking the balance (stav účtu / zostatok) on screen is free.
const ATM_RECEIPT_FEE_EUR_CENTS = 10;
const ATM_RECEIPT_FEE_COINS =
  (ATM_RECEIPT_FEE_EUR_CENTS / 100) * COINS_PER_EUR;
const ATM_STATEMENT_FEE_COINS = 100;

// Darčekové balíčky (gift packages) — the ONLY way to send coins to
// another person's ATM account, as the founder set it: not a free
// amount and not a gift from the gallery, but one of six beautifully
// wrapped little boxes. The sender pays the box's price from their
// ATM balance; the recipient is credited the box's contents into
// their ATM at once. The difference between price and contents is
// the founder's share — č. 1: 1 000 coins, č. 2: 1 500, č. 3:
// 2 500, č. 4: 5 000, č. 5: 10 000, č. 6: 20 000 — recorded in his
// company account (the commissions ledger) at the same moment,
// like every other ATM fee.
const ATM_GIFT_PACKAGES = [
  { id: "balicek-1", number: 1, coins: 2000, priceCoins: 3000 },
  { id: "balicek-2", number: 2, coins: 5000, priceCoins: 6500 },
  { id: "balicek-3", number: 3, coins: 10000, priceCoins: 12500 },
  { id: "balicek-4", number: 4, coins: 20000, priceCoins: 25000 },
  { id: "balicek-5", number: 5, coins: 50000, priceCoins: 60000 },
  { id: "balicek-6", number: 6, coins: 100000, priceCoins: 120000 },
] as const;

// The founder's share of a gift's price, in euro cents: the founder
// gets a flat 3.50 EUR from EVERY gift — no percentages. It is taken
// out of the price the buyer paid, so the recipient is credited the
// price minus this share.
function giftOwnerShareEurCents(gift: GiftDef): number {
  void gift;
  return GIFT_FOUNDER_EUR_CENTS;
}

// Extra coins charged on top of a gift's price when it is sent: none,
// ever.
function giftFeeCoins(gift: GiftDef): number {
  void gift;
  return 0;
}

// ---------------------------------------------------------------------------
// Obchod (marketplace): currencies by country + in-app conversion rates
// ---------------------------------------------------------------------------

// Edie chatt's OWN conversion table for the Obchod section: how much
// of a currency 1 EUR converts to inside the app. These are the app's
// fixed in-app rates (set by the operator like the coin-pack prices),
// not a live market feed — the section shows them openly as "kurz
// Edie chatt". Coins convert at the app's base rate (100 coins =
// 1 EUR) into a shopping balance in the currency of the user's
// country: England/the UK -> pounds (GBP), the USA -> dollars (USD),
// Switzerland -> francs (CHF), Czechia -> koruny (CZK) and so on.
// `exponent` is the currency's minor-unit exponent (2 = cents,
// 0 = whole units only, e.g. HUF and ISK). Country codes match the
// COUNTRIES table in client/src/i18n.ts.
export interface ShopCurrencyDef {
  code: string;
  exponent: number;
  ratePerEur: number;
  countries: string[];
}

const SHOP_CURRENCIES: ShopCurrencyDef[] = [
  { code: "EUR", exponent: 2, ratePerEur: 1, countries: ["SK", "DE", "AT", "FR", "MC", "ES", "IT", "SM", "VA", "PT", "HR", "SI", "EE", "LV", "LT", "GR", "CY", "NL", "BE", "FI", "IE", "MT", "LU", "ME", "AD", "XK"] },
  { code: "GBP", exponent: 2, ratePerEur: 0.85, countries: ["GB"] },
  { code: "USD", exponent: 2, ratePerEur: 1.08, countries: ["US"] },
  { code: "CHF", exponent: 2, ratePerEur: 0.94, countries: ["CH", "LI"] },
  { code: "CZK", exponent: 2, ratePerEur: 25.0, countries: ["CZ"] },
  { code: "PLN", exponent: 2, ratePerEur: 4.31, countries: ["PL"] },
  { code: "HUF", exponent: 0, ratePerEur: 395, countries: ["HU"] },
  { code: "RON", exponent: 2, ratePerEur: 4.97, countries: ["RO"] },
  { code: "BGN", exponent: 2, ratePerEur: 1.9558, countries: ["BG"] },
  { code: "SEK", exponent: 2, ratePerEur: 11.15, countries: ["SE"] },
  { code: "NOK", exponent: 2, ratePerEur: 11.35, countries: ["NO"] },
  { code: "DKK", exponent: 2, ratePerEur: 7.46, countries: ["DK", "FO"] },
  { code: "ISK", exponent: 0, ratePerEur: 149, countries: ["IS"] },
  { code: "RSD", exponent: 2, ratePerEur: 117, countries: ["RS"] },
  { code: "BAM", exponent: 2, ratePerEur: 1.9558, countries: ["BA"] },
  { code: "MKD", exponent: 2, ratePerEur: 61.6, countries: ["MK"] },
  { code: "ALL", exponent: 2, ratePerEur: 99, countries: ["AL"] },
  { code: "MDL", exponent: 2, ratePerEur: 19.2, countries: ["MD"] },
  { code: "UAH", exponent: 2, ratePerEur: 43.5, countries: ["UA"] },
  { code: "RUB", exponent: 2, ratePerEur: 96, countries: ["RU"] },
  { code: "BYN", exponent: 2, ratePerEur: 3.5, countries: ["BY"] },
  { code: "CAD", exponent: 2, ratePerEur: 1.47, countries: ["CA"] },
  { code: "AUD", exponent: 2, ratePerEur: 1.65, countries: ["AU"] },
];

function shopCurrency(code: string): ShopCurrencyDef | null {
  return SHOP_CURRENCIES.find((c) => c.code === code) ?? null;
}

// Converts an amount in euro cents into the currency's minor units
// at Edie chatt's in-app rate.
function eurCentsToMinor(eurCents: number, def: ShopCurrencyDef): number {
  return Math.round((eurCents / 100) * def.ratePerEur * 10 ** def.exponent);
}

// The smallest conversion in the Obchod: 100 coins = 1 EUR.
const SHOP_MIN_CONVERT_COINS = 100;
// Product photos the founder uploads for partner products.
const SHOP_PRODUCT_IMAGE_MAX_BYTES = 2_000_000;

// Formats euro cents the Slovak way for server-side labels, e.g.
// 200 -> "2,00 €", 2050 -> "20,50 €".
function eurLabel(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}${Math.floor(abs / 100)},${String(abs % 100).padStart(2, "0")} €`;
}

// Payment methods accepted for coin purchases.
const PAYMENT_METHODS = {
  card: "Karta",
  transfer: "Bankový prevod",
  paypal: "PayPal",
  apple_pay: "Apple Pay",
  google_pay: "Google Pay",
} as const;
type PaymentMethod = keyof typeof PAYMENT_METHODS;

// Cash-out: minimum payout and how long a payout stays
// "processing". A transfer within 5 minutes — or crediting on the
// same day — is NEVER promised: crediting the bank account can take
// several working days, depending on the licensed payment provider
// (e.g. Stripe) and the recipient's bank; weekends, holidays and
// identity checks can extend it (terms section 8). The in-app
// record therefore stays "processing" for three working days before
// it is marked "paid" (in trial operation it is only a simulated
// record, terms section 5).
const MIN_PAYOUT_COINS = 500;
const PAYOUT_PROCESSING_WORKING_DAYS = 3;

// When a payout record flips from "processing" to "paid": three
// working days (Mon-Fri, UTC) after the request — never 5 minutes.
function payoutPaidAt(createdAt: Date): number {
  const d = new Date(createdAt.getTime());
  let remaining = PAYOUT_PROCESSING_WORKING_DAYS;
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    const day = d.getUTCDay();
    if (day !== 0 && day !== 6) remaining -= 1;
  }
  return d.getTime();
}

const SESSION_DAYS = 30;

// ---------------------------------------------------------------------------
// 18+ terms (global, adults-only app)
// ---------------------------------------------------------------------------
//
// Edie chatt is an adults-only service: the whole app — chats, video
// calls, rooms, the paid gift gallery, coin purchases and cash-out
// payouts — is for people who have turned 18, under German and EU
// law (the operator is established in Germany; full legal capacity
// at 18 under § 2 BGB; paid functions and payouts additionally fall
// under German consumer-protection law, BGB §§ 312 ff., and the
// date of birth is processed only to verify age, under GDPR
// Art. 6(1)(b) and (c)). The current terms
// version; when it changes, everyone must accept the new version
// through the age gate again.
const TERMS_VERSION = "18plus-v27-2026-12-12";
const TERMS_EFFECTIVE_LABEL = "12. decembra 2026";
void TERMS_EFFECTIVE_LABEL;

// Parses a "YYYY-MM-DD" date of birth; returns null when the string is
// not a real calendar date.
function parseDateOfBirth(raw: string): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw.trim());
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  if (year < 1900 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return d;
}

// Whole years of age on a given day (defaults to today).
function ageInYears(dob: Date, on: Date = new Date()): number {
  let age = on.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = on.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && on.getUTCDate() < dob.getUTCDate())
  ) {
    age -= 1;
  }
  return age;
}

// Validates the 18+ confirmations shared by registration and the age
// gate for existing accounts. Throws the honest Slovak refusal when
// anything is missing or the person is under 18.
function validateAdultConfirmation(args: {
  dateOfBirth: string;
  adultConfirmed: boolean;
  termsAccepted: boolean;
}): { dateOfBirth: string } {
  if (!args.adultConfirmed) {
    throw new Error(
      "Bez potvrdenia, že máš aspoň 18 rokov, sa v Edie chatt nedá pokračovať. Edie chatt je len pre dospelých (18+).",
    );
  }
  if (!args.termsAccepted) {
    throw new Error(
      "Bez súhlasu s podmienkami používania (18+) sa v Edie chatt nedá pokračovať. Prečítaj si ich a zaškrtni súhlas.",
    );
  }
  const dob = parseDateOfBirth(args.dateOfBirth);
  if (!dob) {
    throw new Error("Zadaj platný dátum narodenia.");
  }
  if (ageInYears(dob) < 18) {
    throw new Error(
      "Edie chatt je len pre osoby, ktoré dovŕšili 18 rokov. Podľa zadaného dátumu narodenia túto podmienku zatiaľ nespĺňaš, preto účet nemôžeme vytvoriť ani aktivovať.",
    );
  }
  if (ageInYears(dob) > 120) {
    throw new Error("Zadaj platný dátum narodenia.");
  }
  return { dateOfBirth: args.dateOfBirth.trim() };
}

// True when the user has a stored date of birth proving 18+, confirmed
// it, and accepted the current version of the 18+ terms.
function isAdultConfirmed(user: UserRow): boolean {
  if (!user.dateOfBirth) return false;
  if (!user.adultConfirmedAt || !user.termsAcceptedAt) return false;
  if (user.termsVersion !== TERMS_VERSION) return false;
  const dob = parseDateOfBirth(user.dateOfBirth);
  if (!dob) return false;
  return ageInYears(dob) >= 18;
}

// The founder of Edie chatt — the operator named in the terms of use
// (Anton Schmid). Only the founder manages the Obchod section's
// partner companies and their products, sees the owner revenue and
// the fraud overview, because he is the one who closes the deals
// with the companies. The founder is recognised by his account
// e-mail only, never by the display name: a name is free text anyone
// can type at registration, so matching "Anton Schmid" would hand
// founder rights to any stranger who registers under that name —
// and it never matched the founder's own account.
const FOUNDER_EMAILS = new Set([
  "ediechatt@gmail.com",
  "antonioschmid1107@gmail.com",
]);

function isFounderUser(user: UserRow): boolean {
  return FOUNDER_EMAILS.has(user.email.trim().toLowerCase());
}

function requireFounder(user: UserRow, message?: string): void {
  if (!isFounderUser(user)) {
    throw new Error(
      message ??
        "Partnerské firmy a ich produkty môže pridávať len zakladateľ Edie chatt — ten s firmami uzatvára dohody.",
    );
  }
}

// Paid functions (buying coins, sending gifts, saving a payout account
// and cashing out) are legally adults-only even if a client skips the
// in-app age gate, so the server checks the confirmation itself.
function requireAdultConfirmed(user: UserRow): void {
  if (!isAdultConfirmed(user)) {
    throw new Error(
      "Táto platená funkcia je len pre dospelých (18+). Najprv potvrď svoj vek a súhlas s podmienkami používania (18+) na úvodnej obrazovke Edie chatt.",
    );
  }
}

// ---------------------------------------------------------------------------
// Ochrana proti podvodom a bezpečnosť (fraud protection & security)
// ---------------------------------------------------------------------------
//
// Server-enforced protections, described to users in terms section 15
// and shown live in the Security section:
// - Sign-in lockout: after LOGIN_MAX_FAILURES failed sign-ins within
//   LOGIN_WINDOW_MS, sign-in for that account locks for
//   LOGIN_LOCK_MS, so a password cannot be guessed by trying. A
//   successful sign-in clears the failure counter.
// - Daily money limits (rolling 24 hours), so a taken-over or abused
//   account cannot drain itself in one day: coin purchases, gifts
//   sent, coin-to-shopping conversions and payouts are all capped,
//   and payouts additionally have a cooldown between two requests.
// - A spam limit on messages.
// - A contact reported by REPORT_FLAG_THRESHOLD different people is
//   flagged in the security log for the owner to review.
// Every stopped operation and every security-relevant event (sign-in,
// bank-account change, payout, "sign out everywhere") is written to
// the security_events log; each user sees their own log in the
// Security section.
const DAY_MS = 24 * 60 * 60 * 1000;
const LOGIN_MAX_FAILURES = 5;
const LOGIN_WINDOW_MS = 15 * 60 * 1000;
const LOGIN_LOCK_MS = 15 * 60 * 1000;
const TOPUP_DAILY_CAP_EUR_CENTS = 500_000; // 5 000 € of coin packs per day (raised 11 Dec 2026 at the founder's request)
const GIFT_DAILY_CAP_COINS = 1_000_000; // 10 000 € of gifts per day (raised with the top-up limit so bought coins can actually be sent)
const SHOP_CONVERT_DAILY_CAP_COINS = 1_000_000; // 10 000 € converted per day
const PAYOUT_DAILY_MAX = 3;
const PAYOUT_COOLDOWN_MS = 10 * 60 * 1000;
const MESSAGE_RATE_LIMIT = 60; // messages per minute, anti-spam
const MESSAGE_RATE_WINDOW_MS = 60 * 1000;
const REPORT_FLAG_THRESHOLD = 3;

type SecurityEventKind =
  | "login_success"
  | "login_failed"
  | "login_locked"
  | "bank_details_changed"
  | "payout_requested"
  | "limit_blocked"
  | "sessions_closed"
  | "contact_flagged";

async function logSecurityEvent(
  ctx: Ctx,
  args: {
    userId: number | null;
    userName: string;
    kind: SecurityEventKind;
    detail: string;
  },
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db.insert(schema.securityEvents).values({
    userId: args.userId,
    userName: args.userName,
    kind: args.kind,
    detail: args.detail,
  });
}

// The failed sign-in attempts for one e-mail address inside the
// lockout window, oldest first.
async function recentLoginFailures(
  ctx: Ctx,
  email: string,
): Promise<{ count: number; lastAt: number | null }> {
  const db = ctx.db<typeof schema>();
  const since = new Date(Date.now() - LOGIN_WINDOW_MS);
  const rows = await db
    .select()
    .from(schema.loginAttempts)
    .where(
      and(
        eq(schema.loginAttempts.email, email),
        eq(schema.loginAttempts.success, false),
        gte(schema.loginAttempts.createdAt, since),
      ),
    );
  let lastAt: number | null = null;
  for (const r of rows) {
    const t = r.createdAt.getTime();
    if (lastAt == null || t > lastAt) lastAt = t;
  }
  return { count: rows.length, lastAt };
}

// Throws the Slovak lockout error while sign-in for this account is
// locked after too many failed attempts; does nothing otherwise.
async function assertLoginNotLocked(ctx: Ctx, email: string): Promise<void> {
  const { count, lastAt } = await recentLoginFailures(ctx, email);
  if (count >= LOGIN_MAX_FAILURES && lastAt != null) {
    const remainingMs = lastAt + LOGIN_LOCK_MS - Date.now();
    if (remainingMs > 0) {
      const minutes = Math.max(1, Math.ceil(remainingMs / 60_000));
      throw new Error(
        `Príliš veľa neúspešných pokusov o prihlásenie. Z bezpečnostných dôvodov je prihlásenie na tento účet dočasne zamknuté — skús to znova o ${minutes} min. Ak si to nebol ty, niekto sa pokúša dostať do tvojho účtu; po odomknutí si skontroluj sekciu Bezpečnosť.`,
      );
    }
  }
}

// How many coins the user spent in the last 24 hours on the given
// transaction kinds (only negative deltas count — money out).
async function coinsSpentLastDay(
  ctx: Ctx,
  userId: number,
  kinds: Array<
    | "gift"
    | "gift_received"
    | "topup"
    | "payout"
    | "hotel"
    | "shop"
    | "transfer"
    | "transfer_received"
    | "receipt_fee"
  >,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const since = new Date(Date.now() - DAY_MS);
  const rows = await db
    .select()
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.userId, userId),
        gte(schema.transactions.createdAt, since),
      ),
    );
  return rows
    .filter((r) => kinds.includes(r.kind) && r.coinsDelta < 0)
    .reduce((sum, r) => sum - r.coinsDelta, 0);
}

// The daily anti-fraud cap on gifts (chat, room, hotel and own-media
// gifts all record "gift" transactions): refuses — and logs — a gift
// that would push today's gift spending over the cap.
async function enforceGiftDailyCap(
  ctx: Ctx,
  user: UserRow,
  additionalCoins: number,
): Promise<void> {
  const spent = await coinsSpentLastDay(ctx, user.id, ["gift"]);
  if (spent + additionalCoins > GIFT_DAILY_CAP_COINS) {
    await logSecurityEvent(ctx, {
      userId: user.id,
      userName: user.name,
      kind: "limit_blocked",
      detail: `Server zastavil darček za ${eurLabel(additionalCoins)} — denný bezpečnostný limit darčekov (${eurLabel(GIFT_DAILY_CAP_COINS)}) by bol prekročený; dnes už odišli darčeky za ${eurLabel(spent)}.`,
    });
    throw new Error(
      `Denný bezpečnostný limit darčekov je ${eurLabel(GIFT_DAILY_CAP_COINS)} (ochrana proti podvodom a zneužitiu účtu). Dnes si už poslal darčeky za ${eurLabel(spent)} — ďalší darček môžeš poslať zajtra.`,
    );
  }
}

// ---------------------------------------------------------------------------
// Password + session helpers
// ---------------------------------------------------------------------------

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function randomHex(byteCount: number): string {
  const bytes = new Uint8Array(byteCount);
  crypto.getRandomValues(bytes);
  return toHex(bytes);
}

async function hashPassword(
  password: string,
  saltHex: string,
): Promise<string> {
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: enc.encode(saltHex),
      iterations: 100_000,
      hash: "SHA-256",
    },
    key,
    256,
  );
  return toHex(new Uint8Array(bits));
}

type UserRow = typeof schema.users.$inferSelect;

// Presence: a user counts as online while the app has seen them
// within this window. Every authenticated action refreshes
// lastSeenAt (throttled to one write a minute), and the signed-in
// app polls every few seconds, so an open app keeps its user online
// and a closed one drops to offline once the window passes. Logout
// clears lastSeenAt at once.
const ONLINE_WINDOW_MS = 120_000;
const PRESENCE_TOUCH_MS = 60_000;

function isOnline(u: { lastSeenAt: Date | null }): boolean {
  return (
    u.lastSeenAt != null &&
    Date.now() - u.lastSeenAt.getTime() < ONLINE_WINDOW_MS
  );
}

async function createSession(ctx: Ctx, userId: number): Promise<string> {
  const db = ctx.db<typeof schema>();
  const token = randomHex(32);
  const expiresAt = new Date(Date.now() + SESSION_DAYS * 86400_000);
  await db.insert(schema.sessions).values({ token, userId, expiresAt });
  return token;
}

async function requireUser(ctx: Ctx, token: string): Promise<UserRow> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({
      user: schema.users,
      expiresAt: schema.sessions.expiresAt,
    })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
    .where(eq(schema.sessions.token, token));
  const row = rows[0];
  if (!row || row.expiresAt.getTime() <= Date.now()) {
    if (row) {
      await db.delete(schema.sessions).where(eq(schema.sessions.token, token));
    }
    throw new Error("Nie si prihlásený. Prihlás sa a skús to znova.");
  }
  // Presence heartbeat: any authenticated action proves the user is
  // here right now. The write is throttled — a stamp fresher than a
  // minute is left alone, so polling does not hammer the database.
  const now = Date.now();
  if (
    !row.user.lastSeenAt ||
    now - row.user.lastSeenAt.getTime() > PRESENCE_TOUCH_MS
  ) {
    const seen = new Date(now);
    await db
      .update(schema.users)
      .set({ lastSeenAt: seen })
      .where(eq(schema.users.id, row.user.id));
    return { ...row.user, lastSeenAt: seen };
  }
  return row.user;
}

// Resolves a stored profile-photo blob key to a renderable URL, or
// null when there is no photo (or the blob is gone).
async function photoUrlForKey(
  ctx: Ctx,
  key: string | null | undefined,
): Promise<string | null> {
  if (!key) return null;
  try {
    return await ctx.blobs.getUrl(key);
  } catch {
    return null;
  }
}

// The personal profile filled in right after registration (marital
// status, education, children, age, country), as shown on a person's
// profile to other people. Every field is null until filled in.
function profileOf(u: UserRow) {
  return {
    maritalStatus: u.maritalStatus ?? null,
    education: u.education ?? null,
    hasChildren: u.hasChildren == null ? null : u.hasChildren === 1,
    age: u.age ?? null,
    country: u.country ?? null,
  };
}

async function publicUser(ctx: Ctx, u: UserRow) {
  const adult = isAdultConfirmed(u);
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    color: u.color,
    photoUrl: await photoUrlForKey(ctx, u.photoBlobKey),
    dateOfBirth: u.dateOfBirth ?? null,
    adultConfirmed: adult,
    needsAdultConfirmation: !adult,
    termsVersion: u.termsVersion ?? null,
    currentTermsVersion: TERMS_VERSION,
    online: isOnline(u),
    isPrivate: u.isPrivate === 1,
    ...profileOf(u),
    // False until the whole personal profile is saved once — the app
    // shows the profile form (right after registration, and for older
    // accounts on their next sign-in) and only then lets the person
    // into the friends room.
    profileCompleted: u.profileCompletedAt != null,
    // True once the person confirmed they read the one-time notice
    // about the automatic 24-hour deletion — the app then never
    // shows that notice to them again.
    deleteNoticeConfirmed: u.deleteNoticeConfirmedAt != null,
  };
}

// Profile-photo URLs for a set of registered users, keyed by user id —
// used to show a person's real photo wherever they appear (people
// list, friend requests, room members, call history…).
async function photoUrlsByUserId(
  ctx: Ctx,
  users: UserRow[],
): Promise<Map<number, string | null>> {
  const map = new Map<number, string | null>();
  await Promise.all(
    users.map(async (u) => {
      map.set(u.id, await photoUrlForKey(ctx, u.photoBlobKey));
    }),
  );
  return map;
}

// The same, keyed by folded name — contacts stand for a registered
// person by name, so a contact shows that person's profile photo.
async function photoUrlsByName(
  ctx: Ctx,
  users: UserRow[],
): Promise<Map<string, string | null>> {
  const byId = await photoUrlsByUserId(ctx, users);
  const map = new Map<string, string | null>();
  for (const u of users) {
    const key = foldName(u.name);
    if (!map.has(key)) map.set(key, byId.get(u.id) ?? null);
  }
  return map;
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// ---------------------------------------------------------------------------
// Wallet helpers (per user)
// ---------------------------------------------------------------------------

async function getBalance(ctx: Ctx, userId: number): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.wallet)
    .where(eq(schema.wallet.userId, userId));
  const row = rows[0];
  if (!row) {
    await db.insert(schema.wallet).values({ userId, balanceCoins: 0 });
    return 0;
  }
  return row.balanceCoins;
}

// Atomic wallet credit: one SQL increment, so two operations running
// at the same moment can never overwrite each other the way a
// read-modify-write could (a parallel purchase used to be able to
// credit or charge the same coins twice / lose an update). Returns
// the new balance.
async function creditBalance(
  ctx: Ctx,
  userId: number,
  amount: number,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  await getBalance(ctx, userId); // make sure the wallet row exists
  const rows = await db
    .update(schema.wallet)
    .set({ balanceCoins: sql`${schema.wallet.balanceCoins} + ${amount}` })
    .where(eq(schema.wallet.userId, userId))
    .returning({ balanceCoins: schema.wallet.balanceCoins });
  const row = rows[0];
  if (!row) throw new Error("Peňaženku sa nepodarilo aktualizovať.");
  return row.balanceCoins;
}

// Atomic wallet debit: the deduction happens in the same statement
// that checks the balance still covers it, so parallel operations
// cannot spend the same coins twice. Returns the new balance, or
// null when the balance does not cover the amount (the caller then
// refuses with its own message).
async function debitBalance(
  ctx: Ctx,
  userId: number,
  amount: number,
): Promise<number | null> {
  const db = ctx.db<typeof schema>();
  await getBalance(ctx, userId); // make sure the wallet row exists
  const rows = await db
    .update(schema.wallet)
    .set({ balanceCoins: sql`${schema.wallet.balanceCoins} - ${amount}` })
    .where(
      and(
        eq(schema.wallet.userId, userId),
        gte(schema.wallet.balanceCoins, amount),
      ),
    )
    .returning({ balanceCoins: schema.wallet.balanceCoins });
  return rows[0]?.balanceCoins ?? null;
}

// Obchod shopping balances: converted money per user + currency, in
// the currency's minor units. A missing row means a zero balance.
async function getShopBalanceMinor(
  ctx: Ctx,
  userId: number,
  currency: string,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.shopBalances)
    .where(
      and(
        eq(schema.shopBalances.userId, userId),
        eq(schema.shopBalances.currency, currency),
      ),
    );
  return rows[0]?.amountMinor ?? 0;
}

// Atomic Obchod balance credit: one SQL increment (or the first
// insert), never a read-modify-write. Returns the new balance.
async function creditShopBalanceMinor(
  ctx: Ctx,
  userId: number,
  currency: string,
  amountMinor: number,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .update(schema.shopBalances)
    .set({
      amountMinor: sql`${schema.shopBalances.amountMinor} + ${amountMinor}`,
    })
    .where(
      and(
        eq(schema.shopBalances.userId, userId),
        eq(schema.shopBalances.currency, currency),
      ),
    )
    .returning({ amountMinor: schema.shopBalances.amountMinor });
  const row = rows[0];
  if (row) return row.amountMinor;
  await db
    .insert(schema.shopBalances)
    .values({ userId, currency, amountMinor });
  return amountMinor;
}

// Atomic Obchod balance debit: deducts only when the balance still
// covers the amount, in the same statement. Returns the new balance,
// or null when it does not cover it.
async function debitShopBalanceMinor(
  ctx: Ctx,
  userId: number,
  currency: string,
  amountMinor: number,
): Promise<number | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .update(schema.shopBalances)
    .set({
      amountMinor: sql`${schema.shopBalances.amountMinor} - ${amountMinor}`,
    })
    .where(
      and(
        eq(schema.shopBalances.userId, userId),
        eq(schema.shopBalances.currency, currency),
        gte(schema.shopBalances.amountMinor, amountMinor),
      ),
    )
    .returning({ amountMinor: schema.shopBalances.amountMinor });
  return rows[0]?.amountMinor ?? null;
}

async function requireContact(ctx: Ctx, contactId: number) {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.contacts)
    .where(eq(schema.contacts.id, contactId));
  const contact = rows[0];
  if (!contact) throw new Error("Kontakt sa nenašiel.");
  return contact;
}

// Has this user blocked this contact? Blocking is personal: it stops the
// blocker from writing to the contact, it does not touch the shared
// conversation for anyone else.
async function isBlocked(
  ctx: Ctx,
  userId: number,
  contactId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.blocks)
    .where(
      and(
        eq(schema.blocks.userId, userId),
        eq(schema.blocks.contactId, contactId),
      ),
    );
  return rows.length > 0;
}

async function requireNotBlocked(
  ctx: Ctx,
  userId: number,
  contactId: number,
): Promise<void> {
  if (await isBlocked(ctx, userId, contactId)) {
    throw new Error(
      "Tento kontakt máš zablokovaný. Ak mu chceš písať alebo poslať darček, najprv ho odblokuj.",
    );
  }
}

// The other direction of a block: when the person behind the contact
// blocked ME, I must not reach them either — a block that only stops
// the blocker from writing protects nobody. Refused without saying
// why, exactly like a blocked call ("Používateľ nie je dostupný."),
// so the blocked person is not told they were blocked.
type ModerationKind = "block" | "restrict" | "remove";

// Which profile-moderation kinds `userId` has set against
// `targetUserId` from that person's profile panel.
async function moderationKinds(
  ctx: Ctx,
  userId: number,
  targetUserId: number,
): Promise<Set<ModerationKind>> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.profileModeration)
    .where(
      and(
        eq(schema.profileModeration.userId, userId),
        eq(schema.profileModeration.targetUserId, targetUserId),
      ),
    );
  return new Set(rows.map((r) => r.kind));
}

async function requireNotBlockedByRecipient(
  ctx: Ctx,
  sender: UserRow,
  contact: { id: number; name: string },
): Promise<void> {
  const recipient = await findUserForContact(ctx, contact, sender.id);
  if (!recipient) return;
  // Profile moderation: a person who blocked or restricted me from
  // my profile cannot be written to, gifted or called by me.
  const kinds = await moderationKinds(ctx, recipient.id, sender.id);
  if (kinds.has("block") || kinds.has("restrict")) {
    throw new Error("Používateľ nie je dostupný.");
  }
  const myContact = await findContactForUser(ctx, sender);
  if (myContact && (await isBlocked(ctx, recipient.id, myContact.id))) {
    throw new Error("Používateľ nie je dostupný.");
  }
}

// ---------------------------------------------------------------------------
// Real 1:1 call signaling helpers
// ---------------------------------------------------------------------------

// How long a call rings before it counts as missed.
const RING_TIMEOUT_MS = 60_000;

// How long an active call may go without either side polling it
// (pollCallSession is the heartbeat, once a second from both call
// screens) before it counts as abandoned. A call both people left
// without hanging up cleanly — app closed, phone died — used to
// stay "active" forever, and every later call to either of them
// failed with "Používateľ práve volá s niekým iným" even though
// nobody was talking. Past this silence the session is ended and
// the new call goes through.
const ACTIVE_CALL_STALE_MS = 90_000;
// The heartbeat write itself is throttled to at most one per this
// interval, however often the two sides poll.
const CALL_HEARTBEAT_MS = 5_000;

type CallSessionRow = typeof schema.callSessions.$inferSelect;

// Finds the registered user a contact stands for: contacts are keyed by
// name in the shared space, so the callee is the registered user whose
// name matches the contact's name (same fold as people search).
async function findUserForContact(
  ctx: Ctx,
  contact: { name: string },
  excludeUserId: number,
): Promise<UserRow | null> {
  const db = ctx.db<typeof schema>();
  const key = foldName(contact.name);
  const all = await db.select().from(schema.users);
  return (
    all.find((u) => u.id !== excludeUserId && foldName(u.name) === key) ??
    null
  );
}

// Every registered account carrying a contact's name. A person who
// registered twice (e-mail once, Google later, a typo in the e-mail)
// has TWO accounts with the same name, and the phone in their hand is
// signed in on only one of them. Chat never notices — messages live
// under the shared contact, keyed by name — but a call addressed to
// the wrong twin account rings an account nobody is holding, so the
// phone stays silent in both directions while chat works. That is
// exactly what happened with the two "Tonni" accounts.
async function findUsersForContactName(
  ctx: Ctx,
  contact: { name: string },
  excludeUserId: number,
): Promise<UserRow[]> {
  const db = ctx.db<typeof schema>();
  const key = foldName(contact.name);
  const all = await db.select().from(schema.users);
  return all.filter(
    (u) => u.id !== excludeUserId && foldName(u.name) === key,
  );
}

// The account a call to this contact must ring. With one account of
// that name it is simply that account. With several, the phone that
// can actually ring wins: an accepted friend of the caller first,
// then whoever is online right now, then whoever has a phone
// subscribed for push, then whoever was seen most recently. Picking
// the first row in the table (the old behaviour) rang the oldest
// twin account whether or not anyone still used it.
async function findUserForCallContact(
  ctx: Ctx,
  contact: { name: string },
  caller: UserRow,
): Promise<UserRow | null> {
  const candidates = await findUsersForContactName(ctx, contact, caller.id);
  const only = candidates[0];
  if (!only) return null;
  if (candidates.length === 1) return only;
  const db = ctx.db<typeof schema>();
  const ids = candidates.map((u) => u.id);
  const [requests, pushes, sessions] = await Promise.all([
    db
      .select()
      .from(schema.friendRequests)
      .where(
        and(
          eq(schema.friendRequests.status, "accepted"),
          or(
            and(
              eq(schema.friendRequests.requesterUserId, caller.id),
              inArray(schema.friendRequests.addresseeUserId, ids),
            ),
            and(
              eq(schema.friendRequests.addresseeUserId, caller.id),
              inArray(schema.friendRequests.requesterUserId, ids),
            ),
          ),
        ),
      ),
    db
      .select({ userId: schema.pushSubscriptions.userId })
      .from(schema.pushSubscriptions)
      .where(inArray(schema.pushSubscriptions.userId, ids)),
    db
      .select({ userId: schema.sessions.userId })
      .from(schema.sessions)
      .where(
        and(
          inArray(schema.sessions.userId, ids),
          gte(schema.sessions.expiresAt, new Date()),
        ),
      ),
  ]);
  const friendIds = new Set(
    requests.map((r) =>
      r.requesterUserId === caller.id ? r.addresseeUserId : r.requesterUserId,
    ),
  );
  const pushIds = new Set(pushes.map((p) => p.userId));
  const sessionIds = new Set(sessions.map((s) => s.userId));
  // Online now beats an accepted friendship on an offline twin: the
  // phone in the person's hand is the one that must ring. A twin
  // that is both the accepted friend and online wins outright.
  const score = (u: UserRow): number =>
    (isOnline(u) ? 50 : 0) +
    (friendIds.has(u.id) ? 30 : 0) +
    (pushIds.has(u.id) ? 15 : 0) +
    (sessionIds.has(u.id) ? 5 : 0);
  return (
    [...candidates].sort((a, b) => {
      const byScore = score(b) - score(a);
      if (byScore !== 0) return byScore;
      const seenA = a.lastSeenAt?.getTime() ?? 0;
      const seenB = b.lastSeenAt?.getTime() ?? 0;
      if (seenB !== seenA) return seenB - seenA;
      return b.id - a.id;
    })[0] ?? only
  );
}

// Finds the shared contact standing for a registered user, or null
// when that person has no contact yet.
async function findContactForUser(
  ctx: Ctx,
  user: UserRow,
): Promise<{
  id: number;
  name: string;
  color: string;
  photoUrl: string | null;
} | null> {
  const db = ctx.db<typeof schema>();
  const all = await db.select().from(schema.contacts);
  const key = foldName(user.name);
  const existing = all.find((c) => foldName(c.name) === key);
  return existing
    ? {
        id: existing.id,
        name: existing.name,
        color: existing.color,
        photoUrl: await photoUrlForKey(ctx, user.photoBlobKey),
      }
    : null;
}

// Finds the shared contact standing for a registered user, creating it
// when none exists yet — a person who calls you becomes your contact,
// so the callee's side of the call can send gifts and log the call.
async function findOrCreateContactForUser(
  ctx: Ctx,
  user: UserRow,
): Promise<{
  id: number;
  name: string;
  color: string;
  photoUrl: string | null;
}> {
  const found = await findContactForUser(ctx, user);
  if (found) return found;
  const db = ctx.db<typeof schema>();
  const all = await db.select().from(schema.contacts);
  const color =
    AVATAR_COLORS[all.length % AVATAR_COLORS.length] ?? "blue";
  const inserted = await db
    .insert(schema.contacts)
    .values({ name: user.name, color })
    .returning({
      id: schema.contacts.id,
      name: schema.contacts.name,
      color: schema.contacts.color,
    });
  const contact = inserted[0];
  if (!contact) throw new Error("Kontakt sa nepodarilo vytvoriť.");
  return {
    ...contact,
    photoUrl: await photoUrlForKey(ctx, user.photoBlobKey),
  };
}

// A 1:1 conversation between two registered users lives across BOTH
// shared contacts of the pair: when A writes to B the message is
// stored under B's contact (the one A opened), and when B replies to
// A it is stored under A's contact. Reading only the opened contact
// would show each side just its own messages and never the other
// person's — so reads of a conversation merge the pair: the opened
// contact plus the contact standing for the signed-in user, when the
// opened contact stands for another registered user. Contacts for
// people who are not registered (and the user's own contact) keep
// their single thread.
async function conversationContactIds(
  ctx: Ctx,
  me: UserRow,
  contact: { id: number; name: string },
): Promise<number[]> {
  const other = await findUserForContact(ctx, contact, me.id);
  if (!other) return [contact.id];
  const mine = await findContactForUser(ctx, me);
  if (!mine || mine.id === contact.id) return [contact.id];
  return [contact.id, mine.id];
}

// Which rows of the merged pair thread belong to THIS conversation.
// The contact standing for me collects replies from EVERYONE who
// wrote to me, so merging it unfiltered leaks other people's
// messages into every chat I open (and into every chat-list
// preview). Under the other person's contact, rows from me, from
// them, and legacy rows without a sender user belong here; under my
// own contact, only rows the other person sent me do.
async function conversationMessageFilter(
  ctx: Ctx,
  me: UserRow,
  contact: { id: number; name: string },
): Promise<
  (m: { contactId: number; senderUserId: number | null }) => boolean
> {
  const other = await findUserForContact(ctx, contact, me.id);
  if (!other) return () => true;
  const mine = await findContactForUser(ctx, me);
  if (!mine || mine.id === contact.id) return () => true;
  return (m) =>
    m.contactId === mine.id
      ? m.senderUserId === other.id
      : m.senderUserId == null ||
        m.senderUserId === me.id ||
        m.senderUserId === other.id;
}

// ---------------------------------------------------------------------------
// Deleting messages (chat, room, hotel)
// ---------------------------------------------------------------------------
//
// Every message, photo/video and banknote gift card in every chat
// carries a trash button. Deleting one's OWN message removes it for
// everybody (the payment records of a gift — transactions, the
// founder's share, coin balances — live in their own tables and are
// never touched). Deleting somebody ELSE's message hides it only
// from the deleter's own view ("delete for me"), like Messenger;
// the other person keeps seeing it.

type MessageScope = "chat" | "room" | "hotel";

// Ids of messages in one scope that this user deleted for themselves.
async function hiddenMessageIds(
  ctx: Ctx,
  scope: MessageScope,
  userId: number,
): Promise<Set<number>> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ messageId: schema.messageHidden.messageId })
    .from(schema.messageHidden)
    .where(
      and(
        eq(schema.messageHidden.scope, scope),
        eq(schema.messageHidden.userId, userId),
      ),
    );
  return new Set(rows.map((r) => r.messageId));
}

async function hideMessageForUser(
  ctx: Ctx,
  scope: MessageScope,
  messageId: number,
  userId: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const existing = await db
    .select({ id: schema.messageHidden.id })
    .from(schema.messageHidden)
    .where(
      and(
        eq(schema.messageHidden.scope, scope),
        eq(schema.messageHidden.messageId, messageId),
        eq(schema.messageHidden.userId, userId),
      ),
    )
    .limit(1);
  if (existing.length === 0) {
    await db.insert(schema.messageHidden).values({ scope, messageId, userId });
  }
}

// When a message row itself is deleted, its "hidden for me" marks go
// with it so no orphan rows pile up.
async function clearHiddenMarks(
  ctx: Ctx,
  scope: MessageScope,
  messageId: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .delete(schema.messageHidden)
    .where(
      and(
        eq(schema.messageHidden.scope, scope),
        eq(schema.messageHidden.messageId, messageId),
      ),
    );
}


// ---------------------------------------------------------------------------
// The trash bin (kôš)
// ---------------------------------------------------------------------------
// Deleting a message, photo/video or gift card from a 1:1 chat moves
// it into the deleter's trash bin instead of erasing it on the spot.
// The bin empties itself: every item is purged for good 24 hours
// after it was deleted — lazily whenever the bin is read or a new
// item lands in it, and hourly by the scheduled purgeExpiredTrash
// action, so nothing stays in the bin longer than a day.

const TRASH_TTL_MS = 24 * 60 * 60 * 1000;

// Owner's rule (11 Dec 2026): everything people write and send each
// other — text messages, photos and videos — is deleted by the
// system automatically 24 hours after it was sent, in 1:1 chats and
// in the room alike (hotel rooms already worked this way). That is
// why every chat carries the warning to download a photo or video
// into one's own gallery within 24 hours. A plain banknote gift
// card stays in the chat as the visible record of the gift; its
// payment records and coin balances live in their own tables and
// are never touched by this purge either way.
const CHAT_MEDIA_TTL_MS = 24 * 60 * 60 * 1000;

async function purgeExpiredChatMedia(ctx: Ctx): Promise<number> {
  const db = ctx.db<typeof schema>();
  const cutoff = new Date(Date.now() - CHAT_MEDIA_TTL_MS);
  const rows = await db
    .select()
    .from(schema.messages)
    .where(
      and(
        lt(schema.messages.createdAt, cutoff),
        or(
          ne(schema.messages.kind, "gift"),
          sql`${schema.messages.mediaBlobKey} IS NOT NULL`,
        ),
      ),
    );
  for (const row of rows) {
    if (row.mediaBlobKey) {
      try {
        await ctx.blobs.delete(row.mediaBlobKey);
      } catch {
        // bytes already gone — the row still goes
      }
    }
    await db
      .delete(schema.messages)
      .where(eq(schema.messages.id, row.id));
    await clearHiddenMarks(ctx, "chat", row.id);
  }
  const roomRows = await db
    .select({ id: schema.roomMessages.id })
    .from(schema.roomMessages)
    .where(
      and(
        lt(schema.roomMessages.createdAt, cutoff),
        ne(schema.roomMessages.kind, "gift"),
      ),
    );
  for (const row of roomRows) {
    await db
      .delete(schema.roomMessages)
      .where(eq(schema.roomMessages.id, row.id));
    await clearHiddenMarks(ctx, "room", row.id);
  }
  return rows.length + roomRows.length;
}

// Purges trash items whose 24 hours are up (all users, or one user's
// when userId is given). A purged item's photo bytes are deleted
// only when the original message row is gone — somebody else's
// photo deleted "for me" still belongs to their chat.
async function purgeExpiredTrash(
  ctx: Ctx,
  userId?: number,
): Promise<number> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  const expired = await db
    .select()
    .from(schema.messageTrash)
    .where(
      userId != null
        ? and(
            eq(schema.messageTrash.userId, userId),
            lt(schema.messageTrash.expiresAt, now),
          )
        : lt(schema.messageTrash.expiresAt, now),
    );
  for (const item of expired) {
    if (item.mediaBlobKey) {
      const original = await db
        .select({ id: schema.messages.id })
        .from(schema.messages)
        .where(eq(schema.messages.id, item.messageId))
        .limit(1);
      if (original.length === 0) {
        try {
          await ctx.blobs.delete(item.mediaBlobKey);
        } catch {
          // Bytes already gone — the trash row still goes.
        }
      }
    }
    await db
      .delete(schema.messageTrash)
      .where(eq(schema.messageTrash.id, item.id));
  }
  return expired.length;
}

// Moves a deleted chat message into the deleter's trash bin as a
// snapshot that expires in 24 hours.
async function moveMessageToTrash(
  ctx: Ctx,
  userId: number,
  row: {
    id: number;
    contactId: number;
    senderName: string | null;
    kind: "text" | "gift" | "media";
    body: string;
    giftName: string | null;
    mediaBlobKey: string | null;
    mediaType: "photo" | "video" | null;
  },
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await purgeExpiredTrash(ctx, userId);
  const contactRows = await db
    .select({ name: schema.contacts.name })
    .from(schema.contacts)
    .where(eq(schema.contacts.id, row.contactId))
    .limit(1);
  const now = new Date();
  await db.insert(schema.messageTrash).values({
    userId,
    scope: "chat",
    messageId: row.id,
    contactName: contactRows[0]?.name ?? null,
    senderName: row.senderName,
    kind: row.kind,
    body: row.body,
    giftName: row.giftName,
    mediaBlobKey: row.mediaBlobKey,
    mediaType: row.mediaType,
    deletedAt: now,
    expiresAt: new Date(now.getTime() + TRASH_TTL_MS),
  });
}

// ---------------------------------------------------------------------------
// Connection request helpers
// ---------------------------------------------------------------------------

// How the signed-in user stands with another registered user:
// - "friends": a request between the two of them was accepted —
//   they can chat, call and gift.
// - "request_sent": my request is still waiting for their answer.
// - "request_received": their request is waiting for my answer.
// - "none": no request yet (or the last one was declined).
type Relation = "none" | "request_sent" | "request_received" | "friends";

const RELATION_PRIORITY: Record<Relation, number> = {
  none: 0,
  request_sent: 1,
  request_received: 1,
  friends: 2,
};

// Loads the relation of the signed-in user to every other user they
// have ever exchanged a request with, keyed by the other user's id.
async function loadRelations(
  ctx: Ctx,
  me: UserRow,
): Promise<Map<number, { relation: Relation; requestId: number | null }>> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.friendRequests)
    .where(
      or(
        eq(schema.friendRequests.requesterUserId, me.id),
        eq(schema.friendRequests.addresseeUserId, me.id),
      ),
    );
  const result = new Map<
    number,
    { relation: Relation; requestId: number | null }
  >();
  for (const r of rows) {
    const otherId =
      r.requesterUserId === me.id ? r.addresseeUserId : r.requesterUserId;
    let candidate: { relation: Relation; requestId: number | null } = {
      relation: "none",
      requestId: null,
    };
    if (r.status === "accepted") {
      candidate = { relation: "friends", requestId: null };
    } else if (r.status === "pending") {
      candidate =
        r.requesterUserId === me.id
          ? { relation: "request_sent", requestId: r.id }
          : { relation: "request_received", requestId: r.id };
    }
    const current = result.get(otherId);
    if (
      !current ||
      RELATION_PRIORITY[candidate.relation] >
        RELATION_PRIORITY[current.relation]
    ) {
      result.set(otherId, candidate);
    }
  }
  return result;
}

// Maps registered users to the people-list shape: the shared contact
// for each person (when one exists) plus the relation described above.
// The relation comes from the requests between the two people ONLY:
// a shared contact standing for someone proves some pair connected
// with them once, not that I did — counting it as "friends" for
// everyone let any stranger see (and instantly "connect" with) even
// a private account as soon as one other person had accepted them.
// The contact id is handed out only to actual friends, so a stranger
// cannot open the chat from the search result either.
async function peopleWithRelations(
  ctx: Ctx,
  me: UserRow,
  users: UserRow[],
): Promise<z.infer<typeof personShape>[]> {
  const db = ctx.db<typeof schema>();
  const allContacts = await db.select().from(schema.contacts);
  const contactIdByName = new Map<string, number>();
  for (const c of allContacts) {
    const key = foldName(c.name);
    if (!contactIdByName.has(key)) contactIdByName.set(key, c.id);
  }
  const relations = await loadRelations(ctx, me);
  const photos = await photoUrlsByUserId(ctx, users);
  const myModeration = await db
    .select()
    .from(schema.profileModeration)
    .where(eq(schema.profileModeration.userId, me.id));
  const moderationByTarget = new Map<number, Set<ModerationKind>>();
  for (const row of myModeration) {
    const set = moderationByTarget.get(row.targetUserId) ?? new Set();
    set.add(row.kind);
    moderationByTarget.set(row.targetUserId, set);
  }
  const introByRequest = new Map<number, string[]>();
  const pendingIds = [...relations.values()]
    .map((r) => r.requestId)
    .filter((id): id is number => id != null);
  if (pendingIds.length > 0) {
    const introRows = await db
      .select()
      .from(schema.friendRequestMessages)
      .where(inArray(schema.friendRequestMessages.requestId, pendingIds))
      .orderBy(asc(schema.friendRequestMessages.id));
    for (const row of introRows) {
      const list = introByRequest.get(row.requestId) ?? [];
      list.push(row.body);
      introByRequest.set(row.requestId, list);
    }
  }
  return users.map((u) => {
    const rel = relations.get(u.id);
    const relation: Relation = rel?.relation ?? "none";
    const contactId =
      relation === "friends"
        ? (contactIdByName.get(foldName(u.name)) ?? null)
        : null;
    return {
      id: u.id,
      name: u.name,
      color: u.color,
      photoUrl: photos.get(u.id) ?? null,
      online: isOnline(u),
      ...profileOf(u),
      contactId,
      relation,
      requestId:
        relation === "request_received" ? (rel?.requestId ?? null) : null,
      requestMessages:
        rel?.requestId != null
          ? (introByRequest.get(rel.requestId) ?? [])
          : [],
      blockedByMe: moderationByTarget.get(u.id)?.has("block") ?? false,
      restrictedByMe:
        moderationByTarget.get(u.id)?.has("restrict") ?? false,
    };
  });
}

// At most this many introductory messages may be written with a
// connection request before the other person accepts it.
const REQUEST_MESSAGE_LIMIT = 3;

// On acceptance the introductory messages move into the new chat
// (under the contact standing for the person they were written to,
// exactly like a normal sent message) and the request copies are
// erased. On decline they are erased without ever reaching a chat.
async function settleRequestMessages(
  ctx: Ctx,
  request: { id: number; requesterUserId: number; requesterName: string },
  chatContactId: number | null,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.friendRequestMessages)
    .where(eq(schema.friendRequestMessages.requestId, request.id))
    .orderBy(asc(schema.friendRequestMessages.id));
  if (chatContactId != null) {
    for (const row of rows) {
      await db.insert(schema.messages).values({
        contactId: chatContactId,
        sender: "me",
        senderUserId: request.requesterUserId,
        senderName: request.requesterName,
        kind: "text",
        body: row.body,
      });
    }
  }
  if (rows.length > 0) {
    await db
      .delete(schema.friendRequestMessages)
      .where(eq(schema.friendRequestMessages.requestId, request.id));
  }
}

async function requireCallSession(
  ctx: Ctx,
  sessionId: number,
): Promise<CallSessionRow> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.callSessions)
    .where(eq(schema.callSessions.id, sessionId));
  const session = rows[0];
  if (!session) throw new Error("Hovor sa nenašiel.");
  return session;
}

// The callee side of a call is the PERSON, not one account row: a
// person registered twice (e-mail once, Google later) has twin
// accounts with the same name, and the phone in their hand may be
// signed in on either. A call addressed to one twin must ring the
// other twin too, otherwise chat works (it is keyed by the shared
// contact name) while the phone never rings. Name alone is NOT
// identity, though: a same-name account counts as the callee only
// when it is an accepted friend of the caller — a stranger who
// registers with somebody else's name can never see, answer or
// intercept their calls. Whoever answers claims the session
// (answerCall rewrites calleeUserId).
async function areAcceptedFriends(
  ctx: Ctx,
  aId: number,
  bId: number,
): Promise<boolean> {
  if (aId === bId) return false;
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ id: schema.friendRequests.id })
    .from(schema.friendRequests)
    .where(
      and(
        eq(schema.friendRequests.status, "accepted"),
        or(
          and(
            eq(schema.friendRequests.requesterUserId, aId),
            eq(schema.friendRequests.addresseeUserId, bId),
          ),
          and(
            eq(schema.friendRequests.requesterUserId, bId),
            eq(schema.friendRequests.addresseeUserId, aId),
          ),
        ),
      ),
    );
  return rows.length > 0;
}

async function isCallCallee(
  ctx: Ctx,
  session: CallSessionRow,
  me: { id: number; name: string },
): Promise<boolean> {
  if (session.calleeUserId === me.id) return true;
  if (
    session.callerUserId === me.id ||
    foldName(session.calleeName) !== foldName(me.name)
  ) {
    return false;
  }
  return areAcceptedFriends(ctx, session.callerUserId, me.id);
}

async function isCallParty(
  ctx: Ctx,
  session: CallSessionRow,
  me: { id: number; name: string },
): Promise<boolean> {
  return session.callerUserId === me.id || (await isCallCallee(ctx, session, me));
}

async function requireCallParty(
  ctx: Ctx,
  session: CallSessionRow,
  me: { id: number; name: string },
): Promise<void> {
  if (!(await isCallParty(ctx, session, me))) {
    throw new Error("K tomuto hovoru nemáš prístup.");
  }
}

// A ringing call nobody answered within the ring timeout becomes a
// missed call. Applied lazily whenever a session is read.
async function expireRinging(
  ctx: Ctx,
  session: CallSessionRow,
): Promise<CallSessionRow> {
  if (
    session.status === "ringing" &&
    Date.now() - session.createdAt.getTime() > RING_TIMEOUT_MS
  ) {
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.callSessions)
      .set({ status: "missed", updatedAt: new Date() })
      .where(eq(schema.callSessions.id, session.id));
    return { ...session, status: "missed" };
  }
  return session;
}

// Ends a call session for everyone, with everything attached to it:
// pending invitations are cancelled, added participants and their
// signals are removed, and a live broadcast of the call ends too.
// Shared by hanging up (endCallSession) and by startCall clearing
// a previous session that would otherwise block the new call.
async function endCallSessionRow(
  ctx: Ctx,
  session: CallSessionRow,
  next: "ended" | "cancelled" | "declined",
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .update(schema.callSessions)
    .set({ status: next, updatedAt: new Date() })
    .where(eq(schema.callSessions.id, session.id));
  await db
    .update(schema.callInvites)
    .set({ status: "cancelled", respondedAt: new Date() })
    .where(
      and(
        eq(schema.callInvites.sessionId, session.id),
        eq(schema.callInvites.status, "pending"),
      ),
    );
  await db
    .delete(schema.callParticipants)
    .where(eq(schema.callParticipants.sessionId, session.id));
  await db
    .delete(schema.callGroupSignals)
    .where(eq(schema.callGroupSignals.sessionId, session.id));
  const liveRows = await db
    .select()
    .from(schema.liveBroadcasts)
    .where(
      and(
        eq(schema.liveBroadcasts.sessionId, session.id),
        eq(schema.liveBroadcasts.status, "live"),
      ),
    );
  for (const liveRow of liveRows) {
    await endLiveBroadcastRow(ctx, liveRow);
  }
  ctx.invalidateQueries();
}

// ---------------------------------------------------------------------------
// Push upozornenia (Web Push) — a call rings even when Ediechatt is
// closed or the phone is locked.
//
// How it works, end to end:
//  - The phone's browser subscribes through its PushManager (client:
//    push.ts) after the person allows notifications; the subscription
//    (push-service endpoint + encryption keys) is stored per user in
//    push_subscriptions (savePushSubscription).
//  - The moment a call starts ringing (startCall / inviteToCall), the
//    server sends an encrypted push to every phone of the callee. The
//    push service (Google FCM on Android, Mozilla, Apple) wakes the
//    phone's service worker (client/public/sw.js), which shows a
//    system notification with the caller's name and vibration — even
//    with Ediechatt fully closed. Tapping it opens Ediechatt, where
//    the full-screen Prijať / Odmietnuť overlay is already ringing.
//  - Encryption is RFC 8291 (aes128gcm) and sender authentication is
//    VAPID (RFC 8292), implemented directly on WebCrypto — no extra
//    library, so the same code runs here and on the standalone
//    server. The VAPID key pair is generated once and kept in the
//    database (app_settings), never in the source code: the private
//    half must not be published with the code.
//  - Push is best-effort by design: every failure is swallowed, so a
//    dead push service can never break or delay a call beyond a short
//    timeout, and the in-app ringing (polling + overlay) keeps working
//    exactly as before. Subscriptions the push service reports gone
//    (404/410) are deleted.
// Honest limit of a web app: the notification carries the phone's
// system notification sound and vibration, not the person's chosen
// Ediechatt ringtone — that starts the moment they tap and the app
// opens. No web API can ring a locked phone like a native call.
// ---------------------------------------------------------------------------

interface PushPayload {
  title: string;
  body: string;
  tag: string;
  kind: "incoming-call" | "call-invite" | "live-duel" | "test";
}

interface VapidKeys {
  /** base64url uncompressed P-256 public key — the client's
   *  applicationServerKey. */
  publicKey: string;
  /** base64url PKCS8 private key. Server-only, stored in the DB. */
  privateKey: string;
}

const PUSH_VAPID_SETTINGS_KEY = "pushVapidKeys";
// Identifies Ediechatt to the push services in the VAPID token (the
// "sub" claim). An https URL of the app itself, so no personal
// e-mail address is handed to Google/Mozilla/Apple.
const PUSH_VAPID_SUBJECT = "https://edie-chatt.onrender.com/";

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary)
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function base64UrlDecode(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pushHkdf(
  ikm: Uint8Array,
  salt: Uint8Array,
  info: Uint8Array,
  bits: number,
): Promise<Uint8Array> {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, [
    "deriveBits",
  ]);
  const derived = await crypto.subtle.deriveBits(
    { name: "HKDF", hash: "SHA-256", salt, info },
    key,
    bits,
  );
  return new Uint8Array(derived);
}

/** The server's VAPID key pair, generated once and stored in the
 *  database. The insert-then-reread dance makes two simultaneous
 *  first calls converge on the same pair. */
async function getVapidKeys(ctx: Ctx): Promise<VapidKeys> {
  const db = ctx.db<typeof schema>();
  const read = async (): Promise<VapidKeys | null> => {
    const rows = await db
      .select()
      .from(schema.appSettings)
      .where(eq(schema.appSettings.key, PUSH_VAPID_SETTINGS_KEY));
    const row = rows[0];
    if (!row) return null;
    try {
      const parsed = JSON.parse(row.value) as Partial<VapidKeys>;
      if (
        typeof parsed.publicKey === "string" &&
        typeof parsed.privateKey === "string"
      ) {
        return { publicKey: parsed.publicKey, privateKey: parsed.privateKey };
      }
    } catch {
      // corrupted row — regenerate below
    }
    return null;
  };
  const existing = await read();
  if (existing) return existing;
  const pair = await crypto.subtle.generateKey(
    { name: "ECDSA", namedCurve: "P-256" },
    true,
    ["sign", "verify"],
  );
  const publicRaw = new Uint8Array(
    await crypto.subtle.exportKey("raw", pair.publicKey),
  );
  const privatePkcs8 = new Uint8Array(
    await crypto.subtle.exportKey("pkcs8", pair.privateKey),
  );
  const keys: VapidKeys = {
    publicKey: base64UrlEncode(publicRaw),
    privateKey: base64UrlEncode(privatePkcs8),
  };
  await db
    .insert(schema.appSettings)
    .values({ key: PUSH_VAPID_SETTINGS_KEY, value: JSON.stringify(keys) })
    .onConflictDoNothing();
  return (await read()) ?? keys;
}

/** RFC 8292 VAPID Authorization header value for one push endpoint. */
async function vapidAuthorization(
  endpoint: string,
  keys: VapidKeys,
): Promise<string> {
  const encodeJson = (value: unknown) =>
    base64UrlEncode(new TextEncoder().encode(JSON.stringify(value)));
  const unsigned =
    `${encodeJson({ typ: "JWT", alg: "ES256" })}.` +
    encodeJson({
      aud: new URL(endpoint).origin,
      exp: Math.floor(Date.now() / 1000) + 12 * 3600,
      sub: PUSH_VAPID_SUBJECT,
    });
  const signingKey = await crypto.subtle.importKey(
    "pkcs8",
    base64UrlDecode(keys.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  const signature = new Uint8Array(
    await crypto.subtle.sign(
      { name: "ECDSA", hash: "SHA-256" },
      signingKey,
      new TextEncoder().encode(unsigned),
    ),
  );
  return `vapid t=${unsigned}.${base64UrlEncode(signature)}, k=${keys.publicKey}`;
}

/** RFC 8291 aes128gcm encryption of one push payload for one
 *  subscription (the phone's p256dh public key + auth secret). */
async function encryptPushPayload(
  p256dh: string,
  auth: string,
  plaintext: string,
): Promise<Uint8Array> {
  const uaPublic = base64UrlDecode(p256dh);
  const authSecret = base64UrlDecode(auth);
  const ephemeral = await crypto.subtle.generateKey(
    { name: "ECDH", namedCurve: "P-256" },
    true,
    ["deriveBits"],
  );
  const asPublic = new Uint8Array(
    await crypto.subtle.exportKey("raw", ephemeral.publicKey),
  );
  const uaKey = await crypto.subtle.importKey(
    "raw",
    uaPublic,
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits(
      { name: "ECDH", public: uaKey },
      ephemeral.privateKey,
      256,
    ),
  );
  const enc = new TextEncoder();
  const keyInfo = new Uint8Array([
    ...enc.encode("WebPush: info"),
    0,
    ...uaPublic,
    ...asPublic,
  ]);
  const ikm = await pushHkdf(ecdhSecret, authSecret, keyInfo, 256);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await pushHkdf(
    ikm,
    salt,
    new Uint8Array([...enc.encode("Content-Encoding: aes128gcm"), 0]),
    128,
  );
  const nonce = await pushHkdf(
    ikm,
    salt,
    new Uint8Array([...enc.encode("Content-Encoding: nonce"), 0]),
    96,
  );
  const aesKey = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, [
    "encrypt",
  ]);
  // One record: payload + the 0x02 last-record padding delimiter.
  const record = new Uint8Array([...enc.encode(plaintext), 2]);
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, aesKey, record),
  );
  const header = new Uint8Array(21 + asPublic.length);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, 4096);
  header[20] = asPublic.length;
  header.set(asPublic, 21);
  return new Uint8Array([...header, ...ciphertext]);
}

/**
 * Sends one push notification to every phone the user allowed
 * notifications on. Returns how many push services accepted it,
 * plus the push service's answer for every phone that refused
 * (HTTP status; 0 = the push service was never reached) — the test
 * button in Settings shows that code, so a failed test says why
 * instead of a bare "nefunguje". Never throws: push must not break
 * the call/message that triggered it. `ttlSeconds` bounds how long
 * the push service keeps trying — for a ringing call that is the
 * ring timeout, so a phone that comes back online later is not
 * rung for a call that already ended.
 */
async function sendPushToUser(
  ctx: Ctx,
  userId: number,
  payload: PushPayload,
  options: { ttlSeconds: number; topic: string },
): Promise<{ sent: number; failures: number[] }> {
  try {
    const db = ctx.db<typeof schema>();
    const subscriptions = await db
      .select()
      .from(schema.pushSubscriptions)
      .where(eq(schema.pushSubscriptions.userId, userId));
    if (subscriptions.length === 0) return { sent: 0, failures: [] };
    const keys = await getVapidKeys(ctx);
    const body = JSON.stringify(payload);
    let sent = 0;
    const failures: number[] = [];
    await Promise.all(
      subscriptions.map(async (sub) => {
        try {
          const encrypted = await encryptPushPayload(
            sub.p256dh,
            sub.auth,
            body,
          );
          const response = await fetch(sub.endpoint, {
            method: "POST",
            headers: {
              Authorization: await vapidAuthorization(sub.endpoint, keys),
              "Content-Encoding": "aes128gcm",
              "Content-Type": "application/octet-stream",
              TTL: String(options.ttlSeconds),
              Urgency: "high",
              Topic: options.topic,
            },
            body: encrypted,
            signal: AbortSignal.timeout(8_000),
          });
          if (response.status === 404 || response.status === 410) {
            // The phone unsubscribed or the subscription expired —
            // forget it so it is never tried again.
            failures.push(response.status);
            await db
              .delete(schema.pushSubscriptions)
              .where(eq(schema.pushSubscriptions.id, sub.id));
          } else if (response.ok) {
            sent++;
          } else {
            failures.push(response.status);
          }
        } catch {
          // One dead endpoint must not stop the others.
          failures.push(0);
        }
      }),
    );
    return { sent, failures };
  } catch {
    return { sent: 0, failures: [0] };
  }
}

/** Push for a call that just started ringing (startCall). */
async function pushIncomingCall(
  ctx: Ctx,
  calleeUserId: number,
  callerName: string,
  type: "video" | "voice",
  sessionId: number,
): Promise<void> {
  await sendPushToUser(
    ctx,
    calleeUserId,
    {
      title: callerName,
      body:
        type === "video"
          ? "Videohovor — ťukni a prijmi hovor"
          : "Hlasový hovor — ťukni a prijmi hovor",
      tag: `ediechatt-call-${sessionId}`,
      kind: "incoming-call",
    },
    {
      ttlSeconds: Math.floor(RING_TIMEOUT_MS / 1000),
      topic: `call-${sessionId}`,
    },
  );
}

/**
 * The moment a duel starts, the system itself tells the friends
 * of BOTH broadcasters that they are broadcasting now — "Tony
 * práve vysiela duel s Ivanom" — as a push notification on every
 * phone they allowed notifications on, so nobody has to write
 * around inviting people. Friends are the accepted connections
 * of either duellist (the duellists themselves are not told —
 * they are in it); people who blocked either duellist, or whom
 * either duellist blocked, are never told. Best-effort like
 * every push: a dead endpoint can never delay or break the duel.
 */
async function pushDuelStartedToFriends(
  ctx: Ctx,
  duel: {
    id: number;
    challengerUserId: number;
    opponentUserId: number;
    durationMinutes: number;
  },
): Promise<void> {
  try {
    const db = ctx.db<typeof schema>();
    const duellistIds = [duel.challengerUserId, duel.opponentUserId];
    const [users, requests, moderation] = await Promise.all([
      db.select().from(schema.users).where(inArray(schema.users.id, duellistIds)),
      db
        .select()
        .from(schema.friendRequests)
        .where(eq(schema.friendRequests.status, "accepted")),
      db
        .select()
        .from(schema.profileModeration)
        .where(eq(schema.profileModeration.kind, "block")),
    ]);
    const nameOf = (id: number) =>
      users.find((u) => u.id === id)?.name ?? "";
    const challengerName = nameOf(duel.challengerUserId);
    const opponentName = nameOf(duel.opponentUserId);
    const blockedWithDuellist = new Set<number>();
    for (const m of moderation) {
      if (duellistIds.includes(m.userId)) blockedWithDuellist.add(m.targetUserId);
      if (duellistIds.includes(m.targetUserId)) blockedWithDuellist.add(m.userId);
    }
    const friendIds = new Set<number>();
    for (const r of requests) {
      if (duellistIds.includes(r.requesterUserId)) {
        friendIds.add(r.addresseeUserId);
      }
      if (duellistIds.includes(r.addresseeUserId)) {
        friendIds.add(r.requesterUserId);
      }
    }
    for (const id of duellistIds) friendIds.delete(id);
    for (const id of blockedWithDuellist) friendIds.delete(id);
    if (friendIds.size === 0) return;
    await Promise.all(
      [...friendIds].map((friendId) =>
        sendPushToUser(
          ctx,
          friendId,
          {
            title: `${challengerName} práve vysiela duel`,
            body: `${challengerName} a ${opponentName} práve vysielajú duel na ${duel.durationMinutes} minút — ťukni a pozeraj, píš komentáre a posielaj darčeky.`,
            tag: `ediechatt-duel-${duel.id}`,
            kind: "live-duel",
          },
          {
            // Kept only while the duel can still be running, so a
            // phone that comes back later is not told about a
            // duel that already ended.
            ttlSeconds: duel.durationMinutes * 60,
            topic: `duel-${duel.id}`,
          },
        ),
      ),
    );
  } catch {
    // Telling the friends must never break the duel itself.
  }
}

/** Push for an invitation to join a running call (inviteToCall). */
async function pushCallInvite(
  ctx: Ctx,
  inviteeUserId: number,
  inviterName: string,
  inviteId: number,
): Promise<void> {
  await sendPushToUser(
    ctx,
    inviteeUserId,
    {
      title: inviterName,
      body: "Pozýva ťa do hovoru — ťukni a pridaj sa",
      tag: `ediechatt-invite-${inviteId}`,
      kind: "call-invite",
    },
    {
      ttlSeconds: Math.floor(CALL_INVITE_TIMEOUT_MS / 1000),
      topic: `invite-${inviteId}`,
    },
  );
}

// ---------------------------------------------------------------------------
// Adding people to a running call (invites + group participants)
// ---------------------------------------------------------------------------

// How long an invitation to join a running call waits for an answer.
const CALL_INVITE_TIMEOUT_MS = 60_000;
// An added participant not seen for this long has left the call.
const CALL_PARTICIPANT_STALE_MS = 15_000;

type CallInviteRow = typeof schema.callInvites.$inferSelect;

// True when the user takes part in the call: the original caller or
// callee, or an added participant with a live presence row.
async function isCallParticipant(
  ctx: Ctx,
  session: CallSessionRow,
  userId: number,
): Promise<boolean> {
  if (session.callerUserId === userId || session.calleeUserId === userId) {
    return true;
  }
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.callParticipants)
    .where(
      and(
        eq(schema.callParticipants.sessionId, session.id),
        eq(schema.callParticipants.userId, userId),
      ),
    );
  return rows.length > 0;
}

async function requireCallParticipant(
  ctx: Ctx,
  session: CallSessionRow,
  userId: number,
): Promise<void> {
  if (!(await isCallParticipant(ctx, session, userId))) {
    throw new Error("K tomuto hovoru nemáš prístup.");
  }
}

// ---------------------------------------------------------------------------
// Live broadcast of a video call ("Prepnúť videohovor na live")
// ---------------------------------------------------------------------------
//
// During a 1:1 video call the two people can agree to switch the
// call to a public live broadcast, like TikTok: one proposes it,
// the other accepts, and only then do other people see it in the
// friends room (the one room of Ediechatt), watch both people,
// write comments, send banknote gifts and join the window
// (okienko) as guests. During the live broadcast the two people
// can switch back to the private video call at any time
// ("Prepnúť späť na videohovor") — the broadcast ends and the call
// goes on between the two of them only.

type LiveBroadcastRow = typeof schema.liveBroadcasts.$inferSelect;

// How long a live broadcast survives without a publisher heartbeat,
// and how long a viewer counts as watching without polling.
const LIVE_STALE_MS = 20_000;
const LIVE_VIEWER_STALE_MS = 15_000;
// At most this many guests in the window at once.
const LIVE_MAX_GUESTS = 4;

async function endLiveBroadcastRow(
  ctx: Ctx,
  live: LiveBroadcastRow,
): Promise<LiveBroadcastRow> {
  if (live.status === "ended") return live;
  const db = ctx.db<typeof schema>();
  // A duel inside this broadcast settles with it: a running duel
  // finishes with the score as it stands, an unanswered proposal is
  // cancelled — nobody is left duelling in a broadcast that is over.
  await settleLiveDuelOnLiveEnd(ctx, live.id);
  const endedAt = new Date();
  await db
    .update(schema.liveBroadcasts)
    .set({ status: "ended", endedAt })
    .where(eq(schema.liveBroadcasts.id, live.id));
  await db
    .delete(schema.liveViewers)
    .where(eq(schema.liveViewers.liveId, live.id));
  await db
    .delete(schema.liveSignals)
    .where(eq(schema.liveSignals.liveId, live.id));
  ctx.invalidateQueries();
  return { ...live, status: "ended", endedAt };
}

// A live broadcast whose publishers stopped heartbeating (call
// screen closed, phone died) ends itself lazily on read.
async function expireStaleLive(
  ctx: Ctx,
  live: LiveBroadcastRow,
): Promise<LiveBroadcastRow> {
  if (
    live.status === "live" &&
    Date.now() - live.lastSeenAt.getTime() > LIVE_STALE_MS
  ) {
    return endLiveBroadcastRow(ctx, live);
  }
  return live;
}

async function liveBroadcastById(
  ctx: Ctx,
  liveId: number,
): Promise<LiveBroadcastRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveBroadcasts)
    .where(eq(schema.liveBroadcasts.id, liveId));
  const row = rows[0];
  if (!row) return null;
  return expireStaleLive(ctx, row);
}

async function liveBroadcastForSession(
  ctx: Ctx,
  sessionId: number,
): Promise<LiveBroadcastRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveBroadcasts)
    .where(
      and(
        eq(schema.liveBroadcasts.sessionId, sessionId),
        eq(schema.liveBroadcasts.status, "live"),
      ),
    )
    .orderBy(desc(schema.liveBroadcasts.id));
  const row = rows[0];
  if (!row) return null;
  const fresh = await expireStaleLive(ctx, row);
  return fresh.status === "live" ? fresh : null;
}

function isLivePublisher(live: LiveBroadcastRow, userId: number): boolean {
  return live.hostUserId === userId || live.partnerUserId === userId;
}

// ---------------------------------------------------------------------------
// Duel (duel / súboj) inside a live broadcast
// ---------------------------------------------------------------------------
//
// This is what sets Ediechatt duels apart from the others: the two
// people in the live video call agree between themselves how long
// the duel lasts. There are four time limits to choose from —
// 5, 10, 15 and 20 minutes. One of them proposes a limit, the other
// accepts or declines it, and only after acceptance does the duel
// start and the countdown run. While it runs, viewers send banknote
// gifts to either person; the gift value each of them receives
// during the duel is their score, and when the time is up the
// higher score wins (equal scores are a draw) and is marked WIN
// on screen. The duel coins are held while the duel runs and move
// into each duellist's Bankomat account only when it ends — the
// winner's and the loser's alike (see settleLiveDuelCoins).

type LiveDuelRow = typeof schema.liveDuels.$inferSelect;

// The four duel time limits the two people choose between, minutes.
export const LIVE_DUEL_DURATIONS = [5, 10, 15, 20] as const;
// How long a duel proposal waits for the other person's answer.
const LIVE_DUEL_PROPOSAL_MS = 120_000;

// Each duellist's score, in coins (mince): the full coin value
// of every gift sent to them between the duel's start and its
// end, added up gift by gift. EVERY gift counts — from viewers,
// from guests and from the other duellist alike (the owner asked
// that each gift be credited visibly at the top of the screen,
// so everyone sees the coins being added by each name). The
// score is the gift's face value in coins (a 10 EUR banknote
// adds 1,000 mincí); what the recipient is credited in their
// Bankomat stays the value minus the founder's flat 3.50 EUR
// share, as brilianty, exactly as before — only the moment
// changed: duel coins are transferred after the duel ends.
async function liveDuelScores(
  ctx: Ctx,
  duel: LiveDuelRow,
  bound?: Date,
): Promise<{ challenger: number; opponent: number }> {
  if (!duel.startedAt) return { challenger: 0, opponent: 0 };
  const startedAt = duel.startedAt;
  const endBound = bound ?? duel.finishedAt ?? duel.endsAt ?? new Date();
  const db = ctx.db<typeof schema>();
  const giftRows = await db
    .select()
    .from(schema.liveGifts)
    .where(eq(schema.liveGifts.liveId, duel.liveId));
  let challenger = 0;
  let opponent = 0;
  for (const g of giftRows) {
    const at = g.createdAt.getTime();
    if (at < startedAt.getTime() || at > endBound.getTime()) continue;
    if (g.recipientUserId === duel.challengerUserId) challenger += g.coins;
    else if (g.recipientUserId === duel.opponentUserId) opponent += g.coins;
  }
  return { challenger, opponent };
}

// The coins move only when the duel is over (owner, 12 Dec 2026):
// a gift sent during a duel is held, not credited at once, and the
// moment the duel ends — time up, ended early, or the live itself
// ends — each duellist's held coins are transferred into their own
// Bankomat account: the winner marked WIN and the person who lost
// alike, each gets their own gifts' value minus the founder's
// flat share per gift, exactly as a live gift outside a duel is
// credited. Every held gift is claimed by stamping its creditedAt
// in the same statement that checks it is still unstamped, so two
// phones settling the same duel at the same moment can never pay
// the same gift twice. The transfer lands in each person's
// transaction history and the totals are stored on the duel, so
// the screen can show under the WIN what reached each Bankomat.
async function settleLiveDuelCoins(
  ctx: Ctx,
  duel: LiveDuelRow,
): Promise<LiveDuelRow> {
  const db = ctx.db<typeof schema>();
  const held = await db
    .select()
    .from(schema.liveGifts)
    .where(
      and(
        eq(schema.liveGifts.duelId, duel.id),
        isNull(schema.liveGifts.creditedAt),
      ),
    );
  if (held.length === 0) {
    if (duel.settledAt) return duel;
    const settledAt = new Date();
    await db
      .update(schema.liveDuels)
      .set({ settledAt })
      .where(
        and(
          eq(schema.liveDuels.id, duel.id),
          isNull(schema.liveDuels.settledAt),
        ),
      );
    return { ...duel, settledAt };
  }
  const settledAt = new Date();
  const byRecipient = new Map<number, number>();
  for (const g of held) {
    const claimed = await db
      .update(schema.liveGifts)
      .set({ creditedAt: settledAt })
      .where(
        and(
          eq(schema.liveGifts.id, g.id),
          isNull(schema.liveGifts.creditedAt),
        ),
      )
      .returning({ id: schema.liveGifts.id });
    if (claimed.length === 0) continue;
    const credit = Math.max(
      g.creditCoins ?? g.coins - GIFT_FOUNDER_EUR_CENTS,
      0,
    );
    byRecipient.set(
      g.recipientUserId,
      (byRecipient.get(g.recipientUserId) ?? 0) + credit,
    );
  }
  let challengerDelta = 0;
  let opponentDelta = 0;
  for (const [userId, credit] of byRecipient) {
    if (credit <= 0) continue;
    await creditBalance(ctx, userId, credit);
    const isWinner = duel.winnerUserId != null && userId === duel.winnerUserId;
    await db.insert(schema.transactions).values({
      userId,
      kind: "gift_received",
      label: isWinner
        ? "WIN v dueli — mince z duelu presunuté do bankomatu na účet"
        : "Duel skončil — mince z duelu presunuté do bankomatu na účet",
      coinsDelta: credit,
      eurCents: null,
    });
    if (userId === duel.challengerUserId) challengerDelta += credit;
    else if (userId === duel.opponentUserId) opponentDelta += credit;
  }
  const challengerCredited = duel.challengerCreditedCoins + challengerDelta;
  const opponentCredited = duel.opponentCreditedCoins + opponentDelta;
  await db
    .update(schema.liveDuels)
    .set({
      challengerCreditedCoins: sql`${schema.liveDuels.challengerCreditedCoins} + ${challengerDelta}`,
      opponentCreditedCoins: sql`${schema.liveDuels.opponentCreditedCoins} + ${opponentDelta}`,
      settledAt,
    })
    .where(eq(schema.liveDuels.id, duel.id));
  ctx.invalidateQueries();
  return {
    ...duel,
    challengerCreditedCoins: challengerCredited,
    opponentCreditedCoins: opponentCredited,
    settledAt,
  };
}

async function finishLiveDuelRow(
  ctx: Ctx,
  duel: LiveDuelRow,
  finishedAt: Date,
): Promise<LiveDuelRow> {
  const db = ctx.db<typeof schema>();
  if (duel.status === "finished") {
    // Already decided — only sweep any held gift that landed in
    // the same instant the duel ended, so no coin stays held.
    return settleLiveDuelCoins(ctx, duel);
  }
  const scores = await liveDuelScores(ctx, duel, finishedAt);
  const winnerUserId =
    scores.challenger > scores.opponent
      ? duel.challengerUserId
      : scores.opponent > scores.challenger
        ? duel.opponentUserId
        : null;
  // Only the caller that actually flips the duel to finished
  // decides the winner; a parallel poll that lost the race reads
  // the stored result instead of deciding it a second time.
  const flipped = await db
    .update(schema.liveDuels)
    .set({ status: "finished", winnerUserId, finishedAt })
    .where(
      and(
        eq(schema.liveDuels.id, duel.id),
        eq(schema.liveDuels.status, "active"),
      ),
    )
    .returning();
  const finishedRow = flipped[0];
  if (!finishedRow) {
    const rows = await db
      .select()
      .from(schema.liveDuels)
      .where(eq(schema.liveDuels.id, duel.id));
    const current = rows[0] ?? duel;
    return current.status === "finished"
      ? settleLiveDuelCoins(ctx, current)
      : current;
  }
  ctx.invalidateQueries();
  // The duel is over: the held coins now move into both
  // duellists' Bankomat accounts, winner and loser alike.
  return settleLiveDuelCoins(ctx, finishedRow);
}

// A proposal nobody answered in time expires; a duel whose time is
// up finishes itself lazily on read, with the score at the moment
// the limit ran out (gifts sent after that never count).
async function expireLiveDuel(
  ctx: Ctx,
  duel: LiveDuelRow,
): Promise<LiveDuelRow> {
  const now = Date.now();
  if (
    duel.status === "pending" &&
    now - duel.proposedAt.getTime() > LIVE_DUEL_PROPOSAL_MS
  ) {
    const db = ctx.db<typeof schema>();
    const finishedAt = new Date();
    await db
      .update(schema.liveDuels)
      .set({ status: "expired", finishedAt })
      .where(eq(schema.liveDuels.id, duel.id));
    ctx.invalidateQueries();
    return { ...duel, status: "expired", finishedAt };
  }
  if (duel.status === "active" && duel.endsAt && now >= duel.endsAt.getTime()) {
    return finishLiveDuelRow(ctx, duel, duel.endsAt);
  }
  if (duel.status === "finished") {
    // Sweep on read: a gift held in the same instant the duel
    // ended still reaches the Bankomat, so no coin stays held.
    // With nothing held this is one indexed lookup returning zero.
    return settleLiveDuelCoins(ctx, duel);
  }
  return duel;
}

// The broadcast's current duel — the newest one, whatever state it
// is in, so a finished duel's result stays visible until the two
// people agree on a new one.
async function latestLiveDuel(
  ctx: Ctx,
  liveId: number,
): Promise<LiveDuelRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveDuels)
    .where(eq(schema.liveDuels.liveId, liveId))
    .orderBy(desc(schema.liveDuels.id));
  const row = rows[0];
  if (!row) return null;
  return expireLiveDuel(ctx, row);
}

async function liveDuelById(
  ctx: Ctx,
  duelId: number,
): Promise<LiveDuelRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveDuels)
    .where(eq(schema.liveDuels.id, duelId));
  const row = rows[0];
  if (!row) return null;
  return expireLiveDuel(ctx, row);
}

// When the live broadcast ends, its duel ends with it.
async function settleLiveDuelOnLiveEnd(
  ctx: Ctx,
  liveId: number,
): Promise<void> {
  const duel = await latestLiveDuel(ctx, liveId);
  if (!duel) return;
  if (duel.status === "active") {
    await finishLiveDuelRow(ctx, duel, new Date());
  } else if (duel.status === "pending") {
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.liveDuels)
      .set({ status: "cancelled", finishedAt: new Date() })
      .where(eq(schema.liveDuels.id, duel.id));
    ctx.invalidateQueries();
  }
}

async function liveDuelShapeOf(
  ctx: Ctx,
  duel: LiveDuelRow | null,
  nameById?: Map<number, string>,
) {
  if (!duel) return null;
  let names = nameById;
  if (!names) {
    const db = ctx.db<typeof schema>();
    const rows = await db
      .select()
      .from(schema.users)
      .where(
        inArray(schema.users.id, [duel.challengerUserId, duel.opponentUserId]),
      );
    names = new Map(rows.map((u) => [u.id, u.name]));
  }
  const scores = await liveDuelScores(ctx, duel);
  const now = Date.now();
  const remainingSec =
    duel.status === "active" && duel.endsAt
      ? Math.max(0, Math.ceil((duel.endsAt.getTime() - now) / 1000))
      : duel.status === "pending"
        ? Math.max(
            0,
            Math.ceil(
              (duel.proposedAt.getTime() + LIVE_DUEL_PROPOSAL_MS - now) / 1000,
            ),
          )
        : 0;
  return {
    id: duel.id,
    liveId: duel.liveId,
    challengerUserId: duel.challengerUserId,
    challengerName: names.get(duel.challengerUserId) ?? "",
    opponentUserId: duel.opponentUserId,
    opponentName: names.get(duel.opponentUserId) ?? "",
    durationMinutes: duel.durationMinutes,
    status: duel.status,
    challengerScoreCoins: scores.challenger,
    opponentScoreCoins: scores.opponent,
    winnerUserId: duel.winnerUserId,
    winnerName:
      duel.winnerUserId != null ? (names.get(duel.winnerUserId) ?? "") : null,
    remainingSec,
    proposedAt: duel.proposedAt.toISOString(),
    startedAt: duel.startedAt?.toISOString() ?? null,
    endsAt: duel.endsAt?.toISOString() ?? null,
    finishedAt: duel.finishedAt?.toISOString() ?? null,
    challengerCreditedCoins: duel.challengerCreditedCoins,
    opponentCreditedCoins: duel.opponentCreditedCoins,
    settledAt: duel.settledAt?.toISOString() ?? null,
  };
}

// ---------------------------------------------------------------------------
// Agreeing to go live ("Prepnúť videohovor na live")
// ---------------------------------------------------------------------------
//
// There is only one room in Ediechatt — the friends room — where
// people video-call each other. The call switches to a live
// broadcast only when the two people in it agree: one proposes it,
// the other accepts or declines, and only after acceptance does the
// broadcast start for both. Nobody can put the other person on
// live alone.

type LiveProposalRow = typeof schema.liveProposals.$inferSelect;

// How long a live proposal waits for the other person's answer.
const LIVE_PROPOSAL_MS = 120_000;

async function expireLiveProposal(
  ctx: Ctx,
  proposal: LiveProposalRow,
): Promise<LiveProposalRow> {
  if (
    (proposal.status === "pending" &&
      Date.now() - proposal.proposedAt.getTime() > LIVE_PROPOSAL_MS) ||
    (proposal.status === "consented" &&
      proposal.respondedAt != null &&
      Date.now() - proposal.respondedAt.getTime() > LIVE_PROPOSAL_MS)
  ) {
    const db = ctx.db<typeof schema>();
    const respondedAt = new Date();
    await db
      .update(schema.liveProposals)
      .set({ status: "expired", respondedAt })
      .where(eq(schema.liveProposals.id, proposal.id));
    ctx.invalidateQueries();
    return { ...proposal, status: "expired", respondedAt };
  }
  return proposal;
}

async function latestLiveProposal(
  ctx: Ctx,
  sessionId: number,
): Promise<LiveProposalRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveProposals)
    .where(eq(schema.liveProposals.sessionId, sessionId))
    .orderBy(desc(schema.liveProposals.id));
  const row = rows[0];
  if (!row) return null;
  return expireLiveProposal(ctx, row);
}

async function liveProposalById(
  ctx: Ctx,
  proposalId: number,
): Promise<LiveProposalRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.liveProposals)
    .where(eq(schema.liveProposals.id, proposalId));
  const row = rows[0];
  if (!row) return null;
  return expireLiveProposal(ctx, row);
}

async function liveProposalShapeOf(
  ctx: Ctx,
  proposal: LiveProposalRow | null,
) {
  if (!proposal) return null;
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.users)
    .where(
      inArray(schema.users.id, [
        proposal.proposerUserId,
        proposal.partnerUserId,
      ]),
    );
  const names = new Map(rows.map((u) => [u.id, u.name]));
  return {
    id: proposal.id,
    sessionId: proposal.sessionId,
    proposerUserId: proposal.proposerUserId,
    proposerName: names.get(proposal.proposerUserId) ?? "",
    partnerUserId: proposal.partnerUserId,
    partnerName: names.get(proposal.partnerUserId) ?? "",
    status: proposal.status,
    liveId: proposal.liveId,
    proposedAt: proposal.proposedAt.toISOString(),
  };
}

// Everyone currently in a live broadcast: the two publishers, the
// guests in the window and the plain viewers whose heartbeat is
// fresh. Viewer names are not handed out — only publishers and
// guests are named, viewers are just counted.
async function liveParticipants(ctx: Ctx, live: LiveBroadcastRow) {
  const db = ctx.db<typeof schema>();
  const viewerRows = await db
    .select()
    .from(schema.liveViewers)
    .where(eq(schema.liveViewers.liveId, live.id));
  const now = Date.now();
  const active = viewerRows.filter(
    (v) => now - v.lastSeenAt.getTime() <= LIVE_VIEWER_STALE_MS,
  );
  const namedIds = [
    live.hostUserId,
    live.partnerUserId,
    ...active.filter((v) => v.role === "guest").map((v) => v.userId),
  ];
  const allUsers = await db.select().from(schema.users);
  const userById = new Map(allUsers.map((u) => [u.id, u]));
  const photos = await photoUrlsByUserId(
    ctx,
    namedIds
      .map((id) => userById.get(id))
      .filter((u): u is UserRow => u != null),
  );
  const named = (userId: number, role: "host" | "partner" | "guest") => {
    const u = userById.get(userId);
    return {
      userId,
      name: u?.name ?? "",
      color: u?.color ?? "blue",
      photoUrl: photos.get(userId) ?? null,
      // The whole profile transfers into the live broadcast with
      // the person — marital status, education, children, age,
      // country — beside their picture and name.
      profile: u
        ? profileOf(u)
        : {
            maritalStatus: null,
            education: null,
            hasChildren: null,
            age: null,
            country: null,
          },
      role,
    };
  };
  const participants = [
    named(live.hostUserId, "host"),
    named(live.partnerUserId, "partner"),
    ...active
      .filter((v) => v.role === "guest")
      .map((v) => named(v.userId, "guest")),
    ...active
      .filter((v) => v.role === "viewer")
      .map((v) => ({
        userId: v.userId,
        name: null,
        color: "blue",
        photoUrl: null,
        profile: null,
        role: "viewer" as const,
      })),
  ];
  return { participants, viewerCount: active.length, activeViewers: active };
}

async function liveShapeOf(ctx: Ctx, live: LiveBroadcastRow) {
  const db = ctx.db<typeof schema>();
  const allUsers = await db.select().from(schema.users);
  const userById = new Map(allUsers.map((u) => [u.id, u]));
  const host = userById.get(live.hostUserId);
  const partner = userById.get(live.partnerUserId);
  const photos = await photoUrlsByUserId(
    ctx,
    [host, partner].filter((u): u is UserRow => u != null),
  );
  const { viewerCount } = await liveParticipants(ctx, live);
  const duel = await liveDuelShapeOf(
    ctx,
    await latestLiveDuel(ctx, live.id),
    new Map([
      [live.hostUserId, host?.name ?? ""],
      [live.partnerUserId, partner?.name ?? ""],
    ]),
  );
  return {
    id: live.id,
    sessionId: live.sessionId,
    hostUserId: live.hostUserId,
    hostName: host?.name ?? "",
    hostColor: host?.color ?? "blue",
    hostPhotoUrl: photos.get(live.hostUserId) ?? null,
    hostProfile: host
      ? profileOf(host)
      : {
          maritalStatus: null,
          education: null,
          hasChildren: null,
          age: null,
          country: null,
        },
    partnerUserId: live.partnerUserId,
    partnerName: partner?.name ?? "",
    partnerColor: partner?.color ?? "blue",
    partnerPhotoUrl: photos.get(live.partnerUserId) ?? null,
    partnerProfile: partner
      ? profileOf(partner)
      : {
          maritalStatus: null,
          education: null,
          hasChildren: null,
          age: null,
          country: null,
        },
    startedAt: live.startedAt.toISOString(),
    viewerCount,
    duel,
  };
}

// A pending invite nobody answered within the invite timeout expires
// and can never join. Applied lazily whenever an invite is read.
async function expireCallInvite(
  ctx: Ctx,
  invite: CallInviteRow,
): Promise<CallInviteRow> {
  if (
    invite.status === "pending" &&
    Date.now() - invite.createdAt.getTime() > CALL_INVITE_TIMEOUT_MS
  ) {
    const db = ctx.db<typeof schema>();
    await db
      .update(schema.callInvites)
      .set({ status: "expired", respondedAt: new Date() })
      .where(eq(schema.callInvites.id, invite.id));
    return { ...invite, status: "expired" };
  }
  return invite;
}

// Everyone currently in the call: the original caller and callee
// (always, while the session lives) plus the added participants whose
// presence is still fresh. Stale added rows (and their signals) are
// cleaned up lazily here, exactly like the room group call.
async function loadCallParticipants(
  ctx: Ctx,
  session: CallSessionRow,
  refreshUserId?: number,
): Promise<
  { userId: number; userName: string; color: string; photoUrl: string | null }[]
> {
  const db = ctx.db<typeof schema>();
  const now = Date.now();
  if (refreshUserId != null) {
    await db
      .update(schema.callParticipants)
      .set({ lastSeenAt: new Date() })
      .where(
        and(
          eq(schema.callParticipants.sessionId, session.id),
          eq(schema.callParticipants.userId, refreshUserId),
        ),
      );
  }
  const rows = await db
    .select()
    .from(schema.callParticipants)
    .where(eq(schema.callParticipants.sessionId, session.id));
  const fresh: typeof rows = [];
  for (const r of rows) {
    if (now - r.lastSeenAt.getTime() > CALL_PARTICIPANT_STALE_MS) {
      await db
        .delete(schema.callParticipants)
        .where(eq(schema.callParticipants.id, r.id));
      await db
        .delete(schema.callGroupSignals)
        .where(
          and(
            eq(schema.callGroupSignals.sessionId, session.id),
            or(
              eq(schema.callGroupSignals.fromUserId, r.userId),
              eq(schema.callGroupSignals.toUserId, r.userId),
            ),
          ),
        );
    } else {
      fresh.push(r);
    }
  }
  const userIds = new Set<number>([session.callerUserId, session.calleeUserId]);
  for (const r of fresh) userIds.add(r.userId);
  const allUsers = await db.select().from(schema.users);
  const byId = new Map(allUsers.map((u) => [u.id, u]));
  const nameById = new Map<number, string>([
    [session.callerUserId, session.callerName],
    [session.calleeUserId, session.calleeName],
  ]);
  for (const r of fresh) nameById.set(r.userId, r.userName);
  const result: {
    userId: number;
    userName: string;
    color: string;
    photoUrl: string | null;
  }[] = [];
  for (const id of userIds) {
    const u = byId.get(id);
    result.push({
      userId: id,
      userName: nameById.get(id) ?? u?.name ?? "Používateľ",
      color: u?.color ?? "blue",
      photoUrl: u ? await photoUrlForKey(ctx, u.photoBlobKey) : null,
    });
  }
  result.sort((a, b) => a.userId - b.userId);
  return result;
}

type RoomRow = typeof schema.rooms.$inferSelect;

async function requireRoom(ctx: Ctx, roomId: number): Promise<RoomRow> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.rooms)
    .where(eq(schema.rooms.id, roomId));
  const room = rows[0];
  if (!room) throw new Error("Miestnosť sa nenašla.");
  return room;
}

async function isRoomMember(
  ctx: Ctx,
  roomId: number,
  userId: number,
): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.roomMembers)
    .where(
      and(
        eq(schema.roomMembers.roomId, roomId),
        eq(schema.roomMembers.userId, userId),
      ),
    );
  return rows.length > 0;
}

async function addRoomMember(
  ctx: Ctx,
  room: RoomRow,
  user: UserRow,
): Promise<void> {
  if (await isRoomMember(ctx, room.id, user.id)) return;
  const db = ctx.db<typeof schema>();
  await db.insert(schema.roomMembers).values({
    roomId: room.id,
    userId: user.id,
    userName: user.name,
  });
}

// Reading a room: public rooms are readable by everyone signed in,
// private rooms only by their members (the owner always counts).
async function requireRoomReadAccess(
  ctx: Ctx,
  room: RoomRow,
  user: UserRow,
): Promise<void> {
  if (room.visibility === "public") return;
  if (room.ownerUserId === user.id) return;
  if (await isRoomMember(ctx, room.id, user.id)) return;
  throw new Error(
    "Táto miestnosť je súkromná. Prístup majú len jej členovia — pripoj sa pozývacím kódom.",
  );
}

// Writing into a room requires membership; joining a public room on
// first write keeps the flow simple (open room, write, you are in).
async function requireRoomWriteAccess(
  ctx: Ctx,
  room: RoomRow,
  user: UserRow,
): Promise<void> {
  if (room.ownerUserId === user.id) {
    await addRoomMember(ctx, room, user);
    return;
  }
  if (await isRoomMember(ctx, room.id, user.id)) return;
  if (room.visibility === "public") {
    await addRoomMember(ctx, room, user);
    return;
  }
  throw new Error(
    "Do súkromnej miestnosti môžeš písať, až keď sa pripojíš pozývacím kódom.",
  );
}

// ---------------------------------------------------------------------------
// Room group-call helpers (Messenger-style group video call)
// ---------------------------------------------------------------------------

// A participant who has not been seen for this long has left the call
// (closed the screen, lost connection) even if they never said goodbye.
const ROOM_CALL_STALE_MS = 15_000;

type RoomCallParticipantRow =
  typeof schema.roomCallParticipants.$inferSelect;

// Loads the participants of a room's group call who are still present,
// refreshing the caller's own last-seen stamp and lazily deleting the
// rows (and signals) of people who have gone stale.
async function loadRoomCallParticipants(
  ctx: Ctx,
  roomId: number,
  me: UserRow,
): Promise<RoomCallParticipantRow[]> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  await db
    .update(schema.roomCallParticipants)
    .set({ lastSeenAt: now })
    .where(
      and(
        eq(schema.roomCallParticipants.roomId, roomId),
        eq(schema.roomCallParticipants.userId, me.id),
      ),
    );
  const rows = await db
    .select()
    .from(schema.roomCallParticipants)
    .where(eq(schema.roomCallParticipants.roomId, roomId));
  const cutoff = Date.now() - ROOM_CALL_STALE_MS;
  const active: RoomCallParticipantRow[] = [];
  for (const r of rows) {
    if (r.userId !== me.id && r.lastSeenAt.getTime() < cutoff) {
      await db
        .delete(schema.roomCallParticipants)
        .where(eq(schema.roomCallParticipants.id, r.id));
      await db
        .delete(schema.roomCallSignals)
        .where(
          and(
            eq(schema.roomCallSignals.roomId, roomId),
            or(
              eq(schema.roomCallSignals.fromUserId, r.userId),
              eq(schema.roomCallSignals.toUserId, r.userId),
            ),
          ),
        );
    } else {
      active.push(r);
    }
  }
  active.sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  return active;
}

async function roomCallParticipantList(
  ctx: Ctx,
  rows: RoomCallParticipantRow[],
): Promise<z.infer<typeof roomCallParticipantShape>[]> {
  const db = ctx.db<typeof schema>();
  const allUsers = await db.select().from(schema.users);
  const byId = new Map(allUsers.map((u) => [u.id, u]));
  const photos = await photoUrlsByUserId(ctx, allUsers);
  return rows.map((r) => ({
    userId: r.userId,
    userName: r.userName,
    color: byId.get(r.userId)?.color ?? "blue",
    photoUrl: photos.get(r.userId) ?? null,
  }));
}

// ---------------------------------------------------------------------------
// Hotel helpers (30 rented rooms with secret opening codes)
// ---------------------------------------------------------------------------

// The hotel has exactly 30 rooms, numbered 1–30. Renting one costs
// 30 EUR — paid from the coin wallet at the app's fixed rate
// (100 coins = 1 EUR), the same simulated in-app payment step as coin
// purchases — and lasts 48 hours.
const HOTEL_ROOM_COUNT = 30;
const HOTEL_PRICE_EUR_CENTS = 3000;
const HOTEL_PRICE_COINS = (HOTEL_PRICE_EUR_CENTS / 100) * COINS_PER_EUR;
const HOTEL_RENT_MS = 48 * 60 * 60 * 1000;
// Everything said inside a hotel room disappears 24 hours after it
// was written; video calls in the room are never recorded at all.
const HOTEL_MESSAGE_TTL_MS = 24 * 60 * 60 * 1000;
// The owner's door rules (11 Dec 2026): after paying, the code is
// shown to the tenant only during the first 10 minutes — then it
// disappears from the screen for safety and the tenant uses the code
// they remembered. The code itself stays valid for the WHOLE
// rental (48 hours, the same as HOTEL_RENT_MS) and can be used
// again and again until the rental ends; then it dies with the
// rental. Terms section 9 says exactly this.
const HOTEL_CODE_DISPLAY_MS = 10 * 60 * 1000;
const HOTEL_CODE_VALID_MS = HOTEL_RENT_MS;

// Opening codes rotate with every booking: each room runs its own
// reservations automatically — it takes the payment, verifies the
// payment was received, and only then generates a brand-new secret
// 4-digit code, stores it on the rental row and hands it to the
// tenant for that rental's 48 hours. When the rental ends or expires,
// the room closes itself and the code dies with the rental; the next
// booking of the same room gets a different new code. A code is only
// ever returned to the tenant of the rental it belongs to.
//
// Rentals created before codes rotated have no stored code; for
// those, the room's original fixed code below (the list the owner
// received as a PDF) still applies until that rental ends.
const HOTEL_LEGACY_ROOM_CODES: string[] = [
  "5714", "7136", "7852", "9888", "5513",
  "6426", "1402", "4936", "4157", "4142",
  "4770", "5056", "3590", "5313", "3981",
  "8034", "1720", "5511", "7478", "8157",
  "5111", "7751", "5424", "4908", "7914",
  "3471", "8297", "2829", "2648", "4457",
];

// A fresh random 4-digit opening code for one new booking.
function generateHotelCode(): string {
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const n = ((bytes[0] ?? 0) << 8) | (bytes[1] ?? 0);
  return String(1000 + (n % 9000));
}

// The opening code that currently opens a room: the per-booking code
// stored on its rental, or the room's original fixed code for a
// rental that started before codes rotated.
function hotelCodeForRental(rental: HotelRentalRow): string {
  return rental.code ?? HOTEL_LEGACY_ROOM_CODES[rental.roomNumber - 1] ?? "";
}

type HotelRentalRow = typeof schema.hotelRentals.$inferSelect;

interface HotelGuest {
  userId: number;
  userName: string;
}

function parseHotelGuests(rental: HotelRentalRow): HotelGuest[] {
  try {
    const raw = JSON.parse(rental.guestsJson) as unknown;
    if (!Array.isArray(raw)) return [];
    return raw.filter(
      (g): g is HotelGuest =>
        typeof g === "object" &&
        g !== null &&
        typeof (g as HotelGuest).userId === "number" &&
        typeof (g as HotelGuest).userName === "string",
    );
  } catch {
    return [];
  }
}

type HotelEntryRequestRow = typeof schema.hotelEntryRequests.$inferSelect;

// The user's own latest entry request for one rental: "pending" while
// the tenant has not decided yet, "declined" after a refusal, "none"
// when they never knocked. An accepted requester is on the guest list
// instead, so "accepted" never surfaces as a request state here.
async function hotelMyRequestStatus(
  ctx: Ctx,
  rental: HotelRentalRow,
  userId: number,
): Promise<"none" | "pending" | "declined"> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.hotelEntryRequests)
    .where(
      and(
        eq(schema.hotelEntryRequests.rentalId, rental.id),
        eq(schema.hotelEntryRequests.requesterUserId, userId),
      ),
    )
    .orderBy(desc(schema.hotelEntryRequests.id))
    .limit(1);
  const row = rows[0];
  if (!row) return "none";
  return row.status === "pending" ? "pending" : "declined";
}

// Pending entry requests of one rental, oldest first — the tenant's
// doorbell list: who is knocking on the door with the code and waits
// for the tenant's "Prijať".
async function loadPendingHotelRequests(
  ctx: Ctx,
  rental: HotelRentalRow,
): Promise<HotelEntryRequestRow[]> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.hotelEntryRequests)
    .where(
      and(
        eq(schema.hotelEntryRequests.rentalId, rental.id),
        eq(schema.hotelEntryRequests.status, "pending"),
      ),
    )
    .orderBy(desc(schema.hotelEntryRequests.id));
  return rows.reverse();
}

// Wipes everything that happened inside one hotel room: chat messages,
// call presence and call signals. Used when a rental ends or expires,
// so the next tenant always starts with a clean room.
async function wipeHotelRoomContent(
  ctx: Ctx,
  roomNumber: number,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  await db
    .delete(schema.hotelMessages)
    .where(eq(schema.hotelMessages.roomNumber, roomNumber));
  await db
    .delete(schema.hotelCallParticipants)
    .where(eq(schema.hotelCallParticipants.roomNumber, roomNumber));
  await db
    .delete(schema.hotelCallSignals)
    .where(eq(schema.hotelCallSignals.roomNumber, roomNumber));
  await db
    .delete(schema.hotelEntryRequests)
    .where(eq(schema.hotelEntryRequests.roomNumber, roomNumber));
}

// Returns the active rental of a hotel room, or null when the room is
// free. An expired rental is ended on the spot (lazily): the rental
// row is removed and everything in the room is wiped.
async function loadActiveHotelRental(
  ctx: Ctx,
  roomNumber: number,
): Promise<HotelRentalRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.hotelRentals)
    .where(eq(schema.hotelRentals.roomNumber, roomNumber));
  const rental = rows[0];
  if (!rental) return null;
  if (rental.expiresAt.getTime() <= Date.now()) {
    await db
      .delete(schema.hotelRentals)
      .where(eq(schema.hotelRentals.id, rental.id));
    await wipeHotelRoomContent(ctx, roomNumber);
    return null;
  }
  return rental;
}

// Deletes hotel-room chat messages older than 24 hours — the
// automatic deletion the hotel promises. Runs on every read/write of
// a hotel room, so no message outlives its 24 hours by more than the
// gap between two visits.
async function purgeOldHotelMessages(ctx: Ctx, roomNumber: number) {
  const db = ctx.db<typeof schema>();
  const cutoff = new Date(Date.now() - HOTEL_MESSAGE_TTL_MS);
  await db
    .delete(schema.hotelMessages)
    .where(
      and(
        eq(schema.hotelMessages.roomNumber, roomNumber),
        lt(schema.hotelMessages.createdAt, cutoff),
      ),
    );
}

type HotelRole = "tenant" | "guest" | null;

// Who is asking, for one rental: the tenant, an invited guest, or
// nobody with a right to be in the room.
function hotelRoleFor(
  rental: HotelRentalRow,
  userId: number,
): HotelRole {
  if (rental.tenantUserId === userId) return "tenant";
  return parseHotelGuests(rental).some((g) => g.userId === userId)
    ? "guest"
    : null;
}

// Loads the room's active rental and verifies the user may be inside:
// the tenant always may; an invited guest may unless the tenant has
// closed the room. Throws a Slovak explanation otherwise.
async function requireHotelAccess(
  ctx: Ctx,
  roomNumber: number,
  user: UserRow,
): Promise<{ rental: HotelRentalRow; role: "tenant" | "guest" }> {
  const rental = await loadActiveHotelRental(ctx, roomNumber);
  if (!rental) {
    throw new Error("Táto izba je práve voľná — nikto ju nemá prenajatú.");
  }
  const role = hotelRoleFor(rental, user.id);
  if (!role) {
    throw new Error(
      "Do tejto izby môžeš vstúpiť len s pozvaním prenajímateľa alebo s tajným kódom izby.",
    );
  }
  if (role === "guest" && rental.closed) {
    throw new Error("Prenajímateľ túto izbu zatvoril. Skús to neskôr.");
  }
  return { rental, role };
}

// Loads the live participants of a hotel room's group call, refreshing
// the caller's own presence and dropping people who went stale (the
// same 15-second rule as the room group call).
async function loadHotelCallParticipants(
  ctx: Ctx,
  roomNumber: number,
  me: UserRow,
): Promise<(typeof schema.hotelCallParticipants.$inferSelect)[]> {
  const db = ctx.db<typeof schema>();
  const now = new Date();
  await db
    .update(schema.hotelCallParticipants)
    .set({ lastSeenAt: now })
    .where(
      and(
        eq(schema.hotelCallParticipants.roomNumber, roomNumber),
        eq(schema.hotelCallParticipants.userId, me.id),
      ),
    );
  const rows = await db
    .select()
    .from(schema.hotelCallParticipants)
    .where(eq(schema.hotelCallParticipants.roomNumber, roomNumber));
  const cutoff = Date.now() - ROOM_CALL_STALE_MS;
  type Row = (typeof schema.hotelCallParticipants.$inferSelect);
  const active: Row[] = [];
  for (const r of rows) {
    if (r.userId !== me.id && r.lastSeenAt.getTime() < cutoff) {
      await db
        .delete(schema.hotelCallParticipants)
        .where(eq(schema.hotelCallParticipants.id, r.id));
      await db
        .delete(schema.hotelCallSignals)
        .where(
          and(
            eq(schema.hotelCallSignals.roomNumber, roomNumber),
            or(
              eq(schema.hotelCallSignals.fromUserId, r.userId),
              eq(schema.hotelCallSignals.toUserId, r.userId),
            ),
          ),
        );
    } else {
      active.push(r);
    }
  }
  active.sort((a, b) => a.joinedAt.getTime() - b.joinedAt.getTime());
  return active;
}

async function hotelCallParticipantList(
  ctx: Ctx,
  rows: (typeof schema.hotelCallParticipants.$inferSelect)[],
): Promise<z.infer<typeof roomCallParticipantShape>[]> {
  const db = ctx.db<typeof schema>();
  const allUsers = await db.select().from(schema.users);
  const byId = new Map(allUsers.map((u) => [u.id, u]));
  const photos = await photoUrlsByUserId(ctx, allUsers);
  return rows.map((r) => ({
    userId: r.userId,
    userName: r.userName,
    color: byId.get(r.userId)?.color ?? "blue",
    photoUrl: photos.get(r.userId) ?? null,
  }));
}

export function newInviteCode(): string {
  // Short, easy-to-type code, e.g. "K7M2QX".
  return randomHex(4).slice(0, 6).toUpperCase();
}

// Folds a name for people search: lowercases it and strips diacritics,
// so "jozef" finds "Jožef" and "NOVAK" finds "Novák".
function foldName(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

// IBAN validation: format plus the standard mod-97 checksum.
function validIban(raw: string): boolean {
  const iban = raw.replace(/\s+/g, "").toUpperCase();
  if (!/^[A-Z]{2}\d{2}[A-Z0-9]{11,30}$/.test(iban)) return false;
  const rearranged = iban.slice(4) + iban.slice(0, 4);
  let remainder = 0;
  for (const ch of rearranged) {
    const digits = /[A-Z]/.test(ch)
      ? String(ch.charCodeAt(0) - 55)
      : ch;
    for (const d of digits) {
      remainder = (remainder * 10 + Number(d)) % 97;
    }
  }
  return remainder === 1;
}

function maskIban(iban: string): string {
  const clean = iban.replace(/\s+/g, "");
  return `${clean.slice(0, 4)} •••• •••• ${clean.slice(-4)}`;
}

// ---------------------------------------------------------------------------
// Printed ATM statement (výpis / doklad)
// ---------------------------------------------------------------------------
//
// After every completed ATM transaction the machine issues one real
// statement: it comes out as paper from the cash-withdrawal slot on screen and the same
// statement is stored here, so it lands as a message in the user's
// private "Ediechatt Bankomat" chat (listAtmReceipts), where the
// user can download/save it or delete it. At every transaction the
// ATM automatically deducts 10 coins for the founder; a printed
// account statement requested voluntarily costs 100 coins. The fee
// is deducted from the user's ATM balance, written into their
// history and credited to the founder's company account in the
// same step. Checking the balance is free.

type AtmReceiptRow = typeof schema.atmReceipts.$inferSelect;

function atmReceiptNumber(id: number): string {
  return `ED-${String(id).padStart(6, "0")}`;
}

function publicAtmReceipt(row: AtmReceiptRow) {
  return {
    id: row.id,
    number: atmReceiptNumber(row.id),
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    coinsDelta: row.coinsDelta,
    eurCents: row.eurCents,
    feeCoins: row.feeCoins,
    feeEurCents: row.feeEurCents,
    balanceAfterCoins: row.balanceAfterCoins,
    createdAt: row.createdAt.toISOString(),
  };
}

async function issueAtmReceipt(
  ctx: Ctx,
  user: UserRow,
  args: {
    kind: "buy" | "payout" | "transfer" | "statement";
    title: string;
    detail: string;
    coinsDelta: number;
    eurCents: number | null;
    // The founder's fee deducted with this statement: 10 coins
    // automatically at every transaction, 100 coins when the
    // person voluntarily requests a printed account statement.
    feeCoins?: number;
  },
): Promise<{ receipt: ReturnType<typeof publicAtmReceipt>; balanceCoins: number }> {
  const feeCoins = args.feeCoins ?? ATM_RECEIPT_FEE_COINS;
  const feeEurCents = feeCoins; // 100 coins = 1 EUR = 100 cents
  const isStatement = args.kind === "statement";
  const db = ctx.db<typeof schema>();
  const balanceCoins = await debitBalance(ctx, user.id, feeCoins);
  if (balanceCoins == null) {
    throw new Error(
      isStatement
        ? `Na vytlačenie výpisu účtu (${feeCoins} mincí) nemáš dosť mincí v bankomate. Stav účtu si môžeš pozrieť zadarmo v sekcii Zostatok.`
        : `Na poplatok za transakciu v bankomate (${eurLabel(feeEurCents)}, ${feeCoins} mincí) nemáš dosť mincí v bankomate.`,
    );
  }
  const inserted = await db
    .insert(schema.atmReceipts)
    .values({
      userId: user.id,
      kind: args.kind,
      title: args.title,
      detail: args.detail,
      coinsDelta: args.coinsDelta,
      eurCents: args.eurCents,
      feeCoins,
      feeEurCents,
      balanceAfterCoins: balanceCoins,
    })
    .returning();
  const row = inserted[0];
  if (!row) throw new Error("Výpis z bankomatu sa nepodarilo vytvoriť.");
  const number = atmReceiptNumber(row.id);
  await db.batch([
    db.insert(schema.transactions).values({
      userId: user.id,
      kind: "receipt_fee",
      label: isStatement
        ? `Poplatok za výpis účtu z bankomatu ${number}`
        : `Poplatok za transakciu v bankomate ${number}`,
      coinsDelta: -feeCoins,
      eurCents: feeEurCents,
    }),
    // The fee goes to the founder, credited to his company account
    // (the owner revenue ledger) at the same moment.
    db.insert(schema.commissions).values({
      giftId: isStatement ? "vypis-uctu-poplatok" : "transakcia-poplatok",
      giftName: isStatement
        ? "Poplatok za výpis účtu z bankomatu"
        : "Poplatok za transakciu v bankomate",
      buyerUserId: user.id,
      buyerName: user.name,
      contactId: null,
      contactName: user.name,
      buyerFeeEurCents: feeEurCents,
      recipientFeeEurCents: 0,
      totalEurCents: feeEurCents,
      coinsCharged: feeCoins,
    }),
  ]);
  return { receipt: publicAtmReceipt(row), balanceCoins };
}

// ---------------------------------------------------------------------------
// Shared money operations (gift gallery + virtual ATM)
// ---------------------------------------------------------------------------
//
// The coin purchase and the cash-out payout each exist exactly once,
// here, and run only through the virtual ATM actions (atmBuyCoins /
// atmRequestPayout, consent- and PIN-verified): everything in
// Ediechatt is paid through the bankomat, so there is no other
// purchase or payout action.

// Buys one coin pack for the user: enforces the daily purchase cap,
// credits the wallet, records the purchase and issues the printed
// ATM statement for it (the 0.10 EUR receipt fee is deducted from
// the balance). Returns the balance after the fee and the receipt.
async function doBuyCoins(
  ctx: Ctx,
  user: UserRow,
  packId: string,
  paymentMethod: PaymentMethod,
): Promise<{
  balanceCoins: number;
  receipt: ReturnType<typeof publicAtmReceipt>;
}> {
  const pack = PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error("Balíček mincí sa nenašiel.");
  // Fraud protection: a daily cap on coin purchases, so a
  // taken-over account cannot run up unlimited purchases in a day.
  const db = ctx.db<typeof schema>();
  const topupRows = await db
    .select()
    .from(schema.transactions)
    .where(
      and(
        eq(schema.transactions.userId, user.id),
        eq(schema.transactions.kind, "topup"),
        gte(schema.transactions.createdAt, new Date(Date.now() - DAY_MS)),
      ),
    );
  const topupTodayEurCents = topupRows.reduce(
    (sum, r) => sum + (r.eurCents ?? 0),
    0,
  );
  if (topupTodayEurCents + pack.eurCents > TOPUP_DAILY_CAP_EUR_CENTS) {
    await logSecurityEvent(ctx, {
      userId: user.id,
      userName: user.name,
      kind: "limit_blocked",
      detail: `Server zastavil nákup mincí za ${eurLabel(pack.eurCents)} — denný bezpečnostný limit nákupov (${eurLabel(TOPUP_DAILY_CAP_EUR_CENTS)}) by bol prekročený; dnes už boli nákupy za ${eurLabel(topupTodayEurCents)}.`,
    });
    throw new Error(
      `Denný bezpečnostný limit nákupu mincí je ${eurLabel(TOPUP_DAILY_CAP_EUR_CENTS)} (ochrana proti podvodom a zneužitiu účtu). Dnes si už nakúpil za ${eurLabel(topupTodayEurCents)} — ďalší balíček si môžeš kúpiť zajtra.`,
    );
  }
  const methodLabel = PAYMENT_METHODS[paymentMethod];
  await creditBalance(ctx, user.id, pack.coins);
  await db.insert(schema.transactions).values({
    userId: user.id,
    kind: "topup",
    label: `Nákup mincí — ${pack.label} · ${methodLabel}`,
    coinsDelta: pack.coins,
    eurCents: pack.eurCents,
  });
  return issueAtmReceipt(ctx, user, {
    kind: "buy",
    title: "Nákup mincí",
    detail: [
      `Balíček: ${pack.coins.toLocaleString("sk-SK")} mincí`,
      `Platobná metóda: ${methodLabel}`,
      `Cena balíčka: ${eurLabel(pack.eurCents)}`,
    ].join("\n"),
    coinsDelta: pack.coins,
    eurCents: pack.eurCents,
  });
}

// Converts the user's coins into a payout to their saved bank
// account: enforces the bank-account, minimum, cooldown and daily
// payout rules, deducts the coins and the transfer + SMS fees, and
// records the payout, its transaction and its security event.
async function doRequestPayout(
  ctx: Ctx,
  user: UserRow,
  coins: number,
): Promise<{
  payoutId: number;
  eurCents: number;
  balanceCoins: number;
  receipt: ReturnType<typeof publicAtmReceipt>;
}> {
  const db = ctx.db<typeof schema>();
  const bankRows = await db
    .select()
    .from(schema.bankDetails)
    .where(eq(schema.bankDetails.userId, user.id));
  const bank = bankRows[0];
  if (!bank) {
    throw new Error(
      "Najprv si ulož bankový účet, na ktorý ti pošleme peniaze.",
    );
  }
  if (coins < MIN_PAYOUT_COINS) {
    throw new Error(
      `Minimálna výplata je ${MIN_PAYOUT_COINS} mincí (${MIN_PAYOUT_COINS / COINS_PER_EUR} €).`,
    );
  }
  // Fraud protection on payouts: at most PAYOUT_DAILY_MAX payouts
  // per 24 hours and a cooldown between two payouts, so a
  // taken-over account cannot be emptied in a burst.
  const myPayouts = await db
    .select()
    .from(schema.payouts)
    .where(eq(schema.payouts.userId, user.id))
    .orderBy(desc(schema.payouts.id));
  const lastPayout = myPayouts[0];
  if (
    lastPayout &&
    Date.now() - lastPayout.createdAt.getTime() < PAYOUT_COOLDOWN_MS
  ) {
    const waitMin = Math.max(
      1,
      Math.ceil(
        (PAYOUT_COOLDOWN_MS - (Date.now() - lastPayout.createdAt.getTime())) /
          60_000,
      ),
    );
    throw new Error(
      `Medzi dvoma výplatami musí byť z bezpečnostných dôvodov prestávka ${PAYOUT_COOLDOWN_MS / 60_000} minút (ochrana proti podvodom). Ďalšiu výplatu môžeš požiadať o ${waitMin} min.`,
    );
  }
  const payoutsToday = myPayouts.filter(
    (p) => Date.now() - p.createdAt.getTime() < DAY_MS,
  ).length;
  if (payoutsToday >= PAYOUT_DAILY_MAX) {
    await logSecurityEvent(ctx, {
      userId: user.id,
      userName: user.name,
      kind: "limit_blocked",
      detail: `Server zastavil ďalšiu výplatu — denný bezpečnostný limit výplat (${PAYOUT_DAILY_MAX} za 24 hodín) bol dosiahnutý.`,
    });
    throw new Error(
      `Denný bezpečnostný limit výplat je ${PAYOUT_DAILY_MAX} výplaty za 24 hodín (ochrana proti podvodom a zneužitiu účtu). Ďalšiu výplatu môžeš požiadať zajtra.`,
    );
  }
  const balance = await getBalance(ctx, user.id);
  // The balance must also cover the 0.10 EUR fee for the printed
  // statement the ATM issues after the withdrawal.
  if (balance < coins + ATM_RECEIPT_FEE_COINS) {
    throw new Error(
      `Nedostatok mincí: chceš vybrať ${coins} mincí a poplatok za výpis je ${ATM_RECEIPT_FEE_COINS} mincí (${eurLabel(ATM_RECEIPT_FEE_EUR_CENTS)}), spolu ${coins + ATM_RECEIPT_FEE_COINS}, v bankomate máš ${balance}.`,
    );
  }
  const grossEurCents = Math.round((coins / COINS_PER_EUR) * 100);
  // The cash-out fees are the payer's: the ATM charges 1.58 EUR for
  // the transfer to the user's account plus 0.49 EUR for the SMS
  // notification that follows it. What lands on the account is the
  // rest; both fees are credited to the founder's company account
  // below, in the same ledger as the 3.50 EUR gift share.
  const eurCents = grossEurCents - PAYOUT_FEE_EUR_CENTS;
  if (eurCents <= 0) {
    throw new Error(
      `Suma je príliš nízka — poplatky za výplatu sú spolu ${eurLabel(PAYOUT_FEE_EUR_CENTS)} (prevod ${eurLabel(PAYOUT_TRANSFER_FEE_EUR_CENTS)} + SMS ${eurLabel(PAYOUT_SMS_FEE_EUR_CENTS)}).`,
    );
  }
  const debitedBalance = await debitBalance(ctx, user.id, coins);
  if (debitedBalance == null) {
    throw new Error(
      "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
    );
  }
  const inserted = await db
    .insert(schema.payouts)
    .values({
      userId: user.id,
      coinsAmount: coins,
      eurCents,
      ibanLast4: bank.iban.slice(-4),
    })
    .returning({ id: schema.payouts.id });
  const row = inserted[0];
  if (!row) throw new Error("Výplatu sa nepodarilo vytvoriť.");
  await db.insert(schema.transactions).values({
    userId: user.id,
    kind: "payout",
    label: `Výplata na účet •••• ${bank.iban.slice(-4)} (po odpočítaní poplatkov ${eurLabel(PAYOUT_FEE_EUR_CENTS)}: prevod ${eurLabel(PAYOUT_TRANSFER_FEE_EUR_CENTS)} + SMS ${eurLabel(PAYOUT_SMS_FEE_EUR_CENTS)} „${PAYOUT_SMS_TEXT}")`,
    coinsDelta: -coins,
    eurCents,
  });
  // The ATM's fees go to the founder: the 1.58 EUR transfer fee and
  // the 0.49 EUR SMS fee are credited to the founder's company
  // account (the owner revenue ledger) at the same moment as the
  // payout, exactly like the flat 3.50 EUR from every gift.
  await db.insert(schema.commissions).values({
    giftId: "vyplata-poplatky",
    giftName: "Poplatky za výplatu — prevod + SMS",
    buyerUserId: user.id,
    buyerName: user.name,
    contactId: null,
    contactName: user.name,
    buyerFeeEurCents: PAYOUT_TRANSFER_FEE_EUR_CENTS,
    recipientFeeEurCents: PAYOUT_SMS_FEE_EUR_CENTS,
    totalEurCents: PAYOUT_FEE_EUR_CENTS,
    coinsCharged: coins,
  });
  await logSecurityEvent(ctx, {
    userId: user.id,
    userName: user.name,
    kind: "payout_requested",
    detail: `Požiadaná výplata ${eurLabel(eurCents)} na účet •••• ${bank.iban.slice(-4)}. Ak si to nebol ty, okamžite kontaktuj majiteľa.`,
  });
  const issued = await issueAtmReceipt(ctx, user, {
    kind: "payout",
    title: "Výber na bankový účet",
    detail: [
      `Účet: ${maskIban(bank.iban)}`,
      `Vybrané mince: ${coins.toLocaleString("sk-SK")}`,
      `Hrubá suma: ${eurLabel(grossEurCents)}`,
      `Poplatok za prevod: −${eurLabel(PAYOUT_TRANSFER_FEE_EUR_CENTS)}`,
      `Poplatok za SMS: −${eurLabel(PAYOUT_SMS_FEE_EUR_CENTS)}`,
      `Na účet: ${eurLabel(eurCents)}`,
      "Pripísanie na účet môže trvať niekoľko pracovných dní — prevod do 5 minút ani v ten istý deň sa nesľubuje (podmienky, bod 8). V skúšobnej prevádzke je výplata len záznam v aplikácii.",
    ].join("\n"),
    coinsDelta: -coins,
    eurCents,
  });
  return {
    payoutId: row.id,
    eurCents,
    balanceCoins: issued.balanceCoins,
    receipt: issued.receipt,
  };
}

// ---------------------------------------------------------------------------
// Virtual ATM helpers
// ---------------------------------------------------------------------------
//
// The ATM PIN is a 4-digit code the user creates for themselves right
// after registration (together with saving their real bank account).
// It is stored only as a PBKDF2 hash with a per-user salt — the same
// hashing as account passwords. Every ATM operation verifies the PIN
// again on the server; the client never gains any lasting "unlocked"
// right. After ATM_MAX_PIN_FAILURES (3) wrong entries in a row the
// ATM blocks the card, so the 4-digit code cannot be guessed. A
// blocked card is unblocked only by the owner verifying the IBAN
// they saved when creating the ATM account together with a selfie
// showing their real bank card (unblockAtmCard); failed
// verifications are rate-limited the same way.
const ATM_MAX_PIN_FAILURES = 3;
const ATM_MAX_UNBLOCK_FAILURES = 5;
const ATM_UNBLOCK_LOCK_MS = 60 * 60_000;

type AtmRow = typeof schema.atmAccounts.$inferSelect;

async function getAtmRow(
  ctx: Ctx,
  userId: number,
): Promise<AtmRow | null> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.atmAccounts)
    .where(eq(schema.atmAccounts.userId, userId));
  return rows[0] ?? null;
}

// The voluntary ATM consent (terms section 18): using the virtual
// ATM is every registered user's own free decision. The consent row
// is written only when the user expressly agrees on the ATM consent
// screen; without it every ATM operation is refused here, on the
// server, no matter what the client shows.
async function hasAtmConsent(ctx: Ctx, userId: number): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select({ userId: schema.atmConsents.userId })
    .from(schema.atmConsents)
    .where(eq(schema.atmConsents.userId, userId));
  return rows.length > 0;
}

async function requireAtmConsent(ctx: Ctx, user: UserRow): Promise<void> {
  if (!(await hasAtmConsent(ctx, user.id))) {
    throw new Error(
      "Služby virtuálneho bankomatu Ediechatt používaš dobrovoľne. Najprv na obrazovke bankomatu vyjadri súhlas s podmienkami používania bankomatu (podmienky, bod 18).",
    );
  }
}

// Verifies the ATM PIN for one operation. Throws a Slovak error when
// no PIN exists yet, while the card is blocked, or when the PIN is
// wrong (counting the failure; the third wrong entry in a row blocks
// the card until the IBAN + selfie verification unblocks it). A
// correct PIN clears the failure counter.
async function requireAtmPin(
  ctx: Ctx,
  user: UserRow,
  pin: string,
): Promise<void> {
  const db = ctx.db<typeof schema>();
  const row = await getAtmRow(ctx, user.id);
  if (!row) {
    throw new Error(
      "Najprv si vytvor PIN kód bankomatu — bankomat sa nastavuje hneď po registrácii, alebo v sekcii Bankomat.",
    );
  }
  if (row.cardBlocked === 1) {
    throw new Error(
      "Tvoja bankomatová karta je zablokovaná po 3 nesprávnych PIN kódoch. Odblokuj ju overením čísla účtu (IBAN) a selfie so svojou skutočnou kartou.",
    );
  }
  const ok = (await hashPassword(pin, row.pinSalt)) === row.pinHash;
  if (!ok) {
    const failures = row.failedAttempts + 1;
    if (failures >= ATM_MAX_PIN_FAILURES) {
      await db
        .update(schema.atmAccounts)
        .set({ failedAttempts: 0, cardBlocked: 1, lockedUntil: null })
        .where(eq(schema.atmAccounts.userId, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "limit_blocked",
        detail: `Bankomatová karta bola po ${ATM_MAX_PIN_FAILURES} nesprávnych PIN kódoch zablokovaná. Odblokovanie je možné overením IBAN a selfie so skutočnou kartou.`,
      });
      throw new Error(
        `Nesprávny PIN kód. Bankomat kartu po ${ATM_MAX_PIN_FAILURES} nesprávnych pokusoch zablokoval. Odblokuj ju overením čísla účtu (IBAN) a selfie so svojou skutočnou kartou.`,
      );
    }
    await db
      .update(schema.atmAccounts)
      .set({ failedAttempts: failures })
      .where(eq(schema.atmAccounts.userId, user.id));
    const left = ATM_MAX_PIN_FAILURES - failures;
    throw new Error(
      left === 1
        ? "Nesprávny PIN kód. Ostáva posledný pokus — po ňom bankomat kartu zablokuje."
        : `Nesprávny PIN kód. Ostávajú ${left} pokusy, potom bankomat kartu zablokuje.`,
    );
  }
  if (row.failedAttempts !== 0 || row.lockedUntil != null) {
    await db
      .update(schema.atmAccounts)
      .set({ failedAttempts: 0, lockedUntil: null })
      .where(eq(schema.atmAccounts.userId, user.id));
  }
}

// ---------------------------------------------------------------------------
// Shared shapes
// ---------------------------------------------------------------------------

const tokenField = z.string().min(1).max(200);

// The personal profile every user fills in right after registering:
// marital status, education, children, age and country. Null fields
// mean the profile has not been filled in yet.
const profileShapeFields = {
  maritalStatus: z
    .enum(["single", "married", "widowed", "divorced", "partner"])
    .nullable(),
  education: z
    .enum(["basic", "secondary", "vocational", "university", "other"])
    .nullable(),
  hasChildren: z.boolean().nullable(),
  age: z.number().nullable(),
  country: z.string().nullable(),
};

const userShape = z.object({
  id: z.number(),
  name: z.string(),
  email: z.string(),
  color: z.string(),
  // The user's profile photo (own blob URL), or null — then the
  // initial avatar with their gradient colour is shown instead.
  photoUrl: z.string().nullable(),
  // 18+ state: the stored date of birth ("YYYY-MM-DD") or null, whether
  // the user has confirmed they are 18+ and accepted the current terms,
  // and the terms version they accepted (null when none yet).
  dateOfBirth: z.string().nullable(),
  adultConfirmed: z.boolean(),
  needsAdultConfirmation: z.boolean(),
  termsVersion: z.string().nullable(),
  currentTermsVersion: z.string(),
  // Presence and privacy: whether the user is online right now, and
  // whether their account is private (only contacts can find them).
  online: z.boolean(),
  isPrivate: z.boolean(),
  // The personal profile (marital status, education, children, age,
  // country) and whether it has been filled in completely once.
  ...profileShapeFields,
  profileCompleted: z.boolean(),
  // Whether the person already confirmed reading the one-time notice
  // that messages, photos and videos are deleted automatically after
  // 24 hours. While false, the app shows the notice once, with a
  // read-confirmation button; after confirming it never shows again.
  deleteNoticeConfirmed: z.boolean(),
});

// The 18+ confirmation fields shared by registration and the age gate.
const adultConfirmationFields = {
  dateOfBirth: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Zadaj dátum narodenia."),
  adultConfirmed: z.boolean(),
  termsAccepted: z.boolean(),
};

const authResponse = z.object({ token: z.string(), user: userShape });

// Social sign-in (Google / Facebook): either the person is signed in
// straight away (their account already exists), or — for a brand-new
// account — the server first asks for the same 18+ confirmation as
// e-mail registration and creates the account only once it arrives.
const socialAuthResponse = z.object({
  status: z.enum(["signed_in", "needs_adult_confirmation"]),
  token: z.string().nullable(),
  user: userShape.nullable(),
});

const contactShape = z.object({
  id: z.number(),
  name: z.string(),
  color: z.string(),
  // Profile photo of the registered person this contact stands for
  // (matched by name), or null when they have none / are not registered.
  photoUrl: z.string().nullable(),
  lastMessage: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  // True when the signed-in user has blocked this contact.
  blocked: z.boolean(),
  // Presence of the registered person this contact stands for
  // (matched by name, like the photo): true while they are online.
  online: z.boolean(),
});

// A contact the signed-in user has blocked.
const blockedShape = z.object({
  contactId: z.number(),
  name: z.string(),
  color: z.string(),
  photoUrl: z.string().nullable(),
  blockedAt: z.string(),
});

// A registered user found by name search. contactId is the shared
// contact for that person when one already exists, else null. relation
// says how the signed-in user stands with this person (see the Relation
// type above); requestId is the pending incoming request from this
// person when relation is "request_received", so the people list can
// accept it in place.
const personShape = z.object({
  id: z.number(),
  name: z.string(),
  color: z.string(),
  photoUrl: z.string().nullable(),
  // True while this person is online in Edie chatt right now.
  online: z.boolean(),
  // The person's filled-in profile (marital status, education,
  // children, age, country), shown beside their name.
  ...profileShapeFields,
  contactId: z.number().nullable(),
  relation: z.enum([
    "none",
    "request_sent",
    "request_received",
    "friends",
  ]),
  requestId: z.number().nullable(),
  // The up-to-3 introductory messages written with the pending
  // request between the two people (mine when I sent the request,
  // theirs when they sent it to me); empty otherwise.
  requestMessages: z.array(z.string()),
  // Profile moderation I set against this person from their profile.
  blockedByMe: z.boolean(),
  restrictedByMe: z.boolean(),
});


// A pending connection request waiting for the signed-in user's answer.
const friendRequestShape = z.object({
  id: z.number(),
  requesterUserId: z.number(),
  requesterName: z.string(),
  requesterColor: z.string(),
  requesterPhotoUrl: z.string().nullable(),
  // True while the person who sent the request is online.
  requesterOnline: z.boolean(),
  // The requester's filled-in profile, so the person deciding can
  // see who is asking (marital status, education, children, age,
  // country); null fields when they have not filled it in.
  requesterMaritalStatus: profileShapeFields.maritalStatus,
  requesterEducation: profileShapeFields.education,
  requesterHasChildren: profileShapeFields.hasChildren,
  requesterAge: profileShapeFields.age,
  requesterCountry: profileShapeFields.country,
  createdAt: z.string(),
  // The up-to-3 introductory messages the requester wrote with
  // this request, oldest first.
  messages: z.array(z.string()),
});

const messageShape = z.object({
  id: z.number(),
  sender: z.enum(["me", "contact"]),
  senderUserId: z.number().nullable(),
  senderName: z.string().nullable(),
  kind: z.enum(["text", "gift", "media"]),
  body: z.string(),
  giftId: z.string().nullable(),
  giftName: z.string().nullable(),
  giftIcon: z.string().nullable(),
  giftCoins: z.number().nullable(),
  // Own-media gift: renderable URL of the sender's own photo/video
  // (null for every other message), its kind and its MIME type. A
  // video gift is only ever played for MEDIA_VIDEO_MAX_SECONDS (5 s).
  mediaUrl: z.string().nullable(),
  mediaType: z.enum(["photo", "video"]).nullable(),
  mediaMime: z.string().nullable(),
  createdAt: z.string(),
  // Chat photo/video only: when the system deletes it from the chat
  // (24 hours after sending) — download it before then.
  mediaExpiresAt: z.string().nullable(),
});

// An incoming (ringing) 1:1 call addressed to the signed-in user.
const incomingCallShape = z.object({
  sessionId: z.number(),
  type: z.enum(["video", "voice"]),
  offerSdp: z.string(),
  callerName: z.string(),
  callerColor: z.string(),
  callerPhotoUrl: z.string().nullable(),
  // The contact representing the caller on the callee's side.
  callerContactId: z.number().nullable(),
  createdAt: z.string(),
});

// An invitation to join a running call, addressed to the signed-in
// user. The person joins ONLY by accepting it.
const callInviteShape = z.object({
  inviteId: z.number(),
  sessionId: z.number(),
  type: z.enum(["video", "voice"]),
  inviterName: z.string(),
  inviterColor: z.string(),
  inviterPhotoUrl: z.string().nullable(),
  // The two people already talking, so the overlay can say who is in
  // the call the person is invited into.
  callerName: z.string(),
  calleeName: z.string(),
  createdAt: z.string(),
});

// One person currently in a call (original pair + accepted guests).
const callParticipantShape = z.object({
  userId: z.number(),
  userName: z.string(),
  color: z.string(),
  photoUrl: z.string().nullable(),
});

// A proposal to switch the video call to live: one person proposed
// it, the other must accept before the broadcast starts for both.
const liveProposalShape = z.object({
  id: z.number(),
  sessionId: z.number(),
  proposerUserId: z.number(),
  proposerName: z.string(),
  partnerUserId: z.number(),
  partnerName: z.string(),
  status: z.enum([
    "pending",
    "consented",
    "accepted",
    "declined",
    "cancelled",
    "expired",
  ]),
  liveId: z.number().nullable(),
  proposedAt: z.string(),
});

// A duel inside a live broadcast: the two people in the call agreed
// on one of the four time limits (5, 10, 15 or 20 minutes) — one
// proposed it, the other accepted — and while the countdown runs,
// the banknote gifts viewers send each of them are their score.
const liveDuelShape = z.object({
  id: z.number(),
  liveId: z.number(),
  challengerUserId: z.number(),
  challengerName: z.string(),
  opponentUserId: z.number(),
  opponentName: z.string(),
  durationMinutes: z.number(),
  status: z.enum([
    "pending",
    "active",
    "finished",
    "declined",
    "cancelled",
    "expired",
  ]),
  challengerScoreCoins: z.number(),
  opponentScoreCoins: z.number(),
  winnerUserId: z.number().nullable(),
  winnerName: z.string().nullable(),
  // Seconds left: of the duel while it runs, of the proposal while
  // it waits for an answer, otherwise 0. Counted on the server so
  // every phone shows the same countdown.
  remainingSec: z.number(),
  proposedAt: z.string(),
  startedAt: z.string().nullable(),
  endsAt: z.string().nullable(),
  finishedAt: z.string().nullable(),
  // Coins transferred into each duellist's Bankomat account when
  // the duel ended (winner and loser alike, each their own duel
  // gifts minus the founder's share per gift) and when it happened.
  challengerCreditedCoins: z.number(),
  opponentCreditedCoins: z.number(),
  settledAt: z.string().nullable(),
});

// A live broadcast of a video call, as listed in the friends room:
// the two people in the call with their whole profiles transferred
// into the broadcast (picture, name, marital status, education,
// children, age, country), the chat and the gift section, and how
// many people are watching right now.
const liveBroadcastShape = z.object({
  id: z.number(),
  sessionId: z.number(),
  hostUserId: z.number(),
  hostName: z.string(),
  hostColor: z.string(),
  hostPhotoUrl: z.string().nullable(),
  hostProfile: z.object(profileShapeFields),
  partnerUserId: z.number(),
  partnerName: z.string(),
  partnerColor: z.string(),
  partnerPhotoUrl: z.string().nullable(),
  partnerProfile: z.object(profileShapeFields),
  startedAt: z.string(),
  viewerCount: z.number(),
  // The broadcast's current duel, if the two people have one going
  // (or just finished one) — null while no duel was ever proposed.
  duel: liveDuelShape.nullable(),
});

// One person in a live broadcast: host, partner, a guest in the
// window (named, with picture and their whole profile) or a plain
// viewer (unnamed — viewers are only counted, never listed).
const liveParticipantShape = z.object({
  userId: z.number(),
  name: z.string().nullable(),
  color: z.string(),
  photoUrl: z.string().nullable(),
  profile: z.object(profileShapeFields).nullable(),
  role: z.enum(["host", "partner", "guest", "viewer"]),
});

const liveCommentShape = z.object({
  id: z.number(),
  userId: z.number(),
  userName: z.string(),
  body: z.string(),
  createdAt: z.string(),
});

// One batch of likes (lajky) sent in the bottom half of a live
// broadcast: rapid heart taps arrive together as amount > 1.
const liveLikeShape = z.object({
  id: z.number(),
  userId: z.number(),
  userName: z.string(),
  amount: z.number(),
  createdAt: z.string(),
});

const liveGiftShape = z.object({
  id: z.number(),
  senderUserId: z.number(),
  senderName: z.string(),
  recipientUserId: z.number(),
  recipientName: z.string(),
  giftId: z.string(),
  giftName: z.string(),
  coins: z.number(),
  // Brilianty: what the recipient actually received from this
  // gift — its coin value minus the founder's flat 3.50 EUR
  // share, credited into their Bankomat as coins.
  brilianty: z.number(),
  createdAt: z.string(),
});

// An invitation I sent into my call, with its live status, so the
// call screen can show "waiting / joined / declined".
const sentCallInviteShape = z.object({
  inviteId: z.number(),
  inviteeUserId: z.number(),
  inviteeName: z.string(),
  status: z.enum(["pending", "accepted", "declined", "expired", "cancelled"]),
});

const callStatusEnum = z.enum([
  "ringing",
  "active",
  "ended",
  "declined",
  "missed",
  "cancelled",
]);

const roomShape = z.object({
  id: z.number(),
  name: z.string(),
  description: z.string().nullable(),
  visibility: z.enum(["public", "private"]),
  ownerUserId: z.number(),
  ownerName: z.string(),
  // Invite code is only exposed to the owner and members of a private room.
  inviteCode: z.string().nullable(),
  color: z.string(),
  memberCount: z.number(),
  isMember: z.boolean(),
  isOwner: z.boolean(),
  isFollowing: z.boolean(),
  followerCount: z.number(),
  lastMessage: z.string().nullable(),
  lastMessageAt: z.string().nullable(),
  createdAt: z.string(),
});

// One participant of a room's group video call (Messenger-style: all
// participants are equal, everyone joins at once, nobody broadcasts).
const roomCallParticipantShape = z.object({
  userId: z.number(),
  userName: z.string(),
  color: z.string(),
  photoUrl: z.string().nullable(),
});

const roomMessageShape = z.object({
  id: z.number(),
  senderUserId: z.number().nullable(),
  senderName: z.string().nullable(),
  kind: z.enum(["text", "gift", "media"]),
  body: z.string(),
  giftId: z.string().nullable(),
  giftName: z.string().nullable(),
  giftIcon: z.string().nullable(),
  giftCoins: z.number().nullable(),
  createdAt: z.string(),
});

// One square in the hotel grid. "mine" = I rent it, "invited" = the
// tenant invited me, "occupied" = somebody else rents it (their name
// is never exposed), "free" = rentable right now.
const hotelRoomShape = z.object({
  number: z.number(),
  status: z.enum(["free", "mine", "invited", "occupied"]),
  endsAt: z.string().nullable(),
  // People knocking on the door of a room I rent (code entered,
  // waiting for my "Prijať") — drives the badge that lights up on
  // my room's square. Always 0 for rooms I do not rent.
  pendingRequests: z.number(),
});

const hotelMessageShape = z.object({
  id: z.number(),
  senderUserId: z.number().nullable(),
  senderName: z.string().nullable(),
  kind: z.enum(["text", "gift", "media"]),
  body: z.string(),
  giftId: z.string().nullable(),
  giftName: z.string().nullable(),
  giftIcon: z.string().nullable(),
  giftCoins: z.number().nullable(),
  createdAt: z.string(),
});

const hotelGuestShape = z.object({
  userId: z.number(),
  userName: z.string(),
});

// Obchod (marketplace) response shapes, hoisted so the handlers can be
// annotated against them (literal/enum fields must not widen).
const marketplaceResponse = z.object({
  isFounder: z.boolean(),
  coinBalance: z.number(),
  currencies: z.array(
    z.object({
      code: z.string(),
      exponent: z.number(),
      ratePerEur: z.number(),
      countries: z.array(z.string()),
    }),
  ),
  balances: z.array(
    z.object({ currency: z.string(), amountMinor: z.number() }),
  ),
  partners: z.array(
    z.object({
      id: z.number(),
      name: z.string(),
      country: z.string(),
      commissionPercent: z.number(),
      products: z.array(
        z.object({
          id: z.number(),
          name: z.string(),
          description: z.string().nullable(),
          category: z.string(),
          priceEurCents: z.number(),
          imageUrl: z.string().nullable(),
        }),
      ),
    }),
  ),
  orders: z.array(
    z.object({
      id: z.number(),
      productName: z.string(),
      partnerName: z.string(),
      priceEurCents: z.number(),
      currency: z.string(),
      amountMinor: z.number(),
      commissionEurCents: z.number(),
      partnerEurCents: z.number(),
      status: z.enum(["paid", "delivered"]),
      createdAt: z.string(),
    }),
  ),
});

const shopOkResponse = z.object({ ok: z.literal(true) });
const shopDeliveredResponse = z.object({
  status: z.literal("delivered"),
});

// The virtual ATM's account view (after the PIN check): the coin
// balance, its value in EUR and in every currency of Edie chatt's
// in-app table (the value in the currency of the user's country is
// derived from the same fixed rates as the Obchod section), the saved
// bank account the ATM pays out to, the coin packs for Nákup, the
// cash-out fees, and the Príjem list — gifts and transfers that
// landed in the ATM — with the all-time received total.
// One printed ATM statement (výpis) as it lands in the user's
// private "Ediechatt Bankomat" chat and comes out as paper from the
// cash-withdrawal slot.
const atmReceiptShape = z.object({
  id: z.number(),
  number: z.string(),
  kind: z.enum(["buy", "payout", "transfer", "statement"]),
  title: z.string(),
  detail: z.string(),
  coinsDelta: z.number(),
  eurCents: z.number().nullable(),
  feeCoins: z.number(),
  feeEurCents: z.number(),
  balanceAfterCoins: z.number(),
  createdAt: z.string(),
});

const atmAccountResponse = z.object({
  balanceCoins: z.number(),
  balanceEurCents: z.number(),
  values: z.array(
    z.object({
      code: z.string(),
      exponent: z.number(),
      ratePerEur: z.number(),
      amountMinor: z.number(),
    }),
  ),
  bank: z
    .object({
      holderName: z.string(),
      bankName: z.string().nullable(),
      ibanMasked: z.string(),
      ibanLast4: z.string(),
    })
    .nullable(),
  packs: z.array(
    z.object({
      id: z.string(),
      coins: z.number(),
      eurCents: z.number(),
      label: z.string(),
    }),
  ),
  // The six darčekové balíčky offered under Prevod — the only way
  // to send coins to another person's ATM account.
  giftPackages: z.array(
    z.object({
      id: z.string(),
      number: z.number(),
      coins: z.number(),
      priceCoins: z.number(),
    }),
  ),
  fees: z.object({
    payoutTransferFeeEurCents: z.number(),
    payoutSmsFeeEurCents: z.number(),
    payoutFeeEurCents: z.number(),
    payoutSmsText: z.string(),
    minPayoutCoins: z.number(),
    // The founder's flat fee for the printed statement issued after
    // every ATM transaction (0.10 EUR = 10 coins).
    receiptFeeEurCents: z.number(),
    receiptFeeCoins: z.number(),
    statementFeeCoins: z.number(),
  }),
  income: z.array(
    z.object({
      id: z.number(),
      kind: z.enum(["gift_received", "transfer_received"]),
      label: z.string(),
      coinsDelta: z.number(),
      createdAt: z.string(),
    }),
  ),
  incomeTotalCoins: z.number(),
});

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

export const Actions = {
  register: defineAction({
    description:
      "Creates a user account with name, e-mail and password, signs the user in and returns the session token and profile. Registration is adults-only (18+): it also requires the user's date of birth, their confirmation that they are at least 18 years old, and their acceptance of the current 18+ terms of use — the server computes the age from the date of birth and refuses anyone under 18.",
    request: z.object({
      name: z.string().trim().min(1).max(60),
      email: z.string().trim().toLowerCase().email().max(120),
      // Fraud protection: a new password must be at least 8 characters
      // and mix letters with digits, so it cannot be guessed easily.
      password: z
        .string()
        .min(8)
        .max(100)
        .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), {
          message: "Heslo musí obsahovať písmená aj číslice.",
        }),
      ...adultConfirmationFields,
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const { dateOfBirth } = validateAdultConfirmation(args);
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, args.email));
      if (existing.length > 0) {
        throw new Error(
          "Účet s týmto e-mailom už existuje. Skús sa prihlásiť.",
        );
      }
      const all = await db.select().from(schema.users);
      const color = AVATAR_COLORS[all.length % AVATAR_COLORS.length] ?? "blue";
      const salt = randomHex(16);
      const passwordHash = await hashPassword(args.password, salt);
      const now = new Date();
      const inserted = await db
        .insert(schema.users)
        .values({
          name: args.name,
          email: args.email,
          passwordHash,
          passwordSalt: salt,
          color,
          dateOfBirth,
          adultConfirmedAt: now,
          termsAcceptedAt: now,
          termsVersion: TERMS_VERSION,
        })
        .returning();
      const user = inserted[0];
      if (!user) throw new Error("Účet sa nepodarilo vytvoriť.");
      const token = await createSession(ctx, user.id);
      ctx.invalidateQueries();
      return { token, user: await publicUser(ctx, user) };
    },
  }),

  confirmAdult: defineAction({
    description:
      "Records the global 18+ confirmation for a signed-in user whose account predates the 18+ terms (or who has not accepted the current terms version): stores their date of birth, their confirmation that they are at least 18, and their acceptance of the current terms version. The server computes the age from the date of birth and refuses anyone under 18. Until this is done, the app shows the age gate and paid functions stay locked.",
    request: z.object({
      token: tokenField,
      ...adultConfirmationFields,
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const { dateOfBirth } = validateAdultConfirmation(args);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .update(schema.users)
        .set({
          dateOfBirth,
          adultConfirmedAt: now,
          termsAcceptedAt: now,
          termsVersion: TERMS_VERSION,
        })
        .where(eq(schema.users.id, me.id));
      ctx.invalidateQueries();
      return {
        user: await publicUser(ctx, {
          ...me,
          dateOfBirth,
          adultConfirmedAt: now,
          termsAcceptedAt: now,
          termsVersion: TERMS_VERSION,
        }),
      };
    },
  }),

  login: defineAction({
    description:
      "Signs a user in with e-mail and password and returns a fresh session token and profile. Fraud protection: every attempt is recorded, and after 5 failed attempts within 15 minutes sign-in for the account locks for 15 minutes; a successful sign-in clears the failure counter. Sign-ins and failed attempts land in the account's security log.",
    request: z.object({
      email: z.string().trim().toLowerCase().email().max(120),
      password: z.string().min(1).max(100),
    }),
    response: authResponse,
    async handler(ctx, args): Promise<z.infer<typeof authResponse>> {
      const db = ctx.db<typeof schema>();
      // Locked after too many failed attempts — checked before the
      // password, so even the right password cannot get in early.
      await assertLoginNotLocked(ctx, args.email);
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, args.email));
      const user = rows[0];
      const passwordOk = user
        ? (await hashPassword(args.password, user.passwordSalt)) ===
          user.passwordHash
        : false;
      if (!user || !passwordOk) {
        await db.insert(schema.loginAttempts).values({
          email: args.email,
          userId: user?.id ?? null,
          success: false,
        });
        const failures = await recentLoginFailures(ctx, args.email);
        await logSecurityEvent(ctx, {
          userId: user?.id ?? null,
          userName: user?.name ?? args.email,
          kind: "login_failed",
          detail: `Neúspešný pokus o prihlásenie (${failures.count} z ${LOGIN_MAX_FAILURES} povolených pokusov).`,
        });
        if (failures.count >= LOGIN_MAX_FAILURES && user) {
          await logSecurityEvent(ctx, {
            userId: user.id,
            userName: user.name,
            kind: "login_locked",
            detail: `Prihlásenie bolo po ${LOGIN_MAX_FAILURES} neúspešných pokusoch z bezpečnostných dôvodov zamknuté na ${LOGIN_LOCK_MS / 60_000} minút.`,
          });
        }
        throw new Error("Nesprávny e-mail alebo heslo.");
      }
      await db.insert(schema.loginAttempts).values({
        email: args.email,
        userId: user.id,
        success: true,
      });
      // A successful sign-in resets the failure counter.
      await db
        .delete(schema.loginAttempts)
        .where(
          and(
            eq(schema.loginAttempts.email, args.email),
            eq(schema.loginAttempts.success, false),
          ),
        );
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "login_success",
        detail: "Úspešné prihlásenie do účtu.",
      });
      const token = await createSession(ctx, user.id);
      ctx.invalidateQueries();
      return { token, user: await publicUser(ctx, user) };
    },
  }),

  socialAuth: defineAction({
    description:
      "Signs a user in with their Google or Facebook account and returns the session token and profile. An account created through that provider signs straight in. An existing account with a password, or one created through the other provider, is never taken over by typing its e-mail here — the action refuses and tells the person to sign in the original way. A brand-new account is created only after the person sends the same 18+ confirmation as e-mail registration (date of birth, 18+ confirmation, acceptance of the current terms) — without it the action answers needs_adult_confirmation and creates nothing. Social accounts get a random unknown password, so they sign in through their provider, never with a password.",
    request: z.object({
      provider: z.enum(["google", "facebook"]),
      name: z.string().trim().min(1).max(60),
      email: z.string().trim().toLowerCase().email().max(120),
      // Sent only when creating a new account (second step); the
      // server validates them exactly like e-mail registration.
      dateOfBirth: z
        .string()
        .trim()
        .regex(/^\d{4}-\d{2}-\d{2}$/, "Zadaj dátum narodenia.")
        .optional(),
      adultConfirmed: z.boolean().optional(),
      termsAccepted: z.boolean().optional(),
    }),
    response: socialAuthResponse,
    async handler(
      ctx,
      args,
    ): Promise<z.infer<typeof socialAuthResponse>> {
      const db = ctx.db<typeof schema>();
      const providerLabel = args.provider === "google" ? "Google" : "Facebook";
      const rows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.email, args.email));
      const existing = rows[0];
      if (existing) {
        // Sign-in is allowed only when this provider is already
        // linked to the account (the account was created through it).
        // An account that has a password — or was created through the
        // other provider — is NEVER taken over by typing its e-mail
        // here: the person signs in the original way instead.
        let providers: string[] = [];
        try {
          const parsed: unknown = JSON.parse(existing.socialProviders ?? "[]");
          if (Array.isArray(parsed)) {
            providers = parsed.filter(
              (p): p is string => typeof p === "string",
            );
          }
        } catch {
          providers = [];
        }
        if (!providers.includes(args.provider)) {
          if (providers.length > 0) {
            const otherLabel = providers[0] === "google" ? "Google" : "Facebook";
            throw new Error(
              `Tento e-mail je už prepojený s účtom cez ${otherLabel}. Prihlás sa prosím cez ${otherLabel}.`,
            );
          }
          throw new Error(
            "Účet s týmto e-mailom už existuje a má heslo. Prihlás sa prosím e-mailom a heslom.",
          );
        }
        await db.insert(schema.loginAttempts).values({
          email: args.email,
          userId: existing.id,
          success: true,
        });
        await logSecurityEvent(ctx, {
          userId: existing.id,
          userName: existing.name,
          kind: "login_success",
          detail: `Úspešné prihlásenie cez ${providerLabel}.`,
        });
        const token = await createSession(ctx, existing.id);
        ctx.invalidateQueries();
        return {
          status: "signed_in",
          token,
          user: await publicUser(ctx, existing),
        };
      }
      // Brand-new account: without the full 18+ confirmation the
      // server creates nothing and asks the client to collect it.
      if (
        !args.dateOfBirth ||
        args.adultConfirmed == null ||
        args.termsAccepted == null
      ) {
        return { status: "needs_adult_confirmation", token: null, user: null };
      }
      const { dateOfBirth } = validateAdultConfirmation({
        dateOfBirth: args.dateOfBirth,
        adultConfirmed: args.adultConfirmed,
        termsAccepted: args.termsAccepted,
      });
      const all = await db.select().from(schema.users);
      const color = AVATAR_COLORS[all.length % AVATAR_COLORS.length] ?? "blue";
      const salt = randomHex(16);
      // No usable password: the account signs in through its provider.
      const passwordHash = await hashPassword(randomHex(32), salt);
      const now = new Date();
      const inserted = await db
        .insert(schema.users)
        .values({
          name: args.name,
          email: args.email,
          passwordHash,
          passwordSalt: salt,
          color,
          socialProviders: JSON.stringify([args.provider]),
          dateOfBirth,
          adultConfirmedAt: now,
          termsAcceptedAt: now,
          termsVersion: TERMS_VERSION,
        })
        .returning();
      const user = inserted[0];
      if (!user) throw new Error("Účet sa nepodarilo vytvoriť.");
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "login_success",
        detail: `Nový účet vytvorený cez ${providerLabel} a používateľ prihlásený.`,
      });
      const token = await createSession(ctx, user.id);
      ctx.invalidateQueries();
      return { status: "signed_in", token, user: await publicUser(ctx, user) };
    },
  }),

  logout: defineAction({
    description: "Signs the user out by deleting their session.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const db = ctx.db<typeof schema>();
      const sessions = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.token, args.token));
      await db
        .delete(schema.sessions)
        .where(eq(schema.sessions.token, args.token));
      // Signing out means offline at once — clear the presence stamp
      // instead of letting it go stale over the next two minutes.
      const session = sessions[0];
      if (session) {
        await db
          .update(schema.users)
          .set({ lastSeenAt: null })
          .where(eq(schema.users.id, session.userId));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  me: defineAction({
    description:
      "Returns the signed-in user's profile for a session token, or null when the session is missing or expired.",
    request: z.object({ token: tokenField }),
    response: z.object({ user: userShape.nullable() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          user: schema.users,
          expiresAt: schema.sessions.expiresAt,
        })
        .from(schema.sessions)
        .innerJoin(schema.users, eq(schema.sessions.userId, schema.users.id))
        .where(eq(schema.sessions.token, args.token));
      const row = rows[0];
      if (!row || row.expiresAt.getTime() <= Date.now()) {
        return { user: null };
      }
      // Same presence heartbeat as requireUser, so even a screen that
      // only reloads the profile keeps its user shown as online.
      const now = Date.now();
      if (
        !row.user.lastSeenAt ||
        now - row.user.lastSeenAt.getTime() > PRESENCE_TOUCH_MS
      ) {
        const seen = new Date(now);
        await db
          .update(schema.users)
          .set({ lastSeenAt: seen })
          .where(eq(schema.users.id, row.user.id));
        return {
          user: await publicUser(ctx, { ...row.user, lastSeenAt: seen }),
        };
      }
      return { user: await publicUser(ctx, row.user) };
    },
  }),

  setProfilePhoto: defineAction({
    description:
      "Sets the signed-in user's profile photo from an uploaded image (JPEG, PNG or WebP, sent base64-encoded and already downscaled by the client). The photo is stored in the app's own blob storage and replaces any previous photo; other people then see it everywhere the user's avatar appears instead of the initial letters.",
    request: z.object({
      token: tokenField,
      dataBase64: z.string().min(1).max(3_000_000),
      mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(args.dataBase64);
      } catch {
        throw new Error("Fotku sa nepodarilo prečítať. Skús iný obrázok.");
      }
      if (bytes.length === 0 || bytes.length > 2_000_000) {
        throw new Error(
          "Fotka je príliš veľká. Vyber menší obrázok (do 2 MB).",
        );
      }
      const key = `profile-photos/user-${me.id}-${Date.now()}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const db = ctx.db<typeof schema>();
      const oldKey = me.photoBlobKey;
      await db
        .update(schema.users)
        .set({ photoBlobKey: key })
        .where(eq(schema.users.id, me.id));
      if (oldKey && oldKey !== key) {
        try {
          await ctx.blobs.delete(oldKey);
        } catch {
          // the old photo is already replaced; a leftover blob is harmless
        }
      }
      ctx.invalidateQueries();
      return { user: await publicUser(ctx, { ...me, photoBlobKey: key }) };
    },
  }),

  removeProfilePhoto: defineAction({
    description:
      "Removes the signed-in user's profile photo, so their avatar falls back to the initial letters on their gradient colour.",
    request: z.object({ token: tokenField }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.users)
        .set({ photoBlobKey: null })
        .where(eq(schema.users.id, me.id));
      if (me.photoBlobKey) {
        try {
          await ctx.blobs.delete(me.photoBlobKey);
        } catch {
          // already gone — the profile no longer points at it anyway
        }
      }
      ctx.invalidateQueries();
      return { user: await publicUser(ctx, { ...me, photoBlobKey: null }) };
    },
  }),

  setAccountPrivacy: defineAction({
    description:
      "Switches the signed-in user's account between public and private. A public account can be found by everyone in the name search and the people list; a private account is visible there only to people already connected to the user (contacts and standing requests), and strangers cannot send it a connection request.",
    request: z.object({
      token: tokenField,
      isPrivate: z.boolean(),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const value = args.isPrivate ? 1 : 0;
      await db
        .update(schema.users)
        .set({ isPrivate: value })
        .where(eq(schema.users.id, me.id));
      ctx.invalidateQueries();
      return { user: await publicUser(ctx, { ...me, isPrivate: value }) };
    },
  }),

  saveProfile: defineAction({
    description:
      "Saves the signed-in user's personal profile — marital status (single, married, widowed, divorced or in a relationship), education, whether they have children, their age and their country. Right after registering the app asks for this profile first; only after saving it does the person enter the friends room, where they can search for friends, send friend requests and chat or video-call the friends who are online. The same action edits the profile later. Other people see these details beside the user's name.",
    request: z.object({
      token: tokenField,
      maritalStatus: z.enum([
        "single",
        "married",
        "widowed",
        "divorced",
        "partner",
      ]),
      education: z.enum([
        "basic",
        "secondary",
        "vocational",
        "university",
        "other",
      ]),
      hasChildren: z.boolean(),
      age: z
        .number()
        .int()
        .min(18, "Vek musí byť od 18 do 120 rokov.")
        .max(120, "Vek musí byť od 18 do 120 rokov."),
      country: z.string().trim().min(1, "Zadaj krajinu.").max(60),
    }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const values = {
        maritalStatus: args.maritalStatus,
        education: args.education,
        hasChildren: args.hasChildren ? 1 : 0,
        age: args.age,
        country: args.country,
        profileCompletedAt: me.profileCompletedAt ?? new Date(),
      };
      await db
        .update(schema.users)
        .set(values)
        .where(eq(schema.users.id, me.id));
      ctx.invalidateQueries();
      return { user: await publicUser(ctx, { ...me, ...values }) };
    },
  }),

  confirmDeleteNotice: defineAction({
    description:
      "Records that the signed-in user confirmed they read the one-time notice that messages, photos and videos in Ediechatt are deleted automatically after 24 hours and video calls are not recorded. The notice appears only once: as soon as the person confirms it, it disappears from the display and is never shown to this account again.",
    request: z.object({ token: tokenField }),
    response: z.object({ user: userShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const confirmedAt = me.deleteNoticeConfirmedAt ?? new Date();
      if (me.deleteNoticeConfirmedAt == null) {
        await db
          .update(schema.users)
          .set({ deleteNoticeConfirmedAt: confirmedAt })
          .where(eq(schema.users.id, me.id));
      }
      ctx.invalidateQueries();
      return {
        user: await publicUser(ctx, {
          ...me,
          deleteNoticeConfirmedAt: confirmedAt,
        }),
      };
    },
  }),

  listContacts: defineAction({
    description:
      "Lists all contacts with the latest message preview in each conversation, most recently active first.",
    request: z.object({ token: tokenField }),
    response: z.object({ contacts: z.array(contactShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      // Messages/photos/videos older than 24 hours are gone before
      // the previews are read, so no preview outlives its message.
      await purgeExpiredChatMedia(ctx);
      const contacts = await db.select().from(schema.contacts);
      const myBlocks = await db
        .select()
        .from(schema.blocks)
        .where(eq(schema.blocks.userId, me.id));
      const blockedIds = new Set(myBlocks.map((b) => b.contactId));
      const allUsers = await db.select().from(schema.users);
      const photosByName = await photoUrlsByName(ctx, allUsers);
      // Presence of the registered person behind each contact,
      // matched by folded name exactly like the profile photo.
      const userByName = new Map<string, UserRow>();
      for (const u of allUsers) {
        const key = foldName(u.name);
        if (!userByName.has(key)) userByName.set(key, u);
      }
      const hiddenChat = await hiddenMessageIds(ctx, "chat", me.id);
      const removedRows = await db
        .select()
        .from(schema.profileModeration)
        .where(
          and(
            eq(schema.profileModeration.userId, me.id),
            eq(schema.profileModeration.kind, "remove"),
          ),
        );
      const removedUserIds = new Set(removedRows.map((r) => r.targetUserId));
      const result: z.infer<typeof contactShape>[] = [];
      for (const c of contacts) {
        // The contact standing for me is not a chat partner — never
        // list myself in my own chat list (or call picker).
        if (foldName(c.name) === foldName(me.name)) continue;
        // A profile I removed (odstrániť profil) leaves my chat list.
        const contactUser = userByName.get(foldName(c.name));
        if (contactUser && removedUserIds.has(contactUser.id)) continue;
        // The preview is the newest message of the whole pair
        // conversation (see conversationContactIds), so a reply the
        // other person wrote under my contact also shows here — but
        // only THAT person's rows, never a third person's reply that
        // also landed under my contact.
        const contactIds = await conversationContactIds(ctx, me, c);
        const belongsHere = await conversationMessageFilter(ctx, me, c);
        const msgs = await db
          .select()
          .from(schema.messages)
          .where(inArray(schema.messages.contactId, contactIds))
          .orderBy(desc(schema.messages.id))
          .limit(100);
        const last = msgs.find(
          (m) => belongsHere(m) && !hiddenChat.has(m.id),
        );
        result.push({
          id: c.id,
          name: c.name,
          color: c.color,
          photoUrl: photosByName.get(foldName(c.name)) ?? null,
          lastMessage: last
            ? last.kind === "gift"
              ? `Darček: ${last.giftName ?? ""}`
              : last.kind === "media"
                ? last.mediaType === "video"
                  ? "Video"
                  : "Fotka"
                : last.body
            : null,
          lastMessageAt: last ? last.createdAt.toISOString() : null,
          blocked: blockedIds.has(c.id),
          online: (() => {
            const cu = userByName.get(foldName(c.name));
            return cu ? isOnline(cu) : false;
          })(),
        });
      }
      result.sort((a, b) => {
        const at = a.lastMessageAt ? Date.parse(a.lastMessageAt) : 0;
        const bt = b.lastMessageAt ? Date.parse(b.lastMessageAt) : 0;
        return bt - at || b.id - a.id;
      });
      return { contacts: result };
    },
  }),

  searchPeople: defineAction({
    description:
      "Searches registered Edie chatt users by name (case- and diacritics-insensitive) so the signed-in user can find a real person and send them a connection request; each result carries the relation between the two (no request yet, request sent, request received, or already connected) and the shared contact when one exists.",
    request: z.object({
      token: tokenField,
      query: z.string().trim().min(1).max(60),
    }),
    response: z.object({ people: z.array(personShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const needle = foldName(args.query);
      if (!needle) return { people: [] };
      const allUsers = await db.select().from(schema.users);
      const matched = allUsers
        .filter((u) => u.id !== me.id && foldName(u.name).includes(needle))
        .slice(0, 20);
      const people = await peopleWithRelations(ctx, me, matched);
      // Private accounts are invisible to strangers: only people who
      // are already connected to them (or have a request standing
      // either way) can find them here.
      const privateById = new Map(
        allUsers.map((u) => [u.id, u.isPrivate === 1]),
      );
      return {
        people: people.filter(
          (p) => !privateById.get(p.id) || p.relation !== "none",
        ),
      };
    },
  }),

  listPeople: defineAction({
    description:
      "Lists all other registered Edie chatt users so the signed-in user can find a person and send them a connection request without typing a name; each result carries the relation between the two (no request yet, request sent, request received, or already connected) and the shared contact when one exists.",
    request: z.object({ token: tokenField }),
    response: z.object({ people: z.array(personShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const allUsers = await db.select().from(schema.users);
      const others = allUsers
        .filter((u) => u.id !== me.id)
        .sort((a, b) => a.name.localeCompare(b.name, "sk"))
        .slice(0, 50);
      const people = await peopleWithRelations(ctx, me, others);
      // Private accounts show only to people already connected to
      // them — the same rule as the name search.
      const privateById = new Map(
        allUsers.map((u) => [u.id, u.isPrivate === 1]),
      );
      return {
        people: people.filter(
          (p) => !privateById.get(p.id) || p.relation !== "none",
        ),
      };
    },
  }),

  listFriends: defineAction({
    description:
      "Lists the signed-in user's friends for the friends room (miestnosť priateľov): everyone whose connection request was accepted, online friends first, each with their filled-in profile (marital status, education, children, age, country), their online state and the shared contact that opens the chat and the video call with them.",
    request: z.object({ token: tokenField }),
    response: z.object({ friends: z.array(personShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const allUsers = await db.select().from(schema.users);
      const others = allUsers.filter((u) => u.id !== me.id);
      const people = await peopleWithRelations(ctx, me, others);
      const friends = people.filter(
        (p) => p.relation === "friends" && !p.blockedByMe,
      );
      friends.sort(
        (a, b) =>
          Number(b.online) - Number(a.online) ||
          a.name.localeCompare(b.name, "sk"),
      );
      return { friends };
    },
  }),

  sendFriendRequest: defineAction({
    description:
      "Sends a connection request to another registered Edie chatt user (found by name search or the people list). When that person accepts, the shared contact for them is created and the two can chat, call and send each other gifts. When the other person has already sent a request back, sending accepts theirs instead and connects the two immediately. Sending again while a request is already waiting changes nothing.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
    }),
    response: z.object({
      status: z.enum(["request_sent", "friends"]),
      contactId: z.number().nullable(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{
      status: "request_sent" | "friends";
      contactId: number | null;
    }> {
      const me = await requireUser(ctx, args.token);
      if (args.userId === me.id) {
        throw new Error("Nemôžeš poslať žiadosť sám sebe.");
      }
      const db = ctx.db<typeof schema>();
      const targetRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.userId));
      const target = targetRows[0];
      if (!target) throw new Error("Človek sa nenašiel.");
      const theirModeration = await moderationKinds(ctx, target.id, me.id);
      if (theirModeration.has("block") || theirModeration.has("restrict")) {
        throw new Error("Používateľ nie je dostupný.");
      }
      const myModeration = await moderationKinds(ctx, me.id, target.id);
      if (myModeration.has("block")) {
        throw new Error(
          "Túto osobu máš zablokovanú. Najprv ju odblokuj na jej profile.",
        );
      }
      // Asking again after removing the profile brings it back.
      if (myModeration.has("remove")) {
        await db
          .delete(schema.profileModeration)
          .where(
            and(
              eq(schema.profileModeration.userId, me.id),
              eq(schema.profileModeration.targetUserId, target.id),
              eq(schema.profileModeration.kind, "remove"),
            ),
          );
      }
      const between = await db
        .select()
        .from(schema.friendRequests)
        .where(
          or(
            and(
              eq(schema.friendRequests.requesterUserId, me.id),
              eq(schema.friendRequests.addresseeUserId, target.id),
            ),
            and(
              eq(schema.friendRequests.requesterUserId, target.id),
              eq(schema.friendRequests.addresseeUserId, me.id),
            ),
          ),
        );
      // Already connected (a request between the two of us was
      // accepted) — make sure both sides have the contact standing
      // for the other person and say so. A shared contact standing
      // for the target alone never counts: it may exist because
      // somebody ELSE connected with them, and treating it as my
      // connection bypassed both the request and private accounts.
      if (between.some((r) => r.status === "accepted")) {
        const contact = await findOrCreateContactForUser(ctx, target);
        await findOrCreateContactForUser(ctx, me);
        return { status: "friends", contactId: contact.id };
      }
      // My request is already waiting for their answer.
      if (
        between.some(
          (r) => r.status === "pending" && r.requesterUserId === me.id,
        )
      ) {
        return { status: "request_sent", contactId: null };
      }
      // They already asked me — sending back accepts their request.
      const theirPending = between.find(
        (r) => r.status === "pending" && r.requesterUserId === target.id,
      );
      if (theirPending) {
        await db
          .update(schema.friendRequests)
          .set({ status: "accepted", respondedAt: new Date() })
          .where(eq(schema.friendRequests.id, theirPending.id));
        const contact = await findOrCreateContactForUser(ctx, target);
        const myContact = await findOrCreateContactForUser(ctx, me);
        // Intro messages sit under the addressee's contact, exactly
        // like a normal message the requester sent into that chat,
        // so both sides see them in the merged conversation.
        await settleRequestMessages(ctx, theirPending, myContact.id);
        ctx.invalidateQueries();
        return { status: "friends", contactId: contact.id };
      }
      // A private account cannot be approached by a stranger: every
      // pre-existing relationship between the two returned above, so
      // reaching this point means there is none — refuse the new
      // request. (The private user can still send requests out, and
      // their contacts are unaffected.)
      if (target.isPrivate === 1) {
        throw new Error(
          "Tento účet je súkromný — vidia ho len jeho kontakty.",
        );
      }
      await db.insert(schema.friendRequests).values({
        requesterUserId: me.id,
        requesterName: me.name,
        addresseeUserId: target.id,
        addresseeName: target.name,
        status: "pending",
      });
      ctx.invalidateQueries();
      return { status: "request_sent", contactId: null };
    },
  }),

  listFriendRequests: defineAction({
    description:
      "Lists the connection requests other registered users have sent to the signed-in user that are still waiting for an answer, newest first, so they can accept or decline them.",
    request: z.object({ token: tokenField }),
    response: z.object({ requests: z.array(friendRequestShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.friendRequests)
        .where(
          and(
            eq(schema.friendRequests.addresseeUserId, me.id),
            eq(schema.friendRequests.status, "pending"),
          ),
        )
        .orderBy(desc(schema.friendRequests.id));
      const allUsers = await db.select().from(schema.users);
      const colorById = new Map(allUsers.map((u) => [u.id, u.color]));
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const photos = await photoUrlsByUserId(ctx, allUsers);
      const introByRequest = new Map<number, string[]>();
      if (rows.length > 0) {
        const introRows = await db
          .select()
          .from(schema.friendRequestMessages)
          .where(
            inArray(
              schema.friendRequestMessages.requestId,
              rows.map((r) => r.id),
            ),
          )
          .orderBy(asc(schema.friendRequestMessages.id));
        for (const row of introRows) {
          const list = introByRequest.get(row.requestId) ?? [];
          list.push(row.body);
          introByRequest.set(row.requestId, list);
        }
      }
      return {
        requests: rows.map((r) => ({
          id: r.id,
          requesterUserId: r.requesterUserId,
          requesterName: r.requesterName,
          requesterColor: colorById.get(r.requesterUserId) ?? "blue",
          requesterPhotoUrl: photos.get(r.requesterUserId) ?? null,
          requesterOnline: (() => {
            const ru = userById.get(r.requesterUserId);
            return ru ? isOnline(ru) : false;
          })(),
          ...(() => {
            const ru = userById.get(r.requesterUserId);
            const p = ru
              ? profileOf(ru)
              : {
                  maritalStatus: null,
                  education: null,
                  hasChildren: null,
                  age: null,
                  country: null,
                };
            return {
              requesterMaritalStatus: p.maritalStatus,
              requesterEducation: p.education,
              requesterHasChildren: p.hasChildren,
              requesterAge: p.age,
              requesterCountry: p.country,
            };
          })(),
          createdAt: r.createdAt.toISOString(),
          messages: introByRequest.get(r.id) ?? [],
        })),
      };
    },
  }),

  respondFriendRequest: defineAction({
    description:
      "Accepts or declines a pending connection request addressed to the signed-in user. Accepting creates the shared contacts standing for both people and returns the one for the person who asked, so the two can chat, call and send each other gifts right away.",
    request: z.object({
      token: tokenField,
      requestId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({
      ok: z.literal(true),
      contact: z
        .object({
          id: z.number(),
          name: z.string(),
          color: z.string(),
          photoUrl: z.string().nullable(),
        })
        .nullable(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{
      ok: true;
      contact: {
        id: number;
        name: string;
        color: string;
        photoUrl: string | null;
      } | null;
    }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.friendRequests)
        .where(eq(schema.friendRequests.id, args.requestId));
      const req = rows[0];
      if (!req || req.addresseeUserId !== me.id) {
        throw new Error("Žiadosť sa nenašla.");
      }
      if (req.status !== "pending") {
        throw new Error("Na túto žiadosť si už odpovedal.");
      }
      await db
        .update(schema.friendRequests)
        .set({
          status: args.accept ? "accepted" : "declined",
          respondedAt: new Date(),
        })
        .where(eq(schema.friendRequests.id, req.id));
      let contact: {
        id: number;
        name: string;
        color: string;
        photoUrl: string | null;
      } | null = null;
      if (args.accept) {
        const requesterRows = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, req.requesterUserId));
        const requester = requesterRows[0];
        if (requester) {
          // The contact standing for the person who asked — the chat
          // the accepter lands in. Also create the contact standing
          // for the accepter, so the requester can call, chat and gift
          // them by name right away too: in this app a person is
          // reached through the contact named after them.
          contact = await findOrCreateContactForUser(ctx, requester);
          const myContact = await findOrCreateContactForUser(ctx, me);
          // The 3 introductory messages land in the new chat, under
          // my contact like a normal message sent to me.
          await settleRequestMessages(ctx, req, myContact.id);
        }
      } else {
        // Declined: the introductory messages are erased.
        await settleRequestMessages(ctx, req, null);
      }
      ctx.invalidateQueries();
      return { ok: true, contact };
    },
  }),

  sendRequestMessage: defineAction({
    description:
      "Writes one introductory message together with the signed-in user's pending connection request to another registered user. At most 3 such messages may be written before the other person accepts; they read them with the request, and on acceptance the messages move into the new chat. After acceptance the two are saved as friends/contacts and write normally in the chat instead.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({
      ok: z.literal(true),
      sent: z.number(),
      remaining: z.number(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; sent: number; remaining: number }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.friendRequests)
        .where(
          and(
            eq(schema.friendRequests.requesterUserId, me.id),
            eq(schema.friendRequests.addresseeUserId, args.userId),
            eq(schema.friendRequests.status, "pending"),
          ),
        );
      const req = rows[0];
      if (!req) {
        throw new Error(
          "Najprv pošli žiadosť tlačidlom Poslať žiadosť, potom môžeš napísať správu.",
        );
      }
      const theirModeration = await moderationKinds(ctx, args.userId, me.id);
      if (theirModeration.has("block") || theirModeration.has("restrict")) {
        throw new Error("Používateľ nie je dostupný.");
      }
      const existing = await db
        .select()
        .from(schema.friendRequestMessages)
        .where(eq(schema.friendRequestMessages.requestId, req.id));
      if (existing.length >= REQUEST_MESSAGE_LIMIT) {
        throw new Error(
          "Už si napísal 3 správy. Ďalšie budeš môcť písať, keď osoba žiadosť prijme.",
        );
      }
      await db.insert(schema.friendRequestMessages).values({
        requestId: req.id,
        senderUserId: me.id,
        body: args.body,
      });
      ctx.invalidateQueries();
      const sent = existing.length + 1;
      return { ok: true, sent, remaining: REQUEST_MESSAGE_LIMIT - sent };
    },
  }),

  moderateProfile: defineAction({
    description:
      "Profile moderation from another person's profile panel: block (zablokovať) stops them writing, calling, gifting and sending requests to me and ends any friendship/request between us; restrict (obmedziť) stops them writing, calling, gifting and sending requests while the profile stays visible; remove (odstrániť profil) takes the person out of my friends and chat list without deleting their account. unblock/unrestrict undo block/restrict.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      action: z.enum(["block", "unblock", "restrict", "unrestrict", "remove"]),
    }),
    response: z.object({
      ok: z.literal(true),
      blocked: z.boolean(),
      restricted: z.boolean(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; blocked: boolean; restricted: boolean }> {
      const me = await requireUser(ctx, args.token);
      if (args.userId === me.id) {
        throw new Error("Vlastný profil sa takto upraviť nedá.");
      }
      const db = ctx.db<typeof schema>();
      const targetRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.userId));
      const target = targetRows[0];
      if (!target) throw new Error("Človek sa nenašiel.");
      const setKind = async (kind: ModerationKind, on: boolean) => {
        if (on) {
          const kinds = await moderationKinds(ctx, me.id, target.id);
          if (!kinds.has(kind)) {
            await db.insert(schema.profileModeration).values({
              userId: me.id,
              targetUserId: target.id,
              kind,
            });
          }
        } else {
          await db
            .delete(schema.profileModeration)
            .where(
              and(
                eq(schema.profileModeration.userId, me.id),
                eq(schema.profileModeration.targetUserId, target.id),
                eq(schema.profileModeration.kind, kind),
              ),
            );
        }
      };
      const endRelationship = async () => {
        const between = await db
          .select()
          .from(schema.friendRequests)
          .where(
            or(
              and(
                eq(schema.friendRequests.requesterUserId, me.id),
                eq(schema.friendRequests.addresseeUserId, target.id),
              ),
              and(
                eq(schema.friendRequests.requesterUserId, target.id),
                eq(schema.friendRequests.addresseeUserId, me.id),
              ),
            ),
          );
        for (const r of between) {
          await settleRequestMessages(ctx, r, null);
          await db
            .delete(schema.friendRequests)
            .where(eq(schema.friendRequests.id, r.id));
        }
      };
      if (args.action === "block") {
        await setKind("block", true);
        await endRelationship();
        // Also the classic contact block, so every existing check
        // (chat, gifts, calls) stops them right away.
        const contact = await findContactForUser(ctx, target);
        if (contact && !(await isBlocked(ctx, me.id, contact.id))) {
          await db.insert(schema.blocks).values({
            userId: me.id,
            contactId: contact.id,
          });
        }
      } else if (args.action === "unblock") {
        await setKind("block", false);
        const contact = await findContactForUser(ctx, target);
        if (contact) {
          await db
            .delete(schema.blocks)
            .where(
              and(
                eq(schema.blocks.userId, me.id),
                eq(schema.blocks.contactId, contact.id),
              ),
            );
        }
      } else if (args.action === "restrict") {
        await setKind("restrict", true);
      } else if (args.action === "unrestrict") {
        await setKind("restrict", false);
      } else {
        await setKind("remove", true);
        await endRelationship();
      }
      const kinds = await moderationKinds(ctx, me.id, target.id);
      ctx.invalidateQueries();
      return {
        ok: true,
        blocked: kinds.has("block"),
        restricted: kinds.has("restrict"),
      };
    },
  }),

  reportUser: defineAction({
    description:
      "Reports another registered user's profile (nahlásiť) for breaking the community rules, with a reason and an optional note; the report is stored for the app owner to review.",
    request: z.object({
      token: tokenField,
      userId: z.number().int().positive(),
      reason: z.enum(["spam", "harassment", "scam", "inappropriate", "other"]),
      details: z.string().trim().max(500).optional(),
    }),
    response: z.object({ ok: z.literal(true), reportId: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; reportId: number }> {
      const me = await requireUser(ctx, args.token);
      if (args.userId === me.id) {
        throw new Error("Vlastný profil nahlásiť nemôžeš.");
      }
      const db = ctx.db<typeof schema>();
      const targetRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.userId));
      const target = targetRows[0];
      if (!target) throw new Error("Človek sa nenašiel.");
      const inserted = await db
        .insert(schema.userReports)
        .values({
          reporterUserId: me.id,
          reporterName: me.name,
          targetUserId: target.id,
          targetName: target.name,
          reason: args.reason,
          details: args.details ? args.details : null,
        })
        .returning({ id: schema.userReports.id });
      const row = inserted[0];
      if (!row) throw new Error("Nahlásenie sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return { ok: true, reportId: row.id };
    },
  }),

  addContact: defineAction({
    description:
      "Adds a new contact by name for a person who is not registered yet and returns it; when a contact with the same name already exists, that existing contact is returned instead of creating a duplicate. A person who IS registered cannot be added directly — they first have to accept a connection request (sendFriendRequest).",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(1).max(60),
    }),
    response: z.object({
      contact: z.object({
        id: z.number(),
        name: z.string(),
        color: z.string(),
        photoUrl: z.string().nullable(),
      }),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.contacts);
      const key = foldName(args.name);
      if (key === foldName(me.name)) {
        throw new Error("Sám seba si ako kontakt pridať nemôžeš.");
      }
      // A registered person joins through a request they accept, not by
      // being added directly — otherwise anyone could open a chat with
      // anybody without them agreeing. This check comes FIRST: when a
      // shared contact for them already exists (somebody else
      // connected with them), returning it here handed the chat to
      // any stranger without a request. Only an accepted request
      // between the two of us makes the existing contact mine to open.
      const allUsers = await db.select().from(schema.users);
      const registered = allUsers.find(
        (u) => u.id !== me.id && foldName(u.name) === key,
      );
      if (registered) {
        const relations = await loadRelations(ctx, me);
        if (relations.get(registered.id)?.relation !== "friends") {
          throw new Error(
            `${registered.name} je v Edie chatt — pošli mu žiadosť tlačidlom „Poslať žiadosť" a keď ju prijme, môžete si písať, volať a posielať darčeky.`,
          );
        }
      }
      const dupe = existing.find((c) => foldName(c.name) === key);
      if (dupe) {
        return {
          contact: {
            id: dupe.id,
            name: dupe.name,
            color: dupe.color,
            photoUrl: registered
              ? await photoUrlForKey(ctx, registered.photoBlobKey)
              : null,
          },
        };
      }
      const color =
        AVATAR_COLORS[existing.length % AVATAR_COLORS.length] ?? "blue";
      const inserted = await db
        .insert(schema.contacts)
        .values({ name: args.name, color })
        .returning({
          id: schema.contacts.id,
          name: schema.contacts.name,
          color: schema.contacts.color,
        });
      const contact = inserted[0];
      if (!contact) throw new Error("Kontakt sa nepodarilo pridať.");
      ctx.invalidateQueries();
      return { contact: { ...contact, photoUrl: null } };
    },
  }),

  deleteContact: defineAction({
    description:
      "Deletes a contact together with its messages and call history.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const contact = await requireContact(ctx, args.contactId);
      // Everything that points at this contact must go with it, or
      // the final contact delete breaks on a foreign key — that is
      // exactly what used to happen with anyone the user had ever
      // called: the messages were already deleted, the contact
      // stayed, and the app showed "Something went wrong". Call
      // sessions point at the contact from BOTH sides (the dialed
      // contact and the caller's own contact), and their signals,
      // invites, participants and group signals point at the
      // session, so those children go first. Reports point at the
      // contact too. Payment records (transactions, the founder's
      // commissions, coin balances) carry no such link and stay,
      // exactly as when a single gift message is deleted.
      const other = await findUserForContact(ctx, contact, me.id);
      const mine = other ? await findContactForUser(ctx, me) : null;
      // The whole conversation: the rows under this contact plus
      // the other person's replies, which live under MY contact
      // (see conversationContactIds) — leaving those behind would
      // resurrect half the chat if the person were added again.
      const messageRows = await db
        .select({ id: schema.messages.id })
        .from(schema.messages)
        .where(
          other && mine && mine.id !== contact.id
            ? or(
                eq(schema.messages.contactId, contact.id),
                and(
                  eq(schema.messages.contactId, mine.id),
                  eq(schema.messages.senderUserId, other.id),
                ),
              )
            : eq(schema.messages.contactId, contact.id),
        );
      const messageIds = messageRows.map((r) => r.id);
      const sessionRows = await db
        .select({ id: schema.callSessions.id })
        .from(schema.callSessions)
        .where(
          or(
            eq(schema.callSessions.contactId, contact.id),
            eq(schema.callSessions.callerContactId, contact.id),
          ),
        );
      const sessionIds = sessionRows.map((r) => r.id);
      // One batch: either the contact and everything tied to it
      // disappears together, or nothing does — never again the
      // half-deleted state (messages gone, contact still listed).
      const statements: BatchItem<"sqlite">[] = [];
      if (sessionIds.length > 0) {
        statements.push(
          db
            .delete(schema.callSignals)
            .where(inArray(schema.callSignals.sessionId, sessionIds)),
          db
            .delete(schema.callInvites)
            .where(inArray(schema.callInvites.sessionId, sessionIds)),
          db
            .delete(schema.callParticipants)
            .where(inArray(schema.callParticipants.sessionId, sessionIds)),
          db
            .delete(schema.callGroupSignals)
            .where(inArray(schema.callGroupSignals.sessionId, sessionIds)),
          db
            .delete(schema.callSessions)
            .where(inArray(schema.callSessions.id, sessionIds)),
        );
      }
      if (messageIds.length > 0) {
        statements.push(
          db
            .delete(schema.messageHidden)
            .where(
              and(
                eq(schema.messageHidden.scope, "chat"),
                inArray(schema.messageHidden.messageId, messageIds),
              ),
            ),
          db
            .delete(schema.messages)
            .where(inArray(schema.messages.id, messageIds)),
        );
      }
      statements.push(
        db
          .delete(schema.calls)
          .where(eq(schema.calls.contactId, contact.id)),
        db
          .delete(schema.blocks)
          .where(eq(schema.blocks.contactId, contact.id)),
        db
          .delete(schema.reports)
          .where(eq(schema.reports.contactId, contact.id)),
        // A paid own-media gift keeps its purchase record; only the
        // pointer at the deleted contact is cleared.
        db
          .update(schema.mediaGiftPurchases)
          .set({ sentContactId: null })
          .where(eq(schema.mediaGiftPurchases.sentContactId, contact.id)),
        db
          .delete(schema.contacts)
          .where(eq(schema.contacts.id, contact.id)),
      );
      const [first, ...rest] = statements;
      if (!first) {
        throw new Error(
          "Kontakt sa nepodarilo odstrániť. Skús to prosím znova.",
        );
      }
      try {
        await db.batch([first, ...rest]);
      } catch {
        throw new Error(
          "Kontakt sa nepodarilo odstrániť. Skús to prosím znova.",
        );
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  blockContact: defineAction({
    description:
      "Blocks a contact for the signed-in user: they can no longer send that contact messages or gifts until they unblock them. Blocking is personal and does not change the shared conversation for anyone else.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      await requireContact(ctx, args.contactId);
      const db = ctx.db<typeof schema>();
      if (!(await isBlocked(ctx, user.id, args.contactId))) {
        await db.insert(schema.blocks).values({
          userId: user.id,
          contactId: args.contactId,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  unblockContact: defineAction({
    description:
      "Removes the signed-in user's block on a contact, so they can write to that contact and send gifts again.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      await requireContact(ctx, args.contactId);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.blocks)
        .where(
          and(
            eq(schema.blocks.userId, user.id),
            eq(schema.blocks.contactId, args.contactId),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listBlocked: defineAction({
    description:
      "Lists the contacts the signed-in user has blocked, most recently blocked first, so they can review and unblock them.",
    request: z.object({ token: tokenField }),
    response: z.object({ blocked: z.array(blockedShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          block: schema.blocks,
          name: schema.contacts.name,
          color: schema.contacts.color,
        })
        .from(schema.blocks)
        .innerJoin(
          schema.contacts,
          eq(schema.blocks.contactId, schema.contacts.id),
        )
        .where(eq(schema.blocks.userId, user.id))
        .orderBy(desc(schema.blocks.id));
      const photosByName = await photoUrlsByName(
        ctx,
        await db.select().from(schema.users),
      );
      return {
        blocked: rows.map((r) => ({
          contactId: r.block.contactId,
          name: r.name,
          color: r.color,
          photoUrl: photosByName.get(foldName(r.name)) ?? null,
          blockedAt: r.block.createdAt.toISOString(),
        })),
      };
    },
  }),

  reportContact: defineAction({
    description:
      "Reports a contact for breaking the community rules (spam, harassment, scam, inappropriate content or other) with an optional note. The report is stored for the app owner to review.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      reason: z.enum(["spam", "harassment", "scam", "inappropriate", "other"]),
      details: z.string().trim().max(500).optional(),
    }),
    response: z.object({ ok: z.literal(true), reportId: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; reportId: number }> {
      const user = await requireUser(ctx, args.token);
      const contact = await requireContact(ctx, args.contactId);
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.reports)
        .values({
          reporterUserId: user.id,
          reporterName: user.name,
          contactId: contact.id,
          contactName: contact.name,
          reason: args.reason,
          details: args.details ? args.details : null,
        })
        .returning({ id: schema.reports.id });
      const row = inserted[0];
      if (!row) throw new Error("Nahlásenie sa nepodarilo odoslať.");
      // Fraud protection: a contact reported by several different
      // people is flagged in the security log for the owner to review
      // (the event is written once, when the threshold is reached).
      const allReports = await db
        .select()
        .from(schema.reports)
        .where(eq(schema.reports.contactId, contact.id));
      const reporterCount = new Set(allReports.map((r) => r.reporterUserId))
        .size;
      if (reporterCount === REPORT_FLAG_THRESHOLD) {
        await logSecurityEvent(ctx, {
          userId: null,
          userName: contact.name,
          kind: "contact_flagged",
          detail: `Kontakt ${contact.name} nahlásili ${reporterCount} rôzni ľudia — odporúčané na kontrolu majiteľom (blokovanie a nahlásenia v podmienkach, bod 12).`,
        });
      }
      ctx.invalidateQueries();
      return { ok: true, reportId: row.id };
    },
  }),

  listMessages: defineAction({
    description:
      "Lists the messages of one conversation, oldest first, capped at the latest 200. Text messages, photos and videos older than 24 hours are deleted automatically before the list is read (the owner's 24-hour rule); plain banknote gift cards stay as the visible gift record.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      limit: z.number().int().positive().max(200).default(200),
    }),
    response: z.object({ messages: z.array(messageShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const contact = await requireContact(ctx, args.contactId);
      // Messages, photos and videos older than 24 hours leave the
      // chat by themselves before the list is read.
      await purgeExpiredChatMedia(ctx);
      // Merge the pair's two threads (see conversationContactIds):
      // my messages to this person sit under their contact, their
      // replies to me under mine — both belong to one conversation.
      const contactIds = await conversationContactIds(ctx, me, contact);
      const belongsHere = await conversationMessageFilter(ctx, me, contact);
      const fetched = await db
        .select()
        .from(schema.messages)
        .where(inArray(schema.messages.contactId, contactIds))
        .orderBy(desc(schema.messages.id))
        .limit(1000);
      const hidden = await hiddenMessageIds(ctx, "chat", me.id);
      const rows = fetched
        .filter((m) => belongsHere(m) && !hidden.has(m.id))
        .slice(0, args.limit);
      rows.reverse();
      const messages = await Promise.all(
        rows.map(async (m) => ({
          id: m.id,
          // "me"/"contact" is relative to the READER: the stored flag
          // was written from the sender's side, so for the merged pair
          // conversation it is recomputed from who actually sent the
          // message versus who is asking. Legacy rows without a
          // sender user keep their stored flag.
          sender:
            m.senderUserId != null
              ? m.senderUserId === me.id
                ? ("me" as const)
                : ("contact" as const)
              : m.sender,
          senderUserId: m.senderUserId,
          senderName: m.senderName,
          kind: m.kind,
          body: m.body,
          giftId: m.giftId,
          giftName: m.giftName,
          giftIcon: m.giftIcon,
          giftCoins: m.giftCoins,
          mediaUrl: await photoUrlForKey(ctx, m.mediaBlobKey),
          mediaType: m.mediaType ?? null,
          mediaMime: m.mediaMime ?? null,
          createdAt: m.createdAt.toISOString(),
          mediaExpiresAt:
            m.kind === "media"
              ? new Date(m.createdAt.getTime() + CHAT_MEDIA_TTL_MS).toISOString()
              : null,
        })),
      );
      return { messages };
    },
  }),

  sendMessage: defineAction({
    description:
      "Sends a text message into a conversation, signed with the signed-in user's name.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
      await requireNotBlockedByRecipient(ctx, user, contact);
      // Anti-spam protection: one account can send at most
      // MESSAGE_RATE_LIMIT messages per minute across all chats.
      const recentMessages = await db
        .select({ id: schema.messages.id })
        .from(schema.messages)
        .where(
          and(
            eq(schema.messages.senderUserId, user.id),
            gte(
              schema.messages.createdAt,
              new Date(Date.now() - MESSAGE_RATE_WINDOW_MS),
            ),
          ),
        );
      if (recentMessages.length >= MESSAGE_RATE_LIMIT) {
        throw new Error(
          "Posielaš správy príliš rýchlo (ochrana proti spamu). Počkaj chvíľu a skús to znova.",
        );
      }
      const inserted = await db
        .insert(schema.messages)
        .values({
          contactId: args.contactId,
          sender: "me",
          senderUserId: user.id,
          senderName: user.name,
          kind: "text",
          body: args.body,
        })
        .returning({ id: schema.messages.id });
      const row = inserted[0];
      if (!row) throw new Error("Správu sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  sendChatMedia: defineAction({
    description:
      "Sends a photo or video from the signed-in user's own phone gallery into a 1:1 chat. The other person can download it into their own gallery for 24 hours; after 24 hours the system deletes the photo/video from the chat automatically.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      mediaType: z.enum(["photo", "video"]),
      mimeType: z.string().trim().min(1).max(80),
      dataBase64: z.string().min(1).max(24_000_000),
    }),
    response: z.object({ id: z.number(), mediaExpiresAt: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
      await requireNotBlockedByRecipient(ctx, user, contact);
      const isVideo = args.mediaType === "video";
      const allowedMimes: readonly string[] = isVideo
        ? MEDIA_VIDEO_MIMES
        : MEDIA_PHOTO_MIMES;
      if (!allowedMimes.includes(args.mimeType)) {
        throw new Error(
          isVideo
            ? "Toto video sa nepodarilo prečítať. Skús video vo formáte MP4, WebM alebo MOV."
            : "Túto fotku sa nepodarilo prečítať. Skús fotku vo formáte JPG, PNG alebo WebP.",
        );
      }
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(args.dataBase64);
      } catch {
        throw new Error(
          isVideo
            ? "Video sa nepodarilo prečítať. Skús iné video."
            : "Fotku sa nepodarilo prečítať. Skús iný obrázok.",
        );
      }
      const maxBytes = isVideo ? MEDIA_VIDEO_MAX_BYTES : MEDIA_PHOTO_MAX_BYTES;
      if (bytes.length === 0 || bytes.length > maxBytes) {
        throw new Error(
          isVideo
            ? "Video je príliš veľké. Vyber video do 15 MB."
            : "Fotka je príliš veľká. Vyber fotku do 4 MB.",
        );
      }
      const key = `chat-media/user-${user.id}-${Date.now()}-${randomHex(4)}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const inserted = await db
        .insert(schema.messages)
        .values({
          contactId: args.contactId,
          sender: "me",
          senderUserId: user.id,
          senderName: user.name,
          kind: "media",
          body: "",
          mediaBlobKey: key,
          mediaType: args.mediaType,
          mediaMime: args.mimeType,
        })
        .returning({ id: schema.messages.id, createdAt: schema.messages.createdAt });
      const row = inserted[0];
      if (!row) throw new Error("Fotku/video sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return {
        id: row.id,
        mediaExpiresAt: new Date(
          row.createdAt.getTime() + CHAT_MEDIA_TTL_MS,
        ).toISOString(),
      };
    },
  }),

  purgeExpiredChatMedia: defineAction({
    description:
      "Scheduled hourly: deletes every text message, photo and video older than 24 hours from the 1:1 chats and the room, media bytes included, so nothing people wrote or sent each other is kept longer than 24 hours. Plain banknote gift cards and all payment/coin records stay untouched.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true), removed: z.number() }),
    async handler(ctx): Promise<{ ok: true; removed: number }> {
      const removed = await purgeExpiredChatMedia(ctx);
      if (removed > 0) ctx.invalidateQueries();
      return { ok: true, removed };
    },
  }),

  deleteMessage: defineAction({
    description:
      "Deletes a message, photo/video or banknote gift card from a 1:1 chat and moves it into the signed-in user's trash bin (kôš), which empties itself 24 hours after each deletion: the sender's own message is removed for both sides, somebody else's message is removed only from the signed-in user's own view. Gift payment records and coin balances are never touched.",
    request: z.object({
      token: tokenField,
      messageId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.id, args.messageId))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Správa sa nenašla.");
      // Own message (a legacy pre-account row written as "me" counts
      // as own too — before, those rows showed the trash button but
      // the server refused them, so deleting looked broken):
      // remove it for both sides. Text, own photo/video and the
      // banknote gift card alike; the gift's payment records live
      // in transactions/commissions and stay untouched.
      const mine =
        row.senderUserId === user.id ||
        (row.senderUserId == null && row.sender === "me");
      // Whatever is deleted lands in the deleter's trash bin first
      // and is purged for good 24 hours later.
      await moveMessageToTrash(ctx, user.id, row);
      if (!mine) {
        // Somebody else's message/photo/banknote: delete it only
        // from my own view; the other person keeps seeing it.
        await hideMessageForUser(ctx, "chat", row.id, user.id);
        ctx.invalidateQueries();
        return { ok: true };
      }
      await db
        .delete(schema.messages)
        .where(eq(schema.messages.id, args.messageId));
      await clearHiddenMarks(ctx, "chat", row.id);
      // The photo bytes stay while the item sits in the trash bin;
      // the 24-hour purge deletes them with the trash row.
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listTrash: defineAction({
    description:
      "Lists the signed-in user's trash bin (kôš): the messages, photos/videos and gift cards they deleted from 1:1 chats, newest first. Items older than 24 hours are purged before the list is read — the bin empties itself every 24 hours — and each item carries the moment it will be purged.",
    request: z.object({ token: tokenField }),
    response: z.object({
      items: z.array(
        z.object({
          id: z.number(),
          contactName: z.string().nullable(),
          senderName: z.string().nullable(),
          kind: z.enum(["text", "gift", "media"]),
          body: z.string(),
          giftName: z.string().nullable(),
          mediaUrl: z.string().nullable(),
          mediaType: z.enum(["photo", "video"]).nullable(),
          deletedAt: z.string(),
          expiresAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await purgeExpiredTrash(ctx, user.id);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.messageTrash)
        .where(eq(schema.messageTrash.userId, user.id))
        .orderBy(desc(schema.messageTrash.id))
        .limit(200);
      const items = await Promise.all(
        rows.map(async (r) => ({
          id: r.id,
          contactName: r.contactName,
          senderName: r.senderName,
          kind: r.kind,
          body: r.body,
          giftName: r.giftName,
          mediaUrl: await photoUrlForKey(ctx, r.mediaBlobKey),
          mediaType: r.mediaType ?? null,
          deletedAt: r.deletedAt.toISOString(),
          expiresAt: r.expiresAt.toISOString(),
        })),
      );
      return { items };
    },
  }),

  emptyTrash: defineAction({
    description:
      "Empties the signed-in user's trash bin (kôš) right away instead of waiting for the automatic 24-hour purge: every deleted message, photo/video and gift card in the bin is erased for good, with its photo bytes when the original message is gone.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true), removed: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; removed: number }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.messageTrash)
        .where(eq(schema.messageTrash.userId, user.id));
      for (const item of rows) {
        if (item.mediaBlobKey) {
          const original = await db
            .select({ id: schema.messages.id })
            .from(schema.messages)
            .where(eq(schema.messages.id, item.messageId))
            .limit(1);
          if (original.length === 0) {
            try {
              await ctx.blobs.delete(item.mediaBlobKey);
            } catch {
              // Bytes already gone — the trash row still goes.
            }
          }
        }
      }
      await db
        .delete(schema.messageTrash)
        .where(eq(schema.messageTrash.userId, user.id));
      ctx.invalidateQueries();
      return { ok: true, removed: rows.length };
    },
  }),

  purgeExpiredTrash: defineAction({
    description:
      "Scheduled hourly: empties every user's trash bin (kôš) of the items whose 24 hours are up, erasing the deleted messages, photos/videos and gift cards for good. Takes no arguments and touches nothing that is still inside its 24 hours.",
    request: z.object({}),
    response: z.object({ ok: z.literal(true), removed: z.number() }),
    async handler(ctx): Promise<{ ok: true; removed: number }> {
      const removed = await purgeExpiredTrash(ctx);
      if (removed > 0) ctx.invalidateQueries();
      return { ok: true, removed };
    },
  }),

  getShop: defineAction({
    description:
      "Returns the gift gallery catalog — only Ediechatt's own play banknotes, each priced at its face value, with the founder's flat 3.50 EUR share of every gift reported per gift — the coin packs for sale, the fee overview (no fee is added on top of any gift's price, plus the cash-out transfer + SMS fees) and the signed-in user's coin balance.",
    request: z.object({ token: tokenField }),
    response: z.object({
      gifts: z.array(
        z.object({
          id: z.string(),
          name: z.string(),
          icon: z.string(),
          coins: z.number(),
          eurCents: z.number().nullable(),
          // The founder's flat 3.50 EUR share of the purchase,
          // taken out of the gift's price — the same for every gift.
          ownerShareEurCents: z.number().nullable(),
          color: z.string(),
          bg: z.string(),
        }),
      ),
      packs: z.array(
        z.object({
          id: z.string(),
          coins: z.number(),
          eurCents: z.number(),
          label: z.string(),
        }),
      ),
      fees: z.object({
        buyerFeeEurCents: z.number(),
        recipientFeeEurCents: z.number(),
        buyerFeeCoins: z.number(),
        recipientFeeCoins: z.number(),
        totalFeeCoins: z.number(),
        // Cash-out fees paid by the person converting coins to money.
        payoutTransferFeeEurCents: z.number(),
        payoutSmsFeeEurCents: z.number(),
        payoutFeeEurCents: z.number(),
        payoutSmsText: z.string(),
      }),
      // Kept for response-shape compatibility only: the sender's
      // own photo/video gifts were removed (payMediaGift refuses),
      // so nothing in the app offers these any more.
      mediaGifts: z.object({
        videoCoins: z.number(),
        videoEurCents: z.number(),
        photoCoins: z.number(),
        photoEurCents: z.number(),
        ownerFeeEurCents: z.number(),
        videoMaxSeconds: z.number(),
      }),
      balanceCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const balanceCoins = await getBalance(ctx, user.id);
      return {
        gifts: GIFTS.map((g) => ({
          ...g,
          ownerShareEurCents: giftOwnerShareEurCents(g),
        })),
        packs: PACKS,
        mediaGifts: {
          videoCoins: MEDIA_VIDEO_COINS,
          videoEurCents: MEDIA_VIDEO_EUR_CENTS,
          photoCoins: MEDIA_PHOTO_COINS,
          photoEurCents: MEDIA_PHOTO_EUR_CENTS,
          ownerFeeEurCents: MEDIA_OWNER_FEE_EUR_CENTS,
          videoMaxSeconds: MEDIA_VIDEO_MAX_SECONDS,
        },
        fees: {
          buyerFeeEurCents: BUYER_FEE_EUR_CENTS,
          recipientFeeEurCents: RECIPIENT_FEE_EUR_CENTS,
          buyerFeeCoins: BUYER_FEE_COINS,
          recipientFeeCoins: RECIPIENT_FEE_COINS,
          totalFeeCoins: TOTAL_FEE_COINS,
          payoutTransferFeeEurCents: PAYOUT_TRANSFER_FEE_EUR_CENTS,
          payoutSmsFeeEurCents: PAYOUT_SMS_FEE_EUR_CENTS,
          payoutFeeEurCents: PAYOUT_FEE_EUR_CENTS,
          payoutSmsText: PAYOUT_SMS_TEXT,
        },
        balanceCoins,
      };
    },
  }),


  sendGift: defineAction({
    description:
      "Buys a gift from the gallery with the signed-in user's coins and sends it into a conversation as a gift card. Every gift in the gallery is an Ediechatt play banknote and costs exactly its face value; nothing is added on top of any price. The moment the gift lands, the recipient — when the contact is a registered user — is automatically credited the gift's value in coins into their own wallet, recorded in their history as a received gift: the price minus the founder's flat 3.50 EUR share, which is recorded in the owner revenue ledger — the same 3.50 EUR from every gift, no percentages. The recipient pays nothing and can convert the coins to money or cash them out to their bank account under the payout rules. Fails when the balance is too low.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      giftId: z.string().min(1),
    }),
    response: z.object({
      balanceCoins: z.number(),
      messageId: z.number(),
      totalCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const gift = GIFTS.find((g) => g.id === args.giftId);
      if (!gift) throw new Error("Darček sa nenašiel.");
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
      await requireNotBlockedByRecipient(ctx, user, contact);
      const feeCoins = giftFeeCoins(gift);
      const totalCoins = gift.coins + feeCoins;
      const balance = await getBalance(ctx, user.id);
      if (balance < totalCoins) {
        throw new Error(
          feeCoins > 0
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const inserted = await db
        .insert(schema.messages)
        .values({
          contactId: args.contactId,
          sender: "me",
          senderUserId: user.id,
          senderName: user.name,
          kind: "gift",
          body: `${user.name} poslal darček: ${gift.name}`,
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.icon,
          giftCoins: gift.coins,
        })
        .returning({ id: schema.messages.id });
      const row = inserted[0];
      if (!row) throw new Error("Darček sa nepodarilo odoslať.");
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "gift",
        label:
          gift.eurCents != null
            ? `Darček ${gift.name} pre ${contact.name} (cena podľa nominálnej hodnoty ${eurLabel(gift.coins)})`
            : `Darček ${gift.name} pre ${contact.name} (jednotná cena ${eurLabel(gift.coins)})`,
        coinsDelta: -totalCoins,
        eurCents: null,
      });
      // The recipient is credited the gift's value the moment the
      // gift lands: the coins appear in their wallet right away, with
      // a "received gift" entry in their history, and they can convert
      // them to money or cash them out to their own bank account under
      // the payout rules (terms sections 7–8). Every gift credits
      // its price minus the founder's flat 3.50 EUR share. Only a
      // registered user has a
      // wallet — a free-text contact just gets the gift card.
      const recipient = await findUserForContact(ctx, contact, user.id);
      if (recipient) {
        const creditCoins = gift.coins - giftOwnerShareEurCents(gift);
        await creditBalance(ctx, recipient.id, creditCoins);
        await db.insert(schema.transactions).values({
          userId: recipient.id,
          kind: "gift_received",
          label: `Prijatý darček ${gift.name} od používateľa ${user.name}`,
          coinsDelta: creditCoins,
          eurCents: null,
        });
      }
      // Every gift records the founder's flat 3.50 EUR share in the
      // owner revenue ledger — no percentages, the same 3.50 EUR
      // from every gift, taken out of the gift's price.
      await db.insert(schema.commissions).values({
        giftId: gift.id,
        giftName: gift.name,
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: contact.id,
        contactName: contact.name,
        buyerFeeEurCents: GIFT_FOUNDER_EUR_CENTS,
        recipientFeeEurCents: 0,
        totalEurCents: GIFT_FOUNDER_EUR_CENTS,
        coinsCharged: totalCoins,
      });
      ctx.invalidateQueries();
      return { balanceCoins: newBalance, messageId: row.id, totalCoins };
    },
  }),

  payMediaGift: defineAction({
    description:
      "Removed feature: own-media gifts (a photo or video from the sender's own gallery sent as a gift) are no longer offered — the owner kept only the Ediechatt banknote gifts. This action now always refuses, so no new media gift can be paid for, created or sent; a media gift paid for before the removal can still be finished through sendPaidMediaGift.",
    request: z.object({
      token: tokenField,
      mediaType: z.enum(["photo", "video"]),
      dataBase64: z.string().min(1).max(22_000_000),
      mimeType: z.string().min(1).max(100),
    }),
    response: z.object({
      purchaseId: z.number(),
      balanceCoins: z.number(),
      coinsPaid: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      // Own-media gifts were removed at the owner's request — only
      // the Ediechatt banknote gifts remain — so no new media gift
      // can be paid for or created any more.
      if (user.id > 0) {
        throw new Error(
          "Vlastné foto a video darčeky už nie sú v ponuke — v galérii ostali len bankovky Ediechatt.",
        );
      }
      const isVideo = args.mediaType === "video";
      const allowedMimes: readonly string[] = isVideo
        ? MEDIA_VIDEO_MIMES
        : MEDIA_PHOTO_MIMES;
      if (!allowedMimes.includes(args.mimeType)) {
        throw new Error(
          isVideo
            ? "Toto video sa nepodarilo prečítať. Skús video vo formáte MP4, WebM alebo MOV."
            : "Túto fotku sa nepodarilo prečítať. Skús fotku vo formáte JPG, PNG alebo WebP.",
        );
      }
      let bytes: Uint8Array;
      try {
        bytes = base64ToBytes(args.dataBase64);
      } catch {
        throw new Error(
          isVideo
            ? "Video sa nepodarilo prečítať. Skús iné video."
            : "Fotku sa nepodarilo prečítať. Skús iný obrázok.",
        );
      }
      const maxBytes = isVideo ? MEDIA_VIDEO_MAX_BYTES : MEDIA_PHOTO_MAX_BYTES;
      if (bytes.length === 0 || bytes.length > maxBytes) {
        throw new Error(
          isVideo
            ? "Video je príliš veľké. Vyber video do 15 MB."
            : "Fotka je príliš veľká. Vyber fotku do 4 MB.",
        );
      }
      const priceCoins = isVideo ? MEDIA_VIDEO_COINS : MEDIA_PHOTO_COINS;
      const balance = await getBalance(ctx, user.id);
      if (balance < priceCoins) {
        throw new Error(
          `Nedostatok mincí: ${isVideo ? "video darček" : "foto darček"} stojí ${priceCoins.toLocaleString("sk-SK")} mincí (${eurLabel(priceCoins)}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      await enforceGiftDailyCap(ctx, user, priceCoins);
      const db = ctx.db<typeof schema>();
      // Payment first: deduct the coins and store the media as a paid
      // gift. Nothing can be sent before this succeeds.
      const key = `media-gifts/user-${user.id}-${Date.now()}-${randomHex(4)}`;
      await ctx.blobs.put(key, bytes, { contentType: args.mimeType });
      const newBalance = await debitBalance(ctx, user.id, priceCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const inserted = await db
        .insert(schema.mediaGiftPurchases)
        .values({
          userId: user.id,
          mediaType: args.mediaType,
          mediaBlobKey: key,
          mediaMime: args.mimeType,
          coinsPaid: priceCoins,
          status: "paid",
        })
        .returning({ id: schema.mediaGiftPurchases.id });
      const purchase = inserted[0];
      if (!purchase) throw new Error("Platbu sa nepodarilo dokončiť.");
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "gift",
        label: isVideo
          ? `Video darček z vlastnej galérie — platba (${eurLabel(priceCoins)}, prehrá sa len ${MEDIA_VIDEO_MAX_SECONDS} s)`
          : `Foto darček z vlastnej galérie — platba (${eurLabel(priceCoins)})`,
        coinsDelta: -priceCoins,
        eurCents: null,
      });
      // The founder's flat 3.50 EUR share of a media gift is recorded
      // in the owner revenue ledger when the gift is SENT (see
      // sendPaidMediaGift), exactly as for every other gift.
      ctx.invalidateQueries();
      return {
        purchaseId: purchase.id,
        balanceCoins: newBalance,
        coinsPaid: priceCoins,
      };
    },
  }),

  sendPaidMediaGift: defineAction({
    description:
      "Step 2 of an own-media gift: sends a gift that was already paid for with payMediaGift into a conversation as a gift card carrying the sender's own photo or video. Refuses when the purchase does not exist, belongs to someone else, or was already sent — sending is only ever allowed after payment, and one payment buys one send. A video gift plays for at most 5 seconds in the chat. Like a catalog gift, the recipient — when the contact is a registered user — is automatically credited the gift's value into their wallet when it lands: the paid price minus the founder's flat 3.50 EUR share, i.e. 21.50 EUR in coins (2 150), and the 3.50 EUR is recorded in the owner revenue ledger.",
    request: z.object({
      token: tokenField,
      purchaseId: z.number().int().positive(),
      contactId: z.number().int().positive(),
    }),
    response: z.object({
      messageId: z.number(),
      balanceCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.mediaGiftPurchases)
        .where(eq(schema.mediaGiftPurchases.id, args.purchaseId));
      const purchase = rows[0];
      if (!purchase || purchase.userId !== user.id) {
        throw new Error("Zaplatený darček sa nenašiel.");
      }
      if (purchase.status !== "paid") {
        throw new Error(
          "Tento darček už bol odoslaný. Ak chceš poslať ďalší, najprv zaplať nový v galérii darčekov.",
        );
      }
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
      await requireNotBlockedByRecipient(ctx, user, contact);
      const isVideo = purchase.mediaType === "video";
      const inserted = await db
        .insert(schema.messages)
        .values({
          contactId: args.contactId,
          sender: "me",
          senderUserId: user.id,
          senderName: user.name,
          kind: "gift",
          body: isVideo
            ? `${user.name} poslal video darček (prehrá sa len ${MEDIA_VIDEO_MAX_SECONDS} s)`
            : `${user.name} poslal foto darček`,
          giftId: isVideo ? "vlastne-video" : "vlastna-fotka",
          giftName: isVideo ? "Video darček" : "Foto darček",
          giftIcon: isVideo ? "video" : "image",
          giftCoins: purchase.coinsPaid,
          mediaBlobKey: purchase.mediaBlobKey,
          mediaType: purchase.mediaType,
          mediaMime: purchase.mediaMime,
        })
        .returning({ id: schema.messages.id });
      const row = inserted[0];
      if (!row) throw new Error("Darček sa nepodarilo odoslať.");
      await db
        .update(schema.mediaGiftPurchases)
        .set({
          status: "sent",
          sentContactId: contact.id,
          sentAt: new Date(),
        })
        .where(eq(schema.mediaGiftPurchases.id, purchase.id));
      // Same rule as catalog gifts: the recipient is credited the
      // gift's value into their wallet the moment it lands — the
      // paid price minus the founder's flat 3.50 EUR share
      // (2 150 coins at the uniform 25 EUR price).
      const mediaRecipient = await findUserForContact(ctx, contact, user.id);
      if (mediaRecipient) {
        const mediaCreditCoins = purchase.coinsPaid - MEDIA_OWNER_FEE_EUR_CENTS;
        await creditBalance(ctx, mediaRecipient.id, mediaCreditCoins);
        await db.insert(schema.transactions).values({
          userId: mediaRecipient.id,
          kind: "gift_received",
          label: `Prijatý darček ${isVideo ? "Video darček" : "Foto darček"} od používateľa ${user.name}`,
          coinsDelta: mediaCreditCoins,
          eurCents: null,
        });
      }
      // Every gift records the founder's flat 3.50 EUR share in the
      // owner revenue ledger — media gifts exactly as catalog gifts.
      await db.insert(schema.commissions).values({
        giftId: isVideo ? "vlastne-video" : "vlastna-fotka",
        giftName: isVideo ? "Video darček" : "Foto darček",
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: contact.id,
        contactName: contact.name,
        buyerFeeEurCents: MEDIA_OWNER_FEE_EUR_CENTS,
        recipientFeeEurCents: 0,
        totalEurCents: MEDIA_OWNER_FEE_EUR_CENTS,
        coinsCharged: purchase.coinsPaid,
      });
      ctx.invalidateQueries();
      return {
        messageId: row.id,
        balanceCoins: await getBalance(ctx, user.id),
      };
    },
  }),

  listPaidMediaGifts: defineAction({
    description:
      "Lists the signed-in user's own-media gifts that are already paid for but not yet sent (payMediaGift done, sendPaidMediaGift still open), so a paid gift is never lost when the sender closes the sheet before choosing a recipient — they can finish sending it later without paying again.",
    request: z.object({ token: tokenField }),
    response: z.object({
      purchases: z.array(
        z.object({
          id: z.number(),
          mediaType: z.enum(["photo", "video"]),
          mediaUrl: z.string().nullable(),
          coinsPaid: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.mediaGiftPurchases)
        .where(
          and(
            eq(schema.mediaGiftPurchases.userId, user.id),
            eq(schema.mediaGiftPurchases.status, "paid"),
          ),
        )
        .orderBy(desc(schema.mediaGiftPurchases.id));
      const purchases = await Promise.all(
        rows.map(async (p) => ({
          id: p.id,
          mediaType: p.mediaType,
          mediaUrl: await photoUrlForKey(ctx, p.mediaBlobKey),
          coinsPaid: p.coinsPaid,
          createdAt: p.createdAt.toISOString(),
        })),
      );
      return { purchases };
    },
  }),

  getOwnerRevenue: defineAction({
    description:
      "Founder only: returns the app owner's revenue overview — the founder's company account: the totals and latest entries of the owner revenue ledger. Entries come from the founder's flat 3.50 EUR share of every purchased gift (deducted from the gift's price by the ATM automatically), from the payout fees the ATM charges on every cash-out (1.58 EUR transfer fee + 0.49 EUR SMS fee), from the 10 coins the ATM automatically deducts at every transaction and the 100 coins for a printed account statement requested voluntarily, from the difference between price and contents of every darčekový balíček sent through the ATM (č. 1: 1 000 coins, č. 2: 1 500, č. 3: 2 500, č. 4: 5 000, č. 5: 10 000, č. 6: 20 000), and from the founder's agreed share of partner-company sales in the Obchod section. The owner's earnings are the founder's private business data, so no other user can read them.",
    request: z.object({
      token: tokenField,
      limit: z.number().int().positive().max(100).default(50),
    }),
    response: z.object({
      totalEurCents: z.number(),
      buyerFeesEurCents: z.number(),
      recipientFeesEurCents: z.number(),
      giftCount: z.number(),
      entries: z.array(
        z.object({
          id: z.number(),
          giftId: z.string(),
          giftName: z.string(),
          buyerName: z.string(),
          contactName: z.string(),
          buyerFeeEurCents: z.number(),
          recipientFeeEurCents: z.number(),
          totalEurCents: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireFounder(
        user,
        "Prehľad výnosov majiteľa vidí len zakladateľ Edie chatt.",
      );
      const db = ctx.db<typeof schema>();
      const all = await db.select().from(schema.commissions);
      const rows = await db
        .select()
        .from(schema.commissions)
        .orderBy(desc(schema.commissions.id))
        .limit(args.limit);
      return {
        totalEurCents: all.reduce((s, c) => s + c.totalEurCents, 0),
        buyerFeesEurCents: all.reduce((s, c) => s + c.buyerFeeEurCents, 0),
        recipientFeesEurCents: all.reduce(
          (s, c) => s + c.recipientFeeEurCents,
          0,
        ),
        giftCount: all.length,
        entries: rows.map((c) => ({
          id: c.id,
          giftId: c.giftId,
          giftName: c.giftName,
          buyerName: c.buyerName,
          contactName: c.contactName,
          buyerFeeEurCents: c.buyerFeeEurCents,
          recipientFeeEurCents: c.recipientFeeEurCents,
          totalEurCents: c.totalEurCents,
          createdAt: c.createdAt.toISOString(),
        })),
      };
    },
  }),

  getBankDetails: defineAction({
    description:
      "Returns the signed-in user's saved cash-out bank account (holder name, bank name and masked IBAN), or null when none is saved.",
    request: z.object({ token: tokenField }),
    response: z.object({
      details: z
        .object({
          holderName: z.string(),
          bankName: z.string().nullable(),
          ibanMasked: z.string(),
          ibanLast4: z.string(),
        })
        .nullable(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const row = rows[0];
      if (!row) return { details: null };
      return {
        details: {
          holderName: row.holderName,
          bankName: row.bankName,
          ibanMasked: maskIban(row.iban),
          ibanLast4: row.iban.slice(-4),
        },
      };
    },
  }),

  saveBankDetails: defineAction({
    description:
      "Saves the signed-in user's bank account for cash-out payouts. The IBAN is validated by format and mod-97 checksum.",
    request: z.object({
      token: tokenField,
      holderName: z.string().trim().min(1).max(80),
      // The raw string may carry the spaces the client inserts every
      // 4 characters: the longest IBAN (34 characters) then needs 42
      // characters, so the cap must sit above that — the handler
      // strips the spaces before the format + mod-97 validation.
      iban: z.string().trim().min(15).max(50),
      bankName: z.string().trim().max(60).optional(),
    }),
    response: z.object({ ibanMasked: z.string() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      if (!validIban(args.iban)) {
        throw new Error(
          "IBAN nie je platný. Skontroluj ho prosím a skús to znova.",
        );
      }
      const iban = args.iban.replace(/\s+/g, "").toUpperCase();
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const previous = existing[0];
      if (previous) {
        await db
          .update(schema.bankDetails)
          .set({
            holderName: args.holderName,
            iban,
            bankName: args.bankName || null,
            updatedAt: new Date(),
          })
          .where(eq(schema.bankDetails.userId, user.id));
      } else {
        await db.insert(schema.bankDetails).values({
          userId: user.id,
          holderName: args.holderName,
          iban,
          bankName: args.bankName || null,
        });
      }
      // Security log: saving or changing the payout account is one of
      // the most sensitive changes on an account, so it is recorded —
      // the user can check in the Security section that it was them.
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "bank_details_changed",
        detail: previous
          ? previous.iban === iban
            ? `Bankový účet na výplaty bol znova uložený (•••• ${iban.slice(-4)}).`
            : `Bankový účet na výplaty bol ZMENENÝ — nový účet •••• ${iban.slice(-4)} (predtým •••• ${previous.iban.slice(-4)}). Ak si to nebol ty, okamžite kontaktuj majiteľa.`
          : `Bol uložený bankový účet na výplaty (•••• ${iban.slice(-4)}).`,
      });
      ctx.invalidateQueries();
      return { ibanMasked: maskIban(iban) };
    },
  }),


  listPayouts: defineAction({
    description:
      "Lists the signed-in user's cash-out payouts with live status: processing for several working days after the request (a transfer within 5 minutes or on the same day is never promised, terms section 8), paid afterwards. In trial operation the payout is only a simulated in-app record.",
    request: z.object({
      token: tokenField,
      limit: z.number().int().positive().max(100).default(50),
    }),
    response: z.object({
      payouts: z.array(
        z.object({
          id: z.number(),
          coinsAmount: z.number(),
          eurCents: z.number(),
          ibanLast4: z.string(),
          status: z.enum(["processing", "paid"]),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.payouts)
        .where(eq(schema.payouts.userId, user.id))
        .orderBy(desc(schema.payouts.id))
        .limit(args.limit);
      const now = Date.now();
      return {
        payouts: rows.map((p) => ({
          id: p.id,
          coinsAmount: p.coinsAmount,
          eurCents: p.eurCents,
          ibanLast4: p.ibanLast4,
          status:
            now < payoutPaidAt(p.createdAt)
              ? ("processing" as const)
              : ("paid" as const),
          createdAt: p.createdAt.toISOString(),
        })),
      };
    },
  }),

  listTransactions: defineAction({
    description:
      "Lists the signed-in user's wallet history: coin purchases, gifts sent and gifts received (a received gift credits its coin value to the recipient's wallet), newest first.",
    request: z.object({
      token: tokenField,
      limit: z.number().int().positive().max(100).default(50),
    }),
    response: z.object({
      balanceCoins: z.number(),
      transactions: z.array(
        z.object({
          id: z.number(),
          kind: z.enum([
            "topup",
            "gift",
            "gift_received",
            "payout",
            "hotel",
            "shop",
            "transfer",
            "transfer_received",
            "receipt_fee",
          ]),
          label: z.string(),
          coinsDelta: z.number(),
          eurCents: z.number().nullable(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const balanceCoins = await getBalance(ctx, user.id);
      const rows = await db
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.userId, user.id))
        .orderBy(desc(schema.transactions.id))
        .limit(args.limit);
      return {
        balanceCoins,
        transactions: rows.map((t) => ({
          id: t.id,
          kind: t.kind,
          label: t.label,
          coinsDelta: t.coinsDelta,
          eurCents: t.eurCents,
          createdAt: t.createdAt.toISOString(),
        })),
      };
    },
  }),

  listCalls: defineAction({
    description:
      "Lists the signed-in user's call history with contact names, newest first.",
    request: z.object({
      token: tokenField,
      limit: z.number().int().positive().max(100).default(50),
    }),
    response: z.object({
      calls: z.array(
        z.object({
          id: z.number(),
          contactId: z.number(),
          contactName: z.string(),
          contactColor: z.string(),
          contactPhotoUrl: z.string().nullable(),
          type: z.enum(["video", "voice"]),
          direction: z.enum(["outgoing", "incoming", "missed"]),
          durationSec: z.number(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({
          id: schema.calls.id,
          contactId: schema.calls.contactId,
          type: schema.calls.type,
          direction: schema.calls.direction,
          durationSec: schema.calls.durationSec,
          createdAt: schema.calls.createdAt,
          contactName: schema.contacts.name,
          contactColor: schema.contacts.color,
        })
        .from(schema.calls)
        .innerJoin(
          schema.contacts,
          eq(schema.calls.contactId, schema.contacts.id),
        )
        .where(eq(schema.calls.userId, user.id))
        .orderBy(desc(schema.calls.id))
        .limit(args.limit);
      const photosByName = await photoUrlsByName(
        ctx,
        await db.select().from(schema.users),
      );
      return {
        calls: rows.map((r) => ({
          id: r.id,
          contactId: r.contactId,
          contactName: r.contactName,
          contactColor: r.contactColor,
          contactPhotoUrl:
            photosByName.get(foldName(r.contactName)) ?? null,
          type: r.type,
          direction: r.direction,
          durationSec: r.durationSec,
          createdAt: r.createdAt.toISOString(),
        })),
      };
    },
  }),

  logCall: defineAction({
    description:
      "Records a finished call in the signed-in user's call history and returns its id.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      type: z.enum(["video", "voice"]),
      direction: z.enum(["outgoing", "incoming", "missed"]),
      durationSec: z.number().int().min(0).max(86400),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await requireContact(ctx, args.contactId);
      const inserted = await db
        .insert(schema.calls)
        .values({
          contactId: args.contactId,
          userId: user.id,
          type: args.type,
          direction: args.direction,
          durationSec: args.durationSec,
        })
        .returning({ id: schema.calls.id });
      const row = inserted[0];
      if (!row) throw new Error("Hovor sa nepodarilo zapísať.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  getPushConfig: defineAction({
    description:
      "Returns the server's Web Push VAPID public key, which the phone's browser needs as applicationServerKey to subscribe for push notifications about incoming calls.",
    request: z.object({ token: tokenField }),
    response: z.object({ publicKey: z.string() }),
    async handler(ctx, args) {
      await requireUser(ctx, args.token);
      const keys = await getVapidKeys(ctx);
      return { publicKey: keys.publicKey };
    },
  }),

  savePushSubscription: defineAction({
    description:
      "Stores this phone/browser's Web Push subscription for the signed-in user, so incoming calls ring as a system notification even when Ediechatt is closed. Re-saving the same endpoint moves it to the signed-in user (a phone shared by two accounts rings only for the one signed in).",
    request: z.object({
      token: tokenField,
      endpoint: z
        .string()
        .min(1)
        .max(2_000)
        .refine((v) => v.startsWith("https://"), "endpoint must be https"),
      p256dh: z.string().min(1).max(200),
      auth: z.string().min(1).max(100),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      // The keys must be a real uncompressed P-256 point and an auth
      // secret of at least 16 bytes, or every push to this row would
      // fail encryption later.
      let p256dhBytes: Uint8Array;
      let authBytes: Uint8Array;
      try {
        p256dhBytes = base64UrlDecode(args.p256dh);
        authBytes = base64UrlDecode(args.auth);
      } catch {
        throw new Error("Upozornenia sa nepodarilo zapnúť. Skús to znova.");
      }
      if (
        p256dhBytes.length !== 65 ||
        p256dhBytes[0] !== 4 ||
        authBytes.length < 16
      ) {
        throw new Error("Upozornenia sa nepodarilo zapnúť. Skús to znova.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.endpoint, args.endpoint));
      const row = existing[0];
      if (row) {
        await db
          .update(schema.pushSubscriptions)
          .set({
            userId: me.id,
            p256dh: args.p256dh,
            auth: args.auth,
            updatedAt: new Date(),
          })
          .where(eq(schema.pushSubscriptions.id, row.id));
      } else {
        await db.insert(schema.pushSubscriptions).values({
          userId: me.id,
          endpoint: args.endpoint,
          p256dh: args.p256dh,
          auth: args.auth,
        });
      }
      // Keep at most the 10 most recently used phones per account, so
      // stale subscriptions from old browsers cannot pile up forever.
      const mine = await db
        .select()
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.userId, me.id))
        .orderBy(desc(schema.pushSubscriptions.updatedAt));
      for (const stale of mine.slice(10)) {
        await db
          .delete(schema.pushSubscriptions)
          .where(eq(schema.pushSubscriptions.id, stale.id));
      }
      return { ok: true };
    },
  }),

  removePushSubscription: defineAction({
    description:
      "Removes this phone/browser's Web Push subscription for the signed-in user (notifications turned off in Settings, or signing out), so the phone no longer rings for their calls.",
    request: z.object({
      token: tokenField,
      endpoint: z.string().min(1).max(2_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.pushSubscriptions)
        .where(
          and(
            eq(schema.pushSubscriptions.endpoint, args.endpoint),
            eq(schema.pushSubscriptions.userId, me.id),
          ),
        );
      return { ok: true };
    },
  }),

  sendTestPush: defineAction({
    description:
      "Sends a test push notification to the signed-in user's own phones, so they can check in Settings that call notifications really arrive with Ediechatt closed. Returns how many phones the push service accepted it for, and the push service's refusal code for every phone that refused it.",
    request: z.object({ token: tokenField }),
    response: z.object({
      sent: z.number(),
      subscriptions: z.number(),
      failures: z.array(z.number()),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const mine = await db
        .select({ id: schema.pushSubscriptions.id })
        .from(schema.pushSubscriptions)
        .where(eq(schema.pushSubscriptions.userId, me.id));
      const { sent, failures } = await sendPushToUser(
        ctx,
        me.id,
        {
          title: "Ediechatt",
          body: "Upozornenia fungujú — takto ti telefón zazvoní pri hovore.",
          tag: "ediechatt-test",
          kind: "test",
        },
        { ttlSeconds: 300, topic: "test" },
      );
      return { sent, subscriptions: mine.length, failures };
    },
  }),

  startCall: defineAction({
    description:
      "Starts a real 1:1 call to the registered user behind a contact: stores the caller's WebRTC offer in a ringing call session the callee's app picks up by polling, and sends the callee a Web Push notification so their phone rings even when Ediechatt is closed. Fails when the contact is not a registered user, when the callee has blocked the caller, or when either side is already in a live call with someone else; a previous session between the same two people, or an abandoned session nobody polls any more, is ended so the new call connects.",
    request: z.object({
      token: tokenField,
      contactId: z.number().int().positive(),
      type: z.enum(["video", "voice"]),
      offerSdp: z.string().min(1).max(100_000),
    }),
    response: z.object({ sessionId: z.number(), calleeName: z.string() }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, me.id, args.contactId);
      const db = ctx.db<typeof schema>();
      if (foldName(contact.name) === foldName(me.name)) {
        throw new Error("Nemôžeš volať sám sebe.");
      }
      // Ring the account whose phone can actually ring — with twin
      // accounts of the same name, the online/friend/push one, never
      // blindly the first row (see findUserForCallContact).
      const callee = await findUserForCallContact(ctx, contact, me);
      if (!callee) {
        throw new Error(
          `Kontakt ${contact.name} nie je zaregistrovaný v Edie chatt — zavolať sa dá len zaregistrovanému používateľovi. Pozvi ho do aplikácie a skús to znova.`,
        );
      }
      // The caller's own contact (for the callee's side of the call);
      // also tells us whether the callee has blocked the caller.
      const callerContact = await findOrCreateContactForUser(ctx, me);
      if (await isBlocked(ctx, callee.id, callerContact.id)) {
        throw new Error("Používateľ nie je dostupný.");
      }
      // One live call per person: expire stale ringing sessions, then
      // refuse when either side is already ringing or talking — with
      // two exceptions, so a call that is over in real life never
      // blocks the next one with "práve volá s niekým iným":
      //  - a previous session between these same two people (the
      //    earlier call or duel was never hung up cleanly on one of
      //    the phones) is ended and replaced by this call;
      //  - an active session neither side has polled for
      //    ACTIVE_CALL_STALE_MS is abandoned (both apps closed or
      //    phones died) and is ended the same way.
      const live = await db
        .select()
        .from(schema.callSessions)
        .where(eq(schema.callSessions.status, "ringing"));
      const active = await db
        .select()
        .from(schema.callSessions)
        .where(eq(schema.callSessions.status, "active"));
      const involves = (s: CallSessionRow) =>
        s.callerUserId === me.id ||
        s.calleeUserId === me.id ||
        s.callerUserId === callee.id ||
        s.calleeUserId === callee.id;
      for (const s of [...live, ...active]) {
        const fresh = await expireRinging(ctx, s);
        if (fresh.status !== "ringing" && fresh.status !== "active") {
          continue;
        }
        if (!involves(fresh)) continue;
        // Same two people — by account id, or by name when the
        // earlier session was addressed to a twin account of the
        // same name (it must not block this call as "busy").
        const samePair =
          (fresh.callerUserId === me.id &&
            (fresh.calleeUserId === callee.id ||
              foldName(fresh.calleeName) === foldName(contact.name))) ||
          (foldName(fresh.callerName) === foldName(contact.name) &&
            (fresh.calleeUserId === me.id ||
              foldName(fresh.calleeName) === foldName(me.name)));
        const abandoned =
          fresh.status === "active" &&
          Date.now() - fresh.updatedAt.getTime() > ACTIVE_CALL_STALE_MS;
        if (samePair || abandoned) {
          await endCallSessionRow(
            ctx,
            fresh,
            fresh.status === "active" ? "ended" : "cancelled",
          );
          continue;
        }
        if (
          fresh.callerUserId === callee.id ||
          fresh.calleeUserId === callee.id
        ) {
          throw new Error(
            "Používateľ práve volá s niekým iným. Skús to o chvíľu znova.",
          );
        }
        throw new Error(
          "Už máš jeden rozbehnutý hovor. Najprv ho ukonči.",
        );
      }
      const inserted = await db
        .insert(schema.callSessions)
        .values({
          callerUserId: me.id,
          callerName: me.name,
          calleeUserId: callee.id,
          calleeName: callee.name,
          contactId: contact.id,
          callerContactId: callerContact.id,
          type: args.type,
          status: "ringing",
          offerSdp: args.offerSdp,
        })
        .returning({ id: schema.callSessions.id });
      const row = inserted[0];
      if (!row) throw new Error("Hovor sa nepodarilo začať.");
      // Ring the callee's phone even when Ediechatt is closed there:
      // a Web Push notification with the caller's name, sent only to
      // the resolved account. Best-effort — sendPushToUser never
      // throws, so the call starts either way.
      const twins = await findUsersForContactName(ctx, contact, me.id);
      for (const twin of twins.length > 0 ? twins : [callee]) {
        // Push rings the resolved account and any same-name twin
        // that is an accepted friend of the caller — never a
        // same-name stranger.
        if (
          twin.id === callee.id ||
          (await areAcceptedFriends(ctx, me.id, twin.id))
        ) {
          await pushIncomingCall(ctx, twin.id, me.name, args.type, row.id);
        }
      }
      ctx.invalidateQueries();
      return { sessionId: row.id, calleeName: callee.name };
    },
  }),

  getIncomingCall: defineAction({
    description:
      "Returns the call currently ringing for the signed-in user (with the caller's WebRTC offer), or null when nobody is calling them. Ringing calls older than the ring timeout are first marked missed.",
    request: z.object({ token: tokenField }),
    response: z.object({ call: incomingCallShape.nullable() }),
    async handler(
      ctx,
      args,
    ): Promise<{ call: z.infer<typeof incomingCallShape> | null }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const ringing = await db
        .select()
        .from(schema.callSessions)
        .where(eq(schema.callSessions.status, "ringing"))
        .orderBy(desc(schema.callSessions.id));
      let found: CallSessionRow | null = null;
      for (const s of ringing) {
        const fresh = await expireRinging(ctx, s);
        if ((await isCallCallee(ctx, fresh, me)) && fresh.status === "ringing") {
          found = fresh;
          break;
        }
      }
      if (!found) return { call: null };
      const callerRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, found.callerUserId));
      const caller = callerRows[0];
      return {
        call: {
          sessionId: found.id,
          type: found.type,
          offerSdp: found.offerSdp,
          callerName: found.callerName,
          callerColor: caller?.color ?? "blue",
          callerPhotoUrl: caller
            ? await photoUrlForKey(ctx, caller.photoBlobKey)
            : null,
          callerContactId: found.callerContactId,
          createdAt: found.createdAt.toISOString(),
        },
      };
    },
  }),

  answerCall: defineAction({
    description:
      "Answers a ringing call addressed to the signed-in user: stores their WebRTC answer SDP and moves the session to active, which the caller's app picks up by polling.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      answerSdp: z.string().min(1).max(100_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, args.sessionId),
      );
      if (!(await isCallCallee(ctx, session, me))) {
        throw new Error("Tento hovor nie je určený tebe.");
      }
      if (session.status === "missed") {
        throw new Error("Hovor už vypršal — volajúci medzitým zložil.");
      }
      if (session.status !== "ringing") {
        throw new Error("Tento hovor už nie je možné prijať.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.callSessions)
        .set({
          // The account that actually answered claims the call, so
          // signals, gifts and hanging up bind to this phone even
          // when the ring was addressed to a twin account.
          calleeUserId: me.id,
          calleeName: me.name,
          answerSdp: args.answerSdp,
          status: "active",
          updatedAt: new Date(),
        })
        .where(eq(schema.callSessions.id, session.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  declineCall: defineAction({
    description:
      "Declines a ringing call addressed to the signed-in user; the caller's app sees the decline while polling and ends the call screen.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      if (!(await isCallCallee(ctx, session, me))) {
        throw new Error("Tento hovor nie je určený tebe.");
      }
      if (session.status === "ringing") {
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.callSessions)
          .set({ status: "declined", updatedAt: new Date() })
          .where(eq(schema.callSessions.id, session.id));
        ctx.invalidateQueries();
      }
      return { ok: true };
    },
  }),

  endCallSession: defineAction({
    description:
      "Ends a call session for either party: a caller hanging up while it still rings cancels it, a callee hanging up while it rings declines it, and hanging up an active call ends it. Already-finished sessions are left untouched.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      // The original pair ends the whole call; an added participant
      // only leaves it (leaveGroupCall) and cannot end it for others.
      if (!(await isCallParty(ctx, session, me))) {
        const db0 = ctx.db<typeof schema>();
        await db0
          .delete(schema.callParticipants)
          .where(
            and(
              eq(schema.callParticipants.sessionId, session.id),
              eq(schema.callParticipants.userId, me.id),
            ),
          );
        return { ok: true };
      }
      if (session.status === "ringing" || session.status === "active") {
        const next =
          session.status === "active"
            ? "ended"
            : session.callerUserId === me.id
              ? "cancelled"
              : "declined";
        // The call is over for everyone: pending invitations to join
        // it are cancelled, the added participants are removed and
        // the live broadcast of this call ends with it.
        await endCallSessionRow(ctx, session, next);
      }
      return { ok: true };
    },
  }),

  sendCallSignal: defineAction({
    description:
      "Stores one WebRTC ICE candidate (JSON payload) from a call participant so the other side can pick it up by polling the session.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      payload: z.string().min(1).max(4_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      await requireCallParty(ctx, session, me);
      if (session.status !== "ringing" && session.status !== "active") {
        return { ok: true };
      }
      const db = ctx.db<typeof schema>();
      await db.insert(schema.callSignals).values({
        sessionId: session.id,
        senderUserId: me.id,
        payload: args.payload,
      });
      return { ok: true };
    },
  }),

  pollCallSession: defineAction({
    description:
      "Returns the live state of a call session for a participant: its status, the callee's answer SDP once answered, and the ICE candidates the other party sent after the given signal id. Ringing sessions past the ring timeout are reported as missed. Polling is also the call's heartbeat: it proves a side is still in the call, so an abandoned session can be told apart from a live one.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      afterSignalId: z.number().int().min(0).default(0),
    }),
    response: z.object({
      status: callStatusEnum,
      answerSdp: z.string().nullable(),
      signals: z.array(z.object({ id: z.number(), payload: z.string() })),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, args.sessionId),
      );
      await requireCallParty(ctx, session, me);
      const db = ctx.db<typeof schema>();
      // Heartbeat: a side polling its call screen is still in the
      // call. startCall uses this stamp to end only sessions both
      // sides have truly left, never a call still being talked in.
      if (
        (session.status === "ringing" || session.status === "active") &&
        Date.now() - session.updatedAt.getTime() > CALL_HEARTBEAT_MS
      ) {
        await db
          .update(schema.callSessions)
          .set({ updatedAt: new Date() })
          .where(eq(schema.callSessions.id, session.id));
      }
      const rows = await db
        .select()
        .from(schema.callSignals)
        .where(eq(schema.callSignals.sessionId, session.id))
        .orderBy(schema.callSignals.id);
      const signals = rows
        .filter((r) => r.senderUserId !== me.id && r.id > args.afterSignalId)
        .slice(0, 200)
        .map((r) => ({ id: r.id, payload: r.payload }));
      return {
        status: session.status,
        answerSdp: session.answerSdp,
        signals,
      };
    },
  }),

  inviteToCall: defineAction({
    description:
      "Invites another registered user (behind a contact) to join the signed-in user's running call. The invite stays pending — the person joins only when they accept it via respondCallInvite.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      contactId: z.number().int().positive(),
    }),
    response: z.object({
      inviteId: z.number(),
      inviteeName: z.string(),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, args.sessionId),
      );
      await requireCallParticipant(ctx, session, me.id);
      if (session.status !== "ringing" && session.status !== "active") {
        throw new Error("Tento hovor už skončil — pozvať sa doň nedá.");
      }
      const contact = await requireContact(ctx, args.contactId);
      if (foldName(contact.name) === foldName(me.name)) {
        throw new Error("Nemôžeš pozvať sám seba.");
      }
      const invitee = await findUserForCallContact(ctx, contact, me);
      if (!invitee) {
        throw new Error(
          `Kontakt ${contact.name} nie je zaregistrovaný v Edie chatt — pozvať sa dá len zaregistrovaný používateľ.`,
        );
      }
      if (invitee.id === session.callerUserId || invitee.id === session.calleeUserId) {
        throw new Error(`${invitee.name} už je v tomto hovore.`);
      }
      if (await isCallParticipant(ctx, session, invitee.id)) {
        throw new Error(`${invitee.name} už je v tomto hovore.`);
      }
      // A blocked invitee is simply "unavailable", like in startCall.
      const myContact = await findContactForUser(ctx, me);
      if (myContact && (await isBlocked(ctx, invitee.id, myContact.id))) {
        throw new Error("Používateľ nie je dostupný.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.callInvites)
        .where(
          and(
            eq(schema.callInvites.sessionId, session.id),
            eq(schema.callInvites.inviteeUserId, invitee.id),
          ),
        );
      for (const inv of existing) {
        const fresh = await expireCallInvite(ctx, inv);
        if (fresh.status === "pending") {
          return { inviteId: fresh.id, inviteeName: fresh.inviteeName };
        }
        if (fresh.status === "accepted") {
          throw new Error(`${invitee.name} pozvánku už prijal.`);
        }
      }
      const inserted = await db
        .insert(schema.callInvites)
        .values({
          sessionId: session.id,
          inviterUserId: me.id,
          inviterName: me.name,
          inviteeUserId: invitee.id,
          inviteeName: invitee.name,
          status: "pending",
        })
        .returning({ id: schema.callInvites.id });
      const row = inserted[0];
      if (!row) throw new Error("Pozvánku sa nepodarilo odoslať.");
      // Same wake-up as a ringing call: the invited person's phone
      // shows the invitation even with Ediechatt closed.
      await pushCallInvite(ctx, invitee.id, me.name, row.id);
      ctx.invalidateQueries();
      return { inviteId: row.id, inviteeName: invitee.name };
    },
  }),

  getCallInvite: defineAction({
    description:
      "Returns the invitation to join a running call that is currently waiting for the signed-in user's answer, or null. The person joins only by accepting it.",
    request: z.object({ token: tokenField }),
    response: z.object({ invite: callInviteShape.nullable() }),
    async handler(
      ctx,
      args,
    ): Promise<{ invite: z.infer<typeof callInviteShape> | null }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const pending = await db
        .select()
        .from(schema.callInvites)
        .where(eq(schema.callInvites.status, "pending"))
        .orderBy(desc(schema.callInvites.id));
      for (const inv of pending) {
        const mine =
          inv.inviteeUserId === me.id ||
          (inv.inviterUserId !== me.id &&
            foldName(inv.inviteeName) === foldName(me.name) &&
            (await areAcceptedFriends(ctx, inv.inviterUserId, me.id)));
        if (!mine) continue;
        const fresh = await expireCallInvite(ctx, inv);
        if (fresh.status !== "pending") continue;
        const session = await expireRinging(
          ctx,
          await requireCallSession(ctx, fresh.sessionId),
        ).catch(() => null);
        if (!session) continue;
        if (session.status !== "ringing" && session.status !== "active") {
          await db
            .update(schema.callInvites)
            .set({ status: "cancelled", respondedAt: new Date() })
            .where(eq(schema.callInvites.id, fresh.id));
          continue;
        }
        const inviterRows = await db
          .select()
          .from(schema.users)
          .where(eq(schema.users.id, fresh.inviterUserId));
        const inviter = inviterRows[0];
        return {
          invite: {
            inviteId: fresh.id,
            sessionId: session.id,
            type: session.type,
            inviterName: fresh.inviterName,
            inviterColor: inviter?.color ?? "blue",
            inviterPhotoUrl: inviter
              ? await photoUrlForKey(ctx, inviter.photoBlobKey)
              : null,
            callerName: session.callerName,
            calleeName: session.calleeName,
            createdAt: fresh.createdAt.toISOString(),
          },
        };
      }
      return { invite: null };
    },
  }),

  respondCallInvite: defineAction({
    description:
      "Accepts or declines an invitation to join a running call. Only accepting lets the person join (via joinGroupCall); declining ends the invitation.",
    request: z.object({
      token: tokenField,
      inviteId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({
      ok: z.literal(true),
      sessionId: z.number(),
      type: z.enum(["video", "voice"]),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; sessionId: number; type: "video" | "voice" }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.callInvites)
        .where(eq(schema.callInvites.id, args.inviteId));
      const invite = rows[0];
      if (!invite) throw new Error("Pozvánka sa nenašla.");
      if (
        invite.inviteeUserId !== me.id &&
        !(
          invite.inviterUserId !== me.id &&
          foldName(invite.inviteeName) === foldName(me.name) &&
          (await areAcceptedFriends(ctx, invite.inviterUserId, me.id))
        )
      ) {
        throw new Error("Táto pozvánka nie je určená tebe.");
      }
      const fresh = await expireCallInvite(ctx, invite);
      if (fresh.status === "expired") {
        throw new Error("Pozvánka už vypršala — hovor medzitým pokračoval bez teba.");
      }
      if (fresh.status !== "pending") {
        throw new Error("Na túto pozvánku si už odpovedal.");
      }
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, fresh.sessionId),
      );
      if (session.status !== "ringing" && session.status !== "active") {
        await db
          .update(schema.callInvites)
          .set({ status: "cancelled", respondedAt: new Date() })
          .where(eq(schema.callInvites.id, fresh.id));
        throw new Error("Tento hovor už skončil.");
      }
      await db
        .update(schema.callInvites)
        .set({
          // The answering account claims the invitation (twin fix).
          inviteeUserId: me.id,
          inviteeName: me.name,
          status: args.accept ? "accepted" : "declined",
          respondedAt: new Date(),
        })
        .where(eq(schema.callInvites.id, fresh.id));
      ctx.invalidateQueries();
      return { ok: true, sessionId: session.id, type: session.type };
    },
  }),

  joinGroupCall: defineAction({
    description:
      "Joins the signed-in user to a running call they take part in or accepted an invitation to: registers their presence and returns everyone currently in the call.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({
      myUserId: z.number(),
      type: z.enum(["video", "voice"]),
      callerUserId: z.number(),
      calleeUserId: z.number(),
      participants: z.array(callParticipantShape),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, args.sessionId),
      );
      if (session.status !== "ringing" && session.status !== "active") {
        throw new Error("Tento hovor už skončil.");
      }
      const isParty = await isCallParty(ctx, session, me);
      const db = ctx.db<typeof schema>();
      if (!isParty) {
        const invites = await db
          .select()
          .from(schema.callInvites)
          .where(
            and(
              eq(schema.callInvites.sessionId, session.id),
              eq(schema.callInvites.inviteeUserId, me.id),
              eq(schema.callInvites.status, "accepted"),
            ),
          );
        if (invites.length === 0) {
          throw new Error(
            "Do tohto hovoru sa dá pripojiť len s pozvánkou, ktorú prijmeš.",
          );
        }
        const existing = await db
          .select()
          .from(schema.callParticipants)
          .where(
            and(
              eq(schema.callParticipants.sessionId, session.id),
              eq(schema.callParticipants.userId, me.id),
            ),
          );
        if (existing.length === 0) {
          await db.insert(schema.callParticipants).values({
            sessionId: session.id,
            userId: me.id,
            userName: me.name,
          });
        } else {
          await db
            .update(schema.callParticipants)
            .set({ lastSeenAt: new Date() })
            .where(eq(schema.callParticipants.id, existing[0]!.id));
        }
      }
      const participants = await loadCallParticipants(ctx, session, me.id);
      ctx.invalidateQueries();
      return {
        myUserId: me.id,
        type: session.type,
        callerUserId: session.callerUserId,
        calleeUserId: session.calleeUserId,
        participants,
      };
    },
  }),

  leaveGroupCall: defineAction({
    description:
      "Removes the signed-in added participant from a running call and deletes their group signals. The original caller/callee end the call itself with endCallSession instead.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      const db = ctx.db<typeof schema>();
      if (session.callerUserId !== me.id && session.calleeUserId !== me.id) {
        await db
          .delete(schema.callParticipants)
          .where(
            and(
              eq(schema.callParticipants.sessionId, session.id),
              eq(schema.callParticipants.userId, me.id),
            ),
          );
        await db
          .delete(schema.callGroupSignals)
          .where(
            and(
              eq(schema.callGroupSignals.sessionId, session.id),
              or(
                eq(schema.callGroupSignals.fromUserId, me.id),
                eq(schema.callGroupSignals.toUserId, me.id),
              ),
            ),
          );
        ctx.invalidateQueries();
      }
      return { ok: true };
    },
  }),

  sendGroupCallSignal: defineAction({
    description:
      "Stores one WebRTC signal (offer, answer or ICE candidate) from a call participant to one other participant of the same running call, for the group mesh connections.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      toUserId: z.number().int().positive(),
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().min(1).max(100_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      await requireCallParticipant(ctx, session, me.id);
      if (session.status !== "ringing" && session.status !== "active") {
        return { ok: true };
      }
      if (args.toUserId === me.id) return { ok: true };
      const db = ctx.db<typeof schema>();
      await db.insert(schema.callGroupSignals).values({
        sessionId: session.id,
        fromUserId: me.id,
        toUserId: args.toUserId,
        kind: args.kind,
        payload: args.payload,
      });
      return { ok: true };
    },
  }),

  pollGroupCall: defineAction({
    description:
      "Returns the live group state of a running call for a participant: everyone currently in the call, the invitations sent into it with their statuses, the group signals addressed to the caller after the given id, and the session status.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
      afterSignalId: z.number().int().min(0).default(0),
    }),
    response: z.object({
      status: callStatusEnum,
      participants: z.array(callParticipantShape),
      invites: z.array(sentCallInviteShape),
      signals: z.array(
        z.object({
          id: z.number(),
          fromUserId: z.number(),
          kind: z.enum(["offer", "answer", "ice"]),
          payload: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const session = await expireRinging(
        ctx,
        await requireCallSession(ctx, args.sessionId),
      );
      await requireCallParticipant(ctx, session, me.id);
      const db = ctx.db<typeof schema>();
      const participants = await loadCallParticipants(ctx, session, me.id);
      const inviteRows = await db
        .select()
        .from(schema.callInvites)
        .where(eq(schema.callInvites.sessionId, session.id))
        .orderBy(desc(schema.callInvites.id));
      const invites: z.infer<typeof sentCallInviteShape>[] = [];
      const seenInvitee = new Set<number>();
      for (const inv of inviteRows) {
        if (seenInvitee.has(inv.inviteeUserId)) continue;
        seenInvitee.add(inv.inviteeUserId);
        const fresh = await expireCallInvite(ctx, inv);
        invites.push({
          inviteId: fresh.id,
          inviteeUserId: fresh.inviteeUserId,
          inviteeName: fresh.inviteeName,
          status: fresh.status,
        });
      }
      const sigRows = await db
        .select()
        .from(schema.callGroupSignals)
        .where(
          and(
            eq(schema.callGroupSignals.sessionId, session.id),
            eq(schema.callGroupSignals.toUserId, me.id),
          ),
        )
        .orderBy(schema.callGroupSignals.id);
      const signals = sigRows
        .filter((r) => r.id > args.afterSignalId)
        .slice(0, 200)
        .map((r) => ({
          id: r.id,
          fromUserId: r.fromUserId,
          kind: r.kind,
          payload: r.payload,
        }));
      return { status: session.status, participants, invites, signals };
    },
  }),

  proposeLiveBroadcast: defineAction({
    description:
      "Sends the consent request to switch a running 1:1 video call to a public live broadcast. In Ediechatt there is only one room, the friends room, where people video-call each other — and the call goes live only when the two people in it agree: the person who called first sends this consent request, it appears to the other person, and when they confirm it, the caller switches the video call to live beside their profile. Nobody can put the other person on live alone. An unanswered request expires after two minutes.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({ proposal: liveProposalShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const session = await requireCallSession(ctx, args.sessionId);
      await requireCallParty(ctx, session, me);
      if (session.type !== "video") {
        throw new Error("Na live sa dá prepnúť len videohovor.");
      }
      if (session.status !== "active") {
        throw new Error(
          "Videohovor ešte nebeží — na live ho prepnete, keď sa obaja vidíte a rozprávate.",
        );
      }
      const existing = await liveBroadcastForSession(ctx, session.id);
      if (existing) {
        throw new Error("Videohovor už je naživo.");
      }
      if (session.callerUserId !== me.id) {
        throw new Error(
          "Súhlas na live posiela ten, kto prvý zavolal na videohovor.",
        );
      }
      const current = await latestLiveProposal(ctx, session.id);
      if (current?.status === "pending" || current?.status === "consented") {
        throw new Error(
          "Jeden súhlas na live už čaká — najprv sa dohodnite na ňom.",
        );
      }
      const partnerUserId =
        session.callerUserId === me.id
          ? session.calleeUserId
          : session.callerUserId;
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.liveProposals)
        .values({
          sessionId: session.id,
          proposerUserId: me.id,
          partnerUserId,
          status: "pending",
          proposedAt: new Date(),
        })
        .returning();
      const proposal = inserted[0];
      if (!proposal) throw new Error("Live vysielanie sa nepodarilo navrhnúť.");
      ctx.invalidateQueries();
      const shape = await liveProposalShapeOf(ctx, proposal);
      if (!shape) throw new Error("Live vysielanie sa nepodarilo navrhnúť.");
      return { proposal: shape };
    },
  }),

  respondLiveBroadcast: defineAction({
    description:
      "Answers the consent request to switch the video call to live: the person who was called confirms or declines the caller's request. Confirming does not start the broadcast yet — the caller then switches the video call to live beside their profile, and from that moment other people see it in the friends room (the one room of Ediechatt) and can watch both people, write comments, send banknote gifts and join the window as guests. Declining keeps the call private between the two.",
    request: z.object({
      token: tokenField,
      proposalId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({
      proposal: liveProposalShape,
      live: liveBroadcastShape.nullable(),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const proposal = await liveProposalById(ctx, args.proposalId);
      if (!proposal) throw new Error("Návrh na live sa nenašiel.");
      if (proposal.partnerUserId !== me.id) {
        throw new Error("Na návrh na live môže odpovedať len druhý človek z videohovoru.");
      }
      if (proposal.status !== "pending") {
        throw new Error("Návrh na live už neplatí — dohodnite sa na novom.");
      }
      const session = await requireCallSession(ctx, proposal.sessionId);
      if (session.type !== "video" || session.status !== "active") {
        throw new Error("Videohovor už nebeží.");
      }
      const db = ctx.db<typeof schema>();
      const now = new Date();
      if (!args.accept) {
        await db
          .update(schema.liveProposals)
          .set({ status: "declined", respondedAt: now })
          .where(eq(schema.liveProposals.id, proposal.id));
        ctx.invalidateQueries();
        const shape = await liveProposalShapeOf(ctx, {
          ...proposal,
          status: "declined",
          respondedAt: now,
        });
        if (!shape) throw new Error("Návrh na live sa nepodarilo odmietnuť.");
        return { proposal: shape, live: null };
      }
      // The consent is confirmed. The broadcast itself starts only
      // when the caller now switches the video call to live beside
      // their profile (startConsentedLiveBroadcast).
      await db
        .update(schema.liveProposals)
        .set({ status: "consented", respondedAt: now })
        .where(eq(schema.liveProposals.id, proposal.id));
      ctx.invalidateQueries();
      const shape = await liveProposalShapeOf(ctx, {
        ...proposal,
        status: "consented",
        respondedAt: now,
      });
      if (!shape) throw new Error("Súhlas sa nepodarilo potvrdiť.");
      return { proposal: shape, live: null };
    },
  }),

  cancelLiveProposal: defineAction({
    description:
      "Withdraws one's own unanswered proposal to switch the video call to live, so the call simply goes on privately between the two people.",
    request: z.object({
      token: tokenField,
      proposalId: z.number().int().positive(),
    }),
    response: z.object({ proposal: liveProposalShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const proposal = await liveProposalById(ctx, args.proposalId);
      if (!proposal) throw new Error("Návrh na live sa nenašiel.");
      if (proposal.proposerUserId !== me.id) {
        throw new Error("Návrh na live môže zrušiť len ten, kto ho navrhol.");
      }
      if (proposal.status !== "pending" && proposal.status !== "consented") {
        throw new Error("Tento návrh na live už nečaká na odpoveď.");
      }
      const db = ctx.db<typeof schema>();
      const respondedAt = new Date();
      await db
        .update(schema.liveProposals)
        .set({ status: "cancelled", respondedAt })
        .where(eq(schema.liveProposals.id, proposal.id));
      ctx.invalidateQueries();
      const shape = await liveProposalShapeOf(ctx, {
        ...proposal,
        status: "cancelled",
        respondedAt,
      });
      if (!shape) throw new Error("Návrh na live sa nepodarilo zrušiť.");
      return { proposal: shape };
    },
  }),
  startConsentedLiveBroadcast: defineAction({
    description:
      "Switches the video call to live beside the caller's profile after the other person confirmed the consent request: only the person who called first, and only with a confirmed consent, can press it. From that moment both people are live in the friends room (the one room of Ediechatt) — other people watch them, write comments, send banknote gifts and join the window as guests — and either of them can switch back to the private video call at any time. A confirmed consent the caller does not use within two minutes expires.",
    request: z.object({
      token: tokenField,
      proposalId: z.number().int().positive(),
    }),
    response: z.object({
      proposal: liveProposalShape,
      live: liveBroadcastShape,
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const proposal = await liveProposalById(ctx, args.proposalId);
      if (!proposal) throw new Error("Súhlas na live sa nenašiel.");
      if (proposal.proposerUserId !== me.id) {
        throw new Error(
          "Videohovor na live prepína ten, kto prvý zavolal a poslal súhlas.",
        );
      }
      if (proposal.status !== "consented") {
        throw new Error(
          "Druhý človek ešte nepotvrdil súhlas na live vysielanie.",
        );
      }
      const session = await requireCallSession(ctx, proposal.sessionId);
      if (session.type !== "video" || session.status !== "active") {
        throw new Error("Videohovor už nebeží.");
      }
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const existing = await liveBroadcastForSession(ctx, session.id);
      let live = existing;
      if (!live) {
        const inserted = await db
          .insert(schema.liveBroadcasts)
          .values({
            sessionId: session.id,
            hostUserId: me.id,
            partnerUserId: proposal.partnerUserId,
            status: "live",
            startedAt: now,
            lastSeenAt: now,
          })
          .returning();
        live = inserted[0] ?? null;
      }
      if (!live) throw new Error("Live vysielanie sa nepodarilo zapnúť.");
      await db
        .update(schema.liveProposals)
        .set({ status: "accepted", liveId: live.id })
        .where(eq(schema.liveProposals.id, proposal.id));
      ctx.invalidateQueries();
      const shape = await liveProposalShapeOf(ctx, {
        ...proposal,
        status: "accepted",
        liveId: live.id,
      });
      if (!shape) throw new Error("Live vysielanie sa nepodarilo zapnúť.");
      return { proposal: shape, live: await liveShapeOf(ctx, live) };
    },
  }),

  stopLiveBroadcast: defineAction({
    description:
      "Switches a live broadcast back to the private video call (\"Prepnúť späť na videohovor\"): either of the two people in the call can press it at any time during the live broadcast; the broadcast ends for every viewer and the call itself goes on between the two of them only.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live) return { ok: true };
      if (!isLivePublisher(live, me.id)) {
        throw new Error("Live vysielanie môže vypnúť len človek z videohovoru.");
      }
      await endLiveBroadcastRow(ctx, live);
      return { ok: true };
    },
  }),

  getLiveForSession: defineAction({
    description:
      "Returns the live broadcast of this video call, if the two people agreed to switch it on, and the current proposal to go live, for one of the two people in the call — so both of them always see the same LIVE badge, viewer count and pending proposal, whoever proposed it. Polling it is also the publisher heartbeat that keeps the broadcast alive.",
    request: z.object({
      token: tokenField,
      sessionId: z.number().int().positive(),
    }),
    response: z.object({
      live: liveBroadcastShape.nullable(),
      proposal: liveProposalShape.nullable(),
      // True for the person who called first — they send the live
      // consent request and, after the other confirms, switch the
      // video call to live beside their profile.
      isCaller: z.boolean(),
      // My own user id, so the call screen can tell which side of
      // the live proposal (and of a duel) I am on. It must come
      // from the server: the contact id the screen holds is a
      // contacts-table row id, not a user id, and comparing the
      // proposal's user ids against it meant the consent request
      // never appeared to the other person.
      myUserId: z.number(),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const session = await requireCallSession(ctx, args.sessionId);
      await requireCallParty(ctx, session, me);
      const proposal = await liveProposalShapeOf(
        ctx,
        await latestLiveProposal(ctx, session.id),
      );
      const live = await liveBroadcastForSession(ctx, session.id);
      if (!live)
        return {
          live: null,
          proposal,
          isCaller: session.callerUserId === me.id,
          myUserId: me.id,
        };
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.liveBroadcasts)
        .set({ lastSeenAt: new Date() })
        .where(eq(schema.liveBroadcasts.id, live.id));
      return {
        live: await liveShapeOf(ctx, live),
        proposal,
        isCaller: session.callerUserId === me.id,
        myUserId: me.id,
      };
    },
  }),

  listLiveBroadcasts: defineAction({
    description:
      "Lists the live broadcasts running right now for the friends room (\"Naživo teraz\"): video calls switched to live that the signed-in user can watch, with both people in the call and the viewer count. A person's own broadcast is not listed for themselves, blocked people never see each other's broadcast, and a private account's broadcast shows only to their friends.",
    request: z.object({ token: tokenField }),
    response: z.object({ broadcasts: z.array(liveBroadcastShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.liveBroadcasts)
        .where(eq(schema.liveBroadcasts.status, "live"))
        .orderBy(desc(schema.liveBroadcasts.id));
      const allUsers = await db.select().from(schema.users);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const relations = await loadRelations(ctx, me);
      const moderation = await db
        .select()
        .from(schema.profileModeration)
        .where(eq(schema.profileModeration.kind, "block"));
      const blockedPairs = new Set<string>();
      for (const m of moderation) {
        if (m.userId === me.id) blockedPairs.add(String(m.targetUserId));
        if (m.targetUserId === me.id) blockedPairs.add(String(m.userId));
      }
      const broadcasts: z.infer<typeof liveBroadcastShape>[] = [];
      for (const row of rows) {
        const live = await expireStaleLive(ctx, row);
        if (live.status !== "live") continue;
        if (isLivePublisher(live, me.id)) continue;
        if (
          blockedPairs.has(String(live.hostUserId)) ||
          blockedPairs.has(String(live.partnerUserId))
        ) {
          continue;
        }
        const hostPrivate = userById.get(live.hostUserId)?.isPrivate === 1;
        const partnerPrivate =
          userById.get(live.partnerUserId)?.isPrivate === 1;
        const friendOf = (userId: number) =>
          relations.get(userId)?.relation === "friends";
        if (hostPrivate && !friendOf(live.hostUserId)) continue;
        if (partnerPrivate && !friendOf(live.partnerUserId)) continue;
        broadcasts.push(await liveShapeOf(ctx, live));
      }
      return { broadcasts };
    },
  }),

  joinLiveBroadcast: defineAction({
    description:
      "Joins a live broadcast as a viewer: the signed-in user starts watching the two people in the call from the friends room. Returns the broadcast and everyone in it, so the viewer's phone can connect to the publishers (and to guests in the window).",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
    }),
    response: z.object({
      live: liveBroadcastShape,
      participants: z.array(liveParticipantShape),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      if (isLivePublisher(live, me.id)) {
        throw new Error("Toto je tvoj vlastný videohovor naživo.");
      }
      const db = ctx.db<typeof schema>();
      const existing = await db
        .select()
        .from(schema.liveViewers)
        .where(
          and(
            eq(schema.liveViewers.liveId, live.id),
            eq(schema.liveViewers.userId, me.id),
          ),
        );
      const now = new Date();
      if (existing[0]) {
        await db
          .update(schema.liveViewers)
          .set({ lastSeenAt: now })
          .where(eq(schema.liveViewers.id, existing[0].id));
      } else {
        await db.insert(schema.liveViewers).values({
          liveId: live.id,
          userId: me.id,
          role: "viewer",
          joinedAt: now,
          lastSeenAt: now,
        });
      }
      ctx.invalidateQueries();
      const { participants } = await liveParticipants(ctx, live);
      return { live: await liveShapeOf(ctx, live), participants };
    },
  }),

  leaveLiveBroadcast: defineAction({
    description:
      "Leaves a live broadcast the signed-in user was watching (or guesting in the window of); the viewer count drops and the publishers drop the connection to them.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.liveViewers)
        .where(
          and(
            eq(schema.liveViewers.liveId, args.liveId),
            eq(schema.liveViewers.userId, me.id),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  joinLiveWindow: defineAction({
    description:
      "Joins the window (okienko) of a live broadcast: a viewer turns their camera on and appears in a small window of the broadcast for the two people in the call and everyone watching, like a TikTok guest. At most four guests fit in the window at once.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      if (isLivePublisher(live, me.id)) {
        throw new Error("Si v tomto videohovore — v okienku už si.");
      }
      const db = ctx.db<typeof schema>();
      const { activeViewers } = await liveParticipants(ctx, live);
      const mine = activeViewers.find((v) => v.userId === me.id);
      if (mine?.role === "guest") return { ok: true };
      const guests = activeViewers.filter((v) => v.role === "guest");
      if (guests.length >= LIVE_MAX_GUESTS) {
        throw new Error(
          "Okienko je plné — naraz v ňom môžu byť najviac štyria hostia. Skús to o chvíľu.",
        );
      }
      const now = new Date();
      if (mine) {
        await db
          .update(schema.liveViewers)
          .set({ role: "guest", lastSeenAt: now })
          .where(eq(schema.liveViewers.id, mine.id));
      } else {
        await db.insert(schema.liveViewers).values({
          liveId: live.id,
          userId: me.id,
          role: "guest",
          joinedAt: now,
          lastSeenAt: now,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  leaveLiveWindow: defineAction({
    description:
      "Leaves the window (okienko) of a live broadcast and goes back to plain watching: the guest's picture disappears from the broadcast, the live itself goes on.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.liveViewers)
        .set({ role: "viewer", lastSeenAt: new Date() })
        .where(
          and(
            eq(schema.liveViewers.liveId, args.liveId),
            eq(schema.liveViewers.userId, me.id),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  pollLiveBroadcast: defineAction({
    description:
      "The live broadcast heartbeat and feed for everyone in it — the two publishers, guests in the window and viewers: the broadcast status, everyone currently in it, the viewer count, the current duel with its countdown and score, new comments, likes and gifts from the bottom half of the live screen, the total like count, and the WebRTC signals addressed to the caller. Polling keeps the caller's presence (and, for a publisher, the broadcast itself) alive, and settles a duel whose agreed time limit has run out.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      afterSignalId: z.number().int().min(0).default(0),
      afterCommentId: z.number().int().min(0).default(0),
      afterLikeId: z.number().int().min(0).default(0),
      afterGiftId: z.number().int().min(0).default(0),
    }),
    response: z.object({
      status: z.enum(["live", "ended"]),
      viewerCount: z.number(),
      duel: liveDuelShape.nullable(),
      participants: z.array(liveParticipantShape),
      signals: z.array(
        z.object({
          id: z.number(),
          fromUserId: z.number(),
          kind: z.enum(["offer", "answer", "ice"]),
          payload: z.string(),
        }),
      ),
      comments: z.array(liveCommentShape),
      likeCount: z.number(),
      likes: z.array(liveLikeShape),
      gifts: z.array(liveGiftShape),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        return {
          status: "ended" as const,
          viewerCount: 0,
          // The settled duel rides along so everyone still sees who
          // won even when the broadcast ends right with the duel.
          duel: live
            ? await liveDuelShapeOf(ctx, await latestLiveDuel(ctx, live.id))
            : null,
          participants: [],
          signals: [],
          comments: [],
          likeCount: live?.likeCount ?? 0,
          likes: [],
          gifts: [],
        };
      }
      const now = new Date();
      if (isLivePublisher(live, me.id)) {
        await db
          .update(schema.liveBroadcasts)
          .set({ lastSeenAt: now })
          .where(eq(schema.liveBroadcasts.id, live.id));
      } else {
        const mine = await db
          .select()
          .from(schema.liveViewers)
          .where(
            and(
              eq(schema.liveViewers.liveId, live.id),
              eq(schema.liveViewers.userId, me.id),
            ),
          );
        if (!mine[0]) {
          throw new Error("K tomuto live vysielaniu nie si pripojený.");
        }
        await db
          .update(schema.liveViewers)
          .set({ lastSeenAt: now })
          .where(eq(schema.liveViewers.id, mine[0].id));
      }
      const { participants, viewerCount } = await liveParticipants(ctx, live);
      const sigRows = await db
        .select()
        .from(schema.liveSignals)
        .where(
          and(
            eq(schema.liveSignals.liveId, live.id),
            eq(schema.liveSignals.toUserId, me.id),
          ),
        )
        .orderBy(schema.liveSignals.id);
      const signals = sigRows
        .filter((r) => r.id > args.afterSignalId)
        .slice(0, 200)
        .map((r) => ({
          id: r.id,
          fromUserId: r.fromUserId,
          kind: r.kind,
          payload: r.payload,
        }));
      const commentRows = await db
        .select()
        .from(schema.liveComments)
        .where(eq(schema.liveComments.liveId, live.id))
        .orderBy(desc(schema.liveComments.id))
        .limit(100);
      const comments = commentRows
        .filter((r) => r.id > args.afterCommentId)
        .reverse()
        .map((r) => ({
          id: r.id,
          userId: r.userId,
          userName: r.userName,
          body: r.body,
          createdAt: r.createdAt.toISOString(),
        }));
      const likeRows = await db
        .select()
        .from(schema.liveLikes)
        .where(eq(schema.liveLikes.liveId, live.id))
        .orderBy(desc(schema.liveLikes.id))
        .limit(50);
      const likes = likeRows
        .filter((r) => r.id > args.afterLikeId)
        .reverse()
        .map((r) => ({
          id: r.id,
          userId: r.userId,
          userName: r.userName,
          amount: r.amount,
          createdAt: r.createdAt.toISOString(),
        }));
      const giftRows = await db
        .select()
        .from(schema.liveGifts)
        .where(eq(schema.liveGifts.liveId, live.id))
        .orderBy(desc(schema.liveGifts.id))
        .limit(50);
      const gifts = giftRows
        .filter((r) => r.id > args.afterGiftId)
        .reverse()
        .map((r) => ({
          id: r.id,
          senderUserId: r.senderUserId,
          senderName: r.senderName,
          recipientUserId: r.recipientUserId,
          recipientName: r.recipientName,
          giftId: r.giftId,
          giftName: r.giftName,
          coins: r.coins,
          brilianty: Math.max(r.coins - GIFT_FOUNDER_EUR_CENTS, 0),
          createdAt: r.createdAt.toISOString(),
        }));
      return {
        status: "live" as const,
        viewerCount,
        duel: await liveDuelShapeOf(ctx, await latestLiveDuel(ctx, live.id)),
        participants,
        signals,
        comments,
        likeCount: live.likeCount,
        likes,
        gifts,
      };
    },
  }),

  sendLiveSignal: defineAction({
    description:
      "Stores one WebRTC signal (offer, answer or ICE candidate) inside a live broadcast, from a publisher or guest to a viewer, guest or publisher of the same broadcast.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      toUserId: z.number().int().positive(),
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().min(1).max(100_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const me = await requireUser(ctx, args.token);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") return { ok: true };
      if (args.toUserId === me.id) return { ok: true };
      const { participants } = await liveParticipants(ctx, live);
      const ids = new Set(participants.map((p) => p.userId));
      if (!ids.has(me.id) || !ids.has(args.toUserId)) return { ok: true };
      const db = ctx.db<typeof schema>();
      await db.insert(schema.liveSignals).values({
        liveId: live.id,
        fromUserId: me.id,
        toUserId: args.toUserId,
        kind: args.kind,
        payload: args.payload,
      });
      return { ok: true };
    },
  }),

  sendLiveComment: defineAction({
    description:
      "Writes a comment under a live broadcast: viewers and guests write to the two people in the call, the publishers can answer in the comments too. Everyone in the broadcast sees the comment right away.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      body: z.string().trim().min(1, "Najprv napíš komentár.").max(300),
    }),
    response: z.object({ comment: liveCommentShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      if (!isLivePublisher(live, me.id)) {
        const db0 = ctx.db<typeof schema>();
        const mine = await db0
          .select()
          .from(schema.liveViewers)
          .where(
            and(
              eq(schema.liveViewers.liveId, live.id),
              eq(schema.liveViewers.userId, me.id),
            ),
          );
        if (!mine[0]) {
          throw new Error("Najprv sa pripoj k live vysielaniu.");
        }
      }
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.liveComments)
        .values({
          liveId: live.id,
          userId: me.id,
          userName: me.name,
          body: args.body,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Komentár sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return {
        comment: {
          id: row.id,
          userId: row.userId,
          userName: row.userName,
          body: row.body,
          createdAt: row.createdAt.toISOString(),
        },
      };
    },
  }),

  sendLiveLike: defineAction({
    description:
      "Sends likes (lajky) in the bottom half of a live broadcast, under the two broadcasters' pictures beside the comments: people tap the heart, rapid taps arrive batched as one amount, hearts float up for everyone in the broadcast and the total like count rises for both broadcasters, guests and viewers alike. Likes are free, they are not money and they never change a duel's score or winner — gifts alone decide a duel.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      amount: z.number().int().min(1).max(50).default(1),
    }),
    response: z.object({
      like: liveLikeShape,
      likeCount: z.number(),
    }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      const db = ctx.db<typeof schema>();
      if (!isLivePublisher(live, me.id)) {
        const mine = await db
          .select()
          .from(schema.liveViewers)
          .where(
            and(
              eq(schema.liveViewers.liveId, live.id),
              eq(schema.liveViewers.userId, me.id),
            ),
          );
        if (!mine[0]) {
          throw new Error("Najprv sa pripoj k live vysielaniu.");
        }
      }
      // A generous ceiling against flooding: even tapping the
      // heart ten times a second stays well under it.
      const minuteAgo = new Date(Date.now() - 60_000);
      const recent = await db
        .select()
        .from(schema.liveLikes)
        .where(
          and(
            eq(schema.liveLikes.liveId, live.id),
            eq(schema.liveLikes.userId, me.id),
            gte(schema.liveLikes.createdAt, minuteAgo),
          ),
        );
      const recentAmount = recent.reduce((sum, r) => sum + r.amount, 0);
      if (recentAmount + args.amount > 1000) {
        throw new Error("Posielaš lajky príliš rýchlo — skús o chvíľu znova.");
      }
      const inserted = await db
        .insert(schema.liveLikes)
        .values({
          liveId: live.id,
          userId: me.id,
          userName: me.name,
          amount: args.amount,
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Lajk sa nepodarilo odoslať.");
      const updated = await db
        .update(schema.liveBroadcasts)
        .set({
          likeCount: sql`${schema.liveBroadcasts.likeCount} + ${args.amount}`,
        })
        .where(
          and(
            eq(schema.liveBroadcasts.id, live.id),
            eq(schema.liveBroadcasts.status, "live"),
          ),
        )
        .returning();
      ctx.invalidateQueries();
      return {
        like: {
          id: row.id,
          userId: row.userId,
          userName: row.userName,
          amount: row.amount,
          createdAt: row.createdAt.toISOString(),
        },
        likeCount: updated[0]?.likeCount ?? live.likeCount + args.amount,
      };
    },
  }),

  sendLiveGift: defineAction({
    description:
      "Sends an Ediechatt banknote gift during a live broadcast to either of the two people in the call, at exactly the chat-gift terms: the sender pays the banknote's face value in coins from their Bankomat, the recipient is credited the value minus the founder's flat 3.50 EUR share into their own Bankomat as brilianty (1 briliant = 1 credited coin), recorded in both histories and the owner revenue ledger, and the gift fills the whole screen for a few seconds for everyone in the broadcast — the sender, both people in the call and every viewer — like the big gifts in a TikTok live, longer for a bigger banknote. While a duel runs, the gift's full coin value is also added to the recipient's duel score at the very top of the screen, where everyone sees the coins being added by their name — every gift counts, whoever sent it — and the recipient's coins are held until the duel ends, then transferred into their Bankomat account, the winner marked WIN and the loser alike. Fails when the balance is too low.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      recipientUserId: z.number().int().positive(),
      giftId: z.string().min(1),
    }),
    response: z.object({
      balanceCoins: z.number(),
      gift: liveGiftShape,
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      // Settle a duel whose agreed limit just ran out before this
      // gift lands, so the winner is decided by gifts inside the
      // limit only.
      const currentDuel = await latestLiveDuel(ctx, live.id);
      // While a duel runs, a duellist's gift coins are held and
      // move into their Bankomat only when the duel ends (winner
      // and loser alike); outside a duel they credit at once.
      const heldForDuel =
        currentDuel?.status === "active" &&
        (args.recipientUserId === currentDuel.challengerUserId ||
          args.recipientUserId === currentDuel.opponentUserId)
          ? currentDuel
          : null;
      if (
        args.recipientUserId !== live.hostUserId &&
        args.recipientUserId !== live.partnerUserId
      ) {
        throw new Error("Darček v live vysielaní patrí človeku z videohovoru.");
      }
      if (args.recipientUserId === user.id) {
        throw new Error("Darček nemôžeš poslať sám sebe.");
      }
      const gift = GIFTS.find((g) => g.id === args.giftId);
      if (!gift) throw new Error("Darček sa nenašiel.");
      const db = ctx.db<typeof schema>();
      const recipientRows = await db
        .select()
        .from(schema.users)
        .where(eq(schema.users.id, args.recipientUserId));
      const recipient = recipientRows[0];
      if (!recipient) throw new Error("Príjemca darčeka sa nenašiel.");
      const totalCoins = gift.coins + giftFeeCoins(gift);
      const balance = await getBalance(ctx, user.id);
      if (balance < totalCoins) {
        throw new Error(
          `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "gift",
        label: `Darček ${gift.name} pre ${recipient.name} v live vysielaní (cena podľa nominálnej hodnoty ${eurLabel(gift.coins)})`,
        coinsDelta: -totalCoins,
        eurCents: null,
      });
      const creditCoins = gift.coins - giftOwnerShareEurCents(gift);
      if (!heldForDuel) {
        await creditBalance(ctx, recipient.id, creditCoins);
        await db.insert(schema.transactions).values({
          userId: recipient.id,
          kind: "gift_received",
          label: `Prijatý darček ${gift.name} od používateľa ${user.name} v live vysielaní`,
          coinsDelta: creditCoins,
          eurCents: null,
        });
      }
      const contact = await findOrCreateContactForUser(ctx, recipient);
      await db.insert(schema.commissions).values({
        giftId: gift.id,
        giftName: gift.name,
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: contact.id,
        contactName: contact.name,
        buyerFeeEurCents: GIFT_FOUNDER_EUR_CENTS,
        recipientFeeEurCents: 0,
        totalEurCents: GIFT_FOUNDER_EUR_CENTS,
        coinsCharged: totalCoins,
      });
      const inserted = await db
        .insert(schema.liveGifts)
        .values({
          liveId: live.id,
          senderUserId: user.id,
          senderName: user.name,
          recipientUserId: recipient.id,
          recipientName: recipient.name,
          giftId: gift.id,
          giftName: gift.name,
          coins: gift.coins,
          duelId: heldForDuel?.id ?? null,
          creditCoins,
          creditedAt: heldForDuel ? null : new Date(),
        })
        .returning();
      const row = inserted[0];
      if (!row) throw new Error("Darček sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return {
        balanceCoins: newBalance,
        gift: {
          id: row.id,
          senderUserId: row.senderUserId,
          senderName: row.senderName,
          recipientUserId: row.recipientUserId,
          recipientName: row.recipientName,
          giftId: row.giftId,
          giftName: row.giftName,
          coins: row.coins,
          brilianty: creditCoins,
          createdAt: row.createdAt.toISOString(),
        },
      };
    },
  }),

  proposeLiveDuel: defineAction({
    description:
      "Proposes a duel (duel / súboj) inside a live broadcast: either of the two people in the live video call — not only the person who called first — picks one of the four time limits — 5, 10, 15 or 20 minutes — and proposes it to the other person. This choice between four agreed limits is what sets Ediechatt duels apart. The duel does not start yet: the other person must accept the proposal first, and an unanswered proposal expires after two minutes.",
    request: z.object({
      token: tokenField,
      liveId: z.number().int().positive(),
      durationMinutes: z.union([
        z.literal(5),
        z.literal(10),
        z.literal(15),
        z.literal(20),
      ]),
    }),
    response: z.object({ duel: liveDuelShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const live = await liveBroadcastById(ctx, args.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      if (!isLivePublisher(live, me.id)) {
        throw new Error("Duel môžu zapnúť len dvaja ľudia z videohovoru.");
      }
      const current = await latestLiveDuel(ctx, live.id);
      if (current?.status === "pending") {
        throw new Error(
          "Jeden návrh duelu už čaká na odpoveď — najprv sa dohodnite na ňom.",
        );
      }
      if (current?.status === "active") {
        throw new Error("Duel už beží — nový sa dá zapnúť, až keď tento skončí.");
      }
      const opponentUserId =
        live.hostUserId === me.id ? live.partnerUserId : live.hostUserId;
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.liveDuels)
        .values({
          liveId: live.id,
          challengerUserId: me.id,
          opponentUserId,
          durationMinutes: args.durationMinutes,
          status: "pending",
          proposedAt: new Date(),
        })
        .returning();
      const duel = inserted[0];
      if (!duel) throw new Error("Duel sa nepodarilo navrhnúť.");
      ctx.invalidateQueries();
      const shape = await liveDuelShapeOf(ctx, duel);
      if (!shape) throw new Error("Duel sa nepodarilo navrhnúť.");
      return { duel: shape };
    },
  }),

  respondLiveDuel: defineAction({
    description:
      "Answers a duel proposal inside a live broadcast: the person who was challenged accepts or declines the proposed time limit (5, 10, 15 or 20 minutes). Accepting starts the duel and its countdown at once — from that moment the countdown runs at the very top of the screen and every banknote gift sent to either of the two people is added in coins by their name at the top for everyone to see; when the agreed time is up, whoever has more coins wins and is marked WIN on screen in the last second; the held duel coins then move into both duellists' Bankomat accounts, the winner's and the loser's alike. The moment the duel starts, the system itself push-notifies the friends of both broadcasters that they are broadcasting a duel now. Declining ends the proposal and the two can agree on another limit.",
    request: z.object({
      token: tokenField,
      duelId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({ duel: liveDuelShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      requireAdultConfirmed(me);
      const duel = await liveDuelById(ctx, args.duelId);
      if (!duel) throw new Error("Duel sa nenašiel.");
      if (duel.opponentUserId !== me.id) {
        throw new Error("Na návrh duelu môže odpovedať len vyzvaný človek.");
      }
      if (duel.status !== "pending") {
        throw new Error("Návrh duelu už neplatí — dohodnite sa na novom.");
      }
      const live = await liveBroadcastById(ctx, duel.liveId);
      if (!live || live.status !== "live") {
        throw new Error("Live vysielanie sa už skončilo.");
      }
      const db = ctx.db<typeof schema>();
      const now = new Date();
      if (args.accept) {
        const endsAt = new Date(
          now.getTime() + duel.durationMinutes * 60_000,
        );
        await db
          .update(schema.liveDuels)
          .set({ status: "active", startedAt: now, endsAt })
          .where(eq(schema.liveDuels.id, duel.id));
        ctx.invalidateQueries();
        // The duel is on: the system itself tells the friends of
        // both broadcasters that they are broadcasting now.
        await pushDuelStartedToFriends(ctx, duel);
        const shape = await liveDuelShapeOf(ctx, {
          ...duel,
          status: "active",
          startedAt: now,
          endsAt,
        });
        if (!shape) throw new Error("Duel sa nepodarilo zapnúť.");
        return { duel: shape };
      }
      await db
        .update(schema.liveDuels)
        .set({ status: "declined", finishedAt: now })
        .where(eq(schema.liveDuels.id, duel.id));
      ctx.invalidateQueries();
      const shape = await liveDuelShapeOf(ctx, {
        ...duel,
        status: "declined",
        finishedAt: now,
      });
      if (!shape) throw new Error("Duel sa nepodarilo odmietnuť.");
      return { duel: shape };
    },
  }),

  cancelLiveDuel: defineAction({
    description:
      "Withdraws one's own unanswered duel proposal inside a live broadcast, so the two people can agree on a different time limit (5, 10, 15 or 20 minutes) instead.",
    request: z.object({
      token: tokenField,
      duelId: z.number().int().positive(),
    }),
    response: z.object({ duel: liveDuelShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const duel = await liveDuelById(ctx, args.duelId);
      if (!duel) throw new Error("Duel sa nenašiel.");
      if (duel.challengerUserId !== me.id) {
        throw new Error("Návrh duelu môže zrušiť len ten, kto ho navrhol.");
      }
      if (duel.status !== "pending") {
        throw new Error("Tento návrh duelu už nečaká na odpoveď.");
      }
      const db = ctx.db<typeof schema>();
      const finishedAt = new Date();
      await db
        .update(schema.liveDuels)
        .set({ status: "cancelled", finishedAt })
        .where(eq(schema.liveDuels.id, duel.id));
      ctx.invalidateQueries();
      const shape = await liveDuelShapeOf(ctx, {
        ...duel,
        status: "cancelled",
        finishedAt,
      });
      if (!shape) throw new Error("Návrh duelu sa nepodarilo zrušiť.");
      return { duel: shape };
    },
  }),

  endLiveDuel: defineAction({
    description:
      "Ends a running duel inside a live broadcast before its agreed time limit (5, 10, 15 or 20 minutes) runs out: either of the two people in the call can press it, the score as it stands decides the winner (marked WIN on screen), the held duel coins move into both duellists' Bankomat accounts — winner and loser alike — and the live broadcast itself goes on.",
    request: z.object({
      token: tokenField,
      duelId: z.number().int().positive(),
    }),
    response: z.object({ duel: liveDuelShape }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const duel = await liveDuelById(ctx, args.duelId);
      if (!duel) throw new Error("Duel sa nenašiel.");
      if (
        duel.challengerUserId !== me.id &&
        duel.opponentUserId !== me.id
      ) {
        throw new Error("Duel môžu ukončiť len dvaja ľudia z videohovoru.");
      }
      if (duel.status !== "active") {
        throw new Error("Tento duel práve nebeží.");
      }
      const finished = await finishLiveDuelRow(ctx, duel, new Date());
      const shape = await liveDuelShapeOf(ctx, finished);
      if (!shape) throw new Error("Duel sa nepodarilo ukončiť.");
      return { duel: shape };
    },
  }),

  listRooms: defineAction({
    description:
      "Lists chat rooms visible to the signed-in user: every public room plus the private rooms they own or are a member of, most recently active first.",
    request: z.object({ token: tokenField }),
    response: z.object({ rooms: z.array(roomShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const allRooms = await db.select().from(schema.rooms);
      const myMemberships = await db
        .select()
        .from(schema.roomMembers)
        .where(eq(schema.roomMembers.userId, user.id));
      const myRoomIds = new Set(myMemberships.map((m) => m.roomId));
      const myFollows = await db
        .select()
        .from(schema.roomFollows)
        .where(eq(schema.roomFollows.userId, user.id));
      const myFollowedRoomIds = new Set(myFollows.map((f) => f.roomId));
      const visible = allRooms.filter(
        (r) =>
          r.visibility === "public" ||
          r.ownerUserId === user.id ||
          myRoomIds.has(r.id),
      );
      const result: z.infer<typeof roomShape>[] = [];
      for (const r of visible) {
        const members = await db
          .select()
          .from(schema.roomMembers)
          .where(eq(schema.roomMembers.roomId, r.id));
        const follows = await db
          .select()
          .from(schema.roomFollows)
          .where(eq(schema.roomFollows.roomId, r.id));
        const msgs = await db
          .select()
          .from(schema.roomMessages)
          .where(eq(schema.roomMessages.roomId, r.id))
          .orderBy(desc(schema.roomMessages.id))
          .limit(1);
        const last = msgs[0];
        const isOwner = r.ownerUserId === user.id;
        const isMember = isOwner || myRoomIds.has(r.id);
        result.push({
          id: r.id,
          name: r.name,
          description: r.description,
          visibility: r.visibility,
          ownerUserId: r.ownerUserId,
          ownerName: r.ownerName,
          inviteCode:
            r.visibility === "private" && isMember ? r.inviteCode : null,
          color: r.color,
          memberCount: members.length,
          isMember,
          isOwner,
          isFollowing: myFollowedRoomIds.has(r.id),
          followerCount: follows.length,
          lastMessage: last
            ? last.kind === "gift"
              ? `Darček: ${last.giftName ?? ""}`
              : last.body
            : null,
          lastMessageAt: last ? last.createdAt.toISOString() : null,
          createdAt: r.createdAt.toISOString(),
        });
      }
      result.sort((a, b) => {
        const at = a.lastMessageAt
          ? Date.parse(a.lastMessageAt)
          : Date.parse(a.createdAt);
        const bt = b.lastMessageAt
          ? Date.parse(b.lastMessageAt)
          : Date.parse(b.createdAt);
        return bt - at || b.id - a.id;
      });
      return { rooms: result };
    },
  }),

  createRoom: defineAction({
    description:
      "Room creation is cancelled in Ediechatt: there is only one room, the friends room, where people see who is online and video-call each other, and when the two people in a video call agree, both switch to a live broadcast. This action therefore always refuses — no new room can be created.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(1).max(60),
      description: z.string().trim().max(200).optional(),
      visibility: z.enum(["public", "private"]),
    }),
    response: z.object({
      room: z.object({
        id: z.number(),
        name: z.string(),
        visibility: z.enum(["public", "private"]),
        inviteCode: z.string().nullable(),
        color: z.string(),
      }),
    }),
    async handler(ctx, args) {
      await requireUser(ctx, args.token);
      throw new Error(
        "Vytváranie miestností je v Ediechatt zrušené. Je tu len jedna miestnosť — miestnosť priateľov, kde si ľudia zavolajú videohovor, a keď sa dvaja počas videohovoru dohodnú, obaja sa prepnú do live vysielania.",
      );
    },
  }),
  joinRoom: defineAction({
    description:
      "Joins a chat room. Public rooms need no code; private rooms require the room's invite code (members and the owner join freely).",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      inviteCode: z.string().trim().max(20).optional(),
    }),
    response: z.object({ ok: z.literal(true), roomId: z.number() }),
    async handler(ctx, args): Promise<{ ok: true; roomId: number }> {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      if (room.ownerUserId === user.id || (await isRoomMember(ctx, room.id, user.id))) {
        await addRoomMember(ctx, room, user);
        return { ok: true, roomId: room.id };
      }
      if (room.visibility === "private") {
        const code = (args.inviteCode ?? "").replace(/\s+/g, "").toUpperCase();
        if (!code || code !== (room.inviteCode ?? "").toUpperCase()) {
          throw new Error(
            "Nesprávny pozývací kód. Skontroluj kód od vlastníka miestnosti a skús to znova.",
          );
        }
      }
      await addRoomMember(ctx, room, user);
      ctx.invalidateQueries();
      return { ok: true, roomId: room.id };
    },
  }),

  joinRoomByCode: defineAction({
    description:
      "Finds a private room by its invite code and joins the signed-in user to it.",
    request: z.object({
      token: tokenField,
      inviteCode: z.string().trim().min(1).max(20),
    }),
    response: z.object({ ok: z.literal(true), roomId: z.number(), roomName: z.string() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; roomId: number; roomName: string }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const code = args.inviteCode.replace(/\s+/g, "").toUpperCase();
      const all = await db.select().from(schema.rooms);
      const room = all.find(
        (r) => (r.inviteCode ?? "").toUpperCase() === code,
      );
      if (!room) {
        throw new Error(
          "Miestnosť s týmto kódom sa nenašla. Skontroluj kód a skús to znova.",
        );
      }
      await addRoomMember(ctx, room, user);
      ctx.invalidateQueries();
      return { ok: true, roomId: room.id, roomName: room.name };
    },
  }),

  toggleRoomFollow: defineAction({
    description:
      "Follows a room the signed-in user can read, or stops following it when they already follow it. Returns the new follow state and the room's follower count.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({
      isFollowing: z.boolean(),
      followerCount: z.number(),
    }),
    async handler(
      ctx,
      args,
    ): Promise<{ isFollowing: boolean; followerCount: number }> {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomReadAccess(ctx, room, user);
      const db = ctx.db<typeof schema>();
      const mine = await db
        .select()
        .from(schema.roomFollows)
        .where(
          and(
            eq(schema.roomFollows.roomId, room.id),
            eq(schema.roomFollows.userId, user.id),
          ),
        );
      let isFollowing: boolean;
      if (mine.length > 0) {
        await db
          .delete(schema.roomFollows)
          .where(
            and(
              eq(schema.roomFollows.roomId, room.id),
              eq(schema.roomFollows.userId, user.id),
            ),
          );
        isFollowing = false;
      } else {
        await db.insert(schema.roomFollows).values({
          roomId: room.id,
          userId: user.id,
          userName: user.name,
        });
        isFollowing = true;
      }
      const all = await db
        .select()
        .from(schema.roomFollows)
        .where(eq(schema.roomFollows.roomId, room.id));
      ctx.invalidateQueries();
      return { isFollowing, followerCount: all.length };
    },
  }),

  leaveRoom: defineAction({
    description:
      "Removes the signed-in user from a room's members. The owner cannot leave their own room; they delete it instead.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      if (room.ownerUserId === user.id) {
        throw new Error(
          "Ako vlastník nemôžeš miestnosť opustiť — môžeš ju odstrániť.",
        );
      }
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.roomMembers)
        .where(
          and(
            eq(schema.roomMembers.roomId, room.id),
            eq(schema.roomMembers.userId, user.id),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteRoom: defineAction({
    description:
      "Deletes a room together with its messages and members. Only the room's owner can do this.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      if (room.ownerUserId !== user.id) {
        throw new Error("Miestnosť môže odstrániť len jej vlastník.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.roomMessages)
        .where(eq(schema.roomMessages.roomId, room.id));
      await db
        .delete(schema.roomMembers)
        .where(eq(schema.roomMembers.roomId, room.id));
      await db
        .delete(schema.roomFollows)
        .where(eq(schema.roomFollows.roomId, room.id));
      await db
        .delete(schema.roomCallParticipants)
        .where(eq(schema.roomCallParticipants.roomId, room.id));
      await db
        .delete(schema.roomCallSignals)
        .where(eq(schema.roomCallSignals.roomId, room.id));
      await db.delete(schema.rooms).where(eq(schema.rooms.id, room.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listRoomMembers: defineAction({
    description:
      "Lists the members of a room the signed-in user can read (any public room, or a private room they belong to).",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({
      members: z.array(
        z.object({
          userId: z.number(),
          userName: z.string(),
          color: z.string(),
          photoUrl: z.string().nullable(),
          isOwner: z.boolean(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomReadAccess(ctx, room, user);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.roomMembers)
        .where(eq(schema.roomMembers.roomId, room.id));
      const allUsers = await db.select().from(schema.users);
      const userById = new Map(allUsers.map((u) => [u.id, u]));
      const photos = await photoUrlsByUserId(ctx, allUsers);
      return {
        members: rows.map((m) => ({
          userId: m.userId,
          userName: m.userName,
          color: userById.get(m.userId)?.color ?? room.color,
          photoUrl: photos.get(m.userId) ?? null,
          isOwner: m.userId === room.ownerUserId,
        })),
      };
    },
  }),

  listRoomMessages: defineAction({
    description:
      "Lists the messages of one room, oldest first, capped at the latest 200. Private rooms are readable only by their members. Messages, photos and videos older than 24 hours are deleted automatically before the list is read (the owner's 24-hour rule); plain banknote gift cards stay as the visible gift record.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      limit: z.number().int().positive().max(200).default(200),
    }),
    response: z.object({ messages: z.array(roomMessageShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomReadAccess(ctx, room, user);
      // The 24-hour rule applies in the room exactly as in chats.
      await purgeExpiredChatMedia(ctx);
      const db = ctx.db<typeof schema>();
      const fetched = await db
        .select()
        .from(schema.roomMessages)
        .where(eq(schema.roomMessages.roomId, room.id))
        .orderBy(desc(schema.roomMessages.id))
        .limit(1000);
      const hidden = await hiddenMessageIds(ctx, "room", user.id);
      const rows = fetched
        .filter((m) => !hidden.has(m.id))
        .slice(0, args.limit);
      rows.reverse();
      return {
        messages: rows.map((m) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          senderName: m.senderName,
          kind: m.kind,
          body: m.body,
          giftId: m.giftId,
          giftName: m.giftName,
          giftIcon: m.giftIcon,
          giftCoins: m.giftCoins,
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  sendRoomMessage: defineAction({
    description:
      "Sends a text message into a room, signed with the signed-in user's name. Writing into a public room joins it automatically.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomWriteAccess(ctx, room, user);
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.roomMessages)
        .values({
          roomId: room.id,
          senderUserId: user.id,
          senderName: user.name,
          kind: "text",
          body: args.body,
        })
        .returning({ id: schema.roomMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Správu sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteRoomMessage: defineAction({
    description:
      "Deletes a message or banknote gift card from the room chat: the sender's own message is removed for everyone in the room, somebody else's message is removed only from the signed-in user's own view. Gift payment records and coin balances are never touched.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      messageId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomReadAccess(ctx, room, user);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.roomMessages)
        .where(
          and(
            eq(schema.roomMessages.id, args.messageId),
            eq(schema.roomMessages.roomId, room.id),
          ),
        )
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Správa sa nenašla.");
      if (row.senderUserId !== user.id) {
        await hideMessageForUser(ctx, "room", row.id, user.id);
        ctx.invalidateQueries();
        return { ok: true };
      }
      await db
        .delete(schema.roomMessages)
        .where(eq(schema.roomMessages.id, row.id));
      await clearHiddenMarks(ctx, "room", row.id);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendRoomGift: defineAction({
    description:
      "Buys a gift with the signed-in user's coins and sends it into a room as a gift card, with the same pricing as gifts everywhere in the app: every gift is an Ediechatt play banknote and costs exactly its face value, nothing is added on top of any price, and the founder's flat 3.50 EUR share of every gift is recorded in the owner revenue ledger. Fails when the balance is too low.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      giftId: z.string().min(1),
    }),
    response: z.object({
      balanceCoins: z.number(),
      messageId: z.number(),
      totalCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const gift = GIFTS.find((g) => g.id === args.giftId);
      if (!gift) throw new Error("Darček sa nenašiel.");
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomWriteAccess(ctx, room, user);
      const feeCoins = giftFeeCoins(gift);
      const totalCoins = gift.coins + feeCoins;
      const balance = await getBalance(ctx, user.id);
      if (balance < totalCoins) {
        throw new Error(
          feeCoins > 0
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const inserted = await db
        .insert(schema.roomMessages)
        .values({
          roomId: room.id,
          senderUserId: user.id,
          senderName: user.name,
          kind: "gift",
          body: `${user.name} poslal darček do miestnosti: ${gift.name}`,
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.icon,
          giftCoins: gift.coins,
        })
        .returning({ id: schema.roomMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Darček sa nepodarilo odoslať.");
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "gift",
        label:
          gift.eurCents != null
            ? `Darček ${gift.name} do miestnosti ${room.name} (cena podľa nominálnej hodnoty ${eurLabel(gift.coins)})`
            : `Darček ${gift.name} do miestnosti ${room.name} (jednotná cena ${eurLabel(gift.coins)})`,
        coinsDelta: -totalCoins,
        eurCents: null,
      });
      // Every gift records the founder's flat 3.50 EUR share in the
      // owner revenue ledger, in rooms exactly as in chats.
      await db.insert(schema.commissions).values({
        giftId: gift.id,
        giftName: gift.name,
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: null,
        contactName: room.name,
        buyerFeeEurCents: GIFT_FOUNDER_EUR_CENTS,
        recipientFeeEurCents: 0,
        totalEurCents: GIFT_FOUNDER_EUR_CENTS,
        coinsCharged: totalCoins,
      });
      ctx.invalidateQueries();
      return { balanceCoins: newBalance, messageId: row.id, totalCoins };
    },
  }),

  joinRoomCall: defineAction({
    description:
      "Joins the room's group video call (Messenger-style: everyone in the call is an equal participant who joins at once — nobody broadcasts and nobody waits). Joining also joins the room itself for public rooms. Returns the signed-in user's id and everyone currently in the call.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({
      myUserId: z.number(),
      participants: z.array(roomCallParticipantShape),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomWriteAccess(ctx, room, user);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      // Drop any signals left over from a previous call of mine, so a
      // rejoin never replays stale offers.
      await db
        .delete(schema.roomCallSignals)
        .where(
          and(
            eq(schema.roomCallSignals.roomId, room.id),
            or(
              eq(schema.roomCallSignals.fromUserId, user.id),
              eq(schema.roomCallSignals.toUserId, user.id),
            ),
          ),
        );
      const mine = await db
        .select()
        .from(schema.roomCallParticipants)
        .where(
          and(
            eq(schema.roomCallParticipants.roomId, room.id),
            eq(schema.roomCallParticipants.userId, user.id),
          ),
        );
      if (mine.length > 0) {
        await db
          .update(schema.roomCallParticipants)
          .set({ lastSeenAt: now, userName: user.name })
          .where(eq(schema.roomCallParticipants.id, mine[0]?.id ?? 0));
      } else {
        await db.insert(schema.roomCallParticipants).values({
          roomId: room.id,
          userId: user.id,
          userName: user.name,
          joinedAt: now,
          lastSeenAt: now,
        });
      }
      const active = await loadRoomCallParticipants(ctx, room.id, user);
      ctx.invalidateQueries();
      return {
        myUserId: user.id,
        participants: await roomCallParticipantList(ctx, active),
      };
    },
  }),

  leaveRoomCall: defineAction({
    description:
      "Leaves the room's group video call: removes the signed-in user from the call's participants and clears their signaling rows, so the others see them leave right away. The call itself keeps running for everyone else.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.roomCallParticipants)
        .where(
          and(
            eq(schema.roomCallParticipants.roomId, args.roomId),
            eq(schema.roomCallParticipants.userId, user.id),
          ),
        );
      await db
        .delete(schema.roomCallSignals)
        .where(
          and(
            eq(schema.roomCallSignals.roomId, args.roomId),
            or(
              eq(schema.roomCallSignals.fromUserId, user.id),
              eq(schema.roomCallSignals.toUserId, user.id),
            ),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendRoomCallSignal: defineAction({
    description:
      "Stores one WebRTC signal (offer SDP, answer SDP or ICE candidate) from the signed-in participant of a room group call to one other participant, who picks it up by polling. Only current participants of that room's call can signal each other.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      toUserId: z.number().int().positive(),
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().min(1).max(100_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      if (args.toUserId === user.id) return { ok: true };
      const db = ctx.db<typeof schema>();
      const present = await db
        .select()
        .from(schema.roomCallParticipants)
        .where(
          and(
            eq(schema.roomCallParticipants.roomId, args.roomId),
            or(
              eq(schema.roomCallParticipants.userId, user.id),
              eq(schema.roomCallParticipants.userId, args.toUserId),
            ),
          ),
        );
      const cutoff = Date.now() - ROOM_CALL_STALE_MS;
      const freshIds = new Set(
        present
          .filter((r) => r.lastSeenAt.getTime() >= cutoff)
          .map((r) => r.userId),
      );
      if (!freshIds.has(user.id) || !freshIds.has(args.toUserId)) {
        return { ok: true };
      }
      await db.insert(schema.roomCallSignals).values({
        roomId: args.roomId,
        fromUserId: user.id,
        toUserId: args.toUserId,
        kind: args.kind,
        payload: args.payload,
      });
      return { ok: true };
    },
  }),

  pollRoomCall: defineAction({
    description:
      "Returns the live state of a room's group video call for a participant: everyone currently in the call (stale participants are dropped, so leavers disappear) and the WebRTC signals addressed to the signed-in user after the given signal id. Polling also refreshes the caller's presence in the call.",
    request: z.object({
      token: tokenField,
      roomId: z.number().int().positive(),
      afterSignalId: z.number().int().min(0).default(0),
    }),
    response: z.object({
      participants: z.array(roomCallParticipantShape),
      signals: z.array(
        z.object({
          id: z.number(),
          fromUserId: z.number(),
          kind: z.enum(["offer", "answer", "ice"]),
          payload: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const room = await requireRoom(ctx, args.roomId);
      await requireRoomReadAccess(ctx, room, user);
      const active = await loadRoomCallParticipants(ctx, room.id, user);
      if (!active.some((r) => r.userId === user.id)) {
        throw new Error("V tomto hovore už nie si. Pripoj sa znova.");
      }
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.roomCallSignals)
        .where(
          and(
            eq(schema.roomCallSignals.roomId, room.id),
            eq(schema.roomCallSignals.toUserId, user.id),
          ),
        )
        .orderBy(schema.roomCallSignals.id);
      const signals = rows
        .filter((r) => r.id > args.afterSignalId)
        .slice(0, 200)
        .map((r) => ({
          id: r.id,
          fromUserId: r.fromUserId,
          kind: r.kind,
          payload: r.payload,
        }));
      return {
        participants: await roomCallParticipantList(ctx, active),
        signals,
      };
    },
  }),

  getHotel: defineAction({
    description:
      "Returns the hotel overview: all 30 rooms as numbered squares with their state for the signed-in user (free, rented by me, invited into, occupied by somebody else), the fixed rent (30 EUR for 48 hours) and the user's coin balance. Expired rentals are ended and their rooms wiped first, so a room whose 48 hours ran out shows as free.",
    request: z.object({ token: tokenField }),
    response: z.object({
      rooms: z.array(hotelRoomShape),
      priceEurCents: z.number(),
      priceCoins: z.number(),
      rentHours: z.number(),
      balanceCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const rooms: z.infer<typeof hotelRoomShape>[] = [];
      for (let n = 1; n <= HOTEL_ROOM_COUNT; n++) {
        const rental = await loadActiveHotelRental(ctx, n);
        if (!rental) {
          rooms.push({
            number: n,
            status: "free",
            endsAt: null,
            pendingRequests: 0,
          });
          continue;
        }
        const role = hotelRoleFor(rental, user.id);
        let pendingRequests = 0;
        if (role === "tenant") {
          const pending = await loadPendingHotelRequests(ctx, rental);
          pendingRequests = pending.length;
        }
        rooms.push({
          number: n,
          status:
            role === "tenant"
              ? "mine"
              : role === "guest"
                ? "invited"
                : "occupied",
          endsAt: rental.expiresAt.toISOString(),
          pendingRequests,
        });
      }
      return {
        rooms,
        priceEurCents: HOTEL_PRICE_EUR_CENTS,
        priceCoins: HOTEL_PRICE_COINS,
        rentHours: HOTEL_RENT_MS / 3600000,
        balanceCoins: await getBalance(ctx, user.id),
      };
    },
  }),

  rentHotelRoom: defineAction({
    description:
      "Books one free hotel room for 48 hours for the fixed price of 30 EUR, paid through the virtual ATM: charged from the signed-in user's ATM coin balance (3 000 coins bought in the ATM first); no real payment gateway is connected. The room runs the booking automatically: it takes the payment, verifies it was received (the coins are actually deducted), and only then generates a brand-new secret opening code for this one rental and hands it to the tenant. When the 48 hours end, the room closes itself, the code stops working and the next booking gets a new code. Adults only (18+), like every paid function. Fails when the room is already rented or the balance is too low.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
    }),
    response: z.object({
      code: z.string(),
      endsAt: z.string(),
      balanceCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const existing = await loadActiveHotelRental(ctx, args.roomNumber);
      if (existing) {
        throw new Error(
          existing.tenantUserId === user.id
            ? "Túto izbu už máš prenajatú."
            : "Táto izba je práve obsadená. Vyber si inú, voľnú izbu.",
        );
      }
      const balance = await getBalance(ctx, user.id);
      if (balance < HOTEL_PRICE_COINS) {
        throw new Error(
          `Nedostatok mincí: prenájom stojí ${HOTEL_PRICE_COINS} mincí (30 €), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      const db = ctx.db<typeof schema>();
      const now = new Date();
      const expiresAt = new Date(now.getTime() + HOTEL_RENT_MS);
      // The payment is verified and taken first (the balance check
      // above and this atomic deduction); only then does the room
      // generate this rental's own opening code and hand the room
      // over to the tenant.
      const newBalance = await debitBalance(ctx, user.id, HOTEL_PRICE_COINS);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const code = generateHotelCode();
      await db.insert(schema.hotelRentals).values({
        roomNumber: args.roomNumber,
        tenantUserId: user.id,
        tenantName: user.name,
        code,
        guestsJson: "[]",
        closed: false,
        startedAt: now,
        expiresAt,
      });
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "hotel",
        label: `Hotel — prenájom izby č. ${args.roomNumber} na 48 hodín · zaplatené cez bankomat`,
        coinsDelta: -HOTEL_PRICE_COINS,
        eurCents: HOTEL_PRICE_EUR_CENTS,
      });
      ctx.invalidateQueries();
      return {
        code,
        endsAt: expiresAt.toISOString(),
        balanceCoins: newBalance,
      };
    },
  }),

  enterHotelRoom: defineAction({
    description:
      "Checks the signed-in user's right to be in one hotel room and reports the room's state. The tenant always gets in: entering locks the room with the tenant inside (the entry call carries enteredNow), and the tenant sees the guest list, the pending entry requests and — only during the first 10 minutes after paying — the room's secret code. An invited guest gets in unless the tenant closed the room. Anyone else knocks with the room's secret code (valid 24 hours from the rental's start): the correct code files an entry request and only the tenant's acceptance (respondHotelEntryRequest) puts the requester on the guest list. A wrong code is refused.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      code: z.string().trim().max(10).optional(),
      // True only on the first call after the tenant opens the room
      // view: that entry locks the room with the tenant inside. The
      // tenant's own polling calls omit it, so they never re-lock a
      // room they deliberately opened for guests.
      enteredNow: z.boolean().optional(),
    }),
    response: z.object({
      status: z.enum(["free", "tenant", "guest", "occupied", "closed"]),
      endsAt: z.string().nullable(),
      tenantName: z.string().nullable(),
      closed: z.boolean(),
      // The room's secret code — only ever returned to its tenant,
      // and only during the first 10 minutes after the rental
      // started; after that it is gone from the screen for safety.
      code: z.string().nullable(),
      guests: z.array(hotelGuestShape),
      // The caller's own entry request for this rental: "pending"
      // while the tenant has not answered, "declined" after a
      // refusal, "none" when they never knocked with the code.
      myRequest: z.enum(["none", "pending", "declined"]),
      // People knocking on the door right now — only the tenant
      // ever receives this list.
      pendingRequests: z.array(
        z.object({
          id: z.number(),
          userId: z.number(),
          userName: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const rental = await loadActiveHotelRental(ctx, args.roomNumber);
      if (!rental) {
        return {
          status: "free" as const,
          endsAt: null,
          tenantName: null,
          closed: false,
          code: null,
          guests: [],
          myRequest: "none" as const,
          pendingRequests: [],
        };
      }
      const db = ctx.db<typeof schema>();
      const role = hotelRoleFor(rental, user.id);
      if (role === "tenant") {
        // The owner's rule: when the tenant walks into their room,
        // the room locks itself with the tenant inside. Only the
        // entry call locks it — polling must not undo the tenant
        // pressing "Otvoriť miestnosť" for their guests.
        let closedNow = rental.closed;
        if (args.enteredNow === true && !rental.closed) {
          await db
            .update(schema.hotelRentals)
            .set({ closed: true })
            .where(eq(schema.hotelRentals.id, rental.id));
          closedNow = true;
          ctx.invalidateQueries();
        }
        const pending = await loadPendingHotelRequests(ctx, rental);
        return {
          status: "tenant" as const,
          endsAt: rental.expiresAt.toISOString(),
          tenantName: rental.tenantName,
          closed: closedNow,
          code:
            Date.now() - rental.startedAt.getTime() < HOTEL_CODE_DISPLAY_MS
              ? hotelCodeForRental(rental)
              : null,
          guests: parseHotelGuests(rental),
          myRequest: "none" as const,
          pendingRequests: pending.map((r) => ({
            id: r.id,
            userId: r.requesterUserId,
            userName: r.requesterName,
          })),
        };
      }
      const base = {
        endsAt: rental.expiresAt.toISOString(),
        tenantName: rental.tenantName,
        closed: rental.closed,
        guests: parseHotelGuests(rental),
        pendingRequests: [] as {
          id: number;
          userId: number;
          userName: string;
        }[],
      };
      if (role === "guest") {
        return {
          ...base,
          status: rental.closed ? ("closed" as const) : ("guest" as const),
          code: null,
          myRequest: "none" as const,
        };
      }
      // Not the tenant and not on the guest list: the secret code is
      // the door key — but the code only KNOCKS. The tenant decides
      // with "Prijať" who actually walks in (owner's rule), so a
      // correct code files an entry request instead of letting the
      // person straight in.
      if (args.code != null && args.code !== "") {
        if (args.code !== hotelCodeForRental(rental)) {
          throw new Error("Nesprávny kód. Skontroluj kód a skús to znova.");
        }
        if (Date.now() - rental.startedAt.getTime() > HOTEL_CODE_VALID_MS) {
          throw new Error(
            "Tento kód už neplatí — hotelový kód platí počas celého prenájmu izby (48 hodín od zaplatenia).",
          );
        }
        const mine = await hotelMyRequestStatus(ctx, rental, user.id);
        if (mine !== "pending") {
          await db.insert(schema.hotelEntryRequests).values({
            roomNumber: args.roomNumber,
            rentalId: rental.id,
            requesterUserId: user.id,
            requesterName: user.name,
            status: "pending",
          });
          ctx.invalidateQueries();
        }
        return {
          ...base,
          status: rental.closed ? ("closed" as const) : ("occupied" as const),
          code: null,
          myRequest: "pending" as const,
        };
      }
      return {
        ...base,
        status: rental.closed ? ("closed" as const) : ("occupied" as const),
        code: null,
        myRequest: await hotelMyRequestStatus(ctx, rental, user.id),
      };
    },
  }),

  respondHotelEntryRequest: defineAction({
    description:
      "The tenant answers one pending entry request to their hotel room. Accepting adds the requester to the room's guest list and opens the room, so the accepted person can walk in and video-call with the tenant right away. Declining refuses the request; the person may knock again with the code.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      requestId: z.number().int().positive(),
      accept: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const rental = await loadActiveHotelRental(ctx, args.roomNumber);
      if (!rental || rental.tenantUserId !== user.id) {
        throw new Error(
          "Na žiadosti o vstup môže odpovedať len prenajímateľ izby.",
        );
      }
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.hotelEntryRequests)
        .where(eq(schema.hotelEntryRequests.id, args.requestId));
      const request = rows[0];
      if (
        !request ||
        request.rentalId !== rental.id ||
        request.status !== "pending"
      ) {
        throw new Error("Táto žiadosť o vstup už nečaká na odpoveď.");
      }
      await db
        .update(schema.hotelEntryRequests)
        .set({
          status: args.accept ? "accepted" : "declined",
          decidedAt: new Date(),
        })
        .where(eq(schema.hotelEntryRequests.id, request.id));
      if (args.accept) {
        const guests = parseHotelGuests(rental);
        if (!guests.some((g) => g.userId === request.requesterUserId)) {
          guests.push({
            userId: request.requesterUserId,
            userName: request.requesterName,
          });
        }
        // Letting the person in opens the door: the room unlocks so
        // the accepted guest can actually walk in right away.
        await db
          .update(schema.hotelRentals)
          .set({ guestsJson: JSON.stringify(guests), closed: false })
          .where(eq(schema.hotelRentals.id, rental.id));
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  listHotelMessages: defineAction({
    description:
      "Lists the chat messages of one hotel room, oldest first, capped at the latest 200. Only the tenant and invited guests may read, and not while the tenant has the room closed. Messages older than 24 hours are deleted automatically before the list is read — nothing said in a hotel room is kept longer.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      limit: z.number().int().positive().max(200).default(200),
    }),
    response: z.object({ messages: z.array(hotelMessageShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await requireHotelAccess(ctx, args.roomNumber, user);
      await purgeOldHotelMessages(ctx, args.roomNumber);
      const db = ctx.db<typeof schema>();
      const fetched = await db
        .select()
        .from(schema.hotelMessages)
        .where(eq(schema.hotelMessages.roomNumber, args.roomNumber))
        .orderBy(desc(schema.hotelMessages.id))
        .limit(1000);
      const hidden = await hiddenMessageIds(ctx, "hotel", user.id);
      const rows = fetched
        .filter((m) => !hidden.has(m.id))
        .slice(0, args.limit);
      rows.reverse();
      return {
        messages: rows.map((m) => ({
          id: m.id,
          senderUserId: m.senderUserId,
          senderName: m.senderName,
          kind: m.kind,
          body: m.body,
          giftId: m.giftId,
          giftName: m.giftName,
          giftIcon: m.giftIcon,
          giftCoins: m.giftCoins,
          createdAt: m.createdAt.toISOString(),
        })),
      };
    },
  }),

  sendHotelMessage: defineAction({
    description:
      "Sends a text message into a hotel room the signed-in user rents or is invited into, signed with their name. The message is deleted automatically 24 hours after it was written.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      body: z.string().trim().min(1).max(2000),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await requireHotelAccess(ctx, args.roomNumber, user);
      await purgeOldHotelMessages(ctx, args.roomNumber);
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.hotelMessages)
        .values({
          roomNumber: args.roomNumber,
          senderUserId: user.id,
          senderName: user.name,
          kind: "text",
          body: args.body,
        })
        .returning({ id: schema.hotelMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Správu sa nepodarilo odoslať.");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  deleteHotelMessage: defineAction({
    description:
      "Deletes a message or banknote gift card from a hotel room chat: the sender's own message is removed for everyone in the room, somebody else's message is removed only from the signed-in user's own view. Only the tenant and invited guests may delete, and gift payment records and coin balances are never touched.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      messageId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      await requireHotelAccess(ctx, args.roomNumber, user);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.hotelMessages)
        .where(
          and(
            eq(schema.hotelMessages.id, args.messageId),
            eq(schema.hotelMessages.roomNumber, args.roomNumber),
          ),
        )
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("Správa sa nenašla.");
      if (row.senderUserId !== user.id) {
        await hideMessageForUser(ctx, "hotel", row.id, user.id);
        ctx.invalidateQueries();
        return { ok: true };
      }
      await db
        .delete(schema.hotelMessages)
        .where(eq(schema.hotelMessages.id, row.id));
      await clearHiddenMarks(ctx, "hotel", row.id);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendHotelGift: defineAction({
    description:
      "Buys a gift from the gift gallery inside a hotel room with the signed-in user's coins and sends it into the room as a gift card, with the same pricing as gifts everywhere else in the app: every gift is an Ediechatt play banknote and costs exactly its face value, nothing is added on top of any price, and the founder's flat 3.50 EUR share of every gift is recorded in the owner revenue ledger. Only the room's tenant and invited guests can send, and not while the tenant has the room closed. The gift card is deleted automatically after 24 hours, like everything in a hotel room. Fails when the balance is too low.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      giftId: z.string().min(1),
    }),
    response: z.object({
      balanceCoins: z.number(),
      messageId: z.number(),
      totalCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const gift = GIFTS.find((g) => g.id === args.giftId);
      if (!gift) throw new Error("Darček sa nenašiel.");
      await requireHotelAccess(ctx, args.roomNumber, user);
      await purgeOldHotelMessages(ctx, args.roomNumber);
      const feeCoins = giftFeeCoins(gift);
      const totalCoins = gift.coins + feeCoins;
      const balance = await getBalance(ctx, user.id);
      if (balance < totalCoins) {
        throw new Error(
          feeCoins > 0
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v bankomate máš ${balance}. Najprv si dokúp mince v bankomate (Nákup).`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const inserted = await db
        .insert(schema.hotelMessages)
        .values({
          roomNumber: args.roomNumber,
          senderUserId: user.id,
          senderName: user.name,
          kind: "gift",
          body: `${user.name} poslal darček do hotelovej izby: ${gift.name}`,
          giftId: gift.id,
          giftName: gift.name,
          giftIcon: gift.icon,
          giftCoins: gift.coins,
        })
        .returning({ id: schema.hotelMessages.id });
      const row = inserted[0];
      if (!row) throw new Error("Darček sa nepodarilo odoslať.");
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "gift",
        label:
          gift.eurCents != null
            ? `Darček ${gift.name} do hotelovej izby č. ${args.roomNumber} (cena podľa nominálnej hodnoty ${eurLabel(gift.coins)})`
            : `Darček ${gift.name} do hotelovej izby č. ${args.roomNumber} (jednotná cena ${eurLabel(gift.coins)})`,
        coinsDelta: -totalCoins,
        eurCents: null,
      });
      // Every gift records the founder's flat 3.50 EUR share in the
      // owner revenue ledger, in the hotel exactly as in chats.
      await db.insert(schema.commissions).values({
        giftId: gift.id,
        giftName: gift.name,
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: null,
        contactName: `Hotelová izba č. ${args.roomNumber}`,
        buyerFeeEurCents: GIFT_FOUNDER_EUR_CENTS,
        recipientFeeEurCents: 0,
        totalEurCents: GIFT_FOUNDER_EUR_CENTS,
        coinsCharged: totalCoins,
      });
      ctx.invalidateQueries();
      return { balanceCoins: newBalance, messageId: row.id, totalCoins };
    },
  }),

  setHotelRoomClosed: defineAction({
    description:
      "The tenant closes or reopens their hotel room. While the room is closed, nobody but the tenant can enter it, read or write its chat or join its video call — invited guests and code holders are locked out until the tenant opens the room again.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      closed: z.boolean(),
    }),
    response: z.object({ ok: z.literal(true), closed: z.boolean() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; closed: boolean }> {
      const user = await requireUser(ctx, args.token);
      const rental = await loadActiveHotelRental(ctx, args.roomNumber);
      if (!rental || rental.tenantUserId !== user.id) {
        throw new Error("Izbu môže zatvoriť alebo otvoriť len jej prenajímateľ.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.hotelRentals)
        .set({ closed: args.closed })
        .where(eq(schema.hotelRentals.id, rental.id));
      ctx.invalidateQueries();
      return { ok: true, closed: args.closed };
    },
  }),

  removeHotelGuest: defineAction({
    description:
      "The tenant removes one invited guest from their hotel room. The removed person immediately loses access to the room's chat and video call and can only come back with a new invitation or the room's code.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      userId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const rental = await loadActiveHotelRental(ctx, args.roomNumber);
      if (!rental || rental.tenantUserId !== user.id) {
        throw new Error("Hostí môže z izby odobrať len jej prenajímateľ.");
      }
      const guests = parseHotelGuests(rental).filter(
        (g) => g.userId !== args.userId,
      );
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.hotelRentals)
        .set({ guestsJson: JSON.stringify(guests) })
        .where(eq(schema.hotelRentals.id, rental.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  endHotelRental: defineAction({
    description:
      "The tenant ends their hotel rental before the 48 hours run out: the room becomes free immediately and everything inside it — chat messages, call presence and signals — is wiped. The rent is not refunded.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const rental = await loadActiveHotelRental(ctx, args.roomNumber);
      if (!rental || rental.tenantUserId !== user.id) {
        throw new Error("Prenájom môže ukončiť len prenajímateľ izby.");
      }
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.hotelRentals)
        .where(eq(schema.hotelRentals.id, rental.id));
      await wipeHotelRoomContent(ctx, args.roomNumber);
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  joinHotelCall: defineAction({
    description:
      "Joins the group video call of a hotel room (Messenger-style mesh: everyone in the call is an equal participant). Only the room's tenant and invited guests can join, and not while the tenant has the room closed. Returns the signed-in user's id and everyone currently in the call.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
    }),
    response: z.object({
      myUserId: z.number(),
      participants: z.array(roomCallParticipantShape),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await requireHotelAccess(ctx, args.roomNumber, user);
      const db = ctx.db<typeof schema>();
      const now = new Date();
      await db
        .delete(schema.hotelCallSignals)
        .where(
          and(
            eq(schema.hotelCallSignals.roomNumber, args.roomNumber),
            or(
              eq(schema.hotelCallSignals.fromUserId, user.id),
              eq(schema.hotelCallSignals.toUserId, user.id),
            ),
          ),
        );
      const mine = await db
        .select()
        .from(schema.hotelCallParticipants)
        .where(
          and(
            eq(schema.hotelCallParticipants.roomNumber, args.roomNumber),
            eq(schema.hotelCallParticipants.userId, user.id),
          ),
        );
      if (mine.length > 0) {
        await db
          .update(schema.hotelCallParticipants)
          .set({ lastSeenAt: now, userName: user.name })
          .where(eq(schema.hotelCallParticipants.id, mine[0]?.id ?? 0));
      } else {
        await db.insert(schema.hotelCallParticipants).values({
          roomNumber: args.roomNumber,
          userId: user.id,
          userName: user.name,
          joinedAt: now,
          lastSeenAt: now,
        });
      }
      const active = await loadHotelCallParticipants(
        ctx,
        args.roomNumber,
        user,
      );
      ctx.invalidateQueries();
      return {
        myUserId: user.id,
        participants: await hotelCallParticipantList(ctx, active),
      };
    },
  }),

  leaveHotelCall: defineAction({
    description:
      "Leaves a hotel room's group video call: removes the signed-in user from the call's participants and clears their signaling rows, so the others see them leave right away.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await db
        .delete(schema.hotelCallParticipants)
        .where(
          and(
            eq(schema.hotelCallParticipants.roomNumber, args.roomNumber),
            eq(schema.hotelCallParticipants.userId, user.id),
          ),
        );
      await db
        .delete(schema.hotelCallSignals)
        .where(
          and(
            eq(schema.hotelCallSignals.roomNumber, args.roomNumber),
            or(
              eq(schema.hotelCallSignals.fromUserId, user.id),
              eq(schema.hotelCallSignals.toUserId, user.id),
            ),
          ),
        );
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  sendHotelCallSignal: defineAction({
    description:
      "Stores one WebRTC signal (offer SDP, answer SDP or ICE candidate) from one participant of a hotel room's group call to another, who picks it up by polling. Only current participants of that room's call can signal each other.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      toUserId: z.number().int().positive(),
      kind: z.enum(["offer", "answer", "ice"]),
      payload: z.string().min(1).max(100_000),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      if (args.toUserId === user.id) return { ok: true };
      const db = ctx.db<typeof schema>();
      const present = await db
        .select()
        .from(schema.hotelCallParticipants)
        .where(
          and(
            eq(schema.hotelCallParticipants.roomNumber, args.roomNumber),
            or(
              eq(schema.hotelCallParticipants.userId, user.id),
              eq(schema.hotelCallParticipants.userId, args.toUserId),
            ),
          ),
        );
      const cutoff = Date.now() - ROOM_CALL_STALE_MS;
      const freshIds = new Set(
        present
          .filter((r) => r.lastSeenAt.getTime() >= cutoff)
          .map((r) => r.userId),
      );
      if (!freshIds.has(user.id) || !freshIds.has(args.toUserId)) {
        return { ok: true };
      }
      await db.insert(schema.hotelCallSignals).values({
        roomNumber: args.roomNumber,
        fromUserId: user.id,
        toUserId: args.toUserId,
        kind: args.kind,
        payload: args.payload,
      });
      return { ok: true };
    },
  }),

  pollHotelCall: defineAction({
    description:
      "Returns the live state of a hotel room's group video call for a participant: everyone currently in the call (stale participants are dropped, so leavers disappear) and the WebRTC signals addressed to the signed-in user after the given signal id. Polling also refreshes the caller's presence in the call.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      afterSignalId: z.number().int().min(0).default(0),
    }),
    response: z.object({
      participants: z.array(roomCallParticipantShape),
      signals: z.array(
        z.object({
          id: z.number(),
          fromUserId: z.number(),
          kind: z.enum(["offer", "answer", "ice"]),
          payload: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      await requireHotelAccess(ctx, args.roomNumber, user);
      const active = await loadHotelCallParticipants(
        ctx,
        args.roomNumber,
        user,
      );
      if (!active.some((r) => r.userId === user.id)) {
        throw new Error("V tomto hovore už nie si. Pripoj sa znova.");
      }
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.hotelCallSignals)
        .where(
          and(
            eq(schema.hotelCallSignals.roomNumber, args.roomNumber),
            eq(schema.hotelCallSignals.toUserId, user.id),
          ),
        )
        .orderBy(schema.hotelCallSignals.id);
      const signals = rows
        .filter((r) => r.id > args.afterSignalId)
        .slice(0, 200)
        .map((r) => ({
          id: r.id,
          fromUserId: r.fromUserId,
          kind: r.kind,
          payload: r.payload,
        }));
      return {
        participants: await hotelCallParticipantList(ctx, active),
        signals,
      };
    },
  }),

  getMarketplace: defineAction({
    description:
      "Returns the Obchod (marketplace) section: Edie chatt's in-app currency table (each country's currency and the fixed in-app rate per 1 EUR), the signed-in user's coin balance and converted shopping balances per currency, the partner companies the founder made deals with together with their products, and the user's own orders. isFounder marks the founder (Anton Schmid), who alone manages partners and products.",
    request: z.object({ token: tokenField }),
    response: marketplaceResponse,
    async handler(
      ctx,
      args,
    ): Promise<z.infer<typeof marketplaceResponse>> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const partnerRows = await db
        .select()
        .from(schema.shopPartners)
        .orderBy(schema.shopPartners.id);
      const productRows = await db
        .select()
        .from(schema.shopProducts)
        .orderBy(schema.shopProducts.id);
      const partners = await Promise.all(
        partnerRows.map(async (p) => ({
          id: p.id,
          name: p.name,
          country: p.country,
          commissionPercent: p.commissionPercent,
          products: await Promise.all(
            productRows
              .filter((pr) => pr.partnerId === p.id)
              .map(async (pr) => ({
                id: pr.id,
                name: pr.name,
                description: pr.description,
                category: pr.category,
                priceEurCents: pr.priceEurCents,
                imageUrl: await photoUrlForKey(ctx, pr.imageBlobKey),
              })),
          ),
        })),
      );
      const balanceRows = await db
        .select()
        .from(schema.shopBalances)
        .where(eq(schema.shopBalances.userId, user.id));
      const orderRows = await db
        .select()
        .from(schema.shopOrders)
        .where(eq(schema.shopOrders.userId, user.id))
        .orderBy(desc(schema.shopOrders.id))
        .limit(50);
      return {
        isFounder: isFounderUser(user),
        coinBalance: await getBalance(ctx, user.id),
        currencies: SHOP_CURRENCIES.map((c) => ({
          code: c.code,
          exponent: c.exponent,
          ratePerEur: c.ratePerEur,
          countries: c.countries,
        })),
        balances: balanceRows
          .filter((b) => b.amountMinor > 0)
          .map((b) => ({ currency: b.currency, amountMinor: b.amountMinor })),
        partners,
        orders: orderRows.map((o) => ({
          id: o.id,
          productName: o.productName,
          partnerName: o.partnerName,
          priceEurCents: o.priceEurCents,
          currency: o.currency,
          amountMinor: o.amountMinor,
          commissionEurCents: o.commissionEurCents,
          partnerEurCents: o.partnerEurCents,
          status: o.status,
          createdAt: o.createdAt.toISOString(),
        })),
      };
    },
  }),

  convertCoinsForShopping: defineAction({
    description:
      "Converts the signed-in user's coins into a shopping balance in the currency of their country (Edie chatt's fixed in-app rate per 1 EUR: 100 coins = 1 EUR, then converted — e.g. GBP for England, USD for the USA). The coins are deducted from the wallet and the converted amount is credited to the user's shopping balance in that currency, ready to pay partner companies directly from the profile in the Obchod section. Like all payments in the trial operation this is a simulated in-app record (terms section 5). Adults only (18+).",
    request: z.object({
      token: tokenField,
      currency: z.string().trim().min(3).max(3),
      coins: z
        .number()
        .int()
        .min(SHOP_MIN_CONVERT_COINS)
        .max(1_000_000),
    }),
    response: z.object({
      coinBalance: z.number(),
      currency: z.string(),
      convertedMinor: z.number(),
      balanceMinor: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const def = shopCurrency(args.currency.toUpperCase());
      if (!def) {
        throw new Error("Túto menu Edie chatt zatiaľ nepodporuje.");
      }
      // Fraud protection: a daily cap on coin-to-shopping conversions,
      // matching the daily gift cap.
      const convertedToday = await coinsSpentLastDay(ctx, user.id, ["shop"]);
      if (convertedToday + args.coins > SHOP_CONVERT_DAILY_CAP_COINS) {
        await logSecurityEvent(ctx, {
          userId: user.id,
          userName: user.name,
          kind: "limit_blocked",
          detail: `Server zastavil premenu mincí za ${eurLabel(args.coins)} — denný bezpečnostný limit premeny (${eurLabel(SHOP_CONVERT_DAILY_CAP_COINS)}) by bol prekročený; dnes už bolo premenených ${eurLabel(convertedToday)}.`,
        });
        throw new Error(
          `Denný bezpečnostný limit premeny mincí je ${eurLabel(SHOP_CONVERT_DAILY_CAP_COINS)} (ochrana proti podvodom a zneužitiu účtu). Dnes si už premenil ${eurLabel(convertedToday)} — ďalšiu premenu môžeš urobiť zajtra.`,
        );
      }
      const balance = await getBalance(ctx, user.id);
      if (balance < args.coins) {
        throw new Error(
          `Nedostatok mincí: chceš premeniť ${args.coins}, v bankomate máš ${balance}.`,
        );
      }
      // Coins equal euro cents at the base rate (100 coins = 1 EUR).
      const convertedMinor = eurCentsToMinor(args.coins, def);
      if (convertedMinor <= 0) {
        throw new Error("Suma je príliš nízka na premenu.");
      }
      const newCoinBalance = await debitBalance(ctx, user.id, args.coins);
      if (newCoinBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const newShopBalance = await creditShopBalanceMinor(
        ctx,
        user.id,
        def.code,
        convertedMinor,
      );
      const db = ctx.db<typeof schema>();
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "shop",
        label: `Premena mincí na nákupný zostatok (${def.code})`,
        coinsDelta: -args.coins,
        eurCents: args.coins,
      });
      ctx.invalidateQueries();
      return {
        coinBalance: newCoinBalance,
        currency: def.code,
        convertedMinor,
        balanceMinor: newShopBalance,
      };
    },
  }),

  placeShopOrder: defineAction({
    description:
      "Orders a partner company's product in the Obchod section and pays the company DIRECTLY from the buyer's converted shopping balance — the money never goes to the buyer's bank account. Edie chatt (the intermediary) records the payment to the company, the company delivers the goods, and the founder keeps his agreed percentage of the price (the partner's commissionPercent), recorded in the owner revenue ledger. The price is charged in the buyer's chosen currency at Edie chatt's in-app rate. Like all payments in the trial operation this is a simulated in-app record (terms section 5). Adults only (18+).",
    request: z.object({
      token: tokenField,
      productId: z.number().int().positive(),
      currency: z.string().trim().min(3).max(3),
    }),
    response: z.object({
      orderId: z.number(),
      amountMinor: z.number(),
      balanceMinor: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const def = shopCurrency(args.currency.toUpperCase());
      if (!def) {
        throw new Error("Túto menu Edie chatt zatiaľ nepodporuje.");
      }
      const db = ctx.db<typeof schema>();
      const productRows = await db
        .select()
        .from(schema.shopProducts)
        .where(eq(schema.shopProducts.id, args.productId));
      const product = productRows[0];
      if (!product) {
        throw new Error("Tento produkt už v obchode nie je.");
      }
      const partnerRows = await db
        .select()
        .from(schema.shopPartners)
        .where(eq(schema.shopPartners.id, product.partnerId));
      const partner = partnerRows[0];
      if (!partner) {
        throw new Error("Partnerská firma tohto produktu už neexistuje.");
      }
      const priceMinor = eurCentsToMinor(product.priceEurCents, def);
      const balanceMinor = await getShopBalanceMinor(
        ctx,
        user.id,
        def.code,
      );
      if (balanceMinor < priceMinor) {
        throw new Error(
          "Na tento nákup nemáš v nákupnom zostatku dosť peňazí. Najprv si premeň ďalšie mince na menu svojej krajiny.",
        );
      }
      const commissionEurCents = Math.round(
        (product.priceEurCents * partner.commissionPercent) / 100,
      );
      const partnerEurCents = product.priceEurCents - commissionEurCents;
      const newBalance = await debitShopBalanceMinor(
        ctx,
        user.id,
        def.code,
        priceMinor,
      );
      if (newBalance == null) {
        throw new Error(
          "Na tento nákup nemáš v nákupnom zostatku dosť peňazí. Najprv si premeň ďalšie mince na menu svojej krajiny.",
        );
      }
      const inserted = await db
        .insert(schema.shopOrders)
        .values({
          userId: user.id,
          productId: product.id,
          partnerId: partner.id,
          productName: product.name,
          partnerName: partner.name,
          priceEurCents: product.priceEurCents,
          currency: def.code,
          amountMinor: priceMinor,
          commissionEurCents,
          partnerEurCents,
          status: "paid",
        })
        .returning({ id: schema.shopOrders.id });
      const order = inserted[0];
      if (!order) throw new Error("Objednávku sa nepodarilo vytvoriť.");
      // The founder's agreed cut of the sale lands in the same owner
      // revenue ledger as the gift commissions.
      await db.insert(schema.commissions).values({
        giftId: `obchod-produkt-${product.id}`,
        giftName: product.name,
        buyerUserId: user.id,
        buyerName: user.name,
        contactId: null,
        contactName: partner.name,
        buyerFeeEurCents: commissionEurCents,
        recipientFeeEurCents: 0,
        totalEurCents: commissionEurCents,
        coinsCharged: product.priceEurCents,
      });
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "shop",
        label: `Nákup v obchode: ${product.name} (${partner.name}) — priama platba firme z tvojho profilu`,
        coinsDelta: 0,
        eurCents: product.priceEurCents,
      });
      ctx.invalidateQueries();
      return {
        orderId: order.id,
        amountMinor: priceMinor,
        balanceMinor: newBalance,
      };
    },
  }),

  confirmShopDelivery: defineAction({
    description:
      "Confirms that the partner company delivered the ordered goods: the buyer marks their own Obchod order as delivered.",
    request: z.object({
      token: tokenField,
      orderId: z.number().int().positive(),
    }),
    response: shopDeliveredResponse,
    async handler(
      ctx,
      args,
    ): Promise<z.infer<typeof shopDeliveredResponse>> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.shopOrders)
        .where(eq(schema.shopOrders.id, args.orderId));
      const order = rows[0];
      if (!order || order.userId !== user.id) {
        throw new Error("Takú objednávku nemáš.");
      }
      if (order.status !== "delivered") {
        await db
          .update(schema.shopOrders)
          .set({ status: "delivered" })
          .where(eq(schema.shopOrders.id, order.id));
      }
      ctx.invalidateQueries();
      return { status: "delivered" };
    },
  }),

  addShopPartner: defineAction({
    description:
      "Founder only: adds a partner company to the Obchod section after the founder closed a deal with it — the company name, its country and the founder's agreed percentage of every sale.",
    request: z.object({
      token: tokenField,
      name: z.string().trim().min(1).max(80),
      country: z.string().trim().min(1).max(60),
      commissionPercent: z.number().int().min(0).max(90),
    }),
    response: z.object({
      id: z.number(),
      name: z.string(),
      country: z.string(),
      commissionPercent: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireFounder(user);
      const db = ctx.db<typeof schema>();
      const inserted = await db
        .insert(schema.shopPartners)
        .values({
          name: args.name,
          country: args.country,
          commissionPercent: args.commissionPercent,
        })
        .returning({ id: schema.shopPartners.id });
      const row = inserted[0];
      if (!row) throw new Error("Firmu sa nepodarilo pridať.");
      ctx.invalidateQueries();
      return {
        id: row.id,
        name: args.name,
        country: args.country,
        commissionPercent: args.commissionPercent,
      };
    },
  }),

  deleteShopPartner: defineAction({
    description:
      "Founder only: removes a partner company and all its products from the Obchod section. Past orders keep their name snapshots and stay in buyers' histories.",
    request: z.object({
      token: tokenField,
      partnerId: z.number().int().positive(),
    }),
    response: shopOkResponse,
    async handler(ctx, args): Promise<z.infer<typeof shopOkResponse>> {
      const user = await requireUser(ctx, args.token);
      requireFounder(user);
      const db = ctx.db<typeof schema>();
      const products = await db
        .select()
        .from(schema.shopProducts)
        .where(eq(schema.shopProducts.partnerId, args.partnerId));
      for (const p of products) {
        if (p.imageBlobKey) {
          try {
            await ctx.blobs.delete(p.imageBlobKey);
          } catch {
            // already gone — the product row is deleted anyway
          }
        }
      }
      await db
        .delete(schema.shopProducts)
        .where(eq(schema.shopProducts.partnerId, args.partnerId));
      await db
        .delete(schema.shopPartners)
        .where(eq(schema.shopPartners.id, args.partnerId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addShopProduct: defineAction({
    description:
      "Founder only: adds a product of a partner company to the Obchod section — name, description, category (electronics, clothing, household, sport, other), price in EUR and an optional product photo. Prices are stored in euro cents; buyers see and pay the price converted into their country's currency at Edie chatt's in-app rate.",
    request: z.object({
      token: tokenField,
      partnerId: z.number().int().positive(),
      name: z.string().trim().min(1).max(100),
      description: z.string().trim().max(500).optional(),
      category: z.enum([
        "elektronika",
        "oblecenie",
        "domacnost",
        "sport",
        "ine",
      ]),
      priceEurCents: z.number().int().min(1).max(100_000_000),
      image: z
        .object({
          dataBase64: z.string().min(1).max(3_000_000),
          mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
        })
        .optional(),
    }),
    response: z.object({
      id: z.number(),
      name: z.string(),
      description: z.string().nullable(),
      category: z.string(),
      priceEurCents: z.number(),
      imageUrl: z.string().nullable(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireFounder(user);
      const db = ctx.db<typeof schema>();
      const partnerRows = await db
        .select()
        .from(schema.shopPartners)
        .where(eq(schema.shopPartners.id, args.partnerId));
      if (!partnerRows[0]) {
        throw new Error("Najprv vyber partnerskú firmu.");
      }
      let imageBlobKey: string | null = null;
      if (args.image) {
        let bytes: Uint8Array;
        try {
          bytes = base64ToBytes(args.image.dataBase64);
        } catch {
          throw new Error("Fotku produktu sa nepodarilo prečítať.");
        }
        if (
          bytes.length === 0 ||
          bytes.length > SHOP_PRODUCT_IMAGE_MAX_BYTES
        ) {
          throw new Error(
            "Fotka produktu je príliš veľká (najviac 2 MB).",
          );
        }
        imageBlobKey = `shop-products/product-${Date.now()}-${Math.floor(
          Math.random() * 1_000_000,
        )}`;
        await ctx.blobs.put(imageBlobKey, bytes, {
          contentType: args.image.mimeType,
        });
      }
      const inserted = await db
        .insert(schema.shopProducts)
        .values({
          partnerId: args.partnerId,
          name: args.name,
          description: args.description || null,
          category: args.category,
          priceEurCents: args.priceEurCents,
          imageBlobKey,
        })
        .returning({ id: schema.shopProducts.id });
      const row = inserted[0];
      if (!row) throw new Error("Produkt sa nepodarilo pridať.");
      ctx.invalidateQueries();
      return {
        id: row.id,
        name: args.name,
        description: args.description || null,
        category: args.category,
        priceEurCents: args.priceEurCents,
        imageUrl: await photoUrlForKey(ctx, imageBlobKey),
      };
    },
  }),

  deleteShopProduct: defineAction({
    description:
      "Founder only: removes one product from the Obchod section. Past orders keep their snapshots and stay in buyers' histories.",
    request: z.object({
      token: tokenField,
      productId: z.number().int().positive(),
    }),
    response: shopOkResponse,
    async handler(ctx, args): Promise<z.infer<typeof shopOkResponse>> {
      const user = await requireUser(ctx, args.token);
      requireFounder(user);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.shopProducts)
        .where(eq(schema.shopProducts.id, args.productId));
      const product = rows[0];
      if (product?.imageBlobKey) {
        try {
          await ctx.blobs.delete(product.imageBlobKey);
        } catch {
          // already gone — the product row is deleted anyway
        }
      }
      await db
        .delete(schema.shopProducts)
        .where(eq(schema.shopProducts.id, args.productId));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getMySecurity: defineAction({
    description:
      "Returns the signed-in user's security overview for the Security section: their own security log (sign-ins, failed sign-in attempts, bank-account changes, payouts, operations stopped at a daily anti-fraud limit, sign-out-everywhere), how much of today's anti-fraud limits they have used (gifts, coin purchases, shopping conversions, payouts), how many active sessions (signed-in devices) they have, and whether they are the founder (who additionally sees the fraud overview).",
    request: z.object({ token: tokenField }),
    response: z.object({
      isFounder: z.boolean(),
      sessionsCount: z.number(),
      events: z.array(
        z.object({
          id: z.number(),
          kind: z.string(),
          detail: z.string(),
          createdAt: z.string(),
        }),
      ),
      limits: z.object({
        giftSpentTodayCoins: z.number(),
        giftDailyCapCoins: z.number(),
        topupSpentTodayEurCents: z.number(),
        topupDailyCapEurCents: z.number(),
        shopConvertedTodayCoins: z.number(),
        shopConvertDailyCapCoins: z.number(),
        payoutsToday: z.number(),
        payoutDailyMax: z.number(),
      }),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const eventRows = await db
        .select()
        .from(schema.securityEvents)
        .where(eq(schema.securityEvents.userId, user.id))
        .orderBy(desc(schema.securityEvents.id))
        .limit(30);
      const sessionRows = await db
        .select({ token: schema.sessions.token })
        .from(schema.sessions)
        .where(
          and(
            eq(schema.sessions.userId, user.id),
            gte(schema.sessions.expiresAt, new Date()),
          ),
        );
      const topupRows = await db
        .select()
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.userId, user.id),
            eq(schema.transactions.kind, "topup"),
            gte(
              schema.transactions.createdAt,
              new Date(Date.now() - DAY_MS),
            ),
          ),
        );
      const payoutRows = await db
        .select({ id: schema.payouts.id })
        .from(schema.payouts)
        .where(
          and(
            eq(schema.payouts.userId, user.id),
            gte(
              schema.payouts.createdAt,
              new Date(Date.now() - DAY_MS),
            ),
          ),
        );
      return {
        isFounder: isFounderUser(user),
        sessionsCount: sessionRows.length,
        events: eventRows.map((e) => ({
          id: e.id,
          kind: e.kind,
          detail: e.detail,
          createdAt: e.createdAt.toISOString(),
        })),
        limits: {
          giftSpentTodayCoins: await coinsSpentLastDay(ctx, user.id, [
            "gift",
          ]),
          giftDailyCapCoins: GIFT_DAILY_CAP_COINS,
          topupSpentTodayEurCents: topupRows.reduce(
            (sum, r) => sum + (r.eurCents ?? 0),
            0,
          ),
          topupDailyCapEurCents: TOPUP_DAILY_CAP_EUR_CENTS,
          shopConvertedTodayCoins: await coinsSpentLastDay(ctx, user.id, [
            "shop",
          ]),
          shopConvertDailyCapCoins: SHOP_CONVERT_DAILY_CAP_COINS,
          payoutsToday: payoutRows.length,
          payoutDailyMax: PAYOUT_DAILY_MAX,
        },
      };
    },
  }),

  logoutAllSessions: defineAction({
    description:
      "Signs the user out on every other device: deletes all of their sessions except the current one, so a lost phone or a forgotten sign-in somewhere else can no longer open their account. Recorded in the security log.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true), closedCount: z.number() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; closedCount: number }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select({ token: schema.sessions.token })
        .from(schema.sessions)
        .where(eq(schema.sessions.userId, user.id));
      const closedCount = rows.filter((r) => r.token !== args.token).length;
      if (closedCount > 0) {
        await db
          .delete(schema.sessions)
          .where(
            and(
              eq(schema.sessions.userId, user.id),
              ne(schema.sessions.token, args.token),
            ),
          );
        await logSecurityEvent(ctx, {
          userId: user.id,
          userName: user.name,
          kind: "sessions_closed",
          detail: `Odhlásené všetky ostatné zariadenia (${closedCount}) — účet zostal prihlásený len na tomto zariadení.`,
        });
      }
      ctx.invalidateQueries();
      return { ok: true, closedCount };
    },
  }),

  getFraudOverview: defineAction({
    description:
      "Founder only: the fraud-protection overview for the Security section — contacts flagged after being reported by at least 3 different people (with report and reporter counts), accounts whose sign-in is currently locked after failed attempts, totals (reports, failed sign-ins and limit stops in the last 24 hours) and the latest security events across the whole app.",
    request: z.object({ token: tokenField }),
    response: z.object({
      flaggedContacts: z.array(
        z.object({
          contactId: z.number(),
          contactName: z.string(),
          reportCount: z.number(),
          reporterCount: z.number(),
        }),
      ),
      lockedAccounts: z.array(
        z.object({
          email: z.string(),
          failures: z.number(),
          lockedUntil: z.string(),
        }),
      ),
      totals: z.object({
        reports: z.number(),
        failedLogins24h: z.number(),
        limitBlocks24h: z.number(),
        flaggedContacts: z.number(),
      }),
      recentEvents: z.array(
        z.object({
          id: z.number(),
          userName: z.string(),
          kind: z.string(),
          detail: z.string(),
          createdAt: z.string(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireFounder(
        user,
        "Prehľad ochrany proti podvodom a bezpečnosti celej aplikácie vidí len zakladateľ Edie chatt.",
      );
      const db = ctx.db<typeof schema>();
      // Flagged contacts: reported by at least REPORT_FLAG_THRESHOLD
      // different people.
      const reportRows = await db.select().from(schema.reports);
      const byContact = new Map<
        number,
        { contactName: string; reports: number; reporters: Set<number> }
      >();
      for (const r of reportRows) {
        const entry = byContact.get(r.contactId) ?? {
          contactName: r.contactName,
          reports: 0,
          reporters: new Set<number>(),
        };
        entry.reports += 1;
        entry.reporters.add(r.reporterUserId);
        byContact.set(r.contactId, entry);
      }
      const flaggedContacts = [...byContact.entries()]
        .filter(([, v]) => v.reporters.size >= REPORT_FLAG_THRESHOLD)
        .map(([contactId, v]) => ({
          contactId,
          contactName: v.contactName,
          reportCount: v.reports,
          reporterCount: v.reporters.size,
        }))
        .sort((a, b) => b.reporterCount - a.reporterCount);
      // Currently locked accounts: enough fresh failures that the
      // lock is still running.
      const since = new Date(Date.now() - LOGIN_WINDOW_MS);
      const failRows = await db
        .select()
        .from(schema.loginAttempts)
        .where(
          and(
            eq(schema.loginAttempts.success, false),
            gte(schema.loginAttempts.createdAt, since),
          ),
        );
      const byEmail = new Map<string, { count: number; lastAt: number }>();
      for (const r of failRows) {
        const entry = byEmail.get(r.email) ?? { count: 0, lastAt: 0 };
        entry.count += 1;
        entry.lastAt = Math.max(entry.lastAt, r.createdAt.getTime());
        byEmail.set(r.email, entry);
      }
      const lockedAccounts = [...byEmail.entries()]
        .filter(
          ([, v]) =>
            v.count >= LOGIN_MAX_FAILURES &&
            v.lastAt + LOGIN_LOCK_MS > Date.now(),
        )
        .map(([email, v]) => ({
          email,
          failures: v.count,
          lockedUntil: new Date(v.lastAt + LOGIN_LOCK_MS).toISOString(),
        }));
      const dayAgo = new Date(Date.now() - DAY_MS);
      const failedLogins24h = (
        await db
          .select({ id: schema.loginAttempts.id })
          .from(schema.loginAttempts)
          .where(
            and(
              eq(schema.loginAttempts.success, false),
              gte(schema.loginAttempts.createdAt, dayAgo),
            ),
          )
      ).length;
      const limitBlocks24h = (
        await db
          .select({ id: schema.securityEvents.id })
          .from(schema.securityEvents)
          .where(
            and(
              eq(schema.securityEvents.kind, "limit_blocked"),
              gte(schema.securityEvents.createdAt, dayAgo),
            ),
          )
      ).length;
      const eventRows = await db
        .select()
        .from(schema.securityEvents)
        .orderBy(desc(schema.securityEvents.id))
        .limit(30);
      return {
        flaggedContacts,
        lockedAccounts,
        totals: {
          reports: reportRows.length,
          failedLogins24h,
          limitBlocks24h,
          flaggedContacts: flaggedContacts.length,
        },
        recentEvents: eventRows.map((e) => ({
          id: e.id,
          userName: e.userName,
          kind: e.kind,
          detail: e.detail,
          createdAt: e.createdAt.toISOString(),
        })),
      };
    },
  }),

  // -------------------------------------------------------------------------
  // Virtuálny bankomat (virtual ATM)
  // -------------------------------------------------------------------------

  getAtmSetup: defineAction({
    description:
      "Reports whether the signed-in user has finished setting up their virtual ATM: whether they have voluntarily consented to the ATM terms (terms section 18 — using the ATM is every registered user's own free decision), whether their real bank account (holder name, IBAN, bank) is saved and whether they have created their own 4-digit ATM PIN. Right after registration the app shows the full-screen ATM, which first asks for the voluntary consent, then for the bank account and then for the PIN creation; this action tells it which steps are still missing, and whether the ATM card is currently blocked after 3 wrong PIN entries (then the app shows the IBAN + selfie unblock verification instead of the PIN screen).",
    request: z.object({ token: tokenField }),
    response: z.object({
      bankSaved: z.boolean(),
      pinSet: z.boolean(),
      consented: z.boolean(),
      cardBlocked: z.boolean(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const bankRows = await db
        .select({ userId: schema.bankDetails.userId })
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const atm = await getAtmRow(ctx, user.id);
      const consented = await hasAtmConsent(ctx, user.id);
      return {
        bankSaved: bankRows.length > 0,
        pinSet: atm != null,
        consented,
        cardBlocked: atm?.cardBlocked === 1,
      };
    },
  }),

  acceptAtmTerms: defineAction({
    description:
      "Records the signed-in user's voluntary consent to use the virtual ATM Ediechatt and to all of its terms of use (terms section 18, including the founder's reserved ownership right — nobody may copy, imitate or otherwise use the virtual ATM Ediechatt without the founder's consent). Using the ATM is every registered user's own free decision: the consent screen offers using it or not using it, and only an express agreement lands here. Without this consent the server refuses every ATM operation. Adults only (18+), like every money function.",
    request: z.object({ token: tokenField }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const db = ctx.db<typeof schema>();
      const existing = await hasAtmConsent(ctx, user.id);
      if (!existing) {
        await db.insert(schema.atmConsents).values({
          userId: user.id,
          termsVersion: TERMS_VERSION,
        });
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createAtmPin: defineAction({
    description:
      "Creates the signed-in user's own 4-digit PIN for the virtual ATM. The user picks the PIN themselves; the server stores only a PBKDF2 hash of it with a per-user salt, never the PIN itself. A PIN can be created only once — the action refuses when one already exists. Adults only (18+), like every money function.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      const existing = await getAtmRow(ctx, user.id);
      if (existing) {
        throw new Error(
          "PIN kód bankomatu už máš vytvorený. Zadaj ho na obrazovke bankomatu.",
        );
      }
      const salt = randomHex(16);
      const pinHash = await hashPassword(args.pin, salt);
      const db = ctx.db<typeof schema>();
      await db.insert(schema.atmAccounts).values({
        userId: user.id,
        pinHash,
        pinSalt: salt,
        failedAttempts: 0,
        lockedUntil: null,
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  verifyAtmPin: defineAction({
    description:
      "Checks the 4-digit PIN the user typed into the virtual ATM. On success it returns the current coin balance, so the ATM can open on the balance right away. A wrong PIN is counted server-side; after 3 wrong attempts in a row the ATM blocks the card (protection against guessing the 4-digit code), and it can be unblocked only by verifying the IBAN saved at ATM setup together with a selfie showing the real bank card.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
    }),
    response: z.object({ ok: z.literal(true), balanceCoins: z.number() }),
    async handler(
      ctx,
      args,
    ): Promise<{ ok: true; balanceCoins: number }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const balanceCoins = await getBalance(ctx, user.id);
      return { ok: true, balanceCoins };
    },
  }),

  changeAtmPin: defineAction({
    description:
      "Changes the signed-in user's own 4-digit ATM PIN inside the virtual ATM: the current PIN is verified server-side first (a wrong current PIN counts toward the 3-attempt card block, exactly like a wrong PIN at the machine), then the new PIN replaces it — stored only as a PBKDF2 hash with a fresh salt, never in plain text. Adults only (18+), like every money function.",
    request: z.object({
      token: tokenField,
      currentPin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
      newPin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.currentPin);
      if (args.newPin === args.currentPin) {
        throw new Error(
          "Nový PIN kód je rovnaký ako doterajší. Zvoľ si iný PIN kód.",
        );
      }
      const salt = randomHex(16);
      const pinHash = await hashPassword(args.newPin, salt);
      const db = ctx.db<typeof schema>();
      await db
        .update(schema.atmAccounts)
        .set({ pinHash, pinSalt: salt, failedAttempts: 0 })
        .where(eq(schema.atmAccounts.userId, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "bank_details_changed",
        detail: "PIN kód virtuálneho bankomatu bol zmenený.",
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  unblockAtmCard: defineAction({
    description:
      "Unblocks the signed-in user's ATM card after it was blocked by 3 wrong PIN entries. The owner verifies the IBAN they saved when creating the ATM account and sends a selfie (camera photo) showing their real bank card; the server checks the IBAN against the saved account and checks the photo really shows a person's face together with a physical bank card. Only when both pass does the ATM unblock the account. The selfie is checked and discarded — it is never stored. Failed verifications are counted and pause unblocking after 5 failures. Adults only (18+).",
    request: z.object({
      token: tokenField,
      iban: z.string().trim().min(15).max(42),
      selfie: z.object({
        dataBase64: z.string().min(1).max(3_000_000),
        mimeType: z.string().min(1).max(60),
      }),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      const db = ctx.db<typeof schema>();
      const row = await getAtmRow(ctx, user.id);
      if (!row) {
        throw new Error(
          "Najprv si vytvor PIN kód bankomatu — bankomat sa nastavuje hneď po registrácii, alebo v sekcii Bankomat.",
        );
      }
      if (row.cardBlocked !== 1) {
        throw new Error("Tvoja bankomatová karta nie je zablokovaná.");
      }
      const now = Date.now();
      if (row.unblockLockedUntil && row.unblockLockedUntil.getTime() > now) {
        const minutes = Math.max(
          1,
          Math.ceil((row.unblockLockedUntil.getTime() - now) / 60_000),
        );
        throw new Error(
          `Odblokovanie karty je po opakovanom neúspešnom overení pozastavené. Skús to znova o ${minutes} min.`,
        );
      }
      if (
        args.selfie.mimeType !== "image/jpeg" &&
        args.selfie.mimeType !== "image/png"
      ) {
        throw new Error(
          "Selfie sa nepodarilo prečítať. Odfotografuj sa prosím znova fotoaparátom.",
        );
      }
      // One failed verification (wrong IBAN or a selfie that does not
      // show the person with their real card) counts toward the
      // pause, so neither the IBAN nor the photo check can be probed
      // endlessly.
      const failVerification = async (message: string): Promise<never> => {
        const failures = row.unblockFailedAttempts + 1;
        if (failures >= ATM_MAX_UNBLOCK_FAILURES) {
          await db
            .update(schema.atmAccounts)
            .set({
              unblockFailedAttempts: 0,
              unblockLockedUntil: new Date(now + ATM_UNBLOCK_LOCK_MS),
            })
            .where(eq(schema.atmAccounts.userId, user.id));
          await logSecurityEvent(ctx, {
            userId: user.id,
            userName: user.name,
            kind: "limit_blocked",
            detail:
              "Odblokovanie bankomatovej karty bolo po opakovanom neúspešnom overení IBAN a selfie pozastavené na 60 minút.",
          });
          throw new Error(
            `${message} Odblokovanie karty je teraz z bezpečnostných dôvodov pozastavené na 60 minút.`,
          );
        }
        await db
          .update(schema.atmAccounts)
          .set({ unblockFailedAttempts: failures })
          .where(eq(schema.atmAccounts.userId, user.id));
        throw new Error(message);
      };
      const bankRows = await db
        .select()
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const bank = bankRows[0];
      const normalizeIban = (v: string) =>
        v.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
      if (!bank || normalizeIban(args.iban) !== normalizeIban(bank.iban)) {
        await failVerification(
          "Číslo účtu (IBAN) sa nezhoduje s účtom, ktorý si zadal pri vytvorení účtu v bankomate. Skontroluj ho a skús znova.",
        );
      }
      let check: { faceVisible: boolean; cardVisible: boolean };
      try {
        check = await ctx.inference.complete(
          "Look at this photo, sent to unblock a virtual ATM card. Answer two things only: (1) faceVisible — is a real person's face clearly visible in the photo, as in a selfie? (2) cardVisible — is a real physical bank payment card (a plastic debit or credit card) clearly visible in the photo, held or shown to the camera? A card drawn on screen, a picture of a card on another screen, or a banknote does not count as a physical bank card.",
          {
            schema: z.object({
              faceVisible: z.boolean(),
              cardVisible: z.boolean(),
            }),
            images: [
              {
                dataBase64: args.selfie.dataBase64,
                mimeType: args.selfie.mimeType as "image/jpeg" | "image/png",
                filename: "selfie.jpg",
                caption:
                  "Selfie sent to unblock the ATM card; it should show the person's face and their real bank card.",
              },
            ],
          },
        );
      } catch {
        throw new Error(
          "Overenie selfie sa nepodarilo. Skús to prosím znova o chvíľu.",
        );
      }
      if (!check.faceVisible || !check.cardVisible) {
        await failVerification(
          !check.faceVisible && !check.cardVisible
            ? "Na selfie nevidieť tvoju tvár ani skutočnú bankovú kartu. Odfotografuj sa tak, aby bolo vidieť tvoju tvár aj kartu v ruke."
            : !check.faceVisible
              ? "Na selfie nevidieť tvoju tvár. Odfotografuj sa tak, aby bolo vidieť tvoju tvár aj skutočnú kartu."
              : "Na selfie nevidieť skutočnú bankovú kartu. Drž svoju skutočnú kartu vedľa tváre a odfotografuj sa znova.",
        );
      }
      await db
        .update(schema.atmAccounts)
        .set({
          cardBlocked: 0,
          failedAttempts: 0,
          lockedUntil: null,
          unblockFailedAttempts: 0,
          unblockLockedUntil: null,
        })
        .where(eq(schema.atmAccounts.userId, user.id));
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "bank_details_changed",
        detail:
          "Bankomatová karta bola odblokovaná overením IBAN a selfie so skutočnou kartou.",
      });
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  getAtmAccount: defineAction({
    description:
      "The virtual ATM's account view, PIN-verified: the user's purchased-coin balance and account state, the coin value in EUR and converted into every currency of Edie chatt's in-app table (so the value shows in the currency of the user's country too), the saved bank account (masked IBAN), the coin packs offered under Nákup, the cash-out fees, and the Príjem list — the gifts and coin transfers that landed in the user's ATM — with the all-time received total. A gift lands in the recipient's ATM automatically the moment it is sent (sendGift credits their wallet), so received gifts appear here without any extra step.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
    }),
    response: atmAccountResponse,
    async handler(
      ctx,
      args,
    ): Promise<z.infer<typeof atmAccountResponse>> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const db = ctx.db<typeof schema>();
      const balanceCoins = await getBalance(ctx, user.id);
      // 100 coins = 1 EUR, so the balance in euro cents is the coin
      // count itself; every other currency converts from it at the
      // app's fixed in-app rate (the Obchod table).
      const balanceEurCents = balanceCoins;
      const values = SHOP_CURRENCIES.map((def) => ({
        code: def.code,
        exponent: def.exponent,
        ratePerEur: def.ratePerEur,
        amountMinor: eurCentsToMinor(balanceEurCents, def),
      }));
      const bankRows = await db
        .select()
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const bank = bankRows[0];
      const incomeRows = await db
        .select()
        .from(schema.transactions)
        .where(
          and(
            eq(schema.transactions.userId, user.id),
            inArray(schema.transactions.kind, [
              "gift_received",
              "transfer_received",
            ]),
          ),
        )
        .orderBy(desc(schema.transactions.id));
      const incomeTotalCoins = incomeRows.reduce(
        (sum, r) => sum + r.coinsDelta,
        0,
      );
      return {
        balanceCoins,
        balanceEurCents,
        values,
        bank: bank
          ? {
              holderName: bank.holderName,
              bankName: bank.bankName,
              ibanMasked: maskIban(bank.iban),
              ibanLast4: bank.iban.slice(-4),
            }
          : null,
        packs: PACKS,
        giftPackages: ATM_GIFT_PACKAGES.map((p) => ({ ...p })),
        fees: {
          payoutTransferFeeEurCents: PAYOUT_TRANSFER_FEE_EUR_CENTS,
          payoutSmsFeeEurCents: PAYOUT_SMS_FEE_EUR_CENTS,
          payoutFeeEurCents: PAYOUT_FEE_EUR_CENTS,
          payoutSmsText: PAYOUT_SMS_TEXT,
          minPayoutCoins: MIN_PAYOUT_COINS,
          receiptFeeEurCents: ATM_RECEIPT_FEE_EUR_CENTS,
          receiptFeeCoins: ATM_RECEIPT_FEE_COINS,
          statementFeeCoins: ATM_STATEMENT_FEE_COINS,
        },
        income: incomeRows.slice(0, 30).map((r) => ({
          id: r.id,
          kind:
            r.kind === "transfer_received"
              ? ("transfer_received" as const)
              : ("gift_received" as const),
          label: r.label,
          coinsDelta: r.coinsDelta,
          createdAt: r.createdAt.toISOString(),
        })),
        incomeTotalCoins,
      };
    },
  }),

  atmBuyCoins: defineAction({
    description:
      "Nákup inside the virtual ATM, PIN-verified: buys a coin pack with the chosen payment method — the same packs, prices, daily anti-fraud cap and simulated in-app payment as buying coins in the gift gallery (no real payment gateway is connected, terms section 5) — and credits the coins to the user's ATM balance. The machine then issues a real paper statement (výpis) from its cash-withdrawal slot and sends the same statement as a message into the user's private Ediechatt Bankomat chat, where it can be downloaded/saved or deleted; at every transaction the ATM automatically deducts 10 coins (0.10 EUR) for the founder, credited to his company account from the balance and credited to the founder's company account.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
      packId: z.string().min(1),
      paymentMethod: z.enum([
        "card",
        "transfer",
        "paypal",
        "apple_pay",
        "google_pay",
      ]),
    }),
    response: z.object({
      balanceCoins: z.number(),
      receipt: atmReceiptShape,
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const result = await doBuyCoins(
        ctx,
        user,
        args.packId,
        args.paymentMethod,
      );
      ctx.invalidateQueries();
      return result;
    },
  }),

  atmRequestPayout: defineAction({
    description:
      "Výber inside the virtual ATM, PIN-verified: converts the user's coins into money and records the transfer to their saved bank account — the same conversion, minimum, cooldown and daily limits as a cash-out from the gift gallery. The ATM automatically charges a 1.58 EUR fee for the transfer and 0.49 EUR for the SMS notification \"Ediechatt: váš prevod prebehol úspešne na váš účet.\" that follows after the transfer completes; crediting the account can take several working days and a transfer within 5 minutes or on the same day is never promised (terms section 8); both fees are credited to the founder's company account (the owner revenue ledger) at once. The machine then issues a real paper statement (výpis) from its cash-withdrawal slot and sends the same statement as a message into the user's private Ediechatt Bankomat chat, where it can be downloaded/saved or deleted; at every transaction the ATM automatically deducts 10 coins (0.10 EUR) for the founder, credited to his company account from the remaining balance and credited to the founder's company account. The transfer is a simulated in-app record in the trial operation (terms section 5): no real bank transfer is made and the SMS is shown in-app only.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
      coins: z.number().int().positive().max(10000000),
    }),
    response: z.object({
      payoutId: z.number(),
      eurCents: z.number(),
      balanceCoins: z.number(),
      receipt: atmReceiptShape,
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const result = await doRequestPayout(ctx, user, args.coins);
      ctx.invalidateQueries();
      return result;
    },
  }),

  atmTransferCoins: defineAction({
    description:
      "Prevod inside the virtual ATM, PIN-verified: sends coins to another person's ATM account ONLY as a darčekový balíček — one of six beautifully wrapped little boxes (č. 1: 2 000 coins for 3 000, č. 2: 5 000 for 6 500, č. 3: 10 000 for 12 500, č. 4: 20 000 for 25 000, č. 5: 50 000 for 60 000, č. 6: 100 000 for 120 000). There is no free-amount transfer. The sender pays the box's price from their ATM balance, the recipient — the registered user their chosen contact stands for — is credited the box's contents into their ATM at the same moment and sees it under Príjem, and the difference between price and contents is credited to the founder's company account (the owner revenue ledger). Recorded in both users' histories. The machine then issues a real paper statement (výpis) from its cash-withdrawal slot and sends the same statement as a message into the sender's private Ediechatt Bankomat chat, where it can be downloaded/saved or deleted; at every transaction the ATM automatically deducts 10 coins (0.10 EUR) for the founder on top of the box's price. Fails when the package does not exist, when the contact is not a registered user, when the sender blocked the contact, or when the balance does not cover the price plus the 10-coin transaction fee.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
      contactId: z.number().int().positive(),
      packageId: z.string().min(1).max(40),
    }),
    response: z.object({
      balanceCoins: z.number(),
      receipt: atmReceiptShape,
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const pack = ATM_GIFT_PACKAGES.find((p) => p.id === args.packageId);
      if (!pack) {
        throw new Error(
          "Taký darčekový balíček neexistuje. Mince sa do bankomatu iného človeka posielajú len v balíčkoch č. 1 až 6.",
        );
      }
      const contact = await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
      await requireNotBlockedByRecipient(ctx, user, contact);
      const recipient = await findUserForContact(ctx, contact, user.id);
      if (!recipient) {
        throw new Error(
          "Tomuto kontaktu sa balíček poslať nedá — nie je registrovaný v Edie chatt. Balíčky fungujú len medzi registrovanými používateľmi.",
        );
      }
      const db = ctx.db<typeof schema>();
      // The balance must cover the box's price AND the 0.10 EUR
      // fee for the printed statement issued after it.
      const balanceBefore = await getBalance(ctx, user.id);
      if (balanceBefore < pack.priceCoins + ATM_RECEIPT_FEE_COINS) {
        throw new Error(
          `Nedostatok mincí: darčekový balíček č. ${pack.number} stojí ${pack.priceCoins.toLocaleString("sk-SK")} mincí a poplatok za výpis je ${ATM_RECEIPT_FEE_COINS} mincí (${eurLabel(ATM_RECEIPT_FEE_EUR_CENTS)}), spolu ${(pack.priceCoins + ATM_RECEIPT_FEE_COINS).toLocaleString("sk-SK")}, v bankomate máš ${balanceBefore.toLocaleString("sk-SK")}.`,
        );
      }
      const debitedBalance = await debitBalance(ctx, user.id, pack.priceCoins);
      if (debitedBalance == null) {
        throw new Error(
          "Zostatok bankomatu sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      // The recipient is credited the box's contents into their
      // ATM at once; the difference between price and contents
      // goes to the founder's company account.
      await creditBalance(ctx, recipient.id, pack.coins);
      const founderCoins = pack.priceCoins - pack.coins;
      await db.batch([
        db.insert(schema.transactions).values({
          userId: user.id,
          kind: "transfer",
          label: `Darčekový balíček č. ${pack.number} pre používateľa ${recipient.name}`,
          coinsDelta: -pack.priceCoins,
          eurCents: null,
        }),
        db.insert(schema.transactions).values({
          userId: recipient.id,
          kind: "transfer_received",
          label: `Darčekový balíček č. ${pack.number} od používateľa ${user.name}`,
          coinsDelta: pack.coins,
          eurCents: null,
        }),
        db.insert(schema.commissions).values({
          giftId: pack.id,
          giftName: `Darčekový balíček č. ${pack.number}`,
          buyerUserId: user.id,
          buyerName: user.name,
          contactId: contact.id,
          contactName: contact.name,
          buyerFeeEurCents: founderCoins,
          recipientFeeEurCents: 0,
          totalEurCents: founderCoins,
          coinsCharged: pack.priceCoins,
        }),
      ]);
      const issued = await issueAtmReceipt(ctx, user, {
        kind: "transfer",
        title: `Darčekový balíček č. ${pack.number}`,
        detail: [
          `Príjemca: ${recipient.name}`,
          `Balíček č. ${pack.number} obsahuje: ${pack.coins.toLocaleString("sk-SK")} mincí`,
          `Cena balíčka: ${pack.priceCoins.toLocaleString("sk-SK")} mincí (${eurLabel(pack.priceCoins)})`,
          `Príjemcovi pripísané do bankomatu: ${pack.coins.toLocaleString("sk-SK")} mincí`,
        ].join("\n"),
        coinsDelta: -pack.priceCoins,
        eurCents: pack.priceCoins,
      });
      ctx.invalidateQueries();
      return issued;
    },
  }),

  atmRequestStatement: defineAction({
    description:
      "Výpis účtu inside the virtual ATM, PIN-verified: at the person's own voluntary request the machine prints an account statement (stav účtu and the latest transactions) as paper from its cash-withdrawal slot and sends the same statement as a message into the user's private Ediechatt Bankomat chat, where it can be downloaded/saved or deleted. The printed statement costs 100 virtual coins, deducted from the balance and credited to the founder's company account at once. Checking the balance on screen (Zostatok) stays free — only the printed statement is paid. Fails when the balance does not cover the 100 coins.",
    request: z.object({
      token: tokenField,
      pin: z
        .string()
        .regex(/^\d{4}$/, "PIN kód musí mať presne 4 číslice."),
    }),
    response: z.object({
      ok: z.literal(true),
      balanceCoins: z.number(),
      receipt: atmReceiptShape,
    }),
    async handler(
      ctx,
      args,
    ): Promise<{
      ok: true;
      balanceCoins: number;
      receipt: z.infer<typeof atmReceiptShape>;
    }> {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      await requireAtmConsent(ctx, user);
      await requireAtmPin(ctx, user, args.pin);
      const db = ctx.db<typeof schema>();
      const balanceBefore = await getBalance(ctx, user.id);
      const bankRows = await db
        .select()
        .from(schema.bankDetails)
        .where(eq(schema.bankDetails.userId, user.id));
      const bank = bankRows[0];
      const recent = await db
        .select()
        .from(schema.transactions)
        .where(eq(schema.transactions.userId, user.id))
        .orderBy(desc(schema.transactions.id))
        .limit(5);
      const detail = [
        `Stav účtu: ${balanceBefore.toLocaleString("sk-SK")} mincí (${eurLabel(balanceBefore)})`,
        ...(bank ? [`Účet: ${maskIban(bank.iban)}`] : []),
        ...recent.map(
          (r) =>
            `${r.createdAt.toLocaleDateString("sk-SK")} ${r.label}: ${r.coinsDelta > 0 ? "+" : ""}${r.coinsDelta.toLocaleString("sk-SK")} mincí`,
        ),
      ].join("\n");
      const issued = await issueAtmReceipt(ctx, user, {
        kind: "statement",
        title: "Výpis účtu",
        detail,
        coinsDelta: 0,
        eurCents: null,
        feeCoins: ATM_STATEMENT_FEE_COINS,
      });
      ctx.invalidateQueries();
      return {
        ok: true,
        balanceCoins: issued.balanceCoins,
        receipt: issued.receipt,
      };
    },
  }),

  listAtmReceipts: defineAction({
    description:
      "Lists the signed-in user's own printed ATM statements (výpisy) — the messages in their private Ediechatt Bankomat chat — oldest first, capped at the latest 200. Every completed ATM transaction (coin purchase, withdrawal, coin transfer) issues one statement; receipts are strictly per-user and nobody else can read them.",
    request: z.object({
      token: tokenField,
      limit: z.number().int().positive().max(200).default(200),
    }),
    response: z.object({ receipts: z.array(atmReceiptShape) }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.atmReceipts)
        .where(eq(schema.atmReceipts.userId, user.id))
        .orderBy(desc(schema.atmReceipts.id))
        .limit(args.limit);
      rows.reverse();
      return { receipts: rows.map(publicAtmReceipt) };
    },
  }),

  deleteAtmReceipt: defineAction({
    description:
      "Deletes one of the signed-in user's own ATM statements (výpis) from their private Ediechatt Bankomat chat. Only the owner of the statement can delete it; the transaction and fee records in the history stay untouched.",
    request: z.object({
      token: tokenField,
      receiptId: z.number().int().positive(),
    }),
    response: z.object({ ok: z.literal(true) }),
    async handler(ctx, args): Promise<{ ok: true }> {
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const deleted = await db
        .delete(schema.atmReceipts)
        .where(
          and(
            eq(schema.atmReceipts.id, args.receiptId),
            eq(schema.atmReceipts.userId, user.id),
          ),
        )
        .returning({ id: schema.atmReceipts.id });
      if (deleted.length === 0) {
        throw new Error("Výpis sa nenašiel.");
      }
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;

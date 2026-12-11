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
import { and, desc, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";
import * as schema from "./schema";

// ---------------------------------------------------------------------------
// Shop catalog
// ---------------------------------------------------------------------------

export interface GiftDef {
  id: string;
  name: string;
  icon: string;
  // What the buyer pays, in coins (100 coins = 1 EUR, so the coin price
  // numerically equals the price in euro cents). Non-banknote gifts
  // cost the owner's uniform price of 25 EUR (2 500 coins). A BANKNOTE
  // gift costs exactly its face value: the number on the note IS the
  // price (a 30 EUR note costs 30 EUR = 3 000 coins), and the
  // recipient is credited that value in coins minus the founder's
  // flat 3.50 EUR share, taken from EVERY gift (no percentages).
  coins: number;
  // Face value in euro cents for banknote gifts; null for classic gifts.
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
// Every OTHER gift in the gallery — classic gifts, the luxury
// series, the video gift and the sender's own photo/video gifts —
// keeps the uniform price of 25 EUR (2 500 coins) with nothing added
// on top; the same flat 3.50 EUR founder share is taken out of it,
// so their recipient is credited 2 150 coins.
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

// The luxury series: 30 gifts presented as the gallery's luxury
// selection, in three luxury windows of ten, five in a row (ids
// prefixed "lux-", in this order: jewellery & gold, luxury
// experiences, prestige). Like every other gift in the gallery they
// cost the uniform 25 EUR (2 500 coins) with nothing added on top;
// the recipient is credited the price minus the founder's flat
// 3.50 EUR share (2 150 coins) when the gift lands.
const LUXURY_GIFTS: GiftDef[] = [
  { id: "lux-nahrdelnik", name: "Diamantový náhrdelník", icon: "gem", coins: 2500, eurCents: null, color: "#0B7285", bg: "#D9F2F5" },
  { id: "lux-hodinky", name: "Zlaté hodinky", icon: "watch", coins: 2500, eurCents: null, color: "#96700A", bg: "#FBF3D3" },
  { id: "lux-koruna", name: "Kráľovská koruna", icon: "crown", coins: 2500, eurCents: null, color: "#D99400", bg: "#FCF0D3" },
  { id: "lux-prsten", name: "Diamantový prsteň", icon: "diamond", coins: 2500, eurCents: null, color: "#1971C2", bg: "#E3F0FC" },
  { id: "lux-tehla", name: "Zlatá tehla", icon: "coins", coins: 2500, eurCents: null, color: "#B8860B", bg: "#FBF3D3" },
  { id: "lux-perly", name: "Perlový náhrdelník", icon: "sparkles", coins: 2500, eurCents: null, color: "#862E9C", bg: "#F3E5F9" },
  { id: "lux-smaragd", name: "Smaragd", icon: "gem", coins: 2500, eurCents: null, color: "#2B8A3E", bg: "#E2F2E5" },
  { id: "lux-rubin", name: "Rubín", icon: "gem", coins: 2500, eurCents: null, color: "#C2255C", bg: "#FDEBF3" },
  { id: "lux-zafir", name: "Zafír", icon: "gem", coins: 2500, eurCents: null, color: "#3B5BDB", bg: "#E7EBFB" },
  { id: "lux-nausnice", name: "Diamantové náušnice", icon: "sparkles", coins: 2500, eurCents: null, color: "#D6336C", bg: "#FDE7F3" },
  { id: "lux-auto", name: "Športové auto", icon: "car", coins: 2500, eurCents: null, color: "#E8590C", bg: "#FDEBDD" },
  { id: "lux-jachta", name: "Luxusná jachta", icon: "sailboat", coins: 2500, eurCents: null, color: "#0B7285", bg: "#D9F2F5" },
  { id: "lux-lietadlo", name: "Súkromné lietadlo", icon: "plane", coins: 2500, eurCents: null, color: "#5F3DC4", bg: "#ECE7FB" },
  { id: "lux-vrtulnik", name: "Vrtuľník", icon: "helicopter", coins: 2500, eurCents: null, color: "#5C636A", bg: "#EEF1F3" },
  { id: "lux-vila", name: "Luxusná vila", icon: "home", coins: 2500, eurCents: null, color: "#2B8A3E", bg: "#E2F2E5" },
  { id: "lux-zamok", name: "Zámok", icon: "castle", coins: 2500, eurCents: null, color: "#7B4B2A", bg: "#F5EADF" },
  { id: "lux-raketa", name: "Let raketou", icon: "rocket", coins: 2500, eurCents: null, color: "#C2255C", bg: "#FDEBF3" },
  { id: "lux-cesta", name: "Cesta okolo sveta", icon: "globe", coins: 2500, eurCents: null, color: "#1971C2", bg: "#E3F0FC" },
  { id: "lux-fotoaparat", name: "Luxusný fotoaparát", icon: "camera", coins: 2500, eurCents: null, color: "#5C636A", bg: "#EEF1F3" },
  { id: "lux-gitara", name: "Zlatá gitara", icon: "guitar", coins: 2500, eurCents: null, color: "#D99400", bg: "#FCF0D3" },
  { id: "lux-trofej", name: "Zlatá trofej", icon: "trophy", coins: 2500, eurCents: null, color: "#B8860B", bg: "#FBF3D3" },
  { id: "lux-kluc", name: "Zlatý kľúč", icon: "key", coins: 2500, eurCents: null, color: "#96700A", bg: "#FBF3D3" },
  { id: "lux-kufrik", name: "Kufrík plný zlata", icon: "briefcase", coins: 2500, eurCents: null, color: "#8A5A2B", bg: "#F7EBDD" },
  { id: "lux-okuliare", name: "Diamantové okuliare", icon: "glasses", coins: 2500, eurCents: null, color: "#0B7285", bg: "#D9F2F5" },
  { id: "lux-oblek", name: "Luxusný oblek", icon: "shirt", coins: 2500, eurCents: null, color: "#3B5BDB", bg: "#E7EBFB" },
  { id: "lux-sampanske", name: "Vzácne šampanské", icon: "wine", coins: 2500, eurCents: null, color: "#862E9C", bg: "#F3E5F9" },
  { id: "lux-hviezda-slavy", name: "Hviezda slávy", icon: "star", coins: 2500, eurCents: null, color: "#E8A100", bg: "#FDF3D7" },
  { id: "lux-ostrov", name: "Súkromný ostrov", icon: "sun", coins: 2500, eurCents: null, color: "#E8590C", bg: "#FDEBDD" },
  { id: "lux-sluchadla", name: "Zlaté slúchadlá", icon: "headphones", coins: 2500, eurCents: null, color: "#5F3DC4", bg: "#ECE7FB" },
  { id: "lux-kytica", name: "Zlatá kytica", icon: "flower", coins: 2500, eurCents: null, color: "#D6336C", bg: "#FDEBF1" },
];

const GIFTS: GiftDef[] = [
  ...BANKNOTES,
  // Video gift the owner sent to be added to the gift gallery: an
  // animated clip of two dancing mice. Like every gift it costs the
  // uniform 25 EUR (2 500 coins) with nothing added on top. The
  // client renders the actual video for this id (see GIFT_VIDEOS in
  // lib.tsx).
  { id: "tancujuce-mysky", name: "Tancujúce myšky", icon: "video", coins: 2500, eurCents: null, color: "#D6336C", bg: "#FDE7F3" },
  // Demo gift from a picture the owner sent to try out: a golden
  // piano / organ with sheet music and golden notes. Like every gift
  // it costs the uniform 25 EUR (2 500 coins) with nothing added on
  // top, and the founder's flat 3.50 EUR share comes out of the price
  // as for every other gift. The client renders the actual picture
  // for this id (see GIFT_IMAGES in lib.tsx).
  { id: "zlaty-klavir", name: "Zlatý klavír", icon: "music", coins: 2500, eurCents: null, color: "#B8860B", bg: "#FBF3D3" },
  ...LUXURY_GIFTS,
  { id: "srdce", name: "Srdce", icon: "heart", coins: 2500, eurCents: null, color: "#E0245E", bg: "#FDE7F0" },
  { id: "ruza", name: "Ruža", icon: "flower", coins: 2500, eurCents: null, color: "#D6336C", bg: "#FDEBF1" },
  { id: "kava", name: "Káva", icon: "coffee", coins: 2500, eurCents: null, color: "#8A5A2B", bg: "#F7EBDD" },
  { id: "ceresne", name: "Čerešne", icon: "cherry", coins: 2500, eurCents: null, color: "#C2255C", bg: "#FDEBF3" },
  { id: "cokolada", name: "Čokoláda", icon: "candy", coins: 2500, eurCents: null, color: "#7B4B2A", bg: "#F5EADF" },
  { id: "piesen", name: "Pieseň", icon: "music", coins: 2500, eurCents: null, color: "#5F3DC4", bg: "#ECE7FB" },
  { id: "hviezda", name: "Hviezda", icon: "star", coins: 2500, eurCents: null, color: "#E8A100", bg: "#FDF3D7" },
  { id: "torta", name: "Torta", icon: "cake", coins: 2500, eurCents: null, color: "#E8590C", bg: "#FDEBDD" },
  { id: "darcek", name: "Darček", icon: "gift", coins: 2500, eurCents: null, color: "#1971C2", bg: "#E3F0FC" },
  { id: "vino", name: "Víno", icon: "wine", coins: 2500, eurCents: null, color: "#862E9C", bg: "#F3E5F9" },
  { id: "koruna", name: "Koruna", icon: "crown", coins: 2500, eurCents: null, color: "#D99400", bg: "#FCF0D3" },
  { id: "diamant", name: "Diamant", icon: "gem", coins: 2500, eurCents: null, color: "#0B7285", bg: "#D9F2F5" },
];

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
// - BANKNOTE gifts cost exactly their face value: the buyer pays
//   the amount printed on the note (in coins), so a banknote's
//   recipient is credited the face value minus 3.50 EUR in coins.
// - Every OTHER gift — classic gifts, the luxury series, the
//   "Tancujúce myšky" video gift and the sender's own photo/video
//   gifts — costs the uniform price of 25 EUR (2 500 coins), so
//   their recipient is credited 2 150 coins. (The ledger also
//   carries the founder's agreed share of partner-company sales
//   in the Obchod section.)
// - Cashing out (converting coins to money sent to a bank account) is
//   paid by the person cashing out: a 1.50 EUR transfer fee plus a
//   0.49 EUR SMS notification ("Váš prevod bol odoslaný.") — 1.99 EUR
//   in total, deducted from the payout (see requestPayout). These
//   cash-out fees are unchanged by the gift pricing.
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

// Own-media gifts (the gift gallery's empty slots): the sender picks
// a photo or a video from their own gallery and sends it as a gift.
// They follow the same uniform pricing as every other gift: 25 EUR
// (2 500 coins) each, photo or video alike, and the recipient is
// credited the price minus the founder's flat 3.50 EUR share
// (2 150 coins) the same way. A video gift plays for
// at most 5 seconds — a longer video is cut off at 5 s when it is
// played in the chat.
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

// Cash-out fees, in euro cents.
const PAYOUT_TRANSFER_FEE_EUR_CENTS = 150;
const PAYOUT_SMS_FEE_EUR_CENTS = 49;
const PAYOUT_FEE_EUR_CENTS =
  PAYOUT_TRANSFER_FEE_EUR_CENTS + PAYOUT_SMS_FEE_EUR_CENTS;
const PAYOUT_SMS_TEXT = "Váš prevod bol odoslaný.";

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

// Cash-out: minimum payout and the promised transfer time.
const MIN_PAYOUT_COINS = 500;
const PAYOUT_ETA_MS = 5 * 60 * 1000;

const SESSION_DAYS = 30;

// ---------------------------------------------------------------------------
// 18+ terms (global, adults-only app)
// ---------------------------------------------------------------------------
//
// Edie chatt is an adults-only service: the whole app — chats, video
// calls, rooms, the paid gift gallery, coin purchases and cash-out
// payouts — is for people who have turned 18, in line with Slovak and
// EU law (full legal capacity at 18 under the Civil Code; paid
// functions and payouts additionally fall under consumer-protection
// and payment-services rules, and the date of birth is processed only
// to verify age, under GDPR Art. 6(1)(b) and (c)). The current terms
// version; when it changes, everyone must accept the new version
// through the age gate again.
const TERMS_VERSION = "18plus-v11-2026-12-10";
const TERMS_EFFECTIVE_LABEL = "10. decembra 2026";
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
// (Anton Schmid, ediechatt@gmail.com). Only the founder manages the
// Obchod section's partner companies and their products, because he
// is the one who closes the deals with the companies.
function isFounderUser(user: UserRow): boolean {
  return (
    foldName(user.name) === "anton schmid" ||
    user.email.trim().toLowerCase() === "ediechatt@gmail.com"
  );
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
const TOPUP_DAILY_CAP_EUR_CENTS = 50_000; // 500 € of coin packs per day
const GIFT_DAILY_CAP_COINS = 100_000; // 1 000 € of gifts per day
const SHOP_CONVERT_DAILY_CAP_COINS = 100_000; // 1 000 € converted per day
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
    "gift" | "gift_received" | "topup" | "payout" | "hotel" | "shop"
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

// ---------------------------------------------------------------------------
// Real 1:1 call signaling helpers
// ---------------------------------------------------------------------------

// How long a call rings before it counts as missed.
const RING_TIMEOUT_MS = 60_000;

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

// ---------------------------------------------------------------------------
// Connection request helpers
// ---------------------------------------------------------------------------

// How the signed-in user stands with another registered user:
// - "friends": a request between them was accepted (or a shared contact
//   for that person already exists) — they can chat, call and gift.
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
          ? { relation: "request_sent", requestId: null }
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
// An existing contact always counts as "friends" — pairs who were
// added before requests existed keep working untouched.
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
  return users.map((u) => {
    const contactId = contactIdByName.get(foldName(u.name)) ?? null;
    const rel = relations.get(u.id);
    const relation: Relation =
      rel?.relation === "friends" || contactId != null
        ? "friends"
        : (rel?.relation ?? "none");
    return {
      id: u.id,
      name: u.name,
      color: u.color,
      photoUrl: photos.get(u.id) ?? null,
      contactId,
      relation,
      requestId:
        relation === "request_received" ? (rel?.requestId ?? null) : null,
    };
  });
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

function requireCallParty(session: CallSessionRow, userId: number): void {
  if (session.callerUserId !== userId && session.calleeUserId !== userId) {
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

function newInviteCode(): string {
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
// Shared shapes
// ---------------------------------------------------------------------------

const tokenField = z.string().min(1).max(200);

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
  contactId: z.number().nullable(),
  relation: z.enum([
    "none",
    "request_sent",
    "request_received",
    "friends",
  ]),
  requestId: z.number().nullable(),
});

// A pending connection request waiting for the signed-in user's answer.
const friendRequestShape = z.object({
  id: z.number(),
  requesterUserId: z.number(),
  requesterName: z.string(),
  requesterColor: z.string(),
  requesterPhotoUrl: z.string().nullable(),
  createdAt: z.string(),
});

const messageShape = z.object({
  id: z.number(),
  sender: z.enum(["me", "contact"]),
  senderUserId: z.number().nullable(),
  senderName: z.string().nullable(),
  kind: z.enum(["text", "gift"]),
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
  kind: z.enum(["text", "gift"]),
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
});

const hotelMessageShape = z.object({
  id: z.number(),
  senderUserId: z.number().nullable(),
  senderName: z.string().nullable(),
  kind: z.enum(["text", "gift"]),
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
      await db
        .delete(schema.sessions)
        .where(eq(schema.sessions.token, args.token));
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

  listContacts: defineAction({
    description:
      "Lists all contacts with the latest message preview in each conversation, most recently active first.",
    request: z.object({ token: tokenField }),
    response: z.object({ contacts: z.array(contactShape) }),
    async handler(ctx, args) {
      const me = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const contacts = await db.select().from(schema.contacts);
      const myBlocks = await db
        .select()
        .from(schema.blocks)
        .where(eq(schema.blocks.userId, me.id));
      const blockedIds = new Set(myBlocks.map((b) => b.contactId));
      const allUsers = await db.select().from(schema.users);
      const photosByName = await photoUrlsByName(ctx, allUsers);
      const result: z.infer<typeof contactShape>[] = [];
      for (const c of contacts) {
        // The preview is the newest message of the whole pair
        // conversation (see conversationContactIds), so a reply the
        // other person wrote under my contact also shows here.
        const contactIds = await conversationContactIds(ctx, me, c);
        const msgs = await db
          .select()
          .from(schema.messages)
          .where(inArray(schema.messages.contactId, contactIds))
          .orderBy(desc(schema.messages.id))
          .limit(1);
        const last = msgs[0];
        result.push({
          id: c.id,
          name: c.name,
          color: c.color,
          photoUrl: photosByName.get(foldName(c.name)) ?? null,
          lastMessage: last
            ? last.kind === "gift"
              ? `Darček: ${last.giftName ?? ""}`
              : last.body
            : null,
          lastMessageAt: last ? last.createdAt.toISOString() : null,
          blocked: blockedIds.has(c.id),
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
      return { people: await peopleWithRelations(ctx, me, matched) };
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
      return { people: await peopleWithRelations(ctx, me, others) };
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
      // Already connected — make sure both sides have the contact
      // standing for the other person and say so.
      const existingContact = await findContactForUser(ctx, target);
      if (between.some((r) => r.status === "accepted") || existingContact) {
        const contact =
          existingContact ?? (await findOrCreateContactForUser(ctx, target));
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
        await findOrCreateContactForUser(ctx, me);
        ctx.invalidateQueries();
        return { status: "friends", contactId: contact.id };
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
      const photos = await photoUrlsByUserId(ctx, allUsers);
      return {
        requests: rows.map((r) => ({
          id: r.id,
          requesterUserId: r.requesterUserId,
          requesterName: r.requesterName,
          requesterColor: colorById.get(r.requesterUserId) ?? "blue",
          requesterPhotoUrl: photos.get(r.requesterUserId) ?? null,
          createdAt: r.createdAt.toISOString(),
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
          await findOrCreateContactForUser(ctx, me);
        }
      }
      ctx.invalidateQueries();
      return { ok: true, contact };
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
      const dupe = existing.find((c) => foldName(c.name) === key);
      if (dupe) {
        const dupeUser = (await db.select().from(schema.users)).find(
          (u) => foldName(u.name) === key,
        );
        return {
          contact: {
            id: dupe.id,
            name: dupe.name,
            color: dupe.color,
            photoUrl: dupeUser
              ? await photoUrlForKey(ctx, dupeUser.photoBlobKey)
              : null,
          },
        };
      }
      // A registered person joins through a request they accept, not by
      // being added directly — otherwise anyone could open a chat with
      // anybody without them agreeing.
      const allUsers = await db.select().from(schema.users);
      const registered = allUsers.find(
        (u) => u.id !== me.id && foldName(u.name) === key,
      );
      if (registered) {
        throw new Error(
          `${registered.name} je v Edie chatt — pošli mu žiadosť tlačidlom „Poslať žiadosť" a keď ju prijme, môžete si písať, volať a posielať darčeky.`,
        );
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
      await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      await requireContact(ctx, args.contactId);
      await db
        .delete(schema.messages)
        .where(eq(schema.messages.contactId, args.contactId));
      await db
        .delete(schema.calls)
        .where(eq(schema.calls.contactId, args.contactId));
      await db
        .delete(schema.blocks)
        .where(eq(schema.blocks.contactId, args.contactId));
      await db
        .delete(schema.contacts)
        .where(eq(schema.contacts.id, args.contactId));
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
      "Lists the messages of one conversation, oldest first, capped at the latest 200.",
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
      // Merge the pair's two threads (see conversationContactIds):
      // my messages to this person sit under their contact, their
      // replies to me under mine — both belong to one conversation.
      const contactIds = await conversationContactIds(ctx, me, contact);
      const rows = await db
        .select()
        .from(schema.messages)
        .where(inArray(schema.messages.contactId, contactIds))
        .orderBy(desc(schema.messages.id))
        .limit(args.limit);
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
      await requireContact(ctx, args.contactId);
      await requireNotBlocked(ctx, user.id, args.contactId);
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

  getShop: defineAction({
    description:
      "Returns the gift gallery catalog (banknotes first — each banknote priced at its face value; every other gift at the owner's uniform price of 25 EUR = 2 500 coins; the founder's flat 3.50 EUR share of every gift reported per gift), the coin packs for sale, the fee overview (no fee is added on top of any gift's price, plus the cash-out transfer + SMS fees) and the signed-in user's coin balance.",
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
      // The gift gallery's empty slots for the sender's own media:
      // a video gift (plays at most 5 seconds) and a photo gift —
      // both at the same uniform 25 EUR price as every other gift.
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

  buyCoins: defineAction({
    description:
      "Buys a coin pack with the chosen payment method (card, bank transfer, PayPal, Apple Pay or Google Pay): adds its coins to the signed-in user's wallet and records the purchase in their transaction history. The payment step is simulated in-app — no real payment gateway is connected and no real money is charged (terms section 5). Adults only (18+): the server refuses users without a confirmed 18+ status and accepted current terms.",
    request: z.object({
      token: tokenField,
      packId: z.string().min(1),
      paymentMethod: z.enum([
        "card",
        "transfer",
        "paypal",
        "apple_pay",
        "google_pay",
      ]),
    }),
    response: z.object({ balanceCoins: z.number() }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
      const pack = PACKS.find((p) => p.id === args.packId);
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
            gte(
              schema.transactions.createdAt,
              new Date(Date.now() - DAY_MS),
            ),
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
      const methodLabel = PAYMENT_METHODS[args.paymentMethod as PaymentMethod];
      const balance = await creditBalance(ctx, user.id, pack.coins);
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "topup",
        label: `Nákup mincí — ${pack.label} · ${methodLabel}`,
        coinsDelta: pack.coins,
        eurCents: pack.eurCents,
      });
      ctx.invalidateQueries();
      return { balanceCoins: balance };
    },
  }),

  sendGift: defineAction({
    description:
      "Buys a gift from the gallery with the signed-in user's coins and sends it into a conversation as a gift card. A banknote costs exactly its face value; every other gift (classic gifts, the luxury series, the video gift) costs the uniform 25 EUR (2 500 coins), and nothing is added on top of any price. The moment the gift lands, the recipient — when the contact is a registered user — is automatically credited the gift's value in coins into their own wallet, recorded in their history as a received gift: the price minus the founder's flat 3.50 EUR share, which is recorded in the owner revenue ledger — the same 3.50 EUR from every gift, no percentages. The recipient pays nothing and can convert the coins to money or cash them out to their bank account under the payout rules. Fails when the balance is too low.",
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
      const feeCoins = giftFeeCoins(gift);
      const totalCoins = gift.coins + feeCoins;
      const balance = await getBalance(ctx, user.id);
      if (balance < totalCoins) {
        throw new Error(
          feeCoins > 0
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
      "Step 1 of an own-media gift (the gift gallery's empty slots): the sender FIRST pays for a photo or video picked from their own gallery — the same uniform price as every other gift, 25 EUR (2 500 coins), photo or video alike — and the media is stored as a paid, not-yet-sent gift. Only after this payment succeeds may the gift be sent (see sendPaidMediaGift); one payment buys exactly one send. The founder's flat 3.50 EUR share is recorded when the gift is sent. Adults only (18+). A video gift is only ever played for 5 seconds in the chat, however long the original video is.",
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
          `Nedostatok mincí: ${isVideo ? "video darček" : "foto darček"} stojí ${priceCoins.toLocaleString("sk-SK")} mincí (${eurLabel(priceCoins)}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`,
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
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
      "Founder only: returns the app owner's revenue overview: the totals and latest entries of the owner revenue ledger. New entries come from the founder's flat 3.50 EUR share of every purchased gift and from the founder's agreed share of partner-company sales in the Obchod section. The owner's earnings are the founder's private business data, so no other user can read them.",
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

  requestPayout: defineAction({
    description:
      "Converts the signed-in user's own coins into a payout record: deducts the coins from their wallet and records a payout to their saved account. The payout is simulated in-app — no real bank transfer is made and the SMS notification is shown in-app only (terms section 5). Adults only (18+): the server refuses users without a confirmed 18+ status and accepted current terms. The person cashing out pays the transfer fee (1.50 EUR) and the SMS notification fee (0.49 EUR, text \"Váš prevod bol odoslaný.\") — 1.99 EUR in total, deducted from the payout amount recorded. The payout record shows as processing for 5 minutes, then as paid. Fraud protection (terms section 15): at most 3 payouts per 24 hours with a 10-minute cooldown between two payouts, and every payout is written to the account's security log.",
    request: z.object({
      token: tokenField,
      coins: z.number().int().positive().max(10000000),
    }),
    response: z.object({
      payoutId: z.number(),
      eurCents: z.number(),
      balanceCoins: z.number(),
    }),
    async handler(ctx, args) {
      const user = await requireUser(ctx, args.token);
      requireAdultConfirmed(user);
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
      if (args.coins < MIN_PAYOUT_COINS) {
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
            (PAYOUT_COOLDOWN_MS -
              (Date.now() - lastPayout.createdAt.getTime())) /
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
      if (balance < args.coins) {
        throw new Error(
          `Nedostatok mincí: chceš vybrať ${args.coins}, v peňaženke máš ${balance}.`,
        );
      }
      const grossEurCents = Math.round((args.coins / COINS_PER_EUR) * 100);
      // The cash-out fees are the payer's: transfer 1.50 EUR + SMS
      // notification 0.49 EUR. What lands on the account is the rest.
      const eurCents = grossEurCents - PAYOUT_FEE_EUR_CENTS;
      if (eurCents <= 0) {
        throw new Error(
          `Suma je príliš nízka — poplatky za výplatu sú spolu ${eurLabel(PAYOUT_FEE_EUR_CENTS)} (prevod ${eurLabel(PAYOUT_TRANSFER_FEE_EUR_CENTS)} + SMS ${eurLabel(PAYOUT_SMS_FEE_EUR_CENTS)}).`,
        );
      }
      const newBalance = await debitBalance(ctx, user.id, args.coins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
        );
      }
      const inserted = await db
        .insert(schema.payouts)
        .values({
          userId: user.id,
          coinsAmount: args.coins,
          eurCents,
          ibanLast4: bank.iban.slice(-4),
        })
        .returning({ id: schema.payouts.id });
      const row = inserted[0];
      if (!row) throw new Error("Výplatu sa nepodarilo vytvoriť.");
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "payout",
        label: `Výplata na účet •••• ${bank.iban.slice(-4)} (po odpočítaní poplatkov ${eurLabel(PAYOUT_FEE_EUR_CENTS)}: prevod + SMS „${PAYOUT_SMS_TEXT}")`,
        coinsDelta: -args.coins,
        eurCents,
      });
      await logSecurityEvent(ctx, {
        userId: user.id,
        userName: user.name,
        kind: "payout_requested",
        detail: `Požiadaná výplata ${eurLabel(eurCents)} na účet •••• ${bank.iban.slice(-4)}. Ak si to nebol ty, okamžite kontaktuj majiteľa.`,
      });
      ctx.invalidateQueries();
      return { payoutId: row.id, eurCents, balanceCoins: newBalance };
    },
  }),

  listPayouts: defineAction({
    description:
      "Lists the signed-in user's cash-out payouts with live status: processing during the first 5 minutes after the request, paid afterwards.",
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
            now - p.createdAt.getTime() < PAYOUT_ETA_MS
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
          kind: z.enum(["topup", "gift", "gift_received", "payout", "hotel", "shop"]),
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

  startCall: defineAction({
    description:
      "Starts a real 1:1 call to the registered user behind a contact: stores the caller's WebRTC offer in a ringing call session the callee's app picks up by polling. Fails when the contact is not a registered user, when the callee has blocked the caller, or when either side is already in a call.",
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
      const callee = await findUserForContact(ctx, contact, me.id);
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
      // refuse when either side is already ringing or talking.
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
        if (fresh.calleeUserId === me.id && fresh.status === "ringing") {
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
      if (session.calleeUserId !== me.id) {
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
      if (session.calleeUserId !== me.id) {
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
      if (session.callerUserId !== me.id && session.calleeUserId !== me.id) {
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
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.callSessions)
          .set({ status: next, updatedAt: new Date() })
          .where(eq(schema.callSessions.id, session.id));
        // The call is over for everyone: pending invitations to join
        // it are cancelled and the added participants are removed.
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
        ctx.invalidateQueries();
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
      requireCallParty(session, me.id);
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
      "Returns the live state of a call session for a participant: its status, the callee's answer SDP once answered, and the ICE candidates the other party sent after the given signal id. Ringing sessions past the ring timeout are reported as missed.",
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
      requireCallParty(session, me.id);
      const db = ctx.db<typeof schema>();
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
      const invitee = await findUserForContact(ctx, contact, me.id);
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
        .where(
          and(
            eq(schema.callInvites.inviteeUserId, me.id),
            eq(schema.callInvites.status, "pending"),
          ),
        )
        .orderBy(desc(schema.callInvites.id));
      for (const inv of pending) {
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
      if (invite.inviteeUserId !== me.id) {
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
      const isParty =
        session.callerUserId === me.id || session.calleeUserId === me.id;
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
      "Creates the app's single shared chat room. Edie chatt has only one room, so this fails while a room already exists. The creator becomes its owner and first member.",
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
      const user = await requireUser(ctx, args.token);
      const db = ctx.db<typeof schema>();
      const existing = await db.select().from(schema.rooms);
      if (existing.length > 0) {
        throw new Error(
          "V Edie chatt je len jedna spoločná miestnosť a tá už existuje — ďalšiu nie je možné vytvoriť.",
        );
      }
      const color =
        AVATAR_COLORS[existing.length % AVATAR_COLORS.length] ?? "blue";
      const inviteCode =
        args.visibility === "private" ? newInviteCode() : null;
      const inserted = await db
        .insert(schema.rooms)
        .values({
          name: args.name,
          description: args.description || null,
          visibility: args.visibility,
          ownerUserId: user.id,
          ownerName: user.name,
          inviteCode,
          color,
        })
        .returning();
      const room = inserted[0];
      if (!room) throw new Error("Miestnosť sa nepodarilo vytvoriť.");
      await db.insert(schema.roomMembers).values({
        roomId: room.id,
        userId: user.id,
        userName: user.name,
      });
      ctx.invalidateQueries();
      return {
        room: {
          id: room.id,
          name: room.name,
          visibility: room.visibility,
          inviteCode: room.inviteCode,
          color: room.color,
        },
      };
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
      "Lists the messages of one room, oldest first, capped at the latest 200. Private rooms are readable only by their members.",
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
      const db = ctx.db<typeof schema>();
      const rows = await db
        .select()
        .from(schema.roomMessages)
        .where(eq(schema.roomMessages.roomId, room.id))
        .orderBy(desc(schema.roomMessages.id))
        .limit(args.limit);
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

  sendRoomGift: defineAction({
    description:
      "Buys a gift with the signed-in user's coins and sends it into a room as a gift card, with the same pricing as gifts everywhere in the app: a banknote costs exactly its face value, every other gift costs the uniform 25 EUR (2 500 coins), nothing is added on top of any price, and the founder's flat 3.50 EUR share of every gift is recorded in the owner revenue ledger. Fails when the balance is too low.",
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
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
          rooms.push({ number: n, status: "free", endsAt: null });
          continue;
        }
        const role = hotelRoleFor(rental, user.id);
        rooms.push({
          number: n,
          status:
            role === "tenant"
              ? "mine"
              : role === "guest"
                ? "invited"
                : "occupied",
          endsAt: rental.expiresAt.toISOString(),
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
      "Books one free hotel room for 48 hours for the fixed price of 30 EUR, charged from the signed-in user's coin wallet (3 000 coins) after they pick a payment method — the same simulated in-app payment step as coin purchases; no real payment gateway is connected. The room runs the booking automatically: it takes the payment, verifies it was received (the coins are actually deducted), and only then generates a brand-new secret opening code for this one rental and hands it to the tenant. When the 48 hours end, the room closes itself, the code stops working and the next booking gets a new code. Adults only (18+), like every paid function. Fails when the room is already rented or the balance is too low.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      paymentMethod: z.enum([
        "card",
        "transfer",
        "paypal",
        "apple_pay",
        "google_pay",
      ]),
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
          `Nedostatok mincí: prenájom stojí ${HOTEL_PRICE_COINS} mincí (30 €), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`,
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
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
      const methodLabel = PAYMENT_METHODS[args.paymentMethod as PaymentMethod];
      await db.insert(schema.transactions).values({
        userId: user.id,
        kind: "hotel",
        label: `Hotel — prenájom izby č. ${args.roomNumber} na 48 hodín · ${methodLabel}`,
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
      "Checks the signed-in user's right to be in one hotel room and reports the room's state. The tenant always gets in (and sees the room's secret code, the guest list and whether the room is closed). An invited guest gets in unless the tenant closed the room. Anyone else gets in only with the room's correct secret code — entering with the code adds them to the tenant's guest list, so the tenant sees who is inside and can remove them. A wrong code is refused.",
    request: z.object({
      token: tokenField,
      roomNumber: z.number().int().min(1).max(HOTEL_ROOM_COUNT),
      code: z.string().trim().max(10).optional(),
    }),
    response: z.object({
      status: z.enum(["free", "tenant", "guest", "occupied", "closed"]),
      endsAt: z.string().nullable(),
      tenantName: z.string().nullable(),
      closed: z.boolean(),
      // The room's secret code — only ever returned to its tenant.
      code: z.string().nullable(),
      guests: z.array(hotelGuestShape),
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
        };
      }
      const base = {
        endsAt: rental.expiresAt.toISOString(),
        tenantName: rental.tenantName,
        closed: rental.closed,
        guests: parseHotelGuests(rental),
      };
      const role = hotelRoleFor(rental, user.id);
      if (role === "tenant") {
        return {
          ...base,
          status: "tenant" as const,
          code: hotelCodeForRental(rental),
        };
      }
      if (role === "guest") {
        return {
          ...base,
          status: rental.closed ? ("closed" as const) : ("guest" as const),
          code: null,
        };
      }
      // Not the tenant and not invited: the secret code is the key.
      // The tenant sharing the code IS the permission to enter.
      if (args.code != null && args.code !== "") {
        if (args.code !== hotelCodeForRental(rental)) {
          throw new Error("Nesprávny kód. Skontroluj kód a skús to znova.");
        }
        if (rental.closed) {
          return { ...base, status: "closed" as const, code: null };
        }
        const guests = parseHotelGuests(rental);
        guests.push({ userId: user.id, userName: user.name });
        const db = ctx.db<typeof schema>();
        await db
          .update(schema.hotelRentals)
          .set({ guestsJson: JSON.stringify(guests) })
          .where(eq(schema.hotelRentals.id, rental.id));
        ctx.invalidateQueries();
        return { ...base, guests, status: "guest" as const, code: null };
      }
      return { ...base, status: "occupied" as const, code: null };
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
      const rows = await db
        .select()
        .from(schema.hotelMessages)
        .where(eq(schema.hotelMessages.roomNumber, args.roomNumber))
        .orderBy(desc(schema.hotelMessages.id))
        .limit(args.limit);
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

  sendHotelGift: defineAction({
    description:
      "Buys a gift from the gift gallery inside a hotel room with the signed-in user's coins and sends it into the room as a gift card, with the same pricing as gifts everywhere else in the app: a banknote costs exactly its face value, every other gift costs the uniform 25 EUR (2 500 coins), nothing is added on top of any price, and the founder's flat 3.50 EUR share of every gift is recorded in the owner revenue ledger. Only the room's tenant and invited guests can send, and not while the tenant has the room closed. The gift card is deleted automatically after 24 hours, like everything in a hotel room. Fails when the balance is too low.",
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
            ? `Nedostatok mincí: spolu potrebuješ ${totalCoins} mincí (darček ${gift.coins} + poplatky ${feeCoins}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`
            : `Nedostatok mincí: potrebuješ ${totalCoins} mincí (cena ${eurLabel(gift.coins)}), v peňaženke máš ${balance}. Najprv si dokúp mince v galérii darčekov.`,
        );
      }
      await enforceGiftDailyCap(ctx, user, totalCoins);
      const db = ctx.db<typeof schema>();
      const newBalance = await debitBalance(ctx, user.id, totalCoins);
      if (newBalance == null) {
        throw new Error(
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
          `Nedostatok mincí: chceš premeniť ${args.coins}, v peňaženke máš ${balance}.`,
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
          "Zostatok peňaženky sa práve zmenil inou operáciou — skús to prosím znova.",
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
} satisfies ActionsModule;

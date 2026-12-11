/**
 * Frozen business constants for Edie chatt.
 * DO NOT CHANGE during migration — these are Anton's rules as of
 * 2026-12-10 (terms 18plus-v11-2026-12-10).
 * Payments / payouts / SMS remain SIMULATED (terms §5).
 */
export const PRICING = {
  /** 100 coins = €1 */
  COINS_PER_EUR: 100,
  /** Every non-banknote gift: €25 = 2 500 coins */
  UNIFORM_GIFT_EUR: 25,
  UNIFORM_GIFT_COINS: 2500,
  /** Founder flat share from EVERY gift, net, in euro cents */
  FOUNDER_SHARE_EUR_CENTS: 350,
  /** Payout fees paid by the recipient per payout (not per gift) */
  PAYOUT_TRANSFER_EUR_CENTS: 150,
  PAYOUT_SMS_EUR_CENTS: 49,
  /** Hotel: €30 / 48 h */
  HOTEL_RENT_EUR: 30,
  HOTEL_RENT_COINS: 3000,
  HOTEL_RENT_HOURS: 48,
  /** Hotel messages auto-delete after 24 h */
  HOTEL_MESSAGE_TTL_HOURS: 24,
  /** Call ring timeout */
  CALL_RING_SECONDS: 60,
} as const;

export const TERMS_VERSION = "18plus-v11-2026-12-10";
export const MIN_AGE = 18;

/** Banknote gift: price in coins == face value in EUR × 100. */
export function banknotePriceCoins(faceValueEur: number): number {
  return faceValueEur * PRICING.COINS_PER_EUR;
}

/** Recipient credit for a gift, in coins: price minus founder €3.50. */
export function recipientCreditCoins(priceCoins: number): number {
  return priceCoins - PRICING.FOUNDER_SHARE_EUR_CENTS;
}

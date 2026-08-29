/**
 * WHAT A SHOP'S ADD-ONS COST ON ITS OWN PLAN CYCLE — pure, no I/O.
 *
 * ⚖ OWNER 2026-08-29: *"What if we integrate the other services alongside their
 * plans so if they prefer to add Vendor AI, Deep Search, 3D Plan Booth, Papic
 * Challenge Entry — so they only need to pay one payment every 4 weeks or
 * annually?"* Then, asked directly: Deep Search stays PAY-PER-USE and out of the
 * bundle; every tier gets this, not only Custom.
 *
 * ── WHAT ALREADY SHIPPED, MEASURED BEFORE ANY OF THIS WAS WRITTEN ──────────
 * All three bundleable add-ons already exist, are already buyable on the shop's
 * subscription page, and already have activation hooks:
 *   vendor_ai_addon        Vendor AI            ₱1,500 / 28 days
 *   vendor_3d_booth        3D Booth             ₱2,500 / 28 days
 *   vendor_photo_challenge Papic Challenges     ₱2,500 / 28 days
 * Nothing about the products is missing. What is missing is that each mints its
 * OWN bill with its OWN reference code — so a shop taking a plan and all three
 * makes FOUR bank transfers, and Setnayan reconciles four payments by hand,
 * every cycle, for one shop. The cost of that falls on us more than on them.
 *
 * ⛔ DEEP SEARCH IS DELIBERATELY ABSENT. `vendor_deep_search` is
 * `vendor_addon_metered` — ₱500 PER SEARCH. A metered charge cannot be a fixed
 * line on a bill sent in advance, because the quantity is not known when the
 * bill is written. Owner ruled it stays pay-per-use. Adding it here would mean
 * either inventing an allowance he did not ask for or billing for searches
 * nobody has made.
 */

/** The add-ons that can ride a plan's cycle. Metered ones can never join. */
export const BUNDLEABLE_ADDON_OFFERING = 'vendor_addon_recurring';

/**
 * The annual multiplier, DERIVED from the shape the plans already use.
 *
 * 🔑 NOT A NEW NUMBER — it is read back out of the three stored annual plan
 * prices, every one of which is exactly `13 × the 28-day price × 0.8`:
 *     Solo        1,000 → 10,400
 *     Pro         2,500 → 26,000
 *     Enterprise 10,000 → 104,000
 * Thirteen 28-day cycles make a year; the 20% is the advertised annual saving.
 * `vendor-plan-addons.test.ts` asserts this against those three stored prices,
 * so if the owner ever reprices a plan's annual rate to something that is NOT
 * this formula, the guard fails rather than letting add-ons quietly bill on a
 * saving the plans no longer give.
 */
export const CYCLES_PER_YEAR = 13;
export const ANNUAL_SAVING = 0.2;

export type PlanCycle = 'monthly' | 'annual';

export type AddonLine = {
  skuCode: string;
  title: string;
  /** The catalog's 28-day price. */
  cyclePricePhp: number;
  /**
   * True when this shop has not used this add-on's one free first cycle.
   *
   * ⚠ A FREE LINE IS NOT A ₱0 LINE ON THE BILL. `payments.amount_php` carries a
   * `> 0` CHECK, and a bill of nothing is a payment screen asking somebody to
   * transfer ₱0 with a reference code. A free add-on activates directly, exactly
   * as it does today on its own card, and never reaches the basket.
   */
  freeFirstCycle: boolean;
};

/** What one add-on costs for a whole term of the given cycle. */
export function addonPriceForCycle(cyclePricePhp: number, cycle: PlanCycle): number | null {
  if (!Number.isFinite(cyclePricePhp) || cyclePricePhp <= 0) return null;
  if (cycle === 'monthly') return round2(cyclePricePhp);
  return round2(cyclePricePhp * CYCLES_PER_YEAR * (1 - ANNUAL_SAVING));
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export type BasketLine = {
  skuCode: string;
  title: string;
  pricePhp: number;
};

export type PlanBasket = {
  /** Lines that are actually charged. */
  payable: BasketLine[];
  /** Add-ons switched on for free this term — activated, never billed. */
  free: { skuCode: string; title: string }[];
  /** The add-on half of the bill. The plan's own price is added by the caller. */
  addonTotalPhp: number;
};

/**
 * Turn a shop's chosen add-ons into the two halves of one bill.
 *
 * 🔑 THE WHOLE POINT IS ONE REFERENCE CODE. Today each add-on is its own order,
 * its own reference and its own hand-reconciled payment. This composes them, so
 * a shop pays ONCE per term and an admin approves ONCE.
 *
 * ⚠ AN UNKNOWN OR NON-BUNDLEABLE SKU IS DROPPED, NEVER PRICED. The chosen list
 * comes from a browser and is untrusted; a code the catalog does not offer as a
 * recurring add-on must not reach the bill at any price. The caller is expected
 * to have resolved `available` from the catalog server-side.
 */
export function composePlanBasket(
  available: readonly AddonLine[],
  chosenSkuCodes: readonly string[],
  cycle: PlanCycle,
): PlanBasket {
  const wanted = new Set(chosenSkuCodes.filter((c) => typeof c === 'string' && c.length > 0));
  const payable: BasketLine[] = [];
  const free: { skuCode: string; title: string }[] = [];

  for (const a of available) {
    if (!wanted.has(a.skuCode)) continue;
    if (a.freeFirstCycle) {
      free.push({ skuCode: a.skuCode, title: a.title });
      continue;
    }
    const price = addonPriceForCycle(a.cyclePricePhp, cycle);
    // A line we cannot price is DROPPED, not billed at zero and not guessed.
    if (price == null) continue;
    payable.push({ skuCode: a.skuCode, title: a.title, pricePhp: price });
  }

  return {
    payable,
    free,
    addonTotalPhp: round2(payable.reduce((sum, l) => sum + l.pricePhp, 0)),
  };
}

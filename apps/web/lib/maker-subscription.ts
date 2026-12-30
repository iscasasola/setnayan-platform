/**
 * lib/maker-subscription.ts — 💳 a maker kept by card: the facts the Toolkit page draws and the rules the renewal
 * follows. Pure (the reads live in lib/maya-vault.server.ts).
 *
 * Owner 2026-12-01: DECISION_LOG 723109bc (the card is asked only when the trial ends; pay by card — saved through
 * Maya, renews by itself — or by GCash/BDO by hand) and f22db349 "STANDARD SUBSCRIPTION PRACTICE" (grace with retries ·
 * a receipt for every charge · 30 days' notice on a price increase · one-tap turn-off, open to the period end, no
 * prorated refund). Scope: specs MAKER_FREE_TRIAL_CARD_ON_FILE_SCOPE_2026-12-01.md rev 3 §2–§5. Drawing: specs
 * prototypes/maker_free_trial_card_on_file_2026-12-01 frames 5, 7, 8, 11.
 */
import type { MakerPeriod } from '@/lib/supplier-store';
import { dayMonth } from '@/lib/format-date';
import type { SavedCardHolder } from '@/lib/saved-card-holder';

/** 30 days' notice on a price increase (owner f22db349). SQL twin: the `+ INTERVAL '30 days'` in
 *  `vendor_billing_catalog_maker_price_notice` (migration 20271374141552). */
export const MAKER_PRICE_NOTICE_DAYS = 30;

/** A price notice for one maker SKU, as read. Prices are the catalog's own numbers (₱), never typed. */
export type MakerPriceNotice = { sku: string; oldPrice: number; newPrice: number; effectiveAt: string };

/** One maker kept by card, as the Toolkit page reads it (safe columns only — never Maya's ids). */
export type MakerSubscription = {
  period: MakerPeriod;
  autoRenew: boolean;
  /** The price charged last; renewals inside a notice's 30 days keep it. */
  agreedPrice: number;
  /** "Visa ·· 4242". */
  card: string;
  cardState: 'verifying' | 'verified' | 'failed' | 'removed';
  /** Open through a declined renewal's grace (written by the renewal job, PR C). */
  graceUntil: string | null;
  renewalOffAt: string | null;
  /** The newest price rise of this maker's period SKU not yet in force, if any. */
  notice: MakerPriceNotice | null;
  /** Whose card it is and whether it may still be charged. Absent = not said to this viewer. */
  holder?: SavedCardHolder;
  /**
   * 🔁 The current renewal's unpaid attempts (PR C, frames 9, 10), oldest first; empty when the last renewal was paid.
   * Absent = not read (before PR C's table).
   */
  tries?: readonly { attemptNo: number; startedBy: 'job' | 'supplier'; status: string; attemptedAt: string }[];
  /** 🔁 When the term being renewed ended (ISO) — the day the tries count from. */
  renewingFrom?: string | null;
};

/** What the card path can do right now: closed (switch off or a key missing) or open with what the browser needs. */
export type MakerCardRail = { open: false } | { open: true; endpoint: string; publicKey: string };

/**
 * The price a renewal is charged (scope §4 step 2): the agreed price, unless a notice of this SKU is already in force —
 * then the catalog price now. A price DECREASE applies at once: always the lower of the agreed and the catalog price
 * when no rise is in force. Null = the catalog price could not be read or is unusable (no charge).
 */
export function renewalPrice(args: {
  agreed: number;
  catalog: number | null;
  notices: readonly MakerPriceNotice[];
  nowMs: number;
}): number | null {
  const { agreed, catalog, notices, nowMs } = args;
  if (catalog === null || !Number.isFinite(catalog) || catalog <= 0) return null;
  const inForce = notices.some((n) => Date.parse(n.effectiveAt) <= nowMs && n.newPrice > agreed);
  if (inForce) return catalog;
  return Math.min(agreed, catalog);
}

/** The notice still to come for a subscriber (frame 11): effective later than now and above the agreed price. */
export function pendingNotice(notices: readonly MakerPriceNotice[], agreed: number, nowMs: number): MakerPriceNotice | null {
  const ahead = notices.filter((n) => Date.parse(n.effectiveAt) > nowMs && n.newPrice > agreed);
  ahead.sort((a, b) => Date.parse(a.effectiveAt) - Date.parse(b.effectiveAt));
  return ahead[0] ?? null;
}

/** "15 Feb" — a Manila day from an instant. */
export function manilaDayWords(iso: string): string {
  const day = new Date(Date.parse(iso) + 8 * 3_600_000).toISOString().slice(0, 10);
  return dayMonth(day) ?? '';
}

/** "the 10th" — the day of the month a monthly renewal falls on. */
export function ordinalDay(iso: string): string {
  const d = new Date(Date.parse(iso) + 8 * 3_600_000).getUTCDate();
  const tail = d % 10 === 1 && d !== 11 ? 'st' : d % 10 === 2 && d !== 12 ? 'nd' : d % 10 === 3 && d !== 13 ? 'rd' : 'th';
  return `the ${d}${tail}`;
}

// ── The words (drawing frames 5, 7, 8, 11) ──────────────────────────────────

export const CARD_WAY_WORDS = { title: 'Card', line: 'Renews by itself' } as const;
export const HAND_WAY_WORDS = { title: 'GCash or BDO', line: 'You pay each time' } as const;
export const CARD_PRIVACY_WORDS = 'Your card goes straight to Maya. Setnayan never sees the number. Your bank may ask you to confirm.';
export const TURN_OFF_RENEWAL_WORDS = 'Turn off renewal';
export const TURN_ON_RENEWAL_WORDS = 'Turn renewal back on';
export const RENEWAL_POLICY_WORDS = 'Cancel anytime: it stays open to the end of what you paid. No part-month refunds.';
export const RENEWAL_OFF_LINE = 'It won’t renew. Nothing more is charged.';

/** Frame 5's "Then" row: "₱… on the 10th of each month" / "₱… on 10 Dec each year". */
export function thenWords(period: MakerPeriod, price: string, fromIso: string): string {
  return period === 'year' ? `${price} on ${manilaDayWords(fromIso)} each year` : `${price} on ${ordinalDay(fromIso)} of each month`;
}

/** Frame 8's toast: "Renewal off. Open to 10 Jan." */
export function renewalOffToast(runsToIso: string | null): string {
  return runsToIso ? `Renewal off. Open to ${manilaDayWords(runsToIso)}.` : 'Renewal off.';
}

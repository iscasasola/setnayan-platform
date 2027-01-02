/**
 * budget-truth — THE money resolver.  (BUD-1 · Explore_Replan_BUILD_SPEC_2026-07-27 §18.1)
 *
 * ─── Why this file exists ─────────────────────────────────────────────────
 * Seven surfaces compute "the budget" with five incompatible formulas, and on
 * prod they disagree ON THE SAME SCREEN: `/budget` prints "Total to pay
 * ₱80,000" eight inches above "Committed ₱0" plus the empty state "You're
 * still choosing vendors" — and the ₱80,000 vendor's card is not rendered, so
 * the couple cannot find, edit or delete the number driving their own
 * headline. (Verified prod event 044f7e64…: one `considering` vendor with
 * total_cost_php = 80000. The live card sums EVERY vendor's itemized total;
 * the strip sums only `contracted`+ vendors; the card list renders only
 * `contracted`+ vendors. Three different row sets, one screen.)
 *
 * `resolveEventMoney()` is the one calculator every surface asks instead.
 * BUD-1 ships it READ-ONLY: no schema, no UI, nothing wired. BUD-2..BUD-10
 * move each surface onto it, one PR at a time, with the parity harness
 * (`scripts/budget-parity.ts`) proving each move changed the number TO THE
 * RIGHT ONE rather than merely changing it.
 *
 * ─── The counting law ─────────────────────────────────────────────────────
 * One peso, one row, one `costKey`. The resolver:
 *   · excludes `event_vendors.archived_at IS NOT NULL`                (R8)
 *   · excludes `event_vendors.voided_by_fraud = true`
 *   · excludes `package_role = 'covered'` rows — they contribute ₱0    (R3)
 *   · never mixes a vendor's headline with their line items            (R12)
 *   · reads the AGREED package total, never Σ replacement values       (R4)
 *   · counts transport + crew meals, which `/budget` cannot see today  (R5)
 *   · reconciles paid vs owed explicitly instead of clamping silently  (R11)
 *   · counts `event_costs` — money with no supplier at all             (BA7)
 *
 * ─── Money that has nobody on the other side of it (BA7) ──────────────────
 * `event_vendor_line_items.vendor_id` is NOT NULL, so until BA7 every peso had
 * to hang off an `event_vendors` row and a couple could not record their first
 * ₱ without first inventing a supplier. `event_costs` is the other half:
 * rings, the marriage licence fee, tips, ang pao, the honeymoon. It is a
 * SEPARATE table rather than a nullable `vendor_id` precisely so the counting
 * law stays structural — a cost WITH a supplier is still an `event_vendors` +
 * `event_vendor_line_items` pair, a cost WITHOUT one is an `event_costs` row,
 * and one peso can never be in both. See that migration's docblock.
 *
 * ─── The honesty rules (§18.5) this file enforces ─────────────────────────
 *  2/3. Estimates NEVER enter `committed` or `stillOwed`. They live in
 *       `estimated`, every line carries `kind: 'estimated'`, and `sources[]`
 *       tells a caller which pesos are guesses so it can mark them.
 *  4.   "Over budget" has ONE meaning and only this resolver may say it:
 *       what the couple has actually AGREED exceeds their target. Exposed as
 *       `isOverBudget` / `overBudgetByPhp`. A shortlist range or a benchmark
 *       projection is NOT this.
 *  5.   Unknown is unknown, never ₱0. Buckets carry `hasBenchmark`; the
 *       unseeded leaves are named in `warnings[]` so a caller prints
 *       "no typical price yet" instead of a confident wrong total.
 *  6.   The totals must reconcile. See THE INVARIANT below.
 *  8.   Nothing disappears silently — archived / fraud-voided / covered rows
 *       that carried money are named in `warnings[]`, not just dropped.
 *
 * ─── THE INVARIANT ────────────────────────────────────────────────────────
 *      committed + overpaid === paid + stillOwed
 *
 * ⚠ §18.5 rule 6 writes this as "Committed = Paid + Still owed + Overpaid".
 *   That form is MIS-SIGNED and cannot hold: with committed ₱100k and paid
 *   ₱120k it claims 100 = 120 + 0 + 20. The reconciling identity — same three
 *   figures, same intent ("never let three headline figures quietly stop
 *   adding up") — is `committed = paid + stillOwed − overpaid`, i.e. the form
 *   asserted above. `checkMoneyInvariant()` enforces it on every result and
 *   the unit suite asserts it on every fixture.
 *
 * ─── Units ────────────────────────────────────────────────────────────────
 * Everything is computed in INTEGER CENTAVOS internally so the invariant is
 * exact (no float drift across 40+ rows), and exposed in PHP on the public
 * shape — matching `event_vendors.total_cost_php` / `orders.*_total_php`,
 * which are NUMERIC PESOS. `events.estimated_budget_centavos` is the one
 * centavos column and is converted on the way in.
 */

import { countedOnMainLine, mainLinesOf, type CountedPayment } from './package-money';
import { paidToVendorCentavos, paymentCounts, paidOnBookingCentavos } from './paid-to-vendor';
import { givenBackPhp, keptCentavos, type BeforeRefund } from './refunds-taken-off';
import { refundsTakenOff } from './refunds-taken-off-read';
import { BOOKING_ENDS_EMBED, bookingEnded, withBookedByPayment, type BookedByPaymentRow } from './booked-by-payment';
import { mergeBookingMoney, readBookingMoney } from './event-vendor-money';
import type { SupabaseClient } from '@supabase/supabase-js';

import {
  buildVendorPricingLookup,
  isPackageAnchorRow,
  type VendorControlledLineItem,
  type VendorPricingLookup,
  type VendorPriceSource,
} from './budget';
import { isBookedStatus } from './booked-status';
import { resolveAgreedTotal, splitVendorLines } from './agreed-total-and-its-changes';
// The one definition of "due soon" / "overdue". It lives with the guard that
// ALERTS on it (`TRIGGER_THRESHOLDS` is that file's documented home for the
// restraint dials) and is read here by the calculator that COUNTS it, so the
// page and the email cannot drift apart. The edge only points this way:
// setnayan-ai-triggers is pure and clock-free, while this file reaches a
// database — importing this one there would drag Supabase into the digest.
import {
  TRIGGER_THRESHOLDS,
  daysUntilDue,
  paymentDueState,
  type PaymentDueState,
} from './setnayan-ai-triggers';
import { OTHER_BUCKET, SETNAYAN_BUCKET, bucketLabel } from './budget-buckets';
import { PLAN_GROUPS } from './wedding-plan-groups';
import { homeTileForRow } from './shortlist-taxonomy';
import type { EventVendorRow, VendorCategory } from './vendors';
import { formatCentavosPhp, formatPhp } from './php';
import { logQueryError } from './supabase/error-detect';
import { orderTotalShown } from './orders';
import { readRegisteredAfter } from './registered-after';
import { getEffectiveVatRatePct } from './platform-settings';

// ── Public shape ─────────────────────────────────────────────────────────────

/**
 * Where one peso came from. Every line and every `sources[]` note carries one,
 * so a caller can label an estimate as an estimate without re-deriving it.
 */
export type MoneySource =
  /** `orders` row — a Setnayan SKU the couple bought from us. Read-only. */
  | 'setnayan_order'
  /** `event_vendors.total_cost_php` on a `package_role = 'anchor'` row. */
  | 'vendor_package'
  /** `vendor_services.starting_price_php` — a published list price, an ESTIMATE. */
  | 'vendor_service_listing'
  /** `event_vendor_line_items.amount_php` (signed; negative = credit). */
  | 'vendor_line_item'
  /**
   * `event_vendor_line_items.amount_php` on a row carrying
   * `is_change_delta = TRUE` — a settled change-order delta (signed; negative =
   * credit). It is its OWN source, not a flavour of `vendor_line_item`, because
   * the two behave in opposite directions: a line item stands IN PLACE OF the
   * supplier's agreed price, and a change rides ON TOP of it. Owner 2026-09-09:
   * "Both, shown separately."
   */
  | 'vendor_change_delta'
  /** `event_vendors.total_cost_php` — the legacy headline. */
  | 'vendor_headline'
  /**
   * `event_costs` — a cost with NOBODY on the other side of it (BA7). Rings,
   * the marriage licence fee, tips, ang pao, the honeymoon. Not an estimate:
   * the couple is recording money they have committed or already handed over,
   * which is why it is a `committed` line like any other.
   */
  | 'event_cost'
  /** `event_vendors.transport_php`. */
  | 'vendor_transport'
  /** `event_vendors.food_allowance_php`. */
  | 'vendor_crew_meal'
  /** `event_vendor_payments.amount_php` on a vendor nothing was agreed with. */
  | 'vendor_unbooked_payment';

export type MoneyKind = 'committed' | 'estimated';

/** One row of the couple's ledger. */
export type MoneyLine = {
  /** Stable dedup key — the counting law's "one peso, one row, one costKey". */
  costKey: string;
  label: string;
  /** Plan-group id, `'setnayan_services'`, or `'other'`. Never empty. */
  bucket: string;
  /** PHP. Signed — a change-order credit is negative. */
  amountPhp: number;
  kind: MoneyKind;
  /** PHP actually handed over against THIS line. 0 on estimates. */
  paidPhp: number;
  /** PHP still owed on this line (≥ 0). 0 on estimates. */
  stillOwedPhp: number;
  source: MoneySource;
  /** The db id this line traces to (order_id / vendor_id / line_item_id / …). */
  sourceRef: string;
  vendorId: string | null;
  vendorName: string | null;
  /** True when the couple cannot edit it here (Setnayan orders, vendor catalogue). */
  readOnly: boolean;
  dueDate: string | null;
  /** It was paid and the shop gave the money back: no day until both sides agree on one, so never due or late. */
  toAgree?: true;
  /**
   * The day this money was BOOKED, where its source records one — today only a
   * Setnayan order (`orders.created_at`, the day the couple placed it). `null`
   * everywhere else. A LABEL for a row ("Sep 14 · receipt"), never arithmetic:
   * nothing is due, late or counted because of it.
   *
   * ⚖ `created_at`, not `updated_at`: `orders` has no `paid_at`, and
   * `updated_at` moves every time the row is touched (paid → fulfilled, an
   * admin note), so a receipt's date would drift after the fact.
   */
  bookedOn: string | null;
  /**
   * Whole days from `now` to `dueDate` — negative once the date has passed.
   * `null` when the line carries no due date at all.
   */
  daysUntilDue: number | null;
  /**
   * Where this line stands against its own due date. `'none'` covers the two
   * cases with no milestone to miss: an undated line, and an ESTIMATE (nobody
   * has agreed to pay it, so it cannot be late). `'settled'` is a dated
   * commitment with nothing still owed — the date passing does not make a paid
   * milestone overdue.
   */
  dueState: MoneyDueState;
  /** 🤝 A booking registered after the event (`lib/registered-after.ts`): counted, owed nothing, and not called paid. */
  notTracked?: true;
};

/** @see MoneyLine.dueState */
export type MoneyDueState = PaymentDueState | 'settled' | 'none';

/**
 * Still-owed money split by how its due date stands to today. DISJOINT — one
 * line lands in exactly one band, so `overduePhp + dueSoonPhp + upcomingPhp +
 * laterPhp` is the whole dated, unpaid ledger and nothing is counted twice.
 *
 * ⚠ `overduePhp` is the number this whole type exists for. Before it, a
 * payment the couple had already missed was absent from every roll-up on the
 * page and from every alert — it did not render as a warning, it rendered as
 * nothing, exactly like an event with no payments due at all.
 */
export type MoneyDue = {
  /** Still owed on milestones whose due date has PASSED. */
  overduePhp: number;
  overdueCount: number;
  /** Still owed within `TRIGGER_THRESHOLDS.paymentDueWindowDays` (due today counts). */
  dueSoonPhp: number;
  dueSoonCount: number;
  /** Still owed after that window but inside `paymentHorizonDays`. */
  upcomingPhp: number;
  upcomingCount: number;
  /** Still owed beyond the horizon. */
  laterPhp: number;
  laterCount: number;
};

export type MoneyBucket = {
  bucketId: string;
  label: string;
  committedPhp: number;
  paidPhp: number;
  stillOwedPhp: number;
  overpaidPhp: number;
  /** Estimates only — never folded into `committedPhp`. */
  estimatedPhp: number;
  /**
   * false → this leaf has NO seeded benchmark. §18.5 rule 5: a caller must
   * print "no typical price yet", never ₱0.
   */
  hasBenchmark: boolean;
  benchmarkPhp: number | null;
  /** This bucket's share of the dated ledger — same bands as `EventMoney.due`. */
  due: MoneyDue;
};

export type MoneyWarningCode =
  /** A vendor has been handed more money than was ever agreed. §18.5 rule 6. */
  | 'overpaid_vendor'
  /**
   * A supplier-less cost records more paid than it cost. Its own code rather
   * than `overpaid_vendor` because every field of that warning — and its
   * wording — names a vendor, and there is none here to name.
   */
  | 'overpaid_cost'
  /** `deposit_paid_php` disagrees with the itemized payment log. R6. */
  | 'unreconciled_deposit'
  /** Money paid to a vendor still at `considering` / `shortlisted`. */
  | 'payment_without_commitment'
  /** A committed vendor with no recorded price at all. */
  | 'committed_without_price'
  /** Credits exceed charges — this vendor is net-negative. R12. */
  | 'net_credit_vendor'
  /** Archived (rejected) rows carrying money were excluded. R8. */
  | 'archived_excluded'
  /** Fraud-voided rows carrying money were excluded. */
  | 'fraud_voided_excluded'
  /** `package_role='covered'` rows contributed ₱0 by design. R3. */
  | 'package_covered_zeroed'
  /** A locked package with no agreed total anywhere. R4. */
  | 'package_total_missing'
  /** Plan groups with money (or in scope) and no seeded benchmark. §18.5 rule 5. */
  | 'benchmark_unseeded'
  /** A Setnayan order sits in a status that is neither agreed nor cancelled. */
  | 'order_not_yet_agreed'
  /** A payment milestone's due date has passed and money is still owed on it. */
  | 'payment_overdue'
  /** A vendor-payer booking fee stamped with this event_id was kept out. */
  | 'vendor_payer_order_excluded'
  /** Should never fire. If it does, the totals stopped adding up. */
  | 'invariant_violation';

export type MoneyWarning = {
  code: MoneyWarningCode;
  /** Plain-English, safe to render. Never contains an amount the caller can't verify. */
  message: string;
  amountPhp?: number;
  vendorId?: string;
  vendorName?: string;
  bucket?: string;
  /** Plan-group ids, for `benchmark_unseeded`. */
  bucketIds?: string[];
};

/** One provenance note per contributing source — §18.5 rule 2's raw material. */
export type MoneySourceNote = {
  source: MoneySource;
  label: string;
  /** The table the pesos were read out of. */
  table: string;
  kind: MoneyKind;
  amountPhp: number;
  rowCount: number;
  /** true → a caller MUST render this with the estimate mark. */
  isEstimate: boolean;
};

/**
 * Did one of the three sources a couple's money is drawn from ANSWER?
 *
 * Supabase RESOLVES with `{ error }` instead of throwing, so until 2026-10-08 a
 * refused select here arrived as `data: null`, `?? []` turned it into "no rows",
 * and the page printed ₱0 and an empty group to a couple who had bought three
 * things — byte-identical to an event that had bought none. Same disease as
 * `lib/guests.ts` (`fetchGuestsByEventMeasured`) and the supplier dashboard's
 * `reads-are-honest.test.ts`; same cure: the measurement travels WITH the
 * figures, so the render can switch on it.
 *
 * One key per group the Budget page draws (BUDGET_PAGE_2026-10-08 §2):
 */
export type MoneyReadState = 'ok' | 'failed';
export type MoneyReadStatus = {
  /**
   * "Booked suppliers" — `event_vendors` + `event_vendor_line_items` +
   * `event_vendor_payments` (+ the catalogue pricing and the locked package
   * total that decide a supplier's AGREED figure). One refusal anywhere in the
   * set fails the group: a supplier row without its payments reads "nothing
   * paid", which is a wrong number, not a partial one.
   */
  suppliers: MoneyReadState;
  /** "Bought on Setnayan" — `orders`. */
  orders: MoneyReadState;
  /** "Your expenses" — `event_costs`. */
  costs: MoneyReadState;
};

/** Every source answered. What the pure core assumes when it is handed its rows. */
export const MONEY_READS_OK: MoneyReadStatus = Object.freeze({
  suppliers: 'ok',
  orders: 'ok',
  costs: 'ok',
}) as MoneyReadStatus;

/** No source answered — the resolver threw before any of them could. */
export const MONEY_READS_FAILED: MoneyReadStatus = Object.freeze({
  suppliers: 'failed',
  orders: 'failed',
  costs: 'failed',
}) as MoneyReadStatus;

/** True only when all three sources answered, i.e. the totals are WHOLE. */
export function moneyReadsAllOk(money: Pick<EventMoney, 'reads'>): boolean {
  return (
    money.reads.suppliers === 'ok' && money.reads.orders === 'ok' && money.reads.costs === 'ok'
  );
}

export type EventMoney = {
  /**
   * Which of the three sources answered. 🛑 READ THIS BEFORE PRINTING
   * `committed`, `paid` OR A ZERO-STATE: when a source is `'failed'` its rows
   * are ABSENT from every figure below — the totals are a floor, not a fact —
   * and its group is unknown, not empty. `knownMoneyTotals()` is the reading
   * that cannot get this wrong.
   */
  reads: MoneyReadStatus;
  /** `events.estimated_budget_centavos` in PHP. null = no target set. */
  targetPhp: number | null;
  /** Guesses. NEVER part of `committed` or `stillOwed`. §18.5 rule 3. */
  estimated: number;
  /** What the couple has actually AGREED to pay. */
  committed: number;
  /** What has actually been handed over. */
  paid: number;
  /** `committed − paid`, floored per vendor at 0. */
  stillOwed: number;
  /** Money handed over beyond what was agreed. §18.5 rule 6. */
  overpaid: number;
  /** 🤝 Agreed money nobody tracks (`MoneyLine.notTracked`): in `committed`, in neither `paid` nor `stillOwed`. Absent = 0. */
  notTracked?: number;
  /**
   * §18.5 rule 4 — the ONE meaning of "over budget": what the couple has
   * actually agreed exceeds their target. Not a shortlist range, not a
   * benchmark projection, not a slider deviation.
   */
  isOverBudget: boolean;
  overBudgetByPhp: number;
  /** The dated ledger, banded. `due.overduePhp` is money already missed. */
  due: MoneyDue;
  byBucket: MoneyBucket[];
  lines: MoneyLine[];
  sources: MoneySourceNote[];
  warnings: MoneyWarning[];
  /** What a booked supplier gave back, by its `vendorId`: it is in neither `paid` nor `overpaid`. Absent = none did. */
  givenBackPhp?: Record<string, number>;
  /** The Suppliers-page category each supplier is filed under (`homeTileForRow`), by `vendorId`: Budget names a supplier's
   *  service as My list does. The money's own buckets are untouched. */
  homeTiles?: Record<string, string>;
};

// ── Inputs to the pure core ──────────────────────────────────────────────────

export type VendorMoneyRow = Pick<
  EventVendorRow,
  'vendor_id' | 'event_id' | 'category' | 'vendor_name' | 'status' | 'total_cost_php'
> & {
  category_key?: string | null;
  transport_php?: number | null;
  food_allowance_php?: number | null;
  deposit_paid_php?: number | null;
  covers_plan_groups?: string[] | null;
  archived_at?: string | null;
  voided_by_fraud?: boolean | null;
  package_role?: string | null;
  event_vendor_package_id?: string | null;
  marketplace_vendor_id?: string | null;
  manual_vendor_id?: string | null;
  /** What ended a booking (`BOOKING_ENDS_EMBED`). */
  booking_ends?: BookedByPaymentRow['booking_ends'];
  date_answers?: BookedByPaymentRow['date_answers'];
  /** 🤝 Registered after the event (`readRegisteredAfter`). */
  registered_after?: boolean;
};

export type LineItemMoneyRow = {
  line_item_id: string;
  vendor_id: string;
  label: string;
  amount_php: number | string | null;
  due_date: string | null;
  /**
   * `event_vendor_line_items.is_change_delta` (migration 20271218458148).
   * TRUE = a settled change-order delta, billed ON TOP of the agreed price.
   * FALSE/absent = an itemisation line, billed IN PLACE OF it. Optional so a
   * fixture or a narrower select still typechecks; `splitVendorLines` reads
   * `=== true`, so absent means BREAKDOWN — today's meaning for every row that
   * already exists.
   */
  is_change_delta?: boolean | null;
};

export type PaymentMoneyRow = {
  payment_id: string;
  vendor_id: string;
  line_item_id: string | null;
  amount_php: number | string | null;
  paid_at: string;
  payment_refused_at?: string | null;
  /** Set once the supplier confirmed it arrived; a host-logged row with a supplier on Setnayan counts only then. */
  vendor_confirmed_at?: string | null;
  /** What the shop gave back of it (`lib/refunds-taken-off.ts`). */
  given_back_php?: number;
  before_refund?: BeforeRefund;
};

/**
 * `event_costs` — money the couple spends with NOBODY on the other side of it
 * (BA7). Two figures, because those are exactly the two the owner-locked
 * ledger columns need: what it cost (Agreed) and what has been handed over
 * (Paid); Owed is the difference. There is no payment log because there is no
 * counterparty to reconcile one with.
 */
export type EventCostMoneyRow = {
  cost_id: string;
  /** A `PLAN_GROUPS` id, or anything else — an unknown value buckets to `other`. */
  plan_group_id: string | null;
  label: string;
  amount_php: number | string | null;
  paid_php: number | string | null;
  due_date: string | null;
};

export type OrderMoneyRow = {
  order_id: string;
  description: string | null;
  service_key: string | null;
  requested_total_php: number | string | null;
  confirmed_total_php: number | string | null;
  status: string;
  /** Set on vendor-billing orders. Present so the payer can be discriminated. */
  vendor_profile_id?: string | null;
  /** The day the order was placed. Optional so a fixture need not carry it. */
  created_at?: string | null;
};

/**
 * ⚠ MONEY LEAK GUARD — `orders` holds BOTH sides of the marketplace.
 *
 * `booking-fee-lock.server.ts:129-160` writes the VENDOR's booking-fee charge
 * into `orders` stamped with the COUPLE's `event_id` (payer = the vendor's
 * `user_id`, `vendor_profile_id` set, `service_key` `vendor_`-prefixed). So a
 * naive `orders WHERE event_id = …` would print the vendor's 5%→1% fee inside
 * the couple's own budget.
 *
 * The discriminator is the shipped `vendor_` service-key convention — every
 * vendor-billing order uses it and no customer SKU does (customer keys are
 * UPPER_SNAKE like `SETNAYAN_AI`); it is the same prefix `lib/orders.ts`
 * `isVatInclusiveServiceKey` keys off, and it already carries a unit test.
 * Keyed off the prefix rather than the `vendor_profile_id` FK deliberately: a
 * future couple-payer flow for a vendor booking would legitimately carry the
 * FK, and must still reach the couple's ledger.
 */
export function isVendorPayerOrder(o: Pick<OrderMoneyRow, 'service_key'>): boolean {
  return typeof o.service_key === 'string' && o.service_key.startsWith('vendor_');
}

export type BenchmarkMoneyRow = {
  plan_group_id: string;
  benchmark_php: number | null;
};

export type MoneyInputs = {
  targetCentavos: number | null;
  vendors: VendorMoneyRow[];
  lineItems: LineItemMoneyRow[];
  payments: PaymentMoneyRow[];
  orders: OrderMoneyRow[];
  /**
   * BA7 · costs with no supplier. REQUIRED, not optional-defaulting-to-`[]`,
   * on purpose: a money source you can forget to pass is a money source that
   * silently reads ₱0, and this whole file exists because a budget page told a
   * couple ₱0 about money that was really there.
   */
  costs: EventCostMoneyRow[];
  /** From `buildVendorPricingLookup` — the vendor-authored catalogue half. */
  pricing: VendorPricingLookup;
  /**
   * `event_vendor_packages.total_locked_centavos` keyed by booking_id — the
   * fallback agreed total for an anchor row whose `total_cost_php` is NULL.
   */
  packageLockedCentavos: Map<string, number>;
  /** Active `budget_leaf_benchmarks` rows — drives `hasBenchmark`. §18.5 rule 5. */
  benchmarks: BenchmarkMoneyRow[];
  /** Plan-group ids in scope for this event, so unseeded leaves can be named. */
  scopePlanGroupIds?: string[];
  /**
   * Which sources actually answered. Omitted → `MONEY_READS_OK`: a caller that
   * hands the pure core its rows has, by construction, read them (every unit
   * fixture and the parity harness). `resolveEventMoney` — the one caller that
   * reaches a database — ALWAYS passes it, and `budget-read-is-honest.test.ts`
   * holds that.
   */
  reads?: MoneyReadStatus;
  /**
   * The instant "overdue" is measured against. Injected, never read from the
   * clock inside the core, so every due-date boundary (-1 · 0 · +1 · +7 · +8 ·
   * +30 · +31) is testable and the parity harness stays deterministic.
   * Omitted → `new Date()`, which is what `resolveEventMoney` passes anyway.
   */
  now?: Date;
};

// ── Small helpers ────────────────────────────────────────────────────────────


/** Setnayan order statuses that mean "the couple has agreed to this price". */
const ORDER_COMMITTED_STATUSES = new Set(['paid', 'fulfilled', 'awaiting_payment']);
/** …and the subset where the money has actually moved. */
const ORDER_PAID_STATUSES = new Set(['paid', 'fulfilled']);
/**
 * Applied but not yet approved. Per the SKU activation gate (activation is on
 * ADMIN APPROVAL, never on submission) this is NOT a commitment — it enters
 * `estimated` so the couple sees the number without being told they owe it.
 */
const ORDER_ESTIMATE_STATUSES = new Set(['submitted']);

// The bucket ids and their names live in `budget-buckets.ts`, which a browser component can read without this file's
// server reads coming along.
export { OTHER_BUCKET, SETNAYAN_BUCKET, bucketLabel };

const BUCKET_BY_CATEGORY = new Map<string, string>();
for (const group of PLAN_GROUPS) {
  for (const cat of group.categories) {
    if (!BUCKET_BY_CATEGORY.has(cat)) BUCKET_BY_CATEGORY.set(cat, group.id);
  }
}

/** plan-group id → the vendor categories it lists (empty for the entry-point cards). */
const CATEGORIES_BY_GROUP = new Map<string, readonly string[]>(
  PLAN_GROUPS.map((g) => [g.id as string, g.categories as readonly string[]]),
);

/**
 * Can `groupId` be the HOME of a row stamped `category`? True when the group
 * lists that category, or — for the five entry-point groups with an EMPTY
 * `categories` (stylist, live_band, …) — when the row is `misc`, which is the
 * only thing a row filed under one of them can be stamped
 * (`vendorCategoryForCostCategory`, `TILE_TO_CATEGORY`'s fallback).
 */
export function isHomeGroupFor(groupId: string, category: string | null): boolean {
  const cats = CATEGORIES_BY_GROUP.get(groupId);
  if (!cats || category == null) return false;
  return cats.length === 0 ? category === 'misc' : cats.includes(category);
}

/**
 * Which bucket a vendor's money lands in.
 *
 * ⚖ `covers_plan_groups` HAS TWO WRITERS THAT MEAN DIFFERENT THINGS BY IT, and
 * this is the one rule both satisfy (2026-09-21):
 *
 *   · `budget/cost-actions.ts` writes `[planGroupId]` — the category the couple
 *     picked for a cost, i.e. the row's HOME. Its `category` is stamped from
 *     that group (`vendorCategoryForCostCategory`: `categories[0]`, or `misc`),
 *     because a vendor category alone cannot always say which group it meant
 *     (`transportation` is listed by Bridal Car AND Logistics; five groups list
 *     nothing at all).
 *   · the Add-manually sheet and the workspace editor write the groups a
 *     supplier ALSO covers, and never their own — so `[0]` is somebody ELSE's
 *     category. Reading it as the bucket filed a reception venue that also
 *     covers catering under Catering (the only such row in prod, measured
 *     2026-09-21, had not been priced yet).
 *
 * So: a covered group is the bucket only when it could be the row's home
 * (`isHomeGroupFor`). The cost writer's group always is — it stamped the
 * category from it; an ALSO-covered group never is — it is a different
 * service. Otherwise the vendor category maps the bucket, which is the half
 * `checklist-budget.ts` used to throw away (R2, the ₱810,000 defect). Nothing
 * is ever skipped; an unmappable category falls into `'other'` and is still
 * counted.
 *
 * Residual, stated rather than hidden: a `misc` supplier that ALSO covers one
 * of the five category-less groups buckets there. Such a row's true home is
 * not expressible in `category` at all, so neither answer is provably right.
 */
export function bucketForVendor(
  // Minimal shape on purpose: BUD-3's checklist rows carry only these two
  // fields, and the whole point of that slice is that BOTH surfaces attribute
  // a vendor's money the same way. A wider parameter would have forced a
  // second mapping, which is the defect.
  v: Pick<VendorMoneyRow, 'covers_plan_groups' | 'category'>,
): string {
  const groups = Array.isArray(v.covers_plan_groups) ? v.covers_plan_groups : [];
  const category = (v.category ?? null) as string | null;
  const home = groups.find(
    (g) => typeof g === 'string' && g.length > 0 && isHomeGroupFor(g, category),
  );
  if (home) return home;
  return BUCKET_BY_CATEGORY.get(v.category as VendorCategory) ?? OTHER_BUCKET;
}

/** Every id a `MoneyBucket` may legitimately carry, so an unknown one is visible. */
const KNOWN_BUCKETS = new Set<string>([
  ...PLAN_GROUPS.map((g) => g.id as string),
  OTHER_BUCKET,
  SETNAYAN_BUCKET,
]);

/**
 * Which bucket a supplier-less cost lands in (BA7).
 *
 * `event_costs.plan_group_id` is TEXT — the taxonomy's home is
 * `wedding-plan-groups.ts` and a database enum would be a second copy of it
 * that can disagree. So an unrecognised id is possible, and it falls to
 * `'other'` rather than being dropped: the same rule `bucketForVendor` follows
 * one function below, and for the same reason — an unmappable category must
 * never make a peso disappear.
 */
export function bucketForCost(planGroupId: string | null | undefined): string {
  const id = typeof planGroupId === 'string' ? planGroupId.trim() : '';
  return id.length > 0 && KNOWN_BUCKETS.has(id) ? id : OTHER_BUCKET;
}

const toCentavos = (v: number | string | null | undefined): number => {
  if (v === null || v === undefined) return 0;
  const n = typeof v === 'number' ? v : Number(v);
  return Number.isFinite(n) ? Math.round(n * 100) : 0;
};
const toPhp = (centavos: number): number => Math.round(centavos) / 100;

/**
 * `orders.created_at` → the Manila CALENDAR day it was placed (`YYYY-MM-DD`).
 * The timestamp is UTC; an order placed at 07:00 in Manila is "yesterday" in
 * UTC, and a receipt dated the day before the couple bought it is wrong.
 */
function orderBookedDay(createdAt: string | null | undefined): string | null {
  if (typeof createdAt !== 'string' || createdAt.length === 0) return null;
  const t = Date.parse(createdAt);
  if (!Number.isFinite(t)) return null;
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Manila' }).format(new Date(t));
}

// ── The pure core ────────────────────────────────────────────────────────────

type WorkingLine = MoneyLine & {
  /** Integer centavos — the internal unit, so the invariant is exact. */
  amountC: number;
  paidC: number;
  owedC: number;
  /** Credit applied against this charge line (centavos, ≥ 0). */
  creditC: number;
};

type DueAcc = {
  overdueC: number;
  overdueCount: number;
  dueSoonC: number;
  dueSoonCount: number;
  upcomingC: number;
  upcomingCount: number;
  laterC: number;
  laterCount: number;
};

const emptyDueAcc = (): DueAcc => ({
  overdueC: 0,
  overdueCount: 0,
  dueSoonC: 0,
  dueSoonCount: 0,
  upcomingC: 0,
  upcomingCount: 0,
  laterC: 0,
  laterCount: 0,
});

const dueFromAcc = (a: DueAcc): MoneyDue => ({
  overduePhp: toPhp(a.overdueC),
  overdueCount: a.overdueCount,
  dueSoonPhp: toPhp(a.dueSoonC),
  dueSoonCount: a.dueSoonCount,
  upcomingPhp: toPhp(a.upcomingC),
  upcomingCount: a.upcomingCount,
  laterPhp: toPhp(a.laterC),
  laterCount: a.laterCount,
});

type BucketAcc = {
  committedC: number;
  paidC: number;
  owedC: number;
  overpaidC: number;
  estimatedC: number;
  due: DueAcc;
};

/**
 * Pure — no I/O. Every unit test and the parity harness drive THIS; the
 * exported `resolveEventMoney` is a thin fetch-then-delegate wrapper so the
 * arithmetic can be exercised without a database.
 */
export function computeEventMoney(inputs: MoneyInputs): EventMoney {
  const warnings: MoneyWarning[] = [];
  const lines: WorkingLine[] = [];

  let committedC = 0;
  let estimatedC = 0;
  let paidC = 0;
  let owedC = 0;
  let notTrackedC = 0;
  let overpaidC = 0;

  const buckets = new Map<string, BucketAcc>();
  const bucket = (id: string): BucketAcc => {
    let b = buckets.get(id);
    if (!b) {
      b = {
        committedC: 0,
        paidC: 0,
        owedC: 0,
        overpaidC: 0,
        estimatedC: 0,
        due: emptyDueAcc(),
      };
      buckets.set(id, b);
    }
    return b;
  };

  const pushLine = (
    l: Omit<
      WorkingLine,
      'amountPhp' | 'paidPhp' | 'stillOwedPhp' | 'daysUntilDue' | 'dueState' | 'bookedOn'
    > & { bookedOn?: string | null },
  ) => {
    const line: WorkingLine = {
      ...l,
      bookedOn: l.bookedOn ?? null,
      amountPhp: toPhp(l.amountC),
      paidPhp: toPhp(l.paidC),
      stillOwedPhp: toPhp(l.owedC),
      // Placeholders. The real values are stamped in section 3b, AFTER the
      // per-vendor settlement below has decided what is still owed on each
      // line — a milestone whose date passed but whose money was handed over
      // is settled, not overdue.
      daysUntilDue: null,
      dueState: 'none',
    };
    lines.push(line);
    return line;
  };

  // ── 1 · Which vendor rows are allowed to spend the couple's money ────────
  const liveVendors: VendorMoneyRow[] = [];
  let archivedC = 0;
  let archivedCount = 0;
  let fraudC = 0;
  let fraudCount = 0;
  let coveredC = 0;
  let coveredCount = 0;

  for (const v of inputs.vendors) {
    const rowMoneyC =
      toCentavos(v.total_cost_php) +
      toCentavos(v.transport_php) +
      toCentavos(v.food_allowance_php);

    // R8 — archived (rejected) vendors still spend the couple's money on six
    // surfaces today. They stop here, and they are NAMED, not silently
    // dropped (§18.5 rule 8).
    if (v.archived_at) {
      archivedCount += 1;
      archivedC += rowMoneyC;
      continue;
    }
    if (v.voided_by_fraud) {
      fraudCount += 1;
      fraudC += rowMoneyC;
      continue;
    }
    // R3 — the package cascade writes one `anchor` row plus one `covered` row
    // per bundled service. Counting all of them bills the package N+1 times.
    // `package_role` has been written since 20271009160000 and read by NOTHING.
    if (v.package_role === 'covered') {
      coveredCount += 1;
      coveredC += rowMoneyC;
      continue;
    }
    liveVendors.push(v);
  }

  if (archivedCount > 0) {
    warnings.push({
      code: 'archived_excluded',
      message:
        `${archivedCount} removed supplier${archivedCount === 1 ? '' : 's'} ` +
        `no longer count${archivedCount === 1 ? 's' : ''} toward your budget.`,
      amountPhp: toPhp(archivedC),
    });
  }
  if (fraudCount > 0) {
    warnings.push({
      code: 'fraud_voided_excluded',
      message: `${fraudCount} booking${fraudCount === 1 ? '' : 's'} voided for fraud were excluded.`,
      amountPhp: toPhp(fraudC),
    });
  }
  if (coveredCount > 0) {
    warnings.push({
      code: 'package_covered_zeroed',
      message:
        `${coveredCount} service${coveredCount === 1 ? '' : 's'} are already inside a ` +
        `package you booked — they are counted once, in the package price.`,
      amountPhp: toPhp(coveredC),
    });
  }

  const liveVendorIds = new Set(liveVendors.map((v) => v.vendor_id));
  // 📦 A payment on a line of a booked package counts on the package's main line, once.
  const mainLines = mainLinesOf(inputs.vendors);
  const lineItemsByVendor = new Map<string, LineItemMoneyRow[]>();
  for (const li of inputs.lineItems) {
    if (!liveVendorIds.has(li.vendor_id)) continue;
    const arr = lineItemsByVendor.get(li.vendor_id);
    if (arr) arr.push(li);
    else lineItemsByVendor.set(li.vendor_id, [li]);
  }
  const paymentsByVendor = new Map<string, CountedPayment<PaymentMoneyRow>[]>();
  for (const p of countedOnMainLine(inputs.payments, mainLines)) {
    if (!liveVendorIds.has(p.vendor_id) && mainLines.get(p.vendor_id) !== null) continue;
    const arr = paymentsByVendor.get(p.vendor_id);
    if (arr) arr.push(p);
    else paymentsByVendor.set(p.vendor_id, [p]);
  }

  // ── 2 · Setnayan-booked spend (R7's raw material) ────────────────────────
  // Today this lands in exactly ONE statistic on ONE page. Here it becomes
  // read-only LINE ROWS, so it is visible in every total, every bucket and
  // every export the moment BUD-2..BUD-8 wire their surface up.
  let vendorPayerC = 0;
  let vendorPayerCount = 0;
  for (const o of inputs.orders) {
    const amountC = toCentavos(o.confirmed_total_php ?? o.requested_total_php);
    if (amountC === 0) continue;
    // The vendor's booking fee is stamped with the couple's event_id but is
    // NOT the couple's money. See isVendorPayerOrder.
    if (isVendorPayerOrder(o)) {
      vendorPayerCount += 1;
      vendorPayerC += amountC;
      continue;
    }
    const label = o.description || o.service_key || 'Setnayan service';

    if (ORDER_COMMITTED_STATUSES.has(o.status)) {
      const isPaid = ORDER_PAID_STATUSES.has(o.status);
      pushLine({
        costKey: `order:${o.order_id}`,
        label,
        bucket: SETNAYAN_BUCKET,
        amountC,
        kind: 'committed',
        paidC: isPaid ? amountC : 0,
        owedC: isPaid ? 0 : amountC,
        creditC: 0,
        source: 'setnayan_order',
        sourceRef: o.order_id,
        vendorId: null,
        vendorName: null,
        readOnly: true,
        dueDate: null,
        bookedOn: orderBookedDay(o.created_at),
      });
      committedC += amountC;
      paidC += isPaid ? amountC : 0;
      owedC += isPaid ? 0 : amountC;
      const b = bucket(SETNAYAN_BUCKET);
      b.committedC += amountC;
      b.paidC += isPaid ? amountC : 0;
      b.owedC += isPaid ? 0 : amountC;
    } else if (ORDER_ESTIMATE_STATUSES.has(o.status)) {
      pushLine({
        costKey: `order:${o.order_id}`,
        label,
        bucket: SETNAYAN_BUCKET,
        amountC,
        kind: 'estimated',
        paidC: 0,
        owedC: 0,
        creditC: 0,
        source: 'setnayan_order',
        sourceRef: o.order_id,
        vendorId: null,
        vendorName: null,
        readOnly: true,
        dueDate: null,
        bookedOn: orderBookedDay(o.created_at),
      });
      estimatedC += amountC;
      bucket(SETNAYAN_BUCKET).estimatedC += amountC;
      warnings.push({
        code: 'order_not_yet_agreed',
        message: `"${label}" is applied for but not confirmed yet — shown as an estimate.`,
        amountPhp: toPhp(amountC),
        bucket: SETNAYAN_BUCKET,
      });
    }
    // draft / cancelled / refunded / lapsed → not money. Nothing is owed and
    // nothing was kept.
  }
  if (vendorPayerCount > 0) {
    warnings.push({
      code: 'vendor_payer_order_excluded',
      message:
        `${vendorPayerCount} vendor-billing charge${vendorPayerCount === 1 ? '' : 's'} on ` +
        `this event are the supplier's to pay, not yours — excluded.`,
      amountPhp: toPhp(vendorPayerC),
      bucket: SETNAYAN_BUCKET,
    });
  }

  // ── 2b · Money with NO supplier (BA7) ────────────────────────────────────
  // Rings, the marriage licence fee, tips, ang pao, the honeymoon. Before
  // `event_costs` these could not be recorded at all — every peso had to hang
  // off an `event_vendors` row — so a couple was recommended a rings budget by
  // this very page and given nowhere to write down buying the rings.
  //
  // Settled NET, exactly as a vendor is below, which is what keeps THE
  // INVARIANT exact for every sign of every input:
  //     max(0, c−p) + c ≡ max(0, p−c) + p
  // The couple's own money, so `readOnly: false` — they can edit and delete
  // it here, unlike a Setnayan order or a vendor's catalogue price.
  for (const c of inputs.costs) {
    const amountC = toCentavos(c.amount_php);
    const costPaidC = toCentavos(c.paid_php);
    if (amountC === 0 && costPaidC === 0) continue;

    const bucketId = bucketForCost(c.plan_group_id);
    const b = bucket(bucketId);
    const costOwedC = Math.max(0, amountC - costPaidC);
    const costOverpaidC = Math.max(0, costPaidC - amountC);
    const label = c.label?.trim() ? c.label.trim() : 'Cost';

    pushLine({
      costKey: `cost:${c.cost_id}`,
      label,
      bucket: bucketId,
      amountC,
      kind: 'committed',
      paidC: costPaidC,
      owedC: costOwedC,
      creditC: 0,
      source: 'event_cost',
      sourceRef: c.cost_id,
      // The two nulls ARE the fact this source exists to carry. A caller that
      // prints a supplier name per line prints nothing here, which is right:
      // nobody supplied it.
      vendorId: null,
      vendorName: null,
      readOnly: false,
      dueDate: c.due_date,
    });

    committedC += amountC;
    paidC += costPaidC;
    owedC += costOwedC;
    overpaidC += costOverpaidC;
    b.committedC += amountC;
    b.paidC += costPaidC;
    b.owedC += costOwedC;
    b.overpaidC += costOverpaidC;

    if (costOverpaidC > 0) {
      warnings.push({
        code: 'overpaid_cost',
        message:
          `You have recorded paying more for "${label}" than it cost — ` +
          `check the amount or raise the total.`,
        amountPhp: toPhp(costOverpaidC),
        bucket: bucketId,
      });
    }
  }

  const wentBack: Record<string, number> = {};
  // ── 3 · Vendor spend ─────────────────────────────────────────────────────
  for (const v of liveVendors) {
    const bucketId = bucketForVendor(v);
    const b = bucket(bucketId);
    const myLineItems = lineItemsByVendor.get(v.vendor_id) ?? [];
    const myPayments = paymentsByVendor.get(v.vendor_id) ?? [];
    const pricing = inputs.pricing.get(v.vendor_id);
    const priceSource: VendorPriceSource = pricing?.priceSource ?? 'manual';
    const controlled: VendorControlledLineItem[] = pricing?.items ?? [];
    const isCommitted = isBookedStatus(v.status as string); // the one booked reader (L5 · C2)

    // Money actually handed over. `event_vendor_payments` is the itemized log;
    // `event_vendors.deposit_paid_php` is the legacy single-number field.
    //
    // ⚠ R6's proposed backfill (deposit_paid_php → payments) would DOUBLE-COUNT
    //   on live data: on prod event 947e7bab… all three deposits (₱67,500 /
    //   ₱24,000 / ₱20,000 = ₱111,500) already exist as payment rows of exactly
    //   the same amount on exactly the same vendors. So the itemized log WINS
    //   whenever it exists; the legacy field is a fallback, never additive.
    //   The rule itself lives in `lib/paid-to-vendor.ts` (DEPOSIT-TRUTH) so the
    //   workspace, the vendor summary and the admin dispute queue ask the same
    //   question this does instead of re-deriving it.
    // 🚫 A payment the supplier refused (`payment_refused_at`) is not money handed over (owner 3 Dec 2026, SIMPLEST
    //    BUDGET answer 2). It stays in the log, so the legacy field still does not stand in; it counts ₱0.
    // ✅ …and a payment the host LOGGED with a supplier on Setnayan is not paid until that supplier confirms it (owner
    //    6 Dec 2026). A supplier the host added (no `marketplace_vendor_id`) has nobody to confirm: the log counts.
    const supplierConfirms = Boolean(v.marketplace_vendor_id);
    const countedPayments = myPayments.filter((p) => paymentCounts(p, supplierConfirms));
    const ownCount = myPayments.filter((p) => !p.logged_on).length;
    const paymentsC = countedPayments.reduce((acc, p) => acc + (p.logged_on ? 0 : toCentavos(p.amount_php)), 0);
    const depositC = toCentavos(v.deposit_paid_php);
    const vendorPaidC = paidOnBookingCentavos(myPayments, v.deposit_paid_php, supplierConfirms);
    const wentBackPhp = givenBackPhp(myPayments);
    if (wentBackPhp > 0) wentBack[v.vendor_id] = wentBackPhp;
    if (ownCount > 0 && depositC > paymentsC) {
      warnings.push({
        code: 'unreconciled_deposit',
        message:
          `${v.vendor_name}'s recorded payment is larger than the payments logged ` +
          `against them — the payment log is what we count.`,
        amountPhp: toPhp(depositC - paymentsC),
        vendorId: v.vendor_id,
        vendorName: v.vendor_name,
        bucket: bucketId,
      });
    }

    // ── The price. Precedence is preserved from lib/budget.ts (~:636-645) —
    //    catalogue items win, manual line items add on top, the legacy
    //    headline is the fallback — with two corrections:
    //
    //    R4 · a locked PACKAGE bills the AGREED total (event_vendors
    //         .total_cost_php on the anchor row, or the booking's
    //         total_locked_centavos), never Σ replacement_value_centavos of
    //         its items — those are inclusions, and they bill optional /
    //         conditional items the couple never bought.
    //    R12 · the branch test is `!== 0`, not `> 0`. With `> 0` a credit-only
    //         manual line is silently discarded on a package vendor, and
    //         credits exceeding charges revert a vendor to their stale headline.
    // ── A CHANGE RIDES ON THE AGREED TOTAL, IT NEVER REPLACES IT ────────────
    // Owner 2026-09-09: "Both, shown separately." A settled change-order delta
    // and the couple's own itemisation share one table and mean opposite
    // things — an itemisation stands IN PLACE OF the supplier's price, a change
    // rides ON TOP of it. `is_change_delta` is what tells them apart, and
    // `resolveAgreedTotal` is the ONE cascade (shared with `lib/budget.ts`'s
    // two readers, which used to hand-copy it and had drifted).
    //
    // ⚠ `manualC` is now Σ of the BREAKDOWN lines ONLY. Feeding it every line
    // is precisely the defect: a −₱15,000 change on a ₱100,000 supplier landed
    // in the `manualC !== 0` branch below and reported −₱15,000.
    const { breakdown: breakdownLines, changes: changeLines } = splitVendorLines(myLineItems);
    const manualC = breakdownLines.reduce((acc, li) => acc + toCentavos(li.amount_php), 0);
    const changesC = changeLines.reduce((acc, li) => acc + toCentavos(li.amount_php), 0);
    const headlineC = toCentavos(v.total_cost_php);
    const controlledC = controlled.reduce((acc, it) => acc + toCentavos(it.amount_php), 0);
    const isPackageAnchor = isPackageAnchorRow(v, priceSource);
    // Booked, and no total was agreed: priced as an estimate and settled like a supplier not booked yet, so nothing is
    // owed and a recorded payment is counted without ever reading as overpaid.
    const noTotal = Boolean(pricing?.noAgreedTotal);
    const listingEstimate = priceSource === 'service' && controlledC !== 0 && (!isCommitted || noTotal);

    const packageLocked = inputs.packageLockedCentavos.get(v.event_vendor_package_id ?? '') ?? 0;
    const agreed = resolveAgreedTotal({
      headline: headlineC,
      catalogue: controlledC,
      breakdown: manualC,
      changes: changesC,
      isPackageAnchor,
      packageLocked,
      listingEstimate,
      agreedTotalStands: pricing?.agreedTotalStands,
    });

    const priceC = agreed.pricePart;
    const useLineItems = agreed.billBreakdown;
    let priceKind: MoneySource = 'vendor_headline';
    let priceLabel = v.vendor_name;
    let priceRef = v.vendor_id;
    let priceReadOnly = false;

    // The LABELS still branch — only the arithmetic was shared out. Each arm
    // below reproduces exactly the wording it always used.
    if (isPackageAnchor) {
      priceKind = 'vendor_package';
      priceLabel = `${v.vendor_name} — package`;
      priceReadOnly = true;
      if (headlineC === 0 && packageLocked === 0) {
        warnings.push({
          code: 'package_total_missing',
          message: `${v.vendor_name}'s booked package has no agreed total recorded.`,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          bucket: bucketId,
        });
      }
    } else if (listingEstimate) {
      // §18.1: a marketplace service's published `starting_price_php` is an
      // ESTIMATE until the vendor is contracted.
      priceKind = 'vendor_service_listing';
      priceLabel = `${v.vendor_name} — from their listed price`;
      priceRef = controlled[0]!.source_id;
      priceReadOnly = true;
    } else if (controlledC !== 0) {
      priceKind = priceSource === 'service' ? 'vendor_service_listing' : 'vendor_package';
      priceLabel = `${v.vendor_name} — from their catalogue`;
      priceRef = controlled[0]!.source_id;
      priceReadOnly = true;
    }
    // Otherwise the price is the breakdown itself (priceC === 0, no price row)
    // or the legacy headline — both keep the defaults above.

    const kind: MoneyKind = isCommitted && !noTotal ? 'committed' : 'estimated';
    const vendorLines: WorkingLine[] = [];

    if (priceC !== 0) {
      vendorLines.push(
        pushLine({
          costKey: `vendor:${v.vendor_id}:price`,
          label: priceLabel,
          bucket: bucketId,
          amountC: priceC,
          kind,
          paidC: 0,
          owedC: 0,
          creditC: 0,
          source: priceKind,
          sourceRef: priceRef,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          readOnly: priceReadOnly,
          dueDate: null,
        }),
      );
    }
    if (useLineItems) {
      for (const li of breakdownLines) {
        const c = toCentavos(li.amount_php);
        if (c === 0) continue;
        vendorLines.push(
          pushLine({
            costKey: `line:${li.line_item_id}`,
            label: li.label,
            bucket: bucketId,
            amountC: c,
            kind,
            paidC: 0,
            owedC: 0,
            creditC: 0,
            source: 'vendor_line_item',
            sourceRef: li.line_item_id,
            vendorId: v.vendor_id,
            vendorName: v.vendor_name,
            readOnly: false,
            dueDate: li.due_date,
          }),
        );
      }
    }

    // ── THE CHANGE, AS ITS OWN LINE — in EVERY branch, never gated ──────────
    // This loop is deliberately OUTSIDE `useLineItems`. That flag answers "does
    // the couple's itemisation stand in for the price?", which has nothing to do
    // with whether a change the two of them agreed should be shown. Gating it
    // would drop a settled delta on a catalogue-priced or listing-priced
    // supplier — silently, and only for some suppliers, which is the worst
    // shape a money bug can have.
    //
    // 🔑 These rows ARE the second half of the owner's ruling. `agreed.agreed`
    // is `pricePart + breakdownPart + changesPart`, so the total on screen and
    // the lines under it are the same arithmetic — there is no second number to
    // keep in step.
    for (const li of changeLines) {
      const c = toCentavos(li.amount_php);
      if (c === 0) continue;
      vendorLines.push(
        pushLine({
          costKey: `line:${li.line_item_id}`,
          label: li.label,
          bucket: bucketId,
          amountC: c,
          kind,
          paidC: 0,
          owedC: 0,
          creditC: 0,
          source: 'vendor_change_delta',
          sourceRef: li.line_item_id,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          readOnly: false,
          dueDate: li.due_date,
        }),
      );
    }

    // R5 — transport + crew meals. Merkado and the checklist count these;
    // `/budget` cannot see them at all (`lib/budget.ts:568` names only
    // total_cost_php). They are emitted as their OWN lines with their own
    // source, so §18.6 owner-decision #1 ("is Committed = package + transport
    // + crew meals?") can be answered by re-reading `sources[]` — nobody ever
    // needs to re-compute the total to change the answer.
    const transportC = toCentavos(v.transport_php);
    if (transportC !== 0) {
      vendorLines.push(
        pushLine({
          costKey: `vendor:${v.vendor_id}:transport`,
          label: `${v.vendor_name} — transportation`,
          bucket: bucketId,
          amountC: transportC,
          kind,
          paidC: 0,
          owedC: 0,
          creditC: 0,
          source: 'vendor_transport',
          sourceRef: v.vendor_id,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          readOnly: false,
          dueDate: null,
        }),
      );
    }
    // `crew_meal_covered = true` already NULLs the allowance at write time, so
    // no extra branch is needed here.
    const crewMealC = toCentavos(v.food_allowance_php);
    if (crewMealC !== 0) {
      vendorLines.push(
        pushLine({
          costKey: `vendor:${v.vendor_id}:crew_meal`,
          label: `${v.vendor_name} — crew meals`,
          bucket: bucketId,
          amountC: crewMealC,
          kind,
          paidC: 0,
          owedC: 0,
          creditC: 0,
          source: 'vendor_crew_meal',
          sourceRef: v.vendor_id,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          readOnly: false,
          dueDate: null,
        }),
      );
    }

    // ── Not booked yet → the money is an ESTIMATE (§18.5 rule 3) ───────────
    const byHand = isCommitted && !v.marketplace_vendor_id && !(v as { package_role?: string | null }).package_role && !isPackageAnchor && vendorLines.length === 0;
    const noPriceStored = v.total_cost_php == null;
    // 🎁 ₱0 typed as the price (a friend's gift) is a price: they stand in the list at ₱0, never as "no agreed total yet".
    if (byHand && !noPriceStored) {
      vendorLines.push(
        pushLine({
          costKey: `vendor:${v.vendor_id}:price`, label: priceLabel, bucket: bucketId, amountC: 0, kind, paidC: 0, owedC: 0, creditC: 0,
          source: priceKind, sourceRef: priceRef, vendorId: v.vendor_id, vendorName: v.vendor_name, readOnly: false, dueDate: null,
        }),
      );
    }
    // ✍️ A supplier added by hand, paid before any price was typed (walk, 1 Jan 2027: "₱5,000 paid past what was agreed"
    // where nothing was agreed): booked by that payment, with no total yet, as a shop booked without one.
    const noPriceTyped = byHand && noPriceStored && vendorPaidC > 0;
    const unpriced = noTotal || noPriceTyped;
    if (!isCommitted || unpriced) {
      const estC = vendorLines.reduce((acc, l) => acc + l.amountC, 0);
      estimatedC += estC;
      b.estimatedC += estC;
      if (unpriced) {
        warnings.push({
          code: 'committed_without_price',
          message: `${v.vendor_name} is booked, with no agreed total yet.`,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          bucket: bucketId,
        });
      }

      if (vendorPaidC > 0) {
        // Money handed to a vendor the couple hasn't marked as booked. The
        // PAID amount is real and must be counted; the rest of their quote
        // stays an estimate. Committing the whole quote here would tell the
        // couple they owe money nobody has agreed to.
        pushLine({
          costKey: `vendor:${v.vendor_id}:paid-unbooked`,
          label: `${v.vendor_name} — already paid`,
          bucket: bucketId,
          amountC: vendorPaidC,
          kind: 'committed',
          paidC: vendorPaidC,
          owedC: 0,
          creditC: 0,
          source: 'vendor_unbooked_payment',
          sourceRef: v.vendor_id,
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          readOnly: true,
          dueDate: null,
        });
        committedC += vendorPaidC;
        paidC += vendorPaidC;
        b.committedC += vendorPaidC;
        b.paidC += vendorPaidC;
        // A booking that ended says so where it stands; "not yet" would be wrong.
        if (!unpriced && !bookingEnded(v)) warnings.push({
          code: 'payment_without_commitment',
          message:
            `You've paid ${v.vendor_name} but they aren't marked as booked yet — ` +
            `only the amount you paid is counted.`,
          amountPhp: toPhp(vendorPaidC),
          vendorId: v.vendor_id,
          vendorName: v.vendor_name,
          bucket: bucketId,
        });
      }
      continue;
    }

    // ── Booked → real money. Settle credits, then payments ────────────────
    const vendorCommittedC = vendorLines.reduce((acc, l) => acc + l.amountC, 0);

    if (vendorCommittedC === 0 && vendorPaidC === 0 && vendorLines.length === 0) {
      warnings.push({
        code: 'committed_without_price',
        message: `${v.vendor_name} is booked but has no price recorded yet.`,
        vendorId: v.vendor_id,
        vendorName: v.vendor_name,
        bucket: bucketId,
      });
    }
    if (vendorCommittedC < 0) {
      warnings.push({
        code: 'net_credit_vendor',
        message:
          `${v.vendor_name}'s credits are larger than their charges — ` +
          `they owe you the difference.`,
        amountPhp: toPhp(-vendorCommittedC),
        vendorId: v.vendor_id,
        vendorName: v.vendor_name,
        bucket: bucketId,
      });
    }

    // The HEADLINE settlement is per-vendor and NET, which is what makes the
    // invariant exact for every sign of every input:
    //     committed + overpaid === paid + stillOwed
    // (max(0, c−p) + c ≡ max(0, p−c) + p for all real c, p.)
    // 🤝 Registered after the event: what is not logged is not tracked, so it is not owed. Whichever price won above.
    const vendorUntrackedC = v.registered_after ? Math.max(0, vendorCommittedC - vendorPaidC) : 0;
    notTrackedC += vendorUntrackedC;
    const vendorOwedC = Math.max(0, vendorCommittedC - vendorPaidC) - vendorUntrackedC;
    const vendorOverpaidC = Math.max(0, vendorPaidC - vendorCommittedC);
    committedC += vendorCommittedC;
    paidC += vendorPaidC;
    owedC += vendorOwedC;
    overpaidC += vendorOverpaidC;
    b.committedC += vendorCommittedC;
    b.paidC += vendorPaidC;
    b.owedC += vendorOwedC;
    b.overpaidC += vendorOverpaidC;

    if (vendorOverpaidC > 0 && vendorCommittedC >= 0) {
      warnings.push({
        code: 'overpaid_vendor',
        message:
          `${v.vendor_name} has been paid more than their recorded total — ` +
          `check the amount or add the missing line.`,
        amountPhp: toPhp(vendorOverpaidC),
        vendorId: v.vendor_id,
        vendorName: v.vendor_name,
        bucket: bucketId,
      });
    }

    // ── Per-line decomposition (display only; the headline above is
    //    authoritative). Credits cancel charges first, then payments carrying
    //    a `line_item_id` retire that milestone, then anything unattributed
    //    (catalogue-item payments stash `vc:`/`pkg:` refs and land with
    //    line_item_id = NULL — R13) spills over the remaining charges in
    //    order. Honest per-line "still owed" without R13's schema fix, which
    //    is BUD-8's. ──────────────────────────────────────────────────────
    const charges = vendorLines.filter((l) => l.amountC > 0);
    let creditPool = vendorLines
      .filter((l) => l.amountC < 0)
      .reduce((acc, l) => acc - l.amountC, 0);
    for (const l of charges) {
      if (creditPool <= 0) break;
      const take = Math.min(l.amountC, creditPool);
      l.creditC += take;
      creditPool -= take;
    }

    const byLineItemId = new Map<string, WorkingLine>();
    for (const l of charges) {
      if (l.source === 'vendor_line_item') byLineItemId.set(l.sourceRef, l);
    }
    const spread = (amountOf: (p: (typeof countedPayments)[number]) => number) => {
      const paid = new Map(charges.map((l) => [l, 0]));
      let pool = 0;
      for (const p of countedPayments) {
        const c = amountOf(p);
        if (c === 0) continue;
        const target = p.line_item_id ? byLineItemId.get(p.line_item_id) : undefined;
        if (target) paid.set(target, paid.get(target)! + c);
        else pool += c;
      }
      // Only when the itemized log is empty does the legacy single-number field
      // stand in — never additive (see the double-count note above).
      if (ownCount === 0 && depositC > 0) pool += depositC;

      // A payment attributed to one line can itself exceed it; spill the excess.
      const cap = (l: WorkingLine) => Math.max(0, l.amountC - l.creditC);
      for (const l of charges) {
        pool += Math.max(0, paid.get(l)! - cap(l));
        paid.set(l, Math.min(paid.get(l)!, cap(l)));
      }
      for (const l of charges) {
        const take = Math.max(0, Math.min(cap(l) - paid.get(l)!, pool));
        paid.set(l, paid.get(l)! + take);
        pool -= take;
      }
      return paid;
    };
    for (const [l, c] of spread(keptCentavos)) l.paidC = c;
    // 💸 Covered before the shop gave money back, and not any more: its day went with the money ("To agree").
    if (countedPayments.some((p) => p.before_refund)) {
      const then = spread((p) => (p.before_refund ? toCentavos(p.before_refund.php) : p.vendor_confirmed_at ? keptCentavos(p) : 0));
      for (const l of charges) {
        if (!l.dueDate || then.get(l)! < l.amountC - l.creditC || l.paidC >= l.amountC - l.creditC) continue;
        l.dueDate = null;
        l.toAgree = true;
      }
    }
    for (const l of vendorLines) {
      l.owedC = v.registered_after ? 0 : Math.max(0, l.amountC - l.creditC - l.paidC);
      if (v.registered_after) l.notTracked = true;
      l.paidPhp = toPhp(l.paidC);
      l.stillOwedPhp = toPhp(l.owedC);
    }
  }

  // 📦 A line whose package has no main line here: what was paid on it is said as its own row, never dropped or guessed at.
  for (const v of inputs.vendors) {
    if (mainLines.get(v.vendor_id) !== null) continue;
    const linePaidC = paidToVendorCentavos(paymentsByVendor.get(v.vendor_id) ?? [], null, Boolean(v.marketplace_vendor_id));
    if (linePaidC <= 0) continue;
    const bucketId = bucketForVendor(v);
    const b = bucket(bucketId);
    pushLine({
      costKey: `vendor:${v.vendor_id}:paid-unbooked`,
      label: `${v.vendor_name} — already paid`,
      bucket: bucketId,
      amountC: linePaidC,
      kind: 'committed',
      paidC: linePaidC,
      owedC: 0,
      creditC: 0,
      source: 'vendor_unbooked_payment',
      sourceRef: v.vendor_id,
      vendorId: v.vendor_id,
      vendorName: v.vendor_name,
      readOnly: true,
      dueDate: null,
    });
    committedC += linePaidC;
    paidC += linePaidC;
    b.committedC += linePaidC;
    b.paidC += linePaidC;
  }

  // ── 3b · The dated ledger — what is late, and what is about to be ────────
  //
  // Runs AFTER every vendor's settlement above, because "overdue" is a claim
  // about money STILL OWED, not about a date. A milestone that came and went
  // and was paid is `settled`; only a date that passed with money outstanding
  // is `overdue`.
  //
  // The bands come from `paymentDueState` in lib/setnayan-ai-triggers.ts —
  // the same function GRD-01 filters on. That is the whole point: the number
  // this page prints and the number that email names are computed by one
  // definition, so they cannot drift.
  const now = inputs.now ?? new Date();
  const dueTotal = emptyDueAcc();
  let overdueLines = 0;
  for (const l of lines) {
    // An estimate has no milestone to miss — nobody has agreed to pay it, so
    // it can never be late (§18.5 rule 3, applied to dates instead of pesos).
    if (l.kind === 'estimated' || !l.dueDate) continue;
    const d = daysUntilDue(l.dueDate, now);
    l.daysUntilDue = Number.isFinite(d) ? d : null;
    if (l.owedC <= 0) {
      l.dueState = 'settled';
      continue;
    }
    if (!Number.isFinite(d)) continue; // unparseable date → 'none', never late
    const state = paymentDueState(d);
    l.dueState = state;
    const b = bucket(l.bucket).due;
    switch (state) {
      case 'overdue':
        dueTotal.overdueC += l.owedC;
        dueTotal.overdueCount += 1;
        b.overdueC += l.owedC;
        b.overdueCount += 1;
        overdueLines += 1;
        break;
      case 'due_soon':
        dueTotal.dueSoonC += l.owedC;
        dueTotal.dueSoonCount += 1;
        b.dueSoonC += l.owedC;
        b.dueSoonCount += 1;
        break;
      case 'upcoming':
        dueTotal.upcomingC += l.owedC;
        dueTotal.upcomingCount += 1;
        b.upcomingC += l.owedC;
        b.upcomingCount += 1;
        break;
      case 'later':
        dueTotal.laterC += l.owedC;
        dueTotal.laterCount += 1;
        b.laterC += l.owedC;
        b.laterCount += 1;
        break;
    }
  }
  if (overdueLines > 0) {
    // NAMED, not merely counted — a bare figure is one a caller can forget to
    // read, which is the same silence this file exists to end.
    //
    // ⚠ BE HONEST ABOUT WHAT THIS REACHES TODAY. Measured 2026-09-02 against
    // origin/main: `EventMoney.warnings` has NO renderer on any surface —
    // `grep -rn '\.warnings' app lib` finds one hit and it belongs to the
    // vendor canvas, not to this type. So this sentence is not yet in front of
    // a couple; the thing that actually reaches a human today is GRD-01, which
    // now fires on overdue. The warning is emitted so the surface that wires
    // `due` up gets the wording with it, rather than re-inventing it.
    warnings.push({
      code: 'payment_overdue',
      message:
        `${overdueLines} payment${overdueLines === 1 ? '' : 's'} ` +
        `${overdueLines === 1 ? 'is' : 'are'} past ${overdueLines === 1 ? 'its' : 'their'} ` +
        `due date and still showing as unpaid.`,
      amountPhp: toPhp(dueTotal.overdueC),
    });
  }

  // ── 4 · Buckets ──────────────────────────────────────────────────────────
  const benchmarkByGroup = new Map<string, number | null>();
  for (const bm of inputs.benchmarks) benchmarkByGroup.set(bm.plan_group_id, bm.benchmark_php);

  const byBucket: MoneyBucket[] = Array.from(buckets.entries())
    .map(([id, x]) => {
      const bm = benchmarkByGroup.get(id);
      return {
        bucketId: id,
        label: bucketLabel(id),
        committedPhp: toPhp(x.committedC),
        paidPhp: toPhp(x.paidC),
        stillOwedPhp: toPhp(x.owedC),
        overpaidPhp: toPhp(x.overpaidC),
        estimatedPhp: toPhp(x.estimatedC),
        // §18.5 rule 5 — a leaf with a NULL benchmark is UNKNOWN, not ₱0.
        hasBenchmark: bm !== null && bm !== undefined,
        benchmarkPhp: bm ?? null,
        due: dueFromAcc(x.due),
      };
    })
    .sort((a, b2) => {
      const diff = b2.committedPhp + b2.estimatedPhp - (a.committedPhp + a.estimatedPhp);
      return diff !== 0 ? diff : a.label.localeCompare(b2.label);
    });

  // Name the unseeded leaves. 12 of 26 benchmark leaves are NULL — including
  // Ceremony Venue, a Tier-2 category — and they currently contribute ₱0 to
  // the buffer, silently. A caller can now print "no typical price yet".
  const scope = new Set<string>([...(inputs.scopePlanGroupIds ?? []), ...buckets.keys()]);
  const unseeded: string[] = [];
  for (const id of scope) {
    if (id === SETNAYAN_BUCKET || id === OTHER_BUCKET) continue;
    const bm = benchmarkByGroup.get(id);
    if (bm === null || bm === undefined) unseeded.push(id);
  }
  unseeded.sort();
  if (unseeded.length > 0) {
    warnings.push({
      code: 'benchmark_unseeded',
      message:
        `No typical price is published yet for ${unseeded.length} ` +
        `categor${unseeded.length === 1 ? 'y' : 'ies'} — ` +
        `${unseeded.length === 1 ? 'it shows' : 'they show'} as unknown, not ₱0.`,
      bucketIds: unseeded,
    });
  }

  // ── 5 · Provenance ───────────────────────────────────────────────────────
  const sourceAcc = new Map<string, MoneySourceNote>();
  for (const l of lines) {
    const meta = SOURCE_META[l.source];
    const key = `${l.source}:${l.kind}`;
    let note = sourceAcc.get(key);
    if (!note) {
      note = {
        source: l.source,
        label: meta.label,
        table: meta.table,
        kind: l.kind,
        amountPhp: 0,
        rowCount: 0,
        // An estimated line is ALWAYS an estimate regardless of its table —
        // that is the whole point of §18.5 rule 2.
        isEstimate: meta.isEstimate || l.kind === 'estimated',
      };
      sourceAcc.set(key, note);
    }
    note.amountPhp += l.amountPhp;
    note.rowCount += 1;
  }
  const sources = Array.from(sourceAcc.values())
    .map((s) => ({ ...s, amountPhp: Math.round(s.amountPhp * 100) / 100 }))
    .sort((a, b2) => b2.amountPhp - a.amountPhp);

  const targetPhp = inputs.targetCentavos !== null ? inputs.targetCentavos / 100 : null;
  const committed = toPhp(committedC);
  const overBudgetBy = targetPhp !== null ? committed - targetPhp : 0;

  const money: EventMoney = {
    reads: inputs.reads ?? MONEY_READS_OK,
    targetPhp,
    estimated: toPhp(estimatedC),
    committed,
    paid: toPhp(paidC),
    stillOwed: toPhp(owedC),
    overpaid: toPhp(overpaidC),
    notTracked: toPhp(notTrackedC),
    // §18.5 rule 4 — the ONE meaning, said in exactly one place.
    isOverBudget: targetPhp !== null && overBudgetBy > 0,
    overBudgetByPhp: Math.max(0, Math.round(overBudgetBy * 100) / 100),
    due: dueFromAcc(dueTotal),
    byBucket,
    lines: lines.map(stripWorking),
    sources,
    warnings,
    ...(Object.keys(wentBack).length > 0 ? { givenBackPhp: wentBack } : {}),
  };

  const violation = checkMoneyInvariant(money);
  if (violation) money.warnings.push({ code: 'invariant_violation', message: violation });
  return money;
}

const SOURCE_META: Record<
  MoneySource,
  { label: string; table: string; isEstimate: boolean }
> = {
  setnayan_order: {
    label: 'Booked with Setnayan',
    table: 'orders',
    isEstimate: false,
  },
  vendor_package: {
    label: 'Package price you booked',
    table: 'event_vendors.total_cost_php (package anchor)',
    isEstimate: false,
  },
  vendor_service_listing: {
    label: "Supplier's listed starting price",
    table: 'vendor_services.starting_price_php',
    isEstimate: true,
  },
  vendor_line_item: {
    label: 'Your itemized costs',
    table: 'event_vendor_line_items',
    isEstimate: false,
  },
  vendor_change_delta: {
    label: 'Changes agreed after you booked',
    table: 'event_vendor_line_items (is_change_delta)',
    isEstimate: false,
  },
  vendor_headline: {
    label: 'Supplier totals you recorded',
    table: 'event_vendors.total_cost_php',
    isEstimate: false,
  },
  vendor_transport: {
    label: 'Transportation',
    table: 'event_vendors.transport_php',
    isEstimate: false,
  },
  vendor_crew_meal: {
    label: 'Crew meals',
    table: 'event_vendors.food_allowance_php',
    isEstimate: false,
  },
  vendor_unbooked_payment: {
    label: 'Paid to suppliers not yet booked',
    table: 'event_vendor_payments',
    isEstimate: false,
  },
  event_cost: {
    label: 'Costs with no supplier',
    table: 'event_costs',
    isEstimate: false,
  },
};

function stripWorking(l: WorkingLine): MoneyLine {
  const { amountC: _a, paidC: _p, owedC: _o, creditC: _c, ...rest } = l;
  void _a;
  void _p;
  void _o;
  void _c;
  return rest;
}

/**
 * THE INVARIANT — `committed + overpaid === paid + stillOwed + notTracked`.
 *
 * Returns null when the totals reconcile, or a human-readable description of
 * the discrepancy. Never throws: a render must not die because the arithmetic
 * drifted — it must SAY so (that is exactly the defect this file exists to
 * kill). Callers get it as an `invariant_violation` warning; the unit suite
 * asserts it on every fixture and a mutation test proves the assertion bites.
 *
 * ⚠ §18.5 rule 6 writes this as "Committed = Paid + Still owed + Overpaid".
 *   That form is mis-signed — see the file header.
 */
export function checkMoneyInvariant(money: EventMoney): string | null {
  const lhs = Math.round((money.committed + money.overpaid) * 100);
  const rhs = Math.round((money.paid + money.stillOwed + (money.notTracked ?? 0)) * 100);
  if (lhs === rhs) return null;
  return (
    `Budget totals do not reconcile: committed ${formatPhp(money.committed)} + overpaid ` +
    `${formatPhp(money.overpaid)} ≠ paid ${formatPhp(money.paid)} + still owed ${formatPhp(money.stillOwed)} ` +
    `(off by ${formatCentavosPhp(Math.abs(lhs - rhs))}).`
  );
}

// ── The I/O wrapper ──────────────────────────────────────────────────────────

const VENDOR_BASE_SELECT =
  // 🔒 total_cost_php · transport_php · food_allowance_php · deposit_paid_php are NOT selectable on a user session
  //    (#5936) — they are merged in from event_vendor_money_read (readBookingMoney) below.
  'vendor_id,public_id,event_id,category,vendor_name,contact_email,contact_phone,status,' +
  'category_key,covers_plan_groups,' +
  'archived_at,voided_by_fraud,package_role,notes,created_at,marketplace_vendor_id,manual_vendor_id,' +
  'event_vendor_package_id';
const VENDOR_SELECT = `${VENDOR_BASE_SELECT},${BOOKING_ENDS_EMBED}`;

/** PostgREST's "relation does not exist" — graceful-degrade, same as lib/budget.ts. */
function isMissingRelation(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01';
}
/** PostgREST's "column does not exist" — a migration hasn't landed in this env. */
function isMissingColumn(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42703';
}

/** An empty list, NAMED — so "unknown renders as none" is greppable below. */
function noRows<T>(): T[] {
  return [];
}

type SelectResult = { data: unknown; error: { code?: string; message?: string } | null };

/**
 * The rows of one select — or `null` when it was REFUSED.
 *
 * 🛑 NEVER `[]` FOR A REFUSAL. `data ?? []` is the line that made a failed read
 * indistinguishable from an empty table; returning `null` makes the caller say
 * out loud what a refusal means, and `resolveEventMoney` says it in `reads`.
 */
function rowsOrRefused<T>(
  res: SelectResult,
  onRefused: (error: unknown) => void,
  opts: { missingRelationIsEmpty?: boolean } = {},
): T[] | null {
  if (res.error) {
    if (opts.missingRelationIsEmpty && isMissingRelation(res.error)) return [];
    onRefused(res.error);
    return null;
  }
  return Array.isArray(res.data) ? (res.data as T[]) : [];
}

/**
 * THE resolver. Every surface that prints a peso asks this and nothing else.
 *
 * Read-only: it issues SELECTs and returns arithmetic. It writes nothing,
 * caches nothing, and never throws on a missing table or column — a budget
 * page that renders a warning is strictly better than one that 500s.
 *
 * ⚖ AND IT SAYS WHICH SOURCES ANSWERED (`EventMoney.reads`, B0 · 2026-10-08).
 * A refused select is not an empty table. Read `reads` — or `knownMoneyTotals`
 * — before printing a total or a zero-state.
 */
export async function resolveEventMoney(
  supabase: SupabaseClient,
  eventId: string,
): Promise<EventMoney> {
  const [eventRes, vendorsRes, lineItemsRes, paymentsRes, ordersRes, benchmarksRes, costsRes, moneyRes, vatRatePct, registered] =
    await Promise.all([
      // SEC-2b: events_host, not events — estimated_budget_centavos is
      // SELECT-denied to `authenticated` on the base table by 20271008731642.
      supabase
        .from('events_host')
        .select('event_id, estimated_budget_centavos')
        .eq('event_id', eventId)
        .maybeSingle(),
      supabase
        .from('event_vendors')
        .select(VENDOR_SELECT)
        .eq('event_id', eventId)
        .order('created_at', { ascending: true }),
      supabase
        .from('event_vendor_line_items')
        .select('line_item_id,vendor_id,label,amount_php,due_date,is_change_delta')
        .eq('event_id', eventId)
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: true }),
      supabase
        .from('event_vendor_payments')
        .select('payment_id,vendor_id,line_item_id,amount_php,paid_at,payment_refused_at,vendor_confirmed_at')
        .eq('event_id', eventId)
        .order('paid_at', { ascending: false }),
      // R7 — the "booked with us" half. Today this reaches exactly one stat on
      // one page; here it becomes ledger rows.
      supabase
        .from('orders')
        .select(
          'order_id,description,service_key,requested_total_php,confirmed_total_php,status,vendor_profile_id,created_at',
        )
        .eq('event_id', eventId),
      supabase
        .from('budget_leaf_benchmarks')
        .select('plan_group_id, benchmark_php')
        .eq('is_active', true),
      // BA7 — the couple's own costs, the half with no supplier to hang on.
      supabase
        .from('event_costs')
        .select('cost_id,plan_group_id,label,amount_php,paid_php,due_date')
        .eq('event_id', eventId)
        .order('created_at', { ascending: true }),
      // 🔒 #5936 — the booking amounts' one door. A refusal here refuses the supplier rows (never ₱0).
      readBookingMoney(supabase, eventId).then(
        (money) => ({ money, error: null as unknown }),
        (error: unknown) => ({ money: null, error }),
      ),
      // A Setnayan order counts at what the couple pays, VAT included, as on Orders (owner, 25 Dec 2026).
      getEffectiveVatRatePct(supabase),
      // 🤝 The bookings registered after the event owe nothing.
      readRegisteredAfter(supabase, { eventId }),
    ]);

  // ── WHICH SOURCES ANSWERED (B0 · 2026-10-08) ─────────────────────────────
  // Supabase resolves with `{ error }`; it does not throw. Every `data ?? []`
  // that used to sit here turned a REFUSED select into "no rows", and the page
  // then said ₱0 / "nothing yet" to a couple who had rows. `rowsOrRefused`
  // returns `null` for a refusal instead — the type forces each caller below to
  // say what a refusal means — and `reads` carries the answer to the render.
  const refused = (table: string, error: unknown) =>
    logQueryError(`resolveEventMoney (${table})`, error, { event_id: eventId }, 'graceful_degrade');

  // Migration-drift fallback: the vendor SELECT names columns added late
  // (voided_by_fraud, package_role). On an un-migrated env PostgREST 42703s
  // the WHOLE query, which would zero the budget rather than degrade it.
  let vendorRows: VendorMoneyRow[] | null;
  if (vendorsRes.error && isMissingColumn(vendorsRes.error)) {
    // Not `select('*')`: the five booking amounts are read only through the reader (#5936); since migration B (20271343340931) closes them per column, `*` is refused outright.
    const retry = await supabase
      .from('event_vendors')
      .select('vendor_id,public_id,event_id,category,vendor_name,contact_email,contact_phone,status,notes,created_at,marketplace_vendor_id,manual_vendor_id')
      .eq('event_id', eventId)
      .order('created_at', { ascending: true });
    vendorRows = rowsOrRefused<VendorMoneyRow>(retry, (e) => refused('event_vendors', e));
  } else {
    vendorRows = rowsOrRefused<VendorMoneyRow>(vendorsRes, (e) => refused('event_vendors', e));
  }
  if (moneyRes.error) {
    refused('event_vendor_money_read', moneyRes.error);
    vendorRows = null;
  } else if (registered === null) {
    vendorRows = null; // logged by its reader; a total that might ask for money nobody owes is not shown
  } else if (vendorRows && moneyRes.money) {
    vendorRows = (mergeBookingMoney(vendorRows, moneyRes.money) as unknown as VendorMoneyRow[]).map((v) => ({ ...v, registered_after: registered.has(v.vendor_id) }));
  }

  const lineItemRows = rowsOrRefused<LineItemMoneyRow>(lineItemsRes, (e) =>
    refused('event_vendor_line_items', e),
  );
  const loggedRows = rowsOrRefused<PaymentMoneyRow>(paymentsRes, (e) =>
    refused('event_vendor_payments', e),
  );
  // 💸 With what the shops gave back; a refused read of it refuses the supplier rows like any other.
  const paymentRows = loggedRows && (await refundsTakenOff(loggedRows));
  // 💳 BOOKED IF PAID (owner 2026-10-20): a hand-added supplier with a recorded
  // payment is committed money, not an estimate — the one resolver, applied to
  // the rows before anything reads their status (lib/booked-by-payment.ts).
  // A refused payments read leaves every row at its stored status.
  if (vendorRows && paymentRows) vendorRows = withBookedByPayment(vendorRows, paymentRows);
  // A MISSING relation is an ANSWER, not a refusal: on an environment where the
  // table has not been migrated in, there are provably no rows to lose, and a
  // budget page that renders without the source is strictly better than one
  // that 500s. Every OTHER error on these two is a refusal.
  const orderRows = rowsOrRefused<OrderMoneyRow>(ordersRes, (e) => refused('orders', e), {
    missingRelationIsEmpty: true,
  });
  // BA7's table — same rule as `orders` above.
  const costRows = rowsOrRefused<EventCostMoneyRow>(costsRes, (e) => refused('event_costs', e), {
    missingRelationIsEmpty: true,
  });
  // Benchmarks feed `hasBenchmark` and nothing a couple owes. A refusal leaves
  // every leaf at "no typical price yet" — already the honest unknown (§18.5
  // rule 5) — so it is logged and is not one of the three money reads.
  const benchmarks =
    rowsOrRefused<BenchmarkMoneyRow>(benchmarksRes, (e) => refused('budget_leaf_benchmarks', e), {
      missingRelationIsEmpty: true,
    }) ?? noRows();
  if (eventRes.error) refused('events_host', eventRes.error);

  // The vendor-authored catalogue half — reuse the shipped resolver rather
  // than re-deriving package / service pricing (Rule 0: extend, never re-draw).
  // It decides a supplier's AGREED figure, so a throw here fails the supplier
  // read rather than quietly pricing every package at its fallback.
  let pricingRefused = false;
  const pricing =
    vendorRows === null
      ? (new Map() as VendorPricingLookup)
      : await buildVendorPricingLookup(
          supabase,
          eventId,
          vendorRows as unknown as EventVendorRow[],
        ).catch((e: unknown) => {
          pricingRefused = true;
          refused('supplier pricing lookup', e);
          return new Map() as VendorPricingLookup;
        });

  // R4's fallback — the agreed total locked at booking time, for an anchor row
  // whose total_cost_php was never written.
  const bookingIds = Array.from(
    new Set(
      (vendorRows ?? noRows<VendorMoneyRow>())
        .map((v) => v.event_vendor_package_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );
  const packageLockedCentavos = new Map<string, number>();
  let packagesRefused = false;
  if (bookingIds.length > 0) {
    const res = await supabase
      .from('event_vendor_packages')
      .select('booking_id, total_locked_centavos, status')
      .in('booking_id', bookingIds);
    const packageRows = rowsOrRefused<{
      booking_id: string;
      total_locked_centavos: number | string | null;
      status: string;
    }>(res, (e) => refused('event_vendor_packages', e));
    if (packageRows === null) packagesRefused = true;
    for (const row of packageRows ?? noRows()) {
      if (row.status !== 'locked') continue;
      packageLockedCentavos.set(row.booking_id, Number(row.total_locked_centavos ?? 0));
    }
  }

  // ONE refusal anywhere in the supplier set fails the whole group, and the
  // group then contributes NOTHING: a supplier row drawn without its payments
  // reads "₱0 paid", which is not a partial truth, it is a wrong one.
  const suppliersOk =
    vendorRows !== null &&
    lineItemRows !== null &&
    paymentRows !== null &&
    !pricingRefused &&
    !packagesRefused;
  const reads: MoneyReadStatus = {
    suppliers: suppliersOk ? 'ok' : 'failed',
    orders: orderRows !== null ? 'ok' : 'failed',
    costs: costRows !== null ? 'ok' : 'failed',
  };

  const targetCentavos =
    (eventRes.data as { estimated_budget_centavos?: number | null } | null)
      ?.estimated_budget_centavos ?? null;

  const homeTiles = Object.fromEntries((suppliersOk ? (vendorRows ?? []) : []).flatMap((v) => {
    const tile = homeTileForRow(v);
    return tile ? [[v.vendor_id, tile]] : [];
  }));
  const money = computeEventMoney({
    targetCentavos: targetCentavos === null ? null : Number(targetCentavos),
    // Unknown renders as none — and `reads` is what says it is unknown.
    vendors: suppliersOk ? (vendorRows ?? noRows()) : noRows(),
    lineItems: suppliersOk ? (lineItemRows ?? noRows()) : noRows(),
    payments: suppliersOk ? (paymentRows ?? noRows()) : noRows(),
    // Supplier amounts above are never touched: they are not Setnayan orders.
    orders: (orderRows ?? noRows<OrderMoneyRow>()).map((o) => ({ ...o, confirmed_total_php: orderTotalShown(o, vatRatePct) })),
    costs: costRows ?? noRows(),
    pricing: suppliersOk ? pricing : (new Map() as VendorPricingLookup),
    packageLockedCentavos,
    benchmarks,
    reads,
    // The clock enters here and nowhere else — the core stays deterministic.
    now: new Date(),
  });
  return { ...money, homeTiles };
}

/**
 * `resolveEventMoney`, for a caller that RENDERS: it never rejects. A throw
 * (the network died mid-flight, a helper blew up) comes back as an `EventMoney`
 * whose three reads are all `'failed'`, so the page has one shape to switch on
 * instead of a `.catch(() => null)` that then falls back to some other
 * arithmetic — which is how a failure came to look like a small, tidy budget.
 *
 * `resolveEventMoney` itself keeps rejecting, on purpose: its other callers
 * (the export route, the Home lens, the AI snapshot) each already decide what a
 * throw means for them, and none of them reads `reads` yet.
 */
export async function resolveEventMoneySettled(
  supabase: SupabaseClient,
  eventId: string,
): Promise<EventMoney> {
  try {
    return await resolveEventMoney(supabase, eventId);
  } catch (e) {
    logQueryError('resolveEventMoneySettled', e, { event_id: eventId }, 'graceful_degrade');
    return unreadEventMoney();
  }
}

/** The `EventMoney` of a ledger nobody managed to read. Every figure is unknown. */
export function unreadEventMoney(): EventMoney {
  return computeEventMoney({
    targetCentavos: null,
    vendors: [],
    lineItems: [],
    payments: [],
    orders: [],
    costs: [],
    pricing: new Map() as VendorPricingLookup,
    packageLockedCentavos: new Map(),
    benchmarks: [],
    reads: MONEY_READS_FAILED,
  });
}

/**
 * What a summary may STATE about this ledger (BUDGET_PAGE_2026-10-08 §2,
 * "Honest reads"). The one reading of `EventMoney` that cannot print a figure
 * nobody measured:
 *
 *   · `agreedPhp` / `paidPhp` are `null` — UNKNOWN, never 0 — the moment any
 *     source was refused, because both are sums over all three and a sum with a
 *     term missing is not a smaller answer, it is a wrong one;
 *   · `owedAtLeastPhp` is what is owed across the sources that DID answer. When
 *     `partial` it is a floor ("₱994,400+"), and it is still worth saying: a
 *     couple must not lose sight of a payment that is due because an unrelated
 *     read failed.
 */
export type KnownMoneyTotals = {
  agreedPhp: number | null;
  paidPhp: number | null;
  owedAtLeastPhp: number;
  /** A source was refused: the two `null`s above are unknown, and owed is a floor. */
  partial: boolean;
};

export function knownMoneyTotals(money: EventMoney): KnownMoneyTotals {
  const partial = !moneyReadsAllOk(money);
  return {
    agreedPhp: partial ? null : money.committed,
    paidPhp: partial ? null : money.paid,
    owedAtLeastPhp: money.stillOwed,
    partial,
  };
}

/** What is still owed to one supplier, from the same lines. null = the suppliers' money could not be read. */
export function owedPhpOf(money: EventMoney | null, vendorId: string): number | null {
  // A refused supplier read is unknown, never ₱0 owed.
  if (!money || money.reads.suppliers !== 'ok') return null;
  return money.lines.reduce((sum, l) => (l.kind === 'committed' && l.vendorId === vendorId ? sum + l.stillOwedPhp : sum), 0);
}

/** What was paid to one supplier, booked or not, from the same lines. null = the suppliers' money could not be read. */
export function paidPhpOf(money: EventMoney | null, vendorId: string): number | null {
  if (!money || money.reads.suppliers !== 'ok') return null;
  return money.lines.reduce((sum, l) => (l.kind === 'committed' && l.vendorId === vendorId ? sum + l.paidPhp : sum), 0);
}

/**
 * 🔢 The bookings with money still owed, from the one resolved ledger: committed lines only (an estimate owes nothing),
 * the same lines `stillOwed` sums. The Suppliers tab marks these "to pay" (owner 6 Dec 2026).
 */
export function owedVendorIdsOf(money: EventMoney | null): ReadonlySet<string> {
  const ids = new Set<string>();
  for (const l of money?.lines ?? []) if (l.kind === 'committed' && l.vendorId && l.stillOwedPhp > 0) ids.add(l.vendorId);
  return ids;
}

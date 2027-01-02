import { withFirstPaymentAnswer } from './first-payment-answer';
import { readRegisteredAfter } from './registered-after';
import type { SupabaseClient } from '@supabase/supabase-js';
import { paidOnBookingCentavos } from './paid-to-vendor';
import { givenBackPhp, keptPhp, reopenedByRefund, type BeforeRefund } from './refunds-taken-off';
import { refundsTakenOff } from './refunds-taken-off-read';
import { countedOnMainLine, mainLinesOf, type CountedPayment, type PackageLineFacts } from './package-money';
import { readLinePayments } from './package-line-payments';
import { VENDOR_CATEGORY_LABEL, type EventVendorRow } from './vendors';
import { BOOKING_ENDS_EMBED, endedForNow, withBookedByPayment, type PaymentFact } from './booked-by-payment';
import { isBookedStatus } from './booked-status';
import { mergeBookingMoney, readBookingMoney } from './event-vendor-money';
import {
  VENDOR_PACKAGE_ITEM_SELECT,
  keptItemRows,
  type VendorPackageItemRow,
} from './vendor-packages';
import {
  readPricingSnapshot,
  snapshotChargeLines,
} from './package-pricing-snapshot';
import { bookedPackageItems } from './package-agreed-copy';
import {
  resolveAgreedTotal,
  splitVendorLines,
  sumAmountPhp,
} from './agreed-total-and-its-changes';

export type LineItemRow = {
  line_item_id: string;
  event_id: string;
  vendor_id: string;
  label: string;
  amount_php: number;
  due_date: string | null;
  sort_order: number;
  created_at: string;
  /**
   * `event_vendor_line_items.is_change_delta` (migration 20271218458148).
   * FALSE/absent = a BREAKDOWN line, which stands in for the supplier's
   * headline. TRUE = a settled change-order delta, which RIDES ON TOP of it.
   * Owner 2026-09-09: "Both, shown separately."
   *
   * Optional in the TYPE because two other modules build `LineItemRow`-shaped
   * rows from their own narrower selects; `splitVendorLines` reads `=== true`,
   * so an absent value keeps today's meaning.
   */
  is_change_delta?: boolean | null;
};

export type PaymentRow = {
  payment_id: string;
  event_id: string;
  vendor_id: string;
  line_item_id: string | null;
  amount_php: number;
  paid_at: string;
  method: string | null;
  reference: string | null;
  notes: string | null;
  created_at: string;
  /** Set when the supplier says this payment never reached them (20271222394035). */
  payment_refused_at?: string | null;
  /** Set when the supplier confirms it arrived (20270202160006). Until then the hosts may remove it (3 Dec 2026). */
  vendor_confirmed_at?: string | null;
  /** The first payment: its "Not received" stands on the booking (`withFirstPaymentAnswer`). */
  is_deposit_record?: boolean | null;
  /** What the shop gave back of it (`lib/refunds-taken-off.ts`). The row keeps the amount that was logged. */
  given_back_php?: number;
  before_refund?: BeforeRefund;
};

/** What was paid on one booking. A payment on a line of a booked package counts on its main line (`lib/package-money.ts`). */
function paidOn(vendor: EventVendorRow, payments: readonly CountedPayment<PaymentRow>[], mainLine: string | null): Pick<VendorBudgetSummary, 'paidTotal' | 'countedOnMainLine'> {
  if (mainLine && payments.length > 0) return { paidTotal: 0, countedOnMainLine: true };
  return { paidTotal: paidOnBookingCentavos(payments, vendor.deposit_paid_php, vendor.marketplace_vendor_id != null) / 100 };
}

/**
 * Read-only vendor-controlled line item surfaced on the budget page when
 * the host has contracted a marketplace vendor that has published pricing
 * (either vendor_packages with vendor_package_items, or vendor_services
 * with a starting_price_php for the vendor's category).
 *
 * Owner directive 2026-05-22: "budget should be entered by vendor. but if
 * there is no vendor account, we can place it manually." This type is the
 * "entered by vendor" half — sourced from the marketplace's vendor-side
 * pricing surfaces, not from event_vendor_line_items (which the host owns).
 *
 * Distinct from LineItemRow above (which the host writes to) so the UI
 * can render them differently (no Delete button on vendor-controlled
 * items, terracotta accent vs. cream) and so payment-logging UX can
 * reference them via a synthetic id ("pkg:<item_id>" or "svc:<service_id>")
 * even though they don't live in event_vendor_line_items.
 */
export type VendorControlledLineItem = {
  /** Synthetic ID — `pkg:<vendor_package_items.item_id>` or `svc:<vendor_services.vendor_service_id>` */
  source_id: string;
  /** 'package' = from vendor_package_items, 'service' = from vendor_services */
  source_kind: 'package' | 'service';
  label: string;
  amount_php: number;
  /** What a listed price is for one of ("guest", "hour", the shop's own word). Absent = the price of the whole. */
  per?: string;
  /** Vendor's name on this item — surfaced as a small badge in the UI */
  vendor_business_name: string;
};

export type VendorPriceSource = 'manual' | 'package' | 'service' | 'pending';

/**
 * The budget lines a locked package booking is ACTUALLY made of.
 *
 * This used to list EVERY `vendor_package_items` row minus `removed_item_ids`
 * — the same bug class the booking receipt already fixed: an optional ADD-ON
 * (`is_default_included = FALSE`, never inside `total_price_centavos`) showed
 * at its replacement value as a cost nobody paid, and every FOLLOW-UP (forced
 * to `is_default_included = FALSE` by the DB CHECK) landed as a cost even when
 * its parent option was never picked and the line was never shown.
 *
 * The truthful budget = the KEPT BASE LINES (`keptItemRows`, the one shared
 * definition of "lines that survived customization") at their included values,
 * PLUS the CHARGED PICKS AND EXTRA HOURS from the pricing snapshot at their
 * FROZEN lock-time deltas (`snapshotChargeLines` — the same itemisation the
 * receipt and vendor workspace render). Legacy bookings with no snapshot show
 * base lines only, exactly as they were priced. Pure, so the rule is testable
 * without a database.
 */
export function packageBudgetLineItems(args: {
  items: ReadonlyArray<VendorPackageItemRow>;
  /** The booking's raw `customizations_json` column, whatever shape it holds. */
  customizationsJson: unknown;
  vendorBusinessName: string;
}): VendorControlledLineItem[] {
  const cj = args.customizationsJson as { removed_item_ids?: unknown } | null;
  const removedItemIds = Array.isArray(cj?.removed_item_ids)
    ? (cj!.removed_item_ids as unknown[]).filter((v): v is string => typeof v === 'string')
    : [];

  const base: VendorControlledLineItem[] = keptItemRows(args.items, removedItemIds).map(
    (it) => ({
      source_id: `pkg:${it.item_id}`,
      source_kind: 'package' as const,
      label: it.service_description || it.canonical_service,
      // vendor_package_items.replacement_value_centavos is BIGINT centavos;
      // convert to PHP for the budget snapshot's NUMERIC PHP semantics.
      amount_php: Number(it.replacement_value_centavos) / 100,
      vendor_business_name: args.vendorBusinessName,
    }),
  );

  // Charged picks + extra hours, at the deltas frozen at lock. ₱0 picks are in
  // the delivery list on the receipt, but a budget tracks MONEY — only lines
  // with an amount belong here.
  const charges: VendorControlledLineItem[] = snapshotChargeLines(
    readPricingSnapshot(args.customizationsJson),
  )
    .filter((line) => line.amountCentavos > 0)
    .map((line) => ({
      source_id: `pkgcharge:${line.key}`,
      source_kind: 'package' as const,
      label: line.detail ? `${line.label} — ${line.detail}` : line.label,
      amount_php: line.amountCentavos / 100,
      vendor_business_name: args.vendorBusinessName,
    }));

  return [...base, ...charges];
}

export type VendorBudgetSummary = {
  vendor: EventVendorRow;
  lineItems: LineItemRow[];
  payments: PaymentRow[];
  itemizedTotal: number;
  /**
   * The agreed price BEFORE any change agreed after the lock — `basePart` of
   * `resolveAgreedTotal`, so `itemizedTotal === agreedBeforeChanges + Σ change
   * lines` by construction (the same expression, not a second sum). The card
   * prints it above the "Changes since you booked" lines so a couple sees the
   * ₱100,000 they agreed, the −₱15,000 beside it, and the ₱85,000 it now is —
   * owner 2026-09-09, "Both, shown separately".
   */
  agreedBeforeChanges: number;
  /** On a line of a booked package: 0 once a payment is logged there, for it counts on the main line (`countedOnMainLine`). */
  paidTotal: number;
  countedOnMainLine?: boolean;
  remaining: number;
  /** 🤝 Registered after the event (`lib/registered-after.ts`): `remaining` is 0 and nothing here is called paid. */
  notTracked?: boolean;
  /**
   * False when the PAYMENTS read was refused.
   *
   * 🔑 `paidTotal` is then 0 and `remaining` becomes the FULL itemised total —
   * so the card told a couple who had paid ₱150,000 of ₱200,000 that they had
   * paid nothing and still owed all of it. A wrong number about money is the
   * worst version of "a failed read rendered as a fact": it is not a missing
   * list, it is a demand.
   *
   * Only the vendor row's own error was ever checked (`vendorRes.error`);
   * payments and line items were `?? []`, which cannot tell a refusal from a
   * couple who genuinely has not paid yet.
   *
   * ⚠ False means UNKNOWN, not zero. A caller that treats it as zero has
   * reintroduced the defect.
   */
  paymentsMeasured: boolean;
  /** False when the LINE ITEMS read was refused — `itemizedTotal` then silently
   * falls back to the headline figure, which is a different number. */
  lineItemsMeasured: boolean;
  /**
   * Where this vendor's pricing comes from. Drives the UI on the budget
   * card:
   *  - 'manual': legacy host-entered line items only. Off-platform /
   *    pre-marketplace vendors hit this path.
   *  - 'package': vendor has a vendor_packages booking on this event.
   *    `vendorControlledItems` carries the read-only items.
   *  - 'service': vendor has no package on this event but has a published
   *    vendor_services row for this category. `vendorControlledItems`
   *    carries a single synthetic "Service fee" row.
   *  - 'pending': marketplace vendor, host has contracted them, but
   *    vendor hasn't published any pricing yet. UI renders a polite
   *    "ask the vendor to send their pricing" CTA.
   */
  priceSource: VendorPriceSource;
  /** Read-only line items sourced from the vendor's published catalog. */
  vendorControlledItems: VendorControlledLineItem[];
  /** The agreed total stands: the hosts' lines break it down and never change it (`buildVendorPricingLookup`). */
  agreedTotalStands?: boolean;
  /** Booked, and no total was agreed: `itemizedTotal` and `remaining` are 0 and mean "not agreed", never "free" or "paid". */
  noAgreedTotal?: boolean;
  /** With no agreed total: the listed price, or what the hosts' own lines add up to. An estimate. 0 = nothing to go on. */
  estimatePhp?: number;
};

export type BudgetSnapshot = {
  vendors: VendorBudgetSummary[];
  totals: {
    budget: number;
    paid: number;
    remaining: number;
    upcomingDueAmount: number;
    upcomingDueCount: number;
  };
};

/** Paid, and open again because the shop gave the money back: it has no day to be called due on. */
const openAgain = (li: Pick<LineItemRow, 'line_item_id' | 'amount_php'>, payments: readonly PaymentRow[]) =>
  reopenedByRefund(Number(li.amount_php), payments.filter((p) => p.line_item_id === li.line_item_id && !p.payment_refused_at)) !== null;

/**
 * A single still-owed milestone with a due date — one row in the budget
 * page's live "next coming payments" list. `remainingPhp` is the unpaid
 * portion after payments matched to this line; `dueDate` is an ISO date
 * (YYYY-MM-DD). Past-due-but-unpaid milestones are included (they sort to
 * the top) so the host sees what's overdue, not just what's ahead.
 */
export type UpcomingPayment = {
  /** Stable React key — the line_item_id. */
  key: string;
  vendorId: string;
  vendorName: string;
  label: string;
  /** Full milestone amount (PHP). */
  amountPhp: number;
  /** Still-owed portion after payments logged against this line (PHP). */
  remainingPhp: number;
  /** ISO date the payment is due (YYYY-MM-DD). */
  dueDate: string;
};

/**
 * Serializable summary the live payment-progress card renders: the three
 * headline totals, the whole-number percent paid, and the soonest unpaid
 * milestones. Produced by buildBudgetLiveSummary — see there for the
 * derivation rules.
 */
export type BudgetLiveSummary = {
  /** Total amount to pay — sum of every vendor's itemized total (PHP). */
  budget: number;
  /** Total paid so far across all vendors (PHP). */
  paid: number;
  /** Outstanding balance, budget − paid floored at 0 (PHP). */
  remaining: number;
  /** Whole-number percent of budget paid (0–100); 0 when budget is 0. */
  percentPaid: number;
  /** Soonest unpaid milestones with a due date, earliest first. */
  upcoming: UpcomingPayment[];
};

/**
 * Collapse a BudgetSnapshot into the serializable shape the live
 * payment-progress card renders. Pure (no I/O) so it runs both during the
 * server render of the budget page AND inside the realtime refetch server
 * action — one definition, identical math on both paths.
 *
 * `upcoming` lists host-entered line items (event_vendor_line_items) that
 * still owe money and carry a due_date, earliest first. Per-line "still
 * owed" is computed exactly the way renderBudgetIcs does it — payments
 * matched by line_item_id — so the card, the .ics export, and the per-vendor
 * cards all agree on what's outstanding. Vendor-controlled catalog items and
 * the legacy headline total_cost_php have no due dates, so they feed the
 * totals but never appear in the upcoming list.
 */
export function buildBudgetLiveSummary(
  snapshot: BudgetSnapshot,
  limit = 5,
): BudgetLiveSummary {
  const { budget, paid, remaining } = snapshot.totals;
  const percentPaid =
    budget > 0 ? Math.min(100, Math.round((paid / budget) * 100)) : 0;

  const upcoming: UpcomingPayment[] = [];
  for (const s of snapshot.vendors) {
    if (s.noAgreedTotal) continue; // nothing is owed on it
    for (const li of s.lineItems) {
      if (!li.due_date) continue;
      const amount = Number(li.amount_php);
      const paidForLine = s.payments
        .filter((p) => p.line_item_id === li.line_item_id && !p.payment_refused_at)
        .reduce((acc, p) => acc + keptPhp(p), 0);
      const remainingForLine = amount - paidForLine;
      if (remainingForLine <= 0 || openAgain(li, s.payments)) continue;
      upcoming.push({
        key: li.line_item_id,
        vendorId: s.vendor.vendor_id,
        vendorName: s.vendor.vendor_name,
        label: li.label,
        amountPhp: amount,
        remainingPhp: remainingForLine,
        dueDate: li.due_date,
      });
    }
  }
  // Earliest due first — overdue milestones (dates in the past) naturally
  // sort to the top so the host sees them before what's merely upcoming.
  upcoming.sort((a, b) => a.dueDate.localeCompare(b.dueDate));

  return {
    budget,
    paid,
    remaining,
    percentPaid,
    upcoming: upcoming.slice(0, limit),
  };
}

/**
 * Per-vendor lookup table mapping event_vendors.vendor_id to the vendor's
 * marketplace identity + pricing source. Built once per fetchBudgetSnapshot
 * call by joining event_vendors → vendor_profiles → vendor_packages /
 * vendor_services. Used to decide whether each per-vendor card renders
 * vendor-controlled items, falls back to host-manual entry, or shows the
 * "pending vendor pricing" empty state.
 */
export type VendorPricingLookup = Map<
  string,
  {
    priceSource: VendorPriceSource;
    items: VendorControlledLineItem[];
    /** Booked with an agreed total, which stands: no listed price in `items`. Hand it to `resolveAgreedTotal`. */
    agreedTotalStands?: boolean;
    /** Booked with no agreed total and no package: a listed price in `items` is an estimate, and nothing is owed. */
    noAgreedTotal?: boolean;
    /** The package's total locked at booking, for a row whose own total was never written. */
    packageLockedPhp?: number;
  }
>;

/**
 * Graceful-degrade Postgres lookup. When a table doesn't exist yet (code
 * 42P01) — e.g. before the vendor_packages migration has been applied to
 * prod — return an empty fallback so the budget page keeps rendering.
 * Matches the pattern established by PR #380 and noted in
 * [[feedback_setnayan_latest_spec_priority]].
 */
function isMissingRelation(error: { code?: string } | null | undefined): boolean {
  return error?.code === '42P01';
}

/**
 * A shop on Setnayan, booked with an agreed total: that total stands, whether or not the shop lists a price, and the
 * hosts' lines only break it down. Asked here, once, for every reader of the lookup. A supplier the hosts typed by hand
 * is never asked: there the hosts' own lines are the price.
 */
function agreedTotalStands(ev: EventVendorRow): boolean {
  return ev.marketplace_vendor_id !== null && isBookedStatus(ev.status) && Number(ev.total_cost_php ?? 0) !== 0;
}

/** A shop on Setnayan, booked, and no total was agreed. The part a package covers is not one: its price is the package's. */
function noAgreedTotal(ev: EventVendorRow): boolean {
  return (
    ev.marketplace_vendor_id !== null && isBookedStatus(ev.status) && Number(ev.total_cost_php ?? 0) === 0 &&
    !(ev as PackagePart).package_role
  );
}

/** A listed price that is for one guest, one hour or one of something, never for the whole event. */
function listedPer(svc: { pricing_basis: string | null; unit_word: string | null }): string | undefined {
  if (svc.pricing_basis === 'per_pax') return 'guest';
  if (svc.pricing_basis === 'per_hour') return 'hour';
  return svc.pricing_basis === 'per_unit' ? svc.unit_word?.trim() || 'unit' : undefined;
}

type PackagePart = { package_role?: string | null; event_vendor_package_id?: string | null };

/** The row that carries a booked package's agreed total. One answer for the ledger, the event snapshot and the supplier's page. */
export function isPackageAnchorRow(ev: PackagePart, priceSource: VendorPriceSource): boolean {
  return ev.package_role === 'anchor' || (priceSource === 'package' && Boolean(ev.event_vendor_package_id));
}

/** One booking's figures, for the event snapshot and the supplier's page alike. */
function bookingFigures(
  vendor: EventVendorRow,
  pricing: ReturnType<VendorPricingLookup['get']>,
  lineItems: LineItemRow[],
  paidTotal: number,
): Pick<VendorBudgetSummary, 'itemizedTotal' | 'agreedBeforeChanges' | 'remaining' | 'agreedTotalStands' | 'noAgreedTotal' | 'estimatePhp'> {
  // A service inside a package is counted once, in the package's price (as on the ledger).
  if ((vendor as PackagePart).package_role === 'covered') return { itemizedTotal: 0, agreedBeforeChanges: 0, remaining: 0 };
  const items = pricing?.items ?? [];
  const { breakdown, changes } = splitVendorLines(lineItems);
  // ── A CHANGE RIDES ON THE AGREED TOTAL (owner 2026-09-09): one cascade, shared with `lib/budget-truth.ts`.
  const headline = Number(vendor.total_cost_php ?? 0);
  const agreed = resolveAgreedTotal({
    headline,
    catalogue: items.reduce((acc, item) => acc + item.amount_php, 0),
    breakdown: sumAmountPhp(breakdown),
    changes: sumAmountPhp(changes),
    isPackageAnchor: isPackageAnchorRow(vendor as PackagePart, pricing?.priceSource ?? 'manual'),
    packageLocked: pricing?.packageLockedPhp ?? 0,
    listingEstimate: Boolean(pricing?.noAgreedTotal) && items.length > 0,
    agreedTotalStands: pricing?.agreedTotalStands,
  });
  if (pricing?.noAgreedTotal) {
    return { itemizedTotal: 0, agreedBeforeChanges: 0, remaining: 0, noAgreedTotal: true, estimatePhp: Math.max(0, agreed.agreed) };
  }
  // A package's agreed total stands the same way: what the couple adds breaks it down.
  const packageStands = agreed.baseSource === 'package' && (headline !== 0 || (pricing?.packageLockedPhp ?? 0) !== 0);
  return {
    itemizedTotal: agreed.agreed,
    agreedBeforeChanges: agreed.basePart,
    remaining: Math.max(0, agreed.agreed - paidTotal),
    agreedTotalStands: pricing?.agreedTotalStands || packageStands || undefined,
  };
}

export async function buildVendorPricingLookup(
  supabase: SupabaseClient,
  eventId: string,
  eventVendors: EventVendorRow[],
): Promise<VendorPricingLookup> {
  const lookup: VendorPricingLookup = new Map();

  // Only marketplace-linked finalized vendors are candidates for
  // vendor-controlled line items. Off-platform vendors (no
  // marketplace_vendor_id) keep the existing manual flow — their lookup
  // entry stays 'manual' by absence (the budget page treats absence as
  // 'manual' downstream).
  const marketplaceVendors = eventVendors.filter(
    (v) => v.marketplace_vendor_id !== null,
  );
  if (marketplaceVendors.length === 0) return lookup;

  // Resolve vendor business names — surfaced as a small "from {vendor}"
  // badge on each read-only line item so the host knows the line came
  // from the vendor's catalog, not their own entry.
  const profileIds = Array.from(
    new Set(marketplaceVendors.map((v) => v.marketplace_vendor_id as string)),
  );
  const profilesRes = await supabase
    .from('vendor_profiles')
    .select('vendor_profile_id, business_name')
    .in('vendor_profile_id', profileIds);

  // vendor_profiles is established + RLS-safe; missing-relation here would
  // be a deeper problem than this PR can rescue, so we just bail to all-
  // manual + let the budget page render the existing flow.
  if (profilesRes.error && !isMissingRelation(profilesRes.error)) {
    return lookup;
  }
  const profileNameById = new Map<string, string>();
  for (const row of (profilesRes.data ?? []) as {
    vendor_profile_id: string;
    business_name: string;
  }[]) {
    profileNameById.set(row.vendor_profile_id, row.business_name);
  }

  // (1) Pull active event_vendor_packages bookings for this event +
  //     their package_id, items, replacement values. The cascade-lock
  //     flow (PR #340 lineage) populates event_vendors.event_vendor_package_id
  //     so each cascade-created event_vendor row knows which booking it
  //     belongs to.
  const packageBookings: {
    booking_id: string;
    package_id: string;
    status: string;
    total_locked_centavos: number | string | null;
    /** The couple's removals, the frozen prices and the package as agreed. */
    customizations_json: unknown;
  }[] = [];
  const eventVendorPackageIds = Array.from(
    new Set(
      eventVendors
        .map((v) => (v as { event_vendor_package_id?: string | null }).event_vendor_package_id)
        .filter((id): id is string => typeof id === 'string' && id.length > 0),
    ),
  );
  if (eventVendorPackageIds.length > 0) {
    const bookingsRes = await supabase
      .from('event_vendor_packages')
      .select('booking_id, package_id, status, total_locked_centavos, customizations_json')
      .in('booking_id', eventVendorPackageIds);
    // Graceful-degrade — if event_vendor_packages doesn't exist in prod
    // yet (it shipped via 20260604110000_vendor_packages.sql), skip the
    // package branch entirely. Service-fee fallback below still fires.
    if (!bookingsRes.error || isMissingRelation(bookingsRes.error)) {
      for (const row of (bookingsRes.data ?? []) as {
        booking_id: string;
        package_id: string;
        status: string;
        total_locked_centavos: number | string | null;
        customizations_json: unknown;
      }[]) {
        // Only 'locked' bookings drive vendor-controlled items. A
        // 'considering' booking is still a draft from the host's side;
        // 'released' means the host backed out and the items should
        // disappear from budget tracking.
        if (row.status === 'locked') {
          packageBookings.push(row);
        }
      }
    }
  }

  // Resolve package items for every locked booking in one query — through the
  // CANONICAL select, so `keptItemRows` can apply the one shared definition of
  // "lines in the booking" (is_default_included, follow-up parentage, required).
  const packageIds = Array.from(new Set(packageBookings.map((b) => b.package_id)));
  const itemsByPackageId = new Map<string, VendorPackageItemRow[]>();
  if (packageIds.length > 0) {
    const itemsRes = await supabase
      .from('vendor_package_items')
      .select(VENDOR_PACKAGE_ITEM_SELECT)
      .in('package_id', packageIds)
      .order('display_order', { ascending: true });
    if (!itemsRes.error || isMissingRelation(itemsRes.error)) {
      for (const row of (itemsRes.data ?? []) as unknown as VendorPackageItemRow[]) {
        const arr = itemsByPackageId.get(row.package_id) ?? [];
        arr.push(row);
        itemsByPackageId.set(row.package_id, arr);
      }
    }
  }

  // For each event_vendor with an event_vendor_package_id, walk the items
  // for that booking, skip removed ones, and stamp the lookup entry.
  for (const ev of eventVendors) {
    const bookingId = (ev as { event_vendor_package_id?: string | null })
      .event_vendor_package_id;
    if (!bookingId) continue;
    const booking = packageBookings.find((b) => b.booking_id === bookingId);
    if (!booking) continue;
    const items = bookedPackageItems(booking, itemsByPackageId.get(booking.package_id));
    const vendorBusinessName =
      profileNameById.get(ev.marketplace_vendor_id as string) ?? ev.vendor_name;
    const controlled: VendorControlledLineItem[] = packageBudgetLineItems({
      items,
      customizationsJson: booking.customizations_json,
      vendorBusinessName,
    });
    if (controlled.length > 0) {
      lookup.set(ev.vendor_id, {
        priceSource: 'package',
        items: controlled,
        packageLockedPhp: Number(booking.total_locked_centavos ?? 0) / 100,
      });
    }
  }

  // (2) Service fallback — for any marketplace vendor that has NO package
  //     booking but DOES have a published vendor_services row matching
  //     their category, surface one synthetic "Service fee" line item
  //     from starting_price_php.
  const serviceCandidates = marketplaceVendors.filter(
    (v) => !lookup.has(v.vendor_id),
  );
  if (serviceCandidates.length > 0) {
    const servicesRes = await supabase
      .from('vendor_services')
      .select('vendor_service_id, vendor_profile_id, category, starting_price_php, is_active, pricing_basis, unit_word')
      .in(
        'vendor_profile_id',
        serviceCandidates.map((v) => v.marketplace_vendor_id as string),
      )
      .eq('is_active', true);
    if (!servicesRes.error || isMissingRelation(servicesRes.error)) {
      type ServiceRow = {
        vendor_service_id: string;
        vendor_profile_id: string;
        category: string;
        starting_price_php: number | null;
        is_active: boolean;
        pricing_basis: string | null;
        unit_word: string | null;
      };
      const services = (servicesRes.data ?? []) as ServiceRow[];
      // Build a (profile_id, category) → service map for O(1) lookup. A category
      // can now hold MULTIPLE service listings (#1 multi-service-per-leaf), so
      // keep the CHEAPEST priced one per key — a deterministic "from" price
      // (matches the marketplace card's min-price reducer) instead of letting
      // the last row silently win.
      const serviceByKey = new Map<string, ServiceRow>();
      for (const s of services) {
        const key = `${s.vendor_profile_id}:${s.category}`;
        const cur = serviceByKey.get(key);
        if (
          !cur ||
          (s.starting_price_php !== null &&
            (cur.starting_price_php === null ||
              s.starting_price_php < cur.starting_price_php))
        ) {
          serviceByKey.set(key, s);
        }
      }
      for (const ev of serviceCandidates) {
        const key = `${ev.marketplace_vendor_id}:${ev.category}`;
        const svc = serviceByKey.get(key);
        if (!svc || svc.starting_price_php === null) continue;
        // A starting price nobody agreed to never stands in for the total both sides did.
        if (agreedTotalStands(ev)) {
          lookup.set(ev.vendor_id, { priceSource: 'service', items: [], agreedTotalStands: true });
          continue;
        }
        const vendorBusinessName =
          profileNameById.get(ev.marketplace_vendor_id as string) ?? ev.vendor_name;
        lookup.set(ev.vendor_id, {
          priceSource: 'service',
          items: [
            {
              source_id: `svc:${svc.vendor_service_id}`,
              source_kind: 'service',
              label: `Service fee — ${VENDOR_CATEGORY_LABEL[ev.category]}`,
              amount_php: Number(svc.starting_price_php),
              per: listedPer(svc),
              vendor_business_name: vendorBusinessName,
            },
          ],
          noAgreedTotal: noAgreedTotal(ev),
        });
      }
    }
  }

  // (3) Pending — marketplace vendor with neither package nor service.
  //     Surface a polite empty-state on the card so the host knows to
  //     poke the vendor in chat instead of typing the pricing themselves.
  for (const ev of marketplaceVendors) {
    if (!lookup.has(ev.vendor_id)) {
      lookup.set(ev.vendor_id, { priceSource: 'pending', items: [], agreedTotalStands: agreedTotalStands(ev), noAgreedTotal: noAgreedTotal(ev) });
    }
  }

  // Silence unused warning while keeping the read for future use (the
  // event_id parameter scopes the package-booking lookup; the marketplace
  // vendor profile lookup is event-agnostic).
  void eventId;

  return lookup;
}

/** The main line a line of a booked package counts on; null when it is no such line, or has none. undefined = not read. */
async function readMainLine(supabase: SupabaseClient, vendor: EventVendorRow): Promise<string | null | undefined> {
  const line = vendor as PackagePart;
  if (line.package_role !== 'covered' || !line.event_vendor_package_id) return null;
  const { data, error } = await supabase
    .from('event_vendors')
    .select('vendor_id,status,package_role,event_vendor_package_id,archived_at,voided_by_fraud')
    .eq('event_vendor_package_id', line.event_vendor_package_id)
    .eq('package_role', 'anchor');
  if (error) {
    console.error('[supabase-error] budget: fetchVendorBudgetSummary main line', error);
    return undefined;
  }
  return mainLinesOf([vendor, ...((data ?? []) as PackageLineFacts[])]).get(vendor.vendor_id) ?? null;
}

/**
 * Single-vendor variant of fetchBudgetSnapshot. Fetches ONLY this vendor's
 * row + line items + payments (+ only this vendor's pricing lookup) and
 * returns its VendorBudgetSummary — so per-vendor surfaces (e.g. the service
 * workspace page) don't pull the whole event's budget just to render one card.
 *
 * The summary math mirrors the per-vendor block inside fetchBudgetSnapshot;
 * kept inline (not extracted) so fetchBudgetSnapshot — which powers the budget
 * page — stays byte-for-byte unchanged. Returns null when the event_vendors
 * row is missing or RLS-denied.
 */
export async function fetchVendorBudgetSummary(
  supabase: SupabaseClient,
  eventId: string,
  vendorId: string,
): Promise<VendorBudgetSummary | null> {
  // 🔒 the five amounts come from event_vendor_money_read (#5936), not the row select.
  const [vendorRes, lineItemsRes, paymentsRes, money, registered] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(
        `vendor_id,public_id,event_id,category,vendor_name,contact_email,contact_phone,status,notes,created_at,marketplace_vendor_id,manual_vendor_id,event_vendor_package_id,package_role,archived_at,voided_by_fraud,deposit_declined_at,${BOOKING_ENDS_EMBED}`,
      )
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .maybeSingle(),
    supabase
      .from('event_vendor_line_items')
      .select('line_item_id,event_id,vendor_id,label,amount_php,due_date,sort_order,created_at,is_change_delta')
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('event_vendor_payments')
      .select(
        // Both answers are read: without `vendor_confirmed_at` a confirmed payment counts as ₱0 (`paymentCounts`).
        'payment_id,event_id,vendor_id,line_item_id,amount_php,paid_at,method,reference,notes,created_at,payment_refused_at,vendor_confirmed_at,is_deposit_record',
      )
      .eq('event_id', eventId)
      .eq('vendor_id', vendorId)
      .order('paid_at', { ascending: false }),
    // A refused amounts read returns null (the card says it could not load) — and is LOGGED, never swallowed.
    readBookingMoney(supabase, eventId).catch((e: unknown) => {
      console.error('[supabase-error] budget: fetchVendorBudgetSummary event_vendor_money_read', e);
      return null;
    }),
    readRegisteredAfter(supabase, { eventId }),
  ]);

  if (vendorRes.error) {
    console.error('[supabase-error] budget: fetchVendorBudgetSummary event_vendors', vendorRes.error);
  }
  if (vendorRes.error || !vendorRes.data || !money || !registered) return null;
  const vendor = mergeBookingMoney([vendorRes.data as { vendor_id: string }], money)[0] as unknown as EventVendorRow;
  const myLineItems = (lineItemsRes.data ?? []) as LineItemRow[];
  // 📦 Two sides of one package: a main line reads what was logged on its lines, a line asks whether it has a main line.
  const [fromLines, mainLine] = await Promise.all([
    readLinePayments<PaymentRow>(supabase, vendor, 'payment_id,event_id,line_item_id,amount_php,paid_at,method,reference,notes,created_at'),
    readMainLine(supabase, vendor),
  ]);
  const kept = await refundsTakenOff((paymentsRes.data ?? []) as PaymentRow[]);
  const ownPayments = withFirstPaymentAnswer(kept ?? [], [vendorRes.data as { vendor_id: string; deposit_declined_at?: string | null }]);
  const myPayments: CountedPayment<PaymentRow>[] = [...ownPayments, ...(fromLines ?? [])].sort((a, b) => b.paid_at.localeCompare(a.paid_at));
  // Supabase RESOLVES with `{ error }` rather than throwing, so a refused read
  // arrives here as `data: null` and `?? []` erases the difference between
  // "nothing paid" and "we could not find out".
  const lineItemsMeasured = !lineItemsRes.error;
  const paymentsMeasured = !paymentsRes.error && kept !== null && fromLines !== null && mainLine !== undefined;

  // Booked if paid, as in `fetchBudgetSnapshot`, so both ask the lookup about the same booking.
  const pricingLookup = await buildVendorPricingLookup(supabase, eventId, withBookedByPayment([vendor], ownPayments satisfies PaymentFact[]));
  const pricing = pricingLookup.get(vendor.vendor_id);
  const priceSource: VendorPriceSource = pricing?.priceSource ?? 'manual';
  const vendorControlledItems = pricing?.items ?? [];

  // The ONE paid rule (`lib/paid-to-vendor.ts`, shared with computeEventMoney):
  // the log wins, the legacy `deposit_paid_php` counts only for a booking with
  // no logged payment. Only when the log was actually READ — a refused read
  // must stay 0 + `paymentsMeasured: false`, never a partial figure.
  const paid = paymentsMeasured ? paidOn(vendor, myPayments, mainLine) : { paidTotal: 0 };

  const notTracked = registered.has(vendor.vendor_id);
  return {
    vendor,
    lineItems: myLineItems,
    payments: myPayments,
    ...paid,
    ...bookingFigures(vendor, pricing, myLineItems, paid.paidTotal),
    ...(notTracked || endedForNow(vendor) ? { remaining: 0 } : {}), // registered after the event, or ended: it owes nothing
    notTracked,
    paymentsMeasured,
    lineItemsMeasured,
    priceSource,
    vendorControlledItems,
  };
}

/**
 * What the third cell of a supplier's money strip should SAY.
 *
 * 🚨 THE CELL USED TO SAY "Remaining ₱0.00" IN SUCCESS GREEN TO A COUPLE WHO
 * HAD OVERPAID. `remaining` is `Math.max(0, itemizedTotal - paidTotal)`, so
 * paying ₱450,000 against a ₱400,000 supplier clamps to zero and renders
 * exactly what a settled account renders — the couple has no signal at all that
 * ₱50,000 went out beyond the agreed figure. The summary strip at the top of
 * the same screen already handles its own version of this ("Over target", in
 * the warning tone); the row below it did not.
 *
 * ⚠ CLAIMING "OVERPAID" NEEDS BOTH READS. `paidTotal` is 0 when the payments
 * read was refused, and `itemizedTotal` silently falls back to the headline
 * figure when the line-items read was refused — either one alone can invent an
 * overpayment or hide one. So the claim is only made when both are measured;
 * otherwise this returns the unknown state and the caller renders an em dash.
 * A wrong number about money is the worst version of a failed read rendered as
 * a fact.
 */
export type SupplierBalance =
  | { state: 'unknown' }
  | { state: 'untracked' }
  /** The booking ended: nothing more is asked for, and nobody says it was paid in full. */
  | { state: 'ended'; amountPhp: 0 }
  | { state: 'no_total' }
  | { state: 'settled'; amountPhp: 0 }
  | { state: 'owing'; amountPhp: number }
  | { state: 'overpaid'; amountPhp: number };

export function describeSupplierBalance(input: {
  itemizedTotal: number;
  paidTotal: number;
  paymentsMeasured: boolean;
  lineItemsMeasured: boolean;
  /** Registered after the event: nothing is owed, and nobody says it was paid. */
  notTracked?: boolean;
  /** Booked and no total was agreed: nothing is owed, and nothing can be overpaid. */
  noAgreedTotal?: boolean;
  /** The booking ended and was not made again (`endedForNow`). */
  ended?: boolean;
}): SupplierBalance {
  const { itemizedTotal, paidTotal, paymentsMeasured, lineItemsMeasured } = input;
  if (input.notTracked) return { state: 'untracked' };
  if (input.ended) return { state: 'ended', amountPhp: 0 };
  if (input.noAgreedTotal) return { state: 'no_total' };
  if (!paymentsMeasured || !lineItemsMeasured) return { state: 'unknown' };
  const delta = itemizedTotal - paidTotal;
  if (delta > 0) return { state: 'owing', amountPhp: delta };
  if (delta < 0) return { state: 'overpaid', amountPhp: -delta };
  return { state: 'settled', amountPhp: 0 };
}

export async function fetchBudgetSnapshot(
  supabase: SupabaseClient,
  eventId: string,
): Promise<BudgetSnapshot> {
  // 🔒 the five amounts come from event_vendor_money_read (#5936), not the row select.
  const [vendorsRes, lineItemsRes, paymentsRes, money, registered] = await Promise.all([
    supabase
      .from('event_vendors')
      .select(
        // Extended to include marketplace_vendor_id (PR #340 lineage) +
        // event_vendor_package_id (vendor_packages cascade-lock PR
        // lineage). Both fields are nullable + non-breaking — when the
        // column is missing in prod, Supabase returns undefined and the
        // downstream code treats it as null + falls back to 'manual'.
        `vendor_id,public_id,event_id,category,vendor_name,contact_email,contact_phone,status,notes,created_at,marketplace_vendor_id,manual_vendor_id,event_vendor_package_id,package_role,archived_at,voided_by_fraud,deposit_declined_at,${BOOKING_ENDS_EMBED}`,
      )
      .eq('event_id', eventId)
      .order('created_at', { ascending: true }),
    supabase
      .from('event_vendor_line_items')
      .select('line_item_id,event_id,vendor_id,label,amount_php,due_date,sort_order,created_at,is_change_delta')
      .eq('event_id', eventId)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true }),
    supabase
      .from('event_vendor_payments')
      .select(
        'payment_id,event_id,vendor_id,line_item_id,amount_php,paid_at,method,reference,notes,created_at,payment_refused_at,vendor_confirmed_at,is_deposit_record',
      )
      .eq('event_id', eventId)
      .order('paid_at', { ascending: false }),
    readBookingMoney(supabase, eventId),
    readRegisteredAfter(supabase, { eventId }),
  ]);

  if (!registered) throw new Error('fetchBudgetSnapshot: which bookings owe nothing could not be read');
  if (vendorsRes.error) throw new Error(vendorsRes.error.message);
  if (lineItemsRes.error) throw new Error(lineItemsRes.error.message);
  if (paymentsRes.error) throw new Error(paymentsRes.error.message);

  const lineItems = (lineItemsRes.data ?? []) as LineItemRow[];
  const kept = await refundsTakenOff((paymentsRes.data ?? []) as PaymentRow[]);
  if (kept === null) throw new Error('fetchBudgetSnapshot: what was given back could not be read');
  const payments = withFirstPaymentAnswer(kept, (vendorsRes.data ?? []) as Array<{ vendor_id: string; deposit_declined_at?: string | null }>);
  // 💳 BOOKED IF PAID (owner 2026-10-20): a hand-added supplier with a recorded
  // payment reads as booked — the one resolver, at the load (lib/booked-by-payment.ts).
  const vendors = withBookedByPayment(
    mergeBookingMoney((vendorsRes.data ?? []) as Array<{ vendor_id: string }>, money) as unknown as EventVendorRow[],
    payments satisfies PaymentFact[],
  );

  // Build the per-vendor pricing-source lookup BEFORE summarizing so each
  // VendorBudgetSummary can carry priceSource + vendor-controlled items.
  // Graceful-degrade — if any of the joined tables don't exist in prod
  // yet, this returns an empty/partial lookup and every vendor falls
  // through to 'manual' (the legacy behavior).
  const pricingLookup = await buildVendorPricingLookup(supabase, eventId, vendors);

  // 📦 What was logged on a line of a booked package counts on its main line, and is listed on both.
  const mainLines = mainLinesOf(vendors);
  const fromLines = countedOnMainLine(payments, mainLines).filter((p) => p.logged_on);

  const summaries: VendorBudgetSummary[] = vendors.map((vendor) => {
    const myLineItems = lineItems.filter((li) => li.vendor_id === vendor.vendor_id);
    const myPayments = [...payments, ...fromLines]
      .filter((p) => p.vendor_id === vendor.vendor_id)
      .sort((a, b) => b.paid_at.localeCompare(a.paid_at));
    const pricing = pricingLookup.get(vendor.vendor_id);

    // priceSource resolution order:
    //   1. If the vendor has a package booking (priceSource='package')
    //      OR a matching vendor_services row (priceSource='service'), use
    //      those — vendor-controlled pricing wins.
    //   2. If the vendor is marketplace-linked but vendor hasn't
    //      published anything yet (priceSource='pending'), surface the
    //      polite empty-state on the card.
    //   3. Otherwise (off-platform OR no marketplace_vendor_id),
    //      priceSource='manual' — legacy host-entered flow.
    //
    // BUT if the host has ALSO manually entered line items on a
    // marketplace vendor (legacy data from before vendor pricing was
    // wired up, or override entries), preserve them — those land in
    // `lineItems` as before. The UI surfaces both lists, clearly labeled.
    const priceSource: VendorPriceSource =
      pricing?.priceSource ?? 'manual';
    const vendorControlledItems = pricing?.items ?? [];

    const paid = paidOn(vendor, myPayments, mainLines.get(vendor.vendor_id) ?? null);
    return {
      vendor,
      lineItems: myLineItems,
      payments: myPayments,
      ...paid,
      ...bookingFigures(vendor, pricing, myLineItems, paid.paidTotal),
      ...(registered.has(vendor.vendor_id) || endedForNow(vendor) ? { remaining: 0 } : {}),
      notTracked: registered.has(vendor.vendor_id),
      // Honest BY CONSTRUCTION, not by flag: this loader THROWS on any of the
      // three read errors above rather than degrading to `?? []`, so a summary
      // can only exist here if all three reads happened. That is the opposite
      // choice from fetchVendorBudgetSummary and it is the right one for a
      // snapshot whose whole job is totals — the flags exist for the loader
      // that CANNOT throw, not to soften this one.
      paymentsMeasured: true,
      lineItemsMeasured: true,
      priceSource,
      vendorControlledItems,
    };
  });

  const now = new Date();
  const horizon = new Date(now);
  horizon.setDate(horizon.getDate() + 30);
  let upcomingDueAmount = 0;
  let upcomingDueCount = 0;
  for (const s of summaries) {
    if (s.notTracked || s.noAgreedTotal) continue; // nothing is owed on it
    for (const li of s.lineItems) {
      if (!li.due_date || openAgain(li, s.payments)) continue;
      const d = new Date(`${li.due_date}T00:00:00`);
      if (d >= now && d <= horizon) {
        upcomingDueAmount += Number(li.amount_php);
        upcomingDueCount += 1;
      }
    }
  }

  const totals = {
    // With no agreed total, what was paid counts as agreed and paid (as on the ledger), so it never reads as overpaid.
    budget: summaries.reduce((acc, s) => acc + (s.noAgreedTotal ? s.paidTotal : s.itemizedTotal), 0),
    paid: summaries.reduce((acc, s) => acc + s.paidTotal, 0),
    remaining: summaries.reduce((acc, s) => acc + s.remaining, 0),
    upcomingDueAmount,
    upcomingDueCount,
  };

  return { vendors: summaries, totals };
}

export function vendorLabel(vendor: EventVendorRow): string {
  return `${vendor.vendor_name} · ${VENDOR_CATEGORY_LABEL[vendor.category]}`;
}

/**
 * Escape ICS TEXT values per RFC 5545 §3.3.11.
 * Backslash, comma, and semicolon are escaped; newlines become "\\n".
 */
function icsEscape(text: string): string {
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

function icsDate(date: string): string {
  return date.replace(/-/g, '');
}

function icsTimestampNow(): string {
  const now = new Date();
  const z = (n: number) => String(n).padStart(2, '0');
  return (
    `${now.getUTCFullYear()}${z(now.getUTCMonth() + 1)}${z(now.getUTCDate())}` +
    `T${z(now.getUTCHours())}${z(now.getUTCMinutes())}${z(now.getUTCSeconds())}Z`
  );
}

/**
 * Render a VCALENDAR with one VEVENT per upcoming-or-unpaid line item that
 * has a due_date. Past + fully-paid line items are skipped so the calendar
 * stays useful.
 */
export function renderBudgetIcs(args: {
  eventName: string;
  vendors: VendorBudgetSummary[];
}): string {
  const { eventName, vendors } = args;
  const stamp = icsTimestampNow();
  const events: string[] = [];

  for (const summary of vendors) {
    if (summary.notTracked || summary.noAgreedTotal || endedForNow(summary.vendor)) continue; // nothing is owed on it
    for (const li of summary.lineItems) {
      if (!li.due_date) continue;
      // Credits (change-order removals store a signed-negative amount_php) are
      // NOT money owed — never emit a "Payment due" calendar event for them.
      if (Number(li.amount_php) <= 0) continue;
      // Skip line items that are fully covered by payments to keep the
      // calendar focused on still-owed money.
      const paidForLine = summary.payments
        .filter((p) => p.line_item_id === li.line_item_id && !p.payment_refused_at)
        .reduce((acc, p) => acc + keptPhp(p), 0);
      const isFullyPaid = paidForLine >= Number(li.amount_php) && Number(li.amount_php) > 0;
      if (isFullyPaid || openAgain(li, summary.payments)) continue;

      const summaryText = `Payment due: ${summary.vendor.vendor_name} — ${li.label}`;
      const description =
        `Amount: ₱${Number(li.amount_php).toLocaleString('en-PH')}\n` +
        `Supplier: ${vendorLabel(summary.vendor)}\n` +
        `Event: ${eventName}\n` +
        (paidForLine > 0
          ? `Already paid against this line: ₱${paidForLine.toLocaleString('en-PH')}`
          : 'No payments yet against this line.');

      events.push(
        [
          'BEGIN:VEVENT',
          `UID:lineitem-${li.line_item_id}@setnayan.com`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${icsDate(li.due_date)}`,
          `SUMMARY:${icsEscape(summaryText)}`,
          `DESCRIPTION:${icsEscape(description)}`,
          'END:VEVENT',
        ].join('\r\n'),
      );
    }
  }

  const cal = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Setnayan//Budget//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${icsEscape(`${eventName} · Setnayan Budget`)}`,
    ...events,
    'END:VCALENDAR',
  ];

  // RFC 5545 requires CRLF line endings.
  return cal.join('\r\n') + '\r\n';
}

/*
 * 🪦 `formatPhp` LIVED HERE AND IS GONE (2026-09-20).
 *
 * It was `maximumFractionDigits: 0`, and it shared its name with the EXACT
 * formatter in `lib/orders.ts` that PR #5744 standardised on — so
 * `formatPhp(owedPhp)` printed ₱838 or ₱837.50 depending only on which import
 * line sat at the top of the file. Every figure this module produces
 * (`agreedPhp`, `paidPhp`, `owedPhp`, `overduePhp`, `remainingPhp`, the
 * ledger's next-due amount) is summed from `event_vendor_line_items.amount_php`
 * and `event_vendor_payments.amount_php`, both `NUMERIC(12,2)`, and from
 * `event_vendors.total_cost_php`, which `accept_vendor_proposal` writes as
 * `v_total_centavos::numeric / 100.0` — so centavos are reachable BY
 * CONSTRUCTION, not by accident.
 *
 * Money figures now import `formatPhp` from `@/lib/orders`; the planner's
 * targets and bands import `formatPhpRounded` from `@/lib/php`, which says in
 * its own docblock why rounding is right there. See `lib/php.ts`.
 */

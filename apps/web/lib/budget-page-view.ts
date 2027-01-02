/**
 * budget-page-view — what the Budget page DRAWS, derived from the one resolver.
 *
 * `BUDGET_PAGE_2026-10-08_fable.md` §4: "Derive. — summary = sum(list)". The
 * page never runs a second query for a figure it prints: everything here is a
 * pure reading of `EventMoney` (`lib/budget-truth.ts`), so the summary and the
 * list under it cannot disagree about one peso.
 *
 * Pure — no I/O, no clock. The dates and day counts a line carries were stamped
 * once by the resolver (`paymentDueState`, the one clock); nothing here compares
 * a day count against a threshold of its own.
 */
import { shopInitials } from '@/lib/shop-initials';
import { OTHER_BUCKET, bucketLabel } from './budget-buckets';
import type { EventMoney, MoneyLine } from './budget-truth';
import { formatPhp } from './php';
import { paymentsStillOwed } from './payments-still-owed';
import { daysUntilDue, paymentDueState } from './setnayan-ai-triggers';
import { plainStepLabel, stepOpenPhp, type PlanProgress } from './vendor-service-payment-schedules';

/** The summary's ONE "Next" line — the earliest dated payment still owed. */
export type NextPayment = {
  /** Still owed on that line — what is actually due, not the line's total. */
  amountPhp: number;
  /** The supplier's name, or the cost's own label when nobody supplied it. */
  name: string;
  /** ISO date, `YYYY-MM-DD`. */
  dueDate: string;
  /** `event_vendors.vendor_id`, or null for a cost with no supplier. */
  vendorId: string | null;
  /** `event_costs.cost_id` when the payment is one of the couple's own expenses. */
  costId: string | null;
  /**
   * Past its due date (`MoneyLine.dueState === 'overdue'`, stamped once by the resolver's one clock). The summary then
   * reads "Overdue · since <date>", never "Next" (L5 · C9: a payment 73 days late was labelled "Next").
   */
  overdue: boolean;
};

/**
 * The earliest dated, agreed payment that still has money owed on it.
 *
 * AGREED lines only (owner 2026-09-02, BA2: "we only add the finalized
 * budgets") — an un-booked supplier's quote is shopping, and telling a couple
 * their "next payment" is one they never agreed to make is the ₱80,000 defect
 * in a new place. An OVERDUE line is the earliest by definition, and it is
 * still the next thing to pay.
 *
 * Ties break on the larger amount, then the name, so the pick is deterministic.
 */
export function pickNextPayment(lines: readonly MoneyLine[]): NextPayment | null {
  let best: MoneyLine | null = null;
  for (const l of lines) {
    if (l.kind !== 'committed' || !l.dueDate || !(l.stillOwedPhp > 0)) continue;
    if (
      best === null ||
      l.dueDate < best.dueDate! ||
      (l.dueDate === best.dueDate && l.stillOwedPhp > best.stillOwedPhp) ||
      (l.dueDate === best.dueDate &&
        l.stillOwedPhp === best.stillOwedPhp &&
        (l.vendorName ?? l.label) < (best.vendorName ?? best.label))
    ) {
      best = l;
    }
  }
  if (best === null) return null;
  return {
    amountPhp: best.stillOwedPhp,
    name: best.vendorName ?? best.label,
    dueDate: best.dueDate!,
    vendorId: best.vendorId,
    costId: best.source === 'event_cost' ? best.sourceRef : null,
    overdue: best.dueState === 'overdue',
  };
}

/**
 * 💸 WHAT IS DUE, ONE ROW PER SUPPLIER (owner 2026-11-21, DECISION_LOG "COORDINATOR: DUE PAYMENTS VIEWABLE + 'REMIND THE
 * HOSTS', NOT LOGGABLE") — the booked coordinator's "Payments due" on the Budget page, each with "Remind the hosts".
 * The same lines `pickNextPayment` reads (agreed money only, dated, still owed); per supplier the EARLIEST, soonest
 * first. A cost with no supplier is the hosts' own expense — nothing to remind about, so it is left out.
 */
export function pickDuePayments(lines: readonly MoneyLine[]): Array<NextPayment & { vendorId: string }> {
  const bySupplier = new Map<string, MoneyLine>();
  for (const l of lines) {
    if (l.kind !== 'committed' || !l.dueDate || !(l.stillOwedPhp > 0) || !l.vendorId) continue;
    const had = bySupplier.get(l.vendorId);
    if (!had || l.dueDate < had.dueDate!) bySupplier.set(l.vendorId, l);
  }
  return [...bySupplier.values()]
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!) || (a.vendorName ?? a.label).localeCompare(b.vendorName ?? b.label))
    .map((l) => ({
      amountPhp: l.stillOwedPhp,
      name: l.vendorName ?? l.label,
      dueDate: l.dueDate!,
      vendorId: l.vendorId!,
      costId: null,
      overdue: l.dueState === 'overdue',
    }));
}

/**
 * The meter under the summary: green = paid, gold = agreed, track = target,
 * a red tail when agreed runs past the target. Widths are percentages of
 * whichever is larger, target or agreed — so the bar is never longer than its
 * track and an over-target event shows HOW far over, to scale.
 */
export type BudgetMeter = {
  agreedPct: number;
  paidPct: number;
  /** Width of the red tail, anchored to the right edge. 0 when within target. */
  overPct: number;
};

/** A figure for such a seat: what the hosts typed or bought themselves stands; a bare ₱0 is not a fact, so it is not said. */
export const figureWithoutSuppliers = (php: number | null): number | null => (php !== null && php > 0 ? php : null);

export function budgetMeter(args: {
  targetPhp: number | null;
  agreedPhp: number | null;
  paidPhp: number | null;
}): BudgetMeter {
  const { targetPhp, agreedPhp, paidPhp } = args;
  // An unknown figure draws no bar. A bar at 0% would be a claim.
  if (agreedPhp === null || paidPhp === null) return { agreedPct: 0, paidPct: 0, overPct: 0 };
  const base = Math.max(targetPhp ?? 0, agreedPhp, 1);
  const pct = (n: number) => Math.max(0, Math.min(100, (n / base) * 100));
  return {
    agreedPct: pct(agreedPhp),
    paidPct: pct(paidPhp),
    overPct: targetPhp !== null && agreedPhp > targetPhp ? pct(agreedPhp - targetPhp) : 0,
  };
}

/** "Oct 5" — a due date in a row or on the Next line. Year omitted on purpose. */
export function shortDate(iso: string): string {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' });
}

// ═══════════════════════════════════════════════════════════════════════════
// THE ONE LIST (plan row B2)
// ═══════════════════════════════════════════════════════════════════════════
//
// Owner 2026-10-08: "opening budget will show all your booked vendors, and
// expenses and they can add more manually" · "including purchased in setnayan".
//
// Three groups, ONE source: every row below is a reading of `EventMoney.lines`.
// The summary above the list is `EventMoney.committed / paid / stillOwed`, which
// the resolver sums from those same lines — so Σ(rows) IS the summary, by
// construction, and `budget-page-view.test.ts` holds the equality.
//
// 🛑 A GROUP IS `null` WHEN ITS READ WAS REFUSED — never `[]`. An empty array
// means "we looked and there are none" and draws the honest zero-state; `null`
// means "we do not know" and must draw words. The type makes a caller choose.

/** Which side of the All · Owing · Paid filter a row falls on. `no_total` is neither: only All shows it. */
/** 'untracked' = registered after the event: nothing is owed, and nobody says it was paid. */
export type RowStatus = 'owing' | 'paid' | 'untracked' | 'no_total';

/** One dated payment still owed to a supplier — a "Due" row in its sheet. */
export type SupplierDue = {
  label: string;
  dueDate: string;
  amountPhp: number;
  /** Whole days from the resolver's one clock — negative once late. */
  daysUntilDue: number | null;
  /** Past its date (`MoneyLine.dueState === 'overdue'`). */
  overdue: boolean;
};

/** A booked supplier: agreed · paid · owed, one row. */
export type SupplierRow = {
  /** `event_vendors.vendor_id`. */
  vendorId: string;
  name: string;
  /** Two letters for the 40px circle. */
  initials: string;
  /** What they are booked for — the plan group's own label. */
  service: string;
  agreedPhp: number;
  paidPhp: number;
  /** What the shop gave back, already off `paidPhp`. Absent = nothing. */
  givenBackPhp?: number;
  owedPhp: number;
  /** Booked, and no total was agreed: `agreedPhp` is then only what was paid, and the row says so in words. */
  noAgreedTotal?: boolean;
  /** Not booked (not yet, or the booking ended): the row is here for what was paid, and never reads "paid in full". */
  notBooked?: boolean;
  /** With no agreed total: their listed price, as an estimate. 0 = nothing to go on. */
  estimatePhp?: number;
  /** Their dated payments still owed, earliest first. */
  dues: SupplierDue[];
  status: RowStatus;
};

/** Something bought on Setnayan. Read-only here. */
export type OrderRow = {
  /** `orders.order_id`. */
  orderId: string;
  name: string;
  /** The Manila day it was placed, or null when the order carries none. */
  bookedOn: string | null;
  amountPhp: number;
  /** > 0 only while the order is awaiting payment. */
  owedPhp: number;
  status: RowStatus;
};

/** A cost the couple added by hand — `event_costs`. */
export type ExpenseRow = {
  /** `event_costs.cost_id`. */
  costId: string;
  name: string;
  initials: string;
  /** Its category's label, or null when it was filed under "Other". */
  category: string | null;
  amountPhp: number;
  paidPhp: number;
  owedPhp: number;
  status: RowStatus;
};

export type BudgetList = {
  /** `null` = the supplier read was refused. Unknown, not empty. */
  suppliers: SupplierRow[] | null;
  /** `null` = the orders read was refused. */
  orders: OrderRow[] | null;
  /** `null` = the costs read was refused. */
  expenses: ExpenseRow[] | null;
};

/** "Seda Vertis North" → "SV" · "Catering" → "CA". Never empty. */
export function initialsOf(name: string): string {
  return shopInitials(name);
}

/** "Church offering" → "CH". Never empty. */
export function firstTwoLetters(name: string): string {
  const letters = Array.from(name.trim()).slice(0, 2).join('').toUpperCase();
  return letters.length > 0 ? letters : '·';
}

const statusOf = (owedPhp: number): RowStatus => (owedPhp > 0 ? 'owing' : 'paid');
/** Sum in centavos so forty lines cannot drift a peso apart from the resolver. */
const sumPhp = (values: readonly number[]): number =>
  values.reduce((acc, v) => acc + Math.round(v * 100), 0) / 100;

/** A supplier's service, by the name My list shows them under ("Kids' Party Entertainers"); else the money's own bucket. */
function serviceNamer(money: Pick<EventMoney, 'homeTiles'>, tileLabel?: Readonly<Record<string, string>>) {
  return (vendorId: string | null, bucket: string): string => {
    const tile = vendorId === null ? undefined : money.homeTiles?.[vendorId];
    return (tile && tileLabel?.[tile]) || bucketLabel(bucket);
  };
}

/**
 * The page's one list, from the resolver's own lines.
 *
 * AGREED lines only (`kind === 'committed'`). Estimates — a shortlisted
 * supplier's quote, an order still awaiting approval — are shopping, not
 * budget (owner 2026-09-02, BA2), and they are not part of `committed` either,
 * so leaving them out is what keeps the list equal to the summary.
 */
export function buildBudgetList(money: EventMoney, tileLabel?: Readonly<Record<string, string>>): BudgetList {
  const serviceOf = serviceNamer(money, tileLabel);
  const committed = money.lines.filter((l) => l.kind === 'committed');

  // ── Booked suppliers — every line that names a supplier, folded per supplier.
  let suppliers: SupplierRow[] | null = null;
  if (money.reads.suppliers === 'ok') {
    const byVendor = new Map<string, MoneyLine[]>();
    for (const l of committed) {
      if (l.vendorId === null) continue;
      const mine = byVendor.get(l.vendorId);
      if (mine) mine.push(l);
      else byVendor.set(l.vendorId, [l]);
    }
    const bookedWithoutTotal = new Set(money.warnings.filter((w) => w.code === 'committed_without_price').map((w) => w.vendorId));
    suppliers = Array.from(byVendor.entries()).map(([vendorId, lines]) => {
      const first = lines[0]!;
      const name = first.vendorName?.trim() || first.label;
      const owedPhp = sumPhp(lines.map((l) => l.stillOwedPhp));
      // 💸 The dated payments of the ONE list Home's Budget card counts too (`paymentsStillOwed`, N4 29 Nov).
      const dues: SupplierDue[] = paymentsStillOwed(lines)
        .filter((l) => l.dueDate !== null)
        .map((l) => ({
          label: l.label,
          dueDate: l.dueDate!,
          amountPhp: l.stillOwedPhp,
          daysUntilDue: l.daysUntilDue,
          overdue: l.dueState === 'overdue',
        }))
        .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.amountPhp - a.amountPhp);
      return {
        vendorId,
        name,
        initials: initialsOf(name),
        service: serviceOf(vendorId, first.bucket),
        agreedPhp: sumPhp(lines.map((l) => l.amountPhp)),
        // A payment past the agreed total is on no line; it was paid all the same.
        paidPhp: sumPhp([...lines.map((l) => l.paidPhp), ...money.warnings.flatMap((w) => (w.code === 'overpaid_vendor' && w.vendorId === vendorId ? [w.amountPhp ?? 0] : []))]),
        ...(money.givenBackPhp?.[vendorId] ? { givenBackPhp: money.givenBackPhp[vendorId] } : {}),
        owedPhp,
        dues,
        status: lines.some((l) => l.notTracked) ? 'untracked' : statusOf(owedPhp),
        ...(lines.every((l) => l.source === 'vendor_unbooked_payment') && !bookedWithoutTotal.has(vendorId) ? { notBooked: true } : {}),
      };
    });
    // Booked with no agreed total: still booked, so still in the list. It adds nothing to the summary beyond what was paid.
    for (const w of money.warnings) {
      if (w.code !== 'committed_without_price' || !w.vendorId) continue;
      const estimatePhp = sumPhp(money.lines.filter((l) => l.vendorId === w.vendorId && l.kind === 'estimated').map((l) => l.amountPhp));
      const said = { noAgreedTotal: true, estimatePhp: Math.max(0, estimatePhp), status: 'no_total' as const };
      const paid = suppliers.find((r) => r.vendorId === w.vendorId);
      if (paid) Object.assign(paid, said);
      else {
        const name = w.vendorName?.trim() || 'Supplier';
        suppliers.push({
          vendorId: w.vendorId, name, initials: initialsOf(name), service: serviceOf(w.vendorId, w.bucket ?? OTHER_BUCKET),
          agreedPhp: 0, paidPhp: 0, owedPhp: 0, dues: [], ...said,
        });
      }
    }
  }

  // ── Bought on Setnayan — the resolver already kept the vendor-payer booking
  // fee out and turned `submitted` into an estimate; what is left is agreed.
  let orders: OrderRow[] | null = null;
  if (money.reads.orders === 'ok') {
    orders = committed
      .filter((l) => l.source === 'setnayan_order')
      .map((l) => ({
        orderId: l.sourceRef,
        name: l.label,
        bookedOn: l.bookedOn,
        amountPhp: l.amountPhp,
        owedPhp: l.stillOwedPhp,
        status: statusOf(l.stillOwedPhp),
      }))
      // Oldest first, undated last — the order a couple bought them in.
      .sort((a, b) => (a.bookedOn ?? '9999').localeCompare(b.bookedOn ?? '9999'));
  }

  // ── Your expenses — money with nobody on the other side of it.
  let expenses: ExpenseRow[] | null = null;
  if (money.reads.costs === 'ok') {
    expenses = committed
      .filter((l) => l.source === 'event_cost')
      .map((l) => ({
        costId: l.sourceRef,
        name: l.label,
        // An expense is named by its first two letters ("Church offering" → CH),
        // as drawn; a supplier by the initials of its first two words.
        initials: firstTwoLetters(l.label),
        category: l.bucket === OTHER_BUCKET ? null : bucketLabel(l.bucket),
        amountPhp: l.amountPhp,
        paidPhp: l.paidPhp,
        owedPhp: l.stillOwedPhp,
        status: statusOf(l.stillOwedPhp),
      }));
  }

  return { suppliers, orders, expenses };
}

// ═══════════════════════════════════════════════════════════════════════════
// THE THUMB ROW'S FILTER AND SEARCH (plan row B3)
// ═══════════════════════════════════════════════════════════════════════════
//
// The prototype's frosted row: ＋ Add expense · All ▾ (All · Owing · Paid — a
// dropdown, never pills) · search. "Filter applies to all three groups; an
// emptied group says why ("Everything bought here is paid.")."
//
// 🛑 A FILTER NEVER TURNS "UNKNOWN" INTO "EMPTY". A group whose read was
// refused is `null` before the filter and `null` after it — it keeps saying
// "Couldn't load …", never "Nothing owed to a supplier."

/** The All ▾ dropdown's three choices. */
export type ListFilter = 'all' | 'owing' | 'paid';

export const LIST_FILTERS: ReadonlyArray<{ key: ListFilter; label: string }> = [
  { key: 'all', label: 'All' },
  { key: 'owing', label: 'Owing' },
  { key: 'paid', label: 'Paid' },
];

export function isListFilter(v: string): v is ListFilter {
  return v === 'all' || v === 'owing' || v === 'paid';
}

/** Lower-case, accents folded — "Niño" is found by "nino". */
function fold(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

function keeps(status: RowStatus, filter: ListFilter): boolean {
  return filter === 'all' || status === filter;
}

function matches(words: ReadonlyArray<string | null>, q: string): boolean {
  if (q.length === 0) return true;
  return words.some((w) => w !== null && fold(w).includes(q));
}

/**
 * The list as the thumb row asks to see it. Search looks at a row's name and
 * its grey sub-line word (a supplier's service, an expense's category).
 * Pure; every refused group stays `null`.
 */
export function filterBudgetList(list: BudgetList, filter: ListFilter, query: string): BudgetList {
  const q = fold(query.trim());
  return {
    suppliers:
      list.suppliers === null
        ? null
        : list.suppliers.filter((r) => keeps(r.status, filter) && matches([r.name, r.service], q)),
    orders:
      list.orders === null ? null : list.orders.filter((r) => keeps(r.status, filter) && matches([r.name], q)),
    expenses:
      list.expenses === null
        ? null
        : list.expenses.filter((r) => keeps(r.status, filter) && matches([r.name, r.category], q)),
  };
}

/** The line under the summary while a filter is on; `null` for All. */
export function filterLine(filter: ListFilter): string | null {
  if (filter === 'owing') return 'Showing what is still owed.';
  if (filter === 'paid') return 'Showing what is paid in full.';
  return null;
}

/**
 * Why a group the filter or the search emptied has no rows — the prototype's
 * words. `null` = draw nothing (an unfiltered group with no rows; "Your
 * expenses" has its own "Nothing added yet" for that, drawn by the screen).
 */
export function whyEmpty(
  group: 'suppliers' | 'orders' | 'expenses',
  filter: ListFilter,
  query: string,
): string | null {
  if (query.trim().length > 0) return 'No match.';
  if (filter === 'paid') return 'None fully paid yet.';
  if (filter === 'owing') {
    if (group === 'suppliers') return 'Nothing owed to a supplier.';
    if (group === 'orders') return 'Everything bought here is paid.';
    return 'No expense still owing.';
  }
  return null;
}

/**
 * The supplier this sheet's "Record a payment" pre-fills with: their earliest
 * dated payment still owed, or — when nothing is dated — everything still owed.
 * `null` when they are paid up: a form pre-filled with ₱0 invites a ₱0 payment.
 */
export function suggestedPayment(row: Pick<SupplierRow, 'dues' | 'owedPhp'>): {
  amountPhp: number;
  dueDate: string | null;
} | null {
  const next = row.dues[0];
  if (next) return { amountPhp: next.amountPhp, dueDate: next.dueDate };
  return row.owedPhp > 0 ? { amountPhp: row.owedPhp, dueDate: null } : null;
}

/**
 * 🔗 ONE PAYMENT'S ADDRESS (owner-approved 2026-10-24, `home_control_center_2026-10-24_fable.html`: *"it opens the
 * exact payment and not just the budget page"*). Home's Budget widget links the Budget page with `?pay=<line_item_id>` (`budgetPageHref`); the page
 * opens the Pay sheet of the supplier that payment belongs to — the one sheet a payment is recorded in. Resolved from
 * the page's OWN ledger lines (`resolveEventMoney`), never a second read; a line that is not this event's, not a
 * supplier's, already settled, or whose supplier is not listed here opens nothing (the page as it always was).
 */
export function payTargetVendor(
  lines: ReadonlyArray<{ source: string; sourceRef: string; vendorId: string | null; stillOwedPhp: number }>,
  pay: string | null | undefined,
  listed: ReadonlyArray<{ vendorId: string }> | null,
): string | null {
  if (!pay) return null;
  const line = lines.find((l) => (l.source === 'vendor_line_item' || l.source === 'vendor_change_delta') && l.sourceRef === pay);
  if (!line?.vendorId || line.stillOwedPhp <= 0) return null;
  return (listed ?? []).some((r) => r.vendorId === line.vendorId) ? line.vendorId : null;
}

// ═══════════════════════════════════════════════════════════════════════════
// THE SIMPLEST BUDGET (owner-approved 3 Dec 2026, `prototypes/budget_simplest_2026-12-03/`)
// ═══════════════════════════════════════════════════════════════════════════

/**
 * 📅 ONE ROW OF "DUE NEXT" — every dated payment still owed, earliest first (the drawing's Due next: "picked like
 * `pickDuePayments` but per payment"). Hosts and the coordinator read the same rows; an expense with a due date is in
 * it too (answer 9). Agreed lines only, as `pickNextPayment`: a quote nobody agreed to is never "due".
 */
export type DueNextRow = {
  /** The line's own `costKey` — stable across renders. */
  key: string;
  dueDate: string;
  /** Whole days from the resolver's one clock (`MoneyLine.daysUntilDue`) — negative once late. */
  daysUntilDue: number | null;
  overdue: boolean;
  /** The supplier's name, or the expense's own name. */
  name: string;
  /** The payment's own label ("Half" · "Balance") — null for an expense, whose name already says it. */
  label: string | null;
  /** The category's label ("Florals & Decor"). */
  service: string;
  amountPhp: number;
  vendorId: string | null;
  costId: string | null;
};

export function pickDueNext(money: Pick<EventMoney, 'lines' | 'homeTiles'>, tileLabel?: Readonly<Record<string, string>>): DueNextRow[] {
  const { lines } = money;
  const serviceOf = serviceNamer(money, tileLabel);
  return lines
    .filter((l) => l.kind === 'committed' && l.dueDate !== null && l.stillOwedPhp > 0)
    .map((l) => {
      const isCost = l.source === 'event_cost';
      return {
        key: l.costKey,
        dueDate: l.dueDate!,
        daysUntilDue: l.daysUntilDue,
        overdue: l.dueState === 'overdue',
        name: (l.vendorName?.trim() || l.label) ?? l.label,
        label: isCost || !l.vendorName ? null : l.label,
        service: serviceOf(l.vendorId, l.bucket),
        amountPhp: l.stillOwedPhp,
        vendorId: l.vendorId,
        costId: isCost ? l.sourceRef : null,
      };
    })
    .sort(
      (a, b) =>
        a.dueDate.localeCompare(b.dueDate) || b.amountPhp - a.amountPhp || a.name.localeCompare(b.name),
    );
}

/** Due next with what of it is late and what is near, in pesos. */
export type DueNext = { rows: DueNextRow[]; overduePhp: number; dueSoonPhp: number };

/**
 * 📅 THE AGREED PAYMENT PLANS IN "DUE NEXT". A supplier booked through a quote keeps its payment days in the plan, not on a
 * line of the ledger, so Budget said "Nothing is due" over a payment both sides had set a day for. An estimated plan is
 * left out until the shop asks for the payment: nobody agreed to its days. A supplier with dated lines of their own is
 * already in the list, and nobody is asked for more than is still owed to them.
 */
export function withPlanDues(
  due: DueNext,
  suppliers: readonly Pick<SupplierRow, 'vendorId' | 'name' | 'service' | 'owedPhp'>[],
  plans: ReadonlyMap<string, Pick<PlanProgress, 'steps'>>,
  now: Date,
): DueNext {
  const listed = new Set(due.rows.map((r) => r.vendorId));
  const added: DueNextRow[] = [];
  for (const s of suppliers) {
    if (listed.has(s.vendorId)) continue;
    let left = s.owedPhp;
    for (const step of plans.get(s.vendorId)?.steps ?? []) {
      const open = Math.min(step.state === 'due' ? stepOpenPhp(step) : 0, left);
      if (open <= 0) continue;
      left -= open;
      const days = step.due_date && !step.estimated ? daysUntilDue(step.due_date, now) : NaN;
      if (!step.due_date || !Number.isFinite(days)) continue;
      added.push({
        key: `plan:${s.vendorId}:${step.seq}`,
        dueDate: step.due_date,
        daysUntilDue: days,
        overdue: paymentDueState(days) === 'overdue',
        name: s.name,
        label: plainStepLabel(step.label),
        service: s.service,
        amountPhp: open,
        vendorId: s.vendorId,
        costId: null,
      });
    }
  }
  const sum = (state: string) => added.reduce((t, r) => t + (paymentDueState(r.daysUntilDue ?? NaN) === state ? r.amountPhp : 0), 0);
  return {
    rows: [...due.rows, ...added].sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.amountPhp - a.amountPhp || a.name.localeCompare(b.name)),
    overduePhp: due.overduePhp + sum('overdue'),
    dueSoonPhp: due.dueSoonPhp + sum('due_soon'),
  };
}

/** Due next with no row. Money that is still owed without a day is said: "nothing is due" alone would read as all paid. */
export function nothingDueWords(owedPhp: number | null): string {
  return owedPhp !== null && owedPhp > 0 ? `No payment dates yet. ${formatPhp(owedPhp)} still to pay.` : 'Nothing is due.';
}

/** "5 days late" · "today" · "in 2 days" — spells out the resolver's day count; no threshold of its own. */
export function dueDayWords(daysUntilDue: number | null): string | null {
  if (daysUntilDue === null) return null;
  if (daysUntilDue < 0) {
    const n = -daysUntilDue;
    return `${n} ${n === 1 ? 'day' : 'days'} late`;
  }
  if (daysUntilDue === 0) return 'today';
  return `in ${daysUntilDue} ${daysUntilDue === 1 ? 'day' : 'days'}`;
}

/**
 * 📊 ONE BAR OF "BY CATEGORY" (23 Nov ruling, built 3 Dec; answer 4). Each bar measures what is AGREED in a category
 * against that category's SUGGESTED SHARE — `BudgetLedgerRow.plannedPhp`, the one answer `resolvePlanned` gives (the
 * hosts' saved figure wins, else the engine's suggestion from the target). With no share there is no bar: "no share
 * set" is said, never a bar against ₱0. Percentages are never invented here; they are `agreed ÷ share`.
 */
export type CategoryBar = {
  bucketId: string;
  label: string;
  agreedPhp: number;
  paidPhp: number;
  owedPhp: number;
  /** 🤝 A booking registered after the event is in this category: ₱0 owed is not "paid in full". */
  untracked: boolean;
  /** The suggested share, or null when the category has none. */
  sharePhp: number | null;
  /** agreed ÷ share as a whole percent, or null with no share. May pass 100 (over the share). */
  ofSharePct: number | null;
  /** How many suppliers, purchases or expenses carry money here. */
  count: number;
  /** What `count` counts: Setnayan's own row counts purchases. */
  countWord: 'supplier' | 'purchase' | 'expense';
  /** A booked supplier here has been paid and has no agreed total, so nothing owed does not mean paid in full. */
  noAgreedTotal?: boolean;
  /** Nothing is owed here because what was paid is for a supplier who isn't booked: not "paid in full". */
  notBooked?: boolean;
};

export function categoryBars(
  rows: ReadonlyArray<Pick<BudgetLedgerRowLike, 'bucketId' | 'label' | 'agreedPhp' | 'paidPhp' | 'owedPhp' | 'plannedPhp'>>,
  lines: readonly MoneyLine[],
  /** Booked suppliers with no agreed total (`SupplierRow.noAgreedTotal`). */
  noTotal: ReadonlySet<string> = new Set(),
): { booked: CategoryBar[]; others: CategoryBar[] } {
  const committed = lines.filter((l) => l.kind === 'committed');
  const bars = rows.map((r): CategoryBar => {
    const mine = committed.filter((l) => l.bucket === r.bucketId);
    const vendors = new Set(mine.filter((l) => l.vendorId !== null).map((l) => l.vendorId));
    const orders = mine.filter((l) => l.source === 'setnayan_order').length;
    const costs = mine.filter((l) => l.source === 'event_cost').length;
    const countWord: CategoryBar['countWord'] = vendors.size > 0 ? 'supplier' : orders > 0 ? 'purchase' : 'expense';
    const count = vendors.size > 0 ? vendors.size : orders > 0 ? orders : costs;
    const share = r.plannedPhp !== null && r.plannedPhp > 0 ? r.plannedPhp : null;
    return {
      bucketId: r.bucketId,
      label: r.label,
      agreedPhp: r.agreedPhp,
      paidPhp: r.paidPhp,
      owedPhp: r.owedPhp,
      untracked: mine.some((l) => l.notTracked),
      sharePhp: share,
      ofSharePct: share === null ? null : Math.round((r.agreedPhp / share) * 100),
      count,
      countWord,
      noAgreedTotal: r.owedPhp <= 0 && mine.some((l) => l.source === 'vendor_unbooked_payment' && noTotal.has(l.vendorId ?? '')),
      notBooked: r.owedPhp <= 0 && mine.some((l) => l.source === 'vendor_unbooked_payment' && !noTotal.has(l.vendorId ?? '')),
    };
  });
  return { booked: bars.filter((b) => b.agreedPhp > 0), others: bars.filter((b) => b.agreedPhp <= 0) };
}

/** The fields `categoryBars` reads from a `BudgetLedgerRow` (`lib/budget-ledger.ts`), without importing the engine. */
type BudgetLedgerRowLike = {
  bucketId: string;
  label: string;
  agreedPhp: number;
  paidPhp: number;
  owedPhp: number;
  plannedPhp: number | null;
};

/**
 * ✅ WHERE A LOGGED PAYMENT STANDS (`event_vendor_payments`; words from `lib/payment-history.ts`).
 *   confirmed  the supplier said it arrived — it stays
 *   waiting    a supplier on Setnayan has not answered — NOT Paid yet (owner 6 Dec 2026: Paid only after the confirm;
 *              `paymentCounts` in `lib/paid-to-vendor.ts`), and the hosts may still remove it
 *   refused    the supplier said it never arrived — it does NOT count as Paid (answer 2)
 *   own        a supplier off Setnayan: nobody is asked to confirm — it counts, and may be removed
 */
export type PaymentStanding = 'confirmed' | 'waiting' | 'refused' | 'own';

export function paymentStanding(args: {
  onSetnayan: boolean;
  vendorConfirmedAt: string | null | undefined;
  paymentRefusedAt: string | null | undefined;
}): PaymentStanding {
  if (args.paymentRefusedAt) return 'refused';
  if (args.vendorConfirmedAt) return 'confirmed';
  return args.onSetnayan ? 'waiting' : 'own';
}

/** The hosts may remove a payment only until the supplier answers: a confirmed one stays, and so does one it said never arrived. The server re-checks. */
export function paymentRemovable(standing: PaymentStanding): boolean {
  return standing === 'waiting' || standing === 'own';
}

/** The words under a payment, as the couple reads them. */
export function standingWords(standing: PaymentStanding, supplier: string): string | null {
  if (standing === 'confirmed') return `Confirmed by ${supplier}`;
  if (standing === 'waiting') return `Logged · waiting for ${supplier} to confirm`;
  if (standing === 'refused') return `${supplier} says it hasn’t arrived`;
  return null;
}

/**
 * Σ of a group's rows, said in its heading ("₱1,533,500 owed" · "₱2,096 paid"). A sum of the list's own rows — the
 * list is the resolver's lines, so the heading and the summary cannot disagree. `null` for a refused group.
 */
export function groupTotals(list: BudgetList): {
  suppliersOwedPhp: number | null;
  ordersPaidPhp: number | null;
  ordersOwedPhp: number | null;
  expensesOwedPhp: number | null;
} {
  return {
    suppliersOwedPhp: list.suppliers === null ? null : sumPhp(list.suppliers.map((r) => r.owedPhp)),
    ordersPaidPhp: list.orders === null ? null : sumPhp(list.orders.map((r) => r.amountPhp - r.owedPhp)),
    ordersOwedPhp: list.orders === null ? null : sumPhp(list.orders.map((r) => r.owedPhp)),
    expensesOwedPhp: list.expenses === null ? null : sumPhp(list.expenses.map((r) => r.owedPhp)),
  };
}

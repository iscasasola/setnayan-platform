/**
 * setnayan-ai-snapshot.ts — the DB → PlanningSnapshot adapter (the engine's feed).
 *
 * The trigger engine (setnayan-ai-triggers.ts) is pure: it needs a typed
 * snapshot of an event's planning state. This file ASSEMBLES that snapshot from
 * real tables, then runs triggers → restraint → weekly digest for a user.
 *
 * Sourced inputs (2026-07-09 · the guards-notify build widened the original
 * budget-only money floor):
 *   • payment-due (GRD-01)   ← event_vendor_line_items (amount + due_date) with
 *     per-line settlement via event_vendor_payments.line_item_id
 *   • over-budget (GRD-05)   ← `resolveEventMoney` (lib/budget-truth.ts), THE
 *     money resolver — the same call `/budget` renders. Until BA8 this file ran
 *     its own formula (paid+fulfilled orders + contracted-or-better
 *     total_cost_php), so the guard the couple PAID for was blind to a locked
 *     package's agreed total, catalogue line items, manual lines on an
 *     off-platform supplier, credits, transport, crew meals and `event_costs`,
 *     and could warn on a number the next screen did not print.
 *   • statutory (GRD-02)     ← event_paperwork pipeline + lib/paperwork
 *     completeByDate deadline math (wedding-only; the trigger enforces that)
 *   • vendor-quiet (SEC-04)  ← chat_threads with inquiry_status='pending' (the
 *     accept-gate makes pending definitionally unanswered). The vendor's NAME is
 *     deliberately NOT used — pre-accept threads are name-masked to the couple
 *     (chat accept-gate, 2026-06-02), so the slot carries the anonymous
 *     category label ("A photography vendor") instead. No name leak.
 *   • schedule-clash (GRD-06) ← schedule_blocks whose [start_at, end_at)
 *     intervals overlap among TOP-LEVEL blocks (parts nested under a parent are
 *     legitimately inside it, never a clash). Pure overlap detection; no new
 *     schema (Phase 1 of the guard-wiring build, 2026-07-22).
 *   • priceChanges (GRD-03)  ← the GLOBAL vendor price-change log
 *     (vendor_service_price_history, captured by a trigger on vendor_services)
 *     joined to the couple's shortlisted/booked marketplace vendors — recent
 *     net rises. (Phase 3, 2026-07-22.)
 *   • availability (GRD-09)  ← for the same watched vendors: a recently-created
 *     vendor_calendar_blocks overlapping the event date ("newly booked on your
 *     day") AND a recently-removed block from vendor_availability_freed ("free
 *     again"). (Phase 2 + freed-up follow-up, 2026-07-22.)
 *
 * Still EMPTY (no real data source — never fabricate):
 *   • contracts (GRD-07)     — no decision/cancellation-window model exists on
 *     event_vendors or the 0032 contract tables.
 *   • shortlist (SEC-02/03)  — "stuck for N weeks" needs per-category shortlist
 *     age tracking; the build/shortlist models store current state, not history.
 *   • dateClusters (SEC-07)  — no per-vendor availability-by-date signal to
 *     cluster.
 *
 * The row→snapshot mapping is split into PURE helpers (unit-tested); the DB
 * fetch is a thin wrapper. Consumers: computeUserAiDigest (the account digest
 * render) and lib/setnayan-ai-notify.ts (the guard-notification sweep).
 */
import { BOOKING_ENDS_EMBED, endedForNow, type EndedFacts } from './booked-by-payment';
import { PLAN_PAYMENT_COLUMNS } from '@/lib/plan-payments';
import { readRegisteredAfter } from './registered-after';
import { keptPhp, reopenedByRefund } from './refunds-taken-off';
import { refundsTakenOff } from './refunds-taken-off-read';
import { knownEventDay } from './event-date-words';
import { blockClosesDay, manilaDayOf, NOT_AVAILABLE_COLUMNS, notAvailableFieldsOf, type DayPart, type RepeatRule } from '@/lib/not-available';
import type { SupabaseClient } from '@supabase/supabase-js';

import { WEDDING_TERMINOLOGY } from './setnayan-ai-templates';
import {
  runTriggers,
  applyRestraint,
  assembleWeeklyDigest,
  type Intervention,
  type PlanningSnapshot,
  type SnapshotPayment,
  type SnapshotBudget,
  type SnapshotStatutory,
  type SnapshotInquiry,
  type SnapshotScheduleClash,
  type SnapshotPriceChange,
  type SnapshotAvailabilityChange,
} from './setnayan-ai-triggers';
import {
  DOCUMENT_META,
  completeByDate,
  type PaperworkDocumentType,
  type PaperworkStatus,
} from './paperwork';
import { formatBlockTime, onlyTimedBlocks } from './schedule';
import { bucketLabel, resolveEventMoney, type EventMoney } from './budget-truth';
import { logQueryError } from './supabase/error-detect';
import { CONFIRMED_VENDOR_STATUSES } from './events';
import { inquiriesStillWaiting } from './new-inquiry';

/** A budget line item as stored (event_vendor_line_items + the vendor name). */
export type BudgetLineItem = {
  vendorName: string;
  amountPhp: number;
  dueDate: string | null;
  /** event_vendor_line_items.line_item_id — enables per-line settlement. */
  lineItemId?: string | null;
};

// ---- PURE mapping helpers (unit-tested) -------------------------------------

/**
 * Map budget line items → SnapshotPayment[]. Each due-dated item becomes a
 * payment reminder. `paid` resolution, most-specific first:
 *   1. Per-line: payments logged against THIS line (event_vendor_payments.
 *      line_item_id) covering its amount → paid.
 *   2. Whole-event fallback: the event is FULLY settled (total payments ≥ total
 *      line items) → everything paid. (Unlinked payments can't be attributed to
 *      a single line, so all-or-nothing stays the honest rule for them.)
 */
export function paymentsFromBudget(
  lineItems: BudgetLineItem[],
  totalPaymentsPhp: number,
  paidPhpByLineItem?: ReadonlyMap<string, number>,
): SnapshotPayment[] {
  const totalDue = lineItems.reduce((s, li) => s + li.amountPhp, 0);
  const fullySettled = totalDue > 0 && totalPaymentsPhp >= totalDue;
  return lineItems
    .filter((li) => li.dueDate)
    .map((li) => {
      const linePaid =
        li.lineItemId != null &&
        (paidPhpByLineItem?.get(li.lineItemId) ?? 0) >= li.amountPhp;
      return {
        vendor: li.vendorName,
        amountPhp: li.amountPhp,
        dueDate: li.dueDate as string,
        paid: fullySettled || linePaid,
      };
    });
}

/**
 * THE money → GRD-05 mapper (BA8). `EventMoney` in, `SnapshotBudget` out — the
 * ONLY way a snapshot's `budget` may be built, on either surface that runs the
 * over-budget guard (the notification sweep here, and the Overview's "Sai on
 * watch" rail).
 *
 * ─── What this replaced, and why it mattered ──────────────────────────────
 * `SETNAYAN_AI` sells, verbatim on its buy page: *"Warns you before you go
 * over budget — it adds up what you've committed against your target while
 * there's still room to trim."* The guard behind that sentence ran its own
 * addition: paid/fulfilled `orders` plus `contracted`-or-better
 * `event_vendors.total_cost_php`. `/budget` has asked `resolveEventMoney`
 * since BUD-2. So the PAID guard was the narrower of two books, and could not
 * see a locked package's agreed total (R4), a vendor's catalogue line items, a
 * manual line on an off-platform supplier, a change-order credit, transport,
 * crew meals (R5), a `event_costs` row with no supplier at all (BA7), or a
 * payment logged against a vendor nothing was agreed with. Every one of those
 * moves the couple's committed total on the screen they open next.
 *
 * ⚠ THE NUMBER CAN MOVE IN EITHER DIRECTION, by design. Up: the six sources
 * above become visible. Down: credits net off, the resolver excludes
 * `archived_at` / `voided_by_fraud` / `package_role='covered'` rows and
 * vendor-payer booking fees, never mixes a headline with its own line items
 * (R12), and files a `submitted` order under `estimated` rather than
 * `committed`.
 *
 * `topDriverCategory` is the biggest COMMITTED bucket's label — the capability
 * the GRD-05 copy has always had a slot for ("mostly {top_driver_category}")
 * and never had the data for: the old formula named the single costliest
 * vendor's raw category slug (`reception_venue`), not the category the money
 * is actually in. Ties break on bucket id so the sentence is deterministic.
 *
 * Returns null when there is no target — no target, nothing to be over.
 */
export function budgetFromEventMoney(money: EventMoney | null): SnapshotBudget | null {
  if (!money || money.targetPhp === null) return null;
  const ranked = money.byBucket
    .filter((b) => b.committedPhp > 0)
    .sort((a, b) => b.committedPhp - a.committedPhp || a.bucketId.localeCompare(b.bucketId));
  const top = ranked[0];
  return {
    totalPhp: money.targetPhp,
    committedPhp: money.committed,
    ...(top ? { topDriverCategory: bucketLabel(top.bucketId) } : {}),
  };
}

/** An event_paperwork row, narrowed to what the statutory mapping needs. */
export type PaperworkStatusRow = {
  documentType: PaperworkDocumentType;
  status: PaperworkStatus;
};

/**
 * Map paperwork-pipeline rows → SnapshotStatutory[]. A document still needs
 * attention while it isn't `received`; its deadline is the lib/paperwork
 * completeByDate (event_date − the document's statute-driven lead time). Rows
 * whose deadline can't be computed (no event date) are skipped — the GRD-02
 * trigger needs a real date to count down to.
 */
export function statutoryFromPaperwork(
  rows: PaperworkStatusRow[],
  eventDate: string | null,
): SnapshotStatutory[] {
  const out: SnapshotStatutory[] = [];
  for (const r of rows) {
    if (r.status === 'received') continue;
    const meta = DOCUMENT_META[r.documentType];
    const deadline = completeByDate(r.documentType, eventDate);
    if (!meta || !deadline) continue;
    out.push({ document: meta.label, deadline });
  }
  return out;
}

/** A pending inquiry thread, narrowed to what the vendor-quiet mapping needs. */
export type PendingInquiryThread = {
  createdAt: string;
  /** vendor_profiles.category (slug) — the only identity-safe label pre-accept. */
  vendorCategory: string | null;
};

/**
 * Map pending inquiry threads → SnapshotInquiry[] (SEC-04 vendor-quiet).
 * Pre-accept threads are NAME-MASKED to the couple (chat accept-gate), so the
 * `{vendor}` slot carries an anonymous category label ("A photography vendor"),
 * never the business name. `replied` is always false here — pending is
 * definitionally unanswered; accepted/declined threads never reach this list.
 */
export function inquiriesFromThreads(
  threads: PendingInquiryThread[],
  now: Date,
): SnapshotInquiry[] {
  return threads.map((t) => {
    const created = new Date(t.createdAt);
    const sentDaysAgo = Number.isNaN(created.getTime())
      ? 0
      : Math.max(0, Math.floor((now.getTime() - created.getTime()) / 86_400_000));
    const categoryLabel = t.vendorCategory
      ? t.vendorCategory.replace(/[_-]+/g, ' ').trim()
      : null;
    return {
      vendor: categoryLabel ? `A ${categoryLabel} supplier` : 'A supplier you inquired with',
      service: categoryLabel ?? 'your inquiry',
      sentDaysAgo,
      replied: false,
    };
  });
}

// ---- GRD-06 schedule clash (run-of-show overlap) ---------------------------

/** A run-of-show block reduced to what clash detection needs. */
export type ScheduleClashBlock = {
  label: string;
  /** Human time label of the block's start (for the intervention slot). */
  timeLabel: string;
  startMs: number;
  endMs: number;
};

/** A raw schedule_blocks row, structurally typed for the row→input mapper. */
export type ScheduleBlockLike = {
  label: string | null;
  start_at: string | null;
  end_at: string | null;
  parent_block_id: string | null;
};

/**
 * Map schedule_blocks rows to clash-detection inputs. Only TOP-LEVEL blocks
 * (parent_block_id === null) with both a start and an end are considered — a
 * "part" nested under a parent is legitimately inside the parent's window and
 * must never read as a clash. Unparseable timestamps are dropped.
 */
export function clashBlocksFromScheduleRows(
  rows: ReadonlyArray<ScheduleBlockLike>,
): ScheduleClashBlock[] {
  return rows
    .filter((r) => r.parent_block_id == null && !!r.start_at && !!r.end_at)
    .map((r) => ({
      label: (r.label ?? '').trim() || 'A schedule item',
      timeLabel: formatBlockTime(r.start_at as string),
      startMs: Date.parse(r.start_at as string),
      endMs: Date.parse(r.end_at as string),
    }));
}

/**
 * Pure overlap detection (unit-tested). Two blocks clash iff their [start, end)
 * intervals strictly overlap — touching endpoints (one ends exactly when the
 * next starts) do NOT clash. Capped so a pathological schedule can't flood the
 * digest; the restraint engine dedups downstream regardless.
 */
export function scheduleClashesFromBlocks(
  blocks: ReadonlyArray<ScheduleClashBlock>,
  maxClashes = 6,
): SnapshotScheduleClash[] {
  const valid = blocks
    .filter((b) => Number.isFinite(b.startMs) && Number.isFinite(b.endMs) && b.endMs > b.startMs)
    .sort((a, b) => a.startMs - b.startMs);
  const out: SnapshotScheduleClash[] = [];
  for (let i = 0; i < valid.length && out.length < maxClashes; i++) {
    const a = valid[i]!;
    for (let j = i + 1; j < valid.length && out.length < maxClashes; j++) {
      const b = valid[j]!;
      // Sorted by start → once a later block begins at/after `a` ends, nothing
      // further out can overlap `a` either. b.startMs >= a.startMs by the sort,
      // so strict overlap reduces to b.startMs < a.endMs.
      if (b.startMs >= a.endMs) break;
      out.push({ itemA: a.label, itemB: b.label, slot: a.timeLabel });
    }
  }
  return out;
}

// ---- GRD-03 price-change + GRD-09 availability-change (global vendor history)

/** How far back a vendor price move / availability block counts as "recent". */
export const PRICE_AVAILABILITY_WINDOW_DAYS = 45;

/** A vendor_service_price_history row, reduced for the pure mapper. */
export type PriceHistoryRow = {
  vendorProfileId: string;
  category: string | null;
  oldPricePhp: number | null;
  newPricePhp: number | null;
  changedAt: string; // ISO
};

/**
 * Collapse the recent price-history rows to one net change per (vendor,
 * category): old = the earliest old price in the window, new = the latest new
 * price. Only vendors the couple actually watches (present in `nameById`) are
 * kept — a change to some other vendor is not their concern. The GRD-03 trigger
 * fires only when new > old, so a raise-then-drop that nets flat stays quiet.
 */
export function priceChangesFromHistory(
  rows: ReadonlyArray<PriceHistoryRow>,
  nameById: ReadonlyMap<string, string>,
): SnapshotPriceChange[] {
  const byKey = new Map<string, { vendor: string; category: string; old: number; latest: number }>();
  const sorted = [...rows].sort((a, b) => a.changedAt.localeCompare(b.changedAt));
  for (const r of sorted) {
    const vendor = nameById.get(r.vendorProfileId);
    if (!vendor) continue;
    if (r.oldPricePhp == null || r.newPricePhp == null) continue;
    const category = (r.category ?? '').replace(/[_-]+/g, ' ').trim() || 'a service';
    const key = `${r.vendorProfileId}:${category}`;
    const cur = byKey.get(key);
    if (!cur) byKey.set(key, { vendor, category, old: r.oldPricePhp, latest: r.newPricePhp });
    else cur.latest = r.newPricePhp; // sorted asc → the last row wins as "new"
  }
  return [...byKey.values()].map((v) => ({
    vendor: v.vendor,
    category: v.category,
    oldPricePhp: v.old,
    newPricePhp: v.latest,
  }));
}

/** A vendor_calendar_blocks row, reduced for the pure mapper. */
export type AvailabilityBlockRow = {
  vendorProfileId: string;
  blockedAt: string; // ISO
  blockedUntil: string; // ISO
  /** "Not available" repeats + hours (2026-10-14, `lib/not-available.ts`). Absent = a one-off, all day. */
  repeat?: RepeatRule;
  repeatUntil?: string | null;
  dayPart?: DayPart;
};

/**
 * A watched vendor "just became busy on your date": a block whose interval
 * overlaps the couple's event day. Only recently-created blocks reach this (the
 * query filters on created_at), so a block overlapping the date IS the change.
 * One alert per vendor; unknown/unwatched vendors dropped.
 */
export function availabilityChangesFromBlocks(
  rows: ReadonlyArray<AvailabilityBlockRow>,
  nameById: ReadonlyMap<string, string>,
  eventDateIso: string | null,
  dateLabel: string,
  status = 'newly booked',
): SnapshotAvailabilityChange[] {
  if (!eventDateIso) return [];
  // The event "day" is the Asia/Manila calendar day (PH, UTC+8, no DST) — same
  // convention as vendors_blocked_on_date. Anchoring to +08:00 (not the server's
  // UTC/local midnight) keeps a block right at the day boundary from being
  // attributed to the wrong day.
  const dayStart = new Date(`${eventDateIso.slice(0, 10)}T00:00:00+08:00`).getTime();
  const dayEnd = dayStart + 86_400_000;
  if (Number.isNaN(dayStart)) return [];
  const seen = new Set<string>();
  const out: SnapshotAvailabilityChange[] = [];
  for (const r of rows) {
    const vendor = nameById.get(r.vendorProfileId);
    if (!vendor || seen.has(r.vendorProfileId)) continue;
    const from = Date.parse(r.blockedAt);
    const until = Date.parse(r.blockedUntil);
    if (Number.isNaN(from) || Number.isNaN(until)) continue;
    // A part of the day (a morning) never makes a supplier busy on the date; a REPEAT covers it by the ONE rule.
    if ((r.dayPart ?? 'all_day') !== 'all_day') continue;
    const repeats = (r.repeat ?? 'once') !== 'once';
    const covers = repeats
      ? blockClosesDay(
          { startDate: manilaDayOf(r.blockedAt), endDate: manilaDayOf(r.blockedUntil), repeat: r.repeat, repeatUntil: r.repeatUntil ?? null, dayPart: 'all_day' },
          eventDateIso.slice(0, 10),
        )
      : // Interval [from, until) overlaps the event day [dayStart, dayEnd).
        from < dayEnd && until > dayStart;
    if (covers) {
      seen.add(r.vendorProfileId);
      out.push({ vendor, date: dateLabel, status });
    }
  }
  return out;
}

/** An empty snapshot for a given event type — the no-fabrication baseline. */
function emptySnapshot(eventType: string): PlanningSnapshot {
  return {
    eventType,
    payments: [],
    statutory: [],
    shortlist: [],
    priceChanges: [],
    contracts: [],
    inquiries: [],
    budget: null,
    dateClusters: [],
    scheduleClash: [],
    availability: [],
  };
}

// ---- DB wrapper -------------------------------------------------------------

/**
 * 📅 The day a supplier's free or taken day is asked about: a day that is known and has not come yet. On the event day and
 * after it nobody is told to "book them soon".
 */
export function dayToStillBookFor(eventDate: string | null, precision: string | null | undefined, now: Date): string | null {
  const day = knownEventDay(eventDate, precision);
  return day && day > manilaDayOf(now.toISOString()) ? day : null;
}

/**
 * GRD-03 price rises + GRD-09 availability changes for the vendors a couple
 * shortlisted/booked. Shared by the notify snapshot (buildPlanningSnapshot) AND
 * the in-app Overview watch rail (event-dashboard) so both show the same
 * signals. Takes an ADMIN client — the vendor_service_price_history table is
 * RLS'd to vendor-owner + admin, so a couple client can't read it. Fail-soft: a
 * missing table / read error leaves both empty. Only marketplace-linked vendors
 * (a non-null id) are watched; manual vendor rows are skipped.
 */
export async function loadVendorChangeSignals(
  admin: SupabaseClient,
  watchedVendors: ReadonlyArray<{ id: string | null; name: string | null }>,
  eventDate: string | null,
  precision: string | null | undefined,
  now: Date = new Date(),
): Promise<{ priceChanges: SnapshotPriceChange[]; availability: SnapshotAvailabilityChange[] }> {
  const watched = watchedVendors.filter(
    (v): v is { id: string; name: string | null } => !!v.id,
  );
  const watchedIds = [...new Set(watched.map((v) => v.id))];
  if (watchedIds.length === 0) return { priceChanges: [], availability: [] };

  const nameById = new Map<string, string>();
  for (const v of watched) {
    if (!nameById.has(v.id)) nameById.set(v.id, v.name ?? 'A supplier you saved');
  }
  const sinceIso = new Date(
    now.getTime() - PRICE_AVAILABILITY_WINDOW_DAYS * 86_400_000,
  ).toISOString();
  const bookableDay = dayToStillBookFor(eventDate, precision, now);
  const dateLabel = eventDate
    ? new Date(`${eventDate.slice(0, 10)}T00:00:00`).toLocaleDateString('en-PH', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : 'your date';

  const [{ data: priceRows }, { data: blockRows }, { data: freedRows }] = await Promise.all([
    admin
      .from('vendor_service_price_history')
      .select('vendor_profile_id, category, old_price_php, new_price_php, changed_at')
      .in('vendor_profile_id', watchedIds)
      .gte('changed_at', sinceIso),
    admin
      .from('vendor_calendar_blocks')
      .select(`vendor_profile_id, blocked_at, blocked_until, created_at, ${NOT_AVAILABLE_COLUMNS}`)
      .in('vendor_profile_id', watchedIds)
      .gte('created_at', sinceIso),
    admin
      .from('vendor_availability_freed')
      .select(`vendor_profile_id, blocked_at, blocked_until, freed_at, ${NOT_AVAILABLE_COLUMNS}`)
      .in('vendor_profile_id', watchedIds)
      .gte('freed_at', sinceIso),
  ]);

  const toBlockRow = (r: unknown): AvailabilityBlockRow => {
    const f = notAvailableFieldsOf(r as { repeat_rule?: unknown; repeat_until?: unknown; day_part?: unknown });
    return {
      vendorProfileId: (r as { vendor_profile_id: string }).vendor_profile_id,
      blockedAt: (r as { blocked_at: string }).blocked_at,
      blockedUntil: (r as { blocked_until: string }).blocked_until,
      repeat: f.repeat,
      repeatUntil: f.repeatUntil,
      dayPart: f.dayPart,
    };
  };

  // "Newly booked" (a current block on the date) + "available again" (a block
  // that covered the date was just removed). Same overlap logic, opposite
  // direction. The restraint engine dedups per vendor+date if both churn.
  const availability = [
    ...availabilityChangesFromBlocks(
      (blockRows ?? []).map(toBlockRow),
      nameById,
      bookableDay,
      dateLabel,
      'newly booked',
    ),
    ...availabilityChangesFromBlocks(
      (freedRows ?? []).map(toBlockRow),
      nameById,
      bookableDay,
      dateLabel,
      'available again',
    ),
  ];

  return {
    priceChanges: priceChangesFromHistory(
      (priceRows ?? []).map((r) => ({
        vendorProfileId: (r as { vendor_profile_id: string }).vendor_profile_id,
        category: (r as { category: string | null }).category,
        oldPricePhp: (r as { old_price_php: number | null }).old_price_php,
        newPricePhp: (r as { new_price_php: number | null }).new_price_php,
        changedAt: (r as { changed_at: string }).changed_at,
      })),
      nameById,
    ),
    availability,
  };
}

/**
 * Build a PlanningSnapshot for one event from real data. Every read is
 * fail-soft (a missing table / column leaves that input empty — the triggers
 * simply don't fire); nothing here fabricates a value.
 */
export async function buildPlanningSnapshot(
  admin: SupabaseClient,
  eventId: string,
  eventType: string,
): Promise<PlanningSnapshot> {
  const snap = emptySnapshot(eventType);

  // GRD-05's money comes from `resolveEventMoney` — THE resolver, the same call
  // `/budget` renders (BA8). It is issued alongside the guard-specific reads
  // rather than inside them: it owns its own SELECTs, is fail-soft on a missing
  // table, and is the ONE place the couple's committed total is computed.
  const [
    { data: eventRow },
    { data: lineRows },
    { data: payRows },
    money,
    { data: vendorRows },
    { data: paperworkRows },
    { data: threadRows },
    { data: scheduleRows },
  ] = await Promise.all([
    admin
      .from('events')
      // `estimated_budget_centavos` is NOT read here any more — the resolver
      // reads it (from `events_host`, which grants service_role explicitly) and
      // returns it as `EventMoney.targetPhp`. Two reads of one target is how
      // two books start.
      .select('event_date, event_date_precision')
      .eq('event_id', eventId)
      .maybeSingle(),
    admin
      .from('event_vendor_line_items')
      .select(`line_item_id, vendor_id, amount_php, due_date, event_vendors(vendor_name, status, ${BOOKING_ENDS_EMBED})`)
      .eq('event_id', eventId),
    admin
      .from('event_vendor_payments')
      .select(`vendor_id, line_item_id, ${PLAN_PAYMENT_COLUMNS}`)
      .eq('event_id', eventId)
      // A payment the supplier says never arrived settles nothing: its reminder stays.
      .is('payment_refused_at', null),
    // GRD-05 · the couple's money, from the one calculator. `orders` are read
    // in here too — under the resolver's rules, which exclude a vendor-payer
    // booking fee stamped with this event_id and file a `submitted` order as an
    // ESTIMATE rather than a commitment. Fail-soft: a throw leaves GRD-05
    // silent, which is the honest failure. Warning on a number no other screen
    // prints is the defect this whole change exists to close.
    resolveEventMoney(admin, eventId).catch((e: unknown) => {
      logQueryError(
        'buildPlanningSnapshot (resolveEventMoney)',
        e as { message?: string },
        { event_id: eventId },
        'graceful_degrade',
      );
      return null;
    }),
    admin
      .from('event_vendors')
      .select('status, total_cost_php, category, vendor_name, marketplace_vendor_id')
      .eq('event_id', eventId)
      .is('archived_at', null),
    admin
      .from('event_paperwork')
      .select('document_type, status')
      .eq('event_id', eventId),
    admin
      .from('chat_threads')
      // vendor_profiles has no `category` column — services[1] is the canonical
      // service slug (the same convention the marketplace bucketing uses).
      .select('created_at, event_id, vendor_profile_id, inquiry_status, kind, archived_at, vendor_first_reply_at, vendor_profiles(services)')
      .eq('event_id', eventId)
      .eq('inquiry_status', 'pending'),
    // GRD-06 clash — the run-of-show blocks (times + nesting) for overlap detection.
    // ⚠ `event_schedule_blocks`, NOT `schedule_blocks` — there has never been a
    // bare `schedule_blocks` relation in prod. PostgREST answered 42P01 and
    // supabase-js resolved `data: null`, so `blockRows ?? []` fed GRD-06 an empty
    // list on every run: the clash rule could not fire, and reported "no overlaps"
    // for every event. All four columns exist on event_schedule_blocks unchanged.
    // The phantom-COLUMN guard could not see this — it skips sites whose table is
    // unknown (select-column-scan.ts `if (!table) continue`); the companion
    // unresolved-TABLE ratchet in select-column-scan.test.ts now covers that gap.
    // ⏰ No Time-TBA chapter in the assistant's timeline — it would be told 12:00 AM (onlyTimedBlocks).
    onlyTimedBlocks(
      admin.from('event_schedule_blocks').select('label, start_at, end_at, parent_block_id').eq('event_id', eventId),
    ),
  ]);

  // --- GRD-01 payments (line items + per-line settlement) --------------------
  // 🤝 A booking registered after the event owes nothing, so none of its lines is a reminder. Refused = no reminders.
  const registered = await readRegisteredAfter(admin, { eventId });
  // 💸 With what the shops gave back off. Refused = no reminders, for the same reason.
  const payments = await refundsTakenOff((payRows ?? []) as { vendor_id: string; amount_php: number; line_item_id: string | null; vendor_confirmed_at: string | null; is_deposit_record: boolean | null }[], admin);
  // Nor does a booking that ended: its dates stay on record, and none of them is a reminder.
  const over = (r: unknown) => [(r as { event_vendors?: EndedFacts | EndedFacts[] | null }).event_vendors ?? []].flat().some(endedForNow);
  const owedLines = registered && payments ? (lineRows ?? []).filter((r) => !registered.has((r as { vendor_id: string }).vendor_id) && !over(r)) : [];
  const lineItems: BudgetLineItem[] = owedLines.map((r) => {
    const ev = (r as { event_vendors?: { vendor_name?: string } | { vendor_name?: string }[] })
      .event_vendors;
    const vendorName = Array.isArray(ev) ? ev[0]?.vendor_name : ev?.vendor_name;
    const lineItemId = (r as { line_item_id?: string | null }).line_item_id ?? null;
    return {
      vendorName: vendorName ?? 'a supplier',
      amountPhp: Number((r as { amount_php: number }).amount_php) || 0,
      // 💸 Paid, and open again because the shop gave the money back: no day, so no reminder.
      dueDate: reopenedByRefund(Number(r.amount_php) || 0, (payments ?? []).filter((p) => p.line_item_id === lineItemId)) ? null : (r as { due_date: string | null }).due_date,
      lineItemId,
    };
  });
  let totalPaymentsPhp = 0;
  const paidPhpByLineItem = new Map<string, number>();
  for (const p of payments ?? []) {
    const amount = keptPhp(p);
    totalPaymentsPhp += amount;
    const lineId = p.line_item_id;
    if (lineId) paidPhpByLineItem.set(lineId, (paidPhpByLineItem.get(lineId) ?? 0) + amount);
  }
  snap.payments = paymentsFromBudget(lineItems, totalPaymentsPhp, paidPhpByLineItem);

  // --- GRD-05 budget (ONE set of books — the resolver's, BA8) ---------------
  snap.budget = budgetFromEventMoney(money);

  // --- GRD-02 statutory (paperwork pipeline + deadline math) ------------------
  const eventDate = (eventRow as { event_date?: string | null } | null)?.event_date ?? null;
  snap.statutory = statutoryFromPaperwork(
    (paperworkRows ?? []).map((r) => ({
      documentType: (r as { document_type: PaperworkDocumentType }).document_type,
      status: (r as { status: PaperworkStatus }).status,
    })),
    eventDate,
  );

  // --- SEC-04 vendor-quiet (pending inquiry threads, name-masked) -------------
  // The one rule (`isNewInquiry`): a group chat, a withdrawn inquiry, one already answered or already booked is not
  // waiting for a supplier.
  const waitingThreads = inquiriesStillWaiting(
    threadRows ?? [],
    (vendorRows ?? [])
      .filter((v) => (CONFIRMED_VENDOR_STATUSES as readonly string[]).includes(String(v.status)))
      .map((v) => ({ event_id: eventId, marketplace_vendor_id: (v.marketplace_vendor_id as string | null) ?? null })),
  );
  snap.inquiries = inquiriesFromThreads(
    waitingThreads.map((t) => {
      const vp = (t as { vendor_profiles?: { services?: string[] | null } | { services?: string[] | null }[] })
        .vendor_profiles;
      const services = Array.isArray(vp) ? vp[0]?.services : vp?.services;
      return {
        createdAt: (t as { created_at: string }).created_at,
        vendorCategory: services?.[0] ?? null,
      };
    }),
    new Date(),
  );

  // --- GRD-06 schedule clash (overlapping run-of-show blocks) ----------------
  snap.scheduleClash = scheduleClashesFromBlocks(
    clashBlocksFromScheduleRows((scheduleRows ?? []) as ScheduleBlockLike[]),
  );

  // --- GRD-03 price-change + GRD-09 availability-change ----------------------
  // The couple's shortlisted/booked marketplace vendors → recent price rises +
  // newly-busy-on-your-date. Shared with the in-app watch rail (event-dashboard)
  // so both surfaces show the same signals.
  const signals = await loadVendorChangeSignals(
    admin,
    (vendorRows ?? []).map((v) => ({
      id: (v as { marketplace_vendor_id?: string | null }).marketplace_vendor_id ?? null,
      name: (v as { vendor_name?: string | null }).vendor_name ?? null,
    })),
    eventDate,
    (eventRow as { event_date_precision?: string | null } | null)?.event_date_precision,
  );
  snap.priceChanges = signals.priceChanges;
  snap.availability = signals.availability;

  // contracts / shortlist / dateClusters stay [] — no honest data source yet
  // (see the header comment). Never fabricate.
  return snap;
}

/**
 * Compute the weekly digest + interventions for a USER across all their couple
 * events. Aggregates each event's snapshot through the trigger engine, applies
 * restraint once over the combined set, and assembles the SEC-01 receipt.
 * Returns the rendered digest + the surfaced interventions (empty-safe).
 */
export async function computeUserAiDigest(
  admin: SupabaseClient,
  userId: string,
  now: Date,
): Promise<{ digest: string; interventions: Intervention[] }> {
  const { data: memberRows } = await admin
    .from('event_members')
    .select('event_id, events(event_type)')
    .eq('user_id', userId)
    .eq('member_type', 'couple');

  const events = (memberRows ?? []).map((m) => {
    const ev = (m as { events?: { event_type?: string } | { event_type?: string }[] }).events;
    const eventType = (Array.isArray(ev) ? ev[0]?.event_type : ev?.event_type) ?? 'wedding';
    return { eventId: (m as { event_id: string }).event_id, eventType };
  });

  if (events.length === 0) {
    const empty = emptySnapshot('wedding');
    return { digest: assembleWeeklyDigest([], empty, now, WEDDING_TERMINOLOGY), interventions: [] };
  }

  const snapshots = await Promise.all(
    events.map((e) => buildPlanningSnapshot(admin, e.eventId, e.eventType)),
  );
  const raw = snapshots.flatMap((s) => runTriggers(s, now));
  const interventions = applyRestraint(raw);
  // Digest over the first event's snapshot (for the horizon line) + all interventions.
  const digest = assembleWeeklyDigest(interventions, snapshots[0]!, now, WEDDING_TERMINOLOGY);
  return { digest, interventions };
}

/**
 * vendor-customers.ts — pure assembly for the vendor "My Customers" surface
 * (/vendor-dashboard/customers). This is a READ / SHAPE-ONLY module: it takes
 * the rows the vendor-scoped queries + RPCs already resolved (schedule pools,
 * bookings, blocks, day states, waitlist, payday installments, chat threads)
 * and shapes them into the three things that page renders:
 *
 *   1. A month grid of 6-state day cells (Full · Booked · Locked · Whitelist ·
 *      Blocked · Waitlist) + per-day event labels — the same 6-state taxonomy
 *      the /vendor-dashboard/calendar page derives (buildDayStates), extended
 *      to also fold the couple-facing waitlist into a per-day chip.
 *   2. A this-month payments roll-up (collected vs expected) from the frozen
 *      installment plan the payday RPC returns.
 *   3. A per-customer list (one row per booked/inquiring event) with a status
 *      pill + a money note (balance owed / fully paid / date full / …).
 *
 * Pure + dependency-free (no Supabase, no `server-only`) so it's trivially
 * unit-testable and safe to import from a server component. All money is PHP
 * whole-peso (the sources already round to pesos). "Today" + the visible month
 * are passed in so the module stays a pure function of its inputs.
 */

import type {
  CalendarBlockEntry,
  PoolBookingEntry,
  SchedulePool,
  VendorCalendarDayState,
} from '@/lib/vendor-schedule';
import type { PaydayInstallmentRow } from '@/lib/vendor-cashflow';
import { blockOnDay, type DayPart, type RepeatRule } from '@/lib/not-available';

/**
 * The exact slices of bookings / blocks the month builder actually reads. The
 * client-side "My Customers" calendar ships these (not the full rows) so raw
 * client-contact fields on a block (`clientName` / `clientContact` /
 * `clientNote`) never reach the browser payload. A full `PoolBookingEntry` /
 * `CalendarBlockEntry` is still assignable here (structural typing), so the
 * server caller passes its rows unchanged.
 */
export type CalendarBookingInput = Pick<
  PoolBookingEntry,
  'poolId' | 'bookedDate' | 'eventName' | 'seat'
> & {
  /**
   * The booked event's type (e.g. 'wedding' | 'debut'), for the calendar's
   * event-type filter. Optional and IGNORED by the day builder — it's threaded
   * purely so the client can narrow bookings by type without a re-fetch. Null
   * when the event's type couldn't be resolved.
   */
  eventType?: string | null;
};
export type CalendarBlockInput = Pick<
  CalendarBlockEntry,
  'poolId' | 'source' | 'startDate' | 'endDate'
> &
  /** "Not available" repeats + hours (2026-10-14). Absent = a one-off, all day — what every block was before. */
  { repeat?: RepeatRule | null; repeatUntil?: string | null; dayPart?: DayPart | null };

/**
 * The six day states, precedence order (highest first). Mirrors the taxonomy
 * in migration 20270403356945_vendor_calendar_day_states_6_state_taxonomy.sql.
 * `open` is the absence of any of these (no chip rendered).
 */
export type CustomerDayStateKind =
  | 'blocked' // a manual / synced closure block covers the date
  | 'locked' // vendor-set hard hold (day_state = locked)
  | 'whitelist' // vendor-set approve-first day (day_state = whitelist)
  | 'full' // consuming reservations >= capacity on every visible pool
  | 'booked' // 0 < consuming reservations < capacity somewhere
  | 'waitlist'; // couples are waitlisted on a date (couple-facing queue)

export type CustomerCalendarDay = {
  /** 'YYYY-MM-DD' (PH civil day). */
  date: string;
  /** Day-of-month integer, 1..31. */
  day: number;
  /** True when the date is before `today` (rendered muted). */
  past: boolean;
  /** True when the date IS today (rendered emphasised). */
  isToday: boolean;
  /** The dominant state chip for this day, or null for an open day. */
  state: CustomerDayStateKind | null;
  /** Consuming reservations (booked + external) summed across visible pools. */
  consumed: number;
  /**
   * The share of `consumed` that Setnayan brought (pool bookings), as opposed to
   * the vendor's own `external_client` blocks. `consumed - setnayanConsumed` is
   * the outside share.
   *
   * 🔑 ADDITIVE — no existing field changes meaning and the six-state precedence
   * is untouched. A day is still `booked` whoever booked it; this only says who.
   */
  setnayanConsumed: number;
  /** Sum of daily capacity across visible pools (for the "n/cap" label). */
  capacity: number;
  /** How many couples are waitlisted on this date (0 = none). */
  waitlistCount: number;
  /**
   * Pending enquiries asking about this date (0 = none).
   *
   * 🔑 DELIBERATELY NOT A `state`. The six-state precedence describes what the
   * day IS — blocked, held, approve-first, full, booked, waitlisted. An enquiry
   * is a QUESTION about the day: it holds nothing, consumes nothing, and may
   * never be answered. Folding it into the precedence would do harm in both
   * directions — an enquiry on an open day would make it look taken, and an
   * enquiry on a booked day would hide that it is booked. It rides alongside.
   *
   * ⚠ COUNT ONLY, NEVER IDENTITY. A pending enquiry is PRE-accept, and the
   * couple's identity is withheld until the vendor accepts (anonymisation-until
   * -accept). A number is the most this may ever carry; a name or a venue here
   * would route around a privacy rule the inquiry card enforces by construction.
   */
  inquiryCount: number;
  /** Short event labels for this day (e.g. booked event names). Deduped. */
  eventLabels: string[];
  /**
   * Some HOURS of the day are not available (a morning / afternoon / evening block, 2026-10-14) on a visible pool —
   * the day stays open ("Still has room · morning not available"). Never a `state`: a part of a day closes nothing.
   */
  partBlocked: boolean;
};

export type CustomerCalendarMonth = {
  /** 'YYYY-MM' key of the rendered month. */
  month: string;
  /** Weekday index (0=Sun) the 1st of the month falls on — for grid padding. */
  firstWeekday: number;
  days: CustomerCalendarDay[];
};

/** Per-pool per-day consuming/closure/state accumulation (internal). */
type DayAcc = {
  consumed: number;
  /** The share of `consumed` that came through Setnayan (pool bookings). */
  setnayanConsumed: number;
  capacity: number;
  closed: boolean;
  /** Some hours are not available (a part-day block). */
  partClosed: boolean;
  locked: boolean;
  whitelist: boolean;
  /** A `setnayan_booking` block covers the day on this pool: booked through Setnayan, so FULL — never "closed". */
  bookedFull: boolean;
};

function daysInMonthOf(month: string): number {
  const [y = 2026, m = 1] = month.split('-').map(Number);
  return new Date(y, m, 0).getDate();
}

/**
 * Build the visible month's 6-state day grid. Precedence per day:
 *   blocked > locked > whitelist > full > booked > waitlist > open.
 * "full" requires every visible pool to be at/over capacity on that date;
 * otherwise a day with any consumption reads "booked" (matches the calendar
 * page's per-pool full rule aggregated to the day level).
 */
export function buildCustomerCalendarMonth(
  pools: SchedulePool[],
  bookings: CalendarBookingInput[],
  blocks: CalendarBlockInput[],
  dayStates: VendorCalendarDayState[],
  waitlist: { requestedDate: string; pendingCount: number }[],
  month: string,
  todayIso: string,
  /**
   * Dates couples are ASKING about. Optional and last so every existing caller
   * keeps working unchanged; an omitted list simply means no enquiry markers.
   */
  inquiries: { requestedDate: string; count: number }[] = [],
): CustomerCalendarMonth {
  const daysInMonth = daysInMonthOf(month);
  const [y = 2026, m = 1] = month.split('-').map(Number);
  const firstWeekday = new Date(y, m - 1, 1).getDay();
  const dateOf = (d: number) => `${month}-${String(d).padStart(2, '0')}`;
  const poolIds = new Set(pools.map((p) => p.poolId));
  const capById = new Map(pools.map((p) => [p.poolId, p.capacity]));

  // Per (poolId, date) accumulator.
  const acc = new Map<string, Map<string, DayAcc>>();
  for (const p of pools) {
    const inner = new Map<string, DayAcc>();
    for (let d = 1; d <= daysInMonth; d++) {
      inner.set(dateOf(d), {
        consumed: 0,
        setnayanConsumed: 0,
        capacity: p.capacity,
        closed: false,
        partClosed: false,
        locked: false,
        whitelist: false,
        bookedFull: false,
      });
    }
    acc.set(p.poolId, inner);
  }

  // Booked reservations consume capacity + contribute an event label.
  const labelsByDate = new Map<string, Set<string>>();
  for (const b of bookings) {
    if (!poolIds.has(b.poolId)) continue;
    const st = acc.get(b.poolId)?.get(b.bookedDate);
    // 🔢 A by-the-piece booking is LISTED (its label below) but never takes a seat (owner 2c) — the same rule as the
    // database's `schedule_pool_taken_on`, so the calendar never calls a seat taken that the guard calls free.
    if (st && b.seat !== false) {
      st.consumed += 1;
      // A pool booking is a client Setnayan brought. The `external_client` block
      // below also consumes capacity but is the vendor's own client, so it is
      // deliberately NOT counted here — that difference is the whole point of
      // the split, and merging them is what made a full calendar unreadable
      // about where the work came from.
      st.setnayanConsumed += 1;
    }
    const set = labelsByDate.get(b.bookedDate) ?? new Set<string>();
    set.add(b.eventName);
    labelsByDate.set(b.bookedDate, set);
  }

  // Blocks: external clients consume capacity; a Setnayan-booking block is a BOOKED day; manual/synced blocks close.
  //
  // 📅 SETNAYAN_BOOKING IS A BOOKING, NOT A CLOSURE (owner 2026-11-14, `lib/closed-day.ts`: "A `setnayan_booking` block
  // marks a booked date … means full, not closed"). This loop used to fold it in with `manual` and draw the booked day
  // struck "Not available" — so on a client's Schedule month (17 Nov, Debut 18 · May 12) the ONE booked day was the
  // only day NOT marked, while every open day wore the seat-green the legend never named. Now the day is full on the
  // pools it covers and carries one Setnayan booking (the green "Booked here" dot) — unless a pool booking already
  // counted that day, so one booking is never counted twice.
  const bookedBlockDays = new Set<string>();
  for (const blk of blocks) {
    const targets = blk.poolId === null ? [...poolIds] : [blk.poolId];
    for (const poolId of targets) {
      const inner = acc.get(poolId);
      if (!inner) continue;
      for (let d = 1; d <= daysInMonth; d++) {
        const date = dateOf(d);
        // The ONE rule (`lib/not-available.ts`): a one-off range, or a repeat (every Sunday …) from its first day.
        if (!blockOnDay(blk, date)) continue;
        const st = inner.get(date);
        if (!st) continue;
        if (blk.source === 'external_client') {
          if (blk.poolId === poolId) st.consumed += 1;
        } else if (blk.source === 'setnayan_booking') {
          st.bookedFull = true;
          bookedBlockDays.add(date);
        } else if ((blk.dayPart ?? 'all_day') === 'all_day') {
          st.closed = true;
        } else {
          // A part of the day: the day stays open; only its hours are not available.
          st.partClosed = true;
        }
      }
    }
  }

  // Explicit vendor-set day states (locked / whitelist). NULL pool = org-wide.
  for (const ds of dayStates) {
    const targets = ds.poolId === null ? [...poolIds] : [ds.poolId];
    for (const poolId of targets) {
      const st = acc.get(poolId)?.get(ds.stateDate);
      if (!st) continue;
      if (ds.dayState === 'locked') st.locked = true;
      else if (ds.dayState === 'whitelist') st.whitelist = true;
    }
  }

  const inquiriesByDate = new Map(inquiries.map((i) => [i.requestedDate, i.count]));
  const waitlistByDate = new Map(
    waitlist.map((w) => [w.requestedDate, w.pendingCount]),
  );

  const days: CustomerCalendarDay[] = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = dateOf(d);
    let consumed = 0;
    let setnayanConsumed = 0;
    let capacity = 0;
    let anyClosed = false;
    let allClosed = pools.length > 0;
    let anyLocked = false;
    let anyPart = false;
    let anyWhitelist = false;
    let anyFull = false;
    let everyFull = pools.length > 0;
    for (const p of pools) {
      const st = acc.get(p.poolId)?.get(date);
      if (!st) {
        allClosed = false;
        everyFull = false;
        continue;
      }
      consumed += st.consumed;
      setnayanConsumed += st.setnayanConsumed;
      capacity += capById.get(p.poolId) ?? st.capacity;
      if (st.closed) anyClosed = true;
      else allClosed = false;
      if (st.locked) anyLocked = true;
      if (st.partClosed) anyPart = true;
      if (st.whitelist) anyWhitelist = true;
      const poolFull = st.bookedFull || st.consumed >= (capById.get(p.poolId) ?? st.capacity);
      if (poolFull && !st.closed) anyFull = true;
      if (!poolFull) everyFull = false;
    }
    // The Setnayan-booking block's ONE booking, when no pool booking already counted the day.
    if (bookedBlockDays.has(date) && setnayanConsumed === 0) {
      consumed += 1;
      setnayanConsumed += 1;
    }
    const waitlistCount = waitlistByDate.get(date) ?? 0;
    // Read but NOT used in the precedence below — see `inquiryCount`'s docblock.
    const inquiryCount = inquiriesByDate.get(date) ?? 0;

    // Precedence: blocked > locked > whitelist > full > booked > waitlist.
    let state: CustomerDayStateKind | null = null;
    if (anyClosed && allClosed) state = 'blocked';
    else if (anyLocked) state = 'locked';
    else if (anyWhitelist) state = 'whitelist';
    else if (everyFull && (capacity > 0 || bookedBlockDays.has(date))) state = 'full';
    else if (consumed > 0 || anyFull) state = 'booked';
    else if (waitlistCount > 0) state = 'waitlist';
    // A block on SOME (not all) pools still surfaces as booked/open on the rest;
    // if nothing else fired but a partial block exists, mark it blocked so the
    // vendor sees the closure.
    if (state === null && anyClosed) state = 'blocked';

    days.push({
      date,
      day: d,
      past: date < todayIso,
      isToday: date === todayIso,
      state,
      consumed,
      setnayanConsumed,
      capacity,
      waitlistCount,
      inquiryCount,
      eventLabels: [...(labelsByDate.get(date) ?? [])],
      partBlocked: anyPart,
    });
  }

  return { month, firstWeekday, days };
}

/** This-month payment roll-up from the frozen installment plan. */
export type MonthlyPaymentsSummary = {
  /** Sum of resolvable installment amounts due in the visible month. */
  expectedPhp: number;
  /** Sum of confirmed (received) installment amounts due in the visible month. */
  collectedPhp: number;
  /** Count of installments due this month whose amount couldn't resolve. */
  unresolvedCount: number;
  /** True when there is nothing scheduled this month (empty state). */
  isEmpty: boolean;
};

/**
 * Roll up the installments whose due_date falls in `month` ('YYYY-MM').
 * Installments with a null/unresolvable amount are counted (unresolvedCount)
 * but never invented into the totals — a genuinely-unknown amount stays out of
 * the "of expected" figure rather than being guessed at.
 */
export function summarizeMonthlyPayments(
  rows: PaydayInstallmentRow[],
  month: string,
): MonthlyPaymentsSummary {
  let expectedPhp = 0;
  let collectedPhp = 0;
  let unresolvedCount = 0;
  let count = 0;
  for (const r of rows) {
    if (!r.due_date || r.due_date.slice(0, 7) !== month) continue;
    count += 1;
    if (r.amount_php === null) {
      unresolvedCount += 1;
      continue;
    }
    expectedPhp += r.amount_php;
    if (r.confirmed) collectedPhp += r.amount_php;
  }
  return {
    expectedPhp,
    collectedPhp,
    unresolvedCount,
    isEmpty: count === 0,
  };
}

/**
 * Per-event money position from the FULL installment plan (all months), used
 * for the customer-row note (balance owed / fully paid). Keyed by event_id.
 */
export type EventMoneyPosition = {
  expectedPhp: number;
  collectedPhp: number;
  /** expectedPhp − collectedPhp, floored at 0. */
  balancePhp: number;
  /** True when the plan resolved to a positive total and it's fully received. */
  fullyPaid: boolean;
  /** True when every installment amount for this event was null/unresolvable. */
  allUnresolved: boolean;
  installmentCount: number;
  /**
   * The next payment still to come in — the earliest unconfirmed installment with an amount (one that is open again after a
   * refund first, then a dated one before an undated one). Null when none is left, or none resolved to an amount. The Customers › Events row says it as
   * "next ₱20,000 Nov 18" (owner 2026-10-29: the supplier's own money stays in the row's top line — price · paid · next).
   */
  nextDue: { amountPhp: number; dueDate: string | null; estimated?: true; toAgree?: true } | null;
};

export function computeEventMoneyPositions(
  rows: PaydayInstallmentRow[],
): Map<string, EventMoneyPosition> {
  const byEvent = new Map<
    string,
    { expected: number; collected: number; resolved: number; count: number; next: { amountPhp: number; dueDate: string | null; estimated?: true; toAgree?: true } | null }
  >();
  for (const r of rows) {
    const cur = byEvent.get(r.event_id) ?? {
      expected: 0,
      collected: 0,
      resolved: 0,
      count: 0,
      next: null,
    };
    cur.count += 1;
    if (r.amount_php !== null) {
      cur.resolved += 1;
      cur.expected += r.amount_php;
      if (r.confirmed) cur.collected += r.amount_php;
      else {
        const due = r.due_date ?? null;
        const n = cur.next;
        // Earliest due first; an undated one only when nothing dated is left.
        // One that is open again after a refund stands first, as in the plan; an estimate only when nothing agreed is left.
        const place = (x: { toAgree?: true; to_agree?: boolean; estimated?: boolean }) => (x.toAgree || x.to_agree ? 0 : x.estimated ? 2 : 1);
        const sooner = !n || place(r) < place(n) || (place(r) === place(n) && due !== null && (n.dueDate === null || due < n.dueDate));
        if (sooner) cur.next = { amountPhp: r.amount_php, dueDate: due, ...(r.estimated ? { estimated: true as const } : {}), ...(r.to_agree ? { toAgree: true as const } : {}) };
      }
    }
    byEvent.set(r.event_id, cur);
  }
  const out = new Map<string, EventMoneyPosition>();
  for (const [eventId, v] of byEvent) {
    const balancePhp = Math.max(0, v.expected - v.collected);
    out.set(eventId, {
      expectedPhp: v.expected,
      collectedPhp: v.collected,
      balancePhp,
      fullyPaid: v.expected > 0 && v.collected >= v.expected,
      allUnresolved: v.resolved === 0,
      installmentCount: v.count,
      nextDue: v.next,
    });
  }
  return out;
}

/** A customer row's status pill. */
export type CustomerStatus =
  | 'booked'
  | 'locked'
  | 'whitelist'
  | 'waitlist'
  | 'in_conversation';

export type CustomerRow = {
  /** event_id — the stable key. */
  eventId: string;
  /** Event display name (couples show as their event until they reveal names). */
  eventName: string;
  /** 'YYYY-MM-DD' or null. */
  eventDate: string | null;
  /** Venue name (place), or null when the couple hasn't set one. */
  place: string | null;
  status: CustomerStatus;
  /** Chat thread id for a deep-link, when one exists. */
  threadId: string | null;
  /** The money position, when the event has a booked installment plan. */
  money: EventMoneyPosition | null;
};

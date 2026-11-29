/**
 * lib/seat-plan-scope.ts — 🪑 WHO AUTO ARRANGE MAY MOVE, AND PUTTING SEATS BACK (owner 2026-11-02, live on his own
 * event, Seats › List › ⋯): *"We want to be able to remove all seated. When we click auto seat. We ask if we change all
 * seated or just the unseated ones?"*
 *
 *   · 'unseated' (the default) — Auto arrange seats only who has no seat; nobody seated moves.
 *   · 'all' — every seat is arranged again, EXCEPT a locked seat (`event_seat_assignments.locked`), which never moves.
 *   · "Clear all seats" — every seat comes off (locked ones stay unless the host says otherwise).
 *
 * Whatever comes off is kept as `RestoreSeat` rows so Undo puts back EXACTLY those chairs (table, seat, lock, who
 * placed it, when) — never over a guest or a chair someone took since.
 *
 * Pure: no I/O. Read by the seating server actions and the editor.
 * 🔒 lib/auto-arrange-asks-who-moves.test.ts
 */

export type SeatScope = 'unseated' | 'all';

export function parseSeatScope(raw: unknown): SeatScope {
  return raw === 'all' ? 'all' : 'unseated';
}

/** One seat as it stood — enough to put it back exactly. */
export type RestoreSeat = {
  guest_id: string;
  table_id: string;
  seat_number: number | null;
  locked: boolean;
  placed_by: string | null;
  placed_at: string | null;
};

type SeatRowLike = {
  guest_id: string;
  table_id: string;
  seat_number: number | null;
  locked?: boolean | null;
  placed_by?: string | null;
  placed_at?: string | null;
};

const asRestore = (a: SeatRowLike): RestoreSeat => ({
  guest_id: a.guest_id,
  table_id: a.table_id,
  seat_number: a.seat_number ?? null,
  locked: a.locked === true,
  placed_by: a.placed_by ?? null,
  placed_at: a.placed_at ?? null,
});

/**
 * The seats that come off: every unlocked seat, and the locked ones too only when `keepLocked` is false.
 * 🔒 A seat at a LOCKED TABLE (`event_tables.locked`, seat plan § 5 hard rules) counts as locked: the table is kept
 * exactly as it is. `lockedTables` holds those tables' ids.
 */
export function seatsToClear(
  assignments: readonly SeatRowLike[],
  keepLocked = true,
  lockedTables: ReadonlySet<string> = new Set(),
  keepGuests: ReadonlySet<string> = new Set(),
): RestoreSeat[] {
  return assignments.filter((a) => !isFixed(a, keepLocked, lockedTables, keepGuests)).map(asRestore);
}

const isFixed = (a: SeatRowLike, keepLocked: boolean, lockedTables: ReadonlySet<string>, keepGuests: ReadonlySet<string>) =>
  keepGuests.has(a.guest_id) || (keepLocked && (a.locked === true || lockedTables.has(a.table_id)));

/**
 * 💍 WHAT AUTO ARRANGE NEVER MOVES (walkthrough 29 Nov, N2): a locked table, the SWEETHEART table, and the COUPLE
 * wherever they sit. The seater never fills a sweetheart table and never seats the couple (`autoSeatTakesTable`,
 * `guestsStillToSeat`), so clearing them under "Seat everyone again" took the couple off their own table for good.
 * They are kept like a locked seat, on every auto-arrange path. ("Clear all seats" is the host's own act; not this.)
 */
export function arrangeKeeps(
  tables: ReadonlyArray<{ table_id: string; table_type: string; locked?: boolean | null }>,
  guests: ReadonlyArray<{ guest_id: string; role: string | null }>,
  coupleRoles: ReadonlySet<string>,
): { tables: Set<string>; guests: Set<string> } {
  return {
    tables: new Set(tables.filter((t) => t.locked === true || t.table_type === 'sweetheart_2').map((t) => t.table_id)),
    guests: new Set(guests.filter((g) => g.role !== null && coupleRoles.has(g.role)).map((g) => g.guest_id)),
  };
}

/** The seats that STAY (what the seater fills around): locked seats, every seat at a locked table, and `keepGuests`. */
export function seatsThatStay<T extends SeatRowLike>(
  assignments: readonly T[],
  keepLocked = true,
  lockedTables: ReadonlySet<string> = new Set(),
  keepGuests: ReadonlySet<string> = new Set(),
): T[] {
  return assignments.filter((a) => isFixed(a, keepLocked, lockedTables, keepGuests));
}

/** A `restore` list from the client: kept only when every field is well-formed (a junk row is dropped, never repaired). */
export function parseRestoreSeats(raw: unknown): RestoreSeat[] {
  if (!Array.isArray(raw)) return [];
  const out: RestoreSeat[] = [];
  for (const r of raw) {
    if (!r || typeof r !== 'object') continue;
    const x = r as Record<string, unknown>;
    if (typeof x.guest_id !== 'string' || typeof x.table_id !== 'string') continue;
    const seat = x.seat_number;
    if (seat !== null && !(typeof seat === 'number' && Number.isInteger(seat) && seat >= 0)) continue;
    out.push({
      guest_id: x.guest_id,
      table_id: x.table_id,
      seat_number: seat as number | null,
      locked: x.locked === true,
      placed_by: typeof x.placed_by === 'string' ? x.placed_by : null,
      placed_at: typeof x.placed_at === 'string' ? x.placed_at : null,
    });
  }
  return out;
}

/**
 * What Undo may put back NOW: a seat whose guest has no seat at the moment and whose chair nobody holds. A guest the host
 * seated by hand since — or a chair someone took — is left as it is (Undo never overwrites a later choice).
 */
export function restorableSeats(restore: readonly RestoreSeat[], current: readonly SeatRowLike[]): RestoreSeat[] {
  const seatedNow = new Set(current.map((a) => a.guest_id));
  const chairsNow = new Set(current.filter((a) => a.seat_number !== null).map((a) => `${a.table_id}#${a.seat_number}`));
  const out: RestoreSeat[] = [];
  for (const r of restore) {
    if (seatedNow.has(r.guest_id)) continue;
    const chair = r.seat_number === null ? null : `${r.table_id}#${r.seat_number}`;
    if (chair && chairsNow.has(chair)) continue;
    seatedNow.add(r.guest_id);
    if (chair) chairsNow.add(chair);
    out.push(r);
  }
  return out;
}

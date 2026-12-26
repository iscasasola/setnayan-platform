/**
 * lib/guest-import-seats.ts — 🪑 THE TABLE COLUMN OF AN UPLOADED GUEST LIST (owner 14 Dec 2026: *"so it should be upload
 * and download excel. so that is their template"* — *"they can setup the tables there as well"*).
 *
 * The host's downloaded list (`lib/guest-export-file.ts`) IS the template: download it, edit it in Excel — the Table
 * column included — and upload it again. This module turns each row's Table cell into a SEAT CHANGE the preview shows on
 * its own, or a PROBLEM said for that row and skipped. Nothing here guesses and nothing here writes: the import action
 * sends each change through the seat plan's own shipped writes (`assignGuest` / `unassignGuest`), after the host presses
 * Add, under the seat plan's edit lock.
 *
 *   · a cell naming another table      → "Move from Table 3 to Table 19";
 *   · a cell naming a table, no seat yet → "Seat at Table 19";
 *   · a cell EMPTIED on a seated guest  → "Take off their seat" (the preview says it plainly: the cell is empty);
 *   · a cell that says where they sit   → nothing.
 * A table is matched by the name it SHOWS, exactly as the file was written (`tableWords` of the shown name), or its own
 * stored name; case and spaces do not matter, and a bare number reads as "Table <n>". A file with no Table column at all
 * (the blank template, or a download that could not read the seat plan) changes no seat.
 *
 * Each problem is said for its row and that row's seat is left as it is — never guessed:
 *   unknown table · two tables with one name · table full (counted AFTER the whole file's moves) · a locked seat · a
 *   locked table · a guest who can't come (declined) · in loving memory · a request not yet on the list · a +1's own row
 *   (a +1 sits with the guest who brings them; their guest's row moves them).
 *
 * A guest moves with the +1s they bring as ONE unit (`seatDropUnit`, R3 — the seat plan's own rule). The chairs are the
 * seat plan's to pick: the action seats each unit through `assignGroup` (whole units only, the table's open chairs,
 * capacity and locked seats checked again on the server), so this module only decides WHO goes to WHICH table.
 *
 * 🔁 TWO GUESTS WHO TRADE FULL TABLES (15 Dec 2026, the Cale-Ice chart: 223 guests on 228 chairs). The plan counts room
 * after the WHOLE file's moves, so it accepts "A to Table 2, B to Table 1" when both tables are full. The writes then
 * ran one guest at a time into an open chair (`assignGroup` never evicts), so neither could go first and both were
 * skipped, on every upload. `writeSeatMoves` writes the accepted moves in the order that works, and when none can go it
 * trades two of them through the seat plan's own one-transaction swap (`swapSeats`). Nobody is taken off a seat to
 * make room.
 *
 * Pure (no server, no Supabase). 🔒 lib/guest-import-seats.test.ts · lib/guest-import-full-tables-trade.test.ts
 */
import type { CsvRow } from './csv';
import { tableWords } from './table-words';
import { effectiveCapacity } from './seat-plan-engine/geometry';
import { seatDropUnit } from './seat-list-drop';
import { REQUEST_ENTRY_SOURCE } from './guests';
import { formatCount } from './format-number';
import type { ImportPlan } from './guest-import-file';

/** A table as the seat part sees it: `shown` is the name the guest list and the file show (`readShownTableNames`). */
export type SeatTable = {
  table_id: string;
  shown: string;
  label: string;
  capacity: number;
  removed_seats?: number[] | null;
  locked?: boolean | null;
  link_group_id?: string | null;
};

/** A seat row today (`event_seat_assignments`). */
export type SeatHolder = { guest_id: string; table_id: string; seat_number: number | null; locked?: boolean | null };

/** A guest on the list (+1 rows included). */
export type SeatPerson = {
  guest_id: string;
  name: string;
  rsvp_status: string;
  passed_away?: boolean | null;
  plus_one_of_guest_id?: string | null;
  entry_source?: string | null;
};

/** What the seat part is planned against — read in one go, or not at all. */
export type SeatWorld = { tables: readonly SeatTable[]; seats: readonly SeatHolder[]; people: readonly SeatPerson[] };

/** One row of the file, as the seat part needs it. */
export type SeatFileRow = {
  line: number;
  name: string;
  /** The Table cell, as typed. */
  cell: string;
  /** The guest this row is — null for a NEW row, not on the list until Add. */
  guestId: string | null;
  /** A new row: how many seats they bring (1 + their guests), whether the file says they can't come, and their name key
   *  (`arrivingKey`) — how the action finds them once they are added. */
  arriving?: { size: number; declined: boolean; key: string };
};

export type SeatChange = {
  line: number;
  name: string;
  kind: 'seat' | 'move' | 'unseat';
  /** null = a new guest, seated once they are on the list (the action plans again then, with their id). */
  guestId: string | null;
  fromTableId: string | null;
  toTableId: string | null;
  /** Their +1s who move (or leave the seat) with them. */
  along: string[];
  /** What the preview says: "Seat at Table 19" · "Move from Table 3 to Table 19" · "Take off their seat (Table 3) …". */
  words: string;
};

export type SeatProblem = { line: number; name: string; reason: string };

export type SeatPlan = { changes: SeatChange[]; problems: SeatProblem[] };

/** The file has a Table column (`canonicalHeader('Table')` = `table`). An absent column is never "every cell empty". */
export function fileHasTableColumn(rows: readonly CsvRow[]): boolean {
  return rows.length > 0 && Object.prototype.hasOwnProperty.call(rows[0], 'table');
}

/**
 * 🪑 A WHOLE EMPTY TABLE COLUMN IS NEVER READ AS "TAKE EVERYBODY OFF": a file downloaded
 * without the tables looks exactly like one whose cells were all cleared. With two or more guests seated the seats stay;
 * one seated guest can still be cleared by their own cell. A +1 sits with their guest and is not counted apart. Rows
 * that need a look count too: a table named on one of them is a filled cell.
 */
export function tableColumnTakesEverybodyOff(rows: readonly CsvRow[], world: SeatWorld): boolean {
  if (!fileHasTableColumn(rows) || rows.some((r) => (r.table ?? '').trim() !== '')) return false;
  const people = new Map(world.people.map((p) => [p.guest_id, p] as const));
  const seated = new Set(world.seats.map((s) => s.guest_id));
  let guests = 0;
  for (const id of seated) {
    const p = people.get(id);
    if (p && !(p.plus_one_of_guest_id && people.has(p.plus_one_of_guest_id))) guests += 1;
  }
  return guests >= 2;
}

/** A new row's key, so the action can find the guest it just added (one name per file — `planGuestImport`). */
export function arrivingKey(first: string, last: string, suffix: string | null | undefined): string {
  const n = (s: string | null | undefined) => (s ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '');
  return `${n(first)}|${n(last)}|${n(suffix)}`;
}

/**
 * The seat part's rows from the guest part's own plan: every row the guest part placed (new · changed · same), with its
 * Table cell. A row that "needs a look" is skipped whole — its own reason is already said.
 */
export function seatRowsFromImport(fileRows: readonly CsvRow[], plan: ImportPlan): SeatFileRow[] {
  const out: SeatFileRow[] = [];
  for (const r of plan.rows) {
    if (r.status === 'look') continue;
    const cell = (fileRows[r.line - 2]?.table ?? '').trim();
    if (r.status === 'new') {
      if (!r.record) continue;
      out.push({
        line: r.line,
        name: r.name,
        cell,
        guestId: null,
        arriving: {
          size: 1 + Math.max(0, r.record.plus_one_count ?? 0),
          declined: r.record.rsvp_status === 'declined',
          key: arrivingKey(r.record.first_name, r.record.last_name, r.record.name_suffix),
        },
      });
    } else if (r.guestId) {
      out.push({ line: r.line, name: r.name, cell, guestId: r.guestId });
    }
  }
  return out;
}

/** Case and spaces never matter; a bare number is "Table <n>". */
export function tableKey(s: string): string {
  const k = s.replace(/^'/, '').toLowerCase().replace(/\s+/g, '');
  return /^\d+$/.test(k) ? `table${k}` : k;
}

type Found = { ids: string[]; words: string } | { problem: string };

function tableFinder(tables: readonly SeatTable[]) {
  const byShown = new Map<string, SeatTable[]>();
  const byLabel = new Map<string, SeatTable[]>();
  const add = (m: Map<string, SeatTable[]>, k: string, t: SeatTable) => {
    if (!k) return;
    const list = m.get(k) ?? [];
    if (!list.includes(t)) list.push(t);
    m.set(k, list);
  };
  for (const t of tables) {
    add(byShown, tableKey(tableWords(t.shown)), t);
    add(byShown, tableKey(t.shown), t);
    add(byLabel, tableKey(tableWords(t.label)), t);
    add(byLabel, tableKey(t.label), t);
  }
  return (cell: string): Found => {
    const k = tableKey(cell);
    const hits = byShown.get(k) ?? byLabel.get(k) ?? [];
    if (hits.length === 0) return { problem: `No table called “${cell}” — write a table’s name as your list shows it (like Table 3).` };
    // A linked run shows ONE name for all its tables: one table to the host.
    const group = hits[0]!.link_group_id ?? null;
    if (hits.length > 1 && (!group || hits.some((t) => (t.link_group_id ?? null) !== group))) {
      return { problem: `${formatCount(hits.length)} tables are called “${cell}” — rename one in the seat plan, then upload again.` };
    }
    return { ids: hits.map((t) => t.table_id), words: tableWords(hits[0]!.shown) };
  };
}

const LEFT = 'Left as it is.';

/**
 * THE SEAT PART OF ONE FILE. Rows in file order; every row with a Table change becomes exactly one change OR one
 * problem. Capacity is counted after the WHOLE file's moves: everyone who leaves a table frees their place first, then
 * each arrival in file order takes room; an arrival that does not fit is a problem, and its unit stays (still holding
 * its old seats) — counted again until every accepted change fits.
 */
export function planSeatChanges(rows: readonly SeatFileRow[], world: SeatWorld): SeatPlan {
  const find = tableFinder(world.tables);
  const tableById = new Map(world.tables.map((t) => [t.table_id, t] as const));
  const seatOf = new Map(world.seats.map((s) => [s.guest_id, s] as const));
  const personById = new Map(world.people.map((p) => [p.guest_id, p] as const));
  const shownOf = (tableId: string) => tableWords(tableById.get(tableId)?.shown ?? tableById.get(tableId)?.label ?? 'their table');
  const cannotSit = (p: SeatPerson) => p.rsvp_status === 'declined' || p.passed_away === true;
  const unitGuests = world.people.map((p) => ({
    guest_id: p.guest_id,
    plus_one_of: p.plus_one_of_guest_id ?? null,
    seated_table_id: seatOf.get(p.guest_id)?.table_id ?? null,
    declined: cannotSit(p),
  }));

  const problems: SeatProblem[] = [];
  type Cand = { row: SeatFileRow; kind: SeatChange['kind']; from: SeatHolder | null; to: { ids: string[]; words: string } | null; along: string[]; size: number; toTableId: string | null };
  const cands: Cand[] = [];
  const plusOneRows: Array<{ row: SeatFileRow; p: SeatPerson; now: SeatHolder | null; target: Found | null }> = [];

  for (const row of rows) {
    const say = (reason: string) => problems.push({ line: row.line, name: row.name, reason });
    const target = row.cell ? find(row.cell) : null;

    if (!row.guestId) {
      // A NEW row: seated once they are on the list.
      if (!target) continue;
      if ('problem' in target) {
        say(target.problem);
        continue;
      }
      if (row.arriving?.declined) {
        say('They can’t come, so they get no seat. They are still added to your list.');
        continue;
      }
      if (target.ids.some((id) => tableById.get(id)?.locked === true)) {
        say(`${target.words} is locked — unlock it in the seat plan first. They are still added to your list, with no seat.`);
        continue;
      }
      cands.push({ row, kind: 'seat', from: null, to: target, along: [], size: row.arriving?.size ?? 1, toTableId: null });
      continue;
    }

    const p = personById.get(row.guestId);
    if (!p) continue;
    const now = seatOf.get(p.guest_id) ?? null;
    // A seat at a table this read does not hold (a stale row) is never judged from a blank cell — left alone.
    if (now && !tableById.has(now.table_id)) continue;
    if (p.plus_one_of_guest_id && personById.has(p.plus_one_of_guest_id)) {
      plusOneRows.push({ row, p, now, target });
      continue;
    }
    if (target && 'problem' in target) {
      // An unknown name on a row whose seat would not change anyway still says so: the host typed it on purpose.
      say(target.problem);
      continue;
    }
    const unchanged = target ? Boolean(now && target.ids.includes(now.table_id)) : !now;
    if (unchanged) continue;

    const unit = seatDropUnit(p.guest_id, unitGuests);
    const party = unit.party.filter((id) => {
      const q = personById.get(id);
      return q && !cannotSit(q);
    });

    if (!target) {
      // 🪑 The cell was emptied on a seated guest: they come off their seat (their +1s at that table with them).
      const from = now!;
      const also = party.filter((id) => seatOf.get(id)?.table_id === from.table_id);
      if (from.locked || also.some((id) => seatOf.get(id)?.locked)) {
        say(`Their seat is locked — unlock it in the seat plan to take them off. ${LEFT}`);
        continue;
      }
      if (tableById.get(from.table_id)?.locked) {
        say(`${shownOf(from.table_id)} is locked — unlock it in the seat plan first. ${LEFT}`);
        continue;
      }
      cands.push({ row, kind: 'unseat', from, to: null, along: also, size: 0, toTableId: null });
      continue;
    }

    if (p.passed_away) {
      say(`In loving memory — they keep no seat. ${LEFT}`);
      continue;
    }
    if (p.rsvp_status === 'declined') {
      say(`They told you they can’t come, so they have no seat. ${LEFT}`);
      continue;
    }
    if (p.entry_source === REQUEST_ENTRY_SOURCE) {
      say(`They asked to join and aren’t on your list yet — no seat until you add them. ${LEFT}`);
      continue;
    }
    if (now?.locked || party.some((id) => seatOf.get(id)?.locked)) {
      say(`Their seat is locked — unlock it in the seat plan to move them. ${LEFT}`);
      continue;
    }
    if (now && tableById.get(now.table_id)?.locked) {
      say(`${shownOf(now.table_id)} is locked — unlock it in the seat plan first. ${LEFT}`);
      continue;
    }
    if (target.ids.some((id) => tableById.get(id)?.locked === true)) {
      say(`${target.words} is locked — unlock it in the seat plan first. ${LEFT}`);
      continue;
    }
    cands.push({ row, kind: now ? 'move' : 'seat', from: now, to: target, along: party, size: 1 + party.length, toTableId: null });
  }

  // ── Capacity, after the whole file's moves ──────────────────────────────────────────────────────────────────────
  const taken0 = new Map<string, number>();
  for (const s of world.seats) taken0.set(s.table_id, (taken0.get(s.table_id) ?? 0) + 1);
  const roomOf = (id: string) => {
    const t = tableById.get(id);
    return t ? effectiveCapacity(t.capacity, t.removed_seats) : 0;
  };
  let live = cands.slice();
  for (;;) {
    const taken = new Map(taken0);
    for (const c of live) {
      // Everyone this change lifts frees their place first (the lead, and each +1 who holds a seat).
      for (const id of [c.row.guestId, ...c.along]) {
        const s = id ? seatOf.get(id) : undefined;
        if (s) taken.set(s.table_id, (taken.get(s.table_id) ?? 0) - 1);
      }
    }
    let over: Cand | null = null;
    for (const c of live) {
      if (!c.to) continue;
      const fit = c.to.ids.find((id) => roomOf(id) - (taken.get(id) ?? 0) >= c.size) ?? null;
      if (!fit) {
        over = c;
        break;
      }
      c.toTableId = fit;
      taken.set(fit, (taken.get(fit) ?? 0) + c.size);
    }
    if (!over) break;
    const seats = c0Seats(over.to!.ids, roomOf);
    problems.push({
      line: over.row.line,
      name: over.row.name,
      reason: `${over.to!.words} is full — it seats ${formatCount(seats)}, counting the other changes in this file${
        over.size > 1 ? ` (they need ${formatCount(over.size)} seats with their guests)` : ''
      }. ${over.row.guestId ? LEFT : 'They are still added to your list, with no seat.'}`,
    });
    live = live.filter((c) => c !== over);
  }

  // ── A +1's own row: they sit with the guest who brings them ─────────────────────────────────────────────────────
  const moverOf = new Map<string, Cand>();
  for (const c of live) for (const id of c.along) moverOf.set(id, c);
  const wantedOf = new Map(cands.map((c) => [c.row.guestId, c] as const));
  for (const { row, p, now, target } of plusOneRows) {
    const lead = moverOf.get(p.guest_id);
    const finalTable = lead ? (lead.kind === 'unseat' ? null : lead.toTableId) : (now?.table_id ?? null);
    if (target && 'problem' in target) {
      problems.push({ line: row.line, name: row.name, reason: target.problem });
      continue;
    }
    const matches = (tableId: string | null) => (target ? Boolean(tableId && target.ids.includes(tableId)) : tableId === null);
    if (matches(finalTable) || matches(now?.table_id ?? null)) continue;
    const bringer = personById.get(p.plus_one_of_guest_id!)?.name ?? 'their guest';
    const refusedLead = wantedOf.get(p.plus_one_of_guest_id!);
    problems.push({
      line: row.line,
      name: row.name,
      reason:
        refusedLead && !live.includes(refusedLead)
          ? `A +1 sits with ${bringer}, who stays where they are — see their row. ${LEFT}`
          : `A +1 sits with the guest who brings them — change ${bringer}’s table instead. ${LEFT}`,
    });
  }

  const changes: SeatChange[] = [];
  for (const c of live) {
    const withThem = c.along.length ? ` · ${formatCount(c.along.length)} ${c.along.length === 1 ? '+1 goes' : '+1s go'} with them` : '';
    const fromWords = c.from ? shownOf(c.from.table_id) : '';
    const toWords = c.toTableId ? shownOf(c.toTableId) : '';
    const words =
      c.kind === 'unseat'
        ? `Take off their seat at ${fromWords} — their Table cell is empty${withThem}`
        : c.kind === 'move'
          ? `Move from ${fromWords} to ${toWords}${withThem}`
          : `Seat at ${toWords}${withThem}`;
    changes.push({
      line: c.row.line,
      name: c.row.name,
      kind: c.kind,
      guestId: c.row.guestId,
      fromTableId: c.from?.table_id ?? null,
      toTableId: c.toTableId,
      along: c.along,
      words,
    });
  }
  problems.sort((a, b) => a.line - b.line);
  return { changes, problems };
}

/** The seats a (possibly linked) table offers in all — said in "is full". */
function c0Seats(ids: readonly string[], roomOf: (id: string) => number): number {
  return ids.reduce((n, id) => n + roomOf(id), 0);
}

/** What one seat write answered: seated · their seat is locked · no open chair there yet · the write failed. */
export type SeatWriteAnswer = 'done' | 'locked' | 'wait' | 'failed';

/**
 * 🔁 WRITE THE ACCEPTED MOVES (`changes`: every seat and move with a guest and a table; the unseats are already done).
 * Each round seats everyone who has an open chair; a move with no chair yet waits for the round after. When a whole
 * round seats nobody, two waiting guests trade: one who wants a full table, and one who sits there and waits to leave.
 * The trade is one swap (`io.swap`), so the first lands at their table and the other holds the chair left behind, from
 * which they move on (or are already where they wanted). Only guests who move alone trade; a guest who brings +1s
 * waits. `seatedAt` is the table each guest sits at before the first write. What still waits at the end is skipped.
 */
export async function writeSeatMoves(
  changes: readonly SeatChange[],
  seatedAt: ReadonlyMap<string, string>,
  io: { seat: (c: SeatChange) => Promise<SeatWriteAnswer>; swap: (guestA: string, guestB: string) => Promise<boolean> },
): Promise<{ done: number; skipped: number }> {
  const at = new Map(seatedAt);
  let done = 0;
  let skipped = 0;
  let trades = 0;
  let waiting = changes.filter((c) => c.guestId && c.toTableId);
  skipped += changes.length - waiting.length;
  while (waiting.length > 0) {
    let moved = false;
    const next: SeatChange[] = [];
    for (const c of waiting) {
      const answer = await io.seat(c);
      if (answer === 'done') {
        done += 1;
        moved = true;
        for (const id of [c.guestId!, ...c.along]) at.set(id, c.toTableId!);
      } else if (answer === 'wait') {
        next.push(c);
      } else {
        skipped += 1;
      }
    }
    waiting = next;
    if (moved || waiting.length === 0) continue;
    // Nobody could go. Trade two who move alone: `a` wants the table `b` sits at, and `b` waits to leave it.
    const alone = waiting.filter((c) => c.along.length === 0 && at.has(c.guestId!));
    const a = alone.find((c) => at.get(c.guestId!) !== c.toTableId && alone.some((d) => d !== c && at.get(d.guestId!) === c.toTableId));
    const b = a ? alone.find((d) => d !== a && at.get(d.guestId!) === a.toTableId) : undefined;
    if (!a || !b || trades >= changes.length || !(await io.swap(a.guestId!, b.guestId!))) break;
    trades += 1;
    const from = at.get(a.guestId!)!;
    at.set(a.guestId!, a.toTableId!);
    at.set(b.guestId!, from);
  }
  return { done, skipped: skipped + waiting.length };
}

/**
 * 🪑 THE WAITING SEAT CHANGES, SETTLED ON THE PLAN AS IT IS NOW (owner 26 Dec 2026, "Fix those three").
 *
 * Seat changes wait for Done (`lib/seat-plan-pending.ts`), but a TABLE is deleted at once and a GUEST can decline at any
 * time. A change made before that still named them, so on Done:
 *   · a chair change, a swap or an auto arrange naming a deleted table was refused — and as the list stops at the first
 *     refusal, Done was blocked every time after that;
 *   · a guest who had declined was put in the seat that was waiting for them.
 *
 * So the list is read through this first. A change that names nothing gone is returned AS IS (the same object). One that
 * does keeps every part that still stands:
 *   · a guest headed for a deleted table goes back to "To seat" — what the delete says — never back to an old chair
 *     somebody else may have been given since;
 *   · a guest who declined and holds no saved seat takes none;
 *   · a chair change on a deleted table is dropped.
 * Nothing is thrown away from the stored list: the editor DERIVES this, so Undo on the table brings it all back.
 *
 * Pure: no React, no Supabase, no Node. 🔒 lib/seat-plan-settle.test.ts
 */

import { formatCount } from '@/lib/format-number';
import { SEAT_WRITE_MAX } from '@/lib/seat-check';
import {
  applySeatOp,
  readPlanId,
  seatChangeCount,
  writePlanId,
  type PendingCall,
  type PendingSeatChange,
  type PendingSeatOp,
  type PlanForList,
  type SeatFacts,
} from '@/lib/seat-plan-pending';

type TableFacts = { table_id: string; removed_seats?: number[] | null };

const TABLE_FIELDS = new Set(['table_id', 'table_id_a', 'table_id_b']);
/** Calls that each fill or change ONE table by themselves: the ones on a table that is still there are sent as they are. */
const ONE_TABLE_CALLS: ReadonlySet<PendingCall['call']> = new Set(['assignGroup', 'seatRoleAtTable', 'setTableSeat']);

const fieldOf = (c: PendingCall, key: string): string | null => c.fields.find(([k]) => k === key)?.[1] ?? null;
const planOf = (c: PendingCall): PlanForList | null => (c.call === 'acceptArrange' ? readPlanId(fieldOf(c, 'plan_id') ?? '') : null);

/** Every table a change names — in what it draws and in what it sends. */
export function tablesNamed(c: PendingSeatChange): Set<string> {
  const out = new Set<string>();
  for (const op of c.ops) if (op.type === 'seat' || op.type === 'seatGroup') out.add(op.tableId);
  for (const ch of c.chairs ?? []) out.add(ch.tableId);
  for (const call of c.calls) for (const [k, v] of call.fields) if (TABLE_FIELDS.has(k) && v) out.add(v);
  return out;
}

/** The guests who take no seat: they declined, and no saved seat is theirs (a role holder whose stand-in is coming keeps
 *  the seat, so they can still be moved). The seat plan never offers a declined guest a chair, so none was meant. */
export function guestsNotComing(saved: ReadonlyArray<SeatFacts & { rsvp_status?: string | null }>): Set<string> {
  return new Set(saved.filter((g) => g.rsvp_status === 'declined' && !g.seated_table_id).map((g) => g.guest_id));
}

/** `guest_id` + the rest in one field, at most `SEAT_WRITE_MAX` people a write (the server refuses a longer list). */
function chunks<T>(xs: readonly T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < xs.length; i += SEAT_WRITE_MAX) out.push(xs.slice(i, i + SEAT_WRITE_MAX));
  return out;
}

function takeOff(eventId: string, ids: readonly string[]): PendingCall[] {
  return chunks(ids).map(([first, ...also]) => ({
    call: 'unassignGuest',
    fields: [['event_id', eventId], ['guest_id', first!], ...(also.length ? [['also', also.join(',')] as [string, string]] : [])],
  }));
}

/** The same seats, written plainly: everyone who moves comes off first, then each sits where they end up — so two people
 *  trading chairs never meet in one. */
function plainWrites(eventId: string, before: readonly SeatFacts[], after: readonly SeatFacts[], movers: ReadonlySet<string>): PendingCall[] {
  const was = new Map(before.map((g) => [g.guest_id, g] as const));
  const now = new Map(after.map((g) => [g.guest_id, g] as const));
  const moved = [...movers].flatMap((id) => {
    const a = was.get(id);
    const b = now.get(id);
    return a && b && (a.seated_table_id !== b.seated_table_id || a.seat_number !== b.seat_number) ? [b] : [];
  });
  const calls = takeOff(eventId, moved.filter((g) => was.get(g.guest_id)!.seated_table_id).map((g) => g.guest_id));
  const byTable = new Map<string, SeatFacts[]>();
  for (const g of moved) {
    if (!g.seated_table_id) continue;
    if (g.seat_number === null) calls.push({ call: 'assignGuest', fields: [['event_id', eventId], ['table_id', g.seated_table_id], ['guest_id', g.guest_id]] });
    else byTable.set(g.seated_table_id, [...(byTable.get(g.seated_table_id) ?? []), g]);
  }
  for (const [tableId, seats] of byTable) {
    for (const [first, ...along] of chunks(seats)) {
      const chair = first!.seat_number; // a form field, from 0 as the action reads it — never words
      calls.push({
        call: 'assignGuest',
        fields: [
          ['event_id', eventId],
          ['table_id', tableId],
          ['guest_id', first!.guest_id],
          ['seat_number', String(chair)],
          ...(along.length ? [['along', JSON.stringify(along.map((g) => ({ guest_id: g.guest_id, seat_number: g.seat_number })))] as [string, string]] : []),
        ],
      });
    }
  }
  return calls;
}

export function settleSeatChanges<G extends SeatFacts, T extends TableFacts>(
  list: readonly PendingSeatChange[],
  savedGuests: readonly G[],
  savedTables: readonly T[],
  goneTables: ReadonlySet<string>,
  notComing: ReadonlySet<string>,
): PendingSeatChange[] {
  if (list.length === 0 || (goneTables.size === 0 && notComing.size === 0)) return list as PendingSeatChange[];
  // Who sits where as each change is reached. A seat at a table that is gone went with it.
  let state: SeatFacts[] = savedGuests.map((g) => (g.seated_table_id && goneTables.has(g.seated_table_id) ? { ...g, seated_table_id: null, seat_number: null } : g));
  let touched = false;
  const out: PendingSeatChange[] = [];

  for (const c of list) {
    const plans = c.calls.map(planOf);
    const seatsNobody = (op: PendingSeatOp) =>
      op.type === 'seat' ? goneTables.has(op.tableId) || notComing.has(op.guestId) : op.type === 'seatGroup' ? goneTables.has(op.tableId) || op.ids.some((id) => notComing.has(id)) : false;
    const seated = new Set(state.filter((g) => g.seated_table_id).map((g) => g.guest_id));
    const hit =
      c.ops.some(seatsNobody) ||
      [...tablesNamed(c)].some((id) => goneTables.has(id)) ||
      // A plan takes people off first: one whose seat already went has none to take off, and the database refuses that.
      plans.some((p) => p !== null && (p.clear.some((id) => !seated.has(id)) || p.rows.some((r) => goneTables.has(r.table) || notComing.has(r.guest_id))));
    const before = state;
    if (!hit) {
      for (const op of c.ops) state = applySeatOp(state, op);
      out.push(c);
      continue;
    }
    touched = true;

    const ops = c.ops.flatMap((op): PendingSeatOp[] => {
      if (op.type === 'seat') return seatsNobody(op) ? [{ type: 'unseat', guestId: op.guestId }] : [op];
      if (op.type !== 'seatGroup') return [op];
      const stay = goneTables.has(op.tableId) ? [] : op.ids.filter((id) => !notComing.has(id));
      const off = op.ids.filter((id) => !stay.includes(id));
      return [...off.map((guestId) => ({ type: 'unseat' as const, guestId })), ...(stay.length ? [{ ...op, ids: stay }] : [])];
    });
    for (const op of ops) state = applySeatOp(state, op);
    const chairs = c.chairs?.filter((ch) => !goneTables.has(ch.tableId)) ?? [];
    const movers = new Set(ops.flatMap((op) => (op.type === 'seat' || op.type === 'unseat' ? [op.guestId] : [])));
    const eventId = c.calls.map((x) => fieldOf(x, 'event_id')).find(Boolean) ?? '';

    let calls: PendingCall[];
    if (plans.some((p) => p !== null)) {
      // An engine's plan stays ONE write: the same plan without the tables and the people that are gone.
      calls = c.calls.flatMap((x, i): PendingCall[] => {
        const p = plans[i];
        if (!p) return [x];
        const rows = p.rows.filter((r) => !goneTables.has(r.table) && !notComing.has(r.guest_id));
        const clear = p.clear.filter((id) => seated.has(id));
        if (rows.length === 0 && clear.length === 0 && p.newTables.length === 0) return [];
        const positions = Object.fromEntries(Object.entries(p.positions).filter(([id]) => !goneTables.has(id)));
        const plan_id = writePlanId({ ...p, rows, clear, positions });
        return [{ ...x, fields: x.fields.map(([k, v]) => [k, k === 'plan_id' ? plan_id : v]) }];
      });
    } else if (c.calls.some((x) => x.call === 'lockAndFill')) {
      // "Fill the rest" plans again on the server, which would not be what is drawn any more: what is drawn is sent.
      const now = new Map(state.map((g) => [g.guest_id, g] as const));
      const clear = [...movers].filter((id) => seated.has(id));
      const rows = [...movers].flatMap((id) => {
        const g = now.get(id);
        return g?.seated_table_id && g.seat_number !== null ? [{ guest_id: id, table: g.seated_table_id, seat_number: g.seat_number }] : [];
      });
      const plan_id = writePlanId({ base: 'rebase', clear, newTables: [], positions: {}, rows, unseated: 0 });
      calls = clear.length || rows.length ? [{ call: 'acceptArrange', fields: [['event_id', eventId], ['plan_id', plan_id]] }] : [];
    } else if (c.calls.every((x) => ONE_TABLE_CALLS.has(x.call))) {
      const off = ops.flatMap((op) => (op.type === 'unseat' && seated.has(op.guestId) ? [op.guestId] : []));
      calls = [...takeOff(eventId, off), ...c.calls.filter((x) => !goneTables.has(fieldOf(x, 'table_id') ?? ''))];
    } else {
      calls = plainWrites(eventId, before, state, movers);
    }
    if (calls.length === 0 && chairs.length === 0) continue;

    const lostTable = [...tablesNamed(c)].some((id) => goneTables.has(id));
    const why = lostTable ? 'the table was deleted' : 'a guest declined';
    const { chairs: _was, ...rest } = c;
    out.push({ ...rest, detail: ops.some((op) => op.type === 'seat' || op.type === 'seatGroup') ? `${c.detail} · ${why}` : `To seat · ${why}`, calls, ops, ...(chairs.length ? { chairs } : {}) });
  }

  if (!touched) return list as PendingSeatChange[];
  // What is left may come back to the saved seats: then nothing waits (the fold's own rule).
  const savedNow = savedGuests.map((g) => (g.seated_table_id && goneTables.has(g.seated_table_id) ? { ...g, seated_table_id: null, seat_number: null } : g));
  return seatChangeCount(savedNow, savedTables.filter((t) => !goneTables.has(t.table_id)), out) === 0 ? [] : out;
}

// ── What the server left off ────────────────────────────────────────────────────────────────────────────────────

/** How many guests a seat write left off because they had declined (`{ notComing }`), 0 for any other answer. */
export function notComingOf(res: unknown): number {
  const n = res && typeof res === 'object' ? (res as { notComing?: unknown }).notComing : 0;
  return typeof n === 'number' && Number.isInteger(n) && n > 0 ? n : 0;
}

/** Said after "Saved": a seat that was not given is never silent. */
export function notComingWords(n: number): string {
  if (n === 0) return '';
  return n === 1 ? ' 1 guest declined or is still asking to join, so they were not seated.' : ` ${formatCount(n)} guests declined or are still asking to join, so they were not seated.`;
}

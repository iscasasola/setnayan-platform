'use client';

import { useMemo, useRef, useState, type ComponentProps } from 'react';
import { SeatingEditor } from '@/app/dashboard/[eventId]/seating/_components/seating-lazy';
import { SeatFloorWritesContext, type SeatFloorWrites } from '@/app/dashboard/[eventId]/seating/_components/seat-floor-writes';
import { SeatingStoreContext, type SeatingStore } from '@/app/dashboard/[eventId]/seating/_components/seating-store';
import type { SeatingGuest } from '@/app/dashboard/[eventId]/seating/_components/seating-editor';
import { metricPoseM, type EventTableRow } from '@/lib/seating';
import {
  joinCapRefusal,
  orderUnitMembers,
  parseSerpentineSides,
  planUnitResize,
  seatCapRefusal,
  unitKindOf,
  unitSeats,
  type SerpentineSides,
} from '@/lib/seat-plan-engine';
import { LAB_JOINS_ROOM } from './lab-seat-joins-room';

/**
 * 🧪 `&joins=1` — JOINED TABLES AND THE SERPENTINE, ON FIXTURE DATA (seat plan BUILD-PLAN § 4 row 5). The shipped editor
 * with its writes stood in locally (`SeatingStoreContext`, the same door the supplier's Spaces use), so −/+ on a joined
 * set, joining, seating past 20 and growing a serpentine run the ENGINE's own plan (`planUnitResize`, the one the
 * server writes) — no sign-in, no database.
 *   · "Table 1" — three long tables joined end to end, 20 seats (7 · 7 · 6), 14 seated;
 *   · "Table 2" — a serpentine of `&serpseats=` seats (default 5, its pieces as many as it needs), `&bend=s` an
 *     S-curve, `&sides=both` chairs on both sides;
 *   · "Table 3" — a round table, and a few people still to seat.
 */
type EditorProps = ComponentProps<typeof SeatingEditor>;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' ? v : '';
};
const num = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' && v.length > 0 && Number.isFinite(Number(v)) ? Number(v) : null;
};
const json = <T,>(fd: FormData, k: string, fallback: T): T => {
  try {
    const v = fd.get(k);
    return typeof v === 'string' && v.length > 0 ? (JSON.parse(v) as T) : fallback;
  } catch {
    return fallback;
  }
};

export function LabSeatJoins({ editorProps, room: labRoom = LAB_JOINS_ROOM }: { editorProps: EditorProps; room?: { w: number; d: number } }) {
  const [tables, setTables] = useState<EventTableRow[]>(editorProps.tables);
  const [guests, setGuests] = useState<SeatingGuest[]>(editorProps.guests);
  // The store reads the latest rows at call time (a write right after another sees the first one's result).
  const live = useRef({ tables, guests });
  live.current = { tables, guests };
  const commit = (ts: EventTableRow[], gs: SeatingGuest[]) => {
    live.current = { tables: ts, guests: gs };
    setTables(ts);
    setGuests(gs);
  };

  const store = useMemo<SeatingStore>(() => {
    let made = 0;
    const room = labRoom;
    const unitOf = (ts: EventTableRow[], t: EventTableRow) => (t.link_group_id ? ts.filter((x) => x.link_group_id === t.link_group_id) : [t]);
    const seatedAt = (gs: SeatingGuest[], ids: Set<string>) =>
      gs.filter((g) => g.seated_table_id && ids.has(g.seated_table_id)).map((g) => ({ guest_id: g.guest_id, table_id: g.seated_table_id!, seat_number: g.seat_number, locked: g.seat_locked }));

    /** A unit's seats set to `total` — the ENGINE's plan (`planUnitResize`), applied to the lab's rows. */
    const resize = (tableId: string, total: number, o: { newPieces?: Array<{ xPct: number; yPct: number; rotationDeg: number }>; newcomers?: string[]; sides?: SerpentineSides }) => {
      const { tables: ts, guests: gs } = live.current;
      const t = ts.find((x) => x.table_id === tableId);
      if (!t) return { refusedWhy: 'That table is gone.' };
      const unit = unitOf(ts, t);
      const ordered = orderUnitMembers(unit, (m) => (m.x_pos == null || m.y_pos == null ? null : metricPoseM(m, Number(m.x_pos), Number(m.y_pos), room)));
      const ids = new Set(ordered.map((m) => m.table_id));
      const newPieces = o.newPieces ?? [];
      const r = planUnitResize(ordered, seatedAt(gs, ids), total, { sides: o.sides, newPieces: newPieces.length, newcomers: o.newcomers ?? [] });
      if ('refusedWhy' in r) return { refusedWhy: r.refusedWhy };
      if ('refusedLocked' in r) return { refused: 'locked' as const };
      const lead = ordered[0]!;
      const groupId = t.link_group_id ?? (r.keepLinked ? `lab-g-${made++}` : null);
      const groupLabel = t.link_group_label ?? (groupId ? lead.table_label : null);
      const added = newPieces.map((p, j): EventTableRow => ({
        ...lead,
        table_id: `lab-new-${Date.now()}-${made++}`,
        public_id: `S89T-LABNEW${made}`,
        capacity: r.slots.find((s) => s.tableId === `new-${j}`)!.chairs,
        removed_seats: [],
        sort_order: ts.length + j,
        x_pos: p.xPct,
        y_pos: p.yPct,
        rotation_deg: p.rotationDeg,
        serpentine_sides: r.sides,
      }));
      const realId = (id: string) => (id.startsWith('new-') ? added[Number(id.slice(4))]!.table_id : id);
      const writes = new Map(r.slots.filter((s) => s.write).map((s) => [s.tableId, s.write!]));
      const drop = new Set(r.drop);
      const link = r.keepLinked ? { link_group_id: groupId, link_group_label: groupLabel } : { link_group_id: null, link_group_label: null };
      const nextTables = [...ts, ...added]
        .filter((x) => !drop.has(x.table_id))
        .map((x) => {
          if (!ids.has(x.table_id) && !added.includes(x)) return x;
          const w = writes.get(x.table_id);
          return { ...x, ...(w ? { capacity: w.capacity, removed_seats: w.removed_seats, ...(w.serpentine_sides ? { serpentine_sides: w.serpentine_sides } : {}) } : {}), ...link };
        });
      const to = new Map<string, { table_id: string; seat: number }>();
      for (const m of r.plan.moves) to.set(m.guest_id, { table_id: realId(m.table_id), seat: m.seat });
      for (const s of r.plan.seats) to.set(s.guest_id, { table_id: realId(s.table_id), seat: s.seat });
      const nextGuests = gs.map((g) => {
        const at = to.get(g.guest_id);
        return at ? { ...g, seated_table_id: at.table_id, seat_number: at.seat, seat_placed_by: 'couple' as const } : g;
      });
      commit(nextTables, nextGuests);
      return { unseated: 0, seated: r.plan.seats.length, notSeated: r.plan.notSeated.length, pieces: r.slots.length - r.drop.length, addedTableIds: added.map((a) => a.table_id) };
    };

    const quiet = async () => undefined;
    const writes = {
      updateTableType: async (fd: FormData) => {
        const total = num(fd, 'unit_seats');
        if (total != null) {
          return resize(str(fd, 'table_id'), total, {
            newPieces: json(fd, 'new_pieces', []),
            newcomers: json(fd, 'seat_guest_ids', []),
            sides: fd.has('serpentine_sides') ? parseSerpentineSides(fd.get('serpentine_sides')) : undefined,
          });
        }
        return { unseated: 0 };
      },
      linkTables: async (fd: FormData) => {
        const { tables: ts } = live.current;
        const a = ts.find((x) => x.table_id === str(fd, 'table_id_a'));
        const b = ts.find((x) => x.table_id === str(fd, 'table_id_b'));
        if (!a || !b) return { refusedWhy: 'That table is gone.' };
        const ua = unitOf(ts, a);
        const ub = unitOf(ts, b);
        const why = a.link_group_id && a.link_group_id === b.link_group_id ? null : joinCapRefusal(unitSeats(ua), unitSeats(ub));
        if (why) return { refusedWhy: why };
        const groupId = a.link_group_id ?? b.link_group_id ?? `lab-g-${made++}`;
        const label = a.link_group_label ?? a.table_label;
        const members = new Set([...ua, ...ub].map((m) => m.table_id));
        commit(ts.map((x) => (members.has(x.table_id) ? { ...x, link_group_id: groupId, link_group_label: label } : x)), live.current.guests);
        const total = unitSeats([...ua, ...ub]);
        if (unitKindOf([...ua, ...ub]) !== 'serpentine') resize(a.table_id, total, {});
        return undefined;
      },
      unlinkTable: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const t = ts.find((x) => x.table_id === str(fd, 'table_id'));
        if (!t?.link_group_id) return;
        const left = ts.filter((x) => x.link_group_id === t.link_group_id && x.table_id !== t.table_id);
        commit(
          ts.map((x) => (x.table_id === t.table_id || (left.length === 1 && x.table_id === left[0]!.table_id) ? { ...x, link_group_id: null, link_group_label: null } : x)),
          gs,
        );
      },
      setTableSeat: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const t = ts.find((x) => x.table_id === str(fd, 'table_id'));
        const seat = num(fd, 'seat_number');
        if (!t || seat == null) return;
        const removed = fd.get('removed') === 'true';
        const unit = unitOf(ts, t);
        if (!removed) {
          const current = unitSeats(unit);
          const why = seatCapRefusal(current, current + 1, unitKindOf(unit));
          if (why) return { refusedWhy: why };
        }
        const rs = new Set(t.removed_seats ?? []);
        if (removed) rs.add(seat);
        else rs.delete(seat);
        commit(ts.map((x) => (x.table_id === t.table_id ? { ...x, removed_seats: [...rs].sort((p, q) => p - q) } : x)), gs);
      },
      assignGuest: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const guestId = str(fd, 'guest_id');
        const tableId = str(fd, 'table_id');
        const seat = num(fd, 'seat_number');
        commit(ts, gs.map((g) => (g.guest_id === guestId ? { ...g, seated_table_id: tableId, seat_number: seat, seat_placed_by: 'couple' } : g)));
      },
      unassignGuest: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const ids = new Set([str(fd, 'guest_id'), ...str(fd, 'also').split(',').filter(Boolean)]);
        commit(ts, gs.map((g) => (ids.has(g.guest_id) ? { ...g, seated_table_id: null, seat_number: null } : g)));
      },
      commitWeld: async (fd: FormData) => {
        const poses = json<Array<{ tableId: string; xPct: number; yPct: number; rotationDeg?: number }>>(fd, 'poses', []);
        const by = new Map(poses.map((p) => [p.tableId, p]));
        const { tables: ts, guests: gs } = live.current;
        commit(ts.map((x) => {
          const p = by.get(x.table_id);
          return p ? { ...x, x_pos: p.xPct, y_pos: p.yPct, ...(p.rotationDeg != null ? { rotation_deg: p.rotationDeg } : {}) } : x;
        }), gs);
      },
      updateTablePosition: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const id = str(fd, 'table_id');
        commit(ts.map((x) => (x.table_id === id ? { ...x, x_pos: num(fd, 'x_pos'), y_pos: num(fd, 'y_pos') } : x)), gs);
      },
      updateTableRotation: async (fd: FormData) => {
        const { tables: ts, guests: gs } = live.current;
        const id = str(fd, 'table_id');
        commit(ts.map((x) => (x.table_id === id ? { ...x, rotation_deg: num(fd, 'rotation_deg') ?? 0 } : x)), gs);
      },
      updateTableLabel: quiet,
      addSeatingConstraint: quiet,
      removeSeatingConstraint: quiet,
      assignGroup: quiet,
      swapSeats: quiet,
      autoArrange: quiet,
      buildSeatingDraft: quiet,
      createTable: quiet,
      deleteTable: quiet,
      lockAndFill: quiet,
      toggleSeatLock: quiet,
      publishSeating: quiet,
      unpublishSeating: quiet,
      stampTableSigns: quiet,
      saveBooths: quiet,
      saveFloorPlan: quiet,
      savePriorityOrder: quiet,
      saveSigns: quiet,
      saveVenuePhotoVisibility: quiet,
      seatRoleAtTable: quiet,
      setGuestSeatingPriority: quiet,
      swapTableOccupants: quiet,
      setGhostBoothsEnabled: quiet,
      guestSeatView: quiet,
      saveEntrance: quiet,
    };
    // The lab's stand-ins answer the editor's calls by name; the real actions' exact return types are not modelled.
    return writes as unknown as SeatingStore;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reads the rows through `live`, never a stale closure
  }, []);

  // The floor's writes, stood in too: their presence is what lets the lab edit (the app's edit lock is never asked).
  const floor = useMemo<SeatFloorWrites>(
    () => ({
      createTable: async () => ({ tableId: '' }),
      updateTablePosition: async (fd) => store.updateTablePosition(fd),
      deleteTable: async () => undefined,
      buildSeatingDraft: async () => ({ tables: 0, seated: 0 }),
    }),
    [store],
  );

  return (
    <SeatFloorWritesContext.Provider value={floor}>
      <SeatingStoreContext.Provider value={store}>
        <SeatingEditor {...editorProps} tables={tables} guests={guests} />
      </SeatingStoreContext.Provider>
    </SeatFloorWritesContext.Provider>
  );
}

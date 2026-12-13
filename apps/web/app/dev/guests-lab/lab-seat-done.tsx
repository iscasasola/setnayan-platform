'use client';

import { useMemo, useState, type ComponentProps } from 'react';
import { SeatingEditor } from '@/app/dashboard/[eventId]/seating/_components/seating-lazy';
import { SeatFloorWritesContext, type SeatFloorWrites } from '@/app/dashboard/[eventId]/seating/_components/seat-floor-writes';
import { SEATING_STORE_ACTIONS, SeatingStoreContext, type SeatingStore } from '@/app/dashboard/[eventId]/seating/_components/seating-store';
import type { SeatingGuest } from '@/app/dashboard/[eventId]/seating/_components/seating-editor';
import type { EventTableRow } from '@/lib/seating';

/**
 * 🧪 `&seatdone=1` · `&seatdone=fail` — SEAT CHANGES WAIT FOR DONE, ON FIXTURE DATA (owner 10 Dec 2026, drawing PR #8958). The
 * shipped editor with its seat writes stood in locally: a change waits in the list (the chip, the dashed rings, the
 * changes sheet, Discard, Back's question), and Done sends it to THIS component's state, never a database. With
 * `fail`, any change that seats someone at "Choir" is refused on Done, so Done failing partway can be seen. No sign-in.
 */
type EditorProps = ComponentProps<typeof SeatingEditor>;

const str = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === 'string' && v.length > 0 ? v : null;
};
const num = (fd: FormData, k: string) => {
  const v = str(fd, k);
  return v !== null && Number.isFinite(Number(v)) ? Number(v) : null;
};

export function LabSeatDone({ editorProps, fail }: { editorProps: EditorProps; fail: boolean }) {
  const [tables, setTables] = useState<EventTableRow[]>(editorProps.tables);
  const [guests, setGuests] = useState<SeatingGuest[]>(editorProps.guests);
  const choir = editorProps.tables.find((t) => t.table_label === 'Choir')?.table_id ?? null;
  const floor = useMemo<SeatFloorWrites>(
    () => ({
      createTable: async () => ({ tableId: null }),
      buildSeatingDraft: async () => ({ tables: 0, seated: 0 }),
      deleteTable: async () => undefined,
      updateTablePosition: async (fd) => {
        const id = str(fd, 'table_id');
        setTables((ts) => ts.map((t) => (t.table_id === id ? { ...t, x_pos: num(fd, 'x_pos'), y_pos: num(fd, 'y_pos') } : t)));
      },
    }),
    [],
  );
  const store = useMemo(() => {
    const quiet = Object.fromEntries(SEATING_STORE_ACTIONS.map((k) => [k, async () => undefined])) as unknown as SeatingStore;
    const seat = (id: string, tableId: string | null, n: number | null) =>
      setGuests((gs) => gs.map((g) => (g.guest_id === id ? { ...g, seated_table_id: tableId, seat_number: tableId ? n : null, seat_placed_by: tableId ? 'couple' : null } : g)));
    const refused = (tableId: string | null) => (fail && tableId && tableId === choir ? { refusedWhy: 'Choir has no free chair' } : null);
    const writes: Partial<SeatingStore> = {
      assignGuest: (async (fd: FormData) => {
        const t = str(fd, 'table_id');
        const no = refused(t);
        if (no) return no;
        seat(str(fd, 'guest_id')!, t, num(fd, 'seat_number'));
        const along = str(fd, 'along');
        for (const a of along ? (JSON.parse(along) as Array<{ guest_id: string; seat_number: number }>) : []) seat(a.guest_id, t, a.seat_number);
        return undefined;
      }) as unknown as SeatingStore['assignGuest'],
      unassignGuest: (async (fd: FormData) => {
        for (const id of [str(fd, 'guest_id'), ...(str(fd, 'also')?.split(',') ?? [])]) if (id) seat(id, null, null);
        return undefined;
      }) as unknown as SeatingStore['unassignGuest'],
      swapSeats: (async (fd: FormData) => {
        const a = str(fd, 'guest_a_id');
        const b = str(fd, 'guest_b_id');
        setGuests((gs) => {
          const ga = gs.find((g) => g.guest_id === a);
          const gb = gs.find((g) => g.guest_id === b);
          if (!ga || !gb) return gs;
          return gs.map((g) =>
            g.guest_id === a ? { ...g, seated_table_id: gb.seated_table_id, seat_number: gb.seat_number } : g.guest_id === b ? { ...g, seated_table_id: ga.seated_table_id, seat_number: ga.seat_number } : g,
          );
        });
        return undefined;
      }) as unknown as SeatingStore['swapSeats'],
      assignGroup: (async (fd: FormData) => {
        const t = str(fd, 'table_id');
        const no = refused(t);
        if (no) return no;
        const ids = JSON.parse(str(fd, 'guest_ids') ?? '[]') as string[];
        for (const id of ids) seat(id, t, null);
        return { seated: ids.length, requested: ids.length, overflow: 0 };
      }) as unknown as SeatingStore['assignGroup'],
      toggleSeatLock: (async (fd: FormData) => {
        const id = str(fd, 'guest_id');
        setGuests((gs) => gs.map((g) => (g.guest_id === id ? { ...g, seat_locked: str(fd, 'locked') === 'true' } : g)));
        return undefined;
      }) as unknown as SeatingStore['toggleSeatLock'],
      setTableSeat: (async (fd: FormData) => {
        const id = str(fd, 'table_id');
        const n = num(fd, 'seat_number');
        const off = str(fd, 'removed') === 'true';
        setTables((ts) =>
          ts.map((t) => {
            if (t.table_id !== id || n === null) return t;
            const set = new Set(t.removed_seats ?? []);
            if (off) set.add(n);
            else set.delete(n);
            return { ...t, removed_seats: [...set].sort((x, y) => x - y) };
          }),
        );
        return undefined;
      }) as unknown as SeatingStore['setTableSeat'],
      autoArrange: (async (fd: FormData) => {
        if (str(fd, 'intent') === 'clear') setGuests((gs) => gs.map((g) => (g.seat_locked ? g : { ...g, seated_table_id: null, seat_number: null })));
        return { seated: 0, tablesAdded: 0, unseated: 0, totalRules: 0, satisfiedRules: 0, unsatisfiedRules: 0, addedTableIds: [], seatedGuestIds: [], changedTableIds: [] };
      }) as unknown as SeatingStore['autoArrange'],
    };
    return { ...quiet, ...writes } as SeatingStore;
  }, [fail, choir]);
  return (
    <SeatingStoreContext.Provider value={store}>
      <SeatFloorWritesContext.Provider value={floor}>
        <SeatingEditor {...editorProps} tables={tables} guests={guests} />
      </SeatFloorWritesContext.Provider>
    </SeatingStoreContext.Provider>
  );
}

'use client';

import { useMemo, type ComponentProps } from 'react';
import { SeatingEditor } from '@/app/dashboard/[eventId]/seating/_components/seating-lazy';
import { SeatFloorWritesContext, type SeatFloorWrites } from '@/app/dashboard/[eventId]/seating/_components/seat-floor-writes';

/**
 * 🏛 `&parts=now|proposed` — the shipped editor with the floor's writes stood in (as `lab-seat-joins.tsx` does): their
 * presence opens the plan for editing with no lock and no database, so each venue part's dock can be walked. A table
 * write is answered and kept nowhere.
 */
export function LabVenuePartsEditor({ editorProps }: { editorProps: ComponentProps<typeof SeatingEditor> }) {
  const writes = useMemo<SeatFloorWrites>(
    () => ({
      createTable: async () => ({ tableId: null }),
      updateTablePosition: async () => undefined,
      deleteTable: async () => undefined,
      buildSeatingDraft: async () => ({ tables: 0, seated: 0 }),
    }),
    [],
  );
  return (
    <SeatFloorWritesContext.Provider value={writes}>
      <SeatingEditor {...editorProps} />
    </SeatFloorWritesContext.Provider>
  );
}

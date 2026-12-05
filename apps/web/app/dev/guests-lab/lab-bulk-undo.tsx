'use client';

import { useState } from 'react';
import { formatCount } from '@/lib/format-number';
import { SeatToast } from '@/app/dashboard/[eventId]/seating/_components/seat-plan-phone';

/**
 * 🧹 `&gview=seats&cleared=1` — the toast Clear all seats raises (`autoRunToast` in seating-editor.tsx: lasting, with
 * Undo), drawn over the lab's REAL seat plan and its REAL "To seat" tray, so where it stands and how long it stays are
 * seen against the tray's measured room (owner 5 Dec 2026, *"Yes, fix it"*). The lab's Clear all would reach the real
 * server action, so the toast is raised here with the editor's own words; Undo only raises it again. Nothing is written.
 * 🔒 seating/_components/the-bulk-undo-stays-and-clears-the-tray.test.ts
 */
export function LabBulkUndo({ n = 24 }: { n?: number }) {
  const [round, setRound] = useState(0);
  const [shown, setShown] = useState(true);
  if (!shown) return null;
  return (
    <span data-lab-bulk-undo={round}>
      <SeatToast
        key={round}
        toast={{ text: `Cleared ${formatCount(n)} seats`, onUndo: () => setRound((r) => r + 1), lasting: true, onDismiss: () => setShown(false) }}
      />
    </span>
  );
}

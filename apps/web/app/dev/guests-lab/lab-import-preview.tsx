'use client';

/**
 * 🪑 `/dev/guests-lab?part=import-preview` — the upload's preview with the Table column read back (owner 14 Dec 2026,
 * "they can setup the tables there as well"): the shipped `GuestImportPreview` drawn from sample rows, so it can be seen
 * and screenshot without a database. `&seats=wait` draws it while someone else edits the seat plan; `&seats=unread` when
 * the seat plan could not be read. The lab's Add only says what the real one would do — it reaches nothing.
 */
import { useState } from 'react';
import { GuestImportPreview } from '@/app/dashboard/[eventId]/guests/import/import-form';
import type { GuestImportSeats, GuestImportState } from '@/app/dashboard/[eventId]/guests/import/actions';

const CHANGES = [
  { line: 4, name: 'Ana Reyes', kind: 'move', guestId: 'g1', fromTableId: 't3', toTableId: 't19', along: ['g9'], words: 'Move from Table 3 to Table 19 · 1 +1 goes with them' },
  { line: 6, name: 'Cora Santos', kind: 'seat', guestId: 'g2', fromTableId: null, toTableId: 't19', along: [], words: 'Seat at Table 19' },
  { line: 9, name: 'Ben Cruz', kind: 'unseat', guestId: 'g3', fromTableId: 't7', toTableId: null, along: [], words: 'Take off their seat at Table 7 — their Table cell is empty' },
  { line: 14, name: 'Tess Lim', kind: 'seat', guestId: null, fromTableId: null, toTableId: 't2', along: [], words: 'Seat at Reyes family' },
] as const;

const PROBLEMS = [
  { line: 5, name: 'Dina Reyes', reason: 'Table 19 is full — it seats 10, counting the other changes in this file. Left as it is.' },
  { line: 8, name: 'Lito Garcia', reason: 'Their seat is locked — unlock it in the seat plan to move them. Left as it is.' },
  { line: 11, name: 'Nora Uy', reason: 'They told you they can’t come, so they have no seat. Left as it is.' },
  { line: 12, name: 'Pia Reyes', reason: 'No table called “Table 99” — write a table’s name as your list shows it (like Table 3).' },
];

export function LabImportPreview({ mode }: { mode: 'ready' | 'wait' | 'unread' }) {
  const [said, setSaid] = useState<string | null>(null);
  const seats: GuestImportSeats =
    mode === 'unread'
      ? { stage: 'unread' }
      : {
          stage: 'ready',
          changes: CHANGES.map((c) => ({ ...c, along: [...c.along] })),
          problems: PROBLEMS,
          wait:
            mode === 'wait'
              ? 'Claire is editing the seat plan right now. When they press Done, upload the file again — the seat changes wait until then. The rest of your list still saves.'
              : null,
        };
  const state: Extract<GuestImportState, { stage: 'preview' }> = {
    stage: 'preview',
    fileName: 'Ana-and-Ben-guest-list-2026-12-14.csv',
    csv: '',
    rows: [
      { line: 2, name: 'Ana Reyes', status: 'same', guestId: 'g1' },
      { line: 3, name: 'Cora Santos', status: 'changed', guestId: 'g2', changes: ['mobile'] },
      { line: 14, name: 'Tess Lim', status: 'new' },
    ],
    counts: { new: 1, changed: 1, same: 1, look: 0 },
    seats,
  };
  return (
    <>
      <GuestImportPreview state={state} run={() => setSaid('Lab: the real Add saves the list, then moves the seats.')} />
      {said ? <p className="mt-3 text-sn-base text-ink/70">{said}</p> : null}
    </>
  );
}

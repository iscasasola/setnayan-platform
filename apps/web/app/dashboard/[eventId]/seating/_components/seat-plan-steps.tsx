'use client';

import type { ReactNode } from 'react';
import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { SEAT_EDIT_STOPS, type SeatStop } from '@/lib/seat-plan-steps';

/**
 * 🎚 THE PLAN'S EDIT ROW: Room · Tables, the changes chip and Done (owner 12 Dec 2026, "Approve F"; drawing PR #9007
 * frame 6). The 10 Dec one switch "Room · Tables · People · 3D" split up under F: People is Guests (the page's own
 * Guests | Plan switch), 3D is the small 2D | 3D toggle on the plan in view, and Room · Tables is this choice, shown only
 * while editing — so walls never shift while tables are placed (the reason for the 2 Dec steps). No ✓ ticks: the picked
 * one is the house pill's thumb.
 *
 * PRESENTATIONAL ONLY. The editor (`seating-editor.tsx`) keeps the stop, the lock and every count, and hands this its
 * words and the chip and Done (`trailing`, in their held seat). `status` is one line under the row, drawn only when
 * there is something to say while this person cannot edit yet (who holds the plan, "opening…") — one line, cut with an
 * ellipsis, never wrapped (owner, 10 Dec: the 22 px jump).
 */
export function SeatPlanSteps({
  stop,
  onStop,
  trailing,
  status = null,
}: {
  stop: SeatStop;
  onStop: (s: SeatStop) => void;
  /** The changes chip and Done, right of the choice. */
  trailing?: ReactNode;
  /** One line under the row, or nothing. */
  status?: ReactNode;
}) {
  const options: PillOption<SeatStop>[] = SEAT_EDIT_STOPS.map((s) => ({ key: s.key, label: s.label, ariaLabel: s.label }));
  return (
    <div data-seat-plan-steps="" data-seat-step={stop} data-plan-mode="edit" className="flex shrink-0 flex-col gap-1.5 px-4 pb-2 pt-1">
      <div className="flex min-h-11 min-w-0 items-center gap-2">
        <PillSelector label="Edit the plan" grow={false} value={stop} options={options} onPick={onStop} data="data-seat-plan-step" />
        <span className="ml-auto flex min-w-0 shrink-0 items-center gap-2">{trailing}</span>
      </div>
      {status}
    </div>
  );
}

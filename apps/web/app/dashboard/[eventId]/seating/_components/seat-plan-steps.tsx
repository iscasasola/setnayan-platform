'use client';

import type { ReactNode } from 'react';
import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { SEAT_EDIT_2D_LABEL, SEAT_EDIT_STOPS, type SeatStop } from '@/lib/seat-plan-steps';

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
  grid = null,
}: {
  stop: SeatStop;
  onStop: (s: SeatStop) => void;
  /** The changes chip and Done, right of the choice. */
  trailing?: ReactNode;
  /** One line under the row, or nothing. */
  status?: ReactNode;
  /** 🟫 The room grid (every seat a name cell) as a third choice while editing: `on` = it is showing, `onPick` opens it.
   *  Room or Tables picked while it shows is the editor's `onStop`, which closes it. Null = not offered here. */
  grid?: { on: boolean; onPick: () => void } | null;
}) {
  /* 🔀 THE SWITCH KEEPS ITS WORDS IN EDIT (owner, 17 Dec 2026: *"why is the 2d drop down is gone when I press 2D"* — the
     Grid's "‹ 2D" landed on a row reading Room · Tables · Grid, with no "2D" anywhere). Beside Grid, Tables wears the
     view picker's own word: "2D" | "Grid" on a phone (shorter than "Tables", so the chip and Done keep their room at
     360–390 px), "2D Tables" from `sm` up; always "2D Tables" to a screen reader. 3D stays the view's (3D never edits),
     and a plan with no grid keeps plain "Tables". Three choices still — the house limit on a phone.
     🔒 lib/the-edit-row-says-2d-beside-grid.test.ts */
  const options: PillOption<SeatStop>[] = SEAT_EDIT_STOPS.map((s) =>
    grid && s.key === 'tables'
      ? {
          key: s.key,
          label: (
            <>
              2D<span className="hidden sm:inline">{` ${s.label}`}</span>
            </>
          ),
          ariaLabel: SEAT_EDIT_2D_LABEL,
          title: SEAT_EDIT_2D_LABEL,
        }
      : { key: s.key, label: s.label, ariaLabel: s.label },
  );
  /* 🟫 Edit › Grid (owner, 15 Dec 2026: the grid "feels a lot easier" — so it must be reachable while editing, where the
     2D | 3D | Grid toggle of the view is gone). 🔒 lib/the-room-grid-opens-from-edit.test.ts */
  const choices: PillOption<SeatStop | 'grid'>[] = grid ? [...options, { key: 'grid', label: 'Grid', ariaLabel: 'Grid: every seat a name' }] : options;
  const pick = (k: SeatStop | 'grid') => (k === 'grid' ? grid?.onPick() : onStop(k));
  return (
    <div data-seat-plan-steps="" data-seat-step={stop} data-plan-mode="edit" className="flex shrink-0 flex-col gap-1.5 px-4 pb-2 pt-1">
      <div className="flex min-h-11 min-w-0 items-center gap-2">
        {/* 360 px: the chip's held seat and Done leave 114 px here, and "Grid" stood outside its own track. */}
        <div className="flex min-w-0 max-[380px]:[&_button]:px-1">
          <PillSelector label="Edit the plan" grow={false} value={grid?.on ? 'grid' : stop} options={choices} onPick={pick} data="data-seat-plan-step" />
        </div>
        <span className="ml-auto flex min-w-0 shrink-0 items-center gap-2">{trailing}</span>
      </div>
      {status}
    </div>
  );
}

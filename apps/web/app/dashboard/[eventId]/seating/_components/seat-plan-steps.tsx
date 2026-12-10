'use client';

import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { SEAT_STOPS, type SeatStop } from '@/lib/seat-plan-steps';

/**
 * 🎚 THE SEAT PLAN'S ONE SWITCH: Room · Tables · People · 3D (owner, 10 Dec 2026). The two switches it replaces were
 * "List · 2D · 3D" (on the counts line) and the steps "Room · Tables · People" (drawing
 * `prototypes/seat_plan_simple_2026-12-02/index.html`, the `.top` band). Room and Tables are the 2D plan on that step;
 * People is the List; 3D is for looking. No ✓ ticks: the picked one is the house pill's thumb.
 *
 * PRESENTATIONAL ONLY. The editor (`seating-editor.tsx`) keeps the stop, the lock and every count, and hands this its
 * words. Drawn in Guests › Seats under the one pinned top row.
 *
 *   · The one line under it: the chapter ("For the Reception"), then what is happening, never a control. It is ONE
 *     line, cut with an ellipsis, never wrapped: a second line arriving with the first change ("· editing") pushed the
 *     plan down under the finger (owner, 10 Dec: the 22 px jump).
 */
export function SeatPlanSteps({
  chapter,
  stop,
  onStop,
  status,
}: {
  /** "For the Reception" — null when no chapter is named. */
  chapter: string | null;
  stop: SeatStop;
  onStop: (s: SeatStop) => void;
  /** The stop's one line, counted by the editor ("12 tables · 120 seats for 118"). */
  status: string;
}) {
  const options: PillOption<SeatStop>[] = SEAT_STOPS.map((s) => ({ key: s.key, label: s.label, ariaLabel: s.label }));
  return (
    <div data-seat-plan-steps="" data-seat-step={stop} className="flex shrink-0 flex-col gap-1.5 px-4 pb-2 pt-1">
      <PillSelector label="Seat plan" value={stop} options={options} onPick={onStop} data="data-seat-plan-step" />
      <p data-seat-plan-step-status="" className="min-w-0 truncate whitespace-nowrap text-sn-sm leading-snug text-ink/70">
        {chapter ? (
          <>
            <span data-seat-plan-chapter="" className="font-semibold">
              {chapter}
            </span>
            {' · '}
          </>
        ) : null}
        {status}
      </p>
    </div>
  );
}

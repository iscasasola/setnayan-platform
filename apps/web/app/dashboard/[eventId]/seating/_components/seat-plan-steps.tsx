'use client';

import { Check } from 'lucide-react';
import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { SEAT_STEPS, type SeatStep } from '@/lib/seat-plan-steps';

/**
 * 🪜 THE SEAT PLAN'S STEPS STRIP (owner, 2 Dec 2026, "i approve the seatplan design"; drawing
 * `prototypes/seat_plan_simple_2026-12-02/index.html`, the `.top` band: eyebrow · steps · status row).
 *
 * PRESENTATIONAL ONLY. The editor (`seating-editor.tsx`) keeps the step, the lock and every count, and hands this its
 * words. Drawn in Guests › Seats under the one pinned top row (the seat plan's only couple surface; `/seating`
 * redirects there).
 *
 *   · "For the Reception": the chapter the plan is for (ruling (1)).
 *   · Room · Tables · People: the house pill selector; a finished step wears a ✓.
 *   · The status line: what is happening, never a control. Editing starts on the first touch (ruling (3)); the ONE
 *     edit control is the top row's Done, drawn only while editing (controller, 3 Dec). List · 2D · 3D stay on the
 *     row's View ▾ — the only door for the view.
 */
export function SeatPlanSteps({
  chapter,
  step,
  onStep,
  done,
  status,
}: {
  /** "For the Reception" — null when no chapter is named. */
  chapter: string | null;
  step: SeatStep;
  onStep: (s: SeatStep) => void;
  /** Which steps show a ✓ (never the one on screen). */
  done: (s: SeatStep) => boolean;
  /** The step's one line, counted by the editor ("12 tables · 120 seats for 118"). */
  status: string;
}) {
  const options: PillOption<SeatStep>[] = SEAT_STEPS.map((s) => {
    const tick = s.key !== step && done(s.key);
    return {
      key: s.key,
      ariaLabel: `Step ${s.n}, ${s.label}${tick ? ', done' : ''}`,
      label: (
        <span className="inline-flex items-center gap-1.5">
          <span
            aria-hidden
            className={`inline-flex h-5 w-5 items-center justify-center rounded-full text-sn-xs ${tick ? 'bg-success-600 text-sn-on-accent' : 'ring-[1.25px] ring-current'}`}
          >
            {tick ? <Check className="h-3 w-3" strokeWidth={2.5} /> : s.n}
          </span>
          {s.label}
        </span>
      ),
    };
  });
  return (
    <div data-seat-plan-steps="" data-seat-step={step} className="flex shrink-0 flex-col gap-1.5 px-4 pb-2 pt-1">
      <PillSelector label="Seat plan steps" value={step} options={options} onPick={onStep} data="data-seat-plan-step" />
      {/* 📏 ONE line under the steps — the chapter, then the step's count (Ship's review of #8735: three rows over the
          floor left a 375 phone's plan a third of the screen). */}
      <p data-seat-plan-step-status="" className="min-w-0 text-sn-sm leading-snug text-ink/70 [overflow-wrap:anywhere]">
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

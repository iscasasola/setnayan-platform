'use client';

import { Box, Check, Pencil, Square, Users } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { PillSelector, type PillOption } from '@/app/_components/pill-selector';
import { SEAT_STEPS, type SeatStep, type SeatView } from '@/lib/seat-plan-steps';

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
 *   · The status line, and Edit / Done: the first touch on the plan takes the lock by itself (ruling (3)); Done gives
 *     it back. Edit stays as a way in for a person who looks before touching; Take over when a peer went quiet.
 */
export function SeatPlanSteps({
  chapter,
  step,
  onStep,
  done,
  status,
  edit,
  views,
}: {
  /** "For the Reception" — null when no chapter is named. */
  chapter: string | null;
  step: SeatStep;
  onStep: (s: SeatStep) => void;
  /** Which steps show a ✓ (never the one on screen). */
  done: (s: SeatStep) => boolean;
  /** The step's one line, counted by the editor ("12 tables · 120 seats for 118"). */
  status: string;
  /** The lock's one button: Edit · Take over · Opening… · Done. Null for a viewer who may not edit. */
  edit: { label: 'Edit' | 'Take over' | 'Opening…' | 'Done'; onPress: () => void; waiting?: boolean } | null;
  /** List · 2D · 3D (drawing `.viewtoggle`) — the same mode the Guests row's View ▾ drives. */
  views?: { list: readonly SeatView[]; value: SeatView; onPick: (v: SeatView) => void };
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
    <div data-seat-plan-steps="" data-seat-step={step} className="flex shrink-0 flex-col gap-2 px-4 pb-2 pt-1">
      {chapter || (views && views.list.length > 1) ? (
        <div className="flex min-h-10 items-center gap-2">
          <p data-seat-plan-chapter="" className="min-w-0 flex-1 truncate text-sn-sm font-semibold text-ink/70">
            {chapter}
          </p>
          {views && views.list.length > 1 ? <SeatViewPill views={views.list} value={views.value} onPick={views.onPick} /> : null}
        </div>
      ) : null}
      <PillSelector label="Seat plan steps" value={step} options={options} onPick={onStep} data="data-seat-plan-step" />
      <div className="flex min-h-10 items-center gap-2">
        <p data-seat-plan-step-status="" className="min-w-0 flex-1 text-sn-md leading-snug text-ink/70 [overflow-wrap:anywhere]">
          {status}
        </p>
        {edit ? (
          <ActionButton
            tone={edit.label === 'Done' ? 'brand' : 'neutral'}
            main={edit.label === 'Done'}
            icon={edit.label === 'Done' ? Check : Pencil}
            label={edit.label}
            waiting={edit.waiting}
            onClick={edit.onPress}
            data-seat-plan-edit=""
          />
        ) : null}
      </div>
    </div>
  );
}

/**
 * The floor's own view pill (drawing `.viewtoggle`, top right of the plan): List · 2D · 3D — List only in People. It
 * drives the SAME mode the Guests row's View ▾ drives (`onSelectView`): one state, two doors.
 */
export function SeatViewPill({ views, value, onPick }: { views: readonly SeatView[]; value: SeatView; onPick: (v: SeatView) => void }) {
  const options: PillOption<SeatView>[] = views.map((v) => ({
    key: v,
    ariaLabel: v === 'list' ? 'List' : v === '2d' ? '2D plan' : '3D room',
    label: (
      <span className="inline-flex items-center gap-1">
        {v === 'list' ? <Users aria-hidden className="h-4 w-4" /> : v === '2d' ? <Square aria-hidden className="h-4 w-4" /> : <Box aria-hidden className="h-4 w-4" />}
        {v === 'list' ? 'List' : v === '2d' ? '2D' : '3D'}
      </span>
    ),
  }));
  return (
    <div data-seat-view-pill="" className="sn-glass-row rounded-full">
      <PillSelector label="View" value={value} options={options} onPick={onPick} grow={false} data="data-seat-view" />
    </div>
  );
}

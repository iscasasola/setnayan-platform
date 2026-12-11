'use client';

import { Armchair, ChevronDown, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { formatCount } from '@/lib/format-number';

/**
 * 🪑 THE DARK TABLE BAR (seat plan part 2a, owner approved 10 Dec 2026 — spec PR #8979, "Seating happens inside the
 * Guests list"; DECISION_LOG "SEATING HAPPENS IN THE GUESTS LIST").
 *
 * One table at the thumb: ‹ · "Seating at Table 5 · 7/10" · › · ✕, and under it the people at that table as small faces
 * in their group colour, with dashed circles for the empty chairs.
 *   · a tap on a guest's ROW (the Guests list above it) seats them here, with their +1s; it asks only when they don't fit
 *     (`ask`, drawn inside the bar: "Seat Miguel + 1" · "Pick another table");
 *   · a tap on a FACE takes that guest (and their +1s) off the table;
 *   · a full table says so, and › gets a ring;
 *   · ✕ ends seating — the bar folds to one line, "Seat guests", that brings it back.
 * No tables yet: the bar reads "Add tables first" and opens the Tables step (controller ruling, 10 Dec 2026).
 * Part 2b: the title is a button — "Seating at Table 5 · 7/10 ▾" opens the table picker (`seat-table-picker.tsx`).
 *
 * Presentational: every write is the seat plan's own (the editor hands in its handlers). It is the inverse surface —
 * `bg-ink text-cream` — so it reads dark on the light page and light on the dark one, like the house toast.
 */

export type SeatBarFace = { id: string; name: string; initials: string; photo: string | null; color: string };

export type SeatBarAsk = {
  /** "Table 7 has 2 free chairs." */
  head: string;
  /** "Seat Miguel and 1 of the 2 +1s?" */
  line: string;
  yes: { label: string; onClick: () => void } | null;
  other: { label: string; onClick: () => void };
};

/** The bar's round control on the inverse surface: a 44 px press, a 36 px round (the prototype's `hbtn rnd`). */
const ROUND =
  'relative inline-grid h-11 w-11 shrink-0 place-items-center rounded-full text-cream before:absolute before:inset-1 before:rounded-full before:bg-cream/15 before:content-[""] disabled:opacity-40 [&>svg]:relative';

export function SeatTableBar({
  state,
  label,
  seated,
  capacity,
  faces,
  full,
  ask,
  line,
  canEdit,
  onPrev,
  onNext,
  onClose,
  onOpen,
  onFace,
  onAddTables,
  onPick,
}: {
  /** `on` — seating; `off` — ✕ pressed, one line brings it back; `no-tables` — nothing to seat at yet. */
  state: 'on' | 'off' | 'no-tables';
  label: string;
  seated: number;
  capacity: number;
  /** One entry per chair, in order — null = an empty chair. */
  faces: readonly (SeatBarFace | null)[];
  full: boolean;
  ask: SeatBarAsk | null;
  /** One quiet line under the faces (what the last tap did, or why it did nothing) — null = none. */
  line: string | null;
  canEdit: boolean;
  onPrev: () => void;
  onNext: () => void;
  onClose: () => void;
  onOpen: () => void;
  onFace: (guestId: string) => void;
  onAddTables: () => void;
  /** The title opens the table picker (part 2b). */
  onPick?: () => void;
}) {
  if (state === 'no-tables') {
    return (
      <button
        type="button"
        onClick={onAddTables}
        className="flex h-11 w-full items-center gap-2 rounded-full bg-ink px-4 text-left text-sn-base font-medium text-cream shadow-lg"
        data-seat-bar="no-tables"
      >
        <Armchair aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={1.9} />
        <span className="min-w-0 flex-1">Add tables first</span>
        <ChevronRight aria-hidden className="h-4 w-4 shrink-0" strokeWidth={2} />
      </button>
    );
  }
  if (state === 'off') {
    // On the page's own surface it is a plain action, so it is the house button (template score: no hand-made pill).
    return <ActionButton tone="neutral" icon={Armchair} label="Seat guests" onClick={onOpen} className="w-full" data-seat-bar="off" />;
  }
  const title = full ? `${label} is full` : `Seating at ${label}`;
  return (
    <div
      role="group"
      aria-label={title}
      className="flex min-w-0 flex-col gap-1 rounded-2xl bg-ink p-2 text-cream"
      data-seat-bar="on"
      data-seat-bar-full={full ? '' : undefined}
    >
      <div className="flex min-w-0 items-center gap-1">
        <button type="button" className={ROUND} onClick={onPrev} aria-label="The table before" data-seat-bar-prev="">
          <ChevronLeft aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
        <button
          type="button"
          onClick={onPick}
          disabled={!onPick}
          aria-haspopup="dialog"
          aria-label={`${title}, ${formatCount(seated)} of ${formatCount(capacity)}. All tables`}
          className="flex min-h-11 min-w-0 flex-1 items-center gap-1.5 rounded-full px-1.5 text-left disabled:cursor-default"
          data-seat-bar-title=""
        >
          <span className="flex min-w-0 items-baseline gap-1.5" aria-live="polite">
            <b className="truncate text-sn-base font-semibold">{title}</b>
            <span className="shrink-0 text-sn-md tabular-nums text-cream/80" data-seat-bar-count="">
              {formatCount(seated)}/{formatCount(capacity)}
            </span>
          </span>
          {onPick ? <ChevronDown aria-hidden className="h-3.5 w-3.5 shrink-0 text-cream/80" strokeWidth={2} /> : null}
        </button>
        <button
          type="button"
          className={`${ROUND} ${full ? 'before:ring-[1.5px] before:ring-inset before:ring-cream' : ''}`}
          onClick={onNext}
          aria-label="The next table"
          data-seat-bar-next=""
        >
          <ChevronRight aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
        <button type="button" className={ROUND} onClick={onClose} aria-label="Stop seating" data-seat-bar-close="">
          <X aria-hidden className="h-4 w-4" strokeWidth={2} />
        </button>
      </div>
      {ask ? (
        <div className="flex flex-col gap-2 rounded-xl bg-cream/15 px-3 py-2" role="group" aria-label={ask.head} data-seat-bar-ask="">
          <p className="text-sn-base leading-snug">
            <b className="font-semibold">{ask.head}</b> {ask.line}
          </p>
          <div className="flex flex-wrap gap-2">
            {ask.yes ? (
              <button
                type="button"
                onClick={ask.yes.onClick}
                className="inline-flex h-11 items-center rounded-full border-2 border-cream px-4 text-sn-base font-semibold"
                data-seat-bar-ask-yes=""
              >
                {ask.yes.label}
              </button>
            ) : null}
            <button
              type="button"
              onClick={ask.other.onClick}
              className="inline-flex h-11 items-center rounded-full bg-cream/15 px-4 text-sn-base font-medium"
              data-seat-bar-ask-other=""
            >
              {ask.other.label}
            </button>
          </div>
        </div>
      ) : null}
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto px-1 py-1 [scrollbar-width:none]" data-seat-bar-faces="">
        {faces.map((f, i) =>
          f ? (
            <button
              key={f.id}
              type="button"
              disabled={!canEdit}
              onClick={() => onFace(f.id)}
              aria-label={`Take ${f.name} off ${label}`}
              className="relative grid h-11 w-9 shrink-0 place-items-center"
              data-seat-bar-face={f.id}
            >
              {f.photo ? (
                // eslint-disable-next-line @next/next/no-img-element -- avatar hosts vary (R2 / Google), as `ChairAvatar`
                <img src={f.photo} alt="" width={30} height={30} className="h-[30px] w-[30px] rounded-full object-cover" style={{ boxShadow: `0 0 0 2px ${f.color}` }} />
              ) : (
                <span
                  aria-hidden
                  className="grid h-[30px] w-[30px] place-items-center rounded-full text-sn-2xs font-bold text-cream"
                  style={{ backgroundColor: f.color }}
                >
                  {f.initials}
                </span>
              )}
            </button>
          ) : (
            <span key={`empty-${i}`} aria-hidden className="grid h-11 w-9 shrink-0 place-items-center" data-seat-bar-empty="">
              <span className="h-[30px] w-[30px] rounded-full border border-dashed border-cream/50" />
            </span>
          ),
        )}
      </div>
      {line ? (
        <p className="px-2 pb-1 text-sn-md text-cream/80" role="status" data-seat-bar-line="">
          {line}
        </p>
      ) : null}
    </div>
  );
}

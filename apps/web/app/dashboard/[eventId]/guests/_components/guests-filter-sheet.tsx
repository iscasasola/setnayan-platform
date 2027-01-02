'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { PlusOneFilter } from '@/lib/guest-roster-view';
import type { GuestsShowAs } from '@/lib/guests-views';
import { SlidersHorizontal } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { guestsFilterApplied, guestsFilterIsOn, type GuestsFilter } from '@/lib/guests-filter';
import { sortLabel } from '@/components/sort-face';

/**
 * guests-filter-sheet.tsx — THE LIST'S ≡ AS A "SHOW & SORT" SHEET (owner approved 2026-11-03, prototype
 * `docs/prototypes/guests_filter_popup_2026-11-03.html`; then "so fix their locations": the filter only filters).
 *
 * One sheet from the bottom, in thumb reach: "Show & sort · N applied", then its groups, told apart by a 24 px gap (no
 * letter-spaced capitals — owner 8 Dec 2026, "this pop up is not simplified?") —
 *   Who you see          Show ▾ · +1s ▾ (only when the list has +1s)
 *   Who each service counts   one ▾ per per-head service (owner 2026-11-12) — greyed, never hidden, until one is (2026-11-13)
 *   Show as              List · Map · March (F, 12 Dec 2026: the 1 Dec "Look" row, moved first, March joined)
 *   How it is laid out   Group by ▾ · Sort ▾
 * — each set of choices ONE dropdown (the shipped `ChosenRow`: a PickMenu in a Form row, its name + ⓘ — inside the
 * pop-up the grey line under the name is dropped, it said the ⓘ twice), and at the foot "Clear all" + "Show N guests". The options and their rules are the shipped ones, unchanged
 * (`lib/guests-filter.ts`; "Asking to join" sits inside Show; a new Group by clears the +1 narrowing — the screen's
 * `pickFilter`). A pick applies at once, under the sheet; nothing resets the screen.
 *
 * The actions the old ≡ held live where they belong now: ＋ Add ▾ on the thumb row (From your people · Import a file),
 * Select on the top row, Download as Excel in Guests ⚙. 🔒 guests/_components/the-filter-sheet-only-filters.test.ts
 */

/* ⚡ The open sheet is its own chunk, fetched on the first tap — never with the List (or the Maker, which draws it). */
const GuestsFilterPanel = dynamic(() => import('./guests-filter-panel').then((m) => m.GuestsFilterPanel), { ssr: false });

export type GuestsFilterSheetProps = {
  filter: GuestsFilter;
  /** The next filter — the screen's `pickFilter` (a new Group by clears +1s and opens its first heading). */
  onFilter: (next: GuestsFilter) => void;
  hasSides: boolean;
  /** 🪑 The List's own +1 narrowing — null when the list has no +1s (the dropdown is not drawn). */
  plus: { value: PlusOneFilter | null; onPick: (next: PlusOneFilter | null) => void } | null;
  /** 📥 "Asking to join · N" inside Show (the couple, R4 slice 11) — null when it is not offered. */
  asking: { label: string; on: boolean; onPick: () => void } | null;
  /** How many guests the list shows now — "Show N guests". */
  shown: number;
  /** ✕ Clear all — every choice back to the plain list. */
  onClearAll: () => void;
  /** ⇕ The sheet's last line: fold every heading, or open them all (Guests redesign, 20 Nov). Null → not drawn. */
  fold?: { allOpen: boolean; onToggle: () => void } | null;
  /** 📐 "Show as: List · Map · March" — the first row (F, owner 12 Dec 2026; it extends the 1 Dec "Look: List · Map",
   *  frame G2). `options` are the looks this event has (March only where it prints one). Absent with only the List. */
  look?: { value: GuestsShowAs; options: readonly GuestsShowAs[]; onPick: (next: GuestsShowAs) => void } | null;
  /** 🪑 The event has tables — Show offers "No seat yet" (seat plan part 2a). */
  seats?: boolean;
  /** The event is over (`guestStatusWords`). */
  finished?: boolean;
  /** 🔢 How many guests each Show option leaves ("Coming · 116", seat plan 2a item 7) — the headline's own counts, keyed
      by the Show key (`all` = Everyone). An option without one shows its word alone. */
  showCounts?: Partial<Record<string, number>>;
};

export function GuestsFilterSheet({
  mark = 'data-thumb-sort',
  tour = 'guests-sort',
  ...props
}: GuestsFilterSheetProps & {
  mark?: string;
  /** 🔦 The spotlight tour's anchor — the shipped ≡'s token, kept. */
  tour?: string;
}) {
  const [open, setOpen] = useState(false);
  const on = guestsFilterIsOn(props.filter, 'list') || Boolean(props.plus?.value) || Boolean(props.asking?.on);
  /* 🔢 ONE ROUND, A SMALL COUNT WHEN A FILTER IS ON (seat plan 2a, item 5; drawing `toprow` frame 3): the grey 44 px round
     every tool in the top row wears (`ActionButton` neutral, icon only), and the SAME count the sheet's title says
     ("· N applied" — `guestsFilterApplied`), so the badge and the sheet never disagree. */
  const applied = guestsFilterApplied(props.filter, { plus: Boolean(props.plus?.value), asking: Boolean(props.asking?.on) });
  return (
    <>
      <span className="relative inline-flex shrink-0" data-tour={tour} {...{ [mark]: '' }}>
        <ActionButton
          tone="neutral"
          iconOnly
          icon={SlidersHorizontal}
          label={sortLabel(on)}
          name={applied > 0 ? `Show and sort · ${applied} applied` : undefined}
          aria-haspopup="dialog"
          aria-expanded={open}
          onClick={() => setOpen(true)}
          data-guests-show-sort=""
        />
        {applied > 0 ? (
          <span
            aria-hidden
            className="pointer-events-none absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-mulberry px-0.5 text-sn-xs font-semibold leading-none tabular-nums text-cream"
            data-sort-count=""
          >
            {applied}
          </span>
        ) : null}
      </span>
      {open ? <GuestsFilterPanel {...props} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import type { PlusOneFilter } from '@/lib/guest-roster-view';
import { SlidersHorizontal } from 'lucide-react';
import { ActionButton } from '@/components/action-button';
import { guestsFilterApplied, guestsFilterIsOn, type GuestsFilter } from '@/lib/guests-filter';
import type { PaxListService, PaxPick } from '@/lib/guest-pax-filter';
import { sortLabel } from '@/components/sort-face';

/**
 * guests-filter-sheet.tsx — THE LIST'S ≡ AS A "SHOW & SORT" SHEET (owner approved 2026-11-03, prototype
 * `docs/prototypes/guests_filter_popup_2026-11-03.html`; then "so fix their locations": the filter only filters).
 *
 * One sheet from the bottom, in thumb reach: "Show & sort · N applied", then its groups, told apart by a 24 px gap (no
 * letter-spaced capitals — owner 8 Dec 2026, "this pop up is not simplified?") —
 *   Who you see          Show ▾ · +1s ▾ (only when the list has +1s)
 *   Who each service counts   one ▾ per per-head service (owner 2026-11-12) — greyed, never hidden, until one is (2026-11-13)
 *   How it is laid out   Look: List · Map (1 Dec 2026) · Group by ▾ · Sort ▾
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
  /** 🎉 The people a pick of "Invited to" shows — null = every part. Follows the Show and +1s picks. */
  invited: { options: { key: string; label: string }[]; line: (part: string | null) => string } | null;
  /** 📥 "Asking to join · N" inside Show (the couple, R4 slice 11) — null when it is not offered. */
  asking: { label: string; on: boolean; onPick: () => void } | null;
  /** 🍽 One row per PER-HEAD service — "Catering ▾ Everyone · Counted · Not counted" (owner 2026-11-12,
      `lib/guest-pax-filter.ts`). With no services the topic is drawn GREYED (owner 2026-11-13), never hidden — the 8 Dec
      simpler pop-ups do not reach it; `refused` = the read failed, said as such. `count` = the guests a pick shows. */
  pax: {
    services: readonly PaxListService[];
    refused?: boolean;
    value: PaxPick | null;
    count: (pick: PaxPick) => number;
    onPick: (next: PaxPick | null) => void;
  } | null;
  /** How many guests the list shows now — "Show N guests". */
  shown: number;
  /** ✕ Clear all — every choice back to the plain list. */
  onClearAll: () => void;
  /** ⇕ The sheet's last line: fold every heading, or open them all (Guests redesign, 20 Nov). Null → not drawn. */
  fold?: { allOpen: boolean; onToggle: () => void } | null;
  /** 🗺 "Look: List · Map" — the list's look, moved here from the thumb row (owner 1 Dec 2026, simpler event dashboard,
   *  frame G2). Absent where the event has no Map. */
  look?: { value: 'list' | 'map'; onPick: (next: 'list' | 'map') => void } | null;
  /** 🪑 The event has tables — Show offers "No seat yet" (seat plan part 2a). */
  seats?: boolean;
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
  const on = guestsFilterIsOn(props.filter, 'list') || Boolean(props.plus?.value) || Boolean(props.asking?.on) || Boolean(props.pax?.value);
  /* 🔢 ONE ROUND, A SMALL COUNT WHEN A FILTER IS ON (seat plan 2a, item 5; drawing `toprow` frame 3): the grey 44 px round
     every tool in the top row wears (`ActionButton` neutral, icon only), and the SAME count the sheet's title says
     ("· N applied" — `guestsFilterApplied`), so the badge and the sheet never disagree. */
  const applied = guestsFilterApplied(props.filter, { plus: Boolean(props.plus?.value), asking: Boolean(props.asking?.on) }) + (props.pax?.value ? 1 : 0);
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
            className="pointer-events-none absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-mulberry px-1 text-sn-11 font-semibold tabular-nums text-cream"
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

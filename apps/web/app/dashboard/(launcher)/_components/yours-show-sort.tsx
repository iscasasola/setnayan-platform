'use client';

import { useId } from 'react';
import Link from 'next/link';
import { CalendarDays, ChevronRight, Search } from 'lucide-react';
import { Chips } from '@/app/_components/chips';
import { PillSelector } from '@/app/_components/pill-selector';
import { ShowSortSheet, ShowSortTopic } from '@/app/_components/show-sort-sheet';
import { formatCount } from '@/lib/format-number';
import { routes } from '@/lib/routes';
import {
  YOURS_SHOWS,
  YOURS_SHOW_WORD,
  YOURS_SORTS,
  YOURS_SORT_WORD,
  type YoursShow,
  type YoursSort,
  type YoursWorth,
} from '@/lib/unihome';
import { StartPlanningLink } from './start-planning-link';

/**
 * yours-show-sort.tsx — SHOW & SORT on My Home (simpler My Home, owner-approved 2 Dec 2026; drawing
 * `prototypes/my_home_simpler_2026-12-02/` frame 3): Search events · Show (All · Planning · Invited · Helping · Shops ·
 * Celebrated · Put away) · Worth planning · Sort (By date · By name). It moved in here: Celebrated and Worth planning
 * (rows under the old cards), Search events (the old See-all page) and Put away (only inside the card menu's result).
 *
 * The frame is the shipped Show & sort sheet (`app/_components/show-sort-sheet.tsx`, the Guests and Clients lists'):
 * one sheet, never a second. Choices apply as they are pressed — the list behind moves — and "Show N" closes it.
 */
export function YoursShowSort({
  show,
  sort,
  q,
  counts,
  shown,
  worth,
  onShow,
  onSort,
  onQ,
  onReset,
  onClose,
}: {
  show: YoursShow;
  sort: YoursSort;
  q: string;
  /** Each Show's count — from the very rows the list draws (`yoursCounts`). */
  counts: Record<YoursShow, number>;
  /** How many rows the list shows now — the "Show N" button's number. */
  shown: number;
  worth: YoursWorth[] | 'unread';
  onShow: (s: YoursShow) => void;
  onSort: (s: YoursSort) => void;
  onQ: (q: string) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const titleId = useId();
  const searchId = useId();
  const applied = (show !== 'all' ? 1 : 0) + (sort !== 'date' ? 1 : 0) + (q.trim() ? 1 : 0);
  return (
    <ShowSortSheet
      onClose={onClose}
      titleId={titleId}
      applied={applied}
      rows="yours-show-sort"
      onClearAll={onReset}
      showLabel={`Show ${formatCount(shown)}`}
      panelData={{ 'data-yours-sheet': '' }}
    >
      <label htmlFor={searchId} className="relative mt-1 block" data-yours-search="">
        <span className="sr-only">Search events</span>
        <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-ink/55" strokeWidth={1.9} />
        <input
          id={searchId}
          type="search"
          inputMode="search"
          enterKeyHint="search"
          autoComplete="off"
          placeholder="Search events"
          value={q}
          onChange={(e) => onQ(e.target.value)}
          className="input-field w-full rounded-full pl-11"
        />
      </label>

      <ShowSortTopic name="Show" />
      <Chips<YoursShow>
        label="Show"
        even={false}
        data="yours-show"
        value={[show]}
        // One of seven, as the drawing draws it: pressing a chip picks it; pressing the one already on goes back to All.
        onToggle={(k, next) => onShow(next ? k : 'all')}
        options={YOURS_SHOWS.map((k) => ({
          key: k,
          label: k === 'all' || counts[k] === 0 ? YOURS_SHOW_WORD[k] : `${YOURS_SHOW_WORD[k]} ${formatCount(counts[k])}`,
        }))}
      />

      <ShowSortTopic name="Worth planning" />
      {worth === 'unread' ? (
        <p role="alert" className="py-2 text-sn-md text-ink/70" data-yours-worth="unread">
          Couldn’t read the days worth planning just now. Try again in a moment.
        </p>
      ) : worth.length === 0 ? (
        <div data-yours-worth="none">
          <p className="pt-2 text-sn-md text-ink/70">Nothing coming up to plan for yet.</p>
          {/* The empty part offers the one thing that fills it (kept from the retired year strip, 15 Aug — "a doorway that
              only opens when there is already something behind it is not a doorway"). `year-view-has-a-door.test.ts`. */}
          <Link
            href={routes.dashboard.profile.index()}
            className="inline-flex min-h-11 items-center text-sn-md font-semibold text-sn-accent underline-offset-4 hover:underline"
            data-yours-worth-door=""
          >
            Add your birthday
          </Link>
        </div>
      ) : (
        <div data-yours-worth="">
          {worth.map((w) => (
            <StartPlanningLink
              key={w.key}
              href={w.href}
              celebrationISO={w.celebrationISO}
              forSelf={w.forSelf}
              age={w.age}
              className="sn-press flex min-h-14 items-center gap-3 border-b border-ink/10 py-2 text-ink last:border-b-0"
            >
              <span aria-hidden className="grid h-10 w-10 flex-none place-items-center rounded-full bg-surface-soft text-ink">
                <CalendarDays className="h-5 w-5" strokeWidth={1.9} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sn-lg font-semibold">{w.label}</span>
                <span className="block text-sn-md text-ink/70">{w.day}</span>
              </span>
              <ChevronRight aria-hidden className="h-5 w-5 flex-none text-ink/55" strokeWidth={2} />
            </StartPlanningLink>
          ))}
        </div>
      )}

      <ShowSortTopic name="Sort" />
      <div className="pb-2">
        <PillSelector<YoursSort>
          label="Sort"
          grow={false}
          data="yours-sort"
          value={sort}
          onPick={onSort}
          options={YOURS_SORTS.map((k) => ({ key: k, label: YOURS_SORT_WORD[k] }))}
        />
      </div>
    </ShowSortSheet>
  );
}

'use client';

/**
 * 📅 THE SCHEDULE PAGE — ONE LINE, ONE DATE LINE, THEN THE MOMENTS.
 *
 * 🧹 This was Suppliers › Booked › Schedule's frame (`booked-schedule-frame.tsx`, 2026-10-31). On 2026-11-02 the owner
 * ruled "BOOKED IS JUST THE TEAM" (*"no just schedule"*): the Booked WRAPPER went — the Suppliers shell, the
 * `?part=schedule` part — and the page is the Schedule's own, opened from Home. The one-line layout itself is the
 * approved design (frames 19 · 19b · 20) the owner was using on his iPhone, so it is the page's look now, renamed; the
 * old stacked header (seven rows before the first moment) stays only inside the Maker's Details.
 *
 * Owner 2026-10-31, live iPhone, verbatim: *"so many design error on schedule. the pop up. design template. how the
 * space is strategically used. so many upper space not used."* At rest the Schedule stacked SEVEN rows before its
 * first moment (the segmented Find | Build | Booked, `Schedule ▾ · 3 moments`, the couple's names and the date, "● You
 * can edit ⓘ", the Journey | Preparation | Event Day segmented, "ⓘ Announce", "+ Add to schedule", a tinted "fills in
 * automatically" band). The approved final Suppliers design (frames 19 · 19b · 20) draws, under the page's one row:
 *
 *   [Event Day ▾]  …the day's tools…  (🔊)      ONE line: the view (a dropdown) · Announce, a round on the right
 *   Friday 18 December 2026 · 50 days to go ⓘ   the date line — who can edit, the couple's names and what feeds the
 *                                               agenda are INSIDE the ⓘ (house rule: title + one short line visible)
 *   the moments, right there                    "+ Add a moment" / "+ Add a step" is the pill in the thumb zone
 *
 * The views are Event Day · Planning Stage. (Journey was a third until the owner removed it on 2026-11-01 — an old
 * `?view=journey` lands on Planning Stage, `lib/schedule-view.ts`.) Every view is drawn by the server ONCE, with the page's one read, and kept: a pick
 * swaps what is shown in place — no request, no render — and writes `?view=` so a reload and Back come back to it.
 * 🔒 lib/the-schedule-page-is-one-line.test.ts
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Tip } from './day-ui';
import { PickMenu } from '../../website/editor/_components/pick-menu';
import { ScheduleViewOnScreen } from './schedule-sheet';
import { useChapterPanes, useChapters } from './chapters-context';
import { useShellBarOffset } from '../../guests/_components/use-shell-bar-offset';
import { Settings, X } from 'lucide-react';
import { lensWords } from '@/lib/schedule-view-as';
import { chapterStage } from '@/lib/schedule-chapters';
import { formatCount } from '@/lib/format-number';
import { DEFAULT_CHAPTERS_TELL, DEFAULT_CHAPTERS_TIP, defaultChaptersUnfilled } from '@/lib/schedule';
import { PLAN_FILTER_KEY, planFilterOf, planFilterOptions } from '@/lib/schedule-plan-filter';

export type ScheduleLineView = 'event-day' | 'preparation';

import { SCHEDULE_TOOLS_SLOT } from './schedule-tools-slot';

export function ScheduleOneLine({
  initial,
  views,
  dateLine,
  info,
  notes,
  announce,
  share,
  meetings,
  panels,
}: {
  initial: ScheduleLineView;
  /** In the dropdown's order, each with its count (the open list's trailing number). Where chapters are drawn, Event
   *  Day's count is the day's chapters — the same number the row says (fault 12). */
  views: ReadonlyArray<{ key: ScheduleLineView; label: string; count: number }>;
  /** "Friday 18 December 2026 · 50 days to go" — the ⓘ's label. */
  dateLine: string;
  /** What the ⓘ always says: whose day, who can edit and why. */
  info: ReactNode;
  /** What the ⓘ adds for the view on screen. */
  notes: Partial<Record<ScheduleLineView, ReactNode>>;
  /** Announce, as its round — null when this person cannot announce. */
  announce: ReactNode | null;
  /** 📤 Share the schedule as a PDF (`SharePdfButton`) — on the date line, right; null when there is no file to give. */
  share?: ReactNode | null;
  /** The supplier meetings, above Planning Stage (never above the day itself). */
  meetings?: ReactNode;
  panels: Record<ScheduleLineView, ReactNode>;
}) {
  const [ownView, setOwnView] = useState<ScheduleLineView>(initial);
  /* 📖 Where chapters are drawn the view is the page's ONE (held by the chapters host), so the dropdown, the day and the
     chapter pane read the same one. */
  const chapters = useChapters();
  const panes = useChapterPanes();
  const view = chapters ? chapters.view : ownView;
  const setView = (v: ScheduleLineView) => (chapters ? chapters.setView(v) : setOwnView(v));
  // `?view=` changed by Back/Forward (a pick only replaces it) — follow it.
  useEffect(() => {
    const onPop = () => {
      const v = new URLSearchParams(window.location.search).get('view');
      if (v === 'event-day' || v === 'preparation') setView(v);
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the listener reads the live setter
  }, [chapters?.setView]);
  const showView = (key: ScheduleLineView) => {
    if (key === view) return;
    setView(key);
    try {
      const url = new URL(window.location.href);
      url.searchParams.set('view', key);
      window.history.replaceState(window.history.state, '', url);
    } catch {
      // No history — the view still swaps, client-only.
    }
    window.scrollTo({ top: 0 });
  };
  /* 🔽 THE ONE DROPDOWN (Simplest Schedule, owner 3 Dec 2026, fault 8): the views with their counts, then Show — every
     chapter of the day, or one alone (it opens beside the list on a desktop). The chip's ✕ is the one way to clear.
     "+ New chapter" is not here: the list's last row and the thumb pill are its home. */
  const pick = (key: string) => {
    // ✅ Planning Stage's Everything · To do — the same choices the agenda's own dropdown offered (frame 3).
    const plan = chapters && key.startsWith('plan:') ? planFilterOf(key) : null;
    if (chapters && plan) return chapters.setPlanFilter(plan);
    if (chapters && key === SHOW_ALL) return chapters.setDayFilter(null);
    if (chapters && key.startsWith(SHOW_ONE)) {
      if (view !== 'event-day') showView('event-day');
      return chapters.setDayFilter(key.slice(SHOW_ONE.length));
    }
    if (key === 'event-day' || key === 'preparation') showView(key);
  };
  /* 📐 THE 4 NOV ROW (owner 2026-11-04, "Match the 4 Nov prototype", frames 1–2): on the chapters page the one line is
     [Event Day ▾] 4 chapters · 👤 · ⚙ — the date line, its ⓘ, Announce and Share live in Schedule settings (⚙). Where
     no chapters are drawn (the Maker, a failed read) the line stays as it was. */
  const settled = Boolean(chapters);
  const dayChapters = chapters ? chapters.chapters.filter((c) => chapterStage(c, chapters.eventDay) === 'day') : [];
  const viewChapters = chapters
    ? chapters.chapters.filter((c) => chapterStage(c, chapters.eventDay) === (view === 'preparation' ? 'planning' : 'day'))
    : [];
  const chapterCount = viewChapters.length;
  /* 🔢 ONE COUNT (fault 12): Event Day's number in the list IS the day's chapters — the row's "4 chapters". */
  const countOf = (v: { key: ScheduleLineView; count: number }) => (chapters && v.key === 'event-day' ? dayChapters.length : v.count);
  /* 📌 Slice 8: the row is PINNED and never hides; once the page scrolls it cross-fades to a tighter face of the
     same doors (labels shrink to their counts) — the height never changes, so nothing jumps. */
  const [tight, setTight] = useState(false);
  useEffect(() => {
    if (!settled) return;
    const onScroll = () => setTight(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, [settled]);
  /* 📏 Pinned UNDER the app's top bar, never behind it (fault 13: a white panel cut off at the top edge) — the bar's
     own height, read the way every pinned row reads it. */
  const stick = useRef<HTMLDivElement>(null);
  useShellBarOffset(stick);
  const narrowed = chapters && view === 'event-day' && chapters.dayFilter ? (chapters.chapters.find((c) => c.block_id === chapters.dayFilter) ?? null) : null;
  const lensOn = chapters && chapters.viewAs && chapters.lens.kind !== 'everyone' ? lensWords(chapters.viewAs.data, chapters.lens) : null;
  const lineParts = (
    <>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[14px] text-ink/70" data-schedule-date-line="">
        <span>{dateLine}</span>
        <Tip>
          <span className="block space-y-1.5">
            {info}
            {notes[view] ? <span className="block">{notes[view]}</span> : null}
          </span>
        </Tip>
      </div>
      {announce || share ? (
        <div className="flex flex-wrap items-center gap-2" data-schedule-settings-line="">
          {announce}
          {share}
        </div>
      ) : null}
    </>
  );
  const hand = chapters?.setSettingsPart;
  useEffect(() => {
    if (hand) hand('line', lineParts);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handed up when what it shows changes
  }, [hand, view, dateLine, info, notes, announce, share]);

  const current = views.find((v) => v.key === view) ?? views[0];
  const options = [
    ...views.map((v) => ({
      key: v.key,
      label: v.label,
      group: chapters ? 'Schedule' : undefined,
      trail: countOf(v) > 0 ? { text: formatCount(countOf(v)), tone: 'muted' as const } : undefined,
    })),
    ...(chapters && view === 'preparation' && chapters.planning
      ? planFilterOptions(chapters.planning.counts).map((o) => ({
          key: PLAN_FILTER_KEY[o.key],
          label: o.label,
          group: 'Show',
          trail: { text: o.trail, tone: 'muted' as const },
        }))
      : []),
    ...(chapters && view === 'event-day' && dayChapters.length > 0
      ? [
          { key: SHOW_ALL, label: 'Every chapter', group: 'Show' },
          // The day's order, the chapters with no time last — as the list draws them.
          ...[...dayChapters.filter((c) => !c.time_tba), ...dayChapters.filter((c) => c.time_tba)].map((c) => ({
            key: `${SHOW_ONE}${c.block_id}`,
            label: c.label,
            group: 'Show',
            trail: c.time_tba ? { text: 'Time not set', tone: 'muted' as const } : undefined,
          })),
        ]
      : []),
  ];
  const picked = chapters
    ? view === 'event-day'
      ? narrowed
        ? `${SHOW_ONE}${narrowed.block_id}`
        : SHOW_ALL
      : chapters.planning
        ? PLAN_FILTER_KEY[chapters.planFilter]
        : view
    : view;
  /* 🔢 Planning Stage's row says its steps (frame 7: "94 steps · 6 to do") — the agenda's own figures. */
  const plan = chapters && view === 'preparation' ? chapters.planning : null;
  /* 🖥 The chapter beside the list (desktop) — or, tapped on a phone, in its place. With no chapter the list takes the
     middle too (the drawing's frame 8). */
  const chapterPane = panes?.chapter ?? null;
  const phoneChapter = Boolean(chapterPane && panes?.picked);

  const viewsBody = (
    <div className={settled ? '' : 'mt-3'}>
      {meetings ? <div hidden={view === 'event-day'}>{meetings}</div> : null}
      {(Object.keys(panels) as ScheduleLineView[]).map((k) => (
        <div key={k} hidden={k !== view} data-schedule-panel={k}>
          {panels[k]}
        </div>
      ))}
    </div>
  );

  return (
    <ScheduleViewOnScreen.Provider value={view}>
      <div data-schedule-one-line={view}>
        {/* 📅 The date line, under the page's title and above the pinned row (the drawing's frame 1); it is in ⚙ too. */}
        {settled ? (
          <p className={`-mt-3 pb-2 text-[13px] text-ink/60${phoneChapter ? ' max-lg:hidden' : ''}`} data-schedule-date-under="">
            {dateLine}
          </p>
        ) : null}
        {/* ── THE ONE LINE, FULL WIDTH (fault 1): the one dropdown · the count, or the chip with ✕ · the day's tools · ⚙.
            On a phone with a chapter open, the chapter's own row stands in its place. */}
        <div
          ref={stick}
          className={
            settled
              ? `sticky top-[var(--gs-top,0px)] z-20 flex h-14 items-center gap-2 border-b border-ink/10 bg-cream transition-shadow duration-200 ${phoneChapter ? 'max-lg:hidden ' : ''}${tight ? 'shadow-[0_1px_0_rgb(var(--color-ink)/0.08)]' : ''}`
              : 'flex min-h-11 items-center gap-1.5'
          }
          data-schedule-line=""
          data-schedule-line-tight={settled && tight ? '' : undefined}
        >
          <span className={settled ? 'flex flex-none items-center' : 'flex min-w-0 shrink items-center'}>
            <PickMenu
              label="Schedule view"
              value={picked}
              buttonText={current?.label}
              options={options}
              onPick={pick}
              dataAttr="data-schedule-view"
              compact
              dim={settled}
            />
          </span>
          {settled && chapters && narrowed ? (
            <>
              <span className="hidden whitespace-nowrap text-sn-base text-ink/60 md:inline" data-schedule-count="">
                1 of {formatCount(chapterCount)} chapters
              </span>
              <span className="flex min-w-0 items-center rounded-full bg-terracotta/15" data-schedule-count-chip="">
                <span className="max-w-[9rem] truncate pl-3 text-sn-base font-semibold text-ink">{narrowed.label}</span>
                <button
                  type="button"
                  onClick={() => chapters.setDayFilter(null)}
                  aria-label="Show every chapter"
                  className="sn-press grid h-11 w-11 place-items-center rounded-full text-ink/70"
                >
                  <X aria-hidden className="h-4 w-4" strokeWidth={2.2} />
                </button>
              </span>
            </>
          ) : settled && plan ? (
            <span className="min-w-0 truncate whitespace-nowrap text-sn-base text-ink/60" data-schedule-count="" data-schedule-plan-count="">
              {formatCount(plan.counts.all)} step{plan.counts.all === 1 ? '' : 's'}
              <span className="max-md:hidden"> · {formatCount(plan.counts.open)} to do</span>
            </span>
          ) : settled ? (
            <span className="min-w-0 truncate whitespace-nowrap text-sn-base text-ink/60" data-schedule-count="">
              {chapterCount === 0 ? 'No chapters' : tight && !lensOn ? `≡ ${formatCount(chapterCount)}` : `${formatCount(chapterCount)} chapter${chapterCount === 1 ? '' : 's'}`}
            </span>
          ) : null}
          <span
            id={SCHEDULE_TOOLS_SLOT}
            hidden={view !== 'event-day'}
            className={view === 'event-day' ? 'ml-auto flex min-w-0 items-center' : 'hidden'}
            data-schedule-tools-slot=""
          />
          {settled ? (
            <button
              type="button"
              onClick={() => chapters?.openSettings()}
              aria-label="Schedule settings"
              data-schedule-settings-open=""
              className={`sn-press grid h-11 w-11 flex-none place-items-center rounded-full border border-ink/15 text-ink${view !== 'event-day' ? ' ml-auto' : ''}`}
            >
              <Settings aria-hidden className="h-5 w-5" strokeWidth={1.8} />
            </button>
          ) : announce ? (
            <span className={`flex shrink-0 items-center${view !== 'event-day' ? ' ml-auto' : ''}`}>{announce}</span>
          ) : null}
        </div>

        {/* 📖 A new event's day opens with what to do with its four chapters (prototype frame 1) — under the one line,
            only while they are still the defaults, unfilled, only for someone who may change them, and never after the day. */}
        {settled && view === 'event-day' && chapters?.canEdit && !chapters.over && defaultChaptersUnfilled(chapters.chapters) ? (
          <p data-default-chapters-tell="" className={`mt-2 border-b border-ink/10 pb-2 text-[15px] text-ink${phoneChapter ? ' max-lg:hidden' : ''}`}>
            {DEFAULT_CHAPTERS_TELL} <Tip>{DEFAULT_CHAPTERS_TIP}</Tip>
          </p>
        ) : null}

        {/* 📅 What is shown, said — never a second clear (fault 8: the chip's ✕ is the one). The lens has its own ✕. */}
        {settled && view === 'event-day' && (narrowed || lensOn) ? (
          <p className={`mt-1 text-[13px] text-ink/70${phoneChapter ? ' max-lg:hidden' : ''}`} data-schedule-filter-line="">
            {lensOn ? (
              <>
                Seeing the day as <b className="font-semibold text-ink">{lensOn}</b> ·{' '}
                <button type="button" className="font-semibold text-ink underline" onClick={() => chapters?.setLens({ kind: 'everyone' })}>
                  Show everyone
                </button>
              </>
            ) : narrowed ? (
              <>
                Showing <b className="font-semibold text-ink">{narrowed.label}</b> only
              </>
            ) : null}
          </p>
        ) : null}
        {/* ── THE DATE LINE — everything else about the day is inside its ⓘ (inside ⚙ on the chapters page). */}
        {settled ? null : (
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1.5 text-[13px] text-ink/60" data-schedule-date-line="">
            <span>{dateLine}</span>
            <Tip>
              <span className="block space-y-1.5">
                {info}
                {notes[view] ? <span className="block">{notes[view]}</span> : null}
              </span>
            </Tip>
            {share ? <span className="ml-auto">{share}</span> : null}
          </div>
        )}

        {/* ── THE VIEWS, each drawn once and kept, BESIDE the chapter and the people on a desktop (fault 2: the page
            uses the whole body; three columns from 1280, two from 1024). */}
        {settled ? (
          <div
            data-schedule-panes=""
            className={`mt-3 lg:grid lg:items-start lg:gap-6 ${chapterPane ? 'lg:grid-cols-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)_minmax(15rem,4fr)]' : 'lg:grid-cols-1 xl:grid-cols-[minmax(0,11fr)_minmax(15rem,4fr)]'}`}
          >
            <div className={`min-w-0${phoneChapter ? ' max-lg:hidden' : ''}`} data-schedule-day-pane="">
              {viewsBody}
            </div>
            {chapterPane ? (
              <div
                className={`min-w-0 lg:border-l lg:border-ink/10 lg:pl-6${phoneChapter ? '' : ' max-lg:hidden'}`}
                data-schedule-chapter-pane=""
              >
                {chapterPane}
              </div>
            ) : null}
            <aside className="hidden min-w-0 xl:block xl:border-l xl:border-ink/10 xl:pl-6" data-schedule-people="">
              {panes?.people ?? null}
            </aside>
          </div>
        ) : (
          viewsBody
        )}
      </div>
    </ScheduleViewOnScreen.Provider>
  );
}

/** The one dropdown's Show keys: every chapter, or one alone. */
const SHOW_ALL = 'show:all';
const SHOW_ONE = 'show:';

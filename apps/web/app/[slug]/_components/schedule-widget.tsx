'use client';

import { useEffect, useMemo, useState } from 'react';

import { eventDateToEpoch } from '@/lib/day-of-mode';
import { MapPin } from 'lucide-react';
import {
  formatBlockTimeRange,
  viewerTimeLine,
  zoneName,
  wallClockToInstant,
  type ScheduleBlockRow,
  scheduleKickerFor,
  viewerSharesEventClock,
  isOnEventDay,
} from '@/lib/schedule';
import { RunOfShowHeader } from '@/app/_components/run-of-show-header';
import { pickTriggerNowNext, type RunOfShowBlock } from '@/lib/run-of-show';
import { ProgressRing } from '@/app/_components/progress-ring';
import { formatCount } from '@/lib/format-number';
import { ScheduleClockFace, ScheduleOneChapter, type ScheduleMomentView } from './schedule-styles';
import { withoutBackstage } from '@/lib/chapter-section';
import { TIME_TBA, guestScheduleByChapter, type GuestScheduleRow, type InvitationChapter } from '@/lib/invitation-chapters';

type Props = {
  blocks: ScheduleBlockRow[];
  /** Event's IANA timezone (from venue coords) — times render in the viewer's
   *  own local time relative to this. */
  eventTz: string;
  /**
   * NEXT_PUBLIC_GUEST_NOW_TRIGGER (resolved server-side, owner directive
   * 2026-07-23): when true AND the host/coordinator has started the run of
   * show, the per-block "Happening now" / "Up next" badges + progress ring
   * follow run_state instead of the wall clock — so they can no longer
   * contradict the RunOfShowHeader rendered directly above them. Wall clock
   * stays the fallback while everything is still 'upcoming'.
   */
  nowTrigger?: boolean;
  /**
   * RSVP-season labeling (same flag, resolved server-side): true during the
   * pre/inactive phases — the schedule is the couple's plan, not a live
   * program, and is labeled "Estimated" per the owner directive.
   */
  estimated?: boolean;
  /** events.event_type — a birthday's arrival is not "Pre-ceremony". */
  eventType?: string | null;
  /** Hub card: the first three moments, then "All N moments". Before the day only. */
  compact?: boolean;
  /**
   * 🎨 THE SCENE'S STYLE (owner 2026-09-29): `programme-rail` (this, the
   * default) · `one-per-screen` · `clock-face` (`schedule-styles.tsx` — the
   * Post Event's names, one value across stages). Every style is drawn from
   * the now/next computed below; only the list changes.
   */
  sceneStyle?: string | null;
  /**
   * ✉ THE INVITATION'S CHAPTERS (plan §11c, Step 5). Given, the part lists the chapters this guest is invited to, each with its time and venue or "Venue TBA", and inside each
   * ONLY its moments marked Visible to guests (`guestScheduleByChapter`, the one fence). None on the invitation (or
   * none given) → the public moments exactly as before.
   */
  chapters?: readonly InvitationChapter[] | null;
};

/**
 * Public schedule widget on /[slug]. Server passes the full ordered list of
 * public blocks; the client ticks every 30 seconds and labels:
 *   • happening now — current time falls between start_at and end_at (or
 *     start_at and the next block's start)
 *   • up next — first block whose start_at is in the future
 * Everything else is rendered in muted ink.
 */
/** How many moments the hub card shows before "All N moments". */
const COMPACT_MOMENTS = 3;

export function ScheduleWidget({
  blocks: givenBlocks,
  eventTz,
  nowTrigger = false,
  estimated = false,
  eventType = null,
  compact = false,
  sceneStyle = null,
  chapters,
}: Props) {
  // 🎭 Backstage (a chapter's Ingress · Egress) never reaches a guest, on either path — by chapter or the plain list.
  const blocks = useMemo(() => withoutBackstage(givenBlocks), [givenBlocks]);
  const byChapter = guestScheduleByChapter(chapters ?? [], blocks);
  const [now, setNow] = useState<Date | null>(null);
  // 🗂 THE DAY AS A CARD (owner 2026-09-21, canvas "3 · Scrolled, replied"):
  // before the day the hub shows the first three moments and an "All N
  // moments" control — the whole run of show one tap away, not a screen long.
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    // Initialize on mount so SSR doesn't mismatch with a stale "now".
    setNow(new Date());
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);

  if ((byChapter ?? blocks).length === 0) return null;

  // The stored value is the naive event-local wall-clock; its TRUE instant is
  // that wall-clock interpreted in the event timezone. "Happening now" / "up
  // next" compare real instants to real now (falling back to the raw value if
  // tz math is unavailable).
  const toInstant = (iso: string): number => {
    const d = new Date(iso);
    const inst = wallClockToInstant(
      d.getUTCFullYear(),
      d.getUTCMonth(),
      d.getUTCDate(),
      d.getUTCHours(),
      d.getUTCMinutes(),
      eventTz,
    );
    return inst ?? d.getTime();
  };

  // Build a virtual end time for each block — explicit end_at when set,
  // otherwise the start_at of the next block (so "happening now" doesn't
  // require couples to fill in end times).
  // ✉ By chapter, the order is the chapters' own (a Time-TBA chapter after the timed ones — its 00:00 is a placeholder).
  const ordered: GuestScheduleRow[] = byChapter ?? [...blocks].sort((a, b) => toInstant(a.start_at) - toInstant(b.start_at));
  /** A Time-TBA chapter has no clock: it is never "now", never "next", never an end for the row before it. */
  const timed = (b: GuestScheduleRow | undefined) => Boolean(b) && b!.time_tba !== true;
  // 🔴 THE LAST BLOCK USED TO NEVER END. A block's virtual end is its own
  // `end_at`, else the next block's start — and for the FINAL block there is no
  // next, so this returned `null`, which the loop below reads as "still
  // running" (`end === null || nowMs < end`). If a couple left the last item's
  // end time blank, their page said "Happening now · Send-off" with a pulsing
  // dot FOR THE REST OF THE SITE'S LIFE — weeks and months after the wedding,
  // to every guest who ever opened it again.
  //
  // An open-ended block is capped at the end of its own day in the VENUE's
  // clock. That is not an arbitrary duration: a send-off does not continue into
  // next week, and the couple's own calendar day is the only boundary the data
  // actually gives us. A block that genuinely runs past midnight has an
  // `end_at` — that is what the field is for, and it still wins here.
  const endOfEventDay = (startMs: number): number => {
    const dayStart = new Date(startMs);
    // The venue's own date for that instant, then midnight of the NEXT day.
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: eventTz,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(dayStart);
    return eventDateToEpoch(parts, eventTz) + 86_400_000;
  };

  const ends: (number | null)[] = ordered.map((b, i) => {
    if (b.end_at) return toInstant(b.end_at);
    // A chapter heading runs until the next CHAPTER (its own moments sit inside it); a moment until the next row.
    const next = ordered.slice(i + 1).find((n) => timed(n) && (!b.chapter_heading || n.chapter_heading));
    if (next) return toInstant(next.start_at);
    return endOfEventDay(toInstant(b.start_at));
  });

  const nowMs = now?.getTime() ?? 0;
  let currentIndex = -1;
  let upNextIndex = -1;
  // Run-state trigger read (owner directive 2026-07-23): once the host /
  // coordinator has started the show, the pointer wins over the wall clock.
  // pickTriggerNowNext returns null while everything is 'upcoming' (or a
  // private live block hides the pointer AND nothing visible is done) — then
  // the wall-clock inference below runs exactly as before.
  const triggerPick = nowTrigger ? pickTriggerNowNext(ordered) : null;
  if (triggerPick) {
    currentIndex = triggerPick.current
      ? ordered.findIndex((b) => b.block_id === triggerPick.current!.block_id)
      : -1;
    upNextIndex = triggerPick.next
      ? ordered.findIndex((b) => b.block_id === triggerPick.next!.block_id)
      : -1;
  } else if (now) {
    for (let i = 0; i < ordered.length; i++) {
      const block = ordered[i];
      if (!block || !timed(block)) continue;
      const start = toInstant(block.start_at);
      const end = ends[i] ?? null;
      if (start <= nowMs && (end === null || nowMs < end)) {
        currentIndex = i;
      } else if (currentIndex === -1 && start > nowMs && upNextIndex === -1) {
        upNextIndex = i;
      }
    }
  }

  // Program progress ("Energy, not skin" density read) — how far through the
  // day's run of show we are, from data already on the page: a block counts as
  // done once its virtual end (explicit or the next block's start) has passed.
  // Only surfaced once the program has actually begun so it's a live pulse, not
  // a pre-event 0%. Palette-driven ring (couple accent), never dashboard wine.
  const completed = triggerPick
    ? ordered.filter((b) => b.run_state === 'done').length
    : now
      ? ordered.reduce((n, _b, i) => {
          const end = ends[i];
          return end !== null && end !== undefined && end <= nowMs ? n + 1 : n;
        }, 0)
      : 0;
  const total = ordered.length;
  const programBegun =
    triggerPick !== null || (now !== null && (currentIndex >= 0 || completed > 0));
  const progressPct = total > 0 ? (completed / total) * 100 : 0;

  // Run-of-show header — read-only for guests (no advance control). Driven by
  // the shared run-state on the public blocks; realtime keeps it current as the
  // host advances the day. eventId comes off any block (all share the event).
  const eventId = ordered[0]?.event_id ?? null;
  const runOfShowBlocks: RunOfShowBlock[] = ordered.map((b) => ({
    block_id: b.block_id,
    label: b.label,
    start_at: b.start_at,
    end_at: b.end_at,
    location: b.location,
    run_state: b.run_state,
    actual_start_at: b.actual_start_at,
  }));
  // Only surface the live header once the host has actually started the run of
  // show (some block is live or done) — before that, the static schedule below
  // already says "up next", so a "Not started" header would just be noise.
  const showRunOfShow =
    eventId !== null && runOfShowBlocks.some((b) => b.run_state !== 'upcoming');

  // 🕰 ONE CLOCK, SAID ONCE (guest text audit 2026-09-30). Times convert to
  // the viewer's own clock only when it differs from the venue's, and then the
  // list says so ONCE — never "YOUR TIME" under every row of a Manila wedding
  // read in Manila. Only after mount (`now`), so SSR and hydration agree.
  const inViewerClock = now !== null && !viewerSharesEventClock(eventTz, nowMs);
  // "Up next" is a day-of word. Weeks before, the first moment is not "next".
  // A started run of show (triggerPick) is the day by definition.
  const firstStart = ordered[0]?.start_at ?? null;
  const showUpNext =
    triggerPick !== null || (now !== null && firstStart !== null && isOnEventDay(firstStart, eventTz, nowMs));
  /** A block's kind in the event type's words, or null when it only repeats the
   *  title (`scheduleKickerFor`) — ONE call, used by every style. */
  const kindOf = (b: ScheduleBlockRow): string | null => scheduleKickerFor(b.block_type, b.label, eventType);
  const timeLabelOf = (b: ScheduleBlockRow): string => {
    if (b.time_tba === true) return TIME_TBA;
    // The viewer's own clock only when it differs from the venue's (`inViewerClock`,
    // below) — the same rule the rail follows.
    // 🌏 The VENUE's time is the time, always (owner 2026-12-03); a guest whose phone is on another clock gets their own
    // time as the small second line (`yourTimeOf`), never in its place.
    return formatBlockTimeRange(b.start_at, b.end_at);
  };
  /** "10:30 PM your time · the day before" — only when the viewer's clock differs from the venue's. */
  const yourTimeOf = (b: ScheduleBlockRow): string | null =>
    inViewerClock && b.time_tba !== true ? viewerTimeLine(b.start_at, b.end_at, eventTz) : null;
  const styled = sceneStyle === 'one-per-screen' || sceneStyle === 'clock-face';
  const moments: ScheduleMomentView[] = styled
    ? ordered.map((b) => {
        const d = new Date(b.start_at);
        return {
          id: b.block_id,
          timeLabel: timeLabelOf(b),
          yourTimeLabel: yourTimeOf(b),
          kindLabel: b.chapter_heading ? null : kindOf(b),
          label: b.label,
          location: b.chapter_heading ? (b.where_line ?? null) : (b.location ?? null),
          notes: b.notes ?? null,
          // The stored value is the naive event-local wall clock (see toInstant).
          minuteOfDay: b.time_tba === true || Number.isNaN(d.getTime()) ? null : d.getUTCHours() * 60 + d.getUTCMinutes(),
        };
      })
    : [];
  // The dial's hand: the event-local time now, drawn only once the day has begun.
  const handMinute = (() => {
    if (sceneStyle !== 'clock-face' || !now || !programBegun) return null;
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: eventTz, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now);
    const h = Number(parts.find((p) => p.type === 'hour')?.value);
    const m = Number(parts.find((p) => p.type === 'minute')?.value);
    return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : null;
  })();
  const dialCentre = (() => {
    const first = ordered[0] ? new Date(ordered[0].start_at) : null;
    if (!first || Number.isNaN(first.getTime())) return null;
    return first.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'UTC' });
  })();

  return (
    <section className="space-y-4" data-scene-style={styled ? sceneStyle! : undefined}>
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-2">
          <p className="pahina-eyebrow">
            <span>The program</span>
          </p>
          <h2 className="font-pahina text-3xl font-light leading-tight tracking-tight text-ink">
            The run of show
          </h2>
          {estimated && !triggerPick ? (
            /* RSVP-season honesty (owner directive 2026-07-23): before the
               day, these times are the couple's plan — not a live program.
               Suppressed the moment the host actually starts the run of show
               (early start edge) — a live pointer and an "Estimated" label
               would contradict each other. */
            <p className="font-mono text-[0.66rem] uppercase tracking-[0.28em] text-ink/70">
              Estimated program · times may shift on the day
            </p>
          ) : null}
          {inViewerClock ? (
            /* Plain small text, not the protected 0.66rem eyebrow — it is a
               note about the times, not a section name. */
            <p className="text-xs text-ink/70" data-your-time="">
              Times in {zoneName(eventTz, nowMs)} · your phone is on {zoneName(null, nowMs)}
            </p>
          ) : null}
        </div>
        {programBegun ? (
          <ProgressRing
            pct={progressPct}
            size={54}
            stroke={5}
            color="rgb(var(--color-gild))"
            className="shrink-0"
          >
            <span className="font-pahina text-sm leading-none text-ink">
              {completed}
              <span className="text-ink/70">/{formatCount(total)}</span>
            </span>
          </ProgressRing>
        ) : null}
      </div>
      {showRunOfShow && eventId ? (
        <RunOfShowHeader eventId={eventId} initial={runOfShowBlocks} compact forGuests />
      ) : null}
      {sceneStyle === 'one-per-screen' ? (
        <ScheduleOneChapter moments={moments} currentIndex={currentIndex} upNextIndex={showUpNext ? upNextIndex : -1} />
      ) : sceneStyle === 'clock-face' ? (
        <ScheduleClockFace
          moments={moments}
          currentIndex={currentIndex}
          upNextIndex={showUpNext ? upNextIndex : -1}
          handMinute={handMinute}
          centreLine={dialCentre}
        />
      ) : (
        <>
      {/* Programme rail (Pahina §7): a mono gild time column baseline-aligned to
          the entries, separated by hairlines instead of stacked boxes. The live
          row is marked by an accent left rule + veil wash + a pulsing "· Now"
          tag under its time — replacing the filled terracotta pill. All
          now/next LOGIC above is untouched; this is markup + classes only. */}
      {/* 📜 `data-hub-rows`: in a "One part after another" scene each moment
          arrives on its own as the guest scrolls to it (globals.css "THE ROWS
          OF A LIST"; the page's one observer marks each row). Inert anywhere
          else — no staggered scene, no motion, the list as it always was. */}
      <ol className="border-t border-ink/12" data-hub-rows="">
        {(compact && !showAll ? ordered.slice(0, COMPACT_MOMENTS) : ordered).map((b, i) => {
          const isNow = i === currentIndex;
          const isNext = showUpNext && i === upNextIndex;
          const kicker = b.chapter_heading ? null : kindOf(b);
          const place = b.chapter_heading ? (b.where_line ?? null) : b.location;
          return (
            <li
              key={b.block_id}
              /* The Maker's canvas names the moment a tap lands on (the bridge's
                 `edit` · `moment`), so it opens in Details › Schedule. */
              data-schedule-moment={b.block_id}
              data-schedule-chapter={b.chapter_heading ? b.block_id : undefined}
              className={`grid grid-cols-[4.75rem_1fr] gap-x-4 border-b border-ink/12 py-5 transition-colors sm:grid-cols-[7rem_1fr] ${
                isNow ? 'border-l-2 border-l-terracotta bg-veil/60 pl-3 sm:pl-4' : ''
              }`}
            >
              <div className="min-w-0">
                {/* `data-schedule-*`: the Maker's canvas lays a moment's new name, time
                    and place here as they are typed (`applySchedulePreview`). */}
                <p data-schedule-time="" className="font-mono text-[0.7rem] uppercase leading-relaxed tracking-[0.14em] text-gild">
                  {/* Viewer-local only after mount (now != null) so SSR (server tz) and the first client render agree —
                      no hydration flip. A Time-TBA chapter says so, never a guessed midnight. */}
                  {timeLabelOf(b)}
                </p>
                {yourTimeOf(b) ? (
                  <p data-your-time-line="" className="mt-1 text-xs leading-snug text-ink/70">
                    {yourTimeOf(b)}
                  </p>
                ) : null}
                {isNow ? (
                  <span className="mt-1.5 inline-flex items-center gap-1.5 font-mono text-[0.6rem] uppercase tracking-[0.18em] text-terracotta">
                    <span className="sn-live-dot inline-block h-1 w-1 rounded-full bg-terracotta" />
                    Happening now
                  </span>
                ) : isNext ? (
                  <span className="mt-1.5 inline-block font-mono text-[0.6rem] uppercase tracking-[0.18em] text-ink/70">
                    Up next
                  </span>
                ) : null}
              </div>
              <div className="min-w-0">
                {kicker ? (
                  <p className="font-mono text-[0.66rem] uppercase tracking-[0.28em] text-ink/70">
                    {kicker}
                  </p>
                ) : null}
                <p
                  data-schedule-label=""
                  className={`${kicker ? 'mt-1 ' : ''}font-pahina ${b.chapter_heading ? 'text-2xl' : 'text-xl'} font-light leading-snug text-ink`}
                >
                  {b.label}
                </p>
                {place ? (
                  <p className="mt-1.5 inline-flex items-center gap-1.5 text-sm text-ink/65">
                    <MapPin aria-hidden className="h-3.5 w-3.5 text-gild" strokeWidth={1.5} />
                    <span data-schedule-location="">{place}</span>
                  </p>
                ) : null}
                {b.notes ? (
                  <p className="mt-2.5 whitespace-pre-wrap border-l border-ink/12 pl-3 text-xs leading-relaxed text-ink/70">
                    {b.notes}
                  </p>
                ) : null}
              </div>
            </li>
          );
        })}
      </ol>
      {compact && ordered.length > COMPACT_MOMENTS ? (
        <button
          type="button"
          onClick={() => setShowAll((v) => !v)}
          aria-expanded={showAll}
          className="flex min-h-[44px] w-full items-center justify-between border-t border-ink/12 pt-3 text-sm text-mulberry hover:text-mulberry-600"
        >
          <span>{showAll ? 'Fewer moments' : `All ${ordered.length} moments`}</span>
          <span aria-hidden>{showAll ? '↑' : '→'}</span>
        </button>
      ) : null}
        </>
      )}
    </section>
  );
}

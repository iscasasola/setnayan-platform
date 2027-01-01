'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { dayMomentOf, dayNowNext, venueInstant } from '@/lib/day-moment';
import { formatBlockTimeRange, type ScheduleBlockRow } from '@/lib/schedule';
import { withoutBackstage } from '@/lib/chapter-section';
import { useAskForTheStart, useTheDay } from '@/lib/the-day-answer';

/**
 * ⏱ NOW · NEXT — the last thing on Live's first screen, straight under My seat · Directions · E-Gifts (the day
 * template, owner-approved 8 Dec 2026; PR #8894 PLAN §2, board 2 "The first screen" and board 4 "Live through the
 * day"). One block, read off the one event clock and the program by the ONE reader (`dayNowNext`, lib/day-moment.ts) —
 * the program further down the page tags the same moment, so the two never disagree.
 *
 *   before   "Starts in 1 h 48 min" · the first moment · its time and place · Then <the one after>
 *   during   "Happening now" · the moment · where, since when · Up next <moment> <time>
 *   between  "Up next · in 18 min" · the moment · its time and place
 *   after    "Thank you for coming" · See today's photos (only when there is a page of them)
 *
 * No program with a time → nothing at all (empty means absent). The server hands it the instant it rendered at
 * (`renderedAtMs`), so the first paint on the phone is the server's own words; then it re-reads every 30 s while open.
 */
export function DayNowNext({
  blocks: givenBlocks,
  eventTz,
  nowTrigger,
  renderedAtMs,
  closesMs,
  thanks,
  photosHref,
}: {
  /** The public program (the page's one read). */
  blocks: readonly ScheduleBlockRow[];
  eventTz: string;
  nowTrigger: boolean;
  /** The server's instant, so the first client render matches the server's. */
  renderedAtMs: number;
  /** When The Day closes — a row after it is never "next" (`dayNowNext`). */
  closesMs?: number | null;
  /** "Thank you for coming" — "Thank you for being here" on a solemn day. */
  thanks: string;
  /** Memories, when this guest's bar has it; null: no link. */
  photosHref: string | null;
}) {
  const [nowMs, setNowMs] = useState(renderedAtMs);
  useEffect(() => {
    setNowMs(Date.now());
    const id = setInterval(() => setNowMs(Date.now()), 30_000);
    return () => clearInterval(id);
  }, []);
  const day = useTheDay(givenBlocks, nowTrigger);
  const blocks = withoutBackstage(day.blocks);
  const nn = dayNowNext({ blocks, eventTz, nowMs, nowTrigger, closesMs });
  const first = nn.ordered.find((b) => b.time_tba !== true);
  const firstPlannedMs = first ? venueInstant(first.start_at, eventTz) : null;
  useAskForTheStart({ eventId: givenBlocks[0]?.event_id ?? null, follow: nowTrigger, firstPlannedMs, closesMs, blocks: day.blocks, tell: day.tell });
  const moment = dayMomentOf(nn);
  if (moment === 'none') return null;
  const current = nn.currentIndex >= 0 ? nn.ordered[nn.currentIndex] : null;
  const next = nn.upNextIndex >= 0 ? nn.ordered[nn.upNextIndex] : null;
  const timeOf = (b: ScheduleBlockRow) => formatBlockTimeRange(b.start_at, null);
  /* 🕰 "SINCE" IS WHEN IT TRULY BEGAN (guest walk, 30 Dec 2026): once the hosts run the day, a part started at 4:10 for
     5:00 read "since 5:00 PM" — a time still to come. Their Start is a real instant, said on the venue's clock. */
  const sinceOf = (b: ScheduleBlockRow) => (nn.triggered && b.actual_start_at ? venueTimeOf(b.actual_start_at, eventTz) : null) ?? timeOf(b);
  const placeOf = (b: ScheduleBlockRow) => (b.location?.trim() ? b.location.trim() : null);
  const minutesTo = (b: ScheduleBlockRow) => Math.max(1, Math.round((venueInstant(b.start_at, eventTz) - nowMs) / 60_000));

  if (moment === 'after') {
    return (
      <section aria-label="The day" data-day-now-next="after" className="space-y-3">
        <p className="font-pahina text-sn-3xl font-medium leading-tight text-ink">{thanks}</p>
        {photosHref ? (
          <Link href={photosHref} className="inline-flex min-h-[44px] items-center text-sn-lg font-semibold text-ink underline underline-offset-4">
            See today&rsquo;s photos
          </Link>
        ) : null}
      </section>
    );
  }

  const lead = moment === 'during' ? current : next;
  if (!lead) return null;
  const after = moment === 'during' ? next : moment === 'before' ? nn.ordered.slice(nn.upNextIndex + 1).find((b) => b.time_tba !== true) ?? null : null;
  /* 🕰 The day runs later than planned: the next part's time has passed and it was not started. No "in 1 min" then. */
  const late = nn.triggered && venueInstant(lead.start_at, eventTz) <= nowMs;
  const eyebrow =
    moment === 'during' ? 'Happening now' : moment === 'before' ? `Starts in ${waitWords(minutesTo(lead))}` : late ? 'Up next' : `Up next · in ${waitWords(minutesTo(lead))}`;
  const line =
    moment === 'during'
      ? [placeOf(lead), `since ${sinceOf(lead)}`].filter(Boolean).join(' · ')
      : [timeOf(lead), placeOf(lead)].filter(Boolean).join(' · ');

  return (
    <section aria-label={moment === 'during' ? 'Happening now' : 'Up next'} data-day-now-next={moment} className="space-y-1">
      <p className="inline-flex items-center gap-2 text-sn-lg font-semibold text-ink">
        {moment === 'during' ? <span aria-hidden className="sn-live-dot inline-block h-2 w-2 rounded-full bg-terracotta" /> : null}
        {eyebrow}
      </p>
      <p className="font-pahina text-sn-title font-medium leading-tight text-ink">{lead.label}</p>
      {line ? <p className="text-sn-lg text-ink">{line}</p> : null}
      {after ? (
        <p className="mt-3 flex items-baseline justify-between gap-3 border-t border-ink/15 pt-3 text-sn-lg">
          <span className="min-w-0">
            <span className="text-ink/70">{moment === 'during' ? 'Up next' : 'Then'} </span>
            <b className="font-semibold text-ink">{after.label}</b>
          </span>
          <span className="shrink-0 font-semibold text-ink">{timeOf(after)}</span>
        </p>
      ) : null}
    </section>
  );
}

/** "4:10 PM" — a real instant on the venue's clock; null when it cannot be read. A plain space always: browsers and the
 *  server disagree on the one before "PM", and the first paint must match. */
export function venueTimeOf(iso: string, eventTz: string): string | null {
  const at = new Date(iso);
  if (Number.isNaN(at.getTime())) return null;
  return at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone: eventTz }).replace(/\s/g, ' ');
}

/** "18 min", "1 h 48 min", "2 h". */
export function waitWords(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  /* 📅 A day or more away (a multi-day event's next day; #8907 review 2 saw "1552 h"): days and hours, no minutes. */
  if (minutes >= 24 * 60) {
    const d = Math.floor(minutes / (24 * 60));
    const hours = Math.floor((minutes % (24 * 60)) / 60);
    const days = `${d} ${d === 1 ? 'day' : 'days'}`;
    return hours === 0 ? days : `${days} ${hours} h`;
  }
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

'use client';

import { eventDateWords, knownEventDay } from '@/lib/event-date-words';
import { PapicStayForm } from './_components/papic-stay-form';
import { useState } from 'react';
import { CalendarRange, Info } from 'lucide-react';
import { setPapicWindow } from './actions';
import { SubmitButton } from '@/app/_components/submit-button';
import type { PapicCardSeat } from '@/lib/papic-home-href';
import {
  isTravelEventType,
  manilaDate,
  inclusiveDays,
  resolvePapicWindow,
  formatCaptureCloseLabel,
  captureCloseEndDate,
  PAPIC_CAPTURE_GRACE_HOURS,
  PAPIC_CAPTURE_MONTHS_BEFORE,
  earliestCaptureDate,
  papicLastDay,
} from '@/lib/papic-window';

/**
 * Papic CAPTURE WINDOW picker (owner 2026-06-26). The couple picks a start
 * (day + time) and an end DAY; the end TIME is auto-set (end-of-day). The chosen
 * span sets how long every camera can shoot (seat validity) — it does NOT set
 * the price: Papic is FLAT per camera (2026-07-22 naming lock), no per-day math.
 * Event-type rules (mirrored from lib/papic-window.ts):
 *   • travel  — free range: day 1 → end date of the trip.
 *   • else    — anchored to the event date: covers the day, extend BEFORE it
 *               (capture the prep), never past it. The end DAY is pinned.
 *
 * ⏰ AND THE COPY NAMES THE CLOSING INSTANT, NOT A DAY. Capture runs twelve
 * hours past the last day (owner 2026-09-22), so this used to say "cameras run
 * to the end of that day" while the gate kept shooting until noon the next
 * morning. The close label is formatted from `preview.window.endIso` — the very
 * string the gate compares against — so the sentence cannot drift from the
 * rule; a second "+ 12 hours" computed for the screen is how a page ends up
 * promising a shutter that is already shut.
 *
 * Pure client preview via resolvePapicWindow (no server-only imports); the
 * server action re-validates with the same resolver before saving.
 */
export default function PapicWindowPicker({
  eventId,
  eventType,
  eventDate,
  eventDatePrecision,
  eventEndDate,
  windowStart,
  windowEnd,
  windowIsSet,
  days,
  summary,
  returnTo = null,
}: {
  /** 🖼 The Papic card's seat ('memories' since 2026-11-08) when drawn inside it — the save lands back there (`return_to`). */
  returnTo?: PapicCardSeat | null;
  eventId: string;
  eventType: string | null;
  eventDate: string | null;
  /** `events.event_date_precision` — with only a month or a year the end is said as that, never as a day. */
  eventDatePrecision: string | null;
  /** `events.event_end_date` — the last day of a celebration over several days. */
  eventEndDate: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  windowIsSet: boolean;
  days: number;
  summary: string;
}) {
  const travel = isTravelEventType(eventType);
  const anchor = manilaDate(eventDate); // pinned end for non-travel
  // Only a month or a year picked: said as such, and no closing day or day count from it.
  const dayKnown = travel || knownEventDay(anchor, eventDatePrecision) !== null;
  const lastDay = papicLastDay({ eventDate, eventDatePrecision, eventEndDate });
  const eventDayWords = dayKnown ? lastDay : eventDateWords(anchor, eventDatePrecision) || null;

  // Seed from the saved window, else from the AUTOMATIC one (owner 2026-10-13):
  // 6 months before the day, from midnight — `resolveStoredWindow`'s default,
  // the window the cameras already keep. Seeding the event day itself made the
  // sheet read "1 day of capture" for a couple whose cameras were open for six
  // months (tester 2026-10-13, shots 01/05/12).
  const seedStartDate = windowStart ? windowStart.slice(0, 10) : anchor ? earliestCaptureDate(anchor) : '';
  const seedStartTime = windowStart ? windowStart.slice(11, 16) : '00:00';
  // ⚠ RECOVER THE CHOSEN DAY — a stored close instant sits on the MORNING
  // AFTER it, so `windowEnd.slice(0, 10)` seeded a travel picker one day late
  // and quietly extended the trip every time somebody re-opened the sheet.
  const seedEndDate = windowEnd
    ? captureCloseEndDate(windowEnd) ?? anchor ?? ''
    : anchor ?? '';

  const [startDate, setStartDate] = useState(seedStartDate);
  const [startTime, setStartTime] = useState(seedStartTime || '00:00');
  const [endDate, setEndDate] = useState(seedEndDate);

  // For non-travel the end is always the event day, regardless of the field.
  const effectiveEnd = travel ? endDate : lastDay ?? endDate;

  const preview = resolvePapicWindow({
    eventType,
    eventDate,
    eventDatePrecision,
    eventEndDate,
    startDate,
    startTime,
    endDate: effectiveEnd,
  });
  const previewDays = preview.ok
    ? preview.window.days
    : inclusiveDays(startDate, effectiveEnd);
  // When the cameras actually stop, straight off the resolved window.
  const closeLabel = preview.ok && dayKnown
    ? formatCaptureCloseLabel(preview.window.endIso)
    : null;

  const errorText = !preview.ok
    ? preview.error === 'start_after_end'
      ? 'The end date is before the start date.'
      : preview.error === 'end_after_event_date'
        ? `Capture has to cover your event day — start on or before ${(dayKnown ? anchor : eventDayWords) ?? 'the event date'}.`
        : preview.error === 'missing_event_date'
          ? 'Set your event date first, then choose a window.'
          : // A start earlier than the cap. The generic fallback used to say
            // "Pick a start date." to someone who HAD picked one — a refusal
            // that blames the person for the wrong thing.
            preview.error === 'start_too_early'
            ? `You can start up to ${PAPIC_CAPTURE_MONTHS_BEFORE} months before your event — pick a later start date.`
            : 'Pick a start date.'
    : null;

  return (
    <div className="border-t border-ink/10 py-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="flex items-center gap-2 text-sm font-semibold text-ink">
            <CalendarRange
              aria-hidden
              className="h-4 w-4 text-terracotta"
              strokeWidth={1.75}
            />
            When your cameras shoot
          </p>
          <p className="max-w-prose text-xs text-ink/70">
            {travel
              ? `Day 1 to the last day of your trip, plus ${PAPIC_CAPTURE_GRACE_HOURS} hours after it. The window sets how long every camera can shoot.`
              : `When your cameras open and close. Start earlier to capture the prep — the last day is your event day, and they keep shooting for ${PAPIC_CAPTURE_GRACE_HOURS} hours after it.`}
          </p>
        </div>
        {windowIsSet ? (
          <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-success-100 px-2.5 py-1 text-[12px] uppercase tracking-[0.15em] text-success-900">
            {summary || `${days} day${days === 1 ? '' : 's'}`}
          </span>
        ) : null}
      </div>

      <PapicStayForm door="setPapicWindow" action={setPapicWindow} className="mt-4 space-y-3">
        <input type="hidden" name="event_id" value={eventId} />
        {returnTo ? <input type="hidden" name="return_to" value={returnTo} /> : null}
        {!travel ? (
          <input type="hidden" name="end_date" value={anchor ?? ''} readOnly />
        ) : null}

        <div className="grid gap-3 sm:grid-cols-2">
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink/70">Start day</span>
            <input
              type="date"
              name="start_date"
              value={startDate}
              max={travel ? undefined : anchor ?? undefined}
              onChange={(e) => setStartDate(e.target.value)}
              className="rounded-md border border-ink/15 bg-cream px-3 py-2 text-sm text-ink"
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink/70">Start time</span>
            <input
              type="time"
              name="start_time"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
              className="rounded-md border border-ink/15 bg-cream px-3 py-2 text-sm text-ink"
            />
          </label>
        </div>

        {travel ? (
          <label className="flex flex-col gap-1">
            <span className="text-xs font-medium text-ink/70">End day</span>
            <input
              type="date"
              name="end_date"
              value={endDate}
              min={startDate || undefined}
              onChange={(e) => setEndDate(e.target.value)}
              className="rounded-md border border-ink/15 bg-cream px-3 py-2 text-sm text-ink"
            />
            <span className="text-[12px] text-ink/70">
              {closeLabel
                ? `Cameras run to the end of this day, then ${PAPIC_CAPTURE_GRACE_HOURS} hours more — they close ${closeLabel}.`
                : `Cameras run to the end of this day, then ${PAPIC_CAPTURE_GRACE_HOURS} hours more.`}
            </span>
          </label>
        ) : (
          <p className="flex items-center gap-1.5 text-xs text-ink/70">
            <Info aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
            Ends on your event day{eventDayWords ? ` (${eventDayWords})` : ''} — and the
            cameras keep shooting for {PAPIC_CAPTURE_GRACE_HOURS} hours after it
            {closeLabel ? `, closing ${closeLabel}` : ''}.
          </p>
        )}

        {errorText ? (
          <p className="text-xs text-amber-700 dark:text-[rgb(var(--color-warn))]">{errorText}</p>
        ) : !dayKnown ? null : (
          <p className="text-xs text-ink/70">
            {previewDays} day{previewDays === 1 ? '' : 's'} of capture
            {closeLabel ? ` — cameras close ${closeLabel}` : ''}.
          </p>
        )}

        <SubmitButton
          pendingLabel="Saving…"
          disabled={!preview.ok}
          className="inline-flex items-center justify-center gap-2 rounded-md border border-ink/15 bg-cream px-3 py-1.5 text-xs font-medium text-ink/70 hover:bg-ink/5 hover:text-ink disabled:opacity-50"
        >
          Save dates
        </SubmitButton>
      </PapicStayForm>
    </div>
  );
}

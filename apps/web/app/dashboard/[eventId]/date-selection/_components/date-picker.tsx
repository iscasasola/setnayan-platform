'use client';

/**
 * Phase 0 Date Selection — calendar picker (client component).
 *
 * Wraps a native HTML date input with calm brand styling + a Preview step
 * that swaps the calendar for this file's own inline reasons preview once a
 * date is chosen (computeAuspiciousReasons, below). The host can refine the
 * date or proceed to lock.
 *
 * Per CLAUDE.md 2026-05-22 Phase 0 lock — direct-pick path (the "I have a
 * date in mind" entry). The 4-question guided flow is a separate component.
 *
 * Brand voice: terracotta accent, calm transitions, no error-shouting if
 * the host picks a past date (the server action's defense-in-depth check
 * surfaces the rare case where someone bypasses the `min` attribute).
 */

import { eventDateMinFor } from '@/lib/event-date-floor';
import { manilaDayKey } from '@/lib/manila-clock';
import { useState, useTransition } from 'react';
import { ArrowLeft, ArrowRight, CalendarDays, CheckCircle2 } from 'lucide-react';
import { lockEventDate } from '../actions';
import {
  computeAuspiciousReasons,
  formatAuspiciousDate,
  dayOfWeekLabel,
  type CeremonyType,
  type MeaningfulDate,
} from '@/lib/auspicious-date';
import { plainDateReasons, type DatePageVoice } from '@/lib/date-page-voice';
import { isChineseWedding } from '@/lib/chinese-wedding';
import { isNextControlFlow } from '@/lib/safe-form';
import { thrownWords } from '@/lib/thrown-words';

type Props = {
  /** Which words the event's type calls for (`lib/date-page-voice.ts`). */
  voice?: DatePageVoice;
  /** 💍 The founders' (is_internal) account — any date; everyone else from December 19, 2026 (lib/event-date-floor.ts). */
  dateExempt?: boolean;
  eventId: string;
  /** Host's ceremony type, drives ceremony-specific positive overlays. */
  ceremonyType: CeremonyType | null;
  /**
   * Host's secondary ceremony type — carries the church-primary + Chinese-
   * overlay (Tsinoy) case. With ceremonyType this drives the Chinese advisory
   * lines in the preview so it matches the locked view rendered by
   * date-selection/page.tsx, which computes the same reasons.
   */
  secondaryCeremonyType?: string | null;
  /** Meaningful dates flagged by host — surfaces personal resonance. */
  meaningfulDates: MeaningfulDate[];
  /** YYYY-MM-DD existing event_date when reopening the picker. */
  initialDate?: string | null;
  /** Optional "back" affordance label override. */
  backLabel?: string;
  /** Where the back button routes. */
  backHref: string;
};


export function DatePicker({
  eventId,
  voice = 'wedding',
  dateExempt = false,
  ceremonyType,
  secondaryCeremonyType = null,
  meaningfulDates,
  initialDate,
  backLabel = 'Back',
  backHref,
}: Props) {
  const [selected, setSelected] = useState<string>(initialDate ?? '');
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  // 🕗 Manila's today, read when the picker opens (couple walk, 22 Dec 2026). It was a module constant on the phone's
  // clock — on the server, frozen at the instance's first load in UTC, so the SSR'd `min` could be days old and a
  // Manila morning disagreed with it until 8 AM.
  const [todayISO] = useState(() => manilaDayKey());

  // Chinese tradition (primary OR Tsinoy church-primary overlay) — drives the
  // advisory lines in the preview so it matches the locked card.
  const chineseTradition = isChineseWedding({
    ceremony_type: ceremonyType,
    secondary_ceremony_type: secondaryCeremonyType,
  });

  // Parse selected for the preview pass; null when blank or invalid.
  let previewReasons: string[] = [];
  let prettyDate = '';
  let dow = '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(selected)) {
    const [y, m, d] = selected.split('-').map(Number);
    if (y && m && d) {
      const dateObj = new Date(y, m - 1, d);
      previewReasons =
        voice === 'wedding'
          ? computeAuspiciousReasons(dateObj, ceremonyType, meaningfulDates, chineseTradition)
          : voice === 'plain'
            ? plainDateReasons(selected, meaningfulDates, todayISO)
            : [];
      prettyDate = formatAuspiciousDate(selected);
      dow = dayOfWeekLabel(dateObj);
    }
  }

  const isInPast = (() => {
    if (!selected) return false;
    return selected < todayISO;
  })();

  function handleLock() {
    if (!selected || isInPast) return;
    const form = new FormData();
    form.set('event_id', eventId);
    form.set('event_date', selected);
    form.set('precision', 'day');
    setError(null);
    startTransition(async () => {
      try {
        const res = await lockEventDate(form);
        // 💍 A refusal comes back in words (lib/event-date-floor.ts) — said here, beside the date.
        if (res && res.ok === false) {
          setError(res.error);
          return;
        }
      } catch (e) {
        const message = thrownWords(e, 'Something went wrong — please try again');
        // NEXT_REDIRECT errors are thrown by the server action's redirect()
        // call and ARE the success path; the navigation will fire as the
        // transition resolves. Don't surface them as a banner.
        if (isNextControlFlow(e)) {
          return;
        }
        setError(message);
      }
    });
  }

  return (
    <div className="space-y-6">
      <a
        href={backHref}
        className="inline-flex items-center gap-1.5 text-sm text-ink/70 hover:text-ink"
      >
        <ArrowLeft aria-hidden className="h-4 w-4" strokeWidth={1.75} />
        {backLabel}
      </a>

      <div className="space-y-2">
        <h1 className="text-[22px] leading-tight text-ink sm:text-[22px] font-semibold">
          What date are you thinking of?
        </h1>
        <p className="text-base text-ink/70">
          {voice === 'wedding'
            ? 'You can change your mind — we’ll show you what makes the date you pick beautiful.'
            : 'You can change it later.'}
        </p>
      </div>

      <div className="py-2">
        <label
          htmlFor="phase0-date"
          className="flex items-center gap-2 text-xs uppercase tracking-[0.06em] text-ink/70"
        >
          <CalendarDays aria-hidden className="h-3.5 w-3.5" strokeWidth={1.75} />
          {voice === 'wedding' ? 'Wedding date' : 'Date'}
        </label>
        <input
          id="phase0-date"
          type="date"
          value={selected}
          min={eventDateMinFor(todayISO, dateExempt)}
          onChange={(e) => {
            setError(null);
            setSelected(e.target.value);
          }}
          className="mt-2 w-full max-w-sm rounded-lg border border-ink/20 bg-raised px-4 py-3 text-lg text-ink shadow-sm focus:border-terracotta focus:outline-none focus:ring-2 focus:ring-terracotta/30"
          aria-describedby="phase0-date-hint"
        />
        <p id="phase0-date-hint" className="mt-2 text-xs text-ink/70">
          {voice === 'wedding' ? 'Today or later. You can refine after seeing what makes this date special.' : 'Today or later.'}
        </p>
      </div>

      {selected && /^\d{4}-\d{2}-\d{2}$/.test(selected) && !isInPast ? (
        <article
          className="py-2"
          aria-labelledby="picker-auspicious-headline"
        >
          <p className="text-xs uppercase tracking-[0.06em] text-terracotta">
            {voice === 'wedding' ? 'Why this date works' : 'Your date'}
          </p>
          <h2
            id="picker-auspicious-headline"
            className="mt-1 text-[20px] leading-tight text-ink sm:text-[22px] font-semibold"
          >
            {prettyDate}
          </h2>
          {voice === 'wedding' ? <p className="text-sm text-ink/70">{`${dow} · a beautiful day to be wed`}</p> : null}

          {previewReasons.length > 0 ? (
            <ul className="mt-5 space-y-2.5">
              {previewReasons.map((r, i) => (
                <li
                  key={i}
                  className="flex items-start gap-3 text-[15px] leading-relaxed text-ink/80"
                >
                  <span
                    aria-hidden
                    className="mt-1.5 inline-block h-1.5 w-1.5 flex-shrink-0 rounded-full bg-terracotta/70"
                  />
                  <span>{r}</span>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      ) : null}

      {isInPast ? (
        <p className="text-sm text-ink/65">
          {voice === 'wedding' ? 'Pick today or a future day — wedding dates live ahead of us.' : 'Pick today or a later day.'}
        </p>
      ) : null}

      {error ? (
        <div
          role="alert"
          className="rounded-md bg-danger-50 px-4 py-3 text-sm text-danger-800 ring-1 ring-inset ring-danger-200"
        >
          {error}
        </div>
      ) : null}

      <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:justify-between">
        <a
          href={backHref}
          className="ab ab-neutral inline-flex min-h-11 items-center justify-center gap-1.5"
        >
          Pick another path
        </a>
        <button
          type="button"
          onClick={handleLock}
          disabled={!selected || isInPast || pending}
          className="ab ab-brand ab-main inline-flex min-h-11 items-center justify-center gap-1.5 disabled:cursor-not-allowed disabled:opacity-50"
        >
          {pending ? (
            <>
              
              Locking the date...
            </>
          ) : (
            <>
              <CheckCircle2 aria-hidden className="h-4 w-4" strokeWidth={1.75} />
              {voice === 'solemn' ? 'Lock this date' : 'Lock this date and start planning'}
              <ArrowRight aria-hidden className="h-4 w-4" strokeWidth={1.75} />
            </>
          )}
        </button>
      </div>
    </div>
  );
}

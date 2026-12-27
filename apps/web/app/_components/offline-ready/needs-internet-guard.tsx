'use client';

import './needs-internet.css';

import { useEffect } from 'react';

import { useToast } from '@/app/_components/toast/toast-provider';
import { photosAddedLater, startNeedsInternetGuard, type EventDaysSpan } from '@/lib/needs-internet';
import { savedCopyOnScreen } from '@/lib/offline-copies';
import { aPressMayGo, ourServerAnswers, watchSilence } from '@/lib/signal-back';

/**
 * 📶 R15 — NEEDS INTERNET, ON THIS PAGE. Mounted once on the guest Event Hub (`app/[slug]/layout.tsx`) and on the
 * couple's pages that open with no signal (Home, Schedule, the Check-in desk — the saved copy's shapes), so the Maker's
 * doors grey there too. Draws nothing: it runs the one mechanism (`startNeedsInternetGuard`, `lib/needs-internet.ts`)
 * after the page has hydrated, and its quiet line is the house toast. Not in the dashboard's layout on purpose — the
 * Maker's own first load stays exactly as it is (`scripts/check-maker-js-budget.mjs`).
 *
 * `eventId` — the event whose waiting shots the camera's door counts. `photosDays` — the event's day(s), handed down only
 * while its hosts allow adding photos from the phone (`photosAddedLater`).
 */
export function NeedsInternetGuard({ eventId = null, photosDays = null }: { eventId?: string | null; photosDays?: EventDaysSpan | null }) {
  const toast = useToast();
  const first = photosDays?.first;
  const last = photosDays?.last;
  useEffect(
    () =>
      startNeedsInternetGuard(document, window, (words) => toast.info(words), {
        watch: watchSilence,
        answeredJustNow: aPressMayGo,
        answers: ourServerAnswers,
        onCopy: () => savedCopyOnScreen() !== null,
        addLater: () => photosAddedLater(first && last ? { first, last } : null, new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' })),
        // The file the page's own sender opens at once (`PapicSender`), so it is on the phone with no signal too.
        waiting: async () => (eventId ? (await (await import('@/lib/papic-upload/waiting')).shotsWaitingHere(eventId)).length : 0),
      }),
    [toast, eventId, first, last],
  );
  return null;
}

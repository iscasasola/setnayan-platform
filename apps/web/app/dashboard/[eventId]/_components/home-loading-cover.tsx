'use client';

import { type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { Screen } from '@/components/skeletons';
import { useEventCoverWords } from './event-cover-words';
import { HomeCoverBand } from './home-cover-band';

/**
 * home-loading-cover.tsx — ⚡ OPENING AN EVENT SHOWS ITS NAME AT ONCE (owner 2026-10-16:
 * "Opening my events takes so long").
 *
 * Measured on a production build with the owner's rows replayed (375 px, 4× CPU, Fast 4G): a tap
 * on an event card changed the URL at ~240 ms and drew the loading skeleton — then the branded
 * veil covered the page, and the event's name first appeared ~1.1 s after the tap, when the whole
 * Home had been read and sent. The event LAYOUT (prefetched with the card, so already on the phone)
 * has read the event row; it now hands the cover's words down (`HomeCoverWordsProvider`), and the
 * Home's loading screen draws the real cover band — the couple's names and the date line — at the
 * tap, with the skeleton below it. The veil does not cover a page that is already showing its
 * own words.
 *
 * 🔒 HONEST: the words are this request's own read of the event (the layout's), the same function
 * the Home uses (`lib/home-cover-words.ts`) — never a remembered or guessed value. Only the Home's
 * own path draws it; every other route that inherits this loading screen keeps its skeleton.
 * 🔒 app/dashboard/[eventId]/opening-an-event-shows-its-name-at-once.test.ts
 */
// The context lives in its own module (`event-cover-words.tsx`) so a moment can read it without importing this screen.
export { HomeCoverWordsProvider, useEventCoverWords } from './event-cover-words';

/**
 * The Home's loading screen: its real cover band on the Home's own path, else the plain skeleton. `homeHead` is drawn
 * under the band on the Home's own path only (Today's "Needs you today" head: a child route that inherits this file
 * has no such head, so it never sees it).
 */
export function HomeLoadingScreen({
  label,
  hero,
  homeHead,
  children,
}: {
  label: string;
  hero: ReactNode;
  homeHead?: ReactNode;
  children: ReactNode;
}) {
  const cover = useEventCoverWords();
  const path = usePathname();
  const onHome = Boolean(cover) && path === `/dashboard/${cover!.eventId}`;
  if (!onHome)
    return (
      <Screen label={label}>
        {hero}
        {children}
      </Screen>
    );
  return (
    <section aria-busy="true" aria-live="polite" data-home-loading-cover="">
      <span className="sr-only">{label}…</span>
      {/* Today's own column and look (`home-first-screen.tsx`): the band's and the list's styles are scoped to
          `[data-home-first-screen]`. A <div>, never Today's <section>: the rehearsal waits on that section as "Today
          has landed". */}
      <div data-home-first-screen="" className="mx-auto flex w-full max-w-3xl flex-col gap-3">
        <HomeCoverBand cover={cover!.words} ghost />
        <div className="flex w-full flex-col" data-home-loading-list="">
          {homeHead}
          {children}
        </div>
      </div>
    </section>
  );
}

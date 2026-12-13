/**
 * Skeleton shell rendered while `apps/web/app/dashboard/[eventId]/page.tsx`
 * (event home) and any child route without its own loading.tsx are still
 * waiting on the server.
 *
 * Owner directive 2026-05-30 — "why does loading take so much time when
 * someone logs in, unlike Facebook?" The event's shell shows within
 * ~100-200 ms of the tap (Next.js's Suspense boundary uses this file as the
 * fallback while `page.tsx` reads); total time-to-data is unchanged, but the
 * wait feels structured instead of blank.
 *
 * 👻 SHAPE: TODAY AS IT SHIPS (Phase 8 · Host 3, board
 * `build-sessions/phase8-layouts-2026-12-08/layout-home-dashboard.html`, "Event Today · Loading": "CHANGED (look): the
 * cover band and list rows. Today it draws tiles and boards the page no longer has." Board note: "The real cover band,
 * then grey list rows. No tiles, no boards.") Today has been the name strip and ONE list since 1 Dec 2026
 * (`home-first-screen.tsx`), so this draws exactly that:
 *   · on Today's own path, the REAL cover band (the couple's names and date line, from the layout's read,
 *     `home-loading-cover.tsx`), then "Needs you today" and grey rows on the list's own row shape;
 *   · on any child route that inherits this file, a grey title and the same grey rows: no Today words.
 * The briefing strip, the four stat tiles, the journey rail, the decisions board and the "around your event" tiles
 * are gone: the page stopped drawing them.
 * 🔒 app/dashboard/[eventId]/today-waits-on-its-own-ghost.test.ts
 */
import { Sk } from '@/components/skeletons';
import { HomeLoadingScreen } from './_components/home-loading-cover';
import { LastSeenFallback } from '@/app/_components/last-seen/last-seen-fallback';

/** The list's grey rows: the ring, then the title and its line, on `event-today-list.tsx`'s row frame. */
function TodayRowsGhost() {
  return (
    <ul className="m-0 flex flex-col p-0" aria-hidden data-today-ghost-rows="">
      {[0, 1, 2, 3].map((i) => (
        <li key={i} className="flex min-h-16 list-none items-center gap-3 border-b border-[color:var(--sn-line)] py-2.5">
          <Sk className="h-9 w-9 shrink-0 rounded-full" />
          <span className="grid min-w-0 flex-1 gap-1.5">
            <Sk className="h-4 w-48 max-w-full rounded" />
            <Sk className="h-3 w-32 rounded" />
          </span>
        </li>
      ))}
    </ul>
  );
}

export default function EventSectionLoading() {
  // 💾 Home's last-seen page (owner 2026-10-02). This file is ALSO the loading
  // screen of every child route without its own — the store keys each kept page
  // by its exact path, so those routes never see Home's data; they get the
  // skeleton, as before.
  return (
    <LastSeenFallback page="home">
      <HomeLoadingScreen
        label="Loading your event"
        hero={
          <div className="space-y-2">
            <Sk className="h-10 w-64 max-w-full rounded-md" />
            <Sk className="h-4 w-48 rounded" />
          </div>
        }
        homeHead={
          /* Today's head, in its own classes (`home-todo-list.tsx`); its count is not known yet, so none is drawn. */
          <p className="hc-k2 et-pin mt-3.5 min-h-11" data-today-ghost-head="">
            <span className="hc-k2-name">Needs you today</span>
          </p>
        }
      >
        <TodayRowsGhost />
      </HomeLoadingScreen>
    </LastSeenFallback>
  );
}

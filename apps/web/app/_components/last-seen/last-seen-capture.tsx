'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import type { LastSeenPage } from '@/lib/last-seen/store';
import { useLastSeenScope } from './last-seen-scope';
import { lastSeenPath, takeLastSeenShown } from './last-seen-mark';

/**
 * 💾 LAST-SEEN DATA — the keeping half (owner 2026-10-02, DECISION_LOG
 * "LAST-SEEN DATA SHOWS INSTANTLY, THEN REFRESHES — FOR A HOST'S MAIN PAGES
 * (NEVER MONEY)").
 *
 * Wraps the fresh render of one of the five host pages (Home · Guests ·
 * Suppliers · Schedule · Event Details). Once the page has settled and the
 * phone is idle — and again whenever its content changes — it keeps a cleaned
 * copy of what is on screen (`lib/last-seen/snapshot-dom.ts`: no money, no
 * links, no hidden fields) for the next visit's loading screen.
 *
 * `fresh={false}` when the page's own read was refused or failed (the
 * honest-read "—" state): a failed read is NEVER kept as last-seen, so the
 * next visit shows the last GOOD page, still marked "Updating…".
 *
 * ⛔ Mount only on those five pages, and only around a branch that shows no
 * budget part: `last-seen.test.ts` holds the allowlist of files that may
 * import this, and budget / payments / orders / checkout are not on it.
 *
 * The wrapper is `display: contents`, so it adds no box to the layout.
 */
export function LastSeenCapture({
  page,
  fresh = true,
  keepHtml = true,
  showMark = true,
  children,
}: {
  page: LastSeenPage;
  fresh?: boolean;
  /**
   * 📋 false when the page keeps its DATA itself (the Guest list, 2026-10-16: `GuestsScreen` keeps the rows
   * it draws, and its loading screen draws them LIVE). This wrapper then only says "Updated just now" —
   * one copy per page, never a picture of the list beside the list.
   */
  keepHtml?: boolean;
  /**
   * false when the page says "Updated just now" itself, in its own flow (the Guest list's copy line,
   * `guests/_components/guest-copy-mark.tsx`) — this wrapper then neither draws its floating pill nor takes
   * the loading screen's note (the page takes it).
   */
  showMark?: boolean;
  children: ReactNode;
}) {
  const scope = useLastSeenScope();
  const ref = useRef<HTMLDivElement>(null);
  /* 🤫 NO "UPDATED JUST NOW" PILL (controller, 10 Dec 2026, from the owner's walk standard: "only what a person needs";
     the walk kit found the floating pill sitting over the page's own heading — "Suppliers" lost its last letters, and
     Today's date line was covered — pinned under the top bar, no scroll frees them). The fresh page replacing the old
     copy IS the news; nothing to act on, so nothing to say. The pill stays on the loading screen's stand-in copy only
     (`last-seen-fallback.tsx`), where it says what is on screen. The note is still taken here, so it never leaks.
     🔒 app/_components/last-seen/the-last-seen-mark-never-covers-a-heading.test.ts */
  useEffect(() => {
    // 💧 This page is UP: an effect runs only after React has committed the boundary it is in. A piece drawn into this
    // page from outside it (`offline-ready/schedule-saved-slot.tsx`) waits for this mark.
    ref.current?.setAttribute('data-page-up', '');
    if (showMark) takeLastSeenShown(page);
  }, [page, showMark]);

  useEffect(() => {
    const root = ref.current;
    if (!scope || !fresh || !keepHtml || !root) return;
    let timer = 0;
    let alive = true;
    const take = () => {
      // An idle callback can land after the person has already moved on; by
      // then the address is the NEXT page's, so this page must not be saved.
      if (!alive) return;
      // Only the page as it opens from the menu, at its own address (see
      // LastSeenFallback) — the Schedule the Maker embeds is not "Schedule".
      const url = lastSeenPath(scope.eventId, page);
      if (window.location.search || window.location.pathname !== url) return;
      // Lazy: the cleaner and the store load after the page is up, on idle
      // (`lib/last-seen/client.ts`) — never in any page's first load.
      void import('@/lib/last-seen/client')
        .then(({ deviceStorage, saveLastSeen, snapshotFromRoot }) => {
          if (!alive || window.location.pathname !== url) return;
          const html = snapshotFromRoot(root);
          if (!html) return;
          saveLastSeen(deviceStorage(), { userId: scope.userId, eventId: scope.eventId, page, url, html });
        })
        .catch(() => {
          /* nothing kept this time; the next settle tries again */
        });
    };
    // Settled = 1.2 s with no change. A page that never stops changing (a
    // count-up, a ticking clock) is still kept, at most 10 s after it began.
    let since = 0;
    const soon = () => {
      const now = Date.now();
      if (!since) since = now;
      window.clearTimeout(timer);
      timer = window.setTimeout(
        () => {
          since = 0;
          const w = window as Window & { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number };
          if (w.requestIdleCallback) w.requestIdleCallback(take, { timeout: 3000 });
          else take();
        },
        Math.max(0, Math.min(1200, since + 10_000 - now)),
      );
    };
    soon();
    const watcher = new MutationObserver(soon);
    watcher.observe(root, { childList: true, subtree: true, characterData: true });
    return () => {
      alive = false;
      watcher.disconnect();
      window.clearTimeout(timer);
    };
  }, [scope, fresh, keepHtml, page]);

  return (
    <div ref={ref} data-last-seen-root={page} style={{ display: 'contents' }}>
      {children}
    </div>
  );
}

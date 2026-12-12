'use client';

import { usePathname } from 'next/navigation';
import { NoticeSlot } from '@/app/_components/notices/notices';

/**
 * 🔔 THE EVENT PAGES' TOP SLOT (one notice system, owner approved 14 Nov 2026). A page has exactly ONE top slot.
 *
 * Guests pins its own first row (`Guests · Seats · ☑ · ⓘ · ⚙`) FIXED under the bar from the first paint, and keeps
 * that row's height in the flow with a holder. A notice drawn here — above the page — sat UNDER that fixed row: its
 * question was hidden, "Yes · Not now" peeked out cut by the row's hairline, and the holder left an empty gap below
 * (owner's phone, 2 Dec 2026: "an orphan Yes · Not now under the toolbar"). So on Guests the layout's slot stands
 * down and Guests draws its own under its pinned row (`guests-screen.tsx`, `data-guests-notice-top`) — the supplier
 * Today's pattern (`vendor-notice-top.tsx`). Everywhere else the top notices draw here, as before.
 * 🔒 app/dashboard/[eventId]/guests/guests-notices-sit-under-the-pinned-row.test.ts
 *
 * TODAY TOO (owner's screenshot, 10 Dec 2026, a test event on its day): "Event day mode is active" drew HERE, above
 * Today's full-bleed event band — the band pulls itself up over the layout's top padding, so the notice sat outside
 * the page and its bottom edge was cut by the band. So on Today (`/dashboard/<id>` exactly) the layout's slot stands
 * down as well, and Today draws its own (`TodayNoticeTop`) directly under the band (`home-first-screen.tsx`,
 * `data-home-notice-top`) — or, after the day, under the Today lines (the summary has no band).
 * 🔒 app/dashboard/[eventId]/today-notices-sit-under-the-band.test.ts
 */
export function isEventTodayPath(path: string): boolean {
  return /^\/dashboard\/[^/]+\/?$/.test(path);
}

export function EventNoticeTop() {
  const path = usePathname() ?? '';
  if (/^\/dashboard\/[^/]+\/guests\/?$/.test(path)) return null;
  if (isEventTodayPath(path)) return null;
  return <NoticeSlot place="top" className="mb-4" />;
}

/**
 * Today's own top slot. It steps aside while ANOTHER event page's address is up — a panel opened over Today moves the
 * address to the panel's, and the layout's slot comes back there — so two top slots are never mounted at once.
 */
export function TodayNoticeTop({ className = '' }: { className?: string }) {
  const path = usePathname() ?? '';
  if (isDeeperEventPath(path)) return null;
  return <NoticeSlot place="top" className={className} />;
}

/** `/dashboard/<id>/<anything>`: an event page that is not Today. */
export function isDeeperEventPath(path: string): boolean {
  return /^\/dashboard\/[^/]+\/./.test(path);
}

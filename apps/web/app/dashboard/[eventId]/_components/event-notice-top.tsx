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
 */
export function EventNoticeTop() {
  const path = usePathname() ?? '';
  if (/^\/dashboard\/[^/]+\/guests\/?$/.test(path)) return null;
  return <NoticeSlot place="top" className="mb-4" />;
}

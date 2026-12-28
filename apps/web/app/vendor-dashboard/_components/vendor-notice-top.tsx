'use client';

import { usePathname } from 'next/navigation';
import { NoticeSlot } from '@/app/_components/notices/notices';

/**
 * 🔔 The supplier pages' ONE top slot (one notice system, owner approved 14 Nov 2026), under the header on every page.
 *
 * Today is one list of what needs the shop's hand (owner 1 Dec 2026), so only a notice that asks for something stands there:
 * which services stay on, papers to renew. News (a badge earned) waits in the bell.
 */
export function VendorNoticeTop() {
  const today = usePathname() === '/vendor-dashboard';
  return <NoticeSlot place="top" asksOnly={today} className="px-4 pt-3 sm:px-6" />;
}

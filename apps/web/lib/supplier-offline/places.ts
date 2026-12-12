// 📶 SUPPLIER OFFLINE IS LIMITED TO ITS PLACES, BEHIND ITS OWN SWITCH (owner 24 Nov: offline is LIMITED to 5 places —
// guests at the venue · supplier on the day · supplier at an expo · couple at an expo · coordinator on the day — read-only
// elsewhere, staged; restated 6 Dec, specs DECISION_LOG 63ce4ef9: "C must not switch it on for everyone").
//
// The supplier's two places, decided from what the phone saved while it had signal:
//   · AT AN EXPO   — this member holds a date range (expo mode, `holds.claim`) that covers today;
//   · ON THE DAY   — the shop has a booked event today.
// Anywhere else a change needs internet, exactly as an unlisted kind does (R15). The server still decides every write
// at sync; this rule only says where the phone may KEEP one. It is a product limit, not a security line: whatever a
// phone sends is replayed through the shipped actions under the person's own session.
//
// The switch: `NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED`, OFF unless set (`lib/env-flag.ts`). Off = the phone keeps nothing
// and registers no QR key, so merging the phone part turns nothing on.

import { envFlagEnabled } from '@/lib/env-flag';
import type { TeamHold } from './replies';

export function supplierOfflineSwitchOn(): boolean {
  return envFlagEnabled(process.env.NEXT_PUBLIC_SUPPLIER_OFFLINE_ENABLED);
}

/** What the phone saved while online: the team's live holds (`team.read`) and the days the shop has a booked event. */
export type OfflinePlaceCopy = {
  holds: readonly Pick<TeamHold, 'memberUserId' | 'start' | 'end'>[];
  bookedDays: readonly string[];
};

export type SupplierOfflinePlace = 'expo' | 'event_day';

/** Said where the phone may not keep a change: the switch is off, or this is not an expo or an event day. */
export const OFFLINE_ONLY_IN_ITS_PLACES = 'This needs internet. Offline works at an expo and on an event day.';

/** Today in Manila, as `YYYY-MM-DD` (the date every hold and event day is kept in). */
export function manilaToday(now: Date = new Date()): string {
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Manila' });
}

/** Pure: which of the supplier's places this member is in today, or null (then a change needs internet). */
export function supplierOfflinePlace(member: string, today: string, copy: OfflinePlaceCopy | null | undefined): SupplierOfflinePlace | null {
  if (!copy || !member || !/^\d{4}-\d{2}-\d{2}$/.test(today)) return null;
  if (copy.holds.some((h) => h.memberUserId === member && h.start <= today && today <= h.end)) return 'expo';
  if (copy.bookedDays.includes(today)) return 'event_day';
  return null;
}

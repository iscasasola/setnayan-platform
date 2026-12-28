import { formatLongDate } from '@/lib/format-date';
import { dayDoor } from '@/lib/unheld-days';
import { holdUnheldDays, type UnheldDayLine } from '@/lib/unheld-days.server';
import { LockAnswerLine } from '@/app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel';

/** The same line in both places, with the door to that day. On Today it says which day it is about. */
export function UnheldDayLines({ lines, named = false }: { lines: UnheldDayLine[]; named?: boolean }) {
  return lines.map((l) => (
    <LockAnswerLine
      key={l.eventVendorId}
      notice={{ tone: 'refused', text: named ? `${formatLongDate(l.day)} · ${l.text}` : l.text, door: dayDoor(l.day), doorEverywhere: true }}
    />
  ));
}

/** 📅 Today: each confirmed booking whose day is not held. Mounted under Suspense, so the page never waits for it. */
export async function UnheldDaysOnToday({ vendorProfileId }: { vendorProfileId: string }) {
  const lines = await holdUnheldDays(vendorProfileId);
  return lines.length > 0 ? (
    <div className="mb-3 space-y-2" data-today-asks="">
      <UnheldDayLines lines={lines} named />
    </div>
  ) : null;
}

/** 📅 The booking's own page: mounted under Suspense too. */
export async function UnheldDayOnBooking({ vendorProfileId, eventId }: { vendorProfileId: string; eventId: string }) {
  return <UnheldDayLines lines={await holdUnheldDays(vendorProfileId, eventId)} />;
}

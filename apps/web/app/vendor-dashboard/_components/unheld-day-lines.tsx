import { ArrowRight } from 'lucide-react';

import { ActionButton } from '@/components/action-button';
import { Notice } from '@/app/_components/notices/notices';
import { formatLongDate } from '@/lib/format-date';
import { dayDoor } from '@/lib/unheld-days';
import { holdUnheldDays, type UnheldDayLine } from '@/lib/unheld-days.server';
import { LockAnswerLine } from '@/app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel';

/** 📅 Today: each confirmed booking whose day is not held. Mounted under Suspense, so the page never waits for it. */
export async function UnheldDaysOnToday({ vendorProfileId }: { vendorProfileId: string }) {
  return <UnheldDayNotices lines={await holdUnheldDays(vendorProfileId)} />;
}

/** The drawn notices, by themselves. */
export function UnheldDayNotices({ lines }: { lines: UnheldDayLine[] }) {
  return lines.map((l) => {
    const door = dayDoor(l.day);
    return (
      <Notice
        key={l.eventVendorId}
        kind="live"
        tone="warning"
        closable={false}
        noticeKey={`day-not-held:${l.eventVendorId}`}
        title={`${formatLongDate(l.day)} · ${l.text}`}
        actions={<ActionButton tone="brand" main icon={<ArrowRight aria-hidden strokeWidth={1.9} />} label={door.label} href={door.href} className="!h-11 !min-h-11" />}
      />
    );
  });
}

/** 📅 The booking's own page: the same line. Mounted under Suspense. */
export async function UnheldDayOnBooking({ vendorProfileId, eventId }: { vendorProfileId: string; eventId: string }) {
  const lines = await holdUnheldDays(vendorProfileId, eventId);
  return lines.map((l) => <LockAnswerLine key={l.eventVendorId} notice={{ tone: 'refused', text: l.text, door: dayDoor(l.day), doorEverywhere: true }} />);
}

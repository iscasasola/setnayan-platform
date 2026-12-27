import { buildSaveTheDateIcs, icsDataHref } from '@/lib/calendar-links';

export const GUEST_CALENDAR_LABEL = 'Add to calendar';

/**
 * 📅 THE DAY FOR A GUEST'S CALENDAR, offered with a yes. It is the Save the Date's own file (`buildSaveTheDateIcs`, the
 * same entry key), so a guest who took it from the film gets that entry again, not a second one.
 *
 * Null, and then nothing is drawn: for a no, a maybe or no reply yet · while the date is not an exact day · once the day
 * is over. The place is the venue's NAME alone, as in the film's file: the address and the map open by their own rule
 * (`lib/venue-disclosure.ts`), and a file in someone's calendar cannot be closed again.
 */
export function guestCalendarFile(input: {
  displayName: string | null | undefined;
  dateIso: string | null | undefined;
  datePrecision: string | null | undefined;
  venueName: string | null | undefined;
  publicId: string | null | undefined;
  rsvpStatus: string | null | undefined;
  dayOver: boolean;
}): { href: string; filename: string } | null {
  if (input.rsvpStatus !== 'attending' || input.dayOver) return null;
  if (!input.dateIso || input.datePrecision !== 'day' || !input.publicId) return null;
  const name = input.displayName?.trim() || 'Our event';
  const ics = buildSaveTheDateIcs({
    coupleName: name,
    weddingDateIso: input.dateIso,
    location: input.venueName?.trim() || null,
    publicId: input.publicId,
  });
  return ics ? { href: icsDataHref(ics), filename: `${name.replace(/[^\w-]+/g, '-')}.ics` } : null;
}

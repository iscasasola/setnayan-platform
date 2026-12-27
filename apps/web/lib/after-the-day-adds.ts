/**
 * lib/after-the-day-adds.ts — 📅 HOW LONG AFTER THE DAY A PHOTO CAN STILL BE ADDED.
 *
 * Owner, 20 Dec 2026, verbatim: *"yes give guests 30 days for phone photos"* — and, the same day: *"adding a supplier to
 * be registered for the event. and adding photos will work for 30 days after the event"*.
 *
 * The post-wedding walk (#9140, #9142) found the server took a guest's event-day phone photos for 8 days, while the only
 * door to it ("Add from your phone") sat inside the guest camera — which closes with the day. So nobody could add
 * yesterday's photos. Now there is ONE number and ONE gate, asked by everything that decides it:
 *
 *   · the guest-capture route's phone-upload gate (the enforcement — `phoneUploadGate`, lib/papic-upload/guest-lane.server.ts)
 *   · GET /api/papic/phone-uploads (what the "Add from your phone" sheet reads before it opens)
 *   · the closed guest-camera screen, the personal-QR page and the Event Hub's "Your shots" (the doors)
 *
 * "After the day" counts from the event's LAST day (`event_end_date`, else `event_date`), on Manila's calendar — the same
 * day `manilaTodayISO` (lib/event-board.ts) reads. The live camera is NOT reopened by this: `guestCaptureGate` still
 * closes it. Only photos already on the phone, taken on the event's day(s), go in — through the same route, the same
 * price, the same host check ("After I check") as on the day.
 *
 * PURE — no I/O.
 */
import { knownEventDay, lastPossibleEventDay } from '@/lib/event-date-words';
import { eventLastDay } from '@/lib/face-data-retention-core';
import { manilaTodayISO } from './event-board';
import { eventDaysOf } from './papic-phone-uploads';
import { formatPapicDayInWords } from './papic-window';

/** The ONE number: days after the event's last day that photos (and a supplier) can still be added. */
export const AFTER_THE_DAY_ADD_DAYS = 30;

export type AfterTheDayAdds = {
  /**
   * `no_date`  — the event has no day yet: nothing is decided here (nothing changes).
   * `not_yet`  — today is on or before the event's last day: the day's own doors decide (nothing changes).
   * `open`     — the day is over and the 30 days are running: the after-the-day door shows.
   * `over`     — the 30 days have passed: no door, and the words say photos can no longer be added.
   * `put_away` — the host put the event away (archived): no door.
   */
  state: 'no_date' | 'not_yet' | 'open' | 'over' | 'put_away';
  /** The event's last day (Manila, YYYY-MM-DD). */
  lastDay: string | null;
  /** The last day something can be added (Manila, YYYY-MM-DD) — `lastDay` + {@link AFTER_THE_DAY_ADD_DAYS}. */
  closesDay: string | null;
};

function addDays(day: string, n: number): string {
  const d = new Date(`${day}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** The ONE gate. `todayISO` is Manila's day (defaults to now). */
export function afterTheDayAdds(opts: {
  eventDate: string | null | undefined;
  /** `events.event_date_precision` — a month or a year has no last day to count from. */
  eventDatePrecision: string | null | undefined;
  eventEndDate?: string | null;
  /** `events.archived` — a put-away event has no door. */
  archived?: boolean | null;
  todayISO?: string;
}): AfterTheDayAdds {
  const days = eventDaysOf(knownEventDay(opts.eventDate, opts.eventDatePrecision), opts.eventEndDate);
  if (!days) {
    // 📅 A month or a year: the thirty days are counted from the last day it can still be. Until then, as with no date.
    const last = eventLastDay(lastPossibleEventDay(opts.eventDate, opts.eventDatePrecision), opts.eventEndDate);
    const over = last !== null && (opts.todayISO ?? manilaTodayISO()) > addDays(last, AFTER_THE_DAY_ADD_DAYS);
    return { state: over ? 'over' : 'no_date', lastDay: null, closesDay: null };
  }
  const closesDay = addDays(days.last, AFTER_THE_DAY_ADD_DAYS);
  const base = { lastDay: days.last, closesDay };
  const today = opts.todayISO ?? manilaTodayISO();
  if (today <= days.last) return { state: 'not_yet', ...base };
  if (opts.archived === true) return { state: 'put_away', ...base };
  return { state: today <= closesDay ? 'open' : 'over', ...base };
}

/** May something still be added today? True up to and including the closing day (before and on the day too). */
export function addsStillTaken(gate: AfterTheDayAdds): boolean {
  return gate.state !== 'over' && gate.state !== 'put_away';
}

/** The columns every caller of {@link afterTheDayAdds} must select. */
export const AFTER_THE_DAY_ADD_COLUMNS = 'event_date, event_date_precision, event_end_date, archived' as const;

/** The door's own words — one wording for every place it is drawn. */
export const ADD_PHONE_PHOTOS_LABEL = 'Add photos from your phone';

/**
 * 👆 THE PRESS IS CARRIED TO THE DOOR (guest walk, 25 Dec 2026). The button stands on the guest's pages and the door on
 * the closed camera screen, under the same words, so a guest had to press "Add photos from your phone" twice. The first
 * press travels with the link (`add=phone`, one fixed value) and the screen opens the door by itself.
 */
export const ADD_PHONE_PHOTOS_PARAM = 'add';
export const ADD_PHONE_PHOTOS_VALUE = 'phone';
export function withAddPhonePhotos(href: string): string {
  return `${href}${href.includes('?') ? '&' : '?'}${ADD_PHONE_PHOTOS_PARAM}=${ADD_PHONE_PHOTOS_VALUE}`;
}
export function asksToAddPhonePhotos(value: unknown): boolean {
  return value === ADD_PHONE_PHOTOS_VALUE;
}

/** Under the door: until when. "You can add photos you took on the day until Sunday, 17 January." */
export function addPhonePhotosUntilWords(gate: AfterTheDayAdds, nowMs?: number): string {
  const until = formatPapicDayInWords(gate.closesDay, nowMs);
  return until ? `You can add photos you took on the day until ${until}.` : 'You can still add photos you took on the day.';
}

/** Once the 30 days have passed. */
export const ADD_PHONE_PHOTOS_OVER_WORDS = 'Photos can no longer be added.';

/**
 * The link to the door, for a page that only holds the event's row and the way to the guest's camera (the Event Hub's
 * "Your shots"): `{ href, untilWords }` while the 30 days run, else null. The closed camera screen it leads to asks the
 * gate again with everything it knows (the couple's adding switch, a blocked guest), and the route enforces.
 */
export function phoneDoorAfterTheDay(
  event: { event_date?: string | null; event_date_precision?: string | null; event_end_date?: string | null; archived?: boolean | null },
  href: string,
  todayISO?: string,
): { href: string; untilWords: string } | null {
  const gate = afterTheDayAdds({ eventDate: event.event_date, eventDatePrecision: event.event_date_precision, eventEndDate: event.event_end_date, archived: event.archived, todayISO });
  return gate.state === 'open' ? { href, untilWords: addPhonePhotosUntilWords(gate) } : null;
}

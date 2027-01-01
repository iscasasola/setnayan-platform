import { needsYouLevel } from '@/lib/chat-pins';
import { eventHubViewHref } from '@/lib/event-hub-views';
import { hubHref } from '@/lib/hub-events';
import { lockRequestFuseLabel } from '@/lib/lock-request-state';
import { todayNeedOf, type SupplierNextTarget, type TodayRowIcon } from '@/lib/supplier-today';
import type { WhatsNewCard } from '@/lib/vendor-overview';

/**
 * TODAY, FOR SOMEBODY WHO WORKS THEIR OWN CLIENTS (Account Manager, Branch Manager): what waits on them, for the clients
 * they hold and no others. The rows are the desk's own (`todayNeedOf`), so a row says the same here as on the owner's
 * Today. Never the shop's money: a fee bill, the plan, a review and the shop's health are not on this list.
 */
export const GIVEN_TODAY_KINDS: ReadonlySet<WhatsNewCard['kind']> = new Set<WhatsNewCard['kind']>([
  'lock_request',
  'lock',
  'later_payment',
  'change_order',
  'date_change',
  'meeting',
  'report',
]);

export type GivenTodayRow = {
  key: string;
  label: string;
  line: string;
  icon: TodayRowIcon;
  waits: boolean;
  target: SupplierNextTarget;
};

export type GivenBooking = { eventId: string; eventName: string; date: string };

/**
 * Which of these bookings has no call time, asked only from the day the chat's own full-screen question starts
 * (`needsYouLevel`), so Today and the chat ask on the same days. An answer that could not be read is no row, and `short`.
 */
export async function bookingsWithNoCallTime(
  ahead: readonly GivenBooking[],
  now: number,
  hasCallTime: (eventId: string) => Promise<boolean | null>,
): Promise<{ none: GivenBooking[]; short: boolean }> {
  const near = ahead.filter((b) => needsYouLevel({ kind: 'call_time', answerer: 'you' }, { nowMs: now, eventDate: b.date }) === 'blocker');
  const kept = await Promise.all(near.map((b) => hasCallTime(b.eventId)));
  return { none: near.filter((_, i) => kept[i] === false), short: kept.includes(null) };
}

export function givenTodayRows(input: {
  cards: readonly WhatsNewCard[];
  given: ReadonlySet<string>;
  /** Booked, theirs, and today: the day itself comes first. */
  onTheDay?: readonly GivenBooking[];
  /** Booked, theirs, near, with no call time kept anywhere (`bookingsWithNoCallTime`). */
  noCallTime: readonly GivenBooking[];
  dayWords: (isoDay: string) => string | null;
  now: number;
}): GivenTodayRow[] {
  const desk = input.cards
    .filter((c) => GIVEN_TODAY_KINDS.has(c.kind) && 'eventId' in c && Boolean(c.eventId && input.given.has(c.eventId)))
    // A proposed time that has gone by has no answer left to give.
    .filter((c) => !(c.kind === 'meeting' && c.passed))
    .map((c): GivenTodayRow => {
      const need = todayNeedOf(c, input.now);
      const fuse = c.kind === 'lock_request' ? lockRequestFuseLabel(c.expiresAt, new Date(input.now)) : null;
      return { key: need.key, label: need.label, line: [need.line, fuse].filter(Boolean).join(' · '), icon: need.icon, waits: true, target: need.target };
    });
  const times = input.noCallTime.map(
    (b): GivenTodayRow => ({
      key: `call-time-${b.eventId}`,
      label: 'Set your call time',
      line: [b.eventName, input.dayWords(b.date)].filter(Boolean).join(' · '),
      icon: 'clock',
      waits: false,
      target: { to: 'card', eventId: b.eventId, tab: 'schedule' },
    }),
  );
  return [...(input.onTheDay ?? []).map(dayRow), ...desk, ...times];
}

const dayRow = (b: GivenBooking): GivenTodayRow => ({
  key: `day-${b.eventId}`,
  label: `${b.eventName} is today`,
  line: 'open the Hub',
  icon: 'run',
  waits: true,
  target: { to: 'given', href: eventHubViewHref(b.eventId, 'day') },
});

/** A Helper's Today: the shop's event days, today's a door to the Hub and each later one to that client. Nothing to do on any. */
export function shopDayRows(ahead: readonly GivenBooking[], today: string, dayWords: (isoDay: string) => string | null): GivenTodayRow[] {
  return ahead.map((b) =>
    b.date === today
      ? { ...dayRow(b), waits: false }
      : { key: `day-${b.eventId}`, label: b.eventName, line: dayWords(b.date) ?? '', icon: 'run', waits: false, target: { to: 'card', eventId: b.eventId, tab: 'schedule' } },
  );
}

/** Event Crew's Today: the days they were given, today's first, each a door to that event's Hub. */
export function crewDayRows(ahead: readonly GivenBooking[], today: string, dayWords: (isoDay: string) => string | null): GivenTodayRow[] {
  return ahead.map((b) =>
    b.date === today
      ? dayRow(b)
      : { key: `day-${b.eventId}`, label: b.eventName, line: [dayWords(b.date), 'open the Hub'].filter(Boolean).join(' · '), icon: 'run', waits: false, target: { to: 'given', href: hubHref(b.eventId) } },
  );
}

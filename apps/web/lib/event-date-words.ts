/**
 * AN EVENT DATE IN WORDS — pure, so a client component can import it. `lib/events.ts` hands the same names on to every
 * server caller; it also reads on the server, which a browser module must never reach.
 */

/**
 * ANY calendar date (a DATE column), rendered without a timezone anywhere near it.
 *
 * ── THE RULE, ONCE, FOR ALL 61 OF THEM ──────────────────────────────────────
 * A DATE column is a day on a calendar: no time, no zone. `new Date('2026-12-12')`
 * turns it into midnight UTC, which is the EVENING OF THE 11th anywhere west of
 * Greenwich — so a due date, a wedding day or a proposal expiry reads a day early
 * to a reader in the Americas or Europe. Filipino weddings have exactly those
 * readers: the relatives booking flights.
 *
 * This parses the digits and renders them. There is no instant involved at any
 * point, so there is nothing for a timezone to shift.
 *
 * ⚠ Do NOT use this for a timestamp (`timestamptz`). A real instant SHOULD move
 * with the reader — that is what it is for. This is only for a value that names
 * a day.
 *
 * `new Date(`${iso}T00:00:00`)` is the other correct idiom and several surfaces
 * already use it — it pins the value to local midnight, so the calendar day
 * survives. Both work; this one is preferred because it cannot be written
 * half-right.
 */
export function formatCalendarDate(
  iso: string | null | undefined,
  opts: Intl.DateTimeFormatOptions = { year: 'numeric', month: 'long', day: 'numeric' },
  locale = 'en-PH',
): string {
  if (typeof iso !== 'string' || iso.length === 0) return '';
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso);
  if (!m) return '';
  const [, y, mo, d] = m;
  // A LOCAL date built from the parts — the day the value names, whatever zone
  // the reader is in.
  return new Date(Number(y), Number(mo) - 1, Number(d)).toLocaleDateString(locale, opts);
}

/**
 * The event's date, as a long form ("December 12, 2026").
 *
 * ── WHY THE PARTS ARE PARSED BY HAND ────────────────────────────────────────
 * `events.event_date` is a **DATE** column — a calendar day, with no time and
 * no timezone. `new Date('2026-12-12')` turns it into midnight UTC, which is
 * the evening of **11 December** anywhere west of Greenwich. Rendered there,
 * a 12 December wedding read as **11 December**.
 *
 * That is not a rounding error to a Filipino family: the relatives most likely
 * to be reading a save-the-date on a US phone are exactly the ones flying in.
 * It appeared on the save-the-date card, the invitation and the countdown, and
 * it was invisible to everyone testing from the Philippines — and to CI, which
 * runs in UTC.
 *
 * `formatEventDateWithPrecision` directly below has always done this correctly
 * and says why in its own comment. This function, with 41 call sites to that
 * one's 6, never got the same treatment.
 */
export function formatEventDate(iso: string | null, locale = 'en-US'): string {
  if (!iso) return '';
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  // Fall back to the old parse for anything that is not a plain calendar day,
  // so a caller passing a full timestamp is not silently mangled.
  if (!year || !month || !day) {
    const loose = new Date(iso);
    if (Number.isNaN(loose.getTime())) return '';
    return loose.toLocaleDateString(locale, { year: 'numeric', month: 'long', day: 'numeric' });
  }
  // A LOCAL date built from the parts: the day the couple picked survives
  // whatever timezone the reader happens to be in.
  return new Date(year, month - 1, day).toLocaleDateString(locale, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/**
 * Task #39 (2026-05-22) — render the event date with precision-aware
 * phrasing. Year precision reads as "Sometime in 2027"; month precision
 * reads as "August 2027"; day precision reads as the full long form
 * ("Friday, August 15, 2027"). For year/month modes, event_date stores
 * the first-day-of-range placeholder ('2027-01-01' / '2027-08-01') so we
 * parse parts manually to avoid timezone drift on the DATE column.
 *
 * Returns empty string when iso is null. The "Date to be confirmed"
 * empty-state copy is handled at the call site so the literal isn't
 * duplicated across surfaces.
 */
export type EventDatePrecision = 'year' | 'month' | 'day';

export function formatEventDateWithPrecision(
  iso: string | null,
  precision: EventDatePrecision,
  locale = 'en-US',
): string {
  if (!iso) return '';
  // Parse parts manually to avoid timezone drift on the DATE column.
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return iso;

  if (precision === 'year') {
    return `Sometime in ${year}`;
  }
  if (precision === 'month') {
    const d = new Date(year, month - 1, 1);
    return d.toLocaleDateString(locale, { year: 'numeric', month: 'long' });
  }
  // precision === 'day'
  const d = new Date(year, month - 1, day);
  return d.toLocaleDateString(locale, {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
}

/** What every reader of an event's days selects from `events`: a date read without its precision takes a stand-in for a day. */
export const EVENT_DAYS_COLUMNS = 'event_date, event_date_precision, event_end_date';

/**
 * 📅 THE ONE EXACT DAY THE HOSTS CHOSE — `YYYY-MM-DD` — or null while there is none.
 *
 * A month or a year is stored as a STAND-IN day (the first of the range), so `event_date` alone never says that a day is
 * known. Everything that counts to a day, puts it in a calendar or names a file by it asks this; a stand-in then
 * behaves like an event with no date. A precision that was not read (`undefined`, null) keeps the day.
 */
export function knownEventDay(iso: string | null | undefined, precision: string | null | undefined): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? '');
  // ⏳ Until the older rows are marked, a 'year' row is its day: no screen writes 'year', it is only the column's default on a
  // day somebody picked. The database's `known_event_day` says the same. A true year waits for the marking migration.
  if (!m || precision === 'month') return null;
  return m[0];
}

/**
 * 📅 THE EVENT'S DATE AS A VALUE, ONLY AS FAR AS IT IS KNOWN — the chosen day (`knownEventDay`), else the short form the
 * change history keeps: "2027-08", and "2027" once a year is a year. The formatters in `lib/format-date.ts` print each.
 */
export function knownEventDate(iso: string | null | undefined, precision: string | null | undefined): string | null {
  return knownEventDay(iso, precision) ?? /^\d{4}-\d{2}/.exec(iso ?? '')?.[0].slice(0, precision === 'year' ? 4 : 7) ?? null;
}

/**
 * 📅 THE LAST DAY IT CAN STILL BE — the chosen day; the last day of a month; 31 December of a year; null with no date.
 *
 * Two kinds of things hang on the date. What STARTS or is SAID asks `knownEventDay`, and waits for a chosen day. What
 * ENDS or is DELETED asks this: never early, and never endless when the hosts never pick the day. Several days
 * (`event_end_date`): the later of the two counts, as it did.
 */
export function lastPossibleEventDay(iso: string | null | undefined, precision: string | null | undefined): string | null {
  const day = knownEventDay(iso, precision);
  if (day) return day;
  const m = /^(\d{4})-(\d{2})-\d{2}/.exec(iso ?? '');
  if (!m) return null;
  if (precision === 'year') return `${m[1]}-12-31`;
  // Day 0 of the next month is this month's last day (29 February in a leap year).
  return new Date(Date.UTC(Number(m[1]), Number(m[2]), 0)).toISOString().slice(0, 10);
}

/**
 * 📅 THE EVENT'S DATE, SAID ONLY AS FAR AS IT IS KNOWN — "2027" · "July 2027" · "July 18, 2027" · '' with no date.
 * The one function a page prints an event's date with.
 */
export function eventDateWords(iso: string | null | undefined, precision: string | null | undefined, locale = 'en-US'): string {
  const day = knownEventDay(iso, precision);
  if (day) return formatEventDate(day, locale);
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? '');
  if (!m) return '';
  return precision === 'year' ? m[1]! : formatCalendarDate(`${m[0]}-01`, { year: 'numeric', month: 'long' }, locale);
}

/** The date inside a sentence, with its own small word: "on July 18, 2027" · "in July 2027" · '' with no date. */
export function onEventDate(iso: string | null | undefined, precision: string | null | undefined, locale = 'en-US'): string {
  const words = eventDateWords(iso, precision, locale);
  return words ? `${knownEventDay(iso, precision) ? 'on' : 'in'} ${words}` : '';
}

/**
 * What the API answers for an event's date: `event_date` is a day somebody chose, or null; `event_month` ("2027-07") says
 * how far it is known otherwise. A partner's calendar never gets a stand-in as a day.
 */
export function apiEventDate(row: { event_date?: string | null; event_date_precision?: string | null } | null | undefined): {
  event_date: string | null;
  event_month: string | null;
} {
  const known = knownEventDate(row?.event_date, row?.event_date_precision);
  return { event_date: known?.length === 10 ? known : null, event_month: known && known.length >= 7 ? known.slice(0, 7) : null };
}

/**
 * Task #39 — countdown phrasing per precision. Day-precision returns the
 * canonical "N days to go" / "today!" / "N days ago" string (matches the
 * existing WelcomeHeader behavior). Month-precision returns "in N months"
 * approximate. Year-precision returns "this year" if same calendar year,
 * "in N months" if next year is < 12 months away, or null when the year
 * is too distant for a meaningful countdown (the precision itself is
 * already the countdown signal).
 */
export function formatEventCountdown(
  iso: string | null,
  precision: EventDatePrecision,
  now: Date = new Date(),
): string | null {
  if (!iso) return null;
  const [yearStr, monthStr, dayStr] = iso.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);
  if (!year || !month || !day) return null;

  if (precision === 'day') {
    const event = new Date(year, month - 1, day);
    event.setHours(0, 0, 0, 0);
    const today = new Date(now);
    today.setHours(0, 0, 0, 0);
    const ms = event.getTime() - today.getTime();
    const days = Math.round(ms / 86_400_000);
    if (days > 0) return `${days} day${days === 1 ? '' : 's'} to go`;
    if (days === 0) return 'today!';
    const absDays = Math.abs(days);
    return `${absDays} day${absDays === 1 ? '' : 's'} ago`;
  }

  if (precision === 'month') {
    const event = new Date(year, month - 1, 1);
    const today = new Date(now.getFullYear(), now.getMonth(), 1);
    const months =
      (event.getFullYear() - today.getFullYear()) * 12 + (event.getMonth() - today.getMonth());
    if (months > 0) return `in ${months} month${months === 1 ? '' : 's'}`;
    if (months === 0) return 'this month';
    const absMonths = Math.abs(months);
    return `${absMonths} month${absMonths === 1 ? '' : 's'} ago`;
  }

  // precision === 'year'
  const nowYear = now.getFullYear();
  if (year === nowYear) return 'this year';
  if (year === nowYear + 1) {
    // Approximate months to start of next year — never less than 1.
    const monthsToYearStart = 12 - now.getMonth();
    return `in ${monthsToYearStart} month${monthsToYearStart === 1 ? '' : 's'}`;
  }
  if (year < nowYear) return `${nowYear - year} year${nowYear - year === 1 ? '' : 's'} ago`;
  // Year is 2+ years away — precision itself is the countdown. Skip.
  return null;
}

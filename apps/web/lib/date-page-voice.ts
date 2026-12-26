/**
 * THE DATE PAGE SPEAKS TO THE EVENT IT IS FOR.
 *
 * "Set your date" was written for weddings: its questions, its reasons ("this marriage ..."), its "beautiful day to be
 * wed". The event type's own profile now says which words fit, so nothing here lists types:
 *   · a statutory marriage pack     → the wedding page, as it always read;
 *   · a solemn register (a wake)    → the calendar alone: no congratulations, no suggestions, no reasons;
 *   · an organiser as its host      → the same plain page without the congratulations;
 *   · everything else               → two steps (the special dates, the suggestions) and plain facts for reasons.
 */
import type { EventTypeProfile } from './event-type-profile';
import type { DateSuggestion, MeaningfulDate } from './auspicious-date';
import { spanTouchesWeekend } from './long-weekend';

export type DatePageVoice = 'wedding' | 'plain' | 'solemn';

export function datePageVoice(profile: Pick<EventTypeProfile, 'statutoryPackKey' | 'terminology'>): DatePageVoice {
  if (profile.statutoryPackKey === 'ph_marriage') return 'wedding';
  return profile.terminology.register === 'solemn' ? 'solemn' : 'plain';
}

/** The line the page opens with. */
export function datePageOpening(profile: Pick<EventTypeProfile, 'statutoryPackKey' | 'terminology'>): string {
  const voice = datePageVoice(profile);
  if (voice === 'solemn') return 'Choose the date.';
  if (voice === 'plain' && profile.terminology.hostNoun === 'organizer') return "Let's start with your date.";
  return "Congratulations. Let's start with your date.";
}

// ─── PH holiday / long-weekend detection ──────────────────────────────────────
// Fixed-date PH regular + special holidays. Movable holidays (Easter, Eid,
// National Heroes Day) are intentionally excluded — they can't be computed from
// month/day alone, and an honest "near a holiday" claim is better than a wrong
// one. Keyed "MM-DD".
const PH_HOLIDAYS: Record<string, string> = {
  '01-01': "New Year's Day",
  '04-09': 'Araw ng Kagitingan',
  '05-01': 'Labor Day',
  '06-12': 'Independence Day',
  '08-21': 'Ninoy Aquino Day',
  '11-01': "All Saints' Day",
  '11-02': "All Souls' Day",
  '11-30': 'Bonifacio Day',
  '12-08': 'Immaculate Conception',
  '12-25': 'Christmas Day',
  '12-30': 'Rizal Day',
  '12-31': "New Year's Eve",
};

const dayOf = (key: string) => {
  const [y = 1970, m = 1, d = 1] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
};
const keyOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const plusDays = (key: string, n: number) => {
  const d = dayOf(key);
  return keyOf(new Date(d.getFullYear(), d.getMonth(), d.getDate() + n));
};
const daysBetween = (a: string, b: string) => Math.round((dayOf(b).getTime() - dayOf(a).getTime()) / 86_400_000);

/**
 * Guest-travel signal. Returns a note when the date IS a holiday, or sits close
 * enough to one that a long weekend forms (Sat/Sun next to a Fri/Mon holiday, or
 * a holiday within 2 days either side). Null when nothing notable.
 */
export function holidayNote(dateKey: string, near: readonly number[] = [-2, -1, 1, 2]): string | null {
  const exact = PH_HOLIDAYS[dateKey.slice(5)];
  if (exact) return `Falls on ${exact} — guests are already off work and gathered`;
  for (const delta of near) {
    const probe = plusDays(dateKey, delta);
    const name = PH_HOLIDAYS[probe.slice(5)];
    // A2-H13: the span from the date to the holiday (both included) must hold a Saturday or Sunday.
    if (name && spanTouchesWeekend(dayOf(dateKey), dayOf(probe))) {
      const n = Math.abs(delta);
      return `${name} is ${n} day${n === 1 ? '' : 's'} away — a long weekend gives guests time to travel`;
    }
  }
  return null;
}

/** The same calendar day in the year where it falls closest to `dateKey`, and how many days off it is. */
function nearest(dateKey: string, special: string): number {
  const year = Number(dateKey.slice(0, 4));
  const gaps = [year - 1, year, year + 1].map((y) => daysBetween(dateKey, `${y}${special.slice(4)}`));
  return gaps.reduce((a, b) => (Math.abs(b) < Math.abs(a) ? b : a));
}

const KIND_WORD: Record<Exclude<MeaningfulDate['kind'], 'avoid'>, string> = {
  honor: 'a special date',
  birthday: 'a birthday',
  anniversary: 'an anniversary',
  other: 'a date you gave us',
};

/** What a date is close to, in the host's own dates: the closest first. */
export function plainPersonalReasons(dateKey: string, meaningfulDates: readonly MeaningfulDate[]): string[] {
  return meaningfulDates
    .flatMap((m) => (m.kind === 'avoid' ? [] : [{ gap: nearest(dateKey, m.date), what: `${KIND_WORD[m.kind]}${m.note ? ` (${m.note})` : ''}` }]))
    .filter(({ gap }) => Math.abs(gap) <= 7)
    .sort((a, b) => Math.abs(a.gap) - Math.abs(b.gap))
    .map(({ gap, what }) => {
      const n = Math.abs(gap);
      return gap === 0 ? `The same day as ${what}` : `${n} day${n === 1 ? '' : 's'} ${gap > 0 ? 'before' : 'after'} ${what}`;
    });
}

function timeLeft(todayKey: string, dateKey: string): string {
  const days = daysBetween(todayKey, dateKey);
  const weeks = Math.floor(days / 7);
  if (days <= 0) return 'Today';
  if (days < 14) return `${days} day${days === 1 ? '' : 's'} from today`;
  return days < 60 ? `${weeks} weeks from today` : `${Math.floor(days / 30.44)} months from today`;
}

/** Plain facts about a date, for an event that is not a wedding. */
export function plainDateReasons(dateKey: string, meaningfulDates: readonly MeaningfulDate[], todayKey: string): string[] {
  // The closest holiday is the one to name.
  const holiday = holidayNote(dateKey, [-1, 1, -2, 2]);
  return [...plainPersonalReasons(dateKey, meaningfulDates), ...(holiday ? [holiday] : []), timeLeft(todayKey, dateKey)];
}

/**
 * Five dates from today on: each special date's next turn and the Saturday closest to it, then the coming Saturdays.
 * A day the host asked to avoid is never one of them, in any year.
 */
export function plainDateSuggestions(meaningfulDates: readonly MeaningfulDate[], todayKey: string): DateSuggestion[] {
  const avoid = new Set(meaningfulDates.filter((m) => m.kind === 'avoid').map((m) => m.date.slice(5)));
  const picked: string[] = [];
  const offer = (key: string) => {
    if (picked.length < 5 && key > todayKey && !avoid.has(key.slice(5)) && !picked.includes(key)) picked.push(key);
  };
  const year = Number(todayKey.slice(0, 4));
  const turns = meaningfulDates
    .filter((m) => m.kind !== 'avoid')
    // Read back through the calendar, so 29 February lands on a real day.
    .map((m) => [year, year + 1].map((y) => keyOf(dayOf(`${y}${m.date.slice(4)}`))).find((k) => k > todayKey) ?? '')
    .filter(Boolean)
    .sort();
  for (const turn of turns) {
    offer(turn);
    const toSaturday = (6 - dayOf(turn).getDay() + 7) % 7;
    offer(plusDays(turn, toSaturday > 3 ? toSaturday - 7 : toSaturday));
  }
  const firstSaturday = plusDays(todayKey, (6 - dayOf(todayKey).getDay() + 7) % 7 || 7);
  for (let week = 0; week < 12; week += 1) offer(plusDays(firstSaturday, week * 7));
  return picked.sort().map((date) => {
    const reasons = plainDateReasons(date, meaningfulDates, todayKey);
    return { date, headline: reasons[0]!, reasons };
  });
}

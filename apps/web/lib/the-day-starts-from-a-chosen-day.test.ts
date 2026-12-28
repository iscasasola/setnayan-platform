/**
 * 📅 The Day starts from a day the hosts chose.
 *
 * With a month or a year picked, `events.event_date` holds the first day of it (`event_date_precision`). That stand-in
 * opens the Invitation as it always did, and nothing else: no Day, no address, no guest cameras. What ENDS or is DELETED
 * is counted from the last day it can still be: never early, never endless; that morning after, the event is over and its
 * page tells the story. A chosen day is as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVENT_CLOCK_COLUMNS, clockRowOf, eventClock, theDayClosed, theDayInstantsOf, theDayIsOpenAt, theDayIsOverAt } from './event-clock';
import { solemnAdjustedPhase } from '../app/[slug]/_lib/event-words';
import { eventIsOver, getLifecyclePhase } from './lifecycle-stage';
import { REPLY_WINDOW_EVENT_COLUMNS, replyWindow } from './reply-window';
import { resolveHubPhase, resolveHubStage } from './event-hub-control';
import { GUEST_CAPTURE_GATE_COLUMNS, guestCaptureGate } from './papic-guest-window';
import { AFTER_THE_DAY_ADD_COLUMNS, addsStillTaken, afterTheDayAdds } from './after-the-day-adds';
import { faceRescanWindowOpen, papicHasClosed } from './face-selfie-lifetime';
import { lastPossibleEventDay } from './event-date-words';
import { stripComments } from './strip-comments';

const TZ = 'Asia/Manila';
const at = (iso: string) => Date.parse(`${iso}:00+08:00`);
const MONTH = { event_date: '2027-07-01', event_date_precision: 'month' };
const DECEMBER = { event_date: '2027-12-01', event_date_precision: 'month' };
/** Until the older rows are marked a 'year' row is its day (lib/event-date-words.ts). */
const NEW_YEAR = { event_date: '2027-01-01', event_date_precision: 'year' };
const DAY = { event_date: '2027-07-01', event_date_precision: 'day' };
/** Noon on the stand-in day · the next morning · a week after · months after. */
const PASSING = ['2027-01-01T12:00', '2027-01-02T09:00', '2027-07-01T12:00', '2027-07-02T09:00', '2027-07-09T12:00', '2027-12-30T12:00'].map(at);

test('the clock: a month opens no Day; the Invitation opens as it did and stays until the month has passed', () => {
  for (const e of [MONTH, DECEMBER]) {
    for (const nowMs of PASSING.filter((ms) => ms < at(e === MONTH ? '2027-08-01T06:00' : '2028-01-01T06:00'))) {
      const c = eventClock({ event: { ...e, event_end_date: '2027-07-03' }, tz: TZ, nowMs });
      assert.ok(c.automatic === 'rsvp' || c.automatic === 'save_the_date', `${e.event_date_precision} ${new Date(nowMs).toISOString()} → ${c.automatic}`);
      assert.equal(c.day, 'inactive');
      assert.equal(c.menu, 'plan');
      assert.equal(c.theDayOpen, false);
      assert.equal(theDayInstantsOf(c), null);
    }
  }
  // 90 days before 1 July 2027 is 2 April.
  const month = (iso: string) => eventClock({ event: MONTH, tz: TZ, nowMs: at(iso) }).stage;
  assert.equal(month('2027-04-01T12:00'), 'save_the_date');
  assert.equal(month('2027-04-02T00:30'), 'rsvp');
  // The couple's own opening date still decides, and a pin still wins.
  assert.equal(eventClock({ event: { ...MONTH, std_invitation_launch_date: '2027-05-10' }, tz: TZ, nowMs: at('2027-05-09T12:00') }).stage, 'save_the_date');
  assert.equal(eventClock({ event: { ...MONTH, launch_mode: 'manual', manual_phase: 'event' }, tz: TZ, nowMs: at('2027-05-09T12:00') }).stage, 'event');
  // Closing the day out by hand still closes it.
  assert.equal(eventClock({ event: { ...MONTH, cleared_at: '2027-07-02T00:00:00Z' }, tz: TZ, nowMs: at('2027-07-05T12:00') }).menu, 'after');
});

test('a month that is over: from 06:00 at the venue on the morning after its last day the event is past, everywhere at once', () => {
  const FACE = { phasesEnabled: true, solemn: false };
  const says = (event: typeof MONTH & { event_end_date?: string; launch_mode?: string; manual_phase?: string }, iso: string, face = FACE) => {
    const nowMs = at(iso);
    const clock = eventClock({ event, tz: TZ, nowMs });
    const read = { measured: true, eventDate: event.event_date, datePrecision: event.event_date_precision, eventEndDate: event.event_end_date ?? null, venueTz: TZ } as Parameters<typeof resolveHubPhase>[0];
    const row = { event_end_date: null, launch_mode: null, manual_phase: null, std_invitation_launch_date: null, guest_list_edit_deadline: null, rsvp_ask_config: null, ...event };
    assert.equal(clock.menu, resolveHubPhase(read, nowMs), 'the dashboard and the Event Hub agree');
    assert.equal(theDayClosed(clock), eventIsOver(event, TZ, nowMs), 'one moment');
    assert.notEqual(clock.automatic, 'event', 'a month never opens The Day');
    assert.equal(clock.theDayOpen, false);
    const when = theDayInstantsOf(clock);
    assert.equal(theDayIsOpenAt(when, nowMs), false);
    assert.equal(theDayIsOverAt(when, nowMs), theDayClosed(clock));
    return [clock.stage, clock.menu, replyWindow(row as Parameters<typeof replyWindow>[0], nowMs, TZ, face).state];
  };
  assert.deepEqual(says(MONTH, '2027-07-31T12:00'), ['rsvp', 'plan', 'open']);
  assert.deepEqual(says(MONTH, '2027-08-01T05:59'), ['rsvp', 'plan', 'open']);
  assert.deepEqual(says(MONTH, '2027-08-01T06:00'), ['editorial', 'after', 'closed']);
  assert.deepEqual(says(MONTH, '2028-01-01T00:30'), ['editorial', 'after', 'closed']);
  // An end date in August counts when it is the later one, and not when it is not.
  assert.deepEqual(says({ ...MONTH, event_end_date: '2027-08-05' }, '2027-08-06T05:59'), ['rsvp', 'plan', 'open']);
  assert.deepEqual(says({ ...MONTH, event_end_date: '2027-08-05' }, '2027-08-06T06:00'), ['editorial', 'after', 'closed']);
  assert.deepEqual(says({ ...MONTH, event_end_date: '2027-07-03' }, '2027-07-20T12:00'), ['rsvp', 'plan', 'open']);
  // A pinned face stays what the couple pinned; the replies are closed all the same.
  assert.deepEqual(says({ ...MONTH, launch_mode: 'manual', manual_phase: 'rsvp' }, '2027-08-05T12:00'), ['rsvp', 'after', 'closed']);
  // A solemn event: replies close at the same moment, and its page never turns into the recap.
  assert.equal(says(MONTH, '2027-07-31T12:00', { ...FACE, solemn: true })[2], 'open');
  assert.equal(says(MONTH, '2027-08-05T12:00', { ...FACE, solemn: true })[2], 'closed');
  assert.equal(solemnAdjustedPhase(eventClock({ event: MONTH, tz: TZ, nowMs: at('2027-08-05T12:00') }).stage, true), solemnAdjustedPhase('editorial', true));
  // The venue's clock: 06:00 in Tokyo is an hour before 06:00 in Manila.
  assert.equal(eventIsOver(MONTH, 'Asia/Tokyo', at('2027-08-01T05:00')), true);
  assert.equal(eventIsOver({ event_date: null }, TZ, at('2030-01-01T12:00')), false);
  // The page asks the same moment for every "is it past?".
  const page = stripComments(readFileSync(join(__dirname, '..', 'app/[slug]/page.tsx'), 'utf8'));
  assert.match(page, /const eventOver = eventIsOver\(event, venueTz\);/);
  for (const use of [/storyDayOver: eventOver,/, /const eventIsPast = eventOver;/, /knownDay \? isAfterTheDay\(knownDay, manilaToday\(\)\) : eventOver/]) assert.match(page, use);
});

test('a chosen day is unchanged: the same answer with the precision, without it, and for an older picked day', () => {
  for (const iso of ['2027-01-05T12:00', '2027-04-02T00:30', '2027-06-29T12:00', '2027-07-01T06:00', '2027-07-02T07:00', '2027-08-01T12:00']) {
    const nowMs = at(iso);
    const plain = eventClock({ event: { event_date: DAY.event_date }, tz: TZ, nowMs });
    for (const p of ['day', null, 'year']) assert.deepEqual(eventClock({ event: { ...DAY, event_date_precision: p }, tz: TZ, nowMs }), plain, `${iso} ${p}`);
  }
  assert.equal(eventClock({ event: DAY, tz: TZ, nowMs: at('2027-07-01T12:00') }).stage, 'event');
  assert.equal(clockRowOf(MONTH).event_date_precision, 'month');
});

test('a "year" row on 1 January is a real celebration of that day: everything opens and ends as on a marked day', () => {
  const marked = { ...NEW_YEAR, event_date_precision: 'day' };
  for (const iso of ['2026-12-31T23:00', '2027-01-01T06:00', '2027-01-01T21:00', '2027-01-02T07:00', '2027-01-20T12:00']) {
    assert.deepEqual(eventClock({ event: NEW_YEAR, tz: TZ, nowMs: at(iso) }), eventClock({ event: marked, tz: TZ, nowMs: at(iso) }), iso);
  }
  assert.equal(eventClock({ event: NEW_YEAR, tz: TZ, nowMs: at('2027-01-01T12:00') }).theDayOpen, true);
  const adds = (precision: string) => afterTheDayAdds({ eventDate: '2027-01-01', eventDatePrecision: precision, todayISO: '2027-01-20' });
  assert.deepEqual(adds('year'), adds('day'));
  assert.equal(adds('year').state, 'open', 'thirty days for the phone’s own photos');
});

test('replies: closed only after the last day it can be, and no opening day is promised from a stand-in', () => {
  const face = { phasesEnabled: true, solemn: false };
  const open = (iso: string) => replyWindow({ ...MONTH, rsvp_ask_config: null }, at(iso), TZ, face);
  for (const iso of ['2027-07-01T12:00', '2027-07-09T12:00', '2027-07-31T23:00']) assert.equal(open(iso).state, 'open', iso);
  const after = open('2027-08-01T06:01');
  assert.deepEqual([after.state, after.reason], ['closed', 'after_the_day']);
  const early = replyWindow({ ...MONTH, rsvp_ask_config: null }, at('2027-02-01T12:00'), TZ, face);
  assert.deepEqual([early.state, early.opensOn], ['not_yet', null]);
  const own = replyWindow({ ...MONTH, std_invitation_launch_date: '2027-05-10', rsvp_ask_config: null }, at('2027-02-01T12:00'), TZ, face);
  assert.equal(own.opensOn, '2027-05-10');
  assert.equal(replyWindow({ ...DAY, rsvp_ask_config: null }, at('2027-02-01T12:00'), TZ, face).opensOn, '2027-04-02');
  assert.equal(replyWindow({ ...DAY, rsvp_ask_config: null }, at('2027-07-09T12:00'), TZ, face).state, 'closed');
  // The couple's own close date still closes.
  const byDate = { ...MONTH, rsvp_ask_config: { repliesClose: 'on_date', repliesCloseOn: '2027-06-01' } };
  assert.equal(replyWindow(byDate, at('2027-06-02T12:00'), TZ, face).state, 'closed');
});

test('the hosts’ own control says the same stage', () => {
  const read = (e: typeof MONTH) => ({ measured: true, eventDate: e.event_date, datePrecision: e.event_date_precision, eventEndDate: null, venueTz: TZ });
  assert.equal(resolveHubStage(read(MONTH), at('2027-07-09T12:00')), 'rsvp');
  assert.equal(resolveHubPhase(read(MONTH), at('2027-07-09T12:00')), 'plan');
  assert.equal(resolveHubStage(read(DAY), at('2027-07-09T12:00')), 'editorial');
  assert.equal(resolveHubPhase(read(DAY), at('2027-07-09T12:00')), 'after');
});

test('guest cameras: "on the day" has not come while there is no day; "now" stays now', () => {
  const gate = (e: { event_date: string | null; event_date_precision: string }, earlyAllowed: boolean, iso: string, windowEnd: string | null = null) =>
    guestCaptureGate({ earlyAllowed, eventDate: e.event_date, eventDatePrecision: e.event_date_precision, eventEndDate: null, windowStart: null, windowEnd, nowMs: at(iso) });
  for (const iso of ['2027-06-30T12:00', '2027-07-01T12:00', '2027-07-09T12:00', '2027-08-01T11:00']) {
    assert.deepEqual(gate(MONTH, false, iso), { state: 'not_open_yet', eventDay: null, opensDay: null }, iso);
    assert.equal(gate(MONTH, true, iso).state, 'open', iso);
  }
  for (const early of [false, true]) assert.equal(gate(MONTH, early, '2027-08-01T12:01').state, 'closed', 'after the month and its twelve hours');
  assert.equal(gate(DECEMBER, true, '2027-12-31T23:00').state, 'open');
  // A stored end counted from the stand-in does not close them early; a later one holds; with a chosen day it is the end.
  const stored = (e: typeof MONTH | typeof DAY, windowEnd: string, iso: string) =>
    guestCaptureGate({ earlyAllowed: true, eventDate: e.event_date, eventDatePrecision: e.event_date_precision, eventEndDate: null, windowEnd, nowMs: at(iso) }).state;
  assert.equal(stored(MONTH, '2027-07-02T11:59:59+08:00', '2027-07-20T12:00'), 'open');
  assert.equal(stored(MONTH, '2027-08-10T11:59:59+08:00', '2027-08-05T12:00'), 'open');
  assert.equal(stored(DAY, '2027-07-02T11:59:59+08:00', '2027-07-02T12:01'), 'closed');
  assert.equal(gate(DAY, false, '2027-07-01T12:00').state, 'open');
  assert.equal(gate(DAY, false, '2027-07-09T12:00').state, 'closed');
  assert.equal(gate({ event_date: null, event_date_precision: 'year' }, false, '2027-07-01T12:00').state, 'open', 'an event with no date is as it was');
});

test('adding photos ends thirty days after the last day it can be', () => {
  const adds = (p: string, todayISO: string) => afterTheDayAdds({ eventDate: '2027-07-01', eventDatePrecision: p, eventEndDate: null, archived: false, todayISO });
  assert.equal(adds('month', '2027-08-30').state, 'no_date');
  assert.ok(addsStillTaken(adds('month', '2027-08-30')));
  assert.equal(adds('month', '2027-08-31').state, 'over');
  assert.equal(afterTheDayAdds({ eventDate: '2027-07-01', eventDatePrecision: 'month', eventEndDate: '2027-08-05', todayISO: '2027-09-04' }).state, 'no_date', 'the later of the two counts');
  assert.equal(adds('day', '2027-09-01').state, 'over');
});

test('a face is kept to the last day it can be: never erased early, never kept for good', () => {
  const cases = [
    ['2027-07-01', 'month', '2027-08-01T11:00', '2027-08-01T12:01'],
    ['2027-01-01', 'year', '2027-01-02T11:00', '2027-01-02T12:01'],
    ['2027-12-01', 'month', '2028-01-01T11:00', '2028-01-01T12:01'],
    ['2028-02-01', 'month', '2028-03-01T11:00', '2028-03-01T12:01'],
    ['2027-07-01', 'day', '2027-07-02T11:00', '2027-07-02T12:01'],
  ] as const;
  for (const [eventDate, eventDatePrecision, before, after] of cases) {
    const row = { eventDate, eventDatePrecision, eventEndDate: null };
    assert.equal(papicHasClosed(row, at(before)), false, `${eventDate} ${eventDatePrecision}`);
    assert.equal(papicHasClosed(row, at(after)), true, `${eventDate} ${eventDatePrecision}`);
    // The one look for more photos sits between the last day and the erasing.
    assert.equal(faceRescanWindowOpen(row, at(before)), true);
    assert.equal(faceRescanWindowOpen(row, at(after)), false);
  }
  // A later end date, or the hosts' own later window, still holds.
  assert.equal(papicHasClosed({ eventDate: '2027-07-01', eventDatePrecision: 'month', eventEndDate: '2027-08-05' }, at('2027-08-06T11:00')), false);
  assert.equal(papicHasClosed({ eventDate: '2027-07-01', eventDatePrecision: 'month', eventEndDate: null, windowEnd: '2027-08-10T11:59:59+08:00' }, at('2027-08-05T12:00')), false);
  assert.equal(papicHasClosed({ eventDate: null, eventDatePrecision: 'year', eventEndDate: null }, at('2030-01-01T12:00')), false);
  const src = readFileSync(join(__dirname, 'face-data-retention.ts'), 'utf8');
  assert.match(src, /events!inner\(event_date, event_date_precision, event_end_date\)/);
  assert.match(src, /faceDataIsPastRetention\(lastPossibleEventDay\(dates\.event_date, dates\.event_date_precision\), dates\.event_end_date, nowMs\)/);
});

test('the last day it can be', () => {
  for (const [iso, p, last] of [
    ['2027-07-01', 'month', '2027-07-31'], ['2027-02-01', 'month', '2027-02-28'], ['2028-02-01', 'month', '2028-02-29'], ['2027-12-01', 'month', '2027-12-31'],
    ['2027-01-01', 'year', '2027-01-01'], ['2027-07-18', 'year', '2027-07-18'], ['2027-07-18', 'day', '2027-07-18'], ['2027-01-01', 'day', '2027-01-01'], ['2027-07-18', null, '2027-07-18'],
  ] as const) assert.equal(lastPossibleEventDay(iso, p), last, `${iso} ${p}`);
  assert.equal(lastPossibleEventDay(null, 'month'), null);
});

test('every list of columns carries the precision, and every caller hands it over', () => {
  for (const list of [EVENT_CLOCK_COLUMNS, REPLY_WINDOW_EVENT_COLUMNS, GUEST_CAPTURE_GATE_COLUMNS, AFTER_THE_DAY_ADD_COLUMNS]) assert.match(list, /\bevent_date_precision\b/);
  const web = join(__dirname, '..');
  const files = ['app', 'lib'].flatMap((d) => (readdirSync(join(web, d), { recursive: true }) as string[]).map((f) => `${d}/${f}`))
    .filter((f) => /\.tsx?$/.test(f) && !/\.test\.tsx?$/.test(f) && f !== 'lib/lifecycle-stage.ts');
  let calls = 0;
  const without: string[] = [];
  for (const f of files) {
    const raw = readFileSync(join(web, f), 'utf8');
    if (!raw.includes('getLifecyclePhase(')) continue;
    const src = stripComments(raw);
    for (const m of src.matchAll(/\bgetLifecyclePhase\(/g)) {
      let depth = 0;
      let i = m.index + m[0].length - 1;
      do {
        if (src[i] === '(') depth += 1;
        if (src[i] === ')') depth -= 1;
        i += 1;
      } while (depth > 0 && i < src.length);
      calls += 1;
      // `lastPossibleEventDay` has already read the precision: its answer is a real day, handed over as one.
      if (!/precision|'day'\)$/i.test(src.slice(m.index, i))) without.push(`${f}: ${src.slice(m.index, i).replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.ok(calls >= 10, `only ${calls} calls were read`);
  assert.deepEqual(without, []);
  assert.equal(getLifecyclePhase('2027-07-01', TZ, null, at('2027-07-01T12:00'), null, null, 'month'), 'rsvp');
});

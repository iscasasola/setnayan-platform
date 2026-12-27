/**
 * 📅 The Day starts from a day the hosts chose.
 *
 * With a month or a year picked, `events.event_date` holds the first day of it (`event_date_precision`). That stand-in
 * opens the Invitation as it always did, and nothing else: no Day, no story, no end of replies, no address, no guest
 * cameras, and nothing is erased by it. A chosen day behaves exactly as before.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { EVENT_CLOCK_COLUMNS, clockRowOf, eventClock, theDayInstantsOf } from './event-clock';
import { getLifecyclePhase } from './lifecycle-stage';
import { REPLY_WINDOW_EVENT_COLUMNS, replyWindow } from './reply-window';
import { resolveHubPhase, resolveHubStage } from './event-hub-control';
import { GUEST_CAPTURE_GATE_COLUMNS, guestCaptureGate } from './papic-guest-window';
import { AFTER_THE_DAY_ADD_COLUMNS, addsStillTaken, afterTheDayAdds } from './after-the-day-adds';
import { faceRescanWindowOpen, papicHasClosed } from './face-selfie-lifetime';
import { stripComments } from './strip-comments';

const TZ = 'Asia/Manila';
const at = (iso: string) => Date.parse(`${iso}:00+08:00`);
const MONTH = { event_date: '2027-07-01', event_date_precision: 'month' };
const YEAR = { event_date: '2027-01-01', event_date_precision: 'year' };
const DAY = { event_date: '2027-07-01', event_date_precision: 'day' };
/** Noon on the stand-in day · the next morning · a week after · months after. */
const PASSING = ['2027-01-01T12:00', '2027-01-02T09:00', '2027-07-01T12:00', '2027-07-02T09:00', '2027-07-09T12:00', '2027-12-30T12:00'].map(at);

test('the clock: a month or a year opens no Day and tells no story; the Invitation opens as it did', () => {
  for (const e of [MONTH, YEAR]) {
    for (const nowMs of PASSING) {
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
  assert.equal(month('2028-01-01T00:30'), 'rsvp', 'nothing open goes back');
  // The couple's own opening date still decides, and a pin still wins.
  assert.equal(eventClock({ event: { ...MONTH, std_invitation_launch_date: '2027-05-10' }, tz: TZ, nowMs: at('2027-05-09T12:00') }).stage, 'save_the_date');
  assert.equal(eventClock({ event: { ...MONTH, launch_mode: 'manual', manual_phase: 'event' }, tz: TZ, nowMs: at('2027-05-09T12:00') }).stage, 'event');
  // Closing the day out by hand still closes it.
  assert.equal(eventClock({ event: { ...MONTH, cleared_at: '2027-07-02T00:00:00Z' }, tz: TZ, nowMs: at('2027-07-05T12:00') }).menu, 'after');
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

test('replies: never closed by a stand-in, and no opening day is promised from it', () => {
  const face = { phasesEnabled: true, solemn: false };
  for (const e of [MONTH, YEAR]) {
    for (const nowMs of PASSING.filter((n) => n >= at('2027-07-01T00:00'))) assert.equal(replyWindow({ ...e, rsvp_ask_config: null }, nowMs, TZ, face).state, 'open');
  }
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
    guestCaptureGate({ earlyAllowed, eventDate: e.event_date, eventDatePrecision: e.event_date_precision, windowStart: null, windowEnd, nowMs: at(iso) });
  for (const iso of ['2027-06-30T12:00', '2027-07-01T12:00', '2027-07-09T12:00']) {
    assert.deepEqual(gate(MONTH, false, iso), { state: 'not_open_yet', eventDay: null, opensDay: null }, iso);
    assert.equal(gate(MONTH, true, iso).state, 'open', iso);
  }
  assert.equal(gate(DAY, false, '2027-07-01T12:00').state, 'open');
  assert.equal(gate(DAY, false, '2027-07-09T12:00').state, 'closed');
  assert.equal(gate({ event_date: null, event_date_precision: 'year' }, false, '2027-07-01T12:00').state, 'open', 'an event with no date is as it was');
  assert.equal(gate(MONTH, true, '2027-07-09T12:00', '2027-07-02T11:59:59+08:00').state, 'closed', 'the hosts’ own end still ends it');
});

test('adding photos after the day is counted from a chosen day only', () => {
  const adds = (p: string, todayISO: string) => afterTheDayAdds({ eventDate: '2027-07-01', eventDatePrecision: p, eventEndDate: null, archived: false, todayISO });
  assert.equal(adds('month', '2027-09-01').state, 'no_date');
  assert.ok(addsStillTaken(adds('month', '2027-09-01')));
  assert.equal(adds('day', '2027-09-01').state, 'over');
});

test('nothing about a face is erased by a stand-in day', () => {
  for (const [eventDate, eventDatePrecision] of [['2027-07-01', 'month'], ['2027-01-01', 'year']] as const) {
    const row = { eventDate, eventDatePrecision, eventEndDate: null, windowEnd: '2027-07-02T11:59:59+08:00' };
    assert.equal(papicHasClosed(row, at('2028-07-09T12:00')), false);
    assert.equal(faceRescanWindowOpen(row, at('2027-07-02T08:00')), false);
  }
  assert.equal(papicHasClosed({ eventDate: '2027-07-01', eventDatePrecision: 'day', eventEndDate: null }, at('2027-07-09T12:00')), true);
  const src = readFileSync(join(__dirname, 'face-data-retention.ts'), 'utf8');
  assert.match(src, /events!inner\(event_date, event_date_precision, event_end_date\)/);
  const skip = src.indexOf('if (dates.event_date && !knownEventDay(dates.event_date, dates.event_date_precision))');
  assert.ok(skip > 0 && skip < src.indexOf('const past = faceDataIsPastRetention('), 'asked before anything is counted');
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
      if (!/precision/i.test(src.slice(m.index, i))) without.push(`${f}: ${src.slice(m.index, i).replace(/\s+/g, ' ').slice(0, 120)}`);
    }
  }
  assert.ok(calls >= 10, `only ${calls} calls were read`);
  assert.deepEqual(without, []);
  assert.equal(getLifecyclePhase('2027-07-01', TZ, null, at('2027-07-01T12:00'), null, null, 'month'), 'rsvp');
});

/**
 * Unit suite for the honest day-of clock. Invariants: with a run-of-show we count
 * down to the next block + hours left in the couple's program; with no blocks we
 * degrade to an honest T-band elapsed and never fabricate a vendor service end.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { deriveDayOfClock, floorClockWords, formatDuration } from './vendor-dayof-countdown';
import type { RunOfShowBlock } from './run-of-show';

const now = new Date('2026-07-16T10:00:00+08:00');

function block(p: Partial<RunOfShowBlock>): RunOfShowBlock {
  return {
    block_id: p.block_id ?? 'b1',
    label: p.label ?? 'Block',
    start_at: p.start_at ?? '2026-07-16T10:00:00+08:00',
    end_at: p.end_at ?? null,
    location: p.location ?? null,
    run_state: p.run_state ?? 'upcoming',
    actual_start_at: p.actual_start_at ?? null,
  };
}

test('program mode: counts down to the next upcoming block', () => {
  const blocks = [
    block({ block_id: 'a', label: 'Ceremony', start_at: '2026-07-16T09:00:00+08:00', run_state: 'done' }),
    block({ block_id: 'b', label: 'Grand Entrance', start_at: '2026-07-16T10:45:00+08:00', run_state: 'upcoming' }),
  ];
  const c = deriveDayOfClock(blocks, now);
  assert.equal(c.mode, 'program');
  if (c.mode === 'program') {
    assert.equal(c.minutesToNext, 45);
    assert.equal(c.nextLabel, 'Grand Entrance');
    assert.equal(c.allDone, false);
  }
});

test('program mode: hours left counts to the last block end', () => {
  const blocks = [
    block({ block_id: 'a', start_at: '2026-07-16T09:00:00+08:00', end_at: '2026-07-16T10:00:00+08:00', run_state: 'done' }),
    block({ block_id: 'b', start_at: '2026-07-16T11:00:00+08:00', end_at: '2026-07-16T13:00:00+08:00', run_state: 'upcoming' }),
  ];
  const c = deriveDayOfClock(blocks, now);
  if (c.mode === 'program') {
    // last end = 13:00, now = 10:00 → 3.0h
    assert.equal(c.hoursLeftInProgram, 3);
  } else {
    assert.fail('expected program mode');
  }
});

test('program mode: never negative when the program has passed', () => {
  const blocks = [
    block({ block_id: 'a', start_at: '2026-07-16T06:00:00+08:00', end_at: '2026-07-16T08:00:00+08:00', run_state: 'done' }),
  ];
  const c = deriveDayOfClock(blocks, now);
  if (c.mode === 'program') {
    assert.equal(c.hoursLeftInProgram, 0);
    assert.equal(c.minutesToNext, null); // nothing upcoming
  } else {
    assert.fail('expected program mode');
  }
});

test('program mode: allDone when every block is done', () => {
  const blocks = [block({ block_id: 'a', run_state: 'done', start_at: '2026-07-16T08:00:00+08:00' })];
  const c = deriveDayOfClock(blocks, now);
  if (c.mode === 'program') assert.equal(c.allDone, true);
  else assert.fail('expected program mode');
});

test('tband mode: no blocks → honest elapsed, never a fake end', () => {
  const c = deriveDayOfClock([], now);
  assert.equal(c.mode, 'tband');
  if (c.mode === 'tband') {
    // default anchor = now - 60m → 60m elapsed
    assert.equal(c.minutesElapsed, 60);
  }
});

test('tband mode: honors an explicit anchor and clamps at 0', () => {
  const anchorFuture = new Date('2026-07-16T10:30:00+08:00'); // after now
  const c = deriveDayOfClock([], now, anchorFuture);
  if (c.mode === 'tband') assert.equal(c.minutesElapsed, 0);
  else assert.fail('expected tband mode');
});

test('formatDuration renders H/M compactly', () => {
  assert.equal(formatDuration(135), '2h 15m');
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(0), '0m');
  assert.equal(formatDuration(-5), '0m');
});

test('the launched console counts real minutes, not a timezone offset', () => {
  // Same root cause as the host desk: `start_at` is the venue's wall clock and
  // `now` is a real instant, so they must not be subtracted directly.
  const clock = deriveDayOfClock(
    [
      {
        block_id: 'b',
        label: 'Ceremony',
        start_at: '2026-12-18T14:30:00.000Z', // 2:30 PM at the venue
        end_at: null,
        location: null,
        run_state: 'upcoming',
        actual_start_at: null,
      },
    ],
    new Date('2026-12-18T06:00:00.000Z'), // 2 PM at the venue
  );
  assert.equal(clock.mode, 'program');
  if (clock.mode === 'program') assert.equal(clock.minutesToNext, 30);
});

// ── "Now" is a part somebody started (29 Dec 2026, found by the whole-event walk) ──
const says = (...blocks: RunOfShowBlock[]) => {
  const c = deriveDayOfClock(blocks, now);
  assert.ok(c.mode === 'program');
  return floorClockWords(c);
};
const ceremony = (run_state: RunOfShowBlock['run_state']) =>
  block({ block_id: 'a', label: 'Ceremony', start_at: '2026-07-16T09:30:00+08:00', run_state });
const dinner = (hour: string) => block({ block_id: 'b', label: 'Dinner', start_at: `2026-07-16T${hour}:00+08:00` });

test('a part past its time that nobody started is "Due to start", never "Now"', () => {
  assert.deepEqual(says(ceremony('upcoming'), dinner('11:00')), { lead: 'Due to start', label: 'Ceremony', next: null });
  assert.equal(says(block({ label: 'Ceremony' }))?.lead, 'Due to start', 'on the very minute too');
});

test('a started part is "Now", with what comes after it', () => {
  assert.deepEqual(says(ceremony('live'), dinner('10:45')), { lead: 'Now', label: 'Ceremony', next: 'Next: Dinner, in 45m' });
  assert.deepEqual(says(ceremony('live'), dinner('09:50')), { lead: 'Now', label: 'Ceremony', next: 'Next: Dinner, due to start' });
  assert.deepEqual(says(ceremony('live')), { lead: 'Now', label: 'Ceremony', next: null }, 'the last part');
});

test('before its time a part counts down, and with nothing left there is nothing to lead with', () => {
  assert.deepEqual(says(ceremony('done'), dinner('10:45')), { lead: 'in 45m', label: 'Dinner', next: null });
  assert.equal(says(ceremony('done')), null);
});

test('the clock counts this day’s program: a line on another day is not how long tonight runs', () => {
  const read = (at: Date, ...blocks: RunOfShowBlock[]) => {
    const c = deriveDayOfClock(blocks, at);
    assert.ok(c.mode === 'program');
    return [c.nextLabel, c.hoursLeftInProgram];
  };
  const tonight = block({ block_id: 'a', label: 'Dinner', start_at: '2026-07-16T18:00:00Z', end_at: '2026-07-16T20:00:00Z' });
  const sendOff = block({ block_id: 'b', label: 'Send-off', start_at: '2026-07-17T01:00:00Z', end_at: '2026-07-17T01:30:00Z' });
  const brunch = block({ block_id: 'c', label: 'Brunch', start_at: '2026-07-17T10:00:00Z', end_at: '2026-07-17T12:00:00Z' });
  const leftBehind = block({ block_id: 'd', label: 'Old dinner', start_at: '2027-01-19T18:30:00Z', end_at: '2027-01-19T19:15:00Z' });
  const fitting = block({ block_id: 'e', label: 'Fitting', start_at: '2026-06-01T09:00:00Z' });
  // The part after midnight still ends tonight; the next day's brunch and the lines of other months don't count.
  assert.deepEqual(read(now, fitting, tonight, sendOff, brunch, leftBehind), ['Dinner', 15.5]);
  // After midnight it is still that night.
  assert.deepEqual(read(new Date('2026-07-17T00:30:00+08:00'), { ...tonight, run_state: 'done' }, sendOff, brunch), ['Send-off', 1]);
  // The day before: what comes first, and no hours of a program that has not begun.
  assert.deepEqual(read(new Date('2026-07-15T10:00:00+08:00'), tonight, leftBehind), ['Dinner', null]);
  // The day after: the program that was, never the line in January.
  assert.deepEqual(read(new Date('2026-07-19T10:00:00+08:00'), { ...tonight, run_state: 'done' }, leftBehind), [null, 0]);
  // An end time a week off is a wrong end time, not a program of 170 hours.
  assert.deepEqual(read(now, { ...tonight, end_at: '2026-07-23T20:00:00Z' }), ['Dinner', null]);
});

test('a part somebody started stays on the clock into the next morning', () => {
  const c = deriveDayOfClock(
    [
      block({ block_id: 'a', label: 'Dancing', start_at: '2026-07-15T22:00:00Z', run_state: 'live' }),
      block({ block_id: 'b', label: 'Brunch', start_at: '2026-07-16T11:00:00Z' }),
    ],
    now,
  );
  assert.ok(c.mode === 'program');
  assert.deepEqual([c.currentLabel, c.nextLabel], ['Dancing', 'Brunch']);
});

// ── Whose morning is it? A part before six closes last night or opens today, by what stands around it ──
const at = (day: string, time: string, end?: string) =>
  block({ block_id: `${day} ${time}`, label: `${day.slice(8)} ${time}`, start_at: `${day}T${time}:00Z`, end_at: end ? `${day}T${end}:00Z` : null });
const read = (when: string, ...blocks: RunOfShowBlock[]) => {
  const c = deriveDayOfClock(blocks, new Date(`${when}:00+08:00`));
  assert.ok(c.mode === 'program');
  return [c.nextLabel, c.minutesToNext, c.hoursLeftInProgram];
};
const done = (b: RunOfShowBlock): RunOfShowBlock => ({ ...b, run_state: 'done' });
const [D0, D1, D2] = ['2026-07-15', '2026-07-16', '2026-07-17'];

test('a day that begins at 4 AM is that day’s, all of it', () => {
  const day = [at(D1, '04:00'), at(D1, '05:00'), at(D1, '08:00'), at(D1, '15:00'), at(D1, '22:00')];
  assert.deepEqual(read(`${D1}T04:30`, done(day[0]!), ...day.slice(1)), ['16 05:00', 30, 17.5]);
  assert.deepEqual(read(`${D1}T03:00`, ...day), ['16 04:00', 60, 19]);
});

test('a send-off at 1 AM closes the evening before it', () => {
  const night = [at(D1, '15:00'), at(D1, '19:00'), at(D1, '23:00')].map(done);
  assert.deepEqual(read(`${D2}T00:30`, ...night, at(D2, '01:00')), ['17 01:00', 30, 0.5]);
  // Running late with nothing after it: still that night, and no hours are made up.
  assert.deepEqual(read(`${D2}T01:20`, ...night, at(D2, '01:00')), ['17 01:00', -20, 0]);
});

test('two days: the send-off ends day one, make-up opens day two', () => {
  const one = [at(D1, '15:00'), at(D1, '19:00', '23:00')].map(done);
  const two = [at(D2, '04:00'), at(D2, '08:00'), at(D2, '21:00')];
  assert.deepEqual(read(`${D2}T00:30`, ...one, at(D2, '01:00'), ...two), ['17 01:00', 30, 0.5]);
  assert.deepEqual(read(`${D2}T04:30`, ...one, done(at(D2, '01:00')), done(two[0]!), ...two.slice(1)), ['17 08:00', 210, 16.5]);
  // Nobody pressed "done" on the send-off: once day two has begun, day two is what counts.
  assert.deepEqual(read(`${D2}T04:30`, ...one, at(D2, '01:00'), done(two[0]!), ...two.slice(1)), ['17 08:00', 210, 16.5]);
});

test('an evening without end times still keeps its send-off, and a crew packing up at 3 stays with the night', () => {
  const dinner = done(at(D1, '19:00'));
  assert.deepEqual(read(`${D2}T00:30`, dinner, at(D2, '01:00'), at(D2, '10:00')), ['17 01:00', 30, 0.5]);
  assert.deepEqual(read(`${D2}T02:50`, dinner, done(at(D2, '01:00', '02:30')), at(D2, '03:00', '04:00'), at(D2, '10:00')), ['17 03:00', 10, 1.2]);
});

test('a rehearsal the day before does not take the event day’s first parts', () => {
  const rehearsal = at(D0, '15:00', '17:00');
  const day = [at(D1, '04:00'), at(D1, '05:00'), at(D1, '08:00'), at(D1, '22:00')];
  assert.deepEqual(read(`${D1}T03:30`, rehearsal, ...day), ['16 04:00', 30, 18.5]);
  assert.deepEqual(read(`${D1}T04:30`, rehearsal, done(day[0]!), ...day.slice(1)), ['16 05:00', 30, 17.5]);
  // The same with nothing planned after the early parts.
  assert.deepEqual(read(`${D1}T03:30`, rehearsal, day[0]!, day[1]!), ['16 04:00', 30, 1.5]);
  // On the rehearsal day itself, the event day is not counted into it.
  assert.deepEqual(read(`${D0}T15:30`, done(rehearsal), ...day)[2], 1.5);
});

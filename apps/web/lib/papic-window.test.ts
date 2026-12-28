/**
 * Unit suite for the Papic capture-window resolver (Node built-in test runner,
 * run via tsx — `pnpm test:unit`).
 *
 * The load-bearing invariants (owner 2026-06-26):
 *   • DAYS is calendar-inclusive (Mon→Fri = 5) — it sets the bill multiplier.
 *   • travel = free range, day 1 → end of trip.
 *   • non-travel = end PINNED to event_date: may extend BEFORE, never AFTER.
 *   • a NULL stored window falls back to legacy single-day (1 day, anchored).
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  inclusiveDays,
  resolvePapicWindow,
  resolveStoredWindow,
  manilaDate,
  manilaCaptureCloseIso,
  isTravelEventType,
} from './papic-window';

test('inclusiveDays counts calendar-inclusive, floored at 1', () => {
  assert.equal(inclusiveDays('2026-06-12', '2026-06-12'), 1);
  assert.equal(inclusiveDays('2026-06-12', '2026-06-14'), 3);
  assert.equal(inclusiveDays('2026-06-08', '2026-06-12'), 5); // Mon→Fri
  // Reversed / garbage inputs never go below 1.
  assert.equal(inclusiveDays('2026-06-14', '2026-06-12'), 1);
  assert.equal(inclusiveDays(null, '2026-06-12'), 1);
});

test('travel: free range, day 1 → end of trip, days = full span', () => {
  const r = resolvePapicWindow({
    eventType: 'travel',
    eventDate: '2026-07-01', eventDatePrecision: 'day', eventEndDate: null, // ignored for travel
    startDate: '2026-07-10',
    startTime: '09:00',
    endDate: '2026-07-15',
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.window.days, 6);
    assert.equal(r.window.startDate, '2026-07-10');
    assert.equal(r.window.endDate, '2026-07-15');
    assert.match(r.window.startIso, /2026-07-10T09:00:00\+08:00/);
    assert.equal(r.window.endIso, manilaCaptureCloseIso('2026-07-15'));
  }
});

test('travel: end before start is rejected', () => {
  const r = resolvePapicWindow({
    eventType: 'travel',
    eventDate: null, eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-07-15',
    endDate: '2026-07-10',
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.error, 'start_after_end');
});

test('wedding: a same-day window is 1 day, end pinned to event_date', () => {
  const r = resolvePapicWindow({
    eventType: 'wedding',
    eventDate: '2026-12-20', eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-12-20',
    startTime: '14:00',
    endDate: '2026-12-25', // must be ignored — end is pinned
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.window.days, 1);
    assert.equal(r.window.endDate, '2026-12-20');
    assert.equal(r.window.endIso, manilaCaptureCloseIso('2026-12-20'));
  }
});

test('wedding: extending BEFORE the event day adds days', () => {
  const r = resolvePapicWindow({
    eventType: 'wedding',
    eventDate: '2026-12-20', eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-12-18', // capture the prep two days early
  });
  assert.ok(r.ok);
  if (r.ok) {
    assert.equal(r.window.days, 3); // 18, 19, 20 inclusive
    assert.equal(r.window.endDate, '2026-12-20');
  }
});

test('wedding: starting AFTER the event day is rejected (cannot cover it)', () => {
  const r = resolvePapicWindow({
    eventType: 'wedding',
    eventDate: '2026-12-20', eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-12-21',
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.error, 'end_after_event_date');
});

test('non-travel without an event_date errors', () => {
  const r = resolvePapicWindow({
    eventType: 'birthday',
    eventDate: null, eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-12-18',
  });
  assert.equal(r.ok, false);
  if (!r.ok) assert.equal(r.error, 'missing_event_date');
});

test('birthday (anchored, non-wedding) behaves like wedding — end pinned', () => {
  const r = resolvePapicWindow({
    eventType: 'birthday',
    eventDate: '2026-09-09', eventDatePrecision: 'day', eventEndDate: null,
    startDate: '2026-09-09',
  });
  assert.ok(r.ok);
  if (r.ok) assert.equal(r.window.days, 1);
});

test('resolveStoredWindow: window set → inclusive days', () => {
  const w = resolveStoredWindow({
    windowStart: '2026-07-10T09:00:00+08:00',
    // A row written BEFORE the twelve-hour tail shipped — the shape the
    // migration has not reached yet. It must still read as six days, or a
    // legacy event's price label moves the moment this file changes.
    windowEnd: '2026-07-15T23:59:59+08:00',
    // The day lies inside the window the hosts chose, so the window reads as they stored it.
    eventDate: '2026-07-12', eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding',
  });
  assert.equal(w.days, 6);
  assert.equal(w.endDate, '2026-07-15');
  assert.equal(w.startIso, '2026-07-10T09:00:00+08:00');
});

test('resolveStoredWindow: a window written WITH the tail reads the same days', () => {
  const w = resolveStoredWindow({
    windowStart: '2026-07-10T09:00:00+08:00',
    windowEnd: manilaCaptureCloseIso('2026-07-15'),
    // The day lies inside the window the hosts chose, so the window reads as they stored it.
    eventDate: '2026-07-12', eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding',
  });
  assert.equal(w.days, 6, 'the close instant added a phantom day to every label');
  assert.equal(w.endDate, '2026-07-15');
});

test('🔑 resolveStoredWindow: no window → SIX MONTHS before the event, not one day', () => {
  // THIS TEST USED TO ASSERT `days === 1`, and that assertion was the bug
  // written down as a requirement. A couple who never opened the window picker
  // got a camera valid for the wedding day alone — so the engagement shoot, the
  // fittings and the whole week before were refused. Worse, a one-day window
  // writes the SAME date into valid_from and valid_until, which is what
  // collapsed six of thirteen production seats to a zero-width window.
  //
  // Owner 2026-08-07: "let them use the papic service up to 6 months away from
  // the event itself."
  const w = resolveStoredWindow({
    windowStart: null,
    windowEnd: null,
    eventDate: '2026-12-20', eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding',
  });
  assert.equal(manilaDate(w.startIso), '2026-06-20', 'default start is 6 months before');
  assert.equal(
    w.endIso,
    manilaCaptureCloseIso('2026-12-20'),
    'still ends on the event day — plus the owner’s twelve-hour tail (2026-09-22)',
  );
  assert.equal(w.endDate, '2026-12-20', 'the last DAY is still the event day');
  assert.ok(w.days > 180, `default window collapsed to ${w.days} days`);
  assert.notEqual(
    manilaDate(w.startIso),
    manilaDate(w.endIso),
    'start and end on the same date is the zero-width window that refused every shot',
  );
});

test('resolveStoredWindow: no window + no date → 1 day, null bounds', () => {
  const w = resolveStoredWindow({ windowStart: null, windowEnd: null, eventDate: null, eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding' });
  assert.equal(w.days, 1);
  assert.equal(w.startIso, null);
  assert.equal(w.endIso, null);
  assert.equal(w.endDate, null);
});

test('isTravelEventType is case-insensitive', () => {
  assert.equal(isTravelEventType('travel'), true);
  assert.equal(isTravelEventType('Travel'), true);
  assert.equal(isTravelEventType('wedding'), false);
  assert.equal(isTravelEventType(null), false);
});

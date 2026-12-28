/**
 * 📅 PAPIC RUNS AT MOST SIX MONTHS BEFORE THE EVENT (owner 13 Dec 2026, verbatim: *"Papic can only run 6 months before
 * the target event date as a bundle. So they can shoot up to 6 months before the event. Anything before that, they can
 * add it manually: any photos or preparations prior the 6 months."*).
 *
 * ONE resolver (`papicCaptureFloor`), asked by the guest gate (also with "On — everyone, now"), the chapter path of the
 * guest lane, the stored window, and — the other way round — never by a file the host adds by hand.
 *
 * ⚠ The live event: hub `cale-ice`, a bridal shower on 13 Dec and the wedding on 18 Dec 2026, early capture ON. Its
 * floor is 18 Jun 2026, far behind it: the last tests here hold that NOTHING about its cameras changes.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { guestCaptureGate } from './papic-guest-window';
import { beforePapicFloor, earliestCaptureDate, papicCaptureFloor, resolveStoredWindow, seatWindowRefusal } from './papic-window';
import { papicFloorLine, papicGuestCamerasLine } from './papic-guest-cameras-line';

const ms = (iso: string) => Date.parse(iso);

test('the floor is the event date minus six CALENDAR months, at 00:00 Manila', () => {
  assert.deepEqual(papicCaptureFloor('2026-12-18'), { day: '2026-06-18', startMs: ms('2026-06-18T00:00:00+08:00') });
  // 00:00 Manila is 16:00 UTC the day before: a UTC boundary would open the cameras eight hours late.
  assert.equal(papicCaptureFloor('2026-12-18')!.startMs, ms('2026-06-17T16:00:00Z'));
});

test('month-end edges clamp to the shorter month', () => {
  assert.equal(earliestCaptureDate('2028-08-31'), '2028-02-29', 'a leap year');
  assert.equal(earliestCaptureDate('2027-08-31'), '2027-02-28', 'not a leap year');
  assert.equal(earliestCaptureDate('2027-03-31'), '2026-09-30');
  assert.equal(earliestCaptureDate('2027-05-31'), '2026-11-30', 'across a year');
  assert.equal(earliestCaptureDate('2027-01-15'), '2026-07-15');
});

test('no readable date → no floor (fail open, like the gates)', () => {
  assert.equal(papicCaptureFloor(null), null);
  assert.equal(papicCaptureFloor('garbage'), null);
  assert.equal(beforePapicFloor(null, 0), false);
});

test('"On — everyone, now" does not open the cameras before the floor, and says the day they open', () => {
  const g = (iso: string) => guestCaptureGate({ earlyAllowed: true, eventDate: '2027-08-31', eventDatePrecision: 'day', eventEndDate: null, nowMs: ms(iso) });
  assert.deepEqual(g('2027-02-27T23:59:59+08:00'), { state: 'not_open_yet', eventDay: '2027-08-31', opensDay: '2027-02-28' });
  assert.equal(g('2026-12-13T12:00:00+08:00').state, 'not_open_yet', 'eight and a half months out');
  assert.equal(g('2027-02-28T00:00:00+08:00').state, 'open', 'the floor itself is open');
});

test('switch OFF is unchanged: the event day, and its opening day is the event day', () => {
  const gate = guestCaptureGate({ earlyAllowed: false, eventDate: '2027-08-31', eventDatePrecision: 'day', eventEndDate: null, nowMs: ms('2027-05-01T12:00:00+08:00') });
  assert.deepEqual(gate, { state: 'not_open_yet', eventDay: '2027-08-31', opensDay: '2027-08-31' });
});

test('the host copy: the computed floor date, the six months, and Memories', () => {
  const now = ms('2026-12-13T12:00:00+08:00');
  assert.equal(
    papicFloorLine('2027-02-28', now),
    'Cameras can open from Sun 28 Feb 2027, 6 months before your event. Older photos? Add them in Memories.',
  );
  const line = papicGuestCamerasLine({ live: true, early: true }, { eventDate: '2027-08-31', eventDatePrecision: 'day', eventEndDate: null, windowStart: null, windowEnd: null }, now);
  assert.equal(line, papicFloorLine('2027-02-28', now));
});

test('a stored window start earlier than the floor reads AS the floor', () => {
  const w = resolveStoredWindow({ windowStart: '2026-01-01T00:00:00+08:00', windowEnd: '2026-12-19T12:00:00+08:00', eventDate: '2026-12-18', eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding' });
  assert.equal(w.startIso, '2026-06-18T00:00:00+08:00');
  assert.equal(w.startDate, '2026-06-18');
  const ok = resolveStoredWindow({ windowStart: '2026-09-01T00:00:00+08:00', windowEnd: '2026-12-19T12:00:00+08:00', eventDate: '2026-12-18', eventDatePrecision: 'day', eventEndDate: null, eventType: 'wedding' });
  assert.equal(ok.startIso, '2026-09-01T00:00:00+08:00', 'a start inside the six months is kept as stored');
});

test('a hand-added file is never held back by the window start; a camera is; the end still closes both', () => {
  assert.equal(seatWindowRefusal('not_started', 'upload'), null);
  assert.equal(seatWindowRefusal('not_started', 'camera'), 'capture_not_started');
  assert.equal(seatWindowRefusal('closed', 'upload'), 'capture_window_closed');
  assert.equal(seatWindowRefusal('open', 'camera'), null);
});

test('🔒 cale-ice (shower 13 Dec, wedding 18 Dec 2026, early ON): nothing about its cameras changes', () => {
  const eventDate = '2026-12-18';
  assert.equal(papicCaptureFloor(eventDate)!.day, '2026-06-18', 'the floor is six months behind the event');
  for (const iso of ['2026-12-13T19:00:00+08:00', '2026-12-13T23:59:00+08:00', '2026-12-16T09:00:00+08:00', '2026-12-18T15:00:00+08:00']) {
    assert.equal(beforePapicFloor(eventDate, ms(iso)), false, iso);
    assert.equal(guestCaptureGate({ earlyAllowed: true, eventDate, eventDatePrecision: 'day', eventEndDate: null, nowMs: ms(iso) }).state, 'open', `early ON at ${iso}`);
  }
  // The day-of switch keeps its own day, exactly as before.
  assert.equal(guestCaptureGate({ earlyAllowed: false, eventDate, eventDatePrecision: 'day', eventEndDate: null, nowMs: ms('2026-12-13T19:00:00+08:00') }).state, 'not_open_yet');
  assert.equal(guestCaptureGate({ earlyAllowed: false, eventDate, eventDatePrecision: 'day', eventEndDate: null, nowMs: ms('2026-12-18T15:00:00+08:00') }).state, 'open');
});

test('wiring: the routes enforce the same floor the page shows', () => {
  const lane = readFileSync(join(process.cwd(), 'lib/papic-upload/guest-lane.server.ts'), 'utf8');
  const chapter = lane.slice(lane.indexOf('async function chapterGate('));
  assert.ok(chapter.indexOf('floorRefusal(') > 0 && chapter.indexOf('floorRefusal(') < chapter.indexOf('papicChapterRefusal('), 'a chapter could open a camera before the floor');
  const record = readFileSync(join(process.cwd(), 'app/papic/actions.ts'), 'utf8');
  const route = readFileSync(join(process.cwd(), 'app/api/upload/route.ts'), 'utf8');
  assert.match(record, /seatWindowRefusal\(/);
  assert.match(route, /seatWindowRefusal\(/);
});

/**
 * A seat keeps the dates its camera was made with; the event's day may move after that. The shutter, the upload and the
 * camera's page ask one function (`seatWindowNow`, through `seatCameraWindow`), which also counts the event as it is
 * today: a camera made before the day was chosen, or before it moved, works on the day itself.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { stripComments } from './strip-comments';
import { captureWindowState, laterClose, resolvePapicWindow, resolveStoredWindow, seatWindowNow, type PapicWindowEvent } from './papic-window';
import { guestCaptureGate } from './papic-guest-window';

const code = (p: string) => stripComments(readFileSync(join(import.meta.dirname, '..', p), 'utf8'));
type Ev = { event_date: string | null; event_date_precision: string | null; event_end_date: string | null; papic_window_start: string | null; papic_window_end: string | null };
const ev = (event_date: string | null, event_date_precision: string | null = 'day', start: string | null = null, end: string | null = null, event_end_date: string | null = null): Ev => ({
  event_date, event_date_precision, event_end_date, papic_window_start: start, papic_window_end: end,
});
/** The dates a seat is given when its camera is made (`valid_from` is a DATE). */
const made = (e: Ev) => {
  const w = resolveStoredWindow({ windowStart: e.papic_window_start, windowEnd: e.papic_window_end, eventDate: e.event_date, eventDatePrecision: e.event_date_precision, eventEndDate: e.event_end_date });
  return { validFrom: w.startDate, validUntil: w.endIso };
};
const at = (day: string, time = '21:00') => Date.parse(`${day}T${time}:00+08:00`);
const state = (seat: ReturnType<typeof made>, e: PapicWindowEvent, ms: number) => {
  const w = seatWindowNow(seat, e);
  return captureWindowState(w.validFrom, w.validUntil, ms);
};

test('a camera made while only July was picked shoots on 18 July at 21:00, once that day is chosen', () => {
  const oldStamp = { validFrom: '2027-01-01', validUntil: '2027-07-02T11:59:59+08:00' }; // as seats were written until now
  const now = ev('2027-07-18');
  assert.equal(captureWindowState(oldStamp.validFrom, oldStamp.validUntil, at('2027-07-18')), 'closed', 'the seat alone says closed');
  assert.equal(state(oldStamp, now, at('2027-07-18')), 'open');
  assert.equal(state(oldStamp, now, at('2027-07-19', '11:59')), 'open', 'and the twelve hours after it');
  assert.equal(state(oldStamp, now, at('2027-07-19', '12:01')), 'closed');
  // While only the month is picked it stays open through the month.
  assert.equal(state(oldStamp, ev('2027-07-01', 'month'), at('2027-07-20')), 'open');
  assert.equal(state(oldStamp, ev('2027-07-01', 'month'), at('2027-08-01', '12:01')), 'closed');
  assert.equal(made(ev('2027-07-01', 'month')).validUntil, '2027-08-01T11:59:59+08:00', 'a new camera is made with the last day it can be');
  assert.equal(made(ev('2027-01-01', 'year')).validUntil, '2028-01-01T11:59:59+08:00');
});

test('May moved to June, and moved to an earlier day', () => {
  const may = made(ev('2027-05-15'));
  assert.equal(state(may, ev('2027-06-20'), at('2027-06-20')), 'open');
  assert.equal(state(may, ev('2027-06-20'), at('2027-06-21', '12:01')), 'closed');
  // Earlier: the old opening may lie after the new day.
  const december = made(ev('2027-12-18'));
  assert.equal(december.validFrom, '2027-06-18');
  assert.equal(captureWindowState(december.validFrom, december.validUntil, at('2027-06-05')), 'not_started');
  assert.equal(state(december, ev('2027-06-05'), at('2027-06-05')), 'open');
});

test('the hosts’ own start stays theirs, unless the day moved in front of it; the end follows the event', () => {
  const start = '2027-05-10T08:00:00+08:00';
  const saved = ev('2027-05-15', 'day', start, '2027-05-16T11:59:59+08:00');
  const seat = made(saved);
  assert.equal(seat.validFrom, '2027-05-10');
  assert.equal(state(seat, saved, at('2027-05-09')), 'not_started', 'the hosts chose the 10th');
  const moved = ev('2027-06-20', 'day', start, saved.papic_window_end);
  assert.equal(state(seat, moved, at('2027-06-20')), 'open');
  assert.equal(state(seat, moved, at('2027-05-09')), 'not_started');
  const earlier = ev('2027-05-02', 'day', start, saved.papic_window_end);
  assert.equal(state(seat, earlier, at('2027-05-02')), 'open');
  assert.equal(state(seat, earlier, at('2027-05-01')), 'not_started');
  assert.equal(made(earlier).validUntil, saved.papic_window_end, 'never closes earlier than what was saved');
  // Saved while only July is picked: it ends with the month.
  const r = resolvePapicWindow({ eventType: 'wedding', eventDate: '2027-07-01', eventDatePrecision: 'month', eventEndDate: null, startDate: '2027-06-01' });
  assert.equal(r.ok && r.window.endIso, '2027-08-01T11:59:59+08:00');
  // A trip’s two ends are both the hosts’.
  const trip = ev('2027-05-15', 'day', '2027-05-15T00:00:00+08:00', '2027-05-20T11:59:59+08:00');
  assert.deepEqual(made(trip), { validFrom: '2027-05-15', validUntil: '2027-05-20T11:59:59+08:00' });
});

test('nothing changes for a day that never moved, a seat without dates, or an event without one', () => {
  const day = ev('2027-05-15');
  assert.deepEqual(seatWindowNow(made(day), day), made(day));
  assert.deepEqual(seatWindowNow({ validFrom: null, validUntil: null }, day), { validFrom: null, validUntil: null });
  assert.deepEqual(seatWindowNow(made(day), ev(null)), made(day));
  assert.deepEqual(seatWindowNow(made(day), null), made(day));
  assert.equal(laterClose('nonsense', '2027-05-20T11:59:59+08:00'), '2027-05-20T11:59:59+08:00');
  assert.equal(laterClose(null, null), null);
});

test('the guests’ cameras close with the event’s day too', () => {
  const gate = (nowMs: number, eventDate: string) =>
    guestCaptureGate({ earlyAllowed: true, eventDate, eventDatePrecision: 'day', eventEndDate: null, windowStart: '2027-05-10T08:00:00+08:00', windowEnd: '2027-05-16T11:59:59+08:00', nowMs }).state;
  assert.equal(gate(at('2027-06-20'), '2027-06-20'), 'open');
  assert.equal(gate(at('2027-06-21', '12:01'), '2027-06-20'), 'closed');
  assert.equal(gate(at('2027-05-16', '12:01'), '2027-05-15'), 'closed');
});

test('a celebration over several days: every camera shoots through the last one, and twelve hours more', () => {
  const three = ev('2027-06-18', 'day', null, null, '2027-06-20');
  const oldStamp = { validFrom: '2026-12-18', validUntil: '2027-06-19T11:59:59+08:00' }; // the first day only
  assert.equal(state(oldStamp, three, at('2027-06-19', '14:00')), 'open', 'the second day, past the first day’s twelve hours');
  assert.equal(state(oldStamp, three, at('2027-06-20')), 'open');
  assert.equal(state(oldStamp, three, at('2027-06-21', '12:01')), 'closed');
  assert.equal(made(three).validFrom, '2026-12-18', 'the opening is counted from the first day, as it was');
  for (const earlyAllowed of [true, false]) {
    const gate = (nowMs: number) => guestCaptureGate({ earlyAllowed, eventDate: '2027-06-18', eventDatePrecision: 'day', eventEndDate: '2027-06-20', nowMs }).state;
    assert.equal(gate(at('2027-06-19', '14:00')), 'open');
    assert.equal(gate(at('2027-06-20')), 'open');
    assert.equal(gate(at('2027-06-21', '12:01')), 'closed');
    assert.equal(gate(at('2027-06-17')), earlyAllowed ? 'open' : 'not_open_yet');
  }
  // An end date before the day (the day moved later) counts for nothing.
  assert.equal(made(ev('2027-07-18', 'day', null, null, '2027-06-20')).validUntil, '2027-07-19T11:59:59+08:00');
});

test('guests with only a month picked: "on the day" waits for the day, and nothing closes before the month is over', () => {
  const gate = (earlyAllowed: boolean, nowMs: number) => guestCaptureGate({ earlyAllowed, eventDate: '2027-07-01', eventDatePrecision: 'month', eventEndDate: null, nowMs });
  assert.deepEqual(gate(false, at('2027-07-01')), { state: 'not_open_yet', eventDay: null, opensDay: null });
  assert.equal(gate(true, at('2027-07-20')).state, 'open');
  assert.equal(gate(true, at('2027-08-01', '12:01')).state, 'closed');
  assert.equal(gate(false, at('2027-08-01', '12:01')).state, 'closed');
});

test('all three doors ask the one function, and none compares the seat’s own dates by itself', () => {
  for (const f of ['app/papic/actions.ts', 'app/api/upload/route.ts', 'app/papic/seat/[token]/page.tsx']) {
    assert.match(code(f), /await seatCameraWindow\(\{/, f);
    assert.doesNotMatch(code(f), /captureWindowState/, f);
  }
  const door = code('lib/papic-seat-window.server.ts');
  assert.match(door, /seatWindowNow\(\{ validFrom: seat\.valid_from, validUntil: seat\.valid_until \}/);
  assert.match(door, /if \(error \|\| !data\) return \{ state: 'open'/, 'dates that could not be read refuse a photo');
});

test('a seat’s dates are only ever written from the event’s window — no writer closes a camera with them', () => {
  // A camera is taken away with `revoked_at`. If a writer ever closes one by its dates, `seatWindowNow` would open it again.
  const walk = (dir: string): string[] =>
    readdirSync(join(import.meta.dirname, '..', dir), { withFileTypes: true }).flatMap((e) =>
      e.isDirectory() ? walk(`${dir}/${e.name}`) : /\.tsx?$/.test(e.name) && !/\.test\./.test(e.name) ? [`${dir}/${e.name}`] : []);
  const writers = ['app', 'lib'].flatMap(walk).filter((f) => {
    const raw = readFileSync(join(import.meta.dirname, '..', f), 'utf8');
    return raw.includes("from('paparazzi_seats')") && /valid_until:/.test(raw);
  });
  assert.ok(writers.length >= 4, 'the writers were not found');
  for (const f of writers) {
    for (const m of code(f).matchAll(/valid_until: ([^,}\n]+)/g)) {
      if (m[1]!.trim() === 'vu' || /string \| null|^\(?seat\.|^more\.|^vu$/.test(m[1]!)) continue; // a type, or a read handed on
      assert.match(m[1]!.trim(), /^(validUntil|window\?\.validUntil \?\? null|win\.endIso)/, `${f}: ${m[0]}`);
    }
  }
});

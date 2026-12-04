/**
 * 🌏 A GUEST ABROAD READS THE VENUE'S TIME FIRST (owner 2026-12-03, "name it to the time zone").
 *
 * A guest in California read Kale & Ice's Event Hub as "Ceremony · 10:30 PM": the list had switched to the phone's
 * clock and said so in one grey line that named neither zone nor the change of day. The venue's time is now the
 * time; the guest's own is the second line, with the day it lands on ("the day before").
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { viewerTimeLine, viewerDayShift, zoneName } from './schedule';

function underTz<T>(tz: string, fn: () => T): T {
  const before = process.env.TZ;
  process.env.TZ = tz;
  try {
    return fn();
  } finally {
    if (before === undefined) delete process.env.TZ;
    else process.env.TZ = before;
  }
}
const norm = (s: string | null) => (s ?? '').replace(/\s+/gu, ' ').trim();

// A 2:30 PM ceremony at a Manila venue, stored as the wall clock in UTC.
const CEREMONY = '2026-12-19T14:30:00+00:00';

test('a guest in California is told it is 10:30 PM their time, the day before', () => {
  const line = underTz('America/Los_Angeles', () => viewerTimeLine(CEREMONY, null, 'Asia/Manila'));
  assert.equal(norm(line), '10:30 PM your time · the day before');
  assert.equal(underTz('America/Los_Angeles', () => viewerDayShift(CEREMONY, 'Asia/Manila')), -1);
});

test('a guest in Dubai on the same day gets no day words', () => {
  const line = underTz('Asia/Dubai', () => viewerTimeLine(CEREMONY, null, 'Asia/Manila'));
  assert.equal(norm(line), '10:30 AM your time');
});

test('a late ceremony read from Sydney lands the next day', () => {
  const late = '2026-12-19T22:30:00+00:00';
  assert.equal(underTz('Australia/Sydney', () => viewerDayShift(late, 'Asia/Manila')), 1);
  assert.match(norm(underTz('Australia/Sydney', () => viewerTimeLine(late, null, 'Asia/Manila'))), /the next day$/);
});

test('both zones are named, never left as "your time"', () => {
  assert.match(zoneName('Asia/Manila'), /Philippine|Manila/);
  assert.match(zoneName('America/Los_Angeles'), /Pacific|Los_Angeles/);
});

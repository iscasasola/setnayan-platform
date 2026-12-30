/**
 * Walkthrough round 22 (30 Dec 2026): a debut, birthday or corporate host's Home and Schedule told them to plan
 * "your ceremony & reception" — the "Fill a role" group said "Key people your ceremony needs", the empty program
 * preview said "map out your ceremony & reception", and the empty Schedule began "start with the ceremony…".
 * Home is type-neutral now; the Schedule keeps the ceremony example only where the program has a reception.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { RECEPTION_IN_PROGRAM } from './ceremony-time-label';

const D = join(__dirname, '..', 'app/dashboard/[eventId]');
const read = (p: string) => readFileSync(join(D, p), 'utf8');

test('Home: the role group and the empty program preview fit every type', () => {
  const s = read('_components/event-dashboard.tsx');
  assert.match(s, /sub: 'Key people your event needs',/);
  assert.ok(s.includes("'No program yet — plan the order of things, and your guests follow the timeline live on the day.'"));
  assert.doesNotMatch(s, /Key people your ceremony needs|map out your ceremony & reception/);
});

test('Schedule: the ceremony example only where the program has a reception', () => {
  const s = read('schedule/page.tsx');
  assert.match(s, /eventType && RECEPTION_IN_PROGRAM\.includes\(eventType\)\s*\? 'Add your first one above — start with the ceremony,/);
  assert.ok(s.includes("'Add your first one above — start with when guests arrive, then layer the program, the meal, and the send-off.'"));
  assert.deepEqual([...RECEPTION_IN_PROGRAM], ['wedding', 'christening']);
});

/**
 * 🧾 WHAT BOOKING HERE GETS YOU — the owner's seven points, in his order, on the card where the supplier decides
 * (owner 2026-12-09, plan #8939 § 8 item 6; ruling of 20 Sep at the top of `lib/event-access-stage.ts`).
 *
 * Sabotage (run 2026-12-12): swapping rows 3 and 4 in `BOOKING_VALUE_ROWS` turns test 1 red; restoring it turns it green.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { BOOKING_VALUE_ROWS, BOOKING_VALUE_WORDS, bookingValueRows } from './what-booking-here-gets-you';
import { FEE_FREE_RULE } from './booking-fee-who-words';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = (rel: string) => stripComments(readFileSync(join(ROOT, rel), 'utf8'));

test('1 · the seven rows are the owner’s seven points, in his order', () => {
  assert.deepEqual(
    BOOKING_VALUE_ROWS.map((r) => `${r.point} · ${r.title}`),
    [
      '1 · Full details and live updates',
      '2 · Requests to access features',
      '3 · Your Papic service for this event',
      '4 · Event Hub access',
      '5 · The portfolio for this event',
      '6 · Being part of their story',
      '7 · Everything else that waits for the fee',
    ],
  );
  // The ruling they follow is still where the panel says it is.
  const rule = readFileSync(join(ROOT, 'lib/event-access-stage.ts'), 'utf8');
  for (const p of ['the access to full details', 'the request to access features', 'their papic service', 'the event hub access', 'the portfolio for that event', 'the being part of the story', 'whatever functions should only work after the booking fee']) {
    assert.ok(rule.includes(p), `the 20 Sep ruling no longer says "${p}" — re-read it before the panel speaks for it`);
  }
});

test('2 · "By plan" marks only Papic and the story; nothing promises rank', () => {
  assert.deepEqual(BOOKING_VALUE_ROWS.filter((r) => r.byPlan).map((r) => r.point), [3, 6]);
  const all = JSON.stringify([BOOKING_VALUE_ROWS, BOOKING_VALUE_WORDS]);
  assert.doesNotMatch(all, /\b(top|first in|rank|higher in Find|#1)\b/i, 'the panel promised a place in the lists');
});

test('3 · a free booking says "Open now" and does not offer to add work it cannot add (row 5)', () => {
  const free = bookingValueRows({ free: true });
  assert.doesNotMatch(free.find((r) => r.point === 5)!.opens, /Add your finished work/);
  assert.match(bookingValueRows({ free: false }).find((r) => r.point === 5)!.opens, /Add your finished work/);
  assert.equal(BOOKING_VALUE_WORDS.freeHeading, 'Open now');
});

test('4 · the last line is the shipped free rule, read from its one home', () => {
  assert.equal(BOOKING_VALUE_WORDS.freeRule, FEE_FREE_RULE);
  assert.match(read('lib/what-booking-here-gets-you.ts'), /import \{ FEE_FREE_RULE \} from '\.\/booking-fee-who-words';/);
});

test('5 · the ask on the customer card draws the row, and the card draws it open beside the ask on a computer', () => {
  const panel = read('app/vendor-dashboard/clients/[eventId]/_components/booking-ask-panel.tsx');
  assert.match(panel, /<BookingValueRow free=\{valueFree\} beside=\{valueBeside\} \/>/);
  assert.match(panel, /<BookingValueList free=\{valueFree\} headingId=\{valueHeadingId\} \/>/);
  const card = read('app/vendor-dashboard/clients/[eventId]/page.tsx');
  assert.match(card, /<LockRequestAnswer[\s\S]*?valueBeside\s*\/>/, 'the customer card no longer asks for the panel beside the ask');
  const row = read('app/vendor-dashboard/clients/[eventId]/_components/booking-value-panel.tsx');
  assert.match(row, /from '@\/app\/_components\/sheet'/, 'the phone panel must be the shared Sheet');
});

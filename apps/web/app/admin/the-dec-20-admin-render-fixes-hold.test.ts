import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { manilaDatetimeLocal, manilaDaysUntil } from '@/lib/manila-clock';
import { datetimeLocalToIso } from '@/lib/schedule';
import { stripComments } from '@/lib/strip-comments';

/**
 * THE 20 DEC 2026 ADMIN WALK, ROUND 2 (THE SCREENS RENDERED) — WHAT IT FIXED STAYS FIXED.
 *
 * Owner, 20 Dec 2026: *"yes keep going. i will leave my laptop on. you do not ask decisions from me."* Under that word
 * Ship decided (not an owner quote): an admin reads Manila's calendar and Manila's clock, wherever the page is drawn.
 *
 *   1 · ADMIN › OPERATIONS' MILESTONE COUNTDOWN counts Manila days. It zeroed the hours of a UTC clock, which is still
 *       yesterday until 8 a.m. Manila, so every morning it said one day too many. "1 days" also reads "1 day".
 *   2 · A DISCOUNT CODE'S "EFFECTIVE UNTIL / FROM" OPENS ON MANILA'S WALL CLOCK. The form says "Philippine local
 *       time" and the save reads it as Manila (`datetimeLocalToIso`), but the prefill used the browser's zone — and the
 *       first paint is drawn on the UTC server. Saving an untouched edit moved the code's end eight hours EARLIER.
 *   3 · STUDIO › SOCIAL QUEUE'S "BIRTHDAYS THIS WEEK" starts on Manila's today, not the server's.
 *   4 · /login AND /login/code: THE CODE STEP'S TITLE IS THE PAGE'S ONE <h1>. Where the card IS the page, the
 *       two-step code card (and its "Lost your phone?") drew only an <h2>; the pop-up over a page keeps <h2>.
 *
 * MUTATION: put `setHours(0, 0, 0, 0)` back in Operations, the browser-zone `getHours()` prefill back in the voucher
 * form, `now.getDate()` back in the birthday week, or drop `pageHeading` from either /login caller → this fails.
 */

const WEB = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
/** Code only: a comment that quotes the old line must not trip (or satisfy) a check. */
const code = (rel: string) => stripComments(readFileSync(join(WEB, rel), 'utf8'));

test('1 · the Operations milestone counts Manila days', () => {
  // 11:30 PM UTC on Dec 20 is already 7:30 AM Dec 21 in Manila: 40 days to Jan 30, not 41.
  assert.equal(manilaDaysUntil('2027-01-30', new Date('2026-12-20T23:30:00Z')), 40);
  assert.equal(manilaDaysUntil('2027-01-30', new Date('2026-12-20T15:30:00Z')), 41);
  assert.equal(manilaDaysUntil('2027-01-30', new Date('2027-01-29T16:00:00Z')), 0);
  assert.equal(manilaDaysUntil('not a day'), null);

  const ops = code('app/admin/app-performance/_surfaces/operations-surface.tsx');
  assert.doesNotMatch(ops, /setHours\(0, ?0, ?0, ?0\)/, 'a server-clock day count is back');
  assert.match(ops, /manilaDaysUntil\(JAN_30_2027_SUNSET\)/);
  assert.match(ops, /sunsetDays === 1 \? '' : 's'/, '"1 days to milestone"');
});

test('2 · the voucher form opens on Manila’s wall clock, and an untouched save keeps the instant', () => {
  const end = '2026-12-31T15:59:00.000Z'; // 11:59 PM Manila
  assert.equal(manilaDatetimeLocal(end), '2026-12-31T23:59');
  assert.equal(datetimeLocalToIso(manilaDatetimeLocal(end)), end, 'prefill → save must round-trip');
  assert.equal(manilaDatetimeLocal('2026-12-31T16:00:00Z'), '2027-01-01T00:00', 'midnight is 00, never 24');
  assert.equal(manilaDatetimeLocal(null), '');

  const form = code('app/admin/discount-codes/_components/voucher-form.tsx');
  assert.doesNotMatch(form, /\.getHours\(\)/, 'a browser-zone prefill is back');
  assert.match(form, /manilaDatetimeLocal\(initial\.expires_at\)/);
  assert.match(form, /manilaDatetimeLocal\(initial\.effective_from\)/);
});

test('3 · the birthday week starts on Manila’s today', () => {
  const sq = code('app/admin/studio/_surfaces/social-queue-surface.tsx');
  const fn = sq.slice(sq.indexOf('function monthDayWithinNext7Days'), sq.indexOf('function QueueSection'));
  assert.ok(fn.length > 0, 'monthDayWithinNext7Days moved — re-point this guard');
  assert.match(fn, /manilaDayKey\(\)/);
  assert.doesNotMatch(fn, /now\.getDate\(\)|\.getMonth\(\) \+ 1/, 'the server’s local calendar is back');
});

test('4 · the code step’s title is the page’s <h1> where the card is the page', () => {
  const step = code('app/login/_components/code-step.tsx');
  assert.doesNotMatch(step, /<h2\b/, 'a hard-coded <h2> title is back');
  assert.equal((step.match(/const Heading = pageHeading \? 'h1' : 'h2';/g) ?? []).length, 2, 'both the code step and Lost your phone');
  assert.match(step, /pageHeading = false,/, 'the pop-up must not draw a second <h1>');
  assert.match(step, /<LostPhoneStep[\s\S]{0,200}pageHeading=\{pageHeading\}/);

  assert.match(code('app/login/code/code-step-card.tsx'), /<CodeStep pageHeading\b/);
  assert.match(code('app/login/_components/sign-in-card.tsx'), /<CodeStep pageHeading=\{pageHeading\}/);
});

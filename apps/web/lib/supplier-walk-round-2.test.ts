/**
 * 🧾 SUPPLIER WALK, ROUND 2 (20 Dec 2026). Owner, 20 Dec 2026: "keep going… you do not ask decisions from me".
 *
 * 1. The Event Hub's "Review the couple" tile read only the stored columns, so past 7 days it still said
 *    "Awaiting couple · Waiting for them to confirm delivery". It reads the completion card's own stage now — same
 *    words, one source (lib/supplier-completion-card.ts).
 * 2. A day shown on the public shop page, the guest review form, the track record and the fee list is the Manila day,
 *    not the server's UTC day.
 * 3. A press the signal dropped (the waitlist join on the shop page, a guest's review at the venue) is said in place,
 *    never the error page.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { supplierCompletionStage, supplierReviewTile, SUPPLIER_COMPLETION_WORDS } from './supplier-completion-card';
import { formatTrackRecordMonth } from './reviews';

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.parse('2026-12-20T04:00:00Z');
const marked = (daysAgo: number) => ({
  status: 'contracted',
  completion_status: 'vendor_marked',
  service_marked_complete_at: new Date(NOW - daysAgo * DAY).toISOString(),
  customer_confirmed_received_at: null,
  supplier_took_part: true,
});
const on = (day: string) => ({ event_date: day });
const read = (...p: string[]) => readFileSync(join(__dirname, '..', ...p), 'utf8');

test('the tile stops waiting after 7 days, in the card’s own words', () => {
  const inside = supplierReviewTile(supplierCompletionStage(marked(3), on('2026-12-12'), '2026-12-20', NOW));
  assert.deepEqual(inside, { value: 'Awaiting couple', sub: SUPPLIER_COMPLETION_WORDS.waiting, open: false });
  const after = supplierReviewTile(supplierCompletionStage(marked(8), on('2026-12-12'), '2026-12-20', NOW));
  assert.deepEqual(after, { value: 'Ready', sub: SUPPLIER_COMPLETION_WORDS.auto_confirmed, open: true });
  assert.equal(supplierReviewTile(null).value, 'Couldn’t load', 'a refused read is never "Not yet"');
  assert.equal(supplierReviewTile('disputed').open, false);
});

test('the Event Hub tile reads the stage function and keeps no words of its own', () => {
  const hub = read('app', 'vendor-dashboard', 'on-the-day', 'page.tsx');
  assert.match(hub, /supplierCompletionStage\(/);
  assert.match(hub, /supplierReviewTile\(deliveryUnread \|\| eventRes\.error \? null : tileStage\)/);
  assert.match(hub, /manilaTodayISO\(\)/);
  assert.doesNotMatch(hub, /Waiting for them to confirm delivery/);
  assert.doesNotMatch(hub, /'awaiting_confirm'/);
});

test('a shown day is the Manila day', () => {
  // 02:00 on 1 Jan in Manila is still 31 Dec in UTC.
  assert.equal(
    formatTrackRecordMonth({ completed_at: '2026-12-31T18:00:00Z', event_date: null } as never),
    new Date('2027-01-01T04:00:00Z').toLocaleDateString('en-PH', { year: 'numeric', month: 'short', timeZone: 'UTC' }),
  );
  for (const file of [
    ['app', 'v', '[slug]', 'page.tsx'],
    ['app', 'v', '[slug]', 'guest-review', 'page.tsx'],
    ['app', 'v', '[slug]', '_components', 'venue-matched-events.tsx'],
    ['app', 'vendor-dashboard', 'booking-fees', 'booking-fees-body.tsx'],
  ]) {
    const src = read(...file);
    const calls = src.split('toLocaleDateString(').slice(1);
    assert.ok(calls.length > 0, file.join('/'));
    for (const call of calls) {
      assert.match(call.slice(0, 260), /timeZone: 'Asia\/Manila'/, `${file.join('/')}: a date with no Manila time zone`);
    }
  }
});

test('a press the signal dropped is said in place', () => {
  const shop = read('app', 'v', '[slug]', 'page.tsx');
  assert.match(shop, /<NotThroughForm action=\{joinVendorWaitlist\}/);
  assert.doesNotMatch(shop, /<form action=\{joinVendorWaitlist\}/);
  const form = read('app', 'v', '[slug]', 'guest-review', '_components', 'guest-review-form.tsx');
  assert.match(form, /notThroughAction<GuestReviewSendState>\(action, \{ status: 'refused', message: NOT_THROUGH \}, formRef\)/);
  assert.match(form, /<form ref=\{formRef\} action=\{send\}/);
});

/**
 * THE SIMPLER BOOKING FEE, WIRED (owner 9 Dec 2026, specs DECISION_LOG cb0e43d2 "all nine recommendations approved";
 * plan platform PR #8939 § 8 items 1, 3, 4 and 5, drawings A, C and E).
 *
 *   1 · every "Pay" for one fee opens THAT fee's pay page (`feePayHref` → `payPath(reference)`), not the list, then the
 *       bill. The list and the bill stay as the record.
 *   3 · the fee at the yes is one sentence; the rule sits behind ⓘ (`more`).
 *   4 · the words follow the route that is on: with Maya the route (`mayaRailOpen`, the pay page's own answer), the bill
 *       says no transfer note, no reference to copy, no 24-hour check.
 *   5 · the lock leads with what is left ("One step left"), one amount, one button, then what opens.
 *
 * SABOTAGE (12 Dec 2026): put `vendorBookingFeePayPath(bill.orderId)` back on the bill row's Pay → test 2 RED; drop
 * `!mayaOpen` from "Payment instructions" → test 4 RED. Both restored.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stripComments } from './strip-comments';
import { feePayHref, feeOrderDescriptionNow, VENDOR_BOOKING_FEES_PATH } from './vendor-booking-fees';
import { BILLABLE_AT_THE_YES, bookingFeeForecast } from './booking-fee-disclosure';
import { BOOKING_FEE } from './booking-fee';
import { FEE_LOCK_WORDS, feeLockCopy } from './event-access-stage';

const WEB = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const code = (rel: string) => stripComments(readFileSync(resolve(WEB, rel), 'utf8'));

test('1 · a fee with its reference opens its own pay page; without one, the bill; without an order, the list', () => {
  assert.equal(feePayHref({ orderId: 'o-1', referenceCode: 'SN4K7P2M9Q' }), '/pay/SN4K7P2M9Q');
  assert.equal(feePayHref({ orderId: 'o-1', referenceCode: null }), '/vendor-dashboard/booking-fees/o-1');
  assert.equal(feePayHref({ orderId: null }), VENDOR_BOOKING_FEES_PATH);
});

test('2 · every Pay door for one fee asks feePayHref — none is left pointing at the bill', () => {
  const DOORS = [
    'app/_components/booking-fee-notice.tsx',
    'app/vendor-dashboard/_components/event-locked-by-fee.tsx',
    'app/vendor-dashboard/_components/today-v2.tsx',
    'app/vendor-dashboard/_components/supplier-today-first-screen.tsx',
    'app/vendor-dashboard/on-the-day/page.tsx',
    'app/vendor-dashboard/collections/collections-data.ts',
    'app/vendor-dashboard/clients/[eventId]/page.tsx',
  ];
  for (const rel of DOORS) {
    const src = code(rel);
    assert.match(src, /feePayHref\(/, `${rel} no longer asks feePayHref`);
    assert.doesNotMatch(src, /vendorBookingFeePayPath\(/, `${rel} sends a Pay to the bill instead of the fee's pay page`);
  }
  // The lock's bill carries its reference from the one gate read.
  assert.match(code('lib/vendor-event-fee-access.server.ts'), /select\('order_id, service_key, reference_code'\)/);
  // The card's note after "Pay later" names the fee: written by the pay page, read back by every page that says it.
  assert.match(code('app/pay/[reference]/page.tsx'), /payLaterHref\(search\.yes, payable\.reference\)/);
  for (const rel of ['app/vendor-dashboard/page.tsx', 'app/vendor-dashboard/clients/[eventId]/page.tsx', 'app/vendor-dashboard/messages/[threadId]/page.tsx']) {
    assert.match(code(rel), /payHref: lockAgreePayHref\((search|sp\?)\.ref\)/, `${rel} drops the fee's own Pay door`);
  }
});

test('3 · the fee at the yes is one sentence: the amount, when, who never pays; the rule behind ⓘ, no route named', () => {
  const f = bookingFeeForecast({ kind: 'billable', ordinal: 6, ordinalIsFrozen: true, schedule: BOOKING_FEE }, 16_750)!;
  assert.match(f.headline, /^Booking fee ₱/);
  assert.equal(f.detail, BILLABLE_AT_THE_YES);
  assert.ok(f.more && f.more.length > 0, 'the rule left the card instead of moving behind ⓘ');
  assert.doesNotMatch(`${f.headline} ${f.detail} ${f.more}`, /transfer|receiving accounts|by QR or/i, 'the forecast names a route');
  assert.match(code('app/_components/booking-fee-notice.tsx'), /disclosure\.more \? \(/, 'BookingFeeNotice no longer draws the rule behind ⓘ');
});

test('4 · with Maya the route, the bill says no transfer note, no reference to copy, no 24-hour check', () => {
  const body = code('app/vendor-dashboard/booking-fees/[orderId]/fee-body.tsx');
  assert.match(body, /\{asksRest \|\| \(payable && !mayaOpen && !soFar && !again\) \? \(\s*<section>\s*<PartSec>Payment instructions<\/PartSec>/, '"Payment instructions" shows while Maya is on');
  assert.match(body, /\{payable && !mayaOpen && !soFar && !again \? \(\s*<p className="mt-1\.5">\s*Up for verification/, 'the 24-hour check shows while Maya is on');
  assert.match(body, /feeOrderDescriptionNow\(order\.description, order\.status, \{ mayaOpen, nothingSent: sent !== 'checking' \}\)/);
  const page = code('app/vendor-dashboard/booking-fees/[orderId]/page.tsx');
  assert.match(page, /mayaRailOpen\(\{ amountPhp: totals\.headlineTotal, viewerId: user\.id \}\)/, 'the bill does not ask the pay page’s own Maya answer');
  const d = 'Setnayan booking fee (5%) — up for verification, confirmation within 24 hrs';
  assert.equal(feeOrderDescriptionNow(d, 'awaiting_payment', { mayaOpen: true }), 'Setnayan booking fee (5%)');
  assert.equal(feeOrderDescriptionNow(d, 'awaiting_payment'), d, 'Maya off keeps today’s backup words');
});

test('5 · the lock leads with what is left, one amount, one button, then what opens and what is open now', () => {
  const c = feeLockCopy({ stage: 'booked_fee_due', owed: { amountPhp: 1200, dueAt: null, orderId: 'o' }, withheld: ['venue', 'dietary'] });
  assert.equal(c.headline, FEE_LOCK_WORDS.headline);
  assert.equal(c.cta, 'Pay ₱1,200');
  assert.deepEqual(c.opens, ['The exact venue and address', 'Meal counts', FEE_LOCK_WORDS.dayOf]);
  assert.equal(c.openNow, FEE_LOCK_WORDS.openNow);
  assert.match(code('app/vendor-dashboard/_components/event-locked-by-fee.tsx'), /copy\.opens\.map\(/, 'the lock no longer draws what opens as rows');
});

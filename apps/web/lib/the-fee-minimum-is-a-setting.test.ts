/**
 * THE MINIMUM IS AN ADMIN SETTING (owner, 9 Dec 2026: "keep the amount, make it a setting beside the other four").
 *
 * Holds both ends in the app: the one reader (`getBookingFeeSchedule`) reads `booking_fee_min_php` instead of the code
 * constant, and the one writer (`saveBookingFeeSchedule`, fed by the form at /admin/pricing) writes it — refusing a
 * blank box (never read as ₱0) and a minimum above the lock. The SQL half is held by
 * tests/db/the-fee-minimum-is-a-setting.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const WEB = join(__dirname, '..');
const read = (p: string) => readFileSync(join(WEB, p), 'utf8');

test('the reader reads the minimum from the setting', () => {
  const src = read('lib/booking-fee-settings.server.ts');
  assert.match(src, /booking_fee_min_php/, 'getBookingFeeSchedule does not select the minimum');
  assert.match(src, /minPhp:\s*positiveOr\(row\.booking_fee_min_php,\s*BOOKING_FEE\.minPhp\)/, 'the minimum is not read from the row');
  assert.doesNotMatch(src, /minPhp:\s*BOOKING_FEE\.minPhp,/, 'the code constant is still the live minimum');
});

test('the writer writes it, refusing a blank box and a minimum above the lock', () => {
  const src = read('app/admin/pricing/price-control-actions.ts');
  const body = src.slice(src.indexOf('export async function saveBookingFeeSchedule'), src.indexOf('// 2 · THE PAPIC LADDER'));
  assert.match(body, /formData\.get\('booking_fee_min_php'\)/, 'the action does not read the box');
  assert.match(body, /minStr === '' \? NaN/, 'a blank minimum is not refused');
  assert.match(body, /booking_fee_min_php: min,/, 'the action does not write the minimum');
  assert.match(body, /min > cap/, 'a minimum above the lock is not refused');
  assert.match(body, /after: \{ rate, tail, band, min \}/, 'the audit row does not carry the minimum');
});

test('the form has the box, and the page feeds it the live minimum', () => {
  const form = read('app/admin/pricing/_components/booking-fee-form.tsx');
  assert.match(form, /name="booking_fee_min_php"/, 'the form has no minimum box');
  assert.doesNotMatch(form, /minimum is fixed/, 'the form still says the minimum is fixed');
  const surface = read('app/admin/pricing/_surfaces/pricing-surface.tsx');
  assert.match(surface, /minPhp=\{bookingFee\.minPhp\}/, 'the page passes the code constant, not the saved minimum');
  assert.match(surface, /booking_fee_min_php/, 'the page does not read the minimum');
});

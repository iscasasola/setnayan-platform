/**
 * THE WORDS OF A CARRIED-OVER BOOKING FEE (owner 9 + 24 Dec 2026). The money itself is executed in
 * `tests/db/a-paid-fee-carries-over.db.test.ts`; this holds what the supplier and the admin read about it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { carryBeforeTheYes, carryCentavos, carryConfirmed, carryConfirmWords, carryOnTheBill, carryWaitingLine } from './booking-fee-carry';
import { waivedFeeCopy } from './booking-fee-disclosure';
import { FEE_SETTLED_STATUSES, FEE_VOID_STATUSES } from './event-access-stage';

test('the fees list says what is waiting, and says nothing when nothing is', () => {
  assert.match(carryWaitingLine(250_000)!, /₱2,500(\.00)? carried over from a cancelled booking/);
  assert.equal(carryWaitingLine(0), null);
});

test('the bill shows the fee, what carried over, and what is left', () => {
  assert.match(carryOnTheBill({ feeCentavos: 400_000, carriedCentavos: 250_000 })!, /₱4,000.*₱2,500.*You pay ₱1,500/);
  assert.equal(carryOnTheBill({ feeCentavos: 400_000, carriedCentavos: 0 }), null);
});

test('before the yes: part paid, fully paid, or nothing waiting', () => {
  assert.match(carryBeforeTheYes({ feeCentavos: 400_000, waitingCentavos: 250_000 })!, /you pay ₱1,500/);
  assert.match(carryBeforeTheYes({ feeCentavos: 100_000, waitingCentavos: 250_000 })!, /₱1,000.*you pay nothing now/);
  assert.equal(carryBeforeTheYes({ feeCentavos: 100_000, waitingCentavos: 0 }), null);
});

test('an unreadable amount claims nothing', () => {
  for (const v of [null, undefined, 'x', -5, NaN]) assert.equal(carryCentavos(v), 0);
});

test('a fee paid by a carry is called paid, never waived or free: the shop did pay it', () => {
  const c = waivedFeeCopy({ chargeId: 'c', reason: 'carry', eventId: null, coupleName: 'Cruz', computedPhp: 1000, ordinal: null, waivedOn: null });
  assert.match(c.headline, /₱1,000.* for Cruz — already paid/);
  assert.doesNotMatch(`${c.headline} ${c.detail}`, /waived|free/i);
});

test('the admin is asked first, and told only what happened', () => {
  assert.match(carryConfirmWords('Shop', 250_000).body, /cannot be undone/);
  assert.equal(carryConfirmed('carried', 250_000).ok, true);
  assert.equal(carryConfirmed('not_paid', 0).ok, false);
  assert.equal(carryConfirmed(undefined, 0).ok, false);
});

test('a moved-on fee settles nothing: a re-booked supplier is not let in on it', () => {
  assert.ok(FEE_VOID_STATUSES.has('carried_over'));
  assert.ok(!FEE_SETTLED_STATUSES.has('carried_over'));
});

test('no host or guest screen can say any of it', () => {
  const hits = execFileSync('git', ['grep', '-l', 'booking-fee-carry', '--', 'app'], { encoding: 'utf8' }).trim().split('\n');
  assert.ok(hits.length >= 4, 'the scan found nothing: it is not looking where the words are');
  assert.deepEqual(hits.filter((f) => !/^app\/(vendor-dashboard|admin|dev)\//.test(f)), []);
});

test('the confirm step is behind the admin check, and audited', () => {
  const src = readFileSync('app/admin/booking-fees/actions.ts', 'utf8');
  const fn = src.slice(src.indexOf('export async function confirmBookingIsOff'));
  assert.ok(fn.indexOf('requireAdminAction()') > 0 && fn.indexOf('requireAdminAction()') < fn.indexOf('.rpc('));
  assert.ok(fn.indexOf("adminCanRefusal('payments', 'escalated')") < fn.indexOf('.rpc('));
  assert.match(fn, /booking_fee_carried_over/);
});

/**
 * THE WORDS OF A CARRIED-OVER BOOKING FEE (owner 9 + 24 Dec 2026). The money itself is executed in
 * `tests/db/a-paid-fee-carries-over.db.test.ts`; this holds what the supplier and the admin read about it.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { billPaidByCredit, carryBeforeTheYes, carryCentavos, carryConfirmed, carryConfirmWords, carryOnTheBill, carryWaitingLine, readBookingOffPlan } from './booking-fee-carry';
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

const plan = (bills: Array<[number, number, string | null]>, waiting: number, carried = 250_000) =>
  readBookingOffPlan({
    carried_centavos: carried,
    waiting_centavos: waiting,
    bills: bills.map(([off, left, event_name]) => ({ taken_off_centavos: off, left_to_pay_centavos: left, event_name })),
  })!;

test('the admin is asked first, and told only what happened', () => {
  const none = carryConfirmWords('Shop', plan([], 250_000)).body;
  assert.match(none, /paid ₱2,500.*comes off their next booking fee.*cannot be undone/);
  assert.doesNotMatch(none, /open/);
  assert.match(carryConfirmed('carried', plan([], 250_000)).message, /₱2,500(\.00)? now comes off their next booking fee/);
  assert.equal(carryConfirmed('not_paid', null).ok, false);
  assert.equal(carryConfirmed(undefined, null).ok, false);
});

test('the admin reads which open bills it comes off before confirming (owner 25 Dec 2026)', () => {
  const body = carryConfirmWords('Shop', plan([[100_000, 0, 'Ana & Ben'], [120_000, 80_000, null]], 30_000)).body;
  assert.match(body, /₱1,000(\.00)? comes off the bill they have open for Ana & Ben, which closes it\./);
  assert.match(body, /₱1,200(\.00)? comes off the bill they have open, leaving ₱800(\.00)? to pay\./);
  assert.match(body, /The other ₱300(\.00)? comes off their next booking fee/);
  assert.match(carryConfirmed('carried', plan([[250_000, 0, null]], 0)).message, /^₱2,500(\.00)? came off the bill they had open\.$/);
});

test('an amount we could not read is never asked about as if it were known', () => {
  assert.equal(readBookingOffPlan(null), null);
  assert.equal(readBookingOffPlan({ carried_centavos: 'x', bills: [] }), null);
});

test('a bill a credit paid in full says so, and never reads as cancelled', () => {
  assert.match(carryOnTheBill({ feeCentavos: 100_000, carriedCentavos: 100_000 })!, /pays all of it, so there is nothing to send/);
  const paid = { orderStatus: 'cancelled', chargeStatus: 'paid', cashCentavos: 0, carriedCentavos: 100_000 };
  assert.equal(billPaidByCredit(paid), true);
  // A bill closed because its booking ended, or a gift ticket paid, is not a credit's doing.
  assert.equal(billPaidByCredit({ ...paid, chargeStatus: 'cancelled_unbilled' }), false);
  assert.equal(billPaidByCredit({ ...paid, carriedCentavos: 0 }), false);
  assert.equal(billPaidByCredit({ ...paid, cashCentavos: null, orderStatus: 'submitted' }), false);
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
  // The look comes first and changes nothing; the press that moves money is the second call.
  assert.ok(fn.indexOf('booking_fee_booking_off_preview') < fn.indexOf("'booking_fee_confirm_booking_off'"));
  assert.doesNotMatch(fn, /emitNotification|sendEmail/);
});

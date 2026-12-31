/**
 * THE UNPAID FEE OF A BOOKING THAT ENDED IS ON HOLD (owner, 30 Dec 2026, "Hold the unpaid fee"): nothing to pay, nothing late,
 * until an admin says whether the booking is off. What the shop and the admin read.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sentRowCopy } from './booking-fee-disclosure';
import { carryConfirmed, carryConfirmWords, notOffConfirmed, notOffWords, readBookingOffPlan } from './booking-fee-carry';
import { BOOKING_FEE_RETURNED_SERVICE_PREFIX, bookingFeeLockServiceKey, chargeIdFromBookingFeeLockServiceKey, isAnyBookingFeeServiceKey } from './booking-fee-lock';
import { overdueTopUps } from './booking-fee-top-up';
import { asksToBePaid, BILL_SENT_WORDS, feeOnHoldWords } from './payment-so-far';
import { isVendorBookingFeeServiceKey, VENDOR_BOOKING_FEE_SERVICE_KEY_LIKE } from './vendor-booking-fees';

const ID = '0b9e7c1e-1111-4222-8333-444455556666';
const src = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');

test('a bill on hold asks for nothing', () => {
  assert.equal(asksToBePaid('held'), false);
  assert.equal(asksToBePaid(null), true);
  assert.equal(feeOnHoldWords(1500), 'Your booking fee of ₱1,500 is on hold. Setnayan checks that this booking is off, then it closes. Nothing to pay now.');
  assert.doesNotMatch(feeOnHoldWords(null), /₱|\d/, 'somebody who may not see fee amounts reads no amount');
  assert.equal(BILL_SENT_WORDS.held.pill, 'On hold');
  const row = sentRowCopy({ orderId: 'o', amountPhp: 1500, eventId: 'e', coupleName: 'Bea & Diego', dueOn: '2026-12-01', introducedOn: null, referenceCode: null, sent: 'held' } as Parameters<typeof sentRowCopy>[0], 'Booking fee');
  assert.ok(row);
  assert.doesNotMatch(JSON.stringify(row), /overdue|due /i);
});

test('a top-up on hold is not overdue, so it stops no yes to another booking', () => {
  const late = { orderId: 'o', amountPhp: 500, dueOn: '2026-12-01', topUp: true };
  assert.equal(overdueTopUps([late], '2026-12-30').length, 1);
  assert.equal(overdueTopUps([{ ...late, sent: 'held' }], '2026-12-30').length, 0);
});

test('the old bill of a fee that was given back is still a booking fee, and settles nothing', () => {
  const old = `${BOOKING_FEE_RETURNED_SERVICE_PREFIX}${ID}`;
  const now = bookingFeeLockServiceKey(ID);
  for (const k of [old, now]) {
    assert.equal(isAnyBookingFeeServiceKey(k), true, k);
    assert.equal(isVendorBookingFeeServiceKey(k), true, k);
    // The shop's own list asks the database with LIKE, where `_` stands for any one character.
    const like = new RegExp(`^${VENDOR_BOOKING_FEE_SERVICE_KEY_LIKE.replace(/%/g, '.*').replace(/_/g, '.')}$`);
    assert.match(k, like);
  }
  assert.equal(chargeIdFromBookingFeeLockServiceKey(now), ID);
  assert.equal(chargeIdFromBookingFeeLockServiceKey(old), null, 'a late word about the old payment must not settle the new bill');
});

test('the admin reads what each answer does, with the amount, before giving it', () => {
  const plan = readBookingOffPlan({ result: 'ready', carried_centavos: 0, closed_centavos: 150000, bills: [], waiting_centavos: 0 })!;
  assert.ok(plan, 'an unpaid fee alone is a plan too');
  const off = carryConfirmWords('Kusina', plan).body;
  assert.match(off, /unpaid booking fee of ₱1,500(\.00)? closes/);
  assert.doesNotMatch(off, /cash is sent back|comes off/);
  const both = carryConfirmWords('Kusina', readBookingOffPlan({ result: 'ready', carried_centavos: 100000, closed_centavos: 50000, bills: [], waiting_centavos: 100000 })!).body;
  assert.match(both, /paid ₱1,000/);
  assert.match(both, /₱500(\.00)? closes/);
  assert.equal(readBookingOffPlan({ result: 'ready', carried_centavos: 0 }), null);
  assert.match(notOffWords('Kusina', 150000).body, /₱1,500(\.00)? is due again, 7 days from now/);
  assert.match(notOffWords('Kusina', 150000, true).body, /new bill of ₱1,500(\.00)?, due 7 days from now/);
});

test('nothing but a real answer is said as done', () => {
  assert.equal(carryConfirmed('closed', null).ok, true);
  assert.equal(notOffConfirmed('due_again', '2027-01-06T04:00:00Z').ok, true);
  for (const r of ['payment_being_checked', 'already_answered', undefined]) assert.equal(carryConfirmed(r, null).ok, false, String(r));
  for (const r of ['payment_being_checked', 'not_waiting', 'order_closed', 'not_found', undefined]) assert.equal(notOffConfirmed(r, null).ok, false, String(r));
});

test('the desk: a fee on hold leaves the owed list, waits for a sent payment, and only an admin with payments answers', () => {
  const page = src('app/admin/booking-fees/page.tsx');
  assert.match(page, /const charges = everyCharge\.filter\(\(c\) => !onHold\.includes\(c\)\)/);
  assert.match(page, /<HeldFeesSection/);
  const section = src('app/admin/booking-fees/held-fees-section.tsx');
  assert.match(section, /f\.paymentHref \? \(\s*<ActionButton[^\n]*href=\{f\.paymentHref\}/, 'a sent payment is checked first');
  assert.match(section, /<AreaFence area="payments" level="escalated"/);
  const act = src('app/admin/booking-fees/actions.ts');
  const body = act.slice(act.indexOf('export async function confirmBookingIsOff'));
  assert.ok(body.indexOf('adminCanRefusal(') > 0 && body.indexOf('adminCanRefusal(') < body.indexOf('bookingIsNotOff('), 'the gate comes before either answer');
});

test('Setnayan’s answer on a booking and the answer on its fee are two answers', () => {
  const desk = src('app/admin/force-majeure/actions.ts');
  assert.doesNotMatch(desk, /booking_fee_confirm/);
  assert.match(src('app/admin/force-majeure/page.tsx'), /<EndAsksSection \/>/);
  assert.match(src('app/admin/force-majeure/end-asks-section.tsx'), /The booking fee is a second answer/);
  assert.match(src('app/admin/force-majeure/end-ask-answer.tsx'), /Both sides read this/);
});

test('an ended booking keeps its ways on: the report, this shop again, another supplier', () => {
  assert.match(src('app/dashboard/[eventId]/disputes/page.tsx'), /\.or\(`status\.in\.\(\$\{\[\.\.\.BOOKED_EVENT_VENDOR_STATUSES, 'shortlisted'\]\.join\(','\)\}\),lock_agreed_at\.not\.is\.null`\)/);
  assert.match(src('app/dashboard/[eventId]/vendors/[vendorId]/workspace/page.tsx'), /return hasEnded && isHost \? <DisputeLinkButton/);
  const couple = src('app/_components/booking-end/for-the-couple.tsx');
  assert.match(couple, /askAgain=\{\{\}\}/);
  assert.match(couple, /p\.reader\.mayAsk \?/, 'only who may ask is offered the ways on');
  assert.match(src('app/_components/booking-end/booking-end.tsx'), /props\.onward && bookingHasEnded\(props\.read\)/);
});

test('the desk is read behind its page’s own check, and the amounts and the answer are an admin’s', () => {
  const section = src('app/admin/force-majeure/end-asks-section.tsx');
  assert.match(section, /await requireAdmin\(\);\s*const \{ data: decides \} = await \(await createClient\(\)\)\.rpc\('is_admin'\);\s*const asks = await readEndAsksOnTheDesk\(\{ money: decides === true \}\)/);
  assert.match(section, /decides \? <EndAskAnswer[^>]*\/> : <p[^>]*>An admin answers this\.<\/p>/);
  const read = src('lib/booking-end.server.ts');
  const body = read.slice(read.indexOf('export async function readEndAsksOnTheDesk('));
  assert.ok(body.indexOf('if (!may.money) return { ...about, money: null };') < body.indexOf(".from('event_vendor_payments')"), 'the amounts are read for somebody who doesn’t decide');
});

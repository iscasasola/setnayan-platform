/** A refunded booking fee gets an answer (owner 2 Jan 2027): the words, and that no refund goes out before the choice. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { stripComments } from './strip-comments';
import { answerSaid, feeChoiceInWords, givenBackOnTheBill, PART_REFUND_LINE, readFeeChoice, readFeeRefundAsks, withoutAmendedWords } from './booking-fee-given-back';

const src = (p: string) => stripComments(readFileSync(new URL(`../${p}`, import.meta.url), 'utf8'));

test('an answer that cannot be read is no answer', () => {
  for (const bad of [null, undefined, {}, { asks: 'maybe' }, { asks: 'choose' }, 'choose']) assert.equal(readFeeRefundAsks(bad), null);
  assert.deepEqual(readFeeRefundAsks({ asks: 'choose', whole_centavos: '50000' }), { asks: 'choose', wholeCentavos: 50000 });
  assert.equal(readFeeRefundAsks({ asks: 'no_question' })?.asks, 'no_question');
  assert.equal(readFeeChoice('forgiven'), 'forgiven');
  for (const bad of ['', 'off', null]) assert.equal(readFeeChoice(bad), null);
});
test('the second admin reads the choice in words; a part refund says the fee stays paid', () => {
  assert.match(feeChoiceInWords('choose', 'forgiven')!, /^Booking fee: Forgive it\. Nothing is owed/);
  assert.match(feeChoiceInWords('choose', 'billed_again')!, /^Booking fee: Bill it again\. A new bill/);
  assert.ok(feeChoiceInWords('part', 'forgiven')!.endsWith(PART_REFUND_LINE));
  assert.equal(feeChoiceInWords('no_question', 'forgiven'), null);
});
test('only the two answers and a repeat of them read as done', () => {
  const ok = ['forgiven', 'billed_again', 'already'];
  for (const r of [...ok, 'already_paid', 'payment_being_checked', 'booking_off', 'part_refund', 'nobody_to_bill', 'not_given_back', undefined])
    assert.equal(answerSaid(r, null).ok, ok.includes(r ?? ''), String(r));
});
test('every door asks about the fee before money moves, and the record after it never stops over the fee', () => {
  const desk = src('app/admin/payments/actions.ts');
  const byHand = desk.slice(desk.indexOf('export async function refundOrder'), desk.indexOf('async function mayaReverse'));
  const maya = desk.slice(desk.indexOf('async function mayaReverse'), desk.indexOf('async function serviceRemedy'));
  const apply = src('app/admin/payments/apply-refund.server.ts');
  const second = apply.slice(0, apply.indexOf('export async function applyRefund'));
  const record = apply.slice(apply.indexOf('export async function applyRefund'));
  const first = (s: string, a: string, b: string) => assert.ok(s.indexOf(a) > 0 && s.indexOf(a) < s.indexOf(b), `${a} before ${b}`);
  for (const next of ['openLargeRefundApproval(', 'applyRefund(']) first(byHand, 'feeRefundMayGoOn(', next);
  for (const next of ['openLargeRefundApproval(', 'reverseOnMaya(', 'applyRefund(']) first(maya, 'feeRefundMayGoOn(', next);
  for (const next of ['reverseOnMaya(', 'applyRefund(']) first(second, 'feeRefundMayGoOn(', next);
  assert.doesNotMatch(record, /feeRefundMayGoOn/);
  first(record, "feeAsks !== 'part'", 'deactivateOrderSku(');
  first(record, "from('order_refunds').insert", 'answerGivenBackFee(');
});
test('the shop reads what was given back on the bill, and never an amount that could not be read', () => {
  const bill = { orderStatus: 'refunded', orderCentavos: 150000, refundedCentavos: 150000, chargeStatus: 'waived_import', givenBackAt: '2027-01-02T04:00:00Z', choice: null, dueAt: null } as const;
  assert.equal(givenBackOnTheBill(bill), 'Setnayan gave ₱1,500 back. You have nothing to pay for it now.');
  assert.equal(givenBackOnTheBill({ ...bill, choice: 'forgiven' }), 'Setnayan gave ₱1,500 back. Nothing is owed for this booking.');
  assert.equal(givenBackOnTheBill({ ...bill, chargeStatus: 'pending', choice: 'billed_again' }), 'Setnayan gave ₱1,500 back. A new bill for it is in your booking fees.');
  assert.equal(givenBackOnTheBill({ ...bill, chargeStatus: 'paid', choice: 'billed_again' }), 'Setnayan gave ₱1,500 back.');
  assert.equal(givenBackOnTheBill({ ...bill, chargeStatus: 'carried_over', givenBackAt: null }), 'Setnayan gave ₱1,500 back.');
  assert.equal(givenBackOnTheBill({ ...bill, chargeStatus: 'paid', givenBackAt: null, refundedCentavos: 50000 }), 'Setnayan gave ₱500 of this fee back. The fee stays paid. Nothing more to pay.');
  assert.equal(givenBackOnTheBill({ ...bill, refundedCentavos: null }), null);
  const next = { ...bill, orderStatus: 'submitted', refundedCentavos: null, chargeStatus: 'pending', choice: 'billed_again', dueAt: '2027-01-09T04:00:00Z' } as const;
  assert.equal(givenBackOnTheBill(next), 'Setnayan gave your earlier payment back, so this is a new bill. Pay it by Jan 9, 2027.');
  assert.equal(givenBackOnTheBill({ ...next, givenBackAt: null }), null);
  assert.equal(withoutAmendedWords('Setnayan booking fee — amended booking'), 'Setnayan booking fee');
});

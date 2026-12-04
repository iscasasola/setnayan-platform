/**
 * A TEST RUN CARRIES NO BOOKING FEE (owner 30 Nov 2026) — the pure rule and its place in the lock decision.
 *
 *   1 · all test accounts (couple + shop owner) ⇒ test run; the owner's internal account counts as one.
 *   2 · one real couple, a couple member with no account, no couple at all, a real shop owner, an unreadable owner
 *       ⇒ NOT a test run (billed as usual).
 *   3 · `decideLockFee` puts the test run above every other arm: no fee, no order, no place in Setnayan's count —
 *       even when the booking would otherwise be billed, sit in a launch offer or spend a ticket.
 *   4 · SABOTAGE (built in): a rule that checks only the shop owner, or only "some" couple, is caught by these cases.
 *
 * The SQL half (`booking_fee_is_test_run`) is held to the same cases in
 * tests/db/test-runs-carry-no-booking-fee.db.test.ts.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTestRunBooking, type FeeRuleAccount } from './booking-fee-test-run';
import { decideLockFee } from './booking-fee-lock';
import { BOOKING_FEE } from './booking-fee';
import { TEST_RUN_CASES } from './booking-fee-test-run-cases';

test('1–2 · every case answers as the owner ruled', () => {
  for (const c of TEST_RUN_CASES) {
    assert.equal(isTestRunBooking(c.input), c.testRun, c.name);
  }
});

test('2 · the rule fails toward billing on every unknown', () => {
  const tester: FeeRuleAccount = { isTestAccount: true, isInternal: false };
  assert.equal(isTestRunBooking({ couples: [], shopOwner: tester }), false, 'no couple at all');
  assert.equal(isTestRunBooking({ couples: [null], shopOwner: tester }), false, 'a couple member with no account');
  assert.equal(isTestRunBooking({ couples: [tester], shopOwner: null }), false, 'an unreadable shop owner');
  assert.equal(
    isTestRunBooking({ couples: [{ isTestAccount: null, isInternal: undefined }], shopOwner: tester }),
    false,
    'unread flags',
  );
});

const BASE = {
  flagEnabled: true,
  onPlatform: true,
  attribution: 'sourced' as const,
  forYou: true,
  shopVerified: true,
  frozenFree: false,
  launchOffer: false,
  promoWindow: false,
  agreedTotalPhp: 100_000,
  schedule: BOOKING_FEE,
  nextPlatformNumber: 7,
  freeEveryNth: 100_000,
  ticketWaiting: false,
};

test('3 · a test run is never billed, whatever else is true', () => {
  const billed = decideLockFee({ ...BASE });
  assert.equal(billed.reason, 'billed', 'the control booking must be billed for this test to mean anything');
  for (const extra of [{}, { launchOffer: true }, { ticketWaiting: true }, { forYou: false }, { attribution: 'import' as const }]) {
    const d = decideLockFee({ ...BASE, ...extra, testRun: true });
    assert.equal(d.reason, 'test_run', JSON.stringify(extra));
    assert.equal(d.free, true);
    assert.equal(d.feePhp, 0);
    assert.equal(d.computedFeePhp, 0, 'a test run records no fee (waived_import, computed 0)');
    assert.equal(d.createOrder, false, 'a test run issues no bill');
    assert.equal(d.takesPlatformNumber, false, "a test run takes no place in Setnayan's count");
    assert.equal(d.charge, true, 'a test run still makes the ₱0 charge row');
  }
  assert.equal(decideLockFee({ ...BASE, testRun: false }).reason, 'billed', 'testRun:false changes nothing');
  assert.equal(decideLockFee({ ...BASE, flagEnabled: false, testRun: true }).reason, 'off', 'flag off still wins');
});

test('4 · SABOTAGE: weaker rules are caught by the cases', () => {
  const ownerOnly = (i: (typeof TEST_RUN_CASES)[number]['input']) =>
    !!i.shopOwner && (i.shopOwner.isTestAccount === true || i.shopOwner.isInternal === true);
  const anyCouple = (i: (typeof TEST_RUN_CASES)[number]['input']) =>
    i.couples.some((c) => !!c && (c.isTestAccount === true || c.isInternal === true)) && ownerOnly(i);
  for (const weak of [ownerOnly, anyCouple]) {
    const wrong = TEST_RUN_CASES.filter((c) => weak(c.input) !== c.testRun);
    assert.ok(wrong.length > 0, `a weaker rule (${weak.name}) passed every case — the cases prove nothing`);
  }
});

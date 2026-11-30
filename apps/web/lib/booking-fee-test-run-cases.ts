/**
 * The cases both halves of the test-run rule must answer the same way: `isTestRunBooking` (lib/booking-fee-test-run.ts)
 * and `public.booking_fee_is_test_run` (migration 20271370485360). Read by lib/booking-fee-test-run.test.ts and by
 * tests/db/test-runs-carry-no-booking-fee.db.test.ts, so a case added here is checked on both sides.
 */
import type { FeeRuleAccount } from './booking-fee-test-run';

const TEST: FeeRuleAccount = { isTestAccount: true, isInternal: false };
const OWNER: FeeRuleAccount = { isTestAccount: false, isInternal: true };
const REAL: FeeRuleAccount = { isTestAccount: false, isInternal: false };

export type TestRunCase = {
  name: string;
  input: { couples: FeeRuleAccount[]; shopOwner: FeeRuleAccount };
  testRun: boolean;
};

export const TEST_RUN_CASES: readonly TestRunCase[] = [
  { name: 'a test couple books a test shop', input: { couples: [TEST], shopOwner: TEST }, testRun: true },
  { name: 'two test couples, a test shop', input: { couples: [TEST, TEST], shopOwner: TEST }, testRun: true },
  { name: "the owner's internal account books a test shop", input: { couples: [OWNER], shopOwner: TEST }, testRun: true },
  { name: "a test couple books the owner's own shop", input: { couples: [TEST], shopOwner: OWNER }, testRun: true },
  { name: 'a REAL couple books a test shop', input: { couples: [REAL], shopOwner: TEST }, testRun: false },
  { name: 'a test couple books a REAL shop', input: { couples: [TEST], shopOwner: REAL }, testRun: false },
  { name: 'a test couple and a REAL co-couple', input: { couples: [TEST, REAL], shopOwner: TEST }, testRun: false },
  { name: 'a real couple, a real shop', input: { couples: [REAL], shopOwner: REAL }, testRun: false },
  { name: 'an event with no couple', input: { couples: [], shopOwner: TEST }, testRun: false },
];

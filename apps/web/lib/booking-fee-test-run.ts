/**
 * A TEST RUN CARRIES NO BOOKING FEE — owner 30 Nov 2026, verbatim: *"yes waive all fees on test run"*.
 *
 * The pure twin of `public.booking_fee_is_test_run(event, shop)` (migration 20271370485360), which is the rule that
 * BILLS: both functions that make a `booking_fee_charges` row ask it before any other arm, and a test run gets the
 * ₱0 `waived_import` charge — settled the instant it is made, so the booking is fully booked on both sides and the
 * couple can record payments at once. `tests/db/test-runs-carry-no-booking-fee.db.test.ts` runs every case below
 * through both halves and requires the same answer.
 *
 * WHO IS A TEST ACCOUNT: `users.is_test_account` (admin-only; it means "no booking fee" and nothing else) OR
 * `users.is_internal` (the owner's own account). The five testnayan accounts are deliberately NOT internal —
 * `is_internal` opens every paywall, and they exist to test the paywalls.
 *
 * THE RULE: the event has at least one couple, EVERY couple account is a test account, AND the shop's owner is one
 * too. A couple member with no account, one real account anywhere, or a shop with no readable owner ⇒ FALSE: the rule
 * fails toward billing. A team member who presses the button does not matter — the shop's owner decides.
 */
export type FeeRuleAccount = {
  isTestAccount: boolean | null | undefined;
  isInternal: boolean | null | undefined;
} | null;

function isTestAccount(a: FeeRuleAccount | undefined): boolean {
  return !!a && (a.isTestAccount === true || a.isInternal === true);
}

export function isTestRunBooking(args: {
  /** Every couple on the event's roster (`event_members`, member_type 'couple'); null = a member with no account. */
  couples: ReadonlyArray<FeeRuleAccount>;
  /** The account that owns the shop (`vendor_profiles.user_id`); null = unreadable. */
  shopOwner: FeeRuleAccount;
}): boolean {
  if (args.couples.length === 0) return false;
  if (!args.couples.every(isTestAccount)) return false;
  return isTestAccount(args.shopOwner);
}

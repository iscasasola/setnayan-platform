/**
 * A TEST SHOP IS NEVER OFFERED TO A SEARCH ENGINE — owner 2026-12-05 ("Yes" to: a shop owned by a test account or
 * the owner's own account is left out of the sitemap and is `noindex`; people can still open it, so test walks work).
 *
 * Why a rule and not a flag: the 2026-09-30 data migration (`20271256763663_trial_shops_are_demo_shops.sql`) set
 * `is_demo` on SetnaProd to take it out of the sitemap, and on 2026-12-05 SetnaProd was in the sitemap again with
 * two testnayan shops ("TEST W2 Walk Cakes", "Liwanag Lights & Sound") — a per-shop flag is lost the next time
 * someone edits the shop. The OWNER's account does not change, so every shop it opens is covered, including ones
 * nobody has made yet.
 *
 * WHO IS A TEST ACCOUNT: the same definition the booking-fee waiver uses (lib/booking-fee-test-run.ts) —
 * `users.is_test_account` (the five testnayan accounts) OR `users.is_internal` (the owner's own account). One
 * meaning of "test account" in the codebase, never a second list.
 */
export type ShopOwnerFlags = { is_test_account?: boolean | null; is_internal?: boolean | null } | null | undefined;

export function ownerIsTestAccount(u: ShopOwnerFlags): boolean {
  return !!u && (u.is_test_account === true || u.is_internal === true);
}

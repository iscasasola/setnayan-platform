/**
 * 🚪 WHO MAY TURN TWO-STEP SIGN-IN OFF — the ONE place that decides (plan #8879 § 3.2, § 3.6).
 *
 * The rule belongs to the ACCOUNT's roles, never to the page it is asked from: the same answer on a host's Profile
 * and on a supplier's Settings › Account.
 *
 * PR 1 (this one) decides nothing yet: everyone may remove it, and Supabase itself still asks for a code first (it
 * needs an `aal2` session to remove a verified factor). The two later rules land HERE and nowhere else:
 *   · PR 2 — an account holding an admin role keeps it on: `{ allowed: false, words: 'Admins keep two-step sign-in on.' }`;
 *   · PR 3 — a shop owner or Shop Manager needs a strong session first (`isStrongSession`).
 */

export type TwoStepAccount = {
  /** `isAdminProfile` — wired by PR 2. */
  isAdmin: boolean;
  /** Owner or Shop Manager of a shop (`resolveVendorRole`) — wired by PR 3. */
  holdsShopMoney: boolean;
};

export type RemoveRule = { allowed: true } | { allowed: false; words: string };

export function whoMayRemoveTwoStep(account: TwoStepAccount): RemoveRule {
  // PR 1 lets everyone remove it (removing needs the code: the gate holds an aal1 session); PR 2 / PR 3 change this body only.
  void account;
  return { allowed: true };
}

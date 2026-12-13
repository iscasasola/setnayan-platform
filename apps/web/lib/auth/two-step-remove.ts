/**
 * 🚪 WHO MAY TURN TWO-STEP SIGN-IN OFF — the ONE place that decides (plan #8879 § 3.2, § 3.6).
 *
 * The rule belongs to the ACCOUNT's roles, never to the page it is asked from: the same answer on a host's Profile
 * and on a supplier's Settings › Account.
 *
 * Supabase itself always asks for a code first (it needs an `aal2` session to remove a verified factor). The rules
 * land HERE and nowhere else:
 *   · PR 2 — an account holding an admin role keeps it on: `{ allowed: false, words: 'Admins keep two-step sign-in on.' }`;
 *   · PR 3 — a shop owner or Shop Manager needs a strong session first (`isStrongSession`).
 */

export type TwoStepAccount = {
  /** `isAdminProfile` — wired by PR 2. */
  isAdmin: boolean;
  /** Owner or Shop Manager of a shop (`resolveVendorRole`) — wired by PR 3. */
  holdsShopMoney: boolean;
  /** How many verified authenticators the account has (controller, 13 Dec 2026: several are allowed). */
  factorCount: number;
};

export type RemoveRule = { allowed: true } | { allowed: false; words: string };

/** The words in place of Remove for an account that holds an admin role (plan § 3.6). */
export const ADMINS_KEEP_TWO_STEP = 'Admins keep at least one.';

export function whoMayRemoveTwoStep(account: TwoStepAccount): RemoveRule {
  // PR 2: admins are Required (Q3), so an account holding an admin role cannot take its authenticator off. If one is
  // removed anyway through the auth server, the admin gate finds none and sends the account to set-up (require-admin).
  // With a second authenticator an admin may remove one; the LAST one stays (controller, 13 Dec 2026).
  if (account.isAdmin && account.factorCount <= 1) return { allowed: false, words: ADMINS_KEEP_TWO_STEP };
  // Everyone else may remove it; Supabase itself asks for a code first (removing a verified factor needs `aal2`), which
  // is the strong session a shop owner or Shop Manager needs (PR 3's rule is met by that step).
  return { allowed: true };
}

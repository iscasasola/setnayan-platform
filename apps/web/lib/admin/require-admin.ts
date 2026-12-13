import { cache } from 'react';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { loginRedirectPath } from '@/lib/auth';
import { readAssurance, secondStepOwed } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { routes } from '@/lib/routes';
import { isAdminProfile } from './admin-predicate';

/**
 * THE admin predicate lives in `./admin-predicate` (pure + dependency-free so
 * it is unit-testable); re-exported here so app code has ONE import site for
 * the admin gate. Never hand-roll a narrower copy of it — see the comment on
 * `requireAdmin` in `app/admin/editorial-review/[editorialId]/actions.ts`.
 */
export { isAdminProfile, type AdminProfileRow } from './admin-predicate';

/**
 * Shared admin gate — council fix #1 (2026-07-09).
 *
 * WHY: the only auth check in front of /admin pages was the layout's isAdmin
 * block, and a Next.js layout is NOT a safe auth boundary — it doesn't re-run
 * on soft navigation or crafted RSC requests, while the pages under it call
 * createAdminClient() (the RLS-bypassing service-role client) with zero auth
 * of their own. Every admin PAGE that touches the service-role client must
 * call requireAdmin() itself; server ACTIONS call requireAdminAction().
 *
 * The underlying user + profile lookup is cache()'d, so layout + page +
 * /admin/work calling the gate in the same request costs ONE profile query.
 *
 * ROLLOUT: this PR gates the Overview page + refactors the layout and the
 * payments actions onto the shared helper. Rolling the call out to the other
 * ~58 admin pages is a mechanical follow-up PR (tracked in the changelog
 * fragment) — the layout gate still covers the common path meanwhile.
 */
const getAdminGate = cache(
  async (): Promise<{ userId: string | null; isAdmin: boolean }> => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { userId: null, isAdmin: false };
    const { data: me } = await supabase
      .from('users')
      .select('is_internal, is_team_member, account_type')
      .eq('user_id', user.id)
      .maybeSingle();
    return {
      userId: user.id,
      isAdmin: isAdminProfile(me),
    };
  },
);

/**
 * Where a signed-in account that is not on the team is sent from any admin page: Home (`/`, which opens the
 * account's own Home by `landingForAccount`). Pure so a test can hold it.
 */
export const NOT_ADMIN_LANDING = '/';

/**
 * Page/layout gate: unauthenticated → login redirect; authenticated non-admin → Home.
 *
 * 🏠 A NON-ADMIN GOES HOME, NOT TO A 404 (Batch 0 · L1, MASTER-PLAN A8 + D6, walk 27 Nov). This answered `notFound()`
 * so the console would not "leak its own existence". In practice it stranded people: a sign-in whose `next` was
 * `/admin` (an account added on a phone an admin had used) landed on "This page doesn't exist", and every such visit
 * was logged in Admin › Problems as a not_found, noise the team had to read. The owner's ruling is Home: the account
 * is sent to its own Home instead, and nothing is logged. A server ACTION still
 * refuses with Forbidden below (an action cannot redirect a person who never asked to go anywhere).
 */
export async function requireAdmin(): Promise<{ userId: string }> {
  const gate = await getAdminGate();
  if (!gate.userId) redirect(loginRedirectPath('/admin'));
  if (!gate.isAdmin) redirect(NOT_ADMIN_LANDING);
  await requireAdminSecondStep();
  return { userId: gate.userId };
}

/**
 * 🔐 ADMINS MUST USE TWO-STEP SIGN-IN (plan #8879 § 3.1 / § 3.3, PR 2; owner Q3, 8 Dec 2026: required, no opt-out).
 *
 * Runs AFTER the admin check, so only an account that holds an admin role is ever asked here; its host and supplier
 * pages never are (the step belongs to the account, the role decides only WHEN it is asked). One session, one level:
 * a code entered here also covers that account's supplier money settings on the same device, and the reverse.
 *
 *  · strong (a code was entered, `aal2`, or a Face ID / passkey sign-in, Q4) → through;
 *  · an authenticator but no code yet, OR a level that could not be read → the code step (it says "Couldn't check"
 *    on a failed read: fail closed, never the admin page);
 *  · no authenticator yet → the set-up step, which leads to Profile › Sign-in & security.
 *
 * A REDIRECT for pages AND actions. `requireAdminAction` is called by ~230 actions and also by render-time readers
 * (`getMyAdminPowers`), so a thrown error would surface as a crash page; a redirect is honoured in both. An action
 * whose own try/catch swallows the redirect still never runs its write: it fails, closed.
 *
 * Only while two-step sign-in is ON (`TWO_STEP_SIGN_IN_ENABLED`). With it off nobody can set an authenticator up in
 * the app, so requiring one would lock every admin out. The owner sets theirs up before the flag goes on (Q3).
 */
async function requireAdminSecondStep(): Promise<void> {
  if (!twoStepSignInOn()) return;
  const owed = secondStepOwed(await readAssurance());
  if (owed === null) return;
  redirect(routes.loginCode('/admin', owed === 'setup'));
}

/**
 * Server-action gate: actions can't render a not-found boundary, so a
 * non-admin caller gets a thrown Forbidden instead (the contract the payments
 * actions' local requireAdmin already had before it was promoted here).
 */
export async function requireAdminAction(): Promise<{ userId: string }> {
  const gate = await getAdminGate();
  if (!gate.userId) redirect('/login');
  if (!gate.isAdmin) throw new Error('Forbidden');
  await requireAdminSecondStep();
  return { userId: gate.userId };
}

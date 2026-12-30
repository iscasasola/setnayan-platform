/**
 * /login/code — THE SIGN-IN CODE STEP as a page (two-step sign-in, plan #8879 § 3.5; drawing frames P4 · P4e · P5).
 *
 * Reached by a redirect: a whole-page password sign-in on an account with an authenticator (`signInWithPassword` →
 * `routes.loginCode(next)`); THE TWO-STEP GATE in the middleware (lib/auth/two-step-gate.ts), which holds every
 * signed-in session that owes its code here, however it signed in; and later a page that needs a strong session
 * (`requireStrongSession`, PR 2 / PR 3). The in-place sign-in card shows the same step without coming here.
 *
 * It reads the level once (`readAssurance`, the one reader) and:
 *   · nobody signed in → the sign-in page, keeping `next`; after the gate could not check (`?check=1`) it does not
 *     redirect but draws "Couldn't check your sign-in" + Sign in (review 3 › B1: a session signed out on another
 *     device must never bounce between this page and /login);
 *   · already strong, or nothing owed → straight on to `next`;
 *   · `?setup=1` and no authenticator yet → one line and one button to set it up (Profile › Sign-in & security);
 *   · otherwise the code step, in the sign-in card. A failed read is never a pass: the step reads the list again from
 *     the browser, and draws "Couldn't check your sign-in" if that fails too.
 *   · `?check=1` = the gate could not check this sign-in. If this page finds nothing owed, it still does NOT forward on
 *     its own (the gate would send the person straight back, a loop): it opens on "Couldn't check" + Try again.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { isStrongSession, owesCode, readAssurance } from '@/lib/auth/assurance';
import { routes } from '@/lib/routes';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { CodeStepCard } from './code-step-card';

export const metadata: Metadata = {
  title: 'Enter your code',
  robots: { index: false, follow: false },
};

/** Profile › Sign-in & security, where the authenticator is added. */
const SECURITY_PANE_HREF = `${routes.dashboard.profile.index()}?tab=security`;

export default async function LoginCodePage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; setup?: string; check?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next ?? '/');
  const unsure = params.check === '1';
  const [user, assurance] = await Promise.all([getCurrentUser(), readAssurance()]);
  if (!user || user.is_anonymous || !assurance.signedIn) {
    const signInHref = next === '/' ? routes.login() : `${routes.login()}?next=${encodeURIComponent(next)}`;
    if (unsure) return <CodeStepCard mode="signed-out" next={next} setupHref={SECURITY_PANE_HREF} signInHref={signInHref} />;
    redirect(signInHref);
  }
  if (isStrongSession(assurance)) redirect(next);

  const noAuthenticator = assurance.factors === 'read' && assurance.next === 'aal1';
  // Set-up is offered only once enrolment is open (`twoStepSignInOn`, default off; ON before or with M1, #8900).
  if (params.setup === '1' && noAuthenticator && !twoStepSignInOn()) redirect(next);
  if (params.setup === '1' && noAuthenticator) {
    return <CodeStepCard mode="setup" next={next} setupHref={routes.twoStepSetup(next)} />;
  }
  if (!owesCode(assurance)) {
    if (!unsure) redirect(next);
    return <CodeStepCard mode="code" next={next} unread setupHref={SECURITY_PANE_HREF} />;
  }

  // A failed read here is not "no authenticator": the step reads the list again from the browser and goes on by
  // itself only if that list holds none (so an account without two-step sign-in is not held by a hiccup). After the
  // gate could not check (`check=1`) it opens on "Couldn't check" and waits for Try again instead: no loop.
  return (
    <CodeStepCard mode="code" next={next} unread={unsure && assurance.factors === 'failed'} setupHref={SECURITY_PANE_HREF} />
  );
}

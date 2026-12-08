/**
 * /login/code — THE SIGN-IN CODE STEP as a page (two-step sign-in, plan #8879 § 3.5; drawing frames P4 · P4e · P5).
 *
 * Reached by a redirect: a whole-page password sign-in on an account with an authenticator (`signInWithPassword` →
 * `routes.loginCode(next)`), and later a page that needs a strong session (`requireStrongSession`, PR 2 / PR 3). The
 * in-place sign-in card shows the same step without coming here.
 *
 * It reads the level once (`readAssurance`, the one reader) and:
 *   · nobody signed in → the sign-in page, keeping `next`;
 *   · already strong, or nothing owed → straight on to `next`;
 *   · `?setup=1` and no authenticator yet → one line and one button to set it up (Profile › Sign-in & security);
 *   · otherwise the code step, in the sign-in card. A failed read draws "Couldn't check your sign-in", never a pass.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { getCurrentUser, safeNext } from '@/lib/auth';
import { isStrongSession, owesCode, readAssurance } from '@/lib/auth/assurance';
import { routes } from '@/lib/routes';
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
  searchParams: Promise<{ next?: string; setup?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next ?? '/');
  const [user, assurance] = await Promise.all([getCurrentUser(), readAssurance()]);
  if (!user || user.is_anonymous || !assurance.signedIn) {
    redirect(next === '/' ? routes.login() : `${routes.login()}?next=${encodeURIComponent(next)}`);
  }
  if (isStrongSession(assurance)) redirect(next);

  const noAuthenticator = assurance.factors === 'read' && assurance.next === 'aal1';
  if (params.setup === '1' && noAuthenticator) {
    return <CodeStepCard mode="setup" next={next} setupHref={SECURITY_PANE_HREF} />;
  }
  if (!owesCode(assurance)) redirect(next);

  return <CodeStepCard mode="code" next={next} unread={assurance.factors === 'failed'} setupHref={SECURITY_PANE_HREF} />;
}

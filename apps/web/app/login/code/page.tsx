/**
 * /login/code — "Enter your code": the second step of a sign-in that arrived by REDIRECT (drawing
 * `auth_mfa_biometric_2026-12-08.html` P4, P4e, P5; plan § 3.5).
 *
 * Doors: the password sign-in route (`app/login/actions.ts`), Google / Apple / an email link (`/auth/callback`,
 * `/auth/confirm`), the desktop app's loopback (`lib/desktop-oauth.ts`) — each through `routes.loginCode` — and, from
 * PR 2, the admin gate (`requireStrongSession`). The in-place card over a page reaches the same step without leaving
 * the page.
 *
 * It is the ONE sign-in card (`SignInCardModal`), its content swapped for the code step — never a second layout. The
 * level is asked of the one reader (`lib/auth/assurance.ts`):
 *   · signed out → the sign-in card, keeping `next`;
 *   · nothing owed (no authenticator, or the code already given) → straight on to `next`;
 *   · `?setup=1` and no authenticator → the Two-step sign-in row on Profile › Sign-in & security, to add one;
 *   · owed → "Enter your code". A factor list that could not be read is owed too, and the card says it couldn't check
 *     and offers Try again (fails closed, Hard rule 4).
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignInCardModal } from '../_components/sign-in-card-modal';
import { getLoginView, type LoginSearchParams } from '../_components/login-data';
import { readAssurance, owesSecondStep, secondStepOf } from '@/lib/auth/assurance';
import { loginRedirectPath } from '@/lib/auth';
import { safeNext } from '@/lib/safe-next';
import { routes } from '@/lib/routes';

export const metadata: Metadata = {
  title: 'Enter your code',
  robots: { index: false, follow: false },
};

export default async function LoginCodePage({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams & { setup?: string }>;
}) {
  const params = await searchParams;
  const next = safeNext(params.next);
  const [assurance, view] = await Promise.all([readAssurance(), getLoginView({ next })]);

  if (!assurance.signedIn) redirect(loginRedirectPath(next));
  if (params.setup === '1' && assurance.factors === 'read' && assurance.next !== 'aal2') {
    redirect(`${routes.dashboard.profile.index()}?tab=security#two-step`);
  }
  if (!owesSecondStep(assurance)) redirect(next);

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <SignInCardModal
        // No ✕ on the code step (drawn without one): the way on is the code, a backup code or "Lost your phone?".
        dismissHref={null}
        next={next}
        signupHref={view.signupHref}
        showOAuth={false}
        desktopOAuth={false}
        nativeOAuth={false}
        secondStep={secondStepOf(assurance)}
      />
    </main>
  );
}

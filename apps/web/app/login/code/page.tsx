/**
 * /login/code — THE SIGN-IN'S CODE STEP as a page (two-step sign-in, drawing `auth_mfa_biometric_2026-12-08.html` P4 ·
 * P4e · P5; plan `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 3.5).
 *
 * Reached by a redirect after a first step — a password on /login, Google or Apple through /auth/callback, an email
 * link through /auth/confirm, the desktop app's loopback (`afterFirstStep`, `lib/auth/assurance.ts`) — and later by the
 * gates of PR 2 and PR 3 (`requireStrongSession`). It is the SAME sign-in card (`SignInCardModal` → `SignInCard`),
 * turned into "Enter your code".
 *
 * Nobody who owes no code ever sees it: signed out → /login (keeping `next`); already strong, or no second factor →
 * straight on to `next`. A factor list that could not be read is NOT a pass: the card says it could not check and
 * offers Try again. `?setup=1` with no authenticator yet (a strong session was asked for) opens the set-up sheet on
 * Profile › Sign-in & security.
 */
import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { safeNext, loginRedirectPath } from '@/lib/auth';
import { readAssurance, readBackupCodes, isStrongSession, secondStepFrom } from '@/lib/auth/assurance';
import { routes } from '@/lib/routes';
import { SignInCardModal } from '../_components/sign-in-card-modal';

export const metadata: Metadata = {
  title: 'Enter your code',
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ next?: string; setup?: string }> };

export default async function LoginCodePage({ searchParams }: Props) {
  const search = await searchParams;
  const next = safeNext(search.next);
  // One batched read: the level and factors, and the backup codes (only drawn when there are some).
  const [assurance, codes] = await Promise.all([readAssurance(), readBackupCodes()]);

  if (!assurance.signedIn) redirect(loginRedirectPath(next));
  if (assurance.factors === 'read') {
    if (isStrongSession(assurance)) redirect(next);
    if (assurance.next === 'aal1') redirect(search.setup === '1' ? routes.dashboard.profile.twoStep() : next);
  }

  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      <SignInCardModal
        // No ✕ (P4 draws none): the way out of the step is the code, a backup code, or "Lost your phone?".
        dismissHref={null}
        next={next}
        signupHref={routes.login()}
        showOAuth={false}
        desktopOAuth={false}
        secondStep={secondStepFrom(assurance, codes)}
      />
    </main>
  );
}

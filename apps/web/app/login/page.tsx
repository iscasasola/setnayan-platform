/**
 * /login — the standalone destination for a hard load / refresh / deep-link /
 * SEO crawl / server redirect (e.g. bounced off a protected route) of /login.
 *
 * ONE LOGIN EVERYWHERE (owner 2026-07-18 "we only want 1 login … that popup and
 * dimming the background anywhere"): this renders the SAME greige "Sign in to
 * Setnayan." card visitors see from the marketing top-nav — via the shared
 * SignInCardModal — instead of a bespoke full-page layout. Close/Escape/backdrop
 * go home (dismissHref="/") since there's no page behind on a hard load — or,
 * for a guest sent here from their event, back to that event — and the dim sits
 * over a paper base.
 *
 * The auth wiring (signInWithPassword server action, OAuth gating, the
 * error/check_email/ready/next searchParams contract + safeNext()) is unchanged —
 * it lives in ./_components/login-data.ts and ./_components/sign-in-card.tsx, per
 * [[feedback_setnayan_button_preservation]].
 */
import type { Metadata } from 'next';
import { SignInCardModal } from './_components/sign-in-card-modal';
import { LastSeenSignedOutWipe } from '@/app/_components/last-seen/last-seen-wipe-script';
import { getLoginView, type LoginSearchParams } from './_components/login-data';
import { redirect } from 'next/navigation';
import { getCurrentUser } from '@/lib/auth';
import { doorFrontHref, doorLandingHref } from '@/lib/doors';
import { siteOrigin } from '@/lib/site-origin';
import { DISCOVER_FROM_SIGN_IN_HREF } from '@/lib/app-login-first';
import { cookies } from 'next/headers';
import { ACCOUNTS_LIST_COOKIE, decodeParkedList } from '@/lib/account-jars';
import { isLiveSessionCookie } from '@/lib/appearance';
import { owesCode, readAssurance } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { routes } from '@/lib/routes';
import { CodeStepCard } from './code/code-step-card';
import { CodeStepBounceReport } from './_components/code-step-bounce-report';

export const metadata: Metadata = {
  title: 'Sign in',
  description:
    'Sign in to your Setnayan account. One account for hosts planning any event and suppliers selling their services.',
  alternates: { canonical: '/login' },
  // A sign-in page is a door, not a page to find in search (final check A1-160, Add 9 SEO).
  robots: { index: false, follow: true },
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<LoginSearchParams>;
}) {
  const params = await searchParams;
  // 🔁 The accounts parked on this phone (Batch 0 · L5): the switcher's display list (`sn_accts`, no credential in
  // it), read beside the view so the card offers one tap back to each. A cookie read, no query.
  const [view, cookieStore] = await Promise.all([getLoginView(params), cookies()]);
  const parked = decodeParkedList(cookieStore.get(ACCOUNTS_LIST_COOKIE)?.value);
  // 🚪 FROM A BUSINESS DOOR, ALREADY SIGNED IN (owner 24 Nov 2026): no card — straight on, by the same landing rule
  // (`/auth/door` → `landingForAccount` with the door). An anonymous session (a host with no account yet) is not
  // signed in. Read only when a door asked, so every other /login pays nothing.
  // 🔐 SIGNED IN, BUT THE CODE IS STILL OWED (owner's iPhone test, 13 Dec 2026: after Google, Apple or Face ID the code
  // step "jumped back to the login page"). /login is open to such a session (so a session signed out elsewhere never
  // loops), and it used to show the sign-in form, which let him in by no door. Now it shows the code step itself, the
  // same card /login/code draws, in place: no redirect, so no loop. Only when the account's factors were READ (a
  // failed read shows the form, as before) and only with two-step sign-in on and a session cookie present, so every
  // other visitor pays nothing.
  if (twoStepSignInOn() && cookieStore.getAll().some(isLiveSessionCookie)) {
    const a = await readAssurance();
    if (a.signedIn && a.factors === 'read' && owesCode(a)) {
      return (
        <CodeStepCard
          mode="code"
          next={view.next}
          setupHref={`${routes.dashboard.profile.index()}?tab=security`}
        />
      );
    }
  }
  const user = view.door ? await getCurrentUser() : null;
  const signedIn = Boolean(user && !user.is_anonymous);
  if (view.door && signedIn) redirect(doorLandingHref(view.door));
  // ✕ (and Escape, and the backdrop) go to Discover ("/") — on the web AND in
  // the phone and desktop apps. The apps open ON this page; while Apple
  // reviewed 1.0 middleware bounced "/" straight back here inside them, so a ✕
  // pointing home did nothing (Apple check 2026-10-19, row #3) and the app drew
  // no ✕ at all. Since the owner's 2026-11-02 ruling ("let everything go live")
  // the apps open "/" like the website, so the ✕ is a real way out everywhere.
  // 📲 Since 2 Dec 2026 (Q10, login-first) a signed-out app open of "/" starts
  // here again, so the ✕ opens Discover at DISCOVER_FROM_SIGN_IN_HREF — the same
  // page, carrying the one mark that rule never sends back (lib/app-login-first.ts).
  // Held by the-app-login-has-no-dead-close.test.ts, which runs that rule.
  //
  // 🚪 A GUEST'S ✕ GOES BACK TO THEIR EVENT (2026-11-05). "Lost your QR? Sign in" on an
  // Event Hub opens this card with `next` = that event; closing it sent the
  // guest to the marketing front page, away from the invitation they were
  // holding. `forGuest` is true only when `next` (already `safeNext`-checked, so
  // same-site) opens a real event — so the ✕ returns there; anyone else still
  // goes to Discover. Held by app/login/a-guests-close-returns-to-the-event.test.ts.

  // A paper base under the translucent greige dim so a hard load never flashes a
  // stark void behind the backdrop before the card settles.
  return (
    <main style={{ minHeight: '100dvh', background: 'var(--m-paper)' }}>
      {/* 💾 An expired session lands here: no auth cookie → the last-seen store
          (a host's kept pages) is emptied before anything else runs. */}
      <LastSeenSignedOutWipe />
      {/* 🔎 Sent back here from the code step? Report it once (lib/auth/code-step-trail.ts). */}
      <CodeStepBounceReport />
      <SignInCardModal
        // 🚪 From a business door the ✕ goes back to that door, never to Discover (drawing v7).
        dismissHref={view.door ? doorFrontHref(view.door, siteOrigin()) : view.forGuest ? view.next : DISCOVER_FROM_SIGN_IN_HREF}
        door={view.door}
        next={view.next}
        signupHref={view.signupHref}
        showOAuth={view.showOAuth}
        desktopOAuth={view.desktopOAuth}
        nativeOAuth={view.nativeOAuth}
        errorMessage={view.errorMessage}
        errorDetail={view.errorDetail}
        provider={view.provider}
        justSignedUpEmail={view.justSignedUpEmail}
        readyEmail={view.readyEmail}
        prefilledEmail={view.prefilledEmail}
        forGuest={view.forGuest}
        forSuppliers={view.forSuppliers}
        // 🏷 This card is the page: its title is the one <h1> (Dec 20 walk: /login had none).
        pageHeading
        linkExpired={view.linkExpired}
        linkUnsent={view.linkUnsent}
        parked={parked}
      />
    </main>
  );
}

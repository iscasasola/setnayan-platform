import { NextResponse, type NextRequest } from 'next/server';
import { createClient } from '@/lib/supabase/server';
import { saveOnceMore } from '@/lib/save-once-more';
import { createAdminClient } from '@/lib/supabase/admin';
import { recordSignupSource } from '@/lib/signup-source.server';
import { reportToMeta } from '@/lib/meta-conversions.server';
import { recordFirstRunStepAfter } from '@/lib/first-run-steps.server';
import { safeNext } from '@/lib/auth';
import { signInDestination } from '@/lib/sign-in-landing';
import { firstRunResumeLanding } from '@/lib/first-run-resume.server';
import { markJustSignedIn, stampLastLogin } from '@/lib/login-activity';
import {
  OAUTH_ERROR_CODE_PARAM,
  OAUTH_FAILED_PARAM,
  OAUTH_PROVIDER_COOKIE,
  OAUTH_PROVIDER_COOKIE_PATH,
  oauthFailureDetail,
  parseFailedProvider,
} from '@/lib/oauth-failure';
import { CARRY_COOKIE, deliverPlan, holdPlan } from '@/lib/carry-my-plan.server';
import { revokeAllSessions } from '@/lib/force-logout';
import { planSavedHref } from '@/lib/pending-plan';
import { writeSessionAsServerCookies } from '@/lib/native-session-cookies';
import { appleWasJustUsed } from '@/lib/apple-sign-in';
import { holdAppleRefreshToken } from '@/lib/apple-sign-in-store';
import { shouldPromoteToVendor } from '@/lib/oauth-signup';
import { deadLinkLanding, isDeadLinkError, landingForAccount } from '@/lib/auth-confirm-link';
import { isBrandNewAccount, isEventConnectNext, youHref } from '@/lib/signup-landing';
import {
  RSVP_TERMS_COOKIE,
  SIGNUP_TERMS_COOKIE,
  SIGNUP_TERMS_COOKIE_PATH,
  TERMS_VERSION,
  carriedTermsAgreement,
} from '@/lib/terms-agreement';
import {
  NATIVE_LANDING_COOKIE,
  NATIVE_MARKER_PARAM,
  NATIVE_SESSION_PARAM,
  nativeMarkerMatches,
} from '@/lib/native-oauth-plan';

/** How recent a native sign-in must be for `?native=1` to run the landing. */
const NATIVE_SESSION_FRESH_MS = 5 * 60_000;

/**
 * The session a native Apple sign-in just set, shaped like the code exchange's
 * answer. No user, or a sign-in older than the window → an error, and the
 * caller writes nothing.
 */
async function freshNativeSession(supabase: Awaited<ReturnType<typeof createClient>>) {
  const { data, error } = await supabase.auth.getUser();
  const user = data?.user ?? null;
  const signedInAt = user?.last_sign_in_at ? Date.parse(user.last_sign_in_at) : NaN;
  if (error || !user || !(Date.now() - signedInAt < NATIVE_SESSION_FRESH_MS)) {
    return { data: { user: null }, error: { message: 'Sign-in expired. Please try again.' } };
  }
  return { data: { user }, error: null };
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const code = url.searchParams.get('code');
  // safeNext() (THE ONE RULE, lib/safe-next.ts) accepts only a same-origin
  // relative path — no `//host`, no backslash, no tab/CR/LF, nothing encoded
  // that decodes to those. Without it this route is an open redirect: EVERY
  // exit below — with a code, without one, on `?native=1` — redirects to it.
  const rawNext = safeNext(url.searchParams.get('next'));
  // A real destination is honoured exactly as given; only the bare `/` becomes
  // the person's profile page, Home (owner 2026-08-28 → 22 Nov 2026). ONE rule, shared with
  // app/login/actions.ts — never a second copy of the line, which is how Google
  // sign-in and password sign-in came to be two answers to one question.
  const fallbackNext = signInDestination(rawNext);
  // Where a SUCCESSFUL exchange lands. A brand-new CUSTOMER account (created
  // within the OAuth window, not promoted to vendor) meets the You card first,
  // carrying `fallbackNext` — the same stop the email/password door makes
  // (lib/signup-landing.ts). Everyone else lands on `fallbackNext` as before.
  let landing = fallbackNext;
  // Vendor-signup intent, round-tripped by oauth-actions.ts (?as=vendor).
  const intent = url.searchParams.get('as');

  // 📱 THE PHONE APP'S APPLE SHEET arrives here with the session ALREADY SET in
  // the web view (signInWithIdToken, lib/native-oauth.ts) and no code — only
  // `?native=1`. It runs the SAME landing below, never a copy of it.
  // 🔒 ONLY WITH THE ONE-TIME MARKER the app's own sheet minted
  // (lib/native-oauth-plan.ts, "THE NATIVE LANDING MARKER"): the URL's
  // `native_marker` must equal the httpOnly cookie's. Without it — a crafted
  // `/auth/callback?native=1&as=vendor` — the person is sent on to `next` and
  // NOTHING is written (no promotion, no terms stamp, no last-login). The
  // cookie is deleted on every native visit, so a marker is spent once. And
  // even a valid marker needs a sign-in from the last few minutes.
  const nativeFlag = !code && url.searchParams.get(NATIVE_SESSION_PARAM) === '1';
  /** Every response on a native visit spends the marker, matched or not. */
  const spend = (res: NextResponse): NextResponse => {
    if (nativeFlag) res.cookies.set(NATIVE_LANDING_COOKIE, '', { path: '/auth/callback', maxAge: 0 });
    return res;
  };
  if (
    nativeFlag &&
    !nativeMarkerMatches(
      request.cookies.get(NATIVE_LANDING_COOKIE)?.value,
      url.searchParams.get(NATIVE_MARKER_PARAM),
    )
  ) {
    return spend(NextResponse.redirect(new URL(fallbackNext, url.origin)));
  }
  const nativeSession = nativeFlag; // past this line, the marker matched
  /** The sign-up card's carried tick is one round trip's worth: spent on the way out of a sign-in that read it. */
  const spendSignupTerms = (res: NextResponse): NextResponse => {
    if (request.cookies.get(SIGNUP_TERMS_COOKIE)) {
      res.cookies.set(SIGNUP_TERMS_COOKIE, '', { path: SIGNUP_TERMS_COOKIE_PATH, maxAge: 0 });
    }
    return res;
  };

  // 🍎 WHICH DOOR, IF IT FAILS (lib/oauth-failure.ts): the web OAuth start stamped the provider. A failure goes to
  // /login with `failed=<provider>` and Supabase's machine `error_code`, so the card says "Apple sign-in didn't go
  // through" (never "check your email and password"), and the provider's full words go to the server log.
  const failedProvider = parseFailedProvider(request.cookies.get(OAUTH_PROVIDER_COOKIE)?.value);
  const forgetProvider = (res: NextResponse): NextResponse => {
    if (request.cookies.get(OAUTH_PROVIDER_COOKIE)) res.cookies.set(OAUTH_PROVIDER_COOKIE, '', { path: OAUTH_PROVIDER_COOKIE_PATH, maxAge: 0 });
    return res;
  };
  const failedSignIn = (message: string, errorCode: string | null | undefined, keepNext: boolean): NextResponse => {
    console.error('[auth/callback] sign-in failed', { provider: failedProvider, error_code: errorCode ?? null, message: message.slice(0, 500) });
    const back = new URL('/login', url.origin);
    back.searchParams.set('error', message);
    if (failedProvider) back.searchParams.set(OAUTH_FAILED_PARAM, failedProvider);
    const detail = oauthFailureDetail(errorCode ?? null);
    if (detail) back.searchParams.set(OAUTH_ERROR_CODE_PARAM, detail);
    if (keepNext) back.searchParams.set('next', fallbackNext);
    return forgetProvider(NextResponse.redirect(back));
  };
  /**
   * 🔁 THE SIGN-IN ALREADY WORKED (owner, 13 Dec 2026: "maybe it signed in, yet the error shows"): a second visit of
   * the same callback (a spent code) fails the exchange while the FIRST already made the session. Only a sign-in from
   * the last few minutes counts, so a different account already on this device is never taken for this one.
   */
  const justSignedIn = async (supabase: Awaited<ReturnType<typeof createClient>>): Promise<boolean> => {
    try {
      const { data } = await supabase.auth.getUser();
      const at = data.user?.last_sign_in_at ? Date.parse(data.user.last_sign_in_at) : NaN;
      return Boolean(data.user && !data.user.is_anonymous && Date.now() - at < NATIVE_SESSION_FRESH_MS);
    } catch {
      return false;
    }
  };

  // 🧳 A Google / Apple sign-in started on "Secure my plan" (lib/carry-my-plan.server.ts). The note is spent here,
  // whatever comes of it.
  const held = request.cookies.get(CARRY_COOKIE) ? await holdPlan(await createClient()) : null;

  if (code || nativeSession) {
    const supabase = await createClient();
    const { error, data } = code
      ? await supabase.auth.exchangeCodeForSession(code)
      : await freshNativeSession(supabase);
    if (error && nativeSession) {
      // No fresh native sign-in behind `?native=1` — nothing is written; the
      // person goes on to where they were headed (a gated page asks again).
      return spend(NextResponse.redirect(new URL(fallbackNext, url.origin)));
    }
    if (error && isDeadLinkError(error.message)) {
      // W1-B24: a confirmation link opened away from the browser that signed up (no PKCE verifier there), or one
      // already spent — plain words and "Send a new link" (a link that works on any device), never the SDK's text.
      return NextResponse.redirect(new URL(deadLinkLanding(fallbackNext), url.origin));
    }
    if (error) {
      if (await justSignedIn(supabase)) return forgetProvider(NextResponse.redirect(new URL(fallbackNext, url.origin)));
      return failedSignIn(error.message, (error as { code?: string }).code, false);
    }
    let planLanding: string | null = null;
    if (held && data.user) {
      const carried = await deliverPlan(held, data.user.id, supabase, revokeAllSessions);
      if (!carried.ok) {
        // The plan's own session is back in this browser; its page says why and offers the way again.
        return forgetProvider(NextResponse.redirect(new URL(`/signup?error=${carried.why}&next=${encodeURIComponent(fallbackNext)}`, url.origin)));
      }
      planLanding = planSavedHref(fallbackNext, carried.eventId);
    }
    // 🍎 The Apple sheet's session lives only in cookies the page wrote; the page this redirect lands on was rendered
    // signed out in the phone app (9 Dec). Write it again as server cookies on this redirect, as the code exchange
    // does for Google (lib/native-session-cookies.ts). Best-effort: a refusal leaves the landing as it was.
    if (nativeSession) await writeSessionAsServerCookies(supabase.auth);
    // Magic-link / OAuth login completed — stamp last_login_at.
    await stampLastLogin(supabase);
    await markJustSignedIn();

    // 🍎 HOLD APPLE'S REFRESH TOKEN (App Store 5.1.1(v)). Supabase hands it
    // over ONCE, here, and keeps no copy we can read later — without it, the
    // account's Sign in with Apple grant can never be revoked when the account
    // is erased (lib/erasure/purge.ts step 2b). Only when THIS sign-in was the
    // Apple one: a person with Google and Apple both linked gets Google's token
    // here on a Google sign-in. Best-effort — never blocks the landing.
    // Only the code exchange carries a session (the native branch above has none).
    const exchangedSession = code
      ? (data as { session?: { provider_refresh_token?: string | null } | null }).session
      : null;
    const providerRefreshToken = exchangedSession?.provider_refresh_token ?? null;
    if (data.user?.id && providerRefreshToken && appleWasJustUsed(data.user)) {
      await holdAppleRefreshToken(data.user.id, 'web', providerRefreshToken);
    }

    const userId = data.user?.id;
    let accountType: string | null = null;
    if (userId) {
      const { data: profile } = await supabase
        .from('users')
        .select('account_type')
        .eq('user_id', userId)
        .maybeSingle();
      accountType = profile?.account_type ?? null;
      // 🎯 A Google / Apple account made just now names its ad (first-touch cookie). Only a brand-new account: a sign-in
      // by an established one must never be stamped with this browser's cookie.
      if (isBrandNewAccount({ createdAt: data.user?.created_at, now: Date.now() })) {
        await recordSignupSource(userId);
        await reportToMeta('account_made', { userId, email: data.user?.email });
        // 👣 First-run step record (lib/first-run-steps.ts) — after the response, never in the way of the landing.
        recordFirstRunStepAfter(data.user, { step: 'signed_up' });
      }

      // OAuth vendor signup: signInWithOAuth can't seed the account_type metadata
      // the trigger reads, so a vendor signing up via Google/Apple lands as
      // 'customer'. Promote — but ONLY a brand-new customer with explicit vendor
      // intent (shouldPromoteToVendor guards created-at + customer-only), so an
      // established account can never be re-classified. account_type is an
      // identity column (RLS-guarded) → the elevated admin client does the write.
      if (
        shouldPromoteToVendor({
          intent,
          userCreatedAt: data.user?.created_at,
          currentAccountType: accountType,
          now: Date.now(),
        })
      ) {
        try {
          const { error: promoteErr } = await createAdminClient()
            .from('users')
            .update({ account_type: 'vendor' })
            .eq('user_id', userId);
          if (promoteErr) {
            console.error(
              '[supabase-error] app/auth/callback/route.ts · from:users.update',
              promoteErr,
            );
          } else {
            accountType = 'vendor';
          }
        } catch {
          // createAdminClient() THROWS on a missing/misconfigured service-role
          // key (it doesn't return {error}), and a network-level failure can
          // reject too. Treat any throw exactly like a returned error: fall
          // through as customer (fixable at /open-shop via becomeVendor) — a
          // failed promotion must NEVER 500 the login.
        }
      }
      // 🔒 THE TERMS A GUEST AGREED TO ON THE RSVP PAGE (owner 2026-09-26/27:
      // recording the agreement at the Google/Apple door is "VITAL before
      // invitations", and the tick sits on the RSVP page). This callback never
      // wrote `terms_accepted_at`, so every Google/Apple account had none on
      // record. The RSVP save leaves a server-set cookie holding the version
      // the guest ticked (`RSVP_TERMS_COOKIE`); here — and only on a sign-in
      // bound for the event-connect route, which is where "Save to my account"
      // goes — it is written onto the account, and only onto one with no
      // agreement on record (an existing agreement is never rewritten).
      //
      // ✅ AND THE SIGN-UP CARD'S ONE TICK (owner 2026-10-22, Host 1 option B): the box above Google / Apple /
      // email, carried here by `carrySignupTerms` in `SIGNUP_TERMS_COOKIE` — so a new Google / Apple account that
      // ticked never meets the "One quick thing" re-ask. Same write, same never-rewrite rule; the cookie is spent
      // on the way out (`spendSignupTerms`).
      if (
        carriedTermsAgreement({
          eventConnect: isEventConnectNext(fallbackNext),
          rsvpCookie: request.cookies.get(RSVP_TERMS_COOKIE)?.value,
          signupCookie: request.cookies.get(SIGNUP_TERMS_COOKIE)?.value,
        })
      ) {
        try {
          const { error: termsErr } = await saveOnceMore(
            () =>
              createAdminClient()
                .from('users')
                .update({ terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION })
                .eq('user_id', userId)
                .is('terms_accepted_at', null)
                .select('user_id'),
            { noRowIsFine: true },
          );
          if (termsErr) {
            console.error('[supabase-error] app/auth/callback/route.ts · from:users.update terms', termsErr);
          }
        } catch {
          // A failed stamp must never 500 the sign-in; the one-time re-ask
          // (`needsTermsAgreement`) still catches an account with none.
        }
      }
      // A guest signing in from an invitation (magic link, Google / Apple) goes
      // straight back to it: every such door returns through the event-connect
      // route, and that address — not a 120-second clock — decides it.
      // 🏠 A sign-in that named no destination (`/`) lands on the person's profile page, Home — a supplier's on Shop
      // (owner 22 Nov 2026, "start on their profile page"; W1-B25 kept a supplier off the Events board). `fallbackNext`
      // above could not know the account type; this is the same one rule with it.
      if (rawNext === '/') landing = landingForAccount(rawNext, accountType);
      // 🧭 An unfinished guided first login (no event yet) picks up at its saved step — the same one rule as the
      // password door (`firstRunResumeLanding`). A brand-new account still meets the You card below first.
      if (rawNext === '/' && accountType === 'customer') landing = await firstRunResumeLanding(supabase, { id: userId, created_at: data.user?.created_at ?? null }, landing);
      if (
        accountType === 'customer' &&
        !isEventConnectNext(fallbackNext) &&
        isBrandNewAccount({ createdAt: data.user?.created_at, now: Date.now() })
      ) {
        landing = youHref(fallbackNext);
      }
    }
    // 🧳 A plan that came along is the page that opens, whatever the account's usual landing is (a new account's card
    // first, as ever).
    if (planLanding) landing = landing === youHref(fallbackNext) ? youHref(planLanding) : planLanding;

    /*
      NO ACCOUNT-HOME HOP HERE EITHER — this must agree with
      app/login/actions.ts or the two sign-in doors disagree about where a
      person ends up, which is the "two answers to one question" failure this
      repo has already paid for (the wizard previewing a safe address while the
      mint handed out a colliding one, 2026-08-11).

      The block that stood here sent anyone arriving from `/` to
      accountHomePath(). Correct while `/` was the ELN cinematic homepage with
      nothing for a signed-in person; obsolete since `/` became the front door
      on 2026-08-13 and grew a signed-in state. `next` is now honoured for every
      origin, `/` included.

      The vendor-signup path is unaffected: those carry next=/open-shop and
      always took the fallbackNext line below.
    */
  }

  /*
    🚨 A REFUSED SIGN-IN MUST NOT LOOK LIKE A CANCELLED ONE.

    When a provider refuses, Supabase redirects here with `?error=` and
    `?error_description=` and **no `code`** — so the block above is skipped
    entirely and this line used to bounce the person back to where they
    started, signed out, with nothing said. Measured live 2026-08-20:
    `/auth/callback?error=validation_failed&error_description=provider+is+not+
    enabled` answered **307 → `/`**, silently. The person presses "Continue
    with Google", the screen flickers, and they are exactly where they were.
    Nothing errors, nothing logs, and the only symptom is an absence — the
    same family as the phantom column, the phantom enum value and the blocked
    iframe.

    🔑 THE DESKTOP TWIN ALREADY GOT THIS RIGHT. `lib/desktop-oauth.ts` reads
    `error_description ?? error` off its redirect and routes to
    `/login?error=`. One of two twins handled the failure and the other did
    not — so this is not a new mechanism, it is the sibling catching up.

    `error_description` is preferred because it is the sentence; `error` is
    the machine code behind it. Both are provider-controlled strings arriving
    on a URL, so neither is trusted for display — `humanAuthError` decides at
    the render what a person actually reads.
  */
  const oauthError =
    url.searchParams.get('error_description') ?? url.searchParams.get('error');
  // W1-B24: GoTrue sends a spent/expired email link back here as `?error_code=otp_expired` — the dead-link landing.
  if (oauthError && (url.searchParams.get('error_code') === 'otp_expired' || isDeadLinkError(oauthError))) {
    return spend(NextResponse.redirect(new URL(deadLinkLanding(fallbackNext), url.origin)));
  }
  if (oauthError) {
    if (await justSignedIn(await createClient())) return spend(forgetProvider(NextResponse.redirect(new URL(fallbackNext, url.origin))));
    // Keep where they were headed, so signing in the other way still lands
    // them where they meant to go rather than on the account board.
    return spend(failedSignIn(oauthError, url.searchParams.get('error_code'), true));
  }

  return forgetProvider(spendSignupTerms(spend(NextResponse.redirect(new URL(landing, url.origin)))));
}

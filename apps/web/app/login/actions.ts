'use server';

import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { safeNext } from '@/lib/auth';
import { signInDestination } from '@/lib/sign-in-landing';
import { firstRunResumeLanding } from '@/lib/first-run-resume.server';
import { CARRY_FIELD, CARRY_REFUSALS, deliverPlan, holdPlan, noteCarry, type CarryRefusal } from '@/lib/carry-my-plan.server';
import { revokeAllSessions } from '@/lib/force-logout';
import { planSavedHref } from '@/lib/pending-plan';
import { settleProvenDraft } from '@/lib/settle-proven-draft.server';
import { markJustSignedIn, stampLastLogin } from '@/lib/login-activity';
import { rateLimit } from '@/lib/rate-limit';
import { sendPasswordRecoveryLink, sendSignInLink } from '@/lib/password-recovery-link';
import { DEAD_LINK_WORDS } from '@/lib/auth-confirm-link';
import { verifyTurnstileToken } from '@/lib/turnstile-verify';
import { captchaOptions, captchaTokenFromForm } from '@/lib/turnstile';
import { CREDENTIALS_REFUSAL, explainFailedSignIn, type KnownProvider } from '@/lib/sign-in-door';
import { lookupSignInDoor } from '@/lib/sign-in-door.server';
import { FORM_INVALID_RULE, isWrongCredentials } from '@/lib/form-refusal';
import { assuranceOf, owesCode } from '@/lib/auth/assurance';
import { twoStepSignInOn } from '@/lib/auth/two-step-flag';
import { routes } from '@/lib/routes';

/**
 * "Stay signed in" cookie downgrade.
 *
 * The codebase forces persistent (1-year browser · 10-year PWA/Tauri)
 * cookies on every Supabase auth write — see lib/supabase/cookies.ts
 * `applyPersistentCookieDefaults`. That's the right default for the
 * dashboard-as-a-companion-tool experience (sessions survive browser
 * restarts so a couple coming back next morning doesn't have to re-log).
 *
 * But on shared / borrowed devices (cousin's laptop · public computer ·
 * vendor laptop with multiple staff) the right default flips. The
 * checkbox on /login + /signup defaults CHECKED — explicit opt-out only.
 * When unchecked, we read every sb-* cookie Supabase just set and re-set
 * each one without `maxAge` / `expires` so it becomes a session cookie
 * that dies when the browser closes.
 *
 * Why post-auth overwrite instead of threading sessionOnly through
 * applyPersistentCookieDefaults: the helper is request-scoped + cached
 * via createClient. Threading per-call state would force a cache-key
 * rewrite and risk cross-action pollution. The overwrite is local +
 * surgical + keeps the helper untouched.
 *
 * httpOnly + secure + sameSite + path mirror the security posture
 * Supabase / applyPersistentCookieDefaults would have set — we only
 * drop maxAge/expires.
 *
 * setnayan-client-type is preserved (used by middleware to detect PWA /
 * Tauri visits) — we only touch sb-* names.
 */
function downgradeSupabaseCookiesToSessionOnly(
  cookieStore: Awaited<ReturnType<typeof cookies>>,
) {
  for (const c of cookieStore.getAll()) {
    if (c.name.startsWith('sb-')) {
      cookieStore.set(c.name, c.value, {
        httpOnly: true,
        secure: process.env.NODE_ENV === 'production',
        sameSite: 'lax',
        path: '/',
        // No maxAge, no expires → session cookie that clears on browser close.
      });
    }
  }
}

/**
 * The credential exchange itself — everything BOTH sign-in surfaces do, with no
 * opinion about where you end up.
 *
 * 🔑 EXTRACTED, NOT DUPLICATED. The two surfaces differ in exactly one way: the
 * /login route REDIRECTS (it is a whole page; there is nothing behind it), and
 * the in-place overlay must NOT (the whole point of the seam is that the page
 * behind you survives). Everything before that fork — the remember-me cookie
 * downgrade, the last_login_at stamp, the guest-session link, the account-type
 * home resolution — is identical, and a copy of it would be a second thing to
 * keep in step. There is exactly one copy, here.
 *
 * Returns the resolved destination on success so the caller can redirect to it,
 * navigate to it, or ignore it and stay put.
 */
async function exchangeCredentials(formData: FormData): Promise<
  | { ok: true; destination: string; secondStep: boolean }
  | {
      ok: false;
      error: string;
      provider: KnownProvider | null;
      fallbackNext: string;
      /** The person's own input was refused (empty boxes, wrong email or password): `lib/form-refusal.ts`. */
      typed: boolean;
      /** 🧳 The sign-in worked and the plan could not go along: its own session is back, and its page says why. */
      plan?: CarryRefusal;
    }
> {
  const email = String(formData.get('email') ?? '').trim();
  const password = String(formData.get('password') ?? '');
  // Checkbox defaults CHECKED in the form. Browser submits 'on' when
  // checked and omits the field entirely when unchecked — that's the
  // canonical HTML form contract for checkboxes. So `remember === 'on'`
  // means "stay signed in"; anything else means session-only.
  const remember = String(formData.get('remember') ?? '') === 'on';
  const rawNext = safeNext(formData.get('next'));
  // Where a FAILED attempt goes back to — the page they were on, untouched.
  // The success destination is resolved separately below, because they are two
  // different questions: a refusal returns you to where you were, a sign-in
  // takes you where you asked to be.
  const fallbackNext = rawNext;

  if (!email || !password) {
    return { ok: false, error: 'missing', provider: null, fallbackNext, typed: true };
  }

  const supabase = await createClient();
  // 🧳 From "Secure my plan" (lib/carry-my-plan.server.ts): the plan open here goes to the account that signs in.
  const held = formData.get(CARRY_FIELD) === '1' ? await holdPlan(supabase) : null;
  // Turnstile token (present only once captcha is configured + enabled). Empty
  // → captchaOptions() yields {} → identical to the pre-captcha call.
  const captchaToken = captchaTokenFromForm(formData);
  const { data: signedIn, error } = await supabase.auth.signInWithPassword({
    email,
    password,
    options: captchaOptions(captchaToken),
  });

  if (error) {
    // A mistyped password: the plan is still open here, so the next try takes it along too.
    if (held) await noteCarry(supabase);
    // ── WHICH DOOR? Asked only NOW — after GoTrue refused — and only for the
    // credentials refusal (owner 2026-09-23: reveal the provider only after a
    // failed attempt; anything earlier confirms an account to a prober). A
    // Google-only account is told its door instead of "wrong password", a
    // lookup that could not run says it could not tell, and an unknown email
    // gets the ordinary sentence — see lib/sign-in-door.ts.
    const door = CREDENTIALS_REFUSAL.test(error.message) ? await lookupSignInDoor(email) : null;
    const explained = explainFailedSignIn({ authMessage: error.message, door });
    return {
      ok: false,
      error: explained.message,
      provider: explained.provider,
      fallbackNext,
      typed: isWrongCredentials(error.message, explained.message),
    };
  }

  // An account that began as a plan without one, its address proven since: a full account from here on.
  await settleProvenDraft(supabase, signedIn.user);

  let planEventId: string | null = null;
  if (held && signedIn.user) {
    const carried = await deliverPlan(held, signedIn.user.id, supabase, revokeAllSessions);
    if (!carried.ok) return { ok: false, error: CARRY_REFUSALS[carried.why], provider: null, fallbackNext, typed: false, plan: carried.why };
    planEventId = carried.eventId;
  }

  if (!remember) {
    const cookieStore = await cookies();
    downgradeSupabaseCookiesToSessionOnly(cookieStore);
  }

  // Stamp last_login_at — the "now" reference for the login-driven ghosting
  // check (lib/ghosting.ts). Fail-soft inside; never blocks the redirect.
  await stampLastLogin(supabase);
  await markJustSignedIn();

  // 🔒 SIGNING IN BINDS NO SEAT (2026-09-30 — the owner's own wedding). This
  // used to run `linkGuestSessionToUser` here, which bound whatever guest pass
  // this browser held: on a shared phone, the last invitation opened became the
  // next person's seat — that is how a test account became the owner's GROOM.
  // A seat is now kept only by an act on its own page ("Save to my account",
  // or the `/join/{id}/connect` return, which first asks "This invitation is for
  // <name>. Save it to <email>?"). seat-links-only-on-purpose.test.ts holds it.

  /*
    WHERE YOU LAND — and why this stopped calling accountHomePath().

    This block used to send anyone arriving from `/` to their account home
    (vendor → /vendor-dashboard · admin → /admin · else /dashboard), to avoid
    "the double-hop where vendors landed on /dashboard then got bounced to
    /vendor-dashboard by dashboard/layout.tsx".

    THAT RULE WAS RIGHT, AND ITS PREMISE EXPIRED. It was written while `/` was
    the ELN cinematic homepage, which had NOTHING for a signed-in person — so
    leaving them there was the one thing you could not do. `/` became the front
    door on 2026-08-13 and now carries a signed-in state of its own
    (_components/frontdoor/front-door-shell.tsx: My Home with Events + Alaala,
    the Marketplace group, the account cluster), and nothing redirects a
    signed-in visitor away from it.

    So `next` is now honoured for EVERY origin including `/`, which is what the
    seam promises everywhere else: you come back where you started. The
    double-hop it guarded against cannot return, because `/` is a real
    destination rather than a redirect chain — dashboard/layout.tsx still owns
    the vendor bounce for anyone who genuinely lands on /dashboard.

    accountHomePath() is deliberately NOT deleted — /login?next=/dashboard and
    every caller that asks for an account home still uses it.
  */
  // 🏠 22 Nov 2026 — a sign-in that named nowhere of its own opens the person's profile page, Home; a supplier's on
  // Shop. The account type is read only for that case (a named `next` is honoured as given and never needs it).
  let accountType: string | null = null;
  let userId: string | null = null;
  let createdAt: string | null = null;
  if (rawNext === '/') {
    const { data: auth } = await supabase.auth.getUser();
    userId = auth.user?.id ?? null;
    createdAt = auth.user?.created_at ?? null;
    if (userId) {
      const { data: row } = await supabase.from('users').select('account_type').eq('user_id', userId).maybeSingle();
      accountType = (row?.account_type as string | null | undefined) ?? null;
    }
  }
  const destination = signInDestination(rawNext, accountType);
  // 🧭 An unfinished guided first login (no event yet) picks up at its saved step — the account's own step record,
  // so another device resumes too (drawing `guided_first_login_2026-12-07` § Resume). Only for a sign-in that named
  // nowhere: a real `next` is honoured as given.
  const resumed =
    rawNext === '/' && accountType === 'customer' && userId ? await firstRunResumeLanding(supabase, { id: userId, created_at: createdAt }, destination) : destination;

  // 🔐 TWO-STEP SIGN-IN (plan #8879 § 3.5): an account with an authenticator owes its six digits before it goes on.
  // Read from the session this sign-in just made (`assuranceOf`, the one reader); a read that fails owes the code too
  // (fail closed — the code step then says it couldn't check). An account without one is untouched. The code step
  // then lands on the resumed first-run step, so the two compose.
  const secondStep = twoStepSignInOn() ? owesCode(await assuranceOf(supabase)) : false;

  // 🧳 A plan that came along is the page that opens, whatever the account's usual landing is.
  return { ok: true, destination: held ? planSavedHref(destination, planEventId) : resumed, secondStep };
}

export async function signInWithPassword(formData: FormData) {
  const result = await exchangeCredentials(formData);
  if (!result.ok) {
    if (result.plan) return redirect(`/signup?error=${result.plan}&next=${encodeURIComponent(result.fallbackNext)}`);
    return redirect(
      `/login?error=${encodeURIComponent(result.error)}&next=${encodeURIComponent(result.fallbackNext)}` +
        (result.provider ? `&provider=${result.provider}` : '') +
        (formData.get(CARRY_FIELD) === '1' ? '&carry=1' : ''),
    );
  }
  // The code step keeps where the sign-in was going (`next`), so a deep link still lands after the six digits.
  if (result.secondStep) return redirect(routes.loginCode(result.destination));
  return redirect(result.destination);
}

export type SignInInPlaceState = {
  /** Null until a submit has actually failed. */
  error: string | null;
  /** The door the account actually uses, when the refusal was "no such password" (lib/sign-in-door). */
  provider: KnownProvider | null;
  /** True only after the credentials were actually accepted by Supabase. */
  ok: boolean;
  /** Set only on a success whose `next` was `/` (nowhere of its own): the profile page to open (landingForAccount). */
  landing?: string | null;
  /** 🔐 The password was accepted and the account has an authenticator: the card turns into "Enter your code". */
  secondStep?: boolean;
  /** Set only when the refusal was the person's own input (`lib/form-refusal.ts`): the fault observer skips it. */
  rule?: typeof FORM_INVALID_RULE;
  /** True only when the "email me a link to set a password" send was accepted (intent=reset). */
  resetSent: boolean;
  /** Bumped on every completed submit so a repeated identical failure still
   *  re-renders (two wrong attempts with the same password are two events). */
  attempt: number;
};

/*
  ⚠ THE INITIAL STATE IS NOT EXPORTED FROM HERE, and that is a hard rule, not a
  preference. This module is `'use server'`, and Next allows a server-action
  file to export ONLY async functions — a plain `export const` fails the
  PRODUCTION BUILD with "Only async functions are allowed to be exported in a
  'use server' file". `tsc` is perfectly happy with it, so the first cut of this
  change typechecked green and would have broken the deploy. The constant lives
  beside its consumer in `_components/sign-in-state.ts`.
  (A `export type` is fine — types are erased before that check runs.)
*/

const RESET_REFUSALS = {
  needEmail: 'Type your email in the box above, then tap the button again.',
  captcha: 'The security check did not pass, so nothing was sent. Please try again.',
  rateLimited: 'Too many requests in a row. Please wait a few minutes, then try again.',
} as const;

/**
 * The card's "Email me a link to set a password" — the SHIPPED forgot-password
 * send (sendPasswordRecoveryLink, the same captcha check and the same rate-limit
 * buckets as app/forgot-password/actions.ts), reached without leaving the card.
 * Not a second reset mechanism: it mints the same link and mails the same email.
 *
 * ⚖ ANTI-ENUMERATION, same as /forgot-password: the send's result is NOT
 * branched on. "No such account" and "Resend refused" both say "check your
 * email", so a direct POST here cannot be used to ask whether an address exists.
 * Only OUR OWN refusals (bot check, rate limit, no address) are told truthfully.
 */
async function sendSetPasswordLink(attempt: number, formData: FormData): Promise<SignInInPlaceState> {
  const refuse = (error: string): SignInInPlaceState => ({
    error,
    provider: null,
    ok: false,
    resetSent: false,
    attempt,
  });
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return refuse(RESET_REFUSALS.needEmail);

  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const verdict = await verifyTurnstileToken(captchaTokenFromForm(formData), ip);
  if (!verdict.ok) return refuse(RESET_REFUSALS.captcha);
  if (!rateLimit(`pwreset:email:${email.toLowerCase()}`, 3, 15 * 60_000).ok) {
    return refuse(RESET_REFUSALS.rateLimited);
  }
  if (ip && !rateLimit(`pwreset:ip:${ip}`, 10, 15 * 60_000).ok) {
    return refuse(RESET_REFUSALS.rateLimited);
  }

  const { sent } = await sendPasswordRecoveryLink(email);
  if (!sent) {
    // eslint-disable-next-line no-console
    console.error('[login] no recovery link sent for the submitted address');
  }
  return { error: null, provider: null, ok: false, resetSent: true, attempt };
}

/**
 * W1-B24 — "Send a new link" on the sign-in card, after an email link that can no longer finish (expired, already
 * spent, or a PKCE link opened on another device). The same guards as the set-password send above (captcha, the
 * per-email and per-IP buckets) and the same neutral answer whatever the outcome, so it is never an account oracle.
 * The link is a magic link minted by the admin API and verified by /auth/confirm — it works on any device, and opening
 * it confirms the address of an account that never got confirmed.
 */
async function sendNewSignInLink(attempt: number, formData: FormData): Promise<SignInInPlaceState> {
  const refuse = (error: string): SignInInPlaceState => ({ error, provider: null, ok: false, resetSent: false, attempt });
  const email = String(formData.get('email') ?? '').trim();
  if (!email) return refuse(DEAD_LINK_WORDS.needEmail);
  const ip = (await headers()).get('x-forwarded-for')?.split(',')[0]?.trim() ?? null;
  const verdict = await verifyTurnstileToken(captchaTokenFromForm(formData), ip);
  if (!verdict.ok) return refuse(RESET_REFUSALS.captcha);
  if (!rateLimit(`relink:email:${email.toLowerCase()}`, 3, 15 * 60_000).ok) return refuse(RESET_REFUSALS.rateLimited);
  if (ip && !rateLimit(`relink:ip:${ip}`, 10, 15 * 60_000).ok) return refuse(RESET_REFUSALS.rateLimited);
  const { sent } = await sendSignInLink(email, safeNext(String(formData.get('next') ?? '/')));
  if (!sent) {
    // eslint-disable-next-line no-console
    console.error('[login] no new sign-in link sent for the submitted address');
  }
  return { error: null, provider: null, ok: false, resetSent: true, attempt };
}

/**
 * signInInPlace — the same sign-in, with the redirect removed.
 *
 * 🔑 WHY A SECOND ENTRY POINT AT ALL. `signInWithPassword` answers a wrong
 * password by redirecting to `/login?error=…`. On a whole-page login that is
 * right. Opened OVER a shop page it is the exact harm this session exists to
 * remove: one typo and the page you were reading — and the enquiry you were
 * half-way through writing — is gone, replaced by a login screen. Here the
 * message comes back as a value and renders inside the card, on the page you
 * never left.
 *
 * ⚠ IT NEVER REDIRECTS AND NEVER THROWS. A `redirect()` inside a server action
 * consumed by `useActionState` unmounts the caller, which is the behaviour
 * being avoided. The client decides what happens next: stay and refresh (the
 * default), or navigate to `destination` when the sign-in had nowhere to
 * return to.
 */
export async function signInInPlace(
  prev: SignInInPlaceState,
  formData: FormData,
): Promise<SignInInPlaceState> {
  const attempt = prev.attempt + 1;
  // 🔑 AN INTENT, NOT A NEW ACTION (the server-action budget counts exports).
  // The card's "Email me a link to set a password" posts here with intent=reset.
  if (formData.get('intent') === 'reset') return sendSetPasswordLink(attempt, formData);
  // W1-B24: "Send a new link" after a dead email link posts here with intent=relink.
  if (formData.get('intent') === 'relink') return sendNewSignInLink(attempt, formData);
  const result = await exchangeCredentials(formData);
  if (!result.ok) {
    return {
      error:
        result.error === 'missing'
          ? 'Enter your email and your password.'
          : result.error,
      provider: result.provider,
      ok: false,
      resetSent: false,
      attempt,
      // ✍ A wrong email or password is the person's to fix, not a fault (`lib/form-refusal.ts`); every other
      // refusal (network, server, a lookup that could not run) carries no rule and is still filed.
      ...(result.typed ? { rule: FORM_INVALID_RULE } : {}),
    };
  }
  /*
    `result.destination` is normally DROPPED here. In place, there is
    nowhere to send anybody — the whole point is that the page you are on is
    where you stay. Landing on the account board is the job of the /login
    ROUTE, which is reached by a hard load or a redirect and genuinely has
    nothing behind it. Returning a destination nobody navigates to would be a
    value that looks like a decision and is not one.
  */
  // 🏠 22 Nov 2026 — EXCEPT when the page had nothing of its own to stay on. A panel opened from `/` (the front door,
  // Discover) has `next = '/'`: there the resolved landing — the person's profile page — goes back to the panel, which
  // navigates to it instead of refreshing Discover. Any other page keeps "stay put" exactly as before.
  const landing = safeNext(formData.get('next')) === '/' ? result.destination : null;
  return { error: null, provider: null, secondStep: result.secondStep, ok: true, resetSent: false, attempt, landing };
}

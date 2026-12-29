/**
 * Shared server-side view model for the /login surface.
 *
 * WHY: the sign-in UI renders in more than one place that must stay in sync —
 * the `/login` route (hard load / refresh / SEO / redirect) and the marketing
 * top-nav overlay (HomeOverlays). Both render the shared greige SignInCard and
 * need the identical params contract + OAuth-visibility gating. Computing it
 * once here keeps them from drifting. (The /login route reads all of it; the
 * marketing overlay uses the OAuth-visibility bits + next='/'.)
 *
 * PRESERVED from the prior /login/page.tsx (per [[feedback_setnayan_button_preservation]]):
 *   - searchParams contract: error / check_email / ready / next.
 *   - safeNext() validation of the redirect destination.
 *   - the shell OAuth gate (lib/oauth-shell-gate.ts): web + desktop show OAuth;
 *     the phone app shows it only in a build with the native sign-in plugin,
 *     which never uses the web view for Google (Google refuses an embedded view).
 */
import { getOAuthGate } from '@/lib/request-platform';
import { safeNext } from '@/lib/auth';
import { OAUTH_FLAGS } from '@/app/_components/oauth-button-row';
import { parseProviderParam, type KnownProvider } from '@/lib/sign-in-door';
import { emailFromParam, GENERIC_SIGN_IN_ERROR, loginErrorFromParam } from '@/lib/human-auth-error';
import { oauthFailedWords, oauthFailureDetail, parseFailedProvider } from '@/lib/oauth-failure';
import { LINK_EXPIRED_VALUE } from '@/lib/auth-confirm-link';
import { eventSlugFromNext } from '@/lib/sign-in-for-a-guest';
import { nextOpensSupplierView } from '@/lib/discover-suppliers';
import { createAdminClient } from '@/lib/supabase/admin';
import { createClient } from '@/lib/supabase/server';
import { carryingInWords } from '@/lib/carry-my-plan.server';
import { doorLandingHref, doorOpenShopHref, parseDoor, type Door } from '@/lib/doors';
import { wholeSlug } from '@/lib/whole-slug';

export type LoginSearchParams = {
  error?: string;
  check_email?: string;
  ready?: string;
  next?: string;
  /**
   * Account-type hint carried through to the signup link (only 'vendor' is
   * honored). Lets a login-first vendor CTA (e.g. /open-shop when logged out)
   * land on Sign in yet keep the "New? Create your vendor account" path
   * preselecting the vendor radio via /signup?as=vendor.
   */
  as?: string;
  /** Set by the sign-in action after a failed password attempt on a Google/Apple-only account. */
  provider?: string;
  /** 🍎 Set by /auth/callback: the provider whose sign-in just failed (lib/oauth-failure.ts). */
  failed?: string;
  /** Supabase's machine code for that failure, shown only as a code. */
  error_code?: string;
  /** W1-B24 — `link=expired`: an email link that can no longer finish (expired, spent, or opened on another device). */
  link?: string;
  /** 🚪 `door=supplier|coordinator` — the card opened from a business door (lib/doors.ts). */
  door?: string;
  /** 🧳 Set by "Secure my plan": the open plan goes to the account that signs in (lib/carry-my-plan.server.ts). */
  carry?: string;
};

export type LoginView = {
  /** The plan that goes along with this sign-in, by name; null for every other visit. */
  carrying: string | null;
  errorMessage: string | null;
  /** A machine code under the banner (`Details: unexpected_failure`); only for a provider that failed. */
  errorDetail: string | null;
  /** The door the account actually uses (only with an errorMessage). */
  provider: KnownProvider | null;
  justSignedUpEmail: string | null;
  readyEmail: string | null;
  prefilledEmail: string;
  next: string;
  signupHref: string;
  showOAuth: boolean;
  desktopOAuth: boolean;
  /** The phone app: Apple sheet + Google in the system browser (lib/native-oauth.ts). */
  nativeOAuth: boolean;
  /** `next` opens an event — the card speaks to a guest, not a planner. */
  forGuest: boolean;
  /** `next` opens Discover's supplier view — the card says why it opened: "Sign in to browse suppliers." */
  forSuppliers: boolean;
  /** W1-B24 — the card leads with "That link has expired…" and a "Send a new link" button. */
  linkExpired: boolean;
  /** 🚪 The business door the card opened from: its words, its ✕, its landing, its "Create one, free". */
  door: Door | null;
};

/**
 * Does `next` lead back to a real event? Only then is the card a guest's.
 * A supplier's shop shares the bare root, so the slug alone cannot say — one
 * read of `events` does. Best-effort: a failed read is the ordinary card.
 */
async function nextOpensAnEvent(next: string): Promise<boolean> {
  const slug = eventSlugFromNext(next);
  if (!slug) return false;
  try {
    const { data } = await createAdminClient()
      .from('events')
      .select('event_id')
      .ilike('slug', wholeSlug(slug))
      .limit(1)
      .maybeSingle();
    return Boolean(data);
  } catch {
    return false;
  }
}

export async function getLoginView(params: LoginSearchParams): Promise<LoginView> {
  /* 🔒 NEVER THE URL'S OWN WORDS (guest text audit 2026-09-30). `?error=` is a
     query param anyone can type, and this card printed whatever read like a
     sentence — so a link reading "/login?error=Your account is locked, call
     0917…" rendered a phishing line inside OUR sign-in card. It is mapped to
     one of a FIXED set of sentences here, before it reaches the render. */
  const errorMessage = loginErrorFromParam(params.error);
  // 🍎 A Google / Apple sign-in that failed says WHICH door failed, never "check your email and password"
  // (lib/oauth-failure.ts): another FIXED sentence, in place of the generic one only. A message we can name (rate
  // limit, provider off) keeps its own words.
  const failedProvider = errorMessage ? parseFailedProvider(params.failed) : null;
  const shownErrorMessage =
    failedProvider && errorMessage === GENERIC_SIGN_IN_ERROR ? oauthFailedWords(failedProvider) : errorMessage;
  const errorDetail = failedProvider ? oauthFailureDetail(params.error_code) : null;
  const provider = errorMessage ? parseProviderParam(params.provider) : null;
  // 🔒 These banners print the address back ("We sent a confirmation link to …"), so only a real email address is
  // shown and a stray "%" never throws (final check A1-058: `/login?ready=100%25` answered HTTP 500, and any text in
  // the link was printed inside our card).
  const justSignedUpEmail = emailFromParam(params.check_email);
  const readyEmail = emailFromParam(params.ready);
  const prefilledEmail = readyEmail ?? justSignedUpEmail ?? '';
  // 🚪 FROM A BUSINESS DOOR (`/login?door=X`, lib/doors.ts): a sign-in that names nowhere of its own lands through
  // the door (`/auth/door`, which asks `landingForAccount` with the door) — the door rides `next`, so the password,
  // Google / Apple, the magic link and the any-device email link all carry it unchanged. "Create one, free" is the shop
  // set-up on the same account (Coordination already picked on the coordinator door), never the couple sign-up.
  const door = parseDoor(params.door);
  const next = safeNext(params.next);
  const landsAt = door && next === '/' ? doorLandingHref(door) : next;
  // Carry both the return destination and the (whitelisted) account-type hint
  // onto the signup link so a login-first vendor CTA doesn't lose vendor intent.
  const signupParams = new URLSearchParams();
  if (landsAt !== '/') signupParams.set('next', landsAt);
  if (params.as === 'vendor') signupParams.set('as', 'vendor');
  const signupQuery = signupParams.toString();
  const signupHref = door ? doorOpenShopHref(door) : `/signup${signupQuery ? `?${signupQuery}` : ''}`;

  // OAuth visibility by shell (lib/oauth-shell-gate.ts). Desktop renders the
  // loopback variant; the phone app the native variant (only in a build that
  // carries it — an older one stays email-only); web the server-action row.
  const gate = await getOAuthGate(OAUTH_FLAGS);
  const carrying = params.carry === '1' ? await carryingInWords(await createClient()) : null;
  // With a plan in hand Google and Apple are one step back, on "Secure my plan", where they take it along.
  const showOAuth = gate.show && !carrying;
  const desktopOAuth = gate.desktop;
  const nativeOAuth = gate.native;
  const forGuest = await nextOpensAnEvent(next);

  return {
    carrying,
    linkExpired: params.link === LINK_EXPIRED_VALUE,
    door,
    errorMessage: shownErrorMessage,
    errorDetail,
    provider,
    justSignedUpEmail,
    readyEmail,
    prefilledEmail,
    next: landsAt,
    signupHref,
    showOAuth,
    desktopOAuth,
    nativeOAuth,
    // A door's card speaks to a business, never to a guest.
    forGuest: forGuest && !door,
    // 🔎 Sent here from the supplier view (`/?browse=1`…): read from `next`, the address the redirect already carries.
    forSuppliers: !door && nextOpensSupplierView(next),
  };
}

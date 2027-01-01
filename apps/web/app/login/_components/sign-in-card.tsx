'use client';

/**
 * SignInCard — THE single Setnayan login (owner 2026-07-18 "we only want 1
 * login … that popup and dimming the background anywhere"). This is the greige
 * "Sign in" card visitors already see from the marketing top-nav; it is ALSO
 * what renders at /login (and on any redirect there), so every entry point shows
 * the same login. Since 24 Nov 2026 (owner, "simple and straight to the point";
 * drawing `login_simple_dark_2026-11-24`): the forming mark over one centred
 * title, Google · Apple · "Use email", and it follows the phone's dark setting.
 *
 * Rendered inside a `.home-reskin-ov` > `.hr-ov-card` shell (the greige glass
 * modal). Two shells drive it:
 *   • the /login route — SignInCardModal (whole page; REDIRECTS on success);
 *   • every public surface — SignInHerePanel in _components/auth/sign-in-here
 *     (opens OVER the page; STAYS on success — see `onSignedIn` below).
 * Styling is the `.hr-*` set in home-reskin.css, scoped under `.home-reskin-ov`.
 *
 * It renders the SAME OAuth row + email/password form in both, and both wire to
 * the same credential exchange in ../actions — `signInWithPassword` for the
 * route, `signInInPlace` for the panel. The status banners (error / check_email
 * / ready) come from searchParams and so only ever appear on the route.
 *
 * `next` is threaded through (hidden input + OAuth + signup link) so a sign-in
 * reached by a redirect — e.g. bounced off /vendor-dashboard — forwards the user
 * to their destination afterward. The in-place panel passes the URL the person
 * is actually on, which is what brings an OAuth round trip back to the shop
 * they were reading instead of dropping them on the account board.
 */
import { useActionState, useEffect, useRef, useState } from 'react';
import type { Door } from '@/lib/doors';
import { DOOR_SIGN_IN_WORDS } from '@/lib/door-words';
import { SUPPLIER_SIGN_IN_WORDS } from '@/lib/discover-suppliers';
import Link from 'next/link';
import { SubmitButton } from '@/app/_components/submit-button';
import { OAuthButtonRow } from '@/app/_components/oauth-button-row';
import { TurnstileField } from '@/app/_components/auth/turnstile-field';
import { signInWithPassword, signInInPlace } from '../actions';
import { humanAuthError } from '@/lib/human-auth-error';
import { CONFIRM_LINK_WORDS, DEAD_LINK_WORDS } from '@/lib/dead-link-words';
import { inboxFor } from '@/lib/reset-sent';
import { SIGN_IN_IN_PLACE_INITIAL } from './sign-in-state';
import { providerNextStep, SET_PASSWORD_WORDS, type KnownProvider } from '@/lib/sign-in-door';
import { recallTypedEmail, rememberTypedEmail } from '@/lib/sign-in-typed-email';
import { GUEST_SIGN_IN_WORDS } from '@/lib/sign-in-for-a-guest';
import dynamic from 'next/dynamic';
import { PasswordField } from '@/app/_components/password-field';
import { earlyGoogleFold, EARLY_FOLD_GIVE_BACK_MS } from '@/lib/google-address';
import { envFlagEnabled } from '@/lib/env-flag';
import { FormingMark } from '@/app/_components/auth/forming-mark';
import { UseEmailFold } from '@/app/_components/auth/use-email-fold';
import { passkeysOn } from '@/lib/auth/passkey-flag';

const GOOGLE_DOOR_ON = envFlagEnabled(process.env.NEXT_PUBLIC_OAUTH_GOOGLE_ENABLED);

/*
  Loaded after the card, never with it: this card ships inside the root layout's
  sign-in popup, so anything imported here is on EVERY page's first load —
  including the Maker's, whose budget the eager import broke by 1.2 KB gz
  (CI 2026-10-18). The door only matters once an address has been typed.
*/
const GoogleAddressDoor = dynamic(
  () => import('@/app/_components/auth/google-address-door').then((m) => m.GoogleAddressDoor),
  { ssr: false },
);
/* 📝 Same reason: read after the card, only a browser holding an unsaved plan ever draws it. */
const UnsavedPlanLine = dynamic(() => import('@/app/_components/auth/unsaved-plan-line').then((m) => m.UnsavedPlanLine), { ssr: false });
/*
  Same reason, and it pays for the door: the desktop app's and the phone app's
  buttons render ONLY in those shells (the shell gate decides on the server), so
  a web page — the Maker included — never downloads them. Server-rendered as
  before where they are shown.
*/
const DesktopOAuthButtons = dynamic(() =>
  import('@/app/_components/desktop-oauth-buttons').then((m) => m.DesktopOAuthButtons),
);
const NativeOAuthButtons = dynamic(() =>
  import('@/app/_components/native-oauth-buttons').then((m) => m.NativeOAuthButtons),
);
/*
  🔐 THE CODE STEP (two-step sign-in, plan #8879 § 3.5; drawing P4): only an account with an authenticator ever sees it,
  so it is fetched only then — never on the first load of the pages this card rides on.
*/
const CodeStep = dynamic(() => import('./code-step').then((m) => m.CodeStep), { ssr: false });
/*
  🫆 SIGN IN WITH FACE ID (passkeys, plan #8879 § 5.3; drawing P6): behind its switch (`NEXT_PUBLIC_PASSKEYS_ENABLED`,
  default off). Off, it is never fetched; on, it is fetched after the card and draws itself only on a device with
  Face ID / a fingerprint. The desktop app's card never draws it (its web view has no passkey entitlement).
*/
const PASSKEYS_ON = passkeysOn();
const FaceIdSignIn = dynamic(() => import('./face-id-sign-in').then((m) => m.FaceIdSignIn), { ssr: false });

export type SignInCardProps = {
  /** Post-sign-in destination. '/' lets the action route by account_type. */
  next: string;
  /** Signup href, already carrying next/as when present (see getLoginView). */
  signupHref: string;
  showOAuth: boolean;
  desktopOAuth: boolean;
  /** The phone app's native variant (Apple sheet + Google in the system browser). */
  nativeOAuth?: boolean;
  /** Route-only status banners; null/absent on the marketing overlay. */
  errorMessage?: string | null;
  /** 🍎 A machine code under the banner for a Google / Apple sign-in that failed (lib/oauth-failure.ts). */
  errorDetail?: string | null;
  /** Route-only: the door the account uses, from ?provider= (the in-place action carries its own). */
  provider?: KnownProvider | null;
  justSignedUpEmail?: string | null;
  readyEmail?: string | null;
  prefilledEmail?: string;
  /**
   * Called when an in-card link (Forgot password / Create one) navigates away.
   * The marketing overlay passes its onClose so the popup dismisses first; the
   * route shells omit it (navigating unmounts the modal anyway).
   */
  onNavigate?: () => void;
  /**
   * IN-PLACE MODE. Passing this switches the form from `signInWithPassword`
   * (which redirects, whole-page) to `signInInPlace` (which returns), and hands
   * the result back instead of navigating.
   *
   * 🔑 THIS IS THE SEAM. On the public site the page behind the card is the
   * whole point — a shop being read, a half-written enquiry. A redirect on
   * success throws it away, and a redirect on a WRONG PASSWORD throws it away
   * for a typo. In this mode neither happens: the error renders in the card and
   * the caller decides where success goes.
   *
   * It takes no destination of its own. In place, staying is the feature —
   * EXCEPT when the page had nothing to stay on (`next` is `/`): then the
   * action hands back `landing`, the person's profile page (owner 22 Nov 2026,
   * `landingForAccount`), and it is passed here; otherwise it is `null`.
   */
  onSignedIn?: (landing: string | null) => void;
  /**
   * `next` opens an event (`getLoginView`): the card speaks to a GUEST — no
   * "Welcome back", no "couples and vendors" (guest text audit 2026-09-30).
   */
  forGuest?: boolean;
  /**
   * `next` opens Discover's supplier view (`getLoginView`): the title says why the card opened — "Sign in to browse
   * suppliers." (Dec 20 2026 walk). The title's own slot, so nothing is added and nothing moves.
   */
  forSuppliers?: boolean;
  /** The card IS the page (/login): its title is the page's one `<h1>`. In the pop-up it stays an `<h2>`. */
  pageHeading?: boolean;
  /** W1-B24 — arrived from an email link that can no longer finish: plain words + "Send a new link". */
  linkExpired?: boolean;
  /**
   * 🚪 Opened from a business door (`/login?door=X`, lib/doors.ts): the heading slot says the door's words
   * (`DOOR_SIGN_IN_WORDS`) — the card is otherwise the one card — and Google / Apple carry the supplier intent, so a
   * brand-new account comes in as a supplier and opens its shop.
   */
  door?: Door | null;
  /** 🧳 The open plan that goes to the account signing in here, by name (lib/carry-my-plan.server.ts). */
  carrying?: string | null;
};

export function SignInCard({
  next,
  signupHref,
  showOAuth,
  desktopOAuth,
  nativeOAuth = false,
  errorMessage = null,
  errorDetail = null,
  provider = null,
  justSignedUpEmail = null,
  readyEmail = null,
  prefilledEmail = '',
  onNavigate,
  onSignedIn,
  forGuest = false,
  forSuppliers = false,
  pageHeading = false,
  linkExpired = false,
  door = null,
  carrying = null,
}: SignInCardProps) {
  const inPlace = Boolean(onSignedIn);
  const HeadingTag = pageHeading ? 'h1' : 'h2';
  const [state, submitInPlace] = useActionState(
    signInInPlace,
    SIGN_IN_IN_PLACE_INITIAL,
  );

  // The "email me a link to set a password" send: the SAME action, intent=reset,
  // its own state so it never disturbs the sign-in's banner.
  const [reset, sendReset] = useActionState(signInInPlace, SIGN_IN_IN_PLACE_INITIAL);
  // W1-B24 — "Send a new link" for a dead email link: the SAME action again, intent=relink, its own state.
  const [relink, sendRelink] = useActionState(signInInPlace, SIGN_IN_IN_PLACE_INITIAL);
  const [relinkTo, setRelinkTo] = useState('');
  // The address typed above — tracked live, and carried across the route's
  // full-page redirect on a failed attempt, so the button needs no second input.
  const [typed, setTyped] = useState(prefilledEmail);
  // 🚪 The fold before the door has loaded (`earlyGoogleFold`): a gmail address folds the password at once, so Tab
  // never lands in it while the door's chunk is still on its way.
  const formRef = useRef<HTMLFormElement>(null);
  const giveBack = useRef<number | null>(null);
  const foldEarly = (email: string) => {
    const r = earlyGoogleFold(formRef.current, email, Boolean(showOAuth) && GOOGLE_DOOR_ON);
    if (giveBack.current !== null) window.clearTimeout(giveBack.current);
    giveBack.current =
      r === 'folded'
        ? window.setTimeout(() => {
            if (formRef.current?.getAttribute('data-google-address') === 'early') earlyGoogleFold(formRef.current, '', false);
          }, EARLY_FOLD_GIVE_BACK_MS)
        : null;
  };
  useEffect(
    () => () => {
      if (giveBack.current !== null) window.clearTimeout(giveBack.current);
    },
    [],
  );
  useEffect(() => {
    const back = recallTypedEmail();
    if (!back) return;
    setTyped(back);
    // Back in the box too, but only beside the reason it was refused: on a shared phone the next person sees no address.
    const box = formRef.current?.querySelector<HTMLInputElement>('input[name="email"]');
    if (errorMessage && box && !box.value) {
      box.value = back;
      box.dispatchEvent(new Event('input', { bubbles: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- once, on arrival: the carry is read once and removed
  }, []);

  // Success is reported by the ACTION, not by the click — a submit that never
  // reached the server must never look like a sign-in.
  // 🔐 An account with an authenticator is not signed in yet: the card turns into "Enter your code" first.
  const owesCode = inPlace && state.attempt > 0 && state.ok && Boolean(state.secondStep);
  useEffect(() => {
    if (state.attempt > 0 && state.ok && !state.secondStep && onSignedIn) {
      onSignedIn(state.landing ?? null);
    }
  }, [state.attempt, state.ok, state.secondStep, state.landing, onSignedIn]);

  // One banner slot, two sources: the /login route's `?error=` and the in-place
  // action's returned message. They can never both apply — the route surface
  // has no in-place action and the overlay has no searchParams.
  /*
    🔑 ONE GATE FOR EVERY SOURCE. Owner 2026-08-20, screenshotting this exact
    banner reading `{}`: *"a blank error"*. `{}` is a stringified error object
    (`JSON.stringify(new Error(...))` is `'{}'` — an Error's own properties are
    not enumerable), and this line printed whatever string it was handed.

    Messages reach here from at least four places — the /login route's
    `?error=`, the in-place action, the OAuth start action, and the desktop
    loopback — and `?error=` is a QUERY PARAM anyone can type into. Sanitising
    at each producer is four chances to forget and the next producer makes
    five, so it happens HERE, where they all converge.
  */
  // 🧳 With a plan in hand no emailed link is offered here: opened on this phone it would leave the plan behind.
  const shownError = humanAuthError(
    inPlace ? state.error : carrying && errorMessage === CONFIRM_LINK_WORDS.open ? CONFIRM_LINK_WORDS.elsewhere : errorMessage,
  );
  // Only meaningful beside a refusal; a stale ?provider= without an error is ignored.
  const shownProvider: KnownProvider | null = shownError ? (carrying ? null : inPlace ? state.provider : provider) : null;

  /*
    ✉ AN ACCOUNT WHOSE ADDRESS IS NOT PROVEN YET (29 Dec 2026 walk). Its sign-in answers "Open the confirmation link we
    emailed you", and an email that never arrived left the person nowhere to go. The same send as a dead link's, beside
    the words: after that answer, and under "We sent a confirmation link".
  */
  const confirmFirst = shownError === CONFIRM_LINK_WORDS.open;
  const sendAgain = confirmFirst || Boolean(justSignedUpEmail && !shownError);
  const sendAgainTo = (justSignedUpEmail || typed).trim();

  // The code step replaces the whole card, in place (P4). Its success is the sign-in's success.
  if (owesCode && onSignedIn) return <CodeStep pageHeading={pageHeading} onDone={() => onSignedIn(state.landing ?? null)} />;

  return (
    <>
      {/* THE HEADING SLOT (owner 24 Nov 2026, "simple and straight to the point"): the forming mark, centred, over one
          centred title — no eyebrow, no sentence. A guest keeps its own title (no "Welcome back"); a business door
          (#8263, `/login?door=X`) keeps its own title from `DOOR_SIGN_IN_WORDS`. */}
      <div className="hr-si-head">
        <FormingMark />
        <HeadingTag className="hr-ov-title">
          {door
            ? DOOR_SIGN_IN_WORDS[door].title
            : forGuest
              ? GUEST_SIGN_IN_WORDS.title
              : forSuppliers
                ? SUPPLIER_SIGN_IN_WORDS.title
                : 'Sign in'}
        </HeadingTag>
      </div>

      {/* 🔗 W1-B24 (walk 2, 16 Nov 2026): a confirmation link opened on the phone after signing up on the laptop
          failed and spent itself; the second open showed SDK text and no way forward. Now: plain words, and a button
          that mails a new link that works on ANY device (`intent=relink`, /auth/confirm). */}
      {sendAgain || (linkExpired && !shownError) ? (
        <form
          action={sendRelink}
          className="hr-si-form"
          data-dead-link={sendAgain ? 'again' : ''}
          onSubmit={(e) => setRelinkTo(String(new FormData(e.currentTarget).get('email') ?? '').trim())}
        >
          <input type="hidden" name="intent" value="relink" />
          <input type="hidden" name="next" value={next} />
          <TurnstileField action="password_reset" />
          {relink.resetSent ? (
            // W1-B5: the sent page's own words — where it went, and the inbox to open (`lib/reset-sent.ts`).
            <p role="status" className="hr-si-banner">
              <span className="hr-si-banner-em">Sent to {relinkTo || 'your email'}</span> · {DEAD_LINK_WORDS.sent}
              {inboxFor(relinkTo) ? (
                <>
                  {' '}
                  <a href={inboxFor(relinkTo)!} target="_blank" rel="noopener noreferrer">
                    Open your email
                  </a>
                </>
              ) : null}
            </p>
          ) : (
            <>
              {!sendAgain || confirmFirst || relink.error ? (
                <p role="alert" className="hr-si-banner hr-si-banner--error">
                  {relink.error ?? (confirmFirst ? CONFIRM_LINK_WORDS.open : DEAD_LINK_WORDS.line)}
                </p>
              ) : (
                <p role="status" className="hr-si-banner">
                  Account created. We sent a confirmation link to{' '}
                  <span className="hr-si-banner-em">{justSignedUpEmail}</span> — open it to finish,
                  then sign in below.
                </p>
              )}
              {/* The address is already known here (typed just now, or just signed up with): one press, no second box. */}
              {sendAgain && sendAgainTo ? (
                <input type="hidden" name="email" value={sendAgainTo} />
              ) : (
              <div className="hr-si-field">
                <label htmlFor="hr-si-relink-email" className="hr-si-label">
                  Email
                </label>
                <input
                  // field-ok: the sign-in card's own email box (hr-si-input, like the one below), not a form row — W1-B24
                  id="hr-si-relink-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="you@email.com"
                  defaultValue={prefilledEmail}
                  required
                  className="hr-si-input"
                />
              </div>
              )}
              {/* Beside "Continue" it is the quiet one, like "Forgot password?"; alone on the card it is the button. */}
              <div className={sendAgain ? 'hr-si-row' : undefined}>
                <SubmitButton className={sendAgain ? 'hr-si-link' : 'hr-si-submit'} pendingLabel={DEAD_LINK_WORDS.pending} overlay={false}>
                  {sendAgain ? CONFIRM_LINK_WORDS.button : DEAD_LINK_WORDS.button}
                </SubmitButton>
              </div>
            </>
          )}
        </form>
      ) : null}

      {shownError && !confirmFirst ? (
        <p role="alert" className="hr-si-banner hr-si-banner--error">
          {shownError}
          {/* A Google/Apple-only account was told its door (lib/sign-in-door):
              name the button — and, on the phone shell where the buttons are
              hidden, where to find one. Never "wrong password". */}
          {shownProvider ? <> {providerNextStep(shownProvider, showOAuth)}</> : null}
          {!inPlace && errorDetail ? (
            <small className="mt-1 block opacity-70" data-sign-in-detail="">
              Details: {errorDetail}
            </small>
          ) : null}
        </p>
      ) : null}

      {/* 🧳 With a plan in hand Google and Apple stand one step back, where they take it along; in the apps they can't. */}
      {carrying && shownError && provider && !desktopOAuth && !nativeOAuth ? (
        <Link href={signupHref} className="hr-si-link">
          Go back for that button
        </Link>
      ) : null}

      {/* 🔒 SHOWN ONLY BESIDE A PROVIDER REFUSAL — `shownProvider` is null until a
          password attempt has failed (the 2026-09-23 rule). In the phone app this
          REPLACES the old "Open setnayan.com in Safari or Chrome" dead end. */}
      {shownProvider ? (
        <form action={sendReset} className="hr-si-form">
          <input type="hidden" name="intent" value="reset" />
          <input type="hidden" name="email" value={typed} />
          <TurnstileField action="password_reset" />
          {reset.resetSent ? (
            <p role="status" className="hr-si-banner">
              {SET_PASSWORD_WORDS.sent}
            </p>
          ) : (
            <>
              {reset.error ? (
                <p role="alert" className="hr-si-banner hr-si-banner--error">
                  {reset.error}
                </p>
              ) : null}
              <SubmitButton className="hr-si-submit" pendingLabel={SET_PASSWORD_WORDS.pending} overlay={false}>
                {reset.error ? SET_PASSWORD_WORDS.retry : SET_PASSWORD_WORDS.button}
              </SubmitButton>
            </>
          )}
        </form>
      ) : null}

      {readyEmail ? (
        <p role="status" className="hr-si-banner">
          Your account is ready. Sign in below with{' '}
          <span className="hr-si-banner-em">{readyEmail}</span>.
        </p>
      ) : null}

      {/* 🫆 Face ID on top, above Google · Apple · Use email (P6). Only where it can work. */}
      {carrying ? (
        <p role="status" className="hr-si-banner">
          <span className="hr-si-banner-em">{carrying}</span> goes to the account you sign in to.
        </p>
      ) : (
        <>
          <UnsavedPlanLine className="hr-si-banner" onNavigate={onNavigate} from={next} />
          {/* 🧳 Never with a plan in hand: Face ID signs in from the browser and could not take it along. */}
          {PASSKEYS_ON && !desktopOAuth ? <FaceIdSignIn next={next} /> : null}
        </>
      )}

      {/* OAuth above the email form — same placement + components as before.
          Shell-gated by the caller; desktop gets the loopback variant, the
          phone app the native one (never the web redirect Google refuses). */}
      {showOAuth ? (
        <div className="hr-si-oauth">
          {desktopOAuth ? (
            <DesktopOAuthButtons next={next} />
          ) : nativeOAuth ? (
            <NativeOAuthButtons next={next} />
          ) : (
            <OAuthButtonRow next={next} withAccountType={!!door} defaultAccountType={door ? 'vendor' : 'customer'} />
          )}
        </div>
      ) : null}

      {/* "Use email" (owner 24 Nov 2026): with Google / Apple on the card, the email half waits behind one quiet
          switch under them. It starts open when there is anything to show or keep — an error, an address already
          typed or recalled, a "ready" or "account created" line. With no Google / Apple there is no switch. */}
      <UseEmailFold
        fold={showOAuth}
        open={Boolean(shownError || typed || readyEmail || justSignedUpEmail || shownProvider)}
      >
        <form
          ref={formRef}
          action={inPlace ? submitInPlace : signInWithPassword}
          className="hr-si-form"
          onSubmit={(e) => {
            const email = String(new FormData(e.currentTarget).get('email') ?? '').trim();
            setTyped(email);
            // The route redirects (the form is empty afterwards); in place the card stays.
            if (!inPlace) rememberTypedEmail(email);
          }}
        >
          <input type="hidden" name="next" value={next} />
          {carrying ? <input type="hidden" name="carry" value="1" /> : null}
          <TurnstileField action="login" />
          {/* The boxes say what they hold; the labels stay for a screen reader (owner 24 Nov 2026: the visible labels go). */}
          <div className="hr-si-field">
            <label htmlFor="hr-si-email" className="sr-only">
              Email
            </label>
            <input
              id="hr-si-email"
              name="email"
              type="email"
              autoComplete="email"
              inputMode="email"
              placeholder="Email"
              defaultValue={prefilledEmail}
              onChange={(e) => {
                setTyped(e.target.value);
                foldEarly(e.target.value);
              }}
              required
              className="hr-si-input"
            />
          </div>
          <div className="hr-si-field" data-password-only="">
            <label htmlFor="hr-si-password" className="sr-only">
              Password
            </label>
            <PasswordField
              id="hr-si-password"
              name="password"
              autoComplete="current-password"
              placeholder="Password"
              required
              className="hr-si-input"
            />
          </div>
          {/* "Stay signed in" defaults CHECKED — explicit opt-out only (the server
              action downgrades sb-* cookies to session-only when unchecked). */}
          <div className="hr-si-row" data-password-only="">
            <label htmlFor="hr-si-remember" className="hr-si-remember">
              <input id="hr-si-remember" name="remember" type="checkbox" defaultChecked />
              <span>Stay signed in</span>
            </label>
            {carrying ? null : (
              <Link href="/forgot-password" className="hr-si-link" onClick={onNavigate}>
                Forgot password?
              </Link>
            )}
          </div>
          {carrying ? (
            <p className="hr-si-hint">Forgot your password? Set a new one on another phone or computer, then come back here.</p>
          ) : null}
          <SubmitButton className="hr-si-submit" pendingLabel="Signing in…" data-password-only="">
            Continue
          </SubmitButton>
          {/* A TYPED Google address takes the Google button's own door, address
              pre-filled (owner 2026-10-18). Folds away every `data-password-only`
              part above (it sits LAST so Tab goes email → password, not email → Google, G13); where this shell hides the Google button it never shows. */}
          <GoogleAddressDoor enabled={showOAuth} desktopOAuth={desktopOAuth} nativeOAuth={nativeOAuth} next={next} />
        </form>
      </UseEmailFold>

      <div className="hr-si-foot">
        New here?{' '}
        <Link href={signupHref} className="hr-si-link" onClick={onNavigate}>
          Create account
        </Link>
      </div>
    </>
  );
}

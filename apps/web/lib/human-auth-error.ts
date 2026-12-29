/**
 * human-auth-error.ts — a refused sign-in must say something a PERSON can act
 * on.
 *
 * ─── WHY THIS EXISTS ─────────────────────────────────────────────────────
 * Owner 2026-08-20, screenshotting the sign-in panel with a red banner reading
 * exactly `{}`: *"a blank error"*.
 *
 * `{}` is the fingerprint of an error OBJECT that has been stringified —
 * `JSON.stringify(new Error('boom'))` is `'{}'`, because an Error's own
 * properties are not enumerable. Whatever produced it, the banner printed it
 * verbatim, because the banner prints whatever string it is handed. Verified
 * live: `/login?error=%7B%7D` renders `hr-si-banner--error">{}</p>`, while
 * `?error=Test%20message%20here` renders the sentence — so the banner works
 * and was being handed junk.
 *
 * 🔑 ONE GATE, NOT N CHECKS. Sign-in messages arrive from at least four
 * places — the `/login` route's `?error=`, the in-place panel action, the
 * OAuth start action, and the desktop loopback — and `?error=` is a QUERY
 * PARAM, so anyone can type anything into it. Sanitising at each producer is
 * N chances to forget and the next producer makes N+1. This runs at the one
 * place they all converge: the render.
 *
 * ⚖ IT FAILS TOWARD THE GENERIC SENTENCE, never toward silence. A refusal a
 * person cannot read is bad; a refusal that renders NOTHING is worse — they
 * are left staring at a form that appears to have done nothing at all.
 */

import { CONFIRM_LINK_WORDS } from '@/lib/dead-link-words';
import { SIGN_IN_DOOR_MESSAGES } from '@/lib/sign-in-door';

/**
 * What we say when the underlying message cannot be shown to a person.
 * Deliberately actionable rather than apologetic: it names the two things
 * that are actually worth trying.
 */
export const GENERIC_SIGN_IN_ERROR =
  'We could not sign you in. Check your email and password, or try again in a moment.';

/**
 * Messages the provider gives us that are TRUE but unreadable, mapped to what
 * the person should actually understand.
 *
 * 🔑 `provider is not enabled` IS THE ONE THAT BIT US. Google sign-in is
 * gated by TWO switches — `NEXT_PUBLIC_OAUTH_GOOGLE_ENABLED` decides whether
 * the button is drawn, and the Supabase project decides whether the provider
 * answers. On 2026-08-20 the first was ON and the second OFF, so the button
 * was drawn and could never work. The auth log recorded
 * `"error":"provider is not enabled"` at `/authorize`, status 400. Until
 * somebody flips the second switch, the honest thing is to send the person to
 * the door that does work rather than to explain our configuration to them.
 */
const KNOWN: ReadonlyArray<readonly [RegExp, string]> = [
  [
    /provider is not enabled|validation_failed|unsupported provider/i,
    'That sign-in option is not available right now. Use your email and password below.',
  ],
  [
    /invalid login credentials/i,
    'That email and password do not match. Check both and try again.',
  ],
  [
    /email not confirmed/i,
    CONFIRM_LINK_WORDS.open,
  ],
  [
    /rate limit|too many requests/i,
    'Too many tries. Wait a minute, then try again.',
  ],
  [
    /captcha/i,
    'The security check did not pass. Reload the page and try again.',
  ],
  // 🔴 THE ONE THAT REACHED A CUSTOMER. Until 2026-09-18 password recovery was
  // a PKCE flow, so a link opened on a different device came back here with a
  // Supabase SDK PARAGRAPH — "…use @supabase/ssr on both the server and client
  // to store the code verifier in cookies" — and the sign-in card printed it,
  // because it is well-formed English and `isHumanReadable` only ever asked
  // whether a string READS like a sentence, never whom it is addressed to.
  // The flow is fixed (app/auth/confirm). This stays because old links in old
  // inboxes still arrive, and because the next SDK paragraph will be a
  // different one.
  [
    /code verifier|pkce|otp[_ ]expired|token has expired|invalid or has expired|expired or is invalid/i,
    'That link has expired or was already used. Request a new one and open it from the email.',
  ],
];

/**
 * True when a string is something we would be willing to show a person.
 *
 * The test is deliberately about SHAPE, not a deny-list of known-bad values —
 * a deny-list is a bill you have to keep paying, and the next machine string
 * will not be `{}`. Anything that looks like serialized data, carries no
 * letters, or is a bare token rather than a sentence is refused.
 */
export function isHumanReadable(raw: string): boolean {
  const s = raw.trim();
  if (s.length < 4) return false;
  // Serialized data of any shape: {}, [], {"code":…}, <html>, …
  if (/^[[{<]/.test(s)) return false;
  // No letters at all ⇒ nothing to read.
  if (!/\p{L}/u.test(s)) return false;
  // A bare machine token: one word, no spaces, snake/kebab/dotted.
  if (!/\s/.test(s) && /[_.]|-{1}/.test(s)) return false;
  // 🔑 READING LIKE A SENTENCE IS NOT THE SAME AS BEING ADDRESSED TO A PERSON.
  // The three tests below are still about SHAPE, not a deny-list of phrasings —
  // a deny-list is a bill you keep paying and the next SDK paragraph will be
  // worded differently. What they measure is who the text is FOR:
  //
  //   - a package specifier (`@supabase/ssr`, `next/navigation`) is an
  //     instruction to whoever can edit the code, and the person staring at a
  //     sign-in card is not that person;
  //   - so is an identifier written in code (`exchangeCodeForSession`,
  //     `getUser()`);
  //   - and a customer-facing refusal is a sentence or two. Past ~200
  //     characters it is documentation. The paragraph that reached the card was
  //     246.
  if (/@[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*/i.test(s)) return false;
  if (/\b[a-z][a-zA-Z0-9]*[a-z0-9][A-Z][a-zA-Z0-9]*\b|\w\(\)/.test(s)) return false;
  if (s.length > 200) return false;
  return true;
}

/**
 * The sentence to show for a raw sign-in error, or `null` when there is no
 * error at all.
 *
 * ⚠ `null` IN MEANS `null` OUT. This is a formatter, not a detector: inventing
 * a failure for somebody who has not had one would paint an error banner over
 * a form they have not submitted.
 */
export function humanAuthError(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const s = String(raw).trim();
  if (s === '') return null;

  for (const [pattern, message] of KNOWN) {
    if (pattern.test(s)) return message;
  }
  return isHumanReadable(s) ? s : GENERIC_SIGN_IN_ERROR;
}

/** `/login?error=` after Google, Instagram or TikTok sent somebody back who is signed out here (`lib/oauth-way-back.server.ts`). */
export const SIGNED_OUT_ON_THE_WAY = 'signed_out_on_the_way';

/**
 * Sentences OUR OWN code puts in `/login?error=` (sign-in actions, the auth
 * callbacks, the desktop helper, the account-deleted bounce). Matched EXACTLY —
 * these, and the `KNOWN` provider mappings above, are the only words a URL can
 * make the sign-in card say.
 */
const OWN_LOGIN_ERRORS: ReadonlyMap<string, string> = new Map<string, string>([
  ['missing', 'Enter your email and password.'],
  [SIGNED_OUT_ON_THE_WAY, 'You’re signed out here, so nothing is connected yet. Sign in, then press Connect again.'],
  ['Account deleted', 'This account has been deleted.'],
  [
    'That link is incomplete. Request a new one and open it directly from the email.',
    'That link is incomplete. Request a new one and open it directly from the email.',
  ],
  ['Desktop sign-in is unavailable here. Please use email sign-in.', 'Desktop sign-in is unavailable here. Please use email sign-in.'],
  [
    'Could not start the desktop sign-in helper. Please use email sign-in.',
    'Could not start the desktop sign-in helper. Please use email sign-in.',
  ],
  ['Sign-in timed out. Please try again.', 'Sign-in timed out. Please try again.'],
  [
    'Could not open your browser for sign-in. Please use email sign-in.',
    'Could not open your browser for sign-in. Please use email sign-in.',
  ],
  ['Sign-in failed. Please try again.', GENERIC_SIGN_IN_ERROR],
  // lib/sign-in-door.ts — the door a failed password names, each as itself.
  ...Object.values(SIGN_IN_DOOR_MESSAGES).map((m) => [m, m] as [string, string]),
]);

/**
 * 🔒 A URL PARAM, DECODED WITHOUT EVER THROWING (final check A1-058 / A1-083, 25 Nov 2026).
 *
 * Next hands `searchParams` over already decoded, and several pages decoded them a second time with a bare
 * `decodeURIComponent`. A lone "%" (`/login?ready=100%25`, `/reset-password?error=%25`, `/help?error=%25`) then
 * threw URIError and the page answered HTTP 500. This decodes once more only when it can, and otherwise keeps the
 * text as it came. `null`/`undefined`/empty in → `null` out.
 */
export function decodeParamSafely(raw: string | string[] | null | undefined): string | null {
  const one = Array.isArray(raw) ? raw[0] : raw;
  if (one === null || one === undefined) return null;
  let s = String(one);
  try {
    s = decodeURIComponent(s);
  } catch {
    /* a stray "%" — keep the text as Next decoded it */
  }
  s = s.trim();
  return s === '' ? null : s;
}

/**
 * 🔒 THE URL CHOOSES AMONG OUR SENTENCES; IT NEVER SUPPLIES ONE.
 *
 * The same closed-list rule as `loginErrorFromParam`, for every other card that shows `?error=`: the param may be
 * a code (`own` keyed by code), one of our own exact sentences (`own` values), or a provider message we know
 * (`KNOWN`). Anything else shows `fallback`, never the URL's own words (a link reading
 * `?error=Call us at 0917…` printed that line inside our card).
 */
export function ownMessageFromParam(
  raw: string | string[] | null | undefined,
  own: Readonly<Record<string, string>> | ReadonlyArray<string>,
  fallback: string,
): string | null {
  const s = decodeParamSafely(raw);
  if (s === null) return null;
  if (Array.isArray(own)) {
    if ((own as ReadonlyArray<string>).includes(s)) return s;
  } else {
    const byCode = own as Readonly<Record<string, string>>;
    if (Object.prototype.hasOwnProperty.call(byCode, s)) return byCode[s] ?? fallback;
    if (Object.values(byCode).includes(s)) return s;
  }
  for (const [pattern, message] of KNOWN) {
    if (pattern.test(s)) return message;
  }
  return fallback;
}

/**
 * An email address carried in the URL (`/login?check_email=` · `?ready=`), or `null` when the param is not one.
 * Those banners print the address back ("We sent a confirmation link to …"), so anything that is not plainly an
 * email address is dropped rather than printed.
 */
export function emailFromParam(raw: string | string[] | null | undefined): string | null {
  const s = decodeParamSafely(raw);
  if (s === null || s.length > 254) return null;
  return /^[^\s@<>()"',;:]+@[^\s@<>()"',;:]+\.[^\s@<>()"',;:]{2,}$/.test(s) ? s : null;
}

/**
 * 🔒 THE `/login?error=` PARAM → A FIXED SENTENCE, or null for no error.
 *
 * Guest text audit 2026-09-30 (security): `humanAuthError` prints any string
 * that READS like a sentence, and `?error=` is a query param anyone can type —
 * so `/login?error=Your account is locked. Call 0917 000 0000 to restore it.`
 * rendered that line inside our own sign-in card, a phishing kit's dream.
 * Shape tests cannot tell our sentence from an attacker's; only a closed list
 * can. So the URL chooses AMONG our sentences and never supplies one:
 *   · one of our own exact sentences → itself;
 *   · a provider message we know (`KNOWN`) → its mapping;
 *   · anything else → the generic sentence (never silence — see above).
 */
export function loginErrorFromParam(raw: string | null | undefined): string | null {
  if (raw === null || raw === undefined) return null;
  const s = decodeParamSafely(raw);
  if (s === null) return null;
  const own = OWN_LOGIN_ERRORS.get(s);
  if (own) return own;
  if (/sign-in is not configured|sign-in could not start/i.test(s)) {
    return 'That sign-in option is not available right now. Use your email and password below.';
  }
  for (const [pattern, message] of KNOWN) {
    if (pattern.test(s)) return message;
  }
  return GENERIC_SIGN_IN_ERROR;
}

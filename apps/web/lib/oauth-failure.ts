/**
 * 🍎 WHICH SIGN-IN DOOR FAILED, SAID PLAINLY (owner, 13 Dec 2026: "Continue with Apple" came back to /login with
 * "We could not sign you in. Check your email and password…", the generic fallback for an unreadable `?error=`. The
 * real Apple / Supabase answer was in the URL and hidden, and the words blamed a password he never typed).
 *
 *  · The web OAuth start (`app/auth/oauth-actions.ts`) stamps WHICH provider it sent the person to, in a short
 *    httpOnly cookie scoped to the callback.
 *  · On a failure the callback (`app/auth/callback/route.ts`) carries it to /login as `?failed=apple|google`, beside
 *    Supabase's `?error_code=` (a machine code).
 *  · /login then says "Apple sign-in didn't go through…" with a Details line holding only that code
 *    (`oauthFailureDetail`). Never "check your email and password" for a door that has none.
 *
 * Pure (no React, no server-only): the action, the callback, the login view and the tests read it.
 */
import type { KnownProvider } from '@/lib/sign-in-door';

export const OAUTH_PROVIDER_COOKIE = 'sn-oauth-provider';
export const OAUTH_PROVIDER_COOKIE_PATH = '/auth/callback';
export const OAUTH_PROVIDER_COOKIE_MAX_AGE_S = 15 * 60;
export const OAUTH_FAILED_PARAM = 'failed';

export function parseFailedProvider(raw: string | string[] | null | undefined): KnownProvider | null {
  const v = Array.isArray(raw) ? raw[0] : raw;
  return v === 'google' || v === 'apple' ? v : null;
}

const NAME: Record<KnownProvider, string> = { google: 'Google', apple: 'Apple' };

/** The banner for a provider that failed. Never mentions a password. */
export function oauthFailedWords(provider: KnownProvider): string {
  const other = provider === 'apple' ? 'Google or your email' : 'Apple or your email';
  return `${NAME[provider]} sign-in didn't go through. Try again, or sign in with ${other}.`;
}

/**
 * The Details line: ONLY a machine error code (`error_code` from Supabase's redirect, e.g. `unexpected_failure`,
 * `bad_oauth_callback`): lowercase letters, digits and underscores, 3–40 characters. Never free text: `?error=` is a
 * URL anyone can type, and /login never prints a URL's own sentences inside our card (the 2026-09-30 phishing rule in
 * `login-data.ts`). The provider's full words go to the server log in the callback instead.
 */
export function oauthFailureDetail(code: string | string[] | null | undefined): string | null {
  const v = Array.isArray(code) ? code[0] : code;
  return typeof v === 'string' && /^[a-z0-9_]{3,40}$/.test(v) ? v : null;
}

/** The `?error_code=` /login carries beside `?failed=` (the callback copies Supabase's). */
export const OAUTH_ERROR_CODE_PARAM = 'error_code';

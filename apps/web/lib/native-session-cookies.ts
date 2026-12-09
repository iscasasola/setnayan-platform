/**
 * lib/native-session-cookies.ts — THE APPLE SHEET'S SESSION, WRITTEN BY THE SERVER (fix, 9 Dec 2026).
 *
 * 🍎 THE FAILURE. In the phone app, "Sign in with Apple" runs in the web view: the native sheet hands back an
 * id_token, `signInWithIdToken` (lib/native-oauth.ts › appleSheet) stores the session in cookies the PAGE writes
 * with `document.cookie`, and the page then opens `/auth/callback?native=1`. Measured on prod (9 Dec): the server
 * action and the callback both read that session (each attempt made its /user calls and stamped the login), but the
 * page the callback's 307 lands on was rendered signed out — no /user call at all — so the person was bounced back
 * to the sign-in card, pressed Apple again, and again (3 sign-ins in 25 s, then they used Google).
 *
 * Google on the SAME phone works, and the one difference is who writes the session: Google's code exchange runs on
 * the server (`exchangeCodeForSession` in app/auth/callback/route.ts), so the session reaches the web view as
 * `Set-Cookie` headers on the callback's own redirect. The Apple session only ever existed as script-written cookies.
 *
 * 🔧 THE FIX. On the native landing the callback re-writes the session it just read as SERVER cookies — the same
 * `setSession` path the code exchange takes (it emits SIGNED_IN, and @supabase/ssr writes every chunk through the
 * server client's `setAll`, which the route handler puts on its redirect). The landing request then carries the
 * session the way a Google landing does. The tokens are the ones already in this request's cookies; `setSession`
 * checks the access token with Supabase before anything is written.
 *
 * Best-effort: a failure here returns false and the landing goes on exactly as before (never a 500 on sign-in).
 */

import type { User } from '@supabase/supabase-js';

export type SessionTokens = { access_token: string; refresh_token: string };

/** The two calls this needs from a Supabase auth client (`supabase.auth`). */
export type SessionRewriter = {
  getSession(): Promise<{ data: { session: SessionTokens | null } }>;
  setSession(tokens: SessionTokens): Promise<{ data?: { user?: User | null } | null; error: unknown }>;
};

/** A JWT or a refresh token is never longer than this; anything else is not one. */
const MAX_TOKEN_LENGTH = 8192;

/** The tokens the page passed, if they are shaped like a session; otherwise null. */
export function sessionTokensFrom(input: unknown): SessionTokens | null {
  if (!input || typeof input !== 'object') return null;
  const { access_token, refresh_token } = input as Record<string, unknown>;
  const ok = (v: unknown): v is string => typeof v === 'string' && v.length > 0 && v.length <= MAX_TOKEN_LENGTH;
  return ok(access_token) && ok(refresh_token) ? { access_token, refresh_token } : null;
}

/**
 * 🍎 THE SERVER TAKES THE SESSION FROM THE PAGE (second measurement, 9 Dec, the owner's own attempt).
 *
 * After a sign-out, an Apple sign-in in the app made its id_token grant and then NO server request saw the session
 * at all — not the marker action, not the callback. So the script-written cookies cannot be relied on to reach the
 * server even once. The page hands the session's two tokens to the marker action (a same-origin POST, never a URL),
 * and the action adopts them with `setSession`: Supabase checks the access token, then @supabase/ssr writes the
 * `sb-…-auth-token` cookies as `Set-Cookie` on the action's response — the same kind of cookie Google's session
 * arrives as, and the same response that already delivers the landing marker cookie the callback reads.
 *
 * Returns the signed-in user, or null (bad shape, refused token, any throw). Never throws.
 */
export async function adoptSessionAsServerCookies(
  auth: Pick<SessionRewriter, 'setSession'>,
  input: unknown,
): Promise<User | null> {
  const tokens = sessionTokensFrom(input);
  if (!tokens) return null;
  try {
    const { data, error } = await auth.setSession(tokens);
    return error ? null : (data?.user ?? null);
  } catch {
    return null;
  }
}

/**
 * Re-write the request's session as server-set cookies (via the server client's `setAll`).
 * True when the session was written; false when there was none to write or Supabase refused it.
 */
export async function writeSessionAsServerCookies(auth: SessionRewriter): Promise<boolean> {
  try {
    const {
      data: { session },
    } = await auth.getSession();
    if (!session?.access_token || !session.refresh_token) return false;
    const { error } = await auth.setSession({
      access_token: session.access_token,
      refresh_token: session.refresh_token,
    });
    return !error;
  } catch {
    return false;
  }
}

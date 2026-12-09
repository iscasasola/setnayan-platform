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

type SessionTokens = { access_token: string; refresh_token: string };

/** The two calls this needs from a Supabase auth client (`supabase.auth`). */
export type SessionRewriter = {
  getSession(): Promise<{ data: { session: SessionTokens | null } }>;
  setSession(tokens: SessionTokens): Promise<{ error: unknown }>;
};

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

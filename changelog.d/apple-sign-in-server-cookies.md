## 2026-12-09 · fix(sign-in): the phone app's Apple sign-in now lands signed in

Reported 9 Dec: Sign in with Apple in the iOS app "doesn't work". On prod, new Apple accounts signed in 2–3 times within seconds and then gave up or used Google.

- **Why it failed.** The Apple sheet's session (`signInWithIdToken` in `lib/native-oauth.ts` › `appleSheet`) existed only as cookies the page itself wrote. The server action and `/auth/callback?native=1` both read that session on every attempt. The page the callback's 307 landed on was still rendered signed out, with no auth call, so the person was sent back to the sign-in card and pressed Apple again. Google on the same phone works because its session is written by the server (`exchangeCodeForSession`) as `Set-Cookie` on that same redirect.
- **The fix.** On the native landing, the callback writes the session again as server cookies through the server client (`setSession`), the same path Google's code exchange takes. The new helper is `lib/native-session-cookies.ts` › `writeSessionAsServerCookies`. It is best-effort: if it is refused, the landing behaves as before.
- 🔒 `lib/native-session-cookies.test.ts` runs the real `@supabase/ssr` server client. It checks that the session comes back out as `sb-…-auth-token` cookies, that nothing is written with no session or with a refused token, and that the callback calls the helper on the `?native=1` branch.

Not proven: the fix was not run in the iOS app. The simulator was in use by another session, and a real Apple sign-in writes to prod. The exact WebKit step that drops the script-written cookies was not reproduced: a desktop WKWebView and Safari mimic of the same hop kept them.

SPEC IMPACT: None.

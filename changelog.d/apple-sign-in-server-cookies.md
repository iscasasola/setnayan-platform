## 2026-12-09 · fix(sign-in): the phone app's Apple sign-in now lands signed in

Reported 9 Dec: Sign in with Apple in the iOS app "doesn't work". On prod, new Apple accounts signed in 2–3 times within seconds and then gave up or used Google. The owner's own attempt failed too.

- **Why it failed.** The Apple sheet's session (`signInWithIdToken` in `lib/native-oauth.ts` › `appleSheet`) existed only as cookies the page itself wrote, and in the app those did not reliably reach the server.
  - For new accounts, the marker action and `/auth/callback?native=1` read the session, but the page the callback's 307 landed on rendered signed out.
  - On the owner's attempt (after a sign-out), **no** server request saw the session at all.
  - Either way the person was sent back to the sign-in card.
  - Google on the same phone works because the server writes its session (`exchangeCodeForSession`) as `Set-Cookie`.
- **The fix: the server writes the Apple session too.**
  - The page hands the session's two tokens to the existing marker action (`issueNativeLandingMarker`; a POST body, never a URL). The action adopts them with `setSession`, so Supabase checks the token and the `sb-…-auth-token` cookies go out as `Set-Cookie` on the action's response, the same response that already delivers the landing marker cookie.
  - The callback's native branch also writes again any session it can read.
  - Both live in `lib/native-session-cookies.ts`. Both are best-effort: if either is refused, the sign-in behaves as before.
  - No new server action is added.
- 🔒 `lib/native-session-cookies.test.ts` (7 tests) uses the real `@supabase/ssr` server client. It covers:
  - the tokens becoming server cookies even with no cookie on the request;
  - bad or refused tokens writing nothing;
  - the page sending the session and the action adopting it;
  - the callback's second write.

Not proven: the fix was not run in the iOS app before merge. The simulator was in use by another session, and a real Apple sign-in writes to prod. Confirm live with a fresh Apple sign-in in the app.

SPEC IMPACT: None.

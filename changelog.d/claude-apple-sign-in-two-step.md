## 2026-12-13 · fix(sign-in): Continue with Apple in the iPhone app works with two-step sign-in on

Owner, iPhone, 13 Dec 2026, after #9045. Google with the code now works, but "Continue with Apple" went to an error page and back to /login.

- **Cause (in the phone app).** Apple there is the native sheet. It makes the session inside the web view (`signInWithIdToken`), then asks our server for the one-time landing marker, and to write that session as real server cookies, because the web view's own cookies don't reliably reach the server.
  - That ask was a **server action**. The two-step gate answers a server action from a session that still owes its code with a **401** on any page not open to such a session, and runs it signed out on one that is.
  - So no marker was minted and the session never reached the server. The callback wrote nothing, and the next page saw no sign-in: back to /login.
  - Google never hit this: its session is made on the server, in `/auth/callback`.
- **Fix:** the ask is now `POST /auth/native-session` (`app/auth/native-session/route.ts` → `lib/native-landing.server.ts` · `mintNativeLanding`). `/auth` is open to an owed session, and a route is not a server action, so the gate lets it through with the session. The code step then follows the landing, as for Google.
  - **Same site only:** the route checks `Origin`, and `Sec-Fetch-Site` when sent (`isSameSiteRequest`). That is the protection the server action had from Next, so another site can't mint a marker or plant a session.
  - The old server action `app/auth/native-marker-action.ts` is gone (the server-action count falls by one).
- 🔒 `lib/apple-sheet-passes-the-two-step-gate.test.ts`. The callback, native-session and sign-in-file guards now point at the route and the minter.

**If it was Safari, not the app:** the web Apple path is the same as Google's in our code, so the cause would be Apple's or Supabase's set-up. The PR lists the dashboard checks.

SPEC IMPACT: None.

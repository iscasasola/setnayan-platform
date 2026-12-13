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

### Also (owner, 13 Dec 2026: Apple failed on a Mac too, with "Check your email and password")
- **A Google or Apple sign-in that fails says which door failed:** "Apple sign-in didn't go through. Try again, or sign in with Google or your email." It never mentions a password.
  - The web OAuth start stamps the provider in a 15-minute httpOnly cookie (`sn-oauth-provider`, path `/auth/callback`). The callback carries it to /login as `?failed=apple`, together with Supabase's `error_code` (`lib/oauth-failure.ts`).
  - A **Details** line shows only that machine code. It never shows the URL's free text (the 2026-09-30 phishing rule).
  - The provider's full words go to the server log (`[auth/callback] sign-in failed`).
- **A sign-in that already worked goes on instead of showing an error.** For example, the callback visited twice with a spent code. Only a sign-in from the last few minutes counts, so a different account already on the device is never taken for this one.
- **`scripts/apple-client-secret.mjs`:** the owner makes Apple's client secret locally from the `.p8` key (ES256 JWT, at most 180 days; nothing is sent anywhere). The owner doc gains **Part E**: the exact Apple Developer and Supabase steps, and a calendar reminder.
- 🔒 `lib/oauth-failure.test.ts` (with neutralisation cases).
- **The Apple secret can't run out unnoticed again.** The owner renewed it on 13 Dec 2026 (key `327N5SP3F7`, Services ID `com.setnayan.web`). Its last good day, **2027-06-11**, is kept in `lib/ops-dates.ts`. `lib/ops-dates.test.ts` turns CI red from 14 days before, with the renewal steps in its message; it is quiet until then.

### Also: the Apple secret renews itself (owner approved, 13 Dec 2026)
- **`.github/workflows/apple-secret-renew.yml`**, monthly (the 9th, 03:41 UTC) and by hand. `scripts/apple-secret-renew.mjs` does the work:
  - mints a fresh 180-day secret with Node's own crypto (`scripts/apple-client-secret.mjs`, now the one minter shared with manual use);
  - reads the auth config through the Supabase Management API and stops if Apple is off;
  - sets only `external_apple_secret`;
  - reads it back: Apple still on, client IDs unchanged.
- **The secret is masked and never printed.** A missing `APPLE_SIGNIN_PRIVATE_KEY` (or token, or project ref) fails by name. A failure fails the run and opens a "STATUS: Apple sign-in secret renewal failed" issue.
- **Settings:** the team, key and Services IDs default to `P95JPDWWB3` · `327N5SP3F7` · `com.setnayan.web`, and can be overridden with repo variables. Field names were checked against the Management API's OpenAPI (`UpdateAuthConfigBody`).
- `lib/ops-dates.ts`: the Apple entry names its renewing workflow, so its date no longer counts down. CI instead holds that the workflow exists and is scheduled.
- Ops note: `docs/ops/apple-sign-in-secret.md` (how it works, run it by hand, a rotated key).
- 🔒 `lib/apple-secret-renewal.test.ts`: the JWT verifies against a generated P-256 key; the read-back rule; only the secret is sent; the workflow's shape.

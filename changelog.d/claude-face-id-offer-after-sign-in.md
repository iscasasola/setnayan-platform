## 2026-12-13 · feat(sign-in): "Sign in faster next time with Face ID?" right after a sign-in

Owner, 13 Dec 2026: *"for the face-id, we would want it to be asked once they login like other apps"*. Plan #8879 § 5.3, drawing P6o.

- **Once, right after a sign-in** by password, Google, Apple, the magic link or the email-confirm link. If the account has two-step sign-in, it comes after the code. One sheet: **Sign in faster next time with Face ID?** The words follow the device: Face ID · Touch ID · fingerprint · Windows Hello · "Face ID or fingerprint". It has **Turn on Face ID** and **Not now**.
- **Only when it can work:**
  - the Face ID switch is on;
  - the device has Face ID, a fingerprint or Windows Hello the browser can use;
  - the account has no passkey on Setnayan yet (a list that can't be read asks nothing);
  - not inside another app's web view (Facebook, Instagram, LINE, WeChat, an Android web view) or the desktop app.

  The Setnayan iPhone app is not excluded (plan § 5.1).
- **Turn on** runs Profile › Quick sign-in's own enrolment (`supabasePasskeys.add`). **Not now**, or closing the sheet, means it is not asked again on this device for 30 days (localStorage).
- **Never blocks the sign-in.** The page has already landed; the sheet rises over it. Success is a toast, and a failure is one plain toast. Nobody is moved off their page.
- **How it knows:** every server path that completes a sign-in already stamps `last_login_at`. Beside it, `markJustSignedIn` (`lib/login-activity.ts`) sets a 10-minute cookie, `sn-just-signed-in`. The first page after it reads the cookie and deletes it before deciding, so it is asked at most once per sign-in. The sign-in pages and the code step leave it for the page after.
- **Cost for everyone else: one cookie check.** The gate (`app/_components/face-id-offer-gate.tsx`, in the root layout) is tiny. The sheet (`face-id-offer-sheet.tsx`) is its own chunk, fetched only then.
- Rules in `lib/auth/face-id-offer.ts` (pure). Words in `lib/auth/passkey-words.ts`. Lab: `/dev/face-id-offer-lab`. Shots: `build-sessions/face-id-offer-2026-12-13/` (375 light, 375 dark, desktop, after Turn on).
- 🔒 `lib/auth/face-id-offer.test.ts` (with neutralisation cases).

**Not in this:** an in-place sign-in (the sign-in panel that doesn't leave the page) is asked on its next page change, within 10 minutes, not at once.

SPEC IMPACT: None. This is P6o of PLAN.md § 5.3 as approved; the owner's 13 Dec words set it to every sign-in, with a 30-day Not now.

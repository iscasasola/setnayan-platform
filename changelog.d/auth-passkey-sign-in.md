## 2026-12-09 · feat(sign-in): Face ID and fingerprint sign-in, behind a switch (PR 4 of #8879)

Owner, 8 Dec: *"Face recognition, finger, for quick log in."* Q4, Q5, Q7 and Q8 approved; drawing frames P1, P1b, P4, P6 and P6s. Plan: `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 5 (PR #8879). Stacked on #9020 (PR 2b), which is stacked on #9012 (PR 2a).

- **The switch** `NEXT_PUBLIC_PASSKEYS_ENABLED` (`lib/auth/passkey-flag.ts`) is **off by default**. Off means nothing of this exists for anyone: no button, no row, and the code is never fetched. Password, Google and Apple are never behind it (Q7).
- **One door to Supabase's experimental passkey API:** `lib/auth/passkey.ts`. It is the only file that sets `experimental: { passkey: true }` or calls `auth.passkey.*`. It uses its own browser client (`isSingleton: false`), because the app's singleton ignores options passed later. It reads and writes the same session cookies.
- **Our own ceremony** (`lib/auth/webauthn-json.ts`). We use Supabase's two-step start/verify calls and ask the browser ourselves:
  - a new passkey lives on this device (`platform`) and is discoverable;
  - Face ID or the fingerprint is **required** on our buttons (the server only prefers it).
- **Sign-in card (P6):** **Sign in with Face ID** sits on top, above Google · Apple · Use email.
  - It shows only where it can work: the switch is on and the device has Face ID or a fingerprint. Never in the desktop app.
  - The word follows the device: Face ID · Touch ID · fingerprint · Windows Hello · "Face ID or fingerprint".
  - It lands by the one rule (`landingForAccount`): a real `next` as given, a bare `/` → Home. In place, the card's own success seam is used.
- **Code step (P4):** **Use Face ID instead**, only when the device can and the account has a passkey. A Face ID sign-in counts as the second step (Q4), so its success is the code step's success.
- **Profile › Sign-in & security › Quick sign-in (P1, P1b):** off → **Turn on Face ID**; on → each passkey with its name, "Added · last used", and **Remove**, plus **Add this device**.
  - On a device without Face ID or a fingerprint, the row says where to add one.
  - When the account has two-step sign-in, Supabase asks for the code before a passkey is added or removed. The same "Enter your code" sheet opens, then the step runs again.
- **Already in place from #8896 / M1:** `isStrongSession`, the middleware gate and M1's policies count a passkey sign-in (`amr` `passkey`) as the second step.
- **A two-step reset removes Face ID too** (plan § 4.1 step 4; controller, 12 Dec). Admin › Accounts › ⋯ › Reset two-step sign-in (#9020) now also removes the person's passkeys, so a lost phone that still holds one cannot sign in. It goes through the one server door, `lib/auth/passkey-admin.server.ts` (`removeEveryPasskey`, server-only, its own service-role client, `auth.admin.passkey.*`). With the switch off it asks nothing (the app never made a passkey). A passkey list that can't be read, or one that can't be removed, fails the reset with its reason; "nothing to reset" now means no authenticator AND no passkey. The Admin log row carries `passkeys_removed`. The guard now holds the two doors (browser and server) and nothing else.
- **`@supabase/supabase-js` pinned to `2.105.4`** (was `^2.45.4`, which resolved to the same version).
- 🔒 `lib/auth/passkey-experiment-lives-in-one-file.test.ts` · `lib/auth/webauthn-json.test.ts` · `lib/auth/passkey-sign-in-is-honest.test.ts`.

**Before the switch goes on** (owner or controller, once): Supabase › Auth › Passkeys, display name `Setnayan`, RP ID `www.setnayan.com`, origin `https://www.setnayan.com` (plan § 5.2). The RP ID can never change afterwards.

**Not in this PR:** passkey autofill on the email box; the "Sign in faster next time?" offer after a password sign-in (P6o); the supplier's "Confirm it's you" sheet (P7, PR 3's follow-up); swipe to remove (a Remove button does the same).

**Not verified:** a real passkey on a device (the iPhone app on build 11 / iOS 16+, Android Chrome, Windows Hello in the desktop app). Supabase's passkey settings on our project were not checked (dashboard only).

SPEC IMPACT: None. This is PR 4 of PLAN.md § 6 as approved; the parts not built are listed above.

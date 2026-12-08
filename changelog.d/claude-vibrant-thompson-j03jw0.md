## 2026-12-08 · feat(auth): two-step sign-in, opt-in (PR 1 of the two-step + Face ID plan)

The owner approved the drawing ("zpproved", 8 Dec) and Q1–Q8 as recommended. Plan: `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` § 6 row 1, with §§ 3.2, 3.4–3.6 and 4. Drawing: `auth_mfa_biometric_2026-12-08.html`, frames P1 · P2 · P2k · P3 · P1b · P4 · P4e · P5.

- **The one reader:** `lib/auth/assurance.ts`.
  - `readAssurance` (cached per request) and `readAssuranceWith`.
  - `isStrongSession`: `aal2`, or a Face ID sign-in (Q4).
  - `afterFirstStep` and `secondStepAfter` for the sign-in doors.
  - `requireStrongSession` and `requireStrongSessionAction`, which throw `NeedsSecondStep`. PR 2 and PR 3 call them; nothing calls them yet.
  - It fails closed: a factor list it could not read is `failed`, never "no factor".
- **Backup codes:** `lib/auth/recovery-codes.ts`. Supabase MFA recovery codes over REST, because supabase-js has no wrapper; treat them as beta. The project setting is checked first, and if the setting is off the backup-codes screen is not drawn.
- **Words:** `lib/auth/two-step-words.ts`. A wrong code, too many tries and a failed check each have their own sentence.
- **Profile › Sign-in & security › Two-step sign-in** (P1, P1b):
  - Off: Turn on opens the enrol `Sheet` (P2, P2k): Open authenticator app, the key in fours with Copy, the QR, and the six code boxes. It says "Your other devices will sign out."
  - Next comes Save your backup codes (P3), with Copy, Download and I saved them. Then the toast "Two-step sign-in is on."
  - On: the Authenticator row (Remove) and the Backup codes row (New codes, "9 of 10 left"). Both ask for a code first.
  - It is open to every account that signs in, and drawn for everyone except an anonymous draft.
- **The code step:** "Enter your code" in the same sign-in card, on the new page `/login/code` (`routes.loginCode`).
  - Its doors are the password route, the in-place sign-in panel, `/auth/callback` (Google and Apple, including the phone app's), `/auth/confirm` (email links) and the desktop loopback. Every door carries where the person was going.
  - The in-place panel hands off to `/login/code` instead of turning into the step. The new session re-renders the page under the panel (the front door becomes the signed-in home), which would unmount a step drawn in place.
  - "Use a backup code" and "Lost your phone?" open P5: redeem a backup code, or Message Setnayan (`routes.help.lostPhone`).
- **Six code boxes:** `app/_components/auth/code-boxes.tsx`, one real `one-time-code` input under six drawn boxes. The code sends itself at the sixth digit.
- **It enforces nothing yet.** Nothing changes for anyone who doesn't turn it on. They pay one local read of the session at sign-in. On the desktop app the sign-in passes through `/login/code`, which sends them straight on.
- **New guards:**
  - `lib/auth/the-level-has-one-reader.test.ts`, seen red twice: a planted `.aal` read, and a client value-import.
  - `app/login/the-code-step-is-honest.test.ts`, seen red twice: a success on error, and a failed read let through.
- **Shared pieces extended:**
  - `afterLayerBack` (`lib/use-back-closes.ts`): a refresh or navigation waits for a closing sheet's own Back, which would otherwise undo it.
  - `Sheet overSignIn`: the one sheet that opens over the sign-in card, "Lost your phone?", stands above that overlay.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None new. The owner approved Q1–Q8 on 8 Dec; the DECISION_LOG row and the `HOUSE_TEMPLATES.md` code-step row are named in the plan (§ 10). The code-step row in `HOUSE_TEMPLATES.md` was not written from this session (no access to the specs repository); it is listed in the PR body for the controller.

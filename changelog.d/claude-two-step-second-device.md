## 2026-12-13 · feat(sign-in): add a second authenticator as your backup

Controller, 13 Dec 2026, after the owner's set-up. Our Supabase project gives no backup codes, and Profile had no way to add a second authenticator.

- **Profile › Sign-in & security › Two-step sign-in, once it is on:**
  - One line per authenticator, with its name ("iPhone", "iPad") and the day it was added, and **Remove** on each.
  - **Add another authenticator.** Supabase asks for a code from one you already have first; the code step then names the device and shows a new QR. The button reads **Add it**, and the toast says "Added. A code from either device works."
- **Each one is named** in a new first view of the set-up sheet: **Name this device** (`two-step-name.tsx`). The name is a guess from the phone or tablet this page is open on, and is blank on a computer. A blank or duplicate name is refused, before and after the auth server (`mfa_factor_name_conflict`). An authenticator made before names were asked reads "Authenticator".
- **A code from ANY of your devices works:** at sign-in (`code-step.tsx`), in Profile's confirm, and in Face ID's confirm. This uses `verifyAny` and the pure `verifyAcross` in `lib/auth/two-step-client.ts`. Before, only the first device's code worked.
- **Admins keep at least one.** With two, an admin may remove one; the last says "Admins keep at least one." (`whoMayRemoveTwoStep` now takes `factorCount`).
- **No backup codes, said plainly.**
  - Turning it on says "Add a second device as your backup."
  - The row's add line says it too, or "Either device gives a code that works." once there are two.
  - The old "Backup codes aren't switched on for Setnayan yet. … message us" line is gone. The backup-codes line stays hidden when the project has none.
- `build-sessions/owner-signin-setup-2026-12-13.md` Part C is rewritten for a second device as the backup.
- 🔒 `lib/auth/a-second-device-is-the-backup.test.ts`. `lib/admin/admin-needs-a-strong-session.test.ts` now covers the count.

SPEC IMPACT: None. This applies the plan's account rule (several authenticators; § 4 step 2, "a second authenticator"); the controller asked for it.

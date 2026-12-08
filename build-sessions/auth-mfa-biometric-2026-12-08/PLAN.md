# Two-step sign-in and Face ID sign-in: plan (8 Dec 2026)

> **PLAN AND DRAWING ONLY.** No app code, no migration, no merge.
> **Owner, 8 Dec 2026: "Go with all your recommendations, Q1–Q8 approved."** § 9 now records the answers, and every
> "if Q… = yes" below is settled. M2 is dropped (Q1 = money settings only). **Controller, 8 Dec: no fifth RLS helper.** M1 checks the
> JWT claim inline in restrictive write policies (§ 7). **Owner, 8 Dec: drawing approved ("zpproved"), plus one rule:
> two-step sign-in and Face ID belong to the account, not the role** (§ 3.1, § 9). Builds start when the controller assigns them. Drawing: [`auth_mfa_biometric_2026-12-08.html`](auth_mfa_biometric_2026-12-08.html)
> (open it on a phone: Proposed · Now · Notes at the top, light and dark side by side).

Owner, 8 Dec, verbatim: *"Authenticator for accounts with Suppliers(their own shop) and Admin(Admin Accounts of
Setnayan). Face recognition, finger, for quick log in."*

## 0 · The answer in short

1. **Authenticator = Supabase's built-in two-step sign-in (TOTP).** It is generally available and free, and it is
   already switched on for our project. Hosts and guests are not affected.
2. **Admins must use it.** No opt-out. Every `/admin` page and every admin action asks for it.
3. **Suppliers (recommended):** optional for everyone, with a nudge. It is **required to change money settings**
   (where couples pay you), so a stolen password can't redirect a shop's money. **Approved (Q1).**
4. **Face ID / fingerprint = passkeys,** on the web and inside the iPhone app. The iPhone app already has what a
   passkey needs (`webcredentials:www.setnayan.com`, shipped in 1.0.1 build 11), **so this needs no new app
   version.** It does not touch 1.1 (build 12). If a device test fails, the small native fix rides **1.2**.
5. **A Face ID sign-in counts as the second step** for suppliers and admins (one prompt, no code). The authenticator
   stays required as the backup for admins. **Approved (Q4).**
6. **Lost phone:** backup codes first, then a Setnayan reset with an ID check and an audit row. Resetting an admin
   takes two admins.
7. **One migration (M1),** named in § 7, needing the owner's GO pinned to its blob. M2 is dropped (Q1).
8. **Five PRs for Opus builders,** in § 6. PR 1 ships alone and changes nothing for anyone who doesn't turn it on.

---

## 1 · What exists (RULE 0)

Found with greps on `origin/main` @ `6a7f96b947`, the specs corpus and open PRs.

| Piece | Where | State |
|---|---|---|
| Revoke every session of a person | `lib/force-logout.ts` (`revokeAllSessions` → RPC `admin_revoke_user_sessions`) | **exists**. Used by Admin › Accounts "Force sign-out" and by removing a supplier team member. Reused by the admin reset. |
| Admin gate | `lib/admin/require-admin.ts` (`requireAdmin`, `requireAdminAction`, cached `getAdminGate`, `isAdminProfile`) | **exists**. Pages and actions already call it. The aal check goes **inside** it, so no page changes. |
| Supplier console gate | `app/vendor-dashboard/layout.tsx`; roles `lib/vendor-role.ts` (`resolveVendorRole`, duties `shop_manager` · `branch_manager` · `account_manager` · `marketing` · `event_crew` · `helper`) | **exists** |
| Sign-in card | `app/login/_components/sign-in-card.tsx` (title "Sign in", Google · Apple · "Use email" fold, in-place mode via `signInInPlace`); `app/login/actions.ts` | **exists**. The code step and the Face ID button extend this card. |
| "Sign-in & security" group | `app/dashboard/(account)/profile/page.tsx` (`securityPane`: Email · Change password · Sign out other devices) | **exists**. Supplier Settings › Account opens this page (`settings-view.tsx`, row `settings-account`). The two new rows go here. |
| Admin person ⋯ sheet | `app/admin/accounts/_components/person-more.tsx` + `_surfaces/users-surface.tsx` (`ConfirmForm` Force sign-out); actions `app/admin/users/actions.ts` write `admin_audit_log` | **exists**. The reset row goes here. |
| Two-admin rule | `lib/two-admin-promise.ts` (`TWO_ADMIN_PROMISES`) | **exists**. New promise: "resetting an admin's two-step sign-in". |
| iPhone app passkey wiring | `apps/mobile/ios/App/App/App.entitlements` has `webcredentials:www.setnayan.com` (27 Nov, `a23da2817f`, in build 11 of 4 Dec); `public/.well-known/apple-app-site-association` lists `webcredentials` for `P95JPDWWB3.com.setnayan.app`, served 200 at www | **exists**, for saved passwords. The same two lines are what WKWebView passkeys need. |
| Desktop app | `src-tauri/shell/index.html` opens `https://setnayan.com` → 308 → www; OAuth via the system browser (`lib/desktop-oauth.ts`) | exists |
| supabase-js | `@supabase/supabase-js` 2.105.4 (`auth-js` 2.105.4): `auth.mfa.*` incl. factor type `webauthn`; passkeys behind `experimental: { passkey: true }`; **no wrapper for recovery codes** | exists |
| Any MFA, aal, passkey or WebAuthn code | — | **missing.** Zero hits in `apps/web` outside face-tagging. |
| Corpus | `DECISION_LOG.md`: no 2FA / MFA / passkey ruling. Drawings to extend: `prototypes/approved_2026-11-13/settings-shell-fable.html`, `prototypes/admin_accounts_insights_2026-11-14_fable.html` | No ruling to follow or overturn. |
| Work in flight | #8868 (1.1 plan) and its PRs 1–3; #8867 (simplification) | No overlap. This plan touches no file they touch (checked against #8868's PLAN.md file list). |

**Delta:** everything in § 3–§ 5 is new, but it hangs off five shipped pieces: the admin gate, the sign-in card, the
security group, the person ⋯ sheet and `revokeAllSessions`.

---

## 2 · What Supabase gives us today (checked 8 Dec 2026)

Sources: Supabase docs (MFA, TOTP, Passkeys, JWT claims), the `supabase/auth` server source and CHANGELOG
(v2.199.0, 25 Nov 2026), and the installed `auth-js` 2.105.4 types.

| Feature | Status | What it does for us |
|---|---|---|
| **TOTP authenticator** (`mfa.enroll({factorType:'totp'})` → `challenge` → `verify`) | **GA**, free, on by default | Enrol with a QR (an SVG) or a typed key. A verified code makes the session **`aal2`**. `mfa.getAuthenticatorAssuranceLevel()` returns `currentLevel` / `nextLevel`. The JWT carries `aal` and `amr`. |
| Side effect of verifying a new factor | documented | **Every other session of the person is signed out.** The enrol sheet says so. |
| Removing a verified factor | documented | Needs an `aal2` session (so changing it asks for a code). |
| Admin factor tools | GA (`auth.admin.mfa.listFactors`, `deleteFactor`) | The admin reset. |
| **MFA recovery codes** (`/factors/recovery-codes`: generate once, verify, regenerate) | **New**: server since Auth v2.197 (3 Sep) and v2.198 (13 Nov), in the server's `openapi.yaml`, **not yet in the Supabase guides, no supabase-js wrapper**. Needs an `aal2` session and one other verified factor. Verifying a code gives `aal2` (amr `mfa/recovery_code`). | Backup codes. **Treat as beta.** PR 1 checks the project setting first; if it's off, the backup-codes screen is not drawn and recovery is the reset only. |
| Phone (SMS) factor | GA | **Not used.** Locked decision: no SMS. |
| **Passkey sign-in** (`signInWithPasskey`, `registerPasskey`, `auth.passkey.*`, admin `auth.admin.passkey.*`) | **Experimental.** Opt-in client flag, *"the API may change without notice."* Config in Auth › Passkeys (RP ID, display name, ≤ 5 origins). | Face ID / fingerprint sign-in with no email or password. **The session is `aal1`** (amr `passkey`; the server's `IsAAL2Claim` does not count it). The server asks `userVerification: "preferred"`, not required. |
| **WebAuthn as an MFA factor** (`factorType:'webauthn'`, amr `mfa/webauthn` → `aal2`) | In the server and the JS types, **undocumented** | Not used now. It is the clean path once Supabase documents it (§ 5.4). |
| Passkey management when MFA is on | server rule (v2.190) | Adding or removing a passkey needs `aal2`. Settings will ask for a code first. |
| **The relying-party ID can't change** | documented | Changing it breaks every passkey. Picked once, in § 5.2. |

---

## 3 · Two-step sign-in (authenticator)

### 3.1 Who must use it

**Two-step sign-in and Face ID belong to the ACCOUNT, not the role.** One email is one account, and that account can
be a host, a supplier and a Setnayan admin at the same time. A person sets it up once, and it covers every role they
hold. The table below only says **when a role asks for it**:

- always, for admin pages and admin actions;
- for supplier money settings;
- never as a requirement for hosts.

Hosts, coordinators and photographers stay Optional. Guests stay Never. (Owner, 8 Dec: *"we should also allow users
for this. anyway, users have the same email address as suppliers and admin"*.)

| Who | Rule (approved) | Asked where |
|---|---|---|
| Setnayan admins (`isAdminProfile`: `is_internal` / `is_team_member` / admin `account_type`) | **Required.** No grace period, no opt-out. An admin without it is sent to set it up at the next admin page. | Every `/admin` page and every admin action. |
| Supplier: shop owner and Shop Manager (`resolveVendorRole` owner/admin rank, duty `shop_manager`) | **Optional, nudged.** **Required to change money settings** (Getting paid: the payment options couples pay into, `vendor_payment_methods`). Approved (Q1, Q2). | The four `/vendor-dashboard/payment-options` actions. Suppliers have no payout settings of their own: `vendor_payouts` is written only by the service-role client in `lib/payouts.ts` (admin dispatch, paid, hold), which PR 2's admin gate covers. |
| Supplier staff (other duties) | Optional. | — |
| Hosts, coordinators, photographers | **Optional**, offered on the same Account › Sign-in & security page every account sees. Never required. | — |
| Guests | Never. Guests never sign in. | — |

The code is asked **once per sign-in on a device**, not per visit. A Supabase session stays `aal2` for its life, so a
supplier on their own phone rarely sees it.

### 3.2 One reader for "is this session strong enough"

New `apps/web/lib/auth/assurance.ts`, the **only** place that reads the level:

- `readAssurance()` — `cache()`'d per request, like `getCurrentUser`. Returns
  `{ level: 'aal1'|'aal2', next: 'aal1'|'aal2', viaPasskey: boolean, factors: 'read' | 'failed' }`.
- `isStrongSession(a)` = `a.level === 'aal2' || a.viaPasskey` (a passkey counts: Q4 approved).
- **Fails closed** (Hard rule 4): if the factor list can't be read, an admin is **not** let through and sees
  "Couldn't check your sign-in. Try again", never the admin page and never "no factor".
- `requireStrongSession(next)` for pages (redirects to the code step, or to set-up when there is no factor) and
  `requireStrongSessionAction()` for actions (throws `NeedsSecondStep`, which the UI turns into the code sheet).

**Because it belongs to the account, the role decides only when it is asked.** The consequences, spelled out:

- **An admin who is also a host** gets the code step the moment they open `/admin`, not when they plan their own
  wedding. Their host pages never ask for it. A session that is already `aal2` (or a Face ID sign-in) passes both.
- **One session, one level.** A code entered for `/admin` also covers that person's supplier money settings on the
  same device, and the reverse. Nothing is asked twice.
- **Turning two-step off is blocked while the account holds an admin role** (admins are Required). The Remove
  button is replaced by *"Admins keep two-step sign-in on"* (§ 3.6). If someone removes the factor anyway through
  the API, the admin gate finds no factor and sends them to set-up at the next admin page, so the rule still holds.
- **Turning it off needs a strong session while the account holds a shop-owner or Shop Manager role.**
  `requireStrongSession` applies before the Remove step, and a Face ID sign-in counts (Q4). Supabase itself also
  needs `aal2` to remove a verified factor, so a Face ID session is asked for one code at that step.
- **Hosts, coordinators and photographers** can turn it off freely. Supabase still asks for the code first, as for
  every account.

### 3.3 Where it is enforced

| Surface | Where the check goes | Behaviour when the session is only `aal1` |
|---|---|---|
| Every `/admin` page | inside `getAdminGate` / `requireAdmin` (one edit, every page inherits) | No factor → `/login/code?setup=1&next=…`. Factor → `/login/code?next=…`. |
| Every admin action | inside `requireAdminAction` | Throws; the action's caller shows the code sheet. |
| Admin layout | already calls `requireAdmin` | — |
| Supplier money actions | `requireStrongSessionAction()` at the top of the payment-options actions | "Confirm it's you" sheet (code or Face ID), then the save runs. |
| Database (the backstop for a stolen password used straight against the API) | **Migration M1**: three restrictive write policies on `vendor_payment_methods`, the JWT claim checked inline (no helper) | An insert, update or delete needs `aal2` or a Face ID (passkey) sign-in. Reads are untouched (couples' pay screens and proposals read these rows). A person with no factor is refused too: Q1 means "set up two-step first". In the app they get the enrol sheet (P2) in place of the code sheet (P7). |
| Middleware | **one two-step gate** (`lib/auth/two-step-gate.ts`, built in #8896; controller-approved change, review of #8896) | Once an account has a verified authenticator, a session that has not entered the code (`aal1`, not a passkey) opens only `/login/code`, `/auth/*` (sign-out), `/help`, `/api/health` and files; everything else → `/login/code?next=…`, `/api/*` → 401. Every way in is covered (password, Google, Apple, magic link, email confirm, the phone app, sign-up). Reads the token the middleware verified (`getClaims()`), then a 10-minute HMAC seal ("no authenticator", bound to account + session, key `GUEST_SESSION_SECRET`, no fallback), then `getUser()`; fails closed. It holds people who TURNED IT ON; the rows above still add the requirement for admins and money settings (PR 2 / PR 3), where layouts stay unsafe as a boundary (see `require-admin.ts`). |

Admin writes run on the service-role client, so RLS can't hold the admin console. `requireAdmin` /
`requireAdminAction` is the boundary, as today.

### 3.4 Enrolment (drawing frames 2–3)

1. Profile › Sign-in & security › **Two-step sign-in · Off · Turn on** (a `DatesRow`-style row, like its neighbours).
2. A `Sheet` rises: **Add Setnayan to your authenticator.**
   - On a phone: **Open authenticator app** (`otpauth://` link: Google Authenticator, Microsoft Authenticator,
     1Password, or the iPhone's own Passwords app) and **Copy key** (the key in groups of 4). The QR sits below, for
     scanning from another device.
   - On a computer: the QR leads; the key is under it.
   - Friendly name: `Setnayan` + the person's email. Issuer: `Setnayan`.
3. **Enter the 6-digit code** (`inputmode="numeric"`, `autocomplete="one-time-code"`, sends itself at the 6th digit).
   One line above the button: *"Your other devices will sign out."*
4. Done → **Save your backup codes** (if recovery codes are on): 10 codes, **Copy** and **Download**, then
   **I saved them**. Shown once.
5. Toast: *"Two-step sign-in is on."* The row now reads **On · Authenticator · since 8 Dec**.

Everything runs on the browser Supabase client. **No new server action** (the 1,251 budget is untouched).

### 3.5 The sign-in code step (frame 4)

- After any first step (password, Google, Apple, the iPhone app's native Google/Apple, the desktop loopback),
  `readAssurance()` says `aal1 → aal2` → the sign-in card turns into **Enter your code** in place (the in-place card),
  or `/login/code?next=` when arriving by redirect. A new route, registered in Ugat, doorway from the login actions.
- 6 boxes. Errors in words: *"That code didn't work. Codes change every 30 seconds. Try the newest one."*
  Five wrong tries → *"Too many tries. Wait a minute, then try again."* (Supabase rate-limits verify.)
- Under the boxes: **Use Face ID instead** (only when this device has a passkey) ·
  **Use a backup code** · **Lost your phone?**
- `next` keeps the deep link (`safeNext`), so a supplier opening a booking link lands on the booking.

### 3.6 Turning it off or changing it

The row opens the factor list (name, added date) with **Remove** (asks for a code: Supabase needs `aal2`) and
**New backup codes**. **Admins can't remove their last factor** (the row says *"Admins keep two-step sign-in on"*).
The account's roles decide this, not the page it is opened from (§ 3.2): the same rule applies on a host's
Profile if the account is also an admin. Shop owners and Shop Managers need a strong session to remove it.

---

## 4 · Losing the phone (frame 5)

In order:

1. **A backup code** (if recovery codes are on). One use each. After using one: *"You have 9 backup codes left."*
2. **A second way in they set up earlier:** a second authenticator (1Password, a tablet) or Face ID (a passkey) on
   another device.
3. **Ask Setnayan.** **Lost your phone?** → a sheet: *"Message us from your account email. We check it's you, then
   reset it. You'll set it up again."* Button **Message Setnayan** opens the existing Talk to Setnayan
   (`/help?for=shop#contact`) with the topic pre-picked. Nothing new to build for the asking.

### 4.1 How an admin resets someone (frame 8)

- Admin › Accounts › the person › ⋯ (the existing `PersonMore` sheet) gets a section **Two-step sign-in**:
  *"On · Authenticator added 3 Dec · 1 passkey"*, and a danger row **Reset two-step sign-in**.
- `ConfirmForm` with a typed reason (*"Lost phone, checked ID on 8 Dec"*). The action:
  1. `requireAdminAction()` (itself `aal2`),
  2. refuses the admin's **own** account,
  3. a target who is an admin → **two admins** (a pending request the second admin approves; new
     `TWO_ADMIN_PROMISES` row),
  4. `auth.admin.mfa.deleteFactor` for each factor + recovery codes, `auth.admin.passkey.deletePasskey` for each
     passkey,
  5. `revokeAllSessions(userId)` (`lib/force-logout.ts`),
  6. one `admin_audit_log` row (`action: 'mfa_reset'`, reason, factor count),
  7. email to the person: *"Your two-step sign-in was reset by Setnayan. If this wasn't you, reply to this email."*
- **The ID check** (Q6): the message comes from the account email, and for a supplier the name matches the ID on
  file from verification. The admin types what they checked into the reason.
- **Break glass for the owner:** the Supabase dashboard can delete any factor. Written in `docs/HISTORY.md` when
  PR 2 lands, not in the UI.

---

## 5 · Face ID / fingerprint sign-in (passkeys)

### 5.1 The choice for the iPhone app

| | **A · Passkeys in the web view (recommended)** | B · Native biometric plugin + a Keychain session |
|---|---|---|
| How | The same web code as the browser: `navigator.credentials` inside WKWebView. Apple allows it when the app lists the relying party under `webcredentials`, **which build 11 already does.** | A Swift plugin keeps a refresh token in the Keychain behind Face ID and hands it to the web page. |
| App version | **None** if the device test passes (iOS 16+). If not, a one-line native fix rides **1.2**. | A native build, so **1.2** at the earliest. |
| Works on | iPhone app, Safari, Chrome, Android, PWA, Windows Hello in the desktop app | iPhone app only |
| Security | Phishing-resistant. Nothing secret reaches JavaScript. | A refresh token crosses the JS bridge: any script on setnayan.com could ask for it. **A step backwards.** |
| Supabase | Passkeys: experimental | Not involved |

**Recommendation: A.** B is rejected: it is iPhone-only, needs a build, and hands a long-lived token to JavaScript.

### 5.2 The relying-party ID: `www.setnayan.com`

- Every page we serve is on www: the apex 308s to www, the iPhone app loads www, the desktop app ends on www.
- The shipped app and the AASA file already name `www.setnayan.com`. The apex can't serve the AASA file (it 308s,
  and Apple does not follow redirects), so an apex RP ID would need a Vercel domain change **and** a new app build.
- Cost: if Setnayan ever leaves www, passkeys must be added again. Passwords and the authenticator still work, so
  nobody is locked out. **The controller decides this, not the owner.** It is set once in the Supabase dashboard.
- Supabase › Auth › Passkeys: display name `Setnayan`, RP ID `www.setnayan.com`, origin `https://www.setnayan.com`
  (+ `http://localhost:3000` on the dev project only). A one-time dashboard step by the owner or controller.

### 5.3 The screens (frames 6–7)

- **Sign-in card:** **Sign in with Face ID** on top (the word follows the device: Face ID · Touch ID · fingerprint ·
  Windows Hello; "Face ID or fingerprint" when unknown), above Google · Apple · Use email. The email box also gets
  passkey autofill (`autocomplete="username webauthn"`, conditional UI).
- **Shown only when it can work:** `PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable()` is true and
  the passkey switch is on. The Mac desktop app hides it (its web view has no `webcredentials` entitlement); the
  code and the password still work there. Never a button with nothing behind it.
- **After a password sign-in on a device that can:** a small sheet, once per device: *"Sign in faster next time?
  Use Face ID on this phone."* **Turn on Face ID** · Not now. Not now is remembered on the device.
- **Profile › Sign-in & security › Quick sign-in:** *"Face ID · this iPhone · last used today"*, one row per passkey
  (the name comes from Supabase's AAGUID lookup: iCloud Keychain, Google Password Manager, 1Password). Swipe left to
  remove (Undo toast). **Add this device**.
- Registration is ours (the two-step `auth.passkey.startRegistration` / `verifyRegistration` API), so we ask the
  browser for `userVerification: "required"` and a platform authenticator. Face ID or the fingerprint is always
  checked on our own buttons.

### 5.4 Does a Face ID sign-in count as the second step?

**Yes, for suppliers and admins.** Approved by the owner (Q4), 8 Dec.

- **Why:** a passkey on the phone is something you have (the phone) plus something you are (the face). It can't be
  phished, which the 6-digit code can.
- **How:** `isStrongSession` accepts `amr` method `passkey`. M1's inline check accepts it too (`amr` contains `{"method":"passkey"}`). A plain `aal = 'aal2'` check would lock a Face ID supplier out of their own payment options, against Q4.
- **Limits, said plainly:**
  - Supabase marks the session `aal1`. So Supabase's own `aal2`-only steps still ask for the code: removing a
    factor, new backup codes, adding a passkey.
  - The server only *prefers* the face/fingerprint check; we *require* it on our own buttons.
- **Admins keep the authenticator** as the backup even when they use Face ID daily.
- **When Supabase documents WebAuthn as an MFA factor,** switch admins to it (Face ID then gives a true `aal2`) and
  drop the `amr` exception. A follow-up, not this plan.


### 5.5 Experimental API safety

- One module, `apps/web/lib/auth/passkey.ts`, is the only file that sets `experimental: { passkey: true }` or calls
  `auth.passkey.*`. A guard test holds that.
- `@supabase/supabase-js` pinned to an exact version in PR 4 (today `^2.45.4` resolves to 2.105.4).
- Switch `NEXT_PUBLIC_PASSKEYS_ENABLED` read through `lib/env-flag.ts`, off by default. Off → no Face ID button, no
  row, no prompt. Password, Google and Apple always stay.

---

## 6 · PR split for Opus builders

Order: PR 1 first. Then PR 2 and PR 3 can run **in parallel** (no shared files). PR 4 follows PR 1. PR 5 only if
needed.

| PR | Scope | Files (from `apps/web/`) | Migration | Depends |
|---|---|---|---|---|
| **1 · Two-step sign-in, opt-in** | `lib/auth/assurance.ts` (`readAssurance`, `isStrongSession`, `requireStrongSession*`); the Two-step sign-in row + enrol `Sheet` + backup codes on Profile; the code step in the sign-in card and `/login/code` (route builder in `lib/routes.ts`, Ugat door); Remove / New backup codes. **Enforces nothing yet.** | `app/dashboard/(account)/profile/page.tsx` (security pane only), new `profile/_components/two-step-*.tsx`, `app/login/_components/sign-in-card.tsx`, new `app/login/code/page.tsx`, `lib/auth/assurance.ts`, `lib/auth/recovery-codes.ts` (REST, since supabase-js has no wrapper), `lib/routes.ts` | none | — |
| **2 · Admins: required + reset** | `aal` inside `getAdminGate` / `requireAdmin` / `requireAdminAction`; admins can't remove their last factor; the person ⋯ section and Reset (two admins for an admin target); audit row; the email. | `lib/admin/require-admin.ts`, `app/admin/users/actions.ts`, `app/admin/accounts/_surfaces/users-surface.tsx`, `lib/two-admin-promise.ts`, email template | none | PR 1 |
| **3 · Suppliers: money needs two steps** | `requireStrongSessionAction()` at the top of the four payment-options actions (`addPaymentMethod`, `deletePaymentMethod`, `setPrimaryPaymentMethod`, `togglePaymentMethodShown`); the "Confirm it's you" sheet; the nudge row on Settings and Today (dismissible); M1. | `app/vendor-dashboard/payment-options/actions.ts`, `app/vendor-dashboard/settings/settings-view.tsx` (nudge), `supabase/migrations/<M1>`, `tests/db/…`, `ugat-concept.baseline.txt` line | **M1** | PR 1 |
| **4 · Face ID sign-in (passkeys)** | `lib/auth/passkey.ts`; Face ID button + autofill on the sign-in card; the "Sign in faster" sheet; Quick sign-in row; `isStrongSession` accepts passkey (Q4); exact supabase-js pin; env switch. Device test on build 11 (iOS 16+) and Android Chrome, recorded in the PR. | `lib/auth/passkey.ts`, `lib/auth/assurance.ts` (one line), `app/login/_components/sign-in-card.tsx`, profile security pane, `package.json` | none | PR 1; dashboard config (§ 5.2) |
| 5 · *(only if the device test fails)* | The native fix in `apps/mobile` | `apps/mobile/ios/…` | none | rides **app 1.2**, never 1.1 |

Each PR: the house preflight (`pnpm preflight` from `apps/web`), 375 px light + dark + desktop shots beside the
drawing frames, every way in walked, a `changelog.d/<branch>.md` fragment with `SPEC IMPACT:`.

---

## 7 · Migrations (each needs the owner's GO pinned to its blob)

Allocate prefixes with `pnpm migration:new`. Never applied by hand.

| Name (slug for `pnpm migration:new`) | What it does | Both ends | PR |
|---|---|---|---|
| **M1 · `mfa_strong_session_guards_supplier_money`** | **No helper function** (controller, 8 Dec: the RLS canon is 8 patterns + 4 helpers). Adds three `AS RESTRICTIVE` policies on `public.vendor_payment_methods`, one per write command, each with the same inline predicate: `(select auth.jwt() ->> 'aal') = 'aal2' OR coalesce((select auth.jwt() -> 'amr'), '[]'::jsonb) @> '[{"method":"passkey"}]'::jsonb`. They are `vendor_payment_methods_insert_needs_two_step` (`FOR INSERT … WITH CHECK`), `vendor_payment_methods_update_needs_two_step` (`FOR UPDATE … USING … WITH CHECK`) and `vendor_payment_methods_delete_needs_two_step` (`FOR DELETE … USING`), all `TO authenticated`. **Touched: nothing else.** The two existing permissive `FOR ALL` policies, `vendor_payment_methods_owner` and `vendor_payment_methods_team_admin`, stay as they are (a restrictive policy is ANDed with them), so SELECT is unchanged. The moderation trigger `vendor_payment_methods_pin_moderation` and the column grants stay as they are. **`vendor_payouts` is not touched:** `authenticated` has only SELECT policies there (`vendor_payouts_self_read`, `vendor_payouts_team_admin`), and every write is service-role. Precedent for the shape: `events_anon_cannot_publish` (a restrictive `FOR INSERT` policy with an inline `auth.jwt()` claim). | Reader: RLS itself, plus `isStrongSession` in the four actions (same rule in both places). Writer of the claim: Supabase Auth. A `ugat-concept.baseline.txt` line ("policies only, no table"). PGlite test, per command: `aal1` → refused; `aal1` with no factor → refused; `aal2` → allowed; `aal1` + `amr` passkey → allowed; SELECT at `aal1` → still allowed; service role → unaffected (so the auto-approve flip after an insert still lands). | 3 |
| ~~M2 · `platform_settings_supplier_two_step_required_from`~~ **Dropped: Q1 = money settings only.** Kept here in case the owner later asks for every shop. | `platform_settings.supplier_two_step_required_from timestamptz null`. Null = not required. A date = the nudge says "by <date>", and after it the console asks for set-up. | Writer: Admin › Settings (one date row). Reader: the supplier gate. | 3 |

**Controller ruling, 8 Dec: no fifth helper.** The first draft had a `public.session_is_strong()` helper; it is gone.
The check is written inline in the three policies and repeated in the server actions. One thing the inline check
can't do: the helper let a person with no factor through, and the inline check refuses them. That is what Q1 says
("required to change money settings"), so a supplier sets up two-step before their first payment option. In the
app, a supplier with no factor who presses Save on Getting paid gets the enrol sheet (drawing P2) where P7 shows the
code sheet. **That case is not drawn as its own frame;** it reuses P2 as drawn.

**Owner, 9 Dec: "B".** The draft migration in #8900 had gone further: a `public.two_step_satisfied()` helper plus a
restrictive `two_step_required` policy on every public table and `storage.objects`. The owner was asked to pick
A (that, as an exception to the RLS canon) or B (M1 as written above) and chose **B**. M1 stays as written: supplier
payment settings only, checked inline, no helper. #8900, #8912 and #8896 are reworked to match.

---

## 8 · Guards (each fails the build when the rule breaks)

| Guard | Holds |
|---|---|
| `lib/auth/the-level-has-one-reader.test.ts` | Only `lib/auth/assurance.ts` calls `getAuthenticatorAssuranceLevel` or reads `aal` / `amr`. |
| `lib/admin/admin-needs-a-strong-session.test.ts` | `getAdminGate` reads `readAssurance`; `requireAdmin` sends `aal1` to the code step; `requireAdminAction` throws. A failed factor read is not a pass. |
| `app/vendor-dashboard/payment-options/money-needs-two-steps.test.ts` | Every exported action in `app/vendor-dashboard/payment-options/actions.ts` calls `requireStrongSessionAction` first. |
| `tests/db/supplier-payment-options-need-two-step.db.test.ts` | M1's cases, for insert, update and delete, plus SELECT unchanged. |
| `lib/auth/passkey-experiment-lives-in-one-file.test.ts` | `experimental: { passkey` and `auth.passkey.` appear only in `lib/auth/passkey.ts`. |
| `app/login/the-code-step-is-honest.test.ts` | A wrong code, a rate limit and a failed read each show their own words; none shows success. |
| `lib/two-admin-promise.ts` new row + `the-two-admin-promise-is-tracked.test.ts` | Resetting an admin's two-step sign-in takes two admins. |
| *(review, no new guard)* | No phone factor and no SMS copy (locked decision). The ship controller checks it. |
| Ugat `pnpm ugat:screens:check` | `/login/code` has a door (from the login actions) and is registered. |

---

## 9 · Owner questions: all approved as recommended (owner, 8 Dec 2026)

| # | Question | Answer (the recommendation, approved) |
|---|---|---|
| **Q1** | Suppliers: required for every shop, required only to change money settings, or optional? | **Required only to change money settings** (where couples pay you, payouts), optional otherwise with a nudge. It blocks the real attack (a stolen password redirecting payouts) and adds no step to a supplier's normal day. |
| **Q2** | Which supplier people? | **The shop owner and Shop Managers** (the people who can touch money). Branch Manager, Account Manager, Marketing, Event crew and Helper: optional. |
| **Q3** | Admins: required with no opt-out, starting the day PR 2 ships? | **Yes.** You set yours up first (before PR 2 merges) and keep the backup codes. |
| **Q4** | Does a Face ID / fingerprint sign-in count as the second step? | **Yes, for suppliers and admins.** It can't be phished. Admins still keep the authenticator as the backup. |
| **Q5** | Face ID sign-in for whom? | **Every account that signs in** (hosts, suppliers, coordinators, admins). It's free and it's what most people mean by "quick log in". Guests never sign in. |
| **Q6** | A lost phone: how does Setnayan check it's really them before a reset? | **A message from the account email, and for a supplier a name that matches the verification ID on file.** The admin writes what was checked in the reason. An admin's reset takes two admins. |
| **Q7** | Ship Face ID sign-in while Supabase still calls passkeys "experimental"? | **Yes, behind a switch.** Password, Google and Apple always stay, so a Supabase change can't lock anyone out. |
| **Q8** | The iPhone app: try Face ID in the app as it is today (no new build), and only if that fails add a fix to 1.2? | **Yes.** 1.1 (build 12) is untouched either way. |

**Drawing approved.** Owner, 8 Dec 2026, verbatim: *"zpproved"*. Then: *"we should also allow users for this. anyway,
users have the same email address as suppliers and admin"*. Recorded as the account rule in § 3.1: two-step sign-in
and Face ID belong to the account, not the role. Hosts, coordinators and photographers are Optional and are offered
it on the same Sign-in & security page; it is never required for them. Consequences are in § 3.2 and § 3.6.

---

## 10 · Not verified (said plainly)

- **Recovery codes on our hosted project:** the server has them, but whether the switch is on for our project was not
  checked (it needs dashboard access; prod is SELECT-only for sessions). PR 1 checks it first.
- **Passkeys inside the shipped iPhone app** (build 11, WKWebView, iOS 16+): Apple's forums say the `webcredentials`
  entry is enough, but nobody has tried it on a device. iOS 15 phones (the app's minimum) will not show the button.
- **`otpauth://` from inside the iPhone app:** whether the Capacitor shell hands the link to iOS (Passwords or an
  authenticator app) was not tested. **Copy key** is the fallback and is always drawn.
- **Windows Hello in the Tauri desktop app** (WebView2): expected to work, not tried.
- The dark frames of the drawing use the shipped dark tokens. They were not checked against a running page.

SPEC IMPACT: The owner approved Q1–Q8 (8 Dec). One DECISION_LOG row in the specs corpus records them (who must use
two-step sign-in, Face ID counts, the RP ID, recovery). A `HOUSE_TEMPLATES.md` row for the code step lands with PR 1.

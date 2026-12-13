# Owner setup: two-step sign-in and Face ID sign-in (13 Dec 2026)

> For the owner. Plain steps, in order. Plan: `build-sessions/auth-mfa-biometric-2026-12-08/PLAN.md` (branch
> `plan/auth-mfa-biometric-2026-12-08`). Shipped: #8896 (two-step sign-in), #8900 (M1), #8931 (supplier money),
> #9012 (admins must use it), #9020 (admin reset). Face ID: #8941 (not merged yet).
>
> Only you can do Parts B and D: they are in the Vercel and Supabase dashboards, which sessions cannot open.
> Dashboard menu names move now and then. If a name below doesn't match, look for the nearest one; **the values
> are what matter.**

## Before you start: why this is urgent

M1 (#8900) is already live in the database: **a supplier can't change where couples pay them** (Getting paid / How
clients pay you) until two-step sign-in is switched ON and that supplier sets it up. While the switch is OFF, nobody
can set it up, so every such change is refused ("Changing where clients pay you needs two-step sign-in"). Part B fixes
that for everyone.

You need: your phone with an authenticator app (the iPhone's own **Passwords** app, Google Authenticator, Microsoft
Authenticator or 1Password), and a computer.

---

## Part A: check the deploy is live (1 minute)

1. Open <https://setnayan.com/api/health>.
2. It shows the commit being served. It must be the merge of **#9020** or newer (commit `4ea274976` on `main`, or any
   later commit). If it is older, wait for the next deploy (every 2 hours) or ask the controller to dispatch one.

## Part B: turn the two-step switch ON (you, in Vercel: 3 minutes)

The switch is a server setting, **`TWO_STEP_SIGN_IN_ENABLED`**. It is off by default. Only you can change it.

1. Open <https://vercel.com>, sign in, open the **Setnayan** web project.
2. **Settings** → **Environment Variables**.
3. **Add New**:
   - Key: `TWO_STEP_SIGN_IN_ENABLED`
   - Value: `true`
   - Environments: **Production** only (leave Preview and Development off).
4. **Save**.
5. A setting takes effect on the **next deploy**. Go to **Deployments**, open the latest Production deployment, ⋯ →
   **Redeploy** (or ask the controller to dispatch `deploy-prod.yml`).
6. When it finishes, check Part A again.

**What changes the moment it is on:**
- Every account can now set up two-step sign-in on its Profile (hosts, suppliers, admins). Nobody is forced to,
  except admins.
- **Admins are required.** Any admin page asks for the code, or sends an admin without an authenticator to set one
  up. That includes you, so do Part C straight away. You are **not** locked out: the set-up page opens your Profile.
- A supplier who changes where couples pay them is asked to set it up first, then it saves.

## Part C: set up YOUR authenticator, then a second device as your backup (5 minutes)

> **Updated 13 Dec, after the owner's set-up:** our Supabase project gives **no backup codes**, so a **second device
> is your backup**. Profile can now add a second (or third) authenticator, each with its own name.

Do this on your computer, with your phone and a second device (an iPad, or 1Password on a laptop) next to you.

1. Sign in at <https://www.setnayan.com/login> as usual.
2. Open <https://www.setnayan.com/dashboard/profile?tab=security> (Profile → **Sign-in & security**).
   - If you opened an admin page first, you'll see **Turn on two-step sign-in** → **Set it up**, which brings you here.
3. Find the row **Two-step sign-in · Off · a 6-digit code from an authenticator app** and press **Turn on**.
   (Already on? Skip to step 7.)
4. **Name this device**: type the device the codes will live on (for example `iPhone`) and press **Continue**.
5. The sheet shows **Add Setnayan to your authenticator**.
   - **On that device's authenticator:** add a new code and scan the QR on the computer screen.
     (On the iPhone: Camera, or Settings → Passwords → the account → **Set Up Verification Code**.)
   - No camera? Under **Or type this key**, press **Copy** and paste the key into the app instead.
6. Type the **6-digit code** the app shows. It sends itself at the 6th digit. Your other devices are signed out
   (normal: sign in again there, with the code). A message says **Two-step sign-in is on.**, then
   **Add a second device as your backup.**
7. **Your backup, now:** under your first device, press **Add another authenticator**.
   - If Setnayan asks **Enter your code** first, type a code from the device you just added.
   - **Name this device**: for example `iPad` (each name must be different) → **Continue**.
   - Scan the new QR with the SECOND device's authenticator, type its 6-digit code, press **Add it**.
   - A message says **Added. A code from either device works.**
8. The row now reads **On · since 13 Dec**, with one line per device (**iPhone**, **iPad**, each "added 13 Dec") and
   **Remove** on each. As an admin you can remove one while another remains; the last one says
   *"Admins keep at least one."*
9. Open <https://www.setnayan.com/admin>. It opens with no extra step (this session already has the code).

**When you sign in later,** the code from **either** device works.

**Lost one device?** Sign in with a code from the other, then remove the lost one in Profile → **Sign-in & security**,
and add its replacement with **Add another authenticator**.

**Your account is internal, so the Admin › Accounts reset row is not shown for it.** If you ever lose EVERY device:
Supabase dashboard → **Authentication** → **Users** → your user → **Multi-Factor Authentication / Factors** → delete the
factors. Then sign in and set it up again. This is the break-glass; it is not in the app on purpose.

**Other admins:** each one opens `/admin` after Part B and is walked to set-up the same way (steps 3–8). Ask each to
add a second device too.

## Part D: switch Face ID sign-in on (only after #8941 is merged and live)

Face ID / fingerprint sign-in (passkeys) is in #8941. Do D1 first, then D2. **Do not do D2 before D1.**

### D1 · Supabase: passkey settings (you, once: 3 minutes)

1. Open <https://supabase.com/dashboard>, open the Setnayan project (Singapore).
2. **Authentication** → **Passkeys** (it may sit under **Sign In / Providers**, or the **Configuration** group).
3. Turn passkeys **on** and fill in exactly:

   | Setting | Value |
   |---|---|
   | Display name (relying-party name) | `Setnayan` |
   | Relying-party ID (RP ID) | `www.setnayan.com` |
   | Allowed origins | `https://www.setnayan.com` |

   - **The RP ID can never change afterwards.** Changing it later breaks every passkey people made (they would add
     them again; passwords and codes still work). `www.setnayan.com` is right because every page is served on www:
     the apex redirects to www, the iPhone app and the desktop app load www, and the shipped iPhone app already lists
     `webcredentials:www.setnayan.com`.
   - Do **not** use `setnayan.com` (no www) as the RP ID, and do not add `setnayan.ph` (we don't own it).
   - Do **not** add `http://localhost:3000` here. It belongs on a dev project only.
4. **Save**.

### D2 · Vercel: the Face ID switch (you: 3 minutes)

1. Vercel → Setnayan project → **Settings** → **Environment Variables** → **Add New**:
   - Key: `NEXT_PUBLIC_PASSKEYS_ENABLED`
   - Value: `true`
   - Environments: **Production** only.
2. **Save**, then **Redeploy** the latest Production deployment. (This one is built into the page, so it only shows
   after a new build.)
3. Check: on your iPhone (iOS 16 or newer) open <https://www.setnayan.com/login>. **Sign in with Face ID** shows above
   Google · Apple. Sign in with your password once, then Profile → **Sign-in & security** → **Quick sign-in** →
   **Turn on Face ID**. Supabase asks for your authenticator code first (normal). Sign out and try **Sign in with Face
   ID**.
4. Please also try the Setnayan iPhone app (build 11) and tell the controller whether Face ID worked there. If it
   doesn't, the small fix rides app 1.2 (plan Q8). Passwords, Google and Apple keep working either way.

**To switch Face ID off again:** set `NEXT_PUBLIC_PASSKEYS_ENABLED` to `false` (or delete it) and redeploy. Nobody is
locked out: password, Google and Apple sign-in are never behind this switch.

---

## Part E: when "Continue with Apple" fails on the web (you, in Apple Developer and Supabase: 10 minutes)

> Added 13 Dec, after the owner's test: Apple came back to /login on a Mac and in the app. The app's part is fixed in
> code (#9054). On the web, our code treats Apple exactly like Google, so a web-only Apple failure is set-up. After
> #9054 the sign-in card says **"Apple sign-in didn't go through…"** with a **Details** code; send the controller that code.

**The usual cause: Apple's client secret ran out.** Supabase signs in with Apple on the web using a "secret key" that
is really a short token Apple lets live **at most 6 months**. When it runs out, web Apple sign-in fails and the iPhone
app's own Apple sheet keeps working.

1. **Apple Developer** (<https://developer.apple.com/account>) → **Certificates, IDs & Profiles** → **Keys**. Find the
   key with **Sign in with Apple** enabled. Note its **Key ID**. You need its `.p8` file: it can be downloaded only
   once, so use the saved copy; if it is lost, make a new key (**+**, tick Sign in with Apple, Configure → the app's
   Primary App ID) and download the new `.p8`.
2. Note your **Team ID** (top right of the Apple Developer page) and the **Services ID** used for web sign-in
   (**Identifiers** → filter **Services IDs**; it looks like `com.setnayan.…`, not the app's `com.setnayan.app`).
3. On your computer, in this repo, run (it reads the key locally and sends nothing anywhere):

   ```
   node scripts/apple-client-secret.mjs --p8 ~/Downloads/AuthKey_XXXXXXXXXX.p8 --team-id XXXXXXXXXX --key-id XXXXXXXXXX --client-id <the Services ID>
   ```

   It prints the new secret and the date it runs out (180 days from today).
4. **Supabase** (<https://supabase.com/dashboard>) → the Setnayan project → **Authentication** → **Sign In / Providers**
   → **Apple**:
   - **Secret Key (for OAuth):** paste the new secret.
   - **Client IDs:** must list BOTH the Services ID (web) and `com.setnayan.app` (the iPhone app's sheet), comma-separated.
   - **Save**.
5. Put a reminder in your calendar **a week before** the date the script printed. Repeat steps 3–4 then.
   The date is also kept in the repo, in `apps/web/lib/ops-dates.ts` (today's secret: **2027-06-11**). CI turns red
   from 14 days before it, with these steps in the message. After renewing, the controller sets the new date there.
6. While you are in Apple Developer, check the Services ID → **Sign in with Apple** → **Configure**: the domain
   `njrupjnvkjkitfctetvi.supabase.co` and the Return URL `https://njrupjnvkjkitfctetvi.supabase.co/auth/v1/callback`.
7. And in Supabase → **Authentication** → **URL Configuration** → **Redirect URLs**: `https://www.setnayan.com/auth/callback**`
   is listed.
8. Try **Continue with Apple** on a computer. If it still fails, send the controller the **Details** code it shows.

## Who does what, in one table

| Step | Who | Where |
|---|---|---|
| A · check the deploy | anyone | `https://setnayan.com/api/health` |
| B · `TWO_STEP_SIGN_IN_ENABLED=true` + redeploy | **owner** | Vercel → Settings → Environment Variables |
| C · your authenticator + a second device as backup | **owner** (then each admin) | `https://www.setnayan.com/dashboard/profile?tab=security` |
| D1 · passkey settings (RP ID `www.setnayan.com`) | **owner** | Supabase → Authentication → Passkeys |
| D2 · `NEXT_PUBLIC_PASSKEYS_ENABLED=true` + redeploy | **owner**, after #8941 is live | Vercel → Settings → Environment Variables |

## Not checked (said plainly)

- Backup codes: confirmed OFF on our Supabase project (owner's set-up, 13 Dec); a second device is the backup.
- The exact menu names in today's Vercel and Supabase dashboards (the values above are exact).
- Face ID inside the iPhone app (build 11) has not been tried on a device yet.

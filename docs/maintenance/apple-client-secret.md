# Sign in with Apple: the client secret

Shown on Admin › Maintenance, row "Sign in with Apple · client secret". Renewed by itself every month.

## What it is and why it matters

When someone presses **Continue with Apple** on setnayan.com, Supabase (our sign-in service) has to prove to Apple
that it is really Setnayan asking. It does that with a **client secret**: a short code made from our Sign in with
Apple key (a `.p8` file). Apple lets one client secret live **at most 180 days** (about 6 months), and Supabase never
warns when it runs out.

So a GitHub job, **Apple sign-in secret · renew** (`.github/workflows/apple-secret-renew.yml`), makes a fresh one on
the 9th of every month and puts it into Supabase for you. It changes only the secret, then checks that Apple sign-in
is still on with the same client IDs. After every run it writes the result on Admin › Maintenance: a good run resets
the row's clock (green), a failed run turns the row red and links to the failed run. A failed run also opens a GitHub
issue titled "STATUS: Apple sign-in secret renewal failed".

The facts right now:

- Team ID **P95JPDWWB3** · Services ID (web sign-in) **com.setnayan.web** · App ID **P95JPDWWB3.com.setnayan.app**.
- Current key: **327N5SP3F7**. Key **ZC2GJ3YF6V** is revoked. Key **63JCNVJ73R** is to be revoked once the current
  deploy is confirmed live.
- The secret made on 13 Dec 2026 runs out on **2027-06-11**. The monthly job replaces it long before that.
- First run after this page shipped: the controller runs the job once by hand (part A) so the row has its first record.

What the job reads, in GitHub › Settings › Secrets and variables › Actions:

- Secret `APPLE_SIGNIN_PRIVATE_KEY`: the whole `.p8` text.
- Secret `SUPABASE_ACCESS_TOKEN` and variable `SUPABASE_PROJECT_REF`: the deploy already has both.
- Variables `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_SERVICES_ID`: optional; they default to the facts above.

## What breaks if it's missed

- On the website, **Continue with Apple** fails for everyone. It happened once, on 13 Dec 2026.
- The iPhone app's own Apple sheet keeps working (it does not use this secret).
- Nobody loses an account. They can still sign in with email or Google.

## Steps

**A. The usual case: nothing to do.** While the monthly job is green, the row stays green. To renew right now:

1. On Admin › Maintenance open **Sign in with Apple · client secret** and press **Run it in GitHub Actions**
   (or go to GitHub › setnayan-platform › **Actions** › **Apple sign-in secret · renew**).
2. Press **Run workflow** (top right of the run list), keep the branch **main**, press the green **Run workflow**.
3. Wait about a minute for a green tick. The Maintenance row turns green by itself; refresh the page.

**B. Manual fallback (the job keeps failing).** You need the `.p8` file from your password manager and a computer with
Node.js and this repository.

1. Save the `.p8` file somewhere you can find it, for example `~/Downloads/AuthKey_327N5SP3F7.p8`.
2. Open Terminal in the repository folder and run the command in **Commands** below. It prints a long code and the
   date it runs out. Copy the long code.
3. Open **Supabase › Authentication › Sign In / Providers › Apple**.
4. Paste the code into **Secret Key (for OAuth)** and press **Save**. Change nothing else on that page.
5. On Admin › Maintenance open the row and press **Mark done**.
6. Delete the `.p8` copy from Downloads (the password manager keeps the original).

**C. The key is lost or leaked.** Apple allows only **2** Sign in with Apple keys at once.

1. Open **Apple Developer › Certificates, Identifiers & Profiles › Keys**.
2. If there are already two Sign in with Apple keys, open the one that is **not** in use (or the leaked one) and press
   **Revoke**.
3. Press **+** (next to Keys). Name it "Setnayan Sign in with Apple", tick **Sign in with Apple**, press **Configure**,
   choose the App ID **P95JPDWWB3.com.setnayan.app**, press **Save**, then **Continue** and **Register**.
4. Press **Download**. Apple lets you download it **once**. Note the new **Key ID** (10 characters, also in the file
   name `AuthKey_<KEY ID>.p8`).
5. Save the `.p8` file and its Key ID in the password manager straight away.
6. GitHub › setnayan-platform › **Settings › Secrets and variables › Actions**:
   - **Secrets** tab › `APPLE_SIGNIN_PRIVATE_KEY` › **Update** › paste the whole `.p8` text, from
     `-----BEGIN PRIVATE KEY-----` to `-----END PRIVATE KEY-----`.
   - **Variables** tab › `APPLE_KEY_ID` › set it to the new Key ID (add it if it is not there).
7. Vercel › setnayan-platform-web › **Settings › Environment Variables**: set `APPLE_SIGNIN_KEY_ID` to the new Key ID and
   `APPLE_SIGNIN_PRIVATE_KEY` to the `.p8` text, each for **Production**, each with **Sensitive** switched on.
8. Redeploy: Admin › Maintenance › **Redeploy production** (or Vercel › Deployments › the latest › **Redeploy**).
9. Run the job by hand (part A). When it is green, revoke the old key in Apple Developer › Keys.

## Commands

Manual fallback (part B), from the repository folder:

```
node scripts/apple-client-secret.mjs --p8 <file> --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web
```

With the file in Downloads it looks like this:

```
node scripts/apple-client-secret.mjs --p8 ~/Downloads/AuthKey_327N5SP3F7.p8 --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web
```

After a new key (part C), put the new Key ID in both `--key-id` and the file name.

## How to check it worked

1. Open setnayan.com/login in a private window and press **Continue with Apple**. You should reach Apple's page and
   come back signed in.
2. Admin › Maintenance: the Apple row is green and its line says the next due date.
3. GitHub › Actions › Apple sign-in secret · renew: the last run has a green tick.

If the job fails, its red error line names the problem: a missing secret or variable, an unreadable key, Supabase
refusing the change (`HTTP 401` = the access token; `HTTP 403` = its rights), Apple switched off, or a read-back that
differs. Fix that one thing and run it again.

## Where to keep the result

- The `.p8` file and its Key ID: in the password manager, entry "Apple · Sign in with Apple key". Never in email, chat,
  or the repository.
- The printed client secret is not kept anywhere. Supabase holds it, and the job makes a new one each month.

## What to send Claude if you're stuck

Send the link to the failed GitHub run (or a screenshot of its red error line) and a screenshot of the Maintenance row.
Say which part (A, B or C) you were on. **Never** paste the `.p8` text or the long printed code into a chat.

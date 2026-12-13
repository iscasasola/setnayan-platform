# Sign in with Apple: the client secret

**What it is.** On the web, Supabase signs its "Continue with Apple" exchange with a client secret. The secret is a
short JWT signed with our Sign in with Apple key (`.p8`). Apple lets one live **at most 6 months**, and Supabase never
warns. When it ran out on 13 Dec 2026, web Apple sign-in broke; the iPhone app's own Apple sheet does not use it.

**How it stays fresh (automatic).** `.github/workflows/apple-secret-renew.yml` runs on the 9th of every month (03:41
UTC) and on demand. It runs `scripts/apple-secret-renew.mjs`, which:

1. mints a new 180-day secret (`scripts/apple-client-secret.mjs`, Node's own crypto, ES256);
2. reads the auth config through the Supabase Management API, and stops if Apple is switched off;
3. sets only `external_apple_secret` (`PATCH /v1/projects/{ref}/config/auth`);
4. reads it back: Apple still on, and the client IDs unchanged.

The secret is masked and never printed. A failure fails the run (GitHub emails the owner) and opens an issue titled
"STATUS: Apple sign-in secret renewal failed". The secret already in place keeps working until it runs out.

| Setting | Where | Value |
|---|---|---|
| `APPLE_SIGNIN_PRIVATE_KEY` | GitHub › repo Settings › Secrets and variables › Actions › **Secrets** | the `.p8` file's whole text, `-----BEGIN PRIVATE KEY-----` to `-----END PRIVATE KEY-----` |
| `SUPABASE_ACCESS_TOKEN` | same, Secrets (the deploy already has it) | a Supabase access token that can change the project's auth config |
| `SUPABASE_PROJECT_REF` | same, **Variables** (the deploy already has it) | the project ref |
| `APPLE_TEAM_ID` · `APPLE_KEY_ID` · `APPLE_SERVICES_ID` | same, Variables (optional) | default `P95JPDWWB3` · `327N5SP3F7` · `com.setnayan.web` |

**Run it by hand.** GitHub › Actions › "Apple sign-in secret · renew" › **Run workflow**. Or on your own computer,
make one and paste it into Supabase › Authentication › Sign In / Providers › Apple › Secret Key:

```
node scripts/apple-client-secret.mjs --p8 ~/Downloads/AuthKey_327N5SP3F7.p8 --team-id P95JPDWWB3 --key-id 327N5SP3F7 --client-id com.setnayan.web
```

**When the key is rotated** (a new Sign in with Apple key in Apple Developer › Keys):

1. Put the new `.p8` text in the `APPLE_SIGNIN_PRIVATE_KEY` secret.
2. Set the `APPLE_KEY_ID` variable to the new Key ID.
3. Run the workflow by hand, and check it is green.
4. Then revoke the old key in Apple Developer.

If the Services ID or the team changes, set `APPLE_SERVICES_ID` / `APPLE_TEAM_ID` the same way.

**When it fails.** Read the failed run. Each problem says its name:
- a missing secret or variable;
- an unreadable key;
- Supabase refusing the change (`HTTP 401` = the access token; `HTTP 403` = its rights);
- Apple switched off;
- a read-back that differs.

Fix it and run the workflow by hand. The live secret keeps working until it runs out.

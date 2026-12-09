# PR #8863 (guided first login): merge main + sign-up walk, 10 Dec 2026, ~00:45–01:00 Manila

Branch `claude/guided-first-login-022134`. Head now **`89ee511751`**: a merge of `origin/main` (16 commits) on top of
`4c80dc5d8d`. **The merge was clean, with no conflicts and no fixes.** One migration came in from main
(`20271378739449_a_fraud_wipe_refreshes_the_review_stats.sql`, already on main). The PR adds no migration.

## CI on 89ee511751
At 00:56 Manila: 16 pass · 15 pending · 1 skipping · **0 failing**. Re-read `gh pr checks 8863` before acting.

## The walk: NOT DONE in a browser. Why
1. **There is no non-prod backend.** Supabase has one project, `setnayan-prod` (`njrupjnvkjkitfctetvi`). Local
   `apps/web/.env.local` points at it, and so does a Vercel preview (only `preview/*` branches build one anyway).
   A brand-new account (walks a, b) would write an auth user, `users`, `first_run_steps` and an event **into
   prod**. Sessions are SELECT-only on prod, so I did not create one.
2. **No password for the test accounts.** `testnayan1–5@test.com` exist, but the password is held by the owner
   (WHAT_IS_LEFT.md § Verifying anything). Walks c and d need it. Walk d also needs an account with an
   authenticator and its TOTP device.
3. Locally, `.env.local` has only the anon key, so the server's admin reads fail (`platform_settings`,
   `platform_retail_catalog_v2`, `vendor_profiles`: 42501). The browser pane also hung on `/signup` (300 s timeout).
   I took no usable screenshot.

**To unblock:** the owner (or a session he gives the password to) walks c and d on localhost with
`testnayan1@test.com`. For a and b: either the owner OKs creating one throw-away prod account
(`testnayan6@test.com`), or Supabase gets a branch/staging project.

## What I could prove without signing in

### (c) An existing account signing in: by code + prod read (SELECT only)
The change is the same in both doors: `app/login/actions.ts:198` (password) and `app/auth/callback/route.ts:243`
(Google/Apple/magic link). It fires ONLY when `next` is `/` AND the account is `customer`.
`firstRunResumeLanding` → `readFirstRunResume` (`lib/first-run-resume.server.ts`) then:
- **an account in any event → no change** (`if ((events.count ?? 0) > 0) return null`);
- **a read that fails → no change** (null, so the usual landing);
- **no `first_run_steps` rows → no change** (`firstRunResume([])` is null);
- suppliers, admins and any sign-in with a real `next` → untouched.

**Prod today (SELECT, 00:50):** 45 customer accounts. 24 have an event, so their sign-in is unchanged. 21 have no
event: 19 of them have no step rows (unchanged), and **2 would now land in the run** (on `/signup/you`, the picker
or `/onboarding/wedding` with `?pickup=1`) instead of Home.

⚠ **This is the one behaviour change for existing accounts.** An account with no event that ever got a
`signed_up` row (main writes it today) is sent back into the run **on every sign-in** until it makes an event
(`lib/first-run-path.ts:136`). That is the drawing's "Resume only" (owner answer 7), but it does not land where it
did before. Ship/controller: decide whether that is wanted for accounts that pre-date the run (e.g. gate on the
row being newer than the PR's release, or on `type_picked` existing).

### (d) Two-step still asks: by code
`exchangeCredentials` computes `secondStep = twoStepSignInOn() ? owesCode(await assuranceOf(supabase)) : false`,
unchanged from main, and returns `{ ok, destination: resumed, secondStep }`. `signInWithPassword` still redirects
to `routes.loginCode(destination)` when `secondStep` is set. The in-place card (`sign-in-card.tsx`, `owesCode`)
still reads `state.secondStep`. The only difference is that the code step's onward destination may be the resumed
step. **Two-step is not bypassed.** Not proven in a browser. The Apple callback fix (#8950) path is untouched apart
from the one added line at `route.ts:243`.

### (a) and (b)
Not walked. Only the guards ran: CI unit tests (`the-guided-first-login.test.ts`, `wedding-cards.test.ts`,
`the-you-card-is-a-first-run-subset.test.ts`, …) and the previous session's typecheck/eslint/one-pop-up.

## Housekeeping
Dev server stopped; `apps/web/.next` and the copied `.env.local` removed from worktree `silly-davinci-1548fd`.
No labels touched; the title keeps "DO NOT AUTO-MERGE · ". Nothing merged.

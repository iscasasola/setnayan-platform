# PR #8863 (guided first login): main merged in, 9 Dec 2026

Branch claude/guided-first-login-022134. Merge commit 228eb32f93 (merge, no rebase), fix 4c80dc5d8d.

## Conflicts (2 of 64 files; the other 62 merged cleanly)
1. apps/web/app/login/actions.ts `exchangeCredentials`: kept BOTH. Main's two-step sign-in (`secondStep` via
   `assuranceOf`/`owesCode`, #8896/#8900) and the PR's first-run resume (`destination: resumed`). Result:
   `return { ok: true, destination: resumed, secondStep }`, so the code step lands on the resumed first-run step.
2. apps/web/lib/ugat/screens.generated.json: a 3-way merge per entry (main's new doors on date-selection; on
   details, the doors both sides added). Not regenerated. `pnpm ugat:screens:check` passes on it, so it equals the
   generator's output.

## Fix after the merge
Main's `lint:one-pop-up` (Phase 4 guards, baseline 2 for spotlight-tour.tsx) failed: the PR's "This step didn't
load" card was a 3rd hand-built role="dialog". It is now drawn by the tour's one tip element (no ring, no blockers,
Skip only). Baseline untouched. All 75 tests that read spotlight-tour pass.

## Local checks
typecheck green; eslint 0 errors; ugat:screens:check green; lint:one-pop-up green.
Full unit run locally: 3 fails. one-pop-up is fixed. The other 2 are in files neither side touched:
fair-presentation ★ emoji check and gown/parts/flowers 3D. Probably the local Node/ICU, not this PR. CI decides.

Checked: auth/callback/route.ts has no two-step step on main, so the PR's resume line stands alone there.

## CI at hand-over (run 48331442630 on 4c80dc5d8d)
GREEN: guards, typecheck, eslint, unit tests 1/3 · 2/3 · 3/3 (so the emoji and gown failures were local only), production build.
STILL RUNNING when I stopped: DB replay shards. Re-read `gh pr checks 8863` before acting.
PR is MERGEABLE; title now starts "DO NOT AUTO-MERGE · ". No labels changed.

## Held (controller, 9 Dec): why, and what the new account does
It changes the auth callback, login actions and dashboard layout for every user, with no switch, on the same path
as tonight's two-step and Apple sign-in fixes. NEXT: a live sign-up walk with a test account (password sign-in,
a two-step account, Google/Apple callback, then resume on a second device), then Ship reviews. If main moves first,
merge main again: expect login/actions.ts and screens.generated.json to conflict again; resolve as above.

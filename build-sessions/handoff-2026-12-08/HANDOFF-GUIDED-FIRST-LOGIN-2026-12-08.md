# HANDOFF · Guided first login · 2026-12-08

(Meant for `build-sessions/` in the main checkout. This session's worktree hook refuses writes there, so copy it across.)

- **Branch:** `claude/guided-first-login-022134` (worktree `.claude/worktrees/guided-first-login-022134`), pushed at `f691b4e14e`.
- **PR:** https://github.com/iscasasola/setnayan-platform/pull/8863. It is a **draft** with the label `do-not-auto-merge`. There is no migration.
- **Drawing:** specs `prototypes/guided_first_login_2026-12-07/` (`bbeecdf7`).
- **Rulings:** DECISION_LOG 2026-12-07 "A GUIDED FIRST LOGIN" and "THE 8 QUESTIONS".

## The 9 steps

| Step | Built? | Where |
|---|---|---|
| 1 You (name only) | ✅ | `app/signup/you` (`YouCard`). The photo, @name, full name, phone and Prefix moved off the card; `account-name-field.tsx` and `checkAccountName` were deleted. |
| Terms (not counted) | ✅ | `TermsReacceptSheet neverAgreed` |
| 2 Type picker | ✅ | `NewEventHead` step line, `EventTypePicker firstRun` |
| 3–5 Names · date · area → "Create my event" | ✅ | `WEDDING_FLOW_ORDER`, `SetupFrame run`. Unasked answers commit as not set. |
| Welcome (not counted) | ✅ | `lib/tours.ts` host_spotlight_v1 |
| 6 The rest of your setup (one ring over the rows) | ✅ | `span` step. Rows come from `lib/first-run-home.ts` and the read in `lib/first-run-home.server.ts`. |
| 7 Love Story row (pinned first, a doorway) | ✅ | `buildEventToday firstRun`; it opens `our-story?run=1` |
| 8 Add a moment | ✅ | `LoveStoryBook` dock add, `tour: 'story-add'` |
| 9 In your words → "You're set 🎉" only after a moment with words | ✅ | `until: 'story-kept'`, `loveStoryKept`. The finale links to the Event Hub. |

## The 8 answers

| Answer | State |
|---|---|
| 1 One run, "Step N of 9" | ✅ Built (`lib/first-run-path.ts`) |
| 2 Wedding asks 3 questions, ending on Create my event; services out | ✅ Built |
| 3 Leftovers become Needs-you rows: ceremony, guest count, budget, cover, look | ✅ Built |
| 4 Guests and Suppliers out of the first run, still in Show me around | ✅ Built |
| 5 Non-weddings run 5 steps and end at the event | ⚠ Partly. The count and the end are built; the 3-question cuts in their wizards are **not**. |
| 6 Love Story pinned first until a moment with words | ✅ Built |
| 7 Resume only, no Start over | ✅ Built: login action + OAuth callback → `lib/first-run-resume.server.ts`, landing with `?pickup=1` and the strip. The step is per account; answers and spotlight progress are still per browser. |
| 8 Invite <partner> to co-host is a row, never asked inside the run | ✅ Built |
| Discover per event, off by default | ❌ **STOP.** There is no per-event column (it needs a migration). The tick left the You card; the user-level switch on the Event Hub privacy page is still the only one. |

## Checks

- **Passing:**
  - 46 CI guards;
  - eslint on 51 changed files;
  - tsc on the changed files plus 40 importers;
  - all 400 pinned unit test files (1,370 tests);
  - 446 whole-tree guards;
  - 36 DB tests that scan source;
  - `ugat-both-ends`;
  - Ugat root map.
- **Not run (machine load, or the 8 GB full tsc ran out of memory), left to CI:**
  - the full `tsc`;
  - about 330 whole-tree guards that timed out;
  - DB `vendor-business-slug-mint` and `verified-badge-deadlines`.
- **Screenshots not taken.** The dev-server preview needed a desktop approval and nobody was at the computer.
- **The PR is CONFLICTING.** The only conflict is `apps/web/scripts/port-control-baseline.json`, a generated file. No CI runs until it is fixed.

## Traps

- The wizard's `?resume=1` already means the account-gate bounce. The run's resume uses `?pickup=1`. Don't merge the two.
- `refused events_host` inside `resolveEventMoney` still gives `targetPhp: null`, so "Set your budget · Not set" can show on a refusal. A failed or thrown money read is handled; the full fix belongs in `budget-truth.ts`.
- The `spotlight-anchors-exist` drawer regexes need the token written literally (`tour: 'home-setup'`, `{...(x ? {} : { tour: 'story-add' })}`).
- A JSX comment cannot sit between props.
- `pnpm preflight` takes 70–85 minutes at load ~18 and times out batches. Rerun the unreported pins by hand from `.git/worktrees/<wt>/preflight/unit.jsonl`.

## Next steps, in order

1. Merge `origin/main` into the branch (merge commit). Regenerate the conflicting baseline with `pnpm -C apps/web port:baseline` and commit.
2. Push, mark the PR ready, and let CI run the full suite. Fix only what CI names.
3. Take the lab screenshots:
   - `/dev/you-lab`;
   - `/dev/onboarding-lab?type=wedding`;
   - `/dev/home-lab?run=1|kept|fail`;
   - `/dev/spotlight-lab`.

   Each at 375 px light and dark; plus 320 px, fold-open and 1280 px for Home.
4. Owner questions, listed in the PR body:
   - the per-event Discover column (migration);
   - the Love Story run on the standalone page versus Maker Details;
   - the non-wedding 3-question cuts;
   - the numbering versus the brief;
   - photos not folded in the run's sheet.
5. After release, prove it on a fresh test account on an iPhone (the owner types the password).

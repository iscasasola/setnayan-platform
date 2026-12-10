# Cloud briefs · 10 Dec 2026 (from the controller)

Repo `iscasasola/setnayan-platform`, Next.js app in `apps/web`. **Rules for every brief:**
- Work from `origin/main` unless the brief names a branch.
- Builders never merge; the controller merges.
- Hold your PR with the title prefix `DO NOT AUTO-MERGE · ` (never a label).
- Add a `changelog.d/` fragment.
- Never write to prod and never apply a migration.
- Run unit tests from `apps/web` (`npx tsx --test <file>`).
- Your PR body (or a PR comment starting `READY FOR CONTROLLER`) is how the controller sees your result.

Local builders on the owner's Mac are editing the seat plan, the Guests screen, the bottom nav and page arrival (`nav-slide-controller.tsx`, `bottom-nav.tsx`, `page-arrival.ts`, `page-enter.tsx`), and the Event Hub maker. **Do not edit those files.**

---

## Brief 1 · Picked tabs go white; "Web V1" off the poster card

**Owner decision (10 Dec, DECISION_LOG "ONE ORANGE PER SCREEN").** Owner, verbatim: *"too many similar colored buttons. hard to differenatiate from each other."*
- A terracotta (accent) FILL is the one main button on a screen and nothing else.
- A picked segment or tab = a white thumb with an ink-1 semibold label on the grey track.
- Lit chips and a picked calendar day KEEP the accent.
- Second owner call, same day: "Web V1" leaves the Event services poster card, as it already left Live Watch (Q36, #8898).

1. **Pill selector picked = white thumb.**
   - Files: `apps/web/app/_components/pill-selector.tsx` and `pill-thumb.tsx`. Today the picked choice uses `PILL_ON_CLASS`.
   - That constant is also used by `chip-classes.ts`, `chips.tsx`, `calendar.tsx`, `ticker.tsx`, `guests-see-sheet.tsx`, `background-cards.tsx` and `moment-order-cards.tsx`. Do NOT change those.
   - Give the pill selector and its thumb their own picked look: white (card surface token), ink-1 semibold label, `shadow-sm`, on `PILL_TRACK_GROUND`.
   - Dark mode: the raised surface token, contrast ≥ 4.5:1. Tokens only.
   - Keep the slide, the motion and the first-paint rule as they are.
   - Update the docblock, plus `lib/selectors-are-pills-that-slide.test.ts`, `lib/the-accent-is-one-token.test.ts` and any other guard that fails.
   - Add a guard that the picked pill carries no accent fill.
   - Check Guests|Seats, List|2D|3D and Room|Tables|People.
2. **Remove the "Web V1" pill** in `plan-budget-accordion.tsx` (`addon.status === 'web_v1'`), and add the words to `lib/untrue-lines-stay-gone.test.ts`.
3. **Proof:** before/after at 375, light and dark (a server-free `page.setContent` Playwright spec or screenshots) in the PR body.

---

## Brief 2 · My Home: a failed read says so (walk faults F1–F7)

The report is `build-sessions/walk-my-home-2026-12-08/REPORT.md` on branch `claude/bold-galileo-avuwl7` (PR #8902).
- **The disease:** a failed or refused read renders like real data or like emptiness.
- **Copy the pattern** in `apps/web/app/vendor-dashboard/reads-are-honest.test.ts` and `apps/web/lib/guests.ts` + `guests-read-is-honest.test.ts`.
- `actions.ts` files are out of scope: there, failing closed is correct.

The faults:
- **F1** `get-switcher-data.ts` `getSwitcherData`: its catch hard-codes `isAnonymous:false, email:''`.
- **F2** `dependents-section.tsx`: a refused read shows "No loved ones yet."
- **F3** `creator/page.tsx` `chaptersMeasured`: a failed read shows "No chapters yet".
- **F4** `profile/page.tsx` `faceProfileOptedIn`: a refused read shows the switch Off, and pressing it posts `enabled=true`. Worst: it writes on bad data.
- **F5** `billing/page.tsx` `resolveActiveShop .catch(()=>null)`: a shop owner silently gets the guest view.
- **F6** `samahan/[communityId]`: refused events vanish, and a refused `fetchCommunity` becomes `notFound()`.
- **F7** `front-door.tsx`, `account.signedIn` vs `hubDrawsTheShell`: a failed rail read shows the marketing landing inside the app chrome.

The fix for each:
- The read returns ok / empty / failed.
- The failed state renders as one plain sentence plus the shared Try again (`app/_components/states/`).
- A control never acts on a value that failed to load: F4's switch is disabled, with the reason.
- Each fix gets a guard that you saw fail on the old code first.

The PR body carries a table: file · before · after · guard.

---

## Brief 3 · #8866 supplier branches: catch up and go green

The PR is `claude/magical-davinci-rscvps`, OPEN and CONFLICTING at head `8cb7c1c78`. The to-do is in the controller's comment on #8866, and the owner's OK is in the comment after it.

1. **Merge `origin/main`** with a merge commit.
   - The conflicts should be only `apps/web/lib/ugat/screens.generated.json` and `supabase/security/exposure-surface.baseline.txt`.
   - Regenerate them: `pnpm --filter @setnayan/web ugat:screens` and `pnpm --filter @setnayan/web exposure:baseline`.
   - The exposure diff against main must be ONLY the migration's 13 intended lines. If it isn't, stop and say so.
2. **Add one row** to `apps/web/lib/ugat/baselines/no-door.baseline.txt` (the owner said yes on 10 Dec):
   `/dev/branch-requests-lab<TAB># 2026-12-08 · internal (dev lab, 404 in production) · branches: papers first, one at a time, supplier and admin views on fixtures (#8866), for the shots; reached by typing its address`.
   Do NOT run `root-map --baseline`.
3. **Do NOT change the migration** `supabase/migrations/20271381219862_branch_papers_first_one_at_a_time.sql`. Its blob must stay `102d37c1be6817643bc21c3c216c2b4fd4745916`.
4. **Push once and get every required check green.** Then comment `READY FOR CONTROLLER` with the head sha, the check count and the blob.

---

## Brief 4 · #8863 guided first login: catch up and close the review

The PR is `claude/guided-first-login-022134`, OPEN and CONFLICTING at head `89ee51175`. The to-do is in the controller's comment of 10 Dec on #8863.

1. **Merge `origin/main`** with a merge commit and resolve the conflict, keeping both sides' intent.
2. **Close every point of the controller's HOLD review** (made at `aa0aa44a9`; it starts "Invite <partner> to co-host never clears", in `lib/first-run-home.server.ts` `partnerJoined`) and any later controller comments.
   - Check each point against the current head and fix what is still open.
   - The co-host invite must clear when the partner really joins. Test it with the real data shape.
3. **Each fix gets a guard** that you saw fail first.
4. **Get every check green.** Then comment `READY FOR CONTROLLER` with the head sha and a table: review point · where fixed · guard.

---

## Brief 5 · Icon-only buttons press at 44 px

**The house rule:** every press is ≥ 44×44; an ActionButton paints 40 px inside a 44 px press area. A live walk at 375 measured icon-only ActionButtons (settings cog, Select, Minimize, Close) pressing at 40×48.

1. **Add an invisible halo** to the icon-only variant of `apps/web/components/action-button.tsx` so it presses ≥ 44×44 with the paint unchanged.
   - Use the halo pattern in `apps/web/app/globals.css`: `.sn-hit`, `.sn-hit-2d` (not in `useFitRow` rows) or `.sn-dot-btn`.
   - No halo may overlap a neighbour's press area. Where buttons sit < 4 px apart, list the place in the PR instead of forcing it.
2. **`useFitRow` rows must not break.**
3. **Add a guard:** a server-free Playwright spec (pattern: `apps/web/tests/e2e/the-feel-kit-sees-what-a-person-feels.spec.ts`) running `tapTargetsProbe()` from `apps/web/lib/walk-feel-probes.ts`. It fails at 40×48 on the old code and passes after.
4. **Lint, typecheck, tests.** The PR body carries the before/after press sizes.

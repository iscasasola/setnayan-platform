## 2026-12-08 · chore(guards): Phase 4 design guards A: type scale, no spinner, one confirm, route budget

Phase 4 of the consolidation plan (owner answered all 34 questions on 8 Dec; plan PR #8867 § 3 "Phase 4 · Guards"). The old look must not spread while Phase 8 moves about 175 screens onto the 15 layouts. Each new design guard is a **ratchet at today's count**: the committed baseline holds today's offenders, and only a NEW one fails. Nothing on main fails.

- **One shared ratchet, not a new mechanism:** `apps/web/scripts/lib/file-ratchet.mjs` is `lint-no-card.mjs`'s per-file ratchet lifted out unchanged (a `<count> <path>` baseline, `--update-baseline`, the blind-walk checks, the one comment stripper, CI annotations). Each guard supplies only its matcher and its words.
- **`lint:type-scale`** (`lint-type-scale.mjs`, `type-scale.baseline.txt`): no new `text-[Npx]`. Today: 7,258 uses in 1,294 files; 1,080 lines hold a half-pixel size.
- **`lint:no-spinner`** (`lint-no-spinner.mjs`, `no-spinner.baseline.txt`): no new `animate-spin`, `animate-pulse` or drawn `Loader2`. Today: 231 uses in 106 files.
- **`lint:one-confirm`** (`lint-one-confirm.mjs`, `one-confirm.baseline.txt`): no new `window.confirm` / `alert` / `prompt`, or the bare globals in a file that does not bind the name (the house `useConfirm()` is spared). Today: 15 calls in 12 files (14 confirm, 1 alert).
- **`lint:route-budget`** (`lint-route-budget.mjs`): estimates Vercel's route sum from source in the `guards` job, which runs on drafts, and fails at 1,950. Calibrated against a full build of main: build 1,838, estimate 1,849 (only server actions differ; it reads high). The exact build check `check-vercel-route-count.mjs` now fails at the same 1,950 (was 2,000). Why: the 6 Dec draft preview reached Vercel at 2,051 because the build job skips drafts.
- **Wiring:** four steps in the `guards` job and the blocking-guards aggregator. `lint:*` scripts in `apps/web/package.json`. Preflight runs them as cheap guards, and `REGENERATE` names who lowers a baseline (Ship).
- **Tests:** `lib/file-ratchet.test.ts`, `lib/type-scale-guard.test.ts`, `lib/no-spinner-guard.test.ts`, `lib/one-confirm-guard.test.ts`, `lib/route-budget-guard.test.ts`.
- **Not here:** the site-row guard waits for Phase 3's generated `SITE.md`. One-pop-up, one-button, one-state and one-template are PR B. One-scrim already exists as a hard ban (`lib/one-scrim.test.ts`).
- No look change, no migration, no server action, no prod write.

SPEC IMPACT: None. It enforces rules the corpus already holds (HOUSE_DESIGN_STANDARD type scale, loading, confirm). The plan's Phase 4 row is built as written. The one ruling it applies is the route ceiling 2,000 → 1,950, which the plan itself names.

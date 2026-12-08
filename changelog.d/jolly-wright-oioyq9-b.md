## 2026-12-08 · chore(guards): Phase 4 design guards B: one pop-up, one button, one state, one template

Phase 4 of the consolidation plan (owner answered all 34 questions on 8 Dec; plan PR #8867 § 3 "Phase 4 · Guards"; the guard rows are the #8809 audit draft § 4.4). The old look must not spread while Phase 8 moves about 175 screens onto the five templates. Each guard is a **ratchet at today's count**: the committed baseline holds today's offenders, and only a NEW one fails. Nothing on main fails.

- **One shared ratchet:** `apps/web/scripts/lib/file-ratchet.mjs`, `lint-no-card.mjs`'s mechanism lifted out unchanged. It is byte-identical to the copy in PR A, so whichever PR merges second merges clean.
- **`lint:one-pop-up`** (`lint-one-pop-up.mjs`): no new `aria-modal`, `role="dialog"` or `<dialog>` outside `Sheet`, `RiseScreen`, `ConfirmDialog` and `OverlayBackdrop`. Today: 196 uses in 104 files.
- **`lint:one-button`** (`lint-one-button.mjs`): no new `.button-primary` or `.button-secondary`, per-page `.btn` (class word or CSS-module member), or a `SubmitButton` with its own `className` that does not read `actionButtonClass`. Today: 798 uses in 282 files: 590 self-styled `SubmitButton`, 98 `button-primary`, 68 `button-secondary`, 42 `.btn`.
- **`lint:one-state`** (`lint-one-state.mjs`): no new local `…Empty…` or `…ReadFailed` component outside `app/_components/states/` (and the one admin `ReadFailed`), and no `error.tsx` without `ErrorState`. Today: 49 in 45 files. Escape: `// one-state-ok: <why>`.
- **`lint:one-template`** (`lint-one-template.mjs`): every `page.tsx` sits in one of T-Public, T-Host, T-Supplier, T-Guest or T-Admin. A page belongs to a template by its route group (`(shell)`, `(hub)`), or else by its area in `TEMPLATE_OF`, the one list, taken from audit § 4.1. Every T-Host and T-Admin page wears `PageMasthead`, in the page itself or in a module it imports. Pop-up routes and pages that draw nothing are spared. Today: 39 pages (38 Host, 1 Admin) without a masthead, and 0 outside a template. Escape: `// one-template-ok: <why>`.
- **one-scrim is not added:** `lib/one-scrim.test.ts` already holds hand-made scrims at zero (a hard ban). A second guard would be a second copy.
- **Wiring:** four steps in the `guards` job and the blocking-guards aggregator. `lint:*` scripts in `apps/web/package.json`. Preflight runs them as cheap guards, and `REGENERATE` names Ship as the one who lowers a baseline.
- **Tests:** `lib/file-ratchet.test.ts` (identical in PR A), `lib/one-pop-up-guard.test.ts`, `lib/one-button-guard.test.ts`, `lib/one-state-guard.test.ts`, `lib/one-template-guard.test.ts`.
- **Not here:** the site-row guard waits for Phase 3's generated `SITE.md`.
- No look change, no migration, no server action, no prod write.

SPEC IMPACT: None. It enforces rules the corpus and CLAUDE.md § 3 already hold (one floating surface, one button, one empty/error state, a masthead on every page). The five-template map is the approved audit's § 4.1, written into `TEMPLATE_OF`.

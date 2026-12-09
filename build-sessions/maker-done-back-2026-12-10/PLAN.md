# Event Hub Maker: the seat plan's Done + Back (plan only)

Drawing: [`index.html`](index.html) (Proposed · Now · Notes, script-free). A plan for an Opus build after the owner's OK. No product code in this PR.

**The request.** Owner, 10 Dec 2026, verbatim: *"on seats and event hub maker. they should have the same concept"* and *"done and the back has the question"*. The seat plan's concept is approved and being built: drawing PR #8958 @ `d08a78c16d` plus the owner's Back amendment (Back beside Done; with unsaved changes it asks **Save · Discard · Keep editing**; Undo removed; Discard changes in a changes sheet).

**Extends (read on `origin/main` @ `ba16f5025d`):** `website/_components/hub-draft-bar.tsx` (`HubDraftToolbar`, `useDraftIntent`, `DraftButton label="Apply"`), `hub-draft-dock.tsx`, `apply-pro-sheet.tsx` (`ApplyProSheet`), `maker-go-live.tsx`, `website/hub-draft-actions.ts` (`hubDraftAction` intents), `lib/hub-draft.ts`, `lib/maker-drawn-undo.ts`, `lib/maker-undo-run.ts`, `lib/maker-save-status.ts`, `launch/_components/maker-shell.tsx` (the bar, Settings › `restore` row), `stages-studio-parts.tsx` (`MakerLeave`, the risen editor's ✓ Done), `hub-settings.tsx` (⚙ History group), `hub-history-sheet.tsx`, `scene-drag.tsx` (the line's Undo), `details-march.tsx` (`marchUndo`). Corpus: DECISION_LOG 2026-11-09 "↺ BECOMES A HISTORY LIST · APPLY STAYS", 2026-11-20 "ONE TOOLBAR, FULL SCREEN" (5)(6), 2026-10-01 "NOTHING TAKES EFFECT UNTIL APPLY", 2026-12-10 "SEAT PLAN: DONE, NO UNDO". The note in the brief "Restore · Undo · Apply at the upper right (25 Sep)" is history: since 20 Nov the bar is ‹ · Stage ▾ · 👁 · ✓ Apply · ⚙, with Undo and History inside ⚙.

## 1 · Exists · missing · delta

- **Exists.** Every Maker edit already saves into a server draft as you type; ✓ Apply (an icon circle with a count) opens the Apply sheet, which names each change and asks for ◆ Pro; its Apply puts the draft live ("Live now" + the go-live moment). ‹ (`MakerLeave`) leaves to Today with no question. Undo lives in ⚙ › History ("Undo last change", "All changes" → the History list that steps back to any edit), on the scene line after a move, and on the Wedding March toast. Settings › "Restore what guests see" drops the draft. A risen editor has its own ✓ Done that only closes it.
- **Missing.** A question on leaving. Discard in the Apply sheet. The word Done.
- **Delta.** Apply renamed Done (word + count, same sheet); Undo and the History list removed; Restore renamed Discard changes and added to the sheet's foot; ‹ asks Save · Discard · Keep editing when changes wait, through the seat plan's shared piece. No new route, table or server action.

## 2 · The picks (owner = changes what a couple can do; controller = look or build)

| # | Question | Pick | Who |
|---|---|---|---|
| 1 | Map Done onto Apply? | **Yes.** Same spot, count, sheet and `apply` intent; it gains its word (✓ Done). | Controller |
| 2 | What "Save" means in the leave question when the draft is not live | **Keep the draft and leave.** Guests see nothing new until Done; leaving never puts half-done work live and never opens a payment. Matches the seat plan, where Save keeps the plan and guests see it through its own publish step (here: Done). Alternative: Save = Done (free changes go live, ◆ ones stay). | **Owner** |
| 3 | Undo goes from the whole Maker, the History list included | **Remove all:** ⚙ "Undo last change" + "All changes" + `hub-history-sheet.tsx`, the scene line's Undo, the Wedding March toast's Undo. Discard changes is the way back. Reverses the 9 Nov "show all history" ruling. | **Owner** |
| 4 | Restore → Discard changes | **Foot of the Done sheet, and Settings › "Restore what guests see" renamed in place.** One question: "Discard N changes? … This can't be taken back." | Controller |
| 5 | Done opens its sheet first, or goes live at once like the seat plan | **Keep the sheet first** (owner 4 Oct mis-tap rule; it names each change, asks for Pro, and now holds Discard). | **Owner** |
| 6 | When ‹ asks | **Whenever Done has a count** (not only after this visit's edits). | Controller |
| 7 | Closing the app or tab | **Nothing new on the device**: the server draft already holds every edit. Next visit: count on Done + one peek toast "N changes waiting for Done, from <time>". | Controller |
| 8 | Pro-paid parts | **Every path stays** (`ApplyProSheet`, store-shell "waiting for Plus", Apple's page, `?apply=1` return); words move to Done ("Get the full Event Hub and finish", "Done without the ◆"). Leave question adds one line when ◆ changes wait. | Controller |
| 9 | The risen editor's own ✓ Done | **Keep its word**; the bar's Done steps aside while it is up (shipped). | Controller |
| 10 | Stage pill + Done both accent | **Stage pill to the quiet wash**; Done is the one accent (house K1). | Controller |
| 11 | Reset this stage, guided Ready, words | **Stay; words follow** ("…Guests see nothing until you tap Done, and Discard changes takes it back."). Ready presses Done. | Controller |

## 3 · For the builder (Opus, after OK)

1. **Wait for the seat plan's shared Back + leave question** (the seat-plan-done build is making it as one piece; reuse it, never a second sheet). If it is not on main yet, build in the place that build names, not here.
2. **Done.** In `hub-draft-bar.tsx`: `DraftButton label="Done"` with its word on every width, name `Done, N changes`, count badge kept (`data-maker-apply-count`), `disabledReason` "No changes to put live". Keep `data-maker-apply`, `data-tour="maker-apply"`, `MAKER_PRESS_APPLY_EVENT` and the `apply` intent (anchors and Ugat unchanged). Stage pill (`data-stage-pill`) to the wash; check the phone bar still fits 320/375 (`MAKER_BAR_PHONE`).
3. **Done sheet.** `apply-pro-sheet.tsx`: "Ready to apply" → "Ready for guests"; "Apply needs …" → "Done needs …"; button words per pick 8; add **Discard changes** at the foot (danger, quiet) → one confirm → `run({ intent: 'restore' })`. `the-apply-sheet-names-each-change.test.ts` moves with it.
4. **Back.** `MakerLeave` (`stages-studio-parts.tsx`) feeds the shared piece `applyCount`; Save = wait for saves in flight (`lib/maker-refresh.ts`), then leave; Discard = `restore`, then leave; Keep editing = close. The same guard on popstate at the stage level (after `useBackCloses` has closed any risen editor or sheet). If ◆ changes wait, add the one line.
5. **Remove Undo.** `hub-settings.tsx` History group; `MakerDraftDoor.history`; `hub-history-sheet.tsx`; the hidden step-back button; `lib/maker-drawn-undo.ts` + `lib/maker-undo-run.ts` and their warm-up; the scene line's Undo (`scene-drag.tsx`, `SCENE_UNDO_BUTTON`); `marchUndo` on the march toast. Then retire the `undo` and `history` intents in `hub-draft-actions.ts` / `lib/hub-draft.ts` (no new server action; the cap only goes down).
6. **Words.** Settings row `restore`: "Discard changes". Every couple-facing "Apply", "Undo", "Restore" in the Maker (theme picker, Reset's line, logo layer cards, guide, ⓘ tips, `maker-save-status` "Saved to your draft" stays). The return peek toast (pick 7).
7. **Guards to move.** `the-toolbar-never-hides-restore-undo-apply.test.ts` (rewrite for Done + Back), `the-toolbar-is-the-maker-in-four.test.ts`, `the-editor-bar-has-one-main-button.test.ts`, `lib/the-hub-is-left-by-the-apps-nav.test.ts` (‹ now asks), `lib/every-held-save-can-be-undone.test.ts`, `lib/an-older-undo-is-drawn-at-once.test.ts`, `lib/the-background-undo-is-drawn-at-once.test.ts`, `lib/a-scene-is-dragged-on-the-page.test.ts`, `lib/a-scene-move-is-drawn-at-once.test.ts`, `lib/the-hub-settings-sheet-holds-the-rest.test.ts`, `app/dev/maker-lab/lab-draft.test.ts`. Add one: ‹ with a count raises the leave question; ‹ with none leaves.
8. **Ugat.** No new route, table or column; `hubDraftAction` stays the one writer. The map is unchanged.
9. **Proof.** 375 light + dark (glow on the bar) and desktop beside frames 1, 2, 3, 6, D1, D2; walk ‹ with and without changes, Android/browser back, a risen editor's Done, Discard, Done with ◆ on the web and in the store shell.

## 4 · Not verified

- The live Maker was not opened; prod untouched. The drawing is built from reading code on `origin/main` @ `ba16f5025d`, not from a walk.
- Measured in the drawing at a 375 px frame (Hanken Grotesk 14 px): with ✓ Done (word + icon), the quiet stage pill without its dot fits "Invitation" but is 11 px short for "Save the Date". The real bar at 320 and 375 was not measured; if it is short there too, the builder drops Done's ✓ icon below 390 px (the word stays) rather than truncating the stage name.
- Whether the draft knows who made each change (for "whoever made it" in Discard's line) was not checked; the line is worded so it holds either way.
- How a coordinator with Guided access (changes pending owner approval, 29 Oct) meets Done was not checked.
- The seat plan's shared Back piece is not on main yet; its name and props are unknown.

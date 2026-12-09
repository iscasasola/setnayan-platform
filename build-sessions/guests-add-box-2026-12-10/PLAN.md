# Guests add box: fewer words, tap chips, group Done (plan only)

> Drawing: [`index.html`](index.html) (script-free; Proposed · Now · Notes). Nothing here is built.
> Owner, 10 Dec 2026, verbatim: *"when we open that box nobody matches ... too many words. but, we want to indicate the
> text they can use to auto type changes there. so they can have adjustments just by tapping or maybe show that toolbar
> on top of the bar? I also have a problem with the group since done button sometimes hide offscreen and cannot find it
> instantly. the design is not on its most efficient form"*
> Scope: the couple's Guests **list** only. The seat plan's own search is untouched (owner ruling: it only finds guests
> already on the list).

## § 1 · Exists · missing · delta

Read from `origin/main` @ `ba16f5025d`.

| Piece | Exists (anchor) | Missing | Delta |
|---|---|---|---|
| The no-match box | `guests-screen.tsx` › `noMatch ? <div className={styles.nomatch} data-no-match>`: title "Nobody matches …", a paragraph, `AddCardPicks`, Add + Clear (`data-search-none`), `AddPreviewLine`, `TypedWays` ("Add another way") | — | Delete the box's words, Clear and `TypedWays` from it; the box becomes the **word bar** (below). Keep `PeopleHits` in the list area; drop its footnote. Read-only (`writesOff`): no word bar, no Add; "0 of 5 shown" is the honest line. |
| The bar | `components/thumb-row.tsx` (`ThumbRow`, `ThumbField.dragAdd`), `components/search-add.tsx` (`searchAddMode`: 🔍 / ＋) | A slot ON the row for a bar that rides with it | Add one optional slot to `ThumbField` (e.g. `above?: ReactNode`) drawn inside the row's glass, above the box, riding the keyboard with the row. Shown only when `searchAddMode(...) === 'add'`. |
| "Guest ▾" | `add-kind-pick.tsx` (`AddKindPick`): From your people · Import a file. It is handed in through `ThumbField.dragAdd.kind` and drawn while `searchAdd.mode === 'add'` | — | None to the pick. It is why "Add another way" can go. Its prop changes name (next row). The same ways in stay in the ≡ menu (`ADD_WAYS`, `add:` keys), so an empty box still reaches them. |
| **The drags on the box** (owner ruling 10 Dec: remove both) | `components/search-add.tsx`: `SEARCH_ADD_DRAG_PX`, `SEARCH_ADD_DRAG_FOLLOW_PX`, `searchAddDrag`, and in `useSearchAdd` the `dragged` state, `drag()` and `forget()`. `components/thumb-row.tsx`: the "👉 THE DRAG" block (`dragAdd`, `dragAt`, `dragProps` pointer handlers, `focusSearchNow` on a drag), the `searchAdd.forget()` calls. Opted in by Guests › List (`guests-screen.tsx` › `dragAdd:`) and March (`launch/_components/details-march.tsx` › `dragAdd:`) | — | **Delete** drag right → Add and drag left → Search, which retires the 20 Nov "Guests redesign pick 1". It lives in the one shared `ThumbRow`, so **March's "drag right adds a walk" goes too**. March keeps its auto ＋ and its icon tap. The ways to add that stay are the auto ＋ when nothing matches and a tap on 🔍 to switch to ＋ (`searchAddMode`, `searchAddPress`, `searchAddHeld`, unchanged). `ThumbField.dragAdd: { kind }` becomes `addKind?: ReactNode` (only the pick is left), in Guests and March. |
| **The icon's morph** (owner ruling 10 Dec: keep) | `components/search-add.module.css` (🔍＋ → ＋ morph), `SearchAddIcon` | — | **No change.** The morph stays exactly as shipped; the drag removal must not touch this file. |
| The words the box understands | Add grammar: `lib/guest-parse.ts` › `parseGuestInput` (`bride·groom·both`, `+N`, `#Group`, `vip`, `ninong·ninang·sponsor`, `+Role`). Search words: `lib/guest-roster-view.ts` › `rosterSearchMatches` / `typedLineIsAFilter`, `lib/guest-search.ts` | `#Family` etc. naming the **standard** group (`group_category`) | `typedDraft` (`guest-add-queue.ts`) maps a `#Word` equal to a `GROUP_CATEGORY_LABELS` label to `groupCategory` instead of an own group. This is safe: `groupNameClash` already refuses an own group with a standard name. |
| The four sticky picks | `search-add-card.tsx` › `AddCardPicks` + `useAddPicks` (`AddPicks`: side · role · category · groupIds · plus), "All four stay as picked for the next names." | — | Same state, new face: chips. `AddCardPicks` is replaced by `AddWordChips` in the same file. `useAddPicks`, `picksForAdd` and `withPicks` are unchanged. |
| The one chip look | `app/_components/chip-classes.ts` (`chipClass(on)`, INTERACTION_RULES kind 11); used as word chips by `vendors/_components/find-categories.tsx` › `FindChipRow` | — | Reuse `chipClass`. No new chip primitive. |
| Preview line | `guest-add-queue.ts` › `typedGuestPreview` (owner 1 Nov), `search-add-row.tsx` › `AddPreviewLine` | Side named when it is the default | Always name the side when the event has sides (a lit chip can be scrolled out of sight). |
| The Group list + Done | `guest-group-picker.tsx` › `list`: Standard · Your groups · ＋ New group… · foot row `data-pick-done` "Tick as many as apply. · Done ✓". It opens in flow; `revealAboveChrome` scrolls it into the band on open | A Done that cannot leave the screen | **Where it hides:** Guests → a name nobody has → the box → Group ▾. The box was pinned with its foot on the bar (`lib/search-pin.ts`), and the list grows downward inside it. Its foot row lands behind the thumb row and the keyboard, and with more groups it sits further down ("sometimes"). The add flow no longer opens this list at all (group chips). The picker itself (guest card `guest-card-rows.tsx` › `CardGroup`, `new-guest-group-role.tsx`) gets a pinned head row "Group · Done" and a body capped to the room above the keyboard and bar (`lib/keyboard-ride.ts`), which scrolls. |
| New group | `guest-group-picker.tsx` strip (name · Create · ×, `groupNameClash`), `new-group-inline-form.tsx`, `editGuestGroupInPlace` | — | The "＋ Group" door chip swaps the chip row for the same strip. Reuse the picker's strip, or `NewGroupInlineForm` if it is the same writer. Pick the one that calls `editGuestGroupInPlace` and do not fork it. |
| Drawing | Corpus `prototypes/guest_group_and_fast_add_2026-10-20.html` (B2: the four picks; A1–A6: the group list) | — | This drawing supersedes B2's four pickers in the add flow and A2's foot-row Done. |

Work in flight checked: `gh pr list` has no open PR on these files. The linked session **fix-guests-arrival** is working on Guests. The builder checks its branch for `guests-screen.tsx` before starting.

## § 2 · Picks

| # | Who | Question | Recommended |
|---|---|---|---|
| P1 | **Owner** | What does a tap on a word do: **A** switch it on for this guest (lit), or **B** type it into the box? | **A.** The name stays clean, so the duplicate search under it still works. The chips carry the exact typed words, and typing a word lights its chip. One behaviour for every word chip; "＋ Group" is the one door chip. |
| P2 | **Owner** | Do Side · Role · Group · Plus become chips in that bar, and do they stay lit for the next names? | **Yes and yes.** The dropdowns and "All four stay…" go, and the 20 Oct "picked once, they stay" is kept. |
| P3 | **Owner** | Keep a labelled Add beside the preview line? | **Yes**, "＋ Add", the one main button. The box's ＋ and Enter still add. |
| C1 | Controller | Search-word chips (Attending · No reply …) when the box is empty? | **No.** The count line already filters on a tap, and typed search words are unchanged. |
| C2 | Controller | The Group Done fix applies to every place the one Group list opens | **Yes**, one change in `guest-group-picker.tsx`. |
| C3 | Controller | The chips bend HOUSE D2 "any set of choices is a dropdown" | **Allowed by the owner's 10 Dec words.** Use the shipped chip look and add a DECISION_LOG row. |
| R1 | **Owner, ruled 10 Dec** | Remove both drags on the search bar (right → Add, left → Search) | **Decided.** This retires Guests redesign pick 1 (20 Nov). The auto ＋ and a tap on the icon stay. Because the drag is in the shared `ThumbRow`, March loses it too. |
| R2 | **Owner, ruled 10 Dec** | The icon's animation | **Decided: keep** the 🔍＋ → ＋ morph exactly as shipped (`search-add.module.css`). |
| C5 | Controller, ruled 10 Dec | Does March's box lose its drag too? | **Yes.** One shared bar gets one behaviour. March still has visible ways to add a walk: the box's ＋ (the auto ＋ or a tap on 🔍) and Enter (`onAdd: addTypedWalk`), the box's "Walk ▾" while it adds (the Not walking names · New group), and dragging a name out of the Not walking tray (`planMove`, a different drag that stays). Note: the controller's message named a "＋ Add a walk ▾" menu. In code that orange ＋ ▾ was removed on 22 Nov (`drawing-v4-delta-holds.test.ts` case 4); only a stale comment in `details-march.tsx` still names it. "Walk ▾" is its home now. |
| C4 | Controller | Chip order | Side · Plus (+1…+4) · Groups (standard, then own on the guest's side, then "＋ Group") · Roles (the event's offered roles in the couple's words). Chips never move on a tap. |

## § 3 · Builder steps (Opus, after the owner's OK)

1. **Rule 0 again** on a fresh worktree of `origin/main`: re-read the anchors in § 1, `gh pr list --state open`, and the fix-guests-arrival branch.
2. **Grammar** (`guest-add-queue.ts` › `typedDraft` / `withPicks`): `#<standard label>` sets `groupCategory`. Tests go in `guest-add-queue` / `guest-parse` beside the files.
3. **Chip model** (pure, in `lib/`): `addWordChips(picks, draft, ctx)` returns the ordered chips with `{key, label, kind: 'side'|'plus'|'category'|'group'|'role'|'door', on}`. `on` = the final draft has it (typed or picked). Also `tapWordChip(picks, rawLine, chip)` returns the next `{picks, line}`. A one-of kind swaps, a lit chip goes dark, and a chip lit by a typed word takes that word out of the line. Unit-test both.
4. **`AddWordChips`** (`search-add-card.tsx`, replacing `AddCardPicks`): the preview line (`typedGuestPreview`, always naming the side) + `ActionButton` brand main "Add" (disabled while the preview needs a last name). Under it, one row of `chipClass` chips, scrolling sideways on a phone and wrapping to two lines on desktop. "＋ Group" swaps the row for the shipped new-group strip; the new group comes back lit.
5. **ThumbRow slot**: an optional `above` on `ThumbField`, drawn in the row's glass, riding the keyboard. Guests passes `AddWordChips` while `searchAddMode` is `add` and writes are on. Motion: Quick 200 rise and fade, Settle; reduced motion means no rise.
6. **Delete from `guests-screen.tsx`**: the no-match title and paragraph, `AddCardPicks`, Clear, the in-box `AddPreviewLine`, `TypedWays` and its "Add another way" label. Keep `PeopleHits` (drop its footnote) and the `data-search-none` pin target. Move `data-search-none` onto the word bar, or point `lib/search-pin.ts` at it, so the pin still has a target.
7. **Remove the drags** (owner ruling 10 Dec):
   - In `components/search-add.tsx`, delete `SEARCH_ADD_DRAG_PX`, `SEARCH_ADD_DRAG_FOLLOW_PX`, `searchAddDrag`, and `useSearchAdd`'s `dragged`, `drag` and `forget`. `asked` becomes `mode === 'add' && matches`, and `mode` becomes the ruled mode alone.
   - In `components/thumb-row.tsx`, delete the "👉 THE DRAG" block (`dragAt`, `dragProps` and its spread on the box, the drag's `focusSearchNow`) and every `searchAdd.forget()` call.
   - Rename `ThumbField.dragAdd: { kind }` to `addKind?: ReactNode`. It is still drawn only while `searchAdd.mode === 'add'`. Update Guests (`guests-screen.tsx`) and March (`details-march.tsx`) to pass `addKind`.
   - Drop "drag" from every comment and hint that names it (e.g. the `guests-screen.tsx` header "drag it right to add", the `details-march.tsx` "drag right adds a walk" note, and the `add-kind-pick.tsx` doc).
   - **The two hint lines that teach the drag go.** Guests: `guests-screen.tsx` › "Drag the box right to add a guest" (`data-search-add-hint`). March: `details-march.tsx` › `marchBoxLine` "Drag the box right to add a walk". Delete the search-mode line in both, with no replacement words: the 🔍＋ icon already says the box adds. March keeps its add-mode preview line ("→ … · end of Groomsmen" / "Nobody called … is out of the march"). Also fix the stale "＋ Add a walk ▾" comment.
   - Out of scope: the messages compose box's "drag right to whisper" (`messages/[threadId]/page.tsx`, supplier twin). It is not the search bar and stays.
   - **Do not touch** `search-add.module.css`, the `SearchAddIcon` markup or `searchAddMode` / `searchAddPress` / `searchAddHeld`: the morph and the tap stay exactly as shipped.
8. **Group Done** (`guest-group-picker.tsx`): a sticky head row "Group" + `ActionButton` main "Done" (same `close()`), and the old foot row goes. The body gets `max-height` = the room above the keyboard and bar (`readKeyboard` / `subscribeKeyboard`) and `overflow-y: auto`. Keep `revealAboveChrome` for the head row.
9. **Guards**:
   - Update `search-or-add.test.ts`, `one-enter-adds-one-guest-at-once.test.ts`, `the-phone-guest-list-is-frame-2.test.ts`, `the-filter-sheet-only-filters.test.ts`, `lib/a-search-pins-its-first-result.test.ts` and `lib/help-and-features-share-one-search.test.ts` where they name the removed pieces.
   - **`lib/a-search-that-adds-shows-add.test.ts` loses its drag cases**: the whole "9 · drag the box right to add, back left to search" test and the `searchAddDrag`, `SEARCH_ADD_DRAG_PX` import. Its other cases (the icon, the tap, the hold, Enter, the ✕ in every add state) stay. Add a case that **the box has no drag**: no `searchAddDrag`, no `onPointerDown`/`setPointerCapture` on the box in `thumb-row.tsx`, and no `dragAdd` anywhere.
   - Add a case that **`search-add.module.css` is unchanged** (a short pin on its morph keyframes / `data-mode` rules), so the morph is held.
   - **March still adds a walk by Enter and by ＋** (controller, 10 Dec): pin `onAdd: addTypedWalk` on March's field, and the ThumbRow's Enter path (`onAddKeyDown` → `adds?.onAdd`) and icon press (`searchAddPress` → `add.onAdd`) for any field with `onAdd`. Also pin that `addTypedWalk` still runs the tray's own move (`planMove` from 'out').
   - No hint line names a drag: no "Drag the box right to add" anywhere under `app/dashboard/[eventId]/guests` or `launch`.
   - `guests/_components/drawing-v4-delta-holds.test.ts` case 4 ("the box drags right to add a walk") becomes "March's box adds a walk by its ＋ and Enter, `addKind` = Walk ▾". The `planMove` checks are kept.
   - Add a guard that **the group list's Done is in its head row** and one that **no no-match paragraph returns** (the word count of the add state).
10. **Words**: no new copy beyond "Add", the chip words and the preview line. Use brand word rules; never "vendor".
11. **Proof** (design-and-wiring § E): 375 px light + dark with the keyboard up and down, desktop, side by side with this drawing's boards. Walk the box: type a new name, tap each kind, type `+1` (its chip lights), use ＋ Group, Add twice (chips stay lit), use writes off (no word bar). Drag the box sideways on Guests and on March: nothing happens, and the page does not scroll sideways. On March, add a walk by Enter, by ＋, and by "Walk ▾": each lands at the end of its own section, with Undo. Watch the 🔍＋ → ＋ morph on a no-match name and on a tap of 🔍 over matches: it is as shipped. Then open a guest card's Group list with the keyboard up and with 10+ groups: Done in sight. Run `pnpm preflight` from `apps/web`.
12. **Changelog** fragment with `SPEC IMPACT:` for DECISION_LOG rows (P1–P3, C3, and R1 retiring the 20 Nov Guests redesign pick 1, March's drag included; R2 keeping the morph), and the corpus prototype note that this supersedes B2's four pickers and A2's foot Done.

## § 4 · Not verified

- **Not measured on a real phone.** The keyboard height (≈ 291 pt on iPhone, drawn 252) and the room left for the Group list body are estimates. The builder measures them.
- **"Done hides" was not reproduced in a browser.** It is traced from the code: the in-flow list, the box pinned to the bar, and the foot row. The owner's "sometimes" fits a list whose length depends on the group count.
- **Not checked:** whether `+VIP` resolves on every event type (`roleWordFor` needs `vip` in the offered roles; bare `vip` always works). The chip shows only offered roles.
- **Not checked:** the guest card's own Group list placement on desktop (inspector column). The pinned head row should hold there too.
- **Not checked:** how many own groups a real couple has. The chip row scrolls, so the count does not break it.
- **Not checked:** whether any other screen passes `dragAdd` (grep at `ba16f5025d` found only Guests › List and March).
- **No product code was written.** The drawing has not been seen by the owner yet.

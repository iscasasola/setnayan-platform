# Seat plan: Done, no Undo, and Clear this table (plan only)

Drawing: [`index.html`](index.html). Fable-style plan for an Opus build after the owner's OK. No product code in this PR.

**The ruling.** Owner, 10 Dec 2026 (Setnayan-specs DECISION_LOG 2026-12-10): seat changes wait until the couple taps **Done**, and **Undo is removed**. Add **Clear this table**. (It replaces the owner's earlier "apply in real time with Undo, no Done"; the pick is the ruling.)

**Extends (read on `origin/main` @ 3a1543ab10):** `seating-editor.tsx` (`doneEditing`, `unseat` + `pushUndo`, `undoAutoRun`, `writeLayoutNow`, the lock's `beforeRelease`), `seating-frame.tsx` (`SaveStatusChip`), `seat-plan-phone.tsx` (the lasting Undo toast, the seat-step Undo line), `seat-list.tsx` (the table's People sheet), `seat-tap-menu.tsx` + `lib/seat-plan-tap-menu.ts` (`tapMenuFor`, People step), `seat-arrange-preview.tsx`, `use-seating-lock.ts`, `use-seating-live-refresh.ts`, `guests/_components/undo-store.ts`. Tap-menu drawing: PR #8920 (final @ c16405b367; the tap menu itself is built and on main).

## 1 · Exists · missing · delta

- **Exists.** Done at the top right of the tool row; it saves the *layout* (tables, room, booths, signs) and gives the lock back. A chip counts *layout* changes ("N unsaved"). Seat changes save at once, each with a 6 s Undo; bulk runs (accepted Auto arrange, Seat everyone again, Clear all seats) carry a lasting Undo. Leaving writes the unsaved layout (`beforeRelease`, 5 Dec walk fault 1).
- **Missing.** Seat changes waiting for Done. A way to drop unsaved changes. Clear this table.
- **Delta.** One pending list for seat changes, joined to the layout's; the chip counts both; Discard changes replaces every Undo; Clear this table in the People step.

## 2 · The picks (owner = changes what a couple can do; controller = look or build)

| # | Question | Pick | Who |
|---|---|---|---|
| 1 | Where Done sits | Where it ships: top right of the tool row, phone and computer. Gear steps aside while editing (shipped). | Controller |
| 2 | What shows while unsaved | The shipped chip, counting layout + **net** seat changes ("3 changes"; moved away and back = 0); a dashed ring on each changed table; "not saved yet" in the count line. On a phone the chip keeps its words. | Controller |
| 3 | Leaving / closing without Done | Leaving in the app asks once: **Save** · Discard · Keep editing. Closing the app/tab keeps a draft on that device, offered back on return unless someone saved the plan since (then one line says they weren't kept). Lock still frees after 90 s. Replaces the 5 Dec "every exit writes" for the seat plan. | **Owner** |
| 4 | Auto arrange, Fill the rest, Seat everyone again, Clear all seats | **Join Done.** Keep their shipped preview / question; accepting puts the result into the pending list. Their lasting Undo goes. | **Owner** |
| 5 | What a co-host / coordinator / other device sees mid-edit | The last save only, with "Mara is editing. Her changes show here when she taps Done." No live count. Guests and the Event Hub see saved only; publishing stays its own step. | **Owner** |
| 6 | What replaces Undo | **Discard changes** (all), from the changes sheet, with one question (irreversible). No per-row "Put back" (that is Undo by another name). | **Owner** |
| 7 | Clear this table: where; locked seats | People step only: **More (⋯) on the table's tap menu** and **the foot of its People sheet**. Locked seats stay. No question first (waits for Done). Hidden when every seat is locked. | **Owner** |
| 8 | Spaces (venue plan, same editor) | No change: no guests there; layout already waits for Save/Done. | Controller |

Also drawn: a partial failure on Done keeps the edit and the failed changes, with the reason and Try again (never a ✓); Done's words stay "Saved. Others can edit the plan now."; ⌘S saves without giving the plan back.

## 3 · For the builder (Opus, after OK)

1. One pending list in the editor for seat writes, drawn by the existing `applyGuestOpt` overlay; every seat call (`assignGuest`, `unassignGuest`, `swapSeats`, `swapTableOccupants`, `assignGroup`, `seatRoleAtTable`, `toggleSeatLock`, `lockAndFill`) adds to it instead of writing.
2. Done (and ⌘S, and Save in the leave sheet) sends the list in order through `useSeatingWrites()`, then the layout (`writeLayoutNow`), then `lock.release()` (Done only). **No new server action** (the cap). If one round trip per change is too slow for a big list, extend an existing action with an `intent` (as `autoArrange` does for `clear`), not a new export.
3. Net count: compare each guest's pending seat with the saved one; add the layout count.
4. Remove the seat plan's Undo: `pushUndo` in `unseat`, `undoAutoRun` + the lasting toast, the seat-step `StatusLine` Undo. `undo-store.ts` stays (the guest list uses it).
5. Changes sheet (house `Sheet`; side panel on a computer): read-only list, newest first, a bulk run as one row; Discard changes → one confirm → drop the list and the overlay.
6. Bulk runs: Accept / Seat everyone again / Clear all seats put the engine's result into the list (preview and question unchanged). Check `acceptArrange` / `autoArrange` (intent `clear`) can be replayed on Done or return their moves for the list.
7. Leaving: the lock's `beforeRelease` stops writing silently; in-app navigation raises the leave sheet; `pagehide` stores the draft (event id + the plan's last-saved stamp) on the device.
8. Clear this table: new `clear-table` in `lib/seat-plan-tap-menu.ts` (People step, under More, so the menu gains More there) and a foot button in the table sheet (`seat-list.tsx`); it adds an unseat of every not-locked guest at that table to the list; toast "Table 4 cleared · 8 to seat · 2 locked stay".
9. Guards to move with it: `the-bulk-undo-stays-and-clears-the-tray.test.ts` (retire or rewrite), `the-tap-menu-stands-on-the-plan.test.ts` (People step gains More), the 5 Dec leave-writes test; add one that a seat change makes no write before Done.
10. Ugat: no new table or route; the map is unchanged.

## 4 · Not verified

- The live plan was not opened; prod untouched. The drawing is built from reading code on `origin/main`, not from a walk.
- Whether `acceptArrange` plans can be replayed later (step 6) was not checked in depth.
- PR #8920 (the tap-menu drawing) is still open on GitHub, although the tap menu it drew is built and on main.

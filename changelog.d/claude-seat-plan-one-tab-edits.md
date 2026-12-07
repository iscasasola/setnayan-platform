## 2026-12-07 · fix(seating): the same person in two tabs or devices never has two editable seat plans

The owner asked to "double check and finish all that we need for seat plan". The audit found this hole: the editor lock is keyed by **person**, so a second tab, or the phone beside the computer, asked `acquire_seating_editor_lock`, heard `refreshed` ("already yours") and went to editing too. Both windows were editable and neither followed the other, because the live refresh listens only on a view-only surface. Each window saved over the other. The live-refresh hook's own header called it a "known gap".

- **One editable window per person.** Each open of the plan gets its own id (never `sessionStorage`, because "Duplicate tab" copies it). While it edits, it publishes when it claimed the edit, using the **server's** time from the acquire answer, so a phone and a laptop whose clocks disagree still agree on the order. The person's other windows hear it two ways:
  - on presence, for another **device** (the plan's existing `seating-presence` channel, no new socket);
  - on this browser's own `BroadcastChannel`, for another **tab** (instant, and it works without the socket).
- **The newest claim keeps the edit.** An older window:
  - writes what it had not saved first, through the same `beforeRelease` path as Done and leaving, still under the person's lock;
  - drops to view-only and does **not** release the lock row the newer window holds;
  - follows the newer window live, like any viewer.
- **It says why.** The steps' status line reads "you're editing in another window". The plan says "You're editing the seat plan in another window. Tap the plan to edit here instead." In the Maker it says "Tap Edit at the top" instead. The 3D room's card says "You're editing in another window" with **Edit here**, not "<your name> is editing · Take over".
- **A touch takes it back.** In that window, a touch or a step's pick asks for the edit again (it comes back `refreshed`, now the newest), and the other window steps back the same way.
- **Nothing is missed on the way out.** When a window lets the edit go (it stepped back after its writes answered, tapped Done, or closed), the window still open reads the plan once (`lock.windowsLetGo` → `useSeatingLiveRefresh`'s new `readAgain`). An editing plan keeps every unsaved move where it is drawn.
- **Co-planners are not misled.** A person with two windows now has two presence entries. `nextPeers` reads the entry that holds the edit, so a partner keeps the holder's live heartbeat. Without this, they would be offered a false "Take over" 90 s later.
- **Files:**
  - new pure module `seating-other-windows.ts`
  - `use-seating-lock.ts` (the window's claim, the two ears, the step-back, `why: 'elsewhere'`)
  - `use-seating-presence.ts` and `seating-presence-peers.ts`
  - `use-seating-live-refresh.ts`
  - `seating-editor.tsx` (wiring, touch, words)
  - `seat-room-link.ts` and `room-view-tools.tsx`
  - `lib/seat-plan-steps.ts` (`SEAT_EDITING_ELSEWHERE`, `seatLockWords('elsewhere')`)
- **Guard:** `the-same-person-edits-in-one-window.test.ts`.
  - It drives two windows (laptop, then phone, then a touch back, then Done) and 300 random sets of up to five windows. Exactly one is left editing: the newest claim.
  - It also drives the presence and channel readers, the merge, and the co-planner's read.
  - It reads the hook's step-back (writes first, no release) and the editor's wiring.
  - Sabotage was seen red three ways: no step-back; a step-back that keeps the lock id (closing it would release the newer window's lock); and a co-planner reading the first entry.
  - `the-room-says-its-controls.test.ts` now also expects the room's `elsewhere` flag.
- **Not changed:** the lock RPCs and table (no migration), and no new server action. A narrow race remains: closing the editing window, then touching the other one within the moment its release is in flight, can re-take a row that the release then deletes. The next heartbeat then drops that window to view-only. This was already possible between two windows before this change.

SPEC IMPACT: None. This enforces the locked "ONE editor at a time per event" lock (owner 2026-06-13) for one person's own windows. No product decision changed.

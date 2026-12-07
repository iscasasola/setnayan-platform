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
  - After review it also drives the late step-back (the woken laptop, the first newer claim, a device clock 10 minutes fast) and the loss of the lock. Sabotage was seen red five more ways: a step-back that always writes; a heartbeat `lost` that keeps the claim; a refused write that keeps the claim; an editor that keeps the dropped moves marked unsaved; and "free" keeping the person's own name.
  - `the-room-says-its-controls.test.ts` now also expects the room's `elsewhere` flag.
- **A window that was away writes nothing over newer saves.** Say the laptop has a dragged table it has not saved, and its lid is shut. The phone opens the plan, moves that table and saves. Later the lid opens. The laptop now steps back, but it no longer writes its old unsaved moves. Before this fix, those moves went out under the same person's lock: the server took them, and the phone's saved table jumped back with no message. Now:
  - the laptop checks how long ago the phone claimed the edit, on the server's clock. It measures from the first newer claim, never the newest, so a third tab opened a moment ago cannot hide a 20-minute sleep;
  - if that was more than 45 s ago (`HEARD_LATE_MS`), it writes nothing. The editor drops its unsaved moves, reads the plan once, and says so: "You're editing the seat plan in another window. This window was away while you edited there, so its N unsaved changes were not kept."
  - if it heard in time (a second or two when awake), its unsaved moves are handed on and written first, as before.
- **A window that loses the lock withdraws its claim.** Before this fix, a window that lost the lock (a heartbeat said `lost`, the server refused a write, or the lock answered `held_by_other`) kept announcing that it held the edit. So the person's other window said "you're editing in another window" while a co-planner actually held it, and never showed their name or "Take over". An old heartbeat answer for a lock the window no longer holds now changes nothing.
- **Your own name is never shown as the holder.** Done, stepping back, and the "free again" change now forget the holder name. Before, the 3D room could say "<your own name> is editing · Take over".
- **Not changed:** the lock RPCs and table (no migration), and no new server action. A narrow race remains: closing the editing window, then touching the other one within the moment its release is in flight, can re-take a row that the release then deletes. That window's next write or heartbeat then drops it to view-only and withdraws its claim. This was already possible between two windows before this change. A table delete still waiting out its Undo window in a window that was away is written by its own timer, as it was before.

SPEC IMPACT: None. This enforces the locked "ONE editor at a time per event" lock (owner 2026-06-13) for one person's own windows. No product decision changed.

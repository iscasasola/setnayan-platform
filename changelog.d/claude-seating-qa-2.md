## 2026-12-16 · fix(seating): a save gives up cleanly, the guest's plan draws the real chairs

Follow-up to the seating QA walk (#9126): the three defects it found and left. Each has a guard test that was seen red first, and each was walked at 390×844 touch and 1440×900.

- **Done no longer stands on "Saving…" for ever.** A request the signal swallowed does not fail, it hangs, and Done waited on it with no end. Every write Done sends (each seat change, each layout step) now waits 20 seconds for its answer; then Done says "Couldn't reach Setnayan — check your signal and try again." with Try again. Nothing is marked saved without an answer: the change stays in the list, in the chip's count and in the draft kept on the device, and the lock is kept. The request that was given up on is not sent a second time while it is still out: Try again reads its own answer first, so a trade can never land twice. `lib/seat-save-gives-up.ts`, `sendWaiting` / `saveAll` / `writeLayoutNow` in `seating-editor.tsx`. Guard: `lib/a-save-that-never-answers-gives-up.test.ts`.
- **The guest's plan draws the chairs a table has.** A round of 12 set to 10 chairs drew 12 on the event hub's "Your table" plan and on the Prints thumbnail (`seatPlanPreviewSvg`). It now leaves out the chairs taken away; the chairs left stay at their own seats, so no seat number moves. The guest's 3D room and the couple's 3D room were checked and already drew the real count; the guest's 2D map draws no chairs. `lib/seat-plan-preview-svg.ts`. Guard: `lib/the-guests-plan-draws-the-chairs-a-table-has.test.ts`.
- **The room's name is no longer under the 2D | 3D | Grid switch.** At 1280–1440 the room is centred and its top-left corner, where the name and size are written, stood under the switch. The name now steps clear when the two meet and stays in its corner otherwise (a phone is unchanged). `lib/room-name-clears-the-switch.ts`. Guard: `lib/the-room-name-clears-the-look-switch.test.ts`.

Five guards that pinned the old call text were re-aimed to the timed calls. No migration. No new server action. No email.

SPEC IMPACT: None. Bug fixes inside shipped seating behaviour.

## 2026-12-10 · feat(event hub maker): Done + ✕ close, the seat plan's concept; Undo and History go

Owner, 10 Dec 2026, verbatim: *"on seats and event hub maker. they should have the same concept"*, *"done and the back has the question"*, *"maybe an X button instead of back button? Done will not leave the screen?"*, *"will not exit"*, and on the drawing (PR #8962 @ `cba6b82831`): *"Yes, build both"*.

- **✓ Apply is now ✓ Done**, with its word and count on the bar ("Done, 3 changes"). It opens the same sheet ("Ready for guests" / "Done needs …"), whose Done puts the changes live and **never leaves the screen**. The ◆ purchase words move with it ("Get the full Event Hub and finish", "Done without the ◆").
- **✕ replaces the shipped ‹** in the same spot and still closes to the event's Today. When Done has a count it asks first, through the seat plan's one shared piece (`components/leave-ask.tsx`): **Save** keeps the changes in the draft and closes, **Discard** takes the draft back and closes once that landed, **Keep editing** shuts the sheet. When ◆ changes wait, the question adds one line. With nothing waiting, ✕ closes at once. A phone's or a browser's Back asks the same (`lib/use-back-asks.ts`, a guard entry that sits under every layer, so closing a sheet never asks).
- **Undo and the History list are gone from the whole Maker:** ⚙'s History group, `hub-history-sheet.tsx`, the undo runner (`lib/maker-undo-run.ts`), the bar's hidden step back, the scene line's Undo, the Wedding March toast's Undo and the "What guests see" sheet's ↺. The server's `undo` and `history` intents are retired. **Discard changes** is the way back: ⚙'s row (was "Restore what guests see") and the Done sheet's foot, asked once.
- Every couple-facing Apply / Undo / Restore in the Maker and its guides says Done / Discard changes.
- 🔒 `launch/_components/the-maker-is-done-and-close.test.ts` (Done never navigates; no Undo or History control anywhere in the Maker; ✕ never leaves with changes waiting without asking; Back asks, and closing a layer doesn't). Every guard was sabotage-checked red.

Builds on the seat plan's shared piece (`430fdcea2d`, branch `claude/seat-plan-done-build-275d87`): merge that first.

Not done here (a named follow-up): the undo journal (`lib/maker-drawn-undo.ts`) and the draft's stored `history` stay, now unused for stepping back; removing them and their callers is its own change.

SPEC IMPACT: DECISION_LOG row 2026-12-10 "EVENT HUB MAKER: DONE + ✕ CLOSE, NO UNDO". It reverses the 9 Nov "↺ BECOMES A HISTORY LIST · APPLY STAYS" (Apply → Done, History removed) and amends 20 Nov "ONE TOOLBAR, FULL SCREEN" (6) (‹ → ✕).

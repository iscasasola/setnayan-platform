## 2026-12-15 · fix(seat plan + problems): a table tap on the Guests Plan is a tap, and the tap watcher sees its answer

Live (Admin › App performance › Problems): "Table N — drag to … button on the guest list — tap did nothing", 18 times since 6 Dec, came back twice.

- **The watcher misfired.** The Plan answers a table tap when the finger lifts (`pointerup`: the table is picked, or let go). React draws that before the browser sends the click. The tap watcher (`lib/telemetry/fault-observer.ts`) only started looking at the click, so it missed the answer and filed the tap as dead. Reproduced in Chromium with a phone tap: main files `DEAD_TAP "Table N — drag to …"`, this branch files nothing. A button that really does nothing is still filed.
  - The fix: the watcher now also looks from the press (`pointerdown`, capture phase) on the same button. A change near it between the press and the click counts as the tap's answer (`answeredDuringPress`).
  - The 4 Dec fix (commit e18f60c2, the first touch takes the editing lock) only helped the first tap, because the lock request is a network call the watcher counts. Taps made while already editing still came back.
- **A finger's tap on a picked table is a tap.** A picked table answers a press with a drag, and that drag started after 4 px of travel, for a finger too. An ordinary thumb tap wobbles more than 4 px, so it moved the table a hair instead of letting it go. A finger's drag now starts past 8 px, the slop a table tap already has (`pressIsDrag`, `lib/seat-plan-engine/pick-under.ts`). A mouse keeps 4 px.
- **Guards:** `lib/telemetry/an-answer-on-the-press-is-an-answer.test.ts`, `lib/seat-plan-engine/a-finger-tap-on-a-picked-table-is-a-tap.test.ts`.

SPEC IMPACT: None. No words, layout or saved data change.

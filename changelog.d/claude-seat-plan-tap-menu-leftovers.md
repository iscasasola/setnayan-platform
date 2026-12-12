## 2026-12-12 · feat(seat plan): the tap menu's leftovers: "1 of 2", the computer keys, a custom booth's name in 3D

The rest of the approved tap-menu drawing (PR #8920, approved 9 Dec 2026), from the list #8954 left as not built.

- **"1 of 2" and What is here.** When the tap that picked a piece had more of this step's pieces under it, the small menu's name line says where the pick stands ("1 of 2"). Pressing it opens "What is here", a short list in the house sheet. A row picks that piece, the same way a tap would. Tapping the same spot again still walks to the next piece. The names come from Find's one list of what the plan draws (`planPieces`). A pick made any other way (Find, the rail, another spot) shows no count.
- **The computer's keys** on the 2D plan:
  - **R** turns the picked table by 45°, where its menu has Turn (the Tables step).
  - **/** opens Find, which follows the step.
  - **Tab** and **Shift + Tab** pick the next or previous of the step's own pieces and bring it into view. They work only while a piece is picked and nothing on the page holds the focus, so Tab still walks the buttons everywhere else.
  - Esc and Delete work as before.
- **A custom booth prints its own name in 3D too** (owner, 9 Dec 2026, decision 3). The 2D plan and the A3 print already did. The 3D board now reads the same `boothPresenceLabel`. A custom booth's board has no "Your supplier here" line, because it links to no one.
- **Not built, said plainly:**
  - **Arrow keys (move by 0.1 m or 0.5 m).** A drop runs through the drag's own release (the drop check, the slide to a free spot, the joins and the room-part rules). Doing that from a key safely means first moving that release into one function the keys and the pointer share. That is its own change.
  - **Chair taps in People.** Superseded: the owner's 10 Dec switch made People the list and the open table (2b, #8997), so the 2D plan no longer seats (`people-is-the-list.test.ts`).
  - **The rail footer** (PLAN § 7.1): nothing to fix. On `main` the left rail has no count footer any more (lab at 1024 px), so nothing lies on a table's row.
- **Proof:** `build-sessions/seat-plan-tap-menu-leftovers-2026-12-12/` (390 and 1440, light and dark; the dev lab, sample data).
- **Guard:** `lib/seat-plan-engine/the-tap-menu-leftovers-are-built.test.ts`. Each of its three sabotages was seen red.

SPEC IMPACT: None. It builds decisions already in the corpus (DECISION_LOG 2026-12-09, #8920).

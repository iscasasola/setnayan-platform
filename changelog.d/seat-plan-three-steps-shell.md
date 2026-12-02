## 2026-12-02 · seat plan in three steps: the shell (Room · Tables · People)

The owner approved the seat plan drawing on 2 Dec ("i approve the seatplan design"). The drawing is specs `prototypes/seat_plan_simple_2026-12-02`. This is PR A of four (shell · Room · Tables · People).

- **Steps strip under the Guests › Seats top row:** "For the Reception" (the chapter the plan is for), then Room · Tables · People, with a ✓ on each finished step. Below it sits the step's one line, which says only what is happening (its counts come from the editor itself, not a second reader).
  - Each step moves only its own kind of thing. A press in the wrong step says where to go, with a "Go to …" button (`lib/seat-plan-steps.ts`, tested).
  - In People, a press on a table opens that table's people.
- **Editing starts on the first touch:** the lock is taken by itself (also when a quiet peer's lock can be taken over). **One edit control:** the top row's **Done**, drawn only while editing. It saves whatever is not saved yet, then gives the lock back (`useSeatingLock().release`).
- **The view keeps ONE door:** the row's View ▾. Picking List there is the People step. 3D says it is for looking.
- **⚙ and Share replace the ⋯** in Guests › Seats.
  - ⚙ holds who sits together, the suggest switch, what guests see and the walkway.
  - Share holds the prints.
  - The thumb row's menu follows the step:
    - Room: Room size and parts.
    - Tables: Table.
    - People: Auto arrange and Clear all seats.
- **Chapter title:** read in the page's same single read as the no-seat list (`readSeatPlanChapter`).
- Spaces venue mode is unchanged (`stepsOn` is Guests-only).

SPEC IMPACT: None. This builds the approved drawing; the rulings are already in DECISION_LOG "THE SEAT PLAN IS ONE ROOM IN THREE STEPS".

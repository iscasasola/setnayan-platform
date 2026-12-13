## 2026-12-10 · docs(seat plan): People in List view: tables left, guests to seat right (drawing)

Drawing only (`build-sessions/seat-plan-desktop-people-2026-12-10/`). It is the owner's "simplest version" of today's List view: each name shows in one place.
- The table cards are on the left (the "To seat" card goes). Pressing a card opens it in place, with a small 2D plan of the tables that lights where this table is.
- The guests still to seat are on the right, with one search (search also finds seated guests, with their table). On the phone they sit in the bottom tray.
- Seating is a tap or a drag onto a card. +1s come along on their own ("Miguel + 2 seated at Table 10"); a question shows only when the table can't hold them all ("Seat Miguel + 1" / "Pick another table").
- The seating priority leaves every row and shows only on the picked guest's bar, as "Priority 4 ▾".
- One bar, Room · Tables · People · 3D, replaces the List · 2D · 3D switch and the steps bar. People has no left rail; Room, Tables and 3D keep it. Their side columns are read-only: tapping a name lights where they sit.
- Seated rows lose the Move button: pressing a seated name picks them. The picked bar is one line, "Seating Tess Lim — tap a table".

Eleven states, at 1280 and 375, light and dark, with 1440 for the full state and one 2D frame. No app code.

SPEC IMPACT: None yet. The build will need a DECISION_LOG row covering:
- the right column drops its seated sections, "Only unseated", the "unseated" word and the P4 chip; priority moves to the picked bar;
- the bottom search pill goes on a computer;
- one bar Room · Tables · People · 3D (no ticks; opens on the first step not done); the rail leaves People; Tables and 3D side columns become read-only; Move leaves seated rows;
- the +1 question shows only when the party doesn't fit.

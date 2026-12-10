## 2026-12-10 · docs(seat plan): People in List view: tables left, guests to seat right (drawing)

Drawing only (`build-sessions/seat-plan-desktop-people-2026-12-10/`). It is the owner's "simplest version" of today's List view: each name shows in one place.
- The table cards are on the left (the "To seat" card goes). Pressing a card opens it in place.
- The guests still to seat are on the right, with one search. On the phone they sit in the bottom tray.
- Seating is a tap or a drag onto a card, plus a new "Bring Miguel's +1s?" question.

Nine states, at 1280 and 375, light and dark, with 1440 for the full state. No app code.

SPEC IMPACT: None yet. The build will need a DECISION_LOG row covering:
- the right column drops its seated sections, "Only unseated", the "unseated" word and the P4 chip;
- the bottom search pill goes on a computer;
- a +1 unit may be split when seating.

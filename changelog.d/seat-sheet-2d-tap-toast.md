## 2026-12-04 · fix(seat plan): People step — a 2D table tap raises its sheet; the toast and Undo sit over the sheet

Walkthrough of #8695 on setnayan.com, two FAILs fixed:

- A table tap on 2D in the People step now raises that table's sheet: on a computer the hub's press records the tap for `runTap`; on a phone the table key is added after the List is drawn, so `SeatList`'s doorbell rings.
- The Move here / +1 / Seat all toast and its Undo now stand on `<body>`, over the full-screen table sheet, instead of behind it in the thumb-row slot.

SPEC IMPACT: None

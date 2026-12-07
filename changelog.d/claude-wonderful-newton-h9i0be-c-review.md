## 2026-12-07 · fix(seat plan): door words stay on the paper, loose chairs face one way, round booths print at their width

Three things a review of #8780 found, fixed before it ships.

- **A door's word no longer prints off the edge of the A3 sheet.** A Service door on a side wall prints its word outside the wall, beside the door. On the left wall that put "SERVICE" about 3 mm from the paper's edge, and an office printer cannot print that close, so the sheet read "ERVICE". On the right wall the word ran into the names column beside the plan.
  - The page now keeps room beside the plan for these words, and only as much as they need. A plan with no side-wall door is laid out exactly as before.
  - The same room covers a front-wall door right by a corner, whose word prints centred above it.
  - A new test checks that no word on the sheet starts inside the paper's margin and that no door word reaches the names column.
- **A loose chair now faces the same way in 3D as in 2D.** 2D draws its back as its thick top edge, toward the stage. The 3D chair had its back to the far end of the room. A chair cannot be turned yet, so the couple had no way to make the two views agree. The 3D chair now turns to match 2D, and a test ties the two views together.
- **A round booth prints as a circle across its width.** This is the booth's one "Across" size, the circle the 2D editor draws and keeps tables clear of. The print used the longer of width and length, so a 2 × 4 m buffet line set to Round printed as a 4 m circle over its neighbours.

SPEC IMPACT: None. These bring the 3D view and the print in line with what 2D already saves, per the approved drawing `seat_plan_venue_parts_2026-12-05` ("the 3D view draws what 2D saves").

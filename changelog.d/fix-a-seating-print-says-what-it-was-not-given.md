## 2026-12-26 · fix(seating): a print says when you were not given the seat plan

- Somebody without the seat plan reads "Tables not shown — you were not given the seat plan." on the seating pack, the entrance chart, the blank sheet, the A3 plan and the check-in desk, not "No tables yet".
- Their guest list file has no Table column, and says that uploading it moves no seat.
- A guest list file whose Table cells are all empty changes no seat when two or more guests are seated; the preview says so, and the file's other changes still save.
- The guest card's ticket row shows its whole sentence to somebody who may not send, instead of cutting it off.

SPEC IMPACT: None.

## 2026-12-08 · fix(seat plan): a picked booth leaves the plan clear — "Pick a supplier" opens the list

The owner, on a real wedding's seat plan: "i cannot control the elements anymore. the whole seatplan is covered". A picked booth's bar drew the whole supplier picker open under it (every booked supplier as a row, then Stations, then Offerings), which covered the plan on a phone and most of it on a computer.

- **The booth's bar is one row:** its name and icon, **Pick a supplier** (or **Change** once a supplier is set), the shape, the size, Remove and Done.
- **The list opens on ask:** the same `BoothPickerPanel` (booked suppliers first, then Stations, then Offerings; the "No finalized suppliers yet" state and the already-placed filter kept) in the shared `Sheet`. A pick closes it and updates the booth through the same handlers (`setBoothVendor`, `setBoothType`, `setBoothOfferings`); Done and a tap outside close it; typing Offerings does not.
- **Guard:** `seating/_components/a-picked-booth-leaves-the-plan-clear.test.ts`.
- First and smallest piece of the seat-plan controls redesign; it does not pre-empt the drawing beyond collapsing the supplier list.
- No migration. No new server action. No email.

SPEC IMPACT: None. A fix to an already-drawn page (the booth bar keeps its steps; only the attached list moves behind a button).

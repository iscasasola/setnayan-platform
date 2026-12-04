## 2026-12-04 · fix(seats): a joined set is one row; the guests' 3D venue wears the serpentine's side (follow-ups to #8729)

Three follow-ups from the controller's review of #8729 (seat plan steps 5–6).

- **A joined set is one row in the place list.** "Tables · 5" listed a set of 3 long tables as three rows, all "Table 1", under a header that said "3 tables".
  - The list now reads the units (`seatPlanPlaceUnits` over `groupTablesIntoUnits`). Each set is one row: its name, everyone at it and its total seats ("14/20 seats · 3 tables joined"). A serpentine keeps its shape word.
  - Tapping the row picks the set. With a guest picked, the tap seats them in the set's first free chair on any piece, and a full serpentine grows a piece.
  - "Seat at… ▾" offers a set once, with the free chairs across all its pieces.
  - The plan still draws each piece's own badge (1A · 1B · 1C).
- **The guests' map names a set once.** The find-my-table, find-seat and seat maps drew the set's name on every piece. The name is now drawn once, on the guest's own piece when it is one of them (`wayfindingNamedIds`). "You're at" no longer says "Table 1 or Table 1".
- **The dashed "1" box is intended.** It is the lab's one supplier spot, the Lechon station booth on the left wall. The "1" is its numbered chip (owner 20 Nov, "Supplier spots · N"), and the dashed box is its metre footprint, drawn in the Room step's sizes. It is not a ghost; nothing changed.
- **The guests' 3D venue wears the serpentine's side.** `public_venue_scene` predates `serpentine_sides`, so the page and the live refresh now join it in by public id (`withSerpentineSides`, next to the booth join). Only serpentine pieces get it, and nothing else changes.
  - The room reads it through `venueSceneTable` and the shared `chairPlacements` / `serpentineChairSplit`. A both-sides piece seats 5 outside + 1 inside.
  - There is no migration, RPC, column or server action.
- **Lab:** `/dev/guest-venue-lab` draws the guests' own 3D venue on the joins lab's room (`?sides=one` for one side), building the scene the way the RPC answers it and running it through the shipped join. It uses no database and no action.
- **Guards:** `lib/seat-plan-place-units.test.ts`, 5 tests. Each was seen red on a sabotage: a set listed per piece, the map naming every piece, the scene dropping the side, the room's chair call ignoring it.

SPEC IMPACT: None.

## 2026-12-11 · feat(seat plan) 2b: the table picker, one open table, 3D from the table

Seat plan part 2b (spec #8979; drawings `phone-tables`, `phone-table-open`, `phone-table-open-2`, `phone-3d-from-table*`, `desktop-light`). No migration.

- **The table picker.** The dark bar's title ("Seating at Table 5 · 7/10 ▾") opens every table in one sheet:
  - one line a table: name, VIP, its fill dots in the group colours, seated/chairs;
  - a tap seats there; ▾ opens the table under its line;
  - with a guest picked (the card's Not seated, the bar's "Pick another table"): "Seat Lorna + 1 at…", and each table says "Seat 8", "2 free" or "Full" (dimmed).
- **One open table** (owner, 11 Dec: *"Just keep 1 so it will not be graphic intensive"*). The open table shows:
  - its chairs, with +1 and meal marks;
  - the Guests' map, with the table lit and the way in from the door;
  - See it in 3D;
  - the guest's "Find your seat" card in the Event Hub's words.

  Opening another table closes the first. A closed line draws only its dots.
- **3D from the table: look around, don't travel.**
  - The camera stands still at a seated guest's eye height, just inside that table's rim on the stage side, facing the stage (`tableEyeView`, `lib/seating-3d.ts`). A drag turns the head.
  - The 3D step shows "From Table 5", with "Drag to look around" until the first drag.
  - "See from Table 5" · "The whole room" switches between the two views.
  - The open table's small picture is the same room. A tap opens the 3D step; a drag turns it.
- **One live 3D room.** The room is drawn at one place, chosen by `roomHost` (`lib/seat-plan-room-host.ts`): the 3D step, the open table's picture, or nowhere.
  - Leaving 3D unmounts the room, which replaces R4's keep-alive.
  - Coming back shows the plan's poster at once.
  - The guest card's map closes the phone's open table and pauses the computer's 3D picture.
  - Held by `lib/one-open-table-one-3d.test.ts`.
- **A wide screen** (when the list and the tables both fit, measured on the step itself) shows:
  - the list on the left;
  - the tables on the right as tiles, with the bar's table open under them: the "Seating at" head, ✕ to take a guest off, the pictures and the card.
  - The dark bar and the guests rail step aside on this form.
- **Not in this PR:** dragging a guest onto a table on the computer (controller ruling Q4: last and cuttable; it is the next PR).

SPEC IMPACT: None. This builds the approved 2b scope (spec #8979; controller rulings 11 Dec) and makes no new decision.

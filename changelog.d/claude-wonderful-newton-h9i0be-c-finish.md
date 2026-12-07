## 2026-12-07 · fix(seat plan): the venue parts draw as themselves in 3D, in the guest's walk and on the A3 sheet

This finishes #8780 (part C of the six venue parts). Main had changed since the PR was written, so this catches it up.

- **Coffee tables and loose chairs now look like themselves.** The owner asked on 6 Dec to "allow to add … chairs, stand tables, coffee table (for hotels)".
  - In every 3D room, a coffee table is a low 1.2 × 0.6 m table on four legs. A loose chair is the same chair the room's tables use.
  - On the A3 sheet, a coffee table prints as a 1.2 × 0.6 m rectangle and a chair as a 0.5 m square.
  - Before this, both showed up as 0.8 m round, bar-height standing tables.
  - Each piece takes its size only from the engine's `floorPieceOf`. So a guest now walks around the whole length of a coffee table, and turning a coffee table (the next build) needs no change here.
- **The guest's walk now shows the saved doors and tunnels in place of the old Entrance.** The couple's 3D already did this. Before, a plan with a tunnel showed two tunnels at one door.
  - A door's own posts now block a guest as they walk.
  - In a room with saved parts, the old Entrance's invisible posts are gone.
- **A tunnel now always runs straight back from its door, even when it is short and wide.** A 6 × 2 m tunnel used to turn sideways, so one of its walls stood across its own door.
- **Words on the A3 sheet are no longer cut off or covered.**
  - A tunnel prints as two side walls with open ends, as in the drawing. It prints before the doors, so "MAIN" no longer hides under the tunnel's mouth.
  - When a door's word does not fit inside the door, it prints beside the door, outside the wall: "SERVICE", not "SERV…".
  - A part's word now shrinks to fit before it is ever shortened.
  - A tall, narrow part reads its word along its length: "SETNAYAN", not "SE…". Examples are a buffet line or a screen on a side wall.
  - Section names stay clear of the page header and of doors on the top wall.
- **The guest's map gets the sections and the truss from the one shared seat-picture reader.** This reader feeds both `/find-seat` and the hub's "Your table". A new test checks that the reader selects every column the map draws.
  - The drawing confirms the guest's map shows only the sections and the truss (parts 1 and 6). Doors, tunnels and standing pieces appear only in 3D and on the print.

Not done here:
- **Hall sections in 3D:** the drawing asks for them, as a dashed line or a low airwall plus the section names. That is the next 3D build.
- **The last few shortened words:** a word is still shortened when its part is too small to hold it at the plan's smallest size in either direction. Examples are a 1.5 m round booth and a 1.5 × 0.5 m side panel.

SPEC IMPACT: None. This builds the approved drawings: corpus DECISION_LOG 2026-12-05 "six venue parts" and 2026-12-06 "coffee table + loose chair". It closes that 6 Dec row's "still open: 3D / guest map / print drawing of the two new kinds". Adding the 6 Dec row itself to the corpus is a separate job.

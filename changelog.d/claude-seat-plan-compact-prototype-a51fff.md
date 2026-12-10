## 2026-12-10 · docs(seat plan): compact People prototype, phone + desktop (drawing)

Drawing only (`build-sessions/seat-plan-compact-prototype-2026-12-10/`): one HTML page you can press, with the phone (390 × 844) and the desktop (1280 × 800) side by side, light and dark.
- The phone seat plan is full screen with one header row: ✕ · Room · Tables · People · 3D · Done. The Guests | Seats toggle is dropped there.
- Each table is one line (name · chairs in group colour · "7/10"). All 12 fit with no scrolling: the room for tables grows from about 480 px to 684 px.
- Guests to seat sit in a tray that peeks and rises to half. Tap a name, then a table; or open a table and press "Seat here"; or drag.
- The open table shows the guests' map with the way in, the guest's "Find your seat" result on the Event Hub, and "See it in 3D".
- One list, two views: People draws the shipped Guests row, search and Show filter, with a new "No seat yet" option on. A third frame shows the Guests page with a quiet table tag on each seated guest; a tap opens People at that table.
- A second phone layout to compare (switch "Phone layout: A · B"). B is the Guests list with a small table bar at the thumb: tap a guest to seat them at the bar's table, tap a face in the bar to take them off.
- `README.md` lists every place it leaves the #8975 drawing, how the Guests row and the seat plan row differ today, A and B measured the same way, and six questions for the owner.
- Owner chose the direction (10 Dec): seating happens inside the Guests list. Layout B is now the design and the default; A stays behind a switch to compare. The desktop follows: the guest list on the left, the tables on the right, a click on a guest seats them at the open table.
- The guest card is drawn with one change: inside its Seat row a new line ("Table 5 · Seat 3", who they sit with, who else is at the table) opens seating at that table, above the Table dropdown, which stays; "Not seated" opens seating with that guest picked.
- Priority moves to the guest card (one row under the Seat line), since the design has no picked-guest bar.
- 3D (owner, 10 Dec): no travelling, just turning. The "From above · Walk in" switch is gone. From a table you sit at eye height and drag to look around; the 3D step shows the room from above and a drag turns it.

No app code.

SPEC IMPACT: None. A drawing for the owner to approve; no decision is recorded until then.

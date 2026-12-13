## 2026-12-08 · docs(seat-plan): drawing for one small menu on the piece you tap

A drawing for the owner's approval. No product code.

Owner, 8 Dec: "study the seat plan and make it easier to control and navigate the elements in the room, seats. maybe a small menu when tapped ... a button that says pick a vendor. so the buttons will be minimal when an element is selected."

- **Where:** `build-sessions/seat-plan-tap-menu-2026-12-08/` (`index.html`, `PLAN.md`, `now/`, `proposed/`, `src/`).
- **Now, measured** in the dev lab at 375 and 1440, light and dark: what a tap shows for every kind of piece, how many controls, and how much of the floor each card covers.
- **Three owner rulings of 8 Dec, drawn as decided:** the tools (Find, Fit, zoom, Add) sit at the top and the floor stays free; each step has its own controls (Room and Tables move and set pieces, People alone seats guests); the booth's wall of suppliers becomes one "Pick a supplier" button that opens a picker.
- **Proposed:** one small menu anchored to the picked piece, at most three actions then More; the tap menu as a table of step × kind; reaching a piece that lies under another; the menu leaving during a drag; a mini map; Find that follows the step; every state.
- **Six questions, all answered on 9 Dec** (`PLAN.md` § 5). Owner: a custom booth prints its own name in place of SETNAYAN; "Pick a supplier" lists booked suppliers only, then the two stations. Controller: no dim behind the small menu; a table's people open over the plan; a mini map only while part of the room is off screen; Find follows the step. The drawing is approved as revised.

SPEC IMPACT: None from this drawing PR. The build PR writes these DECISION_LOG rows first: a custom booth prints its own name (owner, 9 Dec); "Pick a supplier" lists booked only, then the two stations (owner, 9 Dec); the tools row on top in the seat-plan editor (changes "tools at the thumb" for this screen); controls scoped to the step (chairs answer in People, against the 1 Nov "2D is the room" ruling); the small menu and house rule K3; the Context Dock ruling of 17 Jul, part 1.

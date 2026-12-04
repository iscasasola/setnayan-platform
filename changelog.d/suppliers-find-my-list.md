## 2026-12-03 · feat(suppliers): Find and My list, the shopping-app Suppliers (PR 1 of 3)

Owner 3 Dec 2026, DECISION_LOG "OWNER APPROVED" (specs `prototypes/suppliers_simplest_2026-12-02/`, S1–S5 · S7 · S8 · E1–E3 · D1).

- **One switch, Find | My list.** "Suppliers ⚙" is the title row, the date · place line sits under it (with what waits on you, which opens My list), and the switch pins. It opens on Find. From 1024 px Find and My list sit side by side, so there is no switch there.
- **Find is the service-card grid.** A search box, an "All categories" pick and "N service cards · free on Jun 12", then the ONE service card face (`ServiceFace layout="mall"`). Only shops free on the date are drawn (`readCardRefusals` + `keepFreeCards`). A press opens the shipped grown card. "＋ Add to list" is the shipped `saveVendorToPicks`. The last row is "Add “…” yourself" (the shipped walk). A failed read says "Couldn't read suppliers", never an empty grid.
- **My list is the cart.** Grouped by category, one line per supplier: not asked · asked, waiting · quote in · pay the reservation fee · booked. A press goes where that supplier is next. A ★ puts one per category in your set (the shipped `event_build_picks`), with Undo. The checkout asks the ★ ones, or everyone not asked yet (the shipped `contactShortlistVendor`). The booked suppliers are the Booked row at the end (the shipped booked rows). Rows keep the unread count and "Taken on Dec 12".
- **Every old address still lands.** `?tab=shortlist` and `?open=<tile>` open Find (with that category), `?tab=budget` opens My list, `?tab=build|compare` open Builds (⚙ "Plan and compare builds", until PR 2).
- **Retired with the bench (owner 3 Dec: "retire the old bench in THIS PR").** The 1 Dec face, the bench and its bottom-search list, the desktop inspector (`?inspect=`), and the bench-only reads. The old list and the eight pieces only it mounted are deleted, along with its dev lab. Guard tests whose rule still applies now read Find / My list. Tests only about the old list's layout are retired. Waiting quotes and a supplier's lock proposal now sit above My list.
- Loading (E2) draws the Find in grey.

SPEC IMPACT: None. The drawing is approved and the build follows it. The README's six questions are built as the drawing chose them.

## 2026-12-05 · fix(seat plan): every table draws at one scale with the room, in 2D and 3D

Owner, 5 Dec: *"is the consistency of the tables correct? they seem not of the same proportion"* (walk fault 8).

- **Cause:** each table was stretched to a fixed footprint per type (`TABLE_FOOTPRINT_M`) over its drawn box, so the scale changed with the type and the seat count. One chair drew 0.39 m on a serpentine, 0.43 m on a Long banquet 6, 0.50 m on a Round 10, 0.58 m on a Round 10 set to 4 and 1.49 m on a Family-head 16 set to 4. The banquet-6 top drew 1.45 × 0.38 m.
- **Fix:** one scale from the one chair, `M_PER_PX = CHAIR_BOX_M / CHAIR_PX` (0.014 m a px), read by the editor, the floor boxes, the placement oracle, the print, the venue's own shapes (it replaces `PLAN_M_PER_PX`) and the 3D room. `TABLE_FOOTPRINT_M` and `metricScale` are gone; a table's footprint now grows with its seats (`tableFootprintM`).
- **Real tops:** banquet tops are 0.76 m deep, family-head 0.9 m, sweetheart 0.59 m, a square at least 0.9 m (`TOP_DEPTH_PX`). Round 10 top 1.43 m; Long banquet 6 top 1.90 × 0.76 m.
- **3D reads 2D:** `tableDims` and `chairLocalPositions` read the 2D table's top and chair spots at the one scale. The 3D seat is the plan's chair (`CHAIR_M`, 0.42 × 0.38 m).
- **Saved joined sets are laid again:** an old serpentine chain or banquet run would run into itself at the new sizes, so `relayJoinedSets` lays it again with the engine's own joins (`nextPiece`, `rectChainSnap`). It only touches a set that does not already sit right. The editor draws it at once and marks the pieces unsaved, so Save, Done or leaving writes them; nothing is written on load.
- Guards: `lib/seat-plan-engine/the-tables-share-one-scale.test.ts`, `lib/seat-plan-engine/a-saved-set-is-laid-again.test.ts`.
- **Looks different on saved plans:** positions are kept, sizes change. Most tables grow a little (Round 10 2.8 → 3.1 m wide with chairs; serpentine pieces ×1.42; banquets ×1.23). A table set to fewer seats than its type gets smaller (Family-head 16 set to 4: 5.8 → 2.2 m). Single tables that now touch show the usual overlap warning.

SPEC IMPACT: None (implements the owner's 5 Dec question in DECISION_LOG 2026-12-05 "SEAT PLAN WALK FIXES", fault 8).

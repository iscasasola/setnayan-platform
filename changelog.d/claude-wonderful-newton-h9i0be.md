## 2026-12-05 · feat(seat plan): the six venue parts, A/3 — their saved fields and their rules

The approved drawing "Seat plan · Room step · six venue parts" (DECISION_LOG 2026-12-05, from the Cale-Ice floor plan) needs saved fields for each part. Migration `20271377659809_seat_plan_venue_parts.sql` adds them to the plan's own row: `doors`, `hall_sections`, `standing_tables`, `tunnels`, `trusses` (JSONB lists), `dance_shape` / `dance_raised` / `dance_height_m`, and `shape` on booths. No new table, policy or grant: the existing row policies cover every column.

The rules live once, in the shared engine (`lib/seat-plan-engine/venue-parts.ts`, the one used by the couple's plan and venue Spaces): door spacing, tunnel limits (1.5–6 m wide, 2 m up to the room's depth), sections at least 2 m wide, standing tables as floor (never seats), the truss never blocking a table, round parts checked as circles, a raised dance floor 0.1–1 m. A plan that never saved the new lists reads exactly as today: its Entrance and Service door are its first two doors, and a Walk-through is a tunnel of the same depth on the same door. Nothing is rewritten in the database. Held by `venue-parts.test.ts` (20 tests).

Stacked: A (this, the migration and the rules) → B (the 2D Room step and the saves) → C (3D, the guest's map, the A3 print, screenshots). B and C read the new columns only after the pipeline applies this migration.

SPEC IMPACT: None. Builds the approved drawing (corpus DECISION_LOG 2026-12-05).

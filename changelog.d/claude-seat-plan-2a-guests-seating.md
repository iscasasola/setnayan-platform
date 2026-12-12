## 2026-12-10 · feat(seat plan) 2a: seating in the Guests list

Seat plan part 2a, items 1–4 (spec #8979; drawings `guests-light`, `seat-bar`, `guest-card-light`). No migration.

- **One seated number.** The seat plan's headline, its People line, the 3D facts and the tooltip all read `countSeated` (`lib/seating.ts`). This fixes the owner's "19 seated vs 22 seated" case: a declined guest still in a chair is no longer counted.
- **Guests rows:**
  - a seated guest wears a quiet "Table 5" tag that opens seating at that table;
  - the amber "No seat yet" line left the row and is now a Show option ("No seat yet");
  - the row line is one shared file, `guest-row-line.tsx`.
- **The dark table bar** replaces the People tools row:
  - ‹ Table › with the seated count, faces in their group colour and dashed empty chairs;
  - tapping a row seats the guest together with their +1s, and asks only when they don't fit;
  - tapping a face unseats that guest; ✕ ends seating;
  - with no tables, the bar says "Add tables first" and opens Tables.
  - The double "Seating X" bar is gone.
  - The People step is now the Guests list itself.
- **The guest card's Seat:**
  - "Table 1 · Seat 2", "At their table: …" and a "Seating ›" door;
  - the Table dropdown, kept;
  - a new Priority dropdown (1–4, `seating_priority`; "1 = nearest the stage").
  - Opened from Guests, both save with the card as before. While the seat plan is open, both wait for Done (waiting-list op `priority`), and so does the plan's P-chip.
- **Removed from the People step:** the "On the cards" look, the card suggestions and their switch, and the table cards' Seat all, Clear and rename. The table picker comes back in 2b.

SPEC IMPACT: None. This builds the approved 2a scope (spec #8979, DECISION_LOG 10 Dec rows) and makes no new decision.

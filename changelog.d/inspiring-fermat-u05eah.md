## 2026-12-05 · feat(prints): table prints that stand — Fold ▾ Flat · Tent, VIP premium cards

Builds the approved drawing `prototypes/table_prints_tent_vip_2026-12-05/index.html` (DECISION_LOG 2026-12-05) on the shipped seating pack (`lib/print-seating-pack.ts`, `app/dashboard/[eventId]/seating/print/route.ts`, Studio › Prints).

- **Fold ▾ Flat · Tent** on the seating-pack row (`SeatingFoldPick`, a `PickMenu`). Remembered per event in `events.print_details.seating_fold` through the shipped `updatePrintDetails` (`/api/hub-print/seating-fold`). No migration.
- **Tent pages:**
  - one table tent per A4, the back upside down (21 × 14.8 cm a side, dotted fold line);
  - place tents six per A4, landscape (9 × 5 cm, cut and fold marks).
- **QR codes:** `?t=<table public_id>` and `?g=<qr_token>` are byte-for-byte the same on both sides. The renderers gained `flip` on an image op (SVG rotate, PDF matrix).
- **Premium vs regular** follows the table's Kind (`isVipTable`), in Flat and Tent, Plain and themed. VIP cards print on their own sheets, with a paper note (300 gsm). Studio shows the "VIP tables" line under the row.
- **Tiers** (`seatingPackTierFrom`, `lib/seating-pack-tier.server.ts`):
  - Plain on Free;
  - themed on Plus, Pro and Ultra (`eventCoupleWebsiteProActive`);
  - no Setnayan mark only with `EVENT_ULTRA`.
  - A failed read falls back to Plain with the line.
- **Themed table sign fix** (`layoutTableSign`, shared with the Maker's sample sign): the picture band now gives way to the words, so the code never covers the caption or the names. Before, a sign with a picture pushed its QR onto "Scan to visit our wedding".
- **Every place card in one file is free in Plain** (owner, 5 Dec: *"3 free in Plain"*). It was Event Pro from 2026-10-17. `isAllInOnePrint` no longer names `seating-pack`. The seating print route asks no Pro question, and the "Every place card in one file is Event Pro" note is retired. The Prints row's All guests and Pick guests are plain free Downloads. "Everything in one file" and the whole set stay Event Pro.
- **Guard:** `lib/table-prints-stand.test.ts` (counts, Kind → style, tier gate, QR payloads, fold persistence, caption clear of the code). Sabotage seen red.

SPEC IMPACT: DECISION_LOG row 2026-12-05 "TABLE PRINTS: THREE RULINGS" (specs PR #73) records three owner rulings:
1. Free events print the pack Plain, free themes included. For the seating pack, this replaces the same-day "free themes stay free to print".
2. No mark on Ultra applies to the seating pack only.
3. Every place card in one file is free in Plain. Event Pro's list no longer names the place-card pack.

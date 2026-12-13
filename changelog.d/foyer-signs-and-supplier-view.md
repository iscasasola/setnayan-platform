## 2026-12-07 · fix(seat plan): a sign and the speakers keep their spot in the foyer, and the supplier's cocktail editor shows the foyer without moving it

Owner, 6 Dec 2026, on the Cale-Ice plan: *"the elements on a room can be dragged freely to another room"*, *"Still
cannot move items in foyer"* and *"they keep getting misplaced. rooms are locked by venue."*

The couple's editor already lets a sign and the speakers be dragged into the second room (the cocktail area, the
"Foyer" at Cale-Ice), which sits below the hall at y past 100 % of it. Saving pulled both back to the hall's wall, and
the supplier's cocktail editor could not show that foyer at all, while still letting a stylist move and shrink it.

- 🚪 **A sign stays in the foyer.** `event_floor_signs` refused anything outside 0–100 (its CHECK), and the couple's save
  (`parseSignsPayload`) clamped to 0–100 first. Both now use the room band, -80..180: the same band as the cocktail
  room's centre, a cocktail booth and every venue part. So do the supplier's `vendor_upsert_sign` and `vendor_move_sign`.
- 🔊 **The speakers stay in the foyer.** `seatPlanSettingsFrom` clamped `speakers_x/y` to 0–100. It now uses the same
  band (`PLACE_PCT` / `clampPlacePct` in `lib/floor-plan-row.ts`).
- 🍸 **The supplier sees the foyer.** The cocktail editor's canvas was the hall alone, with overflow hidden, so a foyer
  below the hall was clipped along with every booth in it. The canvas now holds the hall and the cocktail room together,
  the way the A3 print grows its page (`lib/supplier-cocktail-room.ts`). It also draws, read-only, what the couple put
  there: the doors (on the foyer's walls, and the hall's doors on the wall it shares with the foyer, whose mouths a booth
  must keep clear), the standing tables, coffee tables and chairs at their own sizes, and each booth's shape and size.
  `get_vendor_cocktail_editor` now sends `doors`, `standing` and each booth's `shape`/`width_m`/`length_m`. Its fee
  guard is kept as it was. The canvas also grows to hold every booth, so a booth left outside a foyer the couple later
  made smaller is still drawn, and its supplier can drag it back in.
- 🔒 **The supplier cannot move the room.** The room drag and the resize grip are gone, and a tap on the room's name posts
  nothing. That tap used to call `vendor_set_cocktail_area`, whose 96 % width clamp shrank a full-width foyer from 100 %
  to 96 %. The `setCocktailArea` server action is no longer exported (one route fewer), and the migration drops the RPC
  itself: a hidden button is not a lock, and a function nobody calls is a door left open.
- 🧪 Lab: `/dev/supplier-set-two-lab?s=cocktail-foyer` shows a Cale-Ice-like plan (hall 54 × 18 m, foyer 54 × 8 m below).
- Guards: `lib/the-supplier-sees-the-foyer-it-cannot-move.test.ts` (the frame on the Cale-Ice sample, the drag maths,
  the parts read through the engine, no room drag or room write, and the newest SQL) and
  `tests/db/the-foyer-keeps-its-signs-and-its-room.db.test.ts` (against the replayed migrations: a sign at y 120 is kept,
  the stylist's sign moves into the foyer and stays, the room write no longer exists and the foyer keeps `cocktail_w` 100, and
  the read carries the parts). The C-8 guard in `app/the-low-audit-findings-stay-fixed.test.ts` now checks that the
  retired resize grip stays gone.

Migration `20271381157723_foyer_signs_keep_their_spot_and_the_supplier_sees_the_foyer.sql`: changes the two sign CHECKs
and replaces four functions with the same signatures, so every grant stays as it was. No new table, column or policy,
and the Ugat map is unchanged. The pipeline applies it after merge.

Not in this change: the stage and the dance floor can also be dragged into the second room, and saving still clamps
them to the hall (`floorPlanRowFrom`). The supplier's read-only seat plan (U12) and the guest map (U11) are their own
units.

SPEC IMPACT: None. This implements the owner's 6 Dec rulings ("dragged freely to another room", "rooms are locked by
venue") on two more surfaces.

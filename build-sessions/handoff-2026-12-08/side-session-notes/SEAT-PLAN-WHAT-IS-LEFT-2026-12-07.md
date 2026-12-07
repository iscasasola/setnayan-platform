# Seat plan: what is left, ranked into build units

Basis: origin/main 35772dbcc2, read from `/private/tmp/claude-501/s/731731210353/scratchpad/wt-read`. I wrote nothing and pushed nothing.

**How the file overlaps were measured:**
- `git diff --name-only origin/main...5dd5340f41` (#8780) lists 19 code files: find-seat/page.tsx, guest-venue-3d.tsx, venue-scene-joins.server.ts, [slug]/venue/page.tsx, guest-seat-map.tsx, dance-floor-mural.tsx, plan3d-scene.tsx, venue-objects.tsx, plan3d/venue-parts-3d.tsx, wayfinding-map.tsx, api/venue-scene route, seating-lab-3d.tsx, seating-room.tsx, **lib/seating-3d.ts**, **lib/seating-pdf.ts**, lib/venue-parts-3d.ts and its test, standing-tables-are-never-seats.test.ts, lib/your-seat-room.ts.
- `git diff --name-only origin/main...1695aa93e9` (#8790) lists only `lib/seating.ts`, `lib/seating-oracle.test.ts` and a changelog fragment. **The two PRs share no files.**
- Each bug below was checked on main by grep. For example, the two `setPeopleOpen(true)` effects behind the phone bugs are in seating-editor.tsx (`peopleInSheet && seatPieceKey && !(roomOnly && highlightId)` and `details && peopleInSheet && vpartPicked`). `persistGroupTransform` and `addTunnelAt`/`tunnelFor` are in seating-editor.tsx, and `startFromBookedHall` is in seating/actions.ts.

**Duplicates merged:**
- Three #8780 gaps and the find-seat conflict became U1. The local merge already resolves that conflict.
- Two Auto-arrange gaps became U2.
- Five coffee-table/chair entries became the drawing work in U1 plus the turn in U8.
- The #8827 and #8831 bugs have one root cause and became one fix in U3.
- Three "Start from this hall" items became U4, U16 and U17.
- The two stylist-truss items became one owner item (O6).

---

## Owner only: kept out of the build units

| # | Item | What the owner must do | Evidence |
|---|---|---|---|
| O1 | **Cale-Ice: tables stand in 5 of the drawn guest doorways.** Table 25 fills q3-door's 2.2 m clear box completely. Tables 3, 11 and 22 and the Table 1 wave piece cut into q2-door-a, q1-door-a, q2-door-b and q1-door-b. | For each door: declare it staff-only/closed, or give up seats so it clears. **This is a production data write** to `event_tables` x/y. Optional code to decide on too: should the 2D drop check *warn* when a table sits in a hall Main door's front box? Today `zonesFor` skips them on purpose (`if (z.id.startsWith('door_front-')) continue;`). | `scratchpad/audit/doorfront.ts` and `walk.ts`. These are the owner-approved walk-through positions, applied 6 Dec 05:47Z. |
| O2 | **q3-door-b is not in the owner's drawing**, and the Tipsy Fella booth leaves its doorway only 0.52 m clear. | Ask the owner or the hotel whether guests use the second Quezon 3 door. Then remove the door, or move it and shift the booth. **Production data write**: back up the `event_floor_plan` row first. | `scratchpad/audit/audit.ts` |
| O3 | **#8780 carries the `do-not-auto-merge` label.** | Remove the label after U1 is fully green. | PR verdict, step (vi) |
| O4 | **Carmina mannequin pre-show pass** (`SEAT_MANNEQUIN_READY = false` in lib/seat-plan-look.ts) | Approve the Wolf cut, long-layer and Bob fixes by eye, run a real-phone check, and flip the flag. The code part can be built once he says go: a children's hair set in hair-sculpt.ts, light hair baked into carmina-figs.json, and the unread `hairCap` (about 206 KB) dropped. | DECISION_LOG 2026-12-04 |
| O5 | **Carmina finish for the stage, dance floor, booths, doors, tunnel and truss in 3D** | Needs a Fable drawing and the owner's approval first. Size L. | Ruling (10), 2 Dec |
| O6 | **Truss size "Sent by your stylist"**: no supplier surface writes `from: 'stylist'` | Needs a Fable drawing of the stylist's send flow and approval first. | venue-parts-dock.tsx header |
| O7 | **"Add to the room" with pictures** (6 Dec BUILD_NOTE) | Three open questions: (1) 3D for the six parts that have no mesh, **which includes Speakers in 3D**; (2) Buffet at 2×1 m or 3.2 m; (3) tables in the same sheet on both steps? | `grep -rn VenuePartPicture` finds nothing |
| O8 | **Guests see their seats from 00:00 Manila, not 06:00** | Decide whether seats open at 06:00 or stay at midnight. If 06:00, a migration redefines `guests_may_see_seats()` and its TS twin changes too. | migration 20271254054934 |
| O9 | **Cale-Ice Table 1 serpentine may be broken in production.** #8828's test fixture records the broken poses; the current rows were not re-checked. | Re-measure first (a read). A repair is a **production write** and needs his yes, ideally after U3 ships a repair path. | #8828 finding |

---

## Build units, ranked

Run at most 4 at once. Every unit ends with a `changelog.d/` fragment, a PR, CI green and auto-merge armed. Units marked "migration" must also keep the Ugat map up to date: `ugat-schema-claims` and `ugat-concept-coverage`.

### Wave 1: start now (U1 to U4 touch disjoint files)

**U1. Finish #8780: venue parts in 3D, the guest map and the A3 print**
- **Files:** #8780's 19 files listed above, plus `lib/your-seat-picture.server.ts` (from the conflict resolution).
- **Start from** local merge `988af5e8b9` in `/private/tmp/claude-501/s/731731210353/scratchpad/wt-pr8780` (not pushed). It keeps main's find-seat page and adds `hall_sections, trusses` to the shared `SEAT_VIEW_AND_ROOM`.
- **Fix:**
  1. Read every standing piece through the engine's `floorPieceOf` in `lib/venue-parts-3d.ts` (drawing and walker obstacle) and in `lib/seating-pdf.ts`: coffee table is a low 1.2×0.6 m rectangle, chair is 0.5 m, never a seat. Take each piece's size only from `floorPieceOf`, so U8's turn needs no change here.
  2. In `guest-venue-3d.tsx`, draw the parts **or** the old entrance (`floor.venueParts ? … : legacy`), as the host lab does.
  3. Fix the cut and covered A3 labels (SERV…, SE…, MAIN under the tunnel mouth). Push tunnels before doors, or move the labels.
  4. Add a unit assertion that `SEAT_VIEW_AND_ROOM` names both `hall_sections` and `trusses`.
  5. List "hall sections in 3D" under "Not done" (U10 builds it).
- **Done:** the cale-ice plan shows doors, the tunnel on q1-door-b, 11 standing tables, the truss, section names and the round raised dance floor in the host 3D, the guest walk, /find-seat and the A3 print. Coffee tables and chairs draw as themselves. "typecheck + lint" completes green on the pushed head; it has never run, because a CONFLICTING PR runs no CI.
- **One check:** #8780's guest map draws sections and truss only. Confirm against the v4 drawing whether doors, tunnels or standing tables belong on the guest map too. That is unverified.
- **Size** M · **needs_owner** only the label removal (O3) · **migration** no · **waits for** nothing.

**U2. Finish #8790: Auto arrange fills a big hall**
- **Files:** `lib/seating.ts`, `lib/seating-oracle.test.ts`. No overlap with U1.
- **Start from** local merge `deb914ce25` in `/private/tmp/claude-501/s/731731210353/scratchpad/wt-pr8790`, which merged clean.
- **Fix the queue-starvation regression.** Before the row loop, send any unit with `metricRoom && breadthOf(unit) > edgeHi - edgeLo` straight to `unplaced`. This is already proven in `scratchpad/probe8790/`: it restores 6/9 and 12/17 and keeps 25/25 and the 60-room sweep at 0 violations. Add a regression test (an 8×30 m hall with a too-wide link group first, then 6 long banquets: 6 of 9 placed). Optionally cap how many rows a unit may be deferred.
- **Done:** the probe prints 25/25 at both 0.6 m and 0.1 m, the "54 × 18 m hall takes all 25 round tens" test passes, and CI is green.
- **Size** S · **needs_owner** no · **migration** no · **waits for:** none to build. **Merge after U1**, per the PR's own controller note; there is no file dependency.

**U3. Editor bug fixes from the merged PRs** (all in one file, so one unit)
- **Files:** `seating-editor.tsx` plus tests. Keep the tunnel-overlap helper inside the editor, or in a new engine file, so it stays clear of `venue-parts.ts` (U8).
- **(a) #8827 + #8831, important:** on a phone, a picked room part or the foyer opens the modal people sheet, which hides `partBar` and makes it inert. Closing the sheet clears the selection, so on a phone parts cannot be resized, reshaped or removed, and foyer parts cannot be dragged. Fix: guard both `setPeopleOpen(true)` effects with `roomOnly`, as tables already are.
- **(b) #8828, important:** the `serpentineIsWhole` guard in `persistGroupTransform` refuses every turn of an *already broken* serpentine with a false message, and snaps it back past unsaved drags. A rigid turn keeps a whole chain whole (350 of 350 cases). Fix: refuse only when the chain was whole before and is broken after; offer a repair for an already broken one. Find the path that really breaks a chain (the PR's 195° spots and 210° angles); it is **not proven** which path that is.
- **(c) #8829, important:** when no Main door is free, Add › Tunnel can place a new tunnel overlapping an existing one (0.98 m at Cale-Ice). `tunnelFor` tests tables only. Fix: count existing tunnel rectangles as taken floor, or refuse with a message.
- **Done:** on a phone, a picked part keeps its controls reachable and the foyer stays draggable. Turning a broken serpentine is never refused by mistake. Two tunnels never overlap. Each has a test.
- **Size** M · **needs_owner** no (repairing production data is O9) · **migration** no · **waits for** nothing.

**U4. "Start from this hall" keeps what the couple drew, and brings the stage** (#8849 bug + gap)
- **Files:** `seating/actions.ts` (`startFromBookedHall`), `lib/seat-plan-engine/hall-to-event.ts` (`hallFloorForEvent`), `lib/booked-hall.server.ts`, `a-hall-starts-the-floor.test.ts`.
- **Fix:**
  1. Keep the couple's foyer doors (`room: 'second'`).
  2. Run the tunnel rule from `venuePartsFrom`: a tunnel whose door is gone goes with it, and the couple is told.
  3. Never write a null room size, or an empty door list, over the couple's values.
  4. Map the hall's fixed `stage` (in `space_details.fixed`, see lib/floor-plan-read.ts) to `stage_x/y/w/h`, and a built-in bar to a booth.
- **Done:** doors, a tunnel and a foyer door drawn in the Room step survive "Start from this hall" (or are named as removed), the room size is never nulled, and the stage arrives.
- **Size** M · **needs_owner** no · **migration** no · **waits for** nothing.

### Wave 2: as slots free

**U5. The foyer below the hall: signs and speakers keep their spot, and the supplier's cocktail editor shows the foyer**
- **Files:** new migration (event_floor_signs x/y CHECK changed to −80..180, `vendor_set_cocktail_area` 96→100 or room write dropped, `get_vendor_cocktail_editor` also sends standing_tables with kind, foyer doors and booth shape), `seating/actions.ts` (`parseSignsPayload`), `lib/floor-plan-row.ts` (`seatPlanSettingsFrom` speakers), `vendor-dashboard/clients/[eventId]/cocktail/cocktail-editor.tsx` and `actions.ts`.
- **Fix:**
  1. Clamp signs and speakers to −80..180.
  2. Frame the supplier canvas on the hall plus the cocktail room, as seating-pdf already does with minY/maxY.
  3. Remove room drag and resize, and stop the tap-to-save (the owner's 6 Dec "rooms are locked by venue").
  4. Draw the new parts read-only.
- **Done:** a sign and the speakers placed in the foyer survive Save and a reload. On the Cale-Ice sample the supplier sees the foyer and its booths, and a tap on the label leaves `cocktail_w` at 100.
- **Size** M · **needs_owner** no · **migration** yes · **waits for:** U4 merged first (soft; they share `seating/actions.ts` in different functions).

**U6. A helper without the guest list gets an honest print pack and caterer sheet**
- **Files:** `seating/print/route.ts`, `seating/caterer/route.ts`, possibly `lib/print-seating-pack.ts`. The print route does not import seating-pdf.ts, so there is no overlap with U1.
- **Fix:** read the caller's guest_list access through the lib/limited-helper-gate.ts RPCs. When it is absent, print the plan and add "Guest names not shown — you were not given the guest list."
- **Done:** a helper with the seat plan only downloads a sheet that says why it has no names.
- **Size** S · **needs_owner** no · **migration** no · **waits for** nothing.

**U7. The same person in two tabs or devices never ends up with two editable plans**
- **Files:** `use-seating-lock.ts`, `use-seating-live-refresh.ts`.
- **Fix:** a per-tab instance id plus a BroadcastChannel or presence check. The older tab drops to view-only with "You're editing in another window", or refreshes after the peer saves.
- **Size** M · **needs_owner** no · **migration** no (the lock RPC stays as it is) · **waits for** nothing.

**U8. A coffee table can be turned**
- **Files:** `lib/seat-plan-engine/venue-parts.ts` (`StandingTable.rot` 0/90, `standingTablesOf`, `venuePartsPostFields`, `floorPieceOf` swapping width and length, `venuePartZonesPct`/`venuePartObstaclesM`), `venue-parts-dock.tsx` (Turn button), `venue-parts-layer.tsx`.
- No migration: the column only checks that it is an array of at most 200.
- Because U1 reads sizes only through `floorPieceOf`, the 3D and the print follow the turn with no edit to their files.
- **Done:** a turned coffee table saves, survives a reload, blocks tables at its turned size, and draws turned in 2D, 3D and print.
- **Size** S · **needs_owner** no · **migration** no · **waits for:** U1 (so 3D and print show the turn); also U3, if wiring the dock's Turn needs `seating-editor.tsx`.

**U9. Add the 6 Dec coffee-table decision row to the spec corpus**
- **Files:** Setnayan-specs `DECISION_LOG.md`. Work from a fresh worktree of its origin/main; the local corpus checkout is 3816 commits behind. Follow the COWORK.md sequence.
- **Size** S · **needs_owner** no · **migration** no · **waits for** nothing. Not a code builder, so it can ride alongside any wave.

### Wave 3: after U1 merges (these touch #8780's files)

**U10. 3D room follow-ups**
- **Files:** `lib/venue-parts-3d.ts` and `app/_components/plan3d/venue-parts-3d.tsx` (sections), `lib/seating-3d.ts` (square), `seating-lab-3d.tsx` (free board), plus tests.
- **(a) Hall sections in 3D:** a dashed floor line for an open divider; a low airwall for a closed one, also added to `venuePartObstacles3D`; section names via `sectionBounds()`.
- **(b) Square tables draw as serpentine pieces in every 3D view:** `shapeHintFor` in lib/seating-3d.ts has no square branch. Delegate to the engine's `shapeHintFor` (geometry.ts), and add a guard test that every catalogue type maps to the same shape in both modules.
- **(c) Free board:** tables saved beyond 0–100 % are drawn past the room's floor. Use the 2D fit transform, or grow the floor to the content.
- **Done:** a closed airwall shows and blocks in 3D. A Square 8 has chairs on four sides in Guests › Seats › 3D and on /[slug]/venue. A table at x 140 % stands on the floor.
- **Size** M · **needs_owner** no · **migration** no · **waits for** U1.

**U11. Guest map and A3 print follow-ups**
- **Files:** `app/_components/wayfinding-map.tsx`, `lib/seating-pdf.ts`.
- **(a)** In room mode, a foyer booth (y > 100) rescales the tables while the stage stays put. Keep the identity transform when `room` is set, and leave out or frame anything outside 0–100.
- **(b)** Print the Speakers part as a labelled 1×1 m box. Speakers in 3D is owner question O7.
- **Done:** a booth at y = 120 moves no table on /find-seat or the hub's "Your table", and a plan with speakers prints them.
- **Size** S · **needs_owner** no · **migration** no · **waits for** U1.

**U12. The supplier's read-only seat plan draws the venue parts and the foyer**
- **Files:** new migration (`get_vendor_seat_plan` also sends doors, tunnels, hall_sections, standing_tables, trusses, dance_shape/raised/height and object shape, with the same gate), `lib/supplier-seat-plan.ts`, `vendor-dashboard/clients/[eventId]/seat-plan/seat-plan-body.tsx`, `the-supplier-seat-plan-is-the-hosts-drawing.test.ts`, Ugat claims.
- **Fix:** frame the map on the hall plus the cocktail room, and reuse U1's drawing of the parts and kinds.
- **Done:** on Cale-Ice, the supplier's map shows the sections, every door, the tunnel, the standing pieces, the truss and the round raised dance floor. A foyer booth is visible, not clipped.
- **Size** L · **needs_owner** no · **migration** yes · **waits for** U1; U5 too if both migrations edit the Ugat graph.

**U13. 3D ghost booths: a failed read never advertises categories the couple already booked**
- **Files:** `seating/lab/_components/seating-room.tsx`, `plan3d/ghost-booth.tsx`, `seating/actions.ts` (`dismissGhostBooth`/`restoreGhostBooths` have no callers).
- **First step:** measure `NEXT_PUBLIC_PLAN3D_BOOTH_ADS` in the production bundle; I did not measure it. If it is off, this drops to last place.
- **Fix:** when `vendorRowsError` is set, draw no ghost booths. Wire a per-booth "Not needed", or delete the dead functions and the stale docblock.
- **Size** S · **needs_owner** no · **migration** no · **waits for** U1 (seating-room.tsx); also U5 (soft, `seating/actions.ts`).

### Wave 4: after U2, U3 and U4

**U14. Solver follow-ups**
- **Files:** `lib/seating.ts`.
- **Fix:** give the solver's part zones `gapPx: PART_TABLE_GAP_M * ppm`, like the editor's `zonesFor`, so Auto arrange keeps 0.05 m from parts and not the walkway. Remove `altPlacedAtFloor`, a wasted second solve whose result nothing reads (`grep altPlacedAtFloor` finds it only in lib/seating.ts).
- **Done:** with a 0.9 m walkway, Auto arrange fills next to the stage and booths as tightly as a hand drop.
- **Size** S · **needs_owner** no · **migration** no · **waits for** U2.

**U15. Square tables connect end to end**
- **Files:** `lib/seating.ts` (`rectishShape` holds only long_banquet and family_head), `lib/seat-plan-engine/sets.ts` (keep `joinCapRefusal`), `seating/actions.ts` (`linkTables`), and possibly `lib/seating-3d.ts` (3D snap), plus `seating-weld.test.ts` and `sets.test.ts`.
- **Fix:** add square to the straight-run join and make `validateChainJointM` accept it.
- **Done:** two squares, or a square and a long table, join, then move and turn as one set.
- **Size** M · **needs_owner** no · **migration** no · **waits for** U2 and U14 (lib/seating.ts), and U10 if the 3D snap changes.

**U16. "Put the venue's layout back", with Undo**
- **Files:** `seating/page.tsx` (read the hall even when tables exist), `seating/actions.ts` (a replace intent on the `from_hall` path), `seat-floor-start.tsx` or the ⋯ menu.
- **Fix:** refuse, or name who gets unseated, before seated guests are lost. One Undo. Check against § 9 of the 20 Nov drawing first.
- **Done:** a couple with tables restores the hall's layout in one press and can undo it.
- **Size** M · **needs_owner** no · **migration** no · **waits for** U4; also U3 if the menu row lives in `seating-editor.tsx`.

**U17. Pillars from the hall**
- **Files:** `lib/seat-plan-engine/venue-parts.ts` (a `pillar` floor-piece kind), `hall-to-event.ts`, the 2D layer, 3D and print.
- **Check first:** confirm that an approved drawing shows how a pillar looks. If none does, the Fable-designs rule makes this an owner item. On 19 Nov the owner limited the Spaces base layout to tables, table types and doors; pillars reach a hall only through "Read a floor plan".
- **Size** M · **needs_owner** only if there is no drawing · **migration** no · **waits for** U4, U8 and U1.

---

### Suggested run order (at most 4 at once)
1. **Now:** U1 · U2 · U3 · U4. U9 alongside, since it is not a code build.
2. **Next, as slots free:** U6 · U7 · U5 (after U4) · U8 (after U1).
3. **After U1 merges:** U10 · U11 · U12 · U13.
4. **After U2, U3 and U4:** U14, then U15 · U16 · U17.

**Not proven here:**
- The production value of the ghost-booth flag.
- Which path really breaks serpentine chains (U3b).
- The current production state of Cale-Ice Table 1 (O9).
- Which parts the drawing puts on the guest map beyond sections and truss (U1).
- Type checking: no tsc was run, because it runs out of memory on this Mac.

---
## Status at 14:15Z, 7 Dec (seat-plan session)
- **Merged:**
  - #8780 U1: venue parts in 3D, the guest map and the A3. The controller re-printed it on Cale-Ice's real plan and fixed doors under booths, "3 + 3 + 3 + 3" and the room size printed twice. Label removed.
  - #8851 U4, #8852 U3, #8853 U8, #8854 U6, #8855 U7.
  - Setnayan-specs #78 (U9 corpus rows).
- **Deploy:** deploy-prod was triggered at 14:04Z on cc8fc5c4ef. It is code only, with no migrations, and the six PRs above are all it adds.
- **Open with auto-merge armed:** #8790 U2 (Auto arrange fills a big hall), #8856 U5 (foyer signs + supplier cocktail; has a MIGRATION, so the pipeline applies it after merge).
- **Building now (workflow wf_26fbfbc6-3da):**
  - U10: 3D sections, square tables, free board.
  - U11: guest map foyer rescale, speakers in print, stage word vs a table on the stage, A3 and caterer honesty for helpers.
  - U13: ghost booths.
  - U16: put the venue's layout back, and pieces stay in their room.
  - U17: drawing check only.
  - Then, gated: U12 (after #8856) and U14 (after #8790).
- **Still the owner's:** O1, O2 (Cale-Ice doorways: production data), O4 (mannequin by eye), O5, O6 (need Fable drawings), O7 (three questions on "Add to the room" pictures), O8 (seats open 00:00 vs 06:00).
- **Seen, owner's call:** every unbooked booth prints "SETNAYAN" on the A3 (the 16 Jul promotion rule). On Cale-Ice that is all 21 booths: none is linked to a booked vendor, so the A3 names none of them.

---
## Status at ~16:10Z, 7 Dec (seat-plan session)
- **Merged since 14:15Z:** #8790 U2 · #8859 U11 (guest map keeps the hall still; the A3 prints the speakers, keeps every word apart, and says what it was not given).
- **#8856 U5 (MIGRATION):** owner GO "Yes, lock it", pinned to blob 7bc2124c at head fd271b9f25. Label `do-not-auto-merge`, auto-merge OFF; the CONTROLLER merges it by hand. Nothing more will be pushed to it. DB replay 2/10 hung at the 60-min timeout once and was re-run at 15:53Z; if it hangs again, tell the controller before changing anything.
- **Open, auto-merge armed (no migrations):**
  - #8857 U13: ghost booths, plus "Not needed" / "Show the N you hid again".
  - #8858 U10: hall sections and airwalls in 3D, Square tables in 3D, a grown free board. CI fix 395c577773: the hydration guard.
  - #8860 U16: "Put the venue's layout back" with Undo. Guests move to a free chair before anyone is unseated.
  - #8861 U14: Auto arrange keeps 0.05 m from parts, the stage included, per the owner's 6 Dec words. It sees booths at their real size and solves once.
- **U17 pillars:** there is NO approved drawing, so it is an owner/Fable item. Today pillars read from a plan are dropped silently in hall-to-event.ts. The supplier's plan review only draws them as dots.
- **Still to run:** U12 (supplier seat-plan parts, migration) after #8856 merges. It will get `do-not-auto-merge` and the blob goes to the controller. U15 (square tables join) after #8858 and #8861 merge.
- **For the owner (from the builds):**
  - Auto arrange's first row now stands 0.05 m from the stage (it was walkway + 0.3 m), so there is no walkway along the stage front. Does the stage keep a walkway?
  - In 6 of 150 test rooms Auto arrange places 1 table fewer; overall it places 1908 against 1812.
  - Cale-Ice laid out afresh still places 17 of 25, because the solver never fills the floor beside the stage.
  - In 3D, a closed section shows as a 1.2 m airwall and its name as a hung sign. This is the build's own look; the drawing only says "Folding panels, or a line when open".
  - Foyer booths are left off the guest's 2D map: show them at the edge, or leave them 3D-only?
  - The "Not needed" chips sit in the seat settings. They are new UI with no drawing.
  - Follow-up candidate: a helper without the seat plan who opens the A3 gets an empty default room with no reason given.

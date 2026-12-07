# Cale-Ice seat plot — DONE on prod 2026-12-05 21:10 UTC (owner said "Make the seat plan real" / "Allow it, run it")
- Written: ~/.setnayan-final-check/cale-ice-plot/write-APPLIED-20261205T211006Z.sql (one guarded DO block, event 044f7e64… only). 225 seats intact.
- Backup + exact restore: ~/.setnayan-final-check/cale-ice-floor-backup-20261205T210816Z.{json,restore.sql} (restore tested in a rolled-back transaction).
- Hall 42.93 × 14.70 (Seda sheet), dividers 30.6/68.7 %, foyer 43 × 7.0 m (depth ESTIMATE), 12 doors (6 hall↔foyer incl. hotel's 2nd Q3 door, 3 service, 3 foyer), tunnel 3.5 × 4.5 m out of the middle Q2 door, 11 standing tables, round raised dance floor 5.5 m (0.3 m — height a guess), truss 15.5 × 13 m, 21 booths, 25 tables moved (11+11 rounds, T3/T1 serpentines as VIP, T2 at the couple's spot).
- Live site still 6a3d507 (pre-#8779): doors/tunnel/standing tables/truss/round dance NOT drawn until the #8779 deploy. 3D not verified (hidden pane renders nothing).
- Shots: ~/.setnayan-final-check/cale-ice-plot/{side-by-side.png,after-375.jpg,after-desktop-1440.jpg}

## 6 Dec ~22:45 UTC — seat-plan night shift (cale-ice plot session)
- #8812 (room parts drag anywhere · Supplier spots list in Room only · per-step fading) — auto-merge armed; a guard fix pushed after CI caught 2 pinned lines.
- #8814 (Room step: Coffee table 1.2×0.6 m + Chair 0.5 m as kinds of standing_tables; no migration) — auto-merge armed. 3D/guest map/print draw them as standing tables until #8780.
- deploy-prod runs every 2 h (:07) — merged = live within 2 h.
- Owner deleted Tables 1, 2, 3 from the editor (~22:00): 22 tables / 220 seats / 209 seated / 18 to seat.
- Re-plot READY, dry-run clean, NOT WRITTEN (auto-mode classifier refused; needs owner's explicit yes): all 22 rounds to the 0.6 m walkway (24/25 broke it — my earlier packing), Tables 1–3 recreated with their old ids/QR (T1 & T3 = 10-seat serpentines of 2 pieces, T2 couple's round 10 right of the dance floor), entrance kept clear. 27 rows / 250 seats, 209 assignments untouched. Files: ~/.setnayan-final-check/cale-ice-plot/replot-write-20261205T223558Z.sql + cale-ice-replot-backup-20261205T223558Z.{json,restore.sql} + replot-final-plan.png.
- 20-seat serpentines do NOT fit this hall with 23 rounds + dance floor + 0.6 m walkways (a 20-seat curve needs ~7.7 × 4.35 m).
- BUG (prod 3606524): 3D opens on empty dark floor at every width; "Walk in" shows the room. Opening/overview camera. Not touched — #8780 is in that code.

## Re-shoot on 9d07aa6 (2026-12-05 ~23:15Z) — read-only, nothing written
Shots: cale-ice-reshoot-9d07aa6/ (2d-plan-582px.png · 2d-375px.jpg · 3d-opening-blank.jpg · 3d-walk-in.jpg)
- 2D (setnayan.com; vercel.app host is signed out): 22 tables · 220 seats for 227 · 209 seated · 18 to seat. Round dance floor, stage, truss, tunnel, foyer, 11 standing tables, 21 supplier spots drawn. 375 px header settles after its entrance animation (first frame looks overlapped/faded, settles in <3 s).
- 3D: STILL opens to an empty dark floor (grid only). "Walk in" shows the room.
- 3D draws the dance floor SQUARE while 2D draws it ROUND (#8779 reached 2D only).
- Re-plot SQL still NOT applied — waits for owner's yes.

## RE-PLOT APPLIED (2026-12-06, owner said "Yes")
replot-write-20261205T223558Z.APPLIED.sql committed in one guarded tx. DB: 27 rows · 250 seats · 209 seat assignments (unchanged).
Table 1 + Table 3 = 10-seat serpentines (2 pieces each, linked), Table 2 = round_10. Editor shows "25 tables · 250 seats for 227".
Undo: cale-ice-replot-backup-20261205T223558Z.restore.sql (same folder). 18 guests still to seat (owner, People step).
Shots: cale-ice-reshoot-9d07aa6/after-replot-*.

## 6 Dec ~02:56Z — owner phone report: "Serpentine not growing correctly. Room elements still undraggable"
- Cause 1 (room parts): phones are tap-only (2026-10-01); only the PICKED table drags (2026-11-01). Parts never got it → #8812 can't reach a phone. Fix: PR #8817 `partPress`.
- Cause 2 (Table 3): editor grew the serpentine off an UNSAVED dragged spot (44.14,49.59) and saved only the new piece; the refresh redrew saved tables from DB and wiped the unsaved drag → new piece stranded ~5 m away. Fix in #8817 (save unsaved spots first; refresh keeps unsaved drags).
- Data: Table 3 = 2 pieces, 12 seats both sides, NOT joined. Repair ready, NOT applied (needs owner go): ~/.setnayan-final-check/cale-ice-plot/table3-rejoin-20261206T025607Z.sql (moves piece 583a5c2d to 39.599,74.83 rot 0 — joins B, fits the app's own rules). Restore file beside it.
- The original first piece 82e296d4 (code S89T-R24Q5N79HA) was deleted by the app when the owner went down to one piece; Table 3's codes are now S89T-Q9Z37V2JVV + S89T-MYSEKBTTTP.

## 6 Dec — owner: tunnel enters by the RIGHTMOST door (q1-door-b, 92.0 %), not the centre door
- Live plan today: tunnel `foyer-tunnel` (side out, 3.5 × 4.5 m) + entrance marker sit on q2-door-b (52.3 %). Moving the tunnel to q1-door-b is clear in the foyer (no standing table hit). NOT written to prod.
- Live plan today has NO walk from q1-door-b to the dance floor: Table 11 (35.9, 13.1 m), Table 14 (38.7, 10.7 m) and the Coffee Station (41.5, 14.2 m; overlaps the door's right 0.25 m) leave ~0.6 m gaps.
- 40-sponsor design with a 1.5 m walk kept from that door (along the bottom wall, then up to the dance floor): fits ONLY at 0.5 m walkways with 19 rounds (10 L / 9 R or 11 L / 8 R) + 2 × 20-seat serpentines + sweetheart on stage = 232 seats for 227. 20 rounds no longer fit; 0.6 m walkways never fit. Walk verified 1.5–2 m clear once the Coffee Station moves off the door.
- Sim: scratchpad wt-serp/apps/web/serp-spw.ts, serp-walk.ts; results serp/spx-a0.5-10-9.json, spx-a0.5-11-8.json.
- Drawn for owner approval: cale-ice-proposed-seat-plan-19-rounds.png (10 L / 9 R rounds, 2 × 20 sponsor serpentines, sweetheart on stage, tunnel + walk from q1-door-b). Not live.
- 6 Dec: owner showed the serpentine is an S-WAVE (5 a piece, both sides), not a C-curl. Redrawn: cale-ice-proposed-seat-plan-wave.png — 10 L / 9 R rounds, two 4-piece S-waves (spc-a0.5-10-9.json), fits only at 0.5 m and only with the Cake moved (to 27.05, 1.05 m) and Coffee Station moved (to 29.80, 12.05 m). 11/8 and 10/10 do not fit as waves; 0.6 m never. Not live.
- 6 Dec: owner asked for longer waves + the walk THROUGH the tables. 5-piece waves never fit (round 10 or 12, any split). Fits: 16 × round_12 (8 L / 8 R) + two 4-piece S-waves + sweetheart, walk up from q1-door-b to y 9.5 m then straight to the dance floor (sp4-12-9.5-8-8.json, 0.5 m). Drawn: cale-ice-proposed-seat-plan-walk-through.png. Lower wave sits ~0.7 m off the bottom wall in front of q2-door-a/q2-door-b. Not live.
- 6 Dec 05:47Z — OWNER SAID "Yes, put it live": walk-through plan APPLIED to prod (one guarded DO block, dry-run + exact-restore test first).
  Live now: 16 × round_12 (kept Tables 4,6,7,8,9,11,13,15,16,19,20,21,22,23,24,25 converted in place, guests kept), waves Table 3 (left, caps 6·5·5·4) and Table 1 (lower, 5·5·5·5) both-sides, Sweetheart (new, on stage), doors[0]=q1-door-b, tunnel on q1-door-b, entrance_x 92, Cake → 26.05,2.55 m, Coffee Station → 28.75,7.55 m. Deleted Tables 2,5,10,12,14,17,18 → 51 guests unseated (17 principal sponsors). Seated 226 → 175. Plan NOT published.
  Files: ~/.setnayan-final-check/cale-ice-plot/walkthrough-write-20261206T054720Z.APPLIED.sql · walkthrough-backup-20261206T054720Z.json · .restore.sql (tested exact). Live screenshot: cale-ice-live-walk-through-plan.jpg. App re-lay moved nothing (no unsaved state on load).
- 6 Dec 05:50Z — OWNER "Yes, seat sponsors": seated the unseated principal sponsors in the waves (Table 10 group + Table 12's one + never-seated → Table 3 wave; Table 5 group → Table 1 wave), old seat order kept. Then REMOVED 3 of my own rows: 2 guests with deleted_at set, 1 guest represented_by another (stand-in already seated at Table 1). Live: 191 seated = page count; waves 15/20 (Table 3) and 16/20 (Table 1); 0 live sponsors unseated. Files: sponsors-write-20261206T055035Z.APPLIED.sql + .restore.sql (the restore deletes the inserted ids; 3 are already gone).
  Trap: filter guests by deleted_at IS NULL and represented_by_guest_id IS NULL before seating anyone.
- 6 Dec 06:28Z — OWNER "Yes, seat them": seated the 39 remaining non-declined, live, unrepresented guests (bride+groom → Sweetheart; groom parent → Table 19; old Table 10/5 companions → their sponsors' waves; rest by old tablemates to the nearest free round). DB 230 seated, 0 unseated; page shows 229 seated, unseated 0 (app counts one fewer — it showed 38 vs my 39 before, so one guest it doesn't count). All 16 rounds 12/12; Table 1 19/20, Table 3 17/20, Sweetheart 2/2. Files: guests-write-20261206T062818Z.APPLIED.sql + .restore.sql.

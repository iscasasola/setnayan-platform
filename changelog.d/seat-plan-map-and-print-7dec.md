## 2026-12-07 · fix(seat plan): the guest's map keeps the hall still, the A3 prints the speakers and keeps "STAGE" clear, and two prints say what they were not given

The owner asked to "double check and finish all that we need for seat plan". The audit left five follow-ups on the guest's map and the printed seat plan (unit U11). All five are done here.

**(a) A booth in the foyer no longer moves the tables on the guest's map** (`app/_components/wayfinding-map.tsx`).
- The map fitted everything it drew into its box: the tables, the booths, the entrance and the walk.
- In the room's real shape (the map the guest's 3D room grows out of, owner 4 Dec: "Your seat, 2D and 3D"), the box is the hall and the stage is drawn where it stands.
- So a booked booth in the foyer below the hall (y 120) shrank and shifted every table while the stage stayed put. A table that stands under the stage no longer did, on /find-seat and on the hub's "Your table" alike.
- Now, in the room's shape, the fit reads only the tables and the walk (`mapFitPoints`). That is the identity whenever they stand in the hall, so nothing moves.
- A booth outside the hall is left off the hall's map (`inHall`). The 3D room still shows it in the foyer.
- If a table itself was saved outside the hall, the fit still brings it onto the map, and the stage now goes through the same transform, so the two never drift apart.
- The plain 4:3 map that every other caller draws is unchanged.

**(b) The speakers print on the A3** (`lib/seating-pdf.ts`).
- The ＋ menu's "Speakers" was drawn only in the 2D editor.
- The sheet now prints a labelled box at the size the editor saved, 1 × 1 m when none was saved. That holds wherever the speakers stand, including the foyer below the hall, where #8856 lets the editor keep them.
- A 1 m box is about 4 mm on the sheet, too small for its word. So "SPEAKERS" prints whole beside it on the first clear side, never cut to "SP…".
- Speakers in 3D are still owner question O7, so the 3D is untouched.

**(c) The sweetheart table no longer prints its name across "STAGE"** (`lib/seating-pdf.ts`).
- The real Cale-Ice A3 printed "Sweet…" over "STAGE", because the sweetheart table stands on the stage just under its middle.
- A part's word now stands where nothing else does (`clearWordY`). It stays in the part's middle when that is clear, so every part with nothing on it prints exactly as before. Otherwise it moves to the clear height nearest the middle, still inside the part and whole.
- "Nothing else" means every table's chairs, name and count, the frame of anything overhead (Cale-Ice's truss crosses its stage), and any part printed after it.
- A table's name too long for the table, on a table whose chairs are all on one side (the sweetheart, a head table), now prints whole just outside it on the chairless side (`chairlessSide`). The count stays in the table, and "Sweet…" becomes "Sweetheart".
- A round table ringed by chairs keeps its documented short form; its full name is still the legend's heading.
- The Cale-Ice sheet was rendered from a read-only dump and checked by eye: "STAGE" sits between the truss line and "Sweetheart", both whole.

**(d) The A3 seat plan says why it has no names** (`seating/export/route.ts`, `lib/seating-pdf.ts` `namesWithheld`).
- A helper given the seat plan but not the guest list reads zero guest rows. RLS refuses with no error, so the sheet printed every chair "open", "0 seated · 0 unseated" and a legend of "open seat": a wedding nobody was seated at.
- It now asks the same question #8854 asks (`guestNamesWithheld`).
- The room and every table still print, with each table's name and seats.
- No name, count or seated/open key prints. The legend says "— names not shown —", and the summary and the key say "Guest names not shown — you were not given the guest list."
- This holds whatever the guest read let through.

**(e) The caterer's sheet says the seat plan was not shared** (`seating/caterer/route.ts`, `lib/guest-names-not-given.ts` `seatPlanWithheld`).
- The reverse helper was given the guest list but not the seat plan. Their table and seat reads are refused the same silent way, so every guest landed under "Not seated yet".
- The meals still count, because the guest list was given.
- "Per table" now says "Not shown — you were not given the seat plan."
- The summary carries "Tables not shown — you were not given the seat plan."
- The diet list drops its Table column, and the spreadsheet's Table cell says why.
- No table is named even if a read lets one through. The couple's files are unchanged.

**After review: no word on the A3 crosses another, even when the speakers stand in the way** (`lib/seating-pdf.ts`).
- The "SPEAKERS" word printed beside its small box was checked only against the parts printed after it. No booth, sign or stage was ever in its way, so on the real Cale-Ice sheet, speakers set in the foyer printed their word across the words of the two booths beside them (Tipsy Fella and Latte Bar), and speakers set on the stage ran into "STAGE".
- It now prints last of the room's words (`tagsLast`), clear of every word already printed (`planWords`: booths, "STAGE", doors, section names), of the tables' names, counts and chairs, and of every other part. A part it stands on (the stage, the foyer) or under (the truss) counts only by its edge line. It may also slide a little along under or over its box.
- When "STAGE" had no clear height left (speakers standing in the one band above the sweetheart), it fell back to the stage's middle, across "Sweetheart". It now slides sideways along that band (`clearWordAt`). When nothing anywhere is clear, it takes the spot that crosses a table's name least (`leastCrossed`), never simply the middle.
- A part with nothing on it still prints its word exactly where it always did. The real Cale-Ice sheet (speakers off) is unchanged.

**And the A3's thumbnail matches its file** (`seating/export/route.ts`, `lib/print-paper.ts`). For a helper not given the guest list, the Studio › Prints thumbnail still filled the seated chairs and its line said "N seated", while the A3 it previews prints every chair empty. Now the thumbnail draws every chair empty and its line says "guest names not shown".

Guards:
- `apps/web/lib/a-foyer-booth-moves-no-table.test.ts` renders the map.
- `apps/web/lib/the-a3-prints-speakers-and-keeps-words-apart.test.ts` reads the words and shapes the sheet draws.
- `apps/web/app/dashboard/[eventId]/seating/a-print-says-what-it-was-not-given.test.ts` calls both routes over a stand-in database as each helper and as the couple.

Each was seen failing with its fix undone.

Not done here:
- The speakers in 3D. That is owner question O7 (the 6 Dec "Add to the room with pictures" BUILD_NOTE).
- A booth in the foyer is left off the guest's 2D hall map (it stays in 3D), so its supplier card can be tapped only in 3D. Pinning foyer booths at the hall's edge with an "in the foyer" mark is the owner's call.

SPEC IMPACT: None. This finishes surfaces the seat-plan decisions already name (the guest map grows into the 3D room, every part prints on the A3, a print says why it has no names). No product rule changes and no new screen.

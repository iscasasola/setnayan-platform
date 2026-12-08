# Seat plan · one small menu on what you tap

**Drawing for the owner's approval. No product code in this PR.** Fable drew it; Opus builds it after the owner's yes.

- **Open:** `index.html` in this folder. Three views in one page: **Proposed · Now · Notes and questions**.
  The still pictures need no script. The "Try it" block at the top is a working prototype (tap, drag, pinch, Find) and is the only part that runs a script.
- **Evidence of today's editor:** `now/` (21 screenshots, 375 and 1440, light and dark).
- **Proof of the drawing:** `proposed/` (375 light, 375 dark, 1440).
- **Sources of the page:** `src/` (`node src/build.mjs .` rebuilds `index.html`).

## The ask

Owner, 8 Dec 2026, with a screenshot of Cale-Ice's real plan:

> "study the seat plan and make it easier to control and navigate the elements in the room, seats. maybe a small menu when tapped and instead of choosing all the available vendors, maybe a button that says pick a vendor. so the buttons will be minimal when an element is selected."

Earlier the same day: "it is also so hard to pick an item. and sometimes a popup covers the rest of the screen making me unable to move parts."

(The button reads **Pick a supplier**, by the word rules.)

## 1 · Find it before you build it

| | |
|---|---|
| **Exists** | One editor, `SeatingEditor` (`apps/web/app/dashboard/[eventId]/seating/_components/seating-editor.tsx`), shared by the couple's Guests › Seats and the venue supplier's Spaces. Three steps Room · Tables · People (drawing of 2 Dec). Venue parts (drawing of 5 Dec). The picked piece's controls live in `ContextDock`: `tableBar` (`data-seat-table-bar`) and `partBar` (`data-seat-part-bar`), plus the names card (`data-plan-table-names`), `BoothPickerPanel`, `VenuePartsDock`, `SeatPeoplePanel`. Search is `goToFound`. Zoom is `SeatZoomPill`. Notes are `stepNote`, `floorNote`, `sayRefused`. |
| **Missing** | A menu small enough to leave the plan usable; one button for the supplier; a way to reach a piece that lies under another; a map of where you are; a search that finds tables and room parts. |
| **Delta** | Move the dock's controls into one small menu anchored to the picked piece. Nothing new is stored: no table, no column, no migration. Same actions, same saves. |

Earlier rulings this touches, each raised as an owner question below, none silently reversed:

- **17 Jul, Context Dock, part 1**: deleted a pop-up anchored to the table because it sat on the table. This menu sits outside the piece's outline and leaves during a drag.
- **1 Nov, "SEATS 2D IS THE ROOM, LIST IS THE PEOPLE"** (DECISION_LOG): a name on the 2D plan does nothing. Code: `if (roomOnly) return;` in both chair handlers. Question 2 asks to open chairs in the People step only.
- **24 Nov, house rule K3**: every layer on top dims and locks the page. Question 1 asks that the small menu count as selection chrome, like a toast.
- **5 Dec venue parts** (bottom bar) and **6 Dec part bar**: same controls, new home.

## 2 · Today, measured

Dev lab `/dev/guests-lab?part=screen&gview=seats&big=1&parts=proposed` on sample data, `origin/main` at `f4ec586428`. Phone 375 × 812, the plan at Fit; the floor is 375 × 505 px. "Covered" is the card alone, then the card with the thumb row pinned under it.

| Piece | What a tap shows | Controls | Card, px | Floor covered |
|---|---|---|---|---|
| Nothing picked | thumb row | 5 | 375 × 86 | 17% |
| Table (Tables) | bar + names card + turn dot; More is a list of 8 rows | 5 + 8 | 343 × 56; More 160 × 487 | 10% / 30%; More 33% |
| Booth | card with every supplier as a chip | 13, +1 per booked supplier | 343 × 494 | 80% / 100% |
| Stage | bar | 1 | 343 × 56 | 10% / 32% |
| Dance floor | card | 10 | 343 × 156 | 28% / 52% |
| Truss | card | 6 | 343 × 210 | 38% / 63% |
| Door | card | 9 | 343 × 248 | 45% / 70% |
| Section divider | card | 6 | 343 × 156 | 28% / 52% |
| Tunnel | card | 9 | 343 × 252 | 46% / 71% |
| Standing table | card; its note wraps one word a line | 3 | 343 × 355 | 64% / 92% |
| Foyer | bar; the bar and the thumb row jump onto the hall | 2 | 343 × 56 | 10% / 32% |
| Table (People) | leaves the plan for the list, then a full-screen sheet | 38 | 375 × 812 | all of it |
| Chair or guest | nothing in 2D (the 1 Nov ruling) | 0 | none | none |
| People, nothing picked | the To seat tray | varies | 375 × 242 | 48% |

**Why a piece is hard to pick.** A table is drawn 20 × 20 px but its press is 9 × 9 px (the hub only). Twenty parts of the sample room make 14 overlapping pairs of press boxes. The centre of the dance floor picks the truss. The centre of the Foyer picks a standing table. Cale-Ice's room has more of everything, so this is the low end.

**At 1440 × 900:** floor 1136 × 701; table bar 1376 × 56 (8% / 21%); booth card 1376 × 362 (52% / 67%). A left rail lists tables and parts.

**Today's Find:** guests only. Enter jumps to the first match. No list.

**Not walked, said plainly:** the 3D room and the List's chair flows; the venue supplier's Spaces; Cale-Ice's live plan (nothing was written to prod, and it was not opened). Dark was forced with `html.dark`, because the dev lab is not a dark-ready route. The 1440 pictures are the pane's 800 × 500 scaled picture.

## 3 · The proposal

### One menu, anchored to the picked piece

- A small glass card: one **name line** (what it is, one fact) and one **row of at most three actions, then More (⋯)**.
- It sits **above** the piece; **below** when the piece is near the top. It never sits on the piece. It keeps 8 px from the screen's edges.
- At most one action is the **main** button (Pick a supplier, Pick a guest, People). The rest are quiet.
- **Numbers change in one line.** Seats, Size, Slide, Width and Height turn the same card into a single row with a back arrow. Nothing new covers the plan.
- **Lists are sheets.** More, Pick a supplier, Pick a guest, People, Style, Leads to and "What is here" rise as the house `Sheet` at half, with the shared dim, and close back to the same pick.
- Tapping empty floor lets go. There is no Done button.

### Which actions, by kind

| Piece | In the menu | Opens as one line | In More |
|---|---|---|---|
| Table | Turn · Seats · Style | Seats: minus, count, plus | Name · Kind · Swap places · Join to another table · Remove |
| Serpentine table | Turn · Seats · Flip | Seats | Style · Shape · Chairs on one side or both · Name · Kind · Remove |
| Table, in People | **People** | none | Name · Kind |
| Seat with a guest | Move · Unseat | none | Open their card · Swap with someone · Remove this chair |
| Empty seat | **Pick a guest** | none | Remove this chair |
| Booth, no supplier | **Pick a supplier** · Size | Size: W, L | Name · What it offers · Shape · Remove |
| Booth with a supplier | Change · Size | Size: W, L | See their card · What they offer · Shape · Remove |
| Stage | Size | Size: W, L | none; it cannot be removed |
| Dance floor | Size · Height | Size · Height | Shape · Remove |
| Door | Slide · Width · Add tunnel, or Tunnel | Slide · Width | Main or service door · Move to another wall · Remove |
| Section divider | Close it, or Open it · Slide | Slide | Remove |
| Tunnel | Size · Leads to | Size: W, L | Stands in the Foyer or the hall · Remove |
| Truss | Size | Size: W, L | Use a standard size · Remove |
| Standing table | One more | none | Remove |
| Foyer | Room size | none | Name · Remove |
| Any piece, wrong step | Edit in Room, or Edit in Tables | none | none |
| Any piece, view only | Take over | none | none |

Every control of today's bars and cards has a home in this table. None is lost.

### Pick a supplier

One button. It opens a sheet: a search box, **Booked** first (a supplier already at another booth says so and moves here), then **Type a name** for a supplier booked elsewhere. No chips on the plan, ever. After a pick the menu's name line is the supplier, the button becomes **Change**, and a toast offers Undo.

### A seat versus its table

- Room and Tables: a chair is part of its table. A tap on it picks the table.
- People: a tap picks the table and brings it close, so its chairs are big enough to tap. A tap on a chair then picks that seat. An empty seat shows **Pick a guest**; a seated one shows **Move** and **Unseat**. The arrow by the name goes back up to the table.
- The table's **People** button lists that table's people in a half sheet over the plan. A row there picks that seat.

### Pieces that overlap

- The step's own pieces come first: tables in Tables and People, room parts in Room.
- Then the smallest piece under the finger.
- Tap the same spot again: the pick goes to the next piece there. The name line says "1 of 2".
- Tap "1 of 2": a short list, **What is here**.
- Nothing under the finger: a near miss within 22 px picks the nearest piece. This is what makes a 0.5 m booth or a door pickable.
- The truss lies over everything inside it, so it is always the last of the pieces under a tap. The Foyer is picked by its name.

### Out of the way while you drag

- The menu fades as a drag starts (Quick, 200 ms) and returns where the piece lands (Release, 280 ms).
- While you pan, it rides with the piece. Once the piece is off screen, a chip on that edge names it; a tap brings it back.
- On a phone: pick first, drag second. A piece that is not picked lets the drag move the plan. (Kept from today.)

### Getting around

- **Pan** with one finger on the floor. **Pinch** to zoom. The pill keeps Fit, minus, plus.
- **Mini map**, bottom left, only while part of the room is off screen. Tap or drag in it to go there. It hides while a toast, a sheet or Find is open.
- **Find**: one box for tables, guests and room parts. Results are a short list above the keyboard. A row glides the plan there, picks the piece (or the seat) and shows its menu.

### Phone versus computer

| | Phone | Computer |
|---|---|---|
| Pick | tap | click; hover shows the outline first |
| Move | pick, then drag | drag at once |
| More | the three dots | the three dots, or right-click |
| Keys | none | arrows 0.1 m · Shift + arrows 0.5 m · R turn · Delete · Esc lets go · Tab next piece · `/` Find |
| List of pieces | Find | the left rail stays; a row picks the piece and shows the same menu |

### Every state

| State | What shows |
|---|---|
| No tables | Today's start card, unchanged. Room parts are still picked the same way. |
| Nothing picked | The thumb row only. |
| A refused move | The piece goes back. A toast says why in plain words ("Too close to Table 19.") and offers **Nearest spot**. |
| A spot it cannot take, mid-drag | The piece wears the dashed danger line. |
| A failed save | The piece stays where you put it with a dashed danger outline. "Couldn't save the move" and **Try again**. Never shown as saved. |
| Seats below the people seated | Refused, with the reason: "12 people sit here. Move one first." |
| Find, no match | "No one matches", with the way out. Never an empty list. |
| Pick a guest, everyone seated | "Everyone has a seat. Move someone here from another table instead." |
| View only (someone else is editing) | The menu's one action is Take over. |
| Dark | The page is flat; the top block carries the glow. Shown in the drawing and in the prototype's Dark button. |

## 4 · What it removes, changes, keeps

- **Removed:** the bar and the cards over the thumb row; the supplier chips in the booth card; the dark names card on a tapped table; each card's Done and Remove buttons.
- **Changed:** part 1 of the 17 Jul Context Dock ruling (an anchored menu returns, outside the piece's outline); the 5 Dec bottom bar (same controls, in the menu; the corner dots show only while Size is open); the 1 Nov ruling, in People only (question 2).
- **Kept:** the three steps; first touch takes the edit; the thumb row; Fit and zoom; the start card; the turn dot; drag to move; Undo on every change; routes, anchors, actions and the Ugat map.

## 5 · Questions for the owner

Function questions only. Each has my pick.

1. **May the small menu leave the plan live behind it, with no dim?** Pick: **yes.** A dim would stop the drag, which is the complaint. Whatever the menu opens still dims and locks.
2. **May a chair be tapped in the People step?** This reverses part of the 1 Nov ruling. Pick: **yes, in People only.** In Room and Tables a chair stays part of its table.
3. **Should a table's people open as a half sheet over the plan, instead of leaving for the list?** Pick: **yes.**
4. **May a booth carry a typed name, for a supplier booked elsewhere?** Today every unlinked booth prints SETNAYAN. Pick: **yes.** The name shows on the plan and the prints, opens no card and links to no one.
5. **Who is listed in "Pick a supplier"?** Pick: **booked only, then "Type a name".**
6. **A mini map, shown only while part of the room is off screen?** Pick: **yes.**
7. **Should Find also find tables and room parts, as a list?** Pick: **yes.**

Question 4 is the only one that may need a place to keep the typed name. The builder checks first whether the booth's own label already carries it (a flag or column flip beats new schema); if it needs a column, that is a migration PR with `do-not-auto-merge` and the controller's GO.

## 6 · For the builder (Opus), after the owner's yes

Improve in place. One PR if questions 2 to 4 are all yes or all no; otherwise split by question.

1. **Wait for the open work in the same file:** PR 8911 and PR 8916 (label words) and the cloud builder's fixes (parts snapping back, the tunnel's drag and snap to a door, press sizes, the sheet that blocks the plan). Rebase nothing; start from `origin/main` after they land.
2. **The menu is `ContextDock`'s new face, not a second dock.** Keep one home for the picked piece's controls. `tableBar` and `partBar` supply the same handlers; their bars go. Keep `data-seat-table-bar` and `data-seat-part-bar` on the new menu so the guards and tests that anchor on them still hold.
3. **Placement:** from the picked piece's screen box; above, else below; clamp 8 px. Transform and opacity only. Tokens: Quick 200, Release 280, Settle. Reduced motion: no fade, no glide.
4. **Strips:** Seats, Size, Slide, Width, Height reuse today's steppers inside the menu row.
5. **Sheets:** More becomes the house `Sheet` at half on a phone (today it is a tall list). Choices inside it use `PickMenu`.
6. **Pick a supplier:** `BoothPickerPanel` becomes the sheet's body: search, booked first, "Type a name". Booked comes from `BOOKED_EVENT_VENDOR_STATUSES` (`lib/vendor-funnel.ts`), never a second list.
7. **Picking:** one hit test for the floor (step's pieces first, smallest first, cycle on the same spot, 22 px near miss). Give a table its whole drawn disc as the press, not the hub only (`tablePress`, `onHubPointerDown`, `onTapDown`). This overlaps the cloud builder's press-size fix: read what landed first.
8. **People:** question 2 lifts `if (roomOnly) return;` in the chair handlers for the People step only. Question 3 opens `SeatPeoplePanel` in a `Sheet` over the plan instead of changing `seat=list`. Headcount stays with `lib/guests.ts`.
9. **Find:** extend `goToFound` to return a list (tables, guests, parts). The field stays in the `ThumbRow`.
10. **Mini map:** one small SVG of the pieces already in memory. No new read.
11. **Honest states:** a refused move goes through `sayRefused` with "Nearest spot"; a failed save keeps the piece, marks it, and offers Try again. Copy `lib/guests-read-is-honest.test.ts` for the guard.
12. **Proof:** 375 light and dark, and desktop, beside this drawing; every kind in the table of section 3 tapped once; the venue supplier's Spaces walked too, since it shares the editor.

No new read per screen, no new table. `revalidatePath` stays as today's saves have it.

## 7 · Follow-ups seen on the walk (not part of this drawing)

1. The standing table's note wraps one word a line, which makes its card 355 px tall.
2. With the Foyer picked, the bar and the thumb row jump up onto the hall.
3. The names card is clipped 12 px at the left edge.
4. On a phone the table's More opens as a tall list, not the house `Sheet`.

Items 1 to 3 disappear if this drawing is built, because those cards go. Item 4 is step 5 above.

## 8 · Look calls I made (the controller's to change)

- The menu rides on the piece, not in a fixed bar.
- Glass card, hairline, the floating-layer shadow in light and none in dark.
- Icon and word on every action; More is the three dots alone.
- The mini map is 124 px wide on a phone, 176 px on a computer.
- The main button in the menu and the floating Add button are both accent-filled. If the one-main-button rule counts the Add button, the menu's main button turns neutral.

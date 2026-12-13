# Seat plan · one small menu on what you tap

**Approved as revised on 9 Dec 2026. All six questions are answered (§ 5). No product code in this PR.** Fable drew it; Opus builds it, started by the controller once the seat-plan fixes in flight have landed.

- **Open:** `index.html` in this folder. Three views in one page: **Proposed · Now · Notes and questions**.
  The still pictures need no script. The "Try it" block at the top is a working prototype (tap, drag, pinch, Find) and is the only part that runs a script.
- **Evidence of today's editor:** `now/` (21 screenshots, 375 and 1440, light and dark).
- **Proof of the drawing:** `proposed/` (375 light, 375 dark, 1440 light and dark), taken from the prototype.
- **Sources of the page:** `src/` (`node src/build.mjs .` rebuilds `index.html`).

## The ask

Owner, 8 Dec 2026, with a screenshot of Cale-Ice's real plan:

> "study the seat plan and make it easier to control and navigate the elements in the room, seats. maybe a small menu when tapped and instead of choosing all the available vendors, maybe a button that says pick a vendor. so the buttons will be minimal when an element is selected."

Earlier the same day: "it is also so hard to pick an item. and sometimes a popup covers the rest of the screen making me unable to move parts."

(The button reads **Pick a supplier**, by the word rules.)

## Decided by the owner, 8 Dec (drawn as decided, not asked again)

| # | The owner's words | What the drawing does |
|---|---|---|
| 1 | "maybe have the navigation on the upper part? so we still get to access the whole floor plan?" | **The tools are at the top.** Find, Fit, zoom and Add sit in the top block under the three steps. Nothing is pinned over the floor. The floor runs to the bottom of the screen. |
| 2 | "we can move them, apply settings. for room and tables. then, only people will create that people control." | **Each step has its own controls.** Room and Tables: tap a piece to move it and change its settings. No guest or seat control appears there. People: the only step with guest and seat controls. Nothing is edited there. |
| 3 | The owner's screenshot: a tapped booth raised a panel over about 60% of the screen, listing every booked supplier and two stations. | **One button, not a wall of suppliers.** The booth wears a small menu. "Pick a supplier" opens the picker. |

Ruling 2 settles two things the first version of this drawing asked about: a chair can be tapped in People, and only there; a table's people open over the plan in People.

Ruling 1 changes a house rule for this screen: "tools at the thumb" (`ThumbRow`) moves to the top block in the seat-plan editor. The same row, the same controls, a new place.

## 1 · Find it before you build it

| | |
|---|---|
| **Exists** | One editor, `SeatingEditor` (`apps/web/app/dashboard/[eventId]/seating/_components/seating-editor.tsx`), shared by the couple's Guests › Seats and the venue supplier's Spaces. Three steps Room · Tables · People (drawing of 2 Dec). Venue parts (drawing of 5 Dec). The picked piece's controls live in `ContextDock`: `tableBar` (`data-seat-table-bar`) and `partBar` (`data-seat-part-bar`), plus the names card (`data-plan-table-names`), `BoothPickerPanel` (with `STATION_BOOTHS`: the front desk and the custom booth), `VenuePartsDock`, `SeatPeoplePanel`. Search is `goToFound`. Zoom is `SeatZoomPill`. The tools row is `ThumbRow`. Notes are `stepNote`, `floorNote`, `sayRefused`. |
| **Missing** | A menu small enough to leave the plan usable; one button for the supplier; tools that do not sit on the floor; controls that follow the step; a way to reach a piece that lies under another; a map of where you are; a search that finds tables and room parts. |
| **Delta** | Move the dock's controls into one small menu anchored to the picked piece. Move the tools row to the top block. Scope each control to its step. Nothing new is stored: no table, no column, no migration. Same actions, same saves. |

Earlier rulings this touches. None is silently reversed.

- **17 Jul, Context Dock, part 1**: deleted a pop-up anchored to the table because it sat on the table. This menu sits outside the piece's outline and leaves during a drag. The dock's other rules stand: one home for the picked piece's controls.
- **1 Nov, "SEATS 2D IS THE ROOM, LIST IS THE PEOPLE"** (DECISION_LOG): a name on the 2D plan does nothing. Code: `if (roomOnly) return;` in both chair handlers. The owner's ruling 2 keeps this in Room and Tables and opens chairs in People.
- **24 Nov, house rule K3**: every layer on top dims and locks the page. Decision 1 (§ 5): the small menu counts as selection chrome, like a toast, and draws no dim.
- **5 Dec venue parts** (bottom bar) and **6 Dec part bar**: same controls, new home.
- **House rule "tools at the thumb"**: changed for this editor by the owner's ruling 1.

## 2 · Today, measured

Dev lab `/dev/guests-lab?part=screen&gview=seats&big=1&parts=proposed` on sample data, `origin/main` at `f4ec586428`. Phone 375 × 812, the plan at Fit; the floor is 375 × 505 px. "Covered" is the card alone, then the card with the thumb row pinned under it.

| Piece | What a tap shows | Controls | Card, px | Floor covered |
|---|---|---|---|---|
| Nothing picked | thumb row | 5 | 375 × 86 | 17% |
| Table (Tables) | bar + names card + turn dot; More is a list of 8 rows | 5 + 8 | 343 × 56; More 160 × 487 | 10% / 30%; More 33% |
| Booth | card with every booked supplier and two stations | 13, +1 per booked supplier | 343 × 494 | 80% / 100% |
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

**Why a piece is hard to pick.** A table is drawn 20 × 20 px but its press is 9 × 9 px (the hub only). Twenty parts of the sample room make 14 overlapping pairs of press boxes. The centre of the dance floor picks the truss. The centre of the Foyer picks a standing table. Cale-Ice's room has 19 tables, 21 supplier spots and 26 room parts, so the sample room is the low end.

**At 1440 × 900:** floor 1136 × 701; table bar 1376 × 56 (8% / 21%); booth card 1376 × 362 (52% / 67%). A left rail lists tables and parts.

**The owner's own screen** (their screenshot of 8 Dec, described to me by the controller; I did not measure it). A computer about 1000 px wide, Room step, booth 2 tapped. A panel from the bottom covers about 60% of the screen: five booked suppliers, two stations, then a bar with shape, W, L, delete and close. The plan is a strip about 180 px tall, cut off at the first row of tables. Find, zoom and Add are under the panel.

**Defect on that screen:** the left rail's footer ("221 seated · 7 to seat") lies on top of the "Table 8" row. Text over text. In the drawing the footer sits under the list and the list scrolls above it.

**Today's Find:** guests only. Enter jumps to the first match. No list.

**Not walked, said plainly:** the 3D room and the List's chair flows; the venue supplier's Spaces; Cale-Ice's live plan (nothing was written to prod, and it was not opened). Dark was forced with `html.dark`, because the dev lab is not a dark-ready route. The 1440 pictures are the pane's 800 × 500 scaled picture.

## 3 · The proposal

### The layout: tools on top, the floor free

- The top block holds, in order: the title, the three steps, then one row of tools: **Find · Fit, minus, plus · Add**.
- On a phone the top block is 208 px. The floor is everything under it.
- On a computer the steps and the tools share one row beside the title. The left rail stays.
- Nothing is pinned over the floor. Only two things ever sit on it: the small menu of the picked piece, and the mini map while part of the room is off screen.
- Toasts and Find's results drop from the top of the floor, under the tools.
- A list opens as the house `Sheet` at half on a phone. On a computer it is a panel at the right side, 380 px, over a light dim; the whole room stays visible beside it.

### One menu, anchored to the picked piece

- A small glass card: one **name line** (what it is, one fact) and one **row of at most three actions, then More (⋯)**.
- It sits **above** the piece; **below** when the piece is near the top. A chair's menu sits on the outer side of its table. It never sits on the piece. It keeps 8 px from the screen's edges.
- At most one action is the **main** button (Pick a supplier, Pick a guest, People). The rest are quiet.
- **Numbers change in one line.** Seats, Size, Slide, Width and Height turn the same card into a single row with a back arrow. Nothing new covers the plan.
- **Lists are sheets.** More, Pick a supplier, Pick a guest, People, Style, Leads to and "What is here" open as described above and close back to the same pick.
- Tapping empty floor lets go. There is no Done button.

### The tap menu, by step and by kind (owner's ruling 2)

| Piece | 1 Room | 2 Tables | 3 People |
|---|---|---|---|
| Table | Edit in Tables | Move · Turn · Seats · Style · More | **People** (who sits here) |
| Serpentine table | Edit in Tables | Move · Turn · Seats · Flip · More | **People** |
| Chair with a guest | part of its table | part of its table | Move · Unseat · Open their card |
| Empty chair | part of its table | part of its table | **Pick a guest** |
| Booth | Move · **Pick a supplier**, or Change · Size · More | Edit in Room | Edit in Room |
| Stage | Move · Size | Edit in Room | Edit in Room |
| Dance floor | Move · Size · Height · More | Edit in Room | Edit in Room |
| Door | Slide · Width · Tunnel · More | Edit in Room | Edit in Room |
| Section divider | Open it, or Close it · Slide · More | Edit in Room | Edit in Room |
| Tunnel | Move · Size · Leads to · More | Edit in Room | Edit in Room |
| Truss | Move · Size · More | Edit in Room | Edit in Room |
| Standing table | Move · One more · More | Edit in Room | Edit in Room |
| Foyer | Room size · More | Edit in Room | Edit in Room |
| **Find**, at the top | room parts, then tables | tables, then room parts | guests, then tables |
| **Add**, at the top | a room part | a table | the people still to seat |

- "Move" is a drag of the picked piece. It is not a button.
- "Edit in Room" and "Edit in Tables" are one quiet button that changes the step and keeps the pick.
- In People, a table has no settings and no More. A chair has no "Remove this chair": chairs are counted in Tables, under Seats.
- In People, **Move** then a tap on a chair: an empty chair takes the guest; a taken chair trades the two seats. One toast, with Undo.
- Someone else is editing: every menu's one action is **Take over**.

### What each action opens

| Piece | In the menu | Opens as one line | In More |
|---|---|---|---|
| Table | Turn · Seats · Style | Seats: minus, count, plus | Name · Kind · Swap places · Join to another table · Remove |
| Serpentine table | Turn · Seats · Flip | Seats | Style · Shape · Chairs on one side or both · Name · Kind · Remove |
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

Every control of today's bars and cards has a home in these two tables. None is lost.

### Pick a supplier (owner's ruling 3)

One button on the booth's menu. It opens the picker: a search box, **Booked** first (a supplier already at another booth says so and moves here), then **Stations**: Front desk, and Custom booth (you name it, for a supplier booked elsewhere). These are the two stations of today's panel. No list of suppliers on the plan, ever. After a pick the menu's name line is the supplier, the button becomes **Change**, and a toast offers Undo.

### Pieces that overlap

- The step's own pieces come first: tables in Tables and People, room parts in Room.
- Then the smallest piece under the finger.
- Tap the same spot again: the pick goes to the next piece there. The name line says "1 of 2".
- Tap "1 of 2": a short list, **What is here**.
- Nothing under the finger: a near miss within 22 px picks the nearest piece. This is what makes a 0.5 m booth or a door pickable.
- The truss lies over everything inside it, so it is always the last of the pieces under a tap. The Foyer is picked by its name.
- In People, a picked table glides close, so its chairs are big enough to tap.

### Out of the way while you drag

- The menu fades as a drag starts (Quick, 200 ms) and returns where the piece lands (Release, 280 ms).
- While you pan, it rides with the piece. Once the piece is off screen, a chip on that edge names it; a tap brings it back.
- On a phone: pick first, drag second. A piece that is not picked lets the drag move the plan. (Kept from today.)

### Getting around

- **Pan** with one finger on the floor. **Pinch** to zoom. Fit, minus and plus are in the top row.
- **Mini map**, bottom left, only while part of the room is off screen. Tap or drag in it to go there. It hides while a toast, a sheet or Find is open.
- **Find**, in the top row. It follows the step (see the table). Results are a short list under the tools. A row glides the plan there, picks the piece (or the seat) and shows its menu.

### Phone versus computer

| | Phone | Computer |
|---|---|---|
| Top block | title, steps, tools: three rows | title, steps and tools in one row |
| Pick | tap | click; hover shows the outline first |
| Move | pick, then drag | drag at once |
| More | the three dots | the three dots, or right-click |
| Lists | `Sheet` at half | a panel at the right, light dim, the room still in view |
| Keys | none | arrows 0.1 m · Shift + arrows 0.5 m · R turn · Delete · Esc lets go · Tab next piece · `/` Find |
| List of pieces | Find | the left rail stays; a row picks the piece and shows the same menu; its footer sits under the list |

### Every state

| State | What shows |
|---|---|
| No tables | Today's start card, unchanged. Room parts are still picked the same way. |
| Nothing picked | The top block and the bare floor. |
| A refused move | The piece goes back. A toast says why in plain words ("Too close to Table 19.") and offers **Nearest spot**. |
| A spot it cannot take, mid-drag | The piece wears the dashed danger line. |
| A failed save | The piece stays where you put it with a dashed danger outline. "Couldn't save the move" and **Try again**. Never shown as saved. |
| Seats below the people seated | Refused, with the reason: "12 people sit here. Move one first." |
| Find, no match | "No one matches", with the way out. Never an empty list. |
| Pick a guest, everyone seated | "Everyone has a seat. Move someone here from another table instead." |
| View only (someone else is editing) | The menu's one action is Take over. |
| Dark | The page is flat; the top block carries the glow. Shown in the drawing and in the prototype's Dark button. |

## 4 · What it removes, changes, keeps

- **Removed:** the bar and the cards over the floor; the booth panel that lists every supplier; the dark names card on a tapped table; each card's Done and Remove buttons; the To seat tray pinned over the floor (its people are under Add in People).
- **Changed:** the tools row moves from the bottom to the top block (owner's ruling 1); controls follow the step (owner's ruling 2); part 1 of the 17 Jul Context Dock ruling (an anchored menu returns, outside the piece's outline); the 5 Dec bottom bar (same controls, in the menu; the corner dots show only while Size is open); the 1 Nov ruling holds in Room and Tables, and chairs answer in People.
- **Kept:** the three steps; first touch takes the edit; Fit and zoom; the start card; the turn dot; drag to move; Undo on every change; the left rail on a computer; routes, anchors, actions and the Ugat map.

## 5 · The six questions, answered (9 Dec 2026)

All six are decided. The drawing is approved as revised. Nothing here is still open.

| # | Question | Decided | By |
|---|---|---|---|
| 1 | May the small menu leave the plan live behind it, with no dim? | **Yes.** No dim behind the small menu. Whatever the menu opens still dims and locks. | Controller, 9 Dec |
| 2 | Should a table's people open over the plan, instead of leaving for the list? | **Yes.** The tap picks the table and brings it close; its People button lists that table's people over the plan. | Controller, 9 Dec |
| 3 | May a custom booth's name print in place of SETNAYAN? | **Yes.** A custom booth prints its own name on the plan and the prints. It opens no card and links to no one. | **Owner, 9 Dec** |
| 4 | Who is listed in "Pick a supplier"? | **Booked only, then the two stations** (Front desk, Custom booth). | **Owner, 9 Dec** |
| 5 | A mini map? | **Yes**, only while part of the room is off screen. | Controller, 9 Dec |
| 6 | Should Find follow the step? | **Yes.** Room parts in Room, tables in Tables, guests in People, with the next nearest kind after. | Controller, 9 Dec |

Decision 3 needs no new storage: the custom booth already keeps its own label.

## 6 · For the builder (Opus)

Improve in place. One PR.

1. **Wait for the open work in the same file:** the booth-cap save fix, the tunnel builder and the Pick-a-supplier quick fix, plus PR 8911 and PR 8916 (label words) and the cloud builder's fixes (parts snapping back, press sizes, the sheet that blocks the plan). All touch `seating-editor.tsx`. The controller starts this build after they land. Rebase nothing; start from `origin/main` after they land.
2. **Decision rows first** (corpus `DECISION_LOG.md`): the tools row on top in the seat-plan editor (owner, 8 Dec); controls scoped to the step (owner, 8 Dec); the booth panel replaced by one button; the K3 exemption for the small menu (decision 1); a custom booth prints its own name (owner, 9 Dec); "Pick a supplier" lists booked suppliers then the two stations (owner, 9 Dec); the change to Context Dock part 1.
3. **The tools row is the same `ThumbRow`, moved.** Render it inside the top block, for the couple's Seats and the venue supplier's Spaces alike, since they share the editor. Do not make a second row.
4. **The menu is `ContextDock`'s new face, not a second dock.** Keep one home for the picked piece's controls. `tableBar` and `partBar` supply the same handlers; their bars go. Keep `data-seat-table-bar` and `data-seat-part-bar` on the new menu so the guards and tests that anchor on them still hold.
5. **Step scope:** one table in `lib/` maps step × kind to actions (the table in section 3). The menu reads it; no per-kind `if` in the component.
6. **Placement:** from the picked piece's screen box; above, else below; a chair's menu on the outer side of its table; clamp 8 px. Transform and opacity only. Tokens: Quick 200, Release 280, Settle. Reduced motion: no fade, no glide.
7. **Strips:** Seats, Size, Slide, Width, Height reuse today's steppers inside the menu row.
8. **Lists:** More becomes the house `Sheet` at half on a phone (today it is a tall list). On a computer the same `Sheet` docks right. Choices inside it use `PickMenu`.
9. **The booth's printed name:** where an unlinked booth prints SETNAYAN today, a custom booth prints its own label (decision 3). Find every place that prints it, the plan and the A3 export alike; no new column.
10. **Pick a supplier:** `BoothPickerPanel` becomes the picker's body: search, booked first, then `STATION_BOOTHS`. Booked comes from `BOOKED_EVENT_VENDOR_STATUSES` (`lib/vendor-funnel.ts`), never a second list. The pick still goes through `setBoothType`.
11. **Picking:** one hit test for the floor (step's pieces first, smallest first, cycle on the same spot, 22 px near miss). Give a table its whole drawn disc as the press, not the hub only (`tablePress`, `onHubPointerDown`, `onTapDown`). This overlaps the cloud builder's press-size fix: read what landed first.
12. **People:** lift `if (roomOnly) return;` in the chair handlers for the People step only. The table's People button opens `SeatPeoplePanel` in a `Sheet` over the plan instead of changing `seat=list` (decision 2). Move onto a taken chair is one swap in a single save, never two writes that can half-fail; reuse the seat-assignment action in `actions.ts`, do not add a second one. Headcount stays with `lib/guests.ts`.
13. **Find:** extend `goToFound` to return a list, ordered by step.
14. **Mini map:** one small SVG of the pieces already in memory. No new read.
15. **The rail footer:** give the list its own scroll area and put the footer under it, so it never lies on a row.
16. **Honest states:** a refused move goes through `sayRefused` with "Nearest spot"; a failed save keeps the piece, marks it, and offers Try again. Copy `lib/guests-read-is-honest.test.ts` for the guard.
17. **Proof:** 375 light and dark, and desktop, beside this drawing; every cell of the step table tapped once; the venue supplier's Spaces walked too.

No new read per screen, no new table. `revalidatePath` stays as today's saves have it.

## 7 · Follow-ups seen on the walk (not part of this drawing)

1. The left rail's footer lies on a table's row at about 1000 px wide (the owner's screenshot). Step 15 above fixes it; it can also ship alone, sooner.
2. The standing table's note wraps one word a line, which makes its card 355 px tall.
3. With the Foyer picked, the bar and the thumb row jump up onto the hall.
4. The names card is clipped 12 px at the left edge.
5. On a phone the table's More opens as a tall list, not the house `Sheet`.

Items 2 to 4 disappear if this drawing is built, because those cards go. Item 5 is step 8 above.

## 8 · Look calls I made (the controller's to change)

- The menu rides on the piece, not in a fixed bar.
- Glass card, hairline, the floating-layer shadow in light and none in dark.
- Icon and word on every action; More is the three dots alone.
- Toasts drop from the top of the floor, since the bottom is no longer where the tools are.
- On a computer the side panel's dim is light and does not blur, so the room stays readable beside it. On a phone the dim is the house one.
- The mini map is 124 px wide on a phone, 176 px on a computer.
- The main button in the menu and the Add button in the top row are both accent-filled. If the one-main-button rule counts the Add button, the menu's main button turns neutral.

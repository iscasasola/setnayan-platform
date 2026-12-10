# Seat plan · seating inside the Guests list: hand-over (10 Dec 2026)

A drawing you can press. Not app code: nothing in the app reads it.

- **Open:** `index.html` in any browser. One file, no outside fonts or scripts.
- **Three frames:** Guests (home for people) · Seating on the phone · Seating on the desktop.
- **Switches at the top:** Look (Light · Dark), State (Full · Everyone seated · No match · Failed to load), Phone layout (**B · the design**, A · to compare), Show (All · Guests · Phone · Desktop). On a real phone the page shows one screen at a time: Guests or Phone.
- **Starts from:** PR #8975 (`build-sessions/seat-plan-desktop-people-2026-12-10/`) and the shipped Guests list, guest card and seat plan. The words are the shipped words.

## The design (owner chose it on 10 Dec: "let's do this")

One connected product, in five parts.

1. **Guests is home for people.** The shipped Guests list: the real row, search, the "Show and sort" round, add a guest. A seated guest wears a quiet **"Table 5" tag**. A guest with no seat shows nothing. Tap the tag and seating opens at that table.
2. **Seating happens inside the Guests list.** Press "Seats" (the door that ships today, in the Guests | Seats pill). The list stays; a dark **table bar** rises at the thumb: ‹ · "Seating at Table 5 · 7/10 ▾" · › · ✕, and under it the people at that table as small faces, with dashed circles for the empty chairs.
   - **A tap on a guest seats them**, with their +1s. It asks only when they do not fit ("Seat Miguel + 1" · "Pick another table").
   - **A tap on a face in the bar** takes that guest (and their +1s) off the table.
   - **A full table** says so in the bar, and › gets a ring.
   - **✕ on the bar** ends seating. Rows open the guest again. One line, "Seat guests", brings the bar back.
   - **The mode is unmistakable:** the dark bar, and a small + at the end of every row. Both leave when seating ends.
   - **"No seat yet"** is on while you seat. A guest you just seated stays in view, with the tag, until you change table.
3. **The table picker is the overview.** Tap the table's name in the bar: all 12 tables, one line each, with the chairs in group colour and the count. Tap a line to seat there. The arrow opens a table: its seats, the small 2D plan with the way in, the guest's **"Find your seat" card on the Event Hub**, and **See it in 3D**.
4. **The guest card** has the Seat line (see below). Tap it and seating opens at that table. "Not seated" opens seating with that guest picked: the picker reads "Seat Lorna at…", tables with room say "Seat 8", full ones dim, and one tap seats them.
5. **The seat plan switch stays** Room · Tables · People · 3D. People is this seating screen. Room and Tables are still only sketched. 3D is for looking only: you turn it, you never move through it (see "3D" below).

**Desktop** is the same thing, wide. The Guests list is on the left (search, Show, tags, add). The tables are on the right: 12 compact tiles, and under them the open table with its seats, the 2D plan, the Event Hub card and 3D. **Click a table** and it becomes the "Seating at" table. **Click a guest** and they sit there. **Click a guest's name** and their card opens as a right-hand pane. **Click a seated name** and they come off. **Drag** also works: a guest onto any table, or a seated name onto an empty chair.

## 3D: look around, don't travel (owner, 10 Dec)

Owner: *"No need to travel around the 3d just rotatable so they see what their surrounding looks like."*

- **The "From above · Walk in" switch is gone** everywhere.
- **The open table's 3D preview, and "See it in 3D":** the room as seen from that table, at seated eye height. It opens facing the stage. Drag left or right to turn all the way around. One quiet hint, "Drag to look around", leaves after the first drag. The walls, the stage ("Stage"), the door ("Way in") and the other tables are drawn so you can tell where you are facing. The small preview turns the same way; a plain tap on it still opens 3D.
- **The 3D step** (3D in the top row): the whole room from above. Drag to turn the room around its centre. Tap a table to light it.
- **Accents** stay. Nothing moves you through the room.
- **Left as today, because they ship:** the guest card's "Watch Ana walk to it in 3D", and "Walk to your seat" on the guest's Event Hub card. Both are the guest's own walk to a seat, not this screen.
- **One thing to rule:** with the switch gone, a way between the two views is still needed inside the 3D step. I drew one quiet button: "See from Table 5" from above, "The whole room" from a table. If that is too close to the old switch, the table view can be reached only from "See it in 3D" on an open table.

## The guest card: what exists, what is missing, the delta

Rule 0, read from `app/dashboard/[eventId]/guests/_components/guest-card-body.tsx`.

- **Exists.** The card already has a "Seat" row. Its summary reads "Table 8 · Seat 2", "Not seated", or "Couldn't read their seat". The quick action "Seat" opens that row. Inside the row today: a **"Table" dropdown** ("Not seated" plus every table) that changes the table in place, a line saying who placed the seat, the "As Ana will see it" map, "Watch Ana walk to it in 3D", and the attire line.
- **Missing.** Who else is at the table. A way from the card into seating.
- **Delta (the only change drawn).** Inside the Seat row, one new line sits above the Table dropdown:
  - **Seated:** "Table 5 · Seat 3", then "with Ana and Luis" when their party sits with them, then "At their table: Joy · Edwin · Grace". A tap opens seating at that table.
  - **Not seated:** "Not seated", and "Seat Lorna ›". A tap opens seating with that guest picked.
  - **Can't come:** plain "Not seated", no door, as today.
  - **Priority (controller, 10 Dec):** one row under the Table dropdown: "Priority · 1 = nearest the stage", with a "Priority 4 ▾" pick of 1 to 4. The design has no picked-guest bar, so Priority lives here. Today it is the "P1–P4" chip on the seat plan row.
- **Kept as today:** the head, the four quick actions (Send invite · Call · Seat · Note), "Their ticket", every other row, and inside Seat the Table dropdown, the map and the 3D walk.

**Ruled (controller, 10 Dec).** The Table dropdown stays. It is shipped and deliberate ("the table, in place"), and it is the same single field, so the new line is a second door and not a second list. An earlier push of this drawing removed it; this one puts it back. In the drawing the pick works: tables without room for the party are dimmed.

## One list: how the two rows differ today

The Guests row and the seat plan row are two components today. The design draws the Guests row everywhere.

| | Guests list today (`GuestRowLine`, `guests-screen.tsx`) | Seat plan today (`MemberRow`, `seating-editor.tsx`; `guestRow`, `seat-list.tsx`) |
|---|---|---|
| Face | 40 px, one soft gold disc for everyone, a side dot on the face | 24 px `ChairAvatar`, a solid disc in the group colour (else the side) |
| Lines | Two: the name and a "+N" pill; then the role word · "Table 8", or an amber "No seat yet" | One: the name and a quiet badge (the table name, "unseated", or "Ana's +1") |
| Reply | A green ✓, or a pill: "No reply", "Can't come", "Maybe", "To invite" | Not shown |
| +1s | Their own rows, indented under their guest | A hint badge |
| Extras | None on the row. Swipe gives "Remove" or "Release seat" | A "P1–P4" chip and "Seat at… ▾" |
| Search | "Search guests". Enter adds a guest | "Search people…", names only, never adds |
| Filter | One "Show and sort" sheet. **It has no seat filter today** | "Only unseated" |
| Sections | By "Group by" (Role first) | "Unseated · N", then side or group, then "N not coming — not listed." |
| A tap | Opens the guest's card | Picks the guest to seat |

What the drawing does with that:

- Every list draws the Guests row: the 40 px face with the side dot, the "+N" pill, +1s as joined rows ("On Miguel's invitation"), the ✓ or the reply pill.
- The table is a small tag on the second line. It is the only new thing on the row.
- **"No seat yet" is a new option in Show.** With it, the amber "No seat yet" line leaves the row. I named it with the row's own words, not "Not seated".
- Chairs, the line of chairs on a table and the faces in the bar keep the **group colour**. Only list rows use the Guests face.
- The seat plan's "P1–P4" chip and "Seat at… ▾" are not on the row.
- The sample has no roles, so the drawing groups by Group. The shipped first grouping is Role.

## The numbers (390 × 844, a fresh screen, measured by the page itself)

| | Today | **This design (B)** | A, to compare |
|---|---|---|---|
| Bars | 361 px | 236 px (one row 56 · search row and table bar 180; the bar alone is 100) | 160 px |
| Room for the guest list | a tray | **604 px** | the tray, raised to half |
| Guest rows in view | | **8**, with the table bar up | 4, with the list open |
| Tables in view | about 480 px of tables | 1 · all 12 one tap away | 12 of 12 (684 px) |

## What changed from A, and why

- **The guest list is the screen.** A put the tables on the screen and the guests in a tray. Guests is already the list, so seating now happens in it: one list, one search, one place to add.
- **The tables moved into a bar and a picker.** One table at the thumb, all 12 one tap away. The list shows 8 rows, against 4 in A's open tray.
- **One tap seats.** In A you picked a name, then a table. Here the bar holds the table.
- **Name first still works**, from the guest card ("Not seated" opens seating with them picked).
- **Desktop follows:** the list moved to the left, the tables to the right, and a click on a guest seats them at the open table. A's desktop picked a name first.
- **Priority moved** to the guest card, because there is no picked-guest bar to hold it.
- **What it costs:** one table in view at a time on the phone; no drag on the phone.

Layout A stays behind "Phone layout: A · to compare". It is unchanged apart from drawing the same Guests row.

## Where it leaves #8975, and why

| # | #8975 | This drawing | Why |
|---|---|---|---|
| 1 | Phone keeps the app top bar and bottom nav | Seating is full screen | Owner ruling. |
| 2 | Guests \| Seats toggle in the top row | **Dropped** in full screen | ✕ already goes back to Guests. |
| 3 | Two header rows and a changes chip on the phone | One row. The count sits inside Done ("Done 12"). Desktop keeps its changes chip | One header row. |
| 4 | Table cards with faces and a "Tap to seat" line, as the screen | The Guests list is the screen. One table sits in a bar; all 12 are one-line rows in the picker (name · chairs in group colour · "7/10") | Owner, 10 Dec: seating happens in the guest list. |
| 5 | Tray "To seat" with its own row and search | The shipped Guests row, "Search guests" and the "Show and sort" round, with "No seat yet" on | One list (controller, 10 Dec). |
| 6 | Replies not shown; everyone listed to seat | The ✓ or the reply pill is on the row. "No seat yet" lists people who are coming and have no table. "3 no reply · 1 can't come" is one quiet line that switches Show to "No reply" | A live guest list. A change of behaviour: see "For the owner". |
| 7 | Pick a name, then a card | A tap seats at the bar's table. From the card, a picked guest then a table | Owner's idea, 10 Dec. |
| 8 | A picked bar for the name | No picked bar. The dark bar holds the table | The same. |
| 9 | One small plan in the open table | The open table (in the picker; on desktop, always open) shows the Guests' map with the way in, the "Find your seat" card and "See it in 3D" | Event Hub and 3D in one place. |
| 10 | "Seat Miguel and 1 of his 2?" | "Seat Miguel and 1 of the 2 +1s?" | A name does not tell us "his". |
| 11 | Desktop: table cards on the left, guests on the right | Desktop: guests on the left, 12 tiles and one open table on the right | Controller, 10 Dec. |
| 12 | While you drag, the card lights up | It lights up and its count turns into the answer: "Seat 7", "2 free", "Full" | You know before you let go. |
| 13 | 3D is its own frame | "See it in 3D" opens the room as seen from that table; drag to look around | Owner, 10 Dec: no travelling in 3D, just turning. |
| 14 | Guests list and guest card not drawn | Both drawn: the tag on the row, the Seat line on the card | Controller, 10 Dec. |
| 15 | Flat pictures, 375 wide | A page with script, 390 wide | The brief asked for a prototype you can press. The house standard says owner drawings are script-free; this is the asked-for exception. |

## Only sketched, not designed

- **Room** and **Tables** show the read-only plan and the picked table's names.
- No loading skeleton is drawn. The four states are full, everyone seated, no match, failed to load. "Failed to load" is drawn for seating only, not for the Guests frame.
- The Show sheet draws only "Show". Group by, Sort and the rest stay as they are on Guests today.
- The Guests frame draws the app's top bar and bottom nav as plain labelled bars. Select, settings, the card's other rows and "Their ticket" only say "As today".
- A Table or Priority change on the card counts toward Done when the card is opened inside seating. Opened from Guests it saves as the card saves today. Not designed further.
- On the desktop the card is a right-hand pane. Its door is the name inside a row that seats on a click: a small target, and no keyboard way in is drawn. Seated names in the open table do not open the card yet.

## For the owner

Only two things are still open.

1. **Guests | Seats is dropped** in full screen. ✕ goes back to Guests. OK?
2. **Desktop keeps the slim app bar.** Should desktop go full screen too?

### Settled by the controller, 10 Dec

- "No seat yet" is a new Show option, in the row's own words.
- The amber "No seat yet" line stays off the row: a tag when seated, nothing when not.
- You can add a guest while seating. Find-only applied to the old seat plan search, which this design replaces.
- The +1 form as shipped: the "+2" pill, joined rows, one tap moves the whole party.
- Group colour on chairs and on the faces in the bar; the Guests face on list rows.
- Priority lives on the guest card.
- The card's Table dropdown stays; the new Seat line is the way into seating.
- No drag on the phone: a tap is the main action on touch. Drag stays on the desktop.
- Desktop: a click on a guest's name opens the card; a click anywhere else on the row seats.
- In the picker with a guest picked, "Seat 8" is in ink at weight 600. Accent stays on the pressed or held thing.
- Not ruled, kept as drawn: people with no reply are not in "No seat yet"; one quiet line opens them, and they can still be seated.

## Renders (`renders/`)

- The design: `phone-light.png`, `phone-dark.png`, `desktop-light.png`, `desktop-dark.png`, `guests-light.png`, `guests-dark.png`, `guest-card-light.png`, `guest-card-dark.png`, `whole-page-light.png`, `whole-page-dark.png`.
- Phone moments: `phone-seated`, `phone-party-does-not-fit`, `phone-table-full-dark`, `phone-tables` (the picker), `phone-table-open` and `phone-table-open-2` (plan, Event Hub card, 3D), `phone-seat-one-guest` (a guest picked), `phone-bar-closed`, `phone-show-filter`, `phone-3d-from-table`, `phone-3d-from-table-turned`, `phone-3d-from-table-behind` (dark, turned to face away from the stage), `phone-3d-above`, `phone-3d-above-turned`, `phone-everyone-seated`, `phone-no-match`, `phone-failed`.
- Guest card: `guest-card-not-seated`, `guest-card-plus-ones`, `guest-card-priority` and `guest-card-table-pick` (the picks open), `desktop-guest-card`, `desktop-guest-card-dark`.
- Desktop moments: `desktop-seated`, `desktop-party-does-not-fit`, `desktop-3d-from-table`, `desktop-3d-from-table-turned` (dark), `desktop-3d-above`, `desktop-3d-above-turned` (Accents on), `desktop-thumb-turned`, `desktop-everyone-seated`, `desktop-failed`.
- Layout A, to compare: `phone-a-light`, `phone-a-dark`, `phone-a-name-picked`, `phone-a-party-does-not-fit`, `phone-a-list-open`, `phone-a-table-open-event-hub`.

## Checked

Walked in Chromium with a script, zero page errors:

- **Phone:** a tap seats, and the tag, the bar, Done and the Guests frame agree; a face takes a guest off; a +1's row seats the whole party; a full table says so; the does-not-fit question, and "Pick another table" opens the picker; the picker lists 12 and an open table shows the plan, the Event Hub card and 3D; ✕ closes the bar and a tap opens the card; "Not seated" on the card opens the picker with the guest picked (5 full tables dimmed) and one tap seats them.
- **Guests:** a tag opens seating at that table; a row opens the card; the Seat line for a seated guest, a guest who brings two, a +1 ("with Miguel and Luis"), and a guest who can't come (no door); Priority on the card (pick 1 to 4, Esc closes the pick first); the card's Table pick (move, and "Not seated"); "Seats".
- **Desktop:** the list is on the left; a click seats; a click on a name opens the card, and its Seat line seats at the open table; a click on a seated name takes them off; the does-not-fit question inside the open table; a full table; drag onto a table (the count turns into "Seat 8"); drag a seated name onto an empty chair; add a guest then seat them; 3D and back; ✕ with changes; Done.
- **3D:** "See it in 3D" opens the table view with its hint; a drag redraws it and the hint leaves; a drag on the small preview turns it and does not open 3D; "The whole room" goes to the view from above; a drag turns the room; a tap lights a table; Accents; the 3D step opens from above; the words "Walk in" and "From above" are nowhere on the screens.
- **States:** everyone seated, no match, failed to load, on phone and desktop. Light and dark.
- **Layout A:** still seats from a chip, opens from a Guests tag, and takes a picked guest from the card.
- **A real phone size** (390 × 844, touch): the frame is the screen; a tap seats; Guests, the card and the jump into seating all work.

## Not checked

- A real iPhone or Android phone in Safari or Chrome. Only Chromium's phone mode.
- Reduced motion, and widths 320 and 360.
- Turning the 3D view with a finger on a real phone. A touch drag was walked in Chromium only (it turns the view and the page does not scroll).
- A table of more than 10 chairs: the faces in the bar would need to shrink or scroll.
- The Guests frame and the guest card against screenshots of the live pages. Both are drawn from the code (sizes, words, order).
- The font: the page names the app's font and falls back to the system font.
- "About 480 px today" comes from the brief's count of today's bars, not a fresh measure of the live app.

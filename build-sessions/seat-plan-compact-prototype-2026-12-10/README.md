# Seat plan · People, compact: hand-over (10 Dec 2026)

A drawing you can press. Not app code: nothing in the app reads it.

- **Open:** `index.html` in any browser. One file, no outside fonts or scripts.
- **Switches at the top:** Look (Light · Dark), State (Full · Everyone seated · No match · Failed to load), **Phone layout (A · tables first, B · guest list first)**, Show (All · Guests · Phone · Desktop). On a real phone the page shows one screen at a time: Guests or Phone.
- **Three frames:** the Guests page (as today, plus the table tag), People on the phone (layout A or B), People on the desktop.
- **Renders:** `renders/phone-light.png`, `phone-dark.png` (layout A), `phone-b-light.png`, `phone-b-dark.png` (layout B), `guests-light.png`, `guests-dark.png`, `desktop-light.png`, `desktop-dark.png`, the whole page twice, plus extra frames: a name picked, a party that does not fit, a table open with the Event Hub result, the list open, the Show filter, 3D on both, and for B: two guests seated, a full table, a party that does not fit, all 12 tables, one table open in the picker, the bar closed.
- **Starts from:** PR #8975 (`build-sessions/seat-plan-desktop-people-2026-12-10/`) and the shipped `seat-list.tsx`, `seat-face-tray.tsx`, `seating-editor.tsx`, `lib/seat-plan-details.ts`. The words are the shipped words.

## Added 10 Dec (second push): one list, and layout B

Two follow-ups from the controller, both drawn here.

### 1 · One list, two views (controller ruling: never a second guest list)

The guest column (desktop), the tray (phone) and layout B all draw **the Guests list**: the shipped row, the shipped search, the shipped "Show and sort" round. Only the filter that is on differs: **"No seat yet"**.

On the Guests page each seated guest wears a quiet **"Table 4" tag**. A guest with no seat shows nothing. Tap the tag and People opens at that table (in B, the bar moves to that table). Seating still happens in People only.

**The two rows are different components today.** This is how they differ:

| | Guests list today (`GuestRowLine` in `guests/_components/guests-screen.tsx`) | Seat plan today (`MemberRow` in `seating/_components/seating-editor.tsx`; `guestRow` in `seat-list.tsx`) |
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

**What the drawing does with that:**

- Every list draws the Guests row: the 40 px face with the side dot, the "+N" pill, +1s as joined rows ("On Miguel's invitation"), the ✓ or the reply pill.
- The table is a small tag at the start of the second line. It is the only new thing on the row.
- **"No seat yet" is a new option in Show.** Nothing like it ships today. With it, the amber "No seat yet" line leaves the row, as the controller ruled (a seated guest shows a tag, the others show nothing).
- I named the filter "No seat yet", not "Not seated": those are the words the row already uses. Easy to change.
- Chairs, the thin line of chairs on a table, and the faces in B's bar keep the **group colour**. Only list rows use the Guests face.
- The seat plan's "P1–P4" chip and "Seat at… ▾" are not on the row. Priority stays on A's picked bar.
- The sample has no roles, so the drawing groups by Group. The shipped first grouping is Role.

### 2 · Layout B: the Guests list is the seating screen (owner's idea)

Switch "Phone layout" to **B**. Layout A is unchanged apart from the shared list.

- **Most of the screen:** the Guests list, with "No seat yet" on. The same row, search, Show round and add-a-guest entry as Guests.
- **At the thumb:** the search row, then a dark **table bar** (100 px): ‹ · "Seating at Table 5 · 7/10 ▾" · › · ✕, and under it the people at that table as small faces, with dashed circles for the empty chairs.
- **Seating:** while the bar is up, each row ends in a small + and a tap seats that guest, with their +1s, at the bar's table. The face appears in the bar and the row's tag reads "Table 5". The row stays in view until you change table.
- **Take someone off:** tap their face in the bar. Their +1s go with them.
- **Full table:** the bar says "Table 5 is full" and › gets a ring. A tap on a row says the same and seats no one.
- **A party that does not fit:** the question shows inside the bar ("Seat Miguel + 1" · "Pick another table").
- **The mode:** the dark bar and the + on each row are the signal. ✕ closes the bar: the + goes, a tap opens the guest again, and one quiet line "Seat guests at a table" brings it back.
- **All 12 tables:** tap the name in the bar. Each table is one line with its chairs and count. Tap a line to seat there. The arrow on a line opens it: the seats, the Guests' map and "See it in 3D".

### A and B, measured the same way (390 × 844, a fresh screen)

| | A · tables first | B · guest list first |
|---|---|---|
| Bars | 56 + 104 = 160 px | 56 + 180 = 236 px (search row and table bar) |
| Room for tables | 684 px, 12 of 12 in view | 1 table in view, 12 one tap away |
| Room for the guest list | The tray, raised to half | 604 px |
| Guest rows in view | 4 (list open) | 8 |

**Honest read.** A shows every table's fill at a glance and is better for name first, for drag, and for Priority. B is the Guests screen the owner already knows, gives the list the most room, and is better for filling one table at a time. B costs: one table in view, a row tap that means two things by mode, small faces in the bar, no drag and no Priority yet.

## The number

On a 390 × 844 phone, the room for tables is **684 px**. Today it is about 480 px.
All **12 of 12** closed tables show with no scrolling. The page measures this itself and prints it.

| | Bars | Px |
|---|---|---|
| Today | app top bar · Guests \| Seats · Room/Tables/People · three summary lines · bottom tools · app bottom nav | 361 |
| This drawing | one row (✕ · Room · Tables · People · 3D · Done) 56 · the To seat tray, lowered 104 | 160 |

## Where it leaves #8975, and why

| # | #8975 | This drawing | Why |
|---|---|---|---|
| 1 | Phone keeps the app top bar and bottom nav | Phone is full screen | Owner ruling. It gives back 114 px. |
| 2 | Guests \| Seats toggle in the top row | **Dropped** in full screen | ✕ already goes back to Guests. Two ways out of one screen is one too many. |
| 3 | Phone has two rows: Guests \| Seats · ✕ · Done, then the one bar beside a changes chip | One row. The count sits inside Done ("Done 12"). Desktop keeps its changes chip, in the same row | One header row. |
| 4 | Table cards: name, "7 of 10 seats", faces, dotted empty chairs and a "Tap to seat" line | One 52 px line per table: name · chairs · "7/10". The chairs are a thin line, each in its guest's group colour | 12 tables fit at once, and you still see the mix of a table without opening it. |
| 5 | Tray lowered shows "To seat · N" and the whole search box | Tray lowered shows "To seat · N", "102 of 119 seated", a search icon and the first names as chips | The first tap can already be a name. Search is an icon until tapped. The summary needs no line of its own. |
| 6 | One list, "To seat". Replies are not shown | The Guests list with "No seat yet" on: people who are **coming** and have no table. "3 no reply · 1 can't come" is one quiet line; it switches Show to "No reply". They can still be seated from there | One list (controller, 10 Dec). Today's app lists no-reply guests to seat, so this is a change of behaviour. See "For the owner". |
| 7 | The picked bar is one line | Still one line, plus one small line of facts: reply · group · side · who they bring · diet. Seated guests get "Remove" there | The brief asked for a name peek. A second popup would be a second place for the same guest. |
| 8 | Open table: faces and one seat per line | Two seats per line. Each empty chair says "Seat here" | Half the height. "Seat here" is the table-first way in: the list opens and each tap fills the next chair. |
| 9 | One small plan in the open table | Two small pictures: "Guests' map" (the plan with the dotted way in) and "See it in 3D" | Event Hub and 3D are the two things the others do not have in one place. |
| 10 | Nothing about the Event Hub | The line "Guests find their table on your Event Hub" and the "Find your seat" result that guest gets | Brief. The words are the shipped guest words. |
| 11 | "Seat Miguel and 1 of his 2?" | "Seat Miguel and 1 of the 2 +1s?" | A name does not tell us "his". |
| 12 | Desktop: table cards on the left, opened in place | Desktop: 12 compact tiles on top, one open table below them, guests on the right | All 12 tables and one open table in view at once, with no scrolling. |
| 13 | No filter | The Guests thumb row: "Search guests" with the filter that is on as a pill inside it, and the one "Show and sort" round | One list: the same search and filter as Guests. My first push had its own "All groups ▾"; that is gone. |
| 17 | The seat plan's own row | The shipped Guests row, with a table tag | One list (controller, 10 Dec). |
| 18 | Guests list not drawn | A third frame: the Guests page with the table tag. Tap a tag: People opens at that table | Controller, 10 Dec. |
| 19 | One phone layout | Two: A (tables first) and B (the guest list with a table bar) | Owner's idea, 10 Dec. For the owner to compare. |
| 14 | While you drag, the card under the name lights up | It lights up, and its count turns into the answer: "Seat 7", "2 free", "Full" | You know before you let go. A drop anywhere on the table counts. |
| 15 | 3D is its own frame | "See it in 3D" jumps to 3D at that table, walked in. 3D has "From above · Walk in" and "Accents" | Brief. 3D stays for looking only. |
| 16 | Flat pictures, 375 wide on the phone | A page with script, 390 wide on the phone | The brief asked for a prototype you can press, at 390 × 844. The house standard says owner drawings are script-free; this one is the asked-for exception. |

## Only sketched, not designed

- **Room** and **Tables** show the read-only plan and the picked table's names. They were not the task.
- No loading skeleton is drawn. The four states are full, everyone seated, no match, failed to load.
- The Priority menu opens without the shared dim backdrop. The Show sheet, the table picker and the "Save your changes?" sheet have it.
- The Show sheet draws only "Show". Group by, Sort and the rest stay as they are on Guests today.
- The Guests frame draws the app's top bar and bottom nav as plain labelled bars, and its Select, settings and guest-card presses only say "as today". "Failed to load" is drawn for the seat plan only.
- Layout B is phone only. The desktop frame is the same in A and B.

## For the owner

1. **A or B** for the phone. Or both: A as the plan, B when you press "Seats" from Guests.
2. **"No seat yet" is a new Show filter**, and the amber "No seat yet" line leaves the Guests row. OK?
3. **B brings "add a guest" into seating.** On 10 Dec the seat plan search was ruled find-only. A keeps that. B is the Guests list, so it adds. OK for B?
4. **Guests | Seats is dropped** in full screen. ✕ goes back to Guests. OK?
5. **People with no reply are not in "No seat yet".** One quiet line opens them, and they can still be seated. Today they are listed to seat. Keep it so, or list them?
6. **Desktop keeps the slim app bar.** Full screen was ruled for the phone only. Should desktop go full screen too?

## Checked

Walked in Chromium with a script, zero page errors:

- Tap a name, tap a table: seated, counts change, Done counts up, both frames agree.
- "Miguel Cruz +2" onto a table with 2 chairs: the question shows; "Seat Miguel + 1" leaves Luis to seat.
- Search finds a seated guest with the "Table 5" tag. Tapping the tag opens that table.
- Priority menu, Remove, Seat here (table first: three taps fill three chairs), the Show sheet, the filter pill, the no-reply line, folding a heading.
- A +1's row picks the whole party.
- **Guests frame:** 120 rows, the tags, a tag opens People at that table (A and B), search, add a guest, "No seat yet".
- **Layout B:** a tap seats and the tag, the bar, Done and the Guests frame all agree; a second tap says "already at Table 5"; a face in the bar takes the guest (and party) off; a party fills the table and the bar says full; ‹ › step; the picker lists 12, opens one with the map and 3D, and picks one; the does-not-fit question; a tag moves the bar; add a guest then seat them; ✕ closes the bar and a tap opens the guest; See it in 3D and back; ✕ with changes; switching A and B keeps the data; failed to load.
- Desktop mouse drag, a drop on a full table ("Table 2 is full"), ✕ with changes ("Save your 6 changes?"), Done.
- A real phone size (390 × 844, touch): the frame becomes the screen; hold a name (a chip or a list row), then drag, drops on a table; scrolling the list picks no one; layout B and the Guests frame both work there.
- A 1440 laptop: both frames shrink to fit, drag still lands.
- 3D: walk in and from above, light and dark, Accents on.

## Not checked

- A real iPhone or Android phone in Safari or Chrome. Only Chromium's phone mode.
- Reduced motion, and widths 320 and 360.
- B with a table of more than 10 chairs: the faces in the bar would need to shrink or scroll.
- The shipped Guests page side by side with the Guests frame. The frame is drawn from the code (sizes, words, order), not from a screenshot of the live page.
- The font: the page names the app's font and falls back to the system font. The renders use whichever this Mac had.
- The "about 480 px today" figure comes from the brief's count of today's bars. I did not re-measure the live app.

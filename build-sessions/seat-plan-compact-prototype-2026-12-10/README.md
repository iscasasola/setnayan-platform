# Seat plan · People, compact: hand-over (10 Dec 2026)

A drawing you can press. Not app code: nothing in the app reads it.

- **Open:** `index.html` in any browser. One file, no outside fonts or scripts.
- **Switches at the top:** Look (Light · Dark), State (Full · Everyone seated · No match · Failed to load), Show (Both · Phone · Desktop).
- **Renders:** `renders/phone-light.png`, `phone-dark.png`, `desktop-light.png`, `desktop-dark.png`, plus seven extra frames (a name picked, a party that does not fit, a table open with the Event Hub result, the list open, 3D on both, the whole page).
- **Starts from:** PR #8975 (`build-sessions/seat-plan-desktop-people-2026-12-10/`) and the shipped `seat-list.tsx`, `seat-face-tray.tsx`, `seating-editor.tsx`, `lib/seat-plan-details.ts`. The words are the shipped words.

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
| 6 | One list, "To seat". Replies are not shown | Only people who are **coming** are listed. "3 no reply · 1 not coming" is one quiet line you can open. People with no reply can still be seated from there | The brief asked for a live guest list. Today's app lists no-reply guests to seat, so this is a change of behaviour. See "For the owner". |
| 7 | The picked bar is one line | Still one line, plus one small line of facts: reply · group · side · who they bring · diet. Seated guests get "Remove" there | The brief asked for a name peek. A second popup would be a second place for the same guest. |
| 8 | Open table: faces and one seat per line | Two seats per line. Each empty chair says "Seat here" | Half the height. "Seat here" is the table-first way in: the list opens and each tap fills the next chair. |
| 9 | One small plan in the open table | Two small pictures: "Guests' map" (the plan with the dotted way in) and "See it in 3D" | Event Hub and 3D are the two things the others do not have in one place. |
| 10 | Nothing about the Event Hub | The line "Guests find their table on your Event Hub" and the "Find your seat" result that guest gets | Brief. The words are the shipped guest words. |
| 11 | "Seat Miguel and 1 of his 2?" | "Seat Miguel and 1 of the 2 +1s?" | A name does not tell us "his". |
| 12 | Desktop: table cards on the left, opened in place | Desktop: 12 compact tiles on top, one open table below them, guests on the right | All 12 tables and one open table in view at once, with no scrolling. |
| 13 | No group filter | "All groups ▾" sits inside the search box | Brief: search and filter live inside the guest list. It takes no row. |
| 14 | While you drag, the card under the name lights up | It lights up, and its count turns into the answer: "Seat 7", "2 free", "Full" | You know before you let go. A drop anywhere on the table counts. |
| 15 | 3D is its own frame | "See it in 3D" jumps to 3D at that table, walked in. 3D has "From above · Walk in" and "Accents" | Brief. 3D stays for looking only. |
| 16 | Flat pictures, 375 wide on the phone | A page with script, 390 wide on the phone | The brief asked for a prototype you can press, at 390 × 844. The house standard says owner drawings are script-free; this one is the asked-for exception. |

## Only sketched, not designed

- **Room** and **Tables** show the read-only plan and the picked table's names. They were not the task.
- No loading skeleton is drawn. The four states are full, everyone seated, no match, failed to load.
- The small menus (Priority, All groups) open without the shared dim backdrop. The "Save your changes?" sheet has it.

## For the owner

1. **Guests | Seats is dropped** in full screen. ✕ goes back to Guests. OK?
2. **People with no reply are folded** under the quiet line. Today they are listed to seat. They can still be seated from the fold. Keep them folded, or list them?
3. **Desktop keeps the slim app bar.** Full screen was ruled for the phone only. Should desktop go full screen too?

## Checked

Walked in Chromium with a script, zero page errors:

- Tap a name, tap a table: seated, counts change, Done counts up, both frames agree.
- "Miguel Cruz +2" onto a table with 2 chairs: the question shows; "Seat Miguel + 1" leaves Luis to seat.
- Search finds a seated guest with "At Table 5 · seat 1" under the name. Picking them opens that table.
- Priority menu, Remove, Seat here (table first), All groups, the no-reply fold.
- Desktop mouse drag, a drop on a full table ("Table 2 is full"), ✕ with changes ("Save your 6 changes?"), Done.
- A real phone size (390 × 844, touch): the frame becomes the screen; hold a name, then drag, drops on a table.
- A 1440 laptop: both frames shrink to fit, drag still lands.
- 3D: walk in and from above, light and dark, Accents on.

## Not checked

- A real iPhone or Android phone in Safari or Chrome. Only Chromium's phone mode.
- Reduced motion, and widths 320 and 360.
- The font: the page names the app's font and falls back to the system font. The renders use whichever this Mac had.
- The "about 480 px today" figure comes from the brief's count of today's bars. I did not re-measure the live app.

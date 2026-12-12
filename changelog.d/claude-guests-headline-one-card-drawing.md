## 2026-12-12 · drawing: Guests headline, one card (drawing only)

Round 6 (12 Dec): **F, to compare with E.** The owner chooses between them.
- **Top row:** Guests | Plan, with ⚙ alone for settings only.
- **Guests:** List · Map · March become one "Show as" row at the top of Show & sort. March leaves Guests ⚙: `OpenMarchContext`, the "Plan the day" row and `GUESTS_SHEET_NO_MARCH` fold away.
- **Plan:** it opens in view, with 2D | 3D on the plan. Edit shows Room · Tables, the changes chip and Done.
- **A tapped table:** it opens 2b's open table, with "＋ Seat a guest" on an empty chair.
- **Old links:** all mapped in the Notes tab.

Drawing only. No app code is touched.

The owner found the Guests headline shipped in PR #9001 badly designed and approved a redraw. Folder:
`build-sessions/guests-headline-one-card-2026-12-12/`.

- **One card:** the number and Send invites; the bar; the counts as buttons right under the bar in its order and
  colours; one quiet row for All parts, the per-guest suppliers, the +1s and Asking to join.
- **One picked state:** a ring and an ✕ on the door you tapped, and "N of 34 shown · Clear" right under it.
- **"No reply" moves to slate** (`--color-link`) so it no longer looks like "to invite"'s amber; contrast floors held.
- **The unit word per per-guest supplier:** plates for food (`catering`, `crew_meals`), guests for everything else,
  from the `category` that `get_event_service_counts` already returns.
- Two options (A tiles, recommended; B pills), six states plus a partly failed one, 390 and 1440, light and dark.

SPEC IMPACT: None. A drawing awaiting the owner's OK; no ruling is recorded yet.

Round 2 (12 Dec): the owner found A "still taking up too much space". **C · compact** is added and recommended: one
header line, a thin bar, the counts on one line, one quiet row ending in "+N more" (a small sheet holds the rest).
Measured at 390, card top to the first list heading: A 307 px, C 155 px.

Round 3 (12 Dec): the owner widened the brief to the Guests | Seats row. **C is now three rows** (Guests 34 | Seats with
Select, Show & sort and ⚙; the bar with the five counts; one chip line ending in "+N more"). Measured at 390, top of the
Guests | Seats row to the first heading: live 315 px, A 362 px, C 144 px.

Round 4 (12 Dec): the owner asked for Guests, Seats and the settings each to sit where a host looks. **D · placed by job**
is added and recommended: row 1 is only the page (a wide Guests | Seats switch, ⚙ alone at the right); ☑ Select and Show
& sort move to the thumb row around the search; rows 2 and 3 are as in C. Measured at 390, top of the switch to the first
heading: D 147 px (157 filtered). On phones it reverses #9001 item 5, flagged for the owner.

Round 5 (12 Dec): the owner corrected D: the page's switch is **Guests · Room · Tables · 3D** (his 10 Dec rows: one
seat plan switch, and People is seating in the Guests list). **E** is added and recommended. It has one switch with ⚙
alone at the right. Guests keeps D's rows. Room, Tables and 3D carry the live seat plan's status line, its changes chip
and Done, and its tools on top. The plan's ✕ retires. Every old `?gview=` / `seat=` link is mapped, with four open
questions for the owner.

Controller rulings on E (12 Dec):
- A plain Seats link with the room and tables done opens Tables.
- "N not seated" opens Guests on the `noseat` Show key.
- Share and print go inside ⚙. It is drawn open on Tables.
- New addresses `seat=room` and `seat=tables`, with the old ones kept.

The owner still approves E as a whole.

# Guests headline, one card · 12 Dec 2026 · DRAWING · awaiting the owner

> **Round 6 (12 Dec): F, to compare. The owner is to choose between E and F.** The owner asked: "since 3D is similar to
> viewing. the march was hidden inside settings. how do you simplify and unify the concepts inside guests" and then
> "draw F so I can compare". F is the controller's proposal: who and where.
> - **Guests | Plan** on top, with ⚙ alone, holding settings only.
> - **Guests:** List · Map · March become one "Show as" choice at the top of Show & sort. March leaves ⚙.
> - **The Plan:** it opens in view, with a 2D | 3D toggle and "4 not seated ›" on the plan. Edit shows Room · Tables,
>   the changes chip and Done.
> - **A tapped table:** it opens 2b's open table, and an empty chair can "＋ Seat a guest".
>
> Seven F frames at 390 / 320, light and dark, and 1440. Where March moves and the old links are in the Notes tab.
> E is unchanged.

> **Round 5 (12 Dec):** the owner corrected D: "i thought the Guests - Seats will be Guests, Room, Tables, 3D?" (his
> 10 Dec rows: one seat plan switch, and seating happens in the Guests list). **E** (owner to choose between E and F). The page's one
> switch is Guests · Room · Tables · 3D, with ⚙ alone at the right. Guests keeps D's rows. Room, Tables and 3D re-seat
> the live seat plan under it: its status line, the changes chip and Done, and the #8920 tools on top. The plan's ✕
> retires (Guests asks the same Save · Discard · Keep editing). The old `?gview=` / `seat=` links are mapped in the
> Notes tab. **The controller ruled the four questions the same day** (Seats link → Tables; "N not seated" opens Guests on `noseat`;
> Share & print inside ⚙, drawn open on Tables; new `seat=room` / `seat=tables` addresses). The owner still approves E.

> **Round 4 (12 Dec):** the owner: "show me the one where both guests and seats are intuitively place and the settings
> as well." **D · placed by job** was the recommendation until round 5. It keeps C's three rows. Row 1 is only the page: a wide
> Guests | Seats switch and ⚙ alone at the right, as the page's settings. ☑ Select and Show & sort move to the thumb
> row around the search. Measured at 390, top of the switch to the first heading: D 147 px (157 filtered), C 144 px,
> live 315 px. On phones D reverses #9001 seat plan 2a item 5 (☑ and Show & sort at the top); that needs the owner's OK.

> **Round 3 (12 Dec):** the owner: "include the Guest Seats area also. if these can be compacted to a simple 2-3 row
> design that is still intuitive." **C is now three rows from the Guests | Seats row down** (the tool row is in scope) and
> was the recommendation until round 4. Measured at 390, top of the Guests | Seats row to the first heading: live #9001 315 px, A 362 px,
> C 144 px. A and B stay in the file.

> Drawing only. No app code is touched, nothing is merged, nothing goes live from this folder.
> Owner's verdict on PR #9001 (live 12 Dec): "I thought you will design this better." He approved a redraw.
> Direction he agreed with: one tidy card; the counts become coloured buttons that line up with the bar; All parts,
> the suppliers and the +1s on one quiet row; the filter shows right beside what you tapped.

Open `index.html`. Eight tabs: **F · Guests | Plan**, **E · Guests · Room · Tables · 3D**, **D · placed by job**, **C · three rows**, **A · tiles**, **B · pills**, **Now**, **Notes**. Script-free.

## RULE 0

- **Exists:** the `summary` block in `apps/web/app/dashboard/[eventId]/guests/_components/guests-screen.tsx`
  (`headline`, `wordDoor`, `partChoices`, the `sumPax` line, `data-roster-extra`, the `data-roster-shown` line) and
  the `.sum*` rules in `guests-screen.module.css`, all from PR #9001.
- **Missing:** grouping and hierarchy; one picked state; a "no reply" colour apart from "to invite"; a unit word per
  per-guest supplier; the "shown" line next to what filtered it.
- **Delta:** the same pieces re-laid into one card. No door, key, anchor, reader or route changes. One colour token
  changes (`--gs-c-none`), and `category` is carried to the per-guest supplier line for its unit word.

## Frames

E: Guests full · status picked · part picked · new event · failed read, and Room · Tables (editing) · 3D, each at 320, 390 and 1440, light and dark, plus the leave question and ⚙ open on Tables at 390.

D: full · a status picked · a part picked · a new event · a failed read, each at 320, 390 and 1440, light and dark, plus the "+N more" sheet open at 390.

C: full · a status picked · a part picked · a new event · a failed read, each at 320, 390 and 1440, light and dark, plus the "+N more" sheet open at 390.


Each at 390 and 1440, light and dark, for A and B: full · a new event with no guests · a status picked · a part
picked · a supplier door picked · the list could not be read · only the per-guest suppliers could not be read.
A also has every state at 320 (K5). The chrome around the card copies the live #9001 row: Guests | Seats · Select · Show & sort (its count when a filter is on) · ⚙, and only the search at the thumb. Now: the shipped headline, full and with a status picked. Shots are in `renders/`.

## How it is made

`node _src/build.mjs` writes `index.html`. Values are the app's own tokens from `apps/web/app/globals.css`
(light and dark), the font is the app's Hanken Grotesk (loaded by relative path from `apps/web/app/_fonts/`).
Renders: Playwright with the system Chrome, one element shot per `figure.fr`.

## Not drawn, not checked

- Foldable and 1024 frames; the brief asked for phone and desktop (320 is drawn for A).
- The oval 40×44 button (#8974): out of scope. The tool row is in scope from round 3 (C only).
- The PickMenu sheet opened from All parts: it is the shipped one, unchanged.

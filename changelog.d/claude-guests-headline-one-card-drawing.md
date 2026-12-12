## 2026-12-12 · drawing: Guests headline, one card (drawing only)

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

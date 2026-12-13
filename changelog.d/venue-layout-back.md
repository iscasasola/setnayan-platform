## 2026-12-07 · feat(seat-plan): "Put the venue's layout back", with one Undo — and a dragged standing piece stays in its room

The approved Guests redesign of 20 Nov (specs `prototypes/guests_redesign_2026-11-20/guests_redesign_2026-11-20_fable.html`,
§ 10 "Tables that line up", approved by the owner as *"Yes, your picks"*) says: *"'Put the venue's layout back' is a new
line in ⋯, with Undo, for when a hand-changed floor goes wrong."* "Start from this hall" only ever started an EMPTY floor.
This is the same hall, brought back onto a floor that already has tables.

**Where it is:** in Guests › Seats, the ⋯ became the step menus, so the line sits in the Tables step's menu ("Add a
table"), under the hall's name, below "New table…". It shows only when the booked venue drew its hall and the floor
already has tables. An empty floor still gets "Start from this hall".

**What one press does** (`hallLayoutBack`, `lib/seat-plan-engine/hall-to-event.ts`):
- Each of the venue's tables goes back to the venue's spot, turn, shape and number of chairs. A chair the couple took
  away comes back.
  - A table is matched by its name first ("Table 3" is the venue's Table 3).
  - The rest are matched in plan order: a round table for a round one, a long table for a long one.
  - A table keeps its id, its name, its QR and its people.
- A venue table with no partner on the floor (the couple removed it) comes back, empty.
- What the couple made stays as it is: a table the venue does not have, a joined set or serpentine (even a lone
  serpentine piece of 5 seats or fewer, which is not linked), and the sweetheart table. One that wears a venue table's name holds that table's place, so it is never added twice. This follows the
  owner's pick 4, *"You may move, add and remove tables; the hall itself (walls, stage, doors, pillars) is fixed."*
- The hall's room size, doors and stage come back, by the same merge "Start from this hall" uses (`hallFloorForEvent`).
  Its built-in bars come back as booths, once.
- **Nobody is moved to another table.** Where the venue's table has fewer chairs, a guest in a chair it does not have
  takes the lowest free chair at the SAME table, while one is left. Only the real surplus (more guests than the venue's
  table seats) loses a seat. On Cale-Ice, Table 24 is a 12-seat round with 11 guests: back to a 10-seat round, one guest
  takes the free chair and one loses a seat, not two.
  - Before anything is written, the server answers with their names, and a sheet lists each one with their table:
    "Put the venue's layout back? 3 guests lose a seat — the venue's tables have fewer chairs: … Undo puts every seat
    back." The buttons are "Keep my floor" and "Put it back".
  - "Put it back" sends exactly the guests named. The server refuses if anyone else would lose a seat.
  - A locked seat (or a seat at a locked table) that would come off, or change chair, refuses the whole press. The
    refusal names the table, and nothing is written.
  - No auto-seat runs afterwards, so a named guest is not quietly seated somewhere else.
- One line says what happened ("Grand Ballroom's layout is back · 2 tables at the venue's spot · 1 brought back · 1 of
  yours stays where it is · 1 guest moved to a free chair at the same table · 3 guests lost a seat"). A built-in bar it
  added is counted too. It has ONE Undo, which lasts as long as the bulk Undo's (`lasting: true`). A floor that already
  matches says "Your floor already has Grand Ballroom's layout"; a bar that could not be added is said either way.
- If the editor lock goes while the line is up (Done, or someone else took it), tapping Undo asks for the lock again and
  keeps the Undo, with a line that says so. It is never thrown away in silence.
- **The Undo** puts it all back:
  - each moved table's spot, turn, shape and chairs
  - each guest it gave a free chair, back in their own chair (`reseatsBack`: only one still in the chair it gave)
  - each seat, in its own chair (`restorableSeats` never puts a seat over one taken since)
  - the floor's columns, read through the Save's own parsers
  - It removes the tables and bars it added.
  - The browser only holds the Undo as a claim, so the server reads every field again. It refuses, writing nothing, if
    since the press anyone has sat at a table it would remove or in a chair a table would lose, a table it touched has
    been joined to another, a table it brought back has been locked, or a guest it gave a free chair has been locked
    to it. A table it only moved is not checked for a lock: the press does not ask a table's lock either (that lock is
    auto arrange's rule), so the table may have been locked before the press.

**No new server action.** The press rides `createTable`'s existing `from_hall` path with a `layout_back` field
(`put` / `undo`). `createTable` itself is unchanged; `startFromBookedHall` sends that field on to `venueLayoutBack`.
The budget stays at 1252/1252. The seat-lock guard lists both new seat writers: `venueLayoutBack` asks the lock, and
`undoVenueLayoutBack` is allowed, with its reason. `seating/page.tsx` now reads the booked hall on a floor with tables
too, in the same round as before. As a side effect, the Guests floor's corner wears the hall's name after the first
start as well.

**A dragged standing piece never leaves its room.** `moveVpart` only held a standing table, coffee table or chair to the
board's -80..180 % band. It could be let go half through a wall, or in the gap beside a foyer narrower than the hall.
`keepFloorPieceInRoom` (`lib/seat-plan-engine/venue-parts.ts`) reuses #8853's turn slide: the piece stays in the room
its centre is in (the hall, or the foyer), or goes to the nearer room when its centre is in neither. It slides just far
enough that its floor, turned or not, is inside the walls. A piece well inside keeps its place to the last digit. A free
board with no room size has no walls, so nothing is clamped there.

Guard: `lib/seat-plan-engine/the-venue-layout-comes-back.test.ts` (9 tests). Also updated:
- `lib/every-seat-write-asks-the-lock.test.ts`: both new seat writers are listed.
- `a-hall-starts-the-floor.test.ts` test 4: the hall is read on any floor.
- `the-floor-fits-the-room.test.ts` test 2: the floor's toast carries `lasting`.

Not here: the Maker's own seat plan (not Guests) draws no floor line, so the press is offered in Guests only, the same
as "Start from this hall". A table of the couple's that stands on a spot the venue's table comes back to is not moved
aside.

SPEC IMPACT: None. This builds the 20 Nov drawing's § 10 line as approved. No decision is changed, and the corpus needs
no edit beyond noting that the line shipped.

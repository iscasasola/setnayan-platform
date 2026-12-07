## 2026-12-06 · fix(seat plan): rooms are locked; their parts move freely between rooms

Owner, verbatim, on the Cale-Ice plan: *"i cannot edit the foyer :("* · *"the elements on a room can be dragged freely to another room"* · *"they keep getting misplaced. rooms are locked by venue."*

- 🔒 **Rooms are locked outside the venue's own editor** (`roomsLocked = !isVenue`). The second room (the cocktail area, "Foyer") no longer moves when its label is dragged. It has no resize grip, and its dock shows its size instead of "With entrance | Separate", since a re-dock would move it. The hall's wall grips are gone too. A room's size is typed in the Room size sheet.
- 🚪 **A part moves freely between rooms** (`inRooms`): a booth (as before), sign, speakers, stage or dance floor can be dragged into the second room, even when that room sits outside the hall, and back again. Inside the second room the hall's wall snap does not apply. Standing tables, coffee tables and chairs already could.
- The second room is a room for a part, never an obstacle: a stage or dance floor dropped in it is no longer refused. It stays a no-table area.
- 🔒 `rooms-are-locked-parts-cross-rooms.test.ts`.

SPEC IMPACT: None.

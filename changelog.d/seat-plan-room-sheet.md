## 2026-12-03 · seat plan in three steps: the Room size sheet, with the walkway in it

PR B2 (after B · Room). The drawing is specs `prototypes/seat_plan_simple_2026-12-02` (`openRoom`).

- **Room size is the house sheet** (`room-size-sheet.tsx`), opened from the Room step's thumb menu, the scale bar or the menu's Room size row.
  - **Pick a room** from the shipped presets (`ROOM_PRESETS`, the house dropdown), **or type its size** (width × length, ½ m).
  - **Walkway between tables** sits under the size. It is a −/+ in 0.1 m steps from 0.6 to 2.0 m, named Tight · Service · Comfortable · Roomy, with one line on what each means.
  - **Use this size** draws the room to scale, keeps the walkway and says "Room set to W × L m." Nothing changes until it is pressed, and a size out of range keeps it grey and says why.
  - The booked venue's own size still says "Sized from …".
- **The walkway moved out of ⚙** and out of the menus. A venue's hall keeps it in its menu, because a hall has no Room size sheet (it is sized in Spaces).
- **Saving is unchanged.** The room size is written by the floor's Save, as before. The walkway is still a setting for this visit only, as it was in ⚙.
- **Stage and floors** stay in the sheet: the typed stage, dance-floor and cocktail sizes in metres, shown once the room is to scale. They change the floor as typed, as before.
- **Left the sheet:** the "Show room to scale" switch. Use this size turns the room to scale.
- Guard: `the-room-size-sheet-holds-the-walkway.test.ts`.

SPEC IMPACT: None. This builds the approved drawing's Room size sheet.

## 2026-12-08 · fix(seat plan): a plan saves every booth it can make, and a refused save says why

A real wedding (Cale-Ice, Quezon Ballroom, 42.93 × 14.70 m) could not save its seat plan. Every move read "1 unsaved", the toast said "Couldn’t save that — please try again." under a ✓, and a reload put everything back.

- **The cause.** The save refused any booth list over a hidden 12 (`MAX_BOOTHS` in `seating/actions.ts`) with a bare "Invalid input". The event holds 21 booths, all laid in one batch on 5 Dec 21:10Z, outside the editor. The editor's ＋ Supplier booth had no cap at all, so a host could make 13 and meet the same wall.
- **One cap, read by every end.** `FLOOR_BOOTHS_MAX = 40` (the doors' own cap; a 43 m hall's ~115 m of wall takes 40 booths) and `FLOOR_SIGNS_MAX = 24` live in `lib/seat-plan-engine/venue-parts.ts`. The editor's ＋ (`addBooth`, `addSign`), the save (`parseBoothsPayload`, now in `lib/floor-booths-payload.ts`) and the venue's bars (`landHallBars`) all read them.
- **A refusal says why.** At the cap the ＋ stays pressable and says "A plan holds up to 40 booths. Remove one to add another." A save past it (two co-hosts adding at once) returns `refusedWhy` instead of throwing, and the editor says "This plan has more than 40 booths. Remove one, then save again." The edits stay on screen.
- **A failure never wears the ✓.** The Guests toast draws the failure tone only for a notice set through `sayRefused`. Every failure the editor says (a save that did not land, a lost lock, a swap, link or unit that failed) now goes through it.
- **Guard:** `apps/web/lib/a-plan-saves-every-booth-it-can-make.test.ts`.

SPEC IMPACT: None. The 40-booth ceiling is a builder's pick that fits the largest hall on file; the owner may set another number in `FLOOR_BOOTHS_MAX`.

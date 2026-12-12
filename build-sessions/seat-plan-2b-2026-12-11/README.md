# Seat plan 2b: proof (11 Dec 2026)

PR #8997. The drawings are in spec #8979 (`build-sessions/seat-plan-compact-prototype-2026-12-10/`): `phone-tables`, `phone-table-open`, `phone-table-open-2`, `phone-3d-from-table`, `phone-3d-from-table-turned` and `desktop-light` (#8975).

## How it was walked

The walk used real clicks and real mouse drags in headless Google Chrome against the dev lab (`/dev/guests-lab?part=screen&gview=seats&seat=list&plusones=2`), with sample data only. It never touched a real event. Sizes: 375, 390 and 1280 px, each in light and dark.

## What every run counted

| Size | One open table after a 2nd ▾ | Canvases, table open | Poster on See it in 3D | Canvases in 3D | Hint gone after drag |
|---|---|---|---|---|---|
| 375 light | 1 | 1 | 1 (at once) | 1 | yes |
| 375 dark | 1 | 1 | 1 (at once) | 1 | yes |
| 390 light | 1 | 1 | 1 (at once) | 1 | yes |
| 390 dark | 1 | 1 | 1 (at once) | 1 | yes |

- **375 light, "The whole room":** after the click the view reads `above`.
- **1280 light and dark:**
  - two columns, 4 tiles, and no dark bar;
  - a tile tap opens exactly one table, and its 3D picture is the one canvas;
  - the Guests' map tap hides the Find your seat card;
  - the 3D step shows 1 canvas.

No count ever saw two canvases.

## Files

- `*-02-picker`: the picker.
- `*-03-open`, `*-05-find-your-seat`: the open table and its card.
- `*-05b-open-3d-picture`: the open table's small 3D picture (the same room, from the table).
- `*-05c-3d-poster-at-once`: taken 150 ms after See it in 3D. It shows the plan's poster, never a blank.
- `*-06-3d-from-table`, `*-07-3d-turned`: the room from the table, before and after a drag.
- `375-light-08-whole-room`: the step's switch back to the room from above.
- `1280-*-d1-desk`, `d2-desk-map-off`, `d4-desk-3d`: the computer.
- `guard-red-on-2of6.txt`: `lib/one-open-table-one-3d.test.ts` on the 2/6 tree, where 3 and 5 fail. `guard-green-now.txt` is the same file on the PR head.

## Not proven here

- **✕ on the wide form.** The lab has no database, so it cannot take the plan's edit lock ("couldn't open for editing"), and the ✕ does not render there. It calls the same `dropSeat` the bar uses. No person has pressed it.
- **The red "3 Issues" badge** in some shots is the Next.js dev overlay, not the app.
- **A real phone GPU** was not tested.

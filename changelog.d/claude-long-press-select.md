## 2026-12-03 · feat(memories): long-press select on event Memories, the Library wall and the supplier Portfolio, and Portfolio moves onto the Memories grid

Owner, 3 Dec 2026: "Approve all" on `prototypes/long_press_select_2026-12-03/`, with nine answers.

- **One machine.** `app/_components/memories/use-photo-select.ts` is the one hook every selecting screen uses:
  - Hold a photo for half a second (our own timer; a 10 px move before then is a scroll, and a second finger cancels it) and the photo is ticked. A short tap still opens it.
  - In select mode, a tap toggles one photo and a sideways drag picks a run. Near the top or bottom edge the page scrolls by itself.
  - On a computer, the **Select** button starts it and shift-click picks a range. On a phone, it is also in ⚙.
  - Cancel, Esc or the back gesture leave select mode, and so does a finished action.
  - R1 holds: every tile has `-webkit-touch-callout: none`, and a touch `contextmenu` is cancelled.
- **What it draws** (`photo-select-bar.tsx`): the top row becomes "N selected · Cancel". The thumb row becomes the glass bar, where each button counts what it really changes ("6 of 8") and one line says why the others are left alone. Tiles show the accent tick and the filling hold ring (transform only; static under reduced motion). The motion uses the house tokens only.
- **Event Memories:** Save · Tag · Chapter · Hide · Delete, each only for whoever already has that button on a single photo (`lib/memories-select.ts`). The Chapter button shows only where there is a chapter to add to.
  - **Save** (answer 1) fetches the ORIGINALS (`saveUrl` / `downloadUrl`). A phone gets one share sheet with every file; a computer gets one zip, built in the browser and stored without compression (`lib/store-zip.ts`).
  - **Hide** (answer 4) acts at once and the toast offers **Undo**.
  - **Delete** asks once, with the count and which photos stay.
  - **Tag** (answer 7) opens a sheet: "On these photos" with "on 3 of 6", Remove and Add to all; then tick several guests and press one Add button. It is for managers only.
  - **Chapter** lists the chapters this person may add to.
- **Server, re-checked per photo.** Hide and Delete go through the ONE stay door (`saveInPlace`, the limited-helper gate first); `back=select` makes the door hand back the action's counts. The bulk work is folded into the SHIPPED actions; there are no new server actions (1248 of 1251).
  - `setCaptureHidden`, `setSeatPhotoHidden` and `deletePhotoForever` take many ids under `back=select` and answer with counts instead of redirecting. Each id is bound to the event in the write itself.
  - `memoriesPhotoTags` takes `photos[]` and `guestIds[]`. It checks the manager role, binds every photo and every guest to the event, and puts each chapter through `papic_memories_set_chapter` one photo at a time.
- **Styles:** `app/_components/memories/photo-select.css`, loaded by the dashboard, supplier and /dev layouts (globals.css stays under its budget).
- **Library wall:** Save only (answer 3), through the wall's own rule (`wallShareSourceOf`). On a computer, a Select button sits above the wall.
- **Portfolio on the Memories grid.** `memories-grid.tsx` holds the grid moved out of the Memories gallery: the frame, the tile, the sticky heads and the zoom (pinch on a phone, − / + on a computer). The Portfolio's opened albums and risen groups now draw it.
  - The "+N" tile is gone and nothing is capped (answer 8): `ALBUM_OPEN_MAX` keeps its name for its callers but is now `Infinity`. Every photo is signed and each picture loads as it scrolls in.
  - There is no search in an opened album (answer 9).
- **Not built, and why (STATUS on the PR):** Portfolio Delete and Move to group (answer 2). Nothing in the code records that a portfolio photo was "delivered" to an event (`booking_handovers` holds links, not photos), and no record was invented. Until that is answered, the Portfolio has no select.
- Guards:
  - `the-hold-never-brings-back-the-callout.test.ts`
  - `every-bulk-action-rechecks-on-the-server.test.ts`
  - `the-library-wall-only-saves.test.ts`
  - `portfolio-and-memories-share-one-grid.test.ts`
  - unit tests `lib/photo-select.test.ts`, `lib/store-zip.test.ts` and `lib/memories-select.test.ts`

  Each guard was sabotaged once and went red.

SPEC IMPACT: Builds the owner's 3 Dec 2026 approval of the long-press select drawing and its nine answers. For the corpus: select exists on event Memories (Save · Tag · Chapter · Hide · Delete, by role), the Library wall (Save only) and, after answer 2 is settled, the Portfolio. Save-many always hands over the originals (a share sheet on a phone, one zip on a computer). The Portfolio now draws the Memories grid with no "+N" tile. Open question for the owner: how a Portfolio photo "delivered to an event" is recorded, before Portfolio Delete and Move to group are built.

## 2026-12-05 · feat(spaces): a venue reads its floor plan into Spaces

The owner approved the drawing on 5 Dec ("Approve as drawn"; DECISION_LOG 2026-12-05 "VENUES READ A FLOOR PLAN INTO SPACES"). Drawing: specs `prototypes/venue_blueprint_upload_2026-12-05/index.html` + `PLAN.md`.

- **Ways in:**
  - Spaces › ＋ gets a new first row, "Read a floor plan".
  - The empty state gets a quiet link, "Have a floor plan? Read it", under **Add a space**.
- **The sheet** (`read-plan-sheet.tsx`):
  - The venue chooses a file or takes a photo.
  - DXF and DWG are refused with "Save it as a PDF from your CAD program, then upload that."
  - The file is uploaded first, private, to `supplier-files/<shop>/floor-plans/` (shipped `/api/upload`), then read.
  - Reading shows a skeleton, never a spinner.
  - A failure says plainly what happened and always offers **Add halls by hand**.
- **The review** (`plan-review.tsx`):
  - The plan is drawn back: halls, airwalls, numbered doors and the foyer, which starts switched off.
  - Each size says where it came from: Written · From the scale bar · From your length · You typed it.
  - When no sizes were read, the venue gives "One length you know" and every size is worked out from it. A size is never guessed.
  - Each hall has a sheet: name (generic names below Plus under the `space_names` lock), size, Connects to (one hall, both ways), each door (Main · Service · Not a door, wall, left · middle · right) and fixed things.
  - Two doors in one place are shown as a clash to fix.
  - **Add these halls** stays off, with the reason shown, until every hall that is switched on has a size and no doors clash.
- **The save** is one all-or-nothing dispatcher step, `op: 'addFromPlan'`: halls → doors → `connectBothWays`. A refusal takes back what the step made and says which step failed. The toast "N halls added" has Undo.
- **"Sell them joined"** opens the shipped card maker with the halls already picked (`?halls=`, checked as the shop's own). A new card's halls are linked through `linkServiceHalls`, the one hall-link writer (`lib/service-card-save-parts.ts`). It is moved out of `setServiceHalls`, which now calls it.
- **Shared library changes:**
  - Pure: `lib/floor-plan-read.ts`, with tests.
  - Server: `lib/floor-plan-read.server.ts`, copied from the paper reader. It uses the same file check, model constant and timeout shape.
  - The hall `fixed` key in `cleanDetails`.
  - `floorPlanPolicy`.
  - Plan files are ledgered, so they count against storage (`isFloorPlanKey`).
  - `PAPER_MAX_BYTES` moves to the client-safe `lib/paper-max-bytes.ts` and is re-exported.
- **Guard:** `app/vendor-dashboard/spaces/a-floor-plan-reads-into-spaces.test.ts`.
- No migration. No new server-action export. `seating-editor.tsx` is not touched.

**Follow-up (named):** a per-shop daily cap on plan reads. The owner said "Yes, no limit (b)" for V1, so there is no cap and no `platform_settings` column. A later PR would add the column (the owner sets the number) and the "Enough for today" state.

SPEC IMPACT: None. It builds the approved drawing. The six questions are answered in the DECISION_LOG row, and V1 ships with no daily cap (owner, 5 Dec).

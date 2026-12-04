## 2026-11-28 · feat(seats): table kinds and Speakers on the seat screens (seat plan E, lane L10)

The owner approved seat plan parts S, C, D and E on 28 Nov ("Seat plan ok to all 4"). This PR builds **E** (corpus `SEAT-PLAN-COMPLETE-2026-11-27.md` § 4.7) on the shipped seat screens, as drawn in `prototypes/seating_later_2026-11-27/` (frames "＋ Add › New table: the box gains Kind ▾", "Kind ▾ opens the four kinds", "2D: Elders by the entrance, 2 Spare at the back", "List: Spare tables say why they are empty"). The engine and its columns (`table_kind`, `speakers_*`) shipped in #8530; nothing in the engine changed here.

- **Kind ▾ in the Add box:** Regular · VIP · Elders · Spare, the shared `PickMenu` with one line under each. Regular by default. `createTable` takes an optional `table_kind` (validated) and writes `is_vip` in step. A venue's own hall (Spaces) draws no Kind.
- **An existing table changes kind** from its 2D ⋯ (a "Kind" group of four rows, ✓ on its own) and from This table ▾ in the risen table. "Make it a VIP table" folds into this one choice. Both write through `updateTableLabel`'s route (`updateTableKindOrLock`), so no new server action.
- **Shown:** a Spare card says "Kept free for surprise guests"; an Elders card says "Near an exit · away from the speakers". On 2D a table wears its kind (VIP · Elders · Spare) and a Spare table is drawn dashed.
- **Speakers** is a new element in ＋ Add (Guests and the desktop menu), drawn and dragged like the Service door, removable from its dock, listed in Details' place list. It is saved with the floor only when it changed in this editor, so another host's speakers are never put back.
- **One home for the words:** `lib/seat-table-kinds.ts` (`TABLE_KIND_CHOICES`, `tableKindCardLine`).
- **Guard:** `lib/table-kinds-are-on-the-seat-screens.test.ts` (sabotage seen red: the speakers saved on every save). `lib/vip-tables-seat-role-first.test.ts` now reads the VIP mark through the kind.
- **Lab:** `/dev/guests-lab?part=screen&gview=seats&kinds=1` marks one Elders and one Spare table and places Speakers.
- **Not in this PR:** the 3D room does not draw the Elders/Spare marks or the speakers yet (VIP keeps its 3D mark).

SPEC IMPACT: None. It builds the approved § 4.7. One word differs from the drawing: the Elders line says "Near an exit · away from the speakers" (the drawing's "and restrooms" is not a rule the engine holds).

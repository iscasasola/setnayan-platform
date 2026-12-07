# HANDOFF — Seat plan (Cale-Ice), 8 Dec 2026 (written 7 Dec ~17:50Z, account switch)

Written by the seat-plan session (started from "Setnayan controller setup"). The owner's last brief to it:
**"Double check and finish all that we need for seat plan"**. Read the code from a worktree of `origin/main`, never from `~`.

Shared notes with the full audit trail: `~/Library/Application Support/Claude/side-session-notes/local_0f3fae3d-d332-4c94-888a-266fa9bfe3b7/SEAT-PLAN-WHAT-IS-LEFT-2026-12-07.md`.
The ranked unit list (U1–U17, O1–O9) is at `/private/tmp/claude-501/s/731731210353/scratchpad/seat-plan-ranked.md`. That is scratch space, so it may be gone. Its "Owner only" table is copied into section 3 below.

---

## 1 · Live and verified

- Production serves **`c2b883d`**: `curl -s https://www.setnayan.com/api/health` returned `"version":"c2b883d"` at 17:40Z on 7 Dec. The last deploy-prod was the 15:02Z schedule, which succeeded.
- That build includes: #8780 (U1, venue parts in 3D, the guest's map and the A3), #8851 (U4), #8852 (U3), #8853 (U8), #8854 (U6), #8855 (U7) and #8790 (U2, Auto arrange fills a big hall). Setnayan-specs #78 (U9 corpus rows) is merged too.
- **Not visually verified:** #8780's 3D. The in-app browser drew a black canvas because the session was not on screen. The controller re-printed the A3 on Cale-Ice's real plan after #8780 and checked it.

## 2 · Merged, NOT live yet (they ship with the next deploy-prod)

| PR | Unit | What |
|---|---|---|
| #8859 | U11 | The guest map keeps the hall still. The A3 prints the speakers and keeps every word apart. A print says what it was not given. |
| #8857 | U13 | Ghost booths never suggest a supplier the couple already booked. Adds "Not needed" chips and "Show the N you hid again". |
| #8856 | U5 | **MIGRATION** `supabase/migrations/20271381157723_foyer_signs_keep_their_spot_and_the_supplier_sees_the_foyer.sql`, blob `7bc2124c6263380d5a69f610f749e2b2f6573ff6`. **Owner GO: "Yes, lock it"**, pinned to this blob at head fd271b9f25. The controller merged it by hand at 16:22:57Z (a982434672). It lets foyer signs and speakers keep their spot and shows the supplier's cocktail editor the foyer. It **drops `vendor_set_cocktail_area`**, so non-venue suppliers can no longer move the cocktail room. The controller checks the migration in prod once it lands. |
| #8858 | U10 | Hall sections in every 3D view (an open divider is a dashed floor line, a closed one a 1.2 m airwall that walkers cannot pass). Square tables get chairs on four sides in 3D. A free board's far tables stand on the floor. |
| #8861 | U14 | Auto arrange keeps the hand drop's 0.05 m from every room part and sees booths at their real size. It solves once. |
| #8860 | U16 | "Put the venue's layout back", with one Undo. Guests take a free chair at the same table before anyone is unseated. A dragged standing piece stays in its room. |

After the deploy, check: the served commit (`/api/health`), and #8856's migration in prod. `to_regprocedure('public.vendor_set_cocktail_area(uuid,numeric,numeric,numeric,numeric,text)')` should be NULL, and a sign may stand at y up to 180. That check is the controller's.

## 3 · Open

### U12 — the supplier's read-only seat plan draws the venue parts and the foyer (MIGRATION)
- **Draft PR #8864**: `claude/supplier-seat-plan-parts` at `22097d37f3`, label `do-not-auto-merge`. The controller pushed it at the account switch.
- **MIGRATION:** `supabase/migrations/20271381303764_supplier_seat_plan_sends_the_venue_parts.sql`, blob `73bab2a6a9deefc6aae24fec966aecd267dc7518`.
- **State:** the last fix ("every door stays in sight, words fit, the old entrance is drawn") is in. Its DB tests were still running at the switch, and nobody has verified it independently.
- **Next:**
  1. Let CI run.
  2. Verify it independently.
  3. Mark it ready.
  4. Get the owner's GO, pinned to the blob.
  5. The controller merges it by hand with `--match-head-commit`.

  Any push after the GO needs a new GO.

### Not started
- **U15: square tables join.** It is unblocked now that #8858 and #8861 have merged. Not started because of the account switch.
- **U17: pillars.** There is **no owner-approved drawing**, so this is an owner/Fable item. Today, pillars read from a venue's floor plan are **dropped without a word** in `lib/seat-plan-engine/hall-to-event.ts`; only the supplier's plan review draws them, as dots.

## 4 · What the owner still has to decide

**Before 18 Dec (Cale-Ice is on 18 Dec 2026, Asia/Manila):**
- **O1, doorways.** Tables stand in 5 of the drawn guest doorways. Table 25 fills q3-door's 2.2 m clear box completely. Tables 3, 11 and 22 and the Table 1 wave piece cut into q2-door-a, q1-door-a, q2-door-b and q1-door-b. For each door: close it (staff-only), or move or give up seats. **Production data write, so it needs his yes and a backup first.**
- **O2, q3-door-b.** It is not in the owner's drawing, and the Tipsy Fella booth leaves its doorway only 0.52 m clear. Does the hotel use the second Quezon 3 door? Remove it, or move it and shift the booth (production write).
- **O9, Table 1 serpentine.** It may be broken in production. Re-measure (a read) before any repair (a write).
- **O8, when seats open.** Guests see seats from 00:00 Manila, not 06:00. Today `guests_may_see_seats` is **false** and `published_at` is **NULL** for Cale-Ice. Make sure seats open when he wants before the day.
- **Booth names on the A3.** Every booth not linked to a booked supplier prints "SETNAYAN" (the 16 Jul promotion rule). On Cale-Ice that is **all 21 booths**, so the A3 names none of them.

**Any time:**
- **Stage walkway (U14).** Auto arrange's first row now stands 0.05 m from the stage, following his 6 Dec words "for room elements to table there is 0.05m gap". There is no walkway along the stage front. Should the stage keep one? Related: across 150 test rooms the total placed goes up (1908 against 1812), but 6 rooms place 1 table fewer. Cale-Ice laid out afresh still places 17 of 25, because the solver never fills the floor beside the stage.
- **The look of new pieces with no drawing.** In 3D, a closed section is a 1.2 m airwall with its name on a hung sign; the drawing only says "Folding panels, or a line when open". The "Not needed" ghost-booth chips sit in the seat settings.
- **Foyer booths are left off the guest's 2D map** (they show in 3D only). Pin them at the hall's edge instead?
- **O4:** Carmina mannequin pass by eye, then flip `SEAT_MANNEQUIN_READY`.
- **O5 / O6:** need Fable drawings: the Carmina finish for the parts in 3D, and the stylist's "Sent by your stylist" truss flow.
- **O7:** three "Add to the room" picture questions: 3D for the six parts with no mesh (Speakers included), Buffet at 2×1 m or 3.2 m, and tables in the same sheet on both steps.
- **Follow-up candidate:** a helper who has no seat plan and opens the A3 gets an empty default room with no reason given.

## 5 · Cale-Ice venue state (read-only, measured 7 Dec ~17:45Z)

- Event `044f7e64-95aa-4dcb-84c1-7263bf494eaa`, date **2026-12-18**, Asia/Manila.
- Hall (Quezon Ballroom) **42.93 × 14.70 m**. 12 doors, 1 tunnel, hall sections (2 keys in the JSON object), 11 standing pieces, 1 truss. The floor plan was last written 6 Dec 05:47Z (the owner-approved walk-through positions).
- Foyer (cocktail area) on: w 100.163 % × h 47.619 %, at (62.21, 123.81). `cocktail_vendor_edit` is TRUE, but after #8856 no supplier can move the room.
- **25 tables, 234 seats, 0 locked. 228 seat assignments.** The brief said "225" earlier; it is 228 now. Never touch them.
- **21 booths** (15 reception, 6 cocktail), **none linked** to a booked vendor. Vendors: 5 contracted, 22 considering.
- `published_at` NULL. `guests_may_see_seats(event)` = false. One `seating_editor_locks` row is held: the owner's editor lock from 6 Dec. Since #8855, an older tab of the same user drops to view-only when another tab opens.

## 6 · Traps (each cost time this session)

- **A migration PR** gets the `do-not-auto-merge` label and no auto-merge. Its path and blob go to the controller. The owner's GO is pinned to the blob, so **any push after the GO needs a new GO**. The controller merges by hand.
- **Never apply a migration to prod**, and never run `supabase migration repair`: that is the owner's.
- **The DB replay shard 2/10 hung at the 60-min timeout once** (#8856). It passed on re-run in 27 min. A second hang on the same shard is probably real.
- **`gh run view --log` returns "stream error".** Use `gh api repos/iscasasola/setnayan-platform/actions/jobs/<id>/logs`. A hung (timed-out) job has no logs at all ("BlobNotFound").
- **"typecheck + lint" is an aggregate gate.** It goes red when any unit or DB shard fails, so read the shard that failed.
- **Guards that broke PRs this session:**
  - `lib/strip-comments.test.ts`: write `(x ?? 0) / y`, never `x! / y`.
  - `lib/no-taxonomy-literals.test.ts`: use named constants.
  - `lib/standing-tables-are-never-seats.test.ts`: every reader must be in ALLOWED, with a reason.
  - `lib/template-score-ratchet.test.ts`: no hand-made `rounded-full` buttons; use `chipClass`.
  - `lib/a-portal-waits-for-hydration.test.ts`: no `typeof document === 'undefined') return null` in a .tsx, even inside an R3F canvas.
  - `lib/the-couple-books-never-locks.test.ts`: a seat or table lock gets a narrow ALLOW row.
  - `scripts/lint-dup-rule.ts` GUARD 2: a deliberate narrow read is a regenerated baseline, never a new exported `*_COLUMNS`.
  - `tests/db/ugat-both-ends`: "call it, or drop the function".
  - `tests/db/exposure-freeze`: the `# facts: N` count **and** the per-kind tallies must match.
- **tsc runs out of memory on this Mac.** CI is the type gate. Run tests from `apps/web` with `--test-concurrency=2`.
- **Worktrees share `node_modules`** through symlinks into `scratchpad/wt-serp`, which links to the main checkout. Keep `wt-serp` until `wt-U12` is gone.
- **This session cannot edit the shared `.claude/launch.json`** (a hook blocks it), so the lab dev server could not run. Visual checks were renders or production.

## 7 · Next steps, in order

1. **Controller / owner:** release the next deploy-prod (the owner's word), then verify the served commit and #8856's migration in prod.
2. **After the deploy, on Cale-Ice:** look at the 3D (sections, Square tables, booths), print the A3 again (#8859), and try "Put the venue's layout back" only on a test event. Cale-Ice has no booked hall, so the button will not show there.
3. **Owner, before 18 Dec:** O1 and O2 (doorways), O9 (re-measure Table 1), O8 and publishing (seats visible to guests on the day), and the SETNAYAN booth names.
4. **U12:** see section 3. It needs an independent verify, then marking ready, then the owner's GO on its blob; the controller merges.
5. **U15** (square tables join), now unblocked. Use a normal PR with auto-merge, unless it grows a migration.
6. **U17** (pillars), only after a Fable drawing is approved.

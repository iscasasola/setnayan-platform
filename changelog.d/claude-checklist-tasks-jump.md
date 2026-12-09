## 2026-12-09 · feat(checklist): every task opens its place, or says what to do

Owner, 9 Dec: "The checklist tasks to do must jump to their task inside the events dashboard or have a note on what to do for that task."

- **One door map, one note map** (`CHECKLIST_TASK_DOORS`, `CHECKLIST_TASK_NOTES` in `lib/checklist.ts`), keyed on the task's existing `template_key`. No new column, no migration. `checklistItemHref` reads the door map; `checklistItemNote` reads the note map.
- **Doors go to the exact place:** a supplier category open on Find, My list for tasks with booked suppliers, one document's card on Paperwork (`paperworkDocAnchor`, new `id` on each card), a sponsor tier, Budget's supplier money list, the Event Day timeline, Guests' seat or Wedding March view, the "no reply" filter, Home's Event Settings on its row (kind of wedding and guest estimate; the reunion date).
- **Fixed on the way:**
  - The timeline tasks (day timeline, reception flow, call-times, master timeline, emcee script, rehearsal, and every per-type program) opened bare `/schedule`, which opens Planning Stage, so the task opened the checklist again. They open `?view=event-day` now.
  - "Book your ceremony musicians" opened a category Find does not have (`music_entertainment`). It opens Choir now.
  - Seating opened `/seating`, a page that only forwards. It opens Guests' seat view straight.
  - Per-type tasks (debut, birthday, christening, corporate, tournament, gender reveal, travel, celebration, date, hangout, wake) and the suggested tasks are mapped by name, not by a category guess.
- **Notes, for tasks done outside the app** (fittings, the parish office, packing, the day itself): one plain line drawn under the task title in place of its area, and in the desktop step pane as "What to do". No extra screen.
- **New route builder:** `routes.dashboard.vendors.myList`.
- **Guard:** `lib/every-checklist-task-opens-or-says.test.ts` fails when a seeded task key has neither a door nor a note, has both, or when a door opens a missing page, a forwarding page, a dead category, a missing Paperwork card or sponsor tier, bare `/schedule`, an Event details field (it bounces a couple to Event Settings) or an Event Settings row that does not exist.

SPEC IMPACT: None. A wiring fix on the shipped Planning Stage To do rows; no product decision changes.

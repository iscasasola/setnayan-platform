# Guests › Plan — the chairs take a tap (14–15 Dec 2026)

Owner: *"how do hosts add, swap and remove guests at a table?"* The guest card (Remove · Swap), Pick a guest, the
"Swap A (Table x) with B (Table y)?" question and Clear this table were built but could not be reached from Guests › Plan.

**How it was run.** `next dev` does not fit in this machine's 3 GB, so the real `GuestsScreen` + `SeatingEditor` were
bundled with esbuild into a static page inside the app's `Providers`, with `next/*` and the `'use server'` actions
stubbed and the dev lab's seat store (`app/dev/guests-lab`, `lab-seat-done.tsx`) standing in for the database. Lab:
7 tables (a 3-table joined row 1A·1B·1C, a 5-seat serpentine Table 2, rounds 3–7), Uri Reyes's seat locked.
Playwright walked every flow at **390×844 with touch** (`ph-*`) and **1280×800 with a mouse** (`mac-*`); both gave the
same answers (re-walked after merging main with the serpentine chair order, #9090). The full logs: `walk-390x844-touch.txt`, `walk-1280x800-mouse.txt`.

| # | Flow | Shots |
|---|------|-------|
| 1 | Seated chair → guest card → Remove → "Tess → To seat (was Table 3)", chip "1 change" | 01, 02 |
| 2 | Locked guest → Remove → "Locked · Unlock to move" in the refusal look (no ✓), nobody moves | 03 |
| 3 | Card → Swap → bar "Seating Vic Reyes — tap a table or a chair · Move to table… · Cancel" → empty chair → moved | 04, 05 |
| 4 | Swap → a seated chair at another table → "Swap Wen (Table 3) with Cal (Table 7)?" → Swap → "Swapped Wen and Cal" | 06, 07 |
| 5 | Empty chair → "Table 3 · seat 10 · Pick a guest" → search "gar" → pick → seated | 08, 09, 10 |
| 6 | Picked guest → Move to table… → the table picker → Table 4 → "Xia → Table 4 · seat 1 (was Table 3)" | 11, 12 |
| 7 | The open table: Move (⇄) / Take off (✕) per guest, Clear this table (locked seat stays) | 13–17 |
| 8 | Changes sheet → Discard changes → ask → plan back; Done → "Saved. Others can edit the plan now." | 18–21 |
| 9 | Serpentine named "Open Table 2, 5 of 5 seated"; taps on its band open its sheet 6/6 (touch and mouse) | 22 |
| 10 | In view, an empty chair takes Edit and raises Pick a guest | 23 |

**Not verified here:** the lab always holds Edit (its seat store writes for it), so the production path "in view, take
the lock, then act" (`planSeatAct` → `lock.acquire()` → `editThen`) and "someone else is editing" were not run live; the
guest card's own body (it reads the server) is a stub; chair taps at the close zoom where names print were not walked.

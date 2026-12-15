# The open table's rows: show a seat, drag a name (15 Dec 2026)

Owner, on the table sheet "VIP 1 · 1 of 20 seated": *"we can select a seat and it will show which seat is that. we
should also be able to drag names to move to a seat or swap a seat."*

**How it was run.** As `2026-12-15-plan-chairs`: the real `GuestsScreen` + `SeatingEditor` bundled with esbuild into a
static page (the app's `Providers`, `next/*` and `'use server'` actions stubbed, the dev lab's seat store
`app/dev/guests-lab` standing in for the database, Tailwind built from `app/globals.css`). Lab: a 20-seat serpentine
"Table 2" with 4 seated (`serpkeep=3,4,5,9`), round "Table 3" with 6 of 10, Uri Reyes's seat locked. Playwright walked
every flow at **390×844 with touch** (CDP touch events: hold 600 ms, then move) and **1280×800 with a mouse**; both gave
the same answers. Logs: `walk-390x844-touch.txt`, `walk-1280x800-mouse.txt`; the script: `walk.cjs`.

| # | Flow | Answer | Shots |
|---|------|--------|-------|
| 1 | Tap row 1 / row 20 of the serpentine; tap 20 again; Tab + Enter on row 4; round table row 8 | the row lit (`aria-pressed`), the Guests' map marks that chair with its number, the plan rings the same chair on the right piece (1 on the first piece, 20 on the last); a second tap lets go; Enter works | 01–03 |
| 2 | Drag Rae (seat 4) onto empty row 2 | row 2 lit "Move here" while over; "Rae → Table 2 · seat 2 (was Table 2)", chip "1 change", sheet stays, row 2 picked | 04, 05 |
| 3 | Drag Tess (1) onto Xia (5) | row 5 lit "Swap"; the shipped "Swap Tess (Table 3) with Xia (Table 3)?" (both placed by hand); Swap → "Swapped Tess and Xia", chip "2 changes" (a swap is two seat changes, as on the plan), the table sheet stays open | 06, 07, 07b |
| 4 | Drag the locked Uri; drag Wen onto Uri | "Locked · Unlock to move" in the refusal look, nobody moves, no change | 08 |
| 5 | Swipe up on the names (touch) / wheel (mouse) | the sheet scrolls (0 → 360 / 300), nothing lifts, no change | 09 |
| 6 | ⇄ Vic → tap row 9; ⇄ Tess → tap Yul's row; Cancel; Another table | the sheet stays: strip "Moving Vic Reyes — pick a seat below, or another table · Another table · Cancel", rows say "Move Vic here" / "Swap"; row 9 → "Vic → Table 3 · seat 9"; Yul → the swap question → swapped; Cancel puts down; Another table → the table picker "Seat Xia at…" | 10–12 |
| 7 | ⇄ on the locked guest | refused, as before | — |

**Not verified here:** the lab always holds Edit, so "in view, take Edit, then the drop lands" (`planSeatAct` →
`editThen`) and "someone else is editing" were not run live (the code path is the one ⇄ / ✕ already use). A real iPhone
long-press (iOS's own callout and haptics) and WKWebView were not run; Chromium touch emulation was. +1 units moving
together on a drop were not walked (it is `dropSeat`'s shipped rule). The plan's ring sits behind the sheet's dimmed,
blurred backdrop, so it reads faintly there; the Guests' map mark is the clear one.

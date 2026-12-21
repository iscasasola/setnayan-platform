## 2026-12-21 · feat(makers): the Shoe Maker's fit and build sheet — the client's feet, the shoemaker's fit, a printable sheet, and quote lines

Owner, 21 Dec 2026: *"make ring maker and other makers live"*. Step S5 of the Shoe Maker plan (specs SHOE_MAKER_PLAN_2026-12-12). No migration — it uses the S4 tables.

- **The client's feet:** inside the Size step, before Send, the client can measure each foot (length, width, and with "More measurements" the ball and instep), with a short how-to for each, and tick any foot conditions. Without measurements the shop gets an estimate from the shoe size, marked as an estimate. The client may keep measured feet for next time — only with their tick, only when measured, and they can forget them.
- **The shoemaker's fit:** on a sent design the shop sees a ready / not ready line and opens the build sheet: the warnings (three hold the order — no foot length, one foot only, measurements that cannot be right; the rest are advice), the last, the heel height and notes per side, saved for that design only.
- **The build sheet:** a sheet of the design and fit, each foot's outline at true size (marked "NOT true size" if it would not fit the paper), and a side drawing, every page with a 50 mm test square. Paper choice, page previews, Print and Save as PDF (the gown pattern's own page engine).
- **Make a quote:** opens with the shop's own prices for the shoe type, material and embellishment as lines, when the shop priced them; otherwise only the note, as before. The client still sees only the shop's quote.
- **Print in place:** the build sheet prints through the gown pattern pages' own print helper (as the Ring Maker does); the gown pages are unchanged.
- **Money:** none in code. Prices are the shop's own.
- **Not built (left):** "match my gown" and entourage pairs, tracing or photo input of a foot, and a 3D view.
- **Guards:** `lib/the-shoe-maker-builds-a-sheet.test.ts` (new, mutation-checked); the S4 guards updated.

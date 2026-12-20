## 2026-12-20 · fix(couple): the couple-side leftovers — a day said by where it came from, and a dot that goes with what follows

Owner, 20 Dec 2026: "yes keep going… you do not ask decisions from me." Under that word, Ship decided the two items PR 9160 left open, following its ruling that hosts see Manila time everywhere.

- **Preparation agenda: one zone for two kinds of date.** The row's day ("DEC 19") used one zone-less formatter for every row, but a meeting is a real instant and every other row is a calendar day built at local noon. `preparationDay` (lib/preparation.ts) now says a meeting's Manila day and reads a calendar day from its own parts. The same day words go on a task that folded a twin row in, and a meeting's hour on its second line ("7:30 AM · In person") is Manila's (`manilaTime`), not the server's UTC.
- **Suppliers header at 390 px.** The "·" between the date and the place was a flex item of its own and stayed at the end of the date's line when the place wrapped. The dot now travels inside the place's piece, as "· 2 quotes in" already did. Checked in the suppliers lab at 390 px with Playwright: before, the dot ended line 1; after, it leads the place on line 2.
- Guard: `lib/a-day-is-said-by-its-source.test.ts` (new, 4).
- No migration. No new server action. No email. No money rule, price or legal text changed.

SPEC IMPACT: None

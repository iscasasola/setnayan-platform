## 2026-12-11 · fix(pages): no big page title — the six that still showed one start at their content

Owner, 11 Dec 2026, pointing at "Suppliers" on the couple's Suppliers page: "These Title/Headers are not needed anymore. they take up a row with no function?" This is his locked 21 Aug rule: each page starts straight at its content (`app/_components/page-masthead.tsx`). Six places had turned the title back on with `PageMasthead shown`.

- **The six now start at their content.** Each keeps its one h1, screen-reader-only:
  - Suppliers: the ⚙ moves to the right end of the date · place line (`data-suppliers-facts-row`). The "Suppliers ⚙" title row is gone.
  - Supplier contracts: its "See all documents" link row stays.
  - Countdown Video: its skeleton drops the title bar too.
  - Supplier Today, both the read-failed branch and the first screen. The day's sentence ("5 things to do" / "You're done for today") now sits on the date line ("Thu 11 Dec · 5 things to do"), not a 30 px row. The skeleton matches.
  - Service cards: the ⚙ moves into the tab's thumb row (search · Show & sort · ⚙ · Add), its only control row.
- **`shown` is deleted from `PageMasthead`.** Two labs also lost it. `panel-body.css` no longer hides a drawn masthead title, because none is drawn.
- **New guard:** `app/_components/no-page-draws-a-big-title.test.ts`. The masthead takes no `shown` and draws no title, and no `<PageMasthead …>` in `app/` or `components/` passes `shown`.
- **Re-aimed tests:** nine guards that pinned the drawn titles now pin the content-first rows. The Service cards line leaves `every-supplier-top-row-is-one-selector.baseline.txt`, because that page has no top row now.
- No migration. No new server action. No new page.

SPEC IMPACT: None. It applies the owner's locked 21 Aug 2026 rule (again 11 Dec) to the six pages that broke it.

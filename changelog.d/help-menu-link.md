## 2026-12-19 · feat(account-sheet): Video guides row on the supplier sheet

The shop's avatar menu gets a "Video guides" row under Billing & receipts. It opens the static help kit at `/help/index.html` (Taglish videos and step-by-step PDFs, added in #9132).

- Supplier sheet only; the couple sheet is unchanged.
- The Help tile still opens the help centre, and the three tiles are untouched: a content row inside the shipped card (owner ruling 8 Nov 2026).
- A plain `<a>` (static file, not an app route), with a reasoned eslint exception.
- Guard: `the-supplier-sheet-order.test.ts` pins the row's place, its link, that the file exists, and that couples don't see it. Seen red with the row forced onto the couple sheet, then restored.

SPEC IMPACT: None.

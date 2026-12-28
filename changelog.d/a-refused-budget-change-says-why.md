## 2026-12-27 · fix(budget): a refused budget change says why

Adding a line to a supplier's budget says what is wrong with it, and what was typed stays. When deleting a line or a logged payment is refused, the row comes back with the reason; before, the row stayed hidden as if it was deleted until the page was opened again. A payment without a note is deleted with "Delete this payment".

SPEC IMPACT: None

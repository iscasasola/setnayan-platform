## 2026-12-01 · fix(nav): the Hub tab lands on the Hub page, not inside the last Maker tool

Live fault F2 (event dashboard walk, 1 Dec 2026): tapping **Hub** on the event bar opened
`/launch?tool=details&item=background` — the Look › Background video picker — because the bar's
"every tab keeps its last view" memory (DECISION_LOG 44a4c660) had kept the Maker's tool address as
the Hub tab's last view.

- `tab-memory.ts` `tabForgets`: a `forgets` entry ending in `?` now forgets that ONE page only while
  it carries a query. Prefix entries (Today's `…/studio`) behave exactly as before.
- `customer-menu.ts`: the Hub tab carries `forgets: ['…/launch?']` — it still keeps `/launch` and
  its scroll, never a `?tool=` / `?stage=` address. A tool address kept before this change opens the
  plain Hub page (`tabDoor` already re-checks `forgets`).
- 🔒 `every-tab-keeps-its-last-view.test.ts` test 6. SABOTAGE seen red twice: dropping the Hub's
  `forgets`, and making a `?` entry ignore the query.

SPEC IMPACT: None — applies the shipped last-view rule's own `forgets` exception (Walkthrough 5 C2) to the Hub.

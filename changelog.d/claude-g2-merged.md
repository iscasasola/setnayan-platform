### fix(booking): approving a supplier who was already on the list books that supplier

- When the hosts had saved a shop from search and also typed it in by hand, approving its link joined the two records but booked the one that was put away. The one that stays on the list is now the one that is booked.
- If a booking rule refuses, or a request still waits for the supplier's yes, they are let in and told they are not booked yet, instead of being told they are on the event.
- Asking a shop from the hosts' add sheet with no category chosen now files it under what the shop does, not under the first category in the list.
- The fee rules are not changed: the row that stays keeps its own source and the ordinary rules apply. Test: `tests/db/an-approved-claim-books-the-row-it-merged-onto.db.test.ts`.

SPEC IMPACT: None.

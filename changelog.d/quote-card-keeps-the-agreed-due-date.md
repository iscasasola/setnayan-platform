## 2026-12-28 · fix(money): the quote card keeps the due date both sides agreed to

Found by the whole-event walk. When a couple moved their date, a booked plan kept its due dates (by design), but the accepted quote worked its own out again from the new day: one balance read "Due Apr 13" on the plan and "due May 1" on the quote card.

- `withAgreedDueDates` (`lib/accepted-quote-terms.ts`) puts the plan's days on the quote's payments. `readBookedMoney` applies it, so the chat card on both sides, the couple's Payments, the pay sheet, the quote page and the shop's client page say one day.
- An estimated plan, or a payment the plan does not know, leaves the quote as it was. A plan that cannot be read names no day and calls nothing due.
- The whole-event walk now compares the two after the date moves.

SPEC IMPACT: DECISION_LOG row (no rule changes: the agreed date already stands).

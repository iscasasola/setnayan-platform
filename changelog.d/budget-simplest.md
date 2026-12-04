## 2026-12-03 · feat(budget): the simplest Budget (owner-approved 3 Dec drawing + nine answers)

- A payment the supplier refused (`payment_refused_at`) no longer counts as Paid (`paidToVendorCentavos`, `computeEventMoney`); a waiting one still counts and says "Waiting for <supplier> to confirm".
- Hosts may remove a mistaken payment by swipe, with Undo, until the supplier confirms it; `deletePayment` re-checks `vendor_confirmed_at` on the server.
- The page fills the body: four totals in one row (two by two on a phone) with the meter, one list, and a right pane that rests on **Due next** and holds the opened row. From 1600 px, List and By category sit side by side. On a phone, Due next leads.
- **Due next** lists every dated payment still owed, per payment, earliest first, including expenses that carry a due date (`pickDueNext`). Coordinators see "Remind the hosts".
- **By category** measures each category's agreed amount against its suggested share (`categoryBars`, from `buildBudgetLedger`).
- **One ＋ Record:** "For ▾" lists the booked suppliers, then "Something else" (an expense, with an optional due date that `recordEventCost` now receives). A supplier row opens ONE view (pane or sheet). A Setnayan supplier is still paid through Suppliers' Pay sheet.
- The target saves on Enter or blur, asks once before it is removed, and never saves while typing.
- An unread figure says "Couldn't read" with Try again, never "—" or ₱0. Empty groups say so. Overpaid is shown under Paid.
- The spreadsheet, the calendar file, the PDF and "Show suppliers my price range" moved behind ⋯.
- The CSS module is tokens only: no hex, raw ms, easing curve or typed font size.
- Guards: `the-simplest-budget-holds`, `budget-simplest-view`, `a-refused-payment-is-not-paid`. The older budget guards were re-pointed at the new components; none was loosened.

SPEC IMPACT: None. Builds `prototypes/budget_simplest_2026-12-03/` and the DECISION_LOG 3 Dec "SIMPLEST BUDGET" row as approved. Answer 7: the owner kept "Show suppliers my price range" event-wide (3 Dec), so no new column.

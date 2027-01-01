## 2026-12-30 · fix(money): one sheet writes one row

- A sheet that records money or adds a supplier (a payment, an expense, an ask for payment, a change to the price, a
  supplier the hosts add, a gift from Setnayan) makes an id when it opens. Sent twice, also at the same moment, it is one
  row, and people are told once. After a save the sheet takes a new id: two real payments of the same amount stay two.
- Sent again with another amount, it says what was saved already ("This was saved already as ₱15,000. Check it, then record
  again.") and writes nothing. If only a note or a picture differs, it says it was saved without that change.
- A supplier who went in without the money: the next press writes what is missing, to the same supplier.
- Paying from the budget sheet: when no answer came, it says to check the payments first.
- Migration `20271417500490`: `GRANT INSERT (change_order_id)` on `vendor_change_orders` to `authenticated`, so the id of a
  change order can come from its sheet. The row policies are unchanged.

SPEC IMPACT: None

## 2026-12-31 · fix(suppliers): the page of a supplier you added no longer waits for them to confirm

- Nobody on Setnayan confirms for a supplier the hosts added. The line now says what the hosts can do: log the payment, and they count as booked.
- A logged payment reads "Recorded" and pays the plan down, and the page says "booked" as My list, Budget and the Schedule do. The next payment follows, instead of "waiting to confirm".
- The plan reads "Your record of what you agreed."; the pay hint no longer points to a chat.
- A change is no longer proposed to a supplier without a shop, as nobody there can accept it: the button leads to the price itself. An old ask says nobody can answer it and can be taken back.
- A supplier on Setnayan is as it was.
- Where two price brackets of an older card overlap, the short and the full quotation now take the same one: the lowest "from", then the smaller range.

SPEC IMPACT: None

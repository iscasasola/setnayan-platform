## 2026-12-31 · fix(fees): the bill asks for the receipt, not a number to type · the walk covers a supplier's booking fee, from their yes to the released booking

- A booking fee's page still said "we need its reference number". Since 17 November the payment page takes a picture of the receipt and nothing is typed, so the bill now says that.
- After ✓ Done, the Event Hub editor could keep showing "1" waiting although the change was live (once in about 60 rehearsals). A page update that set out before Done could come back after it with the old count. The count shown is now the one read last.
- The walk's caterer is billed like any shop. Their yes makes a booking fee and lands on its payment page, "Pay later" goes back to the client; the bill opens from the list, its button opens the payment page at the same amount, and once the couple releases the booking it asks for nothing more.

SPEC IMPACT: None

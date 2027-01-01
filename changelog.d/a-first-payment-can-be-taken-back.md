## 2026-12-30 · fix(money): a first payment that was removed can be recorded again

- **Removing a first payment the supplier has not answered** puts the booking back to where it was before that record: its mark, its picture and the day it held go with it, in one step. Recorded again, it is a first payment again. An answered one stays, as every other payment does.
- **The supplier answers a payment, not a mark.** A booking with no payment behind it has no row on Today, and "Yes, it arrived" and "Not received" say so under the button.
- **A booking whose first payment never reached the ledger** offers the form again; the record keeps the first moment and the picture that is there.
- **Undoing a booking or releasing a package** no longer waits for the supplier when the hosts recorded a first payment by mistake: they remove it, and the words say so.
- **Words.** Removing a first payment says what happens to the day before it is done, in Budget too. A waiting payment says "Wrong picture? Remove it and record again."
- One migration (`20271417500498`): one trigger with its function. No table, column, policy or grant.

SPEC IMPACT: None

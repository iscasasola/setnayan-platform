## 2026-12-24 · fix(payments): a confirmed payment counts on every page, on both sides

A walk with real taps at 360 and 390 px, on a local copy, of a booking made from an accepted quote: the couple paid ₱7,000 of ₱35,000, the supplier confirmed it, and the pages disagreed.

- **What was wrong.** The supplier's client page read "Paid ₱0 of ₱35,000", its Book & Budget "To collect ₱35,000", its Money page "₱0 received" over "This year ₱7,000 received", and the chat went on offering "Ask for ₱7,000". The couple's own payment plan never ticked "First payment", and the supplier's page in their Suppliers read "Paid ₱0". The payment named no instalment, and the plan was matched by that name alone.
- **One fold.** `settleInstallments` (`lib/vendor-service-payment-schedules.ts`): a payment that names no instalment pays them down in the order they are paid; part of one is counted and leaves the rest due; a refused payment pays nothing. The plan, the price summary, the client's money view and the payday rows (`lib/vendor-payday-read.ts`) all read it.
- **New payments take a name.** A payment that finishes an instalment is stored on it (`installmentForPayment`), so "Mark payment cleared", which the database allows only then, can open.
- **"Mark payment cleared"** opens for older bookings too: the confirmed payments that named no instalment are given the one they paid just before the plan is cleared.
- **The chat's Plan row** opened to 46 px on a 390 px phone, so "Mark payment cleared" was out of sight. It gets the room an opened pin gets.
- **The couple's supplier page** says the supplier's answer on each payment row. A confirmed first payment read "waiting for the supplier to confirm", a refused one stood in green, and a confirmed one offered a Delete the save refuses. Its Progress says "First payment paid" once the supplier confirms.
- **The disputes list** shows Manila days, and its supplier list says "booked", never "contracted".
- **A refused first payment** is read from the booking, where its answer stands, on every plan.
- **Home** no longer says "Paid · Done" of a payment still waiting for the supplier; a payment the supplier refused leaves the preparation list, the calendar file and the advice summary.
- **The day a payment was made** is today in Manila, never yesterday's by the server's clock.
- **The supplier's chat pin** says the payment's reference, which is what they look up before they answer.
- **"Report a problem"** from a supplier opens the form with that supplier chosen.
- **On a phone** no line starts with a dot any more ("· ₱35,000 to pay", the payment rows) or with a dash (the progress steps), and a due day in another year says the year.

Guard: `lib/a-confirmed-payment-pays-the-plan.test.ts`. No migration, no new server action, no price or fee change.

SPEC IMPACT: None.

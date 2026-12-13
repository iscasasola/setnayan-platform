## 2026-12-09 · feat(booking-fee): the supplier's yes lands on the fee's pay page, with "Pay later"

Owner, 9 Dec (specs DECISION_LOG cb0e43d2, decision 5: "the yes lands on the pay page, with 'Pay later' as the quiet way out"). Plan PR #8939 § 8 item 2, drawing C.

- **Before:** 5 presses on 4 Setnayan screens from Agree to the pay page (Maya on):
  1. Agree.
  2. The note's "Pay the booking fee".
  3. The fee list's Due row.
  4. The bill's "Send your payment".
  5. Pay.
- **Now:** 2 presses. A fresh yes that leaves a billed, unpaid fee redirects straight to that fee's pay page (`/pay/<reference>?yes=<way back>`). There, Pay opens Maya.
- **The pay page.**
  - It says "**You took the booking.** It stands for the couple whatever happens. One thing left: the booking fee." in place of the back link.
  - It draws "Pay later" as a text link under the one main button. The link goes back to where the yes was pressed, with the answer the card has always drawn (`lock_agree=ok&fee=held`).
  - Only a booking fee still awaiting payment gets either.
  - The way back survives the BDO stages.
- **Safe by shape.**
  - The way back is checked by `lockAnswerReturnTo` twice: once when the address is built and once when it is read. It can only be one supplier thread or one customer card, else the Overview.
  - Some yeses keep today's landing: a free yes, a refused yes, a gift that still needs the card, and a bill whose reference cannot be read.
- **Files:**
  - `lib/yes-lands-on-pay.ts`: the addresses and the words.
  - `lib/yes-lands-on-pay.server.ts`: the bill's reference.
  - The yes, step 4 in `vendorAgreeToLock`.
  - The pay page.
- **Tests:** `lib/the-yes-lands-on-the-pay-page.test.ts`.

SPEC IMPACT: None new. It builds decision 5 of the 9 Dec DECISION_LOG row (cb0e43d2) as written.

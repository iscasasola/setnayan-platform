## 2026-12-12 · feat(booking-fee): the simpler fee's words and doors, and the couple hears the yes at once

Owner, 9 Dec (specs DECISION_LOG cb0e43d2 "all nine recommendations approved"; plan and drawing platform #8939 § 8 items 1, 3, 4, 5; decision 4, option B).

- **Every Pay for one fee opens that fee's pay page** (`feePayHref` → `/pay/<reference>`). It covers:
  - the bill rows on Money and the customer card;
  - the "One step left" lock;
  - Today's fee row and first screen;
  - the Event Hub list;
  - collections;
  - the carried-over top-up;
  - the card's note after "Pay later", which now carries `&ref=`, read back by `lockAgreePayHref` (plain references only).

  Without a reference the bill page stands; without an order, the list. The list and the bill stay as the record.
- **One sentence at the yes** (drawing A). "Booking fee ₱X · You pay it once, after you agree. Your couple never pays it." The count, the bands and the total move behind ⓘ (`FeeDisclosure.more`, drawn by `BookingFeeNotice`). No payment route is named.
- **The words follow the route that is on.** `mayaRailOpen` is now the one answer the pay page and the bill both ask. While Maya is the route, the bill drops "Payment instructions", the transfer-note line, "Up for verification … 24 hours" and the order description's 24-hour clause. Its button reads "Pay ₱X". With Maya off, today's backup words stand.
- **The lock leads with what is left** (drawing E). "One step left", the amount, one Pay button straight to the pay page, a plain list "Opens when paid", and "Open now: your chat with the couple and this booking's money page." `detail` keeps the one consequence sentence for single-line screens.
- **The couple hears the yes at once** (decision 4, option B):
  - `vendorAgreeToLock` no longer holds back "said yes" or the payment-plan notice for a billed fee.
  - The couple may record payments to a supplier who said yes, settled fee or not (`coupleHeardTheYes` → `coupleMoneyNotYet`), so their first payment starts the fee's 7-day clock (#8955).
  - The SUPPLIER-side doors (mood board share, call-time emails, supplier questions, the booked host) still need booked AND settled: the event stays locked for the supplier until the fee is paid.
  - The settle notice now reaches only a couple member never told about that booking (bookings held back before this change).
  - The supplier's card after a billed yes says "The couple has been told … It falls due 7 days after the couple's first payment."
- **Tests:** new `lib/the-simpler-fee-is-wired.test.ts` (sabotaged twice, restored); new cases in `lib/couple-booked-and-settled.test.ts`; existing guards moved to the new words.

SPEC IMPACT: None new. It builds DECISION_LOG cb0e43d2 decisions 4 (option B) and 5 and plan #8939 § 8 items 1, 3, 4, 5. One deliberate departure from the drawing's words: drawings D and E say the couple is told when the fee is paid; decision 4 (option B, approved the same day) tells them at the yes, so the lock reads "Your couple has been told."

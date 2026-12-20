## 2026-12-20 · fix(payments): a payment is dated the Manila day, not the server's UTC day

`payments.paid_at` is a date, printed on the payer's receipt page and history. The server's clock is UTC, which is still yesterday until 8 a.m. in Manila, so a payment logged between midnight and 8 a.m. was dated the day before. Ship's decision under the owner's 20 Dec "you do not ask decisions from me". A date label only: no amount, price, fee, share, split, status or payment rule changed.

- **Now the Manila day (`manilaTodayISO`, `lib/event-board.ts`):**
  - checkout and /pay, when no receipt date was read (`app/dashboard/[eventId]/checkout/actions.ts`, `app/pay/[reference]/actions.ts`)
  - the pay-code and the Papic guest order (`app/pay/[reference]/pay-code.ts`, `app/papic/buy/actions.ts`)
  - the supplier purchases: Ultra, booth, AI, photo-challenge and specialized-tools add-ons, the store, branches, team seats, the per-event booth, both portfolio-pack actions
  - the booking-fee lock and Maya (`lib/booking-fee-lock.server.ts`, `lib/maya-checkout.server.ts`)
  - the App Store payment: the Manila day of Apple's purchase instant (`lib/iap/fulfil.server.ts`)
- **`receiptPaidOnToLog`** measures its "not future, not older than 60 days" window from the Manila today. The 60 days and the one day of slack are unchanged.
- **Left alone:** timestamp columns (`vendor_payouts.paid_at`, the payout dispatch's `paidAt`) stay real instants.
- **New guard:** `lib/a-payment-is-dated-the-manila-day.test.ts`. Sabotage seen red: the UTC day put back on the team-seat payment, and the receipt window put back on `Date.UTC`.
- **Server actions:** no new export. No migration. No email.

SPEC IMPACT: None. Date label only.

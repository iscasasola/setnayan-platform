## 2026-12-20 · fix(supplier): the supplier screens, drawn — Manila's clock, the floor button fits, no empty Toolkit shelf

Supplier-side walk, round 3 of 20 Dec 2026 (owner: "keep going… you do not ask decisions from me"). Rounds 1–2 read the code; this round drew the supplier screens (Today, Clients · Events · Dates · Money, the wallet sheet, Shop, Toolkit, the Hub and the floor, Settings, Track record, Manpower, Theft watch, reviews) at 390 × 844 and 1440 × 900 with the browser in America/Los_Angeles, and checked every link they draw has a page.

- **The supplier's clock is Manila's.** These said a time or a day on the server's UTC clock or the phone's own: the on-the-day status times, the Instagram "last synced", the production sheet's "as of", a contract's "Cancelled on", the 3D booth's "until", the client card's activity and note dates, the client page's quote / change-order dates, the mood board's "last updated", the quotes list, and the review and reply dates. They name Manila now (`lib/manila-clock.ts`), as the couple side does (#9160). Two forms' "today" (a prep item's due date, the locked QR's first payment row) default to Manila's day, not the phone's.
- **The floor's main button fits a phone.** "Finish <part> → <next part>" ran 448 px wide at 390 and pushed the on-the-day page sideways. It now says "Next: <next part>", cut to fit; the whole sentence stays in its title, and the card above still names Now and Up next.
- **No "~0h left".** The floor clock said "~0h left in the couple's program" with a part still to come. Under an hour it says minutes; under a minute it says nothing.
- **No empty Toolkit shelf.** Toolkit drew "Shop page widgets · See all 0" over an empty row (its widgets are plan ones, under "With a plan"). A widget shelf with no tile is not drawn.
- **Left as they were:** the two payment screens' dates (`clients/[eventId]/_pages/payment.tsx`, `messages/[threadId]/_components/vendor-payment-live.tsx`), for the payment owner — named in the guard.
- **Guards:** `app/vendor-dashboard/the-suppliers-clock-is-manilas.test.ts` (every supplier time and instant-day names a zone) and `app/vendor-dashboard/the-supplier-walk-3-holds.test.ts`.
- **Server actions:** none added. No migration. No email. No price, fee or payment rule touched.

SPEC IMPACT: None. Display only: the same facts, on one clock, and fitted to the screen.

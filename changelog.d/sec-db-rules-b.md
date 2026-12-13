## 2026-12-11 · fix(security): reviews, disputes and a couple-set "delivered" each need their own side

Migration `20271384371144_reviews_disputes_and_delivered_need_their_own_side.sql` (security register 11 Dec, H8 · H9 · H11):

- **`vendor_reviews`**: a supplier writes only its reply and the reply's timestamp. The review's author keeps the stars and the words, but cannot change the review's shop, event, author or fraud mark.
- **`vendor_disputes`**: a dispute inserted from a browser lands open and does not count toward demotion. It must name the caller's own order with that same shop. Every app writer uses the service role, and those writes are unchanged.
- **`event_vendors`**: a couple moves a booking with a shop to `delivered` only once the supplier took part, meaning one of:
  - the supplier said yes to the lock;
  - the booking was brought by the supplier;
  - the supplier marked the service complete;
  - the supplier sent a handover;
  - the couple accepted the supplier's quote.

  The shop's own team may still mark its booking delivered.
- **`host_review_booking_is_complete`**: for a booking with a shop, "30 days after the event date" counts only once the supplier took part. A booking typed by hand matches a shop by email only when the event has no row with that shop.
- **Tests:** a new DB test, `tests/db/reviews-disputes-and-delivered-are-held-in-sql.db.test.ts`, has 12 cases. Each refusal goes red without the migration.

SPEC IMPACT: None. Security fixes only. One known gap: the review page's `reviewState` mirror (`lib/completion-handshake.ts`) does not yet know the supplier's part. In the narrow case described in the PR, it can offer a review that the database now refuses.

Existing test adjusted: `hole-1-a-couple-cannot-forge-a-booking-record` now writes the supplier's hand-over row before the couple's "delivered", matching the real `acknowledgeHandover` flow.

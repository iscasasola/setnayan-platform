## 2026-12-24 · feat(fees): a booking a verified shop brings is free, every time

Owner 9 Dec 2026, "BOOKING FEE — ALL NINE RECOMMENDATIONS APPROVED" (7): "A booking a verified shop brings is always
free, every time. Unverified shops still pay." Built on the owner's "Build both" (24 Dec 2026).

- **Two limits are gone.** A client a verified shop brings no longer stops being free after 12 months, and the event no
  longer has one free place that only the first supplier could take.
- **Whoever the event is for.** An event made for someone else is free too when a verified shop brings it. Tickets,
  promotions, the launch offer and the every-Nth free fee stay on "For you" events only.
- **Still charged:** an unverified shop, a client brought before the shop was verified, a couple who first found the shop
  on Setnayan (that event and every repeat), and a booking nobody brought. Rates, the minimum and the top are unchanged.
- **Nothing already decided moves:** a booking keeps the answer it was given.
- The notice before Agree asks the same function the bill asks (`booking_fee_import_is_free`), so they cannot disagree.
- Every page that states the rule now says the new one. The admin fee form no longer shows a 12-month window.

Migration `20271393170031`: re-creates `booking_fee_attribution_for` and `booking_fee_open_lock_charge` (verbatim but for
the free test), adds `booking_fee_import_is_free` and `booking_fee_shop_brought_the_account`, drops the two functions that
held the old limits.

SPEC IMPACT: specs `DECISION_LOG.md` 24 Dec 2026 row — the 9 Dec ruling (7) is built; the 16 Nov 12-month and
first-import rules are superseded; the 23 Nov "For you only" rule no longer applies to a client a verified shop brings.

## 2026-12-27 · fix(bookings): a date that could not be checked is not booked

- When the supplier's calendar could not be read just then, recording a payment and the supplier's yes both wait: "We couldn't check the date just now, so nothing was recorded. Please try again." (the supplier reads "nothing was booked").
- A service with no calendar goes on as it did.
- After a payment is confirmed, a schedule that could not be read is recorded as a failure, not as "no calendar".

SPEC IMPACT: None.

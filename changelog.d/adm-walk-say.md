## 2026-12-24 · fix(admin): the review, report and approval desks name who and what, in plain words

Found walking the admin side at 390 px.

- **Reviews › appeals:** one shop with no owner yet made the names lookup fail, and every reviewer on the page read "Unknown user". Names show again, and a lookup that really fails says "Couldn't read". The reason is written for the admin ("The reviewer and the shop's owner share a payment method"), dates are Manila dates, and internal names are gone.
- **User reports:** a reported event or profile shows its name and opens it, instead of a long id. A long link in the details wraps, so the page no longer scrolls sideways.
- **Approvals:** no request shows its stored code, the descriptions are in plain words, and on a phone the buttons and the reason box sit under the request at full size.
- **Integrity watch** opens on the first tab with something waiting. It used to open on Reviews and say "No flags" when Work had just said two were waiting.
- **Repost watch** says "95% alike" or "Same picture" instead of an internal score.
- Guard: `reviews-and-reports-name-who-and-what.test.ts`.

SPEC IMPACT: None.

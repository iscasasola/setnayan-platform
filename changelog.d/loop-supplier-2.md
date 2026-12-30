## 2026-12-30 · fix(supplier): the supplier dashboard says "the hosts", not "the couple"

The supplier dashboard said "the couple" about 200 times, whatever the client's event type. That reached a caterer at a debut, a DJ at a birthday and an emcee at a company party. Owner, 30 Dec 2026: "Extend the hosts across the supplier dashboard".
- **Screens tied to one event say "the hosts":** the event-day screens, Clients › one client (payments, handover, mood board, seat plan, production sheet, booths), contracts, chat, the payment lines (`moneyStepLine`'s supplier side), disputes and recommendations. Every client has hosts, a wedding's included.
- **The shop's catalog says "the client":** services, packages, offers, forms, the locked QR scope and shop settings, e.g. "What the client gets".
- **Shared cards:** the chat and quote cards a supplier works in follow the same rule (proposal maker, amendment and appointment cards, the not-received form).
- **Booking answers and booking fees** (walkthrough round 10): the supplier's Agree and Turn-down answers (`lib/lock-answer-notice.ts`) and the booking-fee lines (`lib/booking-fee-disclosure.ts`) follow the same rule. A booking's people are "the hosts" ("The hosts have been told"); general lines say "a client" ("when a client books you", "the same way your clients pay"). The For-suppliers page reads "Your client never pays it", and the quote's crew meal reads "Offset — client provides".
- **"This wedding":** the booth poster and studio cards, and the shop's visibility setting, say "this event" and "on an event day".

A guard (`lib/a-supplier-day-screen-never-assumes-a-couple.test.ts`) keeps "the couple" and "this wedding" off the whole dashboard and those cards. The one exception is the emcee script's `fillSlots` token, which is filled with the event's names.

SPEC IMPACT: None.

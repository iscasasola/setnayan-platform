## 2026-12-30 · fix(supplier): the supplier side calls a shop's customers "clients", not "couples"

Owner, 30 Dec 2026: "Say Clients Everywhere", marketing included. Stacked on the "the hosts" change (#9682). A shop's customers in general are now "clients" across the supplier side:
- **Supplier dashboard:** services, packages, offers, pricing, coverage, customers, calendar, money, performance, promote, contracts and messages. Examples: "Clients see this price as “from”", "Couples book from your cards" → "Clients book from your cards", "A client can't order this card sooner than…", "Returning Client", "Offset — client provides".
- **Supplier sign-up, claim and invite pages; For suppliers; supplier help.** The Tagalog feature-page lines say "kliyente".
- **Booking-fee and payment promises:** "Clients pay you directly…" (`commission-promise.ts`, the front-door supplier tip, the "What does Setnayan charge suppliers?" help topic).
- **The supplier-only chat cards.**

A booking's own people stay "the hosts" ("The hosts proposed", "Send to the hosts", "Make visible to the hosts"). The shared Questions page now reads "Questions for the client". Code names (`couple`, `member_type = 'couple'`, `data-` marks) and comments are unchanged.

Guard: `lib/the-supplier-side-says-clients.test.ts`.

SPEC IMPACT: None.

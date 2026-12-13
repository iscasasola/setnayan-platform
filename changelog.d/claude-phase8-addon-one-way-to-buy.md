## 2026-12-13 · feat(phase 8 · add-ons): one way to buy; the add-on page says which plan includes it

Board `build-sessions/phase8-layouts-2026-12-08/layout-lock-card.html`, owner questions 34 and 38 (8 Dec).

- **Question 34:** on a host add-on's page (`/studio/about/[addon]`), **Get** now opens **Event services** with that service ready, then goes to the pay page.
  - This covers each add-on Event services sells as a single: Event Hub, Setnayan AI and Live Watch.
  - Before, it opened the feature's own page, which sold it again.
  - Other add-ons, and the iPhone app, keep their own door.
- **Question 38:** under Get, one line names the ONE plan that includes it ("Included in Event Pro"), read from the plan list. A host who already holds it never sees the page, because the ownership forward runs first.
- **New helpers in `lib/event-services.ts`:** `singleForServiceCode` and `firstPackHolding`, both over `SINGLE_CODES` and `PACK_HOLDS`.
- **Guard:** `lib/the-add-on-page-has-one-way-to-buy.test.ts`, checked by breaking it on purpose.

SPEC IMPACT: None

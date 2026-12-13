## 2026-12-13 · fix(suppliers): the 18 Dec walk — a self-added supplier's claim carries the couple's number and service, and the couple can record a payment

Walked the first real event's journey (couple · supplier · guest · the day) on the local stack with the rehearsal
harness, at 375 px and 1280 px. Screenshots and the full pass/fail table: `build-sessions/dec18-walkthrough/`.

**App fixes (real breaks):**
- **The couple can record a payment on a supplier they added by hand.** The four-step "Add your own" walk has no
  money step (owner 2026-10-10: the record sheet carries it afterwards), yet the record sheet had no way to record one
  and the add sheet that did is behind the BUDGET_BUILD kill switch. So a hand-added supplier could never be booked by
  payment (DECISION_LOG 2026-10-20), the claim's Approve left it unbooked, and the supplier saw "No events yet" on
  their day page with no scanner. The record card's Payment plan fold now opens the shipped Log a payment
  (`record-card-folds.tsx` → the workspace's `logPayment`). No new money writer.
- **The claim door shows the mobile the couple typed.** It read only `event_vendors.contact_phone`, which "Add your
  own" never writes; the number lives on the contact card (`event_manual_vendors.contact_number`). The door said
  "Number · Add", and the new shop then failed basic setup for a number the couple had given. (`lib/vendor-invites.ts`)
- **The claim door and the couple's approve card name the service the couple picked.** Food Carts is stored as the enum
  `misc` with the tile in `category_key`; the door said "Covers · Miscellaneous" and the approve card "Approve to give
  them what a booked miscellaneous sees". Both now read the tile, named by the ONE taxonomy (`getTaxonomy().tileLabel`; `pickedTileLabel`, `lib/claim-ask-category-label.ts`;
  `lib/claim-door.server.ts`, `lib/claim-access-asks.server.ts`). A row with no `category_key` reads as before.
- **A shop names the partner its invite link just created.** A new shop is hidden until verified, and
  `vendor_profiles` RLS hides it from other shops, so Shop › Partnerships said "Couldn't read this shop's name" for every
  new invited partner. The name only is now read service-side, for the partner ids the shop's own partnership rows
  already name; no policy changed. (`app/vendor-dashboard/partnerships/page.tsx`)

**Test drift (the rehearsal harness, not the app):**
- `tests/rehearsal/journey.spec.ts`: the sign-in sheet's heading is "Sign in"; Home's "coming" figure moved to the
  cover band (`data-count="home-coming"`); the Event Hub door is the bottom nav's Hub cell.
- `tests/rehearsal/fixture.ts`: the tours marked seen are complete again (the list was 22 behind, and the Home widgets
  tour covered the couple's first screen); `lib/rehearsal-sees-every-tour.test.ts` holds it equal to `TOUR_KEYS`.
- `tests/rehearsal/flags.env`: `NEXT_PUBLIC_BUDGET_TRUTH_ENABLED=true`, as production has run since 2026-09-02; without
  it every Home said "Your payments couldn't load".

Guards: `lib/the-claim-door-carries-what-the-couple-typed.test.ts`, `lib/claim-ask-category-label.test.ts`,
`lib/a-self-added-record-can-record-a-payment.test.ts`, `lib/an-invited-partner-is-named.test.ts`, `lib/rehearsal-sees-every-tour.test.ts`.

SPEC IMPACT: None. Puts shipped rulings into effect (DECISION_LOG 2026-10-20 "A CLAIMED SUPPLIER ARRIVES BOOKED IF PAID";
2026-10-10 add-your-own walk contract). Open items for the controller are listed in the PR.

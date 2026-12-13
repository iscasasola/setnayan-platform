## 2026-12-13 · fix(phase 8 · iPhone app): the Apple unlock names the plan it grants, from the plan list

Owner question 39 (8 Dec): "The Apple unlock: the address says Pro, the screen says “Event Plus”. Which name? … Show the name of the plan the purchase really grants, read from the plan list."

- **One plan key:** `apple-pro-screen.tsx` reads the App Store product and every word naming it from one plan key (`APPLE_HUB_PLAN`).
  - The product is `PLAN_PRICE_CODES[key]`.
  - The name is `EVENT_PLAN_NAMES[key]`.
  - The short word ("Plus changes") is derived from that name.
- **Nothing typed:** no plan name is typed on the screen any more. A person reads exactly what they still get today, "Event Plus", but it can no longer drift from the product.
- **Address unchanged:** the route stays at its old address, `/apple-pro`.
- **Guard:** `lib/the-apple-unlock-names-the-plan-it-grants.test.ts`, checked by breaking it on purpose. `pro-parts-in-the-app` is re-pointed to the plan key and still requires EVENT_PLUS.

SPEC IMPACT: None

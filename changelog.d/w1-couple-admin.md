## 2026-11-29 · fix(w1 couple/admin): the check-in team read, Papic's false "Free to start", a paid slip's unconfirmed line

Three STILL BROKEN rows from `build-sessions/LIST-STILL-BROKEN-2026-11-29.md`, one PR.

- **D7e** — the check-in desk (`/dashboard/[eventId]/guests/checkin`) read `event_moderators` with the user client and asked for `guest_id`, a column revoked from `authenticated` (migration 20271251336140), so the Team part's read failed for every host (Admin › Problems). It now reads with the service client, scoped by event, only after the door-crew and delegate gates — the pattern of `lib/people-with-access.server.ts`. `guests/checkin/actions.ts` already read it that way after its host gate. Guard: `lib/checkin-team-read-after-the-gate.test.ts`.
- **C18m** — the Papic add-on card no longer carries the `freeTrial: 'Free to start'` chip; the free first-event pool it advertised is retired (owner 16 Nov, prod off 28 Nov). The card now reads "See the price" like any card whose own surface owns the buy. The free-or-paid guard (`lib/add-ons-detail.test.ts`) accepts `variablePricing` as that declaration; `lib/add-ons-catalog.test.ts` pins that no Papic card has a free-trial chip.
- **C4** — `/receipts/order/[orderId]` said "Becomes your transaction receipt once the payment is confirmed." on a paid or fulfilled order. The line now comes from `orderSlipLegal(order.status)` (`lib/orders.ts`): only awaiting payment / submitted say it; paid and fulfilled say "Paid. This is your receipt." (owner ruling, 29 Nov, `PAID_SLIP_LINE`); every other state keeps its line. Guard: `lib/a-paid-order-slip-says-no-unconfirmed.test.ts`.

SPEC IMPACT: None — applies the owner's 16 Nov Papic ruling; the C4 paid wording is the owner's 29 Nov ruling, already logged in DECISION_LOG.

## 2026-12-28 · fix(bookings): a change to a booking keeps to the lowest total

- Once a payment is confirmed, the booked price is the minimum. A change that would bring the total below it is now refused when it is asked, from either side, and counted again with every accepted change when it is answered. Before a payment the price moves freely, but never below zero.
- The form says the lowest total under the amount of a removal, before anything is sent. A refusal says why, in the form, on Today, in the chat and on the client page.
- A change that can no longer be accepted can always be declined or withdrawn. Changes already accepted stay as they are.
- Migration `20271416650258` (`change_floor_of`, `lowest_total_after_a_change`, a trigger on `vendor_change_orders`, one check inside `accept_change_order`).

SPEC IMPACT: None

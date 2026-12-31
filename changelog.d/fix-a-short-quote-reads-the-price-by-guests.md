## 2026-12-31 · fix(chat): "Make a quote" prices a card for the event's guests

- It starts at the card's price for the guest count, by the same reading as the full quotation. It used to start at the lowest price.
- Two prices that both fit, no guest count yet, or a count that could not be read: said under the card. The shop still sees and may change the price before sending.

SPEC IMPACT: None

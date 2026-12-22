## 2026-12-22 · fix(makers): the makers' words say what is true (Maker walkthrough 1)

- **A preview says "nothing is sent or saved".** The Cake and Bag designers said "Sample shop · from your chat" in Admin › Studio › Makers and on the shop's own preview, where there is no chat. While a maker opens, the head now says "Opening…" (it read "Opening… · from your chat").
- **"1 way the tiers sit".** The Cake Maker's shop panel counts its parts with the right noun (it read "1 ways the tiers sit").
- **No two "Loafer" rows.** The Shoe Maker's shop list showed the men's and the kids' Loafer both as "Loafer", each with a price; a shared name now says its line ("Loafer · men", "Loafer · kids").
- **The Jewellery Maker is for rings and jewellery.** Its Toolkit line and locked panel said "Couples design their rings" — it also makes earrings, necklaces and headpieces.
- **The Shoe Maker's How to use it guide sets the library first** (tick, price, check what clients see, save), as the panel now asks.
- Stale comments: the Shoe Maker is on sale (lib/makers.ts, Admin › Studio › Makers).

Guard: `lib/the-maker-words-walkthrough-1.test.ts`.

SPEC IMPACT: None — wording, no price, fee or trial changes.

## 2026-12-22 · feat(makers): the shop's own logo on the bag's label and on every maker's floor print (V2)

Owner, 22 Dec 2026: "keep building the next versions of the makers".

- The Bag Maker's label sewn inside now shows the shop's own logo; the floor print in front of the stand does too.
- The Cake Maker and the Attire (gown) Maker now pass the shop's logo too: it is on their floor print and corner mark,
  and on the gown maker's shop chip.
- One rule for which logo is drawn, the Ring Maker's: only a plain https address. A shop with no such logo keeps the
  placeholder (the "SHOP LOGO" label, the Setnayan mark on the floor).
- Logos load CORS-safe. A logo that fails to load keeps the placeholder: the label stays "SHOP LOGO" and the floor
  shows the Setnayan mark rather than nothing.

SPEC IMPACT: None. Nothing about prices, picks or who can open a maker changes.

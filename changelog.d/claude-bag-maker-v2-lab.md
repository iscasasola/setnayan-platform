## 2026-12-22 · feat(bag-maker): a dev lab for the Bag Maker (V2)

Owner, 22 Dec 2026: "keep building the next versions of the makers".

- New `/dev/bag-maker-lab`, like the cake, gown and shoe makers' labs: the Bag Maker on a sample shop with every pick,
  no sign-in and no database, so a walkthrough can render it. Views: the designer (start on any shape, dressed with
  roses, initials and pearls, in a hand or open), the designer with a sample Mood Board, gown and monogram, the
  designer when the shop's read failed, and one bag in 3D filling the screen.
- It sits behind the same dev-only guard as the other labs (a `.lab.tsx` page, never built for production, and the
  `/dev` layout's 404), with its own guard test.
- The designer takes an optional starting look (in a hand, or open) — used by the lab only; nothing in the app
  passes it, so the shop's and the bride's designer open as before.

SPEC IMPACT: None. No price is shown anywhere in the lab.

## 2026-12-15 · fix(shop): the six Shop tiles, drawn properly on a phone and a computer

Owner, 15 Dec: "no keep it. but just make sure the interface is proper." Promote's "Shop · Promote ▾" row and Badges' "Choose what shows on your Shop" stay. Each of the six tiles (Business · Promote · Toolkit · Badges · Plan · Settings) was drawn in its full-screen frame at 390 × 844 and 1280 × 800 and looked at. What was wrong, and what changed:

- **No second title bar.** A page's pinned row (the Toolkit's count, Badges' line, Promote's ▾ row) wore the page's tinted ground and a hairline straight under the screen's head. In the tile it is a plain row on the screen's ground. Promote's row keeps the ▾ and the gift count; its ⚙ (a second settings door, two rows from the Settings tile) is not drawn in the tile. On Promote's own address the row and the ⚙ are as before.
- **One name, once.** Business printed "Business" under a head that says Business: the heading stays for a screen reader and the count reads "5 graphs". Plan printed "Your plan" under "Plan": hidden in the tile, kept for a screen reader.
- **A row's line is not cut.** "Shop page, reviews, shortlist, booked on…", "Your events, reviews and replies, as coup…", Plan's storage lines, Settings' Help and Your events: in the six screens a row's line wraps (three lines at most).
- **Business opens on its first graph on a computer.** The carousel read its slides' place against the page, so in a centred column it opened one card off with the first card cut. The track is the slides' offset parent now (`components/snap-carousel.module.css`). A phone is unchanged.
- **Promote › My QRs · Prints · Gifts have side room.** The three screens were drawn flush to the screen's edge; they take the tile's 16 px (24 from `sm`). My QRs no longer repeats its own name under the head.
- **Business's "Edit" is 44 px wide**, and the heading row lines up with the rows below on a computer.
- **Badges › "Choose what shows on your Shop" does something, and can be undone.** The Shop tab's Badges card draws the pick (`awardsOnShop`): never picked = every earned badge, as before; picked = those, in the shop's order; none = the seals alone. Each badge on the Shop has Remove. The picker says what it is: the supplier's own card, seals always show, couples do not see it. Read from the existing `store_layout.badges`.
- **Guard:** `app/vendor-dashboard/shop/the-shop-tiles-are-proper.test.ts` (six tests, red on main).
- No migration, no new route, no new server action.

SPEC IMPACT: Small. The 14 Dec picker gains Remove and its line no longer says couples see the pick. Worth a DECISION_LOG line by the owner.

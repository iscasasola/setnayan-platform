## 2026-12-23 · fix(makers): a maker's Save is always in reach, and closing asks before it drops a price

Supplier walk 4, the six makers' setup pages in Shop › Your widgets.

- The Attire, Shoe, Jewellery, Bag and Bouquet Makers keep Save at the foot of the panel (the Cake Maker already did) and say "Not saved yet" while something is. It used to sit at the end of the list, up to eleven thousand pixels down.
- ×, Escape and the bottom nav ask "Leave without saving?" when something typed is not saved. Closing used to drop it without a word.
- The Attire Maker keeps typed prices while its Fabrics or Looks tab is open.
- After "Turn on Bag Maker" or "Turn on Bouquet Maker" works, the button reads "Save".
- Guard: `app/vendor-dashboard/shop/_components/a-makers-save-is-in-reach.test.ts`.

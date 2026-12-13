## 2026-12-06 · fix(seating): the foyer's parts drag; a picked foyer is edited in place

Owner: *"Still cannot move items in foyer"* · *"when foyer is picked, it should be editable on that area."*

- 🚪 **Foyer parts drag again.** The foyer sits below the hall, so its standing tables stand at y > 100 % of the canvas.
  The drag clamped every pointer step to the hall (2–98 %) before handing it to a venue part, so a foyer standing table
  (and a door on a foyer side wall) was pulled back into the hall each frame. Venue parts now take the hall-and-foyer
  clamp booths already use (`inRooms`).
- 🛋 **A picked foyer opens.** Picking the second room's label makes every part standing in it — booths, signs, the
  speakers, standing/coffee tables and chairs, its doors — drag at once with no pick first, in any step. It stays open
  while the foyer or a part in it is picked; picking anything else, or nothing, closes it.
- Guard: `a-foyer-part-moves-in-the-foyer.test.ts`.

SPEC IMPACT: None.

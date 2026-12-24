## 2026-12-24 · fix(guests): groups say what was done, and an uploaded list keeps numbered guests apart

- Set… on several guests (group, side, table) and New group… now say what was saved ("4 guests · Barkada sa Cebu"). The rows look the same after it, so a save read as nothing.
- Show and sort › Group: a guest in none of the couple's own groups stands under Family, Friends, Work or School, as their card says. They were all under "No group".
- Renaming a group from a guest's card with no signal left "Couldn't save" on the card even after the name was saved. The group's name is no longer heard by the card's own autosave. The keyboard hint beside it shows only where there is a mouse.
- Import a file: "Cousin 1" and "Cousin 2" are two people. Numbers were dropped when names were matched, so a downloaded list with numbered guests came back as "Same name as line 37". The same rule is used when a guest is added by hand.
- Import a file: the seat part no longer waits for ever on the couple's own seat plan once they have left it without Done.
- After an import the guest list opens at its top, where the result is said.

SPEC IMPACT: None.

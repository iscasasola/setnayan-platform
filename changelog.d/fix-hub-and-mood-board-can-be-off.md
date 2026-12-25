## 2026-12-25 · fix(access): the Hub and the Mood Board can be Off for a helper or a supplier

- In People with access, Off now works on the Hub and the Mood Board for a helper and for a booked supplier. The rows behind each part follow it in the database. Every Hub page, the Mood Board page and its two print-outs say the part isn’t shared.
- A supplier's row always shows both parts, so Off can be set back to View. While the Mood Board is Off, the row says that a booked supplier still sees the board on their own client page.
- For a helper, a part nobody has set stays open to look at. Changing one part answers no other part.
- A coordinator keeps the one switch for every part.
- Migration `20271403608614_hub_and_mood_board_can_be_off`. No server action was added.

SPEC IMPACT: None.

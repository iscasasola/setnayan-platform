## 2026-12-31 · fix(service cards): what a client booked keeps its kind

- A service card with an open booking keeps its kind and can't be deleted, held in the database as well as in the app, in the same words. Every other change of a card is as before, and so is a card without a booking.
- A card a client picked for one service doesn't turn into coordination while a booking or a running ask names it. A card keeps its number.
- A booked package's lines keep their kind and stay in that package.
- Removing a whole shop still takes its cards along; merging two kinds for everybody still moves every card.
- Database: migration `20271417500467_a_booked_card_keeps_its_kind.sql`; three triggers with their functions, and the merge function says when it is at work. No row changes. The app works before it.
- A shop booked as the coordinator whose hosts haven't opened the event to them reads so on the client page, and whom to ask.

SPEC IMPACT: None.

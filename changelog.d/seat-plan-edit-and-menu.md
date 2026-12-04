## 2026-12-02 · fix(seating): the Edit button says its word, a read-only press explains itself, the ⋯ menu is grouped

Owner 2026-12-02: *"how to set room size?"* · *"i cannot drag and drop the table arrangement"* · *"where to tap edit"*.

- **Edit is findable.** In Guests › Seats the Edit button was an eye icon with its word hidden, so the one way into
  editing read as "preview". It is now a pencil marked as the row's main verb, which keeps its word.
- **A press on a read-only plan says why.** Pressing a table did nothing; it now says to tap Edit, or names who is
  editing and offers Take over (`sayEditFirst`).
- **The ⋯ menu is grouped:** seats · the room (Room size first, then walkway, then add) · who sits together · what
  guests see · share & print. The pieces of `arrangeMenuBody` are drawn once and composed twice; the desktop Arrange
  dropdown keeps its order. The duplicate priority row in Guests is gone.

SPEC IMPACT: None. (The larger redesign this points at is a prototype awaiting approval:
Setnayan-specs `prototypes/seat_plan_simple_2026-12-02/`.)

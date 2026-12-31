## 2026-12-31 · fix(schedule): the Schedule follows a date that was open for a while

- A host who goes from an exact day to a few dates or a month, and then picks another exact day, moves every line of the Schedule together, as from one exact day to another. Lines the host has begun to move by hand are left alone.
- When the Schedule can't follow because its old day isn't known, the date's save says so; after a first date it says nothing.
- A booking that settles the date, and a shop's printed code that carries one, move the Schedule too.
- With only a month known, chapters stay on Event Day, and a new chapter starts on the day the others stand on.
- One migration (three functions, no new table or grant).

SPEC IMPACT: None.

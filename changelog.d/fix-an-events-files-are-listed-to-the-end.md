## 2026-12-27 · fix(events): an event's files are listed to the end before it is removed

- Removing an event first lists all its files, on events of any size. If the list cannot be read whole, nothing is removed and the screen says to try again.

SPEC IMPACT: None.

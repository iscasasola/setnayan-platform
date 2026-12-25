## 2026-12-25 · fix(chat): a supplier is in its own chat and in groups it was added to

- Every supplier chat of an event holds its hosts, the event's coordinator and that chat's own shop. A seat that opens one part of the event to a supplier opens that part.
- A coordination shop is in every chat once it is booked. The hosts' own planner, a helper, and a host whose own shop is booked are where they were.
- One list in the database answers it for reading, writing, live updates, unread counts, notices, private lines, whispers and calls, and the app's notices read the same list.

SPEC IMPACT: None.

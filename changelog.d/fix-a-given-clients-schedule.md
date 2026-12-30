## 2026-12-30 · fix(suppliers): an Account Manager works the schedule of the clients given to them

- For a client given to them, an Account Manager now sees the call time and the changes the shop asked for on the hosts'
  schedule. They ask for a change or a call time, answer what the hosts ask, and confirm and lock the shop's times. The hosts
  still say yes or no to a change.
- They read the control room's notes to the shop and can mark them read; nothing else of a note can be written.
- It ends when the client is given to somebody else or their seat is paused.
- Their Today says "Set your call time" in the last week before a client's day, when no call time is set.

Database: one migration (`20271416650440`). It adds rules and changes no data, and it goes in before the app.

SPEC IMPACT: None.

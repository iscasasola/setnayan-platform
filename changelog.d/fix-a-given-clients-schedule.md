## 2026-12-30 · fix(suppliers): an Account Manager works the schedule of the clients given to them

- For a client given to them, an Account Manager now sees the call time and the changes the shop asked for on the hosts'
  schedule, can ask for a change or a call time, and can mark a moment as seen. The hosts still say yes or no.
- They read the control room's notes to the shop and can mark them read; nothing else of a note can be written.
- It ends when the client is given to somebody else or their seat is paused.
- Their Today says "Set your call time" for a client whose call time is not set.

Database: one migration (`20271416650440`). It adds rules and changes no data; the app works before it is applied.

SPEC IMPACT: None.

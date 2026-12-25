## 2026-12-25 · fix(access): the hosts' coordinator switch covers the whole event

- When the hosts switch their coordinator Off, the coordinator sees only what the hosts first shared: the event, the Hub and the Mood Board to look at, and their own booking as a supplier. They change nothing.
- Switching On again brings everything back at once.
- A shop's own replies and visits stay the shop's.
- One test reads every rule of the schema that admits a seat, and names each one that stays open with its reason.

SPEC IMPACT: None.

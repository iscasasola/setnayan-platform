## 2026-12-30 · fix(suppliers): what was pressed is said where it is read next

- A first payment the supplier answered "Not received" reads that on the couple's Budget and in the supplier's own payments, not "waiting".
- A supplier who already asked for a call time is no longer asked to set one: the chat says "You asked for 4:30 PM" and waits on the hosts.
- A new date the hosts ask for, and a meeting they propose, stand in the supplier's chat until they are answered.
- What waits for an answer (a booking ask, a new date, a removal) comes first on the client's Details.
- After the answer to a new date or a removal, the page says what it did. Before it, it says whether the shop already has a booking that day, as a number.
- "Record a refund" says who records it, for a teammate who may not.
- Appointments name who they wait for. "One week to go" is said only a week before. A note no longer offers "Remind me", which never reminded anybody.
- A save the server did not take is said in plain words and in red, never as a raw server line, and what was typed stays.
- "Decisions" on top of the client's chat counts a booking ask, a new date or a proposed meeting that waits on the supplier.
- An ask taken back on the Schedule is taken back in the chat behind it too.

SPEC IMPACT: None.

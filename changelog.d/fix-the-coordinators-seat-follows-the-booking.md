## 2026-12-31 · fix(coordinator): the coordinator's seat follows what was booked

- Who coordinates an event is read from what the hosts booked: the card, a service they asked for, a package's line or the line's own category; or what they have already said yes to. A shop that does nothing but coordination is the coordinator whenever its booking names no other service.
- A shop with several services is the coordinator only on the events where coordination was booked. Seats that are open stay open.
- The day's requests, the crew panel and the crew's phone ask the same one rule. When it can't be read, nothing is sent and the page says so.
- A booked supplier who opens the hosts' address of an event lands on their own page for that client.

SPEC IMPACT: None.

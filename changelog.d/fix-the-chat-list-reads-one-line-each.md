## 2026-12-26 · fix(chats): the last line of every chat, read once each

- Every list of chats, for hosts, coordinators and suppliers, asks the database for one line per chat. One busy chat no longer leaves quiet chats without their last line.
- The chat rule about removed shop members is asked once per query. Who reads what does not change; a test compares both ways for eight kinds of reader.
- Measured on one event with 40 chats and 21,000 lines: the hosts' read of the last lines went from 333 ms to 4 ms.

SPEC IMPACT: None.

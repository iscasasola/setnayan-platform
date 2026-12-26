## 2026-12-26 · chore(shop): the tagline and About are saved by the server

A shop's tagline and its About paragraph now go through the server, the way the shop's name already does. The three saves (Your line, the one-field page save, and Apply on Your page) prove the owner, ask the same checks as before, and then write. Admin, the claim links and the seeds are unchanged.

- One helper decides who writes a save: `lib/shop-words.server.ts`.
- A helper who presses Save on Your line in someone else's shop is told that only the owner can change it. Before, it said saved and kept nothing.
- Migration `20271406978189`: no stored row is changed.

SPEC IMPACT: None

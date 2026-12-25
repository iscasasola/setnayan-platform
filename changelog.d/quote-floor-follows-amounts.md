## 2026-12-25 · fix(chat): the paid floor and the price rows follow who sees the amounts

- A coordinator without Budget & payments is told the price is the hosts' to see, where the chat's price cards used to say there was no quotation.
- Counter and Payment plan are drawn shut for them with the reason; a counter card says "The hosts answer this one". Everything else in the ＋ sheet is as it was.
- One permission decides it all: `chat_money_hidden`, the one the chat's amounts already ask. Three small idempotent changes in migration `20271399135817`.
- A price or a plan in the chat is answered by somebody who may see it; an ask in words is answered as before.
- The paid quotation is still the floor for every new version, whoever writes it.
- A coordinator reads the supplier's name at the top of the chat and in the chat list, where it said "Couldn't load name" (migration `20271399266691`).
- Tests: a database test, the card and ＋ row tests.

SPEC IMPACT: None.

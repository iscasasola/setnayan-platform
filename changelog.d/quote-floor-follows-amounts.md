## 2026-12-25 · fix(chat): the paid floor and the price rows follow who sees the amounts

- A coordinator without Budget & payments is told the price is the hosts' to see, where the chat's price cards used to say there was no quotation.
- Counter and Payment plan are drawn shut for them with the reason; a counter card says "The hosts answer this one". Everything else in the ＋ sheet is as it was.
- One permission decides it all: `chat_money_hidden`, the one the chat's amounts already ask. Two small idempotent changes in migration `20271397628592`.
- The paid quotation is still the floor for every new version, whoever writes it.
- Tests: a database test, the card and ＋ row tests.

SPEC IMPACT: None.

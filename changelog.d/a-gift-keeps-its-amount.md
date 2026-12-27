## 2026-12-27 · fix(egifts): a gift keeps the amount that was typed

- "I sent it" reads the amount as it is written: 2500, 2,500, 2 500 and ₱2,500 are the same amount. Gifts are whole pesos, so 2,500.50 is answered with "Whole pesos only, please.", and an amount that could mean two things, like 2.500, is asked for again.
- The guest sees the amount written out above Send, and what a press answers stands there too, always in sight.
- The gift amount and the wish price in the Maker read the same way. Their buttons, and why a press was refused, stand in the sheet's own foot.
- A long host name no longer spills out of the Send button.
- One shared reader for typed pesos: `lib/read-pesos.ts`.

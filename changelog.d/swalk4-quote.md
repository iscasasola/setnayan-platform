## 2026-12-23 · fix(quotes): Make a quote fits a phone, and never tells the couple what the shop has not priced

Supplier walk 4, "Make a quote" from a design card in the chat.

- One long service-card name made the form wider than its card on a phone, so the prices, the pencils and Full quotation were cut off. It fits now.
- Bag, Bouquet and Jewellery put "Not priced on your list: …" into the note the couple reads. The shop sees it on the design card and on the quote form instead; the note is the design alone.
- Opened from a design, the form says what is still missing ("Pick at least one of your cards.") instead of a grey Send quote with no reason.
- Guard: `lib/a-quote-from-a-design-fits-and-keeps-the-shops-list-private.test.ts`.

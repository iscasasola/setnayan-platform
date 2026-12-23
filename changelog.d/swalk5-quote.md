## 2026-12-23 · fix(quotes): a long design keeps its whole note on the quote

- The note on Make a quote stopped at 500 characters, so a long maker design lost its end, mid-word, with nothing said. It holds 4,000 now. The database column has no limit, the send keeps 20,000, and the quote page and its print wrap.
- A design longer than that ends at a whole line, and the form tells the shop so.
- "Good until" and its (i) no longer touch on a small phone.
- Guard: `lib/a-long-design-keeps-its-quote-note.test.ts`.

SPEC IMPACT: None.

## 2026-12-25 · fix(supplier): Papers says a refused save in plain words

- Uploading a paper, the registration number and Submit no longer show the database's own message when a save is refused.
- Your page reads "1 photo · 2 videos", in full on a phone. It read "1 photos · 2 videos · from your …".

Guard: `lib/shop-save-refused.test.ts`.

SPEC IMPACT: None.

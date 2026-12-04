## 2026-12-03 · data(suppliers): Taglish search words, waiting for approval

The owner asked: *"add the Taglish search words"*.

- Everyday Filipino and Taglish words are proposed for the categories a couple searches on Find, for example:
  - bulaklak → Florist
  - lechon → Lechonero
  - kanta → Live Band
  - litrato → Photography
  - imbitasyon → Invitations
  - simbahan → Ceremony venue
  - burol → Wake package
- **They answer nobody until an admin approves each one** in Admin › Categories › words waiting. That is the existing review gate ("collect first, then recommend", owner 2026-08-28), and nothing about it changed.
- A word that already has a row keeps it. A word naming a missing or merged service is skipped.
- `tests/db/taglish-search-words.db.test.ts` checks that every named service is live, so a typo fails CI.

SPEC IMPACT: None. This is data in the existing `canonical_service_aliases` table: no schema or policy change.

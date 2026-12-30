## 2026-12-30 · fix(chat): a moved event date always reaches the supplier's chat

When a couple moved their event from the 9th, 19th or 29th, the supplier's chat never said so: the app's own line, "Event date changed · Apr 29, 2027 → May 15, 2027", was read as a mobile number and refused by the no-phone-numbers rule. The app's own lines may now name days. Anything else in them, and everything a person types, is screened as before.

Found by the whole-event walk, which moves the date from a different day each day. Proven in `apps/web/tests/db/a-moved-date-is-always-said.db.test.ts` (fails without the migration).

SPEC IMPACT: None

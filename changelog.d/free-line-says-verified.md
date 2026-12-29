## 2026-12-29 · fix(copy): the free-booking promise to suppliers says "Verified shops only."

`/for-coordinators` and the "How do suppliers join Setnayan?" answer (`/features`, `llms.txt`) said "Bring your own client
and they book you free, every time." with nothing about who that is for. The free booking is a VERIFIED shop's; an
unverified shop still pays (DECISION_LOG 2026-12-09 "BOOKING FEE — ALL NINE RECOMMENDATIONS APPROVED", 7).

- The words are the owner's own from `/for-suppliers`, now one constant: `FEE_FREE_VERIFIED_ONLY` (`lib/booking-fee-who-words.ts`).
- The owner's sentence and chip are unchanged; the verified-only words follow them.
- Guard: `lib/no-fee-wording.test.ts` — every promise on `/for-coordinators` and in the answers carries them.

SPEC IMPACT: None. The rule was already decided; this says it on two more pages.

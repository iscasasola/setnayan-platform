## 2026-12-04 · fix(papic): credits are per event, never "never expire"

Owner, 4 Dec 2026: *"change it to per event. It has always been per event."* Papic credits belong to one event (DECISION_LOG 2026-08-21 "it needs to be in a new event"; 2026-12-01: a guest's own credits expire with the event, no carry-over). Every line a person read that said credits never expire now says they are per event.

- `/papic` (`app/(shell)/papic/page.tsx`):
  - FAQ "What is a credit?": "Credits are per event, and they are not a subscription."
  - "What it costs": "Credits are per event, and they are not a subscription. You buy them once, and what you don't spend stays with that event."
  - Under the dial: "Every amount is repeatable, and nothing here renews."
- Front-door add-on tile (`front-door-landing-data.ts`): "one credit a photo, per event."
- `/features` Day Memories page (`lib/feature-pages/day-memories.ts`), English and Tagalog: the highlight and the "What do we pay for?" answer say credits are per event.
- Onboarding Papic card (`services-step.tsx`): "Add credits any time; they belong to this event."
- `docs/SETNAYAN_MASTER_BRIEF.md`: the same correction.
- Guard: `lib/papic-credits-are-per-event.test.ts` sweeps every non-test source file under `app/` and `lib/` (comments stripped) for "credits never / don't expire", the Tagalog "hindi nag-e-expire ang credits" and "nothing here renews or expires". Sabotaged once (the old dial line put back): RED. `papic-page-says-only-what-is-true.test.ts`'s still-sayable list now carries the new sentence.
- Out of scope, untouched: supplier wallets, badge rewards and quotes, which have their own expiry rules.

SPEC IMPACT: corpus corrected. New DECISION_LOG row (4 Dec 2026, owner: Papic credits are per event). `North_Star_Home_of_Every_Filipino_Celebration_2026-11-19.md` "Credits never expire and top-ups add to the event" now reads "Credits are per event, and top-ups add to the event".

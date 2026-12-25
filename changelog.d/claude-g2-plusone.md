## 2026-12-25 · fix(rsvp): a no says what happens to a plus-one with their own account

- When a guest answers no, the plus-ones they named are marked as not coming too, except one who has their own account and answers for themself. The page now says so: "Ana has an account of their own, so their reply stays as it is." It is said on the reply's last step, on a no only, and under "Not coming after all?". Words only.

Guard: `app/[slug]/_components/a-no-takes-the-plus-ones-too.test.ts`.

SPEC IMPACT: None.

## 2026-12-25 · fix(join): the two doors to the ask-to-join form follow one rule

- `/join/<event>` now applies the same event-visibility rule as `/{slug}/invite`, before anything is drawn. Guests who hold their own invitation link, and people who are already part of the event, go on as before.

Guard: `app/join/[eventId]/the-join-door-follows-the-invite-rule.test.ts`.

SPEC IMPACT: None.

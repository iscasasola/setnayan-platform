## 2026-12-25 · fix(rsvp): a changed reply names who else leaves, and keeps the song

"Not coming after all?" also marks a guest's named plus-ones as not coming. When there are any, it now names them and
asks once before it goes: "Yes, not coming" or "Keep our places". With no plus-ones to lose it is still one tap.

A guest who comes back to change their reply finds the song they already asked for in the song box, not an empty one.

When a guest with a role says no and names someone to stand in, the couple's notice now says who, and where to add them.
Before, the name was only inside a closed row of that guest's card.

Guard: `app/[slug]/_components/a-changed-reply-loses-nothing.test.ts`.

SPEC IMPACT: None.

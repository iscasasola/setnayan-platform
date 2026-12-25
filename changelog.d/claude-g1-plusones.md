## 2026-12-24 · fix(rsvp): a guest's no takes the plus-ones they were bringing with it

Guest walk on a phone, 24 Dec 2026. A guest named a plus-one, then answered no. The plus-one stayed "coming", seated and counted, with nobody bringing them.

- `submitRsvp` now gives the plus-ones on that invitation the same no, as "Leave this event" already does. The database's own decline rule frees their chairs and remembers them.
- The card says so on the Send step: "<name> will be marked as not coming too." The couple's notice says it as well.
- A plus-one whose own account holds the seat answers for themself and is left alone. When the guest names a stand-in, their plus-one is left to the hosts. Nothing moves on a closed list.
- A later yes asks again. A plus-one ticked "They're coming" sits back in their own chair. One who was not ticked goes back to "no reply yet". One who said their own no keeps it.

Guard: `app/[slug]/_components/a-no-takes-the-plus-ones-too.test.ts` (new).

SPEC IMPACT: None. No migration.

## 2026-12-25 · fix(event page): the schedule's typed place opens after a reply, like the venue's address

- A visitor who had not replied was told "The address and directions open as soon as you reply", while the schedule on the same page printed whatever place the host typed, sometimes the full street address.
- The place typed beside each part now closes and opens with the venue, by the venue's own check (`venueIsOpen`). It is dropped on the server, so the page, the data behind it and the live schedule the phone re-reads do not hold it.
- The schedule says once: "The place of each part opens as soon as you reply." Part names and times stay.
- The same holds on the reply page, on "your schedule", for a See as sample, and for a Post Event story opened early.
- Guests who replied, the hosts, and everyone on the day itself see what they saw before.

**Where:** `placesForViewer` and `withheldPlaces` in `lib/venue-disclosure.ts`; guard `the-schedules-place-opens-after-a-reply.test.ts`.

SPEC IMPACT: owner 25 Dec 2026, choice 1 of 4. The schedule's place follows the venue address rule.

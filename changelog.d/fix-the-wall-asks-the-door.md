## 2026-12-27 · fix(guest): the day's screens ask the same door as the page

The photo wall on a phone, the stream's link, the seat search and the 3D room are answered by routes that take the
event's address. They now ask the event's own door first, the one its pages ask: an event open to everyone answers as
before; a closed one answers a guest whose pass is still on the list, and whoever its pages let in (hosts, coordinator,
booked suppliers, signed-in guests).

- `app/[slug]/_lib/event-door.server.ts` is that one door. The shared answers stay one per event and are given out after it.
- A closed event's answer is never kept in the shared edge cache.
- A read that did not come back is 503, so the phone asks again. Only a real "no" is 404, and the phone stops asking.
- `lib/every-address-route-asks-the-door.test.ts` holds every route that takes an address to the door, or to a short
  list with a reason each.

SPEC IMPACT: None.

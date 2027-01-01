## 2027-01-01 · fix(guests): a guest's note is read by the server

- The private note on a guest's card, and "Relationship" on Sponsors, are read and written by the server for the event's hosts (`lib/guest-private-note.server.ts`). They no longer travel with the guest list.
- A card or a sponsor saved without that box leaves the stored words as they are.
- When the note can't be loaded, the card says so and draws no box; when it can't be saved, the card says so.
- A household from an uploaded file is kept with each new guest, and the page says when one could not be kept.
- The help article says that a private note is seen by the hosts.

SPEC IMPACT: None.

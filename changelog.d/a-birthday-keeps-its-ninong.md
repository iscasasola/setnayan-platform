## 2027-01-01 · fix(guests): "Ninong Ben Cruz" keeps his ninong on a birthday, and a birthday isn't asked about the ceremony

- On an event without godparent roles, a typed "Ninong", "Ninang" or "Sponsor" stays in the guest's name. It was read as a role the event doesn't have and dropped, so "Ninong Ben Cruz" was saved as "Ben Cruz". A wedding reads the word as the role, as before. Names already saved stay as they are.
- "Invited to: Ceremony · Reception · Cocktails · After-party · Rehearsal dinner" is asked on a wedding alone when no chapter is on the invitation: on the guest card, the new-guest form and the list's "All parts". What a guest already has is kept on every save. An event with chapters on its invitation shows those, as before.

SPEC IMPACT: None

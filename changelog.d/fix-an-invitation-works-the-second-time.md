## 2026-12-25 · fix(hosts): an invitation works the second time

- A coordinator who was removed from an event can accept a new invitation to it. One person has one seat per event, so the earlier seat is opened again with what the new invitation gives.
- An invitation sent before the hosts removed that person opens nothing, and a seat somebody already holds stays as the hosts set it.
- Declining says "Invitation declined", and a used or withdrawn link says so, in place of "This page doesn't exist".

SPEC IMPACT: None.

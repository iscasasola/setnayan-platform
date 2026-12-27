## 2026-12-27 · fix(guests): who is on the guest list is asked the same way everywhere in the database

- The functions that answer for a guest (their own rows, their invitations, a chapter's photos, who somebody is in a chat) all ask the one question: a live guest who has been accepted.
- `finalize_guest_claim` is run by the server only.

SPEC IMPACT: None.

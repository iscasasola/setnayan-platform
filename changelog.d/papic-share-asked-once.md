## 2026-12-05 · feat(papic): "Can the hosts feature your shots?" — asked once, saved, changed in settings

Builds the approved prototype `papic_share_permission_first_2026-12-05_fable.html` (owner 5 Dec 2026), on top of the
new guest camera.

- **Asked once, before the camera.** A guest who never answered meets one question first — "Can {hosts} feature your
  shots on their event page?" — with two equal answers, Keep them private · Yes, they can. ✕ is "not now": no camera
  yet, and the question comes back next time. Both camera mounts (`/papic/guest` and the Event Hub's inline camera)
  read the saved answer in their existing batched read, before the camera starts.
- **Saved per guest, per event** in `papic_guest_share_choices` — an append-only consent record (RA 10173): the
  newest row is the answer; each row says how it was asked and, when signed in, which account. Guests with no account
  are covered by their guest link (the row is keyed on their guest record). Server-only: RLS on, no policy, no grant.
- **Changed in the camera's settings** (Featuring your shots): the switch, what it means, the saved state, and what on
  and off do. The per-open tickbox is gone; every shot still sends `share_publicly`, now from the saved answer.
- **Off takes down what is up**: turning it off clears `consent_to_public` on every capture of that guest at once, so
  the event page drops them (revalidated). **On applies to new shots only.**
- Seat cameras are unchanged: they are never asked.

SPEC IMPACT: None — builds the approved prototype `papic_share_permission_first_2026-12-05_fable.html` (owner 5 Dec 2026).

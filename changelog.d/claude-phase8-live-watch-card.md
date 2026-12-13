### Phase 8 · the Live Watch page is the 16 Nov card (board 6, owner Q35)

- **Live Watch** (`/dashboard/[eventId]/studio/live-studio-control`) now opens on one card: the name, the promise, ONE filled
  button "Unlock Live Watch" with the catalogue price beside it, "one price per event", and "Go live with one camera —
  included" as a quiet line. Then "What you'll have". The rating, purchased and pricing tiles, the long description and
  the four-button row are gone.
- Every state is on the same card: Couldn't read (Try again, no buy), Verifying payment, Active on this event (Open
  controller), Event ended, Unavailable. A new loading Ghost draws the card, not the event's Today.
- **Connect YouTube** and the **hosted-channel add-on** moved into the control room's channel step, with the
  shared-channel warning. **Disconnect YouTube** is in both places (the privacy page names the Live Watch page).
- New shared pieces: `LockCard` / `LockCardGhost` (`app/_components/lock/lock-card.tsx`), `YoutubeDisconnect` and
  `HostedChannelUpsell` (`app/_components/live-studio/`). Lab: `/dev/lock-card-lab`.

SPEC IMPACT: None (builds Phase 8 board 6 as approved 8 Dec 2026; Q35 answered as recommended).

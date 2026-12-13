## 2026-12-08 · feat(event hub): a guest can message the coordinator on the day

The day template's last piece. Drawing: PR #8894, PLAN §5.3, approved by the owner on 8 Dec 2026: "an in-app message … No call button." With no coordinator, the same row messages the hosts.

**The guest**
- Live shows a one-line door, last, before, during and between moments. It is gone after the last moment.
- Me shows the same door.
- The door reads **Message the coordinator**, or **Message the hosts** when the event has none.
- It opens the Hub's one `Sheet`: a short message (240 characters at most) and Send.
- A failure reads "Not sent · tap to try again", or why it was refused. It never reads as sent.
- The reply comes back the way it already does: the coordinator's notice to one guest, at the top of the page.

**Where it lands: the shipped day-of stream, not a new table.**
- `event_day_requests` gains a `guest` lane. Its own header says new lanes extend the enum.
- Two nullable columns are added: `author_guest_id`, the twin of the vendor lane's `author_vendor_profile_id`, and `author_guest_name`, the name it was sent under.
- The coordinator reads the message in Run the day › Requests as open work, with the guest's name, and marks it Seen or Done with the shipped controls.
- A RESTRICTIVE policy keeps the guest lane to the hosts, the coordinator, a helper on The Day and admin. Another guest with an account never reads it. The other lanes are unchanged.

**Who it reaches: one rule in the database.**
- `guest_day_message_goes_to(event)` decides, from `day_message_coordinator_ids`:
  - a coordinator member of the event;
  - the booked coordinator shop's owner and team.
- The page reads it for the door's words. The writer routes by the same rule.

**The writer**
- `guest_send_day_message`, service role only, called by `POST /api/guest/day-message`. That route checks the guest's session cookie, that The Day is open, and moderation first: the song-request lane's shape. It is a static route, so it adds no dynamic route.
- It refuses an unknown or blocked guest and more than 5 messages in an hour.
- It writes one stream row and one in-app `guest_day_message` notice for each coordinator (or each host):
  - a coordinator who is the booked shop is linked to Run the day;
  - everyone else is linked to Home.
- It never emails.

**Review 1 (HOLD) fixed**
- **B1, the blocker.** The door sends the event it was drawn on. The route reads the pass for that event (`readGuestSession({ eventId })`) and refuses a pass to any other event (409 `other_event`). The writer is told the event too and refuses a guest who is not on it. A browser holding passes to two weddings can no longer message the other wedding's coordinator. `lib/a-day-message-lands-on-its-own-event.test.ts` runs the real route with two passes.
- **The phone notice.** `guest_day_message` is an urgent notice. The writer now returns the notices it wrote, and the route sends each one's phone notice through the one push gate. That gate is now `pushForBellRow` in `lib/notification-emit.ts`, which `emitNotification` also calls. A push failure never fails the send.
- **Who is a coordinator** is the one booking fact, `booking_is_a_coordinators`. A shop booked on a coordinator card is told; a shop booked for another card is not.
- **One name.** The writer snapshots the sender's name on the row (`author_guest_name`), the same value as the bell's "Message from …". The inbox reads it and no longer reads `guests`.
- **One door rule.** Live and Me draw the door by Live's order, so neither shows it after the last moment. Each has its own anchor: `#day-message` on Live, `#me-day-message` on Me.
- The reader runs only when the day template draws.

**Review 2 fixed (owner ruling "Hosts get the list")**
- **The hosts get the list.** Home's day-of grid gains **Messages from guests**: the guest lane, with the same rows and the same Seen · Done box as the coordinator's Requests inbox. A coordinator who holds a seat on the event opens the same Home, so it is their list too. With no coordinator booked, the hosts are the ones rung, and the notice links here.
  - One row: `DayRequestItem` (`app/_components/day-request-item.tsx`) now draws every row of both lists.
  - One triage: `setDayRequestStatus` admits the event side (a host or a coordinator seat) for a guest's message only: it reads the row's lane first, and asks the Limited-helper gate on The Day's area. No new server action. Every other lane goes on to the booked-coordinator path as before, so one person who is both a coordinator seat and the booked coordinator shop still clears a supplier's row from Run the day (review 3; `lib/a-seat-coordinator-who-is-the-shop-still-triages.test.ts` runs the real action).
  - The read goes through the caller's own session, in the day's one batch. A refused read says "Couldn't load", never "No messages yet".
  - RLS needed no change: the base policies admit the event side, and the guest lane's restrictive policies admit `current_couple_or_coordinator_event_ids()`. The database test now shows a host and a coordinator seat marking Seen then Done, and another guest changing nothing.
- **A send never answers 500 after the row is written**, or the guest's retry sends it twice. The pushes are settled one by one (`Promise.allSettled`), an unreadable `to` answers null, and `pushForBellRow` keeps its level check inside its try.
- The enum migration's header no longer says no push can follow a guest message.

**Review 5 fixed: only the writer writes who wrote it**
- The stream's INSERT and UPDATE were table grants, so the two new author columns came in writable by every signed-in user the row policy admits. A host marking Seen could have rewritten a guest's name. INSERT and UPDATE now come back as column grants: every column the stream had, unchanged, and not `author_guest_id` / `author_guest_name`. SELECT stays. Only `guest_send_day_message` writes them.
- The database test now shows a host, the coordinator seat, the booked shop and a lone host refused (42501) when they rename, unlink or forge a guest author, and still marking Seen then Done.


- `20271381590094_guest_day_message_kinds.sql` adds two enum values, in a file of their own.
- `20271382547823_a_guest_messages_the_coordinator.sql` adds the two columns, the policy, the rule and the writer.

🔒 `tests/db/a-guest-messages-the-coordinator.db.test.ts`, `lib/a-guest-can-message-the-coordinator.test.ts`, `lib/a-day-message-lands-on-its-own-event.test.ts`, `lib/hosts-get-the-guest-list.test.ts` and `lib/a-seat-coordinator-who-is-the-shop-still-triages.test.ts`.

SPEC IMPACT: None. Builds the approved drawing's §5.3, plus the owner's 9 Dec ruling "Hosts get the list" (relayed by the controller). It extends the shipped day-of stream with a lane instead of the "small table" the drawing guessed at, as that table's own rule asks.

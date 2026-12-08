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
- One nullable `author_guest_id` is added, the twin of the vendor lane's `author_vendor_profile_id`.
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

Migrations, **not applied anywhere**:
- `20271381590094_guest_day_message_kinds.sql` adds two enum values, in a file of their own.
- `20271382547823_a_guest_messages_the_coordinator.sql` adds the column, the policy, the rule and the writer.

🔒 `tests/db/a-guest-messages-the-coordinator.db.test.ts` and `lib/a-guest-can-message-the-coordinator.test.ts`.

SPEC IMPACT: None. Builds the approved drawing's §5.3. It extends the shipped day-of stream with a lane instead of the "small table" the drawing guessed at, as that table's own rule asks.

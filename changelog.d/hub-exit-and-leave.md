## 2026-12-04 · feat(event-hub): a way out to your Home, and "Leave this event" on Me

The owner approved the drawing "as is" on 3 Dec (specs `prototypes/event_hub_exit_and_leave_2026-12-03_fable.html`; DECISION_LOG 2026-12-03 "A WAY OUT OF THE EVENT HUB, AND "LEAVE THIS EVENT" ON ME"). Built 1:1.

- **‹ SETNAYAN:** a 44px button in the top-left corner of every page of the guest Event Hub `/[slug]`, the cover included. It always opens the person's own Home (`/dashboard?hub=1`); pressed, it reads "Opening your Home…".
  - Only a signed-in member of the event gets it (`HubWayOutGate`, server-side; never on the cached hub).
  - A guest with no account sees nothing new. The top-right stays the music slot and the bottom bar is unchanged.
- **Leave this event:** the third pill at the foot of Me, after "Sign out of this invitation". It shows for a signed-in member holding this seat who is not a host, before the day only (`leaveIsOffered`, `lib/leave-event.ts`).
  - It opens a copy of "Leave this chat?" on the house `ConfirmDialog`, with the drawn words. `ConfirmDialog` gains an optional `busy` / `busyLine` for "Leaving…".
  - The action is folded into the existing leave export (`leaveEvent`, was `leaveAutoSurfacedEvent`; scope=event), so no new server action. It reads the guest from the account's own seat, never the form, and re-checks host and day.
  - The reply and the plus-ones' replies become Can't make it. The database's own decline rule frees the seats and takes them out of General chat. The membership is hidden from Home (`event_members.hidden_at`).
  - A fresh reply that is not a no un-hides it (`submitRsvp`), so the invitation link brings them back.
  - Home shows "You left <event>." once, as a closable house notice (`LeftEventLine`). The name comes from the person's own hidden membership.
  - **The note** ("Your note for leaving", up to 200) is kept for the guest only, in a new table `event_leave_notes`. RLS is on with no policy and no grant, so no API role reaches it (the exposure surface does not widen). The server's leave action writes it and Home reads it under "You left", both pinned to the session's own account. It is not a column on `event_members`, because the couple can read every member row there.
  - **Role and made group chats** are left too, as the guest themself (`chat_group_leave`, own session), after the membership is hidden. "<name> left this chat" is posted as when a host leaves.
- **Migration `20271376109018_guests_leave_an_event` (additive, owner "Yes, add it", 4 Dec):** the `event_leave_notes` table (RLS on, server-only), and `chat_group_leave` gains one arm. A guest whose own guest membership of that event is hidden may now leave its groups; a guest still in the event still cannot. Ugat: a reasoned line in `tests/db/ugat-concept.baseline.txt`. The note is in the person's own data export (`event_leave_notes`, counted towards `export_complete`) and goes with them on erasure (`OWN_ROW_DELETES`).
- **Guard:** `lib/leave-event.test.ts`, which also holds the note's no-policy, no-grant table and its one pinned reader and the `chat_group_leave` arm.
- **Debt down:** the auto-surface leave now reads its write error. One line was removed from `lib/supabase-unread-error.baseline.txt`.
- **No new notice type, no email.**
  - Coming back through the invitation link puts them back in exactly the role and made groups that leave took them out of. The leave records those groups beside the note (`event_leave_notes.left_thread_ids`); `submitRsvp` clears only those `left_at` stamps, then empties the list. A group left any other way stays left. No "joined" line is posted.

SPEC IMPACT: None. It builds the APPROVED drawing, including the two drawn answers the owner cleared for schema on 4 Dec.
